import weeks from "@/data/advent-league/weeks.json";

export type AdventWeek = {
  id: number;
  label: string;
  from: string;
  to: string;
};

export const ADVENT_WEEKS = weeks as AdventWeek[];

export function currentAdventWeekId(dayKey: string): number {
  const started = ADVENT_WEEKS.filter((week) => week.from <= dayKey);
  return (started[started.length - 1] || ADVENT_WEEKS[0]).id;
}
