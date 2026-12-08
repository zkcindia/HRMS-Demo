import React, { useState } from 'react';
import {
  GraduationCap,
  PlayCircle,
  FileText,
  HelpCircle,
  CheckCircle2,
  Lock,
  ChevronRight,
  ArrowLeft,
  Clock,
  Award,
  Video,
  Eye,
  Check,
  AlertCircle,
  Download,
  BookOpen,
  Send,
  Upload,
} from 'lucide-react';
import { LearningProgram, ProgramStage, LearningContentItem } from '../../types/hrms';
import { CertificateViewerModal } from './CertificateViewerModal';

interface ProgramLearningPlayerModalProps {
  isOpen: boolean;
  onClose: () => void;
  program: LearningProgram;
  onProgramCompleted?: () => void;
}

export const ProgramLearningPlayerModal: React.FC<ProgramLearningPlayerModalProps> = ({
  isOpen,
  onClose,
  program,
  onProgramCompleted,
}) => {
  const [activeStageId, setActiveStageId] = useState<string>(program.stages[0]?.id || '');
  const [activeContentId, setActiveContentId] = useState<string>(
    program.stages[0]?.contents[0]?.id || ''
  );

  // Completion state map
  const [completedContentIds, setCompletedContentIds] = useState<string[]>(['cnt-101']);

  // Document read / acknowledgement state
  const [isDocumentAcknowledged, setIsDocumentAcknowledged] = useState(false);

  // Practical evidence state
  const [evidenceUploaded, setEvidenceUploaded] = useState(false);

  // Quiz state
  const [quizScore, setQuizScore] = useState<number | null>(null);

  // Certificate Modal State
  const [isCertificateOpen, setIsCertificateOpen] = useState(false);

  if (!isOpen) return null;

  const activeStage = program.stages.find((s) => s.id === activeStageId) || program.stages[0];
  const activeContent =
    activeStage?.contents.find((c) => c.id === activeContentId) || activeStage?.contents[0];

  const totalContents = program.stages.reduce((acc, s) => acc + s.contents.length, 0);
  const completedCount = completedContentIds.length;
  const progressPct = Math.round((completedCount / (totalContents || 1)) * 100);

  const markCurrentContentComplete = () => {
    if (activeContent && !completedContentIds.includes(activeContent.id)) {
      setCompletedContentIds((prev) => [...prev, activeContent.id]);
    }
  };

  const handleNextLesson = () => {
    markCurrentContentComplete();

    // Find next content in current stage
    const currStageContents = activeStage.contents;
    const currIdx = currStageContents.findIndex((c) => c.id === activeContent?.id);

    if (currIdx >= 0 && currIdx < currStageContents.length - 1) {
      setActiveContentId(currStageContents[currIdx + 1].id);
    } else {
      // Find next stage
      const stageIdx = program.stages.findIndex((s) => s.id === activeStage.id);
      if (stageIdx >= 0 && stageIdx < program.stages.length - 1) {
        const nextStage = program.stages[stageIdx + 1];
        setActiveStageId(nextStage.id);
        if (nextStage.contents.length > 0) {
          setActiveContentId(nextStage.contents[0].id);
        }
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-6xl h-[94vh] shadow-2xl flex flex-col overflow-hidden text-slate-800 dark:text-slate-100">
        {/* Top Header */}
        <div className="p-4 px-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-950/40 shrink-0">
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] font-bold text-blue-600 bg-blue-50 dark:bg-blue-950 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-900">
                  {program.code}
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  {program.version} · {program.learningMode} Learning Engine
                </span>
              </div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white truncate max-w-xl">
                {program.name}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {/* Progress Pill */}
            <div className="hidden sm:flex items-center gap-3 bg-white dark:bg-slate-800 p-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
              <div className="font-mono">
                <span className="text-slate-400 text-[10px] block">Overall Progress</span>
                <strong className="text-blue-600 dark:text-blue-400 text-sm font-bold">
                  {progressPct}% Completed
                </strong>
              </div>
              <div className="w-24 bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                <div
                  className="bg-blue-600 h-full rounded-full transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {progressPct >= 80 && (
              <button
                onClick={() => setIsCertificateOpen(true)}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center gap-2 shadow-md transition-all animate-pulse"
              >
                <Award className="w-4 h-4" />
                View Certificate
              </button>
            )}
          </div>
        </div>

        {/* 3-Column Player Layout */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden text-xs">
          {/* Left Sidebar: Program Syllabus & Stages */}
          <div className="w-full md:w-80 border-r border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/60 overflow-y-auto p-4 space-y-4 shrink-0">
            <div className="font-bold text-slate-900 dark:text-white uppercase tracking-wider text-[11px] pb-2 border-b border-slate-200 dark:border-slate-800">
              Program Contents ({program.stages.length} Stages)
            </div>

            <div className="space-y-3">
              {program.stages.map((stg) => {
                const isCurrentStage = stg.id === activeStageId;
                const stageCompleted = stg.contents.every((c) =>
                  completedContentIds.includes(c.id)
                );

                return (
                  <div
                    key={stg.id}
                    className={`rounded-2xl border transition-all overflow-hidden ${
                      isCurrentStage
                        ? 'border-blue-500/80 bg-white dark:bg-slate-900 shadow-md ring-1 ring-blue-500/20'
                        : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/30'
                    }`}
                  >
                    <div
                      onClick={() => {
                        setActiveStageId(stg.id);
                        if (stg.contents.length > 0) {
                          setActiveContentId(stg.contents[0].id);
                        }
                      }}
                      className="p-3 cursor-pointer flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2">
                        {stageCompleted ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                        ) : (
                          <div
                            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center text-[9px] font-mono ${
                              isCurrentStage
                                ? 'border-blue-600 text-blue-600 font-bold'
                                : 'border-slate-400 text-slate-500'
                            }`}
                          >
                            {stg.order}
                          </div>
                        )}
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white truncate max-w-[180px]">
                            {stg.title}
                          </div>
                          <span className="text-[10px] font-mono text-slate-400">
                            {stg.timelineLabel} · {stg.contents.length} items
                          </span>
                        </div>
                      </div>
                      <ChevronRight
                        className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                          isCurrentStage ? 'rotate-90' : ''
                        }`}
                      />
                    </div>

                    {/* Stage Content Sub-Items */}
                    {isCurrentStage && (
                      <div className="p-2 pt-0 space-y-1 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30">
                        {stg.contents.map((item) => {
                          const isSelected = item.id === activeContentId;
                          const isDone = completedContentIds.includes(item.id);

                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setActiveContentId(item.id)}
                              className={`w-full p-2 rounded-xl text-left flex items-center justify-between transition-colors ${
                                isSelected
                                  ? 'bg-blue-600 text-white font-bold shadow-xs'
                                  : 'hover:bg-slate-200/60 dark:hover:bg-slate-700/60 text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              <div className="flex items-center gap-2 truncate">
                                {item.contentType === 'video' && <Video className="w-3.5 h-3.5 shrink-0" />}
                                {item.contentType === 'document' && <FileText className="w-3.5 h-3.5 shrink-0" />}
                                {item.contentType === 'quiz' && <HelpCircle className="w-3.5 h-3.5 shrink-0" />}
                                {item.contentType === 'practical' && <Award className="w-3.5 h-3.5 shrink-0" />}
                                {item.contentType === 'assessment' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                                <span className="truncate">{item.title}</span>
                              </div>
                              {isDone && (
                                <span
                                  className={`text-[9px] font-mono font-bold px-1.5 py-0.2 rounded shrink-0 ${
                                    isSelected ? 'bg-blue-800 text-white' : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-600'
                                  }`}
                                >
                                  ✓ DONE
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Center Main Stage: Active Lesson Player */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6 flex flex-col justify-between bg-white dark:bg-slate-900">
            {activeContent ? (
              <div className="space-y-6">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono text-[10px] font-bold text-blue-600 uppercase bg-blue-50 dark:bg-blue-950 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-900">
                      {activeContent.contentType.toUpperCase()} LESSON
                    </span>
                    <span className="text-slate-400 font-mono text-[11px]">
                      Stage: {activeStage.title}
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                    {activeContent.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {activeContent.description}
                  </p>
                </div>

                {/* Video Content Player */}
                {activeContent.contentType === 'video' && (
                  <div className="space-y-4">
                    <div className="w-full aspect-video rounded-2xl bg-slate-950 flex flex-col items-center justify-center text-white relative overflow-hidden shadow-2xl border border-slate-800">
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent pointer-events-none" />
                      <PlayCircle className="w-16 h-16 text-emerald-400 mb-2 drop-shadow cursor-pointer hover:scale-110 transition-transform" />
                      <span className="text-sm font-bold tracking-wide">
                        Click to Play: {activeContent.title}
                      </span>
                      <span className="text-xs text-slate-400 font-mono mt-1">
                        Duration: {activeContent.durationMinutes} mins · Minimum Watch: 90%
                      </span>

                      {/* Video Player Bottom Control Bar */}
                      <div className="absolute bottom-4 left-6 right-6 flex items-center justify-between text-xs text-slate-300 font-mono">
                        <span>04:15 / {activeContent.durationMinutes}:00</span>
                        <div className="flex-1 mx-4 bg-slate-700 h-1.5 rounded-full overflow-hidden">
                          <div className="bg-emerald-500 h-full w-[45%]" />
                        </div>
                        <span>1080p HD · Captions EN</span>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                      <span className="text-slate-600 dark:text-slate-400">
                        Lesson Watch Status: <strong>Verified 92% Watched</strong>
                      </span>
                      <button
                        onClick={markCurrentContentComplete}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                      >
                        Mark Video Complete
                      </button>
                    </div>
                  </div>
                )}

                {/* Document Viewer & Acknowledgement */}
                {activeContent.contentType === 'document' && (
                  <div className="space-y-4">
                    <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-4">
                      <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700">
                        <div className="flex items-center gap-2">
                          <BookOpen className="w-4 h-4 text-blue-600" />
                          <span className="font-bold text-slate-900 dark:text-white">
                            Embedded HRMS Document Viewer
                          </span>
                        </div>
                        <span className="text-slate-500 font-mono text-[11px]">
                          Minimum Reading Time: {activeContent.minReadingMinutes || 5} Minutes
                        </span>
                      </div>

                      <div className="h-64 overflow-y-auto p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 text-xs leading-relaxed space-y-3 font-serif">
                        <h4 className="font-sans font-bold text-sm text-slate-900 dark:text-white">
                          ZKC INDIA ENTERPRISE POLICY & STATUTORY NOTICE
                        </h4>
                        <p>
                          1. All employees must adhere to Indian statutory lab guidelines, ISO 17025 testing mandates, and company ethics as defined under corporate policy.
                        </p>
                        <p>
                          2. Confidential data, substation blueprints, customer single-line diagrams (SLD), and testing methodologies are proprietary to ZKC INDIA.
                        </p>
                        <p>
                          3. Mandatory punch regulations require clock-in via Web, Mobile Geofence, or Front Desk Kiosk terminals before shift start.
                        </p>
                        <p>
                          4. Field movements must be accompanied by an authorized Staff Movement Gate Pass with an attached HTML5 digital signature.
                        </p>
                      </div>

                      {/* Acknowledgement Checkbox */}
                      <div className="pt-2 flex items-center gap-2">
                        <input
                          type="checkbox"
                          id="docAck"
                          checked={isDocumentAcknowledged}
                          onChange={(e) => {
                            setIsDocumentAcknowledged(e.target.checked);
                            if (e.target.checked) markCurrentContentComplete();
                          }}
                          className="rounded text-blue-600 focus:ring-blue-500"
                        />
                        <label htmlFor="docAck" className="font-bold text-slate-800 dark:text-slate-200 cursor-pointer">
                          I have read, understood, and formally agree to all compliance terms in this document.
                        </label>
                      </div>
                    </div>
                  </div>
                )}

                {/* Quiz & Assessment Module */}
                {(activeContent.contentType === 'quiz' || activeContent.contentType === 'assessment') && (
                  <div className="space-y-4 p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700">
                      <div>
                        <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                          Evaluation Examination: {activeContent.title}
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          Passing Requirement: {activeContent.passingScore || 80}% · Multi-Choice Questions
                        </p>
                      </div>
                      <span className="font-mono text-emerald-600 font-bold">10 Questions</span>
                    </div>

                    <div className="space-y-3 font-sans">
                      <div className="p-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                        <div className="font-bold text-slate-800 dark:text-slate-200">
                          Q1. What is the minimum recommended approach boundary for 33kV switchyard testing without Category 4 PPE?
                        </div>
                        <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
                          <label className="flex items-center gap-2 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                            <input type="radio" name="q1" defaultChecked className="text-blue-600" />
                            <span>1.5 Meters (Arc Flash Boundary Restricted)</span>
                          </label>
                          <label className="flex items-center gap-2 p-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                            <input type="radio" name="q1" className="text-blue-600" />
                            <span>0.5 Meters</span>
                          </label>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <button
                        onClick={() => {
                          setQuizScore(90);
                          markCurrentContentComplete();
                        }}
                        className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold flex items-center gap-2 shadow-xs"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Submit Answers for Grading
                      </button>

                      {quizScore !== null && (
                        <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold font-mono">
                          <CheckCircle2 className="w-4 h-4" />
                          Graded Score: {quizScore}% (PASSED)
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Practical Assignment Evidence Upload */}
                {activeContent.contentType === 'practical' && (
                  <div className="space-y-4 p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700">
                      <div>
                        <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                          Field Assignment: {activeContent.title}
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          Assigned Evaluator: {activeStage.trainerAssigned || 'Lead Metrology Specialist'}
                        </p>
                      </div>
                      <span className="font-mono text-blue-600 font-bold">Evidence Required</span>
                    </div>

                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-700">
                      {activeContent.practicalTaskDetails ||
                        'Execute hands-on measurement on 66kV breaker, compile report, and upload evidence photo.'}
                    </p>

                    <div className="p-4 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white/50 dark:bg-slate-900/50 flex flex-col items-center justify-center text-center space-y-2">
                      <Upload className="w-8 h-8 text-slate-400" />
                      <div className="font-semibold text-slate-800 dark:text-slate-200">
                        Upload Practical Evidence (PDF, Test Logs or Photos)
                      </div>
                      <button
                        onClick={() => {
                          setEvidenceUploaded(true);
                          markCurrentContentComplete();
                        }}
                        className="px-4 py-1.5 rounded-lg bg-slate-800 dark:bg-slate-200 text-white dark:text-slate-900 font-bold text-xs shadow-xs"
                      >
                        {evidenceUploaded ? '✓ Evidence Uploaded (test_report_phase3.pdf)' : 'Simulate Evidence Upload'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-10 text-center text-slate-400">
                Select a stage and lesson content to begin learning.
              </div>
            )}

            {/* Bottom Lesson Navigation Bar */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <button
                onClick={markCurrentContentComplete}
                className="px-4 py-2 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 font-bold flex items-center gap-1.5 shadow-xs"
              >
                <Check className="w-4 h-4" />
                Mark Completed
              </button>

              <button
                onClick={handleNextLesson}
                className="px-6 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold flex items-center gap-2 shadow-md transition-colors"
              >
                <span>Next Lesson</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Official Certificate Modal */}
      <CertificateViewerModal
        isOpen={isCertificateOpen}
        onClose={() => setIsCertificateOpen(false)}
        program={program}
      />
    </div>
  );
};
