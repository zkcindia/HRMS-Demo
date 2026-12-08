import {
  CalibrationStatus,
  ProjectPriority,
  SiteVisitReport,
  SiteVisitType,
  SiteVisitWorkflowStatus,
  TaskTimerSession,
} from './fieldOperations';

export type UserRole =
  | 'super_admin'
  | 'managing_director'
  | 'hr_admin'
  | 'hr_executive'
  | 'recruitment_manager'
  | 'finance_manager'
  | 'project_manager'
  | 'team_leader'
  | 'employee'
  | 'hod';

export type BranchLocation =
  | 'LCJDV01'
  | 'BBSR01'
  | 'ZHBN01'
  | 'bengaluru'
  | 'mumbai'
  | 'delhi'
  | 'hyderabad'
  | 'chennai'
  | (string & {});

export interface CanonicalBranch {
  id: BranchLocation;
  branchId?: BranchLocation;
  code: string;
  name: string;
  address?: string;
  city: string;
  state: string;
  contact?: string;
  status?: 'Active' | 'Inactive';
  managerId?: string;
  managerName?: string;
  workLocation?: string;
  label: string;
}

export interface BranchChangeAuditEntry {
  id: string;
  employeeId: string;
  previousBranchId?: BranchLocation;
  previousBranchName: string;
  newBranchId: BranchLocation;
  newBranchName: string;
  effectiveDate?: string;
  changedBy: string;
  changedAt: string;
  reason: string;
  source: 'Provisioning' | 'Employee Master' | 'HR Admin' | 'Employee Mapping' | 'Onboarding';
}

export interface RoleChangeHistoryEntry {
  id: string;
  employeeId: string;
  employeeName: string;
  previousRole: UserRole;
  previousRoleLabel: string;
  newRole: UserRole;
  newRoleLabel: string;
  effectiveDate: string; // YYYY-MM-DD
  reason: string;
  remarks?: string;
  changedBy: string;
  changedByEmployeeId?: string;
  changedByRole: UserRole;
  changedByRoleLabel: string;
  changedAt: string; // ISO timestamp
}

export interface WorkflowTierApproval {
  tier: 1 | 2 | 3 | 4;
  tierName: string;
  reviewerName: string;
  reviewerRole: string;
  status: 'pending' | 'approved' | 'rejected' | 'clarification';
  timestamp?: string;
  comments?: string;
  signature?: string;
}

export type BankAccountType = 'Salary Account' | 'Savings Account' | 'Current Account';

export type PaymentMode = 'NEFT' | 'RTGS' | 'IMPS' | 'UPI' | 'Cheque' | 'Other';

export type SalaryPaymentMethod = 'Bank Transfer' | 'Cash' | 'Cheque' | 'Other';

export type BankVerificationStatus = 'Pending' | 'Verified' | 'Rejected';

export type SalaryRevisionType =
  | 'Promotion'
  | 'Increment'
  | 'Salary Revision'
  | 'Salary Correction'
  | 'Demotion'
  | 'Role Change'
  | 'Annual Revision'
  | 'Other';

export type SalaryRevisionStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Approved'
  | 'Rejected'
  | 'Effective';

export interface CompensationSnapshot {
  annualCtc: number;
  monthlyCtc: number;
  basicSalary: number;
  hra: number;
  conveyanceAllowance: number;
  medicalAllowance: number;
  specialAllowance: number;
  otherComponents: number;
  grossSalary: number;
  designation: string;
}

export type SalaryRuleMode = 'percentage_of_gross' | 'percentage_of_basic' | 'fixed' | 'balancing';

export interface CompanySalaryPolicy {
  id: string;
  basicMode: 'percentage_of_gross' | 'fixed';
  basicValue: number;
  hraMode: 'percentage_of_basic' | 'percentage_of_gross' | 'fixed';
  hraValue: number;
  conveyanceMode: 'percentage_of_gross' | 'fixed';
  conveyanceValue: number;
  medicalMode: 'percentage_of_gross' | 'fixed';
  medicalValue: number;
  otherAllowancesMode: 'percentage_of_gross' | 'fixed';
  otherAllowancesValue: number;
  specialAllowanceMode: 'balancing' | 'percentage_of_gross' | 'fixed';
  specialAllowanceValue: number;
  effectiveFrom?: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface SalaryStructureValidationResult {
  valid: boolean;
  isUnconfigured: boolean;
  isMisallocated: boolean;
  computedGross: number;
  errors: string[];
  warnings: string[];
}

export interface SalaryStructureAuditIssue {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  department: string;
  designation: string;
  branchId: string;
  issueType: 'UNCONFIGURED' | 'ZERO_BASIC' | 'MISALLOCATED_MEDICAL' | 'ZERO_HRA' | 'SUM_MISMATCH';
  issueSummary: string;
  currentStructure: CompensationSnapshot;
  suggestedStructure: CompensationSnapshot;
  approvedPayrollCount: number;
}

export interface SalaryRevisionRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  department: string;
  branch: BranchLocation;
  revisionType: SalaryRevisionType;
  previousDesignation: string;
  newDesignation: string;
  previousCtc: number;
  newCtc: number;
  previousMonthlySalary: number;
  newMonthlySalary: number;
  incrementAmount: number;
  incrementPercentage: number;
  effectiveFrom: string; // YYYY-MM-DD
  reason: string;
  remarks: string;
  approvedBy?: string;
  approvalDate?: string;
  status: SalaryRevisionStatus;
  createdBy: string;
  createdAt: string;
  previousStructure: CompensationSnapshot;
  newStructure: CompensationSnapshot;
}

export type PayrollAdjustmentCategory = 'Earning' | 'Deduction';

export type PayrollAdjustmentEarningType =
  | 'Bonus'
  | 'Incentive'
  | 'Overtime'
  | 'Commission'
  | 'Performance Bonus'
  | 'Arrears'
  | 'Reimbursement'
  | 'Other Earnings';

export type PayrollAdjustmentDeductionType =
  | 'Penalty'
  | 'Advance Recovery'
  | 'Loan Recovery'
  | 'Salary Deduction'
  | 'Late Coming Deduction'
  | 'Early Leaving Deduction'
  | 'Other Deduction';

export type PayrollAdjustmentType =
  | PayrollAdjustmentEarningType
  | PayrollAdjustmentDeductionType;

export type PayrollAdjustmentStatus =
  | 'Draft'
  | 'Pending Approval'
  | 'Approved'
  | 'Rejected'
  | 'Applied';

export interface PayrollAdjustment {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  department: string;
  branch: BranchLocation;
  payrollMonth: string; // e.g. "March 2027"
  type: PayrollAdjustmentType;
  category: PayrollAdjustmentCategory;
  amount: number;
  reason: string;
  effectiveDate: string; // YYYY-MM-DD
  addedBy: string;
  approvedBy?: string;
  approvalDate?: string;
  status: PayrollAdjustmentStatus;
  remarks: string;
  appliedPayrollId?: string;
  createdAt: string;
}

export type SalaryPaymentStatus =
  | 'Pending'
  | 'Prepared'
  | 'Approved'
  | 'Processing'
  | 'UTR Recorded'
  | 'Paid'
  | 'Failed'
  | 'Returned'
  | 'Rejected'
  | 'Cancelled';

export type BankPaymentFileFormat =
  | 'GENERIC_NEFT_CSV'
  | 'HDFC_CORPORATE_CSV'
  | 'ICICI_CORP_CSV'
  | 'SBI_CMP_CSV'
  | 'AXIS_BULK_CSV';

export type PaymentReconciliationStatus =
  | 'Unreconciled'
  | 'Matched'
  | 'Failed'
  | 'Returned'
  | 'Unmatched';

export type PaymentBatchStatus =
  | 'Prepared'
  | 'Bank File Generated'
  | 'Processing'
  | 'Partially Reconciled'
  | 'Reconciled'
  | 'Completed';

export interface SalaryPaymentAuditEntry {
  id: string;
  action: string;
  actor: string;
  actorRole?: string;
  timestamp: string;
  previousStatus?: string;
  newStatus?: string;
  remarks?: string;
}

export interface SalaryPaymentRecord {
  id: string;
  payrollId: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  department: string;
  designation?: string;
  /** Canonical Branch ID snapshot at payment time (immutable across future transfers) */
  branch: BranchLocation;
  branchId: BranchLocation;
  branchName: string;
  payPeriod: string; // e.g. "March 2027"
  grossSalary: number;
  totalEarnings: number;
  totalDeductions: number;
  netPayable: number;
  /** Canonical salary payment channel: Bank Transfer, Cash, Cheque, or Other */
  paymentMethod: SalaryPaymentMethod;
  bankName: string;
  accountHolderName: string;
  maskedAccountNumber: string;
  ifscCode: string;
  bankBranch?: string;
  accountType?: BankAccountType;
  bankVerificationStatusSnapshot?: BankVerificationStatus;
  paymentMode: PaymentMode;
  paymentDate?: string;
  utrNumber?: string;
  bankReference?: string;
  confirmationDate?: string;
  // Cash Salary Workflow fields
  cashPaymentDate?: string;
  paidBy?: string;
  receivedBy?: string;
  employeeAcknowledgement?: boolean;
  acknowledgedAt?: string;
  receiptNumber?: string;
  // Cheque Salary Workflow fields
  chequeNumber?: string;
  chequeDate?: string;
  chequeBankName?: string;
  // Company Bank Source Account & Batch Metadata (From Company Account → To Employee Bank)
  companyBankAccountId?: string;
  companyBankName?: string;
  companyAccountMasked?: string;
  paymentBatchId?: string;
  bankFileFormat?: BankPaymentFileFormat;
  bankFileName?: string;
  bankFileGeneratedAt?: string;
  utrRecordedAt?: string;
  paidAt?: string;
  paymentStatus: SalaryPaymentStatus;
  reconciliationStatus?: PaymentReconciliationStatus;
  reconciledAt?: string;
  reconciledBy?: string;
  processedBy: string;
  approvedBy?: string;
  approvedAt?: string;
  remarks: string;
  failureReason?: string;
  returnReason?: string;
  /** Locked true once Paid to enforce historical payment integrity */
  isLocked?: boolean;
  createdAt: string;
  updatedAt: string;
  auditTrail?: SalaryPaymentAuditEntry[];
}

export interface PaymentBatch {
  id: string; // e.g. "SAL-MAR-2027-001"
  payPeriod: string; // e.g. "March 2027"
  branchId: BranchLocation | 'all';
  branchName: string;
  paymentMethod: SalaryPaymentMethod;
  companyBankAccountId?: string;
  companyBankName?: string;
  companyAccountMasked?: string;
  companyIfsc?: string;
  paymentIds: string[];
  employeeCount: number;
  totalGross: number;
  totalDeductions: number;
  totalNetPayable: number;
  status: PaymentBatchStatus;
  bankFileFormat?: BankPaymentFileFormat;
  bankFileName?: string;
  bankFileGeneratedAt?: string;
  submittedToBankAt?: string;
  reconciledAt?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  remarks?: string;
}

