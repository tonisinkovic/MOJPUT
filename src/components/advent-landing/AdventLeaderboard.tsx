import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, ChevronRight, Loader2, Medal, Trophy } from "lucide-react";
import { AdventConfetti } from "@/components/advent/AdventConfetti";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  adventFetchLeaderboard,
  hasMoreLeaderboardPage,
  type AdventLeaderboardPayload,
  type AdventLeaderboardScope,
} from "@/lib/adventLeagueLeaderboard";
import { isApiError } from "@/lib/adventLeagueApi";
import { trackAdventCtaClick, trackAdventLeaderboardView } from "@/lib/adventLeagueAnalytics";
import { ADVENT_DISPLAY_NAME_CHANGED } from "@/lib/adventDisplayName";

const COMPACT_LIMIT = 8;
const PAGE_STEP = 40;
const MAX_FETCH = 100;

function rankBadgeClass(rank: number) {
  if (rank === 1) return "text-[hsl(var(--advent-gold))]";
  if (rank === 2) return "text-[hsl(0,0%,75%)]";
  if (rank === 3) return "text-[hsl(30,60%,55%)]";
  return "text-[hsl(var(--advent-frost)/0.5)]";
}

type AdventLeaderboardProps = {
  variant?: "compact" | "full";
  todayKey?: string;
  defaultScope?: AdventLeaderboardScope;
  className?: string;
  celebrate?: boolean;
};

