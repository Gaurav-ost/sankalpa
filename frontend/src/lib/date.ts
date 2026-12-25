import { addDays, differenceInCalendarDays, format, isValid, parseISO } from 'date-fns';

export interface ZonedNowParts {
  readonly dateStr: string;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
  readonly minutesFromMidnight: number;
  readonly pgDow: number;
}

const DEFAULT_TZ = 'Asia/Kolkata';

function resolvePartsMap(date: Date, timeZone: string): Map<string, string> {
  let tz = timeZone;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
  } catch {
    tz = DEFAULT_TZ;
  }

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short',
    hourCycle: 'h23',
  });

  const map = new Map<string, string>();
  for (const part of formatter.formatToParts(date)) {
    map.set(part.type, part.value);
  }
  return map;
}

const WEEKDAY_TO_PG_DOW: Readonly<Record<string, number>> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function getZonedParts(date: Date, timeZone: string): ZonedNowParts {
  const parts = resolvePartsMap(date, timeZone);
  const year = parts.get('year') ?? '1970';
  const month = parts.get('month') ?? '01';
  const day = parts.get('day') ?? '01';
  const rawHour = Number(parts.get('hour') ?? '0');
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(parts.get('minute') ?? '0');
  const second = Number(parts.get('second') ?? '0');
  const weekday = parts.get('weekday') ?? 'Sun';
  const pgDow = WEEKDAY_TO_PG_DOW[weekday] ?? 0;

  return {
    dateStr: `${year}-${month}-${day}`,
    hour,
    minute,
    second,
    minutesFromMidnight: hour * 60 + minute,
    pgDow,
  };
}

export function getTodayStr(timeZone: string): string {
  return getZonedParts(new Date(), timeZone).dateStr;
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const parsed = parseISO(dateStr);
  if (!isValid(parsed)) return dateStr;
  return format(addDays(parsed, days), 'yyyy-MM-dd');
}

export function getDaysLeftFromDate(targetDateStr: string | null, todayStr: string): number | null {
  if (targetDateStr === null) return null;
  const target = parseISO(targetDateStr);
  const today = parseISO(todayStr);
  if (!isValid(target) || !isValid(today)) return null;
  return differenceInCalendarDays(target, today);
}

export function parseHHMMToMinutes(hhmm: string): number {
  const [rawH, rawM] = hhmm.split(':');
  const h = Number(rawH ?? '0');
  const m = Number(rawM ?? '0');
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return Math.max(0, Math.min(24 * 60, h * 60 + m));
}

export function formatMinutesToHHMM(totalMins: number): string {
  const clamped = ((Math.round(totalMins) % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatHourLabel(hour24: number): string {
  if (hour24 === 0 || hour24 === 24) return '12 AM';
  if (hour24 === 12) return '12 PM';
  if (hour24 < 12) return `${String(hour24)} AM`;
  return `${String(hour24 - 12)} PM`;
}

export function formatTime12h(hhmm: string): string {
  const total = parseHHMMToMinutes(hhmm);
  const h24 = Math.floor(total / 60);
  const m = total % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  if (m === 0) return `${String(h12)} ${period}`;
  return `${String(h12)}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatDurationMins(mins: number): string {
  if (mins < 60) return `${String(mins)}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${String(h)}h` : `${String(h)}h ${String(m)}m`;
}

export function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hours > 0) {
    return `${String(hours)}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getTimezoneOffsetString(timeZone: string, refDate: Date): string {
  let tz = timeZone;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
  } catch {
    tz = DEFAULT_TZ;
  }

  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      timeZoneName: 'longOffset',
    }).formatToParts(refDate);
    const raw = parts.find((p) => p.type === 'timeZoneName')?.value ?? 'GMT+00:00';
    if (raw === 'GMT' || raw === 'UTC') return '+00:00';
    const match = /([+-]\d{2}:\d{2})/.exec(raw);
    if (match?.[1] !== undefined) return match[1];
  } catch {
    /* fallback below */
  }

  // Fallback for older WebViews lacking longOffset support
  const zoned = getZonedParts(refDate, tz);
  const asUtc = Date.UTC(
    Number(zoned.dateStr.slice(0, 4)),
    Number(zoned.dateStr.slice(5, 7)) - 1,
    Number(zoned.dateStr.slice(8, 10)),
    zoned.hour,
    zoned.minute,
    zoned.second,
  );
  const diffMins = Math.round((asUtc - refDate.getTime()) / 60_000);
  const sign = diffMins >= 0 ? '+' : '-';
  const abs = Math.abs(diffMins);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `${sign}${hh}:${mm}`;
}

