import React, { useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import { Candidate } from '../../types/hrms';
import {
  UserPlus,
  Sparkles,
  Search,
  CheckCircle2,
  Clock,
  ArrowRight,
  Plus,
  X,
  FileText,
  Calendar,
  MapPin,
  Briefcase,
  Mail,
  Phone,
  GraduationCap,
  Building2,
  MessageSquarePlus,
  XCircle,
  Download,
  RotateCcw,
} from 'lucide-react';

const STAGES: Exclude<Candidate['stage'], 'Rejected'>[] = [
  'Applied',
  'Screening',
  'Technical Round',
  'HR Interview',
  'Offered',
  'Hired',
];

const formatShortDate = (isoDate?: string) => {
  if (!isoDate) return '—';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatLPA = (ctc: number) => `₹${(ctc / 100000).toFixed(1)} LPA`;

export const RecruitmentATSModule: React.FC = () => {
  const { candidates, updateCandidateStage, addCandidate, updateCandidate, setActiveModule, showToast } = useHRMS();
  const { effectiveRole, can } = useRbac();
  const canView = can('recruitment', 'view');
  const canCreate = can('recruitment', 'create');
  const canEdit = can('recruitment', 'edit') || can('recruitment', 'manage');
  const canReject = can('recruitment', 'reject') || can('recruitment', 'delete');
  const canExport = can('recruitment', 'export');

  // Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [jobFilter, setJobFilter] = useState('All');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [locationFilter, setLocationFilter] = useState('All');
  const [experienceFilter, setExperienceFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');

  // Drag & Drop state
  const [draggedCandidateId, setDraggedCandidateId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);

  // Modals & Drawers
  const [selectedCandidateId, setSelectedCandidateId] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isParserModalOpen, setIsParserModalOpen] = useState(false);

  // Candidate Details Sub-panels
  const [showScheduleForm, setShowScheduleForm] = useState(false);
  const [showResumePreview, setShowResumePreview] = useState(false);
  const [showRejectConfirm, setShowRejectConfirm] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [newNoteText, setNewNoteText] = useState('');

  // Schedule Interview Form State
  const [schedDate, setSchedDate] = useState('2026-11-18');
  const [schedTime, setSchedTime] = useState('11:30 AM');
  const [schedInterviewer, setSchedInterviewer] = useState('Rajesh Sharma');
  const [schedType, setSchedType] = useState<NonNullable<Candidate['interviewType']>>('Technical Interview');
  const [schedStatus, setSchedStatus] = useState<NonNullable<Candidate['interviewStatus']>>('Scheduled');
  const [schedScore, setSchedScore] = useState('8.5');

  // Add Candidate Form State
  const [newFullName, setNewFullName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newRole, setNewRole] = useState('Electrical Design Engineer');
  const [newDept, setNewDept] = useState('Electrical Engineering & Lab');
  const [newLocation, setNewLocation] = useState('Bhubaneswar, Odisha');
  const [newCompany, setNewCompany] = useState('');
  const [newEducation, setNewEducation] = useState('B.E. Electrical & Electronics');
  const [newExp, setNewExp] = useState('4');
  const [newExpectedCtc, setNewExpectedCtc] = useState('950000');
  const [newNoticeDays, setNewNoticeDays] = useState('30');
  const [newSkills, setNewSkills] = useState('AutoCAD Electrical, ETAP, Switchgear');
  const [newStage, setNewStage] = useState<Exclude<Candidate['stage'], 'Rejected'>>('Applied');

  // AI CV Parser State
  const [resumeText, setResumeText] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [parsedResult, setParsedResult] = useState<{
    fullName: string;
    appliedRole: string;
    experienceYears: number;
    skills: string[];
    resumeScore: number;
    location: string;
    education: string;
  } | null>(null);

  const selectedCandidate = useMemo(
    () => candidates.find((c) => c.id === selectedCandidateId) || null,
    [candidates, selectedCandidateId]
  );

  // Filter Options
  const uniqueJobs = useMemo(
    () => Array.from(new Set(candidates.map((c) => c.appliedRole))).sort(),
    [candidates]
  );
  const uniqueDepartments = useMemo(
    () => Array.from(new Set(candidates.map((c) => c.department))).sort(),
    [candidates]
  );
  const uniqueLocations = useMemo(
    () => Array.from(new Set(candidates.map((c) => c.location || 'Bhubaneswar, Odisha'))).sort(),
    [candidates]
  );

  const getCandidateStatus = (c: Candidate): NonNullable<Candidate['status']> => {
    if (c.status) return c.status;
    if (c.stage === 'Rejected') return 'Rejected';
    if (c.stage === 'Hired') return 'Hired';
    if (c.stage === 'Offered') return 'Offer Sent';
    if (c.stage === 'Technical Round' || c.stage === 'HR Interview') return 'Interview Scheduled';
    return 'Active';
  };

  // Filtered Candidates
  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return candidates.filter((c) => {
      const status = getCandidateStatus(c);
      if (statusFilter === 'All' && (c.stage === 'Rejected' || status === 'Rejected')) {
        return false;
      }
      if (statusFilter !== 'All' && status !== statusFilter) {
        return false;
      }
      if (jobFilter !== 'All' && c.appliedRole !== jobFilter) {
        return false;
      }
      if (departmentFilter !== 'All' && c.department !== departmentFilter) {
        return false;
      }
      if (locationFilter !== 'All' && (c.location || 'Bhubaneswar, Odisha') !== locationFilter) {
        return false;
      }
      if (experienceFilter !== 'All') {
        if (experienceFilter === '0-3' && c.experienceYears >= 3) return false;
        if (experienceFilter === '3-6' && (c.experienceYears < 3 || c.experienceYears >= 6)) return false;
        if (experienceFilter === '6+' && c.experienceYears < 6) return false;
      }
      if (q) {
        const hay = [
          c.fullName,
          c.id,
          c.appliedRole,
          c.department,
          c.location || '',
          c.currentCompany || '',
          ...c.skills,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [candidates, searchQuery, jobFilter, departmentFilter, locationFilter, experienceFilter, statusFilter]);

  // Header KPI Statistics
  const kpiStats = useMemo(() => {
    const activePool = candidates.filter((c) => c.stage !== 'Rejected' && c.status !== 'Rejected');
    const newApplications = activePool.filter((c) => c.stage === 'Applied').length;
    const interviewsToday = activePool.filter(
      (c) =>
        c.interviewDate === '2026-11-17' ||
        ((c.stage === 'Technical Round' || c.stage === 'HR Interview') &&
          c.interviewStatus === 'Scheduled' &&
          !c.interviewDate)
    ).length;
    const offersPending = activePool.filter((c) => c.stage === 'Offered').length;
    const hiredThisMonth = activePool.filter((c) => c.stage === 'Hired').length;

    return {
      total: activePool.length,
      newApplications,
      interviewsToday,
      offersPending,
      hiredThisMonth,
    };
  }, [candidates]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    jobFilter !== 'All' ||
    departmentFilter !== 'All' ||
    locationFilter !== 'All' ||
    experienceFilter !== 'All' ||
    statusFilter !== 'All';

  const resetFilters = () => {
    setSearchQuery('');
    setJobFilter('All');
    setDepartmentFilter('All');
    setLocationFilter('All');
    setExperienceFilter('All');
    setStatusFilter('All');
  };

  const openCandidateModal = (cand: Candidate) => {
    setSelectedCandidateId(cand.id);
    setShowScheduleForm(false);
    setShowResumePreview(false);
    setShowRejectConfirm(false);
    setRejectionReason('');
    setNewNoteText('');
    setSchedDate(cand.interviewDate || '2026-11-18');
    setSchedTime(cand.interviewTime || '11:30 AM');
    setSchedInterviewer(cand.interviewer || 'Rajesh Sharma');
    setSchedType(
      cand.interviewType ||
        (cand.stage === 'HR Interview' ? 'HR Interview' : 'Technical Interview')
    );
    setSchedStatus(cand.interviewStatus || 'Scheduled');
    setSchedScore(typeof cand.interviewScore === 'number' ? String(cand.interviewScore) : '8.5');
  };

  const handleSaveInterview = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCandidate) return;
    const numericScore = Number.parseFloat(schedScore);
    const targetStage =
      selectedCandidate.stage === 'Applied' || selectedCandidate.stage === 'Screening'
        ? schedType === 'HR Interview'
          ? 'HR Interview'
          : 'Technical Round'
        : selectedCandidate.stage;

    updateCandidate(selectedCandidate.id, {
      stage: targetStage,
      status: 'Interview Scheduled',
      interviewDate: schedDate,
      interviewTime: schedTime,
      interviewer: schedInterviewer,
      interviewType: schedType,
      interviewStatus: schedStatus,
      interviewScore: Number.isFinite(numericScore) ? Math.min(10, Math.max(0, numericScore)) : undefined,
      nextAction: `${schedType} (${schedStatus})`,
    });
    setShowScheduleForm(false);
    showToast(
      'success',
      `${schedType} scheduled for ${selectedCandidate.fullName} on ${formatShortDate(schedDate)} at ${schedTime}.`,
      'Interview Scheduled'
    );
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCandidate || !newNoteText.trim()) return;
    const note = {
      id: `note-${Date.now()}`,
      author: 'Ananya Iyer (Recruitment Mgr)',
      text: newNoteText.trim(),
      timestamp: '17 Nov 2026 · Just now',
    };
    updateCandidate(selectedCandidate.id, {
      notes: [note, ...(selectedCandidate.notes || [])],
    });
    setNewNoteText('');
    showToast('success', 'Recruiter note saved to candidate profile.', 'Note Added');
  };

  const handleRejectCandidate = () => {
    if (!selectedCandidate) return;
    updateCandidate(selectedCandidate.id, {
      stage: 'Rejected',
      status: 'Rejected',
      rejectionReason: rejectionReason.trim() || 'Did not meet current role criteria.',
      nextAction: 'Closed / Rejected',
    });
    setShowRejectConfirm(false);
    showToast('warning', `${selectedCandidate.fullName} marked as Rejected.`, 'Candidate Rejected');
  };

  const handleRestoreCandidate = () => {
    if (!selectedCandidate) return;
    updateCandidate(selectedCandidate.id, {
      stage: 'Screening',
      status: 'Active',
      rejectionReason: undefined,
      nextAction: 'Re-evaluate Screening',
    });
    showToast('info', `${selectedCandidate.fullName} restored to Screening stage.`, 'Candidate Restored');
  };

  const handleCreateCandidate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFullName.trim() || !newEmail.trim()) {
      showToast('error', 'Please enter candidate full name and email.', 'Missing Fields');
      return;
    }
    const expNum = Number.parseFloat(newExp) || 2;
    const ctcNum = Number.parseInt(newExpectedCtc, 10) || 800000;
    const noticeNum = Number.parseInt(newNoticeDays, 10) || 30;
    const skillsArr = newSkills
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const statusByStage: Record<Exclude<Candidate['stage'], 'Rejected'>, NonNullable<Candidate['status']>> = {
      Applied: 'Active',
      Screening: 'Active',
      'Technical Round': 'Interview Scheduled',
      'HR Interview': 'Interview Scheduled',
      Offered: 'Offer Sent',
      Hired: 'Hired',
    };

    const score = Math.min(96, Math.max(78, Math.round(80 + Math.min(10, expNum * 1.6) + skillsArr.length)));

    addCandidate({
      fullName: newFullName.trim(),
      email: newEmail.trim(),
      phone: newPhone.trim() || '+91 98450 00000',
      appliedRole: newRole.trim() || 'Electrical Engineer',
      department: newDept,
      location: newLocation,
      currentCompany: newCompany.trim() || 'Previous Employer',
      education: newEducation.trim() || 'B.Tech Electrical Engineering',
      experienceYears: expNum,
      stage: newStage,
      status: statusByStage[newStage],
      resumeScore: score,
      matchBreakdown: {
        skills: Math.min(98, score + 2),
        experience: Math.min(96, score - 1),
        education: 89,
        requirements: score,
      },
      skills: skillsArr.length > 0 ? skillsArr : ['Electrical Engineering', 'Testing'],
      expectedCtc: ctcNum,
      currentCtc: Math.round(ctcNum * 0.78),
      noticePeriodDays: noticeNum,
      appliedDate: '2026-11-17',
      resumeFileName: `${newFullName.trim().replace(/\s+/g, '_')}_CV.pdf`,
      nextAction: newStage === 'Applied' ? 'Initial Screening' : `${newStage} Review`,
      aiSummary: `${expNum} yrs experience at ${newCompany.trim() || 'industry peer'}; aligned with ${newDept}.`,
    });

    setIsAddModalOpen(false);
    setNewFullName('');
    setNewEmail('');
    setNewPhone('');
    setNewCompany('');
  };

  const handleSimulateResumeParse = () => {
    setIsParsing(true);
    setTimeout(() => {
      const text = resumeText.trim();
      const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
      const guessedName =
        lines[0] && lines[0].length < 40 && !lines[0].includes('@')
          ? lines[0]
          : 'Siddharth Kulkarni';
      const expMatch = text.match(/(\d+(?:\.\d+)?)\s*\+?\s*(?:yrs|years)/i);
      const exp = expMatch ? Number.parseFloat(expMatch[1]) : 5.0;

      const keywordCatalog = [
        'AutoCAD Electrical',
        'Switchgear',
        'Substation',
        'ETAP',
        'IEC 61850',
        'Relay Calibration',
        'NABL ISO 17025',
        'HV Testing',
        'SCADA',
        'PF / ESI Compliance',
      ];
      const detectedSkills = keywordCatalog.filter((k) =>
        text.toLowerCase().includes(k.toLowerCase().split(' ')[0])
      );
      const finalSkills =
        detectedSkills.length >= 2 ? detectedSkills.slice(0, 4) : ['AutoCAD Electrical', 'Substation', 'ETAP'];

      const parsed = {
        fullName: guessedName,
        appliedRole: text.toLowerCase().includes('hr')
          ? 'HR Operations Specialist'
          : 'Senior Substation Design Engineer',
        experienceYears: exp,
        skills: finalSkills,
        resumeScore: 94,
        location: 'Bhubaneswar, Odisha',
        education: 'B.E. Electrical & Electronics Engineering',
      };
      setParsedResult(parsed);
      setIsParsing(false);
      showToast(
        'success',
        `AI CV Parser extracted skills, ${exp} yrs experience & computed 94% job match score.`,
        'Resume Parsed'
      );
    }, 650);
  };

  const handleAddParsedCandidate = () => {
    if (!parsedResult) return;
    addCandidate({
      fullName: parsedResult.fullName,
      email: `${parsedResult.fullName.toLowerCase().replace(/\s+/g, '.')}@gmail.com`,
      phone: '+91 98451 44556',
      appliedRole: parsedResult.appliedRole,
      department: 'Electrical Engineering & Lab',
      location: parsedResult.location,
      currentCompany: 'Parsed from CV',
      education: parsedResult.education,
      experienceYears: parsedResult.experienceYears,
      stage: 'Applied',
      status: 'Active',
      resumeScore: parsedResult.resumeScore,
      matchBreakdown: { skills: 95, experience: 93, education: 92, requirements: 94 },
      skills: parsedResult.skills,
      expectedCtc: 1150000,
      currentCtc: 900000,
      noticePeriodDays: 30,
      appliedDate: '2026-11-17',
      resumeFileName: `${parsedResult.fullName.replace(/\s+/g, '_')}_Parsed_CV.pdf`,
      nextAction: 'Initial Screening',
      aiSummary: `Imported via AI CV Parser (${parsedResult.resumeScore}% match).`,
    });
    setParsedResult(null);
    setResumeText('');
    setIsParserModalOpen(false);
  };

  const handleDownloadResume = (cand: Candidate) => {
    const content = [
      `CURRICULUM VITAE — ${cand.fullName.toUpperCase()}`,
      `====================================================`,
      `Candidate ID     : ${cand.id}`,
      `Applied Role     : ${cand.appliedRole}`,
      `Department       : ${cand.department}`,
      `Location         : ${cand.location || 'Bhubaneswar, Odisha'}`,
      `Email / Phone    : ${cand.email} | ${cand.phone}`,
      `Current Company  : ${cand.currentCompany || '—'}`,
      `Experience       : ${cand.experienceYears} years`,
      `Education        : ${cand.education || 'B.E. / B.Tech'}`,
      `Expected CTC     : ${formatLPA(cand.expectedCtc)} (Notice: ${cand.noticePeriodDays} days)`,
      `Key Skills       : ${cand.skills.join(', ')}`,
      `Match Score      : ${cand.resumeScore}%`,
      `----------------------------------------------------`,
      `PROFESSIONAL SUMMARY`,
      cand.aiSummary || 'Experienced engineering and operations specialist.',
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `${cand.resumeFileName || cand.fullName.replace(/\s+/g, '_')}_CV.txt`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('success', `Downloaded CV for ${cand.fullName}.`, 'Resume Downloaded');
  };

  const getScoreTone = (score: number) => {
    if (score >= 90) {
      return 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/70 border-emerald-200 dark:border-emerald-800';
    }
    if (score >= 85) {
      return 'text-blue-700 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/70 border-blue-200 dark:border-blue-800';
    }
    return 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700';
  };

  const getStageHeaderAccent = (stage: Exclude<Candidate['stage'], 'Rejected'>) => {
    switch (stage) {
      case 'Applied':
        return 'bg-slate-900 dark:bg-white';
      case 'Screening':
        return 'bg-blue-600';
      case 'Technical Round':
        return 'bg-indigo-600';
      case 'HR Interview':
        return 'bg-amber-500';
      case 'Offered':
        return 'bg-sky-600';
      case 'Hired':
        return 'bg-emerald-600';
    }
  };

  const rejectedCandidates = filteredCandidates.filter(
    (c) => c.stage === 'Rejected' || c.status === 'Rejected'
  );

  if (!canView) {
    return (
      <AccessDeniedView
        attemptedPath="/recruitment"
        userRoleLabel={effectiveRole.replace(/_/g, ' ')}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Top Banner (Preserved existing style + Add Candidate & Parse CV with AI) */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <span className="text-[10px] font-mono tracking-widest text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
              TALENT ACQUISITION & ATS PIPELINE
            </span>
            <span className="text-xs text-slate-400">· Visual Kanban Pipeline & Simulated AI CV Parser</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            Recruitment & Applicant Tracking System (ATS)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Drag-and-stage hiring workflow, automated resume scoring, and interview scheduling
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start lg:self-auto">
          {canCreate && (
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add Candidate
            </button>
          )}
          {canCreate && (
            <button
              onClick={() => setIsParserModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs shadow-xs transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              Parse CV with AI
            </button>
          )}
        </div>
      </div>

      {/* Compact ATS Header Statistics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Candidates</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-0.5">
            {kpiStats.total}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">New Applications</div>
          <div className="text-xl font-bold font-mono tabular-nums text-blue-600 dark:text-blue-400 mt-0.5">
            {kpiStats.newApplications}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Interviews Today</div>
          <div className="text-xl font-bold font-mono tabular-nums text-indigo-600 dark:text-indigo-400 mt-0.5">
            {kpiStats.interviewsToday}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 shadow-xs">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Offers Pending</div>
          <div className="text-xl font-bold font-mono tabular-nums text-amber-600 dark:text-amber-400 mt-0.5">
            {kpiStats.offersPending}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 shadow-xs col-span-2 sm:col-span-1">
          <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Hired This Month</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
            {kpiStats.hiredThisMonth}
          </div>
        </div>
      </div>

      {/* Clean Search & Filter Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 shadow-xs flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search candidates..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
          />
        </div>

        <select
          value={jobFilter}
          onChange={(e) => setJobFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-700 dark:text-slate-200 max-w-[175px]"
        >
          <option value="All">All Jobs</option>
          {uniqueJobs.map((job) => (
            <option key={job} value={job}>
              {job}
            </option>
          ))}
        </select>

        <select
          value={departmentFilter}
          onChange={(e) => setDepartmentFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-700 dark:text-slate-200 max-w-[170px]"
        >
          <option value="All">All Departments</option>
          {uniqueDepartments.map((dept) => (
            <option key={dept} value={dept}>
              {dept}
            </option>
          ))}
        </select>

        <select
          value={locationFilter}
          onChange={(e) => setLocationFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-700 dark:text-slate-200 max-w-[160px]"
        >
          <option value="All">All Locations</option>
          {uniqueLocations.map((loc) => (
            <option key={loc} value={loc}>
              {loc}
            </option>
          ))}
        </select>

        <select
          value={experienceFilter}
          onChange={(e) => setExperienceFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-700 dark:text-slate-200"
        >
          <option value="All">All Experience</option>
          <option value="0-3">0–3 yrs</option>
          <option value="3-6">3–6 yrs</option>
          <option value="6+">6+ yrs</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-xs text-slate-700 dark:text-slate-200"
        >
          <option value="All">All Statuses</option>
          <option value="Active">Active</option>
          <option value="Interview Scheduled">Interview Scheduled</option>
          <option value="Offer Sent">Offer Sent</option>
          <option value="Hired">Hired</option>
          <option value="Rejected">Rejected</option>
        </select>

        {hasActiveFilters && (
          <button
            onClick={resetFilters}
            className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 whitespace-nowrap"
          >
            Reset
          </button>
        )}
      </div>

      {/* Visual Kanban Stages Pipeline (Optimized for 14-inch laptop without horizontal scroll) */}
      {statusFilter !== 'Rejected' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2.5 items-start">
          {STAGES.map((stage) => {
            const stageCandidates = filteredCandidates.filter((c) => c.stage === stage);
            const isDropTarget = dragOverStage === stage;

            return (
              <div
                key={stage}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverStage !== stage) setDragOverStage(stage);
                }}
                onDragLeave={() => {
                  if (dragOverStage === stage) setDragOverStage(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverStage(null);
                  if (!canEdit) {
                    setDraggedCandidateId(null);
                    return;
                  }
                  const id = e.dataTransfer.getData('text/plain') || draggedCandidateId;
                  if (id) {
                    const targetCand = candidates.find((c) => c.id === id);
                    if (targetCand && targetCand.stage !== stage) {
                      updateCandidateStage(id, stage);
                    }
                  }
                  setDraggedCandidateId(null);
                }}
                className={`bg-slate-100/70 dark:bg-slate-900/50 rounded-2xl p-2.5 border flex flex-col gap-2 min-h-[470px] transition-colors ${
                  isDropTarget
                    ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/20'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                {/* Stage Column Header */}
                <div className="flex items-center justify-between px-1 py-1 text-xs border-b border-slate-200/80 dark:border-slate-800 pb-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className={`w-1.5 h-3.5 rounded-full shrink-0 ${getStageHeaderAccent(stage)}`} />
                    <span className="font-bold text-slate-800 dark:text-slate-200 truncate">{stage}</span>
                  </div>
                  <span className="text-[10px] font-mono font-bold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-700 tabular-nums shrink-0">
                    {stageCandidates.length}
                  </span>
                </div>

                {/* Candidate Cards */}
                <div className="space-y-2 flex-1">
                  {stageCandidates.length === 0 ? (
                    <div className="p-4 text-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-[11px] text-slate-400">
                      No candidates in {stage}
                    </div>
                  ) : (
                    stageCandidates.map((cand) => {
                      const nextIdx = STAGES.indexOf(stage) + 1;
                      const showInterviewLine =
                        (stage === 'Technical Round' || stage === 'HR Interview') &&
                        (cand.interviewDate || cand.interviewStatus);

                      return (
                        <div
                          key={cand.id}
                          draggable={canEdit}
                          onDragStart={(e) => {
                            if (!canEdit) return;
                            setDraggedCandidateId(cand.id);
                            e.dataTransfer.setData('text/plain', cand.id);
                          }}
                          onDragEnd={() => {
                            setDraggedCandidateId(null);
                            setDragOverStage(null);
                          }}
                          onClick={() => openCandidateModal(cand)}
                          className={`p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-blue-500/60 shadow-xs cursor-pointer transition-all space-y-2 ${
                            draggedCandidateId === cand.id ? 'opacity-50' : ''
                          }`}
                        >
                          {/* Name + Match Score */}
                          <div className="flex items-start justify-between gap-1.5">
                            <div className="min-w-0">
                              <h4 className="font-bold text-xs text-slate-900 dark:text-white truncate">
                                {cand.fullName}
                              </h4>
                              <div className="text-[11px] font-medium text-slate-600 dark:text-slate-300 line-clamp-2 leading-snug mt-0.5">
                                {cand.appliedRole}
                              </div>
                            </div>
                            <span
                              className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border tabular-nums shrink-0 ${getScoreTone(
                                cand.resumeScore
                              )}`}
                            >
                              {cand.resumeScore}%
                            </span>
                          </div>

                          {/* Experience & Location */}
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 space-y-0.5">
                            <div className="font-mono tabular-nums">
                              {cand.experienceYears} yrs experience
                            </div>
                            <div className="truncate flex items-center gap-1">
                              <MapPin className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                              <span className="truncate">{cand.location || 'Bhubaneswar, Odisha'}</span>
                            </div>
                          </div>

                          {/* Skills Tags */}
                          <div className="flex flex-wrap gap-1">
                            {cand.skills.slice(0, 3).map((sk) => (
                              <span
                                key={sk}
                                className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[9px] font-medium truncate max-w-[115px]"
                              >
                                {sk}
                              </span>
                            ))}
                          </div>

                          {/* Interview Details (when in Technical Round / HR Interview) */}
                          {showInterviewLine && (
                            <div className="p-1.5 rounded-lg bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900/60 text-[10px] space-y-0.5">
                              <div className="font-semibold text-indigo-800 dark:text-indigo-300 flex items-center justify-between gap-1">
                                <span className="truncate">{cand.interviewStatus || 'Scheduled'}</span>
                                {typeof cand.interviewScore === 'number' && (
                                  <span className="font-mono tabular-nums shrink-0">
                                    {cand.interviewScore}/10
                                  </span>
                                )}
                              </div>
                              <div className="font-mono text-[9px] text-slate-600 dark:text-slate-400 tabular-nums truncate">
                                {formatShortDate(cand.interviewDate)} · {cand.interviewTime || '11:30 AM'}
                              </div>
                            </div>
                          )}

                          {/* Application Date + CV Indicator + Next Action */}
                          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                            <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono tabular-nums">
                              <span>{formatShortDate(cand.appliedDate)}</span>
                              <span className="inline-flex items-center gap-0.5 text-slate-500 dark:text-slate-400 font-sans font-semibold">
                                <FileText className="w-2.5 h-2.5 text-emerald-500" />
                                CV
                              </span>
                            </div>

                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[10px] font-medium text-blue-600 dark:text-blue-400 truncate">
                                Next: {cand.nextAction || 'Review'}
                              </span>
                              {canEdit && nextIdx < STAGES.length && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    updateCandidateStage(cand.id, STAGES[nextIdx]);
                                  }}
                                  className="p-1 rounded text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950 shrink-0"
                                  title={`Move to ${STAGES[nextIdx]}`}
                                >
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Rejected Candidates View when Status Filter is set to Rejected */
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Rejected Candidates ({rejectedCandidates.length})
            </h3>
            <button
              onClick={() => setStatusFilter('All')}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              Back to Active Pipeline
            </button>
          </div>
          {rejectedCandidates.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No rejected candidates match the current filters.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {rejectedCandidates.map((cand) => (
                <div
                  key={cand.id}
                  onClick={() => openCandidateModal(cand)}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 cursor-pointer hover:border-blue-500/50 space-y-1.5 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">{cand.fullName}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
                      Rejected
                    </span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-300">{cand.appliedRole}</div>
                  {cand.rejectionReason && (
                    <div className="text-[11px] text-slate-500">Reason: {cand.rejectionReason}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CANDIDATE DETAILS MODAL / DRAWER */}
      {selectedCandidate && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 w-full max-w-2xl h-full overflow-y-auto shadow-2xl p-6 space-y-5 text-xs">
            {/* Drawer Header */}
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                    {selectedCandidate.id}
                  </span>
                  <span
                    className={`font-mono text-[10px] font-bold px-2 py-0.5 rounded border ${getScoreTone(
                      selectedCandidate.resumeScore
                    )}`}
                  >
                    {selectedCandidate.resumeScore}% Match
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded uppercase border ${
                      selectedCandidate.stage === 'Rejected'
                        ? 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                        : selectedCandidate.stage === 'Hired'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                        : 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                    }`}
                  >
                    {selectedCandidate.stage}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  {selectedCandidate.fullName}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedCandidate.appliedRole} · {selectedCandidate.department}
                </p>
              </div>
              <button
                onClick={() => setSelectedCandidateId(null)}
                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Action Bar */}
            <div className="flex flex-wrap items-center gap-2">
              {canEdit &&
                selectedCandidate.stage !== 'Rejected' &&
                STAGES.indexOf(selectedCandidate.stage) < STAGES.length - 1 && (
                  <button
                    onClick={() => {
                      const nextIdx = STAGES.indexOf(selectedCandidate.stage as Exclude<Candidate['stage'], 'Rejected'>) + 1;
                      if (nextIdx < STAGES.length) {
                        updateCandidateStage(selectedCandidate.id, STAGES[nextIdx]);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                    Move to Next Stage
                  </button>
                )}

              {canEdit && (
                <button
                  onClick={() => setShowScheduleForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  Schedule Interview
                </button>
              )}

              <button
                onClick={() => setShowResumePreview((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold"
              >
                <FileText className="w-3.5 h-3.5 text-emerald-500" />
                {showResumePreview ? 'Hide Resume' : 'View Resume'}
              </button>

              {canReject &&
                (selectedCandidate.stage !== 'Rejected' ? (
                  <button
                    onClick={() => setShowRejectConfirm((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-semibold"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Reject Candidate
                  </button>
                ) : (
                  <button
                    onClick={handleRestoreCandidate}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 font-semibold"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restore to Pipeline
                  </button>
                ))}
            </div>

            {/* Inline Reject Confirm */}
            {showRejectConfirm && (
              <div className="p-3.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800 space-y-2.5">
                <div className="font-bold text-rose-800 dark:text-rose-300">Confirm Candidate Rejection</div>
                <input
                  type="text"
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Enter brief reason (e.g., Compensation mismatch, Technical gap)..."
                  className="w-full px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button
                    onClick={() => setShowRejectConfirm(false)}
                    className="px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleRejectCandidate}
                    className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold"
                  >
                    Confirm Reject
                  </button>
                </div>
              </div>
            )}

            {/* Inline Schedule Interview Form */}
            {showScheduleForm && (
              <form
                onSubmit={handleSaveInterview}
                className="p-4 rounded-xl bg-blue-50/60 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900 space-y-3"
              >
                <div className="font-bold text-slate-900 dark:text-white flex items-center justify-between">
                  <span>Schedule / Update Interview</span>
                  <button
                    type="button"
                    onClick={() => setShowScheduleForm(false)}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                      Interview Type
                    </label>
                    <select
                      value={schedType}
                      onChange={(e) => setSchedType(e.target.value as NonNullable<Candidate['interviewType']>)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      <option value="Technical Interview">Technical Interview</option>
                      <option value="HR Interview">HR Interview</option>
                      <option value="Screening Call">Screening Call</option>
                      <option value="Panel Review">Panel Review</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                      Interviewer
                    </label>
                    <input
                      type="text"
                      value={schedInterviewer}
                      onChange={(e) => setSchedInterviewer(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Date</label>
                    <input
                      type="date"
                      value={schedDate}
                      onChange={(e) => setSchedDate(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Time</label>
                    <input
                      type="text"
                      value={schedTime}
                      onChange={(e) => setSchedTime(e.target.value)}
                      placeholder="11:30 AM"
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Status</label>
                    <select
                      value={schedStatus}
                      onChange={(e) => setSchedStatus(e.target.value as NonNullable<Candidate['interviewStatus']>)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      <option value="Scheduled">Scheduled</option>
                      <option value="Completed">Completed</option>
                      <option value="Rescheduled">Rescheduled</option>
                      <option value="Pending">Pending</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                      Score (out of 10)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="10"
                      value={schedScore}
                      onChange={(e) => setSchedScore(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold"
                  >
                    Save Interview Schedule
                  </button>
                </div>
              </form>
            )}

            {/* Resume Preview Sub-panel */}
            {showResumePreview && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-emerald-500" />
                    {selectedCandidate.resumeFileName || `${selectedCandidate.fullName}_Resume.pdf`}
                  </div>
                  {canExport && (
                    <button
                      onClick={() => handleDownloadResume(selectedCandidate)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px]"
                    >
                      <Download className="w-3 h-3" />
                      Download CV
                    </button>
                  )}
                </div>
                <div className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 text-[11px] text-slate-600 dark:text-slate-300">
                  <div className="font-bold text-slate-900 dark:text-white">
                    {selectedCandidate.fullName} — {selectedCandidate.appliedRole}
                  </div>
                  <div>
                    <strong>Current Organization:</strong> {selectedCandidate.currentCompany || '—'} ·{' '}
                    <strong>Total Experience:</strong> {selectedCandidate.experienceYears} years
                  </div>
                  <div>
                    <strong>Education:</strong> {selectedCandidate.education || 'B.E. / B.Tech'}
                  </div>
                  <div>
                    <strong>Core Competencies:</strong> {selectedCandidate.skills.join(' · ')}
                  </div>
                  <p className="text-slate-500">{selectedCandidate.aiSummary}</p>
                </div>
              </div>
            )}

            {/* Candidate Profile */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3">
              <h4 className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 text-[11px]">
                Candidate Profile
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="truncate">{selectedCandidate.email}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-mono tabular-nums">
                  <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{selectedCandidate.phone}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{selectedCandidate.location || 'Bhubaneswar, Odisha'}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{selectedCandidate.currentCompany || 'Not specified'}</span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <Briefcase className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span className="font-mono tabular-nums">
                    Exp: {selectedCandidate.experienceYears} yrs · Notice: {selectedCandidate.noticePeriodDays} days
                  </span>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 font-mono tabular-nums">
                  <span className="text-slate-400 font-sans">Expected Salary:</span>
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    {formatLPA(selectedCandidate.expectedCtc)}
                  </strong>
                </div>
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 sm:col-span-2">
                  <GraduationCap className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{selectedCandidate.education || 'B.Tech / B.E. Engineering'}</span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-semibold uppercase text-slate-400 mb-1.5">Skills</div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedCandidate.skills.map((sk) => (
                    <span
                      key={sk}
                      className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-[11px] font-medium"
                    >
                      {sk}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* AI / Recruiter Match Score Breakdown */}
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 text-[11px]">
                  Screening & Match Score Breakdown
                </h4>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                  {selectedCandidate.resumeScore}% Overall Match
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { label: 'Skills', val: selectedCandidate.matchBreakdown?.skills ?? selectedCandidate.resumeScore },
                  {
                    label: 'Experience',
                    val: selectedCandidate.matchBreakdown?.experience ?? Math.max(80, selectedCandidate.resumeScore - 2),
                  },
                  {
                    label: 'Education',
                    val: selectedCandidate.matchBreakdown?.education ?? Math.max(82, selectedCandidate.resumeScore - 1),
                  },
                  {
                    label: 'Job Fit',
                    val: selectedCandidate.matchBreakdown?.requirements ?? selectedCandidate.resumeScore,
                  },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700"
                  >
                    <div className="text-[10px] text-slate-400">{m.label}</div>
                    <div className="font-mono font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                      {m.val}%
                    </div>
                  </div>
                ))}
              </div>
              {selectedCandidate.aiSummary && (
                <p className="text-[11px] text-slate-500 pt-1">{selectedCandidate.aiSummary}</p>
              )}
            </div>

            {/* Interview Information */}
            {(selectedCandidate.interviewDate ||
              selectedCandidate.stage === 'Technical Round' ||
              selectedCandidate.stage === 'HR Interview') && (
              <div className="p-4 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-900 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-indigo-500" />
                    {selectedCandidate.interviewType || `${selectedCandidate.stage}`}
                  </h4>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-indigo-100 dark:bg-indigo-900 text-indigo-700 dark:text-indigo-300">
                    {selectedCandidate.interviewStatus || 'Scheduled'}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                  <div>
                    <span className="text-slate-400 block">Interview Date</span>
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {formatShortDate(selectedCandidate.interviewDate)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Interview Time</span>
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {selectedCandidate.interviewTime || '11:30 AM'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Interviewer</span>
                    <strong className="text-slate-900 dark:text-white">
                      {selectedCandidate.interviewer || 'Rajesh Sharma'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Interview Type</span>
                    <strong className="text-slate-900 dark:text-white">
                      {selectedCandidate.interviewType || 'Technical Interview'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Interview Score</span>
                    <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                      {typeof selectedCandidate.interviewScore === 'number'
                        ? `${selectedCandidate.interviewScore} / 10`
                        : 'Pending Evaluation'}
                    </strong>
                  </div>
                </div>
              </div>
            )}

            {/* Recruitment Timeline */}
            <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
              <h4 className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 text-[11px]">
                Recruitment Timeline
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                {STAGES.map((st, idx) => {
                  const currentStageIdx =
                    selectedCandidate.stage === 'Rejected'
                      ? -1
                      : STAGES.indexOf(selectedCandidate.stage as Exclude<Candidate['stage'], 'Rejected'>);
                  const isDone = currentStageIdx > idx;
                  const isCurrent = currentStageIdx === idx;

                  return (
                    <button
                      key={st}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => canEdit && updateCandidateStage(selectedCandidate.id, st)}
                      className={`p-2 rounded-lg border text-left transition-colors ${
                        !canEdit ? 'cursor-default' : ''
                      } ${
                        isCurrent
                          ? 'bg-blue-50 dark:bg-blue-950/60 border-blue-500 text-blue-700 dark:text-blue-300'
                          : isDone
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                          : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700 text-slate-500 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-mono text-[9px] font-bold">0{idx + 1}</span>
                        {isDone && <CheckCircle2 className="w-3 h-3 text-emerald-500" />}
                      </div>
                      <div className="text-[10px] font-bold leading-tight">{st}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Recruiter Notes & Add Note */}
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3">
              <h4 className="font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 text-[11px]">
                Recruiter Notes ({selectedCandidate.notes?.length || 0})
              </h4>

              {canEdit && (
                <form onSubmit={handleAddNote} className="flex gap-2">
                  <input
                    type="text"
                    value={newNoteText}
                    onChange={(e) => setNewNoteText(e.target.value)}
                    placeholder="Add interview feedback or HR note..."
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 text-white font-semibold shrink-0"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    Add Note
                  </button>
                </form>
              )}

              {selectedCandidate.notes && selectedCandidate.notes.length > 0 && (
                <div className="space-y-2">
                  {selectedCandidate.notes.map((n) => (
                    <div
                      key={n.id}
                      className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                    >
                      <div className="flex justify-between text-[10px] text-slate-400 mb-0.5">
                        <strong className="text-slate-700 dark:text-slate-300">{n.author}</strong>
                        <span className="font-mono">{n.timestamp}</span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{n.text}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ADD CANDIDATE MODAL */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <form
            onSubmit={handleCreateCandidate}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-blue-600" />
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">Add New Candidate</h4>
              </div>
              <button type="button" onClick={() => setIsAddModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="e.g. Kiran Deshpande"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Email *</label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="kiran.d@gmail.com"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Phone</label>
                <input
                  type="text"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="+91 98450 11223"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Job Title</label>
                <input
                  type="text"
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Department</label>
                <select
                  value={newDept}
                  onChange={(e) => setNewDept(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="Electrical Engineering & Lab">Electrical Engineering & Lab</option>
                  <option value="Workforce & Field Operations">Workforce & Field Operations</option>
                  <option value="Projects & Engineering">Projects & Engineering</option>
                  <option value="Human Resources & Talent">Human Resources & Talent</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Location</label>
                <input
                  type="text"
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Current Company</label>
                <input
                  type="text"
                  value={newCompany}
                  onChange={(e) => setNewCompany(e.target.value)}
                  placeholder="e.g. ABB India"
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Experience (Yrs)</label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  value={newExp}
                  onChange={(e) => setNewExp(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Expected CTC (₹)</label>
                <input
                  type="number"
                  step="50000"
                  value={newExpectedCtc}
                  onChange={(e) => setNewExpectedCtc(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Initial Stage</label>
                <select
                  value={newStage}
                  onChange={(e) => setNewStage(e.target.value as Exclude<Candidate['stage'], 'Rejected'>)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  {STAGES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Education</label>
                <input
                  type="text"
                  value={newEducation}
                  onChange={(e) => setNewEducation(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">
                  Skills (comma-separated)
                </label>
                <input
                  type="text"
                  value={newSkills}
                  onChange={(e) => setNewSkills(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Notice Period (Days)</label>
                <input
                  type="number"
                  value={newNoticeDays}
                  onChange={(e) => setNewNoticeDays(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="px-4 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold"
              >
                Save Candidate
              </button>
            </div>
          </form>
        </div>
      )}

      {/* AI CV Parser Modal */}
      {isParserModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-5 text-slate-800 dark:text-white">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-emerald-500" />
                <h4 className="font-bold text-sm">Simulated AI CV & Resume Parser</h4>
              </div>
              <button onClick={() => setIsParserModalOpen(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <p className="text-slate-500">
                  Paste candidate text to extract competencies, experience, and job match score.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setResumeText(
                      'Siddharth Kulkarni\nSenior Substation Engineer · 5.5 years experience\nSkills: AutoCAD Electrical, Switchgear, IEC 61850, ETAP, HV Testing\nBhubaneswar, Odisha'
                    )
                  }
                  className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                >
                  Load Sample CV
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                  Resume Raw Text
                </label>
                <textarea
                  rows={5}
                  value={resumeText}
                  onChange={(e) => setResumeText(e.target.value)}
                  placeholder="Paste resume text (e.g. Electrical engineer with 5 years experience in substation relay calibration and IEC standards)..."
                  className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
                />
              </div>

              {parsedResult && (
                <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">{parsedResult.fullName}</span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                      {parsedResult.resumeScore}% Match
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    {parsedResult.appliedRole} · {parsedResult.experienceYears} yrs · {parsedResult.location}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {parsedResult.skills.map((s) => (
                      <span
                        key={s}
                        className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 text-[10px] font-medium"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsParserModalOpen(false)}
                  className="px-4 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700"
                >
                  Cancel
                </button>
                {parsedResult ? (
                  <button
                    type="button"
                    onClick={handleAddParsedCandidate}
                    className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add to Applied Pipeline
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSimulateResumeParse}
                    disabled={isParsing}
                    className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {isParsing ? 'Extracting...' : 'Parse & Score Candidate'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
