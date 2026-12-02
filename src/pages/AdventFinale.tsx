import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Download } from "lucide-react";
import Layout from "@/components/Layout";
import { AdventPageSeo } from "@/components/advent/AdventPageSeo";
import { AdventThemeWrapper } from "@/components/advent/AdventThemeWrapper";
import { AdventSnowfall } from "@/components/advent/AdventSnowfall";
import { AdventBadges } from "@/components/advent/AdventBadges";
import { AdventLeaderboard } from "@/components/advent-landing/AdventLeaderboard";
import { Button } from "@/components/ui/button";
import { API_BASE_URL } from "@/config/apiBase";
import { getStoredAuthToken } from "@/lib/api";
import { adventFetchProfile, type AdventProfileBadge } from "@/lib/adventLeagueApi";
import { authMe, userFromAuthMe } from "@/lib/auth";
import { getZagrebDayKey } from "@/lib/adventLeagueLanding";
import season from "@/data/advent-league/season.json";

const AdventFinale = () => {
  const todayKey = useMemo(() => getZagrebDayKey(), []);
  const published = todayKey >= season.finalResultsDate;
  const [loggedIn, setLoggedIn] = useState(false);
  const [badges, setBadges] = useState<AdventProfileBadge[]>([]);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");

  useEffect(() => {
    void authMe().then((res) => {
      const user = userFromAuthMe(res);
      setLoggedIn(Boolean(user));
      if (!user) return;
      void adventFetchProfile().then((profile) => {
        if (profile.success && profile.data?.badges) setBadges(profile.data.badges);
      });
    });
  }, []);

  const downloadResults = async () => {
    setDownloading(true);
    setDownloadError("");
    try {
      const token = getStoredAuthToken();
      const res = await fetch(`${API_BASE_URL}/api/advent/my-results.pdf`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        credentials: "include",
      });
      if (!res.ok) throw new Error("Preuzimanje nije uspjelo.");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "mojput-advent-rezultati.pdf";
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : "Preuzimanje nije uspjelo.");
    } finally {
      setDownloading(false);
    }
  };

  const finisher = badges.find((badge) => badge.id === "finisher");

  return (
    <Layout>
      <AdventPageSeo page="finale" />
      <AdventThemeWrapper>
        <div className="relative min-h-screen advent-surface-primary">
          <AdventSnowfall light />
          <div className="relative z-10 mx-auto w-full max-w-lg px-4 pb-16 pt-8 sm:max-w-xl sm:px-5 sm:pt-10">
            <Link
              to="/adventska-liga"
              className="mb-4 inline-flex items-center gap-1 text-sm font-bold advent-text-muted hover:text-[hsl(var(--advent-ivory))]"
            >
              ← Adventska liga
            </Link>
            <h1 className="advent-heading text-3xl text-[hsl(var(--advent-gold))]">Konačna ljestvica</h1>
            {published ? (
              <p className="mt-2 text-sm font-medium text-[hsl(var(--advent-frost)/0.65)]">
                Sezona je zatvorena. Ovo je poredak nakon 24. prosinca.
              </p>
            ) : (
              <p className="mt-2 text-sm font-medium text-[hsl(var(--advent-frost)/0.65)]">
                Konačni poredak objavljujemo 26. prosinca. Do tada vrijedi tekuća ljestvica.
              </p>
            )}

            {loggedIn && published ? (
              <section className="advent-glass mt-5 rounded-2xl p-4">
                {finisher ? (
                  <AdventBadges badges={[finisher]} />
                ) : (
                  <p className="text-sm font-semibold text-[hsl(var(--advent-ivory))]">
                    Bedž „Cijela liga” dobivaš kad su odigrana svih 20 dana.
                  </p>
                )}
                <Button
                  type="button"
                  className="advent-btn-gold mt-4 font-extrabold"
                  disabled={downloading}
                  onClick={() => void downloadResults()}
                >
                  <Download className="mr-2 h-4 w-4" />
                  {downloading ? "Spremam…" : "Preuzmi svoje rezultate"}
                </Button>
                {downloadError ? <p className="mt-2 text-sm font-semibold text-[hsl(0,70%,72%)]">{downloadError}</p> : null}
              </section>
            ) : null}

            {published ? (
              <div className="mt-6">
                <AdventLeaderboard variant="full" clockDayKey={todayKey} defaultScope="season" />
              </div>
            ) : (
              <Link
                to="/adventska-liga/ljestvica"
                className="advent-btn-gold mt-6 inline-flex min-h-12 items-center rounded-xl px-5 text-sm font-extrabold"
              >
                Tekuća ljestvica
              </Link>
            )}
          </div>
        </div>
      </AdventThemeWrapper>
    </Layout>
  );
};

export default AdventFinale;
