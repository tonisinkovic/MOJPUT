import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Check, Gift, Loader2 } from "lucide-react";
import { adventEnterPrizeDraw, adventFetchPrizeDrawMe, isApiError } from "@/lib/adventLeagueApi";

type Experience = "junior" | "senior";

function returnPath(experience: Experience) {
  return `/?experience=${experience}&nagrada=1`;
}

/**
 * Ikona „Sudjeluj u nagradnoj igri” na Junior i Senior početnoj.
 * Upis ide u advent_prize_draw_entries, isti popis kao na ligi.
 */
export function PrizeDrawJoinButton({
  experience,
  loggedIn,
}: {
  experience: Experience;
  loggedIn: boolean;
}) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [entered, setEntered] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const clearFlag = useCallback(() => {
    if (searchParams.get("nagrada") !== "1") return;
    const next = new URLSearchParams(searchParams);
    next.delete("nagrada");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const saveEntry = useCallback(async () => {
    setPending(true);
    setMessage(null);
    const res = await adventEnterPrizeDraw();
    setPending(false);
    if (isApiError(res)) {
      setMessage(res.message || "Prijava nije spremljena. Pokušaj ponovno.");
      return false;
    }
    setEntered(true);
    setMessage(res.data?.already ? "Već si spremljen/a u nagradnoj igri." : "Tvoj račun je spremljen u nagradnu igru.");
    return true;
  }, []);

  useEffect(() => {
    if (!loggedIn) return;
    let alive = true;
    const shouldEnter = searchParams.get("nagrada") === "1";
    (async () => {
      if (shouldEnter) {
        const ok = await saveEntry();
        if (!alive) return;
        if (ok) clearFlag();
        return;
      }
      const res = await adventFetchPrizeDrawMe();
      if (!alive || isApiError(res) || !res.data) return;
      setEntered(res.data.entered);
    })();
    return () => {
      alive = false;
    };
    // nagrada=1 se obrađuje jednom kad se račun pojavi. Čišćenje URL-a ne smije ponoviti upis.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedIn]);

  const className =
    "mt-3 flex w-full items-center gap-3 rounded-2xl border border-[hsl(38_92%_48%/0.45)] bg-[hsl(38_92%_58%)] px-4 py-3 text-left text-[hsl(28_45%_12%)] shadow-[0_12px_28px_-16px_hsl(38_92%_40%/0.9)] transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(38_92%_40%)] disabled:cursor-default disabled:hover:brightness-100";

  const icon = (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[hsl(28_45%_12%)] text-[hsl(38_92%_68%)]">
      {pending ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : entered ? <Check className="h-5 w-5" aria-hidden /> : <Gift className="h-5 w-5" aria-hidden />}
    </span>
  );

  const copy = (
    <span className="min-w-0">
      <span className="block text-sm font-extrabold leading-tight sm:text-base">
        {entered ? "Prijavljen/a si u nagradnu igru (dres)" : "Sudjeluj u nagradnoj igri za dres"}
      </span>
      <span className="mt-0.5 block text-xs font-semibold leading-snug text-[hsl(28_45%_12%/0.75)]">
        {message || "Jedan klik sprema tvoj MojPut račun u listu sudionika. Ne donosi bodove."}
      </span>
    </span>
  );

  if (!loggedIn) {
    return (
      <Link to={`/prijava?next=${encodeURIComponent(returnPath(experience))}`} className={className}>
        {icon}
        {copy}
      </Link>
    );
  }

  return (
    <button type="button" className={className} disabled={pending || entered} onClick={() => void saveEntry()}>
      {icon}
      {copy}
    </button>
  );
}
