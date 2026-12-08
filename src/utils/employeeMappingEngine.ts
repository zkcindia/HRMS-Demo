import {
  AssetRecord,
  AttendanceGroupMasterItem,
  BranchLocation,
  CostCenterMasterItem,
  DepartmentMasterItem,
  DesignationMasterItem,
  Employee,
  EmployeeMappingRecord,
  EmployeeMappingStatus,
  EmployeeMappingUpdatePayload,
  EmployeeProvisioningRecord,
  EsiContributionBasis,
  HolidayCalendarMasterItem,
  LeavePolicyBundleMasterItem,
  PayrollGroupMasterItem,
  PfContributionBasis,
  StatutoryDisplayStatus,
  StatutoryPayrollConfig,
  SubMappingStatus,
  WorkLocationMasterItem,
} from '../types/hrms';
import { KioskDevice, ShiftAssignmentHistory, ShiftDefinition } from '../types/attendance';
import {
  CANONICAL_BRANCHES,
  getBranchById,
  getBranchNameById,
  isCanonicalActiveBranchId,
  resolveBranchIdFromName,
} from './branchMaster';
import { getApplicableShift } from './attendanceEngine';
import { DEFAULT_STATUTORY_CONFIG, resolveSalaryPaymentMethod } from './payrollEngine';

export const EMPLOYEE_MAPPINGS_STORAGE_KEY = 'zkc_hrms_employee_mappings_v1';
export const EMPLOYEE_MAPPING_HISTORY_STORAGE_KEY = 'zkc_hrms_employee_mapping_history_v1';

export const PF_CONTRIBUTION_BASES: PfContributionBasis[] = [
  'Basic',
  'Statutory Cap (₹15,000)',
  'Custom PF Wage',
];

export const ESI_CONTRIBUTION_BASES: EsiContributionBasis[] = [
  'Gross Salary',
  'Custom ESI Wage',
];

// ============================================================================
// CANONICAL MASTER TABLES (ID-BASED SINGLE SOURCE OF TRUTH)
// ============================================================================

export const CANONICAL_DEPARTMENTS: DepartmentMasterItem[] = [
  { id: 'DEPT-EXEC', code: 'EXEC', name: 'Executive Management', active: true },
  { id: 'DEPT-ENG', code: 'ENG', name: 'Electrical Engineering & Lab', active: true },
  { id: 'DEPT-FIELD', code: 'FLD', name: 'Workforce & Field Operations', active: true },
  { id: 'DEPT-TEL', code: 'TEL', name: 'Field Telemetry & Inspection', active: true },
  { id: 'DEPT-TEST', code: 'TST', name: 'Field Testing & Operations', active: true },
  { id: 'DEPT-SUB', code: 'SUB', name: 'Substation Engineering', active: true },
  { id: 'DEPT-HR', code: 'HR', name: 'Human Resources & Talent', active: true },
  { id: 'DEPT-HRSTAT', code: 'HRS', name: 'Human Resources & Statutory', active: true },
  { id: 'DEPT-FIN', code: 'FIN', name: 'Accounts, Finance & Audit', active: true },
  { id: 'DEPT-QA', code: 'QA', name: 'Quality, NABL & Calibration', active: true },
  { id: 'DEPT-LD', code: 'LD', name: 'Learning & Development', active: true },
  { id: 'DEPT-SALES', code: 'SLS', name: 'Sales & Client Relations', active: true },
  { id: 'DEPT-OPS', code: 'OPS', name: 'Operations & Logistics', active: true },
];

export const CANONICAL_DESIGNATIONS: DesignationMasterItem[] = [
  { id: 'DESIG-001', code: 'CEO', name: 'Chief Executive & Managing Director', departmentId: 'DEPT-EXEC', active: true },
  { id: 'DESIG-002', code: 'SLEE', name: 'Senior Lead Electrical Engineer', departmentId: 'DEPT-ENG', active: true },
  { id: 'DESIG-003', code: 'HHR', name: 'Head of Human Resources', departmentId: 'DEPT-HR', active: true },
  { id: 'DESIG-004', code: 'FSTS', name: 'Field Service Technical Specialist', departmentId: 'DEPT-FIELD', active: true },
  { id: 'DESIG-005', code: 'SPED', name: 'Senior Power Electronics Designer', departmentId: 'DEPT-ENG', active: true },
  { id: 'DESIG-006', code: 'SPM', name: 'Senior Project Manager', departmentId: 'DEPT-SUB', active: true },
  { id: 'DESIG-007', code: 'FPL', name: 'Finance & Statutory Payroll Lead', departmentId: 'DEPT-FIN', active: true },
  { id: 'DESIG-008', code: 'TCM', name: 'Training & Calibration Manager', departmentId: 'DEPT-LD', active: true },
  { id: 'DESIG-009', code: 'ETE', name: 'Electrical Testing Engineer', departmentId: 'DEPT-TEST', active: true },
  { id: 'DESIG-010', code: 'NABL', name: 'NABL Quality & Calibration Auditor', departmentId: 'DEPT-QA', active: true },
  { id: 'DESIG-011', code: 'HRE', name: 'HR Executive', departmentId: 'DEPT-HR', active: true },
  { id: 'DESIG-012', code: 'FSE', name: 'Field Service Engineer', departmentId: 'DEPT-FIELD', active: true },
  { id: 'DESIG-013', code: 'ACC', name: 'Accounts & Payroll Executive', departmentId: 'DEPT-FIN', active: true },
  { id: 'DESIG-014', code: 'SE', name: 'Sales Executive', departmentId: 'DEPT-SALES', active: true },
  { id: 'DESIG-015', code: 'OPE', name: 'Operations Coordinator', departmentId: 'DEPT-OPS', active: true },
];

export const CANONICAL_WORK_LOCATIONS: WorkLocationMasterItem[] = [
  { id: 'LOC-LCJDV-01', code: 'LCJDV-HQ', name: 'Lightcircle Jaidev Vihar Branch & Office', branchId: 'LCJDV01', type: 'Head Office', active: true },
  { id: 'LOC-LCJDV-LAB', code: 'LCJDV-LAB', name: 'Lightcircle Jaidev Vihar Calibration & Testing Bay', branchId: 'LCJDV01', type: 'Calibration Lab', active: true },
  { id: 'LOC-BBSR01-01', code: 'BBSR01-SR', name: 'Lightcircle Bapuji Nagar Showroom & Branch', branchId: 'BBSR01', type: 'Branch Office', active: true },
  { id: 'LOC-BBSR01-FLD', code: 'BBSR01-FLD', name: 'Lightcircle Bapuji Nagar Field Operations Desk', branchId: 'BBSR01', type: 'Field Site Hub', active: true },
  { id: 'LOC-ZHBN-01', code: 'ZHBN-EC', name: 'Zumia Homes Bapuji Nagar Experience Center', branchId: 'ZHBN01', type: 'Branch Office', active: true },
  { id: 'LOC-ZHBN-HYB', code: 'ZHBN-HYB', name: 'Zumia Homes Bapuji Nagar Field / Hybrid', branchId: 'ZHBN01', type: 'Remote / Hybrid', active: true },
];

