import React, { useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import {
  Employee,
  AttendanceRecord,
  BankAccountType,
  PaymentMode,
  SalaryPaymentMethod,
  BankVerificationStatus,
} from '../../types/hrms';
import { getBranchNameById } from '../../utils/branchMaster';
import {
  getApplicableShift,
  getHolidayForDate,
  isWeeklyOffDate,
  formatTimeDisplay12h,
} from '../../utils/attendanceEngine';
import {
  computeAttendanceEvaluation,
  computeOverallProbationScore,
} from '../../utils/probationEngine';
import {
  maskAccountNumber,
  resolveSalaryPaymentMethod,
  SUPPORTED_ACCOUNT_TYPES,
  SUPPORTED_PAYMENT_MODES,
  SUPPORTED_SALARY_PAYMENT_METHODS,
} from '../../utils/payrollEngine';
import {
  UserSquare2,
  Calendar,
  CreditCard,
  Briefcase,
  FileText,
  Clock,
  Zap,
  MapPin,
  DoorOpen,
  Award,
  GraduationCap,
  Activity,
  HardDrive,
  Download,
  Printer,
  ChevronLeft,
  ChevronRight,
  X,
  ShieldCheck,
  Building2,
  CheckCircle2,
  AlertTriangle,
  Edit3,
  Eye,
  EyeOff,
  Network,
} from 'lucide-react';
import { EmployeeMappingEditor } from './EmployeeMappingEditor';

import {
  DossierAssetsVaultTab,
  DossierOverviewTab,
  DossierPayrollTab,
  DossierPerformanceTab,
  DossierSiteVisitsTab,
  DossierTasksProjectsTab,
  DossierTrainingLmsTab,
  DossierUnifiedActivityFeed,
} from './EmployeeDossierTabs';
import { EmployeeCompensationSection } from './EmployeeCompensationSection';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import { ChangeRoleModal } from '../common/ChangeRoleModal';
import {
  canActorChangeEmployeeRole,
  formatRoleEffectiveDate,
  mapUserRoleToRoleLabel,
  resolveCanonicalEmployeeRole,
} from '../../utils/rbacConfig';

export const EmployeeReportsModule: React.FC = () => {
  const {
    employees,
    selectedEmployeeForDossier,
    openDossier,
    attendance,
    electricalTools,
    siteVisits,
    staffMovements,
    payroll,
    tasks,
    projects,
    assets,
    hrDocuments,
    vaultDocuments,
    shifts,
    shiftAssignments,
    holidays,
    leaveRequests,
    leaveBalances,
    attendanceCorrections,
    timeAttendanceAudits,
    probationRecords,
    onboardingProgressList,
    lmsCourses,
    lmsTrainingSessions,
    employeeGoals,
    quarterlyReviews,
    annualAppraisals,
    updateEmployeeBankDetails,
    employeeMappings,
    openEmployeeMappingFor,
    showToast,
    setActiveModule,
  } = useHRMS();

  const {
    can,
    scopedEmployees,
    currentEmployee,
    isOwnRecord,
    effectiveRole,
    roleGroup,
    dataScope,
    rolePermissions,
  } = useRbac();

  const canViewDossier = can('employee_reports', 'view') || can('employees', 'view');
  const canExportDossier = can('employee_reports', 'export');
  const canViewPayrollInfo = can('payroll', 'view');

  const accessibleEmployees =
    scopedEmployees.length > 0
      ? scopedEmployees
      : currentEmployee
      ? [currentEmployee]
      : employees;

  // Scope active employee strictly to permitted records (always reading freshest canonical record)
  const activeEmployee =
    (selectedEmployeeForDossier &&
      accessibleEmployees.find((e) => e.id === selectedEmployeeForDossier.id)) ||
    (currentEmployee &&
      accessibleEmployees.find((e) => e.id === currentEmployee.id)) ||
    accessibleEmployees[0];

  const [activeTab, setActiveTab] = useState<string>('calendar');
  const [calendarViewMode, setCalendarViewMode] = useState<'grid' | 'table'>('grid');
  const [currentMonth, setCurrentMonth] = useState<number>(2); // March (0-indexed)
  const [currentYear, setCurrentYear] = useState<number>(2026);
  const [selectedDayRecord, setSelectedDayRecord] = useState<AttendanceRecord | null>(null);
  const [showFullAccountNumber, setShowFullAccountNumber] = useState<boolean>(false);
  const [isBankModalOpen, setIsBankModalOpen] = useState<boolean>(false);
  const [isChangeRoleModalOpen, setIsChangeRoleModalOpen] = useState<boolean>(false);
  const [bankForm, setBankForm] = useState<{
    salaryPaymentMethod: SalaryPaymentMethod;
    bankName: string;
    accountHolderName: string;
    accountNumber: string;
    ifscCode: string;
    bankBranch: string;
    accountType: BankAccountType;
    paymentMode: PaymentMode;
    bankVerificationStatus: BankVerificationStatus;
  }>({
    salaryPaymentMethod: 'Bank Transfer',
    bankName: '',
    accountHolderName: '',
    accountNumber: '',
    ifscCode: '',
    bankBranch: '',
    accountType: 'Salary Account',
    paymentMode: 'NEFT',
    bankVerificationStatus: 'Pending',
  });

  const canEditBankDetails =
    can('employees', 'edit') ||
    can('payroll', 'edit') ||
    can('payroll', 'manage');
  const canVerifyBankDetails =
    can('employees', 'edit') ||
    can('payroll', 'approve') ||
    can('payroll', 'manage');

  const openBankEditModal = () => {
    if (!activeEmployee) return;
    setBankForm({
      salaryPaymentMethod: resolveSalaryPaymentMethod(activeEmployee),
      bankName: activeEmployee.bankName === 'N/A' ? '' : activeEmployee.bankName || '',
      accountHolderName: activeEmployee.accountHolderName || activeEmployee.fullName || '',
      accountNumber: activeEmployee.accountNumber === 'N/A' ? '' : activeEmployee.accountNumber || '',
      ifscCode: activeEmployee.ifscCode === 'N/A' ? '' : activeEmployee.ifscCode || '',
      bankBranch: activeEmployee.bankBranch === 'N/A' ? '' : activeEmployee.bankBranch || activeEmployee.branchName || '',
      accountType: activeEmployee.accountType || 'Salary Account',
      paymentMode: activeEmployee.paymentMode || 'NEFT',
      bankVerificationStatus: activeEmployee.bankVerificationStatus || 'Pending',
    });
    setIsBankModalOpen(true);
  };

  const handleSaveBankDetails = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEmployee || !canEditBankDetails) return;
    const isCash = bankForm.salaryPaymentMethod === 'Cash';
    if (!isCash && (!bankForm.bankName.trim() || !bankForm.accountNumber.trim() || !bankForm.ifscCode.trim())) {
      showToast('error', 'Bank Name, Account Number, and IFSC Code are required for non-cash salary methods.', 'Validation Error');
      return;
    }
    updateEmployeeBankDetails(
      activeEmployee.id,
      {
        salaryPaymentMethod: bankForm.salaryPaymentMethod,
        bankName: isCash ? bankForm.bankName.trim() || 'N/A' : bankForm.bankName.trim(),
        accountHolderName: bankForm.accountHolderName.trim() || activeEmployee.fullName,
        accountNumber: isCash ? bankForm.accountNumber.trim() || 'N/A' : bankForm.accountNumber.trim(),
        ifscCode: isCash ? bankForm.ifscCode.trim().toUpperCase() || 'N/A' : bankForm.ifscCode.trim().toUpperCase(),
        bankBranch: isCash ? bankForm.bankBranch.trim() || 'N/A' : bankForm.bankBranch.trim(),
        accountType: bankForm.accountType,
        paymentMode: isCash ? 'Other' : bankForm.salaryPaymentMethod === 'Cheque' ? 'Cheque' : bankForm.paymentMode,
        bankVerificationStatus: canVerifyBankDetails
          ? bankForm.bankVerificationStatus
          : activeEmployee.bankVerificationStatus || 'Pending',
      },
      currentEmployee?.fullName || effectiveRole
    );
    setIsBankModalOpen(false);
  };

  if (!canViewDossier) {
    return (
      <AccessDeniedView
        attemptedPath="/profile"
        userRoleLabel={effectiveRole}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  const canSeeFinancialDetails =
    activeEmployee &&
    (canViewPayrollInfo || isOwnRecord(activeEmployee.id, activeEmployee.fullName) || dataScope === 'all');

  const allTabs = [
    { id: 'overview', label: '1. Overview', icon: UserSquare2 },
    { id: 'employment', label: '2. Employment', icon: Briefcase },
    { id: 'bank_statutory', label: '3. Bank & Statutory', icon: CreditCard },
    { id: 'calendar', label: '4. Attendance Calendar', icon: Calendar },
    { id: 'payroll_slips', label: '5. Payroll & Slips', icon: FileText },
    { id: 'tasks_projects', label: '6. Tasks & Projects', icon: Activity },
    { id: 'performance', label: '7. Performance', icon: Award },
    { id: 'training_lms', label: '8. Training & LMS', icon: GraduationCap },
    { id: 'electrical_tools', label: '9. ⚡ Electrical Tools', icon: Zap },
    { id: 'site_visits', label: '10. Site Visits & GPS', icon: MapPin },
    { id: 'staff_movement', label: '11. Staff Movement', icon: DoorOpen },
    { id: 'activity_timeline', label: '12. Activity & Timeline', icon: Clock },
    { id: 'assets_documents', label: '13. Assets & Vault', icon: HardDrive },
    { id: 'mapping', label: '14. Mapping', icon: Network },
  ];

  const tabs = allTabs.filter((t) => {
    if ((t.id === 'bank_statutory' || t.id === 'payroll_slips') && !canSeeFinancialDetails) {
      return false;
    }
    return true;
  });

  if (!activeEmployee) {
    return (
      <div className="p-8 text-center text-slate-500">
        No employee records available to display in dossier.
      </div>
    );
  }

  const activeEmployeeSystemRole = resolveCanonicalEmployeeRole(activeEmployee);
  const activeEmployeeRoleLabel = mapUserRoleToRoleLabel(activeEmployeeSystemRole);
  const canChangeActiveEmployeeRole = canActorChangeEmployeeRole(
    effectiveRole,
    rolePermissions,
    activeEmployeeSystemRole
  ).allowed;
  const activeRoleHistory = [...(activeEmployee.roleChangeHistory || [])].sort((a, b) =>
    (b.changedAt || b.effectiveDate).localeCompare(a.changedAt || a.effectiveDate)
  );

  // Attendance & Time Data for Active Employee
  const empAttendance = attendance.filter((a) => a.employeeId === activeEmployee.id);
  const empTools = electricalTools.filter((t) => t.assignedEmployeeId === activeEmployee.id);
  const empVisits = siteVisits.filter((s) => s.employeeId === activeEmployee.id);
  const empMovements = staffMovements.filter((m) => m.employeeId === activeEmployee.id);
  const empPayroll = payroll.filter((p) => p.employeeId === activeEmployee.id);
  const empTasks = tasks.filter((t) => t.assigneeId === activeEmployee.id);
  const empAssets = assets.filter((a) => a.assignedEmployeeId === activeEmployee.id);
  const empDocs = hrDocuments.filter((d) => d.employeeId === activeEmployee.id);
  const empLeaves = leaveRequests.filter((l) => l.employeeId === activeEmployee.id);
  const empCorrections = attendanceCorrections.filter((c) => c.employeeId === activeEmployee.id);
  const empBalance = leaveBalances[activeEmployee.id];
  const empAudits = timeAttendanceAudits.filter((a) => a.employeeId === activeEmployee.id);
  const empProbation = probationRecords.find((p) => p.employeeId === activeEmployee.id);
  const empOnboarding = onboardingProgressList.find((o) => o.employeeId === activeEmployee.id);
  const empAttendanceEval = computeAttendanceEvaluation(activeEmployee.id, attendance, leaveRequests);
  const empProbationScore = empProbation
    ? computeOverallProbationScore(empProbation, empAttendanceEval)
    : null;
  const empLmsSessions = lmsTrainingSessions.filter(
    (s) => s.enrolledEmployeeIds.includes(activeEmployee.id) || s.attendedEmployeeIds.includes(activeEmployee.id)
  );
  const empGoals = employeeGoals.filter((g) => g.employeeId === activeEmployee.id);
  const empReviews = quarterlyReviews.filter((r) => r.employeeId === activeEmployee.id);
  const empAppraisals = annualAppraisals.filter((a) => a.employeeId === activeEmployee.id);

  // Calendar Math: Days in currentMonth, currentYear
  const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
  const firstDayOfWeek = new Date(currentYear, currentMonth, 1).getDay(); // 0 is Sunday
  const monthName = new Date(currentYear, currentMonth, 1).toLocaleString('en-US', { month: 'long' });
  const monthPrefix = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}`;
  const currentMonthRecords = empAttendance.filter((a) => a.date.startsWith(monthPrefix));
  const currentShift = getApplicableShift(
    activeEmployee.id,
    `${monthPrefix}-01`,
    employees,
    shifts,
    shiftAssignments
  );
  const applicableMonthHolidays = holidays.filter((h) => {
    const branchMatch = h.branch === 'all' || h.branch === activeEmployee.branch;
    const deptMatch = h.department === 'All' || h.department === activeEmployee.department;
    return h.date.startsWith(monthPrefix) && branchMatch && deptMatch;
  });
  const totalMonthHours = currentMonthRecords.reduce((s, r) => s + (r.effectiveHours ?? r.workingHours ?? 0), 0);
  const totalMonthOT = currentMonthRecords.reduce((s, r) => s + (r.overtimeHours ?? 0), 0);

  const getRecordForDate = (dayNum: number): AttendanceRecord | null => {
    const dayStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
    return empAttendance.find((a) => a.date === dayStr) || null;
  };

  const getDayStatusColor = (
    record: AttendanceRecord | null,
    isHoliday: boolean,
    isWeeklyOff: boolean
  ) => {
    if (record) {
      switch (record.status) {
        case 'present':
          return 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300 font-semibold';
        case 'late':
          return 'bg-amber-500/15 border-amber-500 text-amber-700 dark:text-amber-300 font-semibold';
        case 'half_day':
          return 'bg-purple-500/15 border-purple-500 text-purple-700 dark:text-purple-300 font-semibold';
        case 'leave':
        case 'pending_leave':
          return 'bg-orange-500/15 border-orange-500 text-orange-700 dark:text-orange-300 font-semibold';
        case 'holiday':
          return 'bg-sky-500/15 border-sky-500 text-sky-700 dark:text-sky-300 font-semibold';
        case 'absent':
        case 'missed_punch':
          return 'bg-rose-500/15 border-rose-500 text-rose-700 dark:text-rose-300 font-semibold';
        case 'work_from_home':
        case 'field_duty':
        case 'official_movement':
          return 'bg-indigo-500/15 border-indigo-500 text-indigo-700 dark:text-indigo-300 font-semibold';
        case 'weekly_off':
          return 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700';
        default:
          return 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800';
      }
    }
    if (isHoliday) {
      return 'bg-sky-500/15 border-sky-400 text-sky-700 dark:text-sky-300 font-semibold';
    }
    if (isWeeklyOff) {
      return 'bg-slate-100 dark:bg-slate-800/60 text-slate-500 border-slate-200 dark:border-slate-700/50';
    }
    return 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800';
  };

  const handleExportCalendarCSV = () => {
    const headers = ['Date', 'Employee', 'Punch In', 'Punch Out', 'Hours Logged', 'Method', 'Status', 'Location'];
    const rows = empAttendance.map((a) => [
      a.date,
      `"${a.employeeName}"`,
      a.punchIn || '',
      a.punchOut || '',
      a.workingHours,
      a.method,
      a.status,
      `"${a.location || ''}"`,
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `ZKC_ATTENDANCE_${activeEmployee.employeeCode}_${monthName}_${currentYear}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('success', `Attendance logs exported for ${activeEmployee.fullName}`, 'CSV Downloaded');
  };

  return (
    <div className="space-y-6">
      {/* Dossier Header Card */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <img
            src={activeEmployee.avatarUrl}
            alt={activeEmployee.fullName}
            referrerPolicy="no-referrer"
            className="w-20 h-20 rounded-2xl object-cover border-2 border-emerald-500/40 shadow-md shrink-0"
          />
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {activeEmployee.fullName}
              </h2>
              <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                {activeEmployee.employeeCode}
              </span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400">
                {activeEmployee.employmentType}
              </span>
              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                Role: {activeEmployeeRoleLabel}
              </span>
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-3">
              <span>{activeEmployee.designation}</span>
              <span>·</span>
              <span>{activeEmployee.department}</span>
              <span>·</span>
              <span className="flex items-center gap-1 text-slate-700 dark:text-slate-300 font-medium">
                <Building2 className="w-3.5 h-3.5 text-emerald-500" />
                {activeEmployee.branchName}
              </span>
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              Reporting To: <strong className="text-slate-700 dark:text-slate-300">{activeEmployee.reportingManager}</strong> · Joined: {activeEmployee.dateOfJoining}
            </div>
          </div>
        </div>

        {/* Quick Employee Switcher & Authorized Actions */}
        <div className="flex flex-wrap items-center gap-2 self-stretch md:self-auto justify-end">
          {canChangeActiveEmployeeRole && (
            <button
              type="button"
              onClick={() => setIsChangeRoleModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Change Role
            </button>
          )}
          <select
            value={activeEmployee.id}
            disabled={accessibleEmployees.length <= 1}
            onChange={(e) => {
              const emp = accessibleEmployees.find((x) => x.id === e.target.value);
              if (emp) openDossier(emp);
            }}
            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-white disabled:opacity-80"
          >
            {accessibleEmployees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.fullName} ({e.employeeCode})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 13 Dossier Tabs Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-slate-200 dark:border-slate-800 scrollbar-none text-xs">
        {tabs.map((tab) => {
          const TabIcon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold whitespace-nowrap transition-colors ${
                isActive
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
              }`}
            >
              <TabIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 4: INTERACTIVE ATTENDANCE CALENDAR (Highlighted Requirement) */}
      {activeTab === 'calendar' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-6">
          {/* Calendar Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <button
                onClick={() => {
                  if (currentMonth === 0) {
                    setCurrentMonth(11);
                    setCurrentYear((y) => y - 1);
                  } else {
                    setCurrentMonth((m) => m - 1);
                  }
                }}
                className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <h3 className="text-base font-bold text-slate-900 dark:text-white font-mono min-w-32 text-center">
                {monthName} {currentYear}
              </h3>

              <button
                onClick={() => {
                  if (currentMonth === 11) {
                    setCurrentMonth(0);
                    setCurrentYear((y) => y + 1);
                  } else {
                    setCurrentMonth((m) => m + 1);
                  }
                }}
                className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ChevronRight className="w-4 h-4" />
              </button>

              <button
                onClick={() => {
                  setCurrentMonth(2); // March 2026
                  setCurrentYear(2026);
                }}
                className="px-2.5 py-1 text-xs font-semibold rounded-md bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300"
              >
                Today
              </button>
            </div>

            {/* View Mode & Export Tools */}
            <div className="flex items-center gap-2">
              <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-lg text-xs font-semibold">
                <button
                  onClick={() => setCalendarViewMode('grid')}
                  className={`px-3 py-1 rounded-md transition-colors ${
                    calendarViewMode === 'grid'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  Monthly Grid
                </button>
                <button
                  onClick={() => setCalendarViewMode('table')}
                  className={`px-3 py-1 rounded-md transition-colors ${
                    calendarViewMode === 'table'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  Log Table
                </button>
              </div>

              {canExportDossier && (
                <>
                  <button
                    onClick={handleExportCalendarCSV}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300"
                    title="Export Attendance to CSV"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-500" />
                    CSV
                  </button>
                  <button
                    onClick={() => window.print()}
                    className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
                    title="Print Calendar Record"
                  >
                    <Printer className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Color-Coded Legend */}
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-400">
            <span className="font-semibold text-slate-800 dark:text-slate-200">Legend:</span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded bg-emerald-500"></span> Present
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded bg-amber-500"></span> Late Punch
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded bg-purple-500"></span> Half Day
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded bg-orange-500"></span> On Leave
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded bg-indigo-500"></span> WFH / Field / Official
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded bg-sky-500"></span> Statutory Holiday
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded bg-rose-500"></span> Absent / Missed
            </span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 rounded bg-slate-300 dark:bg-slate-700"></span> Weekly Off
            </span>
          </div>

          {/* Shift, Hours, Overtime, Leave Balance & Corrections Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Assigned Shift & Weekly Off
              </div>
              <div className="text-xs font-bold text-slate-900 dark:text-white mt-0.5 truncate">
                {currentShift.name}
              </div>
              <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums">
                {formatTimeDisplay12h(currentShift.startTime)} – {formatTimeDisplay12h(currentShift.endTime)} · {currentShift.weeklyOffRule}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                {monthName} Effective & OT Hours
              </div>
              <div className="text-sm font-bold font-mono text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {totalMonthHours.toFixed(1)} hrs{' '}
                <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                  (+{totalMonthOT.toFixed(1)} OT)
                </span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {currentMonthRecords.length} logged days · {applicableMonthHolidays.length} holidays
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Leave Balances (Avail)
              </div>
              <div className="text-xs font-mono font-bold text-slate-900 dark:text-white mt-1 tabular-nums flex flex-wrap gap-2">
                <span className="text-emerald-600 dark:text-emerald-400">
                  CL: {empBalance?.casualLeave.available ?? 0}
                </span>
                <span className="text-blue-600 dark:text-blue-400">
                  SL: {empBalance?.sickLeave.available ?? 0}
                </span>
                <span className="text-indigo-600 dark:text-indigo-400">
                  EL: {empBalance?.earnedLeave.available ?? 0}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {empLeaves.length} total leave requests
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Corrections & Passes
              </div>
              <div className="text-sm font-bold font-mono text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {empCorrections.length} Corrections · {empMovements.length} Passes
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {empCorrections.filter((c) => c.status === 'Pending').length} pending approval
              </div>
            </div>
          </div>

          {/* Grid View */}
          {calendarViewMode === 'grid' ? (
            <div className="grid grid-cols-7 gap-2">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div
                  key={d}
                  className="text-center font-bold text-xs uppercase tracking-wider text-slate-400 py-2 border-b border-slate-100 dark:border-slate-800"
                >
                  {d}
                </div>
              ))}

              {/* Offset blanks */}
              {Array.from({ length: firstDayOfWeek }).map((_, i) => (
                <div key={`blank-${i}`} className="min-h-24 p-2 rounded-xl bg-slate-50/50 dark:bg-slate-900/30 opacity-40"></div>
              ))}

              {/* Days of month */}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const dayNum = i + 1;
                const dateStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                const dayShift = getApplicableShift(
                  activeEmployee.id,
                  dateStr,
                  employees,
                  shifts,
                  shiftAssignments
                );
                const holidayObj = getHolidayForDate(dateStr, activeEmployee, holidays);
                const weeklyOff = isWeeklyOffDate(dateStr, dayShift);
                const record = getRecordForDate(dayNum);
                const colorClasses = getDayStatusColor(record, Boolean(holidayObj), weeklyOff);

                return (
                  <div
                    key={dayNum}
                    onClick={() => {
                      if (record) setSelectedDayRecord(record);
                    }}
                    className={`min-h-24 p-2.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${colorClasses} hover:shadow-md`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold tabular-nums">{dayNum}</span>
                      {record && record.biometricScore ? (
                        <span className="text-[9px] font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {record.biometricScore}%
                        </span>
                      ) : record && (record.overtimeHours || 0) > 0 ? (
                        <span className="text-[9px] font-mono font-bold text-blue-600 dark:text-blue-400">
                          +{record.overtimeHours}h OT
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-1 text-[10px] space-y-0.5">
                      {record ? (
                        <>
                          <div className="font-semibold uppercase tracking-tight truncate">
                            {record.status.replace(/_/g, ' ')}
                          </div>
                          {record.punchIn && (
                            <div className="font-mono text-[9px] text-slate-600 dark:text-slate-400 tabular-nums">
                              In: {record.punchIn}
                            </div>
                          )}
                          {record.punchOut && (
                            <div className="font-mono text-[9px] text-slate-600 dark:text-slate-400 tabular-nums">
                              Out: {record.punchOut}
                            </div>
                          )}
                        </>
                      ) : holidayObj ? (
                        <span className="text-[9px] font-semibold block truncate" title={holidayObj.name}>
                          {holidayObj.name}
                        </span>
                      ) : weeklyOff ? (
                        <span className="text-[9px] text-slate-400">Weekly Off</span>
                      ) : (
                        <span className="text-[9px] text-slate-300 dark:text-slate-600 italic">No record</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* Log Table View */
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-sans">
                    <th className="pb-2.5 font-semibold">Date</th>
                    <th className="pb-2.5 font-semibold">Shift</th>
                    <th className="pb-2.5 font-semibold">Status</th>
                    <th className="pb-2.5 font-semibold">Punch In</th>
                    <th className="pb-2.5 font-semibold">Punch Out</th>
                    <th className="pb-2.5 font-semibold">Effective / OT</th>
                    <th className="pb-2.5 font-semibold">Method</th>
                    <th className="pb-2.5 font-semibold">Location / Reader</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {empAttendance.map((rec) => (
                    <tr
                      key={rec.id}
                      onClick={() => setSelectedDayRecord(rec)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                        {rec.date}
                      </td>
                      <td className="py-2.5 font-sans text-[11px] text-slate-500 truncate max-w-36">
                        {rec.shiftName || currentShift.code}
                      </td>
                      <td className="py-2.5 font-sans">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                          {rec.status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-2.5 text-slate-700 dark:text-slate-300 tabular-nums">{rec.punchIn || '--:--'}</td>
                      <td className="py-2.5 text-slate-700 dark:text-slate-300 tabular-nums">{rec.punchOut || '--:--'}</td>
                      <td className="py-2.5 font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {(rec.effectiveHours ?? rec.workingHours).toFixed(2)} hrs
                        {(rec.overtimeHours || 0) > 0 && (
                          <span className="ml-1 text-blue-600 dark:text-blue-400">(+{rec.overtimeHours} OT)</span>
                        )}
                      </td>
                      <td className="py-2.5 uppercase font-sans text-[11px] text-slate-500">{rec.method}</td>
                      <td className="py-2.5 font-sans text-slate-600 dark:text-slate-400 text-[11px] truncate max-w-44">
                        {rec.location || `${activeEmployee.branchName} Biometric Reader`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Holidays, Leave Requests & Attendance Corrections Summary */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Recent Leave Applications ({empLeaves.length})
              </h4>
              {empLeaves.length === 0 ? (
                <p className="text-xs text-slate-400 italic">No leave applications on record.</p>
              ) : (
                <div className="space-y-2">
                  {empLeaves.slice(0, 4).map((l) => (
                    <div
                      key={l.id}
                      className="flex items-center justify-between text-xs p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    >
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">{l.leaveType}</div>
                        <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                          {l.fromDate} → {l.toDate} ({l.days}d)
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {l.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                Attendance Corrections & {monthName} Holidays
              </h4>
              {empCorrections.length === 0 && applicableMonthHolidays.length === 0 ? (
                <p className="text-xs text-slate-400 italic">No corrections or holidays for this month.</p>
              ) : (
                <div className="space-y-2">
                  {applicableMonthHolidays.map((h) => (
                    <div
                      key={h.id}
                      className="flex items-center justify-between text-xs p-2 rounded-lg bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800"
                    >
                      <div>
                        <div className="font-semibold text-sky-900 dark:text-sky-200">{h.name}</div>
                        <div className="text-[11px] font-mono text-sky-700 dark:text-sky-400">{h.date} · {h.holidayType}</div>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-sky-100 dark:bg-sky-900 text-sky-700 dark:text-sky-300">
                        Holiday
                      </span>
                    </div>
                  ))}
                  {empCorrections.slice(0, 3).map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between text-xs p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    >
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">{c.correctionType}</div>
                        <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                          {c.date}: {c.requestedInTime} – {c.requestedOutTime}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300">
                        {c.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <DossierOverviewTab
          employee={activeEmployee}
          empTools={empTools}
          empProbation={empProbation}
          onSwitchTab={setActiveTab}
          canSeeFinancialDetails={Boolean(canSeeFinancialDetails)}
          onOpenChangeRole={
            canChangeActiveEmployeeRole ? () => setIsChangeRoleModalOpen(true) : undefined
          }
        />
      )}

      {/* TAB 3: BANK & STATUTORY */}
      {activeTab === 'bank_statutory' && canSeeFinancialDetails && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Employee Bank &amp; Payment Mandate Details
                </h3>
                <p className="text-xs text-slate-500">
                  Canonical bank disbursement particulars synced with Onboarding, Payroll Register, Salary Payments, and Full &amp; Final.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <span
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                    resolveSalaryPaymentMethod(activeEmployee) === 'Cash'
                      ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                      : 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800'
                  }`}
                >
                  Method: {resolveSalaryPaymentMethod(activeEmployee)}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                    activeEmployee.bankVerificationStatus === 'Verified'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                      : activeEmployee.bankVerificationStatus === 'Rejected'
                      ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800'
                      : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                  }`}
                >
                  Bank Status: {activeEmployee.bankVerificationStatus || 'Pending'}
                </span>
                {canEditBankDetails && (
                  <button
                    type="button"
                    onClick={openBankEditModal}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Edit Payment &amp; Bank Details
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs font-mono">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] text-slate-400 font-sans block mb-1">Bank Name</span>
                <strong className="text-slate-800 dark:text-slate-200 text-sm font-sans">
                  {activeEmployee.bankName || 'Not Provided'}
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] text-slate-400 font-sans block mb-1">Account Holder Name</span>
                <strong className="text-slate-800 dark:text-slate-200 text-sm font-sans">
                  {activeEmployee.accountHolderName || activeEmployee.fullName}
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] text-slate-400 font-sans">Bank Account Number</span>
                  <button
                    type="button"
                    onClick={() => setShowFullAccountNumber((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-[10px] font-sans font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                    title={showFullAccountNumber ? 'Mask Account Number' : 'Reveal Account Number'}
                  >
                    {showFullAccountNumber ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    {showFullAccountNumber ? 'Mask' : 'Reveal'}
                  </button>
                </div>
                <strong className="text-slate-800 dark:text-slate-200 text-sm">
                  {showFullAccountNumber
                    ? activeEmployee.accountNumber || 'Not Provided'
                    : maskAccountNumber(activeEmployee.accountNumber)}
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] text-slate-400 font-sans block mb-1">IFSC Code</span>
                <strong className="text-slate-800 dark:text-slate-200 text-sm">
                  {activeEmployee.ifscCode || 'Not Provided'}
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] text-slate-400 font-sans block mb-1">Bank Branch</span>
                <strong className="text-slate-800 dark:text-slate-200 text-sm font-sans">
                  {activeEmployee.bankBranch || activeEmployee.branchName || 'Not Provided'}
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] text-slate-400 font-sans block mb-1">Account Type</span>
                <strong className="text-slate-800 dark:text-slate-200 text-sm font-sans">
                  {activeEmployee.accountType || 'Salary Account'}
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] text-slate-400 font-sans block mb-1">Payment Mode</span>
                <strong className="text-slate-800 dark:text-slate-200 text-sm font-sans">
                  {activeEmployee.paymentMode || 'NEFT'}
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] text-slate-400 font-sans block mb-1">Bank Verification</span>
                <strong className="text-slate-800 dark:text-slate-200 text-sm font-sans">
                  {activeEmployee.bankVerificationStatus || 'Pending'}
                </strong>
                {activeEmployee.bankVerifiedBy && (
                  <span className="block text-[10px] font-sans text-slate-500 mt-0.5">
                    By {activeEmployee.bankVerifiedBy}
                    {activeEmployee.bankVerifiedAt ? ` (${activeEmployee.bankVerifiedAt.split('T')[0]})` : ''}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4">
            {(() => {
              const statMap = employeeMappings[activeEmployee.id];
              const pfApp = statMap ? statMap.pfApplicable : Boolean(activeEmployee.pfApplicable);
              const esiApp = statMap ? statMap.esiApplicable : Boolean(activeEmployee.esiApplicable);
              const pfMemberId = statMap?.pfMemberId ?? activeEmployee.pfMemberId ?? '—';
              const pfUan = statMap?.pfUanNumber ?? activeEmployee.pfUanNumber ?? '—';
              const pfJoin = statMap?.pfJoiningDate ?? activeEmployee.pfJoiningDate ?? activeEmployee.joiningDate ?? '—';
              const pfBasis = statMap?.pfContributionBasis ?? activeEmployee.pfContributionBasis ?? 'Basic';
              const pfWage = statMap?.pfWage ?? activeEmployee.pfWage ?? activeEmployee.basicSalary;
              const empPfRate = statMap?.employeePfRate ?? activeEmployee.employeePfRate ?? 12;
              const erPfRate = statMap?.employerPfRate ?? activeEmployee.employerPfRate ?? 12;
              const epsApp = statMap?.epsApplicable ?? activeEmployee.epsApplicable ?? true;
              const esiNo = statMap?.esiNumber ?? activeEmployee.esiNumber ?? '—';
              const esiJoin = statMap?.esiJoiningDate ?? activeEmployee.esiJoiningDate ?? activeEmployee.joiningDate ?? '—';
              const esiBasis = statMap?.esiContributionBasis ?? activeEmployee.esiContributionBasis ?? 'Gross Salary';
              const esiWage = statMap?.esiWage ?? activeEmployee.esiWage ?? activeEmployee.grossSalary;
              const empEsiRate = statMap?.employeeEsiRate ?? activeEmployee.employeeEsiRate ?? 0.75;
              const erEsiRate = statMap?.employerEsiRate ?? activeEmployee.employerEsiRate ?? 3.25;
              const canConfigureStatutory =
                roleGroup === 'super_admin' ||
                roleGroup === 'hr_manager' ||
                roleGroup === 'finance_manager' ||
                can('employee_mapping', 'edit');

              return (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      Indian Statutory Registrations &amp; PF / ESI Mapping
                    </h3>
                    {canConfigureStatutory && (
                      <button
                        type="button"
                        onClick={() =>
                          openEmployeeMappingFor({ employeeId: activeEmployee.id, tab: 'statutory' })
                        }
                        className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-semibold transition-colors"
                      >
                        Configure PF &amp; ESI
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs font-mono">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                      <span className="text-[10px] text-slate-400 font-sans block mb-1">Permanent Account Number (PAN)</span>
                      <strong className="text-slate-800 dark:text-slate-200 text-sm">{activeEmployee.panNumber}</strong>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                      <span className="text-[10px] text-slate-400 font-sans block mb-1">Aadhaar UIDAI (12-Digit)</span>
                      <strong className="text-slate-800 dark:text-slate-200 text-sm">{activeEmployee.aadhaarNumber}</strong>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                      <span className="text-[10px] text-slate-400 font-sans block mb-1">Income Tax Regime / PT</span>
                      <strong className="text-slate-800 dark:text-slate-200 text-sm font-sans">
                        {activeEmployee.taxRegime || 'New'} Regime · PT: {activeEmployee.ptApplicable !== false ? 'Yes' : 'No'}
                      </strong>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                      <span className="text-[10px] text-slate-400 font-sans block mb-1">Monthly Gross Remuneration</span>
                      <strong className="text-emerald-600 dark:text-emerald-400 text-sm">
                        ₹{activeEmployee.grossSalary.toLocaleString('en-IN')}
                      </strong>
                    </div>
                  </div>

                  {/* Structured PF & ESI Cards */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800 dark:text-slate-200">Provident Fund (EPFO / PF)</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            pfApp
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {pfApp ? 'PF Applicable: Yes' : 'PF Applicable: No'}
                        </span>
                      </div>
                      {pfApp ? (
                        <div className="grid grid-cols-2 gap-2.5 font-mono text-[11px]">
                          <div>
                            <span className="font-sans text-[10px] text-slate-400 block">PF Member ID</span>
                            <strong className="text-slate-800 dark:text-slate-200 break-all">{pfMemberId || '—'}</strong>
                          </div>
                          <div>
                            <span className="font-sans text-[10px] text-slate-400 block">UAN</span>
                            <strong className="text-slate-800 dark:text-slate-200">{pfUan || '—'}</strong>
                          </div>
                          <div>
                            <span className="font-sans text-[10px] text-slate-400 block">PF Joining Date</span>
                            <strong className="text-slate-800 dark:text-slate-200">{pfJoin || '—'}</strong>
                          </div>
                          <div>
                            <span className="font-sans text-[10px] text-slate-400 block">Basis &amp; PF Wage</span>
                            <strong className="text-slate-800 dark:text-slate-200 font-sans">
                              {pfBasis} (₹{(pfWage || 0).toLocaleString('en-IN')})
                            </strong>
                          </div>
                          <div>
                            <span className="font-sans text-[10px] text-slate-400 block">Emp / Employer PF %</span>
                            <strong className="text-slate-800 dark:text-slate-200">
                              {empPfRate}% / {erPfRate}%
                            </strong>
                          </div>
                          <div>
                            <span className="font-sans text-[10px] text-slate-400 block">EPS Applicable</span>
                            <strong className="text-slate-800 dark:text-slate-200 font-sans">
                              {epsApp ? 'Yes (8.33%)' : 'No'}
                            </strong>
                          </div>
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500">
                          PF is disabled for this employee. Payroll PF employee deduction and employer contribution are ₹0.
                        </p>
                      )}
                    </div>

                    <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800 dark:text-slate-200">Employee State Insurance (ESIC / ESI)</span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            esiApp
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {esiApp ? 'ESI Applicable: Yes' : 'ESI Applicable: No'}
                        </span>
                      </div>
                      {esiApp ? (
                        <div className="grid grid-cols-2 gap-2.5 font-mono text-[11px]">
                          <div>
                            <span className="font-sans text-[10px] text-slate-400 block">ESI Number</span>
                            <strong className="text-slate-800 dark:text-slate-200 break-all">{esiNo || '—'}</strong>
                          </div>
                          <div>
                            <span className="font-sans text-[10px] text-slate-400 block">ESI Joining Date</span>
                            <strong className="text-slate-800 dark:text-slate-200">{esiJoin || '—'}</strong>
                          </div>
                          <div>
                            <span className="font-sans text-[10px] text-slate-400 block">Basis &amp; ESI Wage</span>
                            <strong className="text-slate-800 dark:text-slate-200 font-sans">
                              {esiBasis} (₹{(esiWage || 0).toLocaleString('en-IN')})
                            </strong>
                          </div>
                          <div>
                            <span className="font-sans text-[10px] text-slate-400 block">Emp / Employer ESI %</span>
                            <strong className="text-slate-800 dark:text-slate-200">
                              {empEsiRate}% / {erEsiRate}%
                            </strong>
                          </div>
                        </div>
                      ) : (
                        <p className="text-[11px] text-slate-500">
                          ESI is disabled for this employee. Payroll ESI employee deduction and employer contribution are ₹0.
                        </p>
                      )}
                    </div>
                  </div>
                </>
              );
            })()}
          </div>

          {isBankModalOpen && canEditBankDetails && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl p-6 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                      Update Employee Bank &amp; Payment Details — {activeEmployee.fullName} ({activeEmployee.id})
                    </h4>
                    <p className="text-xs text-slate-500">
                      Updates canonical Employee Master bank particulars used across Payroll and Disbursements.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsBankModalOpen(false)}
                    className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleSaveBankDetails} className="space-y-4 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Salary Payment Method *
                      </label>
                      <select
                        value={bankForm.salaryPaymentMethod}
                        onChange={(e) =>
                          setBankForm((p) => ({
                            ...p,
                            salaryPaymentMethod: e.target.value as SalaryPaymentMethod,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-semibold"
                      >
                        {SUPPORTED_SALARY_PAYMENT_METHODS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {bankForm.salaryPaymentMethod === 'Cash'
                        ? 'Cash salary enabled: Bank account details are optional. Disbursement will use Cash Receipt & Employee Acknowledgement workflow.'
                        : 'Bank details will be used for Payroll Register, Bank-wise grouping, and Bank Upload Preparation.'}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Bank Name {bankForm.salaryPaymentMethod === 'Cash' ? '(Optional)' : '*'}
                      </label>
                      <input
                        type="text"
                        required={bankForm.salaryPaymentMethod !== 'Cash'}
                        value={bankForm.bankName}
                        onChange={(e) => setBankForm((p) => ({ ...p, bankName: e.target.value }))}
                        placeholder="e.g., HDFC Bank Ltd"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Account Holder Name {bankForm.salaryPaymentMethod === 'Cash' ? '(Optional)' : '*'}
                      </label>
                      <input
                        type="text"
                        required={bankForm.salaryPaymentMethod !== 'Cash'}
                        value={bankForm.accountHolderName}
                        onChange={(e) => setBankForm((p) => ({ ...p, accountHolderName: e.target.value }))}
                        placeholder="Name as per bank records"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Bank Account Number {bankForm.salaryPaymentMethod === 'Cash' ? '(Optional)' : '*'}
                      </label>
                      <input
                        type="text"
                        required={bankForm.salaryPaymentMethod !== 'Cash'}
                        value={bankForm.accountNumber}
                        onChange={(e) => setBankForm((p) => ({ ...p, accountNumber: e.target.value }))}
                        placeholder="Account Number"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        IFSC Code {bankForm.salaryPaymentMethod === 'Cash' ? '(Optional)' : '*'}
                      </label>
                      <input
                        type="text"
                        required={bankForm.salaryPaymentMethod !== 'Cash'}
                        value={bankForm.ifscCode}
                        onChange={(e) => setBankForm((p) => ({ ...p, ifscCode: e.target.value.toUpperCase() }))}
                        placeholder="e.g., HDFC0000123"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono uppercase"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Bank Branch
                      </label>
                      <input
                        type="text"
                        value={bankForm.bankBranch}
                        onChange={(e) => setBankForm((p) => ({ ...p, bankBranch: e.target.value }))}
                        placeholder="e.g., Bapuji Nagar, Bhubaneswar"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Account Type
                      </label>
                      <select
                        value={bankForm.accountType}
                        onChange={(e) =>
                          setBankForm((p) => ({ ...p, accountType: e.target.value as BankAccountType }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                      >
                        {SUPPORTED_ACCOUNT_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Preferred Transfer Mode
                      </label>
                      <select
                        value={bankForm.paymentMode}
                        disabled={bankForm.salaryPaymentMethod === 'Cash'}
                        onChange={(e) =>
                          setBankForm((p) => ({ ...p, paymentMode: e.target.value as PaymentMode }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-60"
                      >
                        {SUPPORTED_PAYMENT_MODES.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Bank Verification Status
                      </label>
                      <select
                        value={bankForm.bankVerificationStatus}
                        disabled={!canVerifyBankDetails}
                        onChange={(e) =>
                          setBankForm((p) => ({
                            ...p,
                            bankVerificationStatus: e.target.value as BankVerificationStatus,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-60"
                      >
                        <option value="Pending">Pending</option>
                        <option value="Verified">Verified</option>
                        <option value="Rejected">Rejected</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setIsBankModalOpen(false)}
                      className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                    >
                      Save Bank Details
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 9: ELECTRICAL TOOLS */}
      {activeTab === 'electrical_tools' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white pb-2 border-b border-slate-200 dark:border-slate-800">
            ⚡ Electrical Measurement Tools & Hardware Currently in Custody
          </h3>
          {empTools.length > 0 ? (
            <div className="space-y-3">
              {empTools.map((tool) => (
                <div
                  key={tool.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between text-xs"
                >
                  <div>
                    <h5 className="font-bold text-sm text-slate-900 dark:text-white">{tool.name}</h5>
                    <div className="font-mono text-slate-500 mt-0.5">
                      {tool.assetCode} · Serial: {tool.serialNumber} · Brand: {tool.brand}
                    </div>
                    <div className="text-slate-400 text-[11px] mt-1">
                      NABL Metrology Lab: <strong className="text-slate-700 dark:text-slate-300">{tool.calibrationLab}</strong>
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <span className="inline-block px-2.5 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                      {tool.status}
                    </span>
                    <div className="text-[11px] text-slate-500 mt-1">Expected Return: {tool.expectedReturnDate}</div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 italic">No electrical lab tools currently checked out by this employee.</p>
          )}
        </div>
      )}

      {/* TAB 11: STAFF MOVEMENT HISTORY */}
      {activeTab === 'staff_movement' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Staff Movement & Official Gate Pass History
              </h3>
              <p className="text-xs text-slate-500">
                Real-time movement passes, outside durations, overdue tracking, and tool custody logs for {activeEmployee.fullName}.
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs font-mono tabular-nums">
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                Total: {empMovements.length}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-semibold">
                Out Now: {empMovements.filter((m) => m.status === 'Out' || m.status === 'Out of Office').length}
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-semibold">
                Duration: {empMovements.reduce((s, m) => s + (m.movementDurationMinutes || 0), 0)} min
              </span>
            </div>
          </div>

          {empMovements.length === 0 ? (
            <p className="text-xs text-slate-400 italic py-4">No staff movement passes issued for this employee.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="pb-2.5 font-semibold">Pass #</th>
                    <th className="pb-2.5 font-semibold">Type & Destination</th>
                    <th className="pb-2.5 font-semibold">Window</th>
                    <th className="pb-2.5 font-semibold">Actual Return</th>
                    <th className="pb-2.5 font-semibold">Duration / Overdue</th>
                    <th className="pb-2.5 font-semibold">Tools Attached</th>
                    <th className="pb-2.5 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {empMovements.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 font-mono font-bold text-slate-800 dark:text-slate-200">
                        <div>{m.passNumber}</div>
                        <div className="text-[10px] font-normal text-slate-400">{m.date || '2026-03-30'}</div>
                      </td>
                      <td className="py-3">
                        <div className="font-semibold text-slate-900 dark:text-white">{m.movementType}</div>
                        <div className="text-[11px] text-slate-500">{m.destination}</div>
                        {m.customerDetails && (
                          <div className="text-[10px] text-blue-700 font-medium">
                            Customer: {m.customerDetails.customerName}
                            {m.customerDetails.billInvoiceNumber ? ` · Invoice: ${m.customerDetails.billInvoiceNumber}` : ''}
                            {m.customerDetails.salesOrderNumber ? ` · SO: ${m.customerDetails.salesOrderNumber}` : ''}
                          </div>
                        )}
                        <div className="text-[10px] text-slate-400 truncate max-w-52">{m.reason}</div>
                      </td>
                      <td className="py-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {m.departureTime} → {m.expectedReturnTime}
                      </td>
                      <td className="py-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {m.actualReturnTime || '—'}
                      </td>
                      <td className="py-3 font-mono tabular-nums">
                        {m.movementDurationMinutes !== undefined ? (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            {m.movementDurationMinutes} mins
                          </span>
                        ) : (
                          '—'
                        )}
                        {(m.overdueMinutes || 0) > 0 && (
                          <div className="text-[10px] text-rose-600 dark:text-rose-400 font-bold">
                            +{m.overdueMinutes}m overdue
                          </div>
                        )}
                      </td>
                      <td className="py-3 text-[11px] text-slate-600 dark:text-slate-400">
                        {m.itemsTaken?.length ? (
                          <div className="space-y-1">
                            {m.itemsTaken.map((it) => (
                              <div key={it.id}>
                                {it.toolId && <span className="font-mono text-blue-700 mr-1">[{it.toolId}]</span>}
                                <span className="font-medium text-slate-800 dark:text-slate-200">{it.itemName}</span>
                                {' '}(Out: {it.quantity}
                                {typeof it.returnedQuantity === 'number'
                                  ? `, Ret: ${it.returnedQuantity}/${it.quantity}${(it.missingQuantity || 0) > 0 ? `, Miss: ${it.missingQuantity}` : ''}, ${it.returnCondition || 'Good'}`
                                  : ''}
                                )
                              </div>
                            ))}
                          </div>
                        ) : m.outsideToolsAttached?.length ? (
                          m.outsideToolsAttached.join(', ')
                        ) : (
                          'None'
                        )}
                        {(m.returnConfirmedBy || m.returnVerifiedBy) && (
                          <div className="text-[10px] text-emerald-700 font-medium mt-0.5">
                            Return Confirmed By: {m.returnConfirmedByName || m.returnVerifiedBy}
                            {m.returnConfirmedBy ? ` (${m.returnConfirmedBy})` : ''}
                            {(m.returnConfirmedAt || m.returnVerifiedAt) ? ` · ${m.returnConfirmedAt || m.returnVerifiedAt}` : ''}
                          </div>
                        )}
                        {(m.adminVerificationStatus || m.verificationStatus || m.hrVerificationStatus) && (
                          <div className="text-[10px] text-slate-600 mt-0.5 flex flex-wrap gap-1.5">
                            <span className={m.adminVerificationStatus === 'Verified' ? 'text-sky-700 font-semibold' : m.adminVerificationStatus === 'Verification Issue' ? 'text-rose-600 font-semibold' : ''}>
                              Admin: {m.adminVerificationStatus || 'Pending'}
                            </span>
                            <span>·</span>
                            <span className={m.hrVerificationStatus === 'Verified' ? 'text-indigo-700 font-semibold' : m.hrVerificationStatus === 'Verification Issue' ? 'text-rose-600 font-semibold' : ''}>
                              HR: {m.hrVerificationStatus || 'Pending'}
                            </span>
                            <span>·</span>
                            <span className={m.verificationStatus === 'Verified' ? 'text-blue-700 font-semibold' : m.verificationStatus === 'Verification Issue' ? 'text-rose-600 font-semibold' : ''}>
                              Super Admin: {m.verificationStatus || 'Pending'}
                            </span>
                          </div>
                        )}
                        {(m.hasDiscrepancy || m.discrepancySummary) && (
                          <div className={`text-[10px] mt-0.5 font-medium ${m.verificationIssueResolved ? 'text-emerald-700' : 'text-rose-600'}`}>
                            {m.verificationIssueResolved ? 'Resolved: ' : 'Discrepancy: '}
                            {m.discrepancySummary}
                          </div>
                        )}
                      </td>
                      <td className="py-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                            m.status === 'Completed' || m.status === 'Returned'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : m.status === 'Verified'
                              ? 'bg-sky-50 text-sky-700 border-sky-200'
                              : m.status === 'Return Confirmed'
                              ? 'bg-teal-50 text-teal-700 border-teal-200'
                              : m.status === 'Item Discrepancy' ||
                                m.status === 'Returned - Damaged' ||
                                m.status === 'Rejected' ||
                                m.status === 'Cancelled'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : m.status === 'Return Pending' ||
                                m.status === 'Return Verification' ||
                                m.status === 'Verification Required' ||
                                m.status === 'Returned - Verification Required'
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          {m.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 12: UNIFIED ACTIVITY & DAY TIMELINE */}
      {activeTab === 'activity_timeline' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-6">
          <div className="pb-3 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Activity & Chronological Day Timeline
              </h3>
              <p className="text-xs text-slate-500">
                Complete audit of punches, breaks, official movements, leave approvals, and admin overrides for {activeEmployee.fullName}.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {empAttendance.length} Days · {empAudits.length} Audit Events
            </span>
          </div>

          {/* Unified Chronological Employee Activity Feed */}
          <DossierUnifiedActivityFeed
            employee={activeEmployee}
            empAttendance={empAttendance}
            empAudits={empAudits}
            empMovements={empMovements}
          />

          {/* Daily Punch Timelines */}
          <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Daily Attendance & Movement Timelines
            </h4>
            {empAttendance.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No attendance timeline records available.</p>
            ) : (
              <div className="space-y-3">
                {empAttendance.slice(0, 8).map((rec) => (
                  <div
                    key={rec.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                          {rec.date}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          {rec.status.replace(/_/g, ' ')}
                        </span>
                        {rec.shiftName && (
                          <span className="text-[11px] text-slate-500">{rec.shiftName}</span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                        In: <strong>{rec.punchIn || '--:--'}</strong> · Out: <strong>{rec.punchOut || '--:--'}</strong> · Net:{' '}
                        <strong className="text-emerald-600 dark:text-emerald-400">
                          {(rec.effectiveHours ?? rec.workingHours).toFixed(2)}h
                        </strong>
                      </div>
                    </div>

                    {rec.timeline && rec.timeline.length > 0 ? (
                      <div className="pl-3 border-l-2 border-emerald-500/40 space-y-1.5">
                        {rec.timeline.map((ev) => (
                          <div key={ev.id} className="flex items-start justify-between gap-3 text-xs">
                            <div>
                              <span className="font-semibold text-slate-800 dark:text-slate-200">{ev.title}</span>
                              {ev.details && (
                                <span className="text-slate-500 ml-2 text-[11px]">({ev.details})</span>
                              )}
                            </div>
                            <span className="font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
                              {ev.timestamp}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-500">
                        Method: <span className="uppercase font-semibold">{rec.method}</span> · Location: {rec.location || 'HQ'}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Audit Events */}
          <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Time & Attendance Audit Events ({empAudits.length})
            </h4>
            {empAudits.length === 0 ? (
              <p className="text-xs text-slate-400 italic">No audit events recorded for this employee yet.</p>
            ) : (
              <div className="space-y-2">
                {empAudits.slice(0, 10).map((aud) => (
                  <div
                    key={aud.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-900 dark:text-white">{aud.action}</span>
                      <span className="text-slate-500 ml-2">by {aud.user} ({aud.role})</span>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {aud.previousValue} → <span className="text-emerald-600 dark:text-emerald-400 font-medium">{aud.newValue}</span>
                      </div>
                      {aud.reason && <div className="text-[11px] text-slate-400">Reason: {aud.reason}</div>}
                    </div>
                    <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                      {aud.date} {aud.time}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
          {/* Probation Lifecycle Audit Events (preserved after Full-Time confirmation) */}
          {empProbation && empProbation.auditHistory && empProbation.auditHistory.length > 0 && (
            <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                Probation & Confirmation Audit History ({empProbation.auditHistory.length})
              </h4>
              <div className="space-y-2">
                {empProbation.auditHistory.map((aud) => (
                  <div
                    key={aud.id}
                    className="p-3 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200/80 dark:border-indigo-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-indigo-100 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-300">
                          {aud.stage}
                        </span>
                        <span className="font-bold text-slate-900 dark:text-white">{aud.action}</span>
                        <span className="text-slate-500">by {aud.actor}</span>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">{aud.details}</div>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                      {aud.timestamp}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: EMPLOYMENT & PROBATION DOSSIER HISTORY */}
      {activeTab === 'employment' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Employment Master & Lifecycle Record
                </h3>
                <p className="text-xs text-slate-500">
                  Official employment classification, reporting hierarchy, onboarding completion, and probation confirmation archive.
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-lg text-xs font-bold border self-start sm:self-auto ${
                  activeEmployee.employmentType === 'Full-time'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                    : 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                }`}
              >
                {activeEmployee.employmentType === 'Full-time'
                  ? 'Full-Time Staff (Confirmed)'
                  : activeEmployee.employmentType}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] text-slate-400 block mb-1">Employee Code / Status</span>
                <strong className="font-mono text-slate-900 dark:text-white">
                  {activeEmployee.employeeCode} · {activeEmployee.status}
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] text-slate-400 block mb-1">Date of Joining</span>
                <strong className="font-mono text-slate-900 dark:text-white">
                  {activeEmployee.joiningDate || activeEmployee.dateOfJoining}
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] text-slate-400 block mb-1">Department & Designation</span>
                <strong className="text-slate-900 dark:text-white">
                  {activeEmployee.designation} ({activeEmployee.department})
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] text-slate-400 block mb-1">Current Branch & Manager</span>
                <strong className="text-slate-900 dark:text-white">
                  {getBranchNameById(activeEmployee.branch, activeEmployee.branchName)} · {activeEmployee.reportingManager}
                </strong>
              </div>
            </div>

            {/* System Role & Immutable Role History inside Employment Tab */}
            <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    System Role &amp; Role History
                  </span>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Current Role:{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {activeEmployeeRoleLabel}
                    </strong>{' '}
                    <span className="text-slate-400">
                      (Separate from Designation: {activeEmployee.designation})
                    </span>
                  </div>
                </div>
                {canChangeActiveEmployeeRole && (
                  <button
                    type="button"
                    onClick={() => setIsChangeRoleModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Change Role
                  </button>
                )}
              </div>

              {activeRoleHistory.length === 0 ? (
                <div className="px-3 py-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-600 dark:text-slate-300">
                    Assigned Role: <strong className="text-slate-900 dark:text-white">{activeEmployeeRoleLabel}</strong> (No role changes recorded yet)
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">
                    Since {formatRoleEffectiveDate(activeEmployee.joiningDate || activeEmployee.dateOfJoining, 'short')}
                  </span>
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400">
                        <th className="py-2 px-3 font-semibold whitespace-nowrap">Date</th>
                        <th className="py-2 px-3 font-semibold whitespace-nowrap">Previous Role</th>
                        <th className="py-2 px-3 font-semibold whitespace-nowrap">New Role</th>
                        <th className="py-2 px-3 font-semibold whitespace-nowrap">Reason</th>
                        <th className="py-2 px-3 font-semibold whitespace-nowrap">Changed By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {activeRoleHistory.map((entry) => (
                        <tr key={entry.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                          <td className="py-2 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {formatRoleEffectiveDate(entry.effectiveDate, 'short')}
                          </td>
                          <td className="py-2 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {entry.previousRoleLabel}
                          </td>
                          <td className="py-2 px-3 font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                            {entry.newRoleLabel}
                          </td>
                          <td className="py-2 px-3 text-slate-700 dark:text-slate-200">
                            <div>{entry.reason}</div>
                            {entry.remarks && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {entry.remarks}
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            <div>{entry.changedBy}</div>
                            <div className="text-[10px] text-slate-400">{entry.changedByRoleLabel}</div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Branch History Timeline inside Employment Tab */}
            <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Branch Assignment & Transfer History
                </span>
                <span className="text-[11px] text-slate-500">
                  Current Branch: <strong className="text-slate-800 dark:text-slate-100">{getBranchNameById(activeEmployee.branch, activeEmployee.branchName)}</strong>
                </span>
              </div>
              <div className="space-y-1.5">
                {(() => {
                  const history = [...(activeEmployee.branchChangeHistory || [])].sort((a, b) =>
                    (a.effectiveDate || a.changedAt).localeCompare(b.effectiveDate || b.changedAt)
                  );
                  const joinDate = activeEmployee.joiningDate || activeEmployee.dateOfJoining || '2025-01-10';
                  const initialBranchName =
                    history.length > 0
                      ? history[0].previousBranchName || getBranchNameById(history[0].previousBranchId, activeEmployee.branchName)
                      : getBranchNameById(activeEmployee.branch, activeEmployee.branchName);

                  return (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                            {joinDate}
                          </span>
                          <span className="text-slate-400">—</span>
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            Joined {initialBranchName}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          Initial Assignment
                        </span>
                      </div>
                      {history.map((entry) => (
                        <div
                          key={entry.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                              {entry.effectiveDate || entry.changedAt.split('T')[0]}
                            </span>
                            <span className="text-slate-400">—</span>
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              Transferred to {entry.newBranchName || getBranchNameById(entry.newBranchId)}
                            </span>
                            {entry.reason && (
                              <span className="text-[11px] text-slate-500">({entry.reason})</span>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-400">
                            By {entry.changedBy} · {entry.source}
                          </span>
                        </div>
                      ))}
                    </>
                  );
                })()}
              </div>
            </div>

            {empOnboarding && (
              <div className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Onboarding Status: {empOnboarding.status} ({empOnboarding.onboardingStage || 'Completed Onboarding'})
                  </span>
                </div>
                {empOnboarding.onboardingCompletedAt && (
                  <span className="font-mono text-[11px] text-slate-500">
                    Completed: {empOnboarding.onboardingCompletedAt}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Compensation & Salary Revision History */}
          {canSeeFinancialDetails && <EmployeeCompensationSection employee={activeEmployee} />}

          {/* Probation & Confirmation Dossier History */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Probation & Confirmation Dossier History
                </h3>
                <p className="text-xs text-slate-500">
                  Complete probation timeline, training scores, attendance evaluation, mid-review, and HR confirmation records.
                </p>
              </div>
              {empProbation && (
                <span
                  className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                    empProbation.probationStatus === 'Confirmed Full-Time'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
                      : empProbation.probationStatus === 'Extended'
                      ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800'
                      : empProbation.probationStatus === 'Not Confirmed'
                      ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800'
                      : 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800'
                  }`}
                >
                  {empProbation.probationStatus}
                </span>
              )}
            </div>

            {!empProbation ? (
              <p className="text-xs text-slate-400 italic">
                No probation tracking record on file for this employee (direct full-time hire or onboarding still in progress).
              </p>
            ) : (
              <div className="space-y-5 text-xs">
                {/* Period & Outcome Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] text-slate-400">Probation Period</div>
                    <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                      {empProbation.probationPeriodMonths} Months
                    </div>
                    <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                      {empProbation.probationStartDate} → {empProbation.probationEndDate}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] text-slate-400">Weighted Probation Score</div>
                    <div className="font-bold font-mono text-base text-indigo-600 dark:text-indigo-400 mt-0.5">
                      {empProbationScore?.overallScore ?? 0}%
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Trainings: {empProbation.trainings.filter((t) => t.status === 'Completed').length}/{empProbation.trainings.length} · Feedbacks: {empProbation.feedbacks.length}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] text-slate-400">Real Attendance Evaluation</div>
                    <div className="font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                      {empAttendanceEval.hasRecords
                        ? `${empAttendanceEval.attendancePercentage}% (${empAttendanceEval.presentDays}/${empAttendanceEval.totalWorkingDays}d)`
                        : 'No punches recorded'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Late: {empAttendanceEval.lateArrivals} · Leave: {empAttendanceEval.leaveDays}d · Absent: {empAttendanceEval.absentDays}d
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                    <div className="text-[10px] text-slate-400">HR Final Decision</div>
                    <div className="font-bold text-slate-900 dark:text-white mt-0.5">
                      {empProbation.probationStatus}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {empProbation.confirmedAt
                        ? `${empProbation.confirmedAt} (${empProbation.confirmedBy || 'HR Admin'})`
                        : empProbation.newReviewDate
                        ? `Next Review: ${empProbation.newReviewDate}`
                        : 'In Review'}
                    </div>
                  </div>
                </div>

                {/* Attendance Evaluation & Confirmation Form Summary */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2">
                    <div className="font-bold text-slate-900 dark:text-white">Attendance Evaluation</div>
                    {empProbation.attendanceEvaluated ? (
                      <div className="space-y-1.5 text-slate-600 dark:text-slate-300">
                        <div>
                          Status:{' '}
                          <strong className="text-emerald-600 dark:text-emerald-400">
                            {empProbation.attendanceEvaluationStatus || 'Satisfactory'}
                          </strong>
                        </div>
                        {empProbation.attendanceEvaluationRemarks && (
                          <div>
                            <span className="text-slate-400">Remarks:</span>{' '}
                            {empProbation.attendanceEvaluationRemarks}
                          </div>
                        )}
                        <div className="text-[10px] text-slate-400">
                          Evaluated by {empProbation.attendanceEvaluatedBy} on{' '}
                          {empProbation.attendanceEvaluatedAt}
                        </div>
                      </div>
                    ) : (
                      <p className="text-slate-400 italic">Attendance evaluation not yet completed.</p>
                    )}
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2">
                    <div className="font-bold text-slate-900 dark:text-white">Final Confirmation Form & HR Remarks</div>
                    {empProbation.confirmationForm ? (
                      <div className="space-y-1.5 text-slate-600 dark:text-slate-300">
                        <div>
                          Performance: <strong>{empProbation.confirmationForm.employeePerformance}</strong> · Training:{' '}
                          <strong>{empProbation.confirmationForm.trainingStatus}</strong>
                        </div>
                        <div>
                          Manager Recommendation: <strong>{empProbation.confirmationForm.overallRecommendation}</strong>
                        </div>
                        {empProbation.confirmationForm.managerComments && (
                          <div><span className="text-slate-400">Manager Comments:</span> {empProbation.confirmationForm.managerComments}</div>
                        )}
                        {empProbation.reviewRemarks && (
                          <div><span className="text-slate-400">HR Remarks:</span> {empProbation.reviewRemarks}</div>
                        )}
                        <div className="text-[10px] text-slate-400">
                          Submitted by {empProbation.confirmationForm.submittedBy} ({empProbation.confirmationForm.submittedAt})
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-1 text-slate-500">
                        {empProbation.reviewRemarks ? (
                          <div>{empProbation.reviewRemarks}</div>
                        ) : (
                          <span className="italic text-slate-400">Confirmation form not yet submitted.</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Extension History */}
                {empProbation.extensionHistory && empProbation.extensionHistory.length > 0 && (
                  <div className="p-4 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 space-y-2">
                    <div className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Probation Extension History ({empProbation.extensionHistory.length})
                    </div>
                    {empProbation.extensionHistory.map((ext) => (
                      <div key={ext.id} className="text-[11px] text-slate-700 dark:text-slate-300 border-t border-amber-200/60 dark:border-amber-800/40 pt-1.5">
                        <strong>+{ext.extensionMonths} month(s)</strong> ({ext.previousEndDate} → {ext.newEndDate}) · Reason: {ext.reason} · Review Date: {ext.newReviewDate}
                      </div>
                    ))}
                  </div>
                )}

                {/* Probation Audit Trail */}
                {empProbation.auditHistory && empProbation.auditHistory.length > 0 && (
                  <div className="space-y-2">
                    <div className="font-bold text-slate-700 dark:text-slate-300">
                      Probation Decision & Activity Audit Log ({empProbation.auditHistory.length})
                    </div>
                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {empProbation.auditHistory.map((aud) => (
                        <div
                          key={aud.id}
                          className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-3"
                        >
                          <div>
                            <span className="font-semibold text-slate-900 dark:text-white">{aud.action}</span>
                            <span className="text-slate-400 ml-1.5">({aud.stage})</span>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">{aud.details}</div>
                          </div>
                          <div className="text-right font-mono text-[10px] text-slate-400 shrink-0">
                            <div>{aud.timestamp}</div>
                            <div>{aud.actor}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: PAYROLL & SLIPS */}
      {activeTab === 'payroll_slips' && canSeeFinancialDetails && (
        <DossierPayrollTab
          employee={activeEmployee}
          empPayroll={empPayroll}
          showToast={showToast}
        />
      )}

      {/* TAB 6: TASKS & PROJECTS */}
      {activeTab === 'tasks_projects' && (
        <DossierTasksProjectsTab
          employee={activeEmployee}
          projects={projects}
          empTasks={empTasks}
        />
      )}

      {/* TAB 7: PERFORMANCE */}
      {activeTab === 'performance' && (
        <DossierPerformanceTab
          employee={activeEmployee}
          empGoals={empGoals}
          empReviews={empReviews}
          empAppraisals={empAppraisals}
          attendancePercentage={empAttendanceEval.attendancePercentage ?? 0}
        />
      )}

      {/* TAB 8: TRAINING & LMS (Probation LMS, Courses & Certifications) */}
      {activeTab === 'training_lms' && (
        <DossierTrainingLmsTab
          employee={activeEmployee}
          empProbation={empProbation}
          empLmsSessions={empLmsSessions}
          lmsCourses={lmsCourses}
          showToast={showToast}
        />
      )}

      {/* TAB 10: SITE VISITS & GPS */}
      {activeTab === 'site_visits' && (
        <DossierSiteVisitsTab
          employee={activeEmployee}
          empVisits={empVisits}
        />
      )}

      {/* TAB 13: ASSETS & DOCUMENT VAULT */}
      {activeTab === 'assets_documents' && (
        <DossierAssetsVaultTab
          employee={activeEmployee}
          empAssets={empAssets}
          empDocs={empDocs}
          vaultDocuments={vaultDocuments}
          showToast={showToast}
        />
      )}

      {/* TAB 14: EMPLOYEE MAPPING (CANONICAL SINGLE SOURCE OF TRUTH) */}
      {activeTab === 'mapping' && (
        <EmployeeMappingEditor
          employee={activeEmployee}
          embedded
          onOpenEmployee={(empId) => {
            const target = accessibleEmployees.find((e) => e.id === empId);
            if (target) openDossier(target);
          }}
        />
      )}

      {/* Day Detail Modal for Clicked Date in Calendar */}
      {selectedDayRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-5 text-white max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-400" />
                <h4 className="font-bold text-sm text-white">
                  Attendance & Punch Audit: {selectedDayRecord.date}
                </h4>
              </div>
              <button
                onClick={() => setSelectedDayRecord(null)}
                className="p-1 rounded text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              {/* Selfie thumbnail */}
              {selectedDayRecord.selfieUrl && (
                <div className="relative aspect-4/3 rounded-xl overflow-hidden border border-slate-800">
                  <img
                    src={selectedDayRecord.selfieUrl}
                    alt="Selfie Biometric"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-2 left-2 bg-slate-900/90 border border-emerald-500/60 rounded px-2 py-0.5 text-[10px] font-mono text-emerald-400 font-bold flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3 text-emerald-400" />
                    MATCH: {selectedDayRecord.biometricScore}%
                  </div>
                </div>
              )}

              <div className="bg-slate-800/60 p-3 rounded-xl border border-slate-700/60 space-y-1.5 font-mono tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-400 font-sans">Status / Shift:</span>
                  <span className="font-bold text-emerald-400 uppercase font-sans">
                    {selectedDayRecord.status.replace(/_/g, ' ')} {selectedDayRecord.shiftName ? `· ${selectedDayRecord.shiftName}` : ''}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-sans">Punch-In / Punch-Out:</span>
                  <span className="font-bold text-emerald-400">
                    {selectedDayRecord.punchIn || '--:--'} → {selectedDayRecord.punchOut || '--:--'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-sans">Effective / Break / OT:</span>
                  <span className="text-white">
                    {(selectedDayRecord.effectiveHours ?? selectedDayRecord.workingHours).toFixed(2)}h net · {selectedDayRecord.breakMinutes || 0}m break · +{selectedDayRecord.overtimeHours || 0}h OT
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-sans">Late / Early Exit:</span>
                  <span className="text-amber-300">
                    {selectedDayRecord.lateMinutes || 0}m late · {selectedDayRecord.earlyExitMinutes || 0}m early
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-sans">Punch Method:</span>
                  <span className="uppercase text-slate-300">{selectedDayRecord.method}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-sans">Location / Reader:</span>
                  <span className="text-slate-300 font-sans truncate">{selectedDayRecord.location || 'HQ'}</span>
                </div>
              </div>

              {selectedDayRecord.overrideOriginalSnapshot && (
                <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-700/60 text-amber-200 space-y-1">
                  <div className="font-bold">Admin Override Applied ({selectedDayRecord.overrideBy})</div>
                  <div className="text-[11px] font-mono">
                    Original: {selectedDayRecord.overrideOriginalSnapshot.punchIn || '--:--'} →{' '}
                    {selectedDayRecord.overrideOriginalSnapshot.punchOut || '--:--'} ({selectedDayRecord.overrideOriginalSnapshot.status})
                  </div>
                  {selectedDayRecord.overrideReason && (
                    <div className="text-[11px]">Reason: {selectedDayRecord.overrideReason}</div>
                  )}
                </div>
              )}

              {selectedDayRecord.timeline && selectedDayRecord.timeline.length > 0 && (
                <div className="bg-slate-800/40 p-3 rounded-xl border border-slate-700/60 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Chronological Day Timeline
                  </div>
                  <div className="space-y-1.5 border-l-2 border-emerald-500/40 pl-3">
                    {selectedDayRecord.timeline.map((ev) => (
                      <div key={ev.id} className="flex justify-between gap-2 text-[11px]">
                        <div>
                          <div className="font-semibold text-white">{ev.title}</div>
                          {ev.details && <div className="text-slate-400">{ev.details}</div>}
                        </div>
                        <span className="font-mono text-slate-400 shrink-0">{ev.timestamp}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-5 pt-3 border-t border-slate-800 flex justify-end">
              <button
                onClick={() => setSelectedDayRecord(null)}
                className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors"
              >
                Close Audit Card
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Authorized Change Role Modal */}
      {canChangeActiveEmployeeRole && (
        <ChangeRoleModal
          employee={activeEmployee}
          isOpen={isChangeRoleModalOpen}
          onClose={() => setIsChangeRoleModalOpen(false)}
        />
      )}
    </div>
  );
};
