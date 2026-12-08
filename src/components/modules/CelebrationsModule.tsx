import React, { useEffect, useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useAuth } from '../../context/AuthContext';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import { BranchLocation, Celebration, Employee } from '../../types/hrms';
import { HolidayItem, HolidayType } from '../../types/attendance';
import { BRANCH_LABELS, toIsoDate } from '../../utils/companyCalendarUtils';
import {
  buildBirthdayEventId,
  formatBirthdayMonthDay,
  getDaysUntilNextBirthday,
  isBirthdayToday,
  isBirthdayTomorrow,
} from '../../utils/birthdayHelpers';
import {
  PartyPopper,
  Cake,
  Award,
  CalendarDays,
  Calendar as CalendarIcon,
  MessageSquareHeart,
  Send,
  X,
  Trash2,
  Sparkles,
  Building2,
  UserCheck,
  AlertTriangle,
  Check,
  LayoutTemplate,
  Star,
} from 'lucide-react';
import {
  getAvailableWishMessageTemplates,
  getDefaultBirthdayTemplate,
  renderBirthdayMessage,
  resolveEmployeeBirthdayContext,
} from '../../utils/birthdayTemplateEngine';
import { CompanyCalendarView } from './CompanyCalendarView';
import { HolidaysFestivalsPanel } from './HolidaysFestivalsPanel';
import { BirthdayTemplatesPanel } from './BirthdayTemplatesPanel';
import { BirthdayCardPreview } from './BirthdayCardPreview';

type PrimaryCalendarSection =
  | 'calendar'
  | 'celebrations'
  | 'birthdays'
  | 'birthday_templates'
  | 'holidays';
type CalendarFilterTab = 'all' | 'today' | 'birthdays';

const HOLIDAY_TYPE_OPTIONS: HolidayType[] = [
  'National Holiday',
  'Festival Holiday',
  'Company Holiday',
  'Restricted Holiday',
  'Optional Holiday',
  'Branch-specific Holiday',
];

interface DynamicBirthdayEvent {
  eventId: string;
  employee: Employee;
  dayMonthLabel: string;
  isToday: boolean;
  isTomorrow: boolean;
  daysUntil: number;
  wishCount: number;
}

function formatWishTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Just now';
  return date.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export const CelebrationsModule: React.FC = () => {
  const {
    celebrations,
    employees,
    holidays,
    birthdayTemplates,
    birthdayCardHistory,
    birthdayWishes,
    calendarFocusTarget,
    setCalendarFocusTarget,
    generateBirthdayCardForEvent,
    addBirthdayWish,
    deleteBirthdayWish,
    createHoliday,
    updateHoliday,
    deleteHoliday,
    setActiveModule,
  } = useHRMS();
  const { user } = useAuth();
  const { can, effectiveRole } = useRbac();

  const [primarySection, setPrimarySection] = useState<PrimaryCalendarSection>('calendar');
  const [activeTab, setActiveTab] = useState<CalendarFilterTab>('all');
  const [selectedBirthdayEmployeeId, setSelectedBirthdayEmployeeId] = useState<string | null>(null);
  const [isWishModalOpen, setIsWishModalOpen] = useState(false);
  const [wishMessage, setWishMessage] = useState('');
  const [selectedWishTemplateId, setSelectedWishTemplateId] = useState<string>('');
  const [selectedCardTemplateId, setSelectedCardTemplateId] = useState<string>('');
  const [wishError, setWishError] = useState<string | null>(null);

  // Shared Holiday Add / Edit / Delete modal state (single source: HRMSContext.holidays)
  const [holidayModalOpen, setHolidayModalOpen] = useState(false);
  const [editingHolidayId, setEditingHolidayId] = useState<string | null>(null);
  const [holName, setHolName] = useState('');
  const [holDate, setHolDate] = useState(() => toIsoDate(new Date()));
  const [holType, setHolType] = useState<HolidayType>('Company Holiday');
  const [holBranch, setHolBranch] = useState<BranchLocation | 'all'>('all');
  const [holDepartment, setHolDepartment] = useState('All');
  const [holStatus, setHolStatus] = useState<'auto' | 'Observed' | 'Upcoming'>('auto');
  const [holRecurringAnnual, setHolRecurringAnnual] = useState(true);
  const [holDescription, setHolDescription] = useState('');
  const [holApplicableEmployees, setHolApplicableEmployees] = useState('All Employees');
  const [holRemarks, setHolRemarks] = useState('');
  const [holFormError, setHolFormError] = useState<string | null>(null);
  const [deletingHoliday, setDeletingHoliday] = useState<HolidayItem | null>(null);

  const currentYear = new Date().getFullYear();

  const activeHolidaysCount = useMemo(
    () => holidays.filter((h) => h.status !== 'Inactive').length,
    [holidays]
  );

  const canonicalDepartments = useMemo(() => {
    const set = new Set<string>();
    employees.forEach((e) => {
      if (e.department) set.add(e.department);
    });
    return Array.from(set).sort();
  }, [employees]);

  const canManageTemplates = can('celebrations', 'edit') || can('celebrations', 'manage');
  const canCreateHoliday =
    can('celebrations', 'edit') ||
    can('shifts_holidays', 'create') ||
    can('shifts_holidays', 'manage');
  const canEditHoliday =
    can('celebrations', 'edit') ||
    can('shifts_holidays', 'edit') ||
    can('shifts_holidays', 'manage');
  const canDeleteHoliday =
    can('celebrations', 'delete') ||
    can('shifts_holidays', 'delete') ||
    can('shifts_holidays', 'manage');

  const activeDefaultBirthdayTemplate = useMemo(
    () => getDefaultBirthdayTemplate(birthdayTemplates),
    [birthdayTemplates]
  );

  const wishMessageTemplates = useMemo(
    () => getAvailableWishMessageTemplates(birthdayTemplates),
    [birthdayTemplates]
  );

  // Resolve canonical authenticated sender strictly from AuthContext / Employee Master
  const authenticatedSender = useMemo(() => {
    const matchedEmp = user
      ? employees.find((e) => e.id === user.id || e.id === user.employeeId)
      : undefined;
    return {
      employeeId: matchedEmp?.id || user?.employeeId || user?.id || '',
      name: matchedEmp?.fullName || user?.name || 'Employee',
      department: matchedEmp?.department || user?.department || '',
      designation: matchedEmp?.designation || user?.designation || '',
      avatarUrl: matchedEmp?.avatarUrl || '',
    };
  }, [user, employees]);

  // Dynamically derive Employee Birthdays from canonical active Employee Master
  const dynamicBirthdays = useMemo<DynamicBirthdayEvent[]>(() => {
    const today = new Date();
    return employees
      .filter((emp) => emp.status !== 'Exited' && Boolean(emp.dob))
      .map((emp) => {
        const eventId = buildBirthdayEventId(emp.id, currentYear);
        const daysUntil = getDaysUntilNextBirthday(emp.dob, today) ?? 365;
        const wishCount = birthdayWishes.filter(
          (w) => w.birthdayEmployeeId === emp.id && w.year === currentYear
        ).length;
        return {
          eventId,
          employee: emp,
          dayMonthLabel: formatBirthdayMonthDay(emp.dob),
          isToday: isBirthdayToday(emp.dob, today),
          isTomorrow: isBirthdayTomorrow(emp.dob, today),
          daysUntil,
          wishCount,
        };
      })
      .sort((a, b) => a.daysUntil - b.daysUntil || a.employee.fullName.localeCompare(b.employee.fullName));
  }, [employees, birthdayWishes, currentYear]);

  const todaysBirthdays = useMemo(
    () => dynamicBirthdays.filter((b) => b.isToday),
    [dynamicBirthdays]
  );

  // Preserve existing Work Anniversaries & Cultural Events linked to canonical employees
  const nonBirthdayCelebrations = useMemo<Celebration[]>(() => {
    return celebrations
      .filter((c) => c.type !== 'Birthday')
      .map((item) => {
        const emp = item.employeeId ? employees.find((e) => e.id === item.employeeId) : undefined;
        return emp
          ? {
              ...item,
              employeeName: emp.fullName,
              designation: emp.designation,
              department: emp.department,
              avatarUrl: emp.avatarUrl || item.avatarUrl,
            }
          : item;
      });
  }, [celebrations, employees]);

  // Auto-open Birthday Event Modal when user clicks a Birthday or Birthday Wish notification
  useEffect(() => {
    if (!calendarFocusTarget?.employeeId) return;
    const exists = employees.some((e) => e.id === calendarFocusTarget.employeeId);
    if (exists) {
      setSelectedBirthdayEmployeeId(calendarFocusTarget.employeeId);
      if (calendarFocusTarget.openWishModal && authenticatedSender.employeeId !== calendarFocusTarget.employeeId) {
        setIsWishModalOpen(true);
      } else {
        setIsWishModalOpen(false);
      }
    }
    setCalendarFocusTarget(null);
  }, [calendarFocusTarget, employees, authenticatedSender.employeeId, setCalendarFocusTarget]);

  const selectedBirthdayEvent = useMemo(() => {
    if (!selectedBirthdayEmployeeId) return null;
    return dynamicBirthdays.find((b) => b.employee.id === selectedBirthdayEmployeeId) || null;
  }, [selectedBirthdayEmployeeId, dynamicBirthdays]);

  const selectedEventWishes = useMemo(() => {
    if (!selectedBirthdayEvent) return [];
    return birthdayWishes
      .filter(
        (w) =>
          w.birthdayEmployeeId === selectedBirthdayEvent.employee.id &&
          w.year === currentYear
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [selectedBirthdayEvent, birthdayWishes, currentYear]);

  const selectedBirthdayCardRecord = useMemo(() => {
    if (!selectedBirthdayEvent) return null;
    return (
      birthdayCardHistory.find((c) => c.birthdayEventId === selectedBirthdayEvent.eventId) || null
    );
  }, [selectedBirthdayEvent, birthdayCardHistory]);

  const selectedPreviewTemplate = useMemo(() => {
    if (selectedCardTemplateId) {
      const picked = birthdayTemplates.find((t) => t.id === selectedCardTemplateId);
      if (picked) return picked;
    }
    return activeDefaultBirthdayTemplate;
  }, [selectedCardTemplateId, birthdayTemplates, activeDefaultBirthdayTemplate]);

  const canModerateWishes = can('celebrations', 'delete');
  const canSendWishToSelected = Boolean(
    selectedBirthdayEvent &&
      authenticatedSender.employeeId &&
      authenticatedSender.employeeId !== selectedBirthdayEvent.employee.id &&
      (can('celebrations', 'create') || can('celebrations', 'view'))
  );

  const handleOpenBirthdayEvent = (employeeId: string, openWishDirectly = false) => {
    setSelectedBirthdayEmployeeId(employeeId);
    setWishError(null);
    setWishMessage('');
    setSelectedWishTemplateId('');
    setSelectedCardTemplateId(activeDefaultBirthdayTemplate?.id || '');
    if (openWishDirectly && authenticatedSender.employeeId !== employeeId) {
      setIsWishModalOpen(true);
    } else {
      setIsWishModalOpen(false);
    }
  };

  const handleCloseBirthdayEvent = () => {
    setSelectedBirthdayEmployeeId(null);
    setIsWishModalOpen(false);
    setWishMessage('');
    setSelectedWishTemplateId('');
    setSelectedCardTemplateId('');
    setWishError(null);
  };

  const handleSubmitWish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBirthdayEvent) return;
    const trimmed = wishMessage.trim();
    if (!trimmed) {
      setWishError('Please write a birthday wish message before sending.');
      return;
    }
    if (!authenticatedSender.employeeId) {
      setWishError('Authenticated employee identity is required to send a birthday wish.');
      return;
    }
    if (authenticatedSender.employeeId === selectedBirthdayEvent.employee.id) {
      setWishError('You cannot send a birthday wish to yourself.');
      return;
    }

    const matchedWishTpl = selectedWishTemplateId
      ? birthdayTemplates.find((t) => t.id === selectedWishTemplateId)
      : undefined;

    const result = addBirthdayWish({
      birthdayEmployeeId: selectedBirthdayEvent.employee.id,
      message: trimmed,
      senderEmployeeId: authenticatedSender.employeeId,
      senderName: authenticatedSender.name,
      senderDepartment: authenticatedSender.department,
      senderDesignation: authenticatedSender.designation,
      senderAvatarUrl: authenticatedSender.avatarUrl,
      templateId: matchedWishTpl?.id,
      templateName: matchedWishTpl?.name,
      year: currentYear,
    });

    if (!result.success) {
      setWishError(result.error || 'Could not post birthday wish.');
      return;
    }

    setWishMessage('');
    setSelectedWishTemplateId('');
    setWishError(null);
    setIsWishModalOpen(false);
  };

  const handleOpenCreateHolidayModal = (presetDate?: string) => {
    if (!canCreateHoliday) return;
    setEditingHolidayId(null);
    setHolName('');
    setHolDate(presetDate || toIsoDate(new Date()));
    setHolType('Company Holiday');
    setHolBranch('all');
    setHolDepartment('All');
    setHolStatus('auto');
    setHolRecurringAnnual(true);
    setHolDescription('');
    setHolApplicableEmployees('All Employees');
    setHolRemarks('');
    setHolFormError(null);
    setHolidayModalOpen(true);
  };

  const handleOpenEditHolidayModal = (holidayOrId: HolidayItem | string) => {
    if (!canEditHoliday) return;
    const target =
      typeof holidayOrId === 'string'
        ? holidays.find((h) => h.id === holidayOrId)
        : holidayOrId;
    if (!target) return;
    setEditingHolidayId(target.id);
    setHolName(target.name);
    setHolDate(target.date);
    setHolType(target.holidayType);
    setHolBranch(target.branch);
    setHolDepartment(target.department || 'All');
    setHolStatus(target.status === 'Observed' || target.status === 'Upcoming' ? target.status : 'auto');
    setHolRecurringAnnual(Boolean(target.recurringAnnual));
    setHolDescription(target.description || '');
    setHolApplicableEmployees(target.applicableEmployees || 'All Employees');
    setHolRemarks(target.remarks || '');
    setHolFormError(null);
    setHolidayModalOpen(true);
  };

  const handleSaveHolidaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = holName.trim();
    if (!cleanName) {
      setHolFormError('Holiday name is required.');
      return;
    }
    if (!holDate) {
      setHolFormError('Holiday date is required.');
      return;
    }

    const payload: Omit<HolidayItem, 'id'> = {
      name: cleanName,
      date: holDate,
      holidayType: holType,
      branch: holBranch,
      department: holDepartment,
      description: holDescription.trim() || `${holType} — ${cleanName}`,
      applicableEmployees: holApplicableEmployees.trim() || undefined,
      remarks: holRemarks.trim() || undefined,
      recurringAnnual: holRecurringAnnual,
      status: holStatus === 'auto' ? undefined : holStatus,
    };

    if (editingHolidayId) {
      if (!canEditHoliday) return;
      updateHoliday(editingHolidayId, payload);
    } else {
      if (!canCreateHoliday) return;
      createHoliday(payload);
    }

    setHolidayModalOpen(false);
    setEditingHolidayId(null);
    setHolFormError(null);
  };

  const handleConfirmDeleteHoliday = () => {
    if (!deletingHoliday || !canDeleteHoliday) return;
    deleteHoliday(deletingHoliday.id);
    setDeletingHoliday(null);
  };

  if (!can('celebrations', 'view')) {
    return (
      <AccessDeniedView
        attemptedPath="/celebrations"
        userRoleLabel={effectiveRole}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  const displayedBirthdays = activeTab === 'today' ? todaysBirthdays : dynamicBirthdays;
  const showAnniversariesSection = activeTab === 'all';

  return (
    <div className="space-y-6">
      {/* Header Banner (Existing Design Preserved + Calendar / Celebrations Switcher) */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-mono tracking-widest text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
              COMPANY CALENDAR &amp; EMPLOYEE ENGAGEMENT
            </span>
            <span className="text-xs text-slate-400">
              · Employee Birthdays, Holidays, Festivals &amp; Birthday Wishes
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            {primarySection === 'calendar' ? (
              <CalendarIcon className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            ) : primarySection === 'holidays' ? (
              <CalendarDays className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            ) : primarySection === 'birthday_templates' ? (
              <LayoutTemplate className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            ) : primarySection === 'birthdays' ? (
              <Cake className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <PartyPopper className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            )}
            Company Calendar &amp; Celebrations Gallery
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Schedule and explore company holidays, festivals, employee birthdays, birthday templates, and birthday wishes in one unified HRMS workspace
          </p>
        </div>

        {/* Primary View Switcher: Calendar | Celebrations | Birthdays | Birthday Templates | Holidays & Festivals */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-1 gap-0.5">
            <button
              type="button"
              data-testid="view-switch-calendar"
              onClick={() => setPrimarySection('calendar')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                primarySection === 'calendar'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              <span>Calendar</span>
            </button>
            <button
              type="button"
              data-testid="view-switch-celebrations"
              onClick={() => setPrimarySection('celebrations')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                primarySection === 'celebrations'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <PartyPopper className="w-3.5 h-3.5" />
              <span>Celebrations</span>
              {todaysBirthdays.length > 0 && (
                <span
                  className={`text-[10px] font-mono px-1.5 rounded ${
                    primarySection === 'celebrations'
                      ? 'bg-emerald-700 text-white'
                      : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                  }`}
                >
                  {todaysBirthdays.length}
                </span>
              )}
            </button>
            <button
              type="button"
              data-testid="view-switch-birthdays"
              onClick={() => setPrimarySection('birthdays')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                primarySection === 'birthdays'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Cake className="w-3.5 h-3.5" />
              <span>Birthdays</span>
              <span
                className={`text-[10px] font-mono px-1.5 rounded ${
                  primarySection === 'birthdays'
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {dynamicBirthdays.length}
              </span>
            </button>
            <button
              type="button"
              data-testid="view-switch-birthday-templates"
              onClick={() => setPrimarySection('birthday_templates')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                primarySection === 'birthday_templates'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <LayoutTemplate className="w-3.5 h-3.5" />
              <span>Birthday Templates</span>
              <span
                className={`text-[10px] font-mono px-1.5 rounded ${
                  primarySection === 'birthday_templates'
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {birthdayTemplates.length}
              </span>
            </button>
            <button
              type="button"
              data-testid="view-switch-holidays"
              onClick={() => setPrimarySection('holidays')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                primarySection === 'holidays'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              <span>Holidays &amp; Festivals</span>
              <span
                className={`text-[10px] font-mono px-1.5 rounded ${
                  primarySection === 'holidays'
                    ? 'bg-emerald-700 text-white'
                    : 'bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {activeHolidaysCount}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* PRIMARY EXPERIENCE 1: PROPER INTERACTIVE COMPANY CALENDAR           */}
      {/* =================================================================== */}
      {primarySection === 'calendar' && (
        <CompanyCalendarView
          onOpenBirthdayEvent={handleOpenBirthdayEvent}
          onOpenCreateHoliday={canCreateHoliday ? handleOpenCreateHolidayModal : undefined}
          onOpenEditHoliday={canEditHoliday ? handleOpenEditHolidayModal : undefined}
        />
      )}

      {/* =================================================================== */}
      {/* PRIMARY EXPERIENCE 3: CONSOLIDATED HOLIDAYS & FESTIVALS MANAGEMENT  */}
      {/* =================================================================== */}
      {primarySection === 'holidays' && (
        <HolidaysFestivalsPanel
          canCreate={canCreateHoliday}
          canEdit={canEditHoliday}
          canDelete={canDeleteHoliday}
          onAddHoliday={() => handleOpenCreateHolidayModal()}
          onEditHoliday={(hol) => handleOpenEditHolidayModal(hol)}
          onDeleteHoliday={(hol) => setDeletingHoliday(hol)}
        />
      )}

      {/* =================================================================== */}
      {/* PRIMARY EXPERIENCE 4: BIRTHDAY TEMPLATES MANAGEMENT                 */}
      {/* =================================================================== */}
      {primarySection === 'birthday_templates' && (
        <BirthdayTemplatesPanel
          canManageTemplates={canManageTemplates}
          actorName={authenticatedSender.name}
        />
      )}

      {/* =================================================================== */}
      {/* PRIMARY EXPERIENCE 5: FOCUSED EMPLOYEE BIRTHDAYS VIEW               */}
      {/* =================================================================== */}
      {primarySection === 'birthdays' && (
        <div className="space-y-5" data-testid="birthdays-dedicated-view">
          {activeDefaultBirthdayTemplate && (
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-800 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                  <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
                </div>
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    Active Default Birthday Template: {activeDefaultBirthdayTemplate.name}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Used automatically for birthday cards &amp; birthday notifications ({activeDefaultBirthdayTemplate.id})
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPrimarySection('birthday_templates')}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors inline-flex items-center gap-1.5 shrink-0"
              >
                <LayoutTemplate className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>{canManageTemplates ? 'Manage Templates' : 'View Templates'}</span>
              </button>
            </div>
          )}

          {todaysBirthdays.length > 0 && (
            <div className="bg-emerald-50/70 dark:bg-emerald-950/30 p-4 rounded-2xl border border-emerald-200 dark:border-emerald-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Cake className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>🎂 Birthday Today ({todaysBirthdays.length})</span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5">
                    {todaysBirthdays.map((b) => `${b.employee.fullName} (${b.employee.id})`).join(', ')}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {todaysBirthdays.map((b) => (
                  <button
                    key={b.eventId}
                    type="button"
                    onClick={() => handleOpenBirthdayEvent(b.employee.id, false)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Open Birthday Card</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {dynamicBirthdays.map((item) => {
              const isSelf = authenticatedSender.employeeId === item.employee.id;
              const firstName = item.employee.fullName.split(' ')[0];
              const savedCard = birthdayCardHistory.find((c) => c.birthdayEventId === item.eventId);
              return (
                <div
                  key={item.eventId}
                  className={`p-5 rounded-2xl border bg-white dark:bg-slate-900 shadow-xs flex items-center gap-4 text-xs transition-colors ${
                    item.isToday
                      ? 'border-emerald-300 dark:border-emerald-700 ring-1 ring-emerald-500/20'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <img
                    src={item.employee.avatarUrl}
                    alt={item.employee.fullName}
                    className="w-16 h-16 rounded-2xl object-cover border-2 border-emerald-500/50 shadow-sm shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                        <Cake className="w-3 h-3" />
                        {item.isToday
                          ? 'Birthday Today'
                          : item.isTomorrow
                          ? 'Birthday Tomorrow'
                          : 'Birthday'}
                      </span>
                      <span className="font-mono text-[10px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                        {item.employee.id}
                      </span>
                      {savedCard && (
                        <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950 px-1.5 py-0.5 rounded border border-amber-200 dark:border-amber-800">
                          Card: {savedCard.templateName}
                        </span>
                      )}
                    </div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white mt-1 truncate">
                      {item.employee.fullName}
                    </h4>
                    <div className="text-slate-500 dark:text-slate-400 truncate">
                      {item.employee.designation} · {item.employee.department}
                    </div>
                    <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-bold mt-1">
                      Birthday: {item.dayMonthLabel}
                      {item.isToday ? ' (Today!)' : item.isTomorrow ? ' (Tomorrow)' : ''}
                    </div>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenBirthdayEvent(item.employee.id, false)}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors inline-flex items-center gap-1"
                      >
                        <MessageSquareHeart className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Card &amp; Wishes ({item.wishCount})</span>
                      </button>
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => handleOpenBirthdayEvent(item.employee.id, true)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold transition-colors inline-flex items-center gap-1"
                        >
                          <Send className="w-3 h-3" />
                          <span>Wish {firstName}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* PRIMARY EXPERIENCE 2: EXISTING CELEBRATIONS & BIRTHDAYS GALLERY     */}
      {/* =================================================================== */}
      {primarySection === 'celebrations' && (
        <div className="space-y-6" data-testid="celebrations-gallery-view">
          {/* Existing Filter Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'All Celebrations', count: dynamicBirthdays.length + nonBirthdayCelebrations.length },
                { id: 'today', label: "Today's Birthdays", count: todaysBirthdays.length },
                { id: 'birthdays', label: 'Employee Birthdays', count: dynamicBirthdays.length },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors flex items-center gap-1.5 ${
                  activeTab === tab.id
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.2 rounded ${
                    activeTab === tab.id
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

      {/* Today's Birthday Spotlight Banner (when active employees have birthday today) */}
      {todaysBirthdays.length > 0 && (
        <div
          data-testid="today-birthdays-banner"
          className="bg-emerald-50/70 dark:bg-emerald-950/30 p-4 rounded-2xl border border-emerald-200 dark:border-emerald-800/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <Cake className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  🎂 Birthday Today ({todaysBirthdays.length})
                </span>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5">
                {todaysBirthdays.map((b) => `${b.employee.fullName} (${b.employee.id})`).join(', ')} — click to view birthday wishes or send yours!
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {todaysBirthdays.map((b) => {
              const isSelf = authenticatedSender.employeeId === b.employee.id;
              const firstName = b.employee.fullName.split(' ')[0];
              return (
                <button
                  key={b.eventId}
                  type="button"
                  onClick={() => handleOpenBirthdayEvent(b.employee.id, false)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
                >
                  <MessageSquareHeart className="w-3.5 h-3.5" />
                  <span>{isSelf ? `View My Wishes (${b.wishCount})` : `Wish ${firstName}`}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Employee Birthdays Grid (Dynamic from Canonical Employee Master) */}
      <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Cake className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>
                {activeTab === 'today' ? "Today's Employee Birthdays" : 'Employee Birthdays'}
              </span>
              <span className="text-xs font-normal text-slate-400">
                ({displayedBirthdays.length})
              </span>
            </h3>
          </div>

          {displayedBirthdays.length === 0 ? (
            <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center text-xs text-slate-500 dark:text-slate-400">
              No employee birthdays scheduled for this filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {displayedBirthdays.map((item) => {
                const isSelf = authenticatedSender.employeeId === item.employee.id;
                const firstName = item.employee.fullName.split(' ')[0];
                return (
                  <div
                    key={item.eventId}
                    data-testid={`birthday-card-${item.employee.id}`}
                    data-employee-id={item.employee.id}
                    data-record-id={item.eventId}
                    className={`p-5 rounded-2xl border bg-white dark:bg-slate-900 shadow-xs flex items-center gap-4 text-xs transition-colors ${
                      item.isToday
                        ? 'border-emerald-300 dark:border-emerald-700 ring-1 ring-emerald-500/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <img
                      src={item.employee.avatarUrl}
                      alt={item.employee.fullName}
                      className="w-16 h-16 rounded-2xl object-cover border-2 border-emerald-500/50 shadow-sm shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                          <Cake className="w-3 h-3" />
                          {item.isToday
                            ? 'Birthday Today'
                            : item.isTomorrow
                            ? 'Birthday Tomorrow'
                            : 'Birthday'}
                        </span>
                        <span className="font-mono text-[10px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                          {item.employee.id}
                        </span>
                      </div>

                      <h4 className="font-bold text-sm text-slate-900 dark:text-white mt-1 truncate">
                        {item.employee.fullName}
                      </h4>
                      <div className="text-slate-500 dark:text-slate-400 truncate">
                        {item.employee.designation} · {item.employee.department}
                      </div>
                      <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-bold mt-1">
                        Birthday: {item.dayMonthLabel}
                        {item.isToday ? ' (Today!)' : item.isTomorrow ? ' (Tomorrow)' : ''}
                      </div>

                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          data-testid={`open-birthday-event-${item.employee.id}`}
                          onClick={() => handleOpenBirthdayEvent(item.employee.id, false)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors inline-flex items-center gap-1"
                        >
                          <MessageSquareHeart className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>
                            Wishes ({item.wishCount})
                          </span>
                        </button>

                        {!isSelf && (
                          <button
                            type="button"
                            data-testid={`quick-wish-btn-${item.employee.id}`}
                            onClick={() => handleOpenBirthdayEvent(item.employee.id, true)}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold transition-colors inline-flex items-center gap-1"
                          >
                            <Send className="w-3 h-3" />
                            <span>Wish {firstName}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

      {/* Existing Work Anniversaries & Cultural Milestones */}
      {showAnniversariesSection && nonBirthdayCelebrations.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Award className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Work Anniversaries &amp; Milestones</span>
            <span className="text-xs font-normal text-slate-400">
              ({nonBirthdayCelebrations.length})
            </span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {nonBirthdayCelebrations.map((item) => (
              <div
                key={item.id}
                data-employee-id={item.employeeId || ''}
                data-record-id={item.id}
                className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs flex items-center gap-4 text-xs"
              >
                <img
                  src={item.avatarUrl}
                  alt={item.employeeName}
                  className="w-16 h-16 rounded-2xl object-cover border-2 border-emerald-500/50 shadow-sm shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                    <Award className="w-3 h-3" />
                    {item.type}
                  </span>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white mt-1 truncate">
                    {item.employeeName}
                  </h4>
                  <div className="text-slate-500 dark:text-slate-400 truncate">
                    {item.designation} · {item.department}
                  </div>
                  <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 font-bold mt-1">
                    Date: {item.date}{' '}
                    {item.yearsOfService ? `(${item.yearsOfService} Years of Service Milestone)` : ''}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
        </div>
      )}

      {/* =================================================================== */}
      {/* BIRTHDAY EVENT DETAIL MODAL (Existing Clean Enterprise Modal Style) */}
      {/* =================================================================== */}
      {selectedBirthdayEvent && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={handleCloseBirthdayEvent}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedBirthdayEvent.employee.fullName}'s Birthday`}
            data-testid="birthday-event-modal"
            data-birthday-employee-id={selectedBirthdayEvent.employee.id}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
                  <Cake className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                    🎂 {selectedBirthdayEvent.employee.fullName}&apos;s Birthday
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Company Calendar · Event ID:{' '}
                    <span className="font-mono">{selectedBirthdayEvent.eventId}</span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCloseBirthdayEvent}
                aria-label="Close birthday event modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 overflow-y-auto space-y-5">
              {/* Canonical Employee Details Card */}
              <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <img
                    src={selectedBirthdayEvent.employee.avatarUrl}
                    alt={selectedBirthdayEvent.employee.fullName}
                    className="w-14 h-14 rounded-2xl object-cover border-2 border-emerald-500/60 shrink-0"
                  />
                  <div className="min-w-0 space-y-0.5 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-sm text-slate-900 dark:text-white">
                        {selectedBirthdayEvent.employee.fullName}
                      </span>
                      <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                        {selectedBirthdayEvent.employee.id}
                      </span>
                      {selectedBirthdayEvent.isToday && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          Today
                        </span>
                      )}
                    </div>
                    <div className="text-slate-600 dark:text-slate-300 flex items-center gap-1.5 truncate">
                      <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">
                        {selectedBirthdayEvent.employee.department} ·{' '}
                        {selectedBirthdayEvent.employee.designation}
                      </span>
                    </div>
                    <div className="text-emerald-700 dark:text-emerald-400 font-semibold font-mono text-[11px]">
                      Birthday: {selectedBirthdayEvent.dayMonthLabel}
                    </div>
                  </div>
                </div>

                {canSendWishToSelected && (
                  <button
                    type="button"
                    data-testid="open-wish-modal-btn"
                    onClick={() => {
                      setWishError(null);
                      setWishMessage('');
                      setSelectedWishTemplateId('');
                      setIsWishModalOpen(true);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 shrink-0 shadow-xs"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Wish {selectedBirthdayEvent.employee.fullName.split(' ')[0]}</span>
                  </button>
                )}
              </div>

              {/* Generated Birthday Card (Immutable Historical Snapshot or Live Default Template Preview) */}
              {(selectedBirthdayCardRecord || selectedPreviewTemplate) && (
                <div className="space-y-2.5" data-testid="birthday-event-card-section">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span>
                        {selectedBirthdayCardRecord
                          ? 'Generated Birthday Card'
                          : 'Birthday Card Preview'}
                      </span>
                    </h4>

                    {selectedBirthdayCardRecord ? (
                      <span className="text-[10.5px] font-medium px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                        Template Used: {selectedBirthdayCardRecord.templateName} (
                        {selectedBirthdayCardRecord.templateId}) · {selectedBirthdayCardRecord.source}
                      </span>
                    ) : (
                      <span className="text-[10.5px] font-medium px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        Preview via {selectedPreviewTemplate?.name}
                      </span>
                    )}
                  </div>

                  {selectedBirthdayCardRecord ? (
                    <BirthdayCardPreview
                      designConfig={selectedBirthdayCardRecord.designConfigSnapshot}
                      backgroundImage={selectedBirthdayCardRecord.backgroundImageSnapshot}
                      logo={selectedBirthdayCardRecord.logoSnapshot}
                      message={selectedBirthdayCardRecord.renderedMessage}
                      isPreRendered
                      employee={selectedBirthdayEvent.employee}
                      templateName={selectedBirthdayCardRecord.templateName}
                      templateId={selectedBirthdayCardRecord.templateId}
                      showActions
                      testId="birthday-event-saved-card"
                    />
                  ) : (
                    selectedPreviewTemplate && (
                      <BirthdayCardPreview
                        designConfig={selectedPreviewTemplate.designConfig}
                        backgroundImage={selectedPreviewTemplate.backgroundImage}
                        logo={selectedPreviewTemplate.logo}
                        message={selectedPreviewTemplate.message}
                        employee={selectedBirthdayEvent.employee}
                        templateName={selectedPreviewTemplate.name}
                        templateId={selectedPreviewTemplate.id}
                        showActions
                        testId="birthday-event-live-card"
                      />
                    )
                  )}

                  {canManageTemplates && (
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 flex-wrap">
                        <label
                          htmlFor="event-card-template-select"
                          className="text-[11px] font-semibold text-slate-600 dark:text-slate-300"
                        >
                          Template:
                        </label>
                        <select
                          id="event-card-template-select"
                          data-testid="event-card-template-select"
                          value={selectedCardTemplateId || activeDefaultBirthdayTemplate?.id || ''}
                          onChange={(e) => setSelectedCardTemplateId(e.target.value)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] text-slate-800 dark:text-slate-100"
                        >
                          {birthdayTemplates
                            .filter((t) => t.status === 'Active')
                            .map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                                {t.isDefault ? ' (Default)' : ''}
                              </option>
                            ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        data-testid="generate-birthday-card-btn"
                        onClick={() =>
                          generateBirthdayCardForEvent({
                            employeeId: selectedBirthdayEvent.employee.id,
                            year: currentYear,
                            templateId:
                              selectedCardTemplateId || activeDefaultBirthdayTemplate?.id,
                            generatedBy: authenticatedSender.name,
                            source: 'Manual',
                            forceRegenerate: Boolean(selectedBirthdayCardRecord),
                          })
                        }
                        className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold transition-colors inline-flex items-center gap-1"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>
                          {selectedBirthdayCardRecord
                            ? 'Regenerate Card with Selected Template'
                            : 'Generate & Save Birthday Card'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Birthday Wishes List */}
              <div className="space-y-3" data-testid="birthday-wishes-list">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <MessageSquareHeart className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>🎉 Birthday Wishes ({selectedEventWishes.length})</span>
                  </h4>
                  <span className="text-[11px] text-slate-400 font-mono">
                    Year {currentYear}
                  </span>
                </div>

                {selectedEventWishes.length === 0 ? (
                  <div className="p-6 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 text-center space-y-2">
                    <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      No birthday wishes posted yet.
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {canSendWishToSelected
                        ? `Be the first to wish ${selectedBirthdayEvent.employee.fullName.split(' ')[0]} a Happy Birthday!`
                        : 'Wishes from your colleagues will appear here as soon as they are sent.'}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {selectedEventWishes.map((wish) => (
                      <div
                        key={wish.id}
                        data-testid={`birthday-wish-item-${wish.id}`}
                        data-sender-employee-id={wish.senderEmployeeId}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-start gap-3 text-xs"
                      >
                        {wish.senderAvatarUrl ? (
                          <img
                            src={wish.senderAvatarUrl}
                            alt={wish.senderName}
                            className="w-9 h-9 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0">
                            {getInitials(wish.senderName)}
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-slate-900 dark:text-white">
                                  {wish.senderName}
                                </span>
                                <span className="font-mono text-[10px] text-slate-400">
                                  {wish.senderEmployeeId}
                                </span>
                                {wish.senderDepartment && (
                                  <span className="text-[10px] text-slate-400 truncate">
                                    · {wish.senderDepartment}
                                  </span>
                                )}
                                {wish.templateName && (
                                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                    {wish.templateName}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-400 mt-0.5">
                                {formatWishTimestamp(wish.createdAt)}
                              </div>
                            </div>

                            {canModerateWishes && (
                              <button
                                type="button"
                                onClick={() => deleteBirthdayWish(wish.id, authenticatedSender.name)}
                                title="Remove birthday wish"
                                aria-label={`Remove wish from ${wish.senderName}`}
                                className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <p className="text-xs text-slate-700 dark:text-slate-200 mt-2 leading-relaxed whitespace-pre-wrap">
                            {wish.message}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>
                  Viewing as <strong className="text-slate-700 dark:text-slate-200">{authenticatedSender.name}</strong> ({authenticatedSender.employeeId})
                </span>
              </span>
              <button
                type="button"
                onClick={handleCloseBirthdayEvent}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SEND BIRTHDAY WISH MODAL                                            */}
      {/* =================================================================== */}
      {selectedBirthdayEvent && isWishModalOpen && canSendWishToSelected && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setIsWishModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Send Birthday Wish to ${selectedBirthdayEvent.employee.fullName}`}
            data-testid="send-wish-modal"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Cake className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Send Birthday Wish</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  To: {selectedBirthdayEvent.employee.fullName} ({selectedBirthdayEvent.employee.id})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsWishModalOpen(false)}
                aria-label="Close send wish modal"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitWish} className="p-5 space-y-4">
              <div className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 rounded-lg border border-slate-200/80 dark:border-slate-700">
                Posting as:{' '}
                <strong className="text-slate-800 dark:text-slate-200">
                  {authenticatedSender.name}
                </strong>{' '}
                <span className="font-mono">({authenticatedSender.employeeId})</span>
              </div>

              {wishMessageTemplates.length > 0 && (
                <div>
                  <label
                    htmlFor="birthday-wish-template-select"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
                  >
                    Quick-fill from Birthday Template (Optional)
                  </label>
                  <select
                    id="birthday-wish-template-select"
                    data-testid="birthday-wish-template-select"
                    value={selectedWishTemplateId}
                    onChange={(e) => {
                      const tplId = e.target.value;
                      setSelectedWishTemplateId(tplId);
                      if (!tplId) return;
                      const tpl = wishMessageTemplates.find((t) => t.id === tplId);
                      if (!tpl) return;
                      const rendered = renderBirthdayMessage(
                        tpl.message,
                        resolveEmployeeBirthdayContext(
                          selectedBirthdayEvent.employee,
                          tpl.designConfig.companyDisplayName || 'ZKC INDIA'
                        )
                      );
                      setWishMessage(rendered);
                      if (wishError) setWishError(null);
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500"
                  >
                    <option value="">Write custom birthday message...</option>
                    {wishMessageTemplates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name} ({tpl.type})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label
                  htmlFor="birthday-wish-textarea"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5"
                >
                  Message
                </label>
                <textarea
                  id="birthday-wish-textarea"
                  data-testid="birthday-wish-input"
                  rows={4}
                  autoFocus
                  value={wishMessage}
                  onChange={(e) => {
                    setWishMessage(e.target.value);
                    if (wishError) setWishError(null);
                  }}
                  placeholder="Write a birthday wish..."
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 resize-none"
                />
                {wishError && (
                  <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">{wishError}</p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsWishModalOpen(false)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="birthday-wish-submit-btn"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5 shadow-xs"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Send Wish</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* ADD / EDIT HOLIDAY MODAL (Shared by Calendar & Holidays & Festivals)*/}
      {/* =================================================================== */}
      {holidayModalOpen && (editingHolidayId ? canEditHoliday : canCreateHoliday) && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/55 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setHolidayModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingHolidayId ? 'Edit Holiday' : 'Add Holiday'}
            data-testid="holiday-form-modal"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <CalendarDays className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>{editingHolidayId ? 'Edit Holiday / Festival' : 'Add Holiday / Festival'}</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Changes sync instantly across Company Calendar, Holidays &amp; Festivals, and Attendance.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHolidayModalOpen(false)}
                aria-label="Close holiday modal"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveHolidaySubmit} className="p-5 overflow-y-auto space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Holiday / Festival Name *
                  </label>
                  <input
                    type="text"
                    data-testid="holiday-form-name"
                    value={holName}
                    onChange={(e) => {
                      setHolName(e.target.value);
                      if (holFormError) setHolFormError(null);
                    }}
                    placeholder="e.g., ZKC Annual Foundation Day"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Date *
                  </label>
                  <input
                    type="date"
                    data-testid="holiday-form-date"
                    value={holDate}
                    onChange={(e) => {
                      setHolDate(e.target.value);
                      if (holFormError) setHolFormError(null);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Holiday Type *
                  </label>
                  <select
                    data-testid="holiday-form-type"
                    value={holType}
                    onChange={(e) => setHolType(e.target.value as HolidayType)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    {HOLIDAY_TYPE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Applicable Branch
                  </label>
                  <select
                    data-testid="holiday-form-branch"
                    value={holBranch}
                    onChange={(e) => setHolBranch(e.target.value as BranchLocation | 'all')}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    {(Object.keys(BRANCH_LABELS) as (BranchLocation | 'all')[]).map((bKey) => (
                      <option key={bKey} value={bKey}>
                        {BRANCH_LABELS[bKey]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Department
                  </label>
                  <select
                    data-testid="holiday-form-department"
                    value={holDepartment}
                    onChange={(e) => setHolDepartment(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="All">All Departments</option>
                    {canonicalDepartments.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Status
                  </label>
                  <select
                    data-testid="holiday-form-status"
                    value={holStatus}
                    onChange={(e) =>
                      setHolStatus(e.target.value as 'auto' | 'Observed' | 'Upcoming')
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  >
                    <option value="auto">Auto (Observed / Upcoming by Date)</option>
                    <option value="Upcoming">Upcoming</option>
                    <option value="Observed">Observed</option>
                  </select>
                </div>

                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-200 cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="holiday-form-recurring"
                      checked={holRecurringAnnual}
                      onChange={(e) => setHolRecurringAnnual(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span className="font-medium">Recur annually on this date</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Applicable Employees
                </label>
                <input
                  type="text"
                  data-testid="holiday-form-employees"
                  value={holApplicableEmployees}
                  onChange={(e) => setHolApplicableEmployees(e.target.value)}
                  placeholder="All Employees"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  data-testid="holiday-form-description"
                  value={holDescription}
                  onChange={(e) => setHolDescription(e.target.value)}
                  placeholder="Brief holiday or festival details..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white resize-none focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Remarks (Optional)
                </label>
                <input
                  type="text"
                  data-testid="holiday-form-remarks"
                  value={holRemarks}
                  onChange={(e) => setHolRemarks(e.target.value)}
                  placeholder="Optional administrative remarks"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              {holFormError && (
                <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {holFormError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setHolidayModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="holiday-form-submit-btn"
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center gap-1.5 shadow-xs"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{editingHolidayId ? 'Save Changes' : 'Add Holiday'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* DELETE HOLIDAY CONFIRMATION MODAL                                   */}
      {/* =================================================================== */}
      {deletingHoliday && canDeleteHoliday && (
        <div
          className="fixed inset-0 z-[65] bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setDeletingHoliday(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Delete Holiday Confirmation"
            data-testid="holiday-delete-modal"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-rose-50/60 dark:bg-rose-950/30 flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Delete Holiday
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  This removes the holiday from Company Calendar and logs an audit record.
                </p>
              </div>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-slate-700 dark:text-slate-200">
                Are you sure you want to delete{' '}
                <strong className="text-slate-900 dark:text-white">{deletingHoliday.name}</strong>{' '}
                (<span className="font-mono">{deletingHoliday.date}</span>)?
              </p>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setDeletingHoliday(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-testid="holiday-delete-confirm-btn"
                  onClick={handleConfirmDeleteHoliday}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold inline-flex items-center gap-1.5 shadow-xs"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Holiday</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
