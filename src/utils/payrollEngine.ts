import {
  AllowanceRule,
  AttendanceRecord,
  CompanySalaryPolicy,
  CompensationSnapshot,
  Employee,
  EmployeeLoanRecord,
  EmployeeMappingRecord,
  EsiContributionBasis,
  LeaveRequest,
  PayrollAdjustment,
  PayrollRecord,
  PayrollValidationIssue,
  PayrollValidationSummary,
  PfContributionBasis,
  SalaryPaymentMethod,
  SalaryRevisionRecord,
  SalaryStructureValidationResult,
  StatutoryEffectiveSnapshot,
  StatutoryPayrollConfig,
} from '../types/hrms';
import { AttendanceRulesConfig } from '../types/attendance';
import { calculateAttendanceDeductionsForEmployee } from './attendanceEngine';
import { getBranchAddressById, getBranchById, getBranchNameById } from './branchMaster';
import { BranchLocation } from '../types/hrms';

export const MISSING_SALARY_STRUCTURE_WARNING =
  'Salary structure is not configured. Please configure employee salary components in Employee 360 before approving payroll.';

/**
 * Default company salary structure policy.
 * Loaded from and persisted in SQLite (`company_salary_policy` table) via /api/v1/salary-policy.
 */
export const DEFAULT_COMPANY_SALARY_POLICY: CompanySalaryPolicy = {
  id: 'DEFAULT',
  basicMode: 'percentage_of_gross',
  basicValue: 50,
  hraMode: 'percentage_of_basic',
  hraValue: 50,
  conveyanceMode: 'fixed',
  conveyanceValue: 1600,
  medicalMode: 'fixed',
  medicalValue: 1250,
  otherAllowancesMode: 'fixed',
  otherAllowancesValue: 0,
  specialAllowanceMode: 'balancing',
  specialAllowanceValue: 0,
};

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * Centralized, configurable Indian statutory payroll master configuration.
 * Never hardcode PF/ESI percentages inline inside payroll calculation blocks.
 */
export const DEFAULT_STATUTORY_CONFIG: StatutoryPayrollConfig = {
  pfActive: true,
  defaultPfApplicable: false,
  defaultPfContributionBasis: 'Statutory Cap (₹15,000)',
  pfWageCeilingEnabled: true,
  defaultEmployeePfRate: 12,
  defaultEmployerPfRate: 12,
  defaultEpsApplicable: true,
  epsRate: 8.33,
  pfWageCap: 15000,
  pfEffectiveDate: '2025-04-01',
  pfEstablishmentCode: 'OR/BBS/0084521',
  defaultEmployeeEsiRate: 0.75,
  defaultEmployerEsiRate: 3.25,
  esiWageThreshold: 21000,
  ptThreshold: 15000,
  ptAmount: 200,
};

export interface ResolvedStatutoryForMonth {
  pfApplicable: boolean;
  pfMemberId: string;
  pfUanNumber: string;
  pfJoiningDate: string;
  pfContributionBasis: PfContributionBasis;
  pfWage?: number;
  employeePfRate: number;
  employerPfRate: number;
  epsApplicable: boolean;
  pfEstablishmentCode: string;
  esiApplicable: boolean;
  esiNumber: string;
  esiJoiningDate: string;
  esiContributionBasis: EsiContributionBasis;
  esiWage?: number;
  employeeEsiRate: number;
  employerEsiRate: number;
  ptApplicable: boolean;
  tdsApplicable: boolean;
  taxRegime: 'New' | 'Old';
}

export interface CalculatedStatutoryResult {
  pfApplicable: boolean;
  pfBaseWage: number;
  pfEmployee: number;
  pfEmployer: number;
  epsEmployer: number;
  esiApplicable: boolean;
  esiBaseWage: number;
  esiEmployee: number;
  esiEmployer: number;
  totalEmployerContributions: number;
}

/**
 * Resolves the effective PF/ESI statutory configuration for a given payroll month,
 * strictly honoring effectiveFrom dates, statutoryHistory baselines, and scheduled future pendingChanges.
 */
export function resolveEffectiveStatutoryForMonth(
  employee: Employee,
  employeeMapping: EmployeeMappingRecord | undefined,
  monthYear: string,
  config: StatutoryPayrollConfig = DEFAULT_STATUTORY_CONFIG
): ResolvedStatutoryForMonth {
  const { lastDay: monthEnd } = parsePayrollMonthRange(monthYear);

  // Start with current active baseline (mapping takes precedence over employee if present)
  // PF is strictly optional: never force PF on unless explicitly enabled for the employee or config default.
  let state: ResolvedStatutoryForMonth = {
    pfApplicable:
      employeeMapping?.pfApplicable !== undefined
        ? employeeMapping.pfApplicable
        : employee.pfApplicable !== undefined
        ? employee.pfApplicable
        : Boolean(config.defaultPfApplicable),
    pfMemberId: employeeMapping?.pfMemberId ?? employee.pfMemberId ?? '',
    pfUanNumber: employeeMapping?.pfUanNumber ?? employee.pfUanNumber ?? '',
    pfJoiningDate: employeeMapping?.pfJoiningDate ?? employee.pfJoiningDate ?? employee.joiningDate ?? '',
    pfContributionBasis:
      employeeMapping?.pfContributionBasis ??
      employee.pfContributionBasis ??
      config.defaultPfContributionBasis ??
      'Statutory Cap (₹15,000)',
    pfWage: employeeMapping?.pfWage ?? employee.pfWage,
    employeePfRate: employeeMapping?.employeePfRate ?? employee.employeePfRate ?? config.defaultEmployeePfRate,
    employerPfRate: employeeMapping?.employerPfRate ?? employee.employerPfRate ?? config.defaultEmployerPfRate,
    epsApplicable: employeeMapping?.epsApplicable ?? employee.epsApplicable ?? config.defaultEpsApplicable ?? true,
    pfEstablishmentCode:
      employeeMapping?.pfEstablishmentCode ??
      employee.pfEstablishmentCode ??
      config.pfEstablishmentCode ??
      'OR/BBS/0084521',
    esiApplicable:
      employeeMapping?.esiApplicable !== undefined
        ? employeeMapping.esiApplicable
        : employee.esiApplicable !== undefined
        ? employee.esiApplicable
        : employee.grossSalary <= config.esiWageThreshold,
    esiNumber: employeeMapping?.esiNumber ?? employee.esiNumber ?? '',
    esiJoiningDate: employeeMapping?.esiJoiningDate ?? employee.esiJoiningDate ?? employee.joiningDate ?? '',
    esiContributionBasis: employeeMapping?.esiContributionBasis ?? employee.esiContributionBasis ?? 'Gross Salary',
    esiWage: employeeMapping?.esiWage ?? employee.esiWage,
    employeeEsiRate: employeeMapping?.employeeEsiRate ?? employee.employeeEsiRate ?? config.defaultEmployeeEsiRate,
    employerEsiRate: employeeMapping?.employerEsiRate ?? employee.employerEsiRate ?? config.defaultEmployerEsiRate,
    ptApplicable:
      employeeMapping?.ptApplicable !== undefined
        ? employeeMapping.ptApplicable
        : employee.ptApplicable !== false,
    tdsApplicable:
      employeeMapping?.tdsApplicable !== undefined
        ? employeeMapping.tdsApplicable
        : employee.tdsApplicable !== false,
    taxRegime: employeeMapping?.taxRegime ?? employee.taxRegime ?? 'New',
  };

  // If the current active statutory effective date is AFTER the target payroll month,
  // fall back to the latest statutoryHistory snapshot effective on or before monthEnd.
  const activeEffective =
    employeeMapping?.pfEffectiveFrom ||
    employeeMapping?.esiEffectiveFrom ||
    employee.pfEffectiveFrom ||
    employee.esiEffectiveFrom ||
    employeeMapping?.effectiveFrom;

  if (
    activeEffective &&
    activeEffective > monthEnd &&
    employeeMapping?.statutoryHistory &&
    employeeMapping.statutoryHistory.length > 0
  ) {
    const eligibleHistory = [...employeeMapping.statutoryHistory]
      .filter((s: StatutoryEffectiveSnapshot) => s.effectiveFrom <= monthEnd)
      .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
    if (eligibleHistory.length > 0) {
      const hist = eligibleHistory[eligibleHistory.length - 1];
      state = {
        ...state,
        pfApplicable: hist.pfApplicable,
        pfMemberId: hist.pfMemberId ?? state.pfMemberId,
        pfUanNumber: hist.pfUanNumber ?? state.pfUanNumber,
        pfJoiningDate: hist.pfJoiningDate ?? state.pfJoiningDate,
        pfContributionBasis: hist.pfContributionBasis ?? state.pfContributionBasis,
        pfWage: hist.pfWage,
        employeePfRate: hist.employeePfRate ?? config.defaultEmployeePfRate,
        employerPfRate: hist.employerPfRate ?? config.defaultEmployerPfRate,
        epsApplicable: hist.epsApplicable ?? true,
        pfEstablishmentCode: hist.pfEstablishmentCode ?? state.pfEstablishmentCode,
        esiApplicable: hist.esiApplicable,
        esiNumber: hist.esiNumber ?? state.esiNumber,
        esiJoiningDate: hist.esiJoiningDate ?? state.esiJoiningDate,
        esiContributionBasis: hist.esiContributionBasis ?? state.esiContributionBasis,
        esiWage: hist.esiWage,
        employeeEsiRate: hist.employeeEsiRate ?? config.defaultEmployeeEsiRate,
        employerEsiRate: hist.employerEsiRate ?? config.defaultEmployerEsiRate,
      };
    }
  }

  // Layer any scheduled future pendingChanges whose effectiveFrom <= monthEnd (chronological order)
  if (employeeMapping?.pendingChanges && employeeMapping.pendingChanges.length > 0) {
    const applicablePending = employeeMapping.pendingChanges
      .filter((pc) => !pc.applied && pc.effectiveFrom <= monthEnd)
      .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));

    applicablePending.forEach((pc) => {
      const u = pc.updates;
      if (u.pfApplicable !== undefined) state.pfApplicable = u.pfApplicable;
      if (u.pfMemberId !== undefined) state.pfMemberId = u.pfMemberId;
      if (u.pfUanNumber !== undefined) state.pfUanNumber = u.pfUanNumber;
      if (u.pfJoiningDate !== undefined) state.pfJoiningDate = u.pfJoiningDate;
      if (u.pfContributionBasis !== undefined) state.pfContributionBasis = u.pfContributionBasis;
      if (u.pfWage !== undefined) state.pfWage = u.pfWage;
      if (u.employeePfRate !== undefined) state.employeePfRate = u.employeePfRate;
      if (u.employerPfRate !== undefined) state.employerPfRate = u.employerPfRate;
      if (u.epsApplicable !== undefined) state.epsApplicable = u.epsApplicable;
      if (u.pfEstablishmentCode !== undefined) state.pfEstablishmentCode = u.pfEstablishmentCode;
      if (u.esiApplicable !== undefined) state.esiApplicable = u.esiApplicable;
      if (u.esiNumber !== undefined) state.esiNumber = u.esiNumber;
      if (u.esiJoiningDate !== undefined) state.esiJoiningDate = u.esiJoiningDate;
      if (u.esiContributionBasis !== undefined) state.esiContributionBasis = u.esiContributionBasis;
      if (u.esiWage !== undefined) state.esiWage = u.esiWage;
      if (u.employeeEsiRate !== undefined) state.employeeEsiRate = u.employeeEsiRate;
      if (u.employerEsiRate !== undefined) state.employerEsiRate = u.employerEsiRate;
      if (u.ptApplicable !== undefined) state.ptApplicable = u.ptApplicable;
      if (u.tdsApplicable !== undefined) state.tdsApplicable = u.tdsApplicable;
      if (u.taxRegime !== undefined) state.taxRegime = u.taxRegime;
    });
  }

  return state;
}

