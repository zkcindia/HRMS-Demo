import React, { useState } from 'react';
import { useHRMS } from '../../../context/HRMSContext';
import { useRbac } from '../../../hooks/useRbac';
import { ZkcLogo } from '../../common/ZkcLogo';
import {
  TrendingUp,
  Award,
  DollarSign,
  Download,
  Printer,
  FileText,
  Sliders,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ChevronRight,
  ShieldCheck,
  Calendar,
  Layers,
  Settings,
  Plus,
  RefreshCw,
  Clock,
  Sparkles,
} from 'lucide-react';
import { PromotionRecommendation, PerformanceCycle } from '../../../types/performance';

// ==========================================
// TAB 9: PROMOTIONS & MERIT RECOMMENDATIONS TAB
// ==========================================
interface PromotionsMeritTabProps {
  onOpenPromotionModal: () => void;
}

export const PromotionsMeritTab: React.FC<PromotionsMeritTabProps> = ({
  onOpenPromotionModal,
}) => {
  const {
    promotionRecommendations,
    advancePromotionTier,
    employees,
    openDossier,
  } = useHRMS();

  const { can, isEmployeeInScope } = useRbac();
  const canApprovePromo = can('performance', 'approve') || can('performance', 'manage');
  const scopedPromotions = promotionRecommendations.filter((promo) =>
    isEmployeeInScope(promo.employeeId, promo.employeeName)
  );

  const [selectedPromoForLetter, setSelectedPromoForLetter] =
    useState<PromotionRecommendation | null>(null);

  return (
    <div className="space-y-6">
      {/* Title & Actions Bar */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-emerald-600" />
            Merit Promotions & Multi-Tier Compensation Governance
          </h3>
          <p className="text-xs text-slate-500">
            4-Tier Enterprise Chain: Reporting Manager / HOD → Head of HR → Finance Director → Managing Director
          </p>
        </div>

        {canApprovePromo && (
          <button
            onClick={onOpenPromotionModal}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-xs transition flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            + Recommend Promotion
          </button>
        )}
      </div>

      {/* Promotion Proposals List */}
      <div className="space-y-4">
        {scopedPromotions.map((promo) => {
          const emp = employees.find((e) => e.id === promo.employeeId);
          const incrementAmt = promo.proposedCTC - promo.currentCTC;

          return (
            <div
              key={promo.id}
              className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4 text-xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <img
                    src={
                      emp?.avatarUrl ||
                      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80'
                    }
                    alt={promo.employeeName}
                    className="w-12 h-12 rounded-full object-cover border border-slate-300 dark:border-slate-700"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <h4
                        onClick={() => emp && openDossier(emp)}
                        className="text-base font-bold text-slate-900 dark:text-white hover:text-blue-600 cursor-pointer"
                      >
                        {promo.employeeName}
                      </h4>
                      <span className="text-[10px] font-mono font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                        +{promo.meritPercentage}% Merit Increase
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {promo.currentDesignation} →{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {promo.proposedDesignation}
                      </strong>{' '}
                      · {promo.department} ({promo.branch})
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span
                    className={`px-3 py-1 rounded-full font-bold text-[11px] border ${
                      promo.status === 'Approved'
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/80 dark:text-emerald-300'
                        : promo.status === 'Rejected'
                        ? 'bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/80 dark:text-rose-300'
                        : 'bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950/80 dark:text-blue-300'
                    }`}
                  >
                    {promo.status}
                  </span>
                </div>
              </div>

              {/* Compensation Difference Box */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl font-mono text-center">
                <div className="p-2 bg-white dark:bg-slate-900 rounded-lg">
                  <div className="text-[10px] text-slate-400 font-sans">Current Annual CTC</div>
                  <div className="font-bold text-slate-700 dark:text-slate-300">
                    ₹{promo.currentCTC.toLocaleString('en-IN')}
                  </div>
                </div>
                <div className="p-2 bg-white dark:bg-slate-900 rounded-lg">
                  <div className="text-[10px] text-slate-400 font-sans">Approved Revision</div>
                  <div className="font-bold text-emerald-600 dark:text-emerald-400">
                    +₹{incrementAmt.toLocaleString('en-IN')} (+{promo.meritPercentage}%)
                  </div>
                </div>
                <div className="p-2 bg-white dark:bg-slate-900 rounded-lg">
                  <div className="text-[10px] text-slate-400 font-sans">Proposed New CTC</div>
                  <div className="font-bold text-blue-600 dark:text-blue-400">
                    ₹{promo.proposedCTC.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50/50 dark:bg-slate-800/30 text-slate-600 dark:text-slate-300 italic">
                Justification: "{promo.justification}"
              </div>

              {/* 4-Tier Interactive Stepper */}
              <div className="space-y-2 pt-1">
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  4-Tier Governance Sign-Off Stepper:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  {promo.approvalChain.map((tier) => (
                    <div
                      key={tier.tier}
                      className={`p-3 rounded-xl border flex flex-col justify-between ${
                        tier.decision === 'approved'
                          ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800'
                          : tier.decision === 'rejected'
                          ? 'bg-rose-50/40 dark:bg-rose-950/20 border-rose-300 dark:border-rose-800'
                          : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[10px] uppercase text-slate-400">
                            Tier {tier.tier}
                          </span>
                          {tier.decision === 'approved' ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          ) : tier.decision === 'rejected' ? (
                            <XCircle className="w-4 h-4 text-rose-600" />
                          ) : (
                            <Clock className="w-4 h-4 text-amber-500" />
                          )}
                        </div>
                        <div className="font-bold text-slate-900 dark:text-white mt-1">
                          {tier.role}
                        </div>
                        <div className="text-[10px] text-slate-500">{tier.approverName}</div>
                      </div>

                      {/* Tier Actions if pending */}
                      {tier.decision === 'pending' && canApprovePromo && (
                        <div className="mt-3 pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center gap-1.5">
                          <button
                            onClick={() =>
                              advancePromotionTier(
                                promo.id,
                                tier.tier,
                                'approved',
                                'Approved upon merit assessment'
                              )
                            }
                            className="flex-1 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-bold text-[10px]"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() =>
                              advancePromotionTier(
                                promo.id,
                                tier.tier,
                                'rejected',
                                'Budget limitation'
                              )
                            }
                            className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded font-bold text-[10px]"
                          >
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Footer Actions */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-[11px] text-slate-400 font-mono">
                  Effective Date: {promo.effectiveDate}
                </span>

                {promo.status === 'Approved' && (
                  <button
                    onClick={() => setSelectedPromoForLetter(promo)}
                    className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition flex items-center gap-1.5"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Preview & Generate Promotion Letter
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Promotion Letter Modal Preview */}
      {selectedPromoForLetter && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl p-6 text-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-600" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Promotion & Salary Revision Letter — {selectedPromoForLetter.employeeName}
                </h3>
              </div>
              <button
                onClick={() => setSelectedPromoForLetter(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                ✕
              </button>
            </div>

            {/* Official Letter Document */}
            <div className="p-6 bg-slate-50 dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 font-serif space-y-4 text-slate-800 dark:text-slate-200 leading-relaxed text-[13px]">
              <div className="text-center border-b border-slate-300 dark:border-slate-600 pb-3 space-y-2">
                <div className="flex justify-center">
                  <ZkcLogo size="md" surface="light" />
                </div>
                <h2 className="text-lg font-bold font-sans tracking-wide text-slate-900 dark:text-white">
                  ZKC INDIA PRIVATE LIMITED
                </h2>
                <p className="text-[11px] font-sans text-slate-500">
                  CIN: U31900DL2018PTC334589 · NABL Accredited Power Calibration Laboratory
                </p>
              </div>

              <div className="flex justify-between font-sans text-xs">
                <span>Ref: ZKC/HR/PROMO/2026/044</span>
                <span>Date: {new Date().toLocaleDateString('en-IN')}</span>
              </div>

              <div>
                <strong>To,</strong>
                <br />
                {selectedPromoForLetter.employeeName}
                <br />
                Designation: {selectedPromoForLetter.currentDesignation}
                <br />
                Department: {selectedPromoForLetter.department} · Branch:{' '}
                {selectedPromoForLetter.branch}
              </div>

              <div className="font-bold underline">
                Subject: Promotion to {selectedPromoForLetter.proposedDesignation} & Annual Merit Revision
              </div>

              <p>Dear {selectedPromoForLetter.employeeName},</p>

              <p>
                In recognition of your exceptional performance, leadership ownership, and
                consistent adherence to technical quality standards during the appraisal cycle, the
                Management of ZKC India is pleased to promote you to the position of{' '}
                <strong>{selectedPromoForLetter.proposedDesignation}</strong> with effect from{' '}
                <strong>{selectedPromoForLetter.effectiveDate}</strong>.
              </p>

              <div className="p-3 bg-white dark:bg-slate-900 rounded-lg border font-sans text-xs space-y-1">
                <div className="flex justify-between">
                  <span>New Designation:</span>
                  <strong>{selectedPromoForLetter.proposedDesignation}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Revised Annual CTC:</span>
                  <strong className="text-emerald-600 font-mono">
                    ₹{selectedPromoForLetter.proposedCTC.toLocaleString('en-IN')} Per Annum
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span>Merit Increment Percentage:</span>
                  <strong className="text-blue-600 font-mono">
                    +{selectedPromoForLetter.meritPercentage}%
                  </strong>
                </div>
              </div>

              <p>
                We congratulate you on this milestone and look forward to your continued leadership
                and dedication toward elevating our corporate mission.
              </p>

              <div className="pt-4 flex justify-between font-sans text-xs">
                <div>
                  <strong>
                    {employees.find((e) => /managing director|ceo/i.test(e.designation))?.fullName ||
                      'Authorized Signatory'}
                  </strong>
                  <br />
                  Managing Director
                </div>
                <div>
                  <strong>
                    {employees.find((e) => /hr|human resource/i.test(e.designation))?.fullName ||
                      'Authorized Signatory'}
                  </strong>
                  <br />
                  Head of Human Resources
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                onClick={() => setSelectedPromoForLetter(null)}
                className="px-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl"
              >
                Close
              </button>
              <button
                onClick={() => {
                  window.print();
                }}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl flex items-center gap-1.5"
              >
                <Printer className="w-4 h-4" />
                Print Letter
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ==========================================
// TAB 10: CALIBRATION & BELL CURVE TAB
// ==========================================
export const CalibrationTab: React.FC = () => {
  const { annualAppraisals } = useHRMS();
  const { isEmployeeInScope } = useRbac();
  const scopedAppraisals = annualAppraisals.filter((a) =>
    isEmployeeInScope(a.employeeId, a.employeeName)
  );

  const total = scopedAppraisals.length || 1;
  const oCount = scopedAppraisals.filter((a) => a.ratingBand === 'Outstanding (O)').length;
  const eeCount = scopedAppraisals.filter(
    (a) => a.ratingBand === 'Exceeds Expectations (EE)'
  ).length;
  const meCount = scopedAppraisals.filter((a) => a.ratingBand === 'Meets Expectations (ME)').length;
  const niCount = scopedAppraisals.filter(
    (a) => a.ratingBand === 'Needs Improvement (NI)'
  ).length;
  const uCount = scopedAppraisals.filter((a) => a.ratingBand === 'Unsatisfactory (U)').length;

  const actualO = Math.round((oCount / total) * 100);
  const actualEE = Math.round((eeCount / total) * 100);
  const actualME = Math.round((meCount / total) * 100);
  const actualNI = Math.round((niCount / total) * 100);
  const actualU = Math.round((uCount / total) * 100);

  // Target Bell Curve benchmarks
  const benchmarkO = 10;
  const benchmarkEE = 25;
  const benchmarkME = 50;
  const benchmarkNI = 10;
  const benchmarkU = 5;

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Sliders className="w-5 h-5 text-indigo-600" />
            Performance Calibration & Bell Curve Normalization
          </h3>
          <p className="text-xs text-slate-500">
            Audit rating equity across departments to avoid lenient inflation or harsh distribution bias
          </p>
        </div>
      </div>

      {/* Bell Curve Visual Comparison Table */}
      <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-6 text-xs">
        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
          Company-Wide Bell Curve: Actual Distribution vs. Target Benchmark
        </h4>

        <div className="space-y-4">
          {/* Outstanding */}
          <div className="space-y-1">
            <div className="flex justify-between font-semibold">
              <span className="text-slate-800 dark:text-slate-200">
                Outstanding (O) · Score 4.8 – 5.0
              </span>
              <span className="font-mono text-emerald-600">
                Actual: {actualO}% ({oCount}) · Benchmark: {benchmarkO}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${actualO}%` }} />
              </div>
              <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-slate-400 rounded-full" style={{ width: `${benchmarkO}%` }} />
              </div>
            </div>
          </div>

          {/* Exceeds */}
          <div className="space-y-1">
            <div className="flex justify-between font-semibold">
              <span className="text-slate-800 dark:text-slate-200">
                Exceeds Expectations (EE) · Score 4.0 – 4.7
              </span>
              <span className="font-mono text-blue-600">
                Actual: {actualEE}% ({eeCount}) · Benchmark: {benchmarkEE}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-blue-500 rounded-full" style={{ width: `${actualEE}%` }} />
              </div>
              <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-slate-400 rounded-full" style={{ width: `${benchmarkEE}%` }} />
              </div>
            </div>
          </div>

          {/* Meets */}
          <div className="space-y-1">
            <div className="flex justify-between font-semibold">
              <span className="text-slate-800 dark:text-slate-200">
                Meets Expectations (ME) · Score 3.0 – 3.9
              </span>
              <span className="font-mono text-indigo-600">
                Actual: {actualME}% ({meCount}) · Benchmark: {benchmarkME}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${actualME}%` }} />
              </div>
              <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-slate-400 rounded-full" style={{ width: `${benchmarkME}%` }} />
              </div>
            </div>
          </div>

          {/* Needs Imp */}
          <div className="space-y-1">
            <div className="flex justify-between font-semibold">
              <span className="text-slate-800 dark:text-slate-200">
                Needs Improvement (NI) · Score 2.0 – 2.9
              </span>
              <span className="font-mono text-amber-600">
                Actual: {actualNI}% ({niCount}) · Benchmark: {benchmarkNI}%
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-amber-500 rounded-full" style={{ width: `${actualNI}%` }} />
              </div>
              <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-slate-400 rounded-full" style={{ width: `${benchmarkNI}%` }} />
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-blue-50/50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 flex items-center gap-3">
          <Sparkles className="w-5 h-5 text-blue-600 shrink-0" />
          <p className="text-blue-900 dark:text-blue-300">
            <strong>Calibration Guidance:</strong> The current distribution exhibits a slight positive skew toward Exceeds Expectations. Head of HR recommends review with Department Heads before locking the merit budget pool.
          </p>
        </div>
      </div>
    </div>
  );
};

// ==========================================
// TAB 11: PERFORMANCE REPORTS & EXPORT HUB
// ==========================================
export const PerformanceReportsTab: React.FC = () => {
  const {
    annualAppraisals,
    quarterlyReviews,
    promotionRecommendations,
    performancePIPs,
    showToast,
  } = useHRMS();
  const { can } = useRbac();
  const canExportPerf = can('performance', 'export');

  const downloadCSV = (filename: string, rows: string[][]) => {
    const csvContent =
      'data:text/csv;charset=utf-8,' + rows.map((e) => e.map((x) => `"${x}"`).join(',')).join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast('success', `Exported ${filename} successfully.`, 'Export Completed');
  };

  const exportAppraisalsCSV = () => {
    const headers = [
      'Employee Code',
      'Employee Name',
      'Department',
      'Designation',
      'OKR Score (40%)',
      'KPI Score (30%)',
      'Manager Score (20%)',
      '360 Score (10%)',
      'Composite Score',
      'Rating Band',
      'Promotion Recommendation',
      'Merit %',
    ];
    const rows = annualAppraisals.map((a) => [
      a.employeeId,
      a.employeeName,
      a.department,
      a.designation,
      String(a.okrScore ?? a.okrWeightedScore ?? 0),
      String(a.kpiScore ?? a.kpiWeightedScore ?? 0),
      String(a.managerScore ?? a.managerRatingWeighted ?? 0),
      String(a.feedback360Score ?? 0),
      String(a.compositeScore ?? a.finalCompositeScore ?? 0),
      a.ratingBand || a.finalRatingLabel || 'Meets Expectations',
      a.promotionRecommendation || (a.promotionRecommended ? 'Recommended' : 'None'),
      `${a.meritIncrementPercent ?? a.meritIncreasePercentage ?? 0}%`,
    ]);
    downloadCSV('ZKC_Annual_Appraisals_Register.csv', [headers, ...rows]);
  };

  const exportQuarterlyCSV = () => {
    const headers = [
      'Review ID',
      'Quarter',
      'Employee Name',
      'Department',
      'Manager Name',
      'Self Rating',
      'Manager Rating',
      'Status',
    ];
    const rows = quarterlyReviews.map((r) => [
      r.id,
      r.quarter,
      r.employeeName,
      r.department,
      r.managerName || r.reportingManager || 'Manager',
      r.selfRating?.toString() || 'Pending',
      r.managerRating?.toString() || 'Pending',
      r.status,
    ]);
    downloadCSV('ZKC_Quarterly_Reviews_Report.csv', [headers, ...rows]);
  };

  const exportPromotionsCSV = () => {
    const headers = [
      'Employee Name',
      'Department',
      'Current Designation',
      'Proposed Designation',
      'Current CTC',
      'Proposed CTC',
      'Merit %',
      'Status',
      'Effective Date',
    ];
    const rows = promotionRecommendations.map((p) => [
      p.employeeName,
      p.department,
      p.currentDesignation,
      p.proposedDesignation,
      p.currentCTC.toString(),
      p.proposedCTC.toString(),
      `${p.meritPercentage}%`,
      p.status,
      p.effectiveDate,
    ]);
    downloadCSV('ZKC_Promotion_Merit_Register.csv', [headers, ...rows]);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Download className="w-5 h-5 text-blue-600" />
            Performance Reports & Export Registry
          </h3>
          <p className="text-xs text-slate-500">
            Generate and export compliance audit registries, appraisal registers, and promotion files
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Report 1 */}
        <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3 text-xs flex flex-col justify-between">
          <div>
            <div className="p-2.5 bg-blue-50 dark:bg-blue-950 text-blue-600 rounded-xl w-fit">
              <FileText className="w-5 h-5" />
            </div>
            <h4 className="font-bold text-slate-900 dark:text-white text-sm mt-3">
              Annual Appraisal & Composite Ratings Register
            </h4>
            <p className="text-slate-500 mt-1">
              Complete breakdown of OKR, KPI, Manager, and 360° scores across all employees.
            </p>
          </div>
          {canExportPerf && (
            <button
              onClick={exportAppraisalsCSV}
              className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" /> Download CSV Register
            </button>
          )}
        </div>

        {/* Report 2 */}
        <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3 text-xs flex flex-col justify-between">
          <div>
            <div className="p-2.5 bg-emerald-50 dark:bg-emerald-950 text-emerald-600 rounded-xl w-fit">
              <Award className="w-5 h-5" />
            </div>
            <h4 className="font-bold text-slate-900 dark:text-white text-sm mt-3">
              Quarterly Review Audit & Workflow Status Report
            </h4>
            <p className="text-slate-500 mt-1">
              Workflow progression stages, dispute tracking, and HR lock dates.
            </p>
          </div>
          {canExportPerf && (
            <button
              onClick={exportQuarterlyCSV}
              className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" /> Download CSV Summary
            </button>
          )}
        </div>

        {/* Report 3 */}
        <div className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3 text-xs flex flex-col justify-between">
          <div>
            <div className="p-2.5 bg-purple-50 dark:bg-purple-950 text-purple-600 rounded-xl w-fit">
              <TrendingUp className="w-5 h-5" />
            </div>
            <h4 className="font-bold text-slate-900 dark:text-white text-sm mt-3">
              Merit Promotion & Compensation Ledger
            </h4>
            <p className="text-slate-500 mt-1">
              4-tier governance approval status, CTC revisions, and increment budgets.
            </p>
          </div>
          {canExportPerf && (
            <button
              onClick={exportPromotionsCSV}
              className="w-full py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl transition flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" /> Download CSV Ledger
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

// ==========================================
// TAB 12: SETTINGS & CYCLES TAB
// ==========================================
export const PerformanceSettingsTab: React.FC = () => {
  const {
    performanceCycles,
    activePerformanceCycleId,
    setActivePerformanceCycleId,
    createPerformanceCycle,
    showToast,
  } = useHRMS();

  const { can } = useRbac();
  const canManageSettings = can('performance', 'manage');

  const [newCycleName, setNewCycleName] = useState('');
  const [newCycleFY, setNewCycleFY] = useState('FY 2027-28');
  const [showAddCycle, setShowAddCycle] = useState(false);

  const handleCreateCycle = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCycleName.trim()) return;
    createPerformanceCycle({
      name: newCycleName,
      financialYear: newCycleFY,
      startDate: '2027-04-01',
      endDate: '2028-03-31',
      status: 'Draft',
      appraisalFrequency: 'Quarterly',
      componentWeights: {
        okrWeight: 40,
        kpiWeight: 30,
        managerWeight: 20,
        feedback360Weight: 10,
      },
      currentQuarter: 'Q1',
    });
    setNewCycleName('');
    setShowAddCycle(false);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Settings className="w-5 h-5 text-slate-600" />
            Performance System Settings & Cycle Configuration
          </h3>
          <p className="text-xs text-slate-500">
            Manage corporate financial review cycles, 5-point rating scale criteria, and weight presets
          </p>
        </div>

        {canManageSettings && (
          <button
            onClick={() => setShowAddCycle(!showAddCycle)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs shadow-xs transition flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            + Configure New Cycle
          </button>
        )}
      </div>

      {showAddCycle && (
        <form
          onSubmit={handleCreateCycle}
          className="p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3 text-xs"
        >
          <h4 className="font-bold text-slate-900 dark:text-white text-sm">Create Corporate Cycle</h4>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={newCycleName}
              onChange={(e) => setNewCycleName(e.target.value)}
              placeholder="e.g. FY 2027-28 Annual Performance & Merit Cycle"
              className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl"
            />
            <input
              type="text"
              required
              value={newCycleFY}
              onChange={(e) => setNewCycleFY(e.target.value)}
              placeholder="FY 2027-28"
              className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border rounded-xl"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddCycle(false)}
              className="px-3 py-1.5 border rounded-xl"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 bg-blue-600 text-white font-bold rounded-xl"
            >
              Save Cycle
            </button>
          </div>
        </form>
      )}

      {/* Existing Cycles List */}
      <div className="space-y-3">
        <h4 className="font-bold text-slate-800 dark:text-slate-200 text-sm">
          Registered Performance Review Cycles
        </h4>
        {performanceCycles.map((cycle) => {
          const isActive = cycle.id === activePerformanceCycleId;

          return (
            <div
              key={cycle.id}
              className={`p-5 rounded-2xl border transition text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                isActive
                  ? 'bg-blue-50/40 dark:bg-blue-950/20 border-blue-400 dark:border-blue-800 shadow-xs'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900 dark:text-white text-sm">
                    {cycle.name}
                  </span>
                  <span className="px-2 py-0.5 rounded-full font-bold text-[10px] bg-slate-100 dark:bg-slate-800 font-mono">
                    {cycle.financialYear}
                  </span>
                  {isActive && (
                    <span className="px-2 py-0.5 rounded-full font-bold text-[10px] bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                      Active Cycle
                    </span>
                  )}
                </div>
                <div className="text-slate-500 text-[11px] mt-1">
                  Timeline: {cycle.startDate} to {cycle.endDate} · Frequency: {cycle.appraisalFrequency || 'Quarterly'}
                </div>
                <div className="text-slate-600 dark:text-slate-400 font-mono text-[10px] mt-1">
                  Component Weights: OKR {cycle.componentWeights.okrWeight ?? cycle.componentWeights.okr ?? 40}% · KPI {cycle.componentWeights.kpiWeight ?? cycle.componentWeights.kpi ?? 30}% · Manager {cycle.componentWeights.managerWeight ?? cycle.componentWeights.manager ?? 20}% · 360° {cycle.componentWeights.feedback360Weight ?? cycle.componentWeights.feedback360 ?? 10}%
                </div>
              </div>

              <div className="flex items-center gap-2">
                {!isActive && canManageSettings && (
                  <button
                    onClick={() => {
                      setActivePerformanceCycleId(cycle.id);
                      showToast('success', `Active cycle switched to ${cycle.name}.`, 'Cycle Activated');
                    }}
                    className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold rounded-xl"
                  >
                    Set as Active
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
