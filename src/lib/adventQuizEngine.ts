import type { AdventAnsweredQuestion, AdventAnswerResult, AdventClientQuestion } from "@/lib/adventLeagueApi";
import { ADVENT_QUESTIONS_PER_DAY } from "@/lib/adventLeagueApi";

export type AdventQuizPhase =
  | "loading"
  | "integrityNotice"
  | "ready"
  | "error"
  | "playing"
  | "confirm"
  | "submitting"
  | "feedback"
  | "completing"
  | "results";

export type AnsweredMap = Record<number, AdventAnsweredQuestion & Partial<AdventAnswerResult>>;

export function firstUnansweredIndex(answered: AnsweredMap, total = ADVENT_QUESTIONS_PER_DAY): number {
  for (let i = 0; i < total; i++) {
    if (!answered[i]) return i;
  }
  return total;
}

export function firstUnansweredPlayPosition(
  questions: { index: number }[],
  answered: AnsweredMap,
): number {
  const position = questions.findIndex((question) => !answered[question.index]);
  return position === -1 ? questions.length : position;
}

export function mergeAnsweredFromServer(rows: AdventAnsweredQuestion[]): AnsweredMap {
  const map: AnsweredMap = {};
  for (const row of rows) {
    map[row.questionIndex] = row;
  }
  return map;
}

export function questionByIndex(questions: AdventClientQuestion[], index: number): AdventClientQuestion | null {
  return questions.find((q) => q.index === index) ?? questions[index] ?? null;
}

export function allQuestionsAnswered(answered: AnsweredMap, total = ADVENT_QUESTIONS_PER_DAY): boolean {
  return firstUnansweredIndex(answered, total) >= total;
}

/** Od 6. 12. bonus nije jedanaesto pitanje u brojaču. 5. 12. ostaje 11/11. */
export const BONUS_SEPARATE_FROM_DAY = "2026-12-06";

export function quizCountsBonusApart(dayKey: string | null | undefined): boolean {
  return Boolean(dayKey && dayKey >= BONUS_SEPARATE_FROM_DAY);
}

export function scoredQuestionTotal(
  dayKey: string | null | undefined,
  questions: { bonus?: boolean }[],
): number {
  if (!quizCountsBonusApart(dayKey)) return questions.length || ADVENT_QUESTIONS_PER_DAY;
  const regular = questions.filter((question) => question.bonus !== true).length;
  return regular || ADVENT_QUESTIONS_PER_DAY;
}

export function answerSlotLabel(
  dayKey: string | null | undefined,
  questionIndex: number,
  bonus: boolean,
): string {
  if (quizCountsBonusApart(dayKey) && bonus) return "BONUS";
  return String(questionIndex + 1);
}