import type { TimezoneOption } from '@/types/trading';

export const SUPPORTED_TIMEZONES: { value: string; label: string }[] = [
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
  { value: 'Asia/Kolkata', label: 'India Standard Time (Asia/Kolkata, IST)' },
  { value: 'America/New_York', label: 'New York (America/New_York, ET)' },
  { value: 'Europe/London', label: 'London (Europe/London, GMT/BST)' },
  { value: 'Asia/Tokyo', label: 'Tokyo (Asia/Tokyo, JST)' },
  { value: 'Asia/Singapore', label: 'Singapore (Asia/Singapore, SGT)' },
  { value: 'Australia/Sydney', label: 'Sydney (Australia/Sydney, AEST/AEDT)' },
  { value: 'Europe/Frankfurt', label: 'Frankfurt (Europe/Berlin, CET/CEST)' },
];

export function formatClockTime(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(date);
}

export function formatDateTimeInTimezone(
  isoOrDate: string | Date | null | undefined,
  timeZone: TimezoneOption | string,
  includeSeconds = false
): string {
  if (!isoOrDate) return '—';
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {}),
    hour12: false,
  }).format(date);
}

export function formatTimeOnlyInTimezone(
  isoOrDate: string | Date | null | undefined,
  timeZone: TimezoneOption | string,
  includeSeconds = false
): string {
  if (!isoOrDate) return '—';
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    ...(includeSeconds ? { second: '2-digit' } : {}),
    hour12: false,
  }).format(date);
}

export function getDateKeyInTimezone(
  isoOrDate: string | Date,
  timeZone: TimezoneOption | string = 'UTC'
): string {
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(date.getTime())) return '';

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function getDateAndTimeInputsInTimezone(
  isoOrDate: string | Date | null | undefined,
  timeZone: TimezoneOption | string
): { date: string; time: string } {
  if (!isoOrDate) return { date: '', time: '' };
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return { date: '', time: '' };

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(d);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${hour}:${get('minute')}:${get('second')}`,
  };
}

function getTimezoneOffsetMs(utcDate: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(utcDate);

  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? '0');
  const rawHour = get('hour');
  const hour = rawHour === 24 ? 0 : rawHour;
  const tzAsUtcMs = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    hour,
    get('minute'),
    get('second')
  );
  return tzAsUtcMs - Math.floor(utcDate.getTime() / 1000) * 1000;
}

export function zonedDateTimeToUtcIso(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  second: number,
  sourceTimeZone: string
): string {
  const naiveUtcMs = Date.UTC(year, month - 1, day, hour, minute, second);
  if (sourceTimeZone === 'UTC' || sourceTimeZone === 'Etc/UTC') {
    return new Date(naiveUtcMs).toISOString();
  }

  const offset1 = getTimezoneOffsetMs(new Date(naiveUtcMs), sourceTimeZone);
  const candidate1 = new Date(naiveUtcMs - offset1);
  const offset2 = getTimezoneOffsetMs(candidate1, sourceTimeZone);
  return new Date(naiveUtcMs - offset2).toISOString();
}

export function parseBrokerTimestampToUtcIso(
  rawValue: string | null | undefined,
  sourceTimeZone = 'UTC'
): string | null {
  if (!rawValue) return null;
  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  if (/(Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    const normalized = trimmed.replace(/\./g, '-').replace(' ', 'T');
    const parsed = new Date(normalized);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }

  const ymdMatch = trimmed.match(
    /^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})(?:[\sT]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/
  );
  if (ymdMatch) {
    const [, y, m, d, hh = '0', mm = '0', ss = '0'] = ymdMatch;
    return zonedDateTimeToUtcIso(
      Number(y),
      Number(m),
      Number(d),
      Number(hh),
      Number(mm),
      Number(ss),
      sourceTimeZone
    );
  }

  const dmyMatch = trimmed.match(
    /^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{4})(?:[\sT]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/
  );
  if (dmyMatch) {
    const [, p1, p2, y, hh = '0', mm = '0', ss = '0'] = dmyMatch;
    const n1 = Number(p1);
    const n2 = Number(p2);
    const day = n2 > 12 ? n2 : n1;
    const month = n2 > 12 ? n1 : n2;
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return zonedDateTimeToUtcIso(
        Number(y),
        month,
        day,
        Number(hh),
        Number(mm),
        Number(ss),
        sourceTimeZone
      );
    }
  }

  const fallback = new Date(trimmed);
  if (!Number.isNaN(fallback.getTime())) {
    return fallback.toISOString();
  }

  return null;
}

export function dateAndTimeInputsToUtcIso(
  dateStr: string,
  timeStr: string,
  timeZone: TimezoneOption | string
): string | null {
  if (!dateStr) return null;
  const dateParts = dateStr.split('-').map(Number);
  if (dateParts.length !== 3 || dateParts.some(Number.isNaN)) return null;
  const [year, month, day] = dateParts;

  const cleanTime = timeStr || '00:00:00';
  const timeParts = cleanTime.split(':').map(Number);
  const hour = timeParts[0] || 0;
  const minute = timeParts[1] || 0;
  const second = timeParts[2] || 0;

  return zonedDateTimeToUtcIso(year, month, day, hour, minute, second, timeZone);
}

export function getWeekdayInTimezone(
  isoOrDate: string | Date,
  timeZone: TimezoneOption | string = 'UTC'
): string {
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
  }).format(date);
}
