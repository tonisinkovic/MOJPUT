"use strict";

/** Dan za koji se igračima s visokim rezultatom prikazuje upozorenje o razmatranju. */
const INTEGRITY_REVIEW_DAY_KEY = "2026-12-09";
/** Strogo više od ovog praga (zbroj završenih dana). */
const INTEGRITY_REVIEW_SCORE_THRESHOLD = 4000;

const INTEGRITY_REVIEW_NOTICE = {
  title: "Profil na razmatranju",
  message:
    "Tvoj profil je na razmatranju zbog potencijalnog varanja. Ukoliko se nepravilnosti utvrde, može doći do oduzimanja bodova.",
};

/**
 * Soft upozorenje prije početka kviza — ne blokira igru, samo traži potvrdu na klijentu.
 * @returns {null | { title: string, message: string, threshold: number, totalScore: number }}
 */
function buildIntegrityReviewNotice({ dayKey, totalScore, alreadyStarted }) {
  if (alreadyStarted) return null;
  if (String(dayKey || "") !== INTEGRITY_REVIEW_DAY_KEY) return null;
  const score = Number(totalScore) || 0;
  if (score <= INTEGRITY_REVIEW_SCORE_THRESHOLD) return null;
  return {
    ...INTEGRITY_REVIEW_NOTICE,
    threshold: INTEGRITY_REVIEW_SCORE_THRESHOLD,
    totalScore: score,
  };
}

module.exports = {
  INTEGRITY_REVIEW_DAY_KEY,
  INTEGRITY_REVIEW_SCORE_THRESHOLD,
  INTEGRITY_REVIEW_NOTICE,
  buildIntegrityReviewNotice,
};
