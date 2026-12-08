import React, { useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useAuth } from '../../context/AuthContext';
import { useRbac } from '../../hooks/useRbac';
import { BranchLocation } from '../../types/hrms';
import { HolidayType } from '../../types/attendance';
import {
  BRANCH_LABELS,
  CALENDAR_CATEGORY_META,
  CalendarEventCategory,
  CalendarFilterState,
  CalendarViewMode,
  UnifiedCalendarEvent,
  addDays,
  buildCalendarEventsForRange,
  buildMonthGridDates,
  buildWeekDates,
  filterCalendarEvents,
  formatTime12h,
  pad2,
  parseHourFromTime,
  parseIsoDate,
  toIsoDate,
} from '../../utils/companyCalendarUtils';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Search,
  Filter,
  Plus,
  X,
  MapPin,
  Users,
  Clock,
  Building2,
  Trash2,
  Pencil,
  FileText,
  Sparkles,
  RotateCcw,
} from 'lucide-react';

interface CompanyCalendarViewProps {
  onOpenBirthdayEvent: (employeeId: string, openWishDirectly?: boolean) => void;
  onOpenCreateHoliday?: (presetDate?: string) => void;
  onOpenEditHoliday?: (holidayId: string) => void;
}

type CreatableEventKind = 'Company Event' | 'Company Holiday' | 'Optional Holiday' | 'Festival';

const WEEKDAY_HEADERS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const TIMELINE_HOURS = Array.from({ length: 13 }, (_, idx) => idx + 8); // 8:00 AM -> 8:00 PM

