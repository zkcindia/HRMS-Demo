import React, { useEffect, useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import { ProjectPriority, ProjectStatus } from '../../types/fieldOperations';
import {
  checkTaskDependenciesMet,
  computeProjectProgress,
  getNormalizedTaskStatus,
} from '../../utils/fieldOperationsEngine';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  FileText,
  FolderKanban,
  HardDrive,
  Kanban,
  Link2,
  MapPin,
  Pause,
  Play,
  Plus,
  Search,
  Square,
  Users,
  Wrench,
  X,
} from 'lucide-react';

export const TasksProjectsModule: React.FC = () => {
  const {
    employees,
    projects,
    projectDocuments,
    tasks,
    sites,
    siteVisits,
    electricalTools,
    assets,
    gpsTelemetry,
    workActivities,
    createProject,
    addProjectMilestone,
    updateProjectMilestone,
    addProjectDocument,
    createTask,
    updateTaskStatus,
    controlTaskTimer,
    setActiveModule,
    showToast,
  } = useHRMS();

  const {
    can,
    effectiveRole,
    dataScope,
    currentEmployee,
    scopedEmployees,
    scopedEmployeeIds,
    isEmployeeInScope,
    isOwnRecord,
  } = useRbac();

  const canViewModule = can('tasks_projects', 'view');
  const canCreateTask = can('tasks_projects', 'create');
  const canEditTask = can('tasks_projects', 'edit');
  const canManageProjects = can('tasks_projects', 'manage');
  const canEditProjectDocs = canEditTask || canManageProjects;
  const canOpenSiteVisits = can('site_visits', 'view');
  const todayStr = '2026-11-12';

  const availableEmployees = useMemo(
    () => (dataScope === 'self' || dataScope === 'team' ? scopedEmployees : employees),
    [dataScope, scopedEmployees, employees]
  );

  const scopedProjects = useMemo(() => {
    if (dataScope !== 'self' && dataScope !== 'team') return projects;
    return projects.filter((p) => {
      if (scopedEmployeeIds.has(p.managerId)) return true;
      if (p.teamEmployeeIds.some((id) => scopedEmployeeIds.has(id))) return true;
      return tasks.some(
        (t) =>
          (t.projectId === p.id || t.project.toLowerCase() === p.name.toLowerCase()) &&
          isEmployeeInScope(t.assigneeId, t.assigneeName)
      );
    });
  }, [projects, tasks, dataScope, scopedEmployeeIds, isEmployeeInScope]);

  const scopedTasks = useMemo(() => {
    if (dataScope !== 'self' && dataScope !== 'team') return tasks;
    return tasks.filter((t) => isEmployeeInScope(t.assigneeId, t.assigneeName));
  }, [tasks, dataScope, isEmployeeInScope]);

  const [activeTab, setActiveTab] = useState<'projects' | 'tasks' | 'milestones_docs'>('projects');
  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    scopedProjects[3]?.id || scopedProjects[0]?.id || projects[0]?.id || ''
  );
  const [detailSubTab, setDetailSubTab] = useState<
    'overview' | 'employees' | 'tasks' | 'sites' | 'tools' | 'assets' | 'visits' | 'gps' | 'documents' | 'timeline'
  >('overview');

  // Task Filters
  const [taskSearch, setTaskSearch] = useState('');
  const [taskProjectFilter, setTaskProjectFilter] = useState('all');
  const [taskStatusFilter, setTaskStatusFilter] = useState('all');

  // Create Project Modal
  const [isNewProjectOpen, setIsNewProjectOpen] = useState(false);
  const [projForm, setProjForm] = useState({
    code: 'ZKC-TRN-2026-05',
    name: '',
    client: '',
    description: '',
    managerId: employees[0]?.id || 'EMP-1001',
    startDate: '2026-11-12',
    endDate: '2026-12-30',
    budget: 1500000,
    priority: 'High' as ProjectPriority,
    status: 'Active' as ProjectStatus,
    siteIds: [sites[0]?.id || 'SITE-01'],
  });

  // Create Task Modal
  const [isNewTaskOpen, setIsNewTaskOpen] = useState(false);
  const [taskForm, setTaskForm] = useState({
    title: '',
    projectId: scopedProjects[0]?.id || projects[3]?.id || projects[0]?.id || '',
    assigneeId: currentEmployee?.id || availableEmployees[0]?.id || 'EMP-1008',
    priority: 'High' as 'Urgent' | 'High' | 'Medium' | 'Low',
    startDate: '2026-11-12',
    dueDate: '2026-11-20',
    estimatedHours: 8,
    siteId: sites[3]?.id || sites[0]?.id || '',
    description: '',
    dependencies: [] as string[],
  });

  // New Milestone & Document state
  const [newMilestoneName, setNewMilestoneName] = useState('');
  const [newMilestoneDue, setNewMilestoneDue] = useState('2026-12-01');
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocCategory, setNewDocCategory] = useState<
    'Project Document' | 'Drawing' | 'Site Photo' | 'Report' | 'Work Order' | 'Customer Document' | 'Inspection Document'
  >('Drawing');

  useEffect(() => {
    if (scopedProjects.length > 0 && !scopedProjects.some((p) => p.id === selectedProjectId)) {
      setSelectedProjectId(scopedProjects[0].id);
    }
  }, [scopedProjects, selectedProjectId]);

  useEffect(() => {
    if (availableEmployees.length > 0 && !availableEmployees.some((e) => e.id === taskForm.assigneeId)) {
      setTaskForm((prev) => ({
        ...prev,
        assigneeId: currentEmployee?.id || availableEmployees[0].id,
      }));
    }
  }, [availableEmployees, currentEmployee, taskForm.assigneeId]);

  const selectedProject = scopedProjects.find((p) => p.id === selectedProjectId) || scopedProjects[0];

  // Cross-module resources linked to the selected project
  const projectResources = useMemo(() => {
    if (!selectedProject) {
      return {
        empList: [],
        projTasks: [],
        projSites: [],
        projTools: [],
        projAssets: [],
        projVisits: [],
        projGps: [],
        projDocs: [],
        projTimeline: [],
        progress: 0,
      };
    }
    const allProjTasks = tasks.filter(
      (t) => t.projectId === selectedProject.id || t.project.toLowerCase() === selectedProject.name.toLowerCase()
    );
    const projTasks =
      dataScope === 'self' || dataScope === 'team'
        ? allProjTasks.filter((t) => isEmployeeInScope(t.assigneeId, t.assigneeName))
        : allProjTasks;
    const empIds = new Set<string>([
      selectedProject.managerId,
      ...selectedProject.teamEmployeeIds,
      ...projTasks.map((t) => t.assigneeId),
    ]);
    const empList = employees.filter(
      (e) => empIds.has(e.id) && (dataScope === 'self' || dataScope === 'team' ? isEmployeeInScope(e.id, e.fullName) : true)
    );
    const projSites = sites.filter(
      (s) => selectedProject.siteIds.includes(s.id) || s.linkedProjectIds.includes(selectedProject.id)
    );
    const projTools = electricalTools.filter((t) => t.assignedProjectId === selectedProject.id);
    const projAssets = assets.filter((a) => a.assignedProjectId === selectedProject.id);
    const projVisits = siteVisits.filter(
      (v) =>
        v.projectId === selectedProject.id &&
        (dataScope === 'self' || dataScope === 'team' ? isEmployeeInScope(v.employeeId, v.employeeName) : true)
    );
    const projGps = gpsTelemetry.filter(
      (g) =>
        (g.currentProjectId === selectedProject.id || empIds.has(g.employeeId)) &&
        (dataScope === 'self' || dataScope === 'team' ? isEmployeeInScope(g.employeeId) : true)
    );
    const projDocs = projectDocuments.filter((d) => d.projectId === selectedProject.id);
    const projTimeline = workActivities.filter(
      (a) =>
        a.projectId === selectedProject.id &&
        (dataScope === 'self' || dataScope === 'team' ? isEmployeeInScope(a.employeeId, a.employeeName) : true)
    );
    const progress = computeProjectProgress(selectedProject, tasks);

    return { empList, projTasks, projSites, projTools, projAssets, projVisits, projGps, projDocs, projTimeline, progress };
  }, [
    selectedProject,
    tasks,
    employees,
    sites,
    electricalTools,
    assets,
    siteVisits,
    gpsTelemetry,
    projectDocuments,
    workActivities,
    dataScope,
    isEmployeeInScope,
  ]);

  const filteredTasks = useMemo(() => {
    return scopedTasks.filter((t) => {
      if (taskProjectFilter !== 'all' && t.projectId !== taskProjectFilter) return false;
      const norm = getNormalizedTaskStatus(t, todayStr);
      if (taskStatusFilter !== 'all' && norm !== taskStatusFilter) return false;
      if (taskSearch.trim()) {
        const q = taskSearch.toLowerCase();
        return (
          t.id.toLowerCase().includes(q) ||
          t.title.toLowerCase().includes(q) ||
          t.assigneeName.toLowerCase().includes(q) ||
          t.project.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [scopedTasks, taskProjectFilter, taskStatusFilter, taskSearch]);

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    const mgr = employees.find((e) => e.id === projForm.managerId) || employees[0];
    const created = createProject({
      ...projForm,
      managerName: mgr.fullName,
      teamEmployeeIds: [mgr.id, 'EMP-1008'],
      milestones: [],
    });
    setSelectedProjectId(created.id);
    setIsNewProjectOpen(false);
    setProjForm((p) => ({ ...p, name: '', client: '', description: '' }));
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    const proj = projects.find((p) => p.id === taskForm.projectId) || projects[0];
    const emp = employees.find((e) => e.id === taskForm.assigneeId) || employees[0];
    createTask({
      title: taskForm.title,
      project: proj.name,
      projectId: proj.id,
      assigneeId: emp.id,
      assigneeName: emp.fullName,
      priority: taskForm.priority,
      status: 'Not Started',
      startDate: taskForm.startDate,
      dueDate: taskForm.dueDate,
      loggedHours: 0,
      estimatedHours: taskForm.estimatedHours,
      siteId: taskForm.siteId,
      description: taskForm.description,
      dependencies: taskForm.dependencies,
    });
    setIsNewTaskOpen(false);
    setTaskForm((p) => ({ ...p, title: '', description: '', dependencies: [] }));
  };

  const handleAddMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject || !newMilestoneName.trim()) return;
    const mgr = employees.find((e) => e.id === selectedProject.managerId) || employees[0];
    addProjectMilestone(selectedProject.id, {
      name: newMilestoneName.trim(),
      dueDate: newMilestoneDue,
      status: 'Pending',
      completionPercentage: 0,
      responsibleEmployeeId: mgr.id,
      responsibleEmployeeName: mgr.fullName,
    });
    setNewMilestoneName('');
  };

  const handleAddDocument = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject || !newDocTitle.trim()) return;
    addProjectDocument({
      title: newDocTitle.trim(),
      category: newDocCategory,
      projectId: selectedProject.id,
      fileName: `${newDocTitle.trim().toLowerCase().replace(/\s+/g, '_')}.pdf`,
      fileUrl: '#local-document',
      uploadedBy: effectiveRole.replace(/_/g, ' '),
    });
    setNewDocTitle('');
  };

  if (!canViewModule) {
    return (
      <AccessDeniedView
        attemptedPath="/tasks-projects"
        userRoleLabel={effectiveRole.replace(/_/g, ' ')}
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
            <span className="text-[10px] font-mono tracking-widest text-blue-600 dark:text-blue-400 font-bold bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-800">
              PROJECTS · TASKS · DEPENDENCIES · LIVE TIME TRACKING
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Kanban className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            Projects Portfolio & Interconnected Tasks Hub
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Central project command linking assigned staff, prerequisite task chains, live timers, sites, issued tools, assets, GPS & site visits
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {canManageProjects && (
            <button
              onClick={() => setIsNewProjectOpen(true)}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4 text-blue-600" />
              New Project
            </button>
          )}
          {(canCreateTask || canManageProjects) && (
            <button
              onClick={() => setIsNewTaskOpen(true)}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1.5 shadow-xs"
            >
              <Plus className="w-4 h-4" />
              New Task
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-slate-200 dark:border-slate-800 text-xs">
        {[
          { id: 'projects', label: `1. Projects & Unified 360° View (${scopedProjects.length})`, icon: FolderKanban },
          { id: 'tasks', label: `2. Tasks Board, Dependencies & Timers (${scopedTasks.length})`, icon: Kanban },
          { id: 'milestones_docs', label: '3. Milestones & Project Documents', icon: FileText },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id as any)}
              className={`px-3.5 py-2 rounded-lg font-bold whitespace-nowrap flex items-center gap-1.5 transition-colors ${
                activeTab === t.id
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: PROJECTS PORTFOLIO & UNIFIED PROJECT VIEW */}
      {activeTab === 'projects' && (
        <div className="space-y-5">
          {/* Project Cards Selector */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            {scopedProjects.map((proj) => {
              const pct = computeProjectProgress(proj, tasks);
              const isSelected = selectedProject?.id === proj.id;
              return (
                <button
                  key={proj.id}
                  onClick={() => setSelectedProjectId(proj.id)}
                  className={`text-left p-4 rounded-2xl border transition-all space-y-2.5 ${
                    isSelected
                      ? 'bg-emerald-50/40 dark:bg-emerald-950/30 border-emerald-500 shadow-sm'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-blue-400'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] font-bold text-blue-600">{proj.code}</span>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-bold text-[10px]">
                      {proj.status}
                    </span>
                  </div>
                  <div className="font-bold text-sm text-slate-900 dark:text-white leading-snug">{proj.name}</div>
                  <div className="text-[11px] text-slate-500">{proj.client} · Mgr: {proj.managerName}</div>
                  <div className="space-y-1 pt-1">
                    <div className="flex justify-between font-mono text-[11px]">
                      <span>Auto Progress</span>
                      <strong className="text-emerald-600">{pct}%</strong>
                    </div>
                    <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Unified Project 360 Detail Panel */}
          {selectedProject && (
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 text-xs">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-blue-600">{selectedProject.code}</span>
                    <span className="font-bold text-base text-slate-900 dark:text-white">{selectedProject.name}</span>
                  </div>
                  <p className="text-slate-500 mt-0.5">{selectedProject.description}</p>
                </div>
                <div className="flex flex-wrap gap-3 font-mono tabular-nums text-[11px]">
                  <div className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                    Budget: <strong>₹{selectedProject.budget.toLocaleString('en-IN')}</strong>
                  </div>
                  <div className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                    Completion: <strong>{projectResources.progress}%</strong>
                  </div>
                </div>
              </div>

              {/* 9 Resource Sub-Tabs + Unified Timeline */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {[
                  { id: 'overview', label: '9-Panel Summary' },
                  { id: 'employees', label: `Employees (${projectResources.empList.length})` },
                  { id: 'tasks', label: `Tasks (${projectResources.projTasks.length})` },
                  { id: 'sites', label: `Sites (${projectResources.projSites.length})` },
                  { id: 'tools', label: `Tools (${projectResources.projTools.length})` },
                  { id: 'assets', label: `Assets (${projectResources.projAssets.length})` },
                  { id: 'visits', label: `Visits (${projectResources.projVisits.length})` },
                  { id: 'gps', label: `GPS (${projectResources.projGps.length})` },
                  { id: 'documents', label: `Docs (${projectResources.projDocs.length})` },
                  { id: 'timeline', label: `Unified Timeline (${projectResources.projTimeline.length})` },
                ].map((sub) => (
                  <button
                    key={sub.id}
                    onClick={() => setDetailSubTab(sub.id as any)}
                    className={`px-3 py-1.5 rounded-lg font-semibold whitespace-nowrap ${
                      detailSubTab === sub.id
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>

              {detailSubTab === 'overview' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { label: 'Assigned Employees', val: projectResources.empList.length, tab: 'employees' },
                    { label: 'Linked Tasks', val: projectResources.projTasks.length, tab: 'tasks' },
                    { label: 'Project Sites', val: projectResources.projSites.length, tab: 'sites' },
                    { label: 'Tools Issued to Project', val: projectResources.projTools.length, tab: 'tools' },
                    { label: 'Assets Assigned', val: projectResources.projAssets.length, tab: 'assets' },
                    { label: 'Site Visits', val: projectResources.projVisits.length, tab: 'visits' },
                    { label: 'Live GPS Nodes', val: projectResources.projGps.length, tab: 'gps' },
                    { label: 'Documents & Drawings', val: projectResources.projDocs.length, tab: 'documents' },
                  ].map((box) => (
                    <button
                      key={box.label}
                      onClick={() => setDetailSubTab(box.tab as any)}
                      className="text-left p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-emerald-500 transition-colors"
                    >
                      <div className="text-[10px] uppercase font-bold text-slate-400">{box.label}</div>
                      <div className="text-xl font-bold font-mono text-slate-900 dark:text-white mt-1">{box.val}</div>
                    </button>
                  ))}
                </div>
              )}

              {detailSubTab === 'employees' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {projectResources.empList.map((e) => (
                    <div key={e.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">{e.fullName}</div>
                        <div className="text-slate-500">{e.designation} · {e.employeeCode}</div>
                      </div>
                      <span className="font-mono text-[11px] text-emerald-600">{e.status}</span>
                    </div>
                  ))}
                </div>
              )}

              {detailSubTab === 'tasks' && (
                <div className="space-y-2">
                  {projectResources.projTasks.map((t) => {
                    const depCheck = checkTaskDependenciesMet(t, tasks);
                    return (
                      <div key={t.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-blue-600">{t.id}</span>
                            <strong className="text-slate-900 dark:text-white">{t.title}</strong>
                            {!depCheck.met && (
                              <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 font-semibold text-[10px]">
                                Waiting on: {depCheck.blockingTasks.map((b) => b.id).join(', ')}
                              </span>
                            )}
                          </div>
                          <div className="text-slate-500 mt-0.5">
                            Assignee: {t.assigneeName} · Due {t.dueDate} · {t.loggedHours}h / {t.estimatedHours}h
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 font-bold">{getNormalizedTaskStatus(t, todayStr)}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {detailSubTab === 'sites' && (
                <div className="space-y-2">
                  {projectResources.projSites.map((s) => (
                    <div key={s.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex justify-between">
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">{s.name}</div>
                        <div className="text-slate-500">{s.address}</div>
                      </div>
                      <span className="font-mono text-emerald-600">{s.geofenceRadiusMeters}m Geofence</span>
                    </div>
                  ))}
                </div>
              )}

              {detailSubTab === 'tools' && (
                <div className="space-y-2">
                  {projectResources.projTools.length === 0 ? (
                    <p className="text-slate-400">No lab tools currently issued to this project.</p>
                  ) : (
                    projectResources.projTools.map((t) => (
                      <div key={t.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex justify-between">
                        <span><strong>{t.assetCode}</strong> — {t.name} ({t.assignedTo})</span>
                        <span className="font-mono text-blue-600">{t.status}</span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {detailSubTab === 'assets' && (
                <div className="space-y-2">
                  {projectResources.projAssets.length === 0 ? (
                    <p className="text-slate-400">No corporate assets currently assigned to this project.</p>
                  ) : (
                    projectResources.projAssets.map((a) => (
                      <div key={a.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex justify-between">
                        <span><strong>{a.assetTag}</strong> — {a.name} ({a.assignedTo})</span>
                        <span className="font-mono text-emerald-600">{a.status}</span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {detailSubTab === 'visits' && (
                <div className="space-y-2">
                  {projectResources.projVisits.map((v) => (
                    <div key={v.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex justify-between">
                      <span><strong>{v.id}</strong> — {v.siteName || v.clientName} ({v.employeeName})</span>
                      <span className="font-mono text-emerald-600">{v.status}</span>
                    </div>
                  ))}
                </div>
              )}

              {detailSubTab === 'gps' && (
                <div className="space-y-2">
                  {projectResources.projGps.map((g) => {
                    const emp = employees.find((e) => e.id === g.employeeId);
                    return (
                      <div key={g.employeeId} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex justify-between">
                        <span><strong>{emp?.fullName || g.employeeId}</strong> — {g.locationName}</span>
                        <span className="font-mono text-blue-600">{g.status} (±{g.accuracyMeters}m)</span>
                      </div>
                    );
                  })}
                </div>
              )}

              {detailSubTab === 'documents' && (
                <div className="space-y-2">
                  {projectResources.projDocs.map((d) => (
                    <div key={d.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex justify-between">
                      <span><strong>{d.title}</strong> ({d.category}) — {d.fileName}</span>
                      <span className="font-mono text-slate-400">{d.uploadedAt}</span>
                    </div>
                  ))}
                </div>
              )}

              {detailSubTab === 'timeline' && (
                <div className="space-y-2">
                  {projectResources.projTimeline.map((act) => (
                    <div key={act.id} className="p-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex justify-between">
                      <div>
                        <span className="font-bold text-emerald-600 mr-2">{act.eventType}</span>
                        <strong className="text-slate-900 dark:text-white">{act.title}</strong>
                        <div className="text-slate-500">{act.details}</div>
                      </div>
                      <div className="font-mono text-slate-400">{act.date} {act.time}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: TASKS BOARD, DEPENDENCIES & LIVE TIMERS */}
      {activeTab === 'tasks' && (
        <div className="space-y-4 text-xs">
          {/* Task Filters */}
          <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={taskSearch}
                onChange={(e) => setTaskSearch(e.target.value)}
                placeholder="Search task ID, title, assignee..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <select
              value={taskProjectFilter}
              onChange={(e) => setTaskProjectFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="all">All Projects</option>
              {scopedProjects.map((p) => (
                <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
              ))}
            </select>
            <select
              value={taskStatusFilter}
              onChange={(e) => setTaskStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="all">All Task Statuses</option>
              <option value="Not Started">Not Started</option>
              <option value="In Progress">In Progress</option>
              <option value="Blocked">Blocked</option>
              <option value="Completed">Completed</option>
              <option value="Overdue">Overdue</option>
            </select>
          </div>

          <div className="space-y-3">
            {filteredTasks.map((task) => {
              const normStatus = getNormalizedTaskStatus(task, todayStr);
              const depCheck = checkTaskDependenciesMet(task, tasks);
              const canOperateTask =
                canEditTask || canManageProjects || isOwnRecord(task.assigneeId, task.assigneeName);
              return (
                <div
                  key={task.id}
                  className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-blue-600">{task.id}</span>
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[10px] uppercase ${
                          normStatus === 'Completed'
                            ? 'bg-emerald-50 text-emerald-700'
                            : normStatus === 'Overdue'
                            ? 'bg-rose-50 text-rose-700'
                            : normStatus === 'Blocked'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-blue-50 text-blue-700'
                        }`}
                      >
                        {normStatus}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500">{task.project}</span>
                      {task.dependencies && task.dependencies.length > 0 && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono text-[10px] flex items-center gap-1">
                          <Link2 className="w-3 h-3" /> Depends on: {task.dependencies.join(', ')}
                          {!depCheck.met && ' (Blocked)'}
                        </span>
                      )}
                    </div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white">{task.title}</h4>
                    {task.description && <p className="text-slate-500">{task.description}</p>}
                    <div className="flex flex-wrap gap-4 text-[11px] text-slate-500 font-mono">
                      <span>Assignee: <strong className="font-sans text-slate-800 dark:text-slate-200">{task.assigneeName}</strong></span>
                      <span>Due: <strong>{task.dueDate}</strong></span>
                      <span>Est vs Actual: <strong>{task.loggedHours}h / {task.estimatedHours}h</strong></span>
                      {task.breakMinutesTotal ? <span>Break: {task.breakMinutesTotal}m</span> : null}
                    </div>
                  </div>

                  {/* Timer + Dependency-Checked Status + Start Visit */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {canOperateTask && (
                      <>
                        {!task.isTimerRunning ? (
                          <button
                            onClick={() => controlTaskTimer(task.id, 'start')}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1"
                          >
                            <Play className="w-3.5 h-3.5" /> Start Timer
                          </button>
                        ) : (
                          <>
                            <button
                              onClick={() => controlTaskTimer(task.id, task.isTimerPaused ? 'resume' : 'pause')}
                              className="px-3 py-1.5 rounded-lg bg-amber-500 text-white font-semibold flex items-center gap-1"
                            >
                              <Pause className="w-3.5 h-3.5" /> {task.isTimerPaused ? 'Resume' : 'Pause'}
                            </button>
                            <button
                              onClick={() => controlTaskTimer(task.id, 'stop')}
                              className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold flex items-center gap-1"
                            >
                              <Square className="w-3.5 h-3.5" /> Stop
                            </button>
                          </>
                        )}

                        <select
                          value={task.status}
                          onChange={(e) => updateTaskStatus(task.id, e.target.value as any)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                        >
                          <option value="Not Started">Not Started</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Blocked">Blocked</option>
                          <option value="Completed">Completed</option>
                        </select>
                      </>
                    )}

                    {canOpenSiteVisits && (
                      <button
                        onClick={() => {
                          showToast('info', `Opening Site Visits linked to ${task.id} (${task.title}).`, 'Start Site Visit');
                          setActiveModule('site_visits');
                        }}
                        className="px-3 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 font-semibold flex items-center gap-1"
                      >
                        <MapPin className="w-3.5 h-3.5" /> Start Site Visit
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: MILESTONES & PROJECT DOCUMENTS */}
      {activeTab === 'milestones_docs' && selectedProject && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-xs">
          {/* Milestones */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Milestones — {selectedProject.name}
              </h3>
              <span className="font-mono font-bold text-emerald-600">{projectResources.progress}% Overall</span>
            </div>

            {canEditProjectDocs && (
              <form onSubmit={handleAddMilestone} className="flex gap-2">
                <input
                  type="text"
                  value={newMilestoneName}
                  onChange={(e) => setNewMilestoneName(e.target.value)}
                  placeholder="New milestone title..."
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <input
                  type="date"
                  value={newMilestoneDue}
                  onChange={(e) => setNewMilestoneDue(e.target.value)}
                  className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
                <button type="submit" className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white font-bold">
                  Add
                </button>
              </form>
            )}

            <div className="space-y-2.5">
              {selectedProject.milestones.map((m) => (
                <div key={m.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <strong className="text-slate-900 dark:text-white">{m.name}</strong>
                    <span className="font-mono text-slate-500">Due {m.dueDate}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Owner: {m.responsibleEmployeeName}</span>
                    <div className="flex items-center gap-1.5">
                      {(['Pending', 'In Progress', 'Completed'] as const).map((st) => (
                        <button
                          key={st}
                          disabled={!canEditProjectDocs}
                          onClick={() => updateProjectMilestone(selectedProject.id, m.id, { status: st })}
                          className={`px-2 py-0.5 rounded font-semibold text-[10px] ${
                            m.status === st ? 'bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600'
                          } disabled:opacity-60`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Project Documents */}
          <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Project Drawings, Work Orders & Inspection Documents
            </h3>
            {canEditProjectDocs && (
              <form onSubmit={handleAddDocument} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={newDocTitle}
                  onChange={(e) => setNewDocTitle(e.target.value)}
                  placeholder="Document title (e.g. SLD Drawing Rev 2)"
                  className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <select
                  value={newDocCategory}
                  onChange={(e) => setNewDocCategory(e.target.value as any)}
                  className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="Project Document">Project Document</option>
                  <option value="Drawing">Drawing</option>
                  <option value="Site Photo">Site Photo</option>
                  <option value="Report">Report</option>
                  <option value="Work Order">Work Order</option>
                  <option value="Customer Document">Customer Document</option>
                  <option value="Inspection Document">Inspection Document</option>
                </select>
                <button type="submit" className="px-3.5 py-2 rounded-lg bg-blue-600 text-white font-bold">
                  Attach
                </button>
              </form>
            )}

            <div className="space-y-2">
              {projectResources.projDocs.map((d) => (
                <div key={d.id} className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">{d.title}</div>
                    <div className="text-slate-500">{d.category} · {d.fileName}</div>
                  </div>
                  <div className="text-right font-mono text-[11px] text-slate-400">
                    <div>{d.uploadedAt}</div>
                    <div>{d.uploadedBy}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Create Project Modal */}
      {isNewProjectOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-lg p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm">Create Enterprise Project</h4>
              <button onClick={() => setIsNewProjectOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleCreateProject} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  value={projForm.code}
                  onChange={(e) => setProjForm((p) => ({ ...p, code: e.target.value }))}
                  placeholder="Project Code"
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
                <input
                  required
                  value={projForm.client}
                  onChange={(e) => setProjForm((p) => ({ ...p, client: e.target.value }))}
                  placeholder="Client / Customer"
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <input
                required
                value={projForm.name}
                onChange={(e) => setProjForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="Project Name"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <textarea
                rows={2}
                value={projForm.description}
                onChange={(e) => setProjForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Scope & technical deliverables..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={projForm.managerId}
                  onChange={(e) => setProjForm((p) => ({ ...p, managerId: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {availableEmployees.map((e) => (
                    <option key={e.id} value={e.id}>Mgr: {e.fullName}</option>
                  ))}
                </select>
                <input
                  type="number"
                  value={projForm.budget}
                  onChange={(e) => setProjForm((p) => ({ ...p, budget: Number(e.target.value) }))}
                  placeholder="Budget (INR)"
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsNewProjectOpen(false)} className="px-3 py-1.5 rounded-lg border">Cancel</button>
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-bold">Save Project</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Task Modal */}
      {isNewTaskOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-lg p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm">Create Interconnected Project Task</h4>
              <button onClick={() => setIsNewTaskOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleCreateTask} className="space-y-3">
              <input
                required
                value={taskForm.title}
                onChange={(e) => setTaskForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Task Title"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={taskForm.projectId}
                  onChange={(e) => setTaskForm((p) => ({ ...p, projectId: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {scopedProjects.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                <select
                  value={taskForm.assigneeId}
                  onChange={(e) => setTaskForm((p) => ({ ...p, assigneeId: e.target.value }))}
                  disabled={dataScope === 'self'}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 disabled:opacity-70"
                >
                  {availableEmployees.map((e) => (
                    <option key={e.id} value={e.id}>{e.fullName}</option>
                  ))}
                </select>
                <input
                  type="date"
                  value={taskForm.dueDate}
                  onChange={(e) => setTaskForm((p) => ({ ...p, dueDate: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
                <input
                  type="number"
                  value={taskForm.estimatedHours}
                  onChange={(e) => setTaskForm((p) => ({ ...p, estimatedHours: Number(e.target.value) }))}
                  placeholder="Estimated Hours"
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-500 mb-1">Prerequisite Dependencies (blocks completion until done)</label>
                <select
                  multiple
                  value={taskForm.dependencies}
                  onChange={(e) =>
                    setTaskForm((p) => ({
                      ...p,
                      dependencies: Array.from(e.target.selectedOptions).map((o) => o.value),
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 h-20"
                >
                  {scopedTasks.map((t) => (
                    <option key={t.id} value={t.id}>{t.id} — {t.title}</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsNewTaskOpen(false)} className="px-3 py-1.5 rounded-lg border">Cancel</button>
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-bold">Create Task</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
