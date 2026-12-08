import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  FastForward,
  FileText,
  GraduationCap,
  Lock,
  Pause,
  Play,
  Plus,
  Trash2,
  User,
  Video,
  X,
} from 'lucide-react';
import {
  LMSCourse,
  ProbationRecord,
  ProbationTrainingAssignment,
  ProbationTrainingStatus,
  ProbationTrainingVideo,
} from '../../types/hrms';
import {
  addMonthsIso,
  computeProbationLmsSummary,
  computeTrainingCourseStats,
  formatDurationSeconds,
} from '../../utils/probationEngine';

interface ProbationLMSWorkspaceProps {
  record: ProbationRecord;
  lmsCourses: LMSCourse[];
  defaultTrainerName: string;
  actorDisplayName: string;
  isManagerOrHR: boolean;
  isLockedFinal: boolean;
  onAssignCourse: (
    employeeId: string,
    training: Omit<ProbationTrainingAssignment, 'id' | 'assignedAt' | 'assignedBy'>
  ) => void;
  onUpdateTrainingProgress: (
    employeeId: string,
    trainingId: string,
    updates: {
      progressPercentage?: number;
      score?: number;
      status?: ProbationTrainingStatus;
    }
  ) => void;
  onUpdateVideoProgress: (
    employeeId: string,
    trainingId: string,
    videoId: string,
    payload: {
      watchProgressSeconds?: number;
      completionPercentage?: number;
      markComplete?: boolean;
      notes?: string;
    }
  ) => void;
  onShowToast: (type: 'success' | 'error' | 'info' | 'warning', message: string, title?: string) => void;
  onCompleteLmsAndContinue?: () => void;
  onProceedToNextStage?: () => void;
  nextStageLabel?: string;
  isStageCompleted?: boolean;
}

interface QuizQuestion {
  prompt: string;
  options: string[];
  correctIndex: number;
}

const getQuizForTraining = (tr: ProbationTrainingAssignment): QuizQuestion[] => {
  if (tr.trainingType === 'Safety') {
    return [
      {
        prompt: 'What is the mandatory first step before servicing any high-voltage panel?',
        options: [
          'Lockout-Tagout (LOTO) isolation & voltage verification',
          'Begin visual inspection with bare hands',
          'Notify reception after completing the test',
        ],
        correctIndex: 0,
      },
      {
        prompt: 'When an arc-flash alarm sounds inside the lab, what should personnel do?',
        options: [
          'Continue testing until calibration finishes',
          'Evacuate via marked emergency exit to the assembly point',
          'Disconnect only the UPS battery',
        ],
        correctIndex: 1,
      },
      {
        prompt: 'Which PPE is mandatory inside energized substation testing zones?',
        options: [
          'Standard cotton gloves only',
          'Dielectric insulated gloves, safety glasses & arc-rated FR gear',
          'No PPE is required for low-current checks',
        ],
        correctIndex: 1,
      },
    ];
  }
  if (tr.trainingType === 'Company Policy') {
    return [
      {
        prompt: 'Under POSH Act 2013 guidelines, where are formal workplace complaints escalated?',
        options: [
          'Internal Committee (IC) through HR Compliance',
          'External social media channels',
          'Informal peer group chat',
        ],
        correctIndex: 0,
      },
      {
        prompt: 'How should confidential client test reports and employee records be handled?',
        options: [
          'Shared freely with external vendors',
          'Stored only on authorized company systems under NDA rules',
          'Printed and left on shared lab benches',
        ],
        correctIndex: 1,
      },
      {
        prompt: 'When must planned leave requests normally be submitted in HRMS?',
        options: [
          'After returning from leave without notice',
          'In advance via the Leave Management approval workflow',
          'Only verbally to a colleague',
        ],
        correctIndex: 1,
      },
    ];
  }
  return [
    {
      prompt: `What is required for valid ISO 17025 / SOP sign-off in ${tr.trainingName}?`,
      options: [
        'Complete raw readings, calibrated instrument ID & peer verification',
        'Estimated values without instrument logs',
        'Skipping pre-check zero calibration',
      ],
      correctIndex: 0,
    },
    {
      prompt: 'If a testing instrument shows calibration drift beyond tolerance, what is the rule?',
      options: [
        'Use it anyway to meet deadlines',
        'Tag out of service and escalate to Lab/Quality Lead',
        'Adjust test readings manually in Excel',
      ],
      correctIndex: 1,
    },
    {
      prompt: 'When should incident or deviation logs be documented?',
      options: [
        'Only at annual appraisal',
        'Immediately on occurrence with supporting observations',
        'Never, unless requested by client',
      ],
      correctIndex: 1,
    },
  ];
};

const getTrainingBadgeClasses = (status: ProbationTrainingStatus) => {
  switch (status) {
    case 'Completed':
      return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800';
    case 'In Progress':
      return 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800';
    case 'Failed':
      return 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800';
    case 'Overdue':
      return 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800';
    default:
      return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700';
  }
};

