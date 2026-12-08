import type { Employee, UserRole } from '../types/hrms.ts';
import type {
  AllRolesPermissionState,
  PermissionAction,
  RbacRoleId,
} from './rbacPermissions.ts';
import {
  RBAC_ROLES,
  buildDefaultAllRolesPermissions,
  checkRolePermission,
  resolveRbacRoleKey,
} from './rbacPermissions.ts';

export type AuthRoleLabel =
  | 'Super Administrator'
  | 'HR Manager'
  | 'Manager'
  | 'Finance Manager'
  | 'Employee';

export interface DemoAccount {
  id: string;
  employeeId: string;
  name: string;
  email: string;
  password: string;
  phone: string;
  department: string;
  designation: string;
  role: AuthRoleLabel;
  hrmsRole: UserRole;
  dashboardTitle: string;
  dashboardRoute: string;
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    id: 'EMP-1001',
    employeeId: 'ZKC-1001',
    name: 'Rajesh Sharma',
    email: 'admin@zkcindia.com',
    password: 'Admin@123',
    phone: '9845011001',
    department: 'Executive Management',
    designation: 'Chief Executive & Managing Director',
    role: 'Super Administrator',
    hrmsRole: 'super_admin',
    dashboardTitle: 'Executive Dashboard',
    dashboardRoute: '/executive-dashboard',
  },
  {
    id: 'EMP-1002',
    employeeId: 'ZKC-1002',
    name: 'Priya Narayanan',
    email: 'hr@zkcindia.com',
    password: 'HR@123',
    phone: '9845011002',
    department: 'Human Resources',
    designation: 'Head of Human Resources',
    role: 'HR Manager',
    hrmsRole: 'hr_admin',
    dashboardTitle: 'HR Dashboard',
    dashboardRoute: '/hr-dashboard',
  },
  {
    id: 'EMP-1005',
    employeeId: 'ZKC-1005',
    name: 'Vikramaditya Verma',
    email: 'manager@zkcindia.com',
    password: 'Manager@123',
    phone: '9845011005',
    department: 'Substation Engineering',
    designation: 'Senior Project Manager',
    role: 'Manager',
    hrmsRole: 'project_manager',
    dashboardTitle: 'Manager Dashboard',
    dashboardRoute: '/manager-dashboard',
  },
  {
    id: 'EMP-1006',
    employeeId: 'ZKC-1006',
    name: 'Sneha Kulkarni',
    email: 'finance@zkcindia.com',
    password: 'Finance@123',
    phone: '9845011006',
    department: 'Finance & Accounts',
    designation: 'Finance Manager',
    role: 'Finance Manager',
    hrmsRole: 'finance_manager',
    dashboardTitle: 'Finance Dashboard',
    dashboardRoute: '/finance-dashboard',
  },
  {
    id: 'EMP-TEST-001',
    employeeId: 'EMP-TEST-001',
    name: 'Rahul Sharma',
    email: 'employee@zkcindia.com',
    password: 'Employee@123',
    phone: '9845011008',
    department: 'Electrical Engineering & Lab',
    designation: 'Electrical Testing Engineer',
    role: 'Employee',
    hrmsRole: 'employee',
    dashboardTitle: 'Employee Dashboard',
    dashboardRoute: '/employee-dashboard',
  },
];

export const mapRoleLabelToUserRole = (roleLabel: string): UserRole => {
  switch (roleLabel) {
    case 'Super Administrator':
      return 'super_admin';
    case 'HR Manager':
      return 'hr_admin';
    case 'Manager':
      return 'project_manager';
    case 'Finance Manager':
    case 'Finance / Payroll':
      return 'finance_manager';
    case 'Employee':
    default:
      return 'employee';
  }
};

export const mapUserRoleToRoleLabel = (role: UserRole | string): AuthRoleLabel => {
  switch (role) {
    case 'super_admin':
    case 'managing_director':
      return 'Super Administrator';
    case 'hr_manager':
    case 'hr_admin':
    case 'hr_executive':
    case 'recruitment_manager':
      return 'HR Manager';
    case 'manager':
    case 'project_manager':
    case 'team_leader':
    case 'hod':
      return 'Manager';
    case 'finance_manager':
    case 'finance_payroll':
    case 'accounts_admin':
      return 'Finance Manager';
    case 'employee':
    default:
      return 'Employee';
  }
};

