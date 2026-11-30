import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Crown,
  Loader2,
  LogOut,
  Medal,
  Pencil,
  Trophy,
  UserMinus,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  adventFetchLeagueDetail,
  adventLeaveLeague,
  adventRemoveLeagueMember,
  adventRenameLeague,
  isApiError,
  type AdventPrivateLeague,
  type AdventPrivateLeagueDetail,
  type AdventPrivateLeagueMember,
  type AdventPrivateLeagueScope,
} from "@/lib/adventLeagueApi";
import {
  BTN_GHOST,
  BTN_GOLD,
  CopyCodeButton,
  INPUT_CLASS,
  LeagueCode,
  LeagueConfirmDialog,
  NAME_MAX,
  NAME_MIN,
  Pill,
  formatJoinedAt,
  isValidName,
  leagueToast,
  memberWord,
  normalizeName,
} from "./shared";

const REFRESH_MS = 15_000;

/** Iste boje mjesta kao na glavnoj Adventskoj ljestvici. */
function rankBadgeClass(rank: number) {
  if (rank === 1) return "text-[hsl(var(--advent-gold))]";
  if (rank === 2) return "text-[hsl(0,0%,75%)]";
  if (rank === 3) return "text-[hsl(30,60%,55%)]";
  return "text-[hsl(var(--advent-frost)/0.5)]";
}

type Props = {
  leagueId: number;
  initial?: AdventPrivateLeague;
  onBack: () => void;
  onLeagueUpdate: (league: AdventPrivateLeague) => void;
  onGone: (leagueId: number) => void;
};

type Confirm = { kind: "leave" } | { kind: "remove"; member: AdventPrivateLeagueMember } | null;

function LeagueLeaderboard({
  data,
  scope,
  onScope,
  loading,
}: {
  data: AdventPrivateLeagueDetail;
  scope: AdventPrivateLeagueScope;
  onScope: (s: AdventPrivateLeagueScope) => void;
  loading: boolean;
}) {
  const lb = data.leaderboard;
  return (
    <section className="advent-glass overflow-hidden rounded-2xl" aria-labelledby="advent-private-lb-heading">
      <div className="border-b border-[hsl(var(--advent-frost)/0.1)] px-4 py-4 sm:px-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 id="advent-private-lb-heading" className="advent-heading advent-text-gold flex items-center gap-2 text-xl">
            <Trophy className="h-5 w-5" aria-hidden />
            {lb.scope === "day" ? "Dnevna ljestvica lige" : "Ljestvica lige"}
          </h3>
          <div className="advent-glass flex self-start rounded-lg p-0.5 text-xs font-bold sm:self-auto" role="group" aria-label="Razdoblje ljestvice">
            {(["season", "day"] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={scope === s}
                disabled={s === "day" && !lb.dayAvailable}
                onClick={() => onScope(s)}
                className={cn(
                  "rounded-md px-3 py-1.5 transition disabled:opacity-40",
                  scope === s
                    ? "bg-[hsl(var(--advent-gold))] text-[hsl(var(--advent-midnight))]"
                    : "text-[hsl(var(--advent-frost)/0.5)]",
                )}
              >
                {s === "season" ? "Sezona" : "Danas"}
              </button>
            ))}
          </div>
        </div>
        {lb.scope === "day" && lb.dayKey ? (
          <p className="mt-1 text-xs font-semibold text-[hsl(var(--advent-frost)/0.5)]">Dan: {lb.dayKey}</p>
        ) : null}
      </div>

      <div className={cn("p-4 transition-opacity sm:p-5", loading && "opacity-60")}>
        {lb.self ? (
          <div className="advent-glass-gold mb-4 rounded-xl px-3 py-3 sm:px-4">
            <p className="text-[10px] font-extrabold uppercase tracking-wide text-[hsl(var(--advent-gold))]">Tvoj rezultat u ligi</p>
            <p className="advent-text-ivory mt-1 text-lg font-extrabold tabular-nums">
              #{lb.self.rank}
              <span className="text-sm font-bold text-[hsl(var(--advent-frost)/0.5)]"> · {lb.self.totalScore} bodova</span>
            </p>
          </div>
        ) : null}

        {lb.entries.length === 0 ? (
          <p className="advent-glass-frost rounded-xl px-4 py-8 text-center text-sm font-medium text-[hsl(var(--advent-frost)/0.5)]">
            {lb.scope === "day"
              ? "Danas još nitko iz lige nije završio kviz."
              : "Još nitko iz lige nije završio kviz. Bodovi se pojavljuju nakon prvog odigranog dana."}
          </p>
        ) : (
          <ol className="space-y-2" aria-label="Ljestvica lige">
            {lb.entries.map((row) => (
              <li
                key={`${row.rank}-${row.username}`}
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
                    {row.rank <= 3 ? <Medal className="h-4 w-4" aria-label={`${row.rank}. mjesto`} /> : row.rank}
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
                  {lb.scope === "season" && row.daysPlayed != null ? (
                    <p className="text-[10px] font-semibold text-[hsl(var(--advent-frost)/0.5)]">{row.daysPlayed} dana</p>
                  ) : null}
                </div>
              </li>
            ))}
          </ol>
        )}
        <p className="mt-3 text-xs font-semibold advent-text-muted">
          Bodovi su isti kao na glavnoj Adventskoj ljestvici — ovdje vidiš samo članove ove lige.
        </p>
      </div>
    </section>
  );
}

