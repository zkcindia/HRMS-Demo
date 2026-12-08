import * as XLSX from 'xlsx';
import {
  AssetRecord,
  BranchLocation,
  DepartmentMasterItem,
  DesignationMasterItem,
  Employee,
  EmployeeMappingRecord,
  EmployeeMappingUpdatePayload,
  EmployeeProvisioningRecord,
} from '../types/hrms';
import { KioskDevice, ShiftDefinition } from '../types/attendance';
import { getBranchById, getBranchNameById } from './branchMaster';
import {
  CANONICAL_ATTENDANCE_GROUPS,
  CANONICAL_HOLIDAY_CALENDARS,
  CANONICAL_LEAVE_POLICY_BUNDLES,
  CANONICAL_PAYROLL_GROUPS,
  computeEmployeeMappingStatus,
  getMasterDisplayHelpers,
  resolveWorkLocationById,
  validateEmployeeMappingUpdate,
} from './employeeMappingEngine';

export interface EmployeeMappingExportRow {
  'Employee ID': string;
  'Employee Name': string;
  'Employee Code': string;
  'Department ID': string;
  Department: string;
  'Designation ID': string;
  Designation: string;
  'Branch ID': string;
  Branch: string;
  'Work Location ID': string;
  'Work Location': string;
  'Reporting Manager ID': string;
  'Reporting Manager': string;
  'Payroll Group ID': string;
  'Payroll Group': string;
  'Attendance Group ID': string;
  'Attendance Group': string;
  'Shift ID': string;
  'Leave Policy ID': string;
  'Leave Policy': string;
  'PF Applicable': string;
  'PF Status': string;
  'ESI Applicable': string;
  'ESI Status': string;
  'Mapping Status': string;
}

export interface StatutoryMappingReportRow {
  'Employee ID': string;
  'Employee Name': string;
  'Employee Code': string;
  Branch: string;
  Department: string;
  Designation: string;
  'PF Applicable': string;
  'PF Member ID': string;
  UAN: string;
  'PF Joining Date': string;
  'ESI Applicable': string;
  'ESI Number': string;
  'ESI Joining Date': string;
  'Mapping Status': string;
}

export function buildEmployeeMappingExportRows(params: {
  employees: Employee[];
  allEmployees: Employee[];
  mappings: Record<string, EmployeeMappingRecord>;
  departments: DepartmentMasterItem[];
  designations: DesignationMasterItem[];
  shifts: ShiftDefinition[];
  assets: AssetRecord[];
  provisioningRecords: EmployeeProvisioningRecord[];
}): EmployeeMappingExportRow[] {
  const {
    employees,
    allEmployees,
    mappings,
    departments,
    designations,
    shifts,
    assets,
    provisioningRecords,
  } = params;
  const helpers = getMasterDisplayHelpers(allEmployees, departments, designations, shifts);

  return employees.map((emp) => {
    const m = mappings[emp.id];
    const evalRes = computeEmployeeMappingStatus(
      emp,
      m,
      allEmployees,
      departments,
      designations,
      shifts,
      assets,
      provisioningRecords,
      mappings
    );

    return {
      'Employee ID': emp.id,
      'Employee Name': emp.fullName,
      'Employee Code': emp.employeeCode,
      'Department ID': m?.departmentId || '',
      Department: helpers.departmentName(m?.departmentId),
      'Designation ID': m?.designationId || '',
      Designation: helpers.designationName(m?.designationId),
      'Branch ID': m?.branchId || '',
      Branch: m?.branchId ? getBranchNameById(m.branchId) : 'Needs Mapping',
      'Work Location ID': m?.workLocationId || '',
      'Work Location': helpers.workLocationName(m?.workLocationId),
      'Reporting Manager ID': m?.reportingManagerId || '',
      'Reporting Manager': helpers.managerLabel(m?.reportingManagerId, m?.isTopLevelExecutive),
      'Payroll Group ID': m?.payrollGroupId || '',
      'Payroll Group': helpers.payrollGroupName(m?.payrollGroupId),
      'Attendance Group ID': m?.attendanceGroupId || '',
      'Attendance Group': helpers.attendanceGroupName(m?.attendanceGroupId),
      'Shift ID': m?.shiftId || '',
      'Leave Policy ID': m?.leavePolicyId || '',
      'Leave Policy': helpers.leavePolicyName(m?.leavePolicyId),
      'PF Applicable': (m?.pfApplicable ?? emp.pfApplicable) ? 'Yes' : 'No',
      'PF Status': evalRes.pfStatus,
      'ESI Applicable': (m?.esiApplicable ?? emp.esiApplicable) ? 'Yes' : 'No',
      'ESI Status': evalRes.esiStatus,
      'Mapping Status': evalRes.overallStatus,
    };
  });
}