export const ProbationLMSWorkspace: React.FC<ProbationLMSWorkspaceProps> = ({
  record,
  lmsCourses,
  defaultTrainerName,
  actorDisplayName,
  isManagerOrHR,
  isLockedFinal,
  onAssignCourse,
  onUpdateTrainingProgress,
  onUpdateVideoProgress,
  onShowToast,
  onCompleteLmsAndContinue,
  onProceedToNextStage,
  nextStageLabel,
  isStageCompleted = false,
}) => {
  const todayStr = new Date().toISOString().split('T')[0];
  const trainings = record.trainings || [];
  const lmsSummary = useMemo(
    () => computeProbationLmsSummary(trainings, todayStr),
    [trainings, todayStr]
  );
  const areRequiredCoursesDone =
    lmsSummary.requiredCourses > 0
      ? lmsSummary.completedRequiredCourses >= lmsSummary.requiredCourses
      : lmsSummary.totalCourses > 0
      ? lmsSummary.completedCourses >= lmsSummary.totalCourses
      : true;
  const pendingCoursesCount = Math.max(0, lmsSummary.totalCourses - lmsSummary.completedCourses);
  const nearestDueDate = useMemo(() => {
    const dueDates = trainings.map((t) => t.dueDate).filter(Boolean).sort();
    return dueDates[dueDates.length - 1] || record.probationEndDate || '—';
  }, [trainings, record.probationEndDate]);
  const lmsStageStatus =
    isStageCompleted || record.lmsCompleted
      ? 'Completed'
      : lmsSummary.overdueCourses > 0
      ? 'Overdue'
      : lmsSummary.overallCompletionPct > 0
      ? 'In Progress'
      : 'Pending';

  // Active Course & Video Player State
  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 1.5 | 2>(1);
  const [localTimeSec, setLocalTimeSec] = useState<number>(0);
  const [notesDraft, setNotesDraft] = useState<string>('');

  // Assign Course Modal (HR/Manager only)
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assignForm, setAssignForm] = useState({
    courseId: '',
    trainingName: '',
    category: 'Technical & Lab',
    trainer: defaultTrainerName || 'Rajesh Sharma',
    trainingType: 'Technical & Lab' as ProbationTrainingAssignment['trainingType'],
    startDate: todayStr,
    dueDate: addMonthsIso(todayStr, 1),
    deliveryMode: 'Online' as ProbationTrainingAssignment['deliveryMode'],
    required: true,
    courseMaterials: 'ZKC LMS Digital Course & SOP Guide',
    assessmentTitle: 'Competency Assessment',
    passingScore: 80,
  });
  const [customVideos, setCustomVideos] = useState<{ title: string; minutes: number }[]>([
    { title: 'Module 1: Introduction & Objectives', minutes: 12 },
    { title: 'Module 2: Practical Procedures & Safety', minutes: 18 },
  ]);

  // Assessment Quiz Modal
  const [assessmentCourseId, setAssessmentCourseId] = useState<string | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [hrScoreOverride, setHrScoreOverride] = useState<number>(85);

  // Reset player cleanly when switching employee
  useEffect(() => {
    setActiveCourseId(null);
    setActiveVideoId(null);
    setIsPlaying(false);
    setAssessmentCourseId(null);
  }, [record.employeeId]);

  const activeCourse = useMemo(
    () => trainings.find((t) => t.id === activeCourseId) || null,
    [trainings, activeCourseId]
  );

  const activeCourseStats = useMemo(
    () => (activeCourse ? computeTrainingCourseStats(activeCourse) : null),
    [activeCourse]
  );

  const activeVideoIndex = useMemo(() => {
    if (!activeCourseStats || !activeVideoId) return 0;
    const idx = activeCourseStats.videos.findIndex((v) => v.id === activeVideoId);
    return idx >= 0 ? idx : 0;
  }, [activeCourseStats, activeVideoId]);

  const activeVideo: ProbationTrainingVideo | null = useMemo(() => {
    if (!activeCourseStats || activeCourseStats.videos.length === 0) return null;
    return activeCourseStats.videos[activeVideoIndex] || activeCourseStats.videos[0];
  }, [activeCourseStats, activeVideoIndex]);

  // Sync local scrubber & notes when switching active video (NEVER auto-completes on open)
  useEffect(() => {
    setIsPlaying(false);
    if (activeVideo) {
      setLocalTimeSec(activeVideo.watchProgressSeconds || 0);
      setNotesDraft(activeVideo.notes || '');
    } else {
      setLocalTimeSec(0);
      setNotesDraft('');
    }
  }, [activeCourseId, activeVideo?.id]);

  // Ref to persist latest progress during playback without side effects in state updaters
  const toastFiredForVideoRef = useRef<Record<string, boolean>>({});
  const playbackRef = useRef({
    localTimeSec,
    activeCourseId,
    video: activeVideo,
  });
  playbackRef.current = { localTimeSec, activeCourseId, video: activeVideo };

  // Playback Timer (1s ticks scaled by playbackSpeed)
  useEffect(() => {
    if (!isPlaying || !activeCourseId || !activeVideo) return;
    const videoId = activeVideo.id;
    const courseId = activeCourseId;

    const interval = window.setInterval(() => {
      const current = playbackRef.current;
      const vid = current.video;
      if (!vid || vid.id !== videoId) return;

      const duration = Math.max(1, vid.durationSeconds);
      const step = Math.round(playbackSpeed * 5); // Smooth progressive learning step
      const next = Math.min(duration, current.localTimeSec + step);
      const pct = Math.min(100, Math.round((next / duration) * 100));
      const reachedThreshold =
        pct >= 90 && !vid.isCompleted && !toastFiredForVideoRef.current[videoId];

      if (reachedThreshold) {
        toastFiredForVideoRef.current[videoId] = true;
      }

      playbackRef.current.localTimeSec = next;
      setLocalTimeSec(next);

      onUpdateVideoProgress(record.employeeId, courseId, videoId, {
        watchProgressSeconds: next,
        completionPercentage: Math.max(vid.completionPercentage, pct),
      });

      if (reachedThreshold) {
        onShowToast(
          'success',
          `"${vid.title}" reached ${pct}% watch completion and is now Completed.`,
          'Video Completed'
        );
      }

      if (next >= duration) {
        setIsPlaying(false);
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [isPlaying, playbackSpeed, activeCourseId, activeVideo?.id, record.employeeId, onUpdateVideoProgress, onShowToast]);

  const openCoursePlayer = (course: ProbationTrainingAssignment, preferredVideoId?: string) => {
    const stats = computeTrainingCourseStats(course);
    const targetVideo =
      (preferredVideoId && stats.videos.find((v) => v.id === preferredVideoId)) ||
      stats.videos.find((v) => !v.isCompleted) ||
      stats.videos[0];
    setActiveCourseId(course.id);
    setActiveVideoId(targetVideo?.id || null);
    setIsPlaying(false);
  };

  const handleSeek = (nextSec: number) => {
    if (!activeCourseId || !activeVideo) return;
    const clamped = Math.max(0, Math.min(activeVideo.durationSeconds, nextSec));
    setLocalTimeSec(clamped);
    const pct = Math.min(100, Math.round((clamped / Math.max(1, activeVideo.durationSeconds)) * 100));
    const wasCompleted = activeVideo.isCompleted;

    onUpdateVideoProgress(record.employeeId, activeCourseId, activeVideo.id, {
      watchProgressSeconds: clamped,
      completionPercentage: Math.max(activeVideo.completionPercentage, pct),
    });

    if (!wasCompleted && pct >= 90) {
      onShowToast(
        'success',
        `"${activeVideo.title}" watched ${pct}% — Video Completed.`,
        'Video Completed'
      );
    }
  };

  const handleToggleMarkComplete = () => {
    if (!activeCourseId || !activeVideo || isLockedFinal) return;
    const currentPct = Math.max(
      activeVideo.completionPercentage,
      Math.round((localTimeSec / Math.max(1, activeVideo.durationSeconds)) * 100)
    );
    if (!activeVideo.isCompleted && currentPct < 90) {
      onShowToast(
        'warning',
        `Watch at least 90% of the video to mark it complete (currently ${currentPct}%).`,
        'Completion Threshold'
      );
      return;
    }
    onUpdateVideoProgress(record.employeeId, activeCourseId, activeVideo.id, {
      markComplete: !activeVideo.isCompleted,
      watchProgressSeconds: localTimeSec,
      completionPercentage: currentPct,
    });
  };

  const handleSaveNotes = () => {
    if (!activeCourseId || !activeVideo) return;
    onUpdateVideoProgress(record.employeeId, activeCourseId, activeVideo.id, {
      notes: notesDraft,
    });
    onShowToast('success', 'Video learning notes saved.', 'Notes Saved');
  };

  const handleSelectLmsCourseTemplate = (courseId: string) => {
    const course = lmsCourses.find((c) => c.id === courseId);
    if (!course) {
      setAssignForm((p) => ({ ...p, courseId: '' }));
      return;
    }
    const typeMap: Record<string, ProbationTrainingAssignment['trainingType']> = {
      Safety: 'Safety',
      Metrology: 'Technical & Lab',
      Statutory: 'Company Policy',
      'Field Operations': 'Department Process',
      'Technical Lab': 'Technical & Lab',
      Operations: 'Department Process',
    };
    setAssignForm((p) => ({
      ...p,
      courseId: course.id,
      trainingName: course.title,
      category: course.category,
      trainer: course.trainerName,
      trainingType: typeMap[course.category] || 'Technical & Lab',
      required: course.isMandatory,
      courseMaterials: course.description,
      assessmentTitle: `${course.code} Competency Assessment`,
    }));
  };

  const handleAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isManagerOrHR) return;
    if (!assignForm.trainingName.trim()) {
      onShowToast('error', 'Please enter a course name.', 'Course Name Required');
      return;
    }
    const validCustom = customVideos.filter((v) => v.title.trim());
    const assignId = `VID-${Date.now()}`;
    const totalMinutes = validCustom.reduce((s, v) => s + Math.max(1, v.minutes), 0);

    const preparedVideos: ProbationTrainingVideo[] = validCustom.map((v, i) => ({
      id: `${assignId}-${i + 1}`,
      title: v.title.trim(),
      durationSeconds: Math.max(60, v.minutes * 60),
      durationLabel: `${Math.max(1, v.minutes)} min`,
      description: `${assignForm.trainingName.trim()} — Lesson ${i + 1}`,
      watchProgressSeconds: 0,
      completionPercentage: 0,
      isCompleted: false,
    }));

    onAssignCourse(record.employeeId, {
      courseId: assignForm.courseId || undefined,
      trainingName: assignForm.trainingName.trim(),
      category: assignForm.category.trim() || 'General',
      trainer: assignForm.trainer.trim() || defaultTrainerName,
      trainingType: assignForm.trainingType,
      startDate: assignForm.startDate,
      dueDate: assignForm.dueDate,
      duration: `${totalMinutes || 30} min`,
      deliveryMode: assignForm.deliveryMode,
      required: assignForm.required,
      courseMaterials: assignForm.courseMaterials,
      assessmentTitle: assignForm.assessmentTitle,
      passingScore: assignForm.passingScore,
      progressPercentage: 0,
      status: 'Not Started',
      videos: preparedVideos.length > 0 ? preparedVideos : undefined,
    });

    setShowAssignModal(false);
    setAssignForm((p) => ({ ...p, courseId: '', trainingName: '' }));
  };

  const assessmentCourse = useMemo(
    () => trainings.find((t) => t.id === assessmentCourseId) || null,
    [trainings, assessmentCourseId]
  );

  const assessmentQuestions = useMemo(
    () => (assessmentCourse ? getQuizForTraining(assessmentCourse) : []),
    [assessmentCourse]
  );

  const handleSubmitQuiz = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assessmentCourse) return;
    if (Object.keys(quizAnswers).length < assessmentQuestions.length) {
      onShowToast('warning', 'Please answer all assessment questions before submitting.', 'Incomplete Quiz');
      return;
    }
    const correctCount = assessmentQuestions.reduce(
      (sum, q, idx) => (quizAnswers[idx] === q.correctIndex ? sum + 1 : sum),
      0
    );
    const computedScore = Math.round((correctCount / assessmentQuestions.length) * 100);
    onUpdateTrainingProgress(record.employeeId, assessmentCourse.id, {
      score: computedScore,
    });
    setAssessmentCourseId(null);
    setQuizAnswers({});
  };

  // =========================================================================
  // VIEW 1: LMS VIDEO PLAYER (WHEN A COURSE/VIDEO IS OPENED)
  // =========================================================================
  if (activeCourse && activeCourseStats && activeVideo) {
    const livePct = Math.max(
      activeVideo.completionPercentage,
      Math.round((localTimeSec / Math.max(1, activeVideo.durationSeconds)) * 100)
    );
    const scrubRatio = Math.min(
      100,
      Math.round((localTimeSec / Math.max(1, activeVideo.durationSeconds)) * 100)
    );
    const hasPrev = activeVideoIndex > 0;
    const hasNext = activeVideoIndex < activeCourseStats.videos.length - 1;

    return (
      <div className="space-y-4 text-xs">
        {/* Top Back Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setActiveCourseId(null);
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to LMS Courses
            </button>
            <div>
              <div className="font-semibold text-sm text-slate-900 dark:text-white">
                {activeCourse.trainingName}
              </div>
              <div className="text-[11px] text-slate-500">
                {activeCourseStats.completedVideos} / {activeCourseStats.totalVideos} Videos Completed ·{' '}
                <strong className="font-mono">{activeCourseStats.courseProgress}%</strong>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start">
            <span
              className={`inline-flex px-2.5 py-1 rounded-md text-[11px] font-medium ${getTrainingBadgeClasses(
                activeCourse.status
              )}`}
            >
              {activeCourse.status}
            </span>
            {isStageCompleted && onProceedToNextStage && (
              <button
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setActiveCourseId(null);
                  onProceedToNextStage();
                }}
                className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium inline-flex items-center gap-1 whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {nextStageLabel || 'Continue to Attendance Evaluation'}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* LEFT: VIDEO PLAYER + CONTROLS + NOTES */}
          <div className="lg:col-span-2 space-y-4">
            {/* Theater Player Frame */}
            <div className="rounded-xl overflow-hidden bg-slate-950 border border-slate-800 text-white">
              {/* Video Viewport */}
              <div className="relative aspect-video flex flex-col justify-between p-5 bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-2.5 py-1 rounded bg-white/10 text-[11px] font-medium text-slate-200">
                    Lesson {activeVideoIndex + 1} of {activeCourseStats.videos.length} ·{' '}
                    {activeCourse.category}
                  </span>
                  <span className="px-2.5 py-1 rounded bg-white/10 font-mono text-[11px] text-slate-200 tabular-nums">
                    {activeVideo.isCompleted ? 'Completed ✓' : `Watched ${livePct}%`}
                  </span>
                </div>

                {/* Central Interactive Lesson Screen */}
                <div className="my-auto text-center max-w-lg mx-auto space-y-3 py-4">
                  <button
                    type="button"
                    onClick={() => setIsPlaying((p) => !p)}
                    aria-label={isPlaying ? 'Pause Video' : 'Play Video'}
                    className="w-14 h-14 rounded-full bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center mx-auto shadow-lg transition-transform hover:scale-105"
                  >
                    {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 ml-0.5" />}
                  </button>
                  <h4 className="text-base font-semibold text-white">{activeVideo.title}</h4>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {activeVideo.description ||
                      'Follow instructor demonstration, safety guidelines, and operational standards.'}
                  </p>
                  {localTimeSec > 0 && !isPlaying && localTimeSec < activeVideo.durationSeconds && (
                    <div className="text-[11px] text-blue-300 font-mono">
                      Last position saved at {formatDurationSeconds(localTimeSec)}
                    </div>
                  )}
                </div>

                {/* Bottom Player Control Overlay */}
                <div className="space-y-2">
                  {/* Interactive Timeline Scrubber with 90% threshold marker */}
                  <div className="relative pt-1">
                    <input
                      type="range"
                      aria-label="Video Seek Bar"
                      min={0}
                      max={activeVideo.durationSeconds}
                      value={localTimeSec}
                      onChange={(e) => handleSeek(Number(e.target.value))}
                      className="w-full accent-blue-500 cursor-pointer h-1.5"
                    />
                    <div
                      title="90% Completion Threshold"
                      style={{ left: '90%' }}
                      className="absolute top-0 w-0.5 h-3.5 bg-emerald-400 pointer-events-none"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsPlaying((p) => !p)}
                        className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/20 font-medium inline-flex items-center gap-1"
                      >
                        {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                        {isPlaying ? 'Pause' : localTimeSec > 0 ? 'Continue' : 'Play'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSeek(localTimeSec - 15)}
                        className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 font-mono"
                      >
                        -15s
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSeek(localTimeSec + 30)}
                        className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 font-mono inline-flex items-center gap-1"
                      >
                        +30s
                        <FastForward className="w-3 h-3" />
                      </button>
                      <span className="font-mono text-slate-300 tabular-nums ml-1">
                        {formatDurationSeconds(localTimeSec)} /{' '}
                        {formatDurationSeconds(activeVideo.durationSeconds)}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      {([1, 1.5, 2] as const).map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => setPlaybackSpeed(spd)}
                          className={`px-2 py-0.5 rounded font-mono ${
                            playbackSpeed === spd
                              ? 'bg-blue-600 text-white'
                              : 'bg-white/10 text-slate-300 hover:bg-white/20'
                          }`}
                        >
                          {spd}x
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Below Video: Details, Progress Bar, Prev/Continue/Next, Mark Complete */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {activeVideo.title}
                  </div>
                  <div className="text-slate-500 mt-0.5">
                    {activeCourse.trainingName} · Trainer: {activeCourse.trainer} · Duration:{' '}
                    <span className="font-mono tabular-nums">
                      {formatDurationSeconds(activeVideo.durationSeconds)}
                    </span>
                  </div>
                </div>
                <span className="font-mono font-semibold text-blue-600 dark:text-blue-400 tabular-nums">
                  {livePct}% watched
                </span>
              </div>

              {/* Watch Progress Bar */}
              <div className="space-y-1">
                <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      activeVideo.isCompleted ? 'bg-emerald-500' : 'bg-blue-600'
                    }`}
                    style={{ width: `${Math.max(livePct, scrubRatio)}%` }}
                  />
                </div>
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>Completion requires ≥ 90% watched</span>
                  <span className="font-mono tabular-nums">{livePct}%</span>
                </div>
              </div>

              {/* Navigation & Mark Complete */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!hasPrev}
                    onClick={() =>
                      hasPrev && setActiveVideoId(activeCourseStats.videos[activeVideoIndex - 1].id)
                    }
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium inline-flex items-center gap-1"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsPlaying((p) => !p)}
                    className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium inline-flex items-center gap-1.5"
                  >
                    {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {isPlaying ? 'Pause' : localTimeSec > 0 ? 'Continue' : 'Play'}
                  </button>
                  <button
                    type="button"
                    disabled={!hasNext}
                    onClick={() =>
                      hasNext && setActiveVideoId(activeCourseStats.videos[activeVideoIndex + 1].id)
                    }
                    className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium inline-flex items-center gap-1"
                  >
                    Next
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {!isLockedFinal && (
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none font-medium text-slate-700 dark:text-slate-200">
                    <input
                      type="checkbox"
                      checked={activeVideo.isCompleted}
                      onChange={handleToggleMarkComplete}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Mark video complete</span>
                  </label>
                )}
              </div>

              {/* Learning Notes */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5 text-slate-400" />
                    Notes
                  </label>
                  <button
                    type="button"
                    onClick={handleSaveNotes}
                    className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
                  >
                    Save Notes
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="Write key takeaways or questions for this video..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
            </div>
          </div>

          {/* RIGHT: COURSE VIDEO PLAYLIST & ASSESSMENT */}
          <div className="space-y-4">
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Course Videos
                </span>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {activeCourseStats.completedVideos}/{activeCourseStats.totalVideos} ·{' '}
                  {activeCourseStats.courseProgress}%
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeCourseStats.videos.map((vid, idx) => {
                  const isCurrent = vid.id === activeVideo.id;
                  return (
                    <button
                      key={vid.id}
                      type="button"
                      onClick={() => setActiveVideoId(vid.id)}
                      className={`w-full text-left px-4 py-3 flex items-start justify-between gap-3 transition-colors ${
                        isCurrent
                          ? 'bg-blue-50/70 dark:bg-blue-950/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-800/30'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="mt-0.5 shrink-0">
                          {vid.isCompleted ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          ) : vid.completionPercentage > 0 ? (
                            <Play className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                          ) : (
                            <Circle className="w-4 h-4 text-slate-300 dark:text-slate-600" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 dark:text-white truncate">
                            {idx + 1}. {vid.title}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                            {vid.durationLabel}
                            {vid.completedAt ? ` · Done ${vid.completedAt}` : ''}
                          </div>
                        </div>
                      </div>

                      <span className="font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
                        {vid.completionPercentage}%
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Assessment Box */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900 dark:text-white">
                  Course Assessment
                </span>
                {typeof activeCourse.score === 'number' && (
                  <span
                    className={`px-2 py-0.5 rounded font-mono font-semibold text-[11px] ${
                      activeCourse.score >= activeCourse.passingScore
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                    }`}
                  >
                    {activeCourse.score}%
                  </span>
                )}
              </div>
              <div className="text-slate-500">
                {activeCourse.assessmentTitle} (Pass ≥ {activeCourse.passingScore}%)
              </div>
              {!isLockedFinal && (
                <button
                  type="button"
                  onClick={() => {
                    setAssessmentCourseId(activeCourse.id);
                    setQuizAnswers({});
                    setHrScoreOverride(activeCourse.score ?? 85);
                  }}
                  className="w-full py-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-medium"
                >
                  {typeof activeCourse.score === 'number' ? 'Retake Assessment' : 'Take Assessment'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: LMS COURSES DIRECTORY (DEFAULT INSIDE LMS TRAINING TAB)
  // =========================================================================
  return (
    <div className="space-y-5 text-xs">
      {/* LMS Summary Header & Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          <GraduationCap className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            LMS Training
          </h3>
          <span
            className={`inline-flex px-2 py-0.5 rounded text-[11px] font-semibold border ${
              lmsStageStatus === 'Completed'
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                : lmsStageStatus === 'Overdue'
                ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                : lmsStageStatus === 'In Progress'
                ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            {lmsStageStatus}
          </span>
          {(record.lmsCompletedAt || isStageCompleted) && (
            <span className="text-[11px] text-slate-500 font-mono tabular-nums">
              {record.lmsCompletedAt ? `Completed ${record.lmsCompletedAt}` : ''}
              {record.lmsCompletedBy ? ` · ${record.lmsCompletedBy}` : ''}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isManagerOrHR && !isLockedFinal && (
            <button
              type="button"
              onClick={() => setShowAssignModal(true)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Assign Course
            </button>
          )}
          {!isLockedFinal && !(isStageCompleted || record.lmsCompleted) && onCompleteLmsAndContinue && (
            <button
              type="button"
              onClick={onCompleteLmsAndContinue}
              disabled={!areRequiredCoursesDone}
              className={`px-3.5 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                areRequiredCoursesDone
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Complete LMS & Continue
            </button>
          )}
          {(isStageCompleted || record.lmsCompleted) && onProceedToNextStage && (
            <button
              type="button"
              onClick={onProceedToNextStage}
              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold whitespace-nowrap"
            >
              {nextStageLabel || 'Continue to Attendance Evaluation'}
            </button>
          )}
        </div>
      </div>

      {/* Compact Label -> Value LMS Metrics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30">
          <div className="text-[11px] text-slate-500">Required Courses</div>
          <div className="font-mono font-semibold text-sm text-slate-900 dark:text-white tabular-nums mt-0.5">
            {lmsSummary.requiredCourses}
          </div>
        </div>
        <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30">
          <div className="text-[11px] text-slate-500">Assigned Courses</div>
          <div className="font-mono font-semibold text-sm text-slate-900 dark:text-white tabular-nums mt-0.5">
            {lmsSummary.totalCourses}
          </div>
        </div>
        <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30">
          <div className="text-[11px] text-slate-500">Completed Courses</div>
          <div className="font-mono font-semibold text-sm text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
            {lmsSummary.completedCourses}
          </div>
        </div>
        <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30">
          <div className="text-[11px] text-slate-500">Pending Courses</div>
          <div className="font-mono font-semibold text-sm text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
            {pendingCoursesCount}
          </div>
        </div>
        <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30">
          <div className="text-[11px] text-slate-500">Progress</div>
          <div className="font-mono font-semibold text-sm text-blue-600 dark:text-blue-400 tabular-nums mt-0.5">
            {record.lmsCompleted ? '100%' : `${lmsSummary.overallCompletionPct}%`}
          </div>
        </div>
        <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30">
          <div className="text-[11px] text-slate-500">Due Date</div>
          <div className="font-mono font-semibold text-xs text-slate-900 dark:text-white tabular-nums mt-1">
            {nearestDueDate}
          </div>
        </div>
        <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30">
          <div className="text-[11px] text-slate-500">Training Status</div>
          <div className="font-semibold text-xs text-slate-900 dark:text-white mt-1">
            {lmsStageStatus}
          </div>
        </div>
      </div>

      {/* Course Cards */}
      {trainings.length === 0 ? (
        <div className="p-8 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-slate-500">
          No LMS training courses assigned yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {trainings.map((tr) => {
            const stats = computeTrainingCourseStats(tr);
            const isOverdue =
              tr.status !== 'Completed' &&
              tr.status !== 'Failed' &&
              tr.dueDate &&
              tr.dueDate < todayStr;
            const effectiveStatus: ProbationTrainingStatus = isOverdue ? 'Overdue' : tr.status;

            return (
              <div
                key={tr.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col justify-between"
              >
                {/* Video Thumbnail Header */}
                <button
                  type="button"
                  onClick={() => openCoursePlayer(tr)}
                  className="group relative h-28 w-full bg-slate-900 text-left p-4 flex flex-col justify-between overflow-hidden"
                >
                  <div className="flex items-center justify-between gap-2 z-10">
                    <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-medium text-slate-200">
                      {tr.category}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-medium ${
                        tr.required !== false
                          ? 'bg-amber-500/20 text-amber-200'
                          : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {tr.required !== false ? 'Required' : 'Optional'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 z-10">
                    <div className="flex items-center gap-2.5">
                      <span className="w-9 h-9 rounded-full bg-blue-600 group-hover:bg-blue-500 text-white flex items-center justify-center shrink-0 transition-colors">
                        <Play className="w-4 h-4 ml-0.5" />
                      </span>
                      <div>
                        <div className="text-white font-semibold text-sm line-clamp-1">
                          {tr.trainingName}
                        </div>
                        <div className="text-[11px] text-slate-300 font-mono tabular-nums">
                          {stats.totalVideos} Videos · {stats.totalDurationLabel}
                        </div>
                      </div>
                    </div>
                  </div>
                </button>

                {/* Course Metadata + Multi-Video List + Actions */}
                <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                      <span className="inline-flex items-center gap-1">
                        <User className="w-3 h-3" />
                        {tr.trainer}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Calendar className="w-3 h-3" />
                        Due {tr.dueDate}
                      </span>
                    </div>

                    {/* Course Progress Bar */}
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-600 dark:text-slate-300 font-medium tabular-nums">
                          {stats.completedVideos} / {stats.totalVideos} Videos Completed
                        </span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                          {stats.courseProgress}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            effectiveStatus === 'Completed'
                              ? 'bg-emerald-500'
                              : effectiveStatus === 'Overdue'
                              ? 'bg-amber-500'
                              : effectiveStatus === 'Failed'
                              ? 'bg-rose-500'
                              : 'bg-blue-600'
                          }`}
                          style={{ width: `${stats.courseProgress}%` }}
                        />
                      </div>
                    </div>

                    {/* Multi-Video Preview List */}
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-100 dark:border-slate-800 rounded-lg">
                      {stats.videos.map((vid, idx) => (
                        <button
                          key={vid.id}
                          type="button"
                          onClick={() => openCoursePlayer(tr, vid.id)}
                          className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/40 text-left"
                        >
                          <span className="flex items-center gap-1.5 min-w-0 text-[11px] text-slate-700 dark:text-slate-300">
                            {vid.isCompleted ? (
                              <Check className="w-3 h-3 text-emerald-600 shrink-0" />
                            ) : vid.completionPercentage > 0 ? (
                              <Play className="w-3 h-3 text-blue-600 shrink-0" />
                            ) : (
                              <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                            )}
                            <span className="truncate">
                              {idx + 1}. {vid.title}
                            </span>
                          </span>
                          <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                            {vid.completionPercentage}%
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded text-[11px] font-medium ${getTrainingBadgeClasses(
                          effectiveStatus
                        )}`}
                      >
                        {effectiveStatus}
                      </span>
                      {typeof tr.score === 'number' && (
                        <span className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                          {tr.score}%
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {!isLockedFinal && (
                        <button
                          type="button"
                          onClick={() => {
                            setAssessmentCourseId(tr.id);
                            setQuizAnswers({});
                            setHrScoreOverride(tr.score ?? 85);
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium"
                        >
                          Quiz
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openCoursePlayer(tr)}
                        className={`px-3 py-1.5 rounded-lg font-medium inline-flex items-center gap-1 ${
                          effectiveStatus === 'Completed'
                            ? 'border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                            : 'bg-blue-600 hover:bg-blue-500 text-white'
                        }`}
                      >
                        <Play className="w-3 h-3" />
                        {effectiveStatus === 'Completed'
                          ? 'Review'
                          : stats.courseProgress > 0
                          ? 'Continue Watching'
                          : 'Start Watching'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: ASSIGN LMS COURSE (HR / MANAGER ONLY)                        */}
      {/* =================================================================== */}
      {showAssignModal && isManagerOrHR && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <form
            onSubmit={handleAssignSubmit}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-xl text-xs"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                Assign LMS Course — {record.employeeName}
              </h4>
              <button
                type="button"
                onClick={() => setShowAssignModal(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                    Course Catalog
                  </label>
                  <select
                    value={assignForm.courseId}
                    onChange={(e) => handleSelectLmsCourseTemplate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="">-- Custom Course --</option>
                    {lmsCourses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code}: {c.title}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                    Course Name *
                  </label>
                  <input
                    type="text"
                    value={assignForm.trainingName}
                    onChange={(e) =>
                      setAssignForm((p) => ({ ...p, trainingName: e.target.value }))
                    }
                    placeholder="e.g., High-Voltage Lab Safety"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>

                <div>
                  <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                    Category
                  </label>
                  <input
                    type="text"
                    value={assignForm.category}
                    onChange={(e) =>
                      setAssignForm((p) => ({ ...p, category: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>

                <div>
                  <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                    Assigned Employee / Assigned By
                  </label>
                  <div className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                    {record.employeeName} · By: {actorDisplayName}
                  </div>
                </div>

                <div>
                  <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={assignForm.startDate}
                    onChange={(e) =>
                      setAssignForm((p) => ({ ...p, startDate: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                  />
                </div>

                <div>
                  <label className="font-medium text-slate-700 dark:text-slate-300 block mb-1">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={assignForm.dueDate}
                    onChange={(e) =>
                      setAssignForm((p) => ({ ...p, dueDate: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                  />
                </div>
              </div>

              <div className="flex items-center gap-4">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Requirement:
                </span>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    checked={assignForm.required}
                    onChange={() => setAssignForm((p) => ({ ...p, required: true }))}
                  />
                  <span>Required</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="radio"
                    checked={!assignForm.required}
                    onChange={() => setAssignForm((p) => ({ ...p, required: false }))}
                  />
                  <span>Optional</span>
                </label>
              </div>

              {/* Video Playlist Builder */}
              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <Video className="w-3.5 h-3.5 text-blue-600" />
                    Course Videos
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCustomVideos((prev) => [
                        ...prev,
                        { title: `Module ${prev.length + 1}`, minutes: 15 },
                      ])
                    }
                    className="text-blue-600 dark:text-blue-400 font-medium hover:underline inline-flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" />
                    Add Video
                  </button>
                </div>

                <div className="space-y-2">
                  {customVideos.map((vid, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={vid.title}
                        onChange={(e) =>
                          setCustomVideos((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, title: e.target.value } : item
                            )
                          )
                        }
                        placeholder="Video title"
                        className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                      <input
                        type="number"
                        min={1}
                        max={180}
                        value={vid.minutes}
                        onChange={(e) =>
                          setCustomVideos((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, minutes: Number(e.target.value) } : item
                            )
                          )
                        }
                        className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                      />
                      <span className="text-slate-400">min</span>
                      {customVideos.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setCustomVideos((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-1.5 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowAssignModal(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium"
              >
                Assign Course
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: COURSE COMPETENCY ASSESSMENT                                 */}
      {/* =================================================================== */}
      {assessmentCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <form
            onSubmit={handleSubmitQuiz}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-xl text-xs"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {assessmentCourse.assessmentTitle}
                </h4>
                <div className="text-[11px] text-slate-500">
                  {assessmentCourse.trainingName} · Passing Score: {assessmentCourse.passingScore}%
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAssessmentCourseId(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {assessmentQuestions.map((q, qIdx) => (
                <div key={qIdx} className="space-y-2">
                  <div className="font-medium text-slate-900 dark:text-white">
                    {qIdx + 1}. {q.prompt}
                  </div>
                  <div className="space-y-1.5">
                    {q.options.map((opt, oIdx) => (
                      <label
                        key={oIdx}
                        className={`flex items-start gap-2 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                          quizAnswers[qIdx] === oIdx
                            ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`quiz-q-${qIdx}`}
                          checked={quizAnswers[qIdx] === oIdx}
                          onChange={() =>
                            setQuizAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))
                          }
                          className="mt-0.5"
                        />
                        <span className="text-slate-700 dark:text-slate-200">{opt}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}

              {isManagerOrHR && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                  <span className="text-slate-500">Or record practical score directly:</span>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={hrScoreOverride}
                      onChange={(e) => setHrScoreOverride(Number(e.target.value))}
                      className="w-16 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateTrainingProgress(record.employeeId, assessmentCourse.id, {
                          score: hrScoreOverride,
                        });
                        setAssessmentCourseId(null);
                      }}
                      className="px-3 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-medium"
                    >
                      Save Score
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setAssessmentCourseId(null)}
                className="px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium"
              >
                Submit Assessment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
