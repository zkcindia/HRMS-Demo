import { BranchLocation, CanonicalBranch } from '../types/hrms';

/**
 * Single canonical Branch / Work Location Master for ZKC INDIA Enterprise HRMS.
 *
 * Canonical Active Branches (EXACTLY 3 Active Branches):
 * 1. Lightcircle Jaidev Vihar  (LCJDV01)
 * 2. Lightcircle Bapuji Nagar  (BBSR01 — reused existing Bapuji Nagar branch ID)
 * 3. Zumia Homes Bapuji Nagar  (ZHBN01)
 *
 * Legacy/demo branches are deactivated (`status: 'Inactive'`) and preserved in
 * `HISTORICAL_INACTIVE_BRANCHES` strictly so historical payroll, attendance, leave,
 * asset, Gate Pass, expense, and audit records remain readable without data loss.
 */
export const DEFAULT_PRIMARY_BRANCH_ID: BranchLocation = 'LCJDV01';

export const CANONICAL_BRANCHES: CanonicalBranch[] = [
  {
    id: 'LCJDV01',
    branchId: 'LCJDV01',
    code: 'LCJDV01',
    name: 'Lightcircle Jaidev Vihar',
    address: 'Plot 18, Jaidev Vihar Square, Bhubaneswar, Odisha - 751013',
    city: 'Bhubaneswar',
    state: 'Odisha',
    contact: '+91 674 236 1101',
    status: 'Active',
    managerId: 'EMP-1001',
    managerName: 'Rajesh Sharma',
    workLocation: 'Lightcircle Jaidev Vihar Branch',
    label: 'Lightcircle Jaidev Vihar',
  },
  {
    id: 'BBSR01',
    branchId: 'BBSR01',
    code: 'BBSR01',
    name: 'Lightcircle Bapuji Nagar',
    address: 'Plot 104, Janpath Road, Bapuji Nagar, Bhubaneswar, Odisha - 751009',
    city: 'Bhubaneswar',
    state: 'Odisha',
    contact: '+91 674 259 1101',
    status: 'Active',
    managerId: 'EMP-1005',
    managerName: 'Vikramaditya Verma',
    workLocation: 'Lightcircle Bapuji Nagar Showroom & Branch',
    label: 'Lightcircle Bapuji Nagar',
  },
  {
    id: 'ZHBN01',
    branchId: 'ZHBN01',
    code: 'ZHBN01',
    name: 'Zumia Homes Bapuji Nagar',
    address: 'Plot 78, Bapuji Nagar Main Road, Bhubaneswar, Odisha - 751009',
    city: 'Bhubaneswar',
    state: 'Odisha',
    contact: '+91 674 259 3303',
    status: 'Active',
    managerId: 'EMP-1004',
    managerName: 'Meenakshi Iyer',
    workLocation: 'Zumia Homes Bapuji Nagar Experience Center',
    label: 'Zumia Homes Bapuji Nagar',
  },
];

export const ACTIVE_CANONICAL_BRANCH_IDS: BranchLocation[] = CANONICAL_BRANCHES.map((b) => b.id);

/**
 * Deactivated legacy/demo branches preserved exclusively so historical records
 * referencing old branch IDs remain readable in audits, reports, and ledgers.
 * These MUST NOT appear in active selectors, filters, or assignment dropdowns.
 */