export const getRoleDashboardRoute = (role: UserRole): string => {
  switch (resolveRbacRoleKey(role)) {
    case 'super_admin':
      return '/executive-dashboard';
    case 'hr_manager':
      return '/hr-dashboard';
    case 'manager':
      return '/manager-dashboard';
    case 'finance_manager':
      return '/finance-dashboard';
    case 'employee':
    default:
      return '/employee-dashboard';
  }
};

export const getRoleDashboardTitle = (role: UserRole): string => {
  switch (resolveRbacRoleKey(role)) {
    case 'super_admin':
      return 'Executive Dashboard';
    case 'hr_manager':
      return 'HR Dashboard';
    case 'manager':
      return 'Manager Dashboard';
    case 'finance_manager':
      return 'Finance Dashboard';
    case 'employee':
    default:
      return 'Employee Dashboard';
  }
};

export const getRoleGroupKey = (role: UserRole): RbacRoleId => resolveRbacRoleKey(role);

const FALLBACK_DEFAULT_PERMS = buildDefaultAllRolesPermissions();

export const isModuleAllowedForRole = (
  role: UserRole,
  moduleId: string,
  permissionsState: AllRolesPermissionState = FALLBACK_DEFAULT_PERMS,
  action: PermissionAction = 'view'
): boolean => {
  if (moduleId === 'account_settings' || moduleId === 'notifications') return true;
  if (moduleId === 'hr_documents') {
    return checkRolePermission(permissionsState, role, 'onboarding', action);
  }
  if (moduleId === 'provisioning_tracking') {
    return (
      checkRolePermission(permissionsState, role, 'users', action) ||
      checkRolePermission(permissionsState, role, 'onboarding', action)
    );
  }
  return checkRolePermission(permissionsState, role, moduleId, action);
};

export const getModulePath = (moduleId: string, role: UserRole): string => {
  if (moduleId === 'dashboard') {
    return getRoleDashboardRoute(role);
  }
  const pathMap: Record<string, string> = {
    employees: '/employees',
    employee_mapping: '/employee-mapping',
    employee_reports: '/profile',
    third_party_workforce: '/third-party-workforce',
    recruitment: '/recruitment',
    onboarding: '/onboarding',
    provisioning_tracking: '/provisioning-tracking',
    probation: '/probation',
    performance: '/performance',
    training_development: '/training',
    lms: '/lms',
    documents: '/documents',
    attendance: '/attendance',
    leave: '/leave',
    shifts_holidays: '/shifts-holidays',
    kiosk_attendance: '/kiosk-attendance',
    staff_movement: '/staff-movement',
    attendance_rules: '/attendance-rules',
    activity_monitoring: '/activity-monitoring',
    site_visits: '/site-visits',
    live_tracking: '/live-tracking',
    tasks_projects: '/projects-tasks',
    electrical_tools: '/electrical-tools',
    assets: '/assets',
    payroll: '/payroll',
    allowances: '/allowances',
    expenses_loans: '/expenses-loans',
    tour_expenses: '/tour-expenses',
    full_and_final: '/full-and-final',
    announcements: '/announcements',
    celebrations: '/celebrations',
    travel_meetings: '/travel-meetings',
    helpdesk_grievance: '/helpdesk',
    resignation_exit: '/resignation-exit',
    reports: '/reports',
    ai_assistant: '/ai-assistant',
    users: '/users',
    permissions: '/permissions',
    settings: '/settings',
    account_settings: '/account-settings',
    notifications: '/notifications',
  };
  return pathMap[moduleId] || getRoleDashboardRoute(role);
};

export interface RouteAccessResolution {
  allowed: boolean;
  moduleId?: string;
  attemptedPath: string;
  requiredRoleHint?: string;
}

interface PathPolicyEntry {
  moduleId: string;
  requiredAction?: PermissionAction;
  requireAnyAction?: PermissionAction[];
  requiredRoles?: RbacRoleId[];
  hint?: string;
}

