import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppNotification, CreateNotificationInput } from '../types/notifications';
import { useAuth } from './AuthContext';
import { useHRMS } from './HRMSContext';
import { useRbac } from '../hooks/useRbac';
import { getModulePath } from '../utils/rbacConfig';
import {
  NOTIFICATION_SOUND_PREF_KEY,
  NOTIFICATIONS_STORAGE_KEY,
  NotificationAccessContext,
  buildInitialSeedNotifications,
  buildUserNotificationScopeKey,
  canUserAccessNotification,
  isNotificationReadForUser,
} from '../utils/notificationEngine';
import {
  initNotificationSoundListeners,
  playNotificationSound,
} from '../utils/notificationSound';
import { subscribeHrmsNotifications } from '../utils/notificationBus';
import {
  buildBirthdayEventId,
  buildBirthdayTomorrowDedupeKey,
  isBirthdayToday,
  isBirthdayTomorrow,
} from '../utils/birthdayHelpers';
import {
  getDefaultBirthdayTemplate,
  renderBirthdayMessage,
  resolveEmployeeBirthdayContext,
} from '../utils/birthdayTemplateEngine';

interface NotificationContextType {
  notifications: AppNotification[];
  unreadCount: number;
  isRead: (notification: AppNotification) => boolean;
  soundEnabled: boolean;
  setSoundEnabled: (enabled: boolean) => void;
  toggleSound: () => void;
  addNotification: (input: CreateNotificationInput) => AppNotification | null;
  markAsRead: (notificationId: string) => void;
  markAllAsRead: () => void;
  openNotification: (notification: AppNotification) => void;
  getAuthorizedNotification: (notificationId: string) => {
    notification: AppNotification | null;
    existsButUnauthorized: boolean;
  };
  persistenceError: string | null;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

function readStoredNotifications(): { items: AppNotification[]; error: string | null } {
  try {
    const raw = localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
    if (!raw) {
      const seeded = buildInitialSeedNotifications();
      try {
        localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(seeded));
      } catch {
        return {
          items: seeded,
          error: 'Browser storage is full or unavailable. Notification state is active for this session.',
        };
      }
      return { items: seeded, error: null };
    }

    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return {
        items: parsed.filter(
          (item): item is AppNotification =>
            Boolean(item && typeof item.id === 'string' && typeof item.title === 'string')
        ),
        error: null,
      };
    }
  } catch {
    return {
      items: buildInitialSeedNotifications(),
      error: 'Notification storage could not be read. Restored clean default state.',
    };
  }
  return { items: buildInitialSeedNotifications(), error: null };
}

