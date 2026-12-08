import { BranchLocation } from './hrms';

export type WeeklyOffRule =
  | 'Sunday'
  | 'Saturday & Sunday'
  | 'Alternate Saturday & Sunday'
  | 'Custom'
  | 'Rotational';

export interface ShiftDefinition {
  id: string;
  code: string;
  name: string;
  startTime: string; // HH:mm 24h e.g. "09:30"
  endTime: string; // HH:mm 24h e.g. "18:30"
  gracePeriodMinutes: number;
  breakDurationMinutes: number;
  minWorkingHours: number;
  overtimeThresholdMinutes: number;
  overtimeMultiplier: number;
  weeklyOffRule: WeeklyOffRule;
  customWeeklyOffDays?: number[]; // 0 = Sun ... 6 = Sat
  applicableBranch: BranchLocation | 'all';
  applicableDepartment: string; // 'All' or department name
  isActive: boolean;
}

export interface ShiftAssignmentHistory {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  assignmentScope: 'Individual' | 'Department' | 'Branch' | 'Employee Group';
  previousShiftId?: string;
  previousShiftName?: string;
  newShiftId: string;
  newShiftName: string;
  effectiveFrom: string; // YYYY-MM-DD
  assignedBy: string;
  assignedAt: string;
  remarks?: string;
}

export type HolidayType =
  | 'National Holiday'
  | 'Festival Holiday'
  | 'Company Holiday'
  | 'Restricted Holiday'
  | 'Optional Holiday'
  | 'Branch-specific Holiday';

export interface HolidayItem {
  id: string;
  name: string;
  date: string; // YYYY-MM-DD
  holidayType: HolidayType;
  branch: BranchLocation | 'all';
  department: string; // 'All' or department
  description: string;
  status?: 'Observed' | 'Upcoming' | 'Inactive';
  applicableEmployees?: string;
  remarks?: string;
  recurringAnnual?: boolean;
}

export interface AttendanceTimelineEvent {
  id: string;
  timestamp: string; // HH:mm:ss or HH:mm AM/PM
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
}

export interface BreakSession {
  start: string; // HH:mm:ss
  end?: string; // HH:mm:ss
  minutes: number;
}

export interface AttendanceCorrectionRequest {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  department: string;
  date: string; // YYYY-MM-DD
  correctionType:
    | 'Missing Check-In'
    | 'Missing Check-Out'
    | 'Wrong Punch'
    | 'Incorrect Working Hours';
  requestedInTime: string; // HH:mm:ss
  requestedOutTime: string; // HH:mm:ss
  reason: string;
  attachmentName?: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  requestedBy: string;
  requestedDate: string;
  approverName?: string;
  approvedDate?: string;
  remarks?: string;
  previousSnapshot?: string;
}

export interface LeavePolicyConfig {
  id: string;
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
  code: string;
  annualLimit: number;
  accrualPerMonth: number;
  carryForwardMax: number;
  minNoticeDays: number;
  requiresApproval: boolean;
  deductOnHolidayOrWeeklyOff: boolean;
  allowHalfDay: boolean;
  description: string;
}

export interface KioskDevice {
  id: string;
  deviceCode: string;
  name: string;
  location: string;
  branch: BranchLocation;
  status: 'Active' | 'Disabled';
  requirePin: boolean;
  requireSelfie: boolean;
  pinCodeLength: number;
  lastHeartbeat: string;
  registeredAt: string;
  registeredBy: string;
}

