import React, { useEffect, useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import {
  AttendanceRulesConfig,
  GatePassApproverSource,
  LocationWorkingHoursProfile,
  WeeklyOffRule,
} from '../../types/attendance';
import {
  calculateAttendanceDeductionsForEmployee,
  calculateAttendanceMetrics,
  getApplicableShift,
  resolveLocationProfileForEmployee,
} from '../../utils/attendanceEngine';
import { getBranchNameById } from '../../utils/branchMaster';
import {
  ShieldCheck,
  Clock,
  Coffee,
  AlertTriangle,
  IndianRupee,
  FileWarning,
  DoorOpen,
  Calculator,
  Save,
  RotateCcw,
  Lock,
  CheckCircle2,
} from 'lucide-react';

type RulesTabId =
  | 'working_hours'
  | 'breaks'
  | 'late_early'
  | 'deductions'
  | 'missing_ot_short'
  | 'gate_pass'
  | 'simulator';

const WEEKLY_OFF_OPTIONS: WeeklyOffRule[] = [
  'Sunday',
  'Saturday & Sunday',
  'Alternate Saturday & Sunday',
  'Rotational',
  'Custom',
];

const APPROVER_SOURCES: GatePassApproverSource[] = [
  'Reporting Manager',
  'Department Manager',
  'HR',
  'Authorized Person',
];

export const AttendanceRulesModule: React.FC = () => {
  const {
    attendanceRules,
    updateAttendanceRules,
    resetAttendanceRules,
    employees,
    attendance,
    shifts,
    shiftAssignments,
    showToast,
  } = useHRMS();
  const { can, currentEmployee, roleGroup } = useRbac();

  const canEdit = can('attendance_rules', 'edit') || can('attendance_rules', 'manage');
  const [activeTab, setActiveTab] = useState<RulesTabId>('working_hours');
  const [draft, setDraft] = useState<AttendanceRulesConfig>(() =>
    JSON.parse(JSON.stringify(attendanceRules))
  );
  const [dirty, setDirty] = useState(false);

  // Simulator inputs
  const [simEmployeeId, setSimEmployeeId] = useState<string>(employees[0]?.id || 'EMP-1001');
  const [simPunchIn, setSimPunchIn] = useState<string>('09:48');
  const [simPunchOut, setSimPunchOut] = useState<string>('18:10');
  const [simBreakMins, setSimBreakMins] = useState<number>(60);
  const [simMonthlyLates, setSimMonthlyLates] = useState<number>(2);

  useEffect(() => {
    setDraft(JSON.parse(JSON.stringify(attendanceRules)));
    setDirty(false);
  }, [attendanceRules]);

  const updateDraft = (updater: (prev: AttendanceRulesConfig) => AttendanceRulesConfig) => {
    if (!canEdit) return;
    setDraft((prev) => updater(prev));
    setDirty(true);
  };

  const updateLocationProfile = (
    id: string,
    updates: Partial<LocationWorkingHoursProfile>
  ) => {
    updateDraft((prev) => ({
      ...prev,
      locationProfiles: prev.locationProfiles.map((p) =>
        p.id === id ? { ...p, ...updates } : p
      ),
    }));
  };

  const handleSave = () => {
    if (!canEdit) {
      showToast('error', 'You do not have permission to edit Attendance Rules & Regulations.', 'Read-Only Access');
      return;
    }
    // Basic sanity validation
    for (const loc of draft.locationProfiles) {
      if (!loc.startTime || !loc.endTime) {
        showToast('error', `Start and End time are required for ${loc.label}.`, 'Validation Error');
        return;
      }
      if (loc.minimumWorkingHours <= 0 || loc.requiredWorkingHours <= 0) {
        showToast('error', `Working hours must be positive for ${loc.label}.`, 'Validation Error');
        return;
      }
    }
    if (draft.latePunchRules.gracePeriodMinutes < 0 || draft.breakRules.maxBreakDurationMinutes < 0) {
      showToast('error', 'Minute thresholds cannot be negative.', 'Validation Error');
      return;
    }

    const actorLabel = currentEmployee
      ? `${currentEmployee.fullName} (${currentEmployee.id})`
      : roleGroup;
    updateAttendanceRules(draft, actorLabel);
    setDirty(false);
  };

  const handleReset = () => {
    if (!canEdit) return;
    resetAttendanceRules();
    setDirty(false);
  };

  const simEmployee = useMemo(
    () => employees.find((e) => e.id === simEmployeeId) || employees[0],
    [employees, simEmployeeId]
  );

  const simLocationProfile = useMemo(
    () => resolveLocationProfileForEmployee(simEmployee, draft),
    [simEmployee, draft]
  );

  const simEvaluation = useMemo(() => {
    if (!simEmployee) return null;
    const todayStr = new Date().toISOString().split('T')[0];
    const shift = getApplicableShift(
      simEmployee.id,
      todayStr,
      employees,
      shifts,
      shiftAssignments,
      draft
    );
    const metrics = calculateAttendanceMetrics({
      punchIn: simPunchIn,
      punchOut: simPunchOut,
      breakSessions: [{ start: '13:00', end: '14:00', minutes: simBreakMins }],
      shift,
      rules: draft,
      employee: simEmployee,
      monthlyLateCount: simMonthlyLates,
    });
    const monthlyDeductions = calculateAttendanceDeductionsForEmployee(
      simEmployee,
      attendance,
      draft
    );
    return { shift, metrics, monthlyDeductions };
  }, [simEmployee, simPunchIn, simPunchOut, simBreakMins, simMonthlyLates, employees, shifts, shiftAssignments, attendance, draft]);

  const tabs: { id: RulesTabId; label: string; icon: React.ElementType }[] = [
    { id: 'working_hours', label: 'Working Hours & Locations', icon: Clock },
    { id: 'breaks', label: 'Break & Lunch Rules', icon: Coffee },
    { id: 'late_early', label: 'Late & Early Leaving', icon: AlertTriangle },
    { id: 'deductions', label: 'Salary Deductions', icon: IndianRupee },
    { id: 'missing_ot_short', label: 'Missing Punch, OT & Short Leave', icon: FileWarning },
    { id: 'gate_pass', label: 'Gate Pass Settings', icon: DoorOpen },
    { id: 'simulator', label: 'Live Rule Simulator', icon: Calculator },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-[#2563EB]" />
            Attendance Rules &amp; Regulations
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Configure working hours (Office / Showroom / Branch), break &amp; lunch limits, late/early rules, salary deductions, overtime, and Gate Pass controls.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {!canEdit ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-medium text-slate-600">
              <Lock className="w-3.5 h-3.5" /> Read-Only Policy View
            </span>
          ) : (
            <>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
              </button>
              <button
                type="button"
                onClick={handleSave}
                data-testid="save-attendance-rules-btn"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg shadow-xs"
              >
                <Save className="w-3.5 h-3.5" />
                {dirty ? 'Save Rules & Apply*' : 'Save Rules & Apply'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Office Hours</div>
          <div className="text-sm font-bold text-slate-900 mt-1">
            {draft.locationProfiles[0]?.startTime} – {draft.locationProfiles[0]?.endTime}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {draft.locationProfiles[0]?.requiredWorkingHours}h req · {draft.locationProfiles[0]?.weekOffRule}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Showroom Hours</div>
          <div className="text-sm font-bold text-slate-900 mt-1">
            {draft.locationProfiles[1]?.startTime} – {draft.locationProfiles[1]?.endTime}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {draft.locationProfiles[1]?.requiredWorkingHours}h req · {draft.locationProfiles[1]?.weekOffRule}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Late Grace / Monthly Limit</div>
          <div className="text-sm font-bold text-slate-900 mt-1">
            {draft.latePunchRules.gracePeriodMinutes} mins / {draft.latePunchRules.allowedLateCountPerMonth}x mo
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Half-day &ge; {draft.latePunchRules.halfDayLateThresholdMinutes}m late
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Salary Deductions</div>
          <div className="text-sm font-bold text-slate-900 mt-1">
            {draft.salaryDeductionRules.enabled ? 'Active in Payroll' : 'Disabled'}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {draft.salaryDeductionRules.deductionType === 'fixed'
              ? `₹${draft.salaryDeductionRules.lateDeductionAmountOrPct}/late`
              : `${draft.salaryDeductionRules.lateDeductionAmountOrPct}% daily/late`}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500">Gate Pass Out Time</div>
          <div className="text-sm font-bold text-[#2563EB] mt-1">
            {draft.gatePassSettings.outTimeMode === 'AUTOMATIC' ? 'AUTOMATIC (NOW)' : 'MANUAL'}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Approver: {draft.gatePassSettings.approverSource}
          </div>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="flex overflow-x-auto border-b border-slate-200 px-3 pt-2 gap-1 bg-slate-50/70">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                data-testid={`rules-tab-${tab.id}`}
                className={`flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors ${
                  active
                    ? 'border-[#2563EB] text-[#2563EB] bg-white rounded-t-lg'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="p-5">
          {/* TAB 1: WORKING HOURS & LOCATION PROFILES */}
          {activeTab === 'working_hours' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Working Hours &amp; Location-Specific Profiles
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Define independent operational schedules for Office, Showroom, and Branch locations.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {draft.locationProfiles.map((prof) => (
                  <div
                    key={prof.id}
                    className="border border-slate-200 rounded-xl p-4 bg-slate-50/40 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#2563EB]">
                          {prof.locationType}
                        </span>
                        <h3 className="text-sm font-bold text-slate-900">{prof.label}</h3>
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                        <input
                          type="checkbox"
                          disabled={!canEdit}
                          checked={prof.enabled}
                          onChange={(e) =>
                            updateLocationProfile(prof.id, { enabled: e.target.checked })
                          }
                          className="rounded border-slate-300 text-[#2563EB]"
                        />
                        Active
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Shift Start Time
                        </label>
                        <input
                          type="time"
                          disabled={!canEdit}
                          data-testid={`loc-${prof.locationType.toLowerCase()}-start`}
                          value={prof.startTime}
                          onChange={(e) =>
                            updateLocationProfile(prof.id, { startTime: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Shift End Time
                        </label>
                        <input
                          type="time"
                          disabled={!canEdit}
                          data-testid={`loc-${prof.locationType.toLowerCase()}-end`}
                          value={prof.endTime}
                          onChange={(e) =>
                            updateLocationProfile(prof.id, { endTime: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Required Hours
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="1"
                          max="16"
                          disabled={!canEdit}
                          value={prof.requiredWorkingHours}
                          onChange={(e) =>
                            updateLocationProfile(prof.id, {
                              requiredWorkingHours: Number(e.target.value) || 0,
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Min Hours (Full Day)
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="1"
                          max="16"
                          disabled={!canEdit}
                          value={prof.minimumWorkingHours}
                          onChange={(e) =>
                            updateLocationProfile(prof.id, {
                              minimumWorkingHours: Number(e.target.value) || 0,
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Weekly Working Days
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="7"
                          disabled={!canEdit}
                          value={prof.weeklyWorkingDays}
                          onChange={(e) =>
                            updateLocationProfile(prof.id, {
                              weeklyWorkingDays: Number(e.target.value) || 5,
                            })
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Week-Off Rule
                        </label>
                        <select
                          disabled={!canEdit}
                          value={prof.weekOffRule}
                          onChange={(e) =>
                            updateLocationProfile(prof.id, {
                              weekOffRule: e.target.value as WeeklyOffRule,
                            })
                          }
                          className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                        >
                          {WEEKLY_OFF_OPTIONS.map((w) => (
                            <option key={w} value={w}>
                              {w}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-200/70">
                      Mapped Branches:{' '}
                      <span className="font-medium text-slate-700">
                        {prof.applicableBranches.map((b) => getBranchNameById(b, b)).join(', ')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2: BREAK & LUNCH RULES */}
          {activeTab === 'breaks' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="border border-slate-200 rounded-xl p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">Short Break Rules</h3>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={draft.breakRules.breaksAllowed}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          breakRules: { ...p.breakRules, breaksAllowed: e.target.checked },
                        }))
                      }
                      className="rounded border-slate-300 text-[#2563EB]"
                    />
                    Breaks Allowed
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Break Window Start
                    </label>
                    <input
                      type="time"
                      disabled={!canEdit}
                      value={draft.breakRules.breakStartTime}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          breakRules: { ...p.breakRules, breakStartTime: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Break Window End
                    </label>
                    <input
                      type="time"
                      disabled={!canEdit}
                      value={draft.breakRules.breakEndTime}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          breakRules: { ...p.breakRules, breakEndTime: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Max Break Duration (mins)
                    </label>
                    <input
                      type="number"
                      min="0"
                      disabled={!canEdit}
                      data-testid="break-max-duration"
                      value={draft.breakRules.maxBreakDurationMinutes}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          breakRules: {
                            ...p.breakRules,
                            maxBreakDurationMinutes: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Max Breaks Per Day
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="10"
                      disabled={!canEdit}
                      value={draft.breakRules.maxBreaksPerDay}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          breakRules: {
                            ...p.breakRules,
                            maxBreaksPerDay: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Short Break Policy Guidance
                  </label>
                  <textarea
                    rows={2}
                    disabled={!canEdit}
                    value={draft.breakRules.shortBreakRulesNote}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        breakRules: { ...p.breakRules, shortBreakRulesNote: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">Lunch Break Policy</h3>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={draft.breakRules.lunchBreakEnabled}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          breakRules: { ...p.breakRules, lunchBreakEnabled: e.target.checked },
                        }))
                      }
                      className="rounded border-slate-300 text-[#2563EB]"
                    />
                    Lunch Window Enabled
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Lunch Start Time
                    </label>
                    <input
                      type="time"
                      disabled={!canEdit}
                      value={draft.breakRules.lunchStartTime}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          breakRules: { ...p.breakRules, lunchStartTime: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Lunch End Time
                    </label>
                    <input
                      type="time"
                      disabled={!canEdit}
                      value={draft.breakRules.lunchEndTime}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          breakRules: { ...p.breakRules, lunchEndTime: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Lunch Duration (minutes)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="180"
                    disabled={!canEdit}
                    value={draft.breakRules.lunchDurationMinutes}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        breakRules: {
                          ...p.breakRules,
                          lunchDurationMinutes: Number(e.target.value) || 0,
                        },
                      }))
                    }
                    className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: LATE PUNCHING & EARLY LEAVING */}
          {activeTab === 'late_early' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="border border-slate-200 rounded-xl p-4 space-y-3.5">
                <h3 className="text-sm font-bold text-slate-900">Late Punching Rules</h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Grace Period (mins)
                    </label>
                    <input
                      type="number"
                      min="0"
                      disabled={!canEdit}
                      data-testid="late-grace-minutes"
                      value={draft.latePunchRules.gracePeriodMinutes}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          latePunchRules: {
                            ...p.latePunchRules,
                            gracePeriodMinutes: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Late Arrival Threshold (mins)
                    </label>
                    <input
                      type="number"
                      min="0"
                      disabled={!canEdit}
                      value={draft.latePunchRules.lateArrivalThresholdMinutes}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          latePunchRules: {
                            ...p.latePunchRules,
                            lateArrivalThresholdMinutes: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Allowed Late Count / Month
                    </label>
                    <input
                      type="number"
                      min="0"
                      disabled={!canEdit}
                      value={draft.latePunchRules.allowedLateCountPerMonth}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          latePunchRules: {
                            ...p.latePunchRules,
                            allowedLateCountPerMonth: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Repeated Late Penalty
                    </label>
                    <select
                      disabled={!canEdit}
                      value={draft.latePunchRules.repeatedLatePenalty}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          latePunchRules: {
                            ...p.latePunchRules,
                            repeatedLatePenalty: e.target.value as AttendanceRulesConfig['latePunchRules']['repeatedLatePenalty'],
                          },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="warning">Warning Only</option>
                      <option value="half_day">Auto Mark Half-Day</option>
                      <option value="salary_deduction">Salary Deduction</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Half-Day Late Threshold (mins)
                    </label>
                    <input
                      type="number"
                      min="15"
                      disabled={!canEdit}
                      value={draft.latePunchRules.halfDayLateThresholdMinutes}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          latePunchRules: {
                            ...p.latePunchRules,
                            halfDayLateThresholdMinutes: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Absent Late Threshold (mins)
                    </label>
                    <input
                      type="number"
                      min="30"
                      disabled={!canEdit}
                      value={draft.latePunchRules.absentLateThresholdMinutes}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          latePunchRules: {
                            ...p.latePunchRules,
                            absentLateThresholdMinutes: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 pt-1">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={draft.latePunchRules.lateDeductionEnabled}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        latePunchRules: {
                          ...p.latePunchRules,
                          lateDeductionEnabled: e.target.checked,
                        },
                      }))
                    }
                    className="rounded border-slate-300 text-[#2563EB]"
                  />
                  Enable Late Deduction Rule in Payroll Engine
                </label>
              </div>

              <div className="border border-slate-200 rounded-xl p-4 space-y-3.5">
                <h3 className="text-sm font-bold text-slate-900">Early Leaving Rules</h3>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Allowed Early Exit (mins)
                    </label>
                    <input
                      type="number"
                      min="0"
                      disabled={!canEdit}
                      value={draft.earlyLeavingRules.allowedEarlyMinutes}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          earlyLeavingRules: {
                            ...p.earlyLeavingRules,
                            allowedEarlyMinutes: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Early Leaving Threshold (mins)
                    </label>
                    <input
                      type="number"
                      min="0"
                      disabled={!canEdit}
                      value={draft.earlyLeavingRules.earlyLeavingThresholdMinutes}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          earlyLeavingRules: {
                            ...p.earlyLeavingRules,
                            earlyLeavingThresholdMinutes: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Half-Day Condition on Early Leaving (mins before shift end)
                    </label>
                    <input
                      type="number"
                      min="15"
                      disabled={!canEdit}
                      value={draft.earlyLeavingRules.halfDayEarlyThresholdMinutes}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          earlyLeavingRules: {
                            ...p.earlyLeavingRules,
                            halfDayEarlyThresholdMinutes: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-2 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={draft.earlyLeavingRules.deductionEnabled}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          earlyLeavingRules: {
                            ...p.earlyLeavingRules,
                            deductionEnabled: e.target.checked,
                          },
                        }))
                      }
                      className="rounded border-slate-300 text-[#2563EB]"
                    />
                    Apply Salary Deduction on Unapproved Early Leaving
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={draft.earlyLeavingRules.requireApproval}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          earlyLeavingRules: {
                            ...p.earlyLeavingRules,
                            requireApproval: e.target.checked,
                          },
                        }))
                      }
                      className="rounded border-slate-300 text-[#2563EB]"
                    />
                    Require Manager Approval for Early Exit
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: SALARY DEDUCTION RULES */}
          {activeTab === 'deductions' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Attendance-Driven Salary Deduction Engine
                  </h3>
                  <p className="text-xs text-slate-500">
                    Directly applied during Payroll Run (`generatePayrollForMonth`) and attendance evaluations.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    data-testid="salary-deduction-enabled"
                    checked={draft.salaryDeductionRules.enabled}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        salaryDeductionRules: {
                          ...p.salaryDeductionRules,
                          enabled: e.target.checked,
                        },
                      }))
                    }
                    className="rounded border-slate-300 text-[#2563EB]"
                  />
                  Enable Attendance Salary Deductions
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Deduction Type
                  </label>
                  <select
                    disabled={!canEdit}
                    data-testid="salary-deduction-type"
                    value={draft.salaryDeductionRules.deductionType}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        salaryDeductionRules: {
                          ...p.salaryDeductionRules,
                          deductionType: e.target.value as 'fixed' | 'percentage_daily',
                        },
                      }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="percentage_daily">Percentage of Daily Wage (%)</option>
                    <option value="fixed">Fixed Amount (₹)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Late Punch Deduction ({draft.salaryDeductionRules.deductionType === 'fixed' ? '₹' : '% of daily'})
                  </label>
                  <input
                    type="number"
                    min="0"
                    disabled={!canEdit}
                    data-testid="late-deduction-value"
                    value={draft.salaryDeductionRules.lateDeductionAmountOrPct}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        salaryDeductionRules: {
                          ...p.salaryDeductionRules,
                          lateDeductionAmountOrPct: Number(e.target.value) || 0,
                        },
                      }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Early Leaving Deduction ({draft.salaryDeductionRules.deductionType === 'fixed' ? '₹' : '% of daily'})
                  </label>
                  <input
                    type="number"
                    min="0"
                    disabled={!canEdit}
                    value={draft.salaryDeductionRules.earlyDeductionAmountOrPct}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        salaryDeductionRules: {
                          ...p.salaryDeductionRules,
                          earlyDeductionAmountOrPct: Number(e.target.value) || 0,
                        },
                      }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Half-Day Deduction (% of daily wage)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    disabled={!canEdit}
                    value={draft.salaryDeductionRules.halfDayDeductionPercent}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        salaryDeductionRules: {
                          ...p.salaryDeductionRules,
                          halfDayDeductionPercent: Number(e.target.value) || 0,
                        },
                      }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Absent Deduction (% of daily wage)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="200"
                    disabled={!canEdit}
                    value={draft.salaryDeductionRules.absentDeductionPercent}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        salaryDeductionRules: {
                          ...p.salaryDeductionRules,
                          absentDeductionPercent: Number(e.target.value) || 0,
                        },
                      }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Deduction Frequency
                  </label>
                  <select
                    disabled={!canEdit}
                    value={draft.salaryDeductionRules.deductionFrequency}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        salaryDeductionRules: {
                          ...p.salaryDeductionRules,
                          deductionFrequency: e.target.value as AttendanceRulesConfig['salaryDeductionRules']['deductionFrequency'],
                        },
                      }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="after_monthly_limit">After Monthly Allowed Limit</option>
                    <option value="per_occurrence">Per Occurrence</option>
                    <option value="monthly_cycle">Monthly Payroll Cycle</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Missing Punch Salary Handling
                  </label>
                  <select
                    disabled={!canEdit}
                    value={draft.salaryDeductionRules.missingPunchHandling}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        salaryDeductionRules: {
                          ...p.salaryDeductionRules,
                          missingPunchHandling: e.target.value as AttendanceRulesConfig['salaryDeductionRules']['missingPunchHandling'],
                        },
                      }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="mark_half_day">Deduct Half Day (50%)</option>
                    <option value="mark_absent">Deduct Full Day (Absent)</option>
                    <option value="flag_regularization">Flag for Regularization (No Auto-Deduct)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Unapproved Absence Multiplier
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    min="1"
                    max="3"
                    disabled={!canEdit}
                    value={draft.salaryDeductionRules.unapprovedAbsenceMultiplier}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        salaryDeductionRules: {
                          ...p.salaryDeductionRules,
                          unapprovedAbsenceMultiplier: Number(e.target.value) || 1,
                        },
                      }))
                    }
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 pt-2 border-t border-slate-100">
                {[
                  { key: 'latePunchDeduction', label: 'Late Punch Deduction' },
                  { key: 'earlyLeavingDeduction', label: 'Early Leaving Deduction' },
                  { key: 'halfDayDeduction', label: 'Half-Day Deduction' },
                  { key: 'absentDeduction', label: 'Absent Deduction' },
                  { key: 'unapprovedAbsenceDeduction', label: 'Unapproved Absence Multiplier' },
                ].map((item) => (
                  <label key={item.key} className="inline-flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={Boolean(
                        draft.salaryDeductionRules[
                          item.key as keyof typeof draft.salaryDeductionRules
                        ]
                      )}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          salaryDeductionRules: {
                            ...p.salaryDeductionRules,
                            [item.key]: e.target.checked,
                          },
                        }))
                      }
                      className="rounded border-slate-300 text-[#2563EB]"
                    />
                    {item.label}
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: MISSING PUNCH, OVERTIME & SHORT LEAVE */}
          {activeTab === 'missing_ot_short' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Missing Punch */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                <h3 className="text-sm font-bold text-slate-900">Missing Punch Rules</h3>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Missing Check-In Action
                  </label>
                  <select
                    disabled={!canEdit}
                    value={draft.missingPunchRules.missingCheckInAction}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        missingPunchRules: {
                          ...p.missingPunchRules,
                          missingCheckInAction: e.target.value as AttendanceRulesConfig['missingPunchRules']['missingCheckInAction'],
                        },
                      }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="regularization_required">Require Regularization</option>
                    <option value="mark_half_day">Auto Mark Half-Day</option>
                    <option value="mark_absent">Auto Mark Absent</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Missing Check-Out Action
                  </label>
                  <select
                    disabled={!canEdit}
                    value={draft.missingPunchRules.missingCheckOutAction}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        missingPunchRules: {
                          ...p.missingPunchRules,
                          missingCheckOutAction: e.target.value as AttendanceRulesConfig['missingPunchRules']['missingCheckOutAction'],
                        },
                      }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="regularization_required">Require Regularization</option>
                    <option value="auto_close_shift_end">Auto-Close at Shift End</option>
                    <option value="mark_half_day">Auto Mark Half-Day</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Regularization Window (days)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="30"
                    disabled={!canEdit}
                    value={draft.missingPunchRules.regularizationWindowDays}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        missingPunchRules: {
                          ...p.missingPunchRules,
                          regularizationWindowDays: Number(e.target.value) || 1,
                        },
                      }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={draft.missingPunchRules.allowManualCorrection}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        missingPunchRules: {
                          ...p.missingPunchRules,
                          allowManualCorrection: e.target.checked,
                        },
                      }))
                    }
                    className="rounded border-slate-300 text-[#2563EB]"
                  />
                  Allow Manual Regularization Request
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={draft.missingPunchRules.requireApproval}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        missingPunchRules: {
                          ...p.missingPunchRules,
                          requireApproval: e.target.checked,
                        },
                      }))
                    }
                    className="rounded border-slate-300 text-[#2563EB]"
                  />
                  Approval Required (Manager / HR / Admin)
                </label>
              </div>

              {/* Overtime */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">Overtime Rules</h3>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={draft.overtimeRules.enabled}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          overtimeRules: { ...p.overtimeRules, enabled: e.target.checked },
                        }))
                      }
                      className="rounded border-slate-300 text-[#2563EB]"
                    />
                    Enabled
                  </label>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Min Overtime Duration (mins)
                  </label>
                  <input
                    type="number"
                    min="0"
                    disabled={!canEdit}
                    value={draft.overtimeRules.minimumOvertimeMinutes}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        overtimeRules: {
                          ...p.overtimeRules,
                          minimumOvertimeMinutes: Number(e.target.value) || 0,
                        },
                      }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Calculation Method
                  </label>
                  <select
                    disabled={!canEdit}
                    value={draft.overtimeRules.calculationMethod}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        overtimeRules: {
                          ...p.overtimeRules,
                          calculationMethod: e.target.value as AttendanceRulesConfig['overtimeRules']['calculationMethod'],
                        },
                      }))
                    }
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="excess_required_hours">Excess Above Required Shift Hours</option>
                    <option value="post_shift_end">Minutes Worked After Shift End</option>
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Std Rate</label>
                    <input
                      type="number"
                      step="0.25"
                      min="1"
                      disabled={!canEdit}
                      value={draft.overtimeRules.standardRateMultiplier}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          overtimeRules: {
                            ...p.overtimeRules,
                            standardRateMultiplier: Number(e.target.value) || 1,
                          },
                        }))
                      }
                      className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Week-Off</label>
                    <input
                      type="number"
                      step="0.25"
                      min="1"
                      disabled={!canEdit}
                      value={draft.overtimeRules.weekOffRateMultiplier}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          overtimeRules: {
                            ...p.overtimeRules,
                            weekOffRateMultiplier: Number(e.target.value) || 1,
                          },
                        }))
                      }
                      className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Holiday</label>
                    <input
                      type="number"
                      step="0.25"
                      min="1"
                      disabled={!canEdit}
                      value={draft.overtimeRules.holidayRateMultiplier}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          overtimeRules: {
                            ...p.overtimeRules,
                            holidayRateMultiplier: Number(e.target.value) || 1,
                          },
                        }))
                      }
                      className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={draft.overtimeRules.requireApproval}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        overtimeRules: {
                          ...p.overtimeRules,
                          requireApproval: e.target.checked,
                        },
                      }))
                    }
                    className="rounded border-slate-300 text-[#2563EB]"
                  />
                  Require Manager/HR Approval for OT Payout
                </label>
              </div>

              {/* Permission / Short-Leave */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">Permission / Short-Leave</h3>
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={draft.shortLeaveRules.allowed}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          shortLeaveRules: { ...p.shortLeaveRules, allowed: e.target.checked },
                        }))
                      }
                      className="rounded border-slate-300 text-[#2563EB]"
                    />
                    Allowed
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Max Duration (mins)
                    </label>
                    <input
                      type="number"
                      min="15"
                      disabled={!canEdit}
                      value={draft.shortLeaveRules.maxDurationMinutes}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          shortLeaveRules: {
                            ...p.shortLeaveRules,
                            maxDurationMinutes: Number(e.target.value) || 60,
                          },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Max Per Month
                    </label>
                    <input
                      type="number"
                      min="0"
                      disabled={!canEdit}
                      value={draft.shortLeaveRules.maxShortLeavesPerMonth}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          shortLeaveRules: {
                            ...p.shortLeaveRules,
                            maxShortLeavesPerMonth: Number(e.target.value) || 0,
                          },
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={draft.shortLeaveRules.requireApproval}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        shortLeaveRules: {
                          ...p.shortLeaveRules,
                          requireApproval: e.target.checked,
                        },
                      }))
                    }
                    className="rounded border-slate-300 text-[#2563EB]"
                  />
                  Approval Required
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    disabled={!canEdit}
                    checked={draft.shortLeaveRules.deductIfExceeded}
                    onChange={(e) =>
                      updateDraft((p) => ({
                        ...p,
                        shortLeaveRules: {
                          ...p.shortLeaveRules,
                          deductIfExceeded: e.target.checked,
                        },
                      }))
                    }
                    className="rounded border-slate-300 text-[#2563EB]"
                  />
                  Apply Deduction When Limit Exceeded
                </label>
              </div>
            </div>
          )}

          {/* TAB 6: GATE PASS SETTINGS (PART 17) */}
          {activeTab === 'gate_pass' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Staff Movement &amp; Gate Pass Policy Settings
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Controls Out Time capture mode, Approver routing, mandatory return time, items details, photo proof, and rejection reason enforcement.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="border border-slate-200 rounded-xl p-4 space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Gate Pass Out Time Mode
                    </label>
                    <select
                      disabled={!canEdit}
                      data-testid="gatepass-outtime-mode-select"
                      value={draft.gatePassSettings.outTimeMode}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          gatePassSettings: {
                            ...p.gatePassSettings,
                            outTimeMode: e.target.value as 'AUTOMATIC' | 'MANUAL',
                          },
                        }))
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="AUTOMATIC">
                        AUTOMATIC — Capture Current System NOW Time at Creation (Recommended)
                      </option>
                      <option value="MANUAL">
                        MANUAL — Allow Manual Out Time Entry with Validation
                      </option>
                    </select>
                    <p className="text-[11px] text-slate-500 mt-1.5">
                      Out Time is NEVER fetched from Attendance check-out. Automatic mode stamps live system NOW time when creating the Gate Pass.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Default Approver Authority Source
                    </label>
                    <select
                      disabled={!canEdit}
                      data-testid="gatepass-approver-source"
                      value={draft.gatePassSettings.approverSource}
                      onChange={(e) =>
                        updateDraft((p) => ({
                          ...p,
                          gatePassSettings: {
                            ...p.gatePassSettings,
                            approverSource: e.target.value as GatePassApproverSource,
                          },
                        }))
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      {APPROVER_SOURCES.map((src) => (
                        <option key={src} value={src}>
                          {src}
                        </option>
                      ))}
                    </select>
                  </div>

                  {draft.gatePassSettings.approverSource === 'Authorized Person' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Authorized Approver (Central Employee Master)
                      </label>
                      <select
                        disabled={!canEdit}
                        value={draft.gatePassSettings.authorizedApproverEmployeeId || ''}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            gatePassSettings: {
                              ...p.gatePassSettings,
                              authorizedApproverEmployeeId: e.target.value,
                            },
                          }))
                        }
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                      >
                        {employees.map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.fullName} ({e.id} · {e.designation})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Mandatory Controls &amp; Verification
                  </h4>
                  {[
                    {
                      key: 'approvalRequired',
                      label: 'Approval Required Before Clearance',
                      desc: 'Routes newly created Gate Passes to Approver Dashboard as Pending.',
                    },
                    {
                      key: 'returnTimeRequired',
                      label: 'Expected Return Time Required',
                      desc: 'Blocks submission when expected return time is blank.',
                    },
                    {
                      key: 'itemsDetailsRequired',
                      label: 'Items / Tools Details Mandatory',
                      desc: 'Requires item description when any item is carried out.',
                    },
                    {
                      key: 'proofPhotoRequired',
                      label: 'Manual Gate Pass Proof Photo Mandatory for Approval',
                      desc: 'Requires an uploaded photo/scan of the manual gate pass before final approval.',
                    },
                    {
                      key: 'rejectionReasonRequired',
                      label: 'Rejection Reason Required',
                      desc: 'Requires approver to supply a reason when rejecting a Gate Pass.',
                    },
                  ].map((opt) => (
                    <label
                      key={opt.key}
                      className="flex items-start gap-2.5 p-2 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        data-testid={`gatepass-setting-${opt.key}`}
                        checked={Boolean(
                          draft.gatePassSettings[
                            opt.key as keyof typeof draft.gatePassSettings
                          ]
                        )}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            gatePassSettings: {
                              ...p.gatePassSettings,
                              [opt.key]: e.target.checked,
                            },
                          }))
                        }
                        className="mt-0.5 rounded border-slate-300 text-[#2563EB]"
                      />
                      <div>
                        <div className="text-xs font-medium text-slate-800">{opt.label}</div>
                        <div className="text-[11px] text-slate-500">{opt.desc}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 7: LIVE RULE ENGINE SIMULATOR */}
          {activeTab === 'simulator' && simEvaluation && simEmployee && (
            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Live Attendance Rules &amp; Payroll Deduction Verification
                </h3>
                <p className="text-xs text-slate-500">
                  Test how your configured rules evaluate real attendance punches and compute payroll deductions for any central employee.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-5 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Central Employee
                  </label>
                  <select
                    data-testid="sim-employee-select"
                    value={simEmployee.id}
                    onChange={(e) => setSimEmployeeId(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  >
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.fullName} ({e.id} · {e.branch})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Test Punch-In
                  </label>
                  <input
                    type="time"
                    data-testid="sim-punch-in"
                    value={simPunchIn}
                    onChange={(e) => setSimPunchIn(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Test Punch-Out
                  </label>
                  <input
                    type="time"
                    data-testid="sim-punch-out"
                    value={simPunchOut}
                    onChange={(e) => setSimPunchOut(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    Break (m) / Prior Lates
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="number"
                      min="0"
                      value={simBreakMins}
                      onChange={(e) => setSimBreakMins(Number(e.target.value) || 0)}
                      className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                    <input
                      type="number"
                      min="0"
                      value={simMonthlyLates}
                      onChange={(e) => setSimMonthlyLates(Number(e.target.value) || 0)}
                      className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Evaluated Day Metrics
                    </h4>
                    <span className="text-xs font-semibold text-[#2563EB]">
                      {simLocationProfile
                        ? `${simLocationProfile.locationType} (${simLocationProfile.startTime}–${simLocationProfile.endTime})`
                        : simEvaluation.shift.name}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-lg bg-slate-50">
                      <div className="text-slate-500">Computed Status</div>
                      <div className="font-bold text-slate-900 uppercase mt-0.5" data-testid="sim-computed-status">
                        {simEvaluation.metrics.computedStatus}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50">
                      <div className="text-slate-500">Effective Hours</div>
                      <div className="font-bold text-slate-900 mt-0.5">
                        {simEvaluation.metrics.effectiveHours} hrs
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50">
                      <div className="text-slate-500">Late Arrival</div>
                      <div className="font-bold text-amber-700 mt-0.5" data-testid="sim-late-mins">
                        {simEvaluation.metrics.lateMinutes} mins
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50">
                      <div className="text-slate-500">Early Exit</div>
                      <div className="font-bold text-rose-700 mt-0.5" data-testid="sim-early-mins">
                        {simEvaluation.metrics.earlyExitMinutes} mins
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50">
                      <div className="text-slate-500">Overtime</div>
                      <div className="font-bold text-emerald-700 mt-0.5">
                        {simEvaluation.metrics.overtimeHours} hrs ({simEvaluation.metrics.overtimeMultiplierUsed}x)
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-50">
                      <div className="text-slate-500">Break Exceeded</div>
                      <div className="font-bold text-slate-900 mt-0.5">
                        {simEvaluation.metrics.breakExceededMinutes || 0} mins
                      </div>
                    </div>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Current Recorded Attendance Payroll Impact ({simEmployee.id})
                  </h4>
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-600">
                        Late Punches ({simEvaluation.monthlyDeductions.lateCount})
                      </span>
                      <span className="font-semibold text-slate-900">
                        ₹{simEvaluation.monthlyDeductions.lateDeductionAmount.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-600">
                        Early Exits ({simEvaluation.monthlyDeductions.earlyExitCount})
                      </span>
                      <span className="font-semibold text-slate-900">
                        ₹{simEvaluation.monthlyDeductions.earlyDeductionAmount.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-600">
                        Half Days ({simEvaluation.monthlyDeductions.halfDayCount}) &amp; Absents ({simEvaluation.monthlyDeductions.absentCount})
                      </span>
                      <span className="font-semibold text-slate-900">
                        ₹{(simEvaluation.monthlyDeductions.halfDayDeductionAmount + simEvaluation.monthlyDeductions.absentDeductionAmount).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100">
                      <span className="text-slate-600">
                        Missing Punches ({simEvaluation.monthlyDeductions.missingPunchCount})
                      </span>
                      <span className="font-semibold text-slate-900">
                        ₹{simEvaluation.monthlyDeductions.missingPunchDeductionAmount.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex justify-between py-1.5 font-bold text-slate-900">
                      <span>Total Rule-Driven Deduction</span>
                      <span className="text-rose-600" data-testid="sim-total-deduction">
                        ₹{simEvaluation.monthlyDeductions.totalAttendanceDeduction.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 text-emerald-700 font-semibold">
                      <span>Overtime Pay ({simEvaluation.monthlyDeductions.overtimeHoursTotal}h)</span>
                      <span>+₹{simEvaluation.monthlyDeductions.overtimePayAmount.toLocaleString('en-IN')}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer audit strip */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <div className="flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            Last updated by <span className="font-medium text-slate-700">{attendanceRules.updatedBy}</span> on{' '}
            {new Date(attendanceRules.updatedAt).toLocaleString()}
          </div>
          <div>Persistence: Frontend HRMSContext + localStorage ({`zkc_hrms_attendance_rules_v1`})</div>
        </div>
      </div>
    </div>
  );
};
