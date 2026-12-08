import {
  BirthdayCardDesignConfig,
  BirthdayDecorativeTheme,
  BirthdayTemplate,
  Employee,
} from '../types/hrms';
import { formatBirthdayMonthDay } from './birthdayHelpers';
import { getBranchNameById } from './branchMaster';

export const COMPANY_DEFAULT_NAME = 'ZKC INDIA';

export const BIRTHDAY_TEMPLATES_STORAGE_KEY = 'zkc_hrms_birthday_templates_v1';
export const BIRTHDAY_CARDS_HISTORY_STORAGE_KEY = 'zkc_hrms_birthday_cards_v1';

export interface BirthdayPlaceholderToken {
  token: string;
  label: string;
  sampleValue: string;
}

export const SUPPORTED_BIRTHDAY_PLACEHOLDERS: BirthdayPlaceholderToken[] = [
  { token: '{employeeName}', label: 'Employee Name', sampleValue: 'Aarav Kulkarni' },
  { token: '{department}', label: 'Department', sampleValue: 'Electrical Engineering' },
  { token: '{designation}', label: 'Designation', sampleValue: 'Senior Field Engineer' },
  { token: '{birthdayDate}', label: 'Birthday Date', sampleValue: '24 November' },
  { token: '{companyName}', label: 'Company Name', sampleValue: 'ZKC INDIA' },
  { token: '{branchName}', label: 'Branch Name', sampleValue: 'Lightcircle Jaidev Vihar' },
];

export interface BirthdayBackgroundPreset {
  id: string;
  label: string;
  decorativeTheme: BirthdayDecorativeTheme;
  backgroundGradient: string;
  accentColor: string;
  textColor: string;
}

export const BIRTHDAY_CARD_BACKGROUND_PRESETS: BirthdayBackgroundPreset[] = [
  {
    id: 'classic-emerald-gold',
    label: 'Classic Emerald & Gold',
    decorativeTheme: 'classic-gold',
    backgroundGradient: 'linear-gradient(135deg, #064e3b 0%, #047857 52%, #0f172a 100%)',
    accentColor: '#fbbf24',
    textColor: '#ffffff',
  },
  {
    id: 'premium-midnight-navy',
    label: 'Premium Midnight Navy',
    decorativeTheme: 'premium-navy',
    backgroundGradient: 'linear-gradient(135deg, #0b1329 0%, #1e293b 55%, #0f766e 100%)',
    accentColor: '#34d399',
    textColor: '#ffffff',
  },
  {
    id: 'corporate-slate-emerald',
    label: 'Corporate Slate & Emerald',
    decorativeTheme: 'corporate-emerald',
    backgroundGradient: 'linear-gradient(135deg, #0f172a 0%, #1e293b 65%, #065f46 100%)',
    accentColor: '#10b981',
    textColor: '#f8fafc',
  },
  {
    id: 'celebration-festive',
    label: 'Celebration Festive',
    decorativeTheme: 'celebration-confetti',
    backgroundGradient: 'linear-gradient(135deg, #1e1b4b 0%, #4c1d95 50%, #0f766e 100%)',
    accentColor: '#fde047',
    textColor: '#ffffff',
  },
  {
    id: 'minimal-executive',
    label: 'Minimal Executive Light',
    decorativeTheme: 'minimal-clean',
    backgroundGradient: 'linear-gradient(135deg, #f8fafc 0%, #ecfdf5 55%, #e2e8f0 100%)',
    accentColor: '#059669',
    textColor: '#0f172a',
  },
];

export interface BirthdayPlaceholderContext {
  employeeName: string;
  department: string;
  designation: string;
  birthdayDate: string;
  companyName: string;
  branchName: string;
}

/**
 * Sample employee data used ONLY inside Template Preview & Visual Designer.
 * Real birthday events and generated cards ALWAYS use canonical Employee Master data.
 */
export interface BirthdayPreviewSubject {
  id: string;
  fullName: string;
  department: string;
  designation: string;
  branchName: string;
  birthdayDate: string;
  avatarUrl?: string;
  isSamplePreview?: boolean;
}

