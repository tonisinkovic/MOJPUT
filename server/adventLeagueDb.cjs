"use strict";

const { computeAdventDayScore } = require("./adventLeagueScoring.cjs");
const { gradeAdventAnswer } = require("./adventLeagueGrading.cjs");

/** Kratki in-memory cache aktivnog pokušaja — answer/open bez Postgres round-tripa po kliku. */
const ATTEMPT_LIVE_TTL_MS = 15 * 60 * 1000;
/** @type {Map<number, {
 *   at: number,
 *   userId: number,
 *   dayKey: string,
 *   completed: boolean,
 *   questions_answered: number,
 *   questions_correct: number,
 *   total_score: number,
 *   total_duration_ms: number,
 *   started_at: string,
 *   opens: Map<number, number>,
 *   lastAnsweredAtMs: number,
 * }>} */
const attemptLiveById = new Map();

function pruneAttemptLiveCache() {
  if (attemptLiveById.size <= 400) return;
  const now = Date.now();
  for (const [id, entry] of attemptLiveById) {
    if (now - entry.at > ATTEMPT_LIVE_TTL_MS) attemptLiveById.delete(id);
  }
  while (attemptLiveById.size > 400) {
    const oldest = attemptLiveById.keys().next().value;
    if (oldest == null) break;
    attemptLiveById.delete(oldest);
  }
}

function invalidateAttemptLiveCache(attemptId) {
  const id = Number(attemptId);
  if (Number.isFinite(id)) attemptLiveById.delete(id);
}

function rememberAttemptLive(row) {
  if (!row || row.id == null) return null;
  const id = Number(row.id);
  const prev = attemptLiveById.get(id);
  const entry = {
    at: Date.now(),
    userId: Number(row.user_id),
    dayKey: String(row.day_key || ""),
    completed: Boolean(row.completed),
    questions_answered: Number(row.questions_answered) || 0,
    questions_correct: Number(row.questions_correct) || 0,
    total_score: Number(row.total_score) || 0,
    total_duration_ms: Number(row.total_duration_ms) || 0,
    started_at: String(row.started_at || ""),
    opens: prev?.opens instanceof Map ? prev.opens : new Map(),
    lastAnsweredAtMs: Number.isFinite(prev?.lastAnsweredAtMs) ? prev.lastAnsweredAtMs : NaN,
  };
  attemptLiveById.set(id, entry);
  pruneAttemptLiveCache();
  return entry;
}

function readAttemptLive(attemptId, userId) {
  const id = Number(attemptId);
  const entry = attemptLiveById.get(id);
  if (!entry) return null;
  if (Date.now() - entry.at > ATTEMPT_LIVE_TTL_MS) {
    attemptLiveById.delete(id);
    return null;
  }
  if (Number(entry.userId) !== Number(userId)) return null;
  entry.at = Date.now();
  return {
    id,
    user_id: entry.userId,
    day_key: entry.dayKey,
    completed: entry.completed,
    questions_answered: entry.questions_answered,
    questions_correct: entry.questions_correct,
    total_score: entry.total_score,
    total_duration_ms: entry.total_duration_ms,
    started_at: entry.started_at,
  };
}

function rememberQuestionOpenedMs(attemptId, questionIndex, openedMs) {
  const id = Number(attemptId);
  const idx = Number(questionIndex);
  if (!Number.isFinite(id) || !Number.isInteger(idx) || !Number.isFinite(openedMs)) return;
  let entry = attemptLiveById.get(id);
  if (!entry) {
    entry = {
      at: Date.now(),
      userId: 0,
      dayKey: "",
      completed: false,
      questions_answered: 0,
      questions_correct: 0,
      total_score: 0,
      total_duration_ms: 0,
      started_at: "",
      opens: new Map(),
      lastAnsweredAtMs: NaN,
    };
    attemptLiveById.set(id, entry);
  }
  entry.opens.set(idx, openedMs);
  entry.at = Date.now();
}

