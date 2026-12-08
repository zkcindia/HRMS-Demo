import React from 'react';
import { SalaryPaymentRecord } from '../../types/hrms';
import { getBranchNameById } from '../../utils/branchMaster';
import { ZkcLogo } from '../common/ZkcLogo';
import { CheckCircle2, Download, Printer, X } from 'lucide-react';

interface CashSalaryReceiptModalProps {
  payment: SalaryPaymentRecord | null;
  onClose: () => void;
}

const formatINR = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

export const CashSalaryReceiptModal: React.FC<CashSalaryReceiptModalProps> = ({
  payment,
  onClose,
}) => {
  if (!payment) return null;

  const branchLabel = payment.branchName || getBranchNameById(payment.branchId || payment.branch);
  const cashDate = payment.cashPaymentDate || payment.paymentDate || 'Pending';

  const handleDownloadTextReceipt = () => {
    const lines = [
      'ZKC INDIA PRIVATE LIMITED — OFFICIAL CASH SALARY PAYMENT RECEIPT',
      '================================================================',
      `Receipt Number        : ${payment.receiptNumber || 'Not Issued Yet'}`,
      `Payment ID            : ${payment.id}`,
      `Payroll ID            : ${payment.payrollId}`,
      `Payroll Month         : ${payment.payPeriod}`,
      `Payment Date          : ${cashDate}`,
      `Payment Status        : ${payment.paymentStatus}`,
      '----------------------------------------------------------------',
      `Employee Name         : ${payment.employeeName}`,
      `Employee ID           : ${payment.employeeId} (${payment.employeeCode})`,
      `Department            : ${payment.department}`,
      `Assigned Branch       : ${branchLabel}`,
      '----------------------------------------------------------------',
      `Payment Method        : Cash`,
      `Gross Salary          : ${formatINR(payment.grossSalary)}`,
      `Total Deductions      : ${formatINR(payment.totalDeductions)}`,
      `NET SALARY PAID (CASH): ${formatINR(payment.netPayable)}`,
      '----------------------------------------------------------------',
      `Paid By               : ${payment.paidBy || payment.processedBy}`,
      `Received By           : ${payment.receivedBy || payment.employeeName}`,
      `Employee Acknowledged : ${payment.employeeAcknowledgement ? `Yes (${payment.acknowledgedAt || cashDate})` : 'Pending'}`,
      `Remarks               : ${payment.remarks || '—'}`,
      '================================================================',
      'Signature (Paid By): ____________________   Signature (Employee): ____________________',
    ].join('\n');

    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `Cash_Salary_Receipt_${payment.employeeId}_${payment.payPeriod.replace(/\s+/g, '_')}.txt`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden">
        <div className="p-5 bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <ZkcLogo size="sm" surface="light" />
            <div>
              <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                ZKC INDIA PRIVATE LIMITED — Cash Salary Receipt
              </h4>
              <p className="text-[11px] font-mono text-slate-500">
                Receipt #: {payment.receiptNumber || 'Pending Issuance'} · Payment ID: {payment.id}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
            <div>
              <span className="text-[10px] uppercase text-slate-400 block">Employee Name</span>
              <strong className="text-slate-900 dark:text-white">{payment.employeeName}</strong>
            </div>
            <div>
              <span className="text-[10px] uppercase text-slate-400 block">Employee ID</span>
              <strong className="font-mono text-slate-900 dark:text-white">
                {payment.employeeId} ({payment.employeeCode})
              </strong>
            </div>
            <div>
              <span className="text-[10px] uppercase text-slate-400 block">Branch (Payroll Snapshot)</span>
              <strong className="text-slate-900 dark:text-white">{branchLabel}</strong>
            </div>
            <div>
              <span className="text-[10px] uppercase text-slate-400 block">Payroll Month</span>
              <strong className="text-slate-900 dark:text-white">{payment.payPeriod}</strong>
            </div>
            <div>
              <span className="text-[10px] uppercase text-slate-400 block">Payment Method</span>
              <strong className="text-emerald-700 dark:text-emerald-400">Cash</strong>
            </div>
            <div>
              <span className="text-[10px] uppercase text-slate-400 block">Payment Date</span>
              <strong className="font-mono text-slate-900 dark:text-white">{cashDate}</strong>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between">
            <div>
              <span className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-400 block">
                Net Salary Paid in Cash
              </span>
              <span className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 font-mono">
                Gross {formatINR(payment.grossSalary)} − Deductions {formatINR(payment.totalDeductions)}
              </span>
            </div>
            <span className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-300 tabular-nums">
              {formatINR(payment.netPayable)}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] uppercase text-slate-400 block">Paid By</span>
              <strong className="text-slate-900 dark:text-white">{payment.paidBy || payment.processedBy}</strong>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] uppercase text-slate-400 block">Received By</span>
              <strong className="text-slate-900 dark:text-white">{payment.receivedBy || payment.employeeName}</strong>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] uppercase text-slate-400 block">Receipt Number</span>
              <strong className="font-mono text-slate-900 dark:text-white">
                {payment.receiptNumber || 'Pending'}
              </strong>
            </div>
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] uppercase text-slate-400 block">Employee Acknowledgement</span>
              {payment.employeeAcknowledgement ? (
                <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Confirmed ({payment.acknowledgedAt || cashDate})
                </span>
              ) : (
                <span className="font-semibold text-amber-600 dark:text-amber-400">Pending Acknowledgement</span>
              )}
            </div>
          </div>

          {payment.remarks && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] uppercase text-slate-400 block mb-0.5">Remarks</span>
              <p className="text-slate-700 dark:text-slate-300">{payment.remarks}</p>
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={handleDownloadTextReceipt}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold"
            >
              <Download className="w-3.5 h-3.5" />
              Download Receipt
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Receipt
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
