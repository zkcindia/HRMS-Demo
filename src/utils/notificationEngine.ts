import { AppNotification } from '../types/notifications';
import { UserRole } from '../types/hrms';
import {
  AllRolesPermissionState,
  RbacRoleId,
  checkRolePermission,
} from './rbacPermissions';

export const NOTIFICATIONS_STORAGE_KEY = 'zkc_hrms_notifications_v1';
export const NOTIFICATION_SOUND_PREF_KEY = 'zkc_hrms_notif_sound_v1';

export interface NotificationAccessContext {
  userId?: string;
  roleGroup: RbacRoleId;
  effectiveRole: UserRole;
  rolePermissions: AllRolesPermissionState;
  scopedEmployeeIds: Set<string>;
}

export function buildUserNotificationScopeKey(userId: string, roleGroup: RbacRoleId): string {
  return `${userId}::${roleGroup}`;
}

export function isNotificationReadForUser(
  notification: AppNotification,
  userScopeKey: string
): boolean {
  return Array.isArray(notification.readByUserKeys) && notification.readByUserKeys.includes(userScopeKey);
}

/**
 * Strict RBAC + user/role/team isolation filter.
 * Enforces that no user can ever access another user's private notification
 * or any notification outside their role permissions and data scope.
 */
export function canUserAccessNotification(
  notification: AppNotification,
  ctx: NotificationAccessContext
): boolean {
  if (!ctx.userId) return false;

  // 1. Explicit role exclusion (e.g. prevents Super Admin from seeing Employee-only private alerts)
  if (notification.excludeRoles && notification.excludeRoles.includes(ctx.roleGroup)) {
    return false;
  }

  // 1b. Explicit user exclusion (e.g. prevents birthday employee from receiving "Wish Yourself" alert or wish sender from self-notification)
  if (notification.excludeUserIds && notification.excludeUserIds.includes(ctx.userId)) {
    return false;
  }

  // 2. Private user-scoped notification check
  if (notification.recipientUserIds && notification.recipientUserIds.length > 0) {
    if (!notification.recipientUserIds.includes(ctx.userId)) {
      return false;
    }
  } else if (notification.recipientRoles && notification.recipientRoles.length > 0) {
    // 3. Role-scoped notification check
    if (!notification.recipientRoles.includes(ctx.roleGroup)) {
      return false;
    }
  } else {
    // Fail-closed: notifications without explicit recipient scope are denied
    return false;
  }

  // 4. Live RBAC module permission check
  if (notification.requiredModule) {
    const allowed = checkRolePermission(
      ctx.rolePermissions,
      ctx.effectiveRole,
      notification.requiredModule,
      notification.requiredAction || 'view'
    );
    if (!allowed) return false;
  }

  // 5. Data scope check for Manager (team-only) and Employee (self-only)
  if (notification.subjectEmployeeId) {
    if (ctx.roleGroup === 'employee' && notification.subjectEmployeeId !== ctx.userId) {
      return false;
    }
    if (ctx.roleGroup === 'manager' && !ctx.scopedEmployeeIds.has(notification.subjectEmployeeId)) {
      return false;
    }
  }

  return true;
}

export function formatNotificationRelativeTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const diffMs = Date.now() - date.getTime();
  if (diffMs < 0) {
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }

  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatNotificationExactDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

/**
 * Initial enterprise baseline notifications representing live HRMS state across roles.
 * Seeded ONCE when localStorage has no notification store, with stable dedupeKeys so
 * refreshes, re-renders, and logins never create duplicates.
 */
