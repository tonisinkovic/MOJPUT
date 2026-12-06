import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import Layout from "@/components/Layout";
import { AdventPageSeo } from "@/components/advent/AdventPageSeo";
import { AdventThemeWrapper } from "@/components/advent/AdventThemeWrapper";
import { AdventQuizConfirmPanel } from "@/components/advent-quiz/AdventQuizConfirmPanel";
import { AdventQuizReadyCard } from "@/components/advent-quiz/AdventQuizReadyCard";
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
import { authMe, userFromAuthMe } from "@/lib/auth";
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

const AdventQuiz = () => {
  const params = useParams();
  const location = useLocation();
  const [phase, setPhase] = useState<AdventQuizPhase>("loading");
  const [errorTitle, setErrorTitle] = useState("Kviz nije dostupan");
  const [errorMessage, setErrorMessage] = useState("");
  const [loginRequired, setLoginRequired] = useState(false);
  const [reviewMode, setReviewMode] = useState(false);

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
  const openingRef = useRef(false);

  useEffect(() => {
    void runAdventReferralCapture(location.search, location.pathname);
  }, [location.pathname, location.search]);

  const answeredCount = useMemo(() => Object.keys(answeredMap).length, [answeredMap]);
  const bonusApart = quizCountsBonusApart(dayKey);
  const scoredTotal = scoredQuestionTotal(dayKey, questions);
  const currentQuestion = useMemo(
    () => (questions.length ? questionByIndex(questions, currentIndex) : null),
    [questions, currentIndex],
  );

  const timerActive = phase === "playing" || phase === "confirm";
  const timeLimitSec = currentQuestion?.timeLimitSec || (currentQuestion?.index === 5 ? 10 : 30);
  const timerMode = currentQuestion?.type === "distance" ? "distance" : "timed";
  const questionArmed = questionStartedAtMs != null;

  const resetQuestionTimer = useCallback(() => {
    const now = Date.now();
    setQuestionStartedAtMs(now);
    questionStartedAtIso.current = new Date(now).toISOString();
  }, []);

  const beginQuestion = useCallback(
    async (index: number, ids?: { attemptId: number; dayKey: string; fromUser?: boolean }) => {
      if (feedbackLock.current && !ids?.fromUser) return;
      if (ids?.fromUser) feedbackLock.current = false;
      const attempt = ids?.attemptId ?? attemptId;
      const day = ids?.dayKey ?? dayKey;
      if (!attempt || !day) {
        setCurrentIndex(index);
        setSelectedId(null);
        setAnswerText("");
        setLastFeedback(null);
        setPhase("playing");
        resetQuestionTimer();
        return;
      }
      if (openingRef.current) return;
      openingRef.current = true;
      setCurrentIndex(index);
      setSelectedId(null);
      setAnswerText("");
      setLastFeedback(null);
      setQuestionStartedAtMs(null);
      questionStartedAtIso.current = null;
      setPhase("playing");
      try {
      const open = await adventOpenQuestion({ attemptId: attempt, dayKey: day, questionIndex: index });
      if (feedbackLock.current && !ids?.fromUser) return;
      if (isApiError(open) || !open.data) {
        setErrorMessage(open.success ? "Pitanje nije otvoreno." : open.message);
        setPhase("error");
        return;
      }
      const openedMs = Date.parse(open.data.openedAt);
      const serverNowMs = Date.parse(open.data.serverNow);
      const skew = Date.now() - serverNowMs;
      setQuestionStartedAtMs(openedMs + skew);
      questionStartedAtIso.current = open.data.openedAt;
      } finally {
        openingRef.current = false;
      }
    },
    [attemptId, dayKey, resetQuestionTimer],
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
      const seasonOpen = localPlay || Boolean(metaRes.data.active) || openingSavedDay;
      const mePromise = localPlay ? null : adventFetchMe();
      const startPromise = seasonOpen ? adventStartDay(resolvedDay) : null;
      const metaMe = mePromise ? await mePromise : null;
      const catchUp =
        metaMe?.success && metaMe.data?.catchUpDayKey ? String(metaMe.data.catchUpDayKey) : null;
      if (!localPlay && !metaRes.data.active && !catchUp && !openingSavedDay) {
        setErrorTitle("Sezona nije aktivna");
        setErrorMessage("Kviz je dostupan od 5. do 24. prosinca.");
        setPhase("error");
        return;
      }

      const startRes = startPromise ? await startPromise : await adventStartDay(resolvedDay);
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
      setDayKey(data.dayKey);
      setDayNumber(data.dayNumber);
      setAttemptId(data.attemptId);
      setQuestions(data.questions);
      const merged = mergeAnsweredFromServer(data.answered);
      setAnsweredMap(merged);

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
        setPhase("ready");
        return;
      }
      if (!quizStartedTracked.current) {
        quizStartedTracked.current = true;
        trackAdventQuizStarted(data.dayKey, data.dayNumber);
      }
      if (gen !== loadGen.current || feedbackLock.current) return;
      void beginQuestionRef.current(next, { attemptId: data.attemptId, dayKey: data.dayKey });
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
    if (!attemptId || !dayKey || !currentQuestion || !questionStartedAtIso.current) return;
    const isChoice = currentQuestion.type !== "text" && currentQuestion.type !== "distance";
    const payload = isChoice ? choiceId || selectedId || "" : answerText.trim();
    if (!timedOut && !payload) return;
    submittingRef.current = true;
    setSubmitError(null);
    setPhase("submitting");
    try {
      const res = await adventSubmitAnswer({
        attemptId,
        dayKey,
        questionIndex: currentIndex,
        selectedAnswer: payload,
        questionStartedAt: questionStartedAtIso.current,
        timedOut,
      });
      if (isApiError(res) || !res.data) {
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
                  {phase === "playing" && !questionArmed ? (
                    <p className="text-xs font-semibold advent-text-muted">Pripremam pitanje…</p>
                  ) : (
                    <AdventQuizLiveTimer
                      active={timerActive && questionArmed}
                      startedAtMs={questionStartedAtMs}
                      timeLimitSec={timeLimitSec}
                      mode={timerMode}
                      onExpire={expireQuizQuestion}
                    />
                  )}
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
                        disabled={phase !== "playing" || !questionArmed}
                        onSelect={(id) => {
                          setSelectedId(id);
                          void submitConfirmed(false, id);
                        }}
                        onAnswerText={setAnswerText}
                        onContinueToConfirm={() => setPhase("confirm")}
                      />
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
