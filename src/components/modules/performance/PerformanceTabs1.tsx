import React, { useState, useEffect } from 'react';
import { useHRMS } from '../../../context/HRMSContext';
import { useRbac } from '../../../hooks/useRbac';
import {
  TrendingUp,
  Target,
  Award,
  Users,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Plus,
  Edit3,
  Trash2,
  Sliders,
  Search,
  Filter,
  Eye,
  ArrowUpRight,
  ShieldAlert,
  ChevronRight,
  Layers,
  Sparkles,
} from 'lucide-react';
import { EmployeeGoal, KPITemplate } from '../../../types/performance';
import { Employee } from '../../../types/hrms';

// ==========================================
// TAB 1: EXECUTIVE DASHBOARD TAB
// ==========================================
interface DashboardTabProps {
  onSwitchTab: (tabId: string) => void;
  onOpenCreateGoal: (empId?: string) => void;
  onOpenPromotionModal: (empId?: string) => void;
  onOpen360Modal: (empId?: string) => void;
}

export const PerformanceDashboardTab: React.FC<DashboardTabProps> = ({
  onSwitchTab,
  onOpenCreateGoal,
  onOpenPromotionModal,
  onOpen360Modal,
}) => {
  const {
    employees,
    employeeGoals,
    quarterlyReviews,
    annualAppraisals,
    performancePIPs,
    promotionRecommendations,
    performanceNotifications,
    markPerformanceNotificationRead,
    openDossier,
    activePerformanceCycleId,
  } = useHRMS();

  const { can, dataScope, isEmployeeInScope } = useRbac();
  const canCreateGoal = can('performance', 'create') || can('performance', 'manage');
  const canProposePromo = can('performance', 'approve') || can('performance', 'manage');
  const canOpenCalibration =
    dataScope !== 'self' && (can('performance', 'edit') || can('performance', 'manage'));

  const scopedGoals = employeeGoals.filter((g) => isEmployeeInScope(g.employeeId, g.employeeName));
  const scopedReviews = quarterlyReviews.filter((r) => isEmployeeInScope(r.employeeId, r.employeeName));
  const scopedAppraisals = annualAppraisals.filter((a) => isEmployeeInScope(a.employeeId, a.employeeName));
  const scopedPIPs = performancePIPs.filter((p) => isEmployeeInScope(p.employeeId, p.employeeName));
  const scopedPromotions = promotionRecommendations.filter((p) =>
    isEmployeeInScope(p.employeeId, p.employeeName)
  );

  // Metrics
  const totalGoals = scopedGoals.length;
  const completedGoals = scopedGoals.filter((g) => g.status === 'Completed').length;
  const atRiskGoals = scopedGoals.filter((g) => g.status === 'At Risk').length;
  const goalAchievementAvg =
    totalGoals > 0
      ? Math.round(scopedGoals.reduce((sum, g) => sum + g.achievementPercentage, 0) / totalGoals)
      : 84;

  const totalAppraisals = scopedAppraisals.length;
  const avgRating =
    totalAppraisals > 0
      ? (
          scopedAppraisals.reduce((sum, a) => sum + a.compositeScore, 0) / totalAppraisals
        ).toFixed(2)
      : '4.32';

  const outstandingCount = scopedAppraisals.filter(
    (a) => a.ratingBand === 'Outstanding (O)'
  ).length;
  const exceedsCount = scopedAppraisals.filter(
    (a) => a.ratingBand === 'Exceeds Expectations (EE)'
  ).length;
  const meetsCount = scopedAppraisals.filter(
    (a) => a.ratingBand === 'Meets Expectations (ME)'
  ).length;
  const needsImpCount = scopedAppraisals.filter(
    (a) => a.ratingBand === 'Needs Improvement (NI)'
  ).length;
  const activePIPsCount = scopedPIPs.filter((p) => p.status === 'Active').length;
  const pendingPromotionsCount = scopedPromotions.filter(
    (p) => p.status !== 'Approved' && p.status !== 'Rejected'
  ).length;

  // Department scores calculation
  const deptMap: Record<string, { totalScore: number; count: number }> = {};
  scopedReviews.forEach((r) => {
    if (r.managerRating) {
      if (!deptMap[r.department]) deptMap[r.department] = { totalScore: 0, count: 0 };
      deptMap[r.department].totalScore += r.managerRating;
      deptMap[r.department].count += 1;
    }
  });

  const departmentPerformance = Object.entries(deptMap).map(([dept, data]) => ({
    department: dept,
    avgScore: (data.totalScore / data.count).toFixed(2),
    reviewsCount: data.count,
  }));

  return (
    <div className="space-y-6">
      {/* Notifications Drawer / Banner if any unread */}
      {performanceNotifications.filter((n) => !n.isRead).length > 0 && (
        <div className="bg-gradient-to-r from-blue-900/10 via-indigo-900/10 to-blue-900/5 dark:from-blue-950/40 dark:via-indigo-950/30 dark:to-slate-900 border border-blue-200 dark:border-blue-800 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <span className="p-2 rounded-xl bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300">
              <Sparkles className="w-4 h-4" />
            </span>
            <div>
              <span className="font-bold text-slate-900 dark:text-white">
                {performanceNotifications.filter((n) => !n.isRead).length} Actionable Performance Notifications
              </span>
              <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                {performanceNotifications.filter((n) => !n.isRead)[0]?.title}:{' '}
                {performanceNotifications.filter((n) => !n.isRead)[0]?.message}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                const first = performanceNotifications.find((n) => !n.isRead);
                if (first) {
                  markPerformanceNotificationRead(first.id);
                  if (first.actionUrl) onSwitchTab(first.actionUrl);
                }
              }}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition text-xs"
            >
              Take Action
            </button>
          </div>
        </div>
      )}

      {/* 4 Primary Top Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1 */}
        <div
          onClick={() => onSwitchTab('annual_appraisals')}
          className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-emerald-500/50 cursor-pointer transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Enterprise Avg Score
            </span>
            <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 group-hover:scale-110 transition">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
              {avgRating}
            </span>
            <span className="text-xs font-bold text-slate-400 font-mono">/ 5.0</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
            <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
              +4.2% vs FY25
            </span>
            <span>{totalAppraisals} Appraisals active</span>
          </div>
        </div>

        {/* Metric 2 */}
        <div
          onClick={() => onSwitchTab('my_goals')}
          className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-blue-500/50 cursor-pointer transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              OKR Milestone Progress
            </span>
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 group-hover:scale-110 transition">
              <Target className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
              {goalAchievementAvg}%
            </span>
            <span className="text-xs font-semibold text-blue-600">On Track</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
            <span>{completedGoals} Completed</span>
            <span className="text-amber-600 font-semibold">{atRiskGoals} At Risk</span>
          </div>
        </div>

        {/* Metric 3 */}
        <div
          onClick={() => onSwitchTab('promotions_merit')}
          className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-purple-500/50 cursor-pointer transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Promotion Nominations
            </span>
            <div className="p-2 rounded-xl bg-purple-50 dark:bg-purple-950 text-purple-600 dark:text-purple-400 group-hover:scale-110 transition">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
              {scopedPromotions.length}
            </span>
            <span className="text-xs text-purple-600 font-semibold">
              {pendingPromotionsCount} Pending Tiers
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
            <span>Avg Merit: 14.5%</span>
            <span className="text-emerald-600 font-semibold">High Potential</span>
          </div>
        </div>

        {/* Metric 4 */}
        <div
          onClick={() => onSwitchTab('pip')}
          className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-amber-500/50 cursor-pointer transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
              Active PIP Monitoring
            </span>
            <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950 text-amber-600 dark:text-amber-400 group-hover:scale-110 transition">
              <ShieldAlert className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
              {activePIPsCount}
            </span>
            <span className="text-xs text-amber-600 font-semibold">Case In Progress</span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
            <span>Weekly Check-ins</span>
            <span className="text-blue-600 font-semibold">Structured SLA</span>
          </div>
        </div>
      </div>

      {/* Main Split: Rating Bell Curve & Department Comparisons */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Rating Distribution (2 Cols) */}
        <div className="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Award className="w-4 h-4 text-emerald-600" />
                Performance Rating Distribution (5-Point Standard Scale)
              </h3>
              <p className="text-xs text-slate-500">
                Corporate appraisal cohort spread vs Bell Curve target benchmark
              </p>
            </div>
            {canOpenCalibration && (
              <button
                onClick={() => onSwitchTab('calibration')}
                className="text-xs text-blue-600 dark:text-blue-400 font-bold hover:underline flex items-center gap-1"
              >
                Open Calibration <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="space-y-3 pt-2">
            {/* Outstanding */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
                  Outstanding (Score 4.8 – 5.0)
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {outstandingCount} ({totalAppraisals > 0 ? Math.round((outstandingCount / totalAppraisals) * 100) : 0}%)
                </span>
              </div>
              <div className="h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all"
                  style={{ width: `${totalAppraisals > 0 ? (outstandingCount / totalAppraisals) * 100 : 0}%` }}
                ></div>
              </div>
            </div>

            {/* Exceeds */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span>
                  Exceeds Expectations (Score 4.0 – 4.7)
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {exceedsCount} ({totalAppraisals > 0 ? Math.round((exceedsCount / totalAppraisals) * 100) : 0}%)
                </span>
              </div>
              <div className="h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-blue-500 rounded-full transition-all"
                  style={{ width: `${totalAppraisals > 0 ? (exceedsCount / totalAppraisals) * 100 : 0}%` }}
                ></div>
              </div>
            </div>

            {/* Meets */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-500"></span>
                  Meets Expectations (Score 3.0 – 3.9)
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {meetsCount} ({totalAppraisals > 0 ? Math.round((meetsCount / totalAppraisals) * 100) : 0}%)
                </span>
              </div>
              <div className="h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-indigo-500 rounded-full transition-all"
                  style={{ width: `${totalAppraisals > 0 ? (meetsCount / totalAppraisals) * 100 : 0}%` }}
                ></div>
              </div>
            </div>

            {/* Needs Imp */}
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span>
                  Needs Improvement (Score 2.0 – 2.9)
                </span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {needsImpCount} ({totalAppraisals > 0 ? Math.round((needsImpCount / totalAppraisals) * 100) : 0}%)
                </span>
              </div>
              <div className="h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-500 rounded-full transition-all"
                  style={{ width: `${totalAppraisals > 0 ? (needsImpCount / totalAppraisals) * 100 : 0}%` }}
                ></div>
              </div>
            </div>
          </div>

          {/* Quick Action Buttons Toolbar */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
            {canCreateGoal && (
              <button
                onClick={() => onOpenCreateGoal()}
                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Assign New OKR
              </button>
            )}
            <button
              onClick={() => onSwitchTab('quarterly_reviews')}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition"
            >
              <Award className="w-3.5 h-3.5" />
              Quarterly Review Hub
            </button>
            {canCreateGoal && (
              <button
                onClick={() => onOpen360Modal()}
                className="px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition"
              >
                <Users className="w-3.5 h-3.5" />
                Request 360° Feedback
              </button>
            )}
            {canProposePromo && (
              <button
                onClick={() => onOpenPromotionModal()}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl font-bold text-xs flex items-center gap-1.5 transition"
              >
                <TrendingUp className="w-3.5 h-3.5" />
                Propose Promotion
              </button>
            )}
          </div>
        </div>

        {/* Department Average Scores (1 Col) */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-blue-600" />
              Department Scorecards
            </h3>
            <p className="text-xs text-slate-500">Quarterly average rating across functions</p>
          </div>

          <div className="space-y-3 text-xs">
            {departmentPerformance.map((dept, idx) => (
              <div
                key={idx}
                className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-slate-100 dark:border-slate-800 flex items-center justify-between"
              >
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">{dept.department}</div>
                  <div className="text-[10px] text-slate-500">{dept.reviewsCount} Evaluated</div>
                </div>
                <div className="text-right">
                  <span className="font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400">
                    {dept.avgScore}
                  </span>
                  <div className="text-[10px] text-slate-400">/ 5.0</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top Performers Spotlight */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-500" />
              High Performers & Promotion Candidates
            </h3>
            <p className="text-xs text-slate-500">
              Employees with composite appraisal score ≥ 4.5 in active cycle
            </p>
          </div>
          <button
            onClick={() => onSwitchTab('team_performance')}
            className="text-xs text-blue-600 dark:text-blue-400 font-bold hover:underline"
          >
            View All Team Members →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {scopedAppraisals
            .filter((a) => a.compositeScore >= 4.4)
            .slice(0, 3)
            .map((appr, idx) => {
              const emp = employees.find((e) => e.id === appr.employeeId);
              return (
                <div
                  key={idx}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-3"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <img
                        src={
                          emp?.avatarUrl ||
                          `https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80`
                        }
                        alt={appr.employeeName}
                        className="w-10 h-10 rounded-full object-cover border border-slate-300 dark:border-slate-700"
                      />
                      <div>
                        <h4
                          onClick={() => emp && openDossier(emp)}
                          className="font-bold text-slate-900 dark:text-white hover:text-blue-600 cursor-pointer"
                        >
                          {appr.employeeName}
                        </h4>
                        <div className="text-[11px] text-slate-500">
                          {appr.designation} · {appr.department}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono font-bold text-base text-emerald-600 dark:text-emerald-400">
                      {appr.compositeScore.toFixed(2)}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1 text-[10px] text-center font-mono py-1 border-t border-b border-slate-200 dark:border-slate-700">
                    <div>
                      <span className="text-slate-400">OKR (40%)</span>
                      <div className="font-bold text-slate-700 dark:text-slate-300">
                        {appr.okrScore}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-400">KPI (30%)</span>
                      <div className="font-bold text-slate-700 dark:text-slate-300">
                        {appr.kpiScore}
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-400">Mgr (20%)</span>
                      <div className="font-bold text-slate-700 dark:text-slate-300">
                        {appr.managerScore}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold border border-emerald-200 dark:border-emerald-800">
                      {appr.ratingBand}
                    </span>
                    {canProposePromo && (
                      <button
                        onClick={() => onOpenPromotionModal(appr.employeeId)}
                        className="text-blue-600 hover:text-blue-700 font-bold text-[11px]"
                      >
                        Propose Promotion →
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
};

// ==========================================
// TAB 2: MY GOALS / OKRs TAB
// ==========================================
interface MyGoalsTabProps {
  onOpenCreateGoal: (empId?: string, goal?: EmployeeGoal) => void;
}

export const MyGoalsTab: React.FC<MyGoalsTabProps> = ({ onOpenCreateGoal }) => {
  const {
    employees,
    employeeGoals,
    updateGoalProgress,
    deleteGoal,
  } = useHRMS();

  const { can, dataScope, currentEmployee, scopedEmployees, isOwnRecord } = useRbac();
  const availableEmployees =
    dataScope === 'self' || dataScope === 'team' ? scopedEmployees : employees;
  const canCreate = can('performance', 'create') || can('performance', 'manage');
  const canEdit = can('performance', 'edit') || can('performance', 'manage');
  const canDelete = can('performance', 'delete') || can('performance', 'manage');

  // Employee selector for testing/super-admin or role emulation
  const [selectedEmpId, setSelectedEmpId] = useState<string>(
    currentEmployee?.id || availableEmployees[0]?.id || ''
  );

  useEffect(() => {
    if (availableEmployees.length > 0 && !availableEmployees.some((e) => e.id === selectedEmpId)) {
      setSelectedEmpId(currentEmployee?.id || availableEmployees[0].id);
    }
  }, [availableEmployees, selectedEmpId, currentEmployee?.id]);

  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [editingProgressId, setEditingProgressId] = useState<string | null>(null);
  const [tempProgressVal, setTempProgressVal] = useState<number>(0);
  const [tempComment, setTempComment] = useState<string>('');

  const currentEmp = availableEmployees.find((e) => e.id === selectedEmpId) || availableEmployees[0];
  const goalsForEmp = employeeGoals.filter((g) => g.employeeId === selectedEmpId);
  const filteredGoals =
    statusFilter === 'All' ? goalsForEmp : goalsForEmp.filter((g) => g.status === statusFilter);

  const totalWeight = goalsForEmp.reduce((sum, g) => sum + g.weight, 0);
  const isWeightValid = totalWeight === 100;

  const handleStartEditProgress = (goal: EmployeeGoal) => {
    setEditingProgressId(goal.id);
    setTempProgressVal(goal.currentValue);
    setTempComment(goal.employeeComments || '');
  };

  const handleSaveProgress = (goalId: string) => {
    updateGoalProgress(goalId, tempProgressVal, tempComment);
    setEditingProgressId(null);
  };

  return (
    <div className="space-y-6">
      {/* Header Bar with Employee Switcher & Validation Alert */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <img
            src={
              currentEmp?.avatarUrl ||
              'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80'
            }
            alt={currentEmp?.fullName}
            className="w-12 h-12 rounded-full object-cover border-2 border-emerald-500"
          />
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {currentEmp?.fullName}
              </h3>
              <span className="text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-slate-600 dark:text-slate-300">
                {currentEmp?.employeeCode}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {currentEmp?.designation} · {currentEmp?.department} · Branch: {currentEmp?.branch}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Employee Selector for Managers & Super Admins */}
          <select
            disabled={dataScope === 'self'}
            value={selectedEmpId}
            onChange={(e) => setSelectedEmpId(e.target.value)}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-slate-100 disabled:opacity-70"
          >
            {availableEmployees.map((emp) => (
              <option key={emp.id} value={emp.id}>
                {emp.fullName} ({emp.designation})
              </option>
            ))}
          </select>

          {canCreate && (
            <button
              onClick={() => onOpenCreateGoal(selectedEmpId)}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-xs transition flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              + Add OKR Goal
            </button>
          )}
        </div>
      </div>

      {/* 100% Weight Compliance Banner */}
      {!isWeightValid && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 flex items-center justify-between text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              <span className="font-bold">Weight Compliance Alert:</span> Total assigned goal
              weights currently sum to <strong className="font-mono">{totalWeight}%</strong> (must
              equal exactly 100% for balanced appraisal scoring).
            </div>
          </div>
          <span className="px-2.5 py-1 bg-amber-200 dark:bg-amber-900 rounded-lg font-bold font-mono text-[11px]">
            Variance: {100 - totalWeight > 0 ? `+${100 - totalWeight}% needed` : `${100 - totalWeight}% excess`}
          </span>
        </div>
      )}

      {/* Goals Filter Tabs */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          {['All', 'In Progress', 'Completed', 'At Risk'].map((status) => (
            <button
              key={status}
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                statusFilter === status
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500 font-mono">
          Showing {filteredGoals.length} Goals · Total Weight {totalWeight}%
        </span>
      </div>

      {/* Goals List */}
      <div className="space-y-4">
        {filteredGoals.map((goal) => {
          const isEditing = editingProgressId === goal.id;

          return (
            <div
              key={goal.id}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 text-xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded font-mono font-bold text-[10px] bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                      Weight: {goal.weight}%
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        goal.priority === 'Critical'
                          ? 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                          : goal.priority === 'High'
                          ? 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {goal.priority} Priority
                    </span>
                    <span className="text-slate-400 font-mono text-[11px]">Due: {goal.dueDate}</span>
                  </div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    {goal.objective}
                  </h4>
                  <p className="text-slate-600 dark:text-slate-400">{goal.keyResult}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={`px-2.5 py-1 rounded-full font-bold text-[11px] border ${
                      goal.status === 'Completed'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/80 dark:text-emerald-300'
                        : goal.status === 'At Risk'
                        ? 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/80 dark:text-rose-300'
                        : 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/80 dark:text-blue-300'
                    }`}
                  >
                    {goal.status}
                  </span>
                  {canEdit && (
                    <button
                      onClick={() => onOpenCreateGoal(goal.employeeId, goal)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Edit Goal"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                  )}
                  {canDelete && (
                    <button
                      onClick={() => deleteGoal(goal.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                      title="Delete Goal"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Progress Slider / Bar */}
              <div className="space-y-2">
                <div className="flex justify-between items-center font-mono text-[11px]">
                  <span className="text-slate-500">
                    Current: <strong className="text-slate-800 dark:text-slate-200">{goal.currentValue} {goal.unit}</strong> / Target: {goal.target} {goal.unit}
                  </span>
                  <span className="font-bold text-emerald-600 dark:text-emerald-400">
                    {goal.achievementPercentage}% Achieved
                  </span>
                </div>

                <div className="h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      goal.achievementPercentage >= 100
                        ? 'bg-emerald-500'
                        : goal.achievementPercentage < 60
                        ? 'bg-rose-500'
                        : 'bg-blue-600'
                    }`}
                    style={{ width: `${Math.min(goal.achievementPercentage, 100)}%` }}
                  ></div>
                </div>
              </div>

              {/* Progress Editor Mode */}
              {isEditing ? (
                <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl space-y-3 border border-blue-200 dark:border-blue-900">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-900 dark:text-white">
                      Update Value ({goal.unit})
                    </span>
                    <span className="font-mono font-bold text-blue-600">
                      {tempProgressVal} {goal.unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max={goal.target * 1.2}
                    value={tempProgressVal}
                    onChange={(e) => setTempProgressVal(Number(e.target.value))}
                    className="w-full accent-blue-600"
                  />
                  <input
                    type="text"
                    value={tempComment}
                    onChange={(e) => setTempComment(e.target.value)}
                    placeholder="Add progress note or milestone remark..."
                    className="w-full px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => setEditingProgressId(null)}
                      className="px-3 py-1 border border-slate-200 dark:border-slate-700 rounded-lg"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => handleSaveProgress(goal.id)}
                      className="px-4 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg"
                    >
                      Save Progress
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between pt-1">
                  <div className="text-slate-500 italic text-[11px]">
                    {goal.employeeComments ? `Note: "${goal.employeeComments}"` : 'No recent notes'}
                  </div>
                  {(canEdit || isOwnRecord(goal.employeeId, goal.employeeName)) && (
                    <button
                      onClick={() => handleStartEditProgress(goal)}
                      className="px-3 py-1 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-lg text-[11px] transition flex items-center gap-1"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      Update Progress
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ==========================================
// TAB 3: TEAM PERFORMANCE TAB (Manager View)
// ==========================================
interface TeamPerformanceTabProps {
  onOpenReviewModal: (empId: string) => void;
  onOpenPIPModal: (empId: string) => void;
  onOpenPromotionModal: (empId: string) => void;
}

export const TeamPerformanceTab: React.FC<TeamPerformanceTabProps> = ({
  onOpenReviewModal,
  onOpenPIPModal,
  onOpenPromotionModal,
}) => {
  const { employees, employeeGoals, quarterlyReviews, openDossier } = useHRMS();
  const { can, dataScope, scopedEmployees } = useRbac();
  const teamPool = dataScope === 'self' || dataScope === 'team' ? scopedEmployees : employees;
  const canManagePIP = can('performance', 'edit') || can('performance', 'manage');
  const canProposePromo = can('performance', 'approve') || can('performance', 'manage');
  const canEvaluate =
    can('performance', 'edit') || can('performance', 'approve') || can('performance', 'manage');

  const [deptFilter, setDeptFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const departments = ['All', ...new Set(teamPool.map((e) => e.department))];

  const filteredTeam = teamPool.filter((emp) => {
    const matchesDept = deptFilter === 'All' || emp.department === deptFilter;
    const matchesQuery =
      emp.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      emp.employeeCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
      emp.designation.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesDept && matchesQuery;
  });

  return (
    <div className="space-y-6">
      {/* Search & Filter Toolbar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search team member by name, code, designation..."
            className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-slate-400" />
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-slate-800 dark:text-slate-200"
          >
            {departments.map((d) => (
              <option key={d} value={d}>
                Dept: {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Team Roster Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredTeam.map((emp) => {
          const empGoals = employeeGoals.filter((g) => g.employeeId === emp.id);
          const avgGoalProgress =
            empGoals.length > 0
              ? Math.round(
                  empGoals.reduce((sum, g) => sum + g.achievementPercentage, 0) / empGoals.length
                )
              : 0;

          const latestReview = quarterlyReviews.find((r) => r.employeeId === emp.id);

          return (
            <div
              key={emp.id}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 text-xs hover:border-blue-400/50 transition flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <img
                      src={
                        emp.avatarUrl ||
                        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80'
                      }
                      alt={emp.fullName}
                      className="w-11 h-11 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                    />
                    <div>
                      <h4
                        onClick={() => openDossier(emp)}
                        className="font-bold text-slate-900 dark:text-white hover:text-blue-600 cursor-pointer text-sm"
                      >
                        {emp.fullName}
                      </h4>
                      <div className="text-slate-500 text-[11px]">
                        {emp.designation} · {emp.department}
                      </div>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-slate-600 dark:text-slate-400">
                    {emp.employeeCode}
                  </span>
                </div>

                {/* Performance Snapshot */}
                <div className="grid grid-cols-2 gap-2 mt-4 p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl font-mono">
                  <div>
                    <span className="text-[10px] text-slate-400 font-sans">OKR Completion</span>
                    <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1">
                      {avgGoalProgress}%
                      <span className="text-[10px] text-slate-400">({empGoals.length} goals)</span>
                    </div>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 font-sans">Latest Rating</span>
                    <div className="font-bold text-emerald-600 dark:text-emerald-400">
                      {latestReview?.managerRating ? `${latestReview.managerRating} / 5.0` : 'Pending'}
                    </div>
                  </div>
                </div>

                {latestReview && (
                  <div className="mt-2 text-[11px] text-slate-500">
                    Review Status:{' '}
                    <strong className="text-blue-600 dark:text-blue-400">{latestReview.status}</strong>
                  </div>
                )}
              </div>

              {/* Actions Footer */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-1">
                <button
                  onClick={() => openDossier(emp)}
                  className="px-2.5 py-1 text-slate-600 dark:text-slate-300 hover:text-blue-600 font-semibold text-[11px]"
                >
                  360° Dossier
                </button>
                <div className="flex items-center gap-1">
                  {canManagePIP && (
                    <button
                      onClick={() => onOpenPIPModal(emp.id)}
                      className="p-1.5 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950 rounded-lg"
                      title="Initiate PIP"
                    >
                      <ShieldAlert className="w-4 h-4" />
                    </button>
                  )}
                  {canProposePromo && (
                    <button
                      onClick={() => onOpenPromotionModal(emp.id)}
                      className="p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950 rounded-lg"
                      title="Propose Promotion"
                    >
                      <TrendingUp className="w-4 h-4" />
                    </button>
                  )}
                  {canEvaluate && (
                    <button
                      onClick={() => onOpenReviewModal(emp.id)}
                      className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-bold text-[11px]"
                    >
                      Evaluate
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// ==========================================
// TAB 4: KPI MANAGEMENT & TEMPLATES TAB
// ==========================================
interface KPIManagementTabProps {
  onOpenTemplateModal: (template?: KPITemplate) => void;
}

export const KPIManagementTab: React.FC<KPIManagementTabProps> = ({ onOpenTemplateModal }) => {
  const { kpiTemplates, deleteKPITemplate } = useHRMS();
  const { can } = useRbac();
  const canManageKPI = can('performance', 'edit') || can('performance', 'manage');

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Layers className="w-5 h-5 text-blue-600" />
            Master KPI Catalog & Department Frameworks
          </h3>
          <p className="text-xs text-slate-500">
            Define standardized competencies and weighted metrics for role-based auto-assignment
          </p>
        </div>
        {canManageKPI && (
          <button
            onClick={() => onOpenTemplateModal()}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-xs transition flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            + Create Master KPI Template
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {kpiTemplates.map((template) => {
          const totalWeight = template.items.reduce((sum, i) => sum + (i.defaultWeight ?? i.weight ?? 0), 0);

          return (
            <div
              key={template.id}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 text-xs flex flex-col justify-between"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[10px] font-mono uppercase font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950 px-2 py-0.5 rounded">
                      {template.department}
                    </span>
                    <h4 className="text-base font-bold text-slate-900 dark:text-white mt-1">
                      {template.title}
                    </h4>
                    <div className="text-slate-500 text-[11px]">{template.designation}</div>
                  </div>
                  <span
                    className={`font-mono text-xs font-bold px-2 py-0.5 rounded ${
                      totalWeight === 100
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                    }`}
                  >
                    {totalWeight}% Weight
                  </span>
                </div>

                <p className="text-slate-600 dark:text-slate-400 text-[11px]">
                  {template.description}
                </p>

                {/* Items List */}
                <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <span className="font-bold text-slate-700 dark:text-slate-300 text-[11px]">
                    Standard Competencies ({template.items.length}):
                  </span>
                  {template.items.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700 space-y-1"
                    >
                      <div className="flex justify-between items-center">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {item.kpiName}
                        </span>
                        <span className="font-mono font-bold text-blue-600 dark:text-blue-400">
                          {item.defaultWeight}%
                        </span>
                      </div>
                      <div className="flex justify-between text-[10px] text-slate-500">
                        <span>Target: {item.targetScale}</span>
                        <span>{item.category}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              {canManageKPI && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                  <button
                    onClick={() => onOpenTemplateModal(template)}
                    className="px-3 py-1.5 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg font-semibold text-[11px]"
                  >
                    Edit Framework
                  </button>
                  <button
                    onClick={() => deleteKPITemplate(template.id)}
                    className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
