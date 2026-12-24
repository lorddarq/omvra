import { useEffect, useState } from 'react';
import { formatElapsed } from '../../utils/sessionView.ts';

/** Counts up by itself, so a running clock never redraws the session around it. */
export function Elapsed({ since, precise = true }: { since: string; precise?: boolean }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [since]);
  return <>{formatElapsed(now - Date.parse(since), precise)}</>;
}
