import {
  CalibrationStatus,
  GPSEmployeeStatus,
  ProjectRecord,
  SiteLocation,
} from '../types/fieldOperations';
import {
  AssetRecord,
  ElectricalTool,
  Employee,
  ProjectTask,
  SiteVisit,
  UserRole,
} from '../types/hrms';

/**
 * Haversine distance in meters between two lat/lng coordinates.
 */
export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function checkGeofence(
  lat: number,
  lng: number,
  site: SiteLocation
): { inside: boolean; distanceMeters: number } {
  const distanceMeters = calculateDistanceMeters(lat, lng, site.lat, site.lng);
  return {
    inside: site.activeGeofence && distanceMeters <= site.geofenceRadiusMeters,
    distanceMeters,
  };
}

/**
 * Computes calibration status & alert severity based on nextCalibrationDate / calibrationExpiry and tool state.
 */
export function computeCalibrationAlert(
  tool: ElectricalTool,
  referenceDate: string = new Date().toISOString().split('T')[0]
): {
  status: CalibrationStatus;
  alertLevel: 'none' | 'due_soon' | 'due_today' | 'overdue' | 'maintenance';
  daysRemaining: number | null;
  label: string;
} {
  if (tool.status === 'Out of Service' || tool.condition === 'Out of Service') {
    return { status: 'Out of Service', alertLevel: 'maintenance', daysRemaining: null, label: 'Out of Service' };
  }
  if (tool.status === 'Under Maintenance' || tool.status === 'In Calibration') {
    return { status: 'Under Maintenance', alertLevel: 'maintenance', daysRemaining: null, label: 'Under Maintenance' };
  }
  if (!tool.calibrationExpiry) {
    return { status: tool.calibrationStatus || 'Calibrated', alertLevel: 'none', daysRemaining: null, label: 'No Expiry Logged' };
  }

  const ref = new Date(`${referenceDate}T00:00:00`).getTime();
  const exp = new Date(`${tool.calibrationExpiry}T00:00:00`).getTime();
  const daysRemaining = Math.round((exp - ref) / (1000 * 60 * 60 * 24));

  if (daysRemaining < 0) {
    return {
      status: 'Calibration Overdue',
      alertLevel: 'overdue',
      daysRemaining,
      label: `Overdue by ${Math.abs(daysRemaining)}d`,
    };
  }
  if (daysRemaining === 0) {
    return {
      status: 'Calibration Due',
      alertLevel: 'due_today',
      daysRemaining: 0,
      label: 'Due Today',
    };
  }
  if (daysRemaining <= 30) {
    return {
      status: 'Calibration Due',
      alertLevel: 'due_soon',
      daysRemaining,
      label: `Due in ${daysRemaining}d`,
    };
  }
  return {
    status: 'Calibrated',
    alertLevel: 'none',
    daysRemaining,
    label: `Valid (${daysRemaining}d left)`,
  };
}

export function isTaskOverdue(
  task: ProjectTask,
  referenceDate: string = new Date().toISOString().split('T')[0]
): boolean {
  if (task.status === 'Completed') return false;
  if (task.status === 'Overdue') return true;
  return Boolean(task.dueDate && task.dueDate < referenceDate);
}

export function getNormalizedTaskStatus(
  task: ProjectTask,
  referenceDate: string = new Date().toISOString().split('T')[0]
): 'Not Started' | 'In Progress' | 'Blocked' | 'Completed' | 'Overdue' {
  if (task.status === 'Completed') return 'Completed';
  if (task.status === 'Blocked') return 'Blocked';
  if (isTaskOverdue(task, referenceDate)) return 'Overdue';
  if (task.status === 'Backlog' || task.status === 'Not Started') return 'Not Started';
  return 'In Progress';
}

