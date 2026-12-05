"use strict";

const crypto = require("crypto");
const { publicEntry } = require("./adventLeagueLeaderboard.cjs");

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 6;
const NAME_MIN = 3;
const NAME_MAX = 40;
const MAX_LEAGUES_PER_USER = 10;
const MAX_MEMBERSHIPS_PER_USER = 25;
const MAX_MEMBERS_PER_LEAGUE = 100;

const JOIN_FAIL_WINDOW_MS = 10 * 60_000;
const JOIN_FAIL_MAX = 8;

function isMissingTableError(err) {
  const msg = String(err?.message || err || "").toLowerCase();
  return msg.includes("no such table") || msg.includes("does not exist") || msg.includes("undefined table");
}

function isUniqueViolation(err) {
  const msg = String(err?.message || err || "").toLowerCase();
  return err?.code === "23505" || msg.includes("unique constraint") || msg.includes("duplicate key");
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function generateLeagueCode() {
  const bytes = crypto.randomBytes(CODE_LENGTH);
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return code;
}

function normalizeLeagueName(raw) {
  return String(raw ?? "").replace(/\s+/g, " ").trim();
}

function validateLeagueName(raw) {
  const name = normalizeLeagueName(raw);
  if (name.length < NAME_MIN) return { ok: false, message: `Naziv lige mora imati barem ${NAME_MIN} znaka.` };
  if (name.length > NAME_MAX) return { ok: false, message: `Naziv lige može imati najviše ${NAME_MAX} znakova.` };
  return { ok: true, name };
}

/** Kod koji korisnik upiše/zalijepi: velika slova, bez razmaka i crtica. */
function normalizeLeagueCode(raw) {
  return String(raw ?? "")
    .toUpperCase()
    .replace(/[\s\-_.]+/g, "");
}

function isValidLeagueCodeFormat(code) {
  if (code.length !== CODE_LENGTH) return false;
  for (const ch of code) if (!CODE_ALPHABET.includes(ch)) return false;
  return true;
}

/**
 * Ograničava pogađanje kodova: nakon JOIN_FAIL_MAX promašaja u prozoru korisnik čeka.
 * Uspješno pridruživanje ne troši pokušaje.
 */
function createJoinGuard({ windowMs = JOIN_FAIL_WINDOW_MS, max = JOIN_FAIL_MAX, now = () => Date.now() } = {}) {
  const buckets = new Map();
  function live(userId) {
    const b = buckets.get(userId);
    if (!b) return null;
    if (b.resetAt <= now()) {
      buckets.delete(userId);
      return null;
    }
    return b;
  }
  return {
    isBlocked(userId) {
      const b = live(userId);
      return Boolean(b && b.count >= max);
    },
    recordFailure(userId) {
      const b = live(userId);
      if (b) b.count += 1;
      else buckets.set(userId, { count: 1, resetAt: now() + windowMs });
    },
    reset(userId) {
      buckets.delete(userId);
    },
  };
}

const defaultJoinGuard = createJoinGuard();

function mapLeague(row) {
  return {
    id: Number(row.id),
    name: String(row.name),
    code: String(row.code),
    createdAt: row.created_at,
    isOwner: row.is_owner === undefined ? undefined : Boolean(Number(row.is_owner)),
    memberCount: row.member_count === undefined ? undefined : Number(row.member_count),
  };
}

function stripUndefined(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}

async function listOwnedLeagues(db, userId) {
  try {
    const rows = await db
      .prepare(
        "SELECT id, name, code, created_at FROM advent_private_leagues WHERE owner_user_id = ? ORDER BY created_at DESC, id DESC",
      )
      .all(userId);
    return (rows || []).map((r) => stripUndefined(mapLeague(r)));
  } catch (err) {
    if (isMissingTableError(err)) return [];
    throw err;
  }
}

/** Sve lige kojima korisnik pripada (vlastite + one u koje se pridružio). */
async function listMyLeagues(db, userId) {
  try {
    const rows = await db
      .prepare(
        `
      SELECT
        l.id, l.name, l.code, l.created_at,
        CASE WHEN l.owner_user_id = ? THEN 1 ELSE 0 END AS is_owner,
        (SELECT COUNT(*) FROM advent_private_league_members mc WHERE mc.league_id = l.id) AS member_count
      FROM advent_private_league_members m
      INNER JOIN advent_private_leagues l ON l.id = m.league_id
      WHERE m.user_id = ?
      ORDER BY m.joined_at DESC, l.id DESC
    `,
      )
      .all(userId, userId);
    return (rows || []).map(mapLeague);
  } catch (err) {
    if (isMissingTableError(err)) return [];
    throw err;
  }
}

async function countMemberships(db, userId) {
  const row = await db
    .prepare("SELECT COUNT(*) AS c FROM advent_private_league_members WHERE user_id = ?")
    .get(userId);
  return Number(row?.c ?? 0);
}

async function addMember(db, leagueId, userId, joinedAt) {
  await db
    .prepare(
      "INSERT INTO advent_private_league_members (league_id, user_id, joined_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
    )
    .run(leagueId, userId, joinedAt);
}

async function createPrivateLeague(db, userId, rawName) {
  const checked = validateLeagueName(rawName);
  if (!checked.ok) throw httpError(400, checked.message);

  const owned = await listOwnedLeagues(db, userId);
  if (owned.length >= MAX_LEAGUES_PER_USER) {
    throw httpError(400, `Možeš imati najviše ${MAX_LEAGUES_PER_USER} vlastitih liga.`);
  }
  const createdAt = new Date().toISOString();
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = generateLeagueCode();
    try {
      await db
        .prepare("INSERT INTO advent_private_leagues (code, name, owner_user_id, created_at) VALUES (?, ?, ?, ?)")
        .run(code, checked.name, userId, createdAt);
      const row = await db
        .prepare("SELECT id, name, code, created_at FROM advent_private_leagues WHERE code = ?")
        .get(code);
      await addMember(db, Number(row.id), userId, createdAt);
      return stripUndefined({ ...mapLeague(row), isOwner: true, memberCount: 1 });
    } catch (err) {
      if (isUniqueViolation(err)) continue;
      throw err;
    }
  }
  throw httpError(503, "Kod lige trenutno nije moguće generirati. Pokušaj ponovno.");
}

