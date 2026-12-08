import React, { useEffect, useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import {
  BankPaymentFileFormat,
  BankVerificationStatus,
  BranchLocation,
  Employee,
  PaymentBatch,
  PaymentMode,
  PaymentReconciliationStatus,
  SalaryPaymentMethod,
  SalaryPaymentRecord,
  SalaryPaymentStatus,
} from '../../types/hrms';
import {
  formatSafeBankSummary,
  maskAccountNumber,
  resolveSalaryPaymentMethod,
  SUPPORTED_PAYMENT_MODES,
  SUPPORTED_SALARY_PAYMENT_METHODS,
} from '../../utils/payrollEngine';
import { getBranchNameById } from '../../utils/branchMaster';
import { exportSalaryPaymentHistoryToExcel } from '../../utils/salaryExportExcel';
import {
  BANK_FILE_FORMATS,
  parseBankReconciliationCsv,
  phase1ManualBankProvider,
  triggerCsvBrowserDownload,
} from '../../utils/bankPaymentService';
import { CashSalaryReceiptModal } from './CashSalaryReceiptModal';
import { SalaryPaymentHistoryPanel } from './SalaryPaymentHistoryPanel';
import { ThirdPartyPaymentsPanel } from './ThirdPartyPaymentsPanel';
import {
  AlertTriangle,
  Banknote,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Clock,
  CreditCard,
  Download,
  ExternalLink,
  FileSpreadsheet,
  History,
  Landmark,
  Layers,
  Plus,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Star,
  Upload,
  X,
} from 'lucide-react';

type SalaryPaymentsSubTab =
  | 'ready_to_pay'
  | 'payment_batches'
  | 'bank_transfers'
  | 'cash_payments'
  | 'cheque_payments'
  | 'payment_history'
  | 'reconciliation'
  | 'third_party';

interface SalaryPaymentsPanelProps {
  selectedMonth: string;
  monthsList: string[];
  branchFilter: string;
  initialView?: SalaryPaymentsSubTab | 'pay' | 'history';
  onOpenEmployee360?: (employee: Employee) => void;
}

const formatINR = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

const UNVERIFIED_BANK_MESSAGE =
  "Bank account is not verified. Verify the employee's bank details in Employee 360 before making payment.";

export const SalaryPaymentsPanel: React.FC<SalaryPaymentsPanelProps> = ({
  selectedMonth,
  monthsList,
  branchFilter,
  initialView,
  onOpenEmployee360,
}) => {
  const {
    employees,
    payroll,
    salaryPayments,
    paymentBatches,
    companyBankAccounts,
    payrollAuditLogs,
    addCompanyBankAccount,
    updateCompanyBankAccount,
    toggleCompanyBankAccountStatus,
    prepareSalaryPayments,
    markBatchBankFileGenerated,
    submitPaymentBatchToBank,
    markSalaryPaymentProcessing,
    recordSalaryPayment,
    markSalaryPaymentPaid,
    markSalaryPaymentFailed,
    markSalaryPaymentReturned,
    reconcileSalaryPayments,
    retryFailedSalaryPayment,
    showToast,
  } = useHRMS();
  const { can, isEmployeeInScope, effectiveRole, currentEmployee } = useRbac();

  const isSelfServiceEmployee = effectiveRole === 'employee';
  // Centralized RBAC only: HR can view payment status/batches/history (payroll.manage = false); Finance / Super Admin execute payments (payroll.manage = true)
  const canManagePayments = !isSelfServiceEmployee && can('payroll', 'manage');
  const canExportBankFile = !isSelfServiceEmployee && can('payroll', 'manage');
  const canExportReports =
    !isSelfServiceEmployee && (can('payroll', 'export') || can('payroll', 'manage'));
  const canManageCompanyBanks = !isSelfServiceEmployee && can('payroll', 'manage');

  const resolveInitialTab = (): SalaryPaymentsSubTab => {
    if (isSelfServiceEmployee) return 'payment_history';
    if (initialView === 'history') return 'payment_history';
    if (initialView === 'pay') return 'ready_to_pay';
    if (initialView) return initialView;
    return 'ready_to_pay';
  };

  const [activeSubTab, setActiveSubTab] = useState<SalaryPaymentsSubTab>(resolveInitialTab);
  const actorLabel = currentEmployee?.fullName || effectiveRole;
  const todayIso = new Date().toISOString().split('T')[0];

  const employeeById = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);

  const activeCompanyBanks = useMemo(
    () => companyBankAccounts.filter((a) => a.status === 'Active'),
    [companyBankAccounts]
  );

  const [selectedCompanyBankId, setSelectedCompanyBankId] = useState<string>(
    () =>
      companyBankAccounts.find((a) => a.isDefault && a.status === 'Active')?.id ||
      companyBankAccounts.find((a) => a.status === 'Active')?.id ||
      ''
  );
  const selectedCompanyBank = useMemo(
    () =>
      activeCompanyBanks.find((a) => a.id === selectedCompanyBankId) ||
      activeCompanyBanks[0] ||
      null,
    [activeCompanyBanks, selectedCompanyBankId]
  );

  // Ready-to-Pay selection & method controls
  const [selectedPayrollIds, setSelectedPayrollIds] = useState<string[]>([]);
  const [rowMethodOverride, setRowMethodOverride] = useState<Record<string, SalaryPaymentMethod>>({});
  const [readySearch, setReadySearch] = useState('');
  const [readyMethodFilter, setReadyMethodFilter] = useState<'all' | SalaryPaymentMethod>('all');

  // Payment Batches controls
  const [batchFormatById, setBatchFormatById] = useState<Record<string, BankPaymentFileFormat>>({});
  const [expandedBatchId, setExpandedBatchId] = useState<string | null>(null);
  const [batchMonthFilter, setBatchMonthFilter] = useState<string>(selectedMonth);
  const [showAuditLogs, setShowAuditLogs] = useState<boolean>(false);

  // Queue filters for Bank Transfers / Cash / Cheque tabs
  const [queueMonth, setQueueMonth] = useState<string>(selectedMonth);
  const [queueStatus, setQueueStatus] = useState<'all' | SalaryPaymentStatus>('all');
  const [queueSearch, setQueueSearch] = useState<string>('');

  // Reconciliation controls
  const [reconBatchId, setReconBatchId] = useState<string>('all');
  const [reconDrafts, setReconDrafts] = useState<
    Record<
      string,
      {
        status: PaymentReconciliationStatus;
        utrNumber: string;
        bankReference: string;
        remarks: string;
      }
    >
  >({});
  const [reconPasteText, setReconPasteText] = useState<string>('');
  const [showBulkPaste, setShowBulkPaste] = useState<boolean>(false);

  useEffect(() => {
    setBatchMonthFilter(selectedMonth);
    setQueueMonth(selectedMonth);
  }, [selectedMonth]);

  // Company Bank Account Manager Modal
  const [companyBankModalOpen, setCompanyBankModalOpen] = useState(false);
  const [newBankTitle, setNewBankTitle] = useState('');
  const [newBankHolder, setNewBankHolder] = useState('ZKC INDIA PRIVATE LIMITED');
  const [newBankName, setNewBankName] = useState('');
  const [newBankAccNo, setNewBankAccNo] = useState('');
  const [newBankIfsc, setNewBankIfsc] = useState('');
  const [newBankBranch, setNewBankBranch] = useState('');
  const [newBankType, setNewBankType] = useState<
    'Current Account' | 'Payroll Escrow Account' | 'Corporate Salary Account'
  >('Corporate Salary Account');
  const [newBankDefault, setNewBankDefault] = useState(false);

  // Action modal for Record UTR / Confirm Paid / Mark Failed / Mark Returned
  const [activePaymentModal, setActivePaymentModal] = useState<{
    mode: 'record' | 'paid' | 'failed' | 'returned';
    payment: SalaryPaymentRecord;
  } | null>(null);
  const [modalUtr, setModalUtr] = useState('');
  const [modalBankRef, setModalBankRef] = useState('');
  const [modalPaymentDate, setModalPaymentDate] = useState(todayIso);
  const [modalPaymentMode, setModalPaymentMode] = useState<PaymentMode>('NEFT');
  const [modalPaidBy, setModalPaidBy] = useState('');
  const [modalReceivedBy, setModalReceivedBy] = useState('');
  const [modalReceiptNumber, setModalReceiptNumber] = useState('');
  const [modalCashHandedOver, setModalCashHandedOver] = useState(false);
  const [modalEmpAck, setModalEmpAck] = useState(false);
  const [modalChequeNumber, setModalChequeNumber] = useState('');
  const [modalChequeDate, setModalChequeDate] = useState(todayIso);
  const [modalChequeBankName, setModalChequeBankName] = useState('');
  const [modalRemarks, setModalRemarks] = useState('');

  // Cash Receipt Modal
  const [receiptModalPayment, setReceiptModalPayment] = useState<SalaryPaymentRecord | null>(null);

  // Active non-cancelled payments indexed by payrollId
  const activePaymentByPayrollId = useMemo(() => {
    const map = new Map<string, SalaryPaymentRecord>();
    salaryPayments.forEach((sp) => {
      if (!['Rejected', 'Cancelled'].includes(sp.paymentStatus) && !map.has(sp.payrollId)) {
        map.set(sp.payrollId, sp);
      }
    });
    return map;
  }, [salaryPayments]);

  // Scoped payroll records for selectedMonth + branch
  const monthPayrolls = useMemo(() => {
    return payroll.filter((p) => {
      if (!isEmployeeInScope(p.employeeId, p.employeeName)) return false;
      if (p.monthYear !== selectedMonth) return false;
      const pBranch = p.branchId || p.branch;
      if (branchFilter !== 'all' && pBranch !== branchFilter) return false;
      return true;
    });
  }, [payroll, isEmployeeInScope, selectedMonth, branchFilter]);

  // Approved & locked salaries ready to be batched for payment
  const readyToPayRecords = useMemo(() => {
    return monthPayrolls.filter(
      (p) =>
        (p.status === 'Finalized' || (p.status === 'Approved' && p.isFinalized === true)) &&
        !activePaymentByPayrollId.has(p.id)
    );
  }, [monthPayrolls, activePaymentByPayrollId]);

  const filteredReadyToPay = useMemo(() => {
    const q = readySearch.trim().toLowerCase();
    return readyToPayRecords.filter((rec) => {
      const emp = employeeById.get(rec.employeeId);
      const chosenMethod =
        rowMethodOverride[rec.id] ||
        resolveSalaryPaymentMethod(emp, rec.salaryPaymentMethod || 'Bank Transfer');
      if (readyMethodFilter !== 'all' && chosenMethod !== readyMethodFilter) return false;
      if (q) {
        const bName = rec.branchName || getBranchNameById(rec.branchId || rec.branch);
        const hay = `${rec.employeeName} ${rec.employeeId} ${rec.department} ${bName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [readyToPayRecords, employeeById, rowMethodOverride, readyMethodFilter, readySearch]);

  // Scoped salary payments
  const scopedPayments = useMemo(() => {
    return salaryPayments.filter((sp) => {
      if (!isEmployeeInScope(sp.employeeId, sp.employeeName)) return false;
      const spBranch = sp.branchId || sp.branch;
      if (branchFilter !== 'all' && spBranch !== branchFilter) return false;
      return true;
    });
  }, [salaryPayments, isEmployeeInScope, branchFilter]);

  const monthPayments = useMemo(
    () => scopedPayments.filter((sp) => sp.payPeriod === selectedMonth),
    [scopedPayments, selectedMonth]
  );

  // Scoped payment batches
  const visibleBatches = useMemo(() => {
    const scopedPaymentIds = new Set(scopedPayments.map((sp) => sp.id));
    return paymentBatches.filter((batch) => {
      if (batchMonthFilter !== 'all' && batch.payPeriod !== batchMonthFilter) return false;
      if (batch.paymentIds.length > 0) {
        return batch.paymentIds.some((pid) => scopedPaymentIds.has(pid));
      }
      return true;
    });
  }, [paymentBatches, scopedPayments, batchMonthFilter]);

  const getBatchPayments = (batchId: string) =>
    scopedPayments.filter((sp) => sp.paymentBatchId === batchId);

  // Method-specific queues
  const filterMethodQueue = (method: SalaryPaymentMethod) => {
    const q = queueSearch.trim().toLowerCase();
    return scopedPayments.filter((sp) => {
      const spMethod = sp.paymentMethod || (sp.paymentMode === 'Cheque' ? 'Cheque' : 'Bank Transfer');
      if (spMethod !== method) return false;
      if (queueMonth !== 'all' && sp.payPeriod !== queueMonth) return false;
      if (queueStatus !== 'all' && sp.paymentStatus !== queueStatus) return false;
      if (q) {
        const hay = `${sp.employeeName} ${sp.employeeId} ${sp.paymentBatchId || ''} ${sp.utrNumber || ''} ${sp.receiptNumber || ''} ${sp.chequeNumber || ''} ${sp.bankName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  };

  const bankTransferQueue = useMemo(
    () => filterMethodQueue('Bank Transfer'),
    [scopedPayments, queueMonth, queueStatus, queueSearch]
  );
  const cashPaymentQueue = useMemo(
    () => filterMethodQueue('Cash'),
    [scopedPayments, queueMonth, queueStatus, queueSearch]
  );
  const chequePaymentQueue = useMemo(
    () => filterMethodQueue('Cheque'),
    [scopedPayments, queueMonth, queueStatus, queueSearch]
  );

  // Reconciliation target rows (Bank Transfer payments for selected batch or selected month)
  const reconPayments = useMemo(() => {
    return scopedPayments.filter((sp) => {
      const spMethod = sp.paymentMethod || (sp.paymentMode === 'Cheque' ? 'Cheque' : 'Bank Transfer');
      if (spMethod !== 'Bank Transfer') return false;
      if (reconBatchId !== 'all') return sp.paymentBatchId === reconBatchId;
      if (queueMonth !== 'all') return sp.payPeriod === queueMonth;
      return true;
    });
  }, [scopedPayments, reconBatchId, queueMonth]);

  const reconMetrics = useMemo(() => {
    let paid = 0;
    let matched = 0;
    let pending = 0;
    let failed = 0;
    let returned = 0;
    let unmatched = 0;
    reconPayments.forEach((sp) => {
      if (sp.paymentStatus === 'Paid') paid += 1;
      else if (sp.paymentStatus === 'UTR Recorded' || sp.reconciliationStatus === 'Matched') matched += 1;
      else if (sp.paymentStatus === 'Failed') failed += 1;
      else if (sp.paymentStatus === 'Returned') returned += 1;
      else if (sp.reconciliationStatus === 'Unmatched') unmatched += 1;
      else pending += 1;
    });
    return { paid, matched, pending, failed, returned, unmatched, total: reconPayments.length };
  }, [reconPayments]);

  // Top KPI summary for current month
  const kpis = useMemo(() => {
    const readyNet = readyToPayRecords.reduce((s, r) => s + r.netSalary, 0);
    const inFlight = monthPayments.filter((p) =>
      ['Pending', 'Prepared', 'Approved', 'Processing', 'UTR Recorded'].includes(p.paymentStatus)
    );
    const paid = monthPayments.filter((p) => p.paymentStatus === 'Paid');
    const issues = monthPayments.filter((p) =>
      ['Failed', 'Returned'].includes(p.paymentStatus)
    );
    return {
      readyCount: readyToPayRecords.length,
      readyNet,
      batchCount: paymentBatches.filter((b) => b.payPeriod === selectedMonth).length,
      inFlightCount: inFlight.length,
      inFlightNet: inFlight.reduce((s, p) => s + p.netPayable, 0),
      paidCount: paid.length,
      paidNet: paid.reduce((s, p) => s + p.netPayable, 0),
      issueCount: issues.length,
    };
  }, [readyToPayRecords, monthPayments, paymentBatches, selectedMonth]);

  // Payment-related audit logs
  const paymentAuditLogs = useMemo(() => {
    const paymentActions = new Set([
      'Payroll Approved',
      'Payment Batch Created',
      'Bank File Generated',
      'Payment Submitted',
      'UTR Added',
      'Payment Confirmed',
      'Payment Failed',
      'Payment Returned',
      'Payment Reconciled',
      'Payment Prepared',
      'Payment Marked Paid',
      'Cash Payment Recorded',
      'Company Bank Added',
      'Company Bank Updated',
    ]);
    return payrollAuditLogs.filter((l) => paymentActions.has(l.action)).slice(0, 30);
  }, [payrollAuditLogs]);

  // Helper: check employee bank verification status
  const getEmpBankStatus = (employeeId: string, fallback?: BankVerificationStatus): BankVerificationStatus => {
    const emp = employeeById.get(employeeId);
    const hasDetails = Boolean(
      emp?.bankName &&
        emp.bankName !== 'N/A' &&
        emp.accountNumber &&
        emp.accountNumber !== 'PENDING-KYC' &&
        emp.ifscCode &&
        emp.ifscCode !== 'N/A'
    );
    if (!hasDetails) return 'Pending';
    return emp?.bankVerificationStatus || fallback || 'Pending';
  };

  const togglePayrollSelection = (id: string) => {
    setSelectedPayrollIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSelectAllReady = () => {
    if (selectedPayrollIds.length === filteredReadyToPay.length) {
      setSelectedPayrollIds([]);
    } else {
      setSelectedPayrollIds(filteredReadyToPay.map((r) => r.id));
    }
  };

  const handleCreatePaymentBatch = () => {
    if (!canManagePayments) {
      showToast(
        'error',
        'Only Finance or Super Admin can create salary payment batches.',
        'Unauthorized Action'
      );
      return;
    }

    const targetRecords =
      selectedPayrollIds.length > 0
        ? filteredReadyToPay.filter((r) => selectedPayrollIds.includes(r.id))
        : filteredReadyToPay;

    if (targetRecords.length === 0) {
      showToast('info', 'No Ready to Pay salaries selected for batch creation.', 'Nothing Selected');
      return;
    }

    // Group target records by their chosen payment method so each batch has a clean method
    const byMethod = new Map<SalaryPaymentMethod, string[]>();
    const blockedUnverified: string[] = [];

    targetRecords.forEach((rec) => {
      const emp = employeeById.get(rec.employeeId);
      const method =
        rowMethodOverride[rec.id] ||
        resolveSalaryPaymentMethod(emp, rec.salaryPaymentMethod || 'Bank Transfer');

      if (method === 'Bank Transfer') {
        const bStatus = getEmpBankStatus(rec.employeeId, rec.bankVerificationStatus);
        if (bStatus !== 'Verified') {
          blockedUnverified.push(`${rec.employeeName} (${rec.employeeId})`);
          return;
        }
      }

      const list = byMethod.get(method) || [];
      list.push(rec.id);
      byMethod.set(method, list);
    });

    if (blockedUnverified.length > 0 && byMethod.size === 0) {
      showToast('error', UNVERIFIED_BANK_MESSAGE, 'Bank Verification Required');
      return;
    }

    let createdTotal = 0;
    byMethod.forEach((ids, method) => {
      const created = prepareSalaryPayments(
        ids,
        actorLabel,
        undefined,
        method,
        method !== 'Cash' ? selectedCompanyBank?.id : undefined,
        'Prepared'
      );
      createdTotal += created.length;
    });

    if (blockedUnverified.length > 0) {
      showToast(
        'warning',
        `${blockedUnverified.length} employee(s) skipped: ${UNVERIFIED_BANK_MESSAGE}`,
        'Unverified Bank Accounts Skipped'
      );
    }

    if (createdTotal > 0) {
      setSelectedPayrollIds([]);
      setActiveSubTab('payment_batches');
    }
  };

  const handleGenerateBankFileForBatch = (batch: PaymentBatch) => {
    if (!canExportBankFile) {
      showToast('error', 'Only Finance or Super Admin can generate bank payment files.', 'Unauthorized');
      return;
    }
    const format: BankPaymentFileFormat =
      batchFormatById[batch.id] || batch.bankFileFormat || 'GENERIC_NEFT_CSV';
    const batchPays = getBatchPayments(batch.id);
    const companyBank =
      companyBankAccounts.find((a) => a.id === batch.companyBankAccountId) || selectedCompanyBank;

    const result = phase1ManualBankProvider.generatePaymentFile({
      batch,
      payments: batchPays,
      employees,
      companyBankAccount: companyBank,
      format,
      includeFullAccountNumber: canManagePayments,
      monthLabel: batch.payPeriod,
    });

    if (!result) {
      showToast(
        'warning',
        'No eligible Bank Transfer payment records found in this batch to generate a bank upload file.',
        'Generation Blocked'
      );
      return;
    }

    triggerCsvBrowserDownload(result.filename, result.csvContent);
    markBatchBankFileGenerated(batch.id, format, result.filename, actorLabel);
  };

  const handleExportBatchExcel = (batch: PaymentBatch) => {
    if (!canExportReports) return;
    const batchPays = getBatchPayments(batch.id);
    if (batchPays.length === 0) return;
    const res = exportSalaryPaymentHistoryToExcel({
      payments: batchPays,
      employees,
      filters: {
        month: batch.payPeriod,
        branchName: 'Batch_' + batch.id,
        department: 'all',
        bank: 'all',
        paymentMethod: batch.paymentMethod,
        paymentStatus: 'all',
      },
      includeFullAccountNumber: false,
    });
    showToast('success', `Exported ${res.rowCount} record(s) to ${res.filename}.`, 'Batch Exported');
  };

  const handleAddCompanyBank = (e: React.FormEvent) => {
    e.preventDefault();
    const created = addCompanyBankAccount(
      {
        accountTitle: newBankTitle,
        accountHolderName: newBankHolder.trim() || 'ZKC INDIA PRIVATE LIMITED',
        bankName: newBankName,
        accountNumber: newBankAccNo,
        ifscCode: newBankIfsc,
        branchName: newBankBranch,
        accountType: newBankType,
        status: 'Active',
        isDefault: newBankDefault || companyBankAccounts.length === 0,
      },
      actorLabel
    );
    if (created) {
      setSelectedCompanyBankId(created.id);
      setNewBankTitle('');
      setNewBankName('');
      setNewBankAccNo('');
      setNewBankIfsc('');
      setNewBankBranch('');
      setNewBankDefault(false);
    }
  };

  const openPaymentModal = (
    mode: 'record' | 'paid' | 'failed' | 'returned',
    payment: SalaryPaymentRecord
  ) => {
    setActivePaymentModal({ mode, payment });
    setModalUtr(payment.utrNumber || '');
    setModalBankRef(payment.bankReference || '');
    setModalPaymentDate(payment.cashPaymentDate || payment.paymentDate || payment.chequeDate || todayIso);
    setModalPaymentMode(
      payment.paymentMode && payment.paymentMode !== 'Other' && payment.paymentMode !== 'Cheque'
        ? payment.paymentMode
        : 'NEFT'
    );
    setModalPaidBy(payment.paidBy || actorLabel);
    setModalReceivedBy(payment.receivedBy || payment.employeeName);
    setModalReceiptNumber(payment.receiptNumber || '');
    setModalCashHandedOver(Boolean(payment.cashPaymentDate || payment.employeeAcknowledgement));
    setModalEmpAck(Boolean(payment.employeeAcknowledgement));
    setModalChequeNumber(payment.chequeNumber || '');
    setModalChequeDate(payment.chequeDate || todayIso);
    setModalChequeBankName(
      payment.chequeBankName ||
        selectedCompanyBank?.bankName ||
        (payment.bankName !== 'N/A' ? payment.bankName : '')
    );
    setModalRemarks(mode === 'failed' || mode === 'returned' ? '' : payment.remarks || '');
  };

  const handleModalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePaymentModal) return;
    const { mode, payment } = activePaymentModal;
    const method: SalaryPaymentMethod = payment.paymentMethod || 'Bank Transfer';

    if (mode === 'record') {
      const ok = recordSalaryPayment(
        payment.id,
        {
          paymentDate: modalPaymentDate,
          paymentMode: method === 'Cash' ? 'Other' : method === 'Cheque' ? 'Cheque' : modalPaymentMode,
          utrNumber: method === 'Bank Transfer' || method === 'Other' ? modalUtr : undefined,
          bankReference: method === 'Bank Transfer' ? modalBankRef.trim() || undefined : undefined,
          cashPaymentDate: method === 'Cash' ? modalPaymentDate : undefined,
          paidBy: method === 'Cash' ? modalPaidBy : undefined,
          receivedBy: method === 'Cash' ? modalReceivedBy : undefined,
          employeeAcknowledgement: method === 'Cash' ? modalEmpAck : undefined,
          receiptNumber: method === 'Cash' || method === 'Other' ? modalReceiptNumber : undefined,
          chequeNumber: method === 'Cheque' ? modalChequeNumber : undefined,
          chequeDate: method === 'Cheque' ? modalChequeDate : undefined,
          chequeBankName: method === 'Cheque' ? modalChequeBankName : undefined,
          remarks: modalRemarks,
        },
        actorLabel
      );
      if (ok) setActivePaymentModal(null);
    } else if (mode === 'paid') {
      if (method === 'Cash' && !modalCashHandedOver) {
        showToast(
          'warning',
          'Confirm that cash has been physically handed over to the employee before marking Paid.',
          'Cash Handover Required'
        );
        return;
      }
      const ok = markSalaryPaymentPaid(
        payment.id,
        {
          utrNumber: method === 'Bank Transfer' || method === 'Other' ? modalUtr : undefined,
          bankReference: method === 'Bank Transfer' ? modalBankRef.trim() || undefined : undefined,
          paymentDate: modalPaymentDate,
          paymentMode: method === 'Cash' ? 'Other' : method === 'Cheque' ? 'Cheque' : modalPaymentMode,
          cashPaymentDate: method === 'Cash' ? modalPaymentDate : undefined,
          paidBy: method === 'Cash' ? modalPaidBy : undefined,
          receivedBy: method === 'Cash' ? modalReceivedBy : undefined,
          employeeAcknowledgement: method === 'Cash' ? modalEmpAck : undefined,
          receiptNumber: method === 'Cash' || method === 'Other' ? modalReceiptNumber : undefined,
          chequeNumber: method === 'Cheque' ? modalChequeNumber : undefined,
          chequeDate: method === 'Cheque' ? modalChequeDate : undefined,
          chequeBankName: method === 'Cheque' ? modalChequeBankName : undefined,
          remarks: modalRemarks,
        },
        actorLabel
      );
      if (ok) setActivePaymentModal(null);
    } else if (mode === 'failed') {
      markSalaryPaymentFailed(
        payment.id,
        modalRemarks.trim() || 'Bank transfer failed / rejected',
        actorLabel
      );
      setActivePaymentModal(null);
    } else if (mode === 'returned') {
      markSalaryPaymentReturned(
        payment.id,
        modalRemarks.trim() || 'Payment returned by beneficiary bank',
        actorLabel
      );
      setActivePaymentModal(null);
    }
  };

  // Reconciliation helpers
  const getReconDraft = (sp: SalaryPaymentRecord) => {
    if (reconDrafts[sp.id]) return reconDrafts[sp.id];
    const defaultStatus: PaymentReconciliationStatus =
      sp.paymentStatus === 'Paid' || sp.paymentStatus === 'UTR Recorded'
        ? 'Matched'
        : sp.paymentStatus === 'Failed'
        ? 'Failed'
        : sp.paymentStatus === 'Returned'
        ? 'Returned'
        : sp.reconciliationStatus || 'Unreconciled';
    return {
      status: defaultStatus,
      utrNumber: sp.utrNumber || '',
      bankReference: sp.bankReference || '',
      remarks: sp.returnReason || sp.failureReason || sp.remarks || '',
    };
  };

  const updateReconDraft = (
    paymentId: string,
    sp: SalaryPaymentRecord,
    patch: Partial<{
      status: PaymentReconciliationStatus;
      utrNumber: string;
      bankReference: string;
      remarks: string;
    }>
  ) => {
    const current = getReconDraft(sp);
    setReconDrafts((prev) => ({
      ...prev,
      [paymentId]: { ...current, ...patch },
    }));
  };

  const handleParseBulkReconPaste = () => {
    if (!reconPasteText.trim()) {
      showToast('info', 'Paste CSV/bank statement lines first (EmployeeID, UTR, Status, BankRef, Remarks).', 'No Data');
      return;
    }
    const parsed = parseBankReconciliationCsv(reconPasteText);
    if (parsed.length === 0) {
      showToast('warning', 'Could not parse any valid rows from the pasted text.', 'Parse Empty');
      return;
    }
    let matchedCount = 0;
    const nextDrafts = { ...reconDrafts };
    parsed.forEach((row) => {
      const target = reconPayments.find(
        (sp) =>
          sp.paymentStatus !== 'Paid' &&
          (sp.id.toUpperCase() === row.identifier.toUpperCase() ||
            sp.employeeId.toUpperCase() === row.identifier.toUpperCase() ||
            sp.employeeCode.toUpperCase() === row.identifier.toUpperCase())
      );
      if (target) {
        matchedCount += 1;
        nextDrafts[target.id] = {
          status: row.outcome,
          utrNumber: row.utrNumber || target.utrNumber || '',
          bankReference: row.bankReference || target.bankReference || '',
          remarks: row.remarks || '',
        };
      }
    });
    setReconDrafts(nextDrafts);
    showToast(
      'success',
      `Matched ${matchedCount} of ${parsed.length} imported bank row(s) to current reconciliation queue. Review and click Apply Reconciliation.`,
      'Bank Statement Parsed'
    );
  };

  const handleApplyReconciliation = () => {
    if (!canManagePayments) return;
    const entries: Array<{
      paymentId: string;
      status: 'Matched' | 'Failed' | 'Returned';
      utrNumber?: string;
      bankReference?: string;
      paymentDate?: string;
      remarks?: string;
    }> = [];

    reconPayments
      .filter((sp) => sp.paymentStatus !== 'Paid')
      .forEach((sp) => {
        const d = getReconDraft(sp);
        if (d.status === 'Matched' || d.status === 'Failed' || d.status === 'Returned') {
          entries.push({
            paymentId: sp.id,
            status: d.status,
            utrNumber: d.utrNumber,
            bankReference: d.bankReference,
            paymentDate: todayIso,
            remarks: d.remarks,
          });
        }
      });

    if (entries.length === 0) {
      showToast(
        'info',
        'Set at least one row to Matched, Failed, or Returned before applying reconciliation.',
        'No Changes'
      );
      return;
    }

    const res = reconcileSalaryPayments(entries, actorLabel);
    if (res.matched + res.failed + res.returned > 0) {
      setReconDrafts({});
    }
  };

  const handleConfirmAllMatchedPaid = () => {
    if (!canManagePayments) return;
    const matchedRows = reconPayments.filter(
      (sp) => sp.paymentStatus === 'UTR Recorded' && Boolean(sp.utrNumber?.trim())
    );
    if (matchedRows.length === 0) {
      showToast(
        'info',
        'No UTR Recorded / Matched payments waiting for final confirmation. Apply Reconciliation with UTR numbers first.',
        'Nothing to Confirm'
      );
      return;
    }
    let confirmed = 0;
    matchedRows.forEach((sp) => {
      const ok = markSalaryPaymentPaid(
        sp.id,
        {
          utrNumber: sp.utrNumber,
          bankReference: sp.bankReference,
          paymentDate: sp.paymentDate || todayIso,
          paymentMode: sp.paymentMode,
          remarks: sp.remarks || 'Confirmed via bank reconciliation',
        },
        actorLabel
      );
      if (ok) confirmed += 1;
    });
    if (confirmed > 0) {
      showToast(
        'success',
        `Confirmed ${confirmed} reconciled salary payment(s) as Paid.`,
        'Batch Payments Confirmed'
      );
    }
  };

  const statusBadgeClass = (status: SalaryPaymentStatus) => {
    switch (status) {
      case 'Paid':
        return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
      case 'UTR Recorded':
        return 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border-teal-200 dark:border-teal-800';
      case 'Processing':
        return 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800';
      case 'Prepared':
      case 'Approved':
        return 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-800';
      case 'Failed':
      case 'Returned':
      case 'Rejected':
      case 'Cancelled':
        return 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800';
      case 'Pending':
      default:
        return 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800';
    }
  };

  const batchBadgeClass = (status: PaymentBatch['status']) => {
    switch (status) {
      case 'Completed':
      case 'Reconciled':
        return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
      case 'Partially Reconciled':
        return 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800';
      case 'Processing':
        return 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800';
      case 'Bank File Generated':
        return 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border-teal-200 dark:border-teal-800';
      case 'Prepared':
      default:
        return 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-800';
    }
  };

  const bankVerifyBadgeClass = (status: BankVerificationStatus) => {
    if (status === 'Verified') {
      return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
    }
    if (status === 'Rejected') {
      return 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800';
    }
    return 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800';
  };

  const subTabs: Array<{
    id: SalaryPaymentsSubTab;
    label: string;
    count?: number;
    icon: React.ReactNode;
    hidden?: boolean;
  }> = [
    {
      id: 'ready_to_pay',
      label: 'Ready to Pay',
      count: readyToPayRecords.length,
      icon: <Clock className="w-3.5 h-3.5" />,
      hidden: isSelfServiceEmployee,
    },
    {
      id: 'payment_batches',
      label: 'Payment Batches',
      count: visibleBatches.length,
      icon: <Layers className="w-3.5 h-3.5" />,
      hidden: isSelfServiceEmployee,
    },
    {
      id: 'bank_transfers',
      label: 'Bank Transfers',
      count: bankTransferQueue.length,
      icon: <Landmark className="w-3.5 h-3.5" />,
      hidden: isSelfServiceEmployee,
    },
    {
      id: 'cash_payments',
      label: 'Cash Payments',
      count: cashPaymentQueue.length,
      icon: <Banknote className="w-3.5 h-3.5" />,
      hidden: isSelfServiceEmployee,
    },
    {
      id: 'cheque_payments',
      label: 'Cheque Payments',
      count: chequePaymentQueue.length,
      icon: <CreditCard className="w-3.5 h-3.5" />,
      hidden: isSelfServiceEmployee,
    },
    {
      id: 'payment_history',
      label: 'Payment History',
      icon: <History className="w-3.5 h-3.5" />,
    },
    {
      id: 'reconciliation',
      label: 'Reconciliation',
      count: reconMetrics.pending + reconMetrics.matched,
      icon: <ClipboardCheck className="w-3.5 h-3.5" />,
      hidden: isSelfServiceEmployee,
    },
    {
      id: 'third_party',
      label: 'Third-Party Payments',
      icon: <Building2 className="w-3.5 h-3.5" />,
      hidden:
        isSelfServiceEmployee ||
        !canManagePayments ||
        !can('third_party_workforce', 'view'),
    },
  ];

  const renderMethodQueueTable = (
    title: string,
    subtitle: string,
    rows: SalaryPaymentRecord[],
    method: SalaryPaymentMethod
  ) => (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h4>
          <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={queueSearch}
              onChange={(e) => setQueueSearch(e.target.value)}
              placeholder="Search name, batch, UTR..."
              className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>
          <select
            value={queueMonth}
            onChange={(e) => setQueueMonth(e.target.value)}
            aria-label="Filter Queue Month"
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium"
          >
            <option value="all">All Months</option>
            {monthsList.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <select
            value={queueStatus}
            onChange={(e) => setQueueStatus(e.target.value as 'all' | SalaryPaymentStatus)}
            aria-label="Filter Queue Status"
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium"
          >
            <option value="all">All Statuses</option>
            <option value="Prepared">Prepared</option>
            <option value="Processing">Processing</option>
            <option value="UTR Recorded">UTR Recorded</option>
            <option value="Paid">Paid</option>
            <option value="Failed">Failed</option>
            <option value="Returned">Returned</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs whitespace-nowrap">
          <thead>
            <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <th className="px-3.5 py-2.5 font-semibold">Batch / Pay ID</th>
              <th className="px-3.5 py-2.5 font-semibold">Employee</th>
              <th className="px-3.5 py-2.5 font-semibold">Branch &amp; Month</th>
              <th className="px-3.5 py-2.5 font-semibold text-right">Net Payable</th>
              <th className="px-3.5 py-2.5 font-semibold">
                {method === 'Cash'
                  ? 'Acknowledgement'
                  : method === 'Cheque'
                  ? 'Cheque / Bank Details'
                  : 'Employee Bank (Masked)'}
              </th>
              <th className="px-3.5 py-2.5 font-semibold">
                {method === 'Cash'
                  ? 'Receipt #'
                  : method === 'Cheque'
                  ? 'Cheque #'
                  : 'UTR / Bank Ref'}
              </th>
              <th className="px-3.5 py-2.5 font-semibold">Payment Date</th>
              <th className="px-3.5 py-2.5 font-semibold">Status</th>
              <th className="px-3.5 py-2.5 font-semibold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                  No {method} salary payment records found for the current filters. Create a payment batch under{' '}
                  <strong className="text-slate-600 dark:text-slate-300">Ready to Pay</strong> first.
                </td>
              </tr>
            ) : (
              rows.map((sp) => {
                const branchLabel = sp.branchName || getBranchNameById(sp.branchId || sp.branch);
                const dateLabel = sp.cashPaymentDate || sp.paymentDate || sp.chequeDate || '—';
                const canAct = canManagePayments && sp.paymentStatus !== 'Paid';
                return (
                  <tr key={sp.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-3.5 py-2.5 font-mono">
                      <div className="font-semibold text-indigo-700 dark:text-indigo-300">
                        {sp.paymentBatchId || '—'}
                      </div>
                      <div className="text-[10px] text-slate-400">{sp.id}</div>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <div className="font-semibold text-slate-900 dark:text-white">{sp.employeeName}</div>
                      <div className="text-[10px] font-mono text-slate-400">
                        {sp.employeeId} · {sp.department}
                      </div>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <div className="font-medium text-slate-700 dark:text-slate-200">{branchLabel}</div>
                      <div className="text-[10px] text-slate-400">{sp.payPeriod}</div>
                    </td>
                    <td className="px-3.5 py-2.5 font-mono font-bold text-right text-emerald-600 dark:text-emerald-400">
                      {formatINR(sp.netPayable)}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-slate-700 dark:text-slate-300">
                      {method === 'Cash' ? (
                        <span className="font-sans text-[11px]">
                          {sp.employeeAcknowledgement ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                              Employee Acknowledged
                            </span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-400">Pending Handover</span>
                          )}
                        </span>
                      ) : method === 'Cheque' ? (
                        <div>
                          <div>{sp.chequeBankName || sp.companyBankName || '—'}</div>
                          <div className="text-[10px] text-slate-400">
                            {sp.companyAccountMasked || ''}
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div>{sp.bankName}</div>
                          <div className="text-[10px] text-slate-400">
                            {sp.maskedAccountNumber} · {sp.ifscCode}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono">
                      {method === 'Cash' ? (
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                          {sp.receiptNumber || '—'}
                        </span>
                      ) : method === 'Cheque' ? (
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {sp.chequeNumber ? `CHQ-${sp.chequeNumber}` : '—'}
                        </span>
                      ) : (
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {sp.utrNumber || '—'}
                          </div>
                          {sp.bankReference && (
                            <div className="text-[10px] text-slate-400">Ref: {sp.bankReference}</div>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono text-slate-600 dark:text-slate-300">
                      {dateLabel}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${statusBadgeClass(
                          sp.paymentStatus
                        )}`}
                      >
                        {sp.paymentStatus}
                      </span>
                      {(sp.failureReason || sp.returnReason) && (
                        <div
                          className="text-[10px] text-rose-600 dark:text-rose-400 max-w-40 truncate mt-0.5"
                          title={sp.returnReason || sp.failureReason}
                        >
                          {sp.returnReason || sp.failureReason}
                        </div>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {canAct &&
                          ['Pending', 'Prepared', 'Approved'].includes(sp.paymentStatus) &&
                          method === 'Bank Transfer' && (
                            <button
                              type="button"
                              onClick={() => markSalaryPaymentProcessing(sp.id, actorLabel)}
                              className="px-2 py-1 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-[11px] font-semibold hover:bg-indigo-100"
                            >
                              Mark Processing
                            </button>
                          )}
                        {canAct &&
                          !['Failed', 'Returned'].includes(sp.paymentStatus) && (
                            <>
                              <button
                                type="button"
                                onClick={() => openPaymentModal('record', sp)}
                                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold"
                              >
                                {method === 'Cash'
                                  ? 'Record Handover'
                                  : method === 'Cheque'
                                  ? 'Record Cheque'
                                  : 'Enter UTR'}
                              </button>
                              <button
                                type="button"
                                onClick={() => openPaymentModal('paid', sp)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                              >
                                Confirm Paid
                              </button>
                              <button
                                type="button"
                                onClick={() => openPaymentModal('failed', sp)}
                                className="px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[11px] font-semibold"
                              >
                                Failed
                              </button>
                              {method === 'Bank Transfer' && (
                                <button
                                  type="button"
                                  onClick={() => openPaymentModal('returned', sp)}
                                  className="px-2 py-1 rounded-lg border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-[11px] font-semibold"
                                >
                                  Returned
                                </button>
                              )}
                            </>
                          )}
                        {canManagePayments &&
                          ['Failed', 'Returned'].includes(sp.paymentStatus) && (
                            <button
                              type="button"
                              onClick={() => retryFailedSalaryPayment(sp.id, actorLabel)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-semibold"
                            >
                              <RefreshCw className="w-3 h-3" />
                              Retry Payment
                            </button>
                          )}
                        {method === 'Cash' && sp.paymentStatus === 'Paid' && (
                          <button
                            type="button"
                            onClick={() => setReceiptModalPayment(sp)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold"
                          >
                            <ReceiptText className="w-3 h-3" />
                            View Receipt
                          </button>
                        )}
                        {sp.paymentStatus === 'Paid' && method !== 'Cash' && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Paid
                          </span>
                        )}
                        {!canManagePayments && sp.paymentStatus !== 'Paid' && (
                          <span className="text-[11px] text-slate-400">Finance Controlled</span>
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
  );

  const modalMethod: SalaryPaymentMethod =
    activePaymentModal?.payment.paymentMethod || 'Bank Transfer';

  return (
    <div className="space-y-5">
      {/* Header Summary + Company Bank Bar + 7-Section Navigation */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Landmark className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Salary Payments &amp; Bank Disbursement — {selectedMonth}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {canManagePayments
                ? 'Batch approved salaries, generate bank upload files, record manual UTR / Cash receipts, and reconcile confirmed payouts.'
                : 'Read-only payment visibility for HR & authorized viewers. Finance / Super Admin controls payment execution, bank files, and UTR confirmation.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManageCompanyBanks && (
              <>
                <select
                  value={selectedCompanyBank?.id || ''}
                  onChange={(e) => setSelectedCompanyBankId(e.target.value)}
                  aria-label="Select Company Disbursement Bank Account"
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200"
                >
                  {activeCompanyBanks.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.bankName} {maskAccountNumber(acc.accountNumber)}
                      {acc.isDefault ? ' (Default)' : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setCompanyBankModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  <Building2 className="w-3.5 h-3.5 text-emerald-600" />
                  Company Accounts ({companyBankAccounts.length})
                </button>
              </>
            )}
          </div>
        </div>

        {/* Compact KPI Strip */}
        {!isSelfServiceEmployee && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] uppercase text-slate-400 block">Ready to Pay</span>
              <div className="flex items-baseline justify-between mt-0.5">
                <strong className="text-sm font-mono text-slate-900 dark:text-white">
                  {kpis.readyCount}
                </strong>
                <span className="font-mono text-[11px] text-teal-600 dark:text-teal-400 font-semibold">
                  {formatINR(kpis.readyNet)}
                </span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] uppercase text-slate-400 block">Payment Batches</span>
              <div className="flex items-baseline justify-between mt-0.5">
                <strong className="text-sm font-mono text-indigo-600 dark:text-indigo-400">
                  {kpis.batchCount}
                </strong>
                <span className="text-[10px] text-slate-400">{selectedMonth}</span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] uppercase text-slate-400 block">In Progress</span>
              <div className="flex items-baseline justify-between mt-0.5">
                <strong className="text-sm font-mono text-amber-600 dark:text-amber-400">
                  {kpis.inFlightCount}
                </strong>
                <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400 font-semibold">
                  {formatINR(kpis.inFlightNet)}
                </span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60">
              <span className="text-[10px] uppercase text-emerald-700 dark:text-emerald-400 block">
                Confirmed Paid
              </span>
              <div className="flex items-baseline justify-between mt-0.5">
                <strong className="text-sm font-mono text-emerald-700 dark:text-emerald-300">
                  {kpis.paidCount}
                </strong>
                <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold">
                  {formatINR(kpis.paidNet)}
                </span>
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
              <span className="text-[10px] uppercase text-slate-400 block">Failed / Returned</span>
              <div className="flex items-baseline justify-between mt-0.5">
                <strong
                  className={`text-sm font-mono ${
                    kpis.issueCount > 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {kpis.issueCount}
                </strong>
                <span className="text-[10px] text-slate-400">Needs retry</span>
              </div>
            </div>
          </div>
        )}

        {/* 7-Section Sub-Tab Navigation */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
          {subTabs
            .filter((t) => !t.hidden)
            .map((tab) => {
              const active = activeSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSubTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors border ${
                    active
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {tab.icon}
                  {tab.label}
                  {typeof tab.count === 'number' && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
        </div>
      </div>

      {/* ============================================================
          SECTION 1: READY TO PAY (Approved & Locked Salaries -> Create Payment Batch)
         ============================================================ */}
      {activeSubTab === 'ready_to_pay' && !isSelfServiceEmployee && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-teal-600" />
                Ready to Pay Queue — {selectedMonth}
              </h4>
              <p className="text-xs text-slate-500 mt-0.5">
                Approved and locked monthly salaries awaiting payment batching. Bank Transfer requires{' '}
                <strong>Verified</strong> bank details in Employee 360.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={readySearch}
                  onChange={(e) => setReadySearch(e.target.value)}
                  placeholder="Search employee, branch..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <select
                value={readyMethodFilter}
                onChange={(e) => setReadyMethodFilter(e.target.value as 'all' | SalaryPaymentMethod)}
                aria-label="Filter Ready to Pay Method"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium"
              >
                <option value="all">All Methods</option>
                {SUPPORTED_SALARY_PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>

              {canManagePayments && (
                <button
                  type="button"
                  onClick={handleCreatePaymentBatch}
                  disabled={filteredReadyToPay.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold shadow-xs transition-colors"
                >
                  <Layers className="w-3.5 h-3.5" />
                  Create Payment Batch
                  {selectedPayrollIds.length > 0 ? ` (${selectedPayrollIds.length})` : ''}
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  {canManagePayments && (
                    <th className="px-3 py-2.5 w-8">
                      <input
                        type="checkbox"
                        checked={
                          filteredReadyToPay.length > 0 &&
                          selectedPayrollIds.length === filteredReadyToPay.length
                        }
                        onChange={handleSelectAllReady}
                        aria-label="Select all ready to pay employees"
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                    </th>
                  )}
                  <th className="px-3 py-2.5 font-semibold">Employee</th>
                  <th className="px-3 py-2.5 font-semibold">Branch &amp; Dept</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Gross</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Deductions</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Net Payable</th>
                  <th className="px-3 py-2.5 font-semibold">Payment Method</th>
                  <th className="px-3 py-2.5 font-semibold">Employee Bank (Employee 360)</th>
                  <th className="px-3 py-2.5 font-semibold">Bank Verification</th>
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredReadyToPay.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canManagePayments ? 10 : 9}
                      className="px-4 py-10 text-center text-slate-400"
                    >
                      No unbatched Ready to Pay salaries for {selectedMonth}. Approved salaries already batched appear in{' '}
                      <button
                        type="button"
                        onClick={() => setActiveSubTab('payment_batches')}
                        className="text-emerald-600 dark:text-emerald-400 font-semibold underline"
                      >
                        Payment Batches
                      </button>
                      .
                    </td>
                  </tr>
                ) : (
                  filteredReadyToPay.map((rec) => {
                    const emp = employeeById.get(rec.employeeId);
                    const bName = rec.branchName || getBranchNameById(rec.branchId || rec.branch);
                    const chosenMethod =
                      rowMethodOverride[rec.id] ||
                      resolveSalaryPaymentMethod(emp, rec.salaryPaymentMethod || 'Bank Transfer');
                    const bStatus = getEmpBankStatus(rec.employeeId, rec.bankVerificationStatus);
                    const bankBlocked = chosenMethod === 'Bank Transfer' && bStatus !== 'Verified';
                    const bankDisplay =
                      chosenMethod === 'Cash'
                        ? 'Cash Payment (N/A)'
                        : formatSafeBankSummary(
                            emp?.bankName || rec.bankName,
                            emp?.accountNumber,
                            rec.bankAccountMasked
                          );
                    return (
                      <tr
                        key={rec.id}
                        className={`hover:bg-slate-50 dark:hover:bg-slate-800/40 ${
                          bankBlocked ? 'bg-amber-50/30 dark:bg-amber-950/10' : ''
                        }`}
                      >
                        {canManagePayments && (
                          <td className="px-3 py-2.5">
                            <input
                              type="checkbox"
                              checked={selectedPayrollIds.includes(rec.id)}
                              onChange={() => togglePayrollSelection(rec.id)}
                              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                            />
                          </td>
                        )}
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {rec.employeeName}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {rec.employeeId} · {rec.designation}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="text-slate-700 dark:text-slate-200 font-medium">{bName}</div>
                          <div className="text-[10px] text-slate-400">{rec.department}</div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-right text-slate-700 dark:text-slate-300">
                          {formatINR(rec.grossEarnings)}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-right text-rose-600 dark:text-rose-400">
                          -{formatINR(rec.totalDeductions)}
                        </td>
                        <td className="px-3 py-2.5 font-mono font-bold text-right text-emerald-600 dark:text-emerald-400">
                          {formatINR(rec.netSalary)}
                        </td>
                        <td className="px-3 py-2.5">
                          {canManagePayments ? (
                            <select
                              value={chosenMethod}
                              onChange={(e) =>
                                setRowMethodOverride((prev) => ({
                                  ...prev,
                                  [rec.id]: e.target.value as SalaryPaymentMethod,
                                }))
                              }
                              className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-semibold text-slate-800 dark:text-slate-200"
                            >
                              {SUPPORTED_SALARY_PAYMENT_METHODS.map((m) => (
                                <option key={m} value={m}>
                                  {m}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="font-semibold text-slate-700 dark:text-slate-300">
                              {chosenMethod}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 font-mono">
                          <div className="text-slate-800 dark:text-slate-200">{bankDisplay}</div>
                          {chosenMethod !== 'Cash' && (emp?.ifscCode || rec.ifscCode) && (
                            <div className="text-[10px] text-slate-400">
                              IFSC: {emp?.ifscCode || rec.ifscCode}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {chosenMethod === 'Cash' ? (
                            <span className="text-[11px] text-slate-400">Not required</span>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <span
                                title={bankBlocked ? UNVERIFIED_BANK_MESSAGE : 'Verified in Employee 360'}
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${bankVerifyBadgeClass(
                                  bStatus
                                )}`}
                              >
                                {bStatus === 'Verified' ? (
                                  <ShieldCheck className="w-3 h-3" />
                                ) : (
                                  <ShieldAlert className="w-3 h-3" />
                                )}
                                {bStatus}
                              </span>
                              {bankBlocked && emp && onOpenEmployee360 && (
                                <button
                                  type="button"
                                  onClick={() => onOpenEmployee360(emp)}
                                  title={UNVERIFIED_BANK_MESSAGE}
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border border-amber-300 dark:border-amber-700 text-[10px] font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                                >
                                  Verify <ExternalLink className="w-2.5 h-2.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border-teal-200 dark:border-teal-800">
                            Ready to Pay
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============================================================
          SECTION 2: PAYMENT BATCHES (SAL-MMM-YYYY-NNN + Bank Payment File Generation)
         ============================================================ */}
      {activeSubTab === 'payment_batches' && !isSelfServiceEmployee && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-emerald-600" />
                  Salary Payment Batches
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Phase 1 (Manual Corporate Bank Portal Upload) · Architecture ready for Phase 2 Corporate Bank API integration. No bank credentials are stored in HRMS.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={batchMonthFilter}
                  onChange={(e) => setBatchMonthFilter(e.target.value)}
                  aria-label="Filter Batches by Month"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium"
                >
                  <option value="all">All Months</option>
                  {monthsList.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowAuditLogs((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <History className="w-3.5 h-3.5" />
                  {showAuditLogs ? 'Hide Audit Log' : `Audit Log (${paymentAuditLogs.length})`}
                </button>
              </div>
            </div>

            {visibleBatches.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                No payment batches found for {batchMonthFilter === 'all' ? 'any month' : batchMonthFilter}. Go to{' '}
                <button
                  type="button"
                  onClick={() => setActiveSubTab('ready_to_pay')}
                  className="text-emerald-600 dark:text-emerald-400 font-semibold underline"
                >
                  Ready to Pay
                </button>{' '}
                to create a new salary payment batch.
              </div>
            ) : (
              <div className="space-y-3">
                {visibleBatches.map((batch) => {
                  const batchPays = getBatchPayments(batch.id);
                  const isExpanded = expandedBatchId === batch.id;
                  const paidCount = batchPays.filter((p) => p.paymentStatus === 'Paid').length;
                  const selectedFmt: BankPaymentFileFormat =
                    batchFormatById[batch.id] || batch.bankFileFormat || 'GENERIC_NEFT_CSV';

                  return (
                    <div
                      key={batch.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 overflow-hidden"
                    >
                      <div className="p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setExpandedBatchId(isExpanded ? null : batch.id)}
                              className="inline-flex items-center gap-1 font-mono font-bold text-sm text-indigo-700 dark:text-indigo-300 hover:underline"
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4" />
                              ) : (
                                <ChevronRight className="w-4 h-4" />
                              )}
                              {batch.id}
                            </button>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${batchBadgeClass(
                                batch.status
                              )}`}
                            >
                              {batch.status}
                            </span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                              {batch.paymentMethod}
                            </span>
                            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                              {batch.payPeriod}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span>
                              Company Bank:{' '}
                              <strong className="text-slate-700 dark:text-slate-200">
                                {batch.companyBankName || 'Cash Counter'}{' '}
                                {batch.companyAccountMasked || ''}
                              </strong>
                            </span>
                            <span>
                              Employees: <strong className="font-mono">{batchPays.length}</strong> (Paid:{' '}
                              <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                                {paidCount}
                              </strong>
                              )
                            </span>
                            <span>
                              Gross: <strong className="font-mono">{formatINR(batch.totalGross)}</strong>
                            </span>
                            <span>
                              Net Payable:{' '}
                              <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                                {formatINR(batch.totalNetPayable)}
                              </strong>
                            </span>
                            {batch.bankFileName && (
                              <span className="text-teal-700 dark:text-teal-300 font-mono">
                                File: {batch.bankFileName}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {canExportBankFile && batch.paymentMethod === 'Bank Transfer' && (
                            <>
                              <select
                                value={selectedFmt}
                                onChange={(e) =>
                                  setBatchFormatById((prev) => ({
                                    ...prev,
                                    [batch.id]: e.target.value as BankPaymentFileFormat,
                                  }))
                                }
                                aria-label="Select Bank Payment File Format"
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-200"
                              >
                                {BANK_FILE_FORMATS.map((f) => (
                                  <option key={f.id} value={f.id}>
                                    {f.label}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() => handleGenerateBankFileForBatch(batch)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 text-[11px] font-semibold"
                              >
                                <Download className="w-3.5 h-3.5" />
                                Generate Bank File
                              </button>
                            </>
                          )}

                          {canManagePayments &&
                            batch.paymentMethod === 'Bank Transfer' &&
                            ['Prepared', 'Bank File Generated'].includes(batch.status) && (
                              <button
                                type="button"
                                onClick={() => submitPaymentBatchToBank(batch.id, actorLabel)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold"
                              >
                                <Send className="w-3.5 h-3.5" />
                                Mark Sent to Bank
                              </button>
                            )}

                          {batch.paymentMethod === 'Bank Transfer' && (
                            <button
                              type="button"
                              onClick={() => {
                                setReconBatchId(batch.id);
                                setActiveSubTab('reconciliation');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                            >
                              <ClipboardCheck className="w-3.5 h-3.5" />
                              Reconcile Batch
                            </button>
                          )}

                          {canExportReports && (
                            <button
                              type="button"
                              onClick={() => handleExportBatchExcel(batch)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-semibold"
                            >
                              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                              Export Details
                            </button>
                          )}
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-x-auto">
                          <table className="w-full text-left text-xs whitespace-nowrap">
                            <thead>
                              <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                                <th className="px-3.5 py-2 font-semibold">Employee</th>
                                <th className="px-3.5 py-2 font-semibold">Branch</th>
                                <th className="px-3.5 py-2 font-semibold text-right">Net Payable</th>
                                <th className="px-3.5 py-2 font-semibold">Bank / Account</th>
                                <th className="px-3.5 py-2 font-semibold">UTR / Ref / Receipt</th>
                                <th className="px-3.5 py-2 font-semibold">Status</th>
                                <th className="px-3.5 py-2 font-semibold text-right">Action</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                              {batchPays.map((sp) => (
                                <tr key={sp.id}>
                                  <td className="px-3.5 py-2 font-semibold text-slate-900 dark:text-white">
                                    {sp.employeeName}{' '}
                                    <span className="font-mono font-normal text-slate-400">
                                      ({sp.employeeId})
                                    </span>
                                  </td>
                                  <td className="px-3.5 py-2 text-slate-600 dark:text-slate-300">
                                    {sp.branchName || getBranchNameById(sp.branchId || sp.branch)}
                                  </td>
                                  <td className="px-3.5 py-2 font-mono font-bold text-right text-emerald-600 dark:text-emerald-400">
                                    {formatINR(sp.netPayable)}
                                  </td>
                                  <td className="px-3.5 py-2 font-mono text-slate-600 dark:text-slate-300">
                                    {sp.paymentMethod === 'Cash'
                                      ? 'Cash'
                                      : `${sp.bankName} · ${sp.maskedAccountNumber}`}
                                  </td>
                                  <td className="px-3.5 py-2 font-mono text-slate-800 dark:text-slate-200">
                                    {sp.paymentMethod === 'Cash'
                                      ? sp.receiptNumber || '—'
                                      : sp.paymentMethod === 'Cheque'
                                      ? sp.chequeNumber
                                        ? `CHQ-${sp.chequeNumber}`
                                        : '—'
                                      : sp.utrNumber || '—'}
                                  </td>
                                  <td className="px-3.5 py-2">
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${statusBadgeClass(
                                        sp.paymentStatus
                                      )}`}
                                    >
                                      {sp.paymentStatus}
                                    </span>
                                  </td>
                                  <td className="px-3.5 py-2 text-right">
                                    {canManagePayments && sp.paymentStatus !== 'Paid' ? (
                                      <button
                                        type="button"
                                        onClick={() => openPaymentModal('paid', sp)}
                                        className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                                      >
                                        Confirm Paid
                                      </button>
                                    ) : sp.paymentStatus === 'Paid' ? (
                                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold text-[11px]">
                                        Paid
                                      </span>
                                    ) : (
                                      <span className="text-slate-400 text-[11px]">Read-only</span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {showAuditLogs && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Salary Payment Audit Trail ({paymentAuditLogs.length})
                </h4>
                <button
                  type="button"
                  onClick={() => setShowAuditLogs(false)}
                  className="text-xs text-slate-400 hover:text-slate-600"
                >
                  Close
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                      <th className="pb-2 font-semibold">Timestamp</th>
                      <th className="pb-2 font-semibold">User</th>
                      <th className="pb-2 font-semibold">Action</th>
                      <th className="pb-2 font-semibold">Batch / Employee</th>
                      <th className="pb-2 font-semibold">Status Change</th>
                      <th className="pb-2 font-semibold">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {paymentAuditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-400">
                          No payment audit entries recorded yet.
                        </td>
                      </tr>
                    ) : (
                      paymentAuditLogs.map((log) => (
                        <tr key={log.id}>
                          <td className="py-2 font-mono text-[11px] text-slate-500">
                            {log.timestamp.slice(0, 19).replace('T', ' ')}
                          </td>
                          <td className="py-2 font-semibold text-slate-800 dark:text-slate-200">
                            {log.actor}
                          </td>
                          <td className="py-2">
                            <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-700 dark:text-slate-200">
                              {log.action}
                            </span>
                          </td>
                          <td className="py-2 font-mono text-[11px] text-indigo-700 dark:text-indigo-300">
                            {log.paymentBatchId || log.employeeName || log.monthYear}
                          </td>
                          <td className="py-2 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                            {log.previousStatus && log.newStatus
                              ? `${log.previousStatus} → ${log.newStatus}`
                              : log.newStatus || '—'}
                          </td>
                          <td className="py-2 text-slate-500 max-w-sm truncate" title={log.remarks}>
                            {log.remarks}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================
          SECTION 3: BANK TRANSFERS
         ============================================================ */}
      {activeSubTab === 'bank_transfers' &&
        !isSelfServiceEmployee &&
        renderMethodQueueTable(
          'Bank Transfers (NEFT / IMPS / RTGS)',
          'Track prepared bank transfers, record manual bank-issued UTR numbers, confirm Paid status, or handle Failed / Returned payouts.',
          bankTransferQueue,
          'Bank Transfer'
        )}

      {/* ============================================================
          SECTION 4: CASH PAYMENTS
         ============================================================ */}
      {activeSubTab === 'cash_payments' &&
        !isSelfServiceEmployee &&
        renderMethodQueueTable(
          'Cash Salary Payments',
          'Record physical cash handover, employee receipt acknowledgement, and cash receipt numbers before confirming Paid.',
          cashPaymentQueue,
          'Cash'
        )}

      {/* ============================================================
          SECTION 5: CHEQUE PAYMENTS
         ============================================================ */}
      {activeSubTab === 'cheque_payments' &&
        !isSelfServiceEmployee &&
        renderMethodQueueTable(
          'Cheque Salary Payments',
          'Record cheque number, cheque date, and issuing bank details, then confirm clearance or handle bounced/returned cheques.',
          chequePaymentQueue,
          'Cheque'
        )}

      {/* ============================================================
          SECTION 6: PAYMENT HISTORY (Full Multi-Filter Ledger + Excel Export)
         ============================================================ */}
      {activeSubTab === 'payment_history' && (
        <SalaryPaymentHistoryPanel
          monthsList={monthsList}
          globalBranchFilter={branchFilter}
          defaultMonth={selectedMonth}
        />
      )}

      {/* ============================================================
          SECTION 7: RECONCILIATION (UTR Import / Matching / Confirmation)
         ============================================================ */}
      {activeSubTab === 'reconciliation' && !isSelfServiceEmployee && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <ClipboardCheck className="w-4 h-4 text-emerald-600" />
                  Bank Payment Reconciliation
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Match bank statement UTRs against prepared salary batches. Failed or Returned payments are never marked Paid.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={reconBatchId}
                  onChange={(e) => setReconBatchId(e.target.value)}
                  aria-label="Select Payment Batch for Reconciliation"
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold"
                >
                  <option value="all">All Batches ({queueMonth})</option>
                  {paymentBatches
                    .filter((b) => b.paymentMethod === 'Bank Transfer')
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.id} — {b.payPeriod} ({b.status})
                      </option>
                    ))}
                </select>
                {canManagePayments && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowBulkPaste((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Import Bank UTR CSV
                    </button>
                    <button
                      type="button"
                      onClick={handleApplyReconciliation}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold"
                    >
                      Apply Reconciliation
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmAllMatchedPaid}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Confirm Matched as Paid
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Reconciliation Status Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
                <span className="text-[10px] uppercase text-emerald-700 dark:text-emerald-400 block">
                  Paid
                </span>
                <strong className="text-sm font-mono text-emerald-700 dark:text-emerald-300">
                  {reconMetrics.paid}
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800">
                <span className="text-[10px] uppercase text-teal-700 dark:text-teal-400 block">
                  UTR Matched
                </span>
                <strong className="text-sm font-mono text-teal-700 dark:text-teal-300">
                  {reconMetrics.matched}
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800">
                <span className="text-[10px] uppercase text-amber-700 dark:text-amber-400 block">
                  Pending / Processing
                </span>
                <strong className="text-sm font-mono text-amber-700 dark:text-amber-300">
                  {reconMetrics.pending}
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800">
                <span className="text-[10px] uppercase text-rose-700 dark:text-rose-400 block">
                  Failed
                </span>
                <strong className="text-sm font-mono text-rose-700 dark:text-rose-300">
                  {reconMetrics.failed}
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-rose-50/40 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800">
                <span className="text-[10px] uppercase text-rose-700 dark:text-rose-400 block">
                  Returned
                </span>
                <strong className="text-sm font-mono text-rose-700 dark:text-rose-300">
                  {reconMetrics.returned}
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                <span className="text-[10px] uppercase text-slate-500 block">Unmatched</span>
                <strong className="text-sm font-mono text-slate-900 dark:text-white">
                  {reconMetrics.unmatched}
                </strong>
              </div>
            </div>

            {showBulkPaste && canManagePayments && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5 text-xs">
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  Paste Bank Statement / UTR Confirmation Rows (CSV format: EmployeeID, UTR, Status [Matched/Failed/Returned], BankRef, Remarks)
                </div>
                <textarea
                  rows={4}
                  value={reconPasteText}
                  onChange={(e) => setReconPasteText(e.target.value)}
                  placeholder={`EMP-1001,HDFC2026112700001,Matched,CORP001,Credited\nEMP-1002,,Returned,RET002,Account frozen`}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-slate-900 dark:text-white"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowBulkPaste(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleParseBulkReconPaste}
                    className="px-3.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 font-semibold"
                  >
                    Match Pasted Rows
                  </button>
                </div>
              </div>
            )}

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl">
              <table className="w-full text-left text-xs whitespace-nowrap">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="px-3 py-2.5 font-semibold">Batch &amp; Employee</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Net Payable</th>
                    <th className="px-3 py-2.5 font-semibold">Bank Account</th>
                    <th className="px-3 py-2.5 font-semibold">Current Status</th>
                    <th className="px-3 py-2.5 font-semibold">Reconciliation Result</th>
                    <th className="px-3 py-2.5 font-semibold">Bank UTR Number</th>
                    <th className="px-3 py-2.5 font-semibold">Bank Ref / Remarks</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {reconPayments.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-4 py-10 text-center text-slate-400">
                        No Bank Transfer payment records found for reconciliation.
                      </td>
                    </tr>
                  ) : (
                    reconPayments.map((sp) => {
                      const draft = getReconDraft(sp);
                      const isLockedPaid = sp.paymentStatus === 'Paid';
                      return (
                        <tr key={sp.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {sp.employeeName}{' '}
                              <span className="font-mono font-normal text-slate-400">
                                ({sp.employeeId})
                              </span>
                            </div>
                            <div className="text-[10px] font-mono text-indigo-700 dark:text-indigo-300">
                              {sp.paymentBatchId || sp.id} · {sp.payPeriod}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 font-mono font-bold text-right text-emerald-600 dark:text-emerald-400">
                            {formatINR(sp.netPayable)}
                          </td>
                          <td className="px-3 py-2.5 font-mono text-slate-600 dark:text-slate-300">
                            <div>{sp.bankName}</div>
                            <div className="text-[10px] text-slate-400">
                              {sp.maskedAccountNumber} · {sp.ifscCode}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${statusBadgeClass(
                                sp.paymentStatus
                              )}`}
                            >
                              {sp.paymentStatus}
                            </span>
                          </td>
                          <td className="px-3 py-2.5">
                            {isLockedPaid || !canManagePayments ? (
                              <span className="font-semibold text-slate-600 dark:text-slate-300">
                                {sp.reconciliationStatus || (isLockedPaid ? 'Matched' : 'Pending')}
                              </span>
                            ) : (
                              <select
                                value={draft.status}
                                onChange={(e) =>
                                  updateReconDraft(sp.id, sp, {
                                    status: e.target.value as PaymentReconciliationStatus,
                                  })
                                }
                                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-semibold text-slate-800 dark:text-slate-200"
                              >
                                <option value="Unreconciled">Unreconciled</option>
                                <option value="Matched">Matched (UTR Valid)</option>
                                <option value="Failed">Failed</option>
                                <option value="Returned">Returned</option>
                                <option value="Unmatched">Unmatched</option>
                              </select>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            {isLockedPaid || !canManagePayments ? (
                              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                                {sp.utrNumber || '—'}
                              </span>
                            ) : (
                              <input
                                type="text"
                                value={draft.utrNumber}
                                onChange={(e) =>
                                  updateReconDraft(sp.id, sp, {
                                    utrNumber: e.target.value.toUpperCase(),
                                  })
                                }
                                placeholder="Enter Bank UTR"
                                className="w-40 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-[11px] uppercase text-slate-900 dark:text-white"
                              />
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            {isLockedPaid || !canManagePayments ? (
                              <span className="text-slate-500 text-[11px]">
                                {sp.bankReference || sp.returnReason || sp.failureReason || '—'}
                              </span>
                            ) : (
                              <input
                                type="text"
                                value={draft.remarks}
                                onChange={(e) =>
                                  updateReconDraft(sp.id, sp, { remarks: e.target.value })
                                }
                                placeholder="Reason / bank note"
                                className="w-40 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] text-slate-900 dark:text-white"
                              />
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            {isLockedPaid ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Confirmed
                              </span>
                            ) : canManagePayments && sp.paymentStatus === 'UTR Recorded' ? (
                              <button
                                type="button"
                                onClick={() => openPaymentModal('paid', sp)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                              >
                                Confirm Paid
                              </button>
                            ) : canManagePayments &&
                              ['Failed', 'Returned'].includes(sp.paymentStatus) ? (
                              <button
                                type="button"
                                onClick={() => retryFailedSalaryPayment(sp.id, actorLabel)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-semibold"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Retry
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">—</span>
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
        </div>
      )}

      {/* ============================================================
          SUB-TAB 8: THIRD-PARTY VENDOR PAYMENTS (Finance / Super Admin Only)
         ============================================================ */}
      {activeSubTab === 'third_party' &&
        !isSelfServiceEmployee &&
        canManagePayments &&
        can('third_party_workforce', 'view') && (
          <ThirdPartyPaymentsPanel
            selectedPayrollMonthLabel={selectedMonth}
            globalBranchFilter={branchFilter as BranchLocation}
          />
        )}

      {/* ============================================================
          METHOD-AWARE PAYMENT CONFIRMATION / RECORD / FAILED / RETURNED MODAL
         ============================================================ */}
      {activePaymentModal && canManagePayments && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden text-xs">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <div className="flex items-center gap-2">
                {activePaymentModal.mode === 'failed' || activePaymentModal.mode === 'returned' ? (
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                ) : modalMethod === 'Cash' ? (
                  <Banknote className="w-4 h-4 text-emerald-600" />
                ) : (
                  <CreditCard className="w-4 h-4 text-emerald-600" />
                )}
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                  {activePaymentModal.mode === 'failed'
                    ? 'Mark Salary Payment Failed'
                    : activePaymentModal.mode === 'returned'
                    ? 'Mark Bank Transfer Returned'
                    : modalMethod === 'Cash'
                    ? activePaymentModal.mode === 'paid'
                      ? 'Confirm Cash Salary Paid & Acknowledgement'
                      : 'Record Cash Salary Handover Details'
                    : modalMethod === 'Cheque'
                    ? activePaymentModal.mode === 'paid'
                      ? 'Confirm Cheque Salary Paid'
                      : 'Record Cheque Details'
                    : activePaymentModal.mode === 'paid'
                    ? 'Confirm Bank Transfer Paid & Enter UTR'
                    : 'Record Bank Payment Details & UTR'}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setActivePaymentModal(null)}
                className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleModalSubmit} className="p-5 space-y-4">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1 font-mono">
                <div className="font-sans font-bold text-slate-900 dark:text-white">
                  {activePaymentModal.payment.employeeName} ({activePaymentModal.payment.employeeId})
                </div>
                <div className="text-[11px] text-slate-500">
                  {activePaymentModal.payment.payPeriod} · Batch:{' '}
                  <strong>{activePaymentModal.payment.paymentBatchId || '—'}</strong> · Net:{' '}
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    {formatINR(activePaymentModal.payment.netPayable)}
                  </strong>
                </div>
                <div className="text-[11px] text-slate-500">
                  Method: <strong>{modalMethod}</strong>
                  {modalMethod !== 'Cash' && (
                    <>
                      {' '}
                      · {activePaymentModal.payment.bankName} (
                      {activePaymentModal.payment.maskedAccountNumber})
                    </>
                  )}
                </div>
              </div>

              {activePaymentModal.mode !== 'failed' &&
                activePaymentModal.mode !== 'returned' &&
                modalMethod === 'Bank Transfer' && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          UTR / Transaction ID{' '}
                          {activePaymentModal.mode === 'paid' && <span className="text-rose-500">*</span>}
                        </label>
                        <input
                          type="text"
                          required={activePaymentModal.mode === 'paid'}
                          value={modalUtr}
                          onChange={(e) => setModalUtr(e.target.value.toUpperCase())}
                          placeholder="e.g. HDFC2026112700123"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono uppercase"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Bank Reference (Optional)
                        </label>
                        <input
                          type="text"
                          value={modalBankRef}
                          onChange={(e) => setModalBankRef(e.target.value.toUpperCase())}
                          placeholder="e.g. CORP-REF-001"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono uppercase"
                        />
                      </div>
                    </div>
                    <p className="text-[10px] text-slate-400 -mt-2">
                      Enter the exact bank-issued UTR manually. Duplicate UTR numbers are blocked.
                    </p>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Payment Date *
                        </label>
                        <input
                          type="date"
                          required
                          value={modalPaymentDate}
                          onChange={(e) => setModalPaymentDate(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Transfer Mode *
                        </label>
                        <select
                          value={modalPaymentMode}
                          onChange={(e) => setModalPaymentMode(e.target.value as PaymentMode)}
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
                  </>
                )}

              {activePaymentModal.mode !== 'failed' &&
                activePaymentModal.mode !== 'returned' &&
                modalMethod === 'Cash' && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Receipt Number{' '}
                          {activePaymentModal.mode === 'paid' && <span className="text-rose-500">*</span>}
                        </label>
                        <input
                          type="text"
                          required={activePaymentModal.mode === 'paid'}
                          value={modalReceiptNumber}
                          onChange={(e) => setModalReceiptNumber(e.target.value.toUpperCase())}
                          placeholder="e.g. CASH-2026-00321"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono uppercase"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Cash Payment Date *
                        </label>
                        <input
                          type="date"
                          required
                          value={modalPaymentDate}
                          onChange={(e) => setModalPaymentDate(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Paid By *
                        </label>
                        <input
                          type="text"
                          required
                          value={modalPaidBy}
                          onChange={(e) => setModalPaidBy(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Received By *
                        </label>
                        <input
                          type="text"
                          required
                          value={modalReceivedBy}
                          onChange={(e) => setModalReceivedBy(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="flex items-start gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          required={activePaymentModal.mode === 'paid'}
                          checked={modalCashHandedOver}
                          onChange={(e) => setModalCashHandedOver(e.target.checked)}
                          className="mt-0.5 rounded border-slate-400 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span className="text-[11px] text-slate-800 dark:text-slate-200">
                          <strong>Cash Handed Over</strong> — Physical cash amount has been counted and handed over to the employee.
                        </span>
                      </label>

                      <label className="flex items-start gap-2 p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 cursor-pointer">
                        <input
                          type="checkbox"
                          required={activePaymentModal.mode === 'paid'}
                          checked={modalEmpAck}
                          onChange={(e) => setModalEmpAck(e.target.checked)}
                          className="mt-0.5 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span className="text-[11px] text-emerald-900 dark:text-emerald-200">
                          <strong>Employee Acknowledged</strong> — Employee verified receipt of cash salary and signed voucher.
                        </span>
                      </label>
                    </div>
                  </>
                )}

              {activePaymentModal.mode !== 'failed' &&
                activePaymentModal.mode !== 'returned' &&
                modalMethod === 'Cheque' && (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Cheque Number{' '}
                          {activePaymentModal.mode === 'paid' && <span className="text-rose-500">*</span>}
                        </label>
                        <input
                          type="text"
                          required={activePaymentModal.mode === 'paid'}
                          value={modalChequeNumber}
                          onChange={(e) => setModalChequeNumber(e.target.value)}
                          placeholder="e.g. 458912"
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Cheque Date *
                        </label>
                        <input
                          type="date"
                          required
                          value={modalChequeDate}
                          onChange={(e) => {
                            setModalChequeDate(e.target.value);
                            setModalPaymentDate(e.target.value);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Issuing Bank Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={modalChequeBankName}
                        onChange={(e) => setModalChequeBankName(e.target.value)}
                        placeholder="e.g. HDFC Bank Ltd"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                      />
                    </div>
                  </>
                )}

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {activePaymentModal.mode === 'failed'
                    ? 'Failure Reason *'
                    : activePaymentModal.mode === 'returned'
                    ? 'Bank Return Reason *'
                    : 'Remarks'}
                </label>
                <textarea
                  rows={2}
                  required={
                    activePaymentModal.mode === 'failed' || activePaymentModal.mode === 'returned'
                  }
                  value={modalRemarks}
                  onChange={(e) => setModalRemarks(e.target.value)}
                  placeholder={
                    activePaymentModal.mode === 'failed'
                      ? 'e.g. IFSC mismatch / insufficient balance'
                      : activePaymentModal.mode === 'returned'
                      ? 'e.g. Beneficiary account closed / dormant'
                      : 'Disbursement remarks...'
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setActivePaymentModal(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`px-4 py-2 rounded-lg text-white font-semibold ${
                    activePaymentModal.mode === 'failed' || activePaymentModal.mode === 'returned'
                      ? 'bg-rose-600 hover:bg-rose-500'
                      : 'bg-emerald-600 hover:bg-emerald-500'
                  }`}
                >
                  {activePaymentModal.mode === 'paid'
                    ? 'Confirm Paid & Lock'
                    : activePaymentModal.mode === 'record'
                    ? 'Save Payment Details'
                    : activePaymentModal.mode === 'returned'
                    ? 'Mark Returned'
                    : 'Mark Failed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================
          MANAGE COMPANY BANK ACCOUNTS MODAL (Finance / Super Admin Only)
         ============================================================ */}
      {companyBankModalOpen && canManageCompanyBanks && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Landmark className="w-4 h-4 text-emerald-600" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Company Disbursement Bank Accounts
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCompanyBankModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-5 text-xs">
              <div className="space-y-2">
                {companyBankAccounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                        {acc.accountTitle}
                        {acc.isDefault && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                            <Star className="w-2.5 h-2.5" />
                            Default Salary Account
                          </span>
                        )}
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                            acc.status === 'Active'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {acc.status}
                        </span>
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                        {acc.bankName} · {maskAccountNumber(acc.accountNumber)} · IFSC: {acc.ifscCode}{' '}
                        · {acc.accountType}
                      </div>
                      {acc.accountHolderName && (
                        <div className="text-[10px] text-slate-400">
                          Holder: {acc.accountHolderName} {acc.branchName ? `· ${acc.branchName}` : ''}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {!acc.isDefault && acc.status === 'Active' && (
                        <button
                          type="button"
                          onClick={() => updateCompanyBankAccount(acc.id, { isDefault: true }, actorLabel)}
                          className="px-2.5 py-1 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-[11px] font-semibold"
                        >
                          Set Default
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleCompanyBankAccountStatus(acc.id, actorLabel)}
                        className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        {acc.status === 'Active' ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <form
                onSubmit={handleAddCompanyBank}
                className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Plus className="w-3.5 h-3.5 text-emerald-600" />
                  Add Company Salary Bank Account
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={newBankTitle}
                    onChange={(e) => setNewBankTitle(e.target.value)}
                    placeholder="Account Title (e.g. ZKC INDIA — Payroll Account)"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    required
                    value={newBankHolder}
                    onChange={(e) => setNewBankHolder(e.target.value)}
                    placeholder="Account Holder Name"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    required
                    value={newBankName}
                    onChange={(e) => setNewBankName(e.target.value)}
                    placeholder="Bank Name (e.g. HDFC Bank, SBI)"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    required
                    value={newBankAccNo}
                    onChange={(e) => setNewBankAccNo(e.target.value)}
                    placeholder="Account Number"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                  <input
                    type="text"
                    required
                    value={newBankIfsc}
                    onChange={(e) => setNewBankIfsc(e.target.value.toUpperCase())}
                    placeholder="IFSC Code (e.g. HDFC0000142)"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono uppercase"
                  />
                  <input
                    type="text"
                    value={newBankBranch}
                    onChange={(e) => setNewBankBranch(e.target.value)}
                    placeholder="Branch Name"
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                  <select
                    value={newBankType}
                    onChange={(e) =>
                      setNewBankType(
                        e.target.value as
                          | 'Current Account'
                          | 'Payroll Escrow Account'
                          | 'Corporate Salary Account'
                      )
                    }
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Corporate Salary Account">Corporate Salary Account</option>
                    <option value="Current Account">Current Account</option>
                    <option value="Payroll Escrow Account">Payroll Escrow Account</option>
                  </select>
                  <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newBankDefault}
                      onChange={(e) => setNewBankDefault(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      Set as Default Salary Account
                    </span>
                  </label>
                </div>
                <p className="text-[10px] text-slate-400">
                  Only bank metadata (account title, bank, account number, IFSC) is stored for payment file preparation. Never enter internet banking passwords, PINs, or API secrets.
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCompanyBankModalOpen(false)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                  >
                    Add Account
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      <CashSalaryReceiptModal
        payment={receiptModalPayment}
        onClose={() => setReceiptModalPayment(null)}
      />
    </div>
  );
};