export const SAMPLE_PREVIEW_EMPLOYEE: BirthdayPreviewSubject = {
  id: 'SAMPLE-PREVIEW',
  fullName: 'Aarav Kulkarni',
  department: 'Electrical Engineering & Lab',
  designation: 'Senior Field Engineer',
  branchName: 'Lightcircle Jaidev Vihar',
  birthdayDate: '24 November',
  avatarUrl: '',
  isSamplePreview: true,
};

export function createDefaultDesignConfig(
  presetId: string = 'classic-emerald-gold',
  overrides?: Partial<BirthdayCardDesignConfig>
): BirthdayCardDesignConfig {
  const preset =
    BIRTHDAY_CARD_BACKGROUND_PRESETS.find((p) => p.id === presetId) ||
    BIRTHDAY_CARD_BACKGROUND_PRESETS[0];

  return {
    backgroundStyle: 'gradient',
    backgroundGradient: preset.backgroundGradient,
    accentColor: preset.accentColor,
    textColor: preset.textColor,
    decorativeTheme: preset.decorativeTheme,
    showDecorations: true,
    showCompanyLogo: true,
    photoPosition: 'left',
    namePosition: 'left',
    messagePosition: 'left',
    showDepartmentDesignation: true,
    showBirthdayDate: true,
    showCompanyName: true,
    companyDisplayName: COMPANY_DEFAULT_NAME,
    headerBadgeText: 'HAPPY BIRTHDAY',
    ...overrides,
  };
}

/**
 * Resolves dynamic placeholder values strictly from canonical Employee Master record.
 */
export function resolveEmployeeBirthdayContext(
  employee: Employee,
  companyName: string = COMPANY_DEFAULT_NAME
): BirthdayPlaceholderContext {
  return {
    employeeName: employee.fullName,
    department: employee.department || 'General',
    designation: employee.designation || 'Team Member',
    birthdayDate: formatBirthdayMonthDay(employee.dob),
    companyName: companyName || COMPANY_DEFAULT_NAME,
    branchName: getBranchNameById(employee.branch, employee.branchName),
  };
}

export function resolvePreviewBirthdayContext(
  subject: BirthdayPreviewSubject,
  companyName: string = COMPANY_DEFAULT_NAME
): BirthdayPlaceholderContext {
  return {
    employeeName: subject.fullName,
    department: subject.department,
    designation: subject.designation,
    birthdayDate: subject.birthdayDate,
    companyName: companyName || COMPANY_DEFAULT_NAME,
    branchName: subject.branchName,
  };
}

/**
 * Pure placeholder substitution engine.
 * Never mutates the original template message.
 */
export function renderBirthdayMessage(
  templateMessage: string,
  context: BirthdayPlaceholderContext
): string {
  if (!templateMessage) return '';
  return templateMessage
    .replace(/\{employeeName\}/g, context.employeeName)
    .replace(/\{department\}/g, context.department)
    .replace(/\{designation\}/g, context.designation)
    .replace(/\{birthdayDate\}/g, context.birthdayDate)
    .replace(/\{companyName\}/g, context.companyName)
    .replace(/\{branchName\}/g, context.branchName);
}

/**
 * Returns the single active default Birthday Template for automatic birthday cards/notifications.
 * Falls back gracefully to the first Active template if none is flagged default.
 */
export function getDefaultBirthdayTemplate(
  templates: BirthdayTemplate[]
): BirthdayTemplate | null {
  if (!templates || templates.length === 0) return null;
  const activeDefault = templates.find((t) => t.isDefault && t.status === 'Active');
  if (activeDefault) return activeDefault;
  const anyDefault = templates.find((t) => t.isDefault);
  if (anyDefault) return anyDefault;
  const firstActiveCard = templates.find((t) => t.status === 'Active' && t.type === 'Birthday Card');
  if (firstActiveCard) return firstActiveCard;
  const firstActive = templates.find((t) => t.status === 'Active');
  return firstActive || templates[0];
}

/**
 * Returns active Birthday Wish Message templates (falling back to all active templates)
 * for colleagues sending wishes in Celebrations & Gallery.
 */
export function getAvailableWishMessageTemplates(
  templates: BirthdayTemplate[]
): BirthdayTemplate[] {
  const active = templates.filter((t) => t.status === 'Active');
  const wishSpecific = active.filter((t) => t.type === 'Birthday Wish Message');
  const cardTemplates = active.filter((t) => t.type === 'Birthday Card');
  return [...wishSpecific, ...cardTemplates];
}

