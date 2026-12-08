import React, { useState } from 'react';
import { useHRMS } from '../../../context/HRMSContext';
import { useRbac } from '../../../hooks/useRbac';
import {
  Award,
  Star,
  Users,
  ShieldAlert,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  Filter,
  Search,
  Plus,
  Eye,
  Printer,
  FileText,
  TrendingUp,
  MessageSquare,
  Lock,
  Unlock,
  Sparkles,
} from 'lucide-react';
import {
  EmployeeQuarterlyReview,
  EmployeeAnnualAppraisal,
  Feedback360Request,
  PerformancePIP,
} from '../../../types/performance';

// ==========================================
// TAB 5: QUARTERLY REVIEWS TAB (5-Stage Workflow)
// ==========================================
interface QuarterlyReviewsTabProps {
  onOpenManagerReview: (review: EmployeeQuarterlyReview) => void;
  onOpenEmployeeAcknowledge: (review: EmployeeQuarterlyReview) => void;
  onOpenCreateQuarterlyReview?: () => void;
}

export const QuarterlyReviewsTab: React.FC<QuarterlyReviewsTabProps> = ({
  onOpenManagerReview,
  onOpenEmployeeAcknowledge,
  onOpenCreateQuarterlyReview,
}) => {
  const {
    quarterlyReviews,
    approveQuarterlyReviewByHR,
    reopenQuarterlyReview,
    openDossier,
    employees,
  } = useHRMS();

  const { can, isEmployeeInScope, isOwnRecord } = useRbac();
  const canCreateReview =
    can('performance', 'create') || can('performance', 'edit') || can('performance', 'manage');
  const canEvaluate =
    can('performance', 'edit') || can('performance', 'approve') || can('performance', 'manage');
  const canApproveHR = can('performance', 'approve') || can('performance', 'manage');

  const [selectedQuarter, setSelectedQuarter] = useState('All');
  const [selectedStage, setSelectedStage] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const quarters = Array.from(
    new Set([
      'All',
      'Q1 FY26-27',
      'Q2 FY26-27',
      'Q3 FY26-27',
      'Q4 FY26-27',
      'Q3 FY25-26',
      'Q4 FY25-26',
      ...quarterlyReviews.map((r) => r.quarter),
    ])
  );
  const stages = [
    'All',
    'Employee Update',
    'Manager Review',
    'Employee Acknowledgement',
    'HR Review',
    'Completed',
  ];

  const filteredReviews = quarterlyReviews.filter((r) => {
    if (!isEmployeeInScope(r.employeeId, r.employeeName)) return false;
    const matchesQuarter = selectedQuarter === 'All' || r.quarter === selectedQuarter;
    const matchesStage = selectedStage === 'All' || r.status === selectedStage;
    const matchesSearch =
      r.employeeName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.department.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.designation.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesQuarter && matchesStage && matchesSearch;
  });

  const getStageBadge = (status: EmployeeQuarterlyReview['status']) => {
    switch (status) {
      case 'Completed':
        return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300 border-emerald-300';
      case 'HR Review':
        return 'bg-purple-50 text-purple-700 dark:bg-purple-950/80 dark:text-purple-300 border-purple-300';
      case 'Employee Acknowledgement':
        return 'bg-blue-50 text-blue-700 dark:bg-blue-950/80 dark:text-blue-300 border-blue-300';
      case 'Manager Review':
        return 'bg-amber-50 text-amber-700 dark:bg-amber-950/80 dark:text-amber-300 border-amber-300';
      default:
        return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-300';
    }
  };

  return (
    <div className="space-y-6">
      {/* Title & Filter Bar */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Award className="w-5 h-5 text-emerald-600" />
            Quarterly Performance Reviews & 5-Stage Appraisal Workflow
          </h3>
          <p className="text-xs text-slate-500">
            Employee Self-Update → Manager Rating → Employee Sign-Off / Dispute → HR Certification & Lock
          </p>
        </div>

        {/* Filter Controls */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={selectedQuarter}
            onChange={(e) => setSelectedQuarter(e.target.value)}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-slate-900 dark:text-slate-100"
          >
            {quarters.map((q) => (
              <option key={q} value={q}>
                Quarter: {q}
              </option>
            ))}
          </select>

          <select
            value={selectedStage}
            onChange={(e) => setSelectedStage(e.target.value)}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-slate-900 dark:text-slate-100"
          >
            {stages.map((s) => (
              <option key={s} value={s}>
                Stage: {s}
              </option>
            ))}
          </select>

          {canCreateReview && onOpenCreateQuarterlyReview && (
            <button
              onClick={onOpenCreateQuarterlyReview}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              New Quarterly Review
            </button>
          )}
        </div>
      </div>

      {/* Reviews Cards List */}
      <div className="space-y-4">
        {filteredReviews.map((review) => {
          const emp = employees.find((e) => e.id === review.employeeId);

          return (
            <div
              key={review.id}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 text-xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <img
                    src={
                      emp?.avatarUrl ||
                      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80'
                    }
                    alt={review.employeeName}
                    className="w-11 h-11 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <h4
                        onClick={() => emp && openDossier(emp)}
                        className="text-sm font-bold text-slate-900 dark:text-white hover:text-blue-600 cursor-pointer"
                      >
                        {review.employeeName}
                      </h4>
                      <span className="text-[10px] font-mono font-bold bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-slate-600 dark:text-slate-400">
                        {review.quarter}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {review.designation} · {review.department} · Reviewer: {review.managerName}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <span className="text-base font-bold font-mono text-emerald-600 dark:text-emerald-400">
                      {review.managerRating ? `${review.managerRating} / 5.0` : 'Pending'}
                    </span>
                    <div className="text-[10px] uppercase font-bold text-slate-400">
                      {review.managerRatingBand || 'Awaiting Rating'}
                    </div>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full font-bold text-[11px] border ${getStageBadge(
                      review.status
                    )}`}
                  >
                    {review.status}
                  </span>
                </div>
              </div>

              {/* Assessment Summary / Quotes */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl">
                <div>
                  <span className="font-bold text-slate-700 dark:text-slate-300">
                    Self-Evaluation:
                  </span>
                  <p className="text-slate-600 dark:text-slate-400 italic mt-0.5">
                    "{review.selfAssessmentComments || 'Self-evaluation in progress.'}"
                  </p>
                </div>

                <div>
                  <span className="font-bold text-slate-700 dark:text-slate-300">
                    Manager Evaluation:
                  </span>
                  <p className="text-slate-600 dark:text-slate-400 italic mt-0.5">
                    "{review.managerComments || 'Manager evaluation pending.'}"
                  </p>
                </div>
              </div>

              {/* Disagreement Warning if raised */}
              {review.employeeDisagreed && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-300 dark:border-rose-800 flex items-center justify-between text-rose-900 dark:text-rose-200">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>
                      <strong>Employee Formal Dispute Raised:</strong> "{review.disagreementNotes}"
                    </span>
                  </div>
                  <span className="px-2 py-0.5 bg-rose-200 dark:bg-rose-900 rounded font-bold text-[10px]">
                    HR Escalation
                  </span>
                </div>
              )}

              {/* Stage Progress Stepper & Actions */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-[10px] text-slate-400">
                  <span
                    className={`flex items-center gap-1 ${
                      review.selfRating ? 'text-emerald-600 font-bold' : ''
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Self Update
                  </span>
                  <ChevronRight className="w-3 h-3 text-slate-300" />
                  <span
                    className={`flex items-center gap-1 ${
                      review.managerRating ? 'text-emerald-600 font-bold' : ''
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Manager Rating
                  </span>
                  <ChevronRight className="w-3 h-3 text-slate-300" />
                  <span
                    className={`flex items-center gap-1 ${
                      review.employeeAcknowledgedAt ? 'text-emerald-600 font-bold' : ''
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> Sign-off
                  </span>
                  <ChevronRight className="w-3 h-3 text-slate-300" />
                  <span
                    className={`flex items-center gap-1 ${
                      review.status === 'Completed' ? 'text-emerald-600 font-bold' : ''
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" /> HR Certified
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {/* Action depending on stage */}
                  {review.status === 'Manager Review' && canEvaluate && (
                    <button
                      onClick={() => onOpenManagerReview(review)}
                      className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition flex items-center gap-1.5"
                    >
                      <Star className="w-3.5 h-3.5" />
                      Score & Evaluate
                    </button>
                  )}

                  {review.status === 'Employee Acknowledgement' &&
                    (isOwnRecord(review.employeeId, review.employeeName) ||
                      can('performance', 'manage')) && (
                      <button
                        onClick={() => onOpenEmployeeAcknowledge(review)}
                        className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition flex items-center gap-1.5"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Employee Sign-off / Dispute
                      </button>
                    )}

                  {review.status === 'HR Review' && canApproveHR && (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => reopenQuarterlyReview(review.id, 'Returned by HR for score calibration')}
                        className="px-3 py-1.5 border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950 rounded-xl font-bold transition flex items-center gap-1"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        Reopen
                      </button>
                      <button
                        onClick={() =>
                          approveQuarterlyReviewByHR(
                            review.id,
                            'Verified by Head of HR; performance score locked and integrated with annual merit pool.'
                          )
                        }
                        className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl transition flex items-center gap-1.5"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        HR Approve & Lock
                      </button>
                    </div>
                  )}

                  {review.status === 'Completed' && (
                    <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold font-mono">
                      <Lock className="w-3.5 h-3.5" /> Certified & Locked
                    </span>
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
// TAB 6: ANNUAL APPRAISALS & COMPOSITE SCORECARDS
// ==========================================
interface AnnualAppraisalsTabProps {
  onOpenPromotionModal: (empId: string) => void;
  onOpenCreateAnnualAppraisal?: () => void;
}

export const AnnualAppraisalsTab: React.FC<AnnualAppraisalsTabProps> = ({
  onOpenPromotionModal,
  onOpenCreateAnnualAppraisal,
}) => {
  const { annualAppraisals, employees, openDossier, finalizeAnnualAppraisal } = useHRMS();
  const { can, isEmployeeInScope } = useRbac();
  const canCreateAppraisal =
    can('performance', 'create') || can('performance', 'edit') || can('performance', 'manage');
  const canProposePromo = can('performance', 'approve') || can('performance', 'manage');

  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState('All');

  const scopedAppraisals = annualAppraisals.filter((a) =>
    isEmployeeInScope(a.employeeId, a.employeeName)
  );
  const departments = ['All', ...new Set(scopedAppraisals.map((a) => a.department))];

  const filteredAppraisals = scopedAppraisals.filter((a) => {
    const matchesDept = deptFilter === 'All' || a.department === deptFilter;
    const matchesSearch =
      a.employeeName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.designation.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.department.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesDept && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Title & Filter Bar */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Award className="w-5 h-5 text-emerald-600" />
            Composite Annual Appraisal Scorecards (FY 2026–27)
          </h3>
          <p className="text-xs text-slate-500">
            Multi-component weighted roll-up: OKRs (40%) + KPIs (30%) + Manager Assessment (20%) + 360° Peer Feedback (10%)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-medium text-slate-900 dark:text-slate-100"
          >
            {departments.map((d) => (
              <option key={d} value={d}>
                Dept: {d}
              </option>
            ))}
          </select>

          {canCreateAppraisal && onOpenCreateAnnualAppraisal && (
            <button
              onClick={onOpenCreateAnnualAppraisal}
              className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              New Annual Appraisal
            </button>
          )}
        </div>
      </div>

      {/* Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredAppraisals.map((appr) => {
          const emp = employees.find((e) => e.id === appr.employeeId);

          return (
            <div
              key={appr.id}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 text-xs"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <img
                    src={
                      emp?.avatarUrl ||
                      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80'
                    }
                    alt={appr.employeeName}
                    className="w-12 h-12 rounded-full object-cover border border-slate-200 dark:border-slate-700"
                  />
                  <div>
                    <h4
                      onClick={() => emp && openDossier(emp)}
                      className="text-base font-bold text-slate-900 dark:text-white hover:text-blue-600 cursor-pointer"
                    >
                      {appr.employeeName}
                    </h4>
                    <div className="text-[11px] text-slate-500">
                      {appr.designation} · {appr.department}
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
                    {appr.compositeScore.toFixed(2)} / 5.0
                  </span>
                  <div className="text-[10px] uppercase font-bold text-slate-400">
                    {appr.ratingBand}
                  </div>
                </div>
              </div>

              {/* 4 Multi-Component Weights Breakdown */}
              <div className="grid grid-cols-4 gap-2 text-center p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 font-mono text-xs border border-slate-100 dark:border-slate-800">
                <div className="p-1">
                  <div className="text-[10px] text-slate-400 font-sans">OKR (40%)</div>
                  <div className="font-bold text-slate-900 dark:text-white">{appr.okrScore}</div>
                </div>
                <div className="p-1">
                  <div className="text-[10px] text-slate-400 font-sans">KPI (30%)</div>
                  <div className="font-bold text-slate-900 dark:text-white">{appr.kpiScore}</div>
                </div>
                <div className="p-1">
                  <div className="text-[10px] text-slate-400 font-sans">Mgr (20%)</div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {appr.managerScore}
                  </div>
                </div>
                <div className="p-1">
                  <div className="text-[10px] text-slate-400 font-sans">360° (10%)</div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {appr.feedback360Score}
                  </div>
                </div>
              </div>

              {/* Executive Summary */}
              <div className="p-3 rounded-xl bg-slate-50/50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-300 italic">
                "{appr.appraisalSummary}"
              </div>

              {/* Recommendations */}
              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                <span>
                  Promotion:{' '}
                  <strong className="text-emerald-600">{appr.promotionRecommendation}</strong>
                </span>
                <span>
                  Merit Increment:{' '}
                  <strong className="text-blue-600">+{appr.meritIncrementPercent}%</strong>
                </span>
              </div>

              {/* Action Buttons */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-[10px] text-slate-400 font-mono">
                  Cycle: {appr.financialYear} · Status: {appr.status}
                </span>

                <div className="flex items-center gap-2">
                  {canProposePromo && appr.status !== 'Completed' && (
                    <button
                      onClick={() => finalizeAnnualAppraisal(appr.id, { status: 'Completed' })}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Finalize
                    </button>
                  )}
                  {canProposePromo && (
                    <button
                      onClick={() => onOpenPromotionModal(appr.employeeId)}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold transition flex items-center gap-1"
                    >
                      <TrendingUp className="w-3.5 h-3.5" />
                      Propose Promotion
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
// TAB 7: 360° MULTI-RATER FEEDBACK TAB
// ==========================================
interface Feedback360TabProps {
  onOpenRequestModal: () => void;
  onOpenSubmitModal: (request: Feedback360Request) => void;
}

export const Feedback360Tab: React.FC<Feedback360TabProps> = ({
  onOpenRequestModal,
  onOpenSubmitModal,
}) => {
  const { feedback360Requests } = useHRMS();
  const { can, isEmployeeInScope, isOwnRecord } = useRbac();
  const canRequest360 = can('performance', 'create') || can('performance', 'manage');
  const canEdit360 = can('performance', 'edit') || can('performance', 'manage');

  const scopedRequests = feedback360Requests.filter(
    (req) =>
      isEmployeeInScope(req.employeeId, req.employeeName) ||
      isOwnRecord(req.reviewerId, req.reviewerName)
  );

  return (
    <div className="space-y-6">
      {/* Title & Actions Bar */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-purple-600" />
            360° Multi-Rater Feedback Hub
          </h3>
          <p className="text-xs text-slate-500">
            Anonymous 360° questionnaires from Peers, Direct Reports, Managers & Cross-Functional Partners
          </p>
        </div>

        {canRequest360 && (
          <button
            onClick={onOpenRequestModal}
            className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl text-xs shadow-xs transition flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            + Request 360° Feedback
          </button>
        )}
      </div>

      {/* Requests List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {scopedRequests.map((req) => (
          <div
            key={req.id}
            className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 text-xs"
          >
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[10px] font-mono uppercase font-bold text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950 px-2 py-0.5 rounded">
                  {req.relationship}
                </span>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                  Target: {req.employeeName}
                </h4>
                <div className="text-[11px] text-slate-500">
                  Reviewer: {req.reviewerName} {req.isAnonymous && '(Anonymous Submissions)'}
                </div>
              </div>

              <span
                className={`px-2.5 py-1 rounded-full font-bold text-[11px] border ${
                  req.status === 'Submitted'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/80 dark:text-emerald-300'
                    : 'bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/80 dark:text-amber-300'
                }`}
              >
                {req.status}
              </span>
            </div>

            {/* Ratings Breakdown if submitted */}
            {req.status === 'Submitted' && req.ratings ? (
              <div className="space-y-2 p-3 rounded-xl bg-purple-50/50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-900">
                <div className="flex justify-between items-center font-bold text-purple-950 dark:text-purple-200">
                  <span>Overall Rating Score</span>
                  <span className="text-base font-mono">{req.overallRating} / 5.0</span>
                </div>
                <div className="grid grid-cols-2 gap-1 text-[11px] text-slate-600 dark:text-slate-400">
                  <div>Technical: {req.ratings.technicalCompetence} / 5.0</div>
                  <div>Teamwork: {req.ratings.teamworkAndCollaboration} / 5.0</div>
                  <div>Problem Solving: {req.ratings.problemSolvingAndExecution} / 5.0</div>
                  <div>Communication: {req.ratings.communicationAndLeadership} / 5.0</div>
                </div>
                {req.strengths && (
                  <div className="pt-2 text-slate-600 dark:text-slate-300 italic border-t border-purple-200 dark:border-purple-800">
                    "{req.strengths}"
                  </div>
                )}
              </div>
            ) : (
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl text-slate-500">
                Awaiting questionnaire completion. Due by: {req.dueDate}
              </div>
            )}

            {/* Action */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-end">
              {req.status === 'Pending' ? (
                canEdit360 || isOwnRecord(req.reviewerId, req.reviewerName) ? (
                  <button
                    onClick={() => onOpenSubmitModal(req)}
                    className="px-3.5 py-1.5 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl transition"
                  >
                    Submit 360° Response
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-400 font-mono">Awaiting Reviewer</span>
                )
              ) : (
                <span className="text-[11px] text-slate-400 font-mono">
                  Recorded {req.submittedAt}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ==========================================
// TAB 8: PERFORMANCE IMPROVEMENT PLAN (PIP) TAB
// ==========================================
interface PIPTabProps {
  onOpenCreatePIPModal: () => void;
}

export const PIPTab: React.FC<PIPTabProps> = ({ onOpenCreatePIPModal }) => {
  const { performancePIPs, closePIP, employees, openDossier } = useHRMS();
  const { can, isEmployeeInScope } = useRbac();
  const canManagePIP = can('performance', 'manage') || can('performance', 'edit');
  const scopedPIPs = performancePIPs.filter((pip) =>
    isEmployeeInScope(pip.employeeId, pip.employeeName)
  );

  return (
    <div className="space-y-6">
      {/* Title & Actions Bar */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-amber-600" />
            Performance Improvement Plans (PIP) Governance
          </h3>
          <p className="text-xs text-slate-500">
            Structured 30–60 day remedial roadmaps with milestones, weekly check-ins, and HR escalation
          </p>
        </div>

        {canManagePIP && (
          <button
            onClick={onOpenCreatePIPModal}
            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl text-xs shadow-xs transition flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            + Initiate New PIP
          </button>
        )}
      </div>

      {/* PIP Cases List */}
      <div className="space-y-4">
        {scopedPIPs.map((pip) => {
          const emp = employees.find((e) => e.id === pip.employeeId);

          return (
            <div
              key={pip.id}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 text-xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <img
                    src={
                      emp?.avatarUrl ||
                      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80'
                    }
                    alt={pip.employeeName}
                    className="w-11 h-11 rounded-full object-cover border border-amber-300"
                  />
                  <div>
                    <h4
                      onClick={() => emp && openDossier(emp)}
                      className="text-sm font-bold text-slate-900 dark:text-white hover:text-blue-600 cursor-pointer"
                    >
                      {pip.employeeName}
                    </h4>
                    <div className="text-[11px] text-slate-500">
                      {pip.designation} · {pip.department} · Lead: {pip.managerName}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`px-3 py-1 rounded-full font-bold text-[11px] border ${
                      pip.status === 'Active'
                        ? 'bg-amber-50 text-amber-700 border-amber-300 dark:bg-amber-950/80 dark:text-amber-300'
                        : pip.status === 'Successfully Completed'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/80 dark:text-emerald-300'
                        : 'bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/80 dark:text-rose-300'
                    }`}
                  >
                    {pip.status}
                  </span>
                </div>
              </div>

              {/* Reasons & Gaps */}
              <div className="p-3 rounded-xl bg-amber-50/50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 space-y-1">
                <div className="font-bold text-amber-900 dark:text-amber-200">
                  Performance Gaps & Objectives:
                </div>
                <p className="text-slate-700 dark:text-slate-300">{pip.performanceGaps}</p>
                <div className="text-[11px] text-slate-500 pt-1">
                  <strong>Success Standard:</strong> {pip.successCriteria}
                </div>
              </div>

              {/* Milestones Stepper */}
              <div className="space-y-2">
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  Structured Milestones & Check-ins:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(pip.milestones || []).map((m) => (
                    <div
                      key={m.id}
                      className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-100 dark:border-slate-700 flex items-center justify-between"
                    >
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">
                          {m.targetDescription}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">Target: {m.date}</div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          m.status === 'Completed'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {m.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Action Controls */}
              {pip.status === 'Active' && (
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <span className="text-[11px] text-slate-500 font-mono">
                    Window: {pip.startDate} to {pip.endDate} ({pip.checkInFrequency})
                  </span>

                  {canManagePIP && (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() =>
                          closePIP(pip.id, 'Successfully Completed', 'Met all quality criteria.')
                        }
                        className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition"
                      >
                        Mark Successfully Completed
                      </button>
                      <button
                        onClick={() =>
                          closePIP(
                            pip.id,
                            'Separation Initiated',
                            'Target criteria not met; routed to exit management.'
                          )
                        }
                        className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-xl transition"
                      >
                        Escalate to Separation
                      </button>
                    </div>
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
