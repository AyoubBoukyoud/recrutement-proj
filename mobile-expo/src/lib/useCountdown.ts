import { useEffect, useState } from 'react';

/**
 * Ticks a countdown down to zero — the resend button stays dead until it lands.
 *
 * The effect depends on whether the countdown is running rather than on its
 * value, so the interval is created once per run instead of being torn down
 * and rebuilt on every tick.
 */
export function useCountdown(initial: number) {
  const [seconds, setSeconds] = useState(initial);
  const running = seconds > 0;

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [running]);

  return [seconds, setSeconds] as const;
}
