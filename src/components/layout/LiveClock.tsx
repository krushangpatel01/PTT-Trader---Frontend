import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { formatClockTime } from '@/lib/timezone';

export function LiveClock() {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const utcTime = formatClockTime(now, 'UTC');
  const indiaTime = formatClockTime(now, 'Asia/Kolkata');

  return (
    <div
      className="flex items-center gap-3 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] px-3.5 py-1.5 text-xs shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]"
      aria-label="Live UTC and India time clock"
    >
      <Clock className="h-3.5 w-3.5 text-indigo-400 shrink-0 hidden sm:block" />
      <div className="flex items-center gap-1.5">
        <span className="text-[var(--text-muted)] font-medium">UTC:</span>
        <span className="font-mono-num font-semibold text-[var(--text-primary)]">{utcTime}</span>
      </div>
      <span className="text-[var(--border-subtle)]">|</span>
      <div className="flex items-center gap-1.5">
        <span className="text-[var(--text-muted)] font-medium">India:</span>
        <span className="font-mono-num font-semibold text-[var(--text-primary)]">{indiaTime}</span>
      </div>
    </div>
  );
}
