"use strict";

const { computeAdventDayScore } = require("./adventLeagueScoring.cjs");
const { gradeAdventAnswer } = require("./adventLeagueGrading.cjs");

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
  const row = await qGet(
    db,
    `SELECT id, user_id, day_key, completed, questions_answered, questions_correct,
            total_score, total_duration_ms, started_at
     FROM advent_day_attempts WHERE id = ?`,
    attemptId,
  );
  if (!row || Number(row.user_id) !== Number(userId)) return null;
  return {
    ...row,
    completed: Boolean(row.completed),
    questions_answered: Number(row.questions_answered) || 0,
    questions_correct: Number(row.questions_correct) || 0,
    total_score: Number(row.total_score) || 0,
    total_duration_ms: Number(row.total_duration_ms) || 0,
  };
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

  // Jedna transakcija = manje round-tripova do Postgresa dok igrač čeka feedback.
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
      return { answered, correct, totalScore, totalDuration };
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
    return updateDayAttemptProgress(db, attemptId);
  }

  return {
    answered,
    correct,
    totalScore,
    totalDuration,
  };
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

  return updateDayAttemptProgress(db, attemptId);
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
  try {
    const row = await qGet(
      db,
      "SELECT opened_at FROM advent_question_opens WHERE attempt_id = ? AND question_index = ?",
      attemptId,
      questionIndex,
    );
    const ms = Date.parse(row?.opened_at || "");
    return Number.isFinite(ms) ? ms : NaN;
  } catch (err) {
    if (isMissingTableError(err)) return NaN;
    throw err;
  }
}

async function openAdventQuestion(db, attemptId, questionIndex) {
  const existingMs = await getQuestionOpenedAtMs(db, attemptId, questionIndex);
  if (Number.isFinite(existingMs)) return new Date(existingMs).toISOString();
  const openedAt = new Date().toISOString();
  try {
    await qRun(
      db,
      "INSERT INTO advent_question_opens (attempt_id, question_index, opened_at) VALUES (?, ?, ?)",
      attemptId,
      questionIndex,
      openedAt,
    );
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
  openAdventQuestion,
  isMissingTableError,
};