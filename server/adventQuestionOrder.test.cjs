"use strict";

const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const { adventQuestionOrder } = require("./adventQuestionOrder.cjs");

const indices = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

describe("adventQuestionOrder", () => {
  it("isti igrač i dan uvijek dobiju isti redoslijed", () => {
    const a = adventQuestionOrder(12, "2026-12-05", indices);
    const b = adventQuestionOrder(12, "2026-12-05", indices);
    assert.deepEqual(a, b);
  });

  it("redoslijed je permutacija svih pitanja dana", () => {
    const order = adventQuestionOrder(4, "2026-12-08", indices);
    assert.deepEqual([...order].sort((a, b) => a - b), indices);
  });

  it("dva igrača mogu dobiti različito prvo pitanje", () => {
    const orders = [1, 2, 3, 8, 15, 42].map((userId) => adventQuestionOrder(userId, "2026-12-05", indices));
    const firsts = new Set(orders.map((order) => order[0]));
    assert.ok(firsts.size > 1);
    const positionsOfZero = new Set(orders.map((order) => order.indexOf(0)));
    assert.ok(positionsOfZero.size > 1);
  });
});
