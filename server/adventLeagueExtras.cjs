"use strict";

const { getDayPackage } = require("./adventLeagueData.cjs");
const { isDayKeyQuizDay } = require("./adventSeason.cjs");

const LIVE_WINDOW_MS = 15 * 60 * 1000;

async function countLivePlayers(db, dayKey, now = new Date()) {
  if (!isDayKeyQuizDay(dayKey)) return { active: false, count: 0, dayKey };
  const since = new Date(now.getTime() - LIVE_WINDOW_MS).toISOString();
  const row = await db
    .prepare(
      `
      SELECT COUNT(DISTINCT a.user_id) AS c
      FROM advent_day_attempts a
      WHERE a.day_key = ?
        AND a.completed = 0
        AND (
          a.started_at >= ?
          OR EXISTS (
            SELECT 1 FROM advent_question_answers q
            WHERE q.attempt_id = a.id AND q.answered_at >= ?
          )
          OR EXISTS (
            SELECT 1 FROM advent_question_opens o
            WHERE o.attempt_id = a.id AND o.opened_at >= ?
          )
        )
    `,
    )
    .get(dayKey, since, since, since);
  return { active: true, count: Number(row?.c) || 0, dayKey };
}

async function getClosedDayStats(db, dayKey, todayKey) {
  if (!isDayKeyQuizDay(dayKey)) {
    return { ok: false, status: 400, message: "Ovaj datum nije dan kviza." };
  }
  if (!(String(todayKey) > String(dayKey))) {
    return { ok: false, status: 403, message: "Postotak točnih otvara se tek kad dan završi." };
  }
  const day = getDayPackage(dayKey);
  if (!day) return { ok: false, status: 404, message: "Dan nije pronađen." };

  const rows = await db
    .prepare(
      `
      SELECT q.question_index AS question_index,
             COUNT(*) AS answered,
             SUM(CASE WHEN q.is_correct THEN 1 ELSE 0 END) AS correct
      FROM advent_question_answers q
      INNER JOIN advent_day_attempts a ON a.id = q.attempt_id
      WHERE q.day_key = ? AND a.completed = 1
      GROUP BY q.question_index
    `,
    )
    .all(dayKey);
  const byIndex = new Map(rows.map((row) => [Number(row.question_index), row]));
  const questions = (day.questions || []).map((question) => {
    const row = byIndex.get(Number(question.index));
    const answered = Number(row?.answered) || 0;
    const correct = Number(row?.correct) || 0;
    return {
      index: question.index,
      text: question.text,
      answered,
      correct,
      percent: answered ? Math.round((correct / answered) * 100) : 0,
    };
  });
  return { ok: true, dayKey, dayNumber: day.dayNumber, questions };
}

async function buildPersonalResultLines(db, userId) {
  const user = await db.prepare("SELECT username FROM users WHERE id = ?").get(userId);
  const days = await db
    .prepare(
      `
      SELECT day_key, total_score, questions_correct, questions_answered
      FROM advent_day_attempts
      WHERE user_id = ? AND completed = 1
      ORDER BY day_key ASC
    `,
    )
    .all(userId);
  const lines = ["MojPut — Adventska liga, moji rezultati", user?.username || "Igrač", ""];
  let total = 0;
  for (const day of days) {
    const score = Number(day.total_score) || 0;
    total += score;
    lines.push(
      `${day.day_key}  ${score} bodova  ${Number(day.questions_correct) || 0}/${Number(day.questions_answered) || 0}`,
    );
  }
  if (days.length === 0) lines.push("Nema završenih dana.");
  lines.push("", `Ukupno: ${total} bodova`, `Odigranih dana: ${days.length}`);
  return lines;
}

module.exports = {
  LIVE_WINDOW_MS,
  countLivePlayers,
  getClosedDayStats,
  buildPersonalResultLines,
};
