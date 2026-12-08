import { PermissionAction, RbacRoleId } from '../utils/rbacPermissions';

export type NotificationCategory =
  | 'Attendance'
  | 'Leave'
  | 'Payroll'
  | 'Recruitment'
  | 'Training'
  | 'Approval'
  | 'Task'
  | 'Announcement'
  | 'Birthday'
  | 'System'
  | 'Security';

export type NotificationEventType =
  | 'BIRTHDAY'
  | 'BIRTHDAY_TOMORROW'
  | 'BIRTHDAY_WISH'
  | string;

export interface AppNotification {
  id: string;
  dedupeKey: string;
  category: NotificationCategory;
  type?: NotificationEventType;
  title: string;
  message: string;
  timestamp: string; // ISO-8601 string
  /**
   * When set (non-empty), ONLY users whose userId matches one of these IDs may access this notification.
   * Used for private employee/user notifications (own leave status, own payslip, own attendance, own task, birthday wishes received, etc.).
   */
  recipientUserIds?: string[];
  /**
   * When recipientUserIds is not set, restricts visibility to users whose RBAC role group is in this list.
   */
  recipientRoles?: RbacRoleId[];
  /**
   * Explicit role exclusion list (e.g. prevents Super Admin from accidentally seeing Employee-only private alerts).
   */
  excludeRoles?: RbacRoleId[];
  /**
   * Explicit user exclusion list (e.g. prevents the birthday employee from receiving a "Wish Yourself" alert or sender from receiving their own wish alert).
   */
  excludeUserIds?: string[];
  /**
   * Optional RBAC module permission check enforced dynamically against the role's live permission matrix.
   */
  requiredModule?: string;
  requiredAction?: PermissionAction;
  /**
   * Optional employee ID that this notification pertains to (enforces Manager team scope & Employee self scope).
   */
  subjectEmployeeId?: string;
  /**
   * Canonical entity metadata for deep-linking notifications to events (e.g. EMPLOYEE_BIRTHDAY -> EMP-1008).
   */
  relatedEntityType?: 'EMPLOYEE_BIRTHDAY' | string;
  relatedEntityId?: string;
  birthdayEventId?: string;
  actionLabel?: string;
  /**
   * Target HRMS module to open when clicked.
   */
  targetModule?: string;
  /**
   * Optional direct path override.
   */
  targetPath?: string;
  /**
   * Per-user read state keys (`${userId}::${roleGroup}`) so read status persists independently per user/role.
   */
  readByUserKeys: string[];
  severity?: 'info' | 'success' | 'warning' | 'urgent';
}

export interface CreateNotificationInput {
  dedupeKey: string;
  category: NotificationCategory;
  type?: NotificationEventType;
  title: string;
  message: string;
  timestamp?: string;
  recipientUserIds?: string[];
  recipientRoles?: RbacRoleId[];
  excludeRoles?: RbacRoleId[];
  excludeUserIds?: string[];
  requiredModule?: string;
  requiredAction?: PermissionAction;
  subjectEmployeeId?: string;
  relatedEntityType?: 'EMPLOYEE_BIRTHDAY' | string;
  relatedEntityId?: string;
  birthdayEventId?: string;
  actionLabel?: string;
  targetModule?: string;
  targetPath?: string;
  severity?: 'info' | 'success' | 'warning' | 'urgent';
  /**
   * Optional override to suppress toast/sound (e.g. bulk background sync). Defaults to false.
   */
  silent?: boolean;
}