const PATH_TO_MODULE: Record<string, PathPolicyEntry> = {
  '/executive-dashboard': {
    moduleId: 'dashboard',
    requiredRoles: ['super_admin'],
    hint: 'Super Administrator',
  },
  '/hr-dashboard': {
    moduleId: 'dashboard',
    requiredRoles: ['super_admin', 'hr_manager'],
    hint: 'HR Manager',
  },
  '/hr/dashboard': {
    moduleId: 'dashboard',
    requiredRoles: ['super_admin', 'hr_manager'],
    hint: 'HR Manager',
  },
  '/manager-dashboard': {
    moduleId: 'dashboard',
    requiredRoles: ['super_admin', 'manager'],
    hint: 'Manager',
  },
  '/manager/dashboard': {
    moduleId: 'dashboard',
    requiredRoles: ['super_admin', 'manager'],
    hint: 'Manager',
  },
  '/finance-dashboard': {
    moduleId: 'dashboard',
    requiredRoles: ['super_admin', 'finance_manager'],
    hint: 'Finance Manager',
  },
  '/finance/dashboard': {
    moduleId: 'dashboard',
    requiredRoles: ['super_admin', 'finance_manager'],
    hint: 'Finance Manager',
  },
  '/employee-dashboard': {
    moduleId: 'dashboard',
    requiredRoles: ['super_admin', 'employee'],
    hint: 'Employee',
  },
  '/employee/dashboard': {
    moduleId: 'dashboard',
    requiredRoles: ['super_admin', 'employee'],
    hint: 'Employee',
  },
  '/admin': {
    moduleId: 'permissions',
    requiredAction: 'view',
    hint: 'Super Administrator',
  },
  '/users': {
    moduleId: 'users',
    requiredAction: 'view',
    hint: 'Super Administrator',
  },
  '/permissions': {
    moduleId: 'permissions',
    requiredAction: 'view',
    hint: 'Super Administrator',
  },
  '/settings': {
    moduleId: 'settings',
    requiredAction: 'view',
    hint: 'Super Administrator',
  },
  '/ai-assistant': {
    moduleId: 'ai_assistant',
    requiredAction: 'view',
    hint: 'Super Administrator or HR Manager',
  },
  '/account-settings': { moduleId: 'account_settings' },
  '/notifications': { moduleId: 'notifications' },
  '/employees': { moduleId: 'employees', requiredAction: 'view' },
  '/employee-management': { moduleId: 'employees', requiredAction: 'view' },
  '/employee-mapping': { moduleId: 'employee_mapping', requiredAction: 'view' },
  '/third-party-workforce': { moduleId: 'third_party_workforce', requiredAction: 'view' },
  '/profile': { moduleId: 'employee_reports', requiredAction: 'view' },
  '/my-profile': { moduleId: 'employee_reports', requiredAction: 'view' },
  '/employee-dossier': { moduleId: 'employee_reports', requiredAction: 'view' },
  '/recruitment': { moduleId: 'recruitment', requiredAction: 'view' },
  '/recruitment-management': { moduleId: 'recruitment', requiredAction: 'view' },
  '/onboarding': { moduleId: 'onboarding', requiredAction: 'view' },
  '/provisioning-tracking': {
    moduleId: 'provisioning_tracking',
    requiredAction: 'view',
    hint: 'Super Administrator or HR Manager',
  },
  '/probation': { moduleId: 'probation', requiredAction: 'view' },
  '/provisioning-probation': { moduleId: 'probation', requiredAction: 'view' },
  '/performance': { moduleId: 'performance', requiredAction: 'view' },
  '/training': { moduleId: 'training_development', requiredAction: 'view' },
  '/training-development': { moduleId: 'training_development', requiredAction: 'view' },
  '/training-management': {
    moduleId: 'training_development',
    requiredAction: 'view',
    requireAnyAction: ['manage', 'create', 'edit'],
    hint: 'HR Manager or Super Administrator',
  },
  '/lms': { moduleId: 'lms', requiredAction: 'view' },
  '/documents': { moduleId: 'documents', requiredAction: 'view' },
  '/hr-letters': { moduleId: 'documents', requiredAction: 'view' },
  '/attendance': { moduleId: 'attendance', requiredAction: 'view' },
  '/attendance-management': {
    moduleId: 'attendance',
    requiredAction: 'view',
    requireAnyAction: ['manage', 'edit', 'approve'],
    hint: 'Manager or HR Manager',
  },
  '/leave': { moduleId: 'leave', requiredAction: 'view' },
  '/leave-management': {
    moduleId: 'leave',
    requiredAction: 'view',
    requireAnyAction: ['manage', 'approve', 'edit'],
    hint: 'Manager or HR Manager',
  },
  '/shifts-holidays': { moduleId: 'shifts_holidays', requiredAction: 'view' },
  '/kiosk-attendance': { moduleId: 'kiosk_attendance', requiredAction: 'view' },
  '/staff-movement': { moduleId: 'staff_movement', requiredAction: 'view' },
  '/attendance-rules': { moduleId: 'attendance_rules', requiredAction: 'view' },
  '/rules-regulations': { moduleId: 'attendance_rules', requiredAction: 'view' },
  '/activity-monitoring': { moduleId: 'activity_monitoring', requiredAction: 'view' },
  '/site-visits': { moduleId: 'site_visits', requiredAction: 'view' },
  '/live-tracking': { moduleId: 'live_tracking', requiredAction: 'view' },
  '/projects-tasks': { moduleId: 'tasks_projects', requiredAction: 'view' },
  '/tasks': { moduleId: 'tasks_projects', requiredAction: 'view' },
  '/electrical-tools': { moduleId: 'electrical_tools', requiredAction: 'view' },
  '/assets': { moduleId: 'assets', requiredAction: 'view' },
  '/payroll': { moduleId: 'payroll', requiredAction: 'view' },
  '/payroll-management': {
    moduleId: 'payroll',
    requiredAction: 'view',
    requireAnyAction: ['manage', 'create', 'edit', 'approve'],
    hint: 'Finance Manager or Super Administrator',
  },
  '/allowances': { moduleId: 'allowances', requiredAction: 'view' },
  '/expenses-loans': { moduleId: 'expenses_loans', requiredAction: 'view' },
  '/tour-expenses': { moduleId: 'tour_expenses', requiredAction: 'view' },
  '/full-and-final': { moduleId: 'full_and_final', requiredAction: 'view' },
  '/announcements': { moduleId: 'announcements', requiredAction: 'view' },
  '/celebrations': { moduleId: 'celebrations', requiredAction: 'view' },
  '/travel-meetings': { moduleId: 'travel_meetings', requiredAction: 'view' },
  '/helpdesk': { moduleId: 'helpdesk_grievance', requiredAction: 'view' },
  '/resignation-exit': { moduleId: 'resignation_exit', requiredAction: 'view' },
  '/reports': { moduleId: 'reports', requiredAction: 'view' },
};

