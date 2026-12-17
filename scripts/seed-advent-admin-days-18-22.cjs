/**
 * Ubaci pakete 18.–22. 12. 2026 kao admin day packages (izvor istine nad JSON-om).
 *
 * Lokalno (SQLite):  node scripts/seed-advent-admin-days-18-22.cjs
 * Produkcija:        MOJPUT_DATABASE_URL=... node scripts/seed-advent-admin-days-18-22.cjs
 */
"use strict";

const fs = require("fs");
const path = require("path");

async function main() {
  const packagesPath = path.join(__dirname, "data", "advent-admin-days-18-22.json");
  const payload = JSON.parse(fs.readFileSync(packagesPath, "utf8"));
  const days = Array.isArray(payload.days) ? payload.days : [];
  if (!days.length) throw new Error("Nema dana u paketu.");

  const {
    loadAdventDaysForAdmin,
    saveAdventDays,
    normalizeQuestion,
  } = require("../server/adventLeagueAdmin.cjs");
  const { persistAdventDayPackage, hydrateAdventDaysFromDb } = require("../server/adventLeagueData.cjs");
  const { createAppDb } = require("../server/appDb.cjs");

  const data = loadAdventDaysForAdmin();
  const touchDayKeys = [];

  for (const day of days) {
    const questions = [];
    for (const q of day.questions || []) {
      const normalized = normalizeQuestion(q);
      if (normalized.error) {
        throw new Error(`${day.dayKey} #${q.index}: ${normalized.error}`);
      }
      questions.push(normalized.question);
    }
    questions.sort((a, b) => a.index - b.index);
    const packageDay = {
      dayKey: day.dayKey,
      dayNumber: day.dayNumber,
      title: day.title || `Adventski kviz — dan ${day.dayNumber}`,
      active: day.active !== false,
      questions,
    };
    const idx = data.days.findIndex((d) => d.dayKey === packageDay.dayKey);
    if (idx === -1) data.days.push(packageDay);
    else data.days[idx] = packageDay;
    touchDayKeys.push(packageDay.dayKey);
  }

  data.days.sort((a, b) => String(a.dayKey).localeCompare(String(b.dayKey)));
  saveAdventDays(data, { touchDayKeys });

  const db = await createAppDb();
  await hydrateAdventDaysFromDb(db);
  for (const dayKey of touchDayKeys) {
    const day = data.days.find((d) => d.dayKey === dayKey);
    await persistAdventDayPackage(db, day);
    console.log(`[seed] admin package ${dayKey} · ${day.questions.length} pitanja`);
  }

  console.log(`[seed] gotovo: ${touchDayKeys.join(", ")}`);
  if (db.pool) await db.pool.end().catch(() => {});
  else if (db._sqlite) db._sqlite.close();
}

main().catch((err) => {
  console.error("[seed] FAIL", err);
  process.exit(1);
});
