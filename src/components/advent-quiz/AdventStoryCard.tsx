import { useEffect, useState } from "react";
import { Download, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { authMe, userFromAuthMe } from "@/lib/auth";

type AdventStoryCardProps = {
  dayNumber: number;
  totalScore: number;
};

function drawStory(canvas: HTMLCanvasElement, username: string, dayNumber: number, totalScore: number) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  canvas.width = 1080;
  canvas.height = 1920;
  const sky = ctx.createLinearGradient(0, 0, 0, 1920);
  sky.addColorStop(0, "#1b2744");
  sky.addColorStop(0.55, "#3a1730");
  sky.addColorStop(1, "#10241c");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1080, 1920);

  ctx.strokeStyle = "#e2b657";
  ctx.lineWidth = 18;
  ctx.strokeRect(48, 48, 984, 1824);

  ctx.fillStyle = "#e2b657";
  ctx.font = "700 42px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("MOJPUT", 540, 280);
  ctx.font = "800 78px sans-serif";
  ctx.fillStyle = "#f7f1e3";
  ctx.fillText("Adventska liga", 540, 390);
  ctx.font = "700 48px sans-serif";
  ctx.fillStyle = "#e2b657";
  ctx.fillText(`Dan ${dayNumber}`, 540, 520);

  ctx.font = "800 220px sans-serif";
  ctx.fillStyle = "#f7f1e3";
  ctx.fillText(String(totalScore), 540, 980);
  ctx.font = "700 54px sans-serif";
  ctx.fillStyle = "#e2b657";
  ctx.fillText("bodova", 540, 1080);

  ctx.font = "700 46px sans-serif";
  ctx.fillStyle = "#f7f1e3";
  const name = username.trim().slice(0, 28) || "Igrač";
  ctx.fillText(name, 540, 1280);
  ctx.font = "600 36px sans-serif";
  ctx.fillStyle = "rgba(247,241,227,0.72)";
  ctx.fillText("5.–24. prosinca 2026.", 540, 1560);
}

export function AdventStoryCard({ dayNumber, totalScore }: AdventStoryCardProps) {
  const [username, setUsername] = useState("Igrač");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void authMe().then((res) => {
      const user = userFromAuthMe(res);
      if (user?.username) setUsername(user.username);
    });
  }, []);

  const makeBlob = async () => {
    const canvas = document.createElement("canvas");
    drawStory(canvas, username, dayNumber, totalScore);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("Slika nije spremna.");
    return blob;
  };

  const download = async () => {
    setBusy(true);
    try {
      const blob = await makeBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `advent-dan-${dayNumber}.png`;
      link.click();
      URL.revokeObjectURL(url);
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    setBusy(true);
    try {
      const blob = await makeBlob();
      const file = new File([blob], `advent-dan-${dayNumber}.png`, { type: "image/png" });
      const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
      if (nav.share && nav.canShare?.({ files: [file] })) {
        await nav.share({ files: [file], title: `Dan ${dayNumber}, ${totalScore} bodova` });
        return;
      }
      await download();
    } catch {
      /* korisnik je odustao od dijeljenja */
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="advent-glass mt-4 rounded-2xl p-4">
      <h2 className="text-sm font-extrabold uppercase tracking-wide text-[hsl(var(--advent-gold))]">Kartica za story</h2>
      <p className="mt-1 text-sm font-medium text-[hsl(var(--advent-frost)/0.65)]">
        Dan {dayNumber}, {totalScore} bodova — slika za Instagram ili TikTok.
      </p>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Button type="button" className="advent-btn-gold font-extrabold" disabled={busy} onClick={() => void share()}>
          <Share2 className="mr-2 h-4 w-4" />
          Podijeli sliku
        </Button>
        <Button type="button" variant="outline" className="advent-btn-ghost font-extrabold" disabled={busy} onClick={() => void download()}>
          <Download className="mr-2 h-4 w-4" />
          Preuzmi PNG
        </Button>
      </div>
    </section>
  );
}
