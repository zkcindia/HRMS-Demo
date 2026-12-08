import React, { useState, useEffect } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { PlaneTakeoff, Plus, CheckCircle2, Clock, MapPin, X, Check, Building } from 'lucide-react';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';

interface TourItem {
  id: string;
  employeeId: string;
  emp: string;
  branchId?: string;
  branchName?: string;
  dest: string;
  startDate: string;
  endDate: string;
  mode: string;
  budget: number;
  actual: number;
  purpose: string;
  status: string;
}

const DEFAULT_TOURS: TourItem[] = [
  {
    id: 'TOUR-2026-08',
    employeeId: 'EMP-1001',
    emp: 'Rajesh Sharma',
    dest: 'ERDA High Voltage Lab, Vadodara, Gujarat',
    startDate: '2026-02-14',
    endDate: '2026-02-18',
    mode: 'Flight + Cab',
    budget: 35000,
    actual: 32450,
    purpose: 'Official witnessing of Type Test Certificate for High Voltage SF6 Breakers',
    status: 'Audited & Reimbursed',
  },
  {
    id: 'TOUR-2026-09',
    employeeId: 'EMP-1003',
    emp: 'Amitabh Sen',
    dest: 'Tata Power Ultra Mega Solar Plant, Mundra, Gujarat',
    startDate: '2026-03-24',
    endDate: '2026-03-27',
    mode: 'Train / 2AC + Vehicle',
    budget: 22000,
    actual: 19800,
    purpose: 'Inverter Transformer harmonic distortion verification and earthing audit',
    status: 'Pending HOD Approval',
  },
];