export interface CompanyBankAccount {
  id: string;
  accountTitle: string; // e.g. "ZKC INDIA PVT. LTD. — Primary Payroll"
  accountHolderName?: string; // e.g. "ZKC INDIA PRIVATE LIMITED"
  bankName: string; // e.g. "HDFC Bank"
  accountNumber: string; // stored for authorized bank file generation; masked in UI
  ifscCode: string;
  branchName: string;
  accountType: 'Current Account' | 'Payroll Escrow Account' | 'Corporate Salary Account';
  status: 'Active' | 'Inactive';
  isDefault?: boolean;
  createdAt: string;
  createdBy: string;
}

export type PayrollRunStatus =
  | 'Draft'
  | 'Calculated'
  | 'Under Review'
  | 'Approved'
  | 'Finalized'
  | 'Payment Processing'
  | 'Partially Paid'
  | 'Paid';

export type PayrollValidationSeverity = 'error' | 'warning';

export interface PayrollValidationIssue {
  id: string;
  employeeId: string;
  employeeName: string;
  branchId: BranchLocation;
  branchName: string;
  severity: PayrollValidationSeverity;
  code:
    | 'MISSING_BANK_DETAILS'
    | 'UNVERIFIED_BANK'
    | 'MISSING_SALARY_STRUCTURE'
    | 'MISSING_BRANCH'
    | 'MISSING_EMPLOYEE_MAPPING'
    | 'INVALID_STATUTORY_CONFIG'
    | 'NEGATIVE_NET_SALARY'
    | 'DUPLICATE_PAYROLL'
    | 'INACTIVE_EMPLOYEE'
    | 'PENDING_SALARY_REVISION'
    | 'PENDING_ADJUSTMENT';
  message: string;
}

export interface PayrollValidationSummary {
  totalEmployees: number;
  readyCount: number;
  warningCount: number;
  errorCount: number;
  canApprove: boolean;
  issues: PayrollValidationIssue[];
  issuesByEmployee: Record<string, PayrollValidationIssue[]>;
}

export interface PayrollRun {
  id: string;
  monthYear: string; // e.g. "March 2026"
  branchId: BranchLocation | 'all';
  branchName: string;
  status: PayrollRunStatus;
  employeeCount: number;
  totalGross: number;
  totalDeductions: number;
  totalNetPay: number;
  paidCount: number;
  pendingPaymentCount: number;
  createdBy: string;
  createdAt: string;
  calculatedBy?: string;
  calculatedAt?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  approvalRemarks?: string;
  finalizedBy?: string;
  finalizedAt?: string;
  reopenedBy?: string;
  reopenedAt?: string;
  reopenReason?: string;
  updatedAt: string;
}

export type PayrollAuditAction =
  | 'Payroll Created'
  | 'Payroll Calculated'
  | 'Payroll Reviewed'
  | 'Payroll Approved'
  | 'Payroll Finalized'
  | 'Payroll Reopened'
  | 'Payment Batch Created'
  | 'Bank File Generated'
  | 'Payment Started'
  | 'Payment Submitted'
  | 'UTR Added'
  | 'Payment Confirmed'
  | 'Payment Marked Paid'
  | 'Payment Failed'
  | 'Payment Returned'
  | 'Payment Reconciled'
  | 'Cash Payment Recorded'
  | 'Payslip Generated'
  | 'Salary Changed'
  | 'Allowance Changed'
  | 'Loan Created'
  | 'Expense Approved'
  | 'Expense Rejected'
  | 'Travel Approved'
  | 'Travel Rejected'
  | 'F&F Completed';

export interface PayrollAuditEntry {
  id: string;
  action: PayrollAuditAction;
  actor: string;
  actorRole: string;
  timestamp: string;
  monthYear: string;
  branchName?: string;
  payRunId?: string;
  payrollId?: string;
  paymentId?: string;
  paymentBatchId?: string;
  employeeId?: string;
  employeeName?: string;
  previousStatus?: string;
  newStatus?: string;
  remarks?: string;
}

export interface AllowanceRule {
  id: string;
  name: string;
  code: string;
  percentage: string;
  monthlyAmount?: number;
  taxable: string;
  statutory: string;
  applyToAllEmployees?: boolean;
  /** Optional employee-level staff allowance assignment fields (backward-compatible with company CTC rules) */
  scope?: 'company' | 'employee';
  employeeId?: string;
  employeeName?: string;
  branchId?: BranchLocation;
  branchName?: string;
  allowanceType?: 'Conveyance' | 'Telephone' | 'Food' | 'Travel' | 'Special' | 'Other' | string;
  frequency?: 'Recurring' | 'One-Time';
  effectiveFrom?: string; // YYYY-MM-DD
  effectiveTo?: string; // YYYY-MM-DD
  status?: 'Pending' | 'Approved' | 'Rejected' | 'Inactive';
  approvedBy?: string;
  approvedAt?: string;
}

export interface EmployeeExpenseRecord {
  id: string;
  employeeId: string;
  emp: string;
  branchId?: BranchLocation;
  branchName?: string;
  category: string;
  amount: number;
  billDate: string;
  desc: string;
  status: string;
}

export interface EmployeeLoanRecord {
  id: string;
  employeeId: string;
  emp: string;
  branchId?: BranchLocation;
  branchName?: string;
  type: string;
  totalAmount: number;
  monthlyEmi: number;
  remaining: number;
  emiMonths: number;
  status: 'Pending' | 'Approved' | 'Active' | 'Closed' | 'Rejected' | string;
  approvedBy?: string;
  approvalDate?: string;
  appliedPayrollMonths?: string[];
}

export interface Employee {
  id: string;
  employeeCode: string;
  fullName: string;
  email: string;
  phone: string;
  designation: string;
  designationId?: string;
  department: string;
  departmentId?: string;
  branch: BranchLocation;
  branchId?: BranchLocation;
  branchName: string;
  workLocationId?: string;
  branchMappingRequired?: boolean;
  dateOfJoining: string;
  joiningDate?: string;
  employmentType: 'Provision' | 'Probation' | 'Full-Time' | 'Full-time' | 'Part-Time' | 'Contract' | 'Intern';
  status: 'Active' | 'On Leave' | 'Probation' | 'Notice Period' | 'Exited' | 'Suspended' | 'Inactive' | 'Resigned' | 'Terminated';
  reportingManager: string;
  reportingManagerId?: string;
  avatarUrl: string;
  
  // Personal & Emergency
  dob: string;
  gender: 'Male' | 'Female' | 'Other';
  bloodGroup: string;
  maritalStatus: string;
  address: string;
  emergencyContactName: string;
  emergencyContactRelation: string;
  emergencyContactPhone: string;

  // Statutory & Bank Details (Indian Compliance)
  salaryPaymentMethod?: SalaryPaymentMethod;
  bankName: string;
  accountHolderName?: string;
  accountNumber: string;
  ifscCode: string;
  bankBranch?: string;
  accountType?: BankAccountType;
  paymentMode?: PaymentMode;
  chequeBankName?: string;
  bankVerificationStatus?: BankVerificationStatus;
  bankVerifiedBy?: string;
  bankVerifiedAt?: string;
  panNumber: string;
  aadhaarNumber: string;
  pfUanNumber: string;
  esiNumber: string;

  // Compensation (Monthly in INR)
  basicSalary: number;
  hra: number;
  conveyanceAllowance: number;
  specialAllowance: number;
  grossSalary: number;

  // Biometric Face Registration (stored separately from avatarUrl profile display photo)
  faceRegistered?: boolean;
  faceTemplate?: {
    descriptor: number[];
    thumbnailUrl?: string;
    registeredAt: string;
    updatedAt: string;
  };

  // Enhanced Enterprise Fields
  firstName?: string;
  lastName?: string;
  officialEmail?: string;
  personalEmail?: string;
  alternatePhone?: string;
  fatherOrMotherName?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  district?: string;
  pincode?: string;
  country?: string;
  hrmsRole?: UserRole | string;
  roleChangeHistory?: RoleChangeHistoryEntry[];
  gpsFieldTrackingEnabled?: boolean;
  fieldDutyType?: string;
  trackingSchedule?: string;
  branchChangeHistory?: BranchChangeAuditEntry[];
  geofence?: string;
  esiApplicable?: boolean;
  pfApplicable?: boolean;
  ptApplicable?: boolean;
  tdsApplicable?: boolean;
  taxRegime?: 'New' | 'Old';
  // Canonical PF Statutory Configuration (reuses pfUanNumber & pfApplicable)
  pfMemberId?: string;
  pfJoiningDate?: string; // YYYY-MM-DD
  pfContributionBasis?: PfContributionBasis;
  pfWage?: number;
  employeePfRate?: number; // % e.g. 12
  employerPfRate?: number; // % e.g. 12
  epsApplicable?: boolean;
  pfEstablishmentCode?: string;
  pfEffectiveFrom?: string; // YYYY-MM-DD
  // Canonical ESI Statutory Configuration (reuses esiNumber & esiApplicable)
  esiJoiningDate?: string; // YYYY-MM-DD
  esiContributionBasis?: EsiContributionBasis;
  esiWage?: number;
  employeeEsiRate?: number; // % e.g. 0.75
  employerEsiRate?: number; // % e.g. 3.25
  esiEffectiveFrom?: string; // YYYY-MM-DD
  annualCtc?: number;
  monthlyCtc?: number;
  medicalAllowance?: number;
  otherAllowances?: number;
  salaryStructureConfigured?: boolean;
  customComponents?: Array<{
    name: string;
    type: 'Earning' | 'Deduction' | 'Employer Contribution' | 'Reimbursement';
    calculationBasis: string;
    value: number;
    monthlyAmount: number;
    annualAmount: number;
    taxable: boolean;
    pfApplicable: boolean;
    esiApplicable: boolean;
    includeInCtc: boolean;
  }>;
}

export type AttendancePunchMethodLabel = 'Face Verification' | 'Manual Punch' | 'Admin Correction';

