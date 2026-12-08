import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import {
  DocumentCategory,
  DocumentFileAsset,
  VaultDocumentRecord,
} from '../../types/hrms';
import {
  getOnboardingDocumentDisplayStatus,
  initialDocumentCategories,
  isOnboardingDocumentSatisfied,
} from '../../data/vaultDocumentsData';
import {
  Upload,
  Eye,
  RefreshCw,
  Download,
  CheckCircle2,
  XCircle,
  X,
  FileText,
  AlertCircle,
  CreditCard,
  Building2,
  Briefcase,
  GraduationCap,
  MailCheck,
  ShieldAlert,
  Paperclip,
  Trash2,
  Search,
  Save,
} from 'lucide-react';

import {
  persistDocumentFile,
  resolveDocumentDisplayUrl,
} from '../../utils/documentBlobStore';

interface OnboardingDocumentVaultProps {
  employeeId?: string;
  onChecklistUpdated?: () => void;
  readOnly?: boolean;
}

const ACCEPTED_FILE_TYPES = '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx';
const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024;

const getCategoryIcon = (iconName?: string) => {
  switch (iconName) {
    case 'CreditCard':
      return CreditCard;
    case 'Building2':
      return Building2;
    case 'Briefcase':
      return Briefcase;
    case 'GraduationCap':
      return GraduationCap;
    case 'MailCheck':
      return MailCheck;
    case 'ShieldAlert':
      return ShieldAlert;
    case 'Paperclip':
      return Paperclip;
    default:
      return FileText;
  }
};

