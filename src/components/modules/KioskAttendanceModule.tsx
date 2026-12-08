import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { mapUserRoleToRoleLabel } from '../../utils/rbacConfig';
import { AccessDeniedView } from './RoleDashboardView';
import {
  PunchActionType,
  formatTimeDisplay12h,
  getApplicableShift,
} from '../../utils/attendanceEngine';
import {
  FaceDetectionResult,
  compareFaceDescriptors,
  detectFaceFromVideo,
  evaluateLivenessFrames,
  resolveEmployeeFaceTemplate,
} from '../../utils/faceVerification';
import { AttendanceRecord, BranchLocation, Employee } from '../../types/hrms';
import { DEFAULT_PRIMARY_BRANCH_ID, getActiveCanonicalBranches } from '../../utils/branchMaster';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Coffee,
  CornerUpRight,
  KeyRound,
  MonitorCheck,
  Plus,
  Power,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';

interface KioskConfirmation {
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  department: string;
  avatarUrl: string;
  shiftName: string;
  actionType: PunchActionType;
  actionLabel: string;
  punchTimeDisplay: string;
  methodLabel: string;
  attendanceStatus: string;
}

export const KioskAttendanceModule: React.FC = () => {
  const {
    employees,
    attendance,
    shifts,
    shiftAssignments,
    kioskDevices,
    branches,
    timeAttendanceAudits,
    performAttendanceAction,
    registerKioskDevice,
    toggleKioskDeviceStatus,
    updateKioskDeviceSettings,
    setActiveModule,
  } = useHRMS();

  const {
    can,
    dataScope,
    currentEmployee,
    scopedEmployees,
    isEmployeeInScope,
    effectiveRole,
  } = useRbac();

  const [activeTab, setActiveTab] = useState<'terminal' | 'security'>('terminal');
  const [selectedDeviceId, setSelectedDeviceId] = useState(kioskDevices[0]?.id || '');
  const [lookupInput, setLookupInput] = useState('');
  const [selectedEmpId, setSelectedEmpId] = useState(
    currentEmployee?.id || employees.find((e) => e.id === 'EMP-1008')?.id || employees[0]?.id || ''
  );
  const [pinInput, setPinInput] = useState('');
  const [qrIdentifiedId, setQrIdentifiedId] = useState<string | null>(null);
  const [kioskError, setKioskError] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<KioskConfirmation | null>(null);

  // Face Verification Modal for Check In / Check Out
  const [faceModalAction, setFaceModalAction] = useState<'check_in' | 'check_out' | null>(null);

  // Authorized Manual Verification Modal
  const [manualModalAction, setManualModalAction] = useState<PunchActionType | null>(null);
  const [manualStaffName, setManualStaffName] = useState('Front Desk Supervisor');
  const [manualStaffPin, setManualStaffPin] = useState('');
  const [manualReason, setManualReason] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  // Approved Leave Override Confirmation
  const [overridePrompt, setOverridePrompt] = useState<{
    action: PunchActionType;
    warning: string;
    method: AttendanceRecord['method'];
    selfieUrl?: string;
    biometricScore?: number;
  } | null>(null);

  // New Kiosk Device Modal
  const [isAddDeviceOpen, setIsAddDeviceOpen] = useState(false);
  const [devCode, setDevCode] = useState('ZKC-KIO-JDV-02');
  const [devName, setDevName] = useState('');
  const [devLocation, setDevLocation] = useState('');
  const [devBranch, setDevBranch] = useState<BranchLocation>(DEFAULT_PRIMARY_BRANCH_ID);
  const [devPin, setDevPin] = useState(true);
  const [devSelfie, setDevSelfie] = useState(true);

  const canManageKiosk = can('kiosk_attendance', 'manage') || can('kiosk_attendance', 'edit');
  const canPunchKiosk =
    can('attendance', 'create') || can('kiosk_attendance', 'create') || can('kiosk_attendance', 'manage');
  const isHRAdmin = canManageKiosk;

  const baseEmployees = useMemo(
    () => (dataScope === 'self' || dataScope === 'team' ? scopedEmployees : employees),
    [dataScope, scopedEmployees, employees]
  );

  const selectedDevice = kioskDevices.find((d) => d.id === selectedDeviceId) || kioskDevices[0];
  const selectedEmp = baseEmployees.find((e) => e.id === selectedEmpId) || baseEmployees[0];
  const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);

  const matchingEmployees = useMemo(() => {
    if (!lookupInput.trim()) return baseEmployees;
    const q = lookupInput.trim().toLowerCase().replace(/^qr:/, '');
    return baseEmployees.filter(
      (e) =>
        e.id.toLowerCase().includes(q) ||
        e.employeeCode.toLowerCase().includes(q) ||
        e.fullName.toLowerCase().includes(q) ||
        e.department.toLowerCase().includes(q)
    );
  }, [baseEmployees, lookupInput]);

  const handleSelectEmployee = (empId: string, fromQr = false) => {
    setSelectedEmpId(empId);
    setKioskError(null);
    if (confirmation?.employeeId !== empId) {
      setConfirmation(null);
    }
    setQrIdentifiedId(fromQr ? empId : null);
  };

  const executeKioskPunch = (
    action: PunchActionType,
    options: {
      method: AttendanceRecord['method'];
      selfieUrl?: string;
      biometricScore?: number;
      authorizedOverride?: boolean;
      overrideReason?: string;
    }
  ): { success: boolean; error?: string; punchTimeDisplay?: string } => {
    if (!canPunchKiosk) {
      return { success: false, error: 'You do not have permission to record kiosk attendance punches.' };
    }
    if (!selectedEmp || !selectedDevice) {
      return { success: false, error: 'Terminal or employee not selected.' };
    }
    setKioskError(null);

    const res = performAttendanceAction(selectedEmp.id, action, {
      date: todayStr,
      method: options.method,
      kioskDeviceId: selectedDevice.id,
      pin: pinInput,
      selfieUrl: options.selfieUrl || selectedEmp.avatarUrl,
      biometricScore: options.biometricScore,
      location: `${selectedDevice.name} (${selectedDevice.location})`,
      authorizedOverride: options.authorizedOverride,
      overrideReason: options.overrideReason,
    });

    if (!res.success) {
      if (res.requiresOverride) {
        setOverridePrompt({
          action,
          warning: res.warning || res.error || 'Approved leave conflict detected.',
          method: options.method,
          selfieUrl: options.selfieUrl,
          biometricScore: options.biometricScore,
        });
        return { success: false, error: res.warning || res.error };
      }
      const errMsg = res.error || 'Kiosk punch rejected.';
      setKioskError(errMsg);
      return { success: false, error: errMsg };
    }

    const shift = getApplicableShift(
      selectedEmp.id,
      todayStr,
      employees,
      shifts,
      shiftAssignments
    );
    const rec = res.record;
    const rawTime =
      action === 'check_in'
        ? rec?.punchIn
        : action === 'break_start'
        ? rec?.breakStart
        : action === 'break_end'
        ? rec?.breakEnd
        : rec?.punchOut;

    const punchTimeDisplay = formatTimeDisplay12h(
      rawTime || new Date().toTimeString().split(' ')[0]
    );

    const actionLabels: Record<PunchActionType, string> = {
      check_in: 'Check In Successful',
      break_start: 'Break Started',
      break_end: 'Break Ended',
      check_out: 'Check Out Successful',
    };

    const methodLabel =
      options.method === 'face'
        ? 'Face'
        : options.method === 'manual'
        ? 'Manual'
        : 'Biometric';

    setConfirmation({
      employeeId: selectedEmp.id,
      employeeName: selectedEmp.fullName,
      employeeCode: selectedEmp.employeeCode,
      department: selectedEmp.department,
      avatarUrl: options.selfieUrl || selectedEmp.avatarUrl,
      shiftName: shift.name,
      actionType: action,
      actionLabel: actionLabels[action],
      punchTimeDisplay,
      methodLabel,
      attendanceStatus: (rec?.status || 'present').replace('_', ' ').toUpperCase(),
    });
    setPinInput('');
    setOverridePrompt(null);
    return { success: true, punchTimeDisplay };
  };

  // Primary Check In / Check Out click → enforces Face Verification modal
  const handlePrimaryPunchClick = (action: 'check_in' | 'check_out') => {
    if (!canPunchKiosk) {
      setKioskError('Your role is not authorized to record attendance punches.');
      return;
    }
    setKioskError(null);
    if (!selectedDevice || selectedDevice.status !== 'Active') {
      setKioskError(
        `Selected terminal "${selectedDevice?.name || 'Unknown'}" is DISABLED. Select an active terminal.`
      );
      return;
    }
    setFaceModalAction(action);
  };

  // Break Start / Break End click
  const handleBreakActionClick = (action: 'break_start' | 'break_end') => {
    if (!canPunchKiosk) {
      setKioskError('Your role is not authorized to record break punches.');
      return;
    }
    setKioskError(null);
    if (!selectedDevice || selectedDevice.status !== 'Active') {
      setKioskError(
        `Selected terminal "${selectedDevice?.name || 'Unknown'}" is DISABLED. Select an active terminal.`
      );
      return;
    }
    if (selectedDevice.requirePin && !pinInput.trim()) {
      setKioskError(
        `Terminal ${selectedDevice.deviceCode} requires a 4-digit Employee PIN before punching.`
      );
      return;
    }
    executeKioskPunch(action, { method: 'kiosk' });
  };

  const handleSimulateQRScan = (empId: string) => {
    const target = employees.find((e) => e.id === empId);
    if (!target) return;
    setLookupInput(`QR:${target.employeeCode}`);
    handleSelectEmployee(target.id, true);
  };

  const handleManualConfirmSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualModalAction) return;
    if (!manualStaffName.trim()) {
      setManualError('Enter authorizing staff / admin name.');
      return;
    }
    if (manualStaffPin.trim().length < 4) {
      setManualError('Enter a valid 4-digit staff confirmation PIN.');
      return;
    }
    if (!manualReason.trim()) {
      setManualError('Enter reason for manual verification.');
      return;
    }

    const res = executeKioskPunch(manualModalAction, {
      method: 'manual',
      authorizedOverride: true,
      overrideReason: `Authorized by ${manualStaffName.trim()}: ${manualReason.trim()}`,
    });
    if (res.success) {
      setManualModalAction(null);
      setManualStaffPin('');
      setManualReason('');
      setManualError(null);
    } else {
      setManualError(res.error || 'Manual verification punch failed.');
    }
  };

  const handleRegisterDevice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!devName.trim() || !devCode.trim()) return;
    registerKioskDevice({
      deviceCode: devCode.trim(),
      name: devName.trim(),
      location: devLocation.trim() || 'Regional Branch Reception',
      branch: devBranch,
      status: 'Active',
      requirePin: devPin,
      requireSelfie: devSelfie,
      pinCodeLength: 4,
    });
    setDevName('');
    setDevLocation('');
    setIsAddDeviceOpen(false);
  };

  // Recent Kiosk & Biometric Punches simplified rows
  const recentPunchRows = useMemo(() => {
    const list: Array<{
      key: string;
      employeeName: string;
      employeeCode: string;
      avatarUrl: string;
      timeDisplay: string;
      action: 'Check In' | 'Check Out';
      method: 'Face' | 'QR' | 'Manual' | 'Biometric';
      status: string;
    }> = [];

    const recs = attendance
      .filter(
        (a) =>
          Boolean(a.punchIn) &&
          (dataScope === 'all' ||
            dataScope === 'hr_company' ||
            dataScope === 'limited' ||
            isEmployeeInScope(a.employeeId, a.employeeName))
      )
      .sort((a, b) => {
        const d = b.date.localeCompare(a.date);
        if (d !== 0) return d;
        return (b.punchOut || b.punchIn || '').localeCompare(a.punchOut || a.punchIn || '');
      });

    for (const rec of recs) {
      const emp = employees.find((e) => e.id === rec.employeeId);
      const avatar = rec.selfieUrl || emp?.avatarUrl || '';
      const code = emp?.employeeCode || rec.employeeId;

      if (rec.punchOut) {
        const m: 'Face' | 'QR' | 'Manual' | 'Biometric' =
          rec.checkOutMethod === 'Face Verification' || rec.method === 'face' || rec.method === 'selfie'
            ? 'Face'
            : rec.method === 'qr'
            ? 'QR'
            : rec.method === 'kiosk'
            ? 'Biometric'
            : 'Manual';
        list.push({
          key: `${rec.id}-out`,
          employeeName: rec.employeeName,
          employeeCode: code,
          avatarUrl: avatar,
          timeDisplay: formatTimeDisplay12h(rec.punchOut),
          action: 'Check Out',
          method: m,
          status: 'Verified',
        });
      }
      if (rec.punchIn) {
        const m: 'Face' | 'QR' | 'Manual' | 'Biometric' =
          rec.checkInMethod === 'Face Verification' || rec.method === 'face' || rec.method === 'selfie'
            ? 'Face'
            : rec.method === 'qr'
            ? 'QR'
            : rec.method === 'kiosk'
            ? 'Biometric'
            : 'Manual';
        list.push({
          key: `${rec.id}-in`,
          employeeName: rec.employeeName,
          employeeCode: code,
          avatarUrl: avatar,
          timeDisplay: formatTimeDisplay12h(rec.punchIn),
          action: 'Check In',
          method: m,
          status: 'Verified',
        });
      }
      if (list.length >= 8) break;
    }

    return list.slice(0, 8);
  }, [attendance, employees]);

  const kioskAudits = timeAttendanceAudits.filter(
    (a) =>
      (a.action === 'Kiosk Punch' || a.action === 'Kiosk Security') &&
      (dataScope === 'all' ||
        dataScope === 'hr_company' ||
        dataScope === 'limited' ||
        isEmployeeInScope(a.employeeId, a.employeeName))
  );

  const selectedConfirmedForCurrent = Boolean(
    selectedEmp && confirmation && confirmation.employeeId === selectedEmp.id
  );
  const selectedTodayRec = selectedEmp
    ? attendance.find((a) => a.employeeId === selectedEmp.id && a.date === todayStr)
    : undefined;

  if (!can('kiosk_attendance', 'view') && !can('attendance', 'view')) {
    return (
      <AccessDeniedView
        attemptedPath="/kiosk-attendance"
        userRoleLabel={mapUserRoleToRoleLabel(effectiveRole)}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Compact Header & Tabs */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-5 py-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <MonitorCheck className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            Front Desk Attendance Kiosk
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Shared QR, PIN &amp; 1:1 Face Verification Terminal
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('terminal')}
            className={`px-3.5 py-2 rounded-lg font-medium transition-colors whitespace-nowrap ${
              activeTab === 'terminal'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            Live Kiosk Terminal
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('security')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-medium transition-colors whitespace-nowrap ${
              activeTab === 'security'
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Kiosk Security &amp; Devices ({kioskDevices.length})
          </button>
        </div>
      </div>

      {activeTab === 'terminal' ? (
        <div className="space-y-5">
          {/* Existing Dark Navy Kiosk Panel — Refined & Tightened */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 text-white shadow-md space-y-5">
            {/* Terminal Device Bar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-800">
              <div>
                <div className="flex items-center gap-2 text-xs font-mono">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      selectedDevice?.status === 'Active' ? 'bg-emerald-400' : 'bg-rose-400'
                    }`}
                  />
                  <span className="text-emerald-400 font-medium">
                    {selectedDevice?.deviceCode || 'KIOSK'} ·{' '}
                    {selectedDevice?.status.toUpperCase()}
                  </span>
                </div>
                <h3 className="text-base font-semibold mt-0.5 text-white">
                  {selectedDevice?.name || 'Select Kiosk Terminal'}
                </h3>
                <p className="text-xs text-slate-400">{selectedDevice?.location}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="text-slate-400 font-medium">Terminal:</label>
                <select
                  value={selectedDeviceId}
                  onChange={(e) => {
                    setSelectedDeviceId(e.target.value);
                    setKioskError(null);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white font-medium"
                >
                  {kioskDevices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.deviceCode} — {d.name} ({d.status})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {kioskError && (
              <div className="p-3 rounded-lg bg-rose-950/70 border border-rose-700 text-rose-200 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{kioskError}</span>
              </div>
            )}

            {/* Main Kiosk Grid: Left Employee Cards + Right Profile & Punch Controls */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
              {/* LEFT: QR/ID Search, PIN, & Smaller Clean Employee Selection Cards */}
              <div className="lg:col-span-2 space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="text"
                      value={lookupInput}
                      onChange={(e) => {
                        setLookupInput(e.target.value);
                        const q = e.target.value.trim().toLowerCase().replace(/^qr:/, '');
                        const exact = baseEmployees.find(
                          (emp) =>
                            emp.employeeCode.toLowerCase() === q || emp.id.toLowerCase() === q
                        );
                        if (exact) {
                          handleSelectEmployee(
                            exact.id,
                            e.target.value.trim().toLowerCase().startsWith('qr:')
                          );
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && matchingEmployees.length > 0) {
                          e.preventDefault();
                          handleSelectEmployee(
                            matchingEmployees[0].id,
                            lookupInput.trim().toLowerCase().startsWith('qr:')
                          );
                        }
                      }}
                      placeholder="Scan QR, enter Employee ID or name..."
                      className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-400 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                  <div className="relative">
                    <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="password"
                      maxLength={4}
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value)}
                      placeholder={
                        selectedDevice?.requirePin
                          ? `4-Digit PIN (Break / Fallback · e.g. ${
                              selectedEmp?.employeeCode.replace(/\D/g, '').slice(-4) || '1234'
                            })`
                          : 'Optional 4-Digit PIN'
                      }
                      className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-400 font-mono focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                {/* Compact Employee Selection Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {matchingEmployees.slice(0, 8).map((emp) => {
                    const isSelected = emp.id === selectedEmpId;
                    return (
                      <button
                        key={emp.id}
                        type="button"
                        onClick={() => handleSelectEmployee(emp.id, false)}
                        className={`text-left p-2.5 rounded-lg border transition-colors flex items-center gap-2.5 ${
                          isSelected
                            ? 'bg-blue-600/20 border-blue-500'
                            : 'bg-slate-800/70 border-slate-700/80 hover:bg-slate-800 hover:border-slate-600'
                        }`}
                      >
                        <img
                          src={emp.avatarUrl}
                          alt={emp.fullName}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-md object-cover border border-slate-600 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-medium text-white truncate">
                            {emp.fullName}
                          </div>
                          <div className="text-[11px] font-mono text-slate-400 truncate">
                            {emp.employeeCode}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* RIGHT: Selected Employee Profile + Face-Verified Punch Controls */}
              {selectedEmp && (
                <div className="bg-slate-800/80 p-4 rounded-xl border border-slate-700 space-y-3.5">
                  <div className="flex items-center gap-3">
                    <img
                      src={selectedEmp.avatarUrl}
                      alt={selectedEmp.fullName}
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 rounded-xl object-cover border border-slate-600 shrink-0"
                    />
                    <div className="min-w-0">
                      <h4 className="font-semibold text-sm text-white truncate">
                        {selectedEmp.fullName}
                      </h4>
                      <div className="text-xs font-mono text-blue-400">
                        {selectedEmp.employeeCode}
                      </div>
                      <div className="text-[11px] text-slate-300 truncate">
                        {selectedEmp.department}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {
                          getApplicableShift(
                            selectedEmp.id,
                            todayStr,
                            employees,
                            shifts,
                            shiftAssignments
                          ).startTime
                        }{' '}
                        –{' '}
                        {
                          getApplicableShift(
                            selectedEmp.id,
                            todayStr,
                            employees,
                            shifts,
                            shiftAssignments
                          ).endTime
                        }
                      </div>
                    </div>
                  </div>

                  {/* Verification & Punch Status Banner */}
                  {selectedConfirmedForCurrent && confirmation ? (
                    <div className="p-2.5 rounded-lg bg-emerald-950/60 border border-emerald-600/60 space-y-0.5 text-xs">
                      <div className="font-semibold text-emerald-300">
                        ✓ Identity Verified
                      </div>
                      <div className="text-[11px] text-emerald-200 font-mono">
                        {confirmation.actionLabel} — {confirmation.punchTimeDisplay}
                      </div>
                    </div>
                  ) : (
                    <div className="px-3 py-2 rounded-lg bg-slate-900/70 border border-slate-700/80 text-[11px] text-slate-300 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5">
                        <UserCheck className="w-3.5 h-3.5 text-blue-400" />
                        {qrIdentifiedId === selectedEmp.id
                          ? 'QR Identified · Ready for Face Verification'
                          : 'Ready for Face Verification'}
                      </span>
                      {selectedTodayRec?.punchIn && (
                        <span className="font-mono text-emerald-400 shrink-0">
                          {selectedTodayRec.punchOut ? 'Out' : 'In'}{' '}
                          {formatTimeDisplay12h(
                            selectedTodayRec.punchOut || selectedTodayRec.punchIn
                          )}
                        </span>
                      )}
                    </div>
                  )}

                  {/* QR Alternative Button */}
                  <button
                    type="button"
                    onClick={() => handleSimulateQRScan(selectedEmp.id)}
                    className="w-full py-1.5 px-3 rounded-lg bg-slate-900 border border-slate-700 text-slate-300 hover:text-white text-xs font-mono flex items-center justify-center gap-2 transition-colors"
                  >
                    <QrCode className="w-3.5 h-3.5 text-blue-400" />
                    Scan QR Badge ({selectedEmp.employeeCode})
                  </button>

                  {/* Check In / Check Out (Primary Touchscreen Buttons — Triggers Face Verification) */}
                  {canPunchKiosk && (
                    <>
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => handlePrimaryPunchClick('check_in')}
                          className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold transition-colors"
                        >
                          <Check className="w-4 h-4" />
                          Check In
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePrimaryPunchClick('check_out')}
                          className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-lg bg-slate-700 hover:bg-slate-600 text-white font-semibold border border-slate-600 transition-colors"
                        >
                          <CornerUpRight className="w-4 h-4" />
                          Check Out
                        </button>
                      </div>

                      {/* Break Start / Break End Controls */}
                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() => handleBreakActionClick('break_start')}
                          className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-slate-900/80 hover:bg-slate-900 border border-slate-700 text-slate-200 font-medium transition-colors"
                        >
                          <Coffee className="w-3.5 h-3.5 text-slate-400" />
                          Break Start
                        </button>
                        <button
                          type="button"
                          onClick={() => handleBreakActionClick('break_end')}
                          className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-slate-900/80 hover:bg-slate-900 border border-slate-700 text-slate-200 font-medium transition-colors"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-slate-400" />
                          Break End
                        </button>
                      </div>

                      {/* Secondary Authorized Manual Fallback Link */}
                      {canManageKiosk && (
                        <div className="pt-1 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setManualError(null);
                              setManualModalAction(
                                selectedTodayRec?.punchIn && !selectedTodayRec?.punchOut
                                  ? 'check_out'
                                  : 'check_in'
                              );
                            }}
                            className="text-[11px] text-slate-400 hover:text-slate-200 underline underline-offset-2"
                          >
                            Authorized Manual Verification
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Recent Kiosk & Biometric Punches — Compact Rows */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                Recent Kiosk &amp; Biometric Punches
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {recentPunchRows.length} recent
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                    <th className="py-2.5 px-4 font-semibold">Employee</th>
                    <th className="py-2.5 px-4 font-semibold">Time</th>
                    <th className="py-2.5 px-4 font-semibold">Action</th>
                    <th className="py-2.5 px-4 font-semibold">Verification Method</th>
                    <th className="py-2.5 px-4 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {recentPunchRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-6 text-center text-slate-500 dark:text-slate-400">
                        No recent punches recorded.
                      </td>
                    </tr>
                  ) : (
                    recentPunchRows.map((row) => (
                      <tr
                        key={row.key}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2.5">
                            {row.avatarUrl && (
                              <img
                                src={row.avatarUrl}
                                alt={row.employeeName}
                                referrerPolicy="no-referrer"
                                className="w-7 h-7 rounded-md object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                              />
                            )}
                            <div>
                              <div className="font-medium text-slate-900 dark:text-white">
                                {row.employeeName}
                              </div>
                              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                {row.employeeCode}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          {row.timeDisplay}
                        </td>
                        <td className="py-2.5 px-4 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          {row.action}
                        </td>
                        <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300 font-medium whitespace-nowrap">
                          {row.method}
                        </td>
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                            <Check className="w-3.5 h-3.5" />
                            {row.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        /* TAB 2: KIOSK SECURITY & DEVICES */
        <div className="space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Authorized Kiosk Devices
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Manage registered kiosks, PIN policies, and active terminal access.
                </p>
              </div>
              {isHRAdmin && (
                <button
                  type="button"
                  onClick={() => setIsAddDeviceOpen(true)}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium whitespace-nowrap self-start sm:self-auto"
                >
                  <Plus className="w-4 h-4" />
                  Register Kiosk Device
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              {kioskDevices.map((dev) => (
                <div
                  key={dev.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-[11px] font-medium text-blue-600 dark:text-blue-400">
                        {dev.deviceCode} · {dev.branch.toUpperCase()}
                      </div>
                      <h4 className="font-semibold text-sm text-slate-900 dark:text-white mt-0.5">
                        {dev.name}
                      </h4>
                      <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                        {dev.location}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                        dev.status === 'Active'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                      }`}
                    >
                      {dev.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={!isHRAdmin}
                      onClick={() =>
                        updateKioskDeviceSettings(dev.id, { requirePin: !dev.requirePin })
                      }
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium ${
                        dev.requirePin
                          ? 'bg-blue-50 border-blue-200 text-blue-700 dark:bg-blue-950/50 dark:border-blue-800 dark:text-blue-300'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      PIN: {dev.requirePin ? 'Required' : 'Off'}
                    </button>
                    <button
                      type="button"
                      disabled={!isHRAdmin}
                      onClick={() =>
                        updateKioskDeviceSettings(dev.id, { requireSelfie: !dev.requireSelfie })
                      }
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium ${
                        dev.requireSelfie
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/50 dark:border-emerald-800 dark:text-emerald-300'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-500'
                      }`}
                    >
                      Face Verification: {dev.requireSelfie ? 'Required' : 'Off'}
                    </button>
                    {isHRAdmin && (
                      <button
                        type="button"
                        onClick={() => toggleKioskDeviceStatus(dev.id)}
                        className={`ml-auto flex items-center gap-1 px-2.5 py-1 rounded-lg font-medium text-[11px] ${
                          dev.status === 'Active'
                            ? 'bg-rose-600 hover:bg-rose-500 text-white'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        }`}
                      >
                        <Power className="w-3 h-3" />
                        {dev.status === 'Active' ? 'Disable' : 'Enable'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                Kiosk Security &amp; Punch Audit Log
              </h4>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                    <th className="p-3 font-semibold">Timestamp</th>
                    <th className="p-3 font-semibold">Event</th>
                    <th className="p-3 font-semibold">Employee</th>
                    <th className="p-3 font-semibold">Outcome</th>
                    <th className="p-3 font-semibold">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {kioskAudits.map((aud) => (
                    <tr key={aud.id}>
                      <td className="p-3 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {aud.date} · {aud.time}
                      </td>
                      <td className="p-3 font-medium text-blue-600 dark:text-blue-400">
                        {aud.action}
                      </td>
                      <td className="p-3 text-slate-900 dark:text-white">{aud.employeeName}</td>
                      <td className="p-3 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                        {aud.newValue}
                      </td>
                      <td className="p-3 text-slate-600 dark:text-slate-300">{aud.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* DIRECT 1:1 FACE VERIFICATION MODAL FOR CHECK IN / CHECK OUT */}
      {selectedEmp && faceModalAction && (
        <KioskFaceVerifyModal
          isOpen={Boolean(faceModalAction)}
          action={faceModalAction}
          employee={selectedEmp}
          onClose={() => setFaceModalAction(null)}
          onVerifiedPunch={(snapshotUrl, matchScore) =>
            executeKioskPunch(faceModalAction, {
              method: 'face',
              selfieUrl: snapshotUrl,
              biometricScore: matchScore,
            })
          }
          onRequestManualFallback={() => {
            const action = faceModalAction;
            setFaceModalAction(null);
            setManualError(null);
            setManualModalAction(action);
          }}
        />
      )}

      {/* AUTHORIZED MANUAL VERIFICATION MODAL */}
      {manualModalAction && selectedEmp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md shadow-xl text-xs overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                  Authorized Manual Verification
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {selectedEmp.fullName} ({selectedEmp.employeeCode}) ·{' '}
                  {manualModalAction === 'check_out' ? 'Check Out' : 'Check In'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManualModalAction(null)}
                aria-label="Close modal"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleManualConfirmSubmit} className="p-5 space-y-3.5">
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Authorizing Staff / Admin Name
                </label>
                <input
                  type="text"
                  required
                  value={manualStaffName}
                  onChange={(e) => setManualStaffName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Staff Authorization PIN
                </label>
                <input
                  type="password"
                  required
                  maxLength={6}
                  value={manualStaffPin}
                  onChange={(e) => {
                    setManualStaffPin(e.target.value);
                    setManualError(null);
                  }}
                  placeholder="Enter 4-digit staff confirmation PIN"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Reason
                </label>
                <input
                  type="text"
                  required
                  value={manualReason}
                  onChange={(e) => {
                    setManualReason(e.target.value);
                    setManualError(null);
                  }}
                  placeholder="e.g., Verified in person by reception supervisor"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              {manualError && (
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300">
                  {manualError}
                </div>
              )}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setManualModalAction(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium"
                >
                  Confirm &amp; Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Override Modal for Approved Leave Conflict */}
      {overridePrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-5 shadow-xl space-y-4 text-xs">
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400 font-semibold text-sm">
              <AlertTriangle className="w-5 h-5" />
              Kiosk Punch Blocked — Approved Leave
            </div>
            <p className="text-slate-600 dark:text-slate-300">{overridePrompt.warning}</p>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setOverridePrompt(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  executeKioskPunch(overridePrompt.action, {
                    method: overridePrompt.method,
                    selfieUrl: overridePrompt.selfieUrl,
                    biometricScore: overridePrompt.biometricScore,
                    authorizedOverride: true,
                    overrideReason: 'Front Desk Supervisor Kiosk Override',
                  })
                }
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium"
              >
                Supervisor Override &amp; Punch
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Register Kiosk Device Modal */}
      {isAddDeviceOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-5 shadow-xl text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                Register Authorized Kiosk Terminal
              </h4>
              <button type="button" onClick={() => setIsAddDeviceOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleRegisterDevice} className="space-y-3">
              <input
                type="text"
                required
                value={devCode}
                onChange={(e) => setDevCode(e.target.value)}
                placeholder="Device Code (e.g. ZKC-KIO-DEL-01)"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
              />
              <input
                type="text"
                required
                value={devName}
                onChange={(e) => setDevName(e.target.value)}
                placeholder="Terminal Name (e.g. Lightcircle Jaidev Vihar Reception)"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <input
                type="text"
                required
                value={devLocation}
                onChange={(e) => setDevLocation(e.target.value)}
                placeholder="Physical Location"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <select
                value={devBranch}
                onChange={(e) => setDevBranch(e.target.value as BranchLocation)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                {getActiveCanonicalBranches(branches).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={devPin}
                    onChange={(e) => setDevPin(e.target.checked)}
                  />
                  Require 4-digit PIN
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={devSelfie}
                    onChange={(e) => setDevSelfie(e.target.checked)}
                  />
                  Require Face Verification
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddDeviceOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium"
                >
                  Register Terminal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * Direct Check-In / Check-Out 1:1 Face Verification Modal
 * Compares live camera face with registered Employee Directory face data
 * Automatically completes Check In or Check Out on match
 * ============================================================================ */
interface KioskFaceVerifyModalProps {
  isOpen: boolean;
  action: 'check_in' | 'check_out';
  employee: Employee;
  onClose: () => void;
  onVerifiedPunch: (
    snapshotUrl: string,
    matchScore: number
  ) => { success: boolean; error?: string; punchTimeDisplay?: string };
  onRequestManualFallback: () => void;
}

type FacePhase =
  | 'initializing'
  | 'camera_error'
  | 'not_registered'
  | 'scanning'
  | 'verified'
  | 'failed';

const KioskFaceVerifyModal: React.FC<KioskFaceVerifyModalProps> = ({
  isOpen,
  action,
  employee,
  onClose,
  onVerifiedPunch,
  onRequestManualFallback,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const frameBufferRef = useRef<FaceDetectionResult[]>([]);

  const [phase, setPhase] = useState<FacePhase>('initializing');
  const [statusMessage, setStatusMessage] = useState('Verifying identity...');
  const [failureReason, setFailureReason] = useState<string | null>(null);
  const [faceDetected, setFaceDetected] = useState(false);
  const [livenessPct, setLivenessPct] = useState(0);
  const [recordedTime, setRecordedTime] = useState<string | null>(null);

  const registeredTemplate = useMemo(
    () => resolveEmployeeFaceTemplate(employee),
    [employee]
  );

  const stopScan = () => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
  };

  const stopCamera = () => {
    stopScan();
    frameBufferRef.current = [];
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const startCameraVerification = async () => {
    stopScan();
    frameBufferRef.current = [];
    setFailureReason(null);
    setRecordedTime(null);
    setFaceDetected(false);
    setLivenessPct(0);

    if (!registeredTemplate) {
      setPhase('not_registered');
      return;
    }

    setPhase('initializing');
    setStatusMessage('Opening camera...');

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera access is not supported in this browser.');
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      setPhase('scanning');
      setStatusMessage('Verifying identity...');
      runDetectionLoop();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to access camera.';
      setFailureReason(
        msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('notallowed')
          ? 'Camera permission denied. Allow camera access or use authorized manual verification.'
          : `${msg} Use authorized manual verification instead.`
      );
      setPhase('camera_error');
    }
  };

  const runDetectionLoop = () => {
    stopScan();
    let misses = 0;
    let busy = false;

    scanTimerRef.current = window.setInterval(async () => {
      if (busy || !videoRef.current) return;
      busy = true;
      try {
        const detection = await detectFaceFromVideo(videoRef.current);
        if (detection.detected) {
          misses = 0;
          setFaceDetected(true);
          frameBufferRef.current = [...frameBufferRef.current.slice(-4), detection];
          const count = frameBufferRef.current.length;
          setLivenessPct(Math.min(100, Math.round((count / 4) * 100)));
          setStatusMessage('Verifying identity...');

          if (count >= 4) {
            stopScan();
            await verifyAndCompletePunch(frameBufferRef.current);
          }
        } else {
          frameBufferRef.current = [];
          misses += 1;
          setFaceDetected(false);
          setLivenessPct(0);
          setStatusMessage('Verifying identity...');

          if (misses >= 15) {
            stopScan();
            setFailureReason('Please try again or use authorized manual verification.');
            setPhase('failed');
          }
        }
      } finally {
        busy = false;
      }
    }, 350);
  };

  const verifyAndCompletePunch = async (frames?: FaceDetectionResult[]) => {
    if (!videoRef.current || !registeredTemplate) return;
    stopScan();
    setStatusMessage('Verifying identity...');

    const latest = await detectFaceFromVideo(videoRef.current);
    if (!latest.detected || !latest.descriptor || !latest.snapshotDataUrl) {
      setFailureReason('Please try again or use authorized manual verification.');
      setPhase('failed');
      return;
    }

    const liveness = evaluateLivenessFrames([...(frames || frameBufferRef.current), latest]);
    if (!liveness.live) {
      setFailureReason('Please try again or use authorized manual verification.');
      setPhase('failed');
      return;
    }

    // Strict 1:1 check against selected employee's registered Employee Directory face data
    const comparison = compareFaceDescriptors(latest.descriptor, registeredTemplate.descriptor);
    if (!comparison.verified) {
      setFailureReason('Please try again or use authorized manual verification.');
      setPhase('failed');
      return;
    }

    const res = onVerifiedPunch(latest.snapshotDataUrl, comparison.matchScore);
    if (!res.success) {
      setFailureReason(res.error || 'Please try again or use authorized manual verification.');
      setPhase('failed');
      return;
    }

    setRecordedTime(res.punchTimeDisplay || null);
    setPhase('verified');
  };

  useEffect(() => {
    if (phase !== 'verified') return;
    const timer = window.setTimeout(() => {
      stopCamera();
      onClose();
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [phase]);

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }
    void startCameraVerification();
    return () => {
      stopCamera();
    };
  }, [isOpen, employee.id, action]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md shadow-xl overflow-hidden text-xs">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Face Verification
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Please look at the camera
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {phase === 'verified' ? (
            <div className="p-5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-center space-y-2.5">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto" />
              <div className="text-base font-semibold text-emerald-800 dark:text-emerald-200">
                ✓ Face Verified
              </div>
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                {employee.fullName} — <span className="font-mono">{employee.employeeCode}</span>
              </div>
              <div className="text-[11px] text-emerald-700 dark:text-emerald-300 font-mono">
                {action === 'check_out' ? 'Check Out' : 'Check In'} recorded
                {recordedTime ? ` at ${recordedTime}` : ''}
              </div>
            </div>
          ) : phase === 'failed' ? (
            <div className="p-5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 text-center space-y-2.5">
              <XCircle className="w-10 h-10 text-rose-600 dark:text-rose-400 mx-auto" />
              <div className="text-sm font-semibold text-rose-800 dark:text-rose-200">
                ✕ Face Not Recognized
              </div>
              <p className="text-xs text-rose-700 dark:text-rose-300 leading-relaxed">
                {failureReason || 'Please try again or use authorized manual verification.'}
              </p>
            </div>
          ) : phase === 'not_registered' ? (
            <div className="p-5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 text-center space-y-2.5">
              <XCircle className="w-10 h-10 text-rose-600 dark:text-rose-400 mx-auto" />
              <div className="text-sm font-semibold text-rose-800 dark:text-rose-200">
                ✕ Face Not Recognized
              </div>
              <p className="text-xs text-rose-700 dark:text-rose-300 leading-relaxed">
                No registered face found for <strong>{employee.fullName}</strong> (
                {employee.employeeCode}). Register in Employee Directory or use authorized manual
                verification.
              </p>
            </div>
          ) : phase === 'camera_error' ? (
            <div className="p-5 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 text-center space-y-2.5">
              <AlertTriangle className="w-9 h-9 text-rose-600 dark:text-rose-400 mx-auto" />
              <div className="text-sm font-semibold text-rose-900 dark:text-rose-200">
                Camera Unavailable
              </div>
              <p className="text-xs text-rose-700 dark:text-rose-300">{failureReason}</p>
            </div>
          ) : (
            <>
              <div className="relative aspect-4/3 bg-slate-950 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 flex items-center justify-center">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                  <div
                    className={`w-44 h-56 rounded-full border-2 border-dashed transition-colors ${
                      faceDetected ? 'border-emerald-400' : 'border-white/70'
                    }`}
                  />
                </div>
              </div>

              <div className="space-y-1.5 text-center">
                <div className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  {statusMessage}
                </div>
                {phase === 'scanning' && (
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-blue-600 transition-all duration-200"
                      style={{ width: `${livenessPct}%` }}
                    />
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium"
          >
            {phase === 'verified' ? 'Done' : 'Cancel'}
          </button>

          <div className="flex items-center gap-2">
            {(phase === 'failed' || phase === 'not_registered' || phase === 'camera_error') && (
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  onRequestManualFallback();
                }}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium"
              >
                Manual Verification
              </button>
            )}

            {(phase === 'failed' || phase === 'camera_error') && (
              <button
                type="button"
                onClick={() => void startCameraVerification()}
                className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Try Again
              </button>
            )}

            {phase === 'scanning' && (
              <button
                type="button"
                onClick={() => void verifyAndCompletePunch()}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium"
              >
                Verify Now
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
