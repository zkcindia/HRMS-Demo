import {
  AttendanceRecord,
  Employee,
  GatePassActivityEntry,
  GatePassItem,
  GatePassPurpose,
  LeaveRequest,
  StaffMovementPass,
} from '../types/hrms';
import {
  AttendanceDeductionBreakdown,
  AttendanceRulesConfig,
  GatePassSettingsConfig,
  HolidayItem,
  LocationWorkingHoursProfile,
  ShiftAssignmentHistory,
  ShiftDefinition,
} from '../types/attendance';
import {
  ACTIVE_CANONICAL_BRANCH_IDS,
  DEFAULT_PRIMARY_BRANCH_ID,
  getBranchNameById,
} from './branchMaster';

export const ATTENDANCE_RULES_STORAGE_KEY = 'zkc_hrms_attendance_rules_v1';

export const DEFAULT_ATTENDANCE_RULES: AttendanceRulesConfig = {
  updatedAt: '2026-03-01T09:00:00.000Z',
  updatedBy: 'Rajesh Sharma (Super Admin)',
  locationProfiles: [
    {
      id: 'LOC-OFFICE',
      locationType: 'Office',
      label: 'Lightcircle Jaidev Vihar (Office / HQ)',
      applicableBranches: ['LCJDV01'],
      shiftName: 'Office Standard Shift',
      startTime: '09:30',
      endTime: '18:30',
      requiredWorkingHours: 8,
      minimumWorkingHours: 7.5,
      weeklyWorkingDays: 6,
      weekOffRule: 'Sunday',
      enabled: true,
    },
    {
      id: 'LOC-SHOWROOM',
      locationType: 'Showroom',
      label: 'Lightcircle Bapuji Nagar (Showroom)',
      applicableBranches: ['BBSR01'],
      shiftName: 'Showroom Operational Shift',
      startTime: '10:00',
      endTime: '20:00',
      requiredWorkingHours: 9,
      minimumWorkingHours: 8,
      weeklyWorkingDays: 6,
      weekOffRule: 'Sunday',
      enabled: true,
    },
    {
      id: 'LOC-BRANCH',
      locationType: 'Branch',
      label: 'Zumia Homes Bapuji Nagar (Experience Center)',
      applicableBranches: ['ZHBN01'],
      shiftName: 'Branch & Experience Center Shift',
      startTime: '09:00',
      endTime: '18:00',
      requiredWorkingHours: 8,
      minimumWorkingHours: 7.5,
      weeklyWorkingDays: 6,
      weekOffRule: 'Sunday',
      enabled: true,
    },
  ],
  breakRules: {
    breaksAllowed: true,
    breakStartTime: '11:00',
    breakEndTime: '17:30',
    maxBreakDurationMinutes: 15,
    maxBreaksPerDay: 2,
    shortBreakRulesNote: 'Two tea/short breaks up to 15 minutes each inside permitted hours.',
    lunchBreakEnabled: true,
    lunchStartTime: '13:00',
    lunchEndTime: '14:00',
    lunchDurationMinutes: 60,
  },
  latePunchRules: {
    gracePeriodMinutes: 10,
    lateArrivalThresholdMinutes: 10,
    allowedLateCountPerMonth: 3,
    lateDeductionEnabled: true,
    repeatedLatePenalty: 'half_day',
    halfDayLateThresholdMinutes: 90,
    absentLateThresholdMinutes: 180,
  },
  earlyLeavingRules: {
    allowedEarlyMinutes: 10,
    earlyLeavingThresholdMinutes: 15,
    deductionEnabled: true,
    halfDayEarlyThresholdMinutes: 90,
    requireApproval: true,
  },
  salaryDeductionRules: {
    enabled: true,
    latePunchDeduction: true,
    earlyLeavingDeduction: true,
    absentDeduction: true,
    halfDayDeduction: true,
    missingPunchHandling: 'mark_half_day',
    unapprovedAbsenceDeduction: true,
    deductionType: 'percentage_daily',
    lateDeductionAmountOrPct: 25,
    earlyDeductionAmountOrPct: 25,
    halfDayDeductionPercent: 50,
    absentDeductionPercent: 100,
    unapprovedAbsenceMultiplier: 1.5,
    deductionFrequency: 'after_monthly_limit',
  },
  missingPunchRules: {
    missingCheckInAction: 'regularization_required',
    missingCheckOutAction: 'regularization_required',
    allowManualCorrection: true,
    requireApproval: true,
    regularizationWindowDays: 3,
    approverRoles: ['manager', 'hr_manager', 'super_admin'],
  },
  overtimeRules: {
    enabled: true,
    minimumOvertimeMinutes: 30,
    calculationMethod: 'excess_required_hours',
    requireApproval: true,
    standardRateMultiplier: 1.5,
    weekOffRateMultiplier: 2.0,
    holidayRateMultiplier: 2.0,
  },
  shortLeaveRules: {
    allowed: true,
    maxDurationMinutes: 120,
    maxShortLeavesPerMonth: 2,
    requireApproval: true,
    deductIfExceeded: true,
    exceededDeductionType: 'half_day',
    exceededDeductionAmount: 500,
  },
  gatePassSettings: {
    outTimeMode: 'AUTOMATIC',
    approvalRequired: true,
    approverSource: 'Reporting Manager',
    authorizedApproverEmployeeId: 'EMP-1002',
    returnTimeRequired: true,
    itemsDetailsRequired: false,
    proofPhotoRequired: false,
    rejectionReasonRequired: true,
  },
};

