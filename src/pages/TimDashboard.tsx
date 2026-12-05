import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import Layout from "@/components/Layout";
import SchoolAdminPanel from "@/components/school/SchoolAdminPanel";
import ForumReportsPanel from "@/components/admin/ForumReportsPanel";
import { fetchAdminStats, type AdminStats } from "@/lib/auth";
import { apiGet } from "@/lib/api";
import {
  adminAcceptReport,
  adminFetchReports,
  adminRejectReport,
  isAdminApiError,
  type AdventAnswerReport,
} from "@/lib/adventLeagueAdminApi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  Users,
  UserCheck,
  Clock,
  MessageSquareText,
  MessagesSquare,
  Mail,
  Heart,
  TrendingUp,
  Loader2,
  AlertCircle,
  ArrowLeft,
} from "lucide-react";

const statCards: {
  key: keyof AdminStats;
  label: string;
  hint: string;
  icon: ReactNode;
}[] = [
  {
    key: "users_total",
    label: "Registrirani korisnici",
    hint: "Ukupno redova u tablici korisnika",
    icon: <Users className="h-5 w-5" />,
  },
  {
    key: "users_verified",
    label: "Potvrđeni email",
    hint: "Korisnici koji su dovršili potvrdu računa",
    icon: <UserCheck className="h-5 w-5" />,
  },
  {
    key: "pending_registrations",
    label: "Čeka potvrdu",
    hint: "Registracije još bez unosa koda",
    icon: <Clock className="h-5 w-5" />,
  },
  {
    key: "registrations_last_7_days",
    label: "Novi (7 dana)",
    hint: "Registracije u zadnjih tjedan dana",
    icon: <TrendingUp className="h-5 w-5" />,
  },
  {
    key: "site_feedback",
    label: "Povratne informacije",
    hint: "Broj poslanih povratnih poruka (u bazi)",
    icon: <Mail className="h-5 w-5" />,
  },
  {
    key: "forum_conversations",
    label: "Forum — teme",
    hint: "Aktivni razgovori",
    icon: <MessagesSquare className="h-5 w-5" />,
  },
  {
    key: "forum_messages",
    label: "Forum — poruke",
    hint: "Ukupno poruka",
    icon: <MessageSquareText className="h-5 w-5" />,
  },
  {
    key: "forum_likes",
    label: "Forum — lajkovi",
    hint: "Ukupno lajkova na porukama",
    icon: <Heart className="h-5 w-5" />,
  },
];

type DirectoryUser = {
  id: number;
  username: string;
  email: string;
  emailVerified: boolean;
  userType: string | null;
  createdAt: string | null;
  lastLoginAt: string | null;
  leagueScore: number;
  leagueDays: number;
};

function formatWhen(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("hr-HR", { dateStyle: "medium", timeStyle: "short" });
}