export function getEmployeeInitials(name: string): string {
  return (name || 'E')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

/**
 * Built-in reusable starter templates seeded once into HRMSContext localStorage.
 * Zero hard-coded employee names — every template uses canonical placeholders.
 */
export function buildDefaultBirthdayTemplates(): BirthdayTemplate[] {
  const seedTs = '2026-01-01T09:00:00.000Z';
  return [
    {
      id: 'TPL-BDAY-001',
      name: 'Birthday Classic',
      type: 'Birthday Card',
      message:
        'Happy Birthday, {employeeName}! 🎉\n\nWishing you a wonderful birthday and a successful year ahead filled with happiness, good health, and continued excellence at {branchName}.\n\nWarm wishes from {companyName}.',
      designConfig: createDefaultDesignConfig('classic-emerald-gold', {
        photoPosition: 'left',
        namePosition: 'left',
        messagePosition: 'left',
        headerBadgeText: 'HAPPY BIRTHDAY',
      }),
      status: 'Active',
      isDefault: true,
      createdBy: 'HR Administration',
      createdAt: seedTs,
      updatedBy: 'HR Administration',
      updatedAt: seedTs,
    },
    {
      id: 'TPL-BDAY-002',
      name: 'Birthday Premium',
      type: 'Birthday Card',
      message:
        'Warmest Birthday Greetings, {employeeName}! ✨\n\nThank you for your inspiring dedication as {designation} in {department}. May {birthdayDate} mark the beginning of your brightest year yet!\n\nWith appreciation, {companyName}.',
      designConfig: createDefaultDesignConfig('premium-midnight-navy', {
        photoPosition: 'top',
        namePosition: 'center',
        messagePosition: 'center',
        headerBadgeText: 'CELEBRATING YOU',
      }),
      status: 'Active',
      isDefault: false,
      createdBy: 'HR Administration',
      createdAt: seedTs,
      updatedBy: 'HR Administration',
      updatedAt: seedTs,
    },
    {
      id: 'TPL-BDAY-003',
      name: 'Birthday Corporate',
      type: 'Birthday Card',
      message:
        'Happy Birthday, {employeeName}!\n\nOn behalf of everyone at {companyName} ({branchName}), we wish you a rewarding year ahead in your role as {designation}.\n\nBest regards, {companyName} Family.',
      designConfig: createDefaultDesignConfig('corporate-slate-emerald', {
        photoPosition: 'left',
        namePosition: 'left',
        messagePosition: 'left',
        headerBadgeText: 'OFFICIAL BIRTHDAY GREETING',
      }),
      status: 'Active',
      isDefault: false,
      createdBy: 'HR Administration',
      createdAt: seedTs,
      updatedBy: 'HR Administration',
      updatedAt: seedTs,
    },
    {
      id: 'TPL-BDAY-004',
      name: 'Birthday Celebration',
      type: 'Birthday Card',
      message:
        'Cheers to you on your special day, {employeeName}! 🎂🎈\n\nSending big birthday cheer to our star in {department} on {birthdayDate}. Have an unforgettable celebration!\n\n— Team {companyName}',
      designConfig: createDefaultDesignConfig('celebration-festive', {
        photoPosition: 'right',
        namePosition: 'left',
        messagePosition: 'left',
        headerBadgeText: 'BIRTHDAY CELEBRATION',
      }),
      status: 'Active',
      isDefault: false,
      createdBy: 'HR Administration',
      createdAt: seedTs,
      updatedBy: 'HR Administration',
      updatedAt: seedTs,
    },
    {
      id: 'TPL-BDAY-005',
      name: 'Birthday Minimal',
      type: 'Birthday Wish Message',
      message:
        'Happy Birthday, {employeeName}! Wishing you a wonderful year ahead filled with happiness, success, and good health. — Best wishes from {companyName} ({branchName}).',
      designConfig: createDefaultDesignConfig('minimal-executive', {
        photoPosition: 'top',
        namePosition: 'center',
        messagePosition: 'center',
        showDecorations: false,
        headerBadgeText: 'BIRTHDAY WISHES',
      }),
      status: 'Active',
      isDefault: false,
      createdBy: 'HR Administration',
      createdAt: seedTs,
      updatedBy: 'HR Administration',
      updatedAt: seedTs,
    },
  ];
}