/**
 * Resolves the effective canonical branchId, branchName, and branchAddress for an employee for a given payroll month.
 * Ensures historical months before an effective-dated branch transfer retain the employee's branch at that time.
 */
export function resolveEffectiveBranchForMonth(
  employee: Employee,
  employeeMapping: EmployeeMappingRecord | undefined,
  monthYear: string
): {
  branchId: BranchLocation;
  branchName: string;
  branchAddress: string;
} {
  const { lastDay: monthEnd } = parsePayrollMonthRange(monthYear);

  let effectiveBranchId: BranchLocation =
    employeeMapping?.payrollBranchId ||
    employeeMapping?.branchId ||
    employee.branchId ||
    employee.branch;

  // Check chronological branchChangeHistory so historical payroll months prior to a transfer use previousBranchId
  if (employee.branchChangeHistory && employee.branchChangeHistory.length > 0) {
    const sorted = [...employee.branchChangeHistory].sort((a, b) => {
      const da = a.effectiveDate || a.changedAt.slice(0, 10);
      const db = b.effectiveDate || b.changedAt.slice(0, 10);
      return da.localeCompare(db);
    });
    // Find the first transfer that took effect AFTER monthEnd — its previousBranchId was active during monthYear
    const futureTransfer = sorted.find((entry) => {
      const eff = entry.effectiveDate || entry.changedAt.slice(0, 10);
      return eff > monthEnd && entry.previousBranchId;
    });
    if (futureTransfer && futureTransfer.previousBranchId) {
      effectiveBranchId = futureTransfer.previousBranchId;
    } else {
      // Otherwise use the latest transfer on or before monthEnd
      const pastTransfers = sorted.filter((entry) => {
        const eff = entry.effectiveDate || entry.changedAt.slice(0, 10);
        return eff <= monthEnd;
      });
      if (pastTransfers.length > 0) {
        effectiveBranchId = pastTransfers[pastTransfers.length - 1].newBranchId;
      }
    }
  }

  // Layer any scheduled pendingChanges whose effectiveFrom <= monthEnd
  if (employeeMapping?.pendingChanges && employeeMapping.pendingChanges.length > 0) {
    const applicablePending = employeeMapping.pendingChanges
      .filter((pc) => !pc.applied && pc.effectiveFrom <= monthEnd)
      .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
    applicablePending.forEach((pc) => {
      if (pc.updates.payrollBranchId) {
        effectiveBranchId = pc.updates.payrollBranchId;
      } else if (pc.updates.branchId) {
        effectiveBranchId = pc.updates.branchId;
      }
    });
  }

  const branchName = getBranchNameById(effectiveBranchId, employee.branchName);
  const branchAddress = getBranchAddressById(effectiveBranchId);
  return { branchId: effectiveBranchId, branchName, branchAddress };
}

/**
 * Pure statutory calculation helper (single source of truth for Payroll engine and UI previews).
 * CRITICAL: Employer PF/ESI contributions are returned separately and NEVER included in employee deductions.
 */
export function calculateStatutoryContributions(params: {
  basic: number;
  grossEarnings: number;
  pfApplicable: boolean;
  pfContributionBasis?: PfContributionBasis;
  pfWage?: number;
  employeePfRate?: number;
  employerPfRate?: number;
  epsApplicable?: boolean;
  esiApplicable: boolean;
  esiContributionBasis?: EsiContributionBasis;
  esiWage?: number;
  employeeEsiRate?: number;
  employerEsiRate?: number;
  config?: StatutoryPayrollConfig;
}): CalculatedStatutoryResult {
  const cfg = params.config || DEFAULT_STATUTORY_CONFIG;
  const isPfRuleActive = cfg.pfActive !== false;
  const effectivePfApplicable = Boolean(params.pfApplicable) && isPfRuleActive;

  let pfBaseWage = 0;
  let pfEmployee = 0;
  let pfEmployer = 0;
  let epsEmployer = 0;

  if (effectivePfApplicable) {
    const basis = params.pfContributionBasis || cfg.defaultPfContributionBasis || 'Basic';
    const rawBasic = Math.max(0, Math.round(params.basic));
    const wageCap = Math.max(0, Math.round(cfg.pfWageCap || 0));

    if (basis === 'Custom PF Wage' && params.pfWage !== undefined && params.pfWage > 0) {
      pfBaseWage = Math.round(params.pfWage);
    } else if (basis === 'Statutory Cap (₹15,000)') {
      pfBaseWage = wageCap > 0 ? Math.min(rawBasic, wageCap) : rawBasic;
    } else {
      pfBaseWage = cfg.pfWageCeilingEnabled && wageCap > 0 ? Math.min(rawBasic, wageCap) : rawBasic;
    }

    const empRate = Math.max(0, params.employeePfRate ?? cfg.defaultEmployeePfRate);
    const erRate = Math.max(0, params.employerPfRate ?? cfg.defaultEmployerPfRate);
    pfEmployee = Math.round((pfBaseWage * empRate) / 100);
    pfEmployer = Math.round((pfBaseWage * erRate) / 100);
    const epsEnabled = params.epsApplicable !== undefined ? params.epsApplicable : cfg.defaultEpsApplicable !== false;
    const epsBase = wageCap > 0 ? Math.min(pfBaseWage, wageCap) : pfBaseWage;
    epsEmployer = epsEnabled
      ? Math.min(pfEmployer, Math.round((epsBase * Math.max(0, cfg.epsRate)) / 100))
      : 0;
  }

  let esiBaseWage = 0;
  let esiEmployee = 0;
  let esiEmployer = 0;

  if (params.esiApplicable) {
    const basis = params.esiContributionBasis || 'Gross Salary';
    if (basis === 'Custom ESI Wage' && params.esiWage !== undefined && params.esiWage > 0) {
      esiBaseWage = Math.round(params.esiWage);
    } else {
      esiBaseWage = Math.round(params.grossEarnings);
    }
    const empRate = params.employeeEsiRate ?? cfg.defaultEmployeeEsiRate;
    const erRate = params.employerEsiRate ?? cfg.defaultEmployerEsiRate;
    esiEmployee = Math.round((esiBaseWage * empRate) / 100);
    esiEmployer = Math.round((esiBaseWage * erRate) / 100);
  }

  return {
    pfApplicable: effectivePfApplicable,
    pfBaseWage,
    pfEmployee,
    pfEmployer,
    epsEmployer,
    esiApplicable: params.esiApplicable,
    esiBaseWage,
    esiEmployee,
    esiEmployer,
    totalEmployerContributions: pfEmployer + esiEmployer,
  };
}