function getCachedQuestionOpenedAtMs(attemptId, questionIndex) {
  const entry = attemptLiveById.get(Number(attemptId));
  if (!entry) return NaN;
  if (Date.now() - entry.at > ATTEMPT_LIVE_TTL_MS) {
    attemptLiveById.delete(Number(attemptId));
    return NaN;
  }
  const ms = entry.opens.get(Number(questionIndex));
  return Number.isFinite(ms) ? ms : NaN;
}

function getCachedLastAnsweredAtMs(attemptId) {
  const entry = attemptLiveById.get(Number(attemptId));
  if (!entry) return NaN;
  if (Date.now() - entry.at > ATTEMPT_LIVE_TTL_MS) return NaN;
  return Number.isFinite(entry.lastAnsweredAtMs) ? entry.lastAnsweredAtMs : NaN;
}

function bumpAttemptLiveAfterAnswer(attemptId, progress, answeredAtMs) {
  const entry = attemptLiveById.get(Number(attemptId));
  if (!entry) return;
  entry.questions_answered = Number(progress.answered) || entry.questions_answered;
  entry.questions_correct = Number(progress.correct) || entry.questions_correct;
  entry.total_score = Number(progress.totalScore) || entry.total_score;
  entry.total_duration_ms = Number(progress.totalDuration) || entry.total_duration_ms;
  if (Number.isFinite(answeredAtMs)) entry.lastAnsweredAtMs = answeredAtMs;
  entry.at = Date.now();
}

function seedAttemptLiveLastAnswered(attemptId, answeredAtMs) {
  const entry = attemptLiveById.get(Number(attemptId));
  if (!entry || !Number.isFinite(answeredAtMs)) return;
  entry.lastAnsweredAtMs = answeredAtMs;
  entry.at = Date.now();
}

async function qGet(db, sql, ...params) {
  return db.prepare(sql).get(...params);
}

async function qAll(db, sql, ...params) {
  return db.prepare(sql).all(...params);
}

async function qRun(db, sql, ...params) {
  return db.prepare(sql).run(...params);
}

function extractInsertId(info) {
  if (!info) return 0;
  return Number(info.lastInsertRowid ?? info.id ?? 0) || 0;
}

async function validateDayAttemptAccess(db, userId, dayKey) {
  const row = await qGet(
    db,
    "SELECT id, completed FROM advent_day_attempts WHERE user_id = ? AND day_key = ?",
    userId,
    dayKey,
  );

  if (!row) return { exists: false, attemptId: null, completed: false };
  return { exists: true, attemptId: row.id, completed: Boolean(row.completed) };
}

async function getAttemptForUser(db, attemptId, userId) {
  const cached = readAttemptLive(attemptId, userId);
  if (cached) return cached;
  const row = await qGet(
    db,
    `SELECT id, user_id, day_key, completed, questions_answered, questions_correct,
            total_score, total_duration_ms, started_at
     FROM advent_day_attempts WHERE id = ?`,
    attemptId,
  );
  if (!row || Number(row.user_id) !== Number(userId)) return null;
  const normalized = {
    ...row,
    completed: Boolean(row.completed),
    questions_answered: Number(row.questions_answered) || 0,
    questions_correct: Number(row.questions_correct) || 0,
    total_score: Number(row.total_score) || 0,
    total_duration_ms: Number(row.total_duration_ms) || 0,
  };
  rememberAttemptLive(normalized);
  return normalized;
}

function isUniqueConstraintError(err) {
  const msg = String(err?.message || err || "").toLowerCase();
  const code = String(err?.code || "");
  return code === "SQLITE_CONSTRAINT" || code === "23505" || msg.includes("unique constraint") || msg.includes("unique");
}

async function createDayAttempt(db, userId, dayKey, startedAt = new Date().toISOString()) {
  const info = await qRun(
    db,
    `
      INSERT INTO advent_day_attempts (user_id, day_key, started_at, completed)
      VALUES (?, ?, ?, FALSE)
    `,
    userId,
    dayKey,
    startedAt,
  );

  return { id: extractInsertId(info), userId, dayKey, startedAt };
}

async function getOrCreateDayAttempt(db, userId, dayKey) {
  const access = await validateDayAttemptAccess(db, userId, dayKey);
  if (access.exists) return { id: access.attemptId, created: false };
  try {
    const created = await createDayAttempt(db, userId, dayKey);
    return { id: created.id, created: true };
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      const again = await validateDayAttemptAccess(db, userId, dayKey);
      if (again.exists) return { id: again.attemptId, created: false };
    }
    throw err;
  }
}