export function buildInitialSeedNotifications(): AppNotification[] {
  const now = Date.now();
  const minsAgo = (m: number) => new Date(now - m * 60000).toISOString();

  return [
    // --- Super Administrator ---
    {
      id: 'NOTIF-SA-SEC-01',
      dedupeKey: 'seed:sa:security-rbac-audit',
      category: 'Security',
      title: 'Security Policy Verification',
      message: 'Role-based access controls and session isolation verified across all 6 enterprise roles.',
      timestamp: minsAgo(18),
      recipientRoles: ['super_admin'],
      requiredModule: 'permissions',
      targetModule: 'permissions',
      readByUserKeys: [],
      severity: 'warning',
    },
    {
      id: 'NOTIF-SA-SYS-01',
      dedupeKey: 'seed:sa:system-branch-sync',
      category: 'System',
      title: 'System Notification',
      message: 'Statutory branch attendance and payroll ledgers synchronized for all 5 metro offices.',
      timestamp: minsAgo(75),
      recipientRoles: ['super_admin'],
      requiredModule: 'settings',
      targetModule: 'settings',
      readByUserKeys: [],
      severity: 'info',
    },

    // --- HR Manager ---
    {
      id: 'NOTIF-HR-REC-01',
      dedupeKey: 'seed:hr:candidate-neha-tech',
      category: 'Recruitment',
      title: 'Candidate Update',
      message: 'Neha Patel has moved to the Technical Round for Electrical Design Engineer.',
      timestamp: minsAgo(24),
      recipientRoles: ['hr_manager', 'super_admin'],
      requiredModule: 'recruitment',
      targetModule: 'recruitment',
      readByUserKeys: [],
      severity: 'info',
    },
    {
      id: 'NOTIF-HR-APP-01',
      dedupeKey: 'seed:hr:leave-approval-queue',
      category: 'Approval',
      title: 'Approval Required',
      message: 'Pending employee leave applications and onboarding documents await HR review.',
      timestamp: minsAgo(52),
      recipientRoles: ['hr_manager'],
      requiredModule: 'leave',
      targetModule: 'leave',
      readByUserKeys: [],
      severity: 'warning',
    },
    {
      id: 'NOTIF-HR-ATT-01',
      dedupeKey: 'seed:hr:attendance-reg',
      category: 'Attendance',
      title: 'Attendance Alert',
      message: '2 biometric punch regularization requests logged at Lightcircle Jaidev Vihar.',
      timestamp: minsAgo(130),
      recipientRoles: ['hr_manager'],
      requiredModule: 'attendance',
      targetModule: 'attendance',
      readByUserKeys: [],
      severity: 'info',
    },

    // --- Manager (Vikramaditya Verma EMP-1005: team EMP-1003, EMP-1007, EMP-1001) ---
    {
      id: 'NOTIF-MGR-LV-01',
      dedupeKey: 'seed:mgr:leave-emp-1003',
      category: 'Leave',
      title: 'Leave Request',
      message: 'Amitabh Sen submitted a leave request waiting for your approval.',
      timestamp: minsAgo(15),
      recipientRoles: ['manager'],
      requiredModule: 'leave',
      subjectEmployeeId: 'EMP-1003',
      targetModule: 'leave',
      readByUserKeys: [],
      severity: 'warning',
    },
    {
      id: 'NOTIF-MGR-ATT-01',
      dedupeKey: 'seed:mgr:attendance-emp-1007',
      category: 'Attendance',
      title: 'Team Attendance Alert',
      message: 'Aakash Venkatesh checked in for Substation Calibration shift at Lightcircle Jaidev Vihar.',
      timestamp: minsAgo(64),
      recipientRoles: ['manager'],
      requiredModule: 'attendance',
      subjectEmployeeId: 'EMP-1007',
      targetModule: 'attendance',
      readByUserKeys: [],
      severity: 'info',
    },
    {
      id: 'NOTIF-MGR-TSK-01',
      dedupeKey: 'seed:mgr:task-emp-1003',
      category: 'Task',
      title: 'Team Task Update',
      message: 'High-Voltage Relay Testing milestone progressed to review by Amitabh Sen.',
      timestamp: minsAgo(110),
      recipientRoles: ['manager'],
      requiredModule: 'tasks_projects',
      subjectEmployeeId: 'EMP-1003',
      targetModule: 'tasks_projects',
      readByUserKeys: [],
      severity: 'success',
    },
    // Different team's private notification (EMP-1008 is NOT in EMP-1005's team — enforces manager team isolation)
    {
      id: 'NOTIF-MGR-OTHER-TEAM-01',
      dedupeKey: 'seed:mgr:other-team-emp-1008',
      category: 'Leave',
      title: 'Other Team Leave Request',
      message: 'Rahul Sharma submitted a leave request for Rajesh Sharma team review.',
      timestamp: minsAgo(20),
      recipientRoles: ['manager'],
      requiredModule: 'leave',
      subjectEmployeeId: 'EMP-1008',
      targetModule: 'leave',
      readByUserKeys: [],
      severity: 'info',
    },

    // --- Training & Development (managed by HR Manager) ---
    {
      id: 'NOTIF-TRN-01',
      dedupeKey: 'seed:trn:upcoming-nabl-session',
      category: 'Training',
      title: 'Upcoming Training Session',
      message: 'NABL ISO-17025 Electrical Safety & Calibration workshop starts tomorrow at 10:00 AM.',
      timestamp: minsAgo(30),
      recipientRoles: ['hr_manager'],
      requiredModule: 'training_development',
      targetModule: 'training_development',
      readByUserKeys: [],
      severity: 'info',
    },
    {
      id: 'NOTIF-TRN-APP-01',
      dedupeKey: 'seed:trn:cert-approval',
      category: 'Approval',
      title: 'Training Approval Required',
      message: '3 engineers completed Arc-Flash Safety assessments awaiting HR Manager sign-off.',
      timestamp: minsAgo(95),
      recipientRoles: ['hr_manager'],
      requiredModule: 'lms',
      targetModule: 'lms',
      readByUserKeys: [],
      severity: 'warning',
    },

    // --- Finance Manager ---
    {
      id: 'NOTIF-FIN-PAY-01',
      dedupeKey: 'seed:fin:march-payroll-processed',
      category: 'Payroll',
      title: 'Payroll Processed',
      message: 'March 2026 statutory payroll register (EPF, ESI & TDS) has been processed successfully.',
      timestamp: minsAgo(22),
      recipientRoles: ['finance_manager'],
      requiredModule: 'payroll',
      requiredAction: 'manage',
      targetModule: 'payroll',
      readByUserKeys: [],
      severity: 'success',
    },
    {
      id: 'NOTIF-FIN-EXP-01',
      dedupeKey: 'seed:fin:expense-approval-102',
      category: 'Approval',
      title: 'Finance Approval Required',
      message: 'Expense reimbursement claim #EXP-102 (₹4,800) is waiting for Finance Manager approval.',
      timestamp: minsAgo(88),
      recipientRoles: ['finance_manager'],
      requiredModule: 'expenses_loans',
      requiredAction: 'approve',
      targetModule: 'expenses_loans',
      readByUserKeys: [],
      severity: 'warning',
    },

    // --- Employee (Rahul Sharma EMP-1008 — strictly private to EMP-1008) ---
    {
      id: 'NOTIF-EMP-1008-ATT-01',
      dedupeKey: 'seed:emp1008:attendance-reminder',
      category: 'Attendance',
      title: 'Attendance Reminder',
      message: 'Your attendance punch has not been completed for today.',
      timestamp: minsAgo(12),
      recipientUserIds: ['EMP-1008'],
      excludeRoles: ['super_admin'],
      requiredModule: 'attendance',
      subjectEmployeeId: 'EMP-1008',
      targetModule: 'attendance',
      readByUserKeys: [],
      severity: 'warning',
    },
    {
      id: 'NOTIF-EMP-1008-PAY-01',
      dedupeKey: 'seed:emp1008:march-payslip',
      category: 'Payroll',
      title: 'Payroll Processed',
      message: 'Your March 2026 salary slip has been processed and is ready to view.',
      timestamp: minsAgo(45),
      recipientUserIds: ['EMP-1008'],
      excludeRoles: ['super_admin'],
      requiredModule: 'payroll',
      subjectEmployeeId: 'EMP-1008',
      targetModule: 'payroll',
      readByUserKeys: [],
      severity: 'success',
    },
    {
      id: 'NOTIF-EMP-1008-TRN-01',
      dedupeKey: 'seed:emp1008:training-assigned',
      category: 'Training',
      title: 'Training Assigned',
      message: 'New Electrical Safety & Arc-Flash Compliance training has been assigned to you.',
      timestamp: minsAgo(140),
      recipientUserIds: ['EMP-1008'],
      excludeRoles: ['super_admin'],
      requiredModule: 'training_development',
      subjectEmployeeId: 'EMP-1008',
      targetModule: 'training_development',
      readByUserKeys: [],
      severity: 'info',
    },

    // --- Another Employee's Private Notification (EMP-1003 Amitabh Sen — strictly hidden from EMP-1008 & others) ---
    {
      id: 'NOTIF-EMP-1003-PRIVATE-01',
      dedupeKey: 'seed:emp1003:private-payslip',
      category: 'Payroll',
      title: 'Private Payslip Notice (Amitabh Sen)',
      message: 'Confidential salary disbursement confirmation for Amitabh Sen (ZKC-1003).',
      timestamp: minsAgo(40),
      recipientUserIds: ['EMP-1003'],
      excludeRoles: ['super_admin'],
      requiredModule: 'payroll',
      subjectEmployeeId: 'EMP-1003',
      targetModule: 'payroll',
      readByUserKeys: [],
      severity: 'info',
    },

    // --- Company-Wide Announcement (visible to all roles with announcements view) ---
    {
      id: 'NOTIF-ALL-ANN-01',
      dedupeKey: 'seed:all:holiday-ugadi-2026',
      category: 'Announcement',
      title: 'Company Announcement',
      message: 'Statutory Holiday Declaration: Ugadi / Gudi Padwa observed across all 5 branches.',
      timestamp: minsAgo(240),
      recipientRoles: [
        'super_admin',
        'hr_manager',
        'manager',
        'finance_manager',
        'employee',
      ],
      targetModule: 'announcements',
      readByUserKeys: [],
      severity: 'info',
    },
  ];
}
