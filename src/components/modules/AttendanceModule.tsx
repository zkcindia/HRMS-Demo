import React, { useEffect, useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { AttendancePunchMethodLabel, AttendanceRecord } from '../../types/hrms';
import { AttendanceCorrectionRequest } from '../../types/attendance';
import {
  getApplicableShift,
  getHolidayForDate,
  isWeeklyOffDate,
  formatTimeDisplay12h,
} from '../../utils/attendanceEngine';
import { getBranchNameById } from '../../utils/branchMaster';
import { resolveEmployeeFaceTemplate } from '../../utils/faceVerification';
import { FaceModalIntent, FaceVerificationModal } from '../common/FaceVerificationModal';
import {
  AlertTriangle,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Coffee,
  Edit3,
  Eye,
  FileSpreadsheet,
  History,
  ListChecks,
  LogIn,
  LogOut,
  Printer,
  Search,
  ShieldCheck,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';

type SubTab = 'today' | 'monthly' | 'corrections' | 'reports' | 'audit';
type ReportKind =
  | 'daily_attendance'
  | 'monthly_attendance'
  | 'late_coming'
  | 'early_leaving'
  | 'overtime'
  | 'missing_punch'
  | 'leave_vs_attendance'
  | 'department_attendance'
  | 'employee_attendance'
  | 'field_duty'
  | 'staff_movement';

const REPORT_OPTIONS: { id: ReportKind; label: string; description: string }[] = [
  { id: 'daily_attendance', label: 'Daily Attendance Report', description: 'Day-by-day punch, shift, effective hours & status log' },
  { id: 'monthly_attendance', label: 'Monthly Attendance Report', description: 'Employee monthly summary of Present, Absent, Leave, Late & OT' },
  { id: 'late_coming', label: 'Late Coming Report', description: 'Punches exceeding shift grace period with late minutes' },
  { id: 'early_leaving', label: 'Early Leaving Report', description: 'Check-outs prior to configured shift end time' },
  { id: 'overtime', label: 'Overtime Report', description: 'Approved shift excess hours logged above OT threshold' },
  { id: 'missing_punch', label: 'Missing Punch Report', description: 'Open punches missing check-out or flagged missed_punch' },
  { id: 'leave_vs_attendance', label: 'Leave vs Attendance Report', description: 'Leave applications cross-checked against attendance markers' },
  { id: 'department_attendance', label: 'Department Attendance Report', description: 'Department-level attendance rate, late & working hours' },
  { id: 'employee_attendance', label: 'Employee Attendance Report', description: 'Individual employee lifetime log & compliance breakdown' },
  { id: 'field_duty', label: 'Field Duty Report', description: 'Field duty punches, WFH & substation deployments' },
  { id: 'staff_movement', label: 'Staff Movement Report', description: 'Official movement passes, durations & overdue returns' },
];

const STATUS_META_MAP: Record<string, { label: string; textCls: string }> = {
  present: {
    label: 'Present',
    textCls: 'text-emerald-700 dark:text-emerald-400',
  },
  absent: {
    label: 'Absent',
    textCls: 'text-rose-700 dark:text-rose-400',
  },
  late: {
    label: 'Late',
    textCls: 'text-amber-700 dark:text-amber-400',
  },
  half_day: {
    label: 'Half Day',
    textCls: 'text-purple-700 dark:text-purple-400',
  },
  leave: {
    label: 'On Leave',
    textCls: 'text-orange-700 dark:text-orange-400',
  },
  pending_leave: {
    label: 'Pending Leave',
    textCls: 'text-yellow-700 dark:text-yellow-400',
  },
  holiday: {
    label: 'Holiday',
    textCls: 'text-sky-700 dark:text-sky-400',
  },
  weekly_off: {
    label: 'Weekly Off',
    textCls: 'text-slate-600 dark:text-slate-400',
  },
  work_from_home: {
    label: 'WFH',
    textCls: 'text-indigo-700 dark:text-indigo-400',
  },
  field_duty: {
    label: 'Field Duty',
    textCls: 'text-cyan-700 dark:text-cyan-400',
  },
  missed_punch: {
    label: 'Missed Punch',
    textCls: 'text-red-700 dark:text-red-400',
  },
  official_movement: {
    label: 'Official Movement',
    textCls: 'text-blue-700 dark:text-blue-400',
  },
};

function getPrimaryPunchMethod(rec: AttendanceRecord): AttendancePunchMethodLabel {
  if (rec.checkInMethod) return rec.checkInMethod;
  if (rec.method === 'face' || rec.method === 'selfie') return 'Face Verification';
  if (rec.method === 'override' || rec.isOverridden || rec.regularizationStatus === 'approved') {
    return 'Admin Correction';
  }
  return 'Manual Punch';
}

function formatAttendanceMethod(rec: AttendanceRecord): string {
  const inMethod = getPrimaryPunchMethod(rec);
  if (rec.checkOutMethod && rec.checkOutMethod !== inMethod) {
    return `${inMethod} / ${rec.checkOutMethod}`;
  }
  return inMethod;
}

function scopedEmpAttendanceForReport(attendance: AttendanceRecord[], empFilter: string) {
  return empFilter === 'all' ? attendance : attendance.filter((a) => a.employeeId === empFilter);
}

export const AttendanceModule: React.FC = () => {
  const {
    attendance,
    employees,
    shifts,
    shiftAssignments,
    holidays,
    leaveRequests,
    staffMovements,
    attendanceCorrections,
    timeAttendanceAudits,
    activeBranch,
    performAttendanceAction,
    submitAttendanceCorrection,
    approveAttendanceCorrection,
    rejectAttendanceCorrection,
    adminOverrideAttendance,
    showToast,
    setActiveModule,
  } = useHRMS();

  const {
    can,
    scopedEmployees,
    scopedBranches,
    currentEmployee,
    isEmployeeInScope,
    effectiveRole,
    dataScope,
  } = useRbac();

  const canViewAttendance = can('attendance', 'view');
  const canCreatePunch = can('attendance', 'create');
  const isHRAdmin = can('attendance', 'edit') || can('attendance', 'manage');
  const canApprove = can('attendance', 'approve');
  const canReject = can('attendance', 'reject');
  const canExportAttendance = can('attendance', 'export');

  const accessibleEmployees = useMemo(
    () => (scopedEmployees.length > 0 ? scopedEmployees : currentEmployee ? [currentEmployee] : employees),
    [scopedEmployees, currentEmployee, employees]
  );

  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  const [subTab, setSubTab] = useState<SubTab>('today');

  // Check-In / Check-Out Panel state
  const [punchEmpId, setPunchEmpId] = useState(
    currentEmployee?.id || accessibleEmployees[0]?.id || ''
  );
  const [punchDate, setPunchDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [punchTime, setPunchTime] = useState(() => new Date().toTimeString().split(' ')[0]);
  const [workMode, setWorkMode] = useState<'present' | 'work_from_home' | 'field_duty'>('present');
  const [punchError, setPunchError] = useState<string | null>(null);
  const [overrideConfirmState, setOverrideConfirmState] = useState<{
    warning: string;
    reason: string;
  } | null>(null);

  // Face Verification Modal state
  const [faceModalState, setFaceModalState] = useState<{
    open: boolean;
    intent: FaceModalIntent;
  }>({ open: false, intent: 'check_in' });

  // Simple Attendance Table Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterBranch, setFilterBranch] = useState<string>(activeBranch || 'all');
  const [filterDate, setFilterDate] = useState('');
  const [filterMethod, setFilterMethod] = useState<'all' | AttendancePunchMethodLabel>('all');
  const [filterStatus, setFilterStatus] = useState('all');

  // Monthly Sheet Controls
  const [sheetMonth, setSheetMonth] = useState('2026-03');
  const [sheetDept, setSheetDept] = useState('all');
  const [sheetBranch, setSheetBranch] = useState<string>(activeBranch || 'all');
  const [sheetEmpId, setSheetEmpId] = useState('all');
  const [sheetStatusFilter, setSheetStatusFilter] = useState('all');

  useEffect(() => {
    setFilterBranch(activeBranch || 'all');
    setSheetBranch(activeBranch || 'all');
  }, [activeBranch]);

  // Correction Modal State
  const [isCorrectionModalOpen, setIsCorrectionModalOpen] = useState(false);
  const [corrEmpId, setCorrEmpId] = useState(
    currentEmployee?.id || accessibleEmployees[0]?.id || ''
  );
  const [corrDate, setCorrDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [corrType, setCorrType] = useState<AttendanceCorrectionRequest['correctionType']>('Missing Check-Out');
  const [corrInTime, setCorrInTime] = useState('09:15:00');
  const [corrOutTime, setCorrOutTime] = useState('18:30:00');
  const [corrReason, setCorrReason] = useState('');
  const [corrAttachment, setCorrAttachment] = useState('');
  const [corrRemarksMap, setCorrRemarksMap] = useState<Record<string, string>>({});

  // Timeline Drawer & Admin Override Modal
  const [timelineRecord, setTimelineRecord] = useState<AttendanceRecord | null>(null);
  const [overrideModalRecord, setOverrideModalRecord] = useState<{
    employeeId: string;
    employeeName: string;
    date: string;
    punchIn: string;
    punchOut: string;
    status: AttendanceRecord['status'];
    reason: string;
  } | null>(null);

  // Reports Tab State
  const [selectedReport, setSelectedReport] = useState<ReportKind>('daily_attendance');
  const [reportEmployeeFilter, setReportEmployeeFilter] = useState('all');

  // Audit Filters
  const [auditSearch, setAuditSearch] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('all');

  const departments = useMemo(
    () => Array.from(new Set(accessibleEmployees.map((e) => e.department))),
    [accessibleEmployees]
  );

  const branchEmployees = useMemo(() => {
    if (filterBranch === 'all') return accessibleEmployees;
    return accessibleEmployees.filter((e) => (e.branchId || e.branch) === filterBranch);
  }, [accessibleEmployees, filterBranch]);

  const punchEmp =
    accessibleEmployees.find((e) => e.id === punchEmpId) ||
    currentEmployee ||
    accessibleEmployees[0];
  const punchEmpShift = punchEmp
    ? getApplicableShift(punchEmp.id, punchDate, employees, shifts, shiftAssignments)
    : shifts[0];
  const punchEmpTodayRec = attendance.find(
    (a) => a.employeeId === (punchEmp?.id || punchEmpId) && a.date === punchDate
  );
  const hasOpenBreak = Boolean(
    punchEmpTodayRec?.breakSessions?.some((b) => b.start && !b.end) ||
      (punchEmpTodayRec?.breakStart && !punchEmpTodayRec?.breakEnd)
  );

  const registeredFaceTemplate = useMemo(
    () => resolveEmployeeFaceTemplate(punchEmp),
    [punchEmp]
  );

  // Today's Attendance Summary (Present, Absent, Late)
  const todaySummary = useMemo(() => {
    const activeIds = new Set(branchEmployees.map((e) => e.id));
    const dayRecords = attendance.filter((a) => a.date === todayStr && activeIds.has(a.employeeId));

    const presentCount = dayRecords.filter((r) =>
      ['present', 'late', 'work_from_home', 'field_duty', 'official_movement'].includes(r.status)
    ).length;
    const lateCount = dayRecords.filter((r) => r.status === 'late' || (r.lateMinutes || 0) > 0).length;
    const onLeaveCount =
      dayRecords.filter((r) => r.status === 'leave').length ||
      leaveRequests.filter(
        (l) => l.status === 'approved' && l.fromDate <= todayStr && l.toDate >= todayStr && activeIds.has(l.employeeId)
      ).length;
    const absentCount = Math.max(0, branchEmployees.length - presentCount - onLeaveCount);

    return {
      presentCount,
      absentCount,
      lateCount,
    };
  }, [attendance, branchEmployees, leaveRequests, todayStr]);

  // Execute Physical / Manual punch
  const handleQuickPunch = (
    action: 'check_in' | 'break_start' | 'break_end' | 'check_out',
    authorizedOverride = false,
    overrideReason = ''
  ) => {
    if (!punchEmp) return;
    setPunchError(null);
    const liveTime = punchTime || new Date().toTimeString().split(' ')[0];
    const res = performAttendanceAction(punchEmp.id, action, {
      date: punchDate,
      time: liveTime,
      method: 'manual',
      location:
        workMode === 'work_from_home'
          ? 'Remote WFH Workspace'
          : workMode === 'field_duty'
          ? 'Field Substation Duty'
          : `${punchEmp.branchName} Desk`,
      workMode,
      authorizedOverride,
      overrideReason,
    });

    if (!res.success) {
      if (res.requiresOverride) {
        setOverrideConfirmState({
          warning: res.warning || res.error || 'Employee is on Approved Leave.',
          reason: 'Urgent project deployment authorized by Manager',
        });
      } else {
        setPunchError(res.error || 'Punch failed validation.');
      }
    } else {
      setOverrideConfirmState(null);
      setPunchTime(new Date().toTimeString().split(' ')[0]);
    }
  };

  // Execute Face Verification Punch
  const handleFaceVerified = (payload: {
    intent: 'check_in' | 'check_out';
    snapshotUrl: string;
    matchScore: number;
    punchDate: string;
    punchTime: string;
  }) => {
    if (!punchEmp) {
      return { success: false, error: 'Please select an employee first.' };
    }
    setPunchError(null);
    const targetDate = punchDate || payload.punchDate;
    const res = performAttendanceAction(punchEmp.id, payload.intent, {
      date: targetDate,
      time: payload.punchTime,
      method: 'face',
      selfieUrl: payload.snapshotUrl,
      biometricScore: payload.matchScore,
      location:
        workMode === 'work_from_home'
          ? 'Remote WFH Workspace'
          : workMode === 'field_duty'
          ? 'Field Substation Duty'
          : `${punchEmp.branchName} Face Terminal`,
      workMode,
    });

    if (!res.success) {
      return {
        success: false,
        error: res.warning || res.error || 'Unable to record attendance.',
      };
    }

    setPunchTime(new Date().toTimeString().split(' ')[0]);
    return {
      success: true,
      punchTime: payload.intent === 'check_out' ? res.record?.punchOut : res.record?.punchIn,
    };
  };

  // Filtered Daily Attendance Table (newest date first)
  const filteredAttendance = useMemo(() => {
    return attendance
      .filter((att) => {
        if (!isEmployeeInScope(att.employeeId, att.employeeName)) return false;
        const emp = employees.find((e) => e.id === att.employeeId);
        const recBranch = att.branchId || emp?.branchId || emp?.branch;
        if (filterBranch !== 'all' && recBranch !== filterBranch) return false;
        if (filterDate && att.date !== filterDate) return false;
        if (filterStatus !== 'all' && att.status !== filterStatus) return false;

        if (filterMethod !== 'all') {
          const inMethod = getPrimaryPunchMethod(att);
          const outMethod = att.checkOutMethod;
          if (inMethod !== filterMethod && outMethod !== filterMethod) return false;
        }

        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const hit =
            att.employeeName.toLowerCase().includes(q) ||
            (emp?.employeeCode.toLowerCase().includes(q) ?? false) ||
            att.date.includes(q) ||
            formatAttendanceMethod(att).toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [attendance, employees, filterBranch, filterDate, filterStatus, filterMethod, searchQuery, isEmployeeInScope]);

  // Monthly Attendance Sheet Computation
  const monthlySheetRows = useMemo(() => {
    const [yrStr, moStr] = sheetMonth.split('-');
    const yr = Number(yrStr) || 2026;
    const mo = Number(moStr) || 3;
    const daysInMonth = new Date(yr, mo, 0).getDate();

    return accessibleEmployees
      .filter((emp) => {
        if (sheetDept !== 'all' && emp.department !== sheetDept) return false;
        if (sheetBranch !== 'all' && (emp.branchId || emp.branch) !== sheetBranch) return false;
        if (sheetEmpId !== 'all' && emp.id !== sheetEmpId) return false;
        return true;
      })
      .map((emp) => {
        const shift = getApplicableShift(emp.id, `${sheetMonth}-15`, employees, shifts, shiftAssignments);
        const empMonthRecs = attendance.filter((a) => a.employeeId === emp.id && a.date.startsWith(sheetMonth));

        let present = 0;
        let absent = 0;
        let leave = 0;
        let late = 0;
        let halfDay = 0;
        let wfh = 0;
        let fieldDuty = 0;
        let weeklyOff = 0;
        let holidayCount = 0;
        let overtimeHours = 0;
        let workingHours = 0;

        for (let d = 1; d <= daysInMonth; d++) {
          const dateStr = `${sheetMonth}-${String(d).padStart(2, '0')}`;
          const rec = empMonthRecs.find((r) => r.date === dateStr);
          const hol = getHolidayForDate(dateStr, emp, holidays);
          const off = isWeeklyOffDate(dateStr, shift);

          if (rec) {
            workingHours += rec.effectiveHours || rec.workingHours || 0;
            overtimeHours += rec.overtimeHours || 0;
            if (rec.status === 'present' || rec.status === 'official_movement') present += 1;
            else if (rec.status === 'late') {
              present += 1;
              late += 1;
            } else if (rec.status === 'half_day') halfDay += 1;
            else if (rec.status === 'leave') leave += 1;
            else if (rec.status === 'work_from_home') wfh += 1;
            else if (rec.status === 'field_duty') fieldDuty += 1;
            else if (rec.status === 'holiday') holidayCount += 1;
            else if (rec.status === 'weekly_off') weeklyOff += 1;
            else if (rec.status === 'absent') absent += 1;
          } else if (hol) {
            holidayCount += 1;
          } else if (off) {
            weeklyOff += 1;
          }
        }

        return {
          emp,
          present,
          absent,
          leave,
          late,
          halfDay,
          wfh,
          fieldDuty,
          weeklyOff,
          holidays: holidayCount,
          overtimeHours: Number(overtimeHours.toFixed(1)),
          workingHours: Number(workingHours.toFixed(1)),
        };
      })
      .filter((row) => {
        if (sheetStatusFilter === 'has_late') return row.late > 0;
        if (sheetStatusFilter === 'has_ot') return row.overtimeHours > 0;
        if (sheetStatusFilter === 'has_leave') return row.leave > 0;
        return true;
      });
  }, [
    accessibleEmployees,
    attendance,
    holidays,
    shifts,
    shiftAssignments,
    sheetMonth,
    sheetDept,
    sheetBranch,
    sheetEmpId,
    sheetStatusFilter,
    activeBranch,
  ]);

  // CSV / Excel Download Helper
  const downloadCSV = (filename: string, headers: string[], rows: (string | number)[][]) => {
    const escape = (val: string | number) => {
      const str = String(val ?? '');
      return str.includes(',') || str.includes('"') || str.includes('\n') ? `"${str.replace(/"/g, '""')}"` : str;
    };
    const content = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('success', `Exported ${filename} (${rows.length} rows).`, 'Excel / CSV Downloaded');
  };

  // Report Dataset Builder (11 Reports)
  const reportTable = useMemo(() => {
    const scopedAllAttendance = attendance.filter((a) => isEmployeeInScope(a.employeeId, a.employeeName));
    const scopedEmpAttendance = scopedEmpAttendanceForReport(scopedAllAttendance, reportEmployeeFilter);

    const deptMetrics = departments.map((dept) => {
      const deptEmpIds = new Set(accessibleEmployees.filter((e) => e.department === dept).map((e) => e.id));
      const deptRecs = scopedAllAttendance.filter((a) => deptEmpIds.has(a.employeeId));
      const worked = deptRecs.filter((a) =>
        ['present', 'late', 'work_from_home', 'field_duty', 'official_movement'].includes(a.status)
      ).length;
      const lateCount = deptRecs.filter((a) => a.status === 'late' || (a.lateMinutes || 0) > 0).length;
      const otHrs = Number(deptRecs.reduce((s, r) => s + (r.overtimeHours || 0), 0).toFixed(1));
      const totalEligible = Math.max(1, deptRecs.length);
      return {
        dept,
        rate: Math.min(100, Math.round((worked / totalEligible) * 100)),
        lateCount,
        otHrs,
      };
    });

    switch (selectedReport) {
      case 'daily_attendance':
      case 'employee_attendance':
        return {
          headers: ['Date', 'Employee', 'Shift', 'First In', 'Last Out', 'Method', 'Effective Hrs', 'Status'],
          rows: scopedEmpAttendance.map((r) => [
            r.date,
            r.employeeName,
            r.shiftName || 'General Shift',
            r.punchIn || '--:--',
            r.punchOut || '--:--',
            formatAttendanceMethod(r),
            r.effectiveHours ?? r.workingHours,
            r.status,
          ]),
        };
      case 'monthly_attendance':
        return {
          headers: ['Employee', 'Code', 'Department', 'Present', 'Absent', 'Leave', 'Late', 'Half Day', 'WFH', 'Field', 'Weekly Off', 'Holidays', 'OT (h)', 'Working Hrs'],
          rows: monthlySheetRows.map((m) => [
            m.emp.fullName,
            m.emp.employeeCode,
            m.emp.department,
            m.present,
            m.absent,
            m.leave,
            m.late,
            m.halfDay,
            m.wfh,
            m.fieldDuty,
            m.weeklyOff,
            m.holidays,
            m.overtimeHours,
            m.workingHours,
          ]),
        };
      case 'late_coming':
        return {
          headers: ['Date', 'Employee', 'Shift', 'Punch In', 'Late Minutes', 'Method', 'Location'],
          rows: scopedEmpAttendance
            .filter((r) => r.status === 'late' || (r.lateMinutes || 0) > 0)
            .map((r) => [
              r.date,
              r.employeeName,
              r.shiftName || 'General Shift',
              r.punchIn || '--',
              r.lateMinutes || 15,
              formatAttendanceMethod(r),
              r.location || '',
            ]),
        };
      case 'early_leaving':
        return {
          headers: ['Date', 'Employee', 'Shift', 'Punch Out', 'Early Exit (mins)', 'Working Hours', 'Status'],
          rows: scopedEmpAttendance
            .filter((r) => (r.earlyExitMinutes || 0) > 0 || r.status === 'half_day')
            .map((r) => [r.date, r.employeeName, r.shiftName || 'General Shift', r.punchOut || '--', r.earlyExitMinutes || 120, r.workingHours, r.status]),
        };
      case 'overtime':
        return {
          headers: ['Date', 'Employee', 'Shift', 'Punch In', 'Punch Out', 'Effective Hrs', 'Overtime Hrs'],
          rows: scopedEmpAttendance
            .filter((r) => (r.overtimeHours || 0) > 0 || r.workingHours > 8.5)
            .map((r) => [
              r.date,
              r.employeeName,
              r.shiftName || 'General Shift',
              r.punchIn || '--',
              r.punchOut || '--',
              r.effectiveHours ?? r.workingHours,
              r.overtimeHours || Number(Math.max(0, r.workingHours - 8).toFixed(2)),
            ]),
        };
      case 'missing_punch':
        return {
          headers: ['Date', 'Employee', 'Punch In', 'Punch Out', 'Status', 'Correction State'],
          rows: scopedEmpAttendance
            .filter((r) => r.status === 'missed_punch' || (Boolean(r.punchIn) && !r.punchOut))
            .map((r) => [
              r.date,
              r.employeeName,
              r.punchIn || '--:--',
              r.punchOut || 'MISSING',
              r.status,
              r.regularizationStatus || 'none',
            ]),
        };
      case 'leave_vs_attendance':
        return {
          headers: ['Leave ID', 'Employee', 'Type', 'Window', 'Working Days', 'Approval Status', 'Synced Attendance Days'],
          rows: leaveRequests
            .filter((l) => isEmployeeInScope(l.employeeId, l.employeeName))
            .map((l) => [
              l.id,
              l.employeeName,
              l.leaveType,
              `${l.fromDate} → ${l.toDate}`,
              l.days,
              l.status.toUpperCase(),
              attendance.filter((a) => a.linkedLeaveId === l.id).length,
            ]),
        };
      case 'department_attendance':
        return {
          headers: ['Department', 'Headcount', 'Attendance Rate (%)', 'Late Incidents', 'Overtime Hours'],
          rows: deptMetrics.map((d) => [
            d.dept,
            accessibleEmployees.filter((e) => e.department === d.dept).length,
            `${d.rate}%`,
            d.lateCount,
            d.otHrs,
          ]),
        };
      case 'field_duty':
        return {
          headers: ['Date', 'Employee', 'Mode', 'Punch In', 'Punch Out', 'Hours', 'Location'],
          rows: scopedEmpAttendance
            .filter((r) => r.status === 'field_duty' || r.status === 'work_from_home' || r.method === 'geo')
            .map((r) => [r.date, r.employeeName, r.status, r.punchIn || '--', r.punchOut || '--', r.workingHours, r.location || '']),
        };
      case 'staff_movement':
        return {
          headers: ['Pass No', 'Employee', 'Type', 'Destination', 'Out → Expected', 'Actual Return', 'Duration (m)', 'Overdue (m)', 'Status'],
          rows: staffMovements
            .filter((m) => isEmployeeInScope(m.employeeId, m.employeeName))
            .map((m) => [
              m.passNumber,
              m.employeeName,
              m.movementType,
              m.destination,
              `${m.departureTime} → ${m.expectedReturnTime}`,
              m.actualReturnTime || '--',
              m.movementDurationMinutes ?? '--',
              m.overdueMinutes ?? 0,
              m.status,
            ]),
        };
    }
  }, [selectedReport, attendance, reportEmployeeFilter, monthlySheetRows, leaveRequests, departments, accessibleEmployees, staffMovements, isEmployeeInScope]);

  const handleCorrectionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const emp = accessibleEmployees.find((x) => x.id === corrEmpId) || punchEmp;
    if (!emp || !corrReason.trim()) return;
    submitAttendanceCorrection({
      employeeId: emp.id,
      employeeName: emp.fullName,
      employeeCode: emp.employeeCode,
      department: emp.department,
      date: corrDate,
      correctionType: corrType,
      requestedInTime: corrInTime,
      requestedOutTime: corrOutTime,
      reason: corrReason,
      attachmentName: corrAttachment || undefined,
      requestedBy: emp.fullName,
    });
    setCorrReason('');
    setCorrAttachment('');
    setIsCorrectionModalOpen(false);
  };

  const scopedCorrections = useMemo(
    () => attendanceCorrections.filter((c) => isEmployeeInScope(c.employeeId, c.employeeName)),
    [attendanceCorrections, isEmployeeInScope]
  );

  const filteredAudits = useMemo(() => {
    return timeAttendanceAudits.filter((aud) => {
      if (aud.employeeId && !isEmployeeInScope(aud.employeeId, aud.employeeName)) return false;
      if (auditActionFilter !== 'all' && aud.action !== auditActionFilter) return false;
      if (auditSearch.trim()) {
        const q = auditSearch.toLowerCase();
        return (
          aud.employeeName.toLowerCase().includes(q) ||
          aud.user.toLowerCase().includes(q) ||
          aud.action.toLowerCase().includes(q) ||
          aud.reason.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [timeAttendanceAudits, auditSearch, auditActionFilter, isEmployeeInScope]);

  const pendingCorrectionsCount = scopedCorrections.filter((c) => c.status === 'Pending').length;

  if (!canViewAttendance) {
    return (
      <AccessDeniedView
        attemptedPath="/attendance"
        userRoleLabel={effectiveRole}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Compact Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <Clock className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            Attendance &amp; Punches
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
            {todayStr} · Daily attendance &amp; check-in / check-out
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canCreatePunch && (
            <button
              type="button"
              onClick={() => setIsCorrectionModalOpen(true)}
              className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              Request Correction
            </button>
          )}
        </div>
      </div>

      {/* Sub-Tabs Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-slate-200 dark:border-slate-800 text-xs">
        {[
          { id: 'today', label: 'Today & Punch', icon: ListChecks },
          { id: 'monthly', label: 'Monthly Sheet', icon: Calendar },
          {
            id: 'corrections',
            label: pendingCorrectionsCount > 0 ? `Corrections (${pendingCorrectionsCount})` : 'Corrections',
            icon: Edit3,
          },
          { id: 'reports', label: 'Reports', icon: FileSpreadsheet },
          ...(dataScope !== 'self' || isHRAdmin ? [{ id: 'audit', label: 'Audit Trail', icon: History }] : []),
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id as SubTab)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-blue-600 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: TODAY'S ATTENDANCE, CHECK-IN/OUT & TABLE */}
      {subTab === 'today' && (
        <div className="space-y-5">
          {/* Today's Attendance Summary (3 simple cards) */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Today&apos;s Attendance
            </div>
            <div className="grid grid-cols-3 gap-3 max-w-2xl">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Present</span>
                <span className="text-xl font-semibold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                  {todaySummary.presentCount}
                </span>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Absent</span>
                <span className="text-xl font-semibold font-mono tabular-nums text-rose-600 dark:text-rose-400">
                  {todaySummary.absentCount}
                </span>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">Late</span>
                <span className="text-xl font-semibold font-mono tabular-nums text-amber-600 dark:text-amber-400">
                  {todaySummary.lateCount}
                </span>
              </div>
            </div>
          </div>

          {/* Check-In / Check-Out Area */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {punchEmp ? punchEmp.fullName : 'Select Employee'}
                </span>
                <span className="text-slate-400">·</span>
                <span className="text-slate-500 dark:text-slate-400">
                  {punchEmpShift.name} ({formatTimeDisplay12h(punchEmpShift.startTime)} – {formatTimeDisplay12h(punchEmpShift.endTime)})
                </span>
                <span className="text-slate-400">·</span>
                {registeredFaceTemplate ? (
                  <span className="text-emerald-600 dark:text-emerald-400 font-medium inline-flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5" />
                    Face Registered ✓
                  </span>
                ) : (
                  <span className="text-amber-600 dark:text-amber-400 font-medium">
                    Face Not Registered (Register in Employee Directory)
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2 text-xs">
                {!punchEmpTodayRec?.punchIn ? (
                  <span className="text-slate-500 dark:text-slate-400 font-medium">
                    Not Checked In
                  </span>
                ) : punchEmpTodayRec.punchOut ? (
                  <span className="font-medium text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                    Checked Out ({punchEmpTodayRec.punchIn} → {punchEmpTodayRec.punchOut})
                  </span>
                ) : hasOpenBreak ? (
                  <span className="font-medium text-amber-600 dark:text-amber-400 font-mono tabular-nums">
                    On Break since {punchEmpTodayRec.breakStart}
                  </span>
                ) : (
                  <span className="font-medium text-blue-600 dark:text-blue-400 font-mono tabular-nums">
                    Checked In at {punchEmpTodayRec.punchIn}
                  </span>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Employee
                </label>
                <select
                  value={punchEmp?.id || punchEmpId}
                  disabled={faceModalState.open || accessibleEmployees.length <= 1}
                  onChange={(e) => {
                    setPunchEmpId(e.target.value);
                    setPunchError(null);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium disabled:opacity-60"
                >
                  {accessibleEmployees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName} ({e.employeeCode})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  value={punchDate}
                  onChange={(e) => {
                    setPunchDate(e.target.value);
                    setPunchError(null);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Punch Time
                </label>
                <input
                  type="text"
                  value={punchTime}
                  onChange={(e) => setPunchTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono tabular-nums"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Duty Mode
                </label>
                <select
                  value={workMode}
                  onChange={(e) => setWorkMode(e.target.value as 'present' | 'work_from_home' | 'field_duty')}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
                >
                  <option value="present">Office / Regular Shift</option>
                  <option value="work_from_home">Work From Home (WFH)</option>
                  <option value="field_duty">Field Duty / Substation</option>
                </select>
              </div>
            </div>

            {punchError && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{punchError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setPunchError(null)}
                  className="text-rose-500 hover:text-rose-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* Today's Punch Controls */}
            {canCreatePunch && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
                    Today&apos;s Punch:
                  </span>

                  {!punchEmpTodayRec?.punchIn ? (
                    <>
                      <button
                        type="button"
                        disabled={!punchEmp}
                        onClick={() => setFaceModalState({ open: true, intent: 'check_in' })}
                        className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold text-xs transition-colors whitespace-nowrap shrink-0"
                      >
                        <Camera className="w-4 h-4" />
                        Face Check-In
                      </button>
                      <button
                        type="button"
                        disabled={!punchEmp}
                        onClick={() => handleQuickPunch('check_in')}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold text-xs transition-colors whitespace-nowrap shrink-0"
                      >
                        <LogIn className="w-4 h-4" />
                        Manual Check-In
                      </button>
                    </>
                  ) : !punchEmpTodayRec.punchOut ? (
                    <>
                      <button
                        type="button"
                        disabled={!punchEmp}
                        onClick={() => setFaceModalState({ open: true, intent: 'check_out' })}
                        className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold text-xs transition-colors whitespace-nowrap shrink-0"
                      >
                        <Camera className="w-4 h-4" />
                        Face Check-Out
                      </button>
                      <button
                        type="button"
                        disabled={!punchEmp}
                        onClick={() => handleQuickPunch('check_out')}
                        className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-50 text-white font-semibold text-xs transition-colors whitespace-nowrap shrink-0"
                      >
                        <LogOut className="w-4 h-4" />
                        Manual Check-Out
                      </button>
                      {hasOpenBreak ? (
                        <button
                          type="button"
                          onClick={() => handleQuickPunch('break_end')}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-medium text-xs hover:bg-blue-100 whitespace-nowrap shrink-0"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          End Break
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleQuickPunch('break_start')}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-medium text-xs hover:bg-amber-100 whitespace-nowrap shrink-0"
                        >
                          <Coffee className="w-3.5 h-3.5" />
                          Start Break
                        </button>
                      )}
                    </>
                  ) : (
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 font-mono tabular-nums">
                        Day Completed · In {punchEmpTodayRec.punchIn} · Out {punchEmpTodayRec.punchOut}
                      </span>
                      <button
                        type="button"
                        onClick={() => setTimelineRecord(punchEmpTodayRec)}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Timeline
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Simple Filters & Employee Attendance Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative min-w-52 flex-1 max-w-xs">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search employee or code..."
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <select
                  value={filterBranch}
                  onChange={(e) => setFilterBranch(e.target.value)}
                  aria-label="Filter by branch"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {scopedBranches.length > 1 && <option value="all">All Branches</option>}
                  {scopedBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>

                <input
                  type="date"
                  value={filterDate}
                  onChange={(e) => setFilterDate(e.target.value)}
                  aria-label="Filter by date"
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono tabular-nums"
                />

                <button
                  type="button"
                  onClick={() => setFilterDate((prev) => (prev === todayStr ? '' : todayStr))}
                  className={`px-2.5 py-1.5 rounded-lg border font-medium whitespace-nowrap shrink-0 transition-colors ${
                    filterDate === todayStr
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                  }`}
                >
                  Today
                </button>

                <select
                  value={filterMethod}
                  onChange={(e) =>
                    setFilterMethod(e.target.value as 'all' | AttendancePunchMethodLabel)
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="all">All Methods</option>
                  <option value="Face Verification">Face Verification</option>
                  <option value="Manual Punch">Manual Punch</option>
                  <option value="Admin Correction">Admin Correction</option>
                </select>

                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="all">All Statuses</option>
                  {Object.entries(STATUS_META_MAP).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>

              {(searchQuery || filterBranch !== 'all' || filterDate || filterMethod !== 'all' || filterStatus !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setFilterBranch('all');
                    setFilterDate('');
                    setFilterMethod('all');
                    setFilterStatus('all');
                  }}
                  className="text-blue-600 dark:text-blue-400 font-medium hover:underline whitespace-nowrap shrink-0"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                    <th className="py-2.5 px-4 font-semibold">Employee</th>
                    <th className="py-2.5 px-4 font-semibold">Date</th>
                    <th className="py-2.5 px-4 font-semibold">Check-In</th>
                    <th className="py-2.5 px-4 font-semibold">Check-Out</th>
                    <th className="py-2.5 px-4 font-semibold">Method</th>
                    <th className="py-2.5 px-4 font-semibold">Status</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredAttendance.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-slate-500 dark:text-slate-400">
                        No attendance records match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    filteredAttendance.map((rec) => {
                      const emp = employees.find((e) => e.id === rec.employeeId);
                      const statusMeta = STATUS_META_MAP[rec.status] || STATUS_META_MAP.present;
                      const methodDisplay = formatAttendanceMethod(rec);
                      const branchDisplay = getBranchNameById(
                        rec.branchId || emp?.branchId || emp?.branch,
                        rec.branchName || emp?.branchName
                      );
                      return (
                        <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-2.5 px-4">
                            <div className="font-medium text-slate-900 dark:text-white">{rec.employeeName}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                              {emp?.employeeCode || rec.employeeId} · {branchDisplay}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {rec.date}
                          </td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {rec.punchIn || '--:--'}
                          </td>
                          <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {rec.punchOut || '--:--'}
                          </td>
                          <td className="py-2.5 px-4 font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {methodDisplay}
                          </td>
                          <td className="py-2.5 px-4 whitespace-nowrap">
                            <span className={`font-medium ${statusMeta.textCls}`}>
                              {statusMeta.label}
                            </span>
                            {rec.isOverridden && (
                              <span className="ml-1.5 text-[10px] text-amber-600 dark:text-amber-400">
                                (Override)
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setTimelineRecord(rec)}
                                className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium"
                              >
                                Timeline
                              </button>
                              {isHRAdmin && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOverrideModalRecord({
                                      employeeId: rec.employeeId,
                                      employeeName: rec.employeeName,
                                      date: rec.date,
                                      punchIn: rec.punchIn || '09:30:00',
                                      punchOut: rec.punchOut || '18:30:00',
                                      status: rec.status,
                                      reason: '',
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-md border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-[11px] font-medium hover:bg-amber-100"
                                >
                                  Override
                                </button>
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
        </div>
      )}

      {/* TAB 2: MONTHLY ATTENDANCE SHEET */}
      {subTab === 'monthly' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="month"
                value={sheetMonth}
                onChange={(e) => setSheetMonth(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono tabular-nums"
              />
              <select
                value={sheetDept}
                onChange={(e) => setSheetDept(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="all">All Departments</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <select
                value={sheetBranch}
                onChange={(e) => setSheetBranch(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                {scopedBranches.length > 1 && <option value="all">All Branches</option>}
                {scopedBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
              <select
                value={sheetEmpId}
                onChange={(e) => setSheetEmpId(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="all">All Employees</option>
                {accessibleEmployees.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.fullName}
                  </option>
                ))}
              </select>
              <select
                value={sheetStatusFilter}
                onChange={(e) => setSheetStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              >
                <option value="all">All Metrics</option>
                <option value="has_late">With Late Marks</option>
                <option value="has_ot">With Overtime</option>
                <option value="has_leave">With Leave Days</option>
              </select>
            </div>

            {canExportAttendance && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadCSV(
                      `ZKC_Monthly_Attendance_${sheetMonth}.csv`,
                      ['Employee', 'Employee Code', 'Department', 'Present', 'Absent', 'Leave', 'Late', 'Half Day', 'WFH', 'Field Duty', 'Weekly Off', 'Holidays', 'Overtime (Hrs)', 'Working Hours'],
                      monthlySheetRows.map((m) => [
                        m.emp.fullName,
                        m.emp.employeeCode,
                        m.emp.department,
                        m.present,
                        m.absent,
                        m.leave,
                        m.late,
                        m.halfDay,
                        m.wfh,
                        m.fieldDuty,
                        m.weeklyOff,
                        m.holidays,
                        m.overtimeHours,
                        m.workingHours,
                      ])
                    )
                  }
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium whitespace-nowrap shrink-0"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Export Excel
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium whitespace-nowrap shrink-0"
                >
                  <Printer className="w-3.5 h-3.5" />
                  PDF / Print
                </button>
              </div>
            )}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                    <th className="p-3 font-semibold">Employee</th>
                    <th className="p-3 font-semibold">Employee Code</th>
                    <th className="p-3 font-semibold">Department</th>
                    <th className="p-3 font-semibold text-right">Present</th>
                    <th className="p-3 font-semibold text-right">Absent</th>
                    <th className="p-3 font-semibold text-right">Leave</th>
                    <th className="p-3 font-semibold text-right">Late</th>
                    <th className="p-3 font-semibold text-right">Half Day</th>
                    <th className="p-3 font-semibold text-right">WFH</th>
                    <th className="p-3 font-semibold text-right">Field Duty</th>
                    <th className="p-3 font-semibold text-right">Weekly Off</th>
                    <th className="p-3 font-semibold text-right">Holidays</th>
                    <th className="p-3 font-semibold text-right">Overtime</th>
                    <th className="p-3 font-semibold text-right">Working Hours</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {monthlySheetRows.map((row) => (
                    <tr key={row.emp.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="p-3 font-sans font-medium text-slate-900 dark:text-white whitespace-nowrap">
                        {row.emp.fullName}
                      </td>
                      <td className="p-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">{row.emp.employeeCode}</td>
                      <td className="p-3 font-sans text-slate-600 dark:text-slate-400 max-w-44 truncate">{row.emp.department}</td>
                      <td className="p-3 text-right font-semibold text-emerald-600 dark:text-emerald-400">{row.present}</td>
                      <td className="p-3 text-right text-rose-600 dark:text-rose-400">{row.absent}</td>
                      <td className="p-3 text-right text-orange-600 dark:text-orange-400">{row.leave}</td>
                      <td className="p-3 text-right text-amber-600 dark:text-amber-400">{row.late}</td>
                      <td className="p-3 text-right text-purple-600 dark:text-purple-400">{row.halfDay}</td>
                      <td className="p-3 text-right text-indigo-600 dark:text-indigo-400">{row.wfh}</td>
                      <td className="p-3 text-right text-cyan-600 dark:text-cyan-400">{row.fieldDuty}</td>
                      <td className="p-3 text-right text-slate-500">{row.weeklyOff}</td>
                      <td className="p-3 text-right text-sky-600 dark:text-sky-400">{row.holidays}</td>
                      <td className="p-3 text-right font-semibold text-blue-600 dark:text-blue-400">{row.overtimeHours}h</td>
                      <td className="p-3 text-right font-semibold text-slate-900 dark:text-white">{row.workingHours}h</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ATTENDANCE CORRECTIONS & APPROVALS */}
      {subTab === 'corrections' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Attendance Correction Requests</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Missing Check-In, Missing Check-Out, or Wrong Punch regularization
              </p>
            </div>
            {canCreatePunch && (
              <button
                type="button"
                onClick={() => setIsCorrectionModalOpen(true)}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium whitespace-nowrap shrink-0"
              >
                + Submit Correction
              </button>
            )}
          </div>

          <div className="space-y-3">
            {scopedCorrections.map((corr) => (
              <div
                key={corr.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 text-xs"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">{corr.id}</span>
                      <span className="font-semibold text-sm text-slate-900 dark:text-white">{corr.employeeName}</span>
                      <span className="text-slate-400">({corr.employeeCode})</span>
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                      {corr.department} · Date: <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-200">{corr.date}</strong> · {corr.correctionType}
                    </div>
                  </div>
                  <span
                    className={`font-semibold uppercase self-start ${
                      corr.status === 'Approved'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : corr.status === 'Rejected'
                        ? 'text-rose-700 dark:text-rose-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {corr.status}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-slate-50 dark:bg-slate-800/40 p-3 rounded-lg font-mono tabular-nums">
                  <div>
                    <span className="font-sans text-[11px] text-slate-400 block">Prior Snapshot</span>
                    <span className="text-slate-700 dark:text-slate-300">{corr.previousSnapshot || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="font-sans text-[11px] text-slate-400 block">Requested Punches</span>
                    <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                      {corr.requestedInTime} → {corr.requestedOutTime}
                    </span>
                  </div>
                  <div>
                    <span className="font-sans text-[11px] text-slate-400 block">Attachment / Requested</span>
                    <span className="font-sans text-slate-700 dark:text-slate-300">
                      {corr.attachmentName || 'No file'} · {corr.requestedDate}
                    </span>
                  </div>
                </div>

                <p className="text-slate-600 dark:text-slate-300">
                  <strong>Reason:</strong> {corr.reason}
                </p>

                {corr.status === 'Pending' && (canApprove || canReject) ? (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <input
                      type="text"
                      value={corrRemarksMap[corr.id] || ''}
                      onChange={(e) => setCorrRemarksMap((prev) => ({ ...prev, [corr.id]: e.target.value }))}
                      placeholder="Reviewer remarks (optional)..."
                      className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                    <div className="flex items-center gap-2">
                      {canApprove && (
                        <button
                          type="button"
                          onClick={() => approveAttendanceCorrection(corr.id, corrRemarksMap[corr.id])}
                          className="flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium whitespace-nowrap shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Approve
                        </button>
                      )}
                      {canReject && (
                        <button
                          type="button"
                          onClick={() => rejectAttendanceCorrection(corr.id, corrRemarksMap[corr.id])}
                          className="flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-medium whitespace-nowrap shrink-0"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      )}
                    </div>
                  </div>
                ) : corr.approverName ? (
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                    Reviewed by <strong>{corr.approverName}</strong> on {corr.approvedDate} — &ldquo;{corr.remarks}&rdquo;
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: ATTENDANCE REPORTS */}
      {subTab === 'reports' && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-1">
            <div className="px-2 py-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
              Select Report
            </div>
            {REPORT_OPTIONS.map((rep) => (
              <button
                key={rep.id}
                type="button"
                onClick={() => setSelectedReport(rep.id)}
                className={`w-full text-left px-3 py-2 rounded-lg text-xs transition-colors ${
                  selectedReport === rep.id
                    ? 'bg-blue-600 text-white font-medium'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {rep.label}
              </button>
            ))}
          </div>

          <div className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  {REPORT_OPTIONS.find((r) => r.id === selectedReport)?.label}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {REPORT_OPTIONS.find((r) => r.id === selectedReport)?.description}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={reportEmployeeFilter}
                  onChange={(e) => setReportEmployeeFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="all">All Employees</option>
                  {accessibleEmployees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName}
                    </option>
                  ))}
                </select>
                {canExportAttendance && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        downloadCSV(`ZKC_${selectedReport}_${todayStr}.csv`, reportTable.headers, reportTable.rows)
                      }
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium whitespace-nowrap shrink-0"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Export Excel
                    </button>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium whitespace-nowrap shrink-0"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Export PDF
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                    {reportTable.headers.map((h) => (
                      <th key={h} className="p-2.5 font-semibold whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {reportTable.rows.length === 0 ? (
                    <tr>
                      <td colSpan={reportTable.headers.length} className="p-8 text-center font-sans text-slate-400">
                        No records found for this report criteria.
                      </td>
                    </tr>
                  ) : (
                    reportTable.rows.map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="p-2.5 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: AUDIT TRAIL */}
      {subTab === 'audit' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3 text-xs">
            <div className="relative flex-1 min-w-60">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder="Search audit log by user, employee, action, or reason..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <select
              value={auditActionFilter}
              onChange={(e) => setAuditActionFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
            >
              <option value="all">All Action Types</option>
              {Array.from(new Set(timeAttendanceAudits.map((a) => a.action))).map((act) => (
                <option key={act} value={act}>
                  {act}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                    <th className="p-3 font-semibold">Date &amp; Time</th>
                    <th className="p-3 font-semibold">User</th>
                    <th className="p-3 font-semibold">Action</th>
                    <th className="p-3 font-semibold">Employee</th>
                    <th className="p-3 font-semibold">Previous Value</th>
                    <th className="p-3 font-semibold">New Value</th>
                    <th className="p-3 font-semibold">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredAudits.map((aud) => (
                    <tr key={aud.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="p-3 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {aud.date} · {aud.time}
                      </td>
                      <td className="p-3">
                        <div className="font-medium text-slate-900 dark:text-white">{aud.user}</div>
                        <div className="text-[11px] text-slate-400">{aud.role}</div>
                      </td>
                      <td className="p-3 font-medium text-blue-600 dark:text-blue-400 whitespace-nowrap">{aud.action}</td>
                      <td className="p-3 text-slate-800 dark:text-slate-200">{aud.employeeName || 'System-wide'}</td>
                      <td className="p-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">{aud.previousValue}</td>
                      <td className="p-3 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">{aud.newValue}</td>
                      <td className="p-3 text-slate-600 dark:text-slate-300 max-w-xs">{aud.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* FACE VERIFICATION MODAL */}
      {punchEmp && (
        <FaceVerificationModal
          isOpen={faceModalState.open}
          intent={faceModalState.intent}
          employeeId={punchEmp.id}
          employeeName={punchEmp.fullName}
          employeeCode={punchEmp.employeeCode}
          registeredTemplate={registeredFaceTemplate}
          onClose={() => setFaceModalState((prev) => ({ ...prev, open: false }))}
          onFaceVerified={handleFaceVerified}
        />
      )}

      {/* APPROVED LEAVE OVERRIDE CONFIRMATION MODAL */}
      {overrideConfirmState && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-5 shadow-xl space-y-4 text-xs">
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-semibold text-sm">
              <AlertTriangle className="w-5 h-5" />
              Approved Leave Conflict Detected
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{overrideConfirmState.warning}</p>
            <div>
              <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                Authorized Override Reason *
              </label>
              <input
                type="text"
                value={overrideConfirmState.reason}
                onChange={(e) =>
                  setOverrideConfirmState((prev) => (prev ? { ...prev, reason: e.target.value } : null))
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setOverrideConfirmState(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleQuickPunch('check_in', true, overrideConfirmState.reason)}
                className="px-3.5 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-medium"
              >
                Confirm Override
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ATTENDANCE TIMELINE MODAL */}
      {timelineRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                  Employee Day Timeline — {timelineRecord.employeeName}
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {timelineRecord.date} · {formatAttendanceMethod(timelineRecord)} · {timelineRecord.shiftName || 'General Shift'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTimelineRecord(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-4 gap-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 font-mono tabular-nums">
                <div>
                  <span className="font-sans text-[11px] text-slate-400 block">Check-In</span>
                  <strong className="text-emerald-600 dark:text-emerald-400">{timelineRecord.punchIn || '--:--'}</strong>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-400 block">Check-Out</span>
                  <strong className="text-slate-800 dark:text-slate-200">{timelineRecord.punchOut || '--:--'}</strong>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-400 block">Break</span>
                  <strong className="text-amber-600 dark:text-amber-400">{timelineRecord.breakMinutes || 0}m</strong>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-400 block">Effective</span>
                  <strong className="text-blue-600 dark:text-blue-400">{timelineRecord.effectiveHours ?? timelineRecord.workingHours}h</strong>
                </div>
              </div>

              <div className="space-y-2.5">
                <h5 className="font-semibold text-slate-700 dark:text-slate-200">Chronological Activity Stream</h5>
                {timelineRecord.timeline && timelineRecord.timeline.length > 0 ? (
                  timelineRecord.timeline.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-start justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30"
                    >
                      <div>
                        <div className="font-medium text-slate-900 dark:text-white">{ev.title}</div>
                        {ev.details && <div className="text-slate-500 dark:text-slate-400 mt-0.5">{ev.details}</div>}
                        {ev.actor && <div className="text-[11px] text-slate-400 mt-0.5">By {ev.actor}</div>}
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                        {ev.timestamp}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="space-y-2">
                    {timelineRecord.punchIn && (
                      <div className="flex justify-between p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          Check-In ({getPrimaryPunchMethod(timelineRecord)})
                        </span>
                        <span className="font-mono tabular-nums text-emerald-600">{timelineRecord.punchIn}</span>
                      </div>
                    )}
                    {timelineRecord.breakStart && (
                      <div className="flex justify-between p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                        <span className="font-medium text-slate-800 dark:text-slate-200">Break Window</span>
                        <span className="font-mono tabular-nums text-amber-600">
                          {timelineRecord.breakStart} → {timelineRecord.breakEnd || 'Open'}
                        </span>
                      </div>
                    )}
                    {timelineRecord.punchOut && (
                      <div className="flex justify-between p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          Check-Out ({timelineRecord.checkOutMethod || getPrimaryPunchMethod(timelineRecord)})
                        </span>
                        <span className="font-mono tabular-nums text-blue-600">{timelineRecord.punchOut}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {timelineRecord.overrideOriginalSnapshot && (
                <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-1">
                  <div className="font-semibold text-amber-800 dark:text-amber-300">Preserved Pre-Override Snapshot</div>
                  <div className="font-mono text-[11px] text-amber-700 dark:text-amber-400">
                    Status: {timelineRecord.overrideOriginalSnapshot.status} · In: {timelineRecord.overrideOriginalSnapshot.punchIn || '--'} · Out: {timelineRecord.overrideOriginalSnapshot.punchOut || '--'}
                  </div>
                  <div className="text-[11px] text-amber-700 dark:text-amber-400">
                    Override by {timelineRecord.overrideBy}: &ldquo;{timelineRecord.overrideReason}&rdquo;
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ADMIN OVERRIDE MODAL */}
      {overrideModalRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-5 shadow-xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-amber-500" />
                HR / Admin Attendance Override
              </h4>
              <button type="button" onClick={() => setOverrideModalRecord(null)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-slate-600 dark:text-slate-300">
              Employee: <strong>{overrideModalRecord.employeeName}</strong> · Date: <strong className="font-mono">{overrideModalRecord.date}</strong>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-slate-500 mb-1">Check-In</label>
                <input
                  type="text"
                  value={overrideModalRecord.punchIn}
                  onChange={(e) => setOverrideModalRecord({ ...overrideModalRecord, punchIn: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-500 mb-1">Check-Out</label>
                <input
                  type="text"
                  value={overrideModalRecord.punchOut}
                  onChange={(e) => setOverrideModalRecord({ ...overrideModalRecord, punchOut: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block font-medium text-slate-500 mb-1">Override Status</label>
              <select
                value={overrideModalRecord.status}
                onChange={(e) =>
                  setOverrideModalRecord({
                    ...overrideModalRecord,
                    status: e.target.value as AttendanceRecord['status'],
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {Object.entries(STATUS_META_MAP).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-500 mb-1">Mandatory Audit Reason *</label>
              <textarea
                rows={2}
                value={overrideModalRecord.reason}
                onChange={(e) => setOverrideModalRecord({ ...overrideModalRecord, reason: e.target.value })}
                placeholder="State official verification reason..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setOverrideModalRecord(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!overrideModalRecord.reason.trim()}
                onClick={() => {
                  adminOverrideAttendance(overrideModalRecord);
                  setOverrideModalRecord(null);
                }}
                className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white font-medium"
              >
                Apply Override
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SUBMIT ATTENDANCE CORRECTION MODAL */}
      {isCorrectionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md shadow-xl p-5 text-slate-800 dark:text-white">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <h4 className="font-semibold text-sm">Submit Attendance Correction</h4>
              <button type="button" onClick={() => setIsCorrectionModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleCorrectionSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-medium text-slate-500 dark:text-slate-400 mb-1">Employee *</label>
                <select
                  value={accessibleEmployees.some((e) => e.id === corrEmpId) ? corrEmpId : (accessibleEmployees[0]?.id || '')}
                  disabled={accessibleEmployees.length <= 1}
                  onChange={(e) => setCorrEmpId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 disabled:opacity-80"
                >
                  {accessibleEmployees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName} ({e.employeeCode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-500 dark:text-slate-400 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={corrDate}
                    onChange={(e) => setCorrDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-500 dark:text-slate-400 mb-1">Correction Type *</label>
                  <select
                    value={corrType}
                    onChange={(e) => setCorrType(e.target.value as AttendanceCorrectionRequest['correctionType'])}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="Missing Check-In">Missing Check-In</option>
                    <option value="Missing Check-Out">Missing Check-Out</option>
                    <option value="Wrong Punch">Wrong Punch</option>
                    <option value="Incorrect Working Hours">Incorrect Working Hours</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-500 dark:text-slate-400 mb-1">Requested In Time *</label>
                  <input
                    type="text"
                    required
                    value={corrInTime}
                    onChange={(e) => setCorrInTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-500 dark:text-slate-400 mb-1">Requested Out Time *</label>
                  <input
                    type="text"
                    required
                    value={corrOutTime}
                    onChange={(e) => setCorrOutTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-500 dark:text-slate-400 mb-1">Official Reason *</label>
                <textarea
                  required
                  rows={2}
                  value={corrReason}
                  onChange={(e) => setCorrReason(e.target.value)}
                  placeholder="Describe client site work or punch terminal issue..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Supporting Document / Gate Slip (Optional)
                </label>
                <input
                  type="file"
                  onChange={(e) => setCorrAttachment(e.target.files?.[0]?.name || '')}
                  className="w-full text-[11px] text-slate-500 file:mr-2 file:py-1 file:px-2.5 file:rounded-lg file:border-0 file:bg-blue-50 file:text-blue-700 dark:file:bg-blue-950 dark:file:text-blue-300"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCorrectionModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium"
                >
                  Submit Correction
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
