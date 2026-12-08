type AdventQuizIntegrityNoticeProps = {
  title: string;
  message: string;
  onContinue: () => void;
};

export function AdventQuizIntegrityNotice({ title, message, onContinue }: AdventQuizIntegrityNoticeProps) {
  return (
    <div
      className="advent-glass rounded-2xl border border-[hsl(var(--advent-cranberry)/0.35)] p-6 sm:p-8"
      role="alertdialog"
      aria-labelledby="advent-integrity-title"
      aria-describedby="advent-integrity-message"
    >
      <p className="text-xs font-bold uppercase tracking-wider text-[hsl(var(--advent-cranberry))]">
        Obavijest moderacije
      </p>
      <h2
        id="advent-integrity-title"
        className="mt-3 text-2xl font-extrabold leading-tight text-[hsl(var(--advent-ivory))] sm:text-3xl"
      >
        {title}
      </h2>
      <p
        id="advent-integrity-message"
        className="mt-4 text-sm font-medium leading-relaxed advent-text-muted sm:text-base"
      >
        {message}
      </p>
      <button
        type="button"
        className="advent-btn-gold advent-shimmer mt-6 min-h-12 w-full rounded-xl px-6 text-sm font-extrabold sm:w-auto"
        onClick={onContinue}
      >
        Razumijem, nastavi
      </button>
    </div>
  );
}
