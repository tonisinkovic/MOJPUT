const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const Database = require("better-sqlite3");
const {
  CODE_ALPHABET,
  CODE_LENGTH,
  JOIN_FAIL_MAX,
  MAX_LEAGUES_PER_USER,
  generateLeagueCode,
  normalizeLeagueCode,
  createJoinGuard,
  createPrivateLeague,
  joinPrivateLeague,
  getLeagueDetail,
  renamePrivateLeague,
  removeLeagueMember,
  leavePrivateLeague,
  listOwnedLeagues,
  listMyLeagues,
} = require("./adventPrivateLeagues.cjs");
const { getAdventSeasonLeaderboard, getAdventDailyLeaderboard } = require("./adventLeagueLeaderboard.cjs");

function createDb() {
  const db = new Database(":memory:");
  db.pragma("foreign_keys = ON");
  db.exec(`
    CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT NOT NULL, email TEXT);
    CREATE TABLE advent_private_leagues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      owner_user_id INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE advent_private_league_members (
      league_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      joined_at TEXT NOT NULL,
      PRIMARY KEY (league_id, user_id),
      FOREIGN KEY (league_id) REFERENCES advent_private_leagues(id) ON DELETE CASCADE
    );
    CREATE TABLE advent_day_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      day_key TEXT NOT NULL,
      total_score INTEGER NOT NULL DEFAULT 0,
      total_duration_ms INTEGER NOT NULL DEFAULT 0,
      submitted_at TEXT,
      completed INTEGER NOT NULL DEFAULT 0
    );
  `);
  db.prepare(
    "INSERT INTO users (id, username, email) VALUES (1, 'Ana', 'ana@test.com'), (2, 'Ivo', 'ivo@test.com'), (3, 'Mara', 'mara@test.com'), (4, 'Luka', 'luka@test.com')",
  ).run();
  return db;
}

