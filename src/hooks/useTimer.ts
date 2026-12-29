import { useEffect, useRef, useState } from 'react';
import { getServerNow } from '../lib/firebase';

export interface UseTimerResult {
  secondsLeft: number;
  msLeft: number;
  isUrgent: boolean;
}

export function useTimer(
  deadline: number | null,
  active: boolean,
  onTimeout?: () => void
): UseTimerResult {
  const onTimeoutRef = useRef(onTimeout);
  const firedDeadlineRef = useRef<number | null>(null);

  useEffect(() => {
    onTimeoutRef.current = onTimeout;
  }, [onTimeout]);

  const computeMsLeft = (targetDeadline: number | null): number => {
    if (targetDeadline === null) return 0;
    return Math.max(0, targetDeadline - getServerNow());
  };

  const [msLeft, setMsLeft] = useState<number>(() =>
    active ? computeMsLeft(deadline) : 0
  );

  useEffect(() => {
    if (!active || deadline === null) {
      setMsLeft(deadline !== null ? computeMsLeft(deadline) : 0);
      return;
    }

    const tick = () => {
      const remaining = computeMsLeft(deadline);
      setMsLeft(remaining);

      if (remaining <= 0 && firedDeadlineRef.current !== deadline) {
        firedDeadlineRef.current = deadline;
        onTimeoutRef.current?.();
      }
    };

    tick();
    const intervalId = window.setInterval(tick, 100);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [deadline, active]);

  const secondsLeft = Math.ceil(msLeft / 1000);
  const isUrgent = active && secondsLeft <= 5 && secondsLeft > 0;

  return {
    secondsLeft,
    msLeft,
    isUrgent,
  };
}