export const HISTORICAL_INACTIVE_BRANCHES: CanonicalBranch[] = [
  {
    id: 'BBSR02',
    branchId: 'BBSR02',
    code: 'BBSR02',
    name: 'LC SAHEEDNAGAR (Archived)',
    address: 'A/42, Saheed Nagar Main Road, Bhubaneswar, Odisha - 751007',
    city: 'Bhubaneswar',
    state: 'Odisha',
    contact: '+91 674 254 2202',
    status: 'Inactive',
    workLocation: 'LC SAHEEDNAGAR Branch (Archived)',
    label: 'LC SAHEEDNAGAR (Archived)',
  },
  {
    id: 'BBSR03',
    branchId: 'BBSR03',
    code: 'BBSR03',
    name: 'LC PATIA (Archived)',
    address: 'Patia Square, Bhubaneswar, Odisha - 751024',
    city: 'Bhubaneswar',
    state: 'Odisha',
    contact: '+91 674 274 3304',
    status: 'Inactive',
    workLocation: 'LC PATIA Branch (Archived)',
    label: 'LC PATIA (Archived)',
  },
  {
    id: 'CUTTACK01',
    branchId: 'CUTTACK01',
    code: 'CUTTACK01',
    name: 'LC CUTTACK (Archived)',
    address: 'Link Road Square, Badambadi, Cuttack, Odisha - 753012',
    city: 'Cuttack',
    state: 'Odisha',
    contact: '+91 671 231 3303',
    status: 'Inactive',
    workLocation: 'LC CUTTACK Regional Branch (Archived)',
    label: 'LC CUTTACK (Archived)',
  },
  {
    id: 'bengaluru',
    branchId: 'bengaluru',
    code: 'BR-BLR',
    name: 'Bengaluru HQ (Archived)',
    address: 'Plot 42, Electronic City Phase 1, Hosur Road, Bengaluru - 560100',
    city: 'Bengaluru',
    state: 'Karnataka',
    contact: '+91 80 4123 8900',
    status: 'Inactive',
    workLocation: 'Bengaluru HQ Campus (Archived)',
    label: 'Bengaluru HQ (Archived)',
  },
  {
    id: 'mumbai',
    branchId: 'mumbai',
    code: 'BR-MUM',
    name: 'Mumbai West (Archived)',
    address: 'Level 8, Technopolis Knowledge Park, Andheri East, Mumbai - 400093',
    city: 'Mumbai',
    state: 'Maharashtra',
    contact: '+91 22 6789 4300',
    status: 'Inactive',
    workLocation: 'Mumbai West Regional Office (Archived)',
    label: 'Mumbai West (Archived)',
  },
  {
    id: 'delhi',
    branchId: 'delhi',
    code: 'BR-DEL',
    name: 'New Delhi NCR (Archived)',
    address: 'Tower B, DLF Cyber City, Phase III, Gurugram, Delhi NCR - 122002',
    city: 'New Delhi',
    state: 'Delhi NCR',
    contact: '+91 124 456 7800',
    status: 'Inactive',
    workLocation: 'New Delhi NCR Metro Hub (Archived)',
    label: 'New Delhi NCR (Archived)',
  },
  {
    id: 'hyderabad',
    branchId: 'hyderabad',
    code: 'BR-HYD',
    name: 'Hyderabad Hitec (Archived)',
    address: 'Mindspace Cyberabad, Survey No. 64, Madhapur, Hyderabad - 500081',
    city: 'Hyderabad',
    state: 'Telangana',
    contact: '+91 40 6654 3200',
    status: 'Inactive',
    workLocation: 'Hyderabad Hitec Lab & Hub (Archived)',
    label: 'Hyderabad Hitec (Archived)',
  },
  {
    id: 'chennai',
    branchId: 'chennai',
    code: 'BR-CHN',
    name: 'Chennai Tech Park (Archived)',
    address: 'Module 402, TIDEL Park, Rajiv Gandhi Salai, Taramani, Chennai - 600113',
    city: 'Chennai',
    state: 'Tamil Nadu',
    contact: '+91 44 2254 9100',
    status: 'Inactive',
    workLocation: 'Chennai Industrial Hub (Archived)',
    label: 'Chennai Tech Park (Archived)',
  },
];

let dynamicBranchesRegistry: CanonicalBranch[] = [
  ...CANONICAL_BRANCHES,
  ...HISTORICAL_INACTIVE_BRANCHES,
];

/**
 * Normalizes any persisted Branch Master list to guarantee:
 * - Exactly the 3 canonical active branches are `Active` (no duplicate names/IDs)
 * - Any old/demo/test branches are preserved with `status: 'Inactive'` so historical records remain readable
 */
export function normalizeBranchRegistryToCanonicalThree(
  storedBranches?: CanonicalBranch[] | null
): CanonicalBranch[] {
  const canonicalById = new Map<string, CanonicalBranch>(
    CANONICAL_BRANCHES.map((b) => [b.id.toLowerCase(), b])
  );
  const canonicalByName = new Map<string, CanonicalBranch>(
    CANONICAL_BRANCHES.map((b) => [b.name.trim().toLowerCase(), b])
  );

  // Build the 3 active canonical branches, preserving any custom non-empty contact/manager edits from storage
  const activeThree: CanonicalBranch[] = CANONICAL_BRANCHES.map((canonical) => {
    const existing = (storedBranches || []).find(
      (b) =>
        b.id?.toLowerCase() === canonical.id.toLowerCase() ||
        b.branchId?.toLowerCase() === canonical.id.toLowerCase() ||
        b.name?.trim().toLowerCase() === canonical.name.toLowerCase()
    );
    return {
      ...canonical,
      address: existing?.address || canonical.address,
      contact: existing?.contact || canonical.contact,
      managerId: existing?.managerId || canonical.managerId,
      managerName: existing?.managerName || canonical.managerName,
      id: canonical.id,
      branchId: canonical.id,
      code: canonical.code,
      name: canonical.name,
      label: canonical.name,
      status: 'Active',
    };
  });

  // Collect deactivated historical branches without duplicates
  const inactiveMap = new Map<string, CanonicalBranch>();
  HISTORICAL_INACTIVE_BRANCHES.forEach((hb) => {
    inactiveMap.set(hb.id.toLowerCase(), { ...hb, status: 'Inactive' });
  });

  (storedBranches || []).forEach((b) => {
    const idKey = (b.id || b.branchId || '').trim().toLowerCase();
    const nameKey = (b.name || '').trim().toLowerCase();
    if (!idKey) return;
    if (canonicalById.has(idKey) || canonicalByName.has(nameKey)) return;
    if (!inactiveMap.has(idKey)) {
      inactiveMap.set(idKey, {
        ...b,
        id: b.id || (b.branchId as BranchLocation),
        branchId: (b.branchId || b.id) as BranchLocation,
        status: 'Inactive',
      });
    }
  });

  return [...activeThree, ...Array.from(inactiveMap.values())];
}