function addAttempt(db, userId, dayKey, score, { completed = 1, durationMs = 60_000, submittedAt } = {}) {
  db.prepare(
    "INSERT INTO advent_day_attempts (user_id, day_key, total_score, total_duration_ms, submitted_at, completed) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(userId, dayKey, score, durationMs, submittedAt ?? `${dayKey}T10:00:0${userId}Z`, completed);
}

async function leagueWith(db, ownerId, memberIds) {
  const league = await createPrivateLeague(db, ownerId, "Razred 4.b");
  for (const id of memberIds) await joinPrivateLeague(db, id, league.code, { guard: createJoinGuard() });
  return league;
}

describe("adventPrivateLeagues", () => {
  it("kod je od 6 znakova bez zbunjujućih slova i brojki", () => {
    for (let i = 0; i < 200; i++) {
      const code = generateLeagueCode();
      assert.equal(code.length, CODE_LENGTH);
      for (const ch of code) assert.ok(CODE_ALPHABET.includes(ch), code);
      assert.doesNotMatch(code, /[01IO]/);
    }
  });

  it("kreira ligu s očišćenim nazivom i jedinstvenim kodom", async () => {
    const db = createDb();
    const a = await createPrivateLeague(db, 1, "  4.b   Gimnazija  ");
    const b = await createPrivateLeague(db, 1, "Obitelj");
    assert.equal(a.name, "4.b Gimnazija");
    assert.notEqual(a.code, b.code);
    const mine = await listOwnedLeagues(db, 1);
    assert.equal(mine.length, 2);
    assert.deepEqual(await listOwnedLeagues(db, 2), []);
  });

  it("vlasnik je automatski član nove lige", async () => {
    const db = createDb();
    const league = await createPrivateLeague(db, 1, "Moja liga");
    assert.equal(league.isOwner, true);
    assert.equal(league.memberCount, 1);
    const mine = await listMyLeagues(db, 1);
    assert.equal(mine.length, 1);
    assert.equal(mine[0].isOwner, true);
  });

  it("odbija prekratak i predug naziv", async () => {
    const db = createDb();
    await assert.rejects(() => createPrivateLeague(db, 1, " a "), { status: 400 });
    await assert.rejects(() => createPrivateLeague(db, 1, "x".repeat(41)), { status: 400 });
  });

  it("ponovi generiranje ako se kod sudari", async () => {
    const db = createDb();
    const first = await createPrivateLeague(db, 1, "Prva liga");
    const crypto = require("crypto");
    const original = crypto.randomBytes;
    let calls = 0;
    crypto.randomBytes = (n) => {
      calls += 1;
      if (calls === 1) {
        return Buffer.from(first.code.split("").map((ch) => CODE_ALPHABET.indexOf(ch)));
      }
      return original(n);
    };
    try {
      const second = await createPrivateLeague(db, 1, "Druga liga");
      assert.notEqual(second.code, first.code);
      assert.ok(calls >= 2);
    } finally {
      crypto.randomBytes = original;
    }
  });

  it("ograničava broj liga po korisniku", async () => {
    const db = createDb();
    for (let i = 0; i < MAX_LEAGUES_PER_USER; i++) await createPrivateLeague(db, 1, `Liga ${i + 1}`);
    await assert.rejects(() => createPrivateLeague(db, 1, "Još jedna"), { status: 400 });
  });
});

describe("pridruživanje ligi", () => {
  it("normalizira kod (mala slova, razmaci, crtice)", () => {
    assert.equal(normalizeLeagueCode(" abc-d2 3 "), "ABCD23");
  });

  it("ispravan kod pridružuje korisnika istoj ligi", async () => {
    const db = createDb();
    const league = await createPrivateLeague(db, 1, "Razred 4.b");
    const joined = await joinPrivateLeague(db, 2, league.code.toLowerCase(), { guard: createJoinGuard() });
    assert.equal(joined.league.id, league.id);
    assert.equal(joined.alreadyMember, false);
    assert.equal(joined.league.memberCount, 2);
    assert.equal(joined.league.isOwner, false);

    const again = await joinPrivateLeague(db, 2, league.code, { guard: createJoinGuard() });
    assert.equal(again.alreadyMember, true);
    assert.equal(again.league.memberCount, 2);

    const leagues = db.prepare("SELECT COUNT(*) AS c FROM advent_private_leagues").get();
    assert.equal(leagues.c, 1);
    assert.equal((await listMyLeagues(db, 2)).length, 1);
  });

  it("nepostojeći ili neispravan kod vraća 404", async () => {
    const db = createDb();
    await createPrivateLeague(db, 1, "Razred 4.b");
    const guard = createJoinGuard();
    await assert.rejects(() => joinPrivateLeague(db, 2, "ZZZZZZ", { guard }), { status: 404 });
    await assert.rejects(() => joinPrivateLeague(db, 2, "AB", { guard }), { status: 404 });
    await assert.rejects(() => joinPrivateLeague(db, 2, "", { guard }), { status: 404 });
    assert.deepEqual(await listMyLeagues(db, 2), []);
  });

  it("nakon previše promašaja privremeno blokira pogađanje, čak i s ispravnim kodom", async () => {
    const db = createDb();
    const league = await createPrivateLeague(db, 1, "Razred 4.b");
    const guard = createJoinGuard();
    for (let i = 0; i < JOIN_FAIL_MAX; i++) {
      await assert.rejects(() => joinPrivateLeague(db, 2, "ZZZZZZ", { guard }), { status: 404 });
    }
    await assert.rejects(() => joinPrivateLeague(db, 2, league.code, { guard }), { status: 429 });
    // drugi korisnik nije pogođen
    const ok = await joinPrivateLeague(db, 3, league.code, { guard });
    assert.equal(ok.league.id, league.id);
  });

  it("blokada istječe nakon prozora", async () => {
    let t = 0;
    const guard = createJoinGuard({ windowMs: 1000, max: 2, now: () => t });
    guard.recordFailure(7);
    guard.recordFailure(7);
    assert.equal(guard.isBlocked(7), true);
    t = 1500;
    assert.equal(guard.isBlocked(7), false);
  });
});

describe("detalji lige i ljestvica", () => {
  const strip = (lb) => lb.entries.map(({ rank, username, totalScore }) => ({ rank, username, totalScore }));

  it("svi članovi vide isti poredak, a promjene se odmah vide", async () => {
    const db = createDb();
    const league = await leagueWith(db, 1, [2]);
    addAttempt(db, 1, "2026-12-05", 300);
    addAttempt(db, 2, "2026-12-05", 500);
    addAttempt(db, 2, "2026-12-06", 100, { completed: 0 }); // nezavršeni pokušaj se ne računa

    const asAna = await getLeagueDetail(db, 1, league.id);
    const asIvo = await getLeagueDetail(db, 2, league.id);
    assert.deepEqual(strip(asAna.leaderboard), strip(asIvo.leaderboard));
    assert.deepEqual(strip(asAna.leaderboard), [
      { rank: 1, username: "Ivo", totalScore: 500 },
      { rank: 2, username: "Ana", totalScore: 300 },
    ]);
    assert.equal(asAna.leaderboard.self.username, "Ana");
    assert.equal(asIvo.leaderboard.self.rank, 1);

    await joinPrivateLeague(db, 3, league.code, { guard: createJoinGuard() });
    addAttempt(db, 1, "2026-12-06", 400);
    const after = await getLeagueDetail(db, 2, league.id);
    assert.equal(after.league.memberCount, 3);
    assert.deepEqual(after.members.map((m) => m.username), ["Ana", "Ivo", "Mara"]);
    assert.deepEqual(strip(after.leaderboard), [
      { rank: 1, username: "Ana", totalScore: 700 },
      { rank: 2, username: "Ivo", totalScore: 500 },
    ]);
  });

  it("poredak lige je isti kao globalna Adventska ljestvica, samo filtriran na članove", async () => {
    const db = createDb();
    const league = await leagueWith(db, 1, [2, 3]); // Luka (4) nije član
    // izjednačeni bodovi: odlučuju odigrani dani, zatim raniji zadnji predaj
    addAttempt(db, 1, "2026-12-05", 400, { submittedAt: "2026-12-05T10:00:09Z" });
    addAttempt(db, 2, "2026-12-05", 200, { submittedAt: "2026-12-05T10:00:01Z" });
    addAttempt(db, 2, "2026-12-06", 200, { submittedAt: "2026-12-06T10:00:01Z" });
    addAttempt(db, 3, "2026-12-05", 400, { submittedAt: "2026-12-05T10:00:02Z" });
    addAttempt(db, 4, "2026-12-05", 999);

    const memberNames = new Set(["Ana", "Ivo", "Mara"]);
    const global = await getAdventSeasonLeaderboard(db, 50, 0);
    const expected = global.entries.filter((e) => memberNames.has(e.username)).map((e) => e.username);
    const detail = await getLeagueDetail(db, 1, league.id);
    assert.deepEqual(detail.leaderboard.entries.map((e) => e.username), expected);
    assert.deepEqual(expected, ["Ivo", "Mara", "Ana"]);

    const globalDay = await getAdventDailyLeaderboard(db, "2026-12-05", 50, 0);
    const expectedDay = globalDay.entries.filter((e) => memberNames.has(e.username)).map((e) => e.username);
    const day = await getLeagueDetail(db, 1, league.id, { scope: "day", dayKey: "2026-12-05" });
    assert.equal(day.leaderboard.scope, "day");
    assert.deepEqual(day.leaderboard.entries.map((e) => e.username), expectedDay);
  });

  it("dnevna ljestvica pada na sezonsku kad dan nije dostupan", async () => {
    const db = createDb();
    const league = await leagueWith(db, 1, []);
    const detail = await getLeagueDetail(db, 1, league.id, { scope: "day", dayKey: null });
    assert.equal(detail.leaderboard.scope, "season");
    assert.equal(detail.leaderboard.dayAvailable, false);
  });

  it("ne otkriva ligu nečlanovima", async () => {
    const db = createDb();
    const league = await leagueWith(db, 1, []);
    assert.equal(await getLeagueDetail(db, 2, league.id), null);
    assert.equal(await getLeagueDetail(db, 1, 9999), null);
    assert.equal(await getLeagueDetail(db, 1, "abc"), null);
  });
});

describe("upravljanje ligom", () => {
  it("kreator mijenja naziv, ostali ne mogu", async () => {
    const db = createDb();
    const league = await leagueWith(db, 1, [2]);
    const renamed = await renamePrivateLeague(db, 1, league.id, "  Novi   naziv ");
    assert.equal(renamed.name, "Novi naziv");
    assert.equal((await getLeagueDetail(db, 2, league.id)).league.name, "Novi naziv");
    await assert.rejects(() => renamePrivateLeague(db, 2, league.id, "Hakirano"), { status: 403 });
    await assert.rejects(() => renamePrivateLeague(db, 1, league.id, "x"), { status: 400 });
    await assert.rejects(() => renamePrivateLeague(db, 3, league.id, "Tuđa liga"), { status: 404 });
  });

  it("kreator uklanja člana; član ne može uklanjati ni kreator sebe", async () => {
    const db = createDb();
    const league = await leagueWith(db, 1, [2, 3]);
    await assert.rejects(() => removeLeagueMember(db, 2, league.id, 3), { status: 403 });
    await assert.rejects(() => removeLeagueMember(db, 1, league.id, 1), { status: 400 });
    await assert.rejects(() => removeLeagueMember(db, 1, league.id, 4), { status: 404 });

    const res = await removeLeagueMember(db, 1, league.id, 3);
    assert.equal(res.username, "Mara");
    assert.equal(await getLeagueDetail(db, 3, league.id), null);
    assert.deepEqual(await listMyLeagues(db, 3), []);
    assert.equal((await getLeagueDetail(db, 1, league.id)).league.memberCount, 2);
  });

  it("član napušta ligu, a liga ostaje ostalima", async () => {
    const db = createDb();
    const league = await leagueWith(db, 1, [2, 3]);
    const res = await leavePrivateLeague(db, 2, league.id);
    assert.deepEqual(res, { left: true, deleted: false, newOwner: null });
    assert.equal(await getLeagueDetail(db, 2, league.id), null);
    const forAna = await getLeagueDetail(db, 1, league.id);
    assert.equal(forAna.league.memberCount, 2);
    assert.equal(forAna.league.code, league.code);
  });

  it("kad kreator ode, vlasništvo prelazi na najstarijeg člana", async () => {
    const db = createDb();
    const league = await leagueWith(db, 1, [2, 3]);
    const res = await leavePrivateLeague(db, 1, league.id);
    assert.equal(res.deleted, false);
    assert.equal(res.newOwner, "Ivo");
    const forIvo = await getLeagueDetail(db, 2, league.id);
    assert.equal(forIvo.league.isOwner, true);
    assert.equal(forIvo.league.memberCount, 2);
    assert.equal(forIvo.members[0].username, "Ivo");
    await renamePrivateLeague(db, 2, league.id, "Ivina liga");
  });

  it("zadnji član koji ode briše ligu, a kod prestaje vrijediti", async () => {
    const db = createDb();
    const league = await leagueWith(db, 1, []);
    const res = await leavePrivateLeague(db, 1, league.id);
    assert.equal(res.deleted, true);
    assert.equal(db.prepare("SELECT COUNT(*) AS c FROM advent_private_leagues").get().c, 0);
    await assert.rejects(() => joinPrivateLeague(db, 2, league.code, { guard: createJoinGuard() }), { status: 404 });
  });

  it("nečlan ne može napustiti ni dirati ligu", async () => {
    const db = createDb();
    const league = await leagueWith(db, 1, []);
    await assert.rejects(() => leavePrivateLeague(db, 2, league.id), { status: 404 });
    await assert.rejects(() => removeLeagueMember(db, 2, league.id, 1), { status: 404 });
  });
});

