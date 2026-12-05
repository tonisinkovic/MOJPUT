const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const Database = require("better-sqlite3");
const { listAdminDirectory } = require("./adminDirectory.cjs");

function db() {
  const raw = new Database(":memory:");
  raw.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY,
      username TEXT NOT NULL,
      email TEXT NOT NULL,
      email_verified INTEGER NOT NULL DEFAULT 0,
      user_type TEXT,
      created_at TEXT,
      last_login_at TEXT,
      password_hash TEXT NOT NULL
    );
    CREATE TABLE advent_day_attempts (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL,
      day_key TEXT NOT NULL,
      total_score INTEGER NOT NULL DEFAULT 0,
      completed INTEGER NOT NULL DEFAULT 0
    );
  `);
  raw.prepare("INSERT INTO users (id, username, email, email_verified, created_at, password_hash) VALUES (1, 'Iva', 'iva@example.com', 1, '2026-12-05T09:00:00Z', 'tajna')").run();
  raw.prepare("INSERT INTO users (id, username, email, email_verified, created_at, password_hash) VALUES (2, 'uklonjeni-primjer-2', 'seed@mojput.invalid', 0, '2026-12-01T09:00:00Z', 'tajna')").run();
  raw.prepare("INSERT INTO advent_day_attempts (user_id, day_key, total_score, completed) VALUES (1, '2026-12-05', 80, 1)").run();
  return {
    prepare(sql) {
      return {
        all: (...params) => raw.prepare(sql).all(...params),
        get: (...params) => raw.prepare(sql).get(...params),
        run: (...params) => raw.prepare(sql).run(...params),
      };
    },
  };
}

describe("admin directory", () => {
  it("vraća račun i bodove lige, bez lozinke i bez uklonjenih primjera", async () => {
    const users = await listAdminDirectory(db());
    assert.equal(users.length, 1);
    assert.equal(users[0].email, "iva@example.com");
    assert.equal(users[0].leagueScore, 80);
    assert.equal(users[0].leagueDays, 1);
    assert.equal("password" in users[0], false);
  });
});
