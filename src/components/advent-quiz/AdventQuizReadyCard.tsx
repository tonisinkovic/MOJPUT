type AdventQuizReadyCardProps = {
  dayNumber: number;
  dayKey: string;
  questionCount: number;
  onStart: () => void;
};

export function AdventQuizReadyCard({ dayNumber, dayKey, questionCount, onStart }: AdventQuizReadyCardProps) {
  return (
    <div className="advent-glass-gold rounded-2xl p-6 sm:p-8">
      <p className="text-xs font-bold uppercase tracking-wider text-[hsl(var(--advent-gold))]">
        Dan {dayNumber} · {dayKey}
      </p>
      <h2 className="mt-3 text-2xl font-extrabold leading-tight text-[hsl(var(--advent-ivory))] sm:text-3xl">
        Jeste li spremni za igru?
      </h2>
      <p className="mt-3 text-sm font-medium leading-relaxed advent-text-muted">
        {questionCount > 10
          ? "10 pitanja i bonus. Kad kažeš da, kreće prvo pitanje i odbrojavanje."
          : `${questionCount} pitanja. Kad kažeš da, kreće prvo pitanje i odbrojavanje.`}
      </p>
      <button
        type="button"
        className="advent-btn-gold advent-shimmer mt-6 rounded-xl min-h-12 w-full px-6 font-extrabold text-sm sm:w-auto"
        onClick={onStart}
      >
        Da, krećemo
      </button>
    </div>
  );
}
