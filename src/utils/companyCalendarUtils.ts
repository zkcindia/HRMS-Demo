import { BirthdayWish, BranchLocation, CompanyCalendarEvent, Employee } from '../types/hrms';
import { HolidayItem } from '../types/attendance';
import { buildBirthdayEventId, formatBirthdayMonthDay, parseDobMonthDay } from './birthdayHelpers';
import { getBranchNameById } from './branchMaster';

export type CalendarViewMode = 'month' | 'week' | 'day' | 'agenda';

export type CalendarEventCategory =
  | 'birthday'
  | 'birthday_wish'
  | 'public_holiday'
  | 'company_holiday'
  | 'festival'
  | 'optional_holiday'
  | 'company_event';

export interface UnifiedCalendarEvent {
  id: string;
  category: CalendarEventCategory;
  categoryLabel: string;
  emoji: string;
  title: string;
  subtitle?: string;
  date: string; // YYYY-MM-DD occurrence date
  endDate?: string; // YYYY-MM-DD
  allDay: boolean;
  startTime?: string; // HH:mm
  endTime?: string;   // HH:mm
  branch: BranchLocation | 'all';
  department: string;
  locationLabel: string;
  description: string;
  applicableEmployees?: string;
  remarks?: string;
  // Canonical entity IDs (never keyed by name)
  employeeId?: string;
  birthdayEventId?: string;
  holidayId?: string;
  festivalId?: string;
  eventId?: string;
  wishId?: string;
  birthdayEmployeeId?: string;
  senderEmployeeId?: string;
  senderName?: string;
  wishCount?: number;
  recurringAnnual?: boolean;
  holidayTypeLabel?: string;
  holidayStatus?: 'Observed' | 'Upcoming' | 'Inactive';
}

export interface CalendarFilterState {
  eventType: 'all' | CalendarEventCategory;
  branch: BranchLocation | 'all';
  department: string; // 'all' or department name
  employeeId: string; // 'all' or EMP-xxxx
  searchQuery: string;
}

export const BRANCH_LABELS: Record<string, string> = {
  all: 'All Branches',
  LCJDV01: 'Lightcircle Jaidev Vihar',
  BBSR01: 'Lightcircle Bapuji Nagar',
  ZHBN01: 'Zumia Homes Bapuji Nagar',
};

export function getCalendarBranchLabel(branchId?: BranchLocation | 'all' | string | null): string {
  if (!branchId || branchId === 'all') return 'All Branches';
  return BRANCH_LABELS[branchId] || getBranchNameById(branchId, String(branchId));
}

export const CALENDAR_CATEGORY_META: Record<
  CalendarEventCategory,
  {
    label: string;
    emoji: string;
    chipClass: string;
    badgeClass: string;
    dotClass: string;
  }
