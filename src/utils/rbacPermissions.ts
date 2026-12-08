import type { Employee, UserRole } from '../types/hrms.ts';
import type { ProjectRecord } from '../types/fieldOperations.ts';

export type RbacRoleId =
  | 'super_admin'
  | 'hr_manager'
  | 'manager'
  | 'finance_manager'
  | 'employee';

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'delete'
  | 'approve'
  | 'reject'
  | 'export'
  | 'manage';

export type DataScope = 'all' | 'hr_company' | 'team' | 'limited' | 'self';

export type ModulePermissionFlags = Record<PermissionAction, boolean>;

export type RoleModulePermissions = Record<string, ModulePermissionFlags>;

export interface RolePermissionProfile {
  roleId: RbacRoleId;
  label: string;
  shortLabel: string;
  tier: string;
  description: string;
  dataScope: DataScope;
  dataScopeLabel: string;
  modules: RoleModulePermissions;
}

export type AllRolesPermissionState = Record<RbacRoleId, RolePermissionProfile>;

export interface RbacModuleDefinition {
  id: string;
  label: string;
  category: string;
  supportedActions: PermissionAction[];
  scopeHintByRole?: Partial<Record<RbacRoleId, string>>;
}

export const PERMISSION_ACTIONS: { id: PermissionAction; label: string }[] = [
  { id: 'view', label: 'View' },
  { id: 'create', label: 'Create' },
  { id: 'edit', label: 'Edit' },
  { id: 'delete', label: 'Delete' },
  { id: 'approve', label: 'Approve' },
  { id: 'reject', label: 'Reject' },
  { id: 'export', label: 'Export' },
  { id: 'manage', label: 'Manage' },
];

export const RBAC_ROLES: {
  id: RbacRoleId;
  hrmsRole: UserRole;
  label: string;
  shortLabel: string;
  tier: string;
  description: string;
  dataScope: DataScope;
  dataScopeLabel: string;
}[] = [
  {
    id: 'super_admin',
    hrmsRole: 'super_admin',
    label: 'Super Administrator',
    shortLabel: 'Super Admin',
    tier: 'Tier 0 · Root',
    description: 'Full access across all modules, branches, payroll, RBAC, and system settings.',
    dataScope: 'all',
    dataScopeLabel: 'All Company Data',
  },
  {
    id: 'hr_manager',
    hrmsRole: 'hr_admin',
    label: 'HR Manager',
    shortLabel: 'HR Manager',
    tier: 'Tier 3 · HR Control',
    description: 'HR lifecycle, recruitment, onboarding, attendance, leave, training & development, performance & HR reports.',
    dataScope: 'hr_company',
    dataScopeLabel: 'HR Company Scope',
  },
  {
    id: 'manager',
    hrmsRole: 'project_manager',
    label: 'Manager',
    shortLabel: 'Manager',
    tier: 'Tier 2 · Team Lead',
    description: 'Authorized branch operations, team attendance, leave review, performance & branch reports.',
    dataScope: 'team',
    dataScopeLabel: 'Assigned Team Only',
  },
  {
    id: 'finance_manager',
    hrmsRole: 'finance_manager',
    label: 'Finance Manager',
    shortLabel: 'Finance Manager',
    tier: 'Finance · Payroll',
    description: 'Payroll cycles, salary payments, allowances, expenses, loans, travel claims, F&F settlements & finance reports.',
    dataScope: 'limited',
    dataScopeLabel: 'Finance & Limited Employee',
  },
  {
    id: 'employee',
    hrmsRole: 'employee',
    label: 'Employee',
    shortLabel: 'Employee',
    tier: 'Self-Service',
    description: 'Own profile, self attendance, personal leave, own payslips, documents, assigned training & requests.',
    dataScope: 'self',
    dataScopeLabel: 'Own Record Only',
  },
];

