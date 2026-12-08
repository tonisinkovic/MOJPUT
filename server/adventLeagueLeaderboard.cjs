"use strict";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function clampPaging(limit, offset) {
  const lim = Math.min(MAX_LIMIT, Math.max(1, Number(limit) || DEFAULT_LIMIT));
  const off = Math.max(0, Number(offset) || 0);
  return { limit: lim, offset: off };
}

function publicEntry(row, viewerUserId) {
  return {
    rank: row.rank,
    userId: row.userId,
    username: row.username,
    totalScore: row.totalScore,
    daysPlayed: row.daysPlayed ?? undefined,
    isYou: viewerUserId != null && row.userId === viewerUserId,
  };
}

const PLAYER_FILTER = `COALESCE(u.email, '') NOT LIKE 'advent-guest-%@localhost.test' AND u.username NOT LIKE 'uklonjeni-primjer-%'`;
const SEASON_FROM = "0000-01-01";
const SEASON_TO = "9999-12-31";
const WEEKS = require("../src/data/advent-league/weeks.json");

function rangeStandingsSql() {
  // Svi računi na ljestvici (uključujući 0 bodova) — kao ranije ~svi sudionici.
  return `
  SELECT
    u.id AS id,
    u.username,
    COALESCE(SUM(CASE WHEN a.completed THEN a.total_score ELSE 0 END), 0) AS total_score,
    COALESCE(SUM(CASE WHEN a.completed THEN 1 ELSE 0 END), 0) AS days_played,
    MAX(CASE WHEN a.completed THEN a.submitted_at END) AS last_submit
  FROM users u
  LEFT JOIN advent_day_attempts a
    ON a.user_id = u.id AND a.day_key >= ? AND a.day_key <= ?
  WHERE ${PLAYER_FILTER}
  GROUP BY u.id, u.username
  `;
}

function standingShape(row) {
  if (!row) return null;
  const totalScore = Number(row.total_score) || 0;
  const aheadScore = row.ahead_username ? Number(row.ahead_score) || 0 : null;
  return {
    rank: Number(row.rank),
    username: row.username,
    totalScore,
    daysPlayed: Number(row.days_played) || 0,
    ahead: row.ahead_username
      ? {
          username: row.ahead_username,
          totalScore: aheadScore,
          gap: Math.max(0, aheadScore - totalScore),
        }
      : null,
  };
}

/** Kratki cache — ista ljestvica se često zove s landinga, navbara i „Učitaj više”. */
const rangeLeaderboardCache = new Map();
const RANGE_LB_TTL_MS = 5_000;

function readRangeLbCache(key) {
  const hit = rangeLeaderboardCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > RANGE_LB_TTL_MS) {
    rangeLeaderboardCache.delete(key);
    return null;
  }
  return hit.value;
}

function writeRangeLbCache(key, value) {
  rangeLeaderboardCache.set(key, { at: Date.now(), value });
  if (rangeLeaderboardCache.size > 40) {
    const oldest = rangeLeaderboardCache.keys().next().value;
    if (oldest != null) rangeLeaderboardCache.delete(oldest);
  }
}

function invalidateAdventLeaderboardCache() {
  rangeLeaderboardCache.clear();
}

async function getAdventRangeLeaderboard(db, fromKey, toKey, limit, offset) {
  const { limit: lim, offset: off } = clampPaging(limit, offset);
  const cacheKey = `${fromKey}|${toKey}|${lim}|${off}`;
  const cached = readRangeLbCache(cacheKey);
  if (cached) return cached;

  const [rows, countRow] = await Promise.all([
    db
      .prepare(
        `
    SELECT id AS user_id, username, total_score, days_played, last_submit
    FROM (
      ${rangeStandingsSql()}
    ) standings
    ORDER BY total_score DESC, days_played DESC,
      CASE WHEN last_submit IS NULL THEN 1 ELSE 0 END,
      last_submit ASC,
      id ASC
    LIMIT ? OFFSET ?
  `,
      )
      .all(fromKey, toKey, lim, off),
    db
      .prepare(
        `
    SELECT COUNT(*) AS c
    FROM users u
    WHERE ${PLAYER_FILTER}
  `,
      )
      .get(),
  ]);

  const entries = rows.map((row, i) => ({
    rank: off + i + 1,
    userId: row.user_id,
    username: row.username,
    totalScore: Number(row.total_score) || 0,
    daysPlayed: Number(row.days_played) || 0,
  }));

  const page = {
    entries,
    total: Number(countRow?.c) || 0,
    limit: lim,
    offset: off,
  };
  writeRangeLbCache(cacheKey, page);
  return page;
}

async function getAdventSeasonLeaderboard(db, limit, offset) {
  return getAdventRangeLeaderboard(db, SEASON_FROM, SEASON_TO, limit, offset);
}

function adventWeekById(weekId) {
  return WEEKS.find((week) => week.id === Number(weekId)) || null;
}