export const resolveRouteAccess = (
  pathname: string,
  role: UserRole,
  permissionsState: AllRolesPermissionState = FALLBACK_DEFAULT_PERMS
): RouteAccessResolution => {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  if (
    cleanPath === '/' ||
    cleanPath === '/login' ||
    cleanPath === '/signup' ||
    cleanPath === '/forgot-password' ||
    cleanPath === '/reset-password'
  ) {
    return { allowed: true, moduleId: 'dashboard', attemptedPath: cleanPath };
  }

  const matchedRouteKey = Object.keys(PATH_TO_MODULE)
    .sort((a, b) => b.length - a.length)
    .find((key) => cleanPath === key || cleanPath.startsWith(`${key}/`));
  const entry = PATH_TO_MODULE[cleanPath] || (matchedRouteKey ? PATH_TO_MODULE[matchedRouteKey] : undefined);
  const group = getRoleGroupKey(role);

  if (!entry) {
    if (
      cleanPath.startsWith('/admin') ||
      cleanPath.startsWith('/executive') ||
      cleanPath.startsWith('/settings') ||
      cleanPath.startsWith('/permissions') ||
      cleanPath.startsWith('/users')
    ) {
      return {
        allowed: group === 'super_admin',
        moduleId: 'dashboard',
        attemptedPath: cleanPath,
        requiredRoleHint: 'Super Administrator',
      };
    }
    if (cleanPath.startsWith('/hr')) {
      return {
        allowed: group === 'super_admin' || group === 'hr_manager',
        moduleId: 'dashboard',
        attemptedPath: cleanPath,
        requiredRoleHint: 'HR Manager',
      };
    }
    if (cleanPath.startsWith('/finance') || cleanPath.startsWith('/payroll')) {
      return {
        allowed:
          group === 'super_admin' ||
          group === 'finance_manager' ||
          (cleanPath.startsWith('/payroll') &&
            checkRolePermission(permissionsState, role, 'payroll', 'view')),
        moduleId: 'dashboard',
        attemptedPath: cleanPath,
        requiredRoleHint: 'Finance Manager or HR Manager',
      };
    }
    if (cleanPath.startsWith('/manager')) {
      return {
        allowed: group === 'super_admin' || group === 'manager',
        moduleId: 'dashboard',
        attemptedPath: cleanPath,
        requiredRoleHint: 'Manager',
      };
    }
    if (cleanPath.startsWith('/training')) {
      return {
        allowed: group === 'super_admin' || group === 'hr_manager',
        moduleId: 'training_development',
        attemptedPath: cleanPath,
        requiredRoleHint: 'HR Manager',
      };
    }
    return { allowed: true, moduleId: 'dashboard', attemptedPath: cleanPath };
  }

  if (entry.requiredRoles && !entry.requiredRoles.includes(group)) {
    return {
      allowed: false,
      moduleId: entry.moduleId,
      attemptedPath: cleanPath,
      requiredRoleHint: entry.hint,
    };
  }

  const baseAction = entry.requiredAction || 'view';
  if (!isModuleAllowedForRole(role, entry.moduleId, permissionsState, baseAction)) {
    return {
      allowed: false,
      moduleId: entry.moduleId,
      attemptedPath: cleanPath,
      requiredRoleHint: entry.hint,
    };
  }

  if (entry.requireAnyAction && entry.requireAnyAction.length > 0) {
    const hasAny = entry.requireAnyAction.some((act) =>
      isModuleAllowedForRole(role, entry.moduleId, permissionsState, act)
    );
    if (!hasAny) {
      return {
        allowed: false,
        moduleId: entry.moduleId,
        attemptedPath: cleanPath,
        requiredRoleHint: entry.hint,
      };
    }
  }

  return {
    allowed: true,
    moduleId: entry.moduleId,
    attemptedPath: cleanPath,
  };
};