export const TourExpensesModule: React.FC = () => {
  const { employees, activeBranch, logPayrollAudit, showToast, setActiveModule } = useHRMS();
  const { can, currentEmployee, scopedEmployees, scopedBranches, isEmployeeInScope, effectiveRole } = useRbac();

  const canView = can('tour_expenses', 'view');
  const canCreate = can('tour_expenses', 'create');
  const canApprove = can('tour_expenses', 'approve');
  const [selectedBranch, setSelectedBranch] = useState<string>(activeBranch || 'all');

  useEffect(() => {
    setSelectedBranch(activeBranch || 'all');
  }, [activeBranch]);

  const [tours, setTours] = useState<TourItem[]>(() => {
    try {
      const saved = localStorage.getItem('zkc_hrms_tours_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return DEFAULT_TOURS;
  });

  useEffect(() => {
    try {
      localStorage.setItem('zkc_hrms_tours_v1', JSON.stringify(tours));
    } catch {
      // ignore
    }
  }, [tours]);

  const defaultSelectableEmpId =
    currentEmployee?.id || scopedEmployees[0]?.id || employees[0]?.id || 'EMP-1001';

  const [isNewTourModalOpen, setIsNewTourModalOpen] = useState(false);
  const [empId, setEmpId] = useState(defaultSelectableEmpId);
  const [dest, setDest] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(new Date(Date.now() + 86400000 * 3).toISOString().split('T')[0]);
  const [mode, setMode] = useState('Flight (Air India / Indigo)');
  const [budget, setBudget] = useState('25000');
  const [purpose, setPurpose] = useState('');

  useEffect(() => {
    setEmpId(defaultSelectableEmpId);
  }, [defaultSelectableEmpId]);

  const resolveEmployeeName = (id?: string, fallbackName?: string) =>
    employees.find((e) => e.id === id)?.fullName || fallbackName || id || 'Unknown';

  const handleCreateTour = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate) return;
    const budgetNum = parseFloat(budget);
    if (!dest.trim() || !purpose.trim()) {
      showToast('error', 'Please enter destination and tour purpose.', 'Validation Error');
      return;
    }
    if (!budgetNum || budgetNum <= 0) {
      showToast('error', 'Estimated budget must be a positive amount.', 'Validation Error');
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      showToast('error', 'Return date cannot be earlier than departure date.', 'Invalid Date Range');
      return;
    }

    const matchedEmp = employees.find((x) => x.id === empId) || employees[0];
    const newTour: TourItem = {
      id: `TOUR-2026-${String(tours.length + 10).padStart(2, '0')}`,
      employeeId: matchedEmp?.id || empId,
      emp: matchedEmp?.fullName || empId,
      branchId: matchedEmp?.branchId || matchedEmp?.branch,
      branchName: matchedEmp?.branchName,
      dest: dest.trim(),
      startDate,
      endDate,
      mode,
      budget: budgetNum,
      actual: budgetNum,
      purpose: purpose.trim(),
      status: 'Pending HOD Approval',
    };

    setTours((prev) => [newTour, ...prev]);
    showToast('success', `Outstation travel requisition #${newTour.id} submitted for approval.`, 'Tour Requisition Filed');
    setDest('');
    setPurpose('');
    setIsNewTourModalOpen(false);
  };

  const resolveTourBranchId = (t: TourItem) => {
    if (t.branchId) return t.branchId;
    const emp = employees.find((e) => e.id === t.employeeId);
    return emp?.branchId || emp?.branch || '';
  };

  const handleApproveTour = (id: string) => {
    if (!canApprove) return;
    const target = tours.find((t) => t.id === id);
    setTours((prev) =>
      prev.map((t) => (t.id === id ? { ...t, status: 'Audited & Reimbursed' } : t))
    );
    if (target) {
      logPayrollAudit({
        action: 'Travel Approved',
        actor: currentEmployee?.fullName || effectiveRole,
        monthYear: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        employeeId: target.employeeId,
        employeeName: resolveEmployeeName(target.employeeId, target.emp),
        branchName: target.branchName,
        previousStatus: target.status,
        newStatus: 'Audited & Reimbursed',
        remarks: `Tour claim ${id} (${target.dest}, ₹${target.actual.toLocaleString('en-IN')}) approved.`,
      });
    }
    showToast('success', `Tour claim #${id} approved and audited for finance settlement.`, 'Travel Claim Approved');
  };

  const handleRejectTour = (id: string) => {
    if (!canApprove) return;
    const target = tours.find((t) => t.id === id);
    setTours((prev) =>
      prev.map((t) => (t.id === id ? { ...t, status: 'Rejected' } : t))
    );
    if (target) {
      logPayrollAudit({
        action: 'Travel Rejected',
        actor: currentEmployee?.fullName || effectiveRole,
        monthYear: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        employeeId: target.employeeId,
        employeeName: resolveEmployeeName(target.employeeId, target.emp),
        branchName: target.branchName,
        previousStatus: target.status,
        newStatus: 'Rejected',
        remarks: `Tour claim ${id} (${target.dest}) rejected.`,
      });
    }
    showToast('warning', `Tour claim #${id} rejected.`, 'Travel Claim Rejected');
  };

  if (!canView) {
    return (
      <AccessDeniedView
        attemptedPath="/tour-expenses"
        userRoleLabel={effectiveRole}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  const visibleTours = tours.filter((t) => {
    const inScope = isEmployeeInScope(t.employeeId, resolveEmployeeName(t.employeeId, t.emp));
    if (!inScope) return false;
    if (selectedBranch === 'all') return true;
    return resolveTourBranchId(t) === selectedBranch;
  });
  const selectableEmployees = scopedEmployees.length > 0 ? scopedEmployees : employees;

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-mono tracking-widest text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
              OUTSTATION TRAVEL & TOUR AUDIT
            </span>
            <span className="text-xs text-slate-400">· Multi-stage Boarding, Transit & Lab Visits</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <PlaneTakeoff className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            Tour & Travel Expense Claims
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Pre-approved travel budgets, actual boarding bills audit, and corporate reimbursement approval
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <select
            value={selectedBranch}
            onChange={(e) => setSelectedBranch(e.target.value)}
            aria-label="Filter tour claims by branch"
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200"
          >
            {scopedBranches.length > 1 && <option value="all">All Branches</option>}
            {scopedBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>

          {canCreate && (
            <button
              onClick={() => setIsNewTourModalOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md transition-colors flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              File Tour Requisition
            </button>
          )}
        </div>
      </div>

      <div className="space-y-4">
        {visibleTours.map((t) => (
          <div
            key={t.id}
            className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-3 text-xs"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                    {t.id}
                  </span>
                  <span className="text-slate-400 font-mono text-[11px]">{t.mode}</span>
                </div>
                <h4 className="text-base font-bold text-slate-900 dark:text-white mt-1.5 flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-emerald-500 shrink-0" />
                  {t.dest}
                </h4>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase ${
                    t.status === 'Audited & Reimbursed'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
                      : t.status === 'Rejected'
                      ? 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-400 border border-rose-200 dark:border-rose-800'
                      : 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-400 border border-amber-200 dark:border-amber-800'
                  }`}
                >
                  {t.status}
                </span>
                {t.status === 'Pending HOD Approval' && canApprove && (
                  <>
                    <button
                      onClick={() => handleApproveTour(t.id)}
                      className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] transition-colors flex items-center gap-1"
                    >
                      <Check className="w-3 h-3" />
                      Approve
                    </button>
                    <button
                      onClick={() => handleRejectTour(t.id)}
                      className="px-3 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 border border-rose-200 dark:border-rose-800 font-bold text-[11px] transition-colors flex items-center gap-1"
                    >
                      <X className="w-3 h-3" />
                      Reject
                    </button>
                  </>
                )}
              </div>
            </div>

            <p className="text-slate-600 dark:text-slate-400 leading-relaxed bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-200 dark:border-slate-700/60">
              {t.purpose}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px] bg-slate-50/50 dark:bg-slate-800/20 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
              <div>
                <span className="text-slate-400 font-sans block text-[10px]">Deputized Engineer</span>
                <strong className="text-slate-800 dark:text-slate-200">{resolveEmployeeName(t.employeeId, t.emp)}</strong>
              </div>
              <div>
                <span className="text-slate-400 font-sans block text-[10px]">Tour Duration</span>
                <strong className="text-slate-800 dark:text-slate-200">{t.startDate} → {t.endDate}</strong>
              </div>
              <div>
                <span className="text-slate-400 font-sans block text-[10px]">Sanctioned Budget</span>
                <strong className="text-blue-600 dark:text-blue-400">₹{t.budget.toLocaleString('en-IN')}</strong>
              </div>
              <div>
                <span className="text-slate-400 font-sans block text-[10px]">Final Settlement</span>
                <strong className="text-emerald-600 dark:text-emerald-400">₹{t.actual.toLocaleString('en-IN')}</strong>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Tour Requisition Modal */}
      {isNewTourModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <PlaneTakeoff className="w-4 h-4 text-emerald-500" />
                Submit Outstation Tour Requisition
              </h3>
              <button
                onClick={() => setIsNewTourModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateTour} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Deputized Engineer / Staff
                </label>
                <select
                  value={empId}
                  onChange={(e) => setEmpId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {selectableEmployees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName} ({e.employeeCode}) — {e.designation}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Destination & Client Facility / Testing Lab
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. CPRI High Voltage Testing Facility, Bhopal, MP"
                  value={dest}
                  onChange={(e) => setDest(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Departure Date
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Return Date
                  </label>
                  <input
                    type="date"
                    required
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Travel Mode
                  </label>
                  <select
                    value={mode}
                    onChange={(e) => setMode(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Flight (Air India / Indigo)">Flight (Economy Direct)</option>
                    <option value="Train (1AC / 2AC Rajdhani)">Train (1AC / 2AC)</option>
                    <option value="Corporate Fleet Cab">Corporate Fleet Cab</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Estimated Budget (₹)
                  </label>
                  <input
                    type="number"
                    required
                    min="1000"
                    placeholder="e.g. 25000"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Technical Scope & Tour Justification
                </label>
                <textarea
                  required
                  rows={3}
                  placeholder="Describe the plant inspection, customer meeting, or factory witness test objectives..."
                  value={purpose}
                  onChange={(e) => setPurpose(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewTourModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 shadow-sm"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Submit Tour Requisition
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
