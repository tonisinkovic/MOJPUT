import { useState } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { ADVENT_TIME_BANDS } from "@/lib/adventLeagueScoring";
import { cn } from "@/lib/utils";

type AdventQuizFeedbackCardProps = {
  correct: boolean;
  score: number;
  explanation?: string | null;
  suggestion?: string | null;
  suggestionLabel?: string | null;
  correctAnswerLabel?: string | null;
  isLast: boolean;
  acceptingSuggestion?: boolean;
  suggestionError?: string | null;
  onAcceptSuggestion?: () => void;
  onNext: () => void;
};

function suggestionAnswer(suggestion?: string | null, suggestionLabel?: string | null) {
  if (suggestionLabel) return suggestionLabel;
  const match = String(suggestion || "").match(/^Mislite li (.+)\?$/);
  return match?.[1] || null;
}

export function AdventQuizFeedbackCard({
  correct,
  score,
  explanation,
  suggestion,
  suggestionLabel,
  correctAnswerLabel,
  isLast,
  acceptingSuggestion = false,
  suggestionError,
  onAcceptSuggestion,
  onNext,
}: AdventQuizFeedbackCardProps) {
  const label = suggestionAnswer(suggestion, suggestionLabel);
  const pending = Boolean(!correct && label && onAcceptSuggestion);
  const [declined, setDeclined] = useState(false);
  const band = correct ? ADVENT_TIME_BANDS.find((item) => item.points === score) : undefined;

  if (pending && !declined) {
    return (
      <div className="advent-glass-gold rounded-2xl p-5 sm:p-6">
        <h2 className="text-lg font-extrabold text-[hsl(var(--advent-ivory))]">Mislite li {label}?</h2>
        <p className="mt-2 text-sm font-medium leading-relaxed advent-text-muted">
          Potvrdi ako si to mislio. Tek tada se odgovor boduje.
        </p>
        {suggestionError ? (
          <p className="mt-3 text-sm font-semibold text-[hsl(0,70%,70%)]">{suggestionError}</p>
        ) : null}
        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            className="advent-btn-gold advent-shimmer rounded-xl min-h-12 px-6 font-extrabold text-sm"
            disabled={acceptingSuggestion}
            onClick={onAcceptSuggestion}
          >
            Da, {label}
          </button>
          <button
            type="button"
            className="advent-btn-ghost rounded-xl min-h-12 px-6 font-extrabold text-sm"
            disabled={acceptingSuggestion}
            onClick={() => setDeclined(true)}
          >
            Ne
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "rounded-2xl p-5 sm:p-6",
        correct ? "advent-feedback-correct" : "advent-feedback-incorrect",
      )}
    >
      <div className="flex items-start gap-3">
        {correct ? (
          <CheckCircle2
            className="mt-0.5 h-8 w-8 text-[hsl(152,60%,50%)] animate-advent-scale-in"
            aria-hidden
          />
        ) : (
          <XCircle
            className="mt-0.5 h-8 w-8 text-[hsl(var(--advent-frost)/0.4)]"
            aria-hidden
          />
        )}
        <div>
          <h2
            className={cn(
              "text-lg font-extrabold",
              correct
                ? "text-[hsl(152,60%,60%)]"
                : "text-[hsl(var(--advent-frost)/0.5)]",
            )}
          >
            {correct ? "Točno!" : score > 0 ? "Blizu!" : "Netočno"}
          </h2>
          <div className="mt-1">
            <p className="text-2xl font-extrabold tabular-nums" style={{ color: "hsl(var(--advent-gold))" }}>
              {score} bodova
            </p>
            {band ? (
              <p className="text-sm font-semibold text-[hsl(var(--advent-gold-soft))]">
                Pojas brzine: do {band.maxSeconds} s
              </p>
            ) : null}
          </div>
        </div>
      </div>

      {!correct && correctAnswerLabel ? (
        <p className="advent-glass rounded-xl p-3 mt-3 text-sm font-semibold leading-relaxed text-[hsl(var(--advent-ivory))]">
          Točan odgovor: {correctAnswerLabel}
        </p>
      ) : null}

      {explanation && correct ? (
        <p className="advent-glass rounded-xl p-3 mt-3 text-sm font-medium text-[hsl(var(--advent-frost)/0.7)] leading-relaxed">
          {explanation}
        </p>
      ) : null}

      <button
        type="button"
        className="advent-btn-gold advent-shimmer rounded-xl min-h-12 px-6 font-extrabold text-sm mt-6 w-full sm:w-auto"
        onClick={onNext}
      >
        {isLast ? "Završi kviz" : "Dalje"}
      </button>
    </div>
  );
}