export interface AttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  branchId?: BranchLocation;
  branchName?: string;
  date: string; // YYYY-MM-DD
  punchIn?: string; // HH:mm:ss
  punchOut?: string;
  workingHours: number;
  method: 'face' | 'manual' | 'web' | 'kiosk' | 'geo' | 'selfie' | 'qr' | 'pin' | 'override';
  checkInMethod?: AttendancePunchMethodLabel;
  checkOutMethod?: AttendancePunchMethodLabel;
  status:
    | 'present'
    | 'absent'
    | 'late'
    | 'half_day'
    | 'leave'
    | 'pending_leave'
    | 'holiday'
    | 'weekly_off'
    | 'work_from_home'
    | 'field_duty'
    | 'missed_punch'
    | 'official_movement';
  selfieUrl?: string;
  biometricScore?: number;
  location?: string;
  regularizationReason?: string;
  regularizationStatus?: 'none' | 'pending' | 'approved' | 'rejected';

  // Extended Time & Attendance Interconnections
  shiftId?: string;
  shiftName?: string;
  breakStart?: string;
  breakEnd?: string;
  breakMinutes?: number;
  breakSessions?: { start: string; end?: string; minutes: number }[];
  effectiveHours?: number;
  lateMinutes?: number;
  earlyExitMinutes?: number;
  overtimeMinutes?: number;
  overtimeHours?: number;
  linkedLeaveId?: string;
  linkedMovementIds?: string[];
  timeline?: {
    id: string;
    timestamp: string;
    type:
      | 'check_in'
      | 'break_start'
      | 'break_end'
      | 'movement_out'
      | 'movement_return'
      | 'check_out'
      | 'leave'
      | 'holiday'
      | 'override'
      | 'correction';
    title: string;
    details?: string;
    actor?: string;
    method?: string;
  }[];
  isOverridden?: boolean;
  overrideBy?: string;
  overrideReason?: string;
  overrideTimestamp?: string;
  overrideOriginalSnapshot?: {
    punchIn?: string;
    punchOut?: string;
    status: string;
    workingHours: number;
  };
}

export interface LeaveBalance {
  employeeId: string;
  casualLeave: { total: number; used: number; available: number };
  sickLeave: { total: number; used: number; available: number };
  earnedLeave: { total: number; used: number; available: number };
  maternityLeave?: { total: number; used: number; available: number };
  restrictedHoliday?: { total: number; used: number; available: number };
  paternityLeave?: { total: number; used: number; available: number };
  unpaidLeave?: { total: number; used: number; available: number };
  workFromHome?: { total: number; used: number; available: number };
  compOff?: { total: number; used: number; available: number };
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  employeeName: string;
  department: string;
  branchId?: BranchLocation;
  branchName?: string;
  leaveType:
    | 'Casual Leave (CL)'
    | 'Sick Leave (SL)'
    | 'Earned Leave (EL)'
    | 'Restricted Holiday (RH)'
    | 'Maternity Leave'
    | 'Paternity Leave'
    | 'Unpaid Leave (LWP)'
    | 'Work From Home (WFH)'
    | 'Comp-Off';
  fromDate: string;
  toDate: string;
  days: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'clarification' | 'cancelled';
  currentTier: 1 | 2 | 3 | 4;
  approvalTiers: WorkflowTierApproval[];
  appliedDate: string;
  isHalfDay?: boolean;
  halfDaySession?: 'First Half' | 'Second Half';
  workingDaysCount?: number;
  holidaysCount?: number;
  weeklyOffsCount?: number;
  attachmentName?: string;
  contactDuringLeave?: string;
  cancelledAt?: string;
}

export interface ElectricalTool {
  id: string;
  assetCode: string;
  name: string;
  brand: string;
  modelNumber: string;
  serialNumber: string;
  category: 'Measurement & Test' | 'Power Tools' | 'Safety & High Voltage' | 'Hand Tools' | 'Soldering & Lab';
  purchaseDate?: string;
  purchasePrice: number;
  currentLocation?: string;
  condition:
    | 'Brand New'
    | 'Excellent'
    | 'Good'
    | 'Fair'
    | 'Damaged'
    | 'Parts Missing'
    | 'Requires Maintenance'
    | 'Out of Service';
  status:
    | 'Available'
    | 'Issued'
    | 'In Custody'
    | 'Outside Transit'
    | 'In Calibration'
    | 'Under Maintenance'
    | 'Calibration Due'
    | 'Damaged'
    | 'Returned - Damaged'
    | 'Missing / Discrepancy'
    | 'Lost'
    | 'Out of Service';
  activeGatePassId?: string;
  assignedTo?: string; // Employee Name
  assignedEmployeeId?: string;
  assignedProjectId?: string;
  assignedProjectName?: string;
  assignedTaskId?: string;
  assignedSiteId?: string;
  assignedDate?: string;
  expectedReturnDate?: string;
  calibrationStatus?: CalibrationStatus;
  calibrationDate?: string;
  calibrationExpiry?: string;
  calibrationLab?: string;
  certNumber?: string;
  traceabilityInfo?: string;
  maintenanceDate?: string;
  warrantyExpiry?: string;
  lastInspectionRemarks?: string;
  damageRepairCost?: number;
  documents?: { id: string; name: string; url: string; uploadedAt: string }[];
  photos?: string[];
}

export interface ToolGatePass {
  id: string;
  passNumber: string;
  createdDate: string;
  technicianName: string;
  technicianId: string;
  projectId?: string;
  taskId?: string;
  siteId?: string;
  destinationClient: string;
  destinationAddress: string;
  departureTime: string;
  expectedReturnTime: string;
  vehicleNumber: string;
  driverName: string;
  purpose: string;
  toolsAttached: { toolId: string; toolCode: string; toolName: string }[];
  securityClearanceStatus: 'Approved' | 'Pending Gate Out' | 'Returned & Cleared';
  digitalSignature?: string;
}

export interface SiteVisit {
  id: string;
  employeeId: string;
  employeeName: string;
  assignedTeamIds?: string[];
  siteId?: string;
  siteName?: string;
  projectId?: string;
  projectName?: string;
  taskId?: string;
  taskTitle?: string;
  clientName: string;
  clientAddress: string;
  contactPerson?: string;
  contactNumber?: string;
  visitDate: string;
  departureTime: string;
  returnTime: string;
  expectedStartTime?: string;
  expectedEndTime?: string;
  arrivalTime?: string;
  exitTime?: string;
  purpose: string;
  visitType?: SiteVisitType;
  priority?: ProjectPriority;
  instructions?: string;
  attachments?: { id: string; name: string; url: string }[];
  startOdometer: number;
  endOdometer: number;
  distanceKm: number;
  ratePerKm: number;
  reimbursementAmount: number;
  status: SiteVisitWorkflowStatus;
  gpsCoords?: { lat: number; lng: number };
  gpsAccuracyMeters?: number;
  distanceFromSiteMeters?: number;
  geofenceStatus?: 'Inside Site Radius' | 'Outside Site Radius' | 'Pending GPS';
  cardFrontUrl?: string;
  cardBackUrl?: string;
  ocrConfirmed?: boolean;
  cardExtractedData?: {
    companyName?: string;
    contactPerson?: string;
    designation?: string;
    phone?: string;
    email?: string;
    address?: string;
    website?: string;
    cardDetails?: string;
  };
  visitReport?: SiteVisitReport;
}

export type GatePassPurpose =
  | 'Personal Visit'
  | 'Customer Visit'
  | 'Branch Visit'
  | 'Showroom / Branch-to-Branch Visit';

export type GatePassOutTimeMode = 'AUTOMATIC' | 'MANUAL';

export type GatePassOutCondition = 'Good' | 'Fair' | 'Damaged' | 'Other' | 'New' | 'Needs Care';
export type GatePassReturnCondition = 'Good' | 'Fair' | 'Damaged' | 'Missing' | 'Other';

export type GatePassGpsTrackingStatus =
  | 'Disabled'
  | 'Not Started'
  | 'Active'
  | 'Temporarily Unavailable'
  | 'Permission Denied'
  | 'Stopped'
  | 'Completed';

export interface GatePassLocationPoint {
  id: string;
  trackingPointId: string;
  gatePassId: string;
  employeeId: string;
  employeeBranchId?: string;
  branchId?: string;
  destinationBranchId?: string;
  visitType: GatePassPurpose;
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: string;
  isoTimestamp?: string;
  status?: 'Active' | 'Completed' | 'Stopped';
  queuedOffline?: boolean;
}

export interface GatePassToolPhoto {
  dataUrl: string;
  fileName: string;
  gatePassId: string;
  employeeId: string;
  toolId?: string;
  action: 'OUT' | 'RETURN';
  uploadedBy: string;
  uploadedByEmployeeId?: string;
  uploadedAt: string;
}

export interface GatePassItem {
  id: string;
  toolId?: string; // Canonical ElectricalTool.id (e.g. 'TOOL-002')
  toolAssetCode?: string;
  toolCategory?: string;
  toolLocation?: string;
  itemName: string;
  quantity: number; // Taken Quantity
  details: string;
  condition: GatePassOutCondition;
  remarks?: string;
  outTimestamp?: string;
  // Separate Outgoing / Taken photo (never replaces Tool Master image)
  outPhoto?: GatePassToolPhoto;
  // Return Verification fields
  returnedQuantity?: number;
  missingQuantity?: number; // Computed: Math.max(0, quantity - returnedQuantity)
  returnCondition?: GatePassReturnCondition;
  returnRemarks?: string;
  returnPhoto?: GatePassToolPhoto;
  returnVerifiedAt?: string;
  returnVerifiedBy?: string;
  returnVerifiedByEmployeeId?: string;
}

export interface GatePassCustomerDetails {
  customerName: string;
  customerContact: string;
  customerAddress: string;
  companyName?: string;
  visitReason: string;
  billInvoiceNumber?: string;
  salesOrderNumber?: string;
  latitude?: number;
  longitude?: number;
}

export interface GatePassBranchVisitDetails {
  fromBranch: string;
  toBranch: string;
  sourceBranchId?: string;
  destinationBranchId?: string;
  visitReason: string;
}

export interface GatePassProofPhoto {
  dataUrl: string;
  fileName: string;
  uploadedBy: string;
  uploadedByEmployeeId?: string;
  uploadedAt: string;
  gatePassId: string;
}

export type GatePassActivityAction =
  | 'Gate Pass Created'
  | 'Gate Pass Submitted'
  | 'Gate Pass Approved'
  | 'Gate Pass Rejected'
  | 'Gate Pass Cancelled'
  | 'Employee Marked Out'
  | 'GPS Tracking Started'
  | 'GPS Location Recorded'
  | 'GPS Temporarily Unavailable'
  | 'GPS Permission Denied'
  | 'GPS Tracking Stopped'
  | 'Gate Pass Returned'
  | 'Gate Pass Proof Uploaded'
  | 'Item Added'
  | 'Item Updated'
  | 'Tool Added'
  | 'Tool Removed'
  | 'Out Photo Uploaded'
  | 'Return Started'
  | 'Return Confirmation Started'
  | 'Return Photo Uploaded'
  | 'Tool Returned'
  | 'Tool Missing'
  | 'Tool Damaged'
  | 'Return Confirmed'
  | 'Admin Return Verified'
  | 'Super Admin Verified'
  | 'HR Verified'
  | 'Verification Issue Raised'
  | 'Verification Issue Resolved'
  | 'Gate Pass Completed'
  | 'Approver Changed'
  | 'Super Admin Approved'
  | 'Super Admin Rejected'
  | 'Super Admin Verified Return';

