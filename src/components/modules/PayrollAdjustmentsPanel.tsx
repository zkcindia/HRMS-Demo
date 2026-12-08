import React, { useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import {
  PayrollAdjustmentCategory,
  PayrollAdjustmentStatus,
  PayrollAdjustmentType,
} from '../../types/hrms';
import {
  DEDUCTION_ADJUSTMENT_TYPES,
  EARNING_ADJUSTMENT_TYPES,
} from '../../utils/payrollEngine';
import {
  CheckCircle2,
  Lock,
  Plus,
  Search,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
  XCircle,
} from 'lucide-react';
import { isPayrollRecordFinalized } from '../../utils/payrollEngine';

interface PayrollAdjustmentsPanelProps {
  selectedMonth: string;
  monthsList: string[];
  branchFilter: string;
  employeeFilterOverride?: string;
}

export const PayrollAdjustmentsPanel: React.FC<PayrollAdjustmentsPanelProps> = ({
  selectedMonth,
  monthsList,
  branchFilter,
  employeeFilterOverride,
}) => {
  const {
    employees,
    payroll,
    payrollAdjustments,
    addPayrollAdjustment,
    updatePayrollAdjustmentStatus,
    deletePayrollAdjustment,
    showToast,
  } = useHRMS();
  const { can, isEmployeeInScope, effectiveRole, currentEmployee } = useRbac();

  // Strictly enforce centralized RBAC (no hardcoded role bypasses)
  const canCreateAdjustment =
    can('payroll', 'create') ||
    can('payroll', 'edit') ||
    can('payroll', 'manage');
  const canApproveAdjustment =
    can('payroll', 'approve') ||
    can('payroll', 'manage');

  const actorLabel = currentEmployee?.fullName || effectiveRole;
  const todayIso = new Date().toISOString().split('T')[0];

  const [categoryFilter, setCategoryFilter] = useState<'all' | PayrollAdjustmentCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | PayrollAdjustmentStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [empId, setEmpId] = useState(employees[0]?.id || '');
  const [payrollMonth, setPayrollMonth] = useState(selectedMonth);
  const [category, setCategory] = useState<PayrollAdjustmentCategory>('Earning');
  const [adjType, setAdjType] = useState<PayrollAdjustmentType>('Performance Bonus');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(todayIso);
  const [remarks, setRemarks] = useState('');
  const [initialStatus, setInitialStatus] = useState<PayrollAdjustmentStatus>('Pending Approval');

  const isSelectedMonthFinalized = useMemo(() => {
    const monthRecs = payroll.filter(
      (p) =>
        p.monthYear === selectedMonth &&
        (branchFilter === 'all' || (p.branchId || p.branch) === branchFilter)
    );
    return monthRecs.length > 0 && monthRecs.every((p) => isPayrollRecordFinalized(p));
  }, [payroll, selectedMonth, branchFilter]);

  const filteredAdjustments = useMemo(() => {
    return payrollAdjustments.filter((adj) => {
      if (!isEmployeeInScope(adj.employeeId, adj.employeeName)) return false;
      if (selectedMonth && adj.payrollMonth !== selectedMonth) return false;
      if (branchFilter !== 'all' && adj.branch !== branchFilter) return false;
      if (employeeFilterOverride && employeeFilterOverride !== 'all' && adj.employeeId !== employeeFilterOverride) {
        return false;
      }
      if (categoryFilter !== 'all' && adj.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && adj.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const match =
          adj.employeeName.toLowerCase().includes(q) ||
          adj.employeeId.toLowerCase().includes(q) ||
          adj.employeeCode.toLowerCase().includes(q) ||
          adj.type.toLowerCase().includes(q) ||
          adj.reason.toLowerCase().includes(q) ||
          adj.id.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [
    payrollAdjustments,
    isEmployeeInScope,
    selectedMonth,
    branchFilter,
    employeeFilterOverride,
    categoryFilter,
    statusFilter,
    searchQuery,
  ]);

  const totalApprovedEarnings = filteredAdjustments
    .filter((a) => a.category === 'Earning' && (a.status === 'Approved' || a.status === 'Applied'))
    .reduce((s, a) => s + a.amount, 0);
  const totalApprovedDeductions = filteredAdjustments
    .filter((a) => a.category === 'Deduction' && (a.status === 'Approved' || a.status === 'Applied'))
    .reduce((s, a) => s + a.amount, 0);
  const pendingCount = filteredAdjustments.filter(
    (a) => a.status === 'Draft' || a.status === 'Pending Approval'
  ).length;

  const openModal = (presetCategory: PayrollAdjustmentCategory, presetType: PayrollAdjustmentType) => {
    setCategory(presetCategory);
    setAdjType(presetType);
    setPayrollMonth(selectedMonth);
    setEmpId(employees[0]?.id || '');
    setAmount('');
    setReason('');
    setRemarks('');
    setEffectiveDate(todayIso);
    setInitialStatus('Pending Approval');
    setIsModalOpen(true);
  };

  const handleCategorySwitch = (nextCat: PayrollAdjustmentCategory) => {
    setCategory(nextCat);
    setAdjType(nextCat === 'Earning' ? 'Bonus' : 'Penalty');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreateAdjustment) return;
    const emp = employees.find((x) => x.id === empId);
    const parsedAmount = Math.round(Number(amount) || 0);
    if (!emp) {
      showToast('error', 'Select a valid employee.', 'Validation Error');
      return;
    }
    if (parsedAmount <= 0) {
      showToast('error', 'Adjustment amount must be greater than ₹0.', 'Validation Error');
      return;
    }
    if (!reason.trim()) {
      showToast('error', 'Reason is mandatory for payroll adjustments.', 'Reason Required');
      return;
    }

    addPayrollAdjustment({
      employeeId: emp.id,
      employeeName: emp.fullName,
      employeeCode: emp.employeeCode,
      department: emp.department,
      branch: emp.branch,
      payrollMonth,
      type: adjType,
      category,
      amount: parsedAmount,
      reason: reason.trim(),
      effectiveDate,
      addedBy: actorLabel,
      approvedBy: initialStatus === 'Approved' ? actorLabel : undefined,
      approvalDate: initialStatus === 'Approved' ? todayIso : undefined,
      status: initialStatus,
      remarks: remarks.trim(),
    });

    setIsModalOpen(false);
  };

  const statusBadge = (status: PayrollAdjustmentStatus) => {
    switch (status) {
      case 'Applied':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800';
      case 'Approved':
        return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800';
      case 'Pending Approval':
        return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800';
      case 'Rejected':
        return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800';
      default:
        return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
    }
  };

  return (
    <div className="space-y-4" data-testid="payroll-adjustments-panel">
      {isSelectedMonthFinalized && (
        <div className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0 text-amber-600" />
          <span>
            <strong>{selectedMonth} Payroll is Finalized &amp; Locked.</strong> Adding new adjustments for {selectedMonth} is blocked to protect historical payroll integrity. Reopen the Pay Run (authorized roles) or record adjustments for next month.
          </span>
        </div>
      )}
      {/* KPI Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-slate-400 text-xs font-sans block mb-1">
            Approved Earning Adjustments ({selectedMonth})
          </span>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            +₹{totalApprovedEarnings.toLocaleString('en-IN')}
          </div>
          <span className="text-[10px] text-slate-500 font-sans mt-1 block">
            Bonus, Incentives, Commission, Overtime, Arrears, Reimbursement
          </span>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-slate-400 text-xs font-sans block mb-1">
            Approved Deduction Adjustments ({selectedMonth})
          </span>
          <div className="text-2xl font-bold text-rose-600 dark:text-rose-400">
            -₹{totalApprovedDeductions.toLocaleString('en-IN')}
          </div>
          <span className="text-[10px] text-slate-500 font-sans mt-1 block">
            Penalties, Advance &amp; Loan Recoveries, Deductions
          </span>
        </div>
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <span className="text-slate-400 text-xs font-sans block mb-1">
            Pending Approval ({selectedMonth})
          </span>
          <div className="text-2xl font-bold text-amber-600 dark:text-amber-400">{pendingCount}</div>
          <span className="text-[10px] text-slate-500 font-sans mt-1 block">
            Only Approved adjustments feed into Payroll Calculation
          </span>
        </div>
      </div>

      {/* Filter & Actions Bar */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs shadow-xs">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-52 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search adjustments by employee, ID, type, reason..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'all' | PayrollAdjustmentCategory)}
            className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium"
          >
            <option value="all">All Categories</option>
            <option value="Earning">Earnings Only</option>
            <option value="Deduction">Deductions Only</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | PayrollAdjustmentStatus)}
            className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium"
          >
            <option value="all">All Statuses</option>
            <option value="Draft">Draft</option>
            <option value="Pending Approval">Pending Approval</option>
            <option value="Approved">Approved</option>
            <option value="Applied">Applied</option>
            <option value="Rejected">Rejected</option>
          </select>
        </div>

        {canCreateAdjustment && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openModal('Earning', 'Performance Bonus')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-xs transition-colors"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              Add Bonus / Earning
            </button>
            <button
              type="button"
              onClick={() => openModal('Deduction', 'Penalty')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 hover:bg-rose-100 font-semibold transition-colors"
            >
              <TrendingDown className="w-3.5 h-3.5" />
              Add Penalty / Deduction
            </button>
          </div>
        )}
      </div>

      {/* Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400">
                <th className="p-3 font-semibold">Adjustment ID</th>
                <th className="p-3 font-semibold">Employee</th>
                <th className="p-3 font-semibold">Category &amp; Type</th>
                <th className="p-3 font-semibold">Amount (₹)</th>
                <th className="p-3 font-semibold">Reason &amp; Remarks</th>
                <th className="p-3 font-semibold">Effective Date</th>
                <th className="p-3 font-semibold">Status</th>
                {canApproveAdjustment && <th className="p-3 font-semibold text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredAdjustments.length === 0 ? (
                <tr>
                  <td
                    colSpan={canApproveAdjustment ? 8 : 7}
                    className="p-6 text-center text-slate-400"
                  >
                    No payroll adjustments recorded for {selectedMonth}.
                  </td>
                </tr>
              ) : (
                filteredAdjustments.map((adj) => (
                  <tr key={adj.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="p-3 font-mono font-semibold text-slate-700 dark:text-slate-300">
                      <div>{adj.id}</div>
                      <div className="text-[10px] text-slate-400">{adj.payrollMonth}</div>
                    </td>
                    <td className="p-3">
                      <div className="font-bold text-slate-900 dark:text-white">{adj.employeeName}</div>
                      <div className="text-[11px] font-mono text-slate-400">
                        {adj.employeeId} · {adj.employeeCode}
                      </div>
                    </td>
                    <td className="p-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase mb-0.5 ${
                          adj.category === 'Earning'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                        }`}
                      >
                        {adj.category}
                      </span>
                      <div className="font-semibold text-slate-800 dark:text-slate-200">{adj.type}</div>
                    </td>
                    <td
                      className={`p-3 font-mono font-bold text-sm tabular-nums ${
                        adj.category === 'Earning'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {adj.category === 'Earning' ? '+' : '-'}₹{adj.amount.toLocaleString('en-IN')}
                    </td>
                    <td className="p-3 max-w-xs">
                      <div className="font-medium text-slate-800 dark:text-slate-200">{adj.reason}</div>
                      {adj.remarks && <div className="text-[11px] text-slate-500">{adj.remarks}</div>}
                      <div className="text-[10px] text-slate-400 mt-0.5">Added by {adj.addedBy}</div>
                    </td>
                    <td className="p-3 font-mono text-slate-600 dark:text-slate-300">
                      {adj.effectiveDate}
                    </td>
                    <td className="p-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${statusBadge(
                          adj.status
                        )}`}
                      >
                        {adj.status}
                      </span>
                      {adj.approvedBy && (
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {adj.approvedBy} ({adj.approvalDate})
                        </div>
                      )}
                    </td>
                    {canApproveAdjustment && (
                      <td className="p-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {(adj.status === 'Draft' || adj.status === 'Pending Approval') && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  updatePayrollAdjustmentStatus(adj.id, 'Approved', actorLabel)
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updatePayrollAdjustmentStatus(adj.id, 'Rejected', actorLabel)
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 hover:bg-rose-50 text-[11px] font-semibold"
                              >
                                <XCircle className="w-3 h-3" />
                                Reject
                              </button>
                            </>
                          )}
                          {adj.status !== 'Applied' && (
                            <button
                              type="button"
                              onClick={() => deletePayrollAdjustment(adj.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                              title="Delete Adjustment"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Adjustment Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-xs">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-600" />
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                  Add Payroll Adjustment
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleCategorySwitch('Earning')}
                  className={`py-2 rounded-lg font-bold border transition-colors ${
                    category === 'Earning'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Earning (Bonus / Incentive)
                </button>
                <button
                  type="button"
                  onClick={() => handleCategorySwitch('Deduction')}
                  className={`py-2 rounded-lg font-bold border transition-colors ${
                    category === 'Deduction'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Deduction (Penalty / Recovery)
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Employee *
                  </label>
                  <select
                    value={empId}
                    onChange={(e) => setEmpId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.fullName} ({e.id})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Payroll Month *
                  </label>
                  <select
                    value={payrollMonth}
                    onChange={(e) => setPayrollMonth(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {monthsList.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Adjustment Type *
                  </label>
                  <select
                    value={adjType}
                    onChange={(e) => setAdjType(e.target.value as PayrollAdjustmentType)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {(category === 'Earning'
                      ? EARNING_ADJUSTMENT_TYPES
                      : DEDUCTION_ADJUSTMENT_TYPES
                    ).map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Amount (INR ₹) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="e.g. 2000"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono font-bold"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Effective Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={effectiveDate}
                    onChange={(e) => setEffectiveDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Initial Status
                  </label>
                  <select
                    value={initialStatus}
                    onChange={(e) => setInitialStatus(e.target.value as PayrollAdjustmentStatus)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Draft">Draft</option>
                    <option value="Pending Approval">Pending Approval</option>
                    {canApproveAdjustment && <option value="Approved">Approved</option>}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Reason *
                </label>
                <input
                  type="text"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={
                    category === 'Deduction'
                      ? 'e.g. Policy violation / safety audit penalty'
                      : 'e.g. Q1 project milestone performance bonus'
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Remarks
                </label>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Optional finance / HR notes"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                >
                  Save Adjustment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
