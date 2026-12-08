import React, { useState, useEffect } from 'react';
import { useHRMS } from '../../../context/HRMSContext';
import {
  X,
  Target,
  Award,
  Star,
  AlertTriangle,
  TrendingUp,
  MessageSquare,
  ShieldAlert,
  DollarSign,
  Plus,
  Trash2,
  Calendar,
  Layers,
  Users,
} from 'lucide-react';
import {
  EmployeeGoal,
  EmployeeQuarterlyReview,
  EmployeeAnnualAppraisal,
  Feedback360Request,
  PerformancePIP,
  PromotionRecommendation,
  KPITemplate,
  PerformanceCycle,
} from '../../../types/performance';

// ==========================================
// 1. CREATE / EDIT GOAL MODAL
// ==========================================
interface CreateGoalModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetEmployeeId?: string;
  initialGoal?: EmployeeGoal | null;
}

export const CreateGoalModal: React.FC<CreateGoalModalProps> = ({
  isOpen,
  onClose,
  targetEmployeeId,
  initialGoal,
}) => {
  const { employees, createGoal, updateGoal, activePerformanceCycleId } = useHRMS();

  const selectedEmp = employees.find((e) => e.id === targetEmployeeId) || employees[0];

  const [employeeId, setEmployeeId] = useState(targetEmployeeId || employees[0]?.id || '');
  const [objective, setObjective] = useState(initialGoal?.objective || '');
  const [keyResult, setKeyResult] = useState(initialGoal?.keyResult || '');
  const [metricType, setMetricType] = useState<EmployeeGoal['metricType']>(
    initialGoal?.metricType || 'percentage'
  );
  const [unit, setUnit] = useState(initialGoal?.unit || '%');
  const [startValue, setStartValue] = useState(initialGoal?.startValue ?? 0);
  const [target, setTarget] = useState(initialGoal?.target ?? 100);
  const [currentValue, setCurrentValue] = useState(initialGoal?.currentValue ?? 0);
  const [weight, setWeight] = useState(initialGoal?.weight ?? 25);
  const [dueDate, setDueDate] = useState(initialGoal?.dueDate || '2027-03-31');
  const [priority, setPriority] = useState<EmployeeGoal['priority']>(
    initialGoal?.priority || 'High'
  );
  const [alignment, setAlignment] = useState(initialGoal?.alignment || 'Company OKR');

  if (!isOpen) return null;

  const currentEmp = employees.find((e) => e.id === employeeId) || selectedEmp;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!objective.trim()) return;

    if (initialGoal) {
      updateGoal(initialGoal.id, {
        objective,
        keyResult,
        metricType,
        unit,
        startValue,
        target,
        currentValue,
        weight,
        dueDate,
        priority,
        alignment,
      });
    } else {
      createGoal({
        cycleId: activePerformanceCycleId,
        employeeId: currentEmp.id,
        employeeName: currentEmp.fullName,
        department: currentEmp.department,
        designation: currentEmp.designation,
        objective,
        keyResult,
        metricType,
        unit,
        startValue,
        target,
        currentValue,
        weight,
        dueDate,
        priority,
        alignment,
        status: 'In Progress',
      });
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl flex flex-col">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between sticky top-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs z-10">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400">
              <Target className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {initialGoal ? 'Edit Objective & Key Result (OKR)' : 'Add New Performance Goal / OKR'}
              </h3>
              <p className="text-xs text-slate-500">
                Define measurable targets with weighted contribution for FY 2026–27
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {/* Employee Selector */}
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Assign to Employee
            </label>
            <select
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              disabled={!!targetEmployeeId || !!initialGoal}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-hidden disabled:opacity-75"
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName} ({emp.employeeCode}) — {emp.designation} [{emp.department}]
                </option>
              ))}
            </select>
          </div>

          {/* Objective Title */}
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Objective (High-Impact Goal) *
            </label>
            <input
              type="text"
              required
              value={objective}
              onChange={(e) => setObjective(e.target.value)}
              placeholder="e.g. Ensure 99.8% Power System Reliability & Zero Compliance Non-Conformances"
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
            />
          </div>

          {/* Key Result */}
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Key Result Description *
            </label>
            <textarea
              required
              rows={2}
              value={keyResult}
              onChange={(e) => setKeyResult(e.target.value)}
              placeholder="Specific verifiable outcome, e.g. Execute 45 substation high-voltage audits with complete NABL documentation"
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 focus:outline-hidden"
            />
          </div>

          {/* Metrics & Target Row */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Metric Type
              </label>
              <select
                value={metricType}
                onChange={(e) => {
                  const m = e.target.value as EmployeeGoal['metricType'];
                  setMetricType(m);
                  if (m === 'percentage') setUnit('%');
                  else if (m === 'currency') setUnit('₹');
                  else if (m === 'boolean') setUnit('Status');
                  else setUnit('Units');
                }}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="percentage">Percentage (%)</option>
                <option value="numeric">Numeric Count</option>
                <option value="currency">Currency (₹)</option>
                <option value="boolean">Milestone / Binary</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Target Value
              </label>
              <input
                type="number"
                required
                value={target}
                onChange={(e) => setTarget(Number(e.target.value))}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Current Value
              </label>
              <input
                type="number"
                value={currentValue}
                onChange={(e) => setCurrentValue(Number(e.target.value))}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Weightage (%) *
              </label>
              <input
                type="number"
                min={5}
                max={100}
                required
                value={weight}
                onChange={(e) => setWeight(Number(e.target.value))}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 font-bold text-blue-600 dark:text-blue-400"
              />
            </div>
          </div>

          {/* Priority & Alignment Row */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Priority Level
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as EmployeeGoal['priority'])}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="Critical">Critical</option>
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Target Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Strategic Alignment
              </label>
              <select
                value={alignment}
                onChange={(e) => setAlignment(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="Company OKR">Corporate Strategic OKR</option>
                <option value="Department Goal">Departmental Milestone</option>
                <option value="Client SLA">Client SLA & Service Uptime</option>
                <option value="NABL Compliance">NABL / Statutory Compliance</option>
              </select>
            </div>
          </div>

          {/* Footer Action */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold shadow-xs transition flex items-center gap-2"
            >
              <Target className="w-4 h-4" />
              {initialGoal ? 'Save Changes' : 'Confirm & Assign Goal'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ==========================================
// 2. MANAGER REVIEW MODAL
// ==========================================
interface ManagerReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  review: EmployeeQuarterlyReview | null;
}

export const ManagerReviewModal: React.FC<ManagerReviewModalProps> = ({
  isOpen,
  onClose,
  review,
}) => {
  const { submitQuarterlyReview } = useHRMS();

  const [rating, setRating] = useState<number>(review?.managerRating || 4.5);
  const [strengths, setStrengths] = useState(
    review?.strengths || 'Strong technical command, decisive problem solver on site, excellent customer communication.'
  );
  const [areasOfImprovement, setAreasOfImprovement] = useState(
    review?.areasOfImprovement || 'Proactive documentation turnaround; delegation to junior site staff.'
  );
  const [keyAchievements, setKeyAchievements] = useState(
    review?.keyAchievements || 'Successfully resolved 12 critical substation alerts ahead of SLA without outage.'
  );
  const [developmentNeeds, setDevelopmentNeeds] = useState(
    review?.developmentNeeds || 'Advanced High-Voltage Relay Protection & Smart Grid Certification.'
  );
  const [recommendedTraining, setRecommendedTraining] = useState(
    review?.recommendedTraining || 'ZKC-MOD-HV-04 High Voltage Diagnostics'
  );
  const [promotionRecommendation, setPromotionRecommendation] =
    useState<EmployeeQuarterlyReview['promotionRecommendation']>(
      review?.promotionRecommendation || 'Ready Now'
    );
  const [meritPercent, setMeritPercent] = useState<number>(
    review?.meritRecommendationPercent || 12
  );
  const [comments, setComments] = useState(
    review?.managerComments || 'Consistently outstanding contribution throughout the quarter.'
  );

  if (!isOpen || !review) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitQuarterlyReview(review.id, {
      managerRating: Number(rating),
      strengths,
      areasOfImprovement,
      keyAchievements,
      developmentNeeds,
      recommendedTraining,
      promotionRecommendation,
      meritRecommendationPercent: Number(meritPercent),
      managerComments: comments,
    });
    onClose();
  };

  const getRatingBadge = (val: number) => {
    if (val >= 4.8) return { label: 'Outstanding (O)', color: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/80 border-emerald-300' };
    if (val >= 4.0) return { label: 'Exceeds Expectations (EE)', color: 'text-blue-600 bg-blue-50 dark:bg-blue-950/80 border-blue-300' };
    if (val >= 3.0) return { label: 'Meets Expectations (ME)', color: 'text-indigo-600 bg-indigo-50 dark:bg-indigo-950/80 border-indigo-300' };
    if (val >= 2.0) return { label: 'Needs Improvement (NI)', color: 'text-amber-600 bg-amber-50 dark:bg-amber-950/80 border-amber-300' };
    return { label: 'Unsatisfactory (U)', color: 'text-rose-600 bg-rose-50 dark:bg-rose-950/80 border-rose-300' };
  };

  const badge = getRatingBadge(rating);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto shadow-2xl flex flex-col">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between sticky top-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs z-10">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Manager Review & Rating — {review.quarter}
              </h3>
              <p className="text-xs text-slate-500">
                Evaluating: <strong className="text-slate-800 dark:text-slate-200">{review.employeeName}</strong> ({review.designation} · {review.department})
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Employee Self-Score summary */}
        <div className="p-4 mx-6 mt-4 rounded-xl bg-blue-50/50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 flex items-center justify-between text-xs">
          <div>
            <div className="font-semibold text-blue-900 dark:text-blue-300">
              Employee Self-Evaluation Submitted
            </div>
            <div className="text-slate-600 dark:text-slate-400 mt-0.5 italic">
              "{review.selfAssessmentComments || 'Self-assessment submitted on time.'}"
            </div>
          </div>
          <div className="text-right">
            <span className="text-lg font-bold font-mono text-blue-600 dark:text-blue-400">
              {review.selfRating || '4.0'} / 5.0
            </span>
            <div className="text-[10px] uppercase text-slate-400 font-bold">Self Score</div>
          </div>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          {/* Manager 5-Point Rating Slider */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-bold text-slate-800 dark:text-slate-200 text-sm flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
                Manager Overall 5-Point Performance Rating *
              </label>
              <div className="flex items-center gap-2">
                <span className={`px-2.5 py-0.5 rounded-full font-bold border text-xs ${badge.color}`}>
                  {badge.label}
                </span>
                <span className="text-xl font-bold font-mono text-slate-900 dark:text-white">
                  {rating.toFixed(1)} / 5.0
                </span>
              </div>
            </div>

            <input
              type="range"
              min="1.0"
              max="5.0"
              step="0.1"
              value={rating}
              onChange={(e) => setRating(parseFloat(e.target.value))}
              className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-emerald-600"
            />
            <div className="flex justify-between text-[10px] text-slate-400 font-mono">
              <span>1.0 Unsatisfactory</span>
              <span>2.0 Needs Imp.</span>
              <span>3.0 Meets Exp.</span>
              <span>4.0 Exceeds</span>
              <span>5.0 Outstanding</span>
            </div>
          </div>

          {/* Strengths & Improvement */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Core Strengths & High-Impact Contributions *
              </label>
              <textarea
                required
                rows={3}
                value={strengths}
                onChange={(e) => setStrengths(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Areas for Improvement / Growth Opportunities *
              </label>
              <textarea
                required
                rows={3}
                value={areasOfImprovement}
                onChange={(e) => setAreasOfImprovement(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Key Achievements & Development Needs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Key Verifiable Achievements
              </label>
              <textarea
                rows={2}
                value={keyAchievements}
                onChange={(e) => setKeyAchievements(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Development & Upskilling Needs
              </label>
              <textarea
                rows={2}
                value={developmentNeeds}
                onChange={(e) => setDevelopmentNeeds(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Promotion & Merit */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Promotion Readiness
              </label>
              <select
                value={promotionRecommendation}
                onChange={(e) =>
                  setPromotionRecommendation(
                    e.target.value as EmployeeQuarterlyReview['promotionRecommendation']
                  )
                }
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="Ready Now">Ready Now (High Potential)</option>
                <option value="Ready in 6-12 Months">Ready in 6–12 Months</option>
                <option value="Well Placed">Well Placed in Current Role</option>
                <option value="Needs Development">Needs Development</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Recommended Merit Increment (%)
              </label>
              <input
                type="number"
                min={0}
                max={35}
                value={meritPercent}
                onChange={(e) => setMeritPercent(Number(e.target.value))}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 font-bold"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Mandatory LMS Course
              </label>
              <input
                type="text"
                value={recommendedTraining}
                onChange={(e) => setRecommendedTraining(e.target.value)}
                placeholder="Course code or title"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {/* Final Comments */}
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Final Manager Remarks *
            </label>
            <textarea
              required
              rows={2}
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100"
            />
          </div>

          {/* Footer Action */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold shadow-xs transition flex items-center gap-2"
            >
              <Award className="w-4 h-4" />
              Sign & Send for Employee Acknowledgement
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ==========================================
// 3. EMPLOYEE ACKNOWLEDGE / DISPUTE MODAL
// ==========================================
interface AcknowledgeReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  review: EmployeeQuarterlyReview | null;
}

export const AcknowledgeReviewModal: React.FC<AcknowledgeReviewModalProps> = ({
  isOpen,
  onClose,
  review,
}) => {
  const { acknowledgeQuarterlyReview } = useHRMS();
  const [comments, setComments] = useState(
    'I have reviewed the feedback and agree with the ratings and action plans for next quarter.'
  );
  const [isDispute, setIsDispute] = useState(false);
  const [disputeNotes, setDisputeNotes] = useState('');

  if (!isOpen || !review) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    acknowledgeQuarterlyReview(review.id, comments, isDispute, disputeNotes);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl p-6 text-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950 text-blue-600">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Employee Review Sign-off — {review.quarter}
              </h3>
              <p className="text-[11px] text-slate-500">
                Manager Rating: <strong className="text-emerald-600">{review.managerRating} / 5.0 ({review.managerRatingBand})</strong>
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1">
          <div className="font-semibold text-slate-700 dark:text-slate-300">Manager Evaluation Summary:</div>
          <p className="text-slate-600 dark:text-slate-400 italic">"{review.managerComments}"</p>
          <div className="text-[10px] text-slate-500 pt-1">
            Strengths: {review.strengths} · Improvement: {review.areasOfImprovement}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Employee Acknowledgement Comments *
            </label>
            <textarea
              required
              rows={3}
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
            />
          </div>

          {/* Dispute Toggle */}
          <div className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 space-y-2">
            <label className="flex items-center gap-2 cursor-pointer font-bold text-amber-900 dark:text-amber-300">
              <input
                type="checkbox"
                checked={isDispute}
                onChange={(e) => setIsDispute(e.target.checked)}
                className="w-4 h-4 rounded-sm text-amber-600 focus:ring-amber-500"
              />
              Raise Rating Disagreement / Formal Dispute to HR
            </label>
            {isDispute && (
              <div>
                <label className="block text-[11px] font-semibold text-amber-800 dark:text-amber-400 mb-1">
                  Dispute Grounds & Evidence *
                </label>
                <textarea
                  required
                  rows={2}
                  value={disputeNotes}
                  onChange={(e) => setDisputeNotes(e.target.value)}
                  placeholder="Detail why you disagree with specific scores or comments..."
                  className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 rounded-xl text-slate-900 dark:text-slate-100"
                />
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              className={`px-5 py-2 text-white font-bold rounded-xl transition ${
                isDispute ? 'bg-amber-600 hover:bg-amber-700' : 'bg-emerald-600 hover:bg-emerald-700'
              }`}
            >
              {isDispute ? 'Submit Formal Dispute to HR' : 'Sign & Certify Acknowledgement'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ==========================================
// 4. REQUEST 360 FEEDBACK MODAL
// ==========================================
interface Request360ModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetEmployeeId?: string;
}

export const Request360Modal: React.FC<Request360ModalProps> = ({
  isOpen,
  onClose,
  targetEmployeeId,
}) => {
  const { employees, create360Request, activePerformanceCycleId } = useHRMS();

  const [targetId, setTargetId] = useState(targetEmployeeId || employees[0]?.id || '');
  const [reviewerId, setReviewerId] = useState(employees[1]?.id || '');
  const [relationship, setRelationship] =
    useState<Feedback360Request['relationship']>('Peer');
  const [dueDate, setDueDate] = useState('2026-12-15');
  const [isAnonymous, setIsAnonymous] = useState(true);

  if (!isOpen) return null;

  const targetEmp = employees.find((e) => e.id === targetId) || employees[0];
  const reviewerEmp = employees.find((e) => e.id === reviewerId) || employees[1];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    create360Request({
      cycleId: activePerformanceCycleId,
      employeeId: targetEmp.id,
      employeeName: targetEmp.fullName,
      reviewerId: reviewerEmp.id,
      reviewerName: reviewerEmp.fullName,
      relationship,
      status: 'Pending',
      dueDate,
      isAnonymous,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-6 text-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-purple-50 dark:bg-purple-950 text-purple-600">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Initiate 360° Multi-Rater Feedback
              </h3>
              <p className="text-[11px] text-slate-500">
                Collect comprehensive multi-angle perspective
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Employee Being Evaluated
            </label>
            <select
              value={targetId}
              onChange={(e) => setTargetId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName} ({emp.employeeCode}) — {emp.designation}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Selected Reviewer (Rater)
            </label>
            <select
              value={reviewerId}
              onChange={(e) => setReviewerId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
            >
              {employees
                .filter((e) => e.id !== targetId)
                .map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName} ({emp.employeeCode}) — {emp.designation}
                  </option>
                ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Relationship
              </label>
              <select
                value={relationship}
                onChange={(e) =>
                  setRelationship(e.target.value as Feedback360Request['relationship'])
                }
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              >
                <option value="Peer">Peer / Colleague</option>
                <option value="Direct Report">Direct Report</option>
                <option value="Manager">Cross-Functional Manager</option>
                <option value="Project Lead">Project / Site Lead</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Response Due Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              id="anon-cb"
              checked={isAnonymous}
              onChange={(e) => setIsAnonymous(e.target.checked)}
              className="w-4 h-4 rounded-sm text-purple-600 focus:ring-purple-500"
            />
            <label htmlFor="anon-cb" className="text-slate-700 dark:text-slate-300 font-semibold cursor-pointer">
              Keep Feedback Anonymous (identity hidden from employee)
            </label>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl transition"
            >
              Dispatch 360° Questionnaire
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ==========================================
// 5. SUBMIT 360 FEEDBACK MODAL
// ==========================================
interface Submit360ModalProps {
  isOpen: boolean;
  onClose: () => void;
  request: Feedback360Request | null;
}

export const Submit360Modal: React.FC<Submit360ModalProps> = ({
  isOpen,
  onClose,
  request,
}) => {
  const { submit360Feedback } = useHRMS();

  const [q1, setQ1] = useState(4.5);
  const [q2, setQ2] = useState(4.8);
  const [q3, setQ3] = useState(4.2);
  const [q4, setQ4] = useState(4.6);
  const [strengths, setStrengths] = useState(
    'Incredible domain expertise in substation diagnostics; highly approachable mentor.'
  );
  const [areasToDevelop, setAreasToDevelop] = useState(
    'Could communicate shift handovers in advance during emergency site deployments.'
  );

  if (!isOpen || !request) return null;

  const avg = Number(((q1 + q2 + q3 + q4) / 4).toFixed(1));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submit360Feedback(request.id, {
      ratings: {
        technicalCompetence: q1,
        teamworkAndCollaboration: q2,
        problemSolvingAndExecution: q3,
        communicationAndLeadership: q4,
      },
      overallRating: avg,
      strengths,
      areasToDevelop,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl p-6 text-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              360° Feedback Questionnaire for {request.employeeName}
            </h3>
            <p className="text-[11px] text-slate-500">
              Role: {request.relationship} · Confidential multi-rater input
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Competency 1 */}
          <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl space-y-1">
            <div className="flex justify-between font-semibold text-slate-800 dark:text-slate-200">
              <span>1. Technical & Professional Competence</span>
              <span className="font-mono text-purple-600 dark:text-purple-400 font-bold">{q1.toFixed(1)} / 5.0</span>
            </div>
            <input
              type="range"
              min="1"
              max="5"
              step="0.1"
              value={q1}
              onChange={(e) => setQ1(parseFloat(e.target.value))}
              className="w-full accent-purple-600"
            />
          </div>

          {/* Competency 2 */}
          <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl space-y-1">
            <div className="flex justify-between font-semibold text-slate-800 dark:text-slate-200">
              <span>2. Teamwork, Reliability & Cross-functional Collaboration</span>
              <span className="font-mono text-purple-600 dark:text-purple-400 font-bold">{q2.toFixed(1)} / 5.0</span>
            </div>
            <input
              type="range"
              min="1"
              max="5"
              step="0.1"
              value={q2}
              onChange={(e) => setQ2(parseFloat(e.target.value))}
              className="w-full accent-purple-600"
            />
          </div>

          {/* Competency 3 */}
          <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl space-y-1">
            <div className="flex justify-between font-semibold text-slate-800 dark:text-slate-200">
              <span>3. Problem Solving, Execution & Safety Ownership</span>
              <span className="font-mono text-purple-600 dark:text-purple-400 font-bold">{q3.toFixed(1)} / 5.0</span>
            </div>
            <input
              type="range"
              min="1"
              max="5"
              step="0.1"
              value={q3}
              onChange={(e) => setQ3(parseFloat(e.target.value))}
              className="w-full accent-purple-600"
            />
          </div>

          {/* Competency 4 */}
          <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl space-y-1">
            <div className="flex justify-between font-semibold text-slate-800 dark:text-slate-200">
              <span>4. Communication, Accountability & Leadership Presence</span>
              <span className="font-mono text-purple-600 dark:text-purple-400 font-bold">{q4.toFixed(1)} / 5.0</span>
            </div>
            <input
              type="range"
              min="1"
              max="5"
              step="0.1"
              value={q4}
              onChange={(e) => setQ4(parseFloat(e.target.value))}
              className="w-full accent-purple-600"
            />
          </div>

          {/* Qualitative Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Top Strengths & Examples
              </label>
              <textarea
                rows={3}
                required
                value={strengths}
                onChange={(e) => setStrengths(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Constructive Development Advice
              </label>
              <textarea
                rows={3}
                required
                value={areasToDevelop}
                onChange={(e) => setAreasToDevelop(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="p-3 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 rounded-xl flex items-center justify-between">
            <span className="font-bold text-purple-950 dark:text-purple-200">Calculated Composite Rater Score:</span>
            <span className="text-base font-bold font-mono text-purple-700 dark:text-purple-300">{avg} / 5.0</span>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl transition"
            >
              Submit 360° Evaluation
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ==========================================
// 6. CREATE PIP MODAL
// ==========================================
interface CreatePIPModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetEmployeeId?: string;
}

export const CreatePIPModal: React.FC<CreatePIPModalProps> = ({
  isOpen,
  onClose,
  targetEmployeeId,
}) => {
  const { employees, createPIP, getActorDisplayName } = useHRMS();

  const [employeeId, setEmployeeId] = useState(targetEmployeeId || employees[0]?.id || '');
  const [reason, setReason] = useState('Sub-par milestone completion and quality audit failures.');
  const [performanceGaps, setPerformanceGaps] = useState(
    'Consistently failing SLA turnaround for calibration certificates and test field notes.'
  );
  const [actionPlan, setActionPlan] = useState(
    'Weekly 1-on-1 check-ins with Senior Technical Officer; 100% peer QA review of all test documentation prior to customer handover.'
  );
  const [successCriteria, setSuccessCriteria] = useState(
    'Achieve 100% documentation accuracy with zero customer non-conformances over 60 consecutive days.'
  );
  const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
  const [endDate, setEndDate] = useState(
    new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
  );
  const [frequency, setFrequency] = useState<'Weekly' | 'Bi-Weekly' | 'Monthly'>('Weekly');

  useEffect(() => {
    if (targetEmployeeId) setEmployeeId(targetEmployeeId);
  }, [targetEmployeeId]);

  if (!isOpen) return null;

  const currentEmp = employees.find((e) => e.id === employeeId) || employees[0];
  if (!currentEmp) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createPIP({
      employeeId: currentEmp.id,
      employeeName: currentEmp.fullName,
      department: currentEmp.department,
      designation: currentEmp.designation,
      managerName: currentEmp.reportingManager || getActorDisplayName(),
      startDate,
      endDate,
      checkInFrequency: frequency,
      reason,
      performanceGaps,
      actionPlan,
      successCriteria,
      supportProvided: 'Dedicated mentorship from Lead Engineer, weekly calibration refresher labs.',
      status: 'Active',
      milestones: [
        {
          id: `m1-${Date.now()}`,
          date: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          targetDescription: 'Complete refresher training on high-voltage test protocol',
          status: 'Pending',
        },
        {
          id: `m2-${Date.now()}`,
          date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          targetDescription: 'Achieve zero non-conformance across 10 consecutive field jobs',
          status: 'Pending',
        },
      ],
      hrCoordinator: getActorDisplayName(),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl p-6 text-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-950 text-amber-600">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Initiate Performance Improvement Plan (PIP)
              </h3>
              <p className="text-[11px] text-slate-500">
                Formal 30–60 day structured support & evaluation framework
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Select Employee
            </label>
            <select
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName} ({emp.employeeCode}) — {emp.designation} [{emp.department}]
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Primary Reason for PIP *
            </label>
            <input
              type="text"
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Specific Performance Gaps & Evidence *
            </label>
            <textarea
              rows={2}
              required
              value={performanceGaps}
              onChange={(e) => setPerformanceGaps(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Action Plan & Milestones
              </label>
              <textarea
                rows={2}
                required
                value={actionPlan}
                onChange={(e) => setActionPlan(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Measurable Success Criteria
              </label>
              <textarea
                rows={2}
                required
                value={successCriteria}
                onChange={(e) => setSuccessCriteria(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Target End Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Check-in Cadence
              </label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as any)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              >
                <option value="Weekly">Weekly Check-in</option>
                <option value="Bi-Weekly">Bi-Weekly</option>
                <option value="Monthly">Monthly</option>
              </select>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl transition"
            >
              Issue Formal PIP
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ==========================================
// 7. PROMOTION & MERIT RECOMMENDATION MODAL
// ==========================================
interface PromotionModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetEmployeeId?: string;
}

export const PromotionModal: React.FC<PromotionModalProps> = ({
  isOpen,
  onClose,
  targetEmployeeId,
}) => {
  const {
    employees,
    branches,
    departmentMaster,
    submitPromotionRecommendation,
    activePerformanceCycleId,
    getActorDisplayName,
  } = useHRMS();

  const [employeeId, setEmployeeId] = useState(targetEmployeeId || employees[0]?.id || '');
  const [proposedDesignation, setProposedDesignation] = useState('');
  const [proposedDepartment, setProposedDepartment] = useState('');
  const [proposedBranch, setProposedBranch] = useState('');
  const [proposedReportingManager, setProposedReportingManager] = useState('');
  const [meritPercent, setMeritPercent] = useState<number>(15);
  const [effectiveDate, setEffectiveDate] = useState(new Date().toISOString().split('T')[0]);
  const [justification, setJustification] = useState(
    'Demonstrated extraordinary technical leadership and high reliability across complex power projects.'
  );

  useEffect(() => {
    if (targetEmployeeId) {
      setEmployeeId(targetEmployeeId);
    }
  }, [targetEmployeeId]);

  const currentEmp = employees.find((e) => e.id === employeeId) || employees[0];

  useEffect(() => {
    if (currentEmp) {
      setProposedDepartment(currentEmp.department || '');
      setProposedBranch(currentEmp.branchId || currentEmp.branch || '');
      setProposedReportingManager(currentEmp.reportingManager || '');
    }
  }, [currentEmp?.id]);

  if (!isOpen || !currentEmp) return null;

  const currentCtc = currentEmp.annualCtc || currentEmp.grossSalary * 12 || 850000;
  const incrementAmount = Math.round((currentCtc * meritPercent) / 100);
  const proposedCtc = currentCtc + incrementAmount;

  const hrLead = employees.find((e) => /hr|human resource/i.test(e.designation))?.fullName || 'Head of HR';
  const financeLead =
    employees.find((e) => /finance|accounts|cfo/i.test(e.designation))?.fullName || 'Finance Director';
  const mdLead =
    employees.find((e) => /managing director|ceo/i.test(e.designation))?.fullName || 'Managing Director';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitPromotionRecommendation({
      cycleId: activePerformanceCycleId,
      employeeId: currentEmp.id,
      employeeName: currentEmp.fullName,
      currentDesignation: currentEmp.designation,
      proposedDesignation: proposedDesignation.trim() || `Senior ${currentEmp.designation}`,
      proposedDepartment:
        proposedDepartment && proposedDepartment !== currentEmp.department ? proposedDepartment : undefined,
      proposedBranch:
        proposedBranch && proposedBranch !== (currentEmp.branchId || currentEmp.branch)
          ? proposedBranch
          : undefined,
      proposedReportingManager:
        proposedReportingManager && proposedReportingManager !== currentEmp.reportingManager
          ? proposedReportingManager
          : undefined,
      department: currentEmp.department,
      branch: currentEmp.branch,
      currentCTC: currentCtc,
      proposedCTC: proposedCtc,
      meritPercentage: meritPercent,
      justification,
      effectiveDate,
      status: 'Department Approval',
      approvalChain: [
        {
          tier: 1,
          role: 'Reporting Manager / HOD',
          approverName: currentEmp.reportingManager || getActorDisplayName(),
          decision: 'approved',
          date: new Date().toISOString().replace('T', ' ').substring(0, 16),
          comments: 'Submitted by manager/HR for multi-tier approval.',
        },
        {
          tier: 2,
          role: 'Head of HR',
          approverName: hrLead,
          decision: 'pending',
        },
        {
          tier: 3,
          role: 'Finance Director',
          approverName: financeLead,
          decision: 'pending',
        },
        {
          tier: 4,
          role: 'Managing Director',
          approverName: mdLead,
          decision: 'pending',
        },
      ],
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl p-6 text-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Merit Promotion & Compensation Revision Proposal
              </h3>
              <p className="text-[11px] text-slate-500">
                Automated CTC calculation and 4-tier enterprise governance approval
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Select Employee
            </label>
            <select
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
            >
              {employees.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName} ({emp.employeeCode}) — {emp.designation} (Current CTC: ₹{(emp.annualCtc || emp.grossSalary * 12 || 850000).toLocaleString('en-IN')})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Current Designation
              </label>
              <input
                type="text"
                disabled
                value={currentEmp.designation}
                className="w-full px-3 py-2 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-600 dark:text-slate-300"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Proposed New Designation *
              </label>
              <input
                type="text"
                required
                value={proposedDesignation}
                onChange={(e) => setProposedDesignation(e.target.value)}
                placeholder={`e.g. Lead ${currentEmp.designation}`}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 font-semibold"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Department (Optional Change)
              </label>
              <select
                value={proposedDepartment}
                onChange={(e) => setProposedDepartment(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              >
                {departmentMaster.map((d) => (
                  <option key={d.id} value={d.name}>
                    {d.name}
                  </option>
                ))}
                {!departmentMaster.some((d) => d.name === currentEmp.department) && (
                  <option value={currentEmp.department}>{currentEmp.department}</option>
                )}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Branch (Optional Transfer)
              </label>
              <select
                value={proposedBranch}
                onChange={(e) => setProposedBranch(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              >
                {branches.filter((b) => b.status === 'Active').map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Reporting Manager
              </label>
              <select
                value={proposedReportingManager}
                onChange={(e) => setProposedReportingManager(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              >
                <option value="">Keep Current ({currentEmp.reportingManager || 'Unassigned'})</option>
                {employees
                  .filter((e) => e.id !== currentEmp.id && e.status === 'Active')
                  .map((mgr) => (
                    <option key={mgr.id} value={mgr.fullName}>
                      {mgr.fullName} ({mgr.designation})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {/* Interactive CTC Calculator Card */}
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-3">
            <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <DollarSign className="w-4 h-4 text-emerald-600" />
                Live Compensation & Merit Calculator
              </span>
              <span className="text-emerald-600 dark:text-emerald-400 font-mono font-bold">
                +{meritPercent}% Increment
              </span>
            </div>

            <div className="flex items-center gap-4">
              <input
                type="range"
                min="0"
                max="35"
                step="1"
                value={meritPercent}
                onChange={(e) => setMeritPercent(parseInt(e.target.value))}
                className="flex-1 accent-emerald-600"
              />
              <div className="w-20">
                <input
                  type="number"
                  min="0"
                  max="40"
                  value={meritPercent}
                  onChange={(e) => setMeritPercent(Number(e.target.value))}
                  className="w-full px-2 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-lg text-center font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 dark:border-slate-700 text-center font-mono">
              <div className="p-2 bg-white dark:bg-slate-900 rounded-lg">
                <div className="text-[10px] text-slate-400 font-sans">Current CTC</div>
                <div className="font-bold text-slate-700 dark:text-slate-300">
                  ₹{currentCtc.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="p-2 bg-white dark:bg-slate-900 rounded-lg">
                <div className="text-[10px] text-slate-400 font-sans">Increment Amount</div>
                <div className="font-bold text-emerald-600 dark:text-emerald-400">
                  +₹{incrementAmount.toLocaleString('en-IN')}
                </div>
              </div>
              <div className="p-2 bg-white dark:bg-slate-900 rounded-lg">
                <div className="text-[10px] text-slate-400 font-sans">Proposed New CTC</div>
                <div className="font-bold text-blue-600 dark:text-blue-400">
                  ₹{proposedCtc.toLocaleString('en-IN')}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Effective Promotion Date
              </label>
              <input
                type="date"
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Approval Workflow Routing
              </label>
              <input
                type="text"
                disabled
                value="Manager → HR → Finance → Managing Director"
                className="w-full px-3 py-2 bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-500"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Merit Justification & Accomplishments *
            </label>
            <textarea
              rows={3}
              required
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition flex items-center gap-1.5"
            >
              <TrendingUp className="w-4 h-4" />
              Submit Proposal to Tier 1
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ==========================================
// 8. KPI TEMPLATE MODAL
// ==========================================
interface KPITemplateModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTemplate?: KPITemplate | null;
}

export const KPITemplateModal: React.FC<KPITemplateModalProps> = ({
  isOpen,
  onClose,
  initialTemplate,
}) => {
  const { createKPITemplate, updateKPITemplate } = useHRMS();

  const [title, setTitle] = useState(initialTemplate?.title || '');
  const [department, setDepartment] = useState(initialTemplate?.department || 'Electrical Engineering');
  const [designation, setDesignation] = useState(initialTemplate?.designation || 'Electrical Engineer');
  const [description, setDescription] = useState(initialTemplate?.description || '');
  const [items, setItems] = useState(
    initialTemplate?.items || [
      {
        kpiName: 'Substation Diagnostic Accuracy & Uptime',
        description: 'Verify 99.8% equipment availability with zero repeat breakdown faults',
        measurementUnit: '%',
        targetScale: '99.8%',
        defaultWeight: 35,
        category: 'Technical Delivery',
      },
      {
        kpiName: 'NABL ISO 17025 Calibration Turnaround',
        description: 'Issue certified lab test reports within 48 hours of inspection',
        measurementUnit: 'Hours',
        targetScale: '< 48h',
        defaultWeight: 35,
        category: 'Quality & Compliance',
      },
      {
        kpiName: 'Team Safety Protocol & Site Mentorship',
        description: 'Lead safety tool talks; maintain 100% zero-injury record',
        measurementUnit: '%',
        targetScale: '100%',
        defaultWeight: 30,
        category: 'Safety & People',
      },
    ]
  );

  if (!isOpen) return null;

  const totalWeight = items.reduce((acc, curr) => acc + (curr.defaultWeight ?? curr.weight ?? 0), 0);

  const addItem = () => {
    setItems([
      ...items,
      {
        kpiName: 'New Metric Objective',
        description: 'Key performance standard description',
        measurementUnit: '%',
        targetScale: '95%',
        defaultWeight: 20,
        category: 'Operational',
      },
    ]);
  };

  const removeItem = (idx: number) => {
    setItems(items.filter((_, i) => i !== idx));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    if (initialTemplate) {
      updateKPITemplate(initialTemplate.id, {
        title,
        department,
        designation,
        description,
        items,
      });
    } else {
      createKPITemplate({
        title,
        department,
        designation,
        description,
        items,
        isActive: true,
      });
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto shadow-2xl p-6 text-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950 text-blue-600">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {initialTemplate ? 'Edit Master KPI Template' : 'Add Department KPI Template'}
              </h3>
              <p className="text-[11px] text-slate-500">
                Standardized competencies and weighted goals for role-based auto-assignment
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Template Name *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Electrical Engineering KPI Framework"
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Target Department
              </label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Applicable Designation
              </label>
              <input
                type="text"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Template Description & Objective
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Summary of performance criteria..."
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
            />
          </div>

          {/* KPI Items List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-2">
                Standard Weighted KPI Competencies ({items.length})
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                    totalWeight === 100
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                  }`}
                >
                  Total Weight: {totalWeight}% {totalWeight !== 100 && '(Must equal 100%)'}
                </span>
              </span>
              <button
                type="button"
                onClick={addItem}
                className="px-2.5 py-1 bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400 rounded-lg font-bold flex items-center gap-1 hover:bg-blue-100 transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Metric
              </button>
            </div>

            {items.map((item, idx) => (
              <div
                key={idx}
                className="p-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl space-y-2"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={item.kpiName}
                    onChange={(e) => {
                      const updated = [...items];
                      updated[idx].kpiName = e.target.value;
                      setItems(updated);
                    }}
                    placeholder="KPI Title"
                    className="flex-1 px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg font-bold"
                  />
                  <div className="w-24">
                    <input
                      type="number"
                      value={item.defaultWeight}
                      onChange={(e) => {
                        const updated = [...items];
                        updated[idx].defaultWeight = Number(e.target.value);
                        setItems(updated);
                      }}
                      placeholder="Weight %"
                      className="w-full px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-center font-bold text-blue-600"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItem(idx)}
                    className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={item.description}
                    onChange={(e) => {
                      const updated = [...items];
                      updated[idx].description = e.target.value;
                      setItems(updated);
                    }}
                    placeholder="KPI Criteria Description"
                    className="col-span-2 px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px]"
                  />
                  <input
                    type="text"
                    value={item.targetScale}
                    onChange={(e) => {
                      const updated = [...items];
                      updated[idx].targetScale = e.target.value;
                      setItems(updated);
                    }}
                    placeholder="Target (e.g. 99%)"
                    className="px-2.5 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px]"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition"
            >
              Save Template
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ==========================================
// 9. CREATE QUARTERLY PERFORMANCE REVIEW MODAL
// ==========================================
interface CreateQuarterlyReviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetEmployeeId?: string;
}

export const CreateQuarterlyReviewModal: React.FC<CreateQuarterlyReviewModalProps> = ({
  isOpen,
  onClose,
  targetEmployeeId,
}) => {
  const {
    employees,
    performanceCycles,
    activePerformanceCycleId,
    createQuarterlyReview,
    getActorDisplayName,
  } = useHRMS();

  const activeEmployees = employees.filter((e) => e.status === 'Active');
  const [employeeId, setEmployeeId] = useState(targetEmployeeId || activeEmployees[0]?.id || '');
  const [quarter, setQuarter] = useState('Q1 FY26-27');
  const [reviewerName, setReviewerName] = useState(getActorDisplayName());
  const [goalsSummary, setGoalsSummary] = useState('');
  const [keyAchievements, setKeyAchievements] = useState('');
  const [selfRating, setSelfRating] = useState<number>(4.0);
  const [managerRating, setManagerRating] = useState<number>(4.2);
  const [strengths, setStrengths] = useState('');
  const [areasOfImprovement, setAreasOfImprovement] = useState('');
  const [managerComments, setManagerComments] = useState('');
  const [status, setStatus] = useState<EmployeeQuarterlyReview['status']>('Manager Review');

  useEffect(() => {
    if (isOpen) {
      if (targetEmployeeId) setEmployeeId(targetEmployeeId);
      else if (!employeeId && activeEmployees[0]) setEmployeeId(activeEmployees[0].id);
      setReviewerName(getActorDisplayName());
    }
  }, [isOpen, targetEmployeeId]);

  if (!isOpen) return null;

  const activeCycle = performanceCycles.find((c) => c.id === activePerformanceCycleId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId) return;
    const created = createQuarterlyReview({
      employeeId,
      cycleId: activePerformanceCycleId,
      quarter,
      reviewerName: reviewerName.trim() || getActorDisplayName(),
      goalsSummary: goalsSummary.trim() || undefined,
      keyAchievements: keyAchievements.trim() || undefined,
      selfRating,
      managerRating: status === 'Employee Update' ? undefined : managerRating,
      strengths: strengths.trim() || undefined,
      areasOfImprovement: areasOfImprovement.trim() || undefined,
      managerComments: managerComments.trim() || undefined,
      status,
    });
    if (created) {
      setGoalsSummary('');
      setKeyAchievements('');
      setStrengths('');
      setAreasOfImprovement('');
      setManagerComments('');
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl p-6 text-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950 text-emerald-600">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Create Quarterly Performance Review
              </h3>
              <p className="text-[11px] text-slate-500">
                Linked to canonical Employee ID and active cycle ({activeCycle?.name || activePerformanceCycleId})
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Employee *
              </label>
              <select
                required
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              >
                {activeEmployees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName} ({emp.employeeCode}) — {emp.designation}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Review Period / Quarter *
              </label>
              <select
                value={quarter}
                onChange={(e) => setQuarter(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              >
                <option value="Q1 FY26-27">Q1 FY26-27</option>
                <option value="Q2 FY26-27">Q2 FY26-27</option>
                <option value="Q3 FY26-27">Q3 FY26-27</option>
                <option value="Q4 FY26-27">Q4 FY26-27</option>
                <option value="Q4 FY25-26">Q4 FY25-26</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Reviewer *
              </label>
              <input
                type="text"
                required
                value={reviewerName}
                onChange={(e) => setReviewerName(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Rating (1.0 – 5.0) *
              </label>
              <input
                type="number"
                min="1"
                max="5"
                step="0.1"
                required
                value={managerRating}
                onChange={(e) => setManagerRating(Number(e.target.value))}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 font-mono font-bold"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Workflow Stage
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as EmployeeQuarterlyReview['status'])}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              >
                <option value="Employee Update">Employee Update</option>
                <option value="Manager Review">Manager Review</option>
                <option value="Employee Acknowledgement">Employee Acknowledgement</option>
                <option value="HR Review">HR Review</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Goals & Deliverables Summary
              </label>
              <textarea
                rows={2}
                value={goalsSummary}
                onChange={(e) => setGoalsSummary(e.target.value)}
                placeholder="Key objectives reviewed for this quarter..."
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Key Achievements
              </label>
              <textarea
                rows={2}
                value={keyAchievements}
                onChange={(e) => setKeyAchievements(e.target.value)}
                placeholder="Measurable outcomes delivered..."
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Strengths
              </label>
              <textarea
                rows={2}
                value={strengths}
                onChange={(e) => setStrengths(e.target.value)}
                placeholder="Demonstrated core competencies..."
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Areas of Improvement
              </label>
              <textarea
                rows={2}
                value={areasOfImprovement}
                onChange={(e) => setAreasOfImprovement(e.target.value)}
                placeholder="Focus areas for next quarter..."
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Reviewer Feedback & Comments *
            </label>
            <textarea
              rows={2}
              required
              value={managerComments}
              onChange={(e) => setManagerComments(e.target.value)}
              placeholder="Overall quarterly assessment and guidance..."
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition flex items-center gap-1.5"
            >
              <Award className="w-4 h-4" />
              Save Quarterly Review
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ==========================================
// 10. CREATE ANNUAL APPRAISAL MODAL
// ==========================================
interface CreateAnnualAppraisalModalProps {
  isOpen: boolean;
  onClose: () => void;
  targetEmployeeId?: string;
}

export const CreateAnnualAppraisalModal: React.FC<CreateAnnualAppraisalModalProps> = ({
  isOpen,
  onClose,
  targetEmployeeId,
}) => {
  const {
    employees,
    performanceCycles,
    activePerformanceCycleId,
    createAnnualAppraisal,
    getActorDisplayName,
  } = useHRMS();

  const activeEmployees = employees.filter((e) => e.status === 'Active');
  const activeCycle = performanceCycles.find((c) => c.id === activePerformanceCycleId);

  const [employeeId, setEmployeeId] = useState(targetEmployeeId || activeEmployees[0]?.id || '');
  const [financialYear, setFinancialYear] = useState(activeCycle?.financialYear || 'FY 2026-27');
  const [reviewerName, setReviewerName] = useState(getActorDisplayName());
  const [managerScore, setManagerScore] = useState<number>(4.3);
  const [goalsSummary, setGoalsSummary] = useState('');
  const [strengths, setStrengths] = useState('');
  const [areasOfImprovement, setAreasOfImprovement] = useState('');
  const [appraisalSummary, setAppraisalSummary] = useState('');
  const [promotionRecommended, setPromotionRecommended] = useState(false);
  const [proposedDesignation, setProposedDesignation] = useState('');
  const [meritIncrementPercent, setMeritIncrementPercent] = useState<number>(10);
  const [effectiveDate, setEffectiveDate] = useState(new Date().toISOString().split('T')[0]);
  const [status, setStatus] = useState<EmployeeAnnualAppraisal['status']>('Completed');

  useEffect(() => {
    if (isOpen) {
      if (targetEmployeeId) setEmployeeId(targetEmployeeId);
      else if (!employeeId && activeEmployees[0]) setEmployeeId(activeEmployees[0].id);
      setReviewerName(getActorDisplayName());
      if (activeCycle?.financialYear) setFinancialYear(activeCycle.financialYear);
    }
  }, [isOpen, targetEmployeeId]);

  if (!isOpen) return null;

  const selectedEmp = employees.find((e) => e.id === employeeId);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId) return;
    const created = createAnnualAppraisal({
      employeeId,
      cycleId: activePerformanceCycleId,
      financialYear,
      reviewerName: reviewerName.trim() || getActorDisplayName(),
      goalsSummary: goalsSummary.trim() || undefined,
      managerScore,
      strengths: strengths.trim() || undefined,
      areasOfImprovement: areasOfImprovement.trim() || undefined,
      appraisalSummary: appraisalSummary.trim() || undefined,
      promotionRecommended,
      proposedDesignation: promotionRecommended ? proposedDesignation.trim() || undefined : undefined,
      meritIncrementPercent,
      effectiveDate,
      status,
    });
    if (created) {
      setGoalsSummary('');
      setStrengths('');
      setAreasOfImprovement('');
      setAppraisalSummary('');
      setProposedDesignation('');
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl p-6 text-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950 text-blue-600">
              <Star className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                Create Annual Appraisal Scorecard
              </h3>
              <p className="text-[11px] text-slate-500">
                Composite rating dynamically rolls up employee OKRs, KPIs, 360° feedback & manager score
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Employee *
              </label>
              <select
                required
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              >
                {activeEmployees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName} ({emp.employeeCode}) — {emp.designation}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Appraisal Period / Financial Year *
              </label>
              <input
                type="text"
                required
                value={financialYear}
                onChange={(e) => setFinancialYear(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Reviewer *
              </label>
              <input
                type="text"
                required
                value={reviewerName}
                onChange={(e) => setReviewerName(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Manager Score (1.0 – 5.0) *
              </label>
              <input
                type="number"
                min="1"
                max="5"
                step="0.1"
                required
                value={managerScore}
                onChange={(e) => setManagerScore(Number(e.target.value))}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 font-mono font-bold"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Appraisal Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as EmployeeAnnualAppraisal['status'])}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              >
                <option value="Draft">Draft</option>
                <option value="HR Review">HR Review</option>
                <option value="Calibration">Calibration</option>
                <option value="Final Approval">Final Approval</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Annual Goals Summary
            </label>
            <textarea
              rows={2}
              value={goalsSummary}
              onChange={(e) => setGoalsSummary(e.target.value)}
              placeholder="Summary of annual objectives & key results achieved..."
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Strengths
              </label>
              <textarea
                rows={2}
                value={strengths}
                onChange={(e) => setStrengths(e.target.value)}
                placeholder="Key strengths observed across the cycle..."
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Development / Improvement Areas
              </label>
              <textarea
                rows={2}
                value={areasOfImprovement}
                onChange={(e) => setAreasOfImprovement(e.target.value)}
                placeholder="Targeted growth & skill development goals..."
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Executive Appraisal Summary *
            </label>
            <textarea
              rows={2}
              required
              value={appraisalSummary}
              onChange={(e) => setAppraisalSummary(e.target.value)}
              placeholder="Final performance assessment and merit recommendation notes..."
              className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Merit Increment (%)
              </label>
              <input
                type="number"
                min="0"
                max="50"
                step="0.5"
                value={meritIncrementPercent}
                onChange={(e) => setMeritIncrementPercent(Number(e.target.value))}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Effective Date
              </label>
              <input
                type="date"
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
                className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="flex flex-col justify-center">
              <label className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-300 cursor-pointer mt-4">
                <input
                  type="checkbox"
                  checked={promotionRecommended}
                  onChange={(e) => setPromotionRecommended(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600"
                />
                Recommend Promotion
              </label>
            </div>
          </div>

          {promotionRecommended && (
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Proposed Next Designation
              </label>
              <input
                type="text"
                value={proposedDesignation}
                onChange={(e) => setProposedDesignation(e.target.value)}
                placeholder={selectedEmp ? `e.g. Senior ${selectedEmp.designation}` : 'Proposed designation'}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100"
              />
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition flex items-center gap-1.5"
            >
              <Star className="w-4 h-4" />
              Save Annual Appraisal
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

