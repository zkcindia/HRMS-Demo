import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCheck,
  Search,
  Volume2,
  VolumeX,
  AlertTriangle,
  ExternalLink,
} from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { mapUserRoleToRoleLabel, getRoleDashboardRoute } from '../../utils/rbacConfig';
import { AccessDeniedView } from './RoleDashboardView';
import {
  NotificationCategoryIcon,
  getCategoryBadgeClass,
} from '../notifications/NotificationCategoryIcon';
import {
  formatNotificationExactDateTime,
  formatNotificationRelativeTime,
} from '../../utils/notificationEngine';
import { NotificationCategory } from '../../types/notifications';

type FilterTab =
  | 'All'
  | 'Unread'
  | 'Birthday'
  | 'Attendance'
  | 'Leave'
  | 'Payroll'
  | 'Recruitment'
  | 'Training'
  | 'Approval'
  | 'System'
  | 'Task'
  | 'Announcement'
  | 'Security';

const FILTER_TABS: FilterTab[] = [
  'All',
  'Unread',
  'Birthday',
  'Attendance',
  'Leave',
  'Payroll',
  'Recruitment',
  'Training',
  'Approval',
  'System',
  'Task',
  'Announcement',
  'Security',
];

export const NotificationsHistoryModule: React.FC = () => {
  const {
    notifications,
    unreadCount,
    isRead,
    soundEnabled,
    setSoundEnabled,
    markAsRead,
    markAllAsRead,
    openNotification,
    getAuthorizedNotification,
    persistenceError,
  } = useNotifications();
  const { setActiveModule } = useHRMS();
  const { effectiveRole } = useRbac();

  const [activeFilter, setActiveFilter] = useState<FilterTab>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Security check: inspect direct URL path or query parameter for notification ID
  // e.g. /notifications/NOTIF-EMP-1003-PRIVATE-01 or /notifications?id=NOTIF-EMP-1003-PRIVATE-01
  const requestedNotificationId = useMemo(() => {
    try {
      const path = window.location.pathname.replace(/\/+$/, '');
      const segments = path.split('/').filter(Boolean);
      if (segments[0] === 'notifications' && segments[1]) {
        return decodeURIComponent(segments[1]);
      }
      const params = new URLSearchParams(window.location.search);
      const queryId = params.get('id');
      return queryId ? queryId.trim() : null;
    } catch {
      return null;
    }
  }, [window.location.pathname, window.location.search]);

  const directLookup = useMemo(() => {
    if (!requestedNotificationId) return null;
    return getAuthorizedNotification(requestedNotificationId);
  }, [requestedNotificationId, getAuthorizedNotification]);

  const handleBackToDashboard = () => {
    const dashRoute = getRoleDashboardRoute(effectiveRole);
    window.history.pushState({}, '', dashRoute);
    setActiveModule('dashboard');
    window.dispatchEvent(new Event('zkc-route-sync'));
  };

  if (requestedNotificationId && directLookup?.existsButUnauthorized) {
    return (
      <AccessDeniedView
        attemptedPath={`${window.location.pathname}${window.location.search}`}
        userRoleLabel={mapUserRoleToRoleLabel(effectiveRole)}
        onBackToDashboard={handleBackToDashboard}
      />
    );
  }

  const filteredNotifications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notifications.filter((notif) => {
      if (requestedNotificationId && directLookup?.notification) {
        if (notif.id !== directLookup.notification.id) return false;
      }
      if (activeFilter === 'Unread' && isRead(notif)) return false;
      if (
        activeFilter !== 'All' &&
        activeFilter !== 'Unread' &&
        notif.category !== (activeFilter as NotificationCategory)
      ) {
        return false;
      }
      if (q) {
        const hay = `${notif.title} ${notif.message} ${notif.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [notifications, activeFilter, searchQuery, isRead, requestedNotificationId, directLookup]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { All: notifications.length, Unread: unreadCount };
    notifications.forEach((n) => {
      counts[n.category] = (counts[n.category] || 0) + 1;
    });
    return counts;
  }, [notifications, unreadCount]);

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
        <div>
          <h1 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Bell className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <span>Notification History</span>
            {unreadCount > 0 && (
              <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 tabular-nums">
                {unreadCount} unread
              </span>
            )}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Role-scoped enterprise alerts, workflow approvals, payroll notices, and system updates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Notification Sound Preference Toggle */}
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs">
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-400" />
            )}
            <span className="font-medium text-slate-700 dark:text-slate-200">
              Notification Sound
            </span>
            <div className="flex items-center rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden ml-1">
              <button
                type="button"
                onClick={() => setSoundEnabled(true)}
                aria-pressed={soundEnabled}
                className={`px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                  soundEnabled
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-slate-700'
                }`}
              >
                ON
              </button>
              <button
                type="button"
                onClick={() => setSoundEnabled(false)}
                aria-pressed={!soundEnabled}
                className={`px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                  !soundEnabled
                    ? 'bg-slate-700 text-white'
                    : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:text-slate-700'
                }`}
              >
                OFF
              </button>
            </div>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllAsRead}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark all as read</span>
            </button>
          )}
        </div>
      </div>

      {persistenceError && (
        <div className="px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{persistenceError}</span>
        </div>
      )}

      {/* Search & Category Filter Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 shadow-xs">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search notifications by title, message, or category..."
            aria-label="Search notifications"
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_TABS.map((tab) => {
            const count = categoryCounts[tab] || 0;
            const isPrimaryTab =
              tab === 'All' ||
              tab === 'Unread' ||
              tab === 'Birthday' ||
              tab === 'Attendance' ||
              tab === 'Leave' ||
              tab === 'Payroll' ||
              tab === 'Recruitment' ||
              tab === 'Training' ||
              tab === 'Approval' ||
              tab === 'System';
            if (!isPrimaryTab && count === 0) return null;

            const isActive = activeFilter === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveFilter(tab)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <span>{tab}</span>
                {count > 0 && (
                  <span
                    className={`text-[10px] tabular-nums px-1 rounded ${
                      isActive
                        ? 'bg-emerald-700/80 text-white'
                        : 'bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Notification History List */}
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        {filteredNotifications.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400 mx-auto mb-3">
              <BellOff className="w-5 h-5" />
            </div>
            <h2 className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              You&apos;re all caught up
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              No new notifications.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredNotifications.map((notif) => {
              const read = isRead(notif);
              return (
                <div
                  key={notif.id}
                  data-history-notification-id={notif.id}
                  data-read={read ? 'true' : 'false'}
                  className={`p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 transition-colors ${
                    read
                      ? 'bg-white dark:bg-slate-900 hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                      : 'bg-emerald-50/40 dark:bg-slate-800/50 hover:bg-emerald-50/70 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => openNotification(notif)}
                    className="flex-1 text-left flex items-start gap-3 min-w-0"
                  >
                    <NotificationCategoryIcon category={notif.category} size="md" />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        {!read && (
                          <span
                            className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"
                            aria-label="Unread"
                          />
                        )}
                        <span
                          className={`text-sm ${
                            read
                              ? 'font-medium text-slate-800 dark:text-slate-200'
                              : 'font-semibold text-slate-900 dark:text-white'
                          }`}
                        >
                          {notif.title}
                        </span>
                        <span
                          className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${getCategoryBadgeClass(
                            notif.category
                          )}`}
                        >
                          {notif.category}
                        </span>
                        <span
                          className={`text-[10px] font-medium ${
                            read
                              ? 'text-slate-400 dark:text-slate-500'
                              : 'text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          · {read ? 'Read' : 'Unread'}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                        {notif.message}
                      </p>

                      <div className="mt-1.5 text-[11px] text-slate-400 dark:text-slate-500 flex items-center gap-2">
                        <span>{formatNotificationExactDateTime(notif.timestamp)}</span>
                        <span>·</span>
                        <span>{formatNotificationRelativeTime(notif.timestamp)}</span>
                      </div>
                    </div>
                  </button>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    {!read && (
                      <button
                        type="button"
                        onClick={() => markAsRead(notif.id)}
                        className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        Mark read
                      </button>
                    )}
                    {notif.targetModule && (
                      <button
                        type="button"
                        onClick={() => openNotification(notif)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/50 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors"
                      >
                        <span>{notif.actionLabel || 'Open'}</span>
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