/** Server-side sidro za mjerenje trajanja odgovora (pitanje 0 = početak pokušaja, inače prethodni answered_at). */
async function getQuestionTimingAnchorMs(db, attemptId, questionIndex, attemptRow = null) {
  let attemptMs = NaN;
  if (attemptRow?.started_at) {
    attemptMs = Date.parse(attemptRow.started_at);
  } else {
    const attempt = await qGet(db, "SELECT started_at FROM advent_day_attempts WHERE id = ?", attemptId);
    attemptMs = Date.parse(attempt?.started_at || "");
  }
  if (!Number.isFinite(attemptMs)) return NaN;
  if (!Number.isInteger(questionIndex) || questionIndex < 0) return NaN;
  if (questionIndex === 0) return attemptMs;
  const cachedPrev = getCachedLastAnsweredAtMs(attemptId);
  if (Number.isFinite(cachedPrev)) return cachedPrev;
  const prev = await qGet(
    db,
    "SELECT answered_at FROM advent_question_answers WHERE attempt_id = ? AND question_index = ?",
    attemptId,
    questionIndex - 1,
  );
  if (!prev?.answered_at) return NaN;
  const prevMs = Date.parse(prev.answered_at);
  return Number.isFinite(prevMs) ? prevMs : NaN;
}

async function saveQuestionAnswer(db, params) {
  if (!params || typeof params !== "object") {
    throw new Error(`saveQuestionAnswer requires params object, got: ${typeof params}`);
  }

  const { attemptId, userId, dayKey, questionIndex, selectedAnswer, isCorrect, score, durationMs } = params;
  const answeredAt = new Date().toISOString();

  let info;
  try {
    info = await qRun(
      db,
      `
      INSERT INTO advent_question_answers 
        (attempt_id, user_id, day_key, question_index, selected_answer, is_correct, score, duration_ms, answered_at)
      VALUES (?, ?, ?, ?, ?, CASE WHEN ? <> 0 THEN TRUE ELSE FALSE END, ?, ?, ?)
    `,
      attemptId,
      userId,
      dayKey,
      questionIndex,
      selectedAnswer,
      isCorrect ? 1 : 0,
      score,
      durationMs,
      answeredAt,
    );
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      const dup = new Error(`Question ${questionIndex} already answered for this attempt.`);
      dup.code = "DUPLICATE_ANSWER";
      throw dup;
    }
    throw err;
  }

  return { id: extractInsertId(info), isCorrect, score, answeredAt };
}

