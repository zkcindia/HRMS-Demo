import React, { useState } from 'react';
import {
  X,
  FileText,
  History,
  Sliders,
  Lock,
  AlertTriangle,
  XCircle,
  CheckCircle2,
  Building2,
  CreditCard,
  Banknote,
  ShieldCheck,
  Plus,
} from 'lucide-react';
import {
  Employee,
  PayrollAdjustmentCategory,
  PayrollAdjustmentType,
  PayrollRecord,
  PayrollValidationIssue,
  SalaryPaymentRecord,
} from '../../types/hrms';
import {
  buildCompensationSnapshotFromEmployee,
  DEDUCTION_ADJUSTMENT_TYPES,
  EARNING_ADJUSTMENT_TYPES,
  formatSafeBankSummary,
  isPayrollRecordFinalized,
  MISSING_SALARY_STRUCTURE_WARNING,
  resolveSalaryPaymentMethod,
  validateSalaryStructure,
} from '../../utils/payrollEngine';
import { getBranchNameById } from '../../utils/branchMaster';

interface EmployeePayrollDetailDrawerProps {
  record: PayrollRecord | null;
  employee?: Employee;
  payment?: SalaryPaymentRecord;
  issues?: PayrollValidationIssue[];
  canAddAdjustment?: boolean;
  canApproveSalary?: boolean;
  canPaySalary?: boolean;
  onQuickAddAdjustment?: (payload: {
    employeeId: string;
    payrollMonth: string;
    category: PayrollAdjustmentCategory;
    type: PayrollAdjustmentType;
    amount: number;
    reason: string;
  }) => void;
  onApproveSalary?: (record: PayrollRecord) => void;
  onPaySalary?: (record: PayrollRecord) => void;
  onClose: () => void;
  onViewPayslip: (record: PayrollRecord) => void;
  onViewSalaryHistory: (employeeId: string) => void;
  onViewAdjustments: (employeeId: string) => void;
}

function getFriendlyStatus(
  record: PayrollRecord,
  payment?: SalaryPaymentRecord
): string {
  if (payment?.paymentStatus === 'Paid' || record.status === 'Paid' || record.status === 'Disbursed') {
    return 'Paid';
  }
  if (payment?.paymentStatus === 'Failed') return 'Failed';
  if (payment?.paymentStatus === 'Cancelled') return 'Cancelled';
  if (
    payment &&
    ['Processing', 'UTR Recorded'].includes(payment.paymentStatus)
  ) {
    return 'Processing';
  }
  if (isPayrollRecordFinalized(record)) return 'Ready to Pay';
  if (record.status === 'Approved') return 'Approved';
  if (record.status === 'Draft') return 'Draft';
  return 'Ready for Review';
}

