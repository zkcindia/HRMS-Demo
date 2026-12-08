import React from 'react';
import {
  Clock,
  CalendarDays,
  Banknote,
  UserPlus,
  GraduationCap,
  CheckCircle2,
  ClipboardList,
  Megaphone,
  Settings,
  ShieldAlert,
  Cake,
} from 'lucide-react';
import { NotificationCategory } from '../../types/notifications';

const CATEGORY_META: Record<
  NotificationCategory,
  {
    icon: React.ElementType;
    iconClass: string;
    badgeClass: string;
  }
> = {
  Attendance: {
    icon: Clock,
    iconClass: 'text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/60 border-sky-200/70 dark:border-sky-800/60',
    badgeClass: 'text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50 border-sky-200/80 dark:border-sky-800/60',
  },
  Leave: {
    icon: CalendarDays,
    iconClass: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60 border-amber-200/70 dark:border-amber-800/60',
    badgeClass: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border-amber-200/80 dark:border-amber-800/60',
  },
  Payroll: {
    icon: Banknote,
    iconClass: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200/70 dark:border-emerald-800/60',
    badgeClass: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200/80 dark:border-emerald-800/60',
  },
  Recruitment: {
    icon: UserPlus,
    iconClass: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/60 border-indigo-200/70 dark:border-indigo-800/60',
    badgeClass: 'text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200/80 dark:border-indigo-800/60',
  },
  Training: {
    icon: GraduationCap,
    iconClass: 'text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/60 border-violet-200/70 dark:border-violet-800/60',
    badgeClass: 'text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-950/50 border-violet-200/80 dark:border-violet-800/60',
  },
  Approval: {
    icon: CheckCircle2,
    iconClass: 'text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 border-blue-200/70 dark:border-blue-800/60',
    badgeClass: 'text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 border-blue-200/80 dark:border-blue-800/60',
  },
  Task: {
    icon: ClipboardList,
    iconClass: 'text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/60 border-teal-200/70 dark:border-teal-800/60',
    badgeClass: 'text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/50 border-teal-200/80 dark:border-teal-800/60',
  },
  Announcement: {
    icon: Megaphone,
    iconClass: 'text-cyan-600 dark:text-cyan-400 bg-cyan-50 dark:bg-cyan-950/60 border-cyan-200/70 dark:border-cyan-800/60',
    badgeClass: 'text-cyan-700 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/50 border-cyan-200/80 dark:border-cyan-800/60',
  },
  System: {
    icon: Settings,
    iconClass: 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-slate-200/80 dark:border-slate-700',
    badgeClass: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700',
  },
  Security: {
    icon: ShieldAlert,
    iconClass: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 border-rose-200/70 dark:border-rose-800/60',
    badgeClass: 'text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border-rose-200/80 dark:border-rose-800/60',
  },
  Birthday: {
    icon: Cake,
    iconClass: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200/70 dark:border-emerald-800/60',
    badgeClass: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200/80 dark:border-emerald-800/60',
  },
};

export const NotificationCategoryIcon: React.FC<{
  category: NotificationCategory;
  size?: 'sm' | 'md';
}> = ({ category, size = 'sm' }) => {
  const meta = CATEGORY_META[category] || CATEGORY_META.System;
  const Icon = meta.icon;
  const boxClass = size === 'md' ? 'w-9 h-9 rounded-lg' : 'w-8 h-8 rounded-lg';
  const iconSize = size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';

  return (
    <div
      className={`${boxClass} border flex items-center justify-center shrink-0 ${meta.iconClass}`}
      aria-hidden="true"
    >
      <Icon className={iconSize} />
    </div>
  );
};

export const getCategoryBadgeClass = (category: NotificationCategory): string => {
  return (CATEGORY_META[category] || CATEGORY_META.System).badgeClass;
};
