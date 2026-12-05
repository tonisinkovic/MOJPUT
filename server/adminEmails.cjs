"use strict";

/** Uvijek admin, čak i ako Renderov ADMIN_EMAILS nabraja samo stariji račun. */
const BUILTIN_ADMIN_EMAILS = ["mojputhr@gmail.com", "iperija82@gmail.com"];

function getAdminEmailSet() {
  const raw = String(process.env.ADMIN_EMAILS || process.env.ADMIN_EMAIL || "").trim();
  const fromEnv = raw.split(/[,;]+/);
  return new Set(
    [...BUILTIN_ADMIN_EMAILS, ...fromEnv].map((email) => String(email || "").trim().toLowerCase()).filter(Boolean),
  );
}

function isAdminEmail(email) {
  return getAdminEmailSet().has(String(email || "").trim().toLowerCase());
}

module.exports = {
  BUILTIN_ADMIN_EMAILS,
  getAdminEmailSet,
  isAdminEmail,
};
