import React, { useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { AllowanceRule, BranchLocation } from '../../types/hrms';
import {
  CheckCircle2,
  Percent,
  Plus,
  Search,
  Trash2,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import { getBranchNameById } from '../../utils/branchMaster';

type AllowanceTab = 'employee_allowances' | 'company_rules';

const ALLOWANCE_TYPES = [
  'Conveyance',
  'Telephone',
  'Food',
  'Travel',
  'Special',
  'Other',
] as const;

export const AllowancesModule: React.FC = () => {
  const {
    allowanceRules: allowanceList,
    employees,
    branches,
    activeBranch,
    addAllowanceRule,
    updateAllowanceRule,
    deleteAllowanceRule,
    showToast,
    setActiveModule,
  } = useHRMS();
  const { can, effectiveRole, isEmployeeInScope, scopedBranches, currentEmployee } = useRbac();

  const canView = can('allowances', 'view');
  const canCreate = can('allowances', 'create');
  const canEdit = can('allowances', 'edit');
  const canDelete = can('allowances', 'delete');
  const canApprove =
    can('allowances', 'approve') || can('allowances', 'edit') || can('payroll', 'approve');
  const actorLabel = currentEmployee?.fullName || effectiveRole;

  const [activeTab, setActiveTab] = useState<AllowanceTab>('employee_allowances');
  const [localBranchFilter, setLocalBranchFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Company CTC Rule Modal
  const [isAddRuleModalOpen, setIsAddRuleModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [percentage, setPercentage] = useState('');
  const [monthlyAmount, setMonthlyAmount] = useState('');
  const [applyToAllEmployees, setApplyToAllEmployees] = useState(false);
  const [taxable, setTaxable] = useState('Fully Taxable');
  const [statutory, setStatutory] = useState('No');

  // Employee Allowance Assignment Modal
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [selectedEmpId, setSelectedEmpId] = useState('');
  const [empAllowanceType, setEmpAllowanceType] = useState<string>('Conveyance');
  const [empAllowanceName, setEmpAllowanceName] = useState('');
  const [empMonthlyAmount, setEmpMonthlyAmount] = useState('');
  const [empFrequency, setEmpFrequency] = useState<'Recurring' | 'One-Time'>('Recurring');
  const [empEffectiveFrom, setEmpEffectiveFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [empEffectiveTo, setEmpEffectiveTo] = useState('');
  const [empTaxable, setEmpTaxable] = useState('Fully Taxable');
  const [autoApproveOnCreate, setAutoApproveOnCreate] = useState(true);

  const effectiveBranchFilter = activeBranch !== 'all' ? activeBranch : localBranchFilter;

  const employeeById = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);

  const scopedEmployees = useMemo(
    () =>
      employees.filter((e) => {
        if (!isEmployeeInScope(e.id, e.fullName)) return false;
        const empBr = e.branchId || e.branch;
        if (effectiveBranchFilter !== 'all' && empBr !== effectiveBranchFilter) return false;
        return !['Exited', 'Resigned', 'Terminated', 'Inactive'].includes(e.status);
      }),
    [employees, isEmployeeInScope, effectiveBranchFilter]
  );

  const companyRules = useMemo(
    () => allowanceList.filter((item) => item.scope !== 'employee'),
    [allowanceList]
  );

  const employeeAllowances = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allowanceList.filter((item) => {
      if (item.scope !== 'employee') return false;
      const emp = item.employeeId ? employeeById.get(item.employeeId) : undefined;
      if (!isEmployeeInScope(item.employeeId || '', item.employeeName || emp?.fullName || '')) {
        return false;
      }
      const itemBranch = item.branchId || emp?.branchId || emp?.branch;
      if (effectiveBranchFilter !== 'all' && itemBranch !== effectiveBranchFilter) return false;
      const normalizedStatus = item.status || 'Approved';
      if (statusFilter !== 'all' && normalizedStatus !== statusFilter) return false;
      if (q) {
        const hay = `${item.employeeName || ''} ${item.employeeId || ''} ${item.name} ${
          item.allowanceType || ''
        } ${item.branchName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allowanceList, employeeById, isEmployeeInScope, effectiveBranchFilter, statusFilter, searchQuery]);

  const summary = useMemo(() => {
    const approved = employeeAllowances.filter((a) => (a.status || 'Approved') === 'Approved');
    const pending = employeeAllowances.filter((a) => a.status === 'Pending');
    const approvedMonthlyTotal = approved.reduce((sum, a) => sum + (Number(a.monthlyAmount) || 0), 0);
    return {
      totalCount: employeeAllowances.length,
      approvedCount: approved.length,
      pendingCount: pending.length,
      approvedMonthlyTotal,
    };
  }, [employeeAllowances]);

  if (!canView) {
    return (
      <AccessDeniedView
        attemptedPath="/allowances"
        userRoleLabel={effectiveRole}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  const handleAddCompanyRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate) return;
    if (!name.trim() || !code.trim() || !percentage.trim()) {
      showToast('error', 'Please fill in all mandatory component fields.', 'Validation Error');
      return;
    }

    const parsedMonthly = Number(monthlyAmount);
    addAllowanceRule({
      scope: 'company',
      name: name.trim(),
      code: code.toUpperCase().replace(/\s+/g, '_'),
      percentage: percentage.trim(),
      monthlyAmount: Number.isFinite(parsedMonthly) && parsedMonthly > 0 ? Math.round(parsedMonthly) : undefined,
      applyToAllEmployees,
      taxable,
      statutory,
    });
    setName('');
    setCode('');
    setPercentage('');
    setMonthlyAmount('');
    setApplyToAllEmployees(false);
    setIsAddRuleModalOpen(false);
  };

  const handleAssignEmployeeAllowance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate) return;
    const emp = employeeById.get(selectedEmpId);
    const parsedAmount = Math.round(Number(empMonthlyAmount));

    if (!emp) {
      showToast('error', 'Please select an employee.', 'Validation Error');
      return;
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      showToast('error', 'Enter a valid allowance amount greater than ₹0.', 'Validation Error');
      return;
    }
    if (!empEffectiveFrom) {
      showToast('error', 'Select an effective from date.', 'Validation Error');
      return;
    }
    if (empFrequency === 'Recurring' && empEffectiveTo && empEffectiveTo < empEffectiveFrom) {
      showToast('error', 'Effective To date cannot be earlier than Effective From date.', 'Validation Error');
      return;
    }

    const displayName = empAllowanceName.trim() || `${empAllowanceType} Allowance`;
    const isApproved = canApprove && autoApproveOnCreate;
    const branchId = (emp.branchId || emp.branch) as BranchLocation;
    const branchName = emp.branchName || getBranchNameById(branchId);

    addAllowanceRule({
      scope: 'employee',
      name: displayName,
      code: `EMP_${empAllowanceType.toUpperCase().replace(/\s+/g, '_')}`,
      percentage:
        empFrequency === 'One-Time'
          ? `One-Time ₹${parsedAmount.toLocaleString('en-IN')}`
          : `Recurring ₹${parsedAmount.toLocaleString('en-IN')} / mo`,
      monthlyAmount: parsedAmount,
      taxable: empTaxable,
      statutory: 'No',
      applyToAllEmployees: false,
      employeeId: emp.id,
      employeeName: emp.fullName,
      branchId,
      branchName,
      allowanceType: empAllowanceType,
      frequency: empFrequency,
      effectiveFrom: empEffectiveFrom,
      effectiveTo: empFrequency === 'Recurring' && empEffectiveTo ? empEffectiveTo : undefined,
      status: isApproved ? 'Approved' : 'Pending',
      approvedBy: isApproved ? actorLabel : undefined,
      approvedAt: isApproved ? new Date().toISOString().slice(0, 10) : undefined,
    });

    setSelectedEmpId('');
    setEmpAllowanceType('Conveyance');
    setEmpAllowanceName('');
    setEmpMonthlyAmount('');
    setEmpFrequency('Recurring');
    setEmpEffectiveFrom(new Date().toISOString().slice(0, 10));
    setEmpEffectiveTo('');
    setIsAssignModalOpen(false);
  };

  const handleAllowanceApproval = (item: AllowanceRule, nextStatus: 'Approved' | 'Rejected') => {
    if (!canApprove) return;
    updateAllowanceRule(item.id, {
      status: nextStatus,
      approvedBy: actorLabel,
      approvedAt: new Date().toISOString().slice(0, 10),
    });
  };

  const handleDeleteAllowance = (id: string) => {
    if (!canDelete) return;
    deleteAllowanceRule(id);
  };

  const statusBadgeClass = (status?: string) => {
    switch (status || 'Approved') {
      case 'Approved':
        return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
      case 'Pending':
        return 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800';
      case 'Rejected':
      case 'Inactive':
      default:
        return 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800';
    }
  };

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-[10px] font-mono tracking-widest text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                CTC STRUCTURE &amp; STAFF ALLOWANCES
              </span>
              <span className="text-xs text-slate-400">· Auto-Synced with Monthly Payroll Engine</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Percent className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              Staff Allowances &amp; CTC Component Configurator
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Assign recurring or one-time employee allowances (Conveyance, Telephone, Food, Travel, Special) and manage company CTC rules
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
            {canCreate && (
              <button
                type="button"
                onClick={() => setIsAssignModalOpen(true)}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md transition-colors flex items-center gap-2"
              >
                <UserCheck className="w-4 h-4" />
                Assign Employee Allowance
              </button>
            )}
            {canCreate && (
              <button
                type="button"
                onClick={() => setIsAddRuleModalOpen(true)}
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs transition-colors flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Add CTC Rule
              </button>
            )}
          </div>
        </div>

        {/* Clean Tabs & Branch Selector */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab('employee_allowances')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === 'employee_allowances'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Employee Allowances ({employeeAllowances.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('company_rules')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === 'company_rules'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Company CTC Rules ({companyRules.length})
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <select
              value={effectiveBranchFilter}
              onChange={(e) => setLocalBranchFilter(e.target.value)}
              disabled={activeBranch !== 'all'}
              aria-label="Filter Branch"
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-medium text-slate-700 dark:text-slate-200 disabled:opacity-60"
            >
              <option value="all">All Branches</option>
              {(scopedBranches.length > 0 ? scopedBranches : branches.filter((b) => b.status === 'Active')).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* TAB 1: EMPLOYEE-SPECIFIC RECURRING / ONE-TIME ALLOWANCES */}
      {activeTab === 'employee_allowances' && (
        <div className="space-y-5">
          {/* KPI Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="text-[11px] font-semibold text-slate-500">Approved Employee Allowances</div>
              <div className="text-xl font-bold font-mono text-slate-900 dark:text-white mt-0.5">
                {summary.approvedCount}
              </div>
              <div className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-0.5">
                Auto-included in monthly Payroll
              </div>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="text-[11px] font-semibold text-slate-500">Pending Approval</div>
              <div className="text-xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-0.5">
                {summary.pendingCount}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Awaiting HR / Finance sign-off</div>
            </div>
            <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="text-[11px] font-semibold text-slate-500">Approved Monthly Impact</div>
              <div className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
                ₹{summary.approvedMonthlyTotal.toLocaleString('en-IN')}
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">Across active employee assignments</div>
            </div>
          </div>

          {/* Employee Allowance Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="relative flex-1 min-w-56 max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search employee, allowance type, branch..."
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter Status"
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium"
              >
                <option value="all">All Statuses</option>
                <option value="Approved">Approved</option>
                <option value="Pending">Pending</option>
                <option value="Rejected">Rejected</option>
              </select>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                    <th className="p-3.5 font-semibold">Employee</th>
                    <th className="p-3.5 font-semibold">Branch</th>
                    <th className="p-3.5 font-semibold">Allowance</th>
                    <th className="p-3.5 font-semibold">Frequency</th>
                    <th className="p-3.5 font-semibold">Effective Period</th>
                    <th className="p-3.5 font-semibold text-right">Amount</th>
                    <th className="p-3.5 font-semibold">Status</th>
                    <th className="p-3.5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {employeeAllowances.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-slate-400">
                        No employee-specific allowances assigned yet. Click{' '}
                        <strong className="text-slate-600 dark:text-slate-300">Assign Employee Allowance</strong> to
                        add Conveyance, Telephone, Food, Travel, or Special allowances that automatically calculate in
                        Payroll.
                      </td>
                    </tr>
                  ) : (
                    employeeAllowances.map((item) => {
                      const emp = item.employeeId ? employeeById.get(item.employeeId) : undefined;
                      const branchName =
                        item.branchName ||
                        (item.branchId ? getBranchNameById(item.branchId) : emp?.branchName || '—');
                      const status = item.status || 'Approved';
                      return (
                        <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="p-3.5">
                            <div className="font-bold text-slate-900 dark:text-white">
                              {item.employeeName || emp?.fullName || 'Unknown'}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500">
                              {item.employeeId} {emp ? `· ${emp.department}` : ''}
                            </div>
                          </td>
                          <td className="p-3.5 text-slate-700 dark:text-slate-300">{branchName}</td>
                          <td className="p-3.5">
                            <div className="font-semibold text-slate-900 dark:text-white">{item.name}</div>
                            <div className="text-[10px] text-slate-400">
                              {item.allowanceType || 'Allowance'} · {item.taxable}
                            </div>
                          </td>
                          <td className="p-3.5">
                            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-[10px]">
                              {item.frequency || 'Recurring'}
                            </span>
                          </td>
                          <td className="p-3.5 font-mono text-slate-600 dark:text-slate-300">
                            {item.effectiveFrom || 'Immediate'}
                            {item.frequency !== 'One-Time'
                              ? ` → ${item.effectiveTo || 'Ongoing'}`
                              : ''}
                          </td>
                          <td className="p-3.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            ₹{(item.monthlyAmount || 0).toLocaleString('en-IN')}
                          </td>
                          <td className="p-3.5">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusBadgeClass(
                                status
                              )}`}
                            >
                              {status}
                            </span>
                          </td>
                          <td className="p-3.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {canApprove && status === 'Pending' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleAllowanceApproval(item, 'Approved')}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleAllowanceApproval(item, 'Rejected')}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-[11px] font-semibold"
                                  >
                                    <XCircle className="w-3 h-3" />
                                    Reject
                                  </button>
                                </>
                              )}
                              {canDelete && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAllowance(item.id)}
                                  className="text-slate-400 hover:text-rose-500 transition-colors p-1"
                                  title="Delete Employee Allowance"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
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
      )}

      {/* TAB 2: COMPANY-WIDE CTC RULES (Existing Cards Preserved) */}
      {activeTab === 'company_rules' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {companyRules.map((item) => (
            <div
              key={item.id}
              className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-3 text-xs flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                    {item.code}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-slate-400 font-mono">{item.statutory}</span>
                    {canDelete && item.id !== 'ALW-01' && item.id !== 'ALW-02' && (
                      <button
                        type="button"
                        onClick={() => handleDeleteAllowance(item.id)}
                        className="text-slate-400 hover:text-rose-500 transition-colors p-1"
                        title="Delete Component"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <h4 className="font-bold text-sm text-slate-900 dark:text-white mt-2">{item.name}</h4>

                <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700/60 font-mono space-y-1 mt-3">
                  <div className="text-slate-700 dark:text-slate-300 font-bold">Rule: {item.percentage}</div>
                  {item.monthlyAmount ? (
                    <div className="text-[11px] text-emerald-600 dark:text-emerald-400">
                      Monthly Value: ₹{item.monthlyAmount.toLocaleString('en-IN')}
                    </div>
                  ) : null}
                  <div className="text-[11px] text-slate-500">Tax Status: {item.taxable}</div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-400">
                <span>Ref ID: {item.id}</span>
                {!['BASIC', 'HRA', 'CONV', 'SPECIAL_ALW'].includes(item.code) && item.monthlyAmount && canEdit ? (
                  <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-600 dark:text-slate-300 font-medium">
                    <input
                      type="checkbox"
                      checked={Boolean(item.applyToAllEmployees)}
                      onChange={(e) =>
                        updateAllowanceRule(item.id, { applyToAllEmployees: e.target.checked })
                      }
                      className="rounded border-slate-300"
                    />
                    Auto-include in Payroll
                  </label>
                ) : (
                  <span className="text-emerald-600 font-medium">Connected to Payroll Engine</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Assign Employee Allowance Modal */}
      {isAssignModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-emerald-500" />
                Assign Employee Staff Allowance
              </h3>
              <button
                type="button"
                onClick={() => setIsAssignModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAssignEmployeeAllowance} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Employee <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={selectedEmpId}
                  onChange={(e) => setSelectedEmpId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="">Select employee...</option>
                  {scopedEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.id}) — {emp.branchName || getBranchNameById(emp.branchId || emp.branch)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Allowance Type
                  </label>
                  <select
                    value={empAllowanceType}
                    onChange={(e) => setEmpAllowanceType(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {ALLOWANCE_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Frequency
                  </label>
                  <select
                    value={empFrequency}
                    onChange={(e) => setEmpFrequency(e.target.value as 'Recurring' | 'One-Time')}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Recurring">Recurring Monthly</option>
                    <option value="One-Time">One-Time</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Display Label (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder={`e.g. ${empAllowanceType} Allowance`}
                    value={empAllowanceName}
                    onChange={(e) => setEmpAllowanceName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Amount (₹) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    placeholder="e.g. 2000"
                    value={empMonthlyAmount}
                    onChange={(e) => setEmpMonthlyAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Effective From <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={empEffectiveFrom}
                    onChange={(e) => setEmpEffectiveFrom(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                {empFrequency === 'Recurring' ? (
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Effective To (Optional)
                    </label>
                    <input
                      type="date"
                      value={empEffectiveTo}
                      onChange={(e) => setEmpEffectiveTo(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Tax Treatment
                    </label>
                    <select
                      value={empTaxable}
                      onChange={(e) => setEmpTaxable(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                    >
                      <option value="Fully Taxable">Fully Taxable</option>
                      <option value="Section 10 Exempt">Section 10 Exempt</option>
                      <option value="Reimbursement Against Bill">Reimbursement Against Bill</option>
                    </select>
                  </div>
                )}
              </div>

              {canApprove && (
                <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoApproveOnCreate}
                    onChange={(e) => setAutoApproveOnCreate(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Approve immediately (auto-include in next payroll calculation)
                </label>
              )}

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAssignModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Save Employee Allowance
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Company CTC Rule Modal (Existing Preserved) */}
      {isAddRuleModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Percent className="w-4 h-4 text-emerald-500" />
                Configure Salary Allowance Component
              </h3>
              <button
                type="button"
                onClick={() => setIsAddRuleModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddCompanyRule} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Component Display Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Remote Lab Connectivity & Broadband Allowance"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    System Code (Uppercase)
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. BROADBAND_ALW"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono uppercase"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Computation Rule / Amount
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Fixed ₹2,500 / mo or 10% Basic"
                    value={percentage}
                    onChange={(e) => setPercentage(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tax Treatment
                  </label>
                  <select
                    value={taxable}
                    onChange={(e) => setTaxable(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Fully Taxable">Fully Taxable</option>
                    <option value="Section 10 Exempt">Section 10 Exempt</option>
                    <option value="Reimbursement Against Bill">Reimbursement Against Bill</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Statutory Component
                  </label>
                  <select
                    value={statutory}
                    onChange={(e) => setStatutory(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="No">No (Voluntary Allowance)</option>
                    <option value="Statutory Component">Statutory Component</option>
                    <option value="PF Wage Basis">Included in PF Wage Basis</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Fixed Monthly Amount (₹, optional)
                  </label>
                  <input
                    type="number"
                    min="0"
                    placeholder="e.g. 2500"
                    value={monthlyAmount}
                    onChange={(e) => setMonthlyAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={applyToAllEmployees}
                      onChange={(e) => setApplyToAllEmployees(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Auto-apply in monthly Payroll
                  </label>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddRuleModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Save Component
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