/**
 * Pridruživanje ligi po kodu. Svi s istim kodom završe u istoj ligi (jedan redak u advent_private_leagues).
 * Pogrešan kod → 404 (troši pokušaje), previše pokušaja → 429.
 */
async function joinPrivateLeague(db, userId, rawCode, { guard = defaultJoinGuard } = {}) {
  if (guard.isBlocked(userId)) {
    throw httpError(429, "Previše neispravnih kodova. Pričekaj nekoliko minuta i pokušaj ponovno.");
  }

  const code = normalizeLeagueCode(rawCode);
  const wrong = () => {
    guard.recordFailure(userId);
    return httpError(404, "Liga s tim kodom ne postoji. Provjeri kod i pokušaj ponovno.");
  };
  if (!isValidLeagueCodeFormat(code)) throw wrong();

  const league = await db
    .prepare("SELECT id, name, code, created_at, owner_user_id FROM advent_private_leagues WHERE code = ?")
    .get(code);
  if (!league) throw wrong();
  guard.reset(userId);

  const leagueId = Number(league.id);
  const existing = await db
    .prepare("SELECT 1 AS ok FROM advent_private_league_members WHERE league_id = ? AND user_id = ?")
    .get(leagueId, userId);

  if (!existing) {
    if ((await countMemberships(db, userId)) >= MAX_MEMBERSHIPS_PER_USER) {
      throw httpError(400, `Možeš biti u najviše ${MAX_MEMBERSHIPS_PER_USER} liga.`);
    }
    const countRow = await db
      .prepare("SELECT COUNT(*) AS c FROM advent_private_league_members WHERE league_id = ?")
      .get(leagueId);
    if (Number(countRow?.c ?? 0) >= MAX_MEMBERS_PER_LEAGUE) {
      throw httpError(400, "Ova liga je popunjena.");
    }
    await addMember(db, leagueId, userId, new Date().toISOString());
  }

  const countRow = await db
    .prepare("SELECT COUNT(*) AS c FROM advent_private_league_members WHERE league_id = ?")
    .get(leagueId);
  return {
    league: stripUndefined({
      ...mapLeague(league),
      isOwner: Number(league.owner_user_id) === Number(userId),
      memberCount: Number(countRow?.c ?? 0),
    }),
    alreadyMember: Boolean(existing),
  };
}