export const CANONICAL_PAYROLL_GROUPS: PayrollGroupMasterItem[] = [
  {
    id: 'PG-MONTHLY-CORP',
    code: 'PG-CORP',
    name: 'Monthly Corporate Payroll',
    salaryCycle: 'Monthly',
    defaultStructure: 'ZKC Corporate CTC Structure (Basic 50% + HRA + Allowances)',
    active: true,
  },
  {
    id: 'PG-MONTHLY-FIELD',
    code: 'PG-FLD',
    name: 'Monthly Field & Lab Engineering Payroll',
    salaryCycle: 'Monthly',
    defaultStructure: 'ZKC Engineering & Field Allowance Structure',
    active: true,
  },
  {
    id: 'PG-PROBATION',
    code: 'PG-PROB',
    name: 'Probation & Trainee Monthly Payroll',
    salaryCycle: 'Monthly',
    defaultStructure: 'ZKC Probation Consolidated CTC Structure',
    active: true,
  },
  {
    id: 'PG-CONTRACT',
    code: 'PG-CONT',
    name: 'Contract & Consultant Payout Group',
    salaryCycle: 'Monthly',
    defaultStructure: 'ZKC Fixed Retainer / Contract Payout',
    active: true,
  },
];

export const CANONICAL_COST_CENTERS: CostCenterMasterItem[] = [
  { id: 'CC-EXEC-00', code: 'CC-000', name: 'Corporate Executive & Governance', departmentId: 'DEPT-EXEC', active: true },
  { id: 'CC-ENG-01', code: 'CC-101', name: 'Electrical Engineering & NABL Lab', departmentId: 'DEPT-ENG', active: true },
  { id: 'CC-FLD-02', code: 'CC-102', name: 'Field Service & Substation Testing', departmentId: 'DEPT-FIELD', active: true },
  { id: 'CC-HR-03', code: 'CC-103', name: 'Human Resources, Talent & L&D', departmentId: 'DEPT-HR', active: true },
  { id: 'CC-FIN-04', code: 'CC-104', name: 'Finance, Accounts & Statutory Audit', departmentId: 'DEPT-FIN', active: true },
  { id: 'CC-QA-05', code: 'CC-105', name: 'Quality Assurance & ISO 17025 Calibration', departmentId: 'DEPT-QA', active: true },
  { id: 'CC-OPS-06', code: 'CC-106', name: 'Regional Branch Operations & Sales', departmentId: 'DEPT-OPS', active: true },
];

export const CANONICAL_ATTENDANCE_GROUPS: AttendanceGroupMasterItem[] = [
  { id: 'ATT-GRP-HQ', code: 'AG-HQ', name: 'Corporate HQ Attendance Group', workSchedule: 'Mon–Fri (09:30–18:30) + Alt Sat', active: true },
  { id: 'ATT-GRP-LAB', code: 'AG-LAB', name: 'Electrical Lab & Calibration Group', workSchedule: 'Mon–Sat (09:00–18:00, Alt Sat Off)', active: true },
  { id: 'ATT-GRP-FIELD', code: 'AG-FLD', name: 'Field Engineering & GPS Telemetry Group', workSchedule: 'Mon–Sat (08:00–16:30, Site Geofence)', active: true },
  { id: 'ATT-GRP-SHIFT', code: 'AG-SHF', name: 'Rotational Plant / On-Call Group', workSchedule: '6-Day Rotational Shift Schedule', active: true },
];

export const CANONICAL_LEAVE_POLICY_BUNDLES: LeavePolicyBundleMasterItem[] = [
  {
    id: 'LPB-STD-FT',
    code: 'LP-STD',
    name: 'Standard Full-Time Leave Policy',
    leaveGroup: 'Full-Time Confirmed Staff',
    accrualPolicy: 'Monthly Pro-Rata Accrual (CL 1.0 + SL 0.83 + EL 1.5 / mo)',
    carryForwardPolicy: 'EL up to 30 days, SL up to 5 days, CL lapses annually',
    includedLeavePolicyIds: ['LP-CL', 'LP-SL', 'LP-EL', 'LP-RH'],
    active: true,
  },
  {
    id: 'LPB-PROB-STD',
    code: 'LP-PROB',
    name: 'Probation Period Leave Policy',
    leaveGroup: 'Probation & New Joiners',
    accrualPolicy: 'Monthly Accrual (CL 1.0 + SL 0.5 / mo; EL unlocked post-confirmation)',
    carryForwardPolicy: 'No carry-forward during probation',
    includedLeavePolicyIds: ['LP-CL', 'LP-SL', 'LP-RH'],
    active: true,
  },
  {
    id: 'LPB-CONTRACT',
    code: 'LP-CONT',
    name: 'Contract & Intern Leave Policy',
    leaveGroup: 'Contract & Intern Staff',
    accrualPolicy: 'Monthly Earned 1.0 day / month (No EL encashment)',
    carryForwardPolicy: 'Lapses at contract term end',
    includedLeavePolicyIds: ['LP-CL', 'LP-SL'],
    active: true,
  },
  {
    id: 'LPB-EXEC',
    code: 'LP-EXEC',
    name: 'Executive & Leadership Leave Policy',
    leaveGroup: 'Leadership & Department Heads',
    accrualPolicy: 'Annual Upfront Credit (CL 12 + SL 12 + EL 21)',
    carryForwardPolicy: 'EL up to 45 days encashable',
    includedLeavePolicyIds: ['LP-CL', 'LP-SL', 'LP-EL', 'LP-RH'],
    active: true,
  },
];

export const CANONICAL_HOLIDAY_CALENDARS: HolidayCalendarMasterItem[] = [
  { id: 'HCAL-ALL', code: 'HC-ALL', name: 'ZKC India All Branches Calendar', branchId: 'all', active: true },
  { id: 'HCAL-LCJDV01', code: 'HC-JDV', name: 'Lightcircle Jaidev Vihar Holiday Calendar', branchId: 'LCJDV01', active: true },
  { id: 'HCAL-BBSR01', code: 'HC-BNR', name: 'Lightcircle Bapuji Nagar Holiday Calendar', branchId: 'BBSR01', active: true },
  { id: 'HCAL-ZHBN01', code: 'HC-ZHM', name: 'Zumia Homes Bapuji Nagar Holiday Calendar', branchId: 'ZHBN01', active: true },
];

export const SALARY_STRUCTURES = [
  'ZKC Corporate CTC Structure (Basic 50% + HRA + Allowances)',
  'ZKC Engineering & Field Allowance Structure',
  'ZKC Probation Consolidated CTC Structure',
  'ZKC Executive Leadership Package',
  'ZKC Fixed Retainer / Contract Payout',
] as const;

export const WEEKLY_OFF_POLICIES = [
  'Sunday',
  'Saturday & Sunday',
  'Alternate Saturday & Sunday',
  'Rotational',
  'Custom',
] as const;

// ============================================================================
// DYNAMIC MASTER RESOLUTION HELPERS (REUSES EXISTING EMPLOYEE DATA CLEANLY)
// ============================================================================

function slugCode(text: string): string {
  return text
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 14);
}

