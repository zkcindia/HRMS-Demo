import React, { useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { ZkcLogo } from '../common/ZkcLogo';
import {
  BranchLocation,
  PaymentMode,
  PayrollAdjustmentCategory,
  PayrollAdjustmentType,
  PayrollRecord,
  SalaryPaymentMethod,
  SalaryPaymentRecord,
} from '../../types/hrms';
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  CheckCircle2,
  CreditCard,
  Eye,
  FileSpreadsheet,
  FileText,
  Lock,
  Printer,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sliders,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import {
  buildCompensationSnapshotFromEmployee,
  calculateSalaryStructureFromMonthlyGross,
  formatSafeBankSummary,
  getAvailablePayrollMonths,
  getCurrentPayrollMonthLabel,
  isPayrollRecordFinalized,
  parsePayrollMonthRange,
  resolveSalaryPaymentMethod,
  validatePayrollRecordsForRun,
  validateSalaryStructure,
} from '../../utils/payrollEngine';
import { getBranchAddressById, getBranchNameById } from '../../utils/branchMaster';
import { exportPayrollReportToExcel } from '../../utils/salaryExportExcel';
import { PayrollAdjustmentsPanel } from './PayrollAdjustmentsPanel';
import { SalaryPaymentsPanel } from './SalaryPaymentsPanel';
import { CashSalaryReceiptModal } from './CashSalaryReceiptModal';
import { EmployeePayrollDetailDrawer } from './EmployeePayrollDetailDrawer';
import { PayrollReportsPanel } from './PayrollReportsPanel';
import { PaySalaryModal } from './PaySalaryModal';

type PayrollMainTab = 'salary_processing' | 'payslips' | 'salary_payments' | 'adjustments';
type EmployeePayrollSubView = 'table' | 'reports';

const SIMPLE_STEPS = [
  { key: 'prepare', number: 1, title: 'Prepare', hint: 'Auto-calculate salary' },
  { key: 'review', number: 2, title: 'Review', hint: 'Check earnings & deductions' },
  { key: 'approve', number: 3, title: 'Approve', hint: 'Approve & lock salary' },
  { key: 'pay', number: 4, title: 'Pay', hint: 'Bank / Cash confirmation' },
] as const;

export const PayrollModule: React.FC = () => {
  const {
    employees,
    branches,
    payroll,
    salaryRevisions,
    payrollAdjustments,
    salaryPayments,
    companyBankAccounts,
    employeeMappings,
    companySalaryPolicy,
    saveEmployeeSalaryStructure,
    generatePayrollForMonth,
    submitPayRunForReview,
    approvePayrollRecord,
    approvePayrollForMonth,
    reopenPayrollForMonth,
    addPayrollAdjustment,
    prepareSalaryPayments,
    markSalaryPaymentProcessing,
    markSalaryPaymentPaid,
    logPayrollAudit,
    showToast,
    activeBranch,
    setActiveModule,
    openDossier,
  } = useHRMS();
  const { can, isEmployeeInScope, scopedBranches, effectiveRole, currentEmployee } = useRbac();

  const canViewPayroll = can('payroll', 'view');
  const isSelfServiceEmployee = effectiveRole === 'employee';
  const canPrepareSalary =
    !isSelfServiceEmployee &&
    (can('payroll', 'create') || can('payroll', 'edit') || can('payroll', 'manage'));
  const canApproveSalary =
    !isSelfServiceEmployee && (can('payroll', 'approve') || can('payroll', 'manage'));
  const canManagePayments = !isSelfServiceEmployee && can('payroll', 'manage');
  // HR cannot unlock finalized payroll; strictly Finance / Super Admin (payroll.manage)
  const canUnlockSalary = !isSelfServiceEmployee && can('payroll', 'manage');
  const canExportPayroll =
    !isSelfServiceEmployee && (can('payroll', 'export') || can('payroll', 'manage'));

  const actorLabel = currentEmployee?.fullName || effectiveRole;

  const monthsList = useMemo(
    () => getAvailablePayrollMonths(payroll, salaryRevisions, payrollAdjustments),
    [payroll, salaryRevisions, payrollAdjustments]
  );

  // Main 4-Tab Navigation
  const [activeTab, setActiveTab] = useState<PayrollMainTab>(() =>
    isSelfServiceEmployee ? 'payslips' : 'salary_processing'
  );
  const [subView, setSubView] = useState<EmployeePayrollSubView>('table');

  // Step 1 Selectors: Salary Month, Branch, Department, Employee (optional)
  const [selectedMonth, setSelectedMonth] = useState(() => getCurrentPayrollMonthLabel());
  const [localBranchFilter, setLocalBranchFilter] = useState<string>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [employeeFilter, setEmployeeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [adjustmentEmployeeOverride, setAdjustmentEmployeeOverride] = useState<string>('all');
  const [showValidationPanel, setShowValidationPanel] = useState(false);

  // Drawers & Modals
  const [drawerRecordId, setDrawerRecordId] = useState<string | null>(null);
  const [payModalTarget, setPayModalTarget] = useState<{ recordId: string; paymentId: string } | null>(null);
  const [selectedSlip, setSelectedSlip] = useState<PayrollRecord | null>(null);
  const [receiptModalPayment, setReceiptModalPayment] = useState<SalaryPaymentRecord | null>(null);
  const [approveModalOpen, setApproveModalOpen] = useState(false);
  const [approveTargetRecord, setApproveTargetRecord] = useState<PayrollRecord | null>(null);
  const [approvalRemarks, setApprovalRemarks] = useState('');
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [unlockReason, setUnlockReason] = useState('');
  const [safeCorrectionModalOpen, setSafeCorrectionModalOpen] = useState(false);
  const [safeCorrectionDrafts, setSafeCorrectionDrafts] = useState<
    Record<
      string,
      {
        monthlyGross: number;
        basicSalary: number;
        hra: number;
        conveyanceAllowance: number;
        medicalAllowance: number;
        specialAllowance: number;
        otherAllowances: number;
        selected: boolean;
      }
    >
  >({});
  const [applyingSafeCorrections, setApplyingSafeCorrections] = useState(false);

  const effectiveBranchFilter = activeBranch !== 'all' ? activeBranch : localBranchFilter;

  if (!canViewPayroll) {
    return (
      <AccessDeniedView
        attemptedPath="/payroll"
        userRoleLabel={effectiveRole}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  const employeeById = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);

  const paymentByPayrollId = useMemo(() => {
    const map = new Map<string, SalaryPaymentRecord>();
    salaryPayments.forEach((sp) => {
      if (!['Rejected', 'Cancelled'].includes(sp.paymentStatus) && !map.has(sp.payrollId)) {
        map.set(sp.payrollId, sp);
      }
    });
    return map;
  }, [salaryPayments]);

  const scopedEmployees = useMemo(
    () => employees.filter((e) => isEmployeeInScope(e.id, e.fullName)),
    [employees, isEmployeeInScope]
  );

  const departments = useMemo(
    () => Array.from(new Set(scopedEmployees.map((e) => e.department))).sort(),
    [scopedEmployees]
  );

  const selectableEmployees = useMemo(() => {
    return scopedEmployees.filter((emp) => {
      const empBr = emp.branchId || emp.branch;
      if (effectiveBranchFilter !== 'all' && empBr !== effectiveBranchFilter) return false;
      if (departmentFilter !== 'all' && emp.department !== departmentFilter) return false;
      return true;
    });
  }, [scopedEmployees, effectiveBranchFilter, departmentFilter]);

  // All payroll records in scope for selected Month + Branch + Department + Employee
  const monthScopedPayroll = useMemo(() => {
    return payroll.filter((p) => {
      if (!isEmployeeInScope(p.employeeId, p.employeeName)) return false;
      if (p.monthYear !== selectedMonth) return false;
      const pBranch = p.branchId || p.branch;
      if (effectiveBranchFilter !== 'all' && pBranch !== effectiveBranchFilter) return false;
      if (departmentFilter !== 'all' && p.department !== departmentFilter) return false;
      if (employeeFilter !== 'all' && p.employeeId !== employeeFilter) return false;
      return true;
    });
  }, [payroll, isEmployeeInScope, selectedMonth, effectiveBranchFilter, departmentFilter, employeeFilter]);

  // Pre-approval validation checks (runs silently in background; surfaced cleanly when issues exist)
  const validationSummary = useMemo(
    () =>
      validatePayrollRecordsForRun({
        records: monthScopedPayroll,
        employees,
        employeeMappings,
        salaryRevisions,
        payrollAdjustments,
        monthYear: selectedMonth,
      }),
    [monthScopedPayroll, employees, employeeMappings, salaryRevisions, payrollAdjustments, selectedMonth]
  );

  // Eligible active employees in current filter who don't yet have a salary record for selectedMonth (e.g. newly added employees)
  const unpreparedEligibleEmployeesCount = useMemo(() => {
    const { lastDay } = parsePayrollMonthRange(selectedMonth);
    const existingEmpIds = new Set(monthScopedPayroll.map((p) => p.employeeId));
    return selectableEmployees.filter((emp) => {
      if (employeeFilter !== 'all' && emp.id !== employeeFilter) return false;
      if (existingEmpIds.has(emp.id)) return false;
      if (['Resigned', 'Terminated', 'Inactive'].includes(emp.status)) return false;
      const joinIso = (emp.joiningDate || emp.dateOfJoining || '').trim().slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(joinIso) && joinIso > lastDay) return false;
      return true;
    }).length;
  }, [selectableEmployees, employeeFilter, monthScopedPayroll, selectedMonth]);

  // User-friendly status resolver: Draft | Ready for Review | Approved | Ready to Pay | Processing | Paid | Failed | Returned
  const getFriendlySalaryStatus = (rec: PayrollRecord): string => {
    const sp = paymentByPayrollId.get(rec.id);
    if (sp?.paymentStatus === 'Paid' || rec.status === 'Paid' || rec.status === 'Disbursed') {
      return 'Paid';
    }
    if (sp?.paymentStatus === 'Failed') return 'Failed';
    if (sp?.paymentStatus === 'Returned') return 'Returned';
    if (sp?.paymentStatus === 'Cancelled') return 'Cancelled';
    if (sp && ['Processing', 'UTR Recorded'].includes(sp.paymentStatus)) return 'Processing';
    if (sp?.paymentStatus === 'Prepared') return 'Ready to Pay';
    if (isPayrollRecordFinalized(rec)) return 'Ready to Pay';
    if (rec.status === 'Approved') return 'Approved';
    if (rec.status === 'Draft') return 'Draft';
    return 'Ready for Review';
  };

  const friendlyBadgeClass = (label: string) => {
    switch (label) {
      case 'Paid':
        return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
      case 'Ready to Pay':
      case 'Approved':
        return 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border-teal-200 dark:border-teal-800';
      case 'Processing':
        return 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800';
      case 'Ready for Review':
        return 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-800';
      case 'Failed':
      case 'Returned':
      case 'Cancelled':
        return 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800';
      case 'Draft':
      default:
        return 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800';
    }
  };

  // Simple Dashboard Metrics (Employees, Gross Salary, Deductions, Net Salary, Paid, Pending, Progress)
  const dashboardMetrics = useMemo(() => {
    const totalEmployees = monthScopedPayroll.length;
    const totalGross = monthScopedPayroll.reduce((s, r) => s + r.grossEarnings, 0);
    const totalDeductions = monthScopedPayroll.reduce((s, r) => s + r.totalDeductions, 0);
    const totalNet = monthScopedPayroll.reduce((s, r) => s + r.netSalary, 0);

    let paidCount = 0;
    let paidAmount = 0;
    let pendingAmount = 0;
    let processingCount = 0;

    monthScopedPayroll.forEach((r) => {
      const sp = paymentByPayrollId.get(r.id);
      if (sp?.paymentStatus === 'Paid' || r.status === 'Paid' || r.status === 'Disbursed') {
        paidCount += 1;
        paidAmount += r.netSalary;
      } else {
        pendingAmount += r.netSalary;
        if (sp && ['Processing', 'UTR Recorded'].includes(sp.paymentStatus)) {
          processingCount += 1;
        }
      }
    });

    const allLocked = totalEmployees > 0 && monthScopedPayroll.every((r) => isPayrollRecordFinalized(r));
    const hasEditable = monthScopedPayroll.some((r) => !isPayrollRecordFinalized(r));
    const hasUnderReview = monthScopedPayroll.some((r) => r.status === 'Under Review');
    const progressPct = totalEmployees > 0 ? Math.round((paidCount / totalEmployees) * 100) : 0;

    // 0: Prepare, 1: Review, 2: Approve, 3: Pay, 4: All Paid
    let currentStep = 0;
    if (totalEmployees > 0 && paidCount === totalEmployees) currentStep = 4;
    else if (allLocked) currentStep = 3;
    else if (hasUnderReview || totalEmployees > 0) currentStep = hasUnderReview ? 2 : 1;

    return {
      totalEmployees,
      totalGross,
      totalDeductions,
      totalNet,
      paidCount,
      pendingCount: Math.max(0, totalEmployees - paidCount),
      processingCount,
      paidAmount,
      pendingAmount,
      allLocked,
      hasEditable,
      progressPct,
      currentStep,
    };
  }, [monthScopedPayroll, paymentByPayrollId]);

  const filteredTableRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return monthScopedPayroll.filter((p) => {
      const friendly = getFriendlySalaryStatus(p);
      if (statusFilter !== 'all' && friendly !== statusFilter) return false;
      if (q) {
        const branchName = p.branchName || getBranchNameById(p.branchId || p.branch);
        const hay = `${p.employeeName} ${p.employeeId} ${p.department} ${p.designation} ${branchName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [monthScopedPayroll, statusFilter, searchQuery, paymentByPayrollId, validationSummary]);

  const approvedPayslipRecords = useMemo(
    () => monthScopedPayroll.filter((p) => isPayrollRecordFinalized(p)),
    [monthScopedPayroll]
  );

  // Resolve live drawer record (so quick-added adjustments immediately show updated Net Salary inside drawer!)
  const drawerRecord = useMemo(
    () => (drawerRecordId ? payroll.find((p) => p.id === drawerRecordId) || null : null),
    [drawerRecordId, payroll]
  );

  const payModalRecord = useMemo(
    () => (payModalTarget ? payroll.find((p) => p.id === payModalTarget.recordId) || null : null),
    [payModalTarget, payroll]
  );

  const payModalPayment = useMemo(
    () =>
      payModalTarget
        ? salaryPayments.find((sp) => sp.id === payModalTarget.paymentId) ||
          paymentByPayrollId.get(payModalTarget.recordId)
        : undefined,
    [payModalTarget, salaryPayments, paymentByPayrollId]
  );

  const resolveSlipPaymentInfo = (p: PayrollRecord) => {
    const payment = paymentByPayrollId.get(p.id);
    const emp = employeeById.get(p.employeeId);
    const method =
      payment?.paymentMethod ||
      p.salaryPaymentMethod ||
      (emp ? resolveSalaryPaymentMethod(emp) : 'Bank Transfer');
    const branchName = p.branchName || getBranchNameById(p.branchId || p.branch);
    const bankLabel =
      method === 'Cash'
        ? 'Cash Payment'
        : formatSafeBankSummary(
            payment?.chequeBankName || payment?.bankName || emp?.bankName || p.bankName,
            emp?.accountNumber,
            payment?.maskedAccountNumber || p.bankAccountMasked
          );
    const paymentStatus =
      payment?.paymentStatus === 'Paid' || p.status === 'Paid' || p.status === 'Disbursed'
        ? 'Paid'
        : payment?.paymentStatus === 'Failed' || payment?.paymentStatus === 'Cancelled'
        ? payment.paymentStatus
        : payment && ['Processing', 'UTR Recorded'].includes(payment.paymentStatus)
        ? 'Processing'
        : 'Pending';
    return { payment, emp, method, branchName, bankLabel, paymentStatus };
  };

  // Action Handlers
  const handlePrepareSalary = () => {
    generatePayrollForMonth(selectedMonth, {
      recalculateDrafts: true,
      actorName: actorLabel,
      branchId: effectiveBranchFilter as BranchLocation | 'all',
      department: departmentFilter,
      employeeId: employeeFilter,
    });
  };

  const handleReviewSalary = () => {
    if (monthScopedPayroll.length === 0) {
      showToast('info', 'Click "Prepare Salary" first to calculate monthly salaries.', 'No Prepared Salaries');
      return;
    }
    if (dashboardMetrics.hasEditable && canPrepareSalary) {
      submitPayRunForReview(
        selectedMonth,
        actorLabel,
        effectiveBranchFilter as BranchLocation | 'all'
      );
    }
    if (validationSummary.issues.length > 0) {
      setShowValidationPanel(true);
    }
    if (employeeFilter !== 'all' && monthScopedPayroll[0]) {
      setDrawerRecordId(monthScopedPayroll[0].id);
    } else if (filteredTableRows[0]) {
      setDrawerRecordId(filteredTableRows[0].id);
    }
  };

  const handleOpenApproveModal = (singleRecord: PayrollRecord | null = null) => {
    if (!canApproveSalary) {
      showToast('error', 'Only authorized HR, Finance, or Super Admin users can approve salary.', 'Unauthorized Action');
      return;
    }
    if (singleRecord) {
      const empIssues = validationSummary.issuesByEmployee[singleRecord.employeeId] || [];
      const blocking = empIssues.find((i) => i.severity === 'error');
      if (blocking) {
        setShowValidationPanel(true);
        showToast('error', blocking.message, 'Review Required Before Approval');
        return;
      }
      setApproveTargetRecord(singleRecord);
      setApproveModalOpen(true);
      return;
    }
    if (!validationSummary.canApprove) {
      setShowValidationPanel(true);
      showToast(
        'error',
        `${validationSummary.errorCount} issue(s) need attention before approving salary.`,
        'Review Required'
      );
      return;
    }
    setApproveTargetRecord(null);
    setApproveModalOpen(true);
  };

  const handleConfirmApproveSalary = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = approveTargetRecord
      ? approvePayrollRecord(approveTargetRecord.id, actorLabel, approvalRemarks, true)
      : approvePayrollForMonth(
          selectedMonth,
          actorLabel,
          effectiveBranchFilter as BranchLocation | 'all',
          approvalRemarks,
          true // Atomically approve & lock salary so status moves to Ready to Pay (NOT Paid)
        );
    if (ok) {
      setApproveModalOpen(false);
      setApproveTargetRecord(null);
      setApprovalRemarks('');
      setShowValidationPanel(false);
    }
  };

  const handleConfirmUnlockSalary = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = reopenPayrollForMonth(
      selectedMonth,
      unlockReason,
      actorLabel,
      effectiveBranchFilter as BranchLocation | 'all'
    );
    if (ok) {
      setUnlockModalOpen(false);
      setUnlockReason('');
    }
  };

  const handleQuickAddAdjustmentFromDrawer = (payload: {
    employeeId: string;
    payrollMonth: string;
    category: PayrollAdjustmentCategory;
    type: PayrollAdjustmentType;
    amount: number;
    reason: string;
  }) => {
    const emp = employeeById.get(payload.employeeId);
    if (!emp) return;
    const todayIso = new Date().toISOString().split('T')[0];
    const created = addPayrollAdjustment({
      employeeId: emp.id,
      employeeName: emp.fullName,
      employeeCode: emp.employeeCode || emp.id,
      department: emp.department,
      branch: (emp.branchId || emp.branch) as BranchLocation,
      payrollMonth: payload.payrollMonth,
      category: payload.category,
      type: payload.type,
      amount: payload.amount,
      reason: payload.reason,
      effectiveDate: todayIso,
      addedBy: actorLabel,
      remarks: payload.reason,
      status: 'Approved',
      approvedBy: actorLabel,
      approvalDate: todayIso,
    });
    if (created) {
      generatePayrollForMonth(payload.payrollMonth, {
        recalculateDrafts: true,
        actorName: actorLabel,
        branchId: 'all',
        employeeId: emp.id,
        additionalAdjustments: [created],
      });
    }
  };

  const handleOpenPayslip = (record: PayrollRecord) => {
    if (!isPayrollRecordFinalized(record)) {
      showToast(
        'warning',
        `Approve salary for ${record.monthYear} before generating official payslips.`,
        'Salary Not Approved Yet'
      );
      return;
    }
    logPayrollAudit({
      action: 'Payslip Generated',
      actor: actorLabel,
      monthYear: record.monthYear,
      branchName: record.branchName || getBranchNameById(record.branchId || record.branch),
      payrollId: record.id,
      employeeId: record.employeeId,
      employeeName: record.employeeName,
      remarks: `Official payslip opened for ${record.monthYear} (Net: ₹${record.netSalary.toLocaleString('en-IN')}).`,
    });
    setSelectedSlip(record);
  };

  const handleOpenPaySalary = (record: PayrollRecord) => {
    // Explicit RBAC enforcement inside the payment action itself (not just UI hiding)
    if (!canManagePayments) {
      showToast(
        'error',
        'Only authorized Finance or Super Admin users can execute salary payments.',
        'Unauthorized Action'
      );
      return;
    }

    if (!isPayrollRecordFinalized(record)) {
      showToast(
        'warning',
        `Approve salary for ${record.monthYear} before initiating payment.`,
        'Salary Not Ready to Pay'
      );
      return;
    }

    const existing = paymentByPayrollId.get(record.id);
    if (existing?.paymentStatus === 'Paid' || record.status === 'Paid' || record.status === 'Disbursed') {
      showToast('info', `${record.employeeName}'s salary for ${record.monthYear} is already Paid.`, 'Already Paid');
      return;
    }

    if (existing) {
      if (['Pending', 'Prepared', 'Approved', 'Failed', 'Returned'].includes(existing.paymentStatus)) {
        markSalaryPaymentProcessing(existing.id, actorLabel);
      }
      setPayModalTarget({ recordId: record.id, paymentId: existing.id });
      return;
    }

    const emp = employeeById.get(record.employeeId);
    const hasVerifiedBank = Boolean(
      (emp?.bankName || record.bankName) &&
        (emp?.bankName || record.bankName) !== 'N/A' &&
        emp?.accountNumber &&
        emp.accountNumber !== 'PENDING-KYC' &&
        (emp?.ifscCode || record.ifscCode) &&
        (emp?.ifscCode || record.ifscCode) !== 'N/A' &&
        (emp?.bankVerificationStatus || record.bankVerificationStatus) === 'Verified'
    );
    const preferredMethod = resolveSalaryPaymentMethod(emp, record.salaryPaymentMethod || 'Bank Transfer');
    const initialMethod: SalaryPaymentMethod =
      preferredMethod === 'Cash'
        ? 'Cash'
        : preferredMethod === 'Cheque'
        ? 'Cheque'
        : !hasVerifiedBank
        ? 'Cash'
        : 'Bank Transfer';
    const defaultCompanyBank =
      companyBankAccounts.find((a) => a.isDefault && a.status === 'Active') ||
      companyBankAccounts.find((a) => a.status === 'Active');

    // Transition Ready to Pay -> Processing immediately (never auto-Paid)
    const created = prepareSalaryPayments(
      [record.id],
      actorLabel,
      undefined,
      initialMethod,
      defaultCompanyBank?.id,
      'Processing'
    );
    if (created && created[0]) {
      setPayModalTarget({ recordId: record.id, paymentId: created[0].id });
    }
  };

  const handleConfirmPaySalary = (payload: {
    paymentId: string;
    paymentMethod: SalaryPaymentMethod;
    companyBankAccountId?: string;
    paymentDate: string;
    paymentMode?: PaymentMode;
    utrNumber?: string;
    bankReference?: string;
    receiptNumber?: string;
    employeeAcknowledgement?: boolean;
    chequeNumber?: string;
    chequeDate?: string;
    chequeBankName?: string;
    paidBy?: string;
    receivedBy?: string;
    remarks?: string;
  }): boolean => {
    if (!canManagePayments) {
      showToast('error', 'Only authorized Finance or Super Admin users can confirm salary payments.', 'Unauthorized Action');
      return false;
    }
    return markSalaryPaymentPaid(
      payload.paymentId,
      {
        paymentMethod: payload.paymentMethod,
        companyBankAccountId: payload.companyBankAccountId,
        paymentDate: payload.paymentDate,
        paymentMode: payload.paymentMode,
        utrNumber: payload.utrNumber,
        bankReference: payload.bankReference,
        cashPaymentDate: payload.paymentMethod === 'Cash' ? payload.paymentDate : undefined,
        receiptNumber: payload.receiptNumber,
        employeeAcknowledgement: payload.employeeAcknowledgement,
        chequeNumber: payload.chequeNumber,
        chequeDate: payload.chequeDate,
        chequeBankName: payload.chequeBankName,
        paidBy: payload.paidBy,
        receivedBy: payload.receivedBy,
        remarks: payload.remarks,
      },
      actorLabel
    );
  };

  const handleExportExcel = () => {
    if (!canExportPayroll || filteredTableRows.length === 0) return;
    const branchLabel =
      effectiveBranchFilter === 'all' ? 'All Branches' : getBranchNameById(effectiveBranchFilter);
    const { filename, rowCount } = exportPayrollReportToExcel({
      records: filteredTableRows,
      payments: salaryPayments,
      monthLabel: selectedMonth,
      branchLabel,
    });
    showToast('success', `Exported ${rowCount} salary record(s) to ${filename}.`, 'Excel Exported');
  };

  const mainTabs: Array<{ id: PayrollMainTab; label: string; icon: React.ReactNode; hidden?: boolean }> = [
    {
      id: 'salary_processing',
      label: 'Salary Processing',
      icon: <Users className="w-3.5 h-3.5" />,
      hidden: isSelfServiceEmployee,
    },
    {
      id: 'payslips',
      label: 'Payslips',
      icon: <FileText className="w-3.5 h-3.5" />,
    },
    {
      id: 'salary_payments',
      label: 'Salary Payments',
      icon: <CreditCard className="w-3.5 h-3.5" />,
    },
    {
      id: 'adjustments',
      label: 'Adjustments',
      icon: <Sliders className="w-3.5 h-3.5" />,
      hidden: isSelfServiceEmployee || !canPrepareSalary,
    },
  ];

  const selectedSlipInfo = selectedSlip ? resolveSlipPaymentInfo(selectedSlip) : null;
  const selectedSlipPayment = selectedSlipInfo?.payment;

  return (
    <div className="space-y-5" data-testid="payroll-module">
      {/* Header & Clean 4-Tab Module Navigation */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Banknote className="w-5 h-5 text-emerald-600" />
              Payroll &amp; Payments
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isSelfServiceEmployee
                ? 'View your monthly payslips and salary payment history.'
                : 'Simple 4-step monthly salary processing: Prepare → Review → Approve → Pay.'}
            </p>
          </div>

          {/* Global Salary Month & Branch Selectors */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              aria-label="Salary Month"
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold text-slate-800 dark:text-slate-200"
            >
              {monthsList.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            {!isSelfServiceEmployee && (
              <select
                value={effectiveBranchFilter}
                onChange={(e) => {
                  setLocalBranchFilter(e.target.value);
                  setEmployeeFilter('all');
                }}
                disabled={activeBranch !== 'all'}
                aria-label="Branch"
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium text-slate-700 dark:text-slate-200 disabled:opacity-60"
              >
                <option value="all">All Branches</option>
                {(scopedBranches.length > 0 ? scopedBranches : branches.filter((b) => b.status === 'Active')).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Clean 4-Tab Bar: Salary Processing | Payslips | Salary Payments | Adjustments */}
        <div className="flex items-center gap-1.5 overflow-x-auto border-t border-slate-100 dark:border-slate-800 pt-3">
          {mainTabs
            .filter((t) => !t.hidden)
            .map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (tab.id !== 'adjustments') setAdjustmentEmployeeOverride('all');
                    setActiveTab(tab.id);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    isActive
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                </button>
              );
            })}
        </div>
      </div>

      {/* ============================================================
          TAB 1: SALARY PROCESSING (Simple Dashboard + 4-Step Flow + Clean Table)
         ============================================================ */}
      {activeTab === 'salary_processing' && !isSelfServiceEmployee && (
        <div className="space-y-5">
          {/* Simple Dashboard: 6 Clean Cards + Payment Progress */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] font-semibold text-slate-500">Employees</div>
                <div className="text-xl font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                  {dashboardMetrics.totalEmployees}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] font-semibold text-slate-500">Gross Salary</div>
                <div className="text-lg font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                  ₹{dashboardMetrics.totalGross.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] font-semibold text-slate-500">Deductions</div>
                <div className="text-lg font-bold font-mono text-rose-600 dark:text-rose-400 mt-0.5">
                  ₹{dashboardMetrics.totalDeductions.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/70">
                <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">Net Salary</div>
                <div className="text-lg font-bold font-mono text-emerald-700 dark:text-emerald-400 mt-0.5">
                  ₹{dashboardMetrics.totalNet.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] font-semibold text-slate-500">Paid</div>
                <div className="text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
                  ₹{dashboardMetrics.paidAmount.toLocaleString('en-IN')}
                </div>
                <div className="text-[10px] text-slate-400 font-mono">
                  {dashboardMetrics.paidCount} employee{dashboardMetrics.paidCount === 1 ? '' : 's'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
                <div className="text-[11px] font-semibold text-slate-500">Pending Payment</div>
                <div className="text-lg font-bold font-mono text-amber-600 dark:text-amber-400 mt-0.5">
                  ₹{dashboardMetrics.pendingAmount.toLocaleString('en-IN')}
                </div>
                <div className="text-[10px] text-slate-400 font-mono">
                  {dashboardMetrics.pendingCount} employee{dashboardMetrics.pendingCount === 1 ? '' : 's'}
                </div>
              </div>
            </div>

            {/* Clean Payment Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">
                  Payment Progress
                </span>
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                  {dashboardMetrics.paidCount} of {dashboardMetrics.totalEmployees} employees paid ({dashboardMetrics.progressPct}%)
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                  style={{ width: `${dashboardMetrics.progressPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* 4-Step Salary Processing Bar (Prepare → Review → Approve → Pay) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
            {/* Step Progress Indicator */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {SIMPLE_STEPS.map((step, idx) => {
                const isDone = idx < dashboardMetrics.currentStep;
                const isCurrent = idx === dashboardMetrics.currentStep;
                return (
                  <div
                    key={step.key}
                    className={`px-3.5 py-2.5 rounded-xl border transition-colors ${
                      isDone
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                        : isCurrent
                        ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-700 text-blue-800 dark:text-blue-200 ring-1 ring-blue-400/30'
                        : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 text-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono font-bold uppercase">
                      <span>Step {step.number}</span>
                      {isDone && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                    </div>
                    <div className="text-xs font-bold mt-0.5">{step.title}</div>
                    <div className="text-[11px] opacity-80">{step.hint}</div>
                  </div>
                );
              })}
            </div>

            {/* Selectors & 4 Clean Action Buttons */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
              {/* Department & Employee (optional) selectors */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={departmentFilter}
                  onChange={(e) => {
                    setDepartmentFilter(e.target.value);
                    setEmployeeFilter('all');
                  }}
                  aria-label="Department"
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium text-slate-700 dark:text-slate-200"
                >
                  <option value="all">All Departments</option>
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>

                <select
                  value={employeeFilter}
                  onChange={(e) => setEmployeeFilter(e.target.value)}
                  aria-label="Employee (Optional)"
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium text-slate-700 dark:text-slate-200"
                >
                  <option value="all">All Employees (Optional)</option>
                  {selectableEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.id})
                    </option>
                  ))}
                </select>
              </div>

              {/* 4 Simple Primary Actions: Prepare Salary | Review Salary | Approve Salary | Pay Salary */}
              <div className="flex flex-wrap items-center gap-2">
                {canPrepareSalary && (!dashboardMetrics.allLocked || unpreparedEligibleEmployeesCount > 0) && (
                  <button
                    type="button"
                    onClick={handlePrepareSalary}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-xs transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {unpreparedEligibleEmployeesCount > 0 && monthScopedPayroll.length > 0
                      ? `Prepare Salary (+${unpreparedEligibleEmployeesCount} New)`
                      : 'Prepare Salary'}
                  </button>
                )}

                {monthScopedPayroll.length > 0 && (
                  <button
                    type="button"
                    onClick={handleReviewSalary}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold transition-colors"
                  >
                    <Eye className="w-3.5 h-3.5 text-blue-600" />
                    Review Salary
                  </button>
                )}

                {canApproveSalary && dashboardMetrics.hasEditable && (
                  <button
                    type="button"
                    onClick={() => handleOpenApproveModal(null)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow-xs transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve Salary
                  </button>
                )}

                {canManagePayments && dashboardMetrics.allLocked && dashboardMetrics.pendingCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('salary_payments')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-xs transition-colors"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    Pay Salary
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Compact Validation Notice Strip (Only shown if errors or warnings exist) */}
            {monthScopedPayroll.length > 0 &&
              (validationSummary.errorCount > 0 || validationSummary.warningCount > 0) && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-3">
                      {validationSummary.errorCount > 0 && (
                        <span className="inline-flex items-center gap-1 font-semibold text-rose-600 dark:text-rose-400">
                          <XCircle className="w-3.5 h-3.5" />
                          {validationSummary.errorCount} item(s) blocking approval
                        </span>
                      )}
                      {validationSummary.warningCount > 0 && (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          {validationSummary.warningCount} review notice(s)
                        </span>
                      )}
                    </div>
                      <div className="flex items-center gap-3">
                        {canPrepareSalary &&
                          validationSummary.issues.some((i) => i.code === 'MISSING_SALARY_STRUCTURE') && (
                            <button
                              type="button"
                              onClick={() => {
                                const drafts: typeof safeCorrectionDrafts = {};
                                const missingIds = Array.from(
                                  new Set(
                                    validationSummary.issues
                                      .filter((i) => i.code === 'MISSING_SALARY_STRUCTURE')
                                      .map((i) => i.employeeId)
                                  )
                                );
                                missingIds.forEach((empId) => {
                                  const emp = employeeById.get(empId);
                                  if (!emp) return;
                                  const snap = buildCompensationSnapshotFromEmployee(emp);
                                  const basisGross =
                                    snap.monthlyCtc > 0
                                      ? snap.monthlyCtc
                                      : snap.grossSalary > 0
                                      ? snap.grossSalary
                                      : 30000;
                                  const suggested = calculateSalaryStructureFromMonthlyGross(
                                    basisGross,
                                    companySalaryPolicy,
                                    emp.designation
                                  );
                                  drafts[empId] = {
                                    monthlyGross: suggested.grossSalary,
                                    basicSalary: suggested.basicSalary,
                                    hra: suggested.hra,
                                    conveyanceAllowance: suggested.conveyanceAllowance,
                                    medicalAllowance: suggested.medicalAllowance,
                                    specialAllowance: suggested.specialAllowance,
                                    otherAllowances: suggested.otherComponents,
                                    selected: true,
                                  };
                                });
                                setSafeCorrectionDrafts(drafts);
                                setSafeCorrectionModalOpen(true);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold transition-colors"
                            >
                              Review &amp; Correct Salary Structures
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => setShowValidationPanel((v) => !v)}
                          className="text-blue-600 dark:text-blue-400 font-semibold hover:underline"
                        >
                          {showValidationPanel ? 'Hide Details' : 'View Review Checklist'}
                        </button>
                      </div>
                    </div>

                  {showValidationPanel && (
                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {validationSummary.issues.map((issue) => (
                        <div
                          key={issue.id}
                          className={`p-2.5 rounded-xl border flex items-start justify-between gap-3 text-xs ${
                            issue.severity === 'error'
                              ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                              : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            {issue.severity === 'error' ? (
                              <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                            ) : (
                              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                            )}
                            <div>
                              <span className="font-bold">{issue.employeeName}</span>{' '}
                              <span className="opacity-90">— {issue.message}</span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const emp = employeeById.get(issue.employeeId);
                              if (emp) openDossier(emp);
                            }}
                            className="shrink-0 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold hover:bg-slate-50"
                          >
                            Fix in Employee 360
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
          </div>

          {/* Sub-View Toggle inside Salary Processing: Salary Table | Reports & Audit */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
              <button
                type="button"
                onClick={() => {
                  setAdjustmentEmployeeOverride('all');
                  setSubView('table');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  subView === 'table'
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Salary Table ({monthScopedPayroll.length})
              </button>
              <button
                type="button"
                onClick={() => setSubView('reports')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  subView === 'reports'
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Reports &amp; Audit
              </button>
            </div>

            {subView === 'table' && canExportPayroll && filteredTableRows.length > 0 && (
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                Export Excel
              </button>
            )}
          </div>

          {/* SUB-VIEW A: CLEAN SIMPLE SALARY TABLE */}
          {subView === 'table' && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="relative flex-1 min-w-56 max-w-sm">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search employee name, ID, branch..."
                    className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    aria-label="Filter Salary Status"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium"
                  >
                    <option value="all">All Statuses</option>
                    <option value="Draft">Draft</option>
                    <option value="Ready for Review">Ready for Review</option>
                    <option value="Approved">Approved</option>
                    <option value="Ready to Pay">Ready to Pay</option>
                    <option value="Processing">Processing</option>
                    <option value="Paid">Paid</option>
                    <option value="Failed">Failed</option>
                    <option value="Returned">Returned</option>
                  </select>
                  {canUnlockSalary && dashboardMetrics.allLocked && dashboardMetrics.pendingCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setUnlockModalOpen(true)}
                      title="Administrative correction: unlock unpaid salaries only (Paid records stay permanently locked)"
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-amber-700 hover:border-amber-300 dark:hover:text-amber-300 text-[11px] font-medium transition-colors"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Unlock Unpaid
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                      <th className="p-3.5 font-semibold">Employee</th>
                      <th className="p-3.5 font-semibold">Branch</th>
                      <th className="p-3.5 font-semibold text-right">Gross Salary</th>
                      <th className="p-3.5 font-semibold text-right">Deductions</th>
                      <th className="p-3.5 font-semibold text-right">Net Salary</th>
                      <th className="p-3.5 font-semibold">Status</th>
                      <th className="p-3.5 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredTableRows.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-slate-400">
                          No salary records found for {selectedMonth}. Click{' '}
                          <strong className="text-slate-600 dark:text-slate-300">Prepare Salary</strong> above to
                          automatically calculate monthly salaries.
                        </td>
                      </tr>
                    ) : (
                      filteredTableRows.map((item) => {
                        const branchName = item.branchName || getBranchNameById(item.branchId || item.branch);
                        const friendlyStatus = getFriendlySalaryStatus(item);
                        const empRecord = employeeById.get(item.employeeId);
                        const empMethod = resolveSalaryPaymentMethod(empRecord, item.salaryPaymentMethod || 'Bank Transfer');
                        const bankStatus = empRecord?.bankVerificationStatus || item.bankVerificationStatus || 'Pending';
                        const showBankVerifyHint =
                          friendlyStatus !== 'Paid' && empMethod === 'Bank Transfer' && bankStatus !== 'Verified';
                        const empIssues = validationSummary.issuesByEmployee[item.employeeId] || [];
                        const hasErr = empIssues.some((i) => i.severity === 'error');
                        const hasWarn = empIssues.some((i) => i.severity === 'warning');
                        const isLocked = isPayrollRecordFinalized(item);

                        return (
                          <tr
                            key={item.id}
                            onClick={() => setDrawerRecordId(item.id)}
                            className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                          >
                            <td className="p-3.5">
                              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                {item.employeeName}
                                {hasErr && (
                                  <span title="Requires attention before approval" className="inline-flex">
                                    <XCircle className="w-3.5 h-3.5 text-rose-500" />
                                  </span>
                                )}
                                {!hasErr && hasWarn && (
                                  <span title="Review notice" className="inline-flex">
                                    <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {item.designation} · {item.department}
                              </div>
                            </td>
                            <td className="p-3.5 text-slate-700 dark:text-slate-300">{branchName}</td>
                            <td className="p-3.5 text-right font-mono font-semibold text-slate-800 dark:text-slate-200">
                              ₹{item.grossEarnings.toLocaleString('en-IN')}
                            </td>
                            <td className="p-3.5 text-right font-mono text-rose-600 dark:text-rose-400">
                              ₹{item.totalDeductions.toLocaleString('en-IN')}
                            </td>
                            <td className="p-3.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                              ₹{item.netSalary.toLocaleString('en-IN')}
                            </td>
                            <td className="p-3.5">
                              <div className="flex flex-col items-start gap-1">
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${friendlyBadgeClass(
                                    friendlyStatus
                                  )}`}
                                >
                                  {isLocked && friendlyStatus !== 'Paid' && <Lock className="w-2.5 h-2.5" />}
                                  {friendlyStatus}
                                </span>
                                {showBankVerifyHint && (
                                  <span
                                    title="Bank Status is separate from Salary Status. Verify bank details in Employee 360 → Bank & Statutory before bank payment."
                                    className="text-[10px] font-medium text-amber-700 dark:text-amber-400"
                                  >
                                    Bank: {bankStatus}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td
                              className="p-3.5 text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setDrawerRecordId(item.id)}
                                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold"
                                >
                                  Review Salary
                                </button>
                                {!isLocked && canApproveSalary && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenApproveModal(item)}
                                    className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold"
                                  >
                                    Approve Salary
                                  </button>
                                )}
                                {canManagePayments && isLocked && friendlyStatus !== 'Paid' && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenPaySalary(item)}
                                    disabled={
                                      !['Ready to Pay', 'Processing', 'Failed', 'Returned'].includes(friendlyStatus)
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-semibold"
                                  >
                                    {friendlyStatus === 'Processing'
                                      ? 'Confirm Payment'
                                      : friendlyStatus === 'Failed' || friendlyStatus === 'Returned'
                                      ? 'Retry Payment'
                                      : 'Pay Salary'}
                                  </button>
                                )}
                                {isLocked && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenPayslip(item)}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold"
                                  >
                                    Payslip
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
          )}

          {/* SUB-VIEW B: REPORTS & AUDIT LOG */}
          {subView === 'reports' && (
            <PayrollReportsPanel
              selectedMonth={selectedMonth}
              branchFilter={effectiveBranchFilter}
              filteredPayroll={monthScopedPayroll}
            />
          )}
        </div>
      )}

      {/* ============================================================
          TAB 2: PAYSLIPS (Generated Strictly from Approved/Locked Salary)
         ============================================================ */}
      {activeTab === 'payslips' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <FileText className="w-4 h-4 text-emerald-600" />
                Payslips — {selectedMonth}
              </h3>
              <p className="text-xs text-slate-500">
                Official payslips are automatically generated from approved monthly salary records.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500">
              {approvedPayslipRecords.length} Payslip(s) Ready
            </span>
          </div>

          {approvedPayslipRecords.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">
              No approved payslips available for {selectedMonth} yet.
              {!isSelfServiceEmployee && ' Approve salary in Salary Processing to generate official payslips.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {approvedPayslipRecords.map((rec) => {
                const info = resolveSlipPaymentInfo(rec);
                const isPaid = info.paymentStatus === 'Paid';
                return (
                  <div
                    key={rec.id}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-sm text-slate-900 dark:text-white">
                            {rec.employeeName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {rec.employeeId} · {rec.designation}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {rec.department} · {info.branchName}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${friendlyBadgeClass(
                            isPaid ? 'Paid' : info.paymentStatus === 'Processing' ? 'Processing' : 'Ready to Pay'
                          )}`}
                        >
                          {isPaid ? 'Paid' : info.paymentStatus === 'Processing' ? 'Processing' : 'Payment Pending'}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 text-[11px] font-mono">
                        <div>
                          <span className="text-[10px] font-sans text-slate-400 block">Gross</span>
                          <strong>₹{rec.grossEarnings.toLocaleString('en-IN')}</strong>
                        </div>
                        <div>
                          <span className="text-[10px] font-sans text-slate-400 block">Deductions</span>
                          <strong className="text-rose-600 dark:text-rose-400">
                            ₹{rec.totalDeductions.toLocaleString('en-IN')}
                          </strong>
                        </div>
                        <div>
                          <span className="text-[10px] font-sans text-slate-400 block">Net Salary</span>
                          <strong className="text-emerald-600 dark:text-emerald-400">
                            ₹{rec.netSalary.toLocaleString('en-IN')}
                          </strong>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleOpenPayslip(rec)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        View Payslip
                      </button>
                      {info.method === 'Cash' && info.payment && (
                        <button
                          type="button"
                          onClick={() => setReceiptModalPayment(info.payment!)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-semibold"
                        >
                          <ReceiptText className="w-3.5 h-3.5" />
                          Receipt
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ============================================================
          TAB 3: SALARY PAYMENTS (Pay Salary + Payment History + Export Excel)
         ============================================================ */}
      {activeTab === 'salary_payments' && (
        <SalaryPaymentsPanel
          selectedMonth={selectedMonth}
          monthsList={monthsList}
          branchFilter={effectiveBranchFilter}
          onOpenEmployee360={(emp) => openDossier(emp)}
        />
      )}

      {/* ============================================================
          TAB 4: ADJUSTMENTS (Monthly Earnings, Deductions, Arrears & Bonuses)
         ============================================================ */}
      {activeTab === 'adjustments' && !isSelfServiceEmployee && canPrepareSalary && (
        <PayrollAdjustmentsPanel
          selectedMonth={selectedMonth}
          monthsList={monthsList}
          branchFilter={effectiveBranchFilter}
          employeeFilterOverride={adjustmentEmployeeOverride}
        />
      )}

      {/* ============================================================
          REVIEW SALARY SLIDE-OVER DRAWER
         ============================================================ */}
      <EmployeePayrollDetailDrawer
        record={drawerRecord}
        employee={drawerRecord ? employeeById.get(drawerRecord.employeeId) : undefined}
        payment={drawerRecord ? paymentByPayrollId.get(drawerRecord.id) : undefined}
        issues={drawerRecord ? validationSummary.issuesByEmployee[drawerRecord.employeeId] || [] : []}
        canAddAdjustment={canPrepareSalary}
        canApproveSalary={canApproveSalary}
        canPaySalary={canManagePayments}
        onQuickAddAdjustment={handleQuickAddAdjustmentFromDrawer}
        onApproveSalary={(rec) => {
          setDrawerRecordId(null);
          handleOpenApproveModal(rec);
        }}
        onPaySalary={(rec) => {
          setDrawerRecordId(null);
          handleOpenPaySalary(rec);
        }}
        onClose={() => setDrawerRecordId(null)}
        onViewPayslip={(rec) => {
          setDrawerRecordId(null);
          handleOpenPayslip(rec);
        }}
        onViewSalaryHistory={(empId) => {
          setDrawerRecordId(null);
          const emp = employeeById.get(empId);
          if (emp) openDossier(emp);
          else setActiveModule('employees');
        }}
        onViewAdjustments={(empId) => {
          setDrawerRecordId(null);
          setAdjustmentEmployeeOverride(empId);
          setActiveTab('adjustments');
        }}
      />

      {/* ============================================================
          APPROVE SALARY CONFIRMATION MODAL (Individual or Batch)
         ============================================================ */}
      {approveModalOpen && (() => {
        const unapprovedBatch = monthScopedPayroll.filter((r) => !isPayrollRecordFinalized(r));
        const modalGross = approveTargetRecord
          ? approveTargetRecord.grossEarnings
          : unapprovedBatch.reduce((s, r) => s + r.grossEarnings, 0);
        const modalDeductions = approveTargetRecord
          ? approveTargetRecord.totalDeductions
          : unapprovedBatch.reduce((s, r) => s + r.totalDeductions, 0);
        const modalNet = approveTargetRecord
          ? approveTargetRecord.netSalary
          : unapprovedBatch.reduce((s, r) => s + r.netSalary, 0);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-600" />
                  Approve Salary
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setApproveModalOpen(false);
                    setApproveTargetRecord(null);
                  }}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleConfirmApproveSalary} className="p-5 space-y-4 text-xs">
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {approveTargetRecord
                    ? `Approve ${selectedMonth} salary for ${approveTargetRecord.employeeName}?`
                    : `Approve ${selectedMonth} salary for ${unapprovedBatch.length} employee${unapprovedBatch.length === 1 ? '' : 's'}?`}
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-1.5">
                  {approveTargetRecord ? (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Employee</span>
                      <strong className="text-slate-900 dark:text-white">
                        {approveTargetRecord.employeeName} ({approveTargetRecord.employeeId})
                      </strong>
                    </div>
                  ) : (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Employees</span>
                      <strong className="font-mono text-slate-900 dark:text-white">
                        {unapprovedBatch.length}
                      </strong>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-slate-500">Gross Salary</span>
                    <strong className="font-mono text-slate-900 dark:text-white">
                      ₹{modalGross.toLocaleString('en-IN')}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Deductions</span>
                    <strong className="font-mono text-rose-600 dark:text-rose-400">
                      -₹{modalDeductions.toLocaleString('en-IN')}
                    </strong>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-slate-200 dark:border-slate-700">
                    <span className="font-bold text-slate-800 dark:text-white">Net Salary</span>
                    <strong className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      ₹{modalNet.toLocaleString('en-IN')}
                    </strong>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500">
                  Approval confirms the salary calculation is correct and moves status to{' '}
                  <strong>Ready to Pay</strong>. Approval does <strong>NOT</strong> mark salary as Paid.
                </p>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Approval Remarks (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={approvalRemarks}
                    onChange={(e) => setApprovalRemarks(e.target.value)}
                    placeholder="Verified attendance, adjustments, and statutory deductions."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setApproveModalOpen(false);
                      setApproveTargetRecord(null);
                    }}
                    className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold"
                  >
                    Confirm Approval
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* ============================================================
          UNLOCK SALARY MODAL (Authorized Only + Mandatory Reason)
         ============================================================ */}
      {unlockModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-amber-50 dark:bg-amber-950/40 flex items-center justify-between">
              <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200 flex items-center gap-2">
                <RotateCcw className="w-4 h-4" />
                Unlock Salary — {selectedMonth}
              </h3>
              <button
                type="button"
                onClick={() => setUnlockModalOpen(false)}
                className="p-1 rounded-lg text-amber-700 dark:text-amber-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmUnlockSalary} className="p-5 space-y-4 text-xs">
              <p className="text-slate-600 dark:text-slate-300">
                Unlocking allows updating unpaid salary records for {selectedMonth}. Employees already marked{' '}
                <strong>Paid</strong> remain permanently locked.
              </p>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Reason for Unlocking <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={unlockReason}
                  onChange={(e) => setUnlockReason(e.target.value)}
                  placeholder="Enter mandatory audit reason (e.g., missed overtime correction)..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setUnlockModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold"
                >
                  Confirm Unlock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================
          OFFICIAL PAYSLIP MODAL (Strictly From Approved/Locked Record)
         ============================================================ */}
      {selectedSlip && selectedSlipInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Payslip — {selectedSlip.monthYear}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {selectedSlip.employeeName} ({selectedSlip.employeeId})
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedSlip(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              {/* Company & Branch Header */}
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <ZkcLogo size="md" surface="light" />
                  <div>
                    <div className="text-base font-bold text-slate-900 dark:text-white">
                      ZKC INDIA PRIVATE LIMITED
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {selectedSlipInfo.branchName} ·{' '}
                      {selectedSlip.branchAddress || getBranchAddressById(selectedSlip.branchId || selectedSlip.branch)}
                    </div>
                  </div>
                </div>
                <div className="sm:text-right">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">
                    Salary Slip
                  </div>
                  <div className="font-mono font-bold text-slate-900 dark:text-white">
                    {selectedSlip.monthYear}
                  </div>
                </div>
              </div>

              {/* Employee Snapshot Details */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
                <div>
                  <span className="text-[10px] text-slate-400 block">Employee Name</span>
                  <strong className="text-slate-900 dark:text-white">{selectedSlip.employeeName}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Employee ID</span>
                  <strong className="font-mono text-slate-900 dark:text-white">{selectedSlip.employeeId}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Branch</span>
                  <strong className="text-slate-900 dark:text-white">{selectedSlipInfo.branchName}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Department</span>
                  <strong className="text-slate-900 dark:text-white">{selectedSlip.department}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Designation</span>
                  <strong className="text-slate-900 dark:text-white">{selectedSlip.designation}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Bank / Payment Mode</span>
                  <strong className="font-mono text-slate-900 dark:text-white">{selectedSlipInfo.bankLabel}</strong>
                </div>
              </div>

              {/* Earnings & Deductions Side by Side */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-800/60 font-bold text-slate-800 dark:text-slate-200 border-b border-slate-200 dark:border-slate-800">
                    Earnings
                  </div>
                  <div className="p-3.5 space-y-2 font-mono">
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600 dark:text-slate-300">Basic Salary</span>
                      <span>₹{selectedSlip.basic.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600 dark:text-slate-300">HRA</span>
                      <span>₹{selectedSlip.hra.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600 dark:text-slate-300">Conveyance Allowance</span>
                      <span>₹{selectedSlip.conveyance.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600 dark:text-slate-300">Medical Allowance</span>
                      <span>₹{(selectedSlip.medicalAllowance || 0).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600 dark:text-slate-300">Special Allowance</span>
                      <span>₹{selectedSlip.specialAllowance.toLocaleString('en-IN')}</span>
                    </div>
                    {selectedSlip.otherAllowances ? (
                      <div className="flex justify-between">
                        <span className="font-sans text-slate-600 dark:text-slate-300">Other Allowances</span>
                        <span>₹{selectedSlip.otherAllowances.toLocaleString('en-IN')}</span>
                      </div>
                    ) : null}
                    {selectedSlip.overtimePay ? (
                      <div className="flex justify-between">
                        <span className="font-sans text-slate-600 dark:text-slate-300">Overtime</span>
                        <span>₹{selectedSlip.overtimePay.toLocaleString('en-IN')}</span>
                      </div>
                    ) : null}
                    {selectedSlip.bonus ? (
                      <div className="flex justify-between">
                        <span className="font-sans text-slate-600 dark:text-slate-300">Bonus</span>
                        <span>₹{selectedSlip.bonus.toLocaleString('en-IN')}</span>
                      </div>
                    ) : null}
                    {selectedSlip.incentive ? (
                      <div className="flex justify-between">
                        <span className="font-sans text-slate-600 dark:text-slate-300">Incentive / Commission</span>
                        <span>₹{selectedSlip.incentive.toLocaleString('en-IN')}</span>
                      </div>
                    ) : null}
                    {selectedSlip.arrears ? (
                      <div className="flex justify-between">
                        <span className="font-sans text-slate-600 dark:text-slate-300">Arrears</span>
                        <span>₹{selectedSlip.arrears.toLocaleString('en-IN')}</span>
                      </div>
                    ) : null}
                    {selectedSlip.otherEarnings &&
                    selectedSlip.otherEarnings > (selectedSlip.otherAllowances || 0) ? (
                      <div className="flex justify-between">
                        <span className="font-sans text-slate-600 dark:text-slate-300">Other Earnings</span>
                        <span>
                          ₹{(selectedSlip.otherEarnings - (selectedSlip.otherAllowances || 0)).toLocaleString('en-IN')}
                        </span>
                      </div>
                    ) : null}
                    <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white">
                      <span className="font-sans">Gross Salary</span>
                      <span>₹{selectedSlip.grossEarnings.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                </div>

                <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-800/60 font-bold text-slate-800 dark:text-slate-200 border-b border-slate-200 dark:border-slate-800">
                    Deductions
                  </div>
                  <div className="p-3.5 space-y-2 font-mono">
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600 dark:text-slate-300">
                        PF {selectedSlip.pfApplicable === false ? '(N/A)' : ''}
                      </span>
                      <span>₹{selectedSlip.pfEmployee.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600 dark:text-slate-300">
                        ESI {selectedSlip.esiApplicable === false ? '(N/A)' : ''}
                      </span>
                      <span>₹{selectedSlip.esiEmployee.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600 dark:text-slate-300">
                        Professional Tax {selectedSlip.ptApplicable === false ? '(N/A)' : ''}
                      </span>
                      <span>₹{selectedSlip.profTax.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600 dark:text-slate-300">TDS</span>
                      <span>₹{selectedSlip.tds.toLocaleString('en-IN')}</span>
                    </div>
                    {selectedSlip.attendanceDeduction ? (
                      <div className="flex justify-between">
                        <span className="font-sans text-slate-600 dark:text-slate-300">Attendance / LOP</span>
                        <span>₹{selectedSlip.attendanceDeduction.toLocaleString('en-IN')}</span>
                      </div>
                    ) : null}
                    {selectedSlip.penaltyDeduction ? (
                      <div className="flex justify-between">
                        <span className="font-sans text-slate-600 dark:text-slate-300">Penalty</span>
                        <span>₹{selectedSlip.penaltyDeduction.toLocaleString('en-IN')}</span>
                      </div>
                    ) : null}
                    {selectedSlip.loanDeduction ? (
                      <div className="flex justify-between">
                        <span className="font-sans text-slate-600 dark:text-slate-300">Loan Recovery</span>
                        <span>₹{selectedSlip.loanDeduction.toLocaleString('en-IN')}</span>
                      </div>
                    ) : null}
                    {selectedSlip.advanceRecovery ? (
                      <div className="flex justify-between">
                        <span className="font-sans text-slate-600 dark:text-slate-300">Advance Recovery</span>
                        <span>₹{selectedSlip.advanceRecovery.toLocaleString('en-IN')}</span>
                      </div>
                    ) : null}
                    {selectedSlip.otherDeductions ? (
                      <div className="flex justify-between">
                        <span className="font-sans text-slate-600 dark:text-slate-300">Other Deductions</span>
                        <span>₹{selectedSlip.otherDeductions.toLocaleString('en-IN')}</span>
                      </div>
                    ) : null}
                    <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700 font-bold text-rose-600 dark:text-rose-400">
                      <span className="font-sans">Total Deductions</span>
                      <span>₹{selectedSlip.totalDeductions.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Net Salary & Payment Status */}
              <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-300">
                    Net Salary (Gross − Deductions)
                  </div>
                  <div className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-400">
                    ₹{selectedSlip.netSalary.toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="sm:text-right text-[11px]">
                  <div className="font-semibold text-slate-700 dark:text-slate-200">
                    Payment Status: <strong>{selectedSlipInfo.paymentStatus}</strong>
                  </div>
                  <div className="text-slate-500">
                    Method: {selectedSlipInfo.method}
                  </div>
                </div>
              </div>

              {/* Confirmed Payment Reference (Only shown when Paid) */}
              {selectedSlipPayment && selectedSlipPayment.paymentStatus === 'Paid' && (
                <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11px] font-mono">
                  <div>
                    <span className="text-[10px] font-sans text-slate-500 block">Status</span>
                    <strong className="text-emerald-700 dark:text-emerald-400">Paid</strong>
                  </div>
                  <div>
                    <span className="text-[10px] font-sans text-slate-500 block">Payment Date</span>
                    <strong className="text-slate-900 dark:text-white">
                      {selectedSlipPayment.cashPaymentDate || selectedSlipPayment.paymentDate || selectedSlipPayment.chequeDate || '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] font-sans text-slate-500 block">Method</span>
                    <strong className="text-slate-900 dark:text-white font-sans">
                      {selectedSlipInfo.method === 'Cash'
                        ? 'Cash'
                        : selectedSlipInfo.method === 'Cheque'
                        ? 'Cheque'
                        : selectedSlipPayment.paymentMode}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] font-sans text-slate-500 block">
                      {selectedSlipInfo.method === 'Cash'
                        ? 'Receipt No.'
                        : selectedSlipInfo.method === 'Cheque'
                        ? 'Cheque No.'
                        : 'UTR / Ref ID'}
                    </span>
                    <strong className="text-blue-700 dark:text-blue-300 break-all">
                      {selectedSlipInfo.method === 'Cash'
                        ? selectedSlipPayment.receiptNumber || '—'
                        : selectedSlipInfo.method === 'Cheque'
                        ? selectedSlipPayment.chequeNumber || '—'
                        : selectedSlipPayment.utrNumber || '—'}
                    </strong>
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 text-[10px] text-slate-400 text-center">
                Computer-generated salary slip issued by ZKC INDIA PRIVATE LIMITED.
              </div>
            </div>

            <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedSlip(null)}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* HR-Reviewed Safe Salary Structure Correction Modal */}
      {safeCorrectionModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
          data-testid="safe-salary-correction-modal"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-5xl w-full shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  HR-Approved Safe Salary Structure Correction
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Review and approve proper Basic, HRA, Conveyance, Medical, and Special Allowance structures for flagged employees.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSafeCorrectionModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-4 py-2.5 bg-blue-50 dark:bg-blue-950/30 border-b border-blue-200 dark:border-blue-800 text-[11px] text-blue-800 dark:text-blue-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <span>
                <strong>Safe Correction Guarantee:</strong> Every approved correction creates an audited{' '}
                <strong>Salary Correction</strong> revision entry. Previously Approved, Locked, Ready to Pay, and Paid payroll records are{' '}
                <strong>never modified</strong>. Only unlocked Draft / Ready for Review records for {selectedMonth} will refresh.
              </span>
            </div>

            <div className="p-4 overflow-y-auto flex-1 space-y-3">
              {Object.keys(safeCorrectionDrafts).length === 0 ? (
                <div className="text-center py-8 text-xs text-slate-500">
                  No unconfigured or misallocated salary structures detected in this cycle.
                </div>
              ) : (
                Object.entries(safeCorrectionDrafts).map(([empId, draft]) => {
                  const emp = employeeById.get(empId);
                  if (!emp) return null;
                  const currentSnap = buildCompensationSnapshotFromEmployee(emp);
                  const sumEarnings =
                    draft.basicSalary +
                    draft.hra +
                    draft.conveyanceAllowance +
                    draft.medicalAllowance +
                    draft.specialAllowance +
                    draft.otherAllowances;
                  const validation = validateSalaryStructure({
                    basicSalary: draft.basicSalary,
                    hra: draft.hra,
                    conveyanceAllowance: draft.conveyanceAllowance,
                    medicalAllowance: draft.medicalAllowance,
                    specialAllowance: draft.specialAllowance,
                    otherComponents: draft.otherAllowances,
                    grossSalary: draft.monthlyGross,
                  });

                  const updateDraftField = (
                    field:
                      | 'monthlyGross'
                      | 'basicSalary'
                      | 'hra'
                      | 'conveyanceAllowance'
                      | 'medicalAllowance'
                      | 'specialAllowance'
                      | 'otherAllowances',
                    rawValue: string
                  ) => {
                    const num = Math.max(0, Math.round(Number(rawValue) || 0));
                    setSafeCorrectionDrafts((prev) => {
                      const curr = prev[empId];
                      if (!curr) return prev;
                      if (field === 'monthlyGross') {
                        const calc = calculateSalaryStructureFromMonthlyGross(
                          num,
                          companySalaryPolicy,
                          emp.designation
                        );
                        return {
                          ...prev,
                          [empId]: {
                            ...curr,
                            monthlyGross: calc.grossSalary,
                            basicSalary: calc.basicSalary,
                            hra: calc.hra,
                            conveyanceAllowance: calc.conveyanceAllowance,
                            medicalAllowance: calc.medicalAllowance,
                            specialAllowance: calc.specialAllowance,
                            otherAllowances: calc.otherComponents,
                          },
                        };
                      }
                      const updated = { ...curr, [field]: num };
                      const newGross =
                        updated.basicSalary +
                        updated.hra +
                        updated.conveyanceAllowance +
                        updated.medicalAllowance +
                        updated.specialAllowance +
                        updated.otherAllowances;
                      return {
                        ...prev,
                        [empId]: { ...updated, monthlyGross: newGross },
                      };
                    });
                  };

                  return (
                    <div
                      key={empId}
                      className={`p-3.5 rounded-xl border space-y-3 ${
                        draft.selected && !validation.valid
                          ? 'border-rose-300 dark:border-rose-800 bg-rose-50/30 dark:bg-rose-950/20'
                          : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="flex items-center gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.selected}
                            onChange={(e) =>
                              setSafeCorrectionDrafts((prev) => ({
                                ...prev,
                                [empId]: { ...prev[empId], selected: e.target.checked },
                              }))
                            }
                            className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          <div>
                            <div className="text-xs font-bold text-slate-900 dark:text-white">
                              {emp.fullName}{' '}
                              <span className="font-mono text-slate-500 font-normal">({emp.employeeCode})</span>
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Current: Basic ₹{currentSnap.basicSalary.toLocaleString('en-IN')} · HRA ₹
                              {currentSnap.hra.toLocaleString('en-IN')} · Medical ₹
                              {currentSnap.medicalAllowance.toLocaleString('en-IN')} · Gross ₹
                              {currentSnap.grossSalary.toLocaleString('en-IN')}
                            </div>
                          </div>
                        </label>
                        <div className="text-right text-[11px] font-mono">
                          <span className="text-slate-500 font-sans">Corrected Gross: </span>
                          <strong className="text-emerald-700 dark:text-emerald-400">
                            ₹{sumEarnings.toLocaleString('en-IN')}
                          </strong>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-[11px]">
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">
                            Monthly Gross (Auto-Split)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={draft.monthlyGross}
                            onChange={(e) => updateDraftField('monthlyGross', e.target.value)}
                            className="w-full px-2 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 font-mono text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Basic</label>
                          <input
                            type="number"
                            min={0}
                            value={draft.basicSalary}
                            onChange={(e) => updateDraftField('basicSalary', e.target.value)}
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">HRA</label>
                          <input
                            type="number"
                            min={0}
                            value={draft.hra}
                            onChange={(e) => updateDraftField('hra', e.target.value)}
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Conveyance</label>
                          <input
                            type="number"
                            min={0}
                            value={draft.conveyanceAllowance}
                            onChange={(e) => updateDraftField('conveyanceAllowance', e.target.value)}
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Medical</label>
                          <input
                            type="number"
                            min={0}
                            value={draft.medicalAllowance}
                            onChange={(e) => updateDraftField('medicalAllowance', e.target.value)}
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Special</label>
                          <input
                            type="number"
                            min={0}
                            value={draft.specialAllowance}
                            onChange={(e) => updateDraftField('specialAllowance', e.target.value)}
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-slate-900 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Other</label>
                          <input
                            type="number"
                            min={0}
                            value={draft.otherAllowances}
                            onChange={(e) => updateDraftField('otherAllowances', e.target.value)}
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-slate-900 dark:text-white"
                          />
                        </div>
                      </div>

                      {draft.selected && !validation.valid && (
                        <div className="text-[11px] text-rose-700 dark:text-rose-300 font-medium">
                          {validation.errors.join(' ')}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500">
                {Object.values(safeCorrectionDrafts).filter((d) => d.selected).length} employee(s) selected for safe correction
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSafeCorrectionModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={
                    applyingSafeCorrections ||
                    Object.values(safeCorrectionDrafts).filter((d) => d.selected).length === 0 ||
                    Object.values(safeCorrectionDrafts).some(
                      (d) =>
                        d.selected &&
                        !validateSalaryStructure({
                          basicSalary: d.basicSalary,
                          hra: d.hra,
                          conveyanceAllowance: d.conveyanceAllowance,
                          medicalAllowance: d.medicalAllowance,
                          specialAllowance: d.specialAllowance,
                          otherComponents: d.otherAllowances,
                          grossSalary: d.monthlyGross,
                        }).valid
                    )
                  }
                  onClick={async () => {
                    setApplyingSafeCorrections(true);
                    try {
                      const selectedEntries = Object.entries(safeCorrectionDrafts).filter(([, d]) => d.selected);
                      let updatedCount = 0;
                      for (const [empId, draft] of selectedEntries) {
                        const emp = employeeById.get(empId);
                        if (!emp) continue;
                        const ok = await saveEmployeeSalaryStructure(empId, {
                          annualCtc: draft.monthlyGross * 12,
                          monthlyCtc: draft.monthlyGross,
                          monthlyGross: draft.monthlyGross,
                          basicSalary: draft.basicSalary,
                          hra: draft.hra,
                          conveyanceAllowance: draft.conveyanceAllowance,
                          medicalAllowance: draft.medicalAllowance,
                          specialAllowance: draft.specialAllowance,
                          otherAllowances: draft.otherAllowances,
                          designation: emp.designation,
                          revisionType: 'Salary Correction',
                          reason: 'HR-approved safe salary structure correction',
                          remarks: `Corrected via Payroll Review checklist for ${selectedMonth} by ${actorLabel}.`,
                        });
                        if (ok) updatedCount += 1;
                      }
                      if (updatedCount > 0) {
                        generatePayrollForMonth(selectedMonth, {
                          recalculateDrafts: true,
                          actorName: actorLabel,
                          branchId: effectiveBranchFilter === 'all' ? 'all' : effectiveBranchFilter,
                        });
                        showToast(
                          'success',
                          `Safely corrected salary structure for ${updatedCount} employee(s) and refreshed unlocked drafts.`,
                          'Salary Structures Corrected'
                        );
                        setSafeCorrectionModalOpen(false);
                      }
                    } finally {
                      setApplyingSafeCorrections(false);
                    }
                  }}
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {applyingSafeCorrections ? 'Applying...' : 'Approve & Apply Safe Corrections'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pay Salary Confirmation Modal (Bank Transfer + Cash) */}
      <PaySalaryModal
        record={payModalRecord}
        employee={payModalRecord ? employeeById.get(payModalRecord.employeeId) : undefined}
        payment={payModalPayment}
        companyBankAccounts={companyBankAccounts}
        actorLabel={actorLabel}
        canManagePayments={canManagePayments}
        onClose={() => setPayModalTarget(null)}
        onOpenEmployee360={(emp) => openDossier(emp)}
        onConfirmPayment={handleConfirmPaySalary}
      />

      {/* Cash Salary Receipt Modal */}
      <CashSalaryReceiptModal
        payment={receiptModalPayment}
        onClose={() => setReceiptModalPayment(null)}
      />
    </div>
  );
};