/** Spremi odgovor i odmah nabumpaj napredak pokušaja — bez dodatnog agregatnog SELECT-a. */
async function saveQuestionAnswerAndProgress(db, params) {
  const {
    attemptId,
    userId,
    dayKey,
    questionIndex,
    selectedAnswer,
    isCorrect,
    score,
    durationMs,
    prevAnswered = 0,
    prevCorrect = 0,
    prevTotalScore = 0,
    prevTotalDuration = 0,
  } = params || {};

  if (Number(prevAnswered) !== Number(questionIndex)) {
    const err = new Error("Odgovori na pitanja redom.");
    err.code = "OUT_OF_ORDER";
    throw err;
  }

  const answered = Number(prevAnswered) + 1;
  const correct = Number(prevCorrect) + (isCorrect ? 1 : 0);
  const totalScore = Number(prevTotalScore) + (Number(score) || 0);
  const totalDuration = Number(prevTotalDuration) + (Number(durationMs) || 0);
  const answeredAt = new Date().toISOString();
  const answeredAtMs = Date.parse(answeredAt);
  const progress = { answered, correct, totalScore, totalDuration };

  const finishOk = (result) => {
    bumpAttemptLiveAfterAnswer(attemptId, result, answeredAtMs);
    return result;
  };

  // Postgres: jedan statement (CTE) umjesto BEGIN+INSERT+UPDATE+COMMIT = 4 RTT-a.
  if (db && db.isPostgres) {
    try {
      const row = await qGet(
        db,
        `
        WITH bump AS (
          UPDATE advent_day_attempts
          SET
            questions_answered = ?,
            questions_correct = ?,
            total_score = ?,
            total_duration_ms = ?
          WHERE id = ? AND questions_answered = ? AND NOT completed
          RETURNING id
        ), ins AS (
          INSERT INTO advent_question_answers
            (attempt_id, user_id, day_key, question_index, selected_answer, is_correct, score, duration_ms, answered_at)
          SELECT ?, ?, ?, ?, ?, CASE WHEN ? <> 0 THEN TRUE ELSE FALSE END, ?, ?, ?
          FROM bump
          RETURNING id
        )
        SELECT
          (SELECT COUNT(*)::int FROM bump) AS bumped,
          (SELECT id FROM ins) AS answer_id
      `,
        answered,
        correct,
        totalScore,
        totalDuration,
        attemptId,
        questionIndex,
        attemptId,
        userId,
        dayKey,
        questionIndex,
        selectedAnswer,
        isCorrect ? 1 : 0,
        score,
        durationMs,
        answeredAt,
      );
      if (!row || Number(row.bumped) === 0) {
        const err = new Error("Odgovori na pitanja redom.");
        err.code = "OUT_OF_ORDER";
        throw err;
      }
      return finishOk(progress);
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        const dup = new Error(`Question ${questionIndex} already answered for this attempt.`);
        dup.code = "DUPLICATE_ANSWER";
        throw dup;
      }
      throw err;
    }
  }

  // SQLite / fallback: jedna lokalna transakcija (jeftina).
  if (typeof db.withTransaction === "function") {
    try {
      await db.withTransaction(async (tx) => {
        await qRun(
          tx,
          `
          INSERT INTO advent_question_answers
            (attempt_id, user_id, day_key, question_index, selected_answer, is_correct, score, duration_ms, answered_at)
          VALUES (?, ?, ?, ?, ?, CASE WHEN ? <> 0 THEN TRUE ELSE FALSE END, ?, ?, ?)
        `,
          attemptId,
          userId,
          dayKey,
          questionIndex,
          selectedAnswer,
          isCorrect ? 1 : 0,
          score,
          durationMs,
          answeredAt,
        );
        const bump = await qRun(
          tx,
          `
          UPDATE advent_day_attempts
          SET
            questions_answered = ?,
            questions_correct = ?,
            total_score = ?,
            total_duration_ms = ?
          WHERE id = ? AND questions_answered = ? AND NOT completed
        `,
          answered,
          correct,
          totalScore,
          totalDuration,
          attemptId,
          questionIndex,
        );
        if (bump && bump.changes != null && bump.changes === 0) {
          const err = new Error("Odgovori na pitanja redom.");
          err.code = "OUT_OF_ORDER";
          throw err;
        }
      });
      return finishOk(progress);
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        const dup = new Error(`Question ${questionIndex} already answered for this attempt.`);
        dup.code = "DUPLICATE_ANSWER";
        throw dup;
      }
      throw err;
    }
  }

  await saveQuestionAnswer(db, {
    attemptId,
    userId,
    dayKey,
    questionIndex,
    selectedAnswer,
    isCorrect,
    score,
    durationMs,
  });

  const bump = await qRun(
    db,
    `
    UPDATE advent_day_attempts
    SET
      questions_answered = ?,
      questions_correct = ?,
      total_score = ?,
      total_duration_ms = ?
    WHERE id = ? AND questions_answered = ? AND NOT completed
  `,
    answered,
    correct,
    totalScore,
    totalDuration,
    attemptId,
    questionIndex,
  );

  if (bump && bump.changes != null && bump.changes === 0) {
    // Rijetka utrka: odgovor je spremljen, napredak već pomaknut.
    const recovered = await updateDayAttemptProgress(db, attemptId);
    return finishOk(recovered);
  }

  return finishOk(progress);
}

async function getQuestionAnswerRow(db, attemptId, questionIndex) {
  return qGet(
    db,
    `SELECT selected_answer, is_correct, score, duration_ms
     FROM advent_question_answers
     WHERE attempt_id = ? AND question_index = ?`,
    attemptId,
    questionIndex,
  );
}