export function buildDepartmentMaster(employees: Employee[]): DepartmentMasterItem[] {
  const map = new Map<string, DepartmentMasterItem>();
  CANONICAL_DEPARTMENTS.forEach((d) => map.set(d.id, d));

  employees.forEach((emp) => {
    const deptName = emp.department?.trim();
    if (!deptName) return;
    const match = Array.from(map.values()).find(
      (d) => d.name.toLowerCase() === deptName.toLowerCase() || d.id === emp.departmentId
    );
    if (!match) {
      const id = emp.departmentId || `DEPT-${slugCode(deptName)}`;
      if (!map.has(id)) {
        map.set(id, {
          id,
          code: slugCode(deptName).slice(0, 6),
          name: deptName,
          active: true,
        });
      }
    }
  });

  return Array.from(map.values());
}

export function buildDesignationMaster(
  employees: Employee[],
  departments: DepartmentMasterItem[]
): DesignationMasterItem[] {
  const map = new Map<string, DesignationMasterItem>();
  CANONICAL_DESIGNATIONS.forEach((d) => map.set(d.id, d));

  employees.forEach((emp) => {
    const desigName = emp.designation?.trim();
    if (!desigName) return;
    const match = Array.from(map.values()).find(
      (d) => d.name.toLowerCase() === desigName.toLowerCase() || d.id === emp.designationId
    );
    if (!match) {
      const id = emp.designationId || `DESIG-${slugCode(desigName)}`;
      if (!map.has(id)) {
        const dept = departments.find(
          (dp) => dp.name.toLowerCase() === (emp.department || '').toLowerCase()
        );
        map.set(id, {
          id,
          code: slugCode(desigName).slice(0, 6),
          name: desigName,
          departmentId: dept?.id,
          active: true,
        });
      }
    }
  });

  return Array.from(map.values());
}

export function resolveDepartmentByIdOrName(
  idOrName: string | undefined,
  departments: DepartmentMasterItem[]
): DepartmentMasterItem | undefined {
  if (!idOrName) return undefined;
  const q = idOrName.trim().toLowerCase();
  return (
    departments.find((d) => d.id.toLowerCase() === q) ||
    departments.find((d) => d.code.toLowerCase() === q) ||
    departments.find((d) => d.name.toLowerCase() === q) ||
    departments.find((d) => d.name.toLowerCase().includes(q) || q.includes(d.name.toLowerCase()))
  );
}

export function resolveDesignationByIdOrName(
  idOrName: string | undefined,
  designations: DesignationMasterItem[]
): DesignationMasterItem | undefined {
  if (!idOrName) return undefined;
  const q = idOrName.trim().toLowerCase();
  return (
    designations.find((d) => d.id.toLowerCase() === q) ||
    designations.find((d) => d.code.toLowerCase() === q) ||
    designations.find((d) => d.name.toLowerCase() === q)
  );
}

export function resolveWorkLocationById(
  workLocationId?: string
): WorkLocationMasterItem | undefined {
  if (!workLocationId) return undefined;
  return CANONICAL_WORK_LOCATIONS.find(
    (l) => l.id.toLowerCase() === workLocationId.toLowerCase() || l.code.toLowerCase() === workLocationId.toLowerCase()
  );
}

export function getDefaultWorkLocationForBranch(
  branchId?: BranchLocation
): WorkLocationMasterItem | undefined {
  if (!branchId) return undefined;
  return CANONICAL_WORK_LOCATIONS.find((l) => l.branchId === branchId);
}

export function getDefaultHolidayCalendarForBranch(
  branchId?: BranchLocation
): HolidayCalendarMasterItem {
  if (!branchId) return CANONICAL_HOLIDAY_CALENDARS[0];
  return (
    CANONICAL_HOLIDAY_CALENDARS.find((c) => c.branchId === branchId) ||
    CANONICAL_HOLIDAY_CALENDARS[0]
  );
}

export function resolveReportingManagerEmployee(
  employee: Employee,
  allEmployees: Employee[],
  explicitManagerId?: string
): Employee | undefined {
  if (explicitManagerId) {
    const byId = allEmployees.find((e) => e.id === explicitManagerId && e.id !== employee.id);
    if (byId) return byId;
  }
  if (employee.reportingManagerId) {
    const byEmpId = allEmployees.find(
      (e) => e.id === employee.reportingManagerId && e.id !== employee.id
    );
    if (byEmpId) return byEmpId;
  }
  const rawName = (employee.reportingManager || '').trim().toLowerCase();
  if (!rawName || rawName === 'self' || rawName === 'board' || rawName === 'none') {
    return undefined;
  }
  // Match by Employee ID, Code, or Full Name (strictly excluding self)
  return allEmployees.find(
    (candidate) =>
      candidate.id !== employee.id &&
      (candidate.id.toLowerCase() === rawName ||
        candidate.employeeCode.toLowerCase() === rawName ||
        candidate.fullName.toLowerCase() === rawName ||
        rawName.includes(candidate.fullName.toLowerCase()))
  );
}

// ============================================================================
// EXISTING DATA MIGRATION / INITIAL DERIVATION (NEVER DESTROYS DATA)
// ============================================================================