export function setCanonicalBranchesRegistry(branches: CanonicalBranch[]): void {
  if (Array.isArray(branches) && branches.length > 0) {
    dynamicBranchesRegistry = branches.map((b) => ({
      ...b,
      id: b.id || (b.branchId as BranchLocation),
      branchId: (b.branchId || b.id) as BranchLocation,
    }));
  }
}

export function getCanonicalBranches(): CanonicalBranch[] {
  return dynamicBranchesRegistry;
}

export function getActiveCanonicalBranches(branches?: CanonicalBranch[]): CanonicalBranch[] {
  const source =
    branches && branches.length > 0 ? branches : dynamicBranchesRegistry;
  const active = source.filter((b) => b.status === 'Active');
  return active.length > 0 ? active : CANONICAL_BRANCHES;
}

export function isCanonicalActiveBranchId(
  branchId?: BranchLocation | string | null,
  branches?: CanonicalBranch[]
): boolean {
  if (!branchId || branchId === 'all') return false;
  const lower = String(branchId).trim().toLowerCase();
  return getActiveCanonicalBranches(branches).some(
    (b) =>
      b.id.toLowerCase() === lower ||
      (b.branchId && b.branchId.toLowerCase() === lower) ||
      b.code.toLowerCase() === lower
  );
}

export function getBranchById(branchId?: BranchLocation | string | null): CanonicalBranch | undefined {
  if (!branchId) return undefined;
  const trimmed = String(branchId).trim();
  const lower = trimmed.toLowerCase();
  const match = (b: CanonicalBranch) =>
    b.id === trimmed ||
    b.branchId === trimmed ||
    b.id.toLowerCase() === lower ||
    b.code.toLowerCase() === lower;

  return (
    dynamicBranchesRegistry.find(match) ||
    CANONICAL_BRANCHES.find(match) ||
    HISTORICAL_INACTIVE_BRANCHES.find(match)
  );
}

export function getBranchNameById(
  branchId?: BranchLocation | string | null,
  fallback = 'Not Assigned'
): string {
  if (!branchId) return fallback;
  if (String(branchId).trim().toLowerCase() === 'all') return 'All Branches';
  const found = getBranchById(branchId);
  return found ? found.name : fallback;
}

export function getBranchAddressById(
  branchId?: BranchLocation | string | null,
  fallback = 'Corporate Office, ZKC INDIA Pvt. Ltd.'
): string {
  const found = getBranchById(branchId);
  if (!found) return fallback;
  return found.address || `${found.name}, ${found.city}, ${found.state}`;
}

export function resolveBranchIdFromName(branchName?: string | null): BranchLocation | undefined {
  if (!branchName) return undefined;
  const lower = branchName.trim().toLowerCase();
  if (!lower || lower === 'not assigned' || lower === 'unassigned') return undefined;

  // Prefer active branches first
  const activeList = getActiveCanonicalBranches();
  const allList = dynamicBranchesRegistry.length > 0 ? dynamicBranchesRegistry : CANONICAL_BRANCHES;

  const exactMatch = (list: CanonicalBranch[]) =>
    list.find(
      (b) =>
        b.id.toLowerCase() === lower ||
        (b.branchId && b.branchId.toLowerCase() === lower) ||
        b.code.toLowerCase() === lower ||
        b.name.toLowerCase() === lower ||
        b.label.toLowerCase() === lower
    );

  const byActiveExact = exactMatch(activeList);
  if (byActiveExact) return byActiveExact.id;

  // Explicit canonical name aliases
  if (lower.includes('jaidev vihar') || lower.includes('lcjdv')) return 'LCJDV01';
  if (lower.includes('zumia')) return 'ZHBN01';
  if (lower.includes('bapuji') || lower.includes('bbsr01')) return 'BBSR01';

  const byAllExact = exactMatch(allList);
  if (byAllExact) return byAllExact.id;

  const byHistoricalExact = exactMatch(HISTORICAL_INACTIVE_BRANCHES);
  if (byHistoricalExact) return byHistoricalExact.id;

  const byPartialActive = activeList.find(
    (b) =>
      lower.includes(b.id.toLowerCase()) ||
      lower.includes(b.name.toLowerCase()) ||
      b.name.toLowerCase().includes(lower)
  );
  if (byPartialActive) return byPartialActive.id;

  const byHistoricalPartial = HISTORICAL_INACTIVE_BRANCHES.find(
    (b) =>
      lower.includes(b.id.toLowerCase()) ||
      lower.includes(b.name.replace(/\s*\(archived\)/i, '').toLowerCase())
  );
  return byHistoricalPartial?.id;
}
