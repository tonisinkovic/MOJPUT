"use strict";

const DIRECTORY_LIMIT = 1000;

function iso(value) {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function verifiedFlag(value) {
  if (value === true || value === 1 || value === "1") return true;
  return false;
}

async function listAdminDirectory(db) {
  const rows = await db
    .prepare(
      `
      SELECT
        u.id,
        u.username,
        u.email,
        u.email_verified,
        u.user_type,
        u.created_at,
        u.last_login_at,
        COALESCE(SUM(CASE WHEN a.completed THEN a.total_score ELSE 0 END), 0) AS league_score,
        COALESCE(SUM(CASE WHEN a.completed THEN 1 ELSE 0 END), 0) AS league_days
      FROM users u
      LEFT JOIN advent_day_attempts a ON a.user_id = u.id
      WHERE u.username NOT LIKE 'uklonjeni-primjer-%'
        AND COALESCE(u.email, '') NOT LIKE 'advent-guest-%@localhost.test'
      GROUP BY u.id, u.username, u.email, u.email_verified, u.user_type, u.created_at, u.last_login_at
      ORDER BY u.created_at DESC, u.id DESC
      LIMIT ?
    `,
    )
    .all(DIRECTORY_LIMIT);

  return (rows || []).map((row) => ({
    id: Number(row.id),
    username: String(row.username || ""),
    email: String(row.email || ""),
    emailVerified: verifiedFlag(row.email_verified),
    userType: row.user_type ? String(row.user_type) : null,
    createdAt: iso(row.created_at),
    lastLoginAt: iso(row.last_login_at),
    leagueScore: Number(row.league_score) || 0,
    leagueDays: Number(row.league_days) || 0,
  }));
}

module.exports = {
  listAdminDirectory,
};