export const RBAC_MODULE_DEFINITIONS: RbacModuleDefinition[] = [
  {
    id: 'dashboard',
    label: 'Workspace Dashboard',
    category: 'Workspace',
    supportedActions: ['view', 'export'],
  },
  {
    id: 'employees',
    label: 'Employees Directory',
    category: 'People',
    supportedActions: ['view', 'create', 'edit', 'delete', 'export', 'manage'],
    scopeHintByRole: {
      super_admin: 'All Employees',
      hr_manager: 'Company HR',
      manager: 'Team Only',
      finance_manager: 'Limited View',
      employee: 'No Directory (Own Profile)',
    },
  },
  {
    id: 'employee_mapping',
    label: 'Employee Mapping',
    category: 'People',
    supportedActions: ['view', 'create', 'edit', 'delete', 'export', 'manage'],
    scopeHintByRole: {
      super_admin: 'Full Mapping Control & Bulk Updates',
      hr_manager: 'Manage Org, Shift, Leave & Asset Mappings',
      manager: 'Team Mappings (Read-Only)',
      finance_manager: 'Payroll Mapping Edit Only',
      employee: 'Own Mapping Summary (Read-Only)',
    },
  },
  {
    id: 'employee_reports',
    label: 'Profile / 360° Dossier',
    category: 'People',
    supportedActions: ['view', 'edit', 'export'],
    scopeHintByRole: {
      employee: 'Own Profile (Limited Edit)',
      manager: 'Team Only',
      finance_manager: 'Limited View',
    },
  },
  {
    id: 'third_party_workforce',
    label: 'Third-Party Workforce',
    category: 'People',
    supportedActions: ['view', 'create', 'edit', 'delete', 'approve', 'reject', 'export', 'manage'],
    scopeHintByRole: {
      super_admin: 'All Branches, Vendors, Workers, Contracts, Invoices & Payments',
      hr_manager: 'Manage Vendors, Workers, Deployment, Attendance & Contracts',
      manager: 'Branch-Scoped Workers & Service Verification Only',
      finance_manager: 'Manage Vendor Invoices, Approvals & Vendor Payments',
      employee: 'No Access to Vendor Financial Information',
    },
  },
  {
    id: 'recruitment',
    label: 'Recruitment & ATS',
    category: 'Talent',
    supportedActions: ['view', 'create', 'edit', 'delete', 'approve', 'reject', 'export', 'manage'],
  },
  {
    id: 'onboarding',
    label: 'Onboarding',
    category: 'Talent',
    supportedActions: ['view', 'create', 'edit', 'delete', 'approve', 'manage'],
  },
  {
    id: 'probation',
    label: 'Provisioning / Probation Tracking',
    category: 'Talent',
    supportedActions: ['view', 'edit', 'approve', 'reject', 'manage'],
  },
  {
    id: 'attendance',
    label: 'Attendance & Punches',
    category: 'Time',
    supportedActions: ['view', 'create', 'edit', 'approve', 'reject', 'export', 'manage'],
    scopeHintByRole: {
      manager: 'Team Scope',
      employee: 'My Attendance Only',
    },
  },
  {
    id: 'leave',
    label: 'Leave Management',
    category: 'Time',
    supportedActions: ['view', 'create', 'approve', 'reject', 'manage'],
    scopeHintByRole: {
      manager: 'Team Scope',
      employee: 'My Leave Only',
    },
  },
  {
    id: 'shifts_holidays',
    label: 'Shifts & Holidays',
    category: 'Time',
    supportedActions: ['view', 'create', 'edit', 'delete', 'manage'],
  },
  {
    id: 'kiosk_attendance',
    label: 'Front Desk Kiosk',
    category: 'Time',
    supportedActions: ['view', 'manage'],
  },
  {
    id: 'staff_movement',
    label: 'Staff Movement & Pass',
    category: 'Time',
    supportedActions: ['view', 'create', 'approve', 'reject', 'export', 'manage'],
    scopeHintByRole: {
      super_admin: 'Approve, Reject, Verify Return & Manage All Branches',
      hr_manager: 'Create & Track Gate Passes (Super Admin Approval)',
      manager: 'Create & Track Team Gate Passes (Super Admin Approval)',
      employee: 'My Gate Passes Only',
    },
  },
  {
    id: 'attendance_rules',
    label: 'Rules & Regulations',
    category: 'Time',
    supportedActions: ['view', 'create', 'edit', 'manage'],
    scopeHintByRole: {
      super_admin: 'Full Rule Configuration',
      hr_manager: 'Configure Rules & Policies',
      manager: 'View Policy Rules',
      employee: 'View Policy Rules',
    },
  },
  {
    id: 'performance',
    label: 'Performance & OKRs',
    category: 'Performance',
    supportedActions: ['view', 'create', 'edit', 'approve', 'manage'],
    scopeHintByRole: {
      manager: 'Team Scope',
      employee: 'My Performance Only',
    },
  },
  {
    id: 'training_development',
    label: 'Training & Development',
    category: 'Learning',
    supportedActions: ['view', 'create', 'edit', 'delete', 'manage'],
    scopeHintByRole: {
      super_admin: 'Full LMS & Training Control',
      hr_manager: 'Manage Courses, Assignments & Training Reports',
      manager: 'View Team Training Progress',
      employee: 'Assigned Training Only',
    },
  },
  {
    id: 'lms',
    label: 'LMS Course Portal',
    category: 'Learning',
    supportedActions: ['view', 'create', 'edit', 'delete', 'manage'],
    scopeHintByRole: {
      super_admin: 'Full LMS Control',
      hr_manager: 'Manage LMS Courses, Trainers & Certifications',
    },
  },
  {
    id: 'documents',
    label: 'Documents & HR Letters',
    category: 'Compliance',
    supportedActions: ['view', 'create', 'edit', 'delete', 'export'],
    scopeHintByRole: {
      employee: 'My Documents Only',
    },
  },
  {
    id: 'tasks_projects',
    label: 'Projects & Tasks',
    category: 'Operations',
    supportedActions: ['view', 'create', 'edit', 'delete', 'manage'],
    scopeHintByRole: {
      manager: 'Team / Assigned Projects',
      employee: 'My Tasks Only',
    },
  },
  {
    id: 'activity_monitoring',
    label: 'Activity Monitoring',
    category: 'Field Ops',
    supportedActions: ['view', 'export', 'manage'],
  },
  {
    id: 'site_visits',
    label: 'Site Visits & Card OCR',
    category: 'Field Ops',
    supportedActions: ['view', 'create', 'approve', 'reject', 'export'],
  },
  {
    id: 'live_tracking',
    label: 'Live GPS Telemetry',
    category: 'Field Ops',
    supportedActions: ['view', 'manage'],
  },
  {
    id: 'electrical_tools',
    label: 'Electrical Tools Lab',
    category: 'Lab & Assets',
    supportedActions: ['view', 'create', 'edit', 'approve', 'manage'],
  },
  {
    id: 'assets',
    label: 'Asset Inventory',
    category: 'Lab & Assets',
    supportedActions: ['view', 'create', 'edit', 'delete', 'manage'],
  },
  {
    id: 'payroll',
    label: 'Payroll & Payments',
    category: 'Finance',
    supportedActions: ['view', 'create', 'edit', 'approve', 'export', 'manage'],
    scopeHintByRole: {
      hr_manager: 'Prepare, Review, Approve & View History (Payments by Finance/Admin)',
      employee: 'My Payslips Only',
    },
  },
  {
    id: 'allowances',
    label: 'Staff Allowances',
    category: 'Finance',
    supportedActions: ['view', 'create', 'edit', 'delete'],
  },
  {
    id: 'expenses_loans',
    label: 'Expenses & Loan Advances',
    category: 'Finance',
    supportedActions: ['view', 'create', 'approve', 'reject', 'export'],
  },
  {
    id: 'tour_expenses',
    label: 'Tour Travel Claims',
    category: 'Finance',
    supportedActions: ['view', 'create', 'approve', 'reject', 'export'],
  },
  {
    id: 'full_and_final',
    label: 'Full & Final (F&F)',
    category: 'Finance',
    supportedActions: ['view', 'edit', 'approve', 'export'],
  },
  {
    id: 'announcements',
    label: 'Circulars & Notices',
    category: 'Engagement',
    supportedActions: ['view', 'create', 'edit', 'delete'],
  },
  {
    id: 'celebrations',
    label: 'Celebrations & Gallery',
    category: 'Engagement',
    supportedActions: ['view', 'create', 'edit', 'delete', 'manage'],
  },
  {
    id: 'travel_meetings',
    label: 'Travel & Meetings',
    category: 'Engagement',
    supportedActions: ['view', 'create', 'approve'],
  },
  {
    id: 'helpdesk_grievance',
    label: 'Helpdesk & Grievance',
    category: 'Support',
    supportedActions: ['view', 'create', 'edit', 'manage'],
  },
  {
    id: 'resignation_exit',
    label: 'Resignation & Exit',
    category: 'Support',
    supportedActions: ['view', 'create', 'approve', 'reject', 'manage'],
  },
  {
    id: 'reports',
    label: 'Reports & Analytics',
    category: 'Admin',
    supportedActions: ['view', 'export'],
    scopeHintByRole: {
      manager: 'Team Reports Only',
    },
  },
  {
    id: 'ai_assistant',
    label: 'ZKC HR Copilot',
    category: 'Admin',
    supportedActions: ['view', 'manage'],
  },
  {
    id: 'users',
    label: 'User Management',
    category: 'Admin',
    supportedActions: ['view', 'create', 'edit', 'delete', 'manage'],
  },
  {
    id: 'permissions',
    label: 'Role Permissions (RBAC)',
    category: 'Admin',
    supportedActions: ['view', 'edit', 'manage'],
  },
  {
    id: 'settings',
    label: 'System Settings',
    category: 'Admin',
    supportedActions: ['view', 'edit', 'manage'],
  },
];