export type GatePassVerificationStatus = 'Pending' | 'Verified' | 'Verification Issue';

export interface GatePassActivityEntry {
  id: string;
  gatePassId: string;
  employeeId: string;
  branchId?: string;
  toolId?: string;
  action: GatePassActivityAction;
  eventCode?: string; // e.g. GATE_PASS_APPROVED, GATE_PASS_MARKED_OUT, GPS_TRACKING_STARTED, GPS_LOCATION_RECORDED, GPS_TRACKING_STOPPED, GATE_PASS_RETURN_CONFIRMED, GATE_PASS_VERIFIED
  user: string;
  performedBy?: string; // Canonical employeeId or actor ID
  performedByRole?: UserRole;
  userEmployeeId?: string;
  timestamp: string;
  remarks?: string;
  details?: string;
}

export interface StaffMovementPass {
  id: string;
  passNumber: string;
  employeeId: string; // Central master Employee.id (e.g. EMP-1008)
  employeeCode?: string;
  employeeName: string;
  department: string;
  designation?: string;
  employeeBranchId?: string;
  branchId?: string; // Canonical sourceBranchId from Branch Master
  sourceBranchId?: string;
  destinationBranchId?: string;
  branchName?: string;
  purpose: GatePassPurpose;
  movementType:
    | GatePassPurpose
    | 'Official Work'
    | 'Client Visit'
    | 'Site Visit'
    | 'Bank Work'
    | 'Government Office'
    | 'Personal Permission'
    | 'Other'
    | 'Company Work'
    | 'Personal Work'
    | 'Other / Emergency';
  date?: string; // YYYY-MM-DD
  departureTime: string; // Out Time (NEVER sourced from attendance check-out)
  outTimeMode: GatePassOutTimeMode; // 'AUTOMATIC' (NOW system time) or 'MANUAL'
  expectedReturnTime: string;
  actualOutTime?: string;
  outLatitude?: number;
  outLongitude?: number;
  outAccuracy?: number;
  gpsTrackingEnabled?: boolean;
  gpsTrackingStatus?: GatePassGpsTrackingStatus;
  trackingStartedAt?: string;
  trackingStoppedAt?: string;
  lastLatitude?: number;
  lastLongitude?: number;
  lastAccuracy?: number;
  lastLocationAt?: string;
  actualReturnTime?: string; // Recorded separately on return; never overwrites departureTime
  returnLatitude?: number;
  returnLongitude?: number;
  returnAccuracy?: number;
  locationHistory?: GatePassLocationPoint[];
  destination: string;
  reason: string;
  remarks?: string;
  customerDetails?: GatePassCustomerDetails;
  branchVisitDetails?: GatePassBranchVisitDetails;
  itemsTaken: GatePassItem[];
  outsideToolsAttached: string[]; // Derived summary of item names for backwards-compat views
  attachmentName?: string;
  proofPhoto?: GatePassProofPhoto;
  vehicleNumber?: string;
  driverName?: string;
  approverEmployeeId?: string; // Linked to central Employee.id
  approverName?: string;
  approverRole?: string;
  rejectionReason?: string;
  status:
    | 'Pending'
    | 'Requested'
    | 'Approved'
    | 'Out'
    | 'Out of Office'
    | 'Return Pending'
    | 'Return Verification'
    | 'Return Confirmed'
    | 'Verification Required'
    | 'Verified'
    | 'Completed'
    | 'Item Discrepancy'
    | 'Returned - Damaged'
    | 'Returned - Verification Required'
    | 'Returned'
    | 'Overdue'
    | 'Rejected'
    | 'Cancelled';
  actualReturnDate?: string; // YYYY-MM-DD
  returnedBy?: string;
  returnedByEmployeeId?: string;
  returnRemarks?: string;
  visitCompleted?: 'Yes' | 'No';
  visitOutcomeNotes?: string;
  returnInitiatedAt?: string;
  returnConfirmedBy?: string; // Canonical Employee ID of employee who confirmed return
  returnConfirmedByName?: string; // Canonical Employee fullName of employee who confirmed return
  returnConfirmedAt?: string; // Timestamp when employee confirmed return
  // Canonical Management Return Verification summary (never overwrites Employee Return Confirmation)
  returnVerificationStatus?: 'PENDING' | 'VERIFIED' | 'VERIFICATION_REQUIRED';
  returnVerificationRemarks?: string;
  // Admin Verification (stored separately — never overwrites Employee / Super Admin / HR)
  adminVerifiedBy?: string;
  adminVerifiedByName?: string;
  adminVerifiedAt?: string;
  adminVerificationStatus?: GatePassVerificationStatus;
  adminVerificationRemarks?: string;
  // Super Admin Verification (stored separately inside same Gate Pass)
  verifiedBy?: string;
  verifiedByName?: string;
  verifiedAt?: string;
  verificationStatus?: GatePassVerificationStatus;
  verificationRemarks?: string;
  // HR Verification (stored separately — never overwrites Super Admin / Admin verification)
  hrVerifiedBy?: string;
  hrVerifiedByName?: string;
  hrVerifiedAt?: string;
  hrVerificationStatus?: GatePassVerificationStatus;
  hrVerificationRemarks?: string;
  // Verification Issue & Resolution (preserves full history)
  verificationIssue?: string;
  verificationIssueResolved?: boolean;
  verificationResolvedBy?: string;
  verificationResolvedByName?: string;
  verificationResolvedAt?: string;
  verificationResolutionRemarks?: string;
  returnVerifiedBy?: string;
  returnVerifiedByEmployeeId?: string;
  returnVerifiedAt?: string;
  hasDiscrepancy?: boolean;
  discrepancySummary?: string;
  currentTier: 1 | 2 | 3 | 4;
  approvalTiers: WorkflowTierApproval[];
  digitalSignature?: string;
  movementDurationMinutes?: number;
  overdueMinutes?: number;
  approvedBy?: string;
  approvedByEmployeeId?: string;
  approvedByRole?: UserRole;
  approvedAt?: string;
  createdBy?: string;
  createdByEmployeeId?: string;
  createdByRole?: UserRole;
  createdAt?: string;
  activityLog?: GatePassActivityEntry[];
}

export type DocumentStatus =
  | 'Draft'
  | 'Uploaded'
  | 'Under Review'
  | 'Verified'
  | 'Rejected'
  | 'Correction Required'
  | 'Expired'
  | 'Archived';

export interface DocumentFieldConfig {
  id: string;
  name: string; // e.g. "aadhaar_number", "enrolment_id"
  label: string; // e.g. "12-Digit Aadhaar Number"
  type:
    | 'Text'
    | 'Number'
    | 'Date'
    | 'Dropdown'
    | 'Radio'
    | 'Checkbox'
    | 'Textarea'
    | 'Email'
    | 'Phone'
    | 'Currency'
    | 'File'
    | 'Multi-select';
  placeholder?: string;
  required: boolean;
  helpText?: string;
  defaultValue?: string;
  validationRule?: string;
  minLength?: number;
  maxLength?: number;
  regexPattern?: string;
  masking?: boolean;
  ocrEnabled?: boolean;
  employeeEditable?: boolean;
  hrEditable?: boolean;
  displayOrder: number;
  active: boolean;
  isCustom?: boolean;
  options?: string[];
  applyToMultipleCategories?: boolean;
}

export interface DocumentCategory {
  id: string;
  code: string;
  name: string;
  description: string;
  isDefault: boolean;
  requiresTwoSides: boolean;
  allowMultiFile?: boolean;
  iconName?: string;
  fields: DocumentFieldConfig[];
  dynamicFields: DocumentFieldConfig[];
  requiredForRoles?: string[];
  mandatory: boolean;
  expiryTracking?: boolean;
}

export interface DocumentFileAsset {
  id: string;
  name: string;
  url: string;
  sizeBytes: number;
  mimeType: string;
  side?: 'front' | 'back' | 'single' | 'additional';
  uploadedAt: string;
}

export interface DocumentVersion {
  versionNumber: number;
  uploadedAt: string;
  uploadedBy: string;
  status: DocumentStatus;
  rejectionReason?: string;
  correctionNotes?: string;
  files: DocumentFileAsset[];
  fieldValues: Record<string, any>;
  verifiedBy?: string;
  verifiedAt?: string;
}

export interface DocumentAuditEntry {
  id: string;
  action:
    | 'uploaded'
    | 'viewed'
    | 'downloaded'
    | 'revealed_sensitive'
    | 'ocr_extracted'
    | 'verified'
    | 'rejected'
    | 'correction_requested'
    | 'replaced'
    | 'archived';
  performedBy: string;
  role: string;
  timestamp: string;
  details: string;
  ipAddress?: string;
}

export interface VaultDocumentRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  categoryId: string;
  categoryName: string;
  documentNumber?: string;
  status: DocumentStatus;
  currentVersion: number;
  versions: DocumentVersion[];
  frontFile?: DocumentFileAsset;
  backFile?: DocumentFileAsset;
  additionalFiles?: DocumentFileAsset[];
  fieldValues: Record<string, any>;
  issueDate?: string;
  expiryDate?: string;
  expiryStatus?: 'VALID' | 'EXPIRING SOON' | 'EXPIRED';
  uploadedAt: string;
  verifiedAt?: string;
  verifiedBy?: string;
  rejectionReason?: string;
  auditTrail: DocumentAuditEntry[];
  ocrExtractedData?: Record<string, { value: any; confidence: number }>;
}

export interface HRDocumentType {
  id: string;
  name: string;
  category: 'Identity Proof' | 'Educational' | 'Statutory' | 'Employment History' | 'Certificates' | 'Other';
  description: string;
  isMandatory: boolean;
  applicableTypes: ('All' | 'Full-time' | 'Contract' | 'Probation' | 'Intern')[];
  expiryPeriodMonths?: number;
  verificationRequired: boolean;
}

export interface HRDocumentItem {
  id: string;
  employeeId: string;
  employeeName: string;
  documentTypeId: string;
  documentTypeName: string;
  documentName: string;
  documentUrl: string;
  uploadDate: string;
  expiryDate?: string;
  verified: boolean;
  verifiedBy?: string;
  verifiedDate?: string;
}

export interface HRLetterTemplate {
  id: string;
  code: string;
  title: string;
  category: 'Offer' | 'Appointment' | 'Promotion' | 'Relieving' | 'Warning' | 'Experience';
  subject: string;
  bodyContent: string;
  lastUpdated: string;
}

