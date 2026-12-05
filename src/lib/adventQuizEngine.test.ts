import { describe, expect, it } from "vitest";
import {
  ADVENT_QUESTIONS_PER_DAY,
  type AdventAnsweredQuestion,
} from "@/lib/adventLeagueApi";
import {
  allQuestionsAnswered,
  firstUnansweredIndex,
  firstUnansweredPlayPosition,
  mergeAnsweredFromServer,
  questionByIndex,
  answerSlotLabel,
  quizCountsBonusApart,
  scoredQuestionTotal,
} from "@/lib/adventQuizEngine";

describe("adventQuizEngine", () => {
  it("firstUnansweredIndex skips answered", () => {
    const map = mergeAnsweredFromServer([
      { questionIndex: 0, selectedAnswer: "a", correct: true, score: 100, durationMs: 1000 },
      { questionIndex: 1, selectedAnswer: "b", correct: false, score: 0, durationMs: 1000 },
    ] satisfies AdventAnsweredQuestion[]);
    expect(firstUnansweredIndex(map)).toBe(2);
    expect(allQuestionsAnswered(map)).toBe(false);
  });

  it("allQuestionsAnswered when 10 answered", () => {
    const rows: AdventAnsweredQuestion[] = Array.from({ length: ADVENT_QUESTIONS_PER_DAY }, (_, i) => ({
      questionIndex: i,
      selectedAnswer: "a",
      correct: true,
      score: 100,
      durationMs: 1000,
    }));
    const map = mergeAnsweredFromServer(rows);
    expect(allQuestionsAnswered(map)).toBe(true);
    expect(firstUnansweredIndex(map)).toBe(ADVENT_QUESTIONS_PER_DAY);
  });

  it("nastavlja kviz od prvog neodgovorenog mjesta u igračevom redu", () => {
    const questions = [{ index: 4 }, { index: 1 }, { index: 0 }];
    const answered = mergeAnsweredFromServer([
      { questionIndex: 4, selectedAnswer: "a", correct: true, score: 100, durationMs: 1000 },
    ] satisfies AdventAnsweredQuestion[]);
    expect(firstUnansweredPlayPosition(questions, answered)).toBe(1);
    expect(firstUnansweredPlayPosition(questions, {})).toBe(0);
  });

  it("questionByIndex finds by index field", () => {
    const q = questionByIndex(
      [
        { index: 0, questionText: "A", options: [] },
        { index: 2, questionText: "C", options: [] },
      ],
      2,
    );
    expect(q?.questionText).toBe("C");
  });

  it("od 6. 12. broji 10 pitanja, a jedanaesto je BONUS", () => {
    const questions = [
      ...Array.from({ length: 10 }, () => ({ bonus: false })),
      { bonus: true },
    ];
    expect(quizCountsBonusApart("2026-12-05")).toBe(false);
    expect(scoredQuestionTotal("2026-12-05", questions)).toBe(11);
    expect(answerSlotLabel("2026-12-05", 10, true)).toBe("11");

    expect(quizCountsBonusApart("2026-12-06")).toBe(true);
    expect(quizCountsBonusApart("2026-12-24")).toBe(true);
    expect(scoredQuestionTotal("2026-12-06", questions)).toBe(10);
    expect(answerSlotLabel("2026-12-06", 9, false)).toBe("10");
    expect(answerSlotLabel("2026-12-14", 10, true)).toBe("BONUS");
    expect(scoredQuestionTotal("2026-12-20", questions.slice(0, 10))).toBe(10);
  });
});