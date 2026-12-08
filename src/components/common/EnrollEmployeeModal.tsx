import React, { useState, useEffect } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import {
  UserPlus,
  X,
  ShieldCheck,
  CheckCircle2,
  Workflow,
} from 'lucide-react';

interface EnrollEmployeeModalProps {
  isOpen: boolean;
  onClose: () => void;
  preSelectedEmployeeId?: string;
  preSelectedTrackId?: string;
  onEnrolled?: (employeeId: string) => void;
}

export const ONBOARDING_TRACKS = [
  {
    id: 'ONB-TRACK-STD',
    name: 'Standard Employee Onboarding Track (30-Day)',
    durationDays: 30,
    description:
      'Complete corporate employee onboarding: Document Vault KYC verification, HR welcome & facility induction, 13-point onboarding checklist, and HR final review to Completed Onboarding.',
  },
  {
    id: 'ONB-TRACK-ENG',
    name: 'Engineering & Field Joiner Onboarding',
    durationDays: 30,
    description:
      'Tailored for Electrical & Field Engineers covering statutory KYC, branch & lab facility orientation, and onboarding checklist sign-off.',
  },
  {
    id: 'ONB-TRACK-MGR',
    name: 'Manager & Leadership Onboarding',
    durationDays: 30,
    description:
      'Leadership onboarding workflow covering statutory contracts, executive & department orientation, and managerial checklist final review.',
  },
  {
    id: 'ONB-TRACK-OPS',
    name: 'Operations & Support Onboarding',
    durationDays: 21,
    description:
      'Streamlined onboarding track for branch operations, finance, and support staff from document verification through Completed Onboarding.',
  },
];

