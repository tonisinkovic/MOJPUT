import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "@/components/Layout";
import { AdventPageSeo } from "@/components/advent/AdventPageSeo";
import { AdventThemeWrapper } from "@/components/advent/AdventThemeWrapper";
import { AdventQuizConfirmPanel } from "@/components/advent-quiz/AdventQuizConfirmPanel";
import { AdventQuizReadyCard } from "@/components/advent-quiz/AdventQuizReadyCard";
import { AdventQuizIntegrityNotice } from "@/components/advent-quiz/AdventQuizIntegrityNotice";
import { AdventQuizDayResults } from "@/components/advent-quiz/AdventQuizDayResults";
import { AdventQuizFeedbackCard } from "@/components/advent-quiz/AdventQuizFeedbackCard";
import { AdventQuizProgress } from "@/components/advent-quiz/AdventQuizProgress";
import { AdventQuizQuestionCard } from "@/components/advent-quiz/AdventQuizQuestionCard";
import { AdventQuizError, AdventQuizLoading } from "@/components/advent-quiz/AdventQuizStatusPanels";
import { AdventQuizLiveTimer } from "@/components/advent-quiz/AdventQuizTimer";
import { isLocalhostBrowser, LOCAL_OPEN_QUIZ_DAY_COUNT } from "@/lib/adventLocalTest";
import { getZagrebDayKey } from "@/lib/adventLeagueLanding";
import { listQuizDayKeys } from "@/lib/adventSeasonConfig";
import {
  ADVENT_QUESTIONS_PER_DAY,
  adventAcceptSuggestion,
  adventCompleteDay,
  adventFetchMeta,
  adventFetchMe,
  adventOpenQuestion,
  adventStartDay,
  adventSubmitAnswer,
  isApiError,
  type AdventAnswerResult,
  type AdventClientQuestion,
  type AdventCompletePayload,
  type AdventIntegrityReviewNotice,
} from "@/lib/adventLeagueApi";
import {
  allQuestionsAnswered,
  firstUnansweredIndex,
  mergeAnsweredFromServer,
  questionByIndex,
  quizCountsBonusApart,
  scoredQuestionTotal,
  type AnsweredMap,
  type AdventQuizPhase,
} from "@/lib/adventQuizEngine";
import { adventSlideLeft } from "@/lib/adventMotion";
import { runAdventReferralCapture } from "@/lib/adventLeagueReferral";
import { ADVENT_MIN_DURATION_MS } from "@/lib/adventLeagueScoring";
import { authMe, userFromAuthMe } from "@/lib/auth";
import { warmupAdventDb } from "@/lib/api";
import { trackAdventQuizCompleted, trackAdventQuizStarted } from "@/lib/adventLeagueAnalytics";

function getDayNumberFromKey(dayKey: string): number {
  const n = Number(dayKey.slice(-2));
  return Number.isFinite(n) ? n : 1;
}

function durationFromPlayedSummary(summary: AdventCompletePayload): number {
  const direct = Number(summary.totalDurationMs);
  if (Number.isFinite(direct) && direct > 0) return direct;
  return (summary.answers || []).reduce((sum, answer) => sum + (Number(answer.durationMs) || 0), 0);
}

function clockFromServer(openedAt: string, serverNow?: string): { ms: number; iso: string } | null {
  const openedMs = Date.parse(openedAt);
  if (!Number.isFinite(openedMs)) return null;
  const serverNowMs = serverNow ? Date.parse(serverNow) : NaN;
  const skew = Number.isFinite(serverNowMs) ? Date.now() - serverNowMs : 0;
  return { ms: openedMs + skew, iso: openedAt };
}

