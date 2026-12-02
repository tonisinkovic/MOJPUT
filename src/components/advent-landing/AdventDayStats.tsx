import { useEffect, useState } from "react";
import { apiGet } from "@/lib/api";

type DayStatQuestion = {
  index: number;
  text: string;
  answered: number;
  percent: number;
};

type DayStatsPayload = {
  dayKey: string;
  dayNumber: number;
  questions: DayStatQuestion[];
};

type AdventDayStatsProps = {
  dayKey: string;
  dayNumber: number;
  onClose: () => void;
};

export function AdventDayStats({ dayKey, dayNumber, onClose }: AdventDayStatsProps) {
  const [data, setData] = useState<DayStatsPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setData(null);
    setError(null);
    void apiGet<DayStatsPayload>(`/api/advent/day-stats?dayKey=${encodeURIComponent(dayKey)}`).then((res) => {
      if (!alive) return;
      if (!res.success || !res.data) {
        setError(res.success ? "Statistika nije dostupna." : res.message);
        return;
      }
      setData(res.data);
    });
    return () => {
      alive = false;
    };
  }, [dayKey]);

  return (
    <section className="advent-glass rounded-2xl p-4 sm:p-5" aria-label={`Statistika dana ${dayNumber}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="advent-heading text-lg text-[hsl(var(--advent-gold))]">Dan {dayNumber} je zatvoren</h3>
          <p className="mt-1 text-sm font-medium text-[hsl(var(--advent-frost)/0.6)]">
            Udio točnih odgovora među ljudima koji su dan završili. Rješenja ostaju skrivena.
          </p>
        </div>
        <button type="button" className="text-xs font-extrabold text-[hsl(var(--advent-frost)/0.6)]" onClick={onClose}>
          Zatvori
        </button>
      </div>
      {error ? <p className="mt-4 text-sm font-semibold text-[hsl(0,70%,72%)]">{error}</p> : null}
      {!data && !error ? <p className="mt-4 text-sm font-semibold text-[hsl(var(--advent-frost)/0.5)]">Učitavam…</p> : null}
      {data ? (
        <ol className="mt-4 space-y-3">
          {data.questions.map((question, index) => (
            <li key={question.index}>
              <p className="text-sm font-bold text-[hsl(var(--advent-ivory))]">
                {index + 1}. {question.text}
              </p>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-[hsl(var(--advent-frost)/0.12)]">
                <div className="h-full rounded-full bg-[hsl(var(--advent-gold))]" style={{ width: `${question.percent}%` }} />
              </div>
              <p className="mt-1 text-[11px] font-semibold text-[hsl(var(--advent-frost)/0.55)]">
                {question.percent}% točno · {question.answered} odgovora
              </p>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}