export function buildIsoInTimezone(dateStr: string, timeHHMM: string, timeZone: string): string {
  const safeTime = /^\d{2}:\d{2}$/.test(timeHHMM) ? timeHHMM : '09:00';
  const roughDate = new Date(`${dateStr}T${safeTime}:00Z`);
  const offset = getTimezoneOffsetString(timeZone, isValid(roughDate) ? roughDate : new Date());
  return `${dateStr}T${safeTime}:00${offset}`;
}

export function hexToRgba(hex: string, alpha: number): string {
  const cleaned = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `rgba(31, 157, 120, ${String(alpha)})`;
  }
  const r = Number.parseInt(cleaned.slice(0, 2), 16);
  const g = Number.parseInt(cleaned.slice(2, 4), 16);
  const b = Number.parseInt(cleaned.slice(4, 6), 16);
  return `rgba(${String(r)}, ${String(g)}, ${String(b)}, ${String(alpha)})`;
}

export function isValidHHMM(value: string): boolean {
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(value.trim());
}

export interface SemesterProgress {
  readonly currentWeek: number;
  readonly totalWeeks: number;
  readonly daysLeft: number;
  readonly percentComplete: number;
  readonly hasStarted: boolean;
  readonly hasEnded: boolean;
}

export function getSemesterProgress(
  startDateStr: string | null,
  examDateStr: string | null,
  todayStr: string,
): SemesterProgress | null {
  if (startDateStr === null || examDateStr === null) return null;
  const start = parseISO(startDateStr);
  const exam = parseISO(examDateStr);
  const today = parseISO(todayStr);
  if (!isValid(start) || !isValid(exam) || !isValid(today)) return null;

  const totalDays = differenceInCalendarDays(exam, start);
  if (totalDays <= 0) return null;

  const elapsedDays = differenceInCalendarDays(today, start);
  const daysLeft = differenceInCalendarDays(exam, today);
  const totalWeeks = Math.max(1, Math.ceil(totalDays / 7));
  const rawWeek = Math.floor(elapsedDays / 7) + 1;
  const currentWeek = Math.max(1, Math.min(totalWeeks, rawWeek));
  const percentComplete = Math.max(0, Math.min(100, (elapsedDays / totalDays) * 100));

  return {
    currentWeek,
    totalWeeks,
    daysLeft,
    percentComplete,
    hasStarted: elapsedDays >= 0,
    hasEnded: daysLeft < 0,
  };
}

export interface WeekDayInfo {
  readonly dateStr: string;
  readonly pgDow: number;
  readonly shortLabel: string;
  readonly dayNum: string;
  readonly isToday: boolean;
}

const PG_DOW_SHORT: Readonly<Record<number, string>> = {
  0: 'Sun',
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
};

export function getCurrentWeekDaysMonSun(todayStr: string): WeekDayInfo[] {
  const today = parseISO(todayStr);
  if (!isValid(today)) return [];
  const jsDow = today.getDay(); // 0=Sun..6=Sat
  const offsetFromMon = (jsDow + 6) % 7;
  const monday = addDays(today, -offsetFromMon);

  const days: WeekDayInfo[] = [];
  for (let i = 0; i < 7; i += 1) {
    const d = addDays(monday, i);
    const dateStr = format(d, 'yyyy-MM-dd');
    const pgDow = d.getDay();
    days.push({
      dateStr,
      pgDow,
      shortLabel: PG_DOW_SHORT[pgDow] ?? 'Day',
      dayNum: format(d, 'd'),
      isToday: dateStr === todayStr,
    });
  }
  return days;
}
