import React, { useMemo, useState } from 'react';
import { ZkcLogo } from '../common/ZkcLogo';
import {
  AttendanceRecord,
  AssetRecord,
  BirthdayCardHistoryRecord,
  ElectricalTool,
  Employee,
  EmployeeAnnualAppraisal,
  EmployeeGoal,
  EmployeeQuarterlyReview,
  HRDocumentItem,
  LMSCourse,
  LMSTrainingSession,
  PayrollRecord,
  ProbationRecord,
  ProjectRecord,
  ProjectTask,
  ProvisionedAssetAllocation,
  SalaryPaymentRecord,
  SiteVisit,
  StaffMovementPass,
  TimeAttendanceAuditEntry,
  VaultDocumentRecord,
} from '../../types/hrms';
import {
  Award,
  Briefcase,
  Building2,
  Cake,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Eye,
  FileCheck2,
  FileText,
  FolderKanban,
  GraduationCap,
  History,
  Laptop,
  Mail,
  MapPin,
  Navigation,
  Package,
  Phone,
  ReceiptText,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import { useHRMS } from '../../context/HRMSContext';
import { useAuth } from '../../context/AuthContext';
import { useRbac } from '../../hooks/useRbac';
import { formatBirthdayMonthDay, parseDobMonthDay } from '../../utils/birthdayHelpers';
import {
  computeAssetProvisioningSummary,
  maskSensitiveIdentifier,
} from '../../utils/assetProvisioningEngine';
import { getBranchById, getBranchNameById } from '../../utils/branchMaster';
import { CANONICAL_WORK_LOCATIONS } from '../../utils/employeeMappingEngine';
import {
  maskAccountNumber,
  parsePayrollMonthRange,
  resolveEffectiveCompensationForDate,
  resolveSalaryPaymentMethod,
} from '../../utils/payrollEngine';
import { EmployeeAcknowledgementModal } from './EmployeeAcknowledgementModal';
import { CashSalaryReceiptModal } from './CashSalaryReceiptModal';
import { BirthdayCardPreview } from './BirthdayCardPreview';
import {
  mapUserRoleToRoleLabel,
  resolveCanonicalEmployeeRole,
} from '../../utils/rbacConfig';

type ToastFn = (type: 'success' | 'error' | 'info' | 'warning', message: string, title?: string) => void;

const formatINR = (amount: number) => `₹${Math.round(amount).toLocaleString('en-IN')}`;

const triggerTextDownload = (filename: string, content: string) => {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

/* ============================================================================
 * TAB 1: OVERVIEW (Preserves existing 3 cards + adds Employment, Contact, Compensation)
 * ============================================================================ */
export const DossierOverviewTab: React.FC<{
  employee: Employee;
  empTools: ElectricalTool[];
  empProbation?: ProbationRecord;
  onSwitchTab: (tabId: string) => void;
  canSeeFinancialDetails?: boolean;
  onOpenChangeRole?: () => void;
}> = ({
  employee,
  empTools,
  empProbation,
  onSwitchTab,
  canSeeFinancialDetails = true,
  onOpenChangeRole,
}) => {
  const { employeeMappings, provisioningRecords } = useHRMS();
  const currentRoleLabel = mapUserRoleToRoleLabel(resolveCanonicalEmployeeRole(employee));
  const annualCtc = employee.annualCtc || employee.grossSalary * 12;
  const probationBadge =
    empProbation?.probationStatus ||
    (employee.employmentType === 'Probation' ? 'In Probation' : 'Confirmed Full-Time');
  const empProvisioning = useMemo(
    () => provisioningRecords.find((p) => p.employeeId === employee.id) || null,
    [provisioningRecords, employee.id]
  );
  const provisionedAssignedCount = useMemo(
    () =>
      (empProvisioning?.provisionedAssets || []).filter(
        (a) => a.status === 'Issued' || a.status === 'Active'
      ).length,
    [empProvisioning]
  );
  const lmsStatusSummary = useMemo(() => {
    if (!empProbation) return null;
    if (empProbation.lmsCompleted) {
      return `Completed${empProbation.lmsCompletedAt ? ` (${empProbation.lmsCompletedAt})` : ''}`;
    }
    const req = (empProbation.trainings || []).filter((t) => t.required);
    const done = req.filter((t) => t.status === 'Completed').length;
    return req.length > 0 ? `${done}/${req.length} Courses` : 'Pending';
  }, [empProbation]);
  const latestProbationFeedback = useMemo(() => {
    if (!empProbation?.feedbacks?.length) return null;
    return [...empProbation.feedbacks].sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0];
  }, [empProbation]);

  const empMapping = employeeMappings?.[employee.id];
  const mappedWorkLocation = CANONICAL_WORK_LOCATIONS.find((w) => w.id === empMapping?.workLocationId);
  const workLocationLabel =
    mappedWorkLocation?.name ||
    getBranchById(employee.branch)?.workLocation ||
    `${getBranchNameById(employee.branch, employee.branchName)} Office`;

  const chronologicalBranchHistory = useMemo(() => {
    const history = [...(employee.branchChangeHistory || [])].sort((a, b) =>
      (a.effectiveDate || a.changedAt).localeCompare(b.effectiveDate || b.changedAt)
    );
    const joinDate = employee.joiningDate || employee.dateOfJoining || '2025-01-10';
    const initialBranchName =
      history.length > 0
        ? history[0].previousBranchName || getBranchNameById(history[0].previousBranchId, employee.branchName)
        : getBranchNameById(employee.branch, employee.branchName);

    const timeline: Array<{ date: string; label: string; meta?: string }> = [
      {
        date: joinDate,
        label: `Joined ${initialBranchName}`,
      },
    ];

    history.forEach((entry) => {
      const effDate = entry.effectiveDate || entry.changedAt.split('T')[0];
      const targetName = entry.newBranchName || getBranchNameById(entry.newBranchId);
      timeline.push({
        date: effDate,
        label: `Transferred to ${targetName}`,
        meta: entry.reason ? `${entry.reason} (${entry.changedBy})` : `Updated by ${entry.changedBy}`,
      });
    });

    return timeline;
  }, [employee]);

  return (
    <div className="space-y-6">
      {/* Existing 3-column Personal, Emergency & Lab Tools row (preserved layout) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-xs">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Personal Particulars
          </h4>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-400">Date of Birth:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 font-mono tabular-nums">{employee.dob}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-400">Gender / Blood Group:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {employee.gender} · {employee.bloodGroup}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-400">Marital Status:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">{employee.maritalStatus}</span>
            </div>
            <div className="py-1">
              <span className="text-slate-400 block mb-1">Residential Address:</span>
              <span className="text-slate-700 dark:text-slate-300 font-medium">{employee.address}</span>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-xs">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Emergency Contact (24/7)
          </h4>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-400">Contact Person:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">{employee.emergencyContactName}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-400">Relationship:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">{employee.emergencyContactRelation}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-400">Emergency Phone:</span>
              <span className="font-semibold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
                {employee.emergencyContactPhone}
              </span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-400">Primary Branch Desk:</span>
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {getBranchNameById(employee.branch, employee.branchName)}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Assigned Lab Hardware & Tools
            </h4>
            <button
              onClick={() => onSwitchTab('electrical_tools')}
              className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              View All
            </button>
          </div>
          <div className="space-y-2 text-xs">
            <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
              {empTools.length} Tools
            </div>
            <p className="text-[11px] text-slate-500">
              {empTools.length > 0 ? 'Active custody in lab register' : 'Zero active tool checkouts (Lab Clearance Verified)'}
            </p>
            {empTools.slice(0, 3).map((t) => (
              <div key={t.id} className="p-2 rounded bg-slate-50 dark:bg-slate-800 text-[11px]">
                <div className="font-semibold text-slate-800 dark:text-slate-200">{t.name}</div>
                <div className="font-mono text-slate-400">{t.assetCode}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Expanded Enterprise Summary Cards: Employment, Contact, Compensation */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5 text-emerald-500" />
              Work Information
            </h4>
            <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              {employee.status}
            </span>
          </div>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-400">Department:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 text-right">{employee.department}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-400">Designation:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 text-right">{employee.designation}</span>
            </div>
            <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-800 gap-2">
              <span className="text-slate-400">Current Role:</span>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-800 dark:text-slate-200 text-right">
                  {currentRoleLabel}
                </span>
                {onOpenChangeRole && (
                  <button
                    type="button"
                    onClick={onOpenChangeRole}
                    className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap"
                  >
                    Change Role
                  </button>
                )}
              </div>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-400">Current Branch:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {getBranchNameById(employee.branch, employee.branchName)}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-400">Work Location:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 text-right">
                {workLocationLabel}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-400">Joining Date:</span>
              <span className="font-semibold font-mono text-slate-800 dark:text-slate-200 tabular-nums">
                {employee.joiningDate || employee.dateOfJoining}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-400">Employment Status:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {employee.status} ({employee.employmentType})
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-400">Reporting Manager:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200">{employee.reportingManager}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-400">Probation Status:</span>
              <span className="font-semibold text-blue-600 dark:text-blue-400">{probationBadge}</span>
            </div>
            {(empProbation || empProvisioning) && (
              <>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-400">Provisioning:</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {empProvisioning?.provisioningStatus === 'Provisioned'
                      ? 'Completed'
                      : empProvisioning?.assetProvisioningStatus || 'Pending'}{' '}
                    · {provisionedAssignedCount} Assets
                  </span>
                </div>
                {empProbation && (
                  <>
                    <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-400">LMS Training:</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {lmsStatusSummary}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-400">Attendance Evaluation:</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {empProbation.attendanceEvaluated
                          ? `${empProbation.attendanceEvaluationStatus || 'Evaluated'}${empProbation.attendanceEvaluatedAt ? ` (${empProbation.attendanceEvaluatedAt})` : ''}`
                          : 'Pending'}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-slate-400">Probation Feedback:</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {latestProbationFeedback
                          ? `${latestProbationFeedback.averageRating}/5 · ${latestProbationFeedback.recommendation || 'Recorded'}`
                          : 'Pending'}
                      </span>
                    </div>
                    {(empProbation.finalDecision || empProbation.probationCompletedAt || empProbation.confirmedAt) && (
                      <div className="flex justify-between py-1">
                        <span className="text-slate-400">Final Decision:</span>
                        <span className="font-semibold text-emerald-700 dark:text-emerald-400 text-right">
                          {empProbation.finalDecision || empProbation.probationStatus}
                          {(empProbation.probationCompletedAt || empProbation.confirmedAt)
                            ? ` (${empProbation.probationCompletedAt || empProbation.confirmedAt})`
                            : ''}
                        </span>
                      </div>
                    )}
                  </>
                )}
              </>
            )}

            <div className="pt-2.5 mt-1 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <History className="w-3 h-3 text-emerald-500" />
                Branch History
              </div>
              <div className="space-y-1">
                {chronologicalBranchHistory.map((item, idx) => (
                  <div
                    key={`${item.date}-${idx}`}
                    className="text-[11px] text-slate-600 dark:text-slate-300 flex flex-col bg-slate-50 dark:bg-slate-800/60 px-2.5 py-1.5 rounded-lg border border-slate-100 dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] text-slate-400">{item.date}</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 text-right">
                        {item.label}
                      </span>
                    </div>
                    {item.meta && (
                      <span className="text-[10px] text-slate-400 text-right">{item.meta}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-xs">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <Phone className="w-3.5 h-3.5 text-emerald-500" />
            Contact Information
          </h4>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-800 gap-2">
              <span className="text-slate-400 flex items-center gap-1 shrink-0">
                <Mail className="w-3 h-3" /> Official Email:
              </span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                {employee.officialEmail || employee.email}
              </span>
            </div>
            <div className="flex justify-between items-center py-1 border-b border-slate-100 dark:border-slate-800 gap-2">
              <span className="text-slate-400 shrink-0">Personal Email:</span>
              <span className="font-semibold text-slate-700 dark:text-slate-300 truncate">
                {employee.personalEmail || `${employee.fullName.toLowerCase().replace(/\s+/g, '.')}@gmail.com`}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-400">Mobile Number:</span>
              <span className="font-semibold font-mono text-slate-800 dark:text-slate-200 tabular-nums">
                {employee.phone}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-slate-400">Alternate Phone:</span>
              <span className="font-semibold font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                {employee.alternatePhone || employee.emergencyContactPhone}
              </span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-slate-400">City / Work Hub:</span>
              <span className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1">
                <Building2 className="w-3 h-3 text-emerald-500" />
                {employee.city || employee.branchName}
              </span>
            </div>
          </div>
        </div>

        {canSeeFinancialDetails && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 shadow-xs">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
                Compensation Summary
              </h4>
              <button
                onClick={() => onSwitchTab('payroll_slips')}
                className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
              >
                Payslips
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-400">Monthly Gross:</span>
                <span className="font-bold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {formatINR(employee.grossSalary)}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-400">Annual CTC:</span>
                <span className="font-bold font-mono text-slate-900 dark:text-white tabular-nums">
                  {formatINR(annualCtc)}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-400">Basic / HRA:</span>
                <span className="font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                  {formatINR(employee.basicSalary)} / {formatINR(employee.hra)}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-400">Tax Regime:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {employee.taxRegime || 'New'} Tax Regime
                </span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-400">Statutory PF / UAN:</span>
                <span className="font-mono text-slate-700 dark:text-slate-300 tabular-nums">
                  {employee.pfUanNumber}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * TAB 5: PAYROLL & SLIPS
 * ============================================================================ */
export const DossierPayrollTab: React.FC<{
  employee: Employee;
  empPayroll: PayrollRecord[];
  showToast: ToastFn;
}> = ({ employee, empPayroll, showToast }) => {
  const {
    payrollAdjustments,
    salaryPayments,
    salaryRevisions,
    allowanceRules,
    employeeExpenses,
    employeeLoans,
  } = useHRMS();
  const [selectedSlip, setSelectedSlip] = useState<PayrollRecord | null>(null);
  const [receiptPayment, setReceiptPayment] = useState<SalaryPaymentRecord | null>(null);
  const employeePaymentMethod = resolveSalaryPaymentMethod(employee);

  const todayIso = new Date().toISOString().split('T')[0];

  const effectiveComp = useMemo(
    () => resolveEffectiveCompensationForDate(employee, salaryRevisions, todayIso),
    [employee, salaryRevisions, todayIso]
  );

  // Real payroll records only — sorted newest pay period first (never fabricated/synthetic)
  const payrollRecords: PayrollRecord[] = useMemo(() => {
    return [...empPayroll].sort((a, b) => {
      const ra = parsePayrollMonthRange(a.monthYear);
      const rb = parsePayrollMonthRange(b.monthYear);
      if (ra && rb) {
        if (rb.year !== ra.year) return rb.year - ra.year;
        return rb.monthIndex - ra.monthIndex;
      }
      return b.monthYear.localeCompare(a.monthYear);
    });
  }, [empPayroll]);

  const empAdjustments = useMemo(
    () =>
      payrollAdjustments
        .filter((a) => a.employeeId === employee.id)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
    [payrollAdjustments, employee.id]
  );

  const empPayments = useMemo(
    () =>
      salaryPayments
        .filter((p) => p.employeeId === employee.id)
        .sort((a, b) => (b.paymentDate || b.createdAt || '').localeCompare(a.paymentDate || a.createdAt || '')),
    [salaryPayments, employee.id]
  );

  const empAllowances = useMemo(
    () =>
      allowanceRules.filter(
        (a) =>
          (a.scope === 'employee' && a.employeeId === employee.id) ||
          (a.scope !== 'employee' && a.applyToAllEmployees && (a.monthlyAmount || 0) > 0)
      ),
    [allowanceRules, employee.id]
  );

  const empExpenses = useMemo(
    () => employeeExpenses.filter((e) => e.employeeId === employee.id),
    [employeeExpenses, employee.id]
  );

  const empLoans = useMemo(
    () => employeeLoans.filter((l) => l.employeeId === employee.id),
    [employeeLoans, employee.id]
  );

  const empTourClaims = useMemo(() => {
    try {
      const stored = localStorage.getItem('zkc_hrms_tours_v1');
      if (!stored) return [] as Array<{ id: string; destination: string; dates: string; amount: number; status: string }>;
      const all = JSON.parse(stored) as Array<{ id: string; empId?: string; destination: string; dates: string; amount: number; status: string }>;
      return all.filter((t) => t.empId === employee.id);
    } catch {
      return [] as Array<{ id: string; destination: string; dates: string; amount: number; status: string }>;
    }
  }, [employee.id]);

  const empFfSettlement = useMemo(() => {
    try {
      const stored = localStorage.getItem('zkc_hrms_ff_settlements_v1');
      if (!stored) return null;
      const all = JSON.parse(stored) as Array<{ id: string; empId?: string; lwd: string; netPayable: number; status: string }>;
      return all.find((f) => f.empId === employee.id) || null;
    } catch {
      return null;
    }
  }, [employee.id]);

  const paymentByPayrollId = useMemo(() => {
    const map = new Map<string, (typeof empPayments)[number]>();
    empPayments.forEach((p) => {
      const existing = map.get(p.payrollId);
      if (!existing || p.paymentStatus === 'Paid') {
        map.set(p.payrollId, p);
      }
    });
    return map;
  }, [empPayments]);

  const latestSlip = payrollRecords[0] || null;
  const paidPayments = empPayments.filter((p) => p.paymentStatus === 'Paid');
  const totalPaidNet = paidPayments.reduce((s, p) => s + p.netPayable, 0);
  const totalPayrollDeductions = payrollRecords.reduce((s, r) => s + r.totalDeductions, 0);

  const handleDownloadSlip = (rec: PayrollRecord) => {
    const linkedPayment = paymentByPayrollId.get(rec.id);
    const isPaid = linkedPayment?.paymentStatus === 'Paid';
    const earningLines = [
      `  Basic Salary        : ${formatINR(rec.basic)}`,
      `  HRA                 : ${formatINR(rec.hra)}`,
      `  Conveyance          : ${formatINR(rec.conveyance)}`,
      ...(rec.medicalAllowance ? [`  Medical Allowance   : ${formatINR(rec.medicalAllowance)}`] : []),
      `  Special Allowance   : ${formatINR(rec.specialAllowance)}`,
      ...(rec.bonus ? [`  Bonus               : ${formatINR(rec.bonus)}`] : []),
      ...(rec.incentive ? [`  Incentive           : ${formatINR(rec.incentive)}`] : []),
      ...(rec.overtimePay ? [`  Overtime Pay        : ${formatINR(rec.overtimePay)}`] : []),
      ...(rec.otherEarnings ? [`  Other Earnings      : ${formatINR(rec.otherEarnings)}`] : []),
      `  Gross Earnings      : ${formatINR(rec.grossEarnings)}`,
    ];

    const deductionLines = [
      `  Provident Fund (PF) : ${formatINR(rec.pfEmployee)}`,
      `  ESI                 : ${formatINR(rec.esiEmployee)}`,
      `  Professional Tax    : ${formatINR(rec.profTax)}`,
      `  Income Tax (TDS)    : ${formatINR(rec.tds)}`,
      ...(rec.penaltyDeduction ? [`  Penalty Deduction   : ${formatINR(rec.penaltyDeduction)}`] : []),
      ...(rec.loanDeduction ? [`  Loan Recovery       : ${formatINR(rec.loanDeduction)}`] : []),
      ...(rec.advanceRecovery ? [`  Advance Recovery    : ${formatINR(rec.advanceRecovery)}`] : []),
      ...(rec.attendanceDeduction ? [`  Attendance Deduction: ${formatINR(rec.attendanceDeduction)}`] : []),
      ...(rec.otherDeductions ? [`  Other Deductions    : ${formatINR(rec.otherDeductions)}`] : []),
      `  Total Deductions    : ${formatINR(rec.totalDeductions)}`,
    ];

    const adjLines =
      rec.appliedAdjustments && rec.appliedAdjustments.length > 0
        ? [
            `----------------------------------------------------`,
            `ITEMIZED PAYROLL ADJUSTMENTS`,
            ...rec.appliedAdjustments.map(
              (a) =>
                `  [${a.category}] ${a.type}: ${a.category === 'Earning' ? '+' : '-'}${formatINR(a.amount)} (${a.reason})`
            ),
          ]
        : [];

    const resolvedMethod =
      linkedPayment?.paymentMethod ||
      rec.salaryPaymentMethod ||
      resolveSalaryPaymentMethod(employee);
    const isCash = resolvedMethod === 'Cash';
    const branchLabel = rec.branchName || getBranchNameById(rec.branchId || rec.branch);

    const paymentLines = isPaid && linkedPayment
      ? isCash
        ? [
            `----------------------------------------------------`,
            `CASH SALARY PAYMENT CONFIRMATION`,
            `  Payment Status        : Paid (Cash)`,
            `  Cash Payment Date     : ${linkedPayment.cashPaymentDate || linkedPayment.paymentDate || '-'}`,
            `  Receipt Number        : ${linkedPayment.receiptNumber || '-'}`,
            `  Paid By               : ${linkedPayment.paidBy || linkedPayment.processedBy}`,
            `  Received By           : ${linkedPayment.receivedBy || rec.employeeName}`,
            `  Employee Acknowledged : ${linkedPayment.employeeAcknowledgement ? 'Yes' : 'Pending'}`,
          ]
        : resolvedMethod === 'Cheque'
        ? [
            `----------------------------------------------------`,
            `CHEQUE PAYMENT CONFIRMATION`,
            `  Payment Status        : Paid (Cheque)`,
            `  Cheque Date           : ${linkedPayment.chequeDate || linkedPayment.paymentDate || '-'}`,
            `  Cheque Number         : ${linkedPayment.chequeNumber || '-'}`,
            `  Cheque Bank           : ${linkedPayment.chequeBankName || linkedPayment.bankName || '-'}`,
          ]
        : [
            `----------------------------------------------------`,
            `PAYMENT CONFIRMATION`,
            `  Payment Status        : Paid`,
            `  Payment Method        : ${resolvedMethod} (${linkedPayment.paymentMode})`,
            `  Payment Date          : ${linkedPayment.paymentDate || rec.disbursementDate || '-'}`,
            `  UTR / Transaction ID  : ${linkedPayment.utrNumber || '-'}`,
          ]
      : [
          `----------------------------------------------------`,
          `PAYMENT STATUS          : ${linkedPayment ? linkedPayment.paymentStatus : 'Not Yet Paid'} (Payroll: ${rec.status} · Method: ${resolvedMethod})`,
        ];

    const content = [
      `ZKC INDIA PRIVATE LIMITED — OFFICIAL PAYSLIP`,
      `====================================================`,
      `Pay Period       : ${rec.monthYear}`,
      `Employee         : ${rec.employeeName} (${rec.employeeCode})`,
      `Designation      : ${rec.designation}`,
      `Department       : ${rec.department}`,
      `Branch           : ${branchLabel}`,
      `Days Present     : ${rec.daysPresent} / ${rec.totalWorkingDays}`,
      `Payment Method   : ${resolvedMethod}`,
      `Bank Account     : ${isCash ? 'N/A (Cash Salary)' : `${rec.bankAccountMasked} (${rec.ifscCode})`}`,
      `PF UAN           : ${rec.pfUanMasked}`,
      `Tax Regime       : ${rec.taxRegime || employee.taxRegime || 'New'}`,
      `----------------------------------------------------`,
      `EARNINGS`,
      ...earningLines,
      `----------------------------------------------------`,
      `DEDUCTIONS`,
      ...deductionLines,
      ...adjLines,
      `====================================================`,
      `NET PAYABLE SALARY    : ${formatINR(rec.netSalary)}`,
      ...paymentLines,
    ].join('\n');

    triggerTextDownload(`ZKC_PAYSLIP_${rec.employeeCode}_${rec.monthYear.replace(/\s+/g, '_')}.txt`, content);
    showToast('success', `Payslip for ${rec.monthYear} downloaded.`, 'Payslip Exported');
  };

  const selectedSlipPayment = selectedSlip ? paymentByPayrollId.get(selectedSlip.id) || null : null;

  return (
    <div className="space-y-6 text-xs">
      {/* Top KPI Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Effective Monthly Gross
          </div>
          <div className="text-xl font-bold font-mono text-slate-900 dark:text-white mt-1 tabular-nums">
            {formatINR(effectiveComp.snapshot.grossSalary)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Annual CTC: {formatINR(effectiveComp.snapshot.annualCtc)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Latest Payroll Net Payable
          </div>
          <div className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {latestSlip ? formatINR(latestSlip.netSalary) : 'No Payroll Run'}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {latestSlip ? `${latestSlip.monthYear} · ${latestSlip.status}` : 'Generate payroll from Payroll & Finance'}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Total Paid Net ({paidPayments.length} Paid)
          </div>
          <div className="text-xl font-bold font-mono text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
            {formatINR(totalPaidNet)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            Payroll Deductions ({payrollRecords.length} Mo): {formatINR(totalPayrollDeductions)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Disbursement Mandate ({employeePaymentMethod})
          </div>
          {employeePaymentMethod === 'Cash' ? (
            <>
              <div className="text-sm font-bold text-amber-700 dark:text-amber-300 mt-1 truncate">
                Cash Salary Disbursement
              </div>
              <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                Branch: {getBranchNameById(employee.branch, employee.branchName)} · Receipt Tracked
              </div>
            </>
          ) : (
            <>
              <div className="text-sm font-bold text-slate-900 dark:text-white mt-1 truncate">
                {employee.bankName} · {maskAccountNumber(employee.accountNumber)}
              </div>
              <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                IFSC: {employee.ifscCode} · {employee.paymentMode || 'NEFT'}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Salary Breakdown Card (Latest Real Payroll OR Current Effective Structure) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              {latestSlip
                ? `Latest Payroll Statement Breakdown (${latestSlip.monthYear})`
                : 'Current Effective Compensation Structure (No Payroll Run Yet)'}
            </h3>
            <p className="text-xs text-slate-500">
              {latestSlip
                ? `Canonical payroll calculation including statutory EPF/ESI/PT/TDS, approved bonuses/penalties, and loan recoveries.`
                : 'Monthly salary components from canonical Employee Master & effective Salary Revisions.'}
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-200 dark:border-emerald-800 self-start sm:self-auto">
            Tax Regime: {latestSlip?.taxRegime || employee.taxRegime || 'New'}
          </span>
        </div>

        {latestSlip ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider text-[11px]">
                Monthly Earnings
              </div>
              <div className="space-y-1.5 font-mono tabular-nums">
                <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700/60">
                  <span className="font-sans text-slate-500">Basic Pay</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{formatINR(latestSlip.basic)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700/60">
                  <span className="font-sans text-slate-500">House Rent Allowance (HRA)</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{formatINR(latestSlip.hra)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700/60">
                  <span className="font-sans text-slate-500">Conveyance Allowance</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{formatINR(latestSlip.conveyance)}</span>
                </div>
                {(latestSlip.medicalAllowance || 0) > 0 && (
                  <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700/60">
                    <span className="font-sans text-slate-500">Medical Allowance</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {formatINR(latestSlip.medicalAllowance || 0)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700/60">
                  <span className="font-sans text-slate-500">Special Allowance</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {formatINR(latestSlip.specialAllowance)}
                  </span>
                </div>
                {(latestSlip.bonus || 0) > 0 && (
                  <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700/60">
                    <span className="font-sans text-emerald-700 dark:text-emerald-400 font-semibold">Bonus</span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      +{formatINR(latestSlip.bonus || 0)}
                    </span>
                  </div>
                )}
                {(latestSlip.incentive || 0) > 0 && (
                  <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700/60">
                    <span className="font-sans text-emerald-700 dark:text-emerald-400 font-semibold">Incentive</span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      +{formatINR(latestSlip.incentive || 0)}
                    </span>
                  </div>
                )}
                {(latestSlip.overtimePay || 0) > 0 && (
                  <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700/60">
                    <span className="font-sans text-emerald-700 dark:text-emerald-400 font-semibold">Overtime Pay</span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      +{formatINR(latestSlip.overtimePay || 0)}
                    </span>
                  </div>
                )}
                {(latestSlip.otherEarnings || 0) > 0 && (
                  <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700/60">
                    <span className="font-sans text-slate-500">Other Earnings / Allowances</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {formatINR(latestSlip.otherEarnings || 0)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between pt-1.5 font-bold text-emerald-600 dark:text-emerald-400">
                  <span className="font-sans">Gross Earnings</span>
                  <span>{formatINR(latestSlip.grossEarnings)}</span>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-2">
              <div className="font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider text-[11px]">
                Deductions &amp; Recoveries
              </div>
              <div className="space-y-1.5 font-mono tabular-nums">
                <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700/60">
                  <span className="font-sans text-slate-500">
                    Employee PF ({latestSlip.pfApplicable === true || (latestSlip.pfApplicable === undefined && latestSlip.pfEmployee > 0) ? `${latestSlip.employeePfRate || 12}%` : 'Not Applicable'})
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">{formatINR(latestSlip.pfEmployee)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700/60">
                  <span className="font-sans text-slate-500">
                    Employee ESI ({latestSlip.esiApplicable ? `${latestSlip.employeeEsiRate || 0.75}%` : 'Not Applicable'})
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-white">{formatINR(latestSlip.esiEmployee)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700/60">
                  <span className="font-sans text-slate-500">Professional Tax (PT)</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{formatINR(latestSlip.profTax)}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700/60">
                  <span className="font-sans text-slate-500">Income Tax (TDS)</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{formatINR(latestSlip.tds)}</span>
                </div>
                {(latestSlip.penaltyDeduction || 0) > 0 && (
                  <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700/60">
                    <span className="font-sans text-rose-600 dark:text-rose-400 font-semibold">Penalty Deduction</span>
                    <span className="font-semibold text-rose-600 dark:text-rose-400">
                      -{formatINR(latestSlip.penaltyDeduction || 0)}
                    </span>
                  </div>
                )}
                {(latestSlip.loanDeduction || 0) > 0 && (
                  <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700/60">
                    <span className="font-sans text-slate-500">Loan EMI Recovery</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {formatINR(latestSlip.loanDeduction)}
                    </span>
                  </div>
                )}
                {(latestSlip.advanceRecovery || 0) > 0 && (
                  <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700/60">
                    <span className="font-sans text-slate-500">Advance Recovery</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {formatINR(latestSlip.advanceRecovery || 0)}
                    </span>
                  </div>
                )}
                {(latestSlip.attendanceDeduction || 0) > 0 && (
                  <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700/60">
                    <span className="font-sans text-slate-500">Attendance / LOP Deduction</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {formatINR(latestSlip.attendanceDeduction || 0)}
                    </span>
                  </div>
                )}
                {(latestSlip.otherDeductions || 0) > 0 && (
                  <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700/60">
                    <span className="font-sans text-slate-500">Other Deductions</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {formatINR(latestSlip.otherDeductions || 0)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between pt-1.5 font-bold text-rose-600 dark:text-rose-400">
                  <span className="font-sans">Total Deductions</span>
                  <span>-{formatINR(latestSlip.totalDeductions)}</span>
                </div>
                <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between text-[11px] text-indigo-700 dark:text-indigo-300">
                  <span className="font-sans font-semibold">Employer PF + ESI (Separate)</span>
                  <span className="font-bold">
                    {formatINR((latestSlip.pfEmployer || 0) + (latestSlip.esiEmployer || 0))}
                  </span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 font-mono tabular-nums">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] font-sans text-slate-400 block">Basic</span>
              <strong className="text-slate-900 dark:text-white">{formatINR(effectiveComp.snapshot.basicSalary)}</strong>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] font-sans text-slate-400 block">HRA</span>
              <strong className="text-slate-900 dark:text-white">{formatINR(effectiveComp.snapshot.hra)}</strong>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] font-sans text-slate-400 block">Conveyance</span>
              <strong className="text-slate-900 dark:text-white">
                {formatINR(effectiveComp.snapshot.conveyanceAllowance)}
              </strong>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] font-sans text-slate-400 block">Medical</span>
              <strong className="text-slate-900 dark:text-white">
                {formatINR(effectiveComp.snapshot.medicalAllowance)}
              </strong>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
              <span className="text-[10px] font-sans text-slate-400 block">Special</span>
              <strong className="text-slate-900 dark:text-white">
                {formatINR(effectiveComp.snapshot.specialAllowance)}
              </strong>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
              <span className="text-[10px] font-sans text-emerald-700 dark:text-emerald-400 block">Monthly Gross</span>
              <strong className="text-emerald-700 dark:text-emerald-300">
                {formatINR(effectiveComp.snapshot.grossSalary)}
              </strong>
            </div>
          </div>
        )}
      </div>

      {/* Real Payroll History Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Payroll History &amp; Payslips
          </h3>
          <span className="text-[11px] text-slate-500 font-mono">{payrollRecords.length} Pay Cycles</span>
        </div>

        {payrollRecords.length === 0 ? (
          <p className="text-xs text-slate-500 italic py-4">
            No payroll records generated for {employee.fullName} ({employee.id}) yet. Run payroll from Payroll &amp; Finance to generate canonical payslips.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="pb-2.5 font-semibold">Pay Period</th>
                  <th className="pb-2.5 font-semibold">Paid Days</th>
                  <th className="pb-2.5 font-semibold">Gross</th>
                  <th className="pb-2.5 font-semibold">Bonus / Penalty</th>
                  <th className="pb-2.5 font-semibold">Deductions</th>
                  <th className="pb-2.5 font-semibold">Net Payable</th>
                  <th className="pb-2.5 font-semibold">Payroll / Payment</th>
                  <th className="pb-2.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {payrollRecords.map((rec) => {
                  const linkedPayment = paymentByPayrollId.get(rec.id);
                  const rowMethod =
                    linkedPayment?.paymentMethod ||
                    rec.salaryPaymentMethod ||
                    employeePaymentMethod;
                  const isCash = rowMethod === 'Cash';
                  const totalBonusInc = (rec.bonus || 0) + (rec.incentive || 0);
                  const penaltyAmt = rec.penaltyDeduction || 0;
                  return (
                    <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3 font-semibold text-slate-900 dark:text-white">
                        <div>{rec.monthYear}</div>
                        <div className="text-[10px] font-mono text-slate-400">
                          {rec.branchName || getBranchNameById(rec.branchId || rec.branch)} · {rowMethod}
                          {linkedPayment?.paymentStatus === 'Paid'
                            ? isCash && linkedPayment.receiptNumber
                              ? ` · Rcpt: ${linkedPayment.receiptNumber}`
                              : rowMethod === 'Cheque' && linkedPayment.chequeNumber
                              ? ` · Chq: ${linkedPayment.chequeNumber}`
                              : linkedPayment.utrNumber
                              ? ` · UTR: ${linkedPayment.utrNumber}`
                              : ''
                            : ''}
                        </div>
                      </td>
                      <td className="py-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {rec.daysPresent} / {rec.totalWorkingDays}
                      </td>
                      <td className="py-3 font-mono tabular-nums text-slate-800 dark:text-slate-200">
                        {formatINR(rec.grossEarnings)}
                      </td>
                      <td className="py-3 font-mono tabular-nums">
                        <div className="flex flex-col gap-0.5">
                          {totalBonusInc > 0 && (
                            <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                              +{formatINR(totalBonusInc)} Bonus/Inc
                            </span>
                          )}
                          {penaltyAmt > 0 && (
                            <span className="text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                              -{formatINR(penaltyAmt)} Penalty
                            </span>
                          )}
                          {totalBonusInc === 0 && penaltyAmt === 0 && (
                            <span className="text-[10px] text-slate-400">—</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 font-mono tabular-nums text-rose-600 dark:text-rose-400">
                        -{formatINR(rec.totalDeductions)}
                      </td>
                      <td className="py-3 font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                        {formatINR(rec.netSalary)}
                      </td>
                      <td className="py-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              rec.status === 'Disbursed'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                : rec.status === 'Approved'
                                ? 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {rec.status}
                          </span>
                          {linkedPayment && (
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                linkedPayment.paymentStatus === 'Paid'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
                                  : linkedPayment.paymentStatus === 'Failed' || linkedPayment.paymentStatus === 'Rejected'
                                  ? 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                                  : 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                              }`}
                            >
                              Pay: {linkedPayment.paymentStatus}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {linkedPayment && isCash && linkedPayment.paymentStatus === 'Paid' && (
                            <button
                              onClick={() => setReceiptPayment(linkedPayment)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-semibold"
                              title="View Cash Salary Receipt"
                            >
                              <ReceiptText className="w-3 h-3" />
                              Receipt
                            </button>
                          )}
                          <button
                            onClick={() => setSelectedSlip(rec)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold"
                          >
                            <Eye className="w-3 h-3" />
                            View
                          </button>
                          <button
                            onClick={() => handleDownloadSlip(rec)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                          >
                            <Download className="w-3 h-3" />
                            Slip
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Payroll Adjustments History (Bonus, Incentive, Penalty, Recoveries) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Payroll Adjustments History (Bonuses, Incentives &amp; Penalties)
          </h3>
          <span className="text-[11px] text-slate-500 font-mono">{empAdjustments.length} Adjustments</span>
        </div>

        {empAdjustments.length === 0 ? (
          <p className="text-xs text-slate-500 italic py-2">
            No payroll bonuses, incentives, penalties, or manual adjustments recorded for this employee.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="pb-2 font-semibold">Payroll Month</th>
                  <th className="pb-2 font-semibold">Category &amp; Type</th>
                  <th className="pb-2 font-semibold">Amount</th>
                  <th className="pb-2 font-semibold">Reason</th>
                  <th className="pb-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {empAdjustments.map((adj) => (
                  <tr key={adj.id}>
                    <td className="py-2.5 font-semibold text-slate-900 dark:text-white">{adj.payrollMonth}</td>
                    <td className="py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase mr-1.5 ${
                          adj.category === 'Earning'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                            : 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                        }`}
                      >
                        {adj.category}
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200">{adj.type}</span>
                    </td>
                    <td
                      className={`py-2.5 font-mono font-bold tabular-nums ${
                        adj.category === 'Earning'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {adj.category === 'Earning' ? '+' : '-'}
                      {formatINR(adj.amount)}
                    </td>
                    <td className="py-2.5 text-slate-600 dark:text-slate-300">{adj.reason}</td>
                    <td className="py-2.5">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {adj.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Salary Payment History (Bank, Cash & Cheque Disbursement Ledger) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Salary Payment &amp; Disbursement History
            </h3>
          </div>
          <span className="text-[11px] text-slate-500 font-mono">{empPayments.length} Payment Records</span>
        </div>

        {empPayments.length === 0 ? (
          <p className="text-xs text-slate-500 italic py-2">
            No salary payment batches or disbursements recorded for {employee.fullName} yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="pb-2 font-semibold">Pay Period &amp; Branch</th>
                  <th className="pb-2 font-semibold">Batch ID</th>
                  <th className="pb-2 font-semibold text-right">Gross / Ded. / Net</th>
                  <th className="pb-2 font-semibold">Method</th>
                  <th className="pb-2 font-semibold">Bank Snapshot</th>
                  <th className="pb-2 font-semibold">Payment Date</th>
                  <th className="pb-2 font-semibold">UTR / Receipt / Cheque</th>
                  <th className="pb-2 font-semibold">Status</th>
                  <th className="pb-2 font-semibold text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {empPayments.map((pay) => {
                  const method = pay.paymentMethod || (pay.paymentMode === 'Cheque' ? 'Cheque' : 'Bank Transfer');
                  const isCash = method === 'Cash';
                  const payDate = pay.cashPaymentDate || pay.paymentDate || pay.chequeDate || 'Pending';
                  const refLabel =
                    pay.paymentStatus !== 'Paid' && pay.paymentStatus !== 'UTR Recorded'
                      ? '—'
                      : isCash
                      ? pay.receiptNumber || '—'
                      : method === 'Cheque'
                      ? pay.chequeNumber
                        ? `CHQ-${pay.chequeNumber}`
                        : '—'
                      : pay.utrNumber || '—';
                  return (
                    <tr key={pay.id}>
                      <td className="py-2.5 font-semibold text-slate-900 dark:text-white">
                        <div>{pay.payPeriod}</div>
                        <div className="text-[10px] font-normal text-slate-400">
                          {pay.branchName || getBranchNameById(pay.branchId || pay.branch)}
                        </div>
                      </td>
                      <td className="py-2.5 font-mono text-[11px] text-indigo-700 dark:text-indigo-300">
                        {pay.paymentBatchId || '—'}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums">
                        <div className="font-bold text-emerald-600 dark:text-emerald-400">
                          {formatINR(pay.netPayable)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          G: {formatINR(pay.grossSalary)} · D: -{formatINR(pay.totalDeductions)}
                        </div>
                      </td>
                      <td className="py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                            isCash
                              ? 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                              : method === 'Cheque'
                              ? 'bg-purple-50 text-purple-700 dark:bg-purple-950 dark:text-purple-300 border-purple-200 dark:border-purple-800'
                              : 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                          }`}
                        >
                          {method}
                        </span>
                      </td>
                      <td className="py-2.5 font-mono text-slate-700 dark:text-slate-300">
                        {isCash ? 'N/A (Cash)' : `${pay.bankName} · ${pay.maskedAccountNumber}`}
                      </td>
                      <td className="py-2.5 font-mono text-slate-600 dark:text-slate-300">{payDate}</td>
                      <td className="py-2.5 font-mono font-semibold text-slate-900 dark:text-white">{refLabel}</td>
                      <td className="py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            pay.paymentStatus === 'Paid'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                              : pay.paymentStatus === 'Failed' ||
                                pay.paymentStatus === 'Returned' ||
                                pay.paymentStatus === 'Rejected'
                              ? 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                              : pay.paymentStatus === 'Prepared'
                              ? 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                              : 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                          }`}
                        >
                          {pay.paymentStatus}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        {isCash && pay.paymentStatus === 'Paid' ? (
                          <button
                            type="button"
                            onClick={() => setReceiptPayment(pay)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-semibold"
                          >
                            <ReceiptText className="w-3 h-3" />
                            Receipt
                          </button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Interconnected Payroll & Finance Summary: Allowances, Expenses & Loans, Tour Claims & F&F */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Staff Allowances */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3 text-xs">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
            <h4 className="font-bold text-slate-900 dark:text-white">Active Staff Allowances</h4>
            <span className="font-mono text-[11px] text-slate-500">{empAllowances.length} Rule(s)</span>
          </div>
          {empAllowances.length === 0 ? (
            <p className="text-slate-500 italic">No active employee or auto-applied allowances assigned.</p>
          ) : (
            <div className="space-y-2">
              {empAllowances.map((alw) => (
                <div
                  key={alw.id}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">{alw.name}</div>
                    <div className="text-[10px] text-slate-500">
                      {alw.frequency || 'Recurring'} · {alw.status || 'Approved'}
                    </div>
                  </div>
                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                    {formatINR(alw.monthlyAmount || 0)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Expenses & Loans */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3 text-xs">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
            <h4 className="font-bold text-slate-900 dark:text-white">Expenses &amp; Loans</h4>
            <span className="font-mono text-[11px] text-slate-500">
              {empExpenses.length} Exp · {empLoans.length} Loan
            </span>
          </div>
          {empExpenses.length === 0 && empLoans.length === 0 ? (
            <p className="text-slate-500 italic">No expense claims or active employee loans recorded.</p>
          ) : (
            <div className="space-y-2">
              {empLoans.map((ln) => (
                <div
                  key={ln.id}
                  className="p-2.5 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">{ln.type}</div>
                    <div className="text-[10px] text-slate-500">
                      EMI {formatINR(ln.monthlyEmi)}/mo · {ln.status}
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="font-bold text-amber-700 dark:text-amber-300">{formatINR(ln.remaining)}</div>
                    <div className="text-[10px] text-slate-400">Balance</div>
                  </div>
                </div>
              ))}
              {empExpenses.slice(0, 3).map((exp) => (
                <div
                  key={exp.id}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">{exp.category}</div>
                    <div className="text-[10px] text-slate-500">
                      {exp.billDate} · {exp.status}
                    </div>
                  </div>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {formatINR(exp.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Tour Travel Claims & Full & Final (F&F) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs space-y-3 text-xs">
          <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
            <h4 className="font-bold text-slate-900 dark:text-white">Tour Claims &amp; F&amp;F Status</h4>
            <span className="font-mono text-[11px] text-slate-500">{empTourClaims.length} Tour(s)</span>
          </div>
          {empFfSettlement && (
            <div className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 flex items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-blue-900 dark:text-blue-200">Full &amp; Final ({empFfSettlement.status})</div>
                <div className="text-[10px] text-blue-700 dark:text-blue-300">LWD: {empFfSettlement.lwd}</div>
              </div>
              <span className="font-mono font-bold text-blue-700 dark:text-blue-300">
                {formatINR(empFfSettlement.netPayable)}
              </span>
            </div>
          )}
          {empTourClaims.length === 0 && !empFfSettlement ? (
            <p className="text-slate-500 italic">No tour travel claims or F&amp;F settlement records.</p>
          ) : (
            <div className="space-y-2">
              {empTourClaims.slice(0, 3).map((tr) => (
                <div
                  key={tr.id}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">{tr.destination}</div>
                    <div className="text-[10px] text-slate-500">
                      {tr.dates} · {tr.status}
                    </div>
                  </div>
                  <span className="font-mono font-bold text-slate-900 dark:text-white">
                    {formatINR(tr.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Upgraded Payslip Viewer Modal */}
      {selectedSlip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-3">
                <ZkcLogo size="sm" surface="light" />
                <div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                    ZKC INDIA PRIVATE LIMITED — Salary Statement
                  </h4>
                  <p className="text-[11px] font-mono text-slate-500">
                    Pay Period: {selectedSlip.monthYear}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedSlip(null)}
                className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 grid grid-cols-2 gap-2 text-[11px]">
              <div>
                <span className="text-slate-400">Employee:</span>{' '}
                <strong className="text-slate-900 dark:text-white">
                  {selectedSlip.employeeName} ({selectedSlip.employeeCode})
                </strong>
              </div>
              <div>
                <span className="text-slate-400">Designation:</span>{' '}
                <strong className="text-slate-900 dark:text-white">{selectedSlip.designation}</strong>
              </div>
              <div>
                <span className="text-slate-400">Bank Account:</span>{' '}
                <strong className="font-mono text-slate-900 dark:text-white">{selectedSlip.bankAccountMasked}</strong>
              </div>
              <div>
                <span className="text-slate-400">PF UAN / Days:</span>{' '}
                <strong className="font-mono text-slate-900 dark:text-white">
                  {selectedSlip.pfUanMasked} · {selectedSlip.daysPresent}/{selectedSlip.totalWorkingDays}d
                </strong>
              </div>
              <div>
                <span className="text-slate-400">PF Applicable / Member ID:</span>{' '}
                <strong className="font-mono text-slate-900 dark:text-white">
                  {selectedSlip.pfApplicable === true || (selectedSlip.pfApplicable === undefined && selectedSlip.pfEmployee > 0) ? `Yes · ${selectedSlip.pfMemberId || '—'}` : 'No (N/A)'}
                </strong>
              </div>
              <div>
                <span className="text-slate-400">ESI Applicable / Number:</span>{' '}
                <strong className="font-mono text-slate-900 dark:text-white">
                  {selectedSlip.esiApplicable ? `Yes · ${selectedSlip.esiNumber || '—'}` : 'No (N/A)'}
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-mono tabular-nums">
              <div className="space-y-1.5">
                <div className="font-sans font-bold text-slate-700 dark:text-slate-300 pb-1 border-b border-slate-200 dark:border-slate-800">
                  Earnings
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-slate-500">Basic</span>
                  <span>{formatINR(selectedSlip.basic)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-slate-500">HRA</span>
                  <span>{formatINR(selectedSlip.hra)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-slate-500">Conveyance</span>
                  <span>{formatINR(selectedSlip.conveyance)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-slate-500">Medical Allow.</span>
                  <span>{formatINR(selectedSlip.medicalAllowance || 0)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-slate-500">Special Allow.</span>
                  <span>{formatINR(selectedSlip.specialAllowance)}</span>
                </div>
                {(selectedSlip.otherAllowances || 0) > 0 && (
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-500">Other Allowances</span>
                    <span>{formatINR(selectedSlip.otherAllowances || 0)}</span>
                  </div>
                )}
                {(selectedSlip.bonus || 0) > 0 && (
                  <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-semibold">
                    <span className="font-sans">Bonus</span>
                    <span>+{formatINR(selectedSlip.bonus || 0)}</span>
                  </div>
                )}
                {(selectedSlip.incentive || 0) > 0 && (
                  <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-semibold">
                    <span className="font-sans">Incentive</span>
                    <span>+{formatINR(selectedSlip.incentive || 0)}</span>
                  </div>
                )}
                {(selectedSlip.overtimePay || 0) > 0 && (
                  <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-semibold">
                    <span className="font-sans">Overtime Pay</span>
                    <span>+{formatINR(selectedSlip.overtimePay || 0)}</span>
                  </div>
                )}
                {(selectedSlip.otherEarnings || 0) > (selectedSlip.otherAllowances || 0) && (
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-500">Other Earnings</span>
                    <span>
                      {formatINR((selectedSlip.otherEarnings || 0) - (selectedSlip.otherAllowances || 0))}
                    </span>
                  </div>
                )}
                <div className="flex justify-between font-bold pt-1 border-t border-slate-200 dark:border-slate-800 text-emerald-600 dark:text-emerald-400">
                  <span className="font-sans">Gross Earnings</span>
                  <span>{formatINR(selectedSlip.grossEarnings)}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="font-sans font-bold text-slate-700 dark:text-slate-300 pb-1 border-b border-slate-200 dark:border-slate-800">
                  Deductions
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-slate-500">
                    Employee PF ({selectedSlip.pfApplicable === true || (selectedSlip.pfApplicable === undefined && selectedSlip.pfEmployee > 0) ? `${selectedSlip.employeePfRate || 12}%` : 'Not Applicable'})
                  </span>
                  <span>{formatINR(selectedSlip.pfEmployee)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-slate-500">ESI</span>
                  <span>{formatINR(selectedSlip.esiEmployee)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-slate-500">Prof. Tax</span>
                  <span>{formatINR(selectedSlip.profTax)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-slate-500">TDS</span>
                  <span>{formatINR(selectedSlip.tds)}</span>
                </div>
                {(selectedSlip.penaltyDeduction || 0) > 0 && (
                  <div className="flex justify-between text-rose-600 dark:text-rose-400 font-semibold">
                    <span className="font-sans">Penalty Deduction</span>
                    <span>-{formatINR(selectedSlip.penaltyDeduction || 0)}</span>
                  </div>
                )}
                {(selectedSlip.loanDeduction || 0) > 0 && (
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-500">Loan Recovery</span>
                    <span>{formatINR(selectedSlip.loanDeduction)}</span>
                  </div>
                )}
                {(selectedSlip.advanceRecovery || 0) > 0 && (
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-500">Advance Recovery</span>
                    <span>{formatINR(selectedSlip.advanceRecovery || 0)}</span>
                  </div>
                )}
                {(selectedSlip.attendanceDeduction || 0) > 0 && (
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-500">Attendance Ded.</span>
                    <span>{formatINR(selectedSlip.attendanceDeduction || 0)}</span>
                  </div>
                )}
                {(selectedSlip.otherDeductions || 0) > 0 && (
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-500">Other Ded.</span>
                    <span>{formatINR(selectedSlip.otherDeductions || 0)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold pt-1 border-t border-slate-200 dark:border-slate-800 text-rose-600 dark:text-rose-400">
                  <span className="font-sans">Total Deductions</span>
                  <span>{formatINR(selectedSlip.totalDeductions)}</span>
                </div>
              </div>
            </div>

            {/* Employer Contributions (Separate from Employee Deductions) */}
            <div className="p-3 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/70 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
              <span className="font-sans font-bold text-indigo-700 dark:text-indigo-300">
                Employer Statutory Contributions (Not Deducted from Net Pay):
              </span>
              <span className="text-slate-800 dark:text-slate-200">
                Employer PF: <strong>{formatINR(selectedSlip.pfEmployer || 0)}</strong>
                {selectedSlip.epsApplicable ? ` (EPS ${formatINR(selectedSlip.epsEmployer || 0)})` : ''} · Employer ESI:{' '}
                <strong>{formatINR(selectedSlip.esiEmployer || 0)}</strong>
              </span>
            </div>

            {selectedSlip.appliedAdjustments && selectedSlip.appliedAdjustments.length > 0 && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Itemized Payroll Adjustments Applied
                </div>
                {selectedSlip.appliedAdjustments.map((adj) => (
                  <div key={adj.id} className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-700 dark:text-slate-300">
                      <strong>{adj.type}</strong> — {adj.reason}
                    </span>
                    <span
                      className={`font-mono font-bold ${
                        adj.category === 'Earning' ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {adj.category === 'Earning' ? '+' : '-'}
                      {formatINR(adj.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between">
              <span className="font-semibold text-emerald-800 dark:text-emerald-300">Net Salary Payable</span>
              <span className="text-lg font-bold font-mono text-emerald-700 dark:text-emerald-300 tabular-nums">
                {formatINR(selectedSlip.netSalary)}
              </span>
            </div>

            {/* Payment Confirmation Block — Method-aware (Cash / Cheque / Bank), ONLY shows Ref when Paid */}
            {selectedSlipPayment?.paymentStatus === 'Paid' ? (
              selectedSlipPayment.paymentMethod === 'Cash' ? (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  <div>
                    <span className="text-amber-600 block text-[10px]">Payment Method</span>
                    <strong className="text-emerald-700 dark:text-emerald-400">Cash (Paid)</strong>
                  </div>
                  <div>
                    <span className="text-amber-600 block text-[10px]">Cash Date</span>
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {selectedSlipPayment.cashPaymentDate || selectedSlipPayment.paymentDate || '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-amber-600 block text-[10px]">Receipt #</span>
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {selectedSlipPayment.receiptNumber || '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-amber-600 block text-[10px]">Paid / Received</span>
                    <strong className="text-slate-900 dark:text-white">
                      {selectedSlipPayment.paidBy || selectedSlipPayment.processedBy} → {selectedSlipPayment.receivedBy || selectedSlip.employeeName}
                    </strong>
                  </div>
                </div>
              ) : selectedSlipPayment.paymentMethod === 'Cheque' ? (
                <div className="p-3 rounded-xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  <div>
                    <span className="text-purple-600 block text-[10px]">Payment Method</span>
                    <strong className="text-emerald-700 dark:text-emerald-400">Cheque (Paid)</strong>
                  </div>
                  <div>
                    <span className="text-purple-600 block text-[10px]">Cheque Date</span>
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {selectedSlipPayment.chequeDate || selectedSlipPayment.paymentDate || '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-purple-600 block text-[10px]">Cheque #</span>
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {selectedSlipPayment.chequeNumber || '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-purple-600 block text-[10px]">Cheque Bank</span>
                    <strong className="text-slate-900 dark:text-white">
                      {selectedSlipPayment.chequeBankName || selectedSlipPayment.bankName || '—'}
                    </strong>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  <div>
                    <span className="text-blue-500 block text-[10px]">Payment Status</span>
                    <strong className="text-emerald-700 dark:text-emerald-400">Paid</strong>
                  </div>
                  <div>
                    <span className="text-blue-500 block text-[10px]">Payment Date</span>
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {selectedSlipPayment.paymentDate || selectedSlip.disbursementDate || '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-blue-500 block text-[10px]">Payment Mode</span>
                    <strong className="text-slate-900 dark:text-white">{selectedSlipPayment.paymentMode}</strong>
                  </div>
                  <div>
                    <span className="text-blue-500 block text-[10px]">UTR / Ref #</span>
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {selectedSlipPayment.utrNumber || '—'}
                    </strong>
                  </div>
                </div>
              )
            ) : (
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 flex items-center justify-between">
                <span>
                  Payroll Status: <strong>{selectedSlip.status}</strong> · Disbursement:{' '}
                  <strong>{selectedSlipPayment ? selectedSlipPayment.paymentStatus : 'Not Disbursed Yet'}</strong>
                </span>
                <span className="font-mono text-[10px] text-slate-400">Reference shown after payment confirmation</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              {selectedSlipPayment?.paymentStatus === 'Paid' &&
                selectedSlipPayment.paymentMethod === 'Cash' && (
                  <button
                    onClick={() => setReceiptPayment(selectedSlipPayment)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-semibold"
                  >
                    <ReceiptText className="w-3.5 h-3.5" />
                    View Cash Receipt
                  </button>
                )}
              <button
                onClick={() => handleDownloadSlip(selectedSlip)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                Download Slip
              </button>
              <button
                onClick={() => setSelectedSlip(null)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cash Salary Receipt Modal */}
      <CashSalaryReceiptModal
        payment={receiptPayment}
        onClose={() => setReceiptPayment(null)}
      />
    </div>
  );
};

/* ============================================================================
 * TAB 6: TASKS & PROJECTS
 * ============================================================================ */
export const DossierTasksProjectsTab: React.FC<{
  employee: Employee;
  projects: ProjectRecord[];
  empTasks: ProjectTask[];
}> = ({ employee, projects, empTasks }) => {
  const employeeProjects = useMemo(
    () =>
      projects.filter(
        (p) => p.managerId === employee.id || p.teamEmployeeIds.includes(employee.id)
      ),
    [employee.id, projects]
  );

  const employeeTasks = useMemo(() => empTasks, [empTasks]);

  const completedCount = employeeTasks.filter((t) => t.status === 'Completed').length;
  const overdueCount = employeeTasks.filter((t) => t.status === 'Overdue').length;
  const pendingCount = employeeTasks.length - completedCount - overdueCount;

  const getTaskStatusBadge = (status: ProjectTask['status']) => {
    switch (status) {
      case 'Completed':
        return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
      case 'In Progress':
      case 'Review':
        return 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border-blue-200 dark:border-blue-800';
      case 'Overdue':
      case 'Blocked':
        return 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300 border-rose-200 dark:border-rose-800';
      default:
        return 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border-amber-200 dark:border-amber-800';
    }
  };

  const getPriorityBadge = (priority: ProjectTask['priority']) => {
    switch (priority) {
      case 'Urgent':
        return 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300';
      case 'High':
        return 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300';
      case 'Medium':
        return 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300';
      default:
        return 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
    }
  };

  return (
    <div className="space-y-6 text-xs">
      {/* Task Summary Counts */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Assigned Tasks</div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1 tabular-nums">
            {employeeTasks.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Across {employeeProjects.length} active project(s)</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Completed Tasks</div>
          <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {completedCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {employeeTasks.length ? Math.round((completedCount / employeeTasks.length) * 100) : 0}% completion rate
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Pending / Active</div>
          <div className="text-2xl font-bold font-mono text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
            {pendingCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">In progress or under review</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Overdue Tasks</div>
          <div className="text-2xl font-bold font-mono text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
            {overdueCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {overdueCount === 0 ? 'All deliverables on schedule' : 'Immediate attention required'}
          </div>
        </div>
      </div>

      {/* Current Projects */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-emerald-500" />
            Current Projects ({employeeProjects.length})
          </h3>
          <span className="text-[11px] text-slate-500">Role: {employee.designation}</span>
        </div>

        {employeeProjects.length === 0 ? (
          <div className="py-6 text-center text-slate-500 dark:text-slate-400">
            No records available yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {employeeProjects.map((proj) => (
              <div
                key={proj.id}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                      {proj.code}
                    </div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white mt-0.5">{proj.name}</h4>
                    <div className="text-[11px] text-slate-500">{proj.client}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shrink-0">
                    {proj.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-slate-400">Role:</span>{' '}
                    <strong className="text-slate-800 dark:text-slate-200">{employee.designation}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Project Manager:</span>{' '}
                    <strong className="text-slate-800 dark:text-slate-200">{proj.managerName}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Timeline:</span>{' '}
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      {proj.startDate} → {proj.endDate}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400">Priority:</span>{' '}
                    <strong className="text-slate-800 dark:text-slate-200">{proj.priority}</strong>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-slate-500">Completion Progress</span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {proj.progressPercentage}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{ width: `${Math.min(100, Math.max(0, proj.progressPercentage))}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Assigned Tasks Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Assigned Sprint & Operational Tasks</h3>
          <span className="text-[11px] font-mono text-slate-500">{employeeTasks.length} Tasks</span>
        </div>

        {employeeTasks.length === 0 ? (
          <div className="py-6 text-center text-slate-500 dark:text-slate-400">
            No records available yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="pb-2.5 font-semibold">Task</th>
                  <th className="pb-2.5 font-semibold">Project</th>
                  <th className="pb-2.5 font-semibold">Priority</th>
                  <th className="pb-2.5 font-semibold">Due Date</th>
                  <th className="pb-2.5 font-semibold">Progress</th>
                  <th className="pb-2.5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {employeeTasks.map((t) => {
                  const pct =
                    t.status === 'Completed'
                      ? 100
                      : t.estimatedHours > 0
                      ? Math.min(95, Math.round((t.loggedHours / t.estimatedHours) * 100))
                      : 0;
                  return (
                    <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 font-semibold text-slate-900 dark:text-white max-w-xs">{t.title}</td>
                      <td className="py-3 text-slate-600 dark:text-slate-300">{t.project}</td>
                      <td className="py-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${getPriorityBadge(t.priority)}`}>
                          {t.priority}
                        </span>
                      </td>
                      <td className="py-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">{t.dueDate}</td>
                      <td className="py-3 font-mono tabular-nums">
                        <div className="flex items-center gap-2">
                          <div className="w-16 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                            <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">{pct}%</span>
                        </div>
                      </td>
                      <td className="py-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${getTaskStatusBadge(t.status)}`}>
                          {t.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * TAB 7: PERFORMANCE
 * ============================================================================ */
export const DossierPerformanceTab: React.FC<{
  employee: Employee;
  empGoals: EmployeeGoal[];
  empReviews: EmployeeQuarterlyReview[];
  empAppraisals: EmployeeAnnualAppraisal[];
  attendancePercentage: number;
}> = ({ employee, empGoals, empReviews, empAppraisals, attendancePercentage }) => {
  const latestReview = empReviews[0];
  const latestAppraisal = empAppraisals[0];
  const hasAnyPerformanceData =
    empGoals.length > 0 || empReviews.length > 0 || empAppraisals.length > 0;

  const rating: number | null =
    latestAppraisal?.finalCompositeScore ??
    (latestReview && latestReview.managerRating > 0 ? latestReview.managerRating : null);
  const selfRating: number | null =
    typeof latestReview?.selfRating === 'number' && latestReview.selfRating > 0
      ? latestReview.selfRating
      : null;
  const ratingLabel =
    latestAppraisal?.ratingBand ||
    latestReview?.ratingLabel ||
    latestReview?.managerRatingBand ||
    (rating !== null
      ? rating >= 4.5
        ? 'Outstanding'
        : rating >= 4.0
        ? 'Exceeds Expectations'
        : rating >= 3.0
        ? 'Meets Expectations'
        : 'Needs Improvement'
      : 'Not Rated Yet');

  const goalAchievement: number | null =
    empGoals.length > 0
      ? Math.round(empGoals.reduce((s, g) => s + g.achievementPercentage, 0) / empGoals.length)
      : null;

  const attendanceScore: number | null = attendancePercentage > 0 ? Math.round(attendancePercentage) : null;

  const kpiBars: Array<{ label: string; score: number }> = [];
  if (latestReview?.kpiScore && latestReview.kpiScore > 0) {
    kpiBars.push({
      label: 'KPI Score',
      score: latestReview.kpiScore <= 5 ? Math.round((latestReview.kpiScore / 5) * 100) : Math.round(latestReview.kpiScore),
    });
  } else if (latestAppraisal?.kpiScore && latestAppraisal.kpiScore > 0) {
    kpiBars.push({
      label: 'KPI Score',
      score: Math.round((latestAppraisal.kpiScore / 5) * 100),
    });
  }
  if (goalAchievement !== null) {
    kpiBars.push({ label: 'OKR / Goal Delivery', score: goalAchievement });
  }
  if (latestAppraisal?.feedback360Score && latestAppraisal.feedback360Score > 0) {
    kpiBars.push({
      label: '360° Peer Collaboration',
      score: Math.round((latestAppraisal.feedback360Score / 5) * 100),
    });
  }
  if (attendanceScore !== null) {
    kpiBars.push({ label: 'Attendance & Discipline', score: attendanceScore });
  }

  const managerComments =
    latestReview?.managerComments || latestAppraisal?.managerComments || latestAppraisal?.appraisalSummary || '';
  const strengths = latestReview?.strengths || latestAppraisal?.strengths || '';
  const areasToImprove =
    latestReview?.areasOfImprovement || latestAppraisal?.areasOfImprovement || '';

  const reviewHistory = [
    ...empReviews.map((r) => ({
      id: r.id,
      period: `${r.quarter} (${r.cycleId})`,
      reviewer: r.managerSubmittedBy || r.managerName || r.reportingManager || employee.reportingManager || '—',
      selfRating: typeof r.selfRating === 'number' && r.selfRating > 0 ? r.selfRating : null,
      managerRating: r.managerRating > 0 ? r.managerRating : null,
      band: r.ratingLabel || r.managerRatingBand || 'Pending',
      status: r.status,
      date: r.hrReviewedAt || r.managerSubmittedAt || '—',
    })),
    ...empAppraisals.map((a) => ({
      id: a.id,
      period: `Annual Appraisal (${a.financialYear || a.cycleId})`,
      reviewer: a.approvedBy || a.reviewerName || a.reportingManager || employee.reportingManager || '—',
      selfRating: null,
      managerRating: a.finalCompositeScore > 0 ? a.finalCompositeScore : null,
      band: a.ratingBand || a.finalRatingLabel || 'Pending',
      status: a.status,
      date: a.completedAt || a.approvedAt || a.effectiveDate || '—',
    })),
  ];

  if (!hasAnyPerformanceData) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center shadow-xs space-y-2 text-xs">
        <Award className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
        <div className="text-sm font-bold text-slate-900 dark:text-white">No records available yet.</div>
        <p className="text-slate-500">
          No OKR goals, quarterly reviews, or annual appraisals have been recorded for {employee.fullName} ({employee.employeeCode}).
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-xs">
      {/* Top Snapshot Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Current Performance Rating</div>
          <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {rating !== null ? (
              <>
                {rating.toFixed(1)} <span className="text-sm text-slate-400">/ 5.0</span>
              </>
            ) : (
              '—'
            )}
          </div>
          <div className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 mt-0.5">{ratingLabel}</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Goal Achievement</div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1 tabular-nums">
            {goalAchievement !== null ? `${goalAchievement}%` : '—'}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {empGoals.length > 0 ? `${empGoals.length} active OKR(s) tracked` : 'No goals assigned yet'}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Manager & Self Rating</div>
          <div className="text-xl font-bold font-mono text-slate-900 dark:text-white mt-1 tabular-nums">
            Mgr: {rating !== null ? rating.toFixed(1) : '—'} · Self: {selfRating !== null ? selfRating.toFixed(1) : '—'}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Reviewer: {latestReview?.managerSubmittedBy || latestAppraisal?.reviewerName || employee.reportingManager || '—'}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Review Cycle & Attendance</div>
          <div className="text-xl font-bold font-mono text-indigo-600 dark:text-indigo-400 mt-1 tabular-nums">
            {attendanceScore !== null ? `${attendanceScore}%` : '—'}{' '}
            <span className="text-xs font-sans text-slate-500">Attendance</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
            Last Review: {reviewHistory[0]?.date || '—'}
          </div>
        </div>
      </div>

      {/* KPI Breakdown + Manager Feedback */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white pb-2 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
            <Award className="w-4 h-4 text-emerald-500" />
            KPI Competency Breakdown
          </h3>
          {kpiBars.length === 0 ? (
            <div className="py-4 text-slate-500">No records available yet.</div>
          ) : (
            <div className="space-y-3.5">
              {kpiBars.map((kpi) => (
                <div key={kpi.label} className="space-y-1">
                  <div className="flex justify-between">
                    <span className="font-semibold text-slate-700 dark:text-slate-300">{kpi.label}</span>
                    <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {kpi.score}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${Math.min(100, kpi.score)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white pb-2 border-b border-slate-200 dark:border-slate-800">
            Manager Evaluation & Development Notes
          </h3>
          {!managerComments && !strengths && !areasToImprove ? (
            <div className="py-4 text-slate-500">No records available yet.</div>
          ) : (
            <div className="space-y-3">
              {managerComments && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">Manager Comments</div>
                  <p className="text-slate-700 dark:text-slate-300 leading-relaxed">{managerComments}</p>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/50">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-1">
                    Strengths
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">{strengths || '—'}</p>
                </div>
                <div className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/50">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 mb-1">
                    Areas for Improvement
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">{areasToImprove || '—'}</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Review History Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Performance Review & Appraisal History</h3>
          <span className="text-[11px] font-mono text-slate-500">{reviewHistory.length} Record(s)</span>
        </div>

        {reviewHistory.length === 0 ? (
          <div className="py-6 text-center text-slate-500 dark:text-slate-400">
            No records available yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="pb-2.5 font-semibold">Review Cycle</th>
                  <th className="pb-2.5 font-semibold">Review Date</th>
                  <th className="pb-2.5 font-semibold">Reviewer</th>
                  <th className="pb-2.5 font-semibold">Self Score</th>
                  <th className="pb-2.5 font-semibold">Manager Rating</th>
                  <th className="pb-2.5 font-semibold">Performance Band</th>
                  <th className="pb-2.5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {reviewHistory.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 font-semibold text-slate-900 dark:text-white">{r.period}</td>
                    <td className="py-3 font-mono tabular-nums text-slate-500">{r.date}</td>
                    <td className="py-3 text-slate-700 dark:text-slate-300">{r.reviewer}</td>
                    <td className="py-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {r.selfRating !== null ? `${r.selfRating.toFixed(1)} / 5` : '—'}
                    </td>
                    <td className="py-3 font-mono tabular-nums font-bold text-emerald-600 dark:text-emerald-400">
                      {r.managerRating !== null ? `${r.managerRating.toFixed(1)} / 5` : 'Pending'}
                    </td>
                    <td className="py-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                        {r.band}
                      </span>
                    </td>
                    <td className="py-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * TAB 8: TRAINING & LMS (Strictly canonical live records — zero fake data)
 * ============================================================================ */
export const DossierTrainingLmsTab: React.FC<{
  employee: Employee;
  empProbation?: ProbationRecord;
  empLmsSessions: LMSTrainingSession[];
  lmsCourses: LMSCourse[];
  showToast: ToastFn;
}> = ({ employee, empProbation, empLmsSessions, lmsCourses, showToast }) => {
  const { lmsQuizResults } = useHRMS();

  const empQuizResults = useMemo(
    () => lmsQuizResults.filter((q) => q.employeeId === employee.id),
    [lmsQuizResults, employee.id]
  );

  const coursesList = useMemo(() => {
    const rows: Array<{
      id: string;
      name: string;
      sub: string;
      category: string;
      mode: string;
      trainer: string;
      dateLabel: string;
      progress: number;
      score: string;
      status: string;
      certificate: string;
      durationHours: number;
    }> = [];

    // 1. Real Probation LMS Training Assignments
    if (empProbation && empProbation.trainings.length > 0) {
      empProbation.trainings.forEach((t) => {
        const hrsMatch = String(t.duration || '').match(/(\d+(?:\.\d+)?)/);
        rows.push({
          id: t.id,
          name: t.trainingName,
          sub: t.assessmentTitle || t.trainingType,
          category: t.trainingType,
          mode: `${t.deliveryMode} · ${t.duration}`,
          trainer: t.trainer,
          dateLabel: t.completedAt || t.dueDate,
          progress: t.progressPercentage,
          score: typeof t.score === 'number' ? `${t.score}%` : '—',
          status: t.status,
          certificate: t.status === 'Completed' ? 'Issued' : 'Pending',
          durationHours: hrsMatch ? parseFloat(hrsMatch[1]) : 2,
        });
      });
    }

    // 2. Real LMS Training Sessions (enrolled & attended via markTrainingAttendance)
    empLmsSessions.forEach((sess) => {
      const attended = sess.attendedEmployeeIds.includes(employee.id);
      const linkedCourse = lmsCourses.find((c) => c.id === sess.courseId);
      const linkedQuiz = empQuizResults.find((q) => q.courseId === sess.courseId);
      const status = attended
        ? 'Completed'
        : sess.status === 'Cancelled'
        ? 'Cancelled'
        : sess.status === 'In Progress'
        ? 'In Progress'
        : 'Assigned';
      rows.push({
        id: `SESS-${sess.id}`,
        name: sess.title,
        sub: linkedCourse ? `${linkedCourse.code} · ${sess.courseTitle}` : sess.courseTitle,
        category: linkedCourse?.category || sess.sessionType,
        mode: `${sess.sessionType} · ${sess.location}`,
        trainer: sess.trainerName,
        dateLabel: sess.date,
        progress: attended ? 100 : sess.status === 'In Progress' ? 50 : 0,
        score: linkedQuiz ? `${linkedQuiz.score}%` : attended ? 'Attended' : '—',
        status,
        certificate: attended ? 'Issued' : 'Pending',
        durationHours: linkedCourse?.durationHours || 2,
      });
    });

    // 3. Standalone Persisted Quiz Assessments for this employee not already tied to a session
    empQuizResults.forEach((qr) => {
      const alreadyLinked = empLmsSessions.some((s) => s.courseId && s.courseId === qr.courseId);
      if (alreadyLinked) return;
      const linkedCourse = lmsCourses.find((c) => c.id === qr.courseId);
      rows.push({
        id: qr.id,
        name: qr.quizTitle,
        sub: linkedCourse ? `${linkedCourse.code} · ${linkedCourse.title}` : `Assessment (${qr.quizId})`,
        category: linkedCourse?.category || 'Assessment',
        mode: 'Online Assessment',
        trainer: linkedCourse?.trainerName || 'LMS Assessment Engine',
        dateLabel: qr.completedAt,
        progress: 100,
        score: `${qr.score}%`,
        status: qr.passed ? 'Completed' : 'Failed',
        certificate: qr.passed ? 'Issued' : 'Pending',
        durationHours: linkedCourse?.durationHours || 1,
      });
    });

    return rows;
  }, [employee.id, empProbation, empLmsSessions, lmsCourses, empQuizResults]);

  const completedCount = coursesList.filter((c) => c.status === 'Completed').length;
  const inProgressCount = coursesList.filter((c) => c.status === 'In Progress').length;
  const pendingCount = Math.max(0, coursesList.length - completedCount - inProgressCount);
  const avgProgress =
    coursesList.length > 0
      ? Math.round(coursesList.reduce((s, c) => s + c.progress, 0) / coursesList.length)
      : 0;
  const totalTrainingHours = coursesList
    .filter((c) => c.status === 'Completed')
    .reduce((s, c) => s + c.durationHours, 0);

  // Strictly real earned certifications (only from completed trainings, attended sessions, or passed quizzes)
  const certifications = useMemo(() => {
    const earned: Array<{
      id: string;
      name: string;
      authority: string;
      issuedDate: string;
      expiryDate: string;
      status: string;
    }> = [];

    if (empProbation) {
      empProbation.trainings
        .filter((t) => t.status === 'Completed')
        .forEach((t) => {
          earned.push({
            id: `CERT-PROB-${t.id}`,
            name: t.trainingName,
            authority: `ZKC India LMS · ${t.trainer}`,
            issuedDate: t.completedAt || t.dueDate,
            expiryDate: 'Valid',
            status: 'Active',
          });
        });
    }

    empLmsSessions
      .filter((s) => s.attendedEmployeeIds.includes(employee.id))
      .forEach((s) => {
        earned.push({
          id: `CERT-SESS-${s.id}`,
          name: `${s.title} (${s.courseTitle})`,
          authority: `ZKC Training Academy · ${s.trainerName}`,
          issuedDate: s.date,
          expiryDate: 'Valid',
          status: 'Active',
        });
      });

    empQuizResults
      .filter((q) => q.passed)
      .forEach((q) => {
        earned.push({
          id: `CERT-QUIZ-${q.id}`,
          name: `${q.quizTitle} (${q.score}%)`,
          authority: 'ZKC India Competency Assessment Board',
          issuedDate: q.completedAt,
          expiryDate: 'Valid',
          status: 'Active',
        });
      });

    return earned;
  }, [employee.id, empProbation, empLmsSessions, empQuizResults]);

  if (coursesList.length === 0 && empLmsSessions.length === 0 && certifications.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center shadow-xs space-y-2 text-xs">
        <GraduationCap className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
        <div className="text-sm font-bold text-slate-900 dark:text-white">No training records available yet.</div>
        <p className="text-slate-500">
          No LMS courses, training sessions, assessments, or certifications are recorded for {employee.fullName} ({employee.employeeCode}).
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-xs">
      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Assigned Courses</div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1 tabular-nums">
            {coursesList.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">LMS, Sessions & Assessments</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Completed Courses</div>
          <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {completedCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">{certifications.length} certification(s) earned</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">In Progress / Pending</div>
          <div className="text-2xl font-bold font-mono text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
            {inProgressCount} <span className="text-xs font-sans text-slate-400">/ {pendingCount} pending</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Active learning track</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Course Completion %</div>
          <div className="text-2xl font-bold font-mono text-indigo-600 dark:text-indigo-400 mt-1 tabular-nums">
            {avgProgress}%
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">{totalTrainingHours} completed training hrs</div>
        </div>
      </div>

      {/* Courses & Assessments Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-emerald-500" />
              Training, LMS Courses & Assessment Record
            </h3>
            <p className="text-xs text-slate-500">
              All assigned courses, session attendance, assessment scores, and certificates for {employee.fullName}.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 font-semibold border border-indigo-200 dark:border-indigo-800 self-start sm:self-auto">
            {completedCount} / {coursesList.length} Completed
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="pb-2.5 font-semibold">Course / Assessment</th>
                <th className="pb-2.5 font-semibold">Category & Mode</th>
                <th className="pb-2.5 font-semibold">Trainer</th>
                <th className="pb-2.5 font-semibold">Date / Due</th>
                <th className="pb-2.5 font-semibold">Progress</th>
                <th className="pb-2.5 font-semibold">Score</th>
                <th className="pb-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {coursesList.map((trn) => (
                <tr key={trn.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3">
                    <div className="font-bold text-slate-900 dark:text-white">{trn.name}</div>
                    <div className="text-[11px] text-slate-500">{trn.sub}</div>
                  </td>
                  <td className="py-3 text-slate-600 dark:text-slate-300">
                    <div>{trn.category}</div>
                    <div className="text-[10px] text-slate-400">{trn.mode}</div>
                  </td>
                  <td className="py-3 text-slate-600 dark:text-slate-300">{trn.trainer}</td>
                  <td className="py-3 font-mono text-[11px] text-slate-500 tabular-nums">{trn.dateLabel}</td>
                  <td className="py-3 font-mono font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                    {trn.progress}%
                  </td>
                  <td className="py-3 font-mono font-bold text-slate-800 dark:text-slate-200 tabular-nums">{trn.score}</td>
                  <td className="py-3">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        trn.status === 'Completed'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                          : trn.status === 'In Progress'
                          ? 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                          : trn.status === 'Failed' || trn.status === 'Overdue'
                          ? 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {trn.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {empLmsSessions.length > 0 && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <h4 className="font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
              Enrolled Live & Classroom Sessions ({empLmsSessions.length})
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {empLmsSessions.map((sess) => (
                <div
                  key={sess.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 flex items-center justify-between"
                >
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">{sess.title}</div>
                    <div className="text-[11px] text-slate-500">
                      {sess.date} · {sess.startTime}–{sess.endTime} · {sess.location}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      sess.attendedEmployeeIds.includes(employee.id)
                        ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {sess.attendedEmployeeIds.includes(employee.id) ? 'Attended' : sess.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Certifications Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Certifications & Qualifications</h3>
          <span className="text-[11px] font-mono text-slate-500">{certifications.length} Earned</span>
        </div>

        {certifications.length === 0 ? (
          <div className="py-6 text-center text-slate-500 dark:text-slate-400">
            No training records available yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="pb-2.5 font-semibold">Certification Name</th>
                  <th className="pb-2.5 font-semibold">Issuing Authority</th>
                  <th className="pb-2.5 font-semibold">Issued Date</th>
                  <th className="pb-2.5 font-semibold">Expiry Date</th>
                  <th className="pb-2.5 font-semibold">Status</th>
                  <th className="pb-2.5 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {certifications.map((cert) => (
                  <tr key={cert.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 font-semibold text-slate-900 dark:text-white">{cert.name}</td>
                    <td className="py-3 text-slate-600 dark:text-slate-300">{cert.authority}</td>
                    <td className="py-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">{cert.issuedDate}</td>
                    <td className="py-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">{cert.expiryDate}</td>
                    <td className="py-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                        {cert.status}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <button
                        onClick={() => {
                          triggerTextDownload(
                            `${cert.id}_${employee.employeeCode}.txt`,
                            `ZKC INDIA TRAINING CERTIFICATE\nID: ${cert.id}\nHolder: ${employee.fullName} (${employee.employeeCode})\nTitle: ${cert.name}\nAuthority: ${cert.authority}\nIssued: ${cert.issuedDate}\nValid Until: ${cert.expiryDate}\nStatus: ${cert.status}`
                          );
                          showToast('success', `Downloaded ${cert.name}`, 'Certificate Saved');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200"
                      >
                        <Download className="w-3 h-3 text-emerald-500" />
                        Download
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * TAB 10: SITE VISITS & GPS
 * ============================================================================ */
export const DossierSiteVisitsTab: React.FC<{
  employee: Employee;
  empVisits: SiteVisit[];
}> = ({ employee, empVisits }) => {
  const [selectedVisit, setSelectedVisit] = useState<SiteVisit | null>(null);

  const visitsList: SiteVisit[] = useMemo(() => empVisits, [empVisits]);

  const totalKm = visitsList.reduce((s, v) => s + (v.distanceKm || 0), 0);
  const totalReimbursement = visitsList.reduce((s, v) => s + (v.reimbursementAmount || 0), 0);
  const verifiedGpsCount = visitsList.filter((v) => v.geofenceStatus === 'Inside Site Radius' || Boolean(v.gpsCoords)).length;

  if (visitsList.length === 0) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center shadow-xs space-y-2 text-xs">
        <MapPin className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
        <div className="text-sm font-bold text-slate-900 dark:text-white">No records available yet.</div>
        <p className="text-slate-500">
          No field site visits or GPS telemetry logs have been recorded for {employee.fullName} ({employee.employeeCode}).
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 text-xs">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Total Site Visits</div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1 tabular-nums">
            {visitsList.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Field & Client Inspections</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">GPS Geofence Verified</div>
          <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {verifiedGpsCount} / {visitsList.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Live telemetry checked</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Odometer Distance</div>
          <div className="text-2xl font-bold font-mono text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
            {totalKm} km
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Verified travel logs</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Travel Claim Value</div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1 tabular-nums">
            {formatINR(totalReimbursement)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Standard rate ₹12/km</div>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <MapPin className="w-4 h-4 text-emerald-500" />
            Field Site Visits & GPS Telemetry Ledger
          </h3>
          <span className="text-[11px] font-mono text-slate-500">{visitsList.length} Records</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="pb-2.5 font-semibold">Date & Window</th>
                <th className="pb-2.5 font-semibold">Client & Site</th>
                <th className="pb-2.5 font-semibold">Purpose</th>
                <th className="pb-2.5 font-semibold">GPS / Geofence</th>
                <th className="pb-2.5 font-semibold">Distance / Claim</th>
                <th className="pb-2.5 font-semibold">Status</th>
                <th className="pb-2.5 font-semibold text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {visitsList.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 font-mono tabular-nums">
                    <div className="font-bold text-slate-900 dark:text-white">{v.visitDate}</div>
                    <div className="text-[10px] text-slate-400">
                      {v.departureTime} → {v.returnTime}
                    </div>
                  </td>
                  <td className="py-3">
                    <div className="font-semibold text-slate-900 dark:text-white">{v.clientName}</div>
                    <div className="text-[11px] text-slate-500">{v.siteName || v.clientAddress}</div>
                  </td>
                  <td className="py-3 text-slate-600 dark:text-slate-300 max-w-xs">{v.purpose}</td>
                  <td className="py-3">
                    <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                      <Navigation className="w-3 h-3" />
                      {v.geofenceStatus || 'Inside Site Radius'}
                    </div>
                    {v.gpsCoords && (
                      <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                        {v.gpsCoords.lat.toFixed(4)}, {v.gpsCoords.lng.toFixed(4)}
                      </div>
                    )}
                  </td>
                  <td className="py-3 font-mono tabular-nums">
                    <div className="font-semibold text-slate-800 dark:text-slate-200">{v.distanceKm} km</div>
                    <div className="text-[10px] text-emerald-600 dark:text-emerald-400">
                      {formatINR(v.reimbursementAmount)}
                    </div>
                  </td>
                  <td className="py-3">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      {v.status}
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    <button
                      onClick={() => setSelectedVisit(v)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <Eye className="w-3 h-3" />
                      Log
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selectedVisit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-emerald-500" />
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                  Site Visit & GPS Audit — {selectedVisit.visitDate}
                </h4>
              </div>
              <button
                onClick={() => setSelectedVisit(null)}
                className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-400">Client Organization:</span>
                <span className="font-semibold text-slate-900 dark:text-white">{selectedVisit.clientName}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-400">Site Address:</span>
                <span className="font-semibold text-slate-700 dark:text-slate-300 text-right max-w-xs">
                  {selectedVisit.clientAddress}
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-400">Odometer Reading:</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {selectedVisit.startOdometer} → {selectedVisit.endOdometer} ({selectedVisit.distanceKm} km)
                </span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-400">GPS Coordinates:</span>
                <span className="font-mono text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {selectedVisit.gpsCoords
                    ? `${selectedVisit.gpsCoords.lat.toFixed(5)}, ${selectedVisit.gpsCoords.lng.toFixed(5)} (±${selectedVisit.gpsAccuracyMeters || 10}m)`
                    : 'Verified Site Check-In'}
                </span>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                <div className="text-[10px] font-bold uppercase text-slate-400 mb-1">Inspection Summary</div>
                <p className="text-slate-700 dark:text-slate-300">
                  {selectedVisit.visitReport?.workPerformed || selectedVisit.purpose}
                </p>
              </div>
            </div>
            <div className="flex justify-end">
              <button
                onClick={() => setSelectedVisit(null)}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * TAB 12: UNIFIED EMPLOYEE ACTIVITY SUMMARY (Used inside Activity & Timeline tab)
 * ============================================================================ */
export const DossierUnifiedActivityFeed: React.FC<{
  employee: Employee;
  empAttendance: AttendanceRecord[];
  empAudits: TimeAttendanceAuditEntry[];
  empMovements: StaffMovementPass[];
}> = ({ employee, empAttendance, empAudits, empMovements }) => {
  const {
    birthdayWishes,
    birthdayCardHistory,
    provisioningRecords,
    probationRecords,
    salaryRevisions,
    payroll,
    payrollAdjustments,
    salaryPayments,
  } = useHRMS();

  const [viewingBirthdayCard, setViewingBirthdayCard] =
    useState<BirthdayCardHistoryRecord | null>(null);

  const empProvisioning = useMemo(
    () => provisioningRecords.find((p) => p.employeeId === employee.id) || null,
    [provisioningRecords, employee.id]
  );

  const empProbation = useMemo(
    () => probationRecords.find((p) => p.employeeId === employee.id) || null,
    [probationRecords, employee.id]
  );

  const empBirthdayWishes = useMemo(
    () =>
      birthdayWishes
        .filter((w) => w.birthdayEmployeeId === employee.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [birthdayWishes, employee.id]
  );

  const empBirthdayCards = useMemo(
    () =>
      birthdayCardHistory
        .filter((c) => c.employeeId === employee.id)
        .sort((a, b) => new Date(b.generatedAt).getTime() - new Date(a.generatedAt).getTime()),
    [birthdayCardHistory, employee.id]
  );

  const empRevisions = useMemo(
    () => salaryRevisions.filter((r) => r.employeeId === employee.id),
    [salaryRevisions, employee.id]
  );

  const empPayrollRecords = useMemo(
    () => payroll.filter((p) => p.employeeId === employee.id),
    [payroll, employee.id]
  );

  const empAdjustments = useMemo(
    () => payrollAdjustments.filter((a) => a.employeeId === employee.id),
    [payrollAdjustments, employee.id]
  );

  const empPayments = useMemo(
    () => salaryPayments.filter((p) => p.employeeId === employee.id),
    [salaryPayments, employee.id]
  );

  const milestones = useMemo(() => {
    const items: { id: string; date: string; category: string; title: string; details: string; badgeClass: string }[] = [];

    // Compensation Revisions & Promotions
    empRevisions.forEach((rev) => {
      const prevCtc = formatINR(rev.previousStructure.annualCtc);
      const newCtc = formatINR(rev.newStructure.annualCtc);
      const desigNote =
        rev.newDesignation && rev.newDesignation !== rev.previousDesignation
          ? ` · Designation: ${rev.previousDesignation || employee.designation} → ${rev.newDesignation}`
          : '';
      items.push({
        id: `act-salrev-${rev.id}`,
        date: rev.effectiveFrom || (rev.createdAt ? rev.createdAt.split('T')[0] : new Date().toISOString().split('T')[0]),
        category: 'Compensation',
        title: `${rev.revisionType} (${rev.status}) · Effective ${rev.effectiveFrom}`,
        details: `Annual CTC changed from ${prevCtc} to ${newCtc}${desigNote} · Reason: ${rev.reason}${rev.approvedBy ? ` · Approved by ${rev.approvedBy}` : ''}`,
        badgeClass: 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border-blue-200 dark:border-blue-800',
      });
    });

    // Payroll Generated / Approved Milestones
    empPayrollRecords.forEach((rec) => {
      const range = parsePayrollMonthRange(rec.monthYear);
      const dateStr =
        (rec.approvedAt && rec.approvedAt.split('T')[0]) ||
        (rec.generatedAt && rec.generatedAt.split('T')[0]) ||
        (range ? range.lastDay : new Date().toISOString().split('T')[0]);
      items.push({
        id: `act-payrec-${rec.id}`,
        date: dateStr,
        category: 'Payroll',
        title: `${rec.monthYear} Payroll ${rec.status}`,
        details: `Gross: ${formatINR(rec.grossEarnings)} · Deductions: ${formatINR(rec.totalDeductions)} · Net Payable: ${formatINR(rec.netSalary)}${rec.bonus ? ` · Bonus: +${formatINR(rec.bonus)}` : ''}${rec.penaltyDeduction ? ` · Penalty: -${formatINR(rec.penaltyDeduction)}` : ''}`,
        badgeClass: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
      });
    });

    // Payroll Adjustments (Bonus / Penalty / etc.)
    empAdjustments.forEach((adj) => {
      items.push({
        id: `act-payadj-${adj.id}`,
        date: adj.createdAt ? adj.createdAt.split('T')[0] : new Date().toISOString().split('T')[0],
        category: adj.category === 'Earning' ? 'Bonus / Earning' : 'Payroll Deduction',
        title: `${adj.type} (${adj.status}) — ${adj.payrollMonth}`,
        details: `${adj.category === 'Earning' ? '+' : '-'}${formatINR(adj.amount)} · ${adj.reason} · By ${adj.addedBy}`,
        badgeClass:
          adj.category === 'Earning'
            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
            : 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300 border-rose-200 dark:border-rose-800',
      });
    });

    // Salary Paid / Failed Disbursements (Bank Transfer, Cash, Cheque)
    empPayments.forEach((pay) => {
      const method = pay.paymentMethod || (pay.paymentMode === 'Cheque' ? 'Cheque' : 'Bank Transfer');
      const isCash = method === 'Cash';
      const branchLabel = pay.branchName || getBranchNameById(pay.branchId || pay.branch);
      if (pay.paymentStatus === 'Paid') {
        items.push({
          id: `act-salpay-${pay.id}`,
          date:
            pay.cashPaymentDate ||
            pay.paymentDate ||
            pay.chequeDate ||
            (pay.updatedAt ? pay.updatedAt.split('T')[0] : new Date().toISOString().split('T')[0]),
          category: isCash ? 'Cash Salary Paid' : 'Salary Paid',
          title: isCash
            ? `Cash Salary Paid (${pay.payPeriod}) · Receipt: ${pay.receiptNumber || 'Recorded'}`
            : method === 'Cheque'
            ? `Salary Paid by Cheque (${pay.payPeriod}) · Chq #: ${pay.chequeNumber || 'Recorded'}`
            : `Salary Paid (${pay.payPeriod}) · UTR: ${pay.utrNumber || 'Recorded'}`,
          details: isCash
            ? `Amount: ${formatINR(pay.netPayable)} · Method: Cash · Branch: ${branchLabel} · Paid by ${pay.paidBy || pay.processedBy} · Received by ${pay.receivedBy || pay.employeeName}`
            : method === 'Cheque'
            ? `Amount: ${formatINR(pay.netPayable)} · Method: Cheque · Branch: ${branchLabel} · Bank: ${pay.chequeBankName || pay.bankName}`
            : `Amount: ${formatINR(pay.netPayable)} · Mode: ${pay.paymentMode} · Branch: ${branchLabel} · Bank: ${pay.bankName} (${pay.maskedAccountNumber})${pay.processedBy ? ` · Processed by ${pay.processedBy}` : ''}`,
          badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
        });
      } else if (pay.paymentStatus === 'Failed') {
        items.push({
          id: `act-salpay-fail-${pay.id}`,
          date: pay.updatedAt ? pay.updatedAt.split('T')[0] : new Date().toISOString().split('T')[0],
          category: 'Payment Failed',
          title: `Salary Payment Failed (${pay.payPeriod})`,
          details: `Amount: ${formatINR(pay.netPayable)} · Method: ${method} · Reason: ${pay.failureReason || 'Disbursement failed'}`,
          badgeClass: 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300 border-rose-200 dark:border-rose-800',
        });
      }
    });

    // Birthday Event (Day + Month only — does not expose birth year)
    const dobMd = parseDobMonthDay(employee.dob);
    if (dobMd) {
      const currentYear = new Date().getFullYear();
      const mm = String(dobMd.month).padStart(2, '0');
      const dd = String(dobMd.day).padStart(2, '0');
      const currentYearCard = empBirthdayCards.find((c) => c.year === currentYear);
      items.push({
        id: `act-bday-${employee.id}-${currentYear}`,
        date: `${currentYear}-${mm}-${dd}`,
        category: 'Birthday',
        title: `🎂 Birthday Event (${formatBirthdayMonthDay(employee.dob)})`,
        details: `Annual employee birthday celebration for ${employee.fullName} (${employee.id}) · ${employee.department} · ${empBirthdayWishes.length} wish${empBirthdayWishes.length === 1 ? '' : 'es'} received${currentYearCard ? ` · Card Template: ${currentYearCard.templateName} (${currentYearCard.templateId})` : ''}.`,
        badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
      });
    }

    // Birthday Wishes Received
    empBirthdayWishes.forEach((wish) => {
      const wishDate = wish.createdAt ? wish.createdAt.split('T')[0] : new Date().toISOString().split('T')[0];
      items.push({
        id: `act-bwish-${wish.id}`,
        date: wishDate,
        category: 'Birthday Wish',
        title: `🎉 Birthday Wish Received — From ${wish.senderName}`,
        details: `"${wish.message}" · Sent by ${wish.senderName} (${wish.senderEmployeeId})${wish.senderDepartment ? ` · ${wish.senderDepartment}` : ''}`,
        badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
      });
    });

    empAttendance.slice(0, 10).forEach((a) => {
      items.push({
        id: `act-att-${a.id}`,
        date: a.date,
        category: 'Attendance',
        title: `Attendance Recorded (${a.status.replace(/_/g, ' ')})`,
        details: `Punch ${a.punchIn || '--:--'} to ${a.punchOut || '--:--'} via ${a.method.toUpperCase()} at ${a.location || employee.branchName}.`,
        badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
      });
    });

    empMovements.forEach((m) => {
      const itemsText =
        m.itemsTaken && m.itemsTaken.length > 0
          ? ` · Items: ${m.itemsTaken.map((i) => `${i.itemName} (x${i.quantity})`).join(', ')}`
          : '';
      const gpsLabel =
        m.purpose === 'Personal Visit' || m.gpsTrackingEnabled === false
          ? 'Disabled'
          : m.gpsTrackingStatus === 'Completed' || m.status === 'Completed' || m.status === 'Verified'
          ? 'Completed'
          : m.gpsTrackingStatus || 'Not Started';
      items.push({
        id: `act-mov-${m.id}`,
        date: m.date || (m.createdAt ? m.createdAt.split('T')[0] : new Date().toISOString().split('T')[0]),
        category: 'Gate Pass',
        title: `Gate Pass ${m.passNumber} — ${m.purpose || m.movementType}`,
        details: `Out: ${m.actualOutTime || m.departureTime} (${m.outTimeMode || 'AUTOMATIC'}) · Expected: ${m.expectedReturnTime}${m.actualReturnTime ? ` · Return: ${m.actualReturnTime}` : ''} · GPS Tracking: ${gpsLabel} · Approver: ${m.approverName || 'Assigned'} · Status: ${m.status}${itemsText}`,
        badgeClass: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
      });
      (m.activityLog || []).forEach((log) => {
        items.push({
          id: `act-gplog-${log.id}`,
          date: m.date || new Date().toISOString().split('T')[0],
          category: 'Gate Pass Activity',
          title: `${log.action} (${m.passNumber})`,
          details: `${log.details || ''} · By ${log.user} (${log.timestamp})`,
          badgeClass: 'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border-blue-200 dark:border-blue-800',
        });
      });
    });

    (empProvisioning?.provisioningAuditLog || []).forEach((provAud) => {
      const audDate = provAud.timestamp
        ? provAud.timestamp.split('T')[0]
        : new Date().toISOString().split('T')[0];
      items.push({
        id: `act-prov-${provAud.id}`,
        date: audDate,
        category: provAud.action.includes('Branch') ? 'Branch Assignment' : 'Provisioning',
        title: provAud.action,
        details: `${provAud.remarks || ''} · By ${provAud.performedBy}`,
        badgeClass:
          'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
      });
    });

    (empProbation?.auditHistory || []).forEach((probAud) => {
      const audDate = probAud.timestamp
        ? probAud.timestamp.split('T')[0]
        : new Date().toISOString().split('T')[0];
      items.push({
        id: `act-prob-${probAud.id}`,
        date: audDate,
        category: probAud.stage || 'Probation',
        title: probAud.action,
        details: `${probAud.details} · By ${probAud.actor}`,
        badgeClass:
          'bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border-blue-200 dark:border-blue-800',
      });
    });

    empAudits.slice(0, 15).forEach((aud) => {
      items.push({
        id: `act-aud-${aud.id}`,
        date: aud.date,
        category: 'Audit',
        title: aud.action,
        details: `${aud.previousValue} → ${aud.newValue} (by ${aud.user})`,
        badgeClass: 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border-amber-200 dark:border-amber-800',
      });
    });

    return items.sort((a, b) => b.date.localeCompare(a.date));
  }, [
    employee,
    empAttendance,
    empAudits,
    empMovements,
    empBirthdayWishes,
    empBirthdayCards,
    empProvisioning,
    empProbation,
    empRevisions,
    empPayrollRecords,
    empAdjustments,
    empPayments,
  ]);

  return (
    <div className="space-y-4">
      {/* Dedicated Birthday History & Generated Cards linked by Employee.id */}
      <div className="space-y-2.5" data-testid="dossier-birthday-history">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
            <Cake className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>
              Birthday History &amp; Cards ({empBirthdayCards.length}) — {employee.id}
            </span>
          </h4>
          {employee.dob && (
            <span className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400">
              Birthday Date: {formatBirthdayMonthDay(employee.dob)} · Total Wishes: {empBirthdayWishes.length}
            </span>
          )}
        </div>

        {empBirthdayCards.length === 0 ? (
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs text-slate-500">
            No generated birthday cards recorded yet for {employee.fullName} ({employee.id}).
            {employee.dob ? ` Annual birthday: ${formatBirthdayMonthDay(employee.dob)} · ${empBirthdayWishes.length} wish${empBirthdayWishes.length === 1 ? '' : 'es'} received.` : ''}
          </div>
        ) : (
          <div className="space-y-2.5">
            {empBirthdayCards.map((card) => {
              const yearWishes = empBirthdayWishes.filter((w) => w.year === card.year).length;
              return (
                <div
                  key={card.id}
                  data-testid={`dossier-birthday-card-${card.id}`}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                        {card.birthdayDateLabel} ({card.year})
                      </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-semibold text-[10.5px]">
                        Template: {card.templateName} ({card.templateId})
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-mono text-[10.5px]">
                        {card.source}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        · {yearWishes} wish{yearWishes === 1 ? '' : 'es'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                      {card.renderedMessage}
                    </p>
                    <div className="text-[10px] text-slate-400 font-mono">
                      Event: {card.birthdayEventId} · Generated by {card.generatedBy}
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid={`view-dossier-birthday-card-${card.id}`}
                    onClick={() => setViewingBirthdayCard(card)}
                    className="px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px] hover:bg-emerald-100 dark:hover:bg-emerald-900 transition-colors inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View Birthday Card</span>
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Dedicated Staff Movement & Gate Pass History linked by Employee.id */}
      <div className="space-y-2.5" data-testid="dossier-gatepass-history">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
          Staff Movement &amp; Gate Pass History ({empMovements.length}) — {employee.id}
        </h4>
        {empMovements.length === 0 ? (
          <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-xs text-slate-500">
            No Gate Pass or Staff Movement records linked to {employee.fullName} ({employee.id}) yet.
          </div>
        ) : (
          <div className="space-y-2.5">
            {empMovements.map((m) => (
              <div
                key={m.id}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                      {m.passNumber}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-medium text-[11px]">
                      {m.purpose || m.movementType}
                    </span>
                    <span className="text-slate-500 font-mono text-[11px]">{m.date}</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                      m.status === 'Completed' || m.status === 'Returned'
                        ? 'bg-emerald-50 text-emerald-700'
                        : m.status === 'Verified'
                        ? 'bg-sky-50 text-sky-700'
                        : m.status === 'Return Confirmed'
                        ? 'bg-teal-50 text-teal-700'
                        : m.status === 'Item Discrepancy' ||
                          m.status === 'Returned - Damaged' ||
                          m.status === 'Rejected' ||
                          m.status === 'Cancelled'
                        ? 'bg-rose-50 text-rose-700'
                        : m.status === 'Return Pending' ||
                          m.status === 'Return Verification' ||
                          m.status === 'Verification Required' ||
                          m.status === 'Returned - Verification Required'
                        ? 'bg-amber-50 text-amber-700'
                        : 'bg-slate-100 text-slate-800'
                    }`}
                  >
                    {m.status}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-[11px] text-slate-600">
                  <div>
                    Out: <strong className="text-slate-900">{m.actualOutTime || m.departureTime}</strong> ({m.outTimeMode || 'AUTOMATIC'})
                  </div>
                  <div>
                    Expected Return: <strong className="text-slate-900">{m.expectedReturnTime}</strong>
                  </div>
                  <div>
                    Return: <strong className="text-emerald-700">{m.actualReturnTime || 'Pending'}</strong>
                  </div>
                  <div>
                    GPS Tracking:{' '}
                    <strong
                      className={
                        m.purpose === 'Personal Visit' || m.gpsTrackingEnabled === false
                          ? 'text-slate-500'
                          : m.gpsTrackingStatus === 'Active'
                          ? 'text-emerald-600'
                          : 'text-blue-700'
                      }
                    >
                      {m.purpose === 'Personal Visit' || m.gpsTrackingEnabled === false
                        ? 'Disabled'
                        : m.gpsTrackingStatus === 'Completed' ||
                          m.status === 'Completed' ||
                          m.status === 'Verified' ||
                          m.status === 'Returned'
                        ? 'Completed'
                        : m.gpsTrackingStatus || 'Not Started'}
                      {m.locationHistory && m.locationHistory.length > 0
                        ? ` (${m.locationHistory.length} pts)`
                        : ''}
                    </strong>
                  </div>
                </div>
                {m.customerDetails && (
                  <div className="text-[11px] text-slate-600 bg-blue-50/50 border border-blue-100 px-2.5 py-1.5 rounded-lg">
                    Customer: <strong className="text-slate-900">{m.customerDetails.customerName}</strong>
                    {m.customerDetails.companyName && <> ({m.customerDetails.companyName})</>}
                    {m.customerDetails.billInvoiceNumber && <> · Invoice: <strong className="font-mono text-slate-900">{m.customerDetails.billInvoiceNumber}</strong></>}
                    {m.customerDetails.salesOrderNumber && <> · Sales Order: <strong className="font-mono text-slate-900">{m.customerDetails.salesOrderNumber}</strong></>}
                  </div>
                )}
                <div className="text-[11px] text-slate-600 space-y-1">
                  <div>
                    Created By:{' '}
                    <strong className="text-slate-900">
                      {m.createdBy || m.employeeName}
                      {m.createdByRole ? ` (${m.createdByRole.replace(/_/g, ' ')})` : ''}
                    </strong>
                    {m.createdAt && (
                      <>
                        {' '}· Created Date:{' '}
                        <strong className="text-slate-800">{m.createdAt.split('T')[0]}</strong>
                      </>
                    )}
                  </div>
                  <div>
                    Approving Authority:{' '}
                    <strong className="text-slate-900">
                      {m.approverName || 'Super Administrator'}
                      {m.approverEmployeeId ? ` (${m.approverEmployeeId})` : ''}
                    </strong>
                    {' '}· Approved By:{' '}
                    <strong className="text-slate-900">
                      {m.approvedBy || (m.status === 'Pending' || m.status === 'Requested' ? 'Pending Super Admin Approval' : '—')}
                    </strong>
                    {m.approvedAt && (
                      <> at <strong className="text-slate-800">{m.approvedAt}</strong></>
                    )}
                  </div>
                  <div>
                    {(m.returnConfirmedBy || m.returnVerifiedBy) && (
                      <>
                        Return Confirmed By:{' '}
                        <strong className="text-slate-900">
                          {m.returnConfirmedByName || m.employeeName}
                          {m.returnConfirmedBy ? ` (${m.returnConfirmedBy})` : ''}
                        </strong>
                        {m.returnConfirmedAt && (
                          <> at <strong className="text-slate-800">{m.returnConfirmedAt}</strong></>
                        )}
                        {' '}·{' '}
                      </>
                    )}
                    Return Verified By:{' '}
                    <strong className="text-slate-900">
                      {m.verifiedByName || m.returnVerifiedBy || 'Pending Super Admin Verification'}
                    </strong>
                    {(m.verifiedAt || m.returnVerifiedAt) && (
                      <> at <strong className="text-slate-800">{m.verifiedAt || m.returnVerifiedAt}</strong></>
                    )}
                    {m.destination && <> · Destination: <strong className="text-slate-900">{m.destination}</strong></>}
                    {m.rejectionReason && (
                      <span className="text-rose-600 font-medium ml-2">
                        · Rejection Reason: {m.rejectionReason}
                      </span>
                    )}
                  </div>
                </div>
                {(m.returnConfirmedBy || m.verificationStatus) && (
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-medium">
                      Employee: {m.returnConfirmedBy ? 'Return Confirmed' : 'Pending'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded font-medium ${
                        m.verificationStatus === 'Verified'
                          ? 'bg-blue-50 text-blue-700'
                          : m.verificationStatus === 'Verification Issue'
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      Super Admin Return Verification: {m.verificationStatus || 'Pending'}
                    </span>
                  </div>
                )}
                {(m.hasDiscrepancy || m.discrepancySummary) && (
                  <div
                    className={`text-[11px] px-2.5 py-1.5 rounded-lg font-medium border ${
                      m.verificationIssueResolved
                        ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                        : 'text-rose-700 bg-rose-50 border-rose-200'
                    }`}
                  >
                    {m.verificationIssueResolved ? 'Discrepancy Resolved: ' : 'Item Discrepancy: '}
                    {m.discrepancySummary || 'Missing or damaged tool recorded during return verification.'}
                    {m.verificationResolutionRemarks && ` · Resolution: ${m.verificationResolutionRemarks}`}
                  </div>
                )}
                {m.itemsTaken && m.itemsTaken.length > 0 && (
                  <div className="text-[11px] text-slate-700 bg-slate-50 px-2.5 py-2 rounded-lg space-y-1.5">
                    <div className="font-semibold">Items / Tools ({m.itemsTaken.length}):</div>
                    {m.itemsTaken.map((it) => (
                      <div key={it.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/60 pt-1">
                        <div>
                          <span className="font-medium text-slate-900">{it.itemName}</span>
                          {it.toolId && (
                            <span className="ml-1.5 font-mono text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-700">
                              {it.toolId}
                            </span>
                          )}
                          <span className="ml-1.5 text-slate-500">
                            Taken: {it.quantity} ({it.condition})
                            {typeof it.returnedQuantity === 'number' && (
                              <>
                                {' '}· Returned: <strong>{it.returnedQuantity}</strong>
                                {(it.missingQuantity || 0) > 0 && (
                                  <span className="text-rose-600 font-semibold"> · Missing: {it.missingQuantity}</span>
                                )}
                                {it.returnCondition && (
                                  <span className={it.returnCondition === 'Damaged' || it.returnCondition === 'Missing' ? 'text-rose-600 font-semibold' : 'text-emerald-700'}>
                                    {' '}· Return Cond: {it.returnCondition}
                                  </span>
                                )}
                              </>
                            )}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {it.outPhoto && (
                            <img src={it.outPhoto.dataUrl} alt={`Out ${it.itemName}`} title={`Out Photo: ${it.outPhoto.fileName}`} className="w-7 h-7 rounded object-cover border border-slate-200" />
                          )}
                          {it.returnPhoto && (
                            <img src={it.returnPhoto.dataUrl} alt={`Return ${it.itemName}`} title={`Return Photo: ${it.returnPhoto.fileName}`} className="w-7 h-7 rounded object-cover border border-emerald-300" />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {m.proofPhoto && (
                  <div className="flex items-center gap-2.5 pt-1">
                    <img
                      src={m.proofPhoto.dataUrl}
                      alt={m.proofPhoto.fileName}
                      className="w-12 h-12 rounded object-cover border border-slate-200"
                    />
                    <div className="text-[11px] text-slate-500">
                      <div className="font-medium text-slate-800">Proof: {m.proofPhoto.fileName}</div>
                      <div>Uploaded by {m.proofPhoto.uploadedBy} at {m.proofPhoto.uploadedAt}</div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-2.5">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
          Chronological Employee Activity Feed ({milestones.length})
        </h4>
        <div className="space-y-2">
          {milestones.length === 0 ? (
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 text-xs text-slate-500">
              No recorded attendance, movement, or audit activity yet for {employee.id}.
            </div>
          ) : (
            milestones.map((item) => (
              <div
                key={item.id}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${item.badgeClass}`}>
                      {item.category}
                    </span>
                    <span className="font-bold text-slate-900 dark:text-white">{item.title}</span>
                  </div>
                  <div className="text-[11px] text-slate-500">{item.details}</div>
                </div>
                <span className="font-mono text-[11px] font-semibold text-slate-500 shrink-0 tabular-nums">
                  {item.date}
                </span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Employee 360° Historical Birthday Card Preview Modal */}
      {viewingBirthdayCard && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setViewingBirthdayCard(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Birthday Card for ${employee.fullName}`}
            data-testid="dossier-birthday-card-modal"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Cake className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    Birthday Card — {employee.fullName} ({viewingBirthdayCard.year})
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                  Event: {viewingBirthdayCard.birthdayEventId} · Template: {viewingBirthdayCard.templateName} ({viewingBirthdayCard.templateId})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingBirthdayCard(null)}
                aria-label="Close birthday card preview"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto">
              <BirthdayCardPreview
                designConfig={viewingBirthdayCard.designConfigSnapshot}
                backgroundImage={viewingBirthdayCard.backgroundImageSnapshot}
                logo={viewingBirthdayCard.logoSnapshot}
                message={viewingBirthdayCard.renderedMessage}
                isPreRendered
                employee={employee}
                templateName={viewingBirthdayCard.templateName}
                templateId={viewingBirthdayCard.templateId}
                showActions
                testId="dossier-saved-birthday-card-preview"
              />
            </div>
            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900 flex items-center justify-between text-[11px]">
              <span className="text-slate-500 dark:text-slate-400">
                Generated via <strong>{viewingBirthdayCard.source}</strong> by {viewingBirthdayCard.generatedBy}
              </span>
              <button
                type="button"
                onClick={() => setViewingBirthdayCard(null)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * TAB 13: ASSETS & DOCUMENT VAULT
 * ============================================================================ */
interface UnifiedDossierDocument {
  id: string;
  name: string;
  category: string;
  referenceNumber: string;
  uploadedDate: string;
  expiryDate?: string;
  verificationStatus: 'Verified' | 'Pending' | 'Expired' | 'Rejected';
  verifiedBy?: string;
  notes?: string;
  previewUrl?: string;
}

export const DossierAssetsVaultTab: React.FC<{
  employee: Employee;
  empAssets: AssetRecord[];
  empDocs: HRDocumentItem[];
  vaultDocuments: VaultDocumentRecord[];
  showToast: ToastFn;
}> = ({ employee, empAssets, empDocs, vaultDocuments, showToast }) => {
  const { provisioningRecords } = useHRMS();
  const { user } = useAuth();
  const { roleGroup, currentEmployee } = useRbac();
  const [viewingDoc, setViewingDoc] = useState<UnifiedDossierDocument | null>(null);
  const [ackTarget, setAckTarget] = useState<ProvisionedAssetAllocation | null>(null);

  const empProvisioning = useMemo(
    () => provisioningRecords.find((p) => p.employeeId === employee.id) || null,
    [provisioningRecords, employee.id]
  );
  const provSummary = useMemo(
    () => computeAssetProvisioningSummary(empProvisioning),
    [empProvisioning]
  );
  const provisionedAssets = empProvisioning?.provisionedAssets || [];
  const provAuditLog = empProvisioning?.provisioningAuditLog || [];
  const isOwningEmployee = (currentEmployee?.id || user?.id) === employee.id;
  const canViewSensitive =
    isOwningEmployee || roleGroup === 'super_admin' || roleGroup === 'hr_manager';

  const mergedDocuments: UnifiedDossierDocument[] = useMemo(() => {
    const empVault = vaultDocuments.filter((v) => v.employeeId === employee.id);
    const docs: UnifiedDossierDocument[] = [];
    const seenCategories = new Set<string>();

    empVault.forEach((v) => {
      const mappedStatus: UnifiedDossierDocument['verificationStatus'] =
        v.status === 'Verified'
          ? 'Verified'
          : v.status === 'Expired'
          ? 'Expired'
          : v.status === 'Rejected'
          ? 'Rejected'
          : 'Pending';

      seenCategories.add(v.categoryName.toLowerCase());
      docs.push({
        id: v.id,
        name: v.frontFile?.name || `${v.categoryName} — ${employee.employeeCode}`,
        category: v.categoryName,
        referenceNumber: v.documentNumber || 'On File',
        uploadedDate: v.uploadedAt.slice(0, 10),
        expiryDate: v.expiryDate,
        verificationStatus: mappedStatus,
        verifiedBy: v.verifiedBy || (mappedStatus === 'Verified' ? 'HR Compliance Desk' : undefined),
        notes: v.rejectionReason || `Version ${v.currentVersion} stored in ZKC Document Vault.`,
        previewUrl: v.frontFile?.url,
      });
    });

    empDocs.forEach((d) => {
      const key = d.documentTypeName.toLowerCase();
      if (!seenCategories.has(key)) {
        seenCategories.add(key);
        docs.push({
          id: d.id,
          name: d.documentName,
          category: d.documentTypeName,
          referenceNumber: d.id,
          uploadedDate: d.uploadDate,
          expiryDate: d.expiryDate,
          verificationStatus: d.verified ? 'Verified' : 'Pending',
          verifiedBy: d.verifiedBy || (d.verified ? 'HR Compliance Desk' : undefined),
          notes: d.verifiedDate ? `Verified on ${d.verifiedDate}` : 'Pending HR verification',
        });
      }
    });

    return docs;
  }, [employee.employeeCode, empDocs, vaultDocuments]);

  const { assetAssignmentHistory } = useHRMS();

  const corporateAssets: AssetRecord[] = useMemo(() => empAssets, [empAssets]);

  const returnedAssetHistory = useMemo(
    () =>
      assetAssignmentHistory.filter(
        (h) => h.employeeId === employee.id && Boolean(h.returnDate)
      ),
    [assetAssignmentHistory, employee.id]
  );

  const verifiedCount = mergedDocuments.filter((d) => d.verificationStatus === 'Verified').length;
  const pendingCount = mergedDocuments.filter((d) => d.verificationStatus === 'Pending').length;
  const flaggedCount = mergedDocuments.filter(
    (d) => d.verificationStatus === 'Expired' || d.verificationStatus === 'Rejected'
  ).length;

  const getDocStatusBadge = (status: UnifiedDossierDocument['verificationStatus']) => {
    switch (status) {
      case 'Verified':
        return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
      case 'Pending':
        return 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border-amber-200 dark:border-amber-800';
      case 'Expired':
      case 'Rejected':
        return 'bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300 border-rose-200 dark:border-rose-800';
    }
  };

  const handleDownloadDoc = (doc: UnifiedDossierDocument) => {
    triggerTextDownload(
      `${doc.category.replace(/[^a-zA-Z0-9]+/g, '_')}_${employee.employeeCode}.txt`,
      [
        `ZKC INDIA ENTERPRISE HRMS — DOCUMENT VAULT RECORD`,
        `===================================================`,
        `Employee Name       : ${employee.fullName} (${employee.employeeCode})`,
        `Document Name       : ${doc.name}`,
        `Category            : ${doc.category}`,
        `Reference / ID No.  : ${doc.referenceNumber}`,
        `Uploaded Date       : ${doc.uploadedDate}`,
        `Expiry Date         : ${doc.expiryDate || 'Not Applicable'}`,
        `Verification Status : ${doc.verificationStatus}`,
        `Verified By         : ${doc.verifiedBy || 'Pending HR Verification'}`,
        `Notes               : ${doc.notes || 'Official HR archive record'}`,
      ].join('\n')
    );
    showToast('success', `Downloaded ${doc.category} summary.`, 'Document Exported');
  };

  return (
    <div className="space-y-6 text-xs">
      {/* Document Vault KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Total Vault Documents</div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white mt-1 tabular-nums">
            {mergedDocuments.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Statutory KYC & HR Letters</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Verified Records</div>
          <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {verifiedCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">HR Compliance Approved</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Pending / Flagged</div>
          <div className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
            {pendingCount + flaggedCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {pendingCount} pending · {flaggedCount} expired/rejected
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Corporate Assets</div>
          <div className="text-2xl font-bold font-mono text-blue-600 dark:text-blue-400 mt-1 tabular-nums">
            {corporateAssets.length}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">IT Hardware & Access Badges</div>
        </div>
      </div>

      {/* Employee Documents Vault Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-emerald-500" />
              Employee Documents Vault
            </h3>
            <p className="text-xs text-slate-500">
              KYC identity proofs, educational credentials, offer & appointment letters, bank, PF/UAN, and compliance records.
            </p>
          </div>
          <span className="text-[11px] font-mono text-slate-500">{mergedDocuments.length} Files Archived</span>
        </div>

        {mergedDocuments.length === 0 ? (
          <div className="py-6 text-center text-slate-500 dark:text-slate-400">
            No records available yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="pb-2.5 font-semibold">Document Name</th>
                  <th className="pb-2.5 font-semibold">Category</th>
                  <th className="pb-2.5 font-semibold">Reference #</th>
                  <th className="pb-2.5 font-semibold">Uploaded</th>
                  <th className="pb-2.5 font-semibold">Expiry Date</th>
                  <th className="pb-2.5 font-semibold">Verification Status</th>
                  <th className="pb-2.5 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {mergedDocuments.map((doc) => (
                  <tr key={doc.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 font-semibold text-slate-900 dark:text-white">{doc.name}</td>
                    <td className="py-3 text-slate-600 dark:text-slate-300">{doc.category}</td>
                    <td className="py-3 font-mono text-[11px] text-slate-500 tabular-nums">{doc.referenceNumber}</td>
                    <td className="py-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">{doc.uploadedDate}</td>
                    <td className="py-3 font-mono tabular-nums text-slate-500">{doc.expiryDate || '—'}</td>
                    <td className="py-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${getDocStatusBadge(doc.verificationStatus)}`}>
                        {doc.verificationStatus}
                      </span>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => setViewingDoc(doc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200"
                        >
                          <Eye className="w-3 h-3" />
                          View
                        </button>
                        <button
                          onClick={() => handleDownloadDoc(doc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                        >
                          <Download className="w-3 h-3" />
                          Download
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Assigned Corporate Assets */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Laptop className="w-4 h-4 text-emerald-500" />
            Assigned Corporate & IT Assets ({corporateAssets.length})
          </h3>
          <span className="text-[11px] font-mono text-slate-500">Asset Custody Register</span>
        </div>

        {corporateAssets.length === 0 ? (
          <div className="py-6 text-center text-slate-500 dark:text-slate-400">
            No records available yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {corporateAssets.map((ast) => (
              <div
                key={ast.id}
                className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="font-mono text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                    {ast.assetTag} · {ast.category}
                  </div>
                  <div className="font-bold text-slate-900 dark:text-white">{ast.name}</div>
                  <div className="font-mono text-[11px] text-slate-500">
                    Model: {ast.modelNo} · S/N: {ast.serialNo}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Issued: {ast.assignedDate || '—'} · Condition: {ast.condition || 'Good'}
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 shrink-0">
                  {ast.status}
                </span>
              </div>
            ))}
          </div>
        )}

        {returnedAssetHistory.length > 0 && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Returned Asset History ({returnedAssetHistory.length})
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {returnedAssetHistory.map((h) => (
                <div
                  key={h.id}
                  className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-800/30 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="font-bold text-slate-800 dark:text-slate-200">{h.assetName}</div>
                    <div className="text-[11px] font-mono text-slate-500">
                      Assigned: {h.assignedDate} · Returned: {h.returnDate}
                    </div>
                    {h.remarks && <div className="text-[10px] text-slate-400">{h.remarks}</div>}
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 shrink-0">
                    Returned
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Assets & Provisioning (Probation & Onboarding Register + Timeline) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Package className="w-4 h-4 text-emerald-500" />
            Assets & Provisioning ({provisionedAssets.length})
          </h3>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="px-2 py-0.5 rounded font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700">
              Assigned Branch: {provSummary.assignedBranchName || getBranchNameById(employee.branch, employee.branchName)}
            </span>
            <span className="px-2 py-0.5 rounded font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              {empProvisioning?.provisioningStatus === 'Provisioned'
                ? `Completed · 100%${empProvisioning.provisionedAt ? ` (${empProvisioning.provisionedAt})` : ''}`
                : `${provSummary.status} · ${provSummary.progressPct}%`}
            </span>
          </div>
        </div>

        {provisionedAssets.length === 0 ? (
          <div className="text-xs text-slate-500 py-2">
            No probation/onboarding provisioned assets recorded yet for {employee.fullName} ({employee.id}).
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {provisionedAssets.map((item) => {
              const needsAck =
                (item.status === 'Issued' || item.status === 'Active') &&
                !item.acknowledgement?.confirmed;
              return (
                <div
                  key={item.id}
                  className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 flex flex-col justify-between gap-2.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="font-mono text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                        {item.assetType}
                        {item.assetCode ? ` · ${item.assetCode}` : ''}
                      </div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {item.assetName}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        Ref/S/N:{' '}
                        {item.assetType === 'SIM Card'
                          ? maskSensitiveIdentifier(item.serialNumber, canViewSensitive)
                          : item.serialNumber || '—'}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Provisioned: {item.assignedDate} · Condition: {item.condition}
                        {item.assignedBranchName ? ` · Branch: ${item.assignedBranchName}` : ''}
                        {item.returnDetails
                          ? ` · ${item.returnDetails.returnOutcome}: ${item.returnDetails.returnedAt}`
                          : ''}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 shrink-0">
                      {item.status}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/70 flex items-center justify-between gap-2">
                    {item.acknowledgement?.confirmed ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Acknowledged ({item.acknowledgement.acknowledgedAt.split('T')[0]})
                      </span>
                    ) : needsAck ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                        <Clock className="w-3.5 h-3.5" />
                        Pending Employee Acknowledgement
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400">Issued by {item.issuedBy}</span>
                    )}

                    {isOwningEmployee && needsAck && (
                      <button
                        type="button"
                        onClick={() => setAckTarget(item)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px]"
                      >
                        Acknowledge Receipt
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Provisioning Activity Timeline */}
        {provAuditLog.length > 0 && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 text-emerald-500" />
              Provisioning Activity Timeline
            </div>
            <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
              {provAuditLog.slice(0, 8).map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800"
                >
                  <div>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {log.action}
                    </span>
                    <span className="text-slate-500"> · {log.performedBy}</span>
                    {log.remarks && (
                      <span className="text-slate-500 dark:text-slate-400"> — {log.remarks}</span>
                    )}
                  </div>
                  <span className="font-mono text-[10px] text-slate-400 shrink-0">
                    {log.timestamp.replace('T', ' ').slice(0, 16)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {isOwningEmployee && (
        <EmployeeAcknowledgementModal
          isOpen={Boolean(ackTarget)}
          employee={employee}
          allocation={ackTarget}
          onClose={() => setAckTarget(null)}
        />
      )}

      {/* Document Viewer Modal */}
      {viewingDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">{viewingDoc.category}</h4>
              </div>
              <button
                onClick={() => setViewingDoc(null)}
                className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {viewingDoc.previewUrl && (
              <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 max-h-48 flex items-center justify-center">
                <img
                  src={viewingDoc.previewUrl}
                  alt={viewingDoc.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-48 object-cover"
                />
              </div>
            )}

            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-400">File Name:</span>
                <span className="font-semibold text-slate-900 dark:text-white">{viewingDoc.name}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-400">Reference / Document #:</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">{viewingDoc.referenceNumber}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-400">Uploaded Date:</span>
                <span className="font-mono text-slate-700 dark:text-slate-300">{viewingDoc.uploadedDate}</span>
              </div>
              {viewingDoc.expiryDate && (
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-slate-400">Expiry Date:</span>
                  <span className="font-mono text-slate-700 dark:text-slate-300">{viewingDoc.expiryDate}</span>
                </div>
              )}
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-400">Verification Status:</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${getDocStatusBadge(viewingDoc.verificationStatus)}`}>
                  {viewingDoc.verificationStatus}
                </span>
              </div>
              {viewingDoc.verifiedBy && (
                <div className="flex justify-between py-1">
                  <span className="text-slate-400">Verified By:</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{viewingDoc.verifiedBy}</span>
                </div>
              )}
              {viewingDoc.notes && (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300">
                  {viewingDoc.notes}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => handleDownloadDoc(viewingDoc)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
              >
                <Download className="w-3.5 h-3.5" />
                Download Copy
              </button>
              <button
                onClick={() => setViewingDoc(null)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
