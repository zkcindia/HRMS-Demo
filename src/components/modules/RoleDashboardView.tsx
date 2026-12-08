import React from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { useRbac } from '../../hooks/useRbac';
import { getRoleDashboardTitle } from '../../utils/rbacConfig';
import { PendingGatePassesCard } from '../common/PendingGatePassesCard';
import { ZkcLogo } from '../common/ZkcLogo';
import {
  Users,
  UserPlus,
  UserCheck,
  Award,
  Clock,
  CalendarDays,
  GraduationCap,
  BookOpen,
  TrendingUp,
  Kanban,
  Banknote,
  FileText,
  ChevronRight,
  ShieldAlert,
  ArrowLeft,
  CheckCircle2,
  User,
  Mail,
  Phone,
  Building2,
  Briefcase,
  Shield,
  Cake,
  AlertTriangle,
  LifeBuoy,
  LogOut,
  Calculator,
  Receipt,
  PlaneTakeoff,
  Percent,
  Network,
} from 'lucide-react';

interface RoleDashboardViewProps {
  onNavigateModule: (moduleId: string) => void;
}

export const RoleDashboardView: React.FC<RoleDashboardViewProps> = ({ onNavigateModule }) => {
  const { user } = useAuth();
  const {
    employees,
    candidates,
    onboardingProgressList,
    probationRecords,
    leaveRequests,
    leaveBalances,
    attendance,
    lmsCourses,
    lmsTrainingSessions,
    lmsTrainers,
    tasks,
    payroll,
    salaryPayments,
    employeeExpenses,
    staffMovements,
    helpdeskTickets,
    resignations,
    assets,
    provisioningRecords,
    hrDocuments,
    activeBranch,
    setActiveBranch,
    recordPunch,
  } = useHRMS();

  const { effectiveRole, roleGroup, currentEmployee, scopedEmployees, scopedBranches, isEmployeeInScope, can } =
    useRbac();

  if (!user) return null;

  const dashboardTitle = getRoleDashboardTitle(effectiveRole);
  const matchedEmp = currentEmployee || employees[0];

  const todayStr = new Date().toISOString().split('T')[0];

  const branchSummaryRows = scopedBranches.map((b) => {
    const bEmps = employees.filter((e) => (e.branchId || e.branch) === b.id);
    const bEmpIds = new Set(bEmps.map((e) => e.id));
    const bAtt = attendance.filter(
      (a) => bEmpIds.has(a.employeeId) && (a.date === todayStr || a.date === '2026-03-10')
    );
    const presentCount = bAtt.filter((a) =>
      ['present', 'late', 'half_day', 'work_from_home', 'field_duty', 'official_movement'].includes(a.status)
    ).length;
    const bLeavesPending = leaveRequests.filter(
      (l) => (l.branchId === b.id || bEmpIds.has(l.employeeId)) && l.status === 'pending'
    ).length;
    const bOnboarding = onboardingProgressList.filter((o) => bEmpIds.has(o.employeeId)).length;
    const bProvisioned = provisioningRecords.filter(
      (p) => p.assignedBranchId === b.id || bEmpIds.has(p.employeeId)
    ).length;
    const bAssets = assets.filter(
      (a) =>
        (a.branchId === b.id || (a.assignedEmployeeId && bEmpIds.has(a.assignedEmployeeId))) &&
        ['Assigned', 'Allocated', 'In Use'].includes(a.status)
    ).length;
    const bPayroll = payroll.filter((p) => (p.branchId || p.branch) === b.id);
    const bNetPayroll =
      bPayroll.length > 0
        ? bPayroll.reduce((s, p) => s + p.netSalary, 0)
        : bEmps.reduce((s, e) => s + e.grossSalary, 0);
    const bPendingPayments = salaryPayments.filter(
      (sp) =>
        ((sp.branchId || sp.branch) === b.id || bEmpIds.has(sp.employeeId)) &&
        sp.paymentStatus !== 'Paid'
    ).length;

    return {
      branchId: b.id,
      branchName: b.name,
      branchCode: b.code,
      empCount: bEmps.length,
      presentCount,
      leavesPending: bLeavesPending,
      onboardingCount: bOnboarding,
      provisionedCount: bProvisioned,
      assetsAssigned: bAssets,
      netPayroll: bNetPayroll,
      pendingPayments: bPendingPayments,
    };
  });

  const BranchWiseOverviewCard = () => (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Branch-Wise Workforce, Attendance, Assets &amp; Payroll Summary
          </h3>
        </div>
        {activeBranch !== 'all' && (
          <button
            type="button"
            onClick={() => setActiveBranch('all')}
            className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
          >
            Show All Branches
          </button>
        )}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
              <th className="py-2 px-3 font-semibold">Branch</th>
              <th className="py-2 px-3 font-semibold text-right">Employees</th>
              <th className="py-2 px-3 font-semibold text-right">Present</th>
              <th className="py-2 px-3 font-semibold text-right">Pending Leave</th>
              <th className="py-2 px-3 font-semibold text-right">Onboarding / Prov.</th>
              <th className="py-2 px-3 font-semibold text-right">Assets</th>
              <th className="py-2 px-3 font-semibold text-right">Net Payroll</th>
              <th className="py-2 px-3 font-semibold text-right">Pending Payments</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
            {branchSummaryRows.map((row) => (
              <tr
                key={row.branchId}
                onClick={() => setActiveBranch(activeBranch === row.branchId ? 'all' : row.branchId)}
                className={`cursor-pointer transition-colors ${
                  activeBranch === row.branchId
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <td className="py-2 px-3 font-sans font-semibold text-slate-900 dark:text-white">
                  {row.branchName} <span className="text-[10px] font-mono text-slate-400">({row.branchCode})</span>
                </td>
                <td className="py-2 px-3 text-right font-bold text-slate-900 dark:text-white">{row.empCount}</td>
                <td className="py-2 px-3 text-right text-emerald-600">{row.presentCount}</td>
                <td className="py-2 px-3 text-right text-amber-600">{row.leavesPending}</td>
                <td className="py-2 px-3 text-right text-blue-600">
                  {row.onboardingCount} / {row.provisionedCount}
                </td>
                <td className="py-2 px-3 text-right text-slate-700 dark:text-slate-300">{row.assetsAssigned}</td>
                <td className="py-2 px-3 text-right font-semibold text-emerald-600 dark:text-emerald-400">
                  ₹{row.netPayroll.toLocaleString('en-IN')}
                </td>
                <td className="py-2 px-3 text-right text-amber-600">{row.pendingPayments}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  // Shared Welcome Header
  const WelcomeHeader = ({ subtitle }: { subtitle: string }) => (
    <div className="bg-white dark:bg-slate-900 rounded-xl p-5 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-start gap-3.5">
        <ZkcLogo size="md" surface="light" className="hidden sm:inline-flex mt-0.5" />
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">{dashboardTitle}</span>
            <span aria-hidden="true">·</span>
            <span>Role: {user.role}</span>
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Welcome back, {user.name}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{subtitle}</p>
        </div>
      </div>
      <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300 shrink-0">
        <div className="text-right">
          <div className="font-medium text-slate-900 dark:text-white">{user.department}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">{user.employeeId}</div>
        </div>
      </div>
    </div>
  );

  // ---------------------------------------------------------------------------
  // 1. HR DASHBOARD
  // ---------------------------------------------------------------------------
  if (roleGroup === 'hr_manager') {
    const branchFilteredEmployees =
      activeBranch === 'all'
        ? scopedEmployees
        : scopedEmployees.filter((e) => (e.branchId || e.branch) === activeBranch);
    const filteredEmpIds = new Set(branchFilteredEmployees.map((e) => e.id));

    const activeEmployeesCount = branchFilteredEmployees.filter(
      (e) => !['Exited', 'Inactive', 'Resigned', 'Terminated'].includes(e.status)
    ).length;

    const nowDate = new Date();
    const ninetyDaysAgo = new Date(nowDate.getTime() - 90 * 24 * 60 * 60 * 1000);
    const newJoinersCount = branchFilteredEmployees.filter((e) => {
      const doj = e.dateOfJoining || e.joiningDate;
      if (!doj) return false;
      const parsed = new Date(doj);
      return !Number.isNaN(parsed.getTime()) && parsed >= ninetyDaysAgo;
    }).length;

    const activeProbations = probationRecords.filter(
      (p) =>
        filteredEmpIds.has(p.employeeId) && p.probationStatus !== 'Confirmed Full-Time'
    ).length;
    const activeOnboarding = onboardingProgressList.filter(
      (o) => filteredEmpIds.has(o.employeeId) && o.status !== 'Completed'
    ).length;

    const currentMonthIdx = nowDate.getMonth();
    const upcomingBirthdays = branchFilteredEmployees.filter((e) => {
      if (!e.dob) return false;
      const parts = e.dob.split('-');
      if (parts.length < 3) return false;
      const bMonth = parseInt(parts[1], 10) - 1;
      return bMonth === currentMonthIdx;
    });

    const filteredLeaveRequests = leaveRequests.filter((l) =>
      activeBranch === 'all'
        ? filteredEmpIds.has(l.employeeId)
        : l.branchId === activeBranch || filteredEmpIds.has(l.employeeId)
    );
    const pendingLeavesList = filteredLeaveRequests.filter((l) => l.status === 'pending');
    const pendingLeaves = pendingLeavesList.length;

    const filteredAttendanceToday = attendance.filter(
      (a) =>
        filteredEmpIds.has(a.employeeId) && (a.date === todayStr || a.date === '2026-03-10')
    );
    const attendanceIssuesCount = filteredAttendanceToday.filter(
      (a) =>
        a.status === 'late' ||
        a.status === 'absent' ||
        a.status === 'half_day' ||
        (a.punchIn && !a.punchOut && a.date !== todayStr)
    ).length;

    const pendingExpensesCount = employeeExpenses.filter(
      (ex) => filteredEmpIds.has(ex.employeeId) && ex.status === 'Pending'
    ).length;
    const pendingGatePassesCount = staffMovements.filter(
      (m) =>
        filteredEmpIds.has(m.employeeId) &&
        ['Pending', 'Requested', 'Return Confirmed', 'Verification Required'].includes(m.status)
    ).length;

    const activeCandidates = candidates.filter(
      (c) => c.stage !== 'Hired' && c.stage !== 'Rejected'
    ).length;

    const openGrievancesList = helpdeskTickets.filter(
      (t) =>
        filteredEmpIds.has(t.employeeId) &&
        t.status !== 'Resolved'
    );
    const openGrievancesCount = openGrievancesList.length;

    const activeTrainingSessionsCount = lmsTrainingSessions.filter(
      (s) => s.status !== 'Completed' && s.status !== 'Cancelled'
    ).length;

    const currentMonthLabel = nowDate.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });
    const currentMonthPayroll = payroll.filter(
      (p) =>
        filteredEmpIds.has(p.employeeId) && p.monthYear === currentMonthLabel
    );
    const payrollScopeRecords =
      currentMonthPayroll.length > 0
        ? currentMonthPayroll
        : payroll.filter((p) => filteredEmpIds.has(p.employeeId));
    const currentMonthPayments = salaryPayments.filter(
      (sp) =>
        filteredEmpIds.has(sp.employeeId) &&
        (currentMonthPayroll.length > 0 ? sp.payPeriod === currentMonthLabel : true)
    );
    const readyToPayCount = payrollScopeRecords.filter((p) => {
      const payment = currentMonthPayments.find((sp) => sp.payrollId === p.id);
      const isApproved =
        p.status === 'Approved' || p.status === 'Finalized';
      return isApproved && (!payment || payment.paymentStatus !== 'Paid');
    }).length;
    const pendingPaymentsCount = currentMonthPayments.filter(
      (sp) => sp.paymentStatus !== 'Paid'
    ).length;
    const paidPayrollCount = payrollScopeRecords.filter(
      (p) =>
        p.status === 'Paid' ||
        currentMonthPayments.some(
          (sp) => sp.payrollId === p.id && sp.paymentStatus === 'Paid'
        )
    ).length;
    const payrollStatusSummary =
      payrollScopeRecords.length === 0
        ? 'Not Prepared'
        : paidPayrollCount === payrollScopeRecords.length
        ? 'All Paid'
        : readyToPayCount > 0
        ? `${readyToPayCount} Ready to Pay`
        : 'In Progress';

    const upcomingExitsList = resignations.filter(
      (r) =>
        (activeBranch === 'all' || r.branchId === activeBranch || filteredEmpIds.has(r.employeeId)) &&
        !['Completed', 'Rejected', 'Withdrawn'].includes(r.status)
    );
    let authorizedFfIds = new Set<string>();
    try {
      const rawFf = localStorage.getItem('zkc_hrms_ff_settlements_v1');
      if (rawFf) {
        const parsedFf = JSON.parse(rawFf) as Record<string, unknown>;
        authorizedFfIds = new Set(Object.keys(parsedFf));
      }
    } catch {
      // ignore storage errors
    }
    const ffPendingCount = upcomingExitsList.filter(
      (r) => !authorizedFfIds.has(r.employeeId)
    ).length;

    const totalPendingApprovals =
      pendingLeaves +
      pendingExpensesCount +
      pendingGatePassesCount +
      upcomingExitsList.length;

    const activeBranchLabel =
      activeBranch === 'all'
        ? `Across ${scopedBranches.length} ${scopedBranches.length === 1 ? 'Branch' : 'Branches'}`
        : scopedBranches.find((b) => b.id === activeBranch)?.name || activeBranch;

    const primaryKpis = [
      {
        label: 'Total Workforce',
        value: branchFilteredEmployees.length,
        note: `${activeEmployeesCount} active · ${activeBranchLabel}`,
        icon: Users,
        module: 'employees',
        accent: 'text-blue-600 dark:text-blue-400',
      },
      {
        label: 'New Joiners & Probation',
        value: `${newJoinersCount} / ${activeProbations}`,
        note: `${activeOnboarding} onboarding · ${activeCandidates} ATS pipeline`,
        icon: UserPlus,
        module: 'probation',
        accent: 'text-emerald-600 dark:text-emerald-400',
      },
      {
        label: 'Pending Approvals',
        value: totalPendingApprovals,
        note: `${pendingLeaves} leave · ${pendingExpensesCount} exp · ${pendingGatePassesCount} pass`,
        icon: CalendarDays,
        module: 'leave',
        accent: 'text-amber-600 dark:text-amber-400',
      },
      {
        label: 'Payroll & Payments',
        value: payrollStatusSummary,
        note: `${readyToPayCount} ready · ${pendingPaymentsCount} pending · ${paidPayrollCount} paid`,
        icon: Banknote,
        module: 'payroll',
        accent: 'text-emerald-600 dark:text-emerald-400',
      },
    ].filter((kpi) => can(kpi.module, 'view'));

    const secondaryKpis = [
      {
        label: 'Attendance Issues',
        value: attendanceIssuesCount,
        note: 'Late, absent or missing punch',
        icon: AlertTriangle,
        module: 'attendance',
        accent:
          attendanceIssuesCount > 0
            ? 'text-amber-600 dark:text-amber-400'
            : 'text-emerald-600 dark:text-emerald-400',
      },
      {
        label: 'Open Grievances',
        value: openGrievancesCount,
        note: 'Active helpdesk & HR tickets',
        icon: LifeBuoy,
        module: 'helpdesk_grievance',
        accent:
          openGrievancesCount > 0
            ? 'text-rose-600 dark:text-rose-400'
            : 'text-slate-900 dark:text-white',
      },
      {
        label: 'Training & Birthdays',
        value: `${activeTrainingSessionsCount} / ${upcomingBirthdays.length}`,
        note: `${lmsCourses.length} LMS courses · ${upcomingBirthdays.length} birthdays this mo`,
        icon: Cake,
        module: 'celebrations',
        accent: 'text-blue-600 dark:text-blue-400',
      },
      {
        label: 'Upcoming Exits & F&F',
        value: `${upcomingExitsList.length} / ${ffPendingCount}`,
        note: `${upcomingExitsList.length} active exits · ${ffPendingCount} F&F pending`,
        icon: LogOut,
        module: 'full_and_final',
        accent:
          ffPendingCount > 0
            ? 'text-amber-600 dark:text-amber-400'
            : 'text-slate-900 dark:text-white',
      },
    ].filter((kpi) => can(kpi.module, 'view'));

    return (
      <div className="space-y-5">
        <WelcomeHeader subtitle="Workforce administration, talent lifecycle, attendance governance, statutory payroll readiness, and exit clearance." />

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {primaryKpis.map((kpi) => (
            <button
              key={kpi.label}
              type="button"
              onClick={() => onNavigateModule(kpi.module)}
              className="text-left bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-700 transition-colors"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                <span className="font-medium">{kpi.label}</span>
                <kpi.icon className="w-4 h-4 text-slate-400" />
              </div>
              <div className={`text-2xl font-semibold tabular-nums ${kpi.accent}`}>{kpi.value}</div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span className="truncate pr-2">{kpi.note}</span>
                <ChevronRight className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              </div>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {secondaryKpis.map((kpi) => (
            <button
              key={kpi.label}
              type="button"
              onClick={() => onNavigateModule(kpi.module)}
              className="text-left bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-700 transition-colors"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                <span className="font-medium">{kpi.label}</span>
                <kpi.icon className="w-4 h-4 text-slate-400" />
              </div>
              <div className={`text-2xl font-semibold tabular-nums ${kpi.accent}`}>{kpi.value}</div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span className="truncate pr-2">{kpi.note}</span>
                <ChevronRight className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
              </div>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {can('leave', 'view') && (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Pending Leave Requests ({pendingLeaves})
                </h3>
                <button
                  type="button"
                  onClick={() => onNavigateModule('leave')}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Review All
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {pendingLeavesList.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    No pending leave requests in selected branch scope.
                  </div>
                ) : (
                  pendingLeavesList.slice(0, 4).map((req) => (
                    <div key={req.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <div className="font-medium text-slate-900 dark:text-white truncate">{req.employeeName}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {req.leaveType} · {req.fromDate} ({req.days}d)
                        </div>
                      </div>
                      <span className="text-[11px] font-medium capitalize text-amber-600 dark:text-amber-400 shrink-0">
                        {req.status}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Quick HR Actions</h3>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              {[
                { label: 'Employees', module: 'employees', icon: Users },
                { label: 'Mapping', module: 'employee_mapping', icon: Network },
                { label: 'Recruitment', module: 'recruitment', icon: UserPlus },
                { label: 'Onboarding', module: 'onboarding', icon: UserCheck },
                { label: 'Payroll & Pay', module: 'payroll', icon: Banknote },
                { label: 'Allowances', module: 'allowances', icon: Percent },
                { label: 'Expenses/Loans', module: 'expenses_loans', icon: Receipt },
                { label: 'Tour Claims', module: 'tour_expenses', icon: PlaneTakeoff },
                { label: 'Full & Final', module: 'full_and_final', icon: Calculator },
                { label: 'Training & LMS', module: 'lms', icon: GraduationCap },
                { label: 'Helpdesk', module: 'helpdesk_grievance', icon: LifeBuoy },
                { label: 'Reports', module: 'reports', icon: FileText },
              ]
                .filter((act) => can(act.module, 'view'))
                .map((act) => (
                  <button
                    key={act.module}
                    type="button"
                    onClick={() => onNavigateModule(act.module)}
                    className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left font-medium text-slate-700 dark:text-slate-200 transition-colors"
                  >
                    <act.icon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="truncate">{act.label}</span>
                  </button>
                ))}
            </div>
          </div>
        </div>

        <BranchWiseOverviewCard />

        <PendingGatePassesCard
          onNavigateStaffMovement={() => onNavigateModule('staff_movement')}
        />
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 1B. FINANCE MANAGER DASHBOARD
  // ---------------------------------------------------------------------------
  if (roleGroup === 'finance_manager') {
    const totalNetPayout = payroll.reduce((sum, p) => sum + p.netSalary, 0);
    const totalPf = payroll.reduce((sum, p) => sum + p.pfEmployee, 0);
    const totalTds = payroll.reduce((sum, p) => sum + p.tds, 0);

    return (
      <div className="space-y-5">
        <WelcomeHeader subtitle="Manage monthly payroll execution, statutory EPF/ESI/TDS filings, staff allowances, claims, and F&F settlements." />

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[
            { label: 'Net Payroll Register', value: `₹${totalNetPayout.toLocaleString('en-IN')}`, note: `${payroll.length} payroll records`, icon: Banknote, module: 'payroll', accent: 'text-emerald-600 dark:text-emerald-400' },
            { label: 'EPF Remittance (12%)', value: `₹${totalPf.toLocaleString('en-IN')}`, note: 'Statutory deduction pool', icon: FileText, module: 'payroll', accent: 'text-blue-600 dark:text-blue-400' },
            { label: 'TDS Deducted', value: `₹${totalTds.toLocaleString('en-IN')}`, note: 'Income Tax compliance', icon: TrendingUp, module: 'allowances', accent: 'text-slate-900 dark:text-white' },
            { label: 'F&F Settlements', value: 'Active', note: 'Gratuity & leave encashment', icon: Award, module: 'full_and_final', accent: 'text-amber-600 dark:text-amber-400' },
          ]
            .filter((kpi) => can(kpi.module, 'view'))
            .map((kpi) => (
            <button
              key={kpi.label}
              type="button"
              onClick={() => onNavigateModule(kpi.module)}
              className="text-left bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-700 transition-colors"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                <span className="font-medium">{kpi.label}</span>
                <kpi.icon className="w-4 h-4 text-slate-400" />
              </div>
              <div className={`text-2xl font-semibold tabular-nums ${kpi.accent}`}>{kpi.value}</div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>{kpi.note}</span>
                <ChevronRight className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              </div>
            </button>
          ))}
        </div>

        <BranchWiseOverviewCard />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {can('payroll', 'view') && (
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Latest Payroll Entries</h3>
              <button
                type="button"
                onClick={() => onNavigateModule('payroll')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Open Payroll
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {payroll.slice(0, 4).map((rec) => (
                <div key={rec.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 dark:text-white truncate">{rec.employeeName}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {rec.employeeCode} · {rec.monthYear}
                    </div>
                  </div>
                  <span className="text-xs font-mono font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                    ₹{rec.netSalary.toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
            </div>
          </div>
          )}

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Finance Manager Controls</h3>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              {[
                { label: 'Payroll & Payments', module: 'payroll', icon: Banknote },
                { label: 'Staff Allowances', module: 'allowances', icon: TrendingUp },
                { label: 'Expenses & Loans', module: 'expenses_loans', icon: FileText },
                { label: 'Full & Final (F&F)', module: 'full_and_final', icon: Award },
                { label: 'Employees (Limited)', module: 'employees', icon: Users },
                { label: 'Finance Reports', module: 'reports', icon: FileText },
              ]
                .filter((act) => can(act.module, 'view'))
                .map((act) => (
                  <button
                    key={act.module}
                    type="button"
                    onClick={() => onNavigateModule(act.module)}
                    className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left font-medium text-slate-700 dark:text-slate-200 transition-colors"
                  >
                    <act.icon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="truncate">{act.label}</span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 3. MANAGER DASHBOARD
  // ---------------------------------------------------------------------------
  if (roleGroup === 'manager') {
    const teamMembers = scopedEmployees;
    const pendingTeamLeaves = leaveRequests.filter(
      (l) => l.status === 'pending' && isEmployeeInScope(l.employeeId, l.employeeName)
    );
    const activeTasks = tasks.filter(
      (t) =>
        t.status !== 'Completed' &&
        isEmployeeInScope(t.assigneeId, t.assigneeName)
    );

    return (
      <div className="space-y-5">
        <WelcomeHeader subtitle="Monitor team attendance, approve leave requests, track engineering project milestones, and review performance." />

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {[
            { label: 'My Team Size', value: teamMembers.length, note: 'Assigned team members only', icon: Users, module: 'employees', accent: 'text-slate-900 dark:text-white' },
            { label: 'Pending Leave Approvals', value: pendingTeamLeaves.length, note: 'Team requests awaiting action', icon: CalendarDays, module: 'leave', accent: 'text-amber-600 dark:text-amber-400' },
            { label: 'Active Project Tasks', value: activeTasks.length, note: 'Team deliverables in progress', icon: Kanban, module: 'tasks_projects', accent: 'text-blue-600 dark:text-blue-400' },
            { label: 'Team Reports', value: teamMembers.length, note: 'Scoped team attendance & KPIs', icon: FileText, module: 'reports', accent: 'text-emerald-600 dark:text-emerald-400' },
          ]
            .filter((kpi) => can(kpi.module, 'view'))
            .map((kpi) => (
            <button
              key={kpi.label}
              type="button"
              onClick={() => onNavigateModule(kpi.module)}
              className="text-left bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-700 transition-colors"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                <span className="font-medium">{kpi.label}</span>
                <kpi.icon className="w-4 h-4 text-slate-400" />
              </div>
              <div className={`text-2xl font-semibold tabular-nums ${kpi.accent}`}>{kpi.value}</div>
              <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>{kpi.note}</span>
                <ChevronRight className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              </div>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {can('employees', 'view') && (
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">My Team Roster</h3>
              <button
                type="button"
                onClick={() => onNavigateModule('employees')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                View Team
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {teamMembers.slice(0, 5).map((emp) => (
                <div key={emp.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 dark:text-white truncate">{emp.fullName}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {emp.designation} · {emp.branchName}
                    </div>
                  </div>
                  <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
                    {emp.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
          )}

          {can('tasks_projects', 'view') && (
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Active Project Tasks</h3>
              <button
                type="button"
                onClick={() => onNavigateModule('tasks_projects')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Projects Board
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {activeTasks.slice(0, 5).map((task) => (
                <div key={task.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 dark:text-white truncate">{task.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {task.assigneeName} · Due {task.dueDate}
                    </div>
                  </div>
                  <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400 shrink-0">
                    {task.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
          )}
        </div>

        {(can('training_development', 'view') || can('performance', 'view') || can('attendance', 'view')) && (
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Team Management Controls</h3>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              {[
                { label: 'Team Attendance', module: 'attendance', icon: Clock },
                { label: 'Team Leave Approvals', module: 'leave', icon: CalendarDays },
                { label: 'Team Performance', module: 'performance', icon: TrendingUp },
                { label: 'Team Training', module: 'training_development', icon: GraduationCap },
              ]
                .filter((act) => can(act.module, 'view'))
                .map((act) => (
                  <button
                    key={act.module}
                    type="button"
                    onClick={() => onNavigateModule(act.module)}
                    className="flex items-center gap-2.5 p-3 rounded-lg border border-slate-200/80 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 text-left font-medium text-slate-700 dark:text-slate-200 transition-colors"
                  >
                    <act.icon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="truncate">{act.label}</span>
                  </button>
                ))}
            </div>
          </div>
        )}

        <PendingGatePassesCard
          onNavigateStaffMovement={() => onNavigateModule('staff_movement')}
        />
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // 4. EMPLOYEE DASHBOARD
  // ---------------------------------------------------------------------------
  const myBalance = matchedEmp ? leaveBalances[matchedEmp.id] : undefined;
  const totalAvailableLeave = myBalance
    ? myBalance.casualLeave.available + myBalance.sickLeave.available + myBalance.earnedLeave.available
    : 0;
  const myAttendanceToday = matchedEmp
    ? attendance.find((a) => a.employeeId === matchedEmp.id && (a.date === todayStr || a.date === '2026-03-10'))
    : undefined;
  const myTasks = matchedEmp
    ? tasks.filter((t) => t.assigneeId === matchedEmp.id || t.assigneeName === matchedEmp.fullName)
    : [];
  const myLatestPay = matchedEmp
    ? payroll.find((p) => p.employeeId === matchedEmp.id)
    : undefined;
  const myDocuments = matchedEmp
    ? hrDocuments.filter((d) => d.employeeId === matchedEmp.id)
    : [];

  return (
    <div className="space-y-5">
      <WelcomeHeader subtitle="View your daily attendance, leave balances, monthly payslips, assigned tasks, and learning progress." />

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {can('attendance', 'view') && (
        <div className="bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span className="font-medium">Today&apos;s Attendance</span>
            <Clock className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-lg font-semibold text-emerald-600 dark:text-emerald-400">
            {myAttendanceToday?.punchIn ? `Checked In (${myAttendanceToday.punchIn})` : 'Ready to Punch In'}
          </div>
          <div className="mt-2.5 flex items-center justify-between">
            {can('attendance', 'create') ? (
              <button
                type="button"
                onClick={() => {
                  if (matchedEmp) {
                    recordPunch(matchedEmp.id, 'web', { location: 'Employee Self-Service Portal' });
                  }
                }}
                className="text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 rounded-md transition-colors"
              >
                Quick Web Punch
              </button>
            ) : (
              <span className="text-[11px] text-slate-400">View Only</span>
            )}
            <button
              type="button"
              onClick={() => onNavigateModule('attendance')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              Logs
            </button>
          </div>
        </div>
        )}

        {can('leave', 'view') && (
        <button
          type="button"
          onClick={() => onNavigateModule('leave')}
          className="text-left bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-700 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span className="font-medium">Available Leave Balance</span>
            <CalendarDays className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-semibold tabular-nums text-blue-600 dark:text-blue-400">
            {totalAvailableLeave} Days
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>CL · SL · EL combined</span>
            <ChevronRight className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          </div>
        </button>
        )}

        {can('payroll', 'view') && (
        <button
          type="button"
          onClick={() => onNavigateModule('payroll')}
          className="text-left bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-700 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span className="font-medium">Latest Net Payslip</span>
            <Banknote className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
            {myLatestPay ? `₹${myLatestPay.netSalary.toLocaleString('en-IN')}` : '—'}
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>{myLatestPay?.monthYear || 'Current Cycle'}</span>
            <ChevronRight className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          </div>
        </button>
        )}

        {can('tasks_projects', 'view') && (
        <button
          type="button"
          onClick={() => onNavigateModule('tasks_projects')}
          className="text-left bg-white dark:bg-slate-900 rounded-xl p-4 border border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-700 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
            <span className="font-medium">My Assigned Tasks</span>
            <Kanban className="w-4 h-4 text-slate-400" />
          </div>
          <div className="text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {myTasks.length}
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>Active project deliverables</span>
            <ChevronRight className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          </div>
        </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {(can('tasks_projects', 'view') || can('training_development', 'view')) && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">My Tasks &amp; Training</h3>
            {can('training_development', 'view') && (
              <button
                type="button"
                onClick={() => onNavigateModule('training_development')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Open Training
              </button>
            )}
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {can('tasks_projects', 'view') ? (
              <>
                {myTasks.slice(0, 4).map((t) => (
                  <div key={t.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 dark:text-white truncate">{t.title}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {t.project} · Due {t.dueDate}
                      </div>
                    </div>
                    <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400 shrink-0">
                      {t.status}
                    </span>
                  </div>
                ))}
                {myTasks.length === 0 && (
                  <div className="py-4 text-xs text-slate-500 dark:text-slate-400">
                    No tasks currently assigned to your record.
                  </div>
                )}
              </>
            ) : (
              <div className="py-4 text-xs text-slate-500 dark:text-slate-400">
                Access your assigned courses and skill sessions in Training &amp; Development.
              </div>
            )}
          </div>
        </div>
        )}

        {can('documents', 'view') && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">My HR Documents</h3>
            <button
              type="button"
              onClick={() => onNavigateModule('documents')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
            >
              View Letters
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {myDocuments.slice(0, 4).map((doc) => (
              <div key={doc.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-medium text-slate-900 dark:text-white truncate">{doc.documentName}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {doc.documentTypeName} · {doc.uploadDate}
                  </div>
                </div>
                <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 shrink-0">
                  {doc.verified ? 'Verified' : 'Available'}
                </span>
              </div>
            ))}
            {myDocuments.length === 0 && (
              <div className="py-4 text-xs text-slate-500 dark:text-slate-400">
                No personal HR documents uploaded yet.
              </div>
            )}
          </div>
        </div>
        )}
      </div>
    </div>
  );
};

// -----------------------------------------------------------------------------
// ACCESS DENIED PROTECTED ROUTE VIEW
// -----------------------------------------------------------------------------
interface AccessDeniedViewProps {
  attemptedPath: string;
  userRoleLabel: string;
  onBackToDashboard: () => void;
}

export const AccessDeniedView: React.FC<AccessDeniedViewProps> = ({
  attemptedPath,
  userRoleLabel,
  onBackToDashboard,
}) => {
  return (
    <div className="min-h-[65vh] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 text-center shadow-sm">
        <div className="w-12 h-12 rounded-full bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/70 flex items-center justify-center text-rose-600 dark:text-rose-400 mx-auto mb-4">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h1 className="text-lg font-semibold text-slate-900 dark:text-white">Access Denied</h1>
        <p className="text-xs font-medium text-slate-700 dark:text-slate-300 mt-2">
          You don&apos;t have permission to access this module.
        </p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
          Role: <span className="font-semibold text-slate-700 dark:text-slate-200">{userRoleLabel}</span> · Route:{' '}
          <span className="font-mono text-slate-600 dark:text-slate-300">{attemptedPath}</span>
        </p>
        <button
          type="button"
          onClick={onBackToDashboard}
          className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Dashboard</span>
        </button>
      </div>
    </div>
  );
};

// -----------------------------------------------------------------------------
// PERSONAL ACCOUNT SETTINGS VIEW (FOR ALL AUTHENTICATED USERS)
// -----------------------------------------------------------------------------
export const AccountSettingsView: React.FC<{ onBackToDashboard: () => void }> = ({
  onBackToDashboard,
}) => {
  const { user } = useAuth();
  const { themeMode, setThemeMode, showToast } = useHRMS();
  const { soundEnabled, setSoundEnabled } = useNotifications();

  if (!user) return null;

  return (
    <div className="max-w-3xl space-y-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Account Settings
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Manage your personal profile information, active role session, and display preferences.
          </p>
        </div>
        <button
          type="button"
          onClick={onBackToDashboard}
          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          Back to Dashboard
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200">
          Identity &amp; Role Assignment
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="flex items-center gap-2.5">
            <User className="w-4 h-4 text-slate-400 shrink-0" />
            <div>
              <div className="text-slate-500 dark:text-slate-400">Full Name</div>
              <div className="font-medium text-slate-900 dark:text-white">{user.name}</div>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <Mail className="w-4 h-4 text-slate-400 shrink-0" />
            <div>
              <div className="text-slate-500 dark:text-slate-400">Work Email</div>
              <div className="font-medium text-slate-900 dark:text-white">{user.email}</div>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <Shield className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <div>
              <div className="text-slate-500 dark:text-slate-400">Assigned Role</div>
              <div className="font-medium text-emerald-700 dark:text-emerald-400">{user.role}</div>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
            <div>
              <div className="text-slate-500 dark:text-slate-400">Department</div>
              <div className="font-medium text-slate-900 dark:text-white">{user.department}</div>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <Briefcase className="w-4 h-4 text-slate-400 shrink-0" />
            <div>
              <div className="text-slate-500 dark:text-slate-400">Designation</div>
              <div className="font-medium text-slate-900 dark:text-white">{user.designation}</div>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <Phone className="w-4 h-4 text-slate-400 shrink-0" />
            <div>
              <div className="text-slate-500 dark:text-slate-400">Employee ID</div>
              <div className="font-mono font-medium text-slate-900 dark:text-white">{user.employeeId}</div>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white">Display Theme</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Switch between Day Vision (Light) and Night Vision (Dark Slate).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setThemeMode('day')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              themeMode === 'day'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            Day Vision
          </button>
          <button
            type="button"
            onClick={() => setThemeMode('night')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              themeMode === 'night'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            Night Vision
          </button>
          <button
            type="button"
            onClick={() =>
              showToast('success', 'Account preferences verified and saved.', 'Settings Saved')
            }
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium transition-colors"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Save</span>
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
            Notification Sound
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Play a subtle alert tone when a new notification arrives for your account.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled(true)}
            aria-pressed={soundEnabled}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              soundEnabled
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            ON
          </button>
          <button
            type="button"
            onClick={() => setSoundEnabled(false)}
            aria-pressed={!soundEnabled}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
              !soundEnabled
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            }`}
          >
            OFF
          </button>
        </div>
      </div>
    </div>
  );
};
