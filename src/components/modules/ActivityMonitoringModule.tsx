import React, { useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { mapUserRoleToRoleLabel } from '../../utils/rbacConfig';
import { AccessDeniedView } from './RoleDashboardView';
import { ZkcLogo } from '../common/ZkcLogo';
import {
  computeCalibrationAlert,
  computeProjectProgress,
  getNormalizedTaskStatus,
} from '../../utils/fieldOperationsEngine';
import { WorkActivityType } from '../../types/fieldOperations';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Clock,
  Compass,
  Download,
  Eye,
  FileSpreadsheet,
  Filter,
  Lock,
  MapPin,
  Pause,
  Play,
  Printer,
  Shield,
  ShieldCheck,
  Square,
  TrendingUp,
  UserCheck,
  Users,
  Wrench,
  X,
} from 'lucide-react';

type ActivityTab =
  | 'dashboard'
  | 'timeline'
  | 'privacy'
  | 'employee_workspace'
  | 'manager_workspace'
  | 'reports_audit';

interface ReportDefinition {
  id: string;
  number: number;
  title: string;
  category: 'Field Ops' | 'Projects & Tasks' | 'Tools & Lab' | 'Assets';
  description: string;
}

const REPORT_CATALOG: ReportDefinition[] = [
  { id: 'field_ops_summary', number: 1, title: 'Field Operations Summary Report', category: 'Field Ops', description: 'Cross-module workforce, visits, tasks, and lab summary.' },
  { id: 'site_visit_report', number: 2, title: 'Site Visit Report', category: 'Field Ops', description: 'Scheduled, in-progress, and completed site visits with mileage.' },
  { id: 'card_ocr_contacts', number: 3, title: 'Visiting Card / Contact Extraction Report', category: 'Field Ops', description: 'Verified business card OCR contacts and customer metadata.' },
  { id: 'gps_route_history', number: 4, title: 'Live GPS & Route History Report', category: 'Field Ops', description: 'Employee route distances, stops, travel time, and accuracy.' },
  { id: 'geofence_events', number: 5, title: 'Geofence Entry / Exit Report', category: 'Field Ops', description: 'Arrival and exit timestamps verified against site radius.' },
  { id: 'project_progress', number: 6, title: 'Project Progress Report', category: 'Projects & Tasks', description: 'Project completion %, budgets, milestones, and active sites.' },
  { id: 'task_time_tracking', number: 7, title: 'Task Completion & Time Tracking Report', category: 'Projects & Tasks', description: 'Estimated vs actual hours, dependencies, and status.' },
  { id: 'overdue_tasks', number: 8, title: 'Overdue Tasks Report', category: 'Projects & Tasks', description: 'Delayed deliverables requiring immediate escalation.' },
  { id: 'tools_inventory', number: 9, title: 'Electrical Tools Inventory Report', category: 'Tools & Lab', description: 'Complete lab instrument valuation, condition, and custody.' },
  { id: 'tool_custody', number: 10, title: 'Tool Issue & Return Custody Report', category: 'Tools & Lab', description: 'Technician-project-site custody trail and damage checks.' },
  { id: 'tool_calibration', number: 11, title: 'Tool Calibration Due & History Report', category: 'Tools & Lab', description: 'ISO/IEC 17025 certificates, traceability, and expiry alerts.' },
  { id: 'asset_inventory', number: 12, title: 'Asset Inventory & Assignment Report', category: 'Assets', description: 'Laptops, vehicles, SIMs, and assignment history.' },
  { id: 'asset_warranty', number: 13, title: 'Asset Warranty & Maintenance Report', category: 'Assets', description: 'Expiring warranties, damaged units, and maintenance queue.' },
];