export const EARNING_ADJUSTMENT_TYPES = [
  'Bonus',
  'Incentive',
  'Overtime',
  'Commission',
  'Performance Bonus',
  'Arrears',
  'Reimbursement',
  'Other Earnings',
] as const;

export const DEDUCTION_ADJUSTMENT_TYPES = [
  'Penalty',
  'Advance Recovery',
  'Loan Recovery',
  'Salary Deduction',
  'Late Coming Deduction',
  'Early Leaving Deduction',
  'Other Deduction',
] as const;

export const SUPPORTED_ACCOUNT_TYPES = [
  'Salary Account',
  'Savings Account',
  'Current Account',
] as const;

export const SUPPORTED_PAYMENT_MODES = [
  'NEFT',
  'RTGS',
  'IMPS',
  'UPI',
  'Cheque',
  'Other',
] as const;

export const SUPPORTED_SALARY_PAYMENT_METHODS: readonly SalaryPaymentMethod[] = [
  'Bank Transfer',
  'Cash',
  'Cheque',
  'Other',
] as const;

export function resolveSalaryPaymentMethod(
  employee?: Pick<Employee, 'salaryPaymentMethod' | 'paymentMode'> | null,
  fallback: SalaryPaymentMethod = 'Bank Transfer'
): SalaryPaymentMethod {
  if (employee?.salaryPaymentMethod) return employee.salaryPaymentMethod;
  if (employee?.paymentMode === 'Cheque') return 'Cheque';
  return fallback;
}

export const SUPPORTED_REVISION_TYPES = [
  'Promotion',
  'Increment',
  'Salary Revision',
  'Demotion',
  'Role Change',
  'Annual Revision',
  'Other',
] as const;

export function maskAccountNumber(accountNumber?: string): string {
  const clean = (accountNumber || '').trim();
  if (!clean) return 'Not Provided';
  if (clean.length <= 4) return `****${clean}`;
  return `XXXX-XXXX-${clean.slice(-4)}`;
}

export function formatBankAccountMasked(bankName?: string, accountNumber?: string): string {
  const bank = (bankName || 'Bank').trim();
  const clean = (accountNumber || '').trim();
  if (!clean || clean === 'PENDING-KYC') return `${bank} (Pending KYC)`;
  return `${bank} · ••••${clean.slice(-4)}`;
}

/**
 * Formats a clean, RBAC-safe bank destination string like "ICICI Bank · ••••9745".
 */
export function formatSafeBankSummary(
  bankName?: string,
  accountNumber?: string,
  maskedFallback?: string
): string {
  const bank = (bankName || '').trim();
  const clean = (accountNumber || '').trim();
  if (clean && clean !== 'PENDING-KYC' && clean.toUpperCase() !== 'N/A') {
    const digits = clean.replace(/\s+/g, '');
    return `${bank || 'Bank'} · ••••${digits.slice(-4)}`;
  }
  if (maskedFallback && maskedFallback !== 'N/A') {
    const last4Match = maskedFallback.match(/(\d{4})$/);
    if (last4Match && bank && bank !== 'N/A') {
      return `${bank} · ••••${last4Match[1]}`;
    }
    return maskedFallback;
  }
  return bank && bank !== 'N/A' ? `${bank} · Pending Account` : 'Not Configured';
}

export function isPayrollRecordFinalized(record?: PayrollRecord | null): boolean {
  if (!record) return false;
  return Boolean(
    record.isFinalized ||
      ['Finalized', 'Payment Processing', 'Partially Paid', 'Paid', 'Disbursed'].includes(
        record.status
      )
  );
}

export function parsePayrollMonthRange(monthYear: string): {
  year: number;
  monthIndex: number; // 0-11
  daysInMonth: number;
  firstDay: string; // YYYY-MM-DD
  lastDay: string; // YYYY-MM-DD
  monthPrefix: string; // YYYY-MM
} {
  const parts = monthYear.trim().split(/\s+/);
  const monthIdx = MONTH_NAMES.findIndex(
    (m) => m.toLowerCase() === (parts[0] || '').toLowerCase()
  );
  const parsedYear = parseInt(parts[1] || '', 10);
  const now = new Date();
  const year = Number.isFinite(parsedYear) ? parsedYear : now.getFullYear();
  const monthIndex = monthIdx >= 0 ? monthIdx : now.getMonth();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const mm = String(monthIndex + 1).padStart(2, '0');
  const dd = String(daysInMonth).padStart(2, '0');
  return {
    year,
    monthIndex,
    daysInMonth,
    firstDay: `${year}-${mm}-01`,
    lastDay: `${year}-${mm}-${dd}`,
    monthPrefix: `${year}-${mm}`,
  };
}

export function getCurrentPayrollMonthLabel(now: Date = new Date()): string {
  const monthIdx = now.getMonth();
  const year = now.getFullYear();
  return `${MONTH_NAMES[monthIdx] || 'March'} ${year}`;
}

