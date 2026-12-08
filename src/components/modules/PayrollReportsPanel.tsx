import React, { useMemo, useState } from 'react';
import {
  FileSpreadsheet,
  Building2,
  Landmark,
  ShieldCheck,
  History,
  Download,
  Search,
} from 'lucide-react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { PayrollRecord, SalaryPaymentMethod, SalaryPaymentRecord } from '../../types/hrms';
import { getBranchNameById } from '../../utils/branchMaster';
import { resolveSalaryPaymentMethod } from '../../utils/payrollEngine';
import { exportPayrollReportToExcel } from '../../utils/salaryExportExcel';

interface PayrollReportsPanelProps {
  selectedMonth: string;
  filteredPayroll: PayrollRecord[];
  branchFilter: string;
}

export const PayrollReportsPanel: React.FC<PayrollReportsPanelProps> = ({
  selectedMonth,
  filteredPayroll,
  branchFilter,
}) => {
  const { employees, salaryPayments, payrollAuditLogs, showToast } = useHRMS();
  const { can, isEmployeeInScope } = useRbac();
  const canExport = can('payroll', 'export');

  const [auditSearch, setAuditSearch] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('all');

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

  // 1. Branch-wise Payroll Report
  const branchReport = useMemo(() => {
    const map = new Map<
      string,
      {
        branchId: string;
        branchName: string;
        employees: number;
        gross: number;
        deductions: number;
        net: number;
        bank: number;
        cash: number;
        cheque: number;
        paid: number;
        pending: number;
      }
    >();

    filteredPayroll.forEach((rec) => {
      const bId = rec.branchId || rec.branch;
      const bName = rec.branchName || getBranchNameById(bId);
      const sp = paymentByPayrollId.get(rec.id);
      const emp = employeeById.get(rec.employeeId);
      const method: SalaryPaymentMethod =
        sp?.paymentMethod ||
        rec.salaryPaymentMethod ||
        (emp ? resolveSalaryPaymentMethod(emp) : 'Bank Transfer');

      let row = map.get(bId);
      if (!row) {
        row = {
          branchId: bId,
          branchName: bName,
          employees: 0,
          gross: 0,
          deductions: 0,
          net: 0,
          bank: 0,
          cash: 0,
          cheque: 0,
          paid: 0,
          pending: 0,
        };
        map.set(bId, row);
      }

      row.employees += 1;
      row.gross += rec.grossEarnings;
      row.deductions += rec.totalDeductions;
      row.net += rec.netSalary;
      if (method === 'Cash') row.cash += rec.netSalary;
      else if (method === 'Cheque') row.cheque += rec.netSalary;
      else row.bank += rec.netSalary;

      if (sp?.paymentStatus === 'Paid' || rec.status === 'Paid' || rec.status === 'Disbursed') {
        row.paid += rec.netSalary;
      } else {
        row.pending += rec.netSalary;
      }
    });

    return Array.from(map.values()).sort((a, b) => b.net - a.net);
  }, [filteredPayroll, paymentByPayrollId, employeeById]);

  // 2. Bank-wise & Method-wise Breakdown (HDFC, ICICI, SBI, Cash, Cheque, etc.)
  const bankWiseReport = useMemo(() => {
    const map = new Map<
      string,
      { label: string; method: SalaryPaymentMethod; count: number; totalNet: number; paidNet: number; pendingNet: number }
    >();

    filteredPayroll.forEach((rec) => {
      const sp = paymentByPayrollId.get(rec.id);
      const emp = employeeById.get(rec.employeeId);
      const method: SalaryPaymentMethod =
        sp?.paymentMethod ||
        rec.salaryPaymentMethod ||
        (emp ? resolveSalaryPaymentMethod(emp) : 'Bank Transfer');

      const label =
        method === 'Cash'
          ? 'Cash Disbursement'
          : method === 'Cheque'
          ? 'Cheque Issuance'
          : (sp?.bankName && sp.bankName !== 'N/A'
              ? sp.bankName
              : emp?.bankName && emp.bankName !== 'N/A'
              ? emp.bankName
              : rec.bankName && rec.bankName !== 'N/A'
              ? rec.bankName
              : 'Other / Pending Bank');

      const key = `${method}::${label}`;
      let entry = map.get(key);
      if (!entry) {
        entry = { label, method, count: 0, totalNet: 0, paidNet: 0, pendingNet: 0 };
        map.set(key, entry);
      }
      entry.count += 1;
      entry.totalNet += rec.netSalary;
      if (sp?.paymentStatus === 'Paid' || rec.status === 'Paid' || rec.status === 'Disbursed') {
        entry.paidNet += rec.netSalary;
      } else {
        entry.pendingNet += rec.netSalary;
      }
    });

    return Array.from(map.values()).sort((a, b) => b.totalNet - a.totalNet);
  }, [filteredPayroll, paymentByPayrollId, employeeById]);

  // 3. Statutory Summary (PF, ESI, PT, TDS)
  const statutorySummary = useMemo(() => {
    return filteredPayroll.reduce(
      (acc, r) => ({
        pfEmployee: acc.pfEmployee + r.pfEmployee,
        pfEmployer: acc.pfEmployer + (r.pfEmployer || 0),
        epsEmployer: acc.epsEmployer + (r.epsEmployer || 0),
        esiEmployee: acc.esiEmployee + r.esiEmployee,
        esiEmployer: acc.esiEmployer + (r.esiEmployer || 0),
        profTax: acc.profTax + r.profTax,
        tds: acc.tds + r.tds,
        pfCovered: acc.pfCovered + (Boolean(r.pfApplicable) && r.pfEmployee > 0 ? 1 : 0),
        esiCovered: acc.esiCovered + (r.esiApplicable && r.esiEmployee > 0 ? 1 : 0),
      }),
      {
        pfEmployee: 0,
        pfEmployer: 0,
        epsEmployer: 0,
        esiEmployee: 0,
        esiEmployer: 0,
        profTax: 0,
        tds: 0,
        pfCovered: 0,
        esiCovered: 0,
      }
    );
  }, [filteredPayroll]);

  // 4. Scoped Payroll Audit Logs
  const filteredAuditLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return payrollAuditLogs.filter((log) => {
      if (log.employeeId && !isEmployeeInScope(log.employeeId, log.employeeName || '')) return false;
      if (auditActionFilter !== 'all' && log.action !== auditActionFilter) return false;
      if (q) {
        const hay = `${log.action} ${log.actor} ${log.monthYear} ${log.branchName || ''} ${log.employeeName || ''} ${log.remarks || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [payrollAuditLogs, auditSearch, auditActionFilter, isEmployeeInScope]);

  const handleExportExcel = () => {
    if (!canExport) {
      showToast('error', 'You do not have export permission for payroll reports.', 'Permission Denied');
      return;
    }
    if (filteredPayroll.length === 0) {
      showToast('info', `No payroll records available for ${selectedMonth} to export.`, 'Nothing to Export');
      return;
    }
    const branchLabel = branchFilter === 'all' ? 'All Branches' : getBranchNameById(branchFilter);
    const { filename, rowCount } = exportPayrollReportToExcel({
      records: filteredPayroll,
      payments: salaryPayments,
      monthLabel: selectedMonth,
      branchLabel,
    });
    showToast('success', `Exported ${rowCount} payroll record(s) to ${filename}.`, 'Excel Report Downloaded');
  };

  const handleExportStatutoryCsv = () => {
    if (!canExport || filteredPayroll.length === 0) return;
    const headers = [
      'Employee ID',
      'Employee Name',
      'Branch',
      'Payroll Month',
      'Gross Salary',
      'PF Applicable',
      'UAN',
      'PF Employee',
      'PF Employer',
      'EPS Employer',
      'ESI Applicable',
      'ESI Number',
      'ESI Employee',
      'ESI Employer',
      'Professional Tax',
      'TDS',
    ];
    const rows = filteredPayroll.map((r) => [
      r.employeeId,
      `"${r.employeeName}"`,
      `"${r.branchName || getBranchNameById(r.branchId || r.branch)}"`,
      `"${r.monthYear}"`,
      r.grossEarnings,
      r.pfApplicable === true || (r.pfApplicable === undefined && r.pfEmployee > 0) ? 'Yes' : 'No',
      `"${r.pfApplicable === true || (r.pfApplicable === undefined && r.pfEmployee > 0) ? r.pfUanMasked : 'N/A'}"`,
      r.pfEmployee,
      r.pfEmployer || 0,
      r.epsEmployer || 0,
      r.esiApplicable ? 'Yes' : 'No',
      `"${r.esiApplicable ? r.esiNumber || '—' : 'N/A'}"`,
      r.esiEmployee,
      r.esiEmployer || 0,
      r.profTax,
      r.tds,
    ].join(','));
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Statutory_PF_ESI_PT_TDS_${selectedMonth.replace(/\s+/g, '_')}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('success', `Statutory compliance CSV exported for ${selectedMonth}.`, 'CSV Exported');
  };

  return (
    <div className="space-y-4">
      {/* Header Action Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Payroll Analysis &amp; Statutory Reports ({selectedMonth})
          </h3>
          <p className="text-xs text-slate-500">
            Branch-wise totals, bank-wise disbursement breakdown, PF/ESI/PT/TDS compliance &amp; audit trail
          </p>
        </div>
        {canExport && (
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-xs transition-colors"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Export Payroll Report (.xlsx)
            </button>
            <button
              type="button"
              onClick={handleExportStatutoryCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Statutory CSV
            </button>
          </div>
        )}
      </div>

      {/* Statutory Compliance Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-blue-600" /> Provident Fund (PF)
          </div>
          <div className="text-lg font-bold font-mono text-slate-900 dark:text-white mt-1">
            ₹{(statutorySummary.pfEmployee + statutorySummary.pfEmployer).toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Emp: ₹{statutorySummary.pfEmployee.toLocaleString('en-IN')} · Er: ₹{statutorySummary.pfEmployer.toLocaleString('en-IN')} ({statutorySummary.pfCovered} emp)
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" /> ESI Contributions
          </div>
          <div className="text-lg font-bold font-mono text-slate-900 dark:text-white mt-1">
            ₹{(statutorySummary.esiEmployee + statutorySummary.esiEmployer).toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Emp: ₹{statutorySummary.esiEmployee.toLocaleString('en-IN')} · Er: ₹{statutorySummary.esiEmployer.toLocaleString('en-IN')} ({statutorySummary.esiCovered} emp)
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Professional Tax (PT)
          </div>
          <div className="text-lg font-bold font-mono text-slate-900 dark:text-white mt-1">
            ₹{statutorySummary.profTax.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            State statutory slab deductions
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Income Tax (TDS)
          </div>
          <div className="text-lg font-bold font-mono text-slate-900 dark:text-white mt-1">
            ₹{statutorySummary.tds.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Monthly TDS withheld for {selectedMonth}
          </div>
        </div>
      </div>

      {/* Bank-wise Payroll Breakdown */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Landmark className="w-4 h-4 text-emerald-600" />
            <h4 className="text-xs font-bold text-slate-900 dark:text-white">
              Bank-wise &amp; Payment Method Payroll Summary
            </h4>
          </div>
          <span className="text-[11px] font-mono text-slate-500">
            {bankWiseReport.length} channel{bankWiseReport.length === 1 ? '' : 's'}
          </span>
        </div>
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {bankWiseReport.length === 0 ? (
            <div className="col-span-full text-center text-xs text-slate-400 py-4">
              No payroll records for {selectedMonth}.
            </div>
          ) : (
            bankWiseReport.map((b) => (
              <div
                key={`${b.method}-${b.label}`}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {b.label}
                  </span>
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                    {b.count} emp
                  </span>
                </div>
                <div className="text-base font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1.5">
                  ₹{b.totalNet.toLocaleString('en-IN')}
                </div>
                <div className="text-[10px] text-slate-500 mt-1 flex justify-between font-mono">
                  <span>Paid: ₹{b.paidNet.toLocaleString('en-IN')}</span>
                  <span>Pending: ₹{b.pendingNet.toLocaleString('en-IN')}</span>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Branch-wise Payroll Report Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-600" />
            <h4 className="text-xs font-bold text-slate-900 dark:text-white">
              Branch-wise Payroll Report ({selectedMonth})
            </h4>
          </div>
          <span className="text-[11px] font-mono text-slate-500">{branchReport.length} branches</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400">
                <th className="p-3 font-semibold">Branch</th>
                <th className="p-3 font-semibold text-right">Employees</th>
                <th className="p-3 font-semibold text-right">Gross (₹)</th>
                <th className="p-3 font-semibold text-right">Deductions (₹)</th>
                <th className="p-3 font-semibold text-right">Net Payable (₹)</th>
                <th className="p-3 font-semibold text-right">Bank (₹)</th>
                <th className="p-3 font-semibold text-right">Cash (₹)</th>
                <th className="p-3 font-semibold text-right">Paid (₹)</th>
                <th className="p-3 font-semibold text-right">Pending (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
              {branchReport.length === 0 ? (
                <tr>
                  <td colSpan={9} className="p-6 text-center font-sans text-slate-400">
                    No branch payroll data for {selectedMonth}.
                  </td>
                </tr>
              ) : (
                branchReport.map((b) => (
                  <tr key={b.branchId} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="p-3 font-sans font-bold text-slate-900 dark:text-white">{b.branchName}</td>
                    <td className="p-3 text-right">{b.employees}</td>
                    <td className="p-3 text-right">₹{b.gross.toLocaleString('en-IN')}</td>
                    <td className="p-3 text-right text-rose-600 dark:text-rose-400">₹{b.deductions.toLocaleString('en-IN')}</td>
                    <td className="p-3 text-right font-bold text-emerald-600 dark:text-emerald-400">₹{b.net.toLocaleString('en-IN')}</td>
                    <td className="p-3 text-right">₹{b.bank.toLocaleString('en-IN')}</td>
                    <td className="p-3 text-right">₹{b.cash.toLocaleString('en-IN')}</td>
                    <td className="p-3 text-right text-emerald-700 dark:text-emerald-400">₹{b.paid.toLocaleString('en-IN')}</td>
                    <td className="p-3 text-right text-amber-600 dark:text-amber-400">₹{b.pending.toLocaleString('en-IN')}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Immutable Payroll & Payment Audit Log */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-slate-600 dark:text-slate-400" />
            <h4 className="text-xs font-bold text-slate-900 dark:text-white">
              Payroll &amp; Salary Payment Audit Log
            </h4>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Search audit events..."
                className="pl-8 pr-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
              />
            </div>
            <select
              value={auditActionFilter}
              onChange={(e) => setAuditActionFilter(e.target.value)}
              className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200"
            >
              <option value="all">All Actions</option>
              <option value="Payroll Created">Payroll Created</option>
              <option value="Payroll Calculated">Payroll Calculated</option>
              <option value="Payroll Reviewed">Payroll Reviewed</option>
              <option value="Payroll Approved">Payroll Approved</option>
              <option value="Payroll Finalized">Payroll Finalized</option>
              <option value="Payroll Reopened">Payroll Reopened</option>
              <option value="Payment Batch Created">Payment Batch Created</option>
              <option value="Bank File Generated">Bank File Generated</option>
              <option value="Payment Started">Payment Started</option>
              <option value="UTR Added">UTR Added</option>
              <option value="Payment Marked Paid">Payment Marked Paid</option>
              <option value="Cash Payment Recorded">Cash Payment Recorded</option>
              <option value="Payslip Generated">Payslip Generated</option>
            </select>
          </div>
        </div>
        <div className="overflow-x-auto max-h-80 overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400">
                <th className="p-3 font-semibold">Date &amp; Time</th>
                <th className="p-3 font-semibold">Action</th>
                <th className="p-3 font-semibold">User / Role</th>
                <th className="p-3 font-semibold">Payroll / Employee</th>
                <th className="p-3 font-semibold">Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredAuditLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-6 text-center text-slate-400">
                    No payroll audit entries recorded yet. Actions such as Calculate, Review, Approve, Finalize, Reopen, Bank File Generation, UTR entry, and Payslip generation are logged here automatically.
                  </td>
                </tr>
              ) : (
                filteredAuditLogs.slice(0, 100).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="p-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleString('en-IN')}
                    </td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
                        {log.action}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="font-semibold text-slate-900 dark:text-white">{log.actor}</div>
                      <div className="text-[10px] text-slate-400">{log.actorRole}</div>
                    </td>
                    <td className="p-3 text-slate-700 dark:text-slate-300">
                      <div className="font-medium">{log.monthYear}{log.branchName ? ` · ${log.branchName}` : ''}</div>
                      {log.employeeName && (
                        <div className="text-[10px] text-slate-500">{log.employeeName} ({log.employeeId})</div>
                      )}
                    </td>
                    <td className="p-3 text-slate-600 dark:text-slate-400 max-w-md">
                      {log.remarks || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
