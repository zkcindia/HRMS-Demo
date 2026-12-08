import React, { useState, useEffect, useRef } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { useRbac } from '../../hooks/useRbac';
import { getModulePath, getRoleGroupKey } from '../../utils/rbacConfig';
import { UserRole, BranchLocation } from '../../types/hrms';
import { NotificationCenterPanel } from '../notifications/NotificationCenterPanel';
import { ZkcLogo } from '../common/ZkcLogo';
import {
  Building2,
  Bell,
  Clock,
  Menu,
  Shield,
  Sun,
  Moon,
  User,
  Settings,
  LogOut,
} from 'lucide-react';

export const EnterpriseHeader: React.FC = () => {
  const {
    activeRole,
    setActiveRole,
    themeMode,
    toggleThemeMode,
    activeBranch,
    setActiveBranch,
    toggleSidebar,
    notificationsDrawerOpen,
    setNotificationsDrawerOpen,
    setActiveModule,
  } = useHRMS();
  const { user, logout } = useAuth();
  const { unreadCount } = useNotifications();
  const { can, effectiveRole, dataScope, scopedBranches } = useRbac();

  const [currentTime, setCurrentTime] = useState<string>('');
  const [currentDate, setCurrentDate] = useState<string>('');
  const [profileMenuOpen, setProfileMenuOpen] = useState<boolean>(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState<boolean>(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const notificationsMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        })
      );
      setCurrentDate(
        now.toLocaleDateString('en-IN', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      );
    };

    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  const rolesList: { id: UserRole; label: string }[] = [
    { id: 'super_admin', label: 'Super Administrator' },
    { id: 'hr_admin', label: 'HR Manager' },
    { id: 'project_manager', label: 'Manager' },
    { id: 'finance_manager', label: 'Finance Manager' },
    { id: 'employee', label: 'Employee' },
  ];

  const canSelectAllBranches =
    dataScope === 'all' || dataScope === 'hr_company' || dataScope === 'limited';

  const branchList: { id: BranchLocation | 'all'; label: string }[] = [
    ...(canSelectAllBranches ? [{ id: 'all' as const, label: 'All Branches' }] : []),
    ...scopedBranches.map((b) => ({
      id: b.id,
      label: b.name,
    })),
  ];

  useEffect(() => {
    if (!canSelectAllBranches && scopedBranches.length > 0) {
      const isAllowed = scopedBranches.some((b) => b.id === activeBranch);
      if (!isAllowed) {
        setActiveBranch(scopedBranches[0].id);
      }
    } else if (
      activeBranch !== 'all' &&
      scopedBranches.length > 0 &&
      !scopedBranches.some((b) => b.id === activeBranch)
    ) {
      setActiveBranch('all');
    }
  }, [canSelectAllBranches, scopedBranches, activeBranch, setActiveBranch]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setProfileMenuOpen(false);
      }
      if (
        notificationsMenuRef.current &&
        !notificationsMenuRef.current.contains(event.target as Node)
      ) {
        setNotificationsDrawerOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileMenuOpen(false);
        setNotificationsDrawerOpen(false);
        setLogoutConfirmOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [setNotificationsDrawerOpen]);

  const activeRoleLabel =
    user?.role || rolesList.find((r) => r.id === activeRole)?.label || 'Super Administrator';
  const isSuperAdmin = user ? getRoleGroupKey(user.hrmsRole) === 'super_admin' : true;

  const navigateModule = (moduleId: string) => {
    setActiveModule(moduleId);
    const nextPath = getModulePath(moduleId, effectiveRole);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    window.dispatchEvent(new Event('zkc-route-sync'));
  };

  return (
    <>
      <header className="h-14 shrink-0 bg-[#0b1329] border-b border-slate-800/90 px-4 flex items-center justify-between gap-4 text-white z-30 select-none shadow-sm">
        {/* Left Zone: Sidebar Toggle & Brand Lockup */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={toggleSidebar}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors shrink-0"
            title="Toggle Sidebar Rail"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2.5 shrink-0">
            <ZkcLogo size="sm" surface="dark" />
            <div className="whitespace-nowrap">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[13px] tracking-[0.06em] text-white leading-none">
                  ZKC INDIA
                </span>
                <span className="text-[9.5px] font-medium tracking-[0.12em] text-emerald-400 bg-emerald-950/60 border border-emerald-800/70 px-1.5 py-0.5 rounded leading-none uppercase hidden sm:inline">
                  ENTERPRISE
                </span>
              </div>
              <div className="text-[10px] text-slate-300/90 font-medium tracking-[0.16em] leading-none mt-1">
                HRMS
              </div>
            </div>
          </div>
        </div>

        {/* Center Zone: Branch Selector & Role Switcher */}
        <div className="hidden lg:flex items-center gap-2 min-w-0">
          {/* Branch Switcher */}
          <div className="flex items-center gap-1.5 bg-slate-900/90 border border-slate-800 hover:border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 min-w-0 transition-colors">
            <Building2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <select
              value={activeBranch}
              onChange={(e) => setActiveBranch(e.target.value as BranchLocation | 'all')}
              className="bg-transparent text-slate-200 text-xs tracking-[-0.01em] focus:outline-none cursor-pointer pr-1 font-medium max-w-[155px] xl:max-w-none truncate"
            >
              {branchList.map((b) => (
                <option key={b.id} value={b.id} className="bg-slate-900 text-slate-200">
                  {b.label}
                </option>
              ))}
            </select>
          </div>

          {/* Active Role Switcher (Editable for Super Admin, Locked for Other Roles) */}
          <div className="flex items-center gap-1.5 bg-slate-900/90 border border-slate-800 hover:border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 min-w-0 transition-colors">
            <Shield className="w-3.5 h-3.5 text-blue-400 shrink-0" />
            <span className="text-slate-400 text-[11px] font-normal hidden xl:inline">Role:</span>
            {isSuperAdmin ? (
              <select
                value={activeRole}
                onChange={(e) => setActiveRole(e.target.value as UserRole)}
                className="bg-transparent text-emerald-400 font-medium text-xs tracking-[-0.01em] focus:outline-none cursor-pointer pr-1 max-w-[140px] xl:max-w-none truncate"
              >
                {rolesList.map((r) => (
                  <option key={r.id} value={r.id} className="bg-slate-900 text-slate-200">
                    {r.label}
                  </option>
                ))}
              </select>
            ) : (
              <span className="text-emerald-400 font-medium text-xs tracking-[-0.01em] truncate max-w-[140px] xl:max-w-none">
                {activeRoleLabel}
              </span>
            )}
          </div>
        </div>

        {/* Right Zone: Time & Date, Night Vision Icon, Notifications */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Live Indian Clock */}
          <div className="hidden md:flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-900/75 border border-slate-800/90 text-xs whitespace-nowrap shrink-0">
            <Clock className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="tabular-nums font-semibold text-[12px] tracking-[0.01em] text-white">
              {currentTime}
            </span>
            <span className="hidden lg:inline text-slate-200 font-medium text-[11px] tracking-[0.01em]">
              · {currentDate}
            </span>
          </div>

          {/* Night Vision Icon Toggle */}
          <div className="relative group shrink-0">
            <button
              onClick={toggleThemeMode}
              aria-label="Night Vision"
              className="p-2 rounded-lg bg-slate-900/80 border border-slate-800 hover:border-slate-700 hover:bg-slate-800/80 text-slate-200 hover:text-white transition-colors flex items-center justify-center"
            >
              {themeMode === 'night' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-blue-400" />
              )}
            </button>
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150 absolute top-full right-0 mt-1.5 px-2 py-1 rounded-md bg-slate-800 border border-slate-700 text-[11px] font-medium text-slate-100 whitespace-nowrap shadow-lg z-50">
              Night Vision
            </span>
          </div>

          {/* Notifications Bell & Panel */}
          <div className="relative shrink-0" ref={notificationsMenuRef}>
            <button
              type="button"
              onClick={() => {
                setProfileMenuOpen(false);
                setNotificationsDrawerOpen(!notificationsDrawerOpen);
              }}
              aria-label={
                unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'
              }
              aria-expanded={notificationsDrawerOpen}
              aria-haspopup="dialog"
              title="Notifications"
              className={`p-2 rounded-lg transition-colors relative shrink-0 ${
                notificationsDrawerOpen
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
              }`}
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span
                  data-testid="notification-bell-badge"
                  className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-semibold leading-none flex items-center justify-center tabular-nums border border-[#0b1329]"
                >
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            {notificationsDrawerOpen && (
              <NotificationCenterPanel
                onClose={() => setNotificationsDrawerOpen(false)}
                onViewAll={() => {
                  setNotificationsDrawerOpen(false);
                  navigateModule('notifications');
                }}
              />
            )}
          </div>

          {/* Profile Icon & Dropdown */}
          <div className="relative shrink-0" ref={profileMenuRef}>
            <button
              type="button"
              onClick={() => setProfileMenuOpen((prev) => !prev)}
              aria-label="Account profile menu"
              aria-expanded={profileMenuOpen}
              aria-haspopup="menu"
              title="Profile & Account"
              className={`w-8 h-8 rounded-full border flex items-center justify-center transition-colors shrink-0 ${
                profileMenuOpen
                  ? 'bg-slate-800 border-emerald-500/60 text-white'
                  : 'bg-slate-900/90 border-slate-700/90 hover:border-slate-600 hover:bg-slate-800/90 text-slate-200 hover:text-white'
              }`}
            >
              <User className="w-4 h-4" />
            </button>

            {profileMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-60 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg py-1.5 z-50 text-slate-800 dark:text-slate-100"
              >
                <div className="px-3.5 py-2.5 border-b border-slate-100 dark:border-slate-800">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white leading-tight truncate">
                    {user?.name || activeRoleLabel}
                  </div>
                  <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 mt-0.5 truncate">
                    {activeRoleLabel}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {user?.email || 'admin@zkcindia.com'}
                  </div>
                </div>

                <div className="py-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      navigateModule(can('employee_reports', 'view') ? 'employee_reports' : 'account_settings');
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 flex items-center gap-2.5 transition-colors"
                  >
                    <User className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                    <span>Profile</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      navigateModule(can('settings', 'view') && isSuperAdmin ? 'settings' : 'account_settings');
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 flex items-center gap-2.5 transition-colors"
                  >
                    <Settings className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                    <span>Account Settings</span>
                  </button>
                </div>

                <div className="border-t border-slate-100 dark:border-slate-800 pt-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setLogoutConfirmOpen(true);
                    }}
                    className="w-full px-3.5 py-2 text-left text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2.5 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5 shrink-0" />
                    <span>Logout</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Logout Confirmation Dialog */}
      {logoutConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[1px]"
          onClick={() => setLogoutConfirmOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-dialog-title"
            className="w-full max-w-sm rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-5 text-slate-900 dark:text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-rose-50 dark:bg-rose-950/60 border border-rose-200/80 dark:border-rose-800/70 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
                <LogOut className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3
                  id="logout-dialog-title"
                  className="text-sm font-semibold text-slate-900 dark:text-white leading-snug"
                >
                  Are you sure you want to logout?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  You will be signed out of your current HRMS session.
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setLogoutConfirmOpen(false)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700/80 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setLogoutConfirmOpen(false);
                  logout();
                }}
                className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-xs font-medium text-white transition-colors"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