// ============================================================================
// CANONICAL EMPLOYEE ROLE RESOLUTION, PERSISTENCE & ROLE-CHANGE SECURITY
// ============================================================================

export const EMPLOYEE_ROLE_OVERRIDES_STORAGE_KEY = 'zkc_hrms_employee_role_overrides_v1';

export const ALL_VALID_USER_ROLES: readonly UserRole[] = [
  'super_admin',
  'managing_director',
  'hr_admin',
  'hr_executive',
  'recruitment_manager',
  'finance_manager',
  'project_manager',
  'team_leader',
  'hod',
  'employee',
] as const;

export const isValidUserRole = (value: unknown): value is UserRole => {
  return typeof value === 'string' && (ALL_VALID_USER_ROLES as readonly string[]).includes(value);
};

export const normalizeToUserRole = (raw?: string | null): UserRole | null => {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (isValidUserRole(trimmed)) return trimmed;

  const lower = trimmed.toLowerCase();
  if (lower === 'finance_payroll' || lower === 'accounts_admin' || lower === 'finance / payroll' || lower === 'finance manager') {
    return 'finance_manager';
  }
  const matchedRbacRole = RBAC_ROLES.find(
    (r) =>
      r.id.toLowerCase() === lower ||
      r.label.toLowerCase() === lower ||
      r.shortLabel.toLowerCase() === lower ||
      r.hrmsRole.toLowerCase() === lower
  );
  if (matchedRbacRole) return matchedRbacRole.hrmsRole;

  return null;
};