const emptyFlags = (): ModulePermissionFlags => ({
  view: false,
  create: false,
  edit: false,
  delete: false,
  approve: false,
  reject: false,
  export: false,
  manage: false,
});

const fullFlagsForSupported = (supported: PermissionAction[]): ModulePermissionFlags => {
  const f = emptyFlags();
  supported.forEach((a) => {
    f[a] = true;
  });
  return f;
};

const withFlags = (partial: Partial<ModulePermissionFlags>): ModulePermissionFlags => ({
  ...emptyFlags(),
  ...partial,
});

export function buildDefaultPermissionsForRole(roleId: RbacRoleId): RolePermissionProfile {
  const meta = RBAC_ROLES.find((r) => r.id === roleId) || RBAC_ROLES[4];
  const modules: RoleModulePermissions = {};

  // Initialize all modules cleanly
  for (const def of RBAC_MODULE_DEFINITIONS) {
    modules[def.id] =
      roleId === 'super_admin' ? fullFlagsForSupported(def.supportedActions) : emptyFlags();
  }

  if (roleId === 'hr_manager') {
    modules.dashboard = withFlags({ view: true, export: true });
    // PEOPLE & TALENT
    modules.employees = withFlags({ view: true, create: true, edit: true, delete: false, export: true });
    modules.employee_mapping = withFlags({ view: true, create: true, edit: true, export: true, manage: true });
    modules.employee_reports = withFlags({ view: true, edit: true, export: true });
    modules.third_party_workforce = withFlags({
      view: true,
      create: true,
      edit: true,
      approve: true,
      export: true,
      manage: true,
    });
    modules.recruitment = withFlags({ view: true, create: true, edit: true, approve: true, reject: true, export: true });
    modules.onboarding = withFlags({ view: true, create: true, edit: true, approve: true });
    modules.probation = withFlags({ view: true, create: true, edit: true, approve: true, reject: true });
    modules.performance = withFlags({ view: true, create: true, edit: true, approve: true });
    modules.training_development = withFlags({ view: true, create: true, edit: true, delete: true, manage: true });
    modules.lms = withFlags({ view: true, create: true, edit: true, delete: true, manage: true });
    modules.documents = withFlags({ view: true, create: true, edit: true, export: true });

    // TIME & ATTENDANCE
    modules.attendance = withFlags({ view: true, create: true, edit: true, approve: true, reject: true, export: true, manage: true });
    modules.leave = withFlags({ view: true, create: true, approve: true, reject: true, manage: true });
    modules.shifts_holidays = withFlags({ view: true, create: true, edit: true, manage: true });
    modules.kiosk_attendance = withFlags({ view: true, manage: true });
    modules.staff_movement = withFlags({ view: true, create: true, approve: false, reject: false, export: true, manage: false });
    modules.attendance_rules = withFlags({ view: true, create: true, edit: true, manage: true });

    // FIELD OPERATIONS
    modules.activity_monitoring = withFlags({ view: true, export: true });
    modules.site_visits = withFlags({ view: true, approve: true, reject: true, export: true });
    modules.live_tracking = withFlags({ view: true });

    // PROJECTS & LAB
    modules.tasks_projects = withFlags({ view: true, create: true, edit: true });
    modules.electrical_tools = withFlags({ view: true, approve: true });
    modules.assets = withFlags({ view: true, create: true, edit: true, manage: true });

    // PAYROLL & FINANCE (HR prepares/reviews/approves; Finance & Super Admin execute disbursement & company bank controls)
    modules.payroll = withFlags({
      view: true,
      create: true,
      edit: true,
      approve: true,
      export: true,
      manage: false,
    });
    modules.allowances = withFlags({ view: true, create: true, edit: true });
    modules.expenses_loans = withFlags({ view: true, create: true, approve: true, reject: true, export: true });
    modules.tour_expenses = withFlags({ view: true, create: true, approve: true, reject: true, export: true });
    modules.full_and_final = withFlags({ view: true, edit: true, approve: true, export: true });

    // ENGAGEMENT
    modules.announcements = withFlags({ view: true, create: true, edit: true, delete: true });
    modules.celebrations = withFlags({ view: true, create: true, edit: true, delete: true, manage: true });
    modules.travel_meetings = withFlags({ view: true, create: true, approve: true });

    // SUPPORT & EXIT
    modules.helpdesk_grievance = withFlags({ view: true, create: true, edit: true, manage: true });
    modules.resignation_exit = withFlags({ view: true, create: true, edit: true, approve: true, reject: true, manage: true });

    // ADMIN & INTELLIGENCE (Reports & HR Copilot only — Settings, RBAC permissions, Users remain strictly Super Admin only)
    modules.reports = withFlags({ view: true, export: true });
    modules.ai_assistant = withFlags({ view: true });
  } else if (roleId === 'manager') {
    modules.dashboard = withFlags({ view: true });
    modules.employees = withFlags({ view: true });
    modules.employee_mapping = withFlags({ view: true }); // Team-scoped read-only visibility
    modules.employee_reports = withFlags({ view: true });
    modules.third_party_workforce = withFlags({ view: true, create: true, edit: true }); // Branch-scoped third-party workers & attendance/checklists
    modules.probation = withFlags({ view: true }); // Team-scoped probation & provisioning visibility
    modules.attendance = withFlags({ view: true, create: true, approve: true, reject: true });
    modules.leave = withFlags({ view: true, create: true, approve: true, reject: true });
    modules.staff_movement = withFlags({ view: true, create: true, approve: false, reject: false, manage: false });
    modules.attendance_rules = withFlags({ view: true });
    modules.performance = withFlags({ view: true, edit: true, approve: true });
    modules.training_development = withFlags({ view: true });
    modules.tasks_projects = withFlags({ view: true, create: true, edit: true, manage: true });
    modules.celebrations = withFlags({ view: true, create: true });
    modules.reports = withFlags({ view: true, export: true });
    // Payroll, RBAC, Settings, Users, Recruitment remain No Access
  } else if (roleId === 'finance_manager') {
    modules.dashboard = withFlags({ view: true, export: true });
    modules.employees = withFlags({ view: true }); // Limited View (no unrestricted employee administration)
    modules.employee_mapping = withFlags({ view: true, edit: true, export: true }); // Payroll mapping edit only
    modules.employee_reports = withFlags({ view: true }); // Limited View
    modules.third_party_workforce = withFlags({
      view: true,
      create: true,
      edit: true,
      approve: true,
      reject: true,
      export: true,
      manage: true,
    });
    modules.attendance_rules = withFlags({ view: true });
    modules.payroll = withFlags({ view: true, create: true, edit: true, approve: true, export: true, manage: true });
    modules.allowances = withFlags({ view: true, create: true, edit: true });
    modules.expenses_loans = withFlags({ view: true, approve: true, reject: true, export: true });
    modules.tour_expenses = withFlags({ view: true, approve: true, reject: true, export: true });
    modules.full_and_final = withFlags({ view: true, edit: true, approve: true, export: true });
    modules.celebrations = withFlags({ view: true, create: true });
    modules.reports = withFlags({ view: true, export: true });
    // Recruitment, Onboarding, Gate Pass Approval, RBAC, Settings, Users remain No Access
  } else if (roleId === 'employee') {
    modules.dashboard = withFlags({ view: true });
    modules.employee_mapping = withFlags({ view: true }); // Own mapping summary only (read-only)
    modules.employee_reports = withFlags({ view: true, edit: true }); // Own profile, limited edit
    modules.probation = withFlags({ view: true }); // Own probation & asset receipt acknowledgement only
    modules.attendance = withFlags({ view: true, create: true }); // Own attendance & punch
    modules.leave = withFlags({ view: true, create: true }); // Own leave & apply
    modules.staff_movement = withFlags({ view: true, create: false }); // Own Gate Passes view, Mark Out & Confirm Return (cannot approve/verify)
    modules.attendance_rules = withFlags({ view: true }); // View-only policy rules
    modules.payroll = withFlags({ view: true }); // Own payslips only
    modules.documents = withFlags({ view: true }); // Own documents only
    modules.training_development = withFlags({ view: true }); // Assigned training only
    modules.performance = withFlags({ view: true }); // Own performance only
    modules.tasks_projects = withFlags({ view: true, edit: true }); // Own tasks view + status
    modules.celebrations = withFlags({ view: true, create: true }); // Company Calendar birthdays + send wishes
    // Full Employees directory, Recruitment, Onboarding, RBAC, Settings, Users, Payroll Admin = No Access
  }

  return {
    roleId,
    label: meta.label,
    shortLabel: meta.shortLabel,
    tier: meta.tier,
    description: meta.description,
    dataScope: meta.dataScope,
    dataScopeLabel: meta.dataScopeLabel,
    modules,
  };
}

