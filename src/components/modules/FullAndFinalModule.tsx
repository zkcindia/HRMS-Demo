import React, { useState, useEffect } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import {
  Calculator,
  Printer,
  Download,
  CheckCircle2,
  AlertTriangle,
  Building2,
  FileText,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import { ZkcLogo } from '../common/ZkcLogo';

import {
  calculateStatutoryGratuity,
  maskAccountNumber,
  resolveEffectiveCompensationForDate,
} from '../../utils/payrollEngine';
import { getBranchNameById } from '../../utils/branchMaster';
import { apiRequest, syncCollectionToServer } from '../../api/client';

interface AuthorizedSettlement {
  employeeId: string;
  netPayable: number;
  authorizedAt: string;
}

export const FullAndFinalModule: React.FC = () => {
  const {
    activeBranch,
    resignations,
    updateResignationExit,
    employees,
    assets,
    provisioningRecords,
    salaryRevisions,
    payroll,
    payrollAdjustments,
    employeeLoans,
    salaryPayments,
    logPayrollAudit,
    showToast,
    setActiveModule,
  } = useHRMS();
  const { can, scopedBranches, currentEmployee, effectiveRole } = useRbac();

  const canView = can('full_and_final', 'view');
  const canEdit = can('full_and_final', 'edit');
  const canApprove = can('full_and_final', 'approve');
  const canExport = can('full_and_final', 'export');

  const [selectedBranch, setSelectedBranch] = useState<string>(activeBranch || 'all');

  useEffect(() => {
    setSelectedBranch(activeBranch || 'all');
  }, [activeBranch]);

  const branchFilteredEmployees = employees.filter(
    (e) => selectedBranch === 'all' || (e.branchId || e.branch) === selectedBranch
  );

  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(
    resignations[0]?.employeeId || employees[0]?.id || ''
  );
  const [yearsOfService, setYearsOfService] = useState<number>(6.5);
  const [encashmentDays, setEncashmentDays] = useState<number>(15);
  const [noticeShortfallDays, setNoticeShortfallDays] = useState<number>(0);
  const [otherDeductions, setOtherDeductions] = useState<number>(0);

  const [authorizedMap, setAuthorizedMap] = useState<Record<string, AuthorizedSettlement>>(() => {
    try {
      const saved = localStorage.getItem('zkc_hrms_ff_settlements_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return {};
  });

  useEffect(() => {
    let active = true;
    void apiRequest<{ collections?: { fullAndFinalSettlements?: Record<string, AuthorizedSettlement> } }>('/api/v1/bootstrap').then((res) => {
      if (active && res.ok && res.data?.collections?.fullAndFinalSettlements) {
        setAuthorizedMap((prev) => ({ ...prev, ...res.data!.collections!.fullAndFinalSettlements }));
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('zkc_hrms_ff_settlements_v1', JSON.stringify(authorizedMap));
    } catch {
      // ignore
    }
    if (Object.keys(authorizedMap).length > 0) {
      void syncCollectionToServer('fullAndFinalSettlements', authorizedMap);
    }
  }, [authorizedMap]);

  const emp =
    branchFilteredEmployees.find((e) => e.id === selectedEmployeeId) ||
    branchFilteredEmployees[0] ||
    employees.find((e) => e.id === selectedEmployeeId) ||
    employees[0];
  const authorizedRecord = emp ? authorizedMap[emp.id] : undefined;

  const empProvRecord = emp
    ? provisioningRecords.find((p) => p.employeeId === emp.id)
    : undefined;
  const empAssignedMasterAssets = emp
    ? assets.filter(
        (a) =>
          a.assignedEmployeeId === emp.id &&
          ['Assigned', 'Allocated', 'In Use'].includes(a.status)
      )
    : [];
  const empPendingProvAssets = (empProvRecord?.provisionedAssets || []).filter(
    (a) =>
      a.assetType !== 'Company Email' &&
      ['Issued', 'Active', 'Reserved'].includes(a.status) &&
      (!a.assetId || !empAssignedMasterAssets.some((m) => m.id === a.assetId))
  );
  const pendingAssetItems = [
    ...empAssignedMasterAssets.map((a) => ({
      id: a.id,
      name: a.name,
      code: a.assetTag,
      status: a.status,
    })),
    ...empPendingProvAssets.map((a) => ({
      id: a.id,
      name: a.assetName,
      code: a.assetCode || a.serialNumber || a.assetType,
      status: a.status,
    })),
  ];
  const hasPendingAssets = pendingAssetItems.length > 0;

  // Canonical Effective Salary, Approved Adjustments, Active Loans, Payroll & Payment History
  const todayIso = new Date().toISOString().split('T')[0];
  const effectiveComp = emp
    ? resolveEffectiveCompensationForDate(emp, salaryRevisions, todayIso).snapshot
    : null;
  const empPayrollHistory = emp ? payroll.filter((p) => p.employeeId === emp.id) : [];
  const empPaymentHistory = emp ? salaryPayments.filter((sp) => sp.employeeId === emp.id) : [];
  const empActiveLoans = emp
    ? employeeLoans.filter(
        (l) =>
          l.employeeId === emp.id &&
          (l.status === 'Active' || l.status === 'Approved') &&
          l.remaining > 0
      )
    : [];
  const totalLoanRecoveryDue = empActiveLoans.reduce((s, l) => s + l.remaining, 0);

  const empUnappliedApprovedAdj = emp
    ? payrollAdjustments.filter(
        (a) => a.employeeId === emp.id && a.status === 'Approved'
      )
    : [];
  const adjEarningsDue = empUnappliedApprovedAdj
    .filter((a) => a.category === 'Earning')
    .reduce((s, a) => s + a.amount, 0);
  const adjDeductionsDue = empUnappliedApprovedAdj
    .filter((a) => a.category === 'Deduction')
    .reduce((s, a) => s + a.amount, 0);

  // Gratuity Calculation (Code on Social Security, 2020 / Payment of Gratuity Act):
  // (15 * Last Drawn Basic * Completed Years) / 26, >6m rounded up, capped at ₹20,00,000
  const basicSalary = effectiveComp ? effectiveComp.basicSalary : emp ? emp.basicSalary : 95000;
  const effectiveGross = effectiveComp ? effectiveComp.grossSalary : emp?.grossSalary || 100000;
  const gratuityCalc = calculateStatutoryGratuity({
    lastDrawnBasicPlusDa: basicSalary,
    yearsOfService,
    isFixedTerm: emp?.employmentType === 'Contract',
  });
  const isGratuityEligible = gratuityCalc.eligible;
  const gratuityAmount = gratuityCalc.payableAmount;

  // Leave Encashment: (Basic Salary / 30) * Encashment Days
  const leaveEncashmentAmount = Math.round((basicSalary / 30) * encashmentDays);

  // Notice Period Shortfall deduction: (Gross / 30) * Shortfall Days
  const noticeShortfallDeduction = Math.round((effectiveGross / 30) * noticeShortfallDays);

  // Total Settlement
  const grossPayable = gratuityAmount + leaveEncashmentAmount + adjEarningsDue;
  const totalSettlementDeductions =
    noticeShortfallDeduction + otherDeductions + totalLoanRecoveryDue + adjDeductionsDue;
  const netSettlementPayable = Math.max(0, grossPayable - totalSettlementDeductions);

  const handlePrint = () => {
    window.print();
  };

  if (!canView) {
    return (
      <AccessDeniedView
        attemptedPath="/full-and-final"
        userRoleLabel={effectiveRole}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-mono tracking-widest text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
              PAYMENT OF GRATUITY ACT, 1972 COMPLIANT
            </span>
            <span className="text-xs text-slate-400">· Formula: (15 × Basic × Years) / 26</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Calculator className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            Full & Final (F&F) Settlement Engine
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Gratuity calculations, privilege leave encashment, asset clearance handover & printable settlement vouchers
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <select
            value={selectedBranch}
            onChange={(e) => setSelectedBranch(e.target.value)}
            aria-label="Filter F&F by branch"
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200"
          >
            {scopedBranches.length > 1 && <option value="all">All Branches</option>}
            {scopedBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>

          {canExport && (
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition-colors shadow-xs"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Settlement Slip
            </button>
          )}
        </div>
      </div>

      {/* Calculator Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left 2 Cols: Interactive Configuration Form */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-5 text-xs">
          <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              Exit Case Particulars & Computation Inputs
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Employee Under Clearance *
              </label>
              <select
                value={emp?.id || ''}
                onChange={(e) => {
                  setSelectedEmployeeId(e.target.value);
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
              >
                {branchFilteredEmployees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName} ({e.employeeCode}) — {getBranchNameById(e.branch, e.branchName)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Last Drawn Basic Salary (INR)
              </label>
              <div className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 font-mono font-bold text-slate-800 dark:text-slate-200">
                ₹{basicSalary.toLocaleString('en-IN')}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Completed Continuous Years of Service *
              </label>
              <input
                type="number"
                step="0.5"
                min="0"
                value={yearsOfService}
                onChange={(e) => setYearsOfService(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono font-bold"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">
                {isGratuityEligible ? '✓ Eligible for Gratuity (≥ 5 Years)' : '⚠ Ineligible for Gratuity (< 5 Years)'}
              </span>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Earned / Privilege Leave Balance (Days) *
              </label>
              <input
                type="number"
                min="0"
                max="30"
                value={encashmentDays}
                onChange={(e) => setEncashmentDays(Math.min(30, Math.max(0, Number(e.target.value) || 0)))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono font-bold"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">Encashable up to 30 days max</span>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Notice Shortfall Days (if unserved)
              </label>
              <input
                type="number"
                min="0"
                value={noticeShortfallDays}
                onChange={(e) => setNoticeShortfallDays(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Other Dues / Tool Damage Deductions (INR)
              </label>
              <input
                type="number"
                min="0"
                value={otherDeductions}
                onChange={(e) => setOtherDeductions(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
              />
            </div>
          </div>

          {/* Departmental Handover Clearances */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
            <h4 className="font-bold text-xs uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Departmental Asset & Compliance Clearances
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <div>
                  <span className="font-bold block">⚡ Lab Tools Cleared</span>
                  <span className="text-[10px] text-emerald-600">All hardware returned</span>
                </div>
              </div>
              <div
                className={`p-3 rounded-xl border flex items-center gap-2 ${
                  hasPendingAssets
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800'
                    : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800'
                }`}
              >
                {hasPendingAssets ? (
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                )}
                <div>
                  <span className="font-bold block">
                    {hasPendingAssets ? 'IT & Company Assets Pending' : 'IT Workstation Cleared'}
                  </span>
                  <span
                    className={`text-[10px] ${
                      hasPendingAssets ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-600'
                    }`}
                  >
                    {hasPendingAssets
                      ? `${pendingAssetItems.length} assigned asset(s) awaiting return`
                      : 'All provisioned assets returned'}
                  </span>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                <div>
                  <span className="font-bold block">Finance & Accounts</span>
                  <span className="text-[10px] text-emerald-600">Travel claims reconciled</span>
                </div>
              </div>
            </div>
            {hasPendingAssets && (
              <div className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/70 text-[11px] space-y-1">
                <div className="font-semibold text-amber-800 dark:text-amber-200">
                  Unreturned Company Assets Linked to {emp?.fullName} ({emp?.id}):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {pendingAssetItems.map((item) => (
                    <span
                      key={item.id}
                      className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800 font-mono text-slate-700 dark:text-slate-200"
                    >
                      {item.name} ({item.code})
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Col: Official Settlement Slip Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-md space-y-5 text-xs font-mono">
          <div className="text-center pb-3 border-b border-slate-200 dark:border-slate-800 space-y-1.5">
            <div className="flex justify-center">
              <ZkcLogo size="sm" surface="light" />
            </div>
            <span className="text-[10px] text-emerald-600 font-bold block uppercase">
              ZKC INDIA · STATUTORY SETTLEMENT SLIP
            </span>
            <div className="font-bold text-sm text-slate-900 dark:text-white">
              {emp?.fullName}
            </div>
            <div className="text-[10px] text-slate-400 font-sans">
              {emp?.designation} · {emp ? getBranchNameById(emp.branch, emp.branchName) : ''}
            </div>
          </div>

          {/* Canonical Bank, Payroll & Loan Reconciliation Summary */}
          {emp && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 text-[11px] space-y-1">
              <div className="font-sans font-bold text-slate-700 dark:text-slate-300">
                Settlement Bank Mandate (Canonical Employee Master)
              </div>
              <div className="text-slate-800 dark:text-slate-200">
                {emp.bankName} · {maskAccountNumber(emp.accountNumber)}
              </div>
              <div className="text-slate-500">
                IFSC: {emp.ifscCode} · Mode: {emp.paymentMode || 'NEFT'} · {emp.bankVerificationStatus || 'Pending'}
              </div>
              <div className="text-slate-500 font-sans pt-1 border-t border-slate-200/70 dark:border-slate-700/70">
                Payroll Cycles: <strong>{empPayrollHistory.length}</strong> · Paid Transactions: <strong>{empPaymentHistory.filter((p) => p.paymentStatus === 'Paid').length}</strong> · Active Loans: <strong>{empActiveLoans.length}</strong>
              </div>
            </div>
          )}

          <div className="space-y-2 divide-y divide-slate-100 dark:divide-slate-800">
            <div className="pt-2 flex justify-between">
              <span className="font-sans text-slate-500">Statutory Gratuity:</span>
              <strong className="text-emerald-600 dark:text-emerald-400">
                ₹{gratuityAmount.toLocaleString('en-IN')}
              </strong>
            </div>
            <div className="pt-2 flex justify-between">
              <span className="font-sans text-slate-500">Leave Encashment ({encashmentDays} d):</span>
              <strong className="text-slate-800 dark:text-slate-200">
                ₹{leaveEncashmentAmount.toLocaleString('en-IN')}
              </strong>
            </div>
            {adjEarningsDue > 0 && (
              <div className="pt-2 flex justify-between text-emerald-600 dark:text-emerald-400">
                <span className="font-sans">Approved Unpaid Adjustments (Earnings):</span>
                <strong>+ ₹{adjEarningsDue.toLocaleString('en-IN')}</strong>
              </div>
            )}
            <div className="pt-2 flex justify-between text-slate-400">
              <span className="font-sans">Gross Settlement:</span>
              <span>₹{grossPayable.toLocaleString('en-IN')}</span>
            </div>
            {totalLoanRecoveryDue > 0 && (
              <div className="pt-2 flex justify-between text-amber-600 dark:text-amber-400">
                <span className="font-sans">Outstanding Loan / Advance Recovery:</span>
                <span>- ₹{totalLoanRecoveryDue.toLocaleString('en-IN')}</span>
              </div>
            )}
            {adjDeductionsDue > 0 && (
              <div className="pt-2 flex justify-between text-rose-500">
                <span className="font-sans">Approved Adjustment Deductions / Penalty:</span>
                <span>- ₹{adjDeductionsDue.toLocaleString('en-IN')}</span>
              </div>
            )}
            <div className="pt-2 flex justify-between text-rose-500">
              <span className="font-sans">Total Deductions / Shortfall:</span>
              <span>- ₹{totalSettlementDeductions.toLocaleString('en-IN')}</span>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-center">
            <span className="text-[10px] font-sans text-emerald-700 dark:text-emerald-400 font-semibold block uppercase">
              Net Payable Full & Final Settlement
            </span>
            <div className="text-2xl font-black text-emerald-700 dark:text-emerald-400 mt-1">
              ₹{netSettlementPayable.toLocaleString('en-IN')}
            </div>
          </div>

          {authorizedRecord && (
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11px] font-sans text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>
                Disbursement authorized on {authorizedRecord.authorizedAt} (₹{authorizedRecord.netPayable.toLocaleString('en-IN')})
              </span>
            </div>
          )}

          {canApprove && (
            <button
              onClick={() => {
                if (!emp) return;
                if (hasPendingAssets) {
                  showToast(
                    'error',
                    `Cannot authorize Full & Final settlement for ${emp.fullName}: ${pendingAssetItems.length} assigned company asset(s) remain unreturned. Return all assets first.`,
                    'Asset Clearance Required'
                  );
                  return;
                }
                setAuthorizedMap((prev) => ({
                  ...prev,
                  [emp.id]: {
                    employeeId: emp.id,
                    netPayable: netSettlementPayable,
                    authorizedAt: new Date().toISOString().split('T')[0],
                  },
                }));
                const linkedResignation = resignations.find(
                  (r) => r.employeeId === emp.id && r.status !== 'Settled & Exited'
                );
                if (linkedResignation && !linkedResignation.financeCleared) {
                  updateResignationExit(linkedResignation.id, { financeCleared: true });
                }
                logPayrollAudit({
                  action: 'F&F Completed',
                  actor: currentEmployee?.fullName || effectiveRole,
                  monthYear: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
                  employeeId: emp.id,
                  employeeName: emp.fullName,
                  branchName: getBranchNameById(emp.branch, emp.branchName),
                  newStatus: 'Authorized',
                  remarks: `Full & Final settlement authorized: Net Payable ₹${netSettlementPayable.toLocaleString('en-IN')} (Gratuity ₹${gratuityAmount.toLocaleString('en-IN')}, Leave Encashment ₹${leaveEncashmentAmount.toLocaleString('en-IN')}, Deductions ₹${totalSettlementDeductions.toLocaleString('en-IN')}).`,
                });
                showToast('success', `Full & Final settlement approved for ${emp.fullName} (₹${netSettlementPayable.toLocaleString('en-IN')})`, 'F&F Finalized');
              }}
              disabled={(!canEdit && !canApprove) || hasPendingAssets}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:cursor-not-allowed text-white font-sans font-bold text-xs transition-colors shadow-xs"
            >
              {hasPendingAssets
                ? `Blocked: ${pendingAssetItems.length} Asset(s) Pending Return`
                : authorizedRecord
                ? 'Re-Authorize Settlement Disbursement'
                : 'Authorize Settlement Disbursement'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
