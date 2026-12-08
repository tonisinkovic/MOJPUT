"use strict";

const fs = require("fs");
const path = require("path");
const { questionTypeOf } = require("./adventLeagueGrading.cjs");
const { resolveTimeLimitSec } = require("./adventLeagueScoring.cjs");

const DATA_DIR = path.join(__dirname, "..", "src", "data", "advent-league");
const SEASON_PATH = path.join(DATA_DIR, "season.json");
const DAYS_PATH = path.join(DATA_DIR, "advent-days.json");

let cachedSeason = null;
let cachedDaysByKey = null;
/** Admin / DB paketi — ostaju i nakon reload JSON-a. Admin je izvor istine. */
const adminDayPackagesByKey = new Map();

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function cloneDay(day) {
  return JSON.parse(JSON.stringify(day));
}

function loadAdventSeason() {
  if (!cachedSeason) cachedSeason = readJson(SEASON_PATH);
  return cachedSeason;
}

function applyAdminPackagesToMap(map) {
  for (const [dayKey, day] of adminDayPackagesByKey.entries()) {
    map.set(dayKey, cloneDay(day));
  }
}

function loadAdventDaysByKey() {
  if (!cachedDaysByKey) {
    const raw = readJson(DAYS_PATH);
    const map = new Map();
    for (const day of raw.days || []) {
      map.set(day.dayKey, day);
    }
    applyAdminPackagesToMap(map);
    cachedDaysByKey = map;
  }
  return cachedDaysByKey;
}

function reloadAdventLeagueData() {
  cachedSeason = null;
  cachedDaysByKey = null;
  return { season: loadAdventSeason(), days: loadAdventDaysByKey() };
}

function applyDayPackageToCache(day) {
  if (!day?.dayKey) return;
  const key = String(day.dayKey);
  const copy = cloneDay({ ...day, dayKey: key });
  adminDayPackagesByKey.set(key, copy);
  const map = loadAdventDaysByKey();
  map.set(key, cloneDay(copy));
}

function listAdminDayPackageKeys() {
  return [...adminDayPackagesByKey.keys()].sort();
}

function clearAdminDayPackagesForTests() {
  adminDayPackagesByKey.clear();
  cachedDaysByKey = null;
}

async function hydrateAdventDaysFromDb(db) {
  if (!db) return { applied: 0 };
  let rows;
  try {
    rows = await db.all("SELECT day_key, payload FROM advent_day_packages");
  } catch (err) {
    const msg = String(err?.message || err || "").toLowerCase();
    if (msg.includes("no such table") || msg.includes("does not exist")) return { applied: 0 };
    throw err;
  }
  if (!Array.isArray(rows) || !rows.length) return { applied: 0 };
  loadAdventDaysByKey();
  let applied = 0;
  for (const row of rows) {
    try {
      const payload = typeof row.payload === "string" ? JSON.parse(row.payload) : row.payload;
      if (!payload || typeof payload !== "object") continue;
      const dayKey = String(row.day_key || payload.dayKey || "").trim();
      if (!dayKey) continue;
      applyDayPackageToCache({ ...payload, dayKey });
      applied += 1;
    } catch {
      /* skip broken row */
    }
  }
  return { applied };
}

async function persistAdventDayPackage(db, day) {
  if (!db || !day?.dayKey) return;
  const payload = JSON.stringify(day);
  const updatedAt = new Date().toISOString();
  await db.run(
    `INSERT INTO advent_day_packages (day_key, payload, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(day_key) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at`,
    day.dayKey,
    payload,
    updatedAt,
  );
  applyDayPackageToCache(day);
}

const {
  isDayKeyQuizDay,
  isDayKeyInCalendar,
  listQuizDayKeys,
  countQuizDays,
  getQuizEndDate,
  getCalendarEndDate,
} = require("./adventSeason.cjs");

/** Kviz se može igrati samo na danima s pitanjima (ne uključuje npr. 25.12.). */
function isDayKeyInSeason(dayKey) {
  return isDayKeyQuizDay(dayKey);
}

function resolveTodayDayKey(getChatDayKey) {
  const dev = String(process.env.ADVENT_DEV_TODAY_KEY || "").trim();
  if (dev && process.env.NODE_ENV === "production") {
    console.warn("[advent] ADVENT_DEV_TODAY_KEY je ignoriran u produkciji.");
  }
  if (dev && process.env.NODE_ENV !== "production") return dev;
  return getChatDayKey();
}

function getDayPackage(dayKey) {
  const days = loadAdventDaysByKey();
  return days.get(dayKey) || null;
}

function mapQuestionClientShape(q) {
  const type = questionTypeOf(q);
  return {
    index: q.index,
    questionText: q.text,
    type,
    timeLimitSec: resolveTimeLimitSec(q),
    category: q.category || null,
    bonus: q.bonus === true,
    options: type === "choice" && Array.isArray(q.options) ? q.options : [],
    unit: type === "distance" ? "km" : null,
  };
}

function getSanitizedDayQuestions(dayKey) {
  const day = getDayPackage(dayKey);
  if (!day) return null;
  return day.questions.map(mapQuestionClientShape);
}

function getFullQuestion(dayKey, questionIndex) {
  const day = getDayPackage(dayKey);
  if (!day) return null;
  return day.questions.find((q) => q.index === questionIndex) || null;
}

function questionTotalForDay(dayKey) {
  const day = getDayPackage(dayKey);
  const count = Array.isArray(day?.questions) ? day.questions.length : 0;
  return count >= 10 && count <= 11 ? count : 0;
}

module.exports = {
  DATA_DIR,
  ADVENT_QUESTIONS_PER_DAY: 10,
  loadAdventSeason,
  loadAdventDaysByKey,
  reloadAdventLeagueData,
  applyDayPackageToCache,
  listAdminDayPackageKeys,
  clearAdminDayPackagesForTests,
  hydrateAdventDaysFromDb,
  persistAdventDayPackage,
  isDayKeyInSeason,
  isDayKeyInCalendar,
  listQuizDayKeys,
  countQuizDays,
  getQuizEndDate,
  getCalendarEndDate,
  resolveTodayDayKey,
  getDayPackage,
  getSanitizedDayQuestions,
  getFullQuestion,
  questionTotalForDay,
  mapQuestionClientShape,
};
