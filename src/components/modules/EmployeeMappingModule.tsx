import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Filter,
  Layers,
  Network,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import { mapUserRoleToRoleLabel } from '../../utils/rbacConfig';
import {
  BranchLocation,
  Employee,
  EmployeeMappingStatus,
  EmployeeMappingUpdatePayload,
  StatutoryDisplayStatus,
} from '../../types/hrms';
import { CANONICAL_BRANCHES } from '../../utils/branchMaster';
import {
  CANONICAL_LEAVE_POLICY_BUNDLES,
  CANONICAL_PAYROLL_GROUPS,
  CANONICAL_WORK_LOCATIONS,
  computeEmployeeMappingStatus,
  deriveInitialEmployeeMapping,
  getMasterDisplayHelpers,
} from '../../utils/employeeMappingEngine';
import {
  MappingImportValidationResult,
  buildEmployeeMappingExportRows,
  buildStatutoryMappingReportRows,
  exportEmployeeMappingsToExcel,
  exportStatutoryMappingReportToExcel,
  parseEmployeeMappingExcelFile,
  validateEmployeeMappingImportRows,
} from '../../utils/employeeMappingExcel';
import { EmployeeMappingEditor, MappingEditorTab } from './EmployeeMappingEditor';

const statutoryPillClass = (status: StatutoryDisplayStatus) => {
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

const subPillClass = (status: 'Mapped' | 'Partial' | 'Not Mapped' | 'Exempt' | 'No Assets') => {
  switch (status) {
    case 'Mapped':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Partial':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'Exempt':
    case 'No Assets':
      return 'bg-slate-100 text-slate-600 border-slate-200';
    case 'Not Mapped':
    default:
      return 'bg-rose-50 text-rose-700 border-rose-200';
  }
};

const overallPillClass = (status: EmployeeMappingStatus) => {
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

export const EmployeeMappingModule: React.FC = () => {
  const {
    employees,
    activeBranch,
    departmentMaster,
    designationMaster,
    shifts,
    shiftAssignments,
    kioskDevices,
    assets,
    provisioningRecords,
    employeeMappings,
    employeeMappingFocusTarget,
    setEmployeeMappingFocusTarget,
    bulkUpdateEmployeeMappings,
    importEmployeeMappingsBatch,
    openDossier,
    setActiveModule,
    showToast,
  } = useHRMS();

  const { effectiveRole, roleGroup, can, scopedEmployees, currentEmployee } = useRbac();

  const todayStr = new Date().toISOString().split('T')[0];

  const canEditOrg =
    (roleGroup === 'super_admin' ||
      roleGroup === 'hr_manager' ||
      (can('employee_mapping', 'edit') && roleGroup !== 'finance_manager')) &&
    roleGroup !== 'employee' &&
    roleGroup !== 'manager';

  const canEditPayroll =
    canEditOrg || (roleGroup === 'finance_manager' && can('employee_mapping', 'edit'));

  const canExport = can('employee_mapping', 'export') || can('employees', 'export') || roleGroup === 'super_admin';

  // Role-scoped & active-branch-scoped employees
  const visibleEmployees = useMemo(() => {
    let base: Employee[] = [];
    if (roleGroup === 'employee') {
      base = currentEmployee ? [currentEmployee] : [];
    } else {
      base = scopedEmployees;
    }
    if (activeBranch && activeBranch !== 'all' && roleGroup !== 'employee') {
      return base.filter((e) => {
        const mapRec = employeeMappings[e.id];
        const br = mapRec?.branchId || e.branch;
        return br === activeBranch;
      });
    }
    return base;
  }, [roleGroup, currentEmployee, scopedEmployees, activeBranch, employeeMappings]);

  const helpers = useMemo(
    () => getMasterDisplayHelpers(employees, departmentMaster, designationMaster, shifts),
    [employees, departmentMaster, designationMaster, shifts]
  );

  // Enrich every visible employee with live mapping record + computed status
  const enrichedRows = useMemo(() => {
    return visibleEmployees.map((emp) => {
      const mapping =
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
      const status = computeEmployeeMappingStatus(
        emp,
        mapping,
        employees,
        departmentMaster,
        designationMaster,
        shifts,
        assets,
        provisioningRecords,
        employeeMappings
      );
      return {
        employee: emp,
        mapping,
        status,
      };
    });
  }, [
    visibleEmployees,
    employeeMappings,
    employees,
    departmentMaster,
    designationMaster,
    shifts,
    shiftAssignments,
    kioskDevices,
    assets,
    provisioningRecords,
  ]);

  // 10+ Filters State (including PF & ESI Statutory Filters)
  const [searchQuery, setSearchQuery] = useState('');
  const [employeeIdFilter, setEmployeeIdFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [desigFilter, setDesigFilter] = useState('ALL');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [locationFilter, setLocationFilter] = useState('ALL');
  const [managerFilter, setManagerFilter] = useState('ALL');
  const [empTypeFilter, setEmpTypeFilter] = useState('ALL');
  const [empStatusFilter, setEmpStatusFilter] = useState('ALL');
  const [mappingStatusFilter, setMappingStatusFilter] = useState<EmployeeMappingStatus | 'ALL'>('ALL');
  const [pfFilter, setPfFilter] = useState<'ALL' | 'YES' | 'NO' | 'MISSING'>('ALL');
  const [esiFilter, setEsiFilter] = useState<'ALL' | 'YES' | 'NO' | 'MISSING'>('ALL');
  const [statutoryReadinessFilter, setStatutoryReadinessFilter] = useState<
    'ALL' | 'Configured' | 'Missing Info' | 'Not Applicable'
  >('ALL');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  // Selection & Modals
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activeEditorEmployeeId, setActiveEditorEmployeeId] = useState<string | null>(null);
  const [activeEditorInitialTab, setActiveEditorInitialTab] = useState<MappingEditorTab | undefined>(undefined);

  // Bulk Modal State
  const [isBulkModalOpen, setIsBulkModalOpen] = useState(false);
  const [bulkStep, setBulkStep] = useState<'form' | 'confirm'>('form');
  const [bulkForm, setBulkForm] = useState({
    branchId: '',
    departmentId: '',
    designationId: '',
    reportingManagerId: '',
    shiftId: '',
    leavePolicyId: '',
    payrollGroupId: '',
    pfApplicable: '' as '' | 'yes' | 'no',
    esiApplicable: '' as '' | 'yes' | 'no',
    effectiveFrom: todayStr,
    reason: '',
  });

  // Excel Import Modal State
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [importValidation, setImportValidation] = useState<MappingImportValidationResult | null>(null);
  const [importEffectiveFrom, setImportEffectiveFrom] = useState(todayStr);
  const [importReason, setImportReason] = useState('Excel Employee Mapping Import');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Consume deep-link focus target from Dashboard KPIs, Employee Master, or Employee 360°
  useEffect(() => {
    if (!employeeMappingFocusTarget) return;
    if (employeeMappingFocusTarget.employeeId) {
      setActiveEditorEmployeeId(employeeMappingFocusTarget.employeeId);
      setActiveEditorInitialTab(employeeMappingFocusTarget.tab);
    }
    if (employeeMappingFocusTarget.statusFilter) {
      setMappingStatusFilter(
        employeeMappingFocusTarget.statusFilter === 'all' ? 'ALL' : employeeMappingFocusTarget.statusFilter
      );
    }
    setEmployeeMappingFocusTarget(null);
  }, [employeeMappingFocusTarget, setEmployeeMappingFocusTarget]);

  // Distinct active managers present in current mapping
  const managerFilterOptions = useMemo(() => {
    const ids = new Set<string>();
    enrichedRows.forEach((r) => {
      if (r.mapping.reportingManagerId) ids.add(r.mapping.reportingManagerId);
    });
    return Array.from(ids)
      .map((id) => employees.find((e) => e.id === id))
      .filter((e): e is Employee => Boolean(e));
  }, [enrichedRows, employees]);

  // Apply all 10 filters
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const idQ = employeeIdFilter.trim().toLowerCase();
    return enrichedRows.filter(({ employee: emp, mapping, status }) => {
      if (q) {
        const hay = `${emp.fullName} ${emp.id} ${emp.employeeCode} ${emp.email} ${emp.department} ${emp.designation}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (idQ && !emp.id.toLowerCase().includes(idQ) && !emp.employeeCode.toLowerCase().includes(idQ)) {
        return false;
      }
      if (deptFilter !== 'ALL' && mapping.departmentId !== deptFilter) return false;
      if (desigFilter !== 'ALL' && mapping.designationId !== desigFilter) return false;
      if (branchFilter !== 'ALL' && (mapping.branchId || emp.branch) !== branchFilter) return false;
      if (locationFilter !== 'ALL' && mapping.workLocationId !== locationFilter) return false;
      if (managerFilter !== 'ALL') {
        if (managerFilter === 'UNMAPPED') {
          if (mapping.reportingManagerId) return false;
        } else if (mapping.reportingManagerId !== managerFilter) {
          return false;
        }
      }
      if (empTypeFilter !== 'ALL' && emp.employmentType !== empTypeFilter) return false;
      if (empStatusFilter !== 'ALL' && emp.status !== empStatusFilter) return false;
      if (mappingStatusFilter !== 'ALL' && status.overallStatus !== mappingStatusFilter) return false;
      if (pfFilter === 'YES' && !mapping.pfApplicable) return false;
      if (pfFilter === 'NO' && mapping.pfApplicable) return false;
      if (pfFilter === 'MISSING' && status.pfStatus !== 'Not Configured') return false;
      if (esiFilter === 'YES' && !mapping.esiApplicable) return false;
      if (esiFilter === 'NO' && mapping.esiApplicable) return false;
      if (esiFilter === 'MISSING' && status.esiStatus !== 'Not Configured') return false;
      if (statutoryReadinessFilter !== 'ALL' && status.statutoryReadiness !== statutoryReadinessFilter) {
        return false;
      }
      return true;
    });
  }, [
    enrichedRows,
    searchQuery,
    employeeIdFilter,
    deptFilter,
    desigFilter,
    branchFilter,
    locationFilter,
    managerFilter,
    empTypeFilter,
    empStatusFilter,
    mappingStatusFilter,
    pfFilter,
    esiFilter,
    statutoryReadinessFilter,
  ]);

  // KPI Counts (computed from role-visible employees)
  const kpiCounts = useMemo(() => {
    let fully = 0;
    let partial = 0;
    let notMapped = 0;
    enrichedRows.forEach((r) => {
      if (r.status.overallStatus === 'Fully Mapped') fully += 1;
      else if (r.status.overallStatus === 'Partially Mapped') partial += 1;
      else notMapped += 1;
    });
    return {
      total: enrichedRows.length,
      fully,
      partial,
      notMapped,
    };
  }, [enrichedRows]);

  const activeFilterCount = [
    searchQuery.trim() !== '',
    employeeIdFilter.trim() !== '',
    deptFilter !== 'ALL',
    desigFilter !== 'ALL',
    branchFilter !== 'ALL',
    locationFilter !== 'ALL',
    managerFilter !== 'ALL',
    empTypeFilter !== 'ALL',
    empStatusFilter !== 'ALL',
    mappingStatusFilter !== 'ALL',
    pfFilter !== 'ALL',
    esiFilter !== 'ALL',
    statutoryReadinessFilter !== 'ALL',
  ].filter(Boolean).length;

  const resetFilters = () => {
    setSearchQuery('');
    setEmployeeIdFilter('');
    setDeptFilter('ALL');
    setDesigFilter('ALL');
    setBranchFilter('ALL');
    setLocationFilter('ALL');
    setManagerFilter('ALL');
    setEmpTypeFilter('ALL');
    setEmpStatusFilter('ALL');
    setMappingStatusFilter('ALL');
    setPfFilter('ALL');
    setEsiFilter('ALL');
    setStatutoryReadinessFilter('ALL');
  };

  const allFilteredSelected =
    filteredRows.length > 0 && filteredRows.every((r) => selectedIds.includes(r.employee.id));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredRows.map((r) => r.employee.id));
    }
  };

  const toggleSelectOne = (empId: string) => {
    setSelectedIds((prev) =>
      prev.includes(empId) ? prev.filter((id) => id !== empId) : [...prev, empId]
    );
  };

  const activeEditorEmployee = useMemo(
    () => (activeEditorEmployeeId ? employees.find((e) => e.id === activeEditorEmployeeId) || null : null),
    [activeEditorEmployeeId, employees]
  );

  // Build Bulk Update payload
  const bulkUpdatesPayload = useMemo<Partial<EmployeeMappingUpdatePayload>>(() => {
    const p: Partial<EmployeeMappingUpdatePayload> = {};
    if (canEditOrg) {
      if (bulkForm.branchId) p.branchId = bulkForm.branchId as BranchLocation;
      if (bulkForm.departmentId) p.departmentId = bulkForm.departmentId;
      if (bulkForm.designationId) p.designationId = bulkForm.designationId;
      if (bulkForm.reportingManagerId) p.reportingManagerId = bulkForm.reportingManagerId;
      if (bulkForm.shiftId) p.shiftId = bulkForm.shiftId;
      if (bulkForm.leavePolicyId) p.leavePolicyId = bulkForm.leavePolicyId;
    }
    if (canEditPayroll) {
      if (bulkForm.payrollGroupId) p.payrollGroupId = bulkForm.payrollGroupId;
      if (bulkForm.pfApplicable === 'yes') p.pfApplicable = true;
      else if (bulkForm.pfApplicable === 'no') p.pfApplicable = false;
      if (bulkForm.esiApplicable === 'yes') p.esiApplicable = true;
      else if (bulkForm.esiApplicable === 'no') p.esiApplicable = false;
    }
    return p;
  }, [bulkForm, canEditOrg, canEditPayroll]);

  const bulkSummaryLines = useMemo(() => {
    const lines: Array<{ label: string; value: string }> = [];
    if (bulkUpdatesPayload.branchId) {
      lines.push({ label: 'Branch', value: helpers.branchName(bulkUpdatesPayload.branchId) });
    }
    if (bulkUpdatesPayload.departmentId) {
      lines.push({ label: 'Department', value: helpers.departmentName(bulkUpdatesPayload.departmentId) });
    }
    if (bulkUpdatesPayload.designationId) {
      lines.push({ label: 'Designation', value: helpers.designationName(bulkUpdatesPayload.designationId) });
    }
    if (bulkUpdatesPayload.reportingManagerId) {
      lines.push({
        label: 'Reporting Manager',
        value: helpers.managerLabel(bulkUpdatesPayload.reportingManagerId),
      });
    }
    if (bulkUpdatesPayload.shiftId) {
      lines.push({ label: 'Shift', value: helpers.shiftName(bulkUpdatesPayload.shiftId) });
    }
    if (bulkUpdatesPayload.leavePolicyId) {
      lines.push({ label: 'Leave Policy', value: helpers.leavePolicyName(bulkUpdatesPayload.leavePolicyId) });
    }
    if (bulkUpdatesPayload.payrollGroupId) {
      lines.push({ label: 'Payroll Group', value: helpers.payrollGroupName(bulkUpdatesPayload.payrollGroupId) });
    }
    if (bulkUpdatesPayload.pfApplicable !== undefined) {
      lines.push({
        label: 'PF Applicable',
        value: bulkUpdatesPayload.pfApplicable ? 'Yes (Individual UAN / Member ID preserved)' : 'No (Disabled)',
      });
    }
    if (bulkUpdatesPayload.esiApplicable !== undefined) {
      lines.push({
        label: 'ESI Applicable',
        value: bulkUpdatesPayload.esiApplicable ? 'Yes (Individual ESI Numbers preserved)' : 'No (Disabled)',
      });
    }
    return lines;
  }, [bulkUpdatesPayload, helpers]);

  const handleConfirmBulkApply = () => {
    const res = bulkUpdateEmployeeMappings(selectedIds, bulkUpdatesPayload, {
      effectiveFrom: bulkForm.effectiveFrom || todayStr,
      reason: bulkForm.reason.trim() || 'Bulk Employee Mapping Update',
    });
    if (res.success) {
      setIsBulkModalOpen(false);
      setBulkStep('form');
      setSelectedIds([]);
      setBulkForm({
        branchId: '',
        departmentId: '',
        designationId: '',
        reportingManagerId: '',
        shiftId: '',
        leavePolicyId: '',
        payrollGroupId: '',
        pfApplicable: '',
        esiApplicable: '',
        effectiveFrom: todayStr,
        reason: '',
      });
    }
  };

  const handleExportExcel = () => {
    const rows = buildEmployeeMappingExportRows({
      employees: filteredRows.map((r) => r.employee),
      allEmployees: employees,
      mappings: employeeMappings,
      departments: departmentMaster,
      designations: designationMaster,
      shifts,
      assets,
      provisioningRecords,
    });
    exportEmployeeMappingsToExcel(rows, 'ZKC_Employee_Mapping');
    showToast(
      'success',
      `Exported ${filteredRows.length} employee mapping record(s) to Excel.`,
      'Excel Exported'
    );
  };

  const handleExportStatutoryReport = () => {
    const rows = buildStatutoryMappingReportRows({
      employees: filteredRows.map((r) => r.employee),
      allEmployees: employees,
      mappings: employeeMappings,
      departments: departmentMaster,
      designations: designationMaster,
      shifts,
      assets,
      provisioningRecords,
    });
    exportStatutoryMappingReportToExcel(rows, 'ZKC_PF_ESI_Statutory_Report');
    showToast(
      'success',
      `Exported PF & ESI Statutory Report for ${filteredRows.length} employee(s).`,
      'PF/ESI Report Exported'
    );
  };

  const handleImportFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);
    try {
      const parsed = await parseEmployeeMappingExcelFile(file);
      const validated = validateEmployeeMappingImportRows(parsed, {
        employees,
        departments: departmentMaster,
        designations: designationMaster,
        shifts,
        kioskDevices,
      });
      setImportValidation(validated);
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Unable to parse Excel file.',
        'Import Error'
      );
      setImportValidation(null);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleApplyExcelImport = () => {
    if (!importValidation || !importValidation.valid || importValidation.parsedRows.length === 0) return;
    const res = importEmployeeMappingsBatch(
      importValidation.parsedRows.map((r) => ({
        employeeId: r.employeeId,
        updates: r.updates,
      })),
      {
        effectiveFrom: importEffectiveFrom || todayStr,
        reason: importReason.trim() || 'Excel Employee Mapping Import',
      }
    );
    if (res.success) {
      setIsImportModalOpen(false);
      setImportValidation(null);
      setImportFileName('');
    }
  };

  if (!can('employee_mapping', 'view')) {
    return (
      <AccessDeniedView
        attemptedPath="/employee-mapping"
        userRoleLabel={mapUserRoleToRoleLabel(effectiveRole)}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  // Self-service Employee Role renders their own canonical mapping cleanly
  if (roleGroup === 'employee') {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Network className="w-5 h-5 text-indigo-600" />
              My Organizational & Operational Mapping
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Read-only view of your assigned Branch, Department, Reporting Manager, Payroll, Shift, Leave Policy, and Assets.
            </p>
          </div>
        </div>
        {currentEmployee ? (
          <EmployeeMappingEditor employee={currentEmployee} embedded />
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
            Employee mapping profile not found for the current session.
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Module Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            {can('employees', 'view') && (
              <button
                type="button"
                onClick={() => {
                  setActiveModule('employees');
                  try {
                    window.history.pushState({}, '', '/employees');
                    window.dispatchEvent(new Event('zkc-route-sync'));
                  } catch {
                    // Ignore history errors in sandboxed iframes
                  }
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 text-xs font-medium"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Employees
              </button>
            )}
            <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
              <Network className="w-5 h-5 text-indigo-600" />
              Employee Mapping
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Single-source mapping linked via canonical <span className="font-mono font-semibold">Employee.id</span> across Organization, Payroll, Attendance, Leave, Assets & Reporting Hierarchy.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(canEditOrg || canEditPayroll) && selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setBulkStep('form');
                setIsBulkModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm"
            >
              <Layers className="w-3.5 h-3.5" />
              Bulk Map Selected ({selectedIds.length})
            </button>
          )}

          {canEditOrg && (
            <button
              type="button"
              onClick={() => {
                setImportValidation(null);
                setImportFileName('');
                setIsImportModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
            >
              <Upload className="w-3.5 h-3.5" />
              Import Excel
            </button>
          )}

          {canExport && (
            <>
              <button
                type="button"
                onClick={handleExportStatutoryReport}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-indigo-200 bg-indigo-50/60 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                PF/ESI Report
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                Export Excel
              </button>
            </>
          )}
        </div>
      </div>

      {/* 4 Clickable Mapping KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setMappingStatusFilter('ALL')}
          className={`text-left bg-white rounded-xl border p-4 transition-all ${
            mappingStatusFilter === 'ALL'
              ? 'border-indigo-500 ring-2 ring-indigo-100'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Employees</span>
            <Users className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1.5">{kpiCounts.total}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Canonical Employee Master scope</div>
        </button>

        <button
          type="button"
          onClick={() => setMappingStatusFilter('Fully Mapped')}
          className={`text-left bg-white rounded-xl border p-4 transition-all ${
            mappingStatusFilter === 'Fully Mapped'
              ? 'border-emerald-500 ring-2 ring-emerald-100'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Fully Mapped</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-1.5">{kpiCounts.fully}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">All required domains complete</div>
        </button>

        <button
          type="button"
          onClick={() => setMappingStatusFilter('Partially Mapped')}
          className={`text-left bg-white rounded-xl border p-4 transition-all ${
            mappingStatusFilter === 'Partially Mapped'
              ? 'border-amber-500 ring-2 ring-amber-100'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Partially Mapped</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-700 mt-1.5">{kpiCounts.partial}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Missing 1+ required mapping fields</div>
        </button>

        <button
          type="button"
          onClick={() => setMappingStatusFilter('Not Mapped')}
          className={`text-left bg-white rounded-xl border p-4 transition-all ${
            mappingStatusFilter === 'Not Mapped'
              ? 'border-rose-500 ring-2 ring-rose-100'
              : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Not Mapped</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-bold text-rose-700 mt-1.5">{kpiCounts.notMapped}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Requires immediate mapping setup</div>
        </button>
      </div>

      {/* Search & 10-Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search employee name, email, department, designation..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <input
            type="text"
            value={employeeIdFilter}
            onChange={(e) => setEmployeeIdFilter(e.target.value)}
            placeholder="Employee ID / Code"
            className="w-40 px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-indigo-500"
          />

          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-700"
          >
            <option value="ALL">All Branches</option>
            {CANONICAL_BRANCHES.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-700"
          >
            <option value="ALL">All Departments</option>
            {departmentMaster.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>

          <select
            value={mappingStatusFilter}
            onChange={(e) => setMappingStatusFilter(e.target.value as EmployeeMappingStatus | 'ALL')}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-700"
          >
            <option value="ALL">All Mapping Statuses</option>
            <option value="Fully Mapped">Fully Mapped</option>
            <option value="Partially Mapped">Partially Mapped</option>
            <option value="Not Mapped">Not Mapped</option>
          </select>

          <button
            type="button"
            onClick={() => setShowAdvancedFilters((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold ${
              showAdvancedFilters
                ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            More Filters
          </button>

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-semibold text-rose-600 hover:bg-rose-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Reset ({activeFilterCount})
            </button>
          )}
        </div>

        {showAdvancedFilters && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2.5 border-t border-slate-100">
            <select
              value={desigFilter}
              onChange={(e) => setDesigFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-700"
            >
              <option value="ALL">All Designations</option>
              {designationMaster.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>

            <select
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-700"
            >
              <option value="ALL">All Work Locations</option>
              {CANONICAL_WORK_LOCATIONS.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>

            <select
              value={managerFilter}
              onChange={(e) => setManagerFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-700"
            >
              <option value="ALL">All Reporting Managers</option>
              <option value="UNMAPPED">Unmapped / No Manager</option>
              {managerFilterOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.fullName} ({m.id})
                </option>
              ))}
            </select>

            <select
              value={empTypeFilter}
              onChange={(e) => setEmpTypeFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-700"
            >
              <option value="ALL">All Employment Types</option>
              <option value="Full-Time">Full-Time</option>
              <option value="Probation">Probation</option>
              <option value="Contract">Contract</option>
              <option value="Intern">Intern</option>
            </select>

            <select
              value={empStatusFilter}
              onChange={(e) => setEmpStatusFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-700"
            >
              <option value="ALL">All Employment Statuses</option>
              <option value="Active">Active</option>
              <option value="Probation">Probation</option>
              <option value="On Leave">On Leave</option>
              <option value="Notice Period">Notice Period</option>
              <option value="Exited">Exited</option>
            </select>

            <select
              value={pfFilter}
              onChange={(e) => setPfFilter(e.target.value as 'ALL' | 'YES' | 'NO' | 'MISSING')}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-700"
            >
              <option value="ALL">PF Applicable: All</option>
              <option value="YES">PF Applicable: Yes</option>
              <option value="NO">PF Applicable: No</option>
              <option value="MISSING">PF Missing Info</option>
            </select>

            <select
              value={esiFilter}
              onChange={(e) => setEsiFilter(e.target.value as 'ALL' | 'YES' | 'NO' | 'MISSING')}
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-700"
            >
              <option value="ALL">ESI Applicable: All</option>
              <option value="YES">ESI Applicable: Yes</option>
              <option value="NO">ESI Applicable: No</option>
              <option value="MISSING">ESI Missing Info</option>
            </select>

            <select
              value={statutoryReadinessFilter}
              onChange={(e) =>
                setStatutoryReadinessFilter(
                  e.target.value as 'ALL' | 'Configured' | 'Missing Info' | 'Not Applicable'
                )
              }
              className="px-3 py-2 text-xs rounded-lg border border-slate-300 bg-white text-slate-700"
            >
              <option value="ALL">Statutory Readiness: All</option>
              <option value="Configured">Statutory: Configured</option>
              <option value="Missing Info">Statutory: Missing Info</option>
              <option value="Not Applicable">Statutory: Not Applicable</option>
            </select>
          </div>
        )}
      </div>

      {/* Main Employee Mapping Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <span>
              Showing <strong className="text-slate-900">{filteredRows.length}</strong> of{' '}
              <strong className="text-slate-900">{enrichedRows.length}</strong> employee(s)
            </span>
          </div>
          {roleGroup === 'finance_manager' && (
            <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
              Finance Manager Scope: Payroll Mapping Editable
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-500 uppercase">
              <tr>
                {(canEditOrg || canEditPayroll) && (
                  <th className="px-3 py-3 w-9">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAll}
                      className="rounded border-slate-300 text-indigo-600"
                      aria-label="Select all employees"
                    />
                  </th>
                )}
                <th className="px-3.5 py-3 font-semibold">Employee</th>
                <th className="px-3.5 py-3 font-semibold">Department & Designation</th>
                <th className="px-3.5 py-3 font-semibold">Branch & Location</th>
                <th className="px-3.5 py-3 font-semibold">Reporting Manager</th>
                <th className="px-3.5 py-3 font-semibold">Type & Status</th>
                <th className="px-3 py-3 font-semibold text-center">Payroll</th>
                <th className="px-3 py-3 font-semibold text-center">PF</th>
                <th className="px-3 py-3 font-semibold text-center">ESI</th>
                <th className="px-3 py-3 font-semibold text-center">Attendance</th>
                <th className="px-3 py-3 font-semibold text-center">Leave</th>
                <th className="px-3 py-3 font-semibold text-center">Assets</th>
                <th className="px-3.5 py-3 font-semibold">Overall Status</th>
                <th className="px-3.5 py-3 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={canEditOrg || canEditPayroll ? 14 : 13}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    No employees match the current filters.
                  </td>
                </tr>
              ) : (
                filteredRows.map(({ employee: emp, mapping, status }) => {
                  const initials = emp.fullName
                    .split(' ')
                    .map((p) => p[0])
                    .join('')
                    .slice(0, 2)
                    .toUpperCase();
                  const isTopExec = Boolean(mapping.isTopLevelExecutive);
                  const hasPending = (mapping.pendingChanges || []).some((p) => !p.applied);

                  return (
                    <tr key={emp.id} className="hover:bg-slate-50/80 transition-colors">
                      {(canEditOrg || canEditPayroll) && (
                        <td className="px-3 py-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(emp.id)}
                            onChange={() => toggleSelectOne(emp.id)}
                            className="rounded border-slate-300 text-indigo-600"
                            aria-label={`Select ${emp.fullName}`}
                          />
                        </td>
                      )}

                      <td className="px-3.5 py-3">
                        <div className="flex items-center gap-2.5">
                          {emp.avatarUrl ? (
                            <img
                              src={emp.avatarUrl}
                              alt={emp.fullName}
                              className="w-8 h-8 rounded-lg object-cover border border-slate-200 flex-shrink-0"
                            />
                          ) : (
                            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 font-bold text-[11px] flex items-center justify-center border border-indigo-200 flex-shrink-0">
                              {initials}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 truncate">{emp.fullName}</div>
                            <div className="text-[11px] font-mono text-slate-500">
                              {emp.id} · {emp.employeeCode}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-3.5 py-3">
                        <div className="font-medium text-slate-800">
                          {helpers.departmentName(mapping.departmentId)}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {helpers.designationName(mapping.designationId)}
                        </div>
                      </td>

                      <td className="px-3.5 py-3">
                        <div className="font-medium text-slate-800">
                          {helpers.branchName(mapping.branchId)}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[180px]">
                          {helpers.workLocationName(mapping.workLocationId)}
                        </div>
                      </td>

                      <td className="px-3.5 py-3">
                        <div className="text-slate-800 font-medium">
                          {helpers.managerLabel(mapping.reportingManagerId, isTopExec)}
                        </div>
                        {status.directReportsCount > 0 && (
                          <div className="text-[10px] text-indigo-600 font-medium">
                            {status.directReportsCount} Direct Report(s)
                          </div>
                        )}
                      </td>

                      <td className="px-3.5 py-3">
                        <div className="text-slate-700 font-medium">{emp.employmentType}</div>
                        <div className="text-[11px] text-slate-500">{emp.status}</div>
                      </td>

                      <td className="px-3 py-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded border text-[10px] font-semibold ${subPillClass(
                            status.payrollStatus
                          )}`}
                        >
                          {status.payrollStatus}
                        </span>
                      </td>

                      <td className="px-3 py-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveEditorInitialTab('statutory');
                            setActiveEditorEmployeeId(emp.id);
                          }}
                          title={
                            status.pfMissing.length > 0
                              ? `Missing PF fields: ${status.pfMissing.join(', ')}`
                              : 'Configure PF Statutory Mapping'
                          }
                          className={`inline-block px-2 py-0.5 rounded border text-[10px] font-semibold hover:opacity-80 ${statutoryPillClass(
                            status.pfStatus
                          )}`}
                        >
                          {status.pfStatus}
                        </button>
                      </td>

                      <td className="px-3 py-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveEditorInitialTab('statutory');
                            setActiveEditorEmployeeId(emp.id);
                          }}
                          title={
                            status.esiMissing.length > 0
                              ? `Missing ESI fields: ${status.esiMissing.join(', ')}`
                              : 'Configure ESI Statutory Mapping'
                          }
                          className={`inline-block px-2 py-0.5 rounded border text-[10px] font-semibold hover:opacity-80 ${statutoryPillClass(
                            status.esiStatus
                          )}`}
                        >
                          {status.esiStatus}
                        </button>
                      </td>

                      <td className="px-3 py-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded border text-[10px] font-semibold ${subPillClass(
                            status.attendanceStatus
                          )}`}
                        >
                          {status.attendanceStatus}
                        </span>
                      </td>

                      <td className="px-3 py-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded border text-[10px] font-semibold ${subPillClass(
                            status.leaveStatus
                          )}`}
                        >
                          {status.leaveStatus}
                        </span>
                      </td>

                      <td className="px-3 py-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded border text-[10px] font-semibold ${subPillClass(
                            status.assetStatus
                          )}`}
                        >
                          {status.activeAssetCount > 0 ? `${status.activeAssetCount} Active` : 'None'}
                        </span>
                      </td>

                      <td className="px-3.5 py-3">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${overallPillClass(
                            status.overallStatus
                          )}`}
                        >
                          {status.overallStatus}
                        </span>
                        {hasPending && (
                          <div className="text-[10px] text-indigo-600 font-medium mt-0.5">
                            Scheduled update
                          </div>
                        )}
                      </td>

                      <td className="px-3.5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveEditorInitialTab(undefined);
                              setActiveEditorEmployeeId(emp.id);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-[11px] transition-colors"
                          >
                            {canEditOrg || canEditPayroll ? 'Map / Edit' : 'View'}
                          </button>
                          <button
                            type="button"
                            onClick={() => openDossier(emp)}
                            title="Open 360° Employee Dossier"
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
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

      {/* EMPLOYEE MAPPING DETAIL / EDITOR MODAL */}
      {activeEditorEmployee && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl overflow-hidden">
            <EmployeeMappingEditor
              employee={activeEditorEmployee}
              initialTab={activeEditorInitialTab}
              onClose={() => {
                setActiveEditorEmployeeId(null);
                setActiveEditorInitialTab(undefined);
              }}
              onOpenEmployee={(nextId) => {
                setActiveEditorInitialTab(undefined);
                setActiveEditorEmployeeId(nextId);
              }}
            />
          </div>
        </div>
      )}

      {/* BULK EMPLOYEE MAPPING MODAL (WITH MANDATORY CONFIRMATION STEP) */}
      {isBulkModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Layers className="w-4 h-4 text-indigo-600" />
                  Bulk Employee Mapping ({selectedIds.length} Selected)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Leave any field blank to keep each employee&apos;s existing value unchanged.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsBulkModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/70"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {bulkStep === 'form' ? (
              <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {canEditOrg && (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Branch</label>
                        <select
                          value={bulkForm.branchId}
                          onChange={(e) => setBulkForm((p) => ({ ...p, branchId: e.target.value }))}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
                        >
                          <option value="">-- No Change --</option>
                          {CANONICAL_BRANCHES.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name} ({b.code})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                        <select
                          value={bulkForm.departmentId}
                          onChange={(e) => setBulkForm((p) => ({ ...p, departmentId: e.target.value }))}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
                        >
                          <option value="">-- No Change --</option>
                          {departmentMaster
                            .filter((d) => d.active)
                            .map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name}
                              </option>
                            ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Designation</label>
                        <select
                          value={bulkForm.designationId}
                          onChange={(e) => setBulkForm((p) => ({ ...p, designationId: e.target.value }))}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
                        >
                          <option value="">-- No Change --</option>
                          {designationMaster
                            .filter((d) => d.active)
                            .map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name}
                              </option>
                            ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Reporting Manager
                        </label>
                        <select
                          value={bulkForm.reportingManagerId}
                          onChange={(e) => setBulkForm((p) => ({ ...p, reportingManagerId: e.target.value }))}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
                        >
                          <option value="">-- No Change --</option>
                          {employees
                            .filter((e) => !['Exited', 'Terminated', 'Resigned', 'Inactive'].includes(e.status))
                            .map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.fullName} ({m.id})
                              </option>
                            ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Shift</label>
                        <select
                          value={bulkForm.shiftId}
                          onChange={(e) => setBulkForm((p) => ({ ...p, shiftId: e.target.value }))}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
                        >
                          <option value="">-- No Change --</option>
                          {shifts
                            .filter((s) => s.isActive)
                            .map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name} ({s.startTime}–{s.endTime})
                              </option>
                            ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Leave Policy</label>
                        <select
                          value={bulkForm.leavePolicyId}
                          onChange={(e) => setBulkForm((p) => ({ ...p, leavePolicyId: e.target.value }))}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
                        >
                          <option value="">-- No Change --</option>
                          {CANONICAL_LEAVE_POLICY_BUNDLES.filter((l) => l.active).map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </>
                  )}

                  {canEditPayroll && (
                    <>
                      <div className="md:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Payroll Group</label>
                        <select
                          value={bulkForm.payrollGroupId}
                          onChange={(e) => setBulkForm((p) => ({ ...p, payrollGroupId: e.target.value }))}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
                        >
                          <option value="">-- No Change --</option>
                          {CANONICAL_PAYROLL_GROUPS.filter((g) => g.active).map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.name} ({g.code})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          PF Applicable (Statutory)
                        </label>
                        <select
                          value={bulkForm.pfApplicable}
                          onChange={(e) =>
                            setBulkForm((p) => ({ ...p, pfApplicable: e.target.value as '' | 'yes' | 'no' }))
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
                        >
                          <option value="">-- No Change --</option>
                          <option value="yes">Yes (Enable PF)</option>
                          <option value="no">No (Disable PF)</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          ESI Applicable (Statutory)
                        </label>
                        <select
                          value={bulkForm.esiApplicable}
                          onChange={(e) =>
                            setBulkForm((p) => ({ ...p, esiApplicable: e.target.value as '' | 'yes' | 'no' }))
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white"
                        >
                          <option value="">-- No Change --</option>
                          <option value="yes">Yes (Enable ESI)</option>
                          <option value="no">No (Disable ESI)</option>
                        </select>
                      </div>

                      {(bulkForm.pfApplicable || bulkForm.esiApplicable) && (
                        <div className="md:col-span-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-[11px] text-indigo-800">
                          Safety Guarantee: Bulk PF/ESI updates modify applicability flags only and{' '}
                          <strong>never overwrite</strong> any employee&apos;s individual PF Member ID, UAN, or ESI Number.
                        </div>
                      )}
                    </>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Effective From Date
                    </label>
                    <input
                      type="date"
                      value={bulkForm.effectiveFrom}
                      onChange={(e) => setBulkForm((p) => ({ ...p, effectiveFrom: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Bulk Update Reason
                    </label>
                    <input
                      type="text"
                      placeholder="e.g., Q2 branch reorganization"
                      value={bulkForm.reason}
                      onChange={(e) => setBulkForm((p) => ({ ...p, reason: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-4 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsBulkModalOpen(false)}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={bulkSummaryLines.length === 0}
                    onClick={() => setBulkStep('confirm')}
                    className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-semibold"
                  >
                    Review & Confirm
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-6 space-y-4">
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
                  <div className="text-xs text-amber-900">
                    <div className="font-bold text-sm">
                      You are about to update {selectedIds.length} employee(s)
                    </div>
                    <p className="mt-1">
                      Effective Date: <strong>{bulkForm.effectiveFrom}</strong> · Reason:{' '}
                      <strong>{bulkForm.reason.trim() || 'Bulk Employee Mapping Update'}</strong>. Historical payroll
                      records will remain strictly preserved.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 text-xs">
                  {bulkSummaryLines.map((line) => (
                    <div key={line.label} className="px-4 py-2.5 flex items-center justify-between">
                      <span className="font-semibold text-slate-600">{line.label}</span>
                      <span className="font-bold text-slate-900">{line.value}</span>
                    </div>
                  ))}
                </div>

                <div>
                  <div className="text-[11px] font-semibold text-slate-500 mb-1.5">
                    Affected Employees ({selectedIds.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2 rounded-lg bg-slate-50 border border-slate-200">
                    {selectedIds.map((id) => {
                      const emp = employees.find((e) => e.id === id);
                      return (
                        <span
                          key={id}
                          className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] text-slate-700"
                        >
                          {emp ? `${emp.fullName} (${emp.id})` : id}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setBulkStep('form')}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmBulkApply}
                    className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                  >
                    Confirm & Apply to {selectedIds.length} Employee(s)
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* EXCEL IMPORT MODAL (STRICT TRANSACTIONAL VALIDATION) */}
      {isImportModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                  Import Employee Mappings (Excel / CSV)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Strict all-or-nothing validation: invalid Employee IDs, missing Master IDs, self-reporting, or duplicates block import completely.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsImportModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/70"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4">
                <div>
                  <div className="text-xs font-bold text-slate-800">Step 1: Download Current Template or Upload File</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {importFileName ? `Selected file: ${importFileName}` : 'Accepts .xlsx, .xls, or .csv with Employee ID column.'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportExcel}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download Template
                  </button>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    Choose Excel File
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={handleImportFileSelected}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Effective From Date</label>
                  <input
                    type="date"
                    value={importEffectiveFrom}
                    onChange={(e) => setImportEffectiveFrom(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Import Reason</label>
                  <input
                    type="text"
                    value={importReason}
                    onChange={(e) => setImportReason(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              {importValidation && (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="rounded-lg border border-slate-200 p-2.5">
                      <div className="text-[11px] text-slate-500">Total Rows</div>
                      <div className="text-lg font-bold text-slate-900">{importValidation.totalRows}</div>
                    </div>
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-2.5">
                      <div className="text-[11px] text-emerald-700">Valid Rows</div>
                      <div className="text-lg font-bold text-emerald-700">{importValidation.parsedRows.length}</div>
                    </div>
                    <div className="rounded-lg border border-rose-200 bg-rose-50/50 p-2.5">
                      <div className="text-[11px] text-rose-700">Validation Errors</div>
                      <div className="text-lg font-bold text-rose-700">{importValidation.errors.length}</div>
                    </div>
                  </div>

                  {importValidation.errors.length > 0 ? (
                    <div className="rounded-xl border border-rose-200 overflow-hidden">
                      <div className="px-3.5 py-2 bg-rose-50 text-xs font-bold text-rose-800">
                        Import Blocked — Fix All Errors Before Applying
                      </div>
                      <div className="max-h-48 overflow-y-auto divide-y divide-rose-100 text-xs">
                        {importValidation.errors.map((err, idx) => (
                          <div key={idx} className="px-3.5 py-2 text-rose-700">
                            <span className="font-mono font-semibold">Row {err.rowNumber}</span>{' '}
                            {err.employeeId ? `(${err.employeeId})` : ''}: {err.message}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-800 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                      <span>
                        All <strong>{importValidation.parsedRows.length}</strong> row(s) passed strict master integrity validation and are ready to apply.
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsImportModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!importValidation || !importValidation.valid || importValidation.parsedRows.length === 0}
                  onClick={handleApplyExcelImport}
                  className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-xs font-semibold"
                >
                  Apply Validated Import ({importValidation?.parsedRows.length || 0})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
