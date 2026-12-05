import { useEffect, useState } from "react";
import { getZagrebDayKey } from "@/lib/adventLeagueLanding";
import { getNextMidnightZagrebMs, getQuizDayUnlockMs, isQuizDayUnlockedNow } from "@/lib/adventLeagueTime";

function readClock() {
  const todayKey = getZagrebDayKey();
  return { todayKey, quizOpen: isQuizDayUnlockedNow(todayKey) };
}

/** Prati Zagreb: 5. 12. u 10:00 i svaku sljedeću ponoć, i kad se kartica vrati u fokus. */
export function useAdventQuizClock() {
  const [clock, setClock] = useState(readClock);

  useEffect(() => {
    const sync = () => {
      setClock((prev) => {
        const next = readClock();
        if (prev.todayKey === next.todayKey && prev.quizOpen === next.quizOpen) return prev;
        return next;
      });
    };
    const arm = () => {
      sync();
      const now = Date.now();
      const today = getZagrebDayKey();
      const upcoming = [getNextMidnightZagrebMs(), getQuizDayUnlockMs(today)].filter((t) => t > now + 250);
      const untilNext = upcoming.length ? Math.min(...upcoming.map((t) => t - now)) : 15_000;
      return window.setTimeout(arm, Math.max(1000, Math.min(15_000, untilNext)));
    };
    let timer = arm();
    const onWake = () => {
      if (document.visibilityState === "hidden") return;
      window.clearTimeout(timer);
      timer = arm();
    };
    document.addEventListener("visibilitychange", onWake);
    window.addEventListener("focus", onWake);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onWake);
      window.removeEventListener("focus", onWake);
    };
  }, []);

  return clock;
}
