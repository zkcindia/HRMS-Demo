import React, { useEffect, useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileCheck2,
  GraduationCap,
  History,
  Lock,
  MessageSquare,
  Package,
  Search,
  ShieldCheck,
  Star,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import {
  EmployeeProvisioningRecord,
  ProbationFeedbackCategory,
  ProbationRecommendation,
  ProbationRecord,
  ProbationStatus,
} from '../../types/hrms';
import {
  PROBATION_FEEDBACK_CATEGORIES,
  ProbationWorkflowStepId,
  RATING_LABELS,
  addMonthsIso,
  computeAttendanceEvaluation,
  computeOverallProbationScore,
  computeProbationLmsSummary,
  computeProbationSequentialWorkflow,
  computeProbationTiming,
  computeTrainingCourseStats,
} from '../../utils/probationEngine';
import { getBranchNameById } from '../../utils/branchMaster';
import { ProbationLMSWorkspace } from './ProbationLMSWorkspace';
import { EmployeeAssetProvisioningPanel } from './EmployeeAssetProvisioningPanel';

type ProbationStepId = ProbationWorkflowStepId;

const formatStatusLabel = (status: ProbationStatus): string => {
  switch (status) {
    case 'Confirmation Review Due':
      return 'Review Due';
    case 'Pending HR Approval':
      return 'Pending Review';
    case 'Confirmed Full-Time':
      return 'Confirmed';
    default:
      return status;
  }
};

export const ProbationTrackingModule: React.FC = () => {
  const {
    probationRecords,
    provisioningRecords,
    onboardingProgressList,
    employees,
    attendance,
    leaveRequests,
    lmsCourses,
    lmsTrainers,
    syncCompletedOnboardingToProbation,
    acceptProvisioningForProbation,
    rejectProvisioningForProbation,
    updateProbationPeriod,
    completeProbationStart,
    completeProbationLms,
    assignProbationTraining,
    updateProbationTrainingProgress,
    updateProbationVideoProgress,
    submitProbationFeedback,
    completeAttendanceEvaluation,
    approveProbationConfirmation,
    extendProbationDetailed,
    doNotConfirmProbation,
    openDossier,
    setActiveModule,
    showToast,
  } = useHRMS();

  const { effectiveRole, can, isEmployeeInScope } = useRbac();
  const canViewProbation = can('probation', 'view');

  useEffect(() => {
    syncCompletedOnboardingToProbation();
  }, []);

  const isHRRole =
    can('probation', 'approve') || can('probation', 'reject') || can('probation', 'manage');
  const isManagerOrHR =
    isHRRole || can('probation', 'edit') || can('probation', 'create');

  // Navigation & List Filters
  const [viewMode, setViewMode] = useState<'list' | 'detail'>('list');
  const [rosterView, setRosterView] = useState<'pending_provisioning' | 'active' | 'history'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | ProbationStatus>('All');
  const [departmentFilter, setDepartmentFilter] = useState<string>('All');
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>('');
  const [activeStep, setActiveStep] = useState<ProbationStepId>('timeline');

  // Strictly include only employees whose Onboarding Status = COMPLETED (deduplicated)
  const completedOnboardingEmployeeIds = useMemo(() => {
    const ids = new Set<string>();
    onboardingProgressList.forEach((prog) => {
      if (
        prog.status === 'Completed' ||
        prog.finalReviewCompleted ||
        prog.onboardingStage === 'Completed Onboarding'
      ) {
        ids.add(prog.employeeId);
      }
    });
    return ids;
  }, [onboardingProgressList]);

  const provisioningByEmployeeId = useMemo(() => {
    const map = new Map<string, EmployeeProvisioningRecord>();
    provisioningRecords.forEach((p) => {
      if (!map.has(p.employeeId)) map.set(p.employeeId, p);
    });
    return map;
  }, [provisioningRecords]);

  // Employees who completed Onboarding but do NOT yet have Accepted Provisioning
  const pendingProvisioningList = useMemo(() => {
    const seen = new Set<string>();
    return onboardingProgressList
      .filter((prog) => {
        if (!completedOnboardingEmployeeIds.has(prog.employeeId)) return false;
        if (!isEmployeeInScope(prog.employeeId, prog.employeeName)) return false;
        if (seen.has(prog.employeeId)) return false;
        const prov = provisioningByEmployeeId.get(prog.employeeId);
        if (prov?.approvalStatus === 'Accepted') return false;
        seen.add(prog.employeeId);
        return true;
      })
      .map((prog) => {
        const emp = employees.find((e) => e.id === prog.employeeId);
        const prov = provisioningByEmployeeId.get(prog.employeeId);
        return {
          employeeId: prog.employeeId,
          employeeCode: emp?.employeeCode || prog.employeeCode,
          employeeName: emp?.fullName || prog.employeeName,
          department: emp?.department || prog.department,
          designation: emp?.designation || prog.designation,
          joiningDate: emp?.joiningDate || prog.joiningDate,
          onboardingStatus: 'Completed',
          provisioningStatus: prov?.approvalStatus || 'Pending Approval',
          rejectionReason: prov?.rejectionReason,
          rejectedBy: prov?.rejectedBy,
          rejectedAt: prov?.rejectedAt,
        };
      });
  }, [onboardingProgressList, completedOnboardingEmployeeIds, provisioningByEmployeeId, employees]);

  const filteredPendingProvisioning = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pendingProvisioningList.filter((item) => {
      const matchesDept = departmentFilter === 'All' || item.department === departmentFilter;
      const matchesSearch =
        !q ||
        item.employeeName.toLowerCase().includes(q) ||
        item.employeeCode.toLowerCase().includes(q) ||
        item.department.toLowerCase().includes(q) ||
        item.designation.toLowerCase().includes(q);
      return matchesDept && matchesSearch;
    });
  }, [pendingProvisioningList, searchQuery, departmentFilter]);

  // Provisioning Approval Gate: only employees with Completed Onboarding AND Accepted Provisioning enter Probation
  const allCompletedOnboardingProbations = useMemo(() => {
    const seen = new Set<string>();
    const list: ProbationRecord[] = [];
    probationRecords.forEach((rec) => {
      if (!completedOnboardingEmployeeIds.has(rec.employeeId)) return;
      if (!isEmployeeInScope(rec.employeeId, rec.employeeName)) return;
      const prov = provisioningByEmployeeId.get(rec.employeeId);
      if (prov?.approvalStatus !== 'Accepted') return;
      if (seen.has(rec.employeeId)) return;
      seen.add(rec.employeeId);
      list.push(rec);
    });
    return list;
  }, [probationRecords, completedOnboardingEmployeeIds, provisioningByEmployeeId, isEmployeeInScope]);

  const activeProbationList = useMemo(
    () =>
      allCompletedOnboardingProbations.filter(
        (r) => r.probationStatus !== 'Confirmed Full-Time' && r.probationStatus !== 'Not Confirmed'
      ),
    [allCompletedOnboardingProbations]
  );

  const archivedProbationList = useMemo(
    () =>
      allCompletedOnboardingProbations.filter(
        (r) => r.probationStatus === 'Confirmed Full-Time' || r.probationStatus === 'Not Confirmed'
      ),
    [allCompletedOnboardingProbations]
  );

  const departments = useMemo(() => {
    const set = new Set<string>();
    allCompletedOnboardingProbations.forEach((r) => {
      if (r.department) set.add(r.department);
    });
    pendingProvisioningList.forEach((p) => {
      if (p.department) set.add(p.department);
    });
    return Array.from(set).sort();
  }, [allCompletedOnboardingProbations, pendingProvisioningList]);

  const displayedRoster = useMemo(() => {
    const base = rosterView === 'history' ? archivedProbationList : activeProbationList;
    const q = searchQuery.trim().toLowerCase();
    return base.filter((rec) => {
      const matchesStatus = statusFilter === 'All' || rec.probationStatus === statusFilter;
      const matchesDept = departmentFilter === 'All' || rec.department === departmentFilter;
      const matchesSearch =
        !q ||
        rec.employeeName.toLowerCase().includes(q) ||
        rec.designation.toLowerCase().includes(q) ||
        rec.department.toLowerCase().includes(q) ||
        rec.employeeCode.toLowerCase().includes(q);
      return matchesStatus && matchesDept && matchesSearch;
    });
  }, [
    rosterView,
    activeProbationList,
    archivedProbationList,
    searchQuery,
    statusFilter,
    departmentFilter,
  ]);

  const selectedRecord = useMemo(
    () => allCompletedOnboardingProbations.find((r) => r.employeeId === selectedEmployeeId) || null,
    [allCompletedOnboardingProbations, selectedEmployeeId]
  );

  const selectedProvisioning = useMemo(
    () => (selectedRecord ? provisioningByEmployeeId.get(selectedRecord.employeeId) || null : null),
    [selectedRecord, provisioningByEmployeeId]
  );

  const selectedMasterEmployee = useMemo(
    () => employees.find((e) => e.id === selectedRecord?.employeeId),
    [employees, selectedRecord]
  );

  const stats = useMemo(() => {
    const pendingProvisioning = pendingProvisioningList.length;
    const active = activeProbationList.length;
    const reviewDue = activeProbationList.filter(
      (r) =>
        r.probationStatus === 'Confirmation Review Due' ||
        r.probationStatus === 'Pending HR Approval'
    ).length;
    const confirmed = allCompletedOnboardingProbations.filter(
      (r) => r.probationStatus === 'Confirmed Full-Time'
    ).length;
    return { pendingProvisioning, active, reviewDue, confirmed };
  }, [pendingProvisioningList, activeProbationList, allCompletedOnboardingProbations]);

  // Selected Employee Computations
  const timing = useMemo(() => {
    if (!selectedRecord) return null;
    return computeProbationTiming(
      selectedRecord.probationStartDate,
      selectedRecord.probationEndDate,
      selectedRecord.probationPeriodMonths
    );
  }, [selectedRecord]);

  const attendanceEval = useMemo(() => {
    if (!selectedRecord) return null;
    return computeAttendanceEvaluation(selectedRecord.employeeId, attendance, leaveRequests);
  }, [selectedRecord, attendance, leaveRequests]);

  const scoreBreakdown = useMemo(() => {
    if (!selectedRecord || !attendanceEval) return null;
    return computeOverallProbationScore(selectedRecord, attendanceEval);
  }, [selectedRecord, attendanceEval]);

  const todayStr = new Date().toISOString().split('T')[0];

  const lmsSummary = useMemo(() => {
    if (!selectedRecord) return null;
    return computeProbationLmsSummary(selectedRecord.trainings || [], todayStr);
  }, [selectedRecord, todayStr]);

  const sequentialWorkflow = useMemo(() => {
    if (!selectedRecord) return null;
    return computeProbationSequentialWorkflow(selectedRecord, todayStr, selectedProvisioning);
  }, [selectedRecord, todayStr, selectedProvisioning]);

  const findStep = (id: ProbationStepId) =>
    sequentialWorkflow?.steps.find((s) => s.id === id);

  // Prevent activeStep from staying on a locked stage
  useEffect(() => {
    if (!selectedRecord || !sequentialWorkflow) return;
    const currentStepState = sequentialWorkflow.steps.find((s) => s.id === activeStep);
    if (currentStepState?.locked) {
      setActiveStep(sequentialWorkflow.currentStageId);
    }
  }, [selectedRecord, sequentialWorkflow, activeStep]);

  // Modals & Interactive Panels State
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<{ employeeId: string; employeeName: string } | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState('');

  // Probation Feedback State
  const defaultRatings = (): Record<ProbationFeedbackCategory, 1 | 2 | 3 | 4 | 5> => ({
    'Work Quality': 4,
    Attendance: 4,
    Discipline: 4,
    Communication: 4,
    Teamwork: 4,
    'Technical Skills': 4,
    'Learning Ability': 4,
    Productivity: 4,
    Behaviour: 4,
    'Overall Performance': 4,
  });
  const [feedbackRatings, setFeedbackRatings] =
    useState<Record<ProbationFeedbackCategory, 1 | 2 | 3 | 4 | 5>>(defaultRatings);
  const [feedbackStrengths, setFeedbackStrengths] = useState('');
  const [feedbackAreasForImprovement, setFeedbackAreasForImprovement] = useState('');
  const [feedbackComments, setFeedbackComments] = useState('');
  const [feedbackHrComments, setFeedbackHrComments] = useState('');
  const [feedbackRecommendation, setFeedbackRecommendation] =
    useState<ProbationRecommendation>('Confirm Employment');
  const [showAllFeedbackCriteria, setShowAllFeedbackCriteria] = useState(false);

  // Attendance Evaluation State
  const [attendanceEvalStatusInput, setAttendanceEvalStatusInput] = useState<'Satisfactory' | 'Needs Improvement'>('Satisfactory');
  const [attendanceEvalRemarksInput, setAttendanceEvalRemarksInput] = useState('');

  // Step 6 Final Review Decision State
  const [finalDecisionChoice, setFinalDecisionChoice] =
    useState<ProbationRecommendation>('Confirm Employment');
  const [hrDecisionComments, setHrDecisionComments] = useState('');
  const [showConfirmFullTimeDialog, setShowConfirmFullTimeDialog] = useState(false);
  const [extendForm, setExtendForm] = useState({
    extensionMonths: 3,
    newEndDate: '',
    reason: '',
    improvementRequirements: '',
    newReviewDate: '',
  });
  const [doNotConfirmReason, setDoNotConfirmReason] = useState('');

  // Reset contextual forms when switching selected employee
  useEffect(() => {
    if (!selectedRecord) return;

    const defaultAttStatus: 'Satisfactory' | 'Needs Improvement' =
      selectedRecord.attendanceEvaluationStatus ||
      (attendanceEval &&
      attendanceEval.attendancePercentage !== null &&
      attendanceEval.attendancePercentage < 80
        ? 'Needs Improvement'
        : 'Satisfactory');
    setAttendanceEvalStatusInput(defaultAttStatus);
    setAttendanceEvalRemarksInput(selectedRecord.attendanceEvaluationRemarks || '');

    const latestFeedback = (selectedRecord.feedbacks || [])[0];
    if (latestFeedback) {
      setFeedbackRatings(latestFeedback.ratings);
      setFeedbackStrengths(latestFeedback.strengths || '');
      setFeedbackAreasForImprovement(latestFeedback.areasForImprovement || '');
      setFeedbackComments(latestFeedback.managerComments || '');
      setFeedbackHrComments(latestFeedback.hrComments || '');
      setFeedbackRecommendation(latestFeedback.recommendation || 'Confirm Employment');
    } else {
      setFeedbackRatings(defaultRatings());
      setFeedbackStrengths('');
      setFeedbackAreasForImprovement('');
      setFeedbackComments('');
      setFeedbackHrComments('');
      setFeedbackRecommendation('Confirm Employment');
    }

    const preferredDecision: ProbationRecommendation =
      selectedRecord.finalDecision ||
      latestFeedback?.recommendation ||
      (selectedRecord.confirmationForm?.overallRecommendation === 'Extend Probation'
        ? 'Extend Probation'
        : selectedRecord.confirmationForm?.overallRecommendation === 'Do Not Confirm'
        ? 'Do Not Confirm'
        : 'Confirm Employment');
    setFinalDecisionChoice(preferredDecision);
    setHrDecisionComments(
      selectedRecord.reviewRemarks ||
        latestFeedback?.hrComments ||
        selectedRecord.confirmationForm?.hrComments ||
        ''
    );

    const defaultNextEnd = addMonthsIso(selectedRecord.probationEndDate, 3);
    setExtendForm({
      extensionMonths: 3,
      newEndDate: defaultNextEnd,
      reason: selectedRecord.extensionReason || '',
      improvementRequirements: selectedRecord.improvementRequirements || '',
      newReviewDate: selectedRecord.newReviewDate || defaultNextEnd,
    });
    setDoNotConfirmReason(selectedRecord.doNotConfirmReason || '');
  }, [selectedRecord?.employeeId, selectedRecord?.probationEndDate]);

  const getStatusBadgeClasses = (status: ProbationStatus) => {
    switch (status) {
      case 'Confirmed Full-Time':
        return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800';
      case 'Pending HR Approval':
      case 'Confirmation Review Due':
        return 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800';
      case 'On Track':
        return 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800';
      case 'Extended':
        return 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200 dark:border-purple-800';
      case 'Not Confirmed':
        return 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800';
      default:
        return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700';
    }
  };

  const handleOpenDetail = (rec: ProbationRecord) => {
    const prov = provisioningByEmployeeId.get(rec.employeeId);
    const wf = computeProbationSequentialWorkflow(rec, todayStr, prov);
    setSelectedEmployeeId(rec.employeeId);
    setActiveStep(wf.currentStageId);
    setViewMode('detail');
  };

  const handleCompleteProbationStart = () => {
    if (!selectedRecord || isLockedFinal || !isManagerOrHR) return;
    completeProbationStart(selectedRecord.employeeId);
    setActiveStep('provisioning');
  };

  const handleCompleteLmsStage = () => {
    if (!selectedRecord || isLockedFinal) return;
    const ok = completeProbationLms(selectedRecord.employeeId);
    if (ok) {
      setActiveStep('attendance');
    }
  };

  const setConciseFeedbackRating = (
    key: 'Performance Rating' | 'Behaviour' | 'Attendance' | 'Technical Skills' | 'Communication',
    val: 1 | 2 | 3 | 4 | 5
  ) => {
    setFeedbackRatings((prev) => {
      if (key === 'Performance Rating') {
        return {
          ...prev,
          'Overall Performance': val,
          'Work Quality': val,
          Productivity: val,
          'Learning Ability': val,
        };
      }
      if (key === 'Behaviour') {
        return {
          ...prev,
          Behaviour: val,
          Discipline: val,
          Teamwork: val,
        };
      }
      return { ...prev, [key]: val };
    });
  };

  const handleSaveAttendanceEvaluation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecord || !sequentialWorkflow) return;
    if (findStep('attendance')?.locked) {
      showToast('warning', 'Complete LMS Training first to unlock Attendance Evaluation.', 'Stage Locked');
      return;
    }
    if (!isManagerOrHR) {
      showToast('error', 'Only Reporting Managers or HR can complete Attendance Evaluation.', 'Permission Required');
      return;
    }
    completeAttendanceEvaluation(
      selectedRecord.employeeId,
      attendanceEvalStatusInput,
      attendanceEvalRemarksInput
    );
    setActiveStep('feedback');
  };

  const handleSubmitFeedback = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecord || !sequentialWorkflow) return;
    if (findStep('feedback')?.locked) {
      showToast('warning', 'Complete Attendance Evaluation first to unlock Probation Feedback.', 'Stage Locked');
      return;
    }
    if (!isManagerOrHR) {
      showToast('error', 'Only Reporting Managers or HR can submit feedback.', 'Permission Required');
      return;
    }
    if (!feedbackComments.trim()) {
      showToast('error', 'Enter manager comments before saving.', 'Comments Required');
      return;
    }
    submitProbationFeedback(selectedRecord.employeeId, {
      ratings: feedbackRatings,
      strengths: feedbackStrengths.trim() || undefined,
      areasForImprovement: feedbackAreasForImprovement.trim() || undefined,
      managerComments: feedbackComments.trim(),
      hrComments: feedbackHrComments.trim() || undefined,
      recommendation: feedbackRecommendation,
    });
    setFinalDecisionChoice(feedbackRecommendation);
    if (feedbackHrComments.trim()) {
      setHrDecisionComments(feedbackHrComments.trim());
    }
    setActiveStep('final_review');
  };

  const handleConfirmRejectProvisioning = (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    const ok = rejectProvisioningForProbation(rejectTarget.employeeId, rejectReasonInput);
    if (ok) {
      setRejectTarget(null);
      setRejectReasonInput('');
    }
  };

  const handleCompleteProbation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRecord || !sequentialWorkflow) return;
    if (findStep('final_review')?.locked) {
      showToast('warning', 'Complete Probation Feedback first to unlock Final Review.', 'Stage Locked');
      return;
    }
    if (!isHRRole) {
      showToast('error', 'Only HR / Admin can complete probation.', 'HR Access Required');
      return;
    }
    if (!confirmationPrerequisites.canCompleteProbation) {
      showToast(
        'error',
        `Complete pending stages first: ${confirmationPrerequisites.missing.join(', ')}.`,
        'Stages Incomplete'
      );
      return;
    }

    if (finalDecisionChoice === 'Confirm Employment') {
      setShowConfirmFullTimeDialog(true);
      return;
    }
    if (finalDecisionChoice === 'Extend Probation') {
      if (!extendForm.reason.trim() || !extendForm.improvementRequirements.trim()) {
        showToast('error', 'Enter extension reason and improvement requirements.', 'Details Required');
        return;
      }
      extendProbationDetailed(selectedRecord.employeeId, extendForm);
      return;
    }
    if (finalDecisionChoice === 'Do Not Confirm') {
      if (!doNotConfirmReason.trim()) {
        showToast('error', 'Enter reason for non-confirmation.', 'Reason Required');
        return;
      }
      doNotConfirmProbation(
        selectedRecord.employeeId,
        hrDecisionComments.trim() || doNotConfirmReason.trim(),
        doNotConfirmReason.trim()
      );
    }
  };

  const handleConfirmEmployeeFinal = () => {
    if (!selectedRecord) return;
    if (!isHRRole) {
      showToast('error', 'Only HR / Admin can confirm employees as Full-Time Staff.', 'HR Access Required');
      return;
    }
    const ok = approveProbationConfirmation(
      selectedRecord.employeeId,
      hrDecisionComments.trim()
    );
    if (ok) {
      setShowConfirmFullTimeDialog(false);
    }
  };

  // Final Review Prerequisites (all 5 sequential stages required to Complete Probation)
  const confirmationPrerequisites = useMemo(() => {
    if (!selectedRecord || !sequentialWorkflow) {
      return {
        startCompleted: false,
        provisioningCompleted: false,
        trainingCompleted: false,
        attendanceEvaluated: false,
        feedbackCompleted: false,
        canCompleteProbation: false,
        missing: [] as string[],
      };
    }
    const startCompleted = Boolean(sequentialWorkflow.steps.find((s) => s.id === 'timeline')?.done);
    const provisioningCompleted = Boolean(sequentialWorkflow.steps.find((s) => s.id === 'provisioning')?.done);
    const trainingCompleted = Boolean(sequentialWorkflow.steps.find((s) => s.id === 'training')?.done);
    const attendanceEvaluated = Boolean(sequentialWorkflow.steps.find((s) => s.id === 'attendance')?.done);
    const feedbackCompleted = Boolean(sequentialWorkflow.steps.find((s) => s.id === 'feedback')?.done);

    const missing: string[] = [];
    if (!startCompleted) missing.push('Probation Started');
    if (!provisioningCompleted) missing.push('Provisioning / Asset Allocation');
    if (!trainingCompleted) missing.push('LMS Training');
    if (!attendanceEvaluated) missing.push('Attendance Evaluation');
    if (!feedbackCompleted) missing.push('Probation Feedback');

    return {
      startCompleted,
      provisioningCompleted,
      trainingCompleted,
      attendanceEvaluated,
      feedbackCompleted,
      canCompleteProbation: missing.length === 0,
      missing,
    };
  }, [selectedRecord, sequentialWorkflow]);

  // Exact 6-Stage Sequential Probation Workflow (NO separate HR Confirmation stage)
  const steps = useMemo(() => {
    if (!sequentialWorkflow) return [];
    const iconMap: Record<ProbationStepId, typeof CalendarDays> = {
      timeline: CalendarDays,
      provisioning: Package,
      training: GraduationCap,
      attendance: Clock,
      feedback: MessageSquare,
      final_review: FileCheck2,
    };
    return sequentialWorkflow.steps.map((s) => ({
      ...s,
      icon: iconMap[s.id],
    }));
  }, [sequentialWorkflow]);

  // Unified Audit Trail (Probation + Provisioning logs merged chronologically)
  const unifiedAuditEntries = useMemo(() => {
    if (!selectedRecord) return [];
    const fromProbation = (selectedRecord.auditHistory || []).map((aud) => ({
      id: aud.id,
      timestamp: aud.timestamp,
      stage: aud.stage,
      action: aud.action,
      actor: aud.actor,
      details: aud.details,
    }));
    const fromProvisioning = (selectedProvisioning?.provisioningAuditLog || []).map((p) => ({
      id: p.id,
      timestamp: p.timestamp.replace('T', ' ').slice(0, 19),
      stage: 'Provisioning / Asset Allocation',
      action: p.action,
      actor: p.performedBy,
      details: p.remarks || '—',
    }));
    return [...fromProbation, ...fromProvisioning].sort((a, b) =>
      b.timestamp.localeCompare(a.timestamp)
    );
  }, [selectedRecord, selectedProvisioning]);

  const isLockedFinal =
    selectedRecord?.probationStatus === 'Confirmed Full-Time' ||
    selectedRecord?.probationStatus === 'Not Confirmed';

  if (!canViewProbation) {
    return (
      <AccessDeniedView
        attemptedPath="/probation"
        userRoleLabel={effectiveRole.replace(/_/g, ' ')}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* ===================================================================== */}
      {/* LIST VIEW (DEFAULT)                                                   */}
      {/* ===================================================================== */}
      {viewMode === 'list' && (
        <>
          {/* Clean Page Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold text-slate-900 dark:text-white tracking-tight">
                Probation Tracking
              </h1>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setRosterView('pending_provisioning');
                    setStatusFilter('All');
                  }}
                  className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap transition-colors ${
                    rosterView === 'pending_provisioning'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Pending Provisioning ({pendingProvisioningList.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRosterView('active');
                    setStatusFilter('All');
                  }}
                  className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap transition-colors ${
                    rosterView === 'active'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Active ({activeProbationList.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRosterView('history');
                    setStatusFilter('All');
                  }}
                  className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap transition-colors ${
                    rosterView === 'history'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Confirmed ({archivedProbationList.length})
                </button>
              </div>

              <button
                type="button"
                onClick={() => setActiveModule('employees')}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Users className="w-3.5 h-3.5 text-slate-500" />
                Directory
              </button>
            </div>
          </div>

          {/* 4 Simple Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => {
                setRosterView('pending_provisioning');
                setStatusFilter('All');
              }}
              className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-300 dark:hover:border-amber-700 transition-colors"
            >
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Pending Provisioning
              </div>
              <div className="text-2xl font-semibold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
                {stats.pendingProvisioning}
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setRosterView('active');
                setStatusFilter('All');
              }}
              className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-300 dark:hover:border-blue-700 transition-colors"
            >
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Active Probation
              </div>
              <div className="text-2xl font-semibold text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
                {stats.active}
              </div>
            </button>

            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Review Due
              </div>
              <div className="text-2xl font-semibold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
                {stats.reviewDue}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setRosterView('history');
                setStatusFilter('All');
              }}
              className="text-left p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 transition-colors"
            >
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Confirmed
              </div>
              <div className="text-2xl font-semibold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                {stats.confirmed}
              </div>
            </button>
          </div>

          {/* Simple Search & Filter Bar */}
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

            {rosterView !== 'pending_provisioning' && (
              <select
                aria-label="Filter by Status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'All' | ProbationStatus)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <option value="All">Status: All</option>
                {rosterView === 'active' ? (
                  <>
                    <option value="On Track">On Track</option>
                    <option value="Confirmation Review Due">Review Due</option>
                    <option value="Pending HR Approval">Pending Approval</option>
                    <option value="Extended">Extended</option>
                  </>
                ) : (
                  <>
                    <option value="Confirmed Full-Time">Confirmed</option>
                    <option value="Not Confirmed">Not Confirmed</option>
                  </>
                )}
              </select>
            )}

            <select
              aria-label="Filter by Department"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <option value="All">Department: All</option>
              {departments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          {/* Pending Provisioning Approval Gate Table */}
          {rosterView === 'pending_provisioning' ? (
            filteredPendingProvisioning.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2">
                <ShieldCheck className="w-6 h-6 text-slate-400 mx-auto" />
                <div className="text-sm font-semibold text-slate-900 dark:text-white">
                  No Pending Provisioning Approvals
                </div>
              </div>
            ) : (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400">
                        <th className="py-3 px-4 font-medium">Employee</th>
                        <th className="py-3 px-4 font-medium whitespace-nowrap">Employee ID</th>
                        <th className="py-3 px-4 font-medium">Department</th>
                        <th className="py-3 px-4 font-medium">Designation</th>
                        <th className="py-3 px-4 font-medium whitespace-nowrap">Joining Date</th>
                        <th className="py-3 px-4 font-medium whitespace-nowrap">Onboarding Status</th>
                        <th className="py-3 px-4 font-medium whitespace-nowrap">Provisioning Status</th>
                        <th className="py-3 px-4 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {filteredPendingProvisioning.map((item) => (
                        <tr
                          key={item.employeeId}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
                        >
                          <td className="py-3 px-4 font-semibold text-slate-900 dark:text-white">
                            {item.employeeName}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {item.employeeCode}
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                            {item.department}
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                            {item.designation}
                          </td>
                          <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                            {item.joiningDate}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                              {item.onboardingStatus}
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium whitespace-nowrap ${
                                item.provisioningStatus === 'Rejected'
                                  ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                                  : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                              }`}
                            >
                              {item.provisioningStatus}
                            </span>
                            {item.provisioningStatus === 'Rejected' && item.rejectionReason && (
                              <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-1 max-w-xs">
                                Reason: {item.rejectionReason}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={!isHRRole}
                                onClick={() => acceptProvisioningForProbation(item.employeeId)}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium disabled:opacity-50"
                              >
                                Accept Provisioning
                              </button>
                              <button
                                type="button"
                                disabled={!isHRRole}
                                onClick={() => {
                                  setRejectTarget({
                                    employeeId: item.employeeId,
                                    employeeName: item.employeeName,
                                  });
                                  setRejectReasonInput(item.rejectionReason || '');
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-medium disabled:opacity-50"
                              >
                                Reject Provisioning
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )
          ) : displayedRoster.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2.5">
              <Clock className="w-6 h-6 text-slate-400 mx-auto" />
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                {rosterView === 'active'
                  ? 'No Active Probation Records'
                  : 'No Confirmed or Archived Records'}
              </div>
              {rosterView === 'active' && pendingProvisioningList.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setRosterView('pending_provisioning');
                    setStatusFilter('All');
                  }}
                  className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-medium inline-flex items-center gap-1.5"
                >
                  Review Pending Provisioning ({pendingProvisioningList.length})
                </button>
              )}
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4 font-medium">Employee</th>
                      <th className="py-3 px-4 font-medium">Department</th>
                      <th className="py-3 px-4 font-medium whitespace-nowrap">Joining Date</th>
                      <th className="py-3 px-4 font-medium whitespace-nowrap">Probation End</th>
                      <th className="py-3 px-4 font-medium">Progress</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {displayedRoster.map((item) => {
                      const rowProv = provisioningByEmployeeId.get(item.employeeId);
                      const rowWorkflow = computeProbationSequentialWorkflow(item, todayStr, rowProv);
                      return (
                        <tr
                          key={item.employeeId}
                          className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
                        >
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900 dark:text-white">
                              {item.employeeName}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {item.designation}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                            {item.department}
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-300 tabular-nums font-mono whitespace-nowrap">
                            {item.joiningDate}
                          </td>
                          <td className="py-3 px-4 text-slate-700 dark:text-slate-200 tabular-nums font-mono whitespace-nowrap">
                            {item.probationEndDate}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <div className="w-16 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    item.probationStatus === 'Confirmed Full-Time'
                                      ? 'bg-emerald-500'
                                      : item.probationStatus === 'Extended'
                                      ? 'bg-purple-500'
                                      : 'bg-blue-600'
                                  }`}
                                  style={{ width: `${rowWorkflow.progressPct}%` }}
                                />
                              </div>
                              <span className="tabular-nums font-mono font-medium text-slate-700 dark:text-slate-300">
                                {rowWorkflow.progressPct}%
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium ${getStatusBadgeClasses(
                                item.probationStatus
                              )}`}
                            >
                              {formatStatusLabel(item.probationStatus)}
                            </span>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {rowWorkflow.currentStageLabel}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleOpenDetail(item)}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium transition-colors"
                            >
                              View
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* ===================================================================== */}
      {/* DETAIL VIEW (OPENED WHEN CLICKING "View")                             */}
      {/* ===================================================================== */}
      {viewMode === 'detail' &&
        selectedRecord &&
        timing &&
        attendanceEval &&
        scoreBreakdown &&
        lmsSummary &&
        sequentialWorkflow && (
        <div className="space-y-5">
          {/* Top Breadcrumb + Clean Employee Header */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white mb-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Probation List
                </button>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                    {selectedRecord.employeeName}
                  </h2>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium ${getStatusBadgeClasses(
                      selectedRecord.probationStatus
                    )}`}
                  >
                    {formatStatusLabel(selectedRecord.probationStatus)}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {selectedRecord.designation} · {selectedRecord.department} · Branch:{' '}
                  {selectedProvisioning?.assignedBranchId
                    ? getBranchNameById(selectedProvisioning.assignedBranchId)
                    : selectedMasterEmployee
                    ? getBranchNameById(selectedMasterEmployee.branch, selectedMasterEmployee.branchName)
                    : 'Not Assigned'}{' '}
                  · Stage: {sequentialWorkflow.currentStageLabel}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowAuditModal(true)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <History className="w-3.5 h-3.5" />
                  View Audit History
                </button>
                {selectedMasterEmployee && (
                  <button
                    type="button"
                    onClick={() => openDossier(selectedMasterEmployee)}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Briefcase className="w-3.5 h-3.5" />
                    360° Dossier
                  </button>
                )}
              </div>
            </div>

            {/* Compact 6-Item Info Strip (Including Asset Provisioning & LMS Training Metrics) */}
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div>
                <div className="text-slate-500 dark:text-slate-400">Joining Date</div>
                <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                  {selectedRecord.joiningDate}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Probation End</div>
                <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                  {selectedRecord.probationEndDate}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Duration</div>
                {!isLockedFinal && isManagerOrHR ? (
                  <select
                    aria-label="Probation Duration"
                    value={selectedRecord.probationPeriodMonths}
                    onChange={(e) =>
                      updateProbationPeriod(selectedRecord.employeeId, Number(e.target.value))
                    }
                    className="mt-0.5 font-semibold text-slate-900 dark:text-white bg-transparent border-b border-dashed border-slate-300 dark:border-slate-700 focus:outline-none cursor-pointer"
                  >
                    {[3, 6, 9, 12].map((m) => (
                      <option key={m} value={m} className="bg-white dark:bg-slate-900">
                        {m} Months
                      </option>
                    ))}
                    {![3, 6, 9, 12].includes(selectedRecord.probationPeriodMonths) && (
                      <option
                        value={selectedRecord.probationPeriodMonths}
                        className="bg-white dark:bg-slate-900"
                      >
                        {selectedRecord.probationPeriodMonths} Months
                      </option>
                    )}
                  </select>
                ) : (
                  <div className="font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    {selectedRecord.probationPeriodMonths} Months
                  </div>
                )}
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Progress</div>
                <div className="font-mono font-semibold text-blue-600 dark:text-blue-400 mt-0.5 tabular-nums">
                  {sequentialWorkflow.progressPct}%
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">Provisioning</div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {findStep('provisioning')?.status || 'Pending'}
                  </span>
                  {!findStep('provisioning')?.locked && (
                    <button
                      type="button"
                      onClick={() => setActiveStep('provisioning')}
                      className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                    >
                      Open
                    </button>
                  )}
                </div>
              </div>
              <div>
                <div className="text-slate-500 dark:text-slate-400">LMS Training</div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {lmsSummary.completedRequiredCourses}/{lmsSummary.requiredCourses} ({selectedRecord.lmsCompleted ? '100%' : `${lmsSummary.overallCompletionPct}%`})
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Exact 6-Stage Sequential Stepper (Locked / Pending / In Progress / Completed) */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2 overflow-x-auto">
            <div className="flex items-center gap-1 min-w-max">
              {steps.map((step, idx) => {
                const Icon = step.icon;
                const isActive = activeStep === step.id;
                return (
                  <button
                    key={step.id}
                    type="button"
                    disabled={step.locked}
                    title={
                      step.locked
                        ? `Locked — Complete ${steps[idx - 1]?.label || 'previous stage'} first`
                        : `${step.label} (${step.status})`
                    }
                    onClick={() => !step.locked && setActiveStep(step.id)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-blue-600 text-white'
                        : step.locked
                        ? 'text-slate-400 dark:text-slate-600 opacity-60 cursor-not-allowed'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {idx + 1}. {step.label}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                        isActive
                          ? 'bg-white/20 text-white'
                          : step.status === 'Completed'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : step.status === 'In Progress'
                          ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                          : step.status === 'Locked'
                          ? 'bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500'
                          : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}
                    >
                      {step.status === 'Completed' ? (
                        <CheckCircle2 className="w-3 h-3 inline -mt-0.5 mr-0.5" />
                      ) : step.status === 'Locked' ? (
                        <Lock className="w-2.5 h-2.5 inline -mt-0.5 mr-0.5" />
                      ) : null}
                      {step.status}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step Workspace Panel */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            {/* --------------------------------------------------------------- */}
            {/* STAGE 1: PROBATION STARTED                                      */}
            {/* --------------------------------------------------------------- */}
            {activeStep === 'timeline' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Probation Started
                    </h3>
                    <span className="text-xs text-slate-500 font-mono tabular-nums">
                      {selectedRecord.probationStartDate} → {selectedRecord.probationEndDate}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    {findStep('timeline')?.done ? (
                      <>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-semibold">
                          <CheckCircle2 className="w-3 h-3" />
                          Completed
                          {selectedRecord.probationStartedCompletedAt
                            ? ` · ${selectedRecord.probationStartedCompletedAt}`
                            : ''}
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveStep('provisioning')}
                          className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center gap-1.5"
                        >
                          Continue to Provisioning
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      !isLockedFinal &&
                      isManagerOrHR && (
                        <button
                          type="button"
                          onClick={handleCompleteProbationStart}
                          className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold inline-flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Complete Probation Started
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* Compact Label -> Value Metadata */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
                    <div className="text-slate-500">Start Date</div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                      {selectedRecord.probationStartDate}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
                    <div className="text-slate-500">End Date</div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                      {selectedRecord.probationEndDate}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
                    <div className="text-slate-500">Days Elapsed / Remaining</div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                      {timing.daysCompleted}d / {timing.daysRemaining}d
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
                    <div className="text-slate-500">Reporting Manager</div>
                    <div className="font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
                      {selectedRecord.reportingManager}
                    </div>
                  </div>
                </div>

                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                  {(selectedRecord.milestones || []).map((ms) => {
                    const prevMonthTarget =
                      ms.monthNumber > 1
                        ? addMonthsIso(selectedRecord.probationStartDate, ms.monthNumber - 1)
                        : selectedRecord.probationStartDate;
                    const linkedCourses =
                      ms.id === 'MS-DECISION'
                        ? []
                        : (selectedRecord.trainings || []).filter((tr) =>
                            ms.monthNumber === 1
                              ? tr.dueDate <= ms.targetDate
                              : tr.dueDate > prevMonthTarget && tr.dueDate <= ms.targetDate
                          );

                    return (
                      <div
                        key={ms.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-2.5 text-xs"
                      >
                        <div className="flex items-start gap-3">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 mt-1.5 ${
                              ms.status === 'Completed'
                                ? 'bg-emerald-500'
                                : ms.status === 'In Progress'
                                ? 'bg-blue-600'
                                : 'bg-slate-300 dark:bg-slate-600'
                            }`}
                          />
                          <div className="space-y-1">
                            <div className="font-medium text-slate-900 dark:text-white">
                              {ms.id === 'MS-DECISION'
                                ? ms.title
                                : `Month ${ms.monthNumber}: ${ms.title}`}
                            </div>
                            {linkedCourses.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {linkedCourses.map((c) => {
                                  const cStats = computeTrainingCourseStats(c);
                                  const trainingLocked = Boolean(findStep('training')?.locked);
                                  return (
                                    <button
                                      key={c.id}
                                      type="button"
                                      disabled={trainingLocked}
                                      onClick={() => !trainingLocked && setActiveStep('training')}
                                      className={`px-2 py-0.5 rounded text-[11px] font-medium border ${
                                        trainingLocked
                                          ? 'bg-slate-50 border-slate-200 text-slate-400 dark:bg-slate-800/60 dark:border-slate-800 dark:text-slate-500 cursor-not-allowed'
                                          : c.status === 'Completed'
                                          ? 'bg-emerald-50/70 border-emerald-200 text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
                                          : 'bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-300 hover:border-blue-300'
                                      }`}
                                    >
                                      {c.trainingName} ({cStats.courseProgress}%)
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-4 sm:justify-end">
                          <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                            {ms.targetDate}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                              ms.status === 'Completed'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : ms.status === 'In Progress'
                                ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {ms.status}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* --------------------------------------------------------------- */}
            {/* STAGE 2: PROVISIONING / ASSET ALLOCATION                        */}
            {/* --------------------------------------------------------------- */}
            {activeStep === 'provisioning' && selectedMasterEmployee && (
              <EmployeeAssetProvisioningPanel
                employee={selectedMasterEmployee}
                provisioningRecord={selectedProvisioning}
                probationRecord={selectedRecord}
                showEmployeeHeader
                onProvisioningCompleted={() => setActiveStep('training')}
                onContinueToNextStage={() => setActiveStep('training')}
              />
            )}

            {/* --------------------------------------------------------------- */}
            {/* STAGE 3: LMS TRAINING                                           */}
            {/* --------------------------------------------------------------- */}
            {activeStep === 'training' && (
              <ProbationLMSWorkspace
                record={selectedRecord}
                lmsCourses={lmsCourses}
                defaultTrainerName={lmsTrainers[0]?.name || 'Rajesh Sharma'}
                actorDisplayName={effectiveRole.replace(/_/g, ' ')}
                isManagerOrHR={isManagerOrHR}
                isLockedFinal={isLockedFinal}
                isStageCompleted={Boolean(findStep('training')?.done)}
                onAssignCourse={assignProbationTraining}
                onUpdateTrainingProgress={updateProbationTrainingProgress}
                onUpdateVideoProgress={updateProbationVideoProgress}
                onShowToast={showToast}
                onCompleteLmsAndContinue={handleCompleteLmsStage}
                onProceedToNextStage={() => setActiveStep('attendance')}
                nextStageLabel="Continue to Attendance Evaluation"
              />
            )}

            {/* --------------------------------------------------------------- */}
            {/* STAGE 4: ATTENDANCE EVALUATION                                  */}
            {/* --------------------------------------------------------------- */}
            {activeStep === 'attendance' && (
              <div className="space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Attendance Evaluation
                    </h3>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold border ${
                        selectedRecord.attendanceEvaluated
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                      }`}
                    >
                      {selectedRecord.attendanceEvaluated
                        ? selectedRecord.attendanceEvaluationStatus || 'Evaluated'
                        : 'Pending'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveModule('attendance')}
                    className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
                  >
                    Attendance Register
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Metadata Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
                  <div>
                    <div className="text-[11px] text-slate-500">Employee</div>
                    <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                      {selectedRecord.employeeName} ({selectedRecord.employeeCode})
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Evaluation Period</div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                      {selectedRecord.probationStartDate} → {selectedRecord.probationEndDate}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Evaluated By</div>
                    <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
                      {selectedRecord.attendanceEvaluatedBy || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Evaluation Date</div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                      {selectedRecord.attendanceEvaluatedAt || '—'}
                    </div>
                  </div>
                </div>

                {/* Compact Numeric Metrics */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500">Attendance %</div>
                    <div className="text-lg font-semibold text-blue-600 dark:text-blue-400 mt-0.5 tabular-nums font-mono">
                      {attendanceEval.attendancePercentage !== null
                        ? `${attendanceEval.attendancePercentage}%`
                        : '—'}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500">Present Days</div>
                    <div className="text-lg font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums font-mono">
                      {attendanceEval.presentDays}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500">Absent Days</div>
                    <div className="text-lg font-semibold text-rose-600 dark:text-rose-400 mt-0.5 tabular-nums font-mono">
                      {attendanceEval.absentDays}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500">Late Days</div>
                    <div className="text-lg font-semibold text-amber-600 dark:text-amber-400 mt-0.5 tabular-nums font-mono">
                      {attendanceEval.lateArrivals}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500">Leave Days</div>
                    <div className="text-lg font-semibold text-slate-800 dark:text-slate-200 mt-0.5 tabular-nums font-mono">
                      {attendanceEval.leaveDays}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500">Approved / Unapproved</div>
                    <div className="text-lg font-semibold text-slate-800 dark:text-slate-200 mt-0.5 tabular-nums font-mono">
                      {attendanceEval.approvedLeaveDays}d / {attendanceEval.unapprovedAbsentDays}d
                    </div>
                  </div>
                </div>

                {/* Attendance Evaluation Sign-Off Form */}
                <form
                  onSubmit={handleSaveAttendanceEvaluation}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-3"
                >
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1.5">
                        Attendance Status
                      </label>
                      <select
                        disabled={isLockedFinal || !isManagerOrHR}
                        value={attendanceEvalStatusInput}
                        onChange={(e) =>
                          setAttendanceEvalStatusInput(
                            e.target.value as 'Satisfactory' | 'Needs Improvement'
                          )
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      >
                        <option value="Satisfactory">Satisfactory</option>
                        <option value="Needs Improvement">Needs Improvement</option>
                      </select>
                    </div>
                    <div className="md:col-span-2">
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1.5">
                        Evaluation Remarks
                      </label>
                      <input
                        type="text"
                        disabled={isLockedFinal || !isManagerOrHR}
                        value={attendanceEvalRemarksInput}
                        onChange={(e) => setAttendanceEvalRemarksInput(e.target.value)}
                        placeholder="Punctuality or attendance remarks..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {selectedRecord.attendanceEvaluated && (
                      <button
                        type="button"
                        onClick={() => setActiveStep('feedback')}
                        className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium inline-flex items-center gap-1.5"
                      >
                        Continue to Probation Feedback
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {!isLockedFinal && isManagerOrHR && (
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {selectedRecord.attendanceEvaluated
                          ? 'Update & Continue'
                          : 'Complete Attendance Evaluation'}
                      </button>
                    )}
                  </div>
                </form>
              </div>
            )}

            {/* --------------------------------------------------------------- */}
            {/* STAGE 5: PROBATION FEEDBACK                                     */}
            {/* --------------------------------------------------------------- */}
            {activeStep === 'feedback' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
                <form onSubmit={handleSubmitFeedback} className="lg:col-span-7 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Probation Feedback
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowAllFeedbackCriteria((v) => !v)}
                      className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      {showAllFeedbackCriteria ? 'Core 5 Ratings' : 'All 10 Criteria'}
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                    {!showAllFeedbackCriteria
                      ? (
                          [
                            {
                              label: 'Performance Rating',
                              value: feedbackRatings['Overall Performance'],
                            },
                            { label: 'Behaviour', value: feedbackRatings.Behaviour },
                            { label: 'Attendance', value: feedbackRatings.Attendance },
                            {
                              label: 'Technical Skills',
                              value: feedbackRatings['Technical Skills'],
                            },
                            { label: 'Communication', value: feedbackRatings.Communication },
                          ] as const
                        ).map((item) => (
                          <div
                            key={item.label}
                            className="flex items-center justify-between gap-3 px-3.5 py-2"
                          >
                            <span className="font-medium text-slate-800 dark:text-slate-200">
                              {item.label}
                            </span>
                            <div className="flex items-center gap-1">
                              {([1, 2, 3, 4, 5] as const).map((val) => (
                                <button
                                  key={val}
                                  type="button"
                                  disabled={!isManagerOrHR || isLockedFinal}
                                  title={RATING_LABELS[val]}
                                  onClick={() => setConciseFeedbackRating(item.label, val)}
                                  className={`w-7 h-7 rounded-md font-mono font-semibold transition-colors ${
                                    item.value === val
                                      ? 'bg-blue-600 text-white'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                                  }`}
                                >
                                  {val}
                                </button>
                              ))}
                            </div>
                          </div>
                        ))
                      : PROBATION_FEEDBACK_CATEGORIES.map((category) => (
                          <div
                            key={category}
                            className="flex items-center justify-between gap-3 px-3.5 py-2"
                          >
                            <span className="font-medium text-slate-800 dark:text-slate-200">
                              {category}
                            </span>
                            <div className="flex items-center gap-1">
                              {([1, 2, 3, 4, 5] as const).map((val) => (
                                <button
                                  key={val}
                                  type="button"
                                  disabled={!isManagerOrHR || isLockedFinal}
                                  title={RATING_LABELS[val]}
                                  onClick={() =>
                                    setFeedbackRatings((prev) => ({ ...prev, [category]: val }))
                                  }
                                  className={`w-7 h-7 rounded-md font-mono font-semibold transition-colors ${
                                    feedbackRatings[category] === val
                                      ? 'bg-blue-600 text-white'
                                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                                  }`}
                                >
                                  {val}
                                </button>
                              ))}
                            </div>
                          </div>
                        ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        Strengths
                      </label>
                      <textarea
                        rows={2}
                        disabled={!isManagerOrHR || isLockedFinal}
                        value={feedbackStrengths}
                        onChange={(e) => setFeedbackStrengths(e.target.value)}
                        placeholder="Key strengths demonstrated..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        Areas for Improvement
                      </label>
                      <textarea
                        rows={2}
                        disabled={!isManagerOrHR || isLockedFinal}
                        value={feedbackAreasForImprovement}
                        onChange={(e) => setFeedbackAreasForImprovement(e.target.value)}
                        placeholder="Development areas..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        Manager Comments <span className="text-rose-500">*</span>
                      </label>
                      <textarea
                        rows={2}
                        disabled={!isManagerOrHR || isLockedFinal}
                        value={feedbackComments}
                        onChange={(e) => setFeedbackComments(e.target.value)}
                        placeholder="Manager assessment..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        HR Comments
                      </label>
                      <textarea
                        rows={2}
                        disabled={!isManagerOrHR || isLockedFinal}
                        value={feedbackHrComments}
                        onChange={(e) => setFeedbackHrComments(e.target.value)}
                        placeholder="HR review remarks..."
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-1">
                    <div className="sm:w-64">
                      <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                        Recommendation <span className="text-rose-500">*</span>
                      </label>
                      <select
                        disabled={!isManagerOrHR || isLockedFinal}
                        value={feedbackRecommendation}
                        onChange={(e) =>
                          setFeedbackRecommendation(e.target.value as ProbationRecommendation)
                        }
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-medium"
                      >
                        <option value="Confirm Employment">Confirm Employment</option>
                        <option value="Extend Probation">Extend Probation</option>
                        <option value="Do Not Confirm">Do Not Confirm</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      {(selectedRecord.feedbacks || []).length > 0 && (
                        <button
                          type="button"
                          onClick={() => setActiveStep('final_review')}
                          className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium inline-flex items-center gap-1.5"
                        >
                          Final Review
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {!isLockedFinal && isManagerOrHR && (
                        <button
                          type="submit"
                          className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Save Feedback & Continue
                        </button>
                      )}
                    </div>
                  </div>
                </form>

                <div className="lg:col-span-5 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Feedback History ({selectedRecord.feedbacks?.length || 0})
                  </h3>
                  {(selectedRecord.feedbacks || []).length === 0 ? (
                    <div className="p-6 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-center text-slate-500">
                      No feedback recorded
                    </div>
                  ) : (
                    <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                      {(selectedRecord.feedbacks || []).map((fb) => (
                        <div
                          key={fb.id}
                          className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {fb.submittedBy}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono">
                                {fb.submittedAt}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {fb.recommendation && (
                                <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[10px] font-semibold">
                                  {fb.recommendation}
                                </span>
                              )}
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-mono font-semibold">
                                <Star className="w-3 h-3 fill-current" />
                                {fb.averageRating}/5
                              </span>
                            </div>
                          </div>
                          {fb.strengths && (
                            <div className="text-[11px] text-slate-600 dark:text-slate-300">
                              <strong className="text-slate-700 dark:text-slate-200">Strengths:</strong>{' '}
                              {fb.strengths}
                            </div>
                          )}
                          {fb.areasForImprovement && (
                            <div className="text-[11px] text-slate-600 dark:text-slate-300">
                              <strong className="text-slate-700 dark:text-slate-200">Improvements:</strong>{' '}
                              {fb.areasForImprovement}
                            </div>
                          )}
                          <div className="text-[11px] text-slate-600 dark:text-slate-300">
                            <strong className="text-slate-700 dark:text-slate-200">Manager:</strong>{' '}
                            {fb.managerComments}
                          </div>
                          {fb.hrComments && (
                            <div className="text-[11px] text-slate-600 dark:text-slate-300">
                              <strong className="text-slate-700 dark:text-slate-200">HR:</strong>{' '}
                              {fb.hrComments}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* --------------------------------------------------------------- */}
            {/* STAGE 6: FINAL REVIEW & COMPLETE PROBATION                      */}
            {/* --------------------------------------------------------------- */}
            {activeStep === 'final_review' && (
              <div className="space-y-4 text-xs">
                {/* Finalized Banner (if Completed) */}
                {selectedRecord.probationStatus === 'Confirmed Full-Time' && (
                  <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="text-sm font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4" />
                        Probation Completed — Confirmed Full-Time
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">
                        Date: <span className="font-mono">{selectedRecord.probationCompletedAt || selectedRecord.confirmedAt}</span> · Completed By:{' '}
                        <strong>{selectedRecord.probationCompletedBy || selectedRecord.confirmedBy}</strong>
                        {selectedRecord.reviewRemarks ? ` · ${selectedRecord.reviewRemarks}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveModule('employees')}
                      className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shrink-0"
                    >
                      View in Directory
                    </button>
                  </div>
                )}

                {selectedRecord.probationStatus === 'Not Confirmed' && (
                  <div className="p-4 rounded-xl bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800 space-y-0.5">
                    <div className="text-sm font-semibold text-rose-700 dark:text-rose-300 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4" />
                      Probation Completed — Not Confirmed
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">
                      Date: <span className="font-mono">{selectedRecord.probationCompletedAt || '—'}</span> · Completed By:{' '}
                      <strong>{selectedRecord.probationCompletedBy || '—'}</strong> · Reason:{' '}
                      {selectedRecord.doNotConfirmReason || selectedRecord.reviewRemarks || '—'}
                    </div>
                  </div>
                )}

                {/* Structured 5-Section Process Summary */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {/* 1. Employee */}
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Employee
                    </div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {selectedRecord.employeeName} ({selectedRecord.employeeCode})
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">
                      {selectedRecord.designation} · {selectedRecord.department}
                    </div>
                    <div className="text-slate-500 font-mono text-[11px]">
                      {selectedRecord.probationStartDate} → {selectedRecord.probationEndDate} ({selectedRecord.probationPeriodMonths}m)
                    </div>
                  </div>

                  {/* 2. Provisioning */}
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Provisioning
                      </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                        {confirmationPrerequisites.provisioningCompleted ? 'Completed' : 'Pending'}
                      </span>
                    </div>
                    <div className="text-slate-700 dark:text-slate-200 font-medium">
                      Branch:{' '}
                      {selectedProvisioning?.assignedBranchId
                        ? getBranchNameById(selectedProvisioning.assignedBranchId)
                        : '—'}
                    </div>
                    <div className="text-slate-500 text-[11px]">
                      Assets ({(selectedProvisioning?.provisionedAssets || []).length}):{' '}
                      {(selectedProvisioning?.provisionedAssets || []).length > 0
                        ? (selectedProvisioning?.provisionedAssets || [])
                            .slice(0, 3)
                            .map((a) => a.assetName)
                            .join(', ')
                        : 'None'}
                    </div>
                  </div>

                  {/* 3. LMS Training */}
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        LMS Training
                      </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                        {confirmationPrerequisites.trainingCompleted ? 'Completed' : 'Pending'}
                      </span>
                    </div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                      {lmsSummary.completedCourses}/{lmsSummary.totalCourses} Courses ·{' '}
                      {selectedRecord.lmsCompleted ? '100%' : `${lmsSummary.overallCompletionPct}%`}
                    </div>
                    <div className="text-slate-500 font-mono text-[11px]">
                      {selectedRecord.lmsCompletedAt
                        ? `Completed: ${selectedRecord.lmsCompletedAt}`
                        : `Avg Score: ${lmsSummary.avgAssessmentScore !== null ? `${lmsSummary.avgAssessmentScore}%` : '—'}`}
                    </div>
                  </div>

                  {/* 4. Attendance */}
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Attendance
                      </span>
                      <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 text-[10px] font-semibold">
                        {selectedRecord.attendanceEvaluationStatus || 'Pending'}
                      </span>
                    </div>
                    <div className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                      {attendanceEval.attendancePercentage !== null
                        ? `${attendanceEval.attendancePercentage}%`
                        : '—'}{' '}
                      · P:{attendanceEval.presentDays} A:{attendanceEval.absentDays} L:{attendanceEval.leaveDays}
                    </div>
                    <div className="text-slate-500 text-[11px]">
                      {selectedRecord.attendanceEvaluatedBy
                        ? `By ${selectedRecord.attendanceEvaluatedBy} (${selectedRecord.attendanceEvaluatedAt || '—'})`
                        : 'Not evaluated'}
                    </div>
                  </div>

                  {/* 5. Feedback */}
                  <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5 md:col-span-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Probation Feedback
                      </span>
                      <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {(selectedRecord.feedbacks || [])[0]
                          ? `${(selectedRecord.feedbacks || [])[0].averageRating}/5 · ${(selectedRecord.feedbacks || [])[0].recommendation || 'Reviewed'}`
                          : 'Pending'}
                      </span>
                    </div>
                    {(selectedRecord.feedbacks || [])[0] ? (
                      <>
                        <div className="text-slate-700 dark:text-slate-200 line-clamp-2">
                          <strong>Manager:</strong> {(selectedRecord.feedbacks || [])[0].managerComments}
                        </div>
                        {(selectedRecord.feedbacks || [])[0].hrComments && (
                          <div className="text-slate-500 line-clamp-1">
                            <strong>HR:</strong> {(selectedRecord.feedbacks || [])[0].hrComments}
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="text-slate-500">No feedback recorded</div>
                    )}
                  </div>
                </div>

                {/* Final Decision Form & Complete Probation Action */}
                {!isLockedFinal && (
                  <form
                    onSubmit={handleCompleteProbation}
                    className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Unlock className="w-4 h-4 text-emerald-600" />
                        Final Decision
                      </h4>
                      <span className="text-xs font-mono text-blue-600 dark:text-blue-400 font-semibold">
                        Overall Score: {scoreBreakdown.overallScore}%
                      </span>
                    </div>

                    {!confirmationPrerequisites.canCompleteProbation && (
                      <div className="p-2.5 rounded-lg bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300">
                        Pending stages: {confirmationPrerequisites.missing.join(', ')}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      {(
                        [
                          'Confirm Employment',
                          'Extend Probation',
                          'Do Not Confirm',
                        ] as ProbationRecommendation[]
                      ).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          disabled={!isHRRole}
                          onClick={() => setFinalDecisionChoice(opt)}
                          className={`p-3 rounded-lg border text-left font-semibold transition-colors flex items-center gap-2 ${
                            finalDecisionChoice === opt
                              ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span
                            className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0 ${
                              finalDecisionChoice === opt
                                ? 'border-blue-600'
                                : 'border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {finalDecisionChoice === opt && (
                              <span className="w-2 h-2 rounded-full bg-blue-600" />
                            )}
                          </span>
                          <span>{opt}</span>
                        </button>
                      ))}
                    </div>

                    {finalDecisionChoice === 'Confirm Employment' && (
                      <div>
                        <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                          Final Remarks
                        </label>
                        <textarea
                          rows={2}
                          disabled={!isHRRole}
                          value={hrDecisionComments}
                          onChange={(e) => setHrDecisionComments(e.target.value)}
                          placeholder="Confirmation remarks..."
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                      </div>
                    )}

                    {finalDecisionChoice === 'Extend Probation' && (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                              Extension Duration
                            </label>
                            <select
                              disabled={!isHRRole}
                              value={extendForm.extensionMonths}
                              onChange={(e) => {
                                const months = Number(e.target.value);
                                const nextEnd = addMonthsIso(
                                  selectedRecord.probationEndDate,
                                  months
                                );
                                setExtendForm((p) => ({
                                  ...p,
                                  extensionMonths: months,
                                  newEndDate: nextEnd,
                                  newReviewDate: nextEnd,
                                }));
                              }}
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                            >
                              <option value={1}>+1 Month</option>
                              <option value={2}>+2 Months</option>
                              <option value={3}>+3 Months</option>
                              <option value={6}>+6 Months</option>
                            </select>
                          </div>
                          <div>
                            <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                              New End Date
                            </label>
                            <input
                              type="date"
                              disabled={!isHRRole}
                              value={extendForm.newEndDate}
                              onChange={(e) =>
                                setExtendForm((p) => ({ ...p, newEndDate: e.target.value }))
                              }
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                            />
                          </div>
                          <div>
                            <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                              Next Review Date
                            </label>
                            <input
                              type="date"
                              disabled={!isHRRole}
                              value={extendForm.newReviewDate}
                              onChange={(e) =>
                                setExtendForm((p) => ({ ...p, newReviewDate: e.target.value }))
                              }
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                              Extension Reason <span className="text-rose-500">*</span>
                            </label>
                            <textarea
                              rows={2}
                              disabled={!isHRRole}
                              value={extendForm.reason}
                              onChange={(e) =>
                                setExtendForm((p) => ({ ...p, reason: e.target.value }))
                              }
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                            />
                          </div>
                          <div>
                            <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                              Improvement Requirements <span className="text-rose-500">*</span>
                            </label>
                            <textarea
                              rows={2}
                              disabled={!isHRRole}
                              value={extendForm.improvementRequirements}
                              onChange={(e) =>
                                setExtendForm((p) => ({
                                  ...p,
                                  improvementRequirements: e.target.value,
                                }))
                              }
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {finalDecisionChoice === 'Do Not Confirm' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                            Reason for Non-Confirmation <span className="text-rose-500">*</span>
                          </label>
                          <textarea
                            rows={2}
                            disabled={!isHRRole}
                            value={doNotConfirmReason}
                            onChange={(e) => setDoNotConfirmReason(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                        </div>
                        <div>
                          <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                            HR Remarks
                          </label>
                          <textarea
                            rows={2}
                            disabled={!isHRRole}
                            value={hrDecisionComments}
                            onChange={(e) => setHrDecisionComments(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                        </div>
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={!isHRRole || !confirmationPrerequisites.canCompleteProbation}
                        className={`px-5 py-2 rounded-lg text-white font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 ${
                          finalDecisionChoice === 'Confirm Employment'
                            ? 'bg-emerald-600 hover:bg-emerald-500'
                            : finalDecisionChoice === 'Extend Probation'
                            ? 'bg-purple-600 hover:bg-purple-500'
                            : 'bg-rose-600 hover:bg-rose-500'
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        Complete Probation
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: AUDIT HISTORY & EXTENSIONS                                     */}
      {/* ===================================================================== */}
      {showAuditModal && selectedRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-3xl max-h-[85vh] flex flex-col shadow-xl text-xs">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Audit History — {selectedRecord.employeeName}
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setShowAuditModal(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {(selectedRecord.extensionHistory || []).length > 0 && (
                <div className="space-y-2">
                  <div className="font-semibold text-slate-900 dark:text-white">
                    Extension History
                  </div>
                  <div className="space-y-2">
                    {selectedRecord.extensionHistory.map((ext) => (
                      <div
                        key={ext.id}
                        className="p-3 rounded-lg bg-purple-50/50 dark:bg-purple-950/20 border border-purple-200 dark:border-purple-800 space-y-1"
                      >
                        <div className="flex justify-between font-medium text-purple-900 dark:text-purple-200">
                          <span>
                            +{ext.extensionMonths} Months ({ext.previousEndDate} → {ext.newEndDate})
                          </span>
                          <span className="font-mono">{ext.extendedAt}</span>
                        </div>
                        <div className="text-slate-600 dark:text-slate-300">
                          Reason: {ext.reason}
                        </div>
                        <div className="text-slate-600 dark:text-slate-300">
                          Requirements: {ext.improvementRequirements}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-slate-50 dark:bg-slate-800/50 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Timestamp</th>
                      <th className="py-2.5 px-3 font-medium">Stage</th>
                      <th className="py-2.5 px-3 font-medium">Action</th>
                      <th className="py-2.5 px-3 font-medium">Actor</th>
                      <th className="py-2.5 px-3 font-medium">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {unifiedAuditEntries.map((aud) => (
                      <tr key={aud.id}>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                          {aud.timestamp}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-slate-800 dark:text-slate-200 whitespace-nowrap">
                          {aud.stage}
                        </td>
                        <td className="py-2.5 px-3 text-blue-700 dark:text-blue-300 font-medium">
                          {aud.action}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {aud.actor}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                          {aud.details}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: COMPLETE PROBATION — CONFIRM FULL-TIME STAFF                   */}
      {/* ===================================================================== */}
      {showConfirmFullTimeDialog && selectedRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-5 shadow-xl space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Complete Probation — Confirm Employment
              </h4>
              <button
                type="button"
                onClick={() => setShowConfirmFullTimeDialog(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1 text-slate-600 dark:text-slate-300">
              <div>
                <strong>Employee:</strong> {selectedRecord.employeeName} ({selectedRecord.employeeCode})
              </div>
              <div>
                <strong>Department:</strong> {selectedRecord.department}
              </div>
              <div>
                <strong>Decision:</strong> Confirm Employment (Full-Time Staff)
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowConfirmFullTimeDialog(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!confirmationPrerequisites.canCompleteProbation}
                onClick={handleConfirmEmployeeFinal}
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold disabled:opacity-50"
              >
                Complete Probation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL: REJECT PROVISIONING REASON                                     */}
      {/* ===================================================================== */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <form
            onSubmit={handleConfirmRejectProvisioning}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-5 shadow-xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                Reject Provisioning — {rejectTarget.employeeName}
              </h4>
              <button
                type="button"
                onClick={() => {
                  setRejectTarget(null);
                  setRejectReasonInput('');
                }}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-slate-600 dark:text-slate-300">
              This employee will remain in Pending Provisioning with status Rejected and will not enter Active Probation until accepted by HR/Admin.
            </p>

            <div>
              <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1.5">
                Rejection Reason *
              </label>
              <textarea
                rows={3}
                required
                value={rejectReasonInput}
                onChange={(e) => setRejectReasonInput(e.target.value)}
                placeholder="Enter reason for rejecting provisioning..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setRejectTarget(null);
                  setRejectReasonInput('');
                }}
                className="px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-medium"
              >
                Confirm Rejection
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
