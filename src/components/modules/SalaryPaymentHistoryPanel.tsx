import React, { useEffect, useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import {
  SalaryPaymentMethod,
  SalaryPaymentRecord,
  SalaryPaymentStatus,
} from '../../types/hrms';
import { getBranchNameById } from '../../utils/branchMaster';
import {
  isPayrollRecordFinalized,
  maskAccountNumber,
  resolveSalaryPaymentMethod,
  SUPPORTED_SALARY_PAYMENT_METHODS,
} from '../../utils/payrollEngine';
import {
  buildBranchBankMethodSummaryFromPayments,
  buildBranchWiseSummaryFromPayments,
  exportBankPaymentUploadFile,
  exportSalaryPaymentHistoryToExcel,
} from '../../utils/salaryExportExcel';
import { CashSalaryReceiptModal } from './CashSalaryReceiptModal';
import {
  Building2,
  CreditCard,
  Download,
  FileSpreadsheet,
  ReceiptText,
  Search,
  ShieldCheck,
} from 'lucide-react';

interface SalaryPaymentHistoryPanelProps {
  monthsList: string[];
  globalBranchFilter: string;
  defaultMonth?: string;
}

const formatINR = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

export const SalaryPaymentHistoryPanel: React.FC<SalaryPaymentHistoryPanelProps> = ({
  monthsList,
  globalBranchFilter,
  defaultMonth,
}) => {
  const { employees, branches, payroll, salaryPayments, paymentBatches, showToast } = useHRMS();
  const { can, isEmployeeInScope, scopedBranches, effectiveRole } = useRbac();

  const isSelfServiceEmployee = effectiveRole === 'employee';
  const canExportHistory =
    !isSelfServiceEmployee && (can('payroll', 'export') || can('payroll', 'manage'));

  // Only Finance / Super Admin (payroll.manage) can optionally include full unmasked account numbers in Excel; HR never sees unmasked accounts
  const canRevealFullAccountInExport = !isSelfServiceEmployee && can('payroll', 'manage');

  const [monthFilter, setMonthFilter] = useState<string>(defaultMonth || 'all');
  const [branchFilter, setBranchFilter] = useState<string>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [employeeFilter, setEmployeeFilter] = useState<string>('all');
  const [bankFilter, setBankFilter] = useState<string>('all');
  const [batchFilter, setBatchFilter] = useState<string>('all');
  const [methodFilter, setMethodFilter] = useState<'all' | SalaryPaymentMethod>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | SalaryPaymentStatus>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [includeFullAccountInExcel, setIncludeFullAccountInExcel] = useState<boolean>(false);
  const [receiptModalPayment, setReceiptModalPayment] = useState<SalaryPaymentRecord | null>(null);

  useEffect(() => {
    if (defaultMonth) {
      setMonthFilter(defaultMonth);
    }
  }, [defaultMonth]);

  const effectiveBranch = globalBranchFilter !== 'all' ? globalBranchFilter : branchFilter;

  const employeeLookup = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);

  // Combine persisted SalaryPaymentRecords with approved-but-unpaid payroll records so Payment History reflects Pending Payment before manual disbursement
  const scopedPayments = useMemo(() => {
    const persisted = salaryPayments.filter((sp) =>
      isEmployeeInScope(sp.employeeId, sp.employeeName)
    );
    const activePayrollIds = new Set<string>();
    persisted.forEach((sp) => {
      if (!['Rejected', 'Cancelled'].includes(sp.paymentStatus)) {
        activePayrollIds.add(sp.payrollId);
      }
    });

    const pendingVirtualRows: SalaryPaymentRecord[] = payroll
      .filter(
        (rec) =>
          isEmployeeInScope(rec.employeeId, rec.employeeName) &&
          isPayrollRecordFinalized(rec) &&
          !activePayrollIds.has(rec.id)
      )
      .map((rec) => {
        const emp = employeeLookup.get(rec.employeeId);
        const method = resolveSalaryPaymentMethod(emp, rec.salaryPaymentMethod || 'Bank Transfer');
        const isCash = method === 'Cash';
        const branchId = rec.branchId || rec.branch;
        const branchName = rec.branchName || getBranchNameById(branchId);
        return {
          id: `PENDING-${rec.id}`,
          payrollId: rec.id,
          payPeriod: rec.monthYear,
          employeeId: rec.employeeId,
          employeeCode: emp?.employeeCode || rec.employeeId,
          employeeName: rec.employeeName,
          department: rec.department,
          designation: rec.designation,
          branch: rec.branch,
          branchId,
          branchName,
          grossSalary: rec.grossEarnings,
          totalEarnings: rec.grossEarnings,
          totalDeductions: rec.totalDeductions,
          netPayable: rec.netSalary,
          paymentMethod: method,
          paymentMode: isCash ? 'Other' : method === 'Cheque' ? 'Cheque' : 'NEFT',
          bankName: isCash ? 'N/A' : emp?.bankName || rec.bankName || 'N/A',
          accountHolderName: isCash ? 'N/A' : emp?.accountHolderName || emp?.fullName || rec.employeeName,
          maskedAccountNumber: isCash
            ? 'N/A'
            : emp?.accountNumber
            ? maskAccountNumber(emp.accountNumber)
            : rec.bankAccountMasked || 'N/A',
          ifscCode: isCash ? 'N/A' : emp?.ifscCode || rec.ifscCode || 'N/A',
          paymentStatus: 'Pending' as SalaryPaymentStatus,
          processedBy: '—',
          remarks: 'Approved salary — pending manual payment',
          createdAt: rec.finalizedAt || rec.approvedAt || new Date().toISOString(),
          updatedAt: rec.finalizedAt || rec.approvedAt || new Date().toISOString(),
        };
      });

    return [...pendingVirtualRows, ...persisted];
  }, [salaryPayments, payroll, employeeLookup, isEmployeeInScope]);

  // Dynamic bank list derived from actual payment records + canonical employee bank records
  const dynamicBanks = useMemo(() => {
    const bankSet = new Set<string>();
    scopedPayments.forEach((sp) => {
      const m = sp.paymentMethod || 'Bank Transfer';
      if (m !== 'Cash' && sp.bankName && sp.bankName !== 'N/A') {
        bankSet.add(sp.bankName);
      }
    });
    employees.forEach((emp) => {
      if (isEmployeeInScope(emp.id, emp.fullName) && emp.bankName && emp.bankName !== 'N/A') {
        bankSet.add(emp.bankName);
      }
    });
    return Array.from(bankSet).sort();
  }, [scopedPayments, employees, isEmployeeInScope]);

  const departments = useMemo(
    () => Array.from(new Set(employees.map((e) => e.department))).sort(),
    [employees]
  );

  const scopedEmployees = useMemo(
    () => employees.filter((e) => isEmployeeInScope(e.id, e.fullName)),
    [employees, isEmployeeInScope]
  );

  const visibleBranches = scopedBranches;

  const availableBatchIds = useMemo(() => {
    const set = new Set<string>();
    paymentBatches.forEach((b) => set.add(b.id));
    scopedPayments.forEach((sp) => {
      if (sp.paymentBatchId) set.add(sp.paymentBatchId);
    });
    return Array.from(set).sort().reverse();
  }, [paymentBatches, scopedPayments]);

  const filteredPayments = useMemo(() => {
    return scopedPayments.filter((sp) => {
      const method = sp.paymentMethod || (sp.paymentMode === 'Cheque' ? 'Cheque' : 'Bank Transfer');
      const spBranch = sp.branchId || sp.branch;

      if (monthFilter !== 'all' && sp.payPeriod !== monthFilter) return false;
      if (effectiveBranch !== 'all' && spBranch !== effectiveBranch) return false;
      if (departmentFilter !== 'all' && sp.department !== departmentFilter) return false;
      if (employeeFilter !== 'all' && sp.employeeId !== employeeFilter) return false;
      if (batchFilter !== 'all' && (sp.paymentBatchId || '') !== batchFilter) return false;
      if (methodFilter !== 'all' && method !== methodFilter) return false;
      if (statusFilter !== 'all' && sp.paymentStatus !== statusFilter) return false;
      if (bankFilter !== 'all') {
        if (bankFilter === 'N/A (Cash)') {
          if (method !== 'Cash') return false;
        } else if ((sp.chequeBankName || sp.bankName) !== bankFilter) {
          return false;
        }
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hit =
          sp.employeeName.toLowerCase().includes(q) ||
          sp.employeeId.toLowerCase().includes(q) ||
          sp.employeeCode.toLowerCase().includes(q) ||
          sp.id.toLowerCase().includes(q) ||
          sp.payrollId.toLowerCase().includes(q) ||
          (sp.paymentBatchId || '').toLowerCase().includes(q) ||
          (sp.utrNumber || '').toLowerCase().includes(q) ||
          (sp.receiptNumber || '').toLowerCase().includes(q) ||
          (sp.chequeNumber || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [
    scopedPayments,
    monthFilter,
    effectiveBranch,
    departmentFilter,
    employeeFilter,
    batchFilter,
    methodFilter,
    statusFilter,
    bankFilter,
    searchQuery,
  ]);

  const metrics = useMemo(() => {
    const uniqueEmps = new Set(filteredPayments.map((p) => p.employeeId)).size;
    const totalGross = filteredPayments.reduce((s, p) => s + p.grossSalary, 0);
    const totalDeductions = filteredPayments.reduce((s, p) => s + p.totalDeductions, 0);
    const totalNet = filteredPayments.reduce((s, p) => s + p.netPayable, 0);
    const bankTotal = filteredPayments
      .filter((p) => (p.paymentMethod || 'Bank Transfer') === 'Bank Transfer')
      .reduce((s, p) => s + p.netPayable, 0);
    const cashTotal = filteredPayments
      .filter((p) => p.paymentMethod === 'Cash')
      .reduce((s, p) => s + p.netPayable, 0);
    const chequeTotal = filteredPayments
      .filter((p) => p.paymentMethod === 'Cheque')
      .reduce((s, p) => s + p.netPayable, 0);
    const paidTotal = filteredPayments
      .filter((p) => p.paymentStatus === 'Paid')
      .reduce((s, p) => s + p.netPayable, 0);
    const pendingTotal = filteredPayments
      .filter((p) =>
        ['Pending', 'Prepared', 'Approved', 'Processing', 'UTR Recorded'].includes(p.paymentStatus)
      )
      .reduce((s, p) => s + p.netPayable, 0);

    return {
      uniqueEmps,
      totalGross,
      totalDeductions,
      totalNet,
      bankTotal,
      cashTotal,
      chequeTotal,
      paidTotal,
      pendingTotal,
    };
  }, [filteredPayments]);

  const branchWiseSummary = useMemo(
    () => buildBranchWiseSummaryFromPayments(filteredPayments),
    [filteredPayments]
  );

  const groupedSummary = useMemo(
    () => buildBranchBankMethodSummaryFromPayments(filteredPayments),
    [filteredPayments]
  );

  const employeeById = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);

  const handleExportExcel = () => {
    if (!canExportHistory) return;
    if (filteredPayments.length === 0) {
      showToast('warning', 'No salary payment records match the current filters to export.', 'Nothing to Export');
      return;
    }
    const branchDisplayName =
      effectiveBranch !== 'all' ? getBranchNameById(effectiveBranch) : 'all';

    const result = exportSalaryPaymentHistoryToExcel({
      payments: filteredPayments,
      employees,
      filters: {
        month: monthFilter,
        branchName: branchDisplayName,
        department: departmentFilter,
        bank: bankFilter,
        paymentMethod: methodFilter,
        paymentStatus: statusFilter,
      },
      includeFullAccountNumber: canRevealFullAccountInExport && includeFullAccountInExcel,
    });

    showToast(
      'success',
      `Exported ${result.rowCount} payment record(s) to ${result.filename} (Summary + Detail sheets).`,
      'Excel Exported (.xlsx)'
    );
  };

  const handleExportBankFile = () => {
    if (!canExportHistory) return;
    const res = exportBankPaymentUploadFile({
      payments: filteredPayments,
      employees,
      monthLabel: monthFilter !== 'all' ? monthFilter : 'Filtered_Batch',
      includeFullAccountNumber: canRevealFullAccountInExport && includeFullAccountInExcel,
    });
    if (!res) {
      showToast(
        'info',
        'No eligible Pending/Approved/Processing Bank Transfer records found in current filter.',
        'No Bank Transfer Records'
      );
      return;
    }
    showToast(
      'success',
      `Exported ${res.count} Bank Transfer record(s) to ${res.filename} (Bank Upload Preparation).`,
      'Bank Payment File Ready'
    );
  };

  return (
    <div className="space-y-5">
      {/* Header + Export Controls */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Salary Payment History Ledger (Bank Transfer, Cash &amp; Cheque)
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Immutable historical disbursement ledger preserving branch snapshot, bank/cash method, manual UTR, and cash receipt acknowledgements.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canRevealFullAccountInExport && (
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeFullAccountInExcel}
                  onChange={(e) => setIncludeFullAccountInExcel(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Unmask Account # in Export
              </label>
            )}

            {canExportHistory && (
              <>
                <button
                  type="button"
                  onClick={handleExportBankFile}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors"
                  title="Bank Payment File / Bank Upload Preparation (does not directly execute bank transfers)"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Bank Payment File
                </button>
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-xs transition-colors"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Export Salary History (.xlsx)
                </button>
              </>
            )}
          </div>
        </div>

        {/* Multi-Dimensional Filter Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-9 gap-2.5 text-xs">
          <div className="relative xl:col-span-2">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Name, ID, Batch, UTR, Receipt #..."
              className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            aria-label="Filter History Month"
            className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium"
          >
            <option value="all">All Months</option>
            {monthsList.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          {globalBranchFilter === 'all' && (
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              aria-label="Filter History Branch"
              className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium"
            >
              <option value="all">All Branches</option>
              {visibleBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}

          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            aria-label="Filter History Department"
            className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium"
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
            aria-label="Filter History Employee"
            className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium"
          >
            <option value="all">All Employees</option>
            {scopedEmployees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.fullName} ({emp.id})
              </option>
            ))}
          </select>

          <select
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            aria-label="Filter History Payment Batch"
            className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium"
          >
            <option value="all">All Batches</option>
            {availableBatchIds.map((bid) => (
              <option key={bid} value={bid}>
                {bid}
              </option>
            ))}
          </select>

          <select
            value={bankFilter}
            onChange={(e) => setBankFilter(e.target.value)}
            aria-label="Filter History Bank"
            className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium"
          >
            <option value="all">All Banks</option>
            {dynamicBanks.map((bank) => (
              <option key={bank} value={bank}>
                {bank}
              </option>
            ))}
            <option value="N/A (Cash)">N/A (Cash)</option>
          </select>

          <select
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value as 'all' | SalaryPaymentMethod)}
            aria-label="Filter History Payment Method"
            className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium"
          >
            <option value="all">All Methods</option>
            {SUPPORTED_SALARY_PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | SalaryPaymentStatus)}
            aria-label="Filter History Payment Status"
            className="px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium"
          >
            <option value="all">All Statuses</option>
            <option value="Pending">Ready to Pay</option>
            <option value="Prepared">Prepared</option>
            <option value="Processing">Processing</option>
            <option value="UTR Recorded">UTR Recorded</option>
            <option value="Paid">Paid</option>
            <option value="Failed">Failed</option>
            <option value="Returned">Returned</option>
            <option value="Rejected">Rejected</option>
            <option value="Cancelled">Cancelled</option>
          </select>
        </div>

        {/* Dynamic Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 pt-1 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] uppercase text-slate-400 block">Employees</span>
            <strong className="text-sm font-mono text-slate-900 dark:text-white">{metrics.uniqueEmps}</strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] uppercase text-slate-400 block">Total Gross</span>
            <strong className="text-sm font-mono text-slate-900 dark:text-white">{formatINR(metrics.totalGross)}</strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] uppercase text-slate-400 block">Deductions</span>
            <strong className="text-sm font-mono text-rose-600 dark:text-rose-400">
              {formatINR(metrics.totalDeductions)}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] uppercase text-slate-400 block">Net Payable</span>
            <strong className="text-sm font-mono text-emerald-600 dark:text-emerald-400">
              {formatINR(metrics.totalNet)}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/60">
            <span className="text-[10px] uppercase text-blue-600 dark:text-blue-400 block">Bank Transfer</span>
            <strong className="text-sm font-mono text-blue-700 dark:text-blue-300">
              {formatINR(metrics.bankTotal)}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60">
            <span className="text-[10px] uppercase text-emerald-600 dark:text-emerald-400 block">Cash</span>
            <strong className="text-sm font-mono text-emerald-700 dark:text-emerald-300">
              {formatINR(metrics.cashTotal)}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/60">
            <span className="text-[10px] uppercase text-indigo-600 dark:text-indigo-400 block">Cheque</span>
            <strong className="text-sm font-mono text-indigo-700 dark:text-indigo-300">
              {formatINR(metrics.chequeTotal)}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60">
            <span className="text-[10px] uppercase text-amber-700 dark:text-amber-400 block">Pending Pay</span>
            <strong className="text-sm font-mono text-amber-700 dark:text-amber-300">
              {formatINR(metrics.pendingTotal)}
            </strong>
          </div>
        </div>
      </div>

      {/* Branch-wise Salary Summary Breakdown */}
      {branchWiseSummary.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-emerald-600" />
              Branch-wise Salary Summary
            </h4>
            <span className="text-[11px] font-mono text-slate-400">
              {branchWiseSummary.length} Branch(es)
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="pb-2 font-semibold">Branch</th>
                  <th className="pb-2 font-semibold text-right">Total Employees</th>
                  <th className="pb-2 font-semibold text-right">Total Gross</th>
                  <th className="pb-2 font-semibold text-right">Total Deductions</th>
                  <th className="pb-2 font-semibold text-right">Total Net Payable</th>
                  <th className="pb-2 font-semibold text-right">Bank Transfer</th>
                  <th className="pb-2 font-semibold text-right">Cash</th>
                  <th className="pb-2 font-semibold text-right">Cheque</th>
                  <th className="pb-2 font-semibold text-right">Paid Payments</th>
                  <th className="pb-2 font-semibold text-right">Pending Payments</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {branchWiseSummary.map((row) => (
                  <tr key={row.branchId}>
                    <td className="py-2 font-semibold text-slate-900 dark:text-white">{row.branchName}</td>
                    <td className="py-2 font-mono text-right">{row.employeesCount}</td>
                    <td className="py-2 font-mono text-right">{formatINR(row.grossSalary)}</td>
                    <td className="py-2 font-mono text-right text-rose-600 dark:text-rose-400">
                      {formatINR(row.totalDeductions)}
                    </td>
                    <td className="py-2 font-mono font-semibold text-right text-slate-900 dark:text-white">
                      {formatINR(row.netPayable)}
                    </td>
                    <td className="py-2 font-mono text-right text-blue-600 dark:text-blue-400">
                      {formatINR(row.bankTransferAmount)}
                    </td>
                    <td className="py-2 font-mono text-right text-emerald-600 dark:text-emerald-400">
                      {formatINR(row.cashAmount)}
                    </td>
                    <td className="py-2 font-mono text-right text-indigo-600 dark:text-indigo-400">
                      {formatINR(row.chequeAmount)}
                    </td>
                    <td className="py-2 font-mono font-semibold text-right text-emerald-600 dark:text-emerald-400">
                      {formatINR(row.paidAmount)}
                    </td>
                    <td className="py-2 font-mono font-semibold text-right text-amber-600 dark:text-amber-400">
                      {formatINR(row.pendingAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Bank-wise + Branch-wise Summary Breakdown */}
      {groupedSummary.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-emerald-600" />
              Bank-wise + Branch-wise Summary
            </h4>
            <span className="text-[11px] font-mono text-slate-400">
              {groupedSummary.length} Group(s) · Paid {formatINR(metrics.paidTotal)}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="pb-2 font-semibold">Branch</th>
                  <th className="pb-2 font-semibold">Bank</th>
                  <th className="pb-2 font-semibold">Payment Method</th>
                  <th className="pb-2 font-semibold text-right">Employees</th>
                  <th className="pb-2 font-semibold text-right">Net Payable</th>
                  <th className="pb-2 font-semibold text-right">Paid</th>
                  <th className="pb-2 font-semibold text-right">Pending</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {groupedSummary.map((row) => (
                  <tr key={`${row.branchId}-${row.bankName}-${row.paymentMethod}`}>
                    <td className="py-2 font-semibold text-slate-900 dark:text-white">{row.branchName}</td>
                    <td className="py-2 text-slate-700 dark:text-slate-300">{row.bankName}</td>
                    <td className="py-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          row.paymentMethod === 'Cash'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : row.paymentMethod === 'Cheque'
                            ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                            : 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                        }`}
                      >
                        {row.paymentMethod}
                      </span>
                    </td>
                    <td className="py-2 font-mono text-right">{row.employeesCount}</td>
                    <td className="py-2 font-mono font-semibold text-right text-slate-900 dark:text-white">
                      {formatINR(row.netPayable)}
                    </td>
                    <td className="py-2 font-mono font-semibold text-right text-emerald-600 dark:text-emerald-400">
                      {formatINR(row.paidAmount)}
                    </td>
                    <td className="py-2 font-mono font-semibold text-right text-amber-600 dark:text-amber-400">
                      {formatINR(row.pendingAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Full 17-Column Salary Payment History Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Detailed Salary Payment Records ({filteredPayments.length})
          </h4>
          <span className="text-[11px] text-slate-400">
            Cash payments display N/A for Bank/Account and show Receipt Number
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs whitespace-nowrap">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                <th className="px-3 py-2.5 font-semibold">Payment ID</th>
                <th className="px-3 py-2.5 font-semibold">Payment Batch ID</th>
                <th className="px-3 py-2.5 font-semibold">Payroll ID</th>
                <th className="px-3 py-2.5 font-semibold">Payroll Month</th>
                <th className="px-3 py-2.5 font-semibold">Payment Date</th>
                <th className="px-3 py-2.5 font-semibold">Employee ID</th>
                <th className="px-3 py-2.5 font-semibold">Employee Code</th>
                <th className="px-3 py-2.5 font-semibold">Employee Name</th>
                <th className="px-3 py-2.5 font-semibold">Branch</th>
                <th className="px-3 py-2.5 font-semibold">Department</th>
                <th className="px-3 py-2.5 font-semibold">Designation</th>
                <th className="px-3 py-2.5 font-semibold text-right">Gross Salary</th>
                <th className="px-3 py-2.5 font-semibold text-right">Total Earnings</th>
                <th className="px-3 py-2.5 font-semibold text-right">Total Deductions</th>
                <th className="px-3 py-2.5 font-semibold text-right">Net Payable</th>
                <th className="px-3 py-2.5 font-semibold">Payment Method</th>
                <th className="px-3 py-2.5 font-semibold">Bank Name</th>
                <th className="px-3 py-2.5 font-semibold">Masked Account</th>
                <th className="px-3 py-2.5 font-semibold">IFSC Code</th>
                <th className="px-3 py-2.5 font-semibold">UTR / Txn ID</th>
                <th className="px-3 py-2.5 font-semibold">Cash Receipt #</th>
                <th className="px-3 py-2.5 font-semibold">Payment Status</th>
                <th className="px-3 py-2.5 font-semibold">Processed By</th>
                <th className="px-3 py-2.5 font-semibold">Remarks</th>
                <th className="px-3 py-2.5 font-semibold text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredPayments.length === 0 ? (
                <tr>
                  <td colSpan={25} className="px-4 py-10 text-center text-slate-400">
                    No salary payment history records match the selected filters. Prepare and confirm payments under the Salary Payments tab.
                  </td>
                </tr>
              ) : (
                filteredPayments.map((sp) => {
                  const emp = employeeById.get(sp.employeeId);
                  const method = sp.paymentMethod || (sp.paymentMode === 'Cheque' ? 'Cheque' : 'Bank Transfer');
                  const isCash = method === 'Cash';
                  const isCheque = method === 'Cheque';
                  const branchLabel = sp.branchName || getBranchNameById(sp.branchId || sp.branch);
                  const dateDisplay = sp.cashPaymentDate || sp.paymentDate || sp.chequeDate || '—';
                  const designationLabel = sp.designation || emp?.designation || '—';
                  const isVirtualPending = sp.id.startsWith('PENDING-');

                  return (
                    <tr key={sp.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-3 py-2.5 font-mono text-slate-700 dark:text-slate-300">
                        {isVirtualPending ? <span className="text-slate-400 italic">Not Paid</span> : sp.id}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-indigo-700 dark:text-indigo-300 font-semibold">
                        {sp.paymentBatchId || '—'}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-500 dark:text-slate-400">{sp.payrollId}</td>
                      <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-white">{sp.payPeriod}</td>
                      <td className="px-3 py-2.5 font-mono text-slate-600 dark:text-slate-300">{dateDisplay}</td>
                      <td className="px-3 py-2.5 font-mono text-slate-700 dark:text-slate-300">{sp.employeeId}</td>
                      <td className="px-3 py-2.5 font-mono text-slate-500 dark:text-slate-400">{sp.employeeCode}</td>
                      <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-white">{sp.employeeName}</td>
                      <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">{branchLabel}</td>
                      <td className="px-3 py-2.5 text-slate-600 dark:text-slate-400">{sp.department}</td>
                      <td className="px-3 py-2.5 text-slate-600 dark:text-slate-400">{designationLabel}</td>
                      <td className="px-3 py-2.5 font-mono text-right">{formatINR(sp.grossSalary)}</td>
                      <td className="px-3 py-2.5 font-mono text-right">{formatINR(sp.totalEarnings)}</td>
                      <td className="px-3 py-2.5 font-mono text-right text-rose-600 dark:text-rose-400">
                        -{formatINR(sp.totalDeductions)}
                      </td>
                      <td className="px-3 py-2.5 font-mono font-bold text-right text-emerald-600 dark:text-emerald-400">
                        {formatINR(sp.netPayable)}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            isCash
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                              : isCheque
                              ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                              : 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                          }`}
                        >
                          {method}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300">
                        {isCash ? 'N/A' : sp.chequeBankName || sp.bankName || 'N/A'}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-600 dark:text-slate-300">
                        {isCash ? 'N/A' : sp.maskedAccountNumber || 'N/A'}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-slate-600 dark:text-slate-300">
                        {isCash ? 'N/A' : sp.ifscCode || 'N/A'}
                      </td>
                      <td className="px-3 py-2.5 font-mono font-semibold text-slate-900 dark:text-white">
                        {isCash
                          ? 'N/A'
                          : isCheque
                          ? sp.chequeNumber
                            ? `CHQ-${sp.chequeNumber}`
                            : '—'
                          : sp.utrNumber || '—'}
                      </td>
                      <td className="px-3 py-2.5 font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {isCash ? sp.receiptNumber || '—' : 'N/A'}
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            sp.paymentStatus === 'Paid'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                              : sp.paymentStatus === 'Failed' ||
                                sp.paymentStatus === 'Returned' ||
                                sp.paymentStatus === 'Rejected' ||
                                sp.paymentStatus === 'Cancelled'
                              ? 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                              : sp.paymentStatus === 'Prepared'
                              ? 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                              : 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                          }`}
                        >
                          {sp.paymentStatus === 'Pending' || sp.paymentStatus === 'Approved'
                            ? 'Ready to Pay'
                            : sp.paymentStatus}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">
                        {sp.paidBy || sp.processedBy}
                      </td>
                      <td className="px-3 py-2.5 text-slate-500 dark:text-slate-400 max-w-44 truncate" title={sp.remarks || ''}>
                        {sp.remarks || '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {isCash && !isVirtualPending ? (
                          <button
                            type="button"
                            onClick={() => setReceiptModalPayment(sp)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-200 dark:border-emerald-800"
                          >
                            <ReceiptText className="w-3 h-3" />
                            View Receipt
                          </button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <CashSalaryReceiptModal
        payment={receiptModalPayment}
        onClose={() => setReceiptModalPayment(null)}
      />
    </div>
  );
};