export interface PayrollRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  designation: string;
  department: string;
  /** Canonical Branch ID snapshot at payroll generation time */
  branch: BranchLocation;
  branchId?: BranchLocation;
  branchName?: string;
  branchAddress?: string;
  monthYear: string; // e.g. "March 2026"
  daysPresent: number;
  totalWorkingDays: number;
  
  // Earnings
  basic: number;
  hra: number;
  conveyance: number;
  medicalAllowance?: number;
  specialAllowance: number;
  otherAllowances?: number;
  bonus?: number;
  incentive?: number;
  overtimePay?: number;
  arrears?: number;
  reimbursement?: number;
  otherEarnings?: number;
  customEarnings?: { name: string; amount: number }[];
  grossEarnings: number;
  salaryStructureConfigured?: boolean;

  // Attendance & Leave Inputs
  paidLeaveDays?: number;
  unpaidLeaveDays?: number;
  lopDays?: number;

  // Indian Statutory & Other Employee Deductions (subtracted from Net Salary)
  pfEmployee: number; // Employee PF contribution (0 when pfApplicable = false)
  esiEmployee: number; // Employee ESI contribution (0 when esiApplicable = false)
  profTax: number; // PT when ptApplicable
  tds: number; // tax deduction respecting taxRegime
  loanDeduction: number; // Approved loan EMI recovery only
  advanceRecovery?: number;
  penaltyDeduction?: number;
  attendanceDeduction?: number; // Late/Absent/Early exit & LOP deductions (separate from loans)
  otherDeductions?: number;
  totalDeductions: number;

  // Employer Statutory Contributions (stored separately — NEVER subtracted from Employee Net Salary)
  pfEmployer?: number;
  epsEmployer?: number;
  esiEmployer?: number;
  totalEmployerContributions?: number;

  netSalary: number;
  /** Unclamped gross - deductions used to catch negative net salary in validation */
  rawNetSalary?: number;
  status:
    | 'Draft'
    | 'Calculated'
    | 'Under Review'
    | 'Approved'
    | 'Finalized'
    | 'Payment Processing'
    | 'Partially Paid'
    | 'Paid'
    | 'Disbursed';
  payRunId?: string;
  disbursementDate?: string;
  salaryPaymentMethod?: SalaryPaymentMethod;
  bankName?: string;
  accountHolderName?: string;
  bankAccountMasked: string;
  ifscCode: string;
  bankBranch?: string;
  accountType?: BankAccountType;
  bankVerificationStatus?: BankVerificationStatus;
  paymentMode?: PaymentMode;
  pfUanMasked: string;

  // Immutable Statutory Snapshot at Payroll Generation Time (for Payslips & Historical Integrity)
  pfMemberId?: string;
  pfUanNumber?: string;
  pfWage?: number;
  pfContributionBasis?: PfContributionBasis;
  employeePfRate?: number;
  employerPfRate?: number;
  epsApplicable?: boolean;
  pfEstablishmentCode?: string;
  esiNumber?: string;
  esiWage?: number;
  esiContributionBasis?: EsiContributionBasis;
  employeeEsiRate?: number;
  employerEsiRate?: number;

  // Governance, Traceability & Immutability
  salaryRevisionId?: string;
  appliedAdjustmentIds?: string[];
  appliedAdjustments?: Array<{
    id: string;
    type: PayrollAdjustmentType;
    category: PayrollAdjustmentCategory;
    amount: number;
    reason: string;
  }>;
  appliedLoanIds?: string[];
  taxRegime?: 'New' | 'Old';
  pfApplicable?: boolean;
  esiApplicable?: boolean;
  ptApplicable?: boolean;
  tdsApplicable?: boolean;
  generatedAt?: string;
  generatedBy?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  finalizedBy?: string;
  finalizedAt?: string;
  reopenedBy?: string;
  reopenedAt?: string;
  reopenReason?: string;
  isFinalized?: boolean;
}

export interface CandidateNote {
  id: string;
  author: string;
  text: string;
  timestamp: string;
}

export interface Candidate {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  appliedRole: string;
  department: string;
  location?: string;
  currentCompany?: string;
  education?: string;
  experienceYears: number;
  stage: 'Applied' | 'Screening' | 'Technical Round' | 'HR Interview' | 'Offered' | 'Hired' | 'Rejected';
  status?: 'Active' | 'Interview Scheduled' | 'Offer Sent' | 'Hired' | 'Rejected';
  rejectionReason?: string;
  resumeScore: number;
  matchBreakdown?: {
    skills: number;
    experience: number;
    education: number;
    requirements: number;
  };
  skills: string[];
  expectedCtc: number;
  currentCtc: number;
  noticePeriodDays: number;
  appliedDate: string;
  resumeFileName?: string;
  nextAction?: string;
  interviewDate?: string;
  interviewTime?: string;
  interviewer?: string;
  interviewType?: 'Technical Interview' | 'HR Interview' | 'Screening Call' | 'Panel Review';
  interviewStatus?: 'Scheduled' | 'Completed' | 'Pending' | 'Rescheduled';
  interviewScore?: number;
  aiSummary?: string;
  notes?: CandidateNote[];
  employeeId?: string;
}

export interface ProjectTask {
  id: string;
  title: string;
  project: string;
  projectId?: string;
  assigneeId: string;
  assigneeName: string;
  teamEmployeeIds?: string[];
  priority: 'Urgent' | 'High' | 'Medium' | 'Low';
  status: 'Not Started' | 'Backlog' | 'In Progress' | 'Review' | 'Blocked' | 'Completed' | 'Overdue';
  startDate?: string;
  dueDate: string;
  loggedHours: number;
  estimatedHours: number;
  description?: string;
  siteId?: string;
  dependencies?: string[];
  linkedVisitIds?: string[];
  attachments?: { id: string; name: string; url: string; uploadedAt: string }[];
  timerSessions?: TaskTimerSession[];
  isTimerRunning?: boolean;
  isTimerPaused?: boolean;
  activeTimerStart?: string;
  activePauseStart?: string;
  breakMinutesTotal?: number;
}

export interface AssetRecord {
  id: string;
  assetTag: string;
  name: string;
  category: 'Laptop & IT' | 'SIM & Telecom' | 'Electrical Lab Tool' | 'Corporate Vehicle' | 'Office Hardware';
  modelNo: string;
  serialNo: string;
  manufacturer?: string;
  purchaseDate?: string;
  purchaseCost?: number;
  warrantyExpiry?: string;
  branchId?: BranchLocation;
  branchName?: string;
  currentLocation?: string;
  assignedTo?: string;
  assignedEmployeeId?: string;
  assignedDepartment?: string;
  assignedProjectId?: string;
  assignedProjectName?: string;
  assignedSiteId?: string;
  assignedSiteName?: string;
  assignedDate?: string;
  expectedReturnDate?: string;
  condition?: 'Excellent' | 'Good' | 'Fair' | 'Damaged' | 'Under Maintenance';
  status:
    | 'Available'
    | 'Assigned'
    | 'Allocated'
    | 'In Use'
    | 'Under Maintenance'
    | 'In Repair'
    | 'Damaged'
    | 'Lost'
    | 'Retired'
    | 'Disposed';
  documents?: { id: string; name: string; url: string; uploadedAt: string }[];
  photos?: string[];
}

export interface ExpenseClaim {
  id: string;
  employeeId: string;
  employeeName: string;
  category: 'Travel' | 'Client Dining' | 'Hardware Purchase' | 'Office Supplies' | 'Hotel & Boarding';
  amount: number;
  billDate: string;
  description: string;
  receiptNumber: string;
  status: 'Pending' | 'Approved' | 'Settled' | 'Rejected';
  currentTier: 1 | 2 | 3 | 4;
}

export interface LoanAdvance {
  id: string;
  employeeId: string;
  employeeName: string;
  loanType: 'Salary Advance' | 'Emergency Medical' | 'Personal Equipment';
  totalAmount: number;
  disbursedDate: string;
  emiMonths: number;
  monthlyEmi: number;
  remainingBalance: number;
  status: 'Active' | 'Completed' | 'Pending Approval';
}

export interface TourTravelClaim {
  id: string;
  employeeId: string;
  employeeName: string;
  destination: string;
  travelStartDate: string;
  travelEndDate: string;
  travelMode: 'Flight' | 'Train' | 'Company Vehicle' | 'Personal Cab';
  estimatedBudget: number;
  actualExpense: number;
  purpose: string;
  status: 'Pending HOD' | 'Approved' | 'Audited & Reimbursed' | 'Rejected';
  currentTier: 1 | 2 | 3 | 4;
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  category: 'Policy' | 'Holiday' | 'Corporate Update' | 'Safety Alert';
  priority: 'Urgent' | 'Important' | 'General';
  publishedDate: string;
  mandatoryAcknowledgement: boolean;
  acknowledgedBy: string[]; // employeeIds
}

export interface Celebration {
  id: string;
  employeeId?: string;
  type: 'Birthday' | 'Work Anniversary' | 'Cultural Event';
  employeeName: string;
  designation: string;
  department: string;
  date: string;
  yearsOfService?: number;
  avatarUrl: string;
}

export type BirthdayTemplateType = 'Birthday Card' | 'Birthday Wish Message';

export type BirthdayTemplateStatus = 'Active' | 'Inactive' | 'Draft';

export type BirthdayDecorativeTheme =
  | 'classic-gold'
  | 'celebration-confetti'
  | 'corporate-emerald'
  | 'premium-navy'
  | 'minimal-clean';

export interface BirthdayCardDesignConfig {
  backgroundStyle: 'gradient' | 'image';
  backgroundGradient: string;
  accentColor: string;
  textColor: string;
  decorativeTheme: BirthdayDecorativeTheme;
  showDecorations: boolean;
  showCompanyLogo: boolean;
  photoPosition: 'left' | 'top' | 'right';
  namePosition: 'left' | 'center' | 'right';
  messagePosition: 'left' | 'center' | 'right';
  showDepartmentDesignation: boolean;
  showBirthdayDate: boolean;
  showCompanyName: boolean;
  companyDisplayName: string;
  headerBadgeText: string;
}

/**
 * Reusable master Birthday Template configuration.
 * Never stores employee-specific PII or rendered employee names.
 */
export interface BirthdayTemplate {
  id: string;
  name: string;
  type: BirthdayTemplateType;
  message: string;
  backgroundImage?: string;
  logo?: string;
  designConfig: BirthdayCardDesignConfig;
  status: BirthdayTemplateStatus;
  isDefault: boolean;
  createdBy: string;
  createdAt: string;
  updatedBy: string;
  updatedAt: string;
}

/**
 * Generated Birthday Card instance linked to a specific Birthday Event, Employee, and Template.
 * Preserves historical template snapshot so future default-template changes never overwrite past history.
 */
export interface BirthdayCardHistoryRecord {
  id: string;
  birthdayEventId: string;
  employeeId: string;
  year: number;
  birthdayDateLabel: string;
  templateId: string;
  templateName: string;
  templateType: BirthdayTemplateType;
  renderedMessage: string;
  backgroundImageSnapshot?: string;
  logoSnapshot?: string;
  designConfigSnapshot: BirthdayCardDesignConfig;
  source: 'Automatic' | 'Manual';
  generatedBy: string;
  generatedAt: string;
}

