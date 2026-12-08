import React, { useEffect, useMemo, useState } from 'react';
import {
  BankVerificationStatus,
  CompanyBankAccount,
  Employee,
  PaymentMode,
  PayrollRecord,
  SalaryPaymentMethod,
  SalaryPaymentRecord,
} from '../../types/hrms';
import {
  formatSafeBankSummary,
  maskAccountNumber,
  resolveSalaryPaymentMethod,
  SUPPORTED_PAYMENT_MODES,
} from '../../utils/payrollEngine';
import { getBranchNameById } from '../../utils/branchMaster';
import {
  AlertTriangle,
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  Landmark,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';

interface PaySalaryModalProps {
  record: PayrollRecord | null;
  employee?: Employee;
  payment?: SalaryPaymentRecord;
  companyBankAccounts: CompanyBankAccount[];
  actorLabel: string;
  canManagePayments: boolean;
  onClose: () => void;
  onOpenEmployee360?: (employee: Employee) => void;
  onConfirmPayment: (payload: {
    paymentId: string;
    paymentMethod: SalaryPaymentMethod;
    companyBankAccountId?: string;
    paymentDate: string;
    paymentMode?: PaymentMode;
    utrNumber?: string;
    bankReference?: string;
    receiptNumber?: string;
    employeeAcknowledgement?: boolean;
    chequeNumber?: string;
    chequeDate?: string;
    chequeBankName?: string;
    paidBy?: string;
    receivedBy?: string;
    remarks?: string;
  }) => boolean;
}

export const PaySalaryModal: React.FC<PaySalaryModalProps> = ({
  record,
  employee,
  payment,
  companyBankAccounts,
  actorLabel,
  canManagePayments,
  onClose,
  onOpenEmployee360,
  onConfirmPayment,
}) => {
  const todayIso = new Date().toISOString().split('T')[0];

  const activeCompanyBanks = useMemo(
    () => companyBankAccounts.filter((a) => a.status === 'Active'),
    [companyBankAccounts]
  );

  const hasEmployeeBank = useMemo(() => {
    const bankName = (employee?.bankName || record?.bankName || '').trim();
    const accNo = (employee?.accountNumber || '').trim();
    const ifsc = (employee?.ifscCode || record?.ifscCode || '').trim();
    return Boolean(
      bankName &&
        bankName !== 'N/A' &&
        accNo &&
        accNo !== 'PENDING-KYC' &&
        ifsc &&
        ifsc !== 'N/A'
    );
  }, [employee, record]);

  // Bank Status is strictly separate from Salary Payment Status (Pending / Verified / Rejected)
  const bankStatus: BankVerificationStatus = useMemo(
    () => employee?.bankVerificationStatus || record?.bankVerificationStatus || 'Pending',
    [employee, record]
  );
  const isBankVerified = hasEmployeeBank && bankStatus === 'Verified';

  const [paymentMethod, setPaymentMethod] = useState<'Bank Transfer' | 'Cash' | 'Cheque'>('Bank Transfer');
  const [companyBankAccountId, setCompanyBankAccountId] = useState<string>('');
  const [paymentDate, setPaymentDate] = useState<string>(todayIso);
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('NEFT');
  const [utrNumber, setUtrNumber] = useState<string>('');
  const [bankReference, setBankReference] = useState<string>('');
  const [receiptNumber, setReceiptNumber] = useState<string>('');
  const [cashHandedOver, setCashHandedOver] = useState<boolean>(false);
  const [employeeAcknowledgement, setEmployeeAcknowledgement] = useState<boolean>(false);
  const [chequeNumber, setChequeNumber] = useState<string>('');
  const [chequeDate, setChequeDate] = useState<string>(todayIso);
  const [chequeBankName, setChequeBankName] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('');

  useEffect(() => {
    if (!record || !payment) return;
    const preferred = resolveSalaryPaymentMethod(employee, record.salaryPaymentMethod || 'Bank Transfer');
    const defaultMethod: 'Bank Transfer' | 'Cash' | 'Cheque' =
      payment.paymentMethod === 'Cash'
        ? 'Cash'
        : payment.paymentMethod === 'Cheque'
        ? 'Cheque'
        : preferred === 'Cash'
        ? 'Cash'
        : preferred === 'Cheque'
        ? 'Cheque'
        : 'Bank Transfer';

    setPaymentMethod(defaultMethod);
    const defaultCompanyBank =
      activeCompanyBanks.find((a) => a.id === payment.companyBankAccountId) ||
      activeCompanyBanks.find((a) => a.isDefault) ||
      activeCompanyBanks[0];
    setCompanyBankAccountId(defaultCompanyBank?.id || '');
    setPaymentDate(payment.cashPaymentDate || payment.paymentDate || payment.chequeDate || todayIso);
    setPaymentMode(
      payment.paymentMode && payment.paymentMode !== 'Other' && payment.paymentMode !== 'Cheque'
        ? payment.paymentMode
        : 'NEFT'
    );
    setUtrNumber(payment.utrNumber || '');
    setBankReference(payment.bankReference || '');
    setReceiptNumber(payment.receiptNumber || '');
    setCashHandedOver(Boolean(payment.cashPaymentDate || payment.employeeAcknowledgement));
    setEmployeeAcknowledgement(Boolean(payment.employeeAcknowledgement));
    setChequeNumber(payment.chequeNumber || '');
    setChequeDate(payment.chequeDate || todayIso);
    setChequeBankName(payment.chequeBankName || defaultCompanyBank?.bankName || '');
    setRemarks('');
  }, [record?.id, payment?.id]);

  if (!record || !payment || !canManagePayments) return null;

  const branchName = record.branchName || getBranchNameById(record.branchId || record.branch);
  const employeeBankDisplay = hasEmployeeBank
    ? formatSafeBankSummary(
        employee?.bankName || record.bankName,
        employee?.accountNumber,
        record.bankAccountMasked
      )
    : 'Not configured in Employee 360';
  const employeeIfsc = employee?.ifscCode || record.ifscCode || '—';

  const bankStatusBadgeClass =
    bankStatus === 'Verified'
      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
      : bankStatus === 'Rejected'
      ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800'
      : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (paymentMethod === 'Bank Transfer' && !isBankVerified) return;
    if (paymentMethod === 'Cash' && (!cashHandedOver || !employeeAcknowledgement)) return;

    const ok = onConfirmPayment({
      paymentId: payment.id,
      paymentMethod,
      companyBankAccountId: paymentMethod !== 'Cash' ? companyBankAccountId : undefined,
      paymentDate: paymentMethod === 'Cheque' ? chequeDate : paymentDate,
      paymentMode:
        paymentMethod === 'Bank Transfer'
          ? paymentMode
          : paymentMethod === 'Cheque'
          ? 'Cheque'
          : 'Other',
      utrNumber: paymentMethod === 'Bank Transfer' ? utrNumber : undefined,
      bankReference: paymentMethod === 'Bank Transfer' ? bankReference.trim() || undefined : undefined,
      receiptNumber: paymentMethod === 'Cash' ? receiptNumber : undefined,
      employeeAcknowledgement: paymentMethod === 'Cash' ? employeeAcknowledgement : undefined,
      chequeNumber: paymentMethod === 'Cheque' ? chequeNumber : undefined,
      chequeDate: paymentMethod === 'Cheque' ? chequeDate : undefined,
      chequeBankName: paymentMethod === 'Cheque' ? chequeBankName : undefined,
      paidBy: actorLabel,
      receivedBy: record.employeeName,
      remarks,
    });
    if (ok) {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
      data-testid="pay-salary-modal"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-xs">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {paymentMethod === 'Cash' ? (
              <Banknote className="w-4 h-4 text-emerald-600" />
            ) : (
              <CreditCard className="w-4 h-4 text-emerald-600" />
            )}
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Pay Salary — {record.monthYear}
              </h3>
              <p className="text-[11px] text-slate-500">
                Payment Prepared (<strong className="text-indigo-600 dark:text-indigo-400">Processing</strong>) · Confirm below to mark <strong>Paid</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
            aria-label="Close Pay Salary Modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Employee, Salary & Canonical Employee 360 Bank Summary */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-3">
            {/* Employee */}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <span className="text-[10px] uppercase text-slate-400 block">Employee</span>
                <strong className="text-slate-900 dark:text-white">{record.employeeName}</strong>
              </div>
              <div>
                <span className="text-[10px] uppercase text-slate-400 block">Employee ID</span>
                <strong className="font-mono text-slate-800 dark:text-slate-200">{record.employeeId}</strong>
              </div>
              <div>
                <span className="text-[10px] uppercase text-slate-400 block">Branch</span>
                <strong className="text-slate-800 dark:text-slate-200">{branchName}</strong>
              </div>
            </div>

            {/* Salary Breakdown */}
            <div className="grid grid-cols-4 gap-2 pt-2.5 border-t border-slate-200 dark:border-slate-700 font-mono">
              <div>
                <span className="text-[10px] font-sans uppercase text-slate-400 block">Month</span>
                <strong className="font-sans text-slate-800 dark:text-slate-200">{record.monthYear}</strong>
              </div>
              <div>
                <span className="text-[10px] font-sans uppercase text-slate-400 block">Gross</span>
                <strong className="text-slate-800 dark:text-slate-200">
                  ₹{record.grossEarnings.toLocaleString('en-IN')}
                </strong>
              </div>
              <div>
                <span className="text-[10px] font-sans uppercase text-slate-400 block">Deductions</span>
                <strong className="text-rose-600 dark:text-rose-400">
                  -₹{record.totalDeductions.toLocaleString('en-IN')}
                </strong>
              </div>
              <div>
                <span className="text-[10px] font-sans uppercase text-slate-400 block">Net Salary</span>
                <strong className="text-emerald-600 dark:text-emerald-400">
                  ₹{record.netSalary.toLocaleString('en-IN')}
                </strong>
              </div>
            </div>

            {/* Canonical Employee Bank + Separate Bank Verification Status */}
            <div className="pt-2.5 border-t border-slate-200 dark:border-slate-700 flex items-start justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <Landmark className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="text-[11px] font-semibold">Employee Bank (Employee 360)</span>
                </div>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${bankStatusBadgeClass}`}
                >
                  {bankStatus === 'Verified' ? (
                    <ShieldCheck className="w-3 h-3" />
                  ) : (
                    <ShieldAlert className="w-3 h-3" />
                  )}
                  Bank Status: {bankStatus}
                </span>
              </div>
              <div className="text-right font-mono">
                <span className="font-semibold text-slate-900 dark:text-white">{employeeBankDisplay}</span>
                {hasEmployeeBank && (
                  <span className="text-[10px] text-slate-400 block">IFSC: {employeeIfsc}</span>
                )}
              </div>
            </div>
          </div>

          {/* Payment Method Selector */}
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              Payment Method
            </label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('Bank Transfer')}
                className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                  paymentMethod === 'Bank Transfer'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                Bank Transfer
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('Cash')}
                className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                  paymentMethod === 'Cash'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                <Banknote className="w-3.5 h-3.5" />
                Cash
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('Cheque')}
                className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                  paymentMethod === 'Cheque'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                <CreditCard className="w-3.5 h-3.5" />
                Cheque
              </button>
            </div>
          </div>

          {/* BANK TRANSFER FIELDS */}
          {paymentMethod === 'Bank Transfer' && (
            <div className="space-y-3">
              {!hasEmployeeBank ? (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 flex items-start justify-between gap-2 text-rose-800 dark:text-rose-200 text-[11px]">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      Bank account is not verified. Verify the employee&apos;s bank details in Employee 360 before making payment.
                    </span>
                  </div>
                  {employee && onOpenEmployee360 && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenEmployee360(employee);
                      }}
                      className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-700 text-[10px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-50"
                    >
                      Employee 360 <ExternalLink className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              ) : bankStatus !== 'Verified' ? (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-start justify-between gap-2 text-amber-800 dark:text-amber-200 text-[11px]">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-bold">Bank account is not verified.</div>
                      <div className="opacity-90 mt-0.5">
                        Verify the employee&apos;s bank details in Employee 360 before making payment (Current Status: {bankStatus}).
                      </div>
                    </div>
                  </div>
                  {employee && onOpenEmployee360 && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenEmployee360(employee);
                      }}
                      className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 text-[10px] font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-50"
                    >
                      Verify Bank <ExternalLink className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              ) : (
                <div className="p-2.5 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 text-[11px] text-blue-800 dark:text-blue-200">
                  <strong>Step 1 (Bank Portal Transfer):</strong> Complete the transfer of{' '}
                  <span className="font-mono font-bold">₹{record.netSalary.toLocaleString('en-IN')}</span>{' '}
                  through your corporate bank portal.{' '}
                  <strong>Step 2 (Confirm):</strong> Enter the bank-issued UTR below and click{' '}
                  <strong>Confirm Bank Payment</strong>.
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Company Bank Account
                </label>
                <select
                  value={companyBankAccountId}
                  onChange={(e) => setCompanyBankAccountId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                >
                  {activeCompanyBanks.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.accountTitle} — {acc.bankName} {maskAccountNumber(acc.accountNumber)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Payment Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Transfer Mode
                  </label>
                  <select
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {SUPPORTED_PAYMENT_MODES.filter((m) => m !== 'Cheque').map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    UTR / Transaction ID <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!isBankVerified}
                    value={utrNumber}
                    onChange={(e) => setUtrNumber(e.target.value.toUpperCase())}
                    placeholder="e.g. HDFC20261127123456"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono uppercase disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Bank Reference (Optional)
                  </label>
                  <input
                    type="text"
                    disabled={!isBankVerified}
                    value={bankReference}
                    onChange={(e) => setBankReference(e.target.value.toUpperCase())}
                    placeholder="e.g. CORP-REF-9910"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono uppercase disabled:opacity-50"
                  />
                </div>
              </div>
              <p className="text-[10px] text-slate-400">
                Enter the actual bank-issued UTR manually. UTR numbers are never auto-generated and duplicate UTRs are blocked.
              </p>
            </div>
          )}

          {/* CASH PAYMENT FIELDS */}
          {paymentMethod === 'Cash' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Cash Amount
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={`₹${record.netSalary.toLocaleString('en-IN')}`}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/80 text-emerald-700 dark:text-emerald-400 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Payment Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Receipt Number <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={receiptNumber}
                  onChange={(e) => setReceiptNumber(e.target.value.toUpperCase())}
                  placeholder="e.g. CASH-2026-00105"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono uppercase"
                />
              </div>

              <div className="space-y-2">
                <label className="flex items-start gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    required
                    checked={cashHandedOver}
                    onChange={(e) => setCashHandedOver(e.target.checked)}
                    className="mt-0.5 rounded border-slate-400 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-[11px] text-slate-800 dark:text-slate-200">
                    <strong>Cash Handed Over</strong> — Cash salary of ₹{record.netSalary.toLocaleString('en-IN')} has been handed over to {record.employeeName}. <span className="text-rose-500">*</span>
                  </span>
                </label>

                <label className="flex items-start gap-2 p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 cursor-pointer">
                  <input
                    type="checkbox"
                    required
                    checked={employeeAcknowledgement}
                    onChange={(e) => setEmployeeAcknowledgement(e.target.checked)}
                    className="mt-0.5 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span className="text-[11px] text-emerald-900 dark:text-emerald-200">
                    <strong>Employee Acknowledged</strong> — Employee has verified the cash amount and acknowledged receipt. <span className="text-rose-500">*</span>
                  </span>
                </label>
              </div>
            </div>
          )}

          {/* CHEQUE PAYMENT FIELDS */}
          {paymentMethod === 'Cheque' && (
            <div className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Company Bank Account
                </label>
                <select
                  value={companyBankAccountId}
                  onChange={(e) => {
                    setCompanyBankAccountId(e.target.value);
                    const acc = activeCompanyBanks.find((a) => a.id === e.target.value);
                    if (acc) setChequeBankName(acc.bankName);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                >
                  {activeCompanyBanks.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.accountTitle} — {acc.bankName} {maskAccountNumber(acc.accountNumber)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Cheque Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={chequeNumber}
                    onChange={(e) => setChequeNumber(e.target.value)}
                    placeholder="e.g. 458912"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Cheque Date <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={chequeDate}
                    onChange={(e) => setChequeDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Issuing Bank Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={chequeBankName}
                  onChange={(e) => setChequeBankName(e.target.value)}
                  placeholder="e.g. HDFC Bank Ltd"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
            </div>
          )}

          {/* Remarks */}
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Remarks (Optional)
            </label>
            <textarea
              rows={2}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder={
                paymentMethod === 'Cash'
                  ? 'Cash paid at branch accounts counter...'
                  : paymentMethod === 'Cheque'
                  ? 'Cheque handed over and cleared...'
                  : 'Salary bank transfer reference note...'
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          {/* Actions */}
          <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <span className="text-[10px] text-slate-400">
              Closing keeps status as Processing until confirmed.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold"
              >
                Close
              </button>
              <button
                type="submit"
                disabled={paymentMethod === 'Bank Transfer' && !isBankVerified}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold shadow-xs transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {paymentMethod === 'Cash'
                  ? 'Confirm Cash Payment'
                  : paymentMethod === 'Cheque'
                  ? 'Confirm Cheque Payment'
                  : 'Confirm Bank Payment'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
