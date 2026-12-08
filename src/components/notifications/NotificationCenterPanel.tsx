import React from 'react';
import { BellOff, CheckCheck, Volume2, VolumeX, X, ChevronRight, AlertTriangle } from 'lucide-react';
import { useNotifications } from '../../context/NotificationContext';
import {
  NotificationCategoryIcon,
  getCategoryBadgeClass,
} from './NotificationCategoryIcon';
import { formatNotificationRelativeTime } from '../../utils/notificationEngine';

interface NotificationCenterPanelProps {
  onClose: () => void;
  onViewAll: () => void;
}

export const NotificationCenterPanel: React.FC<NotificationCenterPanelProps> = ({
  onClose,
  onViewAll,
}) => {
  const {
    notifications,
    unreadCount,
    isRead,
    soundEnabled,
    toggleSound,
    markAllAsRead,
    openNotification,
    persistenceError,
  } = useNotifications();

  const displayedNotifications = notifications.slice(0, 20);

  return (
    <div
      role="dialog"
      aria-label="Notifications"
      className="absolute right-0 mt-2 w-[360px] sm:w-[400px] max-w-[calc(100vw-1.5rem)] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl z-50 text-slate-800 dark:text-slate-100 overflow-hidden flex flex-col"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-900/95">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white leading-none">
            Notifications
          </h3>
          {unreadCount > 0 && (
            <span
              data-testid="notification-panel-unread-count"
              className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/70 tabular-nums"
            >
              {unreadCount} unread
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Notification Sound Quick Toggle */}
          <button
            type="button"
            onClick={toggleSound}
            aria-label={`Notification Sound: ${soundEnabled ? 'ON' : 'OFF'}`}
            aria-pressed={soundEnabled}
            title={`Notification Sound: ${soundEnabled ? 'ON' : 'OFF'}`}
            className={`px-2 py-1 rounded-md text-[11px] font-medium border flex items-center gap-1 transition-colors ${
              soundEnabled
                ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/80'
                : 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800/60 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">{soundEnabled ? 'ON' : 'OFF'}</span>
          </button>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllAsRead}
              className="px-2 py-1 rounded-md text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors flex items-center gap-1"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Mark all as read</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications panel"
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Non-blocking persistence warning if storage fails */}
      {persistenceError && (
        <div className="px-4 py-2 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200/80 dark:border-amber-800/60 flex items-center gap-2 text-[11px] text-amber-800 dark:text-amber-300">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
          <span>{persistenceError}</span>
        </div>
      )}

      {/* Notification List */}
      <div className="max-h-[400px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
        {displayedNotifications.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400 mx-auto mb-3">
              <BellOff className="w-4 h-4" />
            </div>
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              You&apos;re all caught up
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              No new notifications.
            </p>
          </div>
        ) : (
          displayedNotifications.map((notif) => {
            const read = isRead(notif);
            return (
              <button
                key={notif.id}
                type="button"
                data-notification-id={notif.id}
                data-notification-type={notif.type || ''}
                data-related-employee-id={notif.relatedEntityId || ''}
                data-read={read ? 'true' : 'false'}
                onClick={() => openNotification(notif)}
                className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors ${
                  read
                    ? 'bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    : 'bg-emerald-50/45 dark:bg-slate-800/60 hover:bg-emerald-50/75 dark:hover:bg-slate-800/90'
                }`}
              >
                <NotificationCategoryIcon category={notif.category} />

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {!read && (
                        <span
                          className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"
                          aria-label="Unread"
                        />
                      )}
                      <span
                        className={`text-xs truncate ${
                          read
                            ? 'font-medium text-slate-700 dark:text-slate-300'
                            : 'font-semibold text-slate-900 dark:text-white'
                        }`}
                      >
                        {notif.title}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 whitespace-nowrap shrink-0">
                      {formatNotificationRelativeTime(notif.timestamp)}
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed line-clamp-2">
                    {notif.message}
                  </p>

                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`inline-block text-[10px] font-medium px-1.5 py-0.5 rounded border ${getCategoryBadgeClass(
                          notif.category
                        )}`}
                      >
                        {notif.category}
                      </span>
                      {notif.actionLabel && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 truncate">
                          {notif.actionLabel}
                          <ChevronRight className="w-3 h-3 shrink-0" />
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 shrink-0">
                      {read ? 'Read' : 'Unread'}
                    </span>
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Footer */}
      <div className="px-4 py-2.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/95 flex items-center justify-between">
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          {notifications.length} total notification{notifications.length === 1 ? '' : 's'}
        </span>
        <button
          type="button"
          onClick={onViewAll}
          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-600 dark:hover:text-emerald-300 transition-colors"
        >
          <span>View All Notifications</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