export function computeProjectProgress(
  project: ProjectRecord,
  tasks: ProjectTask[]
): number {
  const projectTasks = tasks.filter(
    (t) => t.projectId === project.id || t.project.toLowerCase() === project.name.toLowerCase()
  );
  const completedTasks = projectTasks.filter((t) => t.status === 'Completed').length;
  const inProgressTasks = projectTasks.filter(
    (t) => t.status === 'In Progress' || t.status === 'Review'
  ).length;

  const taskPct =
    projectTasks.length > 0
      ? ((completedTasks + inProgressTasks * 0.45) / projectTasks.length) * 100
      : 0;

  const milestones = project.milestones || [];
  const milestonePct =
    milestones.length > 0
      ? milestones.reduce((sum, m) => sum + (m.completionPercentage || 0), 0) / milestones.length
      : 0;

  if (projectTasks.length > 0 && milestones.length > 0) {
    return Math.round(taskPct * 0.65 + milestonePct * 0.35);
  }
  if (projectTasks.length > 0) return Math.round(taskPct);
  if (milestones.length > 0) return Math.round(milestonePct);
  return project.progressPercentage || 0;
}

export function checkTaskDependenciesMet(
  task: ProjectTask,
  allTasks: ProjectTask[]
): { met: boolean; blockingTasks: ProjectTask[] } {
  const deps = task.dependencies || [];
  if (deps.length === 0) return { met: true, blockingTasks: [] };
  const blockingTasks = deps
    .map((depId) => allTasks.find((t) => t.id === depId))
    .filter((t): t is ProjectTask => Boolean(t && t.status !== 'Completed'));
  return {
    met: blockingTasks.length === 0,
    blockingTasks,
  };
}

/**
 * Interactive parser for business card / site document OCR text.
 * Extracts Name, Company, Designation, Phone, Email, Website, Address cleanly.
 */