export interface BirthdayWish {
  id: string;
  birthdayEventId: string;
  birthdayEmployeeId: string;
  birthdayEmployeeName: string;
  year: number;
  senderEmployeeId: string;
  senderName: string;
  senderDepartment?: string;
  senderDesignation?: string;
  senderAvatarUrl?: string;
  message: string;
  templateId?: string;
  templateName?: string;
  createdAt: string;
}

export interface CalendarFocusTarget {
  employeeId: string;
  birthdayEventId?: string;
  openWishModal?: boolean;
}

export interface CompanyCalendarEvent {
  id: string;
  name: string;
  eventType: 'Company Event';
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  startTime?: string; // HH:mm
  endTime?: string;   // HH:mm
  allDay: boolean;
  location: string;
  description: string;
  applicableBranch: BranchLocation | 'all';
  applicableDepartment: string; // 'All' or department name
  applicableEmployees: string;  // e.g. 'All Employees' or specific scope
  remarks?: string;
  createdByEmployeeId?: string;
  createdByName?: string;
  createdAt: string;
}

export interface HelpdeskTicket {
  id: string;
  ticketNo: string;
  employeeId: string;
  employeeName: string;
  category: 'IT Hardware' | 'Payroll Query' | 'Leave & Attendance' | 'Admin Facilities' | 'POSH Grievance';
  subject: string;
  description: string;
  priority: 'Urgent' | 'High' | 'Medium' | 'Low';
  status: 'Open' | 'In Progress' | 'Escalated to POSH IC' | 'Resolved';
  createdDate: string;
  isPoshEscalation: boolean;
  assignedTo?: string;
  resolutionRemarks?: string;
}

export interface ResignationExit {
  id: string;
  employeeId: string;
  employeeName: string;
  branchId?: BranchLocation;
  branchName?: string;
  resignationDate: string;
  noticePeriodDays: number;
  lastWorkingDay: string;
  reason: string;
  status: 'Submitted' | 'Manager Approved' | 'Clearance In Progress' | 'Settled & Exited';
  gratuityPayable: number;
  leaveEncashmentPayable: number;
  toolsCleared: boolean;
  itAssetsCleared: boolean;
  financeCleared: boolean;
}

export interface LearningContentItem {
  id: string;
  title: string;
  contentType: 'video' | 'document' | 'quiz' | 'assessment' | 'practical' | 'live_training' | 'survey';
  description: string;
  fileUrl?: string;
  fileType?: string;
  durationMinutes?: number;
  mandatory: boolean;
  minWatchPercentage?: number;
  minReadingMinutes?: number;
  acknowledgementRequired?: boolean;
  passingScore?: number;
  questionsCount?: number;
  trainerName?: string;
  liveMeetingDate?: string;
  liveMeetingLink?: string;
  practicalTaskDetails?: string;
  evidenceRequired?: boolean;
}

export interface ProgramStage {
  id: string;
  order: number;
  title: string;
  stageType: 'Pre-Joining' | 'Onboarding' | 'Induction' | 'Training' | 'Safety' | 'Technical' | 'Practical' | 'Assessment' | 'Certification';
  timelineLabel: string; // e.g. "Day 1", "Day 7", "Day 30"
  mandatory: boolean;
  prerequisiteStageId?: string;
  completionRule: 'All content completed' | 'Minimum 80% score' | 'Trainer approval' | 'Manager review';
  trainerAssigned?: string;
  contents: LearningContentItem[];
}

export interface ProgramCertificationConfig {
  certificateTitle: string;
  certificateType: 'Completion Certificate' | 'Training Certificate' | 'Technical Certificate' | 'Safety Certificate' | 'Compliance Certificate';
  codePrefix: string; // e.g. "ZKC-TRN-2026"
  validityMonths: number; // 0 = never expires, 12 = 1 year, 24 = 2 years
  requirements: {
    mandatoryModules: boolean;
    passQuizzes: boolean;
    practicalApproved: boolean;
    trainerSignoff: boolean;
    managerApproval: boolean;
  };
  authorizedSignatoryName: string;
  authorizedSignatoryRole: string;
}

export interface LearningProgram {
  id: string;
  name: string;
  code: string;
  description: string;
  programType: 'Employee Onboarding' | 'Department Induction' | 'Technical Training' | 'Compliance Training' | 'Safety Training' | 'Leadership Program' | 'Certification Program';
  targetDepartment: string;
  targetDesignation: string;
  targetBranch: string;
  durationDays: number;
  startRule: 'Joining Date' | 'Specific Date' | 'Manual Start' | 'Manager Approval';
  learningMode: 'Sequential' | 'Parallel' | 'Mixed';
  status: 'Draft' | 'Published' | 'Archived';
  version: string;
  enrolledCount: number;
  completionRate: number;
  stages: ProgramStage[];
  certification: ProgramCertificationConfig;
  createdDate: string;
  lastUpdated: string;
}

export type OnboardingStageKey =
  | 'New Joiner'
  | 'Employee Onboarding'
  | 'Documents'
  | 'Induction'
  | 'Onboarding Checklist'
  | 'Final Review'
  | 'Completed Onboarding';

export interface InductionMilestoneItem {
  id: string;
  title: string;
  category: 'HR Welcome' | 'Policy & Compliance' | 'Department Orientation' | 'Workplace Setup';
  description: string;
  owner: string;
  isCompleted: boolean;
  completedAt?: string;
  verifiedBy?: string;
}

export interface FinalChecklistItem {
  id: string;
  title: string;
  category:
    | 'Statutory & KYC'
    | 'Employment & Contract'
    | 'HR Induction'
    | 'Department Orientation'
    | 'Final Review & Sign-off'
    | 'Safety & Compliance'
    | 'Technical & Training'
    | 'Assessments & Practical'
    | 'Approvals & Certification';
  description: string;
  isMandatory: boolean;
  isCompleted: boolean;
  autoVerified: boolean;
  completedAt?: string;
  verifiedBy?: string;
  requiredRole?: 'Employee' | 'Trainer' | 'Manager' | 'HR Admin';
}

export type OnboardingStageStatus = 'Locked' | 'Current' | 'Completed';

export interface OnboardingAuditEntry {
  id: string;
  timestamp: string;
  stage: OnboardingStageKey;
  action: string;
  actor: string;
  role: string;
  details: string;
}

export interface EmployeeOnboardingMetadata {
  trackId: string;
  trackName: string;
  startDate: string;
  expectedCompletionDate: string;
  assignedHr: string;
  assignedManager: string;
  coordinator: string;
  notes?: string;
}

export interface EmployeeOnboardingProgress {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  department: string;
  designation: string;
  branchId?: BranchLocation;
  branchName?: string;
  workLocationId?: string;
  programId: string;
  programName: string;
  joiningDate: string;
  currentStageOrder: number;
  onboardingStage?: OnboardingStageKey;

  // Strict Sequential Stage Completion Flags
  newJoinerCompleted?: boolean;
  newJoinerCompletedAt?: string;
  newJoinerCompletedBy?: string;

  employeeOnboardingCompleted?: boolean;
  employeeOnboardingCompletedAt?: string;
  employeeOnboardingCompletedBy?: string;

  documentsCompleted?: boolean;
  documentsCompletedAt?: string;
  documentsCompletedBy?: string;

  inductionCompleted?: boolean;
  inductionCompletedAt?: string;
  inductionCompletedBy?: string;
  inductionChecklist?: InductionMilestoneItem[];

  checklistCompleted?: boolean;
  checklistCompletedAt?: string;
  checklistCompletedBy?: string;

  finalReviewCompleted?: boolean;
  finalReviewCompletedAt?: string;
  finalReviewCompletedBy?: string;

  onboardingMetadata?: EmployeeOnboardingMetadata;
  auditHistory?: OnboardingAuditEntry[];

  onboardingCompletedAt?: string;
  completedContentIds: string[];
  quizScores: Record<string, number>;
  practicalStatus: Record<string, 'pending' | 'submitted' | 'approved' | 'rework' | 'rejected'>;
  trainerSignoff: boolean;
  managerApproval: boolean;
  hrApproval: boolean;
  hrApprovalRemarks?: string;
  status:
    | 'Pre-Joining'
    | 'In Progress'
    | 'Checklist Review'
    | 'HR Approval Pending'
    | 'Completed'
    | 'Assessment Pending';
  certificateGenerated: boolean;
  certificateId?: string;
  certificateIssueDate?: string;
  completionPercentage: number;
  finalChecklist: FinalChecklistItem[];
}

export type ProbationStatus =
  | 'On Track'
  | 'Confirmation Review Due'
  | 'Pending HR Approval'
  | 'Extended'
  | 'Confirmed Full-Time'
  | 'Not Confirmed';

export type ProbationTrainingStatus =
  | 'Not Started'
  | 'In Progress'
  | 'Completed'
  | 'Failed'
  | 'Overdue';

export interface ProbationTrainingVideo {
  id: string;
  title: string;
  durationSeconds: number;
  durationLabel: string;
  description?: string;
  videoUrl?: string;
  watchProgressSeconds: number;
  completionPercentage: number;
  isCompleted: boolean;
  completedAt?: string;
  lastWatchedAt?: string;
  notes?: string;
}

export interface ProbationTrainingAssignment {
  id: string;
  courseId?: string;
  trainingName: string;
  category: string;
  trainer: string;
  trainingType:
    | 'Safety'
    | 'Company Policy'
    | 'Department Process'
    | 'Technical & Lab'
    | 'Mandatory Compliance'
    | 'Leadership';
  startDate: string;
  dueDate: string;
  duration: string;
  deliveryMode: 'Online' | 'Offline' | 'Blended';
  required?: boolean;
  courseMaterials: string;
  assessmentTitle: string;
  score?: number;
  passingScore: number;
  progressPercentage: number;
  status: ProbationTrainingStatus;
  videos?: ProbationTrainingVideo[];
  assignedAt: string;
  assignedBy: string;
  completedAt?: string;
}

export type ProbationFeedbackCategory =
  | 'Work Quality'
  | 'Attendance'
  | 'Discipline'
  | 'Communication'
  | 'Teamwork'
  | 'Technical Skills'
  | 'Learning Ability'
  | 'Productivity'
  | 'Behaviour'
  | 'Overall Performance';

export type ProbationRecommendation =
  | 'Confirm Employment'
  | 'Extend Probation'
  | 'Do Not Confirm';

export interface ProbationFeedbackRecord {
  id: string;
  submittedAt: string;
  submittedBy: string;
  reviewerRole: string;
  ratings: Record<ProbationFeedbackCategory, 1 | 2 | 3 | 4 | 5>;
  averageRating: number;
  strengths?: string;
  areasForImprovement?: string;
  managerComments: string;
  hrComments?: string;
  recommendation?: ProbationRecommendation;
}