const AdventQuiz = () => {
  const params = useParams();
  const location = useLocation();
  const [phase, setPhase] = useState<AdventQuizPhase>("loading");
  const [errorTitle, setErrorTitle] = useState("Kviz nije dostupan");
  const [errorMessage, setErrorMessage] = useState("");
  const [loginRequired, setLoginRequired] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);
  const [integrityNotice, setIntegrityNotice] = useState<AdventIntegrityReviewNotice | null>(null);

  const [dayKey, setDayKey] = useState<string | null>(null);
  const [dayNumber, setDayNumber] = useState(1);
  const [attemptId, setAttemptId] = useState<number | null>(null);
  const [questions, setQuestions] = useState<AdventClientQuestion[]>([]);
  const [answeredMap, setAnsweredMap] = useState<AnsweredMap>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [answerText, setAnswerText] = useState("");
  const [lastFeedback, setLastFeedback] = useState<AdventAnswerResult | null>(null);
  const [finalResults, setFinalResults] = useState<AdventCompletePayload | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [acceptingSuggestion, setAcceptingSuggestion] = useState(false);

  const [questionStartedAtMs, setQuestionStartedAtMs] = useState<number | null>(null);
  const questionStartedAtIso = useRef<string | null>(null);
  const feedbackLock = useRef(false);
  const quizStartedTracked = useRef(false);
  const quizCompletedTracked = useRef(false);
  const submittingRef = useRef(false);
  const openGen = useRef(0);
  const openWaitRef = useRef<Promise<string | null>>(Promise.resolve(null));
  const displayedAtRef = useRef<string | null>(null);
  const [clockReady, setClockReady] = useState(false);

  useEffect(() => {
    void runAdventReferralCapture(location.search, location.pathname);
  }, [location.pathname, location.search]);

  // Drži Render + Postgres budnima dok traje kviz (health ne dira bazu → answer inače 5–10 s).
  useEffect(() => {
    if (
      phase !== "integrityNotice" &&
      phase !== "ready" &&
      phase !== "playing" &&
      phase !== "confirm" &&
      phase !== "submitting" &&
      phase !== "feedback"
    ) {
      return;
    }
    warmupAdventDb(true);
    const id = window.setInterval(() => warmupAdventDb(true), 12_000);
    return () => window.clearInterval(id);
  }, [phase]);

  const answeredCount = useMemo(() => Object.keys(answeredMap).length, [answeredMap]);
  const bonusApart = quizCountsBonusApart(dayKey);
  const scoredTotal = scoredQuestionTotal(dayKey, questions);
  const currentQuestion = useMemo(
    () => (questions.length ? questionByIndex(questions, currentIndex) : null),
    [questions, currentIndex],
  );

  const timerActive = (phase === "playing" || phase === "confirm") && clockReady;
  const timeLimitSec = currentQuestion?.timeLimitSec || (currentQuestion?.index === 5 ? 10 : 30);
  const timerMode = currentQuestion?.type === "distance" ? "distance" : "timed";

  const commitClock = useCallback((openedAt: string, serverNow?: string) => {
    const clock = clockFromServer(openedAt, serverNow);
    if (!clock) return null;
    setQuestionStartedAtMs(clock.ms);
    questionStartedAtIso.current = clock.iso;
    setClockReady(true);
    return clock.iso;
  }, []);

  const beginQuestion = useCallback(
    async (index: number, ids?: { attemptId: number; dayKey: string; fromUser?: boolean; openedAt?: string }) => {
      if (feedbackLock.current && !ids?.fromUser) return;
      if (ids?.fromUser) feedbackLock.current = false;
      const gen = ++openGen.current;
      const attempt = ids?.attemptId ?? attemptId;
      const day = ids?.dayKey ?? dayKey;
      setCurrentIndex(index);
      setSelectedId(null);
      setAnswerText("");
      setLastFeedback(null);
      setSubmitError(null);
      setPhase("playing");
      displayedAtRef.current = new Date().toISOString();
      if (!attempt || !day) {
        const now = Date.now();
        setQuestionStartedAtMs(now);
        questionStartedAtIso.current = new Date(now).toISOString();
        setClockReady(true);
        openWaitRef.current = Promise.resolve(questionStartedAtIso.current);
        return;
      }
      if (ids?.openedAt && commitClock(ids.openedAt)) {
        openWaitRef.current = Promise.resolve(ids.openedAt);
        return;
      }
      // Lokalni sat odmah — odbrojavanje kreće kad igrač stvarno vidi pitanje.
      const localNow = Date.now();
      const localIso = new Date(localNow).toISOString();
      displayedAtRef.current = localIso;
      setQuestionStartedAtMs(localNow);
      questionStartedAtIso.current = localIso;
      setClockReady(true);
      openWaitRef.current = adventOpenQuestion({ attemptId: attempt, dayKey: day, questionIndex: index }).then((open) => {
        if (gen !== openGen.current) return questionStartedAtIso.current;
        if (isApiError(open) || !open.data?.openedAt) return questionStartedAtIso.current;
        const serverOpenMs = Date.parse(open.data.openedAt);
        const localMs = Date.parse(questionStartedAtIso.current || "");
        // Nikad ne pomiči sat unatrag (stari opened_at krade sekunde i onemogućuje pune bodove).
        if (
          Number.isFinite(serverOpenMs) &&
          Number.isFinite(localMs) &&
          serverOpenMs < localMs - 250
        ) {
          return open.data.openedAt;
        }
        if (!submittingRef.current) commitClock(open.data.openedAt, open.data.serverNow);
        return open.data.openedAt;
      });
    },
    [attemptId, dayKey, commitClock],
  );

  const loadGen = useRef(0);

  const loadQuiz = useCallback(async () => {
    const gen = ++loadGen.current;
    feedbackLock.current = false;
    setPhase("loading");
    setLoginRequired(false);
    try {
      const metaPromise = adventFetchMeta();
      const authPromise = authMe();
      const metaRes = await metaPromise;
      if (gen !== loadGen.current) return;
      if (isApiError(metaRes) || !metaRes.data) {
        setErrorMessage(metaRes.success ? "Metapodaci nisu dostupni." : metaRes.message);
        setPhase("error");
        return;
      }

      const localPlay = Boolean(metaRes.data.localTest) && isLocalhostBrowser();

      if (!localPlay) {
        const auth = await authPromise;
        if (!auth.success) {
          if (auth.code === "NETWORK_ERROR") {
            setLoginRequired(false);
            setErrorTitle("Kviz se nije učitao");
            setErrorMessage(auth.message);
            setPhase("error");
            return;
          }
          setLoginRequired(true);
          setErrorTitle("Prijava je potrebna");
          setErrorMessage("Za igranje adventskog kviza trebaš prijavljen i potvrđen MojPut račun.");
          setPhase("error");
          return;
        }
        const user = userFromAuthMe(auth);
        if (!user) {
          setLoginRequired(true);
          setPhase("error");
          return;
        }
      }

      const localOpenDays = listQuizDayKeys().slice(0, LOCAL_OPEN_QUIZ_DAY_COUNT);
      const requestedDay = params.dayKey?.trim() || "";
      const todayKey =
        !localPlay && metaRes.data.localTest ? getZagrebDayKey() : metaRes.data.todayKey;
      const resolvedDay = localPlay
        ? localOpenDays.includes(requestedDay)
          ? requestedDay
          : localOpenDays[0]
        : requestedDay || todayKey;
      const openingSavedDay =
        !localPlay && Boolean(requestedDay) && requestedDay !== todayKey;
      const quizOk = metaRes.data.quizActive !== false && metaRes.data.quizActive !== undefined
        ? metaRes.data.quizActive
        : metaRes.data.active;
      if (!localPlay && !quizOk && resolvedDay === todayKey && !openingSavedDay) {
        setErrorTitle("Danas nema novog kviza");
        setErrorMessage("Kviz traje 5.–24. prosinca. Na Božić (25. 12.) objavljujemo finalne rezultate.");
        setPhase("error");
        return;
      }
      if (!localPlay && !metaRes.data.active && !openingSavedDay) {
        const metaMe = await adventFetchMe();
        if (gen !== loadGen.current) return;
        const catchUp =
          metaMe.success && metaMe.data?.catchUpDayKey ? String(metaMe.data.catchUpDayKey) : null;
        if (!catchUp) {
          setErrorTitle("Sezona nije aktivna");
          setErrorMessage("Kviz je dostupan od 5. do 24. prosinca.");
          setPhase("error");
          return;
        }
      }

      const startRes = await adventStartDay(resolvedDay);
      if (gen !== loadGen.current || feedbackLock.current) return;
      if (!startRes.success) {
        const playedSummary = (startRes as { data?: { summary?: AdventCompletePayload } }).data?.summary;
        if (startRes.code === "ALREADY_PLAYED" && playedSummary) {
          setReviewMode(true);
          setFinalResults({
            ...playedSummary,
            dayKey: playedSummary.dayKey || resolvedDay,
            dayNumber: playedSummary.dayNumber ?? getDayNumberFromKey(resolvedDay),
            totalDurationMs: durationFromPlayedSummary(playedSummary),
          });
          setDayKey(resolvedDay);
          setPhase("results");
          return;
        }
        setErrorMessage(startRes.message || "Ne mogu pokrenuti kviz.");
        setPhase("error");
        return;
      }

      const data = startRes.data;
      if (!data?.questions?.length) {
        setErrorMessage("Pitanja za ovaj dan nisu stigla. Pokušaj ponovno.");
        setPhase("error");
        return;
      }
      setDayKey(data.dayKey);
      setDayNumber(data.dayNumber);
      setAttemptId(data.attemptId);
      setQuestions(data.questions);
      const merged = mergeAnsweredFromServer(data.answered);
      setAnsweredMap(merged);
      setIntegrityNotice(data.integrityReviewNotice || null);

      const total = data.questions.length || data.totalQuestions || ADVENT_QUESTIONS_PER_DAY;
      if (data.completed || allQuestionsAnswered(merged, total)) {
        setPhase("completing");
        const complete = await adventCompleteDay({ attemptId: data.attemptId, dayKey: data.dayKey });
        if (complete.success && complete.data) {
          setFinalResults(complete.data);
          setPhase("results");
        } else {
          setErrorMessage(complete.success ? "Završetak nije uspio." : complete.message);
          setPhase("error");
        }
        return;
      }

      const next = firstUnansweredIndex(merged, total);
      if (next === 0 && !data.pendingQuestionOpened) {
        setCurrentIndex(0);
        setPhase(data.integrityReviewNotice ? "integrityNotice" : "ready");
        return;
      }
      if (!quizStartedTracked.current) {
        quizStartedTracked.current = true;
        trackAdventQuizStarted(data.dayKey, data.dayNumber);
      }
      if (gen !== loadGen.current || feedbackLock.current) return;
      void beginQuestionRef.current(next, {
        attemptId: data.attemptId,
        dayKey: data.dayKey,
        openedAt: data.questionOpenedAt || undefined,
      });
    } catch {
      setErrorMessage("Greška mreže. Pokušaj ponovo.");
      setPhase("error");
    }
  }, [params.dayKey]);

  const beginQuestionRef = useRef(beginQuestion);
  beginQuestionRef.current = beginQuestion;

  useEffect(() => {
    void loadQuiz();
  }, [loadQuiz]);

  useEffect(() => {
    if (phase !== "results" || !finalResults || reviewMode || quizCompletedTracked.current) return;
    quizCompletedTracked.current = true;
    trackAdventQuizCompleted({
      day_key: finalResults.dayKey,
      day_number: finalResults.dayNumber ?? getDayNumberFromKey(finalResults.dayKey),
      total_score: finalResults.totalScore,
      questions_correct: finalResults.questionsCorrect,
      questions_answered: finalResults.questionsAnswered,
    });
  }, [phase, finalResults, reviewMode]);

  const submitConfirmed = async (timedOut = false, choiceId?: string) => {
    if (submittingRef.current) return;
    if (!attemptId || !dayKey || !currentQuestion) return;
    const isChoice = currentQuestion.type !== "text" && currentQuestion.type !== "distance";
    const payload = isChoice ? choiceId || selectedId || "" : answerText.trim();
    if (!timedOut && !payload) return;
    submittingRef.current = true;
    setSubmitError(null);
    setPhase("submitting");
    try {
      // Kratko pričekaj open (do 200 ms) da server cache ima sidro — ne blokiraj dulje.
      await Promise.race([
        openWaitRef.current.catch(() => null),
        new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 200)),
      ]);
      const shownIso = displayedAtRef.current || new Date().toISOString();
      const shownMs = Date.parse(shownIso);
      let answeredMs = Date.now();
      if (!timedOut && Number.isFinite(shownMs) && answeredMs - shownMs < ADVENT_MIN_DURATION_MS) {
        answeredMs = shownMs + ADVENT_MIN_DURATION_MS;
      }
      const res = await adventSubmitAnswer({
        attemptId,
        dayKey,
        questionIndex: currentIndex,
        selectedAnswer: payload,
        questionStartedAt: questionStartedAtIso.current,
        questionShownAt: shownIso,
        answeredAt: new Date(answeredMs).toISOString(),
        timedOut,
      });
      if (isApiError(res) || !res.data) {
        if (!res.success && res.code === "TOO_EARLY") {
          setPhase("playing");
          return;
        }
        setSubmitError(res.success ? "Odgovor nije spremljen. Pokušaj ponovo." : res.message);
        setPhase(isChoice ? "playing" : "confirm");
        return;
      }

      setAnsweredMap((prev) => ({
        ...prev,
        [currentIndex]: {
          questionIndex: currentIndex,
          selectedAnswer: payload,
          correct: res.data.correct,
          score: res.data.score,
          durationMs: 0,
          ...res.data,
        },
      }));
      setLastFeedback(res.data);
      feedbackLock.current = true;
      setPhase("feedback");
    } catch {
      const isChoice = currentQuestion?.type !== "text" && currentQuestion?.type !== "distance";
      setSubmitError("Greška mreže. Odgovor nije spremljen — pokušaj ponovo.");
      setPhase(isChoice ? "playing" : "confirm");
    } finally {
      submittingRef.current = false;
    }
  };

  const acceptSuggestion = async () => {
    if (!attemptId || !dayKey || !(lastFeedback?.suggestion || lastFeedback?.suggestionLabel) || acceptingSuggestion) return;
    setAcceptingSuggestion(true);
    try {
      const res = await adventAcceptSuggestion({
        attemptId,
        dayKey,
        questionIndex: currentIndex,
      });
      if (isApiError(res) || !res.data) {
        setSubmitError(res.success ? "Prijedlog nije prihvaćen." : res.message);
        return;
      }
      setLastFeedback(res.data);
      setAnsweredMap((prev) => ({
        ...prev,
        [currentIndex]: {
          ...(prev[currentIndex] || { questionIndex: currentIndex, selectedAnswer: res.data.suggestionLabel || "", durationMs: 0 }),
          correct: true,
          score: res.data.score,
          ...res.data,
        },
      }));
      setSubmitError(null);
    } finally {
      setAcceptingSuggestion(false);
    }
  };

  const expireQuizQuestion = () => {
    void submitConfirmed(true);
  };

  const finishQuiz = async () => {
    if (!attemptId || !dayKey) return;
    setPhase("completing");
    const res = await adventCompleteDay({ attemptId, dayKey });
    if (isApiError(res) || !res.data) {
      setErrorMessage(res.success ? "Završetak nije uspio." : res.message);
      setPhase("error");
      return;
    }
    setFinalResults(res.data);
    setPhase("results");
  };

  const onFeedbackNext = () => {
    const answered = lastFeedback?.progress.answered ?? answeredCount;
    const total = lastFeedback?.progress.total || questions.length || ADVENT_QUESTIONS_PER_DAY;
    if (answered >= total) {
      feedbackLock.current = false;
      void finishQuiz();
      return;
    }
    void beginQuestion(currentIndex + 1, { fromUser: true });
  };

  return (
    <AdventThemeWrapper>
      <Layout>
        <AdventPageSeo page="quiz" />
        <div className="relative min-h-screen advent-surface-primary">
          <div className="relative z-10 mx-auto w-full max-w-2xl px-4 pb-10 pt-8 sm:px-5 sm:pb-16 sm:pt-10">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <Link
                to="/adventska-liga"
                className="text-sm font-bold advent-text-muted hover:text-[hsl(var(--advent-ivory))] transition-colors"
              >
                ← Adventska liga
              </Link>
              <Link
                to="/profil"
                className="text-sm font-bold text-[hsl(var(--advent-gold))] hover:text-[hsl(var(--advent-ivory))] transition-colors"
              >
                Moj račun
              </Link>
              {dayKey ? (
                <span className="advent-glass-gold rounded-full px-3 py-1 text-xs font-bold text-[hsl(var(--advent-gold))]">
                  {dayKey}
                </span>
              ) : null}
            </div>

            {phase === "loading" || phase === "completing" ? <AdventQuizLoading /> : null}

            {phase === "integrityNotice" && integrityNotice ? (
              <AdventQuizIntegrityNotice
                title={integrityNotice.title}
                message={integrityNotice.message}
                onContinue={() => {
                  setIntegrityNotice(null);
                  setPhase("ready");
                }}
              />
            ) : null}

            {phase === "ready" && dayKey ? (
              <AdventQuizReadyCard
                dayNumber={dayNumber}
                dayKey={dayKey}
                questionCount={questions.length || ADVENT_QUESTIONS_PER_DAY}
                onStart={() => {
                  if (!quizStartedTracked.current) {
                    quizStartedTracked.current = true;
                    trackAdventQuizStarted(dayKey, dayNumber);
                  }
                  void beginQuestion(0, { fromUser: true });
                }}
              />
            ) : null}

            {phase === "error" ? (
              <AdventQuizError
                title={errorTitle}
                message={errorMessage}
                loginRequired={loginRequired}
                onRetry={loginRequired ? undefined : () => void loadQuiz()}
              />
            ) : null}

            {phase === "results" && finalResults ? (
              <AdventQuizDayResults results={finalResults} celebrate={!reviewMode} answersOpen={reviewMode} />
            ) : null}

            {(phase === "playing" || phase === "confirm" || phase === "submitting" || phase === "feedback") &&
            currentQuestion ? (
              <div className="space-y-5">
                <AdventQuizProgress
                  current={currentIndex}
                  total={scoredTotal}
                  bonus={bonusApart && Boolean(currentQuestion.bonus)}
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <AdventQuizLiveTimer
                    active={timerActive}
                    startedAtMs={questionStartedAtMs}
                    timeLimitSec={timeLimitSec}
                    mode={timerMode}
                    onExpire={expireQuizQuestion}
                  />
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentIndex}
                    variants={adventSlideLeft}
                    initial="hidden"
                    animate="visible"
                    exit="exit"
                  >
                    {phase === "playing" ||
                    (phase === "submitting" &&
                      currentQuestion.type !== "text" &&
                      currentQuestion.type !== "distance") ? (
                      <AdventQuizQuestionCard
                        question={currentQuestion}
                        dayNumber={dayNumber}
                        separateBonus={bonusApart}
                        selectedId={selectedId}
                        answerText={answerText}
                        disabled={phase !== "playing"}
                        onSelect={(id) => {
                          setSelectedId(id);
                          void submitConfirmed(false, id);
                        }}
                        onAnswerText={setAnswerText}
                        onContinueToConfirm={() => setPhase("confirm")}
                      />
                    ) : null}
                    {phase === "submitting" &&
                    currentQuestion.type !== "text" &&
                    currentQuestion.type !== "distance" ? (
                      <p className="mt-3 text-sm font-semibold text-[hsl(var(--advent-gold))]">Provjeravam odgovor…</p>
                    ) : null}
                    {phase === "playing" && submitError ? (
                      <p className="mt-3 text-sm font-semibold text-[hsl(0,70%,70%)]">{submitError}</p>
                    ) : null}

                    {(phase === "confirm" || phase === "submitting") &&
                    (currentQuestion.type === "text" || currentQuestion.type === "distance") ? (
                      <AdventQuizConfirmPanel
                        question={currentQuestion}
                        selectedId={selectedId || ""}
                        answerLabel={answerText.trim()}
                        submitting={phase === "submitting"}
                        errorMessage={submitError}
                        onBack={() => {
                          setSubmitError(null);
                          setPhase("playing");
                        }}
                        onSubmit={() => void submitConfirmed(false)}
                      />
                    ) : null}

                    {phase === "feedback" && lastFeedback ? (
                      <AdventQuizFeedbackCard
                        key={`${currentIndex}-${lastFeedback.suggestionLabel || lastFeedback.suggestion || "scored"}`}
                        correct={lastFeedback.correct}
                        score={lastFeedback.score}
                        explanation={lastFeedback.correct ? lastFeedback.explanation || lastFeedback.detail : null}
                        suggestion={lastFeedback.suggestion}
                        suggestionLabel={lastFeedback.suggestionLabel}
                        correctAnswerLabel={lastFeedback.correctAnswerLabel}
                        isLast={
                          lastFeedback.progress.answered >=
                          (lastFeedback.progress.total || questions.length || ADVENT_QUESTIONS_PER_DAY)
                        }
                        acceptingSuggestion={acceptingSuggestion}
                        suggestionError={submitError}
                        onAcceptSuggestion={
                          lastFeedback.suggestion || lastFeedback.suggestionLabel
                            ? () => void acceptSuggestion()
                            : undefined
                        }
                        onNext={onFeedbackNext}
                      />
                    ) : null}
                  </motion.div>
                </AnimatePresence>
              </div>
            ) : null}
          </div>
        </div>
      </Layout>
    </AdventThemeWrapper>
  );
};

export default AdventQuiz;