async function applyAcceptedSuggestion(db, { attemptId, questionIndex, selectedAnswer, score }) {
  const result = await qRun(
    db,
    `UPDATE advent_question_answers
     SET selected_answer = ?, is_correct = TRUE, score = ?
     WHERE attempt_id = ? AND question_index = ? AND NOT is_correct`,
    selectedAnswer,
    score,
    attemptId,
    questionIndex,
  );
  if (!result || (result.changes != null && result.changes === 0)) {
    const err = new Error("Prijedlog se ne može primijeniti.");
    err.code = "SUGGESTION_NOT_APPLIED";
    throw err;
  }
}

async function updateDayAttemptProgress(db, attemptId) {
  const answers = await qGet(
    db,
    `
      SELECT 
        COUNT(*) as answered,
        SUM(CASE WHEN is_correct THEN 1 ELSE 0 END) as correct,
        SUM(score) as total_score,
        SUM(duration_ms) as total_duration
      FROM advent_question_answers
      WHERE attempt_id = ?
    `,
    attemptId,
  );

  await qRun(
    db,
    `
    UPDATE advent_day_attempts
    SET 
      questions_answered = ?,
      questions_correct = ?,
      total_score = ?,
      total_duration_ms = ?
    WHERE id = ?
  `,
    answers.answered || 0,
    answers.correct || 0,
    answers.total_score || 0,
    answers.total_duration || 0,
    attemptId,
  );

  return {
    answered: Number(answers.answered) || 0,
    correct: Number(answers.correct) || 0,
    totalScore: Number(answers.total_score) || 0,
    totalDuration: Number(answers.total_duration) || 0,
  };
}

async function reopenDayAttempt(db, attemptId) {
  await qRun(
    db,
    `
    UPDATE advent_day_attempts
    SET completed = FALSE, submitted_at = NULL
    WHERE id = ? AND completed
  `,
    attemptId,
  );
  invalidateAttemptLiveCache(attemptId);
}

async function completeDayAttempt(db, attemptId, submittedAt = new Date().toISOString()) {
  const result = await qRun(
    db,
    `
    UPDATE advent_day_attempts
    SET completed = TRUE, submitted_at = ?
    WHERE id = ? AND NOT completed
  `,
    submittedAt,
    attemptId,
  );

  if (!result || (result.changes != null && result.changes === 0)) {
    const err = new Error("Pokušaj je već završen.");
    err.code = "ALREADY_COMPLETED";
    throw err;
  }

  const progress = await updateDayAttemptProgress(db, attemptId);
  invalidateAttemptLiveCache(attemptId);
  return progress;
}

async function getDayAttemptDetails(db, attemptId) {
  const attempt = await qGet(
    db,
    `
      SELECT 
        id, user_id, day_key, total_score, questions_answered, questions_correct,
        total_duration_ms, started_at, submitted_at, completed
      FROM advent_day_attempts
      WHERE id = ?
    `,
    attemptId,
  );

  if (!attempt) return null;

  const answers = await qAll(
    db,
    `
      SELECT 
        id, question_index, selected_answer, is_correct, score, duration_ms, answered_at
      FROM advent_question_answers
      WHERE attempt_id = ?
      ORDER BY question_index ASC
    `,
    attemptId,
  );

  return {
    ...attempt,
    completed: Boolean(attempt.completed),
    answers: answers.map((a) => ({
      ...a,
      is_correct: Boolean(a.is_correct),
    })),
  };
}

async function getUserAdventProgress(db, userId) {
  const attempts = await qAll(
    db,
    `
      SELECT day_key, total_score, questions_answered, questions_correct, completed, started_at, submitted_at
      FROM advent_day_attempts
      WHERE user_id = ?
      ORDER BY day_key ASC
    `,
    userId,
  );

  const completedOnly = attempts.filter((a) => a.completed);
  const totalScore = completedOnly.reduce((sum, a) => sum + (a.total_score || 0), 0);
  const daysPlayed = completedOnly.length;

  return {
    totalScore,
    daysPlayed,
    attempts: attempts.map((a) => ({
      ...a,
      completed: Boolean(a.completed),
    })),
  };
}

