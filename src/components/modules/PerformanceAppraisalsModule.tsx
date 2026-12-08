import React, { useState, useEffect, useMemo } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import {
  TrendingUp,
  Target,
  Award,
  Users,
  ShieldAlert,
  Sliders,
  Download,
  Settings,
  Layers,
  Star,
  CheckCircle2,
  Calendar,
  Sparkles,
  BarChart3,
  Flame,
} from 'lucide-react';

import {
  PerformanceDashboardTab,
  MyGoalsTab,
  TeamPerformanceTab,
  KPIManagementTab,
} from './performance/PerformanceTabs1';

import {
  QuarterlyReviewsTab,
  AnnualAppraisalsTab,
  Feedback360Tab,
  PIPTab,
} from './performance/PerformanceTabs2';

import {
  PromotionsMeritTab,
  CalibrationTab,
  PerformanceReportsTab,
  PerformanceSettingsTab,
} from './performance/PerformanceTabs3';

import {
  CreateGoalModal,
  ManagerReviewModal,
  AcknowledgeReviewModal,
  Request360Modal,
  Submit360Modal,
  CreatePIPModal,
  PromotionModal,
  KPITemplateModal,
  CreateQuarterlyReviewModal,
  CreateAnnualAppraisalModal,
} from './performance/PerformanceModals';

import {
  EmployeeGoal,
  EmployeeQuarterlyReview,
  Feedback360Request,
  KPITemplate,
} from '../../types/performance';