export interface ProbationConfirmationForm {
  employeePerformance: 'Meets Expectations' | 'Exceeds Expectations' | 'Needs Improvement';
  trainingStatus: 'Completed' | 'Partially Completed' | 'Not Completed';
  attendanceStatus: 'Satisfactory' | 'Needs Improvement';
  overallRecommendation: 'Confirm as Full-Time Employee' | 'Extend Probation' | 'Do Not Confirm';
  managerComments: string;
  hrComments: string;
  finalRecommendation: string;
  overallScore: number;
  submittedAt?: string;
  submittedBy?: string;
}

export interface ProbationMilestone {
  id: string;
  monthNumber: number;
  title: string;
  subtitle: string;
  targetDate: string;
  status: 'Completed' | 'In Progress' | 'Upcoming';
  completedAt?: string;
  notes?: string;
}

export interface ProbationExtensionEntry {
  id: string;
  extendedAt: string;
  extendedBy: string;
  extensionMonths: number;
  previousEndDate: string;
  newEndDate: string;
  reason: string;
  improvementRequirements: string;
  newReviewDate: string;
}

export interface ProbationAuditEntry {
  id: string;
  timestamp: string;
  stage: string;
  action: string;
  actor: string;
  details: string;
}

export interface ProbationRecord {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  joiningDate: string;
  department: string;
  designation: string;
  branchId?: BranchLocation;
  branch: string;
  reportingManager: string;
  employmentType: Employee['employmentType'];
  probationPeriodMonths: number;
  probationStartDate: string;
  probationEndDate: string;
  probationStatus: ProbationStatus;
  onboardingStatus: 'Completed';
  onboardingCompletedAt?: string;
  probationStartedCompleted?: boolean;
  probationStartedCompletedAt?: string;
  lmsCompleted?: boolean;
  lmsCompletedAt?: string;
  lmsCompletedBy?: string;
  milestones: ProbationMilestone[];
  trainings: ProbationTrainingAssignment[];
  feedbacks: ProbationFeedbackRecord[];
  attendanceEvaluated?: boolean;
  attendanceEvaluationStatus?: 'Satisfactory' | 'Needs Improvement';
  attendanceEvaluatedAt?: string;
  attendanceEvaluatedBy?: string;
  attendanceEvaluationRemarks?: string;
  confirmationForm?: ProbationConfirmationForm;
  finalDecision?: ProbationRecommendation;
  probationCompletedAt?: string;
  probationCompletedBy?: string;
  extensionHistory: ProbationExtensionEntry[];
  auditHistory: ProbationAuditEntry[];
  confirmedAt?: string;
  confirmedBy?: string;
  extensionReason?: string;
  newReviewDate?: string;
  improvementRequirements?: string;
  doNotConfirmReason?: string;
  reviewRemarks?: string;
}

export type ProvisioningApprovalStatus = 'Pending Approval' | 'Accepted' | 'Rejected';

export interface ProvisioningApplicationAccess {
  id: string;
  name: string;
  category: 'Core HRMS' | 'Communication' | 'Operations & Field' | 'Security & VPN' | 'Finance';
  accessLevel: 'Standard' | 'Editor' | 'Approver' | 'Admin';
  granted: boolean;
  grantedAt?: string;
  grantedBy?: string;
}

export interface ProvisioningDeviceItem {
  id: string;
  deviceType: string;
  required: boolean;
  status: 'Pending' | 'Assigned' | 'Not Required';
  assetId?: string;
  assetTag?: string;
  serialNo?: string;
  assignedAt?: string;
  assignedBy?: string;
}

export interface ProvisioningOtherAccessItem {
  id: string;
  label: string;
  details: string;
  completed: boolean;
  completedAt?: string;
  completedBy?: string;
}

export type ProvisioningAssetType =
  | 'Laptop'
  | 'Desktop'
  | 'Mobile Phone'
  | 'SIM Card'
  | 'Monitor'
  | 'Keyboard'
  | 'Mouse'
  | 'Headset'
  | 'ID Card'
  | 'Access Card'
  | 'Company Email'
  | 'Company Vehicle'
  | 'Other';

export type ProvisionedAssetCondition = 'New' | 'Good' | 'Fair' | 'Damaged';

export type ProvisionedAssetStatus =
  | 'Requested'
  | 'Reserved'
  | 'Issued'
  | 'Active'
  | 'Returned'
  | 'Lost'
  | 'Damaged'
  | 'Replaced'
  | 'Cancelled';

export type EmployeeAssetProvisioningStatus =
  | 'Not Started'
  | 'In Progress'
  | 'Partially Completed'
  | 'Completed';

export type ProvisioningChecklistKey =
  | 'id_card'
  | 'access_card'
  | 'company_email'
  | 'sim_card'
  | 'mobile_phone'
  | 'laptop'
  | 'other';

export interface ProvisionedAssetSpecifications {
  // Laptop / Desktop / Hardware
  brand?: string;
  model?: string;
  hostname?: string;
  processor?: string;
  ram?: string;
  storage?: string;
  os?: string;
  // Mobile Phone
  imei1?: string;
  imei2?: string;
  phoneNumber?: string;
  // SIM Card
  mobileNumber?: string;
  simIccid?: string;
  telecomProvider?: string;
  plan?: string;
  activationDate?: string;
  // ID Card / Access Card
  cardNumber?: string;
  accessLevel?: string;
  // Company Email (NEVER stores passwords)
  emailAddress?: string;
  emailProvider?: string;
  createdDate?: string;
  // Company Vehicle / Other
  vehicleNumber?: string;
  otherDetails?: string;
}

export interface ProvisionedAssetAcknowledgement {
  confirmed: boolean;
  acknowledgedBy: string;
  acknowledgedAt: string;
  employeeId: string;
  typedSignature?: string;
  signatureDataUrl?: string;
}

export interface ProvisionedAssetReturnDetails {
  returnedAt: string;
  returnedBy: string;
  returnOutcome: 'Returned' | 'Damaged' | 'Missing';
  returnedCondition?: ProvisionedAssetCondition;
  returnRemarks?: string;
}

export interface ProvisionedAssetAllocation {
  id: string;
  employeeId: string;
  assetId?: string;
  assetType: ProvisioningAssetType;
  assetName: string;
  assetCode?: string;
  serialNumber?: string;
  quantity: number;
  assignedDate: string;
  issuedTime?: string;
  condition: ProvisionedAssetCondition;
  status: ProvisionedAssetStatus;
  issuedBy: string;
  receivedBy: string;
  /** Historical branch context snapshot at time of issuance — preserved across future transfers */
  assignedBranchId?: BranchLocation;
  assignedBranchName?: string;
  accessories?: string;
  remarks?: string;
  specifications?: ProvisionedAssetSpecifications;
  acknowledgement?: ProvisionedAssetAcknowledgement;
  returnDetails?: ProvisionedAssetReturnDetails;
  updatedAt?: string;
  updatedBy?: string;
}

export interface ProvisioningChecklistItem {
  key: ProvisioningChecklistKey;
  label: string;
  assetTypes: ProvisioningAssetType[];
  required: boolean;
  markedNotRequiredBy?: string;
  markedNotRequiredAt?: string;
}

export type ProvisioningAuditAction =
  | 'Provisioning Created'
  | 'Branch Assigned'
  | 'Branch Changed'
  | 'Asset Requested'
  | 'Asset Reserved'
  | 'Asset Issued'
  | 'Asset Acknowledged'
  | 'Asset Updated'
  | 'Asset Returned'
  | 'Asset Marked Damaged'
  | 'Asset Marked Missing'
  | 'Asset Replaced'
  | 'Checklist Updated'
  | 'Provisioning Completed';

export interface ProvisioningAuditEntry {
  id: string;
  employeeId: string;
  assetId?: string;
  allocationId?: string;
  action: ProvisioningAuditAction;
  performedBy: string;
  performedByRole?: string;
  timestamp: string;
  remarks?: string;
}

export interface EmployeeProvisioningRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  joiningDate?: string;
  department: string;
  designation: string;
  /** Canonical Branch ID selected during Provisioning (branch display name derived from Branch Master) */
  assignedBranchId?: BranchLocation;
  branch: string;
  reportingManager: string;
  onboardingCompletionDate?: string;
  onboardingStatus?: string;
  accountCreated: boolean;
  username: string;
  accountStatus: 'Pending' | 'Active';
  ssoEnabled: boolean;
  mfaEnforced: boolean;
  officialEmail: string;
  emailProvisioned: boolean;
  emailProvider: 'Microsoft 365' | 'Google Workspace';
  distributionLists: string[];
  assignedSystemRole: UserRole;
  roleAssigned: boolean;
  departmentFoldersAccess: boolean;
  branchFacilityAccess: boolean;
  biometricIdIssued: boolean;
  accessGroups: string[];
  applications: ProvisioningApplicationAccess[];
  devices: ProvisioningDeviceItem[];
  otherAccess: ProvisioningOtherAccessItem[];
  provisioningStatus: 'Pending' | 'In Progress' | 'Provisioned';
  approvalStatus?: ProvisioningApprovalStatus;
  acceptedAt?: string;
  acceptedBy?: string;
  rejectedAt?: string;
  rejectedBy?: string;
  rejectionReason?: string;
  triggeredFromOnboardingAt?: string;
  provisioningDate?: string;
  provisionedAt?: string;
  provisionedBy?: string;
  notes?: string;
  /** Unified Employee Asset Provisioning fields (shared by Probation & IT Provisioning) */
  provisionedAssets?: ProvisionedAssetAllocation[];
  basicChecklist?: ProvisioningChecklistItem[];
  assetProvisioningStatus?: EmployeeAssetProvisioningStatus;
  provisioningAuditLog?: ProvisioningAuditEntry[];
  branchChangeHistory?: BranchChangeAuditEntry[];
}

export interface LMSCourse {
  id: string;
  code: string;
  title: string;
  category: 'Safety' | 'Metrology' | 'Statutory' | 'Field Operations' | 'Technical Lab' | 'Operations';
  department: string;
  durationHours: number;
  modulesCount: number;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  isMandatory: boolean;
  trainerName: string;
  status: 'Published' | 'Draft' | 'Archived';
  thumbnailUrl?: string;
  description: string;
}

export interface LMSTrainingSession {
  id: string;
  title: string;
  courseId?: string;
  courseTitle: string;
  trainerId: string;
  trainerName: string;
  sessionType: 'Classroom' | 'Online Webinar' | 'Lab Practical' | 'Field Workshop' | 'Classroom Workshop' | 'Field Practical';
  date: string;
  startTime: string;
  endTime: string;
  location: string;
  meetingUrl?: string;
  maxParticipants: number;
  enrolledEmployeeIds: string[];
  attendedEmployeeIds: string[];
  department: string;
  branchId?: BranchLocation;
  branchName?: string;
  isMandatory: boolean;
  status: 'Scheduled' | 'In Progress' | 'Completed' | 'Cancelled';
}

