import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { BranchLocation, Employee } from '../../types/hrms';
import {
  Camera,
  MoreVertical,
  Network,
  Plus,
  ScanFace,
  Search,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { AddEmployeeModal } from '../common/AddEmployeeModal';
import { WebcamCaptureModal } from '../common/WebcamCaptureModal';
import { FaceVerificationModal } from '../common/FaceVerificationModal';
import { resolveEmployeeFaceTemplate } from '../../utils/faceVerification';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import { getBranchById, getBranchNameById } from '../../utils/branchMaster';
import {
  computeEmployeeMappingStatus,
  deriveInitialEmployeeMapping,
  getMasterDisplayHelpers,
} from '../../utils/employeeMappingEngine';
import { ChangeRoleModal } from '../common/ChangeRoleModal';
import {
  canActorChangeEmployeeRole,
  resolveCanonicalEmployeeRole,
} from '../../utils/rbacConfig';

type DisplayStatus = 'Active' | 'Probation' | 'On Leave' | 'Inactive';

const STATUS_BADGE_CLS: Record<DisplayStatus, string> = {
  Active:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  Probation:
    'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  'On Leave':
    'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  Inactive:
    'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
};

function getDisplayStatus(emp: Employee): DisplayStatus {
  if (
    emp.status === 'Inactive' ||
    emp.status === 'Exited' ||
    emp.status === 'Resigned' ||
    emp.status === 'Terminated' ||
    emp.status === 'Suspended'
  ) {
    return 'Inactive';
  }
  if (emp.status === 'On Leave') return 'On Leave';
  if (emp.status === 'Probation' || emp.employmentType === 'Probation') return 'Probation';
  return 'Active';
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase();
}

export const EmployeesModule: React.FC = () => {
  const {
    employees,
    openDossier,
    updateEmployee,
    assignEmployeeBranch,
    deleteEmployee,
    branches,
    activeBranch,
    setActiveModule,
    departmentMaster,
    designationMaster,
    shifts,
    shiftAssignments,
    kioskDevices,
    assets,
    provisioningRecords,
    employeeMappings,
    openEmployeeMappingFor,
  } = useHRMS();

  const mappingHelpers = useMemo(
    () => getMasterDisplayHelpers(employees, departmentMaster, designationMaster, shifts),
    [employees, departmentMaster, designationMaster, shifts]
  );

  const { can, scopedEmployees, scopedBranches, effectiveRole, dataScope, rolePermissions } = useRbac();
  const canViewEmployees = can('employees', 'view');
  const canCreateEmployee = can('employees', 'create');
  const canEditEmployee = can('employees', 'edit');
  const canDeleteEmployee = can('employees', 'delete');
  const canViewDossier = can('employee_reports', 'view');
  const isLimitedFinanceView = dataScope === 'limited';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState('all');
  const [selectedDesignation, setSelectedDesignation] = useState('all');
  const [selectedManager, setSelectedManager] = useState('all');
  const [selectedBranch, setSelectedBranch] = useState<string>(activeBranch);
  const [selectedEmploymentType, setSelectedEmploymentType] = useState<
    'all' | Employee['employmentType']
  >('all');
  const [selectedEmploymentStatus, setSelectedEmploymentStatus] = useState<
    'all' | DisplayStatus
  >('all');

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [openMenuEmpId, setOpenMenuEmpId] = useState<string | null>(null);
  const [brokenAvatarIds, setBrokenAvatarIds] = useState<Record<string, boolean>>({});
  const [editingEmployee, setEditingEmployee] = useState<{
    id: string;
    employeeCode: string;
    avatarUrl: string;
    faceRegistered: boolean;
    fullName: string;
    designation: string;
    department: string;
    branch: BranchLocation;
    initialBranch: BranchLocation;
    branchChangeReason: string;
    employmentType: Employee['employmentType'];
    status: Employee['status'];
    email: string;
    phone: string;
    reportingManager: string;
    joiningDate: string;
  } | null>(null);
  const [isEditCameraOpen, setIsEditCameraOpen] = useState(false);
  const [isEditFaceModalOpen, setIsEditFaceModalOpen] = useState(false);
  const [roleChangeEmployee, setRoleChangeEmployee] = useState<Employee | null>(null);

  const editPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSelectedBranch(activeBranch);
  }, [activeBranch]);

  useEffect(() => {
    if (!openMenuEmpId) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenuEmpId(null);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuEmpId(null);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [openMenuEmpId]);

  const departments = useMemo(() => {
    const base = new Set<string>([
      'Electrical Engineering & Lab',
      'Field Telemetry & Inspection',
      'Human Resources & Talent',
      'Human Resources & Statutory',
      'Accounts, Finance & Audit',
      'Quality, NABL & Calibration',
      'Workforce & Field Operations',
    ]);
    scopedEmployees.forEach((e) => {
      if (e.department?.trim()) base.add(e.department);
    });
    return Array.from(base).sort();
  }, [scopedEmployees]);

  const designations = useMemo(() => {
    const base = new Set<string>();
    scopedEmployees.forEach((e) => {
      if (e.designation?.trim()) base.add(e.designation);
    });
    return Array.from(base).sort();
  }, [scopedEmployees]);

  const reportingManagers = useMemo(() => {
    const base = new Set<string>();
    scopedEmployees.forEach((e) => {
      if (e.reportingManager?.trim()) base.add(e.reportingManager);
    });
    return Array.from(base).sort();
  }, [scopedEmployees]);

  const filteredEmployees = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedEmployees.filter((emp) => {
      const empBranchId = emp.branchId || emp.branch;
      const displayStatus = getDisplayStatus(emp);
      const matchesSearch =
        !q ||
        emp.id.toLowerCase().includes(q) ||
        emp.fullName.toLowerCase().includes(q) ||
        emp.employeeCode.toLowerCase().includes(q) ||
        emp.designation.toLowerCase().includes(q) ||
        (emp.officialEmail && emp.officialEmail.toLowerCase().includes(q)) ||
        emp.email.toLowerCase().includes(q);

      const matchesDept = selectedDept === 'all' || emp.department === selectedDept;
      const matchesDesignation =
        selectedDesignation === 'all' || emp.designation === selectedDesignation;
      const matchesManager =
        selectedManager === 'all' || emp.reportingManager === selectedManager;
      const matchesBranch = selectedBranch === 'all' || empBranchId === selectedBranch;
      const matchesEmploymentType =
        selectedEmploymentType === 'all' || emp.employmentType === selectedEmploymentType;
      const matchesStatus =
        selectedEmploymentStatus === 'all' || displayStatus === selectedEmploymentStatus;

      return (
        matchesSearch &&
        matchesDept &&
        matchesDesignation &&
        matchesManager &&
        matchesBranch &&
        matchesEmploymentType &&
        matchesStatus
      );
    });
  }, [
    scopedEmployees,
    searchQuery,
    selectedDept,
    selectedDesignation,
    selectedManager,
    selectedBranch,
    selectedEmploymentType,
    selectedEmploymentStatus,
  ]);

  if (!canViewEmployees) {
    return (
      <AccessDeniedView
        attemptedPath="/employees"
        userRoleLabel={effectiveRole}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  const handleOpenEdit = (emp: Employee) => {
    if (!canEditEmployee) return;
    setOpenMenuEmpId(null);
    const hasFace = Boolean(resolveEmployeeFaceTemplate(emp));
    setEditingEmployee({
      id: emp.id,
      employeeCode: emp.employeeCode,
      avatarUrl: emp.avatarUrl,
      faceRegistered: hasFace,
      fullName: emp.fullName,
      designation: emp.designation,
      department: emp.department,
      branch: emp.branch,
      initialBranch: emp.branch,
      branchChangeReason: '',
      employmentType: emp.employmentType,
      status: emp.status,
      email: emp.email,
      phone: emp.phone,
      reportingManager: emp.reportingManager,
      joiningDate: emp.joiningDate || emp.dateOfJoining,
    });
  };

  const handleEditPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editingEmployee) return;
    if (file.size > 5 * 1024 * 1024) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) {
        setEditingEmployee((prev) =>
          prev ? { ...prev, avatarUrl: event.target!.result as string } : null
        );
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmployee || !canEditEmployee) return;
    const branchChanged = editingEmployee.branch !== editingEmployee.initialBranch;
    const branchLabel = getBranchNameById(editingEmployee.branch);

    updateEmployee(editingEmployee.id, {
      avatarUrl: editingEmployee.avatarUrl,
      fullName: editingEmployee.fullName.trim(),
      designation: editingEmployee.designation.trim(),
      department: editingEmployee.department,
      ...(!branchChanged
        ? {
            branch: editingEmployee.branch,
            branchName: branchLabel,
          }
        : {}),
      employmentType: editingEmployee.employmentType,
      status: editingEmployee.status,
      email: editingEmployee.email.trim(),
      phone: editingEmployee.phone.trim(),
      reportingManager: editingEmployee.reportingManager.trim(),
      dateOfJoining: editingEmployee.joiningDate,
      joiningDate: editingEmployee.joiningDate,
    });

    if (branchChanged) {
      assignEmployeeBranch(editingEmployee.id, editingEmployee.branch, {
        reason: editingEmployee.branchChangeReason.trim() || undefined,
        source: 'Employee Master',
      });
    }
    setEditingEmployee(null);
  };

  const handleToggleActiveStatus = (emp: Employee) => {
    if (!canEditEmployee) return;
    setOpenMenuEmpId(null);
    const displayStatus = getDisplayStatus(emp);
    const nextStatus: Employee['status'] =
      displayStatus === 'Inactive'
        ? emp.employmentType === 'Probation'
          ? 'Probation'
          : 'Active'
        : 'Inactive';
    updateEmployee(emp.id, { status: nextStatus });
  };

  const handleDeleteEmployee = (emp: Employee) => {
    if (!canDeleteEmployee) return;
    setOpenMenuEmpId(null);
    deleteEmployee(emp.id);
  };

  return (
    <div className="space-y-4">
      {/* Simple Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Employee Directory
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isLimitedFinanceView
              ? 'Limited payroll view of employee roster and department alignment.'
              : 'Manage employees and view basic employment information.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {can('employee_mapping', 'view') && (
            <button
              type="button"
              onClick={() => {
                setActiveModule('employee_mapping');
                try {
                  window.history.pushState({}, '', '/employee-mapping');
                  window.dispatchEvent(new Event('zkc-route-sync'));
                } catch {
                  // Ignore history errors in sandboxed iframes
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 font-medium text-xs rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Network className="w-3.5 h-3.5 text-slate-500" />
              Employee Mapping
            </button>
          )}
          {canCreateEmployee && (
            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add Employee
            </button>
          )}
        </div>
      </div>

      {/* Single Clean Filter Row */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search employee..."
              aria-label="Search employee"
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <select
            value={selectedBranch}
            onChange={(e) => setSelectedBranch(e.target.value)}
            aria-label="Filter by branch"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="all">All Branches</option>
            {(scopedBranches.length > 0 ? scopedBranches : branches.filter((b) => b.status === 'Active')).map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <select
            value={selectedDept}
            onChange={(e) => setSelectedDept(e.target.value)}
            aria-label="Filter by department"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="all">All Departments</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>

          <select
            value={selectedDesignation}
            onChange={(e) => setSelectedDesignation(e.target.value)}
            aria-label="Filter by designation"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="all">All Designations</option>
            {designations.map((desig) => (
              <option key={desig} value={desig}>
                {desig}
              </option>
            ))}
          </select>

          <select
            value={selectedManager}
            onChange={(e) => setSelectedManager(e.target.value)}
            aria-label="Filter by reporting manager"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="all">All Managers</option>
            {reportingManagers.map((mgr) => (
              <option key={mgr} value={mgr}>
                {mgr}
              </option>
            ))}
          </select>

          <select
            value={selectedEmploymentType}
            onChange={(e) =>
              setSelectedEmploymentType(e.target.value as 'all' | Employee['employmentType'])
            }
            aria-label="Filter by employment type"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="all">All Employment Types</option>
            <option value="Full-time">Full-Time</option>
            <option value="Probation">Probation</option>
            <option value="Contract">Contract</option>
            <option value="Intern">Intern</option>
          </select>

          <select
            value={selectedEmploymentStatus}
            onChange={(e) =>
              setSelectedEmploymentStatus(e.target.value as 'all' | DisplayStatus)
            }
            aria-label="Filter by employment status"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="all">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Probation">Probation</option>
            <option value="On Leave">On Leave</option>
            <option value="Inactive">Inactive</option>
          </select>
        </div>
      </div>

      {/* Employee Directory Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                <th className="py-2.5 px-4 font-semibold whitespace-nowrap">Employee</th>
                <th className="py-2.5 px-4 font-semibold whitespace-nowrap">Employee ID / Code</th>
                <th className="py-2.5 px-4 font-semibold whitespace-nowrap">Department</th>
                <th className="py-2.5 px-4 font-semibold whitespace-nowrap">Designation</th>
                <th className="py-2.5 px-4 font-semibold whitespace-nowrap">Branch</th>
                <th className="py-2.5 px-4 font-semibold whitespace-nowrap">Reporting Manager</th>
                <th className="py-2.5 px-4 font-semibold whitespace-nowrap">Employment Type</th>
                <th className="py-2.5 px-4 font-semibold whitespace-nowrap">Mapping</th>
                <th className="py-2.5 px-4 font-semibold whitespace-nowrap">Joining Date</th>
                <th className="py-2.5 px-4 font-semibold whitespace-nowrap">Status</th>
                <th className="py-2.5 px-4 font-semibold text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredEmployees.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-10 px-4 text-center text-slate-500 dark:text-slate-400">
                    No employees match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredEmployees.map((emp) => {
                  const displayStatus = getDisplayStatus(emp);
                  const showFallbackAvatar = !emp.avatarUrl || brokenAvatarIds[emp.id];
                  const isMenuOpen = openMenuEmpId === emp.id;
                  const empMapping =
                    employeeMappings[emp.id] ||
                    deriveInitialEmployeeMapping(
                      emp,
                      employees,
                      departmentMaster,
                      designationMaster,
                      shifts,
                      shiftAssignments,
                      kioskDevices,
                      provisioningRecords
                    );
                  const mappingStatus = computeEmployeeMappingStatus(
                    emp,
                    empMapping,
                    employees,
                    departmentMaster,
                    designationMaster,
                    shifts,
                    assets,
                    provisioningRecords,
                    employeeMappings
                  );
                  const isTopExec = Boolean(empMapping.isTopLevelExecutive);
                  const mgrLabel = mappingHelpers.managerLabel(empMapping.reportingManagerId, isTopExec);
                  const mappingBadgeCls =
                    mappingStatus.overallStatus === 'Fully Mapped'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                      : mappingStatus.overallStatus === 'Partially Mapped'
                      ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
                      : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800';

                  return (
                    <tr
                      key={emp.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2.5 min-w-44">
                          {showFallbackAvatar ? (
                            <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-semibold flex items-center justify-center shrink-0">
                              {getInitials(emp.fullName)}
                            </div>
                          ) : (
                            <img
                              src={emp.avatarUrl}
                              alt={emp.fullName}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenAvatarIds((prev) => ({ ...prev, [emp.id]: true }))
                              }
                              className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900 dark:text-white truncate">
                              {emp.fullName}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                              {emp.employeeCode}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        <div>{emp.id}</div>
                        <div className="text-[10px] text-slate-400">{emp.employeeCode}</div>
                      </td>

                      <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300 max-w-48 truncate">
                        {emp.department}
                      </td>

                      <td className="py-2.5 px-4 text-slate-700 dark:text-slate-300 max-w-48 truncate">
                        {emp.designation}
                      </td>

                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {emp.branchMappingRequired || !getBranchById(emp.branchId || emp.branch) ? (
                          <span className="inline-block px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800 text-[11px] font-medium">
                            Branch Mapping Required
                          </span>
                        ) : (
                          <div>{getBranchNameById(emp.branchId || emp.branch)}</div>
                        )}
                      </td>

                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300 max-w-44 truncate">
                        {mgrLabel}
                      </td>

                      <td className="py-2.5 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {emp.employmentType}
                      </td>

                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <button
                            type="button"
                            onClick={() => openEmployeeMappingFor({ employeeId: emp.id })}
                            title="Open Employee Mapping for this employee"
                            className={`inline-block px-2 py-0.5 rounded border text-[11px] font-medium hover:opacity-80 transition-opacity ${mappingBadgeCls}`}
                          >
                            {mappingStatus.overallStatus}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEmployeeMappingFor({ employeeId: emp.id, tab: 'statutory' })}
                            title="Configure PF & ESI Statutory Mapping"
                            className="text-[10px] font-mono text-slate-500 hover:text-indigo-600 transition-colors"
                          >
                            PF: {empMapping.pfApplicable ? 'Yes' : 'No'} · ESI: {empMapping.esiApplicable ? 'Yes' : 'No'}
                          </button>
                        </div>
                      </td>

                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {emp.joiningDate || emp.dateOfJoining}
                      </td>

                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 rounded border text-[11px] font-medium ${STATUS_BADGE_CLS[displayStatus]}`}
                        >
                          {displayStatus}
                        </span>
                      </td>

                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1 relative">
                          {canViewDossier && (
                            <button
                              type="button"
                              onClick={() => openDossier(emp)}
                              className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 font-medium text-[11px] transition-colors whitespace-nowrap shrink-0"
                            >
                              View
                            </button>
                          )}

                          {(canEditEmployee || canDeleteEmployee) && (
                            <div
                              className="relative"
                              ref={isMenuOpen ? menuContainerRef : undefined}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenMenuEmpId((prev) => (prev === emp.id ? null : emp.id))
                                }
                                aria-label={`More actions for ${emp.fullName}`}
                                className="p-1.5 rounded-md text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                              >
                                <MoreVertical className="w-3.5 h-3.5" />
                              </button>

                              {isMenuOpen && (
                                <div className="absolute right-0 mt-1 w-36 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg py-1 z-30 text-left">
                                  {canEditEmployee && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => handleOpenEdit(emp)}
                                        className="w-full px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-left"
                                      >
                                        Edit
                                      </button>
                                      {canActorChangeEmployeeRole(
                                        effectiveRole,
                                        rolePermissions,
                                        resolveCanonicalEmployeeRole(emp)
                                      ).allowed && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setOpenMenuEmpId(null);
                                            setRoleChangeEmployee(emp);
                                          }}
                                          className="w-full px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-left"
                                        >
                                          Change Role
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => handleToggleActiveStatus(emp)}
                                        className={`w-full px-3 py-1.5 text-xs text-left hover:bg-slate-50 dark:hover:bg-slate-800 ${
                                          displayStatus === 'Inactive'
                                            ? 'text-emerald-600 dark:text-emerald-400'
                                            : 'text-rose-600 dark:text-rose-400'
                                        }`}
                                      >
                                        {displayStatus === 'Inactive' ? 'Activate' : 'Deactivate'}
                                      </button>
                                    </>
                                  )}
                                  {canDeleteEmployee && (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteEmployee(emp)}
                                      className="w-full px-3 py-1.5 text-xs text-left text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-1.5"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      Delete
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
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

      {/* Add Employee Modal */}
      <AddEmployeeModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onStartOnboarding={() => {
          setIsAddModalOpen(false);
          setActiveModule('onboarding');
        }}
      />

      {/* Edit Employee Modal */}
      {editingEmployee && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-lg max-h-[92vh] flex flex-col shadow-xl overflow-hidden text-xs">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Edit Employee Details
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {editingEmployee.employeeCode}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingEmployee(null)}
                aria-label="Close edit modal"
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-5 space-y-3.5 overflow-y-auto">
              {/* Employee Profile Photograph & Face Registration */}
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <img
                    src={editingEmployee.avatarUrl}
                    alt={editingEmployee.fullName}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                  <div className="flex-1 space-y-1.5">
                    <div className="font-medium text-slate-800 dark:text-slate-200">
                      Employee Profile Photograph
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsEditCameraOpen(true)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white font-medium text-[11px]"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        Take Photo with Camera
                      </button>
                      <button
                        type="button"
                        onClick={() => editPhotoInputRef.current?.click()}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium text-[11px]"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Upload Image File
                      </button>
                      <input
                        ref={editPhotoInputRef}
                        type="file"
                        accept="image/png, image/jpeg, image/jpg, image/webp"
                        className="hidden"
                        onChange={handleEditPhotoUpload}
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-slate-200 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px]">
                    {editingEmployee.faceRegistered ? (
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                        <UserCheck className="w-3.5 h-3.5" />
                        Face Registered ✓
                      </span>
                    ) : (
                      <span className="text-slate-500 dark:text-slate-400">
                        Face Verification: Not registered
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsEditFaceModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 hover:bg-blue-100 font-medium text-[11px]"
                  >
                    <ScanFace className="w-3.5 h-3.5" />
                    {editingEmployee.faceRegistered ? 'Retake / Update Face' : 'Register Face'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingEmployee.fullName}
                    onChange={(e) =>
                      setEditingEmployee({ ...editingEmployee, fullName: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Designation *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingEmployee.designation}
                    onChange={(e) =>
                      setEditingEmployee({ ...editingEmployee, designation: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Department
                  </label>
                  <select
                    value={editingEmployee.department}
                    onChange={(e) =>
                      setEditingEmployee({ ...editingEmployee, department: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Assigned Branch
                  </label>
                  <select
                    value={editingEmployee.branch}
                    onChange={(e) =>
                      setEditingEmployee({
                        ...editingEmployee,
                        branch: e.target.value as BranchLocation,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {branches
                      .filter((b) => b.status === 'Active')
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {editingEmployee.branch !== editingEmployee.initialBranch && (
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Branch Transfer Reason (Audit Log)
                  </label>
                  <input
                    type="text"
                    value={editingEmployee.branchChangeReason}
                    onChange={(e) =>
                      setEditingEmployee({
                        ...editingEmployee,
                        branchChangeReason: e.target.value,
                      })
                    }
                    placeholder={`Reason for transfer from ${getBranchNameById(editingEmployee.initialBranch)} to ${getBranchNameById(editingEmployee.branch)}`}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Employment Type
                  </label>
                  <select
                    value={editingEmployee.employmentType}
                    onChange={(e) =>
                      setEditingEmployee({
                        ...editingEmployee,
                        employmentType: e.target.value as Employee['employmentType'],
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Full-time">Full-Time</option>
                    <option value="Probation">Probation</option>
                    <option value="Contract">Contract</option>
                    <option value="Intern">Intern</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Status
                  </label>
                  <select
                    value={editingEmployee.status}
                    onChange={(e) =>
                      setEditingEmployee({
                        ...editingEmployee,
                        status: e.target.value as Employee['status'],
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Active">Active</option>
                    <option value="Probation">Probation</option>
                    <option value="On Leave">On Leave</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Joining Date
                  </label>
                  <input
                    type="date"
                    value={editingEmployee.joiningDate}
                    onChange={(e) =>
                      setEditingEmployee({ ...editingEmployee, joiningDate: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={editingEmployee.email}
                    onChange={(e) =>
                      setEditingEmployee({ ...editingEmployee, email: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Phone
                  </label>
                  <input
                    type="text"
                    value={editingEmployee.phone}
                    onChange={(e) =>
                      setEditingEmployee({ ...editingEmployee, phone: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Reporting Manager
                </label>
                <input
                  type="text"
                  value={editingEmployee.reportingManager}
                  onChange={(e) =>
                    setEditingEmployee({
                      ...editingEmployee,
                      reportingManager: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingEmployee(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingEmployee && (
        <>
          <WebcamCaptureModal
            isOpen={isEditCameraOpen}
            onClose={() => setIsEditCameraOpen(false)}
            onCapture={(imgData) => {
              setEditingEmployee((prev) => (prev ? { ...prev, avatarUrl: imgData } : null));
              setIsEditCameraOpen(false);
            }}
            title="Update Employee Profile Photograph"
            subTitle="Capture a clear profile photograph for directory display"
            employeeName={editingEmployee.fullName}
          />

          <FaceVerificationModal
            isOpen={isEditFaceModalOpen}
            intent="register"
            employeeId={editingEmployee.id}
            employeeName={editingEmployee.fullName}
            employeeCode={editingEmployee.employeeCode}
            onClose={() => setIsEditFaceModalOpen(false)}
            onFaceRegistered={(template) => {
              setEditingEmployee((prev) =>
                prev ? { ...prev, faceRegistered: true } : null
              );
              updateEmployee(editingEmployee.id, {
                faceRegistered: true,
                faceTemplate: {
                  descriptor: template.descriptor,
                  thumbnailUrl: template.thumbnailUrl,
                  registeredAt: template.registeredAt,
                  updatedAt: template.updatedAt,
                },
              });
            }}
          />
        </>
      )}
      {roleChangeEmployee && (
        <ChangeRoleModal
          employee={roleChangeEmployee}
          isOpen={Boolean(roleChangeEmployee)}
          onClose={() => setRoleChangeEmployee(null)}
        />
      )}
    </div>
  );
};
