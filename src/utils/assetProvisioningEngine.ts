import {
  AssetRecord,
  BranchLocation,
  EmployeeAssetProvisioningStatus,
  EmployeeProvisioningRecord,
  ProvisionedAssetAllocation,
  ProvisionedAssetCondition,
  ProvisionedAssetStatus,
  ProvisioningAssetType,
  ProvisioningChecklistItem,
  ProvisioningChecklistKey,
} from '../types/hrms';
import { getBranchById } from './branchMaster';

export const PROVISIONING_ASSET_TYPES: ProvisioningAssetType[] = [
  'Laptop',
  'Desktop',
  'Mobile Phone',
  'SIM Card',
  'Monitor',
  'Keyboard',
  'Mouse',
  'Headset',
  'ID Card',
  'Access Card',
  'Company Email',
  'Company Vehicle',
  'Other',
];

export const PROVISIONED_ASSET_CONDITIONS: ProvisionedAssetCondition[] = [
  'New',
  'Good',
  'Fair',
  'Damaged',
];

export const PROVISIONED_ASSET_STATUSES: ProvisionedAssetStatus[] = [
  'Requested',
  'Reserved',
  'Issued',
  'Active',
  'Returned',
  'Lost',
  'Damaged',
  'Replaced',
  'Cancelled',
];

export const BASIC_PROVISIONING_CHECKLIST_TEMPLATE: ProvisioningChecklistItem[] = [
  {
    key: 'id_card',
    label: 'Employee ID Card',
    assetTypes: ['ID Card'],
    required: true,
  },
  {
    key: 'access_card',
    label: 'Access Card',
    assetTypes: ['Access Card'],
    required: true,
  },
  {
    key: 'company_email',
    label: 'Company Email',
    assetTypes: ['Company Email'],
    required: true,
  },
  {
    key: 'sim_card',
    label: 'SIM Card',
    assetTypes: ['SIM Card'],
    required: true,
  },
  {
    key: 'mobile_phone',
    label: 'Mobile Phone',
    assetTypes: ['Mobile Phone'],
    required: true,
  },
  {
    key: 'laptop',
    label: 'Laptop / Workstation',
    assetTypes: ['Laptop', 'Desktop'],
    required: true,
  },
  {
    key: 'other',
    label: 'Other Required Asset',
    assetTypes: ['Monitor', 'Keyboard', 'Mouse', 'Headset', 'Company Vehicle', 'Other'],
    required: false,
  },
];

export function ensureBasicChecklist(
  existing?: ProvisioningChecklistItem[]
): ProvisioningChecklistItem[] {
  const existingMap = new Map<ProvisioningChecklistKey, ProvisioningChecklistItem>();
  (existing || []).forEach((item) => {
    existingMap.set(item.key, item);
  });

  return BASIC_PROVISIONING_CHECKLIST_TEMPLATE.map((tpl) => {
    const saved = existingMap.get(tpl.key);
    if (!saved) {
      return { ...tpl, assetTypes: [...tpl.assetTypes] };
    }
    return {
      ...tpl,
      assetTypes: [...tpl.assetTypes],
      required: saved.required,
      markedNotRequiredBy: saved.markedNotRequiredBy,
      markedNotRequiredAt: saved.markedNotRequiredAt,
    };
  });
}

export function isPhysicalAssetType(assetType: ProvisioningAssetType): boolean {
  return assetType !== 'Company Email';
}

export function mapProvisioningTypeToAssetCategory(
  assetType: ProvisioningAssetType
): AssetRecord['category'] {
  switch (assetType) {
    case 'Laptop':
    case 'Desktop':
    case 'Monitor':
    case 'Keyboard':
    case 'Mouse':
    case 'Headset':
      return 'Laptop & IT';
    case 'SIM Card':
    case 'Mobile Phone':
      return 'SIM & Telecom';
    case 'Company Vehicle':
      return 'Corporate Vehicle';
    case 'ID Card':
    case 'Access Card':
    case 'Other':
    default:
      return 'Office Hardware';
  }
}

export function mapProvisionedConditionToAssetCondition(
  condition: ProvisionedAssetCondition
): NonNullable<AssetRecord['condition']> {
  if (condition === 'New') return 'Excellent';
  return condition;
}

export function mapAssetConditionToProvisionedCondition(
  condition?: AssetRecord['condition']
): ProvisionedAssetCondition {
  if (!condition || condition === 'Excellent') return 'New';
  if (condition === 'Good') return 'Good';
  if (condition === 'Fair') return 'Fair';
  return 'Damaged';
}

export function getChecklistKeyForAssetType(
  assetType: ProvisioningAssetType
): ProvisioningChecklistKey {
  const match = BASIC_PROVISIONING_CHECKLIST_TEMPLATE.find((item) =>
    item.assetTypes.includes(assetType)
  );
  return match ? match.key : 'other';
}

export function getDefaultAssetTypeForChecklistKey(
  key: ProvisioningChecklistKey
): ProvisioningAssetType {
  switch (key) {
    case 'id_card':
      return 'ID Card';
    case 'access_card':
      return 'Access Card';
    case 'company_email':
      return 'Company Email';
    case 'sim_card':
      return 'SIM Card';
    case 'mobile_phone':
      return 'Mobile Phone';
    case 'laptop':
      return 'Laptop';
    case 'other':
    default:
      return 'Other';
  }
}

export type ChecklistItemComputedStatus =
  | 'Completed'
  | 'Pending Acknowledgement'
  | 'In Progress'
  | 'Pending'
  | 'Not Required';