export function deriveInitialEmployeeMapping(
  emp: Employee,
  allEmployees: Employee[],
  departments: DepartmentMasterItem[],
  designations: DesignationMasterItem[],
  shifts: ShiftDefinition[],
  shiftAssignments: ShiftAssignmentHistory[],
  kioskDevices: KioskDevice[],
  provisioningRecords: EmployeeProvisioningRecord[],
  statutoryConfig: StatutoryPayrollConfig = DEFAULT_STATUTORY_CONFIG
): EmployeeMappingRecord {
  const today = new Date().toISOString().split('T')[0];
  const prov = provisioningRecords.find((p) => p.employeeId === emp.id);

  const branchId: BranchLocation | undefined =
    prov?.assignedBranchId ||
    getBranchById(emp.branch)?.id ||
    resolveBranchIdFromName(emp.branchName);

  const dept = resolveDepartmentByIdOrName(emp.departmentId || emp.department, departments);
  const desig = resolveDesignationByIdOrName(emp.designationId || emp.designation, designations);
  const workLoc =
    resolveWorkLocationById(emp.workLocationId) || getDefaultWorkLocationForBranch(branchId);

  const managerEmp = resolveReportingManagerEmployee(emp, allEmployees);
  const isTopExec =
    emp.id === 'EMP-1001' ||
    emp.hrmsRole === 'super_admin' ||
    emp.hrmsRole === 'managing_director' ||
    /chief executive|managing director/i.test(emp.designation || '');

  // Payroll group derivation
  const payrollGroup =
    emp.employmentType === 'Probation'
      ? CANONICAL_PAYROLL_GROUPS.find((g) => g.id === 'PG-PROBATION')
      : emp.employmentType === 'Contract' || emp.employmentType === 'Intern'
      ? CANONICAL_PAYROLL_GROUPS.find((g) => g.id === 'PG-CONTRACT')
      : /field|engineering|substation|lab|testing/i.test(emp.department || '')
      ? CANONICAL_PAYROLL_GROUPS.find((g) => g.id === 'PG-MONTHLY-FIELD')
      : CANONICAL_PAYROLL_GROUPS.find((g) => g.id === 'PG-MONTHLY-CORP');

  const costCenter =
    CANONICAL_COST_CENTERS.find((cc) => cc.departmentId && cc.departmentId === dept?.id) ||
    CANONICAL_COST_CENTERS.find((cc) => cc.id === 'CC-OPS-06');

  // Shift & Attendance derivation from canonical Shifts & ShiftAssignments
  const applicableShift =
    shifts.length > 0
      ? getApplicableShift(emp.id, today, allEmployees, shifts, shiftAssignments)
      : undefined;

  const attendanceGroup = /field|site|telemetry/i.test(emp.department || '')
    ? CANONICAL_ATTENDANCE_GROUPS.find((a) => a.id === 'ATT-GRP-FIELD')
    : /lab|engineering|calibration/i.test(emp.department || '')
    ? CANONICAL_ATTENDANCE_GROUPS.find((a) => a.id === 'ATT-GRP-LAB')
    : CANONICAL_ATTENDANCE_GROUPS.find((a) => a.id === 'ATT-GRP-HQ');

  const branchDevice = kioskDevices.find(
    (d) => d.status === 'Active' && branchId && d.branch === branchId
  );

  // Leave Policy derivation
  const leaveBundle = isTopExec
    ? CANONICAL_LEAVE_POLICY_BUNDLES.find((l) => l.id === 'LPB-EXEC')
    : emp.employmentType === 'Probation'
    ? CANONICAL_LEAVE_POLICY_BUNDLES.find((l) => l.id === 'LPB-PROB-STD')
    : emp.employmentType === 'Contract' || emp.employmentType === 'Intern'
    ? CANONICAL_LEAVE_POLICY_BUNDLES.find((l) => l.id === 'LPB-CONTRACT')
    : CANONICAL_LEAVE_POLICY_BUNDLES.find((l) => l.id === 'LPB-STD-FT');

  const holidayCal = getDefaultHolidayCalendarForBranch(branchId);

  const isActive = !['Exited', 'Terminated', 'Resigned'].includes(emp.status);
  const pfApplicable =
    emp.pfApplicable !== undefined
      ? Boolean(emp.pfApplicable)
      : Boolean(statutoryConfig.defaultPfApplicable);
  const esiApplicable =
    emp.esiApplicable !== undefined
      ? Boolean(emp.esiApplicable)
      : emp.grossSalary <= statutoryConfig.esiWageThreshold;
  const cleanUan = pfApplicable ? (emp.pfUanNumber || '').trim() : '';
  const hasRealUan = Boolean(cleanUan && cleanUan.toUpperCase() !== 'N/A');
  const numericEmpNum = emp.id.replace(/[^0-9]/g, '').padStart(7, '0');
  const defaultPfMemberId = pfApplicable
    ? emp.pfMemberId || (hasRealUan ? `KN/BLR/0084521/000/${numericEmpNum}` : '')
    : '';
  const cleanEsi = (emp.esiNumber || '').trim();
  const joinDate = emp.joiningDate || emp.dateOfJoining || today;
  const defaultPfBasis =
    emp.pfContributionBasis || statutoryConfig.defaultPfContributionBasis || 'Statutory Cap (₹15,000)';
  const defaultEmpPfRate = pfApplicable
    ? emp.employeePfRate ?? statutoryConfig.defaultEmployeePfRate
    : 0;
  const defaultErPfRate = pfApplicable
    ? emp.employerPfRate ?? statutoryConfig.defaultEmployerPfRate
    : 0;
  const defaultEpsApplicable = pfApplicable
    ? emp.epsApplicable ?? statutoryConfig.defaultEpsApplicable ?? true
    : false;
  const defaultPfEstablishmentCode =
    emp.pfEstablishmentCode || statutoryConfig.pfEstablishmentCode || 'KN/BLR/0084521';

  return {
    employeeId: emp.id,
    departmentId: dept?.id,
    designationId: desig?.id,
    branchId,
    workLocationId: workLoc?.id,
    reportingManagerId: managerEmp?.id,
    isTopLevelExecutive: isTopExec,

    payrollEligible: isActive,
    payrollGroupId: payrollGroup?.id,
    salaryStructure: payrollGroup?.defaultStructure,
    salaryCycle: payrollGroup?.salaryCycle || 'Monthly',
    paymentMethod: resolveSalaryPaymentMethod(emp),
    pfApplicable,
    esiApplicable,
    ptApplicable: emp.ptApplicable ?? true,
    taxRegime: emp.taxRegime || 'New',
    costCenterId: costCenter?.id,
    payrollBranchId: branchId,

    // Canonical PF & ESI Statutory Configuration (synced with Employee Master)
    pfMemberId: defaultPfMemberId,
    pfUanNumber: cleanUan,
    pfJoiningDate: emp.pfJoiningDate || (pfApplicable ? joinDate : ''),
    pfContributionBasis: defaultPfBasis,
    pfWage: pfApplicable ? emp.pfWage ?? emp.basicSalary : 0,
    employeePfRate: defaultEmpPfRate,
    employerPfRate: defaultErPfRate,
    epsApplicable: defaultEpsApplicable,
    pfEstablishmentCode: defaultPfEstablishmentCode,
    pfEffectiveFrom: emp.pfEffectiveFrom || joinDate,

    esiNumber: cleanEsi,
    esiJoiningDate: emp.esiJoiningDate || (esiApplicable ? joinDate : ''),
    esiContributionBasis: emp.esiContributionBasis || 'Gross Salary',
    esiWage: emp.esiWage ?? emp.grossSalary,
    employeeEsiRate: emp.employeeEsiRate ?? statutoryConfig.defaultEmployeeEsiRate,
    employerEsiRate: emp.employerEsiRate ?? statutoryConfig.defaultEmployerEsiRate,
    esiEffectiveFrom: emp.esiEffectiveFrom || joinDate,

    statutoryHistory: [
      {
        effectiveFrom: joinDate,
        pfApplicable,
        pfMemberId: defaultPfMemberId,
        pfUanNumber: cleanUan,
        pfJoiningDate: emp.pfJoiningDate || (pfApplicable ? joinDate : ''),
        pfContributionBasis: defaultPfBasis,
        pfWage: pfApplicable ? emp.pfWage ?? emp.basicSalary : 0,
        employeePfRate: defaultEmpPfRate,
        employerPfRate: defaultErPfRate,
        epsApplicable: defaultEpsApplicable,
        pfEstablishmentCode: defaultPfEstablishmentCode,
        esiApplicable,
        esiNumber: cleanEsi,
        esiJoiningDate: emp.esiJoiningDate || (esiApplicable ? joinDate : ''),
        esiContributionBasis: emp.esiContributionBasis || 'Gross Salary',
        esiWage: emp.esiWage ?? emp.grossSalary,
        employeeEsiRate: emp.employeeEsiRate ?? statutoryConfig.defaultEmployeeEsiRate,
        employerEsiRate: emp.employerEsiRate ?? statutoryConfig.defaultEmployerEsiRate,
      },
    ],

    attendanceEligible: isActive,
    attendanceGroupId: attendanceGroup?.id,
    shiftId: applicableShift?.id,
    weeklyOffPolicy: applicableShift?.weeklyOffRule || 'Sunday',
    attendanceLocationId: workLoc?.id,
    biometricDeviceId: branchDevice?.id,
    workSchedule: attendanceGroup?.workSchedule || 'Mon–Fri (09:30–18:30)',

    leaveEligible: isActive,
    leavePolicyId: leaveBundle?.id,
    leaveGroupId: leaveBundle?.leaveGroup,
    accrualPolicy: leaveBundle?.accrualPolicy,
    holidayCalendarId: holidayCal.id,
    carryForwardPolicy: leaveBundle?.carryForwardPolicy,

    effectiveFrom: joinDate,
    pendingChanges: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    updatedBy: 'System Migration',
  };
}

