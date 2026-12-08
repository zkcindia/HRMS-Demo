import React, { useState, useMemo, useEffect } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import {
  UserCheck,
  CheckCircle2,
  Plus,
  Search,
  ShieldCheck,
  Check,
  ArrowRight,
  UserPlus,
  FolderLock,
  Workflow,
  ClipboardList,
  Lock,
  AlertTriangle,
  History,
  Save,
} from 'lucide-react';
import {
  OnboardingStageKey,
  OnboardingStageStatus,
  EmployeeOnboardingProgress,
  Employee,
} from '../../types/hrms';
import { OnboardingDocumentVault } from '../common/OnboardingDocumentVault';
import { EnrollEmployeeModal, ONBOARDING_TRACKS } from '../common/EnrollEmployeeModal';
import { AddEmployeeModal } from '../common/AddEmployeeModal';
import {
  defaultInductionChecklistTemplate,
  defaultFinalChecklistTemplate,
} from '../../data/learningProgramsData';
import {
  MANDATORY_ONBOARDING_DOC_IDS,
  MANDATORY_ONBOARDING_MISSING_MESSAGE,
  isOnboardingDocumentSatisfied,
  getOnboardingDocumentDisplayStatus,
} from '../../data/vaultDocumentsData';
import { BranchLocation } from '../../types/hrms';
import { getBranchNameById } from '../../utils/branchMaster';
import { CANONICAL_WORK_LOCATIONS } from '../../utils/employeeMappingEngine';

export type OnboardingTab =
  | 'new_joiners'
  | 'employee_onboarding'
  | 'documents'
  | 'induction'
  | 'checklist'
  | 'final_review'
  | 'completed';

export type OnboardingEmployeeSubSection =
  | 'new_joiner'
  | 'overview'
  | 'documents'
  | 'induction'
  | 'checklist'
  | 'final_review'
  | 'completed';

interface OnboardingModuleProps {
  initialTab?: string;
  initialEmployeeSection?: string;
}

const ONBOARDING_WORKFLOW_STEPS: {
  order: number;
  key: OnboardingStageKey;
  label: string;
  compactLabel: string;
  shortLabel: string;
  sub: string;
  section: OnboardingEmployeeSubSection;
  tab: OnboardingTab;
}[] = [
  { order: 1, key: 'New Joiner', label: '01. New Joiner', compactLabel: 'New Joiner', shortLabel: '01', sub: 'Profile Validated', section: 'new_joiner', tab: 'employee_onboarding' },
  { order: 2, key: 'Employee Onboarding', label: '02. Employee Onboarding', compactLabel: 'Employee Onboarding', shortLabel: '02', sub: 'Track Setup', section: 'overview', tab: 'employee_onboarding' },
  { order: 3, key: 'Documents', label: '03. Documents', compactLabel: 'Documents', shortLabel: '03', sub: 'Mandatory KYC', section: 'documents', tab: 'documents' },
  { order: 4, key: 'Induction', label: '04. Induction', compactLabel: 'Induction', shortLabel: '04', sub: 'HR & Facility', section: 'induction', tab: 'induction' },
  { order: 5, key: 'Onboarding Checklist', label: '05. Onboarding Checklist', compactLabel: 'Checklist', shortLabel: '05', sub: 'Mandatory Tasks', section: 'checklist', tab: 'checklist' },
  { order: 6, key: 'Final Review', label: '06. Final Review', compactLabel: 'Final Review', shortLabel: '06', sub: 'HR Sign-Off', section: 'final_review', tab: 'final_review' },
  { order: 7, key: 'Completed Onboarding', label: '07. Completed Onboarding', compactLabel: 'Completed', shortLabel: '07', sub: 'Onboarding Done', section: 'completed', tab: 'completed' },
];

export const getStageStatusForProgress = (
  prog: EmployeeOnboardingProgress | undefined,
  stageOrder: number
): { status: OnboardingStageStatus; lockReason: string } => {
  if (!prog) {
    if (stageOrder === 1) return { status: 'Current', lockReason: '' };
    return {
      status: 'Locked',
      lockReason: 'Initiate onboarding at Stage 01 (New Joiner) before accessing later stages.',
    };
  }

  const isAllDone = Boolean(prog.finalReviewCompleted || prog.status === 'Completed');
  if (isAllDone) {
    return { status: 'Completed', lockReason: '' };
  }

  switch (stageOrder) {
    case 1:
      return prog.newJoinerCompleted
        ? { status: 'Completed', lockReason: '' }
        : { status: 'Current', lockReason: '' };
    case 2:
      if (!prog.newJoinerCompleted) {
        return {
          status: 'Locked',
          lockReason: 'Complete Stage 01 (New Joiner) before accessing Employee Onboarding.',
        };
      }
      return prog.employeeOnboardingCompleted
        ? { status: 'Completed', lockReason: '' }
        : { status: 'Current', lockReason: '' };
    case 3:
      if (!prog.employeeOnboardingCompleted) {
        return {
          status: 'Locked',
          lockReason: 'Complete Stage 02 (Employee Onboarding) before accessing Documents.',
        };
      }
      return prog.documentsCompleted
        ? { status: 'Completed', lockReason: '' }
        : { status: 'Current', lockReason: '' };
    case 4:
      if (!prog.documentsCompleted) {
        return {
          status: 'Locked',
          lockReason: 'Complete Stage 03 (Documents) before accessing Induction.',
        };
      }
      return prog.inductionCompleted
        ? { status: 'Completed', lockReason: '' }
        : { status: 'Current', lockReason: '' };
    case 5:
      if (!prog.inductionCompleted) {
        return {
          status: 'Locked',
          lockReason: 'Complete Stage 04 (Induction) before accessing Onboarding Checklist.',
        };
      }
      return prog.checklistCompleted
        ? { status: 'Completed', lockReason: '' }
        : { status: 'Current', lockReason: '' };
    case 6:
      if (!prog.checklistCompleted) {
        return {
          status: 'Locked',
          lockReason: 'Complete Stage 05 (Onboarding Checklist) before accessing Final Review.',
        };
      }
      return prog.finalReviewCompleted
        ? { status: 'Completed', lockReason: '' }
        : { status: 'Current', lockReason: '' };
    case 7:
      if (!prog.finalReviewCompleted) {
        return {
          status: 'Locked',
          lockReason: 'Complete Stage 06 (Final Review) before accessing Completed Onboarding.',
        };
      }
      return { status: 'Completed', lockReason: '' };
    default:
      return { status: 'Locked', lockReason: 'Previous stage must be completed first.' };
  }
};

export const getActiveSubSectionForProgress = (
  prog?: EmployeeOnboardingProgress
): OnboardingEmployeeSubSection => {
  if (!prog || !prog.newJoinerCompleted) return 'new_joiner';
  if (!prog.employeeOnboardingCompleted) return 'overview';
  if (!prog.documentsCompleted) return 'documents';
  if (!prog.inductionCompleted) return 'induction';
  if (!prog.checklistCompleted) return 'checklist';
  if (!prog.finalReviewCompleted && prog.status !== 'Completed') return 'final_review';
  return 'completed';
};

