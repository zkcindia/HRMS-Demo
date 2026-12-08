import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  History,
  Laptop,
  Network,
  Plus,
  RotateCcw,
  Save,
  ShieldCheck,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import {
  BranchLocation,
  Employee,
  EmployeeMappingUpdatePayload,
  SalaryPaymentMethod,
} from '../../types/hrms';
import { CANONICAL_BRANCHES, getBranchNameById } from '../../utils/branchMaster';
import {
  CANONICAL_ATTENDANCE_GROUPS,
  CANONICAL_COST_CENTERS,
  CANONICAL_HOLIDAY_CALENDARS,
  CANONICAL_LEAVE_POLICY_BUNDLES,
  CANONICAL_PAYROLL_GROUPS,
  CANONICAL_WORK_LOCATIONS,
  ESI_CONTRIBUTION_BASES,
  PF_CONTRIBUTION_BASES,
  SALARY_STRUCTURES,
  WEEKLY_OFF_POLICIES,
  computeEmployeeMappingStatus,
  deriveInitialEmployeeMapping,
  formatMappingDateHuman,
  getDefaultWorkLocationForBranch,
  getEmployeeAssignedAssets,
  getMasterDisplayHelpers,
} from '../../utils/employeeMappingEngine';
import {
  DEFAULT_STATUTORY_CONFIG,
  calculateStatutoryContributions,
  maskAccountNumber,
} from '../../utils/payrollEngine';
import { EsiContributionBasis, PfContributionBasis, StatutoryDisplayStatus } from '../../types/hrms';

export type MappingEditorTab =
  | 'org'
  | 'payroll'
  | 'statutory'
  | 'attendance'
  | 'leave'
  | 'assets'
  | 'team'
  | 'history';

interface EmployeeMappingEditorProps {
  employee: Employee;
  embedded?: boolean;
  initialTab?: MappingEditorTab;
  onClose?: () => void;
  onOpenEmployee?: (employeeId: string) => void;
}

const statutoryStatusBadgeClass = (status: StatutoryDisplayStatus) => {
  switch (status) {
    case 'Enabled':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Disabled':
      return 'bg-slate-100 text-slate-600 border-slate-200';
    case 'Not Configured':
    default:
      return 'bg-amber-50 text-amber-700 border-amber-200';
  }
};

const subStatusBadgeClass = (status: 'Mapped' | 'Partial' | 'Not Mapped' | 'Exempt' | 'No Assets') => {
  switch (status) {
    case 'Mapped':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Partial':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'Exempt':
      return 'bg-slate-100 text-slate-600 border-slate-200';
    case 'No Assets':
      return 'bg-slate-50 text-slate-600 border-slate-200';
    case 'Not Mapped':
    default:
      return 'bg-rose-50 text-rose-700 border-rose-200';
  }
};

const overallStatusBadgeClass = (status: 'Fully Mapped' | 'Partially Mapped' | 'Not Mapped') => {
  switch (status) {
    case 'Fully Mapped':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Partially Mapped':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'Not Mapped':
    default:
      return 'bg-rose-50 text-rose-700 border-rose-200';
  }
};

