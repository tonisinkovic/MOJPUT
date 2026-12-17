/** Pravila ulaza u bubanj nagradne igre (potpisani dres). */
export const ADVENT_DRAW_TICKET_TIERS = [
  { label: "do 5 000 bodova", tickets: 1 },
  { label: "više od 5 000", tickets: 2 },
  { label: "više od 10 000", tickets: 3 },
  { label: "više od 13 000", tickets: 4 },
  { label: "više od 15 000", tickets: 6 },
] as const;

export const ADVENT_DRAW_JERSEY_NAME = "potpisani dres Hrvatske nogometne reprezentacije";
