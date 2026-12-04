import { describe, expect, it } from "vitest";
import daysFile from "./advent-days.json";

describe("advent-days.json", () => {
  it("ima 20 dana kviza (5.–24. 12.)", () => {
    expect(daysFile.days).toHaveLength(20);
    expect(daysFile.days[0].dayKey).toBe("2026-12-05");
    expect(daysFile.days.at(-1)?.dayKey).toBe("2026-12-24");
  });

  it("prvih 10 dana ima bonus kao 11. pitanje, a kasniji dani imaju 10 pitanja", () => {
    for (const day of daysFile.days) {
      const withBonus = day.dayNumber <= 10;
      expect(day.questions).toHaveLength(withBonus ? 11 : 10);
      const indices = day.questions.map((q) => q.index).sort((a, b) => a - b);
      expect(indices).toEqual(withBonus ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
      const bonus = day.questions.find((q) => q.bonus);
      if (withBonus) expect(bonus?.index).toBe(10);
      else expect(bonus).toBeUndefined();
      for (const q of day.questions) {
        const type = q.type || "choice";
        if (type === "choice") {
          expect(q.options.length).toBeGreaterThanOrEqual(4);
          expect(q.correctAnswer).toMatch(/^[a-d]$/);
          expect(q.options.some((o) => o.id === q.correctAnswer)).toBe(true);
        } else if (type === "text") {
          expect(q.acceptedAnswers.length).toBeGreaterThan(0);
          expect(q.timeLimitSec).toBeGreaterThanOrEqual(5);
        } else if (type === "distance") {
          expect(q.distanceKm).toBeGreaterThan(0);
          expect(q.timeLimitSec).toBe(30);
        }
      }
    }
  });

  it("prvih 10 dana nema placeholder pitanja ni označenog točnog odgovora u tekstu opcije", () => {
    for (const day of daysFile.days.filter((item) => item.dayNumber <= 10)) {
      for (const q of day.questions) {
        expect(q.text, day.dayKey).not.toMatch(/Testno pitanje/i);
        for (const option of q.options || []) {
          expect(option.text, `${day.dayKey}#${q.index}`).not.toMatch(/\(tocno\)/i);
        }
      }
    }
  });
});