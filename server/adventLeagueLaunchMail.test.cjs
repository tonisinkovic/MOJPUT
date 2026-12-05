const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const Database = require("better-sqlite3");
const {
  launchInstant,
  launchWindowEnd,
  isLaunchWindow,
  launchMailEnabled,
  isDeliverableEmail,
  leagueLaunchMail,
  sendDueAdventLeagueLaunch,
} = require("./adventLeagueLaunchMail.cjs");

function createDb() {
  const db = new Database(":memory:");
  db.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY,
      username TEXT NOT NULL,
      email TEXT NOT NULL,
      email_verified INTEGER NOT NULL DEFAULT 0
    );
  `);
  const insert = db.prepare("INSERT INTO users (id, username, email, email_verified) VALUES (?, ?, ?, ?)");
  insert.run(1, "Ana", "ana@mojput-test.hr", 1);
  insert.run(2, "Ivo", "ivo@mojput-test.hr", 0);
  insert.run(3, "Gost", "advent-guest-1@localhost.test", 1);
  insert.run(4, "Skola", "skola@skole.mojput.internal", 1);
  insert.run(5, "Primjer", "primjer@example.com", 1);
  return db;
}

const AT_LAUNCH = new Date("2026-12-05T13:00:00.000Z");

describe("adventLeagueLaunchMail", () => {
  it("14:00 u Zagrebu je 13:00 UTC, a prozor traje do ponoći", () => {
    assert.equal(launchInstant().toISOString(), "2026-12-05T13:00:00.000Z");
    assert.equal(launchWindowEnd().toISOString(), "2026-12-05T23:00:00.000Z");
    assert.equal(isLaunchWindow(new Date("2026-12-05T12:59:00.000Z")), false);
    assert.equal(isLaunchWindow(AT_LAUNCH), true);
    assert.equal(isLaunchWindow(new Date("2026-12-05T22:59:00.000Z")), true);
    assert.equal(isLaunchWindow(new Date("2026-12-05T23:00:00.000Z")), false);
  });

  it("lokalna baza ne šalje, produkcijski Postgres šalje", () => {
    const previous = process.env.MOJPUT_SEND_LEAGUE_LAUNCH;
    delete process.env.MOJPUT_SEND_LEAGUE_LAUNCH;
    assert.equal(launchMailEnabled({ isPostgres: false }), false);
    assert.equal(launchMailEnabled({ isPostgres: true }), true);
    process.env.MOJPUT_SEND_LEAGUE_LAUNCH = "1";
    assert.equal(launchMailEnabled({ isPostgres: false }), true);
    if (previous == null) delete process.env.MOJPUT_SEND_LEAGUE_LAUNCH;
    else process.env.MOJPUT_SEND_LEAGUE_LAUNCH = previous;
  });

  it("preskače testne i rezervirane adrese", () => {
    assert.equal(isDeliverableEmail("ana@mojput-test.hr"), true);
    assert.equal(isDeliverableEmail("advent-guest-1@localhost.test"), false);
    assert.equal(isDeliverableEmail("skola@skole.mojput.internal"), false);
    assert.equal(isDeliverableEmail("primjer@example.com"), false);
  });

  it("mail je kratak i vodi na ligu", () => {
    const mail = leagueLaunchMail("Ana");
    assert.equal(mail.subject, "Adventska liga je počela");
    assert.match(mail.text, /10 pitanja/);
    assert.match(mail.text, /24\. prosinca/);
    assert.match(mail.html, /10 pitanja/);
    assert.match(mail.html, /https:\/\/mojput\.com\/adventska-liga/);
    assert.equal(mail.html.includes("<script"), false);
  });

  it("u 14:00 šalje samo potvrđenom računu i ne ponavlja", async () => {
    const db = createDb();
    const sentTo = [];
    const early = await sendDueAdventLeagueLaunch(db, async () => ({ sent: true }), new Date("2026-12-05T12:00:00.000Z"), { paceMs: 0 });
    assert.equal(early.sent, 0);
    const due = await sendDueAdventLeagueLaunch(
      db,
      async ({ to, subject }) => {
        sentTo.push({ to, subject });
        return { sent: true };
      },
      AT_LAUNCH,
      { paceMs: 0 },
    );
    assert.equal(due.sent, 1);
    assert.deepEqual(sentTo, [{ to: "ana@mojput-test.hr", subject: "Adventska liga je počela" }]);
    const again = await sendDueAdventLeagueLaunch(db, async () => ({ sent: true }), new Date("2026-12-05T16:00:00.000Z"), { paceMs: 0 });
    assert.equal(again.sent, 0);
  });

  it("neuspjelo slanje ostaje za sljedeći pokušaj", async () => {
    const db = createDb();
    const failed = await sendDueAdventLeagueLaunch(db, async () => ({ sent: false }), AT_LAUNCH, { paceMs: 0 });
    assert.equal(failed.sent, 0);
    const sentTo = [];
    const retry = await sendDueAdventLeagueLaunch(
      db,
      async ({ to }) => {
        sentTo.push(to);
        return { sent: true };
      },
      AT_LAUNCH,
      { paceMs: 0 },
    );
    assert.deepEqual(sentTo, ["ana@mojput-test.hr"]);
    assert.equal(retry.sent, 1);
  });
});
