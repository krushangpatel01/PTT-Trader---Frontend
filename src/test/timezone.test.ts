import { describe, expect, it } from 'vitest';
import {
  dateAndTimeInputsToUtcIso,
  formatClockTime,
  getDateKeyInTimezone,
  parseBrokerTimestampToUtcIso,
} from '@/lib/timezone';

describe('Timezone UTC and Asia/Kolkata (IST) Engine', () => {
  it('maintains exact UTC+5:30 difference between UTC and Asia/Kolkata', () => {
    const instant = new Date('2026-03-12T16:30:25.000Z');
    expect(formatClockTime(instant, 'UTC')).toBe('16:30:25');
    expect(formatClockTime(instant, 'Asia/Kolkata')).toBe('22:00:25');
  });

  it('converts naive IST timestamps to UTC correctly across day boundaries', () => {
    const utcIso = parseBrokerTimestampToUtcIso('2026-03-13 01:00:00', 'Asia/Kolkata');
    expect(utcIso).toBe('2026-03-12T19:30:00.000Z');
    expect(getDateKeyInTimezone(utcIso!, 'UTC')).toBe('2026-03-12');
    expect(getDateKeyInTimezone(utcIso!, 'Asia/Kolkata')).toBe('2026-03-13');
  });

  it('handles MT4/MT5 dot-separated timestamps and manual IST input', () => {
    const mt5Utc = parseBrokerTimestampToUtcIso('2026.11.30 14:15:00', 'UTC');
    expect(mt5Utc).toBe('2026-11-30T14:15:00.000Z');

    const fromManualIst = dateAndTimeInputsToUtcIso('2026-11-30', '22:00:25', 'Asia/Kolkata');
    expect(fromManualIst).toBe('2026-11-30T16:30:25.000Z');
  });
});
