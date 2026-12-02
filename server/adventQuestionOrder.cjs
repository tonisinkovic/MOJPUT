"use strict";

function hashString(input) {
  let hash = 2166136261;
  const text = String(input);
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Stabilan redoslijed pitanja za igrača i dan. Isti korisnik uvijek dobije isti poredak. */
function adventQuestionOrder(userId, dayKey, indices) {
  const order = [...indices].filter((index) => Number.isInteger(index)).sort((a, b) => a - b);
  const rand = mulberry32(hashString(`${userId}\0${dayKey}`));
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const swap = order[i];
    order[i] = order[j];
    order[j] = swap;
  }
  return order;
}

module.exports = {
  adventQuestionOrder,
};