// ============================================================================
// DYNAMIC ASSET RESOLUTION & COMPUTED MAPPING STATUS
// ============================================================================

export interface EmployeeAssignedAssetView {
  assetId: string;
  assetTag: string;
  assetType: string;
  assetName: string;
  serialNumber: string;
  assignedDate: string;
  condition: string;
  status: string;
  returnDate?: string;
  source: 'Asset Inventory' | 'Provisioning';
  canReturnViaInventory: boolean;
}

export function getEmployeeAssignedAssets(
  employeeId: string,
  assets: AssetRecord[],
  provisioningRecords: EmployeeProvisioningRecord[]
): EmployeeAssignedAssetView[] {
  const results: EmployeeAssignedAssetView[] = [];
  const seenAssetIds = new Set<string>();

  assets
    .filter((a) => a.assignedEmployeeId === employeeId)
    .forEach((a) => {
      seenAssetIds.add(a.id);
      results.push({
        assetId: a.id,
        assetTag: a.assetTag || a.id,
        assetType: a.category,
        assetName: a.name,
        serialNumber: a.serialNo || '—',
        assignedDate: a.assignedDate || '—',
        condition: a.condition || 'Good',
        status: a.status,
        returnDate: a.expectedReturnDate,
        source: 'Asset Inventory',
        canReturnViaInventory: ['Assigned', 'Allocated', 'In Custody', 'Issued'].includes(a.status),
      });
    });

  const prov = provisioningRecords.find((p) => p.employeeId === employeeId);
  (prov?.provisionedAssets || []).forEach((pa) => {
    const key = pa.assetId || pa.id;
    if (seenAssetIds.has(key)) return;
    results.push({
      assetId: key,
      assetTag: pa.assetCode || key,
      assetType: pa.assetType,
      assetName: pa.assetName,
      serialNumber: pa.serialNumber || '—',
      assignedDate: pa.assignedDate || '—',
      condition: pa.condition || 'New',
      status: pa.status,
      returnDate: pa.returnDetails?.returnedAt,
      source: 'Provisioning',
      canReturnViaInventory: false,
    });
  });

  return results;
}

export interface StatutoryEvaluationResult {
  pfDisplayStatus: StatutoryDisplayStatus;
  esiDisplayStatus: StatutoryDisplayStatus;
  pfMissing: string[];
  esiMissing: string[];
  pfChecklistOk: boolean;
  esiChecklistOk: boolean;
  statutoryReadiness: 'Configured' | 'Missing Info' | 'Not Applicable';
}

function isValidStatutoryId(val?: string): boolean {
  const s = (val || '').trim();
  return Boolean(s && s.toUpperCase() !== 'N/A' && s !== '-' && s !== '—');
}

/**
 * Evaluates PF & ESI display status and conditional completeness.
 * - Explicit "No" (Disabled / Not Applicable) counts as satisfied so employee can still be Fully Mapped.
 * - Explicit "Yes" with missing mandatory statutory details returns "Not Configured" and lists missing fields.
 */
export function evaluateStatutoryMapping(
  emp: Employee,
  mapping?: EmployeeMappingRecord
): StatutoryEvaluationResult {
  const pfApplicable = mapping ? mapping.pfApplicable : emp.pfApplicable;
  const esiApplicable = mapping ? mapping.esiApplicable : emp.esiApplicable;

  const pfMissing: string[] = [];
  let pfDisplayStatus: StatutoryDisplayStatus;
  let pfChecklistOk = true;

  if (pfApplicable === undefined) {
    pfDisplayStatus = 'Not Configured';
    pfMissing.push('PF Applicability');
    pfChecklistOk = false;
  } else if (!pfApplicable) {
    pfDisplayStatus = 'Disabled';
    pfChecklistOk = true;
  } else {
    const memberId = mapping?.pfMemberId ?? emp.pfMemberId;
    const uan = mapping?.pfUanNumber ?? emp.pfUanNumber;
    const joinDate = mapping?.pfJoiningDate ?? emp.pfJoiningDate;
    const basis = mapping?.pfContributionBasis ?? emp.pfContributionBasis ?? 'Basic';
    const pfWage = mapping?.pfWage ?? emp.pfWage;

    if (!isValidStatutoryId(memberId)) pfMissing.push('PF Member ID');
    if (!isValidStatutoryId(uan)) pfMissing.push('UAN');
    if (!joinDate) pfMissing.push('PF Joining Date');
    if (basis === 'Custom PF Wage' && (!pfWage || pfWage <= 0)) pfMissing.push('PF Wage');

    if (pfMissing.length === 0) {
      pfDisplayStatus = 'Enabled';
      pfChecklistOk = true;
    } else {
      pfDisplayStatus = 'Not Configured';
      pfChecklistOk = false;
    }
  }

  const esiMissing: string[] = [];
  let esiDisplayStatus: StatutoryDisplayStatus;
  let esiChecklistOk = true;

  if (esiApplicable === undefined) {
    esiDisplayStatus = 'Not Configured';
    esiMissing.push('ESI Applicability');
    esiChecklistOk = false;
  } else if (!esiApplicable) {
    esiDisplayStatus = 'Disabled';
    esiChecklistOk = true;
  } else {
    const esiNo = mapping?.esiNumber ?? emp.esiNumber;
    const esiJoin = mapping?.esiJoiningDate ?? emp.esiJoiningDate;
    const basis = mapping?.esiContributionBasis ?? emp.esiContributionBasis ?? 'Gross Salary';
    const esiWage = mapping?.esiWage ?? emp.esiWage;

    if (!isValidStatutoryId(esiNo)) esiMissing.push('ESI Number');
    if (!esiJoin) esiMissing.push('ESI Joining Date');
    if (basis === 'Custom ESI Wage' && (!esiWage || esiWage <= 0)) esiMissing.push('ESI Wage');

    if (esiMissing.length === 0) {
      esiDisplayStatus = 'Enabled';
      esiChecklistOk = true;
    } else {
      esiDisplayStatus = 'Not Configured';
      esiChecklistOk = false;
    }
  }

  let statutoryReadiness: 'Configured' | 'Missing Info' | 'Not Applicable';
  if (!pfChecklistOk || !esiChecklistOk) {
    statutoryReadiness = 'Missing Info';
  } else if (pfDisplayStatus === 'Disabled' && esiDisplayStatus === 'Disabled') {
    statutoryReadiness = 'Not Applicable';
  } else {
    statutoryReadiness = 'Configured';
  }

  return {
    pfDisplayStatus,
    esiDisplayStatus,
    pfMissing,
    esiMissing,
    pfChecklistOk,
    esiChecklistOk,
    statutoryReadiness,
  };
}

export interface ComputedEmployeeMappingEvaluation {
  orgStatus: SubMappingStatus;
  payrollStatus: SubMappingStatus;
  attendanceStatus: SubMappingStatus;
  leaveStatus: SubMappingStatus;
  assetStatus: SubMappingStatus;
  pfStatus: StatutoryDisplayStatus;
  esiStatus: StatutoryDisplayStatus;
  statutoryReadiness: 'Configured' | 'Missing Info' | 'Not Applicable';
  pfMissing: string[];
  esiMissing: string[];
  overallStatus: EmployeeMappingStatus;
  completedChecks: number;
  totalChecks: number;
  missingFields: string[];
  activeAssetCount: number;
  directReportsCount: number;
}

