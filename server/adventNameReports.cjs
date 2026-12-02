"use strict";

async function reportDisplayName(db, reporterId, reportedId) {
  const targetId = Number(reportedId);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    return { ok: false, status: 400, message: "Nedostaje korisnik." };
  }
  if (Number(reporterId) === targetId) {
    return { ok: false, status: 400, message: "Svoje ime mijenjaš na ljestvici, ne prijavom." };
  }
  const user = await db.prepare("SELECT id, username FROM users WHERE id = ?").get(targetId);
  if (!user) return { ok: false, status: 404, message: "Korisnik nije pronađen." };

  const existing = await db
    .prepare(
      "SELECT id FROM advent_name_reports WHERE reporter_user_id = ? AND reported_user_id = ? AND status = 'open'",
    )
    .get(reporterId, targetId);
  if (existing) return { ok: true, already: true };

  await db
    .prepare(
      `INSERT INTO advent_name_reports (reporter_user_id, reported_user_id, username_snapshot, status, created_at)
       VALUES (?, ?, ?, 'open', ?)`,
    )
    .run(reporterId, targetId, String(user.username || "").slice(0, 120), new Date().toISOString());
  return { ok: true, already: false };
}

async function listOpenNameReports(db) {
  const rows = await db
    .prepare(
      `
      SELECT r.id, r.reported_user_id, r.username_snapshot, r.created_at, r.reporter_user_id,
             u.username AS current_username, reporter.username AS reporter_username
      FROM advent_name_reports r
      JOIN users u ON u.id = r.reported_user_id
      JOIN users reporter ON reporter.id = r.reporter_user_id
      WHERE r.status = 'open'
      ORDER BY r.created_at ASC, r.id ASC
    `,
    )
    .all();
  return rows.map((row) => ({
    id: row.id,
    reportedUserId: row.reported_user_id,
    usernameSnapshot: row.username_snapshot,
    currentUsername: row.current_username,
    reporterUsername: row.reporter_username,
    createdAt: row.created_at,
  }));
}

async function resetReportedName(db, reportId) {
  const report = await db.prepare("SELECT id, reported_user_id, status FROM advent_name_reports WHERE id = ?").get(reportId);
  if (!report || report.status !== "open") {
    return { ok: false, status: 404, message: "Prijava nije otvorena." };
  }
  const nextName = `Igrač ${report.reported_user_id}`;
  await db.prepare("UPDATE users SET username = ? WHERE id = ?").run(nextName, report.reported_user_id);
  const now = new Date().toISOString();
  await db
    .prepare("UPDATE advent_name_reports SET status = 'reset', resolved_at = ? WHERE reported_user_id = ? AND status = 'open'")
    .run(now, report.reported_user_id);
  return { ok: true, username: nextName };
}

async function dismissNameReport(db, reportId) {
  const now = new Date().toISOString();
  const result = await db
    .prepare("UPDATE advent_name_reports SET status = 'dismissed', resolved_at = ? WHERE id = ? AND status = 'open'")
    .run(now, reportId);
  if (!result?.changes) return { ok: false, status: 404, message: "Prijava nije otvorena." };
  return { ok: true };
}

module.exports = {
  reportDisplayName,
  listOpenNameReports,
  resetReportedName,
  dismissNameReport,
};
