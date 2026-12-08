import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Edit3,
  History,
  Laptop,
  Mail,
  Package,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {
  BranchLocation,
  Employee,
  EmployeeAssetProvisioningStatus,
  EmployeeProvisioningRecord,
  ProbationRecord,
  ProvisionedAssetAllocation,
  ProvisionedAssetCondition,
  ProvisionedAssetStatus,
  ProvisioningAssetType,
} from '../../types/hrms';
import { getBranchById, getBranchNameById } from '../../utils/branchMaster';
import {
  PROVISIONED_ASSET_CONDITIONS,
  PROVISIONED_ASSET_STATUSES,
  computeAssetProvisioningSummary,
  getDefaultAssetTypeForChecklistKey,
  maskSensitiveIdentifier,
} from '../../utils/assetProvisioningEngine';
import { useHRMS } from '../../context/HRMSContext';
import { useAuth } from '../../context/AuthContext';
import { useRbac } from '../../hooks/useRbac';
import { CANONICAL_WORK_LOCATIONS } from '../../utils/employeeMappingEngine';
import { ProvisionAssetModal } from './ProvisionAssetModal';
import { EmployeeAcknowledgementModal } from './EmployeeAcknowledgementModal';

interface EmployeeAssetProvisioningPanelProps {
  employee: Employee;
  provisioningRecord?: EmployeeProvisioningRecord | null;
  probationRecord?: ProbationRecord | null;
  showEmployeeHeader?: boolean;
  compact?: boolean;
  onProvisioningCompleted?: () => void;
  onContinueToNextStage?: () => void;
}

const getProvStatusBadge = (status: EmployeeAssetProvisioningStatus | 'Provisioned') => {
  switch (status) {
    case 'Completed':
    case 'Provisioned':
      return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
    case 'Partially Completed':
      return 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-800';
    case 'In Progress':
      return 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800';
    default:
      return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700';
  }
};

const getAssetStatusDisplayLabel = (status: ProvisionedAssetStatus): string => {
  if (status === 'Active' || status === 'Issued') return 'Assigned';
  if (status === 'Requested' || status === 'Reserved') return 'Pending';
  return status;
};

const getAssetStatusBadge = (status: ProvisionedAssetStatus) => {
  switch (status) {
    case 'Active':
    case 'Issued':
      return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
    case 'Reserved':
    case 'Requested':
      return 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800';
    case 'Damaged':
    case 'Lost':
      return 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800';
    case 'Returned':
    case 'Replaced':
    case 'Cancelled':
    default:
      return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700';
  }
};