export function formatMonthYearFromDate(dateStr: string): string {
  const [yStr, mStr] = dateStr.split('-');
  const y = parseInt(yStr, 10);
  const m = parseInt(mStr, 10);
  if (!Number.isFinite(y) || !Number.isFinite(m) || m < 1 || m > 12) {
    return getCurrentPayrollMonthLabel();
  }
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

export function getAvailablePayrollMonths(
  payroll: PayrollRecord[],
  revisions: SalaryRevisionRecord[],
  adjustments: PayrollAdjustment[]
): string[] {
  const baseMonths = [
    'June 2027',
    'May 2027',
    'April 2027',
    'March 2027',
    'February 2027',
    'January 2027',
    'December 2026',
    'November 2026',
    'October 2026',
    'September 2026',
    'August 2026',
    'July 2026',
    'June 2026',
    'May 2026',
    'April 2026',
    'March 2026',
    'February 2026',
    'January 2026',
    'December 2025',
  ];

  const monthSet = new Set<string>(baseMonths);
  // Always ensure the current system month and +/- 3 surrounding months are present
  const now = new Date();
  for (let offset = -3; offset <= 3; offset++) {
    const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    monthSet.add(getCurrentPayrollMonthLabel(d));
  }

  payroll.forEach((p) => p.monthYear && monthSet.add(p.monthYear));
  adjustments.forEach((a) => a.payrollMonth && monthSet.add(a.payrollMonth));
  revisions.forEach((r) => {
    if (r.effectiveFrom) {
      monthSet.add(formatMonthYearFromDate(r.effectiveFrom));
    }
  });

  return Array.from(monthSet).sort((a, b) => {
    const pa = parsePayrollMonthRange(a);
    const pb = parsePayrollMonthRange(b);
    if (pb.year !== pa.year) return pb.year - pa.year;
    return pb.monthIndex - pa.monthIndex;
  });
}

export function buildCompensationSnapshotFromEmployee(employee: Employee): CompensationSnapshot {
  const customEarnings = (employee.customComponents || [])
    .filter((c) => c.type === 'Earning' || c.type === 'Reimbursement')
    .reduce((sum, c) => sum + Math.max(0, Number(c.monthlyAmount) || 0), 0);
  const explicitOtherAllowances = Math.max(0, Number(employee.otherAllowances || 0));
  const otherComponents = explicitOtherAllowances + customEarnings;
  const basic = Math.max(0, Number(employee.basicSalary || 0));
  const hra = Math.max(0, Number(employee.hra || 0));
  const conveyance = Math.max(0, Number(employee.conveyanceAllowance || 0));
  const medical = Math.max(0, Number(employee.medicalAllowance || 0));
  const special = Math.max(0, Number(employee.specialAllowance || 0));
  const computedGross = basic + hra + conveyance + medical + special + otherComponents;
  const grossSalary = computedGross;
  const monthlyCtc =
    employee.monthlyCtc && employee.monthlyCtc > 0
      ? Math.round(employee.monthlyCtc)
      : grossSalary;
  const annualCtc =
    employee.annualCtc && employee.annualCtc > 0
      ? Math.round(employee.annualCtc)
      : monthlyCtc * 12;

  return {
    annualCtc,
    monthlyCtc,
    basicSalary: basic,
    hra,
    conveyanceAllowance: conveyance,
    medicalAllowance: medical,
    specialAllowance: special,
    otherComponents,
    grossSalary,
    designation: employee.designation,
  };
}

/**
 * Computes a complete, mathematically balanced monthly salary structure from Monthly Gross Salary
 * using the configured Company Salary Structure Policy.
 * Never allocates fixed allowances (e.g., Medical/Conveyance) onto a ₹0 salary.
 */
export function calculateSalaryStructureFromMonthlyGross(
  monthlyGross: number,
  policy: CompanySalaryPolicy = DEFAULT_COMPANY_SALARY_POLICY,
  designation = '',
  overrides?: Partial<CompensationSnapshot>
): CompensationSnapshot {
  const safeMonthlyGross = Math.max(0, Math.round(Number(monthlyGross) || 0));
  const hasExplicitPositiveOverride =
    (overrides?.basicSalary !== undefined && overrides.basicSalary > 0) ||
    (overrides?.hra !== undefined && overrides.hra > 0) ||
    (overrides?.conveyanceAllowance !== undefined && overrides.conveyanceAllowance > 0) ||
    (overrides?.medicalAllowance !== undefined && overrides.medicalAllowance > 0) ||
    (overrides?.specialAllowance !== undefined && overrides.specialAllowance > 0) ||
    (overrides?.otherComponents !== undefined && overrides.otherComponents > 0);

  if (safeMonthlyGross <= 0 && !hasExplicitPositiveOverride) {
    return {
      annualCtc: 0,
      monthlyCtc: 0,
      basicSalary: 0,
      hra: 0,
      conveyanceAllowance: 0,
      medicalAllowance: 0,
      specialAllowance: 0,
      otherComponents: 0,
      grossSalary: 0,
      designation,
    };
  }

  let basicSalary =
    overrides?.basicSalary !== undefined
      ? Math.max(0, Math.round(overrides.basicSalary))
      : policy.basicMode === 'percentage_of_gross'
      ? Math.round((safeMonthlyGross * Math.max(0, policy.basicValue)) / 100)
      : Math.max(0, Math.round(policy.basicValue));

  if (overrides?.basicSalary === undefined && safeMonthlyGross > 0 && basicSalary > safeMonthlyGross) {
    basicSalary = safeMonthlyGross;
  }

  let hra =
    overrides?.hra !== undefined
      ? Math.max(0, Math.round(overrides.hra))
      : policy.hraMode === 'percentage_of_basic'
      ? Math.round((basicSalary * Math.max(0, policy.hraValue)) / 100)
      : policy.hraMode === 'percentage_of_gross'
      ? Math.round((safeMonthlyGross * Math.max(0, policy.hraValue)) / 100)
      : Math.max(0, Math.round(policy.hraValue));

  if (overrides?.hra === undefined && safeMonthlyGross > 0 && basicSalary + hra > safeMonthlyGross) {
    hra = Math.max(0, safeMonthlyGross - basicSalary);
  }

  let conveyanceAllowance =
    overrides?.conveyanceAllowance !== undefined
      ? Math.max(0, Math.round(overrides.conveyanceAllowance))
      : policy.conveyanceMode === 'percentage_of_gross'
      ? Math.round((safeMonthlyGross * Math.max(0, policy.conveyanceValue)) / 100)
      : Math.max(0, Math.round(policy.conveyanceValue));

  let medicalAllowance =
    overrides?.medicalAllowance !== undefined
      ? Math.max(0, Math.round(overrides.medicalAllowance))
      : policy.medicalMode === 'percentage_of_gross'
      ? Math.round((safeMonthlyGross * Math.max(0, policy.medicalValue)) / 100)
      : Math.max(0, Math.round(policy.medicalValue));

  let otherComponents =
    overrides?.otherComponents !== undefined
      ? Math.max(0, Math.round(overrides.otherComponents))
      : policy.otherAllowancesMode === 'percentage_of_gross'
      ? Math.round((safeMonthlyGross * Math.max(0, policy.otherAllowancesValue)) / 100)
      : Math.max(0, Math.round(policy.otherAllowancesValue));

  // If fixed allowances exceed remaining gross after Basic + HRA and user didn't explicitly override them,
  // cap/scale them proportionally so total components strictly equal safeMonthlyGross.
  const noAllowanceOverride =
    overrides?.conveyanceAllowance === undefined &&
    overrides?.medicalAllowance === undefined &&
    overrides?.otherComponents === undefined &&
    overrides?.specialAllowance === undefined;

  if (safeMonthlyGross > 0 && noAllowanceOverride && policy.specialAllowanceMode === 'balancing') {
    const remainingAfterBasicHra = Math.max(0, safeMonthlyGross - basicSalary - hra);
    const fixedSum = conveyanceAllowance + medicalAllowance + otherComponents;
    if (fixedSum > remainingAfterBasicHra) {
      if (remainingAfterBasicHra === 0 || fixedSum === 0) {
        conveyanceAllowance = 0;
        medicalAllowance = 0;
        otherComponents = 0;
      } else {
        const ratio = remainingAfterBasicHra / fixedSum;
        conveyanceAllowance = Math.floor(conveyanceAllowance * ratio);
        medicalAllowance = Math.floor(medicalAllowance * ratio);
        otherComponents = Math.max(0, remainingAfterBasicHra - conveyanceAllowance - medicalAllowance);
      }
    }
  }

  const specialAllowance =
    overrides?.specialAllowance !== undefined
      ? Math.max(0, Math.round(overrides.specialAllowance))
      : policy.specialAllowanceMode === 'balancing'
      ? Math.max(
          0,
          safeMonthlyGross - basicSalary - hra - conveyanceAllowance - medicalAllowance - otherComponents
        )
      : policy.specialAllowanceMode === 'percentage_of_gross'
      ? Math.round((safeMonthlyGross * Math.max(0, policy.specialAllowanceValue)) / 100)
      : Math.max(0, Math.round(policy.specialAllowanceValue));

  const grossSalary =
    basicSalary + hra + conveyanceAllowance + medicalAllowance + specialAllowance + otherComponents;
  const annualCtc =
    overrides?.annualCtc !== undefined && overrides.annualCtc > 0
      ? Math.round(overrides.annualCtc)
      : grossSalary * 12;
  const monthlyCtc =
    overrides?.monthlyCtc !== undefined && overrides.monthlyCtc > 0
      ? Math.round(overrides.monthlyCtc)
      : grossSalary;

  return {
    annualCtc,
    monthlyCtc,
    basicSalary,
    hra,
    conveyanceAllowance,
    medicalAllowance,
    specialAllowance,
    otherComponents,
    grossSalary,
    designation,
  };
}

export function buildCompensationBreakdownFromAnnualCtc(
  annualCtc: number,
  designation: string,
  overrides?: Partial<CompensationSnapshot>,
  policy: CompanySalaryPolicy = DEFAULT_COMPANY_SALARY_POLICY
): CompensationSnapshot {
  const safeAnnual = Math.max(0, Math.round(Number(annualCtc) || 0));
  const monthlyGross = Math.round(safeAnnual / 12);
  const computed = calculateSalaryStructureFromMonthlyGross(monthlyGross, policy, designation, {
    ...overrides,
    annualCtc: safeAnnual > 0 ? safeAnnual : overrides?.annualCtc,
    monthlyCtc: monthlyGross > 0 ? monthlyGross : overrides?.monthlyCtc,
  });
  return {
    ...computed,
    annualCtc: safeAnnual > 0 ? safeAnnual : computed.grossSalary * 12,
    monthlyCtc: monthlyGross > 0 ? monthlyGross : computed.grossSalary,
  };
}

/**
 * Validates an employee's salary structure completeness, mathematical totals,
 * and checks for single-allowance misallocation (e.g., Basic = 0 with entire salary in Medical Allowance).
 */
export function validateSalaryStructure(
  snapshot: Partial<CompensationSnapshot>
): SalaryStructureValidationResult {
  const basic = Number(snapshot.basicSalary ?? 0);
  const hra = Number(snapshot.hra ?? 0);
  const conveyance = Number(snapshot.conveyanceAllowance ?? 0);
  const medical = Number(snapshot.medicalAllowance ?? 0);
  const special = Number(snapshot.specialAllowance ?? 0);
  const other = Number(snapshot.otherComponents ?? 0);

  const errors: string[] = [];
  const warnings: string[] = [];

  if (
    !Number.isFinite(basic) ||
    !Number.isFinite(hra) ||
    !Number.isFinite(conveyance) ||
    !Number.isFinite(medical) ||
    !Number.isFinite(special) ||
    !Number.isFinite(other)
  ) {
    errors.push('Salary components must be valid numeric amounts.');
  }

  if (basic < 0 || hra < 0 || conveyance < 0 || medical < 0 || special < 0 || other < 0) {
    errors.push('Salary components cannot be negative.');
  }

  const computedGross = Math.round(
    Math.max(0, basic) +
      Math.max(0, hra) +
      Math.max(0, conveyance) +
      Math.max(0, medical) +
      Math.max(0, special) +
      Math.max(0, other)
  );

  const declaredGross =
    snapshot.grossSalary !== undefined && Number.isFinite(Number(snapshot.grossSalary))
      ? Math.round(Number(snapshot.grossSalary))
      : computedGross;

  const isMisallocated =
    basic <= 0 && (medical > 0 || conveyance > 0 || special > 0 || other > 0 || declaredGross > 0);
  const isUnconfigured = computedGross <= 0 || basic <= 0 || isMisallocated;

  if (isMisallocated) {
    errors.push(
      'Invalid salary structure: Basic Salary is ₹0 while allowances are populated. Do not assign gross salary solely to Medical or a single allowance.'
    );
  } else if (computedGross <= 0 || basic <= 0) {
    errors.push(MISSING_SALARY_STRUCTURE_WARNING);
  }

  if (
    snapshot.grossSalary !== undefined &&
    declaredGross > 0 &&
    computedGross > 0 &&
    Math.abs(declaredGross - computedGross) > 1
  ) {
    errors.push(
      `Gross Salary (₹${declaredGross.toLocaleString('en-IN')}) does not match the sum of earning components (₹${computedGross.toLocaleString('en-IN')}).`
    );
  }

  if (basic > 0 && hra === 0 && computedGross >= 15000) {
    warnings.push('HRA is currently ₹0 — verify whether HRA should be configured under company salary policy.');
  }

  return {
    valid: errors.length === 0,
    isUnconfigured,
    isMisallocated,
    computedGross,
    errors,
    warnings,
  };
}

/**
 * Resolves the active compensation structure for a given employee & payroll month (or ISO date)
 * strictly respecting revision effective dates so historical/pre-revision months keep the old salary
 * and months on/after effectiveFrom use the revised salary.
 */
export function resolveEffectiveCompensationForDate(
  employee: Employee,
  revisions: SalaryRevisionRecord[],
  targetDateIso: string
): {
  snapshot: CompensationSnapshot;
  appliedRevision?: SalaryRevisionRecord;
} {
  const approvedOrEffective = revisions
    .filter(
      (r) =>
        r.employeeId === employee.id &&
        (r.status === 'Approved' || r.status === 'Effective')
    )
    .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));

  if (approvedOrEffective.length === 0) {
    return { snapshot: buildCompensationSnapshotFromEmployee(employee) };
  }

  // Find latest revision effective on or before targetDateIso
  let activeRev: SalaryRevisionRecord | undefined;
  for (const rev of approvedOrEffective) {
    if (rev.effectiveFrom <= targetDateIso) {
      activeRev = rev;
    }
  }

  if (activeRev) {
    return {
      snapshot: activeRev.newStructure,
      appliedRevision: activeRev,
    };
  }

  // Target date is BEFORE the earliest approved revision -> preserve the pre-revision baseline
  return {
    snapshot: approvedOrEffective[0].previousStructure,
  };
}

