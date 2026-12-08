import {
  BankPaymentFileFormat,
  CompanyBankAccount,
  Employee,
  PaymentBatch,
  SalaryPaymentRecord,
} from '../types/hrms';
import { getBranchNameById } from './branchMaster';
import { maskAccountNumber } from './payrollEngine';

/**
 * Phase 1 / Phase 2 Bank Payment Integration Service Layer.
 *
 * Phase 1 (Active): HRMS -> Bank Upload File -> Corporate Bank Portal -> UTR Import/Entry -> Reconciliation -> Paid
 * Phase 2 (Ready):  HRMS -> Bank Integration Layer -> Bank API -> Bank Response / UTR -> HRMS
 *
 * SECURITY:
 * - Never stores bank login credentials or API secrets in frontend/localStorage.
 * - Never fabricates fake UTRs or pretends funds were transferred.
 */

export interface BankFileFormatOption {
  id: BankPaymentFileFormat;
  label: string;
  bankLabel: string;
  description: string;
}

export const BANK_FILE_FORMATS: BankFileFormatOption[] = [
  {
    id: 'GENERIC_NEFT_CSV',
    label: 'Standard Corporate NEFT / RTGS CSV',
    bankLabel: 'Universal / Multi-Bank',
    description: 'Standard columns: Employee ID, Name, Account #, IFSC, Amount, Reference, Batch ID, Payroll Month.',
  },
  {
    id: 'HDFC_CORPORATE_CSV',
    label: 'HDFC Bank Corporate ENet Bulk CSV',
    bankLabel: 'HDFC Bank',
    description: 'HDFC Corporate Bulk Salary format with Transaction Type (N/R/I), Beneficiary Code, IFSC & Debit Account.',
  },
  {
    id: 'ICICI_CORP_CSV',
    label: 'ICICI Bank CIB Corporate Bulk CSV',
    bankLabel: 'ICICI Bank',
    description: 'ICICI Corporate Internet Banking salary upload format with Payment Mode, Debit Account & Narrative.',
  },
  {
    id: 'SBI_CMP_CSV',
    label: 'SBI Corporate CMP Bulk Salary CSV',
    bankLabel: 'State Bank of India',
    description: 'SBI Cash Management Product (CMP) bulk disbursement template with Branch & Batch Reference.',
  },
  {
    id: 'AXIS_BULK_CSV',
    label: 'Axis Bank Corporate Bulk Payout CSV',
    bankLabel: 'Axis Bank',
    description: 'Axis Corporate salary transfer template with Beneficiary IFSC, Account & Payment Reference.',
  },
];

export interface BankIntegrationProvider {
  readonly mode: 'MANUAL_FILE_PORTAL' | 'BANK_API';
  readonly providerName: string;
  readonly supportedFormats: BankFileFormatOption[];
  generatePaymentFile: (params: {
    batch?: PaymentBatch | null;
    payments: SalaryPaymentRecord[];
    employees: Employee[];
    format: BankPaymentFileFormat;
    includeFullAccountNumber: boolean;
    companyBankAccount?: CompanyBankAccount | null;
    monthLabel: string;
  }) => { filename: string; csvContent: string; count: number; totalAmount: number } | null;
}

