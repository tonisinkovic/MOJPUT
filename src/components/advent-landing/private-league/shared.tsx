import { useEffect, useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";

export const NAME_MIN = 3;
export const NAME_MAX = 40;
export const CODE_LENGTH = 6;

export const BTN_GOLD =
  "advent-btn-gold rounded-xl min-h-12 w-full sm:w-auto px-6 text-sm font-extrabold inline-flex items-center gap-2 justify-center";
export const BTN_GHOST =
  "advent-btn-ghost rounded-xl min-h-12 w-full sm:w-auto px-6 text-sm font-extrabold inline-flex items-center gap-2 justify-center";
export const INPUT_CLASS =
  "advent-glass-frost min-h-12 w-full rounded-xl px-4 py-2.5 text-base font-semibold text-[hsl(var(--advent-ivory))] placeholder:text-[hsl(var(--advent-frost)/0.45)] focus:border-[hsl(var(--advent-gold)/0.6)] focus:outline-none focus:ring-2 focus:ring-[hsl(var(--advent-gold)/0.35)] sm:text-sm";

export function normalizeName(raw: string) {
  return raw.replace(/\s+/g, " ").trim();
}

export function isValidName(raw: string) {
  const n = normalizeName(raw).length;
  return n >= NAME_MIN && n <= NAME_MAX;
}

export function memberWord(n: number) {
  const last = n % 10;
  const lastTwo = n % 100;
  if (last === 1 && lastTwo !== 11) return "član";
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return "člana";
  return "članova";
}

export function formatJoinedAt(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}.`;
}

const toastStyle = (accent: string) => ({
  background: "hsl(var(--advent-midnight))",
  color: "hsl(var(--advent-ivory))",
  border: `1px solid ${accent}`,
  borderRadius: "14px",
  boxShadow: "0 10px 30px hsl(0 0% 0% / 0.35)",
});

/** Obavijesti u stilu Adventske lige (postojeći sonner Toaster iz App.tsx). */
export const leagueToast = {
  success(title: string, description?: string) {
    toast.success(title, { description, style: toastStyle("hsl(var(--advent-gold) / 0.55)") });
  },
  info(title: string, description?: string) {
    toast(title, { description, style: toastStyle("hsl(var(--advent-frost) / 0.35)") });
  },
  error(title: string, description?: string) {
    toast.error(title, { description, style: toastStyle("hsl(var(--advent-cranberry) / 0.7)") });
  },
};

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  }
}

export function CopyCodeButton({ code, className }: { code: string; className?: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(t);
  }, [copied]);

  return (
    <Button
      type="button"
      onClick={() =>
        void copyText(code).then((ok) => {
          setCopied(ok);
          if (!ok) leagueToast.error("Kopiranje nije uspjelo", "Označi kod i kopiraj ga ručno.");
        })
      }
      aria-label={copied ? "Kod je kopiran" : `Kopiraj kod ${code}`}
      className={cn(BTN_GOLD, "shrink-0", className)}
    >
      {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
      {copied ? "Kopirano" : "Kopiraj kod"}
    </Button>
  );
}

export function LeagueCode({ code, size = "lg" }: { code: string; size?: "lg" | "xl" }) {
  return (
    <p
      className={cn(
        "font-mono font-extrabold tracking-[0.25em] text-[hsl(var(--advent-gold))]",
        size === "xl" ? "text-3xl sm:text-4xl" : "text-2xl",
      )}
      aria-label={`Kod lige ${code.split("").join(" ")}`}
    >
      {code}
    </p>
  );
}

export function Pill({ children, tone = "frost" }: { children: ReactNode; tone?: "frost" | "gold" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide",
        tone === "gold"
          ? "bg-[hsl(var(--advent-gold)/0.2)] text-[hsl(var(--advent-gold))]"
          : "bg-[hsl(var(--advent-frost)/0.12)] advent-text-muted",
      )}
    >
      {children}
    </span>
  );
}

/** Potvrda radnje (postojeći AlertDialog) u bojama Adventske lige. */
export function LeagueConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="w-[calc(100%-2rem)] max-w-md rounded-2xl border border-[hsl(var(--advent-gold)/0.25)] bg-[hsl(var(--advent-midnight))] text-[hsl(var(--advent-ivory))] sm:rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="advent-heading advent-text-gold text-xl">{title}</AlertDialogTitle>
          <AlertDialogDescription className="text-sm font-medium leading-relaxed advent-text-muted">
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2 sm:gap-0">
          <AlertDialogCancel className={cn(BTN_GHOST, "mt-0 border-[hsl(var(--advent-frost)/0.2)] bg-transparent hover:text-[hsl(var(--advent-ivory))]")}>
            Odustani
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
            className="rounded-xl min-h-12 w-full sm:w-auto px-6 text-sm font-extrabold bg-[hsl(var(--advent-cranberry))] text-white hover:bg-[hsl(var(--advent-cranberry)/0.85)]"
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