const formatFileSize = (bytes?: number) => {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export const OnboardingDocumentVault: React.FC<OnboardingDocumentVaultProps> = ({
  employeeId,
  onChecklistUpdated,
  readOnly = false,
}) => {
  const {
    employees,
    vaultDocuments,
    documentCategories,
    activeRole,
    uploadVaultDocument,
    verifyVaultDocument,
    rejectVaultDocument,
    removeVaultDocument,
    syncExtractedDataToEmployeeProfile,
    showToast,
  } = useHRMS();

  const currentEmployee = useMemo(() => {
    if (employeeId) {
      return employees.find((e) => e.id === employeeId) || employees[0];
    }
    return employees[0];
  }, [employees, employeeId]);

  const categories: DocumentCategory[] = useMemo(() => {
    return documentCategories.length > 0 ? documentCategories : initialDocumentCategories;
  }, [documentCategories]);

  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    () => categories[0]?.id || 'cat-aadhaar'
  );
  const [categorySearch, setCategorySearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'required' | 'optional' | 'uploaded'>('all');
  const [isDragging, setIsDragging] = useState(false);

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId) || categories[0],
    [categories, selectedCategoryId]
  );

  const employeeDocsMap = useMemo(() => {
    const map = new Map<string, VaultDocumentRecord>();
    if (!currentEmployee) return map;
    for (const doc of vaultDocuments) {
      if (doc.employeeId === currentEmployee.id && !map.has(doc.categoryId)) {
        map.set(doc.categoryId, doc);
      }
    }
    return map;
  }, [vaultDocuments, currentEmployee]);

  const selectedDoc = selectedCategory ? employeeDocsMap.get(selectedCategory.id) : undefined;
  const selectedStatus = getOnboardingDocumentDisplayStatus(selectedDoc);
  const primaryFile =
    selectedDoc?.frontFile || selectedDoc?.backFile || selectedDoc?.additionalFiles?.[0];

  const canVerify =
    !readOnly &&
    ['super_admin', 'managing_director', 'hr_admin', 'hr_executive', 'hr'].includes(activeRole);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fieldDraft, setFieldDraft] = useState<Record<string, string>>({});
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [resolvedPreviewUrl, setResolvedPreviewUrl] = useState<string>('');
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => {
    let cancelled = false;
    let revokeUrl: string | null = null;
    if (!isPreviewOpen || !primaryFile?.url) {
      setResolvedPreviewUrl('');
      return;
    }
    void resolveDocumentDisplayUrl(primaryFile.url).then((res) => {
      if (cancelled) {
        if (res?.revokeRequired) URL.revokeObjectURL(res.url);
        return;
      }
      if (res) {
        if (res.revokeRequired) revokeUrl = res.url;
        setResolvedPreviewUrl(res.url);
      } else {
        setResolvedPreviewUrl('');
      }
    });
    return () => {
      cancelled = true;
      if (revokeUrl) URL.revokeObjectURL(revokeUrl);
    };
  }, [isPreviewOpen, primaryFile?.url]);

  useEffect(() => {
    const nextDraft: Record<string, string> = {};
    if (selectedCategory) {
      for (const field of selectedCategory.fields) {
        const val = selectedDoc?.fieldValues?.[field.name];
        nextDraft[field.name] = val !== undefined && val !== null ? String(val) : '';
      }
    }
    setFieldDraft(nextDraft);
    setShowRejectBox(false);
    setRejectReason('');
  }, [selectedCategory?.id, selectedDoc?.id, currentEmployee?.id]);

  const filteredCategories = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    return categories.filter((cat) => {
      if (q && !cat.name.toLowerCase().includes(q)) return false;
      if (statusFilter === 'required' && !cat.mandatory) return false;
      if (statusFilter === 'optional' && cat.mandatory) return false;
      if (statusFilter === 'uploaded') {
        const doc = employeeDocsMap.get(cat.id);
        if (getOnboardingDocumentDisplayStatus(doc) === 'Not Uploaded') return false;
      }
      return true;
    });
  }, [categories, categorySearch, statusFilter, employeeDocsMap]);

  const requiredCategories = useMemo(
    () => filteredCategories.filter((c) => c.mandatory),
    [filteredCategories]
  );

  const optionalCategories = useMemo(
    () => filteredCategories.filter((c) => !c.mandatory),
    [filteredCategories]
  );

  const summaryStats = useMemo(() => {
    const allRequired = categories.filter((c) => c.mandatory);
    const requiredUploaded = allRequired.filter((c) =>
      isOnboardingDocumentSatisfied(employeeDocsMap.get(c.id))
    ).length;
    const totalUploaded = categories.filter(
      (c) => getOnboardingDocumentDisplayStatus(employeeDocsMap.get(c.id)) !== 'Not Uploaded'
    ).length;
    const totalVerified = categories.filter(
      (c) => getOnboardingDocumentDisplayStatus(employeeDocsMap.get(c.id)) === 'Verified'
    ).length;
    return {
      requiredUploaded,
      requiredTotal: allRequired.length,
      totalUploaded,
      totalCategories: categories.length,
      totalVerified,
    };
  }, [categories, employeeDocsMap]);

  const processSelectedFile = async (file: File) => {
    if (!selectedCategory || !currentEmployee || readOnly) return;

    if (file.size > MAX_FILE_SIZE_BYTES) {
      showToast('error', 'File exceeds the 15 MB size limit.', 'File Too Large');
      return;
    }

    const fileId = `file-${Date.now()}`;
    let persistentUrl = '';
    try {
      persistentUrl = await persistDocumentFile(file, fileId);
    } catch (err) {
      const isQuota = err instanceof Error && err.message === 'STORAGE_QUOTA_EXCEEDED';
      showToast(
        'error',
        isQuota
          ? 'Browser storage capacity is insufficient to save this document. Remove unused files or upload a smaller file.'
          : 'Failed to store uploaded document persistently. Please try again.',
        isQuota ? 'Storage Quota Exceeded' : 'Upload Error'
      );
      return;
    }
    const today = new Date().toISOString().split('T')[0];

    const asset: DocumentFileAsset = {
      id: fileId,
      name: file.name,
      sizeBytes: file.size,
      mimeType: file.type || 'application/octet-stream',
      url: persistentUrl,
      side: 'front',
      uploadedAt: today,
    };

    const existingDoc = employeeDocsMap.get(selectedCategory.id);
    const mergedFields = { ...(existingDoc?.fieldValues || {}), ...fieldDraft };
    const docNum =
      mergedFields.aadhaar_number ||
      mergedFields.pan_number ||
      mergedFields.account_number ||
      existingDoc?.documentNumber;

    uploadVaultDocument({
      employeeId: currentEmployee.id,
      employeeName: currentEmployee.fullName,
      employeeCode: currentEmployee.employeeCode,
      categoryId: selectedCategory.id,
      categoryName: selectedCategory.name,
      documentNumber: docNum || undefined,
      status: 'Uploaded',
      frontFile: asset,
      fieldValues: mergedFields,
      replaceExisting: Boolean(existingDoc),
    });

    onChecklistUpdated?.();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processSelectedFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (readOnly) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processSelectedFile(file);
    }
  };

  const handleSaveMetadata = () => {
    if (!selectedCategory || !currentEmployee || !selectedDoc || readOnly) return;
    const mergedFields = { ...(selectedDoc.fieldValues || {}), ...fieldDraft };
    const docNum =
      mergedFields.aadhaar_number ||
      mergedFields.pan_number ||
      mergedFields.account_number ||
      selectedDoc.documentNumber;

    uploadVaultDocument({
      employeeId: currentEmployee.id,
      employeeName: currentEmployee.fullName,
      employeeCode: currentEmployee.employeeCode,
      categoryId: selectedCategory.id,
      categoryName: selectedCategory.name,
      documentNumber: docNum || undefined,
      status: selectedDoc.status,
      fieldValues: mergedFields,
      replaceExisting: true,
    });

    const hasSyncable = Boolean(
      mergedFields.aadhaar_number ||
        mergedFields.pan_number ||
        mergedFields.bank_name ||
        mergedFields.account_number ||
        mergedFields.ifsc_code
    );
    if (hasSyncable) {
      syncExtractedDataToEmployeeProfile(currentEmployee.id, mergedFields);
    }
  };

  const handleDownload = async (doc: VaultDocumentRecord) => {
    const file = doc.frontFile || doc.backFile || doc.additionalFiles?.[0];
    if (!file?.url) {
      showToast('info', 'No downloadable file attached to this record.', 'Unavailable');
      return;
    }
    const resolved = await resolveDocumentDisplayUrl(file.url);
    if (!resolved || !resolved.url) {
      showToast(
        'error',
        'Stored document file could not be retrieved from browser storage.',
        'Download Unavailable'
      );
      return;
    }
    const anchor = document.createElement('a');
    anchor.href = resolved.url;
    anchor.download = file.name || `${doc.categoryName}.pdf`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    if (resolved.revokeRequired) {
      window.setTimeout(() => URL.revokeObjectURL(resolved.url), 5000);
    }
  };

  const handleVerify = () => {
    if (!selectedDoc) return;
    const actor =
      activeRole === 'super_admin'
        ? 'Super Administrator'
        : activeRole === 'managing_director'
        ? 'Managing Director'
        : 'HR Admin';
    verifyVaultDocument(selectedDoc.id, actor, 'Verified during onboarding.');
  };

  const handleConfirmReject = () => {
    if (!selectedDoc) return;
    const reason = rejectReason.trim() || 'Document unclear or invalid. Please upload a valid copy.';
    const actor =
      activeRole === 'super_admin'
        ? 'Super Administrator'
        : activeRole === 'managing_director'
        ? 'Managing Director'
        : 'HR Admin';
    rejectVaultDocument(selectedDoc.id, actor, reason);
    setShowRejectBox(false);
    setRejectReason('');
  };

  const handleRemove = () => {
    if (!selectedDoc || readOnly) return;
    removeVaultDocument(selectedDoc.id);
    onChecklistUpdated?.();
  };

  const renderStatusPill = (status: 'Not Uploaded' | 'Uploaded' | 'Verified' | 'Rejected') => {
    switch (status) {
      case 'Verified':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shrink-0">
            <CheckCircle2 className="w-3 h-3" />
            Verified
          </span>
        );
      case 'Uploaded':
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800 shrink-0">
            Uploaded
          </span>
        );
      case 'Rejected':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800 shrink-0">
            <AlertCircle className="w-3 h-3" />
            Rejected
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700 shrink-0">
            Not Uploaded
          </span>
        );
    }
  };

  const renderCategoryCard = (cat: DocumentCategory) => {
    const Icon = getCategoryIcon(cat.iconName);
    const doc = employeeDocsMap.get(cat.id);
    const status = getOnboardingDocumentDisplayStatus(doc);
    const isActive = selectedCategory?.id === cat.id;

    return (
      <button
        key={cat.id}
        type="button"
        onClick={() => setSelectedCategoryId(cat.id)}
        className={`w-full text-left p-2.5 rounded-lg border transition-all flex items-center justify-between gap-2 ${
          isActive
            ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/30 ring-1 ring-blue-500/20'
            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
              status === 'Verified'
                ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400'
                : status === 'Uploaded'
                ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400'
                : status === 'Rejected'
                ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400'
                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-900 dark:text-white truncate flex items-center gap-1">
              <span className="truncate">{cat.name}</span>
              {cat.mandatory && (
                <span className="text-rose-600 dark:text-rose-400 font-semibold" aria-label="Required">
                  *
                </span>
              )}
            </div>
            <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              {cat.mandatory ? 'Required' : 'Optional'}
              {doc?.frontFile?.name ? ` · ${doc.frontFile.name}` : ''}
            </div>
          </div>
        </div>
        {renderStatusPill(status)}
      </button>
    );
  };

  if (!currentEmployee || !selectedCategory) {
    return null;
  }

  const SelectedIcon = getCategoryIcon(selectedCategory.iconName);

  return (
    <div className="space-y-3">
      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_FILE_TYPES}
        onChange={handleFileChange}
        className="hidden"
      />

      {/* Split-Pane Document Cards Layout (Existing Design — Minimal & Compact) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Pane: Grouped Document Cards */}
        <div className="lg:col-span-5 xl:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 space-y-3">
          {/* Compact Search & Filter */}
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={categorySearch}
                onChange={(e) => setCategorySearch(e.target.value)}
                placeholder="Search document..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
            <select
              aria-label="Filter documents"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | 'required' | 'optional' | 'uploaded')
              }
              className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-300"
            >
              <option value="all">All ({summaryStats.totalCategories})</option>
              <option value="required">Required ({summaryStats.requiredTotal})</option>
              <option value="optional">Optional (7)</option>
              <option value="uploaded">Uploaded ({summaryStats.totalUploaded})</option>
            </select>
          </div>

          {/* Required Group */}
          {requiredCategories.length > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Required Documents
                </span>
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                  {summaryStats.requiredUploaded}/{summaryStats.requiredTotal}
                </span>
              </div>
              <div className="space-y-1.5">{requiredCategories.map(renderCategoryCard)}</div>
            </div>
          )}

          {/* Optional Group */}
          {optionalCategories.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Optional Documents
                </span>
                <span className="text-[11px] text-slate-400">Optional</span>
              </div>
              <div className="space-y-1.5">{optionalCategories.map(renderCategoryCard)}</div>
            </div>
          )}

          {filteredCategories.length === 0 && (
            <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              No matching documents found.
            </div>
          )}
        </div>

        {/* Right Pane: Selected Document Detail & Upload Card */}
        <div className="lg:col-span-7 xl:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
          {/* Card Header */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                <SelectedIcon className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {selectedCategory.name}
                    {selectedCategory.mandatory && (
                      <span className="text-rose-600 dark:text-rose-400 ml-0.5">*</span>
                    )}
                  </h4>
                  {selectedCategory.mandatory ? (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                      Required
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                      Optional
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {selectedCategory.description}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {renderStatusPill(selectedStatus)}
            </div>
          </div>

          {/* Rejection Alert (if rejected) */}
          {selectedStatus === 'Rejected' && selectedDoc?.rejectionReason && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <span className="font-medium">Document Rejected: </span>
                <span>{selectedDoc.rejectionReason}</span>
              </div>
            </div>
          )}

          {/* Upload Zone or Uploaded File Card */}
          {selectedStatus === 'Not Uploaded' || !selectedDoc ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                if (!readOnly) setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`rounded-xl border border-dashed p-6 text-center transition-colors ${
                isDragging
                  ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/20'
                  : 'border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/30'
              }`}
            >
              <div className="w-10 h-10 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center mx-auto text-slate-500 dark:text-slate-400">
                <Upload className="w-4 h-4" />
              </div>
              <div className="mt-2.5 text-xs font-medium text-slate-800 dark:text-slate-200">
                Upload {selectedCategory.name}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Drag and drop a file here, or browse · PDF, JPG, PNG, WEBP, DOC (max 15 MB)
              </p>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-3 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Select File to Upload
                </button>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 p-3.5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {primaryFile?.url && primaryFile.mimeType.startsWith('image/') ? (
                    <button
                      type="button"
                      onClick={() => setIsPreviewOpen(true)}
                      className="w-12 h-12 rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900 shrink-0"
                    >
                      <img
                        src={primaryFile.url}
                        alt={selectedCategory.name}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ) : (
                    <div className="w-10 h-10 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-900 dark:text-white truncate">
                      {primaryFile?.name || `${selectedCategory.name} File`}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                      <span>Uploaded {selectedDoc.uploadedAt}</span>
                      {primaryFile?.sizeBytes ? (
                        <span>· {formatFileSize(primaryFile.sizeBytes)}</span>
                      ) : null}
                      <span>· v{selectedDoc.currentVersion}</span>
                      {selectedDoc.verifiedBy && (
                        <span className="text-emerald-600 dark:text-emerald-400">
                          · Verified by {selectedDoc.verifiedBy}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* File Actions */}
                <div className="flex items-center gap-1.5 flex-wrap shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsPreviewOpen(true)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    View
                  </button>

                  {primaryFile?.url && (
                    <button
                      type="button"
                      onClick={() => handleDownload(selectedDoc)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </button>
                  )}

                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-medium inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Replace
                    </button>
                  )}

                  {!readOnly && (
                    <button
                      type="button"
                      onClick={handleRemove}
                      title="Remove document"
                      className="px-2 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 dark:text-rose-400 text-xs font-medium inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Optional Concise Reference Fields (only for categories with fields) */}
          {selectedCategory.fields.length > 0 && (
            <div className="pt-1 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Document Reference Details (Optional)
                </span>
                {selectedDoc && !readOnly && (
                  <button
                    type="button"
                    onClick={handleSaveMetadata}
                    className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1"
                  >
                    <Save className="w-3 h-3" />
                    Save Details
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {selectedCategory.fields.map((field) => (
                  <div key={field.id} className="space-y-1">
                    <label className="text-[11px] font-medium text-slate-600 dark:text-slate-400 block">
                      {field.label}
                    </label>
                    <input
                      type="text"
                      disabled={readOnly}
                      value={fieldDraft[field.name] ?? ''}
                      onChange={(e) =>
                        setFieldDraft((prev) => ({ ...prev, [field.name]: e.target.value }))
                      }
                      placeholder={field.placeholder || ''}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* HR Verification Actions (when uploaded & authorized) */}
          {canVerify && selectedDoc && selectedStatus !== 'Not Uploaded' && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {selectedStatus === 'Verified'
                    ? `Verified by ${selectedDoc.verifiedBy || 'HR Admin'} on ${selectedDoc.verifiedAt || selectedDoc.uploadedAt}`
                    : 'HR Verification'}
                </div>

                <div className="flex items-center gap-2">
                  {selectedStatus !== 'Verified' && (
                    <button
                      type="button"
                      onClick={handleVerify}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Verify Document
                    </button>
                  )}

                  {selectedStatus !== 'Rejected' && (
                    <button
                      type="button"
                      onClick={() => setShowRejectBox((prev) => !prev)}
                      className="px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 text-xs font-medium inline-flex items-center gap-1.5"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  )}
                </div>
              </div>

              {showRejectBox && (
                <div className="p-3 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/20 space-y-2">
                  <textarea
                    rows={2}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Enter reason for rejection..."
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowRejectBox(false);
                        setRejectReason('');
                      }}
                      className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmReject}
                      className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium"
                    >
                      Confirm Reject
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Document Preview Modal */}
      {isPreviewOpen && selectedDoc && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl w-full max-w-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {selectedCategory.name}
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {primaryFile?.name || 'Document Record'} · Uploaded {selectedDoc.uploadedAt}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPreviewOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-950/60 flex items-center justify-center min-h-[280px] max-h-[65vh] overflow-auto">
              {resolvedPreviewUrl && primaryFile?.mimeType.startsWith('image/') ? (
                <img
                  src={resolvedPreviewUrl}
                  alt={selectedCategory.name}
                  className="max-h-[55vh] rounded-lg border border-slate-200 dark:border-slate-800 object-contain"
                />
              ) : resolvedPreviewUrl && primaryFile?.mimeType === 'application/pdf' ? (
                <iframe
                  src={resolvedPreviewUrl}
                  title={selectedCategory.name}
                  className="w-full h-[55vh] rounded-lg border border-slate-200 dark:border-slate-800 bg-white"
                />
              ) : (
                <div className="text-center space-y-2 py-8">
                  <FileText className="w-10 h-10 text-slate-400 mx-auto" />
                  <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    {primaryFile?.name || 'Document Stored'}
                  </div>
                  <div className="text-[11px] text-slate-500">Status: {selectedStatus}</div>
                </div>
              )}
            </div>

            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {selectedDoc.verifiedBy
                  ? `Verified by ${selectedDoc.verifiedBy} on ${selectedDoc.verifiedAt}`
                  : `Version ${selectedDoc.currentVersion}`}
              </div>
              <div className="flex items-center gap-2">
                {primaryFile?.url && (
                  <button
                    type="button"
                    onClick={() => handleDownload(selectedDoc)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsPreviewOpen(false)}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