export function computeEmployeeMappingStatus(
  emp: Employee,
  mapping: EmployeeMappingRecord | undefined,
  allEmployees: Employee[],
  departments: DepartmentMasterItem[],
  designations: DesignationMasterItem[],
  shifts: ShiftDefinition[],
  assets: AssetRecord[],
  provisioningRecords: EmployeeProvisioningRecord[],
  allMappings: Record<string, EmployeeMappingRecord> = {}
): ComputedEmployeeMappingEvaluation {
  const assignedAssets = getEmployeeAssignedAssets(emp.id, assets, provisioningRecords);
  const activeAssets = assignedAssets.filter(
    (a) => !['Returned', 'Lost', 'Missing', 'Retired', 'Decommissioned'].includes(a.status)
  );

  // Direct reports dynamically calculated via reportingManagerId === emp.id
  const directReportsCount = allEmployees.filter((other) => {
    if (other.id === emp.id) return false;
    const otherMap = allMappings[other.id];
    const mgrId = otherMap?.reportingManagerId || other.reportingManagerId;
    return mgrId === emp.id;
  }).length;

  const statEval = evaluateStatutoryMapping(emp, mapping);

  if (!mapping) {
    return {
      orgStatus: 'Not Mapped',
      payrollStatus: 'Not Mapped',
      attendanceStatus: 'Not Mapped',
      leaveStatus: 'Not Mapped',
      assetStatus: activeAssets.length > 0 ? 'Mapped' : 'Not Mapped',
      pfStatus: statEval.pfDisplayStatus,
      esiStatus: statEval.esiDisplayStatus,
      statutoryReadiness: statEval.statutoryReadiness,
      pfMissing: statEval.pfMissing,
      esiMissing: statEval.esiMissing,
      overallStatus: 'Not Mapped',
      completedChecks: activeAssets.length > 0 ? 1 : 0,
      totalChecks: 10,
      missingFields: [
        'Branch',
        'Department',
        'Designation',
        'Reporting Manager',
        'Payroll Mapping',
        'PF Statutory Mapping',
        'ESI Statutory Mapping',
        'Attendance Mapping',
        'Leave Mapping',
      ],
      activeAssetCount: activeAssets.length,
      directReportsCount,
    };
  }

  const missing: string[] = [];

  // 1. Organizational checks
  const hasBranch = Boolean(mapping.branchId && getBranchById(mapping.branchId));
  const hasWorkLoc = Boolean(mapping.workLocationId && resolveWorkLocationById(mapping.workLocationId));
  const hasDept = Boolean(mapping.departmentId && departments.some((d) => d.id === mapping.departmentId));
  const hasDesig = Boolean(mapping.designationId && designations.some((d) => d.id === mapping.designationId));
  const hasValidManager = Boolean(
    mapping.isTopLevelExecutive ||
      (mapping.reportingManagerId &&
        mapping.reportingManagerId !== emp.id &&
        allEmployees.some((e) => e.id === mapping.reportingManagerId))
  );

  if (!hasBranch) missing.push('Branch');
  if (!hasWorkLoc) missing.push('Work Location');
  if (!hasDept) missing.push('Department');
  if (!hasDesig) missing.push('Designation');
  if (!hasValidManager) missing.push('Reporting Manager');

  const orgHits = [hasBranch, hasWorkLoc, hasDept, hasDesig, hasValidManager].filter(Boolean).length;
  const orgStatus: SubMappingStatus =
    orgHits === 5 ? 'Mapped' : orgHits > 0 ? 'Partial' : 'Not Mapped';

  // 2. Payroll checks
  const payMethod = mapping.paymentMethod || resolveSalaryPaymentMethod(emp);
  const hasBankOrCash =
    payMethod === 'Cash' ||
    Boolean(emp.bankName && emp.bankName !== 'N/A' && emp.accountNumber && emp.accountNumber !== 'N/A');
  const hasPayrollGroup = Boolean(
    mapping.payrollGroupId && CANONICAL_PAYROLL_GROUPS.some((g) => g.id === mapping.payrollGroupId)
  );
  const hasCostCenter = Boolean(
    mapping.costCenterId && CANONICAL_COST_CENTERS.some((c) => c.id === mapping.costCenterId)
  );
  const hasPayrollBranch = Boolean(mapping.payrollBranchId && getBranchById(mapping.payrollBranchId));
  const payrollChecks = [hasPayrollGroup, hasCostCenter, hasPayrollBranch, hasBankOrCash];
  if (!hasPayrollGroup) missing.push('Payroll Group');
  if (!hasCostCenter) missing.push('Cost Center');
  if (!hasPayrollBranch) missing.push('Payroll Branch');
  if (!hasBankOrCash) missing.push('Bank / Payment Details');
  const payrollHits = payrollChecks.filter(Boolean).length;
  const payrollStatus: SubMappingStatus =
    !mapping.payrollEligible
      ? 'Mapped'
      : payrollHits === 4
      ? 'Mapped'
      : payrollHits > 0
      ? 'Partial'
      : 'Not Mapped';

  // 2b. PF & ESI Statutory checks (Explicit "No" / Disabled counts as satisfied!)
  if (statEval.pfMissing.length > 0) {
    missing.push(`PF (${statEval.pfMissing.join(', ')})`);
  }
  if (statEval.esiMissing.length > 0) {
    missing.push(`ESI (${statEval.esiMissing.join(', ')})`);
  }

  // 3. Attendance checks
  const hasShift = Boolean(mapping.shiftId && shifts.some((s) => s.id === mapping.shiftId));
  const hasAttGroup = Boolean(
    mapping.attendanceGroupId && CANONICAL_ATTENDANCE_GROUPS.some((g) => g.id === mapping.attendanceGroupId)
  );
  const hasWeeklyOff = Boolean(mapping.weeklyOffPolicy);
  const hasAttLoc = Boolean(mapping.attendanceLocationId && resolveWorkLocationById(mapping.attendanceLocationId));
  const attChecks = [hasShift, hasAttGroup, hasWeeklyOff, hasAttLoc];
  if (!hasShift) missing.push('Shift');
  if (!hasAttGroup) missing.push('Attendance Group');
  if (!hasWeeklyOff) missing.push('Weekly Off Policy');
  if (!hasAttLoc) missing.push('Attendance Location');
  const attHits = attChecks.filter(Boolean).length;
  const attendanceStatus: SubMappingStatus =
    !mapping.attendanceEligible
      ? 'Mapped'
      : attHits === 4
      ? 'Mapped'
      : attHits > 0
      ? 'Partial'
      : 'Not Mapped';

  // 4. Leave checks
  const hasLeavePolicy = Boolean(
    mapping.leavePolicyId && CANONICAL_LEAVE_POLICY_BUNDLES.some((l) => l.id === mapping.leavePolicyId)
  );
  const hasHolidayCal = Boolean(
    mapping.holidayCalendarId &&
      CANONICAL_HOLIDAY_CALENDARS.some((h) => h.id === mapping.holidayCalendarId)
  );
  const hasLeaveGroup = Boolean(mapping.leaveGroupId);
  const leaveChecks = [hasLeavePolicy, hasHolidayCal, hasLeaveGroup];
  if (!hasLeavePolicy) missing.push('Leave Policy');
  if (!hasHolidayCal) missing.push('Holiday Calendar');
  const leaveHits = leaveChecks.filter(Boolean).length;
  const leaveStatus: SubMappingStatus =
    !mapping.leaveEligible
      ? 'Mapped'
      : leaveHits === 3
      ? 'Mapped'
      : leaveHits > 0
      ? 'Partial'
      : 'Not Mapped';

  // 5. Asset checks (derived strictly from canonical Asset Inventory + Provisioning)
  const assetStatus: SubMappingStatus = activeAssets.length > 0 ? 'Mapped' : 'Not Mapped';
  if (activeAssets.length === 0) missing.push('Assigned Asset');

  const checklistBooleans = [
    hasBranch && hasWorkLoc,
    hasDept,
    hasDesig,
    hasValidManager,
    payrollStatus === 'Mapped',
    statEval.pfChecklistOk,
    statEval.esiChecklistOk,
    attendanceStatus === 'Mapped',
    leaveStatus === 'Mapped',
    assetStatus === 'Mapped',
  ];
  const completedChecks = checklistBooleans.filter(Boolean).length;

  let overallStatus: EmployeeMappingStatus;
  if (
    orgStatus === 'Mapped' &&
    payrollStatus === 'Mapped' &&
    statEval.pfChecklistOk &&
    statEval.esiChecklistOk &&
    attendanceStatus === 'Mapped' &&
    leaveStatus === 'Mapped' &&
    assetStatus === 'Mapped'
  ) {
    overallStatus = 'Fully Mapped';
  } else if (
    orgStatus === 'Not Mapped' &&
    payrollStatus === 'Not Mapped' &&
    attendanceStatus === 'Not Mapped' &&
    leaveStatus === 'Not Mapped'
  ) {
    overallStatus = 'Not Mapped';
  } else {
    overallStatus = 'Partially Mapped';
  }

  return {
    orgStatus,
    payrollStatus,
    attendanceStatus,
    leaveStatus,
    assetStatus,
    pfStatus: statEval.pfDisplayStatus,
    esiStatus: statEval.esiDisplayStatus,
    statutoryReadiness: statEval.statutoryReadiness,
    pfMissing: statEval.pfMissing,
    esiMissing: statEval.esiMissing,
    overallStatus,
    completedChecks,
    totalChecks: checklistBooleans.length,
    missingFields: missing,
    activeAssetCount: activeAssets.length,
    directReportsCount,
  };
}

