import React, { useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { mapUserRoleToRoleLabel } from '../../utils/rbacConfig';
import { AccessDeniedView } from './RoleDashboardView';
import { SiteVisit } from '../../types/hrms';
import { SiteVisitReport, SiteVisitType, SiteVisitWorkflowStatus } from '../../types/fieldOperations';
import { parseCardOcrText } from '../../utils/fieldOperationsEngine';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  CreditCard,
  Edit2,
  FileText,
  MapPin,
  Plus,
  Radio,
  Scan,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';

const DEFAULT_CARD_SVG =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="460" height="260" viewBox="0 0 460 260">
      <rect width="460" height="260" rx="14" fill="#0f172a"/>
      <rect x="14" y="14" width="432" height="232" rx="10" fill="none" stroke="#10b981" stroke-opacity="0.4" stroke-width="1.5"/>
      <text x="28" y="54" font-family="sans-serif" font-size="16" font-weight="bold" fill="#10b981">CLIENT BUSINESS / SITE CARD</text>
      <text x="28" y="96" font-family="sans-serif" font-size="14" fill="#e2e8f0">Upload or capture card photo to run interactive AI OCR</text>
      <text x="28" y="130" font-family="monospace" font-size="12" fill="#94a3b8">Supports PNG, JPG &amp; Mobile Camera Capture</text>
    </svg>`
  );

const VISIT_TYPES: SiteVisitType[] = [
  'Customer Visit',
  'Project Site',
  'Inspection',
  'Installation',
  'Maintenance',
  'Survey',
  'Government Office',
  'Vendor Visit',
  'Other',
];

const WORKFLOW_STAGES: SiteVisitWorkflowStatus[] = [
  'Planned',
  'Assigned',
  'Approved',
  'En Route',
  'Arrived',
  'In Progress',
  'Completed',
  'Rescheduled',
  'Cancelled',
];

export const SiteVisitsModule: React.FC = () => {
  const {
    activeRole,
    siteVisits,
    sites,
    projects,
    tasks,
    employees,
    electricalTools,
    assets,
    geofenceEvents,
    defaultRatePerKm,
    setDefaultRatePerKm,
    addSiteVisit,
    advanceSiteVisitWorkflow,
    confirmSiteVisitOcr,
    saveSiteVisitReport,
    createSite,
    updateSite,
    setActiveModule,
    showToast,
  } = useHRMS();

  const {
    can,
    dataScope,
    currentEmployee,
    isEmployeeInScope,
    scopedEmployees,
    effectiveRole,
  } = useRbac();

  const canCreateVisit = can('site_visits', 'create');
  const canEditVisit = can('site_visits', 'edit') || can('site_visits', 'create');
  const canApproveVisit = can('site_visits', 'approve') || can('site_visits', 'manage');
  const canManageSites = can('site_visits', 'manage') || can('site_visits', 'edit');

  const perms = useMemo(
    () => ({
      canApproveVisitReports: canApproveVisit,
      canConfigureGeofences: canManageSites,
    }),
    [canApproveVisit, canManageSites]
  );

  const [activeTab, setActiveTab] = useState<'visits' | 'ocr' | 'reports' | 'sites'>('visits');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [projectFilter, setProjectFilter] = useState('all');

  const [editingRate, setEditingRate] = useState(false);
  const [tempRate, setTempRate] = useState(defaultRatePerKm.toString());

  // New Visit Modal State
  const [isNewVisitModalOpen, setIsNewVisitModalOpen] = useState(false);
  const [newVisit, setNewVisit] = useState({
    siteId: sites[3]?.id || sites[0]?.id || '',
    projectId: projects[3]?.id || projects[0]?.id || '',
    taskId: tasks.find((t) => t.id === 'TSK-104')?.id || tasks[0]?.id || '',
    employeeId: currentEmployee?.id || 'EMP-1008',
    assignedTeamIds: [currentEmployee?.id || 'EMP-1008'],
    clientName: sites[3]?.customerOrganization || '',
    clientAddress: sites[3]?.address || '',
    contactPerson: sites[3]?.contactPerson || '',
    contactNumber: sites[3]?.contactNumber || '',
    visitDate: '2026-11-12',
    expectedStartTime: '09:30',
    expectedEndTime: '17:00',
    visitType: 'Inspection' as SiteVisitType,
    priority: 'High' as 'Urgent' | 'High' | 'Medium' | 'Low',
    purpose: 'Site inspection and switchgear panel survey',
    instructions: 'Verify earthing continuity, capture site card OCR, and confirm GPS geofence check-in.',
    startOdometer: 14200,
    endOdometer: 14242,
    distanceKm: 42,
    ratePerKm: defaultRatePerKm,
    reimbursementAmount: 42 * defaultRatePerKm,
    status: 'Planned' as SiteVisitWorkflowStatus,
  });

  const scopedVisits = useMemo(
    () =>
      dataScope === 'self' || dataScope === 'team'
        ? siteVisits.filter((v) => isEmployeeInScope(v.employeeId, v.employeeName))
        : siteVisits,
    [siteVisits, dataScope, isEmployeeInScope]
  );

  // OCR Studio State
  const [ocrVisitId, setOcrVisitId] = useState<string>(scopedVisits[0]?.id || '');
  const selectedOcrVisit = scopedVisits.find((v) => v.id === ocrVisitId) || scopedVisits[0];
  const [rawCardText, setRawCardText] = useState(
    'OptiGrid Solar & Substation Infra\nSuresh Mohanty\nChief Site Engineer\n+91 94370 45120\nsuresh.m@optigrid.in\nhttps://www.optigrid.in\nPlot 24, Infocity Industrial Area, Bhubaneswar 751024'
  );
  const [frontPreviewUrl, setFrontPreviewUrl] = useState<string>('');
  const [backPreviewUrl, setBackPreviewUrl] = useState<string>('');
  const [ocrFields, setOcrFields] = useState({
    contactPerson: selectedOcrVisit?.cardExtractedData?.contactPerson || 'Suresh Mohanty',
    companyName: selectedOcrVisit?.cardExtractedData?.companyName || 'OptiGrid Solar & Substation Infra',
    designation: selectedOcrVisit?.cardExtractedData?.designation || 'Chief Site Engineer',
    phone: selectedOcrVisit?.cardExtractedData?.phone || '+91 94370 45120',
    email: selectedOcrVisit?.cardExtractedData?.email || 'suresh.m@optigrid.in',
    website: selectedOcrVisit?.cardExtractedData?.website || 'https://www.optigrid.in',
    address: selectedOcrVisit?.cardExtractedData?.address || 'Plot 24, Infocity Industrial Area, Bhubaneswar 751024',
  });
  const [overwriteConfirmed, setOverwriteConfirmed] = useState(false);

  // Visit Report State
  const [reportVisitId, setReportVisitId] = useState<string>(scopedVisits[0]?.id || '');
  const selectedReportVisit = scopedVisits.find((v) => v.id === reportVisitId) || scopedVisits[0];
  const [reportDraft, setReportDraft] = useState<SiteVisitReport>(() => ({
    visitSummary: selectedReportVisit?.visitReport?.visitSummary || '',
    workPerformed: selectedReportVisit?.visitReport?.workPerformed || '',
    customerFeedback: selectedReportVisit?.visitReport?.customerFeedback || '',
    issuesFound: selectedReportVisit?.visitReport?.issuesFound || '',
    materialsUsed: selectedReportVisit?.visitReport?.materialsUsed || '',
    toolsUsedIds: selectedReportVisit?.visitReport?.toolsUsedIds || [],
    assetsUsedIds: selectedReportVisit?.visitReport?.assetsUsedIds || [],
    photos: selectedReportVisit?.visitReport?.photos || [],
    documents: selectedReportVisit?.visitReport?.documents || [],
    gpsVerified: selectedReportVisit?.geofenceStatus === 'Inside Site Radius',
    startTime: selectedReportVisit?.arrivalTime || selectedReportVisit?.departureTime || '09:30 AM',
    endTime: selectedReportVisit?.exitTime || selectedReportVisit?.returnTime || '05:00 PM',
    totalDurationMinutes: selectedReportVisit?.visitReport?.totalDurationMinutes || 180,
    nextAction: selectedReportVisit?.visitReport?.nextAction || '',
    followUpDate: selectedReportVisit?.visitReport?.followUpDate || '2026-11-18',
    remarks: selectedReportVisit?.visitReport?.remarks || '',
    status: selectedReportVisit?.visitReport?.status || 'Draft',
  }));
  const [reviewRemarksInput, setReviewRemarksInput] = useState('');

  // New Site Modal State
  const [isNewSiteOpen, setIsNewSiteOpen] = useState(false);
  const [siteForm, setSiteForm] = useState({
    name: '',
    customerOrganization: '',
    address: '',
    city: 'Bhubaneswar',
    branch: 'bengaluru' as const,
    lat: 20.349,
    lng: 85.8077,
    geofenceRadiusMeters: 500,
    contactPerson: '',
    contactNumber: '',
  });

  const handleLoadVisitIntoOcr = (visit: SiteVisit) => {
    setOcrVisitId(visit.id);
    setFrontPreviewUrl(visit.cardFrontUrl || '');
    setBackPreviewUrl(visit.cardBackUrl || '');
    setOcrFields({
      contactPerson: visit.cardExtractedData?.contactPerson || visit.contactPerson || '',
      companyName: visit.cardExtractedData?.companyName || visit.clientName || '',
      designation: visit.cardExtractedData?.designation || '',
      phone: visit.cardExtractedData?.phone || visit.contactNumber || '',
      email: visit.cardExtractedData?.email || '',
      website: visit.cardExtractedData?.website || '',
      address: visit.cardExtractedData?.address || visit.clientAddress || '',
    });
    setOverwriteConfirmed(false);
  };

  const handleLoadVisitIntoReport = (visit: SiteVisit) => {
    setReportVisitId(visit.id);
    setReportDraft({
      visitSummary: visit.visitReport?.visitSummary || `Completed ${visit.visitType || 'Site Visit'} at ${visit.siteName || visit.clientName}`,
      workPerformed: visit.visitReport?.workPerformed || visit.purpose,
      customerFeedback: visit.visitReport?.customerFeedback || '',
      issuesFound: visit.visitReport?.issuesFound || 'None',
      materialsUsed: visit.visitReport?.materialsUsed || '',
      toolsUsedIds: visit.visitReport?.toolsUsedIds || electricalTools.filter((t) => t.assignedEmployeeId === visit.employeeId).map((t) => t.id),
      assetsUsedIds: visit.visitReport?.assetsUsedIds || assets.filter((a) => a.assignedEmployeeId === visit.employeeId).map((a) => a.id),
      photos: visit.visitReport?.photos || [],
      documents: visit.visitReport?.documents || [],
      gpsVerified: visit.geofenceStatus === 'Inside Site Radius' || Boolean(visit.visitReport?.gpsVerified),
      startTime: visit.arrivalTime || visit.departureTime || '09:30 AM',
      endTime: visit.exitTime || visit.returnTime || '05:00 PM',
      totalDurationMinutes: visit.visitReport?.totalDurationMinutes || 180,
      nextAction: visit.visitReport?.nextAction || 'Proceed with follow-up engineering schedule',
      followUpDate: visit.visitReport?.followUpDate || visit.visitDate,
      remarks: visit.visitReport?.remarks || '',
      status: visit.visitReport?.status || 'Draft',
    });
  };

  const handleSiteSelectChange = (siteId: string) => {
    const s = sites.find((x) => x.id === siteId);
    setNewVisit((prev) => ({
      ...prev,
      siteId,
      clientName: s?.customerOrganization || prev.clientName,
      clientAddress: s?.address || prev.clientAddress,
      contactPerson: s?.contactPerson || prev.contactPerson,
      contactNumber: s?.contactNumber || prev.contactNumber,
    }));
  };

  const handleRateSave = () => {
    const parsed = Number(tempRate);
    if (!isNaN(parsed) && parsed > 0) {
      setDefaultRatePerKm(parsed);
      setEditingRate(false);
    }
  };

  const handleCreateVisitSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const emp = employees.find((x) => x.id === newVisit.employeeId);
    const site = sites.find((s) => s.id === newVisit.siteId);
    const proj = projects.find((p) => p.id === newVisit.projectId);
    const tsk = tasks.find((t) => t.id === newVisit.taskId);
    if (!emp) return;

    addSiteVisit({
      employeeId: emp.id,
      employeeName: emp.fullName,
      assignedTeamIds: newVisit.assignedTeamIds,
      siteId: site?.id,
      siteName: site?.name,
      projectId: proj?.id,
      projectName: proj?.name,
      taskId: tsk?.id,
      taskTitle: tsk?.title,
      clientName: newVisit.clientName,
      clientAddress: newVisit.clientAddress,
      contactPerson: newVisit.contactPerson,
      contactNumber: newVisit.contactNumber,
      visitDate: newVisit.visitDate,
      departureTime: newVisit.expectedStartTime,
      returnTime: newVisit.expectedEndTime,
      expectedStartTime: newVisit.expectedStartTime,
      expectedEndTime: newVisit.expectedEndTime,
      purpose: newVisit.purpose,
      visitType: newVisit.visitType,
      priority: newVisit.priority,
      instructions: newVisit.instructions,
      startOdometer: newVisit.startOdometer,
      endOdometer: newVisit.endOdometer,
      distanceKm: newVisit.distanceKm,
      ratePerKm: defaultRatePerKm,
      reimbursementAmount: newVisit.distanceKm * defaultRatePerKm,
      status: newVisit.status,
      gpsCoords: site ? { lat: site.lat, lng: site.lng } : { lat: 12.9716, lng: 77.5946 },
      geofenceStatus: 'Pending GPS',
    });

    setIsNewVisitModalOpen(false);
  };

  const handleCardImageUpload = (side: 'front' | 'back', file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (side === 'front') setFrontPreviewUrl(dataUrl);
      else setBackPreviewUrl(dataUrl);
      const parsed = parseCardOcrText(rawCardText, file.name);
      setOcrFields((prev) => ({
        contactPerson: prev.contactPerson || parsed.contactPerson,
        companyName: prev.companyName || parsed.companyName,
        designation: prev.designation || parsed.designation,
        phone: prev.phone || parsed.phone,
        email: prev.email || parsed.email,
        website: prev.website || parsed.website,
        address: prev.address || parsed.address,
      }));
      showToast('info', `${side.toUpperCase()} card image attached (${file.name}). Click Run AI Card OCR to parse fields.`, 'Card Image Loaded');
    };
    reader.readAsDataURL(file);
  };

  const handleRunInteractiveOcr = () => {
    const parsed = parseCardOcrText(rawCardText);
    setOcrFields({
      contactPerson: parsed.contactPerson,
      companyName: parsed.companyName,
      designation: parsed.designation,
      phone: parsed.phone,
      email: parsed.email,
      website: parsed.website,
      address: parsed.address,
    });
    showToast('success', 'Extracted Name, Company, Designation, Phone, Email, Website & Address. Review and confirm below.', 'AI Card OCR Extracted');
  };

  const handleConfirmOcrSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOcrVisit) return;
    if (selectedOcrVisit.ocrConfirmed && !overwriteConfirmed) {
      showToast('warning', 'This visit already has confirmed contact info. Tick "Confirm overwrite of existing verified info" to replace it.', 'Overwrite Confirmation Required');
      return;
    }
    confirmSiteVisitOcr(selectedOcrVisit.id, ocrFields, overwriteConfirmed);
  };

  const handleCreateSiteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteForm.name.trim()) return;
    createSite({
      ...siteForm,
      activeGeofence: true,
      linkedProjectIds: projects.slice(0, 1).map((p) => p.id),
      createdBy: activeRole.replace(/_/g, ' '),
    });
    setIsNewSiteOpen(false);
    setSiteForm((prev) => ({ ...prev, name: '', customerOrganization: '', address: '' }));
  };

  const filteredVisits = useMemo(() => {
    return scopedVisits.filter((v) => {
      if (statusFilter !== 'all' && v.status !== statusFilter) return false;
      if (typeFilter !== 'all' && v.visitType !== typeFilter) return false;
      if (projectFilter !== 'all' && v.projectId !== projectFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          v.id.toLowerCase().includes(q) ||
          v.clientName.toLowerCase().includes(q) ||
          (v.siteName && v.siteName.toLowerCase().includes(q)) ||
          v.employeeName.toLowerCase().includes(q) ||
          v.purpose.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [scopedVisits, statusFilter, typeFilter, projectFilter, searchQuery]);

  if (!can('site_visits', 'view')) {
    return (
      <AccessDeniedView
        attemptedPath="/site-visits"
        userRoleLabel={mapUserRoleToRoleLabel(effectiveRole)}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-mono tracking-widest text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
              SITE VISITS · AI CARD OCR · GEOFENCING
            </span>
            <span className="text-xs text-slate-400">· Linked to Projects, Tasks & Live GPS</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <MapPin className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            Site Visits, Card OCR & Geofence Operations
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            End-to-end 9-stage site visit workflow, GPS arrival verification, editable visiting card OCR, structured visit reports & automated odometer reimbursement
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Rate per KM Configurator */}
          <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800/80 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700/80 text-xs">
            <span className="text-slate-500 font-medium">Mileage Rate:</span>
            {editingRate ? (
              <div className="flex items-center gap-1 font-mono">
                <span>₹</span>
                <input
                  type="number"
                  value={tempRate}
                  onChange={(e) => setTempRate(e.target.value)}
                  className="w-16 px-1.5 py-0.5 rounded border border-emerald-500 text-xs font-bold"
                />
                <button onClick={handleRateSave} className="p-1 text-emerald-600">
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1 font-mono">
                <strong className="text-emerald-600 dark:text-emerald-400 font-bold text-sm">
                  ₹{defaultRatePerKm}/KM
                </strong>
                {canManageSites && (
                  <button onClick={() => setEditingRate(true)} className="p-1 text-slate-400 hover:text-slate-600">
                    <Edit2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
          </div>

          {canCreateVisit && (
            <button
              onClick={() => setIsNewVisitModalOpen(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs shadow-xs"
            >
              <Plus className="w-4 h-4" />
              Schedule / Log Site Visit
            </button>
          )}
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800 text-xs">
        {[
          { id: 'visits', label: `1. Site Visits & Workflow (${scopedVisits.length})`, icon: MapPin },
          { id: 'ocr', label: '2. Interactive Card OCR Studio', icon: Scan },
          { id: 'reports', label: '3. Visit Reports & Manager Approvals', icon: ClipboardCheck },
          { id: 'sites', label: `4. Sites & Geofences (${sites.length})`, icon: Radio },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`px-3.5 py-2 rounded-lg font-bold whitespace-nowrap flex items-center gap-1.5 transition-colors ${
                activeTab === tab.id
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: VISITS & WORKFLOW */}
      {activeTab === 'visits' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ID, site, client, engineer..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="all">All Statuses</option>
              {WORKFLOW_STAGES.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="all">All Visit Types (9)</option>
              {VISIT_TYPES.map((vt) => (
                <option key={vt} value={vt}>{vt}</option>
              ))}
            </select>
            <select
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="all">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
              ))}
            </select>
          </div>

          <div className="space-y-4">
            {filteredVisits.map((visit) => (
              <div
                key={visit.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-4 text-xs"
              >
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                        {visit.id}
                      </span>
                      <span className="font-mono text-slate-400">{visit.visitDate}</span>
                      <span className="px-2 py-0.5 rounded font-bold uppercase text-[10px] bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                        {visit.status}
                      </span>
                      {visit.visitType && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-[10px]">
                          {visit.visitType}
                        </span>
                      )}
                      {visit.geofenceStatus && (
                        <span
                          className={`px-2 py-0.5 rounded font-semibold text-[10px] ${
                            visit.geofenceStatus === 'Inside Site Radius'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                        >
                          GPS: {visit.geofenceStatus}
                          {visit.distanceFromSiteMeters !== undefined ? ` (${visit.distanceFromSiteMeters}m)` : ''}
                        </span>
                      )}
                    </div>

                    <h4 className="text-base font-bold text-slate-900 dark:text-white">
                      {visit.siteName || visit.clientName}
                    </h4>
                    <p className="text-slate-500 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      {visit.clientAddress}
                    </p>
                    <p className="text-slate-700 dark:text-slate-300 italic">"{visit.purpose}"</p>

                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500 pt-1">
                      <span>Lead: <strong className="text-slate-800 dark:text-slate-200">{visit.employeeName}</strong></span>
                      {visit.projectName && <span>Project: <strong className="text-blue-600">{visit.projectName}</strong></span>}
                      {visit.taskTitle && <span>Task: <strong className="text-slate-700 dark:text-slate-200">{visit.taskTitle}</strong></span>}
                      {visit.arrivalTime && <span>Arrived: <strong className="font-mono">{visit.arrivalTime}</strong></span>}
                      {visit.exitTime && <span>Exited: <strong className="font-mono">{visit.exitTime}</strong></span>}
                    </div>
                  </div>

                  {/* Mileage & Actions */}
                  <div className="flex flex-wrap items-center gap-3 shrink-0">
                    <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-right font-mono tabular-nums">
                      <div className="text-[10px] font-sans text-slate-400 uppercase">Odometer Payout</div>
                      <div className="font-bold text-slate-800 dark:text-slate-200">
                        {visit.distanceKm} KM (@ ₹{visit.ratePerKm})
                      </div>
                      <div className="font-bold text-emerald-600 dark:text-emerald-400">
                        ₹{visit.reimbursementAmount.toLocaleString('en-IN')}
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        handleLoadVisitIntoOcr(visit);
                        setActiveTab('ocr');
                      }}
                      className="px-3 py-2.5 rounded-xl border border-emerald-500/40 bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-1.5"
                    >
                      <CreditCard className="w-4 h-4" />
                      {visit.ocrConfirmed ? 'Card Verified' : 'Scan / Edit Card'}
                    </button>

                    <button
                      onClick={() => {
                        handleLoadVisitIntoReport(visit);
                        setActiveTab('reports');
                      }}
                      className="px-3 py-2.5 rounded-xl border border-blue-500/40 bg-blue-50/50 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 font-semibold flex items-center gap-1.5"
                    >
                      <FileText className="w-4 h-4" />
                      Visit Report
                    </button>
                  </div>
                </div>

                {/* Live 9-Status Workflow Actions */}
                {canEditVisit && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase text-slate-400 mr-2">Workflow Stage:</span>
                    {WORKFLOW_STAGES.map((stage) => (
                      <button
                        key={stage}
                        onClick={() => advanceSiteVisitWorkflow(visit.id, stage)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                          visit.status === stage
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {stage}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: INTERACTIVE CARD OCR STUDIO */}
      {activeTab === 'ocr' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          {/* Left: Card Capture / Upload & Raw Text */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Camera className="w-4 h-4 text-emerald-600" />
                Capture / Upload Visiting or Site Card
              </h3>
              <select
                value={ocrVisitId}
                onChange={(e) => {
                  const v = scopedVisits.find((x) => x.id === e.target.value);
                  if (v) handleLoadVisitIntoOcr(v);
                }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
              >
                {scopedVisits.map((v) => (
                  <option key={v.id} value={v.id}>{v.id} — {v.siteName || v.clientName}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="cursor-pointer border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-3 bg-slate-50 dark:bg-slate-800/50 space-y-2 block">
                <div className="flex items-center justify-between font-semibold text-slate-700 dark:text-slate-200">
                  <span>Front Side Scan</span>
                  <Upload className="w-3.5 h-3.5 text-emerald-600" />
                </div>
                <img
                  src={frontPreviewUrl || selectedOcrVisit?.cardFrontUrl || DEFAULT_CARD_SVG}
                  alt="Card Front"
                  className="w-full h-28 object-cover rounded-lg border border-slate-200 dark:border-slate-700"
                />
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => handleCardImageUpload('front', e.target.files?.[0])}
                />
                <span className="block text-[10px] text-center text-blue-600 font-semibold">Click to Upload / Camera</span>
              </label>

              <label className="cursor-pointer border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-3 bg-slate-50 dark:bg-slate-800/50 space-y-2 block">
                <div className="flex items-center justify-between font-semibold text-slate-700 dark:text-slate-200">
                  <span>Back Side Scan</span>
                  <Upload className="w-3.5 h-3.5 text-emerald-600" />
                </div>
                <img
                  src={backPreviewUrl || selectedOcrVisit?.cardBackUrl || DEFAULT_CARD_SVG}
                  alt="Card Back"
                  className="w-full h-28 object-cover rounded-lg border border-slate-200 dark:border-slate-700"
                />
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => handleCardImageUpload('back', e.target.files?.[0])}
                />
                <span className="block text-[10px] text-center text-blue-600 font-semibold">Click to Upload / Camera</span>
              </label>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="font-bold text-slate-700 dark:text-slate-300">Scanned Card Text Buffer</label>
                <button
                  type="button"
                  onClick={handleRunInteractiveOcr}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Run AI Card OCR
                </button>
              </div>
              <textarea
                rows={5}
                value={rawCardText}
                onChange={(e) => setRawCardText(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-[11px]"
              />
            </div>
          </div>

          {/* Right: Editable Extracted Fields + Safe Confirmation */}
          <form
            onSubmit={handleConfirmOcrSave}
            className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Review & Edit Extracted Contact Metadata
              </h3>
              {selectedOcrVisit?.ocrConfirmed && (
                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold text-[10px]">
                  Previously Confirmed
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                { key: 'contactPerson', label: 'Contact Name' },
                { key: 'companyName', label: 'Company / Organization' },
                { key: 'designation', label: 'Designation' },
                { key: 'phone', label: 'Phone / Mobile' },
                { key: 'email', label: 'Email' },
                { key: 'website', label: 'Website' },
              ].map((f) => (
                <div key={f.key}>
                  <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">{f.label}</label>
                  <input
                    type="text"
                    value={(ocrFields as any)[f.key]}
                    onChange={(e) => setOcrFields((prev) => ({ ...prev, [f.key]: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              ))}
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Extracted Address</label>
                <input
                  type="text"
                  value={ocrFields.address}
                  onChange={(e) => setOcrFields((prev) => ({ ...prev, address: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>

            {selectedOcrVisit?.ocrConfirmed && (
              <label className="flex items-center gap-2 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={overwriteConfirmed}
                  onChange={(e) => setOverwriteConfirmed(e.target.checked)}
                />
                Confirm overwrite of existing verified visit contact information
              </label>
            )}

            {canEditVisit && (
              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Confirm & Save OCR to Visit
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {/* TAB 3: VISIT REPORTS & MANAGER APPROVALS */}
      {activeTab === 'reports' && (
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Structured Site Visit Report & Approval</h3>
              <p className="text-slate-500">Current Report Status: <strong className="text-blue-600">{selectedReportVisit?.visitReport?.status || 'Draft'}</strong></p>
            </div>
            <select
              value={reportVisitId}
              onChange={(e) => {
                const v = scopedVisits.find((x) => x.id === e.target.value);
                if (v) handleLoadVisitIntoReport(v);
              }}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
            >
              {scopedVisits.map((v) => (
                <option key={v.id} value={v.id}>{v.id} — {v.siteName || v.clientName} ({v.visitReport?.status || 'Draft'})</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block font-bold text-slate-500 uppercase text-[10px] mb-1">Visit Summary</label>
              <textarea
                rows={2}
                value={reportDraft.visitSummary}
                onChange={(e) => setReportDraft((p) => ({ ...p, visitSummary: e.target.value }))}
                className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-500 uppercase text-[10px] mb-1">Work Performed</label>
              <textarea
                rows={2}
                value={reportDraft.workPerformed}
                onChange={(e) => setReportDraft((p) => ({ ...p, workPerformed: e.target.value }))}
                className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-500 uppercase text-[10px] mb-1">Customer Feedback</label>
              <input
                type="text"
                value={reportDraft.customerFeedback}
                onChange={(e) => setReportDraft((p) => ({ ...p, customerFeedback: e.target.value }))}
                className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-500 uppercase text-[10px] mb-1">Issues Found / Risks</label>
              <input
                type="text"
                value={reportDraft.issuesFound}
                onChange={(e) => setReportDraft((p) => ({ ...p, issuesFound: e.target.value }))}
                className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-500 uppercase text-[10px] mb-1">Materials Used</label>
              <input
                type="text"
                value={reportDraft.materialsUsed}
                onChange={(e) => setReportDraft((p) => ({ ...p, materialsUsed: e.target.value }))}
                className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-500 uppercase text-[10px] mb-1">Next Action & Follow-Up Date</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={reportDraft.nextAction}
                  onChange={(e) => setReportDraft((p) => ({ ...p, nextAction: e.target.value }))}
                  className="flex-1 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <input
                  type="date"
                  value={reportDraft.followUpDate}
                  onChange={(e) => setReportDraft((p) => ({ ...p, followUpDate: e.target.value }))}
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            {canEditVisit && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => selectedReportVisit && saveSiteVisitReport(selectedReportVisit.id, reportDraft, 'draft')}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold"
                >
                  Save Draft
                </button>
                <button
                  onClick={() => selectedReportVisit && saveSiteVisitReport(selectedReportVisit.id, reportDraft, 'submit')}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold"
                >
                  Submit Visit Report
                </button>
              </div>
            )}

            {perms.canApproveVisitReports && selectedReportVisit && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={reviewRemarksInput}
                  onChange={(e) => setReviewRemarksInput(e.target.value)}
                  placeholder="Manager review remarks..."
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <button
                  onClick={() => saveSiteVisitReport(selectedReportVisit.id, reportDraft, 'approve', reviewRemarksInput || 'Approved')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                >
                  Approve
                </button>
                <button
                  onClick={() => saveSiteVisitReport(selectedReportVisit.id, reportDraft, 'request_correction', reviewRemarksInput || 'Needs revision')}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 text-white font-bold"
                >
                  Correction
                </button>
                <button
                  onClick={() => saveSiteVisitReport(selectedReportVisit.id, reportDraft, 'reject', reviewRemarksInput || 'Rejected')}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold"
                >
                  Reject
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: SITES & GEOFENCE CONFIGURATOR */}
      {activeTab === 'sites' && (
        <div className="space-y-5 text-xs">
          <div className="flex justify-between items-center">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Master Site Locations & Geofences</h3>
            {perms.canConfigureGeofences && (
              <button
                onClick={() => setIsNewSiteOpen(true)}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-bold flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Add Site & Geofence
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sites.map((site) => (
              <div key={site.id} className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-emerald-600">{site.id}</span>
                  <button
                    disabled={!perms.canConfigureGeofences}
                    onClick={() => updateSite(site.id, { activeGeofence: !site.activeGeofence })}
                    className={`px-2.5 py-0.5 rounded font-bold text-[10px] ${
                      site.activeGeofence ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    Geofence: {site.activeGeofence ? 'ACTIVE' : 'PAUSED'}
                  </button>
                </div>
                <div className="font-bold text-sm text-slate-900 dark:text-white">{site.name}</div>
                <div className="text-slate-500">{site.customerOrganization} · {site.address}</div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 font-mono">
                  <span>Lat/Lng: {site.lat.toFixed(4)}, {site.lng.toFixed(4)}</span>
                  <div className="flex items-center gap-2">
                    <span>Radius: {site.geofenceRadiusMeters}m</span>
                    {perms.canConfigureGeofences && (
                      <button
                        onClick={() => updateSite(site.id, { geofenceRadiusMeters: site.geofenceRadiusMeters === 500 ? 750 : 500 })}
                        className="text-blue-600 underline font-sans"
                      >
                        Toggle 500/750m
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Recent Geofence Events */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
            <h4 className="font-bold text-sm text-slate-900 dark:text-white">Verified Geofence Entry & Exit Events</h4>
            {geofenceEvents
              .filter((ev) => dataScope === 'all' || dataScope === 'hr_company' || dataScope === 'limited' || isEmployeeInScope(ev.employeeId, ev.employeeName))
              .map((ev) => (
                <div key={ev.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                  <div>
                    <span className="font-bold text-emerald-600 mr-2">{ev.eventType}</span>
                    <strong className="text-slate-900 dark:text-white">{ev.employeeName}</strong> at {ev.siteName}
                  </div>
                  <div className="font-mono text-slate-500">
                    Entry: {ev.entryTime} {ev.exitTime ? `· Exit: ${ev.exitTime}` : ''} · ±{ev.accuracyMeters}m
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Schedule / Log New Visit Modal */}
      {isNewVisitModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden text-xs">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h4 className="font-bold text-sm text-slate-900 dark:text-white">Schedule / Log Interconnected Site Visit</h4>
              <button onClick={() => setIsNewVisitModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleCreateVisitSubmit} className="p-5 overflow-y-auto space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-500 mb-1">Site Location</label>
                  <select
                    value={newVisit.siteId}
                    onChange={(e) => handleSiteSelectChange(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>{s.name} ({s.city})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-500 mb-1">Linked Project</label>
                  <select
                    value={newVisit.projectId}
                    onChange={(e) => setNewVisit((p) => ({ ...p, projectId: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-500 mb-1">Linked Task</label>
                  <select
                    value={newVisit.taskId}
                    onChange={(e) => setNewVisit((p) => ({ ...p, taskId: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {tasks.map((t) => (
                      <option key={t.id} value={t.id}>{t.id} — {t.title}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-500 mb-1">Assigned Engineer</label>
                  <select
                    value={newVisit.employeeId}
                    onChange={(e) => setNewVisit((p) => ({ ...p, employeeId: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {(dataScope === 'self' || dataScope === 'team' ? scopedEmployees : employees).map((e) => (
                      <option key={e.id} value={e.id}>{e.fullName} ({e.employeeCode})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-500 mb-1">Visit Type</label>
                  <select
                    value={newVisit.visitType}
                    onChange={(e) => setNewVisit((p) => ({ ...p, visitType: e.target.value as SiteVisitType }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {VISIT_TYPES.map((vt) => (
                      <option key={vt} value={vt}>{vt}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-500 mb-1">Visit Date & Priority</label>
                  <div className="flex gap-2">
                    <input
                      type="date"
                      value={newVisit.visitDate}
                      onChange={(e) => setNewVisit((p) => ({ ...p, visitDate: e.target.value }))}
                      className="flex-1 px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                    />
                    <select
                      value={newVisit.priority}
                      onChange={(e) => setNewVisit((p) => ({ ...p, priority: e.target.value as any }))}
                      className="px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    >
                      <option value="Urgent">Urgent</option>
                      <option value="High">High</option>
                      <option value="Medium">Medium</option>
                      <option value="Low">Low</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block font-semibold text-slate-500 mb-1">Customer / Organization *</label>
                  <input
                    required
                    type="text"
                    value={newVisit.clientName}
                    onChange={(e) => setNewVisit((p) => ({ ...p, clientName: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-500 mb-1">Site Contact Person & Phone</label>
                  <input
                    type="text"
                    value={`${newVisit.contactPerson}${newVisit.contactNumber ? ' · ' + newVisit.contactNumber : ''}`}
                    onChange={(e) => setNewVisit((p) => ({ ...p, contactPerson: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-500 mb-1">Site Address *</label>
                  <input
                    required
                    type="text"
                    value={newVisit.clientAddress}
                    onChange={(e) => setNewVisit((p) => ({ ...p, clientAddress: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-500 mb-1">Purpose & Field Instructions *</label>
                  <textarea
                    required
                    rows={2}
                    value={newVisit.purpose}
                    onChange={(e) => setNewVisit((p) => ({ ...p, purpose: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-500 mb-1">Start Odometer</label>
                  <input
                    type="number"
                    value={newVisit.startOdometer}
                    onChange={(e) => {
                      const start = Number(e.target.value);
                      const dist = Math.max(0, newVisit.endOdometer - start);
                      setNewVisit((p) => ({ ...p, startOdometer: start, distanceKm: dist, reimbursementAmount: dist * defaultRatePerKm }));
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-500 mb-1">End Odometer (Est. Payout: ₹{newVisit.distanceKm * defaultRatePerKm})</label>
                  <input
                    type="number"
                    value={newVisit.endOdometer}
                    onChange={(e) => {
                      const end = Number(e.target.value);
                      const dist = Math.max(0, end - newVisit.startOdometer);
                      setNewVisit((p) => ({ ...p, endOdometer: end, distanceKm: dist, reimbursementAmount: dist * defaultRatePerKm }));
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button type="button" onClick={() => setIsNewVisitModalOpen(false)} className="px-4 py-2 rounded-lg border">
                  Cancel
                </button>
                <button type="submit" className="px-5 py-2 rounded-lg bg-emerald-600 text-white font-bold">
                  Save & Dispatch Visit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Site Modal */}
      {isNewSiteOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm">Add Site Location & Geofence</h4>
              <button onClick={() => setIsNewSiteOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleCreateSiteSubmit} className="space-y-3">
              <input
                required
                placeholder="Site Name (e.g. Cuttack 132kV Grid Substation)"
                value={siteForm.name}
                onChange={(e) => setSiteForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <input
                required
                placeholder="Customer Organization"
                value={siteForm.customerOrganization}
                onChange={(e) => setSiteForm((p) => ({ ...p, customerOrganization: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <input
                required
                placeholder="Full Address"
                value={siteForm.address}
                onChange={(e) => setSiteForm((p) => ({ ...p, address: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <div className="grid grid-cols-3 gap-2 font-mono">
                <input
                  type="number"
                  step="0.0001"
                  value={siteForm.lat}
                  onChange={(e) => setSiteForm((p) => ({ ...p, lat: Number(e.target.value) }))}
                  placeholder="Lat"
                  className="px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <input
                  type="number"
                  step="0.0001"
                  value={siteForm.lng}
                  onChange={(e) => setSiteForm((p) => ({ ...p, lng: Number(e.target.value) }))}
                  placeholder="Lng"
                  className="px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <input
                  type="number"
                  value={siteForm.geofenceRadiusMeters}
                  onChange={(e) => setSiteForm((p) => ({ ...p, geofenceRadiusMeters: Number(e.target.value) }))}
                  placeholder="Radius (m)"
                  className="px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsNewSiteOpen(false)} className="px-3 py-1.5 rounded-lg border">Cancel</button>
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-bold">Save Site</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