export function buildDefaultAllRolesPermissions(): AllRolesPermissionState {
  return {
    super_admin: buildDefaultPermissionsForRole('super_admin'),
    hr_manager: buildDefaultPermissionsForRole('hr_manager'),
    manager: buildDefaultPermissionsForRole('manager'),
    finance_manager: buildDefaultPermissionsForRole('finance_manager'),
    employee: buildDefaultPermissionsForRole('employee'),
  };
}

export const RBAC_STORAGE_KEY = 'zkc_hrms_rbac_permissions_v1';

export function cloneRolePermissions(
  state: AllRolesPermissionState
): AllRolesPermissionState {
  return JSON.parse(JSON.stringify(state)) as AllRolesPermissionState;
}

export function loadPersistedRolePermissions(): AllRolesPermissionState {
  const defaults = buildDefaultAllRolesPermissions();
  try {
    const raw = localStorage.getItem(RBAC_STORAGE_KEY);
    if (!raw) {
      savePersistedRolePermissions(defaults);
      return defaults;
    }
    const parsed = JSON.parse(raw) as Record<string, RolePermissionProfile | undefined>;
    const next = cloneRolePermissions(defaults);

    const needsFiveRolesMigration = !localStorage.getItem('zkc_hrms_rbac_five_roles_v1');
    const needsCelebrationsMigration = !localStorage.getItem('zkc_hrms_rbac_celebrations_migrated_v1');
    const needsBirthdayTemplatesMigration = !localStorage.getItem('zkc_hrms_rbac_birthday_templates_migrated_v1');
    const needsProbationProvMigration = !localStorage.getItem('zkc_hrms_rbac_probation_prov_migrated_v1');
    const needsEmployeeMappingMigration = !localStorage.getItem('zkc_hrms_rbac_employee_mapping_migrated_v1');
    const needsThirdPartyWorkforceMigration = !localStorage.getItem('zkc_hrms_rbac_third_party_workforce_migrated_v1');
    const needsHrPayrollMigration = !localStorage.getItem('zkc_hrms_rbac_hr_payroll_v2');
    const needsHrEnterpriseMigration = !localStorage.getItem('zkc_hrms_rbac_hr_enterprise_v4');
    const needsGatePassSaOnlyMigration = !localStorage.getItem('zkc_hrms_rbac_gatepass_sa_only_v1');

    const anyMigrationNeeded =
      needsFiveRolesMigration ||
      needsCelebrationsMigration ||
      needsBirthdayTemplatesMigration ||
      needsProbationProvMigration ||
      needsEmployeeMappingMigration ||
      needsThirdPartyWorkforceMigration ||
      needsHrPayrollMigration ||
      needsHrEnterpriseMigration ||
      needsGatePassSaOnlyMigration;

    (Object.keys(defaults) as RbacRoleId[]).forEach((roleId) => {
      // Safely migrate legacy persisted 'finance_payroll' key into 'finance_manager'
      const savedRole =
        parsed?.[roleId] ||
        (roleId === 'finance_manager' ? parsed?.finance_payroll : undefined);
      if (!savedRole?.modules) return;
      for (const def of RBAC_MODULE_DEFINITIONS) {
        if (roleId === 'hr_manager' && (needsHrEnterpriseMigration || (needsFiveRolesMigration && (def.id === 'training_development' || def.id === 'lms')))) {
          next[roleId].modules[def.id] = {
            ...defaults.hr_manager.modules[def.id],
          };
          continue;
        }
        const savedMod = savedRole.modules[def.id];
        if (savedMod) {
          if (def.id === 'staff_movement') {
            if (needsGatePassSaOnlyMigration) {
              next[roleId].modules[def.id] = {
                ...defaults[roleId].modules.staff_movement,
              };
            } else if (roleId === 'super_admin') {
              next[roleId].modules[def.id] = {
                ...defaults.super_admin.modules.staff_movement,
              };
            } else if (roleId === 'employee') {
              // Employee can view own Gate Pass, Mark Out, and Confirm Return, but cannot approve/reject/verify
              next[roleId].modules[def.id] = {
                ...next[roleId].modules[def.id],
                ...savedMod,
                view: true,
                create: false,
                approve: false,
                reject: false,
                manage: false,
              };
            } else {
              // HR, Manager, Finance Manager: NEVER approve, reject, or verify Gate Pass return
              next[roleId].modules[def.id] = {
                ...next[roleId].modules[def.id],
                ...savedMod,
                approve: false,
                reject: false,
                manage: false,
              };
            }
          } else if (def.id === 'celebrations' && (needsCelebrationsMigration || needsBirthdayTemplatesMigration)) {
            // Backfill Company Calendar / Celebrations & Birthday Template management permissions once
            next[roleId].modules[def.id] = {
              ...savedMod,
              ...defaults[roleId].modules.celebrations,
            };
          } else if (def.id === 'employee_mapping' && needsEmployeeMappingMigration) {
            next[roleId].modules[def.id] = {
              ...savedMod,
              ...defaults[roleId].modules.employee_mapping,
            };
          } else if (def.id === 'third_party_workforce' && needsThirdPartyWorkforceMigration) {
            next[roleId].modules[def.id] = {
              ...savedMod,
              ...defaults[roleId].modules.third_party_workforce,
            };
          } else if (roleId === 'hr_manager' && def.id === 'payroll' && needsHrPayrollMigration) {
            next[roleId].modules[def.id] = {
              ...defaults.hr_manager.modules.payroll,
            };
          } else if (
            needsProbationProvMigration &&
            ((roleId === 'hr_manager' && (def.id === 'assets' || def.id === 'probation' || def.id === 'resignation_exit')) ||
              ((roleId === 'manager' || roleId === 'employee') && def.id === 'probation'))
          ) {
            next[roleId].modules[def.id] = {
              ...savedMod,
              ...defaults[roleId].modules[def.id],
            };
          } else {
            next[roleId].modules[def.id] = {
              ...next[roleId].modules[def.id],
              ...savedMod,
            };
          }
        }
      }
      // Super Administrator always retains root access to RBAC, Settings, and Gate Pass Approval/Verification
      if (roleId === 'super_admin') {
        next.super_admin.modules.permissions = fullFlagsForSupported(['view', 'edit', 'manage']);
        next.super_admin.modules.settings = fullFlagsForSupported(['view', 'edit', 'manage']);
        next.super_admin.modules.staff_movement = fullFlagsForSupported([
          'view',
          'create',
          'approve',
          'reject',
          'export',
          'manage',
        ]);
      }
    });

    // Persist migrated RBAC state BEFORE marking migration flags so React StrictMode double-invocations
    // and subsequent page reloads always read the migrated permissions.
    if (anyMigrationNeeded) {
      savePersistedRolePermissions(next);
    }

    if (needsCelebrationsMigration) {
      try {
        localStorage.setItem('zkc_hrms_rbac_celebrations_migrated_v1', '1');
      } catch {
        // Ignore storage errors
      }
    }
    if (needsBirthdayTemplatesMigration) {
      try {
        localStorage.setItem('zkc_hrms_rbac_birthday_templates_migrated_v1', '1');
      } catch {
        // Ignore storage errors
      }
    }
    if (needsProbationProvMigration) {
      try {
        localStorage.setItem('zkc_hrms_rbac_probation_prov_migrated_v1', '1');
      } catch {
        // Ignore storage errors
      }
    }
    if (needsEmployeeMappingMigration) {
      try {
        localStorage.setItem('zkc_hrms_rbac_employee_mapping_migrated_v1', '1');
      } catch {
        // Ignore storage errors
      }
    }
    if (needsThirdPartyWorkforceMigration) {
      try {
        localStorage.setItem('zkc_hrms_rbac_third_party_workforce_migrated_v1', '1');
      } catch {
        // Ignore storage errors
      }
    }
    if (needsHrPayrollMigration) {
      try {
        localStorage.setItem('zkc_hrms_rbac_hr_payroll_v2', '1');
      } catch {
        // Ignore storage errors
      }
    }
    if (needsHrEnterpriseMigration) {
      try {
        localStorage.setItem('zkc_hrms_rbac_hr_enterprise_v4', '1');
      } catch {
        // Ignore storage errors
      }
    }
    if (needsGatePassSaOnlyMigration) {
      try {
        localStorage.setItem('zkc_hrms_rbac_gatepass_sa_only_v1', '1');
      } catch {
        // Ignore storage errors
      }
    }

    if (needsFiveRolesMigration) {
      try {
        localStorage.setItem('zkc_hrms_rbac_five_roles_v1', '1');
      } catch {
        // Ignore storage errors
      }
    }

    return next;
  } catch {
    return defaults;
  }
}