export function PrivateLeagueDetail({ leagueId, initial, onBack, onLeagueUpdate, onGone }: Props) {
  const [data, setData] = useState<AdventPrivateLeagueDetail | null>(null);
  const [scope, setScope] = useState<AdventPrivateLeagueScope>("season");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const goneRef = useRef(false);

  const load = useCallback(async () => {
    const res = await adventFetchLeagueDetail(leagueId, scope);
    setLoading(false);
    if (isApiError(res) || !res.data) {
      if (isApiError(res) && res.code === "LEAGUE_NOT_FOUND" && !goneRef.current) {
        goneRef.current = true;
        leagueToast.error("Više nisi član ove lige", "Kreator te možda uklonio ili je liga obrisana.");
        onGone(leagueId);
        return;
      }
      setLoadError(isApiError(res) ? res.message : "Ne mogu učitati ligu.");
      return;
    }
    setLoadError(null);
    setData(res.data);
    onLeagueUpdate(res.data.league);
  }, [leagueId, scope, onGone, onLeagueUpdate]);

  useEffect(() => {
    setLoading(true);
    void load();
    const tick = () => {
      if (document.visibilityState === "visible") void load();
    };
    const timer = window.setInterval(tick, REFRESH_MS);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, [load]);

  const league = data?.league ?? initial;
  const isOwner = Boolean(data?.league.isOwner);
  const members = data?.members ?? [];
  const others = members.filter((m) => !m.isYou);

  const onRename = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidName(nameDraft) || busy) return;
    setBusy(true);
    const res = await adventRenameLeague(leagueId, normalizeName(nameDraft));
    setBusy(false);
    if (isApiError(res) || !res.data) {
      leagueToast.error("Naziv nije promijenjen", isApiError(res) ? res.message : undefined);
      return;
    }
    const name = res.data.league.name;
    setData((d) => (d ? { ...d, league: { ...d.league, name } } : d));
    if (data) onLeagueUpdate({ ...data.league, name });
    setRenaming(false);
    leagueToast.success("Naziv lige je promijenjen", `Liga se sada zove „${name}”.`);
  };

  const runConfirmed = async () => {
    const action = confirm;
    setConfirm(null);
    if (!action) return;
    setBusy(true);
    if (action.kind === "remove") {
      const res = await adventRemoveLeagueMember(leagueId, action.member.memberId);
      setBusy(false);
      if (isApiError(res) || !res.data) {
        leagueToast.error("Član nije uklonjen", isApiError(res) ? res.message : undefined);
        return;
      }
      leagueToast.success("Član je uklonjen", `${res.data.username} više nije u ligi.`);
      void load();
      return;
    }
    const res = await adventLeaveLeague(leagueId);
    setBusy(false);
    if (isApiError(res) || !res.data) {
      leagueToast.error("Napuštanje nije uspjelo", isApiError(res) ? res.message : undefined);
      return;
    }
    goneRef.current = true;
    if (res.data.deleted) leagueToast.info("Liga je obrisana", "Bio/la si posljednji član, pa kod više ne vrijedi.");
    else if (res.data.newOwner)
      leagueToast.success("Napustio/la si ligu", `Novi kreator lige je ${res.data.newOwner}.`);
    else leagueToast.success("Napustio/la si ligu", "Možeš se vratiti istim kodom.");
    onGone(leagueId);
  };

  const leaveDescription = !isOwner
    ? "Više nećeš vidjeti ovu ligu ni njezinu ljestvicu. Liga ostaje ostalim članovima, a vratiti se možeš istim kodom."
    : others.length > 0
      ? `Liga ostaje ostalim članovima, a ulogu kreatora preuzima ${others[0].username}.`
      : "Ti si jedini član — liga će biti obrisana i njezin kod više neće vrijediti.";

  return (
    <div className="space-y-5">
      <Button
        type="button"
        variant="ghost"
        onClick={onBack}
        className="advent-text-muted -ml-2 inline-flex min-h-10 items-center gap-2 rounded-xl px-2 text-sm font-bold hover:bg-[hsl(var(--advent-frost)/0.08)] hover:text-[hsl(var(--advent-ivory))]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden />
        Moje lige
      </Button>

      {loadError && !data ? (
        <div className="advent-glass-frost flex flex-col items-center gap-2 rounded-xl px-4 py-6 text-center">
          <AlertCircle className="h-8 w-8 text-[hsl(var(--advent-cranberry))]" aria-hidden />
          <p className="text-sm font-semibold text-[hsl(var(--advent-frost)/0.6)]">{loadError}</p>
          <Button type="button" variant="outline" className={BTN_GHOST} onClick={() => void load()}>
            Pokušaj ponovo
          </Button>
        </div>
      ) : null}

      {league ? (
        <div className="advent-glass-frost rounded-2xl border-[hsl(var(--advent-gold)/0.35)] px-4 py-4 sm:px-5 sm:py-5">
          {renaming ? (
            <form onSubmit={(e) => void onRename(e)} className="space-y-3">
              <label htmlFor="advent-league-rename" className="block text-sm font-bold advent-text-ivory">
                Novi naziv lige
              </label>
              <input
                id="advent-league-rename"
                type="text"
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                maxLength={NAME_MAX}
                autoFocus
                autoComplete="off"
                className={INPUT_CLASS}
              />
              <p className="text-xs font-semibold advent-text-muted">
                {normalizeName(nameDraft).length}/{NAME_MAX} znakova · najmanje {NAME_MIN}
              </p>
              <div className="flex flex-col gap-3 sm:flex-row">
                <Button type="submit" disabled={!isValidName(nameDraft) || busy} className={BTN_GOLD}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                  Spremi naziv
                </Button>
                <Button type="button" variant="outline" disabled={busy} onClick={() => setRenaming(false)} className={BTN_GHOST}>
                  Odustani
                </Button>
              </div>
            </form>
          ) : (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="advent-text-ivory break-words text-xl font-extrabold sm:text-2xl">{league.name}</h3>
                  {data ? <Pill tone={isOwner ? "gold" : "frost"}>{isOwner ? "Kreator" : "Član"}</Pill> : null}
                </div>
                <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold advent-text-muted">
                  <Users className="h-3.5 w-3.5" aria-hidden />
                  {league.memberCount ?? members.length} {memberWord(league.memberCount ?? members.length)}
                </p>
                <p className="mt-3 text-xs font-semibold uppercase tracking-wider advent-text-muted">Kod lige</p>
                <LeagueCode code={league.code} size="xl" />
              </div>
              <div className="flex flex-col gap-2 sm:items-end">
                <CopyCodeButton code={league.code} />
                {isOwner ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setNameDraft(league.name);
                      setRenaming(true);
                    }}
                    className={BTN_GHOST}
                  >
                    <Pencil className="h-4 w-4" aria-hidden />
                    Promijeni naziv
                  </Button>
                ) : null}
              </div>
            </div>
          )}
        </div>
      ) : null}

      {!data && loading ? (
        <p className="flex min-h-[120px] items-center justify-center gap-2 text-sm font-semibold advent-text-muted">
          <Loader2 className="h-5 w-5 animate-spin text-[hsl(var(--advent-gold))]" aria-hidden />
          Učitavam ligu…
        </p>
      ) : null}

      {data ? (
        <>
          <LeagueLeaderboard
            data={data}
            scope={scope}
            loading={loading}
            onScope={(s) => {
              if (s === scope) return;
              setLoading(true);
              setScope(s);
            }}
          />

          <section className="advent-glass-frost rounded-2xl px-4 py-4 sm:px-5" aria-labelledby="advent-private-members-heading">
            <div className="flex items-baseline justify-between gap-3">
              <h3 id="advent-private-members-heading" className="text-base font-extrabold advent-text-ivory">
                Članovi ({members.length})
              </h3>
              <p className="text-xs font-semibold advent-text-muted">Osvježava se automatski</p>
            </div>
            <ul className="mt-3 space-y-2">
              {members.map((m) => (
                <li
                  key={m.memberId}
                  className={cn(
                    "flex flex-wrap items-center gap-3 rounded-xl border px-3 py-2.5",
                    m.isYou
                      ? "border-[hsl(var(--advent-gold)/0.45)] bg-[hsl(var(--advent-gold)/0.08)]"
                      : "border-[hsl(var(--advent-frost)/0.12)]",
                  )}
                >
                  <span
                    aria-hidden
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[hsl(var(--advent-gold)/0.18)] text-sm font-extrabold text-[hsl(var(--advent-gold))]"
                  >
                    {m.username.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="advent-text-ivory flex flex-wrap items-center gap-1.5 break-words text-sm font-bold">
                      {m.username}
                      {m.isOwner ? (
                        <Pill tone="gold">
                          <Crown className="h-3 w-3" aria-hidden /> Kreator
                        </Pill>
                      ) : null}
                      {m.isYou ? <Pill tone="gold">Ti</Pill> : null}
                    </span>
                    <span className="text-xs font-semibold advent-text-muted">U ligi od {formatJoinedAt(m.joinedAt)}</span>
                  </span>
                  {isOwner && !m.isYou ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => setConfirm({ kind: "remove", member: m })}
                      aria-label={`Ukloni ${m.username} iz lige`}
                      className="advent-btn-ghost min-h-10 w-full rounded-xl px-3 text-xs font-extrabold hover:border-[hsl(var(--advent-cranberry)/0.6)] hover:text-[hsl(var(--advent-cranberry))] sm:w-auto"
                    >
                      <UserMinus className="h-4 w-4" aria-hidden />
                      Ukloni
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>

          <div className="flex flex-col gap-2 border-t border-[hsl(var(--advent-frost)/0.12)] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs font-semibold advent-text-muted">
              {isOwner ? "Ako odeš, liga ostaje ostalim članovima." : "Liga ostaje ostalim članovima i kad je napustiš."}
            </p>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setConfirm({ kind: "leave" })}
              className={cn(BTN_GHOST, "hover:border-[hsl(var(--advent-cranberry)/0.6)] hover:text-[hsl(var(--advent-cranberry))]")}
            >
              <LogOut className="h-4 w-4" aria-hidden />
              Napusti ligu
            </Button>
          </div>
        </>
      ) : null}

      <LeagueConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => {
          if (!open) setConfirm(null);
        }}
        title={confirm?.kind === "remove" ? `Ukloniti ${confirm.member.username}?` : "Napustiti ligu?"}
        description={
          confirm?.kind === "remove"
            ? "Član više neće vidjeti ligu ni njezinu ljestvicu. Bodovi u Adventskoj ligi mu ostaju netaknuti."
            : leaveDescription
        }
        confirmLabel={confirm?.kind === "remove" ? "Ukloni člana" : "Napusti ligu"}
        onConfirm={() => void runConfirmed()}
      />
    </div>
  );
}
