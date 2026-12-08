import { ElectricalTool, ToolGatePass } from '../../types/hrms';
import {
  CalibrationRecord,
  FieldOpsAuditEntry,
  ToolCustodyHistory,
  ToolMaintenanceRecord,
} from '../../types/fieldOperations';
import { computeCalibrationAlert } from '../../utils/fieldOperationsEngine';

export type GatePassWorkflowStage =
  | 'Pending'
  | 'Approved'
  | 'Ready for Out'
  | 'Out'
  | 'Returned'
  | 'Return Pending Verification'
  | 'Completed'
  | 'Rejected'
  | 'Cancelled';

export const GATE_PASS_WORKFLOW_STAGES: GatePassWorkflowStage[] = [
  'Pending',
  'Approved',
  'Ready for Out',
  'Out',
  'Returned',
  'Return Pending Verification',
  'Completed',
  'Rejected',
  'Cancelled',
];

export type CalibrationDisplayBadge =
  | 'Compliant'
  | 'Due Soon'
  | 'Overdue'
  | 'Under Calibration'
  | 'Under Maintenance'
  | 'Completed';

export function formatLabDate(isoDate?: string | null): string {
  if (!isoDate) return '—';
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatINR(amount: number): string {
  return `₹${Math.round(amount || 0).toLocaleString('en-IN')}`;
}

export function getToolStatusBadgeClass(status: ElectricalTool['status']): string {
  switch (status) {
    case 'Available':
      return 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/70';
    case 'Issued':
    case 'In Custody':
    case 'Outside Transit':
      return 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200/80 dark:border-blue-800/70';
    case 'In Calibration':
    case 'Under Maintenance':
    case 'Calibration Due':
      return 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/70';
    case 'Damaged':
    case 'Returned - Damaged':
    case 'Missing / Discrepancy':
    case 'Lost':
    case 'Out of Service':
      return 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/70';
    default:
      return 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';
  }
}

export function getConditionTextClass(condition: ElectricalTool['condition'] | string): string {
  switch (condition) {
    case 'Brand New':
    case 'Excellent':
    case 'Good':
      return 'text-slate-700 dark:text-slate-200';
    case 'Fair':
      return 'text-amber-700 dark:text-amber-300';
    case 'Damaged':
    case 'Parts Missing':
    case 'Requires Maintenance':
    case 'Out of Service':
      return 'text-rose-700 dark:text-rose-300 font-medium';
    default:
      return 'text-slate-600 dark:text-slate-300';
  }
}

export function getCalibrationDisplayState(
  tool: ElectricalTool,
  todayStr: string
): {
  badge: CalibrationDisplayBadge;
  badgeClass: string;
  textClass: string;
  detailText: string;
  daysRemaining: number | null;
  overdueDays: number | null;
  rawAlert: ReturnType<typeof computeCalibrationAlert>;
} {
  const rawAlert = computeCalibrationAlert(tool, todayStr);

  if (tool.status === 'In Calibration') {
    return {
      badge: 'Under Calibration',
      badgeClass:
        'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-800/70',
      textClass: 'text-sky-700 dark:text-sky-300',
      detailText: 'In calibration lab',
      daysRemaining: rawAlert.daysRemaining,
      overdueDays: rawAlert.daysRemaining !== null && rawAlert.daysRemaining < 0 ? Math.abs(rawAlert.daysRemaining) : null,
      rawAlert,
    };
  }

  if (rawAlert.alertLevel === 'maintenance') {
    return {
      badge: 'Under Maintenance',
      badgeClass:
        'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/70',
      textClass: 'text-amber-700 dark:text-amber-300',
      detailText: rawAlert.label,
      daysRemaining: null,
      overdueDays: null,
      rawAlert,
    };
  }

  if (rawAlert.alertLevel === 'overdue') {
    const overdueDays = rawAlert.daysRemaining !== null ? Math.abs(rawAlert.daysRemaining) : 0;
    return {
      badge: 'Overdue',
      badgeClass:
        'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/70',
      textClass: 'text-rose-600 dark:text-rose-400',
      detailText: `Overdue ${overdueDays}d`,
      daysRemaining: null,
      overdueDays,
      rawAlert,
    };
  }

  if (rawAlert.alertLevel === 'due_today' || rawAlert.alertLevel === 'due_soon') {
    const days = rawAlert.daysRemaining ?? 0;
    return {
      badge: 'Due Soon',
      badgeClass:
        'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/70',
      textClass: 'text-amber-600 dark:text-amber-400',
      detailText: days === 0 ? 'Due today' : `Due in ${days}d`,
      daysRemaining: days,
      overdueDays: null,
      rawAlert,
    };
  }

  return {
    badge: 'Compliant',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/70',
    textClass: 'text-emerald-700 dark:text-emerald-400',
    detailText:
      rawAlert.daysRemaining !== null ? `${rawAlert.daysRemaining}d remaining` : rawAlert.label,
    daysRemaining: rawAlert.daysRemaining,
    overdueDays: null,
    rawAlert,
  };
}

export function resolveGatePassWorkflow(
  gp: ToolGatePass,
  tools: ElectricalTool[]
): {
  stage: GatePassWorkflowStage;
  approvalStatus: string;
  returnVerification: string;
  actualReturn: string;
  badgeClass: string;
} {
  const attachedLiveTools = gp.toolsAttached
    .map((item) => tools.find((t) => t.id === item.toolId))
    .filter((t): t is ElectricalTool => Boolean(t));

  const anyOutside = attachedLiveTools.some(
    (t) => t.status === 'Outside Transit' || t.status === 'Issued' || t.status === 'In Custody'
  );
  const allReturnedAvailable =
    attachedLiveTools.length > 0 &&
    attachedLiveTools.every((t) => t.status === 'Available' || t.status === 'Under Maintenance');

  const rawStatus = String(gp.securityClearanceStatus || 'Approved');

  if (rawStatus === 'Returned & Cleared') {
    return {
      stage: 'Completed',
      approvalStatus: 'Approved',
      returnVerification: 'Verified',
      actualReturn: gp.expectedReturnTime || 'Verified',
      badgeClass:
        'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/70',
    };
  }

  if (rawStatus === 'Pending Gate Out') {
    return {
      stage: 'Ready for Out',
      approvalStatus: 'Approved',
      returnVerification: 'Awaiting Gate Out',
      actualReturn: '—',
      badgeClass:
        'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/70',
    };
  }

  if (rawStatus === 'Rejected' || rawStatus === 'Cancelled') {
    return {
      stage: rawStatus as GatePassWorkflowStage,
      approvalStatus: rawStatus,
      returnVerification: 'N/A',
      actualReturn: '—',
      badgeClass:
        'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/70',
    };
  }

  if (rawStatus === 'Approved') {
    if (anyOutside) {
      return {
        stage: 'Out',
        approvalStatus: 'Approved',
        returnVerification: 'Pending Return',
        actualReturn: '—',
        badgeClass:
          'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border-blue-200/80 dark:border-blue-800/70',
      };
    }
    if (allReturnedAvailable) {
      return {
        stage: 'Return Pending Verification',
        approvalStatus: 'Approved',
        returnVerification: 'Pending Verification',
        actualReturn: 'Returned to Lab',
        badgeClass:
          'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200/80 dark:border-sky-800/70',
      };
    }
    return {
      stage: 'Approved',
      approvalStatus: 'Approved',
      returnVerification: 'Scheduled',
      actualReturn: '—',
      badgeClass:
        'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/70',
    };
  }

  return {
    stage: 'Pending',
    approvalStatus: 'Pending Approval',
    returnVerification: '—',
    actualReturn: '—',
    badgeClass:
      'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
  };
}

export function computeToolValuation(tool: ElectricalTool, referenceDate: string) {
  const purchaseValue = tool.purchasePrice || 0;
  if (!tool.purchaseDate || purchaseValue <= 0) {
    return {
      purchaseValue,
      depreciation: 0,
      currentValue: purchaseValue,
      bookValue: purchaseValue,
      depreciationPct: 0,
    };
  }
  const refMs = new Date(`${referenceDate}T00:00:00`).getTime();
  const purMs = new Date(`${tool.purchaseDate}T00:00:00`).getTime();
  if (Number.isNaN(refMs) || Number.isNaN(purMs) || refMs <= purMs) {
    return {
      purchaseValue,
      depreciation: 0,
      currentValue: purchaseValue,
      bookValue: purchaseValue,
      depreciationPct: 0,
    };
  }
  const yearsElapsed = (refMs - purMs) / (1000 * 60 * 60 * 24 * 365.25);
  // Standard 15% straight-line annual lab instrument depreciation, floored at 20% salvage book value
  const depRate = Math.min(0.8, Math.max(0, yearsElapsed * 0.15));
  const depreciation = Math.round(purchaseValue * depRate);
  const bookValue = Math.max(0, purchaseValue - depreciation);
  return {
    purchaseValue,
    depreciation,
    currentValue: bookValue,
    bookValue,
    depreciationPct: Math.round(depRate * 100),
  };
}

export interface LabAuditDisplayRow {
  id: string;
  date: string;
  time: string;
  auditor: string;
  auditorRole: string;
  toolId: string;
  toolName: string;
  location: string;
  condition: string;
  finding: string;
  action: string;
  status: 'Verified' | 'Action Taken' | 'Attention';
}

export function buildLabAuditRows(
  fieldOpsAudits: FieldOpsAuditEntry[],
  tools: ElectricalTool[],
  custodyHistory: ToolCustodyHistory[],
  calibrationRecords: CalibrationRecord[],
  maintenanceRecords: ToolMaintenanceRecord[]
): LabAuditDisplayRow[] {
  const toolById = new Map(tools.map((t) => [t.id, t]));
  const rows: LabAuditDisplayRow[] = [];

  fieldOpsAudits
    .filter((entry) => entry.module === 'Tools Lab')
    .forEach((entry) => {
      const tool = toolById.get(entry.entityId);
      const isAlert =
        entry.newValue.toLowerCase().includes('damage') ||
        entry.newValue.toLowerCase().includes('maintenance') ||
        entry.newValue.toLowerCase().includes('missing');
      rows.push({
        id: entry.id,
        date: entry.date,
        time: entry.time,
        auditor: entry.user,
        auditorRole: entry.role,
        toolId: entry.entityId,
        toolName: entry.entityName,
        location: tool?.currentLocation || 'Lab Store',
        condition: tool?.condition || '—',
        finding: `${entry.previousValue} → ${entry.newValue}${entry.reason ? ` (${entry.reason})` : ''}`,
        action: entry.action,
        status: isAlert ? 'Attention' : 'Action Taken',
      });
    });

  // Include baseline calibration, maintenance & custody verification records if not already duplicated in audit log
  calibrationRecords.forEach((rec) => {
    const tool = toolById.get(rec.toolId);
    rows.push({
      id: `AUD-${rec.id}`,
      date: rec.calibrationDate,
      time: '—',
      auditor: rec.verifiedBy,
      auditorRole: 'Calibration Verifier',
      toolId: rec.toolId,
      toolName: tool ? `${tool.assetCode} · ${tool.name}` : rec.toolId,
      location: tool?.currentLocation || rec.labName,
      condition: tool?.condition || 'Good',
      finding: `Cert ${rec.certNumber} · ${rec.labName} (Next due ${rec.nextCalibrationDate})`,
      action: 'Calibration Audit',
      status: rec.status === 'Calibration Overdue' ? 'Attention' : 'Verified',
    });
  });

  maintenanceRecords.forEach((m) => {
    const tool = toolById.get(m.toolId);
    rows.push({
      id: `AUD-${m.id}`,
      date: m.reportedDate,
      time: '—',
      auditor: m.reportedBy,
      auditorRole: 'Lab Maintenance',
      toolId: m.toolId,
      toolName: tool ? `${tool.assetCode} · ${m.toolName}` : m.toolName,
      location: tool?.currentLocation || 'Lab Maintenance Bench',
      condition: tool?.condition || 'Fair',
      finding: `${m.issueType}: ${m.description}`,
      action: `Maintenance (${m.status})`,
      status: m.status === 'Completed' ? 'Verified' : 'Attention',
    });
  });

  custodyHistory.forEach((c) => {
    const tool = toolById.get(c.toolId);
    rows.push({
      id: `AUD-${c.id}`,
      date: c.returnDate || c.issueDate,
      time: c.returnTime || c.issueTime || '—',
      auditor: c.returnedBy || c.issuedBy,
      auditorRole: 'Custody Log',
      toolId: c.toolId,
      toolName: tool ? `${tool.assetCode} · ${c.toolName}` : c.toolName,
      location: c.siteName || tool?.currentLocation || 'Lab Store',
      condition: c.returnCondition || c.issueCondition,
      finding: c.returnDate
        ? `Returned by ${c.employeeName}${c.remarks ? ` · ${c.remarks}` : ''}`
        : `Issued to ${c.employeeName} (Due ${c.expectedReturnDate})`,
      action: c.returnDate ? 'Custody Return' : 'Custody Issue',
      status: c.damageReported ? 'Attention' : 'Verified',
    });
  });

  return rows.sort((a, b) => b.date.localeCompare(a.date));
}