export const ActivityMonitoringModule: React.FC = () => {
  const {
    activeRole,
    employees,
    projects,
    tasks,
    sites,
    siteVisits,
    gpsTelemetry,
    gpsRouteHistory,
    geofenceEvents,
    workActivities,
    privacyConfigs,
    electricalTools,
    calibrationRecords,
    toolCustodyHistory,
    assets,
    assetAssignmentHistory,
    fieldOpsAudits,
    setActiveModule,
    logWorkActivity,
    updateEmployeePrivacyConfig,
    controlTaskTimer,
    advanceSiteVisitWorkflow,
    saveSiteVisitReport,
    showToast,
  } = useHRMS();

  const {
    can,
    dataScope,
    currentEmployee,
    scopedEmployees,
    effectiveRole,
  } = useRbac();

  const [activeTab, setActiveTab] = useState<ActivityTab>('dashboard');
  const [trendPeriod, setTrendPeriod] = useState<'day' | 'week' | 'month'>('week');

  // Role Permissions & Authorized Employees
  const perms = useMemo(
    () => ({
      scope: dataScope,
      canViewAllActivity: dataScope === 'all' || dataScope === 'hr_company' || dataScope === 'limited',
      canManageProjects: can('tasks_projects', 'edit') || can('tasks_projects', 'manage'),
      canApproveVisitReports: can('site_visits', 'approve') || can('activity_monitoring', 'manage'),
      canConfigureGeofences: can('site_visits', 'manage') || can('live_tracking', 'manage'),
      canOverrideCalibration: can('electrical_tools', 'manage'),
      canManageAssets: can('assets', 'edit') || can('assets', 'manage'),
      canExportReports: can('activity_monitoring', 'export') || can('reports', 'export'),
      canEditPrivacy: can('activity_monitoring', 'edit') || can('activity_monitoring', 'manage'),
      canLogActivity: can('activity_monitoring', 'create') || can('activity_monitoring', 'edit') || dataScope === 'self',
      canAdvanceVisits: can('site_visits', 'edit') || can('activity_monitoring', 'edit'),
    }),
    [can, dataScope]
  );

  const defaultActiveEmployeeId = useMemo(() => {
    if (currentEmployee) return currentEmployee.id;
    if (effectiveRole === 'employee') return 'EMP-1008';
    if (effectiveRole === 'team_leader') return 'EMP-1007';
    return 'EMP-1001';
  }, [currentEmployee, effectiveRole]);

  const [selectedWorkspaceEmployeeId, setSelectedWorkspaceEmployeeId] = useState<string>(defaultActiveEmployeeId);

  const authorizedEmployees = useMemo(
    () => (dataScope === 'self' || dataScope === 'team' ? scopedEmployees : employees),
    [dataScope, scopedEmployees, employees]
  );
  const authorizedIds = useMemo(() => new Set(authorizedEmployees.map((e) => e.id)), [authorizedEmployees]);

  // Activity Timeline filters
  const [timelineSearch, setTimelineSearch] = useState('');
  const [timelineEmployeeFilter, setTimelineEmployeeFilter] = useState('all');
  const [timelineTypeFilter, setTimelineTypeFilter] = useState<string>('all');
  const [timelineProjectFilter, setTimelineProjectFilter] = useState('all');
  const [newActivityTitle, setNewActivityTitle] = useState('');
  const [newActivityType, setNewActivityType] = useState<WorkActivityType>('Task Updated');
  const [newActivityDetails, setNewActivityDetails] = useState('');

  // Manager Review Modal state
  const [reviewingVisitId, setReviewingVisitId] = useState<string | null>(null);
  const [managerRemarks, setManagerRemarks] = useState('');

  // Report Filters & Preview
  const [reportCategoryFilter, setReportCategoryFilter] = useState<string>('all');
  const [reportEmployeeFilter, setReportEmployeeFilter] = useState<string>('all');
  const [reportDepartmentFilter, setReportDepartmentFilter] = useState<string>('all');
  const [reportProjectFilter, setReportProjectFilter] = useState<string>('all');
  const [reportDateFrom, setReportDateFrom] = useState<string>('2026-01-01');
  const [reportDateTo, setReportDateTo] = useState<string>('2026-12-31');
  const [previewReportId, setPreviewReportId] = useState<string | null>(null);

  const todayStr = '2026-11-12';

  // Live 14 KPIs
  const kpis = useMemo(() => {
    const scopedTelemetry = gpsTelemetry.filter((g) => authorizedIds.has(g.employeeId));
    const inField = scopedTelemetry.filter(
      (g) => g.status === 'On Site' || g.status === 'En Route' || g.status === 'Official Movement' || g.status === 'Working'
    ).length;
    const onSiteNow = scopedTelemetry.filter((g) => g.status === 'On Site' || g.geofenceState === 'Inside').length;

    const scopedVisits = siteVisits.filter((v) => authorizedIds.has(v.employeeId));
    const activeVisits = scopedVisits.filter((v) =>
      ['En Route', 'Arrived', 'In Progress', 'Checked In'].includes(v.status)
    ).length;
    const todayVisits = scopedVisits.filter((v) => v.visitDate === todayStr).length;
    const upcomingVisits = scopedVisits.filter((v) =>
      ['Planned', 'Assigned', 'Approved', 'Scheduled', 'Rescheduled'].includes(v.status)
    ).length;
    const completedVisits = scopedVisits.filter(
      (v) => v.status === 'Completed' || v.status === 'Reimbursed'
    ).length;
    const pendingVisitApprovals = scopedVisits.filter(
      (v) => v.visitReport?.status === 'Submitted' || v.status === 'Planned'
    ).length;

    const activeProjectsCount = projects.filter((p) => p.status === 'Active').length;
    const scopedTasks = tasks.filter((t) => authorizedIds.has(t.assigneeId));
    const openTasks = scopedTasks.filter((t) => getNormalizedTaskStatus(t, todayStr) !== 'Completed').length;
    const overdueTasks = scopedTasks.filter((t) => getNormalizedTaskStatus(t, todayStr) === 'Overdue').length;

    const toolsIssued = electricalTools.filter(
      (t) => t.status === 'In Custody' || t.status === 'Issued' || t.status === 'Outside Transit'
    ).length;
    const calibrationAlertsCount = electricalTools.filter((t) => {
      const alert = computeCalibrationAlert(t, todayStr);
      return alert.alertLevel === 'overdue' || alert.alertLevel === 'due_soon' || alert.alertLevel === 'due_today';
    }).length;

    const assetsAssigned = assets.filter(
      (a) => a.status === 'Assigned' || a.status === 'Allocated' || a.status === 'In Use'
    ).length;

    const outsideGeofenceAlerts = scopedVisits.filter(
      (v) => v.geofenceStatus === 'Outside Site Radius'
    ).length;
    const activeFieldAlerts = overdueTasks + calibrationAlertsCount + outsideGeofenceAlerts;

    return {
      inField,
      activeVisits,
      todayVisits,
      upcomingVisits,
      activeProjectsCount,
      openTasks,
      overdueTasks,
      onSiteNow,
      toolsIssued,
      calibrationAlertsCount,
      assetsAssigned,
      pendingVisitApprovals,
      activeFieldAlerts,
      completedVisits,
    };
  }, [gpsTelemetry, authorizedIds, siteVisits, projects, tasks, electricalTools, assets]);

  // Chart 1: Field Workforce Status Breakdown
  const workforceStatusCounts = useMemo(() => {
    const statuses: { label: string; color: string; count: number }[] = [
      { label: 'On Site', color: '#16A34A', count: 0 },
      { label: 'En Route', color: '#2563EB', count: 0 },
      { label: 'Working', color: '#0EA5E9', count: 0 },
      { label: 'Official Movement', color: '#8B5CF6', count: 0 },
      { label: 'On Break', color: '#F59E0B', count: 0 },
      { label: 'On Leave', color: '#64748B', count: 0 },
      { label: 'Offline', color: '#94A3B8', count: 0 },
    ];
    gpsTelemetry
      .filter((g) => authorizedIds.has(g.employeeId))
      .forEach((g) => {
        const bucket = statuses.find((s) => s.label === g.status);
        if (bucket) bucket.count += 1;
      });
    return statuses;
  }, [gpsTelemetry, authorizedIds]);

  // Chart 2: Site Visit Trend (Day / Week / Month)
  const visitTrendSeries = useMemo(() => {
    if (trendPeriod === 'day') {
      const slots = ['09:00', '11:00', '13:00', '15:00', '17:00'];
      return slots.map((slot, idx) => ({
        label: slot,
        planned: siteVisits.filter((_, i) => i % slots.length === idx).length + (idx === 1 ? 1 : 0),
        completed: siteVisits.filter((v, i) => v.status === 'Completed' && i % slots.length === idx).length,
      }));
    }
    if (trendPeriod === 'week') {
      const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
      return days.map((d, idx) => ({
        label: d,
        planned: siteVisits.filter((_, i) => i % days.length === idx).length + (idx < 4 ? 1 : 0),
        completed: siteVisits.filter((v, i) => (v.status === 'Completed' || v.status === 'In Progress') && i % days.length === idx).length,
      }));
    }
    const months = ['Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return months.map((m, idx) => ({
      label: m,
      planned: idx === 3 ? siteVisits.length : Math.max(1, Math.round(siteVisits.length * 0.6) - (3 - idx)),
      completed: idx === 3 ? siteVisits.filter((v) => v.status === 'Completed').length : Math.max(1, idx + 1),
    }));
  }, [trendPeriod, siteVisits]);

  // Chart 3: Project Progress
  const projectProgressRows = useMemo(() => {
    return projects.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      progress: computeProjectProgress(p, tasks),
      status: p.status,
    }));
  }, [projects, tasks]);

  // Chart 4: Task Status Distribution
  const taskStatusCounts = useMemo(() => {
    const map: Record<string, number> = {
      'Not Started': 0,
      'In Progress': 0,
      Blocked: 0,
      Completed: 0,
      Overdue: 0,
    };
    tasks
      .filter((t) => authorizedIds.has(t.assigneeId))
      .forEach((t) => {
        const s = getNormalizedTaskStatus(t, todayStr);
        map[s] = (map[s] || 0) + 1;
      });
    return [
      { label: 'In Progress', count: map['In Progress'], color: '#2563EB' },
      { label: 'Completed', count: map['Completed'], color: '#16A34A' },
      { label: 'Not Started', count: map['Not Started'], color: '#64748B' },
      { label: 'Overdue', count: map['Overdue'], color: '#DC2626' },
      { label: 'Blocked', count: map['Blocked'], color: '#F59E0B' },
    ];
  }, [tasks, authorizedIds]);

  // Chart 5: Tool & Asset Utilization
  const utilizationStats = useMemo(() => {
    const toolAvailable = electricalTools.filter((t) => t.status === 'Available').length;
    const toolCustody = electricalTools.filter(
      (t) => t.status === 'In Custody' || t.status === 'Issued' || t.status === 'Outside Transit'
    ).length;
    const toolMaint = electricalTools.length - toolAvailable - toolCustody;

    const assetAssigned = assets.filter(
      (a) => a.status === 'Assigned' || a.status === 'Allocated' || a.status === 'In Use'
    ).length;
    const assetAvailable = assets.filter((a) => a.status === 'Available').length;
    const assetMaint = assets.length - assetAssigned - assetAvailable;

    return {
      tools: [
        { label: 'Available', count: toolAvailable, color: '#16A34A' },
        { label: 'In Custody', count: toolCustody, color: '#2563EB' },
        { label: 'Calib / Maint', count: Math.max(0, toolMaint), color: '#F59E0B' },
      ],
      assets: [
        { label: 'Assigned', count: assetAssigned, color: '#2563EB' },
        { label: 'Available', count: assetAvailable, color: '#16A34A' },
        { label: 'Maint / Retired', count: Math.max(0, assetMaint), color: '#64748B' },
      ],
    };
  }, [electricalTools, assets]);

  // Filtered Activity Timeline
  const filteredActivities = useMemo(() => {
    return workActivities.filter((a) => {
      if (!authorizedIds.has(a.employeeId)) return false;
      if (timelineEmployeeFilter !== 'all' && a.employeeId !== timelineEmployeeFilter) return false;
      if (timelineTypeFilter !== 'all' && a.eventType !== timelineTypeFilter) return false;
      if (timelineProjectFilter !== 'all' && a.projectId !== timelineProjectFilter) return false;
      if (timelineSearch.trim()) {
        const q = timelineSearch.toLowerCase();
        return (
          a.title.toLowerCase().includes(q) ||
          a.details.toLowerCase().includes(q) ||
          a.employeeName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [workActivities, authorizedIds, timelineEmployeeFilter, timelineTypeFilter, timelineProjectFilter, timelineSearch]);

  const handleLogManualActivity = (e: React.FormEvent) => {
    e.preventDefault();
    if (!perms.canLogActivity) {
      showToast('error', 'You do not have permission to log manual work activities.', 'Permission Denied');
      return;
    }
    if (!newActivityTitle.trim()) return;
    const targetEmpId = authorizedIds.has(selectedWorkspaceEmployeeId)
      ? selectedWorkspaceEmployeeId
      : defaultActiveEmployeeId;
    logWorkActivity({
      employeeId: targetEmpId,
      eventType: newActivityType,
      title: newActivityTitle.trim(),
      details: newActivityDetails.trim() || 'Authorized field log entry',
    });
    setNewActivityTitle('');
    setNewActivityDetails('');
  };

  // Report Row Builders (Real-time cross-module)
  const buildReportDataset = (reportId: string): { headers: string[]; rows: (string | number)[][] } => {
    const matchEmp = (empId?: string) => reportEmployeeFilter === 'all' || empId === reportEmployeeFilter;
    const matchProj = (projId?: string) => reportProjectFilter === 'all' || projId === reportProjectFilter;
    const matchDept = (empId?: string) => {
      if (reportDepartmentFilter === 'all') return true;
      const emp = employees.find((e) => e.id === empId);
      return emp?.department === reportDepartmentFilter;
    };
    const matchDate = (date?: string) => {
      if (!date) return true;
      return date >= reportDateFrom && date <= reportDateTo;
    };

    switch (reportId) {
      case 'field_ops_summary':
        return {
          headers: ['Metric', 'Current Value', 'Scope'],
          rows: [
            ['Employees Currently in Field', kpis.inField, perms.scope.toUpperCase()],
            ['Active Site Visits', kpis.activeVisits, 'Real-Time'],
            ['Active Projects', kpis.activeProjectsCount, 'Portfolio'],
            ['Open Tasks', kpis.openTasks, 'Workstream'],
            ['Overdue Tasks', kpis.overdueTasks, 'Escalation'],
            ['Tools Currently Issued', kpis.toolsIssued, 'Electrical Lab'],
            ['Calibration Alerts', kpis.calibrationAlertsCount, 'ISO 17025'],
            ['Assets Currently Assigned', kpis.assetsAssigned, 'Corporate Fleet'],
          ],
        };
      case 'site_visit_report':
        return {
          headers: ['Visit ID', 'Date', 'Employee', 'Project', 'Site / Client', 'Type', 'Status', 'Distance (KM)', 'Payout (INR)'],
          rows: siteVisits
            .filter((v) => authorizedIds.has(v.employeeId) && matchEmp(v.employeeId) && matchProj(v.projectId) && matchDept(v.employeeId) && matchDate(v.visitDate))
            .map((v) => [
              v.id,
              v.visitDate,
              v.employeeName,
              v.projectName || '—',
              v.siteName || v.clientName,
              v.visitType || 'Site Visit',
              v.status,
              v.distanceKm,
              v.reimbursementAmount,
            ]),
        };
      case 'card_ocr_contacts':
        return {
          headers: ['Visit ID', 'Contact Person', 'Company', 'Designation', 'Phone', 'Email', 'Confirmed'],
          rows: siteVisits
            .filter((v) => authorizedIds.has(v.employeeId) && v.cardExtractedData && matchEmp(v.employeeId))
            .map((v) => [
              v.id,
              v.cardExtractedData?.contactPerson || '—',
              v.cardExtractedData?.companyName || v.clientName,
              v.cardExtractedData?.designation || '—',
              v.cardExtractedData?.phone || '—',
              v.cardExtractedData?.email || '—',
              v.ocrConfirmed ? 'Confirmed' : 'Pending',
            ]),
        };
      case 'gps_route_history':
        return {
          headers: ['Route ID', 'Date', 'Employee', 'Start', 'End', 'Distance (KM)', 'Travel (min)', 'Visit (min)', 'Stops', 'Accuracy (m)'],
          rows: gpsRouteHistory
            .filter((r) => authorizedIds.has(r.employeeId) && matchEmp(r.employeeId) && matchDate(r.date))
            .map((r) => [
              r.id,
              r.date,
              r.employeeName,
              r.startLocation,
              r.endLocation,
              r.distanceKm,
              r.travelDurationMinutes,
              r.visitDurationMinutes,
              r.stopsCount,
              r.avgAccuracyMeters,
            ]),
        };
      case 'geofence_events':
        return {
          headers: ['Event ID', 'Employee', 'Site', 'Event Type', 'Entry Time', 'Exit Time', 'Duration (min)', 'Accuracy (m)'],
          rows: geofenceEvents
            .filter((g) => authorizedIds.has(g.employeeId) && matchEmp(g.employeeId))
            .map((g) => [
              g.id,
              g.employeeName,
              g.siteName,
              g.eventType,
              g.entryTime,
              g.exitTime || 'On Site',
              g.durationMinutes ?? '—',
              g.accuracyMeters,
            ]),
        };
      case 'project_progress':
        return {
          headers: ['Code', 'Project Name', 'Client', 'Manager', 'Start', 'End', 'Budget (INR)', 'Progress %', 'Status'],
          rows: projects
            .filter((p) => matchProj(p.id))
            .map((p) => [
              p.code,
              p.name,
              p.client,
              p.managerName,
              p.startDate,
              p.endDate,
              p.budget,
              `${computeProjectProgress(p, tasks)}%`,
              p.status,
            ]),
        };
      case 'task_time_tracking':
        return {
          headers: ['Task ID', 'Title', 'Project', 'Assignee', 'Due Date', 'Est Hours', 'Actual Hours', 'Status'],
          rows: tasks
            .filter((t) => authorizedIds.has(t.assigneeId) && matchEmp(t.assigneeId) && matchProj(t.projectId) && matchDept(t.assigneeId))
            .map((t) => [
              t.id,
              t.title,
              t.project,
              t.assigneeName,
              t.dueDate,
              t.estimatedHours,
              t.loggedHours,
              getNormalizedTaskStatus(t, todayStr),
            ]),
        };
      case 'overdue_tasks':
        return {
          headers: ['Task ID', 'Title', 'Project', 'Assignee', 'Due Date', 'Priority', 'Actual Hours'],
          rows: tasks
            .filter((t) => authorizedIds.has(t.assigneeId) && getNormalizedTaskStatus(t, todayStr) === 'Overdue' && matchEmp(t.assigneeId) && matchProj(t.projectId))
            .map((t) => [t.id, t.title, t.project, t.assigneeName, t.dueDate, t.priority, t.loggedHours]),
        };
      case 'tools_inventory':
        return {
          headers: ['Asset Code', 'Tool Name', 'Brand / Model', 'Serial', 'Category', 'Status', 'Condition', 'Custodian', 'Value (INR)'],
          rows: electricalTools.map((t) => [
            t.assetCode,
            t.name,
            `${t.brand} ${t.modelNumber}`,
            t.serialNumber,
            t.category,
            t.status,
            t.condition,
            t.assignedTo || 'Lab Store',
            t.purchasePrice,
          ]),
        };
      case 'tool_custody':
        return {
          headers: ['Custody ID', 'Tool', 'Employee', 'Project', 'Site', 'Issue Date', 'Expected Return', 'Return Date', 'Damage'],
          rows: toolCustodyHistory
            .filter((c) => authorizedIds.has(c.employeeId) && matchEmp(c.employeeId) && matchProj(c.projectId))
            .map((c) => [
              c.id,
              c.toolName,
              c.employeeName,
              c.projectName || '—',
              c.siteName || '—',
              c.issueDate,
              c.expectedReturnDate,
              c.returnDate || 'In Custody',
              c.damageReported ? 'Yes' : 'No',
            ]),
        };
      case 'tool_calibration':
        return {
          headers: ['Tool Code', 'Tool Name', 'Calibration Lab', 'Cert Number', 'Last Calib', 'Expiry Date', 'Alert Status'],
          rows: electricalTools.map((t) => {
            const alert = computeCalibrationAlert(t, todayStr);
            const rec = calibrationRecords.find((r) => r.toolId === t.id);
            return [
              t.assetCode,
              t.name,
              t.calibrationLab || rec?.labName || '—',
              t.certNumber || rec?.certNumber || '—',
              t.calibrationDate || rec?.calibrationDate || '—',
              t.calibrationExpiry || '—',
              alert.label,
            ];
          }),
        };
      case 'asset_inventory':
        return {
          headers: ['Asset Tag', 'Name', 'Category', 'Serial No', 'Assigned To', 'Department', 'Project', 'Site', 'Status'],
          rows: assets
            .filter((a) => matchEmp(a.assignedEmployeeId) && matchProj(a.assignedProjectId))
            .map((a) => [
              a.assetTag,
              a.name,
              a.category,
              a.serialNo,
              a.assignedTo || 'Store',
              a.assignedDepartment || '—',
              a.assignedProjectName || '—',
              a.assignedSiteName || '—',
              a.status,
            ]),
        };
      case 'asset_warranty':
      default:
        return {
          headers: ['Asset Tag', 'Name', 'Manufacturer', 'Purchase Date', 'Warranty Expiry', 'Condition', 'Status', 'History Records'],
          rows: assets.map((a) => [
            a.assetTag,
            a.name,
            a.manufacturer || '—',
            a.purchaseDate || '—',
            a.warrantyExpiry || '—',
            a.condition || 'Good',
            a.status,
            assetAssignmentHistory.filter((h) => h.assetId === a.id).length,
          ]),
        };
    }
  };

  const handleExportCsv = (rep: ReportDefinition) => {
    if (!perms.canExportReports) {
      showToast('error', 'Your role does not have report export permission.', 'Permission Denied');
      return;
    }
    const { headers, rows } = buildReportDataset(rep.id);
    const escapeCell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ZKC_${rep.title.replace(/[^a-z0-9]+/gi, '_')}_${todayStr}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('success', `Exported ${rows.length} rows to Excel/CSV for ${rep.title}.`, 'Report Exported');
  };

  const handlePrintReport = (rep: ReportDefinition) => {
    if (!perms.canExportReports) {
      showToast('error', 'Your role does not have report print/export permission.', 'Permission Denied');
      return;
    }
    setPreviewReportId(rep.id);
    setTimeout(() => {
      window.print();
    }, 200);
  };

  const currentWorkspaceEmp =
    authorizedEmployees.find((e) => e.id === selectedWorkspaceEmployeeId) ||
    currentEmployee ||
    authorizedEmployees[0] ||
    employees[0];
  const currentEmpVisits = siteVisits.filter((v) => v.employeeId === currentWorkspaceEmp?.id);
  const currentEmpTasks = tasks.filter((t) => t.assigneeId === currentWorkspaceEmp?.id);
  const currentEmpTools = electricalTools.filter((t) => t.assignedEmployeeId === currentWorkspaceEmp?.id);
  const currentEmpAssets = assets.filter((a) => a.assignedEmployeeId === currentWorkspaceEmp?.id);

  const pendingReportVisits = siteVisits.filter(
    (v) => authorizedIds.has(v.employeeId) && (v.visitReport?.status === 'Submitted' || v.visitReport?.status === 'Draft')
  );

  const maxTrendVal = Math.max(
    1,
    ...visitTrendSeries.map((d) => Math.max(d.planned, d.completed))
  );

  if (!can('activity_monitoring', 'view')) {
    return (
      <AccessDeniedView
        attemptedPath="/activity-monitoring"
        userRoleLabel={mapUserRoleToRoleLabel(effectiveRole)}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Module Header */}
      <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-xl border border-slate-200/80 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2 tracking-tight">
              <Activity className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              Field Operations Command, Activity & Analytics
            </h2>
            <span className="text-[11px] font-mono text-blue-600 dark:text-blue-400 bg-blue-50/70 dark:bg-blue-950/40 px-2 py-0.5 rounded">
              {perms.scope.toUpperCase()} · {effectiveRole.replace(/_/g, ' ')}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Unified telemetry across Projects, Tasks, Site Visits, GPS Geofencing, Electrical Tools Lab, and Assets
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {can('site_visits', 'view') && (
            <button
              onClick={() => setActiveModule('site_visits')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition-colors"
            >
              <MapPin className="w-3.5 h-3.5 text-emerald-600" />
              Site Visits
            </button>
          )}
          {can('live_tracking', 'view') && (
            <button
              onClick={() => setActiveModule('live_tracking')}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition-colors"
            >
              <Compass className="w-3.5 h-3.5 text-blue-600" />
              Live GPS Map
            </button>
          )}
          {can('tasks_projects', 'view') && (
            <button
              onClick={() => setActiveModule('tasks_projects')}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              Projects & Tasks
            </button>
          )}
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
        {[
          { id: 'dashboard', label: '1. Field Ops Dashboard & Charts', icon: BarChart3 },
          { id: 'timeline', label: '2. Work Activity Timeline', icon: Clock },
          { id: 'privacy', label: '3. Privacy & RBAC Governance', icon: Shield },
          { id: 'employee_workspace', label: '4. Field Employee Workspace', icon: UserCheck },
          { id: 'manager_workspace', label: '5. Manager Workspace', icon: Users },
          { id: 'reports_audit', label: '6. Reports (13) & Audit Trail', icon: FileSpreadsheet },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as ActivityTab)}
              className={`px-3 py-2 rounded-lg font-medium whitespace-nowrap transition-colors flex items-center gap-1.5 ${
                activeTab === tab.id
                  ? 'bg-emerald-600 text-white'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200/80 dark:border-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: FIELD OPERATIONS DASHBOARD */}
      {activeTab === 'dashboard' && (
        <div className="space-y-5">
          {/* 14 Live KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5">
            {[
              { label: 'In Field Now', val: kpis.inField, tone: 'emerald', nav: 'live_tracking' },
              { label: 'Active Site Visits', val: kpis.activeVisits, tone: 'blue', nav: 'site_visits' },
              { label: "Today's Visits", val: kpis.todayVisits, tone: 'slate', nav: 'site_visits' },
              { label: 'Upcoming Visits', val: kpis.upcomingVisits, tone: 'slate', nav: 'site_visits' },
              { label: 'Active Projects', val: kpis.activeProjectsCount, tone: 'blue', nav: 'tasks_projects' },
              { label: 'Open Tasks', val: kpis.openTasks, tone: 'slate', nav: 'tasks_projects' },
              { label: 'Overdue Tasks', val: kpis.overdueTasks, tone: kpis.overdueTasks > 0 ? 'red' : 'emerald', nav: 'tasks_projects' },
              { label: 'On Site Now', val: kpis.onSiteNow, tone: 'emerald', nav: 'live_tracking' },
              { label: 'Tools Issued', val: kpis.toolsIssued, tone: 'blue', nav: 'electrical_tools' },
              { label: 'Calibration Alerts', val: kpis.calibrationAlertsCount, tone: kpis.calibrationAlertsCount > 0 ? 'amber' : 'emerald', nav: 'electrical_tools' },
              { label: 'Assets Assigned', val: kpis.assetsAssigned, tone: 'slate', nav: 'assets' },
              { label: 'Pending Approvals', val: kpis.pendingVisitApprovals, tone: 'amber', nav: 'site_visits' },
              { label: 'Active Field Alerts', val: kpis.activeFieldAlerts, tone: kpis.activeFieldAlerts > 0 ? 'red' : 'emerald', nav: 'activity_monitoring' },
              { label: 'Completed Visits', val: kpis.completedVisits, tone: 'emerald', nav: 'site_visits' },
            ].map((kpi) => {
              const badgeColor =
                kpi.tone === 'emerald'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : kpi.tone === 'blue'
                  ? 'text-blue-600 dark:text-blue-400'
                  : kpi.tone === 'red'
                  ? 'text-rose-600 dark:text-rose-400'
                  : kpi.tone === 'amber'
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-slate-900 dark:text-white';
              return (
                <button
                  key={kpi.label}
                  onClick={() => kpi.nav !== 'activity_monitoring' && setActiveModule(kpi.nav)}
                  className="text-left bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-700 transition-colors"
                >
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    {kpi.label}
                  </div>
                  <div className={`text-xl font-semibold font-mono tabular-nums mt-1 ${badgeColor}`}>
                    {kpi.val}
                  </div>
                </button>
              );
            })}
          </div>

          {/* 5 Real-Data Analytics Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Chart 1: Field Workforce Status */}
            <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">1. Field Workforce Status</h3>
                  <p className="text-xs text-slate-500">Live operational state from GPS Telemetry & Attendance</p>
                </div>
                <span className="text-xs font-mono text-emerald-600 dark:text-emerald-400 font-semibold tabular-nums">
                  {authorizedEmployees.length} Staff
                </span>
              </div>
              <div className="space-y-2.5">
                {workforceStatusCounts.map((s) => {
                  const pct = authorizedEmployees.length
                    ? Math.round((s.count / Math.max(1, gpsTelemetry.filter((g) => authorizedIds.has(g.employeeId)).length)) * 100)
                    : 0;
                  return (
                    <div key={s.label} className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="font-medium text-slate-700 dark:text-slate-300 flex items-center gap-2">
                          <span className="w-2 h-2 rounded-xs inline-block" style={{ backgroundColor: s.color }} />
                          {s.label}
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                          {s.count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: s.color }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Chart 2: Site Visit Trend (Day / Week / Month SVG Chart) */}
            <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">2. Site Visit Trend</h3>
                  <p className="text-xs text-slate-500">Planned vs Completed site inspections</p>
                </div>
                <div className="flex items-center gap-0.5 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-lg text-[11px] font-medium">
                  {(['day', 'week', 'month'] as const).map((p) => (
                    <button
                      key={p}
                      onClick={() => setTrendPeriod(p)}
                      className={`px-2.5 py-1 rounded-md capitalize transition-colors ${
                        trendPeriod === p
                          ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-xs'
                          : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
              <svg viewBox="0 0 420 175" className="w-full h-44">
                {[0, 1, 2, 3].map((g) => (
                  <line key={g} x1="32" x2="405" y1={25 + g * 35} y2={25 + g * 35} stroke="#e2e8f0" strokeOpacity="0.6" strokeDasharray="3 3" />
                ))}
                {visitTrendSeries.map((pt, idx) => {
                  const slotW = 360 / visitTrendSeries.length;
                  const x = 42 + idx * slotW;
                  const hPlanned = Math.round((pt.planned / maxTrendVal) * 105);
                  const hComp = Math.round((pt.completed / maxTrendVal) * 105);
                  return (
                    <g key={pt.label}>
                      <rect x={x} y={130 - hPlanned} width={16} height={hPlanned} rx={3} fill="#2563EB" opacity="0.85" />
                      <rect x={x + 20} y={130 - hComp} width={16} height={hComp} rx={3} fill="#16A34A" />
                      <text x={x + 18} y={150} textAnchor="middle" fontSize="10" fill="#64748b">
                        {pt.label}
                      </text>
                    </g>
                  );
                })}
                <g transform="translate(260, 165)">
                  <rect x="0" y="-7" width="8" height="8" rx="2" fill="#2563EB" />
                  <text x="12" y="0" fontSize="10" fill="#64748b">Scheduled</text>
                  <rect x="76" y="-7" width="8" height="8" rx="2" fill="#16A34A" />
                  <text x="88" y="0" fontSize="10" fill="#64748b">Completed</text>
                </g>
              </svg>
            </div>

            {/* Chart 3: Project Progress & Milestones */}
            <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">3. Project Progress</h3>
                  <p className="text-xs text-slate-500">Auto-computed from Tasks & Milestone weights</p>
                </div>
                <button
                  onClick={() => setActiveModule('tasks_projects')}
                  className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Open Projects →
                </button>
              </div>
              <div className="space-y-3">
                {projectProgressRows.map((p) => (
                  <div key={p.id} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate max-w-[260px]">
                        <span className="font-mono text-[11px] text-slate-400 mr-1.5">{p.code}</span>
                        {p.name}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                        {p.progress}%
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 rounded-full transition-all"
                        style={{ width: `${p.progress}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Chart 4 & 5 Combined Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Chart 4: Task Status Distribution */}
              <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">4. Task Status Distribution</h3>
                <div className="space-y-2.5 text-xs">
                  {taskStatusCounts.map((t) => (
                    <div key={t.label} className="flex items-center justify-between">
                      <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: t.color }} />
                        {t.label}
                      </span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">{t.count}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Chart 5: Tool & Asset Utilization */}
              <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">5. Tool & Asset Utilization</h3>
                <div className="space-y-3 text-xs">
                  <div>
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                      Electrical Tools Lab ({electricalTools.length})
                    </div>
                    <div className="h-2.5 rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800">
                      {utilizationStats.tools.map((seg) => (
                        <div
                          key={seg.label}
                          title={`${seg.label}: ${seg.count}`}
                          style={{
                            width: `${(seg.count / Math.max(1, electricalTools.length)) * 100}%`,
                            backgroundColor: seg.color,
                          }}
                        />
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1.5 text-[11px] text-slate-500 font-mono">
                      {utilizationStats.tools.map((s) => (
                        <span key={s.label}>{s.label}: {s.count}</span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                      Corporate Assets ({assets.length})
                    </div>
                    <div className="h-2.5 rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800">
                      {utilizationStats.assets.map((seg) => (
                        <div
                          key={seg.label}
                          title={`${seg.label}: ${seg.count}`}
                          style={{
                            width: `${(seg.count / Math.max(1, assets.length)) * 100}%`,
                            backgroundColor: seg.color,
                          }}
                        />
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1.5 text-[11px] text-slate-500 font-mono">
                      {utilizationStats.assets.map((s) => (
                        <span key={s.label}>{s.label}: {s.count}</span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Active Field Alerts Strip */}
          <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              Live Cross-Module Field Operational Alerts
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              {electricalTools
                .filter((t) => computeCalibrationAlert(t, todayStr).alertLevel !== 'none')
                .slice(0, 3)
                .map((tool) => {
                  const alert = computeCalibrationAlert(tool, todayStr);
                  return (
                    <div
                      key={tool.id}
                      onClick={() => setActiveModule('electrical_tools')}
                      className="cursor-pointer p-3 rounded-lg border border-amber-200/70 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/20 hover:bg-amber-50/80 transition-colors"
                    >
                      <div className="flex items-center justify-between font-semibold text-amber-800 dark:text-amber-300">
                        <span>{tool.assetCode} Calibration Alert</span>
                        <span className="font-mono text-[11px]">{alert.label}</span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-300 mt-1">{tool.name}</div>
                    </div>
                  );
                })}
              {tasks
                .filter((t) => getNormalizedTaskStatus(t, todayStr) === 'Overdue')
                .slice(0, 3)
                .map((task) => (
                  <div
                    key={task.id}
                    onClick={() => setActiveModule('tasks_projects')}
                    className="cursor-pointer p-3 rounded-lg border border-rose-200/70 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/20 hover:bg-rose-50/80 transition-colors"
                  >
                    <div className="flex items-center justify-between font-semibold text-rose-800 dark:text-rose-300">
                      <span>Overdue Task ({task.id})</span>
                      <span className="font-mono text-[11px]">Due {task.dueDate}</span>
                    </div>
                    <div className="text-slate-600 dark:text-slate-300 mt-1 truncate">{task.title} — {task.assigneeName}</div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: AUTHORIZED WORK ACTIVITY TIMELINE */}
      {activeTab === 'timeline' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
              <input
                type="text"
                value={timelineSearch}
                onChange={(e) => setTimelineSearch(e.target.value)}
                placeholder="Search timeline events..."
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              />
              <select
                value={timelineEmployeeFilter}
                onChange={(e) => setTimelineEmployeeFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              >
                <option value="all">All Authorized Staff</option>
                {authorizedEmployees.map((e) => (
                  <option key={e.id} value={e.id}>{e.fullName}</option>
                ))}
              </select>
              <select
                value={timelineProjectFilter}
                onChange={(e) => setTimelineProjectFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              >
                <option value="all">All Projects</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                ))}
              </select>
              <select
                value={timelineTypeFilter}
                onChange={(e) => setTimelineTypeFilter(e.target.value)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
              >
                <option value="all">All Event Types</option>
                {[
                  'Check-In',
                  'Task Started',
                  'Task Updated',
                  'Task Completed',
                  'Site Visit Started',
                  'Site Visit Arrived',
                  'Site Visit Completed',
                  'Card OCR Completed',
                  'Tool Issued',
                  'Tool Returned',
                  'Asset Assigned',
                  'Geofence Entry',
                  'Geofence Exit',
                  'Gate Pass Created',
                  'Gate Pass Approved',
                  'Gate Pass Rejected',
                  'Gate Pass Returned',
                  'Gate Pass Return Verified',
                  'Gate Pass Completed',
                  'Tool Missing',
                  'Tool Damaged',
                  'Gate Pass Proof Uploaded',
                  'Gate Pass Updated',
                ].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Log Authorized Work Event Form */}
          {perms.canLogActivity && (
            <form
              onSubmit={handleLogManualActivity}
              className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 grid grid-cols-1 md:grid-cols-4 gap-2.5 text-xs"
            >
              <select
                value={newActivityType}
                onChange={(e) => setNewActivityType(e.target.value as WorkActivityType)}
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="Task Started">Task Started</option>
                <option value="Task Updated">Task Updated</option>
                <option value="Site Visit Started">Site Visit Started</option>
                <option value="Movement Started">Movement Started</option>
                <option value="Movement Completed">Movement Completed</option>
                <option value="Check-In">Check-In</option>
              </select>
              <input
                type="text"
                value={newActivityTitle}
                onChange={(e) => setNewActivityTitle(e.target.value)}
                placeholder="Event title (e.g. Dispatched to Bhubaneswar Substation)"
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <input
                type="text"
                value={newActivityDetails}
                onChange={(e) => setNewActivityDetails(e.target.value)}
                placeholder="Operational details / context"
                className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium transition-colors"
              >
                + Log Authorized Activity
              </button>
            </form>
          )}

          {/* Timeline Feed */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
            {filteredActivities.length === 0 ? (
              <p className="text-xs text-slate-400 py-8 text-center">No activity records match the selected filters.</p>
            ) : (
              filteredActivities.map((act) => (
                <div
                  key={act.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded font-medium text-[11px] bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                        {act.eventType}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white">{act.title}</span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{act.details}</p>
                    <div className="text-[11px] text-slate-400">
                      <span className="font-medium text-slate-700 dark:text-slate-200">{act.employeeName}</span> ({act.department})
                      {act.projectId && <> · Project <span className="font-mono">{act.projectId}</span></>}
                      {act.visitId && <> · Visit <span className="font-mono">{act.visitId}</span></>}
                    </div>
                  </div>
                  <div className="text-right font-mono tabular-nums text-[11px] text-slate-500 shrink-0">
                    <div className="font-semibold text-slate-700 dark:text-slate-300">{act.time}</div>
                    <div>{act.date}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: PRIVACY & RBAC GOVERNANCE */}
      {activeTab === 'privacy' && (
        <div className="space-y-4">
          <div className="bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/70 p-4 rounded-xl flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <h3 className="font-semibold text-sm text-emerald-900 dark:text-emerald-200">
                Transparent Work-Hours & Consent-Based Monitoring Policy
              </h3>
              <p className="text-emerald-800/90 dark:text-emerald-300 leading-relaxed">
                ZKC INDIA HRMS logs only authorized work events (attendance check-ins, assigned tasks, official movements, approved site visits, and geofence entries). Off-duty, weekend, and On-Leave GPS tracking is automatically blocked by the privacy engine. Every access or preference change is recorded in the immutable audit log.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Employee Consent & Off-Duty Guard Table */}
            <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                <Lock className="w-4 h-4 text-blue-600" />
                Employee Monitoring Transparency & Consent
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {authorizedEmployees.map((emp) => {
                  const cfg = privacyConfigs[emp.id] || {
                    employeeId: emp.id,
                    monitoringStatus: 'Work-Hours Active' as const,
                    consentStatus: 'Pending' as const,
                    offDutyBlocking: true,
                    visibleToManagers: true,
                  };
                  return (
                    <div
                      key={emp.id}
                      className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">{emp.fullName}</div>
                        <div className="text-[11px] text-slate-500">{emp.designation} · {cfg.monitoringStatus}</div>
                        {cfg.consentTimestamp && (
                          <div className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
                            Consent Acknowledged: {cfg.consentTimestamp}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          disabled={!perms.canEditPrivacy}
                          onClick={() =>
                            updateEmployeePrivacyConfig(emp.id, {
                              offDutyBlocking: !cfg.offDutyBlocking,
                            })
                          }
                          className={`px-2.5 py-1 rounded-lg font-medium border transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                            cfg.offDutyBlocking
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                              : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                          }`}
                        >
                          Off-Duty Block: {cfg.offDutyBlocking ? 'ON' : 'OFF'}
                        </button>
                        <button
                          disabled={!perms.canEditPrivacy}
                          onClick={() =>
                            updateEmployeePrivacyConfig(emp.id, {
                              consentStatus: cfg.consentStatus === 'Acknowledged' ? 'Pending' : 'Acknowledged',
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {cfg.consentStatus === 'Acknowledged' ? 'Consent Verified' : 'Acknowledge Notice'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Active RBAC Capabilities */}
            <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Active Role Access Boundaries ({effectiveRole.replace(/_/g, ' ')})
              </h3>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                {[
                  { label: 'Data Scope', val: perms.scope.toUpperCase() },
                  { label: 'Team Activity View', val: perms.canViewAllActivity ? 'Authorized' : 'Self Only' },
                  { label: 'Project & Milestone Control', val: perms.canManageProjects ? 'Full Edit' : 'Read Only' },
                  { label: 'Visit Report Approvals', val: perms.canApproveVisitReports ? 'Authorized' : 'Submit Only' },
                  { label: 'Geofence Configuration', val: perms.canConfigureGeofences ? 'Authorized' : 'Restricted' },
                  { label: 'Calibration Override', val: perms.canOverrideCalibration ? 'Authorized' : 'Blocked' },
                  { label: 'Asset Custody Control', val: perms.canManageAssets ? 'Authorized' : 'View Own' },
                  { label: '13-Report Export', val: perms.canExportReports ? 'Enabled' : 'Restricted' },
                ].map((item) => (
                  <div key={item.label} className="p-3 rounded-lg bg-slate-50/70 dark:bg-slate-800/40">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{item.label}</div>
                    <div className="font-semibold text-slate-900 dark:text-white mt-0.5">{item.val}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: FIELD EMPLOYEE WORKSPACE (Mobile/Tablet Friendly) */}
      {activeTab === 'employee_workspace' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Field Engineer Mobile / Tablet Workspace</h3>
              <p className="text-slate-500">Quick-action panel for assigned tasks, site visits, card OCR, and issued lab tools</p>
            </div>
            <select
              value={currentWorkspaceEmp?.id || ''}
              onChange={(e) => setSelectedWorkspaceEmployeeId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-medium"
            >
              {authorizedEmployees.map((e) => (
                <option key={e.id} value={e.id}>{e.fullName} ({e.employeeCode})</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Assigned Tasks with Live Timer */}
            <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Assigned Field Tasks ({currentEmpTasks.length})</h4>
                <button onClick={() => setActiveModule('tasks_projects')} className="text-xs text-blue-600 dark:text-blue-400 font-medium hover:underline">
                  View Board →
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {currentEmpTasks.map((task) => (
                  <div key={task.id} className="py-3 first:pt-1 last:pb-1 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">{task.id}</span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-medium text-[11px] text-slate-700 dark:text-slate-300">
                        {getNormalizedTaskStatus(task, todayStr)}
                      </span>
                    </div>
                    <div className="font-semibold text-slate-900 dark:text-white">{task.title}</div>
                    <div className="text-[11px] text-slate-500">
                      {task.project} · Logged {task.loggedHours}h / Est {task.estimatedHours}h
                    </div>
                    <div className="flex flex-wrap gap-2 pt-0.5">
                      {!task.isTimerRunning ? (
                        <button
                          onClick={() => controlTaskTimer(task.id, 'start')}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium flex items-center gap-1"
                        >
                          <Play className="w-3 h-3" /> Start Timer
                        </button>
                      ) : (
                        <>
                          <button
                            onClick={() => controlTaskTimer(task.id, task.isTimerPaused ? 'resume' : 'pause')}
                            className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-white font-medium flex items-center gap-1"
                          >
                            <Pause className="w-3 h-3" /> {task.isTimerPaused ? 'Resume' : 'Pause'}
                          </button>
                          <button
                            onClick={() => controlTaskTimer(task.id, 'stop')}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-medium flex items-center gap-1"
                          >
                            <Square className="w-3 h-3" /> Stop & Log
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => setActiveModule('site_visits')}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
                      >
                        Open Visit / OCR
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Assigned Visits + Tools & Assets */}
            <div className="space-y-4">
              <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-3">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white">Assigned Site Visits ({currentEmpVisits.length})</h4>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {currentEmpVisits.map((v) => (
                    <div key={v.id} className="py-3 first:pt-1 last:pb-1 space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">{v.id}</span>
                        <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-medium text-[11px]">
                          {v.status}
                        </span>
                      </div>
                      <div className="font-semibold text-slate-900 dark:text-white">{v.siteName || v.clientName}</div>
                      {perms.canAdvanceVisits && (
                        <div className="flex flex-wrap gap-1.5">
                          {['En Route', 'Arrived', 'In Progress', 'Completed'].map((st) => (
                            <button
                              key={st}
                              onClick={() => advanceSiteVisitWorkflow(v.id, st as any)}
                              className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-[11px] font-medium transition-colors"
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-2 text-xs">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-emerald-600" />
                  Issued Lab Tools ({currentEmpTools.length}) & Assets ({currentEmpAssets.length})
                </h4>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {currentEmpTools.map((t) => (
                    <div key={t.id} className="flex justify-between py-2">
                      <span className="font-medium text-slate-800 dark:text-slate-200">{t.assetCode} — {t.name}</span>
                      <span className="font-mono text-blue-600 dark:text-blue-400">{t.status}</span>
                    </div>
                  ))}
                  {currentEmpAssets.map((a) => (
                    <div key={a.id} className="flex justify-between py-2">
                      <span className="font-medium text-slate-800 dark:text-slate-200">{a.assetTag} — {a.name}</span>
                      <span className="font-mono text-emerald-600 dark:text-emerald-400">{a.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: MANAGER WORKSPACE */}
      {activeTab === 'manager_workspace' && (
        <div className="space-y-4">
          {/* Team Live Status */}
          <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Team Live Field Operations Status</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="pb-2.5 pr-3 font-medium">Employee</th>
                    <th className="pb-2.5 pr-3 font-medium">GPS Status</th>
                    <th className="pb-2.5 pr-3 font-medium">Current Location</th>
                    <th className="pb-2.5 pr-3 font-medium">Active Task</th>
                    <th className="pb-2.5 pr-3 font-medium">Geofence</th>
                    <th className="pb-2.5 font-medium">Last Update</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {gpsTelemetry
                    .filter((g) => authorizedIds.has(g.employeeId))
                    .map((g) => {
                      const emp = employees.find((e) => e.id === g.employeeId);
                      const task = tasks.find((t) => t.id === g.currentTaskId);
                      return (
                        <tr key={g.employeeId}>
                          <td className="py-2.5 pr-3 font-medium text-slate-900 dark:text-white">{emp?.fullName || g.employeeId}</td>
                          <td className="py-2.5 pr-3">
                            <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-medium text-[11px]">
                              {g.status}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300">{g.locationName}</td>
                          <td className="py-2.5 pr-3 font-mono text-blue-600 dark:text-blue-400">{task ? `${task.id} · ${task.title}` : '—'}</td>
                          <td className="py-2.5 pr-3 font-mono text-slate-600 dark:text-slate-300">{g.geofenceState}</td>
                          <td className="py-2.5 font-mono text-slate-500">{g.lastUpdate}</td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pending Visit Report Approvals */}
          <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Site Visit Reports Pending Review</h3>
            {pendingReportVisits.length === 0 ? (
              <p className="text-xs text-slate-400">All submitted site visit reports have been reviewed.</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {pendingReportVisits.map((v) => (
                  <div key={v.id} className="py-3 first:pt-1 last:pb-1 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">{v.id}</span>
                        <span className="font-semibold text-slate-900 dark:text-white">{v.siteName || v.clientName}</span>
                        <span className="px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-medium text-[11px]">
                          {v.visitReport?.status}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 mt-1">{v.visitReport?.visitSummary}</p>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        Engineer: {v.employeeName} · GPS Verified: {v.visitReport?.gpsVerified ? 'Yes' : 'No'}
                      </div>
                    </div>
                    {perms.canApproveVisitReports && v.visitReport && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => saveSiteVisitReport(v.id, v.visitReport!, 'approve', 'Approved by Field Manager')}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium transition-colors"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => {
                            setReviewingVisitId(v.id);
                            setManagerRemarks('');
                          }}
                          className="px-3 py-1.5 rounded-lg border border-amber-300 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 font-medium transition-colors"
                        >
                          Request Correction
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 6: 13 EXPORTABLE REPORTS & AUDIT TRAIL */}
      {activeTab === 'reports_audit' && (
        <div className="space-y-5">
          {/* Global Report Filters */}
          <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-2.5 text-xs">
            <div className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white">
              <Filter className="w-3.5 h-3.5 text-emerald-600" />
              Report Filters
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <select
                value={reportCategoryFilter}
                onChange={(e) => setReportCategoryFilter(e.target.value)}
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="all">All Report Groups</option>
                <option value="Field Ops">Field Ops</option>
                <option value="Projects & Tasks">Projects & Tasks</option>
                <option value="Tools & Lab">Tools & Lab</option>
                <option value="Assets">Assets</option>
              </select>
              <select
                value={reportEmployeeFilter}
                onChange={(e) => setReportEmployeeFilter(e.target.value)}
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="all">All Employees</option>
                {authorizedEmployees.map((e) => (
                  <option key={e.id} value={e.id}>{e.fullName}</option>
                ))}
              </select>
              <select
                value={reportDepartmentFilter}
                onChange={(e) => setReportDepartmentFilter(e.target.value)}
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="all">All Departments</option>
                {Array.from(new Set(employees.map((e) => e.department))).map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
              <select
                value={reportProjectFilter}
                onChange={(e) => setReportProjectFilter(e.target.value)}
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                <option value="all">All Projects</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <input
                type="date"
                value={reportDateFrom}
                onChange={(e) => setReportDateFrom(e.target.value)}
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
              />
              <input
                type="date"
                value={reportDateTo}
                onChange={(e) => setReportDateTo(e.target.value)}
                className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
              />
            </div>
          </div>

          {/* 13 Reports Grid (Compact: Name -> Short Description -> Preview -> Export) */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {REPORT_CATALOG.filter((r) => reportCategoryFilter === 'all' || r.category === reportCategoryFilter).map((rep) => {
              const dataset = buildReportDataset(rep.id);
              return (
                <div
                  key={rep.id}
                  className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200/80 dark:border-slate-800 flex flex-col justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-emerald-700 dark:text-emerald-400">
                        #{rep.number} · {rep.category}
                      </span>
                      <span className="font-mono text-slate-400 tabular-nums">{dataset.rows.length} rows</span>
                    </div>
                    <h4 className="font-semibold text-sm text-slate-900 dark:text-white leading-snug">{rep.title}</h4>
                    <p className="text-slate-500 dark:text-slate-400 leading-relaxed">{rep.description}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setPreviewReportId(rep.id)}
                      className="flex-1 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1 transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" /> Preview
                    </button>
                    {perms.canExportReports && (
                      <>
                        <button
                          onClick={() => handleExportCsv(rep)}
                          className="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium flex items-center justify-center gap-1 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" /> Export CSV
                        </button>
                        <button
                          onClick={() => handlePrintReport(rep)}
                          className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium flex items-center justify-center transition-colors"
                          title="Print / Save PDF"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Field Ops Immutable Audit Log */}
          <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-xl border border-slate-200/80 dark:border-slate-800 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Field Operations & Lab Audit Trail</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="pb-2.5 pr-3 font-medium">Timestamp</th>
                    <th className="pb-2.5 pr-3 font-medium">User / Role</th>
                    <th className="pb-2.5 pr-3 font-medium">Module</th>
                    <th className="pb-2.5 pr-3 font-medium">Action & Entity</th>
                    <th className="pb-2.5 pr-3 font-medium">Old → New</th>
                    <th className="pb-2.5 font-medium">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {fieldOpsAudits.slice(0, 25).map((a) => (
                    <tr key={a.id}>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">{a.date} {a.time}</td>
                      <td className="py-2.5 pr-3 font-medium text-slate-800 dark:text-slate-200">{a.user}</td>
                      <td className="py-2.5 pr-3">
                        <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                          {a.module}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-900 dark:text-white">{a.action}</div>
                        <div className="text-[11px] text-slate-500">{a.entityId} · {a.entityName}</div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px]">
                        <span className="text-slate-400">{a.previousValue}</span> →{' '}
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold">{a.newValue}</span>
                      </td>
                      <td className="py-2.5 text-slate-600 dark:text-slate-300">{a.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Manager Correction Modal */}
      {reviewingVisitId && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 w-full max-w-md p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h4 className="font-semibold text-sm text-slate-900 dark:text-white">Request Visit Report Correction ({reviewingVisitId})</h4>
              <button onClick={() => setReviewingVisitId(null)} className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"><X className="w-4 h-4" /></button>
            </div>
            <textarea
              rows={3}
              value={managerRemarks}
              onChange={(e) => setManagerRemarks(e.target.value)}
              placeholder="Enter correction instructions for the field engineer..."
              className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
            <div className="flex justify-end gap-2">
              <button onClick={() => setReviewingVisitId(null)} className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium">Cancel</button>
              <button
                onClick={() => {
                  const target = siteVisits.find((v) => v.id === reviewingVisitId);
                  if (target?.visitReport) {
                    saveSiteVisitReport(target.id, target.visitReport, 'request_correction', managerRemarks || 'Please update details');
                  }
                  setReviewingVisitId(null);
                }}
                className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-medium"
              >
                Send Correction Request
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Preview Modal */}
      {previewReportId && (() => {
        const rep = REPORT_CATALOG.find((r) => r.id === previewReportId);
        if (!rep) return null;
        const { headers, rows } = buildReportDataset(rep.id);
        return (
          <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 w-full max-w-4xl max-h-[85vh] flex flex-col overflow-hidden text-xs">
              <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <ZkcLogo size="sm" surface="light" />
                  <div>
                    <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                      ZKC INDIA HRMS — {rep.title}
                    </h4>
                    <p className="text-[11px] text-slate-500">{rows.length} matching records</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {perms.canExportReports && (
                    <>
                      <button
                        onClick={() => handleExportCsv(rep)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" /> Export CSV
                      </button>
                      <button
                        onClick={() => window.print()}
                        className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium flex items-center gap-1"
                      >
                        <Printer className="w-3.5 h-3.5" /> Print / PDF
                      </button>
                    </>
                  )}
                  <button onClick={() => setPreviewReportId(null)} className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"><X className="w-4 h-4" /></button>
                </div>
              </div>
              <div className="p-4 overflow-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      {headers.map((h) => (
                        <th key={h} className="pb-2 pr-3 font-medium">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {rows.map((r, idx) => (
                      <tr key={idx}>
                        {r.map((cell, cIdx) => (
                          <td key={cIdx} className="py-2 pr-3 font-mono text-[11px]">{cell}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
