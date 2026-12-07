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

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function loadAdventSeason() {
  if (!cachedSeason) cachedSeason = readJson(SEASON_PATH);
  return cachedSeason;
}

function loadAdventDaysByKey() {
  if (!cachedDaysByKey) {
    const raw = readJson(DAYS_PATH);
    const map = new Map();
    for (const day of raw.days || []) {
      map.set(day.dayKey, day);
    }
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
  const map = loadAdventDaysByKey();
  const { day: normalized } = normalizeDayPackageTimeLimits(JSON.parse(JSON.stringify(day)));
  map.set(String(day.dayKey), normalized);
}

function normalizeDayPackageTimeLimits(day) {
  if (!day || !Array.isArray(day.questions)) return { day, changed: false };
  let changed = false;
  const questions = day.questions.map((q) => {
    const text = String(q?.text || "");
    const isTarget =
      /palic|lopatic/i.test(text) ||
      (String(day.dayKey) === "2026-12-08" && Number(q?.index) === 8);
    if (!isTarget) return q;
    if (Number(q.timeLimitSec) === 30) return q;
    changed = true;
    return { ...q, timeLimitSec: 30 };
  });
  return { day: changed ? { ...day, questions } : day, changed };
}

async function hydrateAdventDaysFromDb(db) {
  if (!db) return { applied: 0, fixed: 0 };
  let rows;
  try {
    rows = await db.all("SELECT day_key, payload FROM advent_day_packages");
  } catch (err) {
    const msg = String(err?.message || err || "").toLowerCase();
    if (msg.includes("no such table") || msg.includes("does not exist")) return { applied: 0, fixed: 0 };
    throw err;
  }
  if (!Array.isArray(rows) || !rows.length) return { applied: 0, fixed: 0 };
  const map = loadAdventDaysByKey();
  let applied = 0;
  let fixed = 0;
  for (const row of rows) {
    try {
      const payload = typeof row.payload === "string" ? JSON.parse(row.payload) : row.payload;
      if (!payload || typeof payload !== "object") continue;
      const dayKey = String(row.day_key || payload.dayKey || "").trim();
      if (!dayKey) continue;
      const { day: normalized, changed } = normalizeDayPackageTimeLimits({ ...payload, dayKey });
      map.set(dayKey, normalized);
      applied += 1;
      if (changed) {
        fixed += 1;
        try {
          await persistAdventDayPackage(db, normalized);
        } catch (err) {
          console.warn("[advent] normalize timeLimit persist:", err?.message || err);
        }
      }
    } catch {
      /* skip broken row */
    }
  }
  return { applied, fixed };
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