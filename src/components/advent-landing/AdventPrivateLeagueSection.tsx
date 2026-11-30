import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Clock, KeyRound, Loader2, LogIn, Plus, SearchX, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  adventCreateLeague,
  adventFetchMyLeagues,
  adventJoinLeague,
  isApiError,
  type AdventPrivateLeague,
} from "@/lib/adventLeagueApi";
import { PrivateLeagueDetail } from "./private-league/PrivateLeagueDetail";
import {
  BTN_GHOST,
  BTN_GOLD,
  CODE_LENGTH,
  INPUT_CLASS,
  NAME_MAX,
  NAME_MIN,
  Pill,
  isValidName,
  leagueToast,
  memberWord,
  normalizeName,
} from "./private-league/shared";

type Props = {
  loggedIn: boolean;
};

type Mode = "create" | "join" | null;
type JoinProblem = { kind: "notfound" | "limit" | "other"; message: string };

/** Dopušta zaljepljen kod s razmacima/crticama; prikazuje velika slova. */
function cleanCodeInput(raw: string) {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function JoinProblemNotice({ problem }: { problem: JoinProblem }) {
  const Icon = problem.kind === "notfound" ? SearchX : problem.kind === "limit" ? Clock : KeyRound;
  const title =
    problem.kind === "notfound" ? "Kod nije pronađen" : problem.kind === "limit" ? "Pričekaj malo" : "Nije uspjelo";
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-xl border border-[hsl(0_70%_60%/0.45)] bg-[hsl(0_70%_50%/0.12)] px-4 py-3"
    >
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[hsl(0_70%_60%/0.2)] text-[hsl(0,85%,78%)]">
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-sm font-extrabold text-[hsl(0,85%,82%)]">{title}</p>
        <p className="mt-0.5 text-sm font-medium leading-relaxed advent-text-ivory">{problem.message}</p>
        {problem.kind === "notfound" ? (
          <p className="mt-1 text-xs font-semibold advent-text-muted">
            Kod ima {CODE_LENGTH} znakova (slova i brojke). Zatraži ga od osobe koja je kreirala ligu.
          </p>
        ) : null}
      </div>
    </div>
  );
}

function MyLeagueItem({ league, onOpen }: { league: AdventPrivateLeague; onOpen: () => void }) {
  const count = league.memberCount ?? 1;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="advent-glass-frost group flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left transition hover:border-[hsl(var(--advent-gold)/0.45)] hover:bg-[hsl(var(--advent-frost)/0.1)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--advent-gold)/0.5)]"
      aria-label={`Otvori ligu ${league.name}`}
    >
      <span
        aria-hidden
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[hsl(var(--advent-gold)/0.16)] text-[hsl(var(--advent-gold))]"
      >
        <Users className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="advent-text-ivory flex flex-wrap items-center gap-2 break-words text-base font-extrabold">
          {league.name}
          {league.isOwner !== undefined ? (
            <Pill tone={league.isOwner ? "gold" : "frost"}>{league.isOwner ? "Kreator" : "Član"}</Pill>
          ) : null}
        </span>
        <span className="text-xs font-semibold advent-text-muted">
          {count} {memberWord(count)} · kod <span className="font-mono tracking-wider">{league.code}</span>
        </span>
      </span>
      <ChevronRight
        className="h-5 w-5 shrink-0 text-[hsl(var(--advent-frost)/0.5)] transition group-hover:translate-x-0.5 group-hover:text-[hsl(var(--advent-gold))]"
        aria-hidden
      />
    </button>
  );
}