export interface TimeAttendanceAuditEntry {
  id: string;
  timestamp: string;
  date: string;
  time: string;
  user: string;
  role: string;
  action:
    | 'Check-In'
    | 'Check-Out'
    | 'Break Start'
    | 'Break End'
    | 'Attendance Correction'
    | 'Correction Approved'
    | 'Correction Rejected'
    | 'Leave Application'
    | 'Leave Approval'
    | 'Leave Rejection'
    | 'Leave Clarification'
    | 'Leave Cancelled'
    | 'Shift Assignment'
    | 'Shift Change'
    | 'Holiday Created'
    | 'Holiday Updated'
    | 'Holiday Deleted'
    | 'Movement Request'
    | 'Movement Approval'
    | 'Movement Out'
    | 'Movement Return'
    | 'Movement Rejected'
    | 'Movement Cancelled'
    | 'Gate Pass Proof Uploaded'
    | 'Gate Pass Item Added'
    | 'Gate Pass Item Updated'
    | 'Gate Pass Approver Changed'
    | 'Admin Return Verified'
    | 'Super Admin Verified'
    | 'HR Verified'
    | 'Verification Issue Raised'
    | 'Verification Issue Resolved'
    | 'Attendance Rules Updated'
    | 'Kiosk Punch'
    | 'Kiosk Security'
    | 'Admin Override'
    | 'Birthday Wish Posted'
    | 'Birthday Template Created'
    | 'Birthday Template Updated'
    | 'Default Birthday Template Changed'
    | 'Birthday Template Deleted'
    | 'EMPLOYEE_MAPPING_CREATED'
    | 'EMPLOYEE_MAPPING_UPDATED'
    | 'EMPLOYEE_BRANCH_ASSIGNED'
    | 'EMPLOYEE_BRANCH_CHANGED'
    | 'EMPLOYEE_BRANCH_TRANSFERRED'
    | 'ONBOARDING_BRANCH_ASSIGNED'
    | 'PROVISIONING_BRANCH_ASSIGNED'
    | 'PAYROLL_BRANCH_ASSIGNED'
    | 'PAYMENT_BRANCH_ASSIGNED'
    | 'ASSET_BRANCH_CHANGED'
    | 'EMPLOYEE_DEPARTMENT_CHANGED'
    | 'EMPLOYEE_DESIGNATION_CHANGED'
    | 'EMPLOYEE_ROLE_CHANGED'
    | 'EMPLOYEE_MANAGER_CHANGED'
    | 'EMPLOYEE_PAYROLL_MAPPING_CHANGED'
    | 'EMPLOYEE_ATTENDANCE_MAPPING_CHANGED'
    | 'EMPLOYEE_LEAVE_MAPPING_CHANGED'
    | 'EMPLOYEE_ASSET_MAPPING_CHANGED'
    | 'EMPLOYEE_MAPPING_BULK_UPDATED'
    | 'PF_CONFIGURATION_UPDATED'
    | 'PF_APPLICABILITY_CHANGED'
    | 'PF_MEMBER_ID_UPDATED'
    | 'UAN_UPDATED'
    | 'ESI_CONFIGURATION_UPDATED'
    | 'ESI_APPLICABILITY_CHANGED'
    | 'ESI_NUMBER_UPDATED'
    | 'EMPLOYEE_ARCHIVED'
    | 'TRAINING_ATTENDED'
    | 'TRAINING_ATTENDANCE_REVOKED'
    | 'LMS_QUIZ_COMPLETED'
    | 'PROMOTION_APPLIED_TO_MASTER'
    | 'RBAC_PERMISSIONS_UPDATED'
    | 'RBAC_PERMISSIONS_RESET'
    | 'RESIGNATION_SUBMITTED'
    | 'EXIT_CLEARANCE_UPDATED'
    | 'EMPLOYEE_EXITED'
    | 'Company Event Created';
  employeeId: string;
  employeeName: string;
  oldBranchId?: string;
  newBranchId?: string;
  effectiveDate?: string;
  changedBy?: string;
  previousValue: string;
  newValue: string;
  reason: string;
}

export interface TimeAttendanceNotification {
  id: string;
  timestamp: string;
  recipientRole: 'employee' | 'manager' | 'hr' | 'super_admin' | 'all';
  employeeId?: string;
  title: string;
  message: string;
  category: 'attendance' | 'leave' | 'movement' | 'kiosk' | 'shift';
  isRead: boolean;
  targetModule?: string;
}

// ============================================================================
// ATTENDANCE RULES & REGULATIONS + GATE PASS SETTINGS
// ============================================================================

export type LocationProfileType = 'Office' | 'Showroom' | 'Branch';

export interface LocationWorkingHoursProfile {
  id: string;
  locationType: LocationProfileType;
  label: string;
  applicableBranches: (BranchLocation | 'all')[];
  shiftName: string;
  startTime: string; // HH:mm 24h e.g. "09:30"
  endTime: string; // HH:mm 24h e.g. "18:30"
  requiredWorkingHours: number;
  minimumWorkingHours: number;
  weeklyWorkingDays: number; // e.g. 5 or 6
  weekOffRule: WeeklyOffRule;
  enabled: boolean;
}

export interface BreakRulesConfig {
  breaksAllowed: boolean;
  breakStartTime: string; // HH:mm e.g. "11:00"
  breakEndTime: string; // HH:mm e.g. "17:00"
  maxBreakDurationMinutes: number; // e.g. 15
  maxBreaksPerDay: number; // e.g. 2
  shortBreakRulesNote: string;
  lunchBreakEnabled: boolean;
  lunchStartTime: string; // HH:mm e.g. "13:00"
  lunchEndTime: string; // HH:mm e.g. "14:00"
  lunchDurationMinutes: number; // e.g. 60
}

