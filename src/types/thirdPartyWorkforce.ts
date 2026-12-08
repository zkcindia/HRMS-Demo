export type ThirdPartyWorkerStatus = 'Active' | 'Inactive' | 'Transferred' | 'Exited';

export type VendorStatus = 'Active' | 'Inactive' | 'Blacklisted' | 'Expired';

export type VendorBillingModel =
  | 'Fixed Monthly Contract'
  | 'Per Worker'
  | 'Per Shift'
  | 'Per Day (Attendance-Based)'
  | 'Custom';

export type VendorBillingCycle = 'Monthly' | 'Fortnightly' | 'Quarterly' | 'Milestone-Based';

export type VendorInvoiceStatus =
  | 'Draft'
  | 'Submitted'
  | 'Under Review'
  | 'Approved'
  | 'Rejected'
  | 'Payment Prepared'
  | 'Paid';

export type VendorPaymentStatus = 'Pending' | 'Prepared' | 'Paid' | 'Hold' | 'Rejected';

export type VendorPaymentMethod = 'Bank Transfer' | 'Cheque' | 'Other';

export type ThirdPartyAttendanceStatus = 'Present' | 'Absent' | 'Half Day' | 'Leave' | 'Weekly Off';

export type VendorComplianceDocumentType =
  | 'GST Certificate'
  | 'PAN'
  | 'Contract Agreement'
  | 'Labour License'
  | 'PF Registration'
  | 'ESI Registration'
  | 'Insurance'
  | 'Other Documents';

export type ThirdPartyAuditEventType =
  | 'THIRD_PARTY_WORKER_CREATED'
  | 'THIRD_PARTY_WORKER_UPDATED'
  | 'THIRD_PARTY_WORKER_BRANCH_TRANSFERRED'
  | 'THIRD_PARTY_WORKER_EXITED'
  | 'VENDOR_CREATED'
  | 'VENDOR_UPDATED'
  | 'VENDOR_CONTRACT_CREATED'
  | 'VENDOR_CONTRACT_UPDATED'
  | 'VENDOR_INVOICE_CREATED'
  | 'VENDOR_INVOICE_APPROVED'
  | 'VENDOR_INVOICE_REJECTED'
  | 'VENDOR_PAYMENT_PREPARED'
  | 'VENDOR_PAYMENT_PAID'
  | 'VENDOR_PAYMENT_EXPORTED'
  | 'VENDOR_DOCUMENT_UPLOADED';

export interface ThirdPartyServiceCategory {
  categoryId: string;
  name: string;
  code: string;
  description: string;
  isDefault?: boolean;
  status: 'Active' | 'Inactive';
  createdAt: string;
}

