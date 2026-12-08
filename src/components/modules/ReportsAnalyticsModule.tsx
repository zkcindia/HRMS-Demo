import React, { useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import { ExportManagerModal } from '../common/ExportManagerModal';
import {
  BarChart3,
  Download,
  Printer,
} from 'lucide-react';

export const ReportsAnalyticsModule: React.FC = () => {
  const {
    employees,
    attendance,
    payroll,
    salaryPayments,
    allowanceRules,
    employeeExpenses,
    employeeLoans,
    electricalTools,
    siteVisits,
    activeBranch,
    setIsExportManagerOpen,
    setActiveModule,
  } = useHRMS();
  const { can, effectiveRole, scopedEmployees, isEmployeeInScope } = useRbac();
  const canViewReports = can('reports', 'view');
  const canExportReports = can('reports', 'export');
  const [selectedExportDomain, setSelectedExportDomain] = useState<string | null>(null);

  const empBranchMap = useMemo(
    () => new Map(employees.map((e) => [e.id, e.branchId || e.branch])),
    [employees]
  );

  const scopedAttendanceCount = attendance.filter((a) =>
    isEmployeeInScope(a.employeeId, a.employeeName)
  ).length;

  const scopedPayrollCount = payroll.filter((p) => {
    if (!isEmployeeInScope(p.employeeId, p.employeeName)) return false;
    const br = p.branchId || p.branch;
    return activeBranch === 'all' || br === activeBranch;
  }).length;

  const scopedPaymentsCount = salaryPayments.filter((sp) => {
    if (!isEmployeeInScope(sp.employeeId, sp.employeeName)) return false;
    const br = sp.branchId || sp.branch;
    return activeBranch === 'all' || br === activeBranch;
  }).length;

  const scopedAllowancesCount = allowanceRules.filter((a) => {
    if (a.scope === 'employee') {
      if (!isEmployeeInScope(a.employeeId || '', a.employeeName || '')) return false;
      if (activeBranch !== 'all' && a.branchId && a.branchId !== activeBranch) return false;
    }
    return true;
  }).length;

  const scopedExpensesCount = employeeExpenses.filter((e) => {
    if (!isEmployeeInScope(e.employeeId, e.emp)) return false;
    const br = e.branchId || empBranchMap.get(e.employeeId);
    return activeBranch === 'all' || !br || br === activeBranch;
  }).length;

  const scopedLoansCount = employeeLoans.filter((l) => {
    if (!isEmployeeInScope(l.employeeId, l.emp)) return false;
    const br = l.branchId || empBranchMap.get(l.employeeId);
    return activeBranch === 'all' || !br || br === activeBranch;
  }).length;

  const scopedToursCount = useMemo(() => {
    try {
      const stored = localStorage.getItem('zkc_hrms_tours_v1');
      if (!stored) return 0;
      const items = JSON.parse(stored) as Array<{ empId?: string; empName?: string; branchId?: string }>;
      return items.filter((t) => {
        if (!isEmployeeInScope(t.empId || '', t.empName || '')) return false;
        const br = t.branchId || (t.empId ? empBranchMap.get(t.empId) : undefined);
        return activeBranch === 'all' || !br || br === activeBranch;
      }).length;
    } catch {
      return 0;
    }
  }, [isEmployeeInScope, activeBranch, empBranchMap]);

  const scopedFfCount = useMemo(() => {
    try {
      const stored = localStorage.getItem('zkc_hrms_ff_settlements_v1');
      if (!stored) return 0;
      const items = JSON.parse(stored) as Array<{ empId?: string; empName?: string }>;
      return items.filter((f) => {
        if (!isEmployeeInScope(f.empId || '', f.empName || '')) return false;
        const br = f.empId ? empBranchMap.get(f.empId) : undefined;
        return activeBranch === 'all' || !br || br === activeBranch;
      }).length;
    } catch {
      return 0;
    }
  }, [isEmployeeInScope, activeBranch, empBranchMap]);

  const scopedToolsCount = electricalTools.filter(
    (t) => !t.assignedTo || isEmployeeInScope(t.assignedEmployeeId, t.assignedTo)
  ).length;

  const scopedSiteVisitsCount = siteVisits.filter((v) =>
    isEmployeeInScope(v.employeeId, v.employeeName)
  ).length;

  const reportCategories = [
    {
      id: 'headcount',
      title: 'Headcount & Demographic Census',
      domain: 'employees',
      exportDomain: 'employees',
      desc: 'Complete employee roster across all branches with CTC, blood group, PF and UAN identifiers.',
      count: `${scopedEmployees.length} Records`,
    },
    {
      id: 'attendance',
      title: 'Biometric Attendance & Punctuality Audit',
      domain: 'attendance',
      exportDomain: 'attendance',
      desc: 'Daily punch in/out timestamps, kiosk facial match percentages, late regularization logs, and shift compliance.',
      count: `${scopedAttendanceCount} Logs`,
    },
    {
      id: 'payroll',
      title: 'Statutory Payroll & Tax Registers',
      domain: 'payroll',
      exportDomain: 'payroll',
      desc: 'Monthly salary register with Gross, PF, ESI, Professional Tax (PT), TDS, and Net Salary summaries.',
      count: `${scopedPayrollCount} Salary Rows`,
    },
    {
      id: 'salary_payments',
      title: 'Salary Payment & Bank Transfer Ledger',
      domain: 'payroll',
      exportDomain: 'salary_payments',
      desc: 'Payment batches, masked bank destinations, Cash receipts, Cheque numbers, UTR references, and reconciliation status.',
      count: `${scopedPaymentsCount} Payments`,
    },
    {
      id: 'allowances',
      title: 'Staff Allowances & CTC Rules Register',
      domain: 'allowances',
      exportDomain: 'allowances',
      desc: 'Recurring and one-time employee allowance assignments (Conveyance, Telephone, Food, Travel) and CTC rules.',
      count: `${scopedAllowancesCount} Rules`,
    },
    {
      id: 'expenses',
      title: 'Employee Expenses & Reimbursements',
      domain: 'expenses',
      exportDomain: 'expenses',
      desc: 'Branch-wise expense claims, category breakdown, bill dates, approval workflow, and reimbursement totals.',
      count: `${scopedExpensesCount} Claims`,
    },
    {
      id: 'loans',
      title: 'Employee Loans & EMI Recovery Ledger',
      domain: 'expenses',
      exportDomain: 'loans',
      desc: 'Active staff loans, monthly EMI recovery schedules synced with Payroll, and outstanding balances.',
      count: `${scopedLoansCount} Loans`,
    },
    {
      id: 'tour_expenses',
      title: 'Tour & Travel Expense Claims',
      domain: 'tour_expenses',
      exportDomain: 'tour_expenses',
      desc: 'Official travel claims, flight/rail/cab itineraries, per-diem settlements, and approval status.',
      count: `${scopedToursCount} Tour Claims`,
    },
    {
      id: 'full_and_final',
      title: 'Full & Final (F&F) Settlement Register',
      domain: 'full_and_final',
      exportDomain: 'full_and_final',
      desc: 'Exit settlement calculations including unpaid salary, leave encashment, gratuity, notice recovery, and loan offsets.',
      count: `${scopedFfCount} Settlements`,
    },
    {
      id: 'electrical_tools',
      title: '⚡ Electrical Tools Lab Valuation & Calibration',
      domain: 'electrical_tools',
      exportDomain: 'electrical_tools',
      desc: 'NABL ISO 17025 metrology certificate expiry radar, Fluke multimeters, Megger testers, and tool transit logs.',
      count: `${scopedToolsCount} Tools Logged`,
    },
    {
      id: 'site_visits',
      title: 'Client Site Visits & Mileage Reimbursement',
      domain: 'site_visits',
      exportDomain: 'site_visits',
      desc: 'Odometer start/end logs, ₹12/KM calculated claims, client contact OCR cards, and GPS check-in coords.',
      count: `${scopedSiteVisitsCount} Site Audits`,
    },
  ].filter((item) => can(item.domain, 'view'));

  if (!canViewReports) {
    return (
      <AccessDeniedView
        attemptedPath="/reports"
        userRoleLabel={effectiveRole.replace(/_/g, ' ')}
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
              UNIFIED CORPORATE DATA EXPORT MANAGER
            </span>
            <span className="text-xs text-slate-400">· {reportCategories.length} Authorized Domains · RFC-4180 CSV / Excel XML / PDF</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            Executive Reports &amp; Analytics Hub
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Export comprehensive payroll &amp; finance registers, regulatory filings, headcount census, lab metrology, and attendance audits
          </p>
        </div>

        {canExportReports && (
          <button
            onClick={() => setIsExportManagerOpen(true)}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs transition-colors self-start sm:self-auto"
          >
            <Download className="w-4 h-4" />
            Launch Full Export Manager
          </button>
        )}
      </div>

      {/* Standard Audit Report Catalog */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {reportCategories.map((item) => (
          <div
            key={item.id}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between"
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                  {item.count}
                </span>
                <span className="text-slate-400 font-mono text-[10px]">A4 / RFC-4180</span>
              </div>

              <h4 className="font-bold text-sm text-slate-900 dark:text-white">{item.title}</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                {item.desc}
              </p>
            </div>

            {canExportReports && (
              <div className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <button
                  onClick={() => setSelectedExportDomain(item.exportDomain)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-slate-700 dark:text-slate-300 hover:text-emerald-600 font-semibold transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Configure &amp; Export
                </button>

                <button
                  onClick={() => window.print()}
                  className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  title="Print Corporate Report"
                >
                  <Printer className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Domain-Specific Quick Export Modal */}
      <ExportManagerModal
        isOpen={Boolean(selectedExportDomain)}
        onClose={() => setSelectedExportDomain(null)}
        initialDomain={selectedExportDomain || 'employees'}
      />
    </div>
  );
};