const TimDashboard = () => {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<DirectoryUser[]>([]);
  const [reports, setReports] = useState<AdventAnswerReport[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = () => {
    setLoading(true);
    setError("");
    return Promise.all([
      fetchAdminStats(),
      apiGet<{ users: DirectoryUser[] }>("/api/admin/directory"),
      adminFetchReports(),
    ]).then(([statsRes, directoryRes, reportsRes]) => {
      if (!statsRes.success) {
        setError(statsRes.message || "Nema pristupa ili greška servera.");
        setLoading(false);
        return;
      }
      const body = statsRes as { success: true; data: AdminStats };
      setStats(body.data);
      if (directoryRes.success && directoryRes.data?.users) setUsers(directoryRes.data.users);
      if (!isAdminApiError(reportsRes) && reportsRes.data) setReports(reportsRes.data);
      setLoading(false);
    });
  };

  useEffect(() => {
    let alive = true;
    load().finally(() => {
      if (!alive) return;
    });
    return () => {
      alive = false;
    };
  }, []);

  const visibleUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter((user) => `${user.username} ${user.email}`.toLowerCase().includes(q));
  }, [query, users]);

  const decideReport = async (report: AdventAnswerReport, accept: boolean) => {
    const res = accept ? await adminAcceptReport(report.id) : await adminRejectReport(report.id);
    if (isAdminApiError(res)) {
      toast.error(res.message);
      return;
    }
    toast.success(accept ? "Bodovi su priznati." : "Prijava je odbijena.");
    const next = await adminFetchReports();
    if (!isAdminApiError(next) && next.data) setReports(next.data);
  };

  return (
    <Layout>
      <section className="container py-10 md:py-14 max-w-5xl">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <Button variant="ghost" size="sm" className="mb-2 -ml-2 gap-1 text-muted-foreground" asChild>
              <Link to="/">
                <ArrowLeft className="h-4 w-4" />
                Natrag
              </Link>
            </Button>
            <h1 className="text-2xl md:text-3xl font-bold tracking-tight">Tim — statistika</h1>
            <p className="mt-1 text-muted-foreground text-sm">
              Sažetak, baza korisnika i prijave odgovora lige. Vidi ih samo admin račun.
            </p>
          </div>
        </div>

        {loading && (
          <div className="flex items-center gap-2 text-muted-foreground py-12">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
            Učitavam…
          </div>
        )}

        {error && !loading && (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6 flex gap-3">
            <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" aria-hidden />
            <div>
              <p className="font-medium text-destructive">{error}</p>
              <p className="text-sm text-muted-foreground mt-2">
                Prijavi se admin računom. Nakon nove prijave osvježi stranicu.
              </p>
              <Button variant="outline" size="sm" className="mt-4" asChild>
                <Link to="/prijava">Prijava</Link>
              </Button>
            </div>
          </div>
        )}

        {stats && !loading && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {statCards.map((item) => (
              <div
                key={item.key}
                className="rounded-2xl border bg-card p-5 shadow-sm hover:border-primary/20 transition-colors"
              >
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="text-muted-foreground">{item.icon}</span>
                  <span className="text-2xl font-bold tabular-nums">{stats[item.key]}</span>
                </div>
                <p className="font-semibold text-sm leading-snug">{item.label}</p>
                <p className="text-xs text-muted-foreground mt-1 leading-snug">{item.hint}</p>
              </div>
            ))}
          </div>
        )}

        {stats && !loading && (
          <div className="mt-8 flex flex-wrap gap-2">
            <Button className="rounded-xl" asChild>
              <Link to="/adventska-liga/admin">Admin lige i prijave odgovora</Link>
            </Button>
          </div>
        )}

        {stats && !loading && (
          <div className="mt-8 rounded-2xl border bg-card p-5 shadow-sm">
            <h2 className="text-lg font-bold">Prijave odgovora</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Kad natjecatelj nakon kviza stisne PRIJAVI ODGOVOR, prijava se pojavi ovdje. Prihvati je ako odgovor treba
              priznati kao točan.
            </p>
            <div className="mt-4 space-y-3">
              {reports.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nema prijava.</p>
              ) : (
                reports.map((report) => (
                  <div key={report.id} className="rounded-xl border p-3 text-sm">
                    <p className="font-bold">
                      {report.username} · {report.dayKey} · pitanje {report.questionIndex + 1}
                      {report.status !== "open"
                        ? ` · ${report.status === "accepted" ? "prihvaćeno" : "odbijeno"}`
                        : ""}
                    </p>
                    <p className="mt-1">{report.questionText}</p>
                    <p className="mt-1 text-muted-foreground">
                      Odgovor: {report.selectedAnswer || "—"} · Točno: {report.correctAnswerLabel || "—"} ·{" "}
                      {formatWhen(report.createdAt)} · priznaje {report.awardScore} b
                    </p>
                    {report.status === "open" ? (
                      <div className="mt-3 flex gap-2">
                        <Button size="sm" className="rounded-lg" onClick={() => void decideReport(report, true)}>
                          Prihvati bodove
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="rounded-lg"
                          onClick={() => void decideReport(report, false)}
                        >
                          Odbij
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {stats && !loading && (
          <div className="mt-8 rounded-2xl border bg-card p-5 shadow-sm">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 className="text-lg font-bold">Baza korisnika</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {visibleUsers.length} od {users.length} računa. Lozinke se ne prikazuju.
                </p>
              </div>
              <Input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Traži ime ili email"
                className="max-w-xs rounded-xl"
              />
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr className="border-b">
                    <th className="py-2 pr-3 font-medium">Korisnik</th>
                    <th className="py-2 pr-3 font-medium">Email</th>
                    <th className="py-2 pr-3 font-medium">Račun</th>
                    <th className="py-2 pr-3 font-medium">Registracija</th>
                    <th className="py-2 pr-3 font-medium">Liga</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleUsers.map((user) => (
                    <tr key={user.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-medium">{user.username}</td>
                      <td className="py-2 pr-3">{user.email}</td>
                      <td className="py-2 pr-3">{user.emailVerified ? "potvrđen" : "nepotvrđen"}</td>
                      <td className="py-2 pr-3">{formatWhen(user.createdAt)}</td>
                      <td className="py-2 pr-3">
                        {user.leagueDays} dana · {user.leagueScore} b
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {!loading && !error && <ForumReportsPanel />}
        {!loading && !error && <SchoolAdminPanel />}
      </section>
    </Layout>
  );
};

export default TimDashboard;