function parseLeagueId(raw) {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** Liga + potvrda članstva; null ako liga ne postoji ili korisnik nije član (ruta → 404). */
async function loadLeagueForMember(db, userId, rawLeagueId) {
  const id = parseLeagueId(rawLeagueId);
  if (!id) return null;
  const league = await db
    .prepare("SELECT id, name, code, created_at, owner_user_id FROM advent_private_leagues WHERE id = ?")
    .get(id);
  if (!league) return null;
  const me = await db
    .prepare("SELECT 1 AS ok FROM advent_private_league_members WHERE league_id = ? AND user_id = ?")
    .get(id, userId);
  return me ? league : null;
}

const notFound = () => httpError(404, "Liga nije pronađena ili više nisi njezin član.");

async function listMembers(db, league, viewerId) {
  const rows = await db
    .prepare(
      `
    SELECT u.id AS user_id, u.username, m.joined_at
    FROM advent_private_league_members m
    INNER JOIN users u ON u.id = m.user_id
    WHERE m.league_id = ?
    ORDER BY m.joined_at ASC, u.id ASC
  `,
    )
    .all(Number(league.id));
  const ownerId = Number(league.owner_user_id);
  return (rows || [])
    .map((r) => ({
      memberId: Number(r.user_id),
      username: String(r.username),
      joinedAt: r.joined_at,
      isOwner: Number(r.user_id) === ownerId,
      isYou: Number(r.user_id) === Number(viewerId),
    }))
    .sort((a, b) => Number(b.isOwner) - Number(a.isOwner));
}

/**
 * Adventska ljestvica suženo na članove lige. Isti izvor (završeni advent_day_attempts.total_score)
 * i isti redoslijed kao getAdventSeasonLeaderboard / getAdventDailyLeaderboard — bodovi se ne preračunavaju.
 */
async function getLeagueLeaderboardRows(db, leagueId, scope, dayKey) {
  try {
    if (scope === "day") {
      return await db
        .prepare(
          `
      SELECT u.id AS user_id, u.username, a.total_score
      FROM advent_day_attempts a
      INNER JOIN users u ON u.id = a.user_id
      INNER JOIN advent_private_league_members m ON m.user_id = a.user_id AND m.league_id = ?
      WHERE a.day_key = ? AND a.completed AND u.username NOT LIKE 'uklonjeni-primjer-%'
      ORDER BY a.total_score DESC, a.total_duration_ms ASC, a.submitted_at ASC, u.id ASC
    `,
        )
        .all(leagueId, dayKey);
    }
    return await db
      .prepare(
        `
      SELECT
        u.id AS user_id,
        u.username,
        SUM(a.total_score) AS total_score,
        COUNT(*) AS days_played,
        MAX(a.submitted_at) AS last_submit
      FROM advent_day_attempts a
      INNER JOIN users u ON u.id = a.user_id
      INNER JOIN advent_private_league_members m ON m.user_id = a.user_id AND m.league_id = ?
      WHERE a.completed AND u.username NOT LIKE 'uklonjeni-primjer-%'
      GROUP BY u.id, u.username
      ORDER BY total_score DESC, days_played DESC, last_submit ASC, u.id ASC
    `,
      )
      .all(leagueId);
  } catch (err) {
    if (isMissingTableError(err)) return [];
    throw err;
  }
}

/**
 * Detalji lige za člana: podaci lige, članovi i ljestvica lige.
 * `dayKey` je null kad dnevna ljestvica nije dostupna (izvan sezone).
 */
async function getLeagueDetail(db, userId, rawLeagueId, { scope = "season", dayKey = null } = {}) {
  const league = await loadLeagueForMember(db, userId, rawLeagueId);
  if (!league) return null;

  const members = await listMembers(db, league, userId);
  const effectiveScope = scope === "day" && dayKey ? "day" : "season";
  const rows = await getLeagueLeaderboardRows(db, Number(league.id), effectiveScope, dayKey);
  const entries = rows.map((r, i) =>
    publicEntry(
      {
        rank: i + 1,
        userId: Number(r.user_id),
        username: r.username,
        totalScore: Number(r.total_score) || 0,
        daysPlayed: effectiveScope === "day" ? 1 : Number(r.days_played) || 0,
      },
      Number(userId),
    ),
  );

  return {
    league: stripUndefined({
      ...mapLeague(league),
      isOwner: Number(league.owner_user_id) === Number(userId),
      memberCount: members.length,
    }),
    members,
    leaderboard: {
      scope: effectiveScope,
      dayKey: effectiveScope === "day" ? dayKey : null,
      dayAvailable: Boolean(dayKey),
      entries,
      self: entries.find((e) => e.isYou) ?? null,
    },
    updatedAt: new Date().toISOString(),
  };
}

async function renamePrivateLeague(db, userId, rawLeagueId, rawName) {
  const league = await loadLeagueForMember(db, userId, rawLeagueId);
  if (!league) throw notFound();
  if (Number(league.owner_user_id) !== Number(userId)) {
    throw httpError(403, "Samo kreator lige može promijeniti naziv.");
  }
  const checked = validateLeagueName(rawName);
  if (!checked.ok) throw httpError(400, checked.message);
  await db.prepare("UPDATE advent_private_leagues SET name = ? WHERE id = ?").run(checked.name, Number(league.id));
  return { id: Number(league.id), name: checked.name };
}

async function removeLeagueMember(db, userId, rawLeagueId, rawMemberId) {
  const league = await loadLeagueForMember(db, userId, rawLeagueId);
  if (!league) throw notFound();
  if (Number(league.owner_user_id) !== Number(userId)) {
    throw httpError(403, "Samo kreator lige može uklanjati članove.");
  }
  const memberId = parseLeagueId(rawMemberId);
  if (!memberId) throw httpError(400, "Nevaljan član.");
  if (memberId === Number(userId)) {
    throw httpError(400, "Ne možeš ukloniti sebe — koristi „Napusti ligu”.");
  }
  const member = await db
    .prepare(
      `SELECT u.username FROM advent_private_league_members m INNER JOIN users u ON u.id = m.user_id
       WHERE m.league_id = ? AND m.user_id = ?`,
    )
    .get(Number(league.id), memberId);
  if (!member) throw httpError(404, "Taj korisnik više nije član lige.");
  await db
    .prepare("DELETE FROM advent_private_league_members WHERE league_id = ? AND user_id = ?")
    .run(Number(league.id), memberId);
  return { removed: true, username: String(member.username) };
}

/**
 * Napuštanje lige. Liga ostaje ostalim članovima; ako odlazi kreator, vlasništvo prelazi
 * na najstarijeg člana. Zadnji član koji ode briše ligu.
 */
async function leavePrivateLeague(db, userId, rawLeagueId) {
  const league = await loadLeagueForMember(db, userId, rawLeagueId);
  if (!league) throw notFound();
  const leagueId = Number(league.id);

  let newOwner = null;
  if (Number(league.owner_user_id) === Number(userId)) {
    const successor = await db
      .prepare(
        `SELECT u.id AS user_id, u.username FROM advent_private_league_members m INNER JOIN users u ON u.id = m.user_id
         WHERE m.league_id = ? AND m.user_id <> ?
         ORDER BY m.joined_at ASC, u.id ASC LIMIT 1`,
      )
      .get(leagueId, userId);
    if (!successor) {
      await db.prepare("DELETE FROM advent_private_league_members WHERE league_id = ?").run(leagueId);
      await db.prepare("DELETE FROM advent_private_leagues WHERE id = ?").run(leagueId);
      return { left: true, deleted: true, newOwner: null };
    }
    await db
      .prepare("UPDATE advent_private_leagues SET owner_user_id = ? WHERE id = ?")
      .run(Number(successor.user_id), leagueId);
    newOwner = String(successor.username);
  }

  await db
    .prepare("DELETE FROM advent_private_league_members WHERE league_id = ? AND user_id = ?")
    .run(leagueId, userId);
  return { left: true, deleted: false, newOwner };
}

module.exports = {
  CODE_ALPHABET,
  CODE_LENGTH,
  NAME_MAX,
  MAX_LEAGUES_PER_USER,
  MAX_MEMBERSHIPS_PER_USER,
  MAX_MEMBERS_PER_LEAGUE,
  JOIN_FAIL_MAX,
  generateLeagueCode,
  normalizeLeagueCode,
  validateLeagueName,
  createJoinGuard,
  listOwnedLeagues,
  listMyLeagues,
  createPrivateLeague,
  joinPrivateLeague,
  getLeagueDetail,
  renamePrivateLeague,
  removeLeagueMember,
  leavePrivateLeague,
};
