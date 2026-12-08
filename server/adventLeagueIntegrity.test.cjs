const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const {
  INTEGRITY_REVIEW_DAY_KEY,
  INTEGRITY_REVIEW_SCORE_THRESHOLD,
  buildIntegrityReviewNotice,
} = require("./adventLeagueIntegrity.cjs");

describe("adventLeagueIntegrity", () => {
  it("prikazuje upozorenje za 9.12. kad je ukupno > 4000 i kviz još nije krenuo", () => {
    const notice = buildIntegrityReviewNotice({
      dayKey: INTEGRITY_REVIEW_DAY_KEY,
      totalScore: INTEGRITY_REVIEW_SCORE_THRESHOLD + 1,
      alreadyStarted: false,
    });
    assert.ok(notice);
    assert.match(notice.message, /razmatranju/i);
    assert.match(notice.message, /oduzimanja bodova/i);
  });

  it("ne prikazuje za točno 4000, drugi dan ili već započet kviz", () => {
    assert.equal(
      buildIntegrityReviewNotice({
        dayKey: INTEGRITY_REVIEW_DAY_KEY,
        totalScore: INTEGRITY_REVIEW_SCORE_THRESHOLD,
        alreadyStarted: false,
      }),
      null,
    );
    assert.equal(
      buildIntegrityReviewNotice({
        dayKey: "2026-12-08",
        totalScore: 9000,
        alreadyStarted: false,
      }),
      null,
    );
    assert.equal(
      buildIntegrityReviewNotice({
        dayKey: INTEGRITY_REVIEW_DAY_KEY,
        totalScore: 9000,
        alreadyStarted: true,
      }),
      null,
    );
  });
});
