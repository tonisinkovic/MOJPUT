"use strict";

const {
  loadAdventSeason,
  isDayKeyInSeason,
  resolveTodayDayKey,
  getDayPackage,
  getSanitizedDayQuestions,
  getFullQuestion,
  questionTotalForDay,
  persistAdventDayPackage,
  ADVENT_QUESTIONS_PER_DAY,
} = require("./adventLeagueData.cjs");
const {
  validateDayAttemptAccess,
  getAttemptForUser,
  getOrCreateDayAttempt,
  getQuestionTimingAnchorMs,
  saveQuestionAnswer,
  saveQuestionAnswerAndProgress,
  updateDayAttemptProgress,
  reopenDayAttempt,
  completeDayAttempt,
  getDayAttemptDetails,
  getUserAdventProgress,
  getQuestionOpenedAtMs,
  getCachedQuestionOpenedAtMs,
  openAdventQuestion,
  rememberAttemptLive,
  seedAttemptLiveLastAnswered,
  bumpAttemptLiveAfterAnswer,
  invalidateAttemptLiveCache,
  isMissingTableError,
  getQuestionAnswerRow,
  applyAcceptedSuggestion,
} = require("./adventLeagueDb.cjs");

/** Serijski persist po attemptu — feedback ide odmah, DB ne blokira UI. */
const answerPersistByAttempt = new Map();

function enqueueAnswerPersist(attemptId, task) {
  const prev = answerPersistByAttempt.get(attemptId) || Promise.resolve();
  const next = prev
    .catch(() => null)
    .then(task)
    .finally(() => {
      if (answerPersistByAttempt.get(attemptId) === next) answerPersistByAttempt.delete(attemptId);
    });
  answerPersistByAttempt.set(attemptId, next);
  return next;
}

async function flushAnswerPersists(attemptId) {
  const pending = answerPersistByAttempt.get(attemptId);
  if (!pending) return;
  try {
    await pending;
  } catch (err) {
    console.error("[advent/complete:flush]", err);
  }
}
const {
  validateAdventClientQuestionStart,
  resolveAdventPlayerDurationMs,
  capAdventDurationMs,
  getPublicScoring,
  resolveTimeLimitSec,
  ADVENT_MIN_DURATION_MS,
} = require("./adventLeagueScoring.cjs");
const { gradeAdventAnswer, questionTypeOf } = require("./adventLeagueGrading.cjs");

const OPTION_IDS = new Set(["a", "b", "c", "d"]);

function devTodayOverrideActive() {
  return process.env.NODE_ENV !== "production" && Boolean(String(process.env.ADVENT_DEV_TODAY_KEY || "").trim());
}

function parseIsoMs(value) {
  const t = Date.parse(String(value || ""));
  return Number.isFinite(t) ? t : NaN;
}

function apiFail(res, status, message, code) {
  const body = { success: false, message };
  if (code) body.code = code;
  return res.status(status).json(body);
}

function mapAnswerRow(a) {
  return {
    questionIndex: a.question_index,
    selectedAnswer: a.selected_answer,
    correct: Boolean(a.is_correct),
    score: a.score,
    durationMs: a.duration_ms,
  };
}

async function completedDayReview(db, userId, dayKey, questionCount) {
  const access = await validateDayAttemptAccess(db, userId, dayKey);
  if (!access.completed) return null;
  const details = await getDayAttemptDetails(db, access.attemptId);
  const answers = details?.answers || [];
  if (answers.length < questionCount) return null;
  return {
    success: false,
    message: "Ovaj dan je već riješen.",
    code: "ALREADY_PLAYED",
    data: {
      attemptId: access.attemptId,
      summary: {
        dayKey: details.day_key,
        dayNumber: getDayPackage(dayKey)?.dayNumber,
        totalScore: details.total_score,
        questionsCorrect: details.questions_correct,
        questionsAnswered: details.questions_answered,
        totalDurationMs: details.total_duration_ms,
        answers: await buildAttemptReview(db, dayKey, answers),
      },
    },
  };
}

const {
  getAdventSeasonLeaderboard,
  getAdventDailyLeaderboard,
  getAdventSeasonStandingForUser,
  getAdventDailyStandingForUser,
  publicEntry,
  invalidateAdventLeaderboardCache,
  DEFAULT_LIMIT,
  MAX_LIMIT,
} = require("./adventLeagueLeaderboard.cjs");

const { buildAdventUserProfile } = require("./adventLeagueProfile.cjs");
const {
  loadAdventSeasonForAdmin,
  loadAdventDaysForAdmin,
  saveAdventSeason,
  getDayByKey,
  upsertDay,
  upsertQuestion,
  deleteQuestion,
  listAllDays,
  getLeagueStats,
  loadScoringForAdmin,
  saveScoringForAdmin,
  listAdventResults,
  correctAdventAnswer,
} = require("./adventLeagueAdmin.cjs");
const {
  buildAttemptReview,
  createAnswerReport,
  listAnswerReports,
  acceptAnswerReport,
  rejectAnswerReport,
} = require("./adventAnswerReports.cjs");
const { buildResultsPdf, resultsToLines } = require("./adventLeaguePdf.cjs");
const { previewCsvImport, confirmCsvImport, CSV_TEMPLATE } = require("./adventLeagueCsvImport.cjs");
const {
  getOrCreateReferralCode,
  trackReferralVisit,
  claimReferralSignup,
  getReferralStatsForAdmin,
  buildPublicShareUrl,
  CODE_PATTERN,
} = require("./adventLeagueReferral.cjs");
const {
  getPublicPrizesPayload,
  getAdminPrizesPayload,
  savePrizesPartners,
} = require("./adventLeaguePrizes.cjs");
const {
  countQuizDays,
  getQuizEndDate,
  isSeasonActiveDay,
  isDayKeyQuizDay,
  isQuizDayUnlockedNow,
  listQuizDayKeys,
} = require("./adventSeason.cjs");
const {
  isDayKeyPlayableForUser,
  getReferralCatchUpDayKey,
  getUserLeagueJoinDayKey,
} = require("./adventLeagueCatchUp.cjs");
const {
  INTEGRITY_REVIEW_DAY_KEY,
  buildIntegrityReviewNotice,
} = require("./adventLeagueIntegrity.cjs");
const {
  getDrawStatusForUser,
  enterPrizeDraw,
  getDrawStats,
  listDrawEntrantsForAdmin,
  pickRandomDrawWinner,
} = require("./adventLeagueDraw.cjs");
const { isLocalQuizTestRequest, ensureLocalGuest, readGuestKey } = require("./adventLocalTest.cjs");
const { getAdventReminderStatus, optInAdventReminder } = require("./adventStartReminder.cjs");
const {
  listMyLeagues,
  createPrivateLeague,
  joinPrivateLeague,
  getLeagueDetail,
  renamePrivateLeague,
  removeLeagueMember,
  leavePrivateLeague,
} = require("./adventPrivateLeagues.cjs");

