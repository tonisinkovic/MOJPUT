const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const Database = require("better-sqlite3");
const { getAdventWeekLeaderboard } = require("./adventLeagueLeaderboard.cjs");
const { reportDisplayName, resetReportedName, listOpenNameReports } = require("./adventNameReports.cjs");
const { countLivePlayers, getClosedDayStats } = require("./adventLeagueExtras.cjs");

function dbFrom(raw) {
  return {
    prepare(sql) {
      return {
        get: (...p) => raw.prepare(sql).get(...p),
        all: (...p) => raw.prepare(sql).all(...p),
        run: (...p) => raw.prepare(sql).run(...p),
      };
    },
  };
}

function baseDb() {
  const raw = new Database(":memory:");
  raw.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY,
      username TEXT NOT NULL,
      email TEXT
    );
    CREATE TABLE advent_day_attempts (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL,
      day_key TEXT NOT NULL,
      total_score INTEGER NOT NULL DEFAULT 0,
      questions_answered INTEGER NOT NULL DEFAULT 0,
      questions_correct INTEGER NOT NULL DEFAULT 0,
      total_duration_ms INTEGER NOT NULL DEFAULT 0,
      started_at TEXT NOT NULL,
      submitted_at TEXT,
      completed INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE advent_question_answers (
      id INTEGER PRIMARY KEY,
      attempt_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      day_key TEXT NOT NULL,
      question_index INTEGER NOT NULL,
      selected_answer TEXT NOT NULL,
      is_correct INTEGER NOT NULL,
      score INTEGER NOT NULL,
      duration_ms INTEGER NOT NULL,
      answered_at TEXT NOT NULL
    );
    CREATE TABLE advent_question_opens (
      attempt_id INTEGER NOT NULL,
      question_index INTEGER NOT NULL,
      opened_at TEXT NOT NULL
    );
    CREATE TABLE advent_name_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reporter_user_id INTEGER NOT NULL,
      reported_user_id INTEGER NOT NULL,
      username_snapshot TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL,
      resolved_at TEXT
    );
  `);
  raw.prepare("INSERT INTO users (id, username, email) VALUES (1, 'Ana', 'a@t'), (2, 'Marko', 'm@t')").run();
  return { raw, db: dbFrom(raw) };
}

describe("tjedna ljestvica", () => {
  it("zbraja samo dane tog tjedna", async () => {
    const { raw, db } = baseDb();
    const insert = raw.prepare(
      "INSERT INTO advent_day_attempts (id, user_id, day_key, total_score, started_at, submitted_at, completed) VALUES (?, ?, ?, ?, ?, ?, 1)",
    );
    insert.run(1, 1, "2026-12-05", 100, "2026-12-05T10:00:00.000Z", "2026-12-05T10:05:00.000Z");
    insert.run(2, 1, "2026-12-12", 40, "2026-12-12T10:00:00.000Z", "2026-12-12T10:05:00.000Z");
    insert.run(3, 2, "2026-12-06", 80, "2026-12-06T10:00:00.000Z", "2026-12-06T10:05:00.000Z");
    const week = await getAdventWeekLeaderboard(db, 1, 10, 0);
    assert.equal(week.week.label, "5.–11. 12.");
    assert.equal(week.entries[0].username, "Ana");
    assert.equal(week.entries[0].totalScore, 100);
    assert.equal(week.entries.find((row) => row.username === "Marko").totalScore, 80);
  });
});

describe("prijava imena", () => {
  it("sprema tuđe ime i admin ga resetira", async () => {
    const { raw, db } = baseDb();
    const first = await reportDisplayName(db, 1, 2);
    assert.equal(first.ok, true);
    const again = await reportDisplayName(db, 1, 2);
    assert.equal(again.already, true);
    const own = await reportDisplayName(db, 1, 1);
    assert.equal(own.ok, false);
    const open = await listOpenNameReports(db);
    assert.equal(open.length, 1);
    assert.equal(open[0].usernameSnapshot, "Marko");
    const reset = await resetReportedName(db, open[0].id);
    assert.equal(reset.ok, true);
    assert.equal(raw.prepare("SELECT username FROM users WHERE id = 2").get().username, "Igrač 2");
    assert.equal((await listOpenNameReports(db)).length, 0);
  });
});

describe("uživo i statistika dana", () => {
  it("broji samo nedovršene pokušaje u zadnjih 15 minuta", async () => {
    const { raw, db } = baseDb();
    const fresh = new Date().toISOString();
    const old = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    raw.prepare(
      "INSERT INTO advent_day_attempts (id, user_id, day_key, total_score, started_at, completed) VALUES (1, 1, '2026-12-05', 0, ?, 0)",
    ).run(fresh);
    raw.prepare(
      "INSERT INTO advent_day_attempts (id, user_id, day_key, total_score, started_at, completed) VALUES (2, 2, '2026-12-05', 0, ?, 0)",
    ).run(old);
    const live = await countLivePlayers(db, "2026-12-05", new Date());
    assert.equal(live.active, true);
    assert.equal(live.count, 1);
    const closed = await countLivePlayers(db, "2026-12-25", new Date());
    assert.equal(closed.active, false);
  });

  it("postotak točnih daje tek nakon zatvaranja dana i bez rješenja", async () => {
    const { raw, db } = baseDb();
    raw.prepare(
      "INSERT INTO advent_day_attempts (id, user_id, day_key, total_score, started_at, submitted_at, completed) VALUES (1, 1, '2026-12-05', 100, '2026-12-05T10:00:00.000Z', '2026-12-05T10:10:00.000Z', 1)",
    ).run();
    raw.prepare(
      "INSERT INTO advent_question_answers (id, attempt_id, user_id, day_key, question_index, selected_answer, is_correct, score, duration_ms, answered_at) VALUES (1, 1, 1, '2026-12-05', 0, 'Tihi ocean', 1, 100, 1000, '2026-12-05T10:01:00.000Z')",
    ).run();
    const early = await getClosedDayStats(db, "2026-12-05", "2026-12-05");
    assert.equal(early.ok, false);
    const stats = await getClosedDayStats(db, "2026-12-05", "2026-12-06");
    assert.equal(stats.ok, true);
    assert.equal(stats.questions[0].percent, 100);
    assert.equal(stats.questions[0].text.includes("ocean"), true);
    assert.equal(JSON.stringify(stats.questions[0]).includes("Tihi ocean"), false);
  });
});