export function AdventPrivateLeagueSection({ loggedIn }: Props) {
  const sectionRef = useRef<HTMLElement>(null);
  const [leagues, setLeagues] = useState<AdventPrivateLeague[]>([]);
  const [listLoaded, setListLoaded] = useState(false);
  const [mode, setMode] = useState<Mode>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joinProblem, setJoinProblem] = useState<JoinProblem | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);

  const loadMine = useCallback(async () => {
    const res = await adventFetchMyLeagues();
    setListLoaded(true);
    if (isApiError(res) || !res.data) return;
    setLeagues(res.data.leagues);
  }, []);

  useEffect(() => {
    if (loggedIn) void loadMine();
  }, [loggedIn, loadMine]);

  const upsertLeague = useCallback((league: AdventPrivateLeague) => {
    setLeagues((prev) => {
      const i = prev.findIndex((l) => l.id === league.id);
      if (i === -1) return [league, ...prev];
      const next = prev.slice();
      next[i] = { ...prev[i], ...league };
      return next;
    });
  }, []);

  const scrollToSection = () => {
    window.requestAnimationFrame(() => sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const openLeague = useCallback((id: number) => {
    setOpenId(id);
    setMode(null);
    scrollToSection();
  }, []);

  const closeLeague = useCallback(() => {
    setOpenId(null);
    void loadMine();
    scrollToSection();
  }, [loadMine]);

  const onGone = useCallback(
    (id: number) => {
      setLeagues((prev) => prev.filter((l) => l.id !== id));
      setOpenId(null);
      void loadMine();
      scrollToSection();
    },
    [loadMine],
  );

  const trimmed = normalizeName(name);
  const nameValid = isValidName(name);
  const codeValid = code.length === CODE_LENGTH;

  const closeForm = () => {
    setMode(null);
    setName("");
    setCode("");
    setError(null);
    setJoinProblem(null);
  };

  const openForm = (next: Exclude<Mode, null>) => {
    setMode(next);
    setError(null);
    setJoinProblem(null);
  };

  const onCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!nameValid || pending) return;
    setPending(true);
    setError(null);
    const res = await adventCreateLeague(trimmed);
    setPending(false);
    if (isApiError(res) || !res.data) {
      const message = isApiError(res) ? res.message || "Liga nije kreirana." : "Liga nije kreirana.";
      setError(message);
      leagueToast.error("Liga nije kreirana", message);
      return;
    }
    const league = res.data.league;
    upsertLeague(league);
    closeForm();
    leagueToast.success("Liga je kreirana", `Kod ${league.code} — pošalji ga prijateljima.`);
    openLeague(league.id);
  };

  const onJoin = async (e: FormEvent) => {
    e.preventDefault();
    if (!codeValid || pending) return;
    setPending(true);
    setJoinProblem(null);
    const res = await adventJoinLeague(code);
    setPending(false);
    if (isApiError(res) || !res.data) {
      const message = isApiError(res) ? res.message : "";
      const kind = isApiError(res) && res.code === "LEAGUE_NOT_FOUND" ? "notfound" : /previše/i.test(message) ? "limit" : "other";
      setJoinProblem({ kind, message: message || "Pridruživanje nije uspjelo. Pokušaj ponovno." });
      return;
    }
    const { league, alreadyMember } = res.data;
    upsertLeague(league);
    closeForm();
    if (alreadyMember) leagueToast.info("Već si član ove lige", `Otvaram „${league.name}”.`);
    else leagueToast.success("Ušao/la si u ligu", `Dobrodošao/la u „${league.name}”!`);
    openLeague(league.id);
  };

  const openLeagueData = openId !== null ? leagues.find((l) => l.id === openId) : undefined;

  return (
    <section
      ref={sectionRef}
      id="advent-vlastite-lige"
      className="scroll-mt-24 advent-glass-gold rounded-2xl p-5 sm:p-7"
      aria-labelledby="advent-private-league-heading"
    >
      <h2 id="advent-private-league-heading" className="advent-heading advent-text-gold text-2xl sm:text-3xl">
        🏆 Stvaranje vlastite lige 👥
      </h2>
      <p className="mt-2 text-sm font-medium leading-relaxed advent-text-muted">
        Napravi ligu za razred, ekipu ili obitelj — ili se pridruži postojećoj pomoću koda koji ti je netko poslao.
      </p>

      {!loggedIn ? (
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Button asChild size="lg" className={BTN_GOLD}>
            <Link to="/prijava?next=/adventska-liga">Prijavi se i kreiraj ili uđi u ligu</Link>
          </Button>
        </div>
      ) : openId !== null ? (
        <div className="mt-5">
          <PrivateLeagueDetail
            key={openId}
            leagueId={openId}
            initial={openLeagueData}
            onBack={closeLeague}
            onLeagueUpdate={upsertLeague}
            onGone={onGone}
          />
        </div>
      ) : (
        <div className="mt-5 space-y-5">
          {mode === "create" ? (
            <form onSubmit={(e) => void onCreate(e)} className="space-y-3">
              <label htmlFor="advent-league-name" className="block text-sm font-bold advent-text-ivory">
                Naziv lige
              </label>
              <input
                id="advent-league-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={NAME_MAX}
                autoFocus
                autoComplete="off"
                placeholder="npr. 4.b Gimnazija Split"
                className={INPUT_CLASS}
              />
              <p className="text-xs font-semibold advent-text-muted">
                {trimmed.length}/{NAME_MAX} znakova · najmanje {NAME_MIN}
              </p>
              {error ? <p className="text-sm font-semibold text-[hsl(0,70%,72%)]">{error}</p> : null}
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <Button type="submit" size="lg" disabled={!nameValid || pending} className={`${BTN_GOLD} advent-shimmer`}>
                  {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                  Potvrdi i kreiraj
                </Button>
                <Button type="button" size="lg" variant="outline" disabled={pending} onClick={closeForm} className={BTN_GHOST}>
                  Odustani
                </Button>
              </div>
            </form>
          ) : mode === "join" ? (
            <form onSubmit={(e) => void onJoin(e)} className="space-y-3">
              <label htmlFor="advent-league-code" className="block text-sm font-bold advent-text-ivory">
                Kod lige
              </label>
              <input
                id="advent-league-code"
                type="text"
                value={code}
                onChange={(e) => {
                  setCode(cleanCodeInput(e.target.value).slice(0, CODE_LENGTH));
                  if (joinProblem) setJoinProblem(null);
                }}
                autoFocus
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                placeholder="npr. K7M2QX"
                aria-invalid={joinProblem?.kind === "notfound"}
                className={`${INPUT_CLASS} font-mono text-xl font-extrabold uppercase tracking-[0.3em] text-[hsl(var(--advent-gold))] placeholder:text-sm placeholder:font-semibold placeholder:normal-case placeholder:tracking-normal sm:text-xl`}
              />
              <p className="text-xs font-semibold advent-text-muted">
                {code.length}/{CODE_LENGTH} znakova · kod si dobio od osobe koja je kreirala ligu
              </p>
              {joinProblem ? <JoinProblemNotice problem={joinProblem} /> : null}
              <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <Button type="submit" size="lg" disabled={!codeValid || pending} className={`${BTN_GOLD} advent-shimmer`}>
                  {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <LogIn className="h-4 w-4" aria-hidden />}
                  Uđi u ligu
                </Button>
                <Button type="button" size="lg" variant="outline" disabled={pending} onClick={closeForm} className={BTN_GHOST}>
                  Odustani
                </Button>
              </div>
            </form>
          ) : (
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Button
                type="button"
                size="lg"
                onClick={() => openForm("create")}
                variant={leagues.length > 0 ? "outline" : "default"}
                className={leagues.length > 0 ? BTN_GHOST : `${BTN_GOLD} advent-shimmer`}
              >
                <Plus className="h-4 w-4" aria-hidden />
                {leagues.length > 0 ? "Kreiraj još jednu ligu" : "Kreiraj vlastitu ligu"}
              </Button>
              <Button type="button" size="lg" variant="outline" onClick={() => openForm("join")} className={BTN_GHOST}>
                <LogIn className="h-4 w-4" aria-hidden />
                Pridruži se ligi
              </Button>
            </div>
          )}

          <div className="space-y-2">
            <h3 className="flex items-baseline gap-2 text-base font-extrabold advent-text-ivory">
              Moje lige
              {leagues.length > 0 ? <span className="text-xs font-semibold advent-text-muted">({leagues.length})</span> : null}
            </h3>
            {!listLoaded ? (
              <p className="inline-flex items-center gap-2 text-sm font-semibold advent-text-muted">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Učitavam tvoje lige…
              </p>
            ) : leagues.length === 0 ? (
              <p className="advent-glass-frost rounded-xl px-4 py-5 text-center text-sm font-medium advent-text-muted">
                Još nisi ni u jednoj ligi. Kreiraj svoju ili upiši kod koji ti je netko poslao.
              </p>
            ) : (
              <ul className="space-y-2">
                {leagues.map((league) => (
                  <li key={league.id}>
                    <MyLeagueItem league={league} onOpen={() => openLeague(league.id)} />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
