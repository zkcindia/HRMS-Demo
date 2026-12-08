import React, { useEffect, useState } from 'react';
import {
  BirthdayCardDesignConfig,
  Employee,
} from '../../types/hrms';
import {
  BirthdayPreviewSubject,
  COMPANY_DEFAULT_NAME,
  getEmployeeInitials,
  renderBirthdayMessage,
  resolveEmployeeBirthdayContext,
  resolvePreviewBirthdayContext,
} from '../../utils/birthdayTemplateEngine';
import { formatBirthdayMonthDay } from '../../utils/birthdayHelpers';
import { getBranchNameById } from '../../utils/branchMaster';
import { ZKC_LOGO_SRC } from '../common/ZkcLogo';
import {
  Building2,
  Cake,
  Calendar,
  Download,
  MapPin,
  Printer,
  Sparkles,
} from 'lucide-react';

export interface BirthdayCardPreviewProps {
  designConfig: BirthdayCardDesignConfig;
  backgroundImage?: string;
  logo?: string;
  /** Either raw template message (rendered dynamically) or already-rendered snapshot message */
  message: string;
  isPreRendered?: boolean;
  /** Pass either a canonical Employee or a BirthdayPreviewSubject */
  employee?: Employee;
  previewSubject?: BirthdayPreviewSubject;
  templateName?: string;
  templateId?: string;
  compact?: boolean;
  showActions?: boolean;
  testId?: string;
}

function isLightCardTheme(designConfig: BirthdayCardDesignConfig, hasBgImage: boolean): boolean {
  if (hasBgImage) return false;
  return (
    designConfig.decorativeTheme === 'minimal-clean' ||
    designConfig.textColor.toLowerCase() === '#0f172a'
  );
}