export function AdventLeaderboard({
  variant = "full",
  todayKey,
  defaultScope = "season",
  className,
  celebrate = false,
}: AdventLeaderboardProps) {
  const [scope, setScope] = useState<AdventLeaderboardScope>(defaultScope);
  const [data, setData] = useState<AdventLeaderboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lastViewTracked = useRef<string | null>(null);
  const loadInFlight = useRef(false);
  const loadedCountRef = useRef(0);
  const loadMoreBtnRef = useRef<HTMLButtonElement | null>(null);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;

  const pageLimit = variant === "compact" ? COMPACT_LIMIT : PAGE_STEP;

  const applyPayload = useCallback((payload: AdventLeaderboardPayload, mode: "replace" | "append") => {
    setData((prev) => {
      if (mode === "append" && prev && prev.scope === payload.scope) {
        const seen = new Set(prev.entries.map((row) => row.userId));
        const extra = payload.entries.filter((row) => !seen.has(row.userId));
        const entries = [...prev.entries, ...extra];
        loadedCountRef.current = entries.length;
        return { ...payload, entries, offset: 0, limit: entries.length };
      }
      // Tihi replace nikad ne smije skratiti listu ispod onoga što je korisnik već otvorio.
      if (mode === "replace" && prev && prev.scope === payload.scope && prev.entries.length > payload.entries.length) {
        return prev;
      }
      loadedCountRef.current = payload.entries.length;
      return payload;
    });
  }, []);

  const fetchPage = useCallback(
    async (opts: { offset: number; limit: number; append?: boolean; quiet?: boolean }) => {
      if (scope === "day" && !todayKey) {
        setData(null);
        setError(null);
        setLoading(false);
        loadedCountRef.current = 0;
        return;
      }
      if (opts.quiet && loadInFlight.current) return;
      if (loadInFlight.current && opts.append) return;

      if (!opts.append && !opts.quiet) setLoading(true);
      if (opts.append) setLoadingMore(true);
      if (!opts.quiet) setError(null);
      loadInFlight.current = true;

      const scrollY = opts.append ? window.scrollY : null;
      const res = await adventFetchLeaderboard({
        scope,
        dayKey: scope === "day" ? todayKey : undefined,
        limit: opts.limit,
        offset: opts.offset,
      });

      loadInFlight.current = false;
      if (!opts.append) setLoading(false);
      if (opts.append) setLoadingMore(false);

      if (scopeRef.current !== scope) return;

      if (isApiError(res) || !res.data) {
        if (!opts.quiet) {
          setError(res.success ? "Ljestvica nije dostupna." : res.message);
          if (!opts.append) {
            setData(null);
            loadedCountRef.current = 0;
          }
        }
        return;
      }

      applyPayload(res.data, opts.append ? "append" : "replace");

      if (opts.append && scrollY != null) {
        requestAnimationFrame(() => {
          window.scrollTo({ top: scrollY });
        });
      }

      if (!opts.append && !opts.quiet) {
        const viewKey = `${variant}:${scope}`;
        if (lastViewTracked.current !== viewKey) {
          lastViewTracked.current = viewKey;
          trackAdventLeaderboardView({ scope, variant });
        }
      }
    },
    [applyPayload, scope, todayKey, variant],
  );

  // Samo promjena scope/dana/varijante radi potpuni reset — ne i tihi refresh.
  useEffect(() => {
    loadedCountRef.current = 0;
    setData(null);
    void fetchPage({ offset: 0, limit: pageLimit, quiet: false, append: false });
  }, [fetchPage, pageLimit]);

  useEffect(() => {
    const quietRefresh = () => {
      if (document.visibilityState !== "visible") return;
      const keep = Math.min(MAX_FETCH, Math.max(pageLimit, loadedCountRef.current || pageLimit));
      void fetchPage({ offset: 0, limit: keep, quiet: true, append: false });
    };
    const timer = window.setInterval(quietRefresh, 60_000);
    const onName = () => quietRefresh();
    window.addEventListener(ADVENT_DISPLAY_NAME_CHANGED, onName);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(ADVENT_DISPLAY_NAME_CHANGED, onName);
    };
  }, [fetchPage, pageLimit]);

  const title = scope === "season" ? "Ukupna ljestvica" : "Dnevna ljestvica";

  return (
    <section id="advent-leaderboard" className={cn("scroll-mt-24", className)} aria-labelledby="advent-lb-heading">
      <section className="advent-glass rounded-2xl overflow-hidden">
        <div className="border-b border-[hsl(var(--advent-frost)/0.1)] px-4 py-4 sm:px-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 id="advent-lb-heading" className="advent-heading advent-text-gold flex items-center gap-2 text-xl sm:text-2xl">
              <Trophy className="h-5 w-5" aria-hidden />
              {title}
            </h2>
            <div className="advent-glass flex rounded-lg p-0.5 text-xs font-bold">
              <button
                type="button"
                className={cn(
                  "rounded-md px-3 py-1.5 transition",
                  scope === "season"
                    ? "bg-[hsl(var(--advent-gold))] text-[hsl(var(--advent-midnight))]"
                    : "text-[hsl(var(--advent-frost)/0.5)]",
                )}
                onClick={() => setScope("season")}
              >
                Sezona
              </button>
              <button
                type="button"
                className={cn(
                  "rounded-md px-3 py-1.5 transition",
                  scope === "day"
                    ? "bg-[hsl(var(--advent-gold))] text-[hsl(var(--advent-midnight))]"
                    : "text-[hsl(var(--advent-frost)/0.5)]",
                )}
                onClick={() => setScope("day")}
                disabled={!todayKey}
              >
                Danas
              </button>
            </div>
          </div>
          {scope === "day" && todayKey ? (
            <p className="mt-1 text-xs font-semibold text-[hsl(var(--advent-frost)/0.5)]">Dan: {todayKey}</p>
          ) : null}
        </div>

        <div className="p-4 sm:p-5">
          {data?.self && data.scope === scope ? (
            <div className="advent-glass-gold mb-4 rounded-xl px-3 py-3 sm:px-4">
              <p className="text-[10px] font-extrabold uppercase tracking-wide text-[hsl(var(--advent-gold))]">Tvoj rezultat</p>
              <p className="advent-text-ivory mt-1 text-sm font-bold">{data.self.username}</p>
              <dl className="mt-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <dt className="sr-only">Pozicija</dt>
                <dd className="advent-text-ivory text-lg font-extrabold tabular-nums">
                  #{data.self.rank}
                  <span className="text-sm font-bold text-[hsl(var(--advent-frost)/0.5)]"> · {data.self.totalScore} bodova</span>
                </dd>
                {scope === "season" && data.self.daysPlayed != null ? (
                  <dd className="text-xs font-semibold text-[hsl(var(--advent-frost)/0.5)]">{data.self.daysPlayed} odigranih dana</dd>
                ) : null}
              </dl>
              <a href="#advent-racun" className="mt-2 inline-flex text-xs font-extrabold text-[hsl(var(--advent-gold))] underline-offset-4 hover:underline">
                Promijeni ime na ljestvici
              </a>
            </div>
          ) : null}

          {loading && !data ? (
            <div className="flex min-h-[140px] items-center justify-center gap-2 text-sm font-semibold text-[hsl(var(--advent-frost)/0.5)]">
              <Loader2 className="h-5 w-5 animate-spin text-[hsl(var(--advent-gold))]" aria-hidden />
              <span>Učitavam ljestvicu…</span>
            </div>
          ) : null}

          {!loading && error && !data ? (
            <div className="advent-glass-frost flex flex-col items-center gap-2 rounded-xl px-4 py-6 text-center">
              <AlertCircle className="h-8 w-8 text-[hsl(var(--advent-cranberry))]" aria-hidden />
              <p className="text-sm font-semibold text-[hsl(var(--advent-frost)/0.5)]">{error}</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="advent-btn-ghost font-bold"
                onClick={() => void fetchPage({ offset: 0, limit: pageLimit })}
              >
                Pokušaj ponovo
              </Button>
            </div>
          ) : null}

          {!loading && !error && scope === "day" && !todayKey ? (
            <p className="advent-glass-frost rounded-xl py-8 text-center text-sm font-medium text-[hsl(var(--advent-frost)/0.5)]">
              Dnevna ljestvica bit će dostupna kad sezona bude aktivna.
            </p>
          ) : null}

          {!loading && !error && data && data.scope === scope && data.entries.length === 0 ? (
            <p className="advent-glass-frost rounded-xl py-8 text-center text-sm font-medium text-[hsl(var(--advent-frost)/0.5)]">
              Još nema završenih kvizova za prikaz. Budi prvi/a na ljestvici!
            </p>
          ) : null}

          {data && data.scope === scope && data.entries.length > 0 ? (
            <>
              <AdventConfetti trigger={celebrate} />
              <ol className="space-y-2" aria-label="Ljestvica" style={{ overflowAnchor: "none" }}>
                {data.entries.map((row, index) => (
                  <li
                    key={row.userId}
                    style={index === data.entries.length - 1 ? { overflowAnchor: "auto" } : undefined}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 sm:px-4",
                      row.isYou ? "advent-row-self ring-2 ring-[hsl(var(--advent-gold)/0.7)]" : "advent-glass-frost",
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
                      <span
                        className={cn(
                          "flex w-7 shrink-0 items-center justify-center font-mono text-sm font-extrabold tabular-nums",
                          rankBadgeClass(row.rank),
                        )}
                      >
                        {row.rank <= 3 ? <Medal className="h-4 w-4" aria-hidden /> : row.rank}
                      </span>
                      <span className="advent-text-ivory truncate text-sm font-bold">
                        {row.username}
                        {row.isYou ? (
                          <span className="ml-1.5 text-[10px] font-extrabold uppercase text-[hsl(var(--advent-gold))]">(ti)</span>
                        ) : null}
                      </span>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="advent-text-ivory font-mono text-sm font-extrabold tabular-nums">{row.totalScore}</p>
                      {scope === "season" && row.daysPlayed != null ? (
                        <p className="text-[10px] font-semibold text-[hsl(var(--advent-frost)/0.5)]">{row.daysPlayed} dana</p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>

              {variant === "full" && hasMoreLeaderboardPage(data) ? (
                <Button
                  ref={loadMoreBtnRef}
                  type="button"
                  variant="outline"
                  className="advent-btn-ghost mt-4 w-full font-bold"
                  disabled={loadingMore}
                  onClick={() =>
                    void fetchPage({
                      offset: data.entries.length,
                      limit: pageLimit,
                      append: true,
                    })
                  }
                >
                  {loadingMore ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Učitavam…
                    </>
                  ) : (
                    <>Učitaj više ({data.entries.length}/{data.total})</>
                  )}
                </Button>
              ) : null}

              {variant === "compact" && data.total > data.entries.length ? (
                <Button asChild variant="link" className="mt-3 w-full font-extrabold text-[hsl(var(--advent-gold))]">
                  <Link to="/adventska-liga/ljestvica" onClick={() => trackAdventCtaClick("leaderboard_full")}>
                    Cijela ljestvica
                    <ChevronRight className="h-4 w-4" />
                  </Link>
                </Button>
              ) : null}
            </>
          ) : null}
        </div>
      </section>
    </section>
  );
}