export const EmployeeAssetProvisioningPanel: React.FC<EmployeeAssetProvisioningPanelProps> = ({
  employee,
  provisioningRecord,
  probationRecord,
  showEmployeeHeader = true,
  compact = false,
  onProvisioningCompleted,
  onContinueToNextStage,
}) => {
  const {
    branches,
    assignEmployeeBranch,
    completeEmployeeProvisioning,
    updateProvisionedAsset,
    toggleProvisioningChecklistRequired,
    processAssetReturn,
    employeeMappings,
    activeRole,
  } = useHRMS();
  const { user } = useAuth();
  const { roleGroup, can, currentEmployee } = useRbac();

  // Strictly enforce RBAC: Only HR / Admin / Super Admin can provision, edit, return, or toggle Not Required
  const canManageAssets =
    roleGroup === 'super_admin' ||
    roleGroup === 'hr_manager' ||
    can('probation', 'approve') ||
    can('probation', 'manage');

  // Only the employee who owns this record can acknowledge receipt of their own assets
  const loggedInEmployeeId = currentEmployee?.id || user?.id;
  const isOwningEmployee = loggedInEmployeeId === employee.id;

  // Mask sensitive telecom identifiers (SIM ICCID / phone) for unauthorized viewers (e.g., managers viewing others)
  const canViewSensitiveDetails = canManageAssets || isOwningEmployee;

  const issuedByLabel = user?.name
    ? `${user.name} (${activeRole.replace(/_/g, ' ')})`
    : activeRole.replace(/_/g, ' ');

  const summary = useMemo(
    () => computeAssetProvisioningSummary(provisioningRecord),
    [provisioningRecord]
  );

  const allocations = provisioningRecord?.provisionedAssets || [];
  const auditLogs = provisioningRecord?.provisioningAuditLog || [];
  const branchHistory = useMemo(() => {
    const merged = [
      ...(provisioningRecord?.branchChangeHistory || []),
      ...(employee.branchChangeHistory || []),
    ];
    const seen = new Set<string>();
    return merged.filter((entry) => {
      if (seen.has(entry.id)) return false;
      seen.add(entry.id);
      return true;
    });
  }, [provisioningRecord?.branchChangeHistory, employee.branchChangeHistory]);

  const assignedBranchMeta = getBranchById(provisioningRecord?.assignedBranchId || employee.branchId || employee.branch);
  const assignedBranchDisplay = assignedBranchMeta ? assignedBranchMeta.name : 'Not Assigned';
  const assignedWorkLocation = useMemo(() => {
    const wlId = employeeMappings[employee.id]?.workLocationId;
    const matched = wlId ? CANONICAL_WORK_LOCATIONS.find((w) => w.id === wlId) : undefined;
    if (matched) return `${matched.name} (${matched.type})`;
    if (assignedBranchMeta?.workLocation) return assignedBranchMeta.workLocation;
    return assignedBranchDisplay;
  }, [employeeMappings, employee.id, assignedBranchMeta, assignedBranchDisplay]);

  const [showProvisionModal, setShowProvisionModal] = useState(false);
  const [defaultModalAssetType, setDefaultModalAssetType] =
    useState<ProvisioningAssetType>('Laptop');
  const [ackTarget, setAckTarget] = useState<ProvisionedAssetAllocation | null>(null);
  const [editTarget, setEditTarget] = useState<ProvisionedAssetAllocation | null>(null);
  const [returnTarget, setReturnTarget] = useState<ProvisionedAssetAllocation | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | ProvisionedAssetStatus>('All');
  const [showAuditLog, setShowAuditLog] = useState(false);
  const [pendingBranchId, setPendingBranchId] = useState<BranchLocation | ''>('');
  const [branchChangeReason, setBranchChangeReason] = useState('');
  const [branchValidationError, setBranchValidationError] = useState<string | null>(null);

  // Edit modal state
  const [editStatus, setEditStatus] = useState<ProvisionedAssetStatus>('Issued');
  const [editCondition, setEditCondition] = useState<ProvisionedAssetCondition>('Good');
  const [editAccessories, setEditAccessories] = useState('');
  const [editRemarks, setEditRemarks] = useState('');

  // Return modal state
  const [returnOutcome, setReturnOutcome] = useState<'Returned' | 'Damaged' | 'Missing'>('Returned');
  const [returnCondition, setReturnCondition] = useState<ProvisionedAssetCondition>('Good');
  const [returnRemarks, setReturnRemarks] = useState('');

  const filteredAllocations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allocations.filter((item) => {
      const matchesStatus = statusFilter === 'All' || item.status === statusFilter;
      const matchesSearch =
        !q ||
        item.assetName.toLowerCase().includes(q) ||
        item.assetType.toLowerCase().includes(q) ||
        (item.assetCode || '').toLowerCase().includes(q) ||
        (item.serialNumber || '').toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    });
  }, [allocations, searchQuery, statusFilter]);

  const openProvisionWithType = (type: ProvisioningAssetType) => {
    setDefaultModalAssetType(type);
    setShowProvisionModal(true);
  };

  const openEditModal = (item: ProvisionedAssetAllocation) => {
    setEditTarget(item);
    setEditStatus(item.status);
    setEditCondition(item.condition);
    setEditAccessories(item.accessories || '');
    setEditRemarks(item.remarks || '');
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    updateProvisionedAsset(employee.id, editTarget.id, {
      status: editStatus,
      condition: editCondition,
      accessories: editAccessories.trim() || undefined,
      remarks: editRemarks.trim() || undefined,
    });
    setEditTarget(null);
  };

  const openReturnModal = (item: ProvisionedAssetAllocation) => {
    setReturnTarget(item);
    setReturnOutcome('Returned');
    setReturnCondition(item.condition === 'Damaged' ? 'Damaged' : 'Good');
    setReturnRemarks('');
  };

  const handleConfirmReturn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTarget) return;
    processAssetReturn(employee.id, {
      allocationId: returnTarget.id,
      assetId: returnTarget.assetId,
      outcome: returnOutcome,
      condition: returnCondition,
      remarks: returnRemarks.trim() || undefined,
    });
    setReturnTarget(null);
  };

  const handleBranchDropdownChange = (nextVal: string) => {
    if (!canManageAssets) return;
    setBranchValidationError(null);
    if (!nextVal) {
      setPendingBranchId('');
      setBranchChangeReason('');
      return;
    }
    const nextBranch = nextVal as BranchLocation;
    if (!provisioningRecord?.assignedBranchId) {
      // First-time assignment during Provisioning
      assignEmployeeBranch(employee.id, nextBranch, {
        reason: 'Work location assigned during Probation Provisioning',
        source: 'Provisioning',
      });
      setPendingBranchId('');
      setBranchChangeReason('');
    } else if (nextBranch !== provisioningRecord.assignedBranchId) {
      // Branch change on an already-assigned employee -> capture audit reason
      setPendingBranchId(nextBranch);
      setBranchChangeReason('');
    } else {
      setPendingBranchId('');
      setBranchChangeReason('');
    }
  };

  const handleConfirmBranchChange = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageAssets || !pendingBranchId) return;
    const trimmedReason = branchChangeReason.trim();
    if (!trimmedReason) {
      setBranchValidationError('Please provide a reason for changing the assigned branch.');
      return;
    }
    const ok = assignEmployeeBranch(employee.id, pendingBranchId, {
      reason: trimmedReason,
      source: 'Provisioning',
    });
    if (ok) {
      setPendingBranchId('');
      setBranchChangeReason('');
      setBranchValidationError(null);
    }
  };

  const isProvisioningFinalized =
    provisioningRecord?.provisioningStatus === 'Provisioned' || summary.status === 'Completed';

  const pendingRequiredItems = useMemo(() => {
    const items: string[] = [];
    if (!provisioningRecord?.assignedBranchId) items.push('Assigned Branch');
    summary.checklistEvaluations.forEach((ev) => {
      if (ev.item.required && (ev.status === 'Pending' || ev.status === 'In Progress')) {
        items.push(ev.item.label);
      }
    });
    return items;
  }, [provisioningRecord?.assignedBranchId, summary.checklistEvaluations]);

  const handleCompleteProvisioningCheck = () => {
    if (pendingRequiredItems.length > 0) {
      setBranchValidationError(`Pending: ${pendingRequiredItems.join(', ')}`);
      completeEmployeeProvisioning(employee.id);
      return;
    }
    setBranchValidationError(null);
    const ok = completeEmployeeProvisioning(employee.id);
    if (ok) {
      onProvisioningCompleted?.();
    }
  };

  const renderSpecSummary = (item: ProvisionedAssetAllocation) => {
    const s = item.specifications;
    if (!s) return null;
    const parts: string[] = [];
    if (item.assetType === 'SIM Card') {
      if (s.telecomProvider) parts.push(s.telecomProvider);
      if (s.mobileNumber) parts.push(`Mob: ${maskSensitiveIdentifier(s.mobileNumber, canViewSensitiveDetails)}`);
      if (s.simIccid) parts.push(`ICCID: ${maskSensitiveIdentifier(s.simIccid, canViewSensitiveDetails)}`);
      if (s.plan) parts.push(s.plan);
    } else if (item.assetType === 'Mobile Phone') {
      if (s.brand || s.model) parts.push([s.brand, s.model].filter(Boolean).join(' '));
      if (s.imei1) parts.push(`IMEI: ${maskSensitiveIdentifier(s.imei1, canViewSensitiveDetails)}`);
    } else if (item.assetType === 'Laptop' || item.assetType === 'Desktop') {
      if (s.brand || s.model) parts.push([s.brand, s.model].filter(Boolean).join(' '));
      if (s.hostname) parts.push(s.hostname);
      if (s.ram) parts.push(s.ram);
      if (s.os) parts.push(s.os);
    } else if (item.assetType === 'ID Card' || item.assetType === 'Access Card') {
      if (s.cardNumber) parts.push(`Card #: ${s.cardNumber}`);
      if (s.accessLevel) parts.push(`Access: ${s.accessLevel}`);
    } else if (item.assetType === 'Company Email') {
      if (s.emailAddress) parts.push(s.emailAddress);
      if (s.emailProvider) parts.push(s.emailProvider);
    } else if (item.assetType === 'Company Vehicle') {
      if (s.vehicleNumber) parts.push(`Reg: ${s.vehicleNumber}`);
    }
    if (parts.length === 0) return null;
    return <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{parts.join(' · ')}</div>;
  };

  return (
    <div className="space-y-4">
      {/* 1. Compact Employee Information */}
      {showEmployeeHeader && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Package className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Provisioning / Asset Allocation
              </h3>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border ${getProvStatusBadge(
                  isProvisioningFinalized ? 'Completed' : summary.status
                )}`}
              >
                {isProvisioningFinalized ? 'Completed' : summary.status}
              </span>
              {isProvisioningFinalized && provisioningRecord?.provisionedAt && (
                <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                  {provisioningRecord.provisionedAt}
                  {provisioningRecord.provisionedBy ? ` · ${provisioningRecord.provisionedBy}` : ''}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canManageAssets && (
                <button
                  type="button"
                  onClick={() => openProvisionWithType('Laptop')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Asset
                </button>
              )}
              {canManageAssets && !isProvisioningFinalized && (
                <button
                  type="button"
                  onClick={handleCompleteProvisioningCheck}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Complete Provisioning
                </button>
              )}
              {isProvisioningFinalized && onContinueToNextStage && (
                <button
                  type="button"
                  onClick={onContinueToNextStage}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
                >
                  Continue to LMS Training
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-700/80 text-xs">
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Employee Name</div>
              <div className="font-semibold text-slate-900 dark:text-white truncate">
                {employee.fullName}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Employee ID</div>
              <div className="font-mono font-semibold text-slate-900 dark:text-white">
                {employee.id}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Designation</div>
              <div className="font-semibold text-slate-900 dark:text-white truncate">
                {employee.designation}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Department</div>
              <div className="font-semibold text-slate-900 dark:text-white truncate">
                {employee.department}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Branch</div>
              <div className="font-semibold text-slate-900 dark:text-white truncate">
                {assignedBranchMeta ? (
                  assignedBranchMeta.name
                ) : (
                  <span className="text-amber-600 dark:text-amber-400">Not Assigned</span>
                )}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Joining Date</div>
              <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                {employee.joiningDate || employee.dateOfJoining || '—'}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Reporting Manager</div>
              <div className="font-semibold text-slate-900 dark:text-white truncate">
                {probationRecord?.reportingManager || employee.reportingManager}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. Assigned Branch & Completion Readiness */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Assigned Branch <span className="text-rose-500">*</span>
            </span>
            {assignedBranchMeta ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                {assignedBranchMeta.name} ({assignedBranchMeta.code})
              </span>
            ) : (
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                Pending
              </span>
            )}
            <span className="text-[11px] text-slate-400">·</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Location: <strong className="text-slate-700 dark:text-slate-200">{assignedWorkLocation}</strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canManageAssets ? (
              <select
                aria-label="Assigned Branch"
                value={pendingBranchId || provisioningRecord?.assignedBranchId || ''}
                onChange={(e) => handleBranchDropdownChange(e.target.value)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium bg-white dark:bg-slate-800 text-slate-900 dark:text-white min-w-[220px] ${
                  branchValidationError || summary.missingBranch
                    ? 'border-amber-400 dark:border-amber-600'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <option value="">-- Select Assigned Branch --</option>
                {branches
                  .filter((b) => b.status === 'Active')
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
              </select>
            ) : (
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                {assignedBranchDisplay}
              </span>
            )}
            {!showEmployeeHeader && canManageAssets && !isProvisioningFinalized && (
              <button
                type="button"
                onClick={handleCompleteProvisioningCheck}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
              >
                Complete Provisioning
              </button>
            )}
          </div>
        </div>

        {/* Inline Branch Change Audit Reason Confirmation */}
        {canManageAssets && pendingBranchId && provisioningRecord?.assignedBranchId && (
          <form
            onSubmit={handleConfirmBranchChange}
            className="p-3 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/60 dark:bg-blue-950/30 flex flex-col sm:flex-row sm:items-center gap-2.5 text-xs"
          >
            <div className="flex-1 space-y-1">
              <div className="font-semibold text-blue-900 dark:text-blue-200">
                Branch Transfer: {getBranchNameById(provisioningRecord.assignedBranchId)} →{' '}
                {getBranchNameById(pendingBranchId)}
              </div>
              <input
                type="text"
                required
                value={branchChangeReason}
                onChange={(e) => {
                  setBranchChangeReason(e.target.value);
                  setBranchValidationError(null);
                }}
                placeholder="Reason for branch change..."
                className="w-full px-3 py-1.5 rounded-lg border border-blue-200 dark:border-blue-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs"
              />
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setPendingBranchId('');
                  setBranchChangeReason('');
                  setBranchValidationError(null);
                }}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
              >
                Confirm
              </button>
            </div>
          </form>
        )}

        {/* Inline Pending Requirements Indicator */}
        {(branchValidationError || (!isProvisioningFinalized && pendingRequiredItems.length > 0)) && (
          <div
            role="alert"
            className={`px-3 py-2 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-2 ${
              branchValidationError
                ? 'border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300'
                : 'border-amber-200 dark:border-amber-800 bg-amber-50/60 dark:bg-amber-950/20 text-amber-800 dark:text-amber-300'
            }`}
          >
            <span className="inline-flex items-center gap-1.5 font-medium">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>
                Pending: {pendingRequiredItems.join(', ')}
              </span>
            </span>
          </div>
        )}
      </div>

      {/* 3. Provisioning Checklist */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Provisioning Checklist
            </h4>
            <span className="text-xs font-mono font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
              {summary.requiredCount - summary.checklistEvaluations.filter((e) => e.item.required && (e.status === 'Pending' || e.status === 'In Progress')).length}/{summary.requiredCount} Ready
            </span>
          </div>
          {!showEmployeeHeader && canManageAssets && (
            <button
              type="button"
              onClick={() => openProvisionWithType('Laptop')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Asset
            </button>
          )}
        </div>

        <div className={`grid grid-cols-1 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2 lg:grid-cols-3'} gap-2`}>
          {summary.checklistEvaluations.map((ev) => {
            const displayLabel =
              ev.status === 'Completed'
                ? 'Assigned'
                : ev.status === 'Pending Acknowledgement'
                ? 'Assigned'
                : ev.status;
            const statusClasses =
              ev.status === 'Completed' || ev.status === 'Pending Acknowledgement'
                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                : ev.status === 'Not Required'
                ? 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                : ev.status === 'In Progress'
                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700';

            return (
              <div
                key={ev.item.key}
                className="px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-col justify-between gap-1.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 truncate">
                    {ev.status === 'Completed' || ev.status === 'Pending Acknowledgement' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    ) : (
                      <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    )}
                    <span className="truncate">{ev.item.label}</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold border whitespace-nowrap ${statusClasses}`}
                  >
                    {displayLabel}
                  </span>
                </div>

                {canManageAssets && (
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/60 dark:border-slate-700/60 text-[11px]">
                    {ev.item.required && ev.status !== 'Completed' && ev.status !== 'Pending Acknowledgement' ? (
                      <button
                        type="button"
                        onClick={() =>
                          openProvisionWithType(getDefaultAssetTypeForChecklistKey(ev.item.key))
                        }
                        className="text-blue-600 dark:text-blue-400 hover:underline font-semibold"
                      >
                        + Add Asset
                      </button>
                    ) : (
                      <span className="text-slate-400 truncate">
                        {ev.matchingAllocations.length > 0
                          ? `${ev.matchingAllocations.length} assigned`
                          : ev.item.markedNotRequiredBy
                          ? 'Not Required'
                          : '—'}
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        toggleProvisioningChecklistRequired(
                          employee.id,
                          ev.item.key,
                          !ev.item.required
                        )
                      }
                      className="text-slate-500 hover:text-slate-900 dark:hover:text-white font-medium shrink-0"
                    >
                      {ev.item.required ? 'Not Required' : 'Required'}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Asset Allocation Register */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Asset Allocation ({allocations.length})
            </h4>
            <span className="text-[11px] font-mono text-slate-500 tabular-nums">
              {summary.activeAllocationsCount} Active
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search asset, ID, serial..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <select
              aria-label="Filter provisioned assets by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | ProvisionedAssetStatus)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="All">All Statuses</option>
              {PROVISIONED_ASSET_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
            {canManageAssets && (
              <button
                type="button"
                onClick={() => openProvisionWithType('Laptop')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Asset
              </button>
            )}
          </div>
        </div>

        {filteredAllocations.length === 0 ? (
          <div className="p-6 text-center space-y-1.5">
            <Package className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {allocations.length === 0 ? 'No assets allocated' : 'No matching assets'}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-4">Asset Name</th>
                  <th className="py-2.5 px-3">Asset ID / Serial</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Condition</th>
                  <th className="py-2.5 px-3">Issue Date</th>
                  <th className="py-2.5 px-3">Assigned To</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredAllocations.map((item) => {
                  const needsEmployeeAck =
                    (item.status === 'Issued' || item.status === 'Active') &&
                    !item.acknowledgement?.confirmed;
                  const canReturnItem =
                    canManageAssets &&
                    (item.status === 'Issued' || item.status === 'Active' || item.status === 'Reserved');

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors"
                    >
                      <td className="py-2.5 px-4">
                        <div className="flex items-start gap-2">
                          <span className="mt-0.5 text-emerald-600 dark:text-emerald-400 shrink-0">
                            {item.assetType === 'Company Email' ? (
                              <Mail className="w-3.5 h-3.5" />
                            ) : item.assetType === 'SIM Card' || item.assetType === 'Mobile Phone' ? (
                              <Smartphone className="w-3.5 h-3.5" />
                            ) : (
                              <Laptop className="w-3.5 h-3.5" />
                            )}
                          </span>
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {item.assetName}
                            </div>
                            {renderSpecSummary(item)}
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        <div className="font-semibold">{item.assetCode || '—'}</div>
                        <div className="text-slate-400">
                          {item.assetType === 'SIM Card'
                            ? maskSensitiveIdentifier(item.serialNumber, canViewSensitiveDetails)
                            : item.serialNumber || '—'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-700 dark:text-slate-300 font-medium">
                        {item.assetType}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-medium text-slate-700 dark:text-slate-300">
                        {item.condition}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-mono text-slate-800 dark:text-slate-200 tabular-nums">
                        {item.assignedDate}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-700 dark:text-slate-300">
                        <div>{item.receivedBy || employee.fullName}</div>
                        {item.acknowledgement?.confirmed && (
                          <div className="inline-flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">
                            <ShieldCheck className="w-3 h-3" />
                            Signed
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border ${getAssetStatusBadge(
                            item.status
                          )}`}
                        >
                          {getAssetStatusDisplayLabel(item.status)}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {isOwningEmployee && needsEmployeeAck && (
                            <button
                              type="button"
                              onClick={() => setAckTarget(item)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px]"
                            >
                              Acknowledge
                            </button>
                          )}
                          {canManageAssets && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                title="Edit / Update Status"
                                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium inline-flex items-center gap-1"
                              >
                                <Edit3 className="w-3 h-3" />
                                Edit
                              </button>
                              {canReturnItem && (
                                <button
                                  type="button"
                                  onClick={() => openReturnModal(item)}
                                  title="Record Asset Return"
                                  className="px-2 py-1 rounded-lg border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 font-medium inline-flex items-center gap-1"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  Return
                                </button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 4. Provisioning Audit Trail */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAuditLog((v) => !v)}
          className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/40"
        >
          <span className="flex items-center gap-2">
            <History className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Provisioning Audit History ({auditLogs.length})
          </span>
          {showAuditLog ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {showAuditLog && (
          <div className="border-t border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto text-xs">
            {branchHistory.length > 0 && (
              <div className="px-4 py-2.5 bg-slate-50/70 dark:bg-slate-800/30 space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Branch Assignment & Transfer Audit ({branchHistory.length})
                </div>
                {branchHistory.map((bh) => (
                  <div
                    key={bh.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] py-1 border-b border-slate-100 dark:border-slate-800 last:border-b-0"
                  >
                    <div>
                      <span className="font-mono text-slate-500">{bh.employeeId}</span> ·{' '}
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {bh.previousBranchName} → {bh.newBranchName}
                      </span>{' '}
                      <span className="text-slate-500">by {bh.changedBy}</span>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">
                        Reason: {bh.reason} ({bh.source})
                      </div>
                    </div>
                    <span className="font-mono text-[10px] text-slate-400 whitespace-nowrap">
                      {bh.changedAt.replace('T', ' ').slice(0, 19)}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {auditLogs.length === 0 ? (
              <div className="p-4 text-center text-slate-500">
                No provisioning audit events recorded yet.
              </div>
            ) : (
              auditLogs.map((entry) => (
                <div key={entry.id} className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {entry.action}
                    </span>
                    <span className="text-slate-500"> · by {entry.performedBy}</span>
                    {entry.remarks && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {entry.remarks}
                      </div>
                    )}
                  </div>
                  <span className="font-mono text-[10px] text-slate-400 whitespace-nowrap">
                    {entry.timestamp.replace('T', ' ').slice(0, 19)}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Provision Asset Modal */}
      {canManageAssets && (
        <ProvisionAssetModal
          isOpen={showProvisionModal}
          employee={employee}
          assignedBranchId={provisioningRecord?.assignedBranchId}
          defaultAssetType={defaultModalAssetType}
          issuedByLabel={issuedByLabel}
          onClose={() => setShowProvisionModal(false)}
        />
      )}

      {/* Employee Acknowledgement Modal */}
      {isOwningEmployee && (
        <EmployeeAcknowledgementModal
          isOpen={Boolean(ackTarget)}
          employee={employee}
          allocation={ackTarget}
          onClose={() => setAckTarget(null)}
        />
      )}

      {/* Edit / Status Update Modal */}
      {canManageAssets && editTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Update Asset Allocation
              </h4>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="p-5 space-y-3.5 text-xs">
              <div className="font-semibold text-slate-800 dark:text-slate-200">
                {editTarget.assetType}: {editTarget.assetName}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Status
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as ProvisionedAssetStatus)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    {PROVISIONED_ASSET_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Condition
                  </label>
                  <select
                    value={editCondition}
                    onChange={(e) => setEditCondition(e.target.value as ProvisionedAssetCondition)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    {PROVISIONED_ASSET_CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Accessories
                </label>
                <input
                  type="text"
                  value={editAccessories}
                  onChange={(e) => setEditAccessories(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Remarks
                </label>
                <textarea
                  rows={2}
                  value={editRemarks}
                  onChange={(e) => setEditRemarks(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Return Asset Modal */}
      {canManageAssets && returnTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                Process Asset Return / Clearance
              </h4>
              <button
                type="button"
                onClick={() => setReturnTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleConfirmReturn} className="p-5 space-y-3.5 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <div className="font-bold text-slate-900 dark:text-white">
                  {returnTarget.assetName}
                </div>
                <div className="text-[11px] font-mono text-slate-500">
                  {returnTarget.assetType} · {returnTarget.assetCode || returnTarget.serialNumber || '—'}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Return Outcome *
                  </label>
                  <select
                    value={returnOutcome}
                    onChange={(e) =>
                      setReturnOutcome(e.target.value as 'Returned' | 'Damaged' | 'Missing')
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold"
                  >
                    <option value="Returned">Returned (Clean Handover)</option>
                    <option value="Damaged">Damaged</option>
                    <option value="Missing">Missing / Lost</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Return Condition
                  </label>
                  <select
                    value={returnCondition}
                    onChange={(e) => setReturnCondition(e.target.value as ProvisionedAssetCondition)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    {PROVISIONED_ASSET_CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Return Remarks
                </label>
                <textarea
                  rows={2}
                  value={returnRemarks}
                  onChange={(e) => setReturnRemarks(e.target.value)}
                  placeholder="Inspection notes, accessories verified, or damage details..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReturnTarget(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                >
                  Confirm Return
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
