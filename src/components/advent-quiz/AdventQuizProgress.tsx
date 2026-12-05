import { cn } from "@/lib/utils";

type AdventQuizProgressProps = {
  current: number;
  total: number;
  /** Jedanaesto pitanje se ne broji u ukupno. */
  bonus?: boolean;
  className?: string;
};

export function AdventQuizProgress({ current, total, bonus = false, className }: AdventQuizProgressProps) {
  const shown = Math.min(current, total);
  return (
    <div
      className={cn("flex flex-col items-center gap-1", className)}
      role="progressbar"
      aria-valuenow={bonus ? total : shown}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuetext={bonus ? "BONUS pitanje" : `Pitanje ${Math.min(shown + 1, total)} od ${total}`}
    >
      <div className="flex items-center gap-1.5">
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={cn(
              "h-3 w-3 rounded-full transition-all duration-300",
              bonus || i < shown
                ? "bg-[hsl(var(--advent-gold))]"
                : i === shown
                  ? "bg-[hsl(var(--advent-gold))] animate-advent-glow-pulse ring-2 ring-[hsl(var(--advent-gold)/0.3)]"
                  : "bg-[hsl(var(--advent-frost)/0.15)]",
            )}
          />
        ))}
      </div>
      <p className="text-xs font-semibold advent-text-muted mt-1.5">
        {bonus ? "BONUS pitanje" : `Pitanje ${Math.min(shown + 1, total)}/${total}`}
      </p>
    </div>
  );
}