export const EnrollEmployeeModal: React.FC<EnrollEmployeeModalProps> = ({
  isOpen,
  onClose,
  preSelectedEmployeeId,
  preSelectedTrackId,
  onEnrolled,
}) => {
  const { employees, autoAssignOnboardingProgram, showToast, getActorDisplayName } = useHRMS();

  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(
    preSelectedEmployeeId || employees[0]?.id || ''
  );
  const [selectedTrackId, setSelectedTrackId] = useState<string>(
    preSelectedTrackId || ONBOARDING_TRACKS[0].id
  );

  const [startDate, setStartDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );
  const [expectedCompletionDate, setExpectedCompletionDate] = useState<string>('');

  const [assignedHr, setAssignedHr] = useState<string>(getActorDisplayName());
  const [assignedManager, setAssignedManager] = useState<string>(
    employees[0]?.reportingManager || 'Reporting Manager'
  );
  const [assignedCoordinator, setAssignedCoordinator] = useState<string>('HR Onboarding Desk');

  const currentEmployee = employees.find((e) => e.id === selectedEmployeeId) || employees[0];
  const currentTrack =
    ONBOARDING_TRACKS.find((t) => t.id === selectedTrackId) || ONBOARDING_TRACKS[0];

  useEffect(() => {
    if (!startDate || !currentTrack) return;
    const start = new Date(startDate);
    start.setDate(start.getDate() + currentTrack.durationDays);
    setExpectedCompletionDate(start.toISOString().split('T')[0]);
  }, [startDate, currentTrack]);

  useEffect(() => {
    if (preSelectedEmployeeId) {
      setSelectedEmployeeId(preSelectedEmployeeId);
    }
  }, [preSelectedEmployeeId]);

  useEffect(() => {
    if (preSelectedTrackId) {
      setSelectedTrackId(preSelectedTrackId);
    }
  }, [preSelectedTrackId]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmployeeId || !selectedTrackId) {
      showToast('error', 'Please select both an employee and an onboarding track.', 'Selection Required');
      return;
    }

    const newProgress = autoAssignOnboardingProgram(selectedEmployeeId, selectedTrackId, {
      trackId: selectedTrackId,
      trackName: currentTrack.name,
      startDate,
      expectedCompletionDate,
      assignedHr,
      assignedManager,
      coordinator: assignedCoordinator,
    });
    if (newProgress && onEnrolled) {
      onEnrolled(selectedEmployeeId);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-in fade-in">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800 uppercase">
              EMPLOYEE ONBOARDING WORKFLOW
            </span>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mt-1 flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-emerald-600" />
              Enroll Employee in Onboarding
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-6 flex-1 text-xs">
          {/* Employee Selection */}
          <div className="space-y-1.5">
            <label className="font-bold text-slate-700 dark:text-slate-300">
              Select New Joiner / Employee *
            </label>
            <select
              value={selectedEmployeeId}
              onChange={(e) => setSelectedEmployeeId(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName} ({emp.employeeCode}) — {emp.designation} · {emp.department}
                </option>
              ))}
            </select>
          </div>

          {/* Employee Information Card */}
          {currentEmployee && (
            <div className="p-4 rounded-2xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-900/60 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-blue-200/60 dark:border-blue-900/40">
                <span className="font-bold text-blue-900 dark:text-blue-200 text-xs flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-blue-600" />
                  Employee Master Information
                </span>
                <span className="font-mono text-[11px] font-bold text-blue-700 dark:text-blue-300 bg-blue-100 dark:bg-blue-900/80 px-2 py-0.5 rounded">
                  {currentEmployee.employeeCode}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-slate-600 dark:text-slate-300 text-[11px]">
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Employee Name</span>
                  <strong className="text-slate-900 dark:text-white font-sans">{currentEmployee.fullName}</strong>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Designation</span>
                  <span className="text-slate-800 dark:text-slate-200 font-medium">{currentEmployee.designation}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Department</span>
                  <span className="text-slate-800 dark:text-slate-200 font-medium">{currentEmployee.department}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Branch</span>
                  <span className="text-slate-800 dark:text-slate-200 font-medium">{currentEmployee.branchName || 'Unassigned Branch'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Joining Date</span>
                  <span className="text-slate-800 dark:text-slate-200 font-medium">{currentEmployee.dateOfJoining || currentEmployee.joiningDate || '2026-03-01'}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Employment Type</span>
                  <span className="text-slate-800 dark:text-slate-200 font-medium">{currentEmployee.employmentType}</span>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400 block text-[10px] uppercase font-semibold">Reporting Manager</span>
                  <span className="text-slate-800 dark:text-slate-200 font-medium">{currentEmployee.reportingManager || 'Rajesh Sharma'}</span>
                </div>
              </div>
            </div>
          )}

          {/* Onboarding Track Selection */}
          <div className="space-y-1.5">
            <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
              <span>Select Onboarding Track *</span>
              <span className="text-[10px] text-emerald-600 font-mono font-normal flex items-center gap-1">
                <Workflow className="w-3 h-3" />
                Ends in Completed Onboarding
              </span>
            </label>
            <select
              value={selectedTrackId}
              onChange={(e) => setSelectedTrackId(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {ONBOARDING_TRACKS.map((track) => (
                <option key={track.id} value={track.id}>
                  {track.name}
                </option>
              ))}
            </select>
            {currentTrack && (
              <p className="text-[11px] text-slate-500 italic mt-1">
                {currentTrack.description}
              </p>
            )}
          </div>

          {/* Start Date & Expected Completion Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="font-bold text-slate-700 dark:text-slate-300">
                Onboarding Start Date *
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-mono font-semibold"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                <span>Target Completion Date *</span>
                <span className="text-[10px] text-emerald-600 font-mono">Auto-Calculated</span>
              </label>
              <input
                type="date"
                value={expectedCompletionDate}
                onChange={(e) => setExpectedCompletionDate(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs font-mono font-semibold"
              />
            </div>
          </div>

          {/* Assigned Onboarding Authorities */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="font-semibold text-slate-700 dark:text-slate-300 text-[11px]">
                Assigned HR Approver
              </label>
              <input
                type="text"
                value={assignedHr}
                onChange={(e) => setAssignedHr(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-slate-700 dark:text-slate-300 text-[11px]">
                Reporting Manager
              </label>
              <input
                type="text"
                value={assignedManager}
                onChange={(e) => setAssignedManager(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label className="font-semibold text-slate-700 dark:text-slate-300 text-[11px]">
                Onboarding Coordinator
              </label>
              <input
                type="text"
                value={assignedCoordinator}
                onChange={(e) => setAssignedCoordinator(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white text-xs"
              />
            </div>
          </div>

          {/* Bottom Actions */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Cancel
            </button>

            <button
              type="submit"
              className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold shadow-md flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              Initiate Onboarding
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