export function mergeAttendanceRulesWithDefaults(
  raw?: Partial<AttendanceRulesConfig> | null
): AttendanceRulesConfig {
  if (!raw) return JSON.parse(JSON.stringify(DEFAULT_ATTENDANCE_RULES));
  return {
    updatedAt: raw.updatedAt || DEFAULT_ATTENDANCE_RULES.updatedAt,
    updatedBy: raw.updatedBy || DEFAULT_ATTENDANCE_RULES.updatedBy,
    locationProfiles:
      Array.isArray(raw.locationProfiles) && raw.locationProfiles.length > 0
        ? raw.locationProfiles.map((p, idx) => {
            const defProf =
              DEFAULT_ATTENDANCE_RULES.locationProfiles.find((dp) => dp.id === p.id) ||
              DEFAULT_ATTENDANCE_RULES.locationProfiles[idx] ||
              DEFAULT_ATTENDANCE_RULES.locationProfiles[0];
            const activeSet = new Set(ACTIVE_CANONICAL_BRANCH_IDS.map((id) => id.toLowerCase()));
            const preservedActiveBranches = Array.isArray(p.applicableBranches)
              ? p.applicableBranches.filter((b) => activeSet.has(String(b).toLowerCase()))
              : [];
            const nextApplicableBranches =
              preservedActiveBranches.length > 0
                ? preservedActiveBranches
                : defProf.applicableBranches;
            const isLegacyDefaultLabel =
              p.label === 'Head Office / Corporate' ||
              p.label === 'Retail Showroom / Experience Center' ||
              p.label === 'Field Branch / Plant Operations';
            return {
              ...defProf,
              ...p,
              label: isLegacyDefaultLabel ? defProf.label : p.label || defProf.label,
              applicableBranches: nextApplicableBranches,
            };
          })
        : JSON.parse(JSON.stringify(DEFAULT_ATTENDANCE_RULES.locationProfiles)),
    breakRules: { ...DEFAULT_ATTENDANCE_RULES.breakRules, ...(raw.breakRules || {}) },
    latePunchRules: { ...DEFAULT_ATTENDANCE_RULES.latePunchRules, ...(raw.latePunchRules || {}) },
    earlyLeavingRules: {
      ...DEFAULT_ATTENDANCE_RULES.earlyLeavingRules,
      ...(raw.earlyLeavingRules || {}),
    },
    salaryDeductionRules: {
      ...DEFAULT_ATTENDANCE_RULES.salaryDeductionRules,
      ...(raw.salaryDeductionRules || {}),
    },
    missingPunchRules: {
      ...DEFAULT_ATTENDANCE_RULES.missingPunchRules,
      ...(raw.missingPunchRules || {}),
    },
    overtimeRules: { ...DEFAULT_ATTENDANCE_RULES.overtimeRules, ...(raw.overtimeRules || {}) },
    shortLeaveRules: {
      ...DEFAULT_ATTENDANCE_RULES.shortLeaveRules,
      ...(raw.shortLeaveRules || {}),
    },
    gatePassSettings: {
      ...DEFAULT_ATTENDANCE_RULES.gatePassSettings,
      ...(raw.gatePassSettings || {}),
    },
  };
}

/**
 * Format current system NOW time as "HH:MM AM/PM".
 * Strictly used for Automatic Gate Pass Out Time (NEVER sourced from attendance check-out).
 */
export function formatCurrentSystemTime12h(date: Date = new Date()): string {
  const h24 = date.getHours();
  const m = date.getMinutes();
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

export function resolveLocationProfileForEmployee(
  employee: Employee | undefined,
  rules: AttendanceRulesConfig
): LocationWorkingHoursProfile | undefined {
  if (!rules?.locationProfiles?.length) return undefined;
  const active = rules.locationProfiles.filter((p) => p.enabled);
  if (active.length === 0) return rules.locationProfiles[0];

  if (employee) {
    const exactBranch = active.find((p) =>
      p.applicableBranches.some((b) => b !== 'all' && b === employee.branch)
    );
    if (exactBranch) return exactBranch;

    const deptLower = (employee.department || '').toLowerCase();
    const locLower = (employee.branch || '').toLowerCase();
    if (deptLower.includes('showroom') || locLower.includes('showroom') || deptLower.includes('sales')) {
      const showroom = active.find((p) => p.locationType === 'Showroom');
      if (showroom) return showroom;
    }
    if (deptLower.includes('field') || deptLower.includes('site') || deptLower.includes('lab')) {
      const branchProf = active.find((p) => p.locationType === 'Branch');
      if (branchProf) return branchProf;
    }
  }

  return active.find((p) => p.locationType === 'Office') || active[0];
}

/**
 * Parse a time string ("09:30", "09:30:15", "02:15 PM") into total minutes from midnight.
 */
export function parseTimeToMinutes(timeStr?: string | null): number | null {
  if (!timeStr) return null;
  const trimmed = timeStr.trim();
  if (!trimmed) return null;

  const amPmMatch = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)$/i);
  if (amPmMatch) {
    let hours = parseInt(amPmMatch[1], 10);
    const mins = parseInt(amPmMatch[2], 10);
    if (hours < 1 || hours > 12 || mins < 0 || mins > 59) return null;
    const period = amPmMatch[4].toUpperCase();
    if (period === 'PM' && hours !== 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;
    return hours * 60 + mins;
  }

  const h24Match = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (h24Match) {
    const hours = parseInt(h24Match[1], 10);
    const mins = parseInt(h24Match[2], 10);
    if (hours < 0 || hours > 23 || mins < 0 || mins > 59) return null;
    return hours * 60 + mins;
  }

  return null;
}

