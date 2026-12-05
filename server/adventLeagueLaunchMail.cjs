"use strict";

const ZONE = "Europe/Zagreb";
const LAUNCH_LOCAL = "2026-12-05T14:00:00";
const WINDOW_END_LOCAL = "2026-12-06T00:00:00";
const LEAGUE_URL = "https://mojput.com/adventska-liga";

function zonedLocalToUtc(localIso, timeZone = ZONE) {
  const [datePart, timePart] = String(localIso).split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour, minute, second] = timePart.split(":").map(Number);
  const utcGuess = Date.UTC(year, month - 1, day, hour, minute, second || 0);
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(new Date(utcGuess)).filter((part) => part.type !== "literal").map((part) => [part.type, part.value]),
  );
  let zonedHour = Number(parts.hour);
  let zonedDay = Number(parts.day);
  if (zonedHour === 24) zonedHour = 0;
  const asZone = Date.UTC(Number(parts.year), Number(parts.month) - 1, zonedDay, zonedHour, Number(parts.minute), Number(parts.second));
  return new Date(utcGuess + (utcGuess - asZone));
}

function launchInstant() {
  return zonedLocalToUtc(LAUNCH_LOCAL);
}

function launchWindowEnd() {
  return zonedLocalToUtc(WINDOW_END_LOCAL);
}

function isLaunchWindow(now = new Date()) {
  const time = now instanceof Date ? now.getTime() : new Date(now).getTime();
  return time >= launchInstant().getTime() && time < launchWindowEnd().getTime();
}

function launchMailEnabled(db) {
  if (String(process.env.MOJPUT_SEND_LEAGUE_LAUNCH || "") === "1") return true;
  return db?.isPostgres === true;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[char]));
}

function displayName(username) {
  const name = String(username || "").replace(/\s+/g, " ").trim();
  return name.length >= 2 ? name : "";
}

function isDeliverableEmail(email) {
  const value = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return false;
  if (value.endsWith("@localhost.test")) return false;
  if (value.endsWith("@skole.mojput.internal")) return false;
  if (value.endsWith("@example.com") || value.endsWith("@example.org") || value.endsWith("@example.net")) return false;
  if (value.startsWith("advent-guest-")) return false;
  return true;
}

function leagueLaunchMail(username) {
  const name = displayName(username);
  const hello = name ? `Bok, ${name}.` : "Bok.";
  const subject = "Adventska liga je počela";
  const text = `${hello}\n\nLiga je počela.\n\nSvaki dan te čeka 10 pitanja, od 5. do 24. prosinca.\n\nOtvori ligu: ${LEAGUE_URL}\n`;
  const safeHello = escapeHtml(hello);
  const html = `<!DOCTYPE html>
<html lang="hr">
<body style="margin:0;padding:0;background:#07140f;">
  <div style="display:none;max-height:0;overflow:hidden;">Svaki dan 10 pitanja, do 24. prosinca.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#07140f;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#123524;border:1px solid #e4c56a;border-radius:18px;">
          <tr>
            <td style="padding:28px 28px 8px;font-family:Georgia,'Times New Roman',serif;text-align:center;">
              <div style="font-family:Arial,Helvetica,sans-serif;font-size:12px;letter-spacing:0.16em;text-transform:uppercase;color:#f0d48a;">MojPut · 5.–24. prosinca</div>
              <h1 style="margin:14px 0 0;font-size:34px;line-height:1.1;color:#fff8e8;">Liga je počela</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:8px 28px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#f7f3ea;text-align:center;">
              <p style="margin:12px 0;">${safeHello}</p>
              <p style="margin:0;">Svaki dan te čeka <strong style="color:#f0d48a;">10 pitanja</strong>, od 5. do 24. prosinca.</p>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:22px 28px 28px;">
              <a href="${LEAGUE_URL}" style="display:inline-block;background:#e4c56a;color:#1a1406;font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:700;text-decoration:none;padding:12px 22px;border-radius:999px;">Otvori ligu</a>
              <div style="margin-top:14px;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#d7c48a;">mojput.com/adventska-liga</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  return { subject, text, html };
}

async function ensureLaunchTable(db) {
  await db.exec(`CREATE TABLE IF NOT EXISTS advent_launch_mails (
    user_id INTEGER PRIMARY KEY,
    email TEXT NOT NULL,
    sent_at TEXT NOT NULL
  )`);
}

async function sendDueAdventLeagueLaunch(db, sendEmail, now = new Date(), options = {}) {
  if (!isLaunchWindow(now)) return { sent: 0, skipped: 0, waiting: true };
  await ensureLaunchTable(db);
  const rows = await db
    .prepare(
      `SELECT id, email, username, email_verified
       FROM users
       WHERE email_verified = 1
       ORDER BY id ASC`,
    )
    .all();
  const paceMs = Number.isFinite(options.paceMs) ? options.paceMs : 200;
  let sent = 0;
  let skipped = 0;
  for (const row of rows || []) {
    const email = String(row.email || "").trim();
    if (!row.email_verified || !isDeliverableEmail(email)) {
      skipped += 1;
      continue;
    }
    const claim = await db
      .prepare(
        "INSERT INTO advent_launch_mails (user_id, email, sent_at) VALUES (?, ?, ?) ON CONFLICT(user_id) DO NOTHING",
      )
      .run(row.id, email.toLowerCase(), new Date().toISOString());
    if (!claim?.changes) {
      skipped += 1;
      continue;
    }
    const mail = leagueLaunchMail(row.username);
    let result = null;
    try {
      result = await sendEmail({ to: email, ...mail });
    } catch (err) {
      result = { sent: false, error: err };
    }
    if (!result?.sent) {
      await db.prepare("DELETE FROM advent_launch_mails WHERE user_id = ?").run(row.id);
      skipped += 1;
      continue;
    }
    sent += 1;
    if (paceMs > 0) await new Promise((resolve) => setTimeout(resolve, paceMs));
  }
  return { sent, skipped, waiting: false };
}

function scheduleAdventLeagueLaunchMail(db, sendEmail) {
  if (!launchMailEnabled(db)) {
    console.log("[advent-launch] Mail ide s produkcijskog servera koji drži račune. Ova baza to nije.");
    return;
  }
  let running = false;
  const tick = async (now = new Date()) => {
    if (!isLaunchWindow(now)) return;
    if (running) return;
    running = true;
    try {
      const result = await sendDueAdventLeagueLaunch(db, sendEmail, now);
      if (result.sent > 0) console.log("[advent-launch] poslano:", result.sent);
    } catch (err) {
      console.error("[advent-launch]", err?.message || err);
    } finally {
      running = false;
    }
  };
  const wait = Math.max(0, launchInstant().getTime() - Date.now());
  const startTimer = setTimeout(() => {
    void tick();
  }, wait);
  const poll = setInterval(() => {
    if (Date.now() >= launchWindowEnd().getTime()) {
      clearInterval(poll);
      clearTimeout(startTimer);
      return;
    }
    void tick();
  }, 60 * 1000);
  if (wait > 0) console.log("[advent-launch] Zakazano za 5. 12. 2026. u 14:00 (Europe/Zagreb).");
  return { startTimer, poll };
}

module.exports = {
  LEAGUE_URL,
  launchInstant,
  launchWindowEnd,
  isLaunchWindow,
  launchMailEnabled,
  isDeliverableEmail,
  leagueLaunchMail,
  sendDueAdventLeagueLaunch,
  scheduleAdventLeagueLaunchMail,
};
