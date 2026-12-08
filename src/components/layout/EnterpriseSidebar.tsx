import React from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import {
  getModulePath,
  getRoleDashboardTitle,
} from '../../utils/rbacConfig';
import { ZkcLogo } from '../common/ZkcLogo';
import {
  LayoutDashboard,
  Users,
  UserSquare2,
  UserPlus,
  UserCheck,
  GraduationCap,
  Award,
  TrendingUp,
  FileText,
  Clock,
  CalendarDays,
  CalendarRange,
  MonitorCheck,
  DoorOpen,
  Activity,
  MapPin,
  Compass,
  Kanban,
  Zap,
  HardDrive,
  Banknote,
  Percent,
  Receipt,
  PlaneTakeoff,
  Calculator,
  Megaphone,
  PartyPopper,
  Car,
  LifeBuoy,
  LogOut,
  BarChart3,
  Bot,
  ShieldCheck,
  Settings,
  Building2,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';

interface NavItem {
  id: string;
  label: string;
  icon: React.ElementType;
  badge?: string;
  matchModuleIds?: string[];
}

interface NavSubgroup {
  id: string;
  title: string;
  items: NavItem[];
}

interface NavSection {
  id: string;
  title: string;
  icon: React.ElementType;
  items?: NavItem[];
  subgroups?: NavSubgroup[];
}

export const EnterpriseSidebar: React.FC = () => {
  const {
    activeModule,
    setActiveModule,
    sidebarCollapsed,
    expandedSections,
    toggleSection,
  } = useHRMS();
  const { effectiveRole, roleGroup, can } = useRbac();

  const dashboardLabel = getRoleDashboardTitle(effectiveRole);

  const rawSections: NavSection[] = [
    {
      id: 'workspace',
      title: 'WORKSPACE',
      icon: LayoutDashboard,
      items: [{ id: 'dashboard', label: dashboardLabel, icon: LayoutDashboard }],
    },
    {
      id: 'people',
      title: 'PEOPLE & TALENT',
      icon: Users,
      subgroups: [
        {
          id: 'people_employees',
          title: 'Employees',
          items: [
            {
              id: 'employees',
              label: 'Employees Directory',
              icon: Users,
              matchModuleIds: ['employee_mapping'],
            },
          ],
        },
        {
          id: 'people_lifecycle',
          title: 'Employee Lifecycle',
          items: [
            { id: 'onboarding', label: 'Onboarding', icon: UserCheck },
            {
              id: 'probation',
              label: 'Provisioning / Probation Tracking',
              icon: Award,
              matchModuleIds: ['provisioning_tracking'],
            },
          ],
        },
        {
          id: 'people_talent',
          title: 'Talent & Development',
          items: [
            { id: 'recruitment', label: 'Recruitment & ATS', icon: UserPlus },
            { id: 'performance', label: 'Performance & OKRs', icon: TrendingUp },
            {
              id: 'training_development',
              label: 'Training & Development',
              icon: GraduationCap,
              matchModuleIds: ['lms'],
            },
            {
              id: 'documents',
              label: 'HR Letters Generator',
              icon: FileText,
            },
          ],
        },
        {
          id: 'people_records',
          title: 'Employee Records',
          items: [
            {
              id: 'employee_reports',
              label: '360° Employee Dossier',
              icon: UserSquare2,
            },
            {
              id: 'third_party_workforce',
              label: 'Third-Party Workforce',
              icon: Building2,
            },
          ],
        },
      ],
    },
    {
      id: 'attendance',
      title: 'TIME & ATTENDANCE',
      icon: Clock,
      items: [
        {
          id: 'attendance',
          label: roleGroup === 'employee' ? 'My Attendance' : 'Attendance & Punches',
          icon: Clock,
        },
        {
          id: 'leave',
          label:
            roleGroup === 'manager'
              ? 'Leave Approvals'
              : roleGroup === 'employee'
              ? 'My Leave'
              : 'Leave Management',
          icon: CalendarDays,
        },
        { id: 'shifts_holidays', label: 'Shifts & Holidays', icon: CalendarRange },
        { id: 'kiosk_attendance', label: 'Front Desk Kiosk', icon: MonitorCheck },
        { id: 'staff_movement', label: 'Staff Movement & Pass', icon: DoorOpen },
        { id: 'attendance_rules', label: 'Rules & Regulations', icon: ShieldCheck },
      ],
    },
    {
      id: 'monitoring',
      title: 'FIELD OPERATIONS',
      icon: Activity,
      items: [
        { id: 'activity_monitoring', label: 'Activity Monitoring', icon: Activity },
        { id: 'site_visits', label: 'Site Visits & Card OCR', icon: MapPin },
        { id: 'live_tracking', label: 'Live GPS Telemetry', icon: Compass },
      ],
    },
    {
      id: 'projects',
      title: 'PROJECTS & LAB',
      icon: Zap,
      items: [
        {
          id: 'tasks_projects',
          label:
            roleGroup === 'employee'
              ? 'My Tasks'
              : roleGroup === 'manager'
              ? 'Projects & Tasks'
              : 'Tasks & Projects',
          icon: Kanban,
        },
        { id: 'electrical_tools', label: '⚡ Electrical Tools Lab', icon: Zap, badge: 'NABL' },
        { id: 'assets', label: 'Asset Inventory', icon: HardDrive },
      ],
    },
    {
      id: 'payroll',
      title: 'PAYROLL & FINANCE',
      icon: Banknote,
      items: [
        {
          id: 'payroll',
          label: roleGroup === 'employee' ? 'My Payslips' : 'Payroll & Payments',
          icon: Banknote,
        },
        { id: 'allowances', label: 'Staff Allowances', icon: Percent },
        { id: 'expenses_loans', label: 'Expenses & Loans', icon: Receipt },
        { id: 'tour_expenses', label: 'Tour Travel Claims', icon: PlaneTakeoff },
        { id: 'full_and_final', label: 'Full & Final (F&F)', icon: Calculator },
      ],
    },
    {
      id: 'communication',
      title: 'ENGAGEMENT',
      icon: Megaphone,
      items: [
        { id: 'announcements', label: 'Circulars & Notices', icon: Megaphone },
        { id: 'celebrations', label: 'Celebrations & Gallery', icon: PartyPopper },
        { id: 'travel_meetings', label: 'Travel & Meetings', icon: Car },
      ],
    },
    {
      id: 'support',
      title: 'SUPPORT & EXIT',
      icon: LifeBuoy,
      items: [
        { id: 'helpdesk_grievance', label: 'Helpdesk & Grievance', icon: LifeBuoy },
        { id: 'resignation_exit', label: 'Resignation & Exit', icon: LogOut },
      ],
    },
    {
      id: 'analytics',
      title: 'ADMIN & INTELLIGENCE',
      icon: BarChart3,
      items: [
        {
          id: 'reports',
          label: roleGroup === 'manager' ? 'Team Reports' : 'Reports & Export Manager',
          icon: BarChart3,
        },
        { id: 'ai_assistant', label: 'ZKC HR Copilot', icon: Bot, badge: 'AI' },
        { id: 'permissions', label: 'Role Permissions (RBAC)', icon: ShieldCheck },
        { id: 'settings', label: 'System Settings', icon: Settings },
      ],
    },
  ];

  // Level 1 RBAC: Centralized permission filtering (no per-item role hardcoding)
  const sections = rawSections
    .map((sec) => {
      const filteredItems = sec.items
        ? sec.items.filter((item) => can(item.id, 'view'))
        : undefined;
      const filteredSubgroups = sec.subgroups
        ? sec.subgroups
            .map((sub) => ({
              ...sub,
              items: sub.items.filter((item) => can(item.id, 'view')),
            }))
            .filter((sub) => sub.items.length > 0)
        : undefined;

      return {
        ...sec,
        items: filteredItems,
        subgroups: filteredSubgroups,
      };
    })
    .filter((sec) => {
      const directCount = sec.items?.length ?? 0;
      const subgroupCount =
        sec.subgroups?.reduce((acc, sub) => acc + sub.items.length, 0) ?? 0;
      return directCount + subgroupCount > 0;
    });

  const isNavItemActive = (item: NavItem): boolean =>
    activeModule === item.id || Boolean(item.matchModuleIds?.includes(activeModule));

  const handleSelectModule = (moduleId: string) => {
    setActiveModule(moduleId);
    const nextPath = getModulePath(moduleId, effectiveRole);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    window.dispatchEvent(new Event('zkc-route-sync'));
  };

  const renderNavItem = (item: NavItem) => {
    const isActive = isNavItemActive(item);
    const ItemIcon = item.icon;

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => handleSelectModule(item.id)}
        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
          isActive
            ? 'bg-emerald-600/90 text-white shadow-xs'
            : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
        }`}
        title={item.label}
      >
        <div className="flex items-center gap-2.5 truncate">
          <ItemIcon
            className={`w-4 h-4 shrink-0 ${
              isActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
            }`}
          />
          {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
        </div>

        {!sidebarCollapsed && item.badge && (
          <span
            className={`text-[9px] font-mono px-1.5 py-0.2 rounded font-semibold ${
              isActive
                ? 'bg-white/20 text-white'
                : 'bg-emerald-950 text-emerald-400 border border-emerald-800/80'
            }`}
          >
            {item.badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <aside
      className={`h-full bg-[#0b1329] border-r border-slate-800 transition-all duration-300 flex flex-col shrink-0 select-none ${
        sidebarCollapsed ? 'w-18' : 'w-64'
      }`}
    >
      {/* Scrollable Navigation Sections */}
      <div className="flex-1 overflow-y-auto py-3 px-2 space-y-3">
        {sections.map((section) => {
          const isExpanded = expandedSections[section.id] ?? true;
          const allSectionItems: NavItem[] = [
            ...(section.items || []),
            ...(section.subgroups?.flatMap((sub) => sub.items) || []),
          ];
          const hasActiveChild = allSectionItems.some((item) => isNavItemActive(item));

          return (
            <div key={section.id} className="space-y-1">
              {/* Section Header Accordion Trigger */}
              <button
                type="button"
                onClick={() => toggleSection(section.id)}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-xs font-bold tracking-wider transition-colors ${
                  hasActiveChild
                    ? 'text-emerald-400 bg-slate-900/80'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/40'
                }`}
                title={sidebarCollapsed ? section.title : undefined}
              >
                <div className="flex items-center gap-2 truncate">
                  <section.icon className="w-4 h-4 shrink-0 text-slate-400" />
                  {!sidebarCollapsed && <span className="truncate">{section.title}</span>}
                </div>
                {!sidebarCollapsed && (
                  <span className="text-slate-500">
                    {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                  </span>
                )}
              </button>

              {/* Collapsible Dropdown Items / Submenus */}
              {(!sidebarCollapsed ? isExpanded : true) && (
                <div className={`space-y-1 ${sidebarCollapsed ? 'pl-0' : 'pl-2.5'}`}>
                  {section.subgroups && section.subgroups.length > 0 ? (
                    sidebarCollapsed ? (
                      <div className="space-y-0.5">
                        {section.subgroups.flatMap((sub) => sub.items).map(renderNavItem)}
                      </div>
                    ) : (
                      section.subgroups.map((subgroup) => {
                        const isSubExpanded = expandedSections[subgroup.id] ?? true;
                        const hasActiveSubChild = subgroup.items.some((item) =>
                          isNavItemActive(item)
                        );

                        return (
                          <div key={subgroup.id} className="space-y-0.5">
                            <button
                              type="button"
                              onClick={() => toggleSection(subgroup.id)}
                              className={`w-full flex items-center justify-between px-2 py-1 rounded text-[10px] font-semibold uppercase tracking-wider transition-colors ${
                                hasActiveSubChild
                                  ? 'text-emerald-400'
                                  : 'text-slate-400/90 hover:text-slate-200 hover:bg-slate-900/40'
                              }`}
                            >
                              <span className="truncate">{subgroup.title}</span>
                              <span className="text-slate-500">
                                {isSubExpanded ? (
                                  <ChevronDown className="w-3 h-3" />
                                ) : (
                                  <ChevronRight className="w-3 h-3" />
                                )}
                              </span>
                            </button>

                            {isSubExpanded && (
                              <div className="space-y-0.5 pl-2 ml-1.5 border-l border-slate-800/80">
                                {subgroup.items.map(renderNavItem)}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )
                  ) : (
                    <div className={`space-y-0.5 ${sidebarCollapsed ? '' : 'pl-0.5'}`}>
                      {(section.items || []).map(renderNavItem)}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Sidebar Branding Footer */}
      <div className="p-3 border-t border-slate-800/80 bg-slate-950/60 text-[11px] text-slate-400">
        {!sidebarCollapsed ? (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ZkcLogo size="xs" surface="dark" />
              <div className="min-w-0">
                <span className="font-semibold text-slate-200 block truncate">ZKC INDIA HRMS</span>
                <div className="text-[10px] text-slate-500 font-mono truncate">v2.4.0 · ISO 17025</div>
              </div>
            </div>
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" title="System Operational"></span>
          </div>
        ) : (
          <div className="flex items-center justify-center">
            <ZkcLogo size="xs" surface="dark" />
          </div>
        )}
      </div>
    </aside>
  );
};