export function parseCardOcrText(rawText: string, fileName?: string) {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const emailMatch = rawText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = rawText.match(/(\+?\d[\d\s\-()]{7,16}\d)/);
  const urlMatch = rawText.match(/(https?:\/\/[^\s]+|www\.[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i);

  const designationKeywords =
    /(engineer|manager|director|lead|head|officer|supervisor|technician|specialist|coordinator|executive|vp|ceo|gm)/i;
  const companyKeywords =
    /(ltd|limited|pvt|private|inc|corp|power|electric|solar|infra|energy|systems|solutions|technologies|industries|substation|works)/i;
  const addressKeywords =
    /(road|street|st\.|plot|sector|phase|area|nagar|park|campus|city|mumbai|bengaluru|bangalore|bhubaneswar|delhi|chennai|hyderabad|pin|\d{6})/i;

  let contactPerson = '';
  let designation = '';
  let companyName = '';
  let address = '';

  for (const line of lines) {
    if (emailMatch && line.includes(emailMatch[0])) continue;
    if (urlMatch && line.includes(urlMatch[0])) continue;
    if (phoneMatch && line.includes(phoneMatch[0]) && line.replace(/\D/g, '').length >= 8) continue;

    if (!designation && designationKeywords.test(line)) {
      designation = line;
      continue;
    }
    if (!companyName && companyKeywords.test(line)) {
      companyName = line;
      continue;
    }
    if (!address && addressKeywords.test(line)) {
      address = line;
      continue;
    }
    if (!contactPerson && line.split(' ').length <= 4 && !/\d{4,}/.test(line)) {
      contactPerson = line;
    }
  }

  if (!companyName && lines.length > 0 && lines[0] !== contactPerson) {
    companyName = lines[0];
  }
  if (!contactPerson && lines.length > 1) {
    contactPerson = lines[1];
  }

  return {
    contactPerson: contactPerson || 'Site Contact',
    companyName: companyName || (fileName ? fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ') : 'Client Organization'),
    designation: designation || 'Project Representative',
    phone: phoneMatch ? phoneMatch[1].trim() : '+91 98450 00000',
    email: emailMatch ? emailMatch[0] : 'contact@organization.in',
    website: urlMatch ? urlMatch[0] : 'https://www.organization.in',
    address: address || 'Industrial Estate Site Address',
    cardDetails: lines.join(' | '),
  };
}

export interface FieldOpsPermissions {
  scope: 'all' | 'managed' | 'self';
  canViewAllActivity: boolean;
  canViewGPS: boolean;
  canManageProjects: boolean;
  canEditTasks: boolean;
  canDeleteRecords: boolean;
  canApproveVisitReports: boolean;
  canConfigureGeofences: boolean;
  canManageTools: boolean;
  canManageCalibration: boolean;
  canOverrideCalibration: boolean;
  canManageAssets: boolean;
  canExportReports: boolean;
  canManagePrivacyAudit: boolean;
}

export function getFieldOpsPermissions(role: UserRole): FieldOpsPermissions {
  if (role === 'super_admin' || role === 'managing_director') {
    return {
      scope: 'all',
      canViewAllActivity: true,
      canViewGPS: true,
      canManageProjects: true,
      canEditTasks: true,
      canDeleteRecords: true,
      canApproveVisitReports: true,
      canConfigureGeofences: true,
      canManageTools: true,
      canManageCalibration: true,
      canOverrideCalibration: true,
      canManageAssets: true,
      canExportReports: true,
      canManagePrivacyAudit: true,
    };
  }
  if (role === 'hr_admin' || role === 'project_manager' || role === 'hod') {
    return {
      scope: role === 'hr_admin' ? 'all' : 'managed',
      canViewAllActivity: true,
      canViewGPS: true,
      canManageProjects: role === 'project_manager' || role === 'hod',
      canEditTasks: true,
      canDeleteRecords: role === 'project_manager',
      canApproveVisitReports: true,
      canConfigureGeofences: role === 'project_manager',
      canManageTools: role === 'project_manager' || role === 'hod',
      canManageCalibration: role === 'project_manager' || role === 'hod',
      canOverrideCalibration: role === 'project_manager',
      canManageAssets: true,
      canExportReports: true,
      canManagePrivacyAudit: false,
    };
  }
  if (role === 'team_leader' || role === 'finance_manager' || role === 'hr_executive' || role === 'recruitment_manager') {
    return {
      scope: 'managed',
      canViewAllActivity: false,
      canViewGPS: role === 'team_leader',
      canManageProjects: role === 'team_leader',
      canEditTasks: true,
      canDeleteRecords: false,
      canApproveVisitReports: role === 'team_leader',
      canConfigureGeofences: false,
      canManageTools: role === 'team_leader',
      canManageCalibration: false,
      canOverrideCalibration: false,
      canManageAssets: role === 'finance_manager' || role === 'team_leader',
      canExportReports: true,
      canManagePrivacyAudit: false,
    };
  }
  return {
    scope: 'self',
    canViewAllActivity: false,
    canViewGPS: true, // self only
    canManageProjects: false,
    canEditTasks: true, // own tasks
    canDeleteRecords: false,
    canApproveVisitReports: false,
    canConfigureGeofences: false,
    canManageTools: false,
    canManageCalibration: false,
    canOverrideCalibration: false,
    canManageAssets: false,
    canExportReports: false,
    canManagePrivacyAudit: false,
  };
}

export function getAuthorizedEmployeesForRole(
  role: UserRole,
  employees: Employee[],
  activeEmployeeId: string
): Employee[] {
  const perms = getFieldOpsPermissions(role);
  if (perms.scope === 'all') return employees;
  if (perms.scope === 'self') return employees.filter((e) => e.id === activeEmployeeId);
  const current = employees.find((e) => e.id === activeEmployeeId);
  if (!current) return employees.slice(0, 3);
  return employees.filter(
    (e) =>
      e.id === current.id ||
      e.reportingManager.toLowerCase().includes(current.fullName.toLowerCase()) ||
      e.department === current.department
  );
}

export function computeAssetWarrantyStatus(
  asset: AssetRecord,
  referenceDate: string = new Date().toISOString().split('T')[0]
): 'Valid' | 'Expiring Soon' | 'Expired' | 'N/A' {
  if (!asset.warrantyExpiry) return 'N/A';
  const ref = new Date(`${referenceDate}T00:00:00`).getTime();
  const exp = new Date(`${asset.warrantyExpiry}T00:00:00`).getTime();
  const diffDays = Math.round((exp - ref) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 'Expired';
  if (diffDays <= 45) return 'Expiring Soon';
  return 'Valid';
}

export function mapSiteVisitStatusToGPS(status: SiteVisit['status']): GPSEmployeeStatus {
  if (status === 'En Route') return 'En Route';
  if (status === 'Arrived' || status === 'In Progress' || status === 'Checked In') return 'On Site';
  return 'Working';
}
