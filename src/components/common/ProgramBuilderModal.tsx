import React, { useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  MoveUp,
  MoveDown,
  GripVertical,
  CheckCircle2,
  Video,
  FileText,
  HelpCircle,
  Award,
  Upload,
  Calendar,
  Layers,
  ChevronDown,
  ChevronUp,
  Eye,
  Save,
  Send,
  Sliders,
  Settings,
  Link,
  Users,
  Compass,
} from 'lucide-react';
import {
  LearningProgram,
  ProgramStage,
  LearningContentItem,
  ProgramCertificationConfig,
} from '../../types/hrms';
import { useHRMS } from '../../context/HRMSContext';
import { ProgramLearningPlayerModal } from './ProgramLearningPlayerModal';

interface ProgramBuilderModalProps {
  isOpen: boolean;
  onClose: () => void;
  programToEdit?: LearningProgram | null;
  onSaved?: (program: LearningProgram) => void;
}

export const ProgramBuilderModal: React.FC<ProgramBuilderModalProps> = ({
  isOpen,
  onClose,
  programToEdit,
  onSaved,
}) => {
  const { createLearningProgram, updateLearningProgram, showToast, employees } = useHRMS();

  // Basic Program Details
  const [name, setName] = useState(
    programToEdit?.name || 'New Employee – Electrical Engineer Onboarding'
  );
  const [code, setCode] = useState(programToEdit?.code || 'ONB-ENG-001');
  const [description, setDescription] = useState(
    programToEdit?.description ||
      'Complete 30-day technical induction covering Pre-Joining, HR Induction, Lab Safety (ISO 17025), and field certification.'
  );
  const [programType, setProgramType] = useState<LearningProgram['programType']>(
    programToEdit?.programType || 'Employee Onboarding'
  );
  const [targetDepartment, setTargetDepartment] = useState(
    programToEdit?.targetDepartment || 'Electrical Engineering & Lab'
  );
  const [targetDesignation, setTargetDesignation] = useState(
    programToEdit?.targetDesignation || 'All'
  );
  const [targetBranch, setTargetBranch] = useState(programToEdit?.targetBranch || 'All');
  const [durationDays, setDurationDays] = useState(programToEdit?.durationDays || 30);
  const [startRule, setStartRule] = useState<LearningProgram['startRule']>(
    programToEdit?.startRule || 'Joining Date'
  );
  const [learningMode, setLearningMode] = useState<LearningProgram['learningMode']>(
    programToEdit?.learningMode || 'Sequential'
  );
  const [version, setVersion] = useState(programToEdit?.version || 'v2.1');
  const [status, setStatus] = useState<LearningProgram['status']>(
    programToEdit?.status || 'Published'
  );

  // Stages State
  const [stages, setStages] = useState<ProgramStage[]>(
    programToEdit?.stages || [
      {
        id: 'stg-1',
        order: 1,
        title: '01. Pre-Joining & Statutory KYC',
        stageType: 'Pre-Joining',
        timelineLabel: 'Day -7 to Day 0',
        mandatory: true,
        completionRule: 'All content completed',
        contents: [
          {
            id: 'cnt-1',
            title: 'Welcome to ZKC INDIA Corporate Video',
            contentType: 'video',
            description: 'Executive address, company vision, and Indian infrastructure history.',
            durationMinutes: 12,
            mandatory: true,
            minWatchPercentage: 90,
          },
          {
            id: 'cnt-2',
            title: 'Employee Code of Conduct & NDA Agreement',
            contentType: 'document',
            description: 'Statutory compliance and lab safety manual.',
            minReadingMinutes: 10,
            mandatory: true,
            acknowledgementRequired: true,
          },
        ],
      },
      {
        id: 'stg-2',
        order: 2,
        title: '02. Day 1 – HR Induction & IT Security',
        stageType: 'Induction',
        timelineLabel: 'Day 1',
        mandatory: true,
        completionRule: 'All content completed',
        contents: [
          {
            id: 'cnt-3',
            title: 'Employee Handbook & Statutory Benefits',
            contentType: 'document',
            description: 'Leaves, PF/ESI benefits and biometric punch rules.',
            minReadingMinutes: 15,
            mandatory: true,
            acknowledgementRequired: true,
          },
          {
            id: 'cnt-4',
            title: 'HR Induction Knowledge Quiz',
            contentType: 'quiz',
            description: '10 Multiple Choice questions on workplace rules.',
            passingScore: 80,
            questionsCount: 10,
            mandatory: true,
          },
        ],
      },
      {
        id: 'stg-3',
        order: 3,
        title: '03. Day 2 – High-Voltage Safety & ISO 17025',
        stageType: 'Safety',
        timelineLabel: 'Day 2 to Day 3',
        mandatory: true,
        completionRule: 'Minimum 80% score',
        trainerAssigned: 'Rajesh Sharma',
        contents: [
          {
            id: 'cnt-5',
            title: 'Substation Arc Flash & PPE Protocols',
            contentType: 'video',
            description: '33kV switchyard isolation and category 4 PPE suit.',
            durationMinutes: 30,
            mandatory: true,
            minWatchPercentage: 95,
          },
        ],
      },
    ]
  );

  // Certification Configuration State
  const [certTitle, setCertTitle] = useState(
    programToEdit?.certification.certificateTitle ||
      'ZKC INDIA Certified Electrical Substation Specialist'
  );
  const [certType, setCertType] = useState<ProgramCertificationConfig['certificateType']>(
    programToEdit?.certification.certificateType || 'Technical Certificate'
  );
  const [certCodePrefix, setCertCodePrefix] = useState(
    programToEdit?.certification.codePrefix || 'ZKC-TRN-2026'
  );
  const [certValidityMonths, setCertValidityMonths] = useState(
    programToEdit?.certification.validityMonths || 24
  );

  // Sub-modal states
  const [isAddStageOpen, setIsAddStageOpen] = useState(false);
  const [isAddContentOpen, setIsAddContentOpen] = useState(false);
  const [targetStageIdForContent, setTargetStageIdForContent] = useState<string>('');
  const [isPreviewPlayerOpen, setIsPreviewPlayerOpen] = useState(false);

  // New Stage form states
  const [newStageTitle, setNewStageTitle] = useState('');
  const [newStageType, setNewStageType] = useState<ProgramStage['stageType']>('Training');
  const [newStageTimeline, setNewStageTimeline] = useState('Day 7');
  const [newStageMandatory, setNewStageMandatory] = useState(true);
  const [newStageCompletion, setNewStageCompletion] = useState<ProgramStage['completionRule']>(
    'All content completed'
  );

  // New Content form states
  const [newContentTitle, setNewContentTitle] = useState('');
  const [newContentType, setNewContentType] = useState<LearningContentItem['contentType']>('video');
  const [newContentDesc, setNewContentDesc] = useState('');
  const [newContentDuration, setNewContentDuration] = useState(15);
  const [newContentMandatory, setNewContentMandatory] = useState(true);

  if (!isOpen) return null;

  // Reorder Stages (Move Up / Down)
  const moveStage = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= stages.length) return;

    const updated = [...stages];
    const temp = updated[index];
    updated[index] = updated[targetIdx];
    updated[targetIdx] = temp;

    // renumber orders
    updated.forEach((s, idx) => {
      s.order = idx + 1;
    });

    setStages(updated);
  };

  // Delete Stage
  const handleDeleteStage = (id: string) => {
    setStages((prev) => prev.filter((s) => s.id !== id));
    showToast('info', 'Stage removed from learning pathway.', 'Stage Deleted');
  };

  // Add Stage handler
  const handleAddStage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStageTitle.trim()) return;

    const newStg: ProgramStage = {
      id: `stg-${Date.now()}`,
      order: stages.length + 1,
      title: newStageTitle,
      stageType: newStageType,
      timelineLabel: newStageTimeline,
      mandatory: newStageMandatory,
      completionRule: newStageCompletion,
      contents: [],
    };

    setStages((prev) => [...prev, newStg]);
    setIsAddStageOpen(false);
    setNewStageTitle('');
    showToast('success', `Stage "${newStg.title}" added to pathway.`, 'Stage Added');
  };

  // Add Content to Stage handler
  const handleAddContent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContentTitle.trim() || !targetStageIdForContent) return;

    const newItem: LearningContentItem = {
      id: `cnt-${Date.now()}`,
      title: newContentTitle,
      contentType: newContentType,
      description: newContentDesc || 'Official learning module item.',
      durationMinutes: newContentDuration,
      mandatory: newContentMandatory,
      minWatchPercentage: newContentType === 'video' ? 90 : undefined,
      minReadingMinutes: newContentType === 'document' ? 10 : undefined,
      acknowledgementRequired: newContentType === 'document',
      passingScore: newContentType === 'quiz' || newContentType === 'assessment' ? 80 : undefined,
    };

    setStages((prev) =>
      prev.map((s) =>
        s.id === targetStageIdForContent
          ? { ...s, contents: [...s.contents, newItem] }
          : s
      )
    );

    setIsAddContentOpen(false);
    setNewContentTitle('');
    setNewContentDesc('');
    showToast('success', `Content "${newItem.title}" added to stage.`, 'Content Created');
  };

  // Delete Content Item
  const handleDeleteContent = (stageId: string, contentId: string) => {
    setStages((prev) =>
      prev.map((s) =>
        s.id === stageId
          ? { ...s, contents: s.contents.filter((c) => c.id !== contentId) }
          : s
      )
    );
  };

  // Save Learning Program
  const handleSaveProgram = (publishStatus?: 'Draft' | 'Published') => {
    if (!name.trim() || !code.trim()) {
      showToast('error', 'Please provide program name and program code.', 'Validation Error');
      return;
    }

    const payload = {
      name,
      code,
      description,
      programType,
      targetDepartment,
      targetDesignation,
      targetBranch,
      durationDays,
      startRule,
      learningMode,
      status: publishStatus || status,
      version,
      stages,
      certification: {
        certificateTitle: certTitle,
        certificateType: certType,
        codePrefix: certCodePrefix,
        validityMonths: certValidityMonths,
        requirements: {
          mandatoryModules: true,
          passQuizzes: true,
          practicalApproved: true,
          trainerSignoff: true,
          managerApproval: true,
        },
        authorizedSignatoryName: 'Authorized Director',
        authorizedSignatoryRole: 'Director of Engineering & Metrology',
      },
    };

    if (programToEdit) {
      updateLearningProgram(programToEdit.id, payload);
    } else {
      createLearningProgram(payload);
    }

    if (onSaved) onSaved(payload as any);
    onClose();
  };

  const previewProgramData: LearningProgram = {
    id: programToEdit?.id || 'PRG-PREVIEW',
    name,
    code,
    description,
    programType,
    targetDepartment,
    targetDesignation,
    targetBranch,
    durationDays,
    startRule,
    learningMode,
    status,
    version,
    enrolledCount: 18,
    completionRate: 65,
    createdDate: new Date().toISOString().split('T')[0],
    lastUpdated: new Date().toISOString().split('T')[0],
    stages,
    certification: {
      certificateTitle: certTitle,
      certificateType: certType,
      codePrefix: certCodePrefix,
      validityMonths: certValidityMonths,
      requirements: {
        mandatoryModules: true,
        passQuizzes: true,
        practicalApproved: true,
        trainerSignoff: true,
        managerApproval: true,
      },
      authorizedSignatoryName: 'Authorized Director',
      authorizedSignatoryRole: 'Director of Engineering & Metrology',
    },
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-6xl h-[95vh] shadow-2xl flex flex-col overflow-hidden text-slate-800 dark:text-slate-100">
        {/* Top Header Bar */}
        <div className="p-4 px-6 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-white dark:bg-slate-900 shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] font-bold text-blue-600 bg-blue-50 dark:bg-blue-950 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-900 uppercase">
                ADMIN PROGRAM BUILDER
              </span>
              <span className="text-xs text-slate-400 font-mono">
                Visual Course & Workflow Orchestrator
              </span>
            </div>
            <h2 className="text-lg font-bold text-[#0b1329] dark:text-white mt-0.5">
              {programToEdit ? `Edit Program: ${programToEdit.name}` : 'Create Learning Program'}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPreviewPlayerOpen(true)}
              className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 transition-colors"
            >
              <Eye className="w-4 h-4 text-blue-600" />
              Preview Program
            </button>
            <button
              type="button"
              onClick={() => handleSaveProgram('Draft')}
              className="px-3.5 py-2 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 text-xs font-semibold hover:bg-blue-100 transition-colors flex items-center gap-1.5"
            >
              <Save className="w-4 h-4" />
              Save Draft
            </button>
            <button
              type="button"
              onClick={() => handleSaveProgram('Published')}
              className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md transition-colors flex items-center gap-1.5"
            >
              <Send className="w-3.5 h-3.5" />
              Publish Program
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Canvas */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs bg-slate-50/50 dark:bg-slate-950/40">
          {/* Metadata Card */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <h4 className="font-bold text-sm text-[#0b1329] dark:text-white flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <Sliders className="w-4 h-4 text-blue-600" />
              Program Metadata & Assignment Rules
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Program Name *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. New Employee – Electrical Engineer Onboarding"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold text-sm"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Program Code *
                </label>
                <input
                  type="text"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="ONB-ENG-001"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono uppercase"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Program Type
                </label>
                <select
                  value={programType}
                  onChange={(e) => setProgramType(e.target.value as any)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="Employee Onboarding">Employee Onboarding</option>
                  <option value="Department Induction">Department Induction</option>
                  <option value="Technical Training">Technical Training</option>
                  <option value="Compliance Training">Compliance Training</option>
                  <option value="Safety Training">Safety Training</option>
                  <option value="Leadership Program">Leadership Program</option>
                  <option value="Certification Program">Certification Program</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Target Department
                </label>
                <select
                  value={targetDepartment}
                  onChange={(e) => setTargetDepartment(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="All">All Departments</option>
                  <option value="Electrical Engineering & Lab">Electrical Engineering & Lab</option>
                  <option value="Field Telemetry & Inspection">Field Telemetry & Inspection</option>
                  <option value="Human Resources & Statutory">Human Resources & Statutory</option>
                  <option value="Accounts, Finance & Audit">Accounts, Finance & Audit</option>
                  <option value="Quality, NABL & Calibration">Quality, NABL & Calibration</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Duration (Days)
                </label>
                <input
                  type="number"
                  min="1"
                  value={durationDays}
                  onChange={(e) => setDurationDays(parseInt(e.target.value, 10) || 30)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Start Trigger Rule
                </label>
                <select
                  value={startRule}
                  onChange={(e) => setStartRule(e.target.value as any)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="Joining Date">Employee Joining Date (Automatic)</option>
                  <option value="Specific Date">Specific Fixed Date</option>
                  <option value="Manual Start">Manual HR Start</option>
                  <option value="Manager Approval">Manager Approval Trigger</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Learning Sequence Mode
                </label>
                <select
                  value={learningMode}
                  onChange={(e) => setLearningMode(e.target.value as any)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="Sequential">Sequential (Locked until previous done)</option>
                  <option value="Parallel">Parallel (All items unlocked)</option>
                  <option value="Mixed">Mixed (Stage-wise gating)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Version
                </label>
                <input
                  type="text"
                  value={version}
                  onChange={(e) => setVersion(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                />
              </div>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* VISUAL WORKFLOW TIMELINE & DRAGGABLE STAGE CARDS */}
          {/* ========================================================================= */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-blue-600" />
                  Visual Learning Journey Pathway ({stages.length} Stages Orchestrated)
                </h3>
                <p className="text-slate-500 text-[11px]">
                  Arrange sequence from Pre-Joining → HR Induction → Safety → Technical → Practical → Certification
                </p>
              </div>

              <button
                type="button"
                onClick={() => setIsAddStageOpen(true)}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                + Add Stage
              </button>
            </div>

            {/* Stages Stack */}
            <div className="space-y-4">
              {stages.map((stg, index) => (
                <div
                  key={stg.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden"
                >
                  {/* Stage Header */}
                  <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1 text-slate-400">
                        <button
                          type="button"
                          onClick={() => moveStage(index, 'up')}
                          disabled={index === 0}
                          className="p-1 hover:text-slate-700 dark:hover:text-white disabled:opacity-30"
                          title="Move Stage Up"
                        >
                          <MoveUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveStage(index, 'down')}
                          disabled={index === stages.length - 1}
                          className="p-1 hover:text-slate-700 dark:hover:text-white disabled:opacity-30"
                          title="Move Stage Down"
                        >
                          <MoveDown className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <span className="w-6 h-6 rounded-lg bg-blue-600 text-white font-bold font-mono flex items-center justify-center text-xs">
                        {stg.order}
                      </span>

                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                            {stg.title}
                          </h4>
                          <span className="text-[10px] font-mono px-2 py-0.2 rounded font-bold bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-900">
                            {stg.stageType}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500 font-mono">
                          Timeline: {stg.timelineLabel} · Requirement: {stg.completionRule}
                          {stg.trainerAssigned ? ` · Trainer: ${stg.trainerAssigned}` : ''}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setTargetStageIdForContent(stg.id);
                          setIsAddContentOpen(true);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        + Add Content
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDeleteStage(stg.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition-colors"
                        title="Delete Stage"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Stage Content List */}
                  <div className="p-4 space-y-2">
                    {stg.contents.length === 0 ? (
                      <div className="p-6 text-center text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                        No learning content attached yet. Click "+ Add Content" to upload video, PDF, quiz or practical tasks.
                      </div>
                    ) : (
                      stg.contents.map((cnt) => (
                        <div
                          key={cnt.id}
                          className="p-3 rounded-xl border border-slate-200 dark:border-slate-800/80 bg-white dark:bg-slate-900/60 flex items-center justify-between gap-4 text-xs hover:border-blue-400 transition-colors"
                        >
                          <div className="flex items-center gap-3">
                            <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400">
                              {cnt.contentType === 'video' && <Video className="w-4 h-4" />}
                              {cnt.contentType === 'document' && <FileText className="w-4 h-4" />}
                              {cnt.contentType === 'quiz' && <HelpCircle className="w-4 h-4" />}
                              {cnt.contentType === 'assessment' && <CheckCircle2 className="w-4 h-4" />}
                              {cnt.contentType === 'practical' && <Award className="w-4 h-4" />}
                            </div>

                            <div>
                              <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                <span>{cnt.title}</span>
                                {cnt.mandatory && (
                                  <span className="text-[9px] font-mono text-rose-600 font-bold bg-rose-50 dark:bg-rose-950 px-1.5 py-0.2 rounded border border-rose-200 dark:border-rose-900">
                                    MANDATORY
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                                {cnt.contentType.toUpperCase()} ·{' '}
                                {cnt.durationMinutes ? `${cnt.durationMinutes} mins · ` : ''}
                                {cnt.minWatchPercentage ? `Min Watch: ${cnt.minWatchPercentage}% · ` : ''}
                                {cnt.passingScore ? `Pass Mark: ${cnt.passingScore}% · ` : ''}
                                {cnt.acknowledgementRequired ? 'Formal Sign-off Required' : ''}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleDeleteContent(stg.id, cnt.id)}
                            className="text-slate-400 hover:text-rose-500 p-1"
                            title="Remove Content"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ========================================================================= */}
          {/* ACCREDITED CERTIFICATION CONFIGURATION CARD */}
          {/* ========================================================================= */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
            <h4 className="font-bold text-sm text-[#0b1329] dark:text-white flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <Award className="w-4 h-4 text-amber-500" />
              Accredited Program Certification Configuration
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Certificate Title *
                </label>
                <input
                  type="text"
                  required
                  value={certTitle}
                  onChange={(e) => setCertTitle(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Certificate Category
                </label>
                <select
                  value={certType}
                  onChange={(e) => setCertType(e.target.value as any)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="Technical Certificate">Technical Certificate</option>
                  <option value="Safety Certificate">Safety Certificate</option>
                  <option value="Compliance Certificate">Compliance Certificate</option>
                  <option value="Completion Certificate">Completion Certificate</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Certificate ID Code Prefix
                </label>
                <input
                  type="text"
                  value={certCodePrefix}
                  onChange={(e) => setCertCodePrefix(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono uppercase"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Validity Period
                </label>
                <select
                  value={certValidityMonths}
                  onChange={(e) => setCertValidityMonths(parseInt(e.target.value, 10))}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="0">Never Expires (Lifetime)</option>
                  <option value="6">6 Months</option>
                  <option value="12">1 Year (Annual Safety)</option>
                  <option value="24">2 Years (Accredited)</option>
                </select>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* ADD STAGE MODAL POPUP */}
      {/* ========================================================================= */}
      {isAddStageOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-blue-600" />
                Add Journey Stage
              </h3>
              <button onClick={() => setIsAddStageOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleAddStage} className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Stage Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Day 3 – Substation Relay Protocol"
                  value={newStageTitle}
                  onChange={(e) => setNewStageTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Stage Type
                  </label>
                  <select
                    value={newStageType}
                    onChange={(e) => setNewStageType(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Pre-Joining">Pre-Joining</option>
                    <option value="Induction">Induction</option>
                    <option value="Safety">Safety</option>
                    <option value="Technical">Technical</option>
                    <option value="Practical">Practical</option>
                    <option value="Assessment">Assessment</option>
                    <option value="Certification">Certification</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Timeline Label
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Day 7, Week 2..."
                    value={newStageTimeline}
                    onChange={(e) => setNewStageTimeline(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Completion Requirement
                </label>
                <select
                  value={newStageCompletion}
                  onChange={(e) => setNewStageCompletion(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  <option value="All content completed">All content completed</option>
                  <option value="Minimum 80% score">Minimum 80% score</option>
                  <option value="Trainer approval">Trainer approval</option>
                  <option value="Manager review">Manager review</option>
                </select>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddStageOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold"
                >
                  Save Stage
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ADD CONTENT MODAL POPUP */}
      {/* ========================================================================= */}
      {isAddContentOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-blue-600" />
                Add Learning Content Item
              </h3>
              <button onClick={() => setIsAddContentOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleAddContent} className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Content Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. High-Voltage Substation Safety Standards (IEEE / IS 732)"
                  value={newContentTitle}
                  onChange={(e) => setNewContentTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Content Type
                  </label>
                  <select
                    value={newContentType}
                    onChange={(e) => setNewContentType(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="video">Upload Video (MP4/WebM)</option>
                    <option value="document">Upload Document / PDF</option>
                    <option value="quiz">Interactive Quiz</option>
                    <option value="assessment">Formal Assessment</option>
                    <option value="practical">Practical Task Assignment</option>
                    <option value="live_training">Live Instructor Training</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Duration (Minutes)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={newContentDuration}
                    onChange={(e) => setNewContentDuration(parseInt(e.target.value, 10) || 15)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Description & Syllabus Scope
                </label>
                <textarea
                  rows={3}
                  placeholder="Briefly describe key learning takeaways, statutory codes covered, and required knowledge..."
                  value={newContentDesc}
                  onChange={(e) => setNewContentDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="cntMandatory"
                  checked={newContentMandatory}
                  onChange={(e) => setNewContentMandatory(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <label htmlFor="cntMandatory" className="font-semibold text-slate-800 dark:text-slate-200 cursor-pointer">
                  Mandatory for stage completion & certification eligibility
                </label>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddContentOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold"
                >
                  Attach Content
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Program Learning Player Preview Modal */}
      {isPreviewPlayerOpen && (
        <ProgramLearningPlayerModal
          isOpen={isPreviewPlayerOpen}
          onClose={() => setIsPreviewPlayerOpen(false)}
          program={previewProgramData}
        />
      )}
    </div>
  );
};