> = {
  birthday: {
    label: 'Birthday',
    emoji: '🎂',
    chipClass:
      'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800/80 hover:bg-emerald-100 dark:hover:bg-emerald-900/70',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    dotClass: 'bg-emerald-500',
  },
  birthday_wish: {
    label: 'Birthday Wish',
    emoji: '🎉',
    chipClass:
      'bg-teal-50 dark:bg-teal-950/70 text-teal-800 dark:text-teal-200 border-teal-200 dark:border-teal-800/80 hover:bg-teal-100 dark:hover:bg-teal-900/70',
    badgeClass:
      'bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800',
    dotClass: 'bg-teal-500',
  },
  public_holiday: {
    label: 'Public Holiday',
    emoji: '🇮🇳',
    chipClass:
      'bg-blue-50 dark:bg-blue-950/70 text-blue-800 dark:text-blue-200 border-blue-200 dark:border-blue-800/80 hover:bg-blue-100 dark:hover:bg-blue-900/70',
    badgeClass:
      'bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800',
    dotClass: 'bg-blue-600',
  },
  company_holiday: {
    label: 'Company Holiday',
    emoji: '🏢',
    chipClass:
      'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-200 border-indigo-200 dark:border-indigo-800/80 hover:bg-indigo-100 dark:hover:bg-indigo-900/70',
    badgeClass:
      'bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
    dotClass: 'bg-indigo-600',
  },
  festival: {
    label: 'Festival',
    emoji: '🪔',
    chipClass:
      'bg-amber-50 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200 border-amber-200 dark:border-amber-800/80 hover:bg-amber-100 dark:hover:bg-amber-900/70',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
    dotClass: 'bg-amber-500',
  },
  optional_holiday: {
    label: 'Optional Holiday',
    emoji: '📅',
    chipClass:
      'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:bg-slate-200/80 dark:hover:bg-slate-700',
    badgeClass:
      'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
    dotClass: 'bg-slate-500',
  },
  company_event: {
    label: 'Company Event',
    emoji: '📌',
    chipClass:
      'bg-violet-50 dark:bg-violet-950/70 text-violet-800 dark:text-violet-200 border-violet-200 dark:border-violet-800/80 hover:bg-violet-100 dark:hover:bg-violet-900/70',
    badgeClass:
      'bg-violet-50 dark:bg-violet-950 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800',
    dotClass: 'bg-violet-600',
  },
};

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function toIsoDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseIsoDate(iso: string): Date {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec((iso || '').trim());
  if (m) {
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? new Date() : new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/**
 * Monday = 0, Tuesday = 1, ..., Sunday = 6
 */
export function getMondayDayIndex(date: Date): number {
  return (date.getDay() + 6) % 7;
}

export function getMondayStartOfWeek(date: Date): Date {
  const diff = getMondayDayIndex(date);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - diff);
}

/**
 * Builds Monday -> Sunday grid cells covering the entire month (35 or 42 cells).
 */
export function buildMonthGridDates(year: number, monthIndex: number): Date[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const lastOfMonth = new Date(year, monthIndex + 1, 0);
  const gridStart = getMondayStartOfWeek(firstOfMonth);
  const trailingDays = 6 - getMondayDayIndex(lastOfMonth);
  const gridEnd = addDays(lastOfMonth, trailingDays);

  const cells: Date[] = [];
  let cursor = new Date(gridStart);
  while (cursor.getTime() <= gridEnd.getTime()) {
    cells.push(new Date(cursor));
    cursor = addDays(cursor, 1);
  }
  return cells;
}

export function buildWeekDates(anchorDate: Date): Date[] {
  const start = getMondayStartOfWeek(anchorDate);
  return Array.from({ length: 7 }, (_, idx) => addDays(start, idx));
}

export function formatTime12h(hhmm?: string): string {
  if (!hhmm) return '';
  const parts = hhmm.split(':');
  const h = Number(parts[0]);
  const m = Number(parts[1] || 0);
  if (Number.isNaN(h)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${pad2(m)} ${suffix}`;
}

export function parseHourFromTime(hhmm?: string): number | null {
  if (!hhmm) return null;
  const h = Number(hhmm.split(':')[0]);
  if (Number.isNaN(h) || h < 0 || h > 23) return null;
  return h;
}

// Fixed-date annual holidays in India/ZKC that recur cleanly across years
const FIXED_ANNUAL_HOLIDAY_MONTH_DAYS = new Set([
  '01-26', // Republic Day
  '05-01', // May Day
  '08-15', // Independence Day
  '10-02', // Gandhi Jayanti
  '11-01', // Kannada Rajyotsava
  '11-20', // ZKC Annual Foundation Day
  '12-25', // Christmas Day
]);

function isHolidayAnnualRecurring(hol: HolidayItem): boolean {
  if (typeof hol.recurringAnnual === 'boolean') return hol.recurringAnnual;
  const parts = hol.date.split('-');
  if (parts.length === 3) {
    const md = `${parts[1]}-${parts[2]}`;
    if (FIXED_ANNUAL_HOLIDAY_MONTH_DAYS.has(md)) return true;
  }
  return hol.holidayType === 'National Holiday' || hol.holidayType === 'Company Holiday';
}

export function mapHolidayToCategory(hol: HolidayItem): CalendarEventCategory {
  switch (hol.holidayType) {
    case 'National Holiday':
    case 'Branch-specific Holiday':
      return 'public_holiday';
    case 'Company Holiday':
      return 'company_holiday';
    case 'Festival Holiday':
      return 'festival';
    case 'Restricted Holiday':
    case 'Optional Holiday':
      return 'optional_holiday';
    default:
      return 'company_holiday';
  }
}

/**
 * Efficiently builds ONLY the calendar events falling within [rangeStart, rangeEnd]
 * from canonical HRMS sources (Employee Master, Holidays, Company Events, Birthday Wishes).
 */
export function buildCalendarEventsForRange(params: {
  rangeStart: Date;
  rangeEnd: Date;
  employees: Employee[];
  holidays: HolidayItem[];
  companyEvents: CompanyCalendarEvent[];
  birthdayWishes: BirthdayWish[];
}): UnifiedCalendarEvent[] {
  const { rangeStart, rangeEnd, employees, holidays, companyEvents, birthdayWishes } = params;
  const startIso = toIsoDate(rangeStart);
  const endIso = toIsoDate(rangeEnd);

  const yearsInRange: number[] = [];
  for (let y = rangeStart.getFullYear(); y <= rangeEnd.getFullYear(); y++) {
    yearsInRange.push(y);
  }

  const events: UnifiedCalendarEvent[] = [];
  const activeEmployees = employees.filter((e) => e.status !== 'Exited');

  // 1. Canonical Employee Birthdays (automatically recur across any viewed year)
  activeEmployees.forEach((emp) => {
    const md = parseDobMonthDay(emp.dob);
    if (!md) return;

    yearsInRange.forEach((year) => {
      // Handle Feb 29 cleanly in non-leap years
      const candidate = new Date(year, md.month - 1, md.day);
      if (candidate.getMonth() !== md.month - 1) return;
      const iso = toIsoDate(candidate);
      if (iso < startIso || iso > endIso) return;

      const birthdayEventId = buildBirthdayEventId(emp.id, year);
      const wishCount = birthdayWishes.filter(
        (w) => w.birthdayEmployeeId === emp.id && w.year === year
      ).length;

      events.push({
        id: birthdayEventId,
        category: 'birthday',
        categoryLabel: 'Birthday',
        emoji: '🎂',
        title: emp.fullName,
        subtitle: `Birthday · ${emp.department}`,
        date: iso,
        allDay: true,
        branch: emp.branch,
        department: emp.department,
        locationLabel: getBranchNameById(emp.branchId || emp.branch, emp.branchName || 'ZKC Office'),
        description: `Employee Birthday (${formatBirthdayMonthDay(emp.dob)}) · ${emp.designation}, ${emp.department}`,
        applicableEmployees: `${emp.fullName} (${emp.id})`,
        employeeId: emp.id,
        birthdayEventId,
        wishCount,
        recurringAnnual: true,
      });
    });
  });

  // 2. Birthday Wish Activity (persisted wishes in range)
  birthdayWishes.forEach((wish) => {
    const created = new Date(wish.createdAt);
    if (Number.isNaN(created.getTime())) return;
    const iso = toIsoDate(created);
    if (iso < startIso || iso > endIso) return;

    const targetEmp = employees.find((e) => e.id === wish.birthdayEmployeeId);
    const startTime = `${pad2(created.getHours())}:${pad2(created.getMinutes())}`;

    events.push({
      id: `cal-wish-${wish.id}`,
      category: 'birthday_wish',
      categoryLabel: 'Birthday Wish',
      emoji: '🎉',
      title: `Wish for ${wish.birthdayEmployeeName}`,
      subtitle: `From ${wish.senderName}`,
      date: iso,
      allDay: false,
      startTime,
      branch: targetEmp?.branch || 'all',
      department: targetEmp?.department || wish.senderDepartment || 'All',
      locationLabel: targetEmp?.branchName || 'Company Calendar',
      description: `${wish.senderName} (${wish.senderEmployeeId}): "${wish.message}"`,
      employeeId: wish.birthdayEmployeeId,
      birthdayEventId: wish.birthdayEventId,
      wishId: wish.id,
      birthdayEmployeeId: wish.birthdayEmployeeId,
      senderEmployeeId: wish.senderEmployeeId,
      senderName: wish.senderName,
    });
  });

  // 3. Canonical Holidays & Festivals (from HRMSContext.holidays — no second database)
  const todayIsoForStatus = toIsoDate(new Date());
  holidays.forEach((hol) => {
    if (hol.status === 'Inactive') return;
    const category = mapHolidayToCategory(hol);
    const meta = CALENDAR_CATEGORY_META[category];
    const recurring = isHolidayAnnualRecurring(hol);
    const holDate = parseIsoDate(hol.date);

    const occurrenceYears = recurring ? yearsInRange : [holDate.getFullYear()];
    occurrenceYears.forEach((year) => {
      const occ = new Date(year, holDate.getMonth(), holDate.getDate());
      const iso = toIsoDate(occ);
      if (iso < startIso || iso > endIso) return;

      const computedStatus: 'Observed' | 'Upcoming' =
        hol.status === 'Observed'
          ? 'Observed'
          : hol.status === 'Upcoming'
          ? 'Upcoming'
          : iso < todayIsoForStatus
          ? 'Observed'
          : 'Upcoming';

      events.push({
        id: recurring ? `${hol.id}-${year}` : hol.id,
        category,
        categoryLabel: meta.label,
        emoji: meta.emoji,
        title: hol.name,
        subtitle: hol.holidayType,
        date: iso,
        allDay: true,
        branch: hol.branch,
        department: hol.department || 'All',
        locationLabel: getCalendarBranchLabel(hol.branch),
        description: hol.description || `${hol.holidayType} scheduled across ${getCalendarBranchLabel(hol.branch)}.`,
        applicableEmployees:
          hol.applicableEmployees ||
          (hol.department && hol.department !== 'All'
            ? `${hol.department} Department`
            : hol.branch === 'all'
            ? 'All Employees (All Branches)'
            : `All Employees — ${getCalendarBranchLabel(hol.branch)}`),
        remarks: hol.remarks,
        holidayId: category !== 'festival' ? hol.id : undefined,
        festivalId: category === 'festival' ? hol.id : undefined,
        recurringAnnual: recurring,
        holidayTypeLabel: hol.holidayType,
        holidayStatus: computedStatus,
      });
    });
  });

  // 4. Company Events (from HRMSContext.companyEvents — one-time multi-day or timed)
  companyEvents.forEach((ev) => {
    const evStart = parseIsoDate(ev.startDate);
    const evEnd = parseIsoDate(ev.endDate || ev.startDate);
    if (toIsoDate(evEnd) < startIso || toIsoDate(evStart) > endIso) return;

    const clampedStart = evStart.getTime() < rangeStart.getTime() ? new Date(rangeStart) : evStart;
    const clampedEnd = evEnd.getTime() > rangeEnd.getTime() ? new Date(rangeEnd) : evEnd;

    let cursor = new Date(clampedStart);
    let safety = 0;
    while (cursor.getTime() <= clampedEnd.getTime() && safety < 62) {
      const iso = toIsoDate(cursor);
      events.push({
        id: `${ev.id}-${iso}`,
        category: 'company_event',
        categoryLabel: 'Company Event',
        emoji: '📌',
        title: ev.name,
        subtitle: ev.location || getCalendarBranchLabel(ev.applicableBranch),
        date: iso,
        endDate: ev.endDate,
        allDay: ev.allDay,
        startTime: ev.allDay ? undefined : ev.startTime,
        endTime: ev.allDay ? undefined : ev.endTime,
        branch: ev.applicableBranch,
        department: ev.applicableDepartment || 'All',
        locationLabel: ev.location || getCalendarBranchLabel(ev.applicableBranch),
        description: ev.description || 'Scheduled company event.',
        applicableEmployees: ev.applicableEmployees || 'All Employees',
        remarks: ev.remarks,
        eventId: ev.id,
        recurringAnnual: false,
      });
      cursor = addDays(cursor, 1);
      safety++;
    }
  });

  // Sort deterministically: date asc -> allDay first -> category priority -> startTime -> title
  const categoryOrder: Record<CalendarEventCategory, number> = {
    public_holiday: 1,
    festival: 2,
    company_holiday: 3,
    optional_holiday: 4,
    birthday: 5,
    company_event: 6,
    birthday_wish: 7,
  };

  return events.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
    if (!a.allDay && !b.allDay && a.startTime !== b.startTime) {
      return (a.startTime || '').localeCompare(b.startTime || '');
    }
    const catDiff = categoryOrder[a.category] - categoryOrder[b.category];
    if (catDiff !== 0) return catDiff;
    return a.title.localeCompare(b.title);
  });
}

export function filterCalendarEvents(
  events: UnifiedCalendarEvent[],
  filters: CalendarFilterState
): UnifiedCalendarEvent[] {
  const q = filters.searchQuery.trim().toLowerCase();

  return events.filter((ev) => {
    if (filters.eventType !== 'all' && ev.category !== filters.eventType) {
      return false;
    }

    if (filters.branch !== 'all') {
      if (ev.branch !== 'all' && ev.branch !== filters.branch) {
        return false;
      }
    }

    if (filters.department !== 'all') {
      if (
        ev.department &&
        ev.department !== 'All' &&
        ev.department.toLowerCase() !== filters.department.toLowerCase()
      ) {
        return false;
      }
    }

    if (filters.employeeId !== 'all') {
      const matchesEmp =
        ev.employeeId === filters.employeeId ||
        ev.birthdayEmployeeId === filters.employeeId ||
        ev.senderEmployeeId === filters.employeeId;
      if (!matchesEmp) return false;
    }

    if (q) {
      const haystack = [
        ev.title,
        ev.subtitle,
        ev.categoryLabel,
        ev.employeeId,
        ev.birthdayEmployeeId,
        ev.senderName,
        ev.department,
        ev.locationLabel,
        ev.description,
        ev.remarks,
        getCalendarBranchLabel(ev.branch),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });
}
