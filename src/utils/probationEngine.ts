import {
  AttendanceRecord,
  EmployeeProvisioningRecord,
  LeaveRequest,
  ProbationFeedbackCategory,
  ProbationRecord,
  ProbationTrainingAssignment,
  ProbationTrainingVideo,
} from '../types/hrms';
import { computeAssetProvisioningSummary } from './assetProvisioningEngine';

export const PROBATION_FEEDBACK_CATEGORIES: ProbationFeedbackCategory[] = [
  'Work Quality',
  'Attendance',
  'Discipline',
  'Communication',
  'Teamwork',
  'Technical Skills',
  'Learning Ability',
  'Productivity',
  'Behaviour',
  'Overall Performance',
];

export const RATING_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: 'Poor',
  2: 'Needs Improvement',
  3: 'Meets Expectations',
  4: 'Very Good',
  5: 'Excellent',
};

export const formatDurationSeconds = (seconds: number): string => {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

export const buildDefaultVideosForTraining = (
  trainingId: string,
  trainingName: string,
  trainingType: ProbationTrainingAssignment['trainingType'],
  seedProgressPct = 0,
  completedAt?: string
): ProbationTrainingVideo[] => {
  const lower = trainingName.toLowerCase();
  let templates: { title: string; durationSeconds: number; description: string }[];

  if (trainingType === 'Safety' || lower.includes('safety')) {
    templates = [
      {
        title: 'Workplace Safety Introduction',
        durationSeconds: 860,
        description: 'Core workplace hazard identification, PPE requirements, and safety signage standards.',
      },
      {
        title: 'Emergency Procedures & Evacuation',
        durationSeconds: 1112,
        description: 'Step-by-step emergency response, assembly protocols, and first-aid escalation.',
      },
      {
        title: 'Fire Safety & Electrical Isolation',
        durationSeconds: 975,
        description: 'Extinguisher classes, arc-flash boundaries, and Lockout-Tagout (LOTO) verification.',
      },
      {
        title: 'Workplace Security & Lab Access',
        durationSeconds: 760,
        description: 'Restricted testing zone access, visitor escort rules, and incident reporting.',
      },
    ];
  } else if (trainingType === 'Company Policy' || lower.includes('policy') || lower.includes('orientation')) {
    templates = [
      {
        title: 'Code of Conduct & Workplace Ethics',
        durationSeconds: 735,
        description: 'Professional integrity, conflict of interest, and confidentiality guidelines.',
      },
      {
        title: 'POSH Act 2013 & Workplace Respect',
        durationSeconds: 940,
        description: 'Statutory rights, zero-tolerance policy, and Internal Committee redressal process.',
      },
      {
        title: 'Leave, Attendance & Compliance Rules',
        durationSeconds: 590,
        description: 'Shift schedules, biometric/selfie check-in rules, and leave approval workflows.',
      },
    ];
  } else if (trainingType === 'Department Process' || lower.includes('department')) {
    templates = [
      {
        title: 'Department SOP & Daily Workflow',
        durationSeconds: 1005,
        description: 'Standard operating procedures, handoff checklists, and documentation norms.',
      },
      {
        title: 'Quality & Calibration Standards',
        durationSeconds: 850,
        description: 'ISO 17025 traceability, test bench accuracy, and sign-off controls.',
      },
      {
        title: 'Field & Lab Coordination Protocol',
        durationSeconds: 690,
        description: 'Site inspection scheduling, equipment custody logs, and client reporting.',
      },
    ];
  } else if (trainingType === 'Technical & Lab' || lower.includes('technical')) {
    templates = [
      {
        title: 'Precision Testing & Metrology Basics',
        durationSeconds: 1080,
        description: 'Fluke/Megger instrument setup, zeroing, and measurement tolerance checks.',
      },
      {
        title: 'Equipment Diagnostics & Drift Checks',
        durationSeconds: 920,
        description: 'Identifying calibration drift, thermal stabilization, and fault isolation.',
      },
      {
        title: 'Technical Reporting & Sign-Off',
        durationSeconds: 790,
        description: 'Recording raw readings, uncertainty bounds, and peer verification.',
      },
    ];
  } else {
    templates = [
      {
        title: `${trainingName} — Core Concepts`,
        durationSeconds: 900,
        description: 'Foundational concepts, operational objectives, and compliance benchmarks.',
      },
      {
        title: `${trainingName} — Applied Practice`,
        durationSeconds: 1020,
        description: 'Practical scenarios, troubleshooting steps, and real-world workflows.',
      },
      {
        title: `${trainingName} — Review & Assessment Prep`,
        durationSeconds: 660,
        description: 'Key takeaways, common pitfalls, and assessment readiness.',
      },
    ];
  }

  const count = templates.length;
  const clampedSeed = Math.max(0, Math.min(100, seedProgressPct || 0));

  return templates.map((tpl, idx) => {
    let pct = 0;
    if (clampedSeed >= 100) {
      pct = 100;
    } else if (clampedSeed > 0) {
      // Distribute partial course progress cleanly across playlist items
      const totalShare = clampedSeed * count;
      const before = idx * 100;
      const remaining = Math.max(0, totalShare - before);
      pct = Math.min(100, Math.round(remaining));
    }

    const isCompleted = pct >= 90;
    const watchProgressSeconds = Math.round((pct / 100) * tpl.durationSeconds);

    return {
      id: `${trainingId}-VID-${idx + 1}`,
      title: tpl.title,
      durationSeconds: tpl.durationSeconds,
      durationLabel: `${Math.max(1, Math.round(tpl.durationSeconds / 60))} min`,
      description: tpl.description,
      watchProgressSeconds,
      completionPercentage: pct,
      isCompleted,
      completedAt: isCompleted ? completedAt : undefined,
    };
  });
};

export const computeTrainingCourseStats = (training: ProbationTrainingAssignment) => {
  const videos =
    training.videos && training.videos.length > 0
      ? training.videos
      : buildDefaultVideosForTraining(
          training.id,
          training.trainingName,
          training.trainingType,
          training.progressPercentage,
          training.completedAt
        );
  const totalVideos = videos.length;
  const completedVideos = videos.filter((v) => v.isCompleted || v.completionPercentage >= 90).length;
  const courseProgress =
    totalVideos > 0
      ? Math.round(videos.reduce((s, v) => s + (v.completionPercentage || 0), 0) / totalVideos)
      : training.progressPercentage || 0;
  const totalDurationSeconds = videos.reduce((s, v) => s + (v.durationSeconds || 0), 0);
  return {
    videos,
    totalVideos,
    completedVideos,
    courseProgress,
    totalDurationLabel: `${Math.max(1, Math.round(totalDurationSeconds / 60))} min`,
    isAllVideosCompleted: totalVideos > 0 && completedVideos === totalVideos,
  };
};

export interface ProbationLmsSummary {
  totalCourses: number;
  requiredCourses: number;
  completedCourses: number;
  completedRequiredCourses: number;
  inProgressCourses: number;
  overdueCourses: number;
  totalVideos: number;
  completedVideos: number;
  overallCompletionPct: number;
  avgAssessmentScore: number | null;
}

export const computeProbationLmsSummary = (
  trainings: ProbationTrainingAssignment[],
  referenceToday?: string
): ProbationLmsSummary => {
  const todayStr = referenceToday || new Date().toISOString().split('T')[0];
  const list = trainings || [];
  const totalCourses = list.length;
  const requiredList = list.filter((t) => t.required !== false);
  const requiredCourses = requiredList.length;

  let completedCourses = 0;
  let completedRequiredCourses = 0;
  let inProgressCourses = 0;
  let overdueCourses = 0;
  let totalVideos = 0;
  let completedVideos = 0;

  list.forEach((tr) => {
    const stats = computeTrainingCourseStats(tr);
    totalVideos += stats.totalVideos;
    completedVideos += stats.completedVideos;
    const isDone = tr.status === 'Completed' || stats.isAllVideosCompleted;
    if (isDone) {
      completedCourses += 1;
      if (tr.required !== false) completedRequiredCourses += 1;
    } else {
      if (tr.status === 'In Progress' || stats.courseProgress > 0) {
        inProgressCourses += 1;
      }
      if (tr.status !== 'Failed' && tr.dueDate && tr.dueDate < todayStr) {
        overdueCourses += 1;
      }
    }
  });

  const basisDenominator = requiredCourses > 0 ? requiredCourses : totalCourses;
  const basisCompleted = requiredCourses > 0 ? completedRequiredCourses : completedCourses;
  const overallCompletionPct =
    basisDenominator > 0 ? Math.round((basisCompleted / basisDenominator) * 100) : 0;

  const scored = list.filter((t) => typeof t.score === 'number');
  const avgAssessmentScore =
    scored.length > 0
      ? Math.round(scored.reduce((s, t) => s + (t.score || 0), 0) / scored.length)
      : null;

  return {
    totalCourses,
    requiredCourses,
    completedCourses,
    completedRequiredCourses,
    inProgressCourses,
    overdueCourses,
    totalVideos,
    completedVideos,
    overallCompletionPct,
    avgAssessmentScore,
  };
};

export const addMonthsIso = (isoDate: string, months: number): string => {
  const parts = (isoDate || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    const fallback = new Date();
    fallback.setMonth(fallback.getMonth() + months);
    return fallback.toISOString().split('T')[0];
  }
  const [year, month, day] = parts;
  const targetMonthIndex = month - 1 + months;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDayOfTargetMonth = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, lastDayOfTargetMonth);
  return `${targetYear}-${String(normalizedMonth + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
};

const parseUtcDate = (isoDate: string): number => {
  const parts = (isoDate || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return Date.now();
  return Date.UTC(parts[0], parts[1] - 1, parts[2]);
};

export const computeProbationTiming = (
  startDate: string,
  endDate: string,
  periodMonths: number,
  referenceToday?: string
) => {
  const todayStr = referenceToday || new Date().toISOString().split('T')[0];
  const startMs = parseUtcDate(startDate);
  const endMs = parseUtcDate(endDate);
  const todayMs = parseUtcDate(todayStr);

  const dayMs = 86400000;
  const totalDays = Math.max(1, Math.round((endMs - startMs) / dayMs));
  const rawElapsed = Math.round((todayMs - startMs) / dayMs);
  const daysCompleted = Math.max(0, Math.min(totalDays, rawElapsed));
  const daysRemaining = Math.max(0, Math.round((endMs - todayMs) / dayMs));
  const overallProgress = Math.max(0, Math.min(100, Math.round((daysCompleted / totalDays) * 100)));

  return {
    todayStr,
    totalDays,
    daysCompleted,
    daysRemaining,
    overallProgress,
    isEndReached: todayStr >= endDate,
  };
};

export interface AttendanceEvaluationSummary {
  totalWorkingDays: number;
  presentDays: number;
  absentDays: number;
  leaveDays: number;
  approvedLeaveDays: number;
  unapprovedAbsentDays: number;
  lateArrivals: number;
  earlyDepartures: number;
  attendancePercentage: number | null;
  hasRecords: boolean;
}

export const computeAttendanceEvaluation = (
  employeeId: string,
  attendance: AttendanceRecord[],
  leaveRequests: LeaveRequest[]
): AttendanceEvaluationSummary => {
  const empRecords = attendance.filter((a) => a.employeeId === employeeId);

  const fullPresentCount = empRecords.filter((a) =>
    ['present', 'late', 'work_from_home', 'field_duty', 'official_movement'].includes(a.status)
  ).length;
  const halfDayCount = empRecords.filter((a) => a.status === 'half_day').length;
  const presentDays = Number((fullPresentCount + halfDayCount * 0.5).toFixed(1));

  const absentDays = empRecords.filter(
    (a) => a.status === 'absent' || a.status === 'missed_punch'
  ).length;

  const leaveAttendanceDays = empRecords.filter((a) => a.status === 'leave').length;
  const approvedLeaveDays = leaveRequests
    .filter((l) => l.employeeId === employeeId && l.status === 'approved')
    .reduce((sum, l) => sum + (l.days || 0), 0);
  const leaveDays = Math.max(leaveAttendanceDays, approvedLeaveDays);
  const unapprovedAbsentDays = absentDays;

  const lateArrivals = empRecords.filter(
    (a) => a.status === 'late' || (a.lateMinutes || 0) > 0
  ).length;
  const earlyDepartures = empRecords.filter((a) => (a.earlyExitMinutes || 0) > 0).length;

  const totalWorkingDays = fullPresentCount + halfDayCount + absentDays + leaveDays;
  const attendancePercentage =
    totalWorkingDays > 0
      ? Number(((presentDays / totalWorkingDays) * 100).toFixed(1))
      : null;

  return {
    totalWorkingDays,
    presentDays,
    absentDays,
    leaveDays,
    approvedLeaveDays: leaveDays,
    unapprovedAbsentDays,
    lateArrivals,
    earlyDepartures,
    attendancePercentage,
    hasRecords: totalWorkingDays > 0,
  };
};

export const computeOverallProbationScore = (
  record: ProbationRecord,
  attendanceEval: AttendanceEvaluationSummary
): {
  overallScore: number;
  trainingScorePct: number;
  feedbackScorePct: number;
  attendanceScorePct: number | null;
} => {
  const trainings = record.trainings || [];
  const completedTrainings = trainings.filter((t) => t.status === 'Completed').length;
  const completionRatio = trainings.length > 0 ? (completedTrainings / trainings.length) * 100 : 0;
  const scoredTrainings = trainings.filter((t) => typeof t.score === 'number');
  const avgAssessment =
    scoredTrainings.length > 0
      ? scoredTrainings.reduce((s, t) => s + (t.score || 0), 0) / scoredTrainings.length
      : completionRatio;
  const trainingScorePct = Math.round(completionRatio * 0.6 + avgAssessment * 0.4);

  const feedbacks = record.feedbacks || [];
  const avgFeedbackOutOf5 =
    feedbacks.length > 0
      ? feedbacks.reduce((s, f) => s + f.averageRating, 0) / feedbacks.length
      : 0;
  const feedbackScorePct = feedbacks.length > 0 ? Math.round((avgFeedbackOutOf5 / 5) * 100) : 0;

  const attendanceScorePct = attendanceEval.attendancePercentage;

  // Weighted aggregate across active criteria (LMS Training, Manager Feedback, Attendance)
  let weightedSum = 0;
  let totalWeight = 0;
  if (trainings.length > 0) {
    weightedSum += trainingScorePct * 0.35;
    totalWeight += 0.35;
  }
  if (feedbacks.length > 0) {
    weightedSum += feedbackScorePct * 0.4;
    totalWeight += 0.4;
  }
  if (attendanceScorePct !== null) {
    weightedSum += attendanceScorePct * 0.25;
    totalWeight += 0.25;
  }

  const overallScore = totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;
  return {
    overallScore,
    trainingScorePct,
    feedbackScorePct,
    attendanceScorePct,
  };
};

export type ProbationWorkflowStepId =
  | 'timeline'
  | 'provisioning'
  | 'training'
  | 'attendance'
  | 'feedback'
  | 'final_review';

export type ProbationStepStatus = 'Locked' | 'Pending' | 'In Progress' | 'Completed';

export interface ProbationSequentialStepState {
  id: ProbationWorkflowStepId;
  label: string;
  done: boolean;
  unlocked: boolean;
  locked: boolean;
  isCurrentActive: boolean;
  status: ProbationStepStatus;
}

export interface ProbationSequentialWorkflowState {
  steps: ProbationSequentialStepState[];
  completedCount: number;
  totalSteps: number;
  progressPct: number;
  currentStageId: ProbationWorkflowStepId;
  currentStageLabel: string;
  isCompleted: boolean;
}

export const computeProbationSequentialWorkflow = (
  record: ProbationRecord,
  referenceToday?: string,
  provisioningRecord?: EmployeeProvisioningRecord | null
): ProbationSequentialWorkflowState => {
  const isFinalized =
    record.probationStatus === 'Confirmed Full-Time' ||
    record.probationStatus === 'Not Confirmed';
  const lmsSummary = computeProbationLmsSummary(record.trainings || [], referenceToday);
  const provSummary = computeAssetProvisioningSummary(provisioningRecord);

  const rawProvisioningDone =
    provisioningRecord?.provisioningStatus === 'Provisioned' ||
    provSummary.status === 'Completed';

  const requiredCoursesDone =
    lmsSummary.requiredCourses > 0
      ? lmsSummary.completedRequiredCourses >= lmsSummary.requiredCourses
      : lmsSummary.totalCourses > 0
      ? lmsSummary.completedCourses >= lmsSummary.totalCourses
      : true;

  // LMS stage completes when explicitly finalized via Complete LMS & Continue (or legacy records that already progressed past LMS)
  const rawTrainingDone =
    Boolean(record.lmsCompleted) ||
    Boolean(record.attendanceEvaluated) ||
    (record.feedbacks || []).length > 0 ||
    isFinalized;

  const rawAttendanceDone = Boolean(record.attendanceEvaluated);
  const rawFeedbackDone = (record.feedbacks || []).length > 0;
  const rawFinalDone = isFinalized;

  // Strict 6-stage sequential unlocking:
  // 1. Probation Started -> 2. Provisioning / Asset Allocation -> 3. LMS Training -> 4. Attendance Evaluation -> 5. Probation Feedback -> 6. Final Review
  const step1Done = Boolean(record.probationStartedCompleted) || isFinalized;
  const stepProvisioningDone = step1Done && (rawProvisioningDone || isFinalized);
  const stepTrainingDone = stepProvisioningDone && (rawTrainingDone || isFinalized);
  const stepAttendanceDone = stepTrainingDone && (rawAttendanceDone || isFinalized);
  const stepFeedbackDone = stepAttendanceDone && (rawFeedbackDone || isFinalized);
  const stepFinalDone = stepFeedbackDone && rawFinalDone;

  const provHasProgress =
    provSummary.totalAllocations > 0 ||
    provSummary.hasAssignedBranch ||
    provisioningRecord?.provisioningStatus === 'In Progress';
  const lmsHasProgress =
    lmsSummary.overallCompletionPct > 0 ||
    lmsSummary.inProgressCourses > 0 ||
    lmsSummary.completedCourses > 0 ||
    (requiredCoursesDone && lmsSummary.totalCourses > 0);

  const rawSteps: {
    id: ProbationWorkflowStepId;
    label: string;
    done: boolean;
    unlocked: boolean;
    inProgress: boolean;
  }[] = [
    {
      id: 'timeline',
      label: 'Probation Started',
      done: step1Done,
      unlocked: true,
      inProgress: false,
    },
    {
      id: 'provisioning',
      label: 'Provisioning / Asset Allocation',
      done: stepProvisioningDone,
      unlocked: step1Done,
      inProgress: provHasProgress,
    },
    {
      id: 'training',
      label: 'LMS Training',
      done: stepTrainingDone,
      unlocked: stepProvisioningDone,
      inProgress: lmsHasProgress,
    },
    {
      id: 'attendance',
      label: 'Attendance Evaluation',
      done: stepAttendanceDone,
      unlocked: stepTrainingDone,
      inProgress: false,
    },
    {
      id: 'feedback',
      label: 'Probation Feedback',
      done: stepFeedbackDone,
      unlocked: stepAttendanceDone,
      inProgress: false,
    },
    {
      id: 'final_review',
      label: 'Final Review',
      done: stepFinalDone,
      unlocked: stepFeedbackDone,
      inProgress: record.probationStatus === 'Extended' || Boolean(record.confirmationForm),
    },
  ];

  const firstIncomplete = rawSteps.find((s) => !s.done);
  const currentStageId: ProbationWorkflowStepId = firstIncomplete
    ? firstIncomplete.id
    : 'final_review';
  const currentStageLabel = firstIncomplete ? firstIncomplete.label : 'Probation Completed';

  const steps: ProbationSequentialStepState[] = rawSteps.map((s) => {
    const locked = !s.unlocked;
    const isCurrentActive = s.id === currentStageId && !s.done;
    const status: ProbationStepStatus = locked
      ? 'Locked'
      : s.done
      ? 'Completed'
      : s.inProgress
      ? 'In Progress'
      : 'Pending';

    return {
      id: s.id,
      label: s.label,
      done: s.done,
      unlocked: s.unlocked,
      locked,
      isCurrentActive,
      status,
    };
  });

  const completedCount = steps.filter((s) => s.done).length;
  const totalSteps = steps.length;
  const progressPct = Math.round((completedCount / totalSteps) * 100);

  return {
    steps,
    completedCount,
    totalSteps,
    progressPct,
    currentStageId,
    currentStageLabel,
    isCompleted: stepFinalDone,
  };
};


