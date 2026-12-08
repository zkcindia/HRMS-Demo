import React, { useEffect, useMemo, useState } from 'react';
import { ShieldAlert, ShieldCheck, X } from 'lucide-react';
import { Employee, UserRole } from '../../types/hrms';
import { useHRMS } from '../../context/HRMSContext';
import { useAuth } from '../../context/AuthContext';
import { useRbac } from '../../hooks/useRbac';
import {
  canActorChangeEmployeeRole,
  formatRoleEffectiveDate,
  getAssignableRolesForActor,
  getRoleGroupKey,
  mapUserRoleToRoleLabel,
  resolveCanonicalEmployeeRole,
} from '../../utils/rbacConfig';

const REASON_PRESETS = [
  'Promotion',
  'Role Change',
  'Department Transfer',
  'Management Change',
  'Responsibility Change',
  'Other',
] as const;

interface ChangeRoleModalProps {
  employee: Employee | null;
  isOpen: boolean;
  onClose: () => void;
}

export const ChangeRoleModal: React.FC<ChangeRoleModalProps> = ({
  employee,
  isOpen,
  onClose,
}) => {
  const { changeEmployeeRole, rolePermissions } = useHRMS();
  const { user } = useAuth();
  const { effectiveRole, currentEmployee } = useRbac();

  const currentRole: UserRole = useMemo(
    () => (employee ? resolveCanonicalEmployeeRole(employee) : 'employee'),
    [employee]
  );
  const currentRoleLabel = mapUserRoleToRoleLabel(currentRole);

  const authCheck = useMemo(
    () => canActorChangeEmployeeRole(effectiveRole, rolePermissions, currentRole),
    [effectiveRole, rolePermissions, currentRole]
  );

  const assignableRoles = useMemo(
    () => getAssignableRolesForActor(effectiveRole, rolePermissions, currentRole),
    [effectiveRole, rolePermissions, currentRole]
  );

  const defaultNewRole = useMemo(() => {
    const firstDifferent = assignableRoles.find(
      (r) => getRoleGroupKey(r.hrmsRole) !== getRoleGroupKey(currentRole)
    );
    return firstDifferent?.hrmsRole || '';
  }, [assignableRoles, currentRole]);

  const todayIso = useMemo(() => new Date().toISOString().split('T')[0], []);

  const [step, setStep] = useState<'form' | 'confirm'>('form');
  const [selectedNewRole, setSelectedNewRole] = useState<UserRole | ''>('');
  const [effectiveDate, setEffectiveDate] = useState<string>(todayIso);
  const [reason, setReason] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  useEffect(() => {
    if (isOpen && employee) {
      setStep('form');
      setSelectedNewRole(defaultNewRole as UserRole | '');
      setEffectiveDate(todayIso);
      setReason('');
      setRemarks('');
      setErrorMsg('');
    }
  }, [isOpen, employee, defaultNewRole, todayIso]);

  if (!isOpen || !employee) return null;

  // Enforce authorization before rendering form controls
  if (!authCheck.allowed) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-6 space-y-4 text-xs">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
              <ShieldAlert className="w-4 h-4" />
              <h3 className="text-sm font-bold">Access Denied</h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-slate-600 dark:text-slate-300">
            {authCheck.reason || 'You are not authorized to change employee roles.'}
          </p>
          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  }

  const newRoleLabel = selectedNewRole ? mapUserRoleToRoleLabel(selectedNewRole) : '—';

  const handleProceedToConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!selectedNewRole) {
      setErrorMsg('Please select a new role.');
      return;
    }
    if (getRoleGroupKey(selectedNewRole) === getRoleGroupKey(currentRole)) {
      setErrorMsg('New role must be different from the current role.');
      return;
    }
    const targetCheck = canActorChangeEmployeeRole(
      effectiveRole,
      rolePermissions,
      currentRole,
      selectedNewRole
    );
    if (!targetCheck.allowed) {
      setErrorMsg(targetCheck.reason || 'You are not authorized to assign this role.');
      return;
    }
    if (!effectiveDate.trim()) {
      setErrorMsg('Please select an effective date.');
      return;
    }
    if (!reason.trim()) {
      setErrorMsg('Please enter a reason for the role change.');
      return;
    }

    setStep('confirm');
  };

  const handleConfirmChange = () => {
    if (!selectedNewRole) return;
    setErrorMsg('');

    const result = changeEmployeeRole({
      employeeId: employee.id,
      newRole: selectedNewRole,
      effectiveDate,
      reason: reason.trim(),
      remarks: remarks.trim() || undefined,
      actor: {
        name: currentEmployee?.fullName || user?.name,
        employeeId: currentEmployee?.id || user?.id,
        role: effectiveRole,
      },
    });

    if (!result.success) {
      setErrorMsg(result.error || 'Role change could not be completed.');
      setStep('form');
      return;
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden text-xs">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {step === 'confirm' ? 'Change Employee Role?' : 'Change Employee Role'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {step === 'confirm'
                  ? 'Review and confirm this system role update.'
                  : 'Updates RBAC access role without altering Designation or Department.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Change Role modal"
            className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {step === 'form' ? (
          <form onSubmit={handleProceedToConfirm} className="p-6 space-y-4">
            {/* Employee Info Card */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Employee
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <span className="block text-[10px] text-slate-400">Employee Name</span>
                  <strong className="text-slate-900 dark:text-white">{employee.fullName}</strong>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400">Employee ID</span>
                  <strong className="font-mono text-slate-800 dark:text-slate-200">
                    {employee.employeeCode}
                  </strong>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400">Current Role</span>
                  <span className="inline-block mt-0.5 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                    {currentRoleLabel}
                  </span>
                </div>
              </div>
              <div className="pt-1.5 border-t border-slate-200/70 dark:border-slate-700/70 text-[11px] text-slate-500 dark:text-slate-400">
                Designation: <span className="font-medium text-slate-700 dark:text-slate-300">{employee.designation}</span> · Department:{' '}
                <span className="font-medium text-slate-700 dark:text-slate-300">{employee.department}</span> (unchanged)
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-medium">
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Change Role To *
                </label>
                <select
                  required
                  value={selectedNewRole}
                  onChange={(e) => {
                    setSelectedNewRole(e.target.value as UserRole);
                    setErrorMsg('');
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500"
                >
                  <option value="" disabled>
                    Select Role
                  </option>
                  {assignableRoles.map((roleDef) => {
                    const isCurrent =
                      getRoleGroupKey(roleDef.hrmsRole) === getRoleGroupKey(currentRole);
                    return (
                      <option
                        key={roleDef.id}
                        value={roleDef.hrmsRole}
                        disabled={isCurrent}
                      >
                        {roleDef.label}
                        {isCurrent ? ' (Current)' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Effective Date *
                </label>
                <input
                  type="date"
                  required
                  value={effectiveDate}
                  onChange={(e) => {
                    setEffectiveDate(e.target.value);
                    setErrorMsg('');
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono tabular-nums focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Reason *
              </label>
              <input
                type="text"
                required
                value={reason}
                onChange={(e) => {
                  setReason(e.target.value);
                  setErrorMsg('');
                }}
                placeholder="e.g., Promotion, Role Change, Department Transfer"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {REASON_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setReason(preset);
                      setErrorMsg('');
                    }}
                    className={`px-2 py-0.5 rounded border text-[11px] transition-colors ${
                      reason === preset
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 font-semibold'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Remarks (Optional)
              </label>
              <textarea
                rows={2}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Additional notes or reference details..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white resize-none focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition-colors"
              >
                Change Role
              </button>
            </div>
          </form>
        ) : (
          <div className="p-6 space-y-4">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2.5">
              <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700/70">
                <span className="text-slate-500 dark:text-slate-400">Employee:</span>
                <strong className="text-slate-900 dark:text-white text-right">
                  {employee.fullName} ({employee.employeeCode})
                </strong>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700/70">
                <span className="text-slate-500 dark:text-slate-400">Current Role:</span>
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  {currentRoleLabel}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700/70">
                <span className="text-slate-500 dark:text-slate-400">New Role:</span>
                <strong className="text-emerald-600 dark:text-emerald-400">
                  {newRoleLabel}
                </strong>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700/70">
                <span className="text-slate-500 dark:text-slate-400">Effective Date:</span>
                <strong className="text-slate-900 dark:text-white">
                  {formatRoleEffectiveDate(effectiveDate, 'long')}
                </strong>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500 dark:text-slate-400">Reason:</span>
                <strong className="text-slate-900 dark:text-white text-right">{reason}</strong>
              </div>
              {remarks.trim() && (
                <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70">
                  <span className="block text-slate-500 dark:text-slate-400 mb-0.5">Remarks:</span>
                  <span className="text-slate-700 dark:text-slate-300">{remarks.trim()}</span>
                </div>
              )}
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              This will immediately update RBAC permissions and record an immutable entry in the employee role history and audit log.
            </p>

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setStep('form')}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmChange}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition-colors"
              >
                Confirm Role Change
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