function readSoundPreferencesMap(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(NOTIFICATION_SOUND_PREF_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, boolean>;
    }
  } catch {
    // Ignore storage read error
  }
  return {};
}

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, user } = useAuth();
  const {
    showToast,
    setActiveModule,
    setNotificationsDrawerOpen,
    employees,
    birthdayTemplates,
    birthdayCardHistory,
    setCalendarFocusTarget,
  } = useHRMS();
  const { effectiveRole, roleGroup, rolePermissions, scopedEmployeeIds, can } = useRbac();

  const initialLoad = useMemo(() => readStoredNotifications(), []);
  const [allNotifications, setAllNotifications] = useState<AppNotification[]>(initialLoad.items);
  const [persistenceError, setPersistenceError] = useState<string | null>(initialLoad.error);
  const [soundPrefsMap, setSoundPrefsMap] = useState<Record<string, boolean>>(() =>
    readSoundPreferencesMap()
  );

  const userScopeKey = useMemo(() => {
    if (!user?.id) return '';
    return buildUserNotificationScopeKey(user.id, roleGroup);
  }, [user?.id, roleGroup]);

  const soundEnabled = useMemo(() => {
    if (!userScopeKey) return true;
    const saved = soundPrefsMap[userScopeKey];
    return typeof saved === 'boolean' ? saved : true;
  }, [soundPrefsMap, userScopeKey]);

  const accessCtx: NotificationAccessContext = useMemo(
    () => ({
      userId: isAuthenticated ? user?.id : undefined,
      roleGroup,
      effectiveRole,
      rolePermissions,
      scopedEmployeeIds,
    }),
    [isAuthenticated, user?.id, roleGroup, effectiveRole, rolePermissions, scopedEmployeeIds]
  );

  // Refs for synchronous dedupe & live access checks inside event-bus listener
  const allNotificationsRef = useRef<AppNotification[]>(allNotifications);
  const accessCtxRef = useRef<NotificationAccessContext>(accessCtx);
  const soundEnabledRef = useRef<boolean>(soundEnabled);
  const showToastRef = useRef(showToast);

  useEffect(() => {
    allNotificationsRef.current = allNotifications;
  }, [allNotifications]);

  useEffect(() => {
    accessCtxRef.current = accessCtx;
  }, [accessCtx]);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    showToastRef.current = showToast;
  }, [showToast]);

  // Attach passive user-interaction listener for Web Audio autoplay compliance
  useEffect(() => {
    initNotificationSoundListeners();
  }, []);

  // Persist notifications safely
  const persistNotifications = useCallback((items: AppNotification[]) => {
    try {
      localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(items));
      setPersistenceError(null);
    } catch {
      setPersistenceError(
        'Unable to persist notifications to browser storage. Changes apply to this session.'
      );
    }
  }, []);

  // Close drawer cleanly on logout
  useEffect(() => {
    const handleLogout = () => {
      setNotificationsDrawerOpen(false);
    };
    window.addEventListener('zkc-auth-logout', handleLogout);
    return () => window.removeEventListener('zkc-auth-logout', handleLogout);
  }, [setNotificationsDrawerOpen]);

  const setSoundEnabled = useCallback(
    (enabled: boolean) => {
      if (!userScopeKey) return;
      setSoundPrefsMap((prev) => {
        const next = { ...prev, [userScopeKey]: enabled };
        try {
          localStorage.setItem(NOTIFICATION_SOUND_PREF_KEY, JSON.stringify(next));
          setPersistenceError(null);
        } catch {
          setPersistenceError('Could not save notification sound preference.');
        }
        return next;
      });
    },
    [userScopeKey]
  );

  const toggleSound = useCallback(() => {
    setSoundEnabled(!soundEnabled);
  }, [soundEnabled, setSoundEnabled]);

  const addNotification = useCallback(
    (input: CreateNotificationInput): AppNotification | null => {
      const existingList = allNotificationsRef.current;

      // Duplicate prevention:
      // 1) Exact dedupeKey match
      if (existingList.some((n) => n.dedupeKey === input.dedupeKey)) {
        return null;
      }

      // 2) Rapid identical-event content+scope match within 60 seconds
      const nowMs = Date.now();
      const inputRecipientSig = JSON.stringify({
        u: input.recipientUserIds || [],
        r: input.recipientRoles || [],
        s: input.subjectEmployeeId || '',
      });
      const recentDup = existingList.find((n) => {
        if (n.category !== input.category || n.title !== input.title || n.message !== input.message) {
          return false;
        }
        const existingSig = JSON.stringify({
          u: n.recipientUserIds || [],
          r: n.recipientRoles || [],
          s: n.subjectEmployeeId || '',
        });
        if (existingSig !== inputRecipientSig) return false;
        const ts = new Date(n.timestamp).getTime();
        return !Number.isNaN(ts) && Math.abs(nowMs - ts) < 60000;
      });
      if (recentDup) {
        return null;
      }

      const created: AppNotification = {
        id: `NOTIF-${nowMs}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
        dedupeKey: input.dedupeKey,
        category: input.category,
        type: input.type,
        title: input.title,
        message: input.message,
        timestamp: input.timestamp || new Date(nowMs).toISOString(),
        recipientUserIds: input.recipientUserIds,
        recipientRoles: input.recipientRoles,
        excludeRoles: input.excludeRoles,
        excludeUserIds: input.excludeUserIds,
        requiredModule: input.requiredModule,
        requiredAction: input.requiredAction,
        subjectEmployeeId: input.subjectEmployeeId,
        relatedEntityType: input.relatedEntityType,
        relatedEntityId: input.relatedEntityId,
        birthdayEventId: input.birthdayEventId,
        actionLabel: input.actionLabel,
        targetModule: input.targetModule,
        targetPath: input.targetPath,
        readByUserKeys: [],
        severity: input.severity || 'info',
      };

      const nextList = [created, ...existingList].slice(0, 250);
      allNotificationsRef.current = nextList;
      setAllNotifications(nextList);
      persistNotifications(nextList);

      // Only trigger real-time sound + toast if this notification is actually visible
      // to the currently authenticated user (enforcing strict isolation)
      const ctx = accessCtxRef.current;
      if (!input.silent && ctx.userId && canUserAccessNotification(created, ctx)) {
        if (soundEnabledRef.current) {
          playNotificationSound();
        }
        showToastRef.current(
          created.severity === 'urgent'
            ? 'warning'
            : created.severity === 'success'
            ? 'success'
            : 'info',
          created.message,
          `New Notification · ${created.title}`
        );
      }

      return created;
    },
    [persistNotifications]
  );

  // Subscribe to real HRMS event bus
  useEffect(() => {
    return subscribeHrmsNotifications((input) => {
      addNotification(input);
    });
  }, [addNotification]);

  // Dynamically generate automatic Employee Birthday notifications from canonical Employee Master
  // Uses deterministic dedupeKey (birthday-{employeeId}-{year}) so zero duplicates are ever created
  useEffect(() => {
    if (!employees || employees.length === 0) return;

    const today = new Date();
    const todayYear = today.getFullYear();
    const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    const tomorrowYear = tomorrow.getFullYear();

    const activeEmployees = employees.filter((emp) => emp.status !== 'Exited' && Boolean(emp.dob));

    const defaultTemplate = getDefaultBirthdayTemplate(birthdayTemplates);

    activeEmployees.forEach((emp) => {
      if (isBirthdayToday(emp.dob, today)) {
        const birthdayEventId = buildBirthdayEventId(emp.id, todayYear);
        const existingCard = birthdayCardHistory.find(
          (card) => card.birthdayEventId === birthdayEventId
        );
        const rawTemplateMsg = existingCard
          ? existingCard.renderedMessage
          : defaultTemplate
          ? renderBirthdayMessage(
              defaultTemplate.message,
              resolveEmployeeBirthdayContext(
                emp,
                defaultTemplate.designConfig.companyDisplayName || 'ZKC INDIA'
              )
            )
          : '';
        const condensedMsg = rawTemplateMsg.replace(/\s+/g, ' ').trim();
        const notificationMessage = condensedMsg
          ? `${condensedMsg.length > 180 ? `${condensedMsg.slice(0, 177)}...` : condensedMsg}`
          : `Today is ${emp.fullName}'s birthday · ${emp.id} · ${emp.department}`;

        addNotification({
          dedupeKey: birthdayEventId,
          category: 'Birthday',
          type: 'BIRTHDAY',
          relatedEntityType: 'EMPLOYEE_BIRTHDAY',
          relatedEntityId: emp.id,
          birthdayEventId,
          actionLabel: 'Send Birthday Wish',
          title: `🎂 ${emp.fullName}'s Birthday`,
          message: notificationMessage,
          recipientRoles: [
            'super_admin',
            'hr_manager',
            'manager',
            'finance_manager',
            'employee',
          ],
          excludeUserIds: [emp.id],
          requiredModule: 'celebrations',
          requiredAction: 'view',
          targetModule: 'celebrations',
          targetPath: '/celebrations',
          severity: 'success',
          silent: true,
        });
      } else if (isBirthdayTomorrow(emp.dob, today)) {
        const birthdayEventId = buildBirthdayEventId(emp.id, tomorrowYear);
        addNotification({
          dedupeKey: buildBirthdayTomorrowDedupeKey(emp.id, tomorrowYear),
          category: 'Birthday',
          type: 'BIRTHDAY_TOMORROW',
          relatedEntityType: 'EMPLOYEE_BIRTHDAY',
          relatedEntityId: emp.id,
          birthdayEventId,
          actionLabel: 'View Birthday',
          title: `🎂 Birthday Tomorrow — ${emp.fullName}`,
          message: `Tomorrow is ${emp.fullName}'s birthday · ${emp.id} · ${emp.department}`,
          recipientRoles: [
            'super_admin',
            'hr_manager',
            'manager',
            'finance_manager',
            'employee',
          ],
          excludeUserIds: [emp.id],
          requiredModule: 'celebrations',
          requiredAction: 'view',
          targetModule: 'celebrations',
          targetPath: '/celebrations',
          severity: 'info',
          silent: true,
        });
      }
    });
  }, [employees, birthdayTemplates, birthdayCardHistory, addNotification]);

  // Visible notifications strictly filtered by live RBAC + user/role/team scope
  const visibleNotifications = useMemo(() => {
    if (!isAuthenticated || !user?.id) return [];
    return allNotifications
      .filter((n) => canUserAccessNotification(n, accessCtx))
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [allNotifications, accessCtx, isAuthenticated, user?.id]);

  const isRead = useCallback(
    (notification: AppNotification): boolean => {
      if (!userScopeKey) return true;
      return isNotificationReadForUser(notification, userScopeKey);
    },
    [userScopeKey]
  );

  const unreadCount = useMemo(() => {
    if (!userScopeKey) return 0;
    return visibleNotifications.reduce(
      (count, n) => count + (isNotificationReadForUser(n, userScopeKey) ? 0 : 1),
      0
    );
  }, [visibleNotifications, userScopeKey]);

  const markAsRead = useCallback(
    (notificationId: string) => {
      if (!userScopeKey || !accessCtx.userId) return;
      const target = allNotificationsRef.current.find((n) => n.id === notificationId);
      if (!target) return;
      // Security check: refuse to act on notifications outside the user's scope
      if (!canUserAccessNotification(target, accessCtx)) return;
      if (isNotificationReadForUser(target, userScopeKey)) return;

      const updated = allNotificationsRef.current.map((n) =>
        n.id === notificationId
          ? {
              ...n,
              readByUserKeys: Array.from(new Set([...(n.readByUserKeys || []), userScopeKey])),
            }
          : n
      );
      allNotificationsRef.current = updated;
      setAllNotifications(updated);
      persistNotifications(updated);
    },
    [userScopeKey, accessCtx, persistNotifications]
  );

  const markAllAsRead = useCallback(() => {
    if (!userScopeKey || !accessCtx.userId) return;
    const allowedIds = new Set(
      allNotificationsRef.current
        .filter((n) => canUserAccessNotification(n, accessCtx))
        .map((n) => n.id)
    );
    if (allowedIds.size === 0) return;

    let changed = false;
    const updated = allNotificationsRef.current.map((n) => {
      if (!allowedIds.has(n.id)) return n;
      if (isNotificationReadForUser(n, userScopeKey)) return n;
      changed = true;
      return {
        ...n,
        readByUserKeys: Array.from(new Set([...(n.readByUserKeys || []), userScopeKey])),
      };
    });

    if (changed) {
      allNotificationsRef.current = updated;
      setAllNotifications(updated);
      persistNotifications(updated);
    }
  }, [userScopeKey, accessCtx, persistNotifications]);

  const openNotification = useCallback(
    (notification: AppNotification) => {
      if (!canUserAccessNotification(notification, accessCtx)) return;
      markAsRead(notification.id);
      setNotificationsDrawerOpen(false);

      // Deep-link birthday & birthday-wish notifications directly into the employee's Birthday Event
      if (notification.relatedEntityType === 'EMPLOYEE_BIRTHDAY' && notification.relatedEntityId) {
        setCalendarFocusTarget({
          employeeId: notification.relatedEntityId,
          birthdayEventId: notification.birthdayEventId,
          openWishModal: false,
        });
      }

      // Navigate only if target module exists and is authorized for this role
      if (notification.targetModule) {
        try {
          if (notification.targetModule === 'dashboard' || can(notification.targetModule, 'view')) {
            setActiveModule(notification.targetModule);
            const nextPath =
              notification.targetPath || getModulePath(notification.targetModule, effectiveRole);
            if (window.location.pathname !== nextPath) {
              window.history.pushState({}, '', nextPath);
            }
            window.dispatchEvent(new Event('zkc-route-sync'));
          }
        } catch {
          // If a related route is unavailable, notification remains visible without breaking HRMS
        }
      }
    },
    [
      accessCtx,
      markAsRead,
      setNotificationsDrawerOpen,
      setCalendarFocusTarget,
      can,
      setActiveModule,
      effectiveRole,
    ]
  );

  const getAuthorizedNotification = useCallback(
    (notificationId: string) => {
      const found = allNotifications.find((n) => n.id === notificationId);
      if (!found) {
        return { notification: null, existsButUnauthorized: false };
      }
      if (!canUserAccessNotification(found, accessCtx)) {
        return { notification: null, existsButUnauthorized: true };
      }
      return { notification: found, existsButUnauthorized: false };
    },
    [allNotifications, accessCtx]
  );

  return (
    <NotificationContext.Provider
      value={{
        notifications: visibleNotifications,
        unreadCount,
        isRead,
        soundEnabled,
        setSoundEnabled,
        toggleSound,
        addNotification,
        markAsRead,
        markAllAsRead,
        openNotification,
        getAuthorizedNotification,
        persistenceError,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = (): NotificationContextType => {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return ctx;
};
