import React, { useState, useMemo, useEffect } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import {
  GraduationCap,
  CheckCircle2,
  Clock,
  BookOpen,
  Award,
  PlayCircle,
  Plus,
  Layers,
  Search,
  Users,
  Copy,
  Trash2,
  Edit,
  Calendar,
  FileText,
  Video,
  X,
  ExternalLink,
  Upload,
  Star,
  HelpCircle,
  Sliders,
  UserCheck,
  UserPlus,
  Sparkles,
} from 'lucide-react';
import {
  LearningProgram,
  LMSCourse,
  LMSTrainingSession,
  LearningContentItem,
} from '../../types/hrms';
import { ProgramBuilderModal } from '../common/ProgramBuilderModal';
import { ProgramLearningPlayerModal } from '../common/ProgramLearningPlayerModal';
import { CertificateViewerModal } from '../common/CertificateViewerModal';
import { InteractiveQuizModal } from '../common/InteractiveQuizModal';

type TrainingTab =
  | 'overview'
  | 'courses'
  | 'sessions'
  | 'calendar'
  | 'programs'
  | 'assessments'
  | 'trainers'
  | 'content_vault';

interface TrainingDevelopmentModuleProps {
  initialTab?: TrainingTab;
}

export const TrainingDevelopmentModule: React.FC<TrainingDevelopmentModuleProps> = ({
  initialTab = 'overview',
}) => {
  const {
    activeBranch,
    learningPrograms,
    deleteLearningProgram,
    duplicateLearningProgram,
    lmsCourses,
    lmsTrainers,
    lmsTrainingSessions,
    lmsQuizResults,
    recordLmsQuizResult,
    employees,
    createLMSCourse,
    updateLMSCourse,
    deleteLMSCourse,
    createTrainingSession,
    markTrainingAttendance,
    addTrainer,
    setActiveModule,
    showToast,
  } = useHRMS();

  const { effectiveRole, can, dataScope, currentEmployee, scopedEmployees, scopedBranches } = useRbac();
  const canViewTraining = can('training_development', 'view') || can('lms', 'view');
  const canCreate = can('training_development', 'create') || can('lms', 'create');
  const canEdit =
    can('training_development', 'edit') ||
    can('lms', 'edit') ||
    can('training_development', 'manage') ||
    can('lms', 'manage');
  const canDelete = can('training_development', 'delete') || can('lms', 'delete');

  const [selectedBranch, setSelectedBranch] = useState<string>(activeBranch || 'all');

  useEffect(() => {
    setSelectedBranch(activeBranch || 'all');
  }, [activeBranch]);

  const availableEmployees = useMemo(() => {
    const base = dataScope === 'self' || dataScope === 'team' ? scopedEmployees : employees;
    if (selectedBranch === 'all') return base;
    return base.filter((e) => (e.branchId || e.branch) === selectedBranch);
  }, [dataScope, scopedEmployees, employees, selectedBranch]);

  const [activeTab, setActiveTab] = useState<TrainingTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDepartment, setFilterDepartment] = useState('All');

  // Program Modals
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [selectedProgramToEdit, setSelectedProgramToEdit] = useState<LearningProgram | null>(null);
  const [selectedProgramForPlayer, setSelectedProgramForPlayer] = useState<LearningProgram | null>(null);
  const [selectedProgramForCertificate, setSelectedProgramForCertificate] = useState<LearningProgram | null>(null);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>(
    currentEmployee?.id || availableEmployees[0]?.id || ''
  );

  useEffect(() => {
    if (availableEmployees.length > 0 && !availableEmployees.some((e) => e.id === selectedEmployeeId)) {
      setSelectedEmployeeId(currentEmployee?.id || availableEmployees[0].id);
    }
  }, [availableEmployees, selectedEmployeeId, currentEmployee?.id]);

  // Course Modal
  const [isCourseModalOpen, setIsCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<LMSCourse | null>(null);
  const [courseFormData, setCourseFormData] = useState({
    title: '',
    code: '',
    category: 'Safety' as LMSCourse['category'],
    department: 'Electrical Engineering & Lab',
    durationHours: 3.5,
    modulesCount: 5,
    difficulty: 'Intermediate' as LMSCourse['difficulty'],
    isMandatory: false,
    trainerName: 'Rajesh Sharma',
    status: 'Published' as LMSCourse['status'],
    description: '',
  });

  // Session Modal
  const [isSessionModalOpen, setIsSessionModalOpen] = useState(false);
  const [sessionFormData, setSessionFormData] = useState({
    title: '',
    courseId: '',
    trainerId: '',
    sessionType: 'Classroom Workshop' as LMSTrainingSession['sessionType'],
    date: new Date().toISOString().split('T')[0],
    startTime: '10:00 AM',
    endTime: '12:00 PM',
    location: 'Lightcircle Jaidev Vihar — Training Hall',
    meetingUrl: 'https://meet.google.com/zkc-training',
    maxParticipants: 25,
    department: 'All',
    isMandatory: false,
    status: 'Scheduled' as LMSTrainingSession['status'],
  });

  const [selectedSessionForAttendance, setSelectedSessionForAttendance] = useState<LMSTrainingSession | null>(null);

  // Trainer Modal
  const [isTrainerModalOpen, setIsTrainerModalOpen] = useState(false);
  const [trainerFormData, setTrainerFormData] = useState({
    name: '',
    email: '',
    phone: '',
    designation: 'Senior Lead Specialist',
    department: 'Electrical Engineering & Lab',
    specialties: 'High-Voltage Safety, ISO 17025',
    bio: '',
  });

  // Content Vault Modal
  const [isContentModalOpen, setIsContentModalOpen] = useState(false);
  const [contentFormData, setContentFormData] = useState({
    title: '',
    contentType: 'video' as LearningContentItem['contentType'],
    description: '',
    durationMinutes: 15,
  });

  // Quiz Modal (results persisted per employeeId + courseId + quizId in HRMSContext)
  const [isQuizModalOpen, setIsQuizModalOpen] = useState(false);
  const [activeQuizInfo, setActiveQuizInfo] = useState<{
    title: string;
    passingScore: number;
    id: string;
    courseId: string;
  } | null>(null);

  const selectedEmployee =
    availableEmployees.find((e) => e.id === selectedEmployeeId) || availableEmployees[0];

  const filteredCourses = useMemo(() => {
    return lmsCourses.filter((c) => {
      const q = searchQuery.toLowerCase();
      const matchSearch =
        c.title.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q);
      const matchDept = filterDepartment === 'All' || c.department === filterDepartment;
      return matchSearch && matchDept;
    });
  }, [lmsCourses, searchQuery, filterDepartment]);

  const handleSaveCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseFormData.title || !courseFormData.code) {
      showToast('error', 'Please provide course title and course code.', 'Validation Error');
      return;
    }
    if (editingCourse) {
      updateLMSCourse(editingCourse.id, courseFormData);
    } else {
      createLMSCourse(courseFormData);
    }
    setIsCourseModalOpen(false);
    setEditingCourse(null);
  };

  const handleSaveSession = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionFormData.title || !sessionFormData.date) {
      showToast('error', 'Please provide session title and date.', 'Validation Error');
      return;
    }
    const selectedCourse = lmsCourses.find((c) => c.id === sessionFormData.courseId);
    const selectedTrainer = lmsTrainers.find((t) => t.id === sessionFormData.trainerId);
    const enrolledIds = (
      sessionFormData.department === 'All'
        ? employees
        : employees.filter((e) => e.department === sessionFormData.department || e.id === selectedEmployeeId)
    ).map((e) => e.id);
    createTrainingSession({
      title: sessionFormData.title,
      courseId: sessionFormData.courseId || 'CRS-01',
      courseTitle: selectedCourse ? selectedCourse.title : 'Technical Upskilling Workshop',
      trainerId: sessionFormData.trainerId || 'TRN-01',
      trainerName: selectedTrainer ? selectedTrainer.name : 'Rajesh Sharma',
      sessionType: sessionFormData.sessionType,
      date: sessionFormData.date,
      startTime: sessionFormData.startTime,
      endTime: sessionFormData.endTime,
      location: sessionFormData.location,
      meetingUrl: sessionFormData.meetingUrl,
      maxParticipants: Number(sessionFormData.maxParticipants),
      enrolledEmployeeIds: enrolledIds.length > 0 ? enrolledIds : employees.map((e) => e.id),
      department: sessionFormData.department,
      isMandatory: sessionFormData.isMandatory,
      status: sessionFormData.status,
    });
    setIsSessionModalOpen(false);
  };

  const handleSaveTrainer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trainerFormData.name || !trainerFormData.email) {
      showToast('error', 'Please provide trainer name and email.', 'Validation Error');
      return;
    }
    const matchedEmp = employees.find(
      (emp) => emp.email.toLowerCase() === trainerFormData.email.trim().toLowerCase()
    );
    addTrainer({
      name: matchedEmp?.fullName || trainerFormData.name,
      employeeId: matchedEmp?.id || `EXT-TRN-${Date.now().toString().slice(-4)}`,
      email: trainerFormData.email,
      phone: trainerFormData.phone || matchedEmp?.phone || '+91 98450 12345',
      designation: trainerFormData.designation,
      department: trainerFormData.department,
      specialties: trainerFormData.specialties.split(',').map((s) => s.trim()),
      bio: trainerFormData.bio,
    });
    setIsTrainerModalOpen(false);
  };

  if (!canViewTraining) {
    return (
      <AccessDeniedView
        attemptedPath="/training-development"
        userRoleLabel={effectiveRole.replace(/_/g, ' ')}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#0b1329] via-[#0f1d40] to-[#0b1329] rounded-2xl p-6 text-white border border-slate-800 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-[10px] font-mono tracking-widest text-emerald-400 font-bold bg-emerald-950/80 px-2 py-0.5 rounded border border-emerald-800 uppercase flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-emerald-400" />
              CONTINUOUS SKILL & L&D ACADEMY
            </span>
            <span className="text-xs text-slate-400">· Independent of Employee Onboarding</span>
          </div>
          <h2 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-blue-400" />
            Training & Development
          </h2>
          <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
            Dedicated LMS course catalog, ISO 17025 metrology training workshops, skill assessments, certified instructors, and technical upskilling programs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedBranch}
            onChange={(e) => setSelectedBranch(e.target.value)}
            aria-label="Filter by branch"
            className="px-3 py-2 rounded-xl text-xs font-semibold bg-slate-900/90 text-white border border-slate-700"
          >
            {scopedBranches.length > 1 && <option value="all">All Branches</option>}
            {scopedBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>

          {canCreate && (
            <button
              onClick={() => {
                setSelectedProgramToEdit(null);
                setIsBuilderOpen(true);
              }}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-md flex items-center gap-2 transition-all"
            >
              <Plus className="w-4 h-4" />
              Create Learning Program
            </button>
          )}

          {canCreate && (
            <button
              onClick={() => setIsSessionModalOpen(true)}
              className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md flex items-center gap-2 transition-all"
            >
              <Calendar className="w-4 h-4" />
              Schedule Workshop
            </button>
          )}
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center gap-1.5 overflow-x-auto text-xs font-semibold scrollbar-none">
        {[
          { id: 'overview', label: 'L&D Dashboard', icon: GraduationCap },
          { id: 'courses', label: `Course Library (${lmsCourses.length})`, icon: BookOpen },
          { id: 'sessions', label: `Training Workshops (${lmsTrainingSessions.length})`, icon: Calendar },
          { id: 'calendar', label: 'Training Calendar', icon: Clock },
          { id: 'programs', label: `Learning Programs (${learningPrograms.length})`, icon: Layers },
          { id: 'assessments', label: 'Skill Assessments', icon: HelpCircle },
          { id: 'trainers', label: `Certified Trainers (${lmsTrainers.length})`, icon: Users },
          { id: 'content_vault', label: 'Content Library', icon: Video },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as TrainingTab)}
              className={`px-3 py-2 rounded-xl flex items-center gap-2 whitespace-nowrap transition-all ${
                isActive
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div
              onClick={() => setActiveTab('courses')}
              className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs cursor-pointer hover:border-blue-400 transition-all"
            >
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>PUBLISHED COURSES</span>
                <BookOpen className="w-4 h-4 text-blue-600" />
              </div>
              <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">
                {lmsCourses.filter((c) => c.status === 'Published').length}
              </div>
              <div className="text-[10px] text-blue-600 font-semibold mt-0.5">Safety, Metrology & Statutory</div>
            </div>

            <div
              onClick={() => setActiveTab('sessions')}
              className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs cursor-pointer hover:border-emerald-400 transition-all"
            >
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>SCHEDULED WORKSHOPS</span>
                <Calendar className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
                {lmsTrainingSessions.filter((s) => s.status === 'Scheduled').length}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">Upcoming Instructor Sessions</div>
            </div>

            <div
              onClick={() => setActiveTab('programs')}
              className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs cursor-pointer hover:border-indigo-400 transition-all"
            >
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>LEARNING PROGRAMS</span>
                <Layers className="w-4 h-4 text-indigo-600" />
              </div>
              <div className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1">
                {learningPrograms.length}
              </div>
              <div className="text-[10px] text-indigo-600 font-semibold mt-0.5">Continuous Upskilling Tracks</div>
            </div>

            <div
              onClick={() => setActiveTab('trainers')}
              className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs cursor-pointer hover:border-amber-400 transition-all"
            >
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                <span>CERTIFIED TRAINERS</span>
                <Users className="w-4 h-4 text-amber-500" />
              </div>
              <div className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">
                {lmsTrainers.length}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">NABL & Safety Faculty</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-emerald-600" />
                  Upcoming Training Sessions
                </h3>
                <button
                  onClick={() => setActiveTab('sessions')}
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  Manage All
                </button>
              </div>
              <div className="space-y-3">
                {lmsTrainingSessions.map((session) => (
                  <div
                    key={session.id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 text-xs flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">{session.title}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {session.date} · {session.startTime} · Trainer: <strong>{session.trainerName}</strong>
                      </div>
                    </div>
                    <button
                      onClick={() => setSelectedSessionForAttendance(session)}
                      className="px-2.5 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 font-semibold text-[11px] shrink-0"
                    >
                      Attendance ({session.attendedEmployeeIds?.length || 0})
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Award className="w-4 h-4 text-purple-600" />
                  Technical Certifications & Skill Tracks
                </h3>
                <select
                  disabled={dataScope === 'self'}
                  value={selectedEmployeeId}
                  onChange={(e) => setSelectedEmployeeId(e.target.value)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs disabled:opacity-70"
                >
                  {availableEmployees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName} ({e.employeeCode})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2.5 text-xs">
                {learningPrograms.map((prog) => (
                  <div
                    key={prog.id}
                    className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-slate-900 dark:text-white">{prog.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {prog.stages.length} Modules · {prog.durationDays} Days
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => setSelectedProgramForPlayer(prog)}
                        className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-[11px] flex items-center gap-1"
                      >
                        <PlayCircle className="w-3.5 h-3.5" />
                        Launch
                      </button>
                      <button
                        onClick={() => setSelectedProgramForCertificate(prog)}
                        className="px-2.5 py-1.5 rounded-lg bg-purple-50 dark:bg-purple-950 text-purple-700 dark:text-purple-300 font-semibold text-[11px]"
                      >
                        Certificate
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* COURSE LIBRARY */}
      {activeTab === 'courses' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-1">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search courses..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
              <select
                value={filterDepartment}
                onChange={(e) => setFilterDepartment(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
              >
                <option value="All">All Departments</option>
                <option value="Electrical Engineering & Lab">Electrical Engineering & Lab</option>
                <option value="Quality, NABL & Calibration">Quality, NABL & Calibration</option>
                <option value="Human Resources & Statutory">Human Resources & Statutory</option>
                <option value="Field Telemetry & Inspection">Field Telemetry & Inspection</option>
              </select>
            </div>

            {canCreate && (
              <button
                onClick={() => {
                  setEditingCourse(null);
                  setCourseFormData({
                    title: '',
                    code: `CRS-${Date.now().toString().slice(-4)}`,
                    category: 'Safety',
                    department: 'Electrical Engineering & Lab',
                    durationHours: 3.0,
                    modulesCount: 4,
                    difficulty: 'Intermediate',
                    isMandatory: false,
                    trainerName: 'Rajesh Sharma',
                    status: 'Published',
                    description: '',
                  });
                  setIsCourseModalOpen(true);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white shadow-xs flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Create Course
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredCourses.map((course) => (
              <div
                key={course.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-4 text-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-600 border border-blue-200 dark:border-blue-900">
                      {course.code}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded uppercase bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
                      {course.status}
                    </span>
                  </div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white leading-snug">{course.title}</h4>
                  <p className="text-slate-500 text-[11px] mt-1.5 line-clamp-2">{course.description}</p>
                  <div className="grid grid-cols-3 gap-1.5 bg-slate-50 dark:bg-slate-800/50 p-2.5 rounded-xl mt-3 text-[11px]">
                    <div>
                      <div className="text-[9px] text-slate-400">Duration</div>
                      <div className="font-semibold">{course.durationHours} hrs</div>
                    </div>
                    <div>
                      <div className="text-[9px] text-slate-400">Modules</div>
                      <div className="font-semibold">{course.modulesCount} lessons</div>
                    </div>
                    <div>
                      <div className="text-[9px] text-slate-400">Level</div>
                      <div className="font-semibold">{course.difficulty}</div>
                    </div>
                  </div>
                </div>

                {(canEdit || canDelete) && (
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                    {canEdit ? (
                      <button
                        onClick={() => {
                          setEditingCourse(course);
                          setCourseFormData({
                            title: course.title,
                            code: course.code,
                            category: course.category,
                            department: course.department,
                            durationHours: course.durationHours,
                            modulesCount: course.modulesCount,
                            difficulty: course.difficulty,
                            isMandatory: course.isMandatory,
                            trainerName: course.trainerName,
                            status: course.status,
                            description: course.description,
                          });
                          setIsCourseModalOpen(true);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-[11px] flex items-center gap-1"
                      >
                        <Edit className="w-3.5 h-3.5" />
                        Edit
                      </button>
                    ) : (
                      <span />
                    )}
                    {canDelete && (
                      <button
                        onClick={() => deleteLMSCourse(course.id)}
                        className="p-1.5 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600"
                        title="Delete Course"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TRAINING WORKSHOPS & CALENDAR */}
      {(activeTab === 'sessions' || activeTab === 'calendar') && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {activeTab === 'calendar' ? 'Training Calendar' : 'Scheduled Training Workshops'}
              </h3>
              <p className="text-xs text-slate-500">Instructor-led lab practicals, safety refreshers, and virtual webinars.</p>
            </div>
            {canCreate && (
              <button
                onClick={() => setIsSessionModalOpen(true)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Schedule Workshop
              </button>
            )}
          </div>

          {activeTab === 'calendar' && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-4">
              <div className="grid grid-cols-7 gap-2 text-center text-xs">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
                  <div key={d} className="py-1 font-bold text-slate-400 uppercase text-[10px]">
                    {d}
                  </div>
                ))}
                {Array.from({ length: 31 }, (_, i) => i + 1).map((date) => {
                  const dateStr = `2026-03-${String(date).padStart(2, '0')}`;
                  const sessionsOnDate = lmsTrainingSessions.filter((s) => s.date === dateStr);
                  return (
                    <div
                      key={date}
                      className={`min-h-[80px] p-2 rounded-xl border text-left ${
                        sessionsOnDate.length > 0
                          ? 'border-indigo-300 bg-indigo-50/40 dark:bg-indigo-950/30'
                          : 'border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/20'
                      }`}
                    >
                      <span className="font-mono text-xs font-bold">{date}</span>
                      <div className="space-y-1 mt-1">
                        {sessionsOnDate.map((s) => (
                          <div
                            key={s.id}
                            onClick={() => setSelectedSessionForAttendance(s)}
                            className="p-1 rounded bg-indigo-600 text-white text-[9px] font-bold truncate cursor-pointer"
                          >
                            {s.startTime} · {s.title}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {lmsTrainingSessions.map((session) => (
              <div
                key={session.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3 text-xs"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950 text-blue-600">
                      {session.sessionType}
                    </span>
                    <h4 className="font-bold text-base text-slate-900 dark:text-white mt-1">{session.title}</h4>
                    <div className="text-xs text-slate-500">Course: {session.courseTitle}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700">
                    {session.status}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl">
                  <div>
                    <div className="text-[10px] text-slate-400">Date & Time</div>
                    <div className="font-semibold">
                      {session.date} ({session.startTime})
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Trainer</div>
                    <div className="font-semibold">{session.trainerName}</div>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                  {session.meetingUrl ? (
                    <a
                      href={session.meetingUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-emerald-600 font-semibold flex items-center gap-1 hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Join Meeting
                    </a>
                  ) : (
                    <span className="text-slate-400">{session.location}</span>
                  )}
                  <button
                    onClick={() => setSelectedSessionForAttendance(session)}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold flex items-center gap-1"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    Attendance ({session.attendedEmployeeIds?.length || 0})
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* LEARNING PROGRAMS */}
      {activeTab === 'programs' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {learningPrograms.map((prog) => (
            <div
              key={prog.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-4 text-xs"
            >
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-mono text-[10px] font-bold text-blue-600 bg-blue-50 dark:bg-blue-950 px-2 py-0.5 rounded">
                    {prog.code}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">{prog.version}</span>
                </div>
                <h4 className="font-bold text-base text-slate-900 dark:text-white">{prog.name}</h4>
                <p className="text-slate-500 mt-1">{prog.description}</p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  {canEdit && (
                    <button
                      onClick={() => {
                        setSelectedProgramToEdit(prog);
                        setIsBuilderOpen(true);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-semibold flex items-center gap-1"
                    >
                      <Edit className="w-3.5 h-3.5" />
                      Program Builder
                    </button>
                  )}
                  <button
                    onClick={() => setSelectedProgramForPlayer(prog)}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold flex items-center gap-1"
                  >
                    <PlayCircle className="w-3.5 h-3.5 text-blue-500" />
                    Launch Player
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setSelectedProgramForCertificate(prog)}
                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Certificate"
                  >
                    <Award className="w-4 h-4 text-purple-600" />
                  </button>
                  {canCreate && (
                    <button
                      onClick={() => duplicateLearningProgram(prog.id)}
                      className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Clone"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  )}
                  {canDelete && (
                    <button
                      onClick={() => deleteLearningProgram(prog.id)}
                      className="p-1.5 rounded-lg hover:bg-red-50 text-slate-400 hover:text-red-600"
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ASSESSMENTS */}
      {activeTab === 'assessments' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Sliders className="w-4 h-4 text-purple-600" />
                Technical Skill Assessments & Certification Exams
              </h4>
              <p className="text-slate-500 text-[11px] mt-0.5">
                Optional continuous upskilling assessments managed under Training & Development.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {[
              { id: 'quiz-1', title: 'Arc Flash Boundary & NFPA 70E Protocol Quiz', pass: 80, desc: 'Safe approach boundaries and PPE categories.' },
              { id: 'quiz-2', title: 'ISO 17025 Metrology Calibration Standards Exam', pass: 85, desc: 'Measurement uncertainty estimation and traceability.' },
            ].map((q) => {
              const targetCourseId = lmsCourses[0]?.id || `CRS-${q.id}`;
              const persistedResult = selectedEmployee
                ? lmsQuizResults.find(
                    (r) => r.employeeId === selectedEmployee.id && r.quizId === q.id
                  )
                : undefined;
              const score = persistedResult?.score;
              return (
                <div
                  key={q.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between gap-4"
                >
                  <div>
                    <div className="font-bold text-sm text-slate-900 dark:text-white">{q.title}</div>
                    <p className="text-slate-500 text-[11px]">{q.desc}</p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {score !== undefined && (
                      <span className="font-mono font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950 px-2.5 py-1 rounded">
                        {score}%
                      </span>
                    )}
                    <button
                      onClick={() => {
                        setActiveQuizInfo({
                          id: q.id,
                          courseId: targetCourseId,
                          title: q.title,
                          passingScore: q.pass,
                        });
                        setIsQuizModalOpen(true);
                      }}
                      className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold flex items-center gap-1.5"
                    >
                      <PlayCircle className="w-3.5 h-3.5" />
                      Launch Assessment
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TRAINERS */}
      {activeTab === 'trainers' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Certified Trainers Directory</h3>
            {canCreate && (
              <button
                onClick={() => setIsTrainerModalOpen(true)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1.5"
              >
                <UserPlus className="w-4 h-4" />
                Register Trainer
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {lmsTrainers.map((trainer) => (
              <div
                key={trainer.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3 text-xs"
              >
                <div className="flex items-center gap-2">
                  <div className="w-10 h-10 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center">
                    {trainer.name.split(' ').map((n) => n[0]).join('')}
                  </div>
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">{trainer.name}</div>
                    <div className="text-[11px] text-slate-400">{trainer.department}</div>
                  </div>
                </div>
                <p className="text-slate-500 text-[11px] line-clamp-2">{trainer.expertise || trainer.bio}</p>
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                    <strong>{trainer.rating || 5.0}</strong>
                  </span>
                  <span>{trainer.activeSessionsCount} Active Sessions</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* CONTENT VAULT */}
      {activeTab === 'content_vault' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Training Content Library</h3>
              <p className="text-xs text-slate-500">Training videos, ISO manuals, and technical test guides.</p>
            </div>
            {canCreate && (
              <button
                onClick={() => setIsContentModalOpen(true)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white flex items-center gap-1.5"
              >
                <Upload className="w-4 h-4" />
                Upload Training Asset
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
              <div className="flex items-center gap-2 text-blue-600 font-bold text-sm">
                <Video className="w-4 h-4" />
                Technical Video Lessons
              </div>
              <p className="text-xs text-slate-500">High-voltage testing & equipment calibration training recordings.</p>
            </div>
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
              <div className="flex items-center gap-2 text-emerald-600 font-bold text-sm">
                <FileText className="w-4 h-4" />
                ISO Standard Manuals
              </div>
              <p className="text-xs text-slate-500">Reference standards, SOPs, and Indian Electricity Rules manuals.</p>
            </div>
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-2">
              <div className="flex items-center gap-2 text-purple-600 font-bold text-sm">
                <CheckCircle2 className="w-4 h-4" />
                Assessment Question Banks
              </div>
              <p className="text-xs text-slate-500">Automated competency tests for upskilling and recertification.</p>
            </div>
          </div>
        </div>
      )}

      {/* MODALS */}
      {isBuilderOpen && (
        <ProgramBuilderModal
          isOpen={isBuilderOpen}
          onClose={() => {
            setIsBuilderOpen(false);
            setSelectedProgramToEdit(null);
          }}
          programToEdit={selectedProgramToEdit}
        />
      )}

      {selectedProgramForPlayer && (
        <ProgramLearningPlayerModal
          isOpen={Boolean(selectedProgramForPlayer)}
          onClose={() => setSelectedProgramForPlayer(null)}
          program={selectedProgramForPlayer}
          onProgramCompleted={() => showToast('success', 'Course module completed.', 'Course Completed')}
        />
      )}

      {selectedProgramForCertificate && selectedEmployee && (
        <CertificateViewerModal
          isOpen={Boolean(selectedProgramForCertificate)}
          onClose={() => setSelectedProgramForCertificate(null)}
          program={selectedProgramForCertificate}
          employeeName={selectedEmployee.fullName}
          employeeCode={selectedEmployee.employeeCode}
        />
      )}

      <InteractiveQuizModal
        isOpen={isQuizModalOpen}
        onClose={() => setIsQuizModalOpen(false)}
        title={activeQuizInfo?.title || 'Technical Safety Quiz'}
        passingScore={activeQuizInfo?.passingScore || 80}
        onComplete={(score) => {
          if (activeQuizInfo && selectedEmployee) {
            recordLmsQuizResult({
              employeeId: selectedEmployee.id,
              courseId: activeQuizInfo.courseId,
              quizId: activeQuizInfo.id,
              quizTitle: activeQuizInfo.title,
              score,
              passingScore: activeQuizInfo.passingScore,
            });
          }
        }}
      />

      {isCourseModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 max-w-lg w-full shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingCourse ? 'Edit Training Course' : 'Create Training Course'}
              </h3>
              <button onClick={() => setIsCourseModalOpen(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSaveCourse} className="space-y-3">
              <input
                type="text"
                value={courseFormData.title}
                onChange={(e) => setCourseFormData({ ...courseFormData, title: e.target.value })}
                placeholder="Course Title"
                required
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  value={courseFormData.code}
                  onChange={(e) => setCourseFormData({ ...courseFormData, code: e.target.value })}
                  placeholder="Course Code"
                  required
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
                <select
                  value={courseFormData.category}
                  onChange={(e) => setCourseFormData({ ...courseFormData, category: e.target.value as LMSCourse['category'] })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="Safety">Safety</option>
                  <option value="Metrology">Metrology</option>
                  <option value="Statutory">Statutory</option>
                  <option value="Operations">Operations</option>
                </select>
              </div>
              <textarea
                rows={3}
                value={courseFormData.description}
                onChange={(e) => setCourseFormData({ ...courseFormData, description: e.target.value })}
                placeholder="Course description..."
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setIsCourseModalOpen(false)} className="px-4 py-2 rounded-xl border">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold">
                  Save Course
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isSessionModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 max-w-lg w-full shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Schedule Training Workshop</h3>
              <button onClick={() => setIsSessionModalOpen(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSaveSession} className="space-y-3">
              <input
                type="text"
                value={sessionFormData.title}
                onChange={(e) => setSessionFormData({ ...sessionFormData, title: e.target.value })}
                placeholder="Workshop Title"
                required
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="date"
                  value={sessionFormData.date}
                  onChange={(e) => setSessionFormData({ ...sessionFormData, date: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <input
                  type="text"
                  value={sessionFormData.location}
                  onChange={(e) => setSessionFormData({ ...sessionFormData, location: e.target.value })}
                  placeholder="Venue"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setIsSessionModalOpen(false)} className="px-4 py-2 rounded-xl border">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold">
                  Schedule
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedSessionForAttendance && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 max-w-lg w-full shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">{selectedSessionForAttendance.title} — Attendance</h3>
              <button onClick={() => setSelectedSessionForAttendance(null)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {availableEmployees.slice(0, 10).map((emp) => {
                const attended = selectedSessionForAttendance.attendedEmployeeIds?.includes(emp.id);
                return (
                  <div
                    key={emp.id}
                    onClick={() => canEdit && markTrainingAttendance(selectedSessionForAttendance.id, emp.id, !attended)}
                    className={`p-3 rounded-xl border flex items-center justify-between ${canEdit ? 'cursor-pointer' : 'cursor-default opacity-80'}`}
                  >
                    <span className="font-bold">{emp.fullName}</span>
                    <input type="checkbox" disabled={!canEdit} checked={Boolean(attended)} onChange={() => {}} />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {isTrainerModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Register Trainer</h3>
              <button onClick={() => setIsTrainerModalOpen(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSaveTrainer} className="space-y-3">
              <input
                type="text"
                value={trainerFormData.name}
                onChange={(e) => setTrainerFormData({ ...trainerFormData, name: e.target.value })}
                placeholder="Trainer Full Name"
                required
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <input
                type="email"
                value={trainerFormData.email}
                onChange={(e) => setTrainerFormData({ ...trainerFormData, email: e.target.value })}
                placeholder="Email"
                required
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setIsTrainerModalOpen(false)} className="px-4 py-2 rounded-xl border">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold">
                  Save Trainer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isContentModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Upload Training Asset</h3>
              <button onClick={() => setIsContentModalOpen(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <input
              type="text"
              value={contentFormData.title}
              onChange={(e) => setContentFormData({ ...contentFormData, title: e.target.value })}
              placeholder="Asset Title"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setIsContentModalOpen(false)} className="px-4 py-2 rounded-xl border">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  showToast('success', 'Training asset indexed in Training & Development Library.', 'Uploaded');
                  setIsContentModalOpen(false);
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold"
              >
                Upload Asset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