export function savePersistedRolePermissions(state: AllRolesPermissionState): void {
  try {
    localStorage.setItem(RBAC_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function resolveRbacRoleKey(role: UserRole | string): RbacRoleId {
  switch (role) {
    case 'super_admin':
    case 'managing_director':
      return 'super_admin';
    case 'hr_manager':
    case 'hr_admin':
    case 'hr_executive':
    case 'recruitment_manager':
      return 'hr_manager';
    case 'manager':
    case 'project_manager':
    case 'team_leader':
    case 'hod':
      return 'manager';
    case 'finance_manager':
    case 'finance_payroll':
    case 'accounts_admin':
      return 'finance_manager';
    case 'employee':
    default:
      return 'employee';
  }
}

export function mapRbacRoleIdToUserRole(roleId: RbacRoleId): UserRole {
  switch (roleId) {
    case 'super_admin':
      return 'super_admin';
    case 'hr_manager':
      return 'hr_admin';
    case 'manager':
      return 'project_manager';
    case 'finance_manager':
      return 'finance_manager';
    case 'employee':
    default:
      return 'employee';
  }
}

export function checkRolePermission(
  permissionsState: AllRolesPermissionState,
  role: UserRole | RbacRoleId,
  moduleId: string,
  action: PermissionAction = 'view'
): boolean {
  const roleKey: RbacRoleId =
    role === 'hr_manager' ||
    role === 'manager' ||
    role === 'finance_manager'
      ? role
      : resolveRbacRoleKey(role as UserRole);

  const profile = permissionsState[roleKey];
  if (!profile) return false;
  const mod = profile.modules[moduleId];
  if (!mod) return false;
  return Boolean(mod[action]);
}

export function getRoleDataScope(
  permissionsState: AllRolesPermissionState,
  role: UserRole
): DataScope {
  const roleKey = resolveRbacRoleKey(role);
  return permissionsState[roleKey]?.dataScope || 'self';
}

/**
 * Resolves which canonical branch IDs the current user is permitted to access based on Role + DataScope.
 */
export function resolvePermittedBranchIds(
  role: UserRole,
  permissionsState: AllRolesPermissionState,
  employees: Employee[],
  allBranchIds: string[],
  currentUserInfo?: {
    employeeId?: string;
    email?: string;
    name?: string;
    branchId?: string;
    allowedBranchIds?: string[];
  } | null
): string[] {
  if (currentUserInfo?.allowedBranchIds && currentUserInfo.allowedBranchIds.length > 0) {
    return currentUserInfo.allowedBranchIds;
  }

  const scope = getRoleDataScope(permissionsState, role);
  if (scope === 'all' || scope === 'hr_company' || scope === 'limited') {
    return allBranchIds;
  }

  const currentEmp = resolveCurrentEmployeeRecord(role, employees, currentUserInfo);
  if (!currentEmp) return allBranchIds;

  const empBranch = currentEmp.branchId || currentEmp.branch;

  if (scope === 'self') {
    return empBranch ? [empBranch] : [];
  }

  // Manager / Branch Manager scope: strictly own branch (manager.branchId === employee.branchId)
  const permitted = new Set<string>();
  if (empBranch) permitted.add(empBranch);
  if (currentUserInfo?.branchId) permitted.add(currentUserInfo.branchId);

  return Array.from(permitted);
}

/**
 * Resolves which employee records the current user is permitted to see based on Role + DataScope + Branch Scope.
 */
export function getScopedEmployees(
  role: UserRole,
  permissionsState: AllRolesPermissionState,
  employees: Employee[],
  _projects: ProjectRecord[],
  currentUserInfo?: {
    employeeId?: string;
    email?: string;
    name?: string;
    branchId?: string;
    allowedBranchIds?: string[];
  } | null
): Employee[] {
  const scope = getRoleDataScope(permissionsState, role);

  if (scope === 'all' || scope === 'hr_company' || scope === 'limited') {
    if (currentUserInfo?.allowedBranchIds && currentUserInfo.allowedBranchIds.length > 0) {
      const allowedSet = new Set(currentUserInfo.allowedBranchIds);
      return employees.filter((e) => allowedSet.has(e.branchId || e.branch));
    }
    return employees;
  }

  // Find current user's Employee record
  const currentEmp = resolveCurrentEmployeeRecord(role, employees, currentUserInfo);

  if (!currentEmp) return [];

  if (scope === 'self') {
    return employees.filter((e) => e.id === currentEmp.id);
  }

  // Manager / Branch Manager scope:
  // Strict branch-level authorization: manager.branchId === employee.branchId
  const managerBranch = currentEmp.branchId || currentEmp.branch;
  const allowedSet =
    currentUserInfo?.allowedBranchIds && currentUserInfo.allowedBranchIds.length > 0
      ? new Set(currentUserInfo.allowedBranchIds)
      : null;

  return employees.filter((e) => {
    const empBranch = e.branchId || e.branch;
    if (allowedSet && !allowedSet.has(empBranch)) {
      return false;
    }
    return Boolean(managerBranch && empBranch === managerBranch);
  });
}

export function resolveCurrentEmployeeRecord(
  role: UserRole,
  employees: Employee[],
  currentUserInfo?: { employeeId?: string; email?: string; name?: string } | null
): Employee | undefined {
  if (currentUserInfo) {
    const exact = employees.find(
      (e) =>
        (currentUserInfo.employeeId &&
          (e.id.toLowerCase() === currentUserInfo.employeeId.toLowerCase() ||
            e.employeeCode.toLowerCase() === currentUserInfo.employeeId.toLowerCase())) ||
        (currentUserInfo.email &&
          e.email.toLowerCase() === currentUserInfo.email.toLowerCase()) ||
        (currentUserInfo.name &&
          e.fullName.toLowerCase() === currentUserInfo.name.toLowerCase())
    );
    if (exact) return exact;
  }

  switch (resolveRbacRoleKey(role)) {
    case 'super_admin':
      return employees.find((e) => e.id === 'EMP-1001') || employees[0];
    case 'hr_manager':
      return employees.find((e) => e.id === 'EMP-1002') || employees[0];
    case 'manager':
      return employees.find((e) => e.id === 'EMP-1005') || employees[0];
    case 'finance_manager':
      return employees.find((e) => e.id === 'EMP-1006') || employees[0];
    case 'employee':
    default:
      return (
        employees.find((e) => e.id === 'EMP-TEST-001' || e.id === 'EMP-1008') ||
        employees[employees.length - 1]
      );
  }
}

