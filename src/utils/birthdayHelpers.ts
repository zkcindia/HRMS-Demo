export interface ParsedMonthDay {
  month: number; // 1-12
  day: number;   // 1-31
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * Safely parse YYYY-MM-DD month & day without timezone rollover issues.
 */
export function parseDobMonthDay(dob?: string): ParsedMonthDay | null {
  if (!dob || typeof dob !== 'string') return null;
  const trimmed = dob.trim();
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(trimmed);
  if (isoMatch) {
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { month, day };
    }
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return {
    month: parsed.getMonth() + 1,
    day: parsed.getDate(),
  };
}

export function isBirthdayOnDate(dob: string | undefined, targetDate: Date): boolean {
  const md = parseDobMonthDay(dob);
  if (!md) return false;
  return md.month === targetDate.getMonth() + 1 && md.day === targetDate.getDate();
}

export function isBirthdayToday(dob?: string, refDate: Date = new Date()): boolean {
  return isBirthdayOnDate(dob, refDate);
}

export function isBirthdayTomorrow(dob?: string, refDate: Date = new Date()): boolean {
  const tomorrow = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate() + 1);
  return isBirthdayOnDate(dob, tomorrow);
}

/**
 * Days until the employee's next birthday (0 = today, 1 = tomorrow, 2..365 = upcoming).
 */
export function getDaysUntilNextBirthday(dob?: string, refDate: Date = new Date()): number | null {
  const md = parseDobMonthDay(dob);
  if (!md) return null;

  const todayStart = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
  let nextBday = new Date(refDate.getFullYear(), md.month - 1, md.day);
  if (nextBday.getTime() < todayStart.getTime()) {
    nextBday = new Date(refDate.getFullYear() + 1, md.month - 1, md.day);
  }
  const diffMs = nextBday.getTime() - todayStart.getTime();
  return Math.round(diffMs / 86400000);
}

/**
 * Formats birthday as "20 November" (Day + Month only — never exposes birth year).
 */
export function formatBirthdayMonthDay(dob?: string): string {
  const md = parseDobMonthDay(dob);
  if (!md) return 'Date Not Set';
  const monthName = MONTH_NAMES[md.month - 1] || '';
  return `${md.day} ${monthName}`;
}

/**
 * Stable deterministic birthday event ID / dedupeKey for a given employee & year.
 * Example: birthday-EMP-1008-2026
 */
export function buildBirthdayEventId(employeeId: string, year: number = new Date().getFullYear()): string {
  return `birthday-${employeeId}-${year}`;
}

export function buildBirthdayTomorrowDedupeKey(
  employeeId: string,
  year: number = new Date().getFullYear()
): string {
  return `birthday-tomorrow-${employeeId}-${year}`;
}
