import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { UserRound } from "lucide-react";
import { authMe, userFromAuthMe, type AuthUser } from "@/lib/auth";
import { ADVENT_DISPLAY_NAME_MAX, saveDisplayName } from "@/lib/adventDisplayName";

type AdventAccountCardProps = {
  /** Kad roditelj već zna korisnika. `null` znači da nitko nije prijavljen. */
  user?: AuthUser | null;
  onUser?: (user: AuthUser) => void;
  tone?: "advent" | "light";
  className?: string;
};

export function AdventAccountCard({ user: userProp, onUser, tone = "advent", className }: AdventAccountCardProps) {
  const [own, setOwn] = useState<AuthUser | null>(null);
  const [ready, setReady] = useState(userProp !== undefined);
  const user = userProp === undefined ? own : userProp;
  const [name, setName] = useState(user?.username ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (userProp !== undefined) {
      setReady(true);
      return;
    }
    let alive = true;
    authMe().then((res) => {
      if (!alive) return;
      setOwn(userFromAuthMe(res));
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, [userProp]);

  useEffect(() => {
    setName(user?.username ?? "");
  }, [user?.id, user?.username]);

  if (!ready || !user) return null;

  async function onSave(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSaved(false);
    const res = await saveDisplayName(name);
    setSaving(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setSaved(true);
    if (userProp === undefined) setOwn(res.user);
    onUser?.(res.user);
  }

  const field = (
    <form className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={onSave}>
      <label
        className={
          tone === "advent"
            ? "flex min-w-0 flex-1 flex-col gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[hsl(var(--advent-gold))]"
            : "flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-semibold text-foreground"
        }
      >
        Ime na ljestvici
        <input
          value={name}
          maxLength={ADVENT_DISPLAY_NAME_MAX}
          autoComplete="nickname"
          onChange={(e) => {
            setName(e.target.value);
            setSaved(false);
          }}
          className={
            tone === "advent"
              ? "h-12 rounded-xl border border-[hsl(var(--advent-gold)/0.35)] bg-[hsl(var(--advent-midnight)/0.45)] px-3 text-base font-bold normal-case tracking-normal text-[hsl(var(--advent-ivory))] outline-none focus-visible:ring-2 focus-visible:ring-[hsl(var(--advent-gold)/0.5)]"
              : "h-11 rounded-xl border border-input bg-background px-3 text-base font-semibold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          }
        />
      </label>
      <button
        type="submit"
        disabled={saving}
        className={
          tone === "advent"
            ? "advent-btn-gold h-12 rounded-xl px-5 text-sm font-extrabold disabled:opacity-60"
            : "h-11 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground disabled:opacity-60"
        }
      >
        {saving ? "Spremam…" : "Spremi ime"}
      </button>
    </form>
  );

  if (tone === "light") {
    return (
      <section id="advent-racun" className={`scroll-mt-24 rounded-2xl border border-border/60 bg-card p-5 shadow-sm ${className || ""}`}>
        <h2 className="text-lg font-bold text-foreground">Ime na ljestvici</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Ovo ime vide drugi igrači na ljestvici Adventske lige. Najviše {ADVENT_DISPLAY_NAME_MAX} znakova.
        </p>
        {field}
        {error ? <p className="mt-2 text-sm font-semibold text-destructive">{error}</p> : null}
        {saved ? <p className="mt-2 text-sm font-semibold text-primary">Ime na ljestvici je spremljeno.</p> : null}
      </section>
    );
  }

  return (
    <section
      id="advent-racun"
      className={`scroll-mt-24 advent-glass-gold rounded-2xl p-5 sm:p-7 ${className || ""}`}
      aria-labelledby="advent-account-heading"
    >
      <h2 id="advent-account-heading" className="advent-heading advent-text-gold flex items-center gap-2 text-2xl">
        <UserRound className="h-5 w-5" aria-hidden />
        Moj račun
      </h2>
      <p className="mt-2 text-sm font-medium leading-relaxed advent-text-muted">
        Prijavljen/a kao {user.email}. Ime ispod je ono koje se vidi na ljestvici.
      </p>
      {field}
      {error ? <p className="mt-2 text-sm font-semibold text-[hsl(0,70%,72%)]">{error}</p> : null}
      {saved ? (
        <p className="mt-2 text-sm font-bold text-[hsl(var(--advent-gold))]">Ime na ljestvici je spremljeno.</p>
      ) : null}
      <Link
        to="/profil"
        className="mt-4 inline-flex min-h-11 items-center text-sm font-extrabold text-[hsl(var(--advent-gold))] underline-offset-4 hover:underline"
      >
        Otvori cijeli profil
      </Link>
    </section>
  );
}