export function buildStatutoryMappingReportRows(params: {
  employees: Employee[];
  allEmployees: Employee[];
  mappings: Record<string, EmployeeMappingRecord>;
  departments: DepartmentMasterItem[];
  designations: DesignationMasterItem[];
  shifts: ShiftDefinition[];
  assets: AssetRecord[];
  provisioningRecords: EmployeeProvisioningRecord[];
}): StatutoryMappingReportRow[] {
  const {
    employees,
    allEmployees,
    mappings,
    departments,
    designations,
    shifts,
    assets,
    provisioningRecords,
  } = params;
  const helpers = getMasterDisplayHelpers(allEmployees, departments, designations, shifts);

  return employees.map((emp) => {
    const m = mappings[emp.id];
    const evalRes = computeEmployeeMappingStatus(
      emp,
      m,
      allEmployees,
      departments,
      designations,
      shifts,
      assets,
      provisioningRecords,
      mappings
    );

    const pfApplicable = m ? m.pfApplicable : Boolean(emp.pfApplicable);
    const esiApplicable = m ? m.esiApplicable : Boolean(emp.esiApplicable);

    return {
      'Employee ID': emp.id,
      'Employee Name': emp.fullName,
      'Employee Code': emp.employeeCode,
      Branch: m?.branchId ? getBranchNameById(m.branchId) : getBranchNameById(emp.branch, emp.branchName),
      Department: helpers.departmentName(m?.departmentId) !== 'Needs Mapping'
        ? helpers.departmentName(m?.departmentId)
        : emp.department,
      Designation: helpers.designationName(m?.designationId) !== 'Needs Mapping'
        ? helpers.designationName(m?.designationId)
        : emp.designation,
      'PF Applicable': pfApplicable ? 'Yes' : 'No',
      'PF Member ID': pfApplicable ? (m?.pfMemberId ?? emp.pfMemberId ?? '') : 'N/A',
      UAN: pfApplicable ? (m?.pfUanNumber ?? emp.pfUanNumber ?? '') : 'N/A',
      'PF Joining Date': pfApplicable ? (m?.pfJoiningDate ?? emp.pfJoiningDate ?? '') : 'N/A',
      'ESI Applicable': esiApplicable ? 'Yes' : 'No',
      'ESI Number': esiApplicable ? (m?.esiNumber ?? emp.esiNumber ?? '') : 'N/A',
      'ESI Joining Date': esiApplicable ? (m?.esiJoiningDate ?? emp.esiJoiningDate ?? '') : 'N/A',
      'Mapping Status': evalRes.overallStatus,
    };
  });
}

