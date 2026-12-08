import * as XLSX from 'xlsx';
import { CompanyBankAccount, Employee, PayrollRecord, SalaryPaymentRecord } from '../types/hrms';
import { getBranchNameById } from './branchMaster';
import { maskAccountNumber } from './payrollEngine';

export interface SalaryHistoryExportFilters {
  month?: string;
  branchId?: string;
  branchName?: string;
  department?: string;
  bank?: string;
  paymentMethod?: string;
  paymentStatus?: string;
}

function sanitizeSegment(input: string): string {
  return input
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Generates a dynamic, professional Excel filename reflecting applied filters.
 * Examples:
 * - Salary_Payment_History_March_2027_Bengaluru_HQ.xlsx
 * - Salary_Payment_History_March_2027_All_Branches.xlsx
 */
export function buildSalaryHistoryExcelFilename(filters: SalaryHistoryExportFilters): string {
  const parts: string[] = ['Salary_Payment_History'];
  if (filters.month && filters.month !== 'all') {
    parts.push(sanitizeSegment(filters.month));
  } else {
    parts.push('All_Periods');
  }
  if (filters.branchName && filters.branchName !== 'all') {
    parts.push(sanitizeSegment(filters.branchName));
  } else {
    parts.push('All_Branches');
  }
  if (filters.bank && filters.bank !== 'all') {
    parts.push(sanitizeSegment(filters.bank));
  }
  if (filters.paymentMethod && filters.paymentMethod !== 'all') {
    parts.push(sanitizeSegment(filters.paymentMethod));
  }
  return `${parts.filter(Boolean).join('_')}.xlsx`;
}

export interface BranchSalarySummaryRow {
  branchId: string;
  branchName: string;
  employeesCount: number;
  grossSalary: number;
  totalEarnings: number;
  totalDeductions: number;
  netPayable: number;
  bankTransferAmount: number;
  cashAmount: number;
  chequeAmount: number;
  paidAmount: number;
  pendingAmount: number;
  failedAmount: number;
}

export function buildBranchWiseSummaryFromPayments(
  payments: SalaryPaymentRecord[]
): BranchSalarySummaryRow[] {
  const groups = new Map<
    string,
    {
      branchId: string;
      branchName: string;
      employeeIds: Set<string>;
      grossSalary: number;
      totalEarnings: number;
      totalDeductions: number;
      netPayable: number;
      bankTransferAmount: number;
      cashAmount: number;
      chequeAmount: number;
      paidAmount: number;
      pendingAmount: number;
      failedAmount: number;
    }
  >();

  payments.forEach((sp) => {
    const method = sp.paymentMethod || (sp.paymentMode === 'Cheque' ? 'Cheque' : 'Bank Transfer');
    const branchId = sp.branchId || sp.branch;
    const branchName = sp.branchName || getBranchNameById(branchId);

    let entry = groups.get(branchId);
    if (!entry) {
      entry = {
        branchId,
        branchName,
        employeeIds: new Set<string>(),
        grossSalary: 0,
        totalEarnings: 0,
        totalDeductions: 0,
        netPayable: 0,
        bankTransferAmount: 0,
        cashAmount: 0,
        chequeAmount: 0,
        paidAmount: 0,
        pendingAmount: 0,
        failedAmount: 0,
      };
      groups.set(branchId, entry);
    }

    entry.employeeIds.add(sp.employeeId);
    entry.grossSalary += sp.grossSalary;
    entry.totalEarnings += sp.totalEarnings;
    entry.totalDeductions += sp.totalDeductions;
    entry.netPayable += sp.netPayable;

    if (method === 'Bank Transfer') entry.bankTransferAmount += sp.netPayable;
    else if (method === 'Cash') entry.cashAmount += sp.netPayable;
    else if (method === 'Cheque') entry.chequeAmount += sp.netPayable;

    if (sp.paymentStatus === 'Paid') {
      entry.paidAmount += sp.netPayable;
    } else if (sp.paymentStatus === 'Failed' || sp.paymentStatus === 'Returned') {
      entry.failedAmount += sp.netPayable;
    } else if (['Pending', 'Prepared', 'Approved', 'Processing', 'UTR Recorded'].includes(sp.paymentStatus)) {
      entry.pendingAmount += sp.netPayable;
    }
  });

  return Array.from(groups.values())
    .map((g) => ({
      branchId: g.branchId,
      branchName: g.branchName,
      employeesCount: g.employeeIds.size,
      grossSalary: g.grossSalary,
      totalEarnings: g.totalEarnings,
      totalDeductions: g.totalDeductions,
      netPayable: g.netPayable,
      bankTransferAmount: g.bankTransferAmount,
      cashAmount: g.cashAmount,
      chequeAmount: g.chequeAmount,
      paidAmount: g.paidAmount,
      pendingAmount: g.pendingAmount,
      failedAmount: g.failedAmount,
    }))
    .sort((a, b) => a.branchName.localeCompare(b.branchName));
}

export interface BranchBankMethodSummaryRow {
  branchId: string;
  branchName: string;
  bankName: string;
  paymentMethod: string;
  employeesCount: number;
  netPayable: number;
  paidAmount: number;
  pendingAmount: number;
  failedAmount: number;
}

export function buildBranchBankMethodSummaryFromPayments(
  payments: SalaryPaymentRecord[]
): BranchBankMethodSummaryRow[] {
  const groups = new Map<
    string,
    {
      branchId: string;
      branchName: string;
      bankName: string;
      paymentMethod: string;
      employeeIds: Set<string>;
      netPayable: number;
      paidAmount: number;
      pendingAmount: number;
      failedAmount: number;
    }
  >();

  payments.forEach((sp) => {
    const method = sp.paymentMethod || (sp.paymentMode === 'Cheque' ? 'Cheque' : 'Bank Transfer');
    const branchId = sp.branchId || sp.branch;
    const branchName = sp.branchName || getBranchNameById(branchId);
    const bankLabel = method === 'Cash' ? '—' : sp.bankName || 'Other';
    const key = `${branchId}::${bankLabel}::${method}`;

    let entry = groups.get(key);
    if (!entry) {
      entry = {
        branchId,
        branchName,
        bankName: bankLabel,
        paymentMethod: method,
        employeeIds: new Set<string>(),
        netPayable: 0,
        paidAmount: 0,
        pendingAmount: 0,
        failedAmount: 0,
      };
      groups.set(key, entry);
    }
    entry.employeeIds.add(sp.employeeId);
    entry.netPayable += sp.netPayable;
    if (sp.paymentStatus === 'Paid') {
      entry.paidAmount += sp.netPayable;
    } else if (sp.paymentStatus === 'Failed' || sp.paymentStatus === 'Returned') {
      entry.failedAmount += sp.netPayable;
    } else if (['Pending', 'Prepared', 'Approved', 'Processing', 'UTR Recorded'].includes(sp.paymentStatus)) {
      entry.pendingAmount += sp.netPayable;
    }
  });

  return Array.from(groups.values())
    .map((g) => ({
      branchId: g.branchId,
      branchName: g.branchName,
      bankName: g.bankName,
      paymentMethod: g.paymentMethod,
      employeesCount: g.employeeIds.size,
      netPayable: g.netPayable,
      paidAmount: g.paidAmount,
      pendingAmount: g.pendingAmount,
      failedAmount: g.failedAmount,
    }))
    .sort((a, b) => a.branchName.localeCompare(b.branchName) || a.paymentMethod.localeCompare(b.paymentMethod));
}

/**
 * Builds an XLSX workbook for Salary Payment History with Summary sheet + 22-column Detail sheet.
 * Pure helper usable in both browser download and verification tests.
 */
export function buildSalaryPaymentHistoryWorkbook(params: {
  payments: SalaryPaymentRecord[];
  employees: Employee[];
  filters: SalaryHistoryExportFilters;
  includeFullAccountNumber: boolean;
}): { workbook: XLSX.WorkBook; filename: string; rowCount: number } {
  const { payments, employees, filters, includeFullAccountNumber } = params;
  const employeeMap = new Map(employees.map((e) => [e.id, e]));

  const uniqueEmployeeIds = new Set(payments.map((p) => p.employeeId));
  const totalGross = payments.reduce((s, p) => s + p.grossSalary, 0);
  const totalEarnings = payments.reduce((s, p) => s + p.totalEarnings, 0);
  const totalDeductions = payments.reduce((s, p) => s + p.totalDeductions, 0);
  const totalNetPayable = payments.reduce((s, p) => s + p.netPayable, 0);

  const totalBankPayments = payments
    .filter((p) => (p.paymentMethod || 'Bank Transfer') === 'Bank Transfer')
    .reduce((s, p) => s + p.netPayable, 0);
  const totalCashPayments = payments
    .filter((p) => p.paymentMethod === 'Cash')
    .reduce((s, p) => s + p.netPayable, 0);
  const totalChequePayments = payments
    .filter((p) => p.paymentMethod === 'Cheque')
    .reduce((s, p) => s + p.netPayable, 0);
  const totalOtherPayments = payments
    .filter((p) => p.paymentMethod === 'Other')
    .reduce((s, p) => s + p.netPayable, 0);

  const paidAmount = payments
    .filter((p) => p.paymentStatus === 'Paid')
    .reduce((s, p) => s + p.netPayable, 0);
  const pendingAmount = payments
    .filter((p) => ['Pending', 'Approved', 'Processing', 'UTR Recorded'].includes(p.paymentStatus))
    .reduce((s, p) => s + p.netPayable, 0);
  const failedAmount = payments
    .filter((p) => p.paymentStatus === 'Failed')
    .reduce((s, p) => s + p.netPayable, 0);

  const wb = XLSX.utils.book_new();

  // Sheet 1: Executive Summary, Branch-Wise Totals & Branch/Bank/Method Breakdown
  const summaryRows: (string | number)[][] = [
    ['ZKC INDIA PRIVATE LIMITED — SALARY PAYMENT HISTORY SUMMARY'],
    ['Generated On', new Date().toISOString().replace('T', ' ').slice(0, 19)],
    ['Payroll Month Filter', filters.month && filters.month !== 'all' ? filters.month : 'All Periods'],
    ['Branch Filter', filters.branchName && filters.branchName !== 'all' ? filters.branchName : 'All Branches'],
    ['Department Filter', filters.department && filters.department !== 'all' ? filters.department : 'All Departments'],
    ['Bank Filter', filters.bank && filters.bank !== 'all' ? filters.bank : 'All Banks'],
    ['Payment Method Filter', filters.paymentMethod && filters.paymentMethod !== 'all' ? filters.paymentMethod : 'All Methods'],
    ['Payment Status Filter', filters.paymentStatus && filters.paymentStatus !== 'all' ? filters.paymentStatus : 'All Statuses'],
    ['Account Number Visibility', includeFullAccountNumber ? 'Full Account (Authorized Finance/Super Admin)' : 'Masked (RBAC Protected)'],
    [],
    ['Metric', 'Value (INR / Count)'],
    ['Total Employees', uniqueEmployeeIds.size],
    ['Total Payment Records', payments.length],
    ['Total Gross', totalGross],
    ['Total Earnings', totalEarnings],
    ['Total Deductions', totalDeductions],
    ['Total Net Payable', totalNetPayable],
    ['Total Bank Payments', totalBankPayments],
    ['Total Cash Payments', totalCashPayments],
    ['Total Cheque Payments', totalChequePayments],
    ['Total Other Payments', totalOtherPayments],
    ['Paid Amount', paidAmount],
    ['Pending Amount', pendingAmount],
    ['Failed Amount', failedAmount],
    [],
    ['BRANCH-WISE SALARY SUMMARY'],
    [
      'Branch',
      'Total Employees',
      'Total Gross (INR)',
      'Total Deductions (INR)',
      'Total Net Payable (INR)',
      'Bank Transfer (INR)',
      'Cash (INR)',
      'Cheque (INR)',
      'Paid (INR)',
      'Pending (INR)',
    ],
  ];

  const branchSummary = buildBranchWiseSummaryFromPayments(payments);
  branchSummary.forEach((b) => {
    summaryRows.push([
      b.branchName,
      b.employeesCount,
      b.grossSalary,
      b.totalDeductions,
      b.netPayable,
      b.bankTransferAmount,
      b.cashAmount,
      b.chequeAmount,
      b.paidAmount,
      b.pendingAmount,
    ]);
  });

  summaryRows.push(
    [],
    ['BRANCH + BANK + PAYMENT METHOD BREAKDOWN'],
    ['Branch', 'Bank', 'Payment Method', 'Employees', 'Net Payable (INR)', 'Paid (INR)', 'Pending (INR)', 'Failed (INR)']
  );

  const groupedSummary = buildBranchBankMethodSummaryFromPayments(payments);
  groupedSummary.forEach((g) => {
    summaryRows.push([
      g.branchName,
      g.bankName,
      g.paymentMethod,
      g.employeesCount,
      g.netPayable,
      g.paidAmount,
      g.pendingAmount,
      g.failedAmount,
    ]);
  });

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  summarySheet['!cols'] = [
    { wch: 28 },
    { wch: 24 },
    { wch: 18 },
    { wch: 20 },
    { wch: 20 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary');

  // Sheet 2: Detailed 22-Column Salary Payment History
  const detailHeaders = [
    'Payment ID',
    'Payroll ID',
    'Payment Batch ID',
    'Payroll Month',
    'Payment Date',
    'Employee ID',
    'Employee Name',
    'Branch',
    'Department',
    'Designation',
    'Gross Salary',
    'Total Earnings',
    'Total Deductions',
    'Net Payable',
    'Payment Method',
    'Company Bank Account',
    'Bank Name',
    'Account Number',
    'IFSC Code',
    'UTR / Transaction ID',
    'Receipt Number',
    'Payment Status',
    'Processed By',
    'Remarks',
  ];

  const detailRows: (string | number)[][] = [
    detailHeaders,
    ...payments.map((sp) => {
      const emp = employeeMap.get(sp.employeeId);
      const method = sp.paymentMethod || (sp.paymentMode === 'Cheque' ? 'Cheque' : 'Bank Transfer');
      const isCash = method === 'Cash';
      const branchLabel = sp.branchName || getBranchNameById(sp.branchId || sp.branch);
      const designationLabel = sp.designation || emp?.designation || '—';
      const accountDisplay = isCash
        ? 'N/A'
        : includeFullAccountNumber && emp?.accountNumber
        ? emp.accountNumber
        : sp.maskedAccountNumber || maskAccountNumber(emp?.accountNumber);
      const bankDisplay = isCash ? 'N/A' : sp.chequeBankName || sp.bankName || 'N/A';
      const companyBankDisplay = isCash
        ? 'Cash Register'
        : sp.companyBankName
        ? `${sp.companyBankName} (${sp.companyAccountMasked || ''})`
        : '—';
      const ifscDisplay = isCash ? 'N/A' : sp.ifscCode || 'N/A';
      const utrDisplay =
        method === 'Bank Transfer'
          ? sp.utrNumber || ''
          : method === 'Cheque'
          ? sp.chequeNumber
            ? `CHQ-${sp.chequeNumber}`
            : ''
          : 'N/A';
      const receiptDisplay = isCash ? sp.receiptNumber || '' : 'N/A';
      const dateDisplay = sp.cashPaymentDate || sp.paymentDate || sp.chequeDate || '';

      return [
        sp.id,
        sp.payrollId,
        sp.paymentBatchId || '—',
        sp.payPeriod,
        dateDisplay,
        sp.employeeId,
        sp.employeeName,
        branchLabel,
        sp.department,
        designationLabel,
        sp.grossSalary,
        sp.totalEarnings,
        sp.totalDeductions,
        sp.netPayable,
        method,
        companyBankDisplay,
        bankDisplay,
        accountDisplay,
        ifscDisplay,
        utrDisplay,
        receiptDisplay,
        sp.paymentStatus,
        sp.paidBy || sp.processedBy,
        sp.remarks || '',
      ];
    }),
  ];

  const detailSheet = XLSX.utils.aoa_to_sheet(detailRows);
  detailSheet['!cols'] = [
    { wch: 20 }, // Payment ID
    { wch: 22 }, // Payroll ID
    { wch: 18 }, // Payment Batch ID
    { wch: 15 }, // Payroll Month
    { wch: 14 }, // Payment Date
    { wch: 13 }, // Employee ID
    { wch: 22 }, // Employee Name
    { wch: 18 }, // Branch
    { wch: 26 }, // Department
    { wch: 24 }, // Designation
    { wch: 14 }, // Gross
    { wch: 14 }, // Earnings
    { wch: 16 }, // Deductions
    { wch: 14 }, // Net Payable
    { wch: 15 }, // Payment Method
    { wch: 26 }, // Company Bank Account
    { wch: 22 }, // Bank Name
    { wch: 20 }, // Account Number
    { wch: 15 }, // IFSC
    { wch: 24 }, // UTR
    { wch: 18 }, // Receipt Number
    { wch: 14 }, // Status
    { wch: 18 }, // Processed By
    { wch: 32 }, // Remarks
  ];
  XLSX.utils.book_append_sheet(wb, detailSheet, 'Salary Payment History');

  return {
    workbook: wb,
    filename: buildSalaryHistoryExcelFilename(filters),
    rowCount: payments.length,
  };
}

/**
 * Triggers a browser download of the multi-sheet `.xlsx` Salary Payment History report.
 */
export function exportSalaryPaymentHistoryToExcel(params: {
  payments: SalaryPaymentRecord[];
  employees: Employee[];
  filters: SalaryHistoryExportFilters;
  includeFullAccountNumber: boolean;
}): { filename: string; rowCount: number } {
  const { workbook, filename, rowCount } = buildSalaryPaymentHistoryWorkbook(params);
  XLSX.writeFile(workbook, filename);
  return { filename, rowCount };
}

/**
 * Exports eligible Bank Transfer payments to a CSV clearly labeled
 * "Bank Payment File / Bank Upload Preparation" (never claims real bank API execution).
 */
export function exportBankPaymentUploadFile(params: {
  payments: SalaryPaymentRecord[];
  employees: Employee[];
  monthLabel: string;
  includeFullAccountNumber: boolean;
  companyBankAccount?: CompanyBankAccount | null;
}): { filename: string; count: number } | null {
  const { payments, employees, monthLabel, includeFullAccountNumber, companyBankAccount } = params;
  const employeeMap = new Map(employees.map((e) => [e.id, e]));

  const eligibleBankPayments = payments.filter((p) => {
    const method = p.paymentMethod || (p.paymentMode === 'Cheque' ? 'Cheque' : 'Bank Transfer');
    return (
      method === 'Bank Transfer' &&
      ['Pending', 'Approved', 'Processing', 'UTR Recorded'].includes(p.paymentStatus)
    );
  });

  if (eligibleBankPayments.length === 0) return null;

  const headers = [
    'Debit Company Account',
    'Company Bank',
    'Company IFSC',
    'Employee ID',
    'Beneficiary Name',
    'Beneficiary Bank',
    'Beneficiary Account Number',
    'Beneficiary IFSC',
    'Amount (INR)',
    'Payment Reference',
    'Payroll Month',
    'Branch',
    'Payment Mode',
    'Payment Status',
    'File Purpose',
  ];

  const rows = eligibleBankPayments.map((sp) => {
    const emp = employeeMap.get(sp.employeeId);
    const accValue =
      includeFullAccountNumber && emp?.accountNumber
        ? emp.accountNumber
        : sp.maskedAccountNumber;
    const companyAcc = companyBankAccount
      ? includeFullAccountNumber
        ? companyBankAccount.accountNumber
        : maskAccountNumber(companyBankAccount.accountNumber)
      : sp.companyAccountMasked || 'Company Payroll Account';
    const companyBank = companyBankAccount?.bankName || sp.companyBankName || 'HDFC Bank';
    const companyIfsc = companyBankAccount?.ifscCode || '—';
    const branchLabel = sp.branchName || getBranchNameById(sp.branchId || sp.branch);
    return [
      `"${companyAcc}"`,
      `"${companyBank}"`,
      companyIfsc,
      sp.employeeId,
      `"${sp.accountHolderName || sp.employeeName}"`,
      `"${sp.bankName}"`,
      `"${accValue}"`,
      sp.ifscCode,
      sp.netPayable,
      sp.id,
      `"${sp.payPeriod}"`,
      `"${branchLabel}"`,
      sp.paymentMode,
      sp.paymentStatus,
      '"Bank Payment File / Bank Upload Preparation"',
    ].join(',');
  });

  const csvContent = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const filename = `Bank_Payment_Upload_Preparation_${sanitizeSegment(monthLabel)}.csv`;
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return { filename, count: eligibleBankPayments.length };
}

/**
 * Exports comprehensive Payroll Reports (Summary, Branch-wise, Bank-wise, Statutory PF/ESI/PT/TDS, and Employee Detail)
 * to a multi-sheet `.xlsx` Excel workbook respecting filters and RBAC masking.
 */
export function exportPayrollReportToExcel(params: {
  records: PayrollRecord[];
  payments: SalaryPaymentRecord[];
  monthLabel: string;
  branchLabel: string;
}): { filename: string; rowCount: number } {
  const { records, payments, monthLabel, branchLabel } = params;
  const paymentByPayrollId = new Map<string, SalaryPaymentRecord>();
  payments.forEach((sp) => {
    if (!['Rejected', 'Cancelled'].includes(sp.paymentStatus) && !paymentByPayrollId.has(sp.payrollId)) {
      paymentByPayrollId.set(sp.payrollId, sp);
    }
  });

  const wb = XLSX.utils.book_new();

  const totalGross = records.reduce((s, r) => s + r.grossEarnings, 0);
  const totalDeductions = records.reduce((s, r) => s + r.totalDeductions, 0);
  const totalNet = records.reduce((s, r) => s + r.netSalary, 0);
  const totalPfEmp = records.reduce((s, r) => s + r.pfEmployee, 0);
  const totalPfEr = records.reduce((s, r) => s + (r.pfEmployer || 0), 0);
  const totalEsiEmp = records.reduce((s, r) => s + r.esiEmployee, 0);
  const totalEsiEr = records.reduce((s, r) => s + (r.esiEmployer || 0), 0);
  const totalPt = records.reduce((s, r) => s + r.profTax, 0);
  const totalTds = records.reduce((s, r) => s + r.tds, 0);

  let bankTotal = 0;
  let cashTotal = 0;
  let chequeTotal = 0;
  let paidTotal = 0;
  let pendingTotal = 0;

  records.forEach((r) => {
    const sp = paymentByPayrollId.get(r.id);
    const method = sp?.paymentMethod || r.salaryPaymentMethod || 'Bank Transfer';
    if (method === 'Cash') cashTotal += r.netSalary;
    else if (method === 'Cheque') chequeTotal += r.netSalary;
    else bankTotal += r.netSalary;

    if (sp?.paymentStatus === 'Paid' || r.status === 'Paid' || r.status === 'Disbursed') {
      paidTotal += r.netSalary;
    } else {
      pendingTotal += r.netSalary;
    }
  });

  // Sheet 1: Summary & Statutory
  const summaryRows: (string | number)[][] = [
    ['ZKC INDIA PRIVATE LIMITED — ENTERPRISE PAYROLL REPORT'],
    ['Payroll Period', monthLabel],
    ['Branch Scope', branchLabel],
    ['Generated At', new Date().toISOString().replace('T', ' ').slice(0, 19)],
    [],
    ['EXECUTIVE PAYROLL SUMMARY', 'AMOUNT / COUNT'],
    ['Total Employees', records.length],
    ['Total Gross Salary (INR)', totalGross],
    ['Total Deductions (INR)', totalDeductions],
    ['Total Net Pay (INR)', totalNet],
    ['Bank Transfer Total (INR)', bankTotal],
    ['Cash Total (INR)', cashTotal],
    ['Cheque Total (INR)', chequeTotal],
    ['Paid Total (INR)', paidTotal],
    ['Pending Total (INR)', pendingTotal],
    [],
    ['STATUTORY SUMMARY', 'AMOUNT (INR)'],
    ['Employee PF', totalPfEmp],
    ['Employer PF', totalPfEr],
    ['Employee ESI', totalEsiEmp],
    ['Employer ESI', totalEsiEr],
    ['Professional Tax (PT)', totalPt],
    ['Income Tax (TDS)', totalTds],
  ];
  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 32 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary');

  // Sheet 2: Employee Payroll Detail
  const detailHeaders = [
    'Payroll Month',
    'Employee ID',
    'Employee Name',
    'Branch',
    'Department',
    'Designation',
    'Gross Salary',
    'Total Deductions',
    'PF (Emp)',
    'ESI (Emp)',
    'PT',
    'TDS',
    'Loan EMI',
    'Net Salary',
    'Payment Method',
    'Bank Name',
    'Account Number (Masked)',
    'IFSC',
    'Payroll Status',
    'Payment Status',
    'UTR / Receipt',
    'Payment Date',
  ];
  const detailRows: (string | number)[][] = [
    detailHeaders,
    ...records.map((r) => {
      const sp = paymentByPayrollId.get(r.id);
      const method = sp?.paymentMethod || r.salaryPaymentMethod || 'Bank Transfer';
      const isCash = method === 'Cash';
      const ref =
        method === 'Cash'
          ? sp?.receiptNumber || ''
          : method === 'Cheque'
          ? sp?.chequeNumber
            ? `CHQ-${sp.chequeNumber}`
            : ''
          : sp?.utrNumber || '';
      return [
        r.monthYear,
        r.employeeId,
        r.employeeName,
        r.branchName || getBranchNameById(r.branchId || r.branch),
        r.department,
        r.designation,
        r.grossEarnings,
        r.totalDeductions,
        r.pfEmployee,
        r.esiEmployee,
        r.profTax,
        r.tds,
        r.loanDeduction,
        r.netSalary,
        method,
        isCash ? 'N/A' : r.bankName || 'N/A',
        isCash ? 'N/A' : r.bankAccountMasked || 'N/A',
        isCash ? 'N/A' : r.ifscCode || 'N/A',
        r.status,
        sp?.paymentStatus || (r.status === 'Paid' || r.status === 'Disbursed' ? 'Paid' : 'Pending'),
        ref,
        sp?.paymentDate || sp?.cashPaymentDate || r.disbursementDate || '',
      ];
    }),
  ];
  const detailSheet = XLSX.utils.aoa_to_sheet(detailRows);
  detailSheet['!cols'] = detailHeaders.map(() => ({ wch: 18 }));
  XLSX.utils.book_append_sheet(wb, detailSheet, 'Payroll Detail');

  const filename = `Payroll_Report_${sanitizeSegment(monthLabel)}_${sanitizeSegment(branchLabel)}.xlsx`;
  XLSX.writeFile(wb, filename);
  return { filename, rowCount: records.length };
}
