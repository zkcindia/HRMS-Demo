import React, { useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import {
  Employee,
  SalaryRevisionStatus,
  SalaryRevisionType,
} from '../../types/hrms';
import {
  buildCompensationBreakdownFromAnnualCtc,
  buildCompensationSnapshotFromEmployee,
  calculateMonthlyTds,
  calculateSalaryStructureFromMonthlyGross,
  calculateStatutoryContributions,
  MISSING_SALARY_STRUCTURE_WARNING,
  resolveEffectiveCompensationForDate,
  SUPPORTED_REVISION_TYPES,
  validateSalaryStructure,
} from '../../utils/payrollEngine';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  IndianRupee,
  Plus,
  Sliders,
  Sparkles,
  TrendingUp,
  X,
  XCircle,
} from 'lucide-react';

interface EmployeeCompensationSectionProps {
  employee: Employee;
}

export const EmployeeCompensationSection: React.FC<EmployeeCompensationSectionProps> = ({
  employee,
}) => {
  const {
    salaryRevisions,
    companySalaryPolicy,
    statutoryPayrollConfig,
    saveEmployeeSalaryStructure,
    addSalaryRevision,
    updateSalaryRevisionStatus,
    showToast,
  } = useHRMS();
  const { can, effectiveRole, currentEmployee } = useRbac();

  // Strictly enforce centralized RBAC for compensation & salary revisions
  const canCreateRevision =
    can('employees', 'edit') ||
    can('payroll', 'edit') ||
    can('payroll', 'manage');
  const canApproveRevision =
    can('payroll', 'approve') ||
    can('payroll', 'manage');

  const actorLabel = currentEmployee?.fullName || effectiveRole;
  const todayIso = new Date().toISOString().split('T')[0];

  const empRevisions = useMemo(
    () =>
      salaryRevisions
        .filter((r) => r.employeeId === employee.id)
        .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom)),
    [salaryRevisions, employee.id]
  );

  // Current active compensation as of today
  const currentActive = useMemo(
    () => resolveEffectiveCompensationForDate(employee, salaryRevisions, todayIso),
    [employee, salaryRevisions, todayIso]
  );
  const activeSnap = currentActive.snapshot;
  const structureValidation = useMemo(() => validateSalaryStructure(activeSnap), [activeSnap]);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'configure' | 'revision'>('revision');
  const [revisionType, setRevisionType] = useState<SalaryRevisionType>('Increment');
  const [newDesignation, setNewDesignation] = useState(activeSnap.designation || employee.designation);
  const [newAnnualCtc, setNewAnnualCtc] = useState<string>(String(activeSnap.annualCtc));
  const [newMonthlyGrossInput, setNewMonthlyGrossInput] = useState<string>(
    String(activeSnap.grossSalary || Math.round(activeSnap.annualCtc / 12))
  );
  const [basicSalary, setBasicSalary] = useState<string>(String(activeSnap.basicSalary));
  const [hra, setHra] = useState<string>(String(activeSnap.hra));
  const [conveyanceAllowance, setConveyanceAllowance] = useState<string>(
    String(activeSnap.conveyanceAllowance)
  );
  const [medicalAllowance, setMedicalAllowance] = useState<string>(
    String(activeSnap.medicalAllowance || 0)
  );
  const [otherComponents, setOtherComponents] = useState<string>(
    String(activeSnap.otherComponents || 0)
  );
  const [manualSpecialMode, setManualSpecialMode] = useState(false);
  const [manualSpecialAllowance, setManualSpecialAllowance] = useState<string>(
    String(activeSnap.specialAllowance || 0)
  );
  const [effectiveFrom, setEffectiveFrom] = useState<string>(todayIso);
  const [reason, setReason] = useState<string>('');
  const [remarks, setRemarks] = useState<string>('');
  const [initialStatus, setInitialStatus] = useState<SalaryRevisionStatus>('Pending Approval');
  const [isSaving, setIsSaving] = useState(false);

  const applyPolicyAutoBreakdown = (targetMonthlyGross: number, targetAnnualCtc?: number) => {
    const auto = calculateSalaryStructureFromMonthlyGross(
      targetMonthlyGross,
      companySalaryPolicy,
      newDesignation
    );
    setNewMonthlyGrossInput(String(auto.grossSalary));
    setNewAnnualCtc(String(targetAnnualCtc && targetAnnualCtc > 0 ? targetAnnualCtc : auto.annualCtc));
    setBasicSalary(String(auto.basicSalary));
    setHra(String(auto.hra));
    setConveyanceAllowance(String(auto.conveyanceAllowance));
    setMedicalAllowance(String(auto.medicalAllowance));
    setOtherComponents(String(auto.otherComponents));
    setManualSpecialAllowance(String(auto.specialAllowance));
    setManualSpecialMode(false);
  };

  const openNewRevisionModal = (
    defaultType: SalaryRevisionType = 'Increment',
    mode: 'configure' | 'revision' = 'revision'
  ) => {
    const base = buildCompensationSnapshotFromEmployee(employee);
    setModalMode(mode);
    setRevisionType(defaultType);
    setNewDesignation(activeSnap.designation || employee.designation);
    const seedGross = activeSnap.grossSalary || base.grossSalary || Math.round((activeSnap.annualCtc || base.annualCtc) / 12);
    if (mode === 'configure' && structureValidation.isUnconfigured && seedGross > 0) {
      applyPolicyAutoBreakdown(seedGross, activeSnap.annualCtc || base.annualCtc);
    } else {
      setNewAnnualCtc(String(activeSnap.annualCtc || base.annualCtc));
      setNewMonthlyGrossInput(String(seedGross));
      setBasicSalary(String(activeSnap.basicSalary));
      setHra(String(activeSnap.hra));
      setConveyanceAllowance(String(activeSnap.conveyanceAllowance));
      setMedicalAllowance(String(activeSnap.medicalAllowance || 0));
      setOtherComponents(String(activeSnap.otherComponents || 0));
      setManualSpecialAllowance(String(activeSnap.specialAllowance || 0));
      setManualSpecialMode(false);
    }
    setEffectiveFrom(todayIso);
    setReason(
      mode === 'configure'
        ? structureValidation.isUnconfigured
          ? 'Configured proper salary structure components per company salary policy'
          : 'Updated employee salary structure components in Employee 360'
        : ''
    );
    setRemarks('');
    setInitialStatus(mode === 'configure' ? 'Effective' : 'Pending Approval');
    setIsModalOpen(true);
  };

  const handleAnnualCtcChange = (val: string) => {
    setNewAnnualCtc(val);
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) {
      const auto = buildCompensationBreakdownFromAnnualCtc(
        num,
        newDesignation,
        undefined,
        companySalaryPolicy
      );
      setNewMonthlyGrossInput(String(auto.grossSalary));
      setBasicSalary(String(auto.basicSalary));
      setHra(String(auto.hra));
      setConveyanceAllowance(String(auto.conveyanceAllowance));
      setMedicalAllowance(String(auto.medicalAllowance));
      setOtherComponents(String(auto.otherComponents));
      setManualSpecialAllowance(String(auto.specialAllowance));
      setManualSpecialMode(false);
    }
  };

  const handleMonthlyGrossChange = (val: string) => {
    setNewMonthlyGrossInput(val);
    const num = Number(val);
    if (Number.isFinite(num) && num > 0) {
      applyPolicyAutoBreakdown(num, Math.round(num * 12));
    }
  };

  const parsedMonthlyTarget = Math.max(0, Math.round(Number(newMonthlyGrossInput) || 0));
  const parsedAnnualCtc = Math.max(
    0,
    Math.round(Number(newAnnualCtc) || parsedMonthlyTarget * 12)
  );
  const parsedBasic = Math.max(0, Math.round(Number(basicSalary) || 0));
  const parsedHra = Math.max(0, Math.round(Number(hra) || 0));
  const parsedConv = Math.max(0, Math.round(Number(conveyanceAllowance) || 0));
  const parsedMed = Math.max(0, Math.round(Number(medicalAllowance) || 0));
  const parsedOther = Math.max(0, Math.round(Number(otherComponents) || 0));
  const computedSpecial = manualSpecialMode
    ? Math.max(0, Math.round(Number(manualSpecialAllowance) || 0))
    : Math.max(
        0,
        parsedMonthlyTarget - parsedBasic - parsedHra - parsedConv - parsedMed - parsedOther
      );
  const computedGross =
    parsedBasic + parsedHra + parsedConv + parsedMed + computedSpecial + parsedOther;
  const parsedMonthlyCtc = computedGross;

  // Live Employee Deductions & Estimated Net Salary Preview
  const previewStat = calculateStatutoryContributions({
    basic: parsedBasic,
    grossEarnings: computedGross,
    pfApplicable: Boolean(employee.pfApplicable),
    pfContributionBasis: employee.pfContributionBasis,
    pfWage: employee.pfWage,
    employeePfRate: employee.employeePfRate,
    employerPfRate: employee.employerPfRate,
    epsApplicable: employee.epsApplicable,
    esiApplicable: Boolean(employee.esiApplicable),
    esiContributionBasis: employee.esiContributionBasis,
    esiWage: employee.esiWage,
    employeeEsiRate: employee.employeeEsiRate,
    employerEsiRate: employee.employerEsiRate,
    config: statutoryPayrollConfig,
  });
  const previewPt =
    employee.ptApplicable !== false && computedGross > statutoryPayrollConfig.ptThreshold
      ? statutoryPayrollConfig.ptAmount
      : 0;
  const previewTds =
    employee.tdsApplicable !== false
      ? calculateMonthlyTds(computedGross * 12, employee.taxRegime || 'New')
      : 0;
  const previewTotalDeductions =
    previewStat.pfEmployee + previewStat.esiEmployee + previewPt + previewTds;
  const previewNetSalary = Math.max(0, computedGross - previewTotalDeductions);

  const incrementAmount = parsedAnnualCtc - activeSnap.annualCtc;
  const incrementPct =
    activeSnap.annualCtc > 0
      ? Number(((incrementAmount / activeSnap.annualCtc) * 100).toFixed(2))
      : 0;

  const handleCreateRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreateRevision) return;
    if (parsedBasic <= 0 || computedGross <= 0) {
      showToast(
        'error',
        'Basic Salary and Monthly Gross Salary must be greater than ₹0. Do not assign all salary to a single allowance.',
        'Invalid Salary Structure'
      );
      return;
    }
    if (!effectiveFrom) {
      showToast('error', 'Effective From date is required.', 'Validation Error');
      return;
    }
    if (!reason.trim()) {
      showToast('error', 'Please enter a reason for this salary update.', 'Reason Required');
      return;
    }

    if (modalMode === 'configure' || initialStatus === 'Effective') {
      setIsSaving(true);
      const ok = await saveEmployeeSalaryStructure(employee.id, {
        annualCtc: parsedAnnualCtc > 0 ? parsedAnnualCtc : computedGross * 12,
        monthlyCtc: computedGross,
        monthlyGross: computedGross,
        basicSalary: parsedBasic,
        hra: parsedHra,
        conveyanceAllowance: parsedConv,
        medicalAllowance: parsedMed,
        specialAllowance: computedSpecial,
        otherAllowances: parsedOther,
        designation: newDesignation.trim() || employee.designation,
        effectiveFrom,
        revisionType: modalMode === 'configure' && structureValidation.isUnconfigured ? 'Salary Correction' : revisionType,
        reason: reason.trim(),
        remarks: remarks.trim() || 'Historical approved/locked payroll records preserved unchanged.',
      });
      setIsSaving(false);
      if (ok) {
        setIsModalOpen(false);
      }
      return;
    }

    // Use the latest effective structure prior to this effectiveFrom date as Previous Structure
    const prior = resolveEffectiveCompensationForDate(employee, salaryRevisions, effectiveFrom).snapshot;
    const nextStructure = {
      annualCtc: parsedAnnualCtc,
      monthlyCtc: parsedMonthlyCtc,
      basicSalary: parsedBasic,
      hra: parsedHra,
      conveyanceAllowance: parsedConv,
      medicalAllowance: parsedMed,
      specialAllowance: computedSpecial,
      otherComponents: parsedOther,
      grossSalary: computedGross,
      designation: newDesignation.trim() || prior.designation,
    };

    const delta = parsedAnnualCtc - prior.annualCtc;
    const pct = prior.annualCtc > 0 ? Number(((delta / prior.annualCtc) * 100).toFixed(2)) : 0;

    addSalaryRevision({
      employeeId: employee.id,
      employeeName: employee.fullName,
      employeeCode: employee.employeeCode,
      department: employee.department,
      branch: employee.branch,
      revisionType,
      previousDesignation: prior.designation,
      newDesignation: nextStructure.designation,
      previousCtc: prior.annualCtc,
      newCtc: parsedAnnualCtc,
      previousMonthlySalary: prior.grossSalary,
      newMonthlySalary: nextStructure.grossSalary,
      incrementAmount: delta,
      incrementPercentage: pct,
      effectiveFrom,
      reason: reason.trim(),
      remarks: remarks.trim(),
      approvedBy:
        initialStatus === 'Approved' ? actorLabel : undefined,
      approvalDate:
        initialStatus === 'Approved' ? todayIso : undefined,
      status: initialStatus,
      createdBy: actorLabel,
      previousStructure: prior,
      newStructure: nextStructure,
    });

    setIsModalOpen(false);
  };

  const statusBadgeClass = (status: SalaryRevisionStatus) => {
    switch (status) {
      case 'Effective':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800';
      case 'Approved':
        return 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800';
      case 'Pending Approval':
        return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800';
      case 'Rejected':
        return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800';
      default:
        return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
    }
  };

  return (
    <div
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-5"
      data-testid="compensation-salary-history-section"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Compensation &amp; Salary History
          </h3>
          <p className="text-xs text-slate-500">
            Active CTC structure, permanent salary revisions, promotions, and effective-dated payroll history (immutable audit).
          </p>
        </div>

        {canCreateRevision && (
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => openNewRevisionModal('Salary Revision', 'configure')}
              data-testid="configure-salary-structure-btn"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 text-xs font-semibold transition-colors"
            >
              <Sliders className="w-3.5 h-3.5" />
              Configure Salary Structure
            </button>
            <button
              type="button"
              onClick={() => openNewRevisionModal('Promotion', 'revision')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 hover:bg-blue-100 text-xs font-semibold transition-colors"
            >
              <Award className="w-3.5 h-3.5" />
              Record Promotion
            </button>
            <button
              type="button"
              onClick={() => openNewRevisionModal('Increment', 'revision')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              Salary Revision
            </button>
          </div>
        )}
      </div>

      {/* Warning banner when salary structure is unconfigured or misallocated */}
      {structureValidation.isUnconfigured && (
        <div
          className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          data-testid="unconfigured-salary-warning-banner"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="text-xs space-y-0.5">
              <div className="font-bold text-rose-800 dark:text-rose-200">
                {MISSING_SALARY_STRUCTURE_WARNING}
              </div>
              {structureValidation.isMisallocated && (
                <div className="text-[11px] text-rose-700 dark:text-rose-300">
                  Detected Basic Salary ₹0 with allowances assigned. Configure proper Basic, HRA, Conveyance, Medical, and Special Allowance components before payroll approval.
                </div>
              )}
            </div>
          </div>
          {canCreateRevision && (
            <button
              type="button"
              onClick={() => openNewRevisionModal('Salary Correction', 'configure')}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold shrink-0 transition-colors"
            >
              Fix &amp; Configure Now
            </button>
          )}
        </div>
      )}

      {/* Current Active Compensation Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Current Active Compensation ({activeSnap.designation})
          </span>
          {currentActive.appliedRevision && (
            <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
              Active Revision: {currentActive.appliedRevision.id} (Effective {currentActive.appliedRevision.effectiveFrom})
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs font-mono">
          <div className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
            <span className="text-[10px] font-sans text-emerald-700 dark:text-emerald-400 block mb-0.5">
              Annual CTC
            </span>
            <strong className="text-sm text-emerald-700 dark:text-emerald-300">
              ₹{activeSnap.annualCtc.toLocaleString('en-IN')}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] font-sans text-slate-400 block mb-0.5">Monthly CTC</span>
            <strong className="text-sm text-slate-900 dark:text-white">
              ₹{activeSnap.monthlyCtc.toLocaleString('en-IN')}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] font-sans text-slate-400 block mb-0.5">Basic Salary</span>
            <strong className="text-slate-900 dark:text-white">
              ₹{activeSnap.basicSalary.toLocaleString('en-IN')}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] font-sans text-slate-400 block mb-0.5">HRA</span>
            <strong className="text-slate-900 dark:text-white">
              ₹{activeSnap.hra.toLocaleString('en-IN')}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] font-sans text-slate-400 block mb-0.5">Gross Salary (Monthly)</span>
            <strong className="text-sm text-blue-600 dark:text-blue-400">
              ₹{activeSnap.grossSalary.toLocaleString('en-IN')}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] font-sans text-slate-400 block mb-0.5">Conveyance Allowance</span>
            <strong className="text-slate-900 dark:text-white">
              ₹{activeSnap.conveyanceAllowance.toLocaleString('en-IN')}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] font-sans text-slate-400 block mb-0.5">Medical Allowance</span>
            <strong className="text-slate-900 dark:text-white">
              ₹{activeSnap.medicalAllowance.toLocaleString('en-IN')}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] font-sans text-slate-400 block mb-0.5">Special Allowance</span>
            <strong className="text-slate-900 dark:text-white">
              ₹{activeSnap.specialAllowance.toLocaleString('en-IN')}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] font-sans text-slate-400 block mb-0.5">Other Components</span>
            <strong className="text-slate-900 dark:text-white">
              ₹{activeSnap.otherComponents.toLocaleString('en-IN')}
            </strong>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700">
            <span className="text-[10px] font-sans text-slate-400 block mb-0.5">Tax Regime / Statutory</span>
            <strong className="font-sans text-slate-900 dark:text-white">
              {employee.taxRegime || 'New'} · {employee.pfApplicable === true ? 'PF' : 'No PF'}
              {employee.ptApplicable !== false ? ' · PT' : ''}
            </strong>
          </div>
        </div>
      </div>

      {/* Immutable Salary Revision History */}
      <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Salary Revision &amp; Promotion History ({empRevisions.length})
          </h4>
          <span className="text-[11px] text-slate-400">
            Historical salary revisions are never overwritten; Payroll uses effective-from dates automatically.
          </span>
        </div>

        {empRevisions.length === 0 ? (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
            No salary revisions or promotions recorded yet for {employee.fullName} ({employee.id}). Current baseline Annual CTC: ₹{activeSnap.annualCtc.toLocaleString('en-IN')}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="pb-2.5 font-semibold">Revision / Type</th>
                  <th className="pb-2.5 font-semibold">Designation Change</th>
                  <th className="pb-2.5 font-semibold">Annual CTC</th>
                  <th className="pb-2.5 font-semibold">Monthly Gross</th>
                  <th className="pb-2.5 font-semibold">Increment</th>
                  <th className="pb-2.5 font-semibold">Effective From</th>
                  <th className="pb-2.5 font-semibold">Status &amp; Approval</th>
                  {canApproveRevision && <th className="pb-2.5 font-semibold text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {empRevisions.map((rev) => (
                  <tr key={rev.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 pr-3">
                      <div className="font-bold text-slate-900 dark:text-white">{rev.revisionType}</div>
                      <div className="text-[10px] font-mono text-slate-400">{rev.id}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{rev.reason}</div>
                    </td>
                    <td className="py-3 pr-3">
                      {rev.previousDesignation !== rev.newDesignation ? (
                        <div className="text-[11px]">
                          <span className="text-slate-400 line-through block">{rev.previousDesignation}</span>
                          <strong className="text-slate-900 dark:text-white">{rev.newDesignation}</strong>
                        </div>
                      ) : (
                        <span className="text-slate-600 dark:text-slate-300">{rev.newDesignation}</span>
                      )}
                    </td>
                    <td className="py-3 pr-3 font-mono tabular-nums">
                      <div className="text-[10px] text-slate-400">
                        Old: ₹{rev.previousCtc.toLocaleString('en-IN')}
                      </div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        New: ₹{rev.newCtc.toLocaleString('en-IN')}
                      </div>
                    </td>
                    <td className="py-3 pr-3 font-mono tabular-nums">
                      <div className="text-[10px] text-slate-400">
                        Old: ₹{rev.previousMonthlySalary.toLocaleString('en-IN')}
                      </div>
                      <div className="font-bold text-emerald-600 dark:text-emerald-400">
                        New: ₹{rev.newMonthlySalary.toLocaleString('en-IN')}
                      </div>
                    </td>
                    <td className="py-3 pr-3 font-mono tabular-nums">
                      <span
                        className={`font-bold ${
                          rev.incrementAmount >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {rev.incrementAmount >= 0 ? '+' : ''}₹{rev.incrementAmount.toLocaleString('en-IN')}
                      </span>
                      <div className="text-[10px] text-slate-500">
                        ({rev.incrementPercentage >= 0 ? '+' : ''}
                        {rev.incrementPercentage}%)
                      </div>
                    </td>
                    <td className="py-3 pr-3 font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                      {rev.effectiveFrom}
                    </td>
                    <td className="py-3 pr-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${statusBadgeClass(
                          rev.status
                        )}`}
                      >
                        {rev.status}
                      </span>
                      {rev.approvedBy && (
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          By {rev.approvedBy} ({rev.approvalDate})
                        </div>
                      )}
                    </td>
                    {canApproveRevision && (
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          {(rev.status === 'Draft' || rev.status === 'Pending Approval') && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  updateSalaryRevisionStatus(rev.id, 'Approved', actorLabel)
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-semibold"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateSalaryRevisionStatus(rev.id, 'Rejected', actorLabel)
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950 text-[11px] font-semibold"
                              >
                                <XCircle className="w-3 h-3" />
                                Reject
                              </button>
                            </>
                          )}
                          {rev.status === 'Approved' && (
                            <button
                              type="button"
                              onClick={() =>
                                updateSalaryRevisionStatus(rev.id, 'Effective', actorLabel)
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 text-[11px] font-semibold"
                              title="Mark as Effective immediately"
                            >
                              <Clock className="w-3 h-3" />
                              Mark Effective
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Salary Revision / Promotion Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[92vh] shadow-2xl flex flex-col overflow-hidden text-xs">
            <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <div className="flex items-center gap-2">
                <IndianRupee className="w-4 h-4 text-emerald-600" />
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                  New Salary Revision — {employee.fullName} ({employee.id})
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateRevision} className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Revision Type *
                  </label>
                  <select
                    value={revisionType}
                    onChange={(e) => setRevisionType(e.target.value as SalaryRevisionType)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {SUPPORTED_REVISION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Effective From *
                  </label>
                  <input
                    type="date"
                    required
                    value={effectiveFrom}
                    onChange={(e) => setEffectiveFrom(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Previous Designation
                  </label>
                  <input
                    type="text"
                    disabled
                    value={activeSnap.designation}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/50 text-slate-500"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    New Designation *
                  </label>
                  <input
                    type="text"
                    required
                    value={newDesignation}
                    onChange={(e) => setNewDesignation(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Annual CTC (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    data-testid="salary-annual-ctc-input"
                    value={newAnnualCtc}
                    onChange={(e) => handleAnnualCtcChange(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono font-bold"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-slate-700 dark:text-slate-300">
                      Monthly Gross Salary (₹) *
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        applyPolicyAutoBreakdown(
                          parsedMonthlyTarget > 0 ? parsedMonthlyTarget : Math.round(parsedAnnualCtc / 12)
                        )
                      }
                      className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      <Sparkles className="w-3 h-3" />
                      Auto-Calc Policy
                    </button>
                  </div>
                  <input
                    type="number"
                    min="0"
                    required
                    data-testid="salary-monthly-gross-input"
                    value={newMonthlyGrossInput}
                    onChange={(e) => handleMonthlyGrossChange(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-blue-300 dark:border-blue-700 bg-blue-50/40 dark:bg-blue-950/30 text-slate-900 dark:text-white font-mono font-bold"
                  />
                </div>
              </div>

              {/* Live Gross, Deductions & Net Salary Summary Banner */}
              <div className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono">
                <div>
                  <span className="text-[10px] font-sans text-slate-500 block">Monthly Gross</span>
                  <strong className="text-slate-900 dark:text-white" data-testid="salary-computed-gross">
                    ₹{computedGross.toLocaleString('en-IN')}
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] font-sans text-slate-500 block">Est. Deductions</span>
                  <strong className="text-rose-600 dark:text-rose-400">
                    -₹{previewTotalDeductions.toLocaleString('en-IN')}
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] font-sans text-slate-500 block">Est. Net Salary</span>
                  <strong className="text-emerald-700 dark:text-emerald-300">
                    ₹{previewNetSalary.toLocaleString('en-IN')}
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] font-sans text-slate-500 block">CTC Change</span>
                  <strong
                    className={
                      incrementAmount >= 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }
                  >
                    {incrementPct >= 0 ? '+' : ''}
                    {incrementPct}%
                  </strong>
                </div>
              </div>

              {/* Component Breakdown (6 Standard Earnings) */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono">
                <div>
                  <label className="block font-sans font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Basic Salary (₹) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    data-testid="salary-basic-input"
                    value={basicSalary}
                    onChange={(e) => setBasicSalary(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-sans font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    HRA (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    data-testid="salary-hra-input"
                    value={hra}
                    onChange={(e) => setHra(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-sans font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Conveyance (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    data-testid="salary-conveyance-input"
                    value={conveyanceAllowance}
                    onChange={(e) => setConveyanceAllowance(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-sans font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Medical Allowance (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    data-testid="salary-medical-input"
                    value={medicalAllowance}
                    onChange={(e) => setMedicalAllowance(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-sans font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Other Allowances (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    data-testid="salary-other-input"
                    value={otherComponents}
                    onChange={(e) => setOtherComponents(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-sans font-semibold text-slate-600 dark:text-slate-300">
                      Special Allowance (₹)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        if (!manualSpecialMode) {
                          setManualSpecialAllowance(String(computedSpecial));
                        }
                        setManualSpecialMode((m) => !m);
                      }}
                      className="font-sans text-[10px] text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      {manualSpecialMode ? 'Auto-Balance' : 'Manual'}
                    </button>
                  </div>
                  {manualSpecialMode ? (
                    <input
                      type="number"
                      min="0"
                      data-testid="salary-special-input"
                      value={manualSpecialAllowance}
                      onChange={(e) => setManualSpecialAllowance(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  ) : (
                    <div
                      data-testid="salary-special-computed"
                      className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800/50 text-slate-700 dark:text-slate-200 font-bold"
                    >
                      ₹{computedSpecial.toLocaleString('en-IN')}
                    </div>
                  )}
                </div>
              </div>

              <div className="text-[11px] text-slate-500 flex flex-wrap gap-x-4 gap-y-1 font-mono bg-slate-50 dark:bg-slate-800/40 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700">
                <span>PF ({employee.pfApplicable ? 'Enabled' : 'Not Applicable'}): ₹{previewStat.pfEmployee.toLocaleString('en-IN')}</span>
                <span>ESI ({employee.esiApplicable ? 'Enabled' : 'N/A'}): ₹{previewStat.esiEmployee.toLocaleString('en-IN')}</span>
                <span>PT: ₹{previewPt.toLocaleString('en-IN')}</span>
                <span>Est. TDS: ₹{previewTds.toLocaleString('en-IN')}</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Reason *
                  </label>
                  <input
                    type="text"
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="e.g. Annual performance promotion to Lead Specialist"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Initial Status
                  </label>
                  <select
                    value={initialStatus}
                    onChange={(e) => setInitialStatus(e.target.value as SalaryRevisionStatus)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Draft">Draft</option>
                    <option value="Pending Approval">Pending Approval</option>
                    {canApproveRevision && <option value="Approved">Approved</option>}
                    {canApproveRevision && <option value="Effective">Effective</option>}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Remarks
                </label>
                <textarea
                  rows={2}
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Optional HR / Management remarks..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving || parsedBasic <= 0 || computedGross <= 0}
                  data-testid="save-salary-structure-submit-btn"
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold disabled:opacity-50"
                >
                  {isSaving
                    ? 'Saving...'
                    : modalMode === 'configure'
                    ? 'Save Salary Structure'
                    : 'Save Revision Record'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