export function exportEmployeeMappingsToExcel(
  rows: EmployeeMappingExportRow[],
  filenamePrefix = 'ZKC_Employee_Mapping'
): string {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 14 },
    { wch: 24 },
    { wch: 14 },
    { wch: 15 },
    { wch: 28 },
    { wch: 14 },
    { wch: 30 },
    { wch: 14 },
    { wch: 20 },
    { wch: 16 },
    { wch: 30 },
    { wch: 20 },
    { wch: 26 },
    { wch: 18 },
    { wch: 30 },
    { wch: 18 },
    { wch: 28 },
    { wch: 16 },
    { wch: 16 },
    { wch: 28 },
    { wch: 14 },
    { wch: 16 },
    { wch: 14 },
    { wch: 16 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Employee Mapping');

  const today = new Date().toISOString().split('T')[0];
  const fileName = `${filenamePrefix}_${today}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}

export function exportStatutoryMappingReportToExcel(
  rows: StatutoryMappingReportRow[],
  filenamePrefix = 'ZKC_PF_ESI_Statutory_Report'
): string {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [
    { wch: 14 },
    { wch: 24 },
    { wch: 14 },
    { wch: 20 },
    { wch: 26 },
    { wch: 28 },
    { wch: 14 },
    { wch: 26 },
    { wch: 18 },
    { wch: 16 },
    { wch: 14 },
    { wch: 20 },
    { wch: 16 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'PF & ESI Statutory Report');

  const today = new Date().toISOString().split('T')[0];
  const fileName = `${filenamePrefix}_${today}.xlsx`;
  XLSX.writeFile(wb, fileName);
  return fileName;
}

export interface ParsedMappingImportRow {
  rowNumber: number;
  employeeId: string;
  updates: Partial<EmployeeMappingUpdatePayload>;
}

export interface MappingImportValidationError {
  rowNumber: number;
  employeeId: string;
  message: string;
}

export interface MappingImportValidationResult {
  valid: boolean;
  totalRows: number;
  parsedRows: ParsedMappingImportRow[];
  errors: MappingImportValidationError[];
}

function readCell(raw: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const val = raw[k];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      return String(val).trim();
    }
  }
  return '';
}

/**
 * Parses and strictly validates an uploaded Employee Mapping Excel/CSV sheet.
 * Enforces all-or-nothing integrity: any invalid ID, missing employee, self-reporting,
 * or duplicate employee row fails validation before anything is written.
 */
export function validateEmployeeMappingImportRows(
  rawRows: Record<string, unknown>[],
  context: {
    employees: Employee[];
    departments: DepartmentMasterItem[];
    designations: DesignationMasterItem[];
    shifts: ShiftDefinition[];
    kioskDevices: KioskDevice[];
  }
): MappingImportValidationResult {
  const errors: MappingImportValidationError[] = [];
  const parsedRows: ParsedMappingImportRow[] = [];
  const seenEmployeeIds = new Set<string>();

  if (!rawRows || rawRows.length === 0) {
    return {
      valid: false,
      totalRows: 0,
      parsedRows: [],
      errors: [{ rowNumber: 1, employeeId: '', message: 'Uploaded sheet contains no data rows.' }],
    };
  }

  rawRows.forEach((raw, idx) => {
    const rowNumber = idx + 2; // 1-indexed + header row
    const employeeId = readCell(raw, ['Employee ID', 'employeeId', 'employee_id', 'EMP_ID']);

    if (!employeeId) {
      errors.push({
        rowNumber,
        employeeId: '',
        message: 'Employee ID is required.',
      });
      return;
    }

    if (seenEmployeeIds.has(employeeId)) {
      errors.push({
        rowNumber,
        employeeId,
        message: `Duplicate mapping row detected for Employee ID "${employeeId}".`,
      });
      return;
    }
    seenEmployeeIds.add(employeeId);

    const branchIdRaw = readCell(raw, ['Branch ID', 'branchId', 'branch_id']);
    const deptIdRaw = readCell(raw, ['Department ID', 'departmentId', 'department_id']);
    const desigIdRaw = readCell(raw, ['Designation ID', 'designationId', 'designation_id']);
    const workLocIdRaw = readCell(raw, ['Work Location ID', 'workLocationId', 'work_location_id']);
    const managerIdRaw = readCell(raw, [
      'Reporting Manager ID',
      'reportingManagerId',
      'reporting_manager_id',
      'Manager ID',
    ]);
    const payrollGroupIdRaw = readCell(raw, ['Payroll Group ID', 'payrollGroupId', 'payroll_group_id']);
    const attGroupIdRaw = readCell(raw, ['Attendance Group ID', 'attendanceGroupId', 'attendance_group_id']);
    const shiftIdRaw = readCell(raw, ['Shift ID', 'shiftId', 'shift_id']);
    const leavePolicyIdRaw = readCell(raw, ['Leave Policy ID', 'leavePolicyId', 'leave_policy_id']);
    const holidayCalIdRaw = readCell(raw, ['Holiday Calendar ID', 'holidayCalendarId', 'holiday_calendar_id']);

    const updates: Partial<EmployeeMappingUpdatePayload> = {};

    if (branchIdRaw) {
      const br = getBranchById(branchIdRaw.toLowerCase());
      if (!br) {
        errors.push({
          rowNumber,
          employeeId,
          message: `Branch ID "${branchIdRaw}" does not exist in Branch Master.`,
        });
      } else {
        updates.branchId = br.id as BranchLocation;
        updates.payrollBranchId = br.id as BranchLocation;
      }
    }

    if (deptIdRaw) updates.departmentId = deptIdRaw;
    if (desigIdRaw) updates.designationId = desigIdRaw;
    if (workLocIdRaw) {
      const loc = resolveWorkLocationById(workLocIdRaw);
      if (!loc) {
        errors.push({
          rowNumber,
          employeeId,
          message: `Work Location ID "${workLocIdRaw}" does not exist.`,
        });
      } else {
        updates.workLocationId = loc.id;
        updates.attendanceLocationId = loc.id;
      }
    }
    if (managerIdRaw) updates.reportingManagerId = managerIdRaw;
    if (payrollGroupIdRaw) {
      const pg = CANONICAL_PAYROLL_GROUPS.find((g) => g.id === payrollGroupIdRaw);
      if (!pg) {
        errors.push({
          rowNumber,
          employeeId,
          message: `Payroll Group ID "${payrollGroupIdRaw}" does not exist.`,
        });
      } else {
        updates.payrollGroupId = pg.id;
      }
    }
    if (attGroupIdRaw) {
      const ag = CANONICAL_ATTENDANCE_GROUPS.find((a) => a.id === attGroupIdRaw);
      if (!ag) {
        errors.push({
          rowNumber,
          employeeId,
          message: `Attendance Group ID "${attGroupIdRaw}" does not exist.`,
        });
      } else {
        updates.attendanceGroupId = ag.id;
      }
    }
    if (shiftIdRaw) updates.shiftId = shiftIdRaw;
    if (leavePolicyIdRaw) {
      const lp = CANONICAL_LEAVE_POLICY_BUNDLES.find((l) => l.id === leavePolicyIdRaw);
      if (!lp) {
        errors.push({
          rowNumber,
          employeeId,
          message: `Leave Policy ID "${leavePolicyIdRaw}" does not exist.`,
        });
      } else {
        updates.leavePolicyId = lp.id;
        updates.leaveGroupId = lp.leaveGroup;
        updates.accrualPolicy = lp.accrualPolicy;
        updates.carryForwardPolicy = lp.carryForwardPolicy;
      }
    }
    if (holidayCalIdRaw) {
      const hc = CANONICAL_HOLIDAY_CALENDARS.find((h) => h.id === holidayCalIdRaw);
      if (!hc) {
        errors.push({
          rowNumber,
          employeeId,
          message: `Holiday Calendar ID "${holidayCalIdRaw}" does not exist.`,
        });
      } else {
        updates.holidayCalendarId = hc.id;
      }
    }

    const rowValidation = validateEmployeeMappingUpdate(employeeId, updates, context);
    rowValidation.errors.forEach((msg) => {
      errors.push({ rowNumber, employeeId, message: msg });
    });

    if (rowValidation.valid) {
      parsedRows.push({ rowNumber, employeeId, updates });
    }
  });

  return {
    valid: errors.length === 0 && parsedRows.length > 0,
    totalRows: rawRows.length,
    parsedRows,
    errors,
  };
}

export async function parseEmployeeMappingExcelFile(
  file: File
): Promise<Record<string, unknown>[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) return [];
  const worksheet = workbook.Sheets[firstSheetName];
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, { defval: '' });
}