export function resolveEffectiveCompensationForMonth(
  employee: Employee,
  revisions: SalaryRevisionRecord[],
  monthYear: string
): {
  snapshot: CompensationSnapshot;
  appliedRevision?: SalaryRevisionRecord;
} {
  const { lastDay } = parsePayrollMonthRange(monthYear);
  return resolveEffectiveCompensationForDate(employee, revisions, lastDay);
}

/**
 * Indian Income Tax monthly TDS estimation respecting New vs Old tax regime.
 */
export function calculateMonthlyTds(
  annualGrossIncome: number,
  taxRegime: 'New' | 'Old' = 'New'
): number {
  const standardDeduction = taxRegime === 'New' ? 75000 : 50000;
  const taxable = Math.max(0, annualGrossIncome - standardDeduction);
  let annualTax = 0;

  if (taxRegime === 'New') {
    // Official India New Tax Regime slabs (Finance Act 2025 — FY 2025-26 / FY 2026-27)
    // Standard Deduction ₹75,000 + Section 87A rebate up to ₹12,00,000 taxable (₹12,75,000 salaried gross)
    if (taxable <= 1200000) {
      annualTax = 0;
    } else {
      let slabTax = 0;
      if (taxable > 400000) slabTax += Math.min(taxable - 400000, 400000) * 0.05;
      if (taxable > 800000) slabTax += Math.min(taxable - 800000, 400000) * 0.1;
      if (taxable > 1200000) slabTax += Math.min(taxable - 1200000, 400000) * 0.15;
      if (taxable > 1600000) slabTax += Math.min(taxable - 1600000, 400000) * 0.2;
      if (taxable > 2000000) slabTax += Math.min(taxable - 2000000, 400000) * 0.25;
      if (taxable > 2400000) slabTax += (taxable - 2400000) * 0.3;
      // Section 87A marginal relief: tax before cess cannot exceed income above ₹12,00,000
      annualTax = Math.min(slabTax, taxable - 1200000);
    }
  } else {
    // Old Regime slabs
    if (taxable <= 500000) {
      annualTax = 0;
    } else {
      if (taxable > 250000) annualTax += Math.min(taxable - 250000, 250000) * 0.05;
      if (taxable > 500000) annualTax += Math.min(taxable - 500000, 500000) * 0.2;
      if (taxable > 1000000) annualTax += (taxable - 1000000) * 0.3;
    }
  }

  // Add 4% Health & Education Cess
  const withCess = annualTax * 1.04;
  return Math.round(withCess / 12);
}

/**
 * Configurable Indian Statutory Gratuity Calculator (Payment of Gratuity Act / Code on Social Security, 2020).
 * - Rounds service fractions > 6 months up to next completed year.
 * - Regular employees: >= 5 years continuous service (waived on death/disablement).
 * - Fixed-term employees (FTE): pro-rata eligible >= 1 year.
 * - Enforces configurable statutory tax-free ceiling (default ₹20,00,000).
 */
export function calculateStatutoryGratuity(params: {
  lastDrawnBasicPlusDa: number;
  yearsOfService: number;
  isFixedTerm?: boolean;
  waiveMinimumService?: boolean;
  statutoryCeiling?: number;
}): {
  eligible: boolean;
  completedYears: number;
  rawAmount: number;
  payableAmount: number;
  ceilingApplied: boolean;
} {
  const wage = Math.max(0, Number(params.lastDrawnBasicPlusDa) || 0);
  const rawYears = Math.max(0, Number(params.yearsOfService) || 0);
  const wholeYears = Math.floor(rawYears);
  const fraction = rawYears - wholeYears;
  const completedYears = fraction > 0.5 ? wholeYears + 1 : wholeYears;

  const minYears = params.isFixedTerm ? 1 : 5;
  const eligible = Boolean(params.waiveMinimumService) || rawYears >= minYears;
  if (!eligible || wage <= 0 || completedYears <= 0) {
    return { eligible: false, completedYears: 0, rawAmount: 0, payableAmount: 0, ceilingApplied: false };
  }

  const rawAmount = Math.round((wage * 15 * completedYears) / 26);
  const ceiling = params.statutoryCeiling ?? 2000000;
  const ceilingApplied = ceiling > 0 && rawAmount > ceiling;
  const payableAmount = ceilingApplied ? ceiling : rawAmount;

  return { eligible: true, completedYears, rawAmount, payableAmount, ceilingApplied };
}

/**
 * Configurable Indian Statutory Bonus Calculator (Payment of Bonus Act / Code on Wages, 2019).
 * - Eligibility wage ceiling: ₹21,000/month (configurable).
 * - Calculation wage ceiling: max(₹7,000, minimumWage) capped by actual monthly wage.
 * - Statutory rate clamped between 8.33% (minimum) and 20% (maximum).
 */
export function calculateStatutoryBonus(params: {
  monthlyWage: number;
  monthsWorked?: number;
  bonusRatePct?: number;
  eligibilityCeiling?: number;
  calculationCeiling?: number;
}): {
  eligible: boolean;
  appliedRatePct: number;
  calculationBaseMonthly: number;
  annualBonusAmount: number;
} {
  const wage = Math.max(0, Number(params.monthlyWage) || 0);
  const months = Math.min(12, Math.max(0, Number(params.monthsWorked ?? 12)));
  const eligibilityCeiling = params.eligibilityCeiling ?? 21000;
  const calculationCeiling = params.calculationCeiling ?? 7000;
  const appliedRatePct = Math.min(20, Math.max(8.33, Number(params.bonusRatePct ?? 8.33)));

  if (wage <= 0 || wage > eligibilityCeiling || months <= 0) {
    return { eligible: false, appliedRatePct, calculationBaseMonthly: 0, annualBonusAmount: 0 };
  }

  const calculationBaseMonthly = Math.min(wage, calculationCeiling);
  const annualBonusAmount = Math.round((calculationBaseMonthly * months * appliedRatePct) / 100);
  return { eligible: true, appliedRatePct, calculationBaseMonthly, annualBonusAmount };
}

/**
 * Computes a complete, auditable PayrollRecord for an employee for a target month.
 */
