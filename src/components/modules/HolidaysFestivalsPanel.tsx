import React, { useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { HolidayItem, HolidayType } from '../../types/attendance';
import { BranchLocation } from '../../types/hrms';
import { BRANCH_LABELS, getCalendarBranchLabel, toIsoDate } from '../../utils/companyCalendarUtils';
import {
  CalendarDays,
  Plus,
  Search,
  Pencil,
  Trash2,
  RotateCcw,
  Sparkles,
  Flag,
  Building2,
  CheckCircle2,
  Clock,
  X,
} from 'lucide-react';

interface HolidaysFestivalsPanelProps {
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onAddHoliday: () => void;
  onEditHoliday: (holiday: HolidayItem) => void;
  onDeleteHoliday: (holiday: HolidayItem) => void;
}

const HOLIDAY_TYPES: HolidayType[] = [
  'National Holiday',
  'Festival Holiday',
  'Company Holiday',
  'Restricted Holiday',
  'Optional Holiday',
  'Branch-specific Holiday',
];

function getHolidayTypeBadgeClass(type: HolidayType): string {
  switch (type) {
    case 'National Holiday':
      return 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
    case 'Festival Holiday':
      return 'bg-amber-50 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800';
    case 'Company Holiday':
      return 'bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800';
    case 'Restricted Holiday':
    case 'Optional Holiday':
      return 'bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800';
    case 'Branch-specific Holiday':
      return 'bg-sky-50 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800';
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
  }
}

function resolveHolidayStatus(hol: HolidayItem, todayIso: string): 'Observed' | 'Upcoming' {
  if (hol.status === 'Observed' || hol.status === 'Upcoming') return hol.status;
  return hol.date < todayIso ? 'Observed' : 'Upcoming';
}

function formatHolidayDisplayDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatHolidayWeekday(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-IN', { weekday: 'long' });
}

export const HolidaysFestivalsPanel: React.FC<HolidaysFestivalsPanelProps> = ({
  canCreate,
  canEdit,
  canDelete,
  onAddHoliday,
  onEditHoliday,
  onDeleteHoliday,
}) => {
  const { holidays } = useHRMS();

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<HolidayType | 'all'>('all');
  const [branchFilter, setBranchFilter] = useState<BranchLocation | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Observed' | 'Upcoming'>('all');

  const todayIso = useMemo(() => toIsoDate(new Date()), []);

  const activeHolidays = useMemo(
    () =>
      holidays
        .filter((h) => h.status !== 'Inactive')
        .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name)),
    [holidays]
  );

  const stats = useMemo(() => {
    let national = 0;
    let festivals = 0;
    let upcoming = 0;
    activeHolidays.forEach((h) => {
      if (h.holidayType === 'National Holiday') national++;
      if (h.holidayType === 'Festival Holiday') festivals++;
      if (resolveHolidayStatus(h, todayIso) === 'Upcoming') upcoming++;
    });
    return {
      total: activeHolidays.length,
      national,
      festivals,
      upcoming,
    };
  }, [activeHolidays, todayIso]);

  const filteredHolidays = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeHolidays.filter((hol) => {
      if (typeFilter !== 'all' && hol.holidayType !== typeFilter) return false;
      if (branchFilter !== 'all' && hol.branch !== 'all' && hol.branch !== branchFilter) {
        return false;
      }
      const computedStatus = resolveHolidayStatus(hol, todayIso);
      if (statusFilter !== 'all' && computedStatus !== statusFilter) return false;
      if (q) {
        const branchLabel = getCalendarBranchLabel(hol.branch);
        const haystack = [
          hol.name,
          hol.id,
          hol.date,
          hol.holidayType,
          branchLabel,
          hol.description || '',
          hol.remarks || '',
          hol.applicableEmployees || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [activeHolidays, searchQuery, typeFilter, branchFilter, statusFilter, todayIso]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    typeFilter !== 'all' ||
    branchFilter !== 'all' ||
    statusFilter !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setTypeFilter('all');
    setBranchFilter('all');
    setStatusFilter('all');
  };

  return (
    <div className="space-y-4" data-testid="holidays-festivals-panel">
      {/* Compact KPI Summary Cards (Matching ZKC HRMS Card Style) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">Total Holidays</span>
            <CalendarDays className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div
            data-testid="holidays-kpi-total"
            className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1"
          >
            {stats.total}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Active company &amp; public calendar</div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">National Holidays</span>
            <Flag className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">
            {stats.national}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Mandatory India gazetted days</div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">Festivals</span>
            <Sparkles className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">
            {stats.festivals}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Cultural &amp; regional festivals</div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium">Upcoming Holidays</span>
            <Clock className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1">
            {stats.upcoming}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">Remaining scheduled holidays</div>
        </div>
      </div>

      {/* Toolbar: Search, Holiday Type Filter, Branch Filter, Status Filter + Add Holiday */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Holidays &amp; Festivals Directory</span>
              <span className="text-xs font-mono font-normal text-slate-400">
                ({filteredHolidays.length} of {activeHolidays.length})
              </span>
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Centralized India holiday &amp; festival register synced automatically with Company Calendar and Attendance
            </p>
          </div>

          {canCreate && (
            <button
              type="button"
              data-testid="holidays-add-btn"
              onClick={onAddHoliday}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors self-start lg:self-auto"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Holiday</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          {/* Search */}
          <div className="relative lg:col-span-2">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              data-testid="holidays-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search holiday, festival, date, branch..."
              aria-label="Search holidays and festivals"
              className="w-full pl-8 pr-7 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear holiday search"
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Holiday Type Filter */}
          <select
            data-testid="holidays-type-filter"
            aria-label="Filter by holiday type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as HolidayType | 'all')}
            className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          >
            <option value="all">All Holiday Types</option>
            {HOLIDAY_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          {/* Branch Filter */}
          <select
            data-testid="holidays-branch-filter"
            aria-label="Filter by branch"
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value as BranchLocation | 'all')}
            className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          >
            {(Object.keys(BRANCH_LABELS) as (BranchLocation | 'all')[]).map((bKey) => (
              <option key={bKey} value={bKey}>
                {BRANCH_LABELS[bKey]}
              </option>
            ))}
          </select>

          {/* Status Filter + Reset */}
          <div className="flex items-center gap-2">
            <select
              data-testid="holidays-status-filter"
              aria-label="Filter by holiday status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | 'Observed' | 'Upcoming')
              }
              className="flex-1 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
            >
              <option value="all">All Statuses</option>
              <option value="Upcoming">Upcoming</option>
              <option value="Observed">Observed</option>
            </select>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                title="Reset filters"
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Consolidated Holiday & Festival Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse" data-testid="holidays-table">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/60 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4">Holiday</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Day</th>
                <th className="py-3 px-4">Branch</th>
                <th className="py-3 px-4">Holiday Type</th>
                <th className="py-3 px-4">Status</th>
                {(canEdit || canDelete) && <th className="py-3 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
              {filteredHolidays.length === 0 ? (
                <tr>
                  <td
                    colSpan={canEdit || canDelete ? 7 : 6}
                    className="py-10 px-4 text-center text-slate-500 dark:text-slate-400"
                  >
                    No holidays or festivals match your current filter criteria.
                  </td>
                </tr>
              ) : (
                filteredHolidays.map((hol) => {
                  const status = resolveHolidayStatus(hol, todayIso);
                  const branchLabel = getCalendarBranchLabel(hol.branch);
                  return (
                    <tr
                      key={hol.id}
                      data-testid={`holiday-row-${hol.id}`}
                      data-holiday-name={hol.name}
                      data-holiday-date={hol.date}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors"
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                          <span>{hol.name}</span>
                          {hol.recurringAnnual && (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                              Annual
                            </span>
                          )}
                        </div>
                        {hol.description && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                            {hol.description}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap font-mono font-semibold text-slate-700 dark:text-slate-200">
                        {formatHolidayDisplayDate(hol.date)}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {formatHolidayWeekday(hol.date)}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700">
                          <Building2 className="w-3 h-3 text-slate-400" />
                          <span>{branchLabel}</span>
                        </span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-md border ${getHolidayTypeBadgeClass(
                            hol.holidayType
                          )}`}
                        >
                          {hol.holidayType}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {status === 'Observed' ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            <CheckCircle2 className="w-3 h-3 text-slate-500" />
                            <span>Observed</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                            <Clock className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                            <span>Upcoming</span>
                          </span>
                        )}
                      </td>

                      {(canEdit || canDelete) && (
                        <td className="py-3.5 px-4 whitespace-nowrap text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {canEdit && (
                              <button
                                type="button"
                                data-testid={`holiday-edit-btn-${hol.id}`}
                                onClick={() => onEditHoliday(hol)}
                                title={`Edit ${hol.name}`}
                                aria-label={`Edit ${hol.name}`}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 dark:hover:bg-emerald-950/60 dark:hover:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                              >
                                <Pencil className="w-3 h-3" />
                                <span>Edit</span>
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                data-testid={`holiday-delete-btn-${hol.id}`}
                                onClick={() => onDeleteHoliday(hol)}
                                title={`Delete ${hol.name}`}
                                aria-label={`Delete ${hol.name}`}
                                className="px-2.5 py-1 rounded-lg border border-rose-200 dark:border-rose-800/80 bg-white dark:bg-slate-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                              >
                                <Trash2 className="w-3 h-3" />
                                <span>Delete</span>
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
