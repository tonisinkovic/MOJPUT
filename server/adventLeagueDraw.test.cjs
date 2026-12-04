"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const Database = require("better-sqlite3");
const { enterPrizeDraw, getDrawStatusForUser } = require("./adventLeagueDraw.cjs");

function memoryDb() {
  const raw = new Database(":memory:");
  raw.exec(`
    CREATE TABLE advent_prize_draw_entries (
      user_id INTEGER PRIMARY KEY,
      joined_at TEXT NOT NULL
    );
  `);
  return {
    prepare(sql) {
      const stmt = raw.prepare(sql);
      return {
        get: (...params) => stmt.get(...params),
        all: (...params) => stmt.all(...params),
        run: (...params) => stmt.run(...params),
      };
    },
    raw,
  };
}

describe("nagradna igra — spremanje prijava", () => {
  it("sprema račun i drugi klik ostavlja jedan zapis", async () => {
    const db = memoryDb();
    const first = await enterPrizeDraw(db, 21);
    const second = await enterPrizeDraw(db, 21);
    const status = await getDrawStatusForUser(db, 21);
    const count = db.raw.prepare("SELECT COUNT(*) AS c FROM advent_prize_draw_entries").get().c;

    assert.equal(first.entered, true);
    assert.equal(first.already, false);
    assert.equal(second.already, true);
    assert.equal(status.entered, true);
    assert.ok(status.joinedAt);
    assert.equal(count, 1);
  });

  it("dva računa ostaju dva odvojena zapisa", async () => {
    const db = memoryDb();
    await enterPrizeDraw(db, 4);
    await enterPrizeDraw(db, 9);
    const rows = db.raw.prepare("SELECT user_id FROM advent_prize_draw_entries ORDER BY user_id").all();
    assert.deepEqual(
      rows.map((row) => row.user_id),
      [4, 9],
    );
  });
});
