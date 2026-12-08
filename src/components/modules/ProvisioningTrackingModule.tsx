import React, { useState, useMemo, useEffect } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import {
  Server,
  KeyRound,
  Mail,
  ShieldCheck,
  Lock,
  Laptop,
  CheckCircle2,
  Clock,
  Search,
  Building2,
  Calendar,
  BadgeCheck,
  Sparkles,
  Check,
  X,
  Plus,
  Users,
} from 'lucide-react';
import { ProvisioningApplicationAccess, UserRole } from '../../types/hrms';
import { EmployeeAssetProvisioningPanel } from './EmployeeAssetProvisioningPanel';

const SYSTEM_ROLES: { id: UserRole; label: string }[] = [
  { id: 'employee', label: 'Employee (Standard Self-Service)' },
  { id: 'project_manager', label: 'Manager (Team & Branch Operations)' },
  { id: 'hr_admin', label: 'HR Manager (HR, Training & Compliance)' },
  { id: 'finance_manager', label: 'Finance Manager (Payroll, Payments & Finance)' },
  { id: 'super_admin', label: 'Super Administrator' },
];

export const ProvisioningTrackingModule: React.FC = () => {
  const {
    employees,
    assets,
    onboardingProgressList,
    provisioningRecords,
    ensureProvisioningRecord,
    updateProvisioningRecord,
    toggleProvisioningApplication,
    assignDeviceInProvisioning,
    toggleProvisioningOtherAccess,
    completeEmployeeProvisioning,
    setActiveModule,
  } = useHRMS();
  const { can, effectiveRole } = useRbac();
  const canManageProvisioning = can('users', 'manage') || can('users', 'edit');

  // Auto-sync completed onboardings into Provisioning Tracking
  useEffect(() => {
    const completedOnb = onboardingProgressList.filter((p) => p.status === 'Completed');
    completedOnb.forEach((prog) => {
      const exists = provisioningRecords.some((r) => r.employeeId === prog.employeeId);
      if (!exists) {
        ensureProvisioningRecord(prog.employeeId, true);
      }
    });
  }, [onboardingProgressList, provisioningRecords, ensureProvisioningRecord]);

  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(
    provisioningRecords[0]?.employeeId ||
      onboardingProgressList.find((p) => p.status === 'Completed')?.employeeId ||
      employees[0]?.id ||
      ''
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Pending' | 'In Progress' | 'Provisioned'>('All');
  const [selectedAssetByDevice, setSelectedAssetByDevice] = useState<Record<string, string>>({});
  const [newDistList, setNewDistList] = useState('');
  const [newAccessGroup, setNewAccessGroup] = useState('');
  const [provNotes, setProvNotes] = useState('');
  const [manualEmpId, setManualEmpId] = useState<string>(employees[0]?.id || '');

  const enrichedRecords = useMemo(() => {
    return provisioningRecords.map((rec) => {
      const emp = employees.find((e) => e.id === rec.employeeId);
      const onb = onboardingProgressList.find((p) => p.employeeId === rec.employeeId);
      return {
        ...rec,
        joiningDate: rec.joiningDate || emp?.joiningDate || onb?.joiningDate || '2026-03-01',
        branch: rec.branch || emp?.branchName || 'Unassigned Branch',
        department: rec.department || emp?.department || 'Operations',
        designation: rec.designation || emp?.designation || 'Specialist',
        onboardingCompletionDate:
          rec.onboardingCompletionDate || onb?.onboardingCompletedAt || rec.triggeredFromOnboardingAt || '2026-03-01',
        onboardingStatus:
          onb?.status === 'Completed'
            ? 'Completed Onboarding'
            : rec.onboardingStatus || 'Completed Onboarding',
      };
    });
  }, [provisioningRecords, employees, onboardingProgressList]);

  const filteredRecords = useMemo(() => {
    return enrichedRecords.filter((rec) => {
      const matchesSearch =
        rec.employeeName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        rec.employeeCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
        rec.department.toLowerCase().includes(searchQuery.toLowerCase()) ||
        rec.officialEmail.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStatus = statusFilter === 'All' || rec.provisioningStatus === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [enrichedRecords, searchQuery, statusFilter]);

  const currentRecord = useMemo(
    () =>
      enrichedRecords.find((r) => r.employeeId === selectedEmployeeId) ||
      enrichedRecords[0],
    [enrichedRecords, selectedEmployeeId]
  );

  const availableAssets = useMemo(
    () => assets.filter((a) => a.status === 'Available'),
    [assets]
  );

  const stats = useMemo(() => {
    const total = enrichedRecords.length;
    const pending = enrichedRecords.filter((r) => r.provisioningStatus === 'Pending').length;
    const inProgress = enrichedRecords.filter((r) => r.provisioningStatus === 'In Progress').length;
    const provisioned = enrichedRecords.filter((r) => r.provisioningStatus === 'Provisioned').length;
    return { total, pending, inProgress, provisioned };
  }, [enrichedRecords]);

  if (!can('users', 'view')) {
    return (
      <AccessDeniedView
        attemptedPath="/users"
        userRoleLabel={effectiveRole}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-[#0b1329] via-[#0f1d40] to-[#0b1329] rounded-2xl p-6 text-white border border-slate-800 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-2">
            <span className="text-[10px] font-mono tracking-widest text-emerald-400 font-bold bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-800 uppercase flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-emerald-400" />
              IT & LIFECYCLE ADMINISTRATION
            </span>
            <span className="text-xs text-slate-400">
              Completed Onboarding → Provisioning Tracking → Account / Email / Role / Access / Devices
            </span>
          </div>
          <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
            <Server className="w-5 h-5 text-emerald-400" />
            Provisioning Tracking
          </h2>
          <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
            Post-onboarding provisioning workspace automatically synced with employees who have reached Completed Onboarding. Manage corporate accounts, email provisioning, RBAC roles, department permissions, system access, and IT asset assignment.
          </p>
        </div>

        {canManageProvisioning && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={manualEmpId}
              onChange={(e) => setManualEmpId(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 max-w-[200px]"
            >
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName} ({e.employeeCode})
                </option>
              ))}
            </select>
            <button
              onClick={() => {
                if (!manualEmpId) return;
                ensureProvisioningRecord(manualEmpId, false);
                setSelectedEmployeeId(manualEmpId);
              }}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Track Employee
            </button>
          </div>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div
          onClick={() => setStatusFilter('All')}
          className={`p-4 rounded-2xl border cursor-pointer transition-all shadow-xs ${
            statusFilter === 'All'
              ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-blue-400'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Completed Onboarding Queue</span>
            <Users className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">{stats.total}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Synced from Onboarding</div>
        </div>

        <div
          onClick={() => setStatusFilter('Pending')}
          className={`p-4 rounded-2xl border cursor-pointer transition-all shadow-xs ${
            statusFilter === 'Pending'
              ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/40'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-amber-400'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Pending Provisioning</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-black text-amber-600 mt-1">{stats.pending}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Awaiting IT Setup</div>
        </div>

        <div
          onClick={() => setStatusFilter('In Progress')}
          className={`p-4 rounded-2xl border cursor-pointer transition-all shadow-xs ${
            statusFilter === 'In Progress'
              ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>In Progress</span>
            <Server className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-black text-indigo-600 mt-1">{stats.inProgress}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Partial Access Configured</div>
        </div>

        <div
          onClick={() => setStatusFilter('Provisioned')}
          className={`p-4 rounded-2xl border cursor-pointer transition-all shadow-xs ${
            statusFilter === 'Provisioned'
              ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-emerald-400'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 uppercase">
            <span>Fully Provisioned</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-black text-emerald-600 mt-1">{stats.provisioned}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Ready for Production Work</div>
        </div>
      </div>

      {/* Provisioning Directory Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Post-Onboarding Provisioning Queue
            </h3>
            <p className="text-xs text-slate-500">
              Select any employee row to configure account, email, RBAC role, department access, applications, and devices.
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search employee name, ID, email..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 border-y border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-2.5 px-3 font-semibold">Employee & ID</th>
                <th className="py-2.5 px-3 font-semibold">Joining Date</th>
                <th className="py-2.5 px-3 font-semibold">Department & Designation</th>
                <th className="py-2.5 px-3 font-semibold">Branch</th>
                <th className="py-2.5 px-3 font-semibold">Onboarding Completed</th>
                <th className="py-2.5 px-3 font-semibold">Corporate Email / Role</th>
                <th className="py-2.5 px-3 font-semibold">Provisioning Status</th>
                <th className="py-2.5 px-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRecords.map((rec) => {
                const isSelected = currentRecord?.employeeId === rec.employeeId;
                return (
                  <tr
                    key={rec.id}
                    onClick={() => setSelectedEmployeeId(rec.employeeId)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-50/70 dark:bg-blue-950/30'
                        : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-900 dark:text-white">{rec.employeeName}</div>
                      <div className="font-mono text-[10px] text-slate-400">{rec.employeeCode}</div>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px]">{rec.joiningDate}</td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-700 dark:text-slate-300">{rec.department}</div>
                      <div className="text-[10px] text-slate-400">{rec.designation}</div>
                    </td>
                    <td className="py-3 px-3 text-slate-600 dark:text-slate-300">{rec.branch}</td>
                    <td className="py-3 px-3">
                      <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300">
                        {rec.onboardingCompletionDate}
                      </div>
                      <span className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                        {rec.onboardingStatus}
                      </span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-mono text-[11px] text-slate-700 dark:text-slate-300">{rec.officialEmail}</div>
                      <div className="text-[10px] text-slate-400 uppercase">{rec.assignedSystemRole.replace(/_/g, ' ')}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          rec.provisioningStatus === 'Provisioned'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : rec.provisioningStatus === 'In Progress'
                            ? 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                            : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                        }`}
                      >
                        {rec.provisioningStatus}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedEmployeeId(rec.employeeId);
                        }}
                        className="px-3 py-1 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-[11px] font-semibold"
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detailed Provisioning Workspace */}
      {currentRecord && (
        <div className="space-y-5">
          {/* Selected Employee Provisioning Summary Header */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 uppercase">
                    {currentRecord.onboardingStatus}
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                      currentRecord.provisioningStatus === 'Provisioned'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                    }`}
                  >
                    PROVISIONING: {currentRecord.provisioningStatus.toUpperCase()}
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {currentRecord.employeeName} ({currentRecord.employeeCode}) — Post-Onboarding Provisioning
                </h3>
              </div>

              {canManageProvisioning && (
                <button
                  onClick={() => completeEmployeeProvisioning(currentRecord.employeeId, provNotes)}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-2 shadow-md shrink-0"
                >
                  <BadgeCheck className="w-4 h-4" />
                  {currentRecord.provisioningStatus === 'Provisioned'
                    ? 'Re-Sync & Confirm Provisioned ✓'
                    : 'Complete Provisioning & Activate'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div>
                <span className="text-[10px] text-slate-400 uppercase block">Employee ID</span>
                <strong className="font-mono text-slate-900 dark:text-white">{currentRecord.employeeCode}</strong>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase block">Joining Date</span>
                <strong className="font-mono text-slate-900 dark:text-white flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-blue-500" />
                  {currentRecord.joiningDate}
                </strong>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase block">Department</span>
                <strong className="text-slate-900 dark:text-white">{currentRecord.department}</strong>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase block">Designation</span>
                <strong className="text-slate-900 dark:text-white">{currentRecord.designation}</strong>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase block">Branch</span>
                <strong className="text-slate-900 dark:text-white flex items-center gap-1">
                  <Building2 className="w-3 h-3 text-emerald-500" />
                  {currentRecord.branch}
                </strong>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 uppercase block">Onboarding Completed</span>
                <strong className="font-mono text-emerald-600">{currentRecord.onboardingCompletionDate}</strong>
              </div>
            </div>
          </div>

          {/* Grid 1: Account Creation, Corporate Email, System Role & Department Access */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* 1. Employee Account */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2 uppercase tracking-wide">
                  <KeyRound className="w-4 h-4 text-blue-500" />
                  1. Employee Account
                </h4>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                    currentRecord.accountCreated
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                  }`}
                >
                  {currentRecord.accountStatus}
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <label className="text-[11px] font-semibold text-slate-500 block">
                  Enterprise Username / Login Handle
                </label>
                <input
                  type="text"
                  value={currentRecord.username}
                  onChange={(e) =>
                    updateProvisioningRecord(currentRecord.employeeId, { username: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-xs"
                />
              </div>

              <div className="space-y-2 pt-1 text-xs">
                <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
                  <span className="font-medium">HRMS Employee Account Created</span>
                  <input
                    type="checkbox"
                    checked={currentRecord.accountCreated}
                    onChange={(e) =>
                      updateProvisioningRecord(currentRecord.employeeId, {
                        accountCreated: e.target.checked,
                        accountStatus: e.target.checked ? 'Active' : 'Pending',
                      })
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>
                <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
                  <span className="font-medium">Corporate SSO Enabled</span>
                  <input
                    type="checkbox"
                    checked={currentRecord.ssoEnabled}
                    onChange={(e) =>
                      updateProvisioningRecord(currentRecord.employeeId, { ssoEnabled: e.target.checked })
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>
                <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
                  <span className="font-medium">2FA / MFA Enforced</span>
                  <input
                    type="checkbox"
                    checked={currentRecord.mfaEnforced}
                    onChange={(e) =>
                      updateProvisioningRecord(currentRecord.employeeId, { mfaEnforced: e.target.checked })
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>
              </div>
            </div>

            {/* 2. Corporate Email */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2 uppercase tracking-wide">
                  <Mail className="w-4 h-4 text-emerald-500" />
                  2. Corporate Email
                </h4>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                    currentRecord.emailProvisioned
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                  }`}
                >
                  {currentRecord.emailProvisioned ? 'Active' : 'Pending'}
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <label className="text-[11px] font-semibold text-slate-500 block">
                  Official Corporate Email
                </label>
                <input
                  type="email"
                  value={currentRecord.officialEmail}
                  onChange={(e) =>
                    updateProvisioningRecord(currentRecord.employeeId, { officialEmail: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-xs"
                />
              </div>

              <div className="space-y-2 text-xs">
                <label className="text-[11px] font-semibold text-slate-500 block">
                  Workspace Provider
                </label>
                <select
                  value={currentRecord.emailProvider}
                  onChange={(e) =>
                    updateProvisioningRecord(currentRecord.employeeId, {
                      emailProvider: e.target.value as 'Microsoft 365' | 'Google Workspace',
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                >
                  <option value="Google Workspace">Google Workspace</option>
                  <option value="Microsoft 365">Microsoft 365</option>
                </select>
              </div>

              <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 cursor-pointer text-xs">
                <span className="font-medium">Mailbox & Alias Activated</span>
                <input
                  type="checkbox"
                  checked={currentRecord.emailProvisioned}
                  onChange={(e) =>
                    updateProvisioningRecord(currentRecord.employeeId, { emailProvisioned: e.target.checked })
                  }
                  className="w-4 h-4 accent-emerald-600"
                />
              </label>

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500">Distribution Lists</div>
                <div className="flex flex-wrap gap-1.5">
                  {currentRecord.distributionLists.map((dl) => (
                    <span
                      key={dl}
                      className="px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-mono text-[10px] flex items-center gap-1"
                    >
                      {dl}
                      <button
                        type="button"
                        onClick={() =>
                          updateProvisioningRecord(currentRecord.employeeId, {
                            distributionLists: currentRecord.distributionLists.filter((d) => d !== dl),
                          })
                        }
                        className="hover:text-rose-500"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-1.5 pt-1">
                  <input
                    type="text"
                    value={newDistList}
                    onChange={(e) => setNewDistList(e.target.value)}
                    placeholder="Add list e.g. eng@zkcindia.com"
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newDistList.trim()) return;
                      updateProvisioningRecord(currentRecord.employeeId, {
                        distributionLists: Array.from(
                          new Set([...currentRecord.distributionLists, newDistList.trim()])
                        ),
                      });
                      setNewDistList('');
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-[11px] font-bold"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>

            {/* 3. System Role & Department Access */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2 uppercase tracking-wide">
                  <ShieldCheck className="w-4 h-4 text-purple-500" />
                  3. System Role & Department Access
                </h4>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                    currentRecord.roleAssigned
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                  }`}
                >
                  {currentRecord.roleAssigned ? 'Assigned' : 'Pending'}
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <label className="text-[11px] font-semibold text-slate-500 block">
                  System Role (RBAC)
                </label>
                <select
                  value={currentRecord.assignedSystemRole}
                  onChange={(e) =>
                    updateProvisioningRecord(currentRecord.employeeId, {
                      assignedSystemRole: e.target.value as UserRole,
                      roleAssigned: true,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
                >
                  {SYSTEM_ROLES.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2 pt-1 text-xs">
                <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
                  <span className="font-medium">RBAC System Role Bound</span>
                  <input
                    type="checkbox"
                    checked={currentRecord.roleAssigned}
                    onChange={(e) =>
                      updateProvisioningRecord(currentRecord.employeeId, { roleAssigned: e.target.checked })
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>
                <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
                  <span className="font-medium">Department Folders & Workspace</span>
                  <input
                    type="checkbox"
                    checked={currentRecord.departmentFoldersAccess}
                    onChange={(e) =>
                      updateProvisioningRecord(currentRecord.employeeId, {
                        departmentFoldersAccess: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>
                <label className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
                  <span className="font-medium">Branch Facility & Biometric ID</span>
                  <input
                    type="checkbox"
                    checked={currentRecord.branchFacilityAccess}
                    onChange={(e) =>
                      updateProvisioningRecord(currentRecord.employeeId, {
                        branchFacilityAccess: e.target.checked,
                        biometricIdIssued: e.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                </label>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500">Department Access Groups</div>
                <div className="flex flex-wrap gap-1.5">
                  {currentRecord.accessGroups.map((grp) => (
                    <span
                      key={grp}
                      className="px-2 py-0.5 rounded-lg bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 text-[10px] font-semibold flex items-center gap-1"
                    >
                      {grp}
                      <button
                        type="button"
                        onClick={() =>
                          updateProvisioningRecord(currentRecord.employeeId, {
                            accessGroups: currentRecord.accessGroups.filter((g) => g !== grp),
                          })
                        }
                        className="hover:text-rose-500"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-1.5 pt-1">
                  <input
                    type="text"
                    value={newAccessGroup}
                    onChange={(e) => setNewAccessGroup(e.target.value)}
                    placeholder="Add access group..."
                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newAccessGroup.trim()) return;
                      updateProvisioningRecord(currentRecord.employeeId, {
                        accessGroups: Array.from(
                          new Set([...currentRecord.accessGroups, newAccessGroup.trim()])
                        ),
                      });
                      setNewAccessGroup('');
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-purple-600 text-white text-[11px] font-bold"
                  >
                    Add
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Grid 2: Application Access, Device / Asset Assignment & Other Access */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* 4. Application Access */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2 uppercase tracking-wide">
                  <Lock className="w-4 h-4 text-indigo-500" />
                  4. Application Access
                </h4>
                <span className="text-[11px] font-mono text-slate-500">
                  {currentRecord.applications.filter((a) => a.granted).length} / {currentRecord.applications.length} Granted
                </span>
              </div>

              <div className="space-y-2.5">
                {currentRecord.applications.map((app) => (
                  <div
                    key={app.id}
                    className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">{app.name}</div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {app.category}
                        {app.grantedAt ? ` · Granted ${app.grantedAt}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={app.accessLevel}
                        onChange={(e) =>
                          toggleProvisioningApplication(
                            currentRecord.employeeId,
                            app.id,
                            e.target.value as ProvisioningApplicationAccess['accessLevel']
                          )
                        }
                        className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold"
                      >
                        <option value="Standard">Standard</option>
                        <option value="Editor">Editor</option>
                        <option value="Approver">Approver</option>
                        <option value="Admin">Admin</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => toggleProvisioningApplication(currentRecord.employeeId, app.id)}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold ${
                          app.granted
                            ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 hover:bg-blue-600 hover:text-white'
                        }`}
                      >
                        {app.granted ? 'Granted ✓' : 'Grant'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 5. Device / Asset Assignment & 6. Other IT Access */}
            <div className="space-y-5">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2 uppercase tracking-wide">
                    <Laptop className="w-4 h-4 text-emerald-500" />
                    5. Device / Asset Assignment
                  </h4>
                  <span className="text-[11px] font-mono text-slate-500">
                    {availableAssets.length} Available in Asset Inventory
                  </span>
                </div>

                <div className="space-y-2.5">
                  {currentRecord.devices.map((dev) => (
                    <div
                      key={dev.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white">
                            {dev.deviceType}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {dev.assetTag
                              ? `Asset Tag: ${dev.assetTag}${dev.serialNo ? ` · S/N: ${dev.serialNo}` : ''}`
                              : dev.required
                              ? 'Required for employee setup'
                              : 'Optional based on role'}
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                            dev.status === 'Assigned'
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                              : dev.status === 'Not Required'
                              ? 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                              : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                        >
                          {dev.status}
                        </span>
                      </div>

                      {dev.status !== 'Assigned' && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <select
                            value={selectedAssetByDevice[dev.id] || ''}
                            onChange={(e) =>
                              setSelectedAssetByDevice((prev) => ({
                                ...prev,
                                [dev.id]: e.target.value,
                              }))
                            }
                            className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px]"
                          >
                            <option value="">Auto-issue / Generic Tag</option>
                            {availableAssets.map((ast) => (
                              <option key={ast.id} value={ast.id}>
                                {ast.assetTag} — {ast.name} ({ast.category})
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              assignDeviceInProvisioning(
                                currentRecord.employeeId,
                                dev.id,
                                selectedAssetByDevice[dev.id] || undefined
                              )
                            }
                            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold"
                          >
                            Assign Asset
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
                <h4 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2 uppercase tracking-wide">
                  <CheckCircle2 className="w-4 h-4 text-blue-500" />
                  6. Other IT & Access Provisioning Details
                </h4>

                <div className="space-y-2">
                  {currentRecord.otherAccess.map((oth) => (
                    <div
                      key={oth.id}
                      onClick={() => toggleProvisioningOtherAccess(currentRecord.employeeId, oth.id)}
                      className={`p-3 rounded-xl border cursor-pointer flex items-start justify-between gap-3 ${
                        oth.completed
                          ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800'
                          : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <div
                          className={`w-4 h-4 rounded border flex items-center justify-center mt-0.5 shrink-0 ${
                            oth.completed
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {oth.completed && <Check className="w-3 h-3" />}
                        </div>
                        <div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white">
                            {oth.label}
                          </div>
                          <div className="text-[11px] text-slate-500">{oth.details}</div>
                        </div>
                      </div>
                      <span className="text-[10px] font-bold text-slate-400">
                        {oth.completed ? 'Done ✓' : 'Pending'}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="pt-2 space-y-1.5">
                  <label className="text-[11px] font-semibold text-slate-500 block">
                    IT Provisioning Handover Notes
                  </label>
                  <input
                    type="text"
                    value={provNotes || currentRecord.notes || ''}
                    onChange={(e) => setProvNotes(e.target.value)}
                    placeholder="IT/Admin provisioning remarks..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 7. Unified Probation & Company Asset Provisioning (Synced with Probation Tracking & Asset Master) */}
          {(() => {
            const matchedEmployee = employees.find((e) => e.id === currentRecord.employeeId);
            if (!matchedEmployee) return null;
            return (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wide flex items-center gap-2">
                      <Laptop className="w-4 h-4 text-emerald-500" />
                      7. Employee Company Assets & Resources Register (Synced with Probation Tracking)
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Shared canonical provisioning checklist, asset allocations, employee acknowledgements, and audit trail
                    </p>
                  </div>
                </div>
                <EmployeeAssetProvisioningPanel
                  employee={matchedEmployee}
                  provisioningRecord={currentRecord}
                  showEmployeeHeader={false}
                  compact
                />
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
};
