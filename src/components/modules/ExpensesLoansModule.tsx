import React, { useState, useEffect } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { Receipt, Banknote, Calendar, Plus, CheckCircle2, Clock, X, Check, AlertCircle } from 'lucide-react';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import { emitHrmsNotification } from '../../utils/notificationBus';
import { getBranchNameById } from '../../utils/branchMaster';

export const ExpensesLoansModule: React.FC = () => {
  const {
    activeBranch,
    employees,
    employeeExpenses: expenses,
    employeeLoans: loans,
    addEmployeeExpense,
    updateEmployeeExpenseStatus,
    addEmployeeLoan,
    updateEmployeeLoanStatus,
    showToast,
    setActiveModule,
  } = useHRMS();
  const { can, currentEmployee, scopedEmployees, scopedBranches, isEmployeeInScope, effectiveRole } = useRbac();

  const canView = can('expenses_loans', 'view');
  const canCreate = can('expenses_loans', 'create');
  const canApprove = can('expenses_loans', 'approve');
  const actorLabel = currentEmployee?.fullName || effectiveRole;

  const [activeTab, setActiveTab] = useState<'expenses' | 'loans'>('expenses');
  const [selectedBranch, setSelectedBranch] = useState<string>(activeBranch || 'all');

  useEffect(() => {
    setSelectedBranch(activeBranch || 'all');
  }, [activeBranch]);

  // Modal states
  const [isNewExpenseModalOpen, setIsNewExpenseModalOpen] = useState(false);
  const [isNewLoanModalOpen, setIsNewLoanModalOpen] = useState(false);

  const defaultSelectableEmpId =
    currentEmployee?.id || scopedEmployees[0]?.id || employees[0]?.id || 'EMP-1001';

  // New Expense form state
  const [expenseEmpId, setExpenseEmpId] = useState(defaultSelectableEmpId);
  const [expenseCategory, setExpenseCategory] = useState('Hardware Lab Consumables');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseBillDate, setExpenseBillDate] = useState(new Date().toISOString().split('T')[0]);
  const [expenseDesc, setExpenseDesc] = useState('');

  // New Loan form state
  const [loanEmpId, setLoanEmpId] = useState(defaultSelectableEmpId);
  const [loanType, setLoanType] = useState('Emergency Medical Advance');
  const [loanTotal, setLoanTotal] = useState('');
  const [loanTenure, setLoanTenure] = useState('10');

  useEffect(() => {
    setExpenseEmpId(defaultSelectableEmpId);
    setLoanEmpId(defaultSelectableEmpId);
  }, [defaultSelectableEmpId]);

  const resolveEmployeeName = (empId?: string, fallbackName?: string) =>
    employees.find((e) => e.id === empId)?.fullName || fallbackName || empId || 'Unknown';

  const resolveRecordBranch = (empId?: string, recordBranchId?: string, recordBranchName?: string) => {
    const emp = employees.find((e) => e.id === empId);
    const bId = recordBranchId || emp?.branchId || emp?.branch;
    return {
      branchId: bId,
      branchName: getBranchNameById(bId, recordBranchName || emp?.branchName),
    };
  };

  const handleCreateExpense = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate) return;
    const parsedAmount = parseFloat(expenseAmount);
    if (!parsedAmount || parsedAmount <= 0) {
      showToast('error', 'Please enter a valid expense amount.', 'Validation Error');
      return;
    }

    const matchedEmp = employees.find((x) => x.id === expenseEmpId) || employees[0];
    const newExpense = addEmployeeExpense({
      employeeId: matchedEmp?.id || expenseEmpId,
      emp: matchedEmp?.fullName || expenseEmpId,
      branchId: matchedEmp?.branch,
      branchName: getBranchNameById(matchedEmp?.branch, matchedEmp?.branchName),
      category: expenseCategory,
      amount: parsedAmount,
      billDate: expenseBillDate,
      desc: expenseDesc || 'Official out-of-pocket project reimbursement claim.',
      status: 'Pending HOD',
    });

    emitHrmsNotification({
      dedupeKey: `expense-submitted:${newExpense.id}`,
      category: 'Approval',
      title: 'Finance Approval Required',
      message: `${newExpense.emp} filed expense claim #${newExpense.id} for ₹${parsedAmount.toLocaleString('en-IN')}.`,
      recipientRoles: ['finance_manager', 'super_admin'],
      requiredModule: 'expenses_loans',
      requiredAction: 'approve',
      subjectEmployeeId: newExpense.employeeId,
      targetModule: 'expenses_loans',
      severity: 'warning',
    });
    showToast('success', `Expense claim #${newExpense.id} for ₹${parsedAmount.toLocaleString('en-IN')} submitted.`, 'Claim Submitted');
    setExpenseAmount('');
    setExpenseDesc('');
    setIsNewExpenseModalOpen(false);
  };

  const handleCreateLoan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate) return;
    const parsedAmount = parseFloat(loanTotal);
    const months = parseInt(loanTenure, 10);
    if (!parsedAmount || parsedAmount <= 0 || !months) {
      showToast('error', 'Please specify a valid loan amount and repayment tenure.', 'Validation Error');
      return;
    }

    const calculatedEmi = Math.round(parsedAmount / months);
    const matchedEmp = employees.find((x) => x.id === loanEmpId) || employees[0];

    addEmployeeLoan({
      employeeId: matchedEmp?.id || loanEmpId,
      emp: matchedEmp?.fullName || loanEmpId,
      branchId: matchedEmp?.branch,
      branchName: getBranchNameById(matchedEmp?.branch, matchedEmp?.branchName),
      type: loanType,
      totalAmount: parsedAmount,
      monthlyEmi: calculatedEmi,
      remaining: parsedAmount,
      emiMonths: months,
      status: canApprove ? 'Active' : 'Pending',
      approvedBy: canApprove ? actorLabel : undefined,
      approvalDate: canApprove ? new Date().toISOString().split('T')[0] : undefined,
    });

    showToast(
      'success',
      `Advance of ₹${parsedAmount.toLocaleString('en-IN')} scheduled with ₹${calculatedEmi}/mo EMI (${canApprove ? 'Active for Payroll' : 'Pending Approval'}).`,
      canApprove ? 'Advance Sanctioned' : 'Advance Requested'
    );
    setLoanTotal('');
    setIsNewLoanModalOpen(false);
  };

  const handleApproveExpense = (id: string) => {
    if (!canApprove) return;
    const target = expenses.find((e) => e.id === id);
    updateEmployeeExpenseStatus(id, 'Approved');
    emitHrmsNotification({
      dedupeKey: `expense-approved:${id}`,
      category: 'Payroll',
      title: 'Expense Claim Approved',
      message: `Expense claim #${id}${target ? ` (₹${target.amount.toLocaleString('en-IN')})` : ''} approved for disbursement.`,
      recipientRoles: ['finance_manager'],
      requiredModule: 'expenses_loans',
      targetModule: 'expenses_loans',
      severity: 'success',
    });
    showToast('success', `Expense #${id} approved for payroll disbursement.`, 'Claim Approved');
  };

  const handleRejectExpense = (id: string) => {
    if (!canApprove) return;
    const target = expenses.find((e) => e.id === id);
    updateEmployeeExpenseStatus(id, 'Rejected');
    emitHrmsNotification({
      dedupeKey: `expense-rejected:${id}`,
      category: 'Approval',
      title: 'Expense Claim Rejected',
      message: `Expense claim #${id}${target ? ` (₹${target.amount.toLocaleString('en-IN')})` : ''} was declined by Finance.`,
      recipientRoles: ['finance_manager'],
      requiredModule: 'expenses_loans',
      targetModule: 'expenses_loans',
      severity: 'warning',
    });
    showToast('warning', `Expense #${id} marked as rejected.`, 'Claim Rejected');
  };

  if (!canView) {
    return (
      <AccessDeniedView
        attemptedPath="/expenses-loans"
        userRoleLabel={effectiveRole}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  const visibleExpenses = expenses.filter((e) => {
    if (!isEmployeeInScope(e.employeeId, resolveEmployeeName(e.employeeId, e.emp))) return false;
    const { branchId } = resolveRecordBranch(e.employeeId, e.branchId, e.branchName);
    if (selectedBranch !== 'all' && branchId !== selectedBranch) return false;
    return true;
  });

  const visibleLoans = loans.filter((l) => {
    if (!isEmployeeInScope(l.employeeId, resolveEmployeeName(l.employeeId, l.emp))) return false;
    const { branchId } = resolveRecordBranch(l.employeeId, l.branchId, l.branchName);
    if (selectedBranch !== 'all' && branchId !== selectedBranch) return false;
    return true;
  });

  const selectableEmployees = (scopedEmployees.length > 0 ? scopedEmployees : employees).filter(
    (e) => selectedBranch === 'all' || (e.branchId || e.branch) === selectedBranch
  );

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-mono tracking-widest text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
              FINANCIAL CLAIMS & DISBURSEMENTS
            </span>
            <span className="text-xs text-slate-400">· Expense Audit & EMI Salary Recovery</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Receipt className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            Expenses & Staff Loan Advances
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Out-of-pocket reimbursements, medical advances, and automated monthly payroll EMI deductions
          </p>
        </div>

        {canCreate && (
          <div className="flex items-center gap-2 self-start md:self-auto">
            {activeTab === 'expenses' ? (
              <button
                onClick={() => setIsNewExpenseModalOpen(true)}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md transition-colors flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                File Expense Claim
              </button>
            ) : (
              <button
                onClick={() => setIsNewLoanModalOpen(true)}
                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md transition-colors flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Apply for Loan Advance
              </button>
            )}
          </div>
        )}
      </div>

      {/* Tabs & Branch Filter */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2 text-xs">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('expenses')}
            className={`px-4 py-2 rounded-lg font-bold transition-colors ${
              activeTab === 'expenses'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
            }`}
          >
            Expense Claims ({visibleExpenses.length})
          </button>
          <button
            onClick={() => setActiveTab('loans')}
            className={`px-4 py-2 rounded-lg font-bold transition-colors ${
              activeTab === 'loans'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
            }`}
          >
            Loan Advances & EMI Schedulers ({visibleLoans.length})
          </button>
        </div>

        <select
          value={selectedBranch}
          onChange={(e) => setSelectedBranch(e.target.value)}
          aria-label="Filter by branch"
          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-medium"
        >
          {scopedBranches.length > 1 && <option value="all">All Branches</option>}
          {scopedBranches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.code})
            </option>
          ))}
        </select>
      </div>

      {activeTab === 'expenses' ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 font-sans">
                  <th className="p-3 font-semibold">Claim ID</th>
                  <th className="p-3 font-semibold">Employee</th>
                  <th className="p-3 font-semibold">Branch</th>
                  <th className="p-3 font-semibold">Category</th>
                  <th className="p-3 font-semibold">Bill Date</th>
                  <th className="p-3 font-semibold">Amount (₹)</th>
                  <th className="p-3 font-semibold">Description</th>
                  <th className="p-3 font-semibold">Status</th>
                  <th className="p-3 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {visibleExpenses.map((e) => {
                  const { branchName } = resolveRecordBranch(e.employeeId, e.branchId, e.branchName);
                  return (
                    <tr key={e.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="p-3 font-bold text-emerald-600 dark:text-emerald-400">{e.id}</td>
                      <td className="p-3 font-sans font-bold text-slate-800 dark:text-slate-200">{resolveEmployeeName(e.employeeId, e.emp)}</td>
                      <td className="p-3 font-sans text-slate-600 dark:text-slate-300">{branchName}</td>
                      <td className="p-3 font-sans text-slate-600 dark:text-slate-400">{e.category}</td>
                      <td className="p-3 text-slate-500">{e.billDate}</td>
                      <td className="p-3 font-bold text-slate-900 dark:text-white">₹{e.amount.toLocaleString('en-IN')}</td>
                      <td className="p-3 font-sans text-slate-600 dark:text-slate-400">{e.desc}</td>
                      <td className="p-3 font-sans">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            e.status === 'Approved'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
                              : e.status === 'Rejected'
                              ? 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-400 border border-rose-200 dark:border-rose-800'
                              : 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-400 border border-amber-200 dark:border-amber-800'
                          }`}
                        >
                          {e.status}
                        </span>
                      </td>
                      <td className="p-3 font-sans">
                        {e.status === 'Pending HOD' ? (
                          canApprove ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => handleApproveExpense(e.id)}
                                className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px] transition-colors flex items-center gap-1"
                              >
                                <Check className="w-3 h-3" />
                                Approve
                              </button>
                              <button
                                onClick={() => handleRejectExpense(e.id)}
                                className="px-2.5 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-semibold text-[11px] transition-colors flex items-center gap-1"
                              >
                                <X className="w-3 h-3" />
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] text-amber-600 font-medium">Awaiting Approval</span>
                          )
                        ) : e.status === 'Rejected' ? (
                          <span className="text-[11px] text-rose-600 font-bold font-mono">Rejected</span>
                        ) : (
                          <span className="text-[11px] text-emerald-600 font-bold font-mono">Disbursed</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono">
            {visibleLoans.map((loan) => {
              const { branchName } = resolveRecordBranch(loan.employeeId, loan.branchId, loan.branchName);
              return (
              <div
                key={loan.id}
                className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-3"
              >
                <div className="flex items-start justify-between font-sans">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                        {loan.id}
                      </span>
                      <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                        {branchName}
                      </span>
                    </div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white mt-1">{resolveEmployeeName(loan.employeeId, loan.emp)}</h4>
                    <span className="text-xs text-slate-500">{loan.type}</span>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                    {loan.status}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
                  <div>
                    <span className="text-[10px] text-slate-400 font-sans block">Total Disbursed</span>
                    <strong className="text-slate-800 dark:text-slate-200">₹{loan.totalAmount.toLocaleString('en-IN')}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-sans block">Monthly Payroll EMI</span>
                    <strong className="text-emerald-600 dark:text-emerald-400">₹{loan.monthlyEmi.toLocaleString('en-IN')}</strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-sans block">Outstanding Dues</span>
                    <strong className="text-rose-600 dark:text-rose-400">₹{loan.remaining.toLocaleString('en-IN')}</strong>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 font-sans text-[11px]">
                  <span className="text-slate-500">
                    {loan.status === 'Active' || loan.status === 'Approved'
                      ? `Connected to Payroll EMI Deduction${
                          loan.appliedPayrollMonths && loan.appliedPayrollMonths.length > 0
                            ? ` · Applied: ${loan.appliedPayrollMonths.join(', ')}`
                            : ''
                        }`
                      : loan.status === 'Pending'
                      ? 'Pending Finance approval before payroll deduction'
                      : `Status: ${loan.status}`}
                  </span>
                  {canApprove && loan.status === 'Pending' && (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateEmployeeLoanStatus(loan.id, 'Active', actorLabel)}
                        className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px]"
                      >
                        Approve for Payroll
                      </button>
                      <button
                        type="button"
                        onClick={() => updateEmployeeLoanStatus(loan.id, 'Rejected', actorLabel)}
                        className="px-2.5 py-1 rounded border border-rose-200 text-rose-600 hover:bg-rose-50 font-semibold text-[11px]"
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </div>
              </div>
              );
            })}
          </div>
        </div>
      )}

      {/* File Expense Modal */}
      {isNewExpenseModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Receipt className="w-4 h-4 text-emerald-500" />
                Submit Employee Out-of-Pocket Expense Claim
              </h3>
              <button
                onClick={() => setIsNewExpenseModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateExpense} className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Claiming Employee
                  </label>
                  <select
                    value={expenseEmpId}
                    onChange={(e) => setExpenseEmpId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {selectableEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.fullName} ({emp.employeeCode})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Expense Category
                  </label>
                  <select
                    value={expenseCategory}
                    onChange={(e) => setExpenseCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Hardware Lab Consumables">Hardware Lab Consumables</option>
                    <option value="Client Site Boarding">Client Site Boarding & Food</option>
                    <option value="Calibration & Testing Fees">Calibration & Testing Fees</option>
                    <option value="Emergency Equipment Spares">Emergency Equipment Spares</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Bill / Invoice Amount (₹)
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="e.g. 5200"
                    value={expenseAmount}
                    onChange={(e) => setExpenseAmount(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Invoice / Receipt Date
                  </label>
                  <input
                    type="date"
                    required
                    value={expenseBillDate}
                    onChange={(e) => setExpenseBillDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Business Justification & Voucher Details
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="Detail the technical purchase reason, vendor GSTIN, and site location..."
                  value={expenseDesc}
                  onChange={(e) => setExpenseDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewExpenseModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Submit Claim
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Apply Loan Modal */}
      {isNewLoanModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Banknote className="w-4 h-4 text-emerald-500" />
                Sanction Staff Loan / Salary Advance
              </h3>
              <button
                onClick={() => setIsNewLoanModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateLoan} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Beneficiary Staff Member
                </label>
                <select
                  value={loanEmpId}
                  onChange={(e) => setLoanEmpId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {selectableEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.employeeCode}) — {emp.designation}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Advance Category
                  </label>
                  <select
                    value={loanType}
                    onChange={(e) => setLoanType(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Emergency Medical Advance">Emergency Medical Advance</option>
                    <option value="Salary Advance">Salary Advance (Festive)</option>
                    <option value="Certification & Education">Certification & Education Loan</option>
                    <option value="Relocation Advance">Metro Relocation Advance</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Total Advance Principal (₹)
                  </label>
                  <input
                    type="number"
                    required
                    min="1000"
                    placeholder="e.g. 40000"
                    value={loanTotal}
                    onChange={(e) => setLoanTotal(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Repayment Tenure (Payroll Months)
                </label>
                <select
                  value={loanTenure}
                  onChange={(e) => setLoanTenure(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                >
                  <option value="3">3 Months (Short Term)</option>
                  <option value="6">6 Months</option>
                  <option value="10">10 Months</option>
                  <option value="12">12 Months (1 Year)</option>
                  <option value="18">18 Months</option>
                </select>
                {loanTotal && (
                  <div className="mt-2 p-2 bg-emerald-50 dark:bg-emerald-950/40 rounded border border-emerald-200 dark:border-emerald-800 text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                    Estimated Monthly Payroll Deduction: ₹{Math.round(parseFloat(loanTotal || '0') / parseInt(loanTenure, 10)).toLocaleString('en-IN')} / mo
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewLoanModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 shadow-sm"
                >
                  <Check className="w-3.5 h-3.5" />
                  Sanction & Disburse
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
