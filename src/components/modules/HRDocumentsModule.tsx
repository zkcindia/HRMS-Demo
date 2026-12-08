import React, { useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { mapUserRoleToRoleLabel } from '../../utils/rbacConfig';
import { AccessDeniedView } from './RoleDashboardView';
import { HRDocumentType } from '../../types/hrms';
import {
  FolderLock,
  Plus,
  Search,
  CheckCircle2,
  Clock,
  ShieldCheck,
  FileText,
  Download,
  Eye,
  X,
  AlertCircle,
  Tag,
} from 'lucide-react';

export const HRDocumentsModule: React.FC = () => {
  const {
    hrDocumentTypes,
    hrDocuments,
    employees,
    addHRDocumentType,
    uploadHRDocument,
    verifyHRDocument,
    setActiveModule,
    showToast,
  } = useHRMS();

  const {
    can,
    dataScope,
    currentEmployee,
    scopedEmployees,
    isEmployeeInScope,
    effectiveRole,
  } = useRbac();

  const canManageDocTypes = can('documents', 'create') || can('documents', 'manage');
  const canUploadDocs = can('documents', 'create') || can('documents', 'edit');
  const canVerifyDocs = can('documents', 'approve') || can('documents', 'edit') || can('documents', 'manage');

  const [activeTab, setActiveTab] = useState<'vault' | 'types'>('vault');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [isAddTypeModalOpen, setIsAddTypeModalOpen] = useState(false);
  const [isUploadDocModalOpen, setIsUploadDocModalOpen] = useState(false);

  // New Document Type Form State
  const [newTypeName, setNewTypeName] = useState('');
  const [newTypeCategory, setNewTypeCategory] = useState<HRDocumentType['category']>('Identity Proof');
  const [newTypeDescription, setNewTypeDescription] = useState('');
  const [isMandatory, setIsMandatory] = useState(true);
  const [verificationRequired, setVerificationRequired] = useState(true);
  const [expiryPeriodMonths, setExpiryPeriodMonths] = useState<number>(36);

  // Upload Doc Form State
  const [uploadEmployeeId, setUploadEmployeeId] = useState(employees[0]?.id || '');
  const [uploadTypeId, setUploadTypeId] = useState(hrDocumentTypes[0]?.id || '');
  const [uploadFileName, setUploadFileName] = useState('');

  const handleCreateDocType = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTypeName.trim()) return;

    addHRDocumentType({
      name: newTypeName,
      category: newTypeCategory,
      description: newTypeDescription || 'Custom statutory verification document',
      isMandatory,
      applicableTypes: ['All'],
      expiryPeriodMonths,
      verificationRequired,
    });

    setIsAddTypeModalOpen(false);
    setNewTypeName('');
    setNewTypeDescription('');
  };

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === uploadEmployeeId);
    const docType = hrDocumentTypes.find((x) => x.id === uploadTypeId);
    if (!emp || !docType) return;

    uploadHRDocument({
      employeeId: emp.id,
      employeeName: emp.fullName,
      documentTypeId: docType.id,
      documentTypeName: docType.name,
      documentName: uploadFileName || `${docType.name.replace(/\s+/g, '_')}_${emp.fullName.replace(/\s+/g, '_')}.pdf`,
      documentUrl: '#',
    });

    setIsUploadDocModalOpen(false);
    setUploadFileName('');
  };

  const filteredDocuments = hrDocuments.filter((d) => {
    if ((dataScope === 'self' || dataScope === 'team') && !isEmployeeInScope(d.employeeId, d.employeeName)) {
      return false;
    }
    const matchesSearch =
      d.documentName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.employeeName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.documentTypeName.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSearch;
  });

  if (!can('documents', 'view')) {
    return (
      <AccessDeniedView
        attemptedPath="/documents"
        userRoleLabel={mapUserRoleToRoleLabel(effectiveRole)}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-mono tracking-widest text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
              STATUTORY COMPLIANCE VAULT
            </span>
            <span className="text-xs text-slate-400">· 12 Standard Forms + Dynamic Type Configurator</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FolderLock className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            HR Document Vault & Compliance Registry
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Aadhaar, PAN, Form 16, degree credentials, CEA licences, and custom corporate document types
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canManageDocTypes && (
            <button
              onClick={() => setIsAddTypeModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 text-slate-800 dark:text-slate-200 text-xs font-semibold transition-colors"
            >
              <Plus className="w-3.5 h-3.5 text-emerald-500" />
              + Configure Doc Type
            </button>
          )}
          {canUploadDocs && (
            <button
              onClick={() => setIsUploadDocModalOpen(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-colors shadow-xs"
            >
              <FileText className="w-3.5 h-3.5" />
              Upload Document
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-1 text-xs">
        <button
          onClick={() => setActiveTab('vault')}
          className={`px-4 py-2 rounded-lg font-bold transition-colors ${
            activeTab === 'vault'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
          }`}
        >
          Employee Document Repository ({hrDocuments.length})
        </button>
        <button
          onClick={() => setActiveTab('types')}
          className={`px-4 py-2 rounded-lg font-bold transition-colors ${
            activeTab === 'types'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
          }`}
        >
          Configured Statutory Types ({hrDocumentTypes.length})
        </button>
      </div>

      {/* TAB 1: EMPLOYEE VAULT */}
      {activeTab === 'vault' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 text-xs shadow-xs">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search documents by staff name, file title, or type..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
            </div>
            <span className="text-slate-500 font-mono text-[11px]">
              {filteredDocuments.length} files archived
            </span>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 font-sans">
                    <th className="p-3 font-semibold">Document Title</th>
                    <th className="p-3 font-semibold">Category Type</th>
                    <th className="p-3 font-semibold">Employee</th>
                    <th className="p-3 font-semibold">Uploaded Date</th>
                    <th className="p-3 font-semibold">Verification Status</th>
                    <th className="p-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredDocuments.map((doc) => (
                    <tr key={doc.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="p-3 font-sans font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                        <FileText className="w-4 h-4 text-emerald-500 shrink-0" />
                        <span>{doc.documentName}</span>
                      </td>
                      <td className="p-3 font-sans text-slate-600 dark:text-slate-400">{doc.documentTypeName}</td>
                      <td className="p-3 font-sans font-medium text-slate-800 dark:text-slate-200">{doc.employeeName}</td>
                      <td className="p-3 text-slate-500">{doc.uploadDate}</td>
                      <td className="p-3 font-sans">
                        {doc.verified ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                            <ShieldCheck className="w-3 h-3" />
                            VERIFIED
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                            <Clock className="w-3 h-3" />
                            PENDING VERIFICATION
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-right">
                        {!doc.verified ? (
                          canVerifyDocs ? (
                            <button
                              onClick={() => verifyHRDocument(doc.id, currentEmployee?.fullName || 'Authorized HR Verifier')}
                              className="px-3 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-sans text-xs font-semibold transition-colors"
                            >
                              Verify & Stamp
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400 font-sans">Pending HR Review</span>
                          )
                        ) : (
                          <span className="text-[10px] text-slate-400 font-sans italic">
                            By {doc.verifiedBy}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CONFIGURED STATUTORY TYPES */}
      {activeTab === 'types' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {hrDocumentTypes.map((typ) => (
            <div
              key={typ.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-xs flex flex-col justify-between text-xs"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                    {typ.category}
                  </span>
                  {typ.isMandatory && (
                    <span className="text-[10px] font-bold text-rose-600 uppercase">
                      Mandatory
                    </span>
                  )}
                </div>

                <h4 className="font-bold text-sm text-slate-900 dark:text-white">{typ.name}</h4>
                <p className="text-slate-500 text-[11px] mt-1">{typ.description}</p>

                <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] space-y-1 font-mono text-slate-600 dark:text-slate-400">
                  <div>Verification: {typ.verificationRequired ? 'Required' : 'Optional'}</div>
                  {typ.expiryPeriodMonths && <div>Validity Period: {typ.expiryPeriodMonths} Months</div>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Document Type Modal */}
      {isAddTypeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-5 text-slate-800 dark:text-white">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <h4 className="font-bold text-sm">+ Configure Statutory Document Type</h4>
              <button onClick={() => setIsAddTypeModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleCreateDocType} className="space-y-4 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  Document Type Name *
                </label>
                <input
                  type="text"
                  required
                  value={newTypeName}
                  onChange={(e) => setNewTypeName(e.target.value)}
                  placeholder="e.g. CEA Grade A Electrical Supervisor Licence"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  Document Category *
                </label>
                <select
                  value={newTypeCategory}
                  onChange={(e) => setNewTypeCategory(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="Identity Proof">Identity Proof</option>
                  <option value="Educational">Educational</option>
                  <option value="Statutory">Statutory</option>
                  <option value="Employment History">Employment History</option>
                  <option value="Certificates">Certificates & Licences</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  Brief Compliance Description
                </label>
                <input
                  type="text"
                  value={newTypeDescription}
                  onChange={(e) => setNewTypeDescription(e.target.value)}
                  placeholder="Mandatory for high-voltage testing sign-off"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>

              <div className="flex items-center gap-4 pt-1">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isMandatory}
                    onChange={(e) => setIsMandatory(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Mandatory for all staff</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={verificationRequired}
                    onChange={(e) => setVerificationRequired(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <span>Requires HR verification</span>
                </label>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddTypeModalOpen(false)}
                  className="px-4 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                >
                  Save Document Type
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Upload Document Modal */}
      {isUploadDocModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-5 text-slate-800 dark:text-white">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <h4 className="font-bold text-sm">Upload Staff Document</h4>
              <button onClick={() => setIsUploadDocModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  Employee *
                </label>
                <select
                  value={uploadEmployeeId}
                  onChange={(e) => setUploadEmployeeId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  {(dataScope === 'self' || dataScope === 'team' ? scopedEmployees : employees).map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName} ({e.employeeCode})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  Document Type *
                </label>
                <select
                  value={uploadTypeId}
                  onChange={(e) => setUploadTypeId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  {hrDocumentTypes.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.category})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  File Attachment Name
                </label>
                <input
                  type="text"
                  value={uploadFileName}
                  onChange={(e) => setUploadFileName(e.target.value)}
                  placeholder="e.g. Aadhaar_Front_Back_Scanned.pdf"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsUploadDocModalOpen(false)}
                  className="px-4 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                >
                  Upload & Archive
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