export const EmployeePayrollDetailDrawer: React.FC<EmployeePayrollDetailDrawerProps> = ({
  record,
  employee,
  payment,
  issues = [],
  canAddAdjustment = false,
  canApproveSalary = false,
  canPaySalary = false,
  onQuickAddAdjustment,
  onApproveSalary,
  onPaySalary,
  onClose,
  onViewPayslip,
  onViewSalaryHistory,
  onViewAdjustments,
}) => {
  const [showQuickAdj, setShowQuickAdj] = useState(false);
  const [adjCategory, setAdjCategory] = useState<PayrollAdjustmentCategory>('Earning');
  const [adjType, setAdjType] = useState<PayrollAdjustmentType>('Bonus');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjReason, setAdjReason] = useState('');

  if (!record) return null;

  const isLocked = isPayrollRecordFinalized(record);
  const friendlyStatus = getFriendlyStatus(record, payment);
  const bankStatus = employee?.bankVerificationStatus || record.bankVerificationStatus || 'Pending';
  const method =
    payment?.paymentMethod ||
    record.salaryPaymentMethod ||
    (employee ? resolveSalaryPaymentMethod(employee) : 'Bank Transfer');
  const isCash = method === 'Cash';
  const branchName = record.branchName || getBranchNameById(record.branchId || record.branch);
  const bankSummary = isCash
    ? 'Cash Payment'
    : formatSafeBankSummary(
        payment?.bankName || employee?.bankName || record.bankName,
        employee?.accountNumber,
        payment?.maskedAccountNumber || record.bankAccountMasked
      );

  const recValidation = validateSalaryStructure({
    basicSalary: record.basic,
    hra: record.hra,
    conveyanceAllowance: record.conveyance,
    medicalAllowance: record.medicalAllowance || 0,
    specialAllowance: record.specialAllowance,
    otherComponents: record.otherAllowances || record.otherEarnings || 0,
    grossSalary:
      record.basic +
      record.hra +
      record.conveyance +
      (record.medicalAllowance || 0) +
      record.specialAllowance +
      (record.otherAllowances || record.otherEarnings || 0),
  });
  const empValidation = employee
    ? validateSalaryStructure(buildCompensationSnapshotFromEmployee(employee))
    : null;
  const isSalaryStructureUnconfigured =
    record.basic <= 0 ||
    record.grossEarnings <= 0 ||
    recValidation.isUnconfigured ||
    recValidation.isMisallocated ||
    Boolean(empValidation?.isUnconfigured);

  const effectiveIssues: PayrollValidationIssue[] =
    isSalaryStructureUnconfigured && !issues.some((i) => i.code === 'MISSING_SALARY_STRUCTURE')
      ? [
          {
            id: `VAL-${record.employeeId}-MISSING_SALARY_STRUCTURE-DRAWER`,
            employeeId: record.employeeId,
            employeeName: record.employeeName,
            branchId: record.branchId || record.branch,
            branchName,
            severity: 'error',
            code: 'MISSING_SALARY_STRUCTURE',
            message: MISSING_SALARY_STRUCTURE_WARNING,
          },
          ...issues,
        ]
      : issues;
  const hasBlockingErrors = effectiveIssues.some((i) => i.severity === 'error');

  const otherFixedAllowances = Number(record.otherAllowances || 0);
  const variableOtherEarnings = Math.max(0, Number(record.otherEarnings || 0) - otherFixedAllowances);

  const earningsRows: Array<{ label: string; amount: number; highlight?: boolean }> = [
    { label: 'Basic Salary', amount: record.basic },
    { label: 'HRA', amount: record.hra },
    { label: 'Conveyance Allowance', amount: record.conveyance },
    { label: 'Medical Allowance', amount: record.medicalAllowance || 0 },
    { label: 'Special Allowance', amount: record.specialAllowance },
    ...(otherFixedAllowances > 0 ? [{ label: 'Other Allowances', amount: otherFixedAllowances }] : []),
    ...(record.overtimePay ? [{ label: 'Overtime', amount: record.overtimePay, highlight: true }] : []),
    ...(record.bonus ? [{ label: 'Bonus', amount: record.bonus, highlight: true }] : []),
    ...(record.incentive ? [{ label: 'Incentive / Commission', amount: record.incentive, highlight: true }] : []),
    ...(record.arrears ? [{ label: 'Arrears', amount: record.arrears, highlight: true }] : []),
    ...(record.reimbursement ? [{ label: 'Reimbursement', amount: record.reimbursement, highlight: true }] : []),
    ...(variableOtherEarnings > 0 ? [{ label: 'Other Earnings', amount: variableOtherEarnings }] : []),
  ];

  const deductionRows: Array<{ label: string; amount: number; note?: string }> = [
    {
      label: 'PF',
      amount: record.pfEmployee,
      note: record.pfApplicable === false ? 'Not Applicable' : record.employeePfRate ? `${record.employeePfRate}%` : undefined,
    },
    {
      label: 'ESI',
      amount: record.esiEmployee,
      note: record.esiApplicable === false ? 'Not Applicable' : record.employeeEsiRate ? `${record.employeeEsiRate}%` : undefined,
    },
    {
      label: 'PT (Professional Tax)',
      amount: record.profTax,
      note: record.ptApplicable === false ? 'Not Applicable' : undefined,
    },
    {
      label: 'TDS (Income Tax)',
      amount: record.tds,
      note: record.taxRegime ? `${record.taxRegime} Regime` : undefined,
    },
    ...(record.attendanceDeduction
      ? [{ label: 'Attendance / LOP Deduction', amount: record.attendanceDeduction }]
      : []),
    ...(record.penaltyDeduction ? [{ label: 'Penalty', amount: record.penaltyDeduction }] : []),
    ...(record.loanDeduction ? [{ label: 'Loan Recovery', amount: record.loanDeduction }] : []),
    ...(record.advanceRecovery ? [{ label: 'Advance Recovery', amount: record.advanceRecovery }] : []),
    ...(record.otherDeductions ? [{ label: 'Other Deductions', amount: record.otherDeductions }] : []),
  ];

  const availableAdjTypes: PayrollAdjustmentType[] =
    adjCategory === 'Earning'
      ? [...EARNING_ADJUSTMENT_TYPES]
      : [...DEDUCTION_ADJUSTMENT_TYPES];

  const handleCategoryChange = (cat: PayrollAdjustmentCategory) => {
    setAdjCategory(cat);
    setAdjType(cat === 'Earning' ? 'Bonus' : 'Penalty');
  };

  const handleSubmitQuickAdjustment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onQuickAddAdjustment || isLocked) return;
    const amt = Number(adjAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    onQuickAddAdjustment({
      employeeId: record.employeeId,
      payrollMonth: record.monthYear,
      category: adjCategory,
      type: adjType,
      amount: Math.round(amt),
      reason: adjReason.trim() || `${adjType} added during salary review`,
    });
    setAdjAmount('');
    setAdjReason('');
    setShowQuickAdj(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs">
      <div className="w-full max-w-xl bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 h-full flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Review Salary
            </div>
            <div className="flex items-center gap-2 flex-wrap mt-0.5">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {record.employeeName}
              </h3>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                {record.employeeId}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                {isLocked && <Lock className="w-2.5 h-2.5" />}
                {friendlyStatus}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {record.designation} · {record.department} · {branchName} · <strong>{record.monthYear}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {/* Validation Alerts if any */}
          {effectiveIssues.length > 0 && (
            <div className="space-y-1.5" data-testid="review-salary-validation-alerts">
              {effectiveIssues.map((issue) => (
                <div
                  key={issue.id}
                  className={`p-3 rounded-xl border flex items-start gap-2 ${
                    issue.severity === 'error'
                      ? 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                      : 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                  }`}
                >
                  {issue.severity === 'error' ? (
                    <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  )}
                  <div>
                    <div className="font-bold text-[11px] uppercase">
                      {issue.severity === 'error' ? 'Action Required Before Approval' : 'Review Notice'}
                    </div>
                    <div className="text-xs">{issue.message}</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Clear Salary Formula Summary: Gross Salary - Total Deductions = Net Salary */}
          <div className="p-4 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2.5">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-emerald-100 dark:border-emerald-900/60">
                <div className="text-[10px] font-semibold uppercase text-slate-500">Gross Salary</div>
                <div className="text-sm font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                  ₹{record.grossEarnings.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-rose-100 dark:border-rose-900/60">
                <div className="text-[10px] font-semibold uppercase text-rose-600 dark:text-rose-400">
                  Total Deductions
                </div>
                <div className="text-sm font-bold font-mono text-rose-600 dark:text-rose-400 mt-0.5">
                  -₹{record.totalDeductions.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-emerald-600 text-white">
                <div className="text-[10px] font-semibold uppercase text-emerald-100">Net Salary</div>
                <div className="text-sm font-bold font-mono mt-0.5">
                  ₹{record.netSalary.toLocaleString('en-IN')}
                </div>
              </div>
            </div>
            <div className="text-center text-[11px] font-mono text-emerald-800 dark:text-emerald-300">
              Gross Salary (₹{record.grossEarnings.toLocaleString('en-IN')}) − Total Deductions (₹
              {record.totalDeductions.toLocaleString('en-IN')}) ={' '}
              <strong>Net Salary (₹{record.netSalary.toLocaleString('en-IN')})</strong>
            </div>
          </div>

          {/* Attendance, Leave & Bank Account (Employee 360) */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <Building2 className="w-3 h-3" /> Attendance &amp; Leave
              </div>
              <div className="font-mono text-slate-900 dark:text-white font-bold">
                {record.daysPresent} / {record.totalWorkingDays} Payable Days
              </div>
              <div className="text-[11px] text-slate-500">
                Paid Leave: {record.paidLeaveDays || 0}d · Unpaid / LOP: {record.lopDays || 0}d
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between gap-1">
                <span className="flex items-center gap-1">
                  {isCash ? <Banknote className="w-3 h-3" /> : <CreditCard className="w-3 h-3" />} Employee Bank (Employee 360)
                </span>
                {!isCash && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase border ${
                      bankStatus === 'Verified'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                        : bankStatus === 'Rejected'
                        ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                        : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                    }`}
                  >
                    Bank {bankStatus}
                  </span>
                )}
              </div>
              <div className="font-semibold text-slate-900 dark:text-white">
                {bankSummary}
              </div>
              <div className="text-[11px] text-slate-500 font-mono">
                {isCash
                  ? 'Method: Cash'
                  : `IFSC: ${payment?.ifscCode || employee?.ifscCode || record.ifscCode || '—'}`}
              </div>
            </div>
          </div>

          {/* Earnings Breakdown */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="font-bold text-slate-800 dark:text-slate-200">Earnings</span>
              <span className="text-[11px] font-mono font-bold text-slate-800 dark:text-slate-200">
                ₹{record.grossEarnings.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {earningsRows.map((row) => (
                <div key={row.label} className="px-3.5 py-2 flex items-center justify-between">
                  <span
                    className={
                      row.highlight
                        ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                        : 'text-slate-700 dark:text-slate-300'
                    }
                  >
                    {row.label}
                  </span>
                  <span className="font-mono text-slate-900 dark:text-white">
                    ₹{row.amount.toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
              <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between font-bold">
                <span className="text-slate-900 dark:text-white">Gross Salary</span>
                <span className="font-mono text-slate-900 dark:text-white">
                  ₹{record.grossEarnings.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </div>

          {/* Deductions Breakdown */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-3.5 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="font-bold text-slate-800 dark:text-slate-200">Deductions</span>
              <span className="text-[11px] font-mono font-bold text-rose-600 dark:text-rose-400">
                -₹{record.totalDeductions.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {deductionRows.map((row) => (
                <div key={row.label} className="px-3.5 py-2 flex items-center justify-between">
                  <div>
                    <span className="text-slate-700 dark:text-slate-300">{row.label}</span>
                    {row.note && (
                      <span className="ml-1.5 text-[10px] text-slate-400">({row.note})</span>
                    )}
                  </div>
                  <span className="font-mono text-slate-900 dark:text-white">
                    ₹{row.amount.toLocaleString('en-IN')}
                  </span>
                </div>
              ))}
              <div className="px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between font-bold">
                <span className="text-slate-900 dark:text-white">Total Deductions</span>
                <span className="font-mono text-rose-600 dark:text-rose-400">
                  ₹{record.totalDeductions.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </div>

          {/* Permitted Monthly Adjustment Editor (Only when NOT locked and user is authorized; never allows direct Net Salary overwrite) */}
          {canAddAdjustment && onQuickAddAdjustment && !isLocked && (
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 bg-slate-50/70 dark:bg-slate-800/30 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-bold text-slate-800 dark:text-slate-200">
                    Monthly Salary Adjustment ({record.monthYear})
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Add a permitted monthly earning or deduction. Net Salary recalculates automatically.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowQuickAdj((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {showQuickAdj ? 'Hide' : 'Add Adjustment'}
                </button>
              </div>

              {showQuickAdj && (
                <form onSubmit={handleSubmitQuickAdjustment} className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-700">
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={adjCategory}
                      onChange={(e) => handleCategoryChange(e.target.value as PayrollAdjustmentCategory)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-semibold"
                    >
                      <option value="Earning">Earning (+)</option>
                      <option value="Deduction">Deduction (−)</option>
                    </select>
                    <select
                      value={adjType}
                      onChange={(e) => setAdjType(e.target.value as PayrollAdjustmentType)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                    >
                      {availableAdjTypes.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      required
                      value={adjAmount}
                      onChange={(e) => setAdjAmount(e.target.value)}
                      placeholder="Amount (₹)"
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={adjReason}
                      onChange={(e) => setAdjReason(e.target.value)}
                      placeholder="Reason (e.g. Sales incentive, overtime hours, late penalty)"
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold"
                    >
                      Apply &amp; Recalculate
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* Employer Contributions (Informational Only) */}
          <div className="p-3.5 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-800/70">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Employer Statutory Contributions (Not Deducted)
              </span>
              <span className="font-mono font-bold text-indigo-700 dark:text-indigo-300">
                ₹{((record.pfEmployer || 0) + (record.esiEmployer || 0)).toLocaleString('en-IN')}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 font-mono text-[11px] text-slate-700 dark:text-slate-300">
              <div>Employer PF: <strong>₹{(record.pfEmployer || 0).toLocaleString('en-IN')}</strong></div>
              <div>EPS (8.33%): <strong>₹{(record.epsEmployer || 0).toLocaleString('en-IN')}</strong></div>
              <div>Employer ESI: <strong>₹{(record.esiEmployer || 0).toLocaleString('en-IN')}</strong></div>
            </div>
          </div>

          {/* Payment Confirmation Snapshot if Paid */}
          {payment && payment.paymentStatus === 'Paid' && (
            <div className="p-3.5 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" /> Payment Confirmed
              </div>
              <div className="text-xs text-slate-700 dark:text-slate-300">
                {method === 'Cash'
                  ? `Cash handed over on ${payment.cashPaymentDate || payment.paymentDate || '—'} · Receipt #${payment.receiptNumber || '—'}`
                  : method === 'Cheque'
                  ? `Cheque #${payment.chequeNumber || '—'} (${payment.chequeBankName || 'Bank'}) · Date: ${payment.chequeDate || payment.paymentDate || '—'}`
                  : `${payment.paymentMode} on ${payment.paymentDate || '—'} · UTR: ${payment.utrNumber || '—'}`}
              </div>
              {payment.companyBankName && !isCash && (
                <div className="text-[11px] text-slate-500">
                  From Company Account: {payment.companyBankName} ({payment.companyAccountMasked || ''})
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            {!isLocked && canApproveSalary && onApproveSalary && (
              <button
                type="button"
                disabled={hasBlockingErrors}
                title={
                  hasBlockingErrors
                    ? isSalaryStructureUnconfigured
                      ? MISSING_SALARY_STRUCTURE_WARNING
                      : 'Resolve blocking validation errors before approving salary.'
                    : 'Approve Salary'
                }
                data-testid="drawer-approve-salary-btn"
                onClick={() => {
                  if (!hasBlockingErrors) onApproveSalary(record);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Approve Salary
              </button>
            )}
            {isLocked && canPaySalary && onPaySalary && friendlyStatus !== 'Paid' && (
              <button
                type="button"
                onClick={() => onPaySalary(record)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
              >
                <CreditCard className="w-3.5 h-3.5" />
                Pay Salary
              </button>
            )}
            {isLocked && (
              <button
                type="button"
                onClick={() => onViewPayslip(record)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-semibold transition-colors"
              >
                <FileText className="w-3.5 h-3.5" />
                View Payslip
              </button>
            )}
            <button
              type="button"
              onClick={() => onViewSalaryHistory(record.employeeId)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <History className="w-3.5 h-3.5" />
              Employee 360
            </button>
            <button
              type="button"
              onClick={() => onViewAdjustments(record.employeeId)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Sliders className="w-3.5 h-3.5" />
              All Adjustments
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
