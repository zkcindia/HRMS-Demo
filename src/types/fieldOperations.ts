import { BranchLocation } from './hrms';

export type ProjectStatus = 'Planning' | 'Active' | 'On Hold' | 'Completed' | 'Cancelled';
export type ProjectPriority = 'Urgent' | 'High' | 'Medium' | 'Low';

export interface ProjectMilestone {
  id: string;
  name: string;
  dueDate: string;
  status: 'Pending' | 'In Progress' | 'Completed';
  completionPercentage: number;
  responsibleEmployeeId: string;
  responsibleEmployeeName: string;
}

export interface ProjectDocumentItem {
  id: string;
  title: string;
  category:
    | 'Project Document'
    | 'Drawing'
    | 'Site Photo'
    | 'Report'
    | 'Work Order'
    | 'Customer Document'
    | 'Inspection Document';
  projectId: string;
  taskId?: string;
  siteVisitId?: string;
  fileName: string;
  fileUrl: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface ProjectRecord {
  id: string;
  code: string;
  name: string;
  client: string;
  description: string;
  managerId: string;
  managerName: string;
  teamEmployeeIds: string[];
  startDate: string;
  endDate: string;
  budget: number;
  priority: ProjectPriority;
  status: ProjectStatus;
  siteIds: string[];
  milestones: ProjectMilestone[];
  progressPercentage: number;
  createdAt: string;
}

export interface TaskTimerSession {
  id: string;
  startTime: string;
  pauseTime?: string;
  resumeTime?: string;
  endTime?: string;
  durationMinutes: number;
  breakMinutes: number;
}

export interface SiteLocation {
  id: string;
  name: string;
  customerOrganization: string;
  address: string;
  city: string;
  branch: BranchLocation;
  lat: number;
  lng: number;
  geofenceRadiusMeters: number;
  contactPerson: string;
  contactNumber: string;
  activeGeofence: boolean;
  linkedProjectIds: string[];
  createdBy: string;
  createdAt: string;
}

export type SiteVisitType =
  | 'Customer Visit'
  | 'Project Site'
  | 'Inspection'
  | 'Installation'
  | 'Maintenance'
  | 'Survey'
  | 'Government Office'
  | 'Vendor Visit'
  | 'Other';

export type SiteVisitWorkflowStatus =
  | 'Planned'
  | 'Assigned'
  | 'Approved'
  | 'En Route'
  | 'Arrived'
  | 'In Progress'
  | 'Completed'
  | 'Cancelled'
  | 'Rescheduled'
  | 'Scheduled'
  | 'Checked In'
  | 'Reimbursed';

export interface SiteVisitReport {
  visitSummary: string;
  workPerformed: string;
  customerFeedback: string;
  issuesFound: string;
  materialsUsed: string;
  toolsUsedIds: string[];
  assetsUsedIds: string[];
  photos: string[];
  documents: string[];
  gpsVerified: boolean;
  startTime: string;
  endTime: string;
  totalDurationMinutes: number;
  nextAction: string;
  followUpDate: string;
  remarks: string;
  status: 'Draft' | 'Submitted' | 'Approved' | 'Rejected' | 'Correction Requested';
  submittedAt?: string;
  reviewerName?: string;
  reviewedAt?: string;
  reviewRemarks?: string;
}

export type GPSEmployeeStatus =
  | 'Working'
  | 'On Site'
  | 'En Route'
  | 'On Break'
  | 'Official Movement'
  | 'Offline'
  | 'On Leave';

export interface GPSTelemetryRecord {
  employeeId: string;
  status: GPSEmployeeStatus;
  lat: number;
  lng: number;
  locationName: string;
  accuracyMeters: number;
  batteryPct: number;
  speedKmh: number;
  lastUpdate: string;
  isTrackingActive: boolean;
  authorizedForField: boolean;
  currentProjectId?: string;
  currentTaskId?: string;
  currentSiteVisitId?: string;
  checkInStatus: 'Checked In' | 'Not Checked In' | 'On Break' | 'On Leave';
  geofenceState: 'Inside' | 'Outside' | 'N/A';
  activeSiteId?: string;
}

export interface GPSRoutePoint {
  timestamp: string;
  lat: number;
  lng: number;
  label: string;
  speedKmh: number;
  accuracyMeters: number;
  siteId?: string;
}

export interface GPSRouteHistoryEntry {
  id: string;
  employeeId: string;
  employeeName: string;
  date: string;
  startLocation: string;
  endLocation: string;
  distanceKm: number;
  travelDurationMinutes: number;
  visitDurationMinutes: number;
  visitIds: string[];
  stopsCount: number;
  avgAccuracyMeters: number;
  points: GPSRoutePoint[];
}

export interface GeofenceEventLog {
  id: string;
  employeeId: string;
  employeeName: string;
  siteId: string;
  siteName: string;
  visitId?: string;
  eventType: 'Employee Arrived at Site' | 'Employee Left Site';
  entryTime: string;
  exitTime?: string;
  durationMinutes?: number;
  lat: number;
  lng: number;
  accuracyMeters: number;
}

export type WorkActivityType =
  | 'Login'
  | 'Logout'
  | 'Check-In'
  | 'Check-Out'
  | 'Task Started'
  | 'Task Updated'
  | 'Task Completed'
  | 'Site Visit Started'
  | 'Site Visit Arrived'
  | 'Site Visit Completed'
  | 'Card OCR Completed'
  | 'Movement Started'
  | 'Movement Completed'
  | 'Gate Pass Created'
  | 'Gate Pass Approved'
  | 'Gate Pass Rejected'
  | 'Gate Pass Returned'
  | 'Gate Pass Proof Uploaded'
  | 'Gate Pass Updated'
  | 'Gate Pass Return Verified'
  | 'Return Confirmed'
  | 'Gate Pass Completed'
  | 'Admin Return Verified'
  | 'Super Admin Verified'
  | 'HR Verified'
  | 'Verification Issue Raised'
  | 'Verification Issue Resolved'
  | 'Tool Issued'
  | 'Tool Returned'
  | 'Tool Missing'
  | 'Tool Damaged'
  | 'Asset Assigned'
  | 'Asset Returned'
  | 'Project Updated'
  | 'Geofence Entry'
  | 'Geofence Exit'
  | 'Birthday Wish Posted'
  | 'Birthday Card Generated'
  | 'Branch Assigned'
  | 'Branch Changed'
  | 'Role Changed'
  | 'Employee Mapping Updated'
  | 'Department Changed'
  | 'Designation Changed'
  | 'Manager Changed'
  | 'Payroll Mapping Changed'
  | 'Attendance Mapping Changed'
  | 'Leave Mapping Changed'
  | 'Asset Mapping Changed'
  | 'PF Configuration Updated'
  | 'ESI Configuration Updated'
  | 'Provisioning Completed';

export interface WorkActivityLog {
  id: string;
  timestamp: string;
  date: string;
  time: string;
  employeeId: string;
  employeeName: string;
  department: string;
  eventType: WorkActivityType;
  title: string;
  details: string;
  projectId?: string;
  taskId?: string;
  siteId?: string;
  visitId?: string;
  toolId?: string;
  assetId?: string;
  actorName: string;
  actorRole: string;
}

export interface ActivityPrivacyConfig {
  employeeId: string;
  monitoringStatus: 'Work-Hours Active' | 'Field Tracking Active' | 'Paused (Off-Duty)';
  consentStatus: 'Acknowledged' | 'Pending';
  consentTimestamp?: string;
  offDutyBlocking: boolean;
  visibleToManagers: boolean;
}

export type CalibrationStatus =
  | 'Calibrated'
  | 'Calibration Due'
  | 'Calibration Overdue'
  | 'Under Maintenance'
  | 'Out of Service';

export interface CalibrationRecord {
  id: string;
  toolId: string;
  calibrationDate: string;
  nextCalibrationDate: string;
  labName: string;
  certNumber: string;
  traceabilityStandard: string;
  verifiedBy: string;
  remarks: string;
  attachmentName?: string;
  status: CalibrationStatus;
}

export interface ToolCustodyHistory {
  id: string;
  toolId: string;
  toolName: string;
  employeeId: string;
  employeeName: string;
  projectId?: string;
  projectName?: string;
  taskId?: string;
  taskTitle?: string;
  siteId?: string;
  siteName?: string;
  issueDate: string;
  issueTime: string;
  issuedBy: string;
  expectedReturnDate: string;
  returnDate?: string;
  returnTime?: string;
  returnedBy?: string;
  issueCondition: string;
  returnCondition?: string;
  damageReported: boolean;
  remarks?: string;
  photoUrl?: string;
  calibrationOverrideReason?: string;
}

export interface ToolMaintenanceRecord {
  id: string;
  toolId: string;
  toolName: string;
  reportedDate: string;
  issueType: 'Damage' | 'Calibration' | 'Preventive Maintenance' | 'Parts Missing';
  description: string;
  repairCost: number;
  reportedBy: string;
  status: 'Open' | 'In Progress' | 'Completed';
  completedDate?: string;
  photoUrl?: string;
}

export interface AssetAssignmentHistory {
  id: string;
  assetId: string;
  assetName: string;
  employeeId?: string;
  employeeName?: string;
  department?: string;
  projectId?: string;
  projectName?: string;
  siteId?: string;
  siteName?: string;
  assignedDate: string;
  assignedBy: string;
  expectedReturnDate?: string;
  returnDate?: string;
  condition: string;
  remarks?: string;
}

export interface FieldOpsAuditEntry {
  id: string;
  timestamp: string;
  date: string;
  time: string;
  user: string;
  role: string;
  module: 'Projects' | 'Tasks' | 'Sites & Visits' | 'GPS' | 'Activity' | 'Tools Lab' | 'Assets' | 'Reports' | 'Onboarding' | 'Onboarding Provisioning' | 'Probation Tracking';
  action: string;
  entityId: string;
  entityName: string;
  previousValue: string;
  newValue: string;
  reason: string;
}