export const OnboardingModule: React.FC<OnboardingModuleProps> = ({
  initialTab,
  initialEmployeeSection,
}) => {
  const {
    onboardingProgressList,
    vaultDocuments,
    documentCategories,
    employees,
    autoAssignOnboardingProgram,
    completeNewJoinerStage,
    saveEmployeeOnboardingDraft,
    completeEmployeeOnboardingStage,
    completeDocumentsStage,
    toggleChecklistItem,
    completeChecklistStage,
    toggleInductionItem,
    completeInductionStage,
    approveOnboardingByHR,
    probationRecords,
    branches,
    activeBranch,
    employeeMappings,
    updateEmployee,
    setActiveModule,
    showToast,
    getActorDisplayName,
  } = useHRMS();

  const { effectiveRole, can, dataScope, currentEmployee, scopedEmployees, scopedBranches, isEmployeeInScope } = useRbac();
  const canViewOnboarding = can('onboarding', 'view');
  const canCreateOnboarding = can('onboarding', 'create');
  const canEditOnboarding = can('onboarding', 'edit') || can('onboarding', 'manage');
  const canApproveOnboarding = can('onboarding', 'approve') || can('onboarding', 'manage');
  const isAuthorizedOnboardingActor = canCreateOnboarding || canEditOnboarding;

  const scopedEmployeePool = useMemo(
    () => (dataScope === 'self' || dataScope === 'team' ? scopedEmployees : employees),
    [dataScope, scopedEmployees, employees]
  );

  const normalizeTab = (t?: string): OnboardingTab => {
    if (t === 'documents') return 'documents';
    if (t === 'induction') return 'induction';
    if (t === 'checklist' || t === 'final_checklist') return 'checklist';
    if (t === 'final_review') return 'final_review';
    if (t === 'completed') return 'completed';
    if (t === 'new_joiners') return 'new_joiners';
    if (t === 'employee_onboarding' || t === 'onboarding_journey') return 'employee_onboarding';
    return 'new_joiners';
  };

  const normalizeSubSection = (s?: string): OnboardingEmployeeSubSection => {
    if (s === 'new_joiner') return 'new_joiner';
    if (s === 'documents') return 'documents';
    if (s === 'induction') return 'induction';
    if (s === 'checklist' || s === 'final_checklist') return 'checklist';
    if (s === 'final_review') return 'final_review';
    if (s === 'completed') return 'completed';
    return 'overview';
  };

  const [activeTab, setActiveTab] = useState<OnboardingTab>(() => normalizeTab(initialTab));
  const [employeeSection, setEmployeeSection] = useState<OnboardingEmployeeSubSection>(() =>
    normalizeSubSection(initialEmployeeSection)
  );

  // Selected employee across all Onboarding steps
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(
    currentEmployee?.id ||
      onboardingProgressList.find((p) => p.employeeId === 'EMP-1008')?.employeeId ||
      onboardingProgressList[0]?.employeeId ||
      scopedEmployeePool[0]?.id ||
      ''
  );

  useEffect(() => {
    if (scopedEmployeePool.length > 0 && !scopedEmployeePool.some((e) => e.id === selectedEmployeeId)) {
      setSelectedEmployeeId(currentEmployee?.id || scopedEmployeePool[0].id);
    }
  }, [scopedEmployeePool, selectedEmployeeId, currentEmployee?.id]);

  useEffect(() => {
    if (initialTab) {
      const nextTab = normalizeTab(initialTab);
      if (nextTab === 'documents' && getStageStatusForProgress(currentProgress, 3).status === 'Locked') {
        const eligible = onboardingProgressList.find((p) => p.employeeOnboardingCompleted);
        if (eligible) setSelectedEmployeeId(eligible.employeeId);
      }
      setActiveTab(nextTab);
    }
  }, [initialTab]);

  useEffect(() => {
    if (initialEmployeeSection) setEmployeeSection(normalizeSubSection(initialEmployeeSection));
  }, [initialEmployeeSection]);

  // Filters & Modals
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDepartment, setFilterDepartment] = useState('All');
  const [filterBranch, setFilterBranch] = useState<string>(activeBranch);
  const [docValidationError, setDocValidationError] = useState<string | null>(null);

  useEffect(() => {
    setDocValidationError(null);
  }, [selectedEmployeeId]);

  useEffect(() => {
    setFilterBranch(activeBranch);
  }, [activeBranch]);

  const [isEnrollModalOpen, setIsEnrollModalOpen] = useState(false);
  const [enrollPreSelectedEmpId, setEnrollPreSelectedEmpId] = useState<string | undefined>(undefined);
  const [isAddEmployeeModalOpen, setIsAddEmployeeModalOpen] = useState(false);
  const [showCompletedDetails, setShowCompletedDetails] = useState(false);

  // HR Final Review State
  const [hrRemarks, setHrRemarks] = useState(
    'All KYC documents, Day 1 HR & facility induction, and mandatory onboarding checklist verified. Employee onboarding completed.'
  );

  const selectedEmployee = useMemo(
    () => scopedEmployeePool.find((e) => e.id === selectedEmployeeId) || scopedEmployeePool[0],
    [scopedEmployeePool, selectedEmployeeId]
  );

  const currentProgress: EmployeeOnboardingProgress | undefined = useMemo(() => {
    return onboardingProgressList.find((p) => p.employeeId === selectedEmployeeId);
  }, [onboardingProgressList, selectedEmployeeId]);

  // Stage 01 New Joiner Editable Draft State (preserves partial progress without completing)
  const [njForm, setNjForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    joiningDate: '',
    department: '',
    designation: '',
    branchId: '' as BranchLocation | '',
    branchName: '',
    workLocationId: '',
    employmentType: 'Probation' as Employee['employmentType'],
    reportingManager: '',
  });

  useEffect(() => {
    setShowCompletedDetails(false);
    if (selectedEmployee) {
      const normalizedType: Employee['employmentType'] =
        selectedEmployee.employmentType === 'Contract' || selectedEmployee.employmentType === 'Intern'
          ? selectedEmployee.employmentType
          : 'Probation';
      const resolvedBranchId =
        currentProgress?.branchId ||
        selectedEmployee.branchId ||
        selectedEmployee.branch ||
        '';
      const resolvedBranchName = resolvedBranchId
        ? getBranchNameById(resolvedBranchId, selectedEmployee.branchName)
        : selectedEmployee.branchName || '';
      const existingWorkLoc =
        employeeMappings[selectedEmployee.id]?.workLocationId ||
        CANONICAL_WORK_LOCATIONS.find((w) => w.branchId === resolvedBranchId)?.id ||
        '';
      setNjForm({
        fullName: selectedEmployee.fullName || '',
        email: selectedEmployee.email || '',
        phone: selectedEmployee.phone || '',
        joiningDate: selectedEmployee.joiningDate || selectedEmployee.dateOfJoining || '',
        department: selectedEmployee.department || '',
        designation: selectedEmployee.designation || '',
        branchId: resolvedBranchId,
        branchName: resolvedBranchName,
        workLocationId: existingWorkLoc,
        employmentType:
          currentProgress?.status === 'Completed'
            ? selectedEmployee.employmentType || 'Probation'
            : normalizedType,
        reportingManager: selectedEmployee.reportingManager || '',
      });
    }
  }, [selectedEmployee, currentProgress?.status, currentProgress?.branchId, employeeMappings]);

  // Stage 02 Employee Onboarding Draft State
  const [stage2Form, setStage2Form] = useState({
    trackId: 'ONB-TRACK-STD',
    startDate: new Date().toISOString().split('T')[0],
    expectedCompletionDate: '',
    assignedHr: getActorDisplayName(),
    assignedManager: selectedEmployee?.reportingManager || 'Reporting Manager',
    coordinator: 'HR Coordinator',
    notes: '',
  });

  useEffect(() => {
    if (currentProgress) {
      const meta = currentProgress.onboardingMetadata;
      const startDt = meta?.startDate || currentProgress.joiningDate || new Date().toISOString().split('T')[0];
      const trackObj = ONBOARDING_TRACKS.find((t) => t.id === (meta?.trackId || currentProgress.programId)) || ONBOARDING_TRACKS[0];
      const expDt =
        meta?.expectedCompletionDate ||
        new Date(new Date(startDt).getTime() + trackObj.durationDays * 86400000).toISOString().split('T')[0];

      setStage2Form({
        trackId: meta?.trackId || currentProgress.programId || 'ONB-TRACK-STD',
        startDate: startDt,
        expectedCompletionDate: expDt,
        assignedHr: meta?.assignedHr || getActorDisplayName(),
        assignedManager: meta?.assignedManager || selectedEmployee?.reportingManager || 'Reporting Manager',
        coordinator: meta?.coordinator || 'HR Coordinator',
        notes: meta?.notes || '',
      });
    }
  }, [currentProgress, selectedEmployee]);

  // Enforce that changing employee or tab keeps user in an unlocked stage and matching tab
  useEffect(() => {
    const tabOrderMap: Partial<Record<OnboardingTab, number>> = {
      documents: 3,
      induction: 4,
      checklist: 5,
      final_review: 6,
      completed: 7,
    };

    if (activeTab === 'employee_onboarding') {
      if (!currentProgress || !currentProgress.newJoinerCompleted) {
        if (employeeSection !== 'new_joiner') setEmployeeSection('new_joiner');
      } else if (employeeSection !== 'new_joiner' && employeeSection !== 'overview') {
        setEmployeeSection('overview');
      }
      return;
    }

    const activeTabOrder = tabOrderMap[activeTab];
    if (activeTabOrder && getStageStatusForProgress(currentProgress, activeTabOrder).status === 'Locked') {
      const safeSub = getActiveSubSectionForProgress(currentProgress);
      const safeTab = ONBOARDING_WORKFLOW_STEPS.find((s) => s.section === safeSub)?.tab || 'employee_onboarding';
      setActiveTab(safeTab);
      setEmployeeSection(safeSub);
    }
  }, [selectedEmployeeId, currentProgress, employeeSection, activeTab]);

  // Mandatory Onboarding Documents evaluation (ONLY Aadhaar Card, PAN Card, Bank Passbook)
  const mandatoryDocEvaluation = useMemo(() => {
    const mandatoryCats = documentCategories.filter((c) =>
      (MANDATORY_ONBOARDING_DOC_IDS as readonly string[]).includes(c.id)
    );
    const empDocs = vaultDocuments.filter((d) => d.employeeId === selectedEmployeeId);
    const rows = mandatoryCats.map((cat) => {
      const doc = empDocs.find((d) => d.categoryId === cat.id);
      return {
        category: cat,
        doc,
        isSatisfied: isOnboardingDocumentSatisfied(doc),
        statusLabel: getOnboardingDocumentDisplayStatus(doc),
      };
    });
    const satisfiedCount = rows.filter((r) => r.isSatisfied).length;
    const allMandatorySatisfied = rows.length > 0 && rows.every((r) => r.isSatisfied);
    return {
      rows,
      satisfiedCount,
      totalMandatory: mandatoryCats.length,
      allMandatorySatisfied,
    };
  }, [documentCategories, vaultDocuments, selectedEmployeeId]);

  const scopedProgressList = useMemo(() => {
    if (dataScope !== 'self' && dataScope !== 'team') return onboardingProgressList;
    return onboardingProgressList.filter((p) => isEmployeeInScope(p.employeeId, p.employeeName));
  }, [onboardingProgressList, dataScope, isEmployeeInScope]);

  const completedEmployees = useMemo(
    () => scopedProgressList.filter((p) => p.finalReviewCompleted || p.status === 'Completed'),
    [scopedProgressList]
  );

  const openEmployeeStage = (
    empId: string,
    targetTab: OnboardingTab,
    targetSub?: OnboardingEmployeeSubSection,
    bypassLockCheck = false
  ) => {
    const targetProg = onboardingProgressList.find((p) => p.employeeId === empId);
    setSelectedEmployeeId(empId);

    const subToOrder: Record<OnboardingEmployeeSubSection, number> = {
      new_joiner: 1,
      overview: 2,
      documents: 3,
      induction: 4,
      checklist: 5,
      final_review: 6,
      completed: 7,
    };

    const desiredSub = targetSub || getActiveSubSectionForProgress(targetProg);
    const desiredOrder = subToOrder[desiredSub];
    const stageState = getStageStatusForProgress(targetProg, desiredOrder);

    if (!bypassLockCheck && stageState.status === 'Locked') {
      const safeSub = getActiveSubSectionForProgress(targetProg);
      const safeTab = ONBOARDING_WORKFLOW_STEPS.find((s) => s.section === safeSub)?.tab || 'employee_onboarding';
      setActiveTab(safeTab);
      setEmployeeSection(safeSub);
      showToast('warning', stageState.lockReason, 'Sequential Stage Locked');
      return;
    }

    const resolvedTab =
      targetTab === 'employee_onboarding' && desiredOrder >= 3
        ? ONBOARDING_WORKFLOW_STEPS.find((s) => s.order === desiredOrder)?.tab || targetTab
        : targetTab;

    setActiveTab(resolvedTab);
    setEmployeeSection(desiredSub);
  };

  const departments = useMemo(
    () => Array.from(new Set(scopedEmployeePool.map((e) => e.department))),
    [scopedEmployeePool]
  );

  const filteredJoiners = useMemo(() => {
    return scopedEmployeePool.filter((emp) => {
      const empBranchId = emp.branchId || emp.branch;
      const matchesBranch = filterBranch === 'all' || empBranchId === filterBranch;
      const matchesSearch =
        emp.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        emp.employeeCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
        emp.designation.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesDept = filterDepartment === 'All' || emp.department === filterDepartment;
      return matchesBranch && matchesSearch && matchesDept;
    });
  }, [scopedEmployeePool, searchQuery, filterDepartment, filterBranch]);

  const handleApproveFinalReview = () => {
    if (!currentProgress) return;
    if (!canApproveOnboarding) {
      showToast('error', 'Only HR / Admin roles can complete Final Review.', 'Permission Denied');
      return;
    }
    const approverName = getActorDisplayName();

    const ok = approveOnboardingByHR(currentProgress.id, approverName, hrRemarks);
    if (ok) {
      setActiveTab('completed');
      setEmployeeSection('completed');
    }
  };

  const isSelectedCompleted = Boolean(
    currentProgress?.finalReviewCompleted || currentProgress?.status === 'Completed'
  );

  // Reusable RBAC & Sequential Lock Callout
  const renderRbacNotice = () => {
    if (isAuthorizedOnboardingActor) return null;
    return (
      <div className="px-3.5 py-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center gap-2.5 text-xs text-amber-900 dark:text-amber-200">
        <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
        <span>
          Read-only view ({effectiveRole.replace(/_/g, ' ')}). HR or Admin permissions are required to update stages.
        </span>
      </div>
    );
  };

  const renderLockedStageNotice = (stageOrder: number, stageTitle: string) => {
    const info = getStageStatusForProgress(currentProgress, stageOrder);
    const activeSafeSub = getActiveSubSectionForProgress(currentProgress);
    const activeSafeStep = ONBOARDING_WORKFLOW_STEPS.find((s) => s.section === activeSafeSub);
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center space-y-3">
        <Lock className="w-6 h-6 text-slate-400 mx-auto" />
        <div className="space-y-1 max-w-md mx-auto">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            {stageTitle} is Locked
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">{info.lockReason}</p>
        </div>
        {currentProgress && activeSafeStep && (
          <button
            type="button"
            onClick={() => openEmployeeStage(currentProgress.employeeId, activeSafeStep.tab, activeSafeStep.section)}
            className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium inline-flex items-center gap-1.5"
          >
            Go to {activeSafeStep.compactLabel}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    );
  };

  const renderEmployeeSelectorBar = (_showSubNav = false) => (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Select Employee Onboarding File"
            disabled={dataScope === 'self'}
            value={selectedEmployeeId}
            onChange={(e) => setSelectedEmployeeId(e.target.value)}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white min-w-[210px] disabled:opacity-70"
          >
            {scopedEmployeePool.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.fullName}
              </option>
            ))}
          </select>

          {selectedEmployee && (
            <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
              <span>{selectedEmployee.department}</span>
              <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
              <span className="text-slate-500 dark:text-slate-400">{selectedEmployee.branchName}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {!currentProgress && selectedEmployee && (
            <button
              type="button"
              disabled={!canCreateOnboarding}
              title={
                !canCreateOnboarding
                  ? 'HR / Admin authorization required to initiate onboarding.'
                  : 'Start New Joiner stage'
              }
              onClick={() => {
                autoAssignOnboardingProgram(selectedEmployee.id, 'ONB-TRACK-STD');
                setActiveTab('employee_onboarding');
                setEmployeeSection('new_joiner');
              }}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Initiate
            </button>
          )}
          {currentProgress && (
            <div className="flex items-center gap-2 text-xs">
              <span className="font-mono font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                {currentProgress.completionPercentage}%
              </span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium ${
                  isSelectedCompleted
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                    : currentProgress.status === 'HR Approval Pending'
                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                    : 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                }`}
              >
                {isSelectedCompleted
                  ? 'Completed'
                  : ONBOARDING_WORKFLOW_STEPS.find(
                      (s) => s.section === getActiveSubSectionForProgress(currentProgress)
                    )?.compactLabel || currentProgress.status}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  // STAGE 01: NEW JOINER REGISTRATION & VALIDATION
  const renderNewJoinerStageView = () => {
    if (!currentProgress || !selectedEmployee) {
      return (
        <div className="space-y-4">
          {renderEmployeeSelectorBar(true)}
          {renderRbacNotice()}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-4 shadow-xs">
            <UserPlus className="w-10 h-10 text-blue-600 mx-auto" />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Onboarding Not Yet Initiated for {selectedEmployee?.fullName}
              </h3>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                Click Initiate Onboarding below to start this employee at Stage 01 (New Joiner). All subsequent stages
                remain locked until New Joiner registration is validated and completed.
              </p>
            </div>
            <button
              type="button"
              disabled={!canCreateOnboarding}
              onClick={() => {
                if (selectedEmployee) {
                  autoAssignOnboardingProgram(selectedEmployee.id, 'ONB-TRACK-STD');
                  setEmployeeSection('new_joiner');
                }
              }}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center gap-2"
            >
              <UserPlus className="w-4 h-4" />
              Start Stage 01 (New Joiner)
            </button>
          </div>
        </div>
      );
    }

    const isStage1Done = Boolean(currentProgress.newJoinerCompleted);
    const missingReq: string[] = [];
    if (!njForm.fullName.trim()) missingReq.push('Employee Name');
    if (!njForm.email.trim() && !njForm.phone.trim()) missingReq.push('Email / Phone');
    if (!njForm.joiningDate.trim()) missingReq.push('Joining Date');
    if (!njForm.department.trim()) missingReq.push('Department');
    if (!njForm.designation.trim()) missingReq.push('Designation');
    if (!njForm.branchId) missingReq.push('Branch');
    if (!njForm.employmentType.trim()) missingReq.push('Employment Type');
    if (!njForm.reportingManager.trim()) missingReq.push('Reporting Manager');
    const availableWorkLocations = CANONICAL_WORK_LOCATIONS.filter(
      (w) => !njForm.branchId || w.branchId === njForm.branchId
    );

    return (
      <div className="space-y-4">
        {renderEmployeeSelectorBar(true)}
        {renderRbacNotice()}

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                01. New Joiner Registration
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Complete required employee details to unlock Employee Onboarding.
              </p>
            </div>
            {isStage1Done ? (
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-medium inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Completed
                </span>
                <button
                  type="button"
                  onClick={() => setEmployeeSection('overview')}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  Next: Employee Onboarding
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <span className="px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[11px] font-medium">
                Current
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">Employee Full Name *</label>
              <input
                type="text"
                disabled={isSelectedCompleted || !isAuthorizedOnboardingActor}
                value={njForm.fullName}
                onChange={(e) => setNjForm({ ...njForm, fullName: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">Official Email *</label>
              <input
                type="email"
                disabled={isSelectedCompleted || !isAuthorizedOnboardingActor}
                value={njForm.email}
                onChange={(e) => setNjForm({ ...njForm, email: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">Contact Phone *</label>
              <input
                type="text"
                disabled={isSelectedCompleted || !isAuthorizedOnboardingActor}
                value={njForm.phone}
                onChange={(e) => setNjForm({ ...njForm, phone: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">Joining Date *</label>
              <input
                type="date"
                disabled={isSelectedCompleted || !isAuthorizedOnboardingActor}
                value={njForm.joiningDate}
                onChange={(e) => setNjForm({ ...njForm, joiningDate: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono disabled:opacity-60"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">Department *</label>
              <input
                type="text"
                disabled={isSelectedCompleted || !isAuthorizedOnboardingActor}
                value={njForm.department}
                onChange={(e) => setNjForm({ ...njForm, department: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">Designation *</label>
              <input
                type="text"
                disabled={isSelectedCompleted || !isAuthorizedOnboardingActor}
                value={njForm.designation}
                onChange={(e) => setNjForm({ ...njForm, designation: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">Branch *</label>
              <select
                aria-label="Branch"
                disabled={isSelectedCompleted || !isAuthorizedOnboardingActor}
                value={njForm.branchId}
                onChange={(e) => {
                  const nextBranchId = e.target.value as BranchLocation | '';
                  const nextBranchName = nextBranchId ? getBranchNameById(nextBranchId) : '';
                  const defaultWl = CANONICAL_WORK_LOCATIONS.find((w) => w.branchId === nextBranchId)?.id || '';
                  setNjForm({
                    ...njForm,
                    branchId: nextBranchId,
                    branchName: nextBranchName,
                    workLocationId: defaultWl,
                  });
                }}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-60"
              >
                <option value="">-- Select Assigned Branch --</option>
                {(scopedBranches.length > 0 ? scopedBranches : branches).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">Work Location</label>
              <select
                aria-label="Work Location"
                disabled={isSelectedCompleted || !isAuthorizedOnboardingActor}
                value={njForm.workLocationId}
                onChange={(e) => setNjForm({ ...njForm, workLocationId: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-60"
              >
                <option value="">-- Default Branch Work Location --</option>
                {availableWorkLocations.map((wl) => (
                  <option key={wl.id} value={wl.id}>
                    {wl.name} ({wl.type})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">Employment Category *</label>
              <select
                disabled={isSelectedCompleted || !isAuthorizedOnboardingActor}
                value={njForm.employmentType === 'Full-time' && !isSelectedCompleted ? 'Probation' : njForm.employmentType}
                onChange={(e) => setNjForm({ ...njForm, employmentType: e.target.value as Employee['employmentType'] })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-60"
              >
                <option value="Probation">Probation (Post-Onboarding Standard)</option>
                <option value="Contract">Contract</option>
                <option value="Intern">Intern</option>
                {isSelectedCompleted && njForm.employmentType === 'Full-time' && (
                  <option value="Full-time">Full-Time Staff (Confirmed)</option>
                )}
              </select>
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">Reporting Manager *</label>
              <input
                type="text"
                disabled={isSelectedCompleted || !isAuthorizedOnboardingActor}
                value={njForm.reportingManager}
                onChange={(e) => setNjForm({ ...njForm, reportingManager: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs">
              {!njForm.branchId ? (
                <span className="text-rose-600 font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  Please select the employee&apos;s branch/work location.
                </span>
              ) : missingReq.length > 0 ? (
                <span className="text-rose-600 font-semibold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  Missing required details: {missingReq.join(', ')}
                </span>
              ) : (
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  All required New Joiner registration fields verified.
                </span>
              )}
            </div>

            {!isSelectedCompleted && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!isAuthorizedOnboardingActor}
                  onClick={() => {
                    if (!selectedEmployee) return;
                    const resolvedName = njForm.branchId
                      ? getBranchNameById(njForm.branchId, njForm.branchName.trim())
                      : njForm.branchName.trim();
                    updateEmployee(selectedEmployee.id, {
                      fullName: njForm.fullName.trim() || selectedEmployee.fullName,
                      email: njForm.email.trim() || selectedEmployee.email,
                      phone: njForm.phone.trim() || selectedEmployee.phone,
                      joiningDate: njForm.joiningDate || selectedEmployee.joiningDate,
                      dateOfJoining: njForm.joiningDate || selectedEmployee.dateOfJoining,
                      department: njForm.department.trim() || selectedEmployee.department,
                      designation: njForm.designation.trim() || selectedEmployee.designation,
                      ...(njForm.branchId
                        ? {
                            branch: njForm.branchId as BranchLocation,
                            branchId: njForm.branchId as BranchLocation,
                            branchName: resolvedName,
                            branchMappingRequired: false,
                          }
                        : {}),
                      workLocationId: njForm.workLocationId || undefined,
                      employmentType: njForm.employmentType,
                      reportingManager: njForm.reportingManager.trim() || selectedEmployee.reportingManager,
                    });
                    showToast('info', 'New Joiner onboarding draft saved with selected branch.', 'Draft Saved');
                  }}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  Save Draft
                </button>

                <button
                  type="button"
                  disabled={!isAuthorizedOnboardingActor}
                  title={
                    !isAuthorizedOnboardingActor
                      ? 'HR / Admin access required'
                      : !njForm.branchId
                      ? "Please select the employee's branch/work location."
                      : missingReq.length > 0
                      ? `Fill required fields: ${missingReq.join(', ')}`
                      : 'Complete New Joiner stage and unlock Employee Onboarding'
                  }
                  onClick={() => {
                    if (!njForm.branchId) {
                      showToast(
                        'error',
                        "Please select the employee's branch/work location.",
                        'Branch Selection Required'
                      );
                      return;
                    }
                    const ok = completeNewJoinerStage(currentProgress.id, {
                      fullName: njForm.fullName.trim(),
                      email: njForm.email.trim(),
                      phone: njForm.phone.trim(),
                      joiningDate: njForm.joiningDate,
                      dateOfJoining: njForm.joiningDate,
                      department: njForm.department.trim(),
                      designation: njForm.designation.trim(),
                      branch: njForm.branchId,
                      branchId: njForm.branchId,
                      branchName: getBranchNameById(njForm.branchId, njForm.branchName.trim()),
                      workLocationId: njForm.workLocationId || undefined,
                      employmentType: njForm.employmentType,
                      reportingManager: njForm.reportingManager.trim(),
                    });
                    if (ok) {
                      setEmployeeSection('overview');
                    }
                  }}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center gap-2 shadow-sm"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {isStage1Done ? 'Update & Continue to Employee Onboarding' : 'Complete New Joiner & Unlock Employee Onboarding'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  // STAGE 02: EMPLOYEE ONBOARDING TRACK & METADATA SETUP
  const renderEmployeeOnboardingStageView = () => {
    const stage2Info = getStageStatusForProgress(currentProgress, 2);
    if (stage2Info.status === 'Locked' || !currentProgress) {
      return (
        <div className="space-y-4">
          {renderEmployeeSelectorBar(true)}
          {renderLockedStageNotice(2, '02. Employee Onboarding')}
        </div>
      );
    }

    const isStage2Done = Boolean(currentProgress.employeeOnboardingCompleted);
    const chosenTrack = ONBOARDING_TRACKS.find((t) => t.id === stage2Form.trackId) || ONBOARDING_TRACKS[0];

    return (
      <div className="space-y-4">
        {renderEmployeeSelectorBar(true)}
        {renderRbacNotice()}

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                02. Employee Onboarding Setup
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Assign onboarding track, timeline, and reporting manager to unlock Documents.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setEmployeeSection('new_joiner')}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-medium"
              >
                Joiner Profile
              </button>
              {isStage2Done ? (
                <>
                  <span className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-medium inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Completed
                  </span>
                  <button
                    type="button"
                    onClick={() => openEmployeeStage(currentProgress.employeeId, 'documents', 'documents')}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium inline-flex items-center gap-1.5"
                  >
                    Next: Documents
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : (
                <span className="px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[11px] font-medium">
                  Current
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="md:col-span-2 space-y-1.5">
              <label className="font-bold text-slate-700 dark:text-slate-300">Onboarding Track *</label>
              <select
                disabled={isSelectedCompleted || !isAuthorizedOnboardingActor}
                value={stage2Form.trackId}
                onChange={(e) => {
                  const tr = ONBOARDING_TRACKS.find((t) => t.id === e.target.value) || ONBOARDING_TRACKS[0];
                  const exp = new Date(new Date(stage2Form.startDate || Date.now()).getTime() + tr.durationDays * 86400000)
                    .toISOString()
                    .split('T')[0];
                  setStage2Form({ ...stage2Form, trackId: e.target.value, expectedCompletionDate: exp });
                }}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-semibold disabled:opacity-60"
              >
                {ONBOARDING_TRACKS.map((tr) => (
                  <option key={tr.id} value={tr.id}>
                    {tr.name} ({tr.durationDays} Days)
                  </option>
                ))}
              </select>
              <p className="text-[11px] text-slate-500">{chosenTrack.description}</p>
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">Onboarding Start Date *</label>
              <input
                type="date"
                disabled={isSelectedCompleted || !isAuthorizedOnboardingActor}
                value={stage2Form.startDate}
                onChange={(e) => setStage2Form({ ...stage2Form, startDate: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono disabled:opacity-60"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">Expected Completion Date *</label>
              <input
                type="date"
                disabled={isSelectedCompleted || !isAuthorizedOnboardingActor}
                value={stage2Form.expectedCompletionDate}
                onChange={(e) => setStage2Form({ ...stage2Form, expectedCompletionDate: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono disabled:opacity-60"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">Assigned HR Approver *</label>
              <input
                type="text"
                disabled={isSelectedCompleted || !isAuthorizedOnboardingActor}
                value={stage2Form.assignedHr}
                onChange={(e) => setStage2Form({ ...stage2Form, assignedHr: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">Reporting Manager *</label>
              <input
                type="text"
                disabled={isSelectedCompleted || !isAuthorizedOnboardingActor}
                value={stage2Form.assignedManager}
                onChange={(e) => setStage2Form({ ...stage2Form, assignedManager: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">Onboarding Coordinator</label>
              <input
                type="text"
                disabled={isSelectedCompleted || !isAuthorizedOnboardingActor}
                value={stage2Form.coordinator}
                onChange={(e) => setStage2Form({ ...stage2Form, coordinator: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700 dark:text-slate-300">Initial Orientation Notes</label>
              <input
                type="text"
                disabled={isSelectedCompleted || !isAuthorizedOnboardingActor}
                value={stage2Form.notes}
                onChange={(e) => setStage2Form({ ...stage2Form, notes: e.target.value })}
                placeholder="Workstation allocation, team buddy, or joining instructions..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white disabled:opacity-60"
              />
            </div>
          </div>

          {!isSelectedCompleted && (
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={!isAuthorizedOnboardingActor}
                onClick={() =>
                  saveEmployeeOnboardingDraft(currentProgress.id, {
                    trackId: chosenTrack.id,
                    trackName: chosenTrack.name,
                    startDate: stage2Form.startDate,
                    expectedCompletionDate: stage2Form.expectedCompletionDate,
                    assignedHr: stage2Form.assignedHr,
                    assignedManager: stage2Form.assignedManager,
                    coordinator: stage2Form.coordinator,
                    notes: stage2Form.notes,
                  })
                }
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                Save Partial Progress
              </button>

              <button
                type="button"
                disabled={!isAuthorizedOnboardingActor}
                onClick={() => {
                  const ok = completeEmployeeOnboardingStage(currentProgress.id, {
                    trackId: chosenTrack.id,
                    trackName: chosenTrack.name,
                    startDate: stage2Form.startDate,
                    expectedCompletionDate: stage2Form.expectedCompletionDate,
                    assignedHr: stage2Form.assignedHr,
                    assignedManager: stage2Form.assignedManager,
                    coordinator: stage2Form.coordinator,
                    notes: stage2Form.notes,
                  });
                  if (ok) {
                    openEmployeeStage(currentProgress.employeeId, 'documents', 'documents', true);
                  }
                }}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center gap-2 shadow-sm"
              >
                <CheckCircle2 className="w-4 h-4" />
                {isStage2Done ? 'Save & Proceed to Documents' : 'Complete Employee Onboarding & Unlock Documents'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  // STAGE 03: DOCUMENTS VERIFICATION GATE + DOCUMENT VAULT
  const renderDocumentsView = () => {
    const stage3Info = getStageStatusForProgress(currentProgress, 3);
    if (stage3Info.status === 'Locked' || !currentProgress) {
      return (
        <div className="space-y-4">
          {renderEmployeeSelectorBar(activeTab === 'employee_onboarding')}
          {renderLockedStageNotice(3, '03. Documents')}
        </div>
      );
    }

    const isStage3Done = Boolean(currentProgress.documentsCompleted);

    return (
      <div className="space-y-4">
        {renderEmployeeSelectorBar(activeTab === 'employee_onboarding')}
        {renderRbacNotice()}

        {/* Onboarding Documents Header & Validation Gate */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  03. Onboarding Documents
                </h3>
                <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 tabular-nums">
                  {mandatoryDocEvaluation.satisfiedCount}/{mandatoryDocEvaluation.totalMandatory} required uploaded
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Upload Aadhaar Card, PAN Card, and Bank Passbook to continue. All other documents are optional.
              </p>
            </div>

            {!isSelectedCompleted && (
              <button
                type="button"
                disabled={!isAuthorizedOnboardingActor}
                title={
                  !isAuthorizedOnboardingActor
                    ? 'HR / Admin access required'
                    : !mandatoryDocEvaluation.allMandatorySatisfied
                    ? MANDATORY_ONBOARDING_MISSING_MESSAGE
                    : 'Complete Documents and unlock Induction'
                }
                onClick={() => {
                  if (!mandatoryDocEvaluation.allMandatorySatisfied) {
                    setDocValidationError(MANDATORY_ONBOARDING_MISSING_MESSAGE);
                    showToast('error', MANDATORY_ONBOARDING_MISSING_MESSAGE, 'Required Documents Missing');
                    return;
                  }
                  const ok = completeDocumentsStage(currentProgress.id);
                  if (ok) {
                    setDocValidationError(null);
                    openEmployeeStage(currentProgress.employeeId, 'induction', 'induction', true);
                  } else {
                    setDocValidationError(MANDATORY_ONBOARDING_MISSING_MESSAGE);
                  }
                }}
                className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
              >
                {isStage3Done ? 'Next: Induction' : 'Complete Documents'}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            {isStage3Done && isSelectedCompleted && (
              <span className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-medium inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Completed
              </span>
            )}
          </div>

          {docValidationError && !mandatoryDocEvaluation.allMandatorySatisfied && (
            <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{docValidationError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {mandatoryDocEvaluation.rows.map(({ category, isSatisfied, statusLabel }) => (
              <div
                key={category.id}
                className={`px-3 py-2 rounded-lg border text-[11px] flex items-center justify-between gap-2 ${
                  isSatisfied
                    ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800'
                    : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700'
                }`}
              >
                <span className="font-medium text-slate-800 dark:text-slate-200 truncate" title={category.name}>
                  {category.name} <span className="text-rose-600 dark:text-rose-400">*</span>
                </span>
                <span
                  className={`text-[10px] font-medium shrink-0 ${
                    statusLabel === 'Verified'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : statusLabel === 'Uploaded'
                      ? 'text-blue-600 dark:text-blue-400'
                      : statusLabel === 'Rejected'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {statusLabel}
                </span>
              </div>
            ))}
          </div>
        </div>

        <OnboardingDocumentVault
          employeeId={selectedEmployeeId}
          readOnly={isSelectedCompleted || !isAuthorizedOnboardingActor}
          onChecklistUpdated={() => setDocValidationError(null)}
        />
      </div>
    );
  };

  // STAGE 04: INDUCTION
  const renderInductionView = () => {
    const stage4Info = getStageStatusForProgress(currentProgress, 4);
    if (stage4Info.status === 'Locked' || !currentProgress) {
      return (
        <div className="space-y-4">
          {renderEmployeeSelectorBar(activeTab === 'employee_onboarding')}
          {renderLockedStageNotice(4, '04. Induction')}
        </div>
      );
    }

    const inductionItems = currentProgress.inductionChecklist || defaultInductionChecklistTemplate;
    const completedCount = inductionItems.filter((i) => i.isCompleted).length;
    const allItemsChecked = inductionItems.every((i) => i.isCompleted);
    const pct = Math.round((completedCount / inductionItems.length) * 100);
    const isStage4Done = Boolean(currentProgress.inductionCompleted);

    return (
      <div className="space-y-4">
        {renderEmployeeSelectorBar(activeTab === 'employee_onboarding')}
        {renderRbacNotice()}

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                04. HR &amp; Facility Induction
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Complete all {inductionItems.length} induction items to unlock Checklist.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs font-mono font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                {completedCount}/{inductionItems.length} ({pct}%)
              </span>
              {!isSelectedCompleted && (
                <button
                  type="button"
                  disabled={!isAuthorizedOnboardingActor || !allItemsChecked}
                  title={
                    !isAuthorizedOnboardingActor
                      ? 'HR / Admin access required'
                      : !allItemsChecked
                      ? `Complete all ${inductionItems.length} induction items first`
                      : 'Complete Induction & Unlock Checklist'
                  }
                  onClick={() => {
                    const ok = completeInductionStage(currentProgress.id);
                    if (ok) {
                      openEmployeeStage(currentProgress.employeeId, 'checklist', 'checklist', true);
                    }
                  }}
                  className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  {isStage4Done ? 'Next: Checklist' : 'Complete Induction'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>

          <div className="space-y-2.5">
            {inductionItems.map((item) => (
              <div
                key={item.id}
                onClick={() => {
                  if (!isSelectedCompleted && isAuthorizedOnboardingActor) {
                    toggleInductionItem(currentProgress.id, item.id);
                  }
                }}
                className={`p-4 rounded-2xl border transition-all flex items-start justify-between gap-4 ${
                  isSelectedCompleted || !isAuthorizedOnboardingActor
                    ? 'cursor-default'
                    : 'cursor-pointer hover:border-blue-400'
                } ${
                  item.isCompleted
                    ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/80'
                    : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div
                    className={`w-5 h-5 rounded-md border flex items-center justify-center mt-0.5 shrink-0 ${
                      item.isCompleted
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                    }`}
                  >
                    {item.isCompleted && <Check className="w-3.5 h-3.5" />}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {item.title}
                      </span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                        {item.category}
                      </span>
                      <span className="text-[10px] text-slate-400">Owner: {item.owner}</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                      {item.description}
                    </p>
                  </div>
                </div>

                <div className="text-right shrink-0 text-[10px]">
                  {item.isCompleted ? (
                    <div className="text-emerald-700 dark:text-emerald-400 font-semibold">
                      <div>Verified ✓</div>
                      <div className="text-slate-400 font-mono">
                        {item.completedAt} · {item.verifiedBy}
                      </div>
                    </div>
                  ) : (
                    <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-bold">
                      Pending
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  // STAGE 05: ONBOARDING CHECKLIST
  const renderChecklistView = () => {
    const stage5Info = getStageStatusForProgress(currentProgress, 5);
    if (stage5Info.status === 'Locked' || !currentProgress) {
      return (
        <div className="space-y-4">
          {renderEmployeeSelectorBar(activeTab === 'employee_onboarding')}
          {renderLockedStageNotice(5, '05. Onboarding Checklist')}
        </div>
      );
    }

    const allItems = currentProgress.finalChecklist || defaultFinalChecklistTemplate;
    // Stage 05 checklist handles fcl-1..fcl-12; fcl-13 is executed explicitly in Stage 06 Final Review
    const stage5Items = allItems.filter((i) => i.id !== 'fcl-13');
    const categories = Array.from(new Set(stage5Items.map((i) => i.category)));
    const completedCount = stage5Items.filter((i) => i.isCompleted).length;
    const mandatoryDone = stage5Items.filter((i) => i.isMandatory).every((i) => i.isCompleted);
    const pct = Math.round((completedCount / Math.max(stage5Items.length, 1)) * 100);
    const isStage5Done = Boolean(currentProgress.checklistCompleted);

    return (
      <div className="space-y-4">
        {renderEmployeeSelectorBar(activeTab === 'employee_onboarding')}
        {renderRbacNotice()}

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                05. Onboarding Checklist
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Complete all mandatory checklist tasks to unlock Final Review.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs font-mono font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                {completedCount}/{stage5Items.length} ({pct}%)
              </span>
              {!isSelectedCompleted && (
                <button
                  type="button"
                  disabled={!isAuthorizedOnboardingActor || !mandatoryDone}
                  title={
                    !isAuthorizedOnboardingActor
                      ? 'HR / Admin access required'
                      : !mandatoryDone
                      ? 'Complete all mandatory checklist tasks before unlocking Final Review'
                      : 'Complete Checklist and unlock Final Review'
                  }
                  onClick={() => {
                    const ok = completeChecklistStage(currentProgress.id);
                    if (ok) {
                      openEmployeeStage(currentProgress.employeeId, 'final_review', 'final_review', true);
                    }
                  }}
                  className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  {isStage5Done ? 'Next: Final Review' : 'Complete Checklist'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              {isSelectedCompleted && (
                <button
                  type="button"
                  onClick={() => openEmployeeStage(currentProgress.employeeId, 'completed', 'completed')}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
                >
                  View Completed
                </button>
              )}
            </div>
          </div>

          <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                pct === 100 ? 'bg-emerald-500' : 'bg-blue-600'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>

          <div className="space-y-5">
            {categories.map((cat) => {
              const catItems = stage5Items.filter((i) => i.category === cat);
              const catDone = catItems.filter((i) => i.isCompleted).length;
              return (
                <div key={cat} className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300 px-1">
                    <span>{cat}</span>
                    <span className="font-mono text-[11px] text-slate-400">
                      {catDone} / {catItems.length}
                    </span>
                  </div>
                  <div className="space-y-2">
                    {catItems.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => {
                          if (!isSelectedCompleted && isAuthorizedOnboardingActor) {
                            toggleChecklistItem(currentProgress.id, item.id);
                          }
                        }}
                        className={`p-3.5 rounded-xl border transition-all flex items-center justify-between gap-4 ${
                          isSelectedCompleted || !isAuthorizedOnboardingActor
                            ? 'cursor-default'
                            : 'cursor-pointer hover:border-blue-400'
                        } ${
                          item.isCompleted
                            ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/70'
                            : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <div
                            className={`w-5 h-5 rounded-md border flex items-center justify-center mt-0.5 shrink-0 ${
                              item.isCompleted
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900'
                            }`}
                          >
                            {item.isCompleted && <Check className="w-3.5 h-3.5" />}
                          </div>
                          <div>
                            <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                              {item.title}
                              {item.isMandatory && (
                                <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-300">
                                  MANDATORY
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {item.description}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0 text-[10px]">
                          {item.isCompleted ? (
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                              Done ✓ {item.completedAt ? `(${item.completedAt})` : ''}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-bold">
                              Pending
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  // STAGE 06: FINAL REVIEW
  const renderFinalReviewView = () => {
    const stage6Info = getStageStatusForProgress(currentProgress, 6);
    if (stage6Info.status === 'Locked' || !currentProgress) {
      return (
        <div className="space-y-4">
          {renderEmployeeSelectorBar(activeTab === 'employee_onboarding')}
          {renderLockedStageNotice(6, '06. Final Review')}
        </div>
      );
    }

    const inductionItems = currentProgress.inductionChecklist || defaultInductionChecklistTemplate;
    const inductionDone = inductionItems.filter((i) => i.isCompleted).length;
    const stage5Items = (currentProgress.finalChecklist || defaultFinalChecklistTemplate).filter((i) => i.id !== 'fcl-13');
    const checklistDone = stage5Items.filter((i) => i.isCompleted).length;
    const isCompleted = isSelectedCompleted;

    const missingRequirements: string[] = [];
    if (!currentProgress.newJoinerCompleted) missingRequirements.push('Stage 01: New Joiner incomplete');
    if (!currentProgress.employeeOnboardingCompleted) missingRequirements.push('Stage 02: Employee Onboarding incomplete');
    if (!currentProgress.documentsCompleted || !mandatoryDocEvaluation.allMandatorySatisfied) {
      missingRequirements.push(MANDATORY_ONBOARDING_MISSING_MESSAGE);
    }
    if (!currentProgress.inductionCompleted) missingRequirements.push('Stage 04: Induction incomplete');
    if (!currentProgress.checklistCompleted) missingRequirements.push('Stage 05: Onboarding Checklist incomplete');

    return (
      <div className="space-y-4">
        {renderEmployeeSelectorBar(activeTab === 'employee_onboarding')}
        {renderRbacNotice()}

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                06. Final Review &amp; HR Sign-Off
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Verify stage completion and sign off to finish onboarding.
              </p>
            </div>
            {isCompleted && (
              <span className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-medium inline-flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Completed
              </span>
            )}
          </div>

          {/* Compact Verification Summary */}
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border-y border-slate-100 dark:border-slate-800 text-xs">
            <div className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span className="font-medium">Documents</span>
                <span className="text-slate-500">
                  ({mandatoryDocEvaluation.satisfiedCount}/{mandatoryDocEvaluation.totalMandatory} required uploaded)
                </span>
              </div>
              <button
                type="button"
                onClick={() => openEmployeeStage(selectedEmployeeId, 'documents', 'documents')}
                className="text-blue-600 hover:underline font-medium"
              >
                Inspect
              </button>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span className="font-medium">Induction</span>
                <span className="text-slate-500">
                  ({inductionDone}/{inductionItems.length} completed)
                </span>
              </div>
              <button
                type="button"
                onClick={() => openEmployeeStage(selectedEmployeeId, 'induction', 'induction')}
                className="text-blue-600 hover:underline font-medium"
              >
                Review
              </button>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span className="font-medium">Onboarding Checklist</span>
                <span className="text-slate-500">
                  ({checklistDone}/{stage5Items.length} verified)
                </span>
              </div>
              <button
                type="button"
                onClick={() => openEmployeeStage(selectedEmployeeId, 'checklist', 'checklist')}
                className="text-blue-600 hover:underline font-medium"
              >
                Inspect
              </button>
            </div>
          </div>

          {missingRequirements.length > 0 && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Missing Requirements: {missingRequirements.join(' · ')}</span>
            </div>
          )}

          {!isCompleted && (
            <div className="space-y-3 pt-1">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300 block">
                  HR Remarks
                </label>
                <textarea
                  disabled={!canApproveOnboarding}
                  value={hrRemarks}
                  onChange={(e) => setHrRemarks(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white disabled:opacity-60"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={!canApproveOnboarding || missingRequirements.length > 0}
                  title={
                    !canApproveOnboarding
                      ? 'HR / Admin authorization required'
                      : 'Complete Final Review and finish onboarding'
                  }
                  onClick={handleApproveFinalReview}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Complete Final Review
                </button>
              </div>
            </div>
          )}

          {isCompleted && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 text-xs">
              <div className="text-slate-600 dark:text-slate-300">
                Reviewed by {currentProgress.finalReviewCompletedBy || 'HR Admin'} on{' '}
                {currentProgress.finalReviewCompletedAt || currentProgress.onboardingCompletedAt}
              </div>
              <button
                type="button"
                onClick={() => openEmployeeStage(currentProgress.employeeId, 'completed', 'completed')}
                className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium inline-flex items-center gap-1.5 shrink-0"
              >
                Open Completed Summary
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  // STAGE 07: COMPLETED ONBOARDING (CLEAN SUMMARY + EXPANDABLE DETAILS)
  const renderCompletedView = () => {
    const stage7Info = getStageStatusForProgress(currentProgress, 7);
    if (stage7Info.status === 'Locked' || !currentProgress) {
      return (
        <div className="space-y-4">
          {renderEmployeeSelectorBar(activeTab === 'employee_onboarding')}
          {renderLockedStageNotice(7, '07. Completed Onboarding')}
        </div>
      );
    }

    const completionDate =
      currentProgress.onboardingCompletedAt ||
      currentProgress.finalReviewCompletedAt ||
      currentProgress.joiningDate;
    const reviewerName =
      currentProgress.finalReviewCompletedBy || 'HR Administration';

    const completedStageTimeline = [
      {
        stage: 'New Joiner',
        date: currentProgress.newJoinerCompletedAt || currentProgress.joiningDate,
        actor: currentProgress.newJoinerCompletedBy || 'HR Admin',
      },
      {
        stage: 'Employee Onboarding',
        date: currentProgress.employeeOnboardingCompletedAt || currentProgress.joiningDate,
        actor: currentProgress.employeeOnboardingCompletedBy || 'HR Admin',
      },
      {
        stage: 'Documents',
        date: currentProgress.documentsCompletedAt || completionDate,
        actor: currentProgress.documentsCompletedBy || 'HR Admin',
      },
      {
        stage: 'Induction',
        date: currentProgress.inductionCompletedAt || completionDate,
        actor: currentProgress.inductionCompletedBy || 'HR Admin',
      },
      {
        stage: 'Onboarding Checklist',
        date: currentProgress.checklistCompletedAt || completionDate,
        actor: currentProgress.checklistCompletedBy || 'HR Admin',
      },
      {
        stage: 'Final Review',
        date: currentProgress.finalReviewCompletedAt || completionDate,
        actor: currentProgress.finalReviewCompletedBy || 'HR Admin',
      },
      {
        stage: 'Completed Onboarding',
        date: completionDate,
        actor: reviewerName,
      },
    ];

    return (
      <div className="space-y-4">
        {renderEmployeeSelectorBar(activeTab === 'employee_onboarding')}

        {/* Simple Completed Onboarding Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5">
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  {currentProgress.employeeName}
                </h3>
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  Completed
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Onboarding completed on {completionDate}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setActiveModule('probation')}
              className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              Open Probation Tracking
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Compact Employee Information Row */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 py-3.5 border-y border-slate-100 dark:border-slate-800 text-xs">
            <div>
              <div className="text-slate-500 dark:text-slate-400">Employee ID</div>
              <div className="font-mono font-medium text-slate-900 dark:text-white mt-0.5">
                {currentProgress.employeeCode}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">Joining Date</div>
              <div className="font-mono font-medium text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {currentProgress.joiningDate}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">Department</div>
              <div className="font-medium text-slate-900 dark:text-white mt-0.5">
                {currentProgress.department}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">Designation</div>
              <div className="font-medium text-slate-900 dark:text-white mt-0.5">
                {currentProgress.designation}
              </div>
            </div>
            <div>
              <div className="text-slate-500 dark:text-slate-400">Branch</div>
              <div className="font-medium text-slate-900 dark:text-white mt-0.5">
                {currentProgress.branchName || selectedEmployee?.branchName || 'Unassigned Branch'}
              </div>
            </div>
          </div>

          {/* Final Review Information */}
          <div className="space-y-1.5 text-xs">
            <div className="text-slate-700 dark:text-slate-300">
              <span className="text-slate-500 dark:text-slate-400">Final Reviewer: </span>
              <span className="font-medium text-slate-900 dark:text-white">{reviewerName}</span>
            </div>
            <div className="text-slate-700 dark:text-slate-300">
              <span className="text-slate-500 dark:text-slate-400">Review Date: </span>
              <span className="font-mono text-slate-900 dark:text-white tabular-nums">
                {currentProgress.finalReviewCompletedAt || completionDate}
              </span>
            </div>
            <div className="text-slate-700 dark:text-slate-300">
              <span className="text-slate-500 dark:text-slate-400">HR Sign-off: </span>
              <span className="font-medium text-emerald-700 dark:text-emerald-400">Completed</span>
            </div>
            {currentProgress.hrApprovalRemarks && (
              <div className="pt-2">
                <div className="font-medium text-slate-900 dark:text-white">HR Remarks</div>
                <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                  {currentProgress.hrApprovalRemarks}
                </p>
              </div>
            )}
          </div>

          {/* View Details Toggle */}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setShowCompletedDetails((prev) => !prev)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              {showCompletedDetails ? 'Hide Details' : 'View Details'}
            </button>
          </div>
        </div>

        {/* Expandable Detailed Breakdown, Audit History & Completed Records */}
        {showCompletedDetails && (
          <div className="space-y-4">
            {/* Detailed Stage Timestamps */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                Stage Completion Log
              </h4>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-2 pr-4 font-medium">Stage</th>
                      <th className="py-2 px-4 font-medium">Completed On</th>
                      <th className="py-2 pl-4 font-medium">Verified By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {completedStageTimeline.map((item) => (
                      <tr key={item.stage}>
                        <td className="py-2 pr-4 font-medium text-slate-800 dark:text-slate-200">
                          {item.stage}
                        </td>
                        <td className="py-2 px-4 font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                          {item.date || 'Completed'}
                        </td>
                        <td className="py-2 pl-4 text-slate-600 dark:text-slate-400">{item.actor}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Onboarding Audit History */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h4 className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-slate-500" />
                Onboarding Audit History ({currentProgress.auditHistory?.length || 0})
              </h4>
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-2 px-3 font-medium">Timestamp</th>
                      <th className="py-2 px-3 font-medium">Stage</th>
                      <th className="py-2 px-3 font-medium">Action</th>
                      <th className="py-2 px-3 font-medium">Actor</th>
                      <th className="py-2 px-3 font-medium">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(currentProgress.auditHistory || []).length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-3 px-3 text-center text-slate-400">
                          Final onboarding audit logged on {completionDate}.
                        </td>
                      </tr>
                    ) : (
                      currentProgress.auditHistory?.map((aud) => (
                        <tr key={aud.id}>
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                            {aud.timestamp}
                          </td>
                          <td className="py-2 px-3 font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                            {aud.stage}
                          </td>
                          <td className="py-2 px-3 text-emerald-700 dark:text-emerald-400 font-medium">
                            {aud.action}
                          </td>
                          <td className="py-2 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {aud.actor}
                          </td>
                          <td className="py-2 px-3 text-slate-600 dark:text-slate-400">{aud.details}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* All Completed Onboarding Records */}
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                  All Completed Onboarding Records ({completedEmployees.length})
                </h4>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <tr>
                      <th className="py-2 pr-3 font-medium">Employee</th>
                      <th className="py-2 px-3 font-medium">Department</th>
                      <th className="py-2 px-3 font-medium">Completed On</th>
                      <th className="py-2 px-3 font-medium">Reviewer</th>
                      <th className="py-2 pl-3 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {completedEmployees.map((prog) => (
                      <tr key={prog.id}>
                        <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white">
                          {prog.employeeName}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                          {prog.department}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                          {prog.onboardingCompletedAt || prog.finalReviewCompletedAt}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                          {prog.finalReviewCompletedBy || 'HR Administration'}
                        </td>
                        <td className="py-2.5 pl-3 text-right">
                          <button
                            type="button"
                            onClick={() => openEmployeeStage(prog.employeeId, 'completed', 'completed')}
                            className="text-blue-600 hover:underline font-medium"
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderCleanEmployeeTable = (rows: Employee[]) => {
    if (rows.length === 0) {
      return (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
          <div className="text-sm font-semibold text-slate-900 dark:text-white">
            No onboarding employees match your filter
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Adjust your search or department filter, or add a new joiner.
          </p>
        </div>
      );
    }

    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 font-medium">Employee</th>
                <th className="py-3 px-4 font-medium">Department</th>
                <th className="py-3 px-4 font-medium whitespace-nowrap">Joining Date</th>
                <th className="py-3 px-4 font-medium whitespace-nowrap">Current Stage</th>
                <th className="py-3 px-4 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((emp) => {
                const prog = onboardingProgressList.find((p) => p.employeeId === emp.id);
                const isDone = Boolean(prog?.finalReviewCompleted || prog?.status === 'Completed');
                const activeSub = getActiveSubSectionForProgress(prog);
                const activeStep = ONBOARDING_WORKFLOW_STEPS.find((s) => s.section === activeSub);

                const stageBadgeText = !prog
                  ? 'Not Started'
                  : isDone
                  ? '07. Completed'
                  : activeStep?.label || prog.onboardingStage || '01. New Joiner';

                const stageBadgeClass = !prog
                  ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                  : isDone
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                  : activeStep?.order === 6
                  ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                  : 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800';

                return (
                  <tr
                    key={emp.id}
                    className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {emp.fullName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {emp.designation}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                      {emp.department}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300 tabular-nums font-mono whitespace-nowrap">
                      {emp.joiningDate || emp.dateOfJoining}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium ${stageBadgeClass}`}
                      >
                        {stageBadgeText}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {!prog ? (
                        <button
                          type="button"
                          disabled={!canCreateOnboarding}
                          onClick={() => {
                            setEnrollPreSelectedEmpId(emp.id);
                            setIsEnrollModalOpen(true);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium transition-colors"
                        >
                          Initiate
                        </button>
                      ) : isDone ? (
                        <button
                          type="button"
                          onClick={() => openEmployeeStage(emp.id, 'completed', 'completed')}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium transition-colors"
                        >
                          View
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            openEmployeeStage(
                              emp.id,
                              activeStep && activeStep.order >= 3
                                ? activeStep.tab
                                : 'employee_onboarding',
                              activeSub
                            )
                          }
                          className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium transition-colors"
                        >
                          Continue
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  if (!canViewOnboarding) {
    return (
      <AccessDeniedView
        attemptedPath="/onboarding"
        userRoleLabel={effectiveRole.replace(/_/g, ' ')}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Simple Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
            Employee Onboarding
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Manage new joiners through each onboarding stage.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canCreateOnboarding && (
            <button
              type="button"
              onClick={() => setIsAddEmployeeModalOpen(true)}
              className="px-3.5 py-2 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Add New Joiner
            </button>
          )}
        </div>
      </div>

      {/* Compact Onboarding Stepper */}
      <div className="bg-white dark:bg-slate-900 px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center gap-1 overflow-x-auto text-xs font-medium scrollbar-none">
        {(
          [
            { id: 'new_joiners', label: 'New Joiners', icon: UserPlus },
            { id: 'employee_onboarding', label: 'Employee Onboarding', icon: Workflow },
            { id: 'documents', label: 'Documents', icon: FolderLock, stageOrder: 3 },
            { id: 'induction', label: 'Induction', icon: UserCheck, stageOrder: 4 },
            { id: 'checklist', label: 'Checklist', icon: ClipboardList, stageOrder: 5 },
            { id: 'final_review', label: 'Final Review', icon: ShieldCheck, stageOrder: 6 },
            { id: 'completed', label: 'Completed', icon: CheckCircle2, stageOrder: 7 },
          ] as {
            id: OnboardingTab;
            label: string;
            icon: React.ElementType;
            stageOrder?: number;
          }[]
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          const stageGate = tab.stageOrder
            ? getStageStatusForProgress(currentProgress, tab.stageOrder)
            : null;
          const isLocked = stageGate?.status === 'Locked';

          return (
            <button
              key={tab.id}
              type="button"
              disabled={isLocked}
              title={isLocked ? stageGate?.lockReason : tab.label}
              onClick={() => {
                if (isLocked) return;
                setActiveTab(tab.id);
                if (tab.id === 'documents') setEmployeeSection('documents');
                else if (tab.id === 'induction') setEmployeeSection('induction');
                else if (tab.id === 'checklist') setEmployeeSection('checklist');
                else if (tab.id === 'final_review') setEmployeeSection('final_review');
                else if (tab.id === 'completed') setEmployeeSection('completed');
                else if (tab.id === 'employee_onboarding') {
                  setEmployeeSection(
                    !currentProgress || !currentProgress.newJoinerCompleted ? 'new_joiner' : 'overview'
                  );
                }
              }}
              className={`px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                isLocked
                  ? 'text-slate-400 opacity-50 cursor-not-allowed'
                  : isActive
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Icon className="w-3.5 h-3.5" />}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: NEW JOINERS & EMPLOYEE ONBOARDING LIST */}
      {activeTab === 'new_joiners' && (
        <div className="space-y-4">
          {renderRbacNotice()}

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search employee..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              />
            </div>
            <select
              aria-label="Filter by Department"
              value={filterDepartment}
              onChange={(e) => setFilterDepartment(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <option value="All">All Departments</option>
              {departments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          {renderCleanEmployeeTable(filteredJoiners)}
        </div>
      )}

      {/* TAB 3: EMPLOYEE ONBOARDING (New Joiner & Track Setup) */}
      {activeTab === 'employee_onboarding' && (
        <div className="space-y-4">
          {employeeSection === 'new_joiner'
            ? renderNewJoinerStageView()
            : renderEmployeeOnboardingStageView()}
        </div>
      )}

      {/* TAB 4: DOCUMENTS */}
      {activeTab === 'documents' && renderDocumentsView()}

      {/* TAB 5: INDUCTION */}
      {activeTab === 'induction' && renderInductionView()}

      {/* TAB 6: ONBOARDING CHECKLIST */}
      {activeTab === 'checklist' && renderChecklistView()}

      {/* TAB 7: FINAL REVIEW */}
      {activeTab === 'final_review' && renderFinalReviewView()}

      {/* TAB 8: COMPLETED ONBOARDING */}
      {activeTab === 'completed' && renderCompletedView()}

      {/* Enroll Employee Modal */}
      <EnrollEmployeeModal
        isOpen={isEnrollModalOpen}
        onClose={() => setIsEnrollModalOpen(false)}
        preSelectedEmployeeId={enrollPreSelectedEmpId}
        onEnrolled={(empId) => {
          const prog = onboardingProgressList.find((p) => p.employeeId === empId);
          openEmployeeStage(
            empId,
            'employee_onboarding',
            prog?.newJoinerCompleted ? 'overview' : 'new_joiner'
          );
        }}
      />

      {/* Add New Joiner Modal — strictly lands on Stage 01 (New Joiner) */}
      <AddEmployeeModal
        isOpen={isAddEmployeeModalOpen}
        onClose={() => setIsAddEmployeeModalOpen(false)}
        onStartOnboarding={(newEmp) => {
          setSelectedEmployeeId(newEmp.id);
          setActiveTab('employee_onboarding');
          setEmployeeSection('new_joiner');
        }}
      />
    </div>
  );
};

// Backwards-compatible alias for existing imports
export const OnboardingLMSModule = OnboardingModule;