function registerAdventLeagueRoutes(app, db, { authMiddleware, optionalAuthMiddleware, adminMiddleware, getChatDayKey }) {
  function localOpenDayKeys() {
    return listQuizDayKeys().slice(0, 10);
  }

  function isLocalFirstDay(req, dayKey) {
    return isLocalQuizTestRequest(req) && localOpenDayKeys().includes(String(dayKey || ""));
  }

  async function attachLocalGuest(req) {
    if (!isLocalQuizTestRequest(req)) return false;
    const key = readGuestKey(req);
    if (!key) return false;
    const user = await ensureLocalGuest(db, key);
    if (!user) return false;
    req.user = { id: user.id, username: user.username, localQuizGuest: true };
    req.adventLocalTest = true;
    return true;
  }

  function hasBearer(req) {
    return /^Bearer\s+\S+/i.test(String(req.headers?.authorization || ""));
  }

  async function quizPlayer(req, res, next) {
    if (!hasBearer(req)) {
      try {
        if (await attachLocalGuest(req)) return next();
      } catch (err) {
        console.error("[advent/local-guest]", err);
        return apiFail(res, 500, "Lokalni gost nije spreman.");
      }
    }
    return authMiddleware(req, res, next);
  }

  async function quizViewer(req, res, next) {
    if (!hasBearer(req) && isLocalQuizTestRequest(req)) {
      try {
        await attachLocalGuest(req);
      } catch (err) {
        console.error("[advent/local-guest]", err);
      }
      return next();
    }
    return optionalAuthMiddleware(req, res, next);
  }

  app.get("/api/advent/meta", async (req, res) => {
    try {
      const season = loadAdventSeason();
      const localTest = isLocalQuizTestRequest(req);
      const todayKey = localTest ? season.startDate : resolveTodayDayKey(getChatDayKey);
      const active = localTest || isSeasonActiveDay(todayKey);
      const quizActive = localTest || isDayKeyQuizDay(todayKey);
      return res.json({
        success: true,
        data: {
          season: {
            year: season.year,
            startDate: season.startDate,
            quizEndDate: getQuizEndDate(season),
            endDate: season.endDate,
            timezone: season.timezone,
            scoringVersion: season.scoringVersion,
          },
          todayKey,
          active,
          quizActive,
          localTest,
          localTestDayKey: localTest ? season.startDate : null,
          totalDays: countQuizDays(season),
          questionsPerDay: ADVENT_QUESTIONS_PER_DAY,
          scoring: getPublicScoring(),
          serverNow: new Date().toISOString(),
        },
      });
    } catch (err) {
      console.error("[advent/meta]", err);
      return apiFail(res, 500, "Ne mogu učitati metapodatke lige.");
    }
  });

  /** Lagani ping koji dira Postgres — drži bazu budnom tijekom kviza (za razliku od /api/health). */
  app.get("/api/advent/warm", async (_req, res) => {
    try {
      await db.prepare("SELECT 1 AS ok").get();
      return res.status(200).json({ success: true, data: { ok: true, serverNow: new Date().toISOString() } });
    } catch (err) {
      console.error("[advent/warm]", err);
      return apiFail(res, 503, "Baza nije spremna.");
    }
  });

  app.get("/api/advent/me", authMiddleware, async (req, res) => {
    try {
      const progress = await getUserAdventProgress(db, req.user.id);
      const playedDays = progress.attempts.filter((a) => a.completed).map((a) => a.day_key);
      const scoresByDay = {};
      for (const a of progress.attempts) {
        if (a.completed) scoresByDay[a.day_key] = a.total_score;
      }
      const standing = await getAdventSeasonStandingForUser(db, req.user.id);
      const todayKey = resolveTodayDayKey(getChatDayKey);
      const catchUpDayKey = await getReferralCatchUpDayKey(db, req.user.id, todayKey);
      const joinDayKey = (await getUserLeagueJoinDayKey(db, req.user.id)) || loadAdventSeason().startDate;
      const prizeDraw = await getDrawStatusForUser(db, req.user.id);
      return res.json({
        success: true,
        data: {
          totalScore: progress.totalScore,
          daysPlayed: progress.daysPlayed,
          playedDays,
          scoresByDay,
          attempts: progress.attempts,
          seasonRank: standing?.rank ?? null,
          catchUpDayKey,
          joinDayKey,
          prizeDraw,
          startReminder: await getAdventReminderStatus(db, req.user.id),
        },
      });
    } catch (err) {
      console.error("[advent/me]", err);
      return apiFail(res, 500, "Ne mogu učitati tvoj napredak.");
    }
  });

  app.post("/api/advent/remind-me", authMiddleware, async (req, res) => {
    try {
      const data = await optInAdventReminder(db, req.user);
      return res.json({ success: true, data });
    } catch (err) {
      if (err?.status) return apiFail(res, err.status, err.message);
      console.error("[advent/remind-me]", err);
      return apiFail(res, 500, "Podsjetnik nije spremljen.");
    }
  });

  app.get("/api/advent/profile", authMiddleware, async (req, res) => {
    try {
      const todayKey = resolveTodayDayKey(getChatDayKey);
      const profile = await buildAdventUserProfile(db, req.user.id, todayKey);
      return res.json({ success: true, data: profile });
    } catch (err) {
      console.error("[advent/profile]", err);
      return apiFail(res, 500, "Ne mogu učitati Advent profil.");
    }
  });

  app.get("/api/advent/leaderboard", quizViewer, async (req, res) => {
    try {
      const scope = String(req.query.scope || "season").toLowerCase();
      const limit = Math.min(MAX_LIMIT, Math.max(1, Number(req.query.limit) || DEFAULT_LIMIT));
      const offset = Math.max(0, Number(req.query.offset) || 0);
      const viewerId = req.user?.id ?? null;

      if (scope === "day") {
        const dayKey = String(req.query.dayKey || "").trim();
        if (!dayKey || !isDayKeyInSeason(dayKey)) {
          return apiFail(res, 400, "Nedostaje ili je nevaljan dayKey za dnevnu ljestvicu.");
        }
        const [page, standing] = await Promise.all([
          getAdventDailyLeaderboard(db, dayKey, limit, offset),
          viewerId ? getAdventDailyStandingForUser(db, viewerId, dayKey) : Promise.resolve(null),
        ]);
        return res.json({
          success: true,
          data: {
            scope: "day",
            dayKey,
            entries: page.entries.map((e) => publicEntry(e, viewerId)),
            total: page.total,
            limit: page.limit,
            offset: page.offset,
            self: standing ? { ...standing, isYou: true } : null,
          },
        });
      }

      if (scope !== "season") {
        return apiFail(res, 400, "scope mora biti 'season' ili 'day'.");
      }

      const [page, standing] = await Promise.all([
        getAdventSeasonLeaderboard(db, limit, offset),
        viewerId ? getAdventSeasonStandingForUser(db, viewerId) : Promise.resolve(null),
      ]);

      return res.json({
        success: true,
        data: {
          scope: "season",
          entries: page.entries.map((e) => publicEntry(e, viewerId)),
          total: page.total,
          limit: page.limit,
          offset: page.offset,
          self: standing ? { ...standing, isYou: true } : null,
        },
      });
    } catch (err) {
      console.error("[advent/leaderboard]", err);
      return apiFail(res, 500, "Ne mogu učitati ljestvicu.");
    }
  });

  app.post("/api/advent/start", quizPlayer, async (req, res) => {
    try {
      const dayKey = String(req.body?.dayKey || "").trim();
      const localFirst = isLocalFirstDay(req, dayKey);
      const todayKey = localFirst ? dayKey : resolveTodayDayKey(getChatDayKey);

      if (!dayKey || !isDayKeyInSeason(dayKey)) {
        return apiFail(res, 400, "Nevaljan dan kviza.");
      }
      const dayPackage = getDayPackage(dayKey);
      const questionCountForReview = questionTotalForDay(dayKey);
      if (!dayPackage || !questionCountForReview) {
        return apiFail(res, 500, "Pitanja za ovaj dan nisu dostupna.");
      }
      const savedReview = await completedDayReview(db, req.user.id, dayKey, questionCountForReview);
      if (savedReview) {
        return res.status(409).json(savedReview);
      }
      const open = await isDayKeyPlayableForUser(db, req.user.id, dayKey, todayKey);
      if (!open) {
        return apiFail(res, 403, "Kviz za ovaj dan još nije otvoren ili je već prošao.", "DAY_NOT_OPEN");
      }
      if (!localFirst && dayKey === todayKey && !devTodayOverrideActive() && !isQuizDayUnlockedNow(dayKey)) {
        return apiFail(
          res,
          403,
          "Današnji kviz još nije otvoren. Prvi dan u 10:00, zatim svaki dan u ponoć (Zagreb).",
          "DAY_NOT_OPEN",
        );
      }
      const day = dayPackage;
      const questionCount = questionCountForReview;

      const access = await validateDayAttemptAccess(db, req.user.id, dayKey);
      if (access.completed) {
        await reopenDayAttempt(db, access.attemptId);
      }

      let attemptId = access.attemptId;
      if (!access.exists) {
        const created = await getOrCreateDayAttempt(db, req.user.id, dayKey);
        attemptId = created.id;
      }

      const details = await getDayAttemptDetails(db, attemptId);
      const rawAnswers = details?.answers || [];
      const answered = rawAnswers.map(mapAnswerRow);
      const openedMs = await getQuestionOpenedAtMs(db, attemptId, answered.length);
      const pendingQuestionOpened = Number.isFinite(openedMs);
      // Zagrij cache odmah na startu — prvi answer ne ide po Postgres za attempt red.
      const startedAttempt = await getAttemptForUser(db, attemptId, req.user.id);
      if (startedAttempt) {
        rememberAttemptLive(startedAttempt);
        const lastRaw = rawAnswers[rawAnswers.length - 1];
        const lastMs = Date.parse(String(lastRaw?.answered_at || ""));
        if (Number.isFinite(lastMs)) seedAttemptLiveLastAnswered(attemptId, lastMs);
      }

      const alreadyStarted = answered.length > 0 || pendingQuestionOpened;
      let integrityReviewNotice = null;
      if (!alreadyStarted && dayKey === INTEGRITY_REVIEW_DAY_KEY) {
        const progress = await getUserAdventProgress(db, req.user.id);
        integrityReviewNotice = buildIntegrityReviewNotice({
          dayKey,
          totalScore: progress.totalScore,
          alreadyStarted: false,
        });
      }

      return res.json({
        success: true,
        data: {
          attemptId,
          dayKey,
          dayNumber: day.dayNumber,
          questions: getSanitizedDayQuestions(dayKey),
          answered,
          completed: false,
          totalQuestions: questionCount,
          pendingQuestionOpened,
          questionOpenedAt: pendingQuestionOpened ? new Date(openedMs).toISOString() : null,
          integrityReviewNotice,
          serverNow: new Date().toISOString(),
        },
      });
    } catch (err) {
      console.error("[advent/start]", err);
      return apiFail(res, 500, "Ne mogu pokrenuti kviz.");
    }
  });

  app.post("/api/advent/question-open", quizPlayer, async (req, res) => {
    try {
      const attemptId = Number(req.body?.attemptId);
      const dayKey = String(req.body?.dayKey || "").trim();
      const questionIndex = Number(req.body?.questionIndex);
      const localFirst = isLocalFirstDay(req, dayKey);
      const todayKey = localFirst ? dayKey : resolveTodayDayKey(getChatDayKey);
      if (!attemptId || !dayKey || !Number.isInteger(questionIndex)) {
        return apiFail(res, 400, "Nedostaju podaci pitanja.");
      }
      if (dayKey !== todayKey) {
        const openDay = await isDayKeyPlayableForUser(db, req.user.id, dayKey, todayKey);
        if (!openDay) return apiFail(res, 403, "Kviz nije otvoren za ovaj dan.", "DAY_NOT_OPEN");
      } else if (!isDayKeyQuizDay(dayKey)) {
        return apiFail(res, 403, "Kviz nije otvoren za ovaj dan.", "DAY_NOT_OPEN");
      }
      const questionCount = questionTotalForDay(dayKey);
      if (!questionCount || questionIndex < 0 || questionIndex >= questionCount) {
        return apiFail(res, 400, "Nevaljan indeks pitanja.");
      }
      const question = getFullQuestion(dayKey, questionIndex);
      if (!question) return apiFail(res, 404, "Pitanje nije pronađeno.");
      const attempt = await getAttemptForUser(db, attemptId, req.user.id);
      if (!attempt) return apiFail(res, 403, "Pokušaj nije pronađen.");
      if (attempt.day_key !== dayKey) return apiFail(res, 400, "Dan ne odgovara pokušaju.");
      if (attempt.completed) return apiFail(res, 409, "Kviz je već završen.", "ALREADY_COMPLETED");
      if (questionIndex !== attempt.questions_answered) {
        return apiFail(res, 400, "Odgovori na pitanja redom.", "OUT_OF_ORDER");
      }
      let openedAt;
      try {
        openedAt = await openAdventQuestion(db, attemptId, questionIndex);
      } catch (err) {
        if (isMissingTableError(err)) {
          openedAt = new Date().toISOString();
        } else {
          throw err;
        }
      }
      return res.json({
        success: true,
        data: {
          openedAt,
          serverNow: new Date().toISOString(),
          timeLimitSec: resolveTimeLimitSec(question),
          questionIndex,
        },
      });
    } catch (err) {
      console.error("[advent/question-open]", err);
      return apiFail(res, 500, "Ne mogu otvoriti pitanje.");
    }
  });

  app.post("/api/advent/answer", quizPlayer, async (req, res) => {
    const receivedAtMs = Date.now();
    let saveMs = 0;
    try {
      const attemptId = Number(req.body?.attemptId);
      const dayKey = String(req.body?.dayKey || "").trim();
      const questionIndex = Number(req.body?.questionIndex);
      const rawAnswer = String(req.body?.selectedAnswer ?? "").trim().slice(0, 200);
      const questionStartedAt = req.body?.questionStartedAt;
      const timedOut = Boolean(req.body?.timedOut);

      const localFirst = isLocalFirstDay(req, dayKey);
      const todayKey = localFirst ? dayKey : resolveTodayDayKey(getChatDayKey);
      if (!attemptId || !dayKey || !Number.isInteger(questionIndex)) {
        return apiFail(res, 400, "Nedostaju podaci odgovora.");
      }
      // Današnji dan: bez DB catch-up upita. Ostali dani: referral nadoknada.
      if (dayKey !== todayKey) {
        const openAnswer = await isDayKeyPlayableForUser(db, req.user.id, dayKey, todayKey);
        if (!openAnswer) {
          return apiFail(res, 403, "Kviz nije otvoren za ovaj dan.", "DAY_NOT_OPEN");
        }
      } else if (!isDayKeyQuizDay(dayKey)) {
        return apiFail(res, 403, "Kviz nije otvoren za ovaj dan.", "DAY_NOT_OPEN");
      }
      if (!localFirst && dayKey === todayKey && !devTodayOverrideActive() && !isQuizDayUnlockedNow(dayKey)) {
        return apiFail(res, 403, "Današnji kviz još nije otvoren.", "DAY_NOT_OPEN");
      }
      const questionCount = questionTotalForDay(dayKey);
      if (!questionCount || questionIndex < 0 || questionIndex >= questionCount) {
        return apiFail(res, 400, "Nevaljan indeks pitanja.");
      }

      const question = getFullQuestion(dayKey, questionIndex);
      if (!question) return apiFail(res, 404, "Pitanje nije pronađeno.");

      // Cache-first: nakon start/open nema SELECT na attempt/opens prije save-a.
      const attempt = await getAttemptForUser(db, attemptId, req.user.id);
      if (!attempt) return apiFail(res, 403, "Pokušaj nije pronađen.");
      if (attempt.day_key !== dayKey) return apiFail(res, 400, "Dan ne odgovara pokušaju.");
      if (attempt.completed) {
        return apiFail(res, 409, "Kviz je već završen.", "ALREADY_COMPLETED");
      }
      if (questionIndex !== attempt.questions_answered) {
        return apiFail(res, 400, "Odgovori na pitanja redom.", "OUT_OF_ORDER");
      }

      // Cache / klijentski prikaz — izbjegni SELECT na opens dok igrač čeka feedback.
      let openedMs = getCachedQuestionOpenedAtMs(attemptId, questionIndex);
      if (!Number.isFinite(openedMs) && !req.body?.questionShownAt) {
        openedMs = await getQuestionOpenedAtMs(db, attemptId, questionIndex);
      }
      const serverAnchorMs = Number.isFinite(openedMs)
        ? openedMs
        : await getQuestionTimingAnchorMs(db, attemptId, questionIndex, attempt);
      if (!Number.isFinite(serverAnchorMs)) {
        return apiFail(res, 400, "Prethodno pitanje nije odgovoreno.", "OUT_OF_ORDER");
      }
      const shownAtMs = parseIsoMs(req.body?.questionShownAt);
      const clientStartedMs = parseIsoMs(questionStartedAt);
      // Preferiraj trenutak prikaza na klijentu — lokalni timer kreće prije question-open RTT-a.
      const timingBaseMs = Number.isFinite(shownAtMs) ? shownAtMs : clientStartedMs;
      const clientTimingError = validateAdventClientQuestionStart(timingBaseMs, serverAnchorMs, receivedAtMs);
      if (clientTimingError) return apiFail(res, 400, clientTimingError, "INVALID_TIMING");

      const limitMs = resolveTimeLimitSec(question) * 1000;
      const durationMs = capAdventDurationMs(
        resolveAdventPlayerDurationMs({
          openedAtMs: serverAnchorMs,
          receivedAtMs,
          shownAtMs,
          answeredAtMs: parseIsoMs(req.body?.answeredAt),
          limitMs,
          timedOut,
        }),
      );
      const graceMs = 1500;
      if (timedOut && durationMs + 750 < limitMs) {
        return apiFail(res, 400, "Vrijeme za ovo pitanje još nije isteklo.", "TOO_EARLY");
      }
      const expired = timedOut || durationMs > limitMs + graceMs;
      if (!expired && durationMs < ADVENT_MIN_DURATION_MS) {
        return apiFail(res, 400, "Odgovor je prebrz (sumnja na automatizirani unos).", "INVALID_TIMING");
      }

      const type = questionTypeOf(question);
      let selectedAnswer = rawAnswer;
      if (!expired && type === "choice") {
        selectedAnswer = rawAnswer.toLowerCase();
        if (!OPTION_IDS.has(selectedAnswer)) {
          return apiFail(res, 400, "Odaberi jednu od ponuđenih opcija.");
        }
      }

      const graded = gradeAdventAnswer(question, selectedAnswer, Math.min(durationMs, limitMs), { expired });
      const isCorrect = graded.correct;
      const breakdown = graded.breakdown;

      const progress = {
        answered: Number(attempt.questions_answered) + 1,
        correct: Number(attempt.questions_correct) + (isCorrect ? 1 : 0),
        totalScore: Number(attempt.total_score) + (Number(breakdown.totalScore) || 0),
        totalDuration: Number(attempt.total_duration_ms) + (Number(durationMs) || 0),
      };
      // Optimistički bump cachea — sljedeće pitanje ne čeka Postgres.
      bumpAttemptLiveAfterAnswer(attemptId, progress, receivedAtMs);

      const saveParams = {
        attemptId,
        userId: req.user.id,
        dayKey,
        questionIndex,
        selectedAnswer,
        isCorrect,
        score: breakdown.totalScore,
        durationMs,
        prevAnswered: attempt.questions_answered,
        prevCorrect: attempt.questions_correct,
        prevTotalScore: attempt.total_score,
        prevTotalDuration: attempt.total_duration_ms,
      };

      // Persist u pozadini (serijski po attemptu). Feedback ide odmah — DB wake više ne drži UI 5–10 s.
      enqueueAnswerPersist(attemptId, async () => {
        const saveStarted = Date.now();
        try {
          await saveQuestionAnswerAndProgress(db, saveParams);
          invalidateAdventLeaderboardCache();
          saveMs = Date.now() - saveStarted;
        } catch (err) {
          if (err?.code === "DUPLICATE_ANSWER" || err?.code === "OUT_OF_ORDER") return;
          try {
            await saveQuestionAnswerAndProgress(db, saveParams);
            invalidateAdventLeaderboardCache();
          } catch (err2) {
            console.error("[advent/answer:persist:retry]", err2);
            invalidateAttemptLiveCache(attemptId);
            throw err2;
          }
        }
      });

      res.setHeader("Server-Timing", `total;dur=${Date.now() - receivedAtMs}, save;dur=0;desc="async"`);
      return res.json({
        success: true,
        data: {
          questionIndex,
          correct: isCorrect,
          score: breakdown.totalScore,
          breakdown: {
            baseScore: breakdown.baseScore,
            timeBonus: breakdown.timeBonus,
          },
          explanation: isCorrect ? question.explanation || graded.detail || null : null,
          detail: graded.detail || null,
          suggestion: graded.suggestion || null,
          suggestionLabel: graded.suggestionLabel || null,
          correctAnswerLabel: graded.correctAnswerLabel || null,
          timedOut: Boolean(graded.timedOut),
          progress: {
            answered: progress.answered,
            total: questionCount,
            correctCount: progress.correct,
            totalScore: progress.totalScore,
          },
        },
      });
    } catch (err) {
      console.error("[advent/answer]", err);
      return apiFail(res, 500, "Ne mogu spremiti odgovor.");
    }
  });

  app.post("/api/advent/answer/accept-suggestion", quizPlayer, async (req, res) => {
    try {
      const attemptId = Number(req.body?.attemptId);
      const dayKey = String(req.body?.dayKey || "").trim();
      const questionIndex = Number(req.body?.questionIndex);
      const localFirst = isLocalFirstDay(req, dayKey);
      const todayKey = localFirst ? dayKey : resolveTodayDayKey(getChatDayKey);
      if (!attemptId || !dayKey || !Number.isInteger(questionIndex)) {
        return apiFail(res, 400, "Nedostaju podaci odgovora.");
      }
      const openAnswer = await isDayKeyPlayableForUser(db, req.user.id, dayKey, todayKey);
      if (!openAnswer) return apiFail(res, 403, "Kviz nije otvoren za ovaj dan.", "DAY_NOT_OPEN");
      const attempt = await getAttemptForUser(db, attemptId, req.user.id);
      if (!attempt) return apiFail(res, 403, "Pokušaj nije pronađen.");
      if (attempt.day_key !== dayKey) return apiFail(res, 400, "Dan ne odgovara pokušaju.");
      if (attempt.completed) return apiFail(res, 409, "Kviz je već završen.", "ALREADY_COMPLETED");
      if (questionIndex !== attempt.questions_answered - 1) {
        return apiFail(res, 400, "Prijedlog vrijedi samo za zadnje pitanje.", "OUT_OF_ORDER");
      }
      const question = getFullQuestion(dayKey, questionIndex);
      if (!question || questionTypeOf(question) !== "text") {
        return apiFail(res, 400, "Ovo pitanje nema prijedlog odgovora.");
      }
      const row = await getQuestionAnswerRow(db, attemptId, questionIndex);
      if (!row || Number(row.is_correct) === 1) {
        return apiFail(res, 400, "Prijedlog više nije dostupan.");
      }
      const limitMs = resolveTimeLimitSec(question) * 1000;
      const durationMs = Number(row.duration_ms) || 0;
      if (durationMs > limitMs + 1500) {
        return apiFail(res, 400, "Vrijeme je isteklo, prijedlog više ne vrijedi.");
      }
      const check = gradeAdventAnswer(question, row.selected_answer, Math.min(durationMs, limitMs), { expired: false });
      if (!check.suggestionLabel) return apiFail(res, 400, "Nema bliskog odgovora za prihvat.");
      const awarded = gradeAdventAnswer(question, check.suggestionLabel, Math.min(durationMs, limitMs), { expired: false });
      await applyAcceptedSuggestion(db, {
        attemptId,
        questionIndex,
        selectedAnswer: check.suggestionLabel,
        score: awarded.score,
      });
      const progress = await updateDayAttemptProgress(db, attemptId);
      return res.json({
        success: true,
        data: {
          questionIndex,
          correct: true,
          score: awarded.score,
          breakdown: {
            baseScore: awarded.breakdown.baseScore,
            timeBonus: awarded.breakdown.timeBonus,
          },
          explanation: question.explanation || null,
          detail: null,
          suggestion: null,
          suggestionLabel: null,
          correctAnswerLabel: null,
          timedOut: false,
          progress: {
            answered: progress.answered,
            total: questionTotalForDay(dayKey),
            correctCount: progress.correct,
            totalScore: progress.totalScore,
          },
        },
      });
    } catch (err) {
      if (err?.code === "SUGGESTION_NOT_APPLIED") {
        return apiFail(res, 400, "Prijedlog više nije dostupan.");
      }
      console.error("[advent/answer/accept-suggestion]", err);
      return apiFail(res, 500, "Ne mogu prihvatiti prijedlog.");
    }
  });

  app.post("/api/advent/complete", quizPlayer, async (req, res) => {
    try {
      const attemptId = Number(req.body?.attemptId);
      const dayKey = String(req.body?.dayKey || "").trim();
      const localFirst = isLocalFirstDay(req, dayKey);
      const todayKey = localFirst ? dayKey : resolveTodayDayKey(getChatDayKey);

      if (!attemptId || !dayKey) return apiFail(res, 400, "Nedostaju podaci.");
      const questionCount = questionTotalForDay(dayKey);
      if (!questionCount) return apiFail(res, 500, "Pitanja za ovaj dan nisu dostupna.");

      // Flush async answer persist, pa provjeri DB (ne in-memory cache) — inače complete
      // može proći dok zadnji INSERT još nije upisan i bodovi nestanu.
      await flushAnswerPersists(attemptId);
      invalidateAttemptLiveCache(attemptId);

      const openComplete = await isDayKeyPlayableForUser(db, req.user.id, dayKey, todayKey);
      if (!openComplete) {
        return apiFail(res, 403, "Kviz nije otvoren za ovaj dan.", "DAY_NOT_OPEN");
      }
      if (!localFirst && dayKey === todayKey && !devTodayOverrideActive() && !isQuizDayUnlockedNow(dayKey)) {
        return apiFail(res, 403, "Današnji kviz još nije otvoren.", "DAY_NOT_OPEN");
      }

      let attempt = await getAttemptForUser(db, attemptId, req.user.id);
      if (!attempt) return apiFail(res, 403, "Pokušaj nije pronađen.");
      if (attempt.day_key !== dayKey) return apiFail(res, 400, "Dan ne odgovara pokušaju.");

      if (attempt.completed) {
        return apiFail(res, 409, "Kviz je već završen.", "ALREADY_COMPLETED");
      }

      let progress = await updateDayAttemptProgress(db, attemptId);
      for (let retry = 0; retry < 4 && progress.answered < questionCount; retry += 1) {
        await new Promise((resolve) => setTimeout(resolve, 120));
        await flushAnswerPersists(attemptId);
        invalidateAttemptLiveCache(attemptId);
        progress = await updateDayAttemptProgress(db, attemptId);
      }
      if (progress.answered < questionCount) {
        return apiFail(
          res,
          400,
          `Odgovori na svih ${questionCount} pitanja prije završetka.`,
          "INCOMPLETE",
        );
      }

      try {
        await completeDayAttempt(db, attemptId);
      } catch (err) {
        if (err?.code === "ALREADY_COMPLETED") {
          return apiFail(res, 409, "Kviz je već završen.", "ALREADY_COMPLETED");
        }
        throw err;
      }
      invalidateAdventLeaderboardCache();
      invalidateAttemptLiveCache(attemptId);

      const details = await getDayAttemptDetails(db, attemptId);
      return res.json({
        success: true,
        data: {
          dayKey: details.day_key,
          dayNumber: getDayPackage(dayKey)?.dayNumber,
          totalScore: details.total_score,
          questionsCorrect: details.questions_correct,
          questionsAnswered: details.questions_answered,
          totalDurationMs: details.total_duration_ms,
          answers: await buildAttemptReview(db, dayKey, details.answers),
        },
      });
    } catch (err) {
      console.error("[advent/complete]", err);
      return apiFail(res, 500, "Ne mogu završiti kviz.");
    }
  });

  app.post("/api/advent/reports", quizPlayer, async (req, res) => {
    try {
      const report = await createAnswerReport(db, req.user.id, req.body?.answerId);
      return res.json({ success: true, data: report });
    } catch (err) {
      if (err?.status) return apiFail(res, err.status, err.message);
      console.error("[advent/reports]", err);
      return apiFail(res, 500, "Prijava nije spremljena.");
    }
  });

  app.get("/api/advent/day/:dayKey", authMiddleware, async (req, res) => {
    try {
      const dayKey = String(req.params.dayKey || "").trim();
      if (!isDayKeyInSeason(dayKey)) return apiFail(res, 404, "Dan nije u sezoni.");

      const todayKey = resolveTodayDayKey(getChatDayKey);
      const access = await validateDayAttemptAccess(db, req.user.id, dayKey);
      const isOpen = await isDayKeyPlayableForUser(db, req.user.id, dayKey, todayKey);

      return res.json({
        success: true,
        data: {
          dayKey,
          isToday: dayKey === todayKey,
          isOpen,
          hasAttempt: access.exists,
          completed: access.completed,
        },
      });
    } catch (err) {
      console.error("[advent/day]", err);
      return apiFail(res, 500, "Ne mogu provjeriti dan.");
    }
  });
  app.get("/api/advent/prizes", async (_req, res) => {
    try {
      const data = getPublicPrizesPayload();
      return res.json({ success: true, data });
    } catch (err) {
      console.error("[advent/prizes]", err);
      return apiFail(res, 500, "Ne mogu učitati nagrade.");
    }
  });

  app.get("/api/advent/referral/me", authMiddleware, async (req, res) => {
    try {
      const code = await getOrCreateReferralCode(db, req.user.id);
      const xfProto = String(req.get("x-forwarded-proto") || req.protocol || "https").split(",")[0].trim();
      const host = String(req.get("x-forwarded-host") || req.get("host") || "mojput.com").split(",")[0].trim();
      const origin = `${xfProto}://${host}`;
      const shareUrl = buildPublicShareUrl(origin, "/adventska-liga", code);
      return res.json({
        success: true,
        data: { code, shareUrl, path: "/adventska-liga" },
      });
    } catch (err) {
      console.error("[advent/referral/me]", err);
      return apiFail(res, 500, "Ne mogu generirati referral link.");
    }
  });

  app.post("/api/advent/referral/track-visit", optionalAuthMiddleware, async (req, res) => {
    try {
      const code = String(req.body?.code || "").trim().toLowerCase();
      if (!CODE_PATTERN.test(code)) {
        return apiFail(res, 400, "Nevaljan referral kod.");
      }
      const landingPath = String(req.body?.landingPath || req.body?.path || "").trim();
      const result = await trackReferralVisit(db, req, { code, landingPath });
      return res.json({ success: true, data: result });
    } catch (err) {
      console.error("[advent/referral/track-visit]", err);
      return apiFail(res, 500, "Praćenje posjeta nije uspjelo.");
    }
  });

  app.post("/api/advent/referral/claim", authMiddleware, async (req, res) => {
    try {
      const code = String(req.body?.code || "").trim().toLowerCase();
      if (!CODE_PATTERN.test(code)) {
        return apiFail(res, 400, "Nevaljan referral kod.");
      }
      const result = await claimReferralSignup(db, req.user.id, code);
      if (!result.ok) {
        return apiFail(res, 400, result.message || "Referral nije moguće povezati.", result.code);
      }
      return res.json({ success: true, data: result });
    } catch (err) {
      console.error("[advent/referral/claim]", err);
      return apiFail(res, 500, "Referral claim nije uspio.");
    }
  });

  app.get("/api/advent/draw/me", authMiddleware, async (req, res) => {
    try {
      const status = await getDrawStatusForUser(db, req.user.id);
      return res.json({ success: true, data: status });
    } catch (err) {
      console.error("[advent/draw/me]", err);
      return apiFail(res, 500, "Ne mogu učitati nagradnu igru.");
    }
  });

  app.post("/api/advent/draw/enter", authMiddleware, async (req, res) => {
    try {
      const result = await enterPrizeDraw(db, req.user.id);
      return res.json({ success: true, data: result });
    } catch (err) {
      console.error("[advent/draw/enter]", err);
      return apiFail(res, 500, "Prijava u nagradnu igru nije uspjela.");
    }
  });

  app.get("/api/advent/leagues/mine", authMiddleware, async (req, res) => {
    try {
      const leagues = await listMyLeagues(db, req.user.id);
      return res.json({ success: true, data: { leagues } });
    } catch (err) {
      console.error("[advent/leagues/mine]", err);
      return apiFail(res, 500, "Ne mogu učitati tvoje lige.");
    }
  });

  app.post("/api/advent/leagues", authMiddleware, async (req, res) => {
    try {
      const league = await createPrivateLeague(db, req.user.id, req.body?.name);
      return res.json({ success: true, data: { league } });
    } catch (err) {
      if (err?.status) return apiFail(res, err.status, err.message);
      console.error("[advent/leagues]", err);
      return apiFail(res, 500, "Liga nije kreirana. Pokušaj ponovno.");
    }
  });

  app.post("/api/advent/leagues/join", authMiddleware, async (req, res) => {
    try {
      const result = await joinPrivateLeague(db, req.user.id, req.body?.code);
      return res.json({ success: true, data: result });
    } catch (err) {
      if (err?.status) return apiFail(res, err.status, err.message, err.status === 404 ? "LEAGUE_NOT_FOUND" : undefined);
      console.error("[advent/leagues/join]", err);
      return apiFail(res, 500, "Pridruživanje ligi nije uspjelo. Pokušaj ponovno.");
    }
  });

  app.get("/api/advent/leagues/:id", authMiddleware, async (req, res) => {
    try {
      const todayKey = resolveTodayDayKey(getChatDayKey);
      const data = await getLeagueDetail(db, req.user.id, req.params.id, {
        scope: String(req.query.scope || "season").toLowerCase(),
        dayKey: isDayKeyInSeason(todayKey) ? todayKey : null,
      });
      if (!data) return apiFail(res, 404, "Liga nije pronađena ili više nisi njezin član.", "LEAGUE_NOT_FOUND");
      res.set("Cache-Control", "no-store");
      return res.json({ success: true, data });
    } catch (err) {
      console.error("[advent/leagues/:id]", err);
      return apiFail(res, 500, "Ne mogu učitati ligu.");
    }
  });

  app.patch("/api/advent/leagues/:id", authMiddleware, async (req, res) => {
    try {
      const league = await renamePrivateLeague(db, req.user.id, req.params.id, req.body?.name);
      return res.json({ success: true, data: { league } });
    } catch (err) {
      if (err?.status) return apiFail(res, err.status, err.message, err.status === 404 ? "LEAGUE_NOT_FOUND" : undefined);
      console.error("[advent/leagues/rename]", err);
      return apiFail(res, 500, "Naziv lige nije promijenjen. Pokušaj ponovno.");
    }
  });

  app.delete("/api/advent/leagues/:id/members/:memberId", authMiddleware, async (req, res) => {
    try {
      const result = await removeLeagueMember(db, req.user.id, req.params.id, req.params.memberId);
      return res.json({ success: true, data: result });
    } catch (err) {
      if (err?.status) return apiFail(res, err.status, err.message);
      console.error("[advent/leagues/remove-member]", err);
      return apiFail(res, 500, "Član nije uklonjen. Pokušaj ponovno.");
    }
  });

  app.post("/api/advent/leagues/:id/leave", authMiddleware, async (req, res) => {
    try {
      const result = await leavePrivateLeague(db, req.user.id, req.params.id);
      return res.json({ success: true, data: result });
    } catch (err) {
      if (err?.status) return apiFail(res, err.status, err.message, err.status === 404 ? "LEAGUE_NOT_FOUND" : undefined);
      console.error("[advent/leagues/leave]", err);
      return apiFail(res, 500, "Napuštanje lige nije uspjelo. Pokušaj ponovno.");
    }
  });

  // =====================
  // ADMIN RUTE
  // =====================

  app.get("/api/admin/advent/season", adminMiddleware, async (_req, res) => {
    try {
      const season = loadAdventSeasonForAdmin();
      return res.json({ success: true, data: season });
    } catch (err) {
      console.error("[admin/advent/season]", err);
      return apiFail(res, 500, "Ne mogu učitati sezonu.");
    }
  });

  app.put("/api/admin/advent/season", adminMiddleware, async (req, res) => {
    try {
      const { year, startDate, endDate, quizEndDate, timezone, scoringVersion } = req.body || {};
      if (!year || typeof year !== "number") return apiFail(res, 400, "year je obavezan.");
      if (!startDate || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return apiFail(res, 400, "startDate format: YYYY-MM-DD.");
      if (!endDate || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return apiFail(res, 400, "endDate format: YYYY-MM-DD.");
      if (!timezone || typeof timezone !== "string") return apiFail(res, 400, "timezone je obavezan.");
      const season = {
        year,
        startDate,
        endDate,
        quizEndDate: quizEndDate && /^\d{4}-\d{2}-\d{2}$/.test(quizEndDate) ? quizEndDate : endDate,
        timezone,
        scoringVersion: scoringVersion ?? 1,
      };
      saveAdventSeason(season);
      return res.json({ success: true, data: season });
    } catch (err) {
      console.error("[admin/advent/season PUT]", err);
      return apiFail(res, 500, "Ne mogu spremiti sezonu.");
    }
  });

  app.get("/api/admin/advent/days", adminMiddleware, async (_req, res) => {
    try {
      const list = listAllDays();
      return res.json({ success: true, data: list });
    } catch (err) {
      console.error("[admin/advent/days]", err);
      return apiFail(res, 500, "Ne mogu učitati dane.");
    }
  });

  app.get("/api/admin/advent/days/:dayKey", adminMiddleware, async (req, res) => {
    try {
      const dayKey = String(req.params.dayKey || "").trim();
      const day = getDayByKey(dayKey);
      if (!day) return apiFail(res, 404, `Dan ${dayKey} ne postoji.`);
      return res.json({ success: true, data: day });
    } catch (err) {
      console.error("[admin/advent/days/:dayKey]", err);
      return apiFail(res, 500, "Ne mogu učitati dan.");
    }
  });

  app.put("/api/admin/advent/days/:dayKey", adminMiddleware, async (req, res) => {
    try {
      const dayKey = String(req.params.dayKey || "").trim();
      const { dayNumber, title, active } = req.body || {};
      const result = upsertDay({ dayKey, dayNumber, title, active });
      await persistAdventDayPackage(db, result.day);
      return res.json({ success: true, data: result.day, created: result.created });
    } catch (err) {
      console.error("[admin/advent/days/:dayKey PUT]", err?.message || err);
      return apiFail(res, 400, err?.message || "Ne mogu spremiti dan.");
    }
  });

  app.put("/api/admin/advent/days/:dayKey/questions/:index", adminMiddleware, async (req, res) => {
    try {
      const dayKey = String(req.params.dayKey || "").trim();
      const index = Number(req.params.index);
      const body = req.body || {};
      if (!Number.isFinite(index) || index < 0 || index > 10) {
        return apiFail(res, 400, "index mora biti 0-10 (10 = bonus).");
      }
      const questionData = {
        index,
        type: body.type,
        text: body.text,
        options: body.options,
        correctAnswer: body.correctAnswer,
        acceptedAnswers: body.acceptedAnswers,
        distanceKm: body.distanceKm,
        timeLimitSec: body.timeLimitSec,
        category: body.category,
        explanation: body.explanation,
        difficulty: body.difficulty,
        bonus: body.bonus === true || index === 10,
      };
      const result = upsertQuestion(dayKey, questionData);
      await persistAdventDayPackage(db, result.day || getDayByKey(dayKey));
      return res.json({ success: true, data: result.question, created: result.created });
    } catch (err) {
      console.error("[admin/advent/days/:dayKey/questions/:index PUT]", err?.message || err);
      return apiFail(res, 400, err?.message || "Ne mogu spremiti pitanje.");
    }
  });

  app.delete("/api/admin/advent/days/:dayKey/questions/:index", adminMiddleware, async (req, res) => {
    try {
      const dayKey = String(req.params.dayKey || "").trim();
      const index = Number(req.params.index);
      if (!Number.isFinite(index) || index < 0 || index > 10) {
        return apiFail(res, 400, "index mora biti 0-10 (10 = bonus).");
      }
      const result = deleteQuestion(dayKey, index);
      await persistAdventDayPackage(db, result.day || getDayByKey(dayKey));
      return res.json({ success: true });
    } catch (err) {
      console.error("[admin/advent/days/:dayKey/questions/:index DELETE]", err?.message || err);
      return apiFail(res, 400, err?.message || "Ne mogu obrisati pitanje.");
    }
  });

  app.get("/api/admin/advent/stats", adminMiddleware, async (_req, res) => {
    try {
      const todayKey = resolveTodayDayKey(getChatDayKey);
      const stats = await getLeagueStats(db, { todayKey });
      const referrals = await getReferralStatsForAdmin(db);
      return res.json({ success: true, data: { ...stats, referrals } });
    } catch (err) {
      console.error("[admin/advent/stats]", err);
      return apiFail(res, 500, "Ne mogu učitati statistiku.");
    }
  });

  app.get("/api/admin/advent/referrals/stats", adminMiddleware, async (_req, res) => {
    try {
      const stats = await getReferralStatsForAdmin(db);
      return res.json({ success: true, data: stats });
    } catch (err) {
      console.error("[admin/advent/referrals/stats]", err);
      return apiFail(res, 500, "Ne mogu učitati referral statistiku.");
    }
  });

  app.get("/api/admin/advent/draw/stats", adminMiddleware, async (_req, res) => {
    try {
      const stats = await getDrawStats(db);
      return res.json({ success: true, data: stats });
    } catch (err) {
      console.error("[admin/advent/draw/stats]", err);
      return apiFail(res, 500, "Ne mogu učitati nagradnu igru.");
    }
  });

  app.get("/api/admin/advent/draw/entrants", adminMiddleware, async (req, res) => {
    try {
      const limit = Number(req.query.limit) || 200;
      const entrants = await listDrawEntrantsForAdmin(db, limit);
      return res.json({ success: true, data: { entrants, total: entrants.length } });
    } catch (err) {
      console.error("[admin/advent/draw/entrants]", err);
      return apiFail(res, 500, "Ne mogu učitati prijave.");
    }
  });

  app.post("/api/admin/advent/draw/pick", adminMiddleware, async (req, res) => {
    try {
      const result = await pickRandomDrawWinner(db, req.user.id);
      if (!result.ok) {
        return apiFail(res, 400, result.message || "Izvlačenje nije uspjelo.", result.code);
      }
      return res.json({ success: true, data: result });
    } catch (err) {
      console.error("[admin/advent/draw/pick]", err);
      return apiFail(res, 500, "Izvlačenje nije uspjelo.");
    }
  });

  app.get("/api/admin/advent/prizes-partners", adminMiddleware, async (_req, res) => {
    try {
      const data = getAdminPrizesPayload();
      return res.json({ success: true, data });
    } catch (err) {
      console.error("[admin/advent/prizes-partners]", err);
      return apiFail(res, 500, "Ne mogu učitati nagrade.");
    }
  });

  app.put("/api/admin/advent/prizes-partners", adminMiddleware, async (req, res) => {
    try {
      const saved = savePrizesPartners(req.body || {});
      return res.json({ success: true, data: saved });
    } catch (err) {
      const details = err?.details;
      console.error("[admin/advent/prizes-partners PUT]", err?.message || err);
      return res.status(400).json({
        success: false,
        message: err?.message || "Spremanje nije uspjelo.",
        data: details ? { errors: details } : undefined,
      });
    }
  });

  app.get("/api/admin/advent/scoring", adminMiddleware, async (_req, res) => {
    try {
      const scoring = loadScoringForAdmin();
      if (!scoring) return apiFail(res, 404, "Bodovanje nije pronađeno.");
      return res.json({ success: true, data: scoring });
    } catch (err) {
      console.error("[admin/advent/scoring]", err);
      return apiFail(res, 500, "Ne mogu učitati bodovanje.");
    }
  });

  app.put("/api/admin/advent/scoring", adminMiddleware, async (req, res) => {
    try {
      const saved = saveScoringForAdmin(req.body || {});
      return res.json({ success: true, data: saved });
    } catch (err) {
      console.error("[admin/advent/scoring PUT]", err?.message || err);
      return apiFail(res, 400, err?.message || "Ne mogu spremiti bodovanje.");
    }
  });

  app.get("/api/admin/advent/results", adminMiddleware, async (req, res) => {
    try {
      const dayKey = String(req.query?.dayKey || "").trim();
      const data = await listAdventResults(db, { dayKey: dayKey || undefined });
      return res.json({ success: true, data });
    } catch (err) {
      console.error("[admin/advent/results]", err);
      return apiFail(res, 500, "Ne mogu učitati rezultate.");
    }
  });

  app.get("/api/admin/advent/results/export", adminMiddleware, async (req, res) => {
    try {
      const dayKey = String(req.query?.dayKey || "").trim();
      const format = String(req.query?.format || "csv").toLowerCase();
      const report = await listAdventResults(db, { dayKey: dayKey || undefined });
      if (format === "pdf") {
        const pdf = buildResultsPdf(resultsToLines(report));
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", 'attachment; filename="advent-rezultati.pdf"');
        return res.send(pdf);
      }
      const header = "day_key,username,question_index,selected_answer,correct,score,duration_ms\n";
      const rows = report.answers.map((answer) =>
        [answer.dayKey, answer.username, answer.questionIndex + 1, `"${String(answer.selectedAnswer || "").replace(/"/g, '""')}"`, answer.correct ? 1 : 0, answer.score, answer.durationMs].join(","),
      );
      const dayHeader = "\nday_key,username,total_score,questions_correct,completed\n";
      const dayRows = report.days.map((day) =>
        [day.dayKey, day.username, day.totalScore, day.questionsCorrect, day.completed ? 1 : 0].join(","),
      );
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", 'attachment; filename="advent-rezultati.csv"');
      return res.send(`\uFEFF${header}${rows.join("\n")}${dayHeader}${dayRows.join("\n")}\n`);
    } catch (err) {
      console.error("[admin/advent/results/export]", err);
      return apiFail(res, 500, "Izvoz rezultata nije uspio.");
    }
  });

  app.get("/api/admin/advent/reports", adminMiddleware, async (_req, res) => {
    try {
      const reports = await listAnswerReports(db);
      return res.json({ success: true, data: reports });
    } catch (err) {
      console.error("[admin/advent/reports]", err);
      return apiFail(res, 500, "Ne mogu učitati prijave.");
    }
  });

  app.post("/api/admin/advent/reports/:id/accept", adminMiddleware, async (req, res) => {
    try {
      const updated = await acceptAnswerReport(db, req.params.id, { remember: req.body?.remember !== false });
      return res.json({ success: true, data: updated });
    } catch (err) {
      if (err?.status) return apiFail(res, err.status, err.message);
      console.error("[admin/advent/reports/accept]", err?.message || err);
      return apiFail(res, 400, err?.message || "Prijava nije prihvaćena.");
    }
  });

  app.post("/api/admin/advent/reports/:id/reject", adminMiddleware, async (req, res) => {
    try {
      const updated = await rejectAnswerReport(db, req.params.id);
      return res.json({ success: true, data: updated });
    } catch (err) {
      if (err?.status) return apiFail(res, err.status, err.message);
      console.error("[admin/advent/reports/reject]", err?.message || err);
      return apiFail(res, 400, err?.message || "Prijava nije odbijena.");
    }
  });

  app.put("/api/admin/advent/answers/:id", adminMiddleware, async (req, res) => {
    try {
      const updated = await correctAdventAnswer(db, req.params.id, {
        score: req.body?.score,
        isCorrect: Boolean(req.body?.isCorrect),
      });
      return res.json({ success: true, data: updated });
    } catch (err) {
      console.error("[admin/advent/answers PUT]", err?.message || err);
      return apiFail(res, 400, err?.message || "Ispravak nije spremljen.");
    }
  });

  app.get("/api/admin/advent/import/template", adminMiddleware, async (_req, res) => {
    res.type("text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", 'attachment; filename="advent-pitanja-template.csv"');
    return res.send(CSV_TEMPLATE);
  });

  app.post("/api/admin/advent/import/preview", adminMiddleware, async (req, res) => {
    try {
      const csv = String(req.body?.csv ?? "");
      const preview = previewCsvImport(csv);
      if (!preview.ok) {
        return res.status(400).json({
          success: false,
          message: preview.structureError || "Neispravan CSV.",
          code: "INVALID_CSV",
          data: { template: preview.template },
        });
      }
      return res.json({ success: true, data: preview });
    } catch (err) {
      console.error("[admin/advent/import/preview]", err);
      return apiFail(res, 500, "Pregled uvoza nije uspio.");
    }
  });

  app.post("/api/admin/advent/import/confirm", adminMiddleware, async (req, res) => {
    try {
      const csv = String(req.body?.csv ?? "");
      const overwriteDuplicates = Boolean(req.body?.overwriteDuplicates);
      const createMissingDays = req.body?.createMissingDays !== false;
      const lineNumbers = Array.isArray(req.body?.lineNumbers) ? req.body.lineNumbers : null;

      const preview = previewCsvImport(csv);
      if (!preview.ok) {
        return apiFail(res, 400, preview.structureError || "Neispravan CSV.");
      }
      if (preview.summary.error > 0 && (!lineNumbers || lineNumbers.length === 0)) {
        return res.status(400).json({
          success: false,
          message:
            "CSV sadrži greške — ispravi ih ili uvezi samo odabrane valjane retke (lineNumbers).",
          code: "HAS_ERRORS",
          data: { summary: preview.summary },
        });
      }

      const result = confirmCsvImport(csv, { overwriteDuplicates, createMissingDays, lineNumbers });
      if (!result.ok) {
        return apiFail(res, 400, result.message || "Uvoz nije uspio.");
      }
      if (result.imported === 0) {
        return res.status(400).json({
          success: false,
          message: result.message,
          code: "NOTHING_IMPORTED",
          data: result,
        });
      }
      const daysData = loadAdventDaysForAdmin();
      for (const day of daysData.days || []) {
        await persistAdventDayPackage(db, day);
      }
      return res.json({ success: true, data: result });
    } catch (err) {
      console.error("[admin/advent/import/confirm]", err);
      return apiFail(res, 500, "Uvoz nije uspio.");
    }
  });
}

module.exports = { registerAdventLeagueRoutes };