export const BirthdayCardPreview: React.FC<BirthdayCardPreviewProps> = ({
  designConfig,
  backgroundImage,
  logo,
  message,
  isPreRendered = false,
  employee,
  previewSubject,
  templateName,
  templateId,
  compact = false,
  showActions = false,
  testId = 'birthday-card-preview',
}) => {
  const [avatarFailed, setAvatarFailed] = useState(false);

  const subjectName = employee?.fullName || previewSubject?.fullName || 'Employee Name';
  const subjectDepartment = employee?.department || previewSubject?.department || 'Department';
  const subjectDesignation = employee?.designation || previewSubject?.designation || 'Designation';
  const subjectBranch = employee
    ? getBranchNameById(employee.branch, employee.branchName)
    : previewSubject?.branchName || 'Head Office';
  const subjectBirthdayDate = employee
    ? formatBirthdayMonthDay(employee.dob)
    : previewSubject?.birthdayDate || 'Birthday';
  const subjectAvatarUrl = employee?.avatarUrl || previewSubject?.avatarUrl || '';
  const isSample = Boolean(!employee && previewSubject?.isSamplePreview);

  useEffect(() => {
    setAvatarFailed(false);
  }, [subjectAvatarUrl, subjectName]);

  const companyName = designConfig.companyDisplayName || COMPANY_DEFAULT_NAME;

  const renderedText = isPreRendered
    ? message
    : employee
    ? renderBirthdayMessage(message, resolveEmployeeBirthdayContext(employee, companyName))
    : previewSubject
    ? renderBirthdayMessage(message, resolvePreviewBirthdayContext(previewSubject, companyName))
    : message;

  const hasBackgroundImage = Boolean(
    designConfig.backgroundStyle === 'image' && backgroundImage
  );
  const lightTheme = isLightCardTheme(designConfig, hasBackgroundImage);

  const nameAlignClass =
    designConfig.namePosition === 'center'
      ? 'text-center items-center'
      : designConfig.namePosition === 'right'
      ? 'text-right items-end'
      : 'text-left items-start';

  const messageAlignClass =
    designConfig.messagePosition === 'center'
      ? 'text-center'
      : designConfig.messagePosition === 'right'
      ? 'text-right'
      : 'text-left';

  const layoutDirectionClass =
    designConfig.photoPosition === 'top'
      ? 'flex-col items-center'
      : designConfig.photoPosition === 'right'
      ? 'flex-col sm:flex-row-reverse items-center sm:items-start'
      : 'flex-col sm:flex-row items-center sm:items-start';

  const handleDownloadGreeting = () => {
    const lines = [
      `${companyName} — ${designConfig.headerBadgeText || 'HAPPY BIRTHDAY'}`,
      '====================================================',
      `Employee: ${subjectName}${employee ? ` (${employee.id})` : ''}`,
      `Designation: ${subjectDesignation}`,
      `Department: ${subjectDepartment}`,
      `Branch: ${subjectBranch}`,
      `Birthday Date: ${subjectBirthdayDate}`,
      templateName ? `Template: ${templateName}${templateId ? ` (${templateId})` : ''}` : '',
      '----------------------------------------------------',
      renderedText,
      '====================================================',
    ]
      .filter(Boolean)
      .join('\n');

    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeName = subjectName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.setAttribute('download', `birthday-card-${safeName}.txt`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePrintCard = () => {
    window.print();
  };

  const showPhotoImg = Boolean(subjectAvatarUrl && !avatarFailed);
  const initials = getEmployeeInitials(subjectName);

  const cardSurfaceStyle: React.CSSProperties = hasBackgroundImage
    ? {
        backgroundImage: `linear-gradient(135deg, rgba(15, 23, 42, 0.72), rgba(6, 78, 59, 0.65)), url(${backgroundImage})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        color: '#ffffff',
      }
    : {
        background: designConfig.backgroundGradient,
        color: designConfig.textColor || '#ffffff',
      };

  return (
    <div className="space-y-2.5">
      <div
        data-testid={testId}
        style={cardSurfaceStyle}
        className={`relative overflow-hidden rounded-2xl border shadow-sm transition-all ${
          lightTheme
            ? 'border-slate-200 dark:border-slate-700'
            : 'border-slate-800/40'
        } ${compact ? 'p-4' : 'p-6'}`}
      >
        {/* Decorative Birthday Elements */}
        {designConfig.showDecorations && (
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            <div
              className="absolute -top-10 -right-10 w-36 h-36 rounded-full opacity-20 blur-xl"
              style={{ backgroundColor: designConfig.accentColor }}
            />
            <div
              className="absolute -bottom-12 -left-10 w-40 h-40 rounded-full opacity-15 blur-xl"
              style={{ backgroundColor: designConfig.accentColor }}
            />
            {designConfig.decorativeTheme === 'celebration-confetti' && (
              <>
                <span
                  className="absolute top-4 right-14 w-2 h-2 rounded-full opacity-70"
                  style={{ backgroundColor: designConfig.accentColor }}
                />
                <span
                  className="absolute top-9 right-8 w-1.5 h-3 rotate-45 rounded-xs opacity-60"
                  style={{ backgroundColor: '#34d399' }}
                />
                <span
                  className="absolute bottom-6 right-16 w-2 h-2 rotate-12 rounded-xs opacity-60"
                  style={{ backgroundColor: '#f472b6' }}
                />
              </>
            )}
          </div>
        )}

        <div className="relative z-10 space-y-4">
          {/* Card Header Bar: Company Logo + Company Name + Header Badge */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {designConfig.showCompanyLogo && (
                <span className="inline-flex items-center justify-center rounded-lg bg-white px-1.5 py-0.5 border border-slate-200/80 shadow-xs shrink-0">
                  <img
                    src={logo || ZKC_LOGO_SRC}
                    alt={companyName}
                    className={`${
                      compact ? 'h-6' : 'h-8'
                    } w-auto object-contain block`}
                  />
                </span>
              )}
              {designConfig.showCompanyName && (
                <span
                  className={`font-bold tracking-wider uppercase truncate ${
                    compact ? 'text-[10px]' : 'text-xs'
                  } ${lightTheme ? 'text-slate-800' : 'text-white/90'}`}
                >
                  {companyName}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {isSample && (
                <span
                  className={`text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 rounded border ${
                    lightTheme
                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                      : 'bg-black/30 text-amber-200 border-amber-300/30'
                  }`}
                >
                  Sample Preview
                </span>
              )}
              <span
                className={`inline-flex items-center gap-1 font-mono font-bold tracking-wider uppercase rounded-md border ${
                  compact ? 'text-[9px] px-2 py-0.5' : 'text-[10px] px-2.5 py-1'
                }`}
                style={{
                  borderColor: `${designConfig.accentColor}55`,
                  backgroundColor: lightTheme
                    ? 'rgba(5, 150, 105, 0.1)'
                    : 'rgba(255, 255, 255, 0.12)',
                  color: lightTheme ? '#047857' : designConfig.accentColor,
                }}
              >
                {designConfig.showDecorations ? (
                  <Sparkles className="w-3 h-3" />
                ) : (
                  <Cake className="w-3 h-3" />
                )}
                <span>{designConfig.headerBadgeText || 'HAPPY BIRTHDAY'}</span>
              </span>
            </div>
          </div>

          {/* Employee Photo + Identity + Message */}
          <div className={`flex gap-4 ${layoutDirectionClass}`}>
            {/* Dynamic Canonical Employee Photo with Initials Fallback */}
            <div className="shrink-0">
              {showPhotoImg ? (
                <img
                  src={subjectAvatarUrl}
                  alt={subjectName}
                  onError={() => setAvatarFailed(true)}
                  className={`${
                    compact ? 'w-14 h-14 rounded-xl' : 'w-20 h-20 rounded-2xl'
                  } object-cover shadow-md border-2`}
                  style={{ borderColor: designConfig.accentColor }}
                />
              ) : (
                <div
                  data-testid="birthday-card-avatar-fallback"
                  className={`${
                    compact ? 'w-14 h-14 rounded-xl text-base' : 'w-20 h-20 rounded-2xl text-xl'
                  } font-bold flex items-center justify-center shadow-md border-2 ${
                    lightTheme
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-white/15 text-white'
                  }`}
                  style={{ borderColor: designConfig.accentColor }}
                >
                  {initials}
                </div>
              )}
            </div>

            {/* Textual Details & Message */}
            <div className="flex-1 min-w-0 w-full space-y-2">
              <div className={`flex flex-col ${nameAlignClass}`}>
                <h4
                  className={`font-bold leading-tight ${
                    compact ? 'text-sm' : 'text-lg'
                  } ${lightTheme ? 'text-slate-900' : 'text-white'}`}
                >
                  {subjectName}
                </h4>

                {designConfig.showDepartmentDesignation && (
                  <div
                    className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 ${
                      compact ? 'text-[10px]' : 'text-xs'
                    } ${lightTheme ? 'text-slate-600' : 'text-white/80'} ${
                      designConfig.namePosition === 'center'
                        ? 'justify-center'
                        : designConfig.namePosition === 'right'
                        ? 'justify-end'
                        : 'justify-start'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="w-3 h-3 opacity-80" />
                      <span>
                        {subjectDesignation} · {subjectDepartment}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3 h-3 opacity-80" />
                      <span>{subjectBranch}</span>
                    </span>
                  </div>
                )}

                {designConfig.showBirthdayDate && (
                  <div
                    className={`inline-flex items-center gap-1 font-mono font-semibold mt-1 ${
                      compact ? 'text-[10px]' : 'text-[11px]'
                    }`}
                    style={{ color: lightTheme ? '#047857' : designConfig.accentColor }}
                  >
                    <Calendar className="w-3 h-3" />
                    <span>{subjectBirthdayDate}</span>
                  </div>
                )}
              </div>

              {/* Rendered Birthday Message */}
              <div
                className={`rounded-xl border ${
                  compact ? 'p-2.5 text-[11px]' : 'p-3.5 text-xs'
                } leading-relaxed whitespace-pre-line ${messageAlignClass} ${
                  lightTheme
                    ? 'bg-white/80 border-slate-200 text-slate-700'
                    : 'bg-black/20 border-white/15 text-white/95'
                }`}
              >
                {renderedText}
              </div>
            </div>
          </div>

          {/* Subtle Footer Metadata */}
          {!compact && templateName && (
            <div
              className={`pt-2 border-t flex flex-wrap items-center justify-between gap-2 text-[10px] ${
                lightTheme
                  ? 'border-slate-200 text-slate-500'
                  : 'border-white/15 text-white/65'
              }`}
            >
              <span>Template: {templateName}</span>
              {templateId && <span className="font-mono">{templateId}</span>}
            </div>
          )}
        </div>
      </div>

      {showActions && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleDownloadGreeting}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Download Greeting</span>
          </button>
          <button
            type="button"
            onClick={handlePrintCard}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors inline-flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Print Card</span>
          </button>
        </div>
      )}
    </div>
  );
};