export interface ThirdPartyVendor {
  vendorId: string;
  vendorCode: string;
  companyName: string;
  serviceCategoryIds: string[];
  primaryServiceCategory: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  gstin: string;
  pan: string;
  bankName: string;
  accountHolderName: string;
  accountNumber: string;
  ifsc: string;
  paymentTerms: string;
  contractStartDate: string;
  contractEndDate: string;
  status: VendorStatus;
  remarks?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ThirdPartyWorker {
  workerId: string; // e.g., 3PW-0001
  workerCode: string; // e.g., VND-SEC-101
  workerName: string;
  photo: string;
  gender: 'Male' | 'Female' | 'Other';
  dateOfBirth: string;
  phone: string;
  emergencyContact: string;
  vendorId: string;
  serviceCategoryId: string;
  serviceCategoryName: string;
  branchId: string;
  workLocation: string;
  postLocation?: string; // Gate 1, Main Reception, Warehouse, Lab Entry, etc.
  designation: string; // Security Guard, Supervisor, Housekeeping Staff, etc.
  joiningDate: string;
  contractStartDate: string;
  contractEndDate: string;
  status: ThirdPartyWorkerStatus;
  shiftId: string;
  shiftName: string;
  employmentType: 'Third Party / Contract';
  employerType: 'External Vendor';
  payrollChannel: 'Vendor Billing';
  paymentTarget: 'Vendor Company';
  remarks?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface VendorContract {
  contractId: string;
  contractNumber: string;
  vendorId: string;
  serviceCategoryId: string;
  serviceCategory: string;
  branchId: string;
  contractStartDate: string;
  contractEndDate: string;
  billingCycle: VendorBillingCycle;
  billingModel: VendorBillingModel;
  contractAmount: number;
  fixedMonthlyAmount?: number;
  perWorkerRate?: number;
  perShiftRate?: number;
  perDayRate?: number;
  sanctionedWorkersCount: number;
  paymentTerms: string;
  taxPercentage: number; // e.g. 18% GST
  slaTerms?: string;
  status: 'Active' | 'Expiring Soon' | 'Expired' | 'Terminated';
  remarks?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface VendorInvoice {
  invoiceId: string;
  invoiceNumber: string;
  vendorId: string;
  contractId: string;
  branchId: string;
  serviceCategory: string;
  billingPeriod: string; // e.g. "2025-03" or "March 2025"
  billingMonth: string; // YYYY-MM
  invoiceDate: string;
  dueDate: string;
  workersBilledCount: number;
  verifiedAttendanceDays?: number;
  verifiedShiftsCount?: number;
  baseAmount: number;
  taxPercentage: number;
  taxAmount: number;
  otherCharges: number;
  deductions: number;
  penalty: number;
  netPayable: number;
  status: VendorInvoiceStatus;
  paymentStatus: VendorPaymentStatus;
  verifiedBy?: string;
  verifiedAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  rejectedBy?: string;
  rejectedReason?: string;
  attachmentName?: string;
  remarks?: string;
  createdAt: string;
}

export interface VendorPaymentRecord {
  paymentId: string;
  invoiceId: string;
  invoiceNumber: string;
  vendorId: string;
  contractId: string;
  branchId: string;
  serviceCategory: string;
  billingPeriod: string;
  billingMonth: string; // YYYY-MM
  workersCount: number;
  baseAmount: number;
  taxAmount: number;
  deductions: number;
  penalty: number;
  netPayable: number;
  paymentDate: string;
  paymentAmount: number;
  paymentMethod: VendorPaymentMethod;
  bankName: string;
  accountHolderName: string;
  accountNumber: string;
  maskedAccountNumber: string;
  ifsc: string;
  utr?: string;
  chequeNumber?: string;
  chequeDate?: string;
  chequeBank?: string;
  paymentStatus: VendorPaymentStatus;
  approvedBy: string;
  processedBy: string;
  remarks?: string;
  createdAt: string;
}

export interface ThirdPartyAttendanceRecord {
  id: string;
  workerId: string;
  vendorId: string;
  branchId: string;
  date: string; // YYYY-MM-DD
  shiftId: string;
  shiftName: string;
  inTime: string;
  outTime: string;
  status: ThirdPartyAttendanceStatus;
  verifiedBy?: string;
  remarks?: string;
}

export interface ThirdPartyAssetAllocation {
  allocationId: string;
  workerId: string;
  vendorId: string;
  branchId: string;
  assetId?: string; // Optional link to canonical Asset Master
  itemType:
    | 'ID Card'
    | 'Uniform'
    | 'Safety Equipment'
    | 'Tools'
    | 'Access Card'
    | 'Company Phone / Device';
  itemName: string;
  identifierCode: string;
  issuedDate: string;
  returnDate?: string;
  status: 'Issued' | 'Returned' | 'Lost / Damaged';
  remarks?: string;
}

export interface ThirdPartyWorkerExitRecord {
  exitId: string;
  workerId: string;
  vendorId: string;
  branchId: string;
  exitReason: 'Contract End' | 'Vendor Replacement' | 'Performance / Conduct' | 'Branch Closure' | 'Voluntary Exit';
  exitDate: string;
  branchAccessRemoved: boolean;
  assetsReturned: boolean;
  pendingAttendanceVerified: boolean;
  finalVendorBillingCompleted: boolean;
  vendorPaymentCompleted: boolean;
  workerClosed: boolean;
  processedBy: string;
  remarks?: string;
  createdAt: string;
}

export interface VendorComplianceDocument {
  documentId: string;
  vendorId: string;
  documentType: VendorComplianceDocumentType;
  documentNumber: string;
  issueDate: string;
  expiryDate: string;
  fileName: string;
  status: 'Valid' | 'Expiring Soon' | 'Expired' | 'Pending Verification';
  verifiedBy?: string;
  remarks?: string;
}

export interface VendorPerformanceRecord {
  evaluationId: string;
  vendorId: string;
  branchId: string;
  contractId: string;
  evaluationPeriod: string; // YYYY-MM
  attendanceComplianceScore: number; // 1-5
  serviceQualityScore: number; // 1-5
  complaintsCount: number;
  incidentsCount: number;
  contractComplianceScore: number; // 1-5
  overallRating: number; // 1-5
  evaluatedBy: string;
  evaluatedAt: string;
  remarks: string;
}

export interface SecurityIncidentRecord {
  incidentId: string;
  workerId: string;
  vendorId: string;
  branchId: string;
  date: string;
  time: string;
  location: string;
  incidentType: 'Unauthorized Entry Attempt' | 'Material Gate Pass Discrepancy' | 'Safety Hazard' | 'Patrol Alert' | 'Visitor Escalation' | 'Other';
  severity: 'Low' | 'Medium' | 'High' | 'Critical';
  description: string;
  actionTaken: string;
  reportedBy: string;
  status: 'Open' | 'Investigating' | 'Resolved' | 'Closed';
}

export interface HousekeepingChecklistRecord {
  checklistId: string;
  workerId: string;
  vendorId: string;
  branchId: string;
  date: string;
  shiftName: string;
  cleaningArea: string;
  openingChecklistDone: boolean;
  closingChecklistDone: boolean;
  sanitizationVerified: boolean;
  wasteDisposalDone: boolean;
  cleaningStatus: 'Completed' | 'In Progress' | 'Attention Required';
  supervisorVerification: 'Verified' | 'Pending' | 'Re-Clean Requested';
  verifiedBy?: string;
  remarks?: string;
}

export interface ThirdPartyAuditLogEntry {
  id: string;
  eventType: ThirdPartyAuditEventType;
  timestamp: string;
  actorName: string;
  actorRole: string;
  branchId?: string;
  vendorId?: string;
  workerId?: string;
  contractId?: string;
  invoiceId?: string;
  paymentId?: string;
  summary: string;
  details?: string;
}