export function computeEmployeePayrollRecord(params: {
  employee: Employee;
  monthYear: string;
  revisions: SalaryRevisionRecord[];
  adjustments: PayrollAdjustment[];
  loans: EmployeeLoanRecord[];
  allowanceRules: AllowanceRule[];
  attendance: AttendanceRecord[];
  attendanceRules: AttendanceRulesConfig;
  leaveRequests?: LeaveRequest[];
  generatedBy: string;
  existingDraftId?: string;
  payRunId?: string;
  initialStatus?: PayrollRecord['status'];
  employeeMapping?: EmployeeMappingRecord;
  statutoryConfig?: StatutoryPayrollConfig;
  lastWorkingDay?: string;
}): PayrollRecord {
  const {
    employee,
    monthYear,
    revisions,
    adjustments,
    loans,
    allowanceRules,
    attendance,
    attendanceRules,
    leaveRequests = [],
    generatedBy,
    existingDraftId,
    payRunId,
    initialStatus = 'Calculated',
    employeeMapping,
    statutoryConfig = DEFAULT_STATUTORY_CONFIG,
    lastWorkingDay,
  } = params;

  const { daysInMonth, monthPrefix, firstDay, lastDay } = parsePayrollMonthRange(monthYear);
  const { snapshot, appliedRevision } = resolveEffectiveCompensationForMonth(
    employee,
    revisions,
    monthYear
  );

  // Mid-month joining & mid-month leaving proration:
  // Clamp active service window [startDay .. endDay] within the target pay month
  const rawJoinDate = (employee.joiningDate || employee.dateOfJoining || '').trim().slice(0, 10);
  const rawExitDate = (lastWorkingDay || '').trim().slice(0, 10);
  let activeStartDay = 1;
  let activeEndDay = daysInMonth;

  if (/^\d{4}-\d{2}-\d{2}$/.test(rawJoinDate) && rawJoinDate > firstDay && rawJoinDate <= lastDay) {
    const joinDay = Number(rawJoinDate.slice(8, 10));
    if (Number.isFinite(joinDay) && joinDay >= 1 && joinDay <= daysInMonth) {
      activeStartDay = joinDay;
    }
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(rawExitDate) && rawExitDate >= firstDay && rawExitDate < lastDay) {
    const exitDay = Number(rawExitDate.slice(8, 10));
    if (Number.isFinite(exitDay) && exitDay >= 1 && exitDay <= daysInMonth) {
      activeEndDay = exitDay;
    }
  }

  let eligibleDaysInMonth = Math.max(0, activeEndDay - activeStartDay + 1);
  if (
    (/^\d{4}-\d{2}-\d{2}$/.test(rawJoinDate) && rawJoinDate > lastDay) ||
    (/^\d{4}-\d{2}-\d{2}$/.test(rawExitDate) && rawExitDate < firstDay)
  ) {
    eligibleDaysInMonth = 0;
  }

  const prorationRatio = daysInMonth > 0 ? eligibleDaysInMonth / daysInMonth : 1;
  const prorate = (amount: number) =>
    prorationRatio < 1 ? Math.round(amount * prorationRatio) : Math.round(amount);

  // 1. Base Compensation from Effective Structure (prorated if mid-month joiner)
  const basic = prorate(snapshot.basicSalary);
  const hra = prorate(snapshot.hra);
  const conveyance = prorate(snapshot.conveyanceAllowance);
  const medicalAllowance = prorate(snapshot.medicalAllowance || 0);
  const specialAllowance = prorate(snapshot.specialAllowance);

  // 2. Employee custom components (earnings & deductions)
  const customEarningItems: { name: string; amount: number }[] = [];
  let customEarningsTotal = 0;
  let customDeductionsTotal = 0;

  (employee.customComponents || []).forEach((comp) => {
    const amt = prorate(Number(comp.monthlyAmount) || 0);
    if (amt <= 0) return;
    if (comp.type === 'Earning' || comp.type === 'Reimbursement') {
      customEarningItems.push({ name: comp.name, amount: amt });
      customEarningsTotal += amt;
    } else if (comp.type === 'Deduction') {
      customDeductionsTotal += amt;
    }
  });

  // 3. Connected AllowancesModule rules (company-wide rules + approved employee-specific recurring/one-time allowances)
  const coreCodes = new Set(['BASIC', 'HRA', 'CONV', 'SPECIAL_ALW']);
  allowanceRules.forEach((rule) => {
    if (rule.scope === 'employee') {
      if (rule.employeeId !== employee.id) return;
      if (rule.status && rule.status !== 'Approved') return;
      if (!rule.monthlyAmount || rule.monthlyAmount <= 0) return;

      const effFrom = (rule.effectiveFrom || '').trim().slice(0, 10);
      const effTo = (rule.effectiveTo || '').trim().slice(0, 10);

      if (rule.frequency === 'One-Time') {
        // One-time allowance applies only in the month containing effectiveFrom (not prorated)
        if (!effFrom || effFrom < firstDay || effFrom > lastDay) return;
        const amt = Math.round(rule.monthlyAmount);
        customEarningItems.push({
          name: `${rule.allowanceType || rule.name} (One-Time)`,
          amount: amt,
        });
        customEarningsTotal += amt;
        return;
      }

      // Recurring employee allowance overlaps payroll month [firstDay, lastDay]
      if (effFrom && effFrom > lastDay) return;
      if (effTo && effTo < firstDay) return;
      const amt = prorate(rule.monthlyAmount);
      customEarningItems.push({
        name: rule.name || rule.allowanceType || 'Staff Allowance',
        amount: amt,
      });
      customEarningsTotal += amt;
      return;
    }

    if (coreCodes.has(rule.code)) return;
    if (rule.applyToAllEmployees && rule.monthlyAmount && rule.monthlyAmount > 0) {
      const amt = prorate(rule.monthlyAmount);
      customEarningItems.push({ name: rule.name, amount: amt });
      customEarningsTotal += amt;
    }
  });

  // Ensure snapshot.otherComponents is reflected if revision added other components beyond customComponents
  const proratedOther = prorate(snapshot.otherComponents);
  if (proratedOther > customEarningsTotal) {
    const diff = proratedOther - customEarningsTotal;
    customEarningItems.push({ name: 'Other Compensation Allowance', amount: diff });
    customEarningsTotal += diff;
  }

  // 4. Attendance & Approved Leave / LOP rules for the selected payroll month only
  const monthAttendance = attendance.filter(
    (a) => a.employeeId === employee.id && a.date.startsWith(monthPrefix)
  );
  const attCalc =
    monthAttendance.length > 0
      ? calculateAttendanceDeductionsForEmployee(employee, monthAttendance, attendanceRules)
      : {
          absentCount: 0,
          halfDayCount: 0,
          lateCount: 0,
          earlyExitCount: 0,
          totalAttendanceDeduction: 0,
          overtimePayAmount: 0,
        };

  // Approved leaves overlapping this payroll month
  let paidLeaveDays = 0;
  let unpaidLeaveDays = 0;
  leaveRequests.forEach((lr) => {
    if (lr.employeeId !== employee.id || lr.status !== 'approved') return;
    if (!lr.fromDate || !lr.toDate) return;
    if (lr.toDate < firstDay || lr.fromDate > lastDay) return;
    const overlapStart = lr.fromDate > firstDay ? lr.fromDate : firstDay;
    const overlapEnd = lr.toDate < lastDay ? lr.toDate : lastDay;
    const startMs = new Date(`${overlapStart}T00:00:00`).getTime();
    const endMs = new Date(`${overlapEnd}T00:00:00`).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) return;
    const overlapDays = Math.round((endMs - startMs) / (1000 * 60 * 60 * 24)) + 1;
    const typeLower = (lr.leaveType || '').toLowerCase();
    if (
      typeLower.includes('lwp') ||
      typeLower.includes('lop') ||
      typeLower.includes('unpaid') ||
      typeLower.includes('loss of pay')
    ) {
      unpaidLeaveDays += overlapDays;
    } else {
      paidLeaveDays += overlapDays;
    }
  });

  // LOP days from unpaid leaves beyond already-counted absent attendance rows
  const extraLopDays = Math.max(0, unpaidLeaveDays - attCalc.absentCount);
  const perDayGross = daysInMonth > 0 ? snapshot.grossSalary / daysInMonth : 0;
  const lopDeduction = extraLopDays > 0 ? Math.round(extraLopDays * perDayGross) : 0;

  const attendanceDeduction = Math.round((attCalc.totalAttendanceDeduction || 0) + lopDeduction);
  const attendanceOvertimePay = Math.round(attCalc.overtimePayAmount || 0);
  const lopDays = attCalc.absentCount + extraLopDays;

  // 5. Approved Payroll Adjustments for this employee & month (include 'Approved' or already 'Applied' to this draft)
  const eligibleAdjustments = adjustments.filter(
    (adj) =>
      adj.employeeId === employee.id &&
      adj.payrollMonth === monthYear &&
      (adj.status === 'Approved' ||
        (adj.status === 'Applied' && existingDraftId && adj.appliedPayrollId === existingDraftId))
  );

  let bonus = 0;
  let incentive = 0;
  let overtimeAdj = 0;
  let arrears = 0;
  let reimbursement = 0;
  let otherEarningsAdj = 0;

  let penaltyDeduction = 0;
  let advanceRecovery = 0;
  let loanRecoveryAdj = 0;
  let otherDeductionsAdj = 0;

  eligibleAdjustments.forEach((adj) => {
    const amt = Math.max(0, Math.round(adj.amount));
    if (adj.category === 'Earning') {
      if (adj.type === 'Bonus' || adj.type === 'Performance Bonus') {
        bonus += amt;
      } else if (adj.type === 'Incentive' || adj.type === 'Commission') {
        incentive += amt;
      } else if (adj.type === 'Overtime') {
        overtimeAdj += amt;
      } else if (adj.type === 'Arrears') {
        arrears += amt;
      } else if (adj.type === 'Reimbursement') {
        reimbursement += amt;
      } else {
        otherEarningsAdj += amt;
      }
    } else {
      if (adj.type === 'Penalty') {
        penaltyDeduction += amt;
      } else if (adj.type === 'Advance Recovery') {
        advanceRecovery += amt;
      } else if (adj.type === 'Loan Recovery') {
        loanRecoveryAdj += amt;
      } else {
        otherDeductionsAdj += amt;
      }
    }
  });

  const overtimePay = attendanceOvertimePay + overtimeAdj;
  const otherEarnings = customEarningsTotal + otherEarningsAdj;

  // 6. Approved / Active Loans from Expenses & Loans module (prevent duplicate deduction in same month)
  const activeLoans = loans.filter(
    (l) =>
      l.employeeId === employee.id &&
      (l.status === 'Active' || l.status === 'Approved') &&
      l.remaining > 0 &&
      !(l.appliedPayrollMonths || []).includes(monthYear)
  );
  let moduleLoanEmiTotal = 0;
  const appliedLoanIds: string[] = [];
  activeLoans.forEach((loan) => {
    const installment = Math.min(Math.round(loan.monthlyEmi), Math.round(loan.remaining));
    if (installment > 0) {
      moduleLoanEmiTotal += installment;
      appliedLoanIds.push(loan.id);
    }
  });

  const loanDeduction = moduleLoanEmiTotal + loanRecoveryAdj;

  // 7. Gross Earnings
  const grossEarnings =
    basic +
    hra +
    conveyance +
    medicalAllowance +
    specialAllowance +
    bonus +
    incentive +
    overtimePay +
    arrears +
    reimbursement +
    otherEarnings;

  // 8. Statutory Deductions & Employer Contributions (respecting effectiveFrom & Employee Statutory Mapping)
  const resolvedStatutory = resolveEffectiveStatutoryForMonth(
    employee,
    employeeMapping,
    monthYear,
    statutoryConfig
  );

  const statCalc = calculateStatutoryContributions({
    basic,
    grossEarnings,
    pfApplicable: resolvedStatutory.pfApplicable,
    pfContributionBasis: resolvedStatutory.pfContributionBasis,
    pfWage: resolvedStatutory.pfWage,
    employeePfRate: resolvedStatutory.employeePfRate,
    employerPfRate: resolvedStatutory.employerPfRate,
    epsApplicable: resolvedStatutory.epsApplicable,
    esiApplicable: resolvedStatutory.esiApplicable,
    esiContributionBasis: resolvedStatutory.esiContributionBasis,
    esiWage: resolvedStatutory.esiWage,
    employeeEsiRate: resolvedStatutory.employeeEsiRate,
    employerEsiRate: resolvedStatutory.employerEsiRate,
    config: statutoryConfig,
  });

  const pfApplicable = statCalc.pfApplicable;
  const esiApplicable = resolvedStatutory.esiApplicable;
  const ptApplicable = resolvedStatutory.ptApplicable;
  const tdsApplicable = resolvedStatutory.tdsApplicable;
  const taxRegime = resolvedStatutory.taxRegime;

  const pfEmployee = statCalc.pfEmployee;
  const esiEmployee = statCalc.esiEmployee;
  const pfEmployer = statCalc.pfEmployer;
  const epsEmployer = statCalc.epsEmployer;
  const esiEmployer = statCalc.esiEmployer;
  const totalEmployerContributions = statCalc.totalEmployerContributions;

  const resolvedBranch = resolveEffectiveBranchForMonth(employee, employeeMapping, monthYear);
  const resolvedBranchMeta = getBranchById(resolvedBranch.branchId);
  const isOdishaBranch = (resolvedBranchMeta?.state || 'Odisha').toLowerCase() === 'odisha';
  const { monthIndex } = parsePayrollMonthRange(monthYear);

  let profTax = 0;
  if (ptApplicable && grossEarnings > 0) {
    if (isOdishaBranch) {
      // Odisha repealed Professional Tax effective April 1, 2026
      if (firstDay >= '2026-04-01') {
        profTax = 0;
      } else {
        const annualizedGross = grossEarnings * 12;
        if (annualizedGross > 300000) {
          profTax = monthIndex === 1 ? 300 : 200;
        } else if (annualizedGross > 160000) {
          profTax = 125;
        }
      }
    } else if (grossEarnings > statutoryConfig.ptThreshold) {
      profTax = statutoryConfig.ptAmount;
    }
  }
  const tds = tdsApplicable ? calculateMonthlyTds(grossEarnings * 12, taxRegime) : 0;

  const otherDeductions = customDeductionsTotal + otherDeductionsAdj;

  // CRITICAL: Only EMPLOYEE deductions are included in totalDeductions and subtracted from Net Salary.
  // Employer PF/ESI contributions are stored separately and NEVER subtracted from employee Net Salary.
  const totalDeductions =
    pfEmployee +
    esiEmployee +
    profTax +
    tds +
    loanDeduction +
    advanceRecovery +
    penaltyDeduction +
    attendanceDeduction +
    otherDeductions;

  const rawNetSalary = grossEarnings - totalDeductions;
  const netSalary = Math.max(0, rawNetSalary);
  const daysPresent = Math.max(0, eligibleDaysInMonth - lopDays - attCalc.halfDayCount * 0.5);

  const salaryPaymentMethod = resolveSalaryPaymentMethod(employee);
  const isCash = salaryPaymentMethod === 'Cash';
  const cleanUan = (resolvedStatutory.pfUanNumber || '').trim();
  const pfUanMasked =
    !pfApplicable
      ? 'Not Applicable'
      : cleanUan && cleanUan.toUpperCase() !== 'N/A'
      ? `UAN ****${cleanUan.slice(-4)}`
      : 'Not Configured';

  return {
    id: existingDraftId || `PAY-${monthPrefix.replace('-', '')}-${employee.id}-${Date.now().toString().slice(-4)}`,
    payRunId,
    employeeId: employee.id,
    employeeName: employee.fullName,
    employeeCode: employee.employeeCode,
    designation: snapshot.designation || employee.designation,
    department: employee.department,
    branch: resolvedBranch.branchId,
    branchId: resolvedBranch.branchId,
    branchName: resolvedBranch.branchName,
    branchAddress: resolvedBranch.branchAddress,
    monthYear,
    daysPresent,
    totalWorkingDays: daysInMonth,
    paidLeaveDays,
    unpaidLeaveDays,
    lopDays,
    basic,
    hra,
    conveyance,
    medicalAllowance,
    specialAllowance,
    otherAllowances: proratedOther,
    bonus,
    incentive,
    overtimePay,
    arrears,
    reimbursement,
    otherEarnings,
    customEarnings: customEarningItems,
    grossEarnings,
    salaryStructureConfigured: validateSalaryStructure(snapshot).valid,
    pfEmployee,
    esiEmployee,
    profTax,
    tds,
    loanDeduction,
    advanceRecovery,
    penaltyDeduction,
    attendanceDeduction,
    otherDeductions,
    totalDeductions,
    pfEmployer,
    epsEmployer,
    esiEmployer,
    totalEmployerContributions,
    netSalary,
    rawNetSalary,
    status: initialStatus,
    // IMPORTANT: Never stamp disbursementDate on generation — Payroll Generated != Salary Paid
    disbursementDate: undefined,
    salaryPaymentMethod,
    bankName: isCash ? 'N/A' : employee.bankName,
    accountHolderName: isCash ? employee.fullName : employee.accountHolderName || employee.fullName,
    bankAccountMasked: isCash
      ? 'N/A'
      : formatBankAccountMasked(employee.bankName, employee.accountNumber),
    ifscCode: isCash ? 'N/A' : employee.ifscCode,
    bankBranch: isCash ? 'N/A' : employee.bankBranch || 'Main Branch',
    accountType: employee.accountType || 'Salary Account',
    bankVerificationStatus: employee.bankVerificationStatus || 'Pending',
    paymentMode: salaryPaymentMethod === 'Cheque' ? 'Cheque' : isCash ? 'Other' : employee.paymentMode || 'NEFT',
    pfUanMasked,
    // Immutable Statutory Snapshot for Payslips & Historical Integrity
    pfMemberId: pfApplicable ? resolvedStatutory.pfMemberId : undefined,
    pfUanNumber: pfApplicable ? resolvedStatutory.pfUanNumber : undefined,
    pfWage: statCalc.pfBaseWage,
    pfContributionBasis: resolvedStatutory.pfContributionBasis,
    employeePfRate: pfApplicable ? resolvedStatutory.employeePfRate : 0,
    employerPfRate: pfApplicable ? resolvedStatutory.employerPfRate : 0,
    epsApplicable: pfApplicable ? resolvedStatutory.epsApplicable : false,
    pfEstablishmentCode: pfApplicable ? resolvedStatutory.pfEstablishmentCode : undefined,
    esiNumber: esiApplicable ? resolvedStatutory.esiNumber : undefined,
    esiWage: statCalc.esiBaseWage,
    esiContributionBasis: resolvedStatutory.esiContributionBasis,
    employeeEsiRate: esiApplicable ? resolvedStatutory.employeeEsiRate : 0,
    employerEsiRate: esiApplicable ? resolvedStatutory.employerEsiRate : 0,
    salaryRevisionId: appliedRevision?.id,
    appliedAdjustmentIds: eligibleAdjustments.map((a) => a.id),
    appliedAdjustments: eligibleAdjustments.map((a) => ({
      id: a.id,
      type: a.type,
      category: a.category,
      amount: a.amount,
      reason: a.reason,
    })),
    appliedLoanIds,
    taxRegime,
    pfApplicable,
    esiApplicable,
    ptApplicable,
    tdsApplicable,
    generatedAt: new Date().toISOString().split('T')[0],
    generatedBy,
    isFinalized: false,
  };
}