export interface LMSQuizResultRecord {
  id: string;
  employeeId: string;
  courseId: string;
  quizId: string;
  quizTitle: string;
  score: number;
  passingScore: number;
  passed: boolean;
  completedAt: string;
  certificateIssued?: boolean;
}

export interface LMSTrainer {
  id: string;
  name: string;
  employeeId?: string;
  type?: 'Internal Staff' | 'External Specialist' | 'Accredited NABL Auditor';
  department: string;
  expertise?: string;
  email: string;
  phone: string;
  activeSessionsCount: number;
  assignedSessionsCount?: number;
  designation?: string;
  bio?: string;
  specialties?: string[];
  rating?: number;
}

export interface ToastNotification {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message: string;
  timestamp: number;
}

// ============================================================================
// EMPLOYEE MAPPING (SINGLE SOURCE OF TRUTH KEYED BY Employee.id)
// ============================================================================

export interface DepartmentMasterItem {
  id: string;
  code: string;
  name: string;
  active: boolean;
}

export interface DesignationMasterItem {
  id: string;
  code: string;
  name: string;
  departmentId?: string;
  active: boolean;
}

export interface WorkLocationMasterItem {
  id: string;
  code: string;
  name: string;
  branchId: BranchLocation;
  type: 'Head Office' | 'Branch Office' | 'Calibration Lab' | 'Field Site Hub' | 'Remote / Hybrid';
  active: boolean;
}

export interface PayrollGroupMasterItem {
  id: string;
  code: string;
  name: string;
  salaryCycle: 'Monthly' | 'Bi-Weekly' | 'Weekly';
  defaultStructure: string;
  active: boolean;
}

export interface CostCenterMasterItem {
  id: string;
  code: string;
  name: string;
  departmentId?: string;
  active: boolean;
}

export interface AttendanceGroupMasterItem {
  id: string;
  code: string;
  name: string;
  workSchedule: string;
  active: boolean;
}

export interface LeavePolicyBundleMasterItem {
  id: string;
  code: string;
  name: string;
  leaveGroup: string;
  accrualPolicy: string;
  carryForwardPolicy: string;
  includedLeavePolicyIds: string[];
  active: boolean;
}

export interface HolidayCalendarMasterItem {
  id: string;
  code: string;
  name: string;
  branchId: BranchLocation | 'all';
  active: boolean;
}

export type EmployeeMappingStatus = 'Fully Mapped' | 'Partially Mapped' | 'Not Mapped';

export type SubMappingStatus = 'Mapped' | 'Partial' | 'Not Mapped';

export type PfContributionBasis = 'Basic' | 'Statutory Cap (₹15,000)' | 'Custom PF Wage';
export type EsiContributionBasis = 'Gross Salary' | 'Custom ESI Wage';
export type StatutoryDisplayStatus = 'Enabled' | 'Disabled' | 'Not Configured';

export interface StatutoryPayrollConfig {
  pfActive: boolean; // Active / Inactive statutory PF rule switch
  defaultPfApplicable: boolean; // Default PF applicability for newly onboarded employees (false = No)
  defaultPfContributionBasis: PfContributionBasis; // Default PF wage base ('Basic' | 'Statutory Cap (₹15,000)' | 'Custom PF Wage')
  pfWageCeilingEnabled: boolean; // Enforce statutory wage ceiling when basis is Basic
  defaultEmployeePfRate: number; // % e.g. 12
  defaultEmployerPfRate: number; // % e.g. 12
  defaultEpsApplicable: boolean; // Whether employer EPS pension split applies by default
  epsRate: number; // % e.g. 8.33
  pfWageCap: number; // INR e.g. 15000
  pfEffectiveDate: string; // YYYY-MM-DD effective date of statutory PF rule
  pfEstablishmentCode: string; // Company EPFO establishment code
  defaultEmployeeEsiRate: number; // % e.g. 0.75
  defaultEmployerEsiRate: number; // % e.g. 3.25
  esiWageThreshold: number; // INR e.g. 21000
  ptThreshold: number; // INR e.g. 15000
  ptAmount: number; // INR e.g. 200
  updatedBy?: string;
  updatedAt?: string;
}

export interface StatutoryEffectiveSnapshot {
  effectiveFrom: string; // YYYY-MM-DD
  pfApplicable: boolean;
  pfMemberId?: string;
  pfUanNumber?: string;
  pfJoiningDate?: string;
  pfContributionBasis?: PfContributionBasis;
  pfWage?: number;
  employeePfRate?: number;
  employerPfRate?: number;
  epsApplicable?: boolean;
  pfEstablishmentCode?: string;
  esiApplicable: boolean;
  esiNumber?: string;
  esiJoiningDate?: string;
  esiContributionBasis?: EsiContributionBasis;
  esiWage?: number;
  employeeEsiRate?: number;
  employerEsiRate?: number;
}

export type MappingChangeCategory =
  | 'Organizational'
  | 'Branch'
  | 'Department'
  | 'Designation'
  | 'Work Location'
  | 'Reporting Manager'
  | 'Payroll'
  | 'Statutory'
  | 'PF & ESI'
  | 'Attendance'
  | 'Leave'
  | 'Asset'
  | 'Bulk Mapping';

export interface PendingEffectiveMappingChange {
  id: string;
  employeeId: string;
  effectiveFrom: string; // YYYY-MM-DD
  previousEffectiveUntil: string; // YYYY-MM-DD (day before effectiveFrom)
  updates: Partial<EmployeeMappingUpdatePayload>;
  summary: string;
  reason: string;
  scheduledBy: string;
  scheduledAt: string;
  applied?: boolean;
}

export interface EmployeeMappingRecord {
  employeeId: string; // Permanent primary key referencing Employee.id

  // Organizational Mapping (Canonical Master IDs)
  departmentId?: string;
  designationId?: string;
  branchId?: BranchLocation;
  workLocationId?: string;
  reportingManagerId?: string;
  isTopLevelExecutive?: boolean;

  // Payroll Mapping
  payrollEligible: boolean;
  payrollGroupId?: string;
  salaryStructure?: string;
  salaryCycle?: 'Monthly' | 'Bi-Weekly' | 'Weekly';
  paymentMethod?: SalaryPaymentMethod;
  pfApplicable: boolean;
  esiApplicable: boolean;
  ptApplicable: boolean;
  tdsApplicable?: boolean;
  taxRegime: 'New' | 'Old';
  costCenterId?: string;
  payrollBranchId?: BranchLocation;

  // PF & ESI Statutory Mapping (Synced with canonical Employee fields)
  pfMemberId?: string;
  pfUanNumber?: string;
  pfJoiningDate?: string;
  pfContributionBasis?: PfContributionBasis;
  pfWage?: number;
  employeePfRate?: number;
  employerPfRate?: number;
  epsApplicable?: boolean;
  pfEstablishmentCode?: string;
  pfEffectiveFrom?: string;

  esiNumber?: string;
  esiJoiningDate?: string;
  esiContributionBasis?: EsiContributionBasis;
  esiWage?: number;
  employeeEsiRate?: number;
  employerEsiRate?: number;
  esiEffectiveFrom?: string;

  statutoryHistory?: StatutoryEffectiveSnapshot[];

  // Attendance Mapping
  attendanceEligible: boolean;
  attendanceGroupId?: string;
  shiftId?: string; // Canonical ShiftDefinition.id
  weeklyOffPolicy?: string;
  attendanceLocationId?: string; // Canonical WorkLocationMasterItem.id
  biometricDeviceId?: string; // Canonical KioskDevice.id
  workSchedule?: string;

  // Leave Mapping
  leaveEligible: boolean;
  leavePolicyId?: string; // Canonical LeavePolicyBundleMasterItem.id
  leaveGroupId?: string;
  accrualPolicy?: string;
  holidayCalendarId?: string; // Canonical HolidayCalendarMasterItem.id
  carryForwardPolicy?: string;

  // Effective Dating & Scheduled Changes
  effectiveFrom: string; // YYYY-MM-DD
  pendingChanges?: PendingEffectiveMappingChange[];

  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}

export interface EmployeeMappingUpdatePayload {
  departmentId?: string;
  designationId?: string;
  branchId?: BranchLocation;
  workLocationId?: string;
  reportingManagerId?: string;
  isTopLevelExecutive?: boolean;

  payrollEligible?: boolean;
  payrollGroupId?: string;
  salaryStructure?: string;
  salaryCycle?: 'Monthly' | 'Bi-Weekly' | 'Weekly';
  paymentMethod?: SalaryPaymentMethod;
  pfApplicable?: boolean;
  esiApplicable?: boolean;
  ptApplicable?: boolean;
  tdsApplicable?: boolean;
  taxRegime?: 'New' | 'Old';
  costCenterId?: string;
  payrollBranchId?: BranchLocation;

  // PF & ESI Statutory Mapping Payload
  pfMemberId?: string;
  pfUanNumber?: string;
  pfJoiningDate?: string;
  pfContributionBasis?: PfContributionBasis;
  pfWage?: number;
  employeePfRate?: number;
  employerPfRate?: number;
  epsApplicable?: boolean;
  pfEstablishmentCode?: string;
  pfEffectiveFrom?: string;

  esiNumber?: string;
  esiJoiningDate?: string;
  esiContributionBasis?: EsiContributionBasis;
  esiWage?: number;
  employeeEsiRate?: number;
  employerEsiRate?: number;
  esiEffectiveFrom?: string;

  attendanceEligible?: boolean;
  attendanceGroupId?: string;
  shiftId?: string;
  weeklyOffPolicy?: string;
  attendanceLocationId?: string;
  biometricDeviceId?: string;
  workSchedule?: string;

  leaveEligible?: boolean;
  leavePolicyId?: string;
  leaveGroupId?: string;
  accrualPolicy?: string;
  holidayCalendarId?: string;
  carryForwardPolicy?: string;
}

export interface EmployeeMappingHistoryEntry {
  id: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  mappingType: MappingChangeCategory;
  fieldLabel: string;
  previousValue: string;
  newValue: string;
  effectiveDate: string; // YYYY-MM-DD
  effectiveUntil?: string; // Previous record end date when transferred
  changedBy: string;
  changedAt: string;
  reason: string;
  auditEventCode: string;
  isScheduledFuture?: boolean;
}

export interface EmployeeMappingFocusTarget {
  employeeId?: string;
  statusFilter?: EmployeeMappingStatus | 'all';
  tab?: 'org' | 'payroll' | 'statutory' | 'attendance' | 'leave' | 'assets' | 'team' | 'history';
}

export * from './performance';
export * from './attendance';
export * from './fieldOperations';