function sanitizeFilenamePart(val: string): string {
  return val
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function csvEscape(val: string | number | undefined | null): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Generates a canonical, human-readable Payment Batch ID such as:
 * SAL-NOV-2026-001, SAL-MAR-2027-001
 */
export function generatePaymentBatchId(
  payPeriod: string,
  existingBatches: PaymentBatch[]
): string {
  const parts = payPeriod.trim().split(/\s+/);
  const monthToken = (parts[0] || 'PAY').slice(0, 3).toUpperCase();
  const yearToken = (parts[1] || String(new Date().getFullYear())).slice(0, 4);
  const prefix = `SAL-${monthToken}-${yearToken}-`;

  let maxSeq = 0;
  existingBatches.forEach((b) => {
    if (b.id.startsWith(prefix)) {
      const seq = Number(b.id.slice(prefix.length));
      if (!Number.isNaN(seq) && seq > maxSeq) maxSeq = seq;
    }
  });

  return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

export const phase1ManualBankProvider: BankIntegrationProvider = {
  mode: 'MANUAL_FILE_PORTAL',
  providerName: 'Phase 1 — Corporate Bank File Upload (Portal Execution)',
  supportedFormats: BANK_FILE_FORMATS,
  generatePaymentFile({
    batch,
    payments,
    employees,
    format,
    includeFullAccountNumber,
    companyBankAccount,
    monthLabel,
  }) {
    const employeeMap = new Map(employees.map((e) => [e.id, e]));
    const eligible = payments.filter((sp) => {
      const method = sp.paymentMethod || (sp.paymentMode === 'Cheque' ? 'Cheque' : 'Bank Transfer');
      return (
        method === 'Bank Transfer' &&
        ['Pending', 'Prepared', 'Approved', 'Processing', 'UTR Recorded'].includes(sp.paymentStatus)
      );
    });

    if (eligible.length === 0) return null;

    const companyAcc = companyBankAccount
      ? includeFullAccountNumber
        ? companyBankAccount.accountNumber
        : maskAccountNumber(companyBankAccount.accountNumber)
      : batch?.companyAccountMasked || 'COMPANY-SALARY-ACCT';
    const companyBank = companyBankAccount?.bankName || batch?.companyBankName || 'Company Bank';
    const companyIfsc = companyBankAccount?.ifscCode || batch?.companyIfsc || '—';

    let headers: string[];
    let rows: string[];

    if (format === 'HDFC_CORPORATE_CSV') {
      headers = [
        'Transaction Type',
        'Beneficiary Code',
        'Beneficiary Account Number',
        'Instrument Amount',
        'Beneficiary Name',
        'Beneficiary IFSC',
        'Beneficiary Bank',
        'Debit Account Number',
        'Payment Batch ID',
        'Payment Reference',
        'Payroll Month',
        'Branch',
      ];
      rows = eligible.map((sp) => {
        const emp = employeeMap.get(sp.employeeId);
        const acc =
          includeFullAccountNumber && emp?.accountNumber
            ? emp.accountNumber
            : sp.maskedAccountNumber;
        const txnType = sp.paymentMode === 'RTGS' ? 'R' : sp.paymentMode === 'IMPS' ? 'I' : 'N';
        return [
          txnType,
          sp.employeeId,
          acc,
          sp.netPayable,
          sp.accountHolderName || sp.employeeName,
          sp.ifscCode,
          sp.bankName,
          companyAcc,
          sp.paymentBatchId || batch?.id || '—',
          sp.id,
          sp.payPeriod,
          sp.branchName || getBranchNameById(sp.branchId || sp.branch),
        ]
          .map(csvEscape)
          .join(',');
      });
    } else if (format === 'ICICI_CORP_CSV') {
      headers = [
        'Debit Account No',
        'Beneficiary Name',
        'Beneficiary Account No',
        'IFSC Code',
        'Amount',
        'Payment Mode',
        'Employee ID',
        'Payment Batch ID',
        'Payment Reference',
        'Payroll Month',
        'Narrative',
      ];
      rows = eligible.map((sp) => {
        const emp = employeeMap.get(sp.employeeId);
        const acc =
          includeFullAccountNumber && emp?.accountNumber
            ? emp.accountNumber
            : sp.maskedAccountNumber;
        return [
          companyAcc,
          sp.accountHolderName || sp.employeeName,
          acc,
          sp.ifscCode,
          sp.netPayable,
          sp.paymentMode || 'NEFT',
          sp.employeeId,
          sp.paymentBatchId || batch?.id || '—',
          sp.id,
          sp.payPeriod,
          `SALARY ${sp.payPeriod} ${sp.employeeId}`,
        ]
          .map(csvEscape)
          .join(',');
      });
    } else if (format === 'SBI_CMP_CSV' || format === 'AXIS_BULK_CSV') {
      headers = [
        'Payment Batch ID',
        'Debit Bank',
        'Debit Account',
        'Debit IFSC',
        'Employee ID',
        'Employee Name',
        'Account Number',
        'IFSC',
        'Amount (INR)',
        'Payment Reference',
        'Payroll Month',
        'Branch',
        'Mode',
      ];
      rows = eligible.map((sp) => {
        const emp = employeeMap.get(sp.employeeId);
        const acc =
          includeFullAccountNumber && emp?.accountNumber
            ? emp.accountNumber
            : sp.maskedAccountNumber;
        return [
          sp.paymentBatchId || batch?.id || '—',
          companyBank,
          companyAcc,
          companyIfsc,
          sp.employeeId,
          sp.accountHolderName || sp.employeeName,
          acc,
          sp.ifscCode,
          sp.netPayable,
          sp.id,
          sp.payPeriod,
          sp.branchName || getBranchNameById(sp.branchId || sp.branch),
          sp.paymentMode || 'NEFT',
        ]
          .map(csvEscape)
          .join(',');
      });
    } else {
      headers = [
        'Payment Batch ID',
        'Employee ID',
        'Employee Name',
        'Account Number',
        'IFSC',
        'Beneficiary Bank',
        'Amount (INR)',
        'Payment Reference',
        'Payroll Month',
        'Branch',
        'Company Bank',
        'Company Account',
        'Payment Mode',
        'File Purpose',
      ];
      rows = eligible.map((sp) => {
        const emp = employeeMap.get(sp.employeeId);
        const acc =
          includeFullAccountNumber && emp?.accountNumber
            ? emp.accountNumber
            : sp.maskedAccountNumber;
        return [
          sp.paymentBatchId || batch?.id || '—',
          sp.employeeId,
          sp.accountHolderName || sp.employeeName,
          acc,
          sp.ifscCode,
          sp.bankName,
          sp.netPayable,
          sp.id,
          sp.payPeriod,
          sp.branchName || getBranchNameById(sp.branchId || sp.branch),
          companyBank,
          companyAcc,
          sp.paymentMode || 'NEFT',
          'Bank Payment File Preparation (Portal Upload)',
        ]
          .map(csvEscape)
          .join(',');
      });
    }

    const csvContent = [headers.join(','), ...rows].join('\n');
    const batchPart = batch?.id ? sanitizeFilenamePart(batch.id) : sanitizeFilenamePart(monthLabel);
    const formatPart = sanitizeFilenamePart(format.replace('_CSV', ''));
    const filename = `Bank_Payment_File_${batchPart}_${formatPart}.csv`;
    const totalAmount = eligible.reduce((s, p) => s + p.netPayable, 0);

    return {
      filename,
      csvContent,
      count: eligible.length,
      totalAmount,
    };
  },
};

export function triggerCsvBrowserDownload(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface ParsedBankReconciliationRow {
  rawLine: string;
  identifier: string; // Payment ID or Employee ID
  utrNumber: string;
  outcome: 'Matched' | 'Failed' | 'Returned';
  bankReference?: string;
  remarks?: string;
}

/**
 * Parses bank response CSV/lines for batch reconciliation.
 * Supported line format:
 *   PaymentID_or_EmployeeID, UTR_or_Empty, Status(SUCCESS|PAID|FAILED|RETURNED), OptionalBankRef, OptionalRemarks
 */
export function parseBankReconciliationCsv(rawText: string): ParsedBankReconciliationRow[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));

  const results: ParsedBankReconciliationRow[] = [];

  lines.forEach((line, idx) => {
    const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    if (cols.length < 2) return;
    // Skip header row if detected
    if (
      idx === 0 &&
      /^(payment|employee|ref|id)/i.test(cols[0]) &&
      /^(utr|txn|transaction|status)/i.test(cols[1])
    ) {
      return;
    }

    const identifier = cols[0];
    const utrNumber = (cols[1] || '').toUpperCase();
    const rawStatus = (cols[2] || (utrNumber ? 'SUCCESS' : 'FAILED')).toUpperCase();
    const bankReference = cols[3] || undefined;
    const remarks = cols.slice(4).join(', ') || undefined;

    let outcome: 'Matched' | 'Failed' | 'Returned' = 'Matched';
    if (rawStatus.includes('RETURN') || rawStatus.includes('BOUNCE') || rawStatus.includes('REVERS')) {
      outcome = 'Returned';
    } else if (rawStatus.includes('FAIL') || rawStatus.includes('REJECT') || rawStatus.includes('ERR')) {
      outcome = 'Failed';
    } else {
      outcome = 'Matched';
    }

    results.push({
      rawLine: line,
      identifier,
      utrNumber,
      outcome,
      bankReference,
      remarks,
    });
  });

  return results;
}
