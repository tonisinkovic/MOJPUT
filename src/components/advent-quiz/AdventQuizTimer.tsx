import { useEffect, useRef } from "react";
import { AdventCircularTimer } from "@/components/advent/AdventCircularTimer";
import { useAdventQuestionTimer } from "@/hooks/useAdventQuestionTimer";

type AdventQuizTimerProps = {
  seconds: number;
  remainingSeconds: number;
  maxSeconds: number;
  bonusHint: string;
  className?: string;
};

type AdventQuizLiveTimerProps = {
  active: boolean;
  startedAtMs: number | null;
  timeLimitSec: number;
  mode: "timed" | "distance";
  onExpire: () => void;
  className?: string;
};

/** Odbrojavanje živi u ovoj komponenti, da tick ne crta cijeli kviz i navigaciju. */
export function AdventQuizLiveTimer({
  active,
  startedAtMs,
  timeLimitSec,
  mode,
  onExpire,
  className,
}: AdventQuizLiveTimerProps) {
  const { seconds, remainingSeconds, expired, bonusHint } = useAdventQuestionTimer(
    active,
    startedAtMs,
    timeLimitSec,
    mode,
  );
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;
  const firedFor = useRef<number | null>(null);

  useEffect(() => {
    if (!expired || startedAtMs == null) return;
    if (firedFor.current === startedAtMs) return;
    firedFor.current = startedAtMs;
    onExpireRef.current();
  }, [expired, startedAtMs]);

  if (!active) return null;

  return (
    <AdventQuizTimer
      seconds={seconds}
      remainingSeconds={remainingSeconds}
      maxSeconds={timeLimitSec}
      bonusHint={bonusHint}
      className={className}
    />
  );
}

export function AdventQuizTimer({ seconds, remainingSeconds, maxSeconds, bonusHint, className }: AdventQuizTimerProps) {
  return (
    <AdventCircularTimer
      seconds={seconds}
      maxSeconds={maxSeconds}
      displaySeconds={remainingSeconds}
      bonusHint={bonusHint}
      className={className}
    />
  );
}
