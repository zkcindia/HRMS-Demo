import React, { useMemo, useRef, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import {
  BirthdayCardDesignConfig,
  BirthdayTemplate,
  BirthdayTemplateStatus,
  BirthdayTemplateType,
} from '../../types/hrms';
import {
  BIRTHDAY_CARD_BACKGROUND_PRESETS,
  COMPANY_DEFAULT_NAME,
  SAMPLE_PREVIEW_EMPLOYEE,
  SUPPORTED_BIRTHDAY_PLACEHOLDERS,
  createDefaultDesignConfig,
  getDefaultBirthdayTemplate,
  renderBirthdayMessage,
  resolvePreviewBirthdayContext,
} from '../../utils/birthdayTemplateEngine';
import { BirthdayCardPreview } from './BirthdayCardPreview';
import {
  AlertTriangle,
  Check,
  Copy,
  Edit3,
  Eye,
  Image as ImageIcon,
  LayoutTemplate,
  Lock,
  MessageSquareText,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';

interface BirthdayTemplatesPanelProps {
  canManageTemplates: boolean;
  actorName: string;
}

const TEMPLATE_TYPES: BirthdayTemplateType[] = ['Birthday Card', 'Birthday Wish Message'];
const TEMPLATE_STATUSES: BirthdayTemplateStatus[] = ['Active', 'Draft', 'Inactive'];

const DEFAULT_NEW_MESSAGE =
  'Happy Birthday, {employeeName}! 🎉\n\nWishing you a wonderful year ahead filled with happiness, success, and good health as {designation} in {department} ({branchName}).\n\nWarm wishes from {companyName}.';

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export const BirthdayTemplatesPanel: React.FC<BirthdayTemplatesPanelProps> = ({
  canManageTemplates,
  actorName,
}) => {
  const {
    birthdayTemplates,
    birthdayCardHistory,
    createBirthdayTemplate,
    updateBirthdayTemplate,
    deleteBirthdayTemplate,
    setDefaultBirthdayTemplate,
  } = useHRMS();

  const [typeFilter, setTypeFilter] = useState<'all' | BirthdayTemplateType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | BirthdayTemplateStatus>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal state: Create / Edit
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [formName, setFormName] = useState('');
  const [formType, setFormType] = useState<BirthdayTemplateType>('Birthday Card');
  const [formStatus, setFormStatus] = useState<BirthdayTemplateStatus>('Active');
  const [formIsDefault, setFormIsDefault] = useState(false);
  const [formMessage, setFormMessage] = useState(DEFAULT_NEW_MESSAGE);
  const [formBackgroundImage, setFormBackgroundImage] = useState<string | undefined>(undefined);
  const [formLogo, setFormLogo] = useState<string | undefined>(undefined);
  const [formDesignConfig, setFormDesignConfig] = useState<BirthdayCardDesignConfig>(() =>
    createDefaultDesignConfig('classic-emerald-gold')
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Preview & Delete modals
  const [previewTemplate, setPreviewTemplate] = useState<BirthdayTemplate | null>(null);
  const [deletingTemplate, setDeletingTemplate] = useState<BirthdayTemplate | null>(null);

  const messageTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const activeDefaultTemplate = useMemo(
    () => getDefaultBirthdayTemplate(birthdayTemplates),
    [birthdayTemplates]
  );

  const activeCount = useMemo(
    () => birthdayTemplates.filter((t) => t.status === 'Active').length,
    [birthdayTemplates]
  );

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return birthdayTemplates.filter((t) => {
      if (typeFilter !== 'all' && t.type !== typeFilter) return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (q) {
        const hay = `${t.id} ${t.name} ${t.type} ${t.message} ${t.createdBy}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [birthdayTemplates, typeFilter, statusFilter, searchQuery]);

  const openCreateModal = () => {
    if (!canManageTemplates) return;
    setEditingTemplateId(null);
    setFormName('');
    setFormType('Birthday Card');
    setFormStatus('Active');
    setFormIsDefault(false);
    setFormMessage(DEFAULT_NEW_MESSAGE);
    setFormBackgroundImage(undefined);
    setFormLogo(undefined);
    setFormDesignConfig(createDefaultDesignConfig('classic-emerald-gold'));
    setFormError(null);
    setUploadError(null);
    setEditorOpen(true);
  };

  const openEditModal = (tpl: BirthdayTemplate) => {
    if (!canManageTemplates) return;
    setEditingTemplateId(tpl.id);
    setFormName(tpl.name);
    setFormType(tpl.type);
    setFormStatus(tpl.status);
    setFormIsDefault(tpl.isDefault);
    setFormMessage(tpl.message);
    setFormBackgroundImage(tpl.backgroundImage);
    setFormLogo(tpl.logo);
    setFormDesignConfig({ ...tpl.designConfig });
    setFormError(null);
    setUploadError(null);
    setEditorOpen(true);
  };

  const handleDuplicateTemplate = (tpl: BirthdayTemplate) => {
    if (!canManageTemplates) return;
    createBirthdayTemplate(
      {
        name: `${tpl.name} (Copy)`,
        type: tpl.type,
        message: tpl.message,
        backgroundImage: tpl.backgroundImage,
        logo: tpl.logo,
        designConfig: { ...tpl.designConfig },
        status: 'Draft',
        isDefault: false,
      },
      actorName
    );
  };

  const handleInsertPlaceholder = (token: string) => {
    const el = messageTextareaRef.current;
    if (!el) {
      setFormMessage((prev) => `${prev}${prev.endsWith(' ') || !prev ? '' : ' '}${token}`);
      return;
    }
    const start = el.selectionStart ?? formMessage.length;
    const end = el.selectionEnd ?? formMessage.length;
    const next = `${formMessage.slice(0, start)}${token}${formMessage.slice(end)}`;
    setFormMessage(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + token.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  const handleApplyPreset = (presetId: string) => {
    const preset = BIRTHDAY_CARD_BACKGROUND_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setFormDesignConfig((prev) => ({
      ...prev,
      backgroundStyle: 'gradient',
      backgroundGradient: preset.backgroundGradient,
      accentColor: preset.accentColor,
      textColor: preset.textColor,
      decorativeTheme: preset.decorativeTheme,
    }));
  };

  const handleFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'background' | 'logo'
  ) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    const maxBytes = kind === 'background' ? 2 * 1024 * 1024 : 1 * 1024 * 1024;
    if (!file.type.startsWith('image/')) {
      setUploadError('Please select a valid image file (PNG, JPG, WebP, or SVG).');
      e.target.value = '';
      return;
    }
    if (file.size > maxBytes) {
      setUploadError(
        kind === 'background'
          ? 'Background image must be 2 MB or smaller.'
          : 'Company logo must be 1 MB or smaller.'
      );
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      if (kind === 'background') {
        setFormBackgroundImage(dataUrl);
        setFormDesignConfig((prev) => ({
          ...prev,
          backgroundStyle: 'image',
        }));
      } else {
        setFormLogo(dataUrl);
        setFormDesignConfig((prev) => ({
          ...prev,
          showCompanyLogo: true,
        }));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageTemplates) return;

    const cleanName = formName.trim();
    const cleanMessage = formMessage.trim();
    if (!cleanName) {
      setFormError('Template name is required.');
      return;
    }
    if (!cleanMessage) {
      setFormError('Birthday message template cannot be empty.');
      return;
    }

    const sanitizedDesign: BirthdayCardDesignConfig = {
      ...formDesignConfig,
      backgroundStyle:
        formDesignConfig.backgroundStyle === 'image' && formBackgroundImage
          ? 'image'
          : 'gradient',
      companyDisplayName: formDesignConfig.companyDisplayName.trim() || COMPANY_DEFAULT_NAME,
      headerBadgeText: formDesignConfig.headerBadgeText.trim() || 'HAPPY BIRTHDAY',
    };

    if (editingTemplateId) {
      updateBirthdayTemplate(
        editingTemplateId,
        {
          name: cleanName,
          type: formType,
          message: cleanMessage,
          backgroundImage: formBackgroundImage,
          logo: formLogo,
          designConfig: sanitizedDesign,
          status: formIsDefault ? 'Active' : formStatus,
          isDefault: formIsDefault,
        },
        actorName
      );
    } else {
      createBirthdayTemplate(
        {
          name: cleanName,
          type: formType,
          message: cleanMessage,
          backgroundImage: formBackgroundImage,
          logo: formLogo,
          designConfig: sanitizedDesign,
          status: formIsDefault ? 'Active' : formStatus,
          isDefault: formIsDefault,
        },
        actorName
      );
    }

    setEditorOpen(false);
    setEditingTemplateId(null);
    setFormError(null);
  };

  const handleConfirmDelete = () => {
    if (!deletingTemplate || !canManageTemplates) return;
    deleteBirthdayTemplate(deletingTemplate.id, actorName);
    setDeletingTemplate(null);
  };

  return (
    <div className="space-y-5" data-testid="birthday-templates-panel">
      {/* Top Summary & Action Strip */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <LayoutTemplate className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold text-slate-900 dark:text-white text-sm">
                Birthday Templates
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Reusable birthday card &amp; message templates with dynamic employee placeholders
              </div>
            </div>
          </div>

          <div className="h-8 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block" />

          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            <div className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <span className="text-slate-500 dark:text-slate-400">Total:</span>{' '}
              <strong className="text-slate-900 dark:text-white font-mono">
                {birthdayTemplates.length}
              </strong>
            </div>
            <div className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800">
              <span className="text-emerald-700 dark:text-emerald-300">Active:</span>{' '}
              <strong className="text-emerald-800 dark:text-emerald-200 font-mono">
                {activeCount}
              </strong>
            </div>
            {activeDefaultTemplate && (
              <div
                data-testid="active-default-template-badge"
                className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 inline-flex items-center gap-1.5"
              >
                <Star className="w-3 h-3 text-amber-500 fill-amber-500" />
                <span className="text-amber-800 dark:text-amber-300">Default:</span>
                <strong className="text-slate-900 dark:text-white">
                  {activeDefaultTemplate.name}
                </strong>
              </div>
            )}
            <div className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <span className="text-slate-500 dark:text-slate-400">Cards Generated:</span>{' '}
              <strong className="text-slate-900 dark:text-white font-mono">
                {birthdayCardHistory.length}
              </strong>
            </div>
          </div>
        </div>

        {canManageTemplates ? (
          <button
            type="button"
            data-testid="create-birthday-template-btn"
            onClick={openCreateModal}
            className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1.5 shadow-xs shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Create Birthday Template</span>
          </button>
        ) : (
          <div
            data-testid="templates-readonly-notice"
            className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5 shrink-0"
          >
            <Lock className="w-3.5 h-3.5 text-slate-400" />
            <span>Read-only · Managed by HR / Admin</span>
          </div>
        )}
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'Birthday Card', 'Birthday Wish Message'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                typeFilter === t
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {t === 'all' ? 'All Types' : t}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter template status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | BirthdayTemplateStatus)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          >
            <option value="all">All Statuses</option>
            {TEMPLATE_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search templates..."
              className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-emerald-500 w-52"
            />
          </div>
        </div>
      </div>

      {/* Templates Grid */}
      {filteredTemplates.length === 0 ? (
        <div className="p-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-center text-xs text-slate-500 dark:text-slate-400">
          No birthday templates match the selected filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filteredTemplates.map((tpl) => {
            const usageCount = birthdayCardHistory.filter((c) => c.templateId === tpl.id).length;
            return (
              <div
                key={tpl.id}
                data-testid={`birthday-template-card-${tpl.id}`}
                data-template-default={tpl.isDefault ? 'true' : 'false'}
                className={`p-4 rounded-2xl border bg-white dark:bg-slate-900 shadow-xs flex flex-col justify-between gap-3.5 transition-colors ${
                  tpl.isDefault
                    ? 'border-emerald-300 dark:border-emerald-700 ring-1 ring-emerald-500/20'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="space-y-3">
                  {/* Card Meta Header */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {tpl.id}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          {tpl.type === 'Birthday Card' ? (
                            <ImageIcon className="w-3 h-3" />
                          ) : (
                            <MessageSquareText className="w-3 h-3" />
                          )}
                          <span>{tpl.type}</span>
                        </span>
                        <span
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                            tpl.status === 'Active'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950 dark:text-emerald-300 dark:border-emerald-800'
                              : tpl.status === 'Draft'
                              ? 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950 dark:text-amber-300 dark:border-amber-800'
                              : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                          }`}
                        >
                          {tpl.status}
                        </span>
                        {tpl.isDefault && (
                          <span
                            data-testid={`default-badge-${tpl.id}`}
                            className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700"
                          >
                            <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                            <span>Default Template</span>
                          </span>
                        )}
                      </div>
                      <h4 className="font-bold text-sm text-slate-900 dark:text-white mt-1.5">
                        {tpl.name}
                      </h4>
                    </div>

                    {usageCount > 0 && (
                      <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700 shrink-0">
                        Used in {usageCount} card{usageCount === 1 ? '' : 's'}
                      </span>
                    )}
                  </div>

                  {/* Compact Live Preview (using Sample Employee — never mutates template) */}
                  <BirthdayCardPreview
                    designConfig={tpl.designConfig}
                    backgroundImage={tpl.backgroundImage}
                    logo={tpl.logo}
                    message={tpl.message}
                    previewSubject={SAMPLE_PREVIEW_EMPLOYEE}
                    compact
                    testId={`template-mini-preview-${tpl.id}`}
                  />

                  {/* Raw Template Message with Placeholders */}
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 text-[11px] text-slate-600 dark:text-slate-300">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                      Template Placeholders Source
                    </div>
                    <p className="line-clamp-2 whitespace-pre-line font-mono text-[10.5px]">
                      {tpl.message}
                    </p>
                  </div>
                </div>

                {/* Footer: Audit Meta + Actions */}
                <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-400">
                    Updated by <strong className="text-slate-600 dark:text-slate-300">{tpl.updatedBy}</strong> ·{' '}
                    {formatShortDate(tpl.updatedAt)}
                  </span>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      data-testid={`preview-template-btn-${tpl.id}`}
                      onClick={() => setPreviewTemplate(tpl)}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors inline-flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Preview</span>
                    </button>

                    {canManageTemplates && !tpl.isDefault && (
                      <button
                        type="button"
                        data-testid={`set-default-template-btn-${tpl.id}`}
                        onClick={() => setDefaultBirthdayTemplate(tpl.id, actorName)}
                        className="px-2.5 py-1 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors inline-flex items-center gap-1"
                      >
                        <Star className="w-3 h-3" />
                        <span>Set Default</span>
                      </button>
                    )}

                    {canManageTemplates && (
                      <>
                        <button
                          type="button"
                          data-testid={`edit-template-btn-${tpl.id}`}
                          onClick={() => openEditModal(tpl)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          title="Edit template"
                          aria-label={`Edit ${tpl.name}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          data-testid={`duplicate-template-btn-${tpl.id}`}
                          onClick={() => handleDuplicateTemplate(tpl)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                          title="Duplicate template"
                          aria-label={`Duplicate ${tpl.name}`}
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          data-testid={`delete-template-btn-${tpl.id}`}
                          onClick={() => setDeletingTemplate(tpl)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                          title="Delete template"
                          aria-label={`Delete ${tpl.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* =================================================================== */}
      {/* CREATE / EDIT BIRTHDAY TEMPLATE MODAL (WITH LIVE VISUAL DESIGNER)   */}
      {/* =================================================================== */}
      {editorOpen && canManageTemplates && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setEditorOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editingTemplateId ? 'Edit Birthday Template' : 'Create Birthday Template'}
            data-testid="birthday-template-editor-modal"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {editingTemplateId ? 'Edit Birthday Template' : 'Create Birthday Template'}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Configure reusable birthday card visuals and dynamic message placeholders. Never hard-code employee names.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label="Close template editor"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body: Split 2-Column Designer */}
            <form onSubmit={handleSaveTemplate} className="flex-1 overflow-y-auto">
              <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
                {/* Left Column: Form Controls */}
                <div className="lg:col-span-7 space-y-4">
                  {/* Basic Template Metadata */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        Template Name *
                      </label>
                      <input
                        type="text"
                        data-testid="template-form-name"
                        value={formName}
                        onChange={(e) => {
                          setFormName(e.target.value);
                          if (formError) setFormError(null);
                        }}
                        placeholder="e.g., ZKC Executive Birthday Card"
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        Template Type *
                      </label>
                      <select
                        data-testid="template-form-type"
                        value={formType}
                        onChange={(e) => setFormType(e.target.value as BirthdayTemplateType)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      >
                        {TEMPLATE_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        Status
                      </label>
                      <select
                        data-testid="template-form-status"
                        value={formIsDefault ? 'Active' : formStatus}
                        disabled={formIsDefault}
                        onChange={(e) => setFormStatus(e.target.value as BirthdayTemplateStatus)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-60 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      >
                        {TEMPLATE_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-200">
                        <input
                          type="checkbox"
                          data-testid="template-form-default"
                          checked={formIsDefault}
                          onChange={(e) => {
                            setFormIsDefault(e.target.checked);
                            if (e.target.checked) setFormStatus('Active');
                          }}
                          className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                        />
                        <span className="font-semibold">
                          Set as Active Default Birthday Template
                        </span>
                        <span className="text-[11px] text-slate-400">
                          (Used automatically for upcoming employee birthdays)
                        </span>
                      </label>
                    </div>
                  </div>

                  {/* Message Template Editor + Dynamic Placeholders */}
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="font-bold text-slate-800 dark:text-slate-100">
                        Birthday Message Template *
                      </label>
                      <span className="text-[10px] text-slate-500">
                        Click a placeholder to insert dynamically
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {SUPPORTED_BIRTHDAY_PLACEHOLDERS.map((p) => (
                        <button
                          key={p.token}
                          type="button"
                          onClick={() => handleInsertPlaceholder(p.token)}
                          title={`Insert ${p.label} (${p.sampleValue})`}
                          className="px-2 py-1 rounded-md border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 font-mono text-[10.5px] font-semibold hover:bg-emerald-100 dark:hover:bg-emerald-900 transition-colors"
                        >
                          {p.token}
                        </button>
                      ))}
                    </div>

                    <textarea
                      ref={messageTextareaRef}
                      rows={4}
                      data-testid="template-form-message"
                      value={formMessage}
                      onChange={(e) => {
                        setFormMessage(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="Happy Birthday, {employeeName}! Wishing you a wonderful year ahead..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500 resize-y"
                    />
                  </div>

                  {/* Visual Card Designer Configuration */}
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 space-y-3.5">
                    <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center justify-between">
                      <span>Photo &amp; Card Design Configuration</span>
                      <span className="text-[10px] font-normal text-slate-400">
                        Employee photo auto-loads from Employee Master
                      </span>
                    </div>

                    {/* Built-in Background Theme Presets */}
                    <div className="space-y-1.5">
                      <label className="block font-semibold text-slate-700 dark:text-slate-200">
                        Background Design Preset
                      </label>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {BIRTHDAY_CARD_BACKGROUND_PRESETS.map((preset) => {
                          const isSelected =
                            formDesignConfig.backgroundStyle === 'gradient' &&
                            formDesignConfig.decorativeTheme === preset.decorativeTheme;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => handleApplyPreset(preset.id)}
                              className={`p-2 rounded-lg border text-left transition-all flex items-center gap-2 ${
                                isSelected
                                  ? 'border-emerald-500 ring-1 ring-emerald-500 bg-white dark:bg-slate-900'
                                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300'
                              }`}
                            >
                              <span
                                className="w-5 h-5 rounded-md shrink-0 border border-slate-300/60"
                                style={{ background: preset.backgroundGradient }}
                              />
                              <span className="text-[10.5px] font-medium text-slate-700 dark:text-slate-200 truncate">
                                {preset.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Upload Custom Background Image & Company Logo */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-2">
                        <div className="font-semibold text-slate-700 dark:text-slate-200">
                          Custom Background Image
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer inline-flex items-center gap-1.5">
                            <Upload className="w-3.5 h-3.5 text-emerald-600" />
                            <span>{formBackgroundImage ? 'Replace Image' : 'Upload Image'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => handleFileUpload(e, 'background')}
                            />
                          </label>
                          {formBackgroundImage && (
                            <button
                              type="button"
                              onClick={() => {
                                setFormBackgroundImage(undefined);
                                setFormDesignConfig((prev) => ({
                                  ...prev,
                                  backgroundStyle: 'gradient',
                                }));
                              }}
                              className="text-[11px] text-rose-600 hover:underline font-medium"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 space-y-2">
                        <div className="font-semibold text-slate-700 dark:text-slate-200">
                          Company Logo Image
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 cursor-pointer inline-flex items-center gap-1.5">
                            <Upload className="w-3.5 h-3.5 text-emerald-600" />
                            <span>{formLogo ? 'Replace Logo' : 'Upload Logo'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => handleFileUpload(e, 'logo')}
                            />
                          </label>
                          {formLogo && (
                            <button
                              type="button"
                              onClick={() => setFormLogo(undefined)}
                              className="text-[11px] text-rose-600 hover:underline font-medium"
                            >
                              Use Default
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    {uploadError && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400 font-medium">
                        {uploadError}
                      </p>
                    )}

                    {/* Header Badge & Company Name */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Header Badge Text
                        </label>
                        <input
                          type="text"
                          value={formDesignConfig.headerBadgeText}
                          onChange={(e) =>
                            setFormDesignConfig((prev) => ({
                              ...prev,
                              headerBadgeText: e.target.value,
                            }))
                          }
                          placeholder="HAPPY BIRTHDAY"
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Company Name
                        </label>
                        <input
                          type="text"
                          value={formDesignConfig.companyDisplayName}
                          onChange={(e) =>
                            setFormDesignConfig((prev) => ({
                              ...prev,
                              companyDisplayName: e.target.value,
                            }))
                          }
                          placeholder={COMPANY_DEFAULT_NAME}
                          className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                        />
                      </div>
                    </div>

                    {/* Layout Alignment Controls */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Photo Position
                        </label>
                        <select
                          value={formDesignConfig.photoPosition}
                          onChange={(e) =>
                            setFormDesignConfig((prev) => ({
                              ...prev,
                              photoPosition: e.target.value as 'left' | 'top' | 'right',
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                        >
                          <option value="left">Left</option>
                          <option value="top">Top (Centered)</option>
                          <option value="right">Right</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Name Placement
                        </label>
                        <select
                          value={formDesignConfig.namePosition}
                          onChange={(e) =>
                            setFormDesignConfig((prev) => ({
                              ...prev,
                              namePosition: e.target.value as 'left' | 'center' | 'right',
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                        >
                          <option value="left">Left</option>
                          <option value="center">Center</option>
                          <option value="right">Right</option>
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-200 mb-1">
                          Message Placement
                        </label>
                        <select
                          value={formDesignConfig.messagePosition}
                          onChange={(e) =>
                            setFormDesignConfig((prev) => ({
                              ...prev,
                              messagePosition: e.target.value as 'left' | 'center' | 'right',
                            }))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                        >
                          <option value="left">Left</option>
                          <option value="center">Center</option>
                          <option value="right">Right</option>
                        </select>
                      </div>
                    </div>

                    {/* Display Element Toggles */}
                    <div className="flex flex-wrap gap-x-4 gap-y-2 pt-1">
                      {(
                        [
                          { key: 'showDecorations', label: 'Birthday Decorations' },
                          { key: 'showCompanyLogo', label: 'Company Logo' },
                          { key: 'showCompanyName', label: 'Company Name' },
                          { key: 'showDepartmentDesignation', label: 'Department & Designation' },
                          { key: 'showBirthdayDate', label: 'Birthday Date' },
                        ] as const
                      ).map((opt) => (
                        <label
                          key={opt.key}
                          className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-200"
                        >
                          <input
                            type="checkbox"
                            checked={formDesignConfig[opt.key]}
                            onChange={(e) =>
                              setFormDesignConfig((prev) => ({
                                ...prev,
                                [opt.key]: e.target.checked,
                              }))
                            }
                            className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                          />
                          <span>{opt.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {formError && (
                    <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                      {formError}
                    </p>
                  )}
                </div>

                {/* Right Column: Live Real-Time Preview */}
                <div className="lg:col-span-5 space-y-3">
                  <div className="sticky top-0 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold uppercase tracking-wider text-[11px] text-slate-600 dark:text-slate-300">
                        Live Template Preview
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        Sample Employee Data
                      </span>
                    </div>

                    <BirthdayCardPreview
                      designConfig={formDesignConfig}
                      backgroundImage={formBackgroundImage}
                      logo={formLogo}
                      message={formMessage}
                      previewSubject={SAMPLE_PREVIEW_EMPLOYEE}
                      templateName={formName || 'Untitled Birthday Template'}
                      testId="template-editor-live-preview"
                    />

                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 space-y-1.5 text-[11px]">
                      <div className="font-semibold text-slate-700 dark:text-slate-200">
                        Rendered Sample Message
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                        {renderBirthdayMessage(
                          formMessage,
                          resolvePreviewBirthdayContext(
                            SAMPLE_PREVIEW_EMPLOYEE,
                            formDesignConfig.companyDisplayName || COMPANY_DEFAULT_NAME
                          )
                        )}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="template-form-submit-btn"
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{editingTemplateId ? 'Save Template Changes' : 'Save Birthday Template'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* FULL TEMPLATE PREVIEW MODAL                                         */}
      {/* =================================================================== */}
      {previewTemplate && (
        <div
          className="fixed inset-0 z-[65] bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setPreviewTemplate(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Preview ${previewTemplate.name}`}
            data-testid="birthday-template-preview-modal"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Eye className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>{previewTemplate.name}</span>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {previewTemplate.id}
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Rendered preview using sample employee data · Original template placeholders remain reusable
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewTemplate(null)}
                aria-label="Close preview modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <BirthdayCardPreview
                designConfig={previewTemplate.designConfig}
                backgroundImage={previewTemplate.backgroundImage}
                logo={previewTemplate.logo}
                message={previewTemplate.message}
                previewSubject={SAMPLE_PREVIEW_EMPLOYEE}
                templateName={previewTemplate.name}
                templateId={previewTemplate.id}
                testId="birthday-template-full-preview"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Raw Template Source
                  </div>
                  <p className="font-mono text-[11px] text-slate-700 dark:text-slate-200 whitespace-pre-line">
                    {previewTemplate.message}
                  </p>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                    Dynamic Placeholder Resolution
                  </div>
                  <div className="space-y-1 text-[11px]">
                    {SUPPORTED_BIRTHDAY_PLACEHOLDERS.map((p) => (
                      <div key={p.token} className="flex items-center justify-between gap-2">
                        <span className="font-mono text-emerald-700 dark:text-emerald-400">
                          {p.token}
                        </span>
                        <span className="text-slate-600 dark:text-slate-300 truncate">
                          {p.sampleValue}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-end gap-2">
              {canManageTemplates && !previewTemplate.isDefault && (
                <button
                  type="button"
                  onClick={() => {
                    setDefaultBirthdayTemplate(previewTemplate.id, actorName);
                    setPreviewTemplate(null);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Star className="w-3.5 h-3.5" />
                  <span>Set as Default</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setPreviewTemplate(null)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* DELETE TEMPLATE CONFIRMATION MODAL                                  */}
      {/* =================================================================== */}
      {deletingTemplate && canManageTemplates && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setDeletingTemplate(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Delete Birthday Template"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-rose-50/60 dark:bg-rose-950/30 flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-rose-100 dark:bg-rose-950 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Delete Birthday Template
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Past generated birthday cards remain safely preserved in history.
                </p>
              </div>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p className="text-slate-700 dark:text-slate-200">
                Are you sure you want to delete{' '}
                <strong className="text-slate-900 dark:text-white">{deletingTemplate.name}</strong>{' '}
                (<span className="font-mono">{deletingTemplate.id}</span>)?
              </p>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setDeletingTemplate(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-testid="confirm-delete-template-btn"
                  onClick={handleConfirmDelete}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold inline-flex items-center gap-1.5 shadow-xs"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Template</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