function formatHourLabel(hour: number): string {
  const suffix = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:00 ${suffix}`;
}

function formatFullHumanDate(iso: string): string {
  const d = parseIsoDate(iso);
  return d.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatShortDateHeading(iso: string, todayIso: string, tomorrowIso: string): string {
  const d = parseIsoDate(iso);
  const label = d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  if (iso === todayIso) return `Today — ${label}`;
  if (iso === tomorrowIso) return `Tomorrow — ${label}`;
  const weekday = d.toLocaleDateString('en-IN', { weekday: 'short' });
  return `${weekday}, ${label}`;
}

export const CompanyCalendarView: React.FC<CompanyCalendarViewProps> = ({
  onOpenBirthdayEvent,
  onOpenCreateHoliday,
  onOpenEditHoliday,
}) => {
  const {
    employees,
    holidays,
    birthdayWishes,
    companyEvents,
    createHoliday,
    deleteHoliday,
    createCompanyEvent,
    deleteCompanyEvent,
  } = useHRMS();
  const { user } = useAuth();
  const { can } = useRbac();

  // RBAC: HR / Admin / Super Admin can manage calendar events & holidays
  // Regular Employees can view calendar & send birthday wishes, NOT create/edit/delete management events
  const canManageCalendarEvents =
    can('celebrations', 'edit') ||
    can('shifts_holidays', 'edit') ||
    can('shifts_holidays', 'manage');
  const canDeleteCalendarEvents =
    can('celebrations', 'delete') ||
    can('shifts_holidays', 'delete') ||
    can('shifts_holidays', 'manage');

  const todayDate = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);
  const todayIso = useMemo(() => toIsoDate(todayDate), [todayDate]);
  const tomorrowIso = useMemo(() => toIsoDate(addDays(todayDate, 1)), [todayDate]);

  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date(todayDate));
  const [showFilters, setShowFilters] = useState(false);

  const [filters, setFilters] = useState<CalendarFilterState>({
    eventType: 'all',
    branch: 'all',
    department: 'all',
    employeeId: 'all',
    searchQuery: '',
  });

  // Modals
  const [selectedDetailEvent, setSelectedDetailEvent] = useState<UnifiedCalendarEvent | null>(null);
  const [overflowDateIso, setOverflowDateIso] = useState<string | null>(null);
  const [addEventModalOpen, setAddEventModalOpen] = useState(false);

  // Add Event form state
  const [formKind, setFormKind] = useState<CreatableEventKind>('Company Event');
  const [formName, setFormName] = useState('');
  const [formStartDate, setFormStartDate] = useState(todayIso);
  const [formEndDate, setFormEndDate] = useState(todayIso);
  const [formAllDay, setFormAllDay] = useState(true);
  const [formStartTime, setFormStartTime] = useState('10:00');
  const [formEndTime, setFormEndTime] = useState('11:30');
  const [formLocation, setFormLocation] = useState('Lightcircle Jaidev Vihar — Main Auditorium');
  const [formBranch, setFormBranch] = useState<BranchLocation | 'all'>('all');
  const [formDepartment, setFormDepartment] = useState('All');
  const [formApplicableEmployees, setFormApplicableEmployees] = useState('All Employees');
  const [formDescription, setFormDescription] = useState('');
  const [formRemarks, setFormRemarks] = useState('');
  const [formRecurringAnnual, setFormRecurringAnnual] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Canonical unique departments & active employees for filter dropdowns
  const departments = useMemo(() => {
    const set = new Set<string>();
    employees.forEach((e) => {
      if (e.department) set.add(e.department);
    });
    return Array.from(set).sort();
  }, [employees]);

  const activeEmployeesList = useMemo(
    () =>
      employees
        .filter((e) => e.status !== 'Exited')
        .sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [employees]
  );

  // Grid dates & exact displayed date range (ensures optimal performance: only computes events in visible window!)
  const monthGridDates = useMemo(
    () => buildMonthGridDates(anchorDate.getFullYear(), anchorDate.getMonth()),
    [anchorDate]
  );
  const weekDates = useMemo(() => buildWeekDates(anchorDate), [anchorDate]);

  const { rangeStart, rangeEnd } = useMemo(() => {
    if (viewMode === 'month') {
      return {
        rangeStart: monthGridDates[0],
        rangeEnd: monthGridDates[monthGridDates.length - 1],
      };
    }
    if (viewMode === 'week') {
      return {
        rangeStart: weekDates[0],
        rangeEnd: weekDates[6],
      };
    }
    if (viewMode === 'day') {
      return {
        rangeStart: new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate()),
        rangeEnd: new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate()),
      };
    }
    // Agenda: 90-day forward window from anchorDate
    const start = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), anchorDate.getDate());
    return {
      rangeStart: start,
      rangeEnd: addDays(start, 90),
    };
  }, [viewMode, monthGridDates, weekDates, anchorDate]);

  // Build & filter unified events strictly from canonical HRMS sources
  const rawEventsInRange = useMemo(
    () =>
      buildCalendarEventsForRange({
        rangeStart,
        rangeEnd,
        employees,
        holidays,
        companyEvents,
        birthdayWishes,
      }),
    [rangeStart, rangeEnd, employees, holidays, companyEvents, birthdayWishes]
  );

  const visibleEvents = useMemo(
    () => filterCalendarEvents(rawEventsInRange, filters),
    [rawEventsInRange, filters]
  );

  // Fast date -> events lookup map
  const eventsByDate = useMemo(() => {
    const map = new Map<string, UnifiedCalendarEvent[]>();
    visibleEvents.forEach((ev) => {
      const list = map.get(ev.date);
      if (list) list.push(ev);
      else map.set(ev.date, [ev]);
    });
    return map;
  }, [visibleEvents]);

  // Agenda chronological groups
  const agendaGroups = useMemo(() => {
    const groups: { dateIso: string; events: UnifiedCalendarEvent[] }[] = [];
    const seen = new Map<string, UnifiedCalendarEvent[]>();
    visibleEvents.forEach((ev) => {
      let arr = seen.get(ev.date);
      if (!arr) {
        arr = [];
        seen.set(ev.date, arr);
        groups.push({ dateIso: ev.date, events: arr });
      }
      arr.push(ev);
    });
    return groups;
  }, [visibleEvents]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.eventType !== 'all') count++;
    if (filters.branch !== 'all') count++;
    if (filters.department !== 'all') count++;
    if (filters.employeeId !== 'all') count++;
    return count;
  }, [filters]);

  // Header period title
  const periodTitle = useMemo(() => {
    if (viewMode === 'month') {
      return anchorDate.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    }
    if (viewMode === 'week') {
      const start = weekDates[0];
      const end = weekDates[6];
      const sameMonth = start.getMonth() === end.getMonth();
      if (sameMonth) {
        return `${start.getDate()} – ${end.getDate()} ${end.toLocaleDateString('en-IN', {
          month: 'long',
          year: 'numeric',
        })}`;
      }
      return `${start.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
      })} – ${end.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })}`;
    }
    if (viewMode === 'day') {
      return formatFullHumanDate(toIsoDate(anchorDate));
    }
    return `${rangeStart.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })} – ${rangeEnd.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })}`;
  }, [viewMode, anchorDate, weekDates, rangeStart, rangeEnd]);

  // Navigation handlers
  const handleNavigate = (direction: -1 | 1) => {
    setAnchorDate((prev) => {
      if (viewMode === 'month') {
        return new Date(prev.getFullYear(), prev.getMonth() + direction, 1);
      }
      if (viewMode === 'week') {
        return addDays(prev, direction * 7);
      }
      if (viewMode === 'day') {
        return addDays(prev, direction);
      }
      // Agenda moves by 30-day window
      return addDays(prev, direction * 30);
    });
  };

  const handleGoToday = () => {
    setAnchorDate(new Date(todayDate));
  };

  const handleYearChange = (nextYear: number) => {
    setAnchorDate((prev) => new Date(nextYear, prev.getMonth(), Math.min(prev.getDate(), 28)));
  };

  const handleEventClick = (ev: UnifiedCalendarEvent, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setOverflowDateIso(null);
    if ((ev.category === 'birthday' || ev.category === 'birthday_wish') && ev.employeeId) {
      onOpenBirthdayEvent(ev.employeeId, false);
      return;
    }
    setSelectedDetailEvent(ev);
  };

  const openAddEventForDate = (dateIso: string, hour?: number) => {
    if (!canManageCalendarEvents) {
      // Non-managers cannot create events; open Day view for that date instead
      setAnchorDate(parseIsoDate(dateIso));
      setViewMode('day');
      return;
    }
    setFormKind('Company Event');
    setFormName('');
    setFormStartDate(dateIso);
    setFormEndDate(dateIso);
    if (typeof hour === 'number') {
      setFormAllDay(false);
      setFormStartTime(`${pad2(hour)}:00`);
      setFormEndTime(`${pad2(Math.min(hour + 1, 23))}:00`);
    } else {
      setFormAllDay(true);
      setFormStartTime('10:00');
      setFormEndTime('11:00');
    }
    setFormLocation('Lightcircle Jaidev Vihar');
    setFormBranch('all');
    setFormDepartment('All');
    setFormApplicableEmployees('All Employees');
    setFormDescription('');
    setFormRemarks('');
    setFormRecurringAnnual(false);
    setFormError(null);
    setAddEventModalOpen(true);
  };

  const handleCreateEventSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageCalendarEvents) return;

    const cleanName = formName.trim();
    if (!cleanName) {
      setFormError('Please enter an event name.');
      return;
    }
    if (!formStartDate) {
      setFormError('Please select a start date.');
      return;
    }

    if (formKind === 'Company Event') {
      if (formEndDate && formEndDate < formStartDate) {
        setFormError('End date cannot be earlier than start date.');
        return;
      }
      if (!formAllDay && formStartTime && formEndTime && formEndTime <= formStartTime) {
        setFormError('End time must be after start time.');
        return;
      }
      createCompanyEvent({
        name: cleanName,
        startDate: formStartDate,
        endDate: formEndDate || formStartDate,
        allDay: formAllDay,
        startTime: formAllDay ? undefined : formStartTime,
        endTime: formAllDay ? undefined : formEndTime,
        location: formLocation.trim() || BRANCH_LABELS[formBranch],
        description: formDescription.trim() || 'Company event scheduled via Company Calendar.',
        applicableBranch: formBranch,
        applicableDepartment: formDepartment,
        applicableEmployees: formApplicableEmployees.trim() || 'All Employees',
        remarks: formRemarks.trim() || undefined,
        createdByEmployeeId: user?.employeeId || user?.id,
        createdByName: user?.name,
      });
    } else {
      // Create inside canonical HRMSContext.holidays — NO second holiday database!
      const holidayTypeMap: Record<Exclude<CreatableEventKind, 'Company Event'>, HolidayType> = {
        'Company Holiday': 'Company Holiday',
        'Optional Holiday': 'Optional Holiday',
        Festival: 'Festival Holiday',
      };
      createHoliday({
        name: cleanName,
        date: formStartDate,
        holidayType: holidayTypeMap[formKind],
        branch: formBranch,
        department: formDepartment,
        description: formDescription.trim() || `${formKind} scheduled via Company Calendar.`,
        applicableEmployees: formApplicableEmployees.trim() || undefined,
        remarks: formRemarks.trim() || undefined,
        recurringAnnual: formRecurringAnnual,
      });
    }

    setAddEventModalOpen(false);
    setFormError(null);
  };

  const handleDeleteDetailEvent = () => {
    if (!selectedDetailEvent || !canDeleteCalendarEvents) return;
    if (selectedDetailEvent.eventId) {
      deleteCompanyEvent(selectedDetailEvent.eventId);
    } else if (selectedDetailEvent.holidayId) {
      deleteHoliday(selectedDetailEvent.holidayId);
    } else if (selectedDetailEvent.festivalId) {
      deleteHoliday(selectedDetailEvent.festivalId);
    }
    setSelectedDetailEvent(null);
  };

  const resetFilters = () => {
    setFilters({
      eventType: 'all',
      branch: 'all',
      department: 'all',
      employeeId: 'all',
      searchQuery: '',
    });
  };

  const yearOptions = useMemo(() => {
    const baseYear = todayDate.getFullYear();
    return Array.from({ length: 9 }, (_, i) => baseYear - 2 + i);
  }, [todayDate]);

  const overflowEvents = overflowDateIso ? eventsByDate.get(overflowDateIso) || [] : [];

  // Day view helpers
  const dayIso = toIsoDate(anchorDate);
  const dayEvents = eventsByDate.get(dayIso) || [];
  const dayAllDayEvents = dayEvents.filter((e) => e.allDay);
  const dayTimedEvents = dayEvents.filter((e) => !e.allDay);

  return (
    <div className="space-y-4" data-testid="company-calendar-view">
      {/* =================================================================== */}
      {/* CALENDAR HEADER TOOLBAR                                             */}
      {/* =================================================================== */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-4 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Left: Navigation + Period + Year selector */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 overflow-hidden">
              <button
                type="button"
                data-testid="calendar-prev-btn"
                onClick={() => handleNavigate(-1)}
                aria-label="Previous period"
                title="Previous"
                className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                data-testid="calendar-today-btn"
                onClick={handleGoToday}
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 border-x border-slate-200 dark:border-slate-700 transition-colors"
              >
                Today
              </button>
              <button
                type="button"
                data-testid="calendar-next-btn"
                onClick={() => handleNavigate(1)}
                aria-label="Next period"
                title="Next"
                className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <h3
              data-testid="calendar-period-title"
              className="text-base font-bold text-slate-900 dark:text-white tracking-tight px-1"
            >
              {periodTitle}
            </h3>

            <select
              aria-label="Select calendar year"
              data-testid="calendar-year-select"
              value={anchorDate.getFullYear()}
              onChange={(e) => handleYearChange(Number(e.target.value))}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              {yearOptions.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          {/* Center: View Switcher (Month / Week / Day / Agenda) */}
          <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-0.5 self-start xl:self-auto">
            {(
              [
                { id: 'month', label: 'Month' },
                { id: 'week', label: 'Week' },
                { id: 'day', label: 'Day' },
                { id: 'agenda', label: 'Agenda' },
              ] as const
            ).map((mode) => (
              <button
                key={mode.id}
                type="button"
                data-testid={`calendar-view-${mode.id}`}
                onClick={() => setViewMode(mode.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  viewMode === mode.id
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>

          {/* Right: Search + Filter + Add Event (RBAC-gated) */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 sm:flex-initial sm:w-52">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                data-testid="calendar-search-input"
                value={filters.searchQuery}
                onChange={(e) => setFilters((prev) => ({ ...prev, searchQuery: e.target.value }))}
                placeholder="Search events, employees..."
                aria-label="Search calendar events"
                className="w-full pl-8 pr-7 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
              {filters.searchQuery && (
                <button
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, searchQuery: '' }))}
                  aria-label="Clear search"
                  className="absolute right-2 top-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              data-testid="calendar-filter-toggle"
              onClick={() => setShowFilters((prev) => !prev)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                showFilters || activeFilterCount > 0
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filter</span>
              {activeFilterCount > 0 && (
                <span className="px-1.5 py-0.2 rounded bg-emerald-600 text-white text-[10px] font-mono">
                  {activeFilterCount}
                </span>
              )}
            </button>

            {canManageCalendarEvents && onOpenCreateHoliday && (
              <button
                type="button"
                data-testid="calendar-add-holiday-btn"
                onClick={() => onOpenCreateHoliday(toIsoDate(anchorDate))}
                className="px-3 py-1.5 rounded-lg border border-emerald-600 text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Holiday</span>
              </button>
            )}

            {canManageCalendarEvents && (
              <button
                type="button"
                data-testid="calendar-add-event-btn"
                onClick={() => openAddEventForDate(toIsoDate(anchorDate))}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Event</span>
              </button>
            )}
          </div>
        </div>

        {/* Collapsible Filters Row */}
        {showFilters && (
          <div
            data-testid="calendar-filters-panel"
            className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 items-end"
          >
            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                Event Type
              </label>
              <select
                data-testid="filter-event-type"
                value={filters.eventType}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    eventType: e.target.value as CalendarFilterState['eventType'],
                  }))
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                <option value="all">All Events</option>
                <option value="birthday">🎂 Birthdays</option>
                <option value="birthday_wish">🎉 Birthday Wishes</option>
                <option value="public_holiday">🇮🇳 Public Holidays</option>
                <option value="company_holiday">🏢 Company Holidays</option>
                <option value="festival">🪔 Festivals</option>
                <option value="optional_holiday">📅 Optional Holidays</option>
                <option value="company_event">📌 Company Events</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                Location / Branch
              </label>
              <select
                data-testid="filter-branch"
                value={filters.branch}
                onChange={(e) =>
                  setFilters((prev) => ({
                    ...prev,
                    branch: e.target.value as BranchLocation | 'all',
                  }))
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                {(Object.keys(BRANCH_LABELS) as (BranchLocation | 'all')[]).map((bKey) => (
                  <option key={bKey} value={bKey}>
                    {BRANCH_LABELS[bKey]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                Department
              </label>
              <select
                data-testid="filter-department"
                value={filters.department}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, department: e.target.value }))
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                <option value="all">All Departments</option>
                {departments.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                Employee
              </label>
              <select
                data-testid="filter-employee"
                value={filters.employeeId}
                onChange={(e) =>
                  setFilters((prev) => ({ ...prev, employeeId: e.target.value }))
                }
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                <option value="all">All Employees</option>
                {activeEmployeesList.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName} ({emp.id})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={resetFilters}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>
        )}

        {/* Subtle Category Legend Bar */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            {(
              [
                'birthday',
                'public_holiday',
                'company_holiday',
                'festival',
                'optional_holiday',
                'company_event',
                'birthday_wish',
              ] as CalendarEventCategory[]
            ).map((cat) => {
              const meta = CALENDAR_CATEGORY_META[cat];
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() =>
                    setFilters((prev) => ({
                      ...prev,
                      eventType: prev.eventType === cat ? 'all' : cat,
                    }))
                  }
                  className={`inline-flex items-center gap-1.5 transition-opacity ${
                    filters.eventType !== 'all' && filters.eventType !== cat
                      ? 'opacity-40 hover:opacity-80'
                      : 'opacity-100'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                  <span>
                    {meta.emoji} {meta.label}
                  </span>
                </button>
              );
            })}
          </div>
          <span className="font-mono text-[10px] text-slate-400">
            {visibleEvents.length} event{visibleEvents.length === 1 ? '' : 's'} in view
          </span>
        </div>
      </div>

      {/* =================================================================== */}
      {/* VIEW 1: MONTH VIEW (Monday -> Sunday 7-column real calendar grid)   */}
      {/* =================================================================== */}
      {viewMode === 'month' && (
        <div
          data-testid="calendar-month-view"
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden"
        >
          <div className="overflow-x-auto">
            <div className="min-w-[700px]">
              {/* Weekday Headers */}
              <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50">
                {WEEKDAY_HEADERS.map((dayName, idx) => (
                  <div
                    key={dayName}
                    className={`px-3 py-2.5 text-[11px] font-bold tracking-wider text-center border-r last:border-r-0 border-slate-200/80 dark:border-slate-800 ${
                      idx === 6
                        ? 'text-rose-500 dark:text-rose-400'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {dayName}
                  </div>
                ))}
              </div>

              {/* Calendar Grid Cells */}
              <div className="grid grid-cols-7">
                {monthGridDates.map((cellDate) => {
                  const cellIso = toIsoDate(cellDate);
                  const isCurrentMonth = cellDate.getMonth() === anchorDate.getMonth();
                  const isToday = cellIso === todayIso;
                  const cellEvents = eventsByDate.get(cellIso) || [];
                  const visibleChips = cellEvents.slice(0, 3);
                  const remainingCount = cellEvents.length - visibleChips.length;

                  return (
                    <div
                      key={cellIso}
                      data-testid={`calendar-day-${cellIso}`}
                      data-date={cellIso}
                      data-in-month={isCurrentMonth ? 'true' : 'false'}
                      data-today={isToday ? 'true' : 'false'}
                      onClick={() => openAddEventForDate(cellIso)}
                      className={`min-h-[116px] p-2 border-b border-r border-slate-200/80 dark:border-slate-800 flex flex-col gap-1 transition-colors ${
                        canManageCalendarEvents ? 'cursor-pointer' : 'cursor-default'
                      } ${
                        isToday
                          ? 'bg-emerald-50/35 dark:bg-emerald-950/20'
                          : isCurrentMonth
                          ? 'bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                          : 'bg-slate-50/60 dark:bg-slate-950/40 text-slate-400'
                      }`}
                    >
                      {/* Date Number Row */}
                      <div className="flex items-center justify-between gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setAnchorDate(new Date(cellDate));
                            setViewMode('day');
                          }}
                          title={`Open ${cellIso} in Day View`}
                          className={`w-6 h-6 rounded-full text-xs font-mono font-bold flex items-center justify-center transition-colors ${
                            isToday
                              ? 'bg-emerald-600 text-white shadow-xs'
                              : isCurrentMonth
                              ? 'text-slate-800 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700'
                              : 'text-slate-400 dark:text-slate-600 hover:bg-slate-200/50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {cellDate.getDate()}
                        </button>
                        {isToday && (
                          <span className="text-[9px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                            Today
                          </span>
                        )}
                      </div>

                      {/* Event Chips */}
                      <div className="space-y-1 flex-1">
                        {visibleChips.map((ev) => {
                          const meta = CALENDAR_CATEGORY_META[ev.category];
                          return (
                            <button
                              key={ev.id}
                              type="button"
                              data-testid={`calendar-event-chip-${ev.id}`}
                              data-event-category={ev.category}
                              data-employee-id={ev.employeeId || ''}
                              onClick={(e) => handleEventClick(ev, e)}
                              className={`w-full text-left px-1.5 py-1 rounded-md border text-[11px] leading-tight font-medium truncate transition-colors flex items-center gap-1 ${meta.chipClass}`}
                              title={`${ev.emoji} ${ev.title} (${ev.categoryLabel})`}
                            >
                              <span className="shrink-0">{ev.emoji}</span>
                              <span className="truncate font-semibold">{ev.title}</span>
                              {!ev.allDay && ev.startTime && (
                                <span className="text-[9px] font-mono opacity-75 ml-auto shrink-0">
                                  {ev.startTime}
                                </span>
                              )}
                            </button>
                          );
                        })}

                        {remainingCount > 0 && (
                          <button
                            type="button"
                            data-testid={`calendar-more-${cellIso}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setOverflowDateIso(cellIso);
                            }}
                            className="w-full text-left px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline"
                          >
                            +{remainingCount} more
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* VIEW 2: WEEK VIEW (Monday -> Sunday with All-Day row + Hourly Grid) */}
      {/* =================================================================== */}
      {viewMode === 'week' && (
        <div
          data-testid="calendar-week-view"
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden"
        >
          <div className="overflow-x-auto">
            <div className="min-w-[780px]">
              {/* Day Column Headers */}
              <div className="grid grid-cols-[72px_repeat(7,minmax(0,1fr))] border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50">
                <div className="p-2 text-[10px] font-mono font-semibold text-slate-400 flex items-end justify-center border-r border-slate-200 dark:border-slate-800">
                  GMT+5:30
                </div>
                {weekDates.map((d, idx) => {
                  const iso = toIsoDate(d);
                  const isToday = iso === todayIso;
                  return (
                    <button
                      key={iso}
                      type="button"
                      onClick={() => {
                        setAnchorDate(new Date(d));
                        setViewMode('day');
                      }}
                      className={`py-2.5 px-2 text-center border-r last:border-r-0 border-slate-200/80 dark:border-slate-800 hover:bg-slate-100/70 dark:hover:bg-slate-800 transition-colors ${
                        isToday ? 'bg-emerald-50/60 dark:bg-emerald-950/30' : ''
                      }`}
                    >
                      <div className="text-[10px] font-bold tracking-wider text-slate-500 dark:text-slate-400">
                        {WEEKDAY_HEADERS[idx]}
                      </div>
                      <div
                        className={`mt-1 mx-auto w-7 h-7 rounded-full text-xs font-mono font-bold flex items-center justify-center ${
                          isToday
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {d.getDate()}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* All-Day Events Row (Birthdays, Holidays, Festivals, All-day Company Events) */}
              <div className="grid grid-cols-[72px_repeat(7,minmax(0,1fr))] border-b border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-900/60">
                <div className="p-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center justify-center border-r border-slate-200 dark:border-slate-800">
                  All Day
                </div>
                {weekDates.map((d) => {
                  const iso = toIsoDate(d);
                  const allDayEvs = (eventsByDate.get(iso) || []).filter((e) => e.allDay);
                  return (
                    <div
                      key={`allday-${iso}`}
                      onClick={() => openAddEventForDate(iso)}
                      className="p-1.5 min-h-[54px] border-r last:border-r-0 border-slate-200/80 dark:border-slate-800 space-y-1"
                    >
                      {allDayEvs.map((ev) => {
                        const meta = CALENDAR_CATEGORY_META[ev.category];
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={(e) => handleEventClick(ev, e)}
                            className={`w-full text-left px-1.5 py-1 rounded border text-[11px] font-semibold truncate flex items-center gap-1 ${meta.chipClass}`}
                          >
                            <span>{ev.emoji}</span>
                            <span className="truncate">{ev.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>

              {/* Hourly Schedule Grid */}
              <div className="max-h-[520px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                {TIMELINE_HOURS.map((hour) => (
                  <div
                    key={hour}
                    className="grid grid-cols-[72px_repeat(7,minmax(0,1fr))] min-h-[52px]"
                  >
                    <div className="px-2 py-1.5 text-[10px] font-mono text-slate-400 text-right border-r border-slate-200 dark:border-slate-800">
                      {formatHourLabel(hour)}
                    </div>
                    {weekDates.map((d) => {
                      const iso = toIsoDate(d);
                      const slotEvents = (eventsByDate.get(iso) || []).filter((ev) => {
                        if (ev.allDay) return false;
                        const evHour = parseHourFromTime(ev.startTime);
                        return evHour === hour;
                      });
                      return (
                        <div
                          key={`${iso}-${hour}`}
                          onClick={() => canManageCalendarEvents && openAddEventForDate(iso, hour)}
                          className={`p-1 border-r last:border-r-0 border-slate-100 dark:border-slate-800/80 space-y-1 ${
                            canManageCalendarEvents
                              ? 'cursor-pointer hover:bg-slate-50/80 dark:hover:bg-slate-800/30'
                              : ''
                          }`}
                        >
                          {slotEvents.map((ev) => {
                            const meta = CALENDAR_CATEGORY_META[ev.category];
                            return (
                              <button
                                key={ev.id}
                                type="button"
                                onClick={(e) => handleEventClick(ev, e)}
                                className={`w-full text-left px-1.5 py-1 rounded border text-[10px] font-semibold leading-tight ${meta.chipClass}`}
                              >
                                <div className="truncate">
                                  {ev.emoji} {ev.title}
                                </div>
                                {ev.startTime && (
                                  <div className="text-[9px] font-mono opacity-80">
                                    {formatTime12h(ev.startTime)}
                                    {ev.endTime ? ` – ${formatTime12h(ev.endTime)}` : ''}
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* VIEW 3: DAY VIEW (Detailed Date Header + All-Day + Hourly Timeline) */}
      {/* =================================================================== */}
      {viewMode === 'day' && (
        <div
          data-testid="calendar-day-view"
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden"
        >
          {/* Day Banner */}
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                {formatFullHumanDate(dayIso)}
              </span>
              {dayIso === todayIso && (
                <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold">
                  Today
                </span>
              )}
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono">
              {dayEvents.length} event{dayEvents.length === 1 ? '' : 's'}
            </span>
          </div>

          {/* All Day Section */}
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-900/50 space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              All Day
            </div>
            {dayAllDayEvents.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No all-day events scheduled for this date.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {dayAllDayEvents.map((ev) => {
                  const meta = CALENDAR_CATEGORY_META[ev.category];
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={(e) => handleEventClick(ev, e)}
                      className={`text-left p-3 rounded-xl border transition-colors flex items-start justify-between gap-3 ${meta.chipClass}`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold flex items-center gap-1.5">
                          <span>{ev.emoji}</span>
                          <span className="truncate">{ev.title}</span>
                          <span className="text-[10px] font-normal opacity-80">
                            — {ev.categoryLabel}
                          </span>
                        </div>
                        <div className="text-[11px] opacity-80 mt-0.5 truncate">
                          {ev.locationLabel}
                          {ev.employeeId ? ` · ${ev.employeeId}` : ''}
                        </div>
                      </div>
                      <span className="text-[10px] font-mono font-semibold opacity-75 shrink-0">
                        All Day
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Hourly Schedule */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[520px] overflow-y-auto">
            {TIMELINE_HOURS.map((hour) => {
              const hourEvents = dayTimedEvents.filter(
                (ev) => parseHourFromTime(ev.startTime) === hour
              );
              return (
                <div
                  key={hour}
                  onClick={() => canManageCalendarEvents && openAddEventForDate(dayIso, hour)}
                  className={`grid grid-cols-[88px_1fr] min-h-[54px] ${
                    canManageCalendarEvents
                      ? 'cursor-pointer hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                      : ''
                  }`}
                >
                  <div className="px-3 py-2 text-[11px] font-mono text-slate-400 text-right border-r border-slate-200/80 dark:border-slate-800">
                    {formatHourLabel(hour)}
                  </div>
                  <div className="p-2 space-y-1.5">
                    {hourEvents.map((ev) => {
                      const meta = CALENDAR_CATEGORY_META[ev.category];
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={(e) => handleEventClick(ev, e)}
                          className={`w-full text-left px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2 ${meta.chipClass}`}
                        >
                          <div className="min-w-0">
                            <div className="font-bold truncate">
                              {ev.emoji} {ev.title}
                            </div>
                            <div className="text-[11px] opacity-80 truncate">
                              {ev.subtitle || ev.description}
                            </div>
                          </div>
                          <span className="text-[10px] font-mono shrink-0">
                            {formatTime12h(ev.startTime)}
                            {ev.endTime ? ` – ${formatTime12h(ev.endTime)}` : ''}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* VIEW 4: AGENDA VIEW (Chronological Upcoming Events List)            */}
      {/* =================================================================== */}
      {viewMode === 'agenda' && (
        <div
          data-testid="calendar-agenda-view"
          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden"
        >
          {agendaGroups.length === 0 ? (
            <div className="py-14 px-6 text-center space-y-2">
              <CalendarIcon className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                No upcoming events in this range
              </p>
              <p className="text-xs text-slate-400">
                Try adjusting your filters or navigating to the next period.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
              {agendaGroups.map((group) => {
                const isToday = group.dateIso === todayIso;
                return (
                  <div key={group.dateIso} className="p-4 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-bold ${
                          isToday
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        {formatShortDateHeading(group.dateIso, todayIso, tomorrowIso)}
                      </span>
                      {isToday && (
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      )}
                    </div>

                    <div className="space-y-2">
                      {group.events.map((ev) => {
                        const meta = CALENDAR_CATEGORY_META[ev.category];
                        return (
                          <button
                            key={ev.id}
                            type="button"
                            onClick={(e) => handleEventClick(ev, e)}
                            className="w-full text-left p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 hover:border-emerald-300 dark:hover:border-emerald-700 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div className="flex items-start gap-3 min-w-0">
                              <span className="text-base leading-none mt-0.5 shrink-0">
                                {ev.emoji}
                              </span>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                                    {ev.title}
                                  </span>
                                  <span
                                    className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${meta.badgeClass}`}
                                  >
                                    {ev.categoryLabel}
                                  </span>
                                  {ev.employeeId && (
                                    <span className="font-mono text-[10px] text-slate-400">
                                      {ev.employeeId}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                  {ev.locationLabel}
                                  {ev.department && ev.department !== 'All'
                                    ? ` · ${ev.department}`
                                    : ''}
                                </div>
                              </div>
                            </div>

                            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                              {ev.allDay
                                ? 'All Day'
                                : `${formatTime12h(ev.startTime)}${
                                    ev.endTime ? ` – ${formatTime12h(ev.endTime)}` : ''
                                  }`}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* DAY OVERFLOW MODAL ("+N more" click)                                */}
      {/* =================================================================== */}
      {overflowDateIso && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setOverflowDateIso(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Events on ${overflowDateIso}`}
            data-testid="calendar-day-overflow-modal"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  {formatFullHumanDate(overflowDateIso)}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {overflowEvents.length} scheduled event{overflowEvents.length === 1 ? '' : 's'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOverflowDateIso(null)}
                aria-label="Close day events modal"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 max-h-[60vh] overflow-y-auto space-y-2">
              {overflowEvents.map((ev) => {
                const meta = CALENDAR_CATEGORY_META[ev.category];
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={(e) => handleEventClick(ev, e)}
                    className={`w-full text-left p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${meta.chipClass}`}
                  >
                    <div className="min-w-0">
                      <div className="font-bold truncate">
                        {ev.emoji} {ev.title}
                      </div>
                      <div className="text-[10px] opacity-80">
                        {ev.categoryLabel} · {ev.locationLabel}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono shrink-0">
                      {ev.allDay ? 'All Day' : formatTime12h(ev.startTime)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* HOLIDAY / FESTIVAL / COMPANY EVENT DETAIL MODAL                     */}
      {/* =================================================================== */}
      {selectedDetailEvent && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setSelectedDetailEvent(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={selectedDetailEvent.title}
            data-testid="calendar-event-detail-modal"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-lg shrink-0">
                  {selectedDetailEvent.emoji}
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                    {selectedDetailEvent.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                    <span
                      className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                        CALENDAR_CATEGORY_META[selectedDetailEvent.category].badgeClass
                      }`}
                    >
                      {selectedDetailEvent.holidayTypeLabel || selectedDetailEvent.categoryLabel}
                    </span>
                    {selectedDetailEvent.holidayStatus && (
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                          selectedDetailEvent.holidayStatus === 'Observed'
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                            : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                        }`}
                      >
                        {selectedDetailEvent.holidayStatus}
                      </span>
                    )}
                    <span className="text-[10px] font-mono text-slate-400">
                      {selectedDetailEvent.holidayId ||
                        selectedDetailEvent.festivalId ||
                        selectedDetailEvent.eventId}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetailEvent(null)}
                aria-label="Close event details"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                    <CalendarIcon className="w-3 h-3" />
                    Date
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-white mt-1">
                    {formatFullHumanDate(selectedDetailEvent.date)}
                    {selectedDetailEvent.endDate &&
                      selectedDetailEvent.endDate !== selectedDetailEvent.date && (
                        <span className="block text-[11px] font-normal text-slate-500">
                          to {formatFullHumanDate(selectedDetailEvent.endDate)}
                        </span>
                      )}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    Schedule
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-white mt-1">
                    {selectedDetailEvent.allDay
                      ? 'All Day'
                      : `${formatTime12h(selectedDetailEvent.startTime)}${
                          selectedDetailEvent.endTime
                            ? ` – ${formatTime12h(selectedDetailEvent.endTime)}`
                            : ''
                        }`}
                    {selectedDetailEvent.recurringAnnual && (
                      <span className="block text-[10px] font-normal text-emerald-600 dark:text-emerald-400">
                        Annual Recurring Event
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                    <MapPin className="w-3 h-3" />
                    Applicable Branch / Location
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-white mt-1">
                    {selectedDetailEvent.locationLabel}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                    <Users className="w-3 h-3" />
                    Applicable Employees
                  </div>
                  <div className="font-semibold text-slate-900 dark:text-white mt-1">
                    {selectedDetailEvent.applicableEmployees || 'All Employees'}
                  </div>
                </div>
              </div>

              {selectedDetailEvent.department && selectedDetailEvent.department !== 'All' && (
                <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    Department: <strong>{selectedDetailEvent.department}</strong>
                  </span>
                </div>
              )}

              <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1 flex items-center gap-1">
                  <FileText className="w-3 h-3" />
                  Description
                </div>
                <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
                  {selectedDetailEvent.description}
                </p>
                {selectedDetailEvent.remarks && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <strong>Remarks:</strong> {selectedDetailEvent.remarks}
                  </p>
                )}
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {canManageCalendarEvents &&
                  onOpenEditHoliday &&
                  (selectedDetailEvent.holidayId || selectedDetailEvent.festivalId) && (
                    <button
                      type="button"
                      data-testid="calendar-edit-holiday-btn"
                      onClick={() => {
                        const targetId =
                          selectedDetailEvent.holidayId || selectedDetailEvent.festivalId;
                        setSelectedDetailEvent(null);
                        if (targetId) onOpenEditHoliday(targetId);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                  )}
                {canDeleteCalendarEvents &&
                  (selectedDetailEvent.eventId ||
                    selectedDetailEvent.holidayId ||
                    selectedDetailEvent.festivalId) && (
                    <button
                      type="button"
                      data-testid="calendar-delete-event-btn"
                      onClick={handleDeleteDetailEvent}
                      className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedDetailEvent(null)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* ADD EVENT MODAL (RBAC-Gated: HR / Admin / Super Admin ONLY)         */}
      {/* =================================================================== */}
      {addEventModalOpen && canManageCalendarEvents && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setAddEventModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add Calendar Event"
            data-testid="calendar-add-event-modal"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Add Calendar Event</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Employee birthdays are generated automatically from Employee Master.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddEventModalOpen(false)}
                aria-label="Close add event modal"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateEventSubmit} className="p-5 overflow-y-auto space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Event Type *
                  </label>
                  <select
                    data-testid="add-event-kind"
                    value={formKind}
                    onChange={(e) => {
                      const next = e.target.value as CreatableEventKind;
                      setFormKind(next);
                      if (next !== 'Company Event') setFormAllDay(true);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="Company Event">📌 Company Event</option>
                    <option value="Company Holiday">🏢 Company Holiday</option>
                    <option value="Optional Holiday">📅 Optional Holiday</option>
                    <option value="Festival">🪔 Festival</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Event Name *
                  </label>
                  <input
                    type="text"
                    data-testid="add-event-name"
                    value={formName}
                    onChange={(e) => {
                      setFormName(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder={
                      formKind === 'Company Event'
                        ? 'e.g., Q4 Safety & Engineering Townhall'
                        : 'e.g., Regional Cultural Festival'
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    {formKind === 'Company Event' ? 'Start Date *' : 'Date *'}
                  </label>
                  <input
                    type="date"
                    data-testid="add-event-start-date"
                    value={formStartDate}
                    onChange={(e) => {
                      setFormStartDate(e.target.value);
                      if (formEndDate < e.target.value) setFormEndDate(e.target.value);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                {formKind === 'Company Event' ? (
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      End Date
                    </label>
                    <input
                      type="date"
                      data-testid="add-event-end-date"
                      value={formEndDate}
                      min={formStartDate}
                      onChange={(e) => setFormEndDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                    />
                  </div>
                ) : (
                  <div className="flex items-end pb-2">
                    <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formRecurringAnnual}
                        onChange={(e) => setFormRecurringAnnual(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span className="font-medium">Recur annually on this date</span>
                    </label>
                  </div>
                )}
              </div>

              {formKind === 'Company Event' && (
                <div className="space-y-2.5">
                  <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="add-event-all-day"
                      checked={formAllDay}
                      onChange={(e) => setFormAllDay(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span className="font-semibold">All Day Event</span>
                  </label>

                  {!formAllDay && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Start Time
                        </label>
                        <input
                          type="time"
                          data-testid="add-event-start-time"
                          value={formStartTime}
                          onChange={(e) => setFormStartTime(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          End Time
                        </label>
                        <input
                          type="time"
                          data-testid="add-event-end-time"
                          value={formEndTime}
                          onChange={(e) => setFormEndTime(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Applicable Branch
                  </label>
                  <select
                    value={formBranch}
                    onChange={(e) => setFormBranch(e.target.value as BranchLocation | 'all')}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {(Object.keys(BRANCH_LABELS) as (BranchLocation | 'all')[]).map((bKey) => (
                      <option key={bKey} value={bKey}>
                        {BRANCH_LABELS[bKey]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Department
                  </label>
                  <select
                    value={formDepartment}
                    onChange={(e) => setFormDepartment(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="All">All Departments</option>
                    {departments.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {formKind === 'Company Event' && (
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      Location / Venue
                    </label>
                    <input
                      type="text"
                      data-testid="add-event-location"
                      value={formLocation}
                      onChange={(e) => setFormLocation(e.target.value)}
                      placeholder="Conference Hall / All Branches"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                )}

                <div className={formKind === 'Company Event' ? '' : 'sm:col-span-2'}>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Applicable Employees
                  </label>
                  <input
                    type="text"
                    value={formApplicableEmployees}
                    onChange={(e) => setFormApplicableEmployees(e.target.value)}
                    placeholder="All Employees / Engineering & Field Staff"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  data-testid="add-event-description"
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Provide details about this calendar event..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white resize-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Remarks (Optional)
                </label>
                <input
                  type="text"
                  value={formRemarks}
                  onChange={(e) => setFormRemarks(e.target.value)}
                  placeholder="Optional administrative remarks"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              {formError && (
                <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAddEventModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="add-event-submit-btn"
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center gap-1.5 shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Save Event</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
