import React, { useEffect, useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { LeaveRequest } from '../../types/hrms';
import { calculateLeaveDaysBreakdown, getApplicableShift } from '../../utils/attendanceEngine';
import { getBranchNameById } from '../../utils/branchMaster';
import {
  AlertTriangle,
  Ban,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  Paperclip,
  Plus,
  Search,
  Settings,
  X,
  XCircle,
} from 'lucide-react';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';

const STATUS_BADGE_MAP: Record<
  LeaveRequest['status'],
  { label: string; cls: string }
> = {
  pending: {
    label: 'Pending',
    cls: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800',
  },
  clarification: {
    label: 'Pending',
    cls: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800',
  },
  approved: {
    label: 'Approved',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-blue-800',
  },
  rejected: {
    label: 'Rejected',
    cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800',
  },
  cancelled: {
    label: 'Cancelled',
    cls: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
};

export const LeaveModule: React.FC = () => {
  const {
    activeBranch,
    leaveRequests,
    leaveBalances,
    leavePolicies,
    employees,
    shifts,
    shiftAssignments,
    holidays,
    submitLeaveRequest,
    approveLeaveDirect,
    rejectLeaveDirect,
    cancelLeaveRequest,
    updateLeavePolicy,
    setActiveModule,
  } = useHRMS();

  const {
    can,
    scopedEmployees,
    scopedBranches,
    currentEmployee,
    isEmployeeInScope,
    isOwnRecord,
    effectiveRole,
  } = useRbac();

  const canViewLeave = can('leave', 'view');
  const canCreateLeave = can('leave', 'create');
  const canApprove = can('leave', 'approve');
  const canReject = can('leave', 'reject');
  const isHRAdmin = can('leave', 'manage');

  // Single clean filter row
  const [searchQuery, setSearchQuery] = useState('');
  const [filterBranch, setFilterBranch] = useState<string>(activeBranch || 'all');
  const [filterLeaveType, setFilterLeaveType] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterDate, setFilterDate] = useState('');

  useEffect(() => {
    setFilterBranch(activeBranch || 'all');
  }, [activeBranch]);

  const accessibleEmployees = useMemo(() => {
    const base = scopedEmployees.length > 0 ? scopedEmployees : currentEmployee ? [currentEmployee] : employees;
    if (filterBranch === 'all') return base;
    return base.filter((e) => (e.branchId || e.branch) === filterBranch);
  }, [scopedEmployees, currentEmployee, employees, filterBranch]);

  const [activeTab, setActiveTab] = useState<'requests' | 'policies'>('requests');
  const [isApplyModalOpen, setIsApplyModalOpen] = useState(false);
  const [viewTargetId, setViewTargetId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<LeaveRequest | null>(null);

  // Employee selection for Leave Balance
  const [selectedEmpId, setSelectedEmpId] = useState(
    currentEmployee?.id || accessibleEmployees[0]?.id || ''
  );

  // Apply Leave Form state
  const [formEmpId, setFormEmpId] = useState(
    currentEmployee?.id || accessibleEmployees[0]?.id || ''
  );
  const [leaveType, setLeaveType] = useState<LeaveRequest['leaveType']>('Casual Leave (CL)');
  const [fromDate, setFromDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [toDate, setToDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [halfDaySession, setHalfDaySession] = useState<'First Half' | 'Second Half'>('First Half');
  const [reason, setReason] = useState('');
  const [attachmentName, setAttachmentName] = useState('');

  const selectedEmployee =
    accessibleEmployees.find((e) => e.id === selectedEmpId) ||
    currentEmployee ||
    accessibleEmployees[0];
  const viewTarget = useMemo(
    () => (viewTargetId ? leaveRequests.find((r) => r.id === viewTargetId) || null : null),
    [leaveRequests, viewTargetId]
  );

  const formEmployee =
    accessibleEmployees.find((e) => e.id === formEmpId) ||
    currentEmployee ||
    accessibleEmployees[0];
  const formPolicy = leavePolicies.find((p) => p.leaveType === leaveType) || leavePolicies[0];
  const formShift = formEmployee
    ? getApplicableShift(formEmployee.id, fromDate, employees, shifts, shiftAssignments)
    : shifts[0];

  const liveBreakdown = useMemo(() => {
    return calculateLeaveDaysBreakdown({
      fromDate,
      toDate: isHalfDay ? fromDate : toDate,
      isHalfDay,
      employee: formEmployee,
      shift: formShift,
      holidays,
      deductOnHolidayOrWeeklyOff: Boolean(formPolicy?.deductOnHolidayOrWeeklyOff),
    });
  }, [fromDate, toDate, isHalfDay, formEmployee, formShift, holidays, formPolicy]);

  const openApplyModal = () => {
    if (selectedEmployee) {
      setFormEmpId(selectedEmployee.id);
    }
    setReason('');
    setAttachmentName('');
    setIsHalfDay(false);
    setIsApplyModalOpen(true);
  };

  const handleApplySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formEmployee || !reason.trim()) return;

    const effectiveToDate = isHalfDay ? fromDate : toDate;
    const computedDays = liveBreakdown.deductibleDays;
    if (computedDays <= 0) return;

    submitLeaveRequest({
      employeeId: formEmployee.id,
      employeeName: formEmployee.fullName,
      department: formEmployee.department,
      branchId: formEmployee.branch,
      branchName: getBranchNameById(formEmployee.branch, formEmployee.branchName),
      leaveType,
      fromDate,
      toDate: effectiveToDate,
      days: computedDays,
      reason: reason.trim(),
      isHalfDay,
      halfDaySession: isHalfDay ? halfDaySession : undefined,
      attachmentName: attachmentName || undefined,
    });

    setReason('');
    setAttachmentName('');
    setIsHalfDay(false);
    setIsApplyModalOpen(false);
  };

  const balanceCards = useMemo(() => {
    if (!selectedEmployee) return [];
    const b = leaveBalances[selectedEmployee.id];
    return [
      {
        label: 'Casual Leave',
        available: b?.casualLeave.available ?? 12,
        total: b?.casualLeave.total ?? 12,
      },
      {
        label: 'Sick Leave',
        available: b?.sickLeave.available ?? 10,
        total: b?.sickLeave.total ?? 10,
      },
      {
        label: 'Earned Leave',
        available: b?.earnedLeave.available ?? 18,
        total: b?.earnedLeave.total ?? 18,
      },
      {
        label: 'Work From Home',
        available: b?.workFromHome?.available ?? 24,
        total: b?.workFromHome?.total ?? 24,
      },
      {
        label: 'Comp-Off',
        available: b?.compOff?.available ?? 4,
        total: b?.compOff?.total ?? 4,
      },
      {
        label: 'Restricted Holiday',
        available: b?.restrictedHoliday?.available ?? 2,
        total: b?.restrictedHoliday?.total ?? 2,
      },
    ];
  }, [selectedEmployee, leaveBalances]);

  const filteredRequests = useMemo(() => {
    return leaveRequests.filter((req) => {
      if (!isEmployeeInScope(req.employeeId, req.employeeName)) return false;
      const emp = employees.find((e) => e.id === req.employeeId);
      const reqBranch = req.branchId || emp?.branchId || emp?.branch;
      if (filterBranch !== 'all' && reqBranch !== filterBranch) return false;
      if (filterLeaveType !== 'all' && req.leaveType !== filterLeaveType) return false;

      if (filterStatus !== 'all') {
        const normalizedStatus = req.status === 'clarification' ? 'pending' : req.status;
        if (normalizedStatus !== filterStatus) return false;
      }

      if (filterDate) {
        if (!(req.fromDate <= filterDate && req.toDate >= filterDate)) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          req.employeeName.toLowerCase().includes(q) ||
          (emp?.employeeCode.toLowerCase().includes(q) ?? false) ||
          req.leaveType.toLowerCase().includes(q) ||
          req.reason.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [leaveRequests, employees, filterBranch, filterLeaveType, filterStatus, filterDate, searchQuery, isEmployeeInScope]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || filterBranch !== 'all' || filterLeaveType !== 'all' || filterStatus !== 'all' || filterDate
  );

  if (!canViewLeave) {
    return (
      <AccessDeniedView
        attemptedPath="/leave"
        userRoleLabel={effectiveRole}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Compact Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            Leave Management
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Manage employee leave requests, balances and approvals across company branches.
          </p>
        </div>

        {canCreateLeave && (
          <button
            type="button"
            onClick={openApplyModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors self-start sm:self-auto whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Apply for Leave
          </button>
        )}
      </div>

      {/* Top Navigation: Two Simple Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 text-xs">
        <button
          type="button"
          onClick={() => setActiveTab('requests')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'requests'
              ? 'bg-blue-600 text-white'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5" />
          Leave Requests
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('policies')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'policies'
              ? 'bg-blue-600 text-white'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Settings className="w-3.5 h-3.5" />
          Leave Policies
        </button>
      </div>

      {activeTab === 'requests' ? (
        <div className="space-y-4">
          {/* Employee Selector & Compact Leave Balance Cards */}
          {selectedEmployee && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  <label
                    htmlFor="leave-balance-employee"
                    className="font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap"
                  >
                    Employee:
                  </label>
                  <select
                    id="leave-balance-employee"
                    value={selectedEmployee.id}
                    disabled={accessibleEmployees.length <= 1}
                    onChange={(e) => setSelectedEmpId(e.target.value)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium text-xs disabled:opacity-80"
                  >
                    {accessibleEmployees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.fullName} ({e.employeeCode}) — {getBranchNameById(e.branch, e.branchName)}
                      </option>
                    ))}
                  </select>
                </div>

                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Leave Balance (Available / Total)
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {balanceCards.map((item) => (
                  <div
                    key={item.label}
                    className="px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40"
                  >
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {item.label}
                    </div>
                    <div className="mt-0.5 text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                      {item.available}{' '}
                      <span className="text-xs font-normal text-slate-400">/ {item.total}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Single Clean Search & Filter Row + Professional Leave Requests Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative min-w-52 flex-1 max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search employee..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <select
                  value={filterBranch}
                  onChange={(e) => setFilterBranch(e.target.value)}
                  aria-label="Filter by branch"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {scopedBranches.length > 1 && <option value="all">All Branches</option>}
                  {scopedBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>

                <select
                  value={filterLeaveType}
                  onChange={(e) => setFilterLeaveType(e.target.value)}
                  aria-label="Filter by leave type"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="all">All Leave Types</option>
                  {leavePolicies.map((p) => (
                    <option key={p.id} value={p.leaveType}>
                      {p.leaveType}
                    </option>
                  ))}
                </select>

                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  aria-label="Filter by status"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="all">All Statuses</option>
                  <option value="pending">Pending</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                  <option value="cancelled">Cancelled</option>
                </select>

                <input
                  type="date"
                  value={filterDate}
                  onChange={(e) => setFilterDate(e.target.value)}
                  aria-label="Filter by date"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono tabular-nums"
                />
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setFilterBranch('all');
                    setFilterLeaveType('all');
                    setFilterStatus('all');
                    setFilterDate('');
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
                    <th className="py-2.5 px-4 font-semibold">Employee</th>
                    <th className="py-2.5 px-4 font-semibold">Leave Type</th>
                    <th className="py-2.5 px-4 font-semibold">From</th>
                    <th className="py-2.5 px-4 font-semibold">To</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Days</th>
                    <th className="py-2.5 px-4 font-semibold">Reason</th>
                    <th className="py-2.5 px-4 font-semibold">Status</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredRequests.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-slate-500 dark:text-slate-400">
                        No leave requests match the current filters.
                      </td>
                    </tr>
                  ) : (
                    filteredRequests.map((req) => {
                      const emp = employees.find((e) => e.id === req.employeeId);
                      const statusMeta = STATUS_BADGE_MAP[req.status] || STATUS_BADGE_MAP.pending;
                      const isPending = req.status === 'pending' || req.status === 'clarification';
                      const isApproved = req.status === 'approved';
                      const branchDisplay = getBranchNameById(
                        req.branchId || emp?.branchId || emp?.branch,
                        req.branchName || emp?.branchName
                      );

                      return (
                        <tr
                          key={req.id}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <div className="font-medium text-slate-900 dark:text-white">
                              {req.employeeName}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {emp?.employeeCode || req.department} · {branchDisplay}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                              {emp?.employeeCode || req.employeeId}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {req.leaveType}
                          </td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {req.fromDate}
                          </td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {req.toDate}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-medium text-slate-900 dark:text-white whitespace-nowrap">
                            {req.days}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300 max-w-xs">
                            <div className="truncate" title={req.reason}>
                              {req.reason}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium ${statusMeta.cls}`}
                            >
                              {statusMeta.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setViewTargetId(req.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium"
                              >
                                <Eye className="w-3 h-3" />
                                View
                              </button>

                              {isPending && (canApprove || canReject) && (
                                <>
                                  {canApprove && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        approveLeaveDirect(req.id, 'Approved by HR / Manager.')
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium"
                                    >
                                      <Check className="w-3 h-3" />
                                      Approve
                                    </button>
                                  )}
                                  {canReject && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        rejectLeaveDirect(req.id, 'Rejected by HR / Manager.')
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[11px] font-medium"
                                    >
                                      <XCircle className="w-3 h-3" />
                                      Reject
                                    </button>
                                  )}
                                </>
                              )}

                              {(isPending || isApproved) && (isOwnRecord(req.employeeId, req.employeeName) || isHRAdmin) && (
                                <button
                                  type="button"
                                  onClick={() => setCancelTarget(req)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium"
                                >
                                  <Ban className="w-3 h-3" />
                                  Cancel
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* TAB 2: LEAVE POLICIES */
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Leave Policies
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Annual leave quotas, accrual limits, and deduction rules.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                  <th className="py-2.5 px-4 font-semibold">Leave Type</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Annual Limit</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Monthly Accrual</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Carry Forward Max</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Min Notice (Days)</th>
                  <th className="py-2.5 px-4 font-semibold text-center">Half Day</th>
                  <th className="py-2.5 px-4 font-semibold text-center">Holiday / Off Rule</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                {leavePolicies.map((pol) => (
                  <tr key={pol.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-2.5 px-4 font-sans">
                      <div className="font-medium text-slate-900 dark:text-white">
                        {pol.leaveType}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {pol.description}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {isHRAdmin ? (
                        <input
                          type="number"
                          value={pol.annualLimit}
                          onChange={(e) =>
                            updateLeavePolicy(pol.id, { annualLimit: Number(e.target.value) })
                          }
                          className="w-16 px-2 py-1 text-right rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      ) : (
                        pol.annualLimit
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right text-slate-700 dark:text-slate-300">
                      {pol.accrualPerMonth}
                    </td>
                    <td className="py-2.5 px-4 text-right text-slate-700 dark:text-slate-300">
                      {pol.carryForwardMax}
                    </td>
                    <td className="py-2.5 px-4 text-right text-slate-700 dark:text-slate-300">
                      {pol.minNoticeDays}
                    </td>
                    <td className="py-2.5 px-4 text-center font-sans">
                      <button
                        type="button"
                        disabled={!isHRAdmin}
                        onClick={() =>
                          updateLeavePolicy(pol.id, { allowHalfDay: !pol.allowHalfDay })
                        }
                        className={`px-2.5 py-0.5 rounded-md border text-[11px] font-medium ${
                          pol.allowHalfDay
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                            : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {pol.allowHalfDay ? 'Allowed' : 'Full Day Only'}
                      </button>
                    </td>
                    <td className="py-2.5 px-4 text-center font-sans">
                      <button
                        type="button"
                        disabled={!isHRAdmin}
                        onClick={() =>
                          updateLeavePolicy(pol.id, {
                            deductOnHolidayOrWeeklyOff: !pol.deductOnHolidayOrWeeklyOff,
                          })
                        }
                        className={`px-2.5 py-0.5 rounded-md border text-[11px] font-medium ${
                          pol.deductOnHolidayOrWeeklyOff
                            ? 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                            : 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800'
                        }`}
                      >
                        {pol.deductOnHolidayOrWeeklyOff ? 'Includes Holidays' : 'Excludes Holidays'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW LEAVE DETAILS SIDE DRAWER */}
      {viewTarget && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 w-full max-w-md h-full flex flex-col shadow-xl text-xs">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Leave Request Details
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                  {viewTarget.id} · Applied {viewTarget.appliedDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewTargetId(null)}
                aria-label="Close details drawer"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Summary Fields */}
              <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                <div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                    Employee
                  </span>
                  <span className="font-medium text-slate-900 dark:text-white">
                    {viewTarget.employeeName}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                    Employee ID
                  </span>
                  <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                    {employees.find((e) => e.id === viewTarget.employeeId)?.employeeCode ||
                      viewTarget.employeeId}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                    Leave Type
                  </span>
                  <span className="font-medium text-slate-900 dark:text-white">
                    {viewTarget.leaveType}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                    Number of Days
                  </span>
                  <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                    {viewTarget.days} {viewTarget.days === 1 ? 'Day' : 'Days'}
                    {viewTarget.isHalfDay && viewTarget.halfDaySession
                      ? ` (${viewTarget.halfDaySession})`
                      : ''}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                    Leave Period
                  </span>
                  <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                    {viewTarget.fromDate} → {viewTarget.toDate}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                    Approval Status
                  </span>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-medium mt-0.5 ${
                      (STATUS_BADGE_MAP[viewTarget.status] || STATUS_BADGE_MAP.pending).cls
                    }`}
                  >
                    {(STATUS_BADGE_MAP[viewTarget.status] || STATUS_BADGE_MAP.pending).label}
                  </span>
                </div>
              </div>

              {/* Reason */}
              <div className="space-y-1">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Reason
                </div>
                <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 leading-relaxed">
                  {viewTarget.reason}
                </div>
              </div>

              {/* Attachment */}
              <div className="space-y-1">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Attachment
                </div>
                <div className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                  <Paperclip className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{viewTarget.attachmentName || 'No attachment uploaded'}</span>
                </div>
              </div>

              {/* Approval History */}
              <div className="space-y-2.5">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Approval History
                </div>
                <div className="space-y-2">
                  {viewTarget.approvalTiers.map((tier) => (
                    <div
                      key={tier.tier}
                      className="flex items-start gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30"
                    >
                      {tier.status === 'approved' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      ) : tier.status === 'rejected' ? (
                        <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      ) : (
                        <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-medium text-slate-900 dark:text-white truncate">
                            {tier.reviewerName}
                          </span>
                          <span className="text-[11px] capitalize text-slate-500 dark:text-slate-400 shrink-0">
                            {tier.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {tier.reviewerRole}
                          {tier.timestamp ? ` · ${tier.timestamp}` : ''}
                        </div>
                        {tier.comments && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                            {tier.comments}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  {viewTarget.status === 'cancelled' && viewTarget.cancelledAt && (
                    <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100/70 dark:bg-slate-800/60 text-[11px] text-slate-600 dark:text-slate-300">
                      Leave cancelled on <span className="font-mono">{viewTarget.cancelledAt}</span>.
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Contextual Footer Actions */}
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setViewTargetId(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                Close
              </button>

              <div className="flex items-center gap-2">
                {(viewTarget.status === 'pending' || viewTarget.status === 'clarification') &&
                  (canApprove || canReject) && (
                    <>
                      {canReject && (
                        <button
                          type="button"
                          onClick={() => {
                            rejectLeaveDirect(viewTarget.id, 'Rejected by HR / Manager.');
                          }}
                          className="px-3.5 py-2 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-medium"
                        >
                          Reject
                        </button>
                      )}
                      {canApprove && (
                        <button
                          type="button"
                          onClick={() => {
                            approveLeaveDirect(viewTarget.id, 'Approved by HR / Manager.');
                          }}
                          className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                        >
                          Approve
                        </button>
                      )}
                    </>
                  )}

                {viewTarget.status === 'approved' && (isOwnRecord(viewTarget.employeeId, viewTarget.employeeName) || isHRAdmin) && (
                  <button
                    type="button"
                    onClick={() => {
                      setCancelTarget(viewTarget);
                      setViewTargetId(null);
                    }}
                    className="px-3.5 py-2 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-medium"
                  >
                    Cancel Leave
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* APPLY FOR LEAVE MODAL */}
      {isApplyModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden shadow-xl text-slate-800 dark:text-white text-xs">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                Apply for Leave
              </h4>
              <button
                type="button"
                onClick={() => setIsApplyModalOpen(false)}
                aria-label="Close modal"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleApplySubmit} className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Employee
                  </label>
                  <select
                    value={formEmployee?.id || formEmpId}
                    disabled={accessibleEmployees.length <= 1}
                    onChange={(e) => setFormEmpId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-80"
                  >
                    {accessibleEmployees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.fullName} ({e.employeeCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Leave Type
                  </label>
                  <select
                    value={leaveType}
                    onChange={(e) => setLeaveType(e.target.value as LeaveRequest['leaveType'])}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                  >
                    {leavePolicies.map((p) => (
                      <option key={p.id} value={p.leaveType}>
                        {p.leaveType}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    From Date
                  </label>
                  <input
                    type="date"
                    required
                    value={fromDate}
                    onChange={(e) => {
                      setFromDate(e.target.value);
                      if (e.target.value > toDate) setToDate(e.target.value);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    To Date
                  </label>
                  <input
                    type="date"
                    required
                    disabled={isHalfDay}
                    value={isHalfDay ? fromDate : toDate}
                    min={fromDate}
                    onChange={(e) => setToDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono tabular-nums disabled:opacity-50"
                  />
                </div>
              </div>

              {formPolicy?.allowHalfDay && (
                <div className="flex flex-wrap items-center gap-3 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                  <label className="flex items-center gap-2 font-medium cursor-pointer text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={isHalfDay}
                      onChange={(e) => setIsHalfDay(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Half Day (0.5 day)
                  </label>
                  {isHalfDay && (
                    <select
                      value={halfDaySession}
                      onChange={(e) =>
                        setHalfDaySession(e.target.value as 'First Half' | 'Second Half')
                      }
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="First Half">First Half</option>
                      <option value="Second Half">Second Half</option>
                    </select>
                  )}
                </div>
              )}

              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Reason
                </label>
                <textarea
                  required
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Enter reason for leave..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Attachment (optional)
                </label>
                <input
                  type="file"
                  onChange={(e) => setAttachmentName(e.target.files?.[0]?.name || '')}
                  className="w-full text-[11px] text-slate-500 file:mr-2.5 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-slate-200 dark:file:border-slate-700 file:bg-slate-50 dark:file:bg-slate-800 file:text-slate-700 dark:file:text-slate-200"
                />
              </div>

              {/* Calculated Total Leave Days */}
              <div className="flex items-center justify-between px-3.5 py-2.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/30">
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  Total Leave Days
                </span>
                <span className="text-sm font-semibold font-mono tabular-nums text-blue-700 dark:text-blue-300">
                  {liveBreakdown.deductibleDays} {liveBreakdown.deductibleDays === 1 ? 'Day' : 'Days'}
                </span>
              </div>

              {liveBreakdown.deductibleDays === 0 && (
                <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    Selected dates fall on holidays or weekly offs (0 working days). Please adjust dates.
                  </span>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsApplyModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={liveBreakdown.deductibleDays <= 0 || !reason.trim()}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-medium"
                >
                  Submit Leave Request
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CANCEL LEAVE CONFIRMATION MODAL */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-5 shadow-xl space-y-4 text-xs">
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
              Cancel Leave Request
            </h4>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Cancel {cancelTarget.employeeName}&apos;s {cancelTarget.leaveType} ({cancelTarget.fromDate} to{' '}
              {cancelTarget.toDate})?{' '}
              {cancelTarget.status === 'approved'
                ? `${cancelTarget.days} day(s) will be restored to their leave balance.`
                : ''}
            </p>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Keep Leave
              </button>
              <button
                type="button"
                onClick={() => {
                  cancelLeaveRequest(cancelTarget.id, 'Cancelled by user.');
                  setCancelTarget(null);
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-medium"
              >
                Cancel Leave
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
