"use strict";

const { describe, it, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const {
  applyDayPackageToCache,
  clearAdminDayPackagesForTests,
  getDayPackage,
  reloadAdventLeagueData,
  getSanitizedDayQuestions,
} = require("./adventLeagueData.cjs");
const { getDayByKey, loadAdventDaysForAdmin } = require("./adventLeagueAdmin.cjs");

const DAY = "2026-12-09";

describe("admin day packages override JSON", () => {
  beforeEach(() => {
    clearAdminDayPackagesForTests();
    reloadAdventLeagueData();
  });

  afterEach(() => {
    clearAdminDayPackagesForTests();
    reloadAdventLeagueData();
  });

  it("kviz i admin čitaju admin paket umjesto JSON-a", () => {
    const base = getDayPackage(DAY);
    assert.ok(base, "JSON dan 9.12 mora postojati");
    const adminDay = {
      ...JSON.parse(JSON.stringify(base)),
      questions: [
        {
          index: 0,
          type: "text",
          text: "Admin pitanje za sutra — jedinstveni tekst",
          timeLimitSec: 30,
          options: [],
          acceptedAnswers: ["admin"],
          explanation: "admin",
        },
        ...base.questions.slice(1).map((q) => JSON.parse(JSON.stringify(q))),
      ],
    };
    applyDayPackageToCache(adminDay);

    assert.equal(getDayPackage(DAY).questions[0].text, "Admin pitanje za sutra — jedinstveni tekst");
    assert.equal(getDayByKey(DAY).questions[0].text, "Admin pitanje za sutra — jedinstveni tekst");
    assert.equal(
      getSanitizedDayQuestions(DAY)[0].questionText,
      "Admin pitanje za sutra — jedinstveni tekst",
    );
    assert.equal(
      loadAdventDaysForAdmin().days.find((d) => d.dayKey === DAY).questions[0].text,
      "Admin pitanje za sutra — jedinstveni tekst",
    );
  });

  it("reload JSON ne briše admin paket", () => {
    const base = getDayPackage(DAY);
    applyDayPackageToCache({
      ...JSON.parse(JSON.stringify(base)),
      questions: base.questions.map((q, i) => (i === 0 ? { ...q, text: "Ostaje nakon reload" } : q)),
    });

    reloadAdventLeagueData();
    assert.equal(getDayPackage(DAY).questions[0].text, "Ostaje nakon reload");
    assert.equal(getDayByKey(DAY).questions[0].text, "Ostaje nakon reload");
  });
});