export interface ChecklistItemEvaluation {
  item: ProvisioningChecklistItem;
  status: ChecklistItemComputedStatus;
  matchingAllocations: ProvisionedAssetAllocation[];
  acknowledgedCount: number;
}

export interface AssetProvisioningSummary {
  status: EmployeeAssetProvisioningStatus;
  checklistEvaluations: ChecklistItemEvaluation[];
  requiredCount: number;
  completedRequiredCount: number;
  pendingAckCount: number;
  notRequiredCount: number;
  totalAllocations: number;
  activeAllocationsCount: number;
  unacknowledgedAllocationsCount: number;
  progressPct: number;
  hasAssignedBranch: boolean;
  missingBranch: boolean;
  assignedBranchId?: BranchLocation;
  assignedBranchName?: string;
}

export function computeAssetProvisioningSummary(
  record?: EmployeeProvisioningRecord | null
): AssetProvisioningSummary {
  const checklist = ensureBasicChecklist(record?.basicChecklist);
  const allocations = record?.provisionedAssets || [];

  const activeStatuses: ProvisionedAssetStatus[] = ['Issued', 'Active'];
  const inProgressStatuses: ProvisionedAssetStatus[] = ['Requested', 'Reserved'];

  const checklistEvaluations: ChecklistItemEvaluation[] = checklist.map((item) => {
    const matching = allocations.filter(
      (alloc) =>
        item.assetTypes.includes(alloc.assetType) &&
        alloc.status !== 'Cancelled' &&
        alloc.status !== 'Returned' &&
        alloc.status !== 'Replaced'
    );

    const activeMatches = matching.filter((a) => activeStatuses.includes(a.status));
    const acknowledgedMatches = activeMatches.filter((a) => a.acknowledgement?.confirmed);
    const inProgressMatches = matching.filter((a) => inProgressStatuses.includes(a.status));

    if (!item.required) {
      return {
        item,
        status: acknowledgedMatches.length > 0 ? 'Completed' : 'Not Required',
        matchingAllocations: matching,
        acknowledgedCount: acknowledgedMatches.length,
      };
    }

    if (acknowledgedMatches.length > 0) {
      return {
        item,
        status: 'Completed',
        matchingAllocations: matching,
        acknowledgedCount: acknowledgedMatches.length,
      };
    }

    if (activeMatches.length > 0) {
      return {
        item,
        status: 'Pending Acknowledgement',
        matchingAllocations: matching,
        acknowledgedCount: 0,
      };
    }

    if (inProgressMatches.length > 0) {
      return {
        item,
        status: 'In Progress',
        matchingAllocations: matching,
        acknowledgedCount: 0,
      };
    }

    return {
      item,
      status: 'Pending',
      matchingAllocations: matching,
      acknowledgedCount: 0,
    };
  });

  const requiredEvaluations = checklistEvaluations.filter((e) => e.item.required);
  const requiredCount = requiredEvaluations.length;
  const completedRequiredCount = requiredEvaluations.filter((e) => e.status === 'Completed').length;
  const pendingAckCount = requiredEvaluations.filter(
    (e) => e.status === 'Pending Acknowledgement'
  ).length;
  const notRequiredCount = checklistEvaluations.filter((e) => !e.item.required).length;

  const activeAllocations = allocations.filter((a) => activeStatuses.includes(a.status));
  const unacknowledgedAllocationsCount = activeAllocations.filter(
    (a) => !a.acknowledgement?.confirmed
  ).length;

  const assignedBranch = getBranchById(record?.assignedBranchId);
  const hasAssignedBranch = Boolean(assignedBranch);
  const missingBranch = !hasAssignedBranch;

  const hasNotRequiredOverride = checklist.some(
    (c) => !c.required && Boolean(c.markedNotRequiredAt)
  );
  const hasAnyActivity = allocations.length > 0 || hasNotRequiredOverride || hasAssignedBranch;
  const itemsAllComplete =
    requiredCount === 0 ||
    (completedRequiredCount === requiredCount && unacknowledgedAllocationsCount === 0);

  let status: EmployeeAssetProvisioningStatus;
  if (!hasAnyActivity) {
    status = 'Not Started';
  } else if (itemsAllComplete && hasAssignedBranch) {
    status = 'Completed';
  } else if (completedRequiredCount > 0 || (itemsAllComplete && !hasAssignedBranch)) {
    status = 'Partially Completed';
  } else {
    status = 'In Progress';
  }

  const rawProgressPct =
    requiredCount === 0
      ? hasAnyActivity
        ? 100
        : 0
      : Math.round((completedRequiredCount / requiredCount) * 100);
  // Cannot show 100% Completed if Assigned Branch is still missing
  const progressPct = missingBranch && rawProgressPct === 100 ? 95 : rawProgressPct;

  return {
    status,
    checklistEvaluations,
    requiredCount,
    completedRequiredCount,
    pendingAckCount,
    notRequiredCount,
    totalAllocations: allocations.length,
    activeAllocationsCount: activeAllocations.length,
    unacknowledgedAllocationsCount,
    progressPct,
    hasAssignedBranch,
    missingBranch,
    assignedBranchId: assignedBranch?.id,
    assignedBranchName: assignedBranch?.name,
  };
}

export function maskSensitiveIdentifier(
  value: string | undefined,
  canViewFull: boolean
): string {
  if (!value) return '—';
  if (canViewFull) return value;
  const clean = value.trim();
  if (clean.length <= 4) return '••••';
  const last4 = clean.slice(-4);
  return `${'•'.repeat(Math.min(8, clean.length - 4))}${last4}`;
}
