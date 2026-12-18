import { useEffect, useState } from 'react';
import { formatTbilisiTime } from '../utils/time';

/** Live Tbilisi local clock updated once per second. */
export function useTbilisiClock(includeSeconds = true): string {
  const [time, setTime] = useState(() => formatTbilisiTime(new Date(), includeSeconds));

  useEffect(() => {
    setTime(formatTbilisiTime(new Date(), includeSeconds));
    const id = window.setInterval(() => {
      setTime(formatTbilisiTime(new Date(), includeSeconds));
    }, 1000);
    return () => window.clearInterval(id);
  }, [includeSeconds]);

  return time;
}