export interface LatePunchingRulesConfig {
  gracePeriodMinutes: number; // e.g. 10
  lateArrivalThresholdMinutes: number; // e.g. 10
  allowedLateCountPerMonth: number; // e.g. 3
  lateDeductionEnabled: boolean;
  repeatedLatePenalty: 'warning' | 'half_day' | 'salary_deduction';
  halfDayLateThresholdMinutes: number; // e.g. 90
  absentLateThresholdMinutes: number; // e.g. 180
}

export interface EarlyLeavingRulesConfig {
  allowedEarlyMinutes: number; // e.g. 10
  earlyLeavingThresholdMinutes: number; // e.g. 15
  deductionEnabled: boolean;
  halfDayEarlyThresholdMinutes: number; // e.g. 90
  requireApproval: boolean;
}

export interface SalaryDeductionRulesConfig {
  enabled: boolean;
  latePunchDeduction: boolean;
  earlyLeavingDeduction: boolean;
  absentDeduction: boolean;
  halfDayDeduction: boolean;
  missingPunchHandling: 'mark_absent' | 'mark_half_day' | 'flag_regularization';
  unapprovedAbsenceDeduction: boolean;
  deductionType: 'fixed' | 'percentage_daily';
  lateDeductionAmountOrPct: number;
  earlyDeductionAmountOrPct: number;
  halfDayDeductionPercent: number;
  absentDeductionPercent: number;
  unapprovedAbsenceMultiplier: number; // e.g. 1.5x daily wage
  deductionFrequency: 'per_occurrence' | 'after_monthly_limit' | 'monthly_cycle';
}

export interface MissingPunchRulesConfig {
  missingCheckInAction: 'regularization_required' | 'mark_half_day' | 'mark_absent';
  missingCheckOutAction: 'regularization_required' | 'auto_close_shift_end' | 'mark_half_day';
  allowManualCorrection: boolean;
  requireApproval: boolean;
  regularizationWindowDays: number;
  approverRoles: ('manager' | 'hr_manager' | 'super_admin')[];
}

export interface OvertimeRulesConfig {
  enabled: boolean;
  minimumOvertimeMinutes: number;
  calculationMethod: 'post_shift_end' | 'excess_required_hours';
  requireApproval: boolean;
  standardRateMultiplier: number; // e.g. 1.5
  weekOffRateMultiplier: number; // e.g. 2.0
  holidayRateMultiplier: number; // e.g. 2.0
}

export interface ShortLeaveRulesConfig {
  allowed: boolean;
  maxDurationMinutes: number; // e.g. 120
  maxShortLeavesPerMonth: number; // e.g. 2
  requireApproval: boolean;
  deductIfExceeded: boolean;
  exceededDeductionType: 'half_day' | 'fixed_amount';
  exceededDeductionAmount: number;
}

export type GatePassApproverSource =
  | 'Reporting Manager'
  | 'Department Manager'
  | 'HR'
  | 'Authorized Person';

export interface GatePassSettingsConfig {
  outTimeMode: 'AUTOMATIC' | 'MANUAL';
  approvalRequired: boolean;
  approverSource: GatePassApproverSource;
  authorizedApproverEmployeeId?: string;
  returnTimeRequired: boolean;
  itemsDetailsRequired: boolean;
  proofPhotoRequired: boolean;
  rejectionReasonRequired: boolean;
}

export interface AttendanceRulesConfig {
  updatedAt: string;
  updatedBy: string;
  locationProfiles: LocationWorkingHoursProfile[];
  breakRules: BreakRulesConfig;
  latePunchRules: LatePunchingRulesConfig;
  earlyLeavingRules: EarlyLeavingRulesConfig;
  salaryDeductionRules: SalaryDeductionRulesConfig;
  missingPunchRules: MissingPunchRulesConfig;
  overtimeRules: OvertimeRulesConfig;
  shortLeaveRules: ShortLeaveRulesConfig;
  gatePassSettings: GatePassSettingsConfig;
}

export interface AttendanceDeductionBreakdown {
  employeeId: string;
  lateCount: number;
  earlyExitCount: number;
  halfDayCount: number;
  absentCount: number;
  missingPunchCount: number;
  lateDeductionAmount: number;
  earlyDeductionAmount: number;
  halfDayDeductionAmount: number;
  absentDeductionAmount: number;
  missingPunchDeductionAmount: number;
  totalAttendanceDeduction: number;
  overtimeHoursTotal: number;
  overtimePayAmount: number;
}