// ============================================================================
// DATA INTEGRITY VALIDATOR (SECTION 26)
// ============================================================================

export interface MappingValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateEmployeeMappingUpdate(
  employeeId: string,
  updates: Partial<EmployeeMappingUpdatePayload>,
  context: {
    employees: Employee[];
    departments: DepartmentMasterItem[];
    designations: DesignationMasterItem[];
    shifts: ShiftDefinition[];
    kioskDevices: KioskDevice[];
  },
  options?: {
    validateStatutoryDetails?: boolean;
    existingMapping?: EmployeeMappingRecord;
  }
): MappingValidationResult {
  const errors: string[] = [];

  const emp = context.employees.find((e) => e.id === employeeId);
  if (!emp) {
    errors.push(`Employee ID "${employeeId}" does not exist in Employee Master.`);
    return { valid: false, errors };
  }

  if (updates.branchId !== undefined && updates.branchId !== ('' as BranchLocation)) {
    const branch = getBranchById(updates.branchId);
    if (!branch || !isCanonicalActiveBranchId(updates.branchId)) {
      errors.push(`Branch ID "${updates.branchId}" is not an active branch in Branch Master.`);
    }
  }

  if (updates.workLocationId !== undefined && updates.workLocationId !== '') {
    const loc = resolveWorkLocationById(updates.workLocationId);
    if (!loc || !loc.active) {
      errors.push(`Work Location ID "${updates.workLocationId}" is invalid or inactive.`);
    }
  }

  if (updates.departmentId !== undefined && updates.departmentId !== '') {
    const dept = context.departments.find((d) => d.id === updates.departmentId);
    if (!dept || !dept.active) {
      errors.push(`Department ID "${updates.departmentId}" is invalid or inactive.`);
    }
  }

  if (updates.designationId !== undefined && updates.designationId !== '') {
    const desig = context.designations.find((d) => d.id === updates.designationId);
    if (!desig || !desig.active) {
      errors.push(`Designation ID "${updates.designationId}" is invalid or inactive.`);
    }
  }

  if (updates.reportingManagerId !== undefined && updates.reportingManagerId !== '') {
    if (updates.reportingManagerId === employeeId) {
      errors.push('An employee cannot report to themselves.');
    } else {
      const mgr = context.employees.find((e) => e.id === updates.reportingManagerId);
      if (!mgr) {
        errors.push(`Reporting Manager "${updates.reportingManagerId}" does not exist in Employee Master.`);
      } else if (['Exited', 'Terminated', 'Resigned', 'Inactive'].includes(mgr.status)) {
        errors.push(`Reporting Manager "${mgr.fullName}" (${mgr.id}) is inactive/exited and cannot be assigned.`);
      }
    }
  }

  if (updates.payrollGroupId !== undefined && updates.payrollGroupId !== '') {
    const pg = CANONICAL_PAYROLL_GROUPS.find((g) => g.id === updates.payrollGroupId);
    if (!pg || !pg.active) {
      errors.push(`Payroll Group "${updates.payrollGroupId}" is invalid or inactive.`);
    }
  }

  if (updates.payrollBranchId !== undefined && updates.payrollBranchId !== ('' as BranchLocation)) {
    if (!getBranchById(updates.payrollBranchId) || !isCanonicalActiveBranchId(updates.payrollBranchId)) {
      errors.push(`Payroll Branch "${updates.payrollBranchId}" is not an active branch in Branch Master.`);
    }
  }

  if (updates.costCenterId !== undefined && updates.costCenterId !== '') {
    const cc = CANONICAL_COST_CENTERS.find((c) => c.id === updates.costCenterId);
    if (!cc || !cc.active) {
      errors.push(`Cost Center "${updates.costCenterId}" is invalid or inactive.`);
    }
  }

  if (updates.shiftId !== undefined && updates.shiftId !== '') {
    const shift = context.shifts.find((s) => s.id === updates.shiftId);
    if (!shift || !shift.isActive) {
      errors.push(`Shift ID "${updates.shiftId}" does not exist or is inactive.`);
    }
  }

  if (updates.attendanceGroupId !== undefined && updates.attendanceGroupId !== '') {
    const ag = CANONICAL_ATTENDANCE_GROUPS.find((g) => g.id === updates.attendanceGroupId);
    if (!ag || !ag.active) {
      errors.push(`Attendance Group "${updates.attendanceGroupId}" is invalid or inactive.`);
    }
  }

  if (updates.biometricDeviceId !== undefined && updates.biometricDeviceId !== '') {
    const dev = context.kioskDevices.find((d) => d.id === updates.biometricDeviceId);
    if (!dev) {
      errors.push(`Biometric/Kiosk Device "${updates.biometricDeviceId}" does not exist.`);
    }
  }

  if (updates.leavePolicyId !== undefined && updates.leavePolicyId !== '') {
    const lp = CANONICAL_LEAVE_POLICY_BUNDLES.find((l) => l.id === updates.leavePolicyId);
    if (!lp || !lp.active) {
      errors.push(`Leave Policy "${updates.leavePolicyId}" is invalid or inactive.`);
    }
  }

  if (updates.holidayCalendarId !== undefined && updates.holidayCalendarId !== '') {
    const hc = CANONICAL_HOLIDAY_CALENDARS.find((h) => h.id === updates.holidayCalendarId);
    if (!hc || !hc.active) {
      errors.push(`Holiday Calendar "${updates.holidayCalendarId}" is invalid or inactive.`);
    }
  }

  // Numeric sanity bounds for statutory rates & wages
  if (updates.employeePfRate !== undefined && (updates.employeePfRate < 0 || updates.employeePfRate > 100)) {
    errors.push('Employee PF contribution rate must be between 0% and 100%.');
  }
  if (updates.employerPfRate !== undefined && (updates.employerPfRate < 0 || updates.employerPfRate > 100)) {
    errors.push('Employer PF contribution rate must be between 0% and 100%.');
  }
  if (updates.employeeEsiRate !== undefined && (updates.employeeEsiRate < 0 || updates.employeeEsiRate > 100)) {
    errors.push('Employee ESI contribution rate must be between 0% and 100%.');
  }
  if (updates.employerEsiRate !== undefined && (updates.employerEsiRate < 0 || updates.employerEsiRate > 100)) {
    errors.push('Employer ESI contribution rate must be between 0% and 100%.');
  }
  if (updates.pfWage !== undefined && updates.pfWage < 0) {
    errors.push('PF Wage cannot be negative.');
  }
  if (updates.esiWage !== undefined && updates.esiWage < 0) {
    errors.push('ESI Wage cannot be negative.');
  }

  // Conditional PF & ESI Statutory Details Validation (Section 11)
  if (options?.validateStatutoryDetails) {
    const existing = options.existingMapping;
    const effectivePfApp =
      updates.pfApplicable !== undefined
        ? updates.pfApplicable
        : existing?.pfApplicable ?? emp.pfApplicable ?? false;

    if (effectivePfApp) {
      const memberId = updates.pfMemberId !== undefined ? updates.pfMemberId : existing?.pfMemberId ?? emp.pfMemberId;
      const uan = updates.pfUanNumber !== undefined ? updates.pfUanNumber : existing?.pfUanNumber ?? emp.pfUanNumber;
      const pfJoin =
        updates.pfJoiningDate !== undefined ? updates.pfJoiningDate : existing?.pfJoiningDate ?? emp.pfJoiningDate;
      const pfBasis =
        updates.pfContributionBasis ?? existing?.pfContributionBasis ?? emp.pfContributionBasis ?? 'Basic';
      const pfWage = updates.pfWage !== undefined ? updates.pfWage : existing?.pfWage ?? emp.pfWage;

      if (!isValidStatutoryId(memberId)) {
        errors.push('PF Member ID is required when PF Applicable is set to Yes.');
      }
      if (!isValidStatutoryId(uan)) {
        errors.push('Valid UAN is required when PF Applicable is set to Yes.');
      }
      if (!pfJoin) {
        errors.push('PF Joining Date is required when PF Applicable is set to Yes.');
      }
      if (pfBasis === 'Custom PF Wage' && (!pfWage || pfWage <= 0)) {
        errors.push('Custom PF Wage must be greater than ₹0 when Custom PF Wage basis is selected.');
      }
    }

    const effectiveEsiApp =
      updates.esiApplicable !== undefined
        ? updates.esiApplicable
        : existing?.esiApplicable ?? emp.esiApplicable ?? false;

    if (effectiveEsiApp) {
      const esiNo = updates.esiNumber !== undefined ? updates.esiNumber : existing?.esiNumber ?? emp.esiNumber;
      const esiJoin =
        updates.esiJoiningDate !== undefined ? updates.esiJoiningDate : existing?.esiJoiningDate ?? emp.esiJoiningDate;
      const esiBasis =
        updates.esiContributionBasis ?? existing?.esiContributionBasis ?? emp.esiContributionBasis ?? 'Gross Salary';
      const esiWage = updates.esiWage !== undefined ? updates.esiWage : existing?.esiWage ?? emp.esiWage;

      if (!isValidStatutoryId(esiNo)) {
        errors.push('ESI Number / Insurance Number is required when ESI Applicable is set to Yes.');
      }
      if (!esiJoin) {
        errors.push('ESI Joining Date is required when ESI Applicable is set to Yes.');
      }
      if (esiBasis === 'Custom ESI Wage' && (!esiWage || esiWage <= 0)) {
        errors.push('Custom ESI Wage must be greater than ₹0 when Custom ESI Wage basis is selected.');
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function subtractOneDayIso(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return isoDate;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().split('T')[0];
}

export function formatMappingDateHuman(isoDate?: string): string {
  if (!isoDate) return '—';
  const d = new Date(`${isoDate.split('T')[0]}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function getMasterDisplayHelpers(
  employees: Employee[],
  departments: DepartmentMasterItem[],
  designations: DesignationMasterItem[],
  shifts: ShiftDefinition[]
) {
  return {
    branchName: (id?: BranchLocation) =>
      id ? getBranchNameById(id, 'Branch Mapping Required') : 'Branch Mapping Required',
    workLocationName: (id?: string) =>
      resolveWorkLocationById(id)?.name || (id ? id : 'Needs Mapping'),
    departmentName: (id?: string) =>
      departments.find((d) => d.id === id)?.name || (id ? id : 'Needs Mapping'),
    designationName: (id?: string) =>
      designations.find((d) => d.id === id)?.name || (id ? id : 'Needs Mapping'),
    managerLabel: (id?: string, isTopExec?: boolean) => {
      if (isTopExec && !id) return 'Executive Board / Top Head';
      if (!id) return 'Needs Mapping';
      const mgr = employees.find((e) => e.id === id);
      return mgr ? `${mgr.fullName} (${mgr.id})` : id;
    },
    payrollGroupName: (id?: string) =>
      CANONICAL_PAYROLL_GROUPS.find((g) => g.id === id)?.name || 'Needs Mapping',
    costCenterName: (id?: string) =>
      CANONICAL_COST_CENTERS.find((c) => c.id === id)?.name || 'Needs Mapping',
    shiftName: (id?: string) => {
      const sh = shifts.find((s) => s.id === id);
      return sh ? `${sh.name} (${sh.startTime}–${sh.endTime})` : 'Needs Mapping';
    },
    attendanceGroupName: (id?: string) =>
      CANONICAL_ATTENDANCE_GROUPS.find((a) => a.id === id)?.name || 'Needs Mapping',
    leavePolicyName: (id?: string) =>
      CANONICAL_LEAVE_POLICY_BUNDLES.find((l) => l.id === id)?.name || 'Needs Mapping',
    holidayCalendarName: (id?: string) =>
      CANONICAL_HOLIDAY_CALENDARS.find((h) => h.id === id)?.name || 'Needs Mapping',
  };
}