export function formatMinutesToHHMMSS(totalMinutes: number): string {
  const clamped = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = Math.floor(clamped % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;
}

export function formatTimeDisplay12h(timeStr?: string): string {
  const mins = parseTimeToMinutes(timeStr);
  if (mins === null) return timeStr || '--:--';
  const h24 = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

export function enumerateDatesBetween(fromDate: string, toDate: string): string[] {
  if (!fromDate || !toDate) return [];
  const start = new Date(`${fromDate}T00:00:00`);
  const end = new Date(`${toDate}T00:00:00`);
  if (isNaN(start.getTime()) || isNaN(end.getTime()) || end < start) return [];

  const dates: string[] = [];
  const cursor = new Date(start);
  let safety = 0;
  while (cursor <= end && safety < 366) {
    dates.push(cursor.toISOString().split('T')[0]);
    cursor.setDate(cursor.getDate() + 1);
    safety += 1;
  }
  return dates;
}

/**
 * Determine the shift applicable to an employee on a specific historical/current/future date.
 * Preserves historical shift assignments when future shift changes are applied.
 */
export function getApplicableShift(
  employeeId: string,
  date: string,
  employees: Employee[],
  shifts: ShiftDefinition[],
  shiftAssignments: ShiftAssignmentHistory[],
  rules?: AttendanceRulesConfig
): ShiftDefinition {
  const emp = employees.find((e) => e.id === employeeId);
  const activeAssignments = shiftAssignments
    .filter((a) => a.employeeId === employeeId && a.effectiveFrom <= date)
    .sort((a, b) => (a.effectiveFrom < b.effectiveFrom ? 1 : -1));

  let baseShift: ShiftDefinition | undefined;

  if (activeAssignments.length > 0) {
    const matchedShift = shifts.find((s) => s.id === activeAssignments[0].newShiftId);
    if (matchedShift) baseShift = matchedShift;
  }

  if (!baseShift && emp) {
    const deptBranchShift = shifts.find(
      (s) =>
        s.isActive &&
        (s.applicableBranch === 'all' || s.applicableBranch === emp.branch) &&
        s.applicableDepartment !== 'All' &&
        emp.department.toLowerCase().includes(s.applicableDepartment.toLowerCase().split(' ')[0])
    );
    if (deptBranchShift) baseShift = deptBranchShift;
  }

  const fallback: ShiftDefinition = baseShift || shifts[0] || {
    id: 'SHIFT-GEN',
    code: 'GEN-01',
    name: 'General Shift (Corporate & HQ)',
    startTime: '09:30',
    endTime: '18:30',
    gracePeriodMinutes: 10,
    breakDurationMinutes: 60,
    minWorkingHours: 8,
    overtimeThresholdMinutes: 30,
    overtimeMultiplier: 1.5,
    weeklyOffRule: 'Sunday',
    applicableBranch: 'all',
    applicableDepartment: 'All',
    isActive: true,
  };

  if (rules) {
    const locProfile = resolveLocationProfileForEmployee(emp, rules);
    if (locProfile) {
      return {
        ...fallback,
        name: locProfile.shiftName || fallback.name,
        startTime: locProfile.startTime,
        endTime: locProfile.endTime,
        gracePeriodMinutes: rules.latePunchRules.gracePeriodMinutes,
        breakDurationMinutes: rules.breakRules.lunchBreakEnabled
          ? rules.breakRules.lunchDurationMinutes
          : rules.breakRules.maxBreakDurationMinutes,
        minWorkingHours: locProfile.minimumWorkingHours,
        overtimeThresholdMinutes: rules.overtimeRules.minimumOvertimeMinutes,
        overtimeMultiplier: rules.overtimeRules.standardRateMultiplier,
        weeklyOffRule: locProfile.weekOffRule,
      };
    }
  }

  return fallback;
}

export function getHolidayForDate(
  date: string,
  employee: Employee | undefined,
  holidays: HolidayItem[]
): HolidayItem | null {
  return (
    holidays.find((h) => {
      if (h.date !== date) return false;
      const branchMatch = !employee || h.branch === 'all' || h.branch === employee.branch;
      const deptMatch = !employee || h.department === 'All' || h.department === employee.department;
      return branchMatch && deptMatch;
    }) || null
  );
}

export function isWeeklyOffDate(date: string, shift: ShiftDefinition): boolean {
  const d = new Date(`${date}T00:00:00`);
  if (isNaN(d.getTime())) return false;
  const day = d.getDay(); // 0 = Sun, 6 = Sat

  switch (shift.weeklyOffRule) {
    case 'Sunday':
      return day === 0;
    case 'Saturday & Sunday':
      return day === 0 || day === 6;
    case 'Alternate Saturday & Sunday': {
      if (day === 0) return true;
      if (day === 6) {
        const weekOfMonth = Math.ceil(d.getDate() / 7);
        return weekOfMonth === 2 || weekOfMonth === 4;
      }
      return false;
    }
    case 'Custom':
    case 'Rotational':
      return (shift.customWeeklyOffDays || [0]).includes(day);
    default:
      return day === 0;
  }
}

export interface ComputedAttendanceMetrics {
  workingHours: number;
  breakMinutes: number;
  effectiveHours: number;
  lateMinutes: number;
  earlyExitMinutes: number;
  overtimeMinutes: number;
  overtimeHours: number;
  computedStatus: AttendanceRecord['status'];
  ruleProfileLabel?: string;
  breakExceededMinutes?: number;
  latePenaltyTriggered?: boolean;
  earlyExitFlagged?: boolean;
  overtimeMultiplierUsed?: number;
}

export function calculateAttendanceMetrics(params: {
  punchIn?: string;
  punchOut?: string;
  breakSessions?: { start: string; end?: string; minutes: number }[];
  shift: ShiftDefinition;
  overrideStatus?: AttendanceRecord['status'];
  rules?: AttendanceRulesConfig;
  employee?: Employee;
  monthlyLateCount?: number;
  isWeeklyOff?: boolean;
  isHoliday?: boolean;
}): ComputedAttendanceMetrics {
  const {
    punchIn,
    punchOut,
    breakSessions = [],
    shift,
    overrideStatus,
    rules,
    employee,
    monthlyLateCount = 0,
    isWeeklyOff = false,
    isHoliday = false,
  } = params;

  const locProfile = rules ? resolveLocationProfileForEmployee(employee, rules) : undefined;
  const effectiveStartTime = locProfile?.startTime || shift.startTime;
  const effectiveEndTime = locProfile?.endTime || shift.endTime;
  const effectiveRequiredHours = locProfile?.requiredWorkingHours ?? shift.minWorkingHours;
  const effectiveMinHours = locProfile?.minimumWorkingHours ?? shift.minWorkingHours;
  const graceMinutes = rules ? rules.latePunchRules.gracePeriodMinutes : shift.gracePeriodMinutes;
  const lateThreshold = rules
    ? Math.max(rules.latePunchRules.gracePeriodMinutes, rules.latePunchRules.lateArrivalThresholdMinutes)
    : shift.gracePeriodMinutes;
  const allowedEarly = rules ? rules.earlyLeavingRules.allowedEarlyMinutes : 0;
  const earlyThreshold = rules ? rules.earlyLeavingRules.earlyLeavingThresholdMinutes : 1;

  const shiftStartMins = parseTimeToMinutes(effectiveStartTime) ?? 9 * 60 + 30;
  const shiftEndMins = parseTimeToMinutes(effectiveEndTime) ?? 18 * 60 + 30;
  const inMins = parseTimeToMinutes(punchIn);
  const outMins = parseTimeToMinutes(punchOut);

  let lateMinutes = 0;
  if (inMins !== null) {
    const allowedStart = shiftStartMins + Math.max(graceMinutes, lateThreshold);
    if (inMins > allowedStart) {
      lateMinutes = inMins - shiftStartMins;
    }
  }

  const breakMinutes = breakSessions.reduce((sum, b) => sum + (b.minutes || 0), 0);
  const maxAllowedBreakTotal = rules
    ? rules.breakRules.maxBreakDurationMinutes * rules.breakRules.maxBreaksPerDay +
      (rules.breakRules.lunchBreakEnabled ? rules.breakRules.lunchDurationMinutes : 0)
    : shift.breakDurationMinutes;
  const breakExceededMinutes = Math.max(0, breakMinutes - maxAllowedBreakTotal);

  let totalSpanMinutes = 0;
  let earlyExitMinutes = 0;
  let earlyExitFlagged = false;

  if (inMins !== null && outMins !== null) {
    totalSpanMinutes = outMins >= inMins ? outMins - inMins : 1440 - inMins + outMins;
    if (outMins < shiftEndMins && outMins >= inMins) {
      const rawEarly = shiftEndMins - outMins;
      if (rawEarly > allowedEarly) {
        earlyExitMinutes = rawEarly;
        earlyExitFlagged = rawEarly >= earlyThreshold;
      }
    }
  } else if (inMins !== null && !punchOut) {
    totalSpanMinutes = 0;
  }

  const effectiveMinutes = Math.max(0, totalSpanMinutes - breakMinutes);
  const workingHours = Number((totalSpanMinutes / 60).toFixed(2));
  const effectiveHours = Number((effectiveMinutes / 60).toFixed(2));

  const shiftDurationMins =
    shiftEndMins >= shiftStartMins ? shiftEndMins - shiftStartMins : 1440 - shiftStartMins + shiftEndMins;
  const expectedNetShiftMins = Math.max(
    effectiveRequiredHours * 60,
    shiftDurationMins - (rules?.breakRules.lunchBreakEnabled ? rules.breakRules.lunchDurationMinutes : shift.breakDurationMinutes)
  );

  let overtimeMinutes = 0;
  const otEnabled = rules ? rules.overtimeRules.enabled : true;
  const otMinThreshold = rules ? rules.overtimeRules.minimumOvertimeMinutes : shift.overtimeThresholdMinutes;
  const overtimeMultiplierUsed = rules
    ? isHoliday
      ? rules.overtimeRules.holidayRateMultiplier
      : isWeeklyOff
      ? rules.overtimeRules.weekOffRateMultiplier
      : rules.overtimeRules.standardRateMultiplier
    : shift.overtimeMultiplier;

  if (otEnabled && outMins !== null) {
    if (rules?.overtimeRules.calculationMethod === 'post_shift_end' && outMins > shiftEndMins) {
      const postEnd = outMins - shiftEndMins;
      if (postEnd >= otMinThreshold) {
        overtimeMinutes = postEnd;
      }
    } else if (effectiveMinutes > expectedNetShiftMins + otMinThreshold) {
      overtimeMinutes = effectiveMinutes - expectedNetShiftMins;
    }
  }
  const overtimeHours = Number((overtimeMinutes / 60).toFixed(2));

  let latePenaltyTriggered = false;
  let computedStatus: AttendanceRecord['status'] = overrideStatus || 'present';
  if (!overrideStatus || overrideStatus === 'present' || overrideStatus === 'late' || overrideStatus === 'half_day') {
    if (rules && lateMinutes >= rules.latePunchRules.absentLateThresholdMinutes) {
      computedStatus = 'absent';
      latePenaltyTriggered = true;
    } else if (
      (rules && lateMinutes >= rules.latePunchRules.halfDayLateThresholdMinutes) ||
      (rules && earlyExitMinutes >= rules.earlyLeavingRules.halfDayEarlyThresholdMinutes) ||
      (outMins !== null && effectiveHours < effectiveMinHours * 0.6)
    ) {
      computedStatus = 'half_day';
      latePenaltyTriggered = lateMinutes > 0;
    } else if (lateMinutes > 0) {
      if (
        rules &&
        monthlyLateCount + 1 > rules.latePunchRules.allowedLateCountPerMonth &&
        rules.latePunchRules.repeatedLatePenalty === 'half_day'
      ) {
        computedStatus = 'half_day';
        latePenaltyTriggered = true;
      } else {
        computedStatus = 'late';
        latePenaltyTriggered =
          Boolean(rules) && monthlyLateCount + 1 > (rules?.latePunchRules.allowedLateCountPerMonth ?? 3);
      }
    } else {
      computedStatus = 'present';
    }
  }

  return {
    workingHours,
    breakMinutes,
    effectiveHours,
    lateMinutes,
    earlyExitMinutes,
    overtimeMinutes,
    overtimeHours,
    computedStatus,
    ruleProfileLabel: locProfile ? `${locProfile.locationType}: ${locProfile.startTime}–${locProfile.endTime}` : shift.name,
    breakExceededMinutes,
    latePenaltyTriggered,
    earlyExitFlagged,
    overtimeMultiplierUsed,
  };
}

/**
 * Computes rule-driven monthly attendance salary deductions & overtime pay for a given employee.
 * Directly powers Payroll generation and the Attendance Rules live simulator.
 */
export function calculateAttendanceDeductionsForEmployee(
  employee: Employee,
  attendanceRecords: AttendanceRecord[],
  rules: AttendanceRulesConfig
): AttendanceDeductionBreakdown {
  const empRecords = attendanceRecords.filter((r) => r.employeeId === employee.id);
  const monthlyGross = Math.round((employee.annualCtc || 600000) / 12);
  const dailyWage = Math.round(monthlyGross / 26);
  const hourlyWage = dailyWage / 8;

  let lateCount = 0;
  let earlyExitCount = 0;
  let halfDayCount = 0;
  let absentCount = 0;
  let missingPunchCount = 0;
  let overtimeHoursTotal = 0;

  for (const r of empRecords) {
    if ((r.lateMinutes || 0) > 0 || r.status === 'late') lateCount += 1;
    if ((r.earlyExitMinutes || 0) >= rules.earlyLeavingRules.earlyLeavingThresholdMinutes) {
      earlyExitCount += 1;
    }
    if (r.status === 'half_day') halfDayCount += 1;
    if (r.status === 'absent') absentCount += 1;
    if ((r.punchIn && !r.punchOut && r.status !== 'leave' && r.status !== 'holiday') || (!r.punchIn && r.punchOut)) {
      missingPunchCount += 1;
    }
    if (r.overtimeHours && r.overtimeHours > 0) {
      overtimeHoursTotal += r.overtimeHours;
    }
  }

  const sd = rules.salaryDeductionRules;
  if (!sd.enabled) {
    return {
      employeeId: employee.id,
      lateCount,
      earlyExitCount,
      halfDayCount,
      absentCount,
      missingPunchCount,
      lateDeductionAmount: 0,
      earlyDeductionAmount: 0,
      halfDayDeductionAmount: 0,
      absentDeductionAmount: 0,
      missingPunchDeductionAmount: 0,
      totalAttendanceDeduction: 0,
      overtimeHoursTotal: Number(overtimeHoursTotal.toFixed(2)),
      overtimePayAmount: rules.overtimeRules.enabled
        ? Math.round(overtimeHoursTotal * hourlyWage * rules.overtimeRules.standardRateMultiplier)
        : 0,
    };
  }

  const billableLateCount =
    sd.deductionFrequency === 'after_monthly_limit'
      ? Math.max(0, lateCount - rules.latePunchRules.allowedLateCountPerMonth)
      : lateCount;

  const latePerOccurrence =
    sd.deductionType === 'fixed'
      ? sd.lateDeductionAmountOrPct
      : Math.round((dailyWage * sd.lateDeductionAmountOrPct) / 100);
  const earlyPerOccurrence =
    sd.deductionType === 'fixed'
      ? sd.earlyDeductionAmountOrPct
      : Math.round((dailyWage * sd.earlyDeductionAmountOrPct) / 100);

  const lateDeductionAmount =
    sd.latePunchDeduction && rules.latePunchRules.lateDeductionEnabled
      ? billableLateCount * latePerOccurrence
      : 0;
  const earlyDeductionAmount =
    sd.earlyLeavingDeduction && rules.earlyLeavingRules.deductionEnabled
      ? earlyExitCount * earlyPerOccurrence
      : 0;
  const halfDayDeductionAmount = sd.halfDayDeduction
    ? Math.round(halfDayCount * ((dailyWage * sd.halfDayDeductionPercent) / 100))
    : 0;
  const absentMultiplier = sd.unapprovedAbsenceDeduction ? sd.unapprovedAbsenceMultiplier : 1;
  const absentDeductionAmount = sd.absentDeduction
    ? Math.round(absentCount * ((dailyWage * sd.absentDeductionPercent) / 100) * absentMultiplier)
    : 0;

  let missingPunchDeductionAmount = 0;
  if (missingPunchCount > 0) {
    if (sd.missingPunchHandling === 'mark_absent') {
      missingPunchDeductionAmount = missingPunchCount * dailyWage;
    } else if (sd.missingPunchHandling === 'mark_half_day') {
      missingPunchDeductionAmount = Math.round(missingPunchCount * dailyWage * 0.5);
    }
  }

  const totalAttendanceDeduction =
    lateDeductionAmount +
    earlyDeductionAmount +
    halfDayDeductionAmount +
    absentDeductionAmount +
    missingPunchDeductionAmount;

  const overtimePayAmount = rules.overtimeRules.enabled
    ? Math.round(overtimeHoursTotal * hourlyWage * rules.overtimeRules.standardRateMultiplier)
    : 0;

  return {
    employeeId: employee.id,
    lateCount,
    earlyExitCount,
    halfDayCount,
    absentCount,
    missingPunchCount,
    lateDeductionAmount,
    earlyDeductionAmount,
    halfDayDeductionAmount,
    absentDeductionAmount,
    missingPunchDeductionAmount,
    totalAttendanceDeduction,
    overtimeHoursTotal: Number(overtimeHoursTotal.toFixed(2)),
    overtimePayAmount,
  };
}

/**
 * Resolves a real central Super Administrator Employee as the Gate Pass approver.
 * Enterprise RBAC policy: Only Super Administrator can approve, reject, or verify Gate Passes.
 * NEVER fabricates static/hardcoded non-existent approvers.
 */
export function resolveGatePassApprover(
  employee: Employee | undefined,
  employees: Employee[],
  _settings: GatePassSettingsConfig,
  preferredApproverEmployeeId?: string
): { approverEmployeeId: string; approverName: string; approverRole: string } {
  const isSuperAdminEmployee = (e: Employee): boolean =>
    e.hrmsRole === 'super_admin' ||
    e.hrmsRole === 'managing_director' ||
    e.id === 'EMP-1001' ||
    /super\s*admin|managing\s*director/i.test(e.designation || '');

  if (preferredApproverEmployeeId) {
    const explicit = employees.find(
      (e) =>
        e.id === preferredApproverEmployeeId &&
        e.id !== employee?.id &&
        isSuperAdminEmployee(e)
    );
    if (explicit) {
      return {
        approverEmployeeId: explicit.id,
        approverName: explicit.fullName,
        approverRole: explicit.designation || 'Super Administrator',
      };
    }
  }

  const superAdminApprover =
    employees.find((e) => e.id !== employee?.id && e.hrmsRole === 'super_admin') ||
    employees.find((e) => e.id !== employee?.id && isSuperAdminEmployee(e)) ||
    employees.find((e) => isSuperAdminEmployee(e)) ||
    employees[0];

  return {
    approverEmployeeId: superAdminApprover?.id || '',
    approverName: superAdminApprover?.fullName || 'Super Administrator',
    approverRole: superAdminApprover?.designation || 'Super Administrator',
  };
}

export function isGpsRequiredForPurpose(purpose?: GatePassPurpose | string): boolean {
  if (!purpose) return false;
  if (purpose === 'Personal Visit') return false;
  return (
    purpose === 'Customer Visit' ||
    purpose === 'Branch Visit' ||
    purpose === 'Showroom / Branch-to-Branch Visit'
  );
}

export function isBranchVisitPurpose(purpose?: GatePassPurpose | string): boolean {
  return (
    purpose === 'Branch Visit' ||
    purpose === 'Showroom / Branch-to-Branch Visit'
  );
}

export function calculateHaversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000; // meters
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Normalizes legacy StaffMovementPass records loaded from localStorage so they always satisfy
 * the Gate Pass schema with itemsTaken, outTimeMode, approverEmployeeId, GPS tracking fields, and activityLog.
 */
export function normalizeLegacyGatePass(
  raw: StaffMovementPass,
  employees: Employee[],
  rules: AttendanceRulesConfig
): StaffMovementPass {
  const emp = employees.find((e) => e.id === raw.employeeId);
  const validPurposes: GatePassPurpose[] = [
    'Personal Visit',
    'Customer Visit',
    'Branch Visit',
    'Showroom / Branch-to-Branch Visit',
  ];
  let purpose: GatePassPurpose = validPurposes.includes(raw.purpose as GatePassPurpose)
    ? (raw.purpose as GatePassPurpose)
    : 'Customer Visit';

  if (!validPurposes.includes(raw.purpose as GatePassPurpose)) {
    const mt = String(raw.movementType || '').toLowerCase();
    if (mt.includes('personal')) purpose = 'Personal Visit';
    else if (mt.includes('showroom') || mt.includes('branch')) purpose = 'Branch Visit';
    else purpose = 'Customer Visit';
  }

  const resolvedApprover = resolveGatePassApprover(
    emp,
    employees,
    rules.gatePassSettings,
    raw.approverEmployeeId
  );

  const itemsTaken: GatePassItem[] = Array.isArray(raw.itemsTaken)
    ? raw.itemsTaken
    : (raw.outsideToolsAttached || []).map((t, i) => ({
        id: `${raw.id}-ITEM-${i + 1}`,
        itemName: t,
        quantity: 1,
        details: 'Carried for movement assignment',
        condition: 'Good',
      }));

  const activityLog: GatePassActivityEntry[] =
    Array.isArray(raw.activityLog) && raw.activityLog.length > 0
      ? raw.activityLog
      : [
          {
            id: `${raw.id}-ACT-1`,
            gatePassId: raw.id,
            employeeId: raw.employeeId,
            action: 'Gate Pass Created',
            user: raw.employeeName,
            userEmployeeId: raw.employeeId,
            timestamp: raw.createdAt || `${raw.date || new Date().toISOString().split('T')[0]} ${raw.departureTime}`,
            details: `${purpose} — Out Time: ${raw.departureTime}`,
          },
        ];

  const gpsRequired = isGpsRequiredForPurpose(purpose);
  const isAlreadyReturnedOrClosed =
    raw.status === 'Completed' ||
    raw.status === 'Returned' ||
    raw.status === 'Return Confirmed' ||
    raw.status === 'Verified' ||
    raw.status === 'Verification Required' ||
    raw.status === 'Returned - Verification Required' ||
    raw.status === 'Item Discrepancy' ||
    raw.status === 'Returned - Damaged';
  const isOutActive =
    raw.status === 'Out' ||
    raw.status === 'Out of Office' ||
    raw.status === 'Overdue' ||
    raw.status === 'Return Pending' ||
    raw.status === 'Return Verification';

  const normalizedGpsStatus = !gpsRequired
    ? 'Disabled'
    : raw.gpsTrackingStatus
    ? raw.gpsTrackingStatus
    : isAlreadyReturnedOrClosed
    ? raw.status === 'Completed' || raw.status === 'Verified'
      ? 'Completed'
      : 'Stopped'
    : isOutActive
    ? 'Active'
    : 'Not Started';

  const sourceBranchId =
    raw.sourceBranchId ||
    raw.branchId ||
    raw.branchVisitDetails?.sourceBranchId ||
    emp?.branchId ||
    emp?.branch ||
    DEFAULT_PRIMARY_BRANCH_ID;

  const destinationBranchId =
    raw.destinationBranchId ||
    raw.branchVisitDetails?.destinationBranchId ||
    undefined;

  return {
    ...raw,
    employeeCode: raw.employeeCode || emp?.employeeCode,
    designation: raw.designation || emp?.designation,
    branchId: sourceBranchId,
    sourceBranchId,
    destinationBranchId,
    branchName: getBranchNameById(sourceBranchId, raw.branchName || emp?.branchName || ''),
    purpose,
    outTimeMode: raw.outTimeMode || 'AUTOMATIC',
    gpsTrackingEnabled: gpsRequired,
    gpsTrackingStatus: normalizedGpsStatus,
    locationHistory: Array.isArray(raw.locationHistory) ? raw.locationHistory : [],
    itemsTaken,
    approverEmployeeId: raw.approverEmployeeId || resolvedApprover.approverEmployeeId,
    approverName: raw.approverName || resolvedApprover.approverName,
    approverRole: raw.approverRole || resolvedApprover.approverRole,
    activityLog,
  };
}

export function calculateLeaveDaysBreakdown(params: {
  fromDate: string;
  toDate: string;
  isHalfDay: boolean;
  employee: Employee | undefined;
  shift: ShiftDefinition;
  holidays: HolidayItem[];
  deductOnHolidayOrWeeklyOff: boolean;
}) {
  const { fromDate, toDate, isHalfDay, employee, shift, holidays, deductOnHolidayOrWeeklyOff } = params;
  const allDates = enumerateDatesBetween(fromDate, toDate);
  let holidaysCount = 0;
  let weeklyOffsCount = 0;
  let workingDaysCount = 0;

  allDates.forEach((d) => {
    const hol = getHolidayForDate(d, employee, holidays);
    const off = isWeeklyOffDate(d, shift);
    if (hol) holidaysCount += 1;
    else if (off) weeklyOffsCount += 1;
    else workingDaysCount += 1;
  });

  if (isHalfDay && allDates.length === 1) {
    return {
      totalCalendarDays: 1,
      holidaysCount,
      weeklyOffsCount,
      workingDaysCount: holidaysCount > 0 || weeklyOffsCount > 0 ? 0 : 0.5,
      deductibleDays: deductOnHolidayOrWeeklyOff ? 0.5 : holidaysCount > 0 || weeklyOffsCount > 0 ? 0 : 0.5,
      dates: allDates,
    };
  }

  const deductibleDays = deductOnHolidayOrWeeklyOff ? allDates.length : workingDaysCount;

  return {
    totalCalendarDays: allDates.length,
    holidaysCount,
    weeklyOffsCount,
    workingDaysCount,
    deductibleDays,
    dates: allDates,
  };
}

export type PunchActionType = 'check_in' | 'break_start' | 'break_end' | 'check_out';

export interface PunchValidationResult {
  valid: boolean;
  error?: string;
  warning?: string;
  requiresOverride?: boolean;
  approvedLeave?: LeaveRequest;
  holiday?: HolidayItem | null;
  isWeeklyOff?: boolean;
}

export function validatePunchAction(params: {
  action: PunchActionType;
  existingRecord?: AttendanceRecord;
  employee?: Employee;
  date: string;
  shift: ShiftDefinition;
  holidays: HolidayItem[];
  leaveRequests: LeaveRequest[];
  authorizedOverride?: boolean;
  rules?: AttendanceRulesConfig;
}): PunchValidationResult {
  const { action, existingRecord, employee, date, shift, holidays, leaveRequests, authorizedOverride, rules } = params;

  if (!employee) {
    return { valid: false, error: 'Employee master record not found.' };
  }

  if (['Exited', 'Terminated', 'Suspended', 'Inactive'].includes(employee.status)) {
    return {
      valid: false,
      error: `Attendance punch blocked: Employee status is "${employee.status}".`,
    };
  }

  // Check approved leave on date
  const approvedLeave = leaveRequests.find(
    (l) =>
      l.employeeId === employee.id &&
      l.status === 'approved' &&
      l.fromDate <= date &&
      l.toDate >= date &&
      l.leaveType !== 'Work From Home (WFH)'
  );

  if (approvedLeave && action === 'check_in' && !authorizedOverride) {
    return {
      valid: false,
      requiresOverride: true,
      approvedLeave,
      warning: `${employee.fullName} has Approved Leave (${approvedLeave.leaveType}: ${approvedLeave.fromDate} to ${approvedLeave.toDate}). Authorized Manager/HR override is required to punch in.`,
      error: `Approved Leave conflict (${approvedLeave.id}). Authorized override required.`,
    };
  }

  const holiday = getHolidayForDate(date, employee, holidays);
  const isWeeklyOff = isWeeklyOffDate(date, shift);

  // Sequence checks
  const hasOpenBreak =
    existingRecord?.breakSessions?.some((b) => b.start && !b.end) ||
    Boolean(existingRecord?.breakStart && !existingRecord?.breakEnd);

  if (action === 'check_in') {
    if (existingRecord?.punchIn) {
      return {
        valid: false,
        error: `Duplicate Check-In prevented: ${employee.fullName} already checked in at ${existingRecord.punchIn}.`,
      };
    }
    return {
      valid: true,
      holiday,
      isWeeklyOff,
      warning: holiday
        ? `Today is a holiday (${holiday.name}). Work logged will count toward Holiday Overtime / Comp-Off.`
        : isWeeklyOff
        ? `Today is a configured Weekly Off (${shift.weeklyOffRule}).`
        : undefined,
    };
  }

  if (action === 'break_start') {
    if (rules && !rules.breakRules.breaksAllowed) {
      return { valid: false, error: 'Breaks are currently disabled under Attendance Rules & Regulations.' };
    }
    if (!existingRecord?.punchIn) {
      return { valid: false, error: 'Cannot Start Break before Check-In.' };
    }
    if (existingRecord.punchOut) {
      return { valid: false, error: 'Cannot Start Break after Check-Out.' };
    }
    if (hasOpenBreak) {
      return { valid: false, error: 'A break is already in progress. End the active break first.' };
    }
    if (rules) {
      const completedBreaks = (existingRecord.breakSessions || []).length;
      if (completedBreaks >= rules.breakRules.maxBreaksPerDay + (rules.breakRules.lunchBreakEnabled ? 1 : 0)) {
        return {
          valid: false,
          error: `Maximum breaks per day (${rules.breakRules.maxBreaksPerDay} short breaks${rules.breakRules.lunchBreakEnabled ? ' + 1 lunch' : ''}) already reached under Attendance Rules.`,
        };
      }
    }
    return { valid: true };
  }

  if (action === 'break_end') {
    if (!existingRecord?.punchIn) {
      return { valid: false, error: 'Cannot End Break without Check-In.' };
    }
    if (!hasOpenBreak) {
      return { valid: false, error: 'Invalid sequence: Cannot End Break without starting a break first.' };
    }
    return { valid: true };
  }

  if (action === 'check_out') {
    if (!existingRecord?.punchIn) {
      return { valid: false, error: 'Invalid sequence: Cannot Check-Out before Check-In.' };
    }
    if (existingRecord.punchOut) {
      return {
        valid: false,
        error: `Duplicate Check-Out prevented: Already checked out at ${existingRecord.punchOut}.`,
      };
    }
    if (hasOpenBreak) {
      return {
        valid: false,
        error: 'Active break in progress. Please End Break before Checking Out.',
      };
    }
    return { valid: true };
  }

  return { valid: true };
}