async function getAdventWeekLeaderboard(db, weekId, limit, offset) {
  const week = adventWeekById(weekId);
  if (!week) return null;
  const page = await getAdventRangeLeaderboard(db, week.from, week.to, limit, offset);
  return { ...page, week };
}

async function getAdventDailyLeaderboard(db, dayKey, limit, offset) {
  const { limit: lim, offset: off } = clampPaging(limit, offset);

  const rows = await db
    .prepare(
      `
    SELECT
      u.id as user_id,
      u.username,
      a.total_score,
      a.submitted_at
    FROM advent_day_attempts a
    INNER JOIN users u ON u.id = a.user_id
    WHERE a.completed AND a.day_key = ? AND ${PLAYER_FILTER}
    ORDER BY a.total_score DESC, a.total_duration_ms ASC, a.submitted_at ASC, u.id ASC
    LIMIT ? OFFSET ?
  `,
    )
    .all(dayKey, lim, off);

  const countRow = await db
    .prepare(
      `
    SELECT COUNT(*) as c
    FROM advent_day_attempts a
    INNER JOIN users u ON u.id = a.user_id
    WHERE a.completed AND a.day_key = ? AND ${PLAYER_FILTER}
  `,
    )
    .get(dayKey);

  const entries = rows.map((row, i) => ({
    rank: off + i + 1,
    userId: row.user_id,
    username: row.username,
    totalScore: Number(row.total_score) || 0,
    daysPlayed: 1,
  }));

  return {
    entries,
    total: Number(countRow?.c) || 0,
    limit: lim,
    offset: off,
    dayKey,
  };
}

async function getAdventRangeStandingForUser(db, userId, fromKey, toKey) {
  const row = await db
    .prepare(
      `
    WITH standings AS (
      ${rangeStandingsSql()}
    ),
    ranked AS (
      SELECT
        id,
        username,
        total_score,
        days_played,
        ROW_NUMBER() OVER (
          ORDER BY total_score DESC, days_played DESC,
            CASE WHEN last_submit IS NULL THEN 1 ELSE 0 END,
            last_submit ASC,
            id ASC
        ) AS rank
      FROM standings
    )
    SELECT
      r.rank,
      r.username,
      r.total_score,
      r.days_played,
      prev.username AS ahead_username,
      prev.total_score AS ahead_score
    FROM ranked r
    LEFT JOIN ranked prev ON prev.rank = r.rank - 1
    WHERE r.id = ?
  `,
    )
    .get(fromKey, toKey, userId);

  return standingShape(row);
}

async function getAdventSeasonStandingForUser(db, userId) {
  return getAdventRangeStandingForUser(db, userId, SEASON_FROM, SEASON_TO);
}

async function getAdventWeekStandingForUser(db, userId, weekId) {
  const week = adventWeekById(weekId);
  if (!week) return null;
  return getAdventRangeStandingForUser(db, userId, week.from, week.to);
}

async function getAdventDailyStandingForUser(db, userId, dayKey) {
  const mine = await db
    .prepare(
      `
    SELECT total_score, total_duration_ms, submitted_at
    FROM advent_day_attempts
    WHERE user_id = ? AND day_key = ? AND completed
  `,
    )
    .get(userId, dayKey);

  if (!mine) return null;

  const user = await db.prepare("SELECT username FROM users WHERE id = ?").get(userId);
  if (String(user?.username || "").startsWith("uklonjeni-primjer-")) return null;

  const better = await db
    .prepare(
      `
    SELECT COUNT(*) as c
    FROM advent_day_attempts a
    INNER JOIN users u ON u.id = a.user_id
    WHERE a.day_key = ? AND a.completed AND ${PLAYER_FILTER}
    AND (
      a.total_score > ?
      OR (a.total_score = ? AND a.total_duration_ms < ?)
      OR (a.total_score = ? AND a.total_duration_ms = ? AND a.submitted_at < ?)
      OR (a.total_score = ? AND a.total_duration_ms = ? AND a.submitted_at = ? AND a.user_id < ?)
    )
  `,
    )
    .get(
      dayKey,
      mine.total_score,
      mine.total_score,
      mine.total_duration_ms,
      mine.total_score,
      mine.total_duration_ms,
      mine.submitted_at,
      mine.total_score,
      mine.total_duration_ms,
      mine.submitted_at,
      userId,
    );

  return {
    rank: Number(better?.c || 0) + 1,
    username: user?.username || "—",
    totalScore: Number(mine.total_score) || 0,
    daysPlayed: 1,
  };
}

module.exports = {
  DEFAULT_LIMIT,
  MAX_LIMIT,
  clampPaging,
  publicEntry,
  getAdventSeasonLeaderboard,
  getAdventWeekLeaderboard,
  getAdventDailyLeaderboard,
  getAdventSeasonStandingForUser,
  getAdventWeekStandingForUser,
  getAdventDailyStandingForUser,
  invalidateAdventLeaderboardCache,
  adventWeekById,
  WEEKS,
};