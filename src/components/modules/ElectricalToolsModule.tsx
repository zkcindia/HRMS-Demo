import React, { useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { mapUserRoleToRoleLabel } from '../../utils/rbacConfig';
import { AccessDeniedView } from './RoleDashboardView';
import { ElectricalTool, ToolGatePass } from '../../types/hrms';
import { computeCalibrationAlert } from '../../utils/fieldOperationsEngine';
import { getBranchNameById } from '../../utils/branchMaster';
import { DigitalSignaturePad } from '../common/DigitalSignaturePad';
import {
  buildLabAuditRows,
  computeToolValuation,
  formatINR,
  formatLabDate,
  GATE_PASS_WORKFLOW_STAGES,
  GatePassWorkflowStage,
  getCalibrationDisplayState,
  getConditionTextClass,
  getToolStatusBadgeClass,
  resolveGatePassWorkflow,
} from './electricalToolsHelpers';
import {
  AlertTriangle,
  Download,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShieldAlert,
  Truck,
  Wrench,
  X,
} from 'lucide-react';

type LabSubTab = 'master' | 'custody' | 'gatepass' | 'calibration' | 'audit_reports';
type DetailSectionTab = 'overview' | 'calibration' | 'custody' | 'gatepass' | 'maintenance_audit';

const LAB_EXPORT_REPORTS = [
  {
    id: 'valuation',
    title: 'Lab Asset Valuation & Register',
    desc: 'Inventory codes, serials, condition, location, and INR purchase cost.',
  },
  {
    id: 'custody',
    title: 'Technician & Project Custody Ledger',
    desc: 'Issue and return trail linked to employees, projects, and sites.',
  },
  {
    id: 'calibration',
    title: 'Calibration Due & Expiry Audit',
    desc: 'Compliant, due soon, and overdue metrology certificate register.',
  },
  {
    id: 'maintenance',
    title: 'Damage & Repair Cost Report',
    desc: 'Open, in-progress, and completed tool maintenance tickets.',
  },
  {
    id: 'gatepass',
    title: 'Security Tool Gate Pass Log',
    desc: 'Authorized external field transit clearances and vehicles.',
  },
  {
    id: 'certificates',
    title: 'Metrology Certificate Registry',
    desc: 'Verified external and reference lab calibration certificates.',
  },
] as const;

export const ElectricalToolsModule: React.FC = () => {
  const {
    activeRole,
    electricalTools,
    toolGatePasses,
    calibrationRecords,
    toolCustodyHistory,
    toolMaintenanceRecords,
    fieldOpsAudits,
    employees,
    projects,
    tasks,
    sites,
    createElectricalTool,
    issueElectricalTool,
    returnTool,
    createToolGatePass,
    logCalibrationRecord,
    updateToolMaintenanceStatus,
    setActiveModule,
    showToast,
  } = useHRMS();

  const {
    can,
    dataScope,
    isEmployeeInScope,
    effectiveRole,
  } = useRbac();

  const canCreateTool = can('electrical_tools', 'create') || can('electrical_tools', 'manage');
  const canEditTool = can('electrical_tools', 'edit') || can('electrical_tools', 'manage');
  const canApproveGatePass =
    can('electrical_tools', 'approve') ||
    can('electrical_tools', 'create') ||
    can('electrical_tools', 'manage');
  const canManageCalibration =
    can('electrical_tools', 'manage') || can('electrical_tools', 'edit');
  const canOverrideCalibration = can('electrical_tools', 'manage');
  const canExportLab = can('electrical_tools', 'export') || can('reports', 'export');

  const perms = useMemo(
    () => ({
      canManageTools: canCreateTool,
      canManageCalibration,
      canOverrideCalibration,
    }),
    [canCreateTool, canManageCalibration, canOverrideCalibration]
  );

  const todayStr = '2026-11-12';

  const [activeSubTab, setActiveSubTab] = useState<LabSubTab>('master');

  // Tab 1 filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Tab 2 filters
  const [custodySearch, setCustodySearch] = useState('');
  const [custodyView, setCustodyView] = useState<'all' | 'active' | 'history'>('all');

  // Tab 3 filters
  const [gatePassSearch, setGatePassSearch] = useState('');
  const [gatePassStageFilter, setGatePassStageFilter] = useState<GatePassWorkflowStage | 'all'>('all');
  const [detailGatePass, setDetailGatePass] = useState<ToolGatePass | null>(null);

  // Tab 4 filters
  const [calSearch, setCalSearch] = useState('');
  const [calStatusFilter, setCalStatusFilter] = useState<string>('all');

  // Tab 5 filters
  const [auditSearch, setAuditSearch] = useState('');

  // Register New Tool Modal
  const [isNewToolOpen, setIsNewToolOpen] = useState(false);
  const [newToolForm, setNewToolForm] = useState({
    assetCode: `ZKC-EL-${String(electricalTools.length + 10).padStart(3, '0')}`,
    name: '',
    brand: 'Fluke',
    modelNumber: '',
    serialNumber: '',
    category: 'Measurement & Test' as ElectricalTool['category'],
    purchaseDate: todayStr,
    purchasePrice: 45000,
    currentLocation: 'Lightcircle Jaidev Vihar Lab Store',
    condition: 'Excellent' as ElectricalTool['condition'],
    calibrationDate: todayStr,
    calibrationExpiry: '2027-11-12',
    calibrationLab: '',
    certNumber: '',
    traceabilityInfo: '',
  });

  // Checkout / Issue Modal
  const [isCheckoutModalOpen, setIsCheckoutModalOpen] = useState(false);
  const [selectedToolForCheckout, setSelectedToolForCheckout] = useState<ElectricalTool | null>(null);
  const [checkoutEmployeeId, setCheckoutEmployeeId] = useState(employees[0]?.id || 'EMP-1008');
  const [checkoutProjectId, setCheckoutProjectId] = useState(projects[3]?.id || projects[0]?.id || '');
  const [checkoutTaskId, setCheckoutTaskId] = useState(
    tasks.find((t) => t.id === 'TSK-104')?.id || tasks[0]?.id || ''
  );
  const [checkoutSiteId, setCheckoutSiteId] = useState(sites[3]?.id || sites[0]?.id || '');
  const [expectedReturnDate, setExpectedReturnDate] = useState('2026-11-25');
  const [checkoutCondition, setCheckoutCondition] = useState<ElectricalTool['condition']>('Excellent');
  const [checkoutRemarks, setCheckoutRemarks] = useState('');
  const [calibrationOverrideReason, setCalibrationOverrideReason] = useState('');

  // Return & Inspection Modal
  const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);
  const [selectedToolForReturn, setSelectedToolForReturn] = useState<ElectricalTool | null>(null);
  const [returnCondition, setReturnCondition] = useState<ElectricalTool['condition']>('Good');
  const [inspectionRemarks, setInspectionRemarks] = useState('');
  const [damageRepairCost, setDamageRepairCost] = useState(0);
  const [showReturnSignaturePad, setShowReturnSignaturePad] = useState(false);
  const [returnSignature, setReturnSignature] = useState<string | null>(null);

  // Tool 360 Detail Modal
  const [detailTool, setDetailTool] = useState<ElectricalTool | null>(null);
  const [detailSection, setDetailSection] = useState<DetailSectionTab>('overview');

  // Gate Pass Modal
  const [isNewGatePassOpen, setIsNewGatePassOpen] = useState(false);
  const [gatePassTechnicianId, setGatePassTechnicianId] = useState(employees[0]?.id || 'EMP-1008');
  const [gatePassProjectId, setGatePassProjectId] = useState(projects[3]?.id || projects[0]?.id || '');
  const [gatePassSiteId, setGatePassSiteId] = useState(sites[3]?.id || sites[0]?.id || '');
  const [destinationClient, setDestinationClient] = useState('OptiGrid Solar & Substation Infra');
  const [destinationAddress, setDestinationAddress] = useState('Infocity Industrial Area, Bhubaneswar');
  const [departureTime, setDepartureTime] = useState('09:00 AM');
  const [expectedReturnTime, setExpectedReturnTime] = useState('06:30 PM');
  const [vehicleNumber, setVehicleNumber] = useState('OD-02-ZK-4411');
  const [driverName, setDriverName] = useState('Ramesh Panda');
  const [gatePassPurpose, setGatePassPurpose] = useState(
    'Solar Substation Commissioning & Insulation Testing'
  );
  const [attachedToolIds, setAttachedToolIds] = useState<string[]>([]);
  const [gatePassSignature, setGatePassSignature] = useState<string | null>(null);

  // Log Calibration Modal
  const [isCalibrationModalOpen, setIsCalibrationModalOpen] = useState(false);
  const [calToolId, setCalToolId] = useState(electricalTools[0]?.id || '');
  const [calDate, setCalDate] = useState(todayStr);
  const [calNextDate, setCalNextDate] = useState('2027-11-12');
  const [calLabName, setCalLabName] = useState('');
  const [calCertNumber, setCalCertNumber] = useState('');
  const [calTraceability, setCalTraceability] = useState('ISO/IEC 17025 Traceable Reference');
  const [calRemarks, setCalRemarks] = useState('Verified within OEM tolerance');

  // Lookup maps
  const employeeMap = useMemo(
    () => new Map(employees.map((e) => [e.id, e])),
    [employees]
  );

  // RBAC-scoped datasets (exact existing scoping logic preserved)
  const scopedTools = useMemo(() => {
    if (dataScope === 'all' || dataScope === 'hr_company' || dataScope === 'limited') {
      return electricalTools;
    }
    return electricalTools.filter(
      (t) => t.status === 'Available' || isEmployeeInScope(t.assignedEmployeeId, t.assignedTo)
    );
  }, [electricalTools, dataScope, isEmployeeInScope]);

  const scopedCustodyHistory = useMemo(() => {
    if (dataScope === 'all' || dataScope === 'hr_company' || dataScope === 'limited') {
      return toolCustodyHistory;
    }
    return toolCustodyHistory.filter((c) => isEmployeeInScope(c.employeeId, c.employeeName));
  }, [toolCustodyHistory, dataScope, isEmployeeInScope]);

  const scopedGatePasses = useMemo(() => {
    if (dataScope === 'all' || dataScope === 'hr_company' || dataScope === 'limited') {
      return toolGatePasses;
    }
    return toolGatePasses.filter((g) => isEmployeeInScope(g.technicianId, g.technicianName));
  }, [toolGatePasses, dataScope, isEmployeeInScope]);

  // Active Gate Pass lookup per tool
  const activeGatePassByToolId = useMemo(() => {
    const map = new Map<string, ToolGatePass>();
    scopedGatePasses.forEach((gp) => {
      gp.toolsAttached.forEach((item) => {
        if (!map.has(item.toolId)) {
          map.set(item.toolId, gp);
        }
      });
    });
    return map;
  }, [scopedGatePasses]);

  // Tab 1 filtered inventory
  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedTools.filter((tool) => {
      const matchesSearch =
        !q ||
        tool.name.toLowerCase().includes(q) ||
        tool.assetCode.toLowerCase().includes(q) ||
        tool.brand.toLowerCase().includes(q) ||
        tool.modelNumber.toLowerCase().includes(q) ||
        tool.serialNumber.toLowerCase().includes(q) ||
        (tool.currentLocation && tool.currentLocation.toLowerCase().includes(q)) ||
        (tool.assignedTo && tool.assignedTo.toLowerCase().includes(q));
      const matchesCategory = selectedCategory === 'all' || tool.category === selectedCategory;
      const matchesStatus = statusFilter === 'all' || tool.status === statusFilter;
      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [scopedTools, searchQuery, selectedCategory, statusFilter]);

  const toolsInCustodyList = useMemo(
    () =>
      scopedTools.filter(
        (t) => t.status === 'In Custody' || t.status === 'Issued' || t.status === 'Outside Transit'
      ),
    [scopedTools]
  );

  const calibrationAlerts = useMemo(() => {
    return scopedTools
      .map((t) => ({ tool: t, alert: computeCalibrationAlert(t, todayStr) }))
      .filter((x) => x.alert.alertLevel !== 'none');
  }, [scopedTools]);

  // Summary metrics across tabs (derived strictly from live scoped data)
  const labMetrics = useMemo(() => {
    let available = 0;
    let issued = 0;
    let underMaint = 0;
    let calCompliant = 0;
    let calDue = 0;
    let calOverdue = 0;
    let exceptions = 0;

    scopedTools.forEach((t) => {
      if (t.status === 'Available') available++;
      if (t.status === 'Issued' || t.status === 'In Custody' || t.status === 'Outside Transit') {
        issued++;
      }
      if (t.status === 'Under Maintenance' || t.status === 'In Calibration') underMaint++;
      if (
        t.status === 'Damaged' ||
        t.status === 'Returned - Damaged' ||
        t.status === 'Missing / Discrepancy' ||
        t.status === 'Lost' ||
        t.status === 'Out of Service'
      ) {
        exceptions++;
      }

      const cal = getCalibrationDisplayState(t, todayStr);
      if (cal.badge === 'Compliant') calCompliant++;
      if (cal.badge === 'Due Soon') calDue++;
      if (cal.badge === 'Overdue') calOverdue++;
    });

    const overdueReturns = toolsInCustodyList.filter(
      (t) => Boolean(t.expectedReturnDate && t.expectedReturnDate < todayStr)
    ).length;

    const openMaintTickets = toolMaintenanceRecords.filter((m) => m.status !== 'Completed').length;

    return {
      total: scopedTools.length,
      available,
      issued,
      underMaint,
      calCompliant,
      calDue,
      calOverdue,
      exceptions,
      overdueReturns,
      openMaintTickets,
    };
  }, [scopedTools, toolsInCustodyList, toolMaintenanceRecords]);

  // Exact existing purchase valuation calculation preserved
  const totalLabValuation = useMemo(
    () => scopedTools.reduce((sum, t) => sum + (t.purchasePrice || 0), 0),
    [scopedTools]
  );

  const valuationRows = useMemo(
    () =>
      scopedTools.map((tool) => ({
        tool,
        valuation: computeToolValuation(tool, todayStr),
      })),
    [scopedTools]
  );

  const totalBookValue = useMemo(
    () => valuationRows.reduce((sum, r) => sum + r.valuation.bookValue, 0),
    [valuationRows]
  );

  const totalDepreciation = useMemo(
    () => valuationRows.reduce((sum, r) => sum + r.valuation.depreciation, 0),
    [valuationRows]
  );

  // Tab 2 filtered custody records
  const filteredActiveCustody = useMemo(() => {
    const q = custodySearch.trim().toLowerCase();
    if (!q) return toolsInCustodyList;
    return toolsInCustodyList.filter((t) => {
      const emp = t.assignedEmployeeId ? employeeMap.get(t.assignedEmployeeId) : undefined;
      const branch = emp ? getBranchNameById(emp.branch) : '';
      return [
        t.name,
        t.assetCode,
        t.assignedTo || '',
        t.assignedEmployeeId || '',
        emp?.department || '',
        branch,
        t.assignedProjectName || '',
        t.currentLocation || '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [toolsInCustodyList, custodySearch, employeeMap]);

  const filteredCustodyHistory = useMemo(() => {
    const q = custodySearch.trim().toLowerCase();
    if (!q) return scopedCustodyHistory;
    return scopedCustodyHistory.filter((c) =>
      [c.toolName, c.employeeName, c.employeeId, c.projectName || '', c.siteName || '']
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [scopedCustodyHistory, custodySearch]);

  // Tab 3 gate passes with resolved workflow stages
  const gatePassEntries = useMemo(() => {
    return scopedGatePasses.map((gp) => ({
      gp,
      workflow: resolveGatePassWorkflow(gp, electricalTools),
    }));
  }, [scopedGatePasses, electricalTools]);

  const gatePassStageCounts = useMemo(() => {
    const counts: Record<string, number> = { all: gatePassEntries.length };
    GATE_PASS_WORKFLOW_STAGES.forEach((s) => {
      counts[s] = 0;
    });
    gatePassEntries.forEach(({ workflow }) => {
      counts[workflow.stage] = (counts[workflow.stage] || 0) + 1;
    });
    return counts;
  }, [gatePassEntries]);

  const filteredGatePasses = useMemo(() => {
    const q = gatePassSearch.trim().toLowerCase();
    return gatePassEntries.filter(({ gp, workflow }) => {
      if (gatePassStageFilter !== 'all' && workflow.stage !== gatePassStageFilter) return false;
      if (!q) return true;
      const toolText = gp.toolsAttached.map((t) => `${t.toolCode} ${t.toolName}`).join(' ');
      return [
        gp.passNumber,
        gp.technicianName,
        gp.technicianId,
        gp.destinationClient,
        gp.purpose,
        gp.vehicleNumber,
        toolText,
        workflow.stage,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [gatePassEntries, gatePassSearch, gatePassStageFilter]);

  // Tab 4 calibration rows
  const filteredCalibrationTools = useMemo(() => {
    const q = calSearch.trim().toLowerCase();
    return scopedTools
      .map((tool) => {
        const cal = getCalibrationDisplayState(tool, todayStr);
        const activeMaint = toolMaintenanceRecords.find(
          (m) => m.toolId === tool.id && m.status !== 'Completed'
        );
        const latestMaint =
          activeMaint || toolMaintenanceRecords.find((m) => m.toolId === tool.id);
        return { tool, cal, activeMaint, latestMaint };
      })
      .filter(({ tool, cal }) => {
        if (calStatusFilter !== 'all' && cal.badge !== calStatusFilter) return false;
        if (!q) return true;
        return [
          tool.assetCode,
          tool.name,
          tool.brand,
          tool.calibrationLab || '',
          tool.certNumber || '',
          cal.badge,
        ]
          .join(' ')
          .toLowerCase()
          .includes(q);
      });
  }, [scopedTools, toolMaintenanceRecords, calSearch, calStatusFilter]);

  // Tab 5 audit records
  const auditRows = useMemo(() => {
    const all = buildLabAuditRows(
      fieldOpsAudits,
      scopedTools,
      scopedCustodyHistory,
      calibrationRecords,
      toolMaintenanceRecords
    );
    const q = auditSearch.trim().toLowerCase();
    if (!q) return all;
    return all.filter((r) =>
      [r.date, r.auditor, r.toolName, r.location, r.condition, r.finding, r.action, r.status]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [
    fieldOpsAudits,
    scopedTools,
    scopedCustodyHistory,
    calibrationRecords,
    toolMaintenanceRecords,
    auditSearch,
  ]);

  if (!can('electrical_tools', 'view')) {
    return (
      <AccessDeniedView
        attemptedPath="/electrical-tools"
        userRoleLabel={mapUserRoleToRoleLabel(effectiveRole)}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  const openToolDetails = (tool: ElectricalTool, initialTab: DetailSectionTab = 'overview') => {
    setDetailTool(tool);
    setDetailSection(initialTab);
  };

  const openCheckoutForTool = (tool: ElectricalTool) => {
    setSelectedToolForCheckout(tool);
    setCheckoutCondition(tool.condition);
    setCalibrationOverrideReason('');
    setCheckoutRemarks('');
    setIsCheckoutModalOpen(true);
  };

  const openReturnForTool = (tool: ElectricalTool) => {
    setSelectedToolForReturn(tool);
    setReturnCondition('Good');
    setInspectionRemarks('');
    setDamageRepairCost(0);
    setReturnSignature(null);
    setShowReturnSignaturePad(false);
    setIsReturnModalOpen(true);
  };

  const openCalibrationForTool = (toolId?: string) => {
    if (toolId) {
      setCalToolId(toolId);
    } else if (!calToolId && scopedTools[0]) {
      setCalToolId(scopedTools[0].id);
    }
    setIsCalibrationModalOpen(true);
  };

  const handleRegisterNewTool = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newToolForm.name.trim() || !newToolForm.serialNumber.trim()) return;
    createElectricalTool({
      ...newToolForm,
      status: 'Available',
      calibrationStatus: 'Calibrated',
    });
    setIsNewToolOpen(false);
    setNewToolForm((p) => ({
      ...p,
      assetCode: `ZKC-EL-${String(electricalTools.length + 11).padStart(3, '0')}`,
      name: '',
      modelNumber: '',
      serialNumber: '',
    }));
  };

  const handleCheckoutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedToolForCheckout) return;
    const ok = issueElectricalTool({
      toolId: selectedToolForCheckout.id,
      employeeId: checkoutEmployeeId,
      expectedReturnDate,
      projectId: checkoutProjectId || undefined,
      taskId: checkoutTaskId || undefined,
      siteId: checkoutSiteId || undefined,
      condition: checkoutCondition,
      remarks: checkoutRemarks,
      calibrationOverrideReason: calibrationOverrideReason.trim() || undefined,
    });
    if (ok) {
      setIsCheckoutModalOpen(false);
      setCalibrationOverrideReason('');
      setCheckoutRemarks('');
    }
  };

  const handleReturnSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedToolForReturn) return;
    returnTool(
      selectedToolForReturn.id,
      returnCondition,
      inspectionRemarks,
      damageRepairCost,
      returnSignature || undefined
    );
    setIsReturnModalOpen(false);
    setSelectedToolForReturn(null);
    setReturnSignature(null);
    setInspectionRemarks('');
    setDamageRepairCost(0);
  };

  const handleCreateGatePass = (e: React.FormEvent) => {
    e.preventDefault();
    const tech = employees.find((x) => x.id === gatePassTechnicianId);
    if (!tech) return;
    const toolsList = electricalTools
      .filter((t) => attachedToolIds.includes(t.id))
      .map((t) => ({ toolId: t.id, toolCode: t.assetCode, toolName: t.name }));

    createToolGatePass({
      technicianName: tech.fullName,
      technicianId: tech.id,
      projectId: gatePassProjectId || undefined,
      siteId: gatePassSiteId || undefined,
      destinationClient,
      destinationAddress,
      departureTime,
      expectedReturnTime,
      vehicleNumber,
      driverName,
      purpose: gatePassPurpose,
      toolsAttached: toolsList,
      securityClearanceStatus: 'Approved',
      digitalSignature: gatePassSignature || undefined,
    });
    setIsNewGatePassOpen(false);
    setAttachedToolIds([]);
    setGatePassSignature(null);
  };

  const handleCalibrationSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!calToolId || !calLabName.trim() || !calCertNumber.trim()) {
      showToast(
        'error',
        'Please enter calibration lab name and certificate number.',
        'Validation Error'
      );
      return;
    }
    logCalibrationRecord({
      toolId: calToolId,
      calibrationDate: calDate,
      nextCalibrationDate: calNextDate,
      labName: calLabName.trim(),
      certNumber: calCertNumber.trim(),
      traceabilityStandard: calTraceability.trim(),
      verifiedBy: activeRole.replace(/_/g, ' '),
      remarks: calRemarks,
      status: 'Calibrated',
    });
    setIsCalibrationModalOpen(false);
    setCalLabName('');
    setCalCertNumber('');
  };

  const handleExportLabReport = (reportId: string, title: string) => {
    if (!canExportLab) {
      showToast('error', 'Export permission denied for your role.', 'Permission Denied');
      return;
    }
    let headers: string[] = [];
    let rows: (string | number)[][] = [];

    if (reportId === 'valuation') {
      headers = [
        'Code',
        'Tool Name',
        'Brand',
        'Model',
        'Serial',
        'Status',
        'Condition',
        'Location',
        'Value (INR)',
      ];
      rows = electricalTools.map((t) => [
        t.assetCode,
        t.name,
        t.brand,
        t.modelNumber,
        t.serialNumber,
        t.status,
        t.condition,
        t.currentLocation || 'Lab Store',
        t.purchasePrice,
      ]);
    } else if (reportId === 'custody') {
      headers = [
        'ID',
        'Tool',
        'Technician',
        'Project',
        'Site',
        'Issue Date',
        'Expected Return',
        'Return Date',
        'Damage',
      ];
      rows = toolCustodyHistory.map((c) => [
        c.id,
        c.toolName,
        c.employeeName,
        c.projectName || '—',
        c.siteName || '—',
        c.issueDate,
        c.expectedReturnDate,
        c.returnDate || 'In Custody',
        c.damageReported ? 'Yes' : 'No',
      ]);
    } else if (reportId === 'calibration') {
      headers = ['Code', 'Tool', 'Lab Name', 'Certificate No', 'Expiry', 'Alert Status'];
      rows = electricalTools.map((t) => {
        const a = computeCalibrationAlert(t, todayStr);
        return [
          t.assetCode,
          t.name,
          t.calibrationLab || '—',
          t.certNumber || '—',
          t.calibrationExpiry || '—',
          a.label,
        ];
      });
    } else if (reportId === 'maintenance') {
      headers = [
        'Maint ID',
        'Tool',
        'Issue Type',
        'Description',
        'Cost (INR)',
        'Reported Date',
        'Status',
      ];
      rows = toolMaintenanceRecords.map((m) => [
        m.id,
        m.toolName,
        m.issueType,
        m.description,
        m.repairCost,
        m.reportedDate,
        m.status,
      ]);
    } else if (reportId === 'gatepass') {
      headers = [
        'Pass #',
        'Date',
        'Technician',
        'Client / Site',
        'Vehicle',
        'Tools Count',
        'Clearance',
      ];
      rows = toolGatePasses.map((g) => [
        g.passNumber,
        g.createdDate,
        g.technicianName,
        g.destinationClient,
        g.vehicleNumber,
        g.toolsAttached.length,
        g.securityClearanceStatus,
      ]);
    } else {
      headers = [
        'Cert ID',
        'Tool ID',
        'Calib Date',
        'Next Due',
        'Lab Name',
        'Cert Number',
        'Traceability',
      ];
      rows = calibrationRecords.map((r) => [
        r.id,
        r.toolId,
        r.calibrationDate,
        r.nextCalibrationDate,
        r.labName,
        r.certNumber,
        r.traceabilityStandard,
      ]);
    }

    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ZKC_LAB_${reportId}_${todayStr}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('success', `Exported ${rows.length} live rows for ${title}.`, 'Lab Report Exported');
  };

  const hasMasterFilters =
    searchQuery.trim() !== '' || selectedCategory !== 'all' || statusFilter !== 'all';

  return (
    <div className="space-y-5">
      {/* Compact Enterprise Section Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold text-slate-900 dark:text-white tracking-tight">
            Electrical Tools Lab &amp; Calibration Store
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Instrument registry, custody tracking, gate passes, calibration compliance, and lab valuation
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {perms.canManageTools && (
            <button
              type="button"
              onClick={() => setIsNewToolOpen(true)}
              className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Register Tool</span>
            </button>
          )}
          {canApproveGatePass && (
            <button
              type="button"
              onClick={() => setIsNewGatePassOpen(true)}
              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Truck className="w-3.5 h-3.5" />
              <span>New Gate Pass</span>
            </button>
          )}
        </div>
      </div>

      {/* Slim Inline Calibration Notice (compact, non-intrusive) */}
      {calibrationAlerts.length > 0 && activeSubTab !== 'calibration' && (
        <div className="bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/60 rounded-lg px-3.5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              <strong className="font-semibold tabular-nums">{calibrationAlerts.length}</strong>{' '}
              instrument{calibrationAlerts.length === 1 ? '' : 's'} require calibration or maintenance attention. Overdue tools require manager override before issue.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveSubTab('calibration')}
            className="text-amber-800 dark:text-amber-300 hover:underline font-semibold whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            Review alerts →
          </button>
        </div>
      )}

      {/* Clean Hairline Underline Tab Navigation (All 5 Existing Tabs) */}
      <div className="border-b border-slate-200 dark:border-slate-800">
        <nav className="flex items-center gap-1 overflow-x-auto -mb-px" aria-label="Electrical Tools Lab tabs">
          {[
            { id: 'master' as LabSubTab, label: 'Tool Master & Inventory', count: scopedTools.length },
            { id: 'custody' as LabSubTab, label: 'Active Custody & Handover', count: toolsInCustodyList.length },
            { id: 'gatepass' as LabSubTab, label: 'Tool Gate Passes', count: scopedGatePasses.length },
            {
              id: 'calibration' as LabSubTab,
              label: 'Calibration & Maintenance',
              count: calibrationAlerts.length,
              alert: calibrationAlerts.length > 0,
            },
            { id: 'audit_reports' as LabSubTab, label: 'Lab Audit & Valuation', count: null },
          ].map((tab) => {
            const isActive = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSubTab(tab.id)}
                className={`px-3.5 py-2.5 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors inline-flex items-center gap-1.5 ${
                  isActive
                    ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <span>{tab.label}</span>
                {tab.count !== null && (
                  <span
                    className={`font-mono tabular-nums text-[11px] ${
                      tab.alert
                        ? 'text-amber-600 dark:text-amber-400 font-semibold'
                        : isActive
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    ({tab.count})
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: TOOL MASTER & INVENTORY                                        */}
      {/* ===================================================================== */}
      {activeSubTab === 'master' && (
        <div className="space-y-4">
          {/* Compact Hairline Summary Bar */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
            <div className="px-4 py-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Instruments</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                {labMetrics.total}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Available in Store</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                {labMetrics.available}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Issued / Field Transit</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-blue-700 dark:text-blue-400 mt-0.5">
                {labMetrics.issued}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Calibration / Maint. Attention</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">
                {calibrationAlerts.length}
              </div>
            </div>
          </div>

          {/* Search & Filter Controls */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col md:flex-row md:items-center gap-2.5 text-xs">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tool code, name, brand, model, serial, location, custodian..."
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                aria-label="Filter by category"
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                <option value="all">All Categories</option>
                <option value="Measurement & Test">Measurement &amp; Test</option>
                <option value="Power Tools">Power Tools</option>
                <option value="Safety & High Voltage">Safety &amp; High Voltage</option>
                <option value="Hand Tools">Hand Tools</option>
                <option value="Soldering & Lab">Soldering &amp; Lab</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter by status"
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                <option value="all">All Statuses</option>
                <option value="Available">Available</option>
                <option value="Issued">Issued</option>
                <option value="In Custody">In Custody</option>
                <option value="Outside Transit">Outside Transit</option>
                <option value="Returned - Damaged">Returned - Damaged</option>
                <option value="Missing / Discrepancy">Missing / Discrepancy</option>
                <option value="Under Maintenance">Under Maintenance</option>
                <option value="In Calibration">In Calibration</option>
              </select>
              {hasMasterFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('all');
                    setStatusFilter('all');
                  }}
                  className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {/* Compact Inventory Table (Desktop) / Label→Value Rows (Mobile & Tablet) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="hidden lg:grid lg:grid-cols-[minmax(0,2.3fr)_minmax(0,1.5fr)_minmax(0,0.8fr)_minmax(0,1.15fr)_minmax(0,0.95fr)_170px] gap-3 px-4 py-2.5 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <div>Tool &amp; Specification</div>
              <div>Location &amp; Custodian</div>
              <div>Condition</div>
              <div>Calibration</div>
              <div>Status</div>
              <div className="text-right">Actions</div>
            </div>

            {filteredTools.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                No instruments match your current filters.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {filteredTools.map((tool) => {
                  const cal = getCalibrationDisplayState(tool, todayStr);
                  const linkedGp = activeGatePassByToolId.get(tool.id);
                  const gatePassLabel = tool.activeGatePassId || linkedGp?.passNumber;
                  const isCheckedOut =
                    tool.status === 'In Custody' ||
                    tool.status === 'Outside Transit' ||
                    tool.status === 'Issued';

                  return (
                    <div
                      key={tool.id}
                      data-testid={`tool-card-${tool.id}`}
                      className="px-4 py-3 hover:bg-slate-50/60 dark:hover:bg-slate-800/25 transition-colors lg:grid lg:grid-cols-[minmax(0,2.3fr)_minmax(0,1.5fr)_minmax(0,0.8fr)_minmax(0,1.15fr)_minmax(0,0.95fr)_170px] lg:items-center lg:gap-3 space-y-2.5 lg:space-y-0"
                    >
                      {/* WHAT: Tool Code, Name, Brand, Model, Serial, Category */}
                      <div className="min-w-0">
                        <div className="flex items-center justify-between lg:justify-start gap-2">
                          <span className="font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-400 truncate">
                            {tool.assetCode}
                          </span>
                          <span className="text-[11px] text-slate-400 dark:text-slate-500 hidden sm:inline">·</span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate hidden sm:inline">
                            {tool.category}
                          </span>
                        </div>
                        <div className="font-semibold text-slate-900 dark:text-white text-[13px] leading-snug mt-0.5 truncate">
                          {tool.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          <span>{tool.brand}</span>
                          {tool.modelNumber && (
                            <>
                              <span className="mx-1 text-slate-300 dark:text-slate-600">·</span>
                              <span>{tool.modelNumber}</span>
                            </>
                          )}
                          <span className="mx-1 text-slate-300 dark:text-slate-600">·</span>
                          <span className="font-mono">S/N {tool.serialNumber}</span>
                        </div>
                      </div>

                      {/* WHO & WHERE: Location, Custodian, Gate Pass */}
                      <div className="grid grid-cols-2 gap-2 lg:block lg:space-y-0.5 min-w-0">
                        <div className="min-w-0">
                          <span className="text-[11px] text-slate-400 lg:hidden block">Location</span>
                          <div className="text-slate-700 dark:text-slate-200 font-medium truncate">
                            {tool.currentLocation || 'Lab Store'}
                          </div>
                        </div>
                        <div className="min-w-0">
                          <span className="text-[11px] text-slate-400 lg:hidden block">Custodian</span>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {tool.assignedTo ? (
                              <>
                                <span className="text-slate-700 dark:text-slate-200 font-medium">
                                  {tool.assignedTo}
                                </span>
                                {gatePassLabel && (
                                  <span className="font-mono text-blue-600 dark:text-blue-400">
                                    {' '}· {gatePassLabel}
                                  </span>
                                )}
                              </>
                            ) : (
                              <span>Lab Store</span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Condition */}
                      <div className="flex items-center justify-between lg:block">
                        <span className="text-[11px] text-slate-400 lg:hidden">Condition</span>
                        <span className={getConditionTextClass(tool.condition)}>
                          {tool.condition}
                        </span>
                      </div>

                      {/* Calibration Status */}
                      <div className="flex items-center justify-between lg:block min-w-0">
                        <span className="text-[11px] text-slate-400 lg:hidden">Calibration</span>
                        <div className="lg:space-y-0.5 text-right lg:text-left">
                          <div className={`font-medium ${cal.textClass}`}>{cal.badge}</div>
                          <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                            {cal.detailText}
                          </div>
                        </div>
                      </div>

                      {/* Tool Status */}
                      <div className="flex items-center justify-between lg:block">
                        <span className="text-[11px] text-slate-400 lg:hidden">Status</span>
                        <span
                          data-testid={`tool-status-${tool.id}`}
                          className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-medium whitespace-nowrap ${getToolStatusBadgeClass(
                            tool.status
                          )}`}
                        >
                          {tool.status}
                        </span>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center justify-end gap-1.5 pt-1 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => openToolDetails(tool, 'overview')}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium whitespace-nowrap transition-colors"
                        >
                          Details
                        </button>
                        {canEditTool &&
                          (tool.status === 'Available' ? (
                            <button
                              type="button"
                              onClick={() => openCheckoutForTool(tool)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium whitespace-nowrap transition-colors"
                            >
                              Issue Tool
                            </button>
                          ) : isCheckedOut ? (
                            <button
                              type="button"
                              onClick={() => openReturnForTool(tool)}
                              className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-medium whitespace-nowrap transition-colors"
                            >
                              Return
                            </button>
                          ) : null)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: ACTIVE CUSTODY & HANDOVER                                      */}
      {/* ===================================================================== */}
      {activeSubTab === 'custody' && (
        <div className="space-y-4">
          {/* Compact Summary Strip */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
            <div className="px-4 py-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Active Custody</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-blue-700 dark:text-blue-400 mt-0.5">
                {toolsInCustodyList.length}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Past Expected Return</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
                {labMetrics.overdueReturns}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Handovers Logged</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                {scopedCustodyHistory.length}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Damage Reported</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">
                {scopedCustodyHistory.filter((c) => c.damageReported).length}
              </div>
            </div>
          </div>

          {/* Search & View Switcher */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={custodySearch}
                onChange={(e) => setCustodySearch(e.target.value)}
                placeholder="Search tool, code, custodian, employee ID, department, branch..."
                className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0 self-start sm:self-auto">
              {[
                { id: 'all' as const, label: 'All' },
                { id: 'active' as const, label: `Active (${filteredActiveCustody.length})` },
                { id: 'history' as const, label: `History (${filteredCustodyHistory.length})` },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCustodyView(opt.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                    custodyView === opt.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Active Custody Section */}
          {(custodyView === 'all' || custodyView === 'active') && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Currently Issued Instruments
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Active tool custodians, department &amp; branch assignment, return schedule, and handover actions
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {filteredActiveCustody.length} active
                </span>
              </div>

              <div className="hidden lg:grid lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1.4fr)_minmax(0,1.2fr)_minmax(0,1.15fr)_minmax(0,0.95fr)_150px] gap-3 px-4 py-2.5 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <div>Tool</div>
                <div>Custodian &amp; Dept</div>
                <div>Branch &amp; Site</div>
                <div>Issued / Exp. Return</div>
                <div>Condition &amp; Status</div>
                <div className="text-right">Actions</div>
              </div>

              {filteredActiveCustody.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  No instruments currently in active custody.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {filteredActiveCustody.map((tool) => {
                    const emp = tool.assignedEmployeeId
                      ? employeeMap.get(tool.assignedEmployeeId)
                      : undefined;
                    const branchName = emp ? getBranchNameById(emp.branch) : '—';
                    const isReturnOverdue = Boolean(
                      tool.expectedReturnDate && tool.expectedReturnDate < todayStr
                    );
                    const handoverStatus =
                      tool.status === 'Outside Transit' ? 'Field Gate Transit' : 'Active Handover';

                    return (
                      <div
                        key={tool.id}
                        className="px-4 py-3 hover:bg-slate-50/60 dark:hover:bg-slate-800/25 transition-colors lg:grid lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1.4fr)_minmax(0,1.2fr)_minmax(0,1.15fr)_minmax(0,0.95fr)_150px] lg:items-center lg:gap-3 space-y-2.5 lg:space-y-0"
                      >
                        {/* Tool */}
                        <div className="min-w-0">
                          <div className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                            {tool.assetCode}
                          </div>
                          <div className="font-semibold text-slate-900 dark:text-white text-[13px] truncate">
                            {tool.name}
                          </div>
                        </div>

                        {/* Custodian */}
                        <div className="min-w-0">
                          <span className="text-[11px] text-slate-400 lg:hidden block">Custodian</span>
                          <div className="font-medium text-slate-900 dark:text-white truncate">
                            {tool.assignedTo || 'Unassigned'}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            <span className="font-mono">{tool.assignedEmployeeId || '—'}</span>
                            {emp?.department && <> · {emp.department}</>}
                          </div>
                        </div>

                        {/* Branch & Site */}
                        <div className="min-w-0">
                          <span className="text-[11px] text-slate-400 lg:hidden block">Branch / Location</span>
                          <div className="text-slate-700 dark:text-slate-200 truncate">{branchName}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {tool.assignedProjectName || tool.currentLocation || 'General'}
                          </div>
                        </div>

                        {/* Dates */}
                        <div className="grid grid-cols-2 gap-2 lg:block lg:space-y-0.5 font-mono tabular-nums">
                          <div>
                            <span className="text-[11px] font-sans text-slate-400 lg:hidden block">Issued</span>
                            <span className="text-slate-600 dark:text-slate-300">
                              {formatLabDate(tool.assignedDate)}
                            </span>
                          </div>
                          <div>
                            <span className="text-[11px] font-sans text-slate-400 lg:hidden block">
                              Expected Return
                            </span>
                            <span
                              className={
                                isReturnOverdue
                                  ? 'text-rose-600 dark:text-rose-400 font-medium'
                                  : 'text-slate-500 dark:text-slate-400'
                              }
                            >
                              Due {formatLabDate(tool.expectedReturnDate)}
                            </span>
                          </div>
                        </div>

                        {/* Condition & Status */}
                        <div className="flex items-center justify-between lg:block lg:space-y-1">
                          <div>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-medium whitespace-nowrap ${getToolStatusBadgeClass(
                                tool.status
                              )}`}
                            >
                              {tool.status}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            <span className={getConditionTextClass(tool.condition)}>
                              {tool.condition}
                            </span>
                            <span> · {handoverStatus}</span>
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center justify-end gap-1.5 pt-1 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => openToolDetails(tool, 'custody')}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium whitespace-nowrap transition-colors"
                          >
                            View
                          </button>
                          {canEditTool && (
                            <button
                              type="button"
                              onClick={() => openReturnForTool(tool)}
                              className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-medium whitespace-nowrap transition-colors"
                            >
                              Return
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Custody & Handover Traceability Ledger */}
          {(custodyView === 'all' || custodyView === 'history') && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Custody &amp; Handover History
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Complete chronological issue and return audit linked to projects and sites
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {filteredCustodyHistory.length} records
                </span>
              </div>

              <div className="hidden lg:grid lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1.2fr)_minmax(0,1.4fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_minmax(0,0.95fr)_80px] gap-3 px-4 py-2.5 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <div>Tool</div>
                <div>Custodian</div>
                <div>Project / Site</div>
                <div>Issued</div>
                <div>Returned</div>
                <div>Condition</div>
                <div className="text-right">Action</div>
              </div>

              {filteredCustodyHistory.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  No handover records match your search.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                  {filteredCustodyHistory.map((c) => {
                    const matchedTool = electricalTools.find((t) => t.id === c.toolId);
                    return (
                      <div
                        key={c.id}
                        className="px-4 py-2.5 hover:bg-slate-50/60 dark:hover:bg-slate-800/25 transition-colors lg:grid lg:grid-cols-[minmax(0,1.8fr)_minmax(0,1.2fr)_minmax(0,1.4fr)_minmax(0,0.9fr)_minmax(0,0.9fr)_minmax(0,0.95fr)_80px] lg:items-center lg:gap-3 space-y-2 lg:space-y-0"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 dark:text-white truncate">
                            {c.toolName}
                          </div>
                          {matchedTool && (
                            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {matchedTool.assetCode}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <span className="text-[11px] text-slate-400 lg:hidden block">Custodian</span>
                          <div className="text-slate-800 dark:text-slate-200 truncate">
                            {c.employeeName}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {c.employeeId}
                          </div>
                        </div>
                        <div className="min-w-0 text-slate-600 dark:text-slate-300 truncate">
                          <span className="text-[11px] text-slate-400 lg:hidden block">Project / Site</span>
                          {c.projectName || '—'}
                          {c.siteName ? ` · ${c.siteName}` : ''}
                        </div>
                        <div className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          <span className="text-[11px] font-sans text-slate-400 lg:hidden block">Issued</span>
                          {formatLabDate(c.issueDate)}
                        </div>
                        <div className="font-mono tabular-nums">
                          <span className="text-[11px] font-sans text-slate-400 lg:hidden block">Returned</span>
                          {c.returnDate ? (
                            <span className="text-slate-700 dark:text-slate-200">
                              {formatLabDate(c.returnDate)}
                            </span>
                          ) : (
                            <span className="text-blue-600 dark:text-blue-400 font-sans font-medium">
                              In Custody
                            </span>
                          )}
                        </div>
                        <div>
                          <span className="text-[11px] text-slate-400 lg:hidden block">Condition</span>
                          {c.damageReported ? (
                            <span className="inline-flex items-center px-2 py-0.5 rounded border border-rose-200/80 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 text-[11px] font-medium">
                              Damage ({c.returnCondition})
                            </span>
                          ) : (
                            <span className={getConditionTextClass(c.returnCondition || c.issueCondition)}>
                              {c.returnCondition || c.issueCondition}
                            </span>
                          )}
                        </div>
                        <div className="flex justify-end">
                          {matchedTool && (
                            <button
                              type="button"
                              onClick={() => openToolDetails(matchedTool, 'custody')}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium"
                            >
                              View
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: TOOL GATE PASSES                                               */}
      {/* ===================================================================== */}
      {activeSubTab === 'gatepass' && (
        <div className="space-y-4">
          {/* Compact Summary Strip */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
            <div className="px-4 py-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Gate Passes</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                {gatePassEntries.length}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Out / Field Transit</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-blue-700 dark:text-blue-400 mt-0.5">
                {(gatePassStageCounts['Out'] || 0) + (gatePassStageCounts['Approved'] || 0)}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Pending / Ready / Verification</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">
                {(gatePassStageCounts['Pending'] || 0) +
                  (gatePassStageCounts['Ready for Out'] || 0) +
                  (gatePassStageCounts['Return Pending Verification'] || 0)}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Completed / Cleared</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                {(gatePassStageCounts['Completed'] || 0) + (gatePassStageCounts['Returned'] || 0)}
              </div>
            </div>
          </div>

          {/* Search & Workflow Stage Filter Controls */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-2.5 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={gatePassSearch}
                  onChange={(e) => setGatePassSearch(e.target.value)}
                  placeholder="Search gate pass #, tool, employee, ID, client site, purpose, vehicle..."
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              {canApproveGatePass && (
                <button
                  type="button"
                  onClick={() => setIsNewGatePassOpen(true)}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Gate Pass</span>
                </button>
              )}
            </div>

            {/* Clean Workflow Status Filter Bar */}
            <div className="flex items-center gap-1 overflow-x-auto pt-1 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setGatePassStageFilter('all')}
                className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  gatePassStageFilter === 'all'
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                All ({gatePassStageCounts.all})
              </button>
              {GATE_PASS_WORKFLOW_STAGES.map((stage) => {
                const count = gatePassStageCounts[stage] || 0;
                const active = gatePassStageFilter === stage;
                return (
                  <button
                    key={stage}
                    type="button"
                    onClick={() => setGatePassStageFilter(stage)}
                    className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {stage}
                    {count > 0 ? ` (${count})` : ''}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Gate Pass Table / Compact Responsive Records */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="hidden lg:grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1.75fr)_minmax(0,1.15fr)_minmax(0,1.55fr)_minmax(0,1.1fr)_minmax(0,1.15fr)_130px] gap-3 px-4 py-2.5 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <div>Gate Pass #</div>
              <div>Tools Attached</div>
              <div>Employee</div>
              <div>Site &amp; Purpose</div>
              <div>Out / Return</div>
              <div>Workflow Status</div>
              <div className="text-right">Actions</div>
            </div>

            {filteredGatePasses.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                No tool gate passes match this status or search filter.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {filteredGatePasses.map(({ gp, workflow }) => {
                  const emp = employeeMap.get(gp.technicianId);
                  const branchName = emp ? getBranchNameById(emp.branch) : '—';
                  const firstActiveTool = gp.toolsAttached
                    .map((item) => electricalTools.find((t) => t.id === item.toolId))
                    .find(
                      (t) =>
                        t &&
                        (t.status === 'Outside Transit' ||
                          t.status === 'Issued' ||
                          t.status === 'In Custody')
                    );

                  return (
                    <div
                      key={gp.id}
                      className="px-4 py-3 hover:bg-slate-50/60 dark:hover:bg-slate-800/25 transition-colors lg:grid lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1.75fr)_minmax(0,1.15fr)_minmax(0,1.55fr)_minmax(0,1.1fr)_minmax(0,1.15fr)_130px] lg:items-center lg:gap-3 space-y-2.5 lg:space-y-0"
                    >
                      {/* Pass Number */}
                      <div className="min-w-0">
                        <div className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 truncate">
                          {gp.passNumber}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {formatLabDate(gp.createdDate)}
                        </div>
                      </div>

                      {/* Tools Attached */}
                      <div className="min-w-0 space-y-0.5">
                        <span className="text-[11px] text-slate-400 lg:hidden block">Tools</span>
                        {gp.toolsAttached.length === 0 ? (
                          <span className="text-slate-400">No tools attached</span>
                        ) : (
                          gp.toolsAttached.map((item) => (
                            <div key={item.toolId} className="truncate">
                              <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                {item.toolCode}
                              </span>{' '}
                              <span className="text-slate-900 dark:text-slate-100 font-medium">
                                {item.toolName}
                              </span>
                            </div>
                          ))
                        )}
                      </div>

                      {/* Employee */}
                      <div className="min-w-0">
                        <span className="text-[11px] text-slate-400 lg:hidden block">Employee</span>
                        <div className="font-medium text-slate-900 dark:text-white truncate">
                          {gp.technicianName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          <span className="font-mono">{gp.technicianId}</span> · {branchName}
                        </div>
                      </div>

                      {/* Destination & Purpose */}
                      <div className="min-w-0">
                        <span className="text-[11px] text-slate-400 lg:hidden block">Site &amp; Purpose</span>
                        <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                          {gp.destinationClient}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate" title={gp.purpose}>
                          {gp.purpose}
                        </div>
                      </div>

                      {/* Out / Return Window */}
                      <div className="grid grid-cols-3 gap-2 lg:block lg:space-y-0.5 font-mono tabular-nums text-[11px]">
                        <div>
                          <span className="font-sans text-slate-400 lg:inline">Out: </span>
                          <span className="text-slate-700 dark:text-slate-200">{gp.departureTime}</span>
                        </div>
                        <div>
                          <span className="font-sans text-slate-400 lg:inline">Exp: </span>
                          <span className="text-slate-600 dark:text-slate-300">{gp.expectedReturnTime}</span>
                        </div>
                        <div>
                          <span className="font-sans text-slate-400 lg:inline">Act: </span>
                          <span className="text-slate-500 dark:text-slate-400">{workflow.actualReturn}</span>
                        </div>
                      </div>

                      {/* Workflow Status */}
                      <div className="space-y-1">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-medium whitespace-nowrap ${workflow.badgeClass}`}
                        >
                          {workflow.stage}
                        </span>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {workflow.approvalStatus} · {workflow.returnVerification}
                        </div>
                      </div>

                      {/* Actions */}
                      <div className="flex items-center justify-end gap-1.5 pt-1 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => setDetailGatePass(gp)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium whitespace-nowrap"
                        >
                          Details
                        </button>
                        {canEditTool && firstActiveTool && (
                          <button
                            type="button"
                            onClick={() => openReturnForTool(firstActiveTool)}
                            className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-medium whitespace-nowrap"
                          >
                            Return
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: CALIBRATION & MAINTENANCE                                      */}
      {/* ===================================================================== */}
      {activeSubTab === 'calibration' && (
        <div className="space-y-5">
          {/* Compact Summary Strip */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
            <div className="px-4 py-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Compliant</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                {labMetrics.calCompliant}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Due Soon (≤ 30d)</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-amber-700 dark:text-amber-400 mt-0.5">
                {labMetrics.calDue}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Calibration Overdue</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-rose-600 dark:text-rose-400 mt-0.5">
                {labMetrics.calOverdue}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Open Maintenance Tickets</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                {labMetrics.openMaintTickets}
              </div>
            </div>
          </div>

          {/* Search, Status Filter & Primary Action */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 flex flex-col md:flex-row md:items-center justify-between gap-2.5 text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 min-w-0">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={calSearch}
                  onChange={(e) => setCalSearch(e.target.value)}
                  placeholder="Search tool, code, calibration lab, certificate number..."
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <select
                value={calStatusFilter}
                onChange={(e) => setCalStatusFilter(e.target.value)}
                aria-label="Filter calibration status"
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
              >
                <option value="all">All Calibration Statuses</option>
                <option value="Compliant">Compliant</option>
                <option value="Due Soon">Due Soon</option>
                <option value="Overdue">Overdue</option>
                <option value="Under Calibration">Under Calibration</option>
                <option value="Under Maintenance">Under Maintenance</option>
              </select>
            </div>
            {perms.canManageCalibration && (
              <button
                type="button"
                onClick={() => openCalibrationForTool()}
                className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start md:self-auto"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log Calibration Record</span>
              </button>
            )}
          </div>

          {/* Calibration Compliance Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Calibration Schedule &amp; Compliance Register
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Verified calibration dates, remaining validity window, condition, and linked maintenance
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {filteredCalibrationTools.length} instruments
              </span>
            </div>

            <div className="hidden lg:grid lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1.3fr)_minmax(0,1.15fr)_minmax(0,1.0fr)_minmax(0,1.15fr)_165px] gap-3 px-4 py-2.5 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <div>Tool &amp; Condition</div>
              <div>Last / Next Calibration</div>
              <div>Remaining / Overdue</div>
              <div>Calibration Status</div>
              <div>Maintenance</div>
              <div className="text-right">Actions</div>
            </div>

            {filteredCalibrationTools.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No instruments match this calibration filter.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {filteredCalibrationTools.map(({ tool, cal, activeMaint, latestMaint }) => (
                  <div
                    key={tool.id}
                    className="px-4 py-3 hover:bg-slate-50/60 dark:hover:bg-slate-800/25 transition-colors lg:grid lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1.3fr)_minmax(0,1.15fr)_minmax(0,1.0fr)_minmax(0,1.15fr)_165px] lg:items-center lg:gap-3 space-y-2.5 lg:space-y-0"
                  >
                    {/* Tool & Condition */}
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                        {tool.assetCode}
                      </div>
                      <div className="font-semibold text-slate-900 dark:text-white text-[13px] truncate">
                        {tool.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        Condition:{' '}
                        <span className={getConditionTextClass(tool.condition)}>
                          {tool.condition}
                        </span>
                        {tool.certNumber ? ` · Cert ${tool.certNumber}` : ''}
                      </div>
                    </div>

                    {/* Last / Next Calibration */}
                    <div className="grid grid-cols-2 gap-2 lg:block lg:space-y-0.5 font-mono tabular-nums text-[11px]">
                      <div>
                        <span className="font-sans text-slate-400">Last: </span>
                        <span className="text-slate-700 dark:text-slate-200">
                          {formatLabDate(tool.calibrationDate)}
                        </span>
                      </div>
                      <div>
                        <span className="font-sans text-slate-400">Next: </span>
                        <span className="text-slate-900 dark:text-white font-medium">
                          {formatLabDate(tool.calibrationExpiry)}
                        </span>
                      </div>
                    </div>

                    {/* Days Remaining / Overdue */}
                    <div className="flex items-center justify-between lg:block">
                      <span className="text-[11px] text-slate-400 lg:hidden">Window</span>
                      <div className="font-mono tabular-nums">
                        {cal.overdueDays !== null ? (
                          <span className="text-rose-600 dark:text-rose-400 font-semibold">
                            Overdue by {cal.overdueDays}d
                          </span>
                        ) : cal.daysRemaining !== null ? (
                          <span className={cal.textClass}>
                            {cal.daysRemaining === 0
                              ? 'Due today'
                              : `${cal.daysRemaining}d remaining`}
                          </span>
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400 font-sans">
                            {cal.detailText}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Calibration Status Badge */}
                    <div className="flex items-center justify-between lg:block">
                      <span className="text-[11px] text-slate-400 lg:hidden">Status</span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-medium whitespace-nowrap ${cal.badgeClass}`}
                      >
                        {cal.badge}
                      </span>
                    </div>

                    {/* Maintenance Status & Responsible */}
                    <div className="min-w-0">
                      <span className="text-[11px] text-slate-400 lg:hidden block">Maintenance</span>
                      {activeMaint ? (
                        <>
                          <div className="text-amber-700 dark:text-amber-300 font-medium truncate">
                            {activeMaint.status} ({activeMaint.issueType})
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {activeMaint.reportedBy} · {formatLabDate(activeMaint.reportedDate)}
                          </div>
                        </>
                      ) : latestMaint ? (
                        <>
                          <div className="text-emerald-700 dark:text-emerald-400 font-medium">
                            Completed
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {formatLabDate(latestMaint.completedDate || latestMaint.reportedDate)}
                          </div>
                        </>
                      ) : (
                        <div className="text-slate-500 dark:text-slate-400">Not Required</div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex items-center justify-end gap-1.5 pt-1 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => openToolDetails(tool, 'calibration')}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium whitespace-nowrap"
                      >
                        Details
                      </button>
                      {perms.canManageCalibration && (
                        <button
                          type="button"
                          onClick={() => openCalibrationForTool(tool.id)}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium whitespace-nowrap"
                        >
                          Calibration
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Repair & Maintenance Queue */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Maintenance &amp; Repair Queue
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Escalated tool repairs, servicing tickets, estimated cost, and workflow progression
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {toolMaintenanceRecords.length} tickets
              </span>
            </div>

            {toolMaintenanceRecords.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No maintenance tickets recorded.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {toolMaintenanceRecords.map((m) => (
                  <div
                    key={m.id}
                    className="px-4 py-3 hover:bg-slate-50/60 dark:hover:bg-slate-800/25 transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                          {m.id}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white text-[13px]">
                          {m.toolName}
                        </span>
                        <span className="text-[11px] text-amber-700 dark:text-amber-300 font-medium">
                          · {m.issueType}
                        </span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">{m.description}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span>Technician / Reporter: {m.reportedBy}</span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">
                          Date: {formatLabDate(m.reportedDate)}
                        </span>
                        {m.completedDate && (
                          <>
                            <span>·</span>
                            <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                              Completed: {formatLabDate(m.completedDate)}
                            </span>
                          </>
                        )}
                        <span>·</span>
                        <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-200">
                          Est. Cost: {formatINR(m.repairCost)}
                        </span>
                      </div>
                    </div>

                    <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0 self-start lg:self-auto">
                      {(['Open', 'In Progress', 'Completed'] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={!perms.canManageCalibration}
                          onClick={() => updateToolMaintenanceStatus(m.id, st)}
                          className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium whitespace-nowrap transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                            m.status === st
                              ? st === 'Completed'
                                ? 'bg-emerald-600 text-white'
                                : 'bg-blue-600 text-white'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: LAB AUDIT & VALUATION                                          */}
      {/* ===================================================================== */}
      {activeSubTab === 'audit_reports' && (
        <div className="space-y-5">
          {/* Audit Summary Header + 7-Metric Strip */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Lab Audit Summary
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Live inventory health, calibration compliance posture, and asset exceptions
                </p>
              </div>
              {canExportLab && (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-auto"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Audit Dossier</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800">
              {[
                { label: 'Total Tools', value: labMetrics.total, tone: 'text-slate-900 dark:text-white' },
                { label: 'Active Tools', value: labMetrics.available, tone: 'text-emerald-700 dark:text-emerald-400' },
                { label: 'Issued Tools', value: labMetrics.issued, tone: 'text-blue-700 dark:text-blue-400' },
                { label: 'Under Maint.', value: labMetrics.underMaint, tone: 'text-amber-700 dark:text-amber-400' },
                { label: 'Calib. Due', value: labMetrics.calDue, tone: 'text-amber-700 dark:text-amber-400' },
                { label: 'Calib. Overdue', value: labMetrics.calOverdue, tone: 'text-rose-600 dark:text-rose-400' },
                { label: 'Missing / Excep.', value: labMetrics.exceptions, tone: 'text-rose-600 dark:text-rose-400' },
              ].map((stat) => (
                <div key={stat.label} className="px-3.5 py-3">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {stat.label}
                  </div>
                  <div className={`text-lg font-semibold font-mono tabular-nums mt-0.5 ${stat.tone}`}>
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Asset Valuation & Depreciation Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Lab Valuation &amp; Book Value Register
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Purchase valuation with straight-line annual depreciation (15% p.a.)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums">
                <div>
                  <span className="font-sans text-slate-400">Purchase Total: </span>
                  <strong className="text-slate-900 dark:text-white">
                    {formatINR(totalLabValuation)}
                  </strong>
                </div>
                <div>
                  <span className="font-sans text-slate-400">Book Value: </span>
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    {formatINR(totalBookValue)}
                  </strong>
                </div>
              </div>
            </div>

            <div className="hidden lg:grid lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.95fr)_75px] gap-3 px-4 py-2.5 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <div>Tool</div>
              <div className="text-right">Purchase Value</div>
              <div className="text-right">Current Value</div>
              <div className="text-right">Depreciation</div>
              <div className="text-right">Book Value</div>
              <div>Status</div>
              <div className="text-right">Action</div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
              {valuationRows.map(({ tool, valuation }) => (
                <div
                  key={tool.id}
                  className="px-4 py-2.5 hover:bg-slate-50/60 dark:hover:bg-slate-800/25 transition-colors lg:grid lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.95fr)_75px] lg:items-center lg:gap-3 space-y-2 lg:space-y-0"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-slate-900 dark:text-white truncate">
                      {tool.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      {tool.assetCode}
                      {tool.purchaseDate ? ` · Purchased ${formatLabDate(tool.purchaseDate)}` : ''}
                    </div>
                  </div>
                  <div className="flex justify-between lg:block lg:text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    <span className="font-sans text-slate-400 lg:hidden">Purchase Value</span>
                    <span>{formatINR(valuation.purchaseValue)}</span>
                  </div>
                  <div className="flex justify-between lg:block lg:text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    <span className="font-sans text-slate-400 lg:hidden">Current Value</span>
                    <span>{formatINR(valuation.currentValue)}</span>
                  </div>
                  <div className="flex justify-between lg:block lg:text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    <span className="font-sans text-slate-400 lg:hidden">Depreciation</span>
                    <span>
                      -{formatINR(valuation.depreciation)}
                      {valuation.depreciationPct > 0 ? ` (${valuation.depreciationPct}%)` : ''}
                    </span>
                  </div>
                  <div className="flex justify-between lg:block lg:text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                    <span className="font-sans font-normal text-slate-400 lg:hidden">Book Value</span>
                    <span>{formatINR(valuation.bookValue)}</span>
                  </div>
                  <div>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-medium whitespace-nowrap ${getToolStatusBadgeClass(
                        tool.status
                      )}`}
                    >
                      {tool.status}
                    </span>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => openToolDetails(tool, 'overview')}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium"
                    >
                      View
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Totals Footer */}
            <div className="px-4 py-2.5 bg-slate-50/80 dark:bg-slate-800/40 border-t border-slate-200 dark:border-slate-800 text-xs lg:grid lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.95fr)_75px] lg:items-center lg:gap-3 flex flex-wrap justify-between gap-2 font-semibold">
              <div className="text-slate-700 dark:text-slate-200">
                Total ({valuationRows.length} instruments)
              </div>
              <div className="lg:text-right font-mono tabular-nums text-slate-900 dark:text-white">
                {formatINR(totalLabValuation)}
              </div>
              <div className="lg:text-right font-mono tabular-nums text-slate-900 dark:text-white">
                {formatINR(totalBookValue)}
              </div>
              <div className="lg:text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                -{formatINR(totalDepreciation)}
              </div>
              <div className="lg:text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                {formatINR(totalBookValue)}
              </div>
              <div className="hidden lg:block" />
              <div className="hidden lg:block" />
            </div>
          </div>

          {/* Audit Records Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Lab Audit Records
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Chronological record of custody handovers, calibration checks, maintenance updates, and lab actions
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Filter audit records..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/70 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="hidden lg:grid lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1.1fr)_minmax(0,0.75fr)_minmax(0,1.8fr)_minmax(0,0.9fr)_95px] gap-3 px-4 py-2.5 bg-slate-50/80 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <div>Audit Date</div>
              <div>Auditor</div>
              <div>Tool</div>
              <div>Location</div>
              <div>Condition</div>
              <div>Finding</div>
              <div>Action</div>
              <div className="text-right">Status</div>
            </div>

            {auditRows.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No audit records match your search.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
                {auditRows.slice(0, 20).map((row) => (
                  <div
                    key={row.id}
                    className="px-4 py-2.5 hover:bg-slate-50/60 dark:hover:bg-slate-800/25 transition-colors lg:grid lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1.1fr)_minmax(0,0.75fr)_minmax(0,1.8fr)_minmax(0,0.9fr)_95px] lg:items-center lg:gap-3 space-y-1.5 lg:space-y-0"
                  >
                    <div className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                      {formatLabDate(row.date)}
                    </div>
                    <div className="min-w-0">
                      <div className="text-slate-900 dark:text-white font-medium truncate">
                        {row.auditor}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {row.auditorRole}
                      </div>
                    </div>
                    <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {row.toolName}
                    </div>
                    <div className="text-slate-600 dark:text-slate-300 truncate">
                      {row.location}
                    </div>
                    <div className={getConditionTextClass(row.condition)}>{row.condition}</div>
                    <div className="text-slate-600 dark:text-slate-300 truncate" title={row.finding}>
                      {row.finding}
                    </div>
                    <div className="text-slate-700 dark:text-slate-200 truncate">{row.action}</div>
                    <div className="flex lg:justify-end">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-medium whitespace-nowrap ${
                          row.status === 'Attention'
                            ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/70'
                            : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/70'
                        }`}
                      >
                        {row.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 6 Live CSV Lab Reports (Preserved Exact Export Actions) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Audit &amp; Compliance CSV Exports (6)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Download live structured registers for external metrology or finance audits
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:gap-px bg-slate-200 dark:bg-slate-800">
              {LAB_EXPORT_REPORTS.map((r, idx) => (
                <div
                  key={r.id}
                  className="bg-white dark:bg-slate-900 p-4 flex flex-col justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {idx + 1}. {r.title}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      {r.desc}
                    </p>
                  </div>
                  {canExportLab && (
                    <button
                      type="button"
                      onClick={() => handleExportLabReport(r.id, r.title)}
                      className="self-start px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Export CSV</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 1: CHECKOUT / ISSUE TOOL                                        */}
      {/* ===================================================================== */}
      {isCheckoutModalOpen &&
        selectedToolForCheckout &&
        (() => {
          const calAlert = computeCalibrationAlert(selectedToolForCheckout, todayStr);
          const isOverdue = calAlert.alertLevel === 'overdue';
          return (
            <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 w-full max-w-lg overflow-hidden text-xs shadow-lg">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <div>
                    <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                      Issue Lab Tool
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      {selectedToolForCheckout.assetCode} · {selectedToolForCheckout.name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsCheckoutModalOpen(false)}
                    className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-5 space-y-4">
                  {isOverdue && (
                    <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 space-y-2">
                      <div className="font-semibold flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4 shrink-0" />
                        <span>Calibration Overdue Policy ({calAlert.label})</span>
                      </div>
                      <p className="text-[11px]">
                        This instrument is policy-blocked from standard field issue until recalibrated.
                      </p>
                      {perms.canOverrideCalibration ? (
                        <input
                          type="text"
                          value={calibrationOverrideReason}
                          onChange={(e) => setCalibrationOverrideReason(e.target.value)}
                          placeholder="Authorized Manager Override Reason (required to proceed)..."
                          className="w-full px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                        />
                      ) : (
                        <p className="font-medium text-[11px]">
                          Your current role cannot override calibration locks.
                        </p>
                      )}
                    </div>
                  )}

                  <form onSubmit={handleCheckoutSubmit} className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Assign to Employee *
                        </label>
                        <select
                          value={checkoutEmployeeId}
                          onChange={(e) => setCheckoutEmployeeId(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                        >
                          {employees.map((e) => (
                            <option key={e.id} value={e.id}>
                              {e.fullName} ({e.id})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Expected Return Date
                        </label>
                        <input
                          type="date"
                          value={expectedReturnDate}
                          onChange={(e) => setExpectedReturnDate(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Linked Project
                        </label>
                        <select
                          value={checkoutProjectId}
                          onChange={(e) => setCheckoutProjectId(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                        >
                          <option value="">-- Optional Project --</option>
                          {projects.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.code} — {p.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Linked Site
                        </label>
                        <select
                          value={checkoutSiteId}
                          onChange={(e) => setCheckoutSiteId(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                        >
                          <option value="">-- Optional Site --</option>
                          {sites.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Linked Task
                        </label>
                        <select
                          value={checkoutTaskId}
                          onChange={(e) => setCheckoutTaskId(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                        >
                          <option value="">-- Optional Task --</option>
                          {tasks.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.id} — {t.title}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                          Handover Remarks
                        </label>
                        <input
                          type="text"
                          value={checkoutRemarks}
                          onChange={(e) => setCheckoutRemarks(e.target.value)}
                          placeholder="Optional handover notes or accessories issued..."
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setIsCheckoutModalOpen(false)}
                        className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                      >
                        Confirm Tool Handover
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          );
        })()}

      {/* ===================================================================== */}
      {/* MODAL 2: RETURN & INSPECTION                                          */}
      {/* ===================================================================== */}
      {isReturnModalOpen && selectedToolForReturn && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 w-full max-w-lg overflow-hidden text-xs shadow-lg">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                  Return &amp; Condition Inspection
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                  {selectedToolForReturn.assetCode} · {selectedToolForReturn.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsReturnModalOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleReturnSubmit} className="p-5 space-y-3">
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Return Condition (Damaged / Maintenance auto-creates ticket)
                </label>
                <select
                  value={returnCondition}
                  onChange={(e) => setReturnCondition(e.target.value as ElectricalTool['condition'])}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value="Excellent">Excellent</option>
                  <option value="Good">Good</option>
                  <option value="Fair">Fair</option>
                  <option value="Damaged">Damaged (Creates Maintenance Ticket)</option>
                  <option value="Requires Maintenance">Requires Maintenance (Creates Ticket)</option>
                  <option value="Parts Missing">Parts Missing (Creates Ticket)</option>
                  <option value="Out of Service">Out of Service</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Inspection Remarks
                </label>
                <textarea
                  rows={2}
                  value={inspectionRemarks}
                  onChange={(e) => setInspectionRemarks(e.target.value)}
                  placeholder="Probes, battery, calibration seal intact..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              {(returnCondition === 'Damaged' ||
                returnCondition === 'Parts Missing' ||
                returnCondition === 'Requires Maintenance') && (
                <div>
                  <label className="block font-medium text-rose-700 dark:text-rose-300 mb-1">
                    Estimated Repair Cost (INR)
                  </label>
                  <input
                    type="number"
                    value={damageRepairCost}
                    onChange={(e) => setDamageRepairCost(Number(e.target.value))}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-lg border border-rose-300 dark:border-rose-700 bg-rose-50/40 dark:bg-rose-950/30 font-mono text-slate-900 dark:text-slate-100"
                  />
                </div>
              )}
              <div>
                <button
                  type="button"
                  onClick={() => setShowReturnSignaturePad((s) => !s)}
                  className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
                >
                  {showReturnSignaturePad
                    ? 'Hide Signature Pad'
                    : 'Capture Custodian Return Signature (Optional)'}
                </button>
                {showReturnSignaturePad && (
                  <div className="mt-2">
                    <DigitalSignaturePad onSave={(sig) => setReturnSignature(sig)} />
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsReturnModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium"
                >
                  Complete Tool Return
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 3: REGISTER NEW TOOL                                            */}
      {/* ===================================================================== */}
      {isNewToolOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 w-full max-w-lg overflow-hidden text-xs shadow-lg">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                Register Lab Instrument
              </h4>
              <button
                type="button"
                onClick={() => setIsNewToolOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleRegisterNewTool} className="p-5 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Tool Code *
                  </label>
                  <input
                    required
                    value={newToolForm.assetCode}
                    onChange={(e) => setNewToolForm((p) => ({ ...p, assetCode: e.target.value }))}
                    placeholder="ZKC-EL-010"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={newToolForm.category}
                    onChange={(e) =>
                      setNewToolForm((p) => ({
                        ...p,
                        category: e.target.value as ElectricalTool['category'],
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    <option value="Measurement & Test">Measurement &amp; Test</option>
                    <option value="Power Tools">Power Tools</option>
                    <option value="Safety & High Voltage">Safety &amp; High Voltage</option>
                    <option value="Hand Tools">Hand Tools</option>
                    <option value="Soldering & Lab">Soldering &amp; Lab</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Instrument Name *
                </label>
                <input
                  required
                  value={newToolForm.name}
                  onChange={(e) => setNewToolForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Fluke 1507 Insulation Resistance Tester"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Brand
                  </label>
                  <input
                    value={newToolForm.brand}
                    onChange={(e) => setNewToolForm((p) => ({ ...p, brand: e.target.value }))}
                    placeholder="Brand"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Model
                  </label>
                  <input
                    value={newToolForm.modelNumber}
                    onChange={(e) => setNewToolForm((p) => ({ ...p, modelNumber: e.target.value }))}
                    placeholder="Model"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Serial No *
                  </label>
                  <input
                    required
                    value={newToolForm.serialNumber}
                    onChange={(e) =>
                      setNewToolForm((p) => ({ ...p, serialNumber: e.target.value }))
                    }
                    placeholder="Serial No"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Purchase Value (INR)
                  </label>
                  <input
                    type="number"
                    value={newToolForm.purchasePrice}
                    onChange={(e) =>
                      setNewToolForm((p) => ({ ...p, purchasePrice: Number(e.target.value) }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Calibration Expiry
                  </label>
                  <input
                    type="date"
                    value={newToolForm.calibrationExpiry}
                    onChange={(e) =>
                      setNewToolForm((p) => ({ ...p, calibrationExpiry: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsNewToolOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                >
                  Save Instrument
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 4: CREATE TOOL GATE PASS                                        */}
      {/* ===================================================================== */}
      {isNewGatePassOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 w-full max-w-xl max-h-[90vh] overflow-y-auto text-xs shadow-lg">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between sticky top-0 bg-white dark:bg-slate-900 z-10">
              <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                Create Security Tool Gate Pass
              </h4>
              <button
                type="button"
                onClick={() => setIsNewGatePassOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateGatePass} className="p-5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Technician / Employee
                  </label>
                  <select
                    value={gatePassTechnicianId}
                    onChange={(e) => setGatePassTechnicianId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.fullName} ({e.id})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Linked Project
                  </label>
                  <select
                    value={gatePassProjectId}
                    onChange={(e) => setGatePassProjectId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.code} — {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Destination Client / Site
                  </label>
                  <input
                    value={destinationClient}
                    onChange={(e) => setDestinationClient(e.target.value)}
                    placeholder="Destination Client"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Vehicle Number
                  </label>
                  <input
                    value={vehicleNumber}
                    onChange={(e) => setVehicleNumber(e.target.value)}
                    placeholder="Vehicle Number"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Out Time
                  </label>
                  <input
                    value={departureTime}
                    onChange={(e) => setDepartureTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Expected Return Time
                  </label>
                  <input
                    value={expectedReturnTime}
                    onChange={(e) => setExpectedReturnTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Purpose
                </label>
                <input
                  value={gatePassPurpose}
                  onChange={(e) => setGatePassPurpose(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Attach Instruments (Ctrl / Cmd to multi-select)
                </label>
                <select
                  multiple
                  value={attachedToolIds}
                  onChange={(e) =>
                    setAttachedToolIds(Array.from(e.target.selectedOptions).map((o) => o.value))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 h-24"
                >
                  {electricalTools.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.assetCode} — {t.name} ({t.status})
                    </option>
                  ))}
                </select>
              </div>
              <DigitalSignaturePad onSave={(sig) => setGatePassSignature(sig)} />
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsNewGatePassOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                >
                  Issue Gate Pass
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 5: LOG CALIBRATION RECORD                                       */}
      {/* ===================================================================== */}
      {isCalibrationModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 w-full max-w-lg overflow-hidden text-xs shadow-lg">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                Log Calibration Certificate Record
              </h4>
              <button
                type="button"
                onClick={() => setIsCalibrationModalOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCalibrationSubmit} className="p-5 space-y-3">
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Instrument
                </label>
                <select
                  value={calToolId}
                  onChange={(e) => setCalToolId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  {electricalTools.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.assetCode} — {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Calibration Date
                  </label>
                  <input
                    type="date"
                    value={calDate}
                    onChange={(e) => setCalDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Next Calibration Due
                  </label>
                  <input
                    type="date"
                    value={calNextDate}
                    onChange={(e) => setCalNextDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Calibration Lab Name *
                  </label>
                  <input
                    required
                    value={calLabName}
                    onChange={(e) => setCalLabName(e.target.value)}
                    placeholder="External / Reference Lab"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Certificate Number *
                  </label>
                  <input
                    required
                    value={calCertNumber}
                    onChange={(e) => setCalCertNumber(e.target.value)}
                    placeholder="Cert #"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Traceability Standard
                </label>
                <input
                  value={calTraceability}
                  onChange={(e) => setCalTraceability(e.target.value)}
                  placeholder="ISO/IEC 17025 Traceable Reference"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCalibrationModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                >
                  Save Calibration
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL 6: TOOL 360 DETAIL MODAL (TECHNICAL SPECS + FULL HISTORIES)     */}
      {/* ===================================================================== */}
      {detailTool &&
        (() => {
          const liveTool =
            electricalTools.find((t) => t.id === detailTool.id) || detailTool;
          const cal = getCalibrationDisplayState(liveTool, todayStr);
          const valuation = computeToolValuation(liveTool, todayStr);
          const toolCalHistory = calibrationRecords.filter((r) => r.toolId === liveTool.id);
          const toolCustHistory = toolCustodyHistory.filter((c) => c.toolId === liveTool.id);
          const toolGpHistory = toolGatePasses.filter((g) =>
            g.toolsAttached.some((x) => x.toolId === liveTool.id)
          );
          const toolMaintHistory = toolMaintenanceRecords.filter(
            (m) => m.toolId === liveTool.id
          );
          const toolAudits = fieldOpsAudits.filter(
            (a) => a.module === 'Tools Lab' && a.entityId === liveTool.id
          );
          const isCheckedOut =
            liveTool.status === 'In Custody' ||
            liveTool.status === 'Outside Transit' ||
            liveTool.status === 'Issued';

          return (
            <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden text-xs shadow-lg">
                {/* Modal Header */}
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        {liveTool.assetCode}
                      </span>
                      <span className="text-slate-300 dark:text-slate-600">·</span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {liveTool.category}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-medium ${getToolStatusBadgeClass(
                          liveTool.status
                        )}`}
                      >
                        {liveTool.status}
                      </span>
                    </div>
                    <h4 className="font-semibold text-base text-slate-900 dark:text-white mt-0.5">
                      {liveTool.name}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailTool(null)}
                    className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Internal Detail Section Tabs */}
                <div className="px-5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 overflow-x-auto">
                  {[
                    { id: 'overview' as DetailSectionTab, label: 'Specs & Valuation' },
                    {
                      id: 'calibration' as DetailSectionTab,
                      label: `Calibration (${toolCalHistory.length})`,
                    },
                    {
                      id: 'custody' as DetailSectionTab,
                      label: `Custody (${toolCustHistory.length})`,
                    },
                    {
                      id: 'gatepass' as DetailSectionTab,
                      label: `Gate Passes (${toolGpHistory.length})`,
                    },
                    {
                      id: 'maintenance_audit' as DetailSectionTab,
                      label: `Maintenance & Audit (${toolMaintHistory.length + toolAudits.length})`,
                    },
                  ].map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setDetailSection(st.id)}
                      className={`px-3 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors ${
                        detailSection === st.id
                          ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                          : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>

                {/* Modal Body */}
                <div className="p-5 overflow-y-auto flex-1 space-y-5">
                  {detailSection === 'overview' && (
                    <>
                      <div>
                        <h5 className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-2.5">
                          Technical &amp; Operational Specifications
                        </h5>
                        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3">
                          <div>
                            <dt className="text-[11px] text-slate-400">Brand</dt>
                            <dd className="font-medium text-slate-900 dark:text-white mt-0.5">
                              {liveTool.brand}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-400">Model</dt>
                            <dd className="font-medium text-slate-900 dark:text-white mt-0.5">
                              {liveTool.modelNumber || '—'}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-400">Serial Number</dt>
                            <dd className="font-mono text-slate-900 dark:text-white mt-0.5">
                              {liveTool.serialNumber}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-400">Current Location</dt>
                            <dd className="text-slate-900 dark:text-white mt-0.5">
                              {liveTool.currentLocation || 'Lab Store'}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-400">Current Custodian</dt>
                            <dd className="text-slate-900 dark:text-white mt-0.5">
                              {liveTool.assignedTo || 'Lab Store'}
                              {liveTool.assignedEmployeeId
                                ? ` (${liveTool.assignedEmployeeId})`
                                : ''}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-400">Condition</dt>
                            <dd className={`mt-0.5 ${getConditionTextClass(liveTool.condition)}`}>
                              {liveTool.condition}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-400">Warranty Expiry</dt>
                            <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-200 mt-0.5">
                              {formatLabDate(liveTool.warrantyExpiry)}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-400">Calibration Status</dt>
                            <dd className={`font-medium mt-0.5 ${cal.textClass}`}>
                              {cal.badge} · {cal.detailText}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[11px] text-slate-400">Certificate #</dt>
                            <dd className="font-mono text-slate-700 dark:text-slate-200 mt-0.5">
                              {liveTool.certNumber || '—'}
                            </dd>
                          </div>
                        </dl>
                      </div>

                      <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                        <h5 className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-2.5">
                          Valuation &amp; Depreciation
                        </h5>
                        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 font-mono tabular-nums">
                          <div>
                            <dt className="font-sans text-[11px] text-slate-400">Purchase Date</dt>
                            <dd className="text-slate-900 dark:text-white mt-0.5">
                              {formatLabDate(liveTool.purchaseDate)}
                            </dd>
                          </div>
                          <div>
                            <dt className="font-sans text-[11px] text-slate-400">Purchase Value</dt>
                            <dd className="text-slate-900 dark:text-white font-semibold mt-0.5">
                              {formatINR(valuation.purchaseValue)}
                            </dd>
                          </div>
                          <div>
                            <dt className="font-sans text-[11px] text-slate-400">Depreciation</dt>
                            <dd className="text-slate-600 dark:text-slate-300 mt-0.5">
                              -{formatINR(valuation.depreciation)}
                            </dd>
                          </div>
                          <div>
                            <dt className="font-sans text-[11px] text-slate-400">Book Value</dt>
                            <dd className="text-emerald-700 dark:text-emerald-400 font-semibold mt-0.5">
                              {formatINR(valuation.bookValue)}
                            </dd>
                          </div>
                        </dl>
                      </div>

                      {liveTool.lastInspectionRemarks && (
                        <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                          <h5 className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                            Last Inspection Remarks
                          </h5>
                          <p className="text-slate-700 dark:text-slate-300">
                            {liveTool.lastInspectionRemarks}
                          </p>
                        </div>
                      )}
                    </>
                  )}

                  {detailSection === 'calibration' && (
                    <div className="space-y-3">
                      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                        <div>
                          <dt className="text-[11px] text-slate-400">Calibration Lab</dt>
                          <dd className="text-slate-900 dark:text-white font-medium mt-0.5">
                            {liveTool.calibrationLab || 'Not Logged'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] text-slate-400">Last Calibrated</dt>
                          <dd className="font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                            {formatLabDate(liveTool.calibrationDate)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] text-slate-400">Next Due</dt>
                          <dd className="font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
                            {formatLabDate(liveTool.calibrationExpiry)}
                          </dd>
                        </div>
                      </dl>
                      {toolCalHistory.length === 0 ? (
                        <p className="text-slate-500 dark:text-slate-400">
                          No historical calibration certificates recorded yet.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {toolCalHistory.map((rec) => (
                            <div key={rec.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div>
                                <div className="font-medium text-slate-900 dark:text-white">
                                  {rec.certNumber} · {rec.labName}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {rec.traceabilityStandard} · Verified by {rec.verifiedBy}
                                </div>
                              </div>
                              <div className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300 shrink-0">
                                {formatLabDate(rec.calibrationDate)} → {formatLabDate(rec.nextCalibrationDate)}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {detailSection === 'custody' && (
                    <div>
                      {toolCustHistory.length === 0 ? (
                        <p className="text-slate-500 dark:text-slate-400">
                          No custody logs recorded yet for this instrument.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {toolCustHistory.map((c) => (
                            <div
                              key={c.id}
                              className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                              <div>
                                <div className="font-medium text-slate-900 dark:text-white">
                                  {c.employeeName} ({c.employeeId})
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {c.projectName || 'General'}
                                  {c.siteName ? ` · ${c.siteName}` : ''}
                                  {c.remarks ? ` · ${c.remarks}` : ''}
                                </div>
                              </div>
                              <div className="font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300 shrink-0">
                                {formatLabDate(c.issueDate)} →{' '}
                                {c.returnDate ? formatLabDate(c.returnDate) : 'Active'}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {detailSection === 'gatepass' && (
                    <div>
                      {toolGpHistory.length === 0 ? (
                        <p className="text-slate-500 dark:text-slate-400">
                          No gate passes linked to this instrument.
                        </p>
                      ) : (
                        <div className="divide-y divide-slate-100 dark:divide-slate-800">
                          {toolGpHistory.map((gp) => (
                            <div
                              key={gp.id}
                              className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                            >
                              <div>
                                <div className="font-medium text-slate-900 dark:text-white">
                                  <span className="font-mono text-emerald-700 dark:text-emerald-400">
                                    {gp.passNumber}
                                  </span>{' '}
                                  · {gp.destinationClient}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {gp.technicianName} · {gp.purpose}
                                </div>
                              </div>
                              <div className="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300 shrink-0">
                                {formatLabDate(gp.createdDate)} ({gp.securityClearanceStatus})
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {detailSection === 'maintenance_audit' && (
                    <div className="space-y-4">
                      <div>
                        <h5 className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-2">
                          Maintenance History
                        </h5>
                        {toolMaintHistory.length === 0 ? (
                          <p className="text-slate-500 dark:text-slate-400">
                            No maintenance tickets recorded.
                          </p>
                        ) : (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {toolMaintHistory.map((m) => (
                              <div key={m.id} className="py-2 flex items-center justify-between gap-2">
                                <div>
                                  <div className="font-medium text-slate-900 dark:text-white">
                                    {m.issueType} — {m.description}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {formatLabDate(m.reportedDate)} · Reported by {m.reportedBy} ·{' '}
                                    {formatINR(m.repairCost)}
                                  </div>
                                </div>
                                <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200 shrink-0">
                                  {m.status}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                        <h5 className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-2">
                          Audit Trail
                        </h5>
                        {toolAudits.length === 0 ? (
                          <p className="text-slate-500 dark:text-slate-400">
                            No direct audit events logged yet.
                          </p>
                        ) : (
                          <div className="divide-y divide-slate-100 dark:divide-slate-800">
                            {toolAudits.map((a) => (
                              <div key={a.id} className="py-2 flex items-center justify-between gap-2">
                                <div>
                                  <div className="font-medium text-slate-900 dark:text-white">
                                    {a.action}: {a.previousValue} → {a.newValue}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                    {a.user} ({a.role}) · {a.reason}
                                  </div>
                                </div>
                                <span className="font-mono tabular-nums text-[11px] text-slate-500 shrink-0">
                                  {formatLabDate(a.date)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Modal Footer Quick Actions */}
                <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {canEditTool && liveTool.status === 'Available' && (
                      <button
                        type="button"
                        onClick={() => {
                          setDetailTool(null);
                          openCheckoutForTool(liveTool);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium"
                      >
                        Issue Tool
                      </button>
                    )}
                    {canEditTool && isCheckedOut && (
                      <button
                        type="button"
                        onClick={() => {
                          setDetailTool(null);
                          openReturnForTool(liveTool);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Return &amp; Inspect</span>
                      </button>
                    )}
                    {perms.canManageCalibration && (
                      <button
                        type="button"
                        onClick={() => {
                          setDetailTool(null);
                          openCalibrationForTool(liveTool.id);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-medium inline-flex items-center gap-1"
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        <span>Log Calibration</span>
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailTool(null)}
                    className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

      {/* ===================================================================== */}
      {/* MODAL 7: GATE PASS DETAIL MODAL                                       */}
      {/* ===================================================================== */}
      {detailGatePass &&
        (() => {
          const wf = resolveGatePassWorkflow(detailGatePass, electricalTools);
          const emp = employeeMap.get(detailGatePass.technicianId);
          return (
            <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden text-xs shadow-lg">
                <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {detailGatePass.passNumber}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-medium ${wf.badgeClass}`}
                      >
                        {wf.stage}
                      </span>
                    </div>
                    <h4 className="font-semibold text-base text-slate-900 dark:text-white mt-0.5">
                      {detailGatePass.destinationClient}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDetailGatePass(null)}
                    className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-5 overflow-y-auto space-y-4">
                  <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3">
                    <div>
                      <dt className="text-[11px] text-slate-400">Employee</dt>
                      <dd className="font-medium text-slate-900 dark:text-white mt-0.5">
                        {detailGatePass.technicianName} ({detailGatePass.technicianId})
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-slate-400">Branch</dt>
                      <dd className="text-slate-800 dark:text-slate-200 mt-0.5">
                        {emp ? getBranchNameById(emp.branch) : '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-slate-400">Date</dt>
                      <dd className="font-mono tabular-nums text-slate-800 dark:text-slate-200 mt-0.5">
                        {formatLabDate(detailGatePass.createdDate)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-slate-400">Out Time</dt>
                      <dd className="font-mono tabular-nums text-slate-800 dark:text-slate-200 mt-0.5">
                        {detailGatePass.departureTime}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-slate-400">Expected Return</dt>
                      <dd className="font-mono tabular-nums text-slate-800 dark:text-slate-200 mt-0.5">
                        {detailGatePass.expectedReturnTime}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-slate-400">Actual Return</dt>
                      <dd className="font-mono tabular-nums text-slate-800 dark:text-slate-200 mt-0.5">
                        {wf.actualReturn}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-slate-400">Vehicle / Driver</dt>
                      <dd className="text-slate-800 dark:text-slate-200 mt-0.5">
                        <span className="font-mono">{detailGatePass.vehicleNumber}</span> ·{' '}
                        {detailGatePass.driverName}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-slate-400">Approval Status</dt>
                      <dd className="text-slate-800 dark:text-slate-200 mt-0.5">
                        {wf.approvalStatus}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] text-slate-400">Return Verification</dt>
                      <dd className="text-slate-800 dark:text-slate-200 mt-0.5">
                        {wf.returnVerification}
                      </dd>
                    </div>
                  </dl>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1">
                    <div className="text-[11px] text-slate-400">Destination Address</div>
                    <div className="text-slate-700 dark:text-slate-200">
                      {detailGatePass.destinationAddress}
                    </div>
                    <div className="text-[11px] text-slate-400 pt-2">Purpose</div>
                    <div className="text-slate-700 dark:text-slate-200">
                      {detailGatePass.purpose}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-2">
                      Attached Instruments ({detailGatePass.toolsAttached.length})
                    </div>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {detailGatePass.toolsAttached.map((t) => (
                        <div key={t.toolId} className="py-1.5 flex items-center justify-between">
                          <span className="font-medium text-slate-900 dark:text-white">
                            {t.toolName}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {t.toolCode}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {detailGatePass.digitalSignature && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                      <div className="text-[11px] text-slate-400 mb-1.5">Authorized Signature</div>
                      <img
                        src={detailGatePass.digitalSignature}
                        alt="Gate pass authorization signature"
                        referrerPolicy="no-referrer"
                        className="h-14 border border-slate-200 dark:border-slate-700 rounded-lg bg-white p-1"
                      />
                    </div>
                  )}
                </div>

                <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-medium inline-flex items-center gap-1.5"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Gate Pass</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailGatePass(null)}
                    className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
    </div>
  );
};
