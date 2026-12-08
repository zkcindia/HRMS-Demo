import React, { createContext, useContext, useState, useEffect, useMemo, useRef } from 'react';
import { apiRequest, getAccessToken, syncCollectionToServer } from '../api/client';
import {
  UserRole,
  BranchLocation,
  CanonicalBranch,
  BranchChangeAuditEntry,
  RoleChangeHistoryEntry,
  Employee,
  AttendanceRecord,
  LeaveBalance,
  LeaveRequest,
  ElectricalTool,
  ToolGatePass,
  SiteVisit,
  StaffMovementPass,
  GatePassActivityEntry,
  GatePassGpsTrackingStatus,
  GatePassItem,
  GatePassLocationPoint,
  GatePassProofPhoto,
  GatePassPurpose,
  GatePassReturnCondition,
  GatePassToolPhoto,
  HRDocumentType,
  HRDocumentItem,
  HRLetterTemplate,
  PayrollRecord,
  Candidate,
  ProjectTask,
  AssetRecord,
  Announcement,
  Celebration,
  BirthdayTemplate,
  BirthdayCardHistoryRecord,
  BirthdayWish,
  CalendarFocusTarget,
  CompanyCalendarEvent,
  HelpdeskTicket,
  ResignationExit,
  ToastNotification,
  WorkflowTierApproval,
  LearningProgram,
  EmployeeOnboardingProgress,
  LMSCourse,
  LMSTrainingSession,
  LMSQuizResultRecord,
  LMSTrainer,
  FinalChecklistItem,
  OnboardingStageKey,
  OnboardingAuditEntry,
  EmployeeOnboardingMetadata,
  EmployeeProvisioningRecord,
  ProvisioningApplicationAccess,
  ProvisioningAssetType,
  ProvisionedAssetAllocation,
  ProvisionedAssetCondition,
  ProvisionedAssetSpecifications,
  ProvisionedAssetStatus,
  ProvisioningAuditAction,
  ProvisioningAuditEntry,
  ProvisioningChecklistKey,
  DocumentCategory,
  VaultDocumentRecord,
  DocumentFieldConfig,
  DocumentAuditEntry,
  DocumentVersion,
  DocumentStatus,
  ProbationRecord,
  ProbationStatus,
  ProbationTrainingAssignment,
  ProbationTrainingStatus,
  ProbationFeedbackRecord,
  ProbationConfirmationForm,
  ProbationMilestone,
  ProbationExtensionEntry,
  ProbationAuditEntry,
  BankAccountType,
  PaymentMode,
  SalaryPaymentMethod,
  BankVerificationStatus,
  SalaryRevisionType,
  SalaryRevisionStatus,
  CompensationSnapshot,
  SalaryRevisionRecord,
  PayrollAdjustmentCategory,
  PayrollAdjustmentType,
  PayrollAdjustmentStatus,
  PayrollAdjustment,
  SalaryPaymentStatus,
  SalaryPaymentRecord,
  PaymentBatch,
  PaymentBatchStatus,
  BankPaymentFileFormat,
  CompanyBankAccount,
  PayrollRun,
  PayrollRunStatus,
  PayrollAuditAction,
  PayrollAuditEntry,
  AllowanceRule,
  EmployeeExpenseRecord,
  EmployeeLoanRecord,
  DepartmentMasterItem,
  DesignationMasterItem,
  EmployeeMappingRecord,
  EmployeeMappingUpdatePayload,
  EmployeeMappingHistoryEntry,
  EmployeeMappingFocusTarget,
  MappingChangeCategory,
  PendingEffectiveMappingChange,
  StatutoryPayrollConfig,
  CompanySalaryPolicy,
} from '../types/hrms';
import {
  DEFAULT_COMPANY_SALARY_POLICY,
  DEFAULT_STATUTORY_CONFIG,
  computeEmployeePayrollRecord,
  formatBankAccountMasked,
  getCurrentPayrollMonthLabel,
  isPayrollRecordFinalized,
  maskAccountNumber,
  parsePayrollMonthRange,
  resolveEffectiveBranchForMonth,
  resolveSalaryPaymentMethod,
  validatePayrollRecordsForRun,
  validateSalaryStructure,
} from '../utils/payrollEngine';
import { generatePaymentBatchId } from '../utils/bankPaymentService';
import {
  computeAssetProvisioningSummary,
  ensureBasicChecklist,
  isPhysicalAssetType,
  mapProvisionedConditionToAssetCondition,
  mapProvisioningTypeToAssetCategory,
} from '../utils/assetProvisioningEngine';
import {
  CANONICAL_BRANCHES,
  DEFAULT_PRIMARY_BRANCH_ID,
  getActiveCanonicalBranches,
  getBranchAddressById,
  getBranchById,
  getBranchNameById,
  isCanonicalActiveBranchId,
  normalizeBranchRegistryToCanonicalThree,
  resolveBranchIdFromName,
  setCanonicalBranchesRegistry,
} from '../utils/branchMaster';
import {
  buildBirthdayEventId,
  formatBirthdayMonthDay,
  isBirthdayToday,
} from '../utils/birthdayHelpers';
import {
  BIRTHDAY_CARDS_HISTORY_STORAGE_KEY,
  BIRTHDAY_TEMPLATES_STORAGE_KEY,
  buildDefaultBirthdayTemplates,
  getDefaultBirthdayTemplate,
  renderBirthdayMessage,
  resolveEmployeeBirthdayContext,
} from '../utils/birthdayTemplateEngine';
import {
  CANONICAL_ATTENDANCE_GROUPS,
  CANONICAL_COST_CENTERS,
  CANONICAL_HOLIDAY_CALENDARS,
  CANONICAL_LEAVE_POLICY_BUNDLES,
  CANONICAL_PAYROLL_GROUPS,
  EMPLOYEE_MAPPINGS_STORAGE_KEY,
  EMPLOYEE_MAPPING_HISTORY_STORAGE_KEY,
  buildDepartmentMaster,
  buildDesignationMaster,
  deriveInitialEmployeeMapping,
  getDefaultHolidayCalendarForBranch,
  getDefaultWorkLocationForBranch,
  getMasterDisplayHelpers,
  resolveDepartmentByIdOrName,
  resolveDesignationByIdOrName,
  subtractOneDayIso,
  validateEmployeeMappingUpdate,
} from '../utils/employeeMappingEngine';
import {
  initialLearningPrograms,
  initialLMSCourses,
  initialLMSTrainers,
  initialLMSTrainingSessions,
  initialOnboardingProgressList,
  defaultFinalChecklistTemplate,
  defaultInductionChecklistTemplate,
  buildInitialProvisioningRecord,
  initialProvisioningRecords,
} from '../data/learningProgramsData';
import {
  initialDocumentCategories,
  initialVaultDocuments,
  MANDATORY_ONBOARDING_DOC_IDS,
  MANDATORY_ONBOARDING_MISSING_MESSAGE,
  isOnboardingDocumentSatisfied,
  normalizeDocumentCategories,
} from '../data/vaultDocumentsData';
import {
  PerformanceCycle,
  EmployeeGoal,
  KPITemplate,
  EmployeeQuarterlyReview,
  EmployeeAnnualAppraisal,
  Feedback360Request,
  PerformancePIP,
  PromotionRecommendation,
  PerformanceAuditLog,
  PerformanceNotification,
} from '../types/performance';
import {
  initialPerformanceCycles,
  initialKPITemplates,
  initialEmployeeGoals,
  initialQuarterlyReviews,
  initialAnnualAppraisals,
  initial360Requests,
  initialPIPs,
  initialPromotions,
  initialPerformanceAuditLogs,
  initialPerformanceNotifications,
} from '../data/performanceData';
import {
  ShiftDefinition,
  ShiftAssignmentHistory,
  HolidayItem,
  AttendanceCorrectionRequest,
  LeavePolicyConfig,
  KioskDevice,
  TimeAttendanceAuditEntry,
  TimeAttendanceNotification,
  AttendanceTimelineEvent,
  AttendanceRulesConfig,
} from '../types/attendance';
import { useAuth } from './AuthContext';
import { deleteDocumentBlobFromIndexedDb } from '../utils/documentBlobStore';
import {
  initialShifts,
  initialShiftAssignments,
  initialHolidays,
  initialLeavePolicies,
  initialAttendanceCorrections,
  initialKioskDevices,
  initialTimeAttendanceAudits,
  initialTimeAttendanceNotifications,
} from '../data/timeAttendanceData';
import {
  ATTENDANCE_RULES_STORAGE_KEY,
  DEFAULT_ATTENDANCE_RULES,
  PunchActionType,
  calculateAttendanceDeductionsForEmployee,
  calculateAttendanceMetrics,
  calculateHaversineDistanceMeters,
  calculateLeaveDaysBreakdown,
  enumerateDatesBetween,
  formatCurrentSystemTime12h,
  getApplicableShift,
  getHolidayForDate,
  isBranchVisitPurpose,
  isGpsRequiredForPurpose,
  isWeeklyOffDate,
  mergeAttendanceRulesWithDefaults,
  normalizeLegacyGatePass,
  parseTimeToMinutes,
  resolveGatePassApprover,
  validatePunchAction,
} from '../utils/attendanceEngine';
import {
  buildDefaultVideosForTraining,
  computeAttendanceEvaluation,
  computeProbationLmsSummary,
  computeTrainingCourseStats,
} from '../utils/probationEngine';
import {
  ActivityPrivacyConfig,
  AssetAssignmentHistory,
  CalibrationRecord,
  FieldOpsAuditEntry,
  GeofenceEventLog,
  GPSRouteHistoryEntry,
  GPSTelemetryRecord,
  ProjectDocumentItem,
  ProjectMilestone,
  ProjectRecord,
  SiteLocation,
  SiteVisitReport,
  ToolCustodyHistory,
  ToolMaintenanceRecord,
  WorkActivityLog,
  WorkActivityType,
} from '../types/fieldOperations';
import {
  additionalInitialSiteVisits,
  additionalInitialTasks,
  enrichedTasksOverlay,
  enrichedToolsOverlay,
  initialAssetAssignmentHistory,
  initialCalibrationRecords,
  initialFieldOpsAudits,
  initialGeofenceEvents,
  initialGpsRouteHistory,
  initialGpsTelemetry,
  initialPrivacyConfigs,
  initialProjectDocuments,
  initialProjects,
  initialSites,
  initialToolCustodyHistory,
  initialToolMaintenanceRecords,
  initialWorkActivities,
} from '../data/fieldOperationsData';
import {
  calculateDistanceMeters,
  checkGeofence,
  checkTaskDependenciesMet,
  computeCalibrationAlert,
  computeProjectProgress,
  mapSiteVisitStatusToGPS,
} from '../utils/fieldOperationsEngine';
import { getRegisteredFaceMap, saveRegisteredFaceTemplate } from '../utils/faceVerification';
import { emitHrmsNotification } from '../utils/notificationBus';
import {
  AllRolesPermissionState,
  DataScope,
  PermissionAction,
  RbacRoleId,
  RoleModulePermissions,
  buildDefaultAllRolesPermissions,
  buildDefaultPermissionsForRole,
  checkRolePermission,
  getRoleDataScope,
  getScopedEmployees,
  loadPersistedRolePermissions,
  resolveRbacRoleKey,
  savePersistedRolePermissions,
} from '../utils/rbacPermissions';
import {
  canActorChangeEmployeeRole,
  formatRoleEffectiveDate,
  getRoleGroupKey,
  isValidUserRole,
  mapUserRoleToRoleLabel,
  normalizeToUserRole,
  resolveCanonicalEmployeeRole,
  saveEmployeeRoleOverride,
} from '../utils/rbacConfig';

import {
  initialEmployees,
  initialAttendanceRecords,
  initialLeaveBalances,
  initialLeaveRequests,
  initialElectricalTools,
  initialToolGatePasses,
  initialSiteVisits,
  initialStaffMovements,
  initialHRDocumentTypes,
  initialHRDocuments,
  initialHRLetterTemplates,
  initialPayrollRecords,
  initialCandidates,
  initialProjectTasks,
  initialAssets,
  initialAnnouncements,
  initialCelebrations,
  initialHelpdeskTickets,
  initialResignations,
} from '../data/mockData';

interface HRMSContextType {
  activeRole: UserRole;
  setActiveRole: (role: UserRole, silent?: boolean) => void;
  themeMode: 'day' | 'night';
  setThemeMode: (mode: 'day' | 'night') => void;
  toggleThemeMode: () => void;
  branches: CanonicalBranch[];
  addBranch: (branch: Omit<CanonicalBranch, 'label'> & { label?: string }) => CanonicalBranch;
  updateBranch: (branchId: BranchLocation, updates: Partial<CanonicalBranch>) => void;
  activeBranch: BranchLocation | 'all';
  setActiveBranch: (branch: BranchLocation | 'all') => void;
  activeModule: string;
  setActiveModule: (moduleId: string) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebar: () => void;
  expandedSections: Record<string, boolean>;
  toggleSection: (sectionId: string) => void;

  // Modals & Drawers
  selectedEmployeeForDossier: Employee | null;
  openDossier: (employee: Employee) => void;
  closeDossier: () => void;
  isSelfiePunchOpen: boolean;
  setIsSelfiePunchOpen: (open: boolean) => void;
  isExportManagerOpen: boolean;
  setIsExportManagerOpen: (open: boolean) => void;
  commandSearchOpen: boolean;
  setCommandSearchOpen: (open: boolean) => void;
  notificationsDrawerOpen: boolean;
  setNotificationsDrawerOpen: (open: boolean) => void;

  // Data Entities
  employees: Employee[];
  attendance: AttendanceRecord[];
  leaveBalances: Record<string, LeaveBalance>;
  leaveRequests: LeaveRequest[];
  electricalTools: ElectricalTool[];
  toolGatePasses: ToolGatePass[];
  siteVisits: SiteVisit[];
  staffMovements: StaffMovementPass[];
  hrDocumentTypes: HRDocumentType[];
  hrDocuments: HRDocumentItem[];
  hrLetterTemplates: HRLetterTemplate[];
  payroll: PayrollRecord[];
  payrollRuns: PayrollRun[];
  companyBankAccounts: CompanyBankAccount[];
  payrollAuditLogs: PayrollAuditEntry[];
  salaryRevisions: SalaryRevisionRecord[];
  payrollAdjustments: PayrollAdjustment[];
  salaryPayments: SalaryPaymentRecord[];
  paymentBatches: PaymentBatch[];
  allowanceRules: AllowanceRule[];
  employeeExpenses: EmployeeExpenseRecord[];
  employeeLoans: EmployeeLoanRecord[];
  candidates: Candidate[];
  tasks: ProjectTask[];
  assets: AssetRecord[];
  announcements: Announcement[];
  learningPrograms: LearningProgram[];
  onboardingProgressList: EmployeeOnboardingProgress[];
  probationRecords: ProbationRecord[];
  provisioningRecords: EmployeeProvisioningRecord[];
  lmsCourses: LMSCourse[];
  lmsTrainers: LMSTrainer[];
  lmsTrainingSessions: LMSTrainingSession[];
  lmsQuizResults: LMSQuizResultRecord[];
  documentCategories: DocumentCategory[];
  vaultDocuments: VaultDocumentRecord[];
  celebrations: Celebration[];
  birthdayTemplates: BirthdayTemplate[];
  birthdayCardHistory: BirthdayCardHistoryRecord[];
  birthdayWishes: BirthdayWish[];
  calendarFocusTarget: CalendarFocusTarget | null;
  setCalendarFocusTarget: (target: CalendarFocusTarget | null) => void;
  createBirthdayTemplate: (
    payload: Omit<BirthdayTemplate, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'updatedBy'>,
    actorName?: string
  ) => BirthdayTemplate;
  updateBirthdayTemplate: (
    templateId: string,
    updates: Partial<Omit<BirthdayTemplate, 'id' | 'createdAt' | 'createdBy'>>,
    actorName?: string
  ) => BirthdayTemplate | null;
  deleteBirthdayTemplate: (templateId: string, actorName?: string) => boolean;
  setDefaultBirthdayTemplate: (templateId: string, actorName?: string) => boolean;
  generateBirthdayCardForEvent: (payload: {
    employeeId: string;
    year?: number;
    templateId?: string;
    generatedBy?: string;
    source?: 'Automatic' | 'Manual';
    forceRegenerate?: boolean;
  }) => BirthdayCardHistoryRecord | null;
  addBirthdayWish: (payload: {
    birthdayEmployeeId: string;
    message: string;
    senderEmployeeId: string;
    senderName: string;
    senderDepartment?: string;
    senderDesignation?: string;
    senderAvatarUrl?: string;
    templateId?: string;
    templateName?: string;
    year?: number;
  }) => { success: boolean; wish?: BirthdayWish; error?: string };
  deleteBirthdayWish: (wishId: string, actorName?: string) => boolean;
  companyEvents: CompanyCalendarEvent[];
  createCompanyEvent: (
    eventData: Omit<CompanyCalendarEvent, 'id' | 'createdAt' | 'eventType'>
  ) => CompanyCalendarEvent;
  deleteCompanyEvent: (eventId: string) => void;
  // Employee Mapping (Single Source of Truth linked via canonical Employee.id)
  departmentMaster: DepartmentMasterItem[];
  designationMaster: DesignationMasterItem[];
  employeeMappings: Record<string, EmployeeMappingRecord>;
  employeeMappingHistory: EmployeeMappingHistoryEntry[];
  employeeMappingFocusTarget: EmployeeMappingFocusTarget | null;
  setEmployeeMappingFocusTarget: (target: EmployeeMappingFocusTarget | null) => void;
  openEmployeeMappingFor: (target: EmployeeMappingFocusTarget) => void;
  saveEmployeeMapping: (
    employeeId: string,
    updates: Partial<EmployeeMappingUpdatePayload>,
    options?: {
      effectiveFrom?: string;
      reason?: string;
      actorName?: string;
      section?: MappingChangeCategory;
      silent?: boolean;
      validateStatutoryDetails?: boolean;
    }
  ) => { success: boolean; error?: string; scheduled?: boolean };
  bulkUpdateEmployeeMappings: (
    employeeIds: string[],
    updates: Partial<EmployeeMappingUpdatePayload>,
    options: {
      effectiveFrom: string;
      reason: string;
      actorName?: string;
    }
  ) => { success: boolean; updatedCount: number; scheduledCount: number; errors: string[] };
  importEmployeeMappingsBatch: (
    rows: Array<{ employeeId: string; updates: Partial<EmployeeMappingUpdatePayload> }>,
    options?: {
      effectiveFrom?: string;
      reason?: string;
      actorName?: string;
    }
  ) => { success: boolean; updatedCount: number; errors: string[] };
  logEmployeeAssetMappingChange: (
    employeeId: string,
    actionLabel: string,
    prevVal: string,
    newVal: string,
    reason?: string
  ) => void;
  helpdeskTickets: HelpdeskTicket[];
  resignations: ResignationExit[];
  defaultRatePerKm: number;
  setDefaultRatePerKm: (rate: number) => void;
  statutoryPayrollConfig: StatutoryPayrollConfig;
  updateStatutoryPayrollConfig: (updates: Partial<StatutoryPayrollConfig>) => void;

  // Toasts
  toasts: ToastNotification[];
  showToast: (type: 'success' | 'error' | 'info' | 'warning', message: string, title?: string) => void;
  dismissToast: (id: string) => void;

  // RBAC Per-Role Permissions & Data Scope
  rolePermissions: AllRolesPermissionState;
  updateRolePermissions: (roleId: RbacRoleId, modules: RoleModulePermissions) => void;
  resetRolePermissions: (roleId?: RbacRoleId) => void;
  hasPermission: (moduleId: string, action?: PermissionAction, roleOverride?: UserRole) => boolean;
  currentDataScope: DataScope;
  getActorDisplayName: () => string;

  // Operational Actions
  addEmployee: (employee: Omit<Employee, 'id'>) => Employee | null;
  updateEmployee: (id: string, updates: Partial<Employee>) => void;
  deleteEmployee: (id: string) => void;
  recordPunch: (
    employeeId: string,
    method: 'web' | 'kiosk' | 'geo' | 'selfie',
    options?: {
      selfieUrl?: string;
      biometricScore?: number;
      location?: string;
      status?: 'present' | 'absent' | 'late' | 'half_day';
      regularizationReason?: string;
    }
  ) => AttendanceRecord;
  performAttendanceAction: (
    employeeId: string,
    action: PunchActionType,
    options?: {
      date?: string;
      time?: string;
      method?: AttendanceRecord['method'];
      kioskDeviceId?: string;
      pin?: string;
      selfieUrl?: string;
      biometricScore?: number;
      location?: string;
      authorizedOverride?: boolean;
      overrideReason?: string;
      workMode?: 'present' | 'work_from_home' | 'field_duty';
    }
  ) => {
    success: boolean;
    record?: AttendanceRecord;
    error?: string;
    warning?: string;
    requiresOverride?: boolean;
  };
  submitAttendanceCorrection: (
    req: Omit<AttendanceCorrectionRequest, 'id' | 'status' | 'requestedDate' | 'previousSnapshot'>
  ) => AttendanceCorrectionRequest;
  approveAttendanceCorrection: (id: string, remarks?: string) => void;
  rejectAttendanceCorrection: (id: string, remarks?: string) => void;
  adminOverrideAttendance: (payload: {
    employeeId: string;
    date: string;
    punchIn?: string;
    punchOut?: string;
    status: AttendanceRecord['status'];
    reason: string;
  }) => void;
  submitLeaveRequest: (
    req: Omit<LeaveRequest, 'id' | 'status' | 'currentTier' | 'approvalTiers' | 'appliedDate'>
  ) => void;
  approveLeaveDirect: (id: string, comments?: string) => void;
  rejectLeaveDirect: (id: string, comments?: string) => void;
  cancelLeaveRequest: (id: string, reason?: string) => void;
  updateLeavePolicy: (id: string, updates: Partial<LeavePolicyConfig>) => void;
  advanceWorkflowTier: (
    entityType: 'leave' | 'gate_pass' | 'staff_movement',
    id: string,
    action: 'approve' | 'reject' | 'clarify',
    comments?: string,
    signature?: string
  ) => void;
  checkoutTool: (toolId: string, employeeId: string, employeeName: string, expectedReturnDate: string) => void;
  returnTool: (
    toolId: string,
    condition: ElectricalTool['condition'],
    remarks?: string,
    damageCost?: number,
    signature?: string,
    photoUrl?: string
  ) => void;
  createToolGatePass: (pass: Omit<ToolGatePass, 'id' | 'passNumber' | 'createdDate'>) => ToolGatePass;
  addSiteVisit: (visit: Omit<SiteVisit, 'id'>) => SiteVisit;
  createStaffMovement: (
    movement: Omit<
      StaffMovementPass,
      'id' | 'passNumber' | 'status' | 'currentTier' | 'approvalTiers' | 'departureTime' | 'outTimeMode' | 'itemsTaken'
    > & {
      status?: StaffMovementPass['status'];
      departureTime?: string;
      outTimeMode?: 'AUTOMATIC' | 'MANUAL';
      itemsTaken?: GatePassItem[];
    }
  ) => StaffMovementPass | null;
  approveMovementDirect: (
    id: string,
    remarks?: string,
    proofPhoto?: GatePassProofPhoto,
    actorOverride?: { employeeId?: string; name?: string }
  ) => boolean;
  rejectMovementDirect: (
    id: string,
    remarks?: string,
    actorOverride?: { employeeId?: string; name?: string }
  ) => boolean;
  cancelMovement: (
    id: string,
    remarks?: string,
    actorOverride?: { employeeId?: string; name?: string }
  ) => void;
  startMovementOut: (
    id: string,
    outTime?: string,
    actorOverride?: { employeeId?: string; name?: string },
    gpsOutPayload?: {
      latitude: number;
      longitude: number;
      accuracy: number;
      timestamp?: string;
    }
  ) => boolean;
  recordGatePassLocationPoint: (payload: {
    gatePassId: string;
    latitude: number;
    longitude: number;
    accuracy: number;
    timestamp?: string;
    forceRecord?: boolean;
  }) => boolean;
  updateGatePassGpsStatus: (
    gatePassId: string,
    status: GatePassGpsTrackingStatus,
    details?: string
  ) => void;
  initiateMovementReturn: (
    id: string,
    actorOverride?: { employeeId?: string; name?: string }
  ) => boolean;
  confirmMovementReturnVerification: (payload: {
    gatePassId: string;
    actualReturnTime: string;
    actualReturnDate?: string;
    returnedBy?: string;
    returnedByEmployeeId?: string;
    returnRemarks?: string;
    visitCompleted?: 'Yes' | 'No';
    visitOutcomeNotes?: string;
    returnGps?: {
      latitude?: number;
      longitude?: number;
      accuracy?: number;
    };
    verifiedItems: Array<{
      itemId: string;
      toolId?: string;
      returnedQuantity: number;
      returnCondition: GatePassReturnCondition;
      returnRemarks?: string;
      returnPhoto?: GatePassToolPhoto;
    }>;
    verifier: { employeeId?: string; name: string; role?: UserRole };
  }) => { success: boolean; status?: StaffMovementPass['status']; error?: string };
  verifyGatePassByAdmin: (payload: {
    gatePassId: string;
    status: 'Verified' | 'Verification Issue';
    remarks?: string;
    actor: { employeeId?: string; name: string; role?: UserRole };
  }) => { success: boolean; error?: string };
  verifyGatePassBySuperAdmin: (payload: {
    gatePassId: string;
    status: 'Verified' | 'Verification Issue';
    remarks?: string;
    actor: { employeeId?: string; name: string; role?: UserRole };
  }) => { success: boolean; error?: string };
  verifyGatePassByHR: (payload: {
    gatePassId: string;
    status: 'Verified' | 'Verification Issue';
    remarks?: string;
    actor: { employeeId?: string; name: string; role?: UserRole };
  }) => { success: boolean; error?: string };
  resolveGatePassVerificationIssue: (payload: {
    gatePassId: string;
    resolutionRemarks: string;
    completePass?: boolean;
    actor: { employeeId?: string; name: string; role?: UserRole };
  }) => { success: boolean; error?: string };
  markMovementReturned: (
    id: string,
    returnTime?: string,
    actorOverride?: { employeeId?: string; name?: string }
  ) => boolean;
  uploadGatePassProof: (id: string, proofPhoto: GatePassProofPhoto) => boolean;
  updateGatePassItems: (
    id: string,
    items: GatePassItem[],
    actorOverride?: { employeeId?: string; name?: string }
  ) => boolean;
  reassignGatePassApprover: (
    id: string,
    approverEmployeeId: string,
    actorOverride?: { employeeId?: string; name?: string }
  ) => boolean;

  // Time & Attendance Configuration & Security State
  attendanceRules: AttendanceRulesConfig;
  updateAttendanceRules: (nextRules: AttendanceRulesConfig, updatedBy?: string) => void;
  resetAttendanceRules: () => void;
  shifts: ShiftDefinition[];
  shiftAssignments: ShiftAssignmentHistory[];
  holidays: HolidayItem[];
  leavePolicies: LeavePolicyConfig[];
  attendanceCorrections: AttendanceCorrectionRequest[];
  kioskDevices: KioskDevice[];
  timeAttendanceAudits: TimeAttendanceAuditEntry[];
  timeAttendanceNotifications: TimeAttendanceNotification[];
  createShift: (shift: Omit<ShiftDefinition, 'id'>) => ShiftDefinition;
  updateShift: (id: string, updates: Partial<ShiftDefinition>) => void;
  assignShift: (params: {
    scope: ShiftAssignmentHistory['assignmentScope'];
    targetValue: string;
    shiftId: string;
    effectiveFrom: string;
    remarks?: string;
  }) => void;
  createHoliday: (holiday: Omit<HolidayItem, 'id'>) => HolidayItem;
  updateHoliday: (id: string, updates: Partial<HolidayItem>) => void;
  deleteHoliday: (id: string) => void;
  registerKioskDevice: (device: Omit<KioskDevice, 'id' | 'lastHeartbeat' | 'registeredAt' | 'registeredBy'>) => KioskDevice;
  toggleKioskDeviceStatus: (deviceId: string) => void;
  updateKioskDeviceSettings: (deviceId: string, updates: Partial<KioskDevice>) => void;
  markTimeNotificationRead: (id: string) => void;
  markAllTimeNotificationsRead: () => void;
  addHRDocumentType: (docType: Omit<HRDocumentType, 'id'>) => HRDocumentType;
  uploadHRDocument: (docItem: Omit<HRDocumentItem, 'id' | 'uploadDate' | 'verified'>) => HRDocumentItem;
  verifyHRDocument: (docItemId: string, verifiedBy: string) => void;
  generatePayrollForMonth: (
    monthYear: string,
    options?: {
      recalculateDrafts?: boolean;
      actorName?: string;
      branchId?: BranchLocation | 'all';
      department?: string;
      employeeId?: string;
      additionalAdjustments?: PayrollAdjustment[];
    }
  ) => void;
  submitPayRunForReview: (
    monthYear: string,
    actorName?: string,
    branchId?: BranchLocation | 'all'
  ) => boolean;
  approvePayrollRecord: (
    payrollId: string,
    actorName?: string,
    remarks?: string,
    lockImmediately?: boolean
  ) => boolean;
  approvePayrollForMonth: (
    monthYear: string,
    actorName?: string,
    branchId?: BranchLocation | 'all',
    remarks?: string,
    lockImmediately?: boolean
  ) => boolean;
  finalizePayrollForMonth: (
    monthYear: string,
    actorName?: string,
    branchId?: BranchLocation | 'all'
  ) => boolean;
  reopenPayrollForMonth: (
    monthYear: string,
    reason: string,
    actorName?: string,
    branchId?: BranchLocation | 'all'
  ) => boolean;
  addCompanyBankAccount: (
    payload: Omit<CompanyBankAccount, 'id' | 'createdAt' | 'createdBy'>,
    actorName?: string
  ) => CompanyBankAccount | null;
  updateCompanyBankAccount: (
    accountId: string,
    updates: Partial<Omit<CompanyBankAccount, 'id' | 'createdAt' | 'createdBy'>>,
    actorName?: string
  ) => boolean;
  toggleCompanyBankAccountStatus: (accountId: string, actorName?: string) => boolean;
  logPayrollAudit: (entry: Omit<PayrollAuditEntry, 'id' | 'timestamp' | 'actorRole'>) => void;
  updateEmployeeBankDetails: (
    employeeId: string,
    updates: {
      salaryPaymentMethod?: SalaryPaymentMethod;
      bankName?: string;
      accountHolderName?: string;
      accountNumber?: string;
      ifscCode?: string;
      bankBranch?: string;
      accountType?: BankAccountType;
      paymentMode?: PaymentMode;
      chequeBankName?: string;
      bankVerificationStatus?: BankVerificationStatus;
    },
    actorName?: string
  ) => void;
  companySalaryPolicy: CompanySalaryPolicy;
  updateCompanySalaryPolicy: (updates: Partial<CompanySalaryPolicy>) => Promise<boolean>;
  saveEmployeeSalaryStructure: (
    employeeId: string,
    payload: {
      annualCtc?: number;
      monthlyCtc?: number;
      monthlyGross?: number;
      basicSalary: number;
      hra: number;
      conveyanceAllowance: number;
      medicalAllowance: number;
      specialAllowance: number;
      otherAllowances: number;
      designation?: string;
      effectiveFrom?: string;
      revisionType?: SalaryRevisionType;
      reason?: string;
      remarks?: string;
    }
  ) => Promise<boolean>;
  addSalaryRevision: (
    payload: Omit<SalaryRevisionRecord, 'id' | 'createdAt'>
  ) => SalaryRevisionRecord;
  updateSalaryRevisionStatus: (
    revisionId: string,
    status: SalaryRevisionStatus,
    actorName?: string,
    remarks?: string
  ) => void;
  addPayrollAdjustment: (
    payload: Omit<PayrollAdjustment, 'id' | 'createdAt'>
  ) => PayrollAdjustment | null;
  updatePayrollAdjustmentStatus: (
    adjustmentId: string,
    status: PayrollAdjustmentStatus,
    actorName?: string,
    remarks?: string
  ) => void;
  deletePayrollAdjustment: (adjustmentId: string) => void;
  prepareSalaryPayments: (
    payrollIds: string[],
    actorName?: string,
    paymentModeOverride?: PaymentMode,
    paymentMethodOverride?: SalaryPaymentMethod,
    companyBankAccountId?: string,
    initialStatus?: 'Prepared' | 'Approved' | 'Processing',
    batchRemarks?: string
  ) => SalaryPaymentRecord[];
  approveSalaryPayment: (paymentId: string, actorName?: string) => void;
  markSalaryPaymentProcessing: (paymentId: string, actorName?: string) => void;
  markBatchBankFileGenerated: (
    batchId: string,
    format: BankPaymentFileFormat,
    fileName: string,
    actorName?: string
  ) => void;
  submitPaymentBatchToBank: (batchId: string, actorName?: string) => boolean;
  recordSalaryPayment: (
    paymentId: string,
    payload: {
      paymentDate?: string;
      paymentMode?: PaymentMode;
      utrNumber?: string;
      bankReference?: string;
      cashPaymentDate?: string;
      paidBy?: string;
      receivedBy?: string;
      employeeAcknowledgement?: boolean;
      receiptNumber?: string;
      chequeNumber?: string;
      chequeDate?: string;
      chequeBankName?: string;
      remarks?: string;
    },
    actorName?: string
  ) => boolean;
  markSalaryPaymentPaid: (
    paymentId: string,
    payload: {
      paymentMethod?: SalaryPaymentMethod;
      companyBankAccountId?: string;
      utrNumber?: string;
      bankReference?: string;
      paymentDate: string;
      paymentMode?: PaymentMode;
      cashPaymentDate?: string;
      paidBy?: string;
      receivedBy?: string;
      employeeAcknowledgement?: boolean;
      receiptNumber?: string;
      chequeNumber?: string;
      chequeDate?: string;
      chequeBankName?: string;
      remarks?: string;
    },
    actorName?: string
  ) => boolean;
  markSalaryPaymentFailed: (paymentId: string, reason: string, actorName?: string) => void;
  markSalaryPaymentReturned: (paymentId: string, reason: string, actorName?: string) => void;
  reconcileSalaryPayments: (
    entries: Array<{
      paymentId: string;
      status: 'Matched' | 'Failed' | 'Returned';
      utrNumber?: string;
      bankReference?: string;
      paymentDate?: string;
      remarks?: string;
    }>,
    actorName?: string
  ) => { matched: number; failed: number; returned: number; unmatched: number; duplicateUtrs: number };
  retryFailedSalaryPayment: (paymentId: string, actorName?: string) => void;
  updateSalaryPaymentTerminalStatus: (
    paymentId: string,
    status: 'Rejected' | 'Cancelled',
    reason: string,
    actorName?: string
  ) => void;
  addAllowanceRule: (rule: Omit<AllowanceRule, 'id'>) => AllowanceRule;
  updateAllowanceRule: (id: string, updates: Partial<AllowanceRule>) => void;
  deleteAllowanceRule: (id: string) => void;
  addEmployeeExpense: (expense: Omit<EmployeeExpenseRecord, 'id'>) => EmployeeExpenseRecord;
  updateEmployeeExpenseStatus: (id: string, status: string) => void;
  addEmployeeLoan: (loan: Omit<EmployeeLoanRecord, 'id'>) => EmployeeLoanRecord;
  updateEmployeeLoanStatus: (
    id: string,
    status: EmployeeLoanRecord['status'],
    actorName?: string
  ) => void;
  updateCandidateStage: (candidateId: string, newStage: Candidate['stage']) => void;
  addCandidate: (candidate: Omit<Candidate, 'id'>) => Candidate;
  updateCandidate: (candidateId: string, updates: Partial<Candidate>) => void;
  updateTaskStatus: (taskId: string, newStatus: ProjectTask['status']) => void;
  createAnnouncement: (announcement: Omit<Announcement, 'id' | 'acknowledgedBy'>) => Announcement;
  acknowledgeAnnouncement: (announcementId: string, employeeId: string) => void;
  createLearningProgram: (program: Omit<LearningProgram, 'id' | 'createdDate' | 'lastUpdated' | 'enrolledCount' | 'completionRate'>) => LearningProgram;
  updateLearningProgram: (id: string, updates: Partial<LearningProgram>) => void;
  deleteLearningProgram: (id: string) => void;
  duplicateLearningProgram: (id: string) => LearningProgram;

  // Onboarding & Provisioning actions
  isAuthorizedOnboardingActor: boolean;
  autoAssignOnboardingProgram: (
    employeeId: string,
    programId?: string,
    metadata?: Partial<EmployeeOnboardingMetadata>
  ) => EmployeeOnboardingProgress | null;
  updateOnboardingProgress: (progressId: string, updates: Partial<EmployeeOnboardingProgress>) => void;
  completeNewJoinerStage: (progressId: string, updatedFields?: Partial<Employee>) => boolean;
  saveEmployeeOnboardingDraft: (progressId: string, metadata: Partial<EmployeeOnboardingMetadata>) => void;
  completeEmployeeOnboardingStage: (progressId: string, metadata: EmployeeOnboardingMetadata) => boolean;
  completeDocumentsStage: (progressId: string) => boolean;
  toggleChecklistItem: (progressId: string, itemId: string, completedBy?: string) => void;
  completeChecklistStage: (progressId: string) => boolean;
  toggleInductionItem: (progressId: string, itemId: string, verifiedBy?: string) => void;
  completeInductionStage: (progressId: string) => boolean;
  advanceOnboardingStage: (progressId: string, stage: OnboardingStageKey) => void;
  approveOnboardingByHR: (progressId: string, hrName: string, remarks?: string) => boolean;
  syncCompletedOnboardingToProbation: () => void;
  confirmProbation: (employeeId: string, remarks?: string) => void;
  extendProbation: (employeeId: string, additionalMonths: number, reason: string) => void;
  extendProbationDetailed: (
    employeeId: string,
    payload: {
      extensionMonths: number;
      newEndDate: string;
      reason: string;
      improvementRequirements: string;
      newReviewDate: string;
    }
  ) => void;
  doNotConfirmProbation: (employeeId: string, hrComments: string, reason: string) => void;
  updateProbationPeriod: (employeeId: string, periodMonths: number) => void;
  updateProbationStatus: (employeeId: string, status: ProbationStatus, remarks?: string) => void;
  completeProbationStart: (employeeId: string) => void;
  assignProbationTraining: (
    employeeId: string,
    training: Omit<ProbationTrainingAssignment, 'id' | 'assignedAt' | 'assignedBy'>
  ) => void;
  updateProbationTrainingProgress: (
    employeeId: string,
    trainingId: string,
    updates: {
      progressPercentage?: number;
      score?: number;
      status?: ProbationTrainingStatus;
    }
  ) => void;
  updateProbationVideoProgress: (
    employeeId: string,
    trainingId: string,
    videoId: string,
    payload: {
      watchProgressSeconds?: number;
      completionPercentage?: number;
      markComplete?: boolean;
      notes?: string;
    }
  ) => void;
  submitProbationFeedback: (
    employeeId: string,
    feedback: Omit<ProbationFeedbackRecord, 'id' | 'submittedAt' | 'submittedBy' | 'reviewerRole' | 'averageRating'>
  ) => void;
  completeProbationLms: (employeeId: string) => boolean;
  completeAttendanceEvaluation: (
    employeeId: string,
    status: 'Satisfactory' | 'Needs Improvement',
    remarks?: string
  ) => void;
  submitProbationConfirmationForm: (
    employeeId: string,
    form: Omit<ProbationConfirmationForm, 'submittedAt' | 'submittedBy'>
  ) => void;
  approveProbationConfirmation: (employeeId: string, hrComments?: string) => boolean;
  acceptProvisioningForProbation: (employeeId: string, remarks?: string) => boolean;
  rejectProvisioningForProbation: (employeeId: string, reason: string) => boolean;
  ensureProvisioningRecord: (employeeId: string, triggeredFromOnboarding?: boolean) => EmployeeProvisioningRecord | null;
  updateProvisioningRecord: (employeeId: string, updates: Partial<EmployeeProvisioningRecord>) => void;
  toggleProvisioningApplication: (
    employeeId: string,
    appId: string,
    accessLevel?: ProvisioningApplicationAccess['accessLevel']
  ) => void;
  assignDeviceInProvisioning: (employeeId: string, deviceItemId: string, assetId?: string) => void;
  toggleProvisioningOtherAccess: (employeeId: string, accessId: string) => void;
  completeEmployeeProvisioning: (employeeId: string, remarks?: string) => boolean;
  assignEmployeeBranch: (
    employeeId: string,
    newBranchId: BranchLocation,
    options?: {
      reason?: string;
      effectiveDate?: string;
      source?: 'Provisioning' | 'Employee Master' | 'HR Admin' | 'Onboarding';
    }
  ) => boolean;
  changeEmployeeRole: (payload: {
    employeeId: string;
    newRole: UserRole;
    effectiveDate: string;
    reason: string;
    remarks?: string;
    actor?: {
      name?: string;
      employeeId?: string;
      role?: UserRole;
      allowedBranchIds?: string[];
    };
  }) => { success: boolean; error?: string; historyEntry?: RoleChangeHistoryEntry };
  provisionEmployeeAsset: (
    employeeId: string,
    input: {
      assetType: ProvisioningAssetType;
      existingAssetId?: string;
      assetName: string;
      assetCode?: string;
      serialNumber?: string;
      quantity?: number;
      assignedDate: string;
      issuedTime?: string;
      condition: ProvisionedAssetCondition;
      status: ProvisionedAssetStatus;
      accessories?: string;
      remarks?: string;
      specifications?: ProvisionedAssetSpecifications;
      authorizeCrossBranchTransfer?: boolean;
      transferReason?: string;
    }
  ) => ProvisionedAssetAllocation | null;
  updateProvisionedAsset: (
    employeeId: string,
    allocationId: string,
    updates: Partial<
      Pick<
        ProvisionedAssetAllocation,
        'assetName' | 'assetCode' | 'serialNumber' | 'quantity' | 'condition' | 'status' | 'accessories' | 'remarks' | 'specifications'
      >
    >
  ) => void;
  acknowledgeProvisionedAsset: (
    employeeId: string,
    allocationId: string,
    payload: {
      confirmed: boolean;
      typedSignature?: string;
      signatureDataUrl?: string;
    }
  ) => boolean;
  toggleProvisioningChecklistRequired: (
    employeeId: string,
    checklistKey: ProvisioningChecklistKey,
    required: boolean
  ) => void;
  processAssetReturn: (
    employeeId: string,
    params: {
      allocationId?: string;
      assetId?: string;
      outcome: 'Returned' | 'Damaged' | 'Missing';
      condition?: ProvisionedAssetCondition;
      remarks?: string;
    }
  ) => void;
  submitPracticalEvidence: (progressId: string, contentId: string, evidenceText: string, fileUrl?: string) => void;
  evaluatePracticalTask: (progressId: string, contentId: string, approved: boolean, remarks?: string) => void;
  completeContentItem: (progressId: string, contentId: string, quizScore?: number) => void;

  // LMS Courses actions
  createLMSCourse: (course: Omit<LMSCourse, 'id'>) => LMSCourse;
  updateLMSCourse: (id: string, updates: Partial<LMSCourse>) => void;
  deleteLMSCourse: (id: string) => void;

  // LMS Training Sessions actions
  createTrainingSession: (session: Omit<LMSTrainingSession, 'id' | 'attendedEmployeeIds'>) => LMSTrainingSession;
  updateTrainingSession: (id: string, updates: Partial<LMSTrainingSession>) => void;
  markTrainingAttendance: (sessionId: string, employeeId: string, attended: boolean) => void;
  recordLmsQuizResult: (payload: {
    employeeId: string;
    courseId: string;
    quizId: string;
    quizTitle: string;
    score: number;
    passingScore: number;
  }) => LMSQuizResultRecord | null;

  // LMS Trainers actions
  addTrainer: (trainer: Omit<LMSTrainer, 'id' | 'assignedSessionsCount' | 'rating' | 'activeSessionsCount'>) => LMSTrainer;
  updateTrainer: (id: string, updates: Partial<LMSTrainer>) => void;

  // Document Vault Actions
  uploadVaultDocument: (
    doc: Omit<VaultDocumentRecord, 'id' | 'uploadedAt' | 'auditTrail' | 'versions' | 'currentVersion'> & {
      currentVersion?: number;
      auditNote?: string;
      replaceExisting?: boolean;
    }
  ) => VaultDocumentRecord;
  verifyVaultDocument: (docId: string, verifiedBy: string, remarks?: string) => void;
  rejectVaultDocument: (docId: string, rejectedBy: string, reason: string) => void;
  removeVaultDocument: (docId: string) => void;
  requestDocumentCorrection: (docId: string, requestedBy: string, notes: string) => void;
  addCustomFieldToCategory: (
    categoryId: string,
    field: Omit<DocumentFieldConfig, 'id' | 'displayOrder' | 'active'>
  ) => DocumentFieldConfig;
  updateCustomField: (categoryId: string, fieldId: string, updates: Partial<DocumentFieldConfig>) => void;
  deleteCustomField: (categoryId: string, fieldId: string) => void;
  addDocumentCategory: (cat: Omit<DocumentCategory, 'id'>) => DocumentCategory;
  updateDocumentCategory: (categoryId: string, updates: Partial<DocumentCategory>) => void;
  logDocumentAudit: (docId: string, entry: Omit<DocumentAuditEntry, 'id' | 'timestamp'>) => void;
  syncExtractedDataToEmployeeProfile: (employeeId: string, fields: Record<string, any>) => void;
  addAsset: (asset: Omit<AssetRecord, 'id'>) => AssetRecord;
  createHelpdeskTicket: (ticket: Omit<HelpdeskTicket, 'id' | 'ticketNo' | 'status' | 'createdDate'>) => HelpdeskTicket;
  updateHelpdeskTicket: (id: string, updates: Partial<Pick<HelpdeskTicket, 'status' | 'assignedTo' | 'resolutionRemarks'>>) => void;
  submitResignation: (data: Omit<ResignationExit, 'id' | 'status' | 'toolsCleared' | 'itAssetsCleared' | 'financeCleared'>) => ResignationExit;
  updateResignationExit: (id: string, updates: Partial<ResignationExit>) => void;
  resetToDemoData: () => void;

  // Performance & OKR State
  performanceCycles: PerformanceCycle[];
  activePerformanceCycleId: string;
  setActivePerformanceCycleId: (cycleId: string) => void;
  employeeGoals: EmployeeGoal[];
  kpiTemplates: KPITemplate[];
  quarterlyReviews: EmployeeQuarterlyReview[];
  annualAppraisals: EmployeeAnnualAppraisal[];
  feedback360Requests: Feedback360Request[];
  performancePIPs: PerformancePIP[];
  promotionRecommendations: PromotionRecommendation[];
  performanceAuditLogs: PerformanceAuditLog[];
  performanceNotifications: PerformanceNotification[];

  // Performance Actions
  createPerformanceCycle: (cycle: Omit<PerformanceCycle, 'id'>) => PerformanceCycle;
  updatePerformanceCycle: (id: string, updates: Partial<PerformanceCycle>) => void;
  createGoal: (goal: Omit<EmployeeGoal, 'id' | 'updatedAt' | 'achievementPercentage'>) => EmployeeGoal;
  updateGoal: (id: string, updates: Partial<EmployeeGoal>) => void;
  deleteGoal: (id: string) => void;
  updateGoalProgress: (id: string, currentValue: number, comments?: string) => void;
  createKPITemplate: (template: Omit<KPITemplate, 'id'>) => KPITemplate;
  updateKPITemplate: (id: string, updates: Partial<KPITemplate>) => void;
  deleteKPITemplate: (id: string) => void;
  createQuarterlyReview: (payload: {
    employeeId: string;
    cycleId?: string;
    quarter: string;
    reviewerName?: string;
    goalsSummary?: string;
    keyAchievements?: string;
    managerRating?: number;
    selfRating?: number;
    strengths?: string;
    areasOfImprovement?: string;
    developmentNeeds?: string;
    managerComments?: string;
    status?: EmployeeQuarterlyReview['status'];
  }) => EmployeeQuarterlyReview | null;
  submitQuarterlyReview: (reviewId: string, assessment: {
    managerRating: number;
    strengths: string;
    areasOfImprovement: string;
    keyAchievements: string;
    developmentNeeds: string;
    recommendedTraining?: string;
    promotionRecommendation: EmployeeQuarterlyReview['promotionRecommendation'];
    meritRecommendationPercent?: number;
    managerComments: string;
  }) => void;
  acknowledgeQuarterlyReview: (reviewId: string, comments: string, isDisagreement?: boolean, notes?: string) => void;
  approveQuarterlyReviewByHR: (reviewId: string, hrComments: string) => void;
  reopenQuarterlyReview: (reviewId: string, reason: string) => void;
  createAnnualAppraisal: (payload: {
    employeeId: string;
    cycleId?: string;
    financialYear?: string;
    reviewerName?: string;
    goalsSummary?: string;
    okrScore?: number;
    kpiScore?: number;
    managerScore: number;
    feedback360Score?: number;
    strengths?: string;
    areasOfImprovement?: string;
    managerComments?: string;
    appraisalSummary?: string;
    promotionRecommended?: boolean;
    proposedDesignation?: string;
    meritIncrementPercent?: number;
    effectiveDate?: string;
    status?: EmployeeAnnualAppraisal['status'];
  }) => EmployeeAnnualAppraisal | null;
  finalizeAnnualAppraisal: (appraisalId: string, updates: Partial<EmployeeAnnualAppraisal>) => void;
  create360Request: (request: Omit<Feedback360Request, 'id'>) => Feedback360Request;
  submit360Feedback: (requestId: string, submission: {
    ratings: Feedback360Request['ratings'];
    overallRating: number;
    strengths?: string;
    areasToDevelop?: string;
  }) => void;
  createPIP: (pip: Omit<PerformancePIP, 'id'>) => PerformancePIP;
  updatePIP: (id: string, updates: Partial<PerformancePIP>) => void;
  closePIP: (id: string, status: PerformancePIP['status'], finalNotes: string) => void;
  submitPromotionRecommendation: (promo: Omit<PromotionRecommendation, 'id' | 'createdAt' | 'letterGenerated'>) => PromotionRecommendation;
  advancePromotionTier: (promoId: string, tierNum: number, action: 'approved' | 'rejected', comments?: string) => void;
  markPerformanceNotificationRead: (notifId: string) => void;
  addPerformanceAuditLog: (action: string, empId: string, empName: string, details: string, oldVal?: string, newVal?: string) => void;

  // Field Operations, Projects, Sites, GPS, Activity, Tools Lab & Assets State
  projects: ProjectRecord[];
  projectDocuments: ProjectDocumentItem[];
  sites: SiteLocation[];
  gpsTelemetry: GPSTelemetryRecord[];
  gpsRouteHistory: GPSRouteHistoryEntry[];
  geofenceEvents: GeofenceEventLog[];
  workActivities: WorkActivityLog[];
  privacyConfigs: Record<string, ActivityPrivacyConfig>;
  calibrationRecords: CalibrationRecord[];
  toolCustodyHistory: ToolCustodyHistory[];
  toolMaintenanceRecords: ToolMaintenanceRecord[];
  assetAssignmentHistory: AssetAssignmentHistory[];
  fieldOpsAudits: FieldOpsAuditEntry[];

  // Interconnected Field Operations & Projects/Lab Actions
  createProject: (project: Omit<ProjectRecord, 'id' | 'createdAt' | 'progressPercentage'>) => ProjectRecord;
  updateProject: (id: string, updates: Partial<ProjectRecord>) => void;
  addProjectMilestone: (projectId: string, milestone: Omit<ProjectMilestone, 'id'>) => void;
  updateProjectMilestone: (projectId: string, milestoneId: string, updates: Partial<ProjectMilestone>) => void;
  addProjectDocument: (doc: Omit<ProjectDocumentItem, 'id' | 'uploadedAt'>) => ProjectDocumentItem;
  createTask: (task: Omit<ProjectTask, 'id'>) => ProjectTask;
  updateTask: (taskId: string, updates: Partial<ProjectTask>) => void;
  controlTaskTimer: (taskId: string, action: 'start' | 'pause' | 'resume' | 'stop', breakMinutes?: number) => void;
  createSite: (site: Omit<SiteLocation, 'id' | 'createdAt'>) => SiteLocation;
  updateSite: (siteId: string, updates: Partial<SiteLocation>) => void;
  advanceSiteVisitWorkflow: (
    visitId: string,
    nextStatus: SiteVisit['status'],
    opts?: {
      lat?: number;
      lng?: number;
      accuracyMeters?: number;
      arrivalTime?: string;
      exitTime?: string;
    }
  ) => void;
  confirmSiteVisitOcr: (
    visitId: string,
    extractedData: NonNullable<SiteVisit['cardExtractedData']>,
    overwriteConfirmedFields: boolean
  ) => void;
  saveSiteVisitReport: (
    visitId: string,
    report: SiteVisitReport,
    action: 'draft' | 'submit' | 'approve' | 'reject' | 'request_correction',
    reviewRemarks?: string
  ) => void;
  updateGpsPosition: (
    employeeId: string,
    payload: {
      lat: number;
      lng: number;
      locationName?: string;
      status?: GPSTelemetryRecord['status'];
      speedKmh?: number;
      accuracyMeters?: number;
      batteryPct?: number;
      forceTracking?: boolean;
    }
  ) => void;
  logWorkActivity: (entry: {
    employeeId: string;
    eventType: WorkActivityType;
    title: string;
    details: string;
    projectId?: string;
    taskId?: string;
    siteId?: string;
    visitId?: string;
    toolId?: string;
    assetId?: string;
  }) => void;
  updateEmployeePrivacyConfig: (employeeId: string, updates: Partial<ActivityPrivacyConfig>) => void;
  createElectricalTool: (tool: Omit<ElectricalTool, 'id'>) => ElectricalTool;
  issueElectricalTool: (params: {
    toolId: string;
    employeeId: string;
    expectedReturnDate: string;
    projectId?: string;
    taskId?: string;
    siteId?: string;
    condition?: ElectricalTool['condition'];
    remarks?: string;
    calibrationOverrideReason?: string;
  }) => boolean;
  logCalibrationRecord: (record: Omit<CalibrationRecord, 'id'>) => CalibrationRecord;
  updateToolMaintenanceStatus: (maintId: string, status: ToolMaintenanceRecord['status']) => void;
  assignAsset: (params: {
    assetId: string;
    employeeId?: string;
    department?: string;
    projectId?: string;
    siteId?: string;
    expectedReturnDate?: string;
    condition: NonNullable<AssetRecord['condition']>;
    remarks?: string;
    authorizeCrossBranchTransfer?: boolean;
    transferReason?: string;
  }) => void;
  returnAsset: (assetId: string, condition: NonNullable<AssetRecord['condition']>, remarks?: string) => void;
  updateAssetStatus: (assetId: string, status: AssetRecord['status'], remarks?: string) => void;
}

const HRMSContext = createContext<HRMSContextType | undefined>(undefined);

export const HRMSProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user: authUser } = useAuth();
  // Navigation & Role State
  const [activeRole, setActiveRoleState] = useState<UserRole>(() => {
    return (localStorage.getItem('zkc_hrms_role') as UserRole) || 'super_admin';
  });
  const [rolePermissions, setRolePermissionsState] = useState<AllRolesPermissionState>(() =>
    loadPersistedRolePermissions()
  );

  useEffect(() => {
    savePersistedRolePermissions(rolePermissions);
  }, [rolePermissions]);
  const [themeMode, setThemeModeState] = useState<'day' | 'night'>(() => {
    const saved = localStorage.getItem('zkc_hrms_theme');
    return saved === 'night' ? 'night' : 'day';
  });
  const [branches, setBranches] = useState<CanonicalBranch[]>(() => {
    try {
      const saved = localStorage.getItem('zkc_hrms_branches_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as CanonicalBranch[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          const normalized = normalizeBranchRegistryToCanonicalThree(parsed);
          setCanonicalBranchesRegistry(normalized);
          try {
            localStorage.setItem('zkc_hrms_branches_v1', JSON.stringify(normalized));
          } catch {
            // ignore storage quota errors
          }
          return normalized;
        }
      }
    } catch {
      // fall back to canonical branches
    }
    const initialNormalized = normalizeBranchRegistryToCanonicalThree(CANONICAL_BRANCHES);
    setCanonicalBranchesRegistry(initialNormalized);
    return initialNormalized;
  });

  useEffect(() => {
    setCanonicalBranchesRegistry(branches);
    try {
      localStorage.setItem('zkc_hrms_branches_v1', JSON.stringify(branches));
    } catch {
      // ignore storage quota errors
    }
  }, [branches]);

  const addBranch: HRMSContextType['addBranch'] = (branchInput) => {
    const id = (branchInput.id || branchInput.branchId || branchInput.code.toLowerCase()) as BranchLocation;
    const created: CanonicalBranch = {
      ...branchInput,
      id,
      branchId: id,
      status: branchInput.status || 'Active',
      label: branchInput.label || `${branchInput.name} (${branchInput.state})`,
    };
    setBranches((prev) => {
      const exists = prev.some((b) => b.id === id);
      const next = exists ? prev.map((b) => (b.id === id ? created : b)) : [...prev, created];
      setCanonicalBranchesRegistry(next);
      return next;
    });
    showToast('success', `Branch ${created.name} (${created.code}) registered in Branch Master.`, 'Branch Added');
    return created;
  };

  const updateBranch: HRMSContextType['updateBranch'] = (branchId, updates) => {
    setBranches((prev) => {
      const next = prev.map((b) => (b.id === branchId ? { ...b, ...updates } : b));
      setCanonicalBranchesRegistry(next);
      return next;
    });
    showToast('success', `Branch ${branchId} updated in Branch Master.`, 'Branch Updated');
  };

  const [activeBranch, setActiveBranchState] = useState<BranchLocation | 'all'>('all');
  const setActiveBranch = (branch: BranchLocation | 'all') => {
    if (branch === 'all' || isCanonicalActiveBranchId(branch, branches)) {
      setActiveBranchState(branch);
    } else {
      setActiveBranchState('all');
    }
  };
  const [activeModule, setActiveModuleState] = useState<string>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(false);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    workspace: true,
    people: true,
    people_employees: true,
    people_lifecycle: true,
    people_talent: true,
    people_records: true,
    attendance: true,
    monitoring: false,
    projects: false,
    payroll: false,
    communication: false,
    support: false,
    it_admin: true,
    analytics: false,
  });

  // Modals
  const [selectedEmployeeForDossier, setSelectedEmployeeForDossier] = useState<Employee | null>(null);
  const [isSelfiePunchOpen, setIsSelfiePunchOpen] = useState(false);
  const [isExportManagerOpen, setIsExportManagerOpen] = useState(false);
  const [commandSearchOpen, setCommandSearchOpen] = useState(false);
  const [notificationsDrawerOpen, setNotificationsDrawerOpen] = useState(false);

  const isOnboardingProgressCompleted = (prog?: EmployeeOnboardingProgress): boolean => {
    if (!prog) return false;
    return Boolean(
      prog.status === 'Completed' ||
        prog.finalReviewCompleted ||
        prog.onboardingStage === 'Completed Onboarding'
    );
  };

  const reconcileEmployeesWithLifecycle = (
    empList: Employee[],
    onbList: EmployeeOnboardingProgress[],
    probList: ProbationRecord[]
  ): Employee[] => {
    const onbByEmp = new Map(onbList.map((p) => [p.employeeId, p]));
    const probByEmp = new Map(probList.map((p) => [p.employeeId, p]));
    return empList.map((emp) => {
      const prog = onbByEmp.get(emp.id);
      const prob = probByEmp.get(emp.id);

      if (prob?.probationStatus === 'Confirmed Full-Time') {
        if (emp.employmentType === 'Full-time' && emp.status !== 'Probation') return emp;
        return {
          ...emp,
          employmentType: 'Full-time',
          status: emp.status === 'Probation' ? 'Active' : emp.status,
        };
      }

      if (prob || (prog && isOnboardingProgressCompleted(prog))) {
        const nextType: Employee['employmentType'] =
          emp.employmentType === 'Contract' || emp.employmentType === 'Intern'
            ? emp.employmentType
            : 'Probation';
        const nextStatus = emp.status === 'Probation' ? 'Active' : emp.status;
        if (emp.employmentType === nextType && emp.status === nextStatus) return emp;
        return {
          ...emp,
          employmentType: nextType,
          status: nextStatus,
        };
      }

      if (prog && !isOnboardingProgressCompleted(prog) && emp.employmentType === 'Full-time') {
        return {
          ...emp,
          employmentType: 'Probation',
        };
      }

      return emp;
    });
  };

  const [onboardingProgressList, setOnboardingProgressList] = useState<EmployeeOnboardingProgress[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_onboarding_progress');
    if (!saved) return initialOnboardingProgressList;
    try {
      const parsed: EmployeeOnboardingProgress[] = JSON.parse(saved);
      return parsed.map((prog) => {
        const hasLegacyLmsChecklist = prog.finalChecklist?.some((c) => c.id === 'fcl-18' || c.title.includes('LMS'));
        const normalizedChecklist = hasLegacyLmsChecklist
          ? defaultFinalChecklistTemplate.map((tpl, idx) => ({
              ...tpl,
              isCompleted: prog.status === 'Completed' ? true : idx < Math.max(0, Math.round((prog.completionPercentage / 100) * 12)),
            }))
          : prog.finalChecklist && prog.finalChecklist.length > 0
          ? prog.finalChecklist
          : defaultFinalChecklistTemplate;
        const rawStage = prog.onboardingStage as string | undefined;
        const isCompleted =
          prog.status === 'Completed' ||
          rawStage === 'Provisioning' ||
          rawStage === 'Onboarding Successful' ||
          rawStage === 'Completed Onboarding';
        const normalizedOrder = isCompleted ? 7 : Math.min(Math.max(prog.currentStageOrder || 1, 1), 7);
        const stageFromOrder: OnboardingStageKey[] = [
          'New Joiner',
          'Employee Onboarding',
          'Documents',
          'Induction',
          'Onboarding Checklist',
          'Final Review',
          'Completed Onboarding',
        ];
        const normalizedStage: OnboardingStageKey = isCompleted
          ? 'Completed Onboarding'
          : (stageFromOrder[normalizedOrder - 1] || 'New Joiner');

        const newJoinerCompleted = prog.newJoinerCompleted ?? (isCompleted || normalizedOrder >= 2);
        const employeeOnboardingCompleted = prog.employeeOnboardingCompleted ?? (isCompleted || normalizedOrder >= 3);
        const documentsCompleted = prog.documentsCompleted ?? (isCompleted || normalizedOrder >= 4);
        const inductionCompleted = prog.inductionCompleted ?? (isCompleted || normalizedOrder >= 5);
        const checklistCompleted = prog.checklistCompleted ?? (isCompleted || normalizedOrder >= 6);
        const finalReviewCompleted = prog.finalReviewCompleted ?? isCompleted;

        return {
          ...prog,
          finalChecklist: normalizedChecklist,
          onboardingStage: normalizedStage,
          currentStageOrder: normalizedOrder,
          newJoinerCompleted,
          employeeOnboardingCompleted,
          documentsCompleted,
          inductionCompleted,
          checklistCompleted,
          finalReviewCompleted,
          auditHistory: prog.auditHistory || [],
          inductionChecklist:
            prog.inductionChecklist && prog.inductionChecklist.length > 0
              ? prog.inductionChecklist
              : defaultInductionChecklistTemplate.map((ind) => ({
                  ...ind,
                  isCompleted: inductionCompleted,
                })),
        };
      });
    } catch {
      return initialOnboardingProgressList;
    }
  });

  // Entities with localStorage fallback (reconciled against actual onboarding & probation lifecycle)
  const [employees, setEmployees] = useState<Employee[]>(() => {
    let rawEmployees: Employee[] = initialEmployees;
    try {
      const saved = localStorage.getItem('zkc_hrms_employees');
      if (saved) rawEmployees = JSON.parse(saved);
    } catch {
      rawEmployees = initialEmployees;
    }

    // Canonical 3-Branch Mapping:
    // 1. Lightcircle Jaidev Vihar (LCJDV01): EMP-1001, EMP-1002, EMP-1007 (Aakash Venkatesh)
    // 2. Lightcircle Bapuji Nagar (BBSR01): EMP-1005 (Manager), EMP-1006, EMP-TEST-001 (Rahul Sharma)
    // 3. Zumia Homes Bapuji Nagar (ZHBN01): EMP-1003, EMP-1004
    const canonicalSeedBranchMap: Record<string, BranchLocation> = {
      'EMP-1001': 'LCJDV01',
      'EMP-1002': 'LCJDV01',
      'EMP-1003': 'ZHBN01',
      'EMP-1004': 'ZHBN01',
      'EMP-1005': 'BBSR01',
      'EMP-1006': 'BBSR01',
      'EMP-1007': 'LCJDV01',
      'EMP-TEST-001': 'BBSR01',
    };
    const migrationFlagKey = 'zkc_hrms_canonical_3_branches_emp_migrated_v1';
    const hasAlreadyMigratedToThreeBranches = (() => {
      try {
        return localStorage.getItem(migrationFlagKey) === 'true';
      } catch {
        return false;
      }
    })();

    const rahulSeed = initialEmployees.find((e) => e.id === 'EMP-TEST-001');
    const aakashSeed = initialEmployees.find((e) => e.id === 'EMP-1007');
    const seenIds = new Set<string>();
    const migratedRaw: Employee[] = [];
    let didMigrateEmployeeBranches = false;

    for (const emp of rawEmployees) {
      let nextEmp = { ...emp };
      if (nextEmp.id === 'EMP-1005') {
        nextEmp = {
          ...nextEmp,
          email: 'manager@zkcindia.com',
          status: 'Active',
        };
      } else if (
        nextEmp.id === 'EMP-1007' ||
        nextEmp.fullName?.trim().toLowerCase() === 'aakash venkatesh'
      ) {
        nextEmp = {
          ...(aakashSeed || nextEmp),
          ...nextEmp,
          id: 'EMP-1007',
          employeeCode: nextEmp.employeeCode || 'ZKC-1007',
          fullName: 'Aakash Venkatesh',
          employmentType: 'Full-time',
          status: 'Active',
          reportingManager: nextEmp.reportingManager || 'Vikramaditya Verma',
          reportingManagerId: nextEmp.reportingManagerId || 'EMP-1005',
        };
      } else if (
        nextEmp.id === 'EMP-TEST-001' ||
        nextEmp.id === 'EMP-1008' ||
        nextEmp.fullName?.trim().toLowerCase() === 'rahul sharma'
      ) {
        nextEmp = {
          ...(rahulSeed || nextEmp),
          ...nextEmp,
          id: 'EMP-TEST-001',
          employeeCode: 'EMP-TEST-001',
          fullName: 'Rahul Sharma',
          email: 'employee@zkcindia.com',
          employmentType: 'Full-time',
          status: 'Active',
          reportingManager: nextEmp.reportingManager || 'Vikramaditya Verma',
          reportingManagerId: nextEmp.reportingManagerId || 'EMP-1005',
        };
      }

      const currentBranchId = nextEmp.branchId || nextEmp.branch;
      const canonicalSeedTarget = canonicalSeedBranchMap[nextEmp.id];
      const isActiveCanonical = isCanonicalActiveBranchId(currentBranchId);

      if (canonicalSeedTarget && (!isActiveCanonical || !hasAlreadyMigratedToThreeBranches)) {
        const targetName = getBranchNameById(canonicalSeedTarget);
        if (
          nextEmp.branch !== canonicalSeedTarget ||
          nextEmp.branchId !== canonicalSeedTarget ||
          nextEmp.branchName !== targetName
        ) {
          didMigrateEmployeeBranches = true;
        }
        nextEmp = {
          ...nextEmp,
          branch: canonicalSeedTarget,
          branchId: canonicalSeedTarget,
          branchName: targetName,
          branchMappingRequired: false,
        };
      } else if (isActiveCanonical && currentBranchId) {
        const canonicalName = getBranchNameById(currentBranchId);
        if (nextEmp.branch !== currentBranchId || nextEmp.branchId !== currentBranchId || nextEmp.branchName !== canonicalName) {
          didMigrateEmployeeBranches = true;
        }
        nextEmp = {
          ...nextEmp,
          branch: currentBranchId,
          branchId: currentBranchId,
          branchName: canonicalName,
          branchMappingRequired: false,
        };
      } else {
        // Custom/persisted employee referencing an inactive branch: preserve record without random guessing, flag for HR/Super Admin review
        const resolvedHistoricalName = getBranchNameById(currentBranchId, nextEmp.branchName || 'Unassigned');
        nextEmp = {
          ...nextEmp,
          branchId: currentBranchId,
          branchName: resolvedHistoricalName,
          branchMappingRequired: true,
        };
      }

      if (!seenIds.has(nextEmp.id)) {
        seenIds.add(nextEmp.id);
        migratedRaw.push(nextEmp);
      }
    }
    if (!seenIds.has('EMP-1007') && aakashSeed) {
      migratedRaw.push(aakashSeed);
    }
    if (!seenIds.has('EMP-TEST-001') && rahulSeed) {
      migratedRaw.push(rahulSeed);
    }
    rawEmployees = migratedRaw;
    if (!hasAlreadyMigratedToThreeBranches || didMigrateEmployeeBranches) {
      try {
        localStorage.setItem('zkc_hrms_employees', JSON.stringify(rawEmployees));
        localStorage.setItem(migrationFlagKey, 'true');
      } catch {
        // ignore storage quota errors
      }
    }

    let rawProbations: ProbationRecord[] = [];
    try {
      const savedProb = localStorage.getItem('zkc_hrms_probation_records');
      if (savedProb) rawProbations = JSON.parse(savedProb);
    } catch {
      rawProbations = [];
    }
    const faceMap = getRegisteredFaceMap();
    const withFaceTemplates = rawEmployees.map((emp) => {
      const resolvedBranchId =
        getBranchById(emp.branchId || emp.branch)?.id ||
        resolveBranchIdFromName(emp.branchName);
      const hasValidBranch = Boolean(resolvedBranchId);
      const canonicalBranchId = (resolvedBranchId || '') as BranchLocation;
      const canonicalBranchName = hasValidBranch
        ? getBranchNameById(resolvedBranchId)
        : 'Branch Mapping Required';
      const defaultWl = hasValidBranch ? getDefaultWorkLocationForBranch(canonicalBranchId) : undefined;
      const enrichedBank: Employee = {
        ...emp,
        hrmsRole: resolveCanonicalEmployeeRole(emp),
        roleChangeHistory: Array.isArray(emp.roleChangeHistory) ? emp.roleChangeHistory : [],
        branch: canonicalBranchId,
        branchId: resolvedBranchId,
        branchName: canonicalBranchName,
        workLocationId: emp.workLocationId || defaultWl?.id,
        branchMappingRequired: !hasValidBranch,
        salaryPaymentMethod: resolveSalaryPaymentMethod(emp),
        accountHolderName: emp.accountHolderName || emp.fullName,
        bankBranch:
          emp.bankBranch ||
          (hasValidBranch
            ? `${canonicalBranchName} Main Branch`
            : `${getBranchNameById(DEFAULT_PRIMARY_BRANCH_ID)} Main Branch`),
        accountType: emp.accountType || 'Salary Account',
        paymentMode: emp.paymentMode || 'NEFT',
        bankVerificationStatus:
          emp.bankVerificationStatus ||
          (emp.accountNumber && emp.accountNumber !== 'PENDING-KYC' ? 'Verified' : 'Pending'),
      };
      if (enrichedBank.faceTemplate && enrichedBank.faceTemplate.descriptor?.length) {
        return { ...enrichedBank, faceRegistered: true };
      }
      const storedFace = faceMap[enrichedBank.id];
      if (storedFace && storedFace.descriptor?.length) {
        return {
          ...enrichedBank,
          faceRegistered: true,
          faceTemplate: {
            descriptor: storedFace.descriptor,
            thumbnailUrl: storedFace.thumbnailUrl,
            registeredAt: storedFace.registeredAt,
            updatedAt: storedFace.updatedAt,
          },
        };
      }
      return enrichedBank;
    });
    return reconcileEmployeesWithLifecycle(withFaceTemplates, onboardingProgressList, rawProbations);
  });

  const [attendance, setAttendance] = useState<AttendanceRecord[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_attendance');
    const raw: AttendanceRecord[] = saved ? JSON.parse(saved) : initialAttendanceRecords;
    return raw.map((rec) => {
      if (rec.branchId) return rec;
      const emp = initialEmployees.find((e) => e.id === rec.employeeId);
      const bId = emp?.branch || resolveBranchIdFromName(rec.location) || DEFAULT_PRIMARY_BRANCH_ID;
      return {
        ...rec,
        branchId: bId,
        branchName: rec.branchName || getBranchNameById(bId),
      };
    });
  });

  const [leaveBalances, setLeaveBalances] = useState<Record<string, LeaveBalance>>(() => {
    const saved = localStorage.getItem('zkc_hrms_leave_balances');
    return saved ? JSON.parse(saved) : initialLeaveBalances;
  });

  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_leave_requests');
    const raw: LeaveRequest[] = saved ? JSON.parse(saved) : initialLeaveRequests;
    return raw.map((req) => {
      if (req.branchId) return req;
      const emp = initialEmployees.find((e) => e.id === req.employeeId);
      const bId = emp?.branch || DEFAULT_PRIMARY_BRANCH_ID;
      return {
        ...req,
        branchId: bId,
        branchName: req.branchName || getBranchNameById(bId),
      };
    });
  });

  const [electricalTools, setElectricalTools] = useState<ElectricalTool[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_electrical_tools');
    if (saved) return JSON.parse(saved);
    return initialElectricalTools.map((t) => ({ ...t, ...(enrichedToolsOverlay[t.id] || {}) }));
  });

  const [toolGatePasses, setToolGatePasses] = useState<ToolGatePass[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_tool_gate_passes');
    return saved ? JSON.parse(saved) : initialToolGatePasses;
  });

  const [siteVisits, setSiteVisits] = useState<SiteVisit[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_site_visits');
    if (saved) return JSON.parse(saved);
    return [...initialSiteVisits, ...additionalInitialSiteVisits];
  });

  const [attendanceRules, setAttendanceRulesState] = useState<AttendanceRulesConfig>(() => {
    try {
      const saved = localStorage.getItem(ATTENDANCE_RULES_STORAGE_KEY);
      if (saved) return mergeAttendanceRulesWithDefaults(JSON.parse(saved));
    } catch {
      // Fallback to defaults
    }
    return mergeAttendanceRulesWithDefaults(DEFAULT_ATTENDANCE_RULES);
  });

  const [staffMovements, setStaffMovements] = useState<StaffMovementPass[]>(() => {
    try {
      const saved = localStorage.getItem('zkc_hrms_staff_movements');
      const rawList: StaffMovementPass[] = saved ? JSON.parse(saved) : initialStaffMovements;
      return rawList.map((pass) => normalizeLegacyGatePass(pass, employees, attendanceRules));
    } catch {
      return initialStaffMovements.map((pass) => normalizeLegacyGatePass(pass, employees, attendanceRules));
    }
  });

  const [hrDocumentTypes, setHrDocumentTypes] = useState<HRDocumentType[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_doc_types');
    return saved ? JSON.parse(saved) : initialHRDocumentTypes;
  });

  const [hrDocuments, setHrDocuments] = useState<HRDocumentItem[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_documents');
    return saved ? JSON.parse(saved) : initialHRDocuments;
  });

  const [hrLetterTemplates, setHrLetterTemplates] = useState<HRLetterTemplate[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_letter_templates');
    return saved ? JSON.parse(saved) : initialHRLetterTemplates;
  });

  const [payroll, setPayroll] = useState<PayrollRecord[]>(() => {
    let raw: PayrollRecord[] = initialPayrollRecords;
    try {
      const saved = localStorage.getItem('zkc_hrms_payroll');
      if (saved) raw = JSON.parse(saved);
    } catch {
      raw = initialPayrollRecords;
    }
    return raw.map((rec) => {
      const emp = initialEmployees.find((e) => e.id === rec.employeeId);
      return {
        ...rec,
        branchId: rec.branchId || rec.branch,
        branchName: rec.branchName || getBranchNameById(rec.branchId || rec.branch),
        salaryPaymentMethod:
          rec.salaryPaymentMethod ||
          (rec.paymentMode === 'Cheque' ? 'Cheque' : 'Bank Transfer'),
        bankName: rec.bankName || emp?.bankName || 'HDFC Bank Ltd',
      };
    });
  });

  const [salaryRevisions, setSalaryRevisions] = useState<SalaryRevisionRecord[]>(() => {
    try {
      const saved = localStorage.getItem('zkc_hrms_salary_revisions_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage parse failure
    }
    return [];
  });

  const [payrollAdjustments, setPayrollAdjustments] = useState<PayrollAdjustment[]>(() => {
    try {
      const saved = localStorage.getItem('zkc_hrms_payroll_adjustments_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage parse failure
    }
    return [];
  });

  const [salaryPayments, setSalaryPayments] = useState<SalaryPaymentRecord[]>(() => {
    try {
      const saved = localStorage.getItem('zkc_hrms_salary_payments_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as SalaryPaymentRecord[];
        return parsed.map((sp) => ({
          ...sp,
          branchId: sp.branchId || sp.branch,
          branchName: sp.branchName || getBranchNameById(sp.branchId || sp.branch),
          paymentMethod:
            sp.paymentMethod ||
            (sp.paymentMode === 'Cheque' ? 'Cheque' : 'Bank Transfer'),
          isLocked: sp.isLocked ?? sp.paymentStatus === 'Paid',
        }));
      }
    } catch {
      // ignore storage parse failure
    }
    return [];
  });

  const defaultCompanyBankAccounts: CompanyBankAccount[] = [
    {
      id: 'CBANK-HDFC-01',
      accountTitle: 'ZKC INDIA PVT. LTD. — Primary Payroll',
      bankName: 'HDFC Bank',
      accountNumber: '50200041984521',
      ifscCode: 'HDFC0000142',
      branchName: 'Jayadev Vihar Corporate Branch, Bhubaneswar',
      accountType: 'Current Account',
      status: 'Active',
      isDefault: true,
      createdAt: '2025-01-01',
      createdBy: 'Super Admin',
    },
    {
      id: 'CBANK-ICICI-02',
      accountTitle: 'ZKC INDIA PVT. LTD. — Regional Salary Disbursement',
      bankName: 'ICICI Bank',
      accountNumber: '00040502918832',
      ifscCode: 'ICIC0000004',
      branchName: 'Bhubaneswar Main Corporate Branch',
      accountType: 'Corporate Salary Account',
      status: 'Active',
      isDefault: false,
      createdAt: '2025-04-15',
      createdBy: 'Finance Admin',
    },
  ];

  const [companyBankAccounts, setCompanyBankAccounts] = useState<CompanyBankAccount[]>(() => {
    try {
      const saved = localStorage.getItem('zkc_hrms_company_bank_accounts_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as CompanyBankAccount[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage parse failure
    }
    return defaultCompanyBankAccounts;
  });

  const [paymentBatches, setPaymentBatches] = useState<PaymentBatch[]>(() => {
    try {
      const saved = localStorage.getItem('zkc_hrms_payment_batches_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as PaymentBatch[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore storage parse failure
    }
    // Derive canonical PaymentBatch records from any pre-existing salaryPayments that carry a paymentBatchId
    const byBatch = new Map<string, SalaryPaymentRecord[]>();
    salaryPayments.forEach((sp) => {
      if (sp.paymentBatchId && !['Rejected', 'Cancelled'].includes(sp.paymentStatus)) {
        if (!byBatch.has(sp.paymentBatchId)) byBatch.set(sp.paymentBatchId, []);
        byBatch.get(sp.paymentBatchId)!.push(sp);
      }
    });
    return Array.from(byBatch.entries()).map(([batchId, recs]) => {
      const first = recs[0];
      const uniqueBranches = new Set(recs.map((r) => r.branchId || r.branch));
      const allPaid = recs.every((r) => r.paymentStatus === 'Paid');
      const anyProcessing = recs.some((r) => ['Processing', 'UTR Recorded'].includes(r.paymentStatus));
      return {
        id: batchId,
        payPeriod: first.payPeriod,
        branchId: uniqueBranches.size === 1 ? first.branchId || first.branch : 'all',
        branchName: uniqueBranches.size === 1 ? first.branchName : 'All Branches',
        paymentMethod: first.paymentMethod || 'Bank Transfer',
        companyBankAccountId: first.companyBankAccountId,
        companyBankName: first.companyBankName,
        companyAccountMasked: first.companyAccountMasked,
        paymentIds: recs.map((r) => r.id),
        employeeCount: recs.length,
        totalGross: recs.reduce((s, r) => s + r.grossSalary, 0),
        totalDeductions: recs.reduce((s, r) => s + r.totalDeductions, 0),
        totalNetPayable: recs.reduce((s, r) => s + r.netPayable, 0),
        status: allPaid ? 'Completed' : anyProcessing ? 'Processing' : 'Prepared',
        createdBy: first.processedBy || 'Finance Admin',
        createdAt: first.createdAt,
        updatedAt: first.updatedAt,
      };
    });
  });

  const [payrollRuns, setPayrollRuns] = useState<PayrollRun[]>(() => {
    try {
      const saved = localStorage.getItem('zkc_hrms_payroll_runs_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as PayrollRun[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage parse failure
    }
    // Hydrate initial Pay Runs from seeded payroll records
    const byMonth = new Map<string, PayrollRecord[]>();
    payroll.forEach((p) => {
      if (!byMonth.has(p.monthYear)) byMonth.set(p.monthYear, []);
      byMonth.get(p.monthYear)!.push(p);
    });
    const nowIso = new Date().toISOString();
    return Array.from(byMonth.entries()).map(([monthYear, recs]) => {
      const allPaid = recs.length > 0 && recs.every((r) => r.status === 'Paid' || r.status === 'Disbursed');
      const somePaid = recs.some((r) => r.status === 'Paid' || r.status === 'Disbursed');
      const allFinalized = recs.length > 0 && recs.every((r) => isPayrollRecordFinalized(r));
      const allApproved = recs.length > 0 && recs.every((r) => r.status === 'Approved' || isPayrollRecordFinalized(r));
      const status: PayrollRunStatus = allPaid
        ? 'Paid'
        : somePaid
        ? 'Partially Paid'
        : allFinalized
        ? 'Finalized'
        : allApproved
        ? 'Approved'
        : 'Calculated';
      const paidCount = recs.filter((r) => r.status === 'Paid' || r.status === 'Disbursed').length;
      return {
        id: `PRUN-${monthYear.replace(/\s+/g, '-').toUpperCase()}-ALL`,
        monthYear,
        branchId: 'all' as const,
        branchName: 'All Branches',
        status,
        employeeCount: recs.length,
        totalGross: recs.reduce((s, r) => s + r.grossEarnings, 0),
        totalDeductions: recs.reduce((s, r) => s + r.totalDeductions, 0),
        totalNetPay: recs.reduce((s, r) => s + r.netSalary, 0),
        paidCount,
        pendingPaymentCount: Math.max(0, recs.length - paidCount),
        createdBy: 'System Seed',
        createdAt: recs[0]?.generatedAt || nowIso.split('T')[0],
        calculatedBy: recs[0]?.generatedBy || 'System Seed',
        calculatedAt: recs[0]?.generatedAt || nowIso.split('T')[0],
        approvedBy: recs[0]?.approvedBy,
        approvedAt: recs[0]?.approvedAt,
        finalizedBy: allFinalized ? recs[0]?.approvedBy || 'Finance Admin' : undefined,
        finalizedAt: allFinalized ? recs[0]?.approvedAt || nowIso.split('T')[0] : undefined,
        updatedAt: nowIso,
      };
    });
  });

  const [payrollAuditLogs, setPayrollAuditLogs] = useState<PayrollAuditEntry[]>(() => {
    try {
      const saved = localStorage.getItem('zkc_hrms_payroll_audit_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage parse failure
    }
    return [];
  });

  const defaultAllowanceRules: AllowanceRule[] = [
    { id: 'ALW-01', name: 'Basic Salary Component', code: 'BASIC', percentage: '50% of CTC', taxable: 'Fully Taxable', statutory: 'Yes (PF Basis)', applyToAllEmployees: false },
    { id: 'ALW-02', name: 'House Rent Allowance (HRA)', code: 'HRA', percentage: '20% - 25% of CTC', taxable: 'Section 10(13A) Exempt', statutory: 'Statutory Component', applyToAllEmployees: false },
    { id: 'ALW-03', name: 'Conveyance & Transport Allowance', code: 'CONV', percentage: 'Fixed ₹4,000 / mo', monthlyAmount: 4000, taxable: 'Taxable under New Regime', statutory: 'No', applyToAllEmployees: false },
    { id: 'ALW-04', name: 'Special Engineering Allowance', code: 'SPECIAL_ALW', percentage: 'Balancing Component', taxable: 'Fully Taxable', statutory: 'No', applyToAllEmployees: false },
    { id: 'ALW-05', name: 'High-Voltage Field Testing Hardship Allowance', code: 'FIELD_RISK', percentage: '₹6,000 / Site Month', monthlyAmount: 6000, taxable: 'Fully Taxable', statutory: 'No', applyToAllEmployees: false },
  ];

  const [allowanceRules, setAllowanceRules] = useState<AllowanceRule[]>(() => {
    try {
      const saved = localStorage.getItem('zkc_hrms_allowances_v1');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return defaultAllowanceRules;
  });

  const defaultEmployeeExpenses: EmployeeExpenseRecord[] = [
    { id: 'EXP-101', employeeId: 'EMP-1001', emp: 'Rajesh Sharma', category: 'Hardware Lab Consumables', amount: 8450, billDate: '2026-03-02', desc: 'Testing leads, banana plugs & thermal paste for CPRI test', status: 'Approved' },
    { id: 'EXP-102', employeeId: 'EMP-1003', emp: 'Amitabh Sen', category: 'Client Site Boarding', amount: 4800, billDate: '2026-03-10', desc: 'Hotel boarding during Turbhe MIDC high-voltage audit', status: 'Pending HOD' },
  ];

  const [employeeExpenses, setEmployeeExpenses] = useState<EmployeeExpenseRecord[]>(() => {
    let raw = defaultEmployeeExpenses;
    try {
      const saved = localStorage.getItem('zkc_hrms_expenses_v1');
      if (saved) raw = JSON.parse(saved);
    } catch {
      // ignore
    }
    return raw.map((exp) => {
      if (exp.branchId) return exp;
      const emp = initialEmployees.find((e) => e.id === exp.employeeId);
      const bId = emp?.branch || DEFAULT_PRIMARY_BRANCH_ID;
      return { ...exp, branchId: bId, branchName: exp.branchName || getBranchNameById(bId) };
    });
  });

  const defaultEmployeeLoans: EmployeeLoanRecord[] = [
    { id: 'LN-2026-01', employeeId: 'EMP-1003', emp: 'Amitabh Sen', type: 'Salary Advance', totalAmount: 30000, monthlyEmi: 2500, remaining: 17500, emiMonths: 12, status: 'Active', approvedBy: 'Finance Payroll Admin', approvalDate: '2026-01-15', appliedPayrollMonths: [] },
    { id: 'LN-2026-02', employeeId: 'EMP-1004', emp: 'Meenakshi Iyer', type: 'Emergency Medical Advance', totalAmount: 50000, monthlyEmi: 5000, remaining: 35000, emiMonths: 10, status: 'Active', approvedBy: 'Finance Payroll Admin', approvalDate: '2026-02-01', appliedPayrollMonths: [] },
  ];

  const [employeeLoans, setEmployeeLoans] = useState<EmployeeLoanRecord[]>(() => {
    let raw = defaultEmployeeLoans;
    try {
      const saved = localStorage.getItem('zkc_hrms_loans_v1');
      if (saved) raw = JSON.parse(saved);
    } catch {
      // ignore
    }
    return raw.map((ln) => {
      if (ln.branchId) return ln;
      const emp = initialEmployees.find((e) => e.id === ln.employeeId);
      const bId = emp?.branch || DEFAULT_PRIMARY_BRANCH_ID;
      return { ...ln, branchId: bId, branchName: ln.branchName || getBranchNameById(bId) };
    });
  });

  const [candidates, setCandidates] = useState<Candidate[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_candidates');
    if (saved) {
      try {
        const parsed: Candidate[] = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // If user has legacy 3-candidate demo data without enriched fields, merge new seeded ATS records
          const existingIds = new Set(parsed.map((c) => c.id));
          const initialById = new Map(initialCandidates.map((c) => [c.id, c]));
          const upgraded = parsed.map((c) => {
            const seed = initialById.get(c.id);
            return seed && !c.location ? { ...seed, stage: c.stage } : c;
          });
          const missing = initialCandidates.filter((c) => !existingIds.has(c.id));
          return parsed.length <= 3 ? [...upgraded, ...missing] : upgraded;
        }
      } catch {
        return initialCandidates;
      }
    }
    return initialCandidates;
  });

  const [tasks, setTasks] = useState<ProjectTask[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_tasks');
    if (saved) return JSON.parse(saved);
    return [
      ...initialProjectTasks.map((t) => ({ ...t, ...(enrichedTasksOverlay[t.id] || {}) })),
      ...additionalInitialTasks,
    ];
  });

  const [assets, setAssets] = useState<AssetRecord[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_assets');
    const raw: AssetRecord[] = saved ? JSON.parse(saved) : initialAssets;
    return raw.map((ast) => {
      if (ast.branchId) return ast;
      const assignedEmp = ast.assignedEmployeeId
        ? initialEmployees.find((e) => e.id === ast.assignedEmployeeId)
        : undefined;
      const resolvedFromLocation = resolveBranchIdFromName(ast.currentLocation);
      const bId = assignedEmp?.branch || resolvedFromLocation || DEFAULT_PRIMARY_BRANCH_ID;
      return {
        ...ast,
        branchId: bId,
        branchName: ast.branchName || getBranchNameById(bId),
      };
    });
  });

  const [announcements, setAnnouncements] = useState<Announcement[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_announcements');
    return saved ? JSON.parse(saved) : initialAnnouncements;
  });

  const [learningPrograms, setLearningPrograms] = useState<LearningProgram[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_learning_programs');
    return saved ? JSON.parse(saved) : initialLearningPrograms;
  });

  const addMonthsToIsoDate = (isoDate: string, months: number): string => {
    const parts = (isoDate || '').split('-').map(Number);
    if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
      const fallback = new Date();
      fallback.setMonth(fallback.getMonth() + months);
      return fallback.toISOString().split('T')[0];
    }
    const [year, month, day] = parts;
    const targetMonthIndex = month - 1 + months;
    const targetYear = year + Math.floor(targetMonthIndex / 12);
    const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
    const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
    const clampedDay = Math.min(day, lastDayOfTargetMonth);
    const mm = String(normalizedMonth + 1).padStart(2, '0');
    const dd = String(clampedDay).padStart(2, '0');
    return `${targetYear}-${mm}-${dd}`;
  };

  const buildProbationMilestones = (
    startDate: string,
    periodMonths: number,
    existing?: ProbationMilestone[],
    finalDone?: boolean
  ): ProbationMilestone[] => {
    const safePeriod = Math.max(1, periodMonths || 6);
    const todayStr = new Date().toISOString().split('T')[0];
    const baseTitles: { title: string; subtitle: string }[] = [
      { title: 'Probation Started & LMS Training', subtitle: 'Month 1 safety & policy LMS modules' },
      { title: 'Department & Technical LMS', subtitle: 'Month 2 role-specific LMS video modules' },
      { title: 'Probation Feedback', subtitle: 'Supervisor evaluation & feedback submission' },
      { title: 'Attendance Evaluation', subtitle: 'Attendance & punctuality evaluation' },
      { title: 'Final Review Readiness', subtitle: 'Training, feedback & attendance check' },
      { title: 'Final Review', subtitle: 'Final probation evaluation & Confirmation Form' },
    ];

    const items: ProbationMilestone[] = [];
    for (let m = 1; m <= safePeriod; m += 1) {
      const targetDate = addMonthsToIsoDate(startDate, m);
      let title = baseTitles[m - 1]?.title || `Extended Probation Month ${m}`;
      let subtitle = baseTitles[m - 1]?.subtitle || 'Extended probation improvement & review tracking';
      if (safePeriod === 3 && m === 2) {
        title = 'Probation Feedback & Attendance';
        subtitle = 'Manager feedback & attendance evaluation';
      } else if (safePeriod === 3 && m === 3) {
        title = 'Final Review';
        subtitle = 'Final probation evaluation & Confirmation Form';
      }
      const prev = existing?.find((x) => x.monthNumber === m);
      let status: ProbationMilestone['status'] = 'Upcoming';
      if (finalDone) {
        status = 'Completed';
      } else if (targetDate <= todayStr) {
        status = 'Completed';
      } else if (m === 1 || addMonthsToIsoDate(startDate, m - 1) <= todayStr) {
        status = 'In Progress';
      }
      items.push({
        id: prev?.id || `MS-${m}`,
        monthNumber: m,
        title,
        subtitle,
        targetDate,
        status: prev?.completedAt ? 'Completed' : status,
        completedAt: prev?.completedAt,
        notes: prev?.notes,
      });
    }

    const decisionTarget = addMonthsToIsoDate(startDate, safePeriod);
    items.push({
      id: 'MS-DECISION',
      monthNumber: safePeriod + 1,
      title: 'Final Review',
      subtitle: 'Final probation decision & completion',
      targetDate: decisionTarget,
      status: finalDone ? 'Completed' : decisionTarget <= todayStr ? 'In Progress' : 'Upcoming',
    });

    return items;
  };

  const buildDefaultProbationTrainings = (
    employeeId: string,
    startDate: string,
    isSeedCompletedExample: boolean
  ): ProbationTrainingAssignment[] => {
    const due1 = addMonthsToIsoDate(startDate, 1);
    const due2 = addMonthsToIsoDate(startDate, 2);
    const due4 = addMonthsToIsoDate(startDate, 4);

    const makeCourse = (
      idSuffix: string,
      courseId: string,
      trainingName: string,
      category: string,
      trainer: string,
      trainingType: ProbationTrainingAssignment['trainingType'],
      dueDate: string,
      duration: string,
      deliveryMode: ProbationTrainingAssignment['deliveryMode'],
      courseMaterials: string,
      assessmentTitle: string,
      passingScore: number,
      progressPercentage: number,
      score?: number,
      completedAt?: string
    ): ProbationTrainingAssignment => {
      const id = `PTR-${employeeId}-${idSuffix}`;
      const status: ProbationTrainingStatus =
        progressPercentage >= 100
          ? 'Completed'
          : progressPercentage > 0
          ? 'In Progress'
          : 'Not Started';
      return {
        id,
        courseId,
        trainingName,
        category,
        trainer,
        trainingType,
        startDate,
        dueDate,
        duration,
        deliveryMode,
        required: true,
        courseMaterials,
        assessmentTitle,
        score,
        passingScore,
        progressPercentage,
        status,
        videos: buildDefaultVideosForTraining(
          id,
          trainingName,
          trainingType,
          progressPercentage,
          completedAt
        ),
        assignedAt: startDate,
        assignedBy: 'System (Probation Auto-Enroll)',
        completedAt,
      };
    };

    return [
      makeCourse(
        '01',
        'CRS-01',
        'Safety Orientation',
        'Safety & High Voltage',
        'Rajesh Sharma',
        'Safety',
        due1,
        '62 min',
        'Online',
        'ZKC HV Substation & Lab Safety SOP Manual (ISO 17025)',
        'Electrical & Workplace Safety Assessment',
        80,
        isSeedCompletedExample ? 100 : 0,
        isSeedCompletedExample ? 92 : undefined,
        isSeedCompletedExample ? due1 : undefined
      ),
      makeCourse(
        '02',
        'CRS-03',
        'Company Policies',
        'Statutory & Corporate Ethics',
        'HR Compliance Lead',
        'Company Policy',
        due1,
        '38 min',
        'Online',
        'Employee Code of Conduct, POSH Act 2013 & Leave Handbook',
        'Corporate Policy & POSH Evaluation',
        80,
        isSeedCompletedExample ? 100 : 0,
        isSeedCompletedExample ? 88 : undefined,
        isSeedCompletedExample ? due1 : undefined
      ),
      makeCourse(
        '03',
        'CRS-02',
        'Department Training',
        'Department Operations',
        'Amitabh Sen',
        'Department Process',
        due2,
        '42 min',
        'Blended',
        'Department Standard Operating Procedures & Workflow Guide',
        'Department Process Practical Verification',
        75,
        isSeedCompletedExample ? 100 : 0,
        isSeedCompletedExample ? 85 : undefined,
        isSeedCompletedExample ? due2 : undefined
      ),
      makeCourse(
        '04',
        'CRS-02',
        'Technical Training',
        'Precision Metrology & Lab',
        'Amitabh Sen',
        'Technical & Lab',
        due2,
        '46 min',
        'Online',
        'Fluke & Megger Precision Calibration & Diagnostics Guide',
        'Technical Metrology Competency Quiz',
        80,
        isSeedCompletedExample ? 65 : 0
      ),
      makeCourse(
        '05',
        'CRS-04',
        'Advanced Lab & Quality Training',
        'ISO 17025 & Audit Readiness',
        'Chief Technical Auditor',
        'Mandatory Compliance',
        due4,
        '43 min',
        'Online',
        'Advanced Uncertainty Analysis & Client Site Audit Protocols',
        'Advanced Compliance Assessment',
        80,
        0
      ),
    ];
  };

  const buildProbationRecord = (
    emp: Employee | undefined,
    prog: EmployeeOnboardingProgress,
    defaultPeriodMonths = 6,
    startDateOverride?: string
  ): ProbationRecord => {
    const today = new Date().toISOString().split('T')[0];
    const joiningDate = emp?.joiningDate || prog.joiningDate || emp?.dateOfJoining || today;
    const probationStartDate = startDateOverride || joiningDate;
    const probationEndDate = addMonthsToIsoDate(probationStartDate, defaultPeriodMonths);
    const completionDate =
      prog.onboardingCompletedAt || prog.finalReviewCompletedAt || today;
    const isSeedAmitabh = prog.employeeId === 'EMP-1003';
    return {
      id: `PROB-${prog.employeeId}`,
      employeeId: prog.employeeId,
      employeeCode: emp?.employeeCode || prog.employeeCode,
      employeeName: emp?.fullName || prog.employeeName,
      joiningDate,
      department: emp?.department || prog.department,
      designation: emp?.designation || prog.designation,
      branch: emp?.branchName || prog.branchName || getBranchNameById(DEFAULT_PRIMARY_BRANCH_ID),
      reportingManager:
        emp?.reportingManager || prog.onboardingMetadata?.assignedManager || 'Reporting Manager',
      employmentType:
        emp?.employmentType === 'Contract' || emp?.employmentType === 'Intern'
          ? emp.employmentType
          : 'Probation',
      probationPeriodMonths: defaultPeriodMonths,
      probationStartDate,
      probationEndDate,
      probationStatus: 'On Track',
      onboardingStatus: 'Completed',
      onboardingCompletedAt: completionDate,
      probationStartedCompleted: false,
      milestones: buildProbationMilestones(probationStartDate, defaultPeriodMonths),
      trainings: buildDefaultProbationTrainings(prog.employeeId, probationStartDate, isSeedAmitabh),
      feedbacks: [],
      extensionHistory: [],
      auditHistory: [
        {
          id: `PAUD-${prog.employeeId}-INIT`,
          timestamp: `${completionDate} 17:30`,
          stage: 'Probation Started',
          action: 'Provisioning Accepted & Probation Started',
          actor: prog.finalReviewCompletedBy || 'HR Administration',
          details: `Probation tracking activated (${defaultPeriodMonths} Months: ${probationStartDate} → ${probationEndDate}) with Probation LMS courses.`,
        },
      ],
    };
  };

  const mergeSyncProbationRecords = (
    existingRecords: ProbationRecord[],
    empList: Employee[],
    onbList: EmployeeOnboardingProgress[],
    provList: EmployeeProvisioningRecord[]
  ): ProbationRecord[] => {
    const seenEmployeeIds = new Set<string>();
    const existingByEmpId = new Map<string, ProbationRecord>();
    existingRecords.forEach((rec) => {
      if (rec.employeeId && !existingByEmpId.has(rec.employeeId)) {
        existingByEmpId.set(rec.employeeId, rec);
      }
    });
    const provByEmpId = new Map<string, EmployeeProvisioningRecord>();
    provList.forEach((p) => {
      if (p.employeeId && !provByEmpId.has(p.employeeId)) {
        provByEmpId.set(p.employeeId, p);
      }
    });

    const synced: ProbationRecord[] = [];
    onbList.forEach((prog) => {
      if (!isOnboardingProgressCompleted(prog)) return;
      const provRec = provByEmpId.get(prog.employeeId);
      // Provisioning Approval Gate: only employees with Accepted provisioning enter Active Probation
      if (!provRec || provRec.approvalStatus !== 'Accepted') return;
      if (seenEmployeeIds.has(prog.employeeId)) return;
      seenEmployeeIds.add(prog.employeeId);

      const emp = empList.find((e) => e.id === prog.employeeId);
      const prevRec = existingByEmpId.get(prog.employeeId);

      if (prevRec) {
        const { midReview: _legacyMid, ...cleanPrev } = prevRec as ProbationRecord & { midReview?: unknown };
        const joiningDate =
          emp?.joiningDate || prog.joiningDate || emp?.dateOfJoining || prevRec.joiningDate;
        const periodMonths = prevRec.probationPeriodMonths || 6;
        const startDate = prevRec.probationStartDate || provRec.acceptedAt || joiningDate;
        const endDate = prevRec.probationEndDate || addMonthsToIsoDate(startDate, periodMonths);
        const isConfirmed = prevRec.probationStatus === 'Confirmed Full-Time';
        const rawTrainings =
          prevRec.trainings && prevRec.trainings.length > 0
            ? prevRec.trainings
            : buildDefaultProbationTrainings(prog.employeeId, startDate, prog.employeeId === 'EMP-1003');
        const trainings = rawTrainings.map((tr) => ({
          ...tr,
          required: tr.required ?? true,
          videos:
            tr.videos && tr.videos.length > 0
              ? tr.videos
              : buildDefaultVideosForTraining(
                  tr.id,
                  tr.trainingName,
                  tr.trainingType,
                  tr.progressPercentage,
                  tr.completedAt
                ),
        }));
        const milestones = buildProbationMilestones(
          startDate,
          periodMonths,
          prevRec.milestones,
          isConfirmed
        );

        synced.push({
          ...cleanPrev,
          id: prevRec.id || `PROB-${prog.employeeId}`,
          employeeId: prog.employeeId,
          employeeCode: emp?.employeeCode || prog.employeeCode || prevRec.employeeCode,
          employeeName: emp?.fullName || prog.employeeName || prevRec.employeeName,
          joiningDate,
          department: emp?.department || prog.department || prevRec.department,
          designation: emp?.designation || prog.designation || prevRec.designation,
          branch: emp?.branchName || prog.branchName || prevRec.branch,
          reportingManager:
            emp?.reportingManager ||
            prog.onboardingMetadata?.assignedManager ||
            prevRec.reportingManager,
          employmentType: isConfirmed
            ? 'Full-time'
            : emp?.employmentType === 'Contract' || emp?.employmentType === 'Intern'
            ? emp.employmentType
            : 'Probation',
          probationPeriodMonths: periodMonths,
          probationStartDate: startDate,
          probationEndDate: endDate,
          onboardingStatus: 'Completed',
          onboardingCompletedAt:
            prog.onboardingCompletedAt || prog.finalReviewCompletedAt || prevRec.onboardingCompletedAt,
          probationStartedCompleted: isConfirmed
            ? true
            : Boolean(prevRec.probationStartedCompleted),
          probationStartedCompletedAt: prevRec.probationStartedCompletedAt,
          milestones,
          trainings,
          feedbacks: (prevRec.feedbacks || []).filter(
            (fb) => isConfirmed || fb.id !== 'PFB-SEED-1003'
          ),
          extensionHistory: prevRec.extensionHistory || [],
          auditHistory:
            prevRec.auditHistory && prevRec.auditHistory.length > 0
              ? prevRec.auditHistory
              : [
                  {
                    id: `PAUD-${prog.employeeId}-SYNC`,
                    timestamp: `${prog.onboardingCompletedAt || startDate} 10:00`,
                    stage: 'Probation Started',
                    action: 'Provisioning Accepted & Synced',
                    actor: 'System',
                    details: `Probation record synced for ${emp?.fullName || prog.employeeName}.`,
                  },
                ],
        });
      } else {
        synced.push(buildProbationRecord(emp, prog, 6, provRec.acceptedAt || prog.joiningDate));
      }
    });

    return synced;
  };

  const [provisioningRecords, setProvisioningRecords] = useState<EmployeeProvisioningRecord[]>(() => {
    try {
      const saved = localStorage.getItem('zkc_hrms_provisioning_records');
      if (saved) {
        const parsed: EmployeeProvisioningRecord[] = JSON.parse(saved);
        return parsed.map((rec) => ({
          ...rec,
          approvalStatus:
            rec.approvalStatus ||
            (rec.provisioningStatus === 'Provisioned' ? 'Accepted' : 'Pending Approval'),
        }));
      }
    } catch {
      // fall back to initial seeds
    }
    return initialProvisioningRecords;
  });

  const [probationRecords, setProbationRecords] = useState<ProbationRecord[]>(() => {
    let savedRecords: ProbationRecord[] = [];
    try {
      const saved = localStorage.getItem('zkc_hrms_probation_records');
      if (saved) savedRecords = JSON.parse(saved);
    } catch {
      savedRecords = [];
    }
    return mergeSyncProbationRecords(savedRecords, employees, onboardingProgressList, provisioningRecords);
  });

  const [lmsCourses, setLmsCourses] = useState<LMSCourse[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_lms_courses');
    return saved ? JSON.parse(saved) : initialLMSCourses;
  });

  const [lmsTrainers, setLmsTrainers] = useState<LMSTrainer[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_lms_trainers');
    return saved ? JSON.parse(saved) : initialLMSTrainers;
  });

  const [lmsTrainingSessions, setLmsTrainingSessions] = useState<LMSTrainingSession[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_lms_sessions');
    return saved ? JSON.parse(saved) : initialLMSTrainingSessions;
  });

  const [lmsQuizResults, setLmsQuizResults] = useState<LMSQuizResultRecord[]>(() => {
    try {
      const saved = localStorage.getItem('zkc_hrms_lms_quiz_results');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // fallback cleanly
    }
    return [];
  });

  const [documentCategories, setDocumentCategories] = useState<DocumentCategory[]>(() => {
    try {
      const saved = localStorage.getItem('zkc_hrms_doc_categories');
      return normalizeDocumentCategories(saved ? JSON.parse(saved) : null);
    } catch {
      return normalizeDocumentCategories(null);
    }
  });

  const [vaultDocuments, setVaultDocuments] = useState<VaultDocumentRecord[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_vault_documents');
    return saved ? JSON.parse(saved) : initialVaultDocuments;
  });

  const [celebrations] = useState<Celebration[]>(initialCelebrations);

  const [birthdayTemplates, setBirthdayTemplates] = useState<BirthdayTemplate[]>(() => {
    try {
      const saved = localStorage.getItem(BIRTHDAY_TEMPLATES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.filter(
            (t): t is BirthdayTemplate =>
              Boolean(
                t &&
                  typeof t.id === 'string' &&
                  typeof t.name === 'string' &&
                  typeof t.message === 'string' &&
                  t.designConfig
              )
          );
        }
      }
    } catch {
      // Fallback to built-in reusable birthday templates
    }
    return buildDefaultBirthdayTemplates();
  });

  const [birthdayCardHistory, setBirthdayCardHistory] = useState<BirthdayCardHistoryRecord[]>(() => {
    try {
      const saved = localStorage.getItem(BIRTHDAY_CARDS_HISTORY_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (c): c is BirthdayCardHistoryRecord =>
              Boolean(
                c &&
                  typeof c.id === 'string' &&
                  typeof c.birthdayEventId === 'string' &&
                  typeof c.employeeId === 'string' &&
                  typeof c.templateId === 'string' &&
                  typeof c.renderedMessage === 'string'
              )
          );
        }
      }
    } catch {
      // Fallback to empty persisted birthday card history
    }
    return [];
  });

  const [birthdayWishes, setBirthdayWishes] = useState<BirthdayWish[]>(() => {
    try {
      const saved = localStorage.getItem('zkc_hrms_birthday_wishes_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (w): w is BirthdayWish =>
              Boolean(
                w &&
                  typeof w.id === 'string' &&
                  typeof w.birthdayEmployeeId === 'string' &&
                  typeof w.senderEmployeeId === 'string' &&
                  typeof w.message === 'string'
              )
          );
        }
      }
    } catch {
      // Fallback to empty persisted birthday wishes list
    }
    return [];
  });

  const [calendarFocusTarget, setCalendarFocusTarget] = useState<CalendarFocusTarget | null>(null);

  // Employee Mapping Master & Persisted State (linked strictly via canonical Employee.id)
  const departmentMaster = useMemo(() => buildDepartmentMaster(employees), [employees]);
  const designationMaster = useMemo(
    () => buildDesignationMaster(employees, departmentMaster),
    [employees, departmentMaster]
  );

  const [employeeMappings, setEmployeeMappings] = useState<Record<string, EmployeeMappingRecord>>(() => {
    try {
      const saved = localStorage.getItem(EMPLOYEE_MAPPINGS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, EmployeeMappingRecord>;
        }
      }
    } catch {
      // Fallback to dynamic migration from existing employees
    }
    return {};
  });

  const [employeeMappingHistory, setEmployeeMappingHistory] = useState<EmployeeMappingHistoryEntry[]>(() => {
    try {
      const saved = localStorage.getItem(EMPLOYEE_MAPPING_HISTORY_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed as EmployeeMappingHistoryEntry[];
        }
      }
    } catch {
      // Fallback to empty mapping history
    }
    return [];
  });

  const [employeeMappingFocusTarget, setEmployeeMappingFocusTarget] =
    useState<EmployeeMappingFocusTarget | null>(null);

  const [companyEvents, setCompanyEvents] = useState<CompanyCalendarEvent[]>(() => {
    try {
      const saved = localStorage.getItem('zkc_hrms_company_calendar_events_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (ev): ev is CompanyCalendarEvent =>
              Boolean(ev && typeof ev.id === 'string' && typeof ev.name === 'string' && typeof ev.startDate === 'string')
          );
        }
      }
    } catch {
      // Fallback cleanly
    }
    return [];
  });

  const [helpdeskTickets, setHelpdeskTickets] = useState<HelpdeskTicket[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_helpdesk');
    return saved ? JSON.parse(saved) : initialHelpdeskTickets;
  });

  const [resignations, setResignations] = useState<ResignationExit[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_resignations');
    return saved ? JSON.parse(saved) : initialResignations;
  });

  const [defaultRatePerKm, setDefaultRatePerKmState] = useState<number>(() => {
    const saved = localStorage.getItem('zkc_hrms_rate_km');
    return saved ? Number(saved) : 12;
  });

  const [statutoryPayrollConfig, setStatutoryPayrollConfigState] = useState<StatutoryPayrollConfig>(() => {
    try {
      const saved = localStorage.getItem('zkc_hrms_statutory_payroll_config_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        return { ...DEFAULT_STATUTORY_CONFIG, ...parsed };
      }
    } catch {
      // ignore malformed stored config
    }
    return DEFAULT_STATUTORY_CONFIG;
  });

  const [companySalaryPolicy, setCompanySalaryPolicyState] = useState<CompanySalaryPolicy>(
    DEFAULT_COMPANY_SALARY_POLICY
  );

  // Performance & OKR Entities with localStorage
  const [performanceCycles, setPerformanceCycles] = useState<PerformanceCycle[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_performance_cycles');
    return saved ? JSON.parse(saved) : initialPerformanceCycles;
  });

  const [activePerformanceCycleId, setActivePerformanceCycleId] = useState<string>(() => {
    const saved = localStorage.getItem('zkc_hrms_active_cycle_id');
    return saved || 'CYCLE-2026-27';
  });

  const [employeeGoals, setEmployeeGoals] = useState<EmployeeGoal[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_employee_goals');
    return saved ? JSON.parse(saved) : initialEmployeeGoals;
  });

  const [kpiTemplates, setKpiTemplates] = useState<KPITemplate[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_kpi_templates');
    return saved ? JSON.parse(saved) : initialKPITemplates;
  });

  const [quarterlyReviews, setQuarterlyReviews] = useState<EmployeeQuarterlyReview[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_quarterly_reviews');
    return saved ? JSON.parse(saved) : initialQuarterlyReviews;
  });

  const [annualAppraisals, setAnnualAppraisals] = useState<EmployeeAnnualAppraisal[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_annual_appraisals');
    return saved ? JSON.parse(saved) : initialAnnualAppraisals;
  });

  const [feedback360Requests, setFeedback360Requests] = useState<Feedback360Request[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_360_requests');
    return saved ? JSON.parse(saved) : initial360Requests;
  });

  const [performancePIPs, setPerformancePIPs] = useState<PerformancePIP[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_performance_pips');
    return saved ? JSON.parse(saved) : initialPIPs;
  });

  const [promotionRecommendations, setPromotionRecommendations] = useState<PromotionRecommendation[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_promotions');
    return saved ? JSON.parse(saved) : initialPromotions;
  });

  const [performanceAuditLogs, setPerformanceAuditLogs] = useState<PerformanceAuditLog[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_performance_audit');
    return saved ? JSON.parse(saved) : initialPerformanceAuditLogs;
  });

  const [performanceNotifications, setPerformanceNotifications] = useState<PerformanceNotification[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_performance_notifications');
    return saved ? JSON.parse(saved) : initialPerformanceNotifications;
  });

  // Time & Attendance Interconnected Entities
  const [shifts, setShifts] = useState<ShiftDefinition[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_shifts');
    const list: ShiftDefinition[] = saved ? JSON.parse(saved) : initialShifts;
    return list.map((s) =>
      s.applicableBranch !== 'all' && !isCanonicalActiveBranchId(s.applicableBranch)
        ? { ...s, applicableBranch: DEFAULT_PRIMARY_BRANCH_ID }
        : s
    );
  });

  const [shiftAssignments, setShiftAssignments] = useState<ShiftAssignmentHistory[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_shift_assignments');
    return saved ? JSON.parse(saved) : initialShiftAssignments;
  });

  const [holidays, setHolidays] = useState<HolidayItem[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_holidays');
    const list: HolidayItem[] = saved ? JSON.parse(saved) : initialHolidays;
    return list.map((h) =>
      h.branch !== 'all' && !isCanonicalActiveBranchId(h.branch)
        ? { ...h, branch: DEFAULT_PRIMARY_BRANCH_ID }
        : h
    );
  });

  const [leavePolicies, setLeavePolicies] = useState<LeavePolicyConfig[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_leave_policies');
    return saved ? JSON.parse(saved) : initialLeavePolicies;
  });

  const [attendanceCorrections, setAttendanceCorrections] = useState<AttendanceCorrectionRequest[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_attendance_corrections');
    return saved ? JSON.parse(saved) : initialAttendanceCorrections;
  });

  const [kioskDevices, setKioskDevices] = useState<KioskDevice[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_kiosk_devices');
    const list: KioskDevice[] = saved ? JSON.parse(saved) : initialKioskDevices;
    return list.map((k, idx) => {
      if (isCanonicalActiveBranchId(k.branch)) return k;
      const activeList = getActiveCanonicalBranches();
      const targetBranch = activeList[idx % activeList.length]?.id || DEFAULT_PRIMARY_BRANCH_ID;
      return { ...k, branch: targetBranch };
    });
  });

  const [timeAttendanceAudits, setTimeAttendanceAudits] = useState<TimeAttendanceAuditEntry[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_ta_audits');
    return saved ? JSON.parse(saved) : initialTimeAttendanceAudits;
  });

  const [timeAttendanceNotifications, setTimeAttendanceNotifications] = useState<TimeAttendanceNotification[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_ta_notifications');
    return saved ? JSON.parse(saved) : initialTimeAttendanceNotifications;
  });

  // Field Operations & Projects/Lab Interconnected Entities
  const [projects, setProjects] = useState<ProjectRecord[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_projects');
    return saved ? JSON.parse(saved) : initialProjects;
  });

  const [projectDocuments, setProjectDocuments] = useState<ProjectDocumentItem[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_project_documents');
    return saved ? JSON.parse(saved) : initialProjectDocuments;
  });

  const [sites, setSites] = useState<SiteLocation[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_sites');
    return saved ? JSON.parse(saved) : initialSites;
  });

  const [gpsTelemetry, setGpsTelemetry] = useState<GPSTelemetryRecord[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_gps_telemetry');
    return saved ? JSON.parse(saved) : initialGpsTelemetry;
  });

  const [gpsRouteHistory, setGpsRouteHistory] = useState<GPSRouteHistoryEntry[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_gps_route_history');
    return saved ? JSON.parse(saved) : initialGpsRouteHistory;
  });

  const [geofenceEvents, setGeofenceEvents] = useState<GeofenceEventLog[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_geofence_events');
    return saved ? JSON.parse(saved) : initialGeofenceEvents;
  });

  const [workActivities, setWorkActivities] = useState<WorkActivityLog[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_work_activities');
    return saved ? JSON.parse(saved) : initialWorkActivities;
  });

  const [privacyConfigs, setPrivacyConfigs] = useState<Record<string, ActivityPrivacyConfig>>(() => {
    const saved = localStorage.getItem('zkc_hrms_privacy_configs');
    return saved ? JSON.parse(saved) : initialPrivacyConfigs;
  });

  const [calibrationRecords, setCalibrationRecords] = useState<CalibrationRecord[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_calibration_records');
    return saved ? JSON.parse(saved) : initialCalibrationRecords;
  });

  const [toolCustodyHistory, setToolCustodyHistory] = useState<ToolCustodyHistory[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_tool_custody_history');
    return saved ? JSON.parse(saved) : initialToolCustodyHistory;
  });

  const [toolMaintenanceRecords, setToolMaintenanceRecords] = useState<ToolMaintenanceRecord[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_tool_maintenance');
    return saved ? JSON.parse(saved) : initialToolMaintenanceRecords;
  });

  const [assetAssignmentHistory, setAssetAssignmentHistory] = useState<AssetAssignmentHistory[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_asset_history');
    return saved ? JSON.parse(saved) : initialAssetAssignmentHistory;
  });

  const [fieldOpsAudits, setFieldOpsAudits] = useState<FieldOpsAuditEntry[]>(() => {
    const saved = localStorage.getItem('zkc_hrms_field_ops_audits');
    return saved ? JSON.parse(saved) : initialFieldOpsAudits;
  });

  // Toasts
  const [toasts, setToasts] = useState<ToastNotification[]>([]);

  // Sync to localStorage
  useEffect(() => {
    localStorage.setItem('zkc_hrms_employees', JSON.stringify(employees));
  }, [employees]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_attendance', JSON.stringify(attendance));
  }, [attendance]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_leave_requests', JSON.stringify(leaveRequests));
  }, [leaveRequests]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_leave_balances', JSON.stringify(leaveBalances));
  }, [leaveBalances]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_electrical_tools', JSON.stringify(electricalTools));
  }, [electricalTools]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_tool_gate_passes', JSON.stringify(toolGatePasses));
  }, [toolGatePasses]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_site_visits', JSON.stringify(siteVisits));
  }, [siteVisits]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_staff_movements', JSON.stringify(staffMovements));
  }, [staffMovements]);

  useEffect(() => {
    localStorage.setItem(ATTENDANCE_RULES_STORAGE_KEY, JSON.stringify(attendanceRules));
  }, [attendanceRules]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_doc_types', JSON.stringify(hrDocumentTypes));
  }, [hrDocumentTypes]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_documents', JSON.stringify(hrDocuments));
  }, [hrDocuments]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_payroll', JSON.stringify(payroll));
  }, [payroll]);

  // Ensure the current system month has real calculated, approved, and UNPAID (Ready to Pay) payroll records
  // for all active employees who do not yet have one — never modifying historical months or already-paid records.
  useEffect(() => {
    const currentMonth = getCurrentPayrollMonthLabel();
    const existingForCurrentMonth = payroll.filter((p) => p.monthYear === currentMonth);
    const existingEmpIds = new Set(existingForCurrentMonth.map((p) => p.employeeId));

    const missingActiveEmployees = employees.filter(
      (emp) => emp.status !== 'Exited' && emp.status !== 'Terminated' && !existingEmpIds.has(emp.id)
    );
    if (missingActiveEmployees.length === 0) return;

    const todayIso = new Date().toISOString().split('T')[0];
    const runId = `PRUN-${currentMonth.replace(/\s+/g, '-').toUpperCase()}-ALL`;

    const computedReadyRecords: PayrollRecord[] = missingActiveEmployees.map((emp) => {
      const empResignation = resignations.find((r) => r.employeeId === emp.id);
      const computed = computeEmployeePayrollRecord({
        employee: emp,
        monthYear: currentMonth,
        revisions: salaryRevisions,
        adjustments: payrollAdjustments,
        loans: employeeLoans,
        allowanceRules,
        attendance,
        attendanceRules,
        leaveRequests,
        generatedBy: 'HR & Finance System',
        payRunId: runId,
        initialStatus: 'Finalized',
        employeeMapping: employeeMappings[emp.id],
        statutoryConfig: statutoryPayrollConfig,
        lastWorkingDay: empResignation?.lastWorkingDay,
      });
      return {
        ...computed,
        status: 'Finalized',
        isFinalized: true,
        approvedBy: 'HR & Finance Verification',
        approvedAt: todayIso,
        finalizedBy: 'HR & Finance Verification',
        finalizedAt: todayIso,
        disbursementDate: undefined,
      };
    });

    const nextPayroll = [...computedReadyRecords, ...payroll];
    setPayroll(nextPayroll);

    const allCurrentMonthRecs = nextPayroll.filter((p) => p.monthYear === currentMonth);
    const paidIds = new Set(
      salaryPayments
        .filter((sp) => sp.payPeriod === currentMonth && sp.paymentStatus === 'Paid')
        .map((sp) => sp.payrollId)
    );
    const paidCount = allCurrentMonthRecs.filter(
      (r) => paidIds.has(r.id) || r.status === 'Paid' || r.status === 'Disbursed'
    ).length;

    setPayrollRuns((prev) => {
      const hasExistingRun = prev.some((r) => r.monthYear === currentMonth && r.branchId === 'all');
      const runSummary: PayrollRun = {
        id: runId,
        monthYear: currentMonth,
        branchId: 'all',
        branchName: 'All Branches',
        status:
          paidCount === allCurrentMonthRecs.length && allCurrentMonthRecs.length > 0
            ? 'Paid'
            : paidCount > 0
            ? 'Partially Paid'
            : 'Finalized',
        employeeCount: allCurrentMonthRecs.length,
        totalGross: allCurrentMonthRecs.reduce((s, r) => s + r.grossEarnings, 0),
        totalDeductions: allCurrentMonthRecs.reduce((s, r) => s + r.totalDeductions, 0),
        totalNetPay: allCurrentMonthRecs.reduce((s, r) => s + r.netSalary, 0),
        paidCount,
        pendingPaymentCount: Math.max(0, allCurrentMonthRecs.length - paidCount),
        createdBy: 'HR & Finance System',
        createdAt: todayIso,
        calculatedBy: 'HR & Finance System',
        calculatedAt: todayIso,
        approvedBy: 'HR & Finance Verification',
        approvedAt: todayIso,
        finalizedBy: 'HR & Finance Verification',
        finalizedAt: todayIso,
        updatedAt: new Date().toISOString(),
      };
      if (hasExistingRun) {
        return prev.map((r) => (r.monthYear === currentMonth && r.branchId === 'all' ? runSummary : r));
      }
      return [runSummary, ...prev];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_salary_revisions_v1', JSON.stringify(salaryRevisions));
  }, [salaryRevisions]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_payroll_adjustments_v1', JSON.stringify(payrollAdjustments));
  }, [payrollAdjustments]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_salary_payments_v1', JSON.stringify(salaryPayments));
  }, [salaryPayments]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_payment_batches_v1', JSON.stringify(paymentBatches));
  }, [paymentBatches]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_company_bank_accounts_v1', JSON.stringify(companyBankAccounts));
  }, [companyBankAccounts]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_payroll_runs_v1', JSON.stringify(payrollRuns));
  }, [payrollRuns]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_payroll_audit_v1', JSON.stringify(payrollAuditLogs));
  }, [payrollAuditLogs]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_allowances_v1', JSON.stringify(allowanceRules));
  }, [allowanceRules]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_expenses_v1', JSON.stringify(employeeExpenses));
  }, [employeeExpenses]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_loans_v1', JSON.stringify(employeeLoans));
  }, [employeeLoans]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_candidates', JSON.stringify(candidates));
  }, [candidates]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_tasks', JSON.stringify(tasks));
  }, [tasks]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_assets', JSON.stringify(assets));
  }, [assets]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_announcements', JSON.stringify(announcements));
  }, [announcements]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_learning_programs', JSON.stringify(learningPrograms));
  }, [learningPrograms]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_onboarding_progress', JSON.stringify(onboardingProgressList));
  }, [onboardingProgressList]);

  useEffect(() => {
    setProbationRecords((prev) => {
      const next = mergeSyncProbationRecords(prev, employees, onboardingProgressList, provisioningRecords);
      if (JSON.stringify(prev) === JSON.stringify(next)) return prev;
      return next;
    });
  }, [employees, onboardingProgressList, provisioningRecords]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_probation_records', JSON.stringify(probationRecords));
  }, [probationRecords]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_provisioning_records', JSON.stringify(provisioningRecords));
  }, [provisioningRecords]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_lms_courses', JSON.stringify(lmsCourses));
  }, [lmsCourses]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_lms_trainers', JSON.stringify(lmsTrainers));
  }, [lmsTrainers]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_lms_sessions', JSON.stringify(lmsTrainingSessions));
  }, [lmsTrainingSessions]);

  useEffect(() => {
    try {
      localStorage.setItem('zkc_hrms_lms_quiz_results', JSON.stringify(lmsQuizResults));
    } catch {
      // storage full handled gracefully
    }
  }, [lmsQuizResults]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_doc_categories', JSON.stringify(documentCategories));
  }, [documentCategories]);

  useEffect(() => {
    try {
      localStorage.setItem('zkc_hrms_vault_documents', JSON.stringify(vaultDocuments));
    } catch {
      showToast(
        'error',
        'Browser storage capacity is insufficient to save the uploaded document. Please remove unused files or upload a smaller file.',
        'Storage Quota Exceeded'
      );
    }
  }, [vaultDocuments]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_helpdesk', JSON.stringify(helpdeskTickets));
  }, [helpdeskTickets]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_resignations', JSON.stringify(resignations));
  }, [resignations]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_performance_cycles', JSON.stringify(performanceCycles));
  }, [performanceCycles]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_active_cycle_id', activePerformanceCycleId);
  }, [activePerformanceCycleId]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_employee_goals', JSON.stringify(employeeGoals));
  }, [employeeGoals]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_kpi_templates', JSON.stringify(kpiTemplates));
  }, [kpiTemplates]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_quarterly_reviews', JSON.stringify(quarterlyReviews));
  }, [quarterlyReviews]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_annual_appraisals', JSON.stringify(annualAppraisals));
  }, [annualAppraisals]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_360_requests', JSON.stringify(feedback360Requests));
  }, [feedback360Requests]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_performance_pips', JSON.stringify(performancePIPs));
  }, [performancePIPs]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_promotions', JSON.stringify(promotionRecommendations));
  }, [promotionRecommendations]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_performance_audit', JSON.stringify(performanceAuditLogs));
  }, [performanceAuditLogs]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_performance_notifications', JSON.stringify(performanceNotifications));
  }, [performanceNotifications]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_shifts', JSON.stringify(shifts));
  }, [shifts]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_shift_assignments', JSON.stringify(shiftAssignments));
  }, [shiftAssignments]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_holidays', JSON.stringify(holidays));
  }, [holidays]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_leave_policies', JSON.stringify(leavePolicies));
  }, [leavePolicies]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_attendance_corrections', JSON.stringify(attendanceCorrections));
  }, [attendanceCorrections]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_kiosk_devices', JSON.stringify(kioskDevices));
  }, [kioskDevices]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_ta_audits', JSON.stringify(timeAttendanceAudits));
  }, [timeAttendanceAudits]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_ta_notifications', JSON.stringify(timeAttendanceNotifications));
  }, [timeAttendanceNotifications]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_projects', JSON.stringify(projects));
  }, [projects]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_project_documents', JSON.stringify(projectDocuments));
  }, [projectDocuments]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_sites', JSON.stringify(sites));
  }, [sites]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_gps_telemetry', JSON.stringify(gpsTelemetry));
  }, [gpsTelemetry]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_gps_route_history', JSON.stringify(gpsRouteHistory));
  }, [gpsRouteHistory]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_geofence_events', JSON.stringify(geofenceEvents));
  }, [geofenceEvents]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_work_activities', JSON.stringify(workActivities));
  }, [workActivities]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_privacy_configs', JSON.stringify(privacyConfigs));
  }, [privacyConfigs]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_calibration_records', JSON.stringify(calibrationRecords));
  }, [calibrationRecords]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_tool_custody_history', JSON.stringify(toolCustodyHistory));
  }, [toolCustodyHistory]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_tool_maintenance', JSON.stringify(toolMaintenanceRecords));
  }, [toolMaintenanceRecords]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_asset_history', JSON.stringify(assetAssignmentHistory));
  }, [assetAssignmentHistory]);

  useEffect(() => {
    localStorage.setItem('zkc_hrms_field_ops_audits', JSON.stringify(fieldOpsAudits));
  }, [fieldOpsAudits]);

  useEffect(() => {
    try {
      localStorage.setItem(BIRTHDAY_TEMPLATES_STORAGE_KEY, JSON.stringify(birthdayTemplates));
    } catch {
      // Ignore storage quota errors safely
    }
  }, [birthdayTemplates]);

  useEffect(() => {
    try {
      localStorage.setItem(BIRTHDAY_CARDS_HISTORY_STORAGE_KEY, JSON.stringify(birthdayCardHistory));
    } catch {
      // Ignore storage quota errors safely
    }
  }, [birthdayCardHistory]);

  // =========================================================================
  // SERVER-SIDE SQL DATABASE HYDRATION & PERSISTENCE (/api/v1/bootstrap & /collections)
  // Makes backend relational SQLite the authoritative persistent store across sessions/browsers.
  // =========================================================================
  const serverHydratedRef = useRef<boolean>(false);
  const syncTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const scheduleServerCollectionSync = (collectionKey: string, payload: unknown) => {
    if (!serverHydratedRef.current || !getAccessToken()) return;
    if (syncTimersRef.current[collectionKey]) {
      clearTimeout(syncTimersRef.current[collectionKey]);
    }
    syncTimersRef.current[collectionKey] = setTimeout(() => {
      void syncCollectionToServer(collectionKey, payload);
    }, 350);
  };

  useEffect(() => {
    if (!authUser || !getAccessToken()) {
      serverHydratedRef.current = false;
      return;
    }

    let cancelled = false;
    const hydrateFromServerDb = async () => {
      const res = await apiRequest<{
        collections?: Record<string, unknown>;
        rolePermissions?: AllRolesPermissionState;
        salaryPolicy?: CompanySalaryPolicy;
      }>('/api/v1/bootstrap');
      if (cancelled || !res.ok || !res.data) return;

      const cols = res.data.collections || {};
      if (res.data.salaryPolicy) {
        setCompanySalaryPolicyState({
          ...DEFAULT_COMPANY_SALARY_POLICY,
          ...res.data.salaryPolicy,
        });
      }
      if (Array.isArray(cols.employees) && cols.employees.length > 0) {
        setEmployees(cols.employees as Employee[]);
      }
      if (Array.isArray(cols.attendance)) setAttendance(cols.attendance as AttendanceRecord[]);
      if (Array.isArray(cols.leaveRequests)) setLeaveRequests(cols.leaveRequests as LeaveRequest[]);
      if (cols.leaveBalances && typeof cols.leaveBalances === 'object') {
        setLeaveBalances(cols.leaveBalances as Record<string, LeaveBalance>);
      }
      if (Array.isArray(cols.staffMovements)) setStaffMovements(cols.staffMovements as StaffMovementPass[]);
      if (Array.isArray(cols.payroll)) setPayroll(cols.payroll as PayrollRecord[]);
      if (Array.isArray(cols.payrollRuns)) setPayrollRuns(cols.payrollRuns as PayrollRun[]);
      if (Array.isArray(cols.payrollAdjustments)) setPayrollAdjustments(cols.payrollAdjustments as PayrollAdjustment[]);
      if (Array.isArray(cols.salaryRevisions)) setSalaryRevisions(cols.salaryRevisions as SalaryRevisionRecord[]);
      if (Array.isArray(cols.salaryPayments)) setSalaryPayments(cols.salaryPayments as SalaryPaymentRecord[]);
      if (Array.isArray(cols.paymentBatches)) setPaymentBatches(cols.paymentBatches as PaymentBatch[]);
      if (Array.isArray(cols.companyBankAccounts)) setCompanyBankAccounts(cols.companyBankAccounts as CompanyBankAccount[]);
      if (Array.isArray(cols.allowanceRules)) setAllowanceRules(cols.allowanceRules as AllowanceRule[]);
      if (Array.isArray(cols.employeeExpenses)) setEmployeeExpenses(cols.employeeExpenses as EmployeeExpenseRecord[]);
      if (Array.isArray(cols.employeeLoans)) setEmployeeLoans(cols.employeeLoans as EmployeeLoanRecord[]);
      if (Array.isArray(cols.candidates)) setCandidates(cols.candidates as Candidate[]);
      if (Array.isArray(cols.assets)) setAssets(cols.assets as AssetRecord[]);
      if (Array.isArray(cols.onboardingProgressList)) {
        setOnboardingProgressList(cols.onboardingProgressList as EmployeeOnboardingProgress[]);
      }
      if (Array.isArray(cols.provisioningRecords)) {
        setProvisioningRecords(cols.provisioningRecords as EmployeeProvisioningRecord[]);
      }
      if (Array.isArray(cols.probationRecords)) setProbationRecords(cols.probationRecords as ProbationRecord[]);
      if (Array.isArray(cols.vaultDocuments)) setVaultDocuments(cols.vaultDocuments as VaultDocumentRecord[]);
      if (Array.isArray(cols.resignations)) setResignations(cols.resignations as ResignationExit[]);
      if (Array.isArray(cols.helpdeskTickets)) setHelpdeskTickets(cols.helpdeskTickets as HelpdeskTicket[]);
      if (Array.isArray(cols.shifts)) setShifts(cols.shifts as ShiftDefinition[]);
      if (Array.isArray(cols.holidays)) setHolidays(cols.holidays as HolidayItem[]);
      if (Array.isArray(cols.lmsCourses)) setLmsCourses(cols.lmsCourses as LMSCourse[]);
      if (Array.isArray(cols.lmsTrainers)) setLmsTrainers(cols.lmsTrainers as LMSTrainer[]);
      if (Array.isArray(cols.lmsTrainingSessions)) setLmsTrainingSessions(cols.lmsTrainingSessions as LMSTrainingSession[]);
      if (Array.isArray(cols.lmsQuizResults)) setLmsQuizResults(cols.lmsQuizResults as LMSQuizResultRecord[]);
      if (Array.isArray(cols.performanceCycles)) setPerformanceCycles(cols.performanceCycles as PerformanceCycle[]);
      if (Array.isArray(cols.employeeGoals)) setEmployeeGoals(cols.employeeGoals as EmployeeGoal[]);
      if (Array.isArray(cols.annualAppraisals)) setAnnualAppraisals(cols.annualAppraisals as EmployeeAnnualAppraisal[]);
      if (Array.isArray(cols.hrLetterTemplates)) setHrLetterTemplates(cols.hrLetterTemplates as HRLetterTemplate[]);
      if (Array.isArray(cols.announcements)) setAnnouncements(cols.announcements as Announcement[]);
      if (Array.isArray(cols.birthdayWishes)) setBirthdayWishes(cols.birthdayWishes as BirthdayWish[]);
      if (cols.employeeMappings && typeof cols.employeeMappings === 'object') {
        setEmployeeMappings(cols.employeeMappings as Record<string, EmployeeMappingRecord>);
      }
      if (res.data.rolePermissions) {
        setRolePermissionsState(res.data.rolePermissions);
      }

      serverHydratedRef.current = true;
    };

    void hydrateFromServerDb();
    return () => {
      cancelled = true;
    };
  }, [authUser?.email]);

  useEffect(() => scheduleServerCollectionSync('employees', employees), [employees]);
  useEffect(() => scheduleServerCollectionSync('attendance', attendance), [attendance]);
  useEffect(() => scheduleServerCollectionSync('leaveRequests', leaveRequests), [leaveRequests]);
  useEffect(() => scheduleServerCollectionSync('leaveBalances', leaveBalances), [leaveBalances]);
  useEffect(() => scheduleServerCollectionSync('staffMovements', staffMovements), [staffMovements]);
  useEffect(() => scheduleServerCollectionSync('payroll', payroll), [payroll]);
  useEffect(() => scheduleServerCollectionSync('payrollRuns', payrollRuns), [payrollRuns]);
  useEffect(() => scheduleServerCollectionSync('payrollAdjustments', payrollAdjustments), [payrollAdjustments]);
  useEffect(() => scheduleServerCollectionSync('salaryRevisions', salaryRevisions), [salaryRevisions]);
  useEffect(() => scheduleServerCollectionSync('salaryPayments', salaryPayments), [salaryPayments]);
  useEffect(() => scheduleServerCollectionSync('paymentBatches', paymentBatches), [paymentBatches]);
  useEffect(() => scheduleServerCollectionSync('companyBankAccounts', companyBankAccounts), [companyBankAccounts]);
  useEffect(() => scheduleServerCollectionSync('allowanceRules', allowanceRules), [allowanceRules]);
  useEffect(() => scheduleServerCollectionSync('employeeExpenses', employeeExpenses), [employeeExpenses]);
  useEffect(() => scheduleServerCollectionSync('employeeLoans', employeeLoans), [employeeLoans]);
  useEffect(() => scheduleServerCollectionSync('candidates', candidates), [candidates]);
  useEffect(() => scheduleServerCollectionSync('assets', assets), [assets]);
  useEffect(() => scheduleServerCollectionSync('onboardingProgressList', onboardingProgressList), [onboardingProgressList]);
  useEffect(() => scheduleServerCollectionSync('provisioningRecords', provisioningRecords), [provisioningRecords]);
  useEffect(() => scheduleServerCollectionSync('probationRecords', probationRecords), [probationRecords]);
  useEffect(() => scheduleServerCollectionSync('vaultDocuments', vaultDocuments), [vaultDocuments]);
  useEffect(() => scheduleServerCollectionSync('resignations', resignations), [resignations]);
  useEffect(() => scheduleServerCollectionSync('helpdeskTickets', helpdeskTickets), [helpdeskTickets]);
  useEffect(() => scheduleServerCollectionSync('shifts', shifts), [shifts]);
  useEffect(() => scheduleServerCollectionSync('holidays', holidays), [holidays]);
  useEffect(() => scheduleServerCollectionSync('lmsCourses', lmsCourses), [lmsCourses]);
  useEffect(() => scheduleServerCollectionSync('lmsTrainers', lmsTrainers), [lmsTrainers]);
  useEffect(() => scheduleServerCollectionSync('lmsTrainingSessions', lmsTrainingSessions), [lmsTrainingSessions]);
  useEffect(() => scheduleServerCollectionSync('lmsQuizResults', lmsQuizResults), [lmsQuizResults]);
  useEffect(() => scheduleServerCollectionSync('performanceCycles', performanceCycles), [performanceCycles]);
  useEffect(() => scheduleServerCollectionSync('employeeGoals', employeeGoals), [employeeGoals]);
  useEffect(() => scheduleServerCollectionSync('annualAppraisals', annualAppraisals), [annualAppraisals]);
  useEffect(() => scheduleServerCollectionSync('hrLetterTemplates', hrLetterTemplates), [hrLetterTemplates]);
  useEffect(() => scheduleServerCollectionSync('announcements', announcements), [announcements]);
  useEffect(() => scheduleServerCollectionSync('birthdayWishes', birthdayWishes), [birthdayWishes]);
  useEffect(() => scheduleServerCollectionSync('employeeMappings', employeeMappings), [employeeMappings]);

  // Automatic Birthday Card Generation Engine:
  // On an active employee's birthday, generates a BirthdayCardHistoryRecord once per birthdayEventId
  // using the current active Default Birthday Template. Never overwrites existing historical cards.
  useEffect(() => {
    if (!employees || employees.length === 0 || !birthdayTemplates || birthdayTemplates.length === 0) {
      return;
    }
    const defaultTpl = getDefaultBirthdayTemplate(birthdayTemplates);
    if (!defaultTpl) return;

    const today = new Date();
    const currentYear = today.getFullYear();
    const nowIso = today.toISOString();

    const todaysBirthdayEmployees = employees.filter(
      (emp) => emp.status !== 'Exited' && Boolean(emp.dob) && isBirthdayToday(emp.dob, today)
    );
    if (todaysBirthdayEmployees.length === 0) return;

    setBirthdayCardHistory((prev) => {
      const existingEventIds = new Set(prev.map((rec) => rec.birthdayEventId));
      const newRecords: BirthdayCardHistoryRecord[] = [];

      todaysBirthdayEmployees.forEach((emp) => {
        const birthdayEventId = buildBirthdayEventId(emp.id, currentYear);
        if (existingEventIds.has(birthdayEventId)) return;

        const ctx = resolveEmployeeBirthdayContext(
          emp,
          defaultTpl.designConfig.companyDisplayName || 'ZKC INDIA'
        );
        const renderedMessage = renderBirthdayMessage(defaultTpl.message, ctx);

        newRecords.push({
          id: `BCARD-${currentYear}-${emp.id}-${Date.now().toString(36).toUpperCase()}`,
          birthdayEventId,
          employeeId: emp.id,
          year: currentYear,
          birthdayDateLabel: formatBirthdayMonthDay(emp.dob),
          templateId: defaultTpl.id,
          templateName: defaultTpl.name,
          templateType: defaultTpl.type,
          renderedMessage,
          backgroundImageSnapshot: defaultTpl.backgroundImage,
          logoSnapshot: defaultTpl.logo,
          designConfigSnapshot: { ...defaultTpl.designConfig },
          source: 'Automatic',
          generatedBy: 'System Auto-Birthday Engine',
          generatedAt: nowIso,
        });
      });

      if (newRecords.length === 0) return prev;
      return [...newRecords, ...prev];
    });
  }, [employees, birthdayTemplates]);

  useEffect(() => {
    try {
      localStorage.setItem('zkc_hrms_birthday_wishes_v1', JSON.stringify(birthdayWishes));
    } catch {
      // Ignore storage quota errors safely
    }
  }, [birthdayWishes]);

  useEffect(() => {
    try {
      localStorage.setItem('zkc_hrms_company_calendar_events_v1', JSON.stringify(companyEvents));
    } catch {
      // Ignore storage quota errors safely
    }
  }, [companyEvents]);

  // Persist Employee Mapping state & history
  useEffect(() => {
    try {
      localStorage.setItem(EMPLOYEE_MAPPINGS_STORAGE_KEY, JSON.stringify(employeeMappings));
    } catch {
      // Ignore storage quota errors safely
    }
  }, [employeeMappings]);

  useEffect(() => {
    try {
      localStorage.setItem(EMPLOYEE_MAPPING_HISTORY_STORAGE_KEY, JSON.stringify(employeeMappingHistory));
    } catch {
      // Ignore storage quota errors safely
    }
  }, [employeeMappingHistory]);

  // Auto-Migration & Scheduled Effective Date Engine for Employee Mapping:
  // 1) Migrates every canonical employee without a mapping record into canonical IDs (never destroys data).
  // 2) Applies any scheduled future pendingChanges whose effectiveFrom <= today cleanly without altering historical payroll.
  useEffect(() => {
    if (!employees || employees.length === 0) return;
    const todayStr = new Date().toISOString().split('T')[0];
    const nowIso = new Date().toISOString();
    const employeePatches: Array<{ employeeId: string; patch: Partial<Employee> }> = [];

    setEmployeeMappings((prev) => {
      let changed = false;
      const next: Record<string, EmployeeMappingRecord> = { ...prev };

      for (const emp of employees) {
        let rec = next[emp.id];
        if (!rec) {
          rec = deriveInitialEmployeeMapping(
            emp,
            employees,
            departmentMaster,
            designationMaster,
            shifts,
            shiftAssignments,
            kioskDevices,
            provisioningRecords,
            statutoryPayrollConfig
          );
          next[emp.id] = rec;
          changed = true;
        } else if (rec.pfContributionBasis === undefined || rec.esiContributionBasis === undefined) {
          // Non-destructive migration for pre-statutory stored mappings
          const derived = deriveInitialEmployeeMapping(
            emp,
            employees,
            departmentMaster,
            designationMaster,
            shifts,
            shiftAssignments,
            kioskDevices,
            provisioningRecords,
            statutoryPayrollConfig
          );
          rec = {
            ...rec,
            pfMemberId: rec.pfMemberId ?? derived.pfMemberId,
            pfUanNumber: rec.pfUanNumber ?? derived.pfUanNumber,
            pfJoiningDate: rec.pfJoiningDate ?? derived.pfJoiningDate,
            pfContributionBasis: rec.pfContributionBasis ?? derived.pfContributionBasis,
            pfWage: rec.pfWage ?? derived.pfWage,
            employeePfRate: rec.employeePfRate ?? derived.employeePfRate,
            employerPfRate: rec.employerPfRate ?? derived.employerPfRate,
            epsApplicable: rec.epsApplicable ?? derived.epsApplicable,
            pfEstablishmentCode: rec.pfEstablishmentCode ?? derived.pfEstablishmentCode,
            pfEffectiveFrom: rec.pfEffectiveFrom ?? derived.pfEffectiveFrom,
            esiNumber: rec.esiNumber ?? derived.esiNumber,
            esiJoiningDate: rec.esiJoiningDate ?? derived.esiJoiningDate,
            esiContributionBasis: rec.esiContributionBasis ?? derived.esiContributionBasis,
            esiWage: rec.esiWage ?? derived.esiWage,
            employeeEsiRate: rec.employeeEsiRate ?? derived.employeeEsiRate,
            employerEsiRate: rec.employerEsiRate ?? derived.employerEsiRate,
            esiEffectiveFrom: rec.esiEffectiveFrom ?? derived.esiEffectiveFrom,
            statutoryHistory: rec.statutoryHistory && rec.statutoryHistory.length > 0 ? rec.statutoryHistory : derived.statutoryHistory,
          };
          next[emp.id] = rec;
          changed = true;
        }

        // Apply any due pending effective-date changes
        if (rec.pendingChanges && rec.pendingChanges.length > 0) {
          let recUpdated = false;
          let updatedRec = { ...rec };
          const updatedPending = rec.pendingChanges.map((pc) => {
            if (!pc.applied && pc.effectiveFrom <= todayStr) {
              recUpdated = true;
              const prevSnap = {
                effectiveFrom: updatedRec.pfEffectiveFrom || updatedRec.esiEffectiveFrom || updatedRec.effectiveFrom,
                pfApplicable: updatedRec.pfApplicable,
                pfMemberId: updatedRec.pfMemberId,
                pfUanNumber: updatedRec.pfUanNumber,
                pfJoiningDate: updatedRec.pfJoiningDate,
                pfContributionBasis: updatedRec.pfContributionBasis,
                pfWage: updatedRec.pfWage,
                employeePfRate: updatedRec.employeePfRate,
                employerPfRate: updatedRec.employerPfRate,
                epsApplicable: updatedRec.epsApplicable,
                pfEstablishmentCode: updatedRec.pfEstablishmentCode,
                esiApplicable: updatedRec.esiApplicable,
                esiNumber: updatedRec.esiNumber,
                esiJoiningDate: updatedRec.esiJoiningDate,
                esiContributionBasis: updatedRec.esiContributionBasis,
                esiWage: updatedRec.esiWage,
                employeeEsiRate: updatedRec.employeeEsiRate,
                employerEsiRate: updatedRec.employerEsiRate,
              };
              updatedRec = {
                ...updatedRec,
                ...pc.updates,
                effectiveFrom: pc.effectiveFrom,
                updatedAt: nowIso,
                updatedBy: pc.scheduledBy || 'System Effective-Date Scheduler',
              };
              const histList = [...(updatedRec.statutoryHistory || [prevSnap])];
              histList.push({
                effectiveFrom: pc.effectiveFrom,
                pfApplicable: updatedRec.pfApplicable,
                pfMemberId: updatedRec.pfMemberId,
                pfUanNumber: updatedRec.pfUanNumber,
                pfJoiningDate: updatedRec.pfJoiningDate,
                pfContributionBasis: updatedRec.pfContributionBasis,
                pfWage: updatedRec.pfWage,
                employeePfRate: updatedRec.employeePfRate,
                employerPfRate: updatedRec.employerPfRate,
                epsApplicable: updatedRec.epsApplicable,
                pfEstablishmentCode: updatedRec.pfEstablishmentCode,
                esiApplicable: updatedRec.esiApplicable,
                esiNumber: updatedRec.esiNumber,
                esiJoiningDate: updatedRec.esiJoiningDate,
                esiContributionBasis: updatedRec.esiContributionBasis,
                esiWage: updatedRec.esiWage,
                employeeEsiRate: updatedRec.employeeEsiRate,
                employerEsiRate: updatedRec.employerEsiRate,
              });
              updatedRec.statutoryHistory = histList;

              const patch: Partial<Employee> = {};
              if (pc.updates.branchId) {
                const br = getBranchById(pc.updates.branchId);
                if (br) {
                  patch.branch = br.id;
                  patch.branchName = br.name;
                }
              }
              if (pc.updates.departmentId) {
                const dp = departmentMaster.find((d) => d.id === pc.updates.departmentId);
                if (dp) {
                  patch.departmentId = dp.id;
                  patch.department = dp.name;
                }
              }
              if (pc.updates.designationId) {
                const ds = designationMaster.find((d) => d.id === pc.updates.designationId);
                if (ds) {
                  patch.designationId = ds.id;
                  patch.designation = ds.name;
                }
              }
              if (pc.updates.workLocationId) {
                patch.workLocationId = pc.updates.workLocationId;
              }
              if (pc.updates.reportingManagerId !== undefined) {
                patch.reportingManagerId = pc.updates.reportingManagerId || undefined;
                const mgr = employees.find((e) => e.id === pc.updates.reportingManagerId);
                patch.reportingManager = mgr ? mgr.fullName : emp.reportingManager;
              }
              if (pc.updates.pfApplicable !== undefined) patch.pfApplicable = pc.updates.pfApplicable;
              if (pc.updates.pfMemberId !== undefined) patch.pfMemberId = pc.updates.pfMemberId;
              if (pc.updates.pfUanNumber !== undefined) patch.pfUanNumber = pc.updates.pfUanNumber;
              if (pc.updates.pfJoiningDate !== undefined) patch.pfJoiningDate = pc.updates.pfJoiningDate;
              if (pc.updates.pfContributionBasis !== undefined) patch.pfContributionBasis = pc.updates.pfContributionBasis;
              if (pc.updates.pfWage !== undefined) patch.pfWage = pc.updates.pfWage;
              if (pc.updates.employeePfRate !== undefined) patch.employeePfRate = pc.updates.employeePfRate;
              if (pc.updates.employerPfRate !== undefined) patch.employerPfRate = pc.updates.employerPfRate;
              if (pc.updates.epsApplicable !== undefined) patch.epsApplicable = pc.updates.epsApplicable;
              if (pc.updates.pfEstablishmentCode !== undefined) patch.pfEstablishmentCode = pc.updates.pfEstablishmentCode;
              if (pc.updates.esiApplicable !== undefined) patch.esiApplicable = pc.updates.esiApplicable;
              if (pc.updates.esiNumber !== undefined) patch.esiNumber = pc.updates.esiNumber;
              if (pc.updates.esiJoiningDate !== undefined) patch.esiJoiningDate = pc.updates.esiJoiningDate;
              if (pc.updates.esiContributionBasis !== undefined) patch.esiContributionBasis = pc.updates.esiContributionBasis;
              if (pc.updates.esiWage !== undefined) patch.esiWage = pc.updates.esiWage;
              if (pc.updates.employeeEsiRate !== undefined) patch.employeeEsiRate = pc.updates.employeeEsiRate;
              if (pc.updates.employerEsiRate !== undefined) patch.employerEsiRate = pc.updates.employerEsiRate;
              if (Object.keys(patch).length > 0) {
                employeePatches.push({ employeeId: emp.id, patch });
              }
              return { ...pc, applied: true };
            }
            return pc;
          });

          if (recUpdated) {
            updatedRec.pendingChanges = updatedPending;
            next[emp.id] = updatedRec;
            changed = true;
          }
        }
      }

      return changed ? next : prev;
    });

    if (employeePatches.length > 0) {
      setEmployees((prev) =>
        prev.map((e) => {
          const found = employeePatches.find((p) => p.employeeId === e.id);
          return found ? { ...e, ...found.patch } : e;
        })
      );
    }
  }, [employees, departmentMaster, designationMaster, shifts, shiftAssignments, kioskDevices, provisioningRecords]);

  // Toast Helpers
  const showToast = (type: 'success' | 'error' | 'info' | 'warning', message: string, title?: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
    const newToast: ToastNotification = {
      id,
      type,
      message,
      title: title || (type === 'success' ? 'Action Completed' : type === 'error' ? 'Notice' : 'Information'),
      timestamp: Date.now(),
    };
    setToasts((prev) => [...prev, newToast]);

    setTimeout(() => {
      dismissToast(id);
    }, 4500);
  };

  const dismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  useEffect(() => {
    localStorage.setItem('zkc_hrms_theme', themeMode);
    if (themeMode === 'night') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [themeMode]);

  useEffect(() => {
    const handleAuthLogout = () => {
      setActiveRoleState('employee');
      setActiveModuleState('dashboard');
      setActiveBranch('all');
      setSelectedEmployeeForDossier(null);
      setIsSelfiePunchOpen(false);
      setIsExportManagerOpen(false);
      setCommandSearchOpen(false);
      setNotificationsDrawerOpen(false);
    };
    window.addEventListener('zkc-auth-logout', handleAuthLogout);
    return () => window.removeEventListener('zkc-auth-logout', handleAuthLogout);
  }, []);

  const setThemeMode = (mode: 'day' | 'night') => {
    setThemeModeState(mode);
    showToast(
      'info',
      mode === 'night' ? 'Night Vision (Dark Slate) activated' : 'Day Vision (Clean Light) activated',
      'Display Theme'
    );
  };

  const toggleThemeMode = () => {
    setThemeMode(themeMode === 'day' ? 'night' : 'day');
  };

  const setActiveRole = (role: UserRole, silent = false) => {
    setActiveRoleState(role);
    localStorage.setItem('zkc_hrms_role', role);
    if (!silent) {
      showToast('info', `Active persona switched to ${role.replace(/_/g, ' ').toUpperCase()}`, 'Role Updated');
    }
  };

  const updateRolePermissions = (roleId: RbacRoleId, modules: RoleModulePermissions) => {
    const callerRole = resolveRbacRoleKey(activeRole);
    const canEditPermissions =
      callerRole === 'super_admin' ||
      (callerRole === 'hr_manager' && checkRolePermission(rolePermissions, activeRole, 'permissions', 'edit'));
    if (!canEditPermissions) {
      showToast('error', 'Only Super Administrator or authorized HR Manager can modify RBAC permissions.', 'Unauthorized Action');
      return;
    }
    if (roleId === 'super_admin' && callerRole !== 'super_admin') {
      showToast('error', 'HR Manager cannot modify Super Administrator permissions.', 'Super Admin Protected');
      return;
    }

    setRolePermissionsState((prev) => {
      const next: AllRolesPermissionState = {
        ...prev,
        [roleId]: {
          ...prev[roleId],
          modules: JSON.parse(JSON.stringify(modules)) as RoleModulePermissions,
        },
      };
      savePersistedRolePermissions(next);
      return next;
    });

    const roleDisplay = roleId.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    const actor = getActorInfo();
    logTimeAttendanceAudit({
      action: 'RBAC_PERMISSIONS_UPDATED',
      employeeId: actor.actorId,
      employeeName: actor.actorName,
      changedBy: actor.actorName,
      previousValue: roleDisplay,
      newValue: `${roleDisplay} (Updated)`,
      reason: `RBAC permission matrix updated for ${roleDisplay} by ${actor.actorName}.`,
    });
    const changeStamp = `${roleId}:${JSON.stringify(modules).length}:${Math.floor(Date.now() / 5000)}`;
    emitHrmsNotification({
      dedupeKey: `perm-admin:${changeStamp}`,
      category: 'Security',
      title: 'Role Permissions Updated',
      message: `RBAC permission matrix updated for ${roleDisplay} by ${actor.actorName}.`,
      recipientRoles: ['super_admin'],
      requiredModule: 'permissions',
      targetModule: 'permissions',
      severity: 'warning',
    });
    if (roleId !== 'super_admin') {
      emitHrmsNotification({
        dedupeKey: `perm-affected:${changeStamp}`,
        category: 'System',
        title: 'System Notification',
        message: 'Your account permissions were updated.',
        recipientRoles: [roleId],
        excludeRoles: ['super_admin'],
        targetModule: 'dashboard',
        severity: 'info',
      });
    }
  };

  const resetRolePermissions = (roleId?: RbacRoleId) => {
    const callerRole = resolveRbacRoleKey(activeRole);
    const canManagePermissions =
      callerRole === 'super_admin' ||
      (callerRole === 'hr_manager' && checkRolePermission(rolePermissions, activeRole, 'permissions', 'edit'));
    if (!canManagePermissions) {
      showToast('error', 'Only Super Administrator or authorized HR Manager can reset RBAC permissions.', 'Unauthorized Action');
      return;
    }
    if ((!roleId || roleId === 'super_admin') && callerRole !== 'super_admin') {
      showToast('error', 'Only Super Administrator can reset Super Admin or global enterprise permissions.', 'Super Admin Protected');
      return;
    }

    setRolePermissionsState((prev) => {
      const next: AllRolesPermissionState = roleId
        ? {
            ...prev,
            [roleId]: buildDefaultPermissionsForRole(roleId),
          }
        : buildDefaultAllRolesPermissions();
      savePersistedRolePermissions(next);
      return next;
    });
    const actor = getActorInfo();
    logTimeAttendanceAudit({
      action: 'RBAC_PERMISSIONS_RESET',
      employeeId: actor.actorId,
      employeeName: actor.actorName,
      changedBy: actor.actorName,
      previousValue: roleId ? roleId : 'ALL_ROLES',
      newValue: `${roleId ? roleId : 'ALL_ROLES'} (Default)`,
      reason: roleId
        ? `Default RBAC permissions restored for ${roleId.replace(/_/g, ' ')} by ${actor.actorName}.`
        : `Default RBAC permissions restored for all enterprise roles by ${actor.actorName}.`,
    });
    emitHrmsNotification({
      dedupeKey: `perm-reset:${roleId || 'all'}:${Math.floor(Date.now() / 5000)}`,
      category: 'Security',
      title: 'Permissions Reset',
      message: roleId
        ? `Default RBAC permissions restored for ${roleId.replace(/_/g, ' ')}.`
        : 'Default RBAC permissions restored for all enterprise roles.',
      recipientRoles: ['super_admin'],
      requiredModule: 'permissions',
      targetModule: 'permissions',
      severity: 'info',
    });
  };

  const hasPermission = (
    moduleId: string,
    action: PermissionAction = 'view',
    roleOverride?: UserRole
  ): boolean => {
    return checkRolePermission(rolePermissions, roleOverride || activeRole, moduleId, action);
  };

  const currentDataScope: DataScope = getRoleDataScope(rolePermissions, activeRole);

  const setDefaultRatePerKm = (rate: number) => {
    setDefaultRatePerKmState(rate);
    localStorage.setItem('zkc_hrms_rate_km', rate.toString());
    showToast('success', `Travel reimbursement rate updated to ₹${rate} / KM`, 'Rate Configured');
  };

  const updateStatutoryPayrollConfig = (updates: Partial<StatutoryPayrollConfig>) => {
    setStatutoryPayrollConfigState((prev) => {
      const next: StatutoryPayrollConfig = {
        ...prev,
        ...updates,
        updatedBy: activeRole,
        updatedAt: new Date().toISOString(),
      };
      try {
        localStorage.setItem('zkc_hrms_statutory_payroll_config_v1', JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
    showToast(
      'success',
      'Statutory PF & Payroll configuration updated and applied across onboarding and payroll calculations.',
      'Statutory Rules Updated'
    );
  };

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => !prev);
  };

  const toggleSection = (sectionId: string) => {
    setExpandedSections((prev) => ({
      ...prev,
      [sectionId]: !prev[sectionId],
    }));
  };

  // Automatically expand parent section when module changes
  const setActiveModule = (moduleId: string) => {
    setActiveModuleState(moduleId);

    // Map module to parent section
    const moduleSectionMap: Record<string, string> = {
      dashboard: 'workspace',
      employees: 'people',
      employee_reports: 'people',
      recruitment: 'people',
      onboarding: 'people',
      training_development: 'people',
      probation: 'people',
      performance: 'people',
      hr_documents: 'people',
      documents: 'people',
      attendance: 'attendance',
      leave: 'attendance',
      shifts_holidays: 'attendance',
      kiosk_attendance: 'attendance',
      staff_movement: 'attendance',
      activity_monitoring: 'monitoring',
      site_visits: 'monitoring',
      live_tracking: 'monitoring',
      tasks_projects: 'projects',
      electrical_tools: 'projects',
      assets: 'projects',
      payroll: 'payroll',
      allowances: 'payroll',
      expenses_loans: 'payroll',
      tour_expenses: 'payroll',
      full_and_final: 'payroll',
      announcements: 'communication',
      celebrations: 'communication',
      travel_meetings: 'communication',
      helpdesk_grievance: 'support',
      resignation_exit: 'support',
      provisioning_tracking: 'it_admin',
      reports: 'analytics',
      ai_assistant: 'analytics',
      permissions: 'analytics',
      settings: 'analytics',
    };

    const parent = moduleSectionMap[moduleId];
    if (parent) {
      setExpandedSections((prev) => ({
        ...prev,
        [parent]: true,
      }));
    }
  };

  const openDossier = (employee: Employee) => {
    setSelectedEmployeeForDossier(employee);
  };

  const closeDossier = () => {
    setSelectedEmployeeForDossier(null);
  };

  const addEmployee = (employeeData: Omit<Employee, 'id'>): Employee | null => {
    const today = new Date().toISOString().split('T')[0];
    const nowTime = new Date().toTimeString().slice(0, 5);

    // Safe monotonic numeric ID & Employee Code generation (max existing + 1, immune to deletions)
    const extractMaxSeq = (values: string[], prefix: RegExp): number => {
      let maxVal = 1000;
      for (const val of values) {
        const match = val?.match(prefix);
        if (match && match[1]) {
          const parsed = parseInt(match[1], 10);
          if (!Number.isNaN(parsed) && parsed > maxVal) {
            maxVal = parsed;
          }
        }
      }
      return maxVal;
    };

    const maxEmpNum = extractMaxSeq(
      employees.map((e) => e.id),
      /^EMP-(\d+)$/i
    );
    const maxCodeNum = extractMaxSeq(
      employees.map((e) => e.employeeCode),
      /^ZKC-(\d+)$/i
    );
    let nextSeq = Math.max(maxEmpNum, maxCodeNum) + 1;
    let newEmpId = `EMP-${nextSeq}`;
    while (employees.some((e) => e.id.toLowerCase() === newEmpId.toLowerCase())) {
      nextSeq += 1;
      newEmpId = `EMP-${nextSeq}`;
    }

    const normalizedEmail = (employeeData.email || '').trim().toLowerCase();
    if (
      normalizedEmail &&
      employees.some((e) => (e.email || '').trim().toLowerCase() === normalizedEmail)
    ) {
      showToast(
        'error',
        `An employee with email "${employeeData.email}" already exists. Duplicate employee creation blocked.`,
        'Duplicate Email Blocked'
      );
      return null;
    }

    const requestedCode = (employeeData.employeeCode || '').trim();
    const resolvedEmployeeCode =
      requestedCode && !employees.some((e) => e.employeeCode.toLowerCase() === requestedCode.toLowerCase())
        ? requestedCode
        : `ZKC-${nextSeq}`;

    if (
      requestedCode &&
      employees.some((e) => e.employeeCode.toLowerCase() === requestedCode.toLowerCase())
    ) {
      showToast(
        'error',
        `Employee code "${requestedCode}" is already in use. Duplicate employee code blocked.`,
        'Duplicate Code Blocked'
      );
      return null;
    }

    const resolvedJoiningDate = employeeData.joiningDate || employeeData.dateOfJoining || today;
    const resolvedEmploymentType: Employee['employmentType'] =
      employeeData.employmentType || 'Provision';
    const hasFaceTemplate = Boolean(employeeData.faceTemplate?.descriptor?.length);
    if (hasFaceTemplate && employeeData.faceTemplate) {
      saveRegisteredFaceTemplate(
        newEmpId,
        employeeData.faceTemplate.descriptor,
        employeeData.faceTemplate.thumbnailUrl || ''
      );
    }
    const canonicalBranch =
      getBranchById(employeeData.branchId || employeeData.branch) ||
      (employeeData.branchName ? getBranchById(resolveBranchIdFromName(employeeData.branchName)) : undefined);
    const canonicalBranchId = (canonicalBranch?.id || employeeData.branchId || employeeData.branch) as BranchLocation;
    const canonicalBranchName = canonicalBranch
      ? canonicalBranch.name
      : getBranchNameById(canonicalBranchId, employeeData.branchName || 'Branch Mapping Required');
    const resolvedDept = resolveDepartmentByIdOrName(
      employeeData.departmentId || employeeData.department,
      departmentMaster
    );
    const resolvedDesig = resolveDesignationByIdOrName(
      employeeData.designationId || employeeData.designation,
      designationMaster
    );
    const resolvedMgr =
      (employeeData.reportingManagerId
        ? employees.find((e) => e.id === employeeData.reportingManagerId)
        : undefined) ||
      employees.find((e) => e.fullName === employeeData.reportingManager);
    const resolvedWorkLocationId =
      employeeData.workLocationId || getDefaultWorkLocationForBranch(canonicalBranchId)?.id;

    const isPfApplicable = Boolean(employeeData.pfApplicable);
    const newEmp: Employee = {
      ...employeeData,
      id: newEmpId,
      employeeCode: resolvedEmployeeCode,
      branch: canonicalBranchId,
      branchId: canonicalBranchId,
      branchName: canonicalBranchName,
      workLocationId: resolvedWorkLocationId,
      branchMappingRequired: !canonicalBranch,
      departmentId: employeeData.departmentId || resolvedDept?.id,
      designationId: employeeData.designationId || resolvedDesig?.id,
      reportingManagerId: employeeData.reportingManagerId || resolvedMgr?.id,
      reportingManager: resolvedMgr?.fullName || employeeData.reportingManager,
      joiningDate: resolvedJoiningDate,
      dateOfJoining: employeeData.dateOfJoining || resolvedJoiningDate,
      employmentType: resolvedEmploymentType,
      pfApplicable: isPfApplicable,
      pfMemberId: isPfApplicable ? employeeData.pfMemberId || '' : '',
      pfUanNumber: isPfApplicable ? employeeData.pfUanNumber || '' : '',
      employeePfRate: isPfApplicable
        ? employeeData.employeePfRate ?? statutoryPayrollConfig.defaultEmployeePfRate
        : 0,
      employerPfRate: isPfApplicable
        ? employeeData.employerPfRate ?? statutoryPayrollConfig.defaultEmployerPfRate
        : 0,
      epsApplicable: isPfApplicable
        ? employeeData.epsApplicable ?? statutoryPayrollConfig.defaultEpsApplicable
        : false,
      faceRegistered: hasFaceTemplate || Boolean(employeeData.faceRegistered),
    };
    setEmployees((prev) => [newEmp, ...prev]);

    // Immediately create canonical EmployeeMappingRecord so Employee Mapping inherits onboarding branchId & org mapping
    setEmployeeMappings((prev) => {
      if (prev[newEmp.id]) return prev;
      const initialMapping = deriveInitialEmployeeMapping(
        newEmp,
        [newEmp, ...employees],
        departmentMaster,
        designationMaster,
        shifts,
        shiftAssignments,
        kioskDevices,
        provisioningRecords,
        statutoryPayrollConfig
      );
      return {
        ...prev,
        [newEmp.id]: {
          ...initialMapping,
          branchId: canonicalBranchId || initialMapping.branchId,
          payrollBranchId: canonicalBranchId || initialMapping.payrollBranchId,
          workLocationId: resolvedWorkLocationId || initialMapping.workLocationId,
          attendanceLocationId: resolvedWorkLocationId || initialMapping.attendanceLocationId,
          departmentId: newEmp.departmentId || initialMapping.departmentId,
          designationId: newEmp.designationId || initialMapping.designationId,
          reportingManagerId: newEmp.reportingManagerId || initialMapping.reportingManagerId,
        },
      };
    });

    // Immediately create canonical Provisioning record inheriting the employee's onboarding branchId
    setProvisioningRecords((prev) => {
      if (prev.some((r) => r.employeeId === newEmp.id)) return prev;
      const initialProv = buildInitialProvisioningRecord(newEmp, resolvedJoiningDate, false);
      initialProv.onboardingStatus = 'New Joiner';
      return [initialProv, ...prev];
    });

    // Strictly start at Stage 01 (New Joiner) — later stages remain locked until Step 01 is validated & completed
    const initialAudit: OnboardingAuditEntry = {
      id: `onb-aud-${Date.now()}`,
      timestamp: `${today} ${nowTime}`,
      stage: 'New Joiner',
      action: 'New Joiner Registered',
      actor: activeRole,
      role: activeRole,
      details: `Employee master profile created for ${newEmp.fullName} (${canonicalBranchName}). Stage 01 (New Joiner) awaiting verification to unlock Employee Onboarding.`,
    };

    const newProgress: EmployeeOnboardingProgress = {
      id: `PROG-${newEmp.id}`,
      employeeId: newEmp.id,
      employeeName: newEmp.fullName,
      employeeCode: newEmp.employeeCode,
      department: newEmp.department,
      designation: newEmp.designation,
      branchId: canonicalBranchId,
      branchName: canonicalBranchName,
      programId: 'ONB-TRACK-STD',
      programName: 'Standard Employee Onboarding Track (30-Day)',
      joiningDate: resolvedJoiningDate,
      currentStageOrder: 1,
      onboardingStage: 'New Joiner',
      newJoinerCompleted: false,
      employeeOnboardingCompleted: false,
      documentsCompleted: false,
      inductionCompleted: false,
      checklistCompleted: false,
      finalReviewCompleted: false,
      onboardingMetadata: {
        trackId: 'ONB-TRACK-STD',
        trackName: 'Standard Employee Onboarding Track (30-Day)',
        startDate: resolvedJoiningDate,
        expectedCompletionDate: new Date(new Date(resolvedJoiningDate).getTime() + 30 * 86400000).toISOString().split('T')[0],
        assignedHr: getActorDisplayName(),
        assignedManager: newEmp.reportingManager || 'Reporting Manager',
        coordinator: 'HR Coordinator',
        notes: '',
      },
      inductionChecklist: defaultInductionChecklistTemplate.map((ind) => ({
        ...ind,
        isCompleted: false,
        completedAt: undefined,
        verifiedBy: undefined,
      })),
      completedContentIds: [],
      quizScores: {},
      practicalStatus: {},
      trainerSignoff: false,
      managerApproval: false,
      hrApproval: false,
      status: 'Pre-Joining',
      certificateGenerated: false,
      completionPercentage: 0,
      finalChecklist: defaultFinalChecklistTemplate.map((item) => ({
        ...item,
        isCompleted: false,
        completedAt: undefined,
        verifiedBy: undefined,
      })),
      auditHistory: [initialAudit],
    };
    setOnboardingProgressList((prev) => [newProgress, ...prev]);

    // Initialize master employeeId-linked Leave Balance, GPS Telemetry & Privacy Guard records
    setLeaveBalances((prev) => ({
      ...prev,
      [newEmp.id]: prev[newEmp.id] || {
        employeeId: newEmp.id,
        casualLeave: { total: 12, used: 0, available: 12 },
        sickLeave: { total: 10, used: 0, available: 10 },
        earnedLeave: { total: 18, used: 0, available: 18 },
      },
    }));

    const branchCoords: Record<string, { lat: number; lng: number }> = {
      LCJDV01: { lat: 20.2996, lng: 85.8245 },
      BBSR01: { lat: 20.2587, lng: 85.8384 },
      ZHBN01: { lat: 20.2595, lng: 85.8392 },
    };
    const coords = branchCoords[newEmp.branch] || branchCoords.LCJDV01;
    setGpsTelemetry((prev) =>
      prev.some((g) => g.employeeId === newEmp.id)
        ? prev
        : [
            {
              employeeId: newEmp.id,
              status: 'Working',
              lat: coords.lat,
              lng: coords.lng,
              locationName: getBranchNameById(newEmp.branch, newEmp.branchName || 'Lightcircle Jaidev Vihar'),
              accuracyMeters: 10,
              batteryPct: 95,
              speedKmh: 0,
              lastUpdate: `${today} ${nowTime}`,
              isTrackingActive: true,
              authorizedForField: Boolean(newEmp.gpsFieldTrackingEnabled ?? true),
              checkInStatus: 'Not Checked In',
              geofenceState: 'Outside',
            },
            ...prev,
          ]
    );

    setPrivacyConfigs((prev) => ({
      ...prev,
      [newEmp.id]: prev[newEmp.id] || {
        employeeId: newEmp.id,
        monitoringStatus: 'Work-Hours Active',
        consentStatus: 'Acknowledged',
        consentTimestamp: `${today} ${nowTime}`,
        offDutyBlocking: true,
        visibleToManagers: true,
      },
    }));

    emitHrmsNotification({
      dedupeKey: `emp-created:${newEmp.id}`,
      category: 'System',
      title: 'New Employee Added',
      message: `${newEmp.fullName} (${newEmp.employeeCode}) joined ${newEmp.department} and entered onboarding.`,
      recipientRoles: ['hr_manager', 'super_admin'],
      requiredModule: 'employees',
      subjectEmployeeId: newEmp.id,
      targetModule: 'employees',
      severity: 'success',
    });

    showToast(
      'success',
      `${newEmp.fullName} (${newEmp.employeeCode}) added at Stage 01 (New Joiner). Complete Stage 01 to unlock Employee Onboarding.`,
      'New Joiner Registered'
    );
    return newEmp;
  };

  const updateEmployee = (id: string, updates: Partial<Employee>) => {
    if (updates.faceTemplate?.descriptor?.length) {
      saveRegisteredFaceTemplate(
        id,
        updates.faceTemplate.descriptor,
        updates.faceTemplate.thumbnailUrl || ''
      );
    }
    const existingEmp = employees.find((e) => e.id === id);
    const nowIso = new Date().toISOString();
    const actor = getActorDisplayName();

    let branchAuditEntry: BranchChangeAuditEntry | undefined;
    let resolvedBranchUpdates: Partial<Employee> = {};
    const targetBranchInput = updates.branchId || updates.branch;
    const prevBranchId = existingEmp?.branchId || existingEmp?.branch;
    if (existingEmp && targetBranchInput && targetBranchInput !== prevBranchId) {
      const nextBranchMeta = getBranchById(targetBranchInput);
      if (nextBranchMeta) {
        const prevBranchName = prevBranchId
          ? getBranchNameById(prevBranchId, existingEmp.branchName)
          : 'Unassigned';
        branchAuditEntry = {
          id: `BRAUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          employeeId: id,
          previousBranchId: (prevBranchId || nextBranchMeta.id) as BranchLocation,
          previousBranchName: prevBranchName,
          newBranchId: nextBranchMeta.id,
          newBranchName: nextBranchMeta.name,
          changedBy: actor,
          changedAt: nowIso,
          reason: 'Updated via Employee Master',
          source: 'Employee Master',
        };
        resolvedBranchUpdates = {
          branch: nextBranchMeta.id,
          branchId: nextBranchMeta.id,
          branchName: nextBranchMeta.name,
          branchMappingRequired: false,
          branchChangeHistory: [branchAuditEntry, ...(existingEmp.branchChangeHistory || [])],
        };
      }
    } else if (targetBranchInput) {
      const nextBranchMeta = getBranchById(targetBranchInput);
      if (nextBranchMeta) {
        resolvedBranchUpdates = {
          branch: nextBranchMeta.id,
          branchId: nextBranchMeta.id,
          branchName: nextBranchMeta.name,
          branchMappingRequired: false,
        };
      }
    }

    // Strip system role & immutable roleChangeHistory from generic profile updates;
    // role changes MUST go through the RBAC-enforced changeEmployeeRole workflow.
    const {
      hrmsRole: _ignoredRole,
      roleChangeHistory: _ignoredRoleHistory,
      ...safeProfileUpdates
    } = updates;
    const normalizedUpdates: Partial<Employee> = {
      ...safeProfileUpdates,
      ...resolvedBranchUpdates,
      ...(updates.faceTemplate?.descriptor?.length ? { faceRegistered: true } : {}),
    };
    setEmployees((prev) => prev.map((e) => (e.id === id ? { ...e, ...normalizedUpdates } : e)));
    if (selectedEmployeeForDossier?.id === id) {
      setSelectedEmployeeForDossier((prev) => (prev ? { ...prev, ...normalizedUpdates } : null));
    }

    // Keep Employee Mapping and Onboarding Progress in sync with any branch/workLocation/statutory updates from Employee 360
    const hasStatutorySyncUpdate =
      updates.pfApplicable !== undefined ||
      updates.esiApplicable !== undefined ||
      updates.ptApplicable !== undefined ||
      updates.taxRegime !== undefined ||
      updates.pfUanNumber !== undefined ||
      updates.pfMemberId !== undefined ||
      updates.esiNumber !== undefined ||
      updates.pfContributionBasis !== undefined ||
      updates.pfWage !== undefined ||
      updates.employeePfRate !== undefined ||
      updates.employerPfRate !== undefined ||
      updates.epsApplicable !== undefined ||
      updates.esiContributionBasis !== undefined ||
      updates.esiWage !== undefined ||
      updates.employeeEsiRate !== undefined ||
      updates.employerEsiRate !== undefined;

    if (resolvedBranchUpdates.branchId || updates.workLocationId || hasStatutorySyncUpdate) {
      setEmployeeMappings((prev) => {
        const existingMap = prev[id];
        if (!existingMap) return prev;
        const nextBr = (resolvedBranchUpdates.branchId || existingMap.branchId) as BranchLocation | undefined;
        const nextWl =
          updates.workLocationId ||
          existingMap.workLocationId ||
          (nextBr ? getDefaultWorkLocationForBranch(nextBr)?.id : undefined);
        return {
          ...prev,
          [id]: {
            ...existingMap,
            branchId: nextBr,
            payrollBranchId: nextBr || existingMap.payrollBranchId,
            workLocationId: nextWl,
            attendanceLocationId: nextWl || existingMap.attendanceLocationId,
            ...(updates.pfApplicable !== undefined ? { pfApplicable: updates.pfApplicable } : {}),
            ...(updates.esiApplicable !== undefined ? { esiApplicable: updates.esiApplicable } : {}),
            ...(updates.ptApplicable !== undefined ? { ptApplicable: updates.ptApplicable } : {}),
            ...(updates.taxRegime !== undefined ? { taxRegime: updates.taxRegime } : {}),
            ...(updates.pfUanNumber !== undefined ? { pfUanNumber: updates.pfUanNumber } : {}),
            ...(updates.pfMemberId !== undefined ? { pfMemberId: updates.pfMemberId } : {}),
            ...(updates.esiNumber !== undefined ? { esiNumber: updates.esiNumber } : {}),
            ...(updates.pfContributionBasis !== undefined ? { pfContributionBasis: updates.pfContributionBasis } : {}),
            ...(updates.pfWage !== undefined ? { pfWage: updates.pfWage } : {}),
            ...(updates.employeePfRate !== undefined ? { employeePfRate: updates.employeePfRate } : {}),
            ...(updates.employerPfRate !== undefined ? { employerPfRate: updates.employerPfRate } : {}),
            ...(updates.epsApplicable !== undefined ? { epsApplicable: updates.epsApplicable } : {}),
            ...(updates.esiContributionBasis !== undefined ? { esiContributionBasis: updates.esiContributionBasis } : {}),
            ...(updates.esiWage !== undefined ? { esiWage: updates.esiWage } : {}),
            ...(updates.employeeEsiRate !== undefined ? { employeeEsiRate: updates.employeeEsiRate } : {}),
            ...(updates.employerEsiRate !== undefined ? { employerEsiRate: updates.employerEsiRate } : {}),
          },
        };
      });
      if (resolvedBranchUpdates.branchId) {
        setOnboardingProgressList((prev) =>
          prev.map((p) =>
            p.employeeId === id
              ? {
                  ...p,
                  branchId: resolvedBranchUpdates.branchId,
                  branchName: resolvedBranchUpdates.branchName || p.branchName,
                }
              : p
          )
        );
      }
    }

    if (branchAuditEntry) {
      setProbationRecords((prev) =>
        prev.map((p) => (p.employeeId === id ? { ...p, branch: branchAuditEntry!.newBranchName } : p))
      );
      setProvisioningRecords((prev) =>
        prev.map((r) => {
          if (r.employeeId !== id) return r;
          const updatedRec: EmployeeProvisioningRecord = {
            ...r,
            assignedBranchId: branchAuditEntry!.newBranchId,
            branch: branchAuditEntry!.newBranchName,
            branchChangeHistory: [branchAuditEntry!, ...(r.branchChangeHistory || [])],
            provisioningAuditLog: [
              {
                id: `PAUD-BR-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                employeeId: id,
                action: 'Branch Changed',
                performedBy: actor,
                performedByRole: activeRole,
                timestamp: nowIso,
                remarks: `Assigned Branch changed from ${branchAuditEntry!.previousBranchName} to ${branchAuditEntry!.newBranchName} (${branchAuditEntry!.reason}).`,
              },
              ...(r.provisioningAuditLog || []),
            ],
          };
          const nextSummary = computeAssetProvisioningSummary(updatedRec);
          return {
            ...updatedRec,
            assetProvisioningStatus: nextSummary.status,
          };
        })
      );
      logWorkActivity({
        employeeId: id,
        eventType: 'Branch Changed',
        title: `Branch Changed: ${branchAuditEntry.previousBranchName} → ${branchAuditEntry.newBranchName}`,
        details: `Assigned branch updated for ${existingEmp?.fullName || id} by ${actor}. Reason: ${branchAuditEntry.reason}`,
      });
    }

    showToast('success', 'Employee profile updated.', 'Record Saved');
  };

  const changeEmployeeRole: HRMSContextType['changeEmployeeRole'] = (payload) => {
    const trimmedReason = (payload.reason || '').trim();
    const trimmedRemarks = (payload.remarks || '').trim();
    const effectiveDate = (payload.effectiveDate || '').trim();

    // 1. Resolve authoritative actor identity & role from persisted session to prevent spoofing
    let sessionUser: {
      id?: string;
      employeeId?: string;
      name?: string;
      email?: string;
      hrmsRole?: UserRole;
    } | null = null;
    try {
      const rawSession =
        localStorage.getItem('zkc_hrms_auth_session') ||
        sessionStorage.getItem('zkc_hrms_auth_session');
      if (rawSession) {
        const parsed = JSON.parse(rawSession);
        if (parsed?.isAuthenticated && parsed?.user) {
          sessionUser = parsed.user;
        }
      }
    } catch {
      sessionUser = null;
    }

    let authoritativeActorRole: UserRole = payload.actor?.role || activeRole;
    if (sessionUser) {
      const sessionEmp = employees.find(
        (e) =>
          (sessionUser?.id && e.id.toLowerCase() === sessionUser.id.toLowerCase()) ||
          (sessionUser?.employeeId &&
            e.employeeCode.toLowerCase() === sessionUser.employeeId.toLowerCase()) ||
          (sessionUser?.email && e.email.toLowerCase() === sessionUser.email.toLowerCase())
      );
      const canonicalSessionRole =
        normalizeToUserRole(sessionEmp?.hrmsRole) ||
        normalizeToUserRole(sessionUser.hrmsRole) ||
        'employee';

      // Non-super-admin users can NEVER elevate or spoof another role
      if (getRoleGroupKey(canonicalSessionRole) !== 'super_admin') {
        authoritativeActorRole = canonicalSessionRole;
      } else {
        authoritativeActorRole = payload.actor?.role || activeRole || canonicalSessionRole;
      }
    }

    // 2. Locate canonical employee record (never create a duplicate)
    const targetEmployee = employees.find((e) => e.id === payload.employeeId);
    if (!targetEmployee) {
      const error = 'Employee record could not be found.';
      showToast('error', error, 'Role Change Rejected');
      return { success: false, error };
    }

    const previousRole = resolveCanonicalEmployeeRole(targetEmployee);

    // 3. Enforce strict RBAC role-change authorization in business logic
    const authCheck = canActorChangeEmployeeRole(
      authoritativeActorRole,
      rolePermissions,
      previousRole,
      payload.newRole
    );
    if (!authCheck.allowed) {
      const error =
        authCheck.reason || 'You are not authorized to change this employee role.';
      showToast('error', error, 'Access Denied');
      return { success: false, error };
    }

    // 4. Enforce branch & data scope for non-Super-Admin roles (e.g. HR)
    const actorGroup = getRoleGroupKey(authoritativeActorRole);
    if (actorGroup !== 'super_admin') {
      const scopedList = getScopedEmployees(
        authoritativeActorRole,
        rolePermissions,
        employees,
        projects,
        {
          employeeId: payload.actor?.employeeId || sessionUser?.id,
          email: sessionUser?.email,
          name: payload.actor?.name || sessionUser?.name,
          allowedBranchIds: payload.actor?.allowedBranchIds,
        }
      );
      const isAuthorizedForTarget = scopedList.some((e) => e.id === targetEmployee.id);
      if (!isAuthorizedForTarget) {
        const error =
          'You are not authorized to change the role for an employee outside your permitted branch scope.';
        showToast('error', error, 'Branch Scope Restricted');
        return { success: false, error };
      }
    }

    // 5. Validate requested role, effective date, and required reason
    if (!isValidUserRole(payload.newRole)) {
      const error = 'Please select a valid canonical HRMS role.';
      showToast('error', error, 'Invalid Role');
      return { success: false, error };
    }

    if (
      payload.newRole === previousRole ||
      getRoleGroupKey(payload.newRole) === getRoleGroupKey(previousRole)
    ) {
      const error = 'New role must be different from the employee current role.';
      showToast('error', error, 'No Role Change');
      return { success: false, error };
    }

    if (!effectiveDate) {
      const error = 'Effective date is required.';
      showToast('error', error, 'Validation Error');
      return { success: false, error };
    }

    if (!trimmedReason) {
      const error = 'Reason for role change is required.';
      showToast('error', error, 'Validation Error');
      return { success: false, error };
    }

    const nowIso = new Date().toISOString();
    const previousRoleLabel = mapUserRoleToRoleLabel(previousRole);
    const newRoleLabel = mapUserRoleToRoleLabel(payload.newRole);
    const changedByRoleLabel = mapUserRoleToRoleLabel(authoritativeActorRole);
    const changedByDisplay =
      payload.actor?.name || sessionUser?.name || getActorDisplayName();
    const changedByRoleShort =
      actorGroup === 'super_admin' ? 'Super Admin' : 'HR';

    const historyEntry: RoleChangeHistoryEntry = {
      id: `RCHG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      employeeId: targetEmployee.id,
      employeeName: targetEmployee.fullName,
      previousRole,
      previousRoleLabel,
      newRole: payload.newRole,
      newRoleLabel,
      effectiveDate,
      reason: trimmedReason,
      ...(trimmedRemarks ? { remarks: trimmedRemarks } : {}),
      changedBy: changedByDisplay,
      changedByEmployeeId: payload.actor?.employeeId || sessionUser?.id,
      changedByRole: authoritativeActorRole,
      changedByRoleLabel,
      changedAt: nowIso,
    };

    // 6. Update ONLY canonical hrmsRole & append-only immutable roleChangeHistory
    //    NEVER alter designation, department, or create a duplicate employee record.
    setEmployees((prev) =>
      prev.map((emp) => {
        if (emp.id !== targetEmployee.id) return emp;
        return {
          ...emp,
          hrmsRole: payload.newRole,
          roleChangeHistory: [historyEntry, ...(emp.roleChangeHistory || [])],
        };
      })
    );

    if (selectedEmployeeForDossier?.id === targetEmployee.id) {
      setSelectedEmployeeForDossier((prev) =>
        prev
          ? {
              ...prev,
              hrmsRole: payload.newRole,
              roleChangeHistory: [historyEntry, ...(prev.roleChangeHistory || [])],
            }
          : null
      );
    }

    // 7. Persist canonical role override for login / page reload & immediately refresh active session
    saveEmployeeRoleOverride(targetEmployee.id, payload.newRole, {
      employeeCode: targetEmployee.employeeCode,
      email: targetEmployee.email,
    });
    window.dispatchEvent(
      new CustomEvent('zkc-employee-role-changed', {
        detail: {
          employeeId: targetEmployee.id,
          employeeCode: targetEmployee.employeeCode,
          email: targetEmployee.email,
          newRole: payload.newRole,
        },
      })
    );

    // 8. Record immutable audit entries (HRMS Audit Log + Employee 360 Activity Feed)
    const readableEffectiveDate = formatRoleEffectiveDate(effectiveDate, 'short');
    const auditSentence = `${changedByRoleShort} changed ${targetEmployee.fullName} role from ${previousRoleLabel} to ${newRoleLabel} effective ${readableEffectiveDate}.`;

    logTimeAttendanceAudit({
      action: 'EMPLOYEE_ROLE_CHANGED',
      employeeId: targetEmployee.id,
      employeeName: targetEmployee.fullName,
      effectiveDate,
      changedBy: changedByDisplay,
      previousValue: previousRoleLabel,
      newValue: newRoleLabel,
      reason: trimmedRemarks
        ? `${trimmedReason} — ${trimmedRemarks}`
        : trimmedReason,
    });

    logWorkActivity({
      employeeId: targetEmployee.id,
      eventType: 'Role Changed',
      title: `Role Changed: ${previousRoleLabel} → ${newRoleLabel}`,
      details: `${auditSentence} Reason: ${trimmedReason}${trimmedRemarks ? ` (${trimmedRemarks})` : ''}`,
    });

    showToast('success', auditSentence, 'Role Updated');
    return { success: true, historyEntry };
  };

  const deleteEmployee = (id: string) => {
    if (!checkRolePermission(rolePermissions, activeRole, 'employees', 'delete')) {
      showToast('error', 'You do not have permission to deactivate or archive employee records.', 'Access Denied');
      return;
    }
    const target = employees.find((e) => e.id === id);
    if (!target) return;
    const todayStr = new Date().toISOString().split('T')[0];
    const actor = getActorDisplayName();

    // Safe archive/deactivate strategy: preserve canonical Employee record and all historical
    // payroll, attendance, performance, document, and audit references without creating orphans.
    setEmployees((prev) =>
      prev.map((e) =>
        e.id === id
          ? {
              ...e,
              status: 'Inactive',
            }
          : e
      )
    );

    // Release any actively assigned company assets back to Available and close open history
    const heldAssets = assets.filter((a) => a.assignedEmployeeId === id && a.status === 'Assigned');
    if (heldAssets.length > 0) {
      const heldIds = new Set(heldAssets.map((a) => a.id));
      setAssets((prev) =>
        prev.map((a) =>
          heldIds.has(a.id)
            ? {
                ...a,
                status: 'Available',
                assignedEmployeeId: undefined,
                assignedTo: undefined,
                assignedProjectId: undefined,
                assignedProjectName: undefined,
                assignedSiteId: undefined,
                assignedSiteName: undefined,
                expectedReturnDate: undefined,
                currentLocation: getBranchNameById(a.branchId || target.branchId || DEFAULT_PRIMARY_BRANCH_ID),
              }
            : a
        )
      );
      setAssetAssignmentHistory((prev) =>
        prev.map((h) =>
          h.employeeId === id && !h.returnDate
            ? { ...h, returnDate: todayStr, remarks: `Auto-released on employee deactivation by ${actor}` }
            : h
        )
      );
      setProvisioningRecords((prev) =>
        prev.map((rec) =>
          rec.employeeId !== id
            ? rec
            : {
                ...rec,
                provisionedAssets: (rec.provisionedAssets || []).map((pa) =>
                  pa.status === 'Issued' || pa.status === 'Active'
                    ? { ...pa, status: 'Returned' as ProvisionedAssetStatus, returnedAt: todayStr, returnedBy: actor }
                    : pa
                ),
                updatedAt: todayStr,
              }
        )
      );
    }

    logTimeAttendanceAudit({
      action: 'EMPLOYEE_ARCHIVED',
      employeeId: target.id,
      employeeName: target.fullName,
      changedBy: actor,
      previousValue: target.status,
      newValue: 'Inactive (Archived)',
      reason: `Employee deactivated safely by ${actor}; ${heldAssets.length} active asset(s) released; historical payroll/audit preserved.`,
    });

    if (selectedEmployeeForDossier?.id === id) {
      setSelectedEmployeeForDossier(null);
    }
    showToast(
      'info',
      `${target.fullName} (${target.employeeCode}) deactivated and archived. Historical records preserved and ${heldAssets.length} active asset(s) released.`,
      'Employee Archived'
    );
  };

  const getActorInfo = () => {
    const roleLabel = activeRole.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    if (authUser && authUser.name) {
      return {
        actorId: authUser.employeeId || authUser.id,
        actorName: `${authUser.name} (${roleLabel})`,
        rawName: authUser.name,
        actorRole: activeRole.replace(/_/g, ' ').toUpperCase(),
      };
    }
    const matchedByRole = employees.find((e) => e.hrmsRole === activeRole);
    if (matchedByRole) {
      return {
        actorId: matchedByRole.id,
        actorName: `${matchedByRole.fullName} (${roleLabel})`,
        rawName: matchedByRole.fullName,
        actorRole: activeRole.replace(/_/g, ' ').toUpperCase(),
      };
    }
    return {
      actorId: activeRole.toUpperCase(),
      actorName: roleLabel,
      rawName: roleLabel,
      actorRole: activeRole.replace(/_/g, ' ').toUpperCase(),
    };
  };

  const getActorDisplayName = () => {
    return getActorInfo().actorName;
  };

  const logTimeAttendanceAudit = (entry: Omit<TimeAttendanceAuditEntry, 'id' | 'timestamp' | 'date' | 'time' | 'user' | 'role'>) => {
    const now = new Date();
    const date = now.toISOString().split('T')[0];
    const time = now.toTimeString().split(' ')[0];
    const newAudit: TimeAttendanceAuditEntry = {
      ...entry,
      id: `TAUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: `${date} ${time}`,
      date,
      time,
      user: getActorDisplayName(),
      role: activeRole.replace(/_/g, ' ').toUpperCase(),
    };
    setTimeAttendanceAudits((prev) => [newAudit, ...prev]);
  };

  const addTimeAttendanceNotification = (
    notif: Omit<TimeAttendanceNotification, 'id' | 'timestamp' | 'isRead'>
  ) => {
    const newNotif: TimeAttendanceNotification = {
      ...notif,
      id: `TANOT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      isRead: false,
    };
    setTimeAttendanceNotifications((prev) => [newNotif, ...prev]);
  };

  const markTimeNotificationRead = (id: string) => {
    setTimeAttendanceNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
  };

  const markAllTimeNotificationsRead = () => {
    setTimeAttendanceNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const getLeaveBalanceBucketKey = (leaveType: LeaveRequest['leaveType']): keyof Omit<LeaveBalance, 'employeeId'> => {
    if (leaveType.includes('Casual')) return 'casualLeave';
    if (leaveType.includes('Sick')) return 'sickLeave';
    if (leaveType.includes('Earned')) return 'earnedLeave';
    if (leaveType.includes('Restricted')) return 'restrictedHoliday';
    if (leaveType.includes('Maternity')) return 'maternityLeave';
    if (leaveType.includes('Paternity')) return 'paternityLeave';
    if (leaveType.includes('Unpaid')) return 'unpaidLeave';
    if (leaveType.includes('Work From Home')) return 'workFromHome';
    return 'compOff';
  };

  const adjustEmployeeLeaveBalance = (employeeId: string, leaveType: LeaveRequest['leaveType'], deltaDays: number) => {
    const key = getLeaveBalanceBucketKey(leaveType);
    const policy = leavePolicies.find((p) => p.leaveType === leaveType);
    const defaultTotal = policy?.annualLimit ?? 12;

    setLeaveBalances((prev) => {
      const current = prev[employeeId] || {
        employeeId,
        casualLeave: { total: 12, used: 0, available: 12 },
        sickLeave: { total: 10, used: 0, available: 10 },
        earnedLeave: { total: 18, used: 0, available: 18 },
      };
      const bucket = current[key] || { total: defaultTotal, used: 0, available: defaultTotal };
      const nextUsed = Math.max(0, Number((bucket.used + deltaDays).toFixed(2)));
      const nextAvailable = Math.max(0, Number((bucket.total - nextUsed).toFixed(2)));
      return {
        ...prev,
        [employeeId]: {
          ...current,
          [key]: {
            total: bucket.total,
            used: nextUsed,
            available: nextAvailable,
          },
        },
      };
    });
  };

  const syncLeaveToAttendance = (
    leave: LeaveRequest,
    mode: 'pending' | 'approved' | 'clear'
  ) => {
    const emp = employees.find((e) => e.id === leave.employeeId);
    const policy = leavePolicies.find((p) => p.leaveType === leave.leaveType);
    const dates = enumerateDatesBetween(leave.fromDate, leave.toDate);
    if (dates.length === 0) return;

    setAttendance((prev) => {
      let next = [...prev];
      if (mode === 'clear') {
        next = next.filter((rec) => rec.linkedLeaveId !== leave.id || Boolean(rec.punchIn));
        next = next.map((rec) =>
          rec.linkedLeaveId === leave.id ? { ...rec, linkedLeaveId: undefined } : rec
        );
        return next;
      }

      const targetStatus: AttendanceRecord['status'] =
        mode === 'pending'
          ? 'pending_leave'
          : leave.leaveType === 'Work From Home (WFH)'
          ? 'work_from_home'
          : 'leave';

      dates.forEach((date) => {
        const shift = getApplicableShift(leave.employeeId, date, employees, shifts, shiftAssignments);
        const hol = getHolidayForDate(date, emp, holidays);
        const off = isWeeklyOffDate(date, shift);
        if (!policy?.deductOnHolidayOrWeeklyOff && (hol || off)) return;

        const existingIdx = next.findIndex((r) => r.employeeId === leave.employeeId && r.date === date);
        const leaveTimelineEvent: AttendanceTimelineEvent = {
          id: `TL-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: mode === 'pending' ? 'Requested' : 'Approved',
          type: 'leave',
          title: mode === 'pending' ? `Leave Pending (${leave.leaveType})` : `On Leave (${leave.leaveType})`,
          details: `${leave.id}: ${leave.reason}`,
          actor: getActorDisplayName(),
        };

        if (existingIdx >= 0) {
          const existing = next[existingIdx];
          if (!existing.punchIn || existing.status === 'pending_leave' || existing.status === 'leave') {
            next[existingIdx] = {
              ...existing,
              status: targetStatus,
              linkedLeaveId: leave.id,
              location: `${leave.leaveType} (${leave.id})`,
              timeline: [...(existing.timeline || []), leaveTimelineEvent],
            };
          }
        } else {
          next.unshift({
            id: `ATT-LV-${leave.id}-${date}`,
            employeeId: leave.employeeId,
            employeeName: leave.employeeName,
            date,
            workingHours: leave.isHalfDay ? 4 : 0,
            effectiveHours: leave.isHalfDay ? 4 : 0,
            method: 'web',
            status: targetStatus,
            shiftId: shift.id,
            shiftName: shift.name,
            linkedLeaveId: leave.id,
            location: `${leave.leaveType} · ${leave.id}`,
            timeline: [leaveTimelineEvent],
          });
        }
      });

      return next;
    });
  };

  const performAttendanceAction = (
    employeeId: string,
    action: PunchActionType,
    options?: {
      date?: string;
      time?: string;
      method?: AttendanceRecord['method'];
      kioskDeviceId?: string;
      pin?: string;
      selfieUrl?: string;
      biometricScore?: number;
      location?: string;
      authorizedOverride?: boolean;
      overrideReason?: string;
      workMode?: 'present' | 'work_from_home' | 'field_duty';
    }
  ): {
    success: boolean;
    record?: AttendanceRecord;
    error?: string;
    warning?: string;
    requiresOverride?: boolean;
  } => {
    const emp = employees.find((e) => e.id === employeeId);
    const now = new Date();
    const dateStr = options?.date || now.toISOString().split('T')[0];
    const timeStr = options?.time || now.toTimeString().split(' ')[0];
    const method = options?.method || 'web';

    if (options?.kioskDeviceId) {
      const device = kioskDevices.find((d) => d.id === options.kioskDeviceId);
      if (!device) {
        const msg = 'Unauthorized kiosk terminal. Device is not registered in Kiosk Security.';
        showToast('error', msg, 'Kiosk Blocked');
        return { success: false, error: msg };
      }
      if (device.status !== 'Active') {
        const msg = `Kiosk terminal "${device.name}" is DISABLED by security administrator.`;
        showToast('error', msg, 'Device Disabled');
        logTimeAttendanceAudit({
          action: 'Kiosk Security',
          employeeId,
          employeeName: emp?.fullName || employeeId,
          previousValue: `Device ${device.deviceCode}: Disabled`,
          newValue: 'Punch Blocked',
          reason: `Attempted ${action} on disabled kiosk terminal.`,
        });
        return { success: false, error: msg };
      }
      if (device.requirePin && method !== 'face' && method !== 'qr' && !options?.authorizedOverride) {
        const expectedEmpPin = emp?.employeeCode.replace(/\D/g, '').slice(-4) || '1234';
        const enteredPin = (options.pin || '').trim();
        if (!enteredPin || (enteredPin !== expectedEmpPin && enteredPin !== '1234')) {
          const msg = `Invalid 4-digit Kiosk PIN for ${emp?.fullName || employeeId}. (Hint: Employee code digits ${expectedEmpPin} or 1234)`;
          showToast('error', msg, 'PIN Verification Failed');
          return { success: false, error: msg };
        }
      }
    }

    const shift = getApplicableShift(employeeId, dateStr, employees, shifts, shiftAssignments, attendanceRules);
    const existing = attendance.find((a) => a.employeeId === employeeId && a.date === dateStr);
    const monthPrefix = dateStr.slice(0, 7);
    const priorMonthlyLateCount = attendance.filter(
      (a) =>
        a.employeeId === employeeId &&
        a.date.startsWith(monthPrefix) &&
        a.date !== dateStr &&
        ((a.lateMinutes || 0) > 0 || a.status === 'late')
    ).length;

    const validation = validatePunchAction({
      action,
      existingRecord: existing,
      employee: emp,
      date: dateStr,
      shift,
      holidays,
      leaveRequests,
      authorizedOverride: options?.authorizedOverride,
      rules: attendanceRules,
    });

    if (!validation.valid) {
      showToast(validation.requiresOverride ? 'warning' : 'error', validation.error || 'Punch rejected.', 'Validation Alert');
      return {
        success: false,
        error: validation.error,
        warning: validation.warning,
        requiresOverride: validation.requiresOverride,
      };
    }

    if (!emp) {
      return { success: false, error: 'Employee not found.' };
    }

    if (action === 'check_in') {
      const metrics = calculateAttendanceMetrics({
        punchIn: timeStr,
        shift,
        overrideStatus: options?.workMode === 'work_from_home' || options?.workMode === 'field_duty' ? options.workMode : undefined,
        rules: attendanceRules,
        employee: emp,
        monthlyLateCount: priorMonthlyLateCount,
        isWeeklyOff: Boolean(validation.isWeeklyOff),
        isHoliday: Boolean(validation.holiday),
      });

      const timelineEvents: AttendanceTimelineEvent[] = [
        {
          id: `TL-${Date.now()}-IN`,
          timestamp: timeStr,
          type: 'check_in',
          title:
            options?.workMode === 'work_from_home'
              ? 'Check-In (Work From Home)'
              : options?.workMode === 'field_duty'
              ? 'Check-In (Field Duty)'
              : metrics.computedStatus === 'late'
              ? `Check-In (Late by ${metrics.lateMinutes}m)`
              : 'Check-In (On Time)',
          details: `${shift.name} · ${options?.location || emp.branchName}`,
          actor: emp.fullName,
          method: method.toUpperCase(),
        },
      ];

      if (options?.authorizedOverride) {
        timelineEvents.push({
          id: `TL-${Date.now()}-OVR`,
          timestamp: timeStr,
          type: 'override',
          title: 'Authorized Leave Conflict Override',
          details: options.overrideReason || 'Manager/HR authorized Check-In on approved leave date.',
          actor: getActorDisplayName(),
        });
      }

      const normalizedPunchMethod: 'Face Verification' | 'Manual Punch' | 'Admin Correction' =
        method === 'face' || method === 'selfie'
          ? 'Face Verification'
          : method === 'override'
          ? 'Admin Correction'
          : 'Manual Punch';

      const newRecord: AttendanceRecord = {
        ...(existing || {}),
        id: existing?.id || `ATT-${Date.now()}`,
        employeeId,
        employeeName: emp.fullName,
        date: dateStr,
        punchIn: timeStr,
        punchOut: undefined,
        workingHours: 0,
        effectiveHours: 0,
        breakMinutes: 0,
        breakSessions: [],
        lateMinutes: metrics.lateMinutes,
        earlyExitMinutes: 0,
        overtimeMinutes: 0,
        overtimeHours: 0,
        method,
        checkInMethod: normalizedPunchMethod,
        status: metrics.computedStatus,
        shiftId: shift.id,
        shiftName: shift.name,
        selfieUrl: options?.selfieUrl || emp.avatarUrl,
        biometricScore:
          options?.biometricScore ||
          (method === 'face' || method === 'kiosk' || method === 'selfie' ? 98.8 : undefined),
        location: options?.location || `${emp.branchName} (${normalizedPunchMethod})`,
        timeline: [...(existing?.timeline || []), ...timelineEvents],
        isOverridden: Boolean(options?.authorizedOverride),
        overrideBy: options?.authorizedOverride ? getActorDisplayName() : undefined,
        overrideReason: options?.overrideReason,
      };

      setAttendance((prev) => {
        const duplicateCheckIn = prev.some(
          (a) => a.employeeId === employeeId && a.date === dateStr && Boolean(a.punchIn)
        );
        if (duplicateCheckIn) return prev;
        const has = prev.some((a) => a.id === newRecord.id);
        return has ? prev.map((a) => (a.id === newRecord.id ? newRecord : a)) : [newRecord, ...prev];
      });

      logTimeAttendanceAudit({
        action: method === 'kiosk' ? 'Kiosk Punch' : 'Check-In',
        employeeId,
        employeeName: emp.fullName,
        previousValue: existing ? existing.status : 'Not Punched',
        newValue: `Check-In ${timeStr} (${newRecord.status}) · ${normalizedPunchMethod}`,
        reason: options?.overrideReason || `${normalizedPunchMethod} · ${shift.name}`,
      });

      if (metrics.lateMinutes > 0) {
        addTimeAttendanceNotification({
          recipientRole: 'manager',
          employeeId,
          title: 'Late Arrival Logged',
          message: `${emp.fullName} checked in ${metrics.lateMinutes} mins after shift start (${shift.startTime}).`,
          category: 'attendance',
          targetModule: 'attendance',
        });
      }

      showToast(
        'success',
        method === 'face'
          ? 'Face verified successfully. Check-in recorded.'
          : `${emp.fullName} checked IN at ${timeStr} (${normalizedPunchMethod})`,
        method === 'face' ? 'Face Verified ✓' : 'Check-In Confirmed'
      );
      return { success: true, record: newRecord, warning: validation.warning };
    }

    if (action === 'break_start' && existing) {
      const nextSessions = [...(existing.breakSessions || []), { start: timeStr, minutes: 0 }];
      const tlEvent: AttendanceTimelineEvent = {
        id: `TL-${Date.now()}-BRK-S`,
        timestamp: timeStr,
        type: 'break_start',
        title: 'Break Started',
        details: `Initiated via ${method.toUpperCase()}`,
        actor: emp.fullName,
      };
      const updatedRecord: AttendanceRecord = {
        ...existing,
        breakStart: timeStr,
        breakSessions: nextSessions,
        timeline: [...(existing.timeline || []), tlEvent],
      };
      setAttendance((prev) => prev.map((a) => (a.id === existing.id ? updatedRecord : a)));
      logTimeAttendanceAudit({
        action: 'Break Start',
        employeeId,
        employeeName: emp.fullName,
        previousValue: 'Working',
        newValue: `Break started at ${timeStr}`,
        reason: `Initiated via ${method.toUpperCase()}`,
      });
      showToast('info', `${emp.fullName} started break at ${timeStr}.`, 'Break Started');
      return { success: true, record: updatedRecord };
    }

    if (action === 'break_end' && existing) {
      const sessions = [...(existing.breakSessions || [])];
      const openIdx = sessions.findIndex((s) => s.start && !s.end);
      const startMins = openIdx >= 0 ? parseTimeToMinutes(sessions[openIdx].start) : parseTimeToMinutes(existing.breakStart);
      const endMins = parseTimeToMinutes(timeStr);
      const diffMins =
        startMins !== null && endMins !== null
          ? Math.max(1, endMins >= startMins ? endMins - startMins : 1440 - startMins + endMins)
          : 15;

      if (openIdx >= 0) {
        sessions[openIdx] = { ...sessions[openIdx], end: timeStr, minutes: diffMins };
      } else {
        sessions.push({ start: existing.breakStart || timeStr, end: timeStr, minutes: diffMins });
      }
      const totalBreakMins = sessions.reduce((s, b) => s + (b.minutes || 0), 0);

      const tlEvent: AttendanceTimelineEvent = {
        id: `TL-${Date.now()}-BRK-E`,
        timestamp: timeStr,
        type: 'break_end',
        title: `Break Ended (${diffMins} mins)`,
        details: `Total break today: ${totalBreakMins} mins`,
        actor: emp.fullName,
      };
      const updatedRecord: AttendanceRecord = {
        ...existing,
        breakEnd: timeStr,
        breakMinutes: totalBreakMins,
        breakSessions: sessions,
        timeline: [...(existing.timeline || []), tlEvent],
      };
      setAttendance((prev) => prev.map((a) => (a.id === existing.id ? updatedRecord : a)));
      logTimeAttendanceAudit({
        action: 'Break End',
        employeeId,
        employeeName: emp.fullName,
        previousValue: `Break Started (${existing.breakStart})`,
        newValue: `Break Ended ${timeStr} (${diffMins} mins)`,
        reason: `Total break duration: ${totalBreakMins} mins`,
      });
      showToast('success', `${emp.fullName} resumed work at ${timeStr} (${diffMins}m break).`, 'Break Ended');
      return { success: true, record: updatedRecord };
    }

    if (action === 'check_out' && existing) {
      const metrics = calculateAttendanceMetrics({
        punchIn: existing.punchIn,
        punchOut: timeStr,
        breakSessions: existing.breakSessions,
        shift,
        overrideStatus:
          existing.status === 'work_from_home' || existing.status === 'field_duty' ? existing.status : undefined,
        rules: attendanceRules,
        employee: emp,
        monthlyLateCount: priorMonthlyLateCount,
        isWeeklyOff: isWeeklyOffDate(dateStr, shift),
        isHoliday: Boolean(getHolidayForDate(dateStr, emp, holidays)),
      });

      const tlEvent: AttendanceTimelineEvent = {
        id: `TL-${Date.now()}-OUT`,
        timestamp: timeStr,
        type: 'check_out',
        title: `Check-Out (${metrics.effectiveHours}h effective)`,
        details:
          metrics.overtimeHours > 0
            ? `Overtime: +${metrics.overtimeHours} hrs`
            : metrics.earlyExitMinutes > 0
            ? `Early exit by ${metrics.earlyExitMinutes} mins`
            : 'Completed shift hours',
        actor: emp.fullName,
        method: method.toUpperCase(),
      };

      const normalizedCheckoutMethod: 'Face Verification' | 'Manual Punch' | 'Admin Correction' =
        method === 'face' || method === 'selfie'
          ? 'Face Verification'
          : method === 'override'
          ? 'Admin Correction'
          : 'Manual Punch';

      const fallbackCheckInMethod: 'Face Verification' | 'Manual Punch' | 'Admin Correction' =
        existing.method === 'face' || existing.method === 'selfie'
          ? 'Face Verification'
          : existing.method === 'override'
          ? 'Admin Correction'
          : 'Manual Punch';

      const updatedRecord: AttendanceRecord = {
        ...existing,
        punchOut: timeStr,
        checkInMethod: existing.checkInMethod || fallbackCheckInMethod,
        checkOutMethod: normalizedCheckoutMethod,
        workingHours: metrics.workingHours,
        breakMinutes: metrics.breakMinutes,
        effectiveHours: metrics.effectiveHours,
        lateMinutes: metrics.lateMinutes,
        earlyExitMinutes: metrics.earlyExitMinutes,
        overtimeMinutes: metrics.overtimeMinutes,
        overtimeHours: metrics.overtimeHours,
        status: metrics.computedStatus,
        timeline: [...(existing.timeline || []), tlEvent],
      };

      setAttendance((prev) => prev.map((a) => (a.id === existing.id ? updatedRecord : a)));
      logTimeAttendanceAudit({
        action: method === 'kiosk' ? 'Kiosk Punch' : 'Check-Out',
        employeeId,
        employeeName: emp.fullName,
        previousValue: `Checked In ${existing.punchIn}`,
        newValue: `Check-Out ${timeStr} (${metrics.effectiveHours} hrs) · ${normalizedCheckoutMethod}`,
        reason: `${normalizedCheckoutMethod} · OT: ${metrics.overtimeHours}h`,
      });

      if (metrics.overtimeHours > 0) {
        addTimeAttendanceNotification({
          recipientRole: 'hr',
          employeeId,
          title: 'Overtime Logged',
          message: `${emp.fullName} logged ${metrics.overtimeHours} hrs overtime on ${dateStr}.`,
          category: 'attendance',
          targetModule: 'attendance',
        });
      }

      showToast(
        'success',
        method === 'face'
          ? 'Face verified successfully. Check-out recorded.'
          : `${emp.fullName} checked OUT at ${timeStr} (${normalizedCheckoutMethod})`,
        method === 'face' ? 'Face Verified ✓' : 'Check-Out Confirmed'
      );
      return { success: true, record: updatedRecord };
    }

    return { success: false, error: 'Unsupported attendance action.' };
  };

  const recordPunch = (
    employeeId: string,
    method: 'web' | 'kiosk' | 'geo' | 'selfie',
    options?: {
      selfieUrl?: string;
      biometricScore?: number;
      location?: string;
      status?: 'present' | 'absent' | 'late' | 'half_day';
      regularizationReason?: string;
    }
  ) => {
    const emp = employees.find((e) => e.id === employeeId);
    const todayStr = new Date().toISOString().split('T')[0];
    const existing = attendance.find((a) => a.employeeId === employeeId && a.date === todayStr);
    const action: PunchActionType = existing && existing.punchIn && !existing.punchOut ? 'check_out' : 'check_in';

    const res = performAttendanceAction(employeeId, action, {
      method,
      selfieUrl: options?.selfieUrl,
      biometricScore: options?.biometricScore,
      location: options?.location,
      authorizedOverride: Boolean(options?.regularizationReason),
      overrideReason: options?.regularizationReason,
    });

    if (res.record) {
      emitHrmsNotification({
        dedupeKey: `att-punch:${employeeId}:${todayStr}:${action}`,
        category: 'Attendance',
        title: action === 'check_in' ? 'Attendance Check-In Recorded' : 'Attendance Check-Out Recorded',
        message: `${emp?.fullName || 'Employee'} completed ${action === 'check_in' ? 'check-in' : 'check-out'} via ${method.toUpperCase()}.`,
        recipientUserIds: [employeeId],
        excludeRoles: ['super_admin'],
        requiredModule: 'attendance',
        subjectEmployeeId: employeeId,
        targetModule: 'attendance',
        severity: 'success',
      });
      return res.record;
    }

    return (
      existing || {
        id: `ATT-${Date.now()}`,
        employeeId,
        employeeName: emp?.fullName || 'Employee',
        date: todayStr,
        workingHours: 0,
        method,
        status: options?.status || 'absent',
        location: options?.location,
      }
    );
  };

  const submitAttendanceCorrection = (
    req: Omit<AttendanceCorrectionRequest, 'id' | 'status' | 'requestedDate' | 'previousSnapshot'>
  ) => {
    const existing = attendance.find((a) => a.employeeId === req.employeeId && a.date === req.date);
    const prevSnapshot = existing
      ? `In: ${existing.punchIn || '--:--'} | Out: ${existing.punchOut || '--:--'} | Status: ${existing.status}`
      : 'No Attendance Record';

    const newReq: AttendanceCorrectionRequest = {
      ...req,
      id: `CORR-${Date.now().toString().slice(-6)}`,
      status: 'Pending',
      requestedDate: new Date().toISOString().split('T')[0],
      previousSnapshot: prevSnapshot,
    };

    setAttendanceCorrections((prev) => [newReq, ...prev]);
    logTimeAttendanceAudit({
      action: 'Attendance Correction',
      employeeId: req.employeeId,
      employeeName: req.employeeName,
      previousValue: prevSnapshot,
      newValue: `Requested In: ${req.requestedInTime} | Out: ${req.requestedOutTime}`,
      reason: `${req.correctionType}: ${req.reason}`,
    });
    addTimeAttendanceNotification({
      recipientRole: 'hr',
      employeeId: req.employeeId,
      title: 'Attendance Correction Requested',
      message: `${req.employeeName} requested ${req.correctionType} correction for ${req.date}.`,
      category: 'attendance',
      targetModule: 'attendance',
    });
    showToast('success', `Correction request ${newReq.id} submitted for Manager/HR approval.`, 'Correction Submitted');
    return newReq;
  };

  const approveAttendanceCorrection = (id: string, remarks?: string) => {
    const req = attendanceCorrections.find((c) => c.id === id);
    if (!req || req.status !== 'Pending') return;

    const today = new Date().toISOString().split('T')[0];
    const approver = getActorDisplayName();
    const shift = getApplicableShift(req.employeeId, req.date, employees, shifts, shiftAssignments);
    const existing = attendance.find((a) => a.employeeId === req.employeeId && a.date === req.date);

    const metrics = calculateAttendanceMetrics({
      punchIn: req.requestedInTime,
      punchOut: req.requestedOutTime,
      breakSessions: existing?.breakSessions,
      shift,
    });

    const tlEvent: AttendanceTimelineEvent = {
      id: `TL-${Date.now()}-CORR`,
      timestamp: today,
      type: 'correction',
      title: `Attendance Correction Approved (${req.correctionType})`,
      details: `${req.requestedInTime} → ${req.requestedOutTime} (${metrics.effectiveHours} hrs). ${remarks || ''}`,
      actor: approver,
    };

    if (existing) {
      const updatedRecord: AttendanceRecord = {
        ...existing,
        punchIn: req.requestedInTime,
        punchOut: req.requestedOutTime,
        checkInMethod: 'Admin Correction',
        checkOutMethod: 'Admin Correction',
        workingHours: metrics.workingHours,
        effectiveHours: metrics.effectiveHours,
        lateMinutes: metrics.lateMinutes,
        earlyExitMinutes: metrics.earlyExitMinutes,
        overtimeMinutes: metrics.overtimeMinutes,
        overtimeHours: metrics.overtimeHours,
        status: metrics.computedStatus,
        shiftId: shift.id,
        shiftName: shift.name,
        regularizationReason: req.reason,
        regularizationStatus: 'approved',
        timeline: [...(existing.timeline || []), tlEvent],
      };
      setAttendance((prev) => prev.map((a) => (a.id === existing.id ? updatedRecord : a)));
    } else {
      const emp = employees.find((e) => e.id === req.employeeId);
      const created: AttendanceRecord = {
        id: `ATT-CORR-${Date.now()}`,
        employeeId: req.employeeId,
        employeeName: req.employeeName,
        date: req.date,
        punchIn: req.requestedInTime,
        punchOut: req.requestedOutTime,
        workingHours: metrics.workingHours,
        effectiveHours: metrics.effectiveHours,
        lateMinutes: metrics.lateMinutes,
        earlyExitMinutes: metrics.earlyExitMinutes,
        overtimeMinutes: metrics.overtimeMinutes,
        overtimeHours: metrics.overtimeHours,
        method: 'override',
        checkInMethod: 'Admin Correction',
        checkOutMethod: 'Admin Correction',
        status: metrics.computedStatus,
        shiftId: shift.id,
        shiftName: shift.name,
        location: `${emp?.branchName || 'HQ'} (Admin Correction)`,
        regularizationReason: req.reason,
        regularizationStatus: 'approved',
        timeline: [tlEvent],
      };
      setAttendance((prev) => [created, ...prev]);
    }

    setAttendanceCorrections((prev) =>
      prev.map((c) =>
        c.id === id
          ? { ...c, status: 'Approved', approverName: approver, approvedDate: today, remarks: remarks || 'Verified & approved.' }
          : c
      )
    );

    logTimeAttendanceAudit({
      action: 'Correction Approved',
      employeeId: req.employeeId,
      employeeName: req.employeeName,
      previousValue: req.previousSnapshot || 'Prior Attendance',
      newValue: `In: ${req.requestedInTime} | Out: ${req.requestedOutTime} | ${metrics.computedStatus}`,
      reason: remarks || req.reason,
    });
    addTimeAttendanceNotification({
      recipientRole: 'employee',
      employeeId: req.employeeId,
      title: 'Attendance Correction Approved',
      message: `Your ${req.correctionType} request for ${req.date} was approved (${metrics.effectiveHours}h).`,
      category: 'attendance',
      targetModule: 'attendance',
    });
    showToast('success', `Correction ${id} approved and attendance recalculated.`, 'Correction Approved');
  };

  const rejectAttendanceCorrection = (id: string, remarks?: string) => {
    const req = attendanceCorrections.find((c) => c.id === id);
    if (!req || req.status !== 'Pending') return;
    const today = new Date().toISOString().split('T')[0];

    setAttendanceCorrections((prev) =>
      prev.map((c) =>
        c.id === id
          ? { ...c, status: 'Rejected', approverName: getActorDisplayName(), approvedDate: today, remarks: remarks || 'Rejected by reviewer.' }
          : c
      )
    );

    logTimeAttendanceAudit({
      action: 'Correction Rejected',
      employeeId: req.employeeId,
      employeeName: req.employeeName,
      previousValue: 'Pending Correction',
      newValue: 'Rejected',
      reason: remarks || 'Insufficient evidence.',
    });
    addTimeAttendanceNotification({
      recipientRole: 'employee',
      employeeId: req.employeeId,
      title: 'Attendance Correction Rejected',
      message: `Your correction request for ${req.date} was rejected. Reason: ${remarks || 'Rejected'}`,
      category: 'attendance',
      targetModule: 'attendance',
    });
    showToast('warning', `Correction ${id} rejected.`, 'Correction Rejected');
  };

  const adminOverrideAttendance = (payload: {
    employeeId: string;
    date: string;
    punchIn?: string;
    punchOut?: string;
    status: AttendanceRecord['status'];
    reason: string;
  }) => {
    const canOverrideAttendance =
      hasPermission('attendance', 'manage') || hasPermission('attendance', 'edit');
    if (!canOverrideAttendance) {
      showToast('error', 'Admin Override requires Attendance edit or manage permission.', 'Permission Denied');
      return;
    }
    const emp = employees.find((e) => e.id === payload.employeeId);
    if (!emp || !payload.reason.trim()) return;

    const shift = getApplicableShift(payload.employeeId, payload.date, employees, shifts, shiftAssignments);
    const existing = attendance.find((a) => a.employeeId === payload.employeeId && a.date === payload.date);
    const metrics = calculateAttendanceMetrics({
      punchIn: payload.punchIn,
      punchOut: payload.punchOut,
      breakSessions: existing?.breakSessions,
      shift,
      overrideStatus: payload.status,
    });

    const nowTs = new Date().toLocaleString('en-IN');
    const actor = getActorDisplayName();
    const originalSnapshot = existing?.overrideOriginalSnapshot || {
      punchIn: existing?.punchIn,
      punchOut: existing?.punchOut,
      status: existing?.status || 'absent',
      workingHours: existing?.workingHours || 0,
    };

    const tlEvent: AttendanceTimelineEvent = {
      id: `TL-${Date.now()}-ADM`,
      timestamp: nowTs,
      type: 'override',
      title: `Admin Override → ${payload.status.toUpperCase()}`,
      details: `Reason: ${payload.reason}`,
      actor,
    };

    if (existing) {
      const updated: AttendanceRecord = {
        ...existing,
        punchIn: payload.punchIn || existing.punchIn,
        punchOut: payload.punchOut || existing.punchOut,
        workingHours: metrics.workingHours,
        effectiveHours: metrics.effectiveHours,
        lateMinutes: metrics.lateMinutes,
        earlyExitMinutes: metrics.earlyExitMinutes,
        overtimeMinutes: metrics.overtimeMinutes,
        overtimeHours: metrics.overtimeHours,
        status: payload.status,
        method: 'override',
        checkInMethod: 'Admin Correction',
        checkOutMethod: payload.punchOut ? 'Admin Correction' : existing.checkOutMethod,
        isOverridden: true,
        overrideBy: actor,
        overrideReason: payload.reason,
        overrideTimestamp: nowTs,
        overrideOriginalSnapshot: originalSnapshot,
        timeline: [...(existing.timeline || []), tlEvent],
      };
      setAttendance((prev) => prev.map((a) => (a.id === existing.id ? updated : a)));
    } else {
      const created: AttendanceRecord = {
        id: `ATT-OVR-${Date.now()}`,
        employeeId: payload.employeeId,
        employeeName: emp.fullName,
        date: payload.date,
        punchIn: payload.punchIn,
        punchOut: payload.punchOut,
        workingHours: metrics.workingHours,
        effectiveHours: metrics.effectiveHours,
        lateMinutes: metrics.lateMinutes,
        earlyExitMinutes: metrics.earlyExitMinutes,
        overtimeMinutes: metrics.overtimeMinutes,
        overtimeHours: metrics.overtimeHours,
        method: 'override',
        checkInMethod: 'Admin Correction',
        checkOutMethod: payload.punchOut ? 'Admin Correction' : undefined,
        status: payload.status,
        shiftId: shift.id,
        shiftName: shift.name,
        location: `${emp.branchName} (Admin Correction)`,
        isOverridden: true,
        overrideBy: actor,
        overrideReason: payload.reason,
        overrideTimestamp: nowTs,
        overrideOriginalSnapshot: originalSnapshot,
        timeline: [tlEvent],
      };
      setAttendance((prev) => [created, ...prev]);
    }

    logTimeAttendanceAudit({
      action: 'Admin Override',
      employeeId: emp.id,
      employeeName: emp.fullName,
      previousValue: `${originalSnapshot.status} (${originalSnapshot.punchIn || '--'} - ${originalSnapshot.punchOut || '--'})`,
      newValue: `${payload.status} (${payload.punchIn || '--'} - ${payload.punchOut || '--'})`,
      reason: payload.reason,
    });
    showToast('success', `Admin Override applied for ${emp.fullName} on ${payload.date}.`, 'Override Saved');
  };

  const submitLeaveRequest = (req: Omit<LeaveRequest, 'id' | 'status' | 'currentTier' | 'approvalTiers' | 'appliedDate'>) => {
    if (!req.fromDate || !req.toDate || req.fromDate > req.toDate) {
      showToast('error', 'Leave end date cannot be earlier than start date.', 'Invalid Leave Dates');
      return;
    }

    // Block overlapping pending or approved leave requests for the same employee
    const overlapping = leaveRequests.find(
      (l) =>
        l.employeeId === req.employeeId &&
        (l.status === 'pending' || l.status === 'approved') &&
        req.fromDate <= l.toDate &&
        req.toDate >= l.fromDate
    );
    if (overlapping) {
      showToast(
        'error',
        `Overlapping leave dates detected with existing ${overlapping.status} request ${overlapping.id} (${overlapping.fromDate} to ${overlapping.toDate}).`,
        'Overlapping Leave Blocked'
      );
      return;
    }

    const emp = employees.find((e) => e.id === req.employeeId);
    const shift = getApplicableShift(req.employeeId, req.fromDate, employees, shifts, shiftAssignments);
    const policy = leavePolicies.find((p) => p.leaveType === req.leaveType);
    const breakdown = calculateLeaveDaysBreakdown({
      fromDate: req.fromDate,
      toDate: req.toDate,
      isHalfDay: Boolean(req.isHalfDay),
      employee: emp,
      shift,
      holidays,
      deductOnHolidayOrWeeklyOff: Boolean(policy?.deductOnHolidayOrWeeklyOff),
    });

    const effectiveDays = breakdown.deductibleDays > 0 ? breakdown.deductibleDays : req.days;

    // Validate available leave balance for paid leave types (exclude Unpaid/LWP & WFH)
    const isUnpaidOrNonBalanceLeave =
      req.leaveType === 'Unpaid Leave (LWP)' ||
      req.leaveType === 'Work From Home (WFH)' ||
      req.leaveType.toLowerCase().includes('unpaid') ||
      req.leaveType.toLowerCase().includes('lop') ||
      req.leaveType.toLowerCase().includes('lwp');
    if (!isUnpaidOrNonBalanceLeave) {
      const empBal = leaveBalances[req.employeeId];
      const bucketKey = getLeaveBalanceBucketKey(req.leaveType);
      const bucket = empBal ? empBal[bucketKey] : undefined;
      const availableDays = bucket ? bucket.available : (policy?.annualLimit ?? 12);
      if (effectiveDays > availableDays) {
        showToast(
          'error',
          `Insufficient ${req.leaveType} balance: requested ${effectiveDays} day(s), only ${availableDays} day(s) available.`,
          'Insufficient Leave Balance'
        );
        return;
      }
    }

    const newReq: LeaveRequest = {
      ...req,
      days: effectiveDays,
      workingDaysCount: breakdown.workingDaysCount,
      holidaysCount: breakdown.holidaysCount,
      weeklyOffsCount: breakdown.weeklyOffsCount,
      id: `LV-2026-${String(leaveRequests.length + 90).padStart(3, '0')}`,
      status: 'pending',
      currentTier: 1,
      appliedDate: new Date().toISOString().split('T')[0],
      approvalTiers: [
        { tier: 1, tierName: 'Tier 1: Reporting Lead', reviewerName: emp?.reportingManager || 'Reporting Manager', reviewerRole: 'Team Lead', status: 'pending' },
        { tier: 2, tierName: 'Tier 2: Department Head (HOD)', reviewerName: 'HOD', reviewerRole: 'Department Head', status: 'pending' },
        { tier: 3, tierName: 'Tier 3: HR Compliance', reviewerName: employees.find((e) => e.hrmsRole === 'hr_admin')?.fullName || 'HR Compliance Desk', reviewerRole: 'Head HR', status: 'pending' },
        { tier: 4, tierName: 'Tier 4: Managing Director / Finance', reviewerName: employees.find((e) => e.hrmsRole === 'managing_director')?.fullName || 'Managing Director', reviewerRole: 'Managing Director', status: 'pending' },
      ],
    };

    setLeaveRequests((prev) => [newReq, ...prev]);
    syncLeaveToAttendance(newReq, 'pending');
    logTimeAttendanceAudit({
      action: 'Leave Application',
      employeeId: newReq.employeeId,
      employeeName: newReq.employeeName,
      previousValue: 'Available Balance',
      newValue: `${newReq.id}: Pending (${newReq.leaveType}, ${effectiveDays}d)`,
      reason: newReq.reason,
    });
    addTimeAttendanceNotification({
      recipientRole: 'manager',
      employeeId: newReq.employeeId,
      title: 'New Leave Application',
      message: `${newReq.employeeName} applied for ${effectiveDays} day(s) of ${newReq.leaveType} (${newReq.fromDate} to ${newReq.toDate}).`,
      category: 'leave',
      targetModule: 'leave',
    });
    emitHrmsNotification({
      dedupeKey: `leave-submitted:${newReq.id}`,
      category: 'Leave',
      title: 'Leave Request',
      message: `${newReq.employeeName} submitted a ${newReq.leaveType} request (${effectiveDays}d: ${newReq.fromDate} to ${newReq.toDate}).`,
      recipientRoles: ['manager', 'hr_manager', 'super_admin'],
      requiredModule: 'leave',
      subjectEmployeeId: newReq.employeeId,
      targetModule: 'leave',
      severity: 'warning',
    });
    showToast('success', `Leave application ${newReq.id} (${effectiveDays} working day(s)) submitted.`, 'Leave Submitted');
  };

  const approveLeaveDirect = (id: string, comments?: string) => {
    const canApproveLeave =
      resolveRbacRoleKey(activeRole) === 'super_admin' ||
      checkRolePermission(rolePermissions, activeRole, 'leave', 'approve');
    if (!canApproveLeave) {
      showToast('error', 'Your role does not have permission to approve leave requests.', 'Unauthorized Action');
      return;
    }
    const target = leaveRequests.find((l) => l.id === id);
    if (!target || target.status === 'approved' || target.status === 'cancelled') return;
    const timestampStr = new Date().toLocaleString();
    const updated: LeaveRequest = {
      ...target,
      status: 'approved',
      currentTier: 4,
      approvalTiers: target.approvalTiers.map((t) =>
        t.status === 'approved'
          ? t
          : { ...t, status: 'approved', timestamp: timestampStr, comments: comments || `Approved by ${getActorDisplayName()}` }
      ),
    };
    setLeaveRequests((prev) => prev.map((l) => (l.id === id ? updated : l)));
    adjustEmployeeLeaveBalance(target.employeeId, target.leaveType, target.days);
    syncLeaveToAttendance(updated, 'approved');
    logTimeAttendanceAudit({
      action: 'Leave Approval',
      employeeId: target.employeeId,
      employeeName: target.employeeName,
      previousValue: `${target.id}: ${target.status}`,
      newValue: `Approved (${target.days}d deducted)`,
      reason: comments || 'Direct HR/Manager approval granted.',
    });
    addTimeAttendanceNotification({
      recipientRole: 'employee',
      employeeId: target.employeeId,
      title: 'Leave Request Approved',
      message: `Your leave ${target.id} (${target.fromDate} to ${target.toDate}) has been approved.`,
      category: 'leave',
      targetModule: 'leave',
    });
    emitHrmsNotification({
      dedupeKey: `leave-approved:${target.id}`,
      category: 'Leave',
      title: 'Leave Approved',
      message: `Your leave request ${target.id} (${target.fromDate} to ${target.toDate}) has been approved.`,
      recipientUserIds: [target.employeeId],
      excludeRoles: ['super_admin'],
      requiredModule: 'leave',
      subjectEmployeeId: target.employeeId,
      targetModule: 'leave',
      severity: 'success',
    });
    showToast('success', `Leave ${target.id} approved. Balance updated & attendance synced.`, 'Leave Approved');
  };

  const rejectLeaveDirect = (id: string, comments?: string) => {
    const canRejectLeave =
      resolveRbacRoleKey(activeRole) === 'super_admin' ||
      checkRolePermission(rolePermissions, activeRole, 'leave', 'reject') ||
      checkRolePermission(rolePermissions, activeRole, 'leave', 'approve');
    if (!canRejectLeave) {
      showToast('error', 'Your role does not have permission to reject leave requests.', 'Unauthorized Action');
      return;
    }
    const target = leaveRequests.find((l) => l.id === id);
    if (!target || target.status === 'rejected' || target.status === 'cancelled') return;
    const timestampStr = new Date().toLocaleString();
    const updated: LeaveRequest = {
      ...target,
      status: 'rejected',
      approvalTiers: target.approvalTiers.map((t, idx) =>
        idx === target.currentTier - 1
          ? { ...t, status: 'rejected', timestamp: timestampStr, comments: comments || 'Rejected by reviewer.' }
          : t
      ),
    };
    setLeaveRequests((prev) => prev.map((l) => (l.id === id ? updated : l)));
    if (target.status === 'approved') {
      adjustEmployeeLeaveBalance(target.employeeId, target.leaveType, -target.days);
    }
    syncLeaveToAttendance(updated, 'clear');
    logTimeAttendanceAudit({
      action: 'Leave Rejection',
      employeeId: target.employeeId,
      employeeName: target.employeeName,
      previousValue: `${target.id}: ${target.status}`,
      newValue: 'Rejected',
      reason: comments || 'Rejected.',
    });
    addTimeAttendanceNotification({
      recipientRole: 'employee',
      employeeId: target.employeeId,
      title: 'Leave Request Rejected',
      message: `Your leave ${target.id} (${target.fromDate} to ${target.toDate}) was rejected.`,
      category: 'leave',
      targetModule: 'leave',
    });
    emitHrmsNotification({
      dedupeKey: `leave-rejected:${target.id}`,
      category: 'Leave',
      title: 'Leave Rejected',
      message: `Your leave request ${target.id} (${target.fromDate} to ${target.toDate}) was declined.`,
      recipientUserIds: [target.employeeId],
      excludeRoles: ['super_admin'],
      requiredModule: 'leave',
      subjectEmployeeId: target.employeeId,
      targetModule: 'leave',
      severity: 'warning',
    });
    showToast('warning', `Leave ${target.id} rejected and pending attendance markers cleared.`, 'Leave Rejected');
  };

  const cancelLeaveRequest = (id: string, reason?: string) => {
    const target = leaveRequests.find((l) => l.id === id);
    if (!target || target.status === 'cancelled') return;
    const wasApproved = target.status === 'approved';
    const updated: LeaveRequest = {
      ...target,
      status: 'cancelled',
      cancelledAt: new Date().toISOString().split('T')[0],
    };
    setLeaveRequests((prev) => prev.map((l) => (l.id === id ? updated : l)));
    if (wasApproved) {
      adjustEmployeeLeaveBalance(target.employeeId, target.leaveType, -target.days);
    }
    syncLeaveToAttendance(updated, 'clear');
    logTimeAttendanceAudit({
      action: 'Leave Cancelled',
      employeeId: target.employeeId,
      employeeName: target.employeeName,
      previousValue: `${target.id}: ${target.status}`,
      newValue: wasApproved ? `Cancelled (${target.days}d balance restored)` : 'Cancelled',
      reason: reason || 'Cancelled by employee/HR.',
    });
    showToast(
      'info',
      wasApproved
        ? `Leave ${target.id} cancelled. ${target.days} day(s) restored to quota.`
        : `Leave ${target.id} cancelled.`,
      'Leave Cancelled'
    );
  };

  const updateLeavePolicy = (id: string, updates: Partial<LeavePolicyConfig>) => {
    setLeavePolicies((prev) => prev.map((p) => (p.id === id ? { ...p, ...updates } : p)));
    showToast('success', 'Leave policy rule saved.', 'Policy Updated');
  };

  const advanceWorkflowTier = (
    entityType: 'leave' | 'gate_pass' | 'staff_movement',
    id: string,
    action: 'approve' | 'reject' | 'clarify',
    comments?: string,
    signature?: string
  ) => {
    const timestampStr = new Date().toLocaleString();

    if (entityType === 'leave') {
      const target = leaveRequests.find((item) => item.id === id);
      if (!target) return;

      const updatedTiers = [...target.approvalTiers];
      const currIdx = target.currentTier - 1;
      let nextStatus: LeaveRequest['status'] = target.status;
      let nextTier = target.currentTier;

      if (action === 'approve') {
        updatedTiers[currIdx] = {
          ...updatedTiers[currIdx],
          status: 'approved',
          timestamp: timestampStr,
          comments: comments || 'Approved & cleared.',
          signature,
        };
        const isFinalTier = target.currentTier === 4;
        nextTier = (isFinalTier ? 4 : target.currentTier + 1) as 1 | 2 | 3 | 4;
        nextStatus = isFinalTier ? 'approved' : 'pending';
      } else if (action === 'reject') {
        updatedTiers[currIdx] = {
          ...updatedTiers[currIdx],
          status: 'rejected',
          timestamp: timestampStr,
          comments: comments || 'Rejected at this review tier.',
          signature,
        };
        nextStatus = 'rejected';
      } else {
        updatedTiers[currIdx] = {
          ...updatedTiers[currIdx],
          status: 'clarification',
          timestamp: timestampStr,
          comments: comments || 'Additional supporting clarification required.',
          signature,
        };
        nextStatus = 'clarification';
      }

      const updatedLeave: LeaveRequest = {
        ...target,
        approvalTiers: updatedTiers,
        currentTier: nextTier,
        status: nextStatus,
      };

      setLeaveRequests((prev) => prev.map((item) => (item.id === id ? updatedLeave : item)));

      if (nextStatus === 'approved') {
        adjustEmployeeLeaveBalance(target.employeeId, target.leaveType, target.days);
        syncLeaveToAttendance(updatedLeave, 'approved');
        logTimeAttendanceAudit({
          action: 'Leave Approval',
          employeeId: target.employeeId,
          employeeName: target.employeeName,
          previousValue: `${target.id}: Pending`,
          newValue: `Approved (${target.days}d deducted)`,
          reason: comments || 'Tier 4 clearance completed.',
        });
        addTimeAttendanceNotification({
          recipientRole: 'employee',
          employeeId: target.employeeId,
          title: 'Leave Fully Approved',
          message: `Your ${target.leaveType} (${target.fromDate} to ${target.toDate}) is fully approved.`,
          category: 'leave',
          targetModule: 'leave',
        });
      } else if (nextStatus === 'rejected' || nextStatus === 'clarification') {
        syncLeaveToAttendance(updatedLeave, 'clear');
        logTimeAttendanceAudit({
          action: nextStatus === 'rejected' ? 'Leave Rejection' : 'Leave Clarification',
          employeeId: target.employeeId,
          employeeName: target.employeeName,
          previousValue: `${target.id}: Tier ${target.currentTier}`,
          newValue: nextStatus === 'rejected' ? 'Rejected' : 'Clarification Requested',
          reason: comments || 'Tier review note logged.',
        });
      }
    } else if (entityType === 'staff_movement') {
      const targetPass = staffMovements.find((item) => item.id === id);
      if (!targetPass) return;

      const requiredAction = action === 'reject' ? 'reject' : 'approve';
      const isSuperAdminAuthorized =
        resolveRbacRoleKey(activeRole) === 'super_admin' &&
        checkRolePermission(rolePermissions, activeRole, 'staff_movement', requiredAction);
      if (!isSuperAdminAuthorized) {
        showToast(
          'error',
          'Access Denied: Only Super Administrator can approve or reject Gate Passes.',
          'Unauthorized Action'
        );
        return;
      }

      const updatedTiers = [...targetPass.approvalTiers];
      const currIdx = Math.min(Math.max(0, targetPass.currentTier - 1), Math.max(0, updatedTiers.length - 1));
      let nextStatus = targetPass.status;
      let nextTier = targetPass.currentTier;
      const actorName = getActorDisplayName();

      if (action === 'approve') {
        if (updatedTiers[currIdx]) {
          updatedTiers[currIdx] = {
            ...updatedTiers[currIdx],
            status: 'approved',
            reviewerName: actorName,
            timestamp: timestampStr,
            comments: comments || 'Approved by Super Administrator.',
            signature,
          };
        }
        nextTier = 2 as 1 | 2 | 3 | 4;
        nextStatus = 'Approved';
      } else {
        if (updatedTiers[currIdx]) {
          updatedTiers[currIdx] = {
            ...updatedTiers[currIdx],
            status: action === 'reject' ? 'rejected' : 'clarification',
            reviewerName: actorName,
            timestamp: timestampStr,
            comments: comments || 'Review feedback logged by Super Administrator.',
            signature,
          };
        }
        if (action === 'reject') nextStatus = 'Rejected';
      }

      const actEntry: GatePassActivityEntry = {
        id: `GP-ACT-${Date.now()}-PROC`,
        gatePassId: targetPass.id,
        employeeId: targetPass.employeeId,
        branchId: targetPass.branchId || targetPass.sourceBranchId,
        action: action === 'reject' ? 'Gate Pass Rejected' : 'Gate Pass Approved',
        eventCode: action === 'reject' ? 'GATE_PASS_REJECTED' : 'GATE_PASS_APPROVED',
        user: actorName,
        performedByRole: activeRole,
        timestamp: timestampStr,
        remarks: comments || undefined,
        details: comments || `${action === 'reject' ? 'Rejected' : 'Approved'} by Super Administrator (${actorName})`,
      };

      setStaffMovements((prev) =>
        prev.map((item) =>
          item.id === id
            ? {
                ...item,
                approvalTiers: updatedTiers,
                currentTier: nextTier,
                status: nextStatus,
                approvedBy: nextStatus === 'Approved' ? actorName : item.approvedBy,
                approvedByRole: nextStatus === 'Approved' ? activeRole : item.approvedByRole,
                approvedAt: nextStatus === 'Approved' ? timestampStr : item.approvedAt,
                rejectionReason: nextStatus === 'Rejected' ? (comments || 'Rejected by Super Administrator') : item.rejectionReason,
                activityLog: [...(item.activityLog || []), actEntry],
              }
            : item
        )
      );

      logTimeAttendanceAudit({
        action: action === 'reject' ? 'Movement Rejected' : 'Movement Approval',
        employeeId: targetPass.employeeId,
        employeeName: targetPass.employeeName,
        previousValue: `${targetPass.passNumber}: ${targetPass.status}`,
        newValue: `${nextStatus} by ${actorName} (${activeRole})`,
        reason: comments || `Super Admin ${action}`,
      });
    }

    showToast('success', `Workflow updated: Review action [${action.toUpperCase()}] confirmed.`, 'Tier Action Recorded');
  };

  const recordFieldOpsAudit = (params: {
    module: FieldOpsAuditEntry['module'];
    action: string;
    entityId: string;
    entityName: string;
    previousValue: string;
    newValue: string;
    reason: string;
  }) => {
    const now = new Date();
    const entry: FieldOpsAuditEntry = {
      id: `FOA-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: now.toLocaleString(),
      date: now.toISOString().split('T')[0],
      time: now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      user: getActorDisplayName(),
      role: activeRole,
      ...params,
    };
    setFieldOpsAudits((prev) => [entry, ...prev]);
  };

  const logWorkActivity: HRMSContextType['logWorkActivity'] = (entry) => {
    const emp = employees.find((e) => e.id === entry.employeeId);
    const now = new Date();
    const newLog: WorkActivityLog = {
      id: `ACT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: now.toISOString(),
      date: now.toISOString().split('T')[0],
      time: now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
      employeeId: entry.employeeId,
      employeeName: emp?.fullName || 'Employee',
      department: emp?.department || 'Operations',
      eventType: entry.eventType,
      title: entry.title,
      details: entry.details,
      projectId: entry.projectId,
      taskId: entry.taskId,
      siteId: entry.siteId,
      visitId: entry.visitId,
      toolId: entry.toolId,
      assetId: entry.assetId,
      actorName: emp?.fullName || activeRole,
      actorRole: activeRole,
    };
    setWorkActivities((prev) => [newLog, ...prev]);
  };

  const createBirthdayTemplate: HRMSContextType['createBirthdayTemplate'] = (payload, actorName) => {
    const nowIso = new Date().toISOString();
    const actor = actorName || getActorDisplayName();
    const id = `TPL-BDAY-${Date.now().toString(36).toUpperCase().slice(-5)}`;
    const shouldBeDefault = Boolean(payload.isDefault) && payload.status !== 'Inactive';

    const newTemplate: BirthdayTemplate = {
      ...payload,
      id,
      status: shouldBeDefault ? 'Active' : payload.status,
      isDefault: shouldBeDefault,
      designConfig: { ...payload.designConfig },
      createdBy: actor,
      createdAt: nowIso,
      updatedBy: actor,
      updatedAt: nowIso,
    };

    setBirthdayTemplates((prev) => {
      const normalized = shouldBeDefault
        ? prev.map((t) => (t.isDefault ? { ...t, isDefault: false, updatedAt: nowIso } : t))
        : prev;
      return [newTemplate, ...normalized];
    });

    logTimeAttendanceAudit({
      action: 'Birthday Template Created',
      employeeId: 'SYSTEM',
      employeeName: actor,
      previousValue: 'None',
      newValue: `${newTemplate.name} (${newTemplate.id}) · ${newTemplate.type}${newTemplate.isDefault ? ' [Default]' : ''}`,
      reason: `Created birthday template by ${actor}`,
    });

    showToast('success', `Birthday template "${newTemplate.name}" saved.`, 'Template Created');
    return newTemplate;
  };

  const updateBirthdayTemplate: HRMSContextType['updateBirthdayTemplate'] = (
    templateId,
    updates,
    actorName
  ) => {
    const existing = birthdayTemplates.find((t) => t.id === templateId);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    const actor = actorName || getActorDisplayName();
    const nextStatus = updates.status ?? existing.status;
    const requestedDefault = updates.isDefault ?? existing.isDefault;
    const finalIsDefault = Boolean(requestedDefault) && nextStatus !== 'Inactive';

    const updatedTemplate: BirthdayTemplate = {
      ...existing,
      ...updates,
      id: existing.id,
      status: finalIsDefault ? 'Active' : nextStatus,
      isDefault: finalIsDefault,
      designConfig: updates.designConfig
        ? { ...existing.designConfig, ...updates.designConfig }
        : existing.designConfig,
      createdBy: existing.createdBy,
      createdAt: existing.createdAt,
      updatedBy: actor,
      updatedAt: nowIso,
    };

    setBirthdayTemplates((prev) =>
      prev.map((t) => {
        if (t.id === templateId) return updatedTemplate;
        if (finalIsDefault && t.isDefault) {
          return { ...t, isDefault: false, updatedAt: nowIso };
        }
        return t;
      })
    );

    logTimeAttendanceAudit({
      action: 'Birthday Template Updated',
      employeeId: 'SYSTEM',
      employeeName: actor,
      previousValue: `${existing.name} (${existing.id})`,
      newValue: `${updatedTemplate.name} (${updatedTemplate.id}) · ${updatedTemplate.status}${updatedTemplate.isDefault ? ' [Default]' : ''}`,
      reason: `Updated birthday template by ${actor}`,
    });

    showToast('success', `Birthday template "${updatedTemplate.name}" updated.`, 'Template Updated');
    return updatedTemplate;
  };

  const setDefaultBirthdayTemplate: HRMSContextType['setDefaultBirthdayTemplate'] = (
    templateId,
    actorName
  ) => {
    const target = birthdayTemplates.find((t) => t.id === templateId);
    if (!target) return false;

    const previousDefault = birthdayTemplates.find((t) => t.isDefault);
    const nowIso = new Date().toISOString();
    const actor = actorName || getActorDisplayName();

    setBirthdayTemplates((prev) =>
      prev.map((t) => {
        if (t.id === templateId) {
          return {
            ...t,
            isDefault: true,
            status: 'Active',
            updatedBy: actor,
            updatedAt: nowIso,
          };
        }
        if (t.isDefault) {
          return { ...t, isDefault: false, updatedAt: nowIso };
        }
        return t;
      })
    );

    logTimeAttendanceAudit({
      action: 'Default Birthday Template Changed',
      employeeId: 'SYSTEM',
      employeeName: actor,
      previousValue: previousDefault ? `${previousDefault.name} (${previousDefault.id})` : 'None',
      newValue: `${target.name} (${target.id})`,
      reason: `Default birthday template updated by ${actor}. Past birthday cards remain unchanged.`,
    });

    showToast(
      'success',
      `"${target.name}" is now the active Default Birthday Template. Past birthday cards remain preserved.`,
      'Default Template Updated'
    );
    return true;
  };

  const deleteBirthdayTemplate: HRMSContextType['deleteBirthdayTemplate'] = (
    templateId,
    actorName
  ) => {
    const existing = birthdayTemplates.find((t) => t.id === templateId);
    if (!existing) return false;

    if (birthdayTemplates.length <= 1) {
      showToast(
        'warning',
        'At least one birthday template must remain configured.',
        'Cannot Delete Last Template'
      );
      return false;
    }

    const actor = actorName || getActorDisplayName();
    const nowIso = new Date().toISOString();

    setBirthdayTemplates((prev) => {
      const remaining = prev.filter((t) => t.id !== templateId);
      if (existing.isDefault && remaining.length > 0 && !remaining.some((t) => t.isDefault)) {
        const nextDefaultIdx = remaining.findIndex((t) => t.status === 'Active');
        const promoteIdx = nextDefaultIdx >= 0 ? nextDefaultIdx : 0;
        remaining[promoteIdx] = {
          ...remaining[promoteIdx],
          isDefault: true,
          status: 'Active',
          updatedBy: actor,
          updatedAt: nowIso,
        };
      }
      return remaining;
    });

    logTimeAttendanceAudit({
      action: 'Birthday Template Deleted',
      employeeId: 'SYSTEM',
      employeeName: actor,
      previousValue: `${existing.name} (${existing.id})`,
      newValue: 'Deleted',
      reason: `Deleted by ${actor}. Historical birthday cards remain preserved.`,
    });

    showToast('info', `Birthday template "${existing.name}" deleted.`, 'Template Deleted');
    return true;
  };

  const generateBirthdayCardForEvent: HRMSContextType['generateBirthdayCardForEvent'] = ({
    employeeId,
    year,
    templateId,
    generatedBy,
    source = 'Manual',
    forceRegenerate = false,
  }) => {
    const emp = employees.find((e) => e.id === employeeId);
    if (!emp) return null;

    const targetYear = year || new Date().getFullYear();
    const birthdayEventId = buildBirthdayEventId(emp.id, targetYear);

    const existingCard = birthdayCardHistory.find((c) => c.birthdayEventId === birthdayEventId);
    if (existingCard && !forceRegenerate) {
      return existingCard;
    }

    const template =
      (templateId ? birthdayTemplates.find((t) => t.id === templateId) : null) ||
      getDefaultBirthdayTemplate(birthdayTemplates);
    if (!template) return null;

    const nowIso = new Date().toISOString();
    const actor = generatedBy || getActorDisplayName();
    const ctx = resolveEmployeeBirthdayContext(
      emp,
      template.designConfig.companyDisplayName || 'ZKC INDIA'
    );
    const renderedMessage = renderBirthdayMessage(template.message, ctx);

    const cardRecord: BirthdayCardHistoryRecord = {
      id: `BCARD-${targetYear}-${emp.id}-${Date.now().toString(36).toUpperCase()}`,
      birthdayEventId,
      employeeId: emp.id,
      year: targetYear,
      birthdayDateLabel: formatBirthdayMonthDay(emp.dob),
      templateId: template.id,
      templateName: template.name,
      templateType: template.type,
      renderedMessage,
      backgroundImageSnapshot: template.backgroundImage,
      logoSnapshot: template.logo,
      designConfigSnapshot: { ...template.designConfig },
      source,
      generatedBy: actor,
      generatedAt: nowIso,
    };

    setBirthdayCardHistory((prev) => {
      const filtered = forceRegenerate
        ? prev.filter((c) => c.birthdayEventId !== birthdayEventId)
        : prev;
      return [cardRecord, ...filtered];
    });

    logWorkActivity({
      employeeId: emp.id,
      eventType: 'Birthday Card Generated',
      title: `BIRTHDAY_CARD_GENERATED · ${template.name}`,
      details: `Card ${cardRecord.id} (${birthdayEventId}) generated using template "${template.name}" (${template.id}) by ${actor}.`,
    });

    if (source === 'Manual') {
      showToast(
        'success',
        `Birthday card generated for ${emp.fullName} using "${template.name}".`,
        'Birthday Card Saved'
      );
    }

    return cardRecord;
  };

  const addBirthdayWish: HRMSContextType['addBirthdayWish'] = (payload) => {
    const cleanMessage = (payload.message || '').trim();
    if (!cleanMessage) {
      return { success: false, error: 'Please write a birthday wish message before sending.' };
    }
    const targetEmp = employees.find((e) => e.id === payload.birthdayEmployeeId);
    if (!targetEmp) {
      return { success: false, error: 'Selected employee record could not be found.' };
    }

    const senderEmp = employees.find((e) => e.id === payload.senderEmployeeId);
    const canonicalSenderId = senderEmp?.id || payload.senderEmployeeId;
    const canonicalSenderName = senderEmp?.fullName || payload.senderName || 'Team Member';
    const canonicalSenderDept = senderEmp?.department || payload.senderDepartment || '';
    const canonicalSenderDesig = senderEmp?.designation || payload.senderDesignation || '';
    const canonicalSenderAvatar = senderEmp?.avatarUrl || payload.senderAvatarUrl || '';

    if (!canonicalSenderId) {
      return { success: false, error: 'Authenticated sender identity is required to send a wish.' };
    }

    const year = payload.year || new Date().getFullYear();
    const birthdayEventId = `birthday-${targetEmp.id}-${year}`;
    const nowIso = new Date().toISOString();
    const wishId = `WISH-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

    const newWish: BirthdayWish = {
      id: wishId,
      birthdayEventId,
      birthdayEmployeeId: targetEmp.id,
      birthdayEmployeeName: targetEmp.fullName,
      year,
      senderEmployeeId: canonicalSenderId,
      senderName: canonicalSenderName,
      senderDepartment: canonicalSenderDept,
      senderDesignation: canonicalSenderDesig,
      senderAvatarUrl: canonicalSenderAvatar,
      message: cleanMessage,
      templateId: payload.templateId,
      templateName: payload.templateName,
      createdAt: nowIso,
    };

    setBirthdayWishes((prev) => [newWish, ...prev]);

    // Audit trail in unified Employee Activity + Time/Attendance Audit log
    logWorkActivity({
      employeeId: targetEmp.id,
      eventType: 'Birthday Wish Posted',
      title: `BIRTHDAY_WISH_POSTED · From ${canonicalSenderName}`,
      details: `Wish ${wishId} (${birthdayEventId}) from ${canonicalSenderName} (${canonicalSenderId}): "${cleanMessage}"`,
    });

    logTimeAttendanceAudit({
      action: 'Birthday Wish Posted',
      employeeId: targetEmp.id,
      employeeName: targetEmp.fullName,
      previousValue: `${birthdayEventId} · Sender ${canonicalSenderName} (${canonicalSenderId})`,
      newValue: `Wish ${wishId}: "${cleanMessage}"`,
      reason: `BIRTHDAY_WISH_POSTED at ${nowIso}`,
    });

    // Notify ONLY the birthday employee (never the sender)
    if (canonicalSenderId !== targetEmp.id) {
      emitHrmsNotification({
        dedupeKey: `birthday-wish-${wishId}`,
        category: 'Birthday',
        type: 'BIRTHDAY_WISH',
        relatedEntityType: 'EMPLOYEE_BIRTHDAY',
        relatedEntityId: targetEmp.id,
        birthdayEventId,
        actionLabel: 'View Birthday Wishes',
        title: '🎉 New Birthday Wish',
        message: `${canonicalSenderName} sent you a birthday wish: "${cleanMessage}"`,
        timestamp: nowIso,
        recipientUserIds: [targetEmp.id],
        excludeUserIds: [canonicalSenderId],
        subjectEmployeeId: targetEmp.id,
        requiredModule: 'celebrations',
        requiredAction: 'view',
        targetModule: 'celebrations',
        targetPath: '/celebrations',
        severity: 'success',
      });
    }

    showToast('success', `Your birthday wish for ${targetEmp.fullName} has been posted.`, 'Birthday Wish Sent');
    return { success: true, wish: newWish };
  };

  const deleteBirthdayWish: HRMSContextType['deleteBirthdayWish'] = (wishId, actorName) => {
    const existing = birthdayWishes.find((w) => w.id === wishId);
    if (!existing) return false;
    setBirthdayWishes((prev) => prev.filter((w) => w.id !== wishId));
    logTimeAttendanceAudit({
      action: 'Birthday Wish Posted',
      employeeId: existing.birthdayEmployeeId,
      employeeName: existing.birthdayEmployeeName,
      previousValue: `Wish ${existing.id} by ${existing.senderName}: "${existing.message}"`,
      newValue: 'Removed by moderator',
      reason: `Moderated by ${actorName || getActorDisplayName()}`,
    });
    showToast('info', 'Birthday wish removed.', 'Wish Moderated');
    return true;
  };

  const issueElectricalTool: HRMSContextType['issueElectricalTool'] = ({
    toolId,
    employeeId,
    expectedReturnDate,
    projectId,
    taskId,
    siteId,
    condition,
    remarks,
    calibrationOverrideReason,
  }) => {
    const tool = electricalTools.find((t) => t.id === toolId);
    const emp = employees.find((e) => e.id === employeeId);
    if (!tool || !emp) return false;

    const cal = computeCalibrationAlert(tool);
    if (cal.status === 'Calibration Overdue' && !calibrationOverrideReason) {
      showToast(
        'error',
        `${tool.name} has OVERDUE calibration (${tool.calibrationExpiry}). Authorized override reason is required before issue.`,
        'Calibration Policy Block'
      );
      return false;
    }

    const project = projects.find((p) => p.id === projectId);
    const task = tasks.find((t) => t.id === taskId);
    const site = sites.find((s) => s.id === siteId);
    const now = new Date();
    const issueDate = now.toISOString().split('T')[0];
    const issueTime = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

    setElectricalTools((prev) =>
      prev.map((t) =>
        t.id === toolId
          ? {
              ...t,
              status: 'Issued',
              assignedTo: emp.fullName,
              assignedEmployeeId: emp.id,
              assignedProjectId: project?.id,
              assignedProjectName: project?.name,
              assignedTaskId: task?.id,
              assignedSiteId: site?.id,
              currentLocation: site?.name || `${emp.fullName} Field Custody`,
              assignedDate: issueDate,
              expectedReturnDate,
              condition: condition || t.condition,
            }
          : t
      )
    );

    const historyRow: ToolCustodyHistory = {
      id: `TCH-${Date.now()}`,
      toolId: tool.id,
      toolName: tool.name,
      employeeId: emp.id,
      employeeName: emp.fullName,
      projectId: project?.id,
      projectName: project?.name,
      taskId: task?.id,
      taskTitle: task?.title,
      siteId: site?.id,
      siteName: site?.name,
      issueDate,
      issueTime,
      issuedBy: activeRole.replace(/_/g, ' '),
      expectedReturnDate,
      issueCondition: condition || tool.condition,
      damageReported: false,
      remarks: remarks || 'Issued from Electrical Tools Lab',
      calibrationOverrideReason,
    };
    setToolCustodyHistory((prev) => [historyRow, ...prev]);

    logWorkActivity({
      employeeId: emp.id,
      eventType: 'Tool Issued',
      title: `Electrical Tool Issued: ${tool.assetCode}`,
      details: `${tool.name} issued to ${emp.fullName}${project ? ` for ${project.name}` : ''}${site ? ` at ${site.name}` : ''}.`,
      projectId: project?.id,
      taskId: task?.id,
      siteId: site?.id,
      toolId: tool.id,
    });

    recordFieldOpsAudit({
      module: 'Tools Lab',
      action: 'Tool Issued',
      entityId: tool.id,
      entityName: tool.name,
      previousValue: tool.status,
      newValue: `Issued to ${emp.fullName}`,
      reason: calibrationOverrideReason || remarks || 'Field/Lab task issue',
    });

    showToast('success', `${tool.name} issued to ${emp.fullName}. Expected return: ${expectedReturnDate}`, 'Tool Custody Assigned');
    return true;
  };

  const checkoutTool = (toolId: string, employeeId: string, employeeName: string, expectedReturnDate: string) => {
    issueElectricalTool({ toolId, employeeId, expectedReturnDate, remarks: `Standard checkout to ${employeeName}` });
  };

  const returnTool = (
    toolId: string,
    condition: ElectricalTool['condition'],
    remarks?: string,
    damageCost?: number,
    signature?: string,
    photoUrl?: string
  ) => {
    const tool = electricalTools.find((t) => t.id === toolId);
    const now = new Date();
    const returnDate = now.toISOString().split('T')[0];
    const returnTime = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    const isDamagedOrMaint =
      condition === 'Damaged' ||
      condition === 'Parts Missing' ||
      condition === 'Requires Maintenance' ||
      condition === 'Out of Service';

    const nextStatus: ElectricalTool['status'] =
      condition === 'Out of Service'
        ? 'Out of Service'
        : isDamagedOrMaint
        ? 'Under Maintenance'
        : 'Available';

    setElectricalTools((prev) =>
      prev.map((t) =>
        t.id === toolId
          ? {
              ...t,
              status: nextStatus,
              condition,
              currentLocation: isDamagedOrMaint
                ? 'Lab Maintenance Bench'
                : getBranchNameById(resolveBranchIdFromName(t.currentLocation) || DEFAULT_PRIMARY_BRANCH_ID),
              assignedTo: undefined,
              assignedEmployeeId: undefined,
              assignedProjectId: undefined,
              assignedProjectName: undefined,
              assignedTaskId: undefined,
              assignedSiteId: undefined,
              assignedDate: undefined,
              expectedReturnDate: undefined,
              lastInspectionRemarks: remarks || `Returned in ${condition} condition. Verified.`,
              damageRepairCost: damageCost || 0,
              photos: photoUrl ? [...(t.photos || []), photoUrl] : t.photos,
            }
          : t
      )
    );

    setToolCustodyHistory((prev) =>
      prev.map((h) =>
        h.toolId === toolId && !h.returnDate
          ? {
              ...h,
              returnDate,
              returnTime,
              returnedBy: tool?.assignedTo || 'Employee',
              returnCondition: condition,
              damageReported: isDamagedOrMaint,
              remarks: remarks || h.remarks,
              photoUrl: photoUrl || h.photoUrl,
            }
          : h
      )
    );

    if (tool && isDamagedOrMaint) {
      const maintRec: ToolMaintenanceRecord = {
        id: `MNT-${Date.now()}`,
        toolId: tool.id,
        toolName: tool.name,
        reportedDate: returnDate,
        issueType: condition === 'Parts Missing' ? 'Parts Missing' : 'Damage',
        description: remarks || `Tool returned with condition: ${condition}`,
        repairCost: damageCost || 0,
        reportedBy: tool.assignedTo || activeRole,
        status: 'Open',
        photoUrl,
      };
      setToolMaintenanceRecords((prev) => [maintRec, ...prev]);
    }

    if (tool?.assignedEmployeeId) {
      logWorkActivity({
        employeeId: tool.assignedEmployeeId,
        eventType: 'Tool Returned',
        title: `Electrical Tool Returned: ${tool.assetCode}`,
        details: `${tool.name} returned in ${condition} condition.${isDamagedOrMaint ? ' Auto-logged maintenance ticket.' : ''}`,
        projectId: tool.assignedProjectId,
        taskId: tool.assignedTaskId,
        siteId: tool.assignedSiteId,
        toolId: tool.id,
      });
    }

    if (tool) {
      recordFieldOpsAudit({
        module: 'Tools Lab',
        action: 'Tool Returned',
        entityId: tool.id,
        entityName: tool.name,
        previousValue: tool.status,
        newValue: `${nextStatus} (${condition})`,
        reason: remarks || 'Returned & inspected into Lab Master',
      });
    }

    showToast('success', `Tool returned and checked into Lab Master. Condition: ${condition}`, 'Return Inspected');
  };

  const createToolGatePass = (passData: Omit<ToolGatePass, 'id' | 'passNumber' | 'createdDate'>) => {
    const nextNum = toolGatePasses.length + 15;
    const newPass: ToolGatePass = {
      ...passData,
      id: `TGP-${Date.now()}`,
      passNumber: `ZKC/TGP/2026/${String(nextNum).padStart(3, '0')}`,
      createdDate: new Date().toISOString().split('T')[0],
    };

    setToolGatePasses((prev) => [newPass, ...prev]);

    passData.toolsAttached.forEach((toolItem) => {
      setElectricalTools((prev) =>
        prev.map((t) =>
          t.id === toolItem.toolId
            ? {
                ...t,
                status: 'Outside Transit',
                assignedTo: passData.technicianName,
                assignedEmployeeId: passData.technicianId,
                assignedProjectId: passData.projectId || t.assignedProjectId,
                assignedTaskId: passData.taskId || t.assignedTaskId,
                assignedSiteId: passData.siteId || t.assignedSiteId,
                currentLocation: passData.destinationClient,
              }
            : t
        )
      );
    });

    logWorkActivity({
      employeeId: passData.technicianId,
      eventType: 'Tool Issued',
      title: `Tool Gate Pass Issued: ${newPass.passNumber}`,
      details: `${passData.toolsAttached.length} tool(s) cleared for transit to ${passData.destinationClient}.`,
      projectId: passData.projectId,
      taskId: passData.taskId,
      siteId: passData.siteId,
    });

    recordFieldOpsAudit({
      module: 'Tools Lab',
      action: 'Tool Gate Pass Created',
      entityId: newPass.id,
      entityName: newPass.passNumber,
      previousValue: 'None',
      newValue: `${passData.destinationClient} (${passData.toolsAttached.length} tools)`,
      reason: passData.purpose,
    });

    showToast('success', `Tool Gate Pass ${newPass.passNumber} authorized for transit.`, 'Gate Pass Generated');
    return newPass;
  };

  const addSiteVisit = (visit: Omit<SiteVisit, 'id'>) => {
    const newVisit: SiteVisit = {
      ...visit,
      id: `SV-2026-${String(siteVisits.length + 50).padStart(3, '0')}`,
    };
    setSiteVisits((prev) => [newVisit, ...prev]);

    if (newVisit.taskId) {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === newVisit.taskId
            ? { ...t, linkedVisitIds: Array.from(new Set([...(t.linkedVisitIds || []), newVisit.id])) }
            : t
        )
      );
    }

    logWorkActivity({
      employeeId: newVisit.employeeId,
      eventType: 'Site Visit Started',
      title: `Site Visit Logged: ${newVisit.siteName || newVisit.clientName}`,
      details: `${newVisit.purpose} (${newVisit.status})`,
      projectId: newVisit.projectId,
      taskId: newVisit.taskId,
      siteId: newVisit.siteId,
      visitId: newVisit.id,
    });

    recordFieldOpsAudit({
      module: 'Sites & Visits',
      action: 'Site Visit Created',
      entityId: newVisit.id,
      entityName: newVisit.siteName || newVisit.clientName,
      previousValue: 'None',
      newValue: `${newVisit.status} · Assigned to ${newVisit.employeeName}`,
      reason: newVisit.purpose,
    });

    showToast('success', `Site visit to ${visit.clientName} logged. Reimbursement: ₹${visit.reimbursementAmount}`, 'Visit Recorded');
    return newVisit;
  };

  const updateAttendanceRules = (nextRules: AttendanceRulesConfig, updatedBy?: string) => {
    const actor = updatedBy || getActorDisplayName();
    const stamped: AttendanceRulesConfig = {
      ...mergeAttendanceRulesWithDefaults(nextRules),
      updatedAt: new Date().toISOString(),
      updatedBy: actor,
    };
    setAttendanceRulesState(stamped);
    logTimeAttendanceAudit({
      action: 'Attendance Rules Updated',
      employeeId: 'SYSTEM',
      employeeName: actor,
      previousValue: `OutTime: ${attendanceRules.gatePassSettings.outTimeMode} · Grace: ${attendanceRules.latePunchRules.gracePeriodMinutes}m`,
      newValue: `OutTime: ${stamped.gatePassSettings.outTimeMode} · Grace: ${stamped.latePunchRules.gracePeriodMinutes}m · Deduction: ${stamped.salaryDeductionRules.enabled ? 'On' : 'Off'}`,
      reason: 'Attendance Rules & Regulations configuration updated.',
    });
    showToast('success', 'Attendance Rules & Regulations saved and applied across attendance, payroll, and gate pass workflows.', 'Rules Saved');
  };

  const resetAttendanceRules = () => {
    const defaults = mergeAttendanceRulesWithDefaults(DEFAULT_ATTENDANCE_RULES);
    defaults.updatedAt = new Date().toISOString();
    defaults.updatedBy = getActorDisplayName();
    setAttendanceRulesState(defaults);
    showToast('info', 'Attendance Rules & Regulations restored to enterprise defaults.', 'Rules Reset');
  };

  const createStaffMovement = (
    movement: Omit<
      StaffMovementPass,
      'id' | 'passNumber' | 'status' | 'currentTier' | 'approvalTiers' | 'departureTime' | 'outTimeMode' | 'itemsTaken'
    > & {
      status?: StaffMovementPass['status'];
      departureTime?: string;
      outTimeMode?: 'AUTOMATIC' | 'MANUAL';
      itemsTaken?: GatePassItem[];
    }
  ): StaffMovementPass | null => {
    if (!checkRolePermission(rolePermissions, activeRole, 'staff_movement', 'create')) {
      showToast(
        'error',
        'Access Denied: Your role does not have permission to create Gate Passes.',
        'Permission Denied'
      );
      return null;
    }

    const centralEmp = employees.find((e) => e.id === movement.employeeId);
    if (!centralEmp) {
      showToast('error', `Employee record (${movement.employeeId}) not found in central Employee Master.`, 'Invalid Employee');
      return null;
    }

    // Enforce branch scope for Manager role in business logic
    if (resolveRbacRoleKey(activeRole) === 'manager' && movement.createdByEmployeeId) {
      const creatorEmp = employees.find((e) => e.id === movement.createdByEmployeeId);
      const creatorBranchId = creatorEmp?.branchId || resolveBranchIdFromName(creatorEmp?.branch);
      const targetBranchId = centralEmp.branchId || resolveBranchIdFromName(centralEmp.branch);
      if (creatorBranchId && targetBranchId && creatorBranchId !== targetBranchId) {
        showToast(
          'error',
          'Access Denied: Managers can only create Gate Passes for employees belonging to their own branch.',
          'Cross-Branch Access Denied'
        );
        return null;
      }
    }

    const validPurposes: GatePassPurpose[] = [
      'Personal Visit',
      'Customer Visit',
      'Branch Visit',
      'Showroom / Branch-to-Branch Visit',
    ];
    if (!validPurposes.includes(movement.purpose)) {
      showToast('error', 'Please select a valid Gate Pass purpose (Personal Visit, Customer Visit, or Branch Visit).', 'Purpose Required');
      return null;
    }

    const outTimeMode = movement.outTimeMode || attendanceRules.gatePassSettings.outTimeMode;
    // CRITICAL RULE: Automatic mode MUST capture live system NOW time, NEVER attendance check-out
    const finalDepartureTime =
      outTimeMode === 'AUTOMATIC'
        ? formatCurrentSystemTime12h(new Date())
        : (movement.departureTime || '').trim();

    if (outTimeMode === 'MANUAL' && (!finalDepartureTime || parseTimeToMinutes(finalDepartureTime) === null)) {
      showToast('error', 'Please enter a valid Manual Out Time (e.g., 04:00 PM or 16:00).', 'Invalid Out Time');
      return null;
    }

    const finalExpectedReturn = (movement.expectedReturnTime || '').trim();
    if (attendanceRules.gatePassSettings.returnTimeRequired && !finalExpectedReturn) {
      showToast('error', 'Expected Return Time is required under Gate Pass Settings.', 'Return Time Required');
      return null;
    }

    // Duplicate rapid submission guard (identical employee, purpose, destination, reason, outTimeMode within 15s)
    const nowMs = Date.now();
    const recentDup = staffMovements.find(
      (m) =>
        m.employeeId === centralEmp.id &&
        m.purpose === movement.purpose &&
        m.destination.trim().toLowerCase() === (movement.destination || '').trim().toLowerCase() &&
        m.reason.trim().toLowerCase() === (movement.reason || '').trim().toLowerCase() &&
        m.outTimeMode === outTimeMode &&
        m.status === 'Pending' &&
        m.createdAt &&
        Math.abs(nowMs - new Date(m.createdAt).getTime()) < 15000
    );
    if (recentDup) {
      showToast('warning', `A matching Gate Pass (${recentDup.passNumber}) was just submitted.`, 'Duplicate Prevented');
      return null;
    }

    // Resolve every selected tool against canonical Electrical Tools Master (never duplicate tool records)
    const rawItems = movement.itemsTaken || [];
    for (let i = 0; i < rawItems.length; i += 1) {
      const it = rawItems[i];
      if (it.toolId) {
        const canonicalTool = electricalTools.find((t) => t.id === it.toolId);
        if (!canonicalTool) {
          showToast('error', `Selected tool (${it.toolId}) does not exist in Tool Master.`, 'Invalid Tool');
          return null;
        }
        if (canonicalTool.status !== 'Available') {
          showToast(
            'error',
            `${canonicalTool.name} (${canonicalTool.id}) is currently "${canonicalTool.status}" and unavailable for checkout.`,
            'Tool Unavailable'
          );
          return null;
        }
      }
    }

    const nextNum = staffMovements.length + 60;
    const passId = `SMP-${nowMs}`;
    const passNumber = `ZKC/SMP/2026/${String(nextNum).padStart(3, '0')}`;
    const createdIso = new Date().toISOString();
    const createdDisplay = new Date().toLocaleString();

    const cleanItems: GatePassItem[] = rawItems.map((item, idx) => {
      const canonicalTool = item.toolId
        ? electricalTools.find((t) => t.id === item.toolId)
        : undefined;
      const stampedOutPhoto: GatePassToolPhoto | undefined = item.outPhoto
        ? {
            ...item.outPhoto,
            gatePassId: passId,
            employeeId: centralEmp.id,
            toolId: canonicalTool?.id || item.toolId,
            action: 'OUT',
            uploadedBy: item.outPhoto.uploadedBy || centralEmp.fullName,
            uploadedByEmployeeId: item.outPhoto.uploadedByEmployeeId || centralEmp.id,
            uploadedAt: item.outPhoto.uploadedAt || createdDisplay,
          }
        : undefined;

      return {
        ...item,
        id: item.id || `GP-ITEM-${nowMs}-${idx + 1}`,
        toolId: canonicalTool?.id || item.toolId,
        toolAssetCode: canonicalTool?.assetCode || item.toolAssetCode,
        toolCategory: canonicalTool?.category || item.toolCategory,
        toolLocation: canonicalTool?.currentLocation || item.toolLocation,
        itemName: canonicalTool ? canonicalTool.name : item.itemName.trim(),
        quantity: Math.max(1, Number(item.quantity) || 1),
        details: (item.details || (canonicalTool ? `${canonicalTool.brand} · ${canonicalTool.modelNumber} · S/N: ${canonicalTool.serialNumber}` : '')).trim(),
        condition: item.condition || 'Good',
        outPhoto: stampedOutPhoto,
      };
    });

    const resolvedApprover = resolveGatePassApprover(
      centralEmp,
      employees,
      attendanceRules.gatePassSettings,
      movement.approverEmployeeId
    );

    if (!resolvedApprover.approverEmployeeId) {
      showToast('error', 'Super Administrator approver is required to submit a Gate Pass.', 'Approver Required');
      return null;
    }

    // STRICT BUSINESS RULE: Gate Passes created by HR, Manager, or any role NEVER auto-approve.
    // All newly created Gate Passes enter Pending Super Admin Approval state.
    const initialStatus: StaffMovementPass['status'] = 'Pending';

    const creatorRole: UserRole = movement.createdByRole || activeRole;
    const creatorActorName = movement.createdBy || getActorDisplayName() || centralEmp.fullName;
    const creatorActorId = movement.createdByEmployeeId || centralEmp.id;

    const gpsRequired = isGpsRequiredForPurpose(movement.purpose);
    const resolvedSourceBranchId =
      movement.sourceBranchId ||
      movement.branchVisitDetails?.sourceBranchId ||
      movement.branchId ||
      centralEmp.branchId ||
      resolveBranchIdFromName(movement.branchVisitDetails?.fromBranch || centralEmp.branch);
    const resolvedDestBranchId = isBranchVisitPurpose(movement.purpose)
      ? movement.destinationBranchId ||
        movement.branchVisitDetails?.destinationBranchId ||
        resolveBranchIdFromName(movement.branchVisitDetails?.toBranch || movement.destination)
      : undefined;

    const activityEntries: GatePassActivityEntry[] = [
      {
        id: `GP-ACT-${nowMs}-1`,
        gatePassId: passId,
        employeeId: centralEmp.id,
        branchId: resolvedSourceBranchId,
        action: 'Gate Pass Created',
        eventCode: 'GATE_PASS_CREATED',
        user: creatorActorName,
        performedBy: creatorActorId,
        performedByRole: creatorRole,
        userEmployeeId: creatorActorId,
        timestamp: createdDisplay,
        remarks: movement.remarks?.trim() || undefined,
        details: `${movement.purpose} · Created by ${creatorActorName} (${creatorRole}) · Out Time: ${finalDepartureTime} (${outTimeMode}) · Expected Return: ${finalExpectedReturn}`,
      },
      {
        id: `GP-ACT-${nowMs}-2`,
        gatePassId: passId,
        employeeId: centralEmp.id,
        branchId: resolvedSourceBranchId,
        action: 'Gate Pass Submitted',
        eventCode: 'GATE_PASS_SUBMITTED',
        user: creatorActorName,
        performedBy: creatorActorId,
        performedByRole: creatorRole,
        userEmployeeId: creatorActorId,
        timestamp: createdDisplay,
        details: `Submitted for Super Admin Approval — routed to ${resolvedApprover.approverName} (${resolvedApprover.approverEmployeeId})`,
      },
    ];

    cleanItems.forEach((item, idx) => {
      activityEntries.push({
        id: `GP-ACT-${nowMs}-TOOL-${idx + 1}`,
        gatePassId: passId,
        employeeId: centralEmp.id,
        branchId: resolvedSourceBranchId,
        toolId: item.toolId,
        action: item.toolId ? 'Tool Added' : 'Item Added',
        user: creatorActorName,
        performedBy: creatorActorId,
        performedByRole: creatorRole,
        userEmployeeId: creatorActorId,
        timestamp: createdDisplay,
        details: `${item.itemName}${item.toolId ? ` [${item.toolId}]` : ''} (Qty: ${item.quantity}, Out Condition: ${item.condition})`,
      });
      if (item.outPhoto) {
        activityEntries.push({
          id: `GP-ACT-${nowMs}-OUTPHOTO-${idx + 1}`,
          gatePassId: passId,
          employeeId: centralEmp.id,
          branchId: resolvedSourceBranchId,
          toolId: item.toolId,
          action: 'Out Photo Uploaded',
          user: item.outPhoto.uploadedBy,
          performedBy: item.outPhoto.uploadedByEmployeeId || creatorActorId,
          performedByRole: creatorRole,
          userEmployeeId: item.outPhoto.uploadedByEmployeeId || creatorActorId,
          timestamp: item.outPhoto.uploadedAt,
          details: `Outgoing photo uploaded for ${item.itemName}${item.toolId ? ` [${item.toolId}]` : ''}: ${item.outPhoto.fileName}`,
        });
      }
    });

    if (movement.proofPhoto) {
      activityEntries.push({
        id: `GP-ACT-${nowMs}-PROOF`,
        gatePassId: passId,
        employeeId: centralEmp.id,
        branchId: resolvedSourceBranchId,
        action: 'Gate Pass Proof Uploaded',
        user: movement.proofPhoto.uploadedBy || creatorActorName,
        performedBy: movement.proofPhoto.uploadedByEmployeeId || creatorActorId,
        performedByRole: creatorRole,
        userEmployeeId: movement.proofPhoto.uploadedByEmployeeId || creatorActorId,
        timestamp: createdDisplay,
        details: `Proof photo uploaded: ${movement.proofPhoto.fileName}`,
      });
    }

    const newMovement: StaffMovementPass = {
      ...movement,
      id: passId,
      passNumber,
      employeeId: centralEmp.id,
      employeeCode: centralEmp.employeeCode,
      employeeName: centralEmp.fullName,
      department: centralEmp.department,
      designation: centralEmp.designation,
      employeeBranchId: resolvedSourceBranchId,
      branchId: resolvedSourceBranchId,
      branchName: getBranchNameById(resolvedSourceBranchId) || centralEmp.branch,
      sourceBranchId: resolvedSourceBranchId,
      destinationBranchId: resolvedDestBranchId,
      purpose: movement.purpose,
      movementType: movement.purpose,
      date: movement.date || new Date().toISOString().split('T')[0],
      departureTime: finalDepartureTime,
      outTimeMode,
      expectedReturnTime: finalExpectedReturn,
      branchVisitDetails: movement.branchVisitDetails
        ? {
            ...movement.branchVisitDetails,
            sourceBranchId: resolvedSourceBranchId,
            destinationBranchId: resolvedDestBranchId,
            fromBranch:
              getBranchNameById(resolvedSourceBranchId) ||
              movement.branchVisitDetails.fromBranch ||
              centralEmp.branch,
            toBranch:
              (resolvedDestBranchId && getBranchNameById(resolvedDestBranchId)) ||
              movement.branchVisitDetails.toBranch ||
              movement.destination,
          }
        : undefined,
      gpsTrackingEnabled: gpsRequired,
      gpsTrackingStatus: gpsRequired ? 'Not Started' : 'Disabled',
      locationHistory: [],
      itemsTaken: cleanItems,
      outsideToolsAttached: cleanItems.map((i) => `${i.itemName} x${i.quantity}`),
      proofPhoto: movement.proofPhoto
        ? { ...movement.proofPhoto, gatePassId: passId }
        : undefined,
      approverEmployeeId: resolvedApprover.approverEmployeeId,
      approverName: resolvedApprover.approverName,
      approverRole: resolvedApprover.approverRole,
      status: initialStatus,
      approvedBy: undefined,
      approvedByEmployeeId: undefined,
      approvedByRole: undefined,
      approvedAt: undefined,
      createdBy: creatorActorName,
      createdByEmployeeId: creatorActorId,
      createdByRole: creatorRole,
      currentTier: 1,
      createdAt: createdIso,
      approvalTiers: [
        {
          tier: 1,
          tierName: `Super Admin Approval: ${resolvedApprover.approverName}`,
          reviewerName: resolvedApprover.approverName,
          reviewerRole: resolvedApprover.approverRole,
          status: 'pending',
        },
      ],
      activityLog: activityEntries,
    };

    setStaffMovements((prev) => [newMovement, ...prev]);

    logTimeAttendanceAudit({
      action: 'Movement Request',
      employeeId: centralEmp.id,
      employeeName: centralEmp.fullName,
      previousValue: 'In Office',
      newValue: `${newMovement.passNumber} (Pending Super Admin Approval · ${newMovement.purpose} · Out ${finalDepartureTime} [${outTimeMode}] → ${newMovement.destination})`,
      reason: newMovement.reason,
    });

    logWorkActivity({
      employeeId: centralEmp.id,
      eventType: 'Gate Pass Created',
      title: `Gate Pass Submitted (${newMovement.passNumber})`,
      details: `Created by ${creatorActorName} (${creatorRole}) · ${newMovement.purpose} · Out: ${finalDepartureTime} (${outTimeMode}) · Expected Return: ${finalExpectedReturn} · Pending Super Admin Approval (${resolvedApprover.approverName})${cleanItems.length > 0 ? ` · Items: ${cleanItems.map((i) => `${i.itemName} (x${i.quantity})`).join(', ')}` : ''}`,
    });

    addTimeAttendanceNotification({
      recipientRole: 'super_admin',
      employeeId: resolvedApprover.approverEmployeeId,
      title: 'New Gate Pass Pending Approval',
      message: `${creatorActorName} submitted ${newMovement.purpose} Gate Pass ${newMovement.passNumber} for ${centralEmp.fullName} (${centralEmp.id}) — Out: ${finalDepartureTime}.`,
      category: 'movement',
      targetModule: 'staff_movement',
    });

    emitHrmsNotification({
      dedupeKey: `gatepass-created:${passId}`,
      category: 'Approval',
      title: 'New Gate Pass Pending Approval',
      message: `${creatorActorName} submitted ${newMovement.purpose} Gate Pass (${newMovement.passNumber}) for ${centralEmp.fullName} (${centralEmp.id}) · Out: ${finalDepartureTime}.`,
      recipientUserIds: [resolvedApprover.approverEmployeeId],
      recipientRoles: ['super_admin'],
      requiredModule: 'staff_movement',
      requiredAction: 'approve',
      subjectEmployeeId: centralEmp.id,
      targetModule: 'staff_movement',
      severity: 'info',
    });

    showToast(
      'success',
      `Gate Pass ${newMovement.passNumber} submitted for Super Admin approval (${resolvedApprover.approverName}).`,
      'Pending Super Admin Approval'
    );
    return newMovement;
  };

  const approveMovementDirect = (
    id: string,
    remarks?: string,
    proofPhoto?: GatePassProofPhoto,
    actorOverride?: { employeeId?: string; name?: string }
  ): boolean => {
    const target = staffMovements.find((m) => m.id === id);
    if (!target) return false;

    const isSuperAdminAuthorized =
      resolveRbacRoleKey(activeRole) === 'super_admin' &&
      checkRolePermission(rolePermissions, activeRole, 'staff_movement', 'approve');
    if (!isSuperAdminAuthorized) {
      showToast(
        'error',
        'Access Denied: Only Super Administrator can approve Gate Passes.',
        'Unauthorized Action'
      );
      return false;
    }

    if (target.status !== 'Pending' && target.status !== 'Requested') {
      showToast('info', `Gate Pass ${target.passNumber} is already "${target.status}".`, 'Cannot Approve');
      return false;
    }

    const actorName = actorOverride?.name || getActorDisplayName();
    const actorEmpId = actorOverride?.employeeId || 'EMP-1001';

    if (actorEmpId && actorEmpId === target.employeeId) {
      showToast('error', 'You cannot approve your own Gate Pass.', 'Self-Approval Blocked');
      return false;
    }

    const effectiveProof = proofPhoto || target.proofPhoto;
    if (attendanceRules.gatePassSettings.proofPhotoRequired && !effectiveProof) {
      showToast('error', 'Manual Gate Pass proof photo is required before approving.', 'Proof Photo Required');
      return false;
    }

    const ts = new Date().toLocaleString();
    const passBranchId = target.branchId || target.sourceBranchId || target.employeeBranchId;
    const newEntries: GatePassActivityEntry[] = [];
    if (proofPhoto) {
      newEntries.push({
        id: `GP-ACT-${Date.now()}-PROOF`,
        gatePassId: target.id,
        employeeId: target.employeeId,
        branchId: passBranchId,
        action: 'Gate Pass Proof Uploaded',
        user: proofPhoto.uploadedBy || actorName,
        performedBy: proofPhoto.uploadedByEmployeeId || actorEmpId,
        performedByRole: activeRole,
        userEmployeeId: proofPhoto.uploadedByEmployeeId || actorEmpId,
        timestamp: ts,
        details: `Proof photo attached during Super Admin approval: ${proofPhoto.fileName}`,
      });
    }
    newEntries.push({
      id: `GP-ACT-${Date.now()}-APP`,
      gatePassId: target.id,
      employeeId: target.employeeId,
      branchId: passBranchId,
      action: 'Super Admin Approved',
      eventCode: 'GATE_PASS_APPROVED',
      user: actorName,
      performedBy: actorEmpId,
      performedByRole: activeRole,
      userEmployeeId: actorEmpId,
      timestamp: ts,
      remarks: remarks?.trim() || undefined,
      details: remarks?.trim() || `Approved by Super Administrator (${actorName})`,
    });

    setStaffMovements((prev) =>
      prev.map((m) =>
        m.id === id
          ? {
              ...m,
              status: 'Approved',
              currentTier: 2,
              approvedBy: actorName,
              approvedByEmployeeId: actorEmpId,
              approvedByRole: activeRole,
              approvedAt: ts,
              proofPhoto: effectiveProof ? { ...effectiveProof, gatePassId: m.id } : m.proofPhoto,
              remarks: remarks?.trim() || m.remarks,
              approvalTiers: m.approvalTiers.map((t) =>
                t.status === 'approved'
                  ? t
                  : { ...t, status: 'approved', reviewerName: actorName, timestamp: ts, comments: remarks || 'Approved by Super Administrator.' }
              ),
              activityLog: [...(m.activityLog || []), ...newEntries],
            }
          : m
      )
    );

    // Reserve/issue canonical Electrical Tool Master items linked by real toolId
    const linkedToolIds = (target.itemsTaken || [])
      .map((it) => it.toolId)
      .filter((tid): tid is string => Boolean(tid));
    if (linkedToolIds.length > 0) {
      const todayStr = target.date || new Date().toISOString().split('T')[0];
      setElectricalTools((prev) =>
        prev.map((tool) =>
          linkedToolIds.includes(tool.id)
            ? {
                ...tool,
                status: 'Issued',
                assignedTo: target.employeeName,
                assignedEmployeeId: target.employeeId,
                assignedDate: todayStr,
                activeGatePassId: target.id,
              }
            : tool
        )
      );
    }

    logTimeAttendanceAudit({
      action: 'Movement Approval',
      employeeId: target.employeeId,
      employeeName: target.employeeName,
      previousValue: `${target.passNumber}: ${target.status}`,
      newValue: `Approved by Super Admin (${actorName})`,
      reason: remarks || 'Gate pass approved by Super Administrator.',
    });

    logWorkActivity({
      employeeId: target.employeeId,
      eventType: 'Gate Pass Approved',
      title: `Gate Pass Approved (${target.passNumber})`,
      details: `${target.purpose} approved by Super Admin (${actorName})${remarks ? ` · Remarks: ${remarks}` : ''}`,
    });

    addTimeAttendanceNotification({
      recipientRole: 'employee',
      employeeId: target.employeeId,
      title: 'Gate Pass Approved',
      message: `Your Gate Pass ${target.passNumber} (${target.purpose}) was approved by Super Administrator (${actorName}). You may now Mark Out.`,
      category: 'movement',
      targetModule: 'staff_movement',
    });

    const approvalRecipients = Array.from(
      new Set([target.employeeId, ...(target.createdByEmployeeId ? [target.createdByEmployeeId] : [])])
    );

    emitHrmsNotification({
      dedupeKey: `gatepass-approved:${target.id}`,
      category: 'Approval',
      title: 'Gate Pass Approved',
      message: `Gate Pass ${target.passNumber} (${target.purpose}) for ${target.employeeName} has been approved by Super Administrator (${actorName}).`,
      recipientUserIds: approvalRecipients,
      requiredModule: 'staff_movement',
      subjectEmployeeId: target.employeeId,
      targetModule: 'staff_movement',
      severity: 'success',
    });

    showToast('success', `Gate Pass ${target.passNumber} approved by ${actorName}.`, 'Gate Pass Approved');
    return true;
  };

  const rejectMovementDirect = (
    id: string,
    remarks?: string,
    actorOverride?: { employeeId?: string; name?: string }
  ): boolean => {
    const target = staffMovements.find((m) => m.id === id);
    if (!target) return false;

    const isSuperAdminAuthorized =
      resolveRbacRoleKey(activeRole) === 'super_admin' &&
      checkRolePermission(rolePermissions, activeRole, 'staff_movement', 'reject');
    if (!isSuperAdminAuthorized) {
      showToast(
        'error',
        'Access Denied: Only Super Administrator can reject Gate Passes.',
        'Unauthorized Action'
      );
      return false;
    }

    const cleanReason = (remarks || '').trim();
    if (attendanceRules.gatePassSettings.rejectionReasonRequired && !cleanReason) {
      showToast('error', 'Rejection reason is required to reject a Gate Pass.', 'Reason Required');
      return false;
    }

    const actorName = actorOverride?.name || getActorDisplayName();
    const actorEmpId = actorOverride?.employeeId || 'EMP-1001';
    if (actorEmpId && actorEmpId === target.employeeId) {
      showToast('error', 'You cannot reject your own Gate Pass.', 'Self-Action Blocked');
      return false;
    }

    const ts = new Date().toLocaleString();
    const passBranchId = target.branchId || target.sourceBranchId || target.employeeBranchId;
    const actEntry: GatePassActivityEntry = {
      id: `GP-ACT-${Date.now()}-REJ`,
      gatePassId: target.id,
      employeeId: target.employeeId,
      branchId: passBranchId,
      action: 'Super Admin Rejected',
      eventCode: 'GATE_PASS_REJECTED',
      user: actorName,
      performedBy: actorEmpId,
      performedByRole: activeRole,
      userEmployeeId: actorEmpId,
      timestamp: ts,
      remarks: cleanReason || undefined,
      details: cleanReason || 'Rejected by Super Administrator',
    };

    setStaffMovements((prev) =>
      prev.map((m) =>
        m.id === id
          ? {
              ...m,
              status: 'Rejected',
              rejectionReason: cleanReason || 'Rejected by Super Administrator',
              remarks: cleanReason || m.remarks,
              approvalTiers: m.approvalTiers.map((t, idx) =>
                idx === 0 ? { ...t, status: 'rejected', reviewerName: actorName, timestamp: ts, comments: cleanReason || 'Rejected by Super Administrator.' } : t
              ),
              activityLog: [...(m.activityLog || []), actEntry],
            }
          : m
      )
    );

    logTimeAttendanceAudit({
      action: 'Movement Rejected',
      employeeId: target.employeeId,
      employeeName: target.employeeName,
      previousValue: `${target.passNumber}: ${target.status}`,
      newValue: `Rejected by Super Admin (${actorName})`,
      reason: cleanReason || 'Rejected by Super Administrator.',
    });

    logWorkActivity({
      employeeId: target.employeeId,
      eventType: 'Gate Pass Rejected',
      title: `Gate Pass Rejected (${target.passNumber})`,
      details: `Rejected by Super Admin (${actorName}) · Reason: ${cleanReason || 'Not specified'}`,
    });

    const rejectionRecipients = Array.from(
      new Set([target.employeeId, ...(target.createdByEmployeeId ? [target.createdByEmployeeId] : [])])
    );

    emitHrmsNotification({
      dedupeKey: `gatepass-rejected:${target.id}`,
      category: 'Approval',
      title: 'Gate Pass Rejected',
      message: `Gate Pass ${target.passNumber} for ${target.employeeName} was rejected by Super Administrator (${actorName}): ${cleanReason || 'No reason provided'}.`,
      recipientUserIds: rejectionRecipients,
      requiredModule: 'staff_movement',
      subjectEmployeeId: target.employeeId,
      targetModule: 'staff_movement',
      severity: 'warning',
    });

    showToast('warning', `Gate Pass ${target.passNumber} rejected.`, 'Gate Pass Rejected');
    return true;
  };

  const cancelMovement = (
    id: string,
    remarks?: string,
    actorOverride?: { employeeId?: string; name?: string }
  ) => {
    const target = staffMovements.find((m) => m.id === id);
    if (!target) return;

    const isSuperAdminAuthorized =
      resolveRbacRoleKey(activeRole) === 'super_admin' &&
      checkRolePermission(rolePermissions, activeRole, 'staff_movement', 'manage');
    const isPendingStatus = target.status === 'Pending' || target.status === 'Requested';
    const isCreatorCancellingPending =
      isPendingStatus &&
      Boolean(
        actorOverride?.employeeId &&
          (actorOverride.employeeId === target.createdByEmployeeId ||
            actorOverride.employeeId === target.employeeId)
      );

    if (!isSuperAdminAuthorized && !isCreatorCancellingPending) {
      showToast(
        'error',
        'Access Denied: Only Super Administrator can cancel this Gate Pass.',
        'Unauthorized Action'
      );
      return;
    }

    const actorName = actorOverride?.name || getActorDisplayName();
    const ts = new Date().toLocaleString();
    const passBranchId = target.branchId || target.sourceBranchId || target.employeeBranchId;
    const actEntry: GatePassActivityEntry = {
      id: `GP-ACT-${Date.now()}-CAN`,
      gatePassId: target.id,
      employeeId: target.employeeId,
      branchId: passBranchId,
      action: 'Gate Pass Cancelled',
      eventCode: 'GATE_PASS_CANCELLED',
      user: actorName,
      performedBy: actorOverride?.employeeId,
      performedByRole: activeRole,
      userEmployeeId: actorOverride?.employeeId,
      timestamp: ts,
      remarks: remarks || undefined,
      details: remarks || 'Cancelled',
    };
    const stopIso = new Date().toISOString();
    const wasGpsActive =
      isGpsRequiredForPurpose(target.purpose) &&
      (target.gpsTrackingStatus === 'Active' ||
        target.status === 'Out' ||
        target.status === 'Out of Office' ||
        target.status === 'Overdue');
    const stopEntries: GatePassActivityEntry[] = wasGpsActive
      ? [
          {
            id: `GP-ACT-${Date.now()}-CANCEL-GPSSTOP`,
            gatePassId: target.id,
            employeeId: target.employeeId,
            branchId: passBranchId,
            action: 'GPS Tracking Stopped',
            eventCode: 'GPS_TRACKING_STOPPED',
            user: actorName,
            performedBy: actorOverride?.employeeId,
            performedByRole: activeRole,
            userEmployeeId: actorOverride?.employeeId,
            timestamp: ts,
            details: 'Live GPS tracking stopped because Gate Pass was cancelled.',
          },
        ]
      : [];
    setStaffMovements((prev) =>
      prev.map((m) =>
        m.id === id
          ? {
              ...m,
              status: 'Cancelled',
              gpsTrackingStatus: isGpsRequiredForPurpose(m.purpose) ? 'Stopped' : m.gpsTrackingStatus,
              trackingStoppedAt: wasGpsActive ? stopIso : m.trackingStoppedAt,
              remarks: remarks || m.remarks,
              activityLog: [...(m.activityLog || []), ...stopEntries, actEntry],
            }
          : m
      )
    );

    // Release any tools reserved under this Gate Pass back to Available
    setElectricalTools((prev) =>
      prev.map((tool) =>
        tool.activeGatePassId === target.id && (tool.status === 'Issued' || tool.status === 'Outside Transit')
          ? {
              ...tool,
              status: 'Available',
              assignedTo: undefined,
              assignedEmployeeId: undefined,
              activeGatePassId: undefined,
            }
          : tool
      )
    );

    logTimeAttendanceAudit({
      action: 'Movement Cancelled',
      employeeId: target.employeeId,
      employeeName: target.employeeName,
      previousValue: `${target.passNumber}: ${target.status}`,
      newValue: 'Cancelled',
      reason: remarks || 'Cancelled.',
    });
    logWorkActivity({
      employeeId: target.employeeId,
      eventType: 'Gate Pass Updated',
      title: `Gate Pass Cancelled (${target.passNumber})`,
      details: `Cancelled by ${actorName}${remarks ? ` · ${remarks}` : ''}`,
    });
    showToast('info', `Gate Pass ${target.passNumber} cancelled.`, 'Gate Pass Cancelled');
  };

  const startMovementOut = (
    id: string,
    outTime?: string,
    actorOverride?: { employeeId?: string; name?: string },
    gpsOutPayload?: {
      latitude: number;
      longitude: number;
      accuracy: number;
      timestamp?: string;
    }
  ): boolean => {
    const target = staffMovements.find((m) => m.id === id);
    if (!target) return false;

    // Rule 3: GPS tracking and Mark Out must NEVER start before Approval
    if (target.status !== 'Approved') {
      showToast(
        'error',
        `Gate Pass ${target.passNumber} must be Approved before marking Out (current status: ${target.status}).`,
        'Approval Required'
      );
      return false;
    }

    const gpsRequired = isGpsRequiredForPurpose(target.purpose);
    if (
      gpsRequired &&
      (!gpsOutPayload ||
        !Number.isFinite(gpsOutPayload.latitude) ||
        !Number.isFinite(gpsOutPayload.longitude))
    ) {
      showToast(
        'error',
        'Location permission is required for Branch/Customer Visit Gate Pass.',
        'Location Access Required'
      );
      return false;
    }

    const nowObj = new Date();
    const dateStr = target.date || nowObj.toISOString().split('T')[0];
    const actualOutTimeDisplay = formatCurrentSystemTime12h(nowObj);
    // Preserve original departureTime if already recorded; also record actualOutTime separately
    const timeDisplay = target.departureTime || outTime || actualOutTimeDisplay;
    const ts = nowObj.toLocaleString();
    const isoTs = gpsOutPayload?.timestamp || nowObj.toISOString();
    const actorName = actorOverride?.name || target.employeeName;
    const actorEmpId = actorOverride?.employeeId || target.employeeId;

    const newActivityEntries: GatePassActivityEntry[] = [
      {
        id: `GP-ACT-${Date.now()}-OUT`,
        gatePassId: target.id,
        employeeId: target.employeeId,
        action: 'Employee Marked Out',
        eventCode: 'GATE_PASS_MARKED_OUT',
        user: actorName,
        performedBy: actorEmpId,
        userEmployeeId: actorEmpId,
        timestamp: ts,
        details: `${target.employeeName} marked OUT (${target.purpose}) · Out Time: ${actualOutTimeDisplay}`,
      },
    ];

    const canonicalEmp = employees.find((e) => e.id === target.employeeId);
    const resolvedEmpBranchId =
      target.employeeBranchId ||
      target.branchId ||
      target.sourceBranchId ||
      canonicalEmp?.branchId ||
      resolveBranchIdFromName(canonicalEmp?.branch);

    let initialPoints: GatePassLocationPoint[] = target.locationHistory || [];
    if (gpsRequired && gpsOutPayload) {
      const pointId = `GP-LOC-${Date.now()}-START`;
      const initialPoint: GatePassLocationPoint = {
        id: pointId,
        trackingPointId: pointId,
        gatePassId: target.id,
        employeeId: target.employeeId,
        employeeBranchId: resolvedEmpBranchId,
        branchId: resolvedEmpBranchId,
        destinationBranchId: target.destinationBranchId,
        visitType: target.purpose,
        latitude: Number(gpsOutPayload.latitude.toFixed(6)),
        longitude: Number(gpsOutPayload.longitude.toFixed(6)),
        accuracy: Math.round(Number(gpsOutPayload.accuracy) || 0),
        timestamp: isoTs,
        status: 'Active',
      };
      initialPoints = [...initialPoints, initialPoint];

      newActivityEntries.push(
        {
          id: `GP-ACT-${Date.now()}-GPSSTART`,
          gatePassId: target.id,
          employeeId: target.employeeId,
          action: 'GPS Tracking Started',
          eventCode: 'GPS_TRACKING_STARTED',
          user: actorName,
          performedBy: actorEmpId,
          userEmployeeId: actorEmpId,
          timestamp: ts,
          details: `Live GPS tracking started for ${target.purpose} at ${actualOutTimeDisplay} (${initialPoint.latitude.toFixed(4)}, ${initialPoint.longitude.toFixed(4)} · ±${initialPoint.accuracy}m)`,
        },
        {
          id: `GP-ACT-${Date.now()}-GPSPT0`,
          gatePassId: target.id,
          employeeId: target.employeeId,
          action: 'GPS Location Recorded',
          eventCode: 'GPS_LOCATION_RECORDED',
          user: actorName,
          performedBy: actorEmpId,
          userEmployeeId: actorEmpId,
          timestamp: ts,
          details: `Start location recorded: ${initialPoint.latitude.toFixed(4)}, ${initialPoint.longitude.toFixed(4)} (Accuracy: ${initialPoint.accuracy}m)`,
        }
      );
    }

    setStaffMovements((prev) =>
      prev.map((m) =>
        m.id === id
          ? {
              ...m,
              status: 'Out',
              employeeBranchId: resolvedEmpBranchId || m.employeeBranchId,
              branchId: resolvedEmpBranchId || m.branchId,
              actualOutTime: actualOutTimeDisplay,
              gpsTrackingEnabled: gpsRequired,
              gpsTrackingStatus: gpsRequired ? 'Active' : 'Disabled',
              trackingStartedAt: gpsRequired ? isoTs : m.trackingStartedAt,
              outLatitude: gpsRequired && gpsOutPayload ? Number(gpsOutPayload.latitude.toFixed(6)) : m.outLatitude,
              outLongitude: gpsRequired && gpsOutPayload ? Number(gpsOutPayload.longitude.toFixed(6)) : m.outLongitude,
              outAccuracy: gpsRequired && gpsOutPayload ? Math.round(Number(gpsOutPayload.accuracy) || 0) : m.outAccuracy,
              lastLatitude: gpsRequired && gpsOutPayload ? Number(gpsOutPayload.latitude.toFixed(6)) : m.lastLatitude,
              lastLongitude: gpsRequired && gpsOutPayload ? Number(gpsOutPayload.longitude.toFixed(6)) : m.lastLongitude,
              lastAccuracy: gpsRequired && gpsOutPayload ? Math.round(Number(gpsOutPayload.accuracy) || 0) : m.lastAccuracy,
              lastLocationAt: gpsRequired ? isoTs : m.lastLocationAt,
              locationHistory: initialPoints,
              customerDetails:
                target.purpose === 'Customer Visit' && m.customerDetails && gpsOutPayload
                  ? {
                      ...m.customerDetails,
                      latitude: Number(gpsOutPayload.latitude.toFixed(6)),
                      longitude: Number(gpsOutPayload.longitude.toFixed(6)),
                    }
                  : m.customerDetails,
              itemsTaken: (m.itemsTaken || []).map((it) => ({
                ...it,
                outTimestamp: it.outTimestamp || ts,
              })),
              activityLog: [...(m.activityLog || []), ...newActivityEntries],
            }
          : m
      )
    );

    // Update canonical Electrical Tool Master status -> Outside Transit
    const linkedToolIds = (target.itemsTaken || [])
      .map((it) => it.toolId)
      .filter((tid): tid is string => Boolean(tid));
    if (linkedToolIds.length > 0) {
      setElectricalTools((prev) =>
        prev.map((tool) =>
          linkedToolIds.includes(tool.id)
            ? {
                ...tool,
                status: 'Outside Transit',
                assignedTo: target.employeeName,
                assignedEmployeeId: target.employeeId,
                assignedDate: dateStr,
                activeGatePassId: target.id,
              }
            : tool
        )
      );
      linkedToolIds.forEach((tid) => {
        const toolObj = electricalTools.find((t) => t.id === tid);
        logWorkActivity({
          employeeId: target.employeeId,
          eventType: 'Tool Issued',
          title: `Tool Taken Out (${toolObj?.name || tid} · ${tid})`,
          details: `Gate Pass ${target.passNumber} marked OUT at ${timeDisplay} · Status: Outside Transit`,
        });
      });
    }

    const tlEvent: AttendanceTimelineEvent = {
      id: `TL-${Date.now()}-MOUT`,
      timestamp: timeDisplay,
      type: 'movement_out',
      title: `Gate Pass Out (${target.purpose})`,
      details: `${target.passNumber} · Destination: ${target.destination}${gpsRequired ? ' · Live GPS Active' : ''}`,
      actor: target.employeeName,
    };

    // Only append movement event to an existing attendance record's timeline without creating/replacing punch-in/punch-out
    setAttendance((prev) =>
      prev.map((a) => {
        if (a.employeeId === target.employeeId && a.date === dateStr) {
          return {
            ...a,
            linkedMovementIds: Array.from(new Set([...(a.linkedMovementIds || []), target.id])),
            timeline: [...(a.timeline || []), tlEvent],
          };
        }
        return a;
      })
    );

    logTimeAttendanceAudit({
      action: 'Movement Out',
      employeeId: target.employeeId,
      employeeName: target.employeeName,
      previousValue: target.status,
      newValue: `Out at ${actualOutTimeDisplay} (${target.destination})${gpsRequired ? ' · GPS Tracking Active' : ''}`,
      reason: target.reason,
    });
    logWorkActivity({
      employeeId: target.employeeId,
      eventType: 'Movement Started',
      title: gpsRequired
        ? `Tracking Started — Gate Pass Marked Out (${target.passNumber})`
        : `Gate Pass Marked Out (${target.passNumber})`,
      details: `${target.purpose} · Out Time: ${actualOutTimeDisplay}${gpsRequired && gpsOutPayload ? ` · Tracking Started at (${gpsOutPayload.latitude.toFixed(4)}, ${gpsOutPayload.longitude.toFixed(4)} · ±${Math.round(gpsOutPayload.accuracy)}m)` : ''}${linkedToolIds.length ? ` · Tools: ${linkedToolIds.join(', ')}` : ''}`,
    });
    showToast(
      'info',
      `${target.employeeName} marked OUT (${target.passNumber})${gpsRequired ? ' · Live GPS Tracking Active' : ''}.`,
      'Movement Out'
    );
    return true;
  };

  const recordGatePassLocationPoint = (payload: {
    gatePassId: string;
    latitude: number;
    longitude: number;
    accuracy: number;
    timestamp?: string;
    forceRecord?: boolean;
  }): boolean => {
    if (!Number.isFinite(payload.latitude) || !Number.isFinite(payload.longitude)) {
      return false;
    }
    const target = staffMovements.find((m) => m.id === payload.gatePassId);
    if (!target) return false;
    // Never track Personal Visit or non-Out passes
    if (!isGpsRequiredForPurpose(target.purpose)) return false;
    if (target.status !== 'Out' && target.status !== 'Out of Office' && target.status !== 'Overdue') {
      return false;
    }

    const isoTs = payload.timestamp || new Date().toISOString();
    const nowMs = new Date(isoTs).getTime() || Date.now();
    const lat = Number(payload.latitude.toFixed(6));
    const lng = Number(payload.longitude.toFixed(6));
    const acc = Math.round(Number(payload.accuracy) || 0);

    const existingPoints = target.locationHistory || [];
    const lastPt = existingPoints.length > 0 ? existingPoints[existingPoints.length - 1] : undefined;

    if (!payload.forceRecord && lastPt) {
      const distMeters = calculateHaversineDistanceMeters(
        lastPt.latitude,
        lastPt.longitude,
        lat,
        lng
      );
      const lastMs = new Date(lastPt.timestamp).getTime() || 0;
      const elapsedSeconds = Math.abs(nowMs - lastMs) / 1000;
      // Section 6: Store point only when moved >= 15 meters OR >= 30 seconds elapsed
      if (distMeters < 15 && elapsedSeconds < 30) {
        // Still refresh lastLocationAt / lastAccuracy if needed without flooding locationHistory
        setStaffMovements((prev) =>
          prev.map((m) =>
            m.id === target.id
              ? {
                  ...m,
                  gpsTrackingStatus: 'Active',
                  lastLatitude: lat,
                  lastLongitude: lng,
                  lastAccuracy: acc,
                  lastLocationAt: isoTs,
                }
              : m
          )
        );
        return false;
      }
    }

    const canonicalEmp = employees.find((e) => e.id === target.employeeId);
    const resolvedEmpBranchId =
      target.employeeBranchId ||
      target.branchId ||
      target.sourceBranchId ||
      canonicalEmp?.branchId ||
      resolveBranchIdFromName(canonicalEmp?.branch);

    const pointId = `GP-LOC-${Date.now()}-${existingPoints.length + 1}`;
    const newPoint: GatePassLocationPoint = {
      id: pointId,
      trackingPointId: pointId,
      gatePassId: target.id,
      employeeId: target.employeeId,
      employeeBranchId: resolvedEmpBranchId,
      branchId: resolvedEmpBranchId,
      destinationBranchId: target.destinationBranchId,
      visitType: target.purpose,
      latitude: lat,
      longitude: lng,
      accuracy: acc,
      timestamp: isoTs,
      status: 'Active',
    };

    const actEntry: GatePassActivityEntry = {
      id: `GP-ACT-${Date.now()}-GPSPT-${existingPoints.length + 1}`,
      gatePassId: target.id,
      employeeId: target.employeeId,
      action: 'GPS Location Recorded',
      eventCode: 'GPS_LOCATION_RECORDED',
      user: target.employeeName,
      performedBy: target.employeeId,
      userEmployeeId: target.employeeId,
      timestamp: new Date(isoTs).toLocaleString(),
      details: `Location Updated: ${lat.toFixed(4)}, ${lng.toFixed(4)} (Accuracy: ${acc}m)`,
    };

    setStaffMovements((prev) =>
      prev.map((m) =>
        m.id === target.id
          ? {
              ...m,
              employeeBranchId: resolvedEmpBranchId || m.employeeBranchId,
              branchId: resolvedEmpBranchId || m.branchId,
              gpsTrackingEnabled: true,
              gpsTrackingStatus: 'Active',
              lastLatitude: lat,
              lastLongitude: lng,
              lastAccuracy: acc,
              lastLocationAt: isoTs,
              locationHistory: [...(m.locationHistory || []), newPoint],
              customerDetails:
                m.purpose === 'Customer Visit' && m.customerDetails
                  ? { ...m.customerDetails, latitude: lat, longitude: lng }
                  : m.customerDetails,
              activityLog: [...(m.activityLog || []), actEntry],
            }
          : m
      )
    );

    logWorkActivity({
      employeeId: target.employeeId,
      eventType: 'Gate Pass Updated',
      title: `Location Updated (${target.passNumber})`,
      details: `Gate Pass ${target.passNumber} (${target.purpose}) · Coordinates: ${lat.toFixed(4)}, ${lng.toFixed(4)} · Accuracy: ${acc}m`,
    });
    return true;
  };

  const updateGatePassGpsStatus = (
    gatePassId: string,
    status: GatePassGpsTrackingStatus,
    details?: string
  ) => {
    setStaffMovements((prev) =>
      prev.map((m) => {
        if (m.id !== gatePassId) return m;
        if (!isGpsRequiredForPurpose(m.purpose)) return m;
        if (m.gpsTrackingStatus === status && !details) return m;
        const ts = new Date().toLocaleString();
        const extraLog: GatePassActivityEntry[] =
          status === 'Temporarily Unavailable' && m.gpsTrackingStatus !== 'Temporarily Unavailable'
            ? [
                {
                  id: `GP-ACT-${Date.now()}-GPSUNAVAIL`,
                  gatePassId: m.id,
                  employeeId: m.employeeId,
                  action: 'GPS Temporarily Unavailable',
                  eventCode: 'GPS_TEMPORARILY_UNAVAILABLE',
                  user: m.employeeName,
                  performedBy: m.employeeId,
                  userEmployeeId: m.employeeId,
                  timestamp: ts,
                  details: details || 'GPS signal temporarily unavailable; last valid location retained.',
                },
              ]
            : [];
        return {
          ...m,
          gpsTrackingStatus: status,
          activityLog: extraLog.length > 0 ? [...(m.activityLog || []), ...extraLog] : m.activityLog,
        };
      })
    );
  };

  const initiateMovementReturn = (
    id: string,
    actorOverride?: { employeeId?: string; name?: string }
  ): boolean => {
    const target = staffMovements.find((m) => m.id === id);
    if (!target) return false;
    if (
      target.status !== 'Out' &&
      target.status !== 'Out of Office' &&
      target.status !== 'Approved' &&
      target.status !== 'Overdue'
    ) {
      showToast('warning', `Gate Pass ${target.passNumber} cannot initiate return from status "${target.status}".`, 'Invalid Transition');
      return false;
    }

    const actorName = actorOverride?.name || getActorDisplayName();
    const ts = new Date().toLocaleString();
    const actEntry: GatePassActivityEntry = {
      id: `GP-ACT-${Date.now()}-RETSTART`,
      gatePassId: target.id,
      employeeId: target.employeeId,
      action: 'Return Started',
      user: actorName,
      userEmployeeId: actorOverride?.employeeId || target.employeeId,
      timestamp: ts,
      details: `Employee returned; pending physical return verification by authorized staff.`,
    };

    setStaffMovements((prev) =>
      prev.map((m) =>
        m.id === id
          ? {
              ...m,
              status: 'Return Pending',
              returnInitiatedAt: ts,
              activityLog: [...(m.activityLog || []), actEntry],
            }
          : m
      )
    );

    logWorkActivity({
      employeeId: target.employeeId,
      eventType: 'Gate Pass Updated',
      title: `Return Initiated — Verification Pending (${target.passNumber})`,
      details: `${target.employeeName} (${target.employeeId}) returned · Awaiting physical tool & return verification`,
    });

    emitHrmsNotification({
      dedupeKey: `gatepass-return-pending:${target.id}`,
      category: 'Approval',
      title: 'Gate Pass Return Verification Pending',
      message: `${target.employeeName} (${target.employeeId}) initiated return for ${target.passNumber}. Authorized staff must confirm physical return.`,
      recipientRoles: ['super_admin', 'hr_manager', 'manager'],
      requiredModule: 'staff_movement',
      subjectEmployeeId: target.employeeId,
      targetModule: 'staff_movement',
      severity: 'info',
    });

    showToast('info', `Gate Pass ${target.passNumber} moved to Return Pending for physical verification.`, 'Return Pending');
    return true;
  };

  const confirmMovementReturnVerification = (payload: {
    gatePassId: string;
    actualReturnTime: string;
    actualReturnDate?: string;
    returnedBy?: string;
    returnedByEmployeeId?: string;
    returnRemarks?: string;
    visitCompleted?: 'Yes' | 'No';
    visitOutcomeNotes?: string;
    returnGps?: {
      latitude?: number;
      longitude?: number;
      accuracy?: number;
    };
    verifiedItems: Array<{
      itemId: string;
      toolId?: string;
      returnedQuantity: number;
      returnCondition: GatePassReturnCondition;
      returnRemarks?: string;
      returnPhoto?: GatePassToolPhoto;
    }>;
    verifier: { employeeId?: string; name: string; role?: UserRole };
  }): { success: boolean; status?: StaffMovementPass['status']; error?: string } => {
    const target = staffMovements.find((m) => m.id === payload.gatePassId);
    if (!target) {
      return { success: false, error: 'Gate Pass record not found.' };
    }

    // Employee or authorized Branch Manager / Approver return confirmation:
    // Either the employee who owns the Gate Pass or an authorized Manager / HR / Super Admin assisting the employee can confirm return.
    const confirmerEmpId = payload.verifier.employeeId || target.employeeId;
    const isManagerOrAdminAssisting =
      payload.verifier.role && payload.verifier.role !== 'employee';
    if (!confirmerEmpId || (confirmerEmpId !== target.employeeId && !isManagerOrAdminAssisting)) {
      const err =
        'Only the employee who owns this Gate Pass or their Branch Manager can confirm return.';
      showToast('error', err, 'Employee Ownership Enforced');
      return { success: false, error: err };
    }

    const ownerEmployee = employees.find((e) => e.id === target.employeeId);
    const confirmerName =
      confirmerEmpId === target.employeeId
        ? ownerEmployee?.fullName || payload.verifier.name || target.employeeName
        : payload.verifier.name || ownerEmployee?.fullName || target.employeeName;

    // Automatic current system time if empty; always completely separate from Attendance check-out & Out Time
    const retDisplay = (payload.actualReturnTime || '').trim() || formatCurrentSystemTime12h(new Date());
    if (parseTimeToMinutes(retDisplay) === null) {
      const err = 'Please enter a valid Actual Return Time (e.g., 05:18 PM).';
      showToast('error', err, 'Invalid Return Time');
      return { success: false, error: err };
    }

    const ts = new Date().toLocaleString();
    const retDate = payload.actualReturnDate || new Date().toISOString().split('T')[0];

    const updatedItems: GatePassItem[] = [];
    const discrepancyNotes: string[] = [];
    const newActivityEntries: GatePassActivityEntry[] = [
      {
        id: `GP-ACT-${Date.now()}-RETSTART`,
        gatePassId: target.id,
        employeeId: target.employeeId,
        action: 'Return Confirmation Started',
        user: confirmerName,
        performedBy: confirmerEmpId,
        userEmployeeId: confirmerEmpId,
        timestamp: ts,
        details: `${confirmerName} (${confirmerEmpId}) initiated return confirmation for ${target.passNumber}.`,
      },
    ];
    const toolMasterUpdates: Record<
      string,
      { status: ElectricalTool['status']; condition: ElectricalTool['condition']; remarks: string; clearCustodian: boolean }
    > = {};

    const sourceItems = target.itemsTaken || [];
    for (let i = 0; i < sourceItems.length; i += 1) {
      const orig = sourceItems[i];
      const ver = payload.verifiedItems.find((v) => v.itemId === orig.id || (orig.toolId && v.toolId === orig.toolId));
      const takenQty = Math.max(1, Number(orig.quantity) || 1);
      const rawRetQty = ver ? Number(ver.returnedQuantity) : takenQty;

      if (Number.isNaN(rawRetQty) || rawRetQty < 0 || rawRetQty > takenQty) {
        const err = `${orig.itemName}: Returned quantity must be between 0 and ${takenQty}.`;
        showToast('error', err, 'Invalid Quantity');
        return { success: false, error: err };
      }

      const missingQty = Math.max(0, takenQty - rawRetQty);
      const cond: GatePassReturnCondition =
        missingQty === takenQty
          ? 'Missing'
          : ver?.returnCondition || (missingQty > 0 ? 'Missing' : 'Good');
      const itemRemarks = (ver?.returnRemarks || '').trim();

      if (cond === 'Damaged' && !itemRemarks) {
        const err = `${orig.itemName}${orig.toolId ? ` (${orig.toolId})` : ''}: Return remarks are required when condition is Damaged.`;
        showToast('error', err, 'Damage Remarks Required');
        return { success: false, error: err };
      }

      const stampedReturnPhoto: GatePassToolPhoto | undefined = ver?.returnPhoto
        ? {
            ...ver.returnPhoto,
            gatePassId: target.id,
            employeeId: target.employeeId,
            toolId: orig.toolId,
            action: 'RETURN',
            uploadedBy: confirmerName,
            uploadedByEmployeeId: confirmerEmpId,
            uploadedAt: ver.returnPhoto.uploadedAt || ts,
          }
        : orig.returnPhoto;

      if (stampedReturnPhoto && ver?.returnPhoto) {
        newActivityEntries.push({
          id: `GP-ACT-${Date.now()}-RPHOTO-${i}`,
          gatePassId: target.id,
          employeeId: target.employeeId,
          toolId: orig.toolId,
          action: 'Return Photo Uploaded',
          user: confirmerName,
          performedBy: confirmerEmpId,
          userEmployeeId: confirmerEmpId,
          timestamp: stampedReturnPhoto.uploadedAt,
          details: `Return photo uploaded for ${orig.itemName}${orig.toolId ? ` [${orig.toolId}]` : ''}: ${stampedReturnPhoto.fileName}`,
        });
      }

      const isMissing = missingQty > 0 || cond === 'Missing';
      const isDamaged = cond === 'Damaged';

      if (isMissing) {
        discrepancyNotes.push(
          `${orig.itemName}${orig.toolId ? ` (${orig.toolId})` : ''}: Missing ${missingQty} of ${takenQty}`
        );
        newActivityEntries.push({
          id: `GP-ACT-${Date.now()}-MISS-${i}`,
          gatePassId: target.id,
          employeeId: target.employeeId,
          toolId: orig.toolId,
          action: 'Tool Missing',
          user: confirmerName,
          performedBy: confirmerEmpId,
          userEmployeeId: confirmerEmpId,
          timestamp: ts,
          details: `${orig.itemName}${orig.toolId ? ` [${orig.toolId}]` : ''} · Taken: ${takenQty}, Returned: ${rawRetQty}, Missing: ${missingQty}${itemRemarks ? ` · ${itemRemarks}` : ''}`,
        });
        logWorkActivity({
          employeeId: target.employeeId,
          eventType: 'Tool Missing',
          title: `Tool Missing on Return (${orig.itemName}${orig.toolId ? ` · ${orig.toolId}` : ''})`,
          details: `Gate Pass ${target.passNumber} · Taken: ${takenQty}, Returned: ${rawRetQty}, Missing: ${missingQty} · Confirmed by ${confirmerName} (${confirmerEmpId})`,
        });
      }

      if (isDamaged) {
        discrepancyNotes.push(
          `${orig.itemName}${orig.toolId ? ` (${orig.toolId})` : ''}: Damaged (${itemRemarks})`
        );
        newActivityEntries.push({
          id: `GP-ACT-${Date.now()}-DMG-${i}`,
          gatePassId: target.id,
          employeeId: target.employeeId,
          toolId: orig.toolId,
          action: 'Tool Damaged',
          user: confirmerName,
          performedBy: confirmerEmpId,
          userEmployeeId: confirmerEmpId,
          timestamp: ts,
          details: `${orig.itemName}${orig.toolId ? ` [${orig.toolId}]` : ''} returned Damaged · Remark: ${itemRemarks}`,
        });
        logWorkActivity({
          employeeId: target.employeeId,
          eventType: 'Tool Damaged',
          title: `Tool Damaged on Return (${orig.itemName}${orig.toolId ? ` · ${orig.toolId}` : ''})`,
          details: `Gate Pass ${target.passNumber} · Damage Remark: ${itemRemarks} · Confirmed by ${confirmerName} (${confirmerEmpId})`,
        });
      }

      if (!isMissing && !isDamaged) {
        newActivityEntries.push({
          id: `GP-ACT-${Date.now()}-TRET-${i}`,
          gatePassId: target.id,
          employeeId: target.employeeId,
          toolId: orig.toolId,
          action: 'Tool Returned',
          user: confirmerName,
          performedBy: confirmerEmpId,
          userEmployeeId: confirmerEmpId,
          timestamp: ts,
          details: `${orig.itemName}${orig.toolId ? ` [${orig.toolId}]` : ''} · Returned ${rawRetQty}/${takenQty} (${cond})`,
        });
        logWorkActivity({
          employeeId: target.employeeId,
          eventType: 'Tool Returned',
          title: `Tool Returned (${orig.itemName}${orig.toolId ? ` · ${orig.toolId}` : ''})`,
          details: `Gate Pass ${target.passNumber} · Returned ${rawRetQty}/${takenQty} in ${cond} condition · Confirmed by ${confirmerName} (${confirmerEmpId})`,
        });
      }

      if (orig.toolId) {
        if (isMissing) {
          toolMasterUpdates[orig.toolId] = {
            status: 'Missing / Discrepancy',
            condition: 'Parts Missing',
            remarks: `Gate Pass ${target.passNumber}: Missing ${missingQty}/${takenQty} on ${retDate} (Confirmed by ${confirmerName} · ${confirmerEmpId})${itemRemarks ? ` — ${itemRemarks}` : ''}`,
            clearCustodian: false,
          };
        } else if (isDamaged) {
          toolMasterUpdates[orig.toolId] = {
            status: 'Returned - Damaged',
            condition: 'Damaged',
            remarks: `Gate Pass ${target.passNumber}: Returned Damaged on ${retDate} (Confirmed by ${confirmerName} · ${confirmerEmpId}) — ${itemRemarks}`,
            clearCustodian: true,
          };
        } else {
          toolMasterUpdates[orig.toolId] = {
            status: 'Available',
            condition: cond === 'Fair' ? 'Fair' : 'Good',
            remarks: `Gate Pass ${target.passNumber}: Returned ${rawRetQty}/${takenQty} (${cond}) on ${retDate} (Confirmed by ${confirmerName} · ${confirmerEmpId})`,
            clearCustodian: true,
          };
        }
      }

      updatedItems.push({
        ...orig,
        returnedQuantity: rawRetQty,
        missingQuantity: missingQty,
        returnCondition: cond,
        returnRemarks: itemRemarks || undefined,
        returnPhoto: stampedReturnPhoto,
        returnVerifiedAt: ts,
        returnVerifiedBy: confirmerName,
        returnVerifiedByEmployeeId: confirmerEmpId,
      });
    }

    const anyMissing = updatedItems.some(
      (it) => (it.missingQuantity || 0) > 0 || it.returnCondition === 'Missing'
    );
    const anyDamaged = updatedItems.some((it) => it.returnCondition === 'Damaged');
    const hasVisitIssue = payload.visitCompleted === 'No';
    const hasDiscrepancy = anyMissing || anyDamaged;
    const finalStatus: StaffMovementPass['status'] = anyMissing
      ? 'Item Discrepancy'
      : anyDamaged
      ? 'Returned - Damaged'
      : hasVisitIssue
      ? 'Returned - Verification Required'
      : 'Return Confirmed';
    const discrepancySummary = hasDiscrepancy
      ? discrepancyNotes.join(' | ')
      : hasVisitIssue
      ? `Visit marked not completed${payload.visitOutcomeNotes?.trim() ? `: ${payload.visitOutcomeNotes.trim()}` : ''}`
      : undefined;

    const outMins = parseTimeToMinutes(target.departureTime);
    const expectedMins = parseTimeToMinutes(target.expectedReturnTime);
    const actualMins = parseTimeToMinutes(retDisplay);
    const movementDurationMinutes =
      outMins !== null && actualMins !== null
        ? Math.max(1, actualMins >= outMins ? actualMins - outMins : 1440 - outMins + actualMins)
        : 60;
    const overdueMinutes =
      expectedMins !== null && actualMins !== null && actualMins > expectedMins
        ? actualMins - expectedMins
        : 0;

    const gpsRequired = isGpsRequiredForPurpose(target.purpose);
    const stopIso = new Date().toISOString();
    const finalLatRaw =
      payload.returnGps?.latitude !== undefined && Number.isFinite(payload.returnGps.latitude)
        ? Number(payload.returnGps.latitude.toFixed(6))
        : target.lastLatitude ?? target.outLatitude;
    const finalLngRaw =
      payload.returnGps?.longitude !== undefined && Number.isFinite(payload.returnGps.longitude)
        ? Number(payload.returnGps.longitude.toFixed(6))
        : target.lastLongitude ?? target.outLongitude;
    const finalAccRaw =
      payload.returnGps?.accuracy !== undefined && Number.isFinite(payload.returnGps.accuracy)
        ? Math.round(Number(payload.returnGps.accuracy))
        : target.lastAccuracy ?? target.outAccuracy;

    const resolvedReturnEmpBranchId =
      target.employeeBranchId ||
      target.branchId ||
      target.sourceBranchId ||
      ownerEmployee?.branchId ||
      resolveBranchIdFromName(ownerEmployee?.branch);

    let finalLocationHistory: GatePassLocationPoint[] = (target.locationHistory || []).map((pt) => ({
      ...pt,
      employeeBranchId: pt.employeeBranchId || resolvedReturnEmpBranchId,
      branchId: pt.branchId || resolvedReturnEmpBranchId,
      status: 'Completed' as const,
    }));
    if (gpsRequired && finalLatRaw !== undefined && finalLngRaw !== undefined) {
      const stopPointId = `GP-LOC-${Date.now()}-RETURN`;
      const returnPoint: GatePassLocationPoint = {
        id: stopPointId,
        trackingPointId: stopPointId,
        gatePassId: target.id,
        employeeId: target.employeeId,
        employeeBranchId: resolvedReturnEmpBranchId,
        branchId: resolvedReturnEmpBranchId,
        destinationBranchId: target.destinationBranchId,
        visitType: target.purpose,
        latitude: finalLatRaw,
        longitude: finalLngRaw,
        accuracy: finalAccRaw || 0,
        timestamp: stopIso,
        status: 'Completed',
      };
      finalLocationHistory = [...finalLocationHistory, returnPoint];

      newActivityEntries.push(
        {
          id: `GP-ACT-${Date.now()}-GPSPT-END`,
          gatePassId: target.id,
          employeeId: target.employeeId,
          action: 'GPS Location Recorded',
          eventCode: 'GPS_LOCATION_RECORDED',
          user: confirmerName,
          performedBy: confirmerEmpId,
          userEmployeeId: confirmerEmpId,
          timestamp: ts,
          details: `Return location recorded: ${finalLatRaw.toFixed(4)}, ${finalLngRaw.toFixed(4)} (Accuracy: ${finalAccRaw || 0}m)`,
        },
        {
          id: `GP-ACT-${Date.now()}-GPSSTOP`,
          gatePassId: target.id,
          employeeId: target.employeeId,
          action: 'GPS Tracking Stopped',
          eventCode: 'GPS_TRACKING_STOPPED',
          user: confirmerName,
          performedBy: confirmerEmpId,
          userEmployeeId: confirmerEmpId,
          timestamp: ts,
          details: `Live GPS tracking stopped on return confirmation at ${retDisplay} (${finalLocationHistory.length} tracking point${finalLocationHistory.length === 1 ? '' : 's'} recorded).`,
        }
      );
    } else if (gpsRequired) {
      newActivityEntries.push({
        id: `GP-ACT-${Date.now()}-GPSSTOP`,
        gatePassId: target.id,
        employeeId: target.employeeId,
        action: 'GPS Tracking Stopped',
        eventCode: 'GPS_TRACKING_STOPPED',
        user: confirmerName,
        performedBy: confirmerEmpId,
        userEmployeeId: confirmerEmpId,
        timestamp: ts,
        details: `Live GPS tracking stopped on return confirmation at ${retDisplay}.`,
      });
    }

    newActivityEntries.push({
      id: `GP-ACT-${Date.now()}-CONF`,
      gatePassId: target.id,
      employeeId: target.employeeId,
      action: 'Return Confirmed',
      eventCode: 'GATE_PASS_RETURN_CONFIRMED',
      user: confirmerName,
      performedBy: confirmerEmpId,
      performedByRole: payload.verifier.role || 'employee',
      userEmployeeId: confirmerEmpId,
      timestamp: ts,
      remarks: payload.returnRemarks?.trim() || undefined,
      details: `Return confirmed by ${confirmerName} (${confirmerEmpId}) at ${retDisplay} (${retDate}) · Status: ${finalStatus} · Out: ${target.actualOutTime || target.departureTime}, Expected: ${target.expectedReturnTime}${payload.visitCompleted ? ` · Visit Completed: ${payload.visitCompleted}` : ''}${payload.returnRemarks ? ` · Remarks: ${payload.returnRemarks}` : ''}`,
    });

    // Preserve departureTime, expectedReturnTime & original visit details intact; record employee self return confirmation & final GPS state separately
    setStaffMovements((prev) =>
      prev.map((m) =>
        m.id === target.id
          ? {
              ...m,
              status: finalStatus,
              actualReturnTime: retDisplay,
              actualReturnDate: retDate,
              returnedBy: confirmerName,
              returnedByEmployeeId: confirmerEmpId,
              returnRemarks: payload.returnRemarks?.trim() || undefined,
              visitCompleted: payload.visitCompleted,
              visitOutcomeNotes: payload.visitOutcomeNotes?.trim() || undefined,
              returnConfirmedBy: confirmerEmpId,
              returnConfirmedByName: confirmerName,
              returnConfirmedAt: ts,
              employeeBranchId: resolvedReturnEmpBranchId || m.employeeBranchId,
              branchId: resolvedReturnEmpBranchId || m.branchId,
              gpsTrackingStatus: gpsRequired ? 'Completed' : 'Disabled',
              trackingStoppedAt: gpsRequired ? stopIso : m.trackingStoppedAt,
              returnLatitude: gpsRequired ? finalLatRaw : m.returnLatitude,
              returnLongitude: gpsRequired ? finalLngRaw : m.returnLongitude,
              returnAccuracy: gpsRequired ? finalAccRaw : m.returnAccuracy,
              lastLatitude: gpsRequired && finalLatRaw !== undefined ? finalLatRaw : m.lastLatitude,
              lastLongitude: gpsRequired && finalLngRaw !== undefined ? finalLngRaw : m.lastLongitude,
              lastAccuracy: gpsRequired && finalAccRaw !== undefined ? finalAccRaw : m.lastAccuracy,
              lastLocationAt: gpsRequired ? stopIso : m.lastLocationAt,
              locationHistory: finalLocationHistory,
              returnVerificationStatus: hasDiscrepancy || hasVisitIssue ? 'VERIFICATION_REQUIRED' : 'PENDING',
              adminVerificationStatus: m.adminVerificationStatus || 'Pending',
              verificationStatus: m.verificationStatus || 'Pending',
              hrVerificationStatus: m.hrVerificationStatus || 'Pending',
              hasDiscrepancy,
              discrepancySummary,
              itemsTaken: updatedItems,
              movementDurationMinutes,
              overdueMinutes,
              activityLog: [...(m.activityLog || []), ...newActivityEntries],
            }
          : m
      )
    );

    // Synchronize Canonical Tool Master records (no duplicates, no master photo overwrite)
    if (Object.keys(toolMasterUpdates).length > 0) {
      setElectricalTools((prev) =>
        prev.map((tool) => {
          const upd = toolMasterUpdates[tool.id];
          if (!upd) return tool;
          return {
            ...tool,
            status: upd.status,
            condition: upd.condition,
            lastInspectionRemarks: upd.remarks,
            activeGatePassId: upd.clearCustodian ? undefined : target.id,
            assignedTo: upd.clearCustodian ? undefined : tool.assignedTo,
            assignedEmployeeId: upd.clearCustodian ? undefined : tool.assignedEmployeeId,
          };
        })
      );
    }

    logTimeAttendanceAudit({
      action: 'Movement Return',
      employeeId: target.employeeId,
      employeeName: target.employeeName,
      previousValue: `${target.passNumber}: ${target.status}`,
      newValue: `${finalStatus} at ${retDisplay} (Confirmed by ${confirmerName} · ${confirmerEmpId})`,
      reason: discrepancySummary || payload.returnRemarks || 'Employee return confirmed.',
    });

    if (gpsRequired) {
      logWorkActivity({
        employeeId: target.employeeId,
        eventType: 'Movement Completed',
        title: `Tracking Stopped (${target.passNumber})`,
        details: `Live GPS tracking stopped at ${retDisplay} · ${finalLocationHistory.length} tracking point(s) recorded.`,
      });
    }

    logWorkActivity({
      employeeId: target.employeeId,
      eventType: 'Return Confirmed',
      title: `Return Confirmed — Pending Super Admin Verification (${target.passNumber})`,
      details: `Actual Return: ${retDisplay} · Confirmed by ${confirmerName} (${confirmerEmpId})${discrepancySummary ? ` · ${discrepancySummary}` : ' · All tools returned & awaiting Super Admin return verification'}`,
    });

    emitHrmsNotification({
      dedupeKey: `gatepass-return-confirmed:${target.id}:${finalStatus}`,
      category: 'Approval',
      title: hasDiscrepancy ? `Gate Pass ${finalStatus} — Verification Required` : 'Gate Pass Return Pending Verification',
      message: hasDiscrepancy
        ? `${confirmerName} (${confirmerEmpId}) confirmed return for ${target.passNumber} (${finalStatus}): ${discrepancySummary}. Super Admin verification required.`
        : `${confirmerName} (${confirmerEmpId}) confirmed return for ${target.passNumber} at ${retDisplay} — pending Super Admin verification.`,
      recipientUserIds: target.approverEmployeeId ? [target.approverEmployeeId] : undefined,
      recipientRoles: ['super_admin'],
      requiredModule: 'staff_movement',
      requiredAction: 'manage',
      subjectEmployeeId: target.employeeId,
      targetModule: 'staff_movement',
      severity: hasDiscrepancy || hasVisitIssue ? 'warning' : 'success',
    });

    showToast(
      hasDiscrepancy ? 'warning' : 'success',
      hasDiscrepancy
        ? `Return confirmed for ${target.passNumber} with ${finalStatus}: ${discrepancySummary}`
        : `Return confirmed for ${target.passNumber} at ${retDisplay} — pending Super Admin verification.`,
      hasDiscrepancy ? finalStatus : 'Return Pending Super Admin Verification'
    );

    return { success: true, status: finalStatus };
  };

  const markMovementReturned = (
    id: string,
    returnTime?: string,
    actorOverride?: { employeeId?: string; name?: string }
  ): boolean => {
    const target = staffMovements.find((m) => m.id === id);
    if (!target) return false;

    const isSuperAdmin =
      resolveRbacRoleKey(activeRole) === 'super_admin' &&
      checkRolePermission(rolePermissions, activeRole, 'staff_movement', 'manage');
    const isOwningEmployee = Boolean(
      actorOverride?.employeeId && actorOverride.employeeId === target.employeeId
    );
    if (!isSuperAdmin && !isOwningEmployee && activeRole !== 'employee') {
      showToast(
        'error',
        'Only the employee on this Gate Pass or Super Administrator can record return confirmation.',
        'Unauthorized Action'
      );
      return false;
    }

    const dateStr = target.date || new Date().toISOString().split('T')[0];
    const retDisplay = (returnTime || '').trim() || formatCurrentSystemTime12h(new Date());
    if (parseTimeToMinutes(retDisplay) === null) {
      showToast('error', 'Please enter a valid Return / In Time (e.g., 05:18 PM).', 'Invalid Return Time');
      return false;
    }

    const outMins = parseTimeToMinutes(target.departureTime);
    const expectedMins = parseTimeToMinutes(target.expectedReturnTime);
    const actualMins = parseTimeToMinutes(retDisplay);

    const movementDurationMinutes =
      outMins !== null && actualMins !== null
        ? Math.max(1, actualMins >= outMins ? actualMins - outMins : 1440 - outMins + actualMins)
        : 60;
    const overdueMinutes =
      expectedMins !== null && actualMins !== null && actualMins > expectedMins
        ? actualMins - expectedMins
        : 0;

    const actorName = actorOverride?.name || target.employeeName;
    const actorId = actorOverride?.employeeId || target.employeeId;
    const ts = new Date().toLocaleString();
    const stopIso = new Date().toISOString();
    const gpsRequired = isGpsRequiredForPurpose(target.purpose);
    const passBranchId = target.branchId || target.sourceBranchId || target.employeeBranchId;
    const actEntries: GatePassActivityEntry[] = [];
    if (gpsRequired && target.gpsTrackingStatus === 'Active') {
      actEntries.push({
        id: `GP-ACT-${Date.now()}-GPSSTOP`,
        gatePassId: target.id,
        employeeId: target.employeeId,
        branchId: passBranchId,
        action: 'GPS Tracking Stopped',
        eventCode: 'GPS_TRACKING_STOPPED',
        user: actorName,
        performedBy: actorId,
        performedByRole: activeRole,
        userEmployeeId: actorId,
        timestamp: ts,
        details: `Live GPS tracking stopped at ${retDisplay}.`,
      });
    }
    actEntries.push({
      id: `GP-ACT-${Date.now()}-RET`,
      gatePassId: target.id,
      employeeId: target.employeeId,
      branchId: passBranchId,
      action: 'Return Confirmed',
      eventCode: 'GATE_PASS_RETURN_CONFIRMED',
      user: actorName,
      performedBy: actorId,
      performedByRole: activeRole,
      userEmployeeId: actorId,
      timestamp: ts,
      details: `Returned at ${retDisplay} — pending Super Admin verification (Original Out: ${target.departureTime}, Expected: ${target.expectedReturnTime}, Duration: ${movementDurationMinutes}m)`,
    });

    // Preserve departureTime and expectedReturnTime intact — store actualReturnTime separately, stop GPS, and await Super Admin verification
    setStaffMovements((prev) =>
      prev.map((m) =>
        m.id === id
          ? {
              ...m,
              status: 'Return Confirmed',
              actualReturnTime: retDisplay,
              returnConfirmedBy: actorId,
              returnConfirmedByName: actorName,
              returnConfirmedAt: ts,
              returnVerificationStatus: 'PENDING',
              gpsTrackingStatus: gpsRequired ? 'Stopped' : 'Disabled',
              trackingStoppedAt: gpsRequired ? stopIso : m.trackingStoppedAt,
              returnLatitude: gpsRequired ? m.returnLatitude ?? m.lastLatitude : m.returnLatitude,
              returnLongitude: gpsRequired ? m.returnLongitude ?? m.lastLongitude : m.returnLongitude,
              returnAccuracy: gpsRequired ? m.returnAccuracy ?? m.lastAccuracy : m.returnAccuracy,
              movementDurationMinutes,
              overdueMinutes,
              activityLog: [...(m.activityLog || []), ...actEntries],
            }
          : m
      )
    );

    emitHrmsNotification({
      dedupeKey: `gatepass-return-pending-sa:${target.id}`,
      category: 'Approval',
      title: 'Gate Pass Return Pending Verification',
      message: `${actorName} confirmed return for Gate Pass ${target.passNumber} at ${retDisplay} — pending Super Admin verification.`,
      recipientUserIds: target.approverEmployeeId ? [target.approverEmployeeId] : undefined,
      recipientRoles: ['super_admin'],
      requiredModule: 'staff_movement',
      requiredAction: 'manage',
      subjectEmployeeId: target.employeeId,
      targetModule: 'staff_movement',
      severity: 'info',
    });

    const tlEvent: AttendanceTimelineEvent = {
      id: `TL-${Date.now()}-MRET`,
      timestamp: retDisplay,
      type: 'movement_return',
      title: overdueMinutes > 0 ? `Gate Pass Returned (Overdue ${overdueMinutes}m)` : 'Gate Pass Returned',
      details: `${target.passNumber} · Duration: ${movementDurationMinutes} mins`,
      actor: target.employeeName,
    };

    setAttendance((prev) =>
      prev.map((a) => {
        if (a.employeeId === target.employeeId && a.date === dateStr) {
          return {
            ...a,
            linkedMovementIds: Array.from(new Set([...(a.linkedMovementIds || []), target.id])),
            timeline: [...(a.timeline || []), tlEvent],
          };
        }
        return a;
      })
    );

    logTimeAttendanceAudit({
      action: 'Movement Return',
      employeeId: target.employeeId,
      employeeName: target.employeeName,
      previousValue: `${target.status} (${target.passNumber})`,
      newValue: `Returned ${retDisplay} (${movementDurationMinutes}m${overdueMinutes > 0 ? `, Overdue ${overdueMinutes}m` : ''})`,
      reason: `Destination: ${target.destination}`,
    });

    logWorkActivity({
      employeeId: target.employeeId,
      eventType: 'Gate Pass Returned',
      title: `Gate Pass Returned (${target.passNumber})`,
      details: `Actual Return: ${retDisplay} · Out: ${target.departureTime} · Expected: ${target.expectedReturnTime}`,
    });

    if (overdueMinutes > 0) {
      addTimeAttendanceNotification({
        recipientRole: 'hr',
        employeeId: target.employeeId,
        title: 'Overdue Gate Pass Return',
        message: `${target.employeeName} returned ${overdueMinutes} mins past expected return (${target.expectedReturnTime}).`,
        category: 'movement',
        targetModule: 'staff_movement',
      });
    }

    showToast(
      overdueMinutes > 0 ? 'warning' : 'success',
      `${target.employeeName} marked RETURNED at ${retDisplay} (${movementDurationMinutes} mins${overdueMinutes > 0 ? `, Overdue ${overdueMinutes}m` : ''}).`,
      'Movement Returned'
    );
    return true;
  };

  const uploadGatePassProof = (id: string, proofPhoto: GatePassProofPhoto): boolean => {
    const target = staffMovements.find((m) => m.id === id);
    if (!target) return false;
    if (!proofPhoto.dataUrl || !proofPhoto.fileName) {
      showToast('error', 'Failed to read proof image. Please select a valid image file.', 'Upload Failed');
      return false;
    }

    const ts = new Date().toLocaleString();
    const stampedProof: GatePassProofPhoto = {
      ...proofPhoto,
      gatePassId: target.id,
      uploadedAt: proofPhoto.uploadedAt || ts,
    };

    const actEntry: GatePassActivityEntry = {
      id: `GP-ACT-${Date.now()}-PROOF`,
      gatePassId: target.id,
      employeeId: target.employeeId,
      action: 'Gate Pass Proof Uploaded',
      user: stampedProof.uploadedBy,
      userEmployeeId: stampedProof.uploadedByEmployeeId,
      timestamp: ts,
      details: `Manual Gate Pass photo attached: ${stampedProof.fileName}`,
    };

    setStaffMovements((prev) =>
      prev.map((m) =>
        m.id === id
          ? {
              ...m,
              proofPhoto: stampedProof,
              activityLog: [...(m.activityLog || []), actEntry],
            }
          : m
      )
    );

    logTimeAttendanceAudit({
      action: 'Gate Pass Proof Uploaded',
      employeeId: target.employeeId,
      employeeName: target.employeeName,
      previousValue: target.proofPhoto ? target.proofPhoto.fileName : 'No Proof',
      newValue: stampedProof.fileName,
      reason: `Uploaded by ${stampedProof.uploadedBy} for ${target.passNumber}`,
    });

    logWorkActivity({
      employeeId: target.employeeId,
      eventType: 'Gate Pass Proof Uploaded',
      title: `Gate Pass Proof Uploaded (${target.passNumber})`,
      details: `${stampedProof.fileName} uploaded by ${stampedProof.uploadedBy}`,
    });

    showToast('success', `Proof photo "${stampedProof.fileName}" attached to Gate Pass ${target.passNumber}.`, 'Proof Uploaded');
    return true;
  };

  const updateGatePassItems = (
    id: string,
    items: GatePassItem[],
    actorOverride?: { employeeId?: string; name?: string }
  ): boolean => {
    const target = staffMovements.find((m) => m.id === id);
    if (!target) return false;

    const actorEmpId = actorOverride?.employeeId || target.employeeId;
    const actorName = actorOverride?.name || target.employeeName;
    const ts = new Date().toLocaleString();
    const dateStr = target.date || new Date().toISOString().split('T')[0];

    const prevToolIds = new Set(
      (target.itemsTaken || []).map((it) => it.toolId).filter((tid): tid is string => Boolean(tid))
    );
    const prevPhotoMap = new Map(
      (target.itemsTaken || []).map((it) => [it.id, it.outPhoto?.dataUrl || ''])
    );

    // Validate all canonical tool references before committing
    for (let i = 0; i < items.length; i += 1) {
      const it = items[i];
      if (!it.itemName.trim()) {
        showToast('error', `Item #${i + 1}: Item Name is required.`, 'Validation Error');
        return false;
      }
      if (!Number.isFinite(it.quantity) || it.quantity <= 0) {
        showToast('error', `Item #${i + 1}: Quantity must be greater than 0.`, 'Invalid Quantity');
        return false;
      }
      if (it.toolId) {
        const canonical = electricalTools.find((t) => t.id === it.toolId);
        if (!canonical) {
          showToast('error', `Tool ${it.toolId} does not exist in Tool Master.`, 'Invalid Tool');
          return false;
        }
        const alreadyOnThisPass = prevToolIds.has(canonical.id) || canonical.activeGatePassId === target.id;
        if (!alreadyOnThisPass && canonical.status !== 'Available') {
          showToast(
            'error',
            `${canonical.name} (${canonical.id}) is currently "${canonical.status}" and unavailable.`,
            'Tool Unavailable'
          );
          return false;
        }
      }
    }

    const newActEntries: GatePassActivityEntry[] = [];
    const cleanItems: GatePassItem[] = items.map((item, idx) => {
      const canonical = item.toolId ? electricalTools.find((t) => t.id === item.toolId) : undefined;
      const stampedOutPhoto: GatePassToolPhoto | undefined = item.outPhoto
        ? {
            ...item.outPhoto,
            gatePassId: target.id,
            employeeId: target.employeeId,
            toolId: canonical?.id || item.toolId,
            action: 'OUT',
            uploadedBy: item.outPhoto.uploadedBy || actorName,
            uploadedByEmployeeId: item.outPhoto.uploadedByEmployeeId || actorEmpId,
            uploadedAt: item.outPhoto.uploadedAt || ts,
          }
        : undefined;

      const isNewTool = Boolean(canonical?.id && !prevToolIds.has(canonical.id));
      if (isNewTool && canonical) {
        newActEntries.push({
          id: `GP-ACT-${Date.now()}-TOOLADD-${idx}`,
          gatePassId: target.id,
          employeeId: target.employeeId,
          toolId: canonical.id,
          action: 'Tool Added',
          user: actorName,
          performedBy: actorEmpId,
          userEmployeeId: actorEmpId,
          timestamp: ts,
          details: `${canonical.name} [${canonical.id}] added (Qty: ${item.quantity}, Out Condition: ${item.condition})`,
        });
      }

      if (stampedOutPhoto && prevPhotoMap.get(item.id) !== stampedOutPhoto.dataUrl) {
        newActEntries.push({
          id: `GP-ACT-${Date.now()}-OUTPHOTO-${idx}`,
          gatePassId: target.id,
          employeeId: target.employeeId,
          toolId: canonical?.id || item.toolId,
          action: 'Out Photo Uploaded',
          user: stampedOutPhoto.uploadedBy,
          performedBy: stampedOutPhoto.uploadedByEmployeeId || actorEmpId,
          userEmployeeId: stampedOutPhoto.uploadedByEmployeeId || actorEmpId,
          timestamp: stampedOutPhoto.uploadedAt,
          details: `Outgoing photo uploaded for ${canonical?.name || item.itemName}${canonical?.id ? ` [${canonical.id}]` : ''}: ${stampedOutPhoto.fileName}`,
        });
      }

      return {
        ...item,
        toolId: canonical?.id || item.toolId,
        toolAssetCode: canonical?.assetCode || item.toolAssetCode,
        toolCategory: canonical?.category || item.toolCategory,
        toolLocation: canonical?.currentLocation || item.toolLocation,
        itemName: canonical ? canonical.name : item.itemName.trim(),
        quantity: Math.max(1, Number(item.quantity) || 1),
        condition: item.condition || 'Good',
        outPhoto: stampedOutPhoto,
      };
    });

    if (newActEntries.length === 0) {
      newActEntries.push({
        id: `GP-ACT-${Date.now()}-ITEMS`,
        gatePassId: target.id,
        employeeId: target.employeeId,
        action: 'Item Updated',
        user: actorName,
        performedBy: actorEmpId,
        userEmployeeId: actorEmpId,
        timestamp: ts,
        details: `Updated items list (${cleanItems.length} item${cleanItems.length === 1 ? '' : 's'}).`,
      });
    }

    setStaffMovements((prev) =>
      prev.map((m) =>
        m.id === id
          ? {
              ...m,
              itemsTaken: cleanItems,
              outsideToolsAttached: cleanItems.map((i) => `${i.itemName} x${i.quantity}`),
              activityLog: [...(m.activityLog || []), ...newActEntries],
            }
          : m
      )
    );

    const nextToolIds = new Set(
      cleanItems.map((it) => it.toolId).filter((tid): tid is string => Boolean(tid))
    );
    const isPassOut = target.status === 'Out' || target.status === 'Out of Office' || target.status === 'Overdue';
    const isPassApproved = target.status === 'Approved';

    if (isPassOut || isPassApproved) {
      const targetToolStatus: ElectricalTool['status'] = isPassOut ? 'Outside Transit' : 'Issued';
      setElectricalTools((prev) =>
        prev.map((tool) => {
          if (nextToolIds.has(tool.id)) {
            return {
              ...tool,
              status: targetToolStatus,
              assignedTo: target.employeeName,
              assignedEmployeeId: target.employeeId,
              assignedDate: dateStr,
              activeGatePassId: target.id,
            };
          }
          if (prevToolIds.has(tool.id) && tool.activeGatePassId === target.id) {
            return {
              ...tool,
              status: 'Available',
              assignedTo: undefined,
              assignedEmployeeId: undefined,
              activeGatePassId: undefined,
            };
          }
          return tool;
        })
      );
    }

    logTimeAttendanceAudit({
      action: cleanItems.length > (target.itemsTaken?.length || 0) ? 'Gate Pass Item Added' : 'Gate Pass Item Updated',
      employeeId: target.employeeId,
      employeeName: target.employeeName,
      previousValue: `${target.itemsTaken?.length || 0} item(s)`,
      newValue: `${cleanItems.length} item(s)`,
      reason: `Updated on ${target.passNumber} by ${actorName} (${actorEmpId})`,
    });

    showToast('success', `Tools / items saved on Gate Pass ${target.passNumber}.`, 'Tools Updated');
    return true;
  };

  const reassignGatePassApprover = (
    id: string,
    approverEmployeeId: string,
    actorOverride?: { employeeId?: string; name?: string }
  ): boolean => {
    const isSuperAdminAuthorized =
      resolveRbacRoleKey(activeRole) === 'super_admin' &&
      checkRolePermission(rolePermissions, activeRole, 'staff_movement', 'manage');
    if (!isSuperAdminAuthorized) {
      showToast(
        'error',
        'Access Denied: Only Super Administrator can reassign Gate Pass approvers.',
        'Unauthorized Action'
      );
      return false;
    }
    const target = staffMovements.find((m) => m.id === id);
    const newApprover = employees.find((e) => e.id === approverEmployeeId);
    if (!target || !newApprover) return false;
    const isApproverSuperAdmin =
      newApprover.hrmsRole === 'super_admin' ||
      newApprover.hrmsRole === 'managing_director' ||
      newApprover.id === 'EMP-1001';
    if (!isApproverSuperAdmin) {
      showToast(
        'error',
        'Only Super Administrator can be assigned as a Gate Pass approver.',
        'Invalid Approver'
      );
      return false;
    }
    const actorName = actorOverride?.name || getActorDisplayName();
    const ts = new Date().toLocaleString();
    const passBranchId = target.branchId || target.sourceBranchId || target.employeeBranchId;
    const actEntry: GatePassActivityEntry = {
      id: `GP-ACT-${Date.now()}-APPR`,
      gatePassId: target.id,
      employeeId: target.employeeId,
      branchId: passBranchId,
      action: 'Approver Changed',
      user: actorName,
      performedBy: actorOverride?.employeeId,
      performedByRole: activeRole,
      userEmployeeId: actorOverride?.employeeId,
      timestamp: ts,
      details: `Approver changed from ${target.approverName || 'Unassigned'} to ${newApprover.fullName} (${newApprover.id})`,
    };
    setStaffMovements((prev) =>
      prev.map((m) =>
        m.id === id
          ? {
              ...m,
              approverEmployeeId: newApprover.id,
              approverName: newApprover.fullName,
              approverRole: newApprover.designation,
              activityLog: [...(m.activityLog || []), actEntry],
            }
          : m
      )
    );
    logTimeAttendanceAudit({
      action: 'Gate Pass Approver Changed',
      employeeId: target.employeeId,
      employeeName: target.employeeName,
      previousValue: target.approverName || 'Unassigned',
      newValue: `${newApprover.fullName} (${newApprover.id})`,
      reason: `Reassigned on ${target.passNumber}`,
    });
    showToast('info', `Gate Pass ${target.passNumber} reassigned to ${newApprover.fullName}.`, 'Approver Updated');
    return true;
  };

  // Manager / Admin Return Verification — STRICTLY BLOCKED under Super Admin-only verification policy
  const verifyGatePassByAdmin = (_payload: {
    gatePassId: string;
    status: 'Verified' | 'Verification Issue';
    remarks?: string;
    actor: { employeeId?: string; name: string; role?: UserRole };
  }): { success: boolean; error?: string } => {
    const err =
      'Access Denied: Managers cannot verify Gate Pass returns. Only Super Administrator can verify returns and complete Gate Passes.';
    showToast('error', err, 'Super Admin Verification Required');
    return { success: false, error: err };
  };

  // Super Admin Return Verification (ONLY authorized role to verify return & complete Gate Pass)
  const verifyGatePassBySuperAdmin = (payload: {
    gatePassId: string;
    status: 'Verified' | 'Verification Issue';
    remarks?: string;
    actor: { employeeId?: string; name: string; role?: UserRole };
  }): { success: boolean; error?: string } => {
    const target = staffMovements.find((m) => m.id === payload.gatePassId);
    if (!target) return { success: false, error: 'Gate Pass record not found.' };

    const isSuperAdminSession =
      resolveRbacRoleKey(activeRole) === 'super_admin' &&
      checkRolePermission(rolePermissions, activeRole, 'staff_movement', 'manage');
    const isPayloadRoleSuperAdmin =
      !payload.actor.role ||
      payload.actor.role === 'super_admin' ||
      payload.actor.role === 'managing_director';

    if (!isSuperAdminSession || !isPayloadRoleSuperAdmin) {
      const err = 'Access Denied: Only Super Administrator can verify Gate Pass returns.';
      showToast('error', err, 'Access Denied');
      return { success: false, error: err };
    }

    if (payload.actor.employeeId && payload.actor.employeeId === target.employeeId) {
      const err = 'You cannot verify return on your own Gate Pass.';
      showToast('error', err, 'Self-Verification Blocked');
      return { success: false, error: err };
    }

    const hasReturnRecord = Boolean(
      target.returnConfirmedBy ||
        target.status === 'Return Confirmed' ||
        target.status === 'Verification Required' ||
        target.status === 'Verified' ||
        target.status === 'Returned' ||
        target.status === 'Completed' ||
        target.status === 'Item Discrepancy' ||
        target.status === 'Returned - Damaged' ||
        target.status === 'Returned - Verification Required'
    );
    if (!hasReturnRecord) {
      const err = 'Employee must confirm their return before Super Admin verification.';
      showToast('error', err, 'Return Not Confirmed');
      return { success: false, error: err };
    }
    if (payload.status === 'Verified' && target.verificationStatus === 'Verified') {
      const err = 'Super Admin verification is already completed for this Gate Pass.';
      showToast('info', err, 'Already Verified');
      return { success: false, error: err };
    }
    const cleanRemarks = (payload.remarks || '').trim();
    if (payload.status === 'Verification Issue' && !cleanRemarks) {
      const err = 'Verification remarks are required when raising a Verification Issue.';
      showToast('error', err, 'Remarks Required');
      return { success: false, error: err };
    }

    const ts = new Date().toLocaleString();
    const actorEmpId = payload.actor.employeeId || 'EMP-1001';
    const actorName = payload.actor.name || getActorDisplayName();
    const passBranchId = target.branchId || target.sourceBranchId || target.employeeBranchId;
    const actAction: GatePassActivityEntry['action'] =
      payload.status === 'Verified' ? 'Super Admin Verified Return' : 'Verification Issue Raised';

    const hasUnresolvedDiscrepancy = Boolean(
      target.hasDiscrepancy ||
        target.status === 'Item Discrepancy' ||
        target.status === 'Returned - Damaged'
    );

    const shouldComplete =
      payload.status === 'Verified' &&
      !hasUnresolvedDiscrepancy &&
      (target.status === 'Return Confirmed' ||
        target.status === 'Verified' ||
        target.status === 'Returned - Verification Required' ||
        target.status === 'Verification Required' ||
        target.status === 'Returned');

    let nextStatus: StaffMovementPass['status'] = target.status;
    if (payload.status === 'Verification Issue') {
      if (target.status !== 'Item Discrepancy' && target.status !== 'Returned - Damaged') {
        nextStatus = 'Verification Required';
      }
    } else if (shouldComplete) {
      nextStatus = 'Completed';
    }

    const nextCanonicalVerification: StaffMovementPass['returnVerificationStatus'] =
      payload.status === 'Verification Issue' || hasUnresolvedDiscrepancy
        ? 'VERIFICATION_REQUIRED'
        : 'VERIFIED';

    const newEntries: GatePassActivityEntry[] = [
      {
        id: `GP-ACT-${Date.now()}-SAVER`,
        gatePassId: target.id,
        employeeId: target.employeeId,
        branchId: passBranchId,
        action: actAction,
        eventCode:
          payload.status === 'Verified'
            ? 'GATE_PASS_VERIFIED'
            : 'SUPER_ADMIN_VERIFICATION_ISSUE',
        user: actorName,
        performedBy: actorEmpId,
        performedByRole: activeRole,
        userEmployeeId: actorEmpId,
        timestamp: ts,
        remarks: cleanRemarks || undefined,
        details: `Super Admin (${actorName} · ${actorEmpId}) marked Gate Pass ${payload.status}${cleanRemarks ? ` · Remarks: ${cleanRemarks}` : ''}`,
      },
    ];

    if (shouldComplete) {
      newEntries.push({
        id: `GP-ACT-${Date.now()}-COMP`,
        gatePassId: target.id,
        employeeId: target.employeeId,
        branchId: passBranchId,
        action: 'Gate Pass Completed',
        eventCode: 'GATE_PASS_COMPLETED',
        user: actorName,
        performedBy: actorEmpId,
        performedByRole: activeRole,
        userEmployeeId: actorEmpId,
        timestamp: ts,
        remarks: cleanRemarks || undefined,
        details: `Gate Pass return verified by Super Admin (${actorName} · ${actorEmpId}) and closed as Completed.`,
      });
    }

    setStaffMovements((prev) =>
      prev.map((m) =>
        m.id === target.id
          ? {
              ...m,
              status: nextStatus,
              gpsTrackingStatus:
                isGpsRequiredForPurpose(m.purpose) && payload.status === 'Verified'
                  ? 'Completed'
                  : m.gpsTrackingStatus,
              verifiedBy: actorEmpId,
              verifiedByName: actorName,
              verifiedAt: ts,
              verificationStatus: payload.status,
              verificationRemarks: cleanRemarks || undefined,
              returnVerificationStatus: nextCanonicalVerification,
              returnVerifiedBy: actorName,
              returnVerifiedByEmployeeId: actorEmpId,
              returnVerifiedAt: ts,
              returnVerificationRemarks: cleanRemarks || m.returnVerificationRemarks,
              verificationIssue:
                payload.status === 'Verification Issue' ? cleanRemarks : m.verificationIssue,
              verificationIssueResolved:
                payload.status === 'Verification Issue' ? false : m.verificationIssueResolved,
              activityLog: [...(m.activityLog || []), ...newEntries],
            }
          : m
      )
    );

    const auditAction =
      payload.status === 'Verified' ? 'Super Admin Verified' : 'Verification Issue Raised';

    logTimeAttendanceAudit({
      action: auditAction,
      employeeId: target.employeeId,
      employeeName: target.employeeName,
      previousValue: `${target.status} / Super Admin: ${target.verificationStatus || 'Pending'}`,
      newValue: `${nextStatus} / Super Admin: ${payload.status}`,
      reason: cleanRemarks || `Verified by Super Admin ${actorName} (${actorEmpId}) on ${target.passNumber}`,
    });

    logWorkActivity({
      employeeId: target.employeeId,
      eventType: auditAction,
      title: `Gate Pass ${actAction} (${target.passNumber})`,
      details: `Super Admin ${actorName} (${actorEmpId}) · Status: ${payload.status} · Pass Status: ${nextStatus}${cleanRemarks ? ` · ${cleanRemarks}` : ''}`,
    });

    const verifyRecipients = Array.from(
      new Set([target.employeeId, ...(target.createdByEmployeeId ? [target.createdByEmployeeId] : [])])
    );

    emitHrmsNotification({
      dedupeKey: `gatepass-sa-verify:${target.id}:${payload.status}:${Date.now()}`,
      category: 'Approval',
      title: shouldComplete
        ? 'Gate Pass Completed'
        : `Gate Pass ${payload.status} by Super Admin`,
      message: shouldComplete
        ? `Gate Pass ${target.passNumber} for ${target.employeeName} was verified by Super Administrator (${actorName}) and marked Completed.`
        : `${target.passNumber} was marked "${payload.status}" by Super Administrator (${actorName})${cleanRemarks ? `: ${cleanRemarks}` : '.'}`,
      recipientUserIds: verifyRecipients,
      requiredModule: 'staff_movement',
      subjectEmployeeId: target.employeeId,
      targetModule: 'staff_movement',
      severity: payload.status === 'Verification Issue' ? 'warning' : 'success',
    });

    showToast(
      payload.status === 'Verification Issue' ? 'warning' : 'success',
      `Super Admin marked ${target.passNumber} as ${payload.status}${shouldComplete ? ' (Gate Pass Completed)' : ''}.`,
      shouldComplete ? 'Gate Pass Completed' : 'Super Admin Verification'
    );
    return { success: true };
  };

  // HR Return Verification — STRICTLY BLOCKED under Super Admin-only verification policy
  const verifyGatePassByHR = (_payload: {
    gatePassId: string;
    status: 'Verified' | 'Verification Issue';
    remarks?: string;
    actor: { employeeId?: string; name: string; role?: UserRole };
  }): { success: boolean; error?: string } => {
    const err =
      'Access Denied: HR cannot verify Gate Pass returns. Only Super Administrator can verify returns and complete Gate Passes.';
    showToast('error', err, 'Super Admin Verification Required');
    return { success: false, error: err };
  };

  // Resolve Discrepancy / Verification Issue — STRICTLY SUPER ADMIN ONLY
  const resolveGatePassVerificationIssue = (payload: {
    gatePassId: string;
    resolutionRemarks: string;
    completePass?: boolean;
    actor: { employeeId?: string; name: string; role?: UserRole };
  }): { success: boolean; error?: string } => {
    const target = staffMovements.find((m) => m.id === payload.gatePassId);
    if (!target) return { success: false, error: 'Gate Pass record not found.' };

    const isSuperAdminSession =
      resolveRbacRoleKey(activeRole) === 'super_admin' &&
      checkRolePermission(rolePermissions, activeRole, 'staff_movement', 'manage');
    const isPayloadRoleSuperAdmin =
      !payload.actor.role ||
      payload.actor.role === 'super_admin' ||
      payload.actor.role === 'managing_director';

    if (!isSuperAdminSession || !isPayloadRoleSuperAdmin) {
      const err = 'Access Denied: Only Super Administrator can resolve Gate Pass verification issues.';
      showToast('error', err, 'Access Denied');
      return { success: false, error: err };
    }
    if (payload.actor.employeeId && payload.actor.employeeId === target.employeeId) {
      const err = 'You cannot resolve verification issues on your own Gate Pass.';
      showToast('error', err, 'Self-Action Blocked');
      return { success: false, error: err };
    }

    const cleanResolution = (payload.resolutionRemarks || '').trim();
    if (!cleanResolution) {
      const err = 'Resolution remarks are required to resolve a discrepancy or verification issue.';
      showToast('error', err, 'Resolution Remarks Required');
      return { success: false, error: err };
    }

    const ts = new Date().toLocaleString();
    const actorEmpId = payload.actor.employeeId || 'EMP-1001';
    const actorName = payload.actor.name || getActorDisplayName();
    const passBranchId = target.branchId || target.sourceBranchId || target.employeeBranchId;
    const willComplete = Boolean(payload.completePass);
    const nextStatus: StaffMovementPass['status'] = willComplete ? 'Completed' : 'Verified';

    const newEntries: GatePassActivityEntry[] = [
      {
        id: `GP-ACT-${Date.now()}-RES`,
        gatePassId: target.id,
        employeeId: target.employeeId,
        branchId: passBranchId,
        action: 'Verification Issue Resolved',
        eventCode: 'VERIFICATION_ISSUE_RESOLVED',
        user: actorName,
        performedBy: actorEmpId,
        performedByRole: activeRole,
        userEmployeeId: actorEmpId,
        timestamp: ts,
        remarks: cleanResolution,
        details: `Super Admin (${actorName} · ${actorEmpId}) resolved discrepancy / verification issue · Resolution: ${cleanResolution}`,
      },
    ];

    if (willComplete) {
      newEntries.push({
        id: `GP-ACT-${Date.now()}-RESCOMP`,
        gatePassId: target.id,
        employeeId: target.employeeId,
        branchId: passBranchId,
        action: 'Gate Pass Completed',
        eventCode: 'GATE_PASS_COMPLETED',
        user: actorName,
        performedBy: actorEmpId,
        performedByRole: activeRole,
        userEmployeeId: actorEmpId,
        timestamp: ts,
        remarks: cleanResolution,
        details: `Gate Pass completed by Super Admin (${actorName} · ${actorEmpId}) after issue resolution.`,
      });
    }

    setStaffMovements((prev) =>
      prev.map((m) =>
        m.id === target.id
          ? {
              ...m,
              status: nextStatus,
              gpsTrackingStatus: isGpsRequiredForPurpose(m.purpose)
                ? 'Completed'
                : m.gpsTrackingStatus,
              hasDiscrepancy: false,
              returnVerificationStatus: 'VERIFIED',
              returnVerifiedBy: actorName,
              returnVerifiedByEmployeeId: actorEmpId,
              returnVerifiedAt: ts,
              returnVerificationRemarks: cleanResolution,
              verificationIssueResolved: true,
              verificationResolvedBy: actorEmpId,
              verificationResolvedByName: actorName,
              verificationResolvedAt: ts,
              verificationResolutionRemarks: cleanResolution,
              verifiedBy: actorEmpId,
              verifiedByName: actorName,
              verifiedAt: ts,
              verificationStatus: 'Verified' as const,
              verificationRemarks: cleanResolution,
              activityLog: [...(m.activityLog || []), ...newEntries],
            }
          : m
      )
    );

    logTimeAttendanceAudit({
      action: 'Verification Issue Resolved',
      employeeId: target.employeeId,
      employeeName: target.employeeName,
      previousValue: target.status,
      newValue: nextStatus,
      reason: `Super Admin ${actorName} (${actorEmpId}): ${cleanResolution}`,
    });

    logWorkActivity({
      employeeId: target.employeeId,
      eventType: 'Verification Issue Resolved',
      title: `Gate Pass Verification Issue Resolved (${target.passNumber})`,
      details: `Super Admin ${actorName} (${actorEmpId}) · Status: ${nextStatus} · Resolution: ${cleanResolution}`,
    });

    const resolveRecipients = Array.from(
      new Set([target.employeeId, ...(target.createdByEmployeeId ? [target.createdByEmployeeId] : [])])
    );

    emitHrmsNotification({
      dedupeKey: `gatepass-issue-resolved:${target.id}:${Date.now()}`,
      category: 'Approval',
      title: willComplete ? 'Gate Pass Completed' : `Gate Pass Issue Resolved (${nextStatus})`,
      message: `${target.passNumber} discrepancy/verification issue resolved by Super Administrator (${actorName}): ${cleanResolution}`,
      recipientUserIds: resolveRecipients,
      requiredModule: 'staff_movement',
      subjectEmployeeId: target.employeeId,
      targetModule: 'staff_movement',
      severity: 'success',
    });

    showToast(
      'success',
      `Issue resolved on ${target.passNumber}. Status updated to ${nextStatus}.`,
      willComplete ? 'Gate Pass Completed' : 'Verification Issue Resolved'
    );
    return { success: true };
  };

  // Shifts, Holidays & Kiosk Actions
  const createShift = (shiftData: Omit<ShiftDefinition, 'id'>) => {
    const newShift: ShiftDefinition = {
      ...shiftData,
      id: `SHIFT-${Date.now().toString().slice(-4)}`,
    };
    setShifts((prev) => [newShift, ...prev]);
    logTimeAttendanceAudit({
      action: 'Shift Assignment',
      employeeId: '',
      employeeName: newShift.name,
      previousValue: 'New Shift',
      newValue: `${newShift.startTime} - ${newShift.endTime} (${newShift.weeklyOffRule})`,
      reason: `Created shift ${newShift.code}`,
    });
    showToast('success', `Shift "${newShift.name}" created.`, 'Shift Added');
    return newShift;
  };

  const updateShift = (id: string, updates: Partial<ShiftDefinition>) => {
    setShifts((prev) => prev.map((s) => (s.id === id ? { ...s, ...updates } : s)));
    showToast('success', 'Shift rules updated. Future punches will apply updated timings.', 'Shift Updated');
  };

  const assignShift = (params: {
    scope: ShiftAssignmentHistory['assignmentScope'];
    targetValue: string;
    shiftId: string;
    effectiveFrom: string;
    remarks?: string;
  }) => {
    const shift = shifts.find((s) => s.id === params.shiftId);
    if (!shift) return;

    const matchedEmployees = employees.filter((e) => {
      if (params.scope === 'Individual') return e.id === params.targetValue;
      if (params.scope === 'Department') return e.department === params.targetValue;
      if (params.scope === 'Branch') return e.branch === params.targetValue;
      return e.employmentType === params.targetValue || params.targetValue === 'All';
    });

    if (matchedEmployees.length === 0) {
      showToast('warning', 'No employees matched the selected shift assignment scope.', 'No Targets');
      return;
    }

    const nowTs = new Date().toLocaleString('en-IN');
    const actor = getActorDisplayName();

    const newEntries: ShiftAssignmentHistory[] = matchedEmployees.map((emp) => {
      const prevShift = getApplicableShift(emp.id, params.effectiveFrom, employees, shifts, shiftAssignments);
      return {
        id: `SA-${Date.now()}-${emp.id}`,
        employeeId: emp.id,
        employeeName: emp.fullName,
        employeeCode: emp.employeeCode,
        assignmentScope: params.scope,
        previousShiftId: prevShift.id,
        previousShiftName: prevShift.name,
        newShiftId: shift.id,
        newShiftName: shift.name,
        effectiveFrom: params.effectiveFrom,
        assignedBy: actor,
        assignedAt: nowTs,
        remarks: params.remarks,
      };
    });

    setShiftAssignments((prev) => [...newEntries, ...prev]);

    logTimeAttendanceAudit({
      action: 'Shift Change',
      employeeId: matchedEmployees.length === 1 ? matchedEmployees[0].id : '',
      employeeName: matchedEmployees.length === 1 ? matchedEmployees[0].fullName : `${matchedEmployees.length} Employees (${params.scope}: ${params.targetValue})`,
      previousValue: params.scope,
      newValue: `${shift.name} (Effective ${params.effectiveFrom})`,
      reason: params.remarks || `Assigned via ${params.scope}`,
    });

    addTimeAttendanceNotification({
      recipientRole: 'employee',
      employeeId: matchedEmployees.length === 1 ? matchedEmployees[0].id : undefined,
      title: 'Work Shift Assigned',
      message: `Shift "${shift.name}" (${shift.startTime}–${shift.endTime}) effective from ${params.effectiveFrom}.`,
      category: 'shift',
      targetModule: 'shifts_holidays',
    });

    showToast(
      'success',
      `Shift "${shift.name}" assigned to ${matchedEmployees.length} employee(s) effective ${params.effectiveFrom}. Historical records preserved.`,
      'Shift Assigned'
    );
  };

  const createHoliday = (holidayData: Omit<HolidayItem, 'id'>) => {
    const newHol: HolidayItem = {
      ...holidayData,
      id: `HOL-${Date.now().toString().slice(-5)}`,
    };
    setHolidays((prev) => [...prev, newHol].sort((a, b) => a.date.localeCompare(b.date)));
    logTimeAttendanceAudit({
      action: 'Holiday Created',
      employeeId: '',
      employeeName: newHol.branch === 'all' ? 'All Branches' : newHol.branch.toUpperCase(),
      previousValue: 'Working Day',
      newValue: `${newHol.name} (${newHol.date})`,
      reason: `${newHol.holidayType}: ${newHol.description}`,
    });
    showToast('success', `Holiday "${newHol.name}" scheduled for ${newHol.date}.`, 'Holiday Added');
    return newHol;
  };

  const updateHoliday = (id: string, updates: Partial<HolidayItem>) => {
    const existing = holidays.find((h) => h.id === id);
    setHolidays((prev) =>
      prev
        .map((h) => (h.id === id ? { ...h, ...updates } : h))
        .sort((a, b) => a.date.localeCompare(b.date))
    );
    if (existing) {
      const nextName = updates.name ?? existing.name;
      const nextDate = updates.date ?? existing.date;
      const nextType = updates.holidayType ?? existing.holidayType;
      const nextBranch = updates.branch ?? existing.branch;
      logTimeAttendanceAudit({
        action: 'Holiday Updated',
        employeeId: '',
        employeeName: nextBranch === 'all' ? 'All Branches' : nextBranch.toUpperCase(),
        previousValue: `${existing.name} (${existing.date} · ${existing.holidayType})`,
        newValue: `${nextName} (${nextDate} · ${nextType})`,
        reason: updates.description || existing.description || 'Holiday details updated',
      });
    }
    showToast('success', 'Holiday details updated.', 'Holiday Updated');
  };

  const deleteHoliday = (id: string) => {
    const existing = holidays.find((h) => h.id === id);
    if (existing) {
      logTimeAttendanceAudit({
        action: 'Holiday Deleted',
        employeeId: '',
        employeeName: existing.branch === 'all' ? 'All Branches' : existing.branch.toUpperCase(),
        previousValue: `${existing.name} (${existing.date} · ${existing.holidayType})`,
        newValue: 'Removed from active calendar',
        reason: `Holiday ${existing.id} removed from active holiday schedule`,
      });
    }
    setHolidays((prev) => prev.filter((h) => h.id !== id));
    showToast('info', 'Holiday removed from calendar.', 'Holiday Removed');
  };

  const createCompanyEvent: HRMSContextType['createCompanyEvent'] = (eventData) => {
    const newEvent: CompanyCalendarEvent = {
      ...eventData,
      id: `EVT-${Date.now().toString().slice(-5)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
      eventType: 'Company Event',
      endDate: eventData.endDate || eventData.startDate,
      createdAt: new Date().toISOString(),
    };
    setCompanyEvents((prev) =>
      [...prev, newEvent].sort((a, b) => a.startDate.localeCompare(b.startDate))
    );
    logTimeAttendanceAudit({
      action: 'Company Event Created',
      employeeId: eventData.createdByEmployeeId || '',
      employeeName:
        newEvent.applicableBranch === 'all'
          ? 'All Branches'
          : newEvent.applicableBranch.toUpperCase(),
      previousValue: 'No Event',
      newValue: `${newEvent.name} (${newEvent.startDate}${newEvent.allDay ? ' · All Day' : ` · ${newEvent.startTime || ''}-${newEvent.endTime || ''}`})`,
      reason: newEvent.description || 'Company calendar event created',
    });
    showToast('success', `Company event "${newEvent.name}" added to calendar.`, 'Event Scheduled');
    return newEvent;
  };

  const deleteCompanyEvent: HRMSContextType['deleteCompanyEvent'] = (eventId) => {
    setCompanyEvents((prev) => prev.filter((ev) => ev.id !== eventId));
    showToast('info', 'Company event removed from calendar.', 'Event Removed');
  };

  const registerKioskDevice = (
    deviceData: Omit<KioskDevice, 'id' | 'lastHeartbeat' | 'registeredAt' | 'registeredBy'>
  ) => {
    const today = new Date().toISOString().split('T')[0];
    const newDevice: KioskDevice = {
      ...deviceData,
      id: `KIOSK-${Date.now().toString().slice(-4)}`,
      lastHeartbeat: `${today} ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`,
      registeredAt: today,
      registeredBy: getActorDisplayName(),
    };
    setKioskDevices((prev) => [newDevice, ...prev]);
    logTimeAttendanceAudit({
      action: 'Kiosk Security',
      employeeId: '',
      employeeName: newDevice.name,
      previousValue: 'Unregistered',
      newValue: `${newDevice.deviceCode} (${newDevice.status})`,
      reason: `Registered authorized terminal at ${newDevice.location}`,
    });
    showToast('success', `Kiosk device ${newDevice.deviceCode} authorized and online.`, 'Kiosk Registered');
    return newDevice;
  };

  const toggleKioskDeviceStatus = (deviceId: string) => {
    const dev = kioskDevices.find((d) => d.id === deviceId);
    if (!dev) return;
    const nextStatus = dev.status === 'Active' ? 'Disabled' : 'Active';
    setKioskDevices((prev) => prev.map((d) => (d.id === deviceId ? { ...d, status: nextStatus } : d)));
    logTimeAttendanceAudit({
      action: 'Kiosk Security',
      employeeId: '',
      employeeName: dev.name,
      previousValue: dev.status,
      newValue: nextStatus,
      reason: `Terminal ${dev.deviceCode} status changed by admin.`,
    });
    showToast(nextStatus === 'Active' ? 'success' : 'warning', `Kiosk "${dev.name}" is now ${nextStatus}.`, 'Device Status');
  };

  const updateKioskDeviceSettings = (deviceId: string, updates: Partial<KioskDevice>) => {
    setKioskDevices((prev) => prev.map((d) => (d.id === deviceId ? { ...d, ...updates } : d)));
    showToast('success', 'Kiosk verification rules updated.', 'Kiosk Updated');
  };

  const addHRDocumentType = (docType: Omit<HRDocumentType, 'id'>) => {
    const newType: HRDocumentType = {
      ...docType,
      id: `DOC-TYP-${String(hrDocumentTypes.length + 1).padStart(2, '0')}`,
    };
    setHrDocumentTypes((prev) => [...prev, newType]);
    showToast('success', `Document type "${newType.name}" added to statutory vault.`, 'Document Type Configured');
    return newType;
  };

  const uploadHRDocument = (docItem: Omit<HRDocumentItem, 'id' | 'uploadDate' | 'verified'>) => {
    const newItem: HRDocumentItem = {
      ...docItem,
      id: `DOC-ITEM-${Date.now()}`,
      uploadDate: new Date().toISOString().split('T')[0],
      verified: false,
    };
    setHrDocuments((prev) => [newItem, ...prev]);
    showToast('success', `Document "${newItem.documentName}" uploaded to employee vault.`, 'Document Stored');
    return newItem;
  };

  const verifyHRDocument = (docItemId: string, verifiedBy: string) => {
    setHrDocuments((prev) =>
      prev.map((doc) =>
        doc.id === docItemId
          ? {
              ...doc,
              verified: true,
              verifiedBy,
              verifiedDate: new Date().toISOString().split('T')[0],
            }
          : doc
      )
    );
    showToast('success', 'Document verified and digitally stamped by HR.', 'Verification Approved');
  };

  const updateEmployeeBankDetails: HRMSContextType['updateEmployeeBankDetails'] = (
    employeeId,
    updates,
    actorName
  ) => {
    const today = new Date().toISOString().split('T')[0];
    const actor = actorName || activeRole;
    setEmployees((prev) =>
      prev.map((emp) => {
        if (emp.id !== employeeId) return emp;
        const nextVerification = updates.bankVerificationStatus ?? emp.bankVerificationStatus ?? 'Pending';
        const nextMethod = updates.salaryPaymentMethod ?? emp.salaryPaymentMethod ?? 'Bank Transfer';
        return {
          ...emp,
          salaryPaymentMethod: nextMethod,
          bankName: updates.bankName !== undefined ? updates.bankName.trim() : emp.bankName,
          accountHolderName:
            updates.accountHolderName !== undefined
              ? updates.accountHolderName.trim()
              : emp.accountHolderName || emp.fullName,
          accountNumber:
            updates.accountNumber !== undefined ? updates.accountNumber.trim() : emp.accountNumber,
          ifscCode:
            updates.ifscCode !== undefined ? updates.ifscCode.trim().toUpperCase() : emp.ifscCode,
          bankBranch:
            updates.bankBranch !== undefined ? updates.bankBranch.trim() : emp.bankBranch,
          accountType: updates.accountType ?? emp.accountType ?? 'Salary Account',
          paymentMode:
            updates.paymentMode ??
            (nextMethod === 'Cheque' ? 'Cheque' : nextMethod === 'Cash' ? 'Other' : emp.paymentMode ?? 'NEFT'),
          chequeBankName:
            updates.chequeBankName !== undefined ? updates.chequeBankName.trim() : emp.chequeBankName,
          bankVerificationStatus: nextVerification,
          bankVerifiedBy:
            nextVerification === 'Verified' ? actor : updates.bankVerificationStatus ? undefined : emp.bankVerifiedBy,
          bankVerifiedAt:
            nextVerification === 'Verified' ? today : updates.bankVerificationStatus ? undefined : emp.bankVerifiedAt,
        };
      })
    );
    showToast('success', 'Employee bank & salary payment method updated in canonical Employee Master.', 'Payment Configuration Saved');
  };

  const updateCompanySalaryPolicy: HRMSContextType['updateCompanySalaryPolicy'] = async (updates) => {
    const merged: CompanySalaryPolicy = {
      ...companySalaryPolicy,
      ...updates,
    };
    if (getAccessToken()) {
      const res = await apiRequest<{ success?: boolean; policy?: CompanySalaryPolicy; error?: string }>(
        '/api/v1/salary-policy',
        {
          method: 'PUT',
          body: merged,
        }
      );
      if (!res.ok) {
        showToast('error', res.error || 'Failed to save company salary policy.', 'Policy Save Failed');
        return false;
      }
      if (res.data?.policy) {
        setCompanySalaryPolicyState({ ...DEFAULT_COMPANY_SALARY_POLICY, ...res.data.policy });
      } else {
        setCompanySalaryPolicyState(merged);
      }
    } else {
      setCompanySalaryPolicyState(merged);
    }
    showToast(
      'success',
      'Company salary structure policy saved to database and applied to salary calculations.',
      'Salary Policy Saved'
    );
    return true;
  };

  const saveEmployeeSalaryStructure: HRMSContextType['saveEmployeeSalaryStructure'] = async (
    employeeId,
    payload
  ) => {
    const emp = employees.find((e) => e.id === employeeId);
    if (!emp) {
      showToast('error', 'Employee record not found.', 'Not Found');
      return false;
    }

    const computedGross =
      Math.round(payload.basicSalary) +
      Math.round(payload.hra) +
      Math.round(payload.conveyanceAllowance) +
      Math.round(payload.medicalAllowance) +
      Math.round(payload.specialAllowance) +
      Math.round(payload.otherAllowances);

    const validation = validateSalaryStructure({
      basicSalary: payload.basicSalary,
      hra: payload.hra,
      conveyanceAllowance: payload.conveyanceAllowance,
      medicalAllowance: payload.medicalAllowance,
      specialAllowance: payload.specialAllowance,
      otherComponents: payload.otherAllowances,
      grossSalary: payload.monthlyGross ?? computedGross,
    });

    if (!validation.valid) {
      showToast('error', validation.errors[0] || 'Invalid salary structure.', 'Validation Error');
      return false;
    }

    const today = new Date().toISOString().split('T')[0];
    const effectiveFrom = (payload.effectiveFrom || today).slice(0, 10);
    const annualCtc = payload.annualCtc && payload.annualCtc > 0 ? Math.round(payload.annualCtc) : computedGross * 12;
    const monthlyCtc = payload.monthlyCtc && payload.monthlyCtc > 0 ? Math.round(payload.monthlyCtc) : computedGross;

    // Persist to SQLite backend when authenticated (gracefully skips 404 if employee only exists in collection)
    if (getAccessToken()) {
      const res = await apiRequest<{ success?: boolean; revisionId?: string; error?: string }>(
        `/api/v1/employees/${encodeURIComponent(employeeId)}/salary-structure`,
        {
          method: 'PUT',
          body: {
            annualCtc,
            monthlyCtc,
            monthlyGross: computedGross,
            basicSalary: Math.round(payload.basicSalary),
            hra: Math.round(payload.hra),
            conveyanceAllowance: Math.round(payload.conveyanceAllowance),
            medicalAllowance: Math.round(payload.medicalAllowance),
            specialAllowance: Math.round(payload.specialAllowance),
            otherAllowances: Math.round(payload.otherAllowances),
            designation: payload.designation || emp.designation,
            effectiveFrom,
            revisionType: payload.revisionType || 'Salary Revision',
            reason: payload.reason || 'Salary structure configured in Employee 360',
            remarks: payload.remarks || 'Historical approved/locked payroll records remain unchanged.',
          },
        }
      );
      if (!res.ok && res.status !== 404) {
        showToast('error', res.error || 'Failed to save salary structure on server.', 'Server Validation Error');
        return false;
      }
    }

    const priorStruct = {
      annualCtc: Number(emp.annualCtc || emp.grossSalary * 12 || 0),
      monthlyCtc: Number(emp.monthlyCtc || emp.grossSalary || 0),
      basicSalary: Number(emp.basicSalary || 0),
      hra: Number(emp.hra || 0),
      conveyanceAllowance: Number(emp.conveyanceAllowance || 0),
      medicalAllowance: Number(emp.medicalAllowance || 0),
      specialAllowance: Number(emp.specialAllowance || 0),
      otherComponents: Number(emp.otherAllowances || 0),
      grossSalary: Number(emp.grossSalary || 0),
      designation: emp.designation,
    };

    const nextStruct = {
      annualCtc,
      monthlyCtc,
      basicSalary: Math.round(payload.basicSalary),
      hra: Math.round(payload.hra),
      conveyanceAllowance: Math.round(payload.conveyanceAllowance),
      medicalAllowance: Math.round(payload.medicalAllowance),
      specialAllowance: Math.round(payload.specialAllowance),
      otherComponents: Math.round(payload.otherAllowances),
      grossSalary: computedGross,
      designation: payload.designation || emp.designation,
    };

    const delta = annualCtc - priorStruct.annualCtc;
    const pct = priorStruct.annualCtc > 0 ? Number(((delta / priorStruct.annualCtc) * 100).toFixed(2)) : 0;
    const actor = getActorDisplayName();

    const newRev: SalaryRevisionRecord = {
      id: `REV-${Date.now().toString().slice(-6)}`,
      employeeId: emp.id,
      employeeName: emp.fullName,
      employeeCode: emp.employeeCode,
      department: emp.department,
      branch: emp.branch,
      revisionType: payload.revisionType || 'Salary Revision',
      previousDesignation: priorStruct.designation,
      newDesignation: nextStruct.designation,
      previousCtc: priorStruct.annualCtc,
      newCtc: annualCtc,
      previousMonthlySalary: priorStruct.grossSalary,
      newMonthlySalary: computedGross,
      incrementAmount: delta,
      incrementPercentage: pct,
      effectiveFrom,
      reason: payload.reason || 'Salary structure configured in Employee 360',
      remarks: payload.remarks || 'Historical approved/locked payroll records remain unchanged.',
      approvedBy: actor,
      approvalDate: today,
      status: effectiveFrom <= today ? 'Effective' : 'Approved',
      createdBy: actor,
      createdAt: today,
      previousStructure: priorStruct,
      newStructure: nextStruct,
    };

    const nextRevisions = [newRev, ...salaryRevisions];
    setSalaryRevisions(nextRevisions);

    let nextEmployees = employees;
    if (effectiveFrom <= today) {
      nextEmployees = employees.map((e) =>
        e.id === employeeId
          ? {
              ...e,
              designation: nextStruct.designation,
              annualCtc,
              monthlyCtc,
              basicSalary: nextStruct.basicSalary,
              hra: nextStruct.hra,
              conveyanceAllowance: nextStruct.conveyanceAllowance,
              medicalAllowance: nextStruct.medicalAllowance,
              specialAllowance: nextStruct.specialAllowance,
              otherAllowances: nextStruct.otherComponents,
              grossSalary: computedGross,
              salaryStructureConfigured: true,
            }
          : e
      );
      setEmployees(nextEmployees);
    }

    if (getAccessToken()) {
      await Promise.all([
        syncCollectionToServer('salaryRevisions', nextRevisions),
        effectiveFrom <= today ? syncCollectionToServer('employees', nextEmployees) : Promise.resolve(),
      ]);
    }

    logPayrollAudit({
      action: 'Salary Changed',
      actor,
      monthYear: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      employeeId: emp.id,
      employeeName: emp.fullName,
      newStatus: newRev.status,
      remarks: `Salary structure saved for ${emp.fullName}: Basic ₹${nextStruct.basicSalary.toLocaleString('en-IN')}, HRA ₹${nextStruct.hra.toLocaleString('en-IN')}, Gross ₹${computedGross.toLocaleString('en-IN')} (Effective ${effectiveFrom}).`,
    });

    showToast(
      'success',
      `Salary structure saved for ${emp.fullName} (Gross ₹${computedGross.toLocaleString('en-IN')}/mo).`,
      'Salary Structure Saved'
    );
    return true;
  };

  const applyRevisionToEmployeeMasterIfEffective = (rev: SalaryRevisionRecord) => {
    const today = new Date().toISOString().split('T')[0];
    if (rev.status === 'Effective' || (rev.status === 'Approved' && rev.effectiveFrom <= today)) {
      setEmployees((prev) =>
        prev.map((emp) => {
          if (emp.id !== rev.employeeId) return emp;
          return {
            ...emp,
            designation: rev.newDesignation || emp.designation,
            annualCtc: rev.newStructure.annualCtc,
            monthlyCtc: rev.newStructure.monthlyCtc,
            basicSalary: rev.newStructure.basicSalary,
            hra: rev.newStructure.hra,
            conveyanceAllowance: rev.newStructure.conveyanceAllowance,
            medicalAllowance: rev.newStructure.medicalAllowance,
            specialAllowance: rev.newStructure.specialAllowance,
            otherAllowances: rev.newStructure.otherComponents,
            grossSalary: rev.newStructure.grossSalary,
            salaryStructureConfigured:
              rev.newStructure.basicSalary > 0 && rev.newStructure.grossSalary > 0,
          };
        })
      );

      // Sync to backend SQL salary structure endpoint when authenticated
      if (getAccessToken() && rev.newStructure.basicSalary > 0 && rev.newStructure.grossSalary > 0) {
        void apiRequest(`/api/v1/employees/${encodeURIComponent(rev.employeeId)}/salary-structure`, {
          method: 'PUT',
          body: {
            annualCtc: rev.newStructure.annualCtc,
            monthlyCtc: rev.newStructure.monthlyCtc,
            monthlyGross: rev.newStructure.grossSalary,
            basicSalary: rev.newStructure.basicSalary,
            hra: rev.newStructure.hra,
            conveyanceAllowance: rev.newStructure.conveyanceAllowance,
            medicalAllowance: rev.newStructure.medicalAllowance,
            specialAllowance: rev.newStructure.specialAllowance,
            otherAllowances: rev.newStructure.otherComponents,
            designation: rev.newDesignation,
            effectiveFrom: rev.effectiveFrom,
            revisionType: rev.revisionType,
            reason: rev.reason,
            remarks: rev.remarks,
          },
        });
      }
    }
  };

  const addSalaryRevision: HRMSContextType['addSalaryRevision'] = (payload) => {
    const today = new Date().toISOString().split('T')[0];
    const resolvedStatus: SalaryRevisionStatus =
      payload.status === 'Approved' && payload.effectiveFrom <= today ? 'Effective' : payload.status;
    const newRev: SalaryRevisionRecord = {
      ...payload,
      id: `REV-${Date.now().toString().slice(-6)}`,
      status: resolvedStatus,
      approvalDate:
        resolvedStatus === 'Approved' || resolvedStatus === 'Effective'
          ? payload.approvalDate || today
          : undefined,
      createdAt: today,
    };
    setSalaryRevisions((prev) => [newRev, ...prev]);
    applyRevisionToEmployeeMasterIfEffective(newRev);
    showToast(
      'success',
      `${newRev.revisionType} recorded for ${newRev.employeeName} (Effective ${newRev.effectiveFrom}).`,
      'Salary Revision Logged'
    );
    return newRev;
  };

  const updateSalaryRevisionStatus: HRMSContextType['updateSalaryRevisionStatus'] = (
    revisionId,
    status,
    actorName,
    remarks
  ) => {
    const today = new Date().toISOString().split('T')[0];
    const actor = actorName || activeRole;
    let updatedTarget: SalaryRevisionRecord | null = null;
    setSalaryRevisions((prev) =>
      prev.map((rev) => {
        if (rev.id !== revisionId) return rev;
        const effectiveStatus: SalaryRevisionStatus =
          status === 'Approved' && rev.effectiveFrom <= today ? 'Effective' : status;
        const next: SalaryRevisionRecord = {
          ...rev,
          status: effectiveStatus,
          approvedBy:
            effectiveStatus === 'Approved' || effectiveStatus === 'Effective' || effectiveStatus === 'Rejected'
              ? actor
              : rev.approvedBy,
          approvalDate:
            effectiveStatus === 'Approved' || effectiveStatus === 'Effective' || effectiveStatus === 'Rejected'
              ? today
              : rev.approvalDate,
          remarks: remarks !== undefined && remarks.trim() ? remarks.trim() : rev.remarks,
        };
        updatedTarget = next;
        return next;
      })
    );
    if (updatedTarget) {
      const revTarget = updatedTarget as SalaryRevisionRecord;
      applyRevisionToEmployeeMasterIfEffective(revTarget);
      if (status === 'Approved' || status === 'Effective') {
        logPayrollAudit({
          action: 'Salary Changed',
          actor: revTarget.approvedBy || getActorDisplayName(),
          monthYear: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
          employeeId: revTarget.employeeId,
          employeeName: revTarget.employeeName,
          newStatus: revTarget.status,
          remarks: `Salary revision ${revisionId} (${revTarget.revisionType}) set to ₹${revTarget.newMonthlySalary.toLocaleString('en-IN')}/mo effective ${revTarget.effectiveFrom}.`,
        });
      }
      showToast(
        'success',
        `Salary revision ${revisionId} marked as ${revTarget.status}.`,
        'Revision Updated'
      );
    }
  };

  const logPayrollAudit: HRMSContextType['logPayrollAudit'] = (entry) => {
    const fullEntry: PayrollAuditEntry = {
      ...entry,
      id: `PAUDIT-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
      actorRole: activeRole,
      timestamp: new Date().toISOString(),
    };
    setPayrollAuditLogs((prev) => [fullEntry, ...prev].slice(0, 500));
  };

  // Strict centralized RBAC guards for Payroll & Payments (zero hardcoded role names; never rely only on UI button hiding)
  const canRunPayrollLogic = () =>
    hasPermission('payroll', 'create') ||
    hasPermission('payroll', 'edit') ||
    hasPermission('payroll', 'manage');

  const canApprovePayrollLogic = () =>
    hasPermission('payroll', 'approve') || hasPermission('payroll', 'manage');

  const canManagePaymentsLogic = () => hasPermission('payroll', 'manage');

  const canManageCompanyBanksLogic = () => hasPermission('payroll', 'manage');

  const derivePaymentBatchStatus = (
    batchPayments: SalaryPaymentRecord[],
    existing?: PaymentBatch
  ): PaymentBatchStatus => {
    if (batchPayments.length === 0) return existing?.status || 'Prepared';
    const allPaid = batchPayments.every((p) => p.paymentStatus === 'Paid');
    if (allPaid) return 'Completed';
    const allResolved = batchPayments.every((p) =>
      ['Paid', 'UTR Recorded', 'Failed', 'Returned'].includes(p.paymentStatus)
    );
    if (allResolved) return 'Reconciled';
    const anyReconciledOrPaid = batchPayments.some((p) =>
      ['Paid', 'UTR Recorded', 'Failed', 'Returned'].includes(p.paymentStatus)
    );
    if (anyReconciledOrPaid) return 'Partially Reconciled';
    const anyProcessing = batchPayments.some((p) => p.paymentStatus === 'Processing');
    if (anyProcessing) return 'Processing';
    if (existing?.bankFileGeneratedAt) return 'Bank File Generated';
    return 'Prepared';
  };

  const syncPaymentBatchesFromPayments = (
    paymentsSnapshot: SalaryPaymentRecord[],
    touchedBatchIds?: string[]
  ) => {
    const nowIso = new Date().toISOString();
    setPaymentBatches((prev) =>
      prev.map((batch) => {
        if (touchedBatchIds && touchedBatchIds.length > 0 && !touchedBatchIds.includes(batch.id)) {
          return batch;
        }
        const linked = paymentsSnapshot.filter(
          (p) => p.paymentBatchId === batch.id && !['Rejected', 'Cancelled'].includes(p.paymentStatus)
        );
        if (linked.length === 0) return batch;
        const nextStatus = derivePaymentBatchStatus(linked, batch);
        return {
          ...batch,
          paymentIds: linked.map((p) => p.id),
          employeeCount: linked.length,
          totalGross: linked.reduce((s, p) => s + p.grossSalary, 0),
          totalDeductions: linked.reduce((s, p) => s + p.totalDeductions, 0),
          totalNetPayable: linked.reduce((s, p) => s + p.netPayable, 0),
          status: nextStatus,
          reconciledAt:
            nextStatus === 'Reconciled' || nextStatus === 'Completed'
              ? batch.reconciledAt || nowIso
              : batch.reconciledAt,
          updatedAt: nowIso,
        };
      })
    );
  };

  const upsertPayrollRunSummary = (
    monthYear: string,
    branchId: BranchLocation | 'all',
    recordsForScope: PayrollRecord[],
    paymentsSnapshot: SalaryPaymentRecord[],
    statusOverride?: PayrollRunStatus,
    metadata?: Partial<PayrollRun>
  ) => {
    const nowIso = new Date().toISOString();
    const branchKey = branchId || 'all';
    const branchLabel = branchKey === 'all' ? 'All Branches' : getBranchNameById(branchKey);
    const runId = `PRUN-${monthYear.replace(/\s+/g, '-').toUpperCase()}-${branchKey.toUpperCase()}`;

    const paymentByPayroll = new Map<string, SalaryPaymentRecord>();
    paymentsSnapshot.forEach((sp) => {
      if (!['Rejected', 'Cancelled'].includes(sp.paymentStatus) && !paymentByPayroll.has(sp.payrollId)) {
        paymentByPayroll.set(sp.payrollId, sp);
      }
    });

    const paidCount = recordsForScope.filter((r) => {
      const sp = paymentByPayroll.get(r.id);
      return sp?.paymentStatus === 'Paid' || r.status === 'Paid' || r.status === 'Disbursed';
    }).length;
    const processingCount = recordsForScope.filter((r) => {
      const sp = paymentByPayroll.get(r.id);
      return sp && ['Pending', 'Approved', 'Processing', 'UTR Recorded'].includes(sp.paymentStatus);
    }).length;

    const derivedStatus: PayrollRunStatus =
      statusOverride ||
      (recordsForScope.length > 0 && paidCount === recordsForScope.length
        ? 'Paid'
        : paidCount > 0
        ? 'Partially Paid'
        : processingCount > 0
        ? 'Payment Processing'
        : recordsForScope.length > 0 && recordsForScope.every((r) => isPayrollRecordFinalized(r))
        ? 'Finalized'
        : recordsForScope.length > 0 && recordsForScope.every((r) => r.status === 'Approved' || isPayrollRecordFinalized(r))
        ? 'Approved'
        : recordsForScope.some((r) => r.status === 'Under Review')
        ? 'Under Review'
        : recordsForScope.length > 0
        ? 'Calculated'
        : 'Draft');

    setPayrollRuns((prev) => {
      const existing = prev.find((r) => r.id === runId || (r.monthYear === monthYear && r.branchId === branchKey));
      const updatedRun: PayrollRun = {
        id: existing?.id || runId,
        monthYear,
        branchId: branchKey,
        branchName: branchLabel,
        status: derivedStatus,
        employeeCount: recordsForScope.length,
        totalGross: recordsForScope.reduce((s, r) => s + r.grossEarnings, 0),
        totalDeductions: recordsForScope.reduce((s, r) => s + r.totalDeductions, 0),
        totalNetPay: recordsForScope.reduce((s, r) => s + r.netSalary, 0),
        paidCount,
        pendingPaymentCount: Math.max(0, recordsForScope.length - paidCount),
        createdBy: existing?.createdBy || metadata?.createdBy || activeRole,
        createdAt: existing?.createdAt || nowIso.split('T')[0],
        calculatedBy: metadata?.calculatedBy ?? existing?.calculatedBy,
        calculatedAt: metadata?.calculatedAt ?? existing?.calculatedAt,
        reviewedBy: metadata?.reviewedBy ?? existing?.reviewedBy,
        reviewedAt: metadata?.reviewedAt ?? existing?.reviewedAt,
        approvedBy: metadata?.approvedBy ?? existing?.approvedBy,
        approvedAt: metadata?.approvedAt ?? existing?.approvedAt,
        approvalRemarks: metadata?.approvalRemarks ?? existing?.approvalRemarks,
        finalizedBy: metadata?.finalizedBy ?? existing?.finalizedBy,
        finalizedAt: metadata?.finalizedAt ?? existing?.finalizedAt,
        reopenedBy: metadata?.reopenedBy ?? existing?.reopenedBy,
        reopenedAt: metadata?.reopenedAt ?? existing?.reopenedAt,
        reopenReason: metadata?.reopenReason ?? existing?.reopenReason,
        updatedAt: nowIso,
      };
      if (existing) {
        return prev.map((r) => (r.id === existing.id ? updatedRun : r));
      }
      return [updatedRun, ...prev];
    });
  };

  const addCompanyBankAccount: HRMSContextType['addCompanyBankAccount'] = (payload, actorName) => {
    if (!canManageCompanyBanksLogic()) {
      showToast('error', 'Only Finance and Super Admin can manage Company Bank Accounts.', 'Unauthorized Action');
      return null;
    }
    const cleanAcc = payload.accountNumber.trim();
    const cleanIfsc = payload.ifscCode.trim().toUpperCase();
    if (!payload.accountTitle.trim() || !payload.bankName.trim() || !cleanAcc || !cleanIfsc) {
      showToast('error', 'Account Title, Bank Name, Account Number, and IFSC are required.', 'Validation Error');
      return null;
    }
    const newAccount: CompanyBankAccount = {
      ...payload,
      id: `CBANK-${Date.now().toString().slice(-6)}`,
      accountTitle: payload.accountTitle.trim(),
      bankName: payload.bankName.trim(),
      accountNumber: cleanAcc,
      ifscCode: cleanIfsc,
      branchName: payload.branchName.trim() || 'Corporate Branch',
      createdAt: new Date().toISOString().split('T')[0],
      createdBy: actorName || activeRole,
    };
    setCompanyBankAccounts((prev) => {
      const normalized = newAccount.isDefault ? prev.map((a) => ({ ...a, isDefault: false })) : prev;
      return [newAccount, ...normalized];
    });
    showToast('success', `Company bank account "${newAccount.accountTitle}" added.`, 'Company Bank Added');
    return newAccount;
  };

  const updateCompanyBankAccount: HRMSContextType['updateCompanyBankAccount'] = (accountId, updates) => {
    if (!canManageCompanyBanksLogic()) {
      showToast('error', 'Only Finance and Super Admin can update Company Bank Accounts.', 'Unauthorized Action');
      return false;
    }
    setCompanyBankAccounts((prev) =>
      prev.map((acc) => {
        if (acc.id === accountId) {
          return {
            ...acc,
            ...updates,
            ifscCode: updates.ifscCode ? updates.ifscCode.trim().toUpperCase() : acc.ifscCode,
          };
        }
        return updates.isDefault ? { ...acc, isDefault: false } : acc;
      })
    );
    showToast('success', 'Company bank account updated.', 'Company Bank Updated');
    return true;
  };

  const toggleCompanyBankAccountStatus: HRMSContextType['toggleCompanyBankAccountStatus'] = (accountId) => {
    if (!canManageCompanyBanksLogic()) {
      showToast('error', 'Only Finance and Super Admin can change Company Bank Account status.', 'Unauthorized Action');
      return false;
    }
    setCompanyBankAccounts((prev) =>
      prev.map((acc) =>
        acc.id === accountId
          ? { ...acc, status: acc.status === 'Active' ? 'Inactive' : 'Active' }
          : acc
      )
    );
    showToast('info', 'Company bank account status updated.', 'Status Updated');
    return true;
  };

  const addPayrollAdjustment: HRMSContextType['addPayrollAdjustment'] = (payload) => {
    if (!canRunPayrollLogic()) {
      showToast('error', 'You do not have permission to create payroll adjustments.', 'Unauthorized Action');
      return null;
    }
    // Historical Payroll Integrity: Never silently attach an adjustment to an already finalized payroll record
    const finalizedTarget = payroll.find(
      (p) =>
        p.employeeId === payload.employeeId &&
        p.monthYear === payload.payrollMonth &&
        isPayrollRecordFinalized(p)
    );
    if (finalizedTarget) {
      showToast(
        'warning',
        `${payload.employeeName}'s ${payload.payrollMonth} payroll is Finalized & Locked. Reopen payroll first or record this adjustment for next month.`,
        'Finalized Payroll Locked'
      );
      return null;
    }

    const today = new Date().toISOString().split('T')[0];
    const newAdj: PayrollAdjustment = {
      ...payload,
      id: `ADJ-${Date.now().toString().slice(-6)}`,
      createdAt: today,
    };
    setPayrollAdjustments((prev) => [newAdj, ...prev]);
    showToast(
      'success',
      `${newAdj.type} (₹${newAdj.amount.toLocaleString('en-IN')}) added for ${newAdj.employeeName} (${newAdj.payrollMonth}).`,
      'Adjustment Recorded'
    );
    return newAdj;
  };

  const updatePayrollAdjustmentStatus: HRMSContextType['updatePayrollAdjustmentStatus'] = (
    adjustmentId,
    status,
    actorName,
    remarks
  ) => {
    if (!canApprovePayrollLogic()) {
      showToast('error', 'You do not have permission to update adjustment approval status.', 'Unauthorized Action');
      return;
    }
    const targetAdj = payrollAdjustments.find((a) => a.id === adjustmentId);
    if (!targetAdj) return;
    if (targetAdj.status === 'Applied') {
      showToast('warning', 'Applied payroll adjustments are locked with finalized payroll.', 'Protected Record');
      return;
    }
    const finalizedTarget = payroll.find(
      (p) =>
        p.employeeId === targetAdj.employeeId &&
        p.monthYear === targetAdj.payrollMonth &&
        isPayrollRecordFinalized(p)
    );
    if (finalizedTarget && status === 'Approved') {
      showToast(
        'warning',
        `${targetAdj.payrollMonth} payroll for ${targetAdj.employeeName} is already Finalized. Reopen payroll to apply adjustments.`,
        'Finalized Payroll Locked'
      );
      return;
    }
    const today = new Date().toISOString().split('T')[0];
    const actor = actorName || activeRole;
    setPayrollAdjustments((prev) =>
      prev.map((adj) => {
        if (adj.id !== adjustmentId) return adj;
        if (adj.status === 'Applied') return adj;
        return {
          ...adj,
          status,
          approvedBy: status === 'Approved' || status === 'Rejected' ? actor : adj.approvedBy,
          approvalDate: status === 'Approved' || status === 'Rejected' ? today : adj.approvalDate,
          remarks: remarks !== undefined && remarks.trim() ? remarks.trim() : adj.remarks,
        };
      })
    );
    showToast('success', `Adjustment ${adjustmentId} updated to ${status}.`, 'Adjustment Status Updated');
  };

  const deletePayrollAdjustment: HRMSContextType['deletePayrollAdjustment'] = (adjustmentId) => {
    if (!canRunPayrollLogic()) {
      showToast('error', 'You do not have permission to delete payroll adjustments.', 'Unauthorized Action');
      return;
    }
    const target = payrollAdjustments.find((a) => a.id === adjustmentId);
    if (!target) return;
    if (target.status === 'Applied') {
      showToast('warning', 'Applied payroll adjustments cannot be deleted.', 'Protected Record');
      return;
    }
    setPayrollAdjustments((prev) => prev.filter((a) => a.id !== adjustmentId));
    showToast('info', `Adjustment ${adjustmentId} removed.`, 'Adjustment Deleted');
  };

  const generatePayrollForMonth: HRMSContextType['generatePayrollForMonth'] = (
    monthYear,
    options
  ) => {
    if (!canRunPayrollLogic()) {
      showToast('error', 'Only authorized HR, Finance, or Super Admin users can run payroll.', 'Unauthorized Action');
      return;
    }
    const recalculateDrafts = options?.recalculateDrafts ?? true;
    const actorName = options?.actorName || activeRole;
    const targetBranchFilter = options?.branchId || 'all';
    const targetDepartmentFilter = options?.department || 'all';
    const targetEmployeeFilter = options?.employeeId || 'all';
    const existingForMonth = payroll.filter((p) => p.monthYear === monthYear);
    const finalizedEmpIds = new Set(
      existingForMonth
        .filter((p) => isPayrollRecordFinalized(p))
        .map((p) => p.employeeId)
    );
    const editableByEmpId = new Map(
      existingForMonth
        .filter((p) => !isPayrollRecordFinalized(p))
        .map((p) => [p.employeeId, p])
    );

    const { lastDay } = parsePayrollMonthRange(monthYear);

    const targetEmployees = employees.filter((emp) => {
      if (finalizedEmpIds.has(emp.id)) return false;
      if (!recalculateDrafts && editableByEmpId.has(emp.id)) return false;
      if (['Resigned', 'Terminated', 'Inactive'].includes(emp.status) && !editableByEmpId.has(emp.id)) {
        return false;
      }
      const joinIso = (emp.joiningDate || emp.dateOfJoining || '').trim().slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(joinIso) && joinIso > lastDay) {
        return false;
      }
      if (targetEmployeeFilter && targetEmployeeFilter !== 'all' && emp.id !== targetEmployeeFilter) {
        return false;
      }
      if (targetDepartmentFilter && targetDepartmentFilter !== 'all' && emp.department !== targetDepartmentFilter) {
        return false;
      }
      if (targetBranchFilter && targetBranchFilter !== 'all') {
        const effectiveBr = resolveEffectiveBranchForMonth(emp, employeeMappings[emp.id], monthYear);
        if (effectiveBr.branchId !== targetBranchFilter) return false;
      }
      return true;
    });

    if (targetEmployees.length === 0) {
      const branchLabel =
        targetBranchFilter && targetBranchFilter !== 'all'
          ? ` for ${getBranchNameById(targetBranchFilter)}`
          : '';
      showToast(
        'info',
        `All selected salary records${branchLabel} for ${monthYear} are already Approved & Locked (${finalizedEmpIds.size}) and cannot be modified.`,
        'Salary Already Approved'
      );
      return;
    }

    const runId = `PRUN-${monthYear.replace(/\s+/g, '-').toUpperCase()}-${(targetBranchFilter || 'all').toUpperCase()}`;
    const isNewRun = !payrollRuns.some((r) => r.monthYear === monthYear && r.branchId === targetBranchFilter);

    const mergedAdjustments = options?.additionalAdjustments?.length
      ? [
          ...options.additionalAdjustments,
          ...payrollAdjustments.filter(
            (a) => !options.additionalAdjustments!.some((extra) => extra.id === a.id)
          ),
        ]
      : payrollAdjustments;

    const generatedRecords: PayrollRecord[] = targetEmployees.map((emp) => {
      const existingDraft = editableByEmpId.get(emp.id);
      const empResignation = resignations.find((r) => r.employeeId === emp.id);
      return computeEmployeePayrollRecord({
        employee: emp,
        monthYear,
        revisions: salaryRevisions,
        adjustments: mergedAdjustments,
        loans: employeeLoans,
        allowanceRules,
        attendance,
        attendanceRules,
        leaveRequests,
        generatedBy: actorName,
        existingDraftId: existingDraft?.id,
        payRunId: runId,
        initialStatus: 'Calculated',
        employeeMapping: employeeMappings[emp.id],
        statutoryConfig: statutoryPayrollConfig,
        lastWorkingDay: empResignation?.lastWorkingDay,
      });
    });

    const replacedIds = new Set(generatedRecords.map((g) => g.id));
    const nextPayroll = [
      ...generatedRecords,
      ...payroll.filter((p) => !replacedIds.has(p.id)),
    ];
    setPayroll(nextPayroll);

    const scopeRecords = nextPayroll.filter(
      (p) =>
        p.monthYear === monthYear &&
        (targetBranchFilter === 'all' || (p.branchId || p.branch) === targetBranchFilter)
    );
    const today = new Date().toISOString().split('T')[0];
    upsertPayrollRunSummary(monthYear, targetBranchFilter, scopeRecords, salaryPayments, 'Calculated', {
      createdBy: actorName,
      calculatedBy: actorName,
      calculatedAt: today,
    });

    const branchLabel =
      targetBranchFilter && targetBranchFilter !== 'all'
        ? getBranchNameById(targetBranchFilter)
        : 'All Branches';

    if (isNewRun) {
      logPayrollAudit({
        action: 'Payroll Created',
        actor: actorName,
        monthYear,
        branchName: branchLabel,
        payRunId: runId,
        remarks: `Pay run created for ${monthYear} (${branchLabel})`,
      });
    }
    logPayrollAudit({
      action: 'Payroll Calculated',
      actor: actorName,
      monthYear,
      branchName: branchLabel,
      payRunId: runId,
      remarks: `Calculated ${generatedRecords.length} employee payroll record(s) (Gross: ₹${generatedRecords
        .reduce((s, r) => s + r.grossEarnings, 0)
        .toLocaleString('en-IN')}, Net: ₹${generatedRecords
        .reduce((s, r) => s + r.netSalary, 0)
        .toLocaleString('en-IN')})`,
    });

    generatedRecords.forEach((rec) => {
      logTimeAttendanceAudit({
        action: 'PAYROLL_BRANCH_ASSIGNED',
        employeeId: rec.employeeId,
        employeeName: rec.employeeName,
        newBranchId: rec.branchId || rec.branch,
        changedBy: actorName,
        previousValue: 'Payroll Cycle',
        newValue: `${rec.branchName || getBranchNameById(rec.branch)} (${rec.monthYear})`,
        reason: `Payroll calculated for ${rec.monthYear} under branch ${rec.branchName || rec.branch}`,
      });
    });

    emitHrmsNotification({
      dedupeKey: `payroll-run-fin:${monthYear}:${Date.now()}`,
      category: 'Payroll',
      title: 'Payroll Calculated',
      message: `${monthYear} (${branchLabel}) payroll calculated for ${generatedRecords.length} employees. Proceed to Validation Review & Approval.`,
      recipientRoles: ['finance_manager', 'super_admin'],
      requiredModule: 'payroll',
      requiredAction: 'manage',
      targetModule: 'payroll',
      severity: 'info',
    });

    showToast(
      'success',
      `Calculated ${generatedRecords.length} payroll record(s) for ${monthYear} (${branchLabel})${
        finalizedEmpIds.size > 0 ? ` (${finalizedEmpIds.size} finalized record(s) preserved unchanged)` : ''
      }.`,
      'Payroll Calculated'
    );
  };

  const submitPayRunForReview: HRMSContextType['submitPayRunForReview'] = (
    monthYear,
    actorName,
    branchId = 'all'
  ) => {
    if (!canRunPayrollLogic()) {
      showToast('error', 'You are not authorized to move payroll to Review.', 'Unauthorized Action');
      return false;
    }
    const actor = actorName || activeRole;
    const today = new Date().toISOString().split('T')[0];
    const scopeRecords = payroll.filter(
      (p) =>
        p.monthYear === monthYear &&
        (branchId === 'all' || (p.branchId || p.branch) === branchId)
    );
    const eligible = scopeRecords.filter((p) => !isPayrollRecordFinalized(p) && p.status !== 'Approved');
    if (eligible.length === 0) {
      showToast('info', `No calculated/draft payroll records to submit for review in ${monthYear}.`, 'Nothing to Review');
      return false;
    }
    const eligibleIds = new Set(eligible.map((e) => e.id));
    const nextPayroll = payroll.map((rec) =>
      eligibleIds.has(rec.id)
        ? { ...rec, status: 'Under Review' as const, reviewedBy: actor, reviewedAt: today }
        : rec
    );
    setPayroll(nextPayroll);

    const updatedScope = nextPayroll.filter(
      (p) =>
        p.monthYear === monthYear &&
        (branchId === 'all' || (p.branchId || p.branch) === branchId)
    );
    upsertPayrollRunSummary(monthYear, branchId, updatedScope, salaryPayments, 'Under Review', {
      reviewedBy: actor,
      reviewedAt: today,
    });

    const branchLabel = branchId === 'all' ? 'All Branches' : getBranchNameById(branchId);
    logPayrollAudit({
      action: 'Payroll Reviewed',
      actor,
      monthYear,
      branchName: branchLabel,
      remarks: `Moved ${eligible.length} employee record(s) to Under Review for pre-approval validation.`,
    });
    showToast('success', `${monthYear} payroll moved to Under Review (${eligible.length} employees).`, 'Under Review');
    return true;
  };

  const applyFinalizationSideEffects = (recordsToFinalize: PayrollRecord[], actor: string) => {
    // Mark included adjustments as Applied and link appliedPayrollId
    const adjToPayrollMap = new Map<string, string>();
    recordsToFinalize.forEach((rec) => {
      (rec.appliedAdjustmentIds || []).forEach((adjId) => {
        adjToPayrollMap.set(adjId, rec.id);
      });
    });
    if (adjToPayrollMap.size > 0) {
      setPayrollAdjustments((prev) =>
        prev.map((adj) =>
          adjToPayrollMap.has(adj.id)
            ? {
                ...adj,
                status: 'Applied',
                appliedPayrollId: adjToPayrollMap.get(adj.id),
              }
            : adj
        )
      );
    }

    // Reduce active loan remaining balance idempotently once per (loanId, monthYear)
    const loanMonthDeductions = new Map<string, Set<string>>();
    recordsToFinalize.forEach((rec) => {
      (rec.appliedLoanIds || []).forEach((loanId) => {
        if (!loanMonthDeductions.has(loanId)) loanMonthDeductions.set(loanId, new Set());
        loanMonthDeductions.get(loanId)!.add(rec.monthYear);
      });
    });
    if (loanMonthDeductions.size > 0) {
      setEmployeeLoans((prev) =>
        prev.map((loan) => {
          const months = loanMonthDeductions.get(loan.id);
          if (!months || months.size === 0) return loan;
          const alreadyApplied = new Set(loan.appliedPayrollMonths || []);
          let remaining = loan.remaining;
          const newlyApplied: string[] = [];
          months.forEach((m) => {
            if (!alreadyApplied.has(m) && remaining > 0) {
              const installment = Math.min(Math.round(loan.monthlyEmi), Math.round(remaining));
              remaining = Math.max(0, remaining - installment);
              newlyApplied.push(m);
            }
          });
          if (newlyApplied.length === 0) return loan;
          return {
            ...loan,
            remaining,
            status: remaining <= 0 ? 'Closed' : loan.status,
            appliedPayrollMonths: [...Array.from(alreadyApplied), ...newlyApplied],
          };
        })
      );
    }

    recordsToFinalize.forEach((rec) => {
      emitHrmsNotification({
        dedupeKey: `payroll-finalized-emp:${rec.monthYear}:${rec.employeeId}`,
        category: 'Payroll',
        title: 'Payroll Finalized & Payslip Ready',
        message: `Your ${rec.monthYear} payroll has been finalized by ${actor} (Net Payable: ₹${rec.netSalary.toLocaleString('en-IN')}).`,
        recipientUserIds: [rec.employeeId],
        excludeRoles: ['super_admin', 'finance_manager'],
        requiredModule: 'payroll',
        subjectEmployeeId: rec.employeeId,
        targetModule: 'payroll',
        severity: 'success',
      });
    });
  };

  const approvePayrollRecord: HRMSContextType['approvePayrollRecord'] = (
    payrollId,
    actorName,
    remarks,
    lockImmediately = true
  ) => {
    if (!canApprovePayrollLogic()) {
      showToast('error', 'You do not have permission to approve payroll records.', 'Unauthorized Action');
      return false;
    }
    const target = payroll.find((p) => p.id === payrollId);
    if (!target) return false;
    if (isPayrollRecordFinalized(target) || (!lockImmediately && target.status === 'Approved')) {
      showToast('info', `Salary for ${target.employeeName} is already Ready to Pay.`, 'Already Approved');
      return false;
    }
    const validation = validatePayrollRecordsForRun({
      records: [target],
      employees,
      employeeMappings,
      salaryRevisions,
      payrollAdjustments,
      monthYear: target.monthYear,
    });
    if (!validation.canApprove) {
      showToast(
        'error',
        `Cannot approve ${target.employeeName}: ${validation.issues.find((i) => i.severity === 'error')?.message || 'Critical validation error.'}`,
        'Validation Blocked Approval'
      );
      return false;
    }
    const today = new Date().toISOString().split('T')[0];
    const actor = actorName || activeRole;
    const nextPayroll = payroll.map((rec) =>
      rec.id === payrollId
        ? {
            ...rec,
            status: (lockImmediately ? 'Finalized' : 'Approved') as PayrollRecord['status'],
            approvedBy: rec.approvedBy || actor,
            approvedAt: rec.approvedAt || today,
            ...(lockImmediately
              ? {
                  finalizedBy: actor,
                  finalizedAt: today,
                  isFinalized: true,
                }
              : {}),
          }
        : rec
    );
    setPayroll(nextPayroll);

    if (lockImmediately) {
      applyFinalizationSideEffects([target], actor);
    }

    const updatedScope = nextPayroll.filter((p) => p.monthYear === target.monthYear);
    upsertPayrollRunSummary(
      target.monthYear,
      'all',
      updatedScope,
      salaryPayments,
      undefined,
      {
        approvedBy: actor,
        approvedAt: today,
        approvalRemarks: remarks,
        ...(lockImmediately ? { finalizedBy: actor, finalizedAt: today } : {}),
      }
    );

    logPayrollAudit({
      action: 'Payroll Approved',
      actor,
      monthYear: target.monthYear,
      branchName: target.branchName || getBranchNameById(target.branchId || target.branch),
      payrollId: target.id,
      employeeId: target.employeeId,
      employeeName: target.employeeName,
      remarks: remarks?.trim()
        ? `Salary approved (${target.monthYear}): ${remarks.trim()}`
        : `Salary approved and marked Ready to Pay for ${target.employeeName} (${target.monthYear}).`,
    });
    showToast(
      'success',
      lockImmediately
        ? `${target.monthYear} salary for ${target.employeeName} approved and Ready to Pay (Not Paid yet).`
        : `Payroll for ${target.employeeName} (${target.monthYear}) approved.`,
      'Salary Approved'
    );
    return true;
  };

  const approvePayrollForMonth: HRMSContextType['approvePayrollForMonth'] = (
    monthYear,
    actorName,
    branchId = 'all',
    remarks,
    lockImmediately = false
  ) => {
    if (!canApprovePayrollLogic()) {
      showToast('error', 'Only authorized HR, Finance, or Super Admin users can approve salary.', 'Unauthorized Action');
      return false;
    }
    const scopeRecords = payroll.filter(
      (p) =>
        p.monthYear === monthYear &&
        (branchId === 'all' || (p.branchId || p.branch) === branchId)
    );
    const eligible = scopeRecords.filter(
      (p) =>
        (['Draft', 'Calculated', 'Under Review'].includes(p.status) ||
          (lockImmediately && p.status === 'Approved')) &&
        !isPayrollRecordFinalized(p)
    );
    const branchLabel = branchId === 'all' ? 'All Branches' : getBranchNameById(branchId);
    if (eligible.length === 0) {
      showToast(
        'info',
        `No unapproved salary records pending approval for ${monthYear} (${branchLabel}).`,
        'Nothing to Approve'
      );
      return false;
    }

    // Strict pre-approval validation check — block approval on critical errors
    const validation = validatePayrollRecordsForRun({
      records: eligible,
      employees,
      employeeMappings,
      salaryRevisions,
      payrollAdjustments,
      monthYear,
    });
    if (!validation.canApprove) {
      showToast(
        'error',
        `Approval blocked: ${validation.errorCount} employee(s) have critical validation errors. Review and resolve them before approving.`,
        'Salary Validation Issues'
      );
      return false;
    }

    const today = new Date().toISOString().split('T')[0];
    const actor = actorName || activeRole;
    const eligibleIds = new Set(eligible.map((r) => r.id));

    const nextPayroll = payroll.map((rec) =>
      eligibleIds.has(rec.id)
        ? {
            ...rec,
            status: (lockImmediately ? 'Finalized' : 'Approved') as PayrollRecord['status'],
            approvedBy: rec.approvedBy || actor,
            approvedAt: rec.approvedAt || today,
            ...(lockImmediately
              ? {
                  finalizedBy: actor,
                  finalizedAt: today,
                  isFinalized: true,
                }
              : {}),
          }
        : rec
    );
    setPayroll(nextPayroll);

    if (lockImmediately) {
      applyFinalizationSideEffects(eligible, actor);
    }

    const updatedScope = nextPayroll.filter(
      (p) =>
        p.monthYear === monthYear &&
        (branchId === 'all' || (p.branchId || p.branch) === branchId)
    );
    upsertPayrollRunSummary(
      monthYear,
      branchId,
      updatedScope,
      salaryPayments,
      lockImmediately ? 'Finalized' : 'Approved',
      {
        approvedBy: actor,
        approvedAt: today,
        approvalRemarks: remarks,
        ...(lockImmediately ? { finalizedBy: actor, finalizedAt: today } : {}),
      }
    );

    logPayrollAudit({
      action: 'Payroll Approved',
      actor,
      monthYear,
      branchName: branchLabel,
      remarks: remarks?.trim() || `Approved ${eligible.length} employee salary record(s) with 0 critical errors.`,
    });

    if (lockImmediately) {
      logPayrollAudit({
        action: 'Payroll Finalized',
        actor,
        monthYear,
        branchName: branchLabel,
        remarks: `Salary calculation locked for ${eligible.length} employee(s). Ready to Pay & generate Payslips.`,
      });
      showToast(
        'success',
        `Approved & locked salary for ${eligible.length} employee(s) for ${monthYear} (${branchLabel}). Ready to Pay.`,
        'Salary Approved'
      );
    } else {
      showToast(
        'success',
        `Approved ${eligible.length} salary record(s) for ${monthYear} (${branchLabel}).`,
        'Salary Approved'
      );
    }
    return true;
  };

  const finalizePayrollForMonth: HRMSContextType['finalizePayrollForMonth'] = (
    monthYear,
    actorName,
    branchId = 'all'
  ) => {
    if (!canApprovePayrollLogic()) {
      showToast('error', 'Only authorized HR, Finance, or Super Admin users can finalize & lock payroll.', 'Unauthorized Action');
      return false;
    }
    const scopeRecords = payroll.filter(
      (p) =>
        p.monthYear === monthYear &&
        (branchId === 'all' || (p.branchId || p.branch) === branchId)
    );
    const eligible = scopeRecords.filter(
      (p) => p.status === 'Approved' && !isPayrollRecordFinalized(p)
    );
    const branchLabel = branchId === 'all' ? 'All Branches' : getBranchNameById(branchId);

    if (eligible.length === 0) {
      showToast(
        'warning',
        `Payroll for ${monthYear} (${branchLabel}) must be Approved before it can be Finalized & Locked.`,
        'Approve Payroll First'
      );
      return false;
    }

    const validation = validatePayrollRecordsForRun({
      records: eligible,
      employees,
      employeeMappings,
      salaryRevisions,
      payrollAdjustments,
      monthYear,
    });
    if (!validation.canApprove) {
      showToast(
        'error',
        `Finalization blocked: ${validation.errorCount} critical validation error(s) detected.`,
        'Validation Error'
      );
      return false;
    }

    const today = new Date().toISOString().split('T')[0];
    const actor = actorName || activeRole;
    const eligibleIds = new Set(eligible.map((r) => r.id));

    const nextPayroll = payroll.map((rec) =>
      eligibleIds.has(rec.id)
        ? {
            ...rec,
            status: 'Finalized' as const,
            finalizedBy: actor,
            finalizedAt: today,
            isFinalized: true,
          }
        : rec
    );
    setPayroll(nextPayroll);
    applyFinalizationSideEffects(eligible, actor);

    const updatedScope = nextPayroll.filter(
      (p) =>
        p.monthYear === monthYear &&
        (branchId === 'all' || (p.branchId || p.branch) === branchId)
    );
    upsertPayrollRunSummary(monthYear, branchId, updatedScope, salaryPayments, 'Finalized', {
      finalizedBy: actor,
      finalizedAt: today,
    });

    logPayrollAudit({
      action: 'Payroll Finalized',
      actor,
      monthYear,
      branchName: branchLabel,
      remarks: `Finalized & Locked ${eligible.length} employee payroll record(s). Ready for Salary Payments & Official Payslips.`,
    });

    showToast(
      'success',
      `Finalized & Locked ${eligible.length} payroll record(s) for ${monthYear} (${branchLabel}). Ready for Salary Payment batching.`,
      'Payroll Finalized & Locked'
    );
    return true;
  };

  const reopenPayrollForMonth: HRMSContextType['reopenPayrollForMonth'] = (
    monthYear,
    reason,
    actorName,
    branchId = 'all'
  ) => {
    if (!canManagePaymentsLogic()) {
      showToast('error', 'Only Finance and Super Admin with payroll management permission can unlock a finalized payroll run.', 'Unauthorized Action');
      return false;
    }
    const cleanReason = reason.trim();
    if (!cleanReason) {
      showToast('error', 'A mandatory audit reason is required to reopen a finalized payroll run.', 'Reason Required');
      return false;
    }

    const scopeRecords = payroll.filter(
      (p) =>
        p.monthYear === monthYear &&
        (branchId === 'all' || (p.branchId || p.branch) === branchId)
    );
    const paidPayrollIds = new Set(
      salaryPayments
        .filter((sp) => sp.payPeriod === monthYear && sp.paymentStatus === 'Paid')
        .map((sp) => sp.payrollId)
    );

    const reopenable = scopeRecords.filter(
      (p) =>
        !paidPayrollIds.has(p.id) &&
        p.status !== 'Paid' &&
        p.status !== 'Disbursed' &&
        (isPayrollRecordFinalized(p) || p.status === 'Approved')
    );

    const branchLabel = branchId === 'all' ? 'All Branches' : getBranchNameById(branchId);
    if (reopenable.length === 0) {
      showToast(
        'error',
        `Cannot reopen ${monthYear} (${branchLabel}) because all finalized salary records have already been Paid.`,
        'Paid Records Immutable'
      );
      return false;
    }

    const today = new Date().toISOString().split('T')[0];
    const actor = actorName || activeRole;
    const reopenIds = new Set(reopenable.map((r) => r.id));

    const nextPayroll = payroll.map((rec) =>
      reopenIds.has(rec.id)
        ? {
            ...rec,
            status: 'Calculated' as const,
            isFinalized: false,
            reopenedBy: actor,
            reopenedAt: today,
            reopenReason: cleanReason,
          }
        : rec
    );
    setPayroll(nextPayroll);

    // Cancel any non-paid pending/approved payment drafts linked to reopened payrolls so stale amounts cannot be paid
    setSalaryPayments((prev) =>
      prev.map((sp) =>
        reopenIds.has(sp.payrollId) && sp.paymentStatus !== 'Paid' && !sp.isLocked
          ? {
              ...sp,
              paymentStatus: 'Cancelled',
              remarks: `Cancelled because payroll was reopened: ${cleanReason}`,
              updatedAt: new Date().toISOString(),
            }
          : sp
      )
    );

    const updatedScope = nextPayroll.filter(
      (p) =>
        p.monthYear === monthYear &&
        (branchId === 'all' || (p.branchId || p.branch) === branchId)
    );
    upsertPayrollRunSummary(monthYear, branchId, updatedScope, salaryPayments, 'Calculated', {
      reopenedBy: actor,
      reopenedAt: today,
      reopenReason: cleanReason,
    });

    logPayrollAudit({
      action: 'Payroll Reopened',
      actor,
      monthYear,
      branchName: branchLabel,
      remarks: `Reopened ${reopenable.length} unpaid payroll record(s). Reason: ${cleanReason}`,
    });

    showToast(
      'warning',
      `Reopened ${reopenable.length} unpaid payroll record(s) for ${monthYear} (${branchLabel}). Audit entry logged.`,
      'Payroll Reopened'
    );
    return true;
  };

  const prepareSalaryPayments: HRMSContextType['prepareSalaryPayments'] = (
    payrollIds,
    actorName,
    paymentModeOverride,
    paymentMethodOverride,
    companyBankAccountId,
    initialStatus = 'Prepared',
    batchRemarks
  ) => {
    if (!canManagePaymentsLogic()) {
      showToast('error', 'Only Finance and Super Admin can prepare salary payment batches.', 'Unauthorized Action');
      return [];
    }
    const nowIso = new Date().toISOString();
    const actor = actorName || activeRole;
    const selectedCompanyBank =
      companyBankAccounts.find((a) => a.id === companyBankAccountId && a.status === 'Active') ||
      companyBankAccounts.find((a) => a.isDefault && a.status === 'Active') ||
      companyBankAccounts.find((a) => a.status === 'Active');

    const firstMatchedPayroll = payroll.find((p) => payrollIds.includes(p.id));
    const batchPayPeriod = firstMatchedPayroll?.monthYear || getCurrentPayrollMonthLabel();
    const batchId = generatePaymentBatchId(batchPayPeriod, paymentBatches);

    const activePaymentPayrollIds = new Set(
      salaryPayments
        .filter((sp) => !['Rejected', 'Cancelled'].includes(sp.paymentStatus))
        .map((sp) => sp.payrollId)
    );

    const created: SalaryPaymentRecord[] = [];
    let skippedUnfinalized = 0;
    let skippedExisting = 0;
    let skippedMissingBank = 0;
    let skippedUnverifiedBank = 0;

    payrollIds.forEach((pid) => {
      const rec = payroll.find((p) => p.id === pid);
      if (!rec) return;
      // Strict Finalized / Locked Payroll gating (never allow Draft, Calculated, or Under Review)
      const eligibleForPayment =
        rec.status === 'Finalized' ||
        (rec.status === 'Approved' && rec.isFinalized === true);
      if (!eligibleForPayment) {
        skippedUnfinalized += 1;
        return;
      }
      if (activePaymentPayrollIds.has(rec.id)) {
        skippedExisting += 1;
        return;
      }
      const emp = employees.find((e) => e.id === rec.employeeId);
      const paymentMethod: SalaryPaymentMethod =
        paymentMethodOverride ||
        (emp ? resolveSalaryPaymentMethod(emp) : undefined) ||
        rec.salaryPaymentMethod ||
        'Bank Transfer';

      const isCash = paymentMethod === 'Cash';
      const isCheque = paymentMethod === 'Cheque';
      const isBank = paymentMethod === 'Bank Transfer';

      // Canonical Employee 360 bank check for Bank Transfer: require complete details AND Verified status
      const accountNumber = (emp?.accountNumber || '').trim();
      const rawBankName = (emp?.bankName || rec.bankName || '').trim();
      const rawIfsc = (emp?.ifscCode || rec.ifscCode || '').trim();
      const bankVerificationStatus = emp?.bankVerificationStatus || rec.bankVerificationStatus || 'Pending';

      if (isBank) {
        if (
          !rawBankName ||
          rawBankName === 'N/A' ||
          !accountNumber ||
          accountNumber === 'PENDING-KYC' ||
          !rawIfsc ||
          rawIfsc === 'N/A'
        ) {
          skippedMissingBank += 1;
          return;
        }
        if (bankVerificationStatus !== 'Verified') {
          skippedUnverifiedBank += 1;
          return;
        }
      }

      const paymentMode: PaymentMode = isCash
        ? 'Other'
        : isCheque
        ? 'Cheque'
        : paymentModeOverride || (emp?.paymentMode && emp.paymentMode !== 'Cheque' ? emp.paymentMode : undefined) || 'NEFT';

      // Preserve historical branch, bank, department, designation & salary snapshot at payment creation time
      const branchId = rec.branchId || rec.branch;
      const branchName = rec.branchName || getBranchNameById(branchId);

      const payment: SalaryPaymentRecord = {
        id: `SPAY-${Date.now().toString().slice(-6)}-${rec.employeeId.slice(-4)}-${created.length + 1}`,
        payrollId: rec.id,
        employeeId: rec.employeeId,
        employeeName: rec.employeeName,
        employeeCode: rec.employeeCode,
        department: rec.department,
        designation: rec.designation || emp?.designation,
        branch: branchId,
        branchId,
        branchName,
        payPeriod: rec.monthYear,
        grossSalary: rec.grossEarnings,
        totalEarnings: rec.grossEarnings,
        totalDeductions: rec.totalDeductions,
        netPayable: rec.netSalary,
        paymentMethod,
        bankName: isCash ? 'N/A' : rawBankName || emp?.chequeBankName || 'Not Specified',
        accountHolderName: emp?.accountHolderName || rec.accountHolderName || rec.employeeName,
        maskedAccountNumber: isCash
          ? 'N/A'
          : accountNumber
          ? maskAccountNumber(accountNumber)
          : rec.bankAccountMasked || 'N/A',
        ifscCode: isCash ? 'N/A' : rawIfsc || 'N/A',
        bankBranch: isCash ? 'N/A' : emp?.bankBranch || rec.bankBranch || 'Main Branch',
        accountType: isCash ? undefined : emp?.accountType || rec.accountType || 'Salary Account',
        bankVerificationStatusSnapshot: isCash ? undefined : bankVerificationStatus,
        paymentMode,
        paymentDate: undefined,
        utrNumber: undefined,
        bankReference: undefined,
        confirmationDate: undefined,
        cashPaymentDate: undefined,
        paidBy: isCash ? actor : undefined,
        receivedBy: isCash ? rec.employeeName : undefined,
        employeeAcknowledgement: false,
        receiptNumber: undefined,
        chequeNumber: undefined,
        chequeDate: undefined,
        chequeBankName: isCheque ? emp?.chequeBankName || selectedCompanyBank?.bankName || rawBankName || '' : undefined,
        companyBankAccountId: !isCash ? selectedCompanyBank?.id : undefined,
        companyBankName: !isCash ? selectedCompanyBank?.bankName : undefined,
        companyAccountMasked: !isCash && selectedCompanyBank ? maskAccountNumber(selectedCompanyBank.accountNumber) : undefined,
        paymentBatchId: batchId,
        paymentStatus: initialStatus,
        reconciliationStatus: 'Unreconciled',
        approvedBy: actor,
        approvedAt: nowIso.split('T')[0],
        processedBy: actor,
        remarks:
          batchRemarks?.trim() ||
          (isCash
            ? 'Cash salary payment prepared — awaiting handover, employee acknowledgement & receipt.'
            : isCheque
            ? 'Cheque salary payment prepared — awaiting cheque details & clearance confirmation.'
            : `Bank salary payment prepared in batch ${batchId} from ${selectedCompanyBank?.bankName || 'Company Bank'} (${selectedCompanyBank ? maskAccountNumber(selectedCompanyBank.accountNumber) : ''}) — awaiting bank upload & UTR confirmation.`),
        isLocked: false,
        createdAt: nowIso,
        updatedAt: nowIso,
        auditTrail: [
          {
            id: `PAUD-${Date.now()}-${rec.employeeId}`,
            action: initialStatus === 'Processing' ? 'Payment Processing Started' : 'Payment Batch Created',
            actor,
            actorRole: activeRole,
            timestamp: nowIso,
            previousStatus: 'Ready to Pay',
            newStatus: initialStatus,
            remarks: `Batch ${batchId} · ${rec.monthYear} · Method: ${paymentMethod}${isBank ? ` (${paymentMode}) · From ${selectedCompanyBank?.bankName || 'Company Bank'}` : ''} · Branch: ${branchName}`,
          },
        ],
      };
      created.push(payment);
      logTimeAttendanceAudit({
        action: 'PAYMENT_BRANCH_ASSIGNED',
        employeeId: rec.employeeId,
        employeeName: rec.employeeName,
        newBranchId: branchId,
        changedBy: actor,
        previousValue: rec.id,
        newValue: `${branchName} · ${paymentMethod} · ₹${rec.netSalary.toLocaleString('en-IN')}`,
        reason: `Salary payment prepared in batch ${batchId} for ${rec.monthYear} under branch ${branchName}`,
      });
    });

    if (created.length > 0) {
      const nextPayments = [...created, ...salaryPayments];
      setSalaryPayments(nextPayments);

      // Persist canonical PaymentBatch entity
      const uniqueBranches = Array.from(new Set(created.map((c) => c.branchId)));
      const batchMethod = created[0].paymentMethod;
      const newBatch: PaymentBatch = {
        id: batchId,
        payPeriod: batchPayPeriod,
        branchId: uniqueBranches.length === 1 ? uniqueBranches[0] : 'all',
        branchName: uniqueBranches.length === 1 ? created[0].branchName : 'All Branches',
        paymentMethod: batchMethod,
        companyBankAccountId: batchMethod !== 'Cash' ? selectedCompanyBank?.id : undefined,
        companyBankName: batchMethod !== 'Cash' ? selectedCompanyBank?.bankName : undefined,
        companyAccountMasked:
          batchMethod !== 'Cash' && selectedCompanyBank
            ? maskAccountNumber(selectedCompanyBank.accountNumber)
            : undefined,
        companyIfsc: batchMethod !== 'Cash' ? selectedCompanyBank?.ifscCode : undefined,
        paymentIds: created.map((c) => c.id),
        employeeCount: created.length,
        totalGross: created.reduce((s, c) => s + c.grossSalary, 0),
        totalDeductions: created.reduce((s, c) => s + c.totalDeductions, 0),
        totalNetPayable: created.reduce((s, c) => s + c.netPayable, 0),
        status: initialStatus === 'Processing' ? 'Processing' : 'Prepared',
        submittedToBankAt: initialStatus === 'Processing' ? nowIso : undefined,
        createdBy: actor,
        createdAt: nowIso,
        updatedAt: nowIso,
        remarks: batchRemarks?.trim(),
      };
      setPaymentBatches((prev) => [newBatch, ...prev]);

      // Update linked finalized PayrollRecords to Payment Processing
      const createdPayrollIds = new Set(created.map((c) => c.payrollId));
      const nextPayroll = payroll.map((rec) =>
        createdPayrollIds.has(rec.id) && rec.status === 'Finalized'
          ? { ...rec, status: 'Payment Processing' as const }
          : rec
      );
      setPayroll(nextPayroll);

      // Sync Pay Run summary & log audit trail
      const affectedMonths = Array.from(new Set(created.map((c) => c.payPeriod)));
      affectedMonths.forEach((m) => {
        const monthRecords = nextPayroll.filter((p) => p.monthYear === m);
        upsertPayrollRunSummary(m, 'all', monthRecords, nextPayments);
        logPayrollAudit({
          action: 'Payment Batch Created',
          actor,
          monthYear: m,
          branchName: newBatch.branchName,
          paymentBatchId: batchId,
          previousStatus: 'Ready to Pay',
          newStatus: newBatch.status,
          remarks: `Created payment batch ${batchId} for ${created.filter((c) => c.payPeriod === m).length} employee(s) · Net ₹${newBatch.totalNetPayable.toLocaleString('en-IN')} (${batchMethod}).${skippedUnverifiedBank > 0 ? ` Skipped ${skippedUnverifiedBank} unverified bank employee(s).` : ''}`,
        });
      });

      if (initialStatus !== 'Processing') {
        showToast(
          'success',
          `Created payment batch ${batchId} for ${created.length} employee(s).${skippedUnverifiedBank > 0 ? ` Skipped ${skippedUnverifiedBank} employee(s) whose bank account is not verified in Employee 360.` : ''}${skippedMissingBank > 0 ? ` Skipped ${skippedMissingBank} missing bank details.` : ''}`,
          'Payment Batch Created'
        );
      }
    } else if (skippedUnverifiedBank > 0) {
      showToast(
        'error',
        "Bank account is not verified. Verify the employee's bank details in Employee 360 before making payment.",
        'Bank Verification Required'
      );
    } else if (skippedMissingBank > 0) {
      showToast(
        'error',
        'Bank details (Bank Name, Account Number, IFSC) are required in Employee 360 → Bank & Statutory before making bank payment.',
        'Bank Details Required'
      );
    } else if (skippedUnfinalized > 0) {
      showToast(
        'warning',
        'Only Approved & Locked salaries (Ready to Pay) can enter Salary Payments.',
        'Payroll Must Be Locked'
      );
    } else if (skippedExisting > 0) {
      showToast('info', 'Selected payroll records already have active payment entries.', 'Payment Already Exists');
    }

    return created;
  };

  const approveSalaryPayment: HRMSContextType['approveSalaryPayment'] = (paymentId, actorName) => {
    if (!canManagePaymentsLogic()) {
      showToast('error', 'Only Finance and Super Admin can approve salary payment batches.', 'Unauthorized Action');
      return;
    }
    const nowIso = new Date().toISOString();
    const actor = actorName || activeRole;
    setSalaryPayments((prev) =>
      prev.map((sp) => {
        if (sp.id !== paymentId || sp.paymentStatus !== 'Pending' || sp.isLocked) return sp;
        return {
          ...sp,
          paymentStatus: 'Prepared',
          approvedBy: actor,
          approvedAt: nowIso.split('T')[0],
          updatedAt: nowIso,
          auditTrail: [
            {
              id: `PAUD-${Date.now()}`,
              action: 'Payment Prepared',
              actor,
              actorRole: activeRole,
              timestamp: nowIso,
              previousStatus: sp.paymentStatus,
              newStatus: 'Prepared',
            },
            ...(sp.auditTrail || []),
          ],
        };
      })
    );
    showToast('success', `Salary payment ${paymentId} prepared for disbursement.`, 'Payment Prepared');
  };

  const markBatchBankFileGenerated: HRMSContextType['markBatchBankFileGenerated'] = (
    batchId,
    format,
    fileName,
    actorName
  ) => {
    if (!canManagePaymentsLogic()) {
      showToast('error', 'Only Finance and Super Admin can generate bank payment upload files.', 'Unauthorized Action');
      return;
    }
    const nowIso = new Date().toISOString();
    const actor = actorName || activeRole;
    const batch = paymentBatches.find((b) => b.id === batchId);

    setPaymentBatches((prev) =>
      prev.map((b) =>
        b.id === batchId
          ? {
              ...b,
              bankFileFormat: format,
              bankFileName: fileName,
              bankFileGeneratedAt: nowIso,
              status: b.status === 'Prepared' ? 'Bank File Generated' : b.status,
              updatedAt: nowIso,
            }
          : b
      )
    );

    setSalaryPayments((prev) =>
      prev.map((sp) =>
        sp.paymentBatchId === batchId && !sp.isLocked
          ? {
              ...sp,
              bankFileFormat: format,
              bankFileName: fileName,
              bankFileGeneratedAt: nowIso,
              updatedAt: nowIso,
            }
          : sp
      )
    );

    logPayrollAudit({
      action: 'Bank File Generated',
      actor,
      monthYear: batch?.payPeriod || getCurrentPayrollMonthLabel(),
      branchName: batch?.branchName,
      paymentBatchId: batchId,
      previousStatus: batch?.status || 'Prepared',
      newStatus: batch?.status === 'Prepared' ? 'Bank File Generated' : batch?.status,
      remarks: `Generated ${fileName} (${format}) for batch ${batchId} (${batch?.employeeCount || 0} employee(s)).`,
    });
  };

  const submitPaymentBatchToBank: HRMSContextType['submitPaymentBatchToBank'] = (
    batchId,
    actorName
  ) => {
    if (!canManagePaymentsLogic()) {
      showToast('error', 'Only Finance and Super Admin can submit payment batches for bank processing.', 'Unauthorized Action');
      return false;
    }
    const batch = paymentBatches.find((b) => b.id === batchId);
    if (!batch) return false;

    const nowIso = new Date().toISOString();
    const actor = actorName || activeRole;
    let movedCount = 0;

    const nextPayments: SalaryPaymentRecord[] = salaryPayments.map((sp) => {
      if (
        sp.paymentBatchId === batchId &&
        !sp.isLocked &&
        ['Pending', 'Prepared', 'Approved'].includes(sp.paymentStatus)
      ) {
        movedCount += 1;
        return {
          ...sp,
          paymentStatus: 'Processing' as const,
          processedBy: actor,
          updatedAt: nowIso,
          auditTrail: [
            {
              id: `PAUD-${Date.now()}-${sp.employeeId}`,
              action: 'Payment Submitted to Bank',
              actor,
              actorRole: activeRole,
              timestamp: nowIso,
              previousStatus: sp.paymentStatus,
              newStatus: 'Processing',
              remarks: `Batch ${batchId} submitted for bank processing.`,
            },
            ...(sp.auditTrail || []),
          ],
        };
      }
      return sp;
    });

    if (movedCount === 0) {
      showToast('info', `No Prepared payments remaining to submit in batch ${batchId}.`, 'Batch Already Processing');
      return false;
    }

    setSalaryPayments(nextPayments);
    setPaymentBatches((prev) =>
      prev.map((b) =>
        b.id === batchId
          ? {
              ...b,
              status: 'Processing',
              submittedToBankAt: nowIso,
              updatedAt: nowIso,
            }
          : b
      )
    );

    logPayrollAudit({
      action: 'Payment Submitted',
      actor,
      monthYear: batch.payPeriod,
      branchName: batch.branchName,
      paymentBatchId: batchId,
      previousStatus: batch.status,
      newStatus: 'Processing',
      remarks: `Batch ${batchId} (${movedCount} payment(s)) marked Submitted / Processing at corporate bank portal.`,
    });

    showToast(
      'info',
      `Batch ${batchId} (${movedCount} payment(s)) moved to Processing. Record real UTRs once bank confirms transfer.`,
      'Batch Submitted to Bank'
    );
    return true;
  };

  const markSalaryPaymentProcessing: HRMSContextType['markSalaryPaymentProcessing'] = (
    paymentId,
    actorName
  ) => {
    if (!canManagePaymentsLogic()) {
      showToast('error', 'Only Finance and Super Admin can start salary payment processing.', 'Unauthorized Action');
      return;
    }
    const nowIso = new Date().toISOString();
    const actor = actorName || activeRole;
    const target = salaryPayments.find((sp) => sp.id === paymentId);
    if (!target || target.isLocked) return;

    const nextPayments: SalaryPaymentRecord[] = salaryPayments.map((sp) => {
      if (
        sp.id !== paymentId ||
        sp.isLocked ||
        !['Pending', 'Prepared', 'Approved', 'Failed', 'Returned'].includes(sp.paymentStatus)
      ) {
        return sp;
      }
      return {
        ...sp,
        paymentStatus: 'Processing' as const,
        processedBy: actor,
        failureReason: undefined,
        returnReason: undefined,
        updatedAt: nowIso,
        auditTrail: [
          {
            id: `PAUD-${Date.now()}`,
            action: 'Payment Submitted / Processing Started',
            actor,
            actorRole: activeRole,
            timestamp: nowIso,
            previousStatus: sp.paymentStatus,
            newStatus: 'Processing',
          },
          ...(sp.auditTrail || []),
        ],
      };
    });
    setSalaryPayments(nextPayments);
    if (target.paymentBatchId) {
      syncPaymentBatchesFromPayments(nextPayments, [target.paymentBatchId]);
    }
    logPayrollAudit({
      action: 'Payment Submitted',
      actor,
      monthYear: target.payPeriod,
      branchName: target.branchName,
      paymentId: target.id,
      paymentBatchId: target.paymentBatchId,
      payrollId: target.payrollId,
      employeeId: target.employeeId,
      employeeName: target.employeeName,
      previousStatus: target.paymentStatus,
      newStatus: 'Processing',
      remarks: `Payment moved to Processing (${target.paymentMethod}).`,
    });
    showToast('info', `Salary payment ${paymentId} moved to Processing.`, 'Payment Processing');
  };

  const findDuplicateUtrPayment = (utr: string, excludePaymentId: string): SalaryPaymentRecord | undefined => {
    const normalized = utr.trim().toUpperCase();
    if (!normalized) return undefined;
    return salaryPayments.find(
      (sp) =>
        sp.id !== excludePaymentId &&
        !['Rejected', 'Cancelled', 'Failed', 'Returned'].includes(sp.paymentStatus) &&
        (sp.utrNumber || '').trim().toUpperCase() === normalized
    );
  };

  const recordSalaryPayment: HRMSContextType['recordSalaryPayment'] = (
    paymentId,
    payload,
    actorName
  ) => {
    if (!canManagePaymentsLogic()) {
      showToast('error', 'Only Finance and Super Admin can record payment references/UTRs.', 'Unauthorized Action');
      return false;
    }
    const target = salaryPayments.find((sp) => sp.id === paymentId);
    if (!target) return false;
    if (target.paymentStatus === 'Paid' || target.isLocked) {
      showToast(
        'error',
        'Completed (Paid) salary payments are immutable and cannot be overwritten.',
        'Historical Record Locked'
      );
      return false;
    }

    const nowIso = new Date().toISOString();
    const actor = actorName || activeRole;
    const cleanUtr = payload.utrNumber !== undefined ? payload.utrNumber.trim().toUpperCase() : target.utrNumber;
    const cleanReceipt = payload.receiptNumber !== undefined ? payload.receiptNumber.trim().toUpperCase() : target.receiptNumber;
    const cleanBankRef = payload.bankReference !== undefined ? payload.bankReference.trim() : target.bankReference;

    if (target.paymentMethod === 'Bank Transfer' && cleanUtr) {
      const dup = findDuplicateUtrPayment(cleanUtr, paymentId);
      if (dup) {
        showToast(
          'error',
          `Duplicate UTR detected: ${cleanUtr} is already linked to payment ${dup.id} (${dup.employeeName}).`,
          'Duplicate UTR Blocked'
        );
        return false;
      }
    }

    const shouldMoveToUtrRecorded =
      target.paymentMethod === 'Bank Transfer' &&
      Boolean(cleanUtr) &&
      ['Pending', 'Prepared', 'Approved', 'Processing', 'UTR Recorded'].includes(target.paymentStatus);

    const nextStatus: SalaryPaymentStatus = shouldMoveToUtrRecorded ? 'UTR Recorded' : target.paymentStatus;

    const nextPayments: SalaryPaymentRecord[] = salaryPayments.map((sp) => {
      if (sp.id !== paymentId) return sp;
      return {
        ...sp,
        paymentStatus: nextStatus,
        utrRecordedAt: shouldMoveToUtrRecorded ? nowIso : sp.utrRecordedAt,
        reconciliationStatus: shouldMoveToUtrRecorded ? 'Matched' : sp.reconciliationStatus,
        paymentDate: payload.paymentDate ?? sp.paymentDate,
        paymentMode: payload.paymentMode ?? sp.paymentMode,
        utrNumber: cleanUtr,
        bankReference: cleanBankRef,
        cashPaymentDate: payload.cashPaymentDate ?? sp.cashPaymentDate,
        paidBy: payload.paidBy ?? sp.paidBy,
        receivedBy: payload.receivedBy ?? sp.receivedBy,
        employeeAcknowledgement: payload.employeeAcknowledgement ?? sp.employeeAcknowledgement,
        acknowledgedAt:
          payload.employeeAcknowledgement && !sp.acknowledgedAt ? nowIso.split('T')[0] : sp.acknowledgedAt,
        receiptNumber: cleanReceipt,
        chequeNumber: payload.chequeNumber !== undefined ? payload.chequeNumber.trim() : sp.chequeNumber,
        chequeDate: payload.chequeDate ?? sp.chequeDate,
        chequeBankName: payload.chequeBankName !== undefined ? payload.chequeBankName.trim() : sp.chequeBankName,
        remarks: payload.remarks !== undefined ? payload.remarks : sp.remarks,
        processedBy: actor,
        updatedAt: nowIso,
        auditTrail: [
          {
            id: `PAUD-${Date.now()}`,
            action:
              sp.paymentMethod === 'Cash'
                ? 'Cash Receipt Details Recorded'
                : sp.paymentMethod === 'Cheque'
                ? 'Cheque Details Recorded'
                : cleanUtr
                ? 'UTR Added'
                : 'Bank Transfer Details Recorded',
            actor,
            actorRole: activeRole,
            timestamp: nowIso,
            previousStatus: sp.paymentStatus,
            newStatus: nextStatus,
            remarks:
              sp.paymentMethod === 'Cash'
                ? `Receipt: ${cleanReceipt || 'Pending'} · Received By: ${payload.receivedBy || sp.receivedBy || sp.employeeName}`
                : sp.paymentMethod === 'Cheque'
                ? `Cheque #: ${payload.chequeNumber || sp.chequeNumber || 'Pending'}`
                : cleanUtr
                ? `UTR: ${cleanUtr}${cleanBankRef ? ` · Bank Ref: ${cleanBankRef}` : ''}`
                : payload.remarks,
          },
          ...(sp.auditTrail || []),
        ],
      };
    });
    setSalaryPayments(nextPayments);
    if (target.paymentBatchId) {
      syncPaymentBatchesFromPayments(nextPayments, [target.paymentBatchId]);
    }

    if (target.paymentMethod === 'Bank Transfer' && cleanUtr) {
      logPayrollAudit({
        action: 'UTR Added',
        actor,
        monthYear: target.payPeriod,
        branchName: target.branchName,
        paymentId: target.id,
        paymentBatchId: target.paymentBatchId,
        payrollId: target.payrollId,
        employeeId: target.employeeId,
        employeeName: target.employeeName,
        previousStatus: target.paymentStatus,
        newStatus: nextStatus,
        remarks: `UTR ${cleanUtr} recorded (${payload.paymentMode || target.paymentMode}).${cleanBankRef ? ` Ref: ${cleanBankRef}` : ''}`,
      });
    }

    showToast('success', `Payment details saved for ${paymentId}.`, 'Payment Details Recorded');
    return true;
  };

  const markSalaryPaymentPaid: HRMSContextType['markSalaryPaymentPaid'] = (
    paymentId,
    payload,
    actorName
  ) => {
    if (!canManagePaymentsLogic()) {
      showToast('error', 'Only Finance and Super Admin can confirm salary payments as Paid.', 'Unauthorized Action');
      return false;
    }
    const target = salaryPayments.find((sp) => sp.id === paymentId);
    if (!target) return false;

    if (
      target.paymentStatus === 'Paid' ||
      target.isLocked ||
      salaryPayments.some((sp) => sp.payrollId === target.payrollId && sp.paymentStatus === 'Paid')
    ) {
      showToast('warning', 'This salary payment is already Paid and locked.', 'Duplicate Payment Blocked');
      return false;
    }

    if (!['Pending', 'Prepared', 'Approved', 'Processing', 'UTR Recorded'].includes(target.paymentStatus)) {
      showToast(
        'warning',
        'Failed or Returned payments cannot be marked Paid directly. Retry or re-process the payment first.',
        'Invalid Lifecycle Transition'
      );
      return false;
    }

    const emp = employees.find((e) => e.id === target.employeeId);
    const method: SalaryPaymentMethod = payload.paymentMethod || target.paymentMethod || 'Bank Transfer';
    const nowIso = new Date().toISOString();
    const paidDate = payload.cashPaymentDate || payload.paymentDate || nowIso.split('T')[0];
    const confirmationDate = nowIso.split('T')[0];
    const actor = actorName || activeRole;

    // Resolve company bank account if Bank Transfer / Cheque
    const chosenCompanyBank =
      companyBankAccounts.find((a) => a.id === payload.companyBankAccountId && a.status === 'Active') ||
      companyBankAccounts.find((a) => a.id === target.companyBankAccountId && a.status === 'Active') ||
      companyBankAccounts.find((a) => a.isDefault && a.status === 'Active') ||
      companyBankAccounts.find((a) => a.status === 'Active');

    // Canonical Employee 360 bank details (snapshot preserved on payment record)
    const canonicalBankName = (emp?.bankName || (target.bankName !== 'N/A' ? target.bankName : '') || '').trim();
    const canonicalAccountNumber = (emp?.accountNumber || '').trim();
    const canonicalMaskedAccount =
      canonicalAccountNumber && canonicalAccountNumber !== 'PENDING-KYC'
        ? maskAccountNumber(canonicalAccountNumber)
        : target.maskedAccountNumber !== 'N/A'
        ? target.maskedAccountNumber
        : '';
    const canonicalIfsc = (emp?.ifscCode || (target.ifscCode !== 'N/A' ? target.ifscCode : '') || '').trim();

    // Method-specific strict confirmation validation — NEVER fabricate UTR or Receipt
    const cleanUtr = (payload.utrNumber || target.utrNumber || '').trim().toUpperCase();
    const cleanBankRef = (payload.bankReference || target.bankReference || '').trim();
    const cleanReceipt = (payload.receiptNumber || target.receiptNumber || '').trim().toUpperCase();
    const cleanChequeNo = (payload.chequeNumber || target.chequeNumber || '').trim();
    const cleanChequeBank = (payload.chequeBankName || target.chequeBankName || chosenCompanyBank?.bankName || canonicalBankName || '').trim();
    const cleanPaidBy = (payload.paidBy || actor).trim();
    const cleanReceivedBy = (payload.receivedBy || target.employeeName).trim();

    if (method === 'Bank Transfer') {
      const empBankStatus = emp?.bankVerificationStatus || target.bankVerificationStatusSnapshot || 'Pending';
      if (!canonicalBankName || canonicalBankName === 'N/A' || !canonicalMaskedAccount || !canonicalIfsc || canonicalIfsc === 'N/A') {
        showToast(
          'error',
          'Valid employee bank details in Employee 360 → Bank & Statutory are required before confirming Bank Transfer.',
          'Bank Details Required'
        );
        return false;
      }
      if (empBankStatus !== 'Verified') {
        showToast(
          'error',
          "Bank account is not verified. Verify the employee's bank details in Employee 360 before making payment.",
          'Bank Verification Required'
        );
        return false;
      }
      if (!cleanUtr) {
        showToast(
          'error',
          'A valid manually entered UTR / Transaction ID is required before marking a Bank Transfer payment as Paid.',
          'UTR Required'
        );
        return false;
      }
      const dupUtr = findDuplicateUtrPayment(cleanUtr, paymentId);
      if (dupUtr) {
        showToast(
          'error',
          `Duplicate UTR detected: ${cleanUtr} is already used by payment ${dupUtr.id} (${dupUtr.employeeName}).`,
          'Duplicate UTR Blocked'
        );
        return false;
      }
    } else if (method === 'Cash') {
      if (!cleanReceipt) {
        showToast(
          'error',
          'A valid Cash Receipt Number is required before marking a Cash salary payment as Paid.',
          'Receipt Number Required'
        );
        return false;
      }
      if (!payload.employeeAcknowledgement) {
        showToast(
          'error',
          'Employee Acknowledgement confirmation is required before marking a Cash salary payment as Paid.',
          'Acknowledgement Required'
        );
        return false;
      }
    } else if (method === 'Cheque') {
      if (!cleanChequeNo) {
        showToast(
          'error',
          'Cheque Number is required before confirming a Cheque salary payment as Paid.',
          'Cheque Number Required'
        );
        return false;
      }
    } else {
      if (!cleanUtr && !cleanReceipt) {
        showToast(
          'error',
          'Please enter a payment reference or receipt number before marking Paid.',
          'Reference Required'
        );
        return false;
      }
    }

    const finalMode: PaymentMode =
      method === 'Cash'
        ? 'Other'
        : method === 'Cheque'
        ? 'Cheque'
        : payload.paymentMode || (target.paymentMode !== 'Other' && target.paymentMode !== 'Cheque' ? target.paymentMode : 'NEFT');

    const confirmationSummary =
      method === 'Cash'
        ? `Cash Paid · Receipt: ${cleanReceipt} · Paid By: ${cleanPaidBy} · Received By: ${cleanReceivedBy} · Acknowledged`
        : method === 'Cheque'
        ? `Cheque Cleared & Paid · Cheque #: ${cleanChequeNo} · Bank: ${cleanChequeBank || 'Company Bank'} · Date: ${payload.chequeDate || paidDate}`
        : `Bank Confirmed & Paid · UTR: ${cleanUtr}${cleanBankRef ? ` · Bank Ref: ${cleanBankRef}` : ''} · Mode: ${finalMode} · Date: ${paidDate}`;

    const nextPayments: SalaryPaymentRecord[] = salaryPayments.map((sp) => {
      if (sp.id !== paymentId) return sp;
      return {
        ...sp,
        paymentMethod: method,
        paymentStatus: 'Paid' as const,
        reconciliationStatus: 'Matched' as const,
        reconciledAt: sp.reconciledAt || nowIso,
        reconciledBy: sp.reconciledBy || actor,
        isLocked: true,
        paidAt: nowIso,
        confirmationDate,
        utrNumber: method === 'Bank Transfer' || method === 'Other' ? cleanUtr || undefined : undefined,
        bankReference: method === 'Bank Transfer' ? cleanBankRef || undefined : undefined,
        utrRecordedAt: method === 'Bank Transfer' ? sp.utrRecordedAt || nowIso : sp.utrRecordedAt,
        paymentDate: paidDate,
        paymentMode: finalMode,
        cashPaymentDate: method === 'Cash' ? paidDate : undefined,
        paidBy: method === 'Cash' ? cleanPaidBy : actor,
        receivedBy: method === 'Cash' ? cleanReceivedBy : sp.receivedBy,
        employeeAcknowledgement: method === 'Cash' ? true : false,
        acknowledgedAt: method === 'Cash' ? paidDate : undefined,
        receiptNumber: method === 'Cash' || method === 'Other' ? cleanReceipt || undefined : undefined,
        chequeNumber: method === 'Cheque' ? cleanChequeNo : undefined,
        chequeDate: method === 'Cheque' ? payload.chequeDate || paidDate : undefined,
        chequeBankName: method === 'Cheque' ? cleanChequeBank : undefined,
        companyBankAccountId: method !== 'Cash' ? chosenCompanyBank?.id : undefined,
        companyBankName: method !== 'Cash' ? chosenCompanyBank?.bankName : undefined,
        companyAccountMasked:
          method !== 'Cash' && chosenCompanyBank
            ? maskAccountNumber(chosenCompanyBank.accountNumber)
            : undefined,
        bankName: method === 'Cash' ? 'N/A' : method === 'Cheque' ? cleanChequeBank || canonicalBankName || 'N/A' : canonicalBankName,
        accountHolderName: emp?.accountHolderName || sp.accountHolderName || sp.employeeName,
        maskedAccountNumber: method === 'Cash' ? 'N/A' : canonicalMaskedAccount || 'N/A',
        ifscCode: method === 'Cash' ? 'N/A' : canonicalIfsc || 'N/A',
        bankVerificationStatusSnapshot: method === 'Cash' ? undefined : 'Verified',
        processedBy: actor,
        remarks: payload.remarks !== undefined && payload.remarks.trim() ? payload.remarks.trim() : sp.remarks,
        failureReason: undefined,
        returnReason: undefined,
        updatedAt: nowIso,
        auditTrail: [
          {
            id: `PAUD-${Date.now()}`,
            action: 'Payment Confirmed (Paid & Locked)',
            actor,
            actorRole: activeRole,
            timestamp: nowIso,
            previousStatus: sp.paymentStatus,
            newStatus: 'Paid',
            remarks: confirmationSummary,
          },
          ...(sp.auditTrail || []),
        ],
      };
    });
    setSalaryPayments(nextPayments);
    if (target.paymentBatchId) {
      syncPaymentBatchesFromPayments(nextPayments, [target.paymentBatchId]);
    }

    // Sync linked PayrollRecord status to Paid with actual paymentDate
    const nextPayroll: PayrollRecord[] = payroll.map((rec) =>
      rec.id === target.payrollId
        ? {
            ...rec,
            status: 'Paid' as const,
            disbursementDate: paidDate,
            salaryPaymentMethod: method,
            paymentMode: finalMode,
            isFinalized: true,
          }
        : rec
    );
    setPayroll(nextPayroll);

    // Sync Pay Run status (Partially Paid vs Paid)
    const monthRecords = nextPayroll.filter((p) => p.monthYear === target.payPeriod);
    upsertPayrollRunSummary(target.payPeriod, 'all', monthRecords, nextPayments);

    logPayrollAudit({
      action: method === 'Cash' ? 'Cash Payment Recorded' : 'Payment Confirmed',
      actor,
      monthYear: target.payPeriod,
      branchName: target.branchName,
      paymentId: target.id,
      paymentBatchId: target.paymentBatchId,
      payrollId: target.payrollId,
      employeeId: target.employeeId,
      employeeName: target.employeeName,
      previousStatus: target.paymentStatus,
      newStatus: 'Paid',
      remarks: confirmationSummary,
    });

    emitHrmsNotification({
      dedupeKey: `salary-paid-emp:${target.id}:${cleanUtr || cleanReceipt || cleanChequeNo}`,
      category: 'Payroll',
      title: `Salary Paid (${method})`,
      message:
        method === 'Cash'
          ? `Your ${target.payPeriod} salary (₹${target.netPayable.toLocaleString('en-IN')}) was paid in Cash. Receipt: ${cleanReceipt}.`
          : method === 'Cheque'
          ? `Your ${target.payPeriod} salary (₹${target.netPayable.toLocaleString('en-IN')}) was paid by Cheque #${cleanChequeNo}.`
          : `Your ${target.payPeriod} salary (₹${target.netPayable.toLocaleString('en-IN')}) was paid via ${finalMode}. UTR: ${cleanUtr}.`,
      recipientUserIds: [target.employeeId],
      requiredModule: 'payroll',
      subjectEmployeeId: target.employeeId,
      targetModule: 'payroll',
      severity: 'success',
    });

    showToast(
      'success',
      `Salary payment ${paymentId} confirmed as Paid (${method === 'Cash' ? `Receipt: ${cleanReceipt}` : method === 'Cheque' ? `Cheque #${cleanChequeNo}` : `UTR: ${cleanUtr}`}).`,
      'Payment Confirmed (Paid)'
    );
    return true;
  };

  const markSalaryPaymentFailed: HRMSContextType['markSalaryPaymentFailed'] = (
    paymentId,
    reason,
    actorName
  ) => {
    if (!canManagePaymentsLogic()) {
      showToast('error', 'Only Finance and Super Admin can update payment failure status.', 'Unauthorized Action');
      return;
    }
    const target = salaryPayments.find((sp) => sp.id === paymentId);
    if (!target || target.paymentStatus === 'Paid' || target.isLocked) return;

    const nowIso = new Date().toISOString();
    const actor = actorName || activeRole;
    const cleanReason = reason.trim() || 'Bank transfer failed / rejected';

    const nextPayments: SalaryPaymentRecord[] = salaryPayments.map((sp) => {
      if (sp.id !== paymentId) return sp;
      return {
        ...sp,
        paymentStatus: 'Failed' as const,
        reconciliationStatus: 'Failed' as const,
        failureReason: cleanReason,
        processedBy: actor,
        updatedAt: nowIso,
        auditTrail: [
          {
            id: `PAUD-${Date.now()}`,
            action: 'Payment Failed',
            actor,
            actorRole: activeRole,
            timestamp: nowIso,
            previousStatus: sp.paymentStatus,
            newStatus: 'Failed',
            remarks: cleanReason,
          },
          ...(sp.auditTrail || []),
        ],
      };
    });
    setSalaryPayments(nextPayments);
    if (target.paymentBatchId) {
      syncPaymentBatchesFromPayments(nextPayments, [target.paymentBatchId]);
    }
    logPayrollAudit({
      action: 'Payment Failed',
      actor,
      monthYear: target.payPeriod,
      branchName: target.branchName,
      paymentId: target.id,
      paymentBatchId: target.paymentBatchId,
      payrollId: target.payrollId,
      employeeId: target.employeeId,
      employeeName: target.employeeName,
      previousStatus: target.paymentStatus,
      newStatus: 'Failed',
      remarks: cleanReason,
    });
    showToast('warning', `Salary payment ${paymentId} marked Failed (NOT Paid).`, 'Payment Failed');
  };

  const markSalaryPaymentReturned: HRMSContextType['markSalaryPaymentReturned'] = (
    paymentId,
    reason,
    actorName
  ) => {
    if (!canManagePaymentsLogic()) {
      showToast('error', 'Only Finance and Super Admin can record returned payments.', 'Unauthorized Action');
      return;
    }
    const target = salaryPayments.find((sp) => sp.id === paymentId);
    if (!target || target.paymentStatus === 'Paid' || target.isLocked) return;

    const nowIso = new Date().toISOString();
    const actor = actorName || activeRole;
    const cleanReason = reason.trim() || 'Transaction returned by beneficiary bank';

    const nextPayments: SalaryPaymentRecord[] = salaryPayments.map((sp) => {
      if (sp.id !== paymentId) return sp;
      return {
        ...sp,
        paymentStatus: 'Returned' as const,
        reconciliationStatus: 'Returned' as const,
        returnReason: cleanReason,
        failureReason: cleanReason,
        processedBy: actor,
        updatedAt: nowIso,
        auditTrail: [
          {
            id: `PAUD-${Date.now()}`,
            action: 'Payment Returned',
            actor,
            actorRole: activeRole,
            timestamp: nowIso,
            previousStatus: sp.paymentStatus,
            newStatus: 'Returned',
            remarks: cleanReason,
          },
          ...(sp.auditTrail || []),
        ],
      };
    });
    setSalaryPayments(nextPayments);
    if (target.paymentBatchId) {
      syncPaymentBatchesFromPayments(nextPayments, [target.paymentBatchId]);
    }
    logPayrollAudit({
      action: 'Payment Returned',
      actor,
      monthYear: target.payPeriod,
      branchName: target.branchName,
      paymentId: target.id,
      paymentBatchId: target.paymentBatchId,
      payrollId: target.payrollId,
      employeeId: target.employeeId,
      employeeName: target.employeeName,
      previousStatus: target.paymentStatus,
      newStatus: 'Returned',
      remarks: cleanReason,
    });
    showToast('warning', `Salary payment ${paymentId} marked Returned (NOT Paid).`, 'Payment Returned');
  };

  const reconcileSalaryPayments: HRMSContextType['reconcileSalaryPayments'] = (
    entries,
    actorName
  ) => {
    if (!canManagePaymentsLogic()) {
      showToast('error', 'Only Finance and Super Admin can reconcile salary payments.', 'Unauthorized Action');
      return { matched: 0, failed: 0, returned: 0, unmatched: entries.length, duplicateUtrs: 0 };
    }
    const nowIso = new Date().toISOString();
    const todayDate = nowIso.split('T')[0];
    const actor = actorName || activeRole;

    let matched = 0;
    let failed = 0;
    let returned = 0;
    let unmatched = 0;
    let duplicateUtrs = 0;

    // Track used UTRs across existing active payments + this reconciliation pass
    const usedUtrs = new Map<string, string>();
    salaryPayments.forEach((sp) => {
      if (!['Rejected', 'Cancelled', 'Failed', 'Returned'].includes(sp.paymentStatus) && sp.utrNumber) {
        usedUtrs.set(sp.utrNumber.trim().toUpperCase(), sp.id);
      }
    });

    const entryByPaymentId = new Map<string, (typeof entries)[number]>();
    entries.forEach((entry) => {
      const target = salaryPayments.find((sp) => sp.id === entry.paymentId);
      if (!target || target.isLocked || target.paymentStatus === 'Paid') {
        unmatched += 1;
        return;
      }
      if (entry.status === 'Matched') {
        const cleanUtr = (entry.utrNumber || '').trim().toUpperCase();
        if (!cleanUtr) {
          unmatched += 1;
          return;
        }
        const existingOwner = usedUtrs.get(cleanUtr);
        if (existingOwner && existingOwner !== target.id) {
          duplicateUtrs += 1;
          return;
        }
        usedUtrs.set(cleanUtr, target.id);
      }
      entryByPaymentId.set(target.id, entry);
    });

    const touchedBatchIds = new Set<string>();
    const nextPayments: SalaryPaymentRecord[] = salaryPayments.map((sp) => {
      const entry = entryByPaymentId.get(sp.id);
      if (!entry) return sp;
      if (sp.paymentBatchId) touchedBatchIds.add(sp.paymentBatchId);

      if (entry.status === 'Matched') {
        matched += 1;
        const cleanUtr = (entry.utrNumber || '').trim().toUpperCase();
        return {
          ...sp,
          paymentStatus: 'UTR Recorded' as const,
          reconciliationStatus: 'Matched' as const,
          utrNumber: cleanUtr,
          bankReference: entry.bankReference?.trim() || sp.bankReference,
          paymentDate: entry.paymentDate || sp.paymentDate || todayDate,
          utrRecordedAt: nowIso,
          reconciledAt: nowIso,
          reconciledBy: actor,
          failureReason: undefined,
          returnReason: undefined,
          remarks: entry.remarks?.trim() || sp.remarks,
          updatedAt: nowIso,
          auditTrail: [
            {
              id: `PAUD-${Date.now()}-${sp.employeeId}`,
              action: 'Reconciled (UTR Matched)',
              actor,
              actorRole: activeRole,
              timestamp: nowIso,
              previousStatus: sp.paymentStatus,
              newStatus: 'UTR Recorded',
              remarks: `UTR: ${cleanUtr}${entry.bankReference ? ` · Ref: ${entry.bankReference}` : ''}`,
            },
            ...(sp.auditTrail || []),
          ],
        };
      }

      if (entry.status === 'Returned') {
        returned += 1;
        const reason = entry.remarks?.trim() || 'Returned during bank reconciliation';
        return {
          ...sp,
          paymentStatus: 'Returned' as const,
          reconciliationStatus: 'Returned' as const,
          returnReason: reason,
          failureReason: reason,
          reconciledAt: nowIso,
          reconciledBy: actor,
          updatedAt: nowIso,
          auditTrail: [
            {
              id: `PAUD-${Date.now()}-${sp.employeeId}`,
              action: 'Reconciled (Returned)',
              actor,
              actorRole: activeRole,
              timestamp: nowIso,
              previousStatus: sp.paymentStatus,
              newStatus: 'Returned',
              remarks: reason,
            },
            ...(sp.auditTrail || []),
          ],
        };
      }

      failed += 1;
      const reason = entry.remarks?.trim() || 'Failed during bank reconciliation';
      return {
        ...sp,
        paymentStatus: 'Failed' as const,
        reconciliationStatus: 'Failed' as const,
        failureReason: reason,
        reconciledAt: nowIso,
        reconciledBy: actor,
        updatedAt: nowIso,
        auditTrail: [
          {
            id: `PAUD-${Date.now()}-${sp.employeeId}`,
            action: 'Reconciled (Failed)',
            actor,
            actorRole: activeRole,
            timestamp: nowIso,
            previousStatus: sp.paymentStatus,
            newStatus: 'Failed',
            remarks: reason,
          },
          ...(sp.auditTrail || []),
        ],
      };
    });

    if (matched + failed + returned > 0) {
      setSalaryPayments(nextPayments);
      syncPaymentBatchesFromPayments(nextPayments, Array.from(touchedBatchIds));

      const firstBatchId = Array.from(touchedBatchIds)[0];
      const firstBatch = paymentBatches.find((b) => b.id === firstBatchId);
      logPayrollAudit({
        action: 'Payment Reconciled',
        actor,
        monthYear: firstBatch?.payPeriod || getCurrentPayrollMonthLabel(),
        branchName: firstBatch?.branchName,
        paymentBatchId: firstBatchId,
        remarks: `Reconciled bank response: ${matched} UTR Matched, ${failed} Failed, ${returned} Returned${duplicateUtrs > 0 ? `, ${duplicateUtrs} Duplicate UTR(s) skipped` : ''}.`,
      });
    }

    showToast(
      duplicateUtrs > 0 ? 'warning' : 'success',
      `Reconciliation complete: ${matched} UTR Recorded, ${failed} Failed, ${returned} Returned${duplicateUtrs > 0 ? ` (${duplicateUtrs} duplicate UTR skipped)` : ''}. Confirm matched payments to mark Paid.`,
      'Batch Reconciled'
    );

    return { matched, failed, returned, unmatched, duplicateUtrs };
  };

  const retryFailedSalaryPayment: HRMSContextType['retryFailedSalaryPayment'] = (
    paymentId,
    actorName
  ) => {
    if (!canManagePaymentsLogic()) {
      showToast('error', 'Only Finance and Super Admin can retry failed or returned payments.', 'Unauthorized Action');
      return;
    }
    const target = salaryPayments.find((sp) => sp.id === paymentId);
    if (!target || !['Failed', 'Returned'].includes(target.paymentStatus)) return;

    const emp = employees.find((e) => e.id === target.employeeId);
    if (target.paymentMethod === 'Bank Transfer' && (emp?.bankVerificationStatus || 'Pending') !== 'Verified') {
      showToast(
        'error',
        "Bank account is not verified. Verify the employee's bank details in Employee 360 before retrying bank payment.",
        'Bank Verification Required'
      );
      return;
    }

    const nowIso = new Date().toISOString();
    const actor = actorName || activeRole;
    const nextPayments: SalaryPaymentRecord[] = salaryPayments.map((sp) => {
      if (sp.id !== paymentId) return sp;
      return {
        ...sp,
        paymentStatus: 'Prepared' as const,
        reconciliationStatus: 'Unreconciled' as const,
        failureReason: undefined,
        returnReason: undefined,
        bankName: sp.paymentMethod === 'Cash' ? 'N/A' : emp?.bankName || sp.bankName,
        accountHolderName: emp?.accountHolderName || sp.accountHolderName,
        maskedAccountNumber:
          sp.paymentMethod === 'Cash'
            ? 'N/A'
            : emp?.accountNumber
            ? maskAccountNumber(emp.accountNumber)
            : sp.maskedAccountNumber,
        ifscCode: sp.paymentMethod === 'Cash' ? 'N/A' : emp?.ifscCode || sp.ifscCode,
        bankBranch: sp.paymentMethod === 'Cash' ? 'N/A' : emp?.bankBranch || sp.bankBranch,
        paymentMode: sp.paymentMethod === 'Cash' ? 'Other' : emp?.paymentMode || sp.paymentMode,
        processedBy: actor,
        updatedAt: nowIso,
        auditTrail: [
          {
            id: `PAUD-${Date.now()}`,
            action: `Retried ${sp.paymentStatus} Payment`,
            actor,
            actorRole: activeRole,
            timestamp: nowIso,
            previousStatus: sp.paymentStatus,
            newStatus: 'Prepared',
            remarks: 'Re-queued with latest verified Employee 360 bank details',
          },
          ...(sp.auditTrail || []),
        ],
      };
    });
    setSalaryPayments(nextPayments);
    if (target.paymentBatchId) {
      syncPaymentBatchesFromPayments(nextPayments, [target.paymentBatchId]);
    }
    showToast('info', `${target.paymentStatus} payment ${paymentId} reset to Prepared for retry.`, 'Payment Retry Queued');
  };

  const updateSalaryPaymentTerminalStatus: HRMSContextType['updateSalaryPaymentTerminalStatus'] = (
    paymentId,
    status,
    reason,
    actorName
  ) => {
    const nowIso = new Date().toISOString();
    const actor = actorName || activeRole;
    setSalaryPayments((prev) =>
      prev.map((sp) => {
        if (sp.id !== paymentId || sp.paymentStatus === 'Paid') return sp;
        return {
          ...sp,
          paymentStatus: status,
          remarks: reason || sp.remarks,
          processedBy: actor,
          updatedAt: nowIso,
          auditTrail: [
            {
              id: `PAUD-${Date.now()}`,
              action: `Payment ${status}`,
              actor,
              timestamp: nowIso,
              remarks: reason,
            },
            ...(sp.auditTrail || []),
          ],
        };
      })
    );
    showToast('warning', `Salary payment ${paymentId} marked ${status}.`, `Payment ${status}`);
  };

  const addAllowanceRule: HRMSContextType['addAllowanceRule'] = (rule) => {
    const newItem: AllowanceRule = {
      ...rule,
      id: `ALW-${String(allowanceRules.length + 1).padStart(2, '0')}`,
      code: rule.code.toUpperCase().replace(/\s+/g, '_'),
    };
    setAllowanceRules((prev) => [...prev, newItem]);
    logPayrollAudit({
      action: 'Allowance Changed',
      actor: getActorDisplayName(),
      monthYear: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      newStatus: 'Active',
      remarks: `Created allowance rule ${newItem.name} (${newItem.code}) — ${newItem.percentage}${newItem.monthlyAmount ? ` (₹${newItem.monthlyAmount.toLocaleString('en-IN')}/mo)` : ''}, ${newItem.taxable}.`,
    });
    showToast('success', `Allowance component "${newItem.name}" (${newItem.code}) added to salary rules.`, 'Component Configured');
    return newItem;
  };

  const updateAllowanceRule: HRMSContextType['updateAllowanceRule'] = (id, updates) => {
    const target = allowanceRules.find((r) => r.id === id);
    setAllowanceRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...updates } : r)));
    logPayrollAudit({
      action: 'Allowance Changed',
      actor: getActorDisplayName(),
      monthYear: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      remarks: `Updated allowance rule ${target?.name || id} (${target?.code || id}).`,
    });
    showToast('success', 'Allowance rule updated.', 'Rule Updated');
  };

  const deleteAllowanceRule: HRMSContextType['deleteAllowanceRule'] = (id) => {
    if (id === 'ALW-01' || id === 'ALW-02') {
      showToast('warning', 'Statutory PF and HRA components cannot be deleted.', 'Action Protected');
      return;
    }
    const target = allowanceRules.find((r) => r.id === id);
    setAllowanceRules((prev) => prev.filter((item) => item.id !== id));
    logPayrollAudit({
      action: 'Allowance Changed',
      actor: getActorDisplayName(),
      monthYear: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      remarks: `Removed allowance rule ${target?.name || id}.`,
    });
    showToast('info', `Component "${target?.name || id}" removed from salary structures.`, 'Component Deleted');
  };

  const addEmployeeExpense: HRMSContextType['addEmployeeExpense'] = (expense) => {
    const newExp: EmployeeExpenseRecord = {
      ...expense,
      id: `EXP-${Date.now().toString().slice(-4)}`,
    };
    setEmployeeExpenses((prev) => [newExp, ...prev]);
    return newExp;
  };

  const updateEmployeeExpenseStatus: HRMSContextType['updateEmployeeExpenseStatus'] = (id, status) => {
    const callerRole = resolveRbacRoleKey(activeRole);
    const canApproveExpense =
      callerRole === 'super_admin' ||
      callerRole === 'finance_manager' ||
      checkRolePermission(rolePermissions, activeRole, 'expenses_loans', 'approve') ||
      checkRolePermission(rolePermissions, activeRole, 'expenses_loans', 'edit');
    if (!canApproveExpense) {
      showToast('error', 'Only Finance, HR, or Super Admin can approve, reject, or reimburse expenses.', 'Unauthorized Action');
      return;
    }
    const target = employeeExpenses.find((e) => e.id === id);
    if (!target) return;
    setEmployeeExpenses((prev) => prev.map((e) => (e.id === id ? { ...e, status } : e)));
    if (status === 'Approved' || status === 'Rejected' || status === 'Reimbursed') {
      logPayrollAudit({
        action: status === 'Rejected' ? 'Expense Rejected' : 'Expense Approved',
        actor: getActorDisplayName(),
        monthYear: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        employeeId: target.employeeId,
        employeeName: target.emp,
        branchName: target.branchName,
        previousStatus: target.status,
        newStatus: status,
        remarks: `Expense ${id} (${target.category}, ₹${target.amount.toLocaleString('en-IN')}) marked ${status}.`,
      });
    }
  };

  const addEmployeeLoan: HRMSContextType['addEmployeeLoan'] = (loan) => {
    const newLoan: EmployeeLoanRecord = {
      ...loan,
      id: `LN-${new Date().getFullYear()}-${String(employeeLoans.length + 1).padStart(2, '0')}`,
      appliedPayrollMonths: loan.appliedPayrollMonths || [],
    };
    setEmployeeLoans((prev) => [newLoan, ...prev]);
    logPayrollAudit({
      action: 'Loan Created',
      actor: getActorDisplayName(),
      monthYear: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      employeeId: newLoan.employeeId,
      employeeName: newLoan.emp,
      branchName: newLoan.branchName,
      newStatus: newLoan.status,
      remarks: `${newLoan.type} ${newLoan.id} for ₹${newLoan.totalAmount.toLocaleString('en-IN')} (EMI ₹${newLoan.monthlyEmi.toLocaleString('en-IN')}/mo).`,
    });
    return newLoan;
  };

  const updateEmployeeLoanStatus: HRMSContextType['updateEmployeeLoanStatus'] = (
    id,
    status,
    actorName
  ) => {
    const callerRole = resolveRbacRoleKey(activeRole);
    const canManageLoan =
      callerRole === 'super_admin' ||
      callerRole === 'finance_manager' ||
      checkRolePermission(rolePermissions, activeRole, 'expenses_loans', 'approve') ||
      checkRolePermission(rolePermissions, activeRole, 'expenses_loans', 'edit');
    if (!canManageLoan) {
      showToast('error', 'Only Finance or Super Admin can approve or update employee loan status.', 'Unauthorized Action');
      return;
    }
    const today = new Date().toISOString().split('T')[0];
    const target = employeeLoans.find((l) => l.id === id);
    if (!target) return;
    const resolvedActor = actorName || getActorDisplayName();
    setEmployeeLoans((prev) =>
      prev.map((l) =>
        l.id === id
          ? {
              ...l,
              status,
              approvedBy: status === 'Active' || status === 'Approved' ? resolvedActor : l.approvedBy,
              approvalDate: status === 'Active' || status === 'Approved' ? today : l.approvalDate,
            }
          : l
      )
    );
    logPayrollAudit({
      action: 'Loan Created',
      actor: resolvedActor,
      monthYear: new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      employeeId: target.employeeId,
      employeeName: target.emp,
      branchName: target.branchName,
      previousStatus: target.status,
      newStatus: status,
      remarks: `Loan/Advance ${id} status updated to ${status}.`,
    });
    showToast('success', `Loan/Advance #${id} status updated to ${status}.`, 'Loan Updated');
  };

  const updateCandidateStage = (candidateId: string, newStage: Candidate['stage']) => {
    const canManageRecruitment =
      resolveRbacRoleKey(activeRole) === 'super_admin' ||
      checkRolePermission(rolePermissions, activeRole, 'recruitment', 'edit') ||
      checkRolePermission(rolePermissions, activeRole, 'recruitment', 'approve');
    if (!canManageRecruitment) {
      showToast('error', 'Your role does not have permission to advance recruitment candidates.', 'Unauthorized Action');
      return;
    }
    const candidateTarget = candidates.find((c) => c.id === candidateId);
    const stageNextActionMap: Record<Candidate['stage'], string> = {
      Applied: 'Initial Screening',
      Screening: 'Technical Shortlist',
      'Technical Round': 'Technical Interview',
      'HR Interview': 'HR Discussion',
      Offered: 'Await Offer Sign-off',
      Hired: 'Transfer to Onboarding',
      Rejected: 'Archived',
    };
    const stageStatusMap: Record<Candidate['stage'], Candidate['status']> = {
      Applied: 'Active',
      Screening: 'Active',
      'Technical Round': 'Interview Scheduled',
      'HR Interview': 'Interview Scheduled',
      Offered: 'Offer Sent',
      Hired: 'Hired',
      Rejected: 'Rejected',
    };
    let linkedEmployeeId = candidateTarget?.employeeId;
    if (newStage === 'Hired' && candidateTarget && !linkedEmployeeId) {
      const existingByEmail = employees.find(
        (e) => e.email.toLowerCase() === candidateTarget.email.toLowerCase()
      );
      if (existingByEmail) {
        linkedEmployeeId = existingByEmail.id;
      } else {
        const monthlyGross = Math.max(35000, Math.round((candidateTarget.expectedCtc || 900000) / 12));
        const basicSalary = Math.round(monthlyGross * 0.5);
        const hra = Math.round(monthlyGross * 0.2);
        const conveyanceAllowance = 4000;
        const specialAllowance = Math.max(0, monthlyGross - basicSalary - hra - conveyanceAllowance);
        const resolvedCandidateBranch = resolveBranchIdFromName(candidateTarget.location);
        const branch: BranchLocation =
          resolvedCandidateBranch && isCanonicalActiveBranchId(resolvedCandidateBranch, branches)
            ? resolvedCandidateBranch
            : DEFAULT_PRIMARY_BRANCH_ID;
        const createdEmp = addEmployee({
          employeeCode: '',
          fullName: candidateTarget.fullName,
          email: candidateTarget.email,
          phone: candidateTarget.phone,
          designation: candidateTarget.appliedRole,
          department: candidateTarget.department,
          branch,
          branchId: branch,
          branchName: getBranchNameById(branch),
          dateOfJoining: new Date().toISOString().split('T')[0],
          employmentType: 'Provision',
          status: 'Probation',
          reportingManager: employees.find((e) => e.branch === branch && e.hrmsRole === 'project_manager')?.fullName || employees[0]?.fullName || 'Reporting Manager',
          avatarUrl: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=150&auto=format&fit=crop&q=80',
          dob: '1995-05-15',
          gender: 'Male',
          bloodGroup: 'O+',
          maritalStatus: 'Single',
          address: candidateTarget.location || getBranchNameById(branch),
          emergencyContactName: 'HR Emergency Desk',
          emergencyContactRelation: 'Corporate',
          emergencyContactPhone: '+91 674 236 1101',
          salaryPaymentMethod: 'Bank Transfer',
          bankName: 'HDFC Bank',
          accountNumber: 'PENDING-KYC',
          ifscCode: 'HDFC0001234',
          panNumber: 'PENDING-PAN',
          aadhaarNumber: 'PENDING-KYC',
          pfApplicable: false,
          esiApplicable: false,
          pfUanNumber: '',
          esiNumber: '',
          basicSalary,
          hra,
          conveyanceAllowance,
          specialAllowance,
          grossSalary: monthlyGross,
        });
        if (createdEmp) {
          linkedEmployeeId = createdEmp.id;
        }
      }
    }

    setCandidates((prev) =>
      prev.map((c) =>
        c.id === candidateId
          ? {
              ...c,
              stage: newStage,
              status: stageStatusMap[newStage],
              nextAction: stageNextActionMap[newStage],
              employeeId: linkedEmployeeId || c.employeeId,
            }
          : c
      )
    );
    emitHrmsNotification({
      dedupeKey: `cand-stage:${candidateId}:${newStage}`,
      category: 'Recruitment',
      title: 'Candidate Update',
      message: `${candidateTarget?.fullName || 'A candidate'} has moved to the ${newStage} stage${linkedEmployeeId ? ` (Master ID: ${linkedEmployeeId})` : ''}.`,
      recipientRoles: ['hr_manager', 'super_admin'],
      requiredModule: 'recruitment',
      subjectEmployeeId: linkedEmployeeId,
      targetModule: 'recruitment',
      severity: 'info',
    });
    showToast('info', `Candidate moved to stage: ${newStage}`, 'ATS Updated');
  };

  const addCandidate = (candidateData: Omit<Candidate, 'id'>): Candidate => {
    const newCandidate: Candidate = {
      ...candidateData,
      id: `CAND-2026-${String(candidates.length + 15).padStart(2, '0')}`,
    };
    setCandidates((prev) => [newCandidate, ...prev]);
    emitHrmsNotification({
      dedupeKey: `cand-added:${newCandidate.id}`,
      category: 'Recruitment',
      title: 'New Candidate Application',
      message: `${newCandidate.fullName} applied for ${newCandidate.appliedRole} (${newCandidate.stage}).`,
      recipientRoles: ['hr_manager', 'super_admin'],
      requiredModule: 'recruitment',
      targetModule: 'recruitment',
      severity: 'info',
    });
    showToast('success', `${newCandidate.fullName} added to ${newCandidate.stage} stage.`, 'Candidate Added');
    return newCandidate;
  };

  const updateCandidate = (candidateId: string, updates: Partial<Candidate>) => {
    setCandidates((prev) =>
      prev.map((c) => (c.id === candidateId ? { ...c, ...updates } : c))
    );
  };

  const recalculateProjectProgressByTasks = (updatedTasks: ProjectTask[], targetProjectId?: string) => {
    setProjects((prev) =>
      prev.map((p) => {
        if (targetProjectId && p.id !== targetProjectId) return p;
        return {
          ...p,
          progressPercentage: computeProjectProgress(p, updatedTasks),
        };
      })
    );
  };

  const updateTaskStatus = (taskId: string, newStatus: ProjectTask['status']) => {
    const target = tasks.find((t) => t.id === taskId);
    if (!target) return;

    if (newStatus === 'Completed') {
      const depCheck = checkTaskDependenciesMet(target, tasks);
      if (!depCheck.met) {
        const names = depCheck.blockingTasks.map((b) => `${b.id} (${b.title})`).join(', ');
        showToast(
          'error',
          `Cannot complete ${target.id} yet. Prerequisite task(s) must be completed first: ${names}`,
          'Dependency Blocked'
        );
        return;
      }
    }

    const updatedTasks = tasks.map((t) =>
      t.id === taskId
        ? {
            ...t,
            status: newStatus,
            isTimerRunning: newStatus === 'Completed' ? false : t.isTimerRunning,
          }
        : t
    );
    setTasks(updatedTasks);
    recalculateProjectProgressByTasks(updatedTasks, target.projectId);

    logWorkActivity({
      employeeId: target.assigneeId,
      eventType:
        newStatus === 'In Progress'
          ? 'Task Started'
          : newStatus === 'Completed'
          ? 'Task Completed'
          : 'Task Updated',
      title:
        newStatus === 'In Progress'
          ? `Project Task Started: ${target.title}`
          : newStatus === 'Completed'
          ? `Task Completed: ${target.title}`
          : `Task Updated (${newStatus}): ${target.title}`,
      details: `${target.project} (${target.id}) transitioned from ${target.status} to ${newStatus}.`,
      projectId: target.projectId,
      taskId: target.id,
      siteId: target.siteId,
    });

    recordFieldOpsAudit({
      module: 'Tasks',
      action: 'Task Status Changed',
      entityId: target.id,
      entityName: target.title,
      previousValue: target.status,
      newValue: newStatus,
      reason: `Updated in ${target.project}`,
    });

    showToast('info', `Task ${target.id} updated to ${newStatus}`, 'Task Saved');
  };

  const createAnnouncement = (data: Omit<Announcement, 'id' | 'acknowledgedBy'>) => {
    const newAnn: Announcement = {
      ...data,
      id: `ANN-${Date.now()}`,
      acknowledgedBy: [],
    };
    setAnnouncements((prev) => [newAnn, ...prev]);
    emitHrmsNotification({
      dedupeKey: `announcement:${newAnn.id}`,
      category: 'Announcement',
      title: newAnn.title,
      message: newAnn.content.length > 120 ? `${newAnn.content.slice(0, 117)}...` : newAnn.content,
      recipientRoles: [
        'super_admin',
        'hr_manager',
        'manager',
        'finance_manager',
        'employee',
      ],
      targetModule: 'announcements',
      severity: newAnn.priority === 'Urgent' ? 'urgent' : 'info',
    });
    showToast('success', `Circular published: "${data.title}"`, 'Circular Published');
    return newAnn;
  };

  const acknowledgeAnnouncement = (announcementId: string, employeeId: string) => {
    setAnnouncements((prev) =>
      prev.map((a) =>
        a.id === announcementId && !a.acknowledgedBy.includes(employeeId)
          ? { ...a, acknowledgedBy: [...a.acknowledgedBy, employeeId] }
          : a
      )
    );
    showToast('success', 'Circular read and formal acknowledgement recorded.', 'Acknowledged');
  };

  const createLearningProgram = (data: Omit<LearningProgram, 'id' | 'createdDate' | 'lastUpdated' | 'enrolledCount' | 'completionRate'>) => {
    const today = new Date().toISOString().split('T')[0];
    const newProg: LearningProgram = {
      ...data,
      id: `PRG-${Date.now().toString().slice(-4)}`,
      enrolledCount: 0,
      completionRate: 0,
      createdDate: today,
      lastUpdated: today,
    };
    setLearningPrograms((prev) => [newProg, ...prev]);
    showToast('success', `Program "${newProg.name}" created.`, 'Learning Program Created');
    return newProg;
  };

  const updateLearningProgram = (id: string, updates: Partial<LearningProgram>) => {
    setLearningPrograms((prev) =>
      prev.map((p) =>
        p.id === id
          ? { ...p, ...updates, lastUpdated: new Date().toISOString().split('T')[0] }
          : p
      )
    );
    showToast('success', 'Program structure and syllabus updated.', 'Program Saved');
  };

  const deleteLearningProgram = (id: string) => {
    setLearningPrograms((prev) => prev.filter((p) => p.id !== id));
    showToast('info', 'Learning program archived and removed.', 'Program Deleted');
  };

  const duplicateLearningProgram = (id: string) => {
    const found = learningPrograms.find((p) => p.id === id);
    if (!found) return found!;

    const today = new Date().toISOString().split('T')[0];
    const cloned: LearningProgram = {
      ...found,
      id: `PRG-${Date.now().toString().slice(-4)}`,
      name: `${found.name} (Copy)`,
      code: `${found.code}-COPY`,
      status: 'Draft',
      version: 'v1.0-draft',
      enrolledCount: 0,
      completionRate: 0,
      createdDate: today,
      lastUpdated: today,
    };
    setLearningPrograms((prev) => [cloned, ...prev]);
    showToast('success', `Program cloned as "${cloned.name}".`, 'Program Duplicated');
    return cloned;
  };

  const ensureProvisioningRecord = (
    employeeId: string,
    triggeredFromOnboarding = false
  ): EmployeeProvisioningRecord | null => {
    const existing = provisioningRecords.find((r) => r.employeeId === employeeId);
    if (existing) return existing;

    const emp = employees.find((e) => e.id === employeeId);
    if (!emp) return null;

    const onb = onboardingProgressList.find((p) => p.employeeId === employeeId);
    const today = new Date().toISOString().split('T')[0];
    const completionDate = onb?.onboardingCompletedAt || today;
    const newRecord = buildInitialProvisioningRecord(
      { ...emp, joiningDate: emp.joiningDate || onb?.joiningDate || today },
      completionDate,
      false
    );
    newRecord.onboardingStatus = onb?.status === 'Completed' ? 'Completed Onboarding' : onb?.onboardingStage || 'Pending Onboarding';
    if (!triggeredFromOnboarding) {
      newRecord.notes = 'Provisioning record initialized in Provisioning Tracking.';
    }
    setProvisioningRecords((prev) => [newRecord, ...prev.filter((r) => r.employeeId !== employeeId)]);
    return newRecord;
  };

  const isAuthorizedOnboardingActor =
    hasPermission('onboarding', 'edit') ||
    hasPermission('onboarding', 'approve') ||
    hasPermission('onboarding', 'manage');

  const requireOnboardingHRAccess = (actionLabel: string): boolean => {
    if (isAuthorizedOnboardingActor) return true;
    showToast(
      'error',
      `Permission denied: Only HR Admin, HR Executive, Managing Director, or Super Admin can ${actionLabel}.`,
      'HR / Admin Access Required'
    );
    return false;
  };

  const computeSequentialPercentage = (prog: EmployeeOnboardingProgress): number => {
    if (prog.finalReviewCompleted || prog.status === 'Completed') return 100;
    let score = 0;
    if (prog.newJoinerCompleted) score += 14;
    if (prog.employeeOnboardingCompleted) score += 14;
    if (prog.documentsCompleted) score += 14;

    // Stage 04 Induction (up to +14%)
    if (prog.inductionCompleted) {
      score += 14;
    } else if (prog.documentsCompleted) {
      const indItems = prog.inductionChecklist || defaultInductionChecklistTemplate;
      const indDone = indItems.filter((i) => i.isCompleted).length;
      score += Math.round((indDone / Math.max(indItems.length, 1)) * 12);
    }

    // Stage 05 Onboarding Checklist (up to +28%)
    if (prog.checklistCompleted) {
      score += 28;
    } else if (prog.inductionCompleted) {
      const stage5Items = (prog.finalChecklist || defaultFinalChecklistTemplate).filter((i) => i.id !== 'fcl-13');
      const done5 = stage5Items.filter((i) => i.isCompleted).length;
      score += Math.round((done5 / Math.max(stage5Items.length, 1)) * 24);
    }

    return Math.min(99, score);
  };

  const makeOnboardingAudit = (
    stage: OnboardingStageKey,
    action: string,
    details: string,
    actorOverride?: string
  ): OnboardingAuditEntry => {
    const today = new Date().toISOString().split('T')[0];
    const nowTime = new Date().toTimeString().slice(0, 5);
    return {
      id: `onb-aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: `${today} ${nowTime}`,
      stage,
      action,
      actor: actorOverride || getActorDisplayName(),
      role: activeRole,
      details,
    };
  };

  const autoAssignOnboardingProgram = (
    employeeId: string,
    programId?: string,
    metadata?: Partial<EmployeeOnboardingMetadata>
  ): EmployeeOnboardingProgress | null => {
    if (!requireOnboardingHRAccess('initiate onboarding')) return null;

    const emp = employees.find((e) => e.id === employeeId);
    if (!emp) return null;

    const trackNames: Record<string, string> = {
      'ONB-TRACK-STD': 'Standard Employee Onboarding Track (30-Day)',
      'ONB-TRACK-ENG': 'Engineering & Field Joiner Onboarding',
      'ONB-TRACK-MGR': 'Manager & Leadership Onboarding',
      'ONB-TRACK-OPS': 'Operations & Support Onboarding',
    };

    const selectedTrackId = programId || metadata?.trackId || 'ONB-TRACK-STD';
    const selectedTrackName =
      metadata?.trackName || trackNames[selectedTrackId] || `${emp.department} Employee Onboarding`;

    const today = new Date().toISOString().split('T')[0];
    const existing = onboardingProgressList.find((p) => p.employeeId === emp.id);

    if (existing) {
      const updated: EmployeeOnboardingProgress = {
        ...existing,
        programId: selectedTrackId,
        programName: selectedTrackName,
        onboardingMetadata: {
          trackId: selectedTrackId,
          trackName: selectedTrackName,
          startDate: metadata?.startDate || existing.onboardingMetadata?.startDate || emp.joiningDate || today,
          expectedCompletionDate:
            metadata?.expectedCompletionDate ||
            existing.onboardingMetadata?.expectedCompletionDate ||
            new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
          assignedHr: metadata?.assignedHr || existing.onboardingMetadata?.assignedHr || getActorDisplayName(),
          assignedManager: metadata?.assignedManager || existing.onboardingMetadata?.assignedManager || emp.reportingManager || 'Rajesh Sharma',
          coordinator: metadata?.coordinator || existing.onboardingMetadata?.coordinator || 'Neha Menon (HR Executive)',
          notes: metadata?.notes ?? existing.onboardingMetadata?.notes,
        },
        auditHistory: [
          ...(existing.auditHistory || []),
          makeOnboardingAudit(
            existing.onboardingStage || 'New Joiner',
            'Track Updated',
            `Onboarding track configured: "${selectedTrackName}".`
          ),
        ],
      };
      setOnboardingProgressList((prev) => prev.map((p) => (p.id === existing.id ? updated : p)));
      showToast('success', `${emp.fullName} onboarding track updated to "${selectedTrackName}".`, 'Onboarding Updated');
      return updated;
    }

    const startDt = metadata?.startDate || emp.joiningDate || emp.dateOfJoining || today;
    const expectedDt =
      metadata?.expectedCompletionDate ||
      new Date(new Date(startDt).getTime() + 30 * 86400000).toISOString().split('T')[0];

    const newProgress: EmployeeOnboardingProgress = {
      id: `PROG-${emp.id}`,
      employeeId: emp.id,
      employeeName: emp.fullName,
      employeeCode: emp.employeeCode,
      department: emp.department,
      designation: emp.designation,
      branchName: emp.branchName,
      programId: selectedTrackId,
      programName: selectedTrackName,
      joiningDate: emp.joiningDate || emp.dateOfJoining || today,
      currentStageOrder: 1,
      onboardingStage: 'New Joiner',
      newJoinerCompleted: false,
      employeeOnboardingCompleted: false,
      documentsCompleted: false,
      inductionCompleted: false,
      checklistCompleted: false,
      finalReviewCompleted: false,
      onboardingMetadata: {
        trackId: selectedTrackId,
        trackName: selectedTrackName,
        startDate: startDt,
        expectedCompletionDate: expectedDt,
        assignedHr: metadata?.assignedHr || getActorDisplayName(),
        assignedManager: metadata?.assignedManager || emp.reportingManager || employees[0]?.fullName || 'Reporting Manager',
        coordinator: metadata?.coordinator || getActorDisplayName(),
        notes: metadata?.notes || '',
      },
      inductionChecklist: defaultInductionChecklistTemplate.map((ind) => ({
        ...ind,
        isCompleted: false,
        completedAt: undefined,
        verifiedBy: undefined,
      })),
      completedContentIds: [],
      quizScores: {},
      practicalStatus: {},
      trainerSignoff: false,
      managerApproval: false,
      hrApproval: false,
      status: 'Pre-Joining',
      certificateGenerated: false,
      completionPercentage: 0,
      finalChecklist: defaultFinalChecklistTemplate.map((item) => ({
        ...item,
        isCompleted: false,
        completedAt: undefined,
        verifiedBy: undefined,
      })),
      auditHistory: [
        makeOnboardingAudit(
          'New Joiner',
          'Onboarding Initiated',
          `Initiated onboarding workflow at Stage 01 (New Joiner) with track "${selectedTrackName}".`
        ),
      ],
    };

    setOnboardingProgressList((prev) => [newProgress, ...prev.filter((p) => p.employeeId !== emp.id)]);
    showToast(
      'success',
      `${emp.fullName} initiated at Stage 01 (New Joiner). Validate & complete New Joiner to unlock Stage 02.`,
      'Onboarding Initiated'
    );
    return newProgress;
  };

  const updateOnboardingProgress = (progressId: string, updates: Partial<EmployeeOnboardingProgress>) => {
    setOnboardingProgressList((prev) =>
      prev.map((prog) => (prog.id === progressId ? { ...prog, ...updates } : prog))
    );
  };

  const completeNewJoinerStage = (progressId: string, updatedFields?: Partial<Employee>): boolean => {
    if (!requireOnboardingHRAccess('complete the New Joiner stage')) return false;
    const prog = onboardingProgressList.find((p) => p.id === progressId);
    if (!prog) return false;
    if (prog.status === 'Completed' || prog.finalReviewCompleted) {
      showToast('error', 'Completed Onboarding records are locked and cannot be modified.', 'Read-Only State');
      return false;
    }

    const emp = employees.find((e) => e.id === prog.employeeId);
    if (!emp) return false;
    const rawMerged: Employee = { ...emp, ...(updatedFields || {}) };
    // Resolve canonical Branch from Branch Master
    const candidateBranchId =
      updatedFields?.branchId ||
      updatedFields?.branch ||
      resolveBranchIdFromName(updatedFields?.branchName) ||
      emp.branchId ||
      emp.branch ||
      resolveBranchIdFromName(emp.branchName);
    const branchMeta = getBranchById(candidateBranchId);

    if (!branchMeta) {
      showToast(
        'error',
        "Please select the employee's branch/work location before completing onboarding.",
        'Branch Required'
      );
      return false;
    }

    const defaultWl = getDefaultWorkLocationForBranch(branchMeta.id);
    const resolvedWorkLocationId =
      updatedFields?.workLocationId || emp.workLocationId || defaultWl?.id;

    const mergedEmp: Employee = {
      ...rawMerged,
      branch: branchMeta.id,
      branchId: branchMeta.id,
      branchName: branchMeta.name,
      workLocationId: resolvedWorkLocationId,
      branchMappingRequired: false,
      employmentType:
        rawMerged.employmentType === 'Contract' || rawMerged.employmentType === 'Intern'
          ? rawMerged.employmentType
          : 'Probation',
    };

    // Validate required New Joiner fields
    const missingFields: string[] = [];
    if (!mergedEmp.fullName?.trim()) missingFields.push('Employee Name');
    if (!mergedEmp.email?.trim() && !mergedEmp.phone?.trim()) missingFields.push('Contact Email or Phone');
    if (!(mergedEmp.joiningDate || mergedEmp.dateOfJoining)) missingFields.push('Joining Date');
    if (!mergedEmp.department?.trim()) missingFields.push('Department');
    if (!mergedEmp.designation?.trim()) missingFields.push('Designation');
    if (!mergedEmp.employmentType?.trim()) missingFields.push('Employment Type');
    if (!mergedEmp.reportingManager?.trim()) missingFields.push('Reporting Manager');

    if (missingFields.length > 0) {
      showToast(
        'error',
        `Complete all required New Joiner fields first: ${missingFields.join(', ')}.`,
        'New Joiner Incomplete'
      );
      return false;
    }

    setEmployees((prev) => prev.map((e) => (e.id === emp.id ? mergedEmp : e)));

    const today = new Date().toISOString().split('T')[0];
    const actor = getActorDisplayName();

    logTimeAttendanceAudit({
      action: 'ONBOARDING_BRANCH_ASSIGNED',
      employeeId: emp.id,
      employeeName: mergedEmp.fullName,
      newBranchId: branchMeta.id,
      effectiveDate: mergedEmp.joiningDate || mergedEmp.dateOfJoining || today,
      changedBy: actor,
      previousValue: emp.branchName || 'Unassigned',
      newValue: `${branchMeta.name} (${branchMeta.code})`,
      reason: 'Branch assigned during Onboarding Stage 01 (New Joiner)',
    });

    setOnboardingProgressList((prev) =>
      prev.map((p) => {
        if (p.id !== progressId) return p;
        const nextProg: EmployeeOnboardingProgress = {
          ...p,
          employeeName: mergedEmp.fullName,
          department: mergedEmp.department,
          designation: mergedEmp.designation,
          branchId: branchMeta.id,
          branchName: branchMeta.name,
          workLocationId: resolvedWorkLocationId,
          joiningDate: mergedEmp.joiningDate || mergedEmp.dateOfJoining || p.joiningDate,
          newJoinerCompleted: true,
          newJoinerCompletedAt: today,
          newJoinerCompletedBy: actor,
          onboardingStage: p.employeeOnboardingCompleted ? p.onboardingStage : 'Employee Onboarding',
          currentStageOrder: Math.max(p.currentStageOrder, 2),
          status: p.status === 'Pre-Joining' ? 'In Progress' : p.status,
          auditHistory: [
            ...(p.auditHistory || []),
            makeOnboardingAudit(
              'New Joiner',
              'Stage Completed',
              `New Joiner registration validated for ${mergedEmp.fullName} at ${branchMeta.name}; Stage 02 (Employee Onboarding) unlocked.`,
              actor
            ),
          ],
        };
        nextProg.completionPercentage = computeSequentialPercentage(nextProg);
        return nextProg;
      })
    );

    showToast('success', 'Stage 01 (New Joiner) completed. Stage 02 (Employee Onboarding) is now unlocked!', 'Stage 01 Completed');
    return true;
  };

  const saveEmployeeOnboardingDraft = (progressId: string, metadata: Partial<EmployeeOnboardingMetadata>) => {
    if (!requireOnboardingHRAccess('update onboarding setup')) return;
    const prog = onboardingProgressList.find((p) => p.id === progressId);
    if (!prog) return;
    if (!prog.newJoinerCompleted) {
      showToast('error', 'Stage 01 (New Joiner) must be completed before editing Employee Onboarding.', 'Stage Locked');
      return;
    }
    if (prog.status === 'Completed' || prog.finalReviewCompleted) {
      showToast('error', 'Completed Onboarding records are read-only.', 'Read-Only State');
      return;
    }

    setOnboardingProgressList((prev) =>
      prev.map((p) => {
        if (p.id !== progressId) return p;
        const mergedMeta: EmployeeOnboardingMetadata = {
          trackId: metadata.trackId || p.onboardingMetadata?.trackId || p.programId || 'ONB-TRACK-STD',
          trackName: metadata.trackName || p.onboardingMetadata?.trackName || p.programName,
          startDate: metadata.startDate || p.onboardingMetadata?.startDate || p.joiningDate,
          expectedCompletionDate: metadata.expectedCompletionDate || p.onboardingMetadata?.expectedCompletionDate || p.joiningDate,
          assignedHr: metadata.assignedHr || p.onboardingMetadata?.assignedHr || getActorDisplayName(),
          assignedManager: metadata.assignedManager || p.onboardingMetadata?.assignedManager || employees[0]?.fullName || 'Reporting Manager',
          coordinator: metadata.coordinator || p.onboardingMetadata?.coordinator || getActorDisplayName(),
          notes: metadata.notes !== undefined ? metadata.notes : p.onboardingMetadata?.notes,
        };
        return {
          ...p,
          programId: mergedMeta.trackId,
          programName: mergedMeta.trackName,
          onboardingMetadata: mergedMeta,
        };
      })
    );
    showToast('info', 'Employee Onboarding progress saved. Click Complete Stage when ready to unlock Documents.', 'Draft Saved');
  };

  const completeEmployeeOnboardingStage = (
    progressId: string,
    metadata: EmployeeOnboardingMetadata
  ): boolean => {
    if (!requireOnboardingHRAccess('complete Employee Onboarding')) return false;
    const prog = onboardingProgressList.find((p) => p.id === progressId);
    if (!prog) return false;
    if (!prog.newJoinerCompleted) {
      showToast('error', 'Stage 01 (New Joiner) must be completed before completing Employee Onboarding.', 'Stage Locked');
      return false;
    }
    if (prog.status === 'Completed' || prog.finalReviewCompleted) {
      showToast('error', 'Completed Onboarding records are read-only.', 'Read-Only State');
      return false;
    }

    const missing: string[] = [];
    if (!metadata.trackId?.trim()) missing.push('Onboarding Track');
    if (!metadata.startDate?.trim()) missing.push('Start Date');
    if (!metadata.expectedCompletionDate?.trim()) missing.push('Expected Completion Date');
    if (!metadata.assignedHr?.trim()) missing.push('Assigned HR Approver');
    if (!metadata.assignedManager?.trim()) missing.push('Reporting Manager');
    if (missing.length > 0) {
      showToast('error', `Please fill required fields: ${missing.join(', ')}.`, 'Onboarding Setup Incomplete');
      return false;
    }

    const today = new Date().toISOString().split('T')[0];
    const actor = getActorDisplayName();

    setOnboardingProgressList((prev) =>
      prev.map((p) => {
        if (p.id !== progressId) return p;
        const nextProg: EmployeeOnboardingProgress = {
          ...p,
          programId: metadata.trackId,
          programName: metadata.trackName,
          onboardingMetadata: metadata,
          employeeOnboardingCompleted: true,
          employeeOnboardingCompletedAt: today,
          employeeOnboardingCompletedBy: actor,
          onboardingStage: p.documentsCompleted ? p.onboardingStage : 'Documents',
          currentStageOrder: Math.max(p.currentStageOrder, 3),
          status: 'In Progress',
          auditHistory: [
            ...(p.auditHistory || []),
            makeOnboardingAudit(
              'Employee Onboarding',
              'Stage Completed',
              `Assigned "${metadata.trackName}" (Start: ${metadata.startDate}); Stage 03 (Documents) unlocked.`,
              actor
            ),
          ],
        };
        nextProg.completionPercentage = computeSequentialPercentage(nextProg);
        return nextProg;
      })
    );

    showToast('success', 'Stage 02 (Employee Onboarding) completed. Stage 03 (Documents) is now unlocked!', 'Stage 02 Completed');
    return true;
  };

  const completeDocumentsStage = (progressId: string): boolean => {
    if (!requireOnboardingHRAccess('complete the Documents stage')) return false;
    const prog = onboardingProgressList.find((p) => p.id === progressId);
    if (!prog) return false;
    if (!prog.newJoinerCompleted || !prog.employeeOnboardingCompleted) {
      showToast('error', 'Complete Stage 02 (Employee Onboarding) before verifying Documents.', 'Stage Locked');
      return false;
    }
    if (prog.status === 'Completed' || prog.finalReviewCompleted) {
      showToast('error', 'Completed Onboarding records are read-only.', 'Read-Only State');
      return false;
    }

    // Validate ONLY the 3 mandatory onboarding documents: Aadhaar Card, PAN Card, Bank Passbook
    const mandatoryCategories = documentCategories.filter((c) =>
      (MANDATORY_ONBOARDING_DOC_IDS as readonly string[]).includes(c.id)
    );
    const empDocs = vaultDocuments.filter((d) => d.employeeId === prog.employeeId);
    const missingMandatory = mandatoryCategories.filter((cat) => {
      const doc = empDocs.find((d) => d.categoryId === cat.id);
      return !isOnboardingDocumentSatisfied(doc);
    });

    if (missingMandatory.length > 0) {
      showToast(
        'error',
        MANDATORY_ONBOARDING_MISSING_MESSAGE,
        'Required Documents Missing'
      );
      return false;
    }

    const today = new Date().toISOString().split('T')[0];
    const actor = getActorDisplayName();

    setOnboardingProgressList((prev) =>
      prev.map((p) => {
        if (p.id !== progressId) return p;
        const syncedChecklist = p.finalChecklist.map((chk) => {
          if (['fcl-1', 'fcl-2', 'fcl-3', 'fcl-4', 'fcl-5'].includes(chk.id)) {
            return {
              ...chk,
              isCompleted: true,
              completedAt: chk.completedAt || today,
              verifiedBy: chk.verifiedBy || actor,
            };
          }
          return chk;
        });
        const nextProg: EmployeeOnboardingProgress = {
          ...p,
          documentsCompleted: true,
          documentsCompletedAt: today,
          documentsCompletedBy: actor,
          finalChecklist: syncedChecklist,
          onboardingStage: p.inductionCompleted ? p.onboardingStage : 'Induction',
          currentStageOrder: Math.max(p.currentStageOrder, 4),
          auditHistory: [
            ...(p.auditHistory || []),
            makeOnboardingAudit(
              'Documents',
              'Stage Completed',
              `All ${mandatoryCategories.length} mandatory KYC & employment documents verified in Vault; Stage 04 (Induction) unlocked.`,
              actor
            ),
          ],
        };
        nextProg.completionPercentage = computeSequentialPercentage(nextProg);
        return nextProg;
      })
    );

    showToast('success', 'Stage 03 (Documents) completed. Stage 04 (Induction) is now unlocked!', 'Stage 03 Completed');
    return true;
  };

  const toggleInductionItem = (progressId: string, itemId: string, verifiedBy?: string) => {
    if (!requireOnboardingHRAccess('update Induction milestones')) return;
    const prog = onboardingProgressList.find((p) => p.id === progressId);
    if (!prog) return;
    if (!prog.documentsCompleted) {
      showToast('error', 'Complete Stage 03 (Documents) before accessing Induction.', 'Stage Locked');
      return;
    }
    if (prog.status === 'Completed' || prog.finalReviewCompleted) {
      showToast('error', 'Completed Onboarding records are read-only.', 'Read-Only State');
      return;
    }

    const today = new Date().toISOString().split('T')[0];
    const actor = verifiedBy || getActorDisplayName();

    setOnboardingProgressList((prev) =>
      prev.map((p) => {
        if (p.id !== progressId) return p;
        const currentInd = p.inductionChecklist || defaultInductionChecklistTemplate;
        const updatedInd = currentInd.map((ind) => {
          if (ind.id !== itemId) return ind;
          const nextDone = !ind.isCompleted;
          return {
            ...ind,
            isCompleted: nextDone,
            completedAt: nextDone ? today : undefined,
            verifiedBy: nextDone ? actor : undefined,
          };
        });
        const allInductionDone = updatedInd.every((i) => i.isCompleted);
        const nextProg: EmployeeOnboardingProgress = {
          ...p,
          inductionChecklist: updatedInd,
          // Keep inductionCompleted only true if already finalized or stay false until explicit stage completion unless all checked? Wait: only unlock Stage 5 via completeInductionStage OR keep false if unchecked
          inductionCompleted: p.inductionCompleted && allInductionDone ? true : false,
        };
        nextProg.completionPercentage = computeSequentialPercentage(nextProg);
        return nextProg;
      })
    );
    showToast('info', 'Induction milestone progress saved.', 'Induction Saved');
  };

  const completeInductionStage = (progressId: string): boolean => {
    if (!requireOnboardingHRAccess('complete the Induction stage')) return false;
    const prog = onboardingProgressList.find((p) => p.id === progressId);
    if (!prog) return false;
    if (!prog.documentsCompleted) {
      showToast('error', 'Complete Stage 03 (Documents) before completing Induction.', 'Stage Locked');
      return false;
    }
    if (prog.status === 'Completed' || prog.finalReviewCompleted) {
      showToast('error', 'Completed Onboarding records are read-only.', 'Read-Only State');
      return false;
    }

    const items = prog.inductionChecklist || defaultInductionChecklistTemplate;
    const incomplete = items.filter((i) => !i.isCompleted);
    if (incomplete.length > 0) {
      showToast(
        'error',
        `Complete all ${items.length} induction items before unlocking Onboarding Checklist (${incomplete.length} remaining).`,
        'Induction Incomplete'
      );
      return false;
    }

    const today = new Date().toISOString().split('T')[0];
    const actor = getActorDisplayName();

    setOnboardingProgressList((prev) =>
      prev.map((p) => {
        if (p.id !== progressId) return p;
        const syncedChecklist = p.finalChecklist.map((chk) => {
          if (['fcl-8', 'fcl-9', 'fcl-10', 'fcl-11'].includes(chk.id)) {
            return {
              ...chk,
              isCompleted: true,
              completedAt: chk.completedAt || today,
              verifiedBy: chk.verifiedBy || actor,
            };
          }
          return chk;
        });
        const nextProg: EmployeeOnboardingProgress = {
          ...p,
          inductionCompleted: true,
          inductionCompletedAt: today,
          inductionCompletedBy: actor,
          finalChecklist: syncedChecklist,
          onboardingStage: p.checklistCompleted ? p.onboardingStage : 'Onboarding Checklist',
          currentStageOrder: Math.max(p.currentStageOrder, 5),
          auditHistory: [
            ...(p.auditHistory || []),
            makeOnboardingAudit(
              'Induction',
              'Stage Completed',
              `All ${items.length} HR & workplace induction items verified; Stage 05 (Onboarding Checklist) unlocked.`,
              actor
            ),
          ],
        };
        nextProg.completionPercentage = computeSequentialPercentage(nextProg);
        return nextProg;
      })
    );

    showToast('success', 'Stage 04 (Induction) completed. Stage 05 (Onboarding Checklist) is now unlocked!', 'Stage 04 Completed');
    return true;
  };

  const advanceOnboardingStage = (progressId: string, stage: OnboardingStageKey) => {
    if (!requireOnboardingHRAccess('advance onboarding stages')) return;
    const stageOrderMap: Record<OnboardingStageKey, number> = {
      'New Joiner': 1,
      'Employee Onboarding': 2,
      Documents: 3,
      Induction: 4,
      'Onboarding Checklist': 5,
      'Final Review': 6,
      'Completed Onboarding': 7,
    };
    const prog = onboardingProgressList.find((p) => p.id === progressId);
    if (!prog) return;
    const targetOrder = stageOrderMap[stage];

    if (
      (targetOrder >= 2 && !prog.newJoinerCompleted) ||
      (targetOrder >= 3 && !prog.employeeOnboardingCompleted) ||
      (targetOrder >= 4 && !prog.documentsCompleted) ||
      (targetOrder >= 5 && !prog.inductionCompleted) ||
      (targetOrder >= 6 && !prog.checklistCompleted) ||
      (targetOrder >= 7 && !prog.finalReviewCompleted)
    ) {
      showToast(
        'error',
        `Sequential workflow rule: Complete all preceding stages before accessing "${stage}".`,
        'Stage Locked'
      );
      return;
    }

    setOnboardingProgressList((prev) =>
      prev.map((p) =>
        p.id === progressId
          ? {
              ...p,
              onboardingStage: stage,
              currentStageOrder: Math.max(p.currentStageOrder, targetOrder),
            }
          : p
      )
    );
  };

  const toggleChecklistItem = (progressId: string, itemId: string, completedBy?: string) => {
    if (!requireOnboardingHRAccess('update Onboarding Checklist items')) return;
    const prog = onboardingProgressList.find((p) => p.id === progressId);
    if (!prog) return;
    if (!prog.inductionCompleted) {
      showToast('error', 'Complete Stage 04 (Induction) before accessing Onboarding Checklist.', 'Stage Locked');
      return;
    }
    if (prog.status === 'Completed' || prog.finalReviewCompleted) {
      showToast('error', 'Completed Onboarding records are read-only.', 'Read-Only State');
      return;
    }
    if (itemId === 'fcl-13') {
      showToast('info', 'HR Final Review sign-off must be executed in Stage 06 (Final Review).', 'Use Final Review Stage');
      return;
    }

    const today = new Date().toISOString().split('T')[0];
    const actor = completedBy || getActorDisplayName();

    setOnboardingProgressList((prev) =>
      prev.map((p) => {
        if (p.id !== progressId) return p;
        const updatedChecklist = p.finalChecklist.map((item) => {
          if (item.id !== itemId) return item;
          const nextCompleted = !item.isCompleted;
          return {
            ...item,
            isCompleted: nextCompleted,
            completedAt: nextCompleted ? today : undefined,
            verifiedBy: nextCompleted ? actor : undefined,
          };
        });

        const stage5Mandatory = updatedChecklist.filter((i) => i.id !== 'fcl-13' && i.isMandatory);
        const allStage5MandatoryDone = stage5Mandatory.every((i) => i.isCompleted);

        const nextProg: EmployeeOnboardingProgress = {
          ...p,
          finalChecklist: updatedChecklist,
          checklistCompleted: p.checklistCompleted && allStage5MandatoryDone ? true : false,
        };
        nextProg.completionPercentage = computeSequentialPercentage(nextProg);
        return nextProg;
      })
    );
    showToast('info', 'Onboarding checklist milestone saved.', 'Checklist Updated');
  };

  const completeChecklistStage = (progressId: string): boolean => {
    if (!requireOnboardingHRAccess('complete the Onboarding Checklist stage')) return false;
    const prog = onboardingProgressList.find((p) => p.id === progressId);
    if (!prog) return false;
    if (!prog.inductionCompleted) {
      showToast('error', 'Complete Stage 04 (Induction) before completing Onboarding Checklist.', 'Stage Locked');
      return false;
    }
    if (prog.status === 'Completed' || prog.finalReviewCompleted) {
      showToast('error', 'Completed Onboarding records are read-only.', 'Read-Only State');
      return false;
    }

    const mandatoryStage5 = prog.finalChecklist.filter((i) => i.id !== 'fcl-13' && i.isMandatory);
    const pendingMandatory = mandatoryStage5.filter((i) => !i.isCompleted);
    if (pendingMandatory.length > 0) {
      showToast(
        'error',
        `Complete all ${mandatoryStage5.length} mandatory checklist tasks before unlocking Final Review (${pendingMandatory.length} remaining).`,
        'Checklist Incomplete'
      );
      return false;
    }

    const today = new Date().toISOString().split('T')[0];
    const actor = getActorDisplayName();

    setOnboardingProgressList((prev) =>
      prev.map((p) => {
        if (p.id !== progressId) return p;
        const nextProg: EmployeeOnboardingProgress = {
          ...p,
          checklistCompleted: true,
          checklistCompletedAt: today,
          checklistCompletedBy: actor,
          managerApproval: true,
          onboardingStage: 'Final Review',
          currentStageOrder: Math.max(p.currentStageOrder, 6),
          status: 'HR Approval Pending',
          auditHistory: [
            ...(p.auditHistory || []),
            makeOnboardingAudit(
              'Onboarding Checklist',
              'Stage Completed',
              `All ${mandatoryStage5.length} mandatory onboarding tasks verified; Stage 06 (Final Review) unlocked.`,
              actor
            ),
          ],
        };
        nextProg.completionPercentage = computeSequentialPercentage(nextProg);
        return nextProg;
      })
    );

    showToast('success', 'Stage 05 (Onboarding Checklist) completed. Stage 06 (Final Review) is now unlocked!', 'Stage 05 Completed');
    return true;
  };

  const approveOnboardingByHR = (progressId: string, hrName: string, remarks?: string): boolean => {
    if (!requireOnboardingHRAccess('complete Final Review')) return false;
    const today = new Date().toISOString().split('T')[0];
    const targetProg = onboardingProgressList.find((p) => p.id === progressId);
    if (!targetProg) return false;

    if (
      !targetProg.newJoinerCompleted ||
      !targetProg.employeeOnboardingCompleted ||
      !targetProg.documentsCompleted ||
      !targetProg.inductionCompleted ||
      !targetProg.checklistCompleted
    ) {
      showToast(
        'error',
        'Cannot complete Final Review until Stages 01–05 (New Joiner, Employee Onboarding, Documents, Induction, and Onboarding Checklist) are all completed.',
        'Prerequisites Incomplete'
      );
      return false;
    }

    // Re-validate ONLY the 3 mandatory documents (Aadhaar Card, PAN Card, Bank Passbook)
    const empDocs = vaultDocuments.filter((d) => d.employeeId === targetProg.employeeId);
    const hasMissingMandatoryDoc = MANDATORY_ONBOARDING_DOC_IDS.some((catId) => {
      const doc = empDocs.find((d) => d.categoryId === catId);
      return !isOnboardingDocumentSatisfied(doc);
    });
    if (hasMissingMandatoryDoc) {
      showToast('error', MANDATORY_ONBOARDING_MISSING_MESSAGE, 'Required Documents Missing');
      return false;
    }

    const empCheck = employees.find((e) => e.id === targetProg.employeeId);
    const branchMeta = getBranchById(
      targetProg.branchId ||
        empCheck?.branchId ||
        empCheck?.branch ||
        resolveBranchIdFromName(targetProg.branchName || empCheck?.branchName)
    );
    if (!branchMeta) {
      showToast(
        'error',
        "Please select the employee's branch/work location before completing onboarding.",
        'Branch Required'
      );
      return false;
    }

    const reviewerName = hrName || getActorDisplayName();

    setOnboardingProgressList((prev) =>
      prev.map((prog) => {
        if (prog.id !== progressId) return prog;
        const updatedChecklist = prog.finalChecklist.map((item) => ({
          ...item,
          isCompleted: true,
          completedAt: item.completedAt || today,
          verifiedBy: item.id === 'fcl-13' ? reviewerName : item.verifiedBy || reviewerName,
        }));
        const updatedInduction = (prog.inductionChecklist || defaultInductionChecklistTemplate).map((ind) => ({
          ...ind,
          isCompleted: true,
          completedAt: ind.completedAt || today,
          verifiedBy: ind.verifiedBy || reviewerName,
        }));

        return {
          ...prog,
          hrApproval: true,
          managerApproval: true,
          hrApprovalRemarks: remarks || 'Final onboarding review approved. Onboarding completed.',
          inductionCompleted: true,
          inductionChecklist: updatedInduction,
          finalReviewCompleted: true,
          finalReviewCompletedAt: today,
          finalReviewCompletedBy: reviewerName,
          status: 'Completed',
          onboardingStage: 'Completed Onboarding',
          currentStageOrder: 7,
          onboardingCompletedAt: today,
          completionPercentage: 100,
          finalChecklist: updatedChecklist,
          auditHistory: [
            ...(prog.auditHistory || []),
            makeOnboardingAudit(
              'Final Review',
              'Final Review Approved & Completed Onboarding',
              remarks || `Final HR review completed by ${reviewerName}. Employee status set to Completed Onboarding.`,
              reviewerName
            ),
          ],
        };
      })
    );

    const completedProgSnapshot: EmployeeOnboardingProgress = {
      ...targetProg,
      status: 'Completed',
      onboardingStage: 'Completed Onboarding',
      finalReviewCompleted: true,
      finalReviewCompletedAt: today,
      finalReviewCompletedBy: reviewerName,
      onboardingCompletedAt: today,
    };
    const empRecord = employees.find((e) => e.id === targetProg.employeeId);
    const nextPostOnboardingEmploymentType: Employee['employmentType'] =
      empRecord?.employmentType === 'Contract' || empRecord?.employmentType === 'Intern'
        ? empRecord.employmentType
        : 'Probation';

    // Completing onboarding transitions employee to Probation (NOT Full-Time Staff)
    setEmployees((prev) =>
      prev.map((emp) =>
        emp.id === targetProg.employeeId
          ? {
              ...emp,
              employmentType: nextPostOnboardingEmploymentType,
              status: 'Active',
            }
          : emp
      )
    );
    if (selectedEmployeeForDossier?.id === targetProg.employeeId) {
      setSelectedEmployeeForDossier((prev) =>
        prev
          ? {
              ...prev,
              employmentType: nextPostOnboardingEmploymentType,
              status: 'Active',
            }
          : null
      );
    }

    // Move completed onboarding employee to Pending Provisioning (not Active Probation until accepted)
    ensureProvisioningRecord(targetProg.employeeId, true);
    recordFieldOpsAudit({
      module: 'Onboarding',
      action: 'Onboarding Completed → Pending Provisioning',
      entityId: targetProg.employeeId,
      entityName: targetProg.employeeName,
      previousValue: targetProg.status,
      newValue: `Completed Onboarding → Pending Provisioning Approval`,
      reason: remarks || `Final onboarding review approved by ${reviewerName}`,
    });

    showToast(
      'success',
      `Final Review completed! ${targetProg.employeeName} achieved Completed Onboarding and is ready for Provisioning Approval in Probation Tracking.`,
      'ONBOARDING SUCCESSFUL'
    );
    return true;
  };

  const syncCompletedOnboardingToProbation = () => {
    const nextProbations = mergeSyncProbationRecords(
      probationRecords,
      employees,
      onboardingProgressList,
      provisioningRecords
    );
    if (JSON.stringify(probationRecords) !== JSON.stringify(nextProbations)) {
      setProbationRecords(nextProbations);
    }
    const nextEmployees = reconcileEmployeesWithLifecycle(
      employees,
      onboardingProgressList,
      nextProbations
    );
    if (JSON.stringify(employees) !== JSON.stringify(nextEmployees)) {
      setEmployees(nextEmployees);
    }
  };

  const makeProbationAudit = (
    stage: string,
    action: string,
    details: string,
    actorOverride?: string
  ): ProbationAuditEntry => {
    const today = new Date().toISOString().split('T')[0];
    const nowTime = new Date().toTimeString().slice(0, 5);
    return {
      id: `PAUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: `${today} ${nowTime}`,
      stage,
      action,
      actor: actorOverride || getActorDisplayName(),
      details,
    };
  };

  const acceptProvisioningForProbation = (employeeId: string, remarks?: string): boolean => {
    if (!requireOnboardingHRAccess('accept provisioning')) return false;
    const emp = employees.find((e) => e.id === employeeId);
    const prog = onboardingProgressList.find((p) => p.employeeId === employeeId);
    if (!emp || !prog || !isOnboardingProgressCompleted(prog)) {
      showToast(
        'error',
        'Employee must complete onboarding before Provisioning can be accepted.',
        'Onboarding Incomplete'
      );
      return false;
    }

    const today = new Date().toISOString().split('T')[0];
    const actor = getActorDisplayName();
    const completionDate = prog.onboardingCompletedAt || prog.finalReviewCompletedAt || today;
    const existingProv = provisioningRecords.find((r) => r.employeeId === employeeId);

    const activatedRecord: EmployeeProvisioningRecord = existingProv
      ? {
          ...existingProv,
          accountCreated: true,
          accountStatus: 'Active',
          emailProvisioned: true,
          roleAssigned: true,
          provisioningStatus:
            existingProv.provisioningStatus === 'Provisioned' ? 'Provisioned' : 'In Progress',
          approvalStatus: 'Accepted',
          acceptedAt: today,
          acceptedBy: actor,
          rejectedAt: undefined,
          rejectedBy: undefined,
          rejectionReason: undefined,
          onboardingStatus: 'Completed Onboarding',
          notes: remarks?.trim() || 'Provisioning accepted by HR/Admin; employee moved to Active Probation.',
        }
      : {
          ...buildInitialProvisioningRecord(
            { ...emp, joiningDate: emp.joiningDate || prog.joiningDate || today },
            completionDate,
            false
          ),
          accountCreated: true,
          accountStatus: 'Active',
          emailProvisioned: true,
          roleAssigned: true,
          provisioningStatus: 'In Progress',
          approvalStatus: 'Accepted',
          acceptedAt: today,
          acceptedBy: actor,
          onboardingStatus: 'Completed Onboarding',
          notes: remarks?.trim() || 'Provisioning created and accepted by HR/Admin; probation period started.',
        };

    setProvisioningRecords((prev) => {
      const exists = prev.some((r) => r.employeeId === employeeId);
      if (exists) {
        return prev.map((r) => (r.employeeId === employeeId ? activatedRecord : r));
      }
      return [activatedRecord, ...prev];
    });

    const nextType: Employee['employmentType'] =
      emp.employmentType === 'Contract' || emp.employmentType === 'Intern'
        ? emp.employmentType
        : 'Probation';

    setEmployees((prev) =>
      prev.map((item) =>
        item.id === employeeId ? { ...item, employmentType: nextType, status: 'Active' } : item
      )
    );

    setProbationRecords((prev) => {
      if (prev.some((r) => r.employeeId === employeeId)) return prev;
      return [buildProbationRecord(emp, prog, 6, today), ...prev];
    });

    recordFieldOpsAudit({
      module: 'Onboarding Provisioning',
      action: 'Provisioning Accepted → Probation Started',
      entityId: employeeId,
      entityName: emp.fullName,
      previousValue: existingProv?.approvalStatus || 'Pending Approval',
      newValue: 'Accepted → Active Probation',
      reason: remarks?.trim() || `Provisioning accepted by ${actor}`,
    });

    showToast(
      'success',
      `Provisioning accepted for ${emp.fullName}. Probation period started and moved to Active Probation.`,
      'Provisioning Accepted'
    );
    return true;
  };

  const rejectProvisioningForProbation = (employeeId: string, reason: string): boolean => {
    if (!requireOnboardingHRAccess('reject provisioning')) return false;
    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      showToast('error', 'Please provide a rejection reason.', 'Reason Required');
      return false;
    }

    const emp = employees.find((e) => e.id === employeeId);
    const prog = onboardingProgressList.find((p) => p.employeeId === employeeId);
    if (!emp) return false;

    const today = new Date().toISOString().split('T')[0];
    const actor = getActorDisplayName();
    const completionDate = prog?.onboardingCompletedAt || prog?.finalReviewCompletedAt || today;
    const existingProv = provisioningRecords.find((r) => r.employeeId === employeeId);

    const rejectedRecord: EmployeeProvisioningRecord = existingProv
      ? {
          ...existingProv,
          accountCreated: false,
          accountStatus: 'Pending',
          provisioningStatus: 'Pending',
          approvalStatus: 'Rejected',
          rejectedAt: today,
          rejectedBy: actor,
          rejectionReason: trimmedReason,
          notes: `Provisioning rejected: ${trimmedReason}`,
        }
      : {
          ...buildInitialProvisioningRecord(
            { ...emp, joiningDate: emp.joiningDate || prog?.joiningDate || today },
            completionDate,
            false
          ),
          accountCreated: false,
          accountStatus: 'Pending',
          provisioningStatus: 'Pending',
          approvalStatus: 'Rejected',
          rejectedAt: today,
          rejectedBy: actor,
          rejectionReason: trimmedReason,
          onboardingStatus: 'Completed Onboarding',
          notes: `Provisioning rejected: ${trimmedReason}`,
        };

    setProvisioningRecords((prev) => {
      const exists = prev.some((r) => r.employeeId === employeeId);
      if (exists) {
        return prev.map((r) => (r.employeeId === employeeId ? rejectedRecord : r));
      }
      return [rejectedRecord, ...prev];
    });

    setProbationRecords((prev) => prev.filter((r) => r.employeeId !== employeeId));

    recordFieldOpsAudit({
      module: 'Onboarding Provisioning',
      action: 'Provisioning Rejected',
      entityId: employeeId,
      entityName: emp.fullName,
      previousValue: existingProv?.approvalStatus || 'Pending Approval',
      newValue: 'Rejected (Blocked from Active Probation)',
      reason: trimmedReason,
    });

    showToast(
      'warning',
      `Provisioning rejected for ${emp.fullName}. Employee remains out of Active Probation until reviewed and accepted.`,
      'Provisioning Rejected'
    );
    return true;
  };

  const approveProbationConfirmation = (employeeId: string, hrComments?: string): boolean => {
    if (!requireOnboardingHRAccess('confirm probation as Full-Time Staff')) return false;
    const today = new Date().toISOString().split('T')[0];
    const actor = getActorDisplayName();
    const target = probationRecords.find((r) => r.employeeId === employeeId);
    if (!target) return false;

    const provRec = provisioningRecords.find((p) => p.employeeId === employeeId);
    const provSummary = computeAssetProvisioningSummary(provRec);
    const lmsSummary = computeProbationLmsSummary(target.trainings || [], today);
    const startDone = Boolean(target.probationStartedCompleted);
    const provisioningDone =
      provRec?.provisioningStatus === 'Provisioned' || provSummary.status === 'Completed';
    const requiredTrainingDone =
      Boolean(target.lmsCompleted) ||
      (lmsSummary.requiredCourses > 0
        ? lmsSummary.completedRequiredCourses >= lmsSummary.requiredCourses
        : lmsSummary.completedCourses > 0);
    const attendanceDone = Boolean(target.attendanceEvaluated);
    const feedbackDone = (target.feedbacks || []).length > 0;

    const missing: string[] = [];
    if (!startDone) missing.push('Probation Started');
    if (!provisioningDone) missing.push('Provisioning / Asset Allocation');
    if (!requiredTrainingDone) missing.push('LMS Training');
    if (!attendanceDone) missing.push('Attendance Evaluation');
    if (!feedbackDone) missing.push('Probation Feedback');

    if (missing.length > 0) {
      showToast(
        'error',
        `Cannot complete probation yet. Pending stages: ${missing.join(', ')}.`,
        'Prerequisites Incomplete'
      );
      return false;
    }

    setProbationRecords((prev) =>
      prev.map((rec) =>
        rec.employeeId === employeeId
          ? {
              ...rec,
              probationStartedCompleted: true,
              probationStartedCompletedAt: rec.probationStartedCompletedAt || today,
              lmsCompleted: true,
              lmsCompletedAt: rec.lmsCompletedAt || today,
              lmsCompletedBy: rec.lmsCompletedBy || actor,
              probationStatus: 'Confirmed Full-Time',
              employmentType: 'Full-time',
              finalDecision: 'Confirm Employment',
              probationCompletedAt: today,
              probationCompletedBy: actor,
              confirmedAt: today,
              confirmedBy: actor,
              reviewRemarks: hrComments || rec.reviewRemarks || 'Confirmed as permanent full-time staff.',
              confirmationForm: rec.confirmationForm
                ? {
                    ...rec.confirmationForm,
                    hrComments: hrComments || rec.confirmationForm.hrComments,
                  }
                : undefined,
              milestones: buildProbationMilestones(
                rec.probationStartDate,
                rec.probationPeriodMonths,
                rec.milestones,
                true
              ),
              auditHistory: [
                ...(rec.auditHistory || []),
                makeProbationAudit(
                  'Final Review',
                  'Probation Completed — Confirm Employment',
                  `Previous: ${rec.probationStatus} → New: Confirmed Full-Time · By ${actor}${hrComments ? ` · ${hrComments}` : ''}`,
                  actor
                ),
              ],
            }
          : rec
      )
    );

    setEmployees((prev) =>
      prev.map((emp) =>
        emp.id === employeeId
          ? {
              ...emp,
              employmentType: 'Full-time',
              status: 'Active',
            }
          : emp
      )
    );
    if (selectedEmployeeForDossier?.id === employeeId) {
      setSelectedEmployeeForDossier((prev) =>
        prev
          ? {
              ...prev,
              employmentType: 'Full-time',
              status: 'Active',
            }
          : null
      );
    }

    recordFieldOpsAudit({
      module: 'Probation Tracking',
      action: 'Probation Completed — Confirm Employment',
      entityId: employeeId,
      entityName: target.employeeName,
      previousValue: target.probationStatus,
      newValue: 'Confirmed Full-Time (FULL_TIME)',
      reason: hrComments || `Confirmed full-time staff by ${actor}`,
    });

    showToast(
      'success',
      `${target.employeeName} confirmed as Full-Time Staff.`,
      'Probation Completed'
    );
    return true;
  };

  const confirmProbation = (employeeId: string, remarks?: string) => {
    approveProbationConfirmation(employeeId, remarks);
  };

  const extendProbationDetailed = (
    employeeId: string,
    payload: {
      extensionMonths: number;
      newEndDate: string;
      reason: string;
      improvementRequirements: string;
      newReviewDate: string;
    }
  ) => {
    const target = probationRecords.find((r) => r.employeeId === employeeId);
    if (!target) return;
    const today = new Date().toISOString().split('T')[0];
    const actor = getActorDisplayName();
    const nextPeriod = Math.max(1, (target.probationPeriodMonths || 6) + payload.extensionMonths);
    const computedEndDate =
      payload.newEndDate || addMonthsToIsoDate(target.probationEndDate, payload.extensionMonths);

    const extEntry: ProbationExtensionEntry = {
      id: `PEXT-${Date.now()}`,
      extendedAt: today,
      extendedBy: actor,
      extensionMonths: payload.extensionMonths,
      previousEndDate: target.probationEndDate,
      newEndDate: computedEndDate,
      reason: payload.reason,
      improvementRequirements: payload.improvementRequirements,
      newReviewDate: payload.newReviewDate || computedEndDate,
    };

    setProbationRecords((prev) =>
      prev.map((rec) =>
        rec.employeeId === employeeId
          ? {
              ...rec,
              probationPeriodMonths: nextPeriod,
              probationEndDate: computedEndDate,
              probationStatus: 'Extended',
              finalDecision: 'Extend Probation',
              probationCompletedAt: today,
              probationCompletedBy: actor,
              extensionReason: payload.reason,
              improvementRequirements: payload.improvementRequirements,
              newReviewDate: payload.newReviewDate || computedEndDate,
              reviewRemarks: payload.reason,
              confirmationForm: rec.confirmationForm
                ? {
                    ...rec.confirmationForm,
                    hrComments: payload.reason,
                  }
                : undefined,
              milestones: buildProbationMilestones(
                rec.probationStartDate,
                nextPeriod,
                rec.milestones,
                false
              ),
              extensionHistory: [extEntry, ...(rec.extensionHistory || [])],
              auditHistory: [
                ...(rec.auditHistory || []),
                makeProbationAudit(
                  'Final Review',
                  `Probation Extended (+${payload.extensionMonths} Months)`,
                  `Previous: ${rec.probationStatus} (${rec.probationEndDate}) → New: Extended (${computedEndDate}) · Next Review: ${payload.newReviewDate || computedEndDate} · Reason: ${payload.reason}`,
                  actor
                ),
              ],
            }
          : rec
      )
    );

    recordFieldOpsAudit({
      module: 'Probation Tracking',
      action: 'Probation Extended',
      entityId: employeeId,
      entityName: target.employeeName,
      previousValue: `${target.probationStatus} (${target.probationEndDate})`,
      newValue: `Extended (${computedEndDate}, +${payload.extensionMonths}m)`,
      reason: payload.reason,
    });

    showToast(
      'info',
      `${target.employeeName} probation extended to ${computedEndDate}.`,
      'Probation Extended'
    );
  };

  const extendProbation = (employeeId: string, additionalMonths: number, reason: string) => {
    const target = probationRecords.find((r) => r.employeeId === employeeId);
    if (!target) return;
    const nextEndDate = addMonthsToIsoDate(target.probationEndDate, additionalMonths);
    extendProbationDetailed(employeeId, {
      extensionMonths: additionalMonths,
      newEndDate: nextEndDate,
      reason,
      improvementRequirements: 'Meet performance, training & attendance benchmarks before next review.',
      newReviewDate: nextEndDate,
    });
  };

  const doNotConfirmProbation = (employeeId: string, hrComments: string, reason: string) => {
    const target = probationRecords.find((r) => r.employeeId === employeeId);
    if (!target) return;
    const today = new Date().toISOString().split('T')[0];
    const actor = getActorDisplayName();

    setProbationRecords((prev) =>
      prev.map((rec) =>
        rec.employeeId === employeeId
          ? {
              ...rec,
              probationStatus: 'Not Confirmed',
              finalDecision: 'Do Not Confirm',
              probationCompletedAt: today,
              probationCompletedBy: actor,
              doNotConfirmReason: reason,
              reviewRemarks: hrComments,
              confirmationForm: rec.confirmationForm
                ? {
                    ...rec.confirmationForm,
                    hrComments,
                  }
                : undefined,
              auditHistory: [
                ...(rec.auditHistory || []),
                makeProbationAudit(
                  'Final Review',
                  'Probation Completed — Do Not Confirm',
                  `Previous: ${rec.probationStatus} → New: Not Confirmed · Reason: ${reason}${hrComments ? ` · ${hrComments}` : ''}`,
                  actor
                ),
              ],
            }
          : rec
      )
    );

    recordFieldOpsAudit({
      module: 'Probation Tracking',
      action: 'Probation Completed — Do Not Confirm',
      entityId: employeeId,
      entityName: target.employeeName,
      previousValue: target.probationStatus,
      newValue: 'Not Confirmed',
      reason: reason || hrComments,
    });

    showToast('warning', `${target.employeeName} marked as Not Confirmed.`, 'Probation Completed');
  };

  const updateProbationPeriod = (employeeId: string, periodMonths: number) => {
    const safeMonths = Math.max(1, Math.min(24, periodMonths));
    const actor = getActorDisplayName();
    setProbationRecords((prev) =>
      prev.map((rec) =>
        rec.employeeId === employeeId
          ? {
              ...rec,
              probationPeriodMonths: safeMonths,
              probationEndDate: addMonthsToIsoDate(rec.probationStartDate, safeMonths),
              milestones: buildProbationMilestones(
                rec.probationStartDate,
                safeMonths,
                rec.milestones,
                rec.probationStatus === 'Confirmed Full-Time'
              ),
              auditHistory: [
                ...(rec.auditHistory || []),
                makeProbationAudit(
                  'Probation Setup',
                  'Duration Updated',
                  `Probation duration set to ${safeMonths} months.`,
                  actor
                ),
              ],
            }
          : rec
      )
    );
    showToast('info', `Probation period updated to ${safeMonths} months.`, 'Probation Period Updated');
  };

  const updateProbationStatus = (employeeId: string, status: ProbationStatus, remarks?: string) => {
    setProbationRecords((prev) =>
      prev.map((rec) =>
        rec.employeeId === employeeId
          ? {
              ...rec,
              probationStatus: status,
              reviewRemarks: remarks !== undefined ? remarks : rec.reviewRemarks,
            }
          : rec
      )
    );
    showToast('info', `Probation status updated to "${status}".`, 'Probation Status Updated');
  };

  const completeProbationStart = (employeeId: string) => {
    const today = new Date().toISOString().split('T')[0];
    const actor = getActorDisplayName();
    setProbationRecords((prev) =>
      prev.map((rec) => {
        if (rec.employeeId !== employeeId) return rec;
        if (rec.probationStartedCompleted) return rec;
        const updatedMilestones = (rec.milestones || []).map((ms) =>
          ms.monthNumber === 1 && ms.status === 'Upcoming'
            ? { ...ms, status: 'In Progress' as const }
            : ms
        );
        return {
          ...rec,
          probationStartedCompleted: true,
          probationStartedCompletedAt: today,
          milestones: updatedMilestones,
          auditHistory: [
            ...(rec.auditHistory || []),
            makeProbationAudit(
              'Probation Started',
              'Stage Completed → Provisioning / Asset Allocation Unlocked',
              `Previous: Pending → New: Completed · Timeline: ${rec.probationStartDate} → ${rec.probationEndDate}`,
              actor
            ),
          ],
        };
      })
    );
    showToast(
      'success',
      'Probation Started completed. Provisioning / Asset Allocation is now unlocked.',
      'Stage Completed'
    );
  };

  const completeProbationLms = (employeeId: string): boolean => {
    const today = new Date().toISOString().split('T')[0];
    const actor = getActorDisplayName();
    const target = probationRecords.find((r) => r.employeeId === employeeId);
    if (!target) return false;

    const lmsSummary = computeProbationLmsSummary(target.trainings || [], today);
    const pendingRequired =
      lmsSummary.requiredCourses > 0
        ? Math.max(0, lmsSummary.requiredCourses - lmsSummary.completedRequiredCourses)
        : 0;

    if (pendingRequired > 0) {
      showToast(
        'error',
        `${pendingRequired} required LMS course${pendingRequired === 1 ? '' : 's'} still pending completion.`,
        'LMS Training Incomplete'
      );
      return false;
    }

    setProbationRecords((prev) =>
      prev.map((rec) => {
        if (rec.employeeId !== employeeId) return rec;
        return {
          ...rec,
          lmsCompleted: true,
          lmsCompletedAt: today,
          lmsCompletedBy: actor,
          auditHistory: [
            ...(rec.auditHistory || []),
            makeProbationAudit(
              'LMS Training',
              'Stage Completed → Attendance Evaluation Unlocked',
              `Previous: In Progress → New: Completed (100%) · Courses: ${lmsSummary.completedCourses}/${lmsSummary.totalCourses} · By ${actor}`,
              actor
            ),
          ],
        };
      })
    );

    recordFieldOpsAudit({
      module: 'Probation Tracking',
      action: 'LMS Training Completed',
      entityId: employeeId,
      entityName: target.employeeName,
      previousValue: `${lmsSummary.overallCompletionPct}%`,
      newValue: 'Completed (100%)',
      reason: `LMS training stage finalized by ${actor}`,
    });

    showToast(
      'success',
      'LMS Training completed. Attendance Evaluation is now unlocked.',
      'LMS Stage Completed'
    );
    return true;
  };

  const assignProbationTraining = (
    employeeId: string,
    training: Omit<ProbationTrainingAssignment, 'id' | 'assignedAt' | 'assignedBy'>
  ) => {
    const today = new Date().toISOString().split('T')[0];
    const actor = getActorDisplayName();
    const id = `PTR-${employeeId}-${Date.now()}`;
    const videos =
      training.videos && training.videos.length > 0
        ? training.videos
        : buildDefaultVideosForTraining(id, training.trainingName, training.trainingType, 0);
    const newItem: ProbationTrainingAssignment = {
      ...training,
      id,
      required: training.required ?? true,
      videos,
      assignedAt: today,
      assignedBy: actor,
    };

    setProbationRecords((prev) =>
      prev.map((rec) =>
        rec.employeeId === employeeId
          ? {
              ...rec,
              trainings: [newItem, ...(rec.trainings || [])],
              auditHistory: [
                ...(rec.auditHistory || []),
                makeProbationAudit(
                  'Probation Training & LMS',
                  'LMS Course Assigned',
                  `Assigned "${training.trainingName}" (${newItem.required ? 'Required' : 'Optional'}, ${videos.length} videos) · Due: ${training.dueDate}`,
                  actor
                ),
              ],
            }
          : rec
      )
    );
    emitHrmsNotification({
      dedupeKey: `prob-training:${id}`,
      category: 'Training',
      title: 'Training Assigned',
      message: `New training "${training.trainingName}" has been assigned to you (Due: ${training.dueDate}).`,
      recipientUserIds: [employeeId],
      excludeRoles: ['super_admin'],
      requiredModule: 'training_development',
      subjectEmployeeId: employeeId,
      targetModule: 'training_development',
      severity: 'info',
    });
    emitHrmsNotification({
      dedupeKey: `prob-training-tm:${id}`,
      category: 'Training',
      title: 'Training Plan Assigned',
      message: `Training "${training.trainingName}" assigned to employee ${employeeId}.`,
      recipientRoles: ['hr_manager'],
      requiredModule: 'training_development',
      targetModule: 'training_development',
      severity: 'info',
    });
    showToast('success', `Assigned "${training.trainingName}" to probation LMS plan.`, 'Course Assigned');
  };

  const updateProbationTrainingProgress = (
    employeeId: string,
    trainingId: string,
    updates: {
      progressPercentage?: number;
      score?: number;
      status?: ProbationTrainingStatus;
    }
  ) => {
    const today = new Date().toISOString().split('T')[0];
    const actor = getActorDisplayName();
    setProbationRecords((prev) =>
      prev.map((rec) => {
        if (rec.employeeId !== employeeId) return rec;
        let auditEntry: ProbationAuditEntry | null = null;
        const updatedTrainings = (rec.trainings || []).map((tr) => {
          if (tr.id !== trainingId) return tr;
          const nextPct =
            updates.progressPercentage !== undefined
              ? Math.max(0, Math.min(100, updates.progressPercentage))
              : tr.progressPercentage;
          const nextScore = updates.score !== undefined ? updates.score : tr.score;
          const passedAssessment = nextScore !== undefined && nextScore >= tr.passingScore;
          let nextStatus: ProbationTrainingStatus;
          if (updates.status) {
            nextStatus = updates.status;
          } else if (nextScore !== undefined && nextScore < tr.passingScore) {
            nextStatus = 'Failed';
          } else if (nextPct === 100 || passedAssessment) {
            nextStatus = 'Completed';
          } else if (nextPct > 0) {
            nextStatus = 'In Progress';
          } else {
            nextStatus = 'Not Started';
          }
          if (nextStatus === 'Completed' || nextStatus === 'Failed') {
            auditEntry = makeProbationAudit(
              'Probation Training & LMS',
              `Training ${nextStatus}`,
              `${tr.trainingName}: ${nextStatus}${updates.score !== undefined ? ` (Assessment Score: ${updates.score}%)` : ''}`,
              actor
            );
          }
          const updatedVideos =
            nextStatus === 'Completed'
              ? computeTrainingCourseStats(tr).videos.map((v) => ({
                  ...v,
                  watchProgressSeconds: v.durationSeconds,
                  completionPercentage: 100,
                  isCompleted: true,
                  completedAt: v.completedAt || today,
                }))
              : tr.videos;
          return {
            ...tr,
            videos: updatedVideos,
            progressPercentage: nextStatus === 'Completed' ? 100 : nextPct,
            score: nextScore,
            status: nextStatus,
            completedAt: nextStatus === 'Completed' ? tr.completedAt || today : undefined,
          };
        });

        return {
          ...rec,
          trainings: updatedTrainings,
          auditHistory: auditEntry
            ? [...(rec.auditHistory || []), auditEntry]
            : rec.auditHistory || [],
        };
      })
    );
    showToast('success', 'Training assessment & progress saved.', 'LMS Updated');
  };

  const updateProbationVideoProgress = (
    employeeId: string,
    trainingId: string,
    videoId: string,
    payload: {
      watchProgressSeconds?: number;
      completionPercentage?: number;
      markComplete?: boolean;
      notes?: string;
    }
  ) => {
    const today = new Date().toISOString().split('T')[0];
    const nowStamp = `${today} ${new Date().toTimeString().slice(0, 5)}`;
    const actor = getActorDisplayName();

    setProbationRecords((prev) =>
      prev.map((rec) => {
        if (rec.employeeId !== employeeId) return rec;
        const newAudits: ProbationAuditEntry[] = [];

        const updatedTrainings = (rec.trainings || []).map((tr) => {
          if (tr.id !== trainingId) return tr;
          const existingVideos = computeTrainingCourseStats(tr).videos;
          let newlyCompletedVideoTitle: string | null = null;

          const updatedVideos = existingVideos.map((vid) => {
            if (vid.id !== videoId) return vid;

            const nextSeconds =
              payload.watchProgressSeconds !== undefined
                ? Math.max(0, Math.min(vid.durationSeconds, payload.watchProgressSeconds))
                : vid.watchProgressSeconds;

            const computedFromSeconds =
              vid.durationSeconds > 0
                ? Math.min(100, Math.round((nextSeconds / vid.durationSeconds) * 100))
                : 0;

            const nextPct =
              payload.completionPercentage !== undefined
                ? Math.max(0, Math.min(100, payload.completionPercentage))
                : Math.max(vid.completionPercentage, computedFromSeconds);

            // Strict >= 90% completion rule: never mark complete just by opening
            const meetsThreshold = nextPct >= 90;
            const nextIsCompleted =
              payload.markComplete === false
                ? false
                : meetsThreshold
                ? true
                : vid.isCompleted;

            if (!vid.isCompleted && nextIsCompleted) {
              newlyCompletedVideoTitle = vid.title;
            }

            return {
              ...vid,
              watchProgressSeconds: nextSeconds,
              completionPercentage: nextIsCompleted && nextPct < 100 ? nextPct : nextPct,
              isCompleted: nextIsCompleted,
              completedAt: nextIsCompleted ? vid.completedAt || today : undefined,
              lastWatchedAt: nowStamp,
              notes: payload.notes !== undefined ? payload.notes : vid.notes,
            };
          });

          const totalVideos = updatedVideos.length;
          const completedVideos = updatedVideos.filter(
            (v) => v.isCompleted || v.completionPercentage >= 90
          ).length;
          const courseProgress =
            totalVideos > 0
              ? Math.round(
                  updatedVideos.reduce((s, v) => s + v.completionPercentage, 0) / totalVideos
                )
              : tr.progressPercentage;
          const allVideosDone = totalVideos > 0 && completedVideos === totalVideos;

          let nextStatus: ProbationTrainingStatus;
          if (tr.score !== undefined && tr.score < tr.passingScore) {
            nextStatus = 'Failed';
          } else if (allVideosDone) {
            nextStatus = 'Completed';
          } else if (
            courseProgress > 0 ||
            updatedVideos.some((v) => v.watchProgressSeconds > 0)
          ) {
            nextStatus = 'In Progress';
          } else {
            nextStatus = 'Not Started';
          }

          if (newlyCompletedVideoTitle) {
            newAudits.push(
              makeProbationAudit(
                'LMS Video Learning',
                'Video Completed',
                `${tr.trainingName} — "${newlyCompletedVideoTitle}" completed`,
                actor
              )
            );
          }

          if (tr.status !== 'Completed' && nextStatus === 'Completed') {
            newAudits.push(
              makeProbationAudit(
                'Probation Training & LMS',
                'LMS Course Completed',
                `Completed all ${totalVideos} videos in "${tr.trainingName}"`,
                actor
              )
            );
          }

          return {
            ...tr,
            videos: updatedVideos,
            progressPercentage: allVideosDone ? 100 : courseProgress,
            status: nextStatus,
            completedAt: nextStatus === 'Completed' ? tr.completedAt || today : undefined,
          };
        });

        return {
          ...rec,
          trainings: updatedTrainings,
          auditHistory:
            newAudits.length > 0 ? [...(rec.auditHistory || []), ...newAudits] : rec.auditHistory,
        };
      })
    );
  };

  const submitProbationFeedback = (
    employeeId: string,
    feedback: Omit<
      ProbationFeedbackRecord,
      'id' | 'submittedAt' | 'submittedBy' | 'reviewerRole' | 'averageRating'
    >
  ) => {
    const today = new Date().toISOString().split('T')[0];
    const actor = getActorDisplayName();
    const target = probationRecords.find((r) => r.employeeId === employeeId);
    const values = Object.values(feedback.ratings);
    const avg =
      Math.round((values.reduce((s, n) => s + n, 0) / Math.max(values.length, 1)) * 10) / 10;

    const entry: ProbationFeedbackRecord = {
      id: `PFB-${Date.now()}`,
      submittedAt: today,
      submittedBy: actor,
      reviewerRole: activeRole,
      ratings: feedback.ratings,
      averageRating: avg,
      strengths: feedback.strengths?.trim() || undefined,
      areasForImprovement: feedback.areasForImprovement?.trim() || undefined,
      managerComments: feedback.managerComments,
      hrComments: feedback.hrComments?.trim() || undefined,
      recommendation: feedback.recommendation,
    };

    setProbationRecords((prev) =>
      prev.map((rec) =>
        rec.employeeId === employeeId
          ? {
              ...rec,
              feedbacks: [entry, ...(rec.feedbacks || [])],
              auditHistory: [
                ...(rec.auditHistory || []),
                makeProbationAudit(
                  'Probation Feedback',
                  'Stage Completed → Final Review Unlocked',
                  `Avg Rating: ${avg}/5 · Recommendation: ${feedback.recommendation || '—'} · Comments: ${feedback.managerComments.slice(0, 90)}`,
                  actor
                ),
              ],
            }
          : rec
      )
    );

    if (target) {
      recordFieldOpsAudit({
        module: 'Probation Tracking',
        action: 'Probation Feedback Recorded',
        entityId: employeeId,
        entityName: target.employeeName,
        previousValue: (target.feedbacks || []).length > 0 ? 'Feedback Updated' : 'Pending',
        newValue: `${avg}/5 (${feedback.recommendation || 'Reviewed'})`,
        reason: feedback.managerComments.slice(0, 120),
      });
    }

    showToast('success', `Probation feedback saved (Avg: ${avg}/5). Final Review unlocked.`, 'Feedback Saved');
  };

  const completeAttendanceEvaluation = (
    employeeId: string,
    status: 'Satisfactory' | 'Needs Improvement',
    remarks?: string
  ) => {
    const today = new Date().toISOString().split('T')[0];
    const actor = getActorDisplayName();
    const target = probationRecords.find((r) => r.employeeId === employeeId);
    const prevStatus = target?.attendanceEvaluationStatus || 'Pending';

    setProbationRecords((prev) =>
      prev.map((rec) =>
        rec.employeeId === employeeId
          ? {
              ...rec,
              attendanceEvaluated: true,
              attendanceEvaluationStatus: status,
              attendanceEvaluatedAt: today,
              attendanceEvaluatedBy: actor,
              attendanceEvaluationRemarks: remarks?.trim() || undefined,
              auditHistory: [
                ...(rec.auditHistory || []),
                makeProbationAudit(
                  'Attendance Evaluation',
                  `Stage Completed (${status}) → Probation Feedback Unlocked`,
                  `Previous: ${prevStatus} → New: ${status}${remarks?.trim() ? ` · ${remarks.trim()}` : ''}`,
                  actor
                ),
              ],
            }
          : rec
      )
    );

    if (target) {
      recordFieldOpsAudit({
        module: 'Probation Tracking',
        action: 'Attendance Evaluation Completed',
        entityId: employeeId,
        entityName: target.employeeName,
        previousValue: prevStatus,
        newValue: status,
        reason: remarks?.trim() || `Evaluated as ${status} by ${actor}`,
      });
    }

    showToast(
      'success',
      `Attendance evaluation completed (${status}). Probation Feedback unlocked.`,
      'Attendance Evaluation Completed'
    );
  };

  const submitProbationConfirmationForm = (
    employeeId: string,
    form: Omit<ProbationConfirmationForm, 'submittedAt' | 'submittedBy'>
  ) => {
    const today = new Date().toISOString().split('T')[0];
    const actor = getActorDisplayName();
    const submittedForm: ProbationConfirmationForm = {
      ...form,
      submittedAt: today,
      submittedBy: actor,
    };

    setProbationRecords((prev) =>
      prev.map((rec) =>
        rec.employeeId === employeeId
          ? {
              ...rec,
              confirmationForm: submittedForm,
              probationStatus: 'Pending HR Approval',
              auditHistory: [
                ...(rec.auditHistory || []),
                makeProbationAudit(
                  'Final Probation Review',
                  'Confirmation Form Submitted → Pending HR Approval',
                  `Score: ${form.overallScore}% · Recommendation: ${form.overallRecommendation}`,
                  actor
                ),
              ],
            }
          : rec
      )
    );

    showToast(
      'success',
      'Final Probation Review & Confirmation Form submitted. Status updated to Pending HR Approval.',
      'Pending HR Approval'
    );
  };

  const updateProvisioningRecord = (employeeId: string, updates: Partial<EmployeeProvisioningRecord>) => {
    ensureProvisioningRecord(employeeId, true);
    setProvisioningRecords((prev) =>
      prev.map((rec) => {
        if (rec.employeeId !== employeeId) return rec;
        const nextRec = { ...rec, ...updates };
        if (nextRec.provisioningStatus === 'Pending') {
          nextRec.provisioningStatus = 'In Progress';
        }
        return nextRec;
      })
    );
    showToast('success', 'Provisioning configuration saved.', 'Provisioning Updated');
  };

  const toggleProvisioningApplication = (
    employeeId: string,
    appId: string,
    accessLevel?: ProvisioningApplicationAccess['accessLevel']
  ) => {
    const today = new Date().toISOString().split('T')[0];
    const actor = getActorDisplayName();
    setProvisioningRecords((prev) =>
      prev.map((rec) => {
        if (rec.employeeId !== employeeId) return rec;
        const updatedApps = rec.applications.map((app) => {
          if (app.id !== appId) return app;
          if (accessLevel && accessLevel !== app.accessLevel) {
            return {
              ...app,
              accessLevel,
              granted: true,
              grantedAt: today,
              grantedBy: actor,
            };
          }
          const nextGranted = !app.granted;
          return {
            ...app,
            granted: nextGranted,
            grantedAt: nextGranted ? today : undefined,
            grantedBy: nextGranted ? actor : undefined,
          };
        });
        return {
          ...rec,
          applications: updatedApps,
          provisioningStatus: rec.provisioningStatus === 'Pending' ? 'In Progress' : rec.provisioningStatus,
        };
      })
    );
  };

  const assignDeviceInProvisioning = (employeeId: string, deviceItemId: string, assetId?: string) => {
    const today = new Date().toISOString().split('T')[0];
    const actor = getActorDisplayName();
    const emp = employees.find((e) => e.id === employeeId);
    const chosenAsset = assetId ? assets.find((a) => a.id === assetId) : undefined;

    if (chosenAsset && emp) {
      assignAsset({
        assetId: chosenAsset.id,
        employeeId: emp.id,
        department: emp.department,
        condition: chosenAsset.condition || 'Good',
        remarks: `Assigned during post-onboarding IT & device provisioning (${emp.employeeCode})`,
      });
    }

    setProvisioningRecords((prev) =>
      prev.map((rec) => {
        if (rec.employeeId !== employeeId) return rec;
        const updatedDevices = rec.devices.map((dev) => {
          if (dev.id !== deviceItemId) return dev;
          if (chosenAsset) {
            return {
              ...dev,
              status: 'Assigned' as const,
              assetId: chosenAsset.id,
              assetTag: chosenAsset.assetTag,
              serialNo: chosenAsset.serialNo,
              assignedAt: today,
              assignedBy: actor,
            };
          }
          const nextStatus: 'Pending' | 'Assigned' = dev.status === 'Assigned' ? 'Pending' : 'Assigned';
          return {
            ...dev,
            status: nextStatus,
            assetTag:
              nextStatus === 'Assigned'
                ? dev.assetTag || `ZKC-IT-${rec.employeeCode.replace('ZKC-', '')}`
                : undefined,
            assignedAt: nextStatus === 'Assigned' ? today : undefined,
            assignedBy: nextStatus === 'Assigned' ? actor : undefined,
          };
        });
        return {
          ...rec,
          devices: updatedDevices,
          provisioningStatus: rec.provisioningStatus === 'Pending' ? 'In Progress' : rec.provisioningStatus,
        };
      })
    );
    showToast('success', 'Device / asset provisioning updated.', 'Device Provisioned');
  };

  const toggleProvisioningOtherAccess = (employeeId: string, accessId: string) => {
    const today = new Date().toISOString().split('T')[0];
    const actor = getActorDisplayName();
    setProvisioningRecords((prev) =>
      prev.map((rec) => {
        if (rec.employeeId !== employeeId) return rec;
        const updatedOther = rec.otherAccess.map((item) => {
          if (item.id !== accessId) return item;
          const nextCompleted = !item.completed;
          return {
            ...item,
            completed: nextCompleted,
            completedAt: nextCompleted ? today : undefined,
            completedBy: nextCompleted ? actor : undefined,
          };
        });
        return {
          ...rec,
          otherAccess: updatedOther,
          provisioningStatus: rec.provisioningStatus === 'Pending' ? 'In Progress' : rec.provisioningStatus,
        };
      })
    );
  };

  const provisionEmployeeAsset: HRMSContextType['provisionEmployeeAsset'] = (employeeId, input) => {
    const emp = employees.find((e) => e.id === employeeId);
    if (!emp) {
      showToast('error', 'Canonical employee record not found.', 'Provisioning Error');
      return null;
    }

    ensureProvisioningRecord(employeeId, true);
    const currentProv = provisioningRecords.find((r) => r.employeeId === employeeId);
    const activeAssignedBranchId = currentProv?.assignedBranchId || emp.branchId || emp.branch;
    const activeAssignedBranchName = activeAssignedBranchId
      ? getBranchNameById(activeAssignedBranchId)
      : emp.branchName;

    const nowIso = new Date().toISOString();
    const todayStr = input.assignedDate || nowIso.split('T')[0];
    const issuedTime =
      input.issuedTime ||
      new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    const actor = getActorDisplayName();
    const physical = isPhysicalAssetType(input.assetType);

    let linkedAssetId: string | undefined = input.existingAssetId || undefined;
    let resolvedAssetTag = input.assetCode?.trim() || '';
    let resolvedSerial = input.serialNumber?.trim() || '';
    let resolvedName = input.assetName.trim();

    if (physical) {
      const existingMaster = linkedAssetId ? assets.find((a) => a.id === linkedAssetId) : undefined;
      const mappedCond = mapProvisionedConditionToAssetCondition(input.condition);

      if (existingMaster) {
        const assetBranchId =
          existingMaster.branchId || resolveBranchIdFromName(existingMaster.currentLocation);
        if (
          assetBranchId &&
          activeAssignedBranchId &&
          assetBranchId !== activeAssignedBranchId &&
          !input.authorizeCrossBranchTransfer
        ) {
          showToast(
            'error',
            `Asset ${existingMaster.assetTag} belongs to ${getBranchNameById(assetBranchId)}, while ${emp.fullName} belongs to ${activeAssignedBranchName}. Enable Inter-Branch Asset Transfer and provide a transfer reason to proceed.`,
            'Branch Mismatch'
          );
          return null;
        }

        linkedAssetId = existingMaster.id;
        resolvedAssetTag = resolvedAssetTag || existingMaster.assetTag;
        resolvedSerial = resolvedSerial || existingMaster.serialNo;
        resolvedName = resolvedName || existingMaster.name;

        if (input.status === 'Issued' || input.status === 'Active') {
          assignAsset({
            assetId: existingMaster.id,
            employeeId: emp.id,
            department: emp.department,
            condition: mappedCond,
            remarks: input.remarks || `Provisioned during probation (${input.assetType})`,
            authorizeCrossBranchTransfer: input.authorizeCrossBranchTransfer,
            transferReason: input.transferReason,
          });
        } else if (input.status === 'Reserved') {
          updateAssetStatus(
            existingMaster.id,
            'Allocated',
            input.remarks || `Reserved for ${emp.fullName} (${emp.id}) during probation provisioning`
          );
        }
      } else {
        // Quick-Register new physical asset into canonical Asset Master & link atomically
        const prefixMap: Record<ProvisioningAssetType, string> = {
          Laptop: 'LAP',
          Desktop: 'DSK',
          'Mobile Phone': 'MOB',
          'SIM Card': 'SIM',
          Monitor: 'MON',
          Keyboard: 'KBD',
          Mouse: 'MSE',
          Headset: 'HST',
          'ID Card': 'IDC',
          'Access Card': 'ACC',
          'Company Email': 'EML',
          'Company Vehicle': 'VEH',
          Other: 'AST',
        };
        const suffix = String(Date.now()).slice(-4);
        const generatedTag = resolvedAssetTag || `${prefixMap[input.assetType]}-${suffix}`;
        const generatedSerial =
          resolvedSerial ||
          input.specifications?.simIccid ||
          input.specifications?.imei1 ||
          input.specifications?.cardNumber ||
          `SN-${prefixMap[input.assetType]}-${suffix}`;
        const modelText =
          [input.specifications?.brand, input.specifications?.model].filter(Boolean).join(' ') ||
          input.specifications?.telecomProvider ||
          input.assetType;

        const isAssignedNow = input.status === 'Issued' || input.status === 'Active';
        const createdAsset = addAsset({
          assetTag: generatedTag,
          name: resolvedName || `${input.assetType} (${generatedTag})`,
          category: mapProvisioningTypeToAssetCategory(input.assetType),
          modelNo: modelText,
          serialNo: generatedSerial,
          manufacturer: input.specifications?.brand || input.specifications?.telecomProvider || 'ZKC Corporate',
          purchaseDate: todayStr,
          branchId: activeAssignedBranchId,
          branchName: activeAssignedBranchName || emp.branchName || getBranchNameById(DEFAULT_PRIMARY_BRANCH_ID),
          currentLocation: activeAssignedBranchName || emp.branchName || getBranchNameById(DEFAULT_PRIMARY_BRANCH_ID),
          assignedTo: isAssignedNow ? emp.fullName : undefined,
          assignedEmployeeId: isAssignedNow ? emp.id : undefined,
          assignedDepartment: isAssignedNow ? emp.department : undefined,
          assignedDate: isAssignedNow ? todayStr : undefined,
          condition: mappedCond,
          status: isAssignedNow ? 'Assigned' : input.status === 'Reserved' ? 'Allocated' : 'Available',
        });

        linkedAssetId = createdAsset.id;
        resolvedAssetTag = createdAsset.assetTag;
        resolvedSerial = createdAsset.serialNo;
        resolvedName = createdAsset.name;
      }
    } else {
      // Non-physical Company Email (strictly ZERO password storage)
      resolvedName = resolvedName || input.specifications?.emailAddress || emp.officialEmail || emp.email;
      resolvedAssetTag = resolvedAssetTag || 'EMAIL-ACCT';
    }

    const newAllocation: ProvisionedAssetAllocation = {
      id: `PAA-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      employeeId: emp.id,
      assetId: linkedAssetId,
      assetType: input.assetType,
      assetName: resolvedName || input.assetType,
      assetCode: resolvedAssetTag || undefined,
      serialNumber: resolvedSerial || undefined,
      quantity: Math.max(1, input.quantity || 1),
      assignedDate: todayStr,
      issuedTime,
      condition: input.condition,
      status: input.status,
      issuedBy: actor,
      receivedBy: emp.fullName,
      assignedBranchId: activeAssignedBranchId,
      assignedBranchName: activeAssignedBranchName,
      accessories: input.accessories?.trim() || undefined,
      remarks: input.remarks?.trim() || undefined,
      specifications: input.specifications,
      updatedAt: nowIso,
      updatedBy: actor,
    };

    const actionVerb: ProvisioningAuditAction =
      input.status === 'Requested'
        ? 'Asset Requested'
        : input.status === 'Reserved'
        ? 'Asset Reserved'
        : 'Asset Issued';

    let wasFirstProvisioningActivity = false;

    setProvisioningRecords((prev) =>
      prev.map((rec) => {
        if (rec.employeeId !== emp.id) return rec;

        const existingAssets = rec.provisionedAssets || [];
        const existingLog = rec.provisioningAuditLog || [];
        wasFirstProvisioningActivity = existingAssets.length === 0 && existingLog.length === 0;

        const nextAllocations = [newAllocation, ...existingAssets];
        const nextChecklist = ensureBasicChecklist(rec.basicChecklist);

        const newAuditEntries: ProvisioningAuditEntry[] = [
          {
            id: `PAUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            employeeId: emp.id,
            assetId: linkedAssetId,
            allocationId: newAllocation.id,
            action: actionVerb,
            performedBy: actor,
            performedByRole: activeRole,
            timestamp: nowIso,
            remarks: `${newAllocation.assetType}: ${newAllocation.assetName}${
              newAllocation.assetCode ? ` (${newAllocation.assetCode})` : ''
            } — Status: ${newAllocation.status}${newAllocation.remarks ? ` · ${newAllocation.remarks}` : ''}`,
          },
        ];

        if (wasFirstProvisioningActivity) {
          newAuditEntries.push({
            id: `PAUD-START-${Date.now()}`,
            employeeId: emp.id,
            action: 'Provisioning Created',
            performedBy: actor,
            performedByRole: activeRole,
            timestamp: nowIso,
            remarks: `Employee asset provisioning initiated for ${emp.fullName} (${emp.id}).`,
          });
        }

        // Sync matching IT Provisioning device slot or officialEmail seamlessly
        const nextDevices = rec.devices.map((dev) => {
          const lower = dev.deviceType.toLowerCase();
          const typeLower = input.assetType.toLowerCase();
          const matchesSlot =
            (typeLower === 'laptop' && lower.includes('laptop')) ||
            (typeLower === 'sim card' && lower.includes('sim')) ||
            (typeLower === 'mobile phone' && (lower.includes('mobile') || lower.includes('phone'))) ||
            (typeLower === 'id card' && lower.includes('id')) ||
            (typeLower === 'access card' && lower.includes('access'));
          if (matchesSlot && (input.status === 'Issued' || input.status === 'Active')) {
            return {
              ...dev,
              status: 'Assigned' as const,
              assetId: linkedAssetId,
              assetTag: resolvedAssetTag || dev.assetTag,
              serialNo: resolvedSerial || dev.serialNo,
              assignedAt: todayStr,
              assignedBy: actor,
            };
          }
          return dev;
        });

        const nextEmail =
          input.assetType === 'Company Email' && input.specifications?.emailAddress
            ? input.specifications.emailAddress.trim()
            : rec.officialEmail;

        const nextEmailProvisioned =
          input.assetType === 'Company Email' &&
          (input.status === 'Issued' || input.status === 'Active')
            ? true
            : rec.emailProvisioned;

        const nextEmailProvider: EmployeeProvisioningRecord['emailProvider'] =
          input.assetType === 'Company Email' &&
          (input.specifications?.emailProvider === 'Google Workspace' ||
            input.specifications?.emailProvider === 'Microsoft 365')
            ? input.specifications.emailProvider
            : rec.emailProvider;

        const provisionalRec: EmployeeProvisioningRecord = {
          ...rec,
          officialEmail: nextEmail,
          emailProvisioned: nextEmailProvisioned,
          emailProvider: nextEmailProvider,
          devices: nextDevices,
          provisionedAssets: nextAllocations,
          basicChecklist: nextChecklist,
          provisioningDate: rec.provisioningDate || todayStr,
          provisioningStatus:
            rec.provisioningStatus === 'Pending' ? 'In Progress' : rec.provisioningStatus,
          provisioningAuditLog: [...newAuditEntries, ...existingLog],
        };

        const summary = computeAssetProvisioningSummary(provisionalRec);
        return {
          ...provisionalRec,
          assetProvisioningStatus: summary.status,
        };
      })
    );

    if (!physical) {
      logWorkActivity({
        employeeId: emp.id,
        eventType: 'Asset Assigned',
        title: `Company Email Provisioned: ${resolvedName}`,
        details: `${input.assetType} (${resolvedName}) provisioned for ${emp.fullName} by ${actor}.`,
      });
    }

    // Emit real HRMS notifications via NotificationContext bus
    if (wasFirstProvisioningActivity) {
      emitHrmsNotification({
        dedupeKey: `prov-started-${emp.id}`,
        category: 'System',
        type: 'ASSET_PROVISIONING_STARTED',
        title: 'Asset Provisioning Started',
        message: `Company asset provisioning has started for ${emp.fullName} (${emp.id}).`,
        recipientUserIds: [emp.id],
        subjectEmployeeId: emp.id,
        relatedEntityType: 'EMPLOYEE_PROVISIONING',
        relatedEntityId: emp.id,
        targetModule: 'probation',
        actionLabel: 'View Provisioning',
        severity: 'info',
      });
    }

    if (input.status === 'Issued' || input.status === 'Active') {
      emitHrmsNotification({
        dedupeKey: `asset-assigned-${newAllocation.id}`,
        category: 'Approval',
        type: 'ASSET_ACKNOWLEDGEMENT_REQUIRED',
        title: 'Employee Acknowledgement Required',
        message: `${newAllocation.assetType} (${newAllocation.assetName}${
          newAllocation.assetCode ? ` · ${newAllocation.assetCode}` : ''
        }) has been assigned to you. Please confirm receipt.`,
        recipientUserIds: [emp.id],
        subjectEmployeeId: emp.id,
        relatedEntityType: 'PROVISIONED_ASSET',
        relatedEntityId: newAllocation.id,
        targetModule: 'probation',
        actionLabel: 'Acknowledge Receipt',
        severity: 'warning',
      });
    } else if (input.status === 'Reserved') {
      emitHrmsNotification({
        dedupeKey: `asset-ready-${newAllocation.id}`,
        category: 'System',
        type: 'ASSET_READY_FOR_COLLECTION',
        title: 'Asset Ready for Collection',
        message: `${newAllocation.assetType} (${newAllocation.assetName}) is reserved and ready for collection.`,
        recipientUserIds: [emp.id],
        subjectEmployeeId: emp.id,
        relatedEntityType: 'PROVISIONED_ASSET',
        relatedEntityId: newAllocation.id,
        targetModule: 'probation',
        actionLabel: 'View Provisioning',
        severity: 'info',
      });
    }

    showToast(
      'success',
      `${newAllocation.assetType} (${newAllocation.assetName}) provisioned for ${emp.fullName}.`,
      'Asset Provisioned'
    );

    return newAllocation;
  };

  const updateProvisionedAsset: HRMSContextType['updateProvisionedAsset'] = (
    employeeId,
    allocationId,
    updates
  ) => {
    const actor = getActorDisplayName();
    const nowIso = new Date().toISOString();
    const rec = provisioningRecords.find((r) => r.employeeId === employeeId);
    const existing = rec?.provisionedAssets?.find((a) => a.id === allocationId);
    if (!rec || !existing) return;

    const nextStatus = updates.status || existing.status;
    const nextCondition = updates.condition || existing.condition;

    // Synchronize canonical Asset Master when linked
    if (existing.assetId) {
      if (nextStatus === 'Returned') {
        returnAsset(
          existing.assetId,
          mapProvisionedConditionToAssetCondition(nextCondition),
          updates.remarks || 'Returned from employee provisioning'
        );
      } else if (nextStatus === 'Damaged') {
        updateAssetStatus(existing.assetId, 'Damaged', updates.remarks || 'Marked damaged during probation');
      } else if (nextStatus === 'Lost') {
        updateAssetStatus(existing.assetId, 'Lost', updates.remarks || 'Marked lost/missing');
      } else if (nextStatus === 'Replaced') {
        returnAsset(
          existing.assetId,
          mapProvisionedConditionToAssetCondition(nextCondition),
          updates.remarks || 'Replaced during provisioning'
        );
      } else if (nextStatus === 'Cancelled') {
        updateAssetStatus(existing.assetId, 'Available', updates.remarks || 'Provisioning cancelled');
      } else if (
        (nextStatus === 'Issued' || nextStatus === 'Active') &&
        existing.status !== 'Issued' &&
        existing.status !== 'Active'
      ) {
        const emp = employees.find((e) => e.id === employeeId);
        if (emp) {
          assignAsset({
            assetId: existing.assetId,
            employeeId: emp.id,
            department: emp.department,
            condition: mapProvisionedConditionToAssetCondition(nextCondition),
            remarks: updates.remarks || 'Issued via probation provisioning update',
          });
        }
      }
    }

    const auditAction: ProvisioningAuditAction =
      nextStatus === 'Returned'
        ? 'Asset Returned'
        : nextStatus === 'Damaged'
        ? 'Asset Marked Damaged'
        : nextStatus === 'Lost'
        ? 'Asset Marked Missing'
        : nextStatus === 'Replaced'
        ? 'Asset Replaced'
        : nextStatus === 'Reserved'
        ? 'Asset Reserved'
        : nextStatus === 'Issued' && existing.status !== 'Issued'
        ? 'Asset Issued'
        : 'Asset Updated';

    setProvisioningRecords((prev) =>
      prev.map((r) => {
        if (r.employeeId !== employeeId) return r;
        const nextAssets = (r.provisionedAssets || []).map((a) => {
          if (a.id !== allocationId) return a;
          return {
            ...a,
            ...updates,
            condition: nextCondition,
            status: nextStatus,
            updatedAt: nowIso,
            updatedBy: actor,
            returnDetails:
              nextStatus === 'Returned' || nextStatus === 'Damaged' || nextStatus === 'Lost'
                ? {
                    returnedAt: nowIso.split('T')[0],
                    returnedBy: actor,
                    returnOutcome: (
                      nextStatus === 'Lost'
                        ? 'Missing'
                        : nextStatus === 'Damaged'
                        ? 'Damaged'
                        : 'Returned'
                    ) as 'Returned' | 'Damaged' | 'Missing',
                    returnedCondition: nextCondition,
                    returnRemarks: updates.remarks || a.remarks,
                  }
                : a.returnDetails,
          };
        });

        const auditEntry: ProvisioningAuditEntry = {
          id: `PAUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          employeeId,
          assetId: existing.assetId,
          allocationId,
          action: auditAction,
          performedBy: actor,
          performedByRole: activeRole,
          timestamp: nowIso,
          remarks: `${existing.assetType} (${updates.assetName || existing.assetName}) updated: Status ${existing.status} → ${nextStatus}, Condition: ${nextCondition}${
            updates.remarks ? ` · ${updates.remarks}` : ''
          }`,
        };

        const provisional: EmployeeProvisioningRecord = {
          ...r,
          provisionedAssets: nextAssets,
          provisioningAuditLog: [auditEntry, ...(r.provisioningAuditLog || [])],
        };
        const summary = computeAssetProvisioningSummary(provisional);
        return {
          ...provisional,
          assetProvisioningStatus: summary.status,
        };
      })
    );

    if (
      (nextStatus === 'Issued' || nextStatus === 'Active') &&
      existing.status !== 'Issued' &&
      existing.status !== 'Active'
    ) {
      emitHrmsNotification({
        dedupeKey: `asset-issued-upd-${allocationId}-${Date.now()}`,
        category: 'Approval',
        type: 'ASSET_ACKNOWLEDGEMENT_REQUIRED',
        title: 'Employee Acknowledgement Required',
        message: `${existing.assetType} (${updates.assetName || existing.assetName}) has been issued. Please confirm receipt.`,
        recipientUserIds: [employeeId],
        subjectEmployeeId: employeeId,
        relatedEntityType: 'PROVISIONED_ASSET',
        relatedEntityId: allocationId,
        targetModule: 'probation',
        actionLabel: 'Acknowledge Receipt',
        severity: 'warning',
      });
    }

    showToast('success', `${existing.assetType} updated (${nextStatus}).`, 'Asset Updated');
  };

  const acknowledgeProvisionedAsset: HRMSContextType['acknowledgeProvisionedAsset'] = (
    employeeId,
    allocationId,
    payload
  ) => {
    if (!payload.confirmed) {
      showToast('error', 'Please check the receipt confirmation checkbox first.', 'Confirmation Required');
      return false;
    }

    const emp = employees.find((e) => e.id === employeeId);
    const rec = provisioningRecords.find((r) => r.employeeId === employeeId);
    const alloc = rec?.provisionedAssets?.find((a) => a.id === allocationId);
    if (!emp || !rec || !alloc) return false;

    const nowIso = new Date().toISOString();
    const actor = emp.fullName;

    let becameCompleted = false;

    setProvisioningRecords((prev) =>
      prev.map((r) => {
        if (r.employeeId !== employeeId) return r;
        const prevSummary = computeAssetProvisioningSummary(r);

        const nextAssets = (r.provisionedAssets || []).map((a) => {
          if (a.id !== allocationId) return a;
          return {
            ...a,
            status: a.status === 'Issued' ? ('Active' as const) : a.status,
            acknowledgement: {
              confirmed: true,
              acknowledgedBy: actor,
              acknowledgedAt: nowIso,
              employeeId: emp.id,
              typedSignature: payload.typedSignature?.trim() || undefined,
              signatureDataUrl: payload.signatureDataUrl || undefined,
            },
            updatedAt: nowIso,
            updatedBy: actor,
          };
        });

        const ackAudit: ProvisioningAuditEntry = {
          id: `PAUD-ACK-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          employeeId: emp.id,
          assetId: alloc.assetId,
          allocationId: alloc.id,
          action: 'Asset Acknowledged',
          performedBy: actor,
          performedByRole: activeRole,
          timestamp: nowIso,
          remarks: `${emp.fullName} (${emp.id}) confirmed receipt of ${alloc.assetType} (${alloc.assetName})${
            payload.signatureDataUrl
              ? ' with drawn signature'
              : payload.typedSignature
              ? ` signed "${payload.typedSignature.trim()}"`
              : ''
          }.`,
        };

        const provisional: EmployeeProvisioningRecord = {
          ...r,
          provisionedAssets: nextAssets,
          provisioningAuditLog: [ackAudit, ...(r.provisioningAuditLog || [])],
        };

        const nextSummary = computeAssetProvisioningSummary(provisional);
        if (prevSummary.status !== 'Completed' && nextSummary.status === 'Completed') {
          becameCompleted = true;
          provisional.provisioningAuditLog = [
            {
              id: `PAUD-DONE-${Date.now()}`,
              employeeId: emp.id,
              action: 'Provisioning Completed',
              performedBy: actor,
              performedByRole: activeRole,
              timestamp: nowIso,
              remarks: `All required assets provisioned and acknowledged by ${emp.fullName} (${emp.id}).`,
            },
            ...(provisional.provisioningAuditLog || []),
          ];
        }

        return {
          ...provisional,
          assetProvisioningStatus: nextSummary.status,
        };
      })
    );

    logWorkActivity({
      employeeId: emp.id,
      eventType: 'Asset Assigned',
      title: `Receipt Acknowledged: ${alloc.assetType}`,
      details: `${emp.fullName} acknowledged receipt of ${alloc.assetName}${
        alloc.assetCode ? ` (${alloc.assetCode})` : ''
      }.`,
      assetId: alloc.assetId,
    });

    if (becameCompleted) {
      emitHrmsNotification({
        dedupeKey: `prov-completed-${emp.id}-${Date.now()}`,
        category: 'System',
        type: 'PROVISIONING_COMPLETED',
        title: 'Provisioning Completed',
        message: `${emp.fullName} (${emp.id}) has acknowledged all required provisioned company assets.`,
        recipientRoles: ['super_admin', 'hr_manager'],
        subjectEmployeeId: emp.id,
        relatedEntityType: 'EMPLOYEE_PROVISIONING',
        relatedEntityId: emp.id,
        targetModule: 'probation',
        actionLabel: 'Review Provisioning',
        severity: 'success',
      });
    }

    showToast(
      'success',
      `Receipt confirmed for ${alloc.assetType} (${alloc.assetName}).`,
      'Asset Acknowledged'
    );
    return true;
  };

  const toggleProvisioningChecklistRequired: HRMSContextType['toggleProvisioningChecklistRequired'] = (
    employeeId,
    checklistKey,
    required
  ) => {
    const emp = employees.find((e) => e.id === employeeId);
    const actor = getActorDisplayName();
    const nowIso = new Date().toISOString();

    ensureProvisioningRecord(employeeId, true);

    let becameCompleted = false;

    setProvisioningRecords((prev) =>
      prev.map((r) => {
        if (r.employeeId !== employeeId) return r;
        const prevSummary = computeAssetProvisioningSummary(r);
        const currentList = ensureBasicChecklist(r.basicChecklist);
        let toggledLabel: string = checklistKey;

        const nextChecklist = currentList.map((item) => {
          if (item.key !== checklistKey) return item;
          toggledLabel = item.label;
          return {
            ...item,
            required,
            markedNotRequiredBy: required ? undefined : actor,
            markedNotRequiredAt: required ? undefined : nowIso,
          };
        });

        const auditEntry: ProvisioningAuditEntry = {
          id: `PAUD-CHK-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          employeeId,
          action: 'Checklist Updated',
          performedBy: actor,
          performedByRole: activeRole,
          timestamp: nowIso,
          remarks: `${toggledLabel} marked as ${required ? 'Required' : 'Not Required'}.`,
        };

        const provisional: EmployeeProvisioningRecord = {
          ...r,
          basicChecklist: nextChecklist,
          provisioningAuditLog: [auditEntry, ...(r.provisioningAuditLog || [])],
        };

        const nextSummary = computeAssetProvisioningSummary(provisional);
        if (prevSummary.status !== 'Completed' && nextSummary.status === 'Completed') {
          becameCompleted = true;
          provisional.provisioningAuditLog = [
            {
              id: `PAUD-DONE-${Date.now()}`,
              employeeId,
              action: 'Provisioning Completed',
              performedBy: actor,
              performedByRole: activeRole,
              timestamp: nowIso,
              remarks: `All required provisioning items completed or marked Not Required for ${emp?.fullName || employeeId}.`,
            },
            ...(provisional.provisioningAuditLog || []),
          ];
        }

        return {
          ...provisional,
          assetProvisioningStatus: nextSummary.status,
        };
      })
    );

    if (becameCompleted && emp) {
      emitHrmsNotification({
        dedupeKey: `prov-completed-chk-${emp.id}-${Date.now()}`,
        category: 'System',
        type: 'PROVISIONING_COMPLETED',
        title: 'Provisioning Completed',
        message: `Asset provisioning checklist completed for ${emp.fullName} (${emp.id}).`,
        recipientRoles: ['super_admin', 'hr_manager'],
        subjectEmployeeId: emp.id,
        relatedEntityType: 'EMPLOYEE_PROVISIONING',
        relatedEntityId: emp.id,
        targetModule: 'probation',
        actionLabel: 'View Provisioning',
        severity: 'success',
      });
    }

    showToast(
      'info',
      `Checklist item marked as ${required ? 'Required' : 'Not Required'}.`,
      'Checklist Updated'
    );
  };

  const processAssetReturn: HRMSContextType['processAssetReturn'] = (employeeId, params) => {
    const actor = getActorDisplayName();
    const nowIso = new Date().toISOString();
    const todayStr = nowIso.split('T')[0];

    const rec = provisioningRecords.find((r) => r.employeeId === employeeId);
    const matchingAlloc = rec?.provisionedAssets?.find(
      (a) =>
        (params.allocationId && a.id === params.allocationId) ||
        (params.assetId && a.assetId === params.assetId)
    );
    const targetAssetId = params.assetId || matchingAlloc?.assetId;
    const mappedReturnCond: NonNullable<AssetRecord['condition']> =
      params.outcome === 'Damaged'
        ? 'Damaged'
        : mapProvisionedConditionToAssetCondition(params.condition || 'Good');

    // 1. Update canonical Asset Master
    if (targetAssetId) {
      if (params.outcome === 'Missing') {
        setAssets((prev) =>
          prev.map((a) =>
            a.id === targetAssetId
              ? {
                  ...a,
                  status: 'Lost',
                  assignedEmployeeId: undefined,
                  assignedTo: undefined,
                }
              : a
          )
        );
        setAssetAssignmentHistory((prev) =>
          prev.map((h) =>
            h.assetId === targetAssetId && !h.returnDate
              ? {
                  ...h,
                  returnDate: todayStr,
                  remarks: params.remarks || 'Marked Missing during clearance',
                }
              : h
          )
        );
        recordFieldOpsAudit({
          module: 'Assets',
          action: 'Asset Marked Missing',
          entityId: targetAssetId,
          entityName: matchingAlloc?.assetName || targetAssetId,
          previousValue: 'Assigned',
          newValue: 'Lost',
          reason: params.remarks || 'Marked missing during asset return clearance',
        });
      } else {
        returnAsset(
          targetAssetId,
          mappedReturnCond,
          params.remarks || `Processed as ${params.outcome} during asset return`
        );
      }
    }

    // 2. Update unified Provisioning Record & Audit Log
    const nextAllocStatus: ProvisionedAssetStatus =
      params.outcome === 'Missing'
        ? 'Lost'
        : params.outcome === 'Damaged'
        ? 'Damaged'
        : 'Returned';
    const auditAction: ProvisioningAuditAction =
      params.outcome === 'Missing'
        ? 'Asset Marked Missing'
        : params.outcome === 'Damaged'
        ? 'Asset Marked Damaged'
        : 'Asset Returned';

    if (rec && matchingAlloc) {
      setProvisioningRecords((prev) =>
        prev.map((r) => {
          if (r.employeeId !== employeeId) return r;
          const nextAssets = (r.provisionedAssets || []).map((a) => {
            if (a.id !== matchingAlloc.id) return a;
            return {
              ...a,
              status: nextAllocStatus,
              condition:
                params.outcome === 'Damaged'
                  ? ('Damaged' as const)
                  : params.condition || a.condition,
              returnDetails: {
                returnedAt: todayStr,
                returnedBy: actor,
                returnOutcome: params.outcome,
                returnedCondition: params.condition || a.condition,
                returnRemarks: params.remarks?.trim() || undefined,
              },
              updatedAt: nowIso,
              updatedBy: actor,
            };
          });

          const auditEntry: ProvisioningAuditEntry = {
            id: `PAUD-RET-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            employeeId,
            assetId: targetAssetId,
            allocationId: matchingAlloc.id,
            action: auditAction,
            performedBy: actor,
            performedByRole: activeRole,
            timestamp: nowIso,
            remarks: `${matchingAlloc.assetType} (${matchingAlloc.assetName}) marked ${params.outcome}${
              params.remarks ? ` · ${params.remarks}` : ''
            }`,
          };

          const provisional: EmployeeProvisioningRecord = {
            ...r,
            provisionedAssets: nextAssets,
            provisioningAuditLog: [auditEntry, ...(r.provisioningAuditLog || [])],
          };
          const summary = computeAssetProvisioningSummary(provisional);
          return {
            ...provisional,
            assetProvisioningStatus: summary.status,
          };
        })
      );
    }

    // 3. Auto-sync active Resignation / Exit clearance when all physical assets are cleared
    const remainingAssignedMaster = assets.filter(
      (a) =>
        a.assignedEmployeeId === employeeId &&
        a.id !== targetAssetId &&
        ['Assigned', 'Allocated', 'In Use'].includes(a.status)
    );
    const remainingActiveProv = (rec?.provisionedAssets || []).filter(
      (a) =>
        a.id !== matchingAlloc?.id &&
        a.assetId !== targetAssetId &&
        isPhysicalAssetType(a.assetType) &&
        ['Issued', 'Active'].includes(a.status)
    );

    if (remainingAssignedMaster.length === 0 && remainingActiveProv.length === 0) {
      const empExit = resignations.find((r) => r.employeeId === employeeId);
      if (empExit && !empExit.itAssetsCleared) {
        updateResignationExit(empExit.id, { itAssetsCleared: true });
      }
    }

    showToast(
      params.outcome === 'Returned' ? 'success' : 'warning',
      `Asset clearance recorded: ${params.outcome}.`,
      'Asset Clearance Updated'
    );
  };

  const assignEmployeeBranch: HRMSContextType['assignEmployeeBranch'] = (
    employeeId,
    newBranchId,
    options
  ) => {
    const canAssignBranch =
      checkRolePermission(rolePermissions, activeRole, 'probation', 'approve') ||
      checkRolePermission(rolePermissions, activeRole, 'probation', 'manage') ||
      checkRolePermission(rolePermissions, activeRole, 'employees', 'edit');

    if (!canAssignBranch) {
      showToast(
        'error',
        'Only authorized HR or Admin roles can assign or change an employee branch.',
        'Access Denied'
      );
      return false;
    }

    const emp = employees.find((e) => e.id === employeeId);
    const branchMeta = getBranchById(newBranchId);
    if (!emp || !branchMeta) {
      showToast('error', 'Please select a valid canonical branch from the branch master.', 'Invalid Branch');
      return false;
    }

    ensureProvisioningRecord(employeeId, true);

    const existingProv = provisioningRecords.find((r) => r.employeeId === employeeId);
    const source = options?.source || 'Provisioning';
    const isBranchChange = Boolean(existingProv?.assignedBranchId && existingProv.assignedBranchId !== branchMeta.id);

    if (existingProv?.assignedBranchId === branchMeta.id && emp.branch === branchMeta.id) {
      return true;
    }

    const nowIso = new Date().toISOString();
    const todayStr = nowIso.split('T')[0];
    const effectiveDate = options?.effectiveDate || todayStr;
    const actor = getActorDisplayName();

    const previousBranchId: BranchLocation | undefined = isBranchChange
      ? existingProv?.assignedBranchId || emp.branch
      : source === 'Employee Master'
      ? emp.branch
      : undefined;
    const previousBranchName = previousBranchId
      ? getBranchNameById(previousBranchId, emp.branchName)
      : 'Unassigned';

    const reason =
      options?.reason?.trim() ||
      (isBranchChange
        ? `Branch transfer recorded during ${source}`
        : `Assigned work location during ${source}`);

    const auditRecord: BranchChangeAuditEntry = {
      id: `BRAUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      employeeId: emp.id,
      previousBranchId,
      previousBranchName,
      newBranchId: branchMeta.id,
      newBranchName: branchMeta.name,
      effectiveDate,
      changedBy: actor,
      changedAt: nowIso,
      reason,
      source,
    };

    logTimeAttendanceAudit({
      action: isBranchChange
        ? 'EMPLOYEE_BRANCH_TRANSFERRED'
        : source === 'Provisioning'
        ? 'PROVISIONING_BRANCH_ASSIGNED'
        : 'EMPLOYEE_BRANCH_ASSIGNED',
      employeeId: emp.id,
      employeeName: emp.fullName,
      oldBranchId: previousBranchId,
      newBranchId: branchMeta.id,
      effectiveDate,
      changedBy: actor,
      previousValue: previousBranchName,
      newValue: `${branchMeta.name} (${branchMeta.code})`,
      reason,
    });

    const provAuditAction: ProvisioningAuditAction = isBranchChange ? 'Branch Changed' : 'Branch Assigned';
    const provAuditEntry: ProvisioningAuditEntry = {
      id: `PAUD-BR-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      employeeId: emp.id,
      action: provAuditAction,
      performedBy: actor,
      performedByRole: activeRole,
      timestamp: nowIso,
      remarks: isBranchChange
        ? `Assigned Branch changed: ${previousBranchName} → ${branchMeta.name} (Effective ${effectiveDate}). Reason: ${reason}`
        : `Assigned Branch set to ${branchMeta.name} (${branchMeta.code}). Reason: ${reason}`,
    };

    let becameCompleted = false;

    setProvisioningRecords((prev) =>
      prev.map((rec) => {
        if (rec.employeeId !== emp.id) return rec;
        const prevSummary = computeAssetProvisioningSummary(rec);
        const provisional: EmployeeProvisioningRecord = {
          ...rec,
          assignedBranchId: branchMeta.id,
          branch: branchMeta.name,
          provisioningDate: rec.provisioningDate || todayStr,
          provisioningStatus:
            rec.provisioningStatus === 'Pending' ? 'In Progress' : rec.provisioningStatus,
          branchChangeHistory: [auditRecord, ...(rec.branchChangeHistory || [])],
          provisioningAuditLog: [provAuditEntry, ...(rec.provisioningAuditLog || [])],
          // NOTE: Historical rec.provisionedAssets[] keep their original assignedBranchId/assignedBranchName untouched
        };
        const nextSummary = computeAssetProvisioningSummary(provisional);
        if (prevSummary.status !== 'Completed' && nextSummary.status === 'Completed') {
          becameCompleted = true;
          provisional.provisionedAt = provisional.provisionedAt || todayStr;
          provisional.provisionedBy = provisional.provisionedBy || actor;
          provisional.provisioningAuditLog = [
            {
              id: `PAUD-DONE-${Date.now()}`,
              employeeId: emp.id,
              action: 'Provisioning Completed',
              performedBy: actor,
              performedByRole: activeRole,
              timestamp: nowIso,
              remarks: `Provisioning completed for ${emp.fullName} (${emp.id}) at ${branchMeta.name}.`,
            },
            ...(provisional.provisioningAuditLog || []),
          ];
        }
        return {
          ...provisional,
          assetProvisioningStatus: nextSummary.status,
        };
      })
    );

    // Sync canonical Employee Master (same canonical employeeId, zero duplication)
    setEmployees((prev) =>
      prev.map((e) =>
        e.id === emp.id
          ? {
              ...e,
              branch: branchMeta.id,
              branchId: branchMeta.id,
              branchName: branchMeta.name,
              branchMappingRequired: false,
              branchChangeHistory: [auditRecord, ...(e.branchChangeHistory || [])],
            }
          : e
      )
    );
    if (selectedEmployeeForDossier?.id === emp.id) {
      setSelectedEmployeeForDossier((prev) =>
        prev
          ? {
              ...prev,
              branch: branchMeta.id,
              branchId: branchMeta.id,
              branchName: branchMeta.name,
              branchMappingRequired: false,
              branchChangeHistory: [auditRecord, ...(prev.branchChangeHistory || [])],
            }
          : null
      );
    }

    // Keep Probation tracking branch display in sync
    setProbationRecords((prev) =>
      prev.map((p) => (p.employeeId === emp.id ? { ...p, branch: branchMeta.name } : p))
    );

    // Keep Employee Mapping record synchronized when branch changes via Provisioning or Employee Master
    setEmployeeMappings((prev) => {
      const existingMap = prev[emp.id];
      if (!existingMap) return prev;
      return {
        ...prev,
        [emp.id]: {
          ...existingMap,
          branchId: branchMeta.id,
          workLocationId: existingMap.workLocationId || getDefaultWorkLocationForBranch(branchMeta.id)?.id,
          payrollBranchId: existingMap.payrollBranchId || branchMeta.id,
          holidayCalendarId: existingMap.holidayCalendarId || getDefaultHolidayCalendarForBranch(branchMeta.id)?.id,
          updatedAt: nowIso,
          updatedBy: actor,
        },
      };
    });

    logWorkActivity({
      employeeId: emp.id,
      eventType: isBranchChange ? 'Branch Changed' : 'Branch Assigned',
      title: isBranchChange
        ? `Branch Changed: ${previousBranchName} → ${branchMeta.name}`
        : `Assigned Branch: ${branchMeta.name}`,
      details: `${emp.fullName} (${emp.id}) work location ${
        isBranchChange ? `changed from ${previousBranchName} to ${branchMeta.name}` : `assigned to ${branchMeta.name}`
      } by ${actor}. Reason: ${reason}`,
    });

    recordFieldOpsAudit({
      module: 'Onboarding Provisioning',
      action: isBranchChange ? 'Employee Branch Changed' : 'Employee Branch Assigned',
      entityId: emp.id,
      entityName: `${emp.fullName} (${emp.employeeCode})`,
      previousValue: previousBranchName,
      newValue: branchMeta.name,
      reason,
    });

    if (becameCompleted) {
      emitHrmsNotification({
        dedupeKey: `prov-completed-branch-${emp.id}-${Date.now()}`,
        category: 'System',
        type: 'PROVISIONING_COMPLETED',
        title: 'Provisioning Completed',
        message: `${emp.fullName} (${emp.id}) provisioning completed with Assigned Branch ${branchMeta.name}.`,
        recipientRoles: ['super_admin', 'hr_manager'],
        subjectEmployeeId: emp.id,
        relatedEntityType: 'EMPLOYEE_PROVISIONING',
        relatedEntityId: emp.id,
        targetModule: 'probation',
        actionLabel: 'Review Provisioning',
        severity: 'success',
      });
    }

    showToast(
      'success',
      isBranchChange
        ? `${emp.fullName} branch updated: ${previousBranchName} → ${branchMeta.name}.`
        : `Assigned Branch set to ${branchMeta.name} for ${emp.fullName}.`,
      isBranchChange ? 'Branch Change Audited' : 'Branch Assigned'
    );
    return true;
  };

  // ============================================================================
  // EMPLOYEE MAPPING ENGINE ACTIONS (SINGLE SOURCE OF TRUTH VIA Employee.id)
  // ============================================================================

  const PAYROLL_MAPPING_ALLOWED_KEYS = new Set<keyof EmployeeMappingUpdatePayload>([
    'payrollEligible',
    'payrollGroupId',
    'salaryStructure',
    'salaryCycle',
    'paymentMethod',
    'pfApplicable',
    'esiApplicable',
    'ptApplicable',
    'taxRegime',
    'costCenterId',
    'payrollBranchId',
    'pfMemberId',
    'pfUanNumber',
    'pfJoiningDate',
    'pfContributionBasis',
    'pfWage',
    'employeePfRate',
    'employerPfRate',
    'epsApplicable',
    'pfEstablishmentCode',
    'pfEffectiveFrom',
    'esiNumber',
    'esiJoiningDate',
    'esiContributionBasis',
    'esiWage',
    'employeeEsiRate',
    'employerEsiRate',
    'esiEffectiveFrom',
  ]);

  const openEmployeeMappingFor: HRMSContextType['openEmployeeMappingFor'] = (target) => {
    setEmployeeMappingFocusTarget(target);
    setActiveModule('employee_mapping');
    if (typeof window !== 'undefined') {
      try {
        window.history.pushState({}, '', '/employee-mapping');
        window.dispatchEvent(new Event('zkc-route-sync'));
      } catch {
        // Ignore history errors in sandboxed iframes
      }
    }
  };

  const logEmployeeAssetMappingChange: HRMSContextType['logEmployeeAssetMappingChange'] = (
    employeeId,
    actionLabel,
    prevVal,
    newVal,
    reason
  ) => {
    const emp = employees.find((e) => e.id === employeeId);
    if (!emp) return;
    const nowIso = new Date().toISOString();
    const todayStr = nowIso.split('T')[0];
    const actor = getActorDisplayName();

    const entry: EmployeeMappingHistoryEntry = {
      id: `EMH-AST-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      employeeId: emp.id,
      employeeCode: emp.employeeCode,
      employeeName: emp.fullName,
      mappingType: 'Asset',
      fieldLabel: actionLabel,
      previousValue: prevVal || 'None',
      newValue: newVal || 'None',
      effectiveDate: todayStr,
      changedBy: actor,
      changedAt: nowIso,
      reason: reason || 'Asset assignment updated in Employee Mapping',
      auditEventCode: 'EMPLOYEE_ASSET_MAPPING_CHANGED',
    };

    setEmployeeMappingHistory((prev) => [entry, ...prev]);

    logTimeAttendanceAudit({
      action: 'EMPLOYEE_ASSET_MAPPING_CHANGED',
      employeeId: emp.id,
      employeeName: emp.fullName,
      previousValue: prevVal || 'None',
      newValue: newVal || 'None',
      reason: reason || actionLabel,
    });
  };

  const saveEmployeeMapping: HRMSContextType['saveEmployeeMapping'] = (
    employeeId,
    updates,
    options
  ) => {
    const roleGroup = resolveRbacRoleKey(activeRole);
    const canEditMapping =
      roleGroup === 'super_admin' ||
      checkRolePermission(rolePermissions, activeRole, 'employee_mapping', 'edit') ||
      checkRolePermission(rolePermissions, activeRole, 'employee_mapping', 'manage');

    if (!canEditMapping) {
      const error = 'Your role does not have permission to edit Employee Mapping.';
      if (!options?.silent) showToast('error', error, 'Access Denied');
      return { success: false, error };
    }

    const updateKeys = Object.keys(updates).filter(
      (k) => updates[k as keyof EmployeeMappingUpdatePayload] !== undefined
    ) as Array<keyof EmployeeMappingUpdatePayload>;

    if (updateKeys.length === 0) {
      return { success: true, scheduled: false };
    }

    // Finance Manager role is strictly restricted to Payroll Mapping fields only
    if (roleGroup === 'finance_manager') {
      const disallowed = updateKeys.filter((k) => !PAYROLL_MAPPING_ALLOWED_KEYS.has(k));
      if (disallowed.length > 0) {
        const error =
          'Finance Manager role may only edit Payroll Mapping fields. Organizational, Attendance, Leave, and Asset mappings require HR or Super Admin.';
        if (!options?.silent) showToast('error', error, 'Role Restriction');
        return { success: false, error };
      }
    }

    const emp = employees.find((e) => e.id === employeeId);
    if (!emp) {
      const error = `Employee ID "${employeeId}" was not found in Employee Master.`;
      if (!options?.silent) showToast('error', error, 'Invalid Employee');
      return { success: false, error };
    }

    const existingMapping =
      employeeMappings[employeeId] ||
      deriveInitialEmployeeMapping(
        emp,
        employees,
        departmentMaster,
        designationMaster,
        shifts,
        shiftAssignments,
        kioskDevices,
        provisioningRecords,
        statutoryPayrollConfig
      );

    const validation = validateEmployeeMappingUpdate(
      employeeId,
      updates,
      {
        employees,
        departments: departmentMaster,
        designations: designationMaster,
        shifts,
        kioskDevices,
      },
      {
        validateStatutoryDetails: options?.validateStatutoryDetails,
        existingMapping,
      }
    );

    if (!validation.valid) {
      const error = validation.errors.join(' ');
      if (!options?.silent) showToast('error', error, 'Mapping Validation Failed');
      return { success: false, error };
    }

    const nowIso = new Date().toISOString();
    const todayStr = nowIso.split('T')[0];
    const effectiveFrom = options?.effectiveFrom?.trim() || todayStr;
    const actor = options?.actorName || getActorDisplayName();
    const reason = options?.reason?.trim() || 'Employee mapping updated';

    const helpers = getMasterDisplayHelpers(employees, departmentMaster, designationMaster, shifts);

    // Build granular change diff
    interface DiffItem {
      category: MappingChangeCategory;
      fieldLabel: string;
      prevVal: string;
      newVal: string;
      auditAction: TimeAttendanceAuditEntry['action'];
    }
    const diffs: DiffItem[] = [];

    if (updates.branchId !== undefined && updates.branchId !== existingMapping.branchId) {
      diffs.push({
        category: 'Organizational',
        fieldLabel: 'Branch',
        prevVal: helpers.branchName(existingMapping.branchId),
        newVal: helpers.branchName(updates.branchId),
        auditAction: 'EMPLOYEE_BRANCH_CHANGED',
      });
    }
    if (updates.workLocationId !== undefined && updates.workLocationId !== existingMapping.workLocationId) {
      diffs.push({
        category: 'Organizational',
        fieldLabel: 'Work Location',
        prevVal: helpers.workLocationName(existingMapping.workLocationId),
        newVal: helpers.workLocationName(updates.workLocationId),
        auditAction: 'EMPLOYEE_MAPPING_UPDATED',
      });
    }
    if (updates.departmentId !== undefined && updates.departmentId !== existingMapping.departmentId) {
      diffs.push({
        category: 'Organizational',
        fieldLabel: 'Department',
        prevVal: helpers.departmentName(existingMapping.departmentId),
        newVal: helpers.departmentName(updates.departmentId),
        auditAction: 'EMPLOYEE_DEPARTMENT_CHANGED',
      });
    }
    if (updates.designationId !== undefined && updates.designationId !== existingMapping.designationId) {
      diffs.push({
        category: 'Organizational',
        fieldLabel: 'Designation',
        prevVal: helpers.designationName(existingMapping.designationId),
        newVal: helpers.designationName(updates.designationId),
        auditAction: 'EMPLOYEE_DESIGNATION_CHANGED',
      });
    }
    if (
      updates.reportingManagerId !== undefined &&
      (updates.reportingManagerId || '') !== (existingMapping.reportingManagerId || '')
    ) {
      diffs.push({
        category: 'Organizational',
        fieldLabel: 'Reporting Manager',
        prevVal: helpers.managerLabel(existingMapping.reportingManagerId),
        newVal: helpers.managerLabel(updates.reportingManagerId || undefined),
        auditAction: 'EMPLOYEE_MANAGER_CHANGED',
      });
    }

    // Payroll diffs (non-PF/ESI payroll mapping fields)
    const payrollChanged =
      (updates.payrollEligible !== undefined && updates.payrollEligible !== existingMapping.payrollEligible) ||
      (updates.payrollGroupId !== undefined && updates.payrollGroupId !== existingMapping.payrollGroupId) ||
      (updates.salaryStructure !== undefined && updates.salaryStructure !== existingMapping.salaryStructure) ||
      (updates.salaryCycle !== undefined && updates.salaryCycle !== existingMapping.salaryCycle) ||
      (updates.paymentMethod !== undefined && updates.paymentMethod !== existingMapping.paymentMethod) ||
      (updates.ptApplicable !== undefined && updates.ptApplicable !== existingMapping.ptApplicable) ||
      (updates.taxRegime !== undefined && updates.taxRegime !== existingMapping.taxRegime) ||
      (updates.costCenterId !== undefined && updates.costCenterId !== existingMapping.costCenterId) ||
      (updates.payrollBranchId !== undefined && updates.payrollBranchId !== existingMapping.payrollBranchId);

    if (payrollChanged) {
      const prevSummary = [
        helpers.payrollGroupName(existingMapping.payrollGroupId),
        existingMapping.paymentMethod || 'Unset',
        helpers.costCenterName(existingMapping.costCenterId),
        existingMapping.taxRegime ? `${existingMapping.taxRegime} Tax` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      const nextSummary = [
        helpers.payrollGroupName(updates.payrollGroupId ?? existingMapping.payrollGroupId),
        updates.paymentMethod ?? existingMapping.paymentMethod ?? 'Unset',
        helpers.costCenterName(updates.costCenterId ?? existingMapping.costCenterId),
        `${updates.taxRegime ?? existingMapping.taxRegime ?? 'New'} Tax`,
      ]
        .filter(Boolean)
        .join(' · ');
      diffs.push({
        category: 'Payroll',
        fieldLabel: 'Payroll Configuration',
        prevVal: prevSummary,
        newVal: nextSummary,
        auditAction: 'EMPLOYEE_PAYROLL_MAPPING_CHANGED',
      });
    }

    // Statutory PF & ESI granular diffs (exact Section 15 audit codes)
    if (updates.pfApplicable !== undefined && updates.pfApplicable !== existingMapping.pfApplicable) {
      diffs.push({
        category: 'PF & ESI',
        fieldLabel: 'PF Applicable',
        prevVal: existingMapping.pfApplicable ? 'Yes' : 'No',
        newVal: updates.pfApplicable ? 'Yes' : 'No',
        auditAction: 'PF_APPLICABILITY_CHANGED',
      });
    }
    if (
      updates.pfMemberId !== undefined &&
      (updates.pfMemberId || '').trim() !== (existingMapping.pfMemberId || '').trim()
    ) {
      diffs.push({
        category: 'PF & ESI',
        fieldLabel: 'PF Member ID',
        prevVal: existingMapping.pfMemberId || 'None',
        newVal: updates.pfMemberId.trim() || 'None',
        auditAction: 'PF_MEMBER_ID_UPDATED',
      });
    }
    if (
      updates.pfUanNumber !== undefined &&
      (updates.pfUanNumber || '').trim() !== (existingMapping.pfUanNumber || '').trim()
    ) {
      diffs.push({
        category: 'PF & ESI',
        fieldLabel: 'PF UAN',
        prevVal: existingMapping.pfUanNumber || 'None',
        newVal: updates.pfUanNumber.trim() || 'None',
        auditAction: 'UAN_UPDATED',
      });
    }
    const pfConfigChanged =
      (updates.pfJoiningDate !== undefined && updates.pfJoiningDate !== (existingMapping.pfJoiningDate || '')) ||
      (updates.pfContributionBasis !== undefined &&
        updates.pfContributionBasis !== existingMapping.pfContributionBasis) ||
      (updates.pfWage !== undefined && updates.pfWage !== existingMapping.pfWage) ||
      (updates.employeePfRate !== undefined && updates.employeePfRate !== existingMapping.employeePfRate) ||
      (updates.employerPfRate !== undefined && updates.employerPfRate !== existingMapping.employerPfRate) ||
      (updates.epsApplicable !== undefined && updates.epsApplicable !== existingMapping.epsApplicable) ||
      (updates.pfEstablishmentCode !== undefined &&
        (updates.pfEstablishmentCode || '').trim() !== (existingMapping.pfEstablishmentCode || '').trim());

    if (pfConfigChanged) {
      diffs.push({
        category: 'PF & ESI',
        fieldLabel: 'PF Contribution Configuration',
        prevVal: `${existingMapping.pfContributionBasis || 'Basic'} · Emp ${existingMapping.employeePfRate ?? 12}% / Er ${existingMapping.employerPfRate ?? 12}% · EPS ${existingMapping.epsApplicable !== false ? 'Yes' : 'No'}`,
        newVal: `${updates.pfContributionBasis ?? existingMapping.pfContributionBasis ?? 'Basic'} · Emp ${updates.employeePfRate ?? existingMapping.employeePfRate ?? 12}% / Er ${updates.employerPfRate ?? existingMapping.employerPfRate ?? 12}% · EPS ${(updates.epsApplicable ?? existingMapping.epsApplicable) !== false ? 'Yes' : 'No'}`,
        auditAction: 'PF_CONFIGURATION_UPDATED',
      });
    }

    if (updates.esiApplicable !== undefined && updates.esiApplicable !== existingMapping.esiApplicable) {
      diffs.push({
        category: 'PF & ESI',
        fieldLabel: 'ESI Applicable',
        prevVal: existingMapping.esiApplicable ? 'Yes' : 'No',
        newVal: updates.esiApplicable ? 'Yes' : 'No',
        auditAction: 'ESI_APPLICABILITY_CHANGED',
      });
    }
    if (
      updates.esiNumber !== undefined &&
      (updates.esiNumber || '').trim() !== (existingMapping.esiNumber || '').trim()
    ) {
      diffs.push({
        category: 'PF & ESI',
        fieldLabel: 'ESI Number',
        prevVal: existingMapping.esiNumber || 'None',
        newVal: updates.esiNumber.trim() || 'None',
        auditAction: 'ESI_NUMBER_UPDATED',
      });
    }
    const esiConfigChanged =
      (updates.esiJoiningDate !== undefined && updates.esiJoiningDate !== (existingMapping.esiJoiningDate || '')) ||
      (updates.esiContributionBasis !== undefined &&
        updates.esiContributionBasis !== existingMapping.esiContributionBasis) ||
      (updates.esiWage !== undefined && updates.esiWage !== existingMapping.esiWage) ||
      (updates.employeeEsiRate !== undefined && updates.employeeEsiRate !== existingMapping.employeeEsiRate) ||
      (updates.employerEsiRate !== undefined && updates.employerEsiRate !== existingMapping.employerEsiRate);

    if (esiConfigChanged) {
      diffs.push({
        category: 'PF & ESI',
        fieldLabel: 'ESI Contribution Configuration',
        prevVal: `${existingMapping.esiContributionBasis || 'Gross Salary'} · Emp ${existingMapping.employeeEsiRate ?? 0.75}% / Er ${existingMapping.employerEsiRate ?? 3.25}%`,
        newVal: `${updates.esiContributionBasis ?? existingMapping.esiContributionBasis ?? 'Gross Salary'} · Emp ${updates.employeeEsiRate ?? existingMapping.employeeEsiRate ?? 0.75}% / Er ${updates.employerEsiRate ?? existingMapping.employerEsiRate ?? 3.25}%`,
        auditAction: 'ESI_CONFIGURATION_UPDATED',
      });
    }

    // Attendance diffs
    const attendanceChanged =
      (updates.attendanceEligible !== undefined && updates.attendanceEligible !== existingMapping.attendanceEligible) ||
      (updates.attendanceGroupId !== undefined && updates.attendanceGroupId !== existingMapping.attendanceGroupId) ||
      (updates.shiftId !== undefined && updates.shiftId !== existingMapping.shiftId) ||
      (updates.weeklyOffPolicy !== undefined && updates.weeklyOffPolicy !== existingMapping.weeklyOffPolicy) ||
      (updates.attendanceLocationId !== undefined &&
        updates.attendanceLocationId !== existingMapping.attendanceLocationId) ||
      (updates.biometricDeviceId !== undefined && updates.biometricDeviceId !== existingMapping.biometricDeviceId) ||
      (updates.workSchedule !== undefined && updates.workSchedule !== existingMapping.workSchedule);

    if (attendanceChanged) {
      diffs.push({
        category: 'Attendance',
        fieldLabel: 'Shift & Attendance Mapping',
        prevVal: `${helpers.shiftName(existingMapping.shiftId)} · ${helpers.attendanceGroupName(existingMapping.attendanceGroupId)}`,
        newVal: `${helpers.shiftName(updates.shiftId ?? existingMapping.shiftId)} · ${helpers.attendanceGroupName(updates.attendanceGroupId ?? existingMapping.attendanceGroupId)}`,
        auditAction: 'EMPLOYEE_ATTENDANCE_MAPPING_CHANGED',
      });
    }

    // Leave diffs
    const leaveChanged =
      (updates.leaveEligible !== undefined && updates.leaveEligible !== existingMapping.leaveEligible) ||
      (updates.leavePolicyId !== undefined && updates.leavePolicyId !== existingMapping.leavePolicyId) ||
      (updates.leaveGroupId !== undefined && updates.leaveGroupId !== existingMapping.leaveGroupId) ||
      (updates.holidayCalendarId !== undefined && updates.holidayCalendarId !== existingMapping.holidayCalendarId) ||
      (updates.accrualPolicy !== undefined && updates.accrualPolicy !== existingMapping.accrualPolicy) ||
      (updates.carryForwardPolicy !== undefined && updates.carryForwardPolicy !== existingMapping.carryForwardPolicy);

    if (leaveChanged) {
      diffs.push({
        category: 'Leave',
        fieldLabel: 'Leave & Holiday Policy',
        prevVal: `${helpers.leavePolicyName(existingMapping.leavePolicyId)} · ${helpers.holidayCalendarName(existingMapping.holidayCalendarId)}`,
        newVal: `${helpers.leavePolicyName(updates.leavePolicyId ?? existingMapping.leavePolicyId)} · ${helpers.holidayCalendarName(updates.holidayCalendarId ?? existingMapping.holidayCalendarId)}`,
        auditAction: 'EMPLOYEE_LEAVE_MAPPING_CHANGED',
      });
    }

    if (diffs.length === 0) {
      if (!options?.silent) {
        showToast('info', `No mapping field values changed for ${emp.fullName}.`, 'No Changes');
      }
      return { success: true, scheduled: false };
    }

    const previousEffectiveUntil = subtractOneDayIso(effectiveFrom);
    const isFutureScheduled = effectiveFrom > todayStr;

    // CASE 1: FUTURE EFFECTIVE DATE — schedule cleanly without mutating current Employee or historical payroll
    if (isFutureScheduled) {
      const pendingEntry: PendingEffectiveMappingChange = {
        id: `PMAP-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        employeeId: emp.id,
        effectiveFrom,
        previousEffectiveUntil,
        updates,
        summary: diffs.map((d) => `${d.fieldLabel}: ${d.prevVal} → ${d.newVal}`).join('; '),
        reason,
        scheduledBy: actor,
        scheduledAt: nowIso,
        applied: false,
      };

      setEmployeeMappings((prev) => ({
        ...prev,
        [emp.id]: {
          ...existingMapping,
          pendingChanges: [pendingEntry, ...(existingMapping.pendingChanges || [])],
          updatedAt: nowIso,
          updatedBy: actor,
        },
      }));

      const scheduledHistory: EmployeeMappingHistoryEntry[] = diffs.map((d, idx) => ({
        id: `EMH-FUT-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
        employeeId: emp.id,
        employeeCode: emp.employeeCode,
        employeeName: emp.fullName,
        mappingType: d.category,
        fieldLabel: `${d.fieldLabel} (Scheduled)`,
        previousValue: d.prevVal,
        newValue: d.newVal,
        effectiveDate: effectiveFrom,
        effectiveUntil: previousEffectiveUntil,
        changedBy: actor,
        changedAt: nowIso,
        reason,
        auditEventCode: d.auditAction,
        isScheduledFuture: true,
      }));

      setEmployeeMappingHistory((prev) => [...scheduledHistory, ...prev]);

      diffs.forEach((d) => {
        logTimeAttendanceAudit({
          action: d.auditAction,
          employeeId: emp.id,
          employeeName: emp.fullName,
          previousValue: `${d.prevVal} (Active until ${previousEffectiveUntil})`,
          newValue: `${d.newVal} (Scheduled effective ${effectiveFrom})`,
          reason,
        });
      });

      if (!options?.silent) {
        showToast(
          'success',
          `Mapping update scheduled for ${emp.fullName} effective ${effectiveFrom}. Existing assignments remain active through ${previousEffectiveUntil}.`,
          'Future Mapping Scheduled'
        );
      }
      return { success: true, scheduled: true };
    }

    // CASE 2: IMMEDIATE / CURRENT EFFECTIVE DATE
    const nextMapping: EmployeeMappingRecord = {
      ...existingMapping,
      ...updates,
      effectiveFrom,
      updatedAt: nowIso,
      updatedBy: actor,
    };

    // Auto-fill related leave group/accrual/carry-forward if leavePolicyId changed without explicit overrides
    if (updates.leavePolicyId) {
      const lp = CANONICAL_LEAVE_POLICY_BUNDLES.find((l) => l.id === updates.leavePolicyId);
      if (lp) {
        if (!updates.leaveGroupId) nextMapping.leaveGroupId = lp.leaveGroup;
        if (!updates.accrualPolicy) nextMapping.accrualPolicy = lp.accrualPolicy;
        if (!updates.carryForwardPolicy) nextMapping.carryForwardPolicy = lp.carryForwardPolicy;
      }
    }

    // Auto-fill work schedule if attendanceGroupId changed without explicit override
    if (updates.attendanceGroupId && !updates.workSchedule) {
      const ag = CANONICAL_ATTENDANCE_GROUPS.find((g) => g.id === updates.attendanceGroupId);
      if (ag) nextMapping.workSchedule = ag.workSchedule;
    }

    // Auto-fill salary cycle/structure if payrollGroupId changed without explicit overrides
    if (updates.payrollGroupId) {
      const pg = CANONICAL_PAYROLL_GROUPS.find((g) => g.id === updates.payrollGroupId);
      if (pg) {
        if (!updates.salaryCycle) nextMapping.salaryCycle = pg.salaryCycle;
        if (!updates.salaryStructure) nextMapping.salaryStructure = pg.defaultStructure;
      }
    }

    // Keep costCenterId/holidayCalendarId sensible if branch changed
    if (updates.branchId && !updates.payrollBranchId && !existingMapping.payrollBranchId) {
      nextMapping.payrollBranchId = updates.branchId;
    }

    // Preserve statutoryHistory timeline whenever PF/ESI fields are modified immediately
    const anyStatutoryChanged = diffs.some((d) => d.category === 'PF & ESI');
    if (anyStatutoryChanged) {
      const priorHistory =
        existingMapping.statutoryHistory && existingMapping.statutoryHistory.length > 0
          ? [...existingMapping.statutoryHistory]
          : [
              {
                effectiveFrom:
                  existingMapping.pfEffectiveFrom ||
                  existingMapping.esiEffectiveFrom ||
                  existingMapping.effectiveFrom ||
                  emp.joiningDate ||
                  todayStr,
                pfApplicable: existingMapping.pfApplicable,
                pfMemberId: existingMapping.pfMemberId,
                pfUanNumber: existingMapping.pfUanNumber,
                pfJoiningDate: existingMapping.pfJoiningDate,
                pfContributionBasis: existingMapping.pfContributionBasis,
                pfWage: existingMapping.pfWage,
                employeePfRate: existingMapping.employeePfRate,
                employerPfRate: existingMapping.employerPfRate,
                epsApplicable: existingMapping.epsApplicable,
                pfEstablishmentCode: existingMapping.pfEstablishmentCode,
                esiApplicable: existingMapping.esiApplicable,
                esiNumber: existingMapping.esiNumber,
                esiJoiningDate: existingMapping.esiJoiningDate,
                esiContributionBasis: existingMapping.esiContributionBasis,
                esiWage: existingMapping.esiWage,
                employeeEsiRate: existingMapping.employeeEsiRate,
                employerEsiRate: existingMapping.employerEsiRate,
              },
            ];
      const newSnap = {
        effectiveFrom,
        pfApplicable: nextMapping.pfApplicable,
        pfMemberId: nextMapping.pfMemberId,
        pfUanNumber: nextMapping.pfUanNumber,
        pfJoiningDate: nextMapping.pfJoiningDate,
        pfContributionBasis: nextMapping.pfContributionBasis,
        pfWage: nextMapping.pfWage,
        employeePfRate: nextMapping.employeePfRate,
        employerPfRate: nextMapping.employerPfRate,
        epsApplicable: nextMapping.epsApplicable,
        pfEstablishmentCode: nextMapping.pfEstablishmentCode,
        esiApplicable: nextMapping.esiApplicable,
        esiNumber: nextMapping.esiNumber,
        esiJoiningDate: nextMapping.esiJoiningDate,
        esiContributionBasis: nextMapping.esiContributionBasis,
        esiWage: nextMapping.esiWage,
        employeeEsiRate: nextMapping.employeeEsiRate,
        employerEsiRate: nextMapping.employerEsiRate,
      };
      nextMapping.statutoryHistory = [
        ...priorHistory.filter((s) => s.effectiveFrom !== effectiveFrom),
        newSnap,
      ].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
      if (
        updates.pfApplicable !== undefined ||
        updates.pfMemberId !== undefined ||
        updates.pfUanNumber !== undefined ||
        pfConfigChanged
      ) {
        nextMapping.pfEffectiveFrom = effectiveFrom;
      }
      if (
        updates.esiApplicable !== undefined ||
        updates.esiNumber !== undefined ||
        esiConfigChanged
      ) {
        nextMapping.esiEffectiveFrom = effectiveFrom;
      }
    }

    setEmployeeMappings((prev) => ({
      ...prev,
      [emp.id]: nextMapping,
    }));

    // Build canonical Employee Master patch (NEVER rewrites historical payroll or salaryPayments!)
    const empPatch: Partial<Employee> = {};
    let branchAuditEntry: BranchChangeAuditEntry | null = null;

    if (updates.branchId && updates.branchId !== emp.branch) {
      const br = getBranchById(updates.branchId);
      if (br) {
        empPatch.branch = br.id;
        empPatch.branchId = br.id;
        empPatch.branchName = br.name;
        empPatch.branchMappingRequired = false;
        branchAuditEntry = {
          id: `BRAUD-MAP-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          employeeId: emp.id,
          previousBranchId: emp.branch,
          previousBranchName: getBranchNameById(emp.branch, emp.branchName),
          newBranchId: br.id,
          newBranchName: br.name,
          effectiveDate: effectiveFrom,
          changedBy: actor,
          changedAt: nowIso,
          reason: `${reason} (Effective ${effectiveFrom})`,
          source: 'Employee Mapping',
        };
        empPatch.branchChangeHistory = [branchAuditEntry, ...(emp.branchChangeHistory || [])];
        logTimeAttendanceAudit({
          action: 'EMPLOYEE_BRANCH_TRANSFERRED',
          employeeId: emp.id,
          employeeName: emp.fullName,
          oldBranchId: emp.branch,
          newBranchId: br.id,
          effectiveDate: effectiveFrom,
          changedBy: actor,
          previousValue: getBranchNameById(emp.branch, emp.branchName),
          newValue: `${br.name} (${br.code})`,
          reason: `${reason} (Effective ${effectiveFrom})`,
        });
      }
    }
    if (updates.departmentId) {
      const dp = departmentMaster.find((d) => d.id === updates.departmentId);
      if (dp) {
        empPatch.departmentId = dp.id;
        empPatch.department = dp.name;
      }
    }
    if (updates.designationId) {
      const ds = designationMaster.find((d) => d.id === updates.designationId);
      if (ds) {
        empPatch.designationId = ds.id;
        empPatch.designation = ds.name;
      }
    }
    if (updates.workLocationId) {
      empPatch.workLocationId = updates.workLocationId;
    }
    if (updates.reportingManagerId !== undefined) {
      empPatch.reportingManagerId = updates.reportingManagerId || undefined;
      const mgr = employees.find((e) => e.id === updates.reportingManagerId);
      empPatch.reportingManager = mgr ? mgr.fullName : '';
    }
    if (updates.paymentMethod !== undefined) {
      empPatch.salaryPaymentMethod = updates.paymentMethod;
    }
    if (updates.pfApplicable !== undefined) empPatch.pfApplicable = updates.pfApplicable;
    if (updates.pfMemberId !== undefined) empPatch.pfMemberId = updates.pfMemberId;
    if (updates.pfUanNumber !== undefined) empPatch.pfUanNumber = updates.pfUanNumber;
    if (updates.pfJoiningDate !== undefined) empPatch.pfJoiningDate = updates.pfJoiningDate;
    if (updates.pfContributionBasis !== undefined) empPatch.pfContributionBasis = updates.pfContributionBasis;
    if (updates.pfWage !== undefined) empPatch.pfWage = updates.pfWage;
    if (updates.employeePfRate !== undefined) empPatch.employeePfRate = updates.employeePfRate;
    if (updates.employerPfRate !== undefined) empPatch.employerPfRate = updates.employerPfRate;
    if (updates.epsApplicable !== undefined) empPatch.epsApplicable = updates.epsApplicable;
    if (updates.pfEstablishmentCode !== undefined) empPatch.pfEstablishmentCode = updates.pfEstablishmentCode;
    if (nextMapping.pfEffectiveFrom) empPatch.pfEffectiveFrom = nextMapping.pfEffectiveFrom;

    if (updates.esiApplicable !== undefined) empPatch.esiApplicable = updates.esiApplicable;
    if (updates.esiNumber !== undefined) empPatch.esiNumber = updates.esiNumber;
    if (updates.esiJoiningDate !== undefined) empPatch.esiJoiningDate = updates.esiJoiningDate;
    if (updates.esiContributionBasis !== undefined) empPatch.esiContributionBasis = updates.esiContributionBasis;
    if (updates.esiWage !== undefined) empPatch.esiWage = updates.esiWage;
    if (updates.employeeEsiRate !== undefined) empPatch.employeeEsiRate = updates.employeeEsiRate;
    if (updates.employerEsiRate !== undefined) empPatch.employerEsiRate = updates.employerEsiRate;
    if (nextMapping.esiEffectiveFrom) empPatch.esiEffectiveFrom = nextMapping.esiEffectiveFrom;

    if (updates.ptApplicable !== undefined) empPatch.ptApplicable = updates.ptApplicable;
    if (updates.taxRegime !== undefined) empPatch.taxRegime = updates.taxRegime;

    if (Object.keys(empPatch).length > 0) {
      setEmployees((prev) => prev.map((e) => (e.id === emp.id ? { ...e, ...empPatch } : e)));
      if (selectedEmployeeForDossier?.id === emp.id) {
        setSelectedEmployeeForDossier((prev) => (prev ? { ...prev, ...empPatch } : null));
      }

      // Synchronize Provisioning & Probation metadata (historical assets & historical payroll remain untouched)
      setProvisioningRecords((prev) =>
        prev.map((rec) =>
          rec.employeeId === emp.id
            ? {
                ...rec,
                ...(empPatch.branch ? { assignedBranchId: empPatch.branch, branch: empPatch.branchName || rec.branch } : {}),
                ...(empPatch.department ? { department: empPatch.department } : {}),
                ...(empPatch.designation ? { designation: empPatch.designation } : {}),
                ...(empPatch.reportingManager !== undefined ? { reportingManager: empPatch.reportingManager } : {}),
                ...(branchAuditEntry
                  ? { branchChangeHistory: [branchAuditEntry, ...(rec.branchChangeHistory || [])] }
                  : {}),
              }
            : rec
        )
      );

      setProbationRecords((prev) =>
        prev.map((p) =>
          p.employeeId === emp.id
            ? {
                ...p,
                ...(empPatch.branchName ? { branch: empPatch.branchName } : {}),
                ...(empPatch.department ? { department: empPatch.department } : {}),
                ...(empPatch.designation ? { designation: empPatch.designation } : {}),
              }
            : p
        )
      );
    }

    // Sync Shift Assignment History when Shift changed
    if (updates.shiftId && updates.shiftId !== existingMapping.shiftId) {
      assignShift({
        scope: 'Individual',
        targetValue: emp.id,
        shiftId: updates.shiftId,
        effectiveFrom,
        remarks: reason,
      });
    }

    // Record granular mapping history
    const newHistoryEntries: EmployeeMappingHistoryEntry[] = diffs.map((d, idx) => ({
      id: `EMH-${Date.now()}-${idx}-${Math.floor(Math.random() * 1000)}`,
      employeeId: emp.id,
      employeeCode: emp.employeeCode,
      employeeName: emp.fullName,
      mappingType: d.category,
      fieldLabel: d.fieldLabel,
      previousValue: d.prevVal,
      newValue: d.newVal,
      effectiveDate: effectiveFrom,
      effectiveUntil: previousEffectiveUntil,
      changedBy: actor,
      changedAt: nowIso,
      reason,
      auditEventCode: d.auditAction,
    }));
    setEmployeeMappingHistory((prev) => [...newHistoryEntries, ...prev]);

    // Emit Section 23 Audit Logs & Work Activity
    diffs.forEach((d) => {
      logTimeAttendanceAudit({
        action: d.auditAction,
        employeeId: emp.id,
        employeeName: emp.fullName,
        previousValue: d.prevVal,
        newValue: `${d.newVal} (Effective ${effectiveFrom})`,
        reason,
      });

      const workActMap: Partial<Record<TimeAttendanceAuditEntry['action'], WorkActivityType>> = {
        EMPLOYEE_MAPPING_CREATED: 'Employee Mapping Updated',
        EMPLOYEE_MAPPING_UPDATED: 'Employee Mapping Updated',
        EMPLOYEE_BRANCH_CHANGED: 'Branch Changed',
        EMPLOYEE_DEPARTMENT_CHANGED: 'Department Changed',
        EMPLOYEE_DESIGNATION_CHANGED: 'Designation Changed',
        EMPLOYEE_MANAGER_CHANGED: 'Manager Changed',
        EMPLOYEE_PAYROLL_MAPPING_CHANGED: 'Payroll Mapping Changed',
        EMPLOYEE_ATTENDANCE_MAPPING_CHANGED: 'Attendance Mapping Changed',
        EMPLOYEE_LEAVE_MAPPING_CHANGED: 'Leave Mapping Changed',
        EMPLOYEE_ASSET_MAPPING_CHANGED: 'Asset Mapping Changed',
        EMPLOYEE_MAPPING_BULK_UPDATED: 'Employee Mapping Updated',
        PF_CONFIGURATION_UPDATED: 'PF Configuration Updated',
        PF_APPLICABILITY_CHANGED: 'PF Configuration Updated',
        PF_MEMBER_ID_UPDATED: 'PF Configuration Updated',
        UAN_UPDATED: 'PF Configuration Updated',
        ESI_CONFIGURATION_UPDATED: 'ESI Configuration Updated',
        ESI_APPLICABILITY_CHANGED: 'ESI Configuration Updated',
        ESI_NUMBER_UPDATED: 'ESI Configuration Updated',
      };

      logWorkActivity({
        employeeId: emp.id,
        eventType: workActMap[d.auditAction] || 'Employee Mapping Updated',
        title: `${d.fieldLabel} Updated: ${d.prevVal} → ${d.newVal}`,
        details: `${emp.fullName} (${emp.id}) · Effective ${effectiveFrom} · By ${actor}. Reason: ${reason}`,
      });
    });

    // Emit Section 24 Notifications via NotificationContext bus
    const branchDiff = diffs.find((d) => d.auditAction === 'EMPLOYEE_BRANCH_CHANGED');
    const deptDiff = diffs.find((d) => d.auditAction === 'EMPLOYEE_DEPARTMENT_CHANGED');
    const mgrDiff = diffs.find((d) => d.auditAction === 'EMPLOYEE_MANAGER_CHANGED');
    const payDiff = diffs.find((d) => d.auditAction === 'EMPLOYEE_PAYROLL_MAPPING_CHANGED');

    if (branchDiff || deptDiff) {
      const parts = [
        branchDiff ? `Branch: ${branchDiff.prevVal} → ${branchDiff.newVal}` : null,
        deptDiff ? `Department: ${deptDiff.prevVal} → ${deptDiff.newVal}` : null,
      ].filter(Boolean);
      emitHrmsNotification({
        dedupeKey: `emp-map-org-${emp.id}-${Date.now()}`,
        category: 'System',
        type: 'EMPLOYEE_MAPPING_UPDATED',
        title: 'Organizational Mapping Updated',
        message: `${emp.fullName} (${emp.id}) updated (${parts.join(' · ')}) effective ${effectiveFrom}.`,
        recipientUserIds: [emp.id],
        subjectEmployeeId: emp.id,
        relatedEntityType: 'EMPLOYEE_MAPPING',
        relatedEntityId: emp.id,
        targetModule: 'employee_mapping',
        actionLabel: 'View Mapping',
        severity: 'info',
        silent: options?.silent,
      });
    }

    if (mgrDiff) {
      const newMgrId = updates.reportingManagerId;
      const recipients = [emp.id, ...(newMgrId ? [newMgrId] : [])];
      emitHrmsNotification({
        dedupeKey: `emp-map-mgr-${emp.id}-${Date.now()}`,
        category: 'System',
        type: 'EMPLOYEE_MANAGER_CHANGED',
        title: 'Reporting Manager Updated',
        message: `${emp.fullName} (${emp.id}) reporting manager changed: ${mgrDiff.prevVal} → ${mgrDiff.newVal}.`,
        recipientUserIds: recipients,
        subjectEmployeeId: emp.id,
        relatedEntityType: 'EMPLOYEE_MAPPING',
        relatedEntityId: emp.id,
        targetModule: 'employee_mapping',
        actionLabel: 'View Team Mapping',
        severity: 'info',
        silent: options?.silent,
      });
    }

    if (payDiff) {
      emitHrmsNotification({
        dedupeKey: `emp-map-pay-${emp.id}-${Date.now()}`,
        category: 'Payroll',
        type: 'EMPLOYEE_PAYROLL_MAPPING_CHANGED',
        title: 'Payroll Mapping Updated',
        message: `Payroll mapping updated for ${emp.fullName} (${emp.id}) effective ${effectiveFrom}.`,
        recipientRoles: ['super_admin', 'finance_manager'],
        subjectEmployeeId: emp.id,
        relatedEntityType: 'EMPLOYEE_MAPPING',
        relatedEntityId: emp.id,
        targetModule: 'employee_mapping',
        actionLabel: 'Review Payroll Mapping',
        severity: 'info',
        silent: options?.silent,
      });
    }

    if (!options?.silent) {
      showToast(
        'success',
        `Saved ${diffs.length} mapping update(s) for ${emp.fullName} (${emp.id}). Historical payroll & attendance records preserved.`,
        'Employee Mapping Updated'
      );
    }

    return { success: true, scheduled: false };
  };

  const bulkUpdateEmployeeMappings: HRMSContextType['bulkUpdateEmployeeMappings'] = (
    employeeIds,
    updates,
    options
  ) => {
    const uniqueIds = Array.from(new Set(employeeIds.filter(Boolean)));
    if (uniqueIds.length === 0) {
      return { success: false, updatedCount: 0, scheduledCount: 0, errors: ['No employees selected.'] };
    }

    const roleGroup = resolveRbacRoleKey(activeRole);
    const canManageBulk =
      roleGroup === 'super_admin' ||
      checkRolePermission(rolePermissions, activeRole, 'employee_mapping', 'manage') ||
      checkRolePermission(rolePermissions, activeRole, 'employee_mapping', 'edit');

    if (!canManageBulk) {
      const error = 'Only authorized HR, Admin, or Finance (payroll-only) users can perform bulk mapping.';
      showToast('error', error, 'Access Denied');
      return { success: false, updatedCount: 0, scheduledCount: 0, errors: [error] };
    }

    if (roleGroup === 'finance_manager') {
      const updateKeys = Object.keys(updates).filter(
        (k) => updates[k as keyof EmployeeMappingUpdatePayload] !== undefined
      ) as Array<keyof EmployeeMappingUpdatePayload>;
      const disallowed = updateKeys.filter((k) => !PAYROLL_MAPPING_ALLOWED_KEYS.has(k));
      if (disallowed.length > 0) {
        const error = 'Finance Manager role can only bulk-update Payroll Mapping fields.';
        showToast('error', error, 'Role Restriction');
        return { success: false, updatedCount: 0, scheduledCount: 0, errors: [error] };
      }
    }

    // CRITICAL: Bulk mapping MUST NEVER overwrite individual PF Member ID, UAN, or ESI Number
    const sanitizedBulkUpdates: Partial<EmployeeMappingUpdatePayload> = { ...updates };
    delete sanitizedBulkUpdates.pfMemberId;
    delete sanitizedBulkUpdates.pfUanNumber;
    delete sanitizedBulkUpdates.esiNumber;

    // Strict all-or-nothing pre-validation across all selected employees
    const errors: string[] = [];
    for (const empId of uniqueIds) {
      const res = validateEmployeeMappingUpdate(empId, sanitizedBulkUpdates, {
        employees,
        departments: departmentMaster,
        designations: designationMaster,
        shifts,
        kioskDevices,
      });
      if (!res.valid) {
        errors.push(`${empId}: ${res.errors.join(' ')}`);
      }
    }

    if (errors.length > 0) {
      showToast('error', `Bulk mapping aborted: ${errors[0]}`, 'Validation Failed');
      return { success: false, updatedCount: 0, scheduledCount: 0, errors };
    }

    let updatedCount = 0;
    let scheduledCount = 0;
    for (const empId of uniqueIds) {
      const res = saveEmployeeMapping(empId, sanitizedBulkUpdates, {
        effectiveFrom: options.effectiveFrom,
        reason: options.reason || 'Bulk Employee Mapping Update',
        actorName: options.actorName,
        silent: true,
        validateStatutoryDetails: false,
      });
      if (res.success) {
        updatedCount += 1;
        if (res.scheduled) scheduledCount += 1;
      }
    }

    logTimeAttendanceAudit({
      action: 'EMPLOYEE_MAPPING_BULK_UPDATED',
      employeeId: uniqueIds.join(','),
      employeeName: `${updatedCount} Employees (Bulk Mapping)`,
      previousValue: 'Bulk Selection',
      newValue: `Updated ${updatedCount} employee(s) effective ${options.effectiveFrom}`,
      reason: options.reason || 'Bulk Employee Mapping Update',
    });

    showToast(
      'success',
      scheduledCount > 0
        ? `Bulk mapping scheduled for ${scheduledCount} employee(s) effective ${options.effectiveFrom}.`
        : `Successfully updated mappings for ${updatedCount} employee(s).`,
      'Bulk Mapping Complete'
    );

    return { success: true, updatedCount, scheduledCount, errors: [] };
  };

  const importEmployeeMappingsBatch: HRMSContextType['importEmployeeMappingsBatch'] = (
    rows,
    options
  ) => {
    if (!rows || rows.length === 0) {
      return { success: false, updatedCount: 0, errors: ['No rows provided for import.'] };
    }

    const errors: string[] = [];
    const seen = new Set<string>();

    // Strict all-or-nothing validation before any state mutation
    rows.forEach((row, idx) => {
      if (seen.has(row.employeeId)) {
        errors.push(`Row ${idx + 2}: Duplicate Employee ID "${row.employeeId}" in import batch.`);
      }
      seen.add(row.employeeId);
      const res = validateEmployeeMappingUpdate(row.employeeId, row.updates, {
        employees,
        departments: departmentMaster,
        designations: designationMaster,
        shifts,
        kioskDevices,
      });
      if (!res.valid) {
        errors.push(`Row ${idx + 2} (${row.employeeId}): ${res.errors.join(' ')}`);
      }
    });

    if (errors.length > 0) {
      showToast(
        'error',
        `Import cancelled (${errors.length} validation error(s)). Zero records modified.`,
        'Import Validation Failed'
      );
      return { success: false, updatedCount: 0, errors };
    }

    const todayStr = new Date().toISOString().split('T')[0];
    const effectiveFrom = options?.effectiveFrom || todayStr;
    const reason = options?.reason || 'Excel Employee Mapping Import';
    let updatedCount = 0;

    for (const row of rows) {
      const res = saveEmployeeMapping(row.employeeId, row.updates, {
        effectiveFrom,
        reason,
        actorName: options?.actorName,
        silent: true,
      });
      if (res.success) updatedCount += 1;
    }

    logTimeAttendanceAudit({
      action: 'EMPLOYEE_MAPPING_BULK_UPDATED',
      employeeId: rows.map((r) => r.employeeId).join(','),
      employeeName: `${updatedCount} Employees (Excel Import)`,
      previousValue: 'Excel Import File',
      newValue: `Imported ${updatedCount} employee mapping(s) effective ${effectiveFrom}`,
      reason,
    });

    showToast(
      'success',
      `Imported and applied mappings for ${updatedCount} employee(s).`,
      'Excel Import Complete'
    );

    return { success: true, updatedCount, errors: [] };
  };

  const completeEmployeeProvisioning = (employeeId: string, remarks?: string): boolean => {
    const today = new Date().toISOString().split('T')[0];
    const nowIso = new Date().toISOString();
    const actor = getActorDisplayName();
    const record = provisioningRecords.find((r) => r.employeeId === employeeId);
    if (!record) return false;

    const branchMeta = getBranchById(record.assignedBranchId);
    const currentSummary = computeAssetProvisioningSummary(record);
    const pendingChecklistItems = currentSummary.checklistEvaluations
      .filter((ev) => ev.item.required && (ev.status === 'Pending' || ev.status === 'In Progress'))
      .map((ev) => ev.item.label);

    const missing: string[] = [];
    if (!branchMeta) missing.push('Assigned Branch');
    if (pendingChecklistItems.length > 0) missing.push(...pendingChecklistItems);

    if (missing.length > 0) {
      showToast(
        'error',
        `Cannot complete provisioning. Pending: ${missing.join(', ')}. Allocate assets or mark Not Required.`,
        'Provisioning Items Pending'
      );
      return false;
    }

    const validBranch = branchMeta!;
    const prevProvStatus = record.provisioningStatus;

    setProvisioningRecords((prev) =>
      prev.map((rec) => {
        if (rec.employeeId !== employeeId) return rec;
        const completedRec: EmployeeProvisioningRecord = {
          ...rec,
          assignedBranchId: validBranch.id,
          branch: validBranch.name,
          accountCreated: true,
          accountStatus: 'Active',
          emailProvisioned: true,
          roleAssigned: true,
          departmentFoldersAccess: true,
          branchFacilityAccess: true,
          biometricIdIssued: true,
          applications: rec.applications.map((a) => ({
            ...a,
            granted: true,
            grantedAt: a.grantedAt || today,
            grantedBy: a.grantedBy || actor,
          })),
          otherAccess: rec.otherAccess.map((o) => ({
            ...o,
            completed: true,
            completedAt: o.completedAt || today,
            completedBy: o.completedBy || actor,
          })),
          provisioningStatus: 'Provisioned',
          approvalStatus: 'Accepted',
          acceptedAt: rec.acceptedAt || today,
          acceptedBy: rec.acceptedBy || actor,
          rejectedAt: undefined,
          rejectedBy: undefined,
          rejectionReason: undefined,
          provisioningDate: rec.provisioningDate || today,
          provisionedAt: today,
          provisionedBy: actor,
          notes: remarks || rec.notes || 'Provisioning & asset allocation completed.',
          assetProvisioningStatus: 'Completed',
          provisioningAuditLog: [
            {
              id: `PAUD-COMP-${Date.now()}`,
              employeeId,
              action: 'Provisioning Completed',
              performedBy: actor,
              performedByRole: activeRole,
              timestamp: nowIso,
              remarks: `Previous: ${prevProvStatus} → New: Provisioned · Branch: ${validBranch.name} · Assets: ${(rec.provisionedAssets || []).length}`,
            },
            ...(rec.provisioningAuditLog || []),
          ],
        };
        return completedRec;
      })
    );

    setProbationRecords((prev) =>
      prev.map((rec) =>
        rec.employeeId === employeeId
          ? {
              ...rec,
              branchId: validBranch.id,
              branch: validBranch.name,
              auditHistory: [
                ...(rec.auditHistory || []),
                makeProbationAudit(
                  'Provisioning / Asset Allocation',
                  'Stage Completed → LMS Training Unlocked',
                  `Previous: ${prevProvStatus} → New: Provisioned · Branch: ${validBranch.name} · By ${actor}`,
                  actor
                ),
              ],
            }
          : rec
      )
    );

    setEmployees((prev) =>
      prev.map((emp) =>
        emp.id === employeeId
          ? {
              ...emp,
              branch: validBranch.id,
              branchName: validBranch.name,
              officialEmail: record.officialEmail,
              email: record.officialEmail,
              hrmsRole: record.assignedSystemRole,
              status: emp.status === 'Inactive' ? 'Active' : emp.status,
            }
          : emp
      )
    );

    if (selectedEmployeeForDossier?.id === employeeId) {
      setSelectedEmployeeForDossier((prev) =>
        prev
          ? {
              ...prev,
              branch: validBranch.id,
              branchName: validBranch.name,
              officialEmail: record.officialEmail,
              email: record.officialEmail,
              hrmsRole: record.assignedSystemRole,
              status: prev.status === 'Inactive' ? 'Active' : prev.status,
            }
          : null
      );
    }

    logWorkActivity({
      employeeId,
      eventType: 'Provisioning Completed',
      title: `Provisioning Completed (${validBranch.name})`,
      details: `${record.employeeName} (${employeeId}) completed provisioning at ${validBranch.name} by ${actor}.`,
    });

    recordFieldOpsAudit({
      module: 'Onboarding Provisioning',
      action: 'Provisioning Completed',
      entityId: employeeId,
      entityName: record.employeeName,
      previousValue: prevProvStatus,
      newValue: 'Provisioned',
      reason: remarks || `Provisioning finalized at ${validBranch.name} by ${actor}`,
    });

    showToast(
      'success',
      `Provisioning completed for ${record.employeeName}. LMS Training is now unlocked.`,
      'Provisioning Completed'
    );
    return true;
  };

  const submitPracticalEvidence = (progressId: string, contentId: string, evidenceText: string, fileUrl?: string) => {
    setOnboardingProgressList((prev) =>
      prev.map((prog) => {
        if (prog.id !== progressId) return prog;
        return {
          ...prog,
          practicalStatus: {
            ...prog.practicalStatus,
            [contentId]: 'submitted',
          },
          completedContentIds: prog.completedContentIds.includes(contentId)
            ? prog.completedContentIds
            : [...prog.completedContentIds, contentId],
        };
      })
    );
    showToast('info', 'Practical field testing evidence submitted for Trainer review.', 'Evidence Logged');
  };

  const evaluatePracticalTask = (progressId: string, contentId: string, approved: boolean, remarks?: string) => {
    const today = new Date().toISOString().split('T')[0];
    setOnboardingProgressList((prev) =>
      prev.map((prog) => {
        if (prog.id !== progressId) return prog;
        const updatedChecklist = prog.finalChecklist.map((item) => {
          if (item.id === 'fcl-14' && approved) {
            return {
              ...item,
              isCompleted: true,
              completedAt: today,
              verifiedBy: 'Lead Trainer Evaluation',
            };
          }
          return item;
        });

        return {
          ...prog,
          practicalStatus: {
            ...prog.practicalStatus,
            [contentId]: approved ? 'approved' : 'rejected',
          },
          trainerSignoff: approved ? true : prog.trainerSignoff,
          finalChecklist: updatedChecklist,
        };
      })
    );
    showToast(
      approved ? 'success' : 'warning',
      approved
        ? 'Practical hands-on assessment signed off by Lead Trainer.'
        : 'Practical report returned with revision notes.',
      approved ? 'Assessment Approved' : 'Revision Requested'
    );
  };

  const completeContentItem = (progressId: string, contentId: string, quizScore?: number) => {
    const today = new Date().toISOString().split('T')[0];
    setOnboardingProgressList((prev) =>
      prev.map((prog) => {
        if (prog.id !== progressId) return prog;

        const newCompleted = prog.completedContentIds.includes(contentId)
          ? prog.completedContentIds
          : [...prog.completedContentIds, contentId];

        const newScores = quizScore !== undefined
          ? { ...prog.quizScores, [contentId]: quizScore }
          : prog.quizScores;

        // Auto-generate certificate if passing criteria met
        const certNumber =
          prog.certificateId ||
          `ZKC-TRN-2026-${prog.employeeCode.replace('ZKC-', '')}-${Math.floor(100 + Math.random() * 900)}`;

        return {
          ...prog,
          completedContentIds: newCompleted,
          quizScores: newScores,
          certificateGenerated: true,
          certificateId: certNumber,
          certificateIssueDate: prog.certificateIssueDate || today,
        };
      })
    );
  };

  // LMS Courses actions
  const createLMSCourse = (courseData: Omit<LMSCourse, 'id'>) => {
    const newCourse: LMSCourse = {
      ...courseData,
      id: `CRS-${Date.now().toString().slice(-4)}`,
    };
    setLmsCourses((prev) => [newCourse, ...prev]);
    emitHrmsNotification({
      dedupeKey: `lms-course:${newCourse.id}`,
      category: 'Training',
      title: 'New LMS Course Published',
      message: `Course "${newCourse.title}" is now available in the Learning Management System.`,
      recipientRoles: ['hr_manager', 'super_admin'],
      requiredModule: 'lms',
      targetModule: 'lms',
      severity: 'success',
    });
    showToast('success', `Course "${newCourse.title}" published to catalog.`, 'Course Created');
    return newCourse;
  };

  const updateLMSCourse = (id: string, updates: Partial<LMSCourse>) => {
    setLmsCourses((prev) => prev.map((c) => (c.id === id ? { ...c, ...updates } : c)));
    showToast('success', 'Course syllabus and settings updated.', 'Course Saved');
  };

  const deleteLMSCourse = (id: string) => {
    setLmsCourses((prev) => prev.filter((c) => c.id !== id));
    showToast('info', 'Course archived from catalog.', 'Course Deleted');
  };

  // LMS Training Sessions actions
  const createTrainingSession = (sessionData: Omit<LMSTrainingSession, 'id' | 'attendedEmployeeIds'>) => {
    const newSession: LMSTrainingSession = {
      ...sessionData,
      id: `SESS-${Date.now().toString().slice(-4)}`,
      attendedEmployeeIds: [],
    };
    setLmsTrainingSessions((prev) => [newSession, ...prev]);
    emitHrmsNotification({
      dedupeKey: `lms-session:${newSession.id}`,
      category: 'Training',
      title: 'Upcoming Training Scheduled',
      message: `Training session "${newSession.title}" scheduled for ${newSession.date}.`,
      recipientRoles: ['hr_manager'],
      requiredModule: 'training_development',
      targetModule: 'training_development',
      severity: 'info',
    });
    if (Array.isArray(newSession.enrolledEmployeeIds) && newSession.enrolledEmployeeIds.length > 0) {
      newSession.enrolledEmployeeIds.forEach((empId) => {
        emitHrmsNotification({
          dedupeKey: `lms-session-emp:${newSession.id}:${empId}`,
          category: 'Training',
          title: 'Training Assigned',
          message: `You have been enrolled in "${newSession.title}" on ${newSession.date}.`,
          recipientUserIds: [empId],
          excludeRoles: ['super_admin'],
          requiredModule: 'training_development',
          subjectEmployeeId: empId,
          targetModule: 'training_development',
          severity: 'info',
        });
      });
    }
    showToast('success', `Session "${newSession.title}" scheduled for ${newSession.date}.`, 'Training Scheduled');
    return newSession;
  };

  const updateTrainingSession = (id: string, updates: Partial<LMSTrainingSession>) => {
    setLmsTrainingSessions((prev) => prev.map((s) => (s.id === id ? { ...s, ...updates } : s)));
    showToast('success', 'Training session details updated.', 'Session Saved');
  };

  const markTrainingAttendance = (sessionId: string, employeeId: string, attended: boolean) => {
    const canMark =
      checkRolePermission(rolePermissions, activeRole, 'training_development', 'edit') ||
      checkRolePermission(rolePermissions, activeRole, 'training_development', 'manage');
    if (!canMark) {
      showToast('error', 'You do not have permission to mark training session attendance.', 'Access Denied');
      return;
    }
    const targetSession = lmsTrainingSessions.find((s) => s.id === sessionId);
    const targetEmp = employees.find((e) => e.id === employeeId);
    setLmsTrainingSessions((prev) =>
      prev.map((s) => {
        if (s.id !== sessionId) return s;
        const currentEnrolled = s.enrolledEmployeeIds || [];
        const enrolledEmployeeIds = attended
          ? Array.from(new Set([...currentEnrolled, employeeId]))
          : currentEnrolled;
        const currentAttended = s.attendedEmployeeIds || [];
        const updated = attended
          ? Array.from(new Set([...currentAttended, employeeId]))
          : currentAttended.filter((id) => id !== employeeId);
        return { ...s, enrolledEmployeeIds, attendedEmployeeIds: updated };
      })
    );
    if (targetEmp && targetSession) {
      logTimeAttendanceAudit({
        action: attended ? 'TRAINING_ATTENDED' : 'TRAINING_ATTENDANCE_REVOKED',
        employeeId: targetEmp.id,
        employeeName: targetEmp.fullName,
        changedBy: getActorDisplayName(),
        previousValue: attended ? 'Enrolled' : 'Attended',
        newValue: attended ? `Attended: ${targetSession.title}` : `Revoked: ${targetSession.title}`,
        reason: `Training session ${targetSession.id} attendance updated`,
      });
    }
    showToast('info', `Attendance ${attended ? 'marked present' : 'revoked'}.`, 'Attendance Updated');
  };

  const recordLmsQuizResult: HRMSContextType['recordLmsQuizResult'] = ({
    employeeId,
    courseId,
    quizId,
    quizTitle,
    score,
    passingScore,
  }) => {
    const targetEmp = employees.find((e) => e.id === employeeId);
    if (!targetEmp) {
      showToast('error', 'Cannot save assessment score: employee record not found.', 'Validation Error');
      return null;
    }
    const today = new Date().toISOString().split('T')[0];
    const passed = score >= passingScore;
    const record: LMSQuizResultRecord = {
      id: `QUIZRES-${employeeId}-${courseId}-${quizId}`,
      employeeId,
      courseId,
      quizId,
      quizTitle,
      score,
      passingScore,
      passed,
      completedAt: today,
      certificateIssued: passed,
    };
    setLmsQuizResults((prev) => {
      const filtered = prev.filter(
        (r) => !(r.employeeId === employeeId && r.courseId === courseId && r.quizId === quizId)
      );
      return [record, ...filtered];
    });
    logTimeAttendanceAudit({
      action: 'LMS_QUIZ_COMPLETED',
      employeeId: targetEmp.id,
      employeeName: targetEmp.fullName,
      changedBy: getActorDisplayName(),
      previousValue: 'Not Attempted',
      newValue: `${quizTitle}: ${score}% (${passed ? 'Passed' : 'Failed'})`,
      reason: `Quiz ${quizId} (${courseId}) persisted for canonical employee`,
    });
    showToast(
      passed ? 'success' : 'warning',
      `${targetEmp.fullName}: ${quizTitle} recorded (${score}% — ${passed ? 'Passed' : 'Needs Retake'}).`,
      'Assessment Saved'
    );
    return record;
  };

  // LMS Trainers actions
  const addTrainer = (trainerData: Omit<LMSTrainer, 'id' | 'assignedSessionsCount' | 'rating' | 'activeSessionsCount'>) => {
    const newTrainer: LMSTrainer = {
      ...trainerData,
      id: `TRN-${Date.now().toString().slice(-4)}`,
      activeSessionsCount: 0,
      assignedSessionsCount: 0,
      rating: 5.0,
    };
    setLmsTrainers((prev) => [newTrainer, ...prev]);
    showToast('success', `Trainer ${newTrainer.name} registered.`, 'Trainer Added');
    return newTrainer;
  };

  const updateTrainer = (id: string, updates: Partial<LMSTrainer>) => {
    setLmsTrainers((prev) => prev.map((t) => (t.id === id ? { ...t, ...updates } : t)));
    showToast('success', 'Trainer profile updated.', 'Trainer Saved');
  };

  // Document Vault Implementation
  const uploadVaultDocument = (
    docData: Omit<VaultDocumentRecord, 'id' | 'uploadedAt' | 'auditTrail' | 'versions' | 'currentVersion'> & {
      currentVersion?: number;
      auditNote?: string;
      replaceExisting?: boolean;
    }
  ): VaultDocumentRecord => {
    const today = new Date().toISOString().split('T')[0];
    const nowTime = new Date().toLocaleTimeString();
    const existing = vaultDocuments.find(
      (d) => d.employeeId === docData.employeeId && d.categoryId === docData.categoryId
    );

    // Calculate expiry classification if expiry date is present
    let expiryStatus: 'VALID' | 'EXPIRING SOON' | 'EXPIRED' | undefined = undefined;
    if (docData.expiryDate) {
      const exp = new Date(docData.expiryDate).getTime();
      const now = Date.now();
      const diffDays = Math.ceil((exp - now) / (1000 * 60 * 60 * 24));
      if (diffDays < 0) expiryStatus = 'EXPIRED';
      else if (diffDays <= 60) expiryStatus = 'EXPIRING SOON';
      else expiryStatus = 'VALID';
    }

    if (existing && docData.replaceExisting) {
      const hasNewFile = Boolean(docData.frontFile || docData.backFile || docData.additionalFiles?.length);
      const nextVersionNum = hasNewFile ? existing.currentVersion + 1 : existing.currentVersion;
      const nextStatus: DocumentStatus = hasNewFile ? 'Uploaded' : existing.status;

      const newVersionEntry: DocumentVersion = {
        versionNumber: nextVersionNum,
        uploadedAt: today,
        uploadedBy: getActorDisplayName(),
        status: nextStatus,
        files: [
          ...(docData.frontFile ? [docData.frontFile] : existing.frontFile ? [existing.frontFile] : []),
          ...(docData.backFile ? [docData.backFile] : existing.backFile ? [existing.backFile] : []),
          ...(docData.additionalFiles || existing.additionalFiles || []),
        ],
        fieldValues: { ...existing.fieldValues, ...docData.fieldValues },
      };

      const newAudit: DocumentAuditEntry = {
        id: `aud-${Date.now()}`,
        action: 'replaced',
        performedBy: getActorDisplayName(),
        role: activeRole,
        timestamp: `${today} ${nowTime}`,
        details:
          docData.auditNote ||
          (hasNewFile
            ? `Version ${nextVersionNum} uploaded to replace prior version.`
            : `Document details updated.`),
      };

      const updatedRecord: VaultDocumentRecord = {
        ...existing,
        documentNumber: docData.documentNumber || existing.documentNumber,
        status: nextStatus,
        rejectionReason: hasNewFile ? undefined : existing.rejectionReason,
        currentVersion: nextVersionNum,
        frontFile: docData.frontFile || existing.frontFile,
        backFile: docData.backFile || existing.backFile,
        additionalFiles: docData.additionalFiles || existing.additionalFiles,
        fieldValues: { ...existing.fieldValues, ...docData.fieldValues },
        issueDate: docData.issueDate || existing.issueDate,
        expiryDate: docData.expiryDate || existing.expiryDate,
        expiryStatus: expiryStatus || existing.expiryStatus,
        uploadedAt: hasNewFile ? today : existing.uploadedAt,
        versions: hasNewFile ? [newVersionEntry, ...existing.versions] : existing.versions,
        auditTrail: [newAudit, ...existing.auditTrail],
        ocrExtractedData: docData.ocrExtractedData || existing.ocrExtractedData,
      };

      setVaultDocuments((prev) => prev.map((d) => (d.id === existing.id ? updatedRecord : d)));
      showToast(
        'success',
        hasNewFile ? `${existing.categoryName} replaced successfully.` : `${existing.categoryName} details saved.`,
        hasNewFile ? 'Document Updated' : 'Details Saved'
      );
      return updatedRecord;
    }

    const docId = `VDOC-${Date.now().toString().slice(-6)}`;
    const initialVersion: DocumentVersion = {
      versionNumber: 1,
      uploadedAt: today,
      uploadedBy: getActorDisplayName(),
      status: 'Uploaded',
      files: [
        ...(docData.frontFile ? [docData.frontFile] : []),
        ...(docData.backFile ? [docData.backFile] : []),
        ...(docData.additionalFiles || []),
      ],
      fieldValues: docData.fieldValues,
    };

    const initialAudit: DocumentAuditEntry = {
      id: `aud-${Date.now()}`,
      action: 'uploaded',
      performedBy: getActorDisplayName(),
      role: activeRole,
      timestamp: `${today} ${nowTime}`,
      details: docData.auditNote || `Document uploaded during onboarding.`,
    };

    const newDoc: VaultDocumentRecord = {
      id: docId,
      employeeId: docData.employeeId,
      employeeName: docData.employeeName,
      employeeCode: docData.employeeCode,
      categoryId: docData.categoryId,
      categoryName: docData.categoryName,
      documentNumber: docData.documentNumber,
      status: 'Uploaded',
      currentVersion: 1,
      versions: [initialVersion],
      frontFile: docData.frontFile,
      backFile: docData.backFile,
      additionalFiles: docData.additionalFiles,
      fieldValues: docData.fieldValues,
      issueDate: docData.issueDate,
      expiryDate: docData.expiryDate,
      expiryStatus,
      uploadedAt: today,
      auditTrail: [initialAudit],
      ocrExtractedData: docData.ocrExtractedData,
    };

    setVaultDocuments((prev) => [newDoc, ...prev]);
    showToast('success', `${docData.categoryName} uploaded successfully.`, 'Document Uploaded');
    return newDoc;
  };

  const verifyVaultDocument = (docId: string, verifiedBy: string, remarks?: string) => {
    if (!requireOnboardingHRAccess('verify onboarding documents')) return;
    const today = new Date().toISOString().split('T')[0];
    const nowTime = new Date().toLocaleTimeString();

    let verifiedDocCategoryId: string | null = null;
    let verifiedDocEmployeeId: string | null = null;

    setVaultDocuments((prev) =>
      prev.map((doc) => {
        if (doc.id !== docId) return doc;
        verifiedDocCategoryId = doc.categoryId;
        verifiedDocEmployeeId = doc.employeeId;

        const auditEntry: DocumentAuditEntry = {
          id: `aud-${Date.now()}`,
          action: 'verified',
          performedBy: verifiedBy || 'HR Admin',
          role: activeRole,
          timestamp: `${today} ${nowTime}`,
          details: remarks || 'Document verified, authenticity checked and compliance stamp issued.',
        };

        const updatedVersions = doc.versions.map((v, i) =>
          i === 0 ? { ...v, status: 'Verified' as DocumentStatus, verifiedBy, verifiedAt: today } : v
        );

        return {
          ...doc,
          status: 'Verified',
          verifiedAt: today,
          verifiedBy,
          versions: updatedVersions,
          auditTrail: [auditEntry, ...doc.auditTrail],
        };
      })
    );

    // Sync KYC items cleanly only if employee has reached Documents stage (never skips earlier stages)
    if (verifiedDocEmployeeId && verifiedDocCategoryId) {
      setOnboardingProgressList((prev) =>
        prev.map((prog) => {
          if (prog.employeeId !== verifiedDocEmployeeId || !prog.employeeOnboardingCompleted) return prog;

          let targetChecklistId = '';
          if (verifiedDocCategoryId === 'cat-aadhaar' || verifiedDocCategoryId === 'cat-pan') {
            targetChecklistId = 'fcl-2';
          } else if (verifiedDocCategoryId === 'cat-bank') {
            targetChecklistId = 'fcl-3';
          } else if (verifiedDocCategoryId === 'cat-pf-esi') {
            targetChecklistId = 'fcl-4';
          } else if (verifiedDocCategoryId === 'cat-education') {
            targetChecklistId = 'fcl-1';
          } else if (verifiedDocCategoryId === 'cat-appointment' || verifiedDocCategoryId === 'cat-offer') {
            targetChecklistId = 'fcl-5';
          }

          if (!targetChecklistId) return prog;

          const updatedChecklist = prog.finalChecklist.map((item) => {
            if (item.id === targetChecklistId) {
              return {
                ...item,
                isCompleted: true,
                completedAt: today,
                verifiedBy: verifiedBy || 'HR Document Engine',
              };
            }
            return item;
          });

          const nextProg: EmployeeOnboardingProgress = {
            ...prog,
            finalChecklist: updatedChecklist,
          };
          nextProg.completionPercentage = computeSequentialPercentage(nextProg);
          return nextProg;
        })
      );
    }

    showToast('success', 'Document digitally verified in Document Vault.', 'Verification Approved');
  };

  const rejectVaultDocument = (docId: string, rejectedBy: string, reason: string) => {
    if (!requireOnboardingHRAccess('reject onboarding documents')) return;
    const today = new Date().toISOString().split('T')[0];
    const nowTime = new Date().toLocaleTimeString();

    setVaultDocuments((prev) =>
      prev.map((doc) => {
        if (doc.id !== docId) return doc;

        const auditEntry: DocumentAuditEntry = {
          id: `aud-${Date.now()}`,
          action: 'rejected',
          performedBy: rejectedBy || 'HR Admin',
          role: activeRole,
          timestamp: `${today} ${nowTime}`,
          details: `Document rejected: ${reason}`,
        };

        const updatedVersions = doc.versions.map((v, i) =>
          i === 0 ? { ...v, status: 'Rejected' as DocumentStatus, rejectionReason: reason } : v
        );

        return {
          ...doc,
          status: 'Rejected',
          rejectionReason: reason,
          versions: updatedVersions,
          auditTrail: [auditEntry, ...doc.auditTrail],
        };
      })
    );

    showToast('warning', 'Document marked as rejected with reason recorded.', 'Rejection Notice');
  };

  const removeVaultDocument = (docId: string) => {
    const target = vaultDocuments.find((d) => d.id === docId);
    if (!target) return;
    if (activeRole !== 'employee' && !requireOnboardingHRAccess('remove onboarding documents')) return;
    // Clean up any IndexedDB persisted blobs linked to this document
    void deleteDocumentBlobFromIndexedDb(target.frontFile?.url);
    void deleteDocumentBlobFromIndexedDb(target.backFile?.url);
    target.additionalFiles?.forEach((f) => void deleteDocumentBlobFromIndexedDb(f.url));
    target.versions?.forEach((v) => v.files?.forEach((f) => void deleteDocumentBlobFromIndexedDb(f.url)));

    setVaultDocuments((prev) => prev.filter((d) => d.id !== docId));
    // If a mandatory onboarding document is removed, reset Stage 03 documentsCompleted so workflow stays accurate
    if ((MANDATORY_ONBOARDING_DOC_IDS as readonly string[]).includes(target.categoryId)) {
      setOnboardingProgressList((prev) =>
        prev.map((p) => {
          if (p.employeeId !== target.employeeId || p.status === 'Completed' || p.finalReviewCompleted) {
            return p;
          }
          const nextProg = { ...p, documentsCompleted: false };
          nextProg.completionPercentage = computeSequentialPercentage(nextProg);
          return nextProg;
        })
      );
    }
    showToast('info', `${target.categoryName} removed.`, 'Document Removed');
  };

  const requestDocumentCorrection = (docId: string, requestedBy: string, notes: string) => {
    if (!requireOnboardingHRAccess('request document corrections')) return;
    const today = new Date().toISOString().split('T')[0];
    const nowTime = new Date().toLocaleTimeString();

    setVaultDocuments((prev) =>
      prev.map((doc) => {
        if (doc.id !== docId) return doc;

        const auditEntry: DocumentAuditEntry = {
          id: `aud-${Date.now()}`,
          action: 'correction_requested',
          performedBy: requestedBy || 'HR Admin',
          role: activeRole,
          timestamp: `${today} ${nowTime}`,
          details: `Correction requested: ${notes}`,
        };

        return {
          ...doc,
          status: 'Correction Required',
          rejectionReason: notes,
          auditTrail: [auditEntry, ...doc.auditTrail],
        };
      })
    );

    showToast('info', 'Correction request sent to employee.', 'Action Required');
  };

  const addCustomFieldToCategory = (
    categoryId: string,
    fieldData: Omit<DocumentFieldConfig, 'id' | 'displayOrder' | 'active'>
  ): DocumentFieldConfig => {
    const fieldId = `f-dyn-${Date.now().toString().slice(-5)}`;
    const newField: DocumentFieldConfig = {
      ...fieldData,
      id: fieldId,
      name: fieldData.name.toLowerCase().replace(/\s+/g, '_'),
      displayOrder: 10,
      active: true,
      isCustom: true,
    };

    setDocumentCategories((prev) =>
      prev.map((cat) => {
        if (fieldData.applyToMultipleCategories || cat.id === categoryId) {
          return {
            ...cat,
            dynamicFields: [...cat.dynamicFields, newField],
          };
        }
        return cat;
      })
    );

    showToast('success', `Dynamic custom field "${newField.label}" registered.`, 'Field Added');
    return newField;
  };

  const updateCustomField = (categoryId: string, fieldId: string, updates: Partial<DocumentFieldConfig>) => {
    setDocumentCategories((prev) =>
      prev.map((cat) => {
        if (cat.id !== categoryId) return cat;
        return {
          ...cat,
          dynamicFields: cat.dynamicFields.map((f) => (f.id === fieldId ? { ...f, ...updates } : f)),
        };
      })
    );
    showToast('success', 'Custom field configuration saved.', 'Field Updated');
  };

  const deleteCustomField = (categoryId: string, fieldId: string) => {
    // Safe archival approach: mark as active: false so historical records are not broken
    setDocumentCategories((prev) =>
      prev.map((cat) => {
        if (cat.id !== categoryId) return cat;
        return {
          ...cat,
          dynamicFields: cat.dynamicFields.map((f) => (f.id === fieldId ? { ...f, active: false } : f)),
        };
      })
    );
    showToast('info', 'Dynamic field archived safely without destroying historical records.', 'Field Archived');
  };

  const addDocumentCategory = (catData: Omit<DocumentCategory, 'id'>): DocumentCategory => {
    const newCat: DocumentCategory = {
      ...catData,
      id: `cat-${Date.now().toString().slice(-4)}`,
      dynamicFields: [],
    };
    setDocumentCategories((prev) => [...prev, newCat]);
    showToast('success', `Statutory category "${newCat.name}" added to vault architecture.`, 'Category Created');
    return newCat;
  };

  const updateDocumentCategory = (categoryId: string, updates: Partial<DocumentCategory>) => {
    setDocumentCategories((prev) => prev.map((c) => (c.id === categoryId ? { ...c, ...updates } : c)));
    showToast('success', 'Category settings saved.', 'Category Updated');
  };

  const logDocumentAudit = (docId: string, entryData: Omit<DocumentAuditEntry, 'id' | 'timestamp'>) => {
    const today = new Date().toISOString().split('T')[0];
    const nowTime = new Date().toLocaleTimeString();
    const newEntry: DocumentAuditEntry = {
      ...entryData,
      id: `aud-${Date.now()}`,
      timestamp: `${today} ${nowTime}`,
    };

    setVaultDocuments((prev) =>
      prev.map((doc) => (doc.id === docId ? { ...doc, auditTrail: [newEntry, ...doc.auditTrail] } : doc))
    );
  };

  const syncExtractedDataToEmployeeProfile = (employeeId: string, fields: Record<string, any>) => {
    const today = new Date().toISOString().split('T')[0];
    setEmployees((prev) =>
      prev.map((emp) => {
        if (emp.id !== employeeId) return emp;
        const hasBankSync = Boolean(fields.bank_name || fields.account_number || fields.ifsc_code);
        return {
          ...emp,
          aadhaarNumber: fields.aadhaar_number || emp.aadhaarNumber,
          panNumber: fields.pan_number || emp.panNumber,
          bankName: fields.bank_name || emp.bankName,
          accountHolderName: fields.account_holder_name || emp.accountHolderName || emp.fullName,
          accountNumber: fields.account_number || emp.accountNumber,
          ifscCode: fields.ifsc_code ? String(fields.ifsc_code).toUpperCase() : emp.ifscCode,
          bankBranch: fields.branch || emp.bankBranch,
          accountType: (fields.account_type as BankAccountType) || emp.accountType || 'Salary Account',
          bankVerificationStatus: hasBankSync ? 'Verified' : emp.bankVerificationStatus,
          bankVerifiedAt: hasBankSync ? today : emp.bankVerifiedAt,
          dob: fields.dob || emp.dob,
          gender: fields.gender || emp.gender,
          address: fields.address || emp.address,
          pfUanNumber: fields.uan_number || emp.pfUanNumber,
          esiNumber: fields.esi_number || emp.esiNumber,
        };
      })
    );
    showToast(
      'success',
      'Master Employee Profile updated with verified statutory details.',
      'Profile Synchronized'
    );
  };

  const addAsset = (assetData: Omit<AssetRecord, 'id'>) => {
    const newAsset: AssetRecord = {
      ...assetData,
      id: `AST-${Date.now()}`,
    };
    setAssets((prev) => [newAsset, ...prev]);

    if (newAsset.assignedEmployeeId) {
      const emp = employees.find((e) => e.id === newAsset.assignedEmployeeId);
      const hist: AssetAssignmentHistory = {
        id: `AAH-${Date.now()}`,
        assetId: newAsset.id,
        assetName: newAsset.name,
        employeeId: newAsset.assignedEmployeeId,
        employeeName: newAsset.assignedTo || emp?.fullName,
        department: newAsset.assignedDepartment || emp?.department,
        projectId: newAsset.assignedProjectId,
        projectName: newAsset.assignedProjectName,
        siteId: newAsset.assignedSiteId,
        siteName: newAsset.assignedSiteName,
        assignedDate: newAsset.assignedDate || new Date().toISOString().split('T')[0],
        assignedBy: activeRole.replace(/_/g, ' '),
        expectedReturnDate: newAsset.expectedReturnDate,
        condition: newAsset.condition || 'Good',
      };
      setAssetAssignmentHistory((prev) => [hist, ...prev]);

      logWorkActivity({
        employeeId: newAsset.assignedEmployeeId,
        eventType: 'Asset Assigned',
        title: `Asset Assigned: ${newAsset.assetTag}`,
        details: `${newAsset.name} assigned to ${newAsset.assignedTo}.`,
        projectId: newAsset.assignedProjectId,
        siteId: newAsset.assignedSiteId,
        assetId: newAsset.id,
      });
    }

    recordFieldOpsAudit({
      module: 'Assets',
      action: 'Asset Registered',
      entityId: newAsset.id,
      entityName: newAsset.name,
      previousValue: 'None',
      newValue: `${newAsset.assetTag} (${newAsset.status})`,
      reason: 'Registered in Corporate Asset Inventory',
    });

    showToast('success', `Asset "${newAsset.name}" (${newAsset.assetTag}) registered.`, 'Asset Registered');
    return newAsset;
  };

  const createHelpdeskTicket = (ticket: Omit<HelpdeskTicket, 'id' | 'ticketNo' | 'status' | 'createdDate'>) => {
    const nextNum = helpdeskTickets.length + 9045;
    const newTicket: HelpdeskTicket = {
      ...ticket,
      id: `HD-${Date.now()}`,
      ticketNo: `TKT-${nextNum}`,
      status: ticket.isPoshEscalation ? 'Escalated to POSH IC' : 'Open',
      createdDate: new Date().toISOString().split('T')[0],
    };
    setHelpdeskTickets((prev) => [newTicket, ...prev]);
    showToast('success', `Ticket #${newTicket.ticketNo} logged. Support SLA timer started.`, 'Ticket Created');
    return newTicket;
  };

  const updateHelpdeskTicket = (
    id: string,
    updates: Partial<Pick<HelpdeskTicket, 'status' | 'assignedTo' | 'resolutionRemarks'>>
  ) => {
    setHelpdeskTickets((prev) =>
      prev.map((t) => (t.id === id ? { ...t, ...updates } : t))
    );
    const target = helpdeskTickets.find((t) => t.id === id);
    if (target) {
      showToast(
        'success',
        `Ticket #${target.ticketNo} updated${updates.status ? ` to ${updates.status}` : ''}.`,
        'Ticket Updated'
      );
    }
  };

  const submitResignation = (
    data: Omit<ResignationExit, 'id' | 'status' | 'toolsCleared' | 'itAssetsCleared' | 'financeCleared'>
  ) => {
    const callerRole = resolveRbacRoleKey(activeRole);
    const actor = getActorInfo();
    const isSelf = Boolean(actor.actorId && actor.actorId === data.employeeId);
    const canSubmit =
      callerRole === 'super_admin' ||
      callerRole === 'hr_manager' ||
      checkRolePermission(rolePermissions, activeRole, 'offboarding', 'create') ||
      isSelf;

    const existingActive = resignations.find(
      (r) => r.employeeId === data.employeeId && r.status !== 'Settled & Exited'
    );
    if (!canSubmit) {
      showToast('error', 'You do not have permission to initiate resignation for this employee.', 'Unauthorized Action');
      return existingActive || {
        ...data,
        id: 'RES-BLOCKED',
        status: 'Submitted',
        toolsCleared: false,
        itAssetsCleared: false,
        financeCleared: false,
      };
    }
    if (existingActive) {
      showToast('warning', `An active separation record (${existingActive.id}) already exists for ${data.employeeName}.`, 'Duplicate Separation Blocked');
      return existingActive;
    }

    const newExit: ResignationExit = {
      ...data,
      id: `RES-${Date.now().toString().slice(-5)}`,
      status: 'Submitted',
      toolsCleared: false,
      itAssetsCleared: false,
      financeCleared: false,
    };
    setResignations((prev) => [newExit, ...prev]);

    const prevStatus = employees.find((e) => e.id === data.employeeId)?.status || 'Active';
    // Sync canonical Employee status to Notice Period
    setEmployees((prev) =>
      prev.map((e) =>
        e.id === data.employeeId && e.status !== 'Exited'
          ? { ...e, status: 'Notice Period' }
          : e
      )
    );

    logTimeAttendanceAudit({
      action: 'RESIGNATION_SUBMITTED',
      employeeId: data.employeeId,
      employeeName: data.employeeName,
      changedBy: actor.actorName,
      previousValue: prevStatus,
      newValue: `Notice Period (LWD: ${data.lastWorkingDay})`,
      reason: `Resignation initiated (${newExit.id}) by ${actor.actorName}. Reason: ${data.reason || 'Employee separation'}`,
    });
    emitHrmsNotification({
      dedupeKey: `resign-sub-${newExit.id}`,
      category: 'Approval',
      title: 'Resignation Submitted',
      message: `${data.employeeName} resignation recorded (${newExit.id}). Last Working Day: ${data.lastWorkingDay}.`,
      recipientRoles: ['super_admin', 'hr_manager', 'finance_manager'],
      targetModule: 'offboarding',
      severity: 'warning',
    });

    showToast('success', `Resignation submitted for ${newExit.employeeName}. Notice tracking initiated.`, 'Resignation Recorded');
    return newExit;
  };

  const updateResignationExit = (id: string, updates: Partial<ResignationExit>) => {
    const callerRole = resolveRbacRoleKey(activeRole);
    const canManageExit =
      callerRole === 'super_admin' ||
      callerRole === 'hr_manager' ||
      callerRole === 'finance_manager' ||
      checkRolePermission(rolePermissions, activeRole, 'offboarding', 'edit') ||
      checkRolePermission(rolePermissions, activeRole, 'full_and_final', 'approve');
    if (!canManageExit) {
      showToast('error', 'Only HR, Finance, or Super Admin can update exit clearance status.', 'Unauthorized Action');
      return;
    }

    const existing = resignations.find((r) => r.id === id);
    if (!existing) return;

    const mergedPreview: ResignationExit = { ...existing, ...updates };
    if (!updates.status) {
      if (mergedPreview.toolsCleared && mergedPreview.itAssetsCleared && mergedPreview.financeCleared) {
        mergedPreview.status = 'Settled & Exited';
      } else if (mergedPreview.toolsCleared || mergedPreview.itAssetsCleared || mergedPreview.financeCleared) {
        mergedPreview.status = 'Clearance In Progress';
      }
    }

    // Block IT asset clearance or final exit settlement while company assets remain unreturned
    const unreturnedAssets = assets.filter(
      (a) => a.assignedEmployeeId === existing.employeeId && a.status === 'Assigned'
    );
    const unreturnedProvisioned = provisioningRecords.filter(
      (p) =>
        p.employeeId === existing.employeeId &&
        (p.provisionedAssets || []).some((pa) => !['Returned', 'Lost', 'Damaged'].includes(pa.status))
    );
    if (
      (updates.itAssetsCleared === true || mergedPreview.status === 'Settled & Exited') &&
      (unreturnedAssets.length > 0 || unreturnedProvisioned.length > 0)
    ) {
      showToast(
        'error',
        `Cannot finalize IT asset clearance or exit for ${existing.employeeName}: ${unreturnedAssets.length} company asset(s) remain unreturned. Return assets in Asset Inventory first.`,
        'Pending Asset Return Blocks Clearance'
      );
      return;
    }

    setResignations((prev) =>
      prev.map((res) => (res.id === id ? mergedPreview : res))
    );

    const actorName = getActorDisplayName();
    logTimeAttendanceAudit({
      action: mergedPreview.status === 'Settled & Exited' ? 'EMPLOYEE_EXITED' : 'EXIT_CLEARANCE_UPDATED',
      employeeId: existing.employeeId,
      employeeName: existing.employeeName,
      changedBy: actorName,
      previousValue: existing.status,
      newValue: mergedPreview.status,
      reason: `Exit clearance updated by ${actorName} (Tools: ${mergedPreview.toolsCleared ? 'Cleared' : 'Pending'}, IT Assets: ${mergedPreview.itAssetsCleared ? 'Cleared' : 'Pending'}, Finance: ${mergedPreview.financeCleared ? 'Cleared' : 'Pending'}).`,
    });

    if (mergedPreview.status === 'Settled & Exited') {
      setEmployees((prev) =>
        prev.map((e) =>
          e.id === existing.employeeId
            ? { ...e, status: 'Exited' }
            : e
        )
      );
      emitHrmsNotification({
        dedupeKey: `emp-exited-${existing.id}`,
        category: 'Approval',
        title: 'Employee Separation Completed',
        message: `${existing.employeeName} cleared all exit departments and transitioned to Exited status.`,
        recipientRoles: ['super_admin', 'hr_manager', 'finance_manager'],
        targetModule: 'offboarding',
        severity: 'info',
      });
    }

    showToast('success', 'Separation clearance status updated.', 'Clearance Saved');
  };

  // Performance & OKR Actions
  const addPerformanceAuditLog = (
    action: string,
    employeeId: string,
    employeeName: string,
    details: string,
    oldValue?: string,
    newValue?: string
  ) => {
    const today = new Date().toISOString().split('T')[0];
    const time = new Date().toLocaleTimeString('en-IN', { hour12: false });
    const actor = getActorInfo();
    const log: PerformanceAuditLog = {
      id: `paudit-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: `${today} ${time}`,
      actorId: actor.actorId,
      user: actor.actorName,
      role: actor.actorRole,
      action,
      entity: 'Performance',
      entityId: employeeId || undefined,
      employeeId,
      employeeName,
      details,
      oldValue,
      newValue,
    };
    setPerformanceAuditLogs((prev) => [log, ...prev]);
  };

  const createPerformanceCycle = (cycleData: Omit<PerformanceCycle, 'id'>): PerformanceCycle => {
    const newCycle: PerformanceCycle = {
      ...cycleData,
      id: `CYCLE-${Date.now().toString().slice(-4)}`,
    };
    setPerformanceCycles((prev) => [newCycle, ...prev]);
    addPerformanceAuditLog('Cycle Created', '', '', `Created performance cycle "${newCycle.name}" (${newCycle.financialYear})`);
    showToast('success', `Performance cycle "${newCycle.name}" created.`, 'Cycle Configured');
    return newCycle;
  };

  const updatePerformanceCycle = (id: string, updates: Partial<PerformanceCycle>) => {
    setPerformanceCycles((prev) => prev.map((c) => (c.id === id ? { ...c, ...updates } : c)));
    addPerformanceAuditLog('Cycle Updated', '', '', `Updated configuration for cycle ${id}`);
    showToast('success', 'Performance cycle settings updated.', 'Cycle Saved');
  };

  const createGoal = (goalData: Omit<EmployeeGoal, 'id' | 'updatedAt' | 'achievementPercentage'>): EmployeeGoal => {
    const today = new Date().toISOString().split('T')[0];
    const achievement = goalData.target > 0 ? Math.round((goalData.currentValue / goalData.target) * 100) : 0;
    const newGoal: EmployeeGoal = {
      ...goalData,
      id: `goal-${Date.now().toString().slice(-4)}-${Math.floor(Math.random() * 1000)}`,
      achievementPercentage: achievement,
      updatedAt: today,
    };
    setEmployeeGoals((prev) => [newGoal, ...prev]);
    addPerformanceAuditLog('Goal Created', newGoal.employeeId, newGoal.employeeName, `Created OKR: "${newGoal.objective}" (Weight: ${newGoal.weight}%)`);
    showToast('success', `Goal "${newGoal.objective.slice(0, 30)}..." assigned.`, 'Goal Created');
    return newGoal;
  };

  const updateGoal = (id: string, updates: Partial<EmployeeGoal>) => {
    const today = new Date().toISOString().split('T')[0];
    setEmployeeGoals((prev) =>
      prev.map((g) => {
        if (g.id !== id) return g;
        const target = updates.target !== undefined ? updates.target : g.target;
        const current = updates.currentValue !== undefined ? updates.currentValue : g.currentValue;
        const achievement = target > 0 ? Math.round((current / target) * 100) : 0;
        return {
          ...g,
          ...updates,
          achievementPercentage: achievement,
          updatedAt: today,
        };
      })
    );
    showToast('success', 'Goal updated successfully.', 'Goal Saved');
  };

  const deleteGoal = (id: string) => {
    const goal = employeeGoals.find((g) => g.id === id);
    setEmployeeGoals((prev) => prev.filter((g) => g.id !== id));
    if (goal) {
      addPerformanceAuditLog('Goal Deleted', goal.employeeId, goal.employeeName, `Deleted OKR: "${goal.objective}"`);
    }
    showToast('info', 'Goal removed from performance cycle.', 'Goal Deleted');
  };

  const updateGoalProgress = (id: string, currentValue: number, comments?: string) => {
    const today = new Date().toISOString().split('T')[0];
    setEmployeeGoals((prev) =>
      prev.map((g) => {
        if (g.id !== id) return g;
        const achievement = g.target > 0 ? Math.round((currentValue / g.target) * 100) : 0;
        const status = achievement >= 100 ? 'Completed' : achievement < 60 ? 'At Risk' : 'In Progress';
        return {
          ...g,
          currentValue,
          achievementPercentage: achievement,
          status,
          employeeComments: comments || g.employeeComments,
          updatedAt: today,
        };
      })
    );
    showToast('success', 'Goal progress updated.', 'Progress Saved');
  };

  const createKPITemplate = (templateData: Omit<KPITemplate, 'id'>): KPITemplate => {
    const newTmpl: KPITemplate = {
      ...templateData,
      id: `kpi-tmpl-${Date.now().toString().slice(-4)}`,
    };
    setKpiTemplates((prev) => [newTmpl, ...prev]);
    showToast('success', `KPI Template "${newTmpl.title}" published.`, 'Template Created');
    return newTmpl;
  };

  const updateKPITemplate = (id: string, updates: Partial<KPITemplate>) => {
    setKpiTemplates((prev) => prev.map((t) => (t.id === id ? { ...t, ...updates } : t)));
    showToast('success', 'KPI template configuration saved.', 'Template Updated');
  };

  const deleteKPITemplate = (id: string) => {
    setKpiTemplates((prev) => prev.filter((t) => t.id !== id));
    showToast('info', 'KPI template removed.', 'Template Deleted');
  };

  const createQuarterlyReview: HRMSContextType['createQuarterlyReview'] = (payload) => {
    const canCreateReview =
      checkRolePermission(rolePermissions, activeRole, 'performance', 'create') ||
      checkRolePermission(rolePermissions, activeRole, 'performance', 'edit') ||
      checkRolePermission(rolePermissions, activeRole, 'performance', 'manage');
    if (!canCreateReview) {
      showToast('error', 'You do not have permission to create quarterly reviews.', 'Access Denied');
      return null;
    }
    const emp = employees.find((e) => e.id === payload.employeeId);
    if (!emp) {
      showToast('error', 'Selected employee was not found in the Employee Master.', 'Employee Not Found');
      return null;
    }
    const cycleId = payload.cycleId || activePerformanceCycleId;
    const duplicate = quarterlyReviews.find(
      (r) =>
        r.employeeId === emp.id &&
        r.cycleId === cycleId &&
        r.quarter.toLowerCase() === payload.quarter.trim().toLowerCase()
    );
    if (duplicate) {
      showToast(
        'error',
        `A quarterly review for ${emp.fullName} in ${payload.quarter} already exists.`,
        'Duplicate Review Blocked'
      );
      return null;
    }

    const actor = getActorInfo();
    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const empGoalsList = employeeGoals.filter((g) => g.employeeId === emp.id);
    const avgOkrScore =
      empGoalsList.length > 0
        ? Number(
            Math.min(
              5,
              Math.max(
                1,
                (empGoalsList.reduce((sum, g) => sum + g.achievementPercentage, 0) /
                  empGoalsList.length /
                  100) *
                  5
              )
            ).toFixed(2)
          )
        : undefined;
    const ratingVal = payload.managerRating ?? 0;
    const ratingLabel =
      ratingVal >= 4.8
        ? 'Outstanding'
        : ratingVal >= 4.0
        ? 'Exceeds Expectations'
        : ratingVal >= 3.0
        ? 'Meets Expectations'
        : ratingVal >= 2.0
        ? 'Needs Improvement'
        : ratingVal > 0
        ? 'Unsatisfactory'
        : undefined;

    const initialStatus: EmployeeQuarterlyReview['status'] =
      payload.status || (ratingVal > 0 ? 'Employee Acknowledgement' : 'Manager Review');

    const newReview: EmployeeQuarterlyReview = {
      id: `qrev-${Date.now().toString().slice(-6)}-${emp.id}`,
      employeeId: emp.id,
      employeeName: emp.fullName,
      employeeCode: emp.employeeCode,
      department: emp.department,
      designation: emp.designation,
      branchId: emp.branchId || emp.branch,
      branchName: emp.branchName,
      reportingManager: payload.reviewerName?.trim() || emp.reportingManager || actor.actorName,
      managerName: payload.reviewerName?.trim() || emp.reportingManager || actor.actorName,
      cycleId,
      quarter: payload.quarter.trim(),
      status: initialStatus,
      okrScore: avgOkrScore,
      kpiScore: ratingVal > 0 ? ratingVal : undefined,
      selfRating: payload.selfRating,
      selfAssessmentComments: payload.goalsSummary?.trim() || undefined,
      managerRating: ratingVal,
      managerRatingBand: ratingLabel,
      ratingLabel,
      weightedFinalScore:
        ratingVal > 0
          ? Number((((avgOkrScore ?? ratingVal) * 0.4) + (ratingVal * 0.6)).toFixed(2))
          : undefined,
      strengths: payload.strengths?.trim() || '',
      areasOfImprovement: payload.areasOfImprovement?.trim() || '',
      keyAchievements: payload.keyAchievements?.trim() || '',
      developmentNeeds: payload.developmentNeeds?.trim() || '',
      promotionRecommendation: 'No Change',
      managerComments: payload.managerComments?.trim() || '',
      managerSubmittedAt: ratingVal > 0 ? nowStr : undefined,
      managerSubmittedBy: ratingVal > 0 ? actor.actorName : undefined,
      hrReviewedAt: initialStatus === 'Completed' ? nowStr : undefined,
      hrReviewedBy: initialStatus === 'Completed' ? actor.actorName : undefined,
    };

    setQuarterlyReviews((prev) => [newReview, ...prev]);
    addPerformanceAuditLog(
      'Quarterly Review Created',
      emp.id,
      emp.fullName,
      `Initiated ${newReview.quarter} review (Status: ${newReview.status}) by ${actor.actorName}.`,
      'None',
      newReview.status
    );
    showToast(
      'success',
      `Quarterly review (${newReview.quarter}) created for ${emp.fullName}.`,
      'Review Created'
    );
    return newReview;
  };

  const submitQuarterlyReview = (
    reviewId: string,
    assessment: {
      managerRating: number;
      strengths: string;
      areasOfImprovement: string;
      keyAchievements: string;
      developmentNeeds: string;
      recommendedTraining?: string;
      promotionRecommendation: EmployeeQuarterlyReview['promotionRecommendation'];
      meritRecommendationPercent?: number;
      managerComments: string;
    }
  ) => {
    const canSubmit =
      checkRolePermission(rolePermissions, activeRole, 'performance', 'edit') ||
      checkRolePermission(rolePermissions, activeRole, 'performance', 'approve') ||
      checkRolePermission(rolePermissions, activeRole, 'performance', 'manage');
    if (!canSubmit) {
      showToast('error', 'You do not have permission to submit manager ratings.', 'Access Denied');
      return;
    }
    const actor = getActorInfo();
    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const ratingLabel =
      assessment.managerRating >= 4.8
        ? 'Outstanding'
        : assessment.managerRating >= 4.0
        ? 'Exceeds Expectations'
        : assessment.managerRating >= 3.0
        ? 'Meets Expectations'
        : assessment.managerRating >= 2.0
        ? 'Needs Improvement'
        : 'Unsatisfactory';

    setQuarterlyReviews((prev) =>
      prev.map((r) => {
        if (r.id !== reviewId) return r;
        const weightedScore = Number((((r.okrScore ?? assessment.managerRating) * 0.4) + ((r.kpiScore ?? assessment.managerRating) * 0.3) + (assessment.managerRating * 0.3)).toFixed(2));
        return {
          ...r,
          ...assessment,
          managerRatingBand: ratingLabel,
          ratingLabel,
          weightedFinalScore: weightedScore,
          status: 'Employee Acknowledgement',
          managerSubmittedAt: nowStr,
          managerSubmittedBy: actor.actorName,
        };
      })
    );

    const targetReview = quarterlyReviews.find((r) => r.id === reviewId);
    if (targetReview) {
      addPerformanceAuditLog(
        'Rating Submitted',
        targetReview.employeeId,
        targetReview.employeeName,
        `Submitted ${targetReview.quarter} rating of ${assessment.managerRating}/5.0 (${ratingLabel}) by ${actor.actorName}.`,
        targetReview.status,
        'Employee Acknowledgement'
      );

      const notif: PerformanceNotification = {
        id: `pnotif-${Date.now()}`,
        recipientId: targetReview.employeeId,
        recipientRole: 'employee',
        notificationType: 'Review Available',
        subject: `${targetReview.quarter} Performance Review Ready for Acknowledgement`,
        message: `Your reviewer (${actor.actorName}) submitted your ${targetReview.quarter} evaluation. Please review ratings, feedback, and provide acknowledgement.`,
        timestamp: nowStr,
        isRead: false,
        relatedEmployeeId: targetReview.employeeId,
        relatedRecordId: reviewId,
      };
      setPerformanceNotifications((prev) => [notif, ...prev]);
    }

    showToast('success', `Review submitted for employee acknowledgement (${ratingLabel}).`, 'Review Submitted');
  };

  const acknowledgeQuarterlyReview = (
    reviewId: string,
    comments: string,
    isDisagreement: boolean = false,
    disagreementNotes?: string
  ) => {
    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 16);
    setQuarterlyReviews((prev) =>
      prev.map((r) => {
        if (r.id !== reviewId) return r;
        return {
          ...r,
          employeeComments: comments,
          employeeAcknowledgedAt: nowStr,
          employeeDisagreement: isDisagreement,
          employeeDisagreed: isDisagreement,
          disagreementNotes: isDisagreement ? disagreementNotes : undefined,
          status: isDisagreement ? 'Employee Disagreement Raised' : 'HR Review',
        };
      })
    );

    const targetReview = quarterlyReviews.find((r) => r.id === reviewId);
    if (targetReview) {
      addPerformanceAuditLog(
        isDisagreement ? 'Disagreement Raised' : 'Employee Acknowledged',
        targetReview.employeeId,
        targetReview.employeeName,
        isDisagreement
          ? `Employee raised dispute: "${disagreementNotes || comments}"`
          : `Employee acknowledged review without dispute.`,
        'Employee Acknowledgement',
        isDisagreement ? 'Employee Disagreement Raised' : 'HR Review'
      );
    }

    showToast(
      isDisagreement ? 'warning' : 'success',
      isDisagreement
        ? 'Formal dispute recorded. Flagged for HR reconciliation.'
        : 'Review acknowledged and forwarded to HR.',
      isDisagreement ? 'Disagreement Logged' : 'Acknowledged'
    );
  };

  const approveQuarterlyReviewByHR = (reviewId: string, hrComments: string) => {
    const canApprove =
      checkRolePermission(rolePermissions, activeRole, 'performance', 'approve') ||
      checkRolePermission(rolePermissions, activeRole, 'performance', 'manage');
    if (!canApprove) {
      showToast('error', 'You do not have permission to approve and lock quarterly reviews.', 'Access Denied');
      return;
    }
    const actor = getActorInfo();
    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 16);
    setQuarterlyReviews((prev) =>
      prev.map((r) => {
        if (r.id !== reviewId) return r;
        return {
          ...r,
          hrComments,
          hrReviewedAt: nowStr,
          hrReviewedBy: actor.actorName,
          status: 'Completed',
        };
      })
    );

    const targetReview = quarterlyReviews.find((r) => r.id === reviewId);
    if (targetReview) {
      addPerformanceAuditLog(
        'Review Completed',
        targetReview.employeeId,
        targetReview.employeeName,
        `${actor.actorName} approved and locked ${targetReview.quarter} review. Comments: "${hrComments}".`,
        'HR Review',
        'Completed'
      );
    }

    showToast('success', 'Quarterly review certified and locked.', 'Review Approved');
  };

  const reopenQuarterlyReview = (reviewId: string, reason: string) => {
    const canApprove =
      checkRolePermission(rolePermissions, activeRole, 'performance', 'approve') ||
      checkRolePermission(rolePermissions, activeRole, 'performance', 'manage');
    if (!canApprove) {
      showToast('error', 'You do not have permission to reopen quarterly reviews.', 'Access Denied');
      return;
    }
    setQuarterlyReviews((prev) =>
      prev.map((r) => {
        if (r.id !== reviewId) return r;
        return {
          ...r,
          status: 'Manager Review',
        };
      })
    );

    const targetReview = quarterlyReviews.find((r) => r.id === reviewId);
    if (targetReview) {
      addPerformanceAuditLog(
        'Rating Reopened',
        targetReview.employeeId,
        targetReview.employeeName,
        `Reopened review for revision. Reason: "${reason}".`,
        'Completed',
        'Manager Review'
      );
    }

    showToast('info', `Review reopened for manager correction.`, 'Review Reopened');
  };

  const createAnnualAppraisal: HRMSContextType['createAnnualAppraisal'] = (payload) => {
    const canCreateAppraisal =
      checkRolePermission(rolePermissions, activeRole, 'performance', 'create') ||
      checkRolePermission(rolePermissions, activeRole, 'performance', 'edit') ||
      checkRolePermission(rolePermissions, activeRole, 'performance', 'manage');
    if (!canCreateAppraisal) {
      showToast('error', 'You do not have permission to create annual appraisals.', 'Access Denied');
      return null;
    }
    const emp = employees.find((e) => e.id === payload.employeeId);
    if (!emp) {
      showToast('error', 'Selected employee was not found in the Employee Master.', 'Employee Not Found');
      return null;
    }
    const cycle = performanceCycles.find((c) => c.id === (payload.cycleId || activePerformanceCycleId));
    const cycleId = cycle?.id || payload.cycleId || activePerformanceCycleId;
    const financialYear = payload.financialYear || cycle?.financialYear || 'FY 2026-27';

    const duplicate = annualAppraisals.find(
      (a) => a.employeeId === emp.id && a.cycleId === cycleId && (a.financialYear || financialYear) === financialYear
    );
    if (duplicate) {
      showToast(
        'error',
        `An annual appraisal for ${emp.fullName} in ${financialYear} already exists.`,
        'Duplicate Appraisal Blocked'
      );
      return null;
    }

    const actor = getActorInfo();
    const today = new Date().toISOString().split('T')[0];

    const empGoalsList = employeeGoals.filter((g) => g.employeeId === emp.id);
    const derivedOkr =
      payload.okrScore ??
      (empGoalsList.length > 0
        ? Number(
            Math.min(
              5,
              Math.max(
                1,
                (empGoalsList.reduce((s, g) => s + g.achievementPercentage, 0) / empGoalsList.length / 100) * 5
              )
            ).toFixed(2)
          )
        : payload.managerScore);

    const empRevs = quarterlyReviews.filter((r) => r.employeeId === emp.id && r.managerRating > 0);
    const derivedKpi =
      payload.kpiScore ??
      (empRevs.length > 0
        ? Number((empRevs.reduce((s, r) => s + r.managerRating, 0) / empRevs.length).toFixed(2))
        : payload.managerScore);

    const emp360 = feedback360Requests.filter((f) => f.employeeId === emp.id && f.status === 'Submitted' && f.overallRating);
    const derived360 =
      payload.feedback360Score ??
      (emp360.length > 0
        ? Number((emp360.reduce((s, f) => s + (f.overallRating || 0), 0) / emp360.length).toFixed(2))
        : payload.managerScore);

    const composite = Number(
      (derivedOkr * 0.4 + derivedKpi * 0.3 + payload.managerScore * 0.2 + derived360 * 0.1).toFixed(2)
    );
    const ratingBand =
      composite >= 4.5
        ? 'Outstanding'
        : composite >= 4.0
        ? 'Exceeds Expectations'
        : composite >= 3.0
        ? 'Meets Expectations'
        : composite >= 2.0
        ? 'Needs Improvement'
        : 'Unsatisfactory';

    const initialStatus: EmployeeAnnualAppraisal['status'] = payload.status || 'HR Review';

    const newAppraisal: EmployeeAnnualAppraisal = {
      id: `appr-${Date.now().toString().slice(-6)}-${emp.id}`,
      employeeId: emp.id,
      employeeName: emp.fullName,
      employeeCode: emp.employeeCode,
      department: emp.department,
      designation: emp.designation,
      branchId: emp.branchId || emp.branch,
      branchName: emp.branchName,
      reportingManager: emp.reportingManager,
      reviewerName: payload.reviewerName?.trim() || actor.actorName,
      cycleId,
      financialYear,
      status: initialStatus,
      okrScore: derivedOkr,
      kpiScore: derivedKpi,
      managerScore: payload.managerScore,
      feedback360Score: derived360,
      okrWeightedScore: Number((derivedOkr * 0.4).toFixed(2)),
      kpiWeightedScore: Number((derivedKpi * 0.3).toFixed(2)),
      managerRatingWeighted: Number((payload.managerScore * 0.2).toFixed(2)),
      finalCompositeScore: composite,
      compositeScore: composite,
      finalRatingLabel: ratingBand,
      ratingBand,
      goalsSummary: payload.goalsSummary?.trim(),
      strengths: payload.strengths?.trim(),
      areasOfImprovement: payload.areasOfImprovement?.trim(),
      managerComments: payload.managerComments?.trim(),
      appraisalSummary: payload.appraisalSummary?.trim() || payload.managerComments?.trim(),
      promotionRecommended: Boolean(payload.promotionRecommended),
      promotionRecommendation: payload.promotionRecommended ? 'Promotion Recommended' : 'No Change',
      proposedDesignation: payload.proposedDesignation?.trim() || undefined,
      meritRecommended: Boolean(payload.meritIncrementPercent && payload.meritIncrementPercent > 0),
      meritIncrementPercent: payload.meritIncrementPercent || 0,
      meritIncreasePercentage: payload.meritIncrementPercent || 0,
      effectiveDate: payload.effectiveDate || today,
      approvedBy: initialStatus === 'Completed' ? actor.actorName : undefined,
      approvedAt: initialStatus === 'Completed' ? today : undefined,
      completedAt: initialStatus === 'Completed' ? today : undefined,
    };

    setAnnualAppraisals((prev) => [newAppraisal, ...prev]);
    addPerformanceAuditLog(
      'Annual Appraisal Created',
      emp.id,
      emp.fullName,
      `Created ${financialYear} Annual Appraisal (Composite: ${composite}/5.0 · ${ratingBand}) by ${actor.actorName}.`,
      'None',
      newAppraisal.status
    );
    showToast(
      'success',
      `Annual appraisal (${financialYear}) created for ${emp.fullName}.`,
      'Appraisal Created'
    );
    return newAppraisal;
  };

  const finalizeAnnualAppraisal = (appraisalId: string, updates: Partial<EmployeeAnnualAppraisal>) => {
    const canApprove =
      checkRolePermission(rolePermissions, activeRole, 'performance', 'approve') ||
      checkRolePermission(rolePermissions, activeRole, 'performance', 'manage');
    if (!canApprove) {
      showToast('error', 'You do not have permission to finalize annual appraisals.', 'Access Denied');
      return;
    }
    const actor = getActorInfo();
    const today = new Date().toISOString().split('T')[0];
    const target = annualAppraisals.find((a) => a.id === appraisalId);
    setAnnualAppraisals((prev) =>
      prev.map((a) => {
        if (a.id !== appraisalId) return a;
        return {
          ...a,
          ...updates,
          status: 'Completed',
          approvedBy: actor.actorName,
          approvedAt: today,
          completedAt: today,
        };
      })
    );
    if (target) {
      addPerformanceAuditLog(
        'Annual Appraisal Finalized',
        target.employeeId,
        target.employeeName,
        `Finalized & certified annual appraisal (${target.financialYear || target.cycleId}) by ${actor.actorName}.`,
        target.status,
        'Completed'
      );
    }
    showToast('success', 'Annual appraisal finalized and locked.', 'Appraisal Certified');
  };

  const create360Request = (requestData: Omit<Feedback360Request, 'id'>): Feedback360Request => {
    const newReq: Feedback360Request = {
      ...requestData,
      id: `fb-${Date.now().toString().slice(-4)}`,
    };
    setFeedback360Requests((prev) => [newReq, ...prev]);
    showToast('success', `360° feedback requested from ${newReq.reviewerName}.`, 'Feedback Requested');
    return newReq;
  };

  const submit360Feedback = (
    requestId: string,
    submission: {
      ratings: Feedback360Request['ratings'];
      overallRating: number;
      strengths?: string;
      areasToDevelop?: string;
    }
  ) => {
    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 16);
    setFeedback360Requests((prev) =>
      prev.map((req) => {
        if (req.id !== requestId) return req;
        return {
          ...req,
          ...submission,
          status: 'Submitted',
          submittedAt: nowStr,
        };
      })
    );
    showToast('success', '360° feedback questionnaire submitted.', 'Feedback Recorded');
  };

  const createPIP = (pipData: Omit<PerformancePIP, 'id'>): PerformancePIP => {
    const newPip: PerformancePIP = {
      ...pipData,
      id: `pip-${Date.now().toString().slice(-4)}`,
    };
    setPerformancePIPs((prev) => [newPip, ...prev]);
    addPerformanceAuditLog('PIP Created', newPip.employeeId, newPip.employeeName, `Initiated PIP: "${newPip.reason.slice(0, 40)}..."`);
    showToast('warning', `Performance Improvement Plan created for ${newPip.employeeName}.`, 'PIP Initiated');
    return newPip;
  };

  const updatePIP = (id: string, updates: Partial<PerformancePIP>) => {
    setPerformancePIPs((prev) => prev.map((p) => (p.id === id ? { ...p, ...updates } : p)));
    showToast('success', 'PIP milestone and review notes updated.', 'PIP Saved');
  };

  const closePIP = (id: string, status: PerformancePIP['status'], finalNotes: string) => {
    const today = new Date().toISOString().split('T')[0];
    setPerformancePIPs((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        return {
          ...p,
          status,
          finalReviewNotes: finalNotes,
          closedAt: today,
        };
      })
    );
    showToast('info', `PIP case closed with outcome: ${status}.`, 'PIP Closed');
  };

  const submitPromotionRecommendation = (
    promoData: Omit<PromotionRecommendation, 'id' | 'createdAt' | 'letterGenerated'>
  ): PromotionRecommendation => {
    const today = new Date().toISOString().split('T')[0];
    const newPromo: PromotionRecommendation = {
      ...promoData,
      id: `promo-${Date.now().toString().slice(-4)}`,
      createdAt: today,
      letterGenerated: false,
    };
    setPromotionRecommendations((prev) => [newPromo, ...prev]);
    addPerformanceAuditLog(
      'Promotion Recommended',
      newPromo.employeeId,
      newPromo.employeeName,
      `Recommended for promotion to ${newPromo.proposedDesignation} with ${newPromo.meritPercentage}% increment.`
    );
    showToast('success', `Promotion recommended for ${newPromo.employeeName}.`, 'Promotion Initiated');
    return newPromo;
  };

  const applyApprovedPromotionToMaster = (promo: PromotionRecommendation, actorName: string): { revisionId?: string; appliedNow: boolean } => {
    const emp = employees.find((e) => e.id === promo.employeeId);
    if (!emp) return { appliedNow: false };

    const todayStr = new Date().toISOString().split('T')[0];
    const effectiveDate = promo.effectiveDate || todayStr;
    const isEffectiveNow = effectiveDate <= todayStr;

    const currentAnnualCtc = promo.currentCTC || emp.annualCtc || emp.grossSalary * 12;
    const proposedAnnualCtc = promo.proposedCTC || currentAnnualCtc;
    const ctcChanged = proposedAnnualCtc !== currentAnnualCtc && proposedAnnualCtc > 0;

    // Derive updated monthly salary components preserving statutory PF applicability
    const nextMonthlyGross = Math.round(proposedAnnualCtc / 12);
    const nextBasic = Math.round(nextMonthlyGross * 0.5);
    const nextHra = Math.round(nextMonthlyGross * 0.25);
    const nextConveyance = Math.min(3000, Math.round(nextMonthlyGross * 0.08));
    const nextSpecial = Math.max(0, nextMonthlyGross - nextBasic - nextHra - nextConveyance);

    let createdRevisionId: string | undefined = promo.salaryRevisionId;

    // Create effective-dated SalaryRevision whenever compensation changes (never mutates historical payroll)
    if (ctcChanged && !createdRevisionId) {
      const prevAnnualCtc = emp.annualCtc || emp.grossSalary * 12;
      const prevMonthlyCtc = emp.monthlyCtc || emp.grossSalary;
      const incAmt = Math.max(0, proposedAnnualCtc - prevAnnualCtc);
      const incPct = prevAnnualCtc > 0 ? Number(((incAmt / prevAnnualCtc) * 100).toFixed(2)) : promo.meritPercentage;
      const revision = addSalaryRevision({
        employeeId: emp.id,
        employeeName: emp.fullName,
        employeeCode: emp.employeeCode,
        department: promo.proposedDepartment?.trim() || emp.department,
        branch: (emp.branchId || emp.branch) as BranchLocation,
        revisionType: 'Promotion',
        previousDesignation: emp.designation,
        newDesignation: promo.proposedDesignation.trim() || emp.designation,
        previousCtc: prevAnnualCtc,
        newCtc: proposedAnnualCtc,
        previousMonthlySalary: emp.grossSalary,
        newMonthlySalary: nextMonthlyGross,
        incrementAmount: incAmt,
        incrementPercentage: incPct,
        effectiveFrom: effectiveDate,
        reason: `Promotion from ${promo.currentDesignation} to ${promo.proposedDesignation} (${promo.meritPercentage}% merit increase)`,
        remarks: `Approved via Performance Promotion Workflow (${promo.id}) by ${actorName}. Effective ${effectiveDate}.`,
        approvedBy: actorName,
        approvalDate: todayStr,
        status: 'Approved',
        createdBy: actorName,
        previousStructure: {
          annualCtc: prevAnnualCtc,
          monthlyCtc: prevMonthlyCtc,
          basicSalary: emp.basicSalary,
          hra: emp.hra,
          conveyanceAllowance: emp.conveyanceAllowance,
          medicalAllowance: emp.medicalAllowance || 0,
          specialAllowance: emp.specialAllowance,
          otherComponents: 0,
          grossSalary: emp.grossSalary,
          designation: emp.designation,
        },
        newStructure: {
          annualCtc: proposedAnnualCtc,
          monthlyCtc: nextMonthlyGross,
          basicSalary: nextBasic,
          hra: nextHra,
          conveyanceAllowance: nextConveyance,
          medicalAllowance: emp.medicalAllowance || 0,
          specialAllowance: nextSpecial,
          otherComponents: 0,
          grossSalary: nextMonthlyGross,
          designation: promo.proposedDesignation.trim() || emp.designation,
        },
      });
      if (revision) {
        createdRevisionId = revision.id;
      }
    }

    // Only mutate live Employee Master immediately if effectiveDate <= today;
    // future-dated promotions keep current role/salary active until effectiveDate.
    if (isEffectiveNow) {
      const nextBranchMeta = promo.proposedBranch
        ? getBranchById(promo.proposedBranch) || getBranchById(resolveBranchIdFromName(promo.proposedBranch))
        : undefined;
      const nextBranchId = (nextBranchMeta?.id || emp.branchId || emp.branch) as BranchLocation;
      const nextBranchName = nextBranchMeta?.name || emp.branchName;
      const nextDeptName = promo.proposedDepartment?.trim() || emp.department;
      const nextDesigName = promo.proposedDesignation.trim() || emp.designation;
      const nextDeptMaster = resolveDepartmentByIdOrName(nextDeptName, departmentMaster);
      const nextDesigMaster = resolveDesignationByIdOrName(nextDesigName, designationMaster);
      const nextMgr = promo.proposedReportingManager
        ? employees.find(
            (e) =>
              e.id === promo.proposedReportingManager ||
              e.fullName.toLowerCase() === promo.proposedReportingManager!.toLowerCase()
          )
        : undefined;

      setEmployees((prev) =>
        prev.map((e) => {
          if (e.id !== emp.id) return e;
          return {
            ...e,
            designation: nextDesigName,
            designationId: nextDesigMaster?.id || e.designationId,
            department: nextDeptName,
            departmentId: nextDeptMaster?.id || e.departmentId,
            branch: nextBranchId,
            branchId: nextBranchId,
            branchName: nextBranchName,
            reportingManager: nextMgr?.fullName || promo.proposedReportingManager || e.reportingManager,
            reportingManagerId: nextMgr?.id || e.reportingManagerId,
            hrmsRole: (promo.proposedRole as UserRole | undefined) || e.hrmsRole,
            ...(ctcChanged
              ? {
                  basicSalary: nextBasic,
                  hra: nextHra,
                  conveyanceAllowance: nextConveyance,
                  specialAllowance: nextSpecial,
                  grossSalary: nextMonthlyGross,
                  annualCtc: proposedAnnualCtc,
                }
              : {}),
          };
        })
      );

      setEmployeeMappings((prev) => {
        const existingMap = prev[emp.id];
        if (!existingMap) return prev;
        return {
          ...prev,
          [emp.id]: {
            ...existingMap,
            branchId: nextBranchId,
            payrollBranchId: nextBranchId,
            departmentId: nextDeptMaster?.id || existingMap.departmentId,
            designationId: nextDesigMaster?.id || existingMap.designationId,
            reportingManagerId: nextMgr?.id || existingMap.reportingManagerId,
            updatedAt: todayStr,
            updatedBy: actorName,
          },
        };
      });

      logTimeAttendanceAudit({
        action: 'PROMOTION_APPLIED_TO_MASTER',
        employeeId: emp.id,
        employeeName: emp.fullName,
        changedBy: actorName,
        effectiveDate,
        previousValue: `${emp.designation} · ₹${currentAnnualCtc.toLocaleString('en-IN')}`,
        newValue: `${nextDesigName} · ₹${proposedAnnualCtc.toLocaleString('en-IN')}`,
        reason: `Final promotion approval (${promo.id}) applied to Employee Master`,
      });
    }

    return { revisionId: createdRevisionId, appliedNow: isEffectiveNow };
  };

  // Automatically promote any future-dated Approved promotion once its effectiveDate arrives
  useEffect(() => {
    const todayStr = new Date().toISOString().split('T')[0];
    const duePromos = promotionRecommendations.filter(
      (p) => p.status === 'Approved' && !p.appliedToMasterAt && p.effectiveDate && p.effectiveDate <= todayStr
    );
    if (duePromos.length === 0) return;
    const actor = getActorDisplayName();
    duePromos.forEach((promo) => {
      const { revisionId, appliedNow } = applyApprovedPromotionToMaster(promo, actor);
      if (appliedNow) {
        setPromotionRecommendations((prev) =>
          prev.map((item) =>
            item.id === promo.id
              ? {
                  ...item,
                  status: 'Effective',
                  salaryRevisionId: revisionId || item.salaryRevisionId,
                  appliedToMasterAt: todayStr,
                }
              : item
          )
        );
      }
    });
  }, [promotionRecommendations]);

  const advancePromotionTier = (
    promoId: string,
    tierNum: number,
    action: 'approved' | 'rejected',
    comments?: string
  ) => {
    const canApprove =
      checkRolePermission(rolePermissions, activeRole, 'performance', 'approve') ||
      checkRolePermission(rolePermissions, activeRole, 'performance', 'manage');
    if (!canApprove) {
      showToast('error', 'You do not have permission to approve or reject promotion tiers.', 'Access Denied');
      return;
    }

    const targetPromo = promotionRecommendations.find((p) => p.id === promoId);
    if (!targetPromo) return;

    const actor = getActorInfo();
    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const todayStr = new Date().toISOString().split('T')[0];

    const updatedChain = targetPromo.approvalChain.map((tier) => {
      if (tier.tier === tierNum) {
        return {
          ...tier,
          approverName: actor.actorName,
          decision: action,
          date: nowStr,
          comments: comments || tier.comments,
        };
      }
      return tier;
    });

    let newStatus = targetPromo.status;
    let appliedRevisionId = targetPromo.salaryRevisionId;
    let appliedToMasterAt = targetPromo.appliedToMasterAt;

    if (action === 'rejected') {
      newStatus = 'Rejected';
    } else {
      const allApproved = updatedChain.every((t) => t.decision === 'approved');
      if (allApproved) {
        const result = applyApprovedPromotionToMaster(targetPromo, actor.actorName);
        appliedRevisionId = result.revisionId || appliedRevisionId;
        if (result.appliedNow) {
          newStatus = 'Effective';
          appliedToMasterAt = todayStr;
        } else {
          newStatus = 'Approved';
        }
      } else if (tierNum === 1) {
        newStatus = 'Department Approval';
      } else if (tierNum === 2) {
        newStatus = 'HR Approval';
      } else if (tierNum === 3) {
        newStatus = 'Management Approval';
      }
    }

    setPromotionRecommendations((prev) =>
      prev.map((promo) =>
        promo.id === promoId
          ? {
              ...promo,
              approvalChain: updatedChain,
              status: newStatus,
              salaryRevisionId: appliedRevisionId,
              appliedToMasterAt,
            }
          : promo
      )
    );

    addPerformanceAuditLog(
      `Promotion Tier ${tierNum} ${action === 'approved' ? 'Approved' : 'Rejected'}`,
      targetPromo.employeeId,
      targetPromo.employeeName,
      `${actor.actorName} ${action} Tier ${tierNum} for ${targetPromo.proposedDesignation} (Status: ${newStatus}).`,
      targetPromo.status,
      newStatus
    );

    showToast(
      action === 'approved' ? 'success' : 'error',
      newStatus === 'Effective'
        ? `Promotion approved and applied to ${targetPromo.employeeName}'s Employee Master (${targetPromo.proposedDesignation}).`
        : newStatus === 'Approved'
        ? `Promotion approved for ${targetPromo.employeeName}. Effective-dated salary revision scheduled for ${targetPromo.effectiveDate}.`
        : `Tier ${tierNum} ${action.toUpperCase()} for promotion recommendation.`,
      'Approval Recorded'
    );
  };

  const markPerformanceNotificationRead = (notifId: string) => {
    setPerformanceNotifications((prev) =>
      prev.map((n) => (n.id === notifId ? { ...n, isRead: true } : n))
    );
  };

  // Field Operations & Projects/Lab Additional Interconnected Handlers
  const createProject: HRMSContextType['createProject'] = (projData) => {
    const newProj: ProjectRecord = {
      ...projData,
      id: `PRJ-2026-${String(projects.length + 10).padStart(2, '0')}`,
      progressPercentage: 0,
      createdAt: new Date().toISOString().split('T')[0],
    };
    setProjects((prev) => [newProj, ...prev]);
    logWorkActivity({
      employeeId: newProj.managerId,
      eventType: 'Project Updated',
      title: `Project Created: ${newProj.name}`,
      details: `${newProj.code} created for client ${newProj.client}.`,
      projectId: newProj.id,
    });
    recordFieldOpsAudit({
      module: 'Projects',
      action: 'Project Created',
      entityId: newProj.id,
      entityName: newProj.name,
      previousValue: 'None',
      newValue: `${newProj.code} (${newProj.status})`,
      reason: 'New enterprise project created',
    });
    showToast('success', `Project "${newProj.name}" created.`, 'Project Saved');
    return newProj;
  };

  const updateProject: HRMSContextType['updateProject'] = (id, updates) => {
    const existing = projects.find((p) => p.id === id);
    if (!existing) return;
    setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, ...updates } : p)));
    logWorkActivity({
      employeeId: updates.managerId || existing.managerId,
      eventType: 'Project Updated',
      title: `Project Updated: ${updates.name || existing.name}`,
      details: `Updated fields (${Object.keys(updates).join(', ')}) on ${existing.code}.`,
      projectId: id,
    });
    recordFieldOpsAudit({
      module: 'Projects',
      action: 'Project Updated',
      entityId: id,
      entityName: existing.name,
      previousValue: existing.status,
      newValue: updates.status || existing.status,
      reason: `Updated: ${Object.keys(updates).join(', ')}`,
    });
    showToast('success', `Project ${existing.code} updated.`, 'Project Updated');
  };

  const addProjectMilestone: HRMSContextType['addProjectMilestone'] = (projectId, milestoneData) => {
    const newMs: ProjectMilestone = {
      ...milestoneData,
      id: `MS-${Date.now()}`,
    };
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== projectId) return p;
        const updated = { ...p, milestones: [...(p.milestones || []), newMs] };
        return { ...updated, progressPercentage: computeProjectProgress(updated, tasks) };
      })
    );
    showToast('success', `Milestone "${newMs.name}" added.`, 'Milestone Saved');
  };

  const updateProjectMilestone: HRMSContextType['updateProjectMilestone'] = (projectId, milestoneId, updates) => {
    setProjects((prev) =>
      prev.map((p) => {
        if (p.id !== projectId) return p;
        const updatedMilestones = p.milestones.map((m) =>
          m.id === milestoneId
            ? {
                ...m,
                ...updates,
                completionPercentage:
                  updates.status === 'Completed' ? 100 : updates.completionPercentage ?? m.completionPercentage,
              }
            : m
        );
        const updated = { ...p, milestones: updatedMilestones };
        return { ...updated, progressPercentage: computeProjectProgress(updated, tasks) };
      })
    );
    showToast('success', 'Milestone progress updated and synced to project completion.', 'Milestone Updated');
  };

  const addProjectDocument: HRMSContextType['addProjectDocument'] = (docData) => {
    const newDoc: ProjectDocumentItem = {
      ...docData,
      id: `PDOC-${Date.now()}`,
      uploadedAt: new Date().toISOString().split('T')[0],
    };
    setProjectDocuments((prev) => [newDoc, ...prev]);
    recordFieldOpsAudit({
      module: 'Projects',
      action: 'Document Attached',
      entityId: newDoc.id,
      entityName: newDoc.title,
      previousValue: 'None',
      newValue: `${newDoc.category}: ${newDoc.fileName}`,
      reason: `Linked to project ${docData.projectId}`,
    });
    showToast('success', `Document "${newDoc.title}" attached.`, 'Document Saved');
    return newDoc;
  };

  const createTask: HRMSContextType['createTask'] = (taskData) => {
    const newTask: ProjectTask = {
      ...taskData,
      id: `TSK-${100 + tasks.length + 1}`,
    };
    const updatedTasks = [newTask, ...tasks];
    setTasks(updatedTasks);
    recalculateProjectProgressByTasks(updatedTasks, newTask.projectId);

    logWorkActivity({
      employeeId: newTask.assigneeId,
      eventType: 'Task Updated',
      title: `Task Assigned: ${newTask.title}`,
      details: `Task ${newTask.id} assigned to ${newTask.assigneeName} (${newTask.project}).`,
      projectId: newTask.projectId,
      taskId: newTask.id,
      siteId: newTask.siteId,
    });
    recordFieldOpsAudit({
      module: 'Tasks',
      action: 'Task Created',
      entityId: newTask.id,
      entityName: newTask.title,
      previousValue: 'None',
      newValue: `Assigned to ${newTask.assigneeName} (${newTask.status})`,
      reason: `Project: ${newTask.project}`,
    });
    emitHrmsNotification({
      dedupeKey: `task-assigned-emp:${newTask.id}`,
      category: 'Task',
      title: 'Task Assigned',
      message: `New task "${newTask.title}" (${newTask.project}) has been assigned to you.`,
      recipientUserIds: [newTask.assigneeId],
      excludeRoles: ['super_admin'],
      requiredModule: 'tasks_projects',
      subjectEmployeeId: newTask.assigneeId,
      targetModule: 'tasks_projects',
      severity: 'info',
    });
    emitHrmsNotification({
      dedupeKey: `task-assigned-mgr:${newTask.id}`,
      category: 'Task',
      title: 'Team Task Created',
      message: `Task "${newTask.title}" assigned to ${newTask.assigneeName}.`,
      recipientRoles: ['manager'],
      requiredModule: 'tasks_projects',
      subjectEmployeeId: newTask.assigneeId,
      targetModule: 'tasks_projects',
      severity: 'info',
    });
    showToast('success', `Task ${newTask.id} created and assigned to ${newTask.assigneeName}.`, 'Task Created');
    return newTask;
  };

  const updateTask: HRMSContextType['updateTask'] = (taskId, updates) => {
    const target = tasks.find((t) => t.id === taskId);
    if (!target) return;
    if (updates.status === 'Completed' && target.status !== 'Completed') {
      const depCheck = checkTaskDependenciesMet(target, tasks);
      if (!depCheck.met) {
        showToast(
          'error',
          `Complete prerequisite task(s) first: ${depCheck.blockingTasks.map((b) => b.id).join(', ')}`,
          'Dependency Blocked'
        );
        return;
      }
    }
    const updatedTasks = tasks.map((t) => (t.id === taskId ? { ...t, ...updates } : t));
    setTasks(updatedTasks);
    recalculateProjectProgressByTasks(updatedTasks, updates.projectId || target.projectId);
    showToast('success', `Task ${taskId} updated.`, 'Task Saved');
  };

  const controlTaskTimer: HRMSContextType['controlTaskTimer'] = (taskId, action, breakMinutes = 0) => {
    const target = tasks.find((t) => t.id === taskId);
    if (!target) return;
    const nowTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });

    const updatedTasks: ProjectTask[] = tasks.map((t): ProjectTask => {
      if (t.id !== taskId) return t;
      if (action === 'start') {
        const nextStatus: ProjectTask['status'] = t.status === 'Completed' ? 'Completed' : 'In Progress';
        return {
          ...t,
          status: nextStatus,
          isTimerRunning: true,
          isTimerPaused: false,
          activeTimerStart: nowTime,
        };
      }
      if (action === 'pause') {
        return { ...t, isTimerPaused: true, activePauseStart: nowTime };
      }
      if (action === 'resume') {
        return { ...t, isTimerPaused: false, breakMinutesTotal: (t.breakMinutesTotal || 0) + 10 };
      }
      // stop
      const addedMinutes = 30; // minimum 0.5h logged increment on timer stop for clear time tracking feedback
      const newSession = {
        id: `TMR-${Date.now()}`,
        startTime: t.activeTimerStart || nowTime,
        pauseTime: t.activePauseStart,
        endTime: nowTime,
        durationMinutes: addedMinutes,
        breakMinutes: breakMinutes || t.breakMinutesTotal || 0,
      };
      return {
        ...t,
        isTimerRunning: false,
        isTimerPaused: false,
        activeTimerStart: undefined,
        activePauseStart: undefined,
        loggedHours: Number((t.loggedHours + addedMinutes / 60).toFixed(2)),
        timerSessions: [...(t.timerSessions || []), newSession],
      };
    });

    setTasks(updatedTasks);
    recalculateProjectProgressByTasks(updatedTasks, target.projectId);

    if (action === 'start') {
      logWorkActivity({
        employeeId: target.assigneeId,
        eventType: 'Task Started',
        title: `Task Timer Started: ${target.title}`,
        details: `Started live time tracking for ${target.id} at ${nowTime}.`,
        projectId: target.projectId,
        taskId: target.id,
        siteId: target.siteId,
      });
    } else if (action === 'stop') {
      logWorkActivity({
        employeeId: target.assigneeId,
        eventType: 'Task Updated',
        title: `Task Time Logged: ${target.title}`,
        details: `Stopped timer at ${nowTime}; actual hours updated.`,
        projectId: target.projectId,
        taskId: target.id,
        siteId: target.siteId,
      });
    }
    showToast('info', `Task timer ${action}ed (${nowTime}).`, 'Task Time Tracker');
  };

  const createSite: HRMSContextType['createSite'] = (siteData) => {
    const newSite: SiteLocation = {
      ...siteData,
      id: `SITE-${String(sites.length + 1).padStart(2, '0')}`,
      createdAt: new Date().toISOString().split('T')[0],
    };
    setSites((prev) => [newSite, ...prev]);
    recordFieldOpsAudit({
      module: 'Sites & Visits',
      action: 'Site & Geofence Created',
      entityId: newSite.id,
      entityName: newSite.name,
      previousValue: 'None',
      newValue: `${newSite.geofenceRadiusMeters}m radius (${newSite.lat}, ${newSite.lng})`,
      reason: 'Site master created',
    });
    showToast('success', `Site "${newSite.name}" added with ${newSite.geofenceRadiusMeters}m geofence.`, 'Site Saved');
    return newSite;
  };

  const updateSite: HRMSContextType['updateSite'] = (siteId, updates) => {
    const existing = sites.find((s) => s.id === siteId);
    if (!existing) return;
    setSites((prev) => prev.map((s) => (s.id === siteId ? { ...s, ...updates } : s)));
    recordFieldOpsAudit({
      module: 'Sites & Visits',
      action: 'Geofence Configured',
      entityId: siteId,
      entityName: existing.name,
      previousValue: `${existing.geofenceRadiusMeters}m (${existing.activeGeofence ? 'Active' : 'Inactive'})`,
      newValue: `${updates.geofenceRadiusMeters ?? existing.geofenceRadiusMeters}m (${
        (updates.activeGeofence ?? existing.activeGeofence) ? 'Active' : 'Inactive'
      })`,
      reason: 'Site geofence policy updated',
    });
    showToast('success', `Geofence configuration updated for ${existing.name}.`, 'Geofence Updated');
  };

  const updateGpsPosition: HRMSContextType['updateGpsPosition'] = (employeeId, payload) => {
    const emp = employees.find((e) => e.id === employeeId);
    if (!emp) return;

    const privacy = privacyConfigs[employeeId];
    if (privacy && privacy.offDutyBlocking && emp.status === 'On Leave' && !payload.forceTracking) {
      showToast('warning', `Off-duty / On-Leave privacy guard blocked GPS tracking for ${emp.fullName}.`, 'Privacy Guard');
      return;
    }

    const nowTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    const todayStr = new Date().toISOString().split('T')[0];
    const accuracy = payload.accuracyMeters ?? 10;

    // Check geofence intersections across active sites
    let matchedSite: SiteLocation | null = null;
    for (const site of sites) {
      const check = checkGeofence(payload.lat, payload.lng, site);
      if (check.inside) {
        matchedSite = site;
        break;
      }
    }

    const prevRecord = gpsTelemetry.find((g) => g.employeeId === employeeId);
    const prevSiteId = prevRecord?.geofenceState === 'Inside' ? prevRecord.activeSiteId : undefined;

    if (matchedSite && prevSiteId !== matchedSite.id) {
      const geoEntry: GeofenceEventLog = {
        id: `GEO-${Date.now()}`,
        employeeId,
        employeeName: emp.fullName,
        siteId: matchedSite.id,
        siteName: matchedSite.name,
        visitId: prevRecord?.currentSiteVisitId,
        eventType: 'Employee Arrived at Site',
        entryTime: `${todayStr} ${nowTime}`,
        lat: payload.lat,
        lng: payload.lng,
        accuracyMeters: accuracy,
      };
      setGeofenceEvents((prev) => [geoEntry, ...prev]);
      logWorkActivity({
        employeeId,
        eventType: 'Geofence Entry',
        title: `Employee Arrived at Site: ${matchedSite.name}`,
        details: `Entered ${matchedSite.geofenceRadiusMeters}m geofence (±${accuracy}m GPS accuracy).`,
        siteId: matchedSite.id,
        visitId: prevRecord?.currentSiteVisitId,
      });
      showToast('success', `${emp.fullName}: Employee Arrived at Site (${matchedSite.name})`, 'Geofence Triggered');
    } else if (!matchedSite && prevSiteId) {
      const exitedSite = sites.find((s) => s.id === prevSiteId);
      const geoExit: GeofenceEventLog = {
        id: `GEO-${Date.now()}`,
        employeeId,
        employeeName: emp.fullName,
        siteId: prevSiteId,
        siteName: exitedSite?.name || prevSiteId,
        visitId: prevRecord?.currentSiteVisitId,
        eventType: 'Employee Left Site',
        entryTime: prevRecord?.lastUpdate || `${todayStr} ${nowTime}`,
        exitTime: `${todayStr} ${nowTime}`,
        durationMinutes: 45,
        lat: payload.lat,
        lng: payload.lng,
        accuracyMeters: accuracy,
      };
      setGeofenceEvents((prev) => [geoExit, ...prev]);
      logWorkActivity({
        employeeId,
        eventType: 'Geofence Exit',
        title: `Employee Left Site: ${exitedSite?.name || prevSiteId}`,
        details: `Exited configured site geofence at ${nowTime}.`,
        siteId: prevSiteId,
        visitId: prevRecord?.currentSiteVisitId,
      });
      showToast('info', `${emp.fullName}: Employee Left Site (${exitedSite?.name || prevSiteId})`, 'Geofence Triggered');
    }

    const derivedStatus: GPSTelemetryRecord['status'] =
      payload.status || (matchedSite ? 'On Site' : (payload.speedKmh || 0) > 0 ? 'En Route' : 'Working');

    setGpsTelemetry((prev) => {
      const exists = prev.some((g) => g.employeeId === employeeId);
      const nextNode: GPSTelemetryRecord = {
        employeeId,
        status: derivedStatus,
        lat: payload.lat,
        lng: payload.lng,
        locationName: payload.locationName || matchedSite?.name || `Field (${payload.lat.toFixed(4)}, ${payload.lng.toFixed(4)})`,
        accuracyMeters: accuracy,
        batteryPct: payload.batteryPct ?? prevRecord?.batteryPct ?? 88,
        speedKmh: payload.speedKmh ?? (matchedSite ? 0 : 28),
        lastUpdate: `${todayStr} ${nowTime}`,
        isTrackingActive: true,
        authorizedForField: true,
        currentProjectId: prevRecord?.currentProjectId,
        currentTaskId: prevRecord?.currentTaskId,
        currentSiteVisitId: prevRecord?.currentSiteVisitId,
        checkInStatus: 'Checked In',
        geofenceState: matchedSite ? 'Inside' : 'Outside',
        activeSiteId: matchedSite?.id,
      };
      return exists ? prev.map((g) => (g.employeeId === employeeId ? nextNode : g)) : [nextNode, ...prev];
    });

    // Append point to GPS route history
    setGpsRouteHistory((prev) => {
      const existingRoute = prev.find((r) => r.employeeId === employeeId && r.date === todayStr);
      const newPoint = {
        timestamp: nowTime,
        lat: payload.lat,
        lng: payload.lng,
        label: payload.locationName || matchedSite?.name || 'GPS Breadcrumb',
        speedKmh: payload.speedKmh ?? 0,
        accuracyMeters: accuracy,
        siteId: matchedSite?.id,
      };
      if (existingRoute) {
        const lastPt = existingRoute.points[existingRoute.points.length - 1];
        const segMeters = lastPt ? calculateDistanceMeters(lastPt.lat, lastPt.lng, payload.lat, payload.lng) : 0;
        const addedKm = Number((segMeters / 1000).toFixed(2));
        return prev.map((r) =>
          r.id === existingRoute.id
            ? {
                ...r,
                endLocation: newPoint.label,
                distanceKm: Number((r.distanceKm + addedKm).toFixed(2)),
                travelDurationMinutes: r.travelDurationMinutes + 12,
                stopsCount: r.stopsCount + (matchedSite ? 1 : 0),
                points: [...r.points, newPoint],
              }
            : r
        );
      }
      const createdRoute: GPSRouteHistoryEntry = {
        id: `ROUTE-${Date.now()}`,
        employeeId,
        employeeName: emp.fullName,
        date: todayStr,
        startLocation: newPoint.label,
        endLocation: newPoint.label,
        distanceKm: 0,
        travelDurationMinutes: 0,
        visitDurationMinutes: 0,
        visitIds: prevRecord?.currentSiteVisitId ? [prevRecord.currentSiteVisitId] : [],
        stopsCount: 1,
        avgAccuracyMeters: accuracy,
        points: [newPoint],
      };
      return [createdRoute, ...prev];
    });
  };

  const advanceSiteVisitWorkflow: HRMSContextType['advanceSiteVisitWorkflow'] = (visitId, nextStatus, opts) => {
    const visit = siteVisits.find((v) => v.id === visitId);
    if (!visit) return;

    const nowTime = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    const site = sites.find((s) => s.id === visit.siteId);
    const lat = opts?.lat ?? site?.lat ?? visit.gpsCoords?.lat ?? 12.9716;
    const lng = opts?.lng ?? site?.lng ?? visit.gpsCoords?.lng ?? 77.5946;
    const accuracy = opts?.accuracyMeters ?? 9;
    const distMeters = site ? calculateDistanceMeters(lat, lng, site.lat, site.lng) : 45;
    const insideGeofence = site ? distMeters <= site.geofenceRadiusMeters : true;

    setSiteVisits((prev) =>
      prev.map((v) =>
        v.id === visitId
          ? {
              ...v,
              status: nextStatus,
              gpsCoords: { lat, lng },
              gpsAccuracyMeters: accuracy,
              distanceFromSiteMeters: distMeters,
              geofenceStatus:
                nextStatus === 'Arrived' || nextStatus === 'In Progress' || nextStatus === 'Checked In'
                  ? insideGeofence
                    ? 'Inside Site Radius'
                    : 'Outside Site Radius'
                  : v.geofenceStatus,
              arrivalTime:
                nextStatus === 'Arrived' || nextStatus === 'In Progress' || nextStatus === 'Checked In'
                  ? v.arrivalTime || opts?.arrivalTime || nowTime
                  : v.arrivalTime,
              exitTime: nextStatus === 'Completed' ? opts?.exitTime || nowTime : v.exitTime,
              visitReport:
                nextStatus === 'Completed' && !v.visitReport
                  ? {
                      visitSummary: `Completed ${v.visitType || 'Site Visit'} at ${v.siteName || v.clientName}.`,
                      workPerformed: v.purpose,
                      customerFeedback: 'Pending final remarks',
                      issuesFound: 'None logged',
                      materialsUsed: 'Standard test leads',
                      toolsUsedIds: electricalTools
                        .filter((t) => t.assignedEmployeeId === v.employeeId)
                        .map((t) => t.id),
                      assetsUsedIds: assets
                        .filter((a) => a.assignedEmployeeId === v.employeeId)
                        .map((a) => a.id),
                      photos: [],
                      documents: [],
                      gpsVerified: insideGeofence,
                      startTime: v.arrivalTime || v.departureTime,
                      endTime: nowTime,
                      totalDurationMinutes: 120,
                      nextAction: 'Submit Manager Review',
                      followUpDate: v.visitDate,
                      remarks: '',
                      status: 'Draft',
                    }
                  : v.visitReport,
            }
          : v
      )
    );

    // Connect GPS Telemetry + Task + Activity Monitoring
    const gpsStatus = mapSiteVisitStatusToGPS(nextStatus);
    if (nextStatus === 'En Route' || nextStatus === 'Arrived' || nextStatus === 'In Progress' || nextStatus === 'Completed') {
      updateGpsPosition(visit.employeeId, {
        lat: nextStatus === 'En Route' && site ? site.lat - 0.012 : lat,
        lng: nextStatus === 'En Route' && site ? site.lng - 0.012 : lng,
        locationName:
          nextStatus === 'En Route'
            ? `En Route to ${visit.siteName || visit.clientName}`
            : visit.siteName || visit.clientName,
        status: gpsStatus,
        speedKmh: nextStatus === 'En Route' ? 35 : 0,
        accuracyMeters: accuracy,
        forceTracking: true,
      });

      setGpsTelemetry((prev) =>
        prev.map((g) =>
          g.employeeId === visit.employeeId
            ? {
                ...g,
                currentProjectId: visit.projectId || g.currentProjectId,
                currentTaskId: visit.taskId || g.currentTaskId,
                currentSiteVisitId: visit.id,
              }
            : g
        )
      );
    }

    if ((nextStatus === 'En Route' || nextStatus === 'In Progress') && visit.taskId) {
      const linkedTask = tasks.find((t) => t.id === visit.taskId);
      if (linkedTask && (linkedTask.status === 'Not Started' || linkedTask.status === 'Backlog')) {
        updateTaskStatus(linkedTask.id, 'In Progress');
      }
    }

    logWorkActivity({
      employeeId: visit.employeeId,
      eventType:
        nextStatus === 'Arrived' || nextStatus === 'In Progress'
          ? 'Site Visit Arrived'
          : nextStatus === 'Completed'
          ? 'Site Visit Completed'
          : 'Site Visit Started',
      title: `Site Visit ${nextStatus}: ${visit.siteName || visit.clientName}`,
      details: `${visit.id} updated to ${nextStatus} (±${accuracy}m GPS accuracy, ${distMeters}m from site).`,
      projectId: visit.projectId,
      taskId: visit.taskId,
      siteId: visit.siteId,
      visitId: visit.id,
    });

    recordFieldOpsAudit({
      module: 'Sites & Visits',
      action: 'Site Visit Workflow Updated',
      entityId: visit.id,
      entityName: visit.siteName || visit.clientName,
      previousValue: visit.status,
      newValue: nextStatus,
      reason: `Workflow updated for ${visit.employeeName}`,
    });

    showToast('success', `Site visit ${visit.id} is now "${nextStatus}".`, 'Visit Workflow Updated');
  };

  const confirmSiteVisitOcr: HRMSContextType['confirmSiteVisitOcr'] = (
    visitId,
    extractedData,
    overwriteConfirmedFields
  ) => {
    const visit = siteVisits.find((v) => v.id === visitId);
    if (!visit) return;

    setSiteVisits((prev) =>
      prev.map((v) => {
        if (v.id !== visitId) return v;
        const canOverwrite = overwriteConfirmedFields || !v.ocrConfirmed;
        return {
          ...v,
          ocrConfirmed: true,
          cardExtractedData: extractedData,
          clientName: canOverwrite && extractedData.companyName ? extractedData.companyName : v.clientName,
          clientAddress: canOverwrite && extractedData.address ? extractedData.address : v.clientAddress,
          contactPerson: canOverwrite && extractedData.contactPerson ? extractedData.contactPerson : v.contactPerson,
          contactNumber: canOverwrite && extractedData.phone ? extractedData.phone : v.contactNumber,
        };
      })
    );

    logWorkActivity({
      employeeId: visit.employeeId,
      eventType: 'Card OCR Completed',
      title: `Card OCR Completed: ${extractedData.companyName || visit.clientName}`,
      details: `Confirmed card contact ${extractedData.contactPerson} (${extractedData.phone}) on visit ${visit.id}.`,
      projectId: visit.projectId,
      taskId: visit.taskId,
      siteId: visit.siteId,
      visitId: visit.id,
    });

    recordFieldOpsAudit({
      module: 'Sites & Visits',
      action: 'Card OCR Confirmed',
      entityId: visit.id,
      entityName: visit.clientName,
      previousValue: visit.ocrConfirmed ? 'Previously Confirmed' : 'Unconfirmed',
      newValue: `${extractedData.contactPerson} · ${extractedData.companyName}`,
      reason: 'User verified and confirmed OCR extraction',
    });

    showToast('success', `Card OCR confirmed & synced to ${visit.id}.`, 'Card OCR Confirmed');
  };

  const saveSiteVisitReport: HRMSContextType['saveSiteVisitReport'] = (
    visitId,
    report,
    action,
    reviewRemarks
  ) => {
    const visit = siteVisits.find((v) => v.id === visitId);
    if (!visit) return;
    const now = new Date().toLocaleString();
    const nextReportStatus: SiteVisitReport['status'] =
      action === 'draft'
        ? 'Draft'
        : action === 'submit'
        ? 'Submitted'
        : action === 'approve'
        ? 'Approved'
        : action === 'reject'
        ? 'Rejected'
        : 'Correction Requested';

    const nextReport: SiteVisitReport = {
      ...report,
      status: nextReportStatus,
      submittedAt: action === 'submit' ? now : report.submittedAt,
      reviewerName:
        action === 'approve' || action === 'reject' || action === 'request_correction'
          ? activeRole.replace(/_/g, ' ')
          : report.reviewerName,
      reviewedAt:
        action === 'approve' || action === 'reject' || action === 'request_correction' ? now : report.reviewedAt,
      reviewRemarks: reviewRemarks ?? report.reviewRemarks,
    };

    setSiteVisits((prev) =>
      prev.map((v) =>
        v.id === visitId
          ? {
              ...v,
              visitReport: nextReport,
              status: action === 'approve' ? 'Completed' : v.status,
            }
          : v
      )
    );

    recordFieldOpsAudit({
      module: 'Sites & Visits',
      action: `Visit Report ${nextReportStatus}`,
      entityId: visit.id,
      entityName: visit.siteName || visit.clientName,
      previousValue: visit.visitReport?.status || 'None',
      newValue: nextReportStatus,
      reason: reviewRemarks || report.visitSummary,
    });

    showToast('success', `Visit report for ${visit.id} marked as ${nextReportStatus}.`, 'Visit Report Saved');
  };

  const updateEmployeePrivacyConfig: HRMSContextType['updateEmployeePrivacyConfig'] = (employeeId, updates) => {
    const emp = employees.find((e) => e.id === employeeId);
    const prevCfg = privacyConfigs[employeeId] || {
      employeeId,
      monitoringStatus: 'Work-Hours Active' as const,
      consentStatus: 'Pending' as const,
      offDutyBlocking: true,
      visibleToManagers: true,
    };
    const nextCfg: ActivityPrivacyConfig = {
      ...prevCfg,
      ...updates,
      consentTimestamp:
        updates.consentStatus === 'Acknowledged'
          ? new Date().toLocaleString()
          : prevCfg.consentTimestamp,
    };
    setPrivacyConfigs((prev) => ({ ...prev, [employeeId]: nextCfg }));
    recordFieldOpsAudit({
      module: 'Activity',
      action: 'Privacy & Consent Updated',
      entityId: employeeId,
      entityName: emp?.fullName || employeeId,
      previousValue: `${prevCfg.monitoringStatus} / ${prevCfg.consentStatus}`,
      newValue: `${nextCfg.monitoringStatus} / ${nextCfg.consentStatus}`,
      reason: 'Privacy-conscious monitoring preference updated',
    });
    showToast('success', `Monitoring privacy settings updated for ${emp?.fullName || employeeId}.`, 'Privacy Updated');
  };

  const createElectricalTool: HRMSContextType['createElectricalTool'] = (toolData) => {
    const newTool: ElectricalTool = {
      ...toolData,
      id: `TOOL-${String(electricalTools.length + 1).padStart(3, '0')}`,
    };
    setElectricalTools((prev) => [newTool, ...prev]);
    recordFieldOpsAudit({
      module: 'Tools Lab',
      action: 'Tool Registered',
      entityId: newTool.id,
      entityName: newTool.name,
      previousValue: 'None',
      newValue: `${newTool.assetCode} (${newTool.status})`,
      reason: 'Registered in Electrical Tools Lab',
    });
    showToast('success', `Tool "${newTool.name}" added to lab registry.`, 'Tool Created');
    return newTool;
  };

  const logCalibrationRecord: HRMSContextType['logCalibrationRecord'] = (recordData) => {
    const newRec: CalibrationRecord = {
      ...recordData,
      id: `CAL-${Date.now()}`,
    };
    setCalibrationRecords((prev) => [newRec, ...prev]);
    const tool = electricalTools.find((t) => t.id === recordData.toolId);
    setElectricalTools((prev) =>
      prev.map((t) =>
        t.id === recordData.toolId
          ? {
              ...t,
              calibrationDate: recordData.calibrationDate,
              calibrationExpiry: recordData.nextCalibrationDate,
              calibrationLab: recordData.labName,
              certNumber: recordData.certNumber,
              traceabilityInfo: recordData.traceabilityStandard,
              calibrationStatus: recordData.status,
              status: t.status === 'In Calibration' || t.status === 'Calibration Due' ? 'Available' : t.status,
            }
          : t
      )
    );
    recordFieldOpsAudit({
      module: 'Tools Lab',
      action: 'Calibration Record Logged',
      entityId: recordData.toolId,
      entityName: tool?.name || recordData.toolId,
      previousValue: tool?.calibrationExpiry || 'None',
      newValue: `Valid until ${recordData.nextCalibrationDate} (${recordData.certNumber})`,
      reason: recordData.remarks,
    });
    showToast('success', `Calibration record ${recordData.certNumber} saved.`, 'Calibration Updated');
    return newRec;
  };

  const updateToolMaintenanceStatus: HRMSContextType['updateToolMaintenanceStatus'] = (maintId, status) => {
    const target = toolMaintenanceRecords.find((m) => m.id === maintId);
    const todayStr = new Date().toISOString().split('T')[0];
    setToolMaintenanceRecords((prev) =>
      prev.map((m) =>
        m.id === maintId
          ? { ...m, status, completedDate: status === 'Completed' ? todayStr : m.completedDate }
          : m
      )
    );
    if (target && status === 'Completed') {
      setElectricalTools((prev) =>
        prev.map((t) =>
          t.id === target.toolId
            ? {
                ...t,
                status: 'Available',
                condition: 'Good',
                maintenanceDate: todayStr,
                currentLocation: getBranchNameById(
                  resolveBranchIdFromName(t.currentLocation) || DEFAULT_PRIMARY_BRANCH_ID
                ),
              }
            : t
        )
      );
      recordFieldOpsAudit({
        module: 'Tools Lab',
        action: 'Maintenance Completed',
        entityId: target.toolId,
        entityName: target.toolName,
        previousValue: 'Under Maintenance',
        newValue: 'Available (Good)',
        reason: `Maintenance ${maintId} closed`,
      });
    }
    showToast('success', `Maintenance record updated to ${status}.`, 'Maintenance Updated');
  };

  const assignAsset: HRMSContextType['assignAsset'] = ({
    assetId,
    employeeId,
    department,
    projectId,
    siteId,
    expectedReturnDate,
    condition,
    remarks,
    authorizeCrossBranchTransfer,
    transferReason,
  }) => {
    const asset = assets.find((a) => a.id === assetId);
    if (!asset) return;

    // Strictly block duplicate active assignment to prevent overwriting an existing custodian
    if (
      asset.status === 'Assigned' ||
      (asset.assignedEmployeeId && asset.assignedEmployeeId.trim() !== '')
    ) {
      showToast(
        'error',
        'This asset is already assigned to another employee. Return or release the asset before assigning it again.',
        'Asset Already Assigned'
      );
      return;
    }

    const emp = employees.find((e) => e.id === employeeId);
    const project = projects.find((p) => p.id === projectId);
    const site = sites.find((s) => s.id === siteId);
    const todayStr = new Date().toISOString().split('T')[0];
    const actor = getActorDisplayName();

    const assetBranchId = asset.branchId || resolveBranchIdFromName(asset.currentLocation);
    const empBranchId = emp?.branchId || emp?.branch;

    if (
      emp &&
      assetBranchId &&
      empBranchId &&
      assetBranchId !== empBranchId &&
      !authorizeCrossBranchTransfer
    ) {
      showToast(
        'error',
        `Cannot assign ${asset.assetTag} (${getBranchNameById(assetBranchId)}) to ${emp.fullName} (${getBranchNameById(empBranchId)}) without an authorized Inter-Branch Asset Transfer.`,
        'Inter-Branch Asset Blocked'
      );
      return;
    }

    const nextBranchId = empBranchId || assetBranchId || DEFAULT_PRIMARY_BRANCH_ID;
    const nextBranchName = getBranchNameById(nextBranchId);

    if (assetBranchId && empBranchId && assetBranchId !== empBranchId && authorizeCrossBranchTransfer) {
      logTimeAttendanceAudit({
        action: 'ASSET_BRANCH_CHANGED',
        employeeId: emp?.id || asset.id,
        employeeName: emp?.fullName || asset.name,
        oldBranchId: assetBranchId,
        newBranchId: empBranchId,
        effectiveDate: todayStr,
        changedBy: actor,
        previousValue: `${asset.assetTag}: ${getBranchNameById(assetBranchId)}`,
        newValue: `${asset.assetTag}: ${nextBranchName}`,
        reason: transferReason || remarks || 'Authorized inter-branch asset transfer',
      });
    }

    setAssets((prev) =>
      prev.map((a) =>
        a.id === assetId
          ? {
              ...a,
              status: 'Assigned',
              condition,
              branchId: nextBranchId,
              branchName: nextBranchName,
              assignedEmployeeId: emp?.id,
              assignedTo: emp?.fullName,
              assignedDepartment: department || emp?.department,
              assignedProjectId: project?.id,
              assignedProjectName: project?.name,
              assignedSiteId: site?.id,
              assignedSiteName: site?.name,
              currentLocation: site?.name || emp?.branchName || nextBranchName,
              assignedDate: todayStr,
              expectedReturnDate,
            }
          : a
      )
    );

    const hist: AssetAssignmentHistory = {
      id: `AAH-${Date.now()}`,
      assetId: asset.id,
      assetName: asset.name,
      employeeId: emp?.id,
      employeeName: emp?.fullName,
      department: department || emp?.department,
      projectId: project?.id,
      projectName: project?.name,
      siteId: site?.id,
      siteName: site?.name,
      assignedDate: todayStr,
      assignedBy: actor,
      expectedReturnDate,
      condition,
      remarks,
    };
    setAssetAssignmentHistory((prev) => [hist, ...prev]);

    if (emp) {
      logWorkActivity({
        employeeId: emp.id,
        eventType: 'Asset Assigned',
        title: `Asset Assigned: ${asset.assetTag}`,
        details: `${asset.name} assigned to ${emp.fullName}${project ? ` (${project.name})` : ''}.`,
        projectId: project?.id,
        siteId: site?.id,
        assetId: asset.id,
      });
      logEmployeeAssetMappingChange(
        emp.id,
        'Asset Assigned',
        'Available Store',
        `${asset.name} (${asset.assetTag})`,
        remarks || 'Asset assigned to employee'
      );
    }

    recordFieldOpsAudit({
      module: 'Assets',
      action: 'Asset Assigned',
      entityId: asset.id,
      entityName: asset.name,
      previousValue: asset.status,
      newValue: `${emp?.fullName || department || 'Assigned'}${project ? ` · ${project.code}` : ''}`,
      reason: remarks || 'Asset assignment updated',
    });

    showToast('success', `${asset.name} assigned successfully.`, 'Asset Assigned');
  };

  const returnAsset: HRMSContextType['returnAsset'] = (assetId, condition, remarks) => {
    const asset = assets.find((a) => a.id === assetId);
    if (!asset) return;
    const todayStr = new Date().toISOString().split('T')[0];
    const nowTime = new Date().toLocaleTimeString('en-IN', { hour12: false });
    const actor = getActorDisplayName();
    const nextStatus: AssetRecord['status'] =
      condition === 'Damaged'
        ? 'Damaged'
        : condition === 'Under Maintenance'
        ? 'Under Maintenance'
        : 'Available';
    const branchIdForReturn =
      asset.branchId ||
      resolveBranchIdFromName(asset.branchName || asset.currentLocation) ||
      DEFAULT_PRIMARY_BRANCH_ID;
    const returnBranchLocation = getBranchNameById(branchIdForReturn);

    // 1. Update Asset Inventory atomically
    setAssets((prev) =>
      prev.map((a) =>
        a.id === assetId
          ? {
              ...a,
              status: nextStatus,
              condition,
              branchId: branchIdForReturn,
              branchName: returnBranchLocation,
              assignedEmployeeId: undefined,
              assignedTo: undefined,
              assignedProjectId: undefined,
              assignedProjectName: undefined,
              assignedSiteId: undefined,
              assignedSiteName: undefined,
              expectedReturnDate: undefined,
              currentLocation: `${returnBranchLocation} Asset Store`,
            }
          : a
      )
    );

    // 2. Close active Asset Assignment History row
    setAssetAssignmentHistory((prev) =>
      prev.map((h) =>
        h.assetId === assetId && !h.returnDate
          ? {
              ...h,
              returnDate: todayStr,
              condition,
              remarks: remarks ? `${remarks} (Returned by ${actor})` : `Returned in ${condition} condition (Processed by ${actor})`,
            }
          : h
      )
    );

    // 3. Synchronize matching Provisioning Record allocation to 'Returned'
    if (asset.assignedEmployeeId) {
      setProvisioningRecords((prev) =>
        prev.map((rec) => {
          if (rec.employeeId !== asset.assignedEmployeeId) return rec;
          let matched = false;
          const nextProvisionedAssets = (rec.provisionedAssets || []).map((pa) => {
            const isMatch =
              pa.assetId === asset.id ||
              (pa.assetCode && asset.assetTag && pa.assetCode === asset.assetTag);
            if (!isMatch || pa.status === 'Returned') return pa;
            matched = true;
            return {
              ...pa,
              status: 'Returned' as ProvisionedAssetStatus,
              returnDetails: {
                returnedAt: todayStr,
                returnedBy: actor,
                returnOutcome: (condition === 'Damaged' ? 'Damaged' : 'Returned') as 'Damaged' | 'Returned',
                returnedCondition: condition as ProvisionedAssetCondition,
                returnRemarks: remarks || `Returned via Asset Inventory in ${condition} condition`,
              },
              updatedAt: todayStr,
              updatedBy: actor,
            };
          });
          if (!matched) return rec;
          const auditEntry: ProvisioningAuditEntry = {
            id: `PAUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
            employeeId: rec.employeeId,
            assetId: asset.id,
            timestamp: `${todayStr} ${nowTime}`,
            action: 'Asset Returned',
            performedBy: actor,
            performedByRole: activeRole.replace(/_/g, ' ').toUpperCase(),
            remarks: `${asset.name} (${asset.assetTag}) returned in ${condition} condition to ${returnBranchLocation}.`,
          };
          return {
            ...rec,
            provisionedAssets: nextProvisionedAssets,
            provisioningAuditLog: [auditEntry, ...(rec.provisioningAuditLog || [])],
          };
        })
      );

      logWorkActivity({
        employeeId: asset.assignedEmployeeId,
        eventType: 'Asset Returned',
        title: `Asset Returned: ${asset.assetTag}`,
        details: `${asset.name} returned in ${condition} condition to ${returnBranchLocation}.`,
        projectId: asset.assignedProjectId,
        siteId: asset.assignedSiteId,
        assetId: asset.id,
      });
      logEmployeeAssetMappingChange(
        asset.assignedEmployeeId,
        'Asset Returned',
        `${asset.name} (${asset.assetTag})`,
        `${nextStatus} (${condition} · ${returnBranchLocation})`,
        remarks || `Asset returned to ${returnBranchLocation}`
      );
    }

    recordFieldOpsAudit({
      module: 'Assets',
      action: 'Asset Returned',
      entityId: asset.id,
      entityName: asset.name,
      previousValue: asset.assignedTo || asset.status,
      newValue: `${nextStatus} (${condition})`,
      reason: remarks || 'Returned to store',
    });

    showToast('success', `${asset.name} returned (${nextStatus}).`, 'Asset Returned');
  };

  const updateAssetStatus: HRMSContextType['updateAssetStatus'] = (assetId, status, remarks) => {
    const asset = assets.find((a) => a.id === assetId);
    if (!asset) return;
    setAssets((prev) => prev.map((a) => (a.id === assetId ? { ...a, status } : a)));
    recordFieldOpsAudit({
      module: 'Assets',
      action: 'Asset Status Updated',
      entityId: asset.id,
      entityName: asset.name,
      previousValue: asset.status,
      newValue: status,
      reason: remarks || 'Asset lifecycle status updated',
    });
    showToast('info', `Asset ${asset.assetTag} status updated to ${status}.`, 'Asset Updated');
  };

  const resetToDemoData = () => {
    setEmployees(initialEmployees);
    setAttendance(initialAttendanceRecords);
    setLeaveBalances(initialLeaveBalances);
    setLeaveRequests(initialLeaveRequests);
    setElectricalTools(initialElectricalTools.map((t) => ({ ...t, ...(enrichedToolsOverlay[t.id] || {}) })));
    setToolGatePasses(initialToolGatePasses);
    setSiteVisits([...initialSiteVisits, ...additionalInitialSiteVisits]);
    setStaffMovements(initialStaffMovements);
    setHrDocumentTypes(initialHRDocumentTypes);
    setHrDocuments(initialHRDocuments);
    setPayroll(initialPayrollRecords);
    setSalaryRevisions([]);
    setPayrollAdjustments([]);
    setSalaryPayments([]);
    setAllowanceRules(defaultAllowanceRules);
    setEmployeeExpenses(defaultEmployeeExpenses);
    setEmployeeLoans(defaultEmployeeLoans);
    setCandidates(initialCandidates);
    setTasks([
      ...initialProjectTasks.map((t) => ({ ...t, ...(enrichedTasksOverlay[t.id] || {}) })),
      ...additionalInitialTasks,
    ]);
    setAssets(initialAssets);
    setAnnouncements(initialAnnouncements);
    setLearningPrograms(initialLearningPrograms);
    setOnboardingProgressList(initialOnboardingProgressList);
    setProvisioningRecords(initialProvisioningRecords);
    setProbationRecords(
      mergeSyncProbationRecords([], initialEmployees, initialOnboardingProgressList, initialProvisioningRecords)
    );
    setLmsCourses(initialLMSCourses);
    setLmsTrainers(initialLMSTrainers);
    setLmsTrainingSessions(initialLMSTrainingSessions);
    setLmsQuizResults([]);
    setDocumentCategories(initialDocumentCategories);
    setVaultDocuments(initialVaultDocuments);
    setHelpdeskTickets(initialHelpdeskTickets);
    setResignations(initialResignations);
    setPerformanceCycles(initialPerformanceCycles);
    setActivePerformanceCycleId('CYCLE-2026-27');
    setEmployeeGoals(initialEmployeeGoals);
    setKpiTemplates(initialKPITemplates);
    setQuarterlyReviews(initialQuarterlyReviews);
    setAnnualAppraisals(initialAnnualAppraisals);
    setFeedback360Requests(initial360Requests);
    setPerformancePIPs(initialPIPs);
    setPromotionRecommendations(initialPromotions);
    setPerformanceAuditLogs(initialPerformanceAuditLogs);
    setPerformanceNotifications(initialPerformanceNotifications);
    setShifts(initialShifts);
    setShiftAssignments(initialShiftAssignments);
    setHolidays(initialHolidays);
    setLeavePolicies(initialLeavePolicies);
    setAttendanceCorrections(initialAttendanceCorrections);
    setKioskDevices(initialKioskDevices);
    setTimeAttendanceAudits(initialTimeAttendanceAudits);
    setTimeAttendanceNotifications(initialTimeAttendanceNotifications);
    setProjects(initialProjects);
    setProjectDocuments(initialProjectDocuments);
    setSites(initialSites);
    setGpsTelemetry(initialGpsTelemetry);
    setGpsRouteHistory(initialGpsRouteHistory);
    setGeofenceEvents(initialGeofenceEvents);
    setWorkActivities(initialWorkActivities);
    setPrivacyConfigs(initialPrivacyConfigs);
    setCalibrationRecords(initialCalibrationRecords);
    setToolCustodyHistory(initialToolCustodyHistory);
    setToolMaintenanceRecords(initialToolMaintenanceRecords);
    setAssetAssignmentHistory(initialAssetAssignmentHistory);
    setFieldOpsAudits(initialFieldOpsAudits);
    setDefaultRatePerKmState(12);
    setStatutoryPayrollConfigState(DEFAULT_STATUTORY_CONFIG);
    setEmployeeMappings({});
    setEmployeeMappingHistory([]);
    setEmployeeMappingFocusTarget(null);
    const freshPerms = buildDefaultAllRolesPermissions();
    setRolePermissionsState(freshPerms);
    localStorage.clear();
    savePersistedRolePermissions(freshPerms);
    showToast('success', 'Enterprise data reset to clean master seed.', 'Data Refreshed');
  };

  return (
    <HRMSContext.Provider
      value={{
        activeRole,
        setActiveRole,
        themeMode,
        setThemeMode,
        toggleThemeMode,
        branches,
        addBranch,
        updateBranch,
        activeBranch,
        setActiveBranch,
        activeModule,
        setActiveModule,
        sidebarCollapsed,
        setSidebarCollapsed,
        toggleSidebar,
        expandedSections,
        toggleSection,
        selectedEmployeeForDossier,
        openDossier,
        closeDossier,
        isSelfiePunchOpen,
        setIsSelfiePunchOpen,
        isExportManagerOpen,
        setIsExportManagerOpen,
        commandSearchOpen,
        setCommandSearchOpen,
        notificationsDrawerOpen,
        setNotificationsDrawerOpen,

        employees,
        attendance,
        leaveBalances,
        leaveRequests,
        electricalTools,
        toolGatePasses,
        siteVisits,
        staffMovements,
        hrDocumentTypes,
        hrDocuments,
        hrLetterTemplates,
        payroll,
        payrollRuns,
        companyBankAccounts,
        payrollAuditLogs,
        salaryRevisions,
        payrollAdjustments,
        salaryPayments,
        paymentBatches,
        allowanceRules,
        employeeExpenses,
        employeeLoans,
        candidates,
        tasks,
        assets,
        announcements,
        learningPrograms,
        onboardingProgressList,
        probationRecords,
        provisioningRecords,
        lmsCourses,
        lmsTrainers,
        lmsTrainingSessions,
        documentCategories,
        vaultDocuments,
        celebrations,
        birthdayTemplates,
        birthdayCardHistory,
        birthdayWishes,
        calendarFocusTarget,
        setCalendarFocusTarget,
        createBirthdayTemplate,
        updateBirthdayTemplate,
        deleteBirthdayTemplate,
        setDefaultBirthdayTemplate,
        generateBirthdayCardForEvent,
        addBirthdayWish,
        deleteBirthdayWish,
        companyEvents,
        createCompanyEvent,
        deleteCompanyEvent,
        departmentMaster,
        designationMaster,
        employeeMappings,
        employeeMappingHistory,
        employeeMappingFocusTarget,
        setEmployeeMappingFocusTarget,
        openEmployeeMappingFor,
        saveEmployeeMapping,
        bulkUpdateEmployeeMappings,
        importEmployeeMappingsBatch,
        logEmployeeAssetMappingChange,
        helpdeskTickets,
        resignations,
        defaultRatePerKm,
        setDefaultRatePerKm,
        statutoryPayrollConfig,
        updateStatutoryPayrollConfig,

        toasts,
        showToast,
        dismissToast,

        addEmployee,
        updateEmployee,
        deleteEmployee,
        getActorDisplayName,
        rolePermissions,
        updateRolePermissions,
        resetRolePermissions,
        hasPermission,
        currentDataScope,
        recordPunch,
        performAttendanceAction,
        submitAttendanceCorrection,
        approveAttendanceCorrection,
        rejectAttendanceCorrection,
        adminOverrideAttendance,
        submitLeaveRequest,
        approveLeaveDirect,
        rejectLeaveDirect,
        cancelLeaveRequest,
        updateLeavePolicy,
        advanceWorkflowTier,
        checkoutTool,
        returnTool,
        createToolGatePass,
        addSiteVisit,
        createStaffMovement,
        approveMovementDirect,
        rejectMovementDirect,
        cancelMovement,
        startMovementOut,
        recordGatePassLocationPoint,
        updateGatePassGpsStatus,
        initiateMovementReturn,
        confirmMovementReturnVerification,
        verifyGatePassByAdmin,
        verifyGatePassBySuperAdmin,
        verifyGatePassByHR,
        resolveGatePassVerificationIssue,
        markMovementReturned,
        uploadGatePassProof,
        updateGatePassItems,
        reassignGatePassApprover,
        attendanceRules,
        updateAttendanceRules,
        resetAttendanceRules,
        shifts,
        shiftAssignments,
        holidays,
        leavePolicies,
        attendanceCorrections,
        kioskDevices,
        timeAttendanceAudits,
        timeAttendanceNotifications,
        createShift,
        updateShift,
        assignShift,
        createHoliday,
        updateHoliday,
        deleteHoliday,
        registerKioskDevice,
        toggleKioskDeviceStatus,
        updateKioskDeviceSettings,
        markTimeNotificationRead,
        markAllTimeNotificationsRead,
        addHRDocumentType,
        uploadHRDocument,
        verifyHRDocument,
        generatePayrollForMonth,
        submitPayRunForReview,
        approvePayrollRecord,
        approvePayrollForMonth,
        finalizePayrollForMonth,
        reopenPayrollForMonth,
        addCompanyBankAccount,
        updateCompanyBankAccount,
        toggleCompanyBankAccountStatus,
        logPayrollAudit,
        updateEmployeeBankDetails,
        companySalaryPolicy,
        updateCompanySalaryPolicy,
        saveEmployeeSalaryStructure,
        addSalaryRevision,
        updateSalaryRevisionStatus,
        addPayrollAdjustment,
        updatePayrollAdjustmentStatus,
        deletePayrollAdjustment,
        prepareSalaryPayments,
        approveSalaryPayment,
        markSalaryPaymentProcessing,
        markBatchBankFileGenerated,
        submitPaymentBatchToBank,
        recordSalaryPayment,
        markSalaryPaymentPaid,
        markSalaryPaymentFailed,
        markSalaryPaymentReturned,
        reconcileSalaryPayments,
        retryFailedSalaryPayment,
        updateSalaryPaymentTerminalStatus,
        addAllowanceRule,
        updateAllowanceRule,
        deleteAllowanceRule,
        addEmployeeExpense,
        updateEmployeeExpenseStatus,
        addEmployeeLoan,
        updateEmployeeLoanStatus,
        updateCandidateStage,
        addCandidate,
        updateCandidate,
        updateTaskStatus,
        createAnnouncement,
        acknowledgeAnnouncement,

        createLearningProgram,
        updateLearningProgram,
        deleteLearningProgram,
        duplicateLearningProgram,

        isAuthorizedOnboardingActor,
        autoAssignOnboardingProgram,
        updateOnboardingProgress,
        completeNewJoinerStage,
        saveEmployeeOnboardingDraft,
        completeEmployeeOnboardingStage,
        completeDocumentsStage,
        toggleChecklistItem,
        completeChecklistStage,
        toggleInductionItem,
        completeInductionStage,
        advanceOnboardingStage,
        approveOnboardingByHR,
        syncCompletedOnboardingToProbation,
        confirmProbation,
        extendProbation,
        extendProbationDetailed,
        doNotConfirmProbation,
        updateProbationPeriod,
        updateProbationStatus,
        completeProbationStart,
        completeProbationLms,
        assignProbationTraining,
        updateProbationTrainingProgress,
        updateProbationVideoProgress,
        submitProbationFeedback,
        completeAttendanceEvaluation,
        submitProbationConfirmationForm,
        approveProbationConfirmation,
        acceptProvisioningForProbation,
        rejectProvisioningForProbation,
        ensureProvisioningRecord,
        updateProvisioningRecord,
        toggleProvisioningApplication,
        assignDeviceInProvisioning,
        toggleProvisioningOtherAccess,
        completeEmployeeProvisioning,
        assignEmployeeBranch,
        changeEmployeeRole,
        provisionEmployeeAsset,
        updateProvisionedAsset,
        acknowledgeProvisionedAsset,
        toggleProvisioningChecklistRequired,
        processAssetReturn,
        submitPracticalEvidence,
        evaluatePracticalTask,
        completeContentItem,

        createLMSCourse,
        updateLMSCourse,
        deleteLMSCourse,

        createTrainingSession,
        updateTrainingSession,
        markTrainingAttendance,
        lmsQuizResults,
        recordLmsQuizResult,

        addTrainer,
        updateTrainer,

        uploadVaultDocument,
        verifyVaultDocument,
        rejectVaultDocument,
        removeVaultDocument,
        requestDocumentCorrection,
        addCustomFieldToCategory,
        updateCustomField,
        deleteCustomField,
        addDocumentCategory,
        updateDocumentCategory,
        logDocumentAudit,
        syncExtractedDataToEmployeeProfile,

        addAsset,
        createHelpdeskTicket,
        updateHelpdeskTicket,
        submitResignation,
        updateResignationExit,
        resetToDemoData,

        // Performance & OKR State & Actions
        performanceCycles,
        activePerformanceCycleId,
        setActivePerformanceCycleId,
        employeeGoals,
        kpiTemplates,
        quarterlyReviews,
        annualAppraisals,
        feedback360Requests,
        performancePIPs,
        promotionRecommendations,
        performanceAuditLogs,
        performanceNotifications,

        createPerformanceCycle,
        updatePerformanceCycle,
        createGoal,
        updateGoal,
        deleteGoal,
        updateGoalProgress,
        createKPITemplate,
        updateKPITemplate,
        deleteKPITemplate,
        createQuarterlyReview,
        submitQuarterlyReview,
        acknowledgeQuarterlyReview,
        approveQuarterlyReviewByHR,
        reopenQuarterlyReview,
        createAnnualAppraisal,
        finalizeAnnualAppraisal,
        create360Request,
        submit360Feedback,
        createPIP,
        updatePIP,
        closePIP,
        submitPromotionRecommendation,
        advancePromotionTier,
        markPerformanceNotificationRead,
        addPerformanceAuditLog,

        // Field Operations & Projects/Lab State & Actions
        projects,
        projectDocuments,
        sites,
        gpsTelemetry,
        gpsRouteHistory,
        geofenceEvents,
        workActivities,
        privacyConfigs,
        calibrationRecords,
        toolCustodyHistory,
        toolMaintenanceRecords,
        assetAssignmentHistory,
        fieldOpsAudits,
        createProject,
        updateProject,
        addProjectMilestone,
        updateProjectMilestone,
        addProjectDocument,
        createTask,
        updateTask,
        controlTaskTimer,
        createSite,
        updateSite,
        advanceSiteVisitWorkflow,
        confirmSiteVisitOcr,
        saveSiteVisitReport,
        updateGpsPosition,
        logWorkActivity,
        updateEmployeePrivacyConfig,
        createElectricalTool,
        issueElectricalTool,
        logCalibrationRecord,
        updateToolMaintenanceStatus,
        assignAsset,
        returnAsset,
        updateAssetStatus,
      }}
    >
      {children}
    </HRMSContext.Provider>
  );
};

export const useHRMS = () => {
  const context = useContext(HRMSContext);
  if (!context) {
    throw new Error('useHRMS must be used within an HRMSProvider');
  }
  return context;
};