export const EmployeeMappingEditor: React.FC<EmployeeMappingEditorProps> = ({
  employee,
  embedded = false,
  initialTab,
  onClose,
  onOpenEmployee,
}) => {
  const {
    employees,
    departmentMaster,
    designationMaster,
    shifts,
    shiftAssignments,
    kioskDevices,
    assets,
    provisioningRecords,
    employeeMappings,
    employeeMappingHistory,
    saveEmployeeMapping,
    assignAsset,
    returnAsset,
    statutoryPayrollConfig,
  } = useHRMS();
  const { roleGroup, can } = useRbac();

  const todayStr = new Date().toISOString().split('T')[0];

  const canEditOrgAttendanceLeave =
    (roleGroup === 'super_admin' ||
      roleGroup === 'hr_manager' ||
      (can('employee_mapping', 'edit') && roleGroup !== 'finance_manager')) &&
    roleGroup !== 'employee' &&
    roleGroup !== 'manager';

  const canEditPayroll =
    canEditOrgAttendanceLeave || (roleGroup === 'finance_manager' && can('employee_mapping', 'edit'));

  const [activeTab, setActiveTab] = useState<MappingEditorTab>(
    initialTab || (roleGroup === 'finance_manager' ? 'payroll' : 'org')
  );

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab, employee.id]);

  const currentMapping = useMemo(() => {
    return (
      employeeMappings[employee.id] ||
      deriveInitialEmployeeMapping(
        employee,
        employees,
        departmentMaster,
        designationMaster,
        shifts,
        shiftAssignments,
        kioskDevices,
        provisioningRecords,
        statutoryPayrollConfig
      )
    );
  }, [
    employee,
    employeeMappings,
    employees,
    departmentMaster,
    designationMaster,
    shifts,
    shiftAssignments,
    kioskDevices,
    provisioningRecords,
    statutoryPayrollConfig,
  ]);

  const statusSummary = useMemo(
    () =>
      computeEmployeeMappingStatus(
        employee,
        currentMapping,
        employees,
        departmentMaster,
        designationMaster,
        shifts,
        assets,
        provisioningRecords,
        employeeMappings
      ),
    [
      employee,
      currentMapping,
      employees,
      departmentMaster,
      designationMaster,
      shifts,
      assets,
      provisioningRecords,
      employeeMappings,
    ]
  );

  const helpers = useMemo(
    () => getMasterDisplayHelpers(employees, departmentMaster, designationMaster, shifts),
    [employees, departmentMaster, designationMaster, shifts]
  );

  // Local form states synced whenever employee/currentMapping changes
  const [orgForm, setOrgForm] = useState({
    departmentId: currentMapping.departmentId || '',
    designationId: currentMapping.designationId || '',
    branchId: (currentMapping.branchId || employee.branch || '') as BranchLocation | '',
    workLocationId: currentMapping.workLocationId || '',
    reportingManagerId: currentMapping.reportingManagerId || '',
    effectiveFrom: todayStr,
    reason: '',
  });

  const [payrollForm, setPayrollForm] = useState({
    payrollEligible: currentMapping.payrollEligible,
    payrollGroupId: currentMapping.payrollGroupId || '',
    salaryStructure: currentMapping.salaryStructure || '',
    salaryCycle: currentMapping.salaryCycle || 'Monthly',
    paymentMethod: (currentMapping.paymentMethod || 'Bank Transfer') as SalaryPaymentMethod,
    pfApplicable: currentMapping.pfApplicable,
    esiApplicable: currentMapping.esiApplicable,
    ptApplicable: currentMapping.ptApplicable,
    taxRegime: (currentMapping.taxRegime || 'New') as 'Old' | 'New',
    costCenterId: currentMapping.costCenterId || '',
    payrollBranchId: (currentMapping.payrollBranchId || currentMapping.branchId || employee.branch || '') as
      | BranchLocation
      | '',
    effectiveFrom: todayStr,
    reason: '',
  });

  const [attendanceForm, setAttendanceForm] = useState({
    attendanceEligible: currentMapping.attendanceEligible,
    attendanceGroupId: currentMapping.attendanceGroupId || '',
    shiftId: currentMapping.shiftId || '',
    weeklyOffPolicy: currentMapping.weeklyOffPolicy || WEEKLY_OFF_POLICIES[0],
    attendanceLocationId: currentMapping.attendanceLocationId || currentMapping.workLocationId || '',
    biometricDeviceId: currentMapping.biometricDeviceId || '',
    workSchedule: currentMapping.workSchedule || '',
    effectiveFrom: todayStr,
    reason: '',
  });

  const [leaveForm, setLeaveForm] = useState({
    leaveEligible: currentMapping.leaveEligible,
    leavePolicyId: currentMapping.leavePolicyId || '',
    leaveGroupId: currentMapping.leaveGroupId || '',
    holidayCalendarId: currentMapping.holidayCalendarId || '',
    accrualPolicy: currentMapping.accrualPolicy || '',
    carryForwardPolicy: currentMapping.carryForwardPolicy || '',
    effectiveFrom: todayStr,
    reason: '',
  });

  const [statutoryForm, setStatutoryForm] = useState({
    pfApplicable: currentMapping.pfApplicable,
    pfMemberId: currentMapping.pfMemberId || employee.pfMemberId || '',
    pfUanNumber: currentMapping.pfUanNumber || employee.pfUanNumber || '',
    pfJoiningDate: currentMapping.pfJoiningDate || employee.pfJoiningDate || employee.joiningDate || '',
    pfContributionBasis: (currentMapping.pfContributionBasis || employee.pfContributionBasis || statutoryPayrollConfig.defaultPfContributionBasis || 'Basic') as PfContributionBasis,
    pfWage: String(currentMapping.pfWage ?? employee.pfWage ?? employee.basicSalary ?? 0),
    employeePfRate: String(currentMapping.employeePfRate ?? employee.employeePfRate ?? statutoryPayrollConfig.defaultEmployeePfRate),
    employerPfRate: String(currentMapping.employerPfRate ?? employee.employerPfRate ?? statutoryPayrollConfig.defaultEmployerPfRate),
    epsApplicable: currentMapping.epsApplicable ?? employee.epsApplicable ?? statutoryPayrollConfig.defaultEpsApplicable ?? true,
    pfEstablishmentCode: currentMapping.pfEstablishmentCode || employee.pfEstablishmentCode || statutoryPayrollConfig.pfEstablishmentCode || 'KN/BLR/0084521',
    esiApplicable: currentMapping.esiApplicable,
    esiNumber: currentMapping.esiNumber || employee.esiNumber || '',
    esiJoiningDate: currentMapping.esiJoiningDate || employee.esiJoiningDate || employee.joiningDate || '',
    esiContributionBasis: (currentMapping.esiContributionBasis || employee.esiContributionBasis || 'Gross Salary') as EsiContributionBasis,
    esiWage: String(currentMapping.esiWage ?? employee.esiWage ?? employee.grossSalary ?? 0),
    employeeEsiRate: String(currentMapping.employeeEsiRate ?? employee.employeeEsiRate ?? statutoryPayrollConfig.defaultEmployeeEsiRate),
    employerEsiRate: String(currentMapping.employerEsiRate ?? employee.employerEsiRate ?? statutoryPayrollConfig.defaultEmployerEsiRate),
    effectiveFrom: todayStr,
    reason: '',
  });

  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [assetCondition, setAssetCondition] = useState<'Excellent' | 'Good' | 'Fair'>('Good');
  const [assetRemarks, setAssetRemarks] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setFormError(null);
    setOrgForm({
      departmentId: currentMapping.departmentId || '',
      designationId: currentMapping.designationId || '',
      branchId: (currentMapping.branchId || employee.branch || '') as BranchLocation | '',
      workLocationId: currentMapping.workLocationId || '',
      reportingManagerId: currentMapping.reportingManagerId || '',
      effectiveFrom: todayStr,
      reason: '',
    });
    setPayrollForm({
      payrollEligible: currentMapping.payrollEligible,
      payrollGroupId: currentMapping.payrollGroupId || '',
      salaryStructure: currentMapping.salaryStructure || '',
      salaryCycle: currentMapping.salaryCycle || 'Monthly',
      paymentMethod: (currentMapping.paymentMethod || 'Bank Transfer') as SalaryPaymentMethod,
      pfApplicable: currentMapping.pfApplicable,
      esiApplicable: currentMapping.esiApplicable,
      ptApplicable: currentMapping.ptApplicable,
      taxRegime: (currentMapping.taxRegime || 'New') as 'Old' | 'New',
      costCenterId: currentMapping.costCenterId || '',
      payrollBranchId: (currentMapping.payrollBranchId || currentMapping.branchId || employee.branch || '') as
        | BranchLocation
        | '',
      effectiveFrom: todayStr,
      reason: '',
    });
    setStatutoryForm({
      pfApplicable: currentMapping.pfApplicable,
      pfMemberId: currentMapping.pfMemberId || employee.pfMemberId || '',
      pfUanNumber: currentMapping.pfUanNumber || employee.pfUanNumber || '',
      pfJoiningDate: currentMapping.pfJoiningDate || employee.pfJoiningDate || employee.joiningDate || '',
      pfContributionBasis: (currentMapping.pfContributionBasis || employee.pfContributionBasis || statutoryPayrollConfig.defaultPfContributionBasis || 'Basic') as PfContributionBasis,
      pfWage: String(currentMapping.pfWage ?? employee.pfWage ?? employee.basicSalary ?? 0),
      employeePfRate: String(currentMapping.employeePfRate ?? employee.employeePfRate ?? statutoryPayrollConfig.defaultEmployeePfRate),
      employerPfRate: String(currentMapping.employerPfRate ?? employee.employerPfRate ?? statutoryPayrollConfig.defaultEmployerPfRate),
      epsApplicable: currentMapping.epsApplicable ?? employee.epsApplicable ?? statutoryPayrollConfig.defaultEpsApplicable ?? true,
      pfEstablishmentCode: currentMapping.pfEstablishmentCode || employee.pfEstablishmentCode || statutoryPayrollConfig.pfEstablishmentCode || 'KN/BLR/0084521',
      esiApplicable: currentMapping.esiApplicable,
      esiNumber: currentMapping.esiNumber || employee.esiNumber || '',
      esiJoiningDate: currentMapping.esiJoiningDate || employee.esiJoiningDate || employee.joiningDate || '',
      esiContributionBasis: (currentMapping.esiContributionBasis || employee.esiContributionBasis || 'Gross Salary') as EsiContributionBasis,
      esiWage: String(currentMapping.esiWage ?? employee.esiWage ?? employee.grossSalary ?? 0),
      employeeEsiRate: String(currentMapping.employeeEsiRate ?? employee.employeeEsiRate ?? statutoryPayrollConfig.defaultEmployeeEsiRate),
      employerEsiRate: String(currentMapping.employerEsiRate ?? employee.employerEsiRate ?? statutoryPayrollConfig.defaultEmployerEsiRate),
      effectiveFrom: todayStr,
      reason: '',
    });
    setAttendanceForm({
      attendanceEligible: currentMapping.attendanceEligible,
      attendanceGroupId: currentMapping.attendanceGroupId || '',
      shiftId: currentMapping.shiftId || '',
      weeklyOffPolicy: currentMapping.weeklyOffPolicy || WEEKLY_OFF_POLICIES[0],
      attendanceLocationId: currentMapping.attendanceLocationId || currentMapping.workLocationId || '',
      biometricDeviceId: currentMapping.biometricDeviceId || '',
      workSchedule: currentMapping.workSchedule || '',
      effectiveFrom: todayStr,
      reason: '',
    });
    setLeaveForm({
      leaveEligible: currentMapping.leaveEligible,
      leavePolicyId: currentMapping.leavePolicyId || '',
      leaveGroupId: currentMapping.leaveGroupId || '',
      holidayCalendarId: currentMapping.holidayCalendarId || '',
      accrualPolicy: currentMapping.accrualPolicy || '',
      carryForwardPolicy: currentMapping.carryForwardPolicy || '',
      effectiveFrom: todayStr,
      reason: '',
    });
  }, [employee, currentMapping, todayStr]);

  const liveStatutoryPreview = useMemo(
    () =>
      calculateStatutoryContributions({
        basic: employee.basicSalary || 0,
        grossEarnings: employee.grossSalary || 0,
        pfApplicable: statutoryForm.pfApplicable,
        pfContributionBasis: statutoryForm.pfContributionBasis,
        pfWage: Number(statutoryForm.pfWage) || 0,
        employeePfRate: Number(statutoryForm.employeePfRate) || 0,
        employerPfRate: Number(statutoryForm.employerPfRate) || 0,
        epsApplicable: statutoryForm.epsApplicable,
        esiApplicable: statutoryForm.esiApplicable,
        esiContributionBasis: statutoryForm.esiContributionBasis,
        esiWage: Number(statutoryForm.esiWage) || 0,
        employeeEsiRate: Number(statutoryForm.employeeEsiRate) || 0,
        employerEsiRate: Number(statutoryForm.employerEsiRate) || 0,
        config: statutoryPayrollConfig,
      }),
    [employee.basicSalary, employee.grossSalary, statutoryForm, statutoryPayrollConfig]
  );

  // Eligible reporting managers (exclude self & exited/terminated/inactive employees)
  const managerOptions = useMemo(
    () =>
      employees.filter(
        (e) =>
          e.id !== employee.id &&
          !['Exited', 'Terminated', 'Resigned', 'Inactive'].includes(e.status)
      ),
    [employees, employee.id]
  );

  // Dynamically computed Direct Reports via canonical reportingManagerId === employee.id
  const directReports = useMemo(
    () =>
      employees.filter((e) => {
        if (e.id === employee.id) return false;
        const mapRec = employeeMappings[e.id];
        if (mapRec) return mapRec.reportingManagerId === employee.id;
        return e.reportingManagerId === employee.id;
      }),
    [employees, employeeMappings, employee.id]
  );

  const reportingManagerEmp = useMemo(
    () => employees.find((e) => e.id === currentMapping.reportingManagerId) || null,
    [employees, currentMapping.reportingManagerId]
  );

  // Live assigned assets from canonical Asset Inventory + Provisioning
  const assignedAssets = useMemo(
    () => getEmployeeAssignedAssets(employee.id, assets, provisioningRecords),
    [employee.id, assets, provisioningRecords]
  );

  const availableInventoryAssets = useMemo(
    () => assets.filter((a) => a.status === 'Available'),
    [assets]
  );

  const employeeHistory = useMemo(
    () => employeeMappingHistory.filter((h) => h.employeeId === employee.id),
    [employeeMappingHistory, employee.id]
  );

  const pendingFutureChanges = useMemo(
    () => (currentMapping.pendingChanges || []).filter((p) => !p.applied),
    [currentMapping.pendingChanges]
  );

  const handleSaveOrg = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const payload: Partial<EmployeeMappingUpdatePayload> = {
      departmentId: orgForm.departmentId || undefined,
      designationId: orgForm.designationId || undefined,
      branchId: (orgForm.branchId || undefined) as BranchLocation | undefined,
      workLocationId: orgForm.workLocationId || undefined,
      reportingManagerId: orgForm.reportingManagerId,
    };
    const res = saveEmployeeMapping(employee.id, payload, {
      effectiveFrom: orgForm.effectiveFrom || todayStr,
      reason: orgForm.reason || 'Organizational mapping updated',
      section: 'Organizational',
    });
    if (!res.success && res.error) setFormError(res.error);
    else setOrgForm((prev) => ({ ...prev, reason: '' }));
  };

  const handleSavePayroll = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const payload: Partial<EmployeeMappingUpdatePayload> = {
      payrollEligible: payrollForm.payrollEligible,
      payrollGroupId: payrollForm.payrollGroupId || undefined,
      salaryStructure: payrollForm.salaryStructure || undefined,
      salaryCycle: payrollForm.salaryCycle,
      paymentMethod: payrollForm.paymentMethod,
      pfApplicable: payrollForm.pfApplicable,
      esiApplicable: payrollForm.esiApplicable,
      ptApplicable: payrollForm.ptApplicable,
      taxRegime: payrollForm.taxRegime,
      costCenterId: payrollForm.costCenterId || undefined,
      payrollBranchId: (payrollForm.payrollBranchId || undefined) as BranchLocation | undefined,
    };
    const res = saveEmployeeMapping(employee.id, payload, {
      effectiveFrom: payrollForm.effectiveFrom || todayStr,
      reason: payrollForm.reason || 'Payroll mapping updated',
      section: 'Payroll',
    });
    if (!res.success && res.error) setFormError(res.error);
    else setPayrollForm((prev) => ({ ...prev, reason: '' }));
  };

  const handleSaveAttendance = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const payload: Partial<EmployeeMappingUpdatePayload> = {
      attendanceEligible: attendanceForm.attendanceEligible,
      attendanceGroupId: attendanceForm.attendanceGroupId || undefined,
      shiftId: attendanceForm.shiftId || undefined,
      weeklyOffPolicy: attendanceForm.weeklyOffPolicy || undefined,
      attendanceLocationId: attendanceForm.attendanceLocationId || undefined,
      biometricDeviceId: attendanceForm.biometricDeviceId || undefined,
      workSchedule: attendanceForm.workSchedule || undefined,
    };
    const res = saveEmployeeMapping(employee.id, payload, {
      effectiveFrom: attendanceForm.effectiveFrom || todayStr,
      reason: attendanceForm.reason || 'Attendance & shift mapping updated',
      section: 'Attendance',
    });
    if (!res.success && res.error) setFormError(res.error);
    else setAttendanceForm((prev) => ({ ...prev, reason: '' }));
  };

  const handleSaveLeave = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const payload: Partial<EmployeeMappingUpdatePayload> = {
      leaveEligible: leaveForm.leaveEligible,
      leavePolicyId: leaveForm.leavePolicyId || undefined,
      leaveGroupId: leaveForm.leaveGroupId || undefined,
      holidayCalendarId: leaveForm.holidayCalendarId || undefined,
      accrualPolicy: leaveForm.accrualPolicy || undefined,
      carryForwardPolicy: leaveForm.carryForwardPolicy || undefined,
    };
    const res = saveEmployeeMapping(employee.id, payload, {
      effectiveFrom: leaveForm.effectiveFrom || todayStr,
      reason: leaveForm.reason || 'Leave policy & holiday calendar mapping updated',
      section: 'Leave',
    });
    if (!res.success && res.error) setFormError(res.error);
    else setLeaveForm((prev) => ({ ...prev, reason: '' }));
  };

  const handleSaveStatutory = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const payload: Partial<EmployeeMappingUpdatePayload> = {
      pfApplicable: statutoryForm.pfApplicable,
      pfMemberId: statutoryForm.pfApplicable ? statutoryForm.pfMemberId.trim() : currentMapping.pfMemberId,
      pfUanNumber: statutoryForm.pfApplicable ? statutoryForm.pfUanNumber.trim() : currentMapping.pfUanNumber,
      pfJoiningDate: statutoryForm.pfApplicable ? statutoryForm.pfJoiningDate : currentMapping.pfJoiningDate,
      pfContributionBasis: statutoryForm.pfContributionBasis,
      pfWage: Number(statutoryForm.pfWage) || 0,
      employeePfRate: Number(statutoryForm.employeePfRate) || 0,
      employerPfRate: Number(statutoryForm.employerPfRate) || 0,
      epsApplicable: statutoryForm.epsApplicable,
      pfEstablishmentCode: statutoryForm.pfEstablishmentCode.trim(),
      esiApplicable: statutoryForm.esiApplicable,
      esiNumber: statutoryForm.esiApplicable ? statutoryForm.esiNumber.trim() : currentMapping.esiNumber,
      esiJoiningDate: statutoryForm.esiApplicable ? statutoryForm.esiJoiningDate : currentMapping.esiJoiningDate,
      esiContributionBasis: statutoryForm.esiContributionBasis,
      esiWage: Number(statutoryForm.esiWage) || 0,
      employeeEsiRate: Number(statutoryForm.employeeEsiRate) || 0,
      employerEsiRate: Number(statutoryForm.employerEsiRate) || 0,
    };
    const res = saveEmployeeMapping(employee.id, payload, {
      effectiveFrom: statutoryForm.effectiveFrom || todayStr,
      reason: statutoryForm.reason || 'PF & ESI statutory mapping updated',
      section: 'PF & ESI',
      validateStatutoryDetails: true,
    });
    if (!res.success && res.error) setFormError(res.error);
    else setStatutoryForm((prev) => ({ ...prev, reason: '' }));
  };

  const handleAssignAsset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAssetId) return;
    assignAsset({
      assetId: selectedAssetId,
      employeeId: employee.id,
      department: employee.department,
      condition: assetCondition,
      remarks: assetRemarks.trim() || `Assigned via Employee Mapping (${employee.id})`,
    });
    setSelectedAssetId('');
    setAssetRemarks('');
  };

  const tabs: Array<{ id: MappingEditorTab; label: string; icon: React.ElementType; badge?: string }> = [
    { id: 'org', label: 'Organizational', icon: Building2 },
    { id: 'payroll', label: 'Payroll', icon: Banknote },
    { id: 'statutory', label: 'Statutory / PF & ESI', icon: ShieldCheck },
    { id: 'attendance', label: 'Attendance', icon: Clock },
    { id: 'leave', label: 'Leave', icon: CalendarDays },
    {
      id: 'assets',
      label: 'Assets',
      icon: Laptop,
      badge: String(assignedAssets.filter((a) => a.status === 'Assigned' || a.status === 'Pending Acknowledgement').length),
    },
    {
      id: 'team',
      label: 'Team & Manager',
      icon: Users,
      badge: String(directReports.length),
    },
    {
      id: 'history',
      label: 'History',
      icon: History,
      badge: String(employeeHistory.length),
    },
  ];

  const initials = employee.fullName
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className={embedded ? 'space-y-4' : 'flex flex-col max-h-[90vh]'}>
      {/* Canonical Employee Information Header */}
      <div
        className={
          embedded
            ? 'bg-white border border-slate-200 rounded-xl p-4'
            : 'bg-slate-50 border-b border-slate-200 px-6 py-4 flex-shrink-0'
        }
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {employee.avatarUrl ? (
              <img
                src={employee.avatarUrl}
                alt={employee.fullName}
                className="w-12 h-12 rounded-xl object-cover border border-slate-200"
              />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-indigo-50 text-indigo-700 font-bold text-sm flex items-center justify-center border border-indigo-200">
                {initials}
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">{employee.fullName}</h3>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                  {employee.id}
                </span>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                  {employee.employeeCode}
                </span>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${overallStatusBadgeClass(
                    statusSummary.overallStatus
                  )}`}
                >
                  {statusSummary.overallStatus} ({statusSummary.completedChecks}/{statusSummary.totalChecks})
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {employee.designation} · {employee.department} · {getBranchNameById(employee.branch, employee.branchName)} ·{' '}
                <span className="font-medium text-slate-700">{employee.employmentType}</span> ·{' '}
                <span className="font-medium text-slate-700">{employee.status}</span>
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {employee.email} · {employee.phone}
              </p>
            </div>
          </div>

          {!embedded && onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/70 transition-colors"
              aria-label="Close mapping editor"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Domain & Statutory Mapping Status Indicators */}
        <div className="mt-3 pt-3 border-t border-slate-200/80 flex flex-wrap items-center gap-2 text-[11px]">
          <span className={`px-2 py-0.5 rounded border font-medium ${subStatusBadgeClass(statusSummary.orgStatus)}`}>
            Org: {statusSummary.orgStatus}
          </span>
          <span className={`px-2 py-0.5 rounded border font-medium ${subStatusBadgeClass(statusSummary.payrollStatus)}`}>
            Payroll: {statusSummary.payrollStatus}
          </span>
          <button
            type="button"
            onClick={() => setActiveTab('statutory')}
            className={`px-2 py-0.5 rounded border font-medium hover:opacity-80 transition-opacity ${statutoryStatusBadgeClass(statusSummary.pfStatus)}`}
          >
            PF: {statusSummary.pfStatus}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('statutory')}
            className={`px-2 py-0.5 rounded border font-medium hover:opacity-80 transition-opacity ${statutoryStatusBadgeClass(statusSummary.esiStatus)}`}
          >
            ESI: {statusSummary.esiStatus}
          </button>
          <span
            className={`px-2 py-0.5 rounded border font-medium ${subStatusBadgeClass(statusSummary.attendanceStatus)}`}
          >
            Attendance: {statusSummary.attendanceStatus}
          </span>
          <span className={`px-2 py-0.5 rounded border font-medium ${subStatusBadgeClass(statusSummary.leaveStatus)}`}>
            Leave: {statusSummary.leaveStatus}
          </span>
          <span className={`px-2 py-0.5 rounded border font-medium ${subStatusBadgeClass(statusSummary.assetStatus)}`}>
            Assets: {statusSummary.assetStatus} ({statusSummary.activeAssetCount})
          </span>
          <span className="ml-auto text-[11px] text-slate-500">
            Effective From: <span className="font-semibold text-slate-700">{formatMappingDateHuman(currentMapping.effectiveFrom)}</span>
          </span>
        </div>

        {statusSummary.missingFields.length > 0 && (
          <div className="mt-2.5 flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
            <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Needs Mapping:</span> {statusSummary.missingFields.join(', ')}
            </div>
          </div>
        )}

        {pendingFutureChanges.length > 0 && (
          <div className="mt-2.5 rounded-lg bg-indigo-50 border border-indigo-200 px-3 py-2 text-xs text-indigo-800 space-y-1">
            <div className="font-semibold flex items-center gap-1.5">
              <CalendarDays className="w-3.5 h-3.5" />
              Scheduled Future Mapping Change(s)
            </div>
            {pendingFutureChanges.map((pc) => (
              <div key={pc.id} className="text-[11px] text-indigo-700">
                Effective <span className="font-semibold">{formatMappingDateHuman(pc.effectiveFrom)}</span> (current valid
                through {formatMappingDateHuman(pc.previousEffectiveUntil)}) · {pc.reason} · Scheduled by {pc.scheduledBy}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Sub-Tabs */}
      <div
        className={
          embedded
            ? 'flex flex-wrap gap-1.5 border-b border-slate-200 pb-2'
            : 'px-6 pt-3 border-b border-slate-200 bg-white flex flex-wrap gap-1.5 flex-shrink-0'
        }
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setFormError(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors ${
                isActive
                  ? 'border-indigo-600 text-indigo-700 bg-indigo-50/50'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
              {tab.badge !== undefined && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] bg-slate-100 text-slate-600">
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className={embedded ? 'bg-white border border-slate-200 rounded-xl p-5' : 'p-6 overflow-y-auto flex-1 bg-white'}>
        {formError && (
          <div className="mb-4 rounded-lg bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}

        {/* TAB 1: ORGANIZATIONAL MAPPING */}
        {activeTab === 'org' && (
          <form onSubmit={handleSaveOrg} className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-slate-900">Organizational Mapping</h4>
                <p className="text-xs text-slate-500">
                  Maps canonical Department ID, Designation ID, Branch ID, Work Location ID, and Reporting Manager ID.
                  Historical payroll & attendance snapshots are never modified.
                </p>
              </div>
              {!canEditOrgAttendanceLeave && (
                <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                  Read-Only ({roleGroup.replace('_', ' ')})
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Department (Master ID)
                </label>
                <select
                  value={orgForm.departmentId}
                  disabled={!canEditOrgAttendanceLeave}
                  onChange={(e) => setOrgForm((p) => ({ ...p, departmentId: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white disabled:bg-slate-50"
                >
                  <option value="">-- Needs Mapping --</option>
                  {departmentMaster
                    .filter((d) => d.active)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.id})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Designation (Master ID)
                </label>
                <select
                  value={orgForm.designationId}
                  disabled={!canEditOrgAttendanceLeave}
                  onChange={(e) => setOrgForm((p) => ({ ...p, designationId: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white disabled:bg-slate-50"
                >
                  <option value="">-- Needs Mapping --</option>
                  {designationMaster
                    .filter((d) => d.active)
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.id})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Assigned Branch (Branch Master)
                </label>
                <select
                  value={orgForm.branchId}
                  disabled={!canEditOrgAttendanceLeave}
                  onChange={(e) => {
                    const nextBr = e.target.value as BranchLocation | '';
                    const defaultLoc = nextBr ? getDefaultWorkLocationForBranch(nextBr)?.id || '' : '';
                    setOrgForm((p) => ({
                      ...p,
                      branchId: nextBr,
                      workLocationId: defaultLoc || p.workLocationId,
                    }));
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white disabled:bg-slate-50"
                >
                  <option value="">-- Needs Mapping --</option>
                  {CANONICAL_BRANCHES.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Work Location
                </label>
                <select
                  value={orgForm.workLocationId}
                  disabled={!canEditOrgAttendanceLeave}
                  onChange={(e) => setOrgForm((p) => ({ ...p, workLocationId: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white disabled:bg-slate-50"
                >
                  <option value="">-- Needs Mapping --</option>
                  {CANONICAL_WORK_LOCATIONS.filter((l) => l.active).map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name} · {loc.type} ({loc.id})
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Reporting Manager (Canonical Employee ID)
                </label>
                <select
                  value={orgForm.reportingManagerId}
                  disabled={!canEditOrgAttendanceLeave}
                  onChange={(e) => setOrgForm((p) => ({ ...p, reportingManagerId: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white disabled:bg-slate-50"
                >
                  <option value="">
                    {currentMapping.isTopLevelExecutive
                      ? '-- Executive Board / Top Head --'
                      : '-- Needs Mapping --'}
                  </option>
                  {managerOptions.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} ({m.id}) — {m.designation} ({m.department})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {canEditOrgAttendanceLeave && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Effective From Date
                  </label>
                  <input
                    type="date"
                    value={orgForm.effectiveFrom}
                    onChange={(e) => setOrgForm((p) => ({ ...p, effectiveFrom: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800"
                  />
                  {orgForm.effectiveFrom > todayStr && (
                    <p className="text-[11px] text-indigo-600 mt-1">
                      Future date: will be scheduled without changing active assignments today.
                    </p>
                  )}
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Change Reason / Audit Note
                  </label>
                  <input
                    type="text"
                    placeholder="e.g., Inter-branch transfer, promotion, reporting line realignment"
                    value={orgForm.reason}
                    onChange={(e) => setOrgForm((p) => ({ ...p, reason: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800"
                  />
                </div>
              </div>
            )}

            {canEditOrgAttendanceLeave && (
              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Organizational Mapping
                </button>
              </div>
            )}
          </form>
        )}

        {/* TAB 2: PAYROLL MAPPING */}
        {activeTab === 'payroll' && (
          <form onSubmit={handleSavePayroll} className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-slate-900">Payroll Mapping</h4>
                <p className="text-xs text-slate-500">
                  Links employee to Payroll Group, Salary Structure, Payment Method, Statutory flags, Cost Center, and Payroll Branch.
                </p>
              </div>
              {!canEditPayroll && (
                <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                  Read-Only
                </span>
              )}
            </div>

            {/* Canonical Bank Account Snapshot (Single Source of Truth from Employee Master) */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center">
                  <CreditCard className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-800">
                    Canonical Bank Account · {employee.bankName || 'Not Configured'}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    A/C: <span className="font-mono font-semibold">{maskAccountNumber(employee.accountNumber || '')}</span> · IFSC:{' '}
                    <span className="font-mono">{employee.ifscCode || '—'}</span> · Branch: {employee.bankBranch || '—'}
                  </div>
                </div>
              </div>
              <span
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${
                  employee.bankVerificationStatus === 'Verified'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border-amber-200'
                }`}
              >
                {employee.bankVerificationStatus || 'Pending Verification'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2 flex items-center gap-2">
                <input
                  id="payroll-eligible"
                  type="checkbox"
                  checked={payrollForm.payrollEligible}
                  disabled={!canEditPayroll}
                  onChange={(e) => setPayrollForm((p) => ({ ...p, payrollEligible: e.target.checked }))}
                  className="rounded border-slate-300 text-indigo-600"
                />
                <label htmlFor="payroll-eligible" className="text-xs font-semibold text-slate-800">
                  Payroll Eligible (Include employee in monthly payroll processing)
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Payroll Group</label>
                <select
                  value={payrollForm.payrollGroupId}
                  disabled={!canEditPayroll}
                  onChange={(e) => {
                    const pg = CANONICAL_PAYROLL_GROUPS.find((g) => g.id === e.target.value);
                    setPayrollForm((p) => ({
                      ...p,
                      payrollGroupId: e.target.value,
                      salaryCycle: pg?.salaryCycle || p.salaryCycle,
                      salaryStructure: pg?.defaultStructure || p.salaryStructure,
                    }));
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white disabled:bg-slate-50"
                >
                  <option value="">-- Needs Mapping --</option>
                  {CANONICAL_PAYROLL_GROUPS.filter((g) => g.active).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Salary Structure</label>
                <select
                  value={payrollForm.salaryStructure}
                  disabled={!canEditPayroll}
                  onChange={(e) => setPayrollForm((p) => ({ ...p, salaryStructure: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white disabled:bg-slate-50"
                >
                  <option value="">-- Select Salary Structure --</option>
                  {SALARY_STRUCTURES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Salary Cycle</label>
                <select
                  value={payrollForm.salaryCycle}
                  disabled={!canEditPayroll}
                  onChange={(e) =>
                    setPayrollForm((p) => ({
                      ...p,
                      salaryCycle: e.target.value as 'Monthly' | 'Bi-Weekly' | 'Weekly',
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white disabled:bg-slate-50"
                >
                  <option value="Monthly">Monthly</option>
                  <option value="Bi-Weekly">Bi-Weekly</option>
                  <option value="Weekly">Weekly</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Method</label>
                <select
                  value={payrollForm.paymentMethod}
                  disabled={!canEditPayroll}
                  onChange={(e) =>
                    setPayrollForm((p) => ({ ...p, paymentMethod: e.target.value as SalaryPaymentMethod }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white disabled:bg-slate-50"
                >
                  <option value="Bank Transfer">Bank Transfer (NEFT / IMPS / RTGS)</option>
                  <option value="Cash">Cash</option>
                  <option value="Cheque">Cheque</option>
                  <option value="UPI">UPI</option>
                  <option value="Hold">Hold</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Cost Center</label>
                <select
                  value={payrollForm.costCenterId}
                  disabled={!canEditPayroll}
                  onChange={(e) => setPayrollForm((p) => ({ ...p, costCenterId: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white disabled:bg-slate-50"
                >
                  <option value="">-- Needs Mapping --</option>
                  {CANONICAL_COST_CENTERS.filter((c) => c.active).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} · {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Payroll Branch</label>
                <select
                  value={payrollForm.payrollBranchId}
                  disabled={!canEditPayroll}
                  onChange={(e) =>
                    setPayrollForm((p) => ({ ...p, payrollBranchId: e.target.value as BranchLocation | '' }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white disabled:bg-slate-50"
                >
                  <option value="">-- Select Payroll Branch --</option>
                  {CANONICAL_BRANCHES.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Tax Regime</label>
                <select
                  value={payrollForm.taxRegime}
                  disabled={!canEditPayroll}
                  onChange={(e) =>
                    setPayrollForm((p) => ({ ...p, taxRegime: e.target.value as 'Old' | 'New' }))
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white disabled:bg-slate-50"
                >
                  <option value="New">New Tax Regime (Default)</option>
                  <option value="Old">Old Tax Regime (80C / HRA)</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-5 pt-5">
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={payrollForm.pfApplicable}
                    disabled={!canEditPayroll}
                    onChange={(e) => setPayrollForm((p) => ({ ...p, pfApplicable: e.target.checked }))}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  PF Applicable
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={payrollForm.esiApplicable}
                    disabled={!canEditPayroll}
                    onChange={(e) => setPayrollForm((p) => ({ ...p, esiApplicable: e.target.checked }))}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  ESI Applicable
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={payrollForm.ptApplicable}
                    disabled={!canEditPayroll}
                    onChange={(e) => setPayrollForm((p) => ({ ...p, ptApplicable: e.target.checked }))}
                    className="rounded border-slate-300 text-indigo-600"
                  />
                  PT Applicable
                </label>
                <button
                  type="button"
                  onClick={() => setActiveTab('statutory')}
                  className="text-[11px] font-semibold text-indigo-600 hover:text-indigo-700 underline"
                >
                  Configure PF &amp; ESI Details →
                </button>
              </div>
            </div>

            {canEditPayroll && (
              <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Effective From Date</label>
                    <input
                      type="date"
                      value={payrollForm.effectiveFrom}
                      onChange={(e) => setPayrollForm((p) => ({ ...p, effectiveFrom: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Change Reason</label>
                    <input
                      type="text"
                      placeholder="e.g., Statutory PF/ESI update, cost center realignment"
                      value={payrollForm.reason}
                      onChange={(e) => setPayrollForm((p) => ({ ...p, reason: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800"
                    />
                  </div>
                </div>
                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save Payroll Mapping
                  </button>
                </div>
              </>
            )}
          </form>
        )}

        {/* TAB 2B: STATUTORY / PF & ESI MAPPING */}
        {activeTab === 'statutory' && (
          <form onSubmit={handleSaveStatutory} className="space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-slate-900">Statutory / PF &amp; ESI Mapping</h4>
                <p className="text-xs text-slate-500">
                  Configure EPFO Provident Fund (PF) and ESIC applicability, registration IDs, contribution basis, and rates linked to canonical <span className="font-mono font-semibold">{employee.id}</span>. Historical payroll records remain strictly immutable.
                </p>
              </div>
              {!canEditPayroll && (
                <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                  Read-Only ({roleGroup.replace('_', ' ')})
                </span>
              )}
            </div>

            {/* 1. PROVIDENT FUND (PF) CONFIGURATION CARD */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div>
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-indigo-600" />
                    Provident Fund (EPFO / PF) Configuration
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Controls Employee PF deduction, Employer PF &amp; EPS contributions, and payslip PF details.
                  </p>
                </div>
                <div className="inline-flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-600">PF Applicable:</span>
                  <div className="inline-flex rounded-lg border border-slate-300 bg-white overflow-hidden">
                    <button
                      type="button"
                      disabled={!canEditPayroll}
                      onClick={() => setStatutoryForm((p) => ({ ...p, pfApplicable: true }))}
                      className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                        statutoryForm.pfApplicable
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      disabled={!canEditPayroll}
                      onClick={() => setStatutoryForm((p) => ({ ...p, pfApplicable: false }))}
                      className={`px-3 py-1.5 text-xs font-semibold border-l border-slate-300 transition-colors ${
                        !statutoryForm.pfApplicable
                          ? 'bg-slate-700 text-white'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      No
                    </button>
                  </div>
                </div>
              </div>

              {statutoryForm.pfApplicable ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      PF Member ID <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      disabled={!canEditPayroll}
                      value={statutoryForm.pfMemberId}
                      onChange={(e) => setStatutoryForm((p) => ({ ...p, pfMemberId: e.target.value }))}
                      placeholder="e.g. KN/BLR/0084521/000/0001001"
                      className="w-full rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 px-3 py-2 text-xs font-mono text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      UAN (Universal Account Number) <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      disabled={!canEditPayroll}
                      value={statutoryForm.pfUanNumber}
                      onChange={(e) => setStatutoryForm((p) => ({ ...p, pfUanNumber: e.target.value }))}
                      placeholder="12-digit EPFO UAN"
                      className="w-full rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 px-3 py-2 text-xs font-mono text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      PF Joining Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      disabled={!canEditPayroll}
                      value={statutoryForm.pfJoiningDate}
                      onChange={(e) => setStatutoryForm((p) => ({ ...p, pfJoiningDate: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 px-3 py-2 text-xs text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">PF Contribution Basis</label>
                    <select
                      disabled={!canEditPayroll}
                      value={statutoryForm.pfContributionBasis}
                      onChange={(e) =>
                        setStatutoryForm((p) => ({
                          ...p,
                          pfContributionBasis: e.target.value as PfContributionBasis,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 px-3 py-2 text-xs text-slate-800"
                    >
                      {PF_CONTRIBUTION_BASES.map((basis) => (
                        <option key={basis} value={basis}>
                          {basis}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      PF Wage / PF Basic (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      disabled={!canEditPayroll || statutoryForm.pfContributionBasis !== 'Custom PF Wage'}
                      value={
                        statutoryForm.pfContributionBasis === 'Custom PF Wage'
                          ? statutoryForm.pfWage
                          : liveStatutoryPreview.pfBaseWage
                      }
                      onChange={(e) => setStatutoryForm((p) => ({ ...p, pfWage: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 px-3 py-2 text-xs font-mono text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      PF Establishment Code
                    </label>
                    <input
                      type="text"
                      disabled={!canEditPayroll}
                      value={statutoryForm.pfEstablishmentCode}
                      onChange={(e) => setStatutoryForm((p) => ({ ...p, pfEstablishmentCode: e.target.value }))}
                      placeholder="e.g. KN/BLR/0084521"
                      className="w-full rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 px-3 py-2 text-xs font-mono text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Employee PF Rate (%)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      max={100}
                      disabled={!canEditPayroll}
                      value={statutoryForm.employeePfRate}
                      onChange={(e) => setStatutoryForm((p) => ({ ...p, employeePfRate: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 px-3 py-2 text-xs font-mono text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Employer PF Rate (%)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      max={100}
                      disabled={!canEditPayroll}
                      value={statutoryForm.employerPfRate}
                      onChange={(e) => setStatutoryForm((p) => ({ ...p, employerPfRate: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 px-3 py-2 text-xs font-mono text-slate-800"
                    />
                  </div>
                  <div className="flex items-center pt-5">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        disabled={!canEditPayroll}
                        checked={statutoryForm.epsApplicable}
                        onChange={(e) => setStatutoryForm((p) => ({ ...p, epsApplicable: e.target.checked }))}
                        className="rounded border-slate-300 text-indigo-600"
                      />
                      EPS Applicable (8.33% up to ₹15,000 cap)
                    </label>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-600">
                  PF is marked <strong>Not Applicable (No)</strong>. Employee PF deduction and Employer PF/EPS contributions will automatically calculate as <strong>₹0</strong> in payroll runs, even if legacy UAN / Member ID details exist.
                </div>
              )}
            </div>

            {/* 2. ESI CONFIGURATION CARD */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div>
                  <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    Employee State Insurance (ESIC / ESI) Configuration
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Controls Employee ESI deduction and Employer ESI contribution for eligible wages.
                  </p>
                </div>
                <div className="inline-flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-600">ESI Applicable:</span>
                  <div className="inline-flex rounded-lg border border-slate-300 bg-white overflow-hidden">
                    <button
                      type="button"
                      disabled={!canEditPayroll}
                      onClick={() => setStatutoryForm((p) => ({ ...p, esiApplicable: true }))}
                      className={`px-3 py-1.5 text-xs font-semibold transition-colors ${
                        statutoryForm.esiApplicable
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      Yes
                    </button>
                    <button
                      type="button"
                      disabled={!canEditPayroll}
                      onClick={() => setStatutoryForm((p) => ({ ...p, esiApplicable: false }))}
                      className={`px-3 py-1.5 text-xs font-semibold border-l border-slate-300 transition-colors ${
                        !statutoryForm.esiApplicable
                          ? 'bg-slate-700 text-white'
                          : 'text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      No
                    </button>
                  </div>
                </div>
              </div>

              {statutoryForm.esiApplicable ? (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      ESI Number / Insurance Number <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      disabled={!canEditPayroll}
                      value={statutoryForm.esiNumber}
                      onChange={(e) => setStatutoryForm((p) => ({ ...p, esiNumber: e.target.value }))}
                      placeholder="10 or 14-digit ESIC IP Number"
                      className="w-full rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 px-3 py-2 text-xs font-mono text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      ESI Joining Date <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="date"
                      disabled={!canEditPayroll}
                      value={statutoryForm.esiJoiningDate}
                      onChange={(e) => setStatutoryForm((p) => ({ ...p, esiJoiningDate: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 px-3 py-2 text-xs text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ESI Contribution Basis</label>
                    <select
                      disabled={!canEditPayroll}
                      value={statutoryForm.esiContributionBasis}
                      onChange={(e) =>
                        setStatutoryForm((p) => ({
                          ...p,
                          esiContributionBasis: e.target.value as EsiContributionBasis,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 px-3 py-2 text-xs text-slate-800"
                    >
                      {ESI_CONTRIBUTION_BASES.map((basis) => (
                        <option key={basis} value={basis}>
                          {basis}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">ESI Wage (₹)</label>
                    <input
                      type="number"
                      min={0}
                      disabled={!canEditPayroll || statutoryForm.esiContributionBasis !== 'Custom ESI Wage'}
                      value={
                        statutoryForm.esiContributionBasis === 'Custom ESI Wage'
                          ? statutoryForm.esiWage
                          : liveStatutoryPreview.esiBaseWage
                      }
                      onChange={(e) => setStatutoryForm((p) => ({ ...p, esiWage: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 px-3 py-2 text-xs font-mono text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Employee ESI Rate (%)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      max={100}
                      disabled={!canEditPayroll}
                      value={statutoryForm.employeeEsiRate}
                      onChange={(e) => setStatutoryForm((p) => ({ ...p, employeeEsiRate: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 px-3 py-2 text-xs font-mono text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Employer ESI Rate (%)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      max={100}
                      disabled={!canEditPayroll}
                      value={statutoryForm.employerEsiRate}
                      onChange={(e) => setStatutoryForm((p) => ({ ...p, employerEsiRate: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 bg-white disabled:bg-slate-100 px-3 py-2 text-xs font-mono text-slate-800"
                    />
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-600">
                  ESI is marked <strong>Not Applicable (No)</strong>. Employee ESI deduction and Employer ESI contribution will automatically calculate as <strong>₹0</strong> in payroll runs, even if an ESI Number exists on file.
                </div>
              )}
            </div>

            {/* 3. LIVE MONTHLY STATUTORY CALCULATION PREVIEW (EMPLOYEE vs EMPLOYER SEPARATED) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3.5 text-xs space-y-1.5">
                <div className="font-bold text-rose-800 uppercase tracking-wider text-[10px]">
                  Estimated Employee Statutory Deductions (Deducted from Net Pay)
                </div>
                <div className="flex justify-between font-mono">
                  <span className="font-sans text-slate-600">Employee PF ({statutoryForm.pfApplicable ? `${statutoryForm.employeePfRate}% of ₹${liveStatutoryPreview.pfBaseWage.toLocaleString('en-IN')}` : 'Disabled'})</span>
                  <strong className="text-slate-900">₹{liveStatutoryPreview.pfEmployee.toLocaleString('en-IN')}</strong>
                </div>
                <div className="flex justify-between font-mono">
                  <span className="font-sans text-slate-600">Employee ESI ({statutoryForm.esiApplicable ? `${statutoryForm.employeeEsiRate}% of ₹${liveStatutoryPreview.esiBaseWage.toLocaleString('en-IN')}` : 'Disabled'})</span>
                  <strong className="text-slate-900">₹{liveStatutoryPreview.esiEmployee.toLocaleString('en-IN')}</strong>
                </div>
              </div>

              <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 text-xs space-y-1.5">
                <div className="font-bold text-indigo-800 uppercase tracking-wider text-[10px]">
                  Estimated Employer Contributions (Not Deducted from Employee Net Pay)
                </div>
                <div className="flex justify-between font-mono">
                  <span className="font-sans text-slate-600">
                    Employer PF ({statutoryForm.pfApplicable ? `${statutoryForm.employerPfRate}%` : 'Disabled'})
                    {statutoryForm.pfApplicable && statutoryForm.epsApplicable
                      ? ` · incl. EPS ₹${liveStatutoryPreview.epsEmployer.toLocaleString('en-IN')}`
                      : ''}
                  </span>
                  <strong className="text-slate-900">₹{liveStatutoryPreview.pfEmployer.toLocaleString('en-IN')}</strong>
                </div>
                <div className="flex justify-between font-mono">
                  <span className="font-sans text-slate-600">Employer ESI ({statutoryForm.esiApplicable ? `${statutoryForm.employerEsiRate}%` : 'Disabled'})</span>
                  <strong className="text-slate-900">₹{liveStatutoryPreview.esiEmployer.toLocaleString('en-IN')}</strong>
                </div>
              </div>
            </div>

            {canEditPayroll && (
              <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Effective From Date
                    </label>
                    <input
                      type="date"
                      value={statutoryForm.effectiveFrom}
                      onChange={(e) => setStatutoryForm((p) => ({ ...p, effectiveFrom: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800"
                    />
                    {statutoryForm.effectiveFrom > todayStr && (
                      <p className="text-[11px] text-indigo-600 mt-1">
                        Future date: current month payroll stays untouched; takes effect from {statutoryForm.effectiveFrom}.
                      </p>
                    )}
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Change Reason / Statutory Audit Note
                    </label>
                    <input
                      type="text"
                      placeholder="e.g., EPFO UAN linked, ESIC threshold opt-out, PF wage basis revision"
                      value={statutoryForm.reason}
                      onChange={(e) => setStatutoryForm((p) => ({ ...p, reason: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800"
                    />
                  </div>
                </div>
                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save PF &amp; ESI Statutory Mapping
                  </button>
                </div>
              </>
            )}
          </form>
        )}

        {/* TAB 3: ATTENDANCE MAPPING */}
        {activeTab === 'attendance' && (
          <form onSubmit={handleSaveAttendance} className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-slate-900">Attendance & Shift Mapping</h4>
                <p className="text-xs text-slate-500">
                  Maps employee to Canonical Shift Master, Attendance Group, Weekly Off Policy, Location, and Biometric / Kiosk Device.
                </p>
              </div>
              {!canEditOrgAttendanceLeave && (
                <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                  Read-Only
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2 flex items-center gap-2">
                <input
                  id="att-eligible"
                  type="checkbox"
                  checked={attendanceForm.attendanceEligible}
                  disabled={!canEditOrgAttendanceLeave}
                  onChange={(e) => setAttendanceForm((p) => ({ ...p, attendanceEligible: e.target.checked }))}
                  className="rounded border-slate-300 text-indigo-600"
                />
                <label htmlFor="att-eligible" className="text-xs font-semibold text-slate-800">
                  Attendance Tracking Enabled
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Assigned Shift (Shift Master)
                </label>
                <select
                  value={attendanceForm.shiftId}
                  disabled={!canEditOrgAttendanceLeave}
                  onChange={(e) => setAttendanceForm((p) => ({ ...p, shiftId: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white disabled:bg-slate-50"
                >
                  <option value="">-- Needs Mapping --</option>
                  {shifts
                    .filter((s) => s.isActive)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.startTime}–{s.endTime}) [{s.id}]
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Attendance Group</label>
                <select
                  value={attendanceForm.attendanceGroupId}
                  disabled={!canEditOrgAttendanceLeave}
                  onChange={(e) => {
                    const ag = CANONICAL_ATTENDANCE_GROUPS.find((g) => g.id === e.target.value);
                    setAttendanceForm((p) => ({
                      ...p,
                      attendanceGroupId: e.target.value,
                      workSchedule: ag?.workSchedule || p.workSchedule,
                    }));
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white disabled:bg-slate-50"
                >
                  <option value="">-- Needs Mapping --</option>
                  {CANONICAL_ATTENDANCE_GROUPS.filter((g) => g.active).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Weekly Off Policy</label>
                <select
                  value={attendanceForm.weeklyOffPolicy}
                  disabled={!canEditOrgAttendanceLeave}
                  onChange={(e) => setAttendanceForm((p) => ({ ...p, weeklyOffPolicy: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white disabled:bg-slate-50"
                >
                  {WEEKLY_OFF_POLICIES.map((pol) => (
                    <option key={pol} value={pol}>
                      {pol}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Attendance Location</label>
                <select
                  value={attendanceForm.attendanceLocationId}
                  disabled={!canEditOrgAttendanceLeave}
                  onChange={(e) => setAttendanceForm((p) => ({ ...p, attendanceLocationId: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white disabled:bg-slate-50"
                >
                  <option value="">-- Select Location --</option>
                  {CANONICAL_WORK_LOCATIONS.filter((l) => l.active).map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.id})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Biometric / Kiosk Device
                </label>
                <select
                  value={attendanceForm.biometricDeviceId}
                  disabled={!canEditOrgAttendanceLeave}
                  onChange={(e) => setAttendanceForm((p) => ({ ...p, biometricDeviceId: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white disabled:bg-slate-50"
                >
                  <option value="">-- None / Mobile Geo Punch Only --</option>
                  {kioskDevices.map((dev) => (
                    <option key={dev.id} value={dev.id}>
                      {dev.name} — {dev.location} ({dev.status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Work Schedule</label>
                <input
                  type="text"
                  disabled={!canEditOrgAttendanceLeave}
                  value={attendanceForm.workSchedule}
                  onChange={(e) => setAttendanceForm((p) => ({ ...p, workSchedule: e.target.value }))}
                  placeholder="e.g., Mon–Sat (09:00–18:00)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 disabled:bg-slate-50"
                />
              </div>
            </div>

            {canEditOrgAttendanceLeave && (
              <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Effective From Date</label>
                    <input
                      type="date"
                      value={attendanceForm.effectiveFrom}
                      onChange={(e) => setAttendanceForm((p) => ({ ...p, effectiveFrom: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Change Reason</label>
                    <input
                      type="text"
                      placeholder="e.g., Field deployment shift reassignment"
                      value={attendanceForm.reason}
                      onChange={(e) => setAttendanceForm((p) => ({ ...p, reason: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800"
                    />
                  </div>
                </div>
                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save Attendance Mapping
                  </button>
                </div>
              </>
            )}
          </form>
        )}

        {/* TAB 4: LEAVE MAPPING */}
        {activeTab === 'leave' && (
          <form onSubmit={handleSaveLeave} className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-slate-900">Leave & Holiday Calendar Mapping</h4>
                <p className="text-xs text-slate-500">
                  Links employee to Leave Policy Bundle, Accrual & Carry-Forward Policy, and Branch Holiday Calendar.
                </p>
              </div>
              {!canEditOrgAttendanceLeave && (
                <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                  Read-Only
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2 flex items-center gap-2">
                <input
                  id="leave-eligible"
                  type="checkbox"
                  checked={leaveForm.leaveEligible}
                  disabled={!canEditOrgAttendanceLeave}
                  onChange={(e) => setLeaveForm((p) => ({ ...p, leaveEligible: e.target.checked }))}
                  className="rounded border-slate-300 text-indigo-600"
                />
                <label htmlFor="leave-eligible" className="text-xs font-semibold text-slate-800">
                  Leave Entitlement Eligible
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Leave Policy Bundle</label>
                <select
                  value={leaveForm.leavePolicyId}
                  disabled={!canEditOrgAttendanceLeave}
                  onChange={(e) => {
                    const lp = CANONICAL_LEAVE_POLICY_BUNDLES.find((l) => l.id === e.target.value);
                    setLeaveForm((p) => ({
                      ...p,
                      leavePolicyId: e.target.value,
                      leaveGroupId: lp?.leaveGroup || p.leaveGroupId,
                      accrualPolicy: lp?.accrualPolicy || p.accrualPolicy,
                      carryForwardPolicy: lp?.carryForwardPolicy || p.carryForwardPolicy,
                    }));
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white disabled:bg-slate-50"
                >
                  <option value="">-- Needs Mapping --</option>
                  {CANONICAL_LEAVE_POLICY_BUNDLES.filter((l) => l.active).map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Holiday Calendar</label>
                <select
                  value={leaveForm.holidayCalendarId}
                  disabled={!canEditOrgAttendanceLeave}
                  onChange={(e) => setLeaveForm((p) => ({ ...p, holidayCalendarId: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 bg-white disabled:bg-slate-50"
                >
                  <option value="">-- Needs Mapping --</option>
                  {CANONICAL_HOLIDAY_CALENDARS.filter((h) => h.active).map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Leave Group</label>
                <input
                  type="text"
                  disabled={!canEditOrgAttendanceLeave}
                  value={leaveForm.leaveGroupId}
                  onChange={(e) => setLeaveForm((p) => ({ ...p, leaveGroupId: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 disabled:bg-slate-50"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Accrual Policy</label>
                <input
                  type="text"
                  disabled={!canEditOrgAttendanceLeave}
                  value={leaveForm.accrualPolicy}
                  onChange={(e) => setLeaveForm((p) => ({ ...p, accrualPolicy: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 disabled:bg-slate-50"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Carry-Forward Policy</label>
                <input
                  type="text"
                  disabled={!canEditOrgAttendanceLeave}
                  value={leaveForm.carryForwardPolicy}
                  onChange={(e) => setLeaveForm((p) => ({ ...p, carryForwardPolicy: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800 disabled:bg-slate-50"
                />
              </div>
            </div>

            {canEditOrgAttendanceLeave && (
              <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Effective From Date</label>
                    <input
                      type="date"
                      value={leaveForm.effectiveFrom}
                      onChange={(e) => setLeaveForm((p) => ({ ...p, effectiveFrom: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Change Reason</label>
                    <input
                      type="text"
                      placeholder="e.g., Probation confirmation upgrade to Full-Time Leave Policy"
                      value={leaveForm.reason}
                      onChange={(e) => setLeaveForm((p) => ({ ...p, reason: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-800"
                    />
                  </div>
                </div>
                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save Leave Mapping
                  </button>
                </div>
              </>
            )}
          </form>
        )}

        {/* TAB 5: ASSET MAPPING (LIVE CANONICAL ASSET INVENTORY + PROVISIONING) */}
        {activeTab === 'assets' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-slate-900">Asset Mapping (Live Canonical Sync)</h4>
                <p className="text-xs text-slate-500">
                  Reads and updates the existing Asset Inventory and Provisioning allocations linked to{' '}
                  <span className="font-mono font-semibold">{employee.id}</span>. Zero duplicate asset tables.
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-600">
                Active Assigned: {statusSummary.activeAssetCount}
              </span>
            </div>

            {canEditOrgAttendanceLeave && (
              <form
                onSubmit={handleAssignAsset}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
              >
                <div className="md:col-span-5">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Assign Available Inventory Asset
                  </label>
                  <select
                    value={selectedAssetId}
                    onChange={(e) => setSelectedAssetId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white"
                  >
                    <option value="">-- Select Available Asset ({availableInventoryAssets.length}) --</option>
                    {availableInventoryAssets.map((a) => (
                      <option key={a.id} value={a.id}>
                        [{a.assetTag}] {a.name} ({a.category})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Condition</label>
                  <select
                    value={assetCondition}
                    onChange={(e) => setAssetCondition(e.target.value as 'Excellent' | 'Good' | 'Fair')}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white"
                  >
                    <option value="Excellent">Excellent</option>
                    <option value="Good">Good</option>
                    <option value="Fair">Fair</option>
                  </select>
                </div>
                <div className="md:col-span-3">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">Remarks</label>
                  <input
                    type="text"
                    placeholder="Issuance note..."
                    value={assetRemarks}
                    onChange={(e) => setAssetRemarks(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white"
                  />
                </div>
                <div className="md:col-span-2">
                  <button
                    type="submit"
                    disabled={!selectedAssetId}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Assign
                  </button>
                </div>
              </form>
            )}

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500 uppercase">
                  <tr>
                    <th className="px-3.5 py-2.5 font-semibold">Asset Tag / ID</th>
                    <th className="px-3.5 py-2.5 font-semibold">Type & Name</th>
                    <th className="px-3.5 py-2.5 font-semibold">Serial No.</th>
                    <th className="px-3.5 py-2.5 font-semibold">Assigned Date</th>
                    <th className="px-3.5 py-2.5 font-semibold">Condition</th>
                    <th className="px-3.5 py-2.5 font-semibold">Status</th>
                    <th className="px-3.5 py-2.5 font-semibold">Source</th>
                    {canEditOrgAttendanceLeave && <th className="px-3.5 py-2.5 font-semibold text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {assignedAssets.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canEditOrgAttendanceLeave ? 8 : 7}
                        className="px-4 py-8 text-center text-slate-500"
                      >
                        No assets currently assigned to {employee.fullName} ({employee.id}).
                      </td>
                    </tr>
                  ) : (
                    assignedAssets.map((item) => (
                      <tr key={`${item.source}-${item.assetId}`} className="hover:bg-slate-50/70">
                        <td className="px-3.5 py-2.5 font-mono text-[11px] font-semibold text-slate-800">
                          {item.assetTag}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="font-semibold text-slate-800">{item.assetName}</div>
                          <div className="text-[11px] text-slate-500">{item.assetType}</div>
                        </td>
                        <td className="px-3.5 py-2.5 font-mono text-[11px] text-slate-600">
                          {item.serialNumber || '—'}
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-600">{formatMappingDateHuman(item.assignedDate)}</td>
                        <td className="px-3.5 py-2.5 text-slate-700">{item.condition}</td>
                        <td className="px-3.5 py-2.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                              item.status === 'Assigned'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : item.status === 'Returned'
                                ? 'bg-slate-100 text-slate-600 border-slate-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200'
                            }`}
                          >
                            {item.status}
                          </span>
                        </td>
                        <td className="px-3.5 py-2.5 text-[11px] text-slate-500">{item.source}</td>
                        {canEditOrgAttendanceLeave && (
                          <td className="px-3.5 py-2.5 text-right">
                            {item.source === 'Asset Inventory' && item.status === 'Assigned' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  returnAsset(
                                    item.assetId,
                                    'Good',
                                    `Returned via Employee Mapping (${employee.id})`
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-700"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Return
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">—</span>
                            )}
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 6: TEAM & MANAGER MAPPING (DYNAMIC VIA reportingManagerId === employee.id) */}
        {activeTab === 'team' && (
          <div className="space-y-5">
            <div>
              <h4 className="text-sm font-bold text-slate-900 mb-2">Reporting Manager</h4>
              {reportingManagerEmp ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center">
                      {reportingManagerEmp.fullName
                        .split(' ')
                        .map((p) => p[0])
                        .join('')
                        .slice(0, 2)
                        .toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900">{reportingManagerEmp.fullName}</span>
                        <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                          {reportingManagerEmp.id}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        {reportingManagerEmp.designation} · {reportingManagerEmp.department} ·{' '}
                        {getBranchNameById(reportingManagerEmp.branch, reportingManagerEmp.branchName)}
                      </p>
                    </div>
                  </div>
                  {onOpenEmployee && (
                    <button
                      type="button"
                      onClick={() => onOpenEmployee(reportingManagerEmp.id)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                    >
                      Inspect Manager
                    </button>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-500">
                  {currentMapping.isTopLevelExecutive
                    ? 'Executive Board / Top Organizational Head (no upward reporting manager required).'
                    : 'No Reporting Manager mapped yet. Assign one in the Organizational tab.'}
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-sm font-bold text-slate-900">
                  Direct Reports ({directReports.length})
                </h4>
                <span className="text-[11px] text-slate-500">
                  Dynamically resolved where <code className="font-mono">reportingManagerId === &quot;{employee.id}&quot;</code>
                </span>
              </div>

              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500 uppercase">
                    <tr>
                      <th className="px-3.5 py-2.5 font-semibold">Employee ID</th>
                      <th className="px-3.5 py-2.5 font-semibold">Employee Name</th>
                      <th className="px-3.5 py-2.5 font-semibold">Department</th>
                      <th className="px-3.5 py-2.5 font-semibold">Designation</th>
                      <th className="px-3.5 py-2.5 font-semibold">Branch</th>
                      <th className="px-3.5 py-2.5 font-semibold">Status</th>
                      {onOpenEmployee && <th className="px-3.5 py-2.5 font-semibold text-right">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {directReports.length === 0 ? (
                      <tr>
                        <td
                          colSpan={onOpenEmployee ? 7 : 6}
                          className="px-4 py-8 text-center text-slate-500"
                        >
                          No direct reports currently mapped to {employee.fullName}.
                        </td>
                      </tr>
                    ) : (
                      directReports.map((dr) => (
                        <tr key={dr.id} className="hover:bg-slate-50/70">
                          <td className="px-3.5 py-2.5 font-mono text-[11px] font-semibold text-slate-700">
                            {dr.id}
                          </td>
                          <td className="px-3.5 py-2.5 font-semibold text-slate-900">{dr.fullName}</td>
                          <td className="px-3.5 py-2.5 text-slate-600">{dr.department}</td>
                          <td className="px-3.5 py-2.5 text-slate-600">{dr.designation}</td>
                          <td className="px-3.5 py-2.5 text-slate-600">
                            {getBranchNameById(dr.branch, dr.branchName)}
                          </td>
                          <td className="px-3.5 py-2.5">
                            <span className="px-2 py-0.5 rounded-full text-[11px] bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
                              {dr.status}
                            </span>
                          </td>
                          {onOpenEmployee && (
                            <td className="px-3.5 py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => onOpenEmployee(dr.id)}
                                className="text-indigo-600 hover:text-indigo-800 font-semibold text-xs"
                              >
                                View Mapping
                              </button>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 7: MAPPING HISTORY & AUDIT TRAIL */}
        {activeTab === 'history' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-slate-900">Mapping History & Audit Log</h4>
                <p className="text-xs text-slate-500">
                  Immutable chronological record of all organizational, payroll, attendance, leave, and asset mapping changes.
                </p>
              </div>
              <span className="text-xs text-slate-500">
                Current Active Branch: <strong className="text-slate-700">{helpers.branchName(currentMapping.branchId)}</strong>
              </span>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500 uppercase">
                  <tr>
                    <th className="px-3.5 py-2.5 font-semibold">Type & Field</th>
                    <th className="px-3.5 py-2.5 font-semibold">Previous → New Value</th>
                    <th className="px-3.5 py-2.5 font-semibold">Effective Date</th>
                    <th className="px-3.5 py-2.5 font-semibold">Changed By</th>
                    <th className="px-3.5 py-2.5 font-semibold">Reason & Audit Code</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {employeeHistory.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                        No mapping changes logged yet for {employee.fullName} ({employee.id}). Changes saved in any tab appear here automatically.
                      </td>
                    </tr>
                  ) : (
                    employeeHistory.map((entry) => (
                      <tr key={entry.id} className="hover:bg-slate-50/70">
                        <td className="px-3.5 py-2.5">
                          <div className="font-semibold text-slate-800">{entry.fieldLabel}</div>
                          <div className="text-[11px] text-slate-500">{entry.mappingType}</div>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="text-[11px] text-slate-500 line-through">{entry.previousValue}</div>
                          <div className="text-xs font-semibold text-slate-900">{entry.newValue}</div>
                        </td>
                        <td className="px-3.5 py-2.5 text-slate-700">
                          <div className="font-medium">{formatMappingDateHuman(entry.effectiveDate)}</div>
                          {entry.effectiveUntil && (
                            <div className="text-[10px] text-slate-500">
                              Prev valid till {formatMappingDateHuman(entry.effectiveUntil)}
                            </div>
                          )}
                          {entry.isScheduledFuture && (
                            <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-semibold">
                              Scheduled
                            </span>
                          )}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="font-medium text-slate-800">{entry.changedBy}</div>
                          <div className="text-[10px] text-slate-500">
                            {new Date(entry.changedAt).toLocaleString('en-IN')}
                          </div>
                        </td>
                        <td className="px-3.5 py-2.5">
                          <div className="text-slate-700">{entry.reason}</div>
                          <div className="text-[10px] font-mono text-slate-400 mt-0.5">{entry.auditEventCode}</div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
