import React, { useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import { ShiftDefinition, WeeklyOffRule } from '../../types/attendance';
import { BranchLocation } from '../../types/hrms';
import { formatTimeDisplay12h, getApplicableShift } from '../../utils/attendanceEngine';
import {
  DEFAULT_PRIMARY_BRANCH_ID,
  getActiveCanonicalBranches,
  getBranchNameById,
} from '../../utils/branchMaster';
import {
  CalendarRange,
  Clock,
  Edit3,
  Plus,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide-react';

function formatWeeklyOffShort(rule: WeeklyOffRule): string {
  if (rule === 'Saturday & Sunday') return 'Sat & Sun';
  if (rule === 'Alternate Saturday & Sunday') return 'Alt Sat & Sun';
  return rule;
}

export const ShiftsHolidaysModule: React.FC = () => {
  const {
    shifts,
    shiftAssignments,
    employees,
    branches,
    createShift,
    updateShift,
    assignShift,
    setActiveModule,
  } = useHRMS();

  const { can, effectiveRole, dataScope, scopedEmployees, scopedBranches, isEmployeeInScope } = useRbac();
  const selectableBranches = useMemo(
    () => (scopedBranches.length > 0 ? scopedBranches : getActiveCanonicalBranches(branches)),
    [scopedBranches, branches]
  );
  const canViewModule = can('shifts_holidays', 'view');
  const canCreate = can('shifts_holidays', 'create');
  const canEdit = can('shifts_holidays', 'edit') || can('shifts_holidays', 'manage');

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
  const availableEmployees = useMemo(
    () => (dataScope === 'self' || dataScope === 'team' ? scopedEmployees : employees),
    [dataScope, scopedEmployees, employees]
  );
  const departments = useMemo(
    () => Array.from(new Set(availableEmployees.map((e) => e.department))),
    [availableEmployees]
  );

  const [activeTab, setActiveTab] = useState<'shifts' | 'assignments'>('shifts');

  // Shifts Filter State
  const [shiftSearch, setShiftSearch] = useState('');
  const [shiftDeptFilter, setShiftDeptFilter] = useState('all');
  const [shiftBranchFilter, setShiftBranchFilter] = useState('all');

  // Shift Assignments Filter State
  const [assignSearch, setAssignSearch] = useState('');
  const [assignDeptFilter, setAssignDeptFilter] = useState('all');
  const [assignShiftFilter, setAssignShiftFilter] = useState('all');

  // Shift Create / Edit Modal
  const [isShiftModalOpen, setIsShiftModalOpen] = useState(false);
  const [editingShiftId, setEditingShiftId] = useState<string | null>(null);
  const [shiftCode, setShiftCode] = useState('GEN-NEW');
  const [shiftName, setShiftName] = useState('');
  const [startTime, setStartTime] = useState('09:30');
  const [endTime, setEndTime] = useState('18:30');
  const [graceMinutes, setGraceMinutes] = useState(15);
  const [breakMinutes, setBreakMinutes] = useState(60);
  const [minHours, setMinHours] = useState(8);
  const [otThreshold, setOtThreshold] = useState(30);
  const [otMultiplier, setOtMultiplier] = useState(1.5);
  const [weeklyOffRule, setWeeklyOffRule] = useState<WeeklyOffRule>('Sunday');
  const [shiftBranch, setShiftBranch] = useState<BranchLocation | 'all'>('all');
  const [shiftDept, setShiftDept] = useState('All');

  // Shift Assignment Modal
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [assignScope, setAssignScope] = useState<
    'Individual' | 'Department' | 'Branch' | 'Employee Group'
  >('Individual');
  const [assignTarget, setAssignTarget] = useState(availableEmployees[0]?.id || '');
  const [assignShiftId, setAssignShiftId] = useState(shifts[0]?.id || '');
  const [effectiveFrom, setEffectiveFrom] = useState(todayStr);
  const [assignRemarks, setAssignRemarks] = useState('');

  // Open Shift Modals
  const openCreateShift = () => {
    setEditingShiftId(null);
    setShiftCode(`SHF-${shifts.length + 1}`);
    setShiftName('');
    setStartTime('09:30');
    setEndTime('18:30');
    setGraceMinutes(15);
    setBreakMinutes(60);
    setMinHours(8);
    setOtThreshold(30);
    setOtMultiplier(1.5);
    setWeeklyOffRule('Sunday');
    setShiftBranch('all');
    setShiftDept('All');
    setIsShiftModalOpen(true);
  };

  const openEditShift = (s: ShiftDefinition) => {
    setEditingShiftId(s.id);
    setShiftCode(s.code);
    setShiftName(s.name);
    setStartTime(s.startTime);
    setEndTime(s.endTime);
    setGraceMinutes(s.gracePeriodMinutes);
    setBreakMinutes(s.breakDurationMinutes);
    setMinHours(s.minWorkingHours);
    setOtThreshold(s.overtimeThresholdMinutes);
    setOtMultiplier(s.overtimeMultiplier);
    setWeeklyOffRule(s.weeklyOffRule);
    setShiftBranch(s.applicableBranch);
    setShiftDept(s.applicableDepartment);
    setIsShiftModalOpen(true);
  };

  const handleSaveShift = (e: React.FormEvent) => {
    e.preventDefault();
    if (!shiftName.trim()) return;
    const payload = {
      code: shiftCode.trim() || `SHF-${shifts.length + 1}`,
      name: shiftName.trim(),
      startTime,
      endTime,
      gracePeriodMinutes: Number(graceMinutes),
      breakDurationMinutes: Number(breakMinutes),
      minWorkingHours: Number(minHours),
      overtimeThresholdMinutes: Number(otThreshold),
      overtimeMultiplier: Number(otMultiplier),
      weeklyOffRule,
      applicableBranch: shiftBranch,
      applicableDepartment: shiftDept,
      isActive: true,
    };

    if (editingShiftId) {
      updateShift(editingShiftId, payload);
    } else {
      createShift(payload);
    }
    setIsShiftModalOpen(false);
  };

  // Open Assignment Modal
  const openAssignModal = (empId?: string, currentShiftId?: string) => {
    setAssignScope('Individual');
    setAssignTarget(empId || availableEmployees[0]?.id || '');
    setAssignShiftId(currentShiftId || shifts[0]?.id || '');
    setEffectiveFrom(todayStr);
    setAssignRemarks('');
    setIsAssignModalOpen(true);
  };

  const handleAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTarget || !assignShiftId || !effectiveFrom) return;
    assignShift({
      scope: assignScope,
      targetValue: assignTarget,
      shiftId: assignShiftId,
      effectiveFrom,
      remarks: assignRemarks.trim() || undefined,
    });
    setAssignRemarks('');
    setIsAssignModalOpen(false);
  };

  // Filtered Shifts
  const filteredShifts = useMemo(() => {
    return shifts.filter((s) => {
      if (shiftDeptFilter !== 'all' && s.applicableDepartment !== shiftDeptFilter) return false;
      if (
        shiftBranchFilter !== 'all' &&
        s.applicableBranch !== 'all' &&
        s.applicableBranch !== shiftBranchFilter
      ) {
        return false;
      }
      if (shiftSearch.trim()) {
        const q = shiftSearch.toLowerCase();
        const hit =
          s.name.toLowerCase().includes(q) ||
          s.code.toLowerCase().includes(q) ||
          s.applicableDepartment.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [shifts, shiftSearch, shiftDeptFilter, shiftBranchFilter]);

  // Computed Employee Shift Assignment Rows
  const assignmentRows = useMemo(() => {
    return employees
      .filter((emp) =>
        dataScope === 'self' || dataScope === 'team' ? isEmployeeInScope(emp.id, emp.fullName) : true
      )
      .map((emp) => {
        const activeShift = getApplicableShift(emp.id, todayStr, employees, shifts, shiftAssignments);
        const latestAssignment = shiftAssignments
          .filter((a) => a.employeeId === emp.id && a.effectiveFrom <= todayStr)
          .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];

        return {
          emp,
          activeShift,
          effectiveFrom: latestAssignment?.effectiveFrom || emp.dateOfJoining,
          status: emp.status === 'Active' || emp.status === 'Probation' ? 'Active' : emp.status,
        };
      })
      .filter(({ emp, activeShift }) => {
        if (assignDeptFilter !== 'all' && emp.department !== assignDeptFilter) return false;
        if (assignShiftFilter !== 'all' && activeShift.id !== assignShiftFilter) return false;
        if (assignSearch.trim()) {
          const q = assignSearch.toLowerCase();
          const hit =
            emp.fullName.toLowerCase().includes(q) ||
            emp.employeeCode.toLowerCase().includes(q) ||
            emp.department.toLowerCase().includes(q) ||
            activeShift.name.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      });
  }, [employees, shifts, shiftAssignments, todayStr, assignSearch, assignDeptFilter, assignShiftFilter, dataScope, isEmployeeInScope]);

  if (!canViewModule) {
    return (
      <AccessDeniedView
        attemptedPath="/shifts-holidays"
        userRoleLabel={effectiveRole.replace(/_/g, ' ')}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Simple Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <CalendarRange className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            Shifts &amp; Holidays
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Manage employee shifts, weekly offs, and shift assignments.
          </p>
        </div>

        {canCreate && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openCreateShift}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium shadow-xs transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              New Shift
            </button>
          </div>
        )}
      </div>

      {/* Shift Management Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 text-xs overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab('shifts')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 transition-colors ${
            activeTab === 'shifts'
              ? 'bg-blue-600 text-white'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          Shifts
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('assignments')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 transition-colors ${
            activeTab === 'assignments'
              ? 'bg-blue-600 text-white'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Users className="w-3.5 h-3.5" />
          Shift Assignments
        </button>
      </div>

      {/* TAB 1: SHIFTS */}
      {activeTab === 'shifts' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
          <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative min-w-52 flex-1 max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={shiftSearch}
                  onChange={(e) => setShiftSearch(e.target.value)}
                  placeholder="Search shift..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <select
                value={shiftDeptFilter}
                onChange={(e) => setShiftDeptFilter(e.target.value)}
                aria-label="Filter by department"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="all">All Departments</option>
                <option value="All">All (Company-wide)</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <select
                value={shiftBranchFilter}
                onChange={(e) => setShiftBranchFilter(e.target.value)}
                aria-label="Filter by branch"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="all">All Branches</option>
                {selectableBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            {(shiftSearch || shiftDeptFilter !== 'all' || shiftBranchFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setShiftSearch('');
                  setShiftDeptFilter('all');
                  setShiftBranchFilter('all');
                }}
                className="text-blue-600 dark:text-blue-400 font-medium hover:underline whitespace-nowrap shrink-0"
              >
                Reset
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                  <th className="py-2.5 px-4 font-semibold">Shift Name</th>
                  <th className="py-2.5 px-4 font-semibold">Department</th>
                  <th className="py-2.5 px-4 font-semibold">Working Time</th>
                  <th className="py-2.5 px-4 font-semibold">Grace Period</th>
                  <th className="py-2.5 px-4 font-semibold">Break</th>
                  <th className="py-2.5 px-4 font-semibold">Weekly Off</th>
                  <th className="py-2.5 px-4 font-semibold">Overtime</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredShifts.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-slate-500 dark:text-slate-400">
                      No shifts match the selected filters.
                    </td>
                  </tr>
                ) : (
                  filteredShifts.map((shift) => (
                    <tr
                      key={shift.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {shift.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          {shift.code} · {shift.applicableBranch === 'all' ? 'All Branches' : getBranchNameById(shift.applicableBranch, shift.applicableBranch)}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {shift.applicableDepartment}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {formatTimeDisplay12h(shift.startTime)} – {formatTimeDisplay12h(shift.endTime)}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {shift.gracePeriodMinutes} min
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {shift.breakDurationMinutes} min
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {formatWeeklyOffShort(shift.weeklyOffRule)}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {shift.overtimeMultiplier}x
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEditShift(shift)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium"
                          >
                            <Edit3 className="w-3 h-3" />
                            Edit
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: SHIFT ASSIGNMENTS */}
      {activeTab === 'assignments' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
          <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative min-w-52 flex-1 max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={assignSearch}
                  onChange={(e) => setAssignSearch(e.target.value)}
                  placeholder="Search employee or shift..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <select
                value={assignDeptFilter}
                onChange={(e) => setAssignDeptFilter(e.target.value)}
                aria-label="Filter assignments by department"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="all">All Departments</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <select
                value={assignShiftFilter}
                onChange={(e) => setAssignShiftFilter(e.target.value)}
                aria-label="Filter assignments by shift"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="all">All Shifts</option>
                {shifts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>

              {(assignSearch || assignDeptFilter !== 'all' || assignShiftFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setAssignSearch('');
                    setAssignDeptFilter('all');
                    setAssignShiftFilter('all');
                  }}
                  className="text-blue-600 dark:text-blue-400 font-medium hover:underline whitespace-nowrap shrink-0"
                >
                  Reset
                </button>
              )}
            </div>

            {canEdit && (
              <button
                type="button"
                onClick={() => openAssignModal()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Assign Shift
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                  <th className="py-2.5 px-4 font-semibold">Employee</th>
                  <th className="py-2.5 px-4 font-semibold">Department</th>
                  <th className="py-2.5 px-4 font-semibold">Shift</th>
                  <th className="py-2.5 px-4 font-semibold">Branch</th>
                  <th className="py-2.5 px-4 font-semibold">Effective From</th>
                  <th className="py-2.5 px-4 font-semibold">Status</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {assignmentRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-500 dark:text-slate-400">
                      No employee shift assignments match the selected filters.
                    </td>
                  </tr>
                ) : (
                  assignmentRows.map(({ emp, activeShift, effectiveFrom: effDate, status }) => (
                    <tr
                      key={emp.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {emp.fullName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {emp.employeeCode}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {emp.department}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {activeShift.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {formatTimeDisplay12h(activeShift.startTime)} –{' '}
                          {formatTimeDisplay12h(activeShift.endTime)}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {emp.branchName}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {effDate}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-[11px] font-medium">
                          {status}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        {canEdit && (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditShift(activeShift)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium"
                            >
                              <Edit3 className="w-3 h-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => openAssignModal(emp.id, activeShift.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-medium"
                            >
                              <RefreshCw className="w-3 h-3" />
                              Change Shift
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CREATE / EDIT SHIFT MODAL */}
      {isShiftModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden shadow-xl text-xs">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                {editingShiftId ? 'Edit Shift' : 'New Shift'}
              </h4>
              <button
                type="button"
                onClick={() => setIsShiftModalOpen(false)}
                aria-label="Close modal"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveShift} className="p-5 overflow-y-auto space-y-3.5">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Shift Code
                  </label>
                  <input
                    type="text"
                    required
                    value={shiftCode}
                    onChange={(e) => setShiftCode(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Shift Name
                  </label>
                  <input
                    type="text"
                    required
                    value={shiftName}
                    onChange={(e) => setShiftName(e.target.value)}
                    placeholder="e.g., General Shift"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    End Time
                  </label>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Grace (min)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={graceMinutes}
                    onChange={(e) => setGraceMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Break (min)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={breakMinutes}
                    onChange={(e) => setBreakMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Min Work Hrs
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={minHours}
                    onChange={(e) => setMinHours(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    OT Threshold (m)
                  </label>
                  <input
                    type="number"
                    value={otThreshold}
                    onChange={(e) => setOtThreshold(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Overtime Rate
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    value={otMultiplier}
                    onChange={(e) => setOtMultiplier(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Weekly Off
                  </label>
                  <select
                    value={weeklyOffRule}
                    onChange={(e) => setWeeklyOffRule(e.target.value as WeeklyOffRule)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Sunday">Sunday</option>
                    <option value="Saturday & Sunday">Saturday &amp; Sunday</option>
                    <option value="Alternate Saturday & Sunday">Alternate Sat &amp; Sun</option>
                    <option value="Custom">Custom</option>
                    <option value="Rotational">Rotational</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Branch
                  </label>
                  <select
                    value={shiftBranch}
                    onChange={(e) => setShiftBranch(e.target.value as BranchLocation | 'all')}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="all">All Branches</option>
                    {selectableBranches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Department
                  </label>
                  <select
                    value={shiftDept}
                    onChange={(e) => setShiftDept(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="All">All Departments</option>
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsShiftModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium"
                >
                  {editingShiftId ? 'Save Changes' : 'Create Shift'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ASSIGN / CHANGE SHIFT MODAL */}
      {isAssignModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md shadow-xl text-xs overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                Assign / Change Shift
              </h4>
              <button
                type="button"
                onClick={() => setIsAssignModalOpen(false)}
                aria-label="Close modal"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAssignSubmit} className="p-5 space-y-3.5">
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Scope
                </label>
                <select
                  value={assignScope}
                  onChange={(e) => {
                    const nextScope = e.target.value as typeof assignScope;
                    setAssignScope(nextScope);
                    if (nextScope === 'Individual') setAssignTarget(availableEmployees[0]?.id || '');
                    else if (nextScope === 'Department') setAssignTarget(departments[0] || '');
                    else if (nextScope === 'Branch') setAssignTarget(selectableBranches[0]?.id || DEFAULT_PRIMARY_BRANCH_ID);
                    else setAssignTarget('Full-time');
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="Individual">Individual Employee</option>
                  <option value="Department">Department</option>
                  <option value="Branch">Branch</option>
                  <option value="Employee Group">Employment Type</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Target
                </label>
                <select
                  value={assignTarget}
                  onChange={(e) => setAssignTarget(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {assignScope === 'Individual' &&
                    availableEmployees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.fullName} ({e.employeeCode})
                      </option>
                    ))}
                  {assignScope === 'Department' &&
                    departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  {assignScope === 'Branch' &&
                    selectableBranches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  {assignScope === 'Employee Group' && (
                    <>
                      <option value="Full-time">Full-time Staff</option>
                      <option value="Probation">Probation Staff</option>
                      <option value="Contract">Contract Staff</option>
                      <option value="All">All Employees</option>
                    </>
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Shift
                  </label>
                  <select
                    value={assignShiftId}
                    onChange={(e) => setAssignShiftId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {shifts.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Effective From
                  </label>
                  <input
                    type="date"
                    required
                    value={effectiveFrom}
                    onChange={(e) => setEffectiveFrom(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Remarks (optional)
                </label>
                <input
                  type="text"
                  value={assignRemarks}
                  onChange={(e) => setAssignRemarks(e.target.value)}
                  placeholder="Optional note..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAssignModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium"
                >
                  Save Assignment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