async function getAdventLeaderboard(db, limit = 50) {
  const { getAdventSeasonLeaderboard } = require("./adventLeagueLeaderboard.cjs");
  const page = await getAdventSeasonLeaderboard(db, limit, 0);
  return page.entries.map(({ rank, username, totalScore, daysPlayed }) => ({
    rank,
    username,
    totalScore,
    daysPlayed,
  }));
}

function isMissingTableError(err) {
  const msg = String(err?.message || err || "").toLowerCase();
  return msg.includes("no such table") || msg.includes("does not exist") || msg.includes("undefined table");
}

function sanitizeQuestionForClient(question) {
  if (!question) return null;
  const { correctAnswer, explanation, acceptedAnswers, distanceKm, distanceFullPointsWithinKm, distanceZeroBeyondPercent, ...safe } = question;
  return safe;
}

function validateQuestionAnswer(question, selectedAnswer) {
  if (!question) return false;
  const graded = gradeAdventAnswer(question, selectedAnswer, 1000, { expired: false });
  return graded.correct;
}

async function getQuestionOpenedAtMs(db, attemptId, questionIndex) {
  const cached = getCachedQuestionOpenedAtMs(attemptId, questionIndex);
  if (Number.isFinite(cached)) return cached;
  try {
    const row = await qGet(
      db,
      "SELECT opened_at FROM advent_question_opens WHERE attempt_id = ? AND question_index = ?",
      attemptId,
      questionIndex,
    );
    const ms = Date.parse(row?.opened_at || "");
    if (Number.isFinite(ms)) rememberQuestionOpenedMs(attemptId, questionIndex, ms);
    return Number.isFinite(ms) ? ms : NaN;
  } catch (err) {
    if (isMissingTableError(err)) return NaN;
    throw err;
  }
}

async function openAdventQuestion(db, attemptId, questionIndex) {
  const cachedMs = getCachedQuestionOpenedAtMs(attemptId, questionIndex);
  if (Number.isFinite(cachedMs)) return new Date(cachedMs).toISOString();
  const openedAt = new Date().toISOString();
  const openedMs = Date.parse(openedAt);
  try {
    // INSERT prvi (bez SELECT-a) — tipičan put je jedno pisanje, ne dva round-tripa.
    await qRun(
      db,
      "INSERT INTO advent_question_opens (attempt_id, question_index, opened_at) VALUES (?, ?, ?)",
      attemptId,
      questionIndex,
      openedAt,
    );
    rememberQuestionOpenedMs(attemptId, questionIndex, openedMs);
    return openedAt;
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      const again = await getQuestionOpenedAtMs(db, attemptId, questionIndex);
      if (Number.isFinite(again)) return new Date(again).toISOString();
    }
    throw err;
  }
}

function computeQuestionScore(isCorrect, durationMs) {
  const result = computeAdventDayScore({ correct: isCorrect, durationMs });
  return result.totalScore;
}

function computeQuestionScoreBreakdown(isCorrect, durationMs) {
  return computeAdventDayScore({ correct: isCorrect, durationMs });
}

module.exports = {
  validateDayAttemptAccess,
  getAttemptForUser,
  createDayAttempt,
  getOrCreateDayAttempt,
  getQuestionTimingAnchorMs,
  isUniqueConstraintError,
  saveQuestionAnswer,
  saveQuestionAnswerAndProgress,
  getQuestionAnswerRow,
  applyAcceptedSuggestion,
  updateDayAttemptProgress,
  reopenDayAttempt,
  completeDayAttempt,
  getDayAttemptDetails,
  getUserAdventProgress,
  getAdventLeaderboard,
  sanitizeQuestionForClient,
  validateQuestionAnswer,
  computeQuestionScore,
  computeQuestionScoreBreakdown,
  getQuestionOpenedAtMs,
  getCachedQuestionOpenedAtMs,
  openAdventQuestion,
  rememberAttemptLive,
  seedAttemptLiveLastAnswered,
  bumpAttemptLiveAfterAnswer,
  invalidateAttemptLiveCache,
  isMissingTableError,
};