export const readEmployeeRoleOverrides = (): Record<string, UserRole> => {
  try {
    const raw = localStorage.getItem(EMPLOYEE_ROLE_OVERRIDES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: Record<string, UserRole> = {};
    Object.entries(parsed || {}).forEach(([key, val]) => {
      const normalized = normalizeToUserRole(typeof val === 'string' ? val : null);
      if (normalized) {
        clean[key] = normalized;
      }
    });
    return clean;
  } catch {
    return {};
  }
};

export const saveEmployeeRoleOverride = (
  employeeId: string,
  newRole: UserRole,
  aliases?: { employeeCode?: string; email?: string }
): void => {
  try {
    const current = readEmployeeRoleOverrides();
    const next: Record<string, UserRole> = {
      ...current,
      [employeeId]: newRole,
      [employeeId.toUpperCase()]: newRole,
    };
    if (aliases?.employeeCode) {
      next[aliases.employeeCode.toUpperCase()] = newRole;
    }
    if (aliases?.email) {
      next[aliases.email.trim().toLowerCase()] = newRole;
    }
    localStorage.setItem(EMPLOYEE_ROLE_OVERRIDES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
};

export const resolveStoredRoleOverrideForIdentity = (identity: {
  id?: string;
  employeeId?: string;
  email?: string;
}): UserRole | null => {
  const overrides = readEmployeeRoleOverrides();
  const keysToCheck = [
    identity.id,
    identity.id?.toUpperCase(),
    identity.employeeId,
    identity.employeeId?.toUpperCase(),
    identity.email?.trim().toLowerCase(),
  ].filter((k): k is string => Boolean(k));

  for (const key of keysToCheck) {
    if (overrides[key]) {
      return overrides[key];
    }
  }

  // Fallback check against persisted canonical Employee Master records
  try {
    const rawEmployees = localStorage.getItem('zkc_hrms_employees');
    if (rawEmployees) {
      const parsed = JSON.parse(rawEmployees) as Array<
        Pick<Employee, 'id' | 'employeeCode' | 'email' | 'hrmsRole'>
      >;
      if (Array.isArray(parsed)) {
        const matched = parsed.find(
          (emp) =>
            (identity.id && emp.id.toLowerCase() === identity.id.toLowerCase()) ||
            (identity.employeeId &&
              (emp.id.toLowerCase() === identity.employeeId.toLowerCase() ||
                emp.employeeCode.toLowerCase() === identity.employeeId.toLowerCase())) ||
            (identity.email && emp.email.toLowerCase() === identity.email.trim().toLowerCase())
        );
        const empRole = normalizeToUserRole(matched?.hrmsRole);
        if (empRole) return empRole;
      }
    }
  } catch {
    // Ignore malformed storage
  }

  return null;
};

export const resolveCanonicalEmployeeRole = (
  emp: Pick<Employee, 'id' | 'employeeCode' | 'email' | 'hrmsRole'>
): UserRole => {
  const explicitRole = normalizeToUserRole(emp.hrmsRole);
  if (explicitRole) return explicitRole;

  const override = resolveStoredRoleOverrideForIdentity({
    id: emp.id,
    employeeId: emp.employeeCode,
    email: emp.email,
  });
  if (override) return override;

  const matchedDemo = DEMO_ACCOUNTS.find(
    (acc) =>
      acc.id.toLowerCase() === emp.id.toLowerCase() ||
      acc.employeeId.toLowerCase() === emp.employeeCode.toLowerCase() ||
      acc.email.toLowerCase() === emp.email.toLowerCase()
  );
  if (matchedDemo) return matchedDemo.hrmsRole;

  return 'employee';
};

export const canActorChangeEmployeeRole = (
  actorRole: UserRole,
  permissionsState: AllRolesPermissionState,
  targetCurrentRole: UserRole,
  targetNewRole?: UserRole
): { allowed: boolean; reason?: string } => {
  const actorGroup = getRoleGroupKey(actorRole);

  if (actorGroup !== 'super_admin' && actorGroup !== 'hr_manager') {
    return {
      allowed: false,
      reason: 'Only Super Administrator and authorized HR users are permitted to change employee roles.',
    };
  }

  if (actorGroup === 'hr_manager') {
    const hrHasEmployeeEdit =
      checkRolePermission(permissionsState, actorRole, 'employees', 'edit') ||
      checkRolePermission(permissionsState, actorRole, 'employees', 'manage');
    if (!hrHasEmployeeEdit) {
      return {
        allowed: false,
        reason: 'Your HR role does not currently have permission to modify employee roles.',
      };
    }
    if (getRoleGroupKey(targetCurrentRole) === 'super_admin') {
      return {
        allowed: false,
        reason: 'HR users are not authorized to change the role of a Super Administrator.',
      };
    }
    if (targetNewRole && getRoleGroupKey(targetNewRole) === 'super_admin') {
      return {
        allowed: false,
        reason: 'HR users are not authorized to assign the Super Administrator role.',
      };
    }
  }

  if (targetNewRole && !isValidUserRole(targetNewRole)) {
    return {
      allowed: false,
      reason: 'The selected role is not a valid canonical HRMS role.',
    };
  }

  return { allowed: true };
};

export const getAssignableRolesForActor = (
  actorRole: UserRole,
  permissionsState: AllRolesPermissionState,
  targetCurrentRole: UserRole
) => {
  return RBAC_ROLES.filter(
    (roleDef) =>
      canActorChangeEmployeeRole(actorRole, permissionsState, targetCurrentRole, roleDef.hrmsRole)
        .allowed
  );
};

export const formatRoleEffectiveDate = (
  isoDate: string,
  style: 'short' | 'long' = 'short'
): string => {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return isoDate;
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const dateObj = new Date(year, monthIdx, day);
  if (Number.isNaN(dateObj.getTime())) return isoDate;
  const dayStr = String(day).padStart(2, '0');
  const monthStr = dateObj.toLocaleString('en-GB', {
    month: style === 'long' ? 'long' : 'short',
  });
  return `${dayStr} ${monthStr} ${year}`;
};

