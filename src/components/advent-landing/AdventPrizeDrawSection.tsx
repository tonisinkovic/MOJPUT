import { useCallback, useEffect, useState } from "react";
import { Gift, Loader2 } from "lucide-react";
import { Link } from "react-router-dom";
import { adventEnterPrizeDraw, adventFetchPrizeDrawMe, isApiError } from "@/lib/adventLeagueApi";
import { trackAdventCtaClick } from "@/lib/adventLeagueAnalytics";
import { ADVENT_DRAW_JERSEY_NAME, ADVENT_DRAW_TICKET_TIERS } from "@/lib/adventPrizeDrawRules";

type Props = {
  loggedIn: boolean;
  /** Ako već znamo iz /api/advent/me */
  initialEntered?: boolean;
};

export function AdventPrizeDrawSection({ loggedIn, initialEntered }: Props) {
  const [entered, setEntered] = useState(Boolean(initialEntered));
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (initialEntered != null) {
      setEntered(initialEntered);
      return;
    }
    if (!loggedIn) return;
    let alive = true;
    adventFetchPrizeDrawMe().then((res) => {
      if (!alive || isApiError(res) || !res.data) return;
      setEntered(res.data.entered);
    });
    return () => {
      alive = false;
    };
  }, [initialEntered, loggedIn]);

  const onEnter = useCallback(async () => {
    setPending(true);
    setMessage(null);
    trackAdventCtaClick("prize_draw_enter");
    const res = await adventEnterPrizeDraw();
    setPending(false);
    if (isApiError(res)) {
      setMessage(res.message || "Prijava nije uspjela.");
      return;
    }
    setEntered(true);
    setMessage(
      res.data?.already
        ? "Već si u nagradnoj igri — sretno pri izvlačenju!"
        : "Uspješno si prijavljen u nagradnu igru!",
    );
  }, []);

  return (
    <section
      className="advent-glass-gold rounded-2xl border border-[hsl(var(--advent-gold)/0.25)] p-5 sm:p-7"
      aria-labelledby="advent-prize-draw-heading"
    >
      <div className="flex gap-3">
        <Gift className="mt-0.5 h-6 w-6 shrink-0 text-[hsl(var(--advent-gold))]" aria-hidden />
        <div>
          <h2 id="advent-prize-draw-heading" className="advent-text-ivory text-lg font-extrabold sm:text-xl">
            Nagradna igra — potpisani dres
          </h2>
          <p className="advent-text-muted mt-2 text-sm font-medium leading-relaxed">
            Glavna nagrada nagradne igre je <strong className="text-[hsl(var(--advent-ivory))]">{ADVENT_DRAW_JERSEY_NAME}</strong>.
            Dres se može dobiti <strong className="text-[hsl(var(--advent-ivory))]">samo</strong> ako se prijaviš u
            nagradnu igru. Izvlačenje je nasumično iz bubnja.
          </p>
        </div>
      </div>

      <div className="mt-5 rounded-xl border border-[hsl(var(--advent-frost)/0.15)] bg-[hsl(var(--advent-midnight)/0.35)] p-4">
        <p className="text-xs font-extrabold uppercase tracking-wider text-[hsl(var(--advent-gold))]">
          Koliko puta ulaziš u bubanj?
        </p>
        <p className="advent-text-muted mt-1 text-sm font-medium">
          Ovisi o tvojim <strong className="text-[hsl(var(--advent-ivory))]">ukupnim bodovima u ligi</strong> (zbroj
          završenih dana). Više bodova = više šansi.
        </p>
        <ul className="mt-3 divide-y divide-[hsl(var(--advent-frost)/0.1)]">
          {ADVENT_DRAW_TICKET_TIERS.map((tier) => (
            <li key={tier.label} className="flex items-center justify-between gap-3 py-2.5 text-sm">
              <span className="font-medium text-[hsl(var(--advent-frost)/0.85)]">{tier.label}</span>
              <span className="shrink-0 font-extrabold text-[hsl(var(--advent-ivory))]">
                {tier.tickets} {tier.tickets === 1 ? "ulaz" : "ulaza"}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs font-medium text-[hsl(var(--advent-frost)/0.55)]">
          Nagradna igra <strong className="text-[hsl(var(--advent-frost)/0.75)]">ne dodaje bodove</strong> na ljestvicu —
          bodove dobivaš samo kroz kviz.{" "}
          <Link to="/adventska-liga/pravila" className="text-[hsl(var(--advent-gold))] underline-offset-2 hover:underline">
            Sva pravila
          </Link>
        </p>
      </div>

      {!loggedIn ? (
        <p className="mt-4 text-sm font-semibold text-[hsl(var(--advent-frost)/0.85)]">
          <Link to="/prijava?next=/adventska-liga" className="text-[hsl(var(--advent-gold))] underline-offset-4 hover:underline">
            Prijavi se
          </Link>{" "}
          pa klikni sudjelovanje u nagradnoj igri.
        </p>
      ) : entered ? (
        <p className="mt-4 rounded-xl bg-[hsl(var(--advent-evergreen)/0.35)] px-4 py-3 text-sm font-semibold text-[hsl(var(--advent-ivory))]">
          ✅ Prijavljen si. Pri izvlačenju dresa ulaziš u bubanj prema tablici iznad (do 6 ulaza).
        </p>
      ) : (
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            type="button"
            disabled={pending}
            onClick={() => void onEnter()}
            className="advent-cta-gold inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-extrabold disabled:opacity-60"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            Sudjeluj za potpisani dres
          </button>
          <p className="text-xs font-medium text-[hsl(var(--advent-frost)/0.55)]">
            Jedan klik — tvoj račun ulazi u listu sudionika.
          </p>
        </div>
      )}

      {message ? <p className="mt-3 text-sm font-semibold text-[hsl(var(--advent-gold))]">{message}</p> : null}
    </section>
  );
}