/**
 * Runs enterprise pre-approval payroll validation checks across all records in a Pay Run.
 * Blocks approval/finalization when critical errors exist; surfaces actionable warnings.
 */
export function validatePayrollRecordsForRun(params: {
  records: PayrollRecord[];
  employees: Employee[];
  employeeMappings: Record<string, EmployeeMappingRecord>;
  salaryRevisions: SalaryRevisionRecord[];
  payrollAdjustments: PayrollAdjustment[];
  monthYear: string;
}): PayrollValidationSummary {
  const { records, employees, employeeMappings, salaryRevisions, payrollAdjustments, monthYear } = params;
  const empMap = new Map(employees.map((e) => [e.id, e]));
  const issues: PayrollValidationIssue[] = [];
  const issuesByEmployee: Record<string, PayrollValidationIssue[]> = {};
  const seenEmployeeCounts = new Map<string, number>();

  records.forEach((rec) => {
    seenEmployeeCounts.set(rec.employeeId, (seenEmployeeCounts.get(rec.employeeId) || 0) + 1);
  });

  const { lastDay } = parsePayrollMonthRange(monthYear);

  const pushIssue = (rec: PayrollRecord, issue: Omit<PayrollValidationIssue, 'id' | 'employeeId' | 'employeeName' | 'branchId' | 'branchName'>) => {
    const branchId = rec.branchId || rec.branch;
    const branchName = rec.branchName || getBranchNameById(branchId);
    const fullIssue: PayrollValidationIssue = {
      id: `VAL-${rec.employeeId}-${issue.code}-${issues.length + 1}`,
      employeeId: rec.employeeId,
      employeeName: rec.employeeName,
      branchId,
      branchName,
      ...issue,
    };
    issues.push(fullIssue);
    if (!issuesByEmployee[rec.employeeId]) issuesByEmployee[rec.employeeId] = [];
    issuesByEmployee[rec.employeeId].push(fullIssue);
  };

  records.forEach((rec) => {
    const emp = empMap.get(rec.employeeId);
    const method: SalaryPaymentMethod = rec.salaryPaymentMethod || (emp ? resolveSalaryPaymentMethod(emp) : 'Bank Transfer');

    // 1. Duplicate payroll record check
    if ((seenEmployeeCounts.get(rec.employeeId) || 0) > 1) {
      pushIssue(rec, {
        severity: 'error',
        code: 'DUPLICATE_PAYROLL',
        message: `Duplicate payroll record found for ${rec.employeeName} in ${monthYear}.`,
      });
    }

    // 2. Inactive / Terminated / Resigned employee check
    if (emp && ['Resigned', 'Terminated', 'Inactive'].includes(emp.status)) {
      pushIssue(rec, {
        severity: 'error',
        code: 'INACTIVE_EMPLOYEE',
        message: `Employee status is "${emp.status}" — verify F&F settlement before approving regular payroll.`,
      });
    }

    // 3. Missing branch check
    if (!rec.branch && !rec.branchId) {
      pushIssue(rec, {
        severity: 'error',
        code: 'MISSING_BRANCH',
        message: 'Employee has no assigned branch for this payroll period.',
      });
    }

    // 4. Missing, zero-Basic, or misallocated single-allowance salary structure check
    const empSnap = emp ? buildCompensationSnapshotFromEmployee(emp) : undefined;
    const empStructCheck = empSnap ? validateSalaryStructure(empSnap) : undefined;
    const recStructCheck = validateSalaryStructure({
      basicSalary: rec.basic,
      hra: rec.hra,
      conveyanceAllowance: rec.conveyance,
      medicalAllowance: rec.medicalAllowance || 0,
      specialAllowance: rec.specialAllowance,
      otherComponents: rec.otherEarnings || rec.otherAllowances || 0,
      grossSalary:
        rec.basic +
        rec.hra +
        rec.conveyance +
        (rec.medicalAllowance || 0) +
        rec.specialAllowance +
        (rec.otherEarnings || rec.otherAllowances || 0),
    });

    if (
      rec.grossEarnings <= 0 ||
      rec.basic <= 0 ||
      recStructCheck.isUnconfigured ||
      recStructCheck.isMisallocated ||
      (empStructCheck && empStructCheck.isUnconfigured)
    ) {
      pushIssue(rec, {
        severity: 'error',
        code: 'MISSING_SALARY_STRUCTURE',
        message: MISSING_SALARY_STRUCTURE_WARNING,
      });
    }

    // 5. Negative net salary check
    const rawNet = rec.rawNetSalary !== undefined ? rec.rawNetSalary : rec.grossEarnings - rec.totalDeductions;
    if (rawNet < 0) {
      pushIssue(rec, {
        severity: 'error',
        code: 'NEGATIVE_NET_SALARY',
        message: `Deductions (₹${rec.totalDeductions.toLocaleString('en-IN')}) exceed Gross Earnings (₹${rec.grossEarnings.toLocaleString('en-IN')}).`,
      });
    }

    // 6. Bank details validation (for Bank Transfer only — Cash/Cheque do not require employee bank)
    if (method === 'Bank Transfer') {
      const bankName = (emp?.bankName || rec.bankName || '').trim();
      const accountNo = (emp?.accountNumber || '').trim();
      const ifsc = (emp?.ifscCode || rec.ifscCode || '').trim();
      const hasValidBank =
        Boolean(bankName && bankName !== 'N/A') &&
        Boolean((accountNo && accountNo !== 'PENDING-KYC') || (rec.bankAccountMasked && !rec.bankAccountMasked.includes('Pending KYC') && rec.bankAccountMasked !== 'N/A')) &&
        Boolean(ifsc && ifsc !== 'N/A');

      if (!hasValidBank) {
        pushIssue(rec, {
          severity: 'error',
          code: 'MISSING_BANK_DETAILS',
          message: 'Missing bank account or IFSC details in Employee 360 for Bank Transfer.',
        });
      } else if ((emp?.bankVerificationStatus || rec.bankVerificationStatus || 'Pending') !== 'Verified') {
        const bStatus = emp?.bankVerificationStatus || rec.bankVerificationStatus || 'Pending';
        pushIssue(rec, {
          severity: 'warning',
          code: 'UNVERIFIED_BANK',
          message:
            bStatus === 'Rejected'
              ? 'Bank details are Rejected — update and verify in Employee 360 → Bank & Statutory before bank payment.'
              : 'Bank details need verification before bank payment (Employee 360 → Bank & Statutory).',
        });
      }
    }

    // 7. Missing employee mapping check (warning)
    if (!employeeMappings[rec.employeeId]) {
      pushIssue(rec, {
        severity: 'warning',
        code: 'MISSING_EMPLOYEE_MAPPING',
        message: 'Employee Mapping record is using default fallback profile.',
      });
    }

    // 8. Statutory PF/ESI consistency check
    if (rec.pfApplicable && (!rec.pfUanNumber || rec.pfUanNumber === 'N/A')) {
      pushIssue(rec, {
        severity: 'warning',
        code: 'INVALID_STATUTORY_CONFIG',
        message: 'PF is enabled but UAN number is missing in Employee 360 → Bank & Statutory.',
      });
    }
    if (rec.esiApplicable && (!rec.esiNumber || rec.esiNumber === 'N/A')) {
      pushIssue(rec, {
        severity: 'warning',
        code: 'INVALID_STATUTORY_CONFIG',
        message: 'ESI is enabled but ESI IP Number is missing in Employee 360 → Bank & Statutory.',
      });
    }

    // 9. Pending salary revision effective in or before this month
    const pendingRev = salaryRevisions.find(
      (r) =>
        r.employeeId === rec.employeeId &&
        (r.status === 'Pending Approval' || r.status === 'Draft') &&
        r.effectiveFrom <= lastDay
    );
    if (pendingRev) {
      pushIssue(rec, {
        severity: 'warning',
        code: 'PENDING_SALARY_REVISION',
        message: `Unapproved salary revision (${pendingRev.id}, effective ${pendingRev.effectiveFrom}) is pending.`,
      });
    }

    // 10. Pending payroll adjustments for this month
    const pendingAdj = payrollAdjustments.filter(
      (a) =>
        a.employeeId === rec.employeeId &&
        a.payrollMonth === monthYear &&
        (a.status === 'Draft' || a.status === 'Pending Approval')
    );
    if (pendingAdj.length > 0) {
      pushIssue(rec, {
        severity: 'warning',
        code: 'PENDING_ADJUSTMENT',
        message: `${pendingAdj.length} unapproved payroll adjustment(s) exist for ${monthYear} and are not yet included.`,
      });
    }
  });

  let readyCount = 0;
  let warningCount = 0;
  let errorCount = 0;

  records.forEach((rec) => {
    const empIssues = issuesByEmployee[rec.employeeId] || [];
    if (empIssues.some((i) => i.severity === 'error')) {
      errorCount += 1;
    } else if (empIssues.some((i) => i.severity === 'warning')) {
      warningCount += 1;
    } else {
      readyCount += 1;
    }
  });

  return {
    totalEmployees: records.length,
    readyCount,
    warningCount,
    errorCount,
    canApprove: records.length > 0 && errorCount === 0,
    issues,
    issuesByEmployee,
  };
}