export const PerformanceAppraisalsModule: React.FC = () => {
  const {
    activeBranch,
    setActiveBranch,
    performanceCycles,
    activePerformanceCycleId,
    setActivePerformanceCycleId,
    employeeGoals,
    quarterlyReviews,
    annualAppraisals,
    performancePIPs,
    promotionRecommendations,
    setActiveModule,
    showToast,
  } = useHRMS();

  const { effectiveRole, can, dataScope, scopedBranches, isEmployeeInScope, isOwnRecord } = useRbac();
  const canViewPerf = can('performance', 'view');
  const canCreate = can('performance', 'create');
  const canEdit = can('performance', 'edit');
  const canApprove = can('performance', 'approve');
  const canManage = can('performance', 'manage');
  const canExport = can('performance', 'export');
  const isReadOnlyPerf = !canCreate && !canEdit && !canApprove && !canManage;

  // Active Tab state
  const [activeTab, setActiveTab] = useState<string>(dataScope === 'self' ? 'my_goals' : 'dashboard');

  // Modal visibility states
  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [selectedGoalEmployeeId, setSelectedGoalEmployeeId] = useState<string | undefined>(undefined);
  const [editingGoal, setEditingGoal] = useState<EmployeeGoal | null>(null);

  const [isManagerReviewOpen, setIsManagerReviewOpen] = useState(false);
  const [selectedReviewForManager, setSelectedReviewForManager] =
    useState<EmployeeQuarterlyReview | null>(null);

  const [isAcknowledgeOpen, setIsAcknowledgeOpen] = useState(false);
  const [selectedReviewForAcknowledge, setSelectedReviewForAcknowledge] =
    useState<EmployeeQuarterlyReview | null>(null);

  const [isRequest360Open, setIsRequest360Open] = useState(false);
  const [targetEmployeeId360, setTargetEmployeeId360] = useState<string | undefined>(undefined);

  const [isSubmit360Open, setIsSubmit360Open] = useState(false);
  const [selected360Request, setSelected360Request] = useState<Feedback360Request | null>(null);

  const [isPIPModalOpen, setIsPIPModalOpen] = useState(false);
  const [selectedPIPEmployeeId, setSelectedPIPEmployeeId] = useState<string | undefined>(undefined);

  const [isPromotionModalOpen, setIsPromotionModalOpen] = useState(false);
  const [selectedPromotionEmployeeId, setSelectedPromotionEmployeeId] = useState<string | undefined>(
    undefined
  );

  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<KPITemplate | null>(null);

  const [isCreateQuarterlyOpen, setIsCreateQuarterlyOpen] = useState(false);
  const [selectedQuarterlyEmpId, setSelectedQuarterlyEmpId] = useState<string | undefined>(undefined);

  const [isCreateAnnualOpen, setIsCreateAnnualOpen] = useState(false);
  const [selectedAnnualEmpId, setSelectedAnnualEmpId] = useState<string | undefined>(undefined);

  const scopedReviews = useMemo(
    () => quarterlyReviews.filter((r) => isEmployeeInScope(r.employeeId, r.employeeName)),
    [quarterlyReviews, isEmployeeInScope]
  );

  // Tab definitions filtered by role permissions and scope
  const tabs = useMemo(() => {
    const allTabs = [
      { id: 'dashboard', label: 'Executive Dashboard', icon: BarChart3 },
      {
        id: 'my_goals',
        label: 'My Goals & OKRs',
        icon: Target,
        count: employeeGoals.filter((g) => isEmployeeInScope(g.employeeId, g.employeeName)).length,
      },
      { id: 'team_performance', label: 'Team Performance', icon: Users },
      { id: 'kpi_management', label: 'KPI Frameworks', icon: Layers },
      { id: 'quarterly_reviews', label: 'Quarterly Reviews', icon: Award, count: scopedReviews.length },
      {
        id: 'annual_appraisals',
        label: 'Annual Appraisals',
        icon: Star,
        count: annualAppraisals.filter((a) => isEmployeeInScope(a.employeeId, a.employeeName)).length,
      },
      { id: 'feedback_360', label: '360° Feedback', icon: Users },
      {
        id: 'pip',
        label: 'PIP Tracking',
        icon: ShieldAlert,
        count: performancePIPs.filter(
          (p) => p.status === 'Active' && isEmployeeInScope(p.employeeId, p.employeeName)
        ).length,
      },
      {
        id: 'promotions_merit',
        label: 'Promotions & Merit',
        icon: TrendingUp,
        count: promotionRecommendations.filter((p) => isEmployeeInScope(p.employeeId, p.employeeName)).length,
      },
      { id: 'calibration', label: 'Bell Curve Calibration', icon: Sliders },
      { id: 'reports', label: 'Reports & Export', icon: Download },
      { id: 'settings', label: 'Cycles & Settings', icon: Settings },
    ];

    if (dataScope === 'self') {
      return allTabs.filter((t) =>
        ['my_goals', 'quarterly_reviews', 'annual_appraisals', 'feedback_360'].includes(t.id)
      );
    }

    return allTabs.filter((t) => {
      if (isReadOnlyPerf && ['kpi_management', 'pip', 'promotions_merit', 'calibration'].includes(t.id)) {
        return false;
      }
      if (t.id === 'reports' && !canExport) return false;
      if (t.id === 'settings' && !canManage) return false;
      return true;
    });
  }, [
    employeeGoals,
    scopedReviews,
    annualAppraisals,
    performancePIPs,
    promotionRecommendations,
    isEmployeeInScope,
    dataScope,
    isReadOnlyPerf,
    canExport,
    canManage,
  ]);

  useEffect(() => {
    if (tabs.length > 0 && !tabs.some((t) => t.id === activeTab)) {
      setActiveTab(tabs[0].id);
    }
  }, [tabs, activeTab]);

  // Modal Handlers
  const handleOpenCreateGoal = (empId?: string, goal?: EmployeeGoal) => {
    if (goal ? !canEdit && !canManage : !canCreate && !canManage) {
      showToast('error', 'You do not have permission to create or edit OKR goals.', 'Permission Denied');
      return;
    }
    setSelectedGoalEmployeeId(empId);
    setEditingGoal(goal || null);
    setIsGoalModalOpen(true);
  };

  const handleOpenManagerReview = (review: EmployeeQuarterlyReview) => {
    if (!canEdit && !canApprove && !canManage) {
      showToast('error', 'You do not have permission to evaluate quarterly reviews.', 'Permission Denied');
      return;
    }
    setSelectedReviewForManager(review);
    setIsManagerReviewOpen(true);
  };

  const handleOpenEmployeeAcknowledge = (review: EmployeeQuarterlyReview) => {
    if (!isOwnRecord(review.employeeId, review.employeeName) && !canManage) {
      showToast('error', 'Only the assigned employee or admin can submit acknowledgement.', 'Permission Denied');
      return;
    }
    setSelectedReviewForAcknowledge(review);
    setIsAcknowledgeOpen(true);
  };

  const handleOpenRequest360 = (empId?: string) => {
    if (!canCreate && !canManage) {
      showToast('error', 'You do not have permission to request 360° feedback.', 'Permission Denied');
      return;
    }
    setTargetEmployeeId360(empId);
    setIsRequest360Open(true);
  };

  const handleOpenSubmit360 = (req: Feedback360Request) => {
    if (!canEdit && !canManage && !isOwnRecord(req.reviewerId, req.reviewerName)) {
      showToast('error', 'You do not have permission to submit this 360° response.', 'Permission Denied');
      return;
    }
    setSelected360Request(req);
    setIsSubmit360Open(true);
  };

  const handleOpenPIPModal = (empId?: string) => {
    if (!canEdit && !canManage) {
      showToast('error', 'You do not have permission to initiate a PIP.', 'Permission Denied');
      return;
    }
    setSelectedPIPEmployeeId(empId);
    setIsPIPModalOpen(true);
  };

  const handleOpenPromotionModal = (empId?: string) => {
    if (!canApprove && !canManage) {
      showToast('error', 'You do not have permission to propose promotions.', 'Permission Denied');
      return;
    }
    setSelectedPromotionEmployeeId(empId);
    setIsPromotionModalOpen(true);
  };

  const handleOpenTemplateModal = (template?: KPITemplate) => {
    if (!canEdit && !canManage) {
      showToast('error', 'You do not have permission to modify KPI frameworks.', 'Permission Denied');
      return;
    }
    setEditingTemplate(template || null);
    setIsTemplateModalOpen(true);
  };

  const handleOpenCreateQuarterlyReview = (empId?: string) => {
    if (!canCreate && !canEdit && !canManage) {
      showToast('error', 'You do not have permission to create quarterly reviews.', 'Permission Denied');
      return;
    }
    setSelectedQuarterlyEmpId(empId);
    setIsCreateQuarterlyOpen(true);
  };

  const handleOpenCreateAnnualAppraisal = (empId?: string) => {
    if (!canCreate && !canEdit && !canManage) {
      showToast('error', 'You do not have permission to create annual appraisals.', 'Permission Denied');
      return;
    }
    setSelectedAnnualEmpId(empId);
    setIsCreateAnnualOpen(true);
  };

  const activeCycle =
    performanceCycles.find((c) => c.id === activePerformanceCycleId) || performanceCycles[0];

  if (!canViewPerf) {
    return (
      <AccessDeniedView
        attemptedPath="/performance"
        userRoleLabel={effectiveRole.replace(/_/g, ' ')}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Module Title Header Card */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-mono tracking-widest text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
              PERFORMANCE & APPRAISAL SUITE
            </span>
            <span className="text-xs text-slate-400">
              · Weighted KPIs, 5-Point Rating Scales & Merit Reviews
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            Performance & Annual Appraisals
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Weighted KPIs, quarterly review scores, and merit promotion recommendations
          </p>
        </div>

        {/* Branch & Cycle Selector & Indicator */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 p-1.5 px-3 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
            <span className="text-slate-500 font-medium">Branch:</span>
            <select
              value={activeBranch}
              onChange={(e) => setActiveBranch(e.target.value as any)}
              aria-label="Filter performance by branch"
              className="bg-transparent font-bold text-slate-900 dark:text-white border-none focus:ring-0 cursor-pointer"
            >
              {scopedBranches.length > 1 && (
                <option value="all" className="dark:bg-slate-900 text-slate-900 dark:text-white">
                  All Branches
                </option>
              )}
              {scopedBranches.map((b) => (
                <option key={b.id} value={b.id} className="dark:bg-slate-900 text-slate-900 dark:text-white">
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2 p-1.5 px-3 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 text-xs">
            <Calendar className="w-4 h-4 text-blue-600" />
            <span className="text-slate-500 font-medium">Cycle:</span>
            <select
              value={activePerformanceCycleId}
              onChange={(e) => setActivePerformanceCycleId(e.target.value)}
              className="bg-transparent font-bold text-slate-900 dark:text-white border-none focus:ring-0 cursor-pointer"
            >
              {performanceCycles.map((cycle) => (
                <option key={cycle.id} value={cycle.id} className="dark:bg-slate-900 text-slate-900 dark:text-white">
                  {cycle.name} ({cycle.financialYear})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Horizontal Tab Navigation */}
      <div className="bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-x-auto scrollbar-none">
        <nav className="flex space-x-1 min-w-max">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;

            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl font-bold text-xs transition whitespace-nowrap ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
                {tab.count !== undefined && tab.count > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                      isActive
                        ? 'bg-blue-700 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Active Tab Viewport */}
      <div>
        {activeTab === 'dashboard' && (
          <PerformanceDashboardTab
            onSwitchTab={(tabId) => setActiveTab(tabId)}
            onOpenCreateGoal={handleOpenCreateGoal}
            onOpenPromotionModal={handleOpenPromotionModal}
            onOpen360Modal={handleOpenRequest360}
          />
        )}

        {activeTab === 'my_goals' && (
          <MyGoalsTab onOpenCreateGoal={handleOpenCreateGoal} />
        )}

        {activeTab === 'team_performance' && (
          <TeamPerformanceTab
            onOpenReviewModal={(empId) => {
              const review = scopedReviews.find((r) => r.employeeId === empId) || scopedReviews[0];
              if (review) handleOpenManagerReview(review);
            }}
            onOpenPIPModal={handleOpenPIPModal}
            onOpenPromotionModal={handleOpenPromotionModal}
          />
        )}

        {activeTab === 'kpi_management' && (
          <KPIManagementTab onOpenTemplateModal={handleOpenTemplateModal} />
        )}

        {activeTab === 'quarterly_reviews' && (
          <QuarterlyReviewsTab
            onOpenManagerReview={handleOpenManagerReview}
            onOpenEmployeeAcknowledge={handleOpenEmployeeAcknowledge}
            onOpenCreateQuarterlyReview={() => handleOpenCreateQuarterlyReview()}
          />
        )}

        {activeTab === 'annual_appraisals' && (
          <AnnualAppraisalsTab
            onOpenPromotionModal={handleOpenPromotionModal}
            onOpenCreateAnnualAppraisal={() => handleOpenCreateAnnualAppraisal()}
          />
        )}

        {activeTab === 'feedback_360' && (
          <Feedback360Tab
            onOpenRequestModal={() => handleOpenRequest360()}
            onOpenSubmitModal={handleOpenSubmit360}
          />
        )}

        {activeTab === 'pip' && (
          <PIPTab onOpenCreatePIPModal={() => handleOpenPIPModal()} />
        )}

        {activeTab === 'promotions_merit' && (
          <PromotionsMeritTab onOpenPromotionModal={() => handleOpenPromotionModal()} />
        )}

        {activeTab === 'calibration' && <CalibrationTab />}

        {activeTab === 'reports' && <PerformanceReportsTab />}

        {activeTab === 'settings' && <PerformanceSettingsTab />}
      </div>

      {/* Interactive Modals */}
      <CreateGoalModal
        isOpen={isGoalModalOpen}
        onClose={() => {
          setIsGoalModalOpen(false);
          setEditingGoal(null);
        }}
        targetEmployeeId={selectedGoalEmployeeId}
        initialGoal={editingGoal}
      />

      <ManagerReviewModal
        isOpen={isManagerReviewOpen}
        onClose={() => {
          setIsManagerReviewOpen(false);
          setSelectedReviewForManager(null);
        }}
        review={selectedReviewForManager}
      />

      <AcknowledgeReviewModal
        isOpen={isAcknowledgeOpen}
        onClose={() => {
          setIsAcknowledgeOpen(false);
          setSelectedReviewForAcknowledge(null);
        }}
        review={selectedReviewForAcknowledge}
      />

      <Request360Modal
        isOpen={isRequest360Open}
        onClose={() => {
          setIsRequest360Open(false);
          setTargetEmployeeId360(undefined);
        }}
        targetEmployeeId={targetEmployeeId360}
      />

      <Submit360Modal
        isOpen={isSubmit360Open}
        onClose={() => {
          setIsSubmit360Open(false);
          setSelected360Request(null);
        }}
        request={selected360Request}
      />

      <CreatePIPModal
        isOpen={isPIPModalOpen}
        onClose={() => {
          setIsPIPModalOpen(false);
          setSelectedPIPEmployeeId(undefined);
        }}
        targetEmployeeId={selectedPIPEmployeeId}
      />

      <PromotionModal
        isOpen={isPromotionModalOpen}
        onClose={() => {
          setIsPromotionModalOpen(false);
          setSelectedPromotionEmployeeId(undefined);
        }}
        targetEmployeeId={selectedPromotionEmployeeId}
      />

      <KPITemplateModal
        isOpen={isTemplateModalOpen}
        onClose={() => {
          setIsTemplateModalOpen(false);
          setEditingTemplate(null);
        }}
        initialTemplate={editingTemplate}
      />

      <CreateQuarterlyReviewModal
        isOpen={isCreateQuarterlyOpen}
        onClose={() => {
          setIsCreateQuarterlyOpen(false);
          setSelectedQuarterlyEmpId(undefined);
        }}
        targetEmployeeId={selectedQuarterlyEmpId}
      />

      <CreateAnnualAppraisalModal
        isOpen={isCreateAnnualOpen}
        onClose={() => {
          setIsCreateAnnualOpen(false);
          setSelectedAnnualEmpId(undefined);
        }}
        targetEmployeeId={selectedAnnualEmpId}
      />
    </div>
  );
};
