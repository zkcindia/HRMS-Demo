import React, { useState, useEffect } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import { CompanySalaryPolicy, PfContributionBasis } from '../../types/hrms';
import { calculateSalaryStructureFromMonthlyGross } from '../../utils/payrollEngine';
import { ZkcLogo } from '../common/ZkcLogo';
import { Settings, Building2, RotateCcw, ShieldCheck, Check, Edit2, IndianRupee } from 'lucide-react';

export const SystemSettingsModule: React.FC = () => {
  const {
    defaultRatePerKm,
    setDefaultRatePerKm,
    statutoryPayrollConfig,
    updateStatutoryPayrollConfig,
    companySalaryPolicy,
    updateCompanySalaryPolicy,
    resetToDemoData,
    setActiveModule,
    branches,
  } = useHRMS();
  const activeBranches = branches.filter((b) => b.status === 'Active');
  const archivedBranchCount = branches.filter((b) => b.status === 'Inactive').length;
  const { can, effectiveRole } = useRbac();

  const canViewSettings = can('settings', 'view');
  const canEditSettings = can('settings', 'edit') || can('settings', 'manage');
  const canManageSettings = can('settings', 'manage');

  const [rateInput, setRateInput] = useState(defaultRatePerKm.toString());

  // Centralized Statutory PF Rule Form State
  const [pfActive, setPfActive] = useState(statutoryPayrollConfig.pfActive !== false);
  const [defaultPfApplicable, setDefaultPfApplicable] = useState(Boolean(statutoryPayrollConfig.defaultPfApplicable));
  const [defaultPfBasis, setDefaultPfBasis] = useState<PfContributionBasis>(
    statutoryPayrollConfig.defaultPfContributionBasis || 'Statutory Cap (₹15,000)'
  );
  const [pfWageCeilingEnabled, setPfWageCeilingEnabled] = useState(
    Boolean(statutoryPayrollConfig.pfWageCeilingEnabled)
  );
  const [pfWageCap, setPfWageCap] = useState(String(statutoryPayrollConfig.pfWageCap ?? 15000));
  const [employeePfRate, setEmployeePfRate] = useState(String(statutoryPayrollConfig.defaultEmployeePfRate ?? 12));
  const [employerPfRate, setEmployerPfRate] = useState(String(statutoryPayrollConfig.defaultEmployerPfRate ?? 12));
  const [defaultEpsApplicable, setDefaultEpsApplicable] = useState(
    statutoryPayrollConfig.defaultEpsApplicable !== false
  );
  const [epsRate, setEpsRate] = useState(String(statutoryPayrollConfig.epsRate ?? 8.33));
  const [pfEffectiveDate, setPfEffectiveDate] = useState(
    statutoryPayrollConfig.pfEffectiveDate || '2025-04-01'
  );
  const [pfEstablishmentCode, setPfEstablishmentCode] = useState(
    statutoryPayrollConfig.pfEstablishmentCode || 'KN/BLR/0084521'
  );

  useEffect(() => {
    setPfActive(statutoryPayrollConfig.pfActive !== false);
    setDefaultPfApplicable(Boolean(statutoryPayrollConfig.defaultPfApplicable));
    setDefaultPfBasis(statutoryPayrollConfig.defaultPfContributionBasis || 'Statutory Cap (₹15,000)');
    setPfWageCeilingEnabled(Boolean(statutoryPayrollConfig.pfWageCeilingEnabled));
    setPfWageCap(String(statutoryPayrollConfig.pfWageCap ?? 15000));
    setEmployeePfRate(String(statutoryPayrollConfig.defaultEmployeePfRate ?? 12));
    setEmployerPfRate(String(statutoryPayrollConfig.defaultEmployerPfRate ?? 12));
    setDefaultEpsApplicable(statutoryPayrollConfig.defaultEpsApplicable !== false);
    setEpsRate(String(statutoryPayrollConfig.epsRate ?? 8.33));
    setPfEffectiveDate(statutoryPayrollConfig.pfEffectiveDate || '2025-04-01');
    setPfEstablishmentCode(statutoryPayrollConfig.pfEstablishmentCode || 'KN/BLR/0084521');
  }, [statutoryPayrollConfig]);

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditSettings) return;
    const rate = Number(rateInput);
    if (!isNaN(rate) && rate > 0) {
      setDefaultRatePerKm(rate);
    }
  };

  const handleSaveStatutoryPfConfig = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditSettings) return;
    const parsedEmpRate = Math.max(0, Number(employeePfRate) || 0);
    const parsedErRate = Math.max(0, Number(employerPfRate) || 0);
    const parsedEpsRate = Math.max(0, Math.min(parsedErRate, Number(epsRate) || 0));
    const parsedCap = Math.max(0, Number(pfWageCap) || 0);

    updateStatutoryPayrollConfig({
      pfActive,
      defaultPfApplicable,
      defaultPfContributionBasis: defaultPfBasis,
      pfWageCeilingEnabled,
      pfWageCap: parsedCap,
      defaultEmployeePfRate: parsedEmpRate,
      defaultEmployerPfRate: parsedErRate,
      defaultEpsApplicable,
      epsRate: parsedEpsRate,
      pfEffectiveDate: pfEffectiveDate || '2025-04-01',
      pfEstablishmentCode: pfEstablishmentCode.trim() || 'KN/BLR/0084521',
    });
  };

  // Configurable Company Salary Structure Policy State (SQLite-persisted via /api/v1/salary-policy)
  const [policyForm, setPolicyForm] = useState<CompanySalaryPolicy>(companySalaryPolicy);
  const [savingPolicy, setSavingPolicy] = useState(false);

  useEffect(() => {
    setPolicyForm(companySalaryPolicy);
  }, [companySalaryPolicy]);

  const sampleBreakdown30k = calculateSalaryStructureFromMonthlyGross(30000, policyForm);

  const handleSaveSalaryPolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditSettings) return;
    setSavingPolicy(true);
    await updateCompanySalaryPolicy({
      basicMode: policyForm.basicMode,
      basicValue: Math.max(0, Number(policyForm.basicValue) || 0),
      hraMode: policyForm.hraMode,
      hraValue: Math.max(0, Number(policyForm.hraValue) || 0),
      conveyanceMode: policyForm.conveyanceMode,
      conveyanceValue: Math.max(0, Number(policyForm.conveyanceValue) || 0),
      medicalMode: policyForm.medicalMode,
      medicalValue: Math.max(0, Number(policyForm.medicalValue) || 0),
      otherAllowancesMode: policyForm.otherAllowancesMode,
      otherAllowancesValue: Math.max(0, Number(policyForm.otherAllowancesValue) || 0),
      specialAllowanceMode: policyForm.specialAllowanceMode,
      specialAllowanceValue: Math.max(0, Number(policyForm.specialAllowanceValue) || 0),
    });
    setSavingPolicy(false);
  };

  const computedEmployerEpfShare = Math.max(
    0,
    Number(((Number(employerPfRate) || 0) - (defaultEpsApplicable ? Number(epsRate) || 0 : 0)).toFixed(2))
  );

  if (!canViewSettings) {
    return (
      <AccessDeniedView
        attemptedPath="/settings"
        userRoleLabel={effectiveRole.replace(/_/g, ' ')}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-mono tracking-widest text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
              ENTERPRISE CONFIGURATION
            </span>
            <span className="text-xs text-slate-400">· Corporate Profile, Statutory PF Rules &amp; Branch Network</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Settings className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            System Settings & Administration
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Corporate CIN, GSTIN, statutory PF calculation rules, canonical branch registry, reimbursement rates, and master demo database reset
          </p>
        </div>

        {canManageSettings && (
          <button
            onClick={resetToDemoData}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950 text-rose-700 dark:text-rose-300 hover:bg-rose-100 text-xs font-semibold transition-colors self-start sm:self-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Demo Data
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
        {/* Company Registration Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4 text-xs font-mono">
          <div className="pb-3 border-b border-slate-100 dark:border-slate-800 font-sans flex items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Building2 className="w-4 h-4 text-emerald-500" />
                Corporate Statutory Registration
              </h3>
              <p className="text-xs text-slate-500">Ministry of Corporate Affairs (MCA) Registered Particulars</p>
            </div>
            <ZkcLogo size="sm" surface="light" />
          </div>

          <div className="space-y-2">
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="font-sans text-slate-500">Company Name:</span>
              <strong className="text-slate-900 dark:text-white font-sans">ZKC INDIA PRIVATE LIMITED</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="font-sans text-slate-500">Corporate Identity Number (CIN):</span>
              <strong className="text-slate-900 dark:text-white">U72900KA2018PTC112345</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="font-sans text-slate-500">Permanent Account Number (PAN):</span>
              <strong className="text-slate-900 dark:text-white">AABCZ1234F</strong>
            </div>
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
              <span className="font-sans text-slate-500">GSTIN Registration:</span>
              <strong className="text-slate-900 dark:text-white">29AABCZ1234F1Z5</strong>
            </div>
            <div className="flex justify-between py-1">
              <span className="font-sans text-slate-500">Registered Office:</span>
              <span className="font-sans text-slate-700 dark:text-slate-300 text-right">
                Plot 42, Lightcircle Jaidev Vihar, Bhubaneswar, Odisha - 751013
              </span>
            </div>
          </div>
        </div>

        {/* Global Operational Parameters Card */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4 text-xs">
          <div className="pb-3 border-b border-slate-100 dark:border-slate-800">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              Operational Reimbursement & Biometric Rules
            </h3>
            <p className="text-xs text-slate-500">Configurable rate rules and biometric verification thresholds</p>
          </div>

          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 uppercase mb-1">
                Travel Mileage Reimbursement Rate (INR / KM)
              </label>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-slate-500">₹</span>
                <input
                  type="number"
                  value={rateInput}
                  onChange={(e) => setRateInput(e.target.value)}
                  disabled={!canEditSettings}
                  className="w-24 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-mono font-bold text-slate-900 dark:text-white disabled:opacity-70"
                />
                {canEditSettings && (
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition-colors"
                  >
                    Update Rate
                  </button>
                )}
              </div>
              <span className="text-[10px] text-slate-400 mt-1 block">
                Applied automatically across client site visit odometer distance calculations
              </span>
            </div>

            <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2 font-mono">
              <div className="flex justify-between">
                <span className="font-sans text-slate-500">Biometric Facial Match Threshold:</span>
                <strong className="text-emerald-600">≥ 90.0%</strong>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-slate-500">Standard Working Shift Length:</span>
                <strong className="text-slate-800 dark:text-slate-200">8.5 Hours / Day</strong>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-slate-500">Statutory Notice Period:</span>
                <strong className="text-slate-800 dark:text-slate-200">90 Days</strong>
              </div>
            </div>
          </form>
        </div>
      </div>

      {/* Centralized Statutory PF Rule Configuration */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              Statutory PF Rule Configuration (Single Source of Truth)
            </h3>
            <p className="text-xs text-slate-500">
              Admin-configurable EPFO/PF parameters used across Employee Onboarding, Compensation (CTC), Employee Mapping &amp; Payroll Generation
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border self-start sm:self-auto ${
              pfActive
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700'
            }`}
          >
            {pfActive ? 'Rule Active' : 'Rule Inactive'} · Effective {pfEffectiveDate}
          </span>
        </div>

        <form onSubmit={handleSaveStatutoryPfConfig} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Statutory PF Rule Status
              </label>
              <select
                value={pfActive ? 'active' : 'inactive'}
                onChange={(e) => setPfActive(e.target.value === 'active')}
                disabled={!canEditSettings}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-semibold disabled:opacity-70"
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Default PF for New Employees
              </label>
              <select
                value={defaultPfApplicable ? 'yes' : 'no'}
                onChange={(e) => setDefaultPfApplicable(e.target.value === 'yes')}
                disabled={!canEditSettings}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-semibold disabled:opacity-70"
              >
                <option value="no">No (Optional — Default)</option>
                <option value="yes">Yes</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Default PF Wage / Base
              </label>
              <select
                value={defaultPfBasis}
                onChange={(e) => setDefaultPfBasis(e.target.value as PfContributionBasis)}
                disabled={!canEditSettings}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white disabled:opacity-70"
              >
                <option value="Statutory Cap (₹15,000)">Statutory Cap (Wage Ceiling)</option>
                <option value="Basic">Actual Basic Salary</option>
                <option value="Custom PF Wage">Custom PF Wage</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Effective Date
              </label>
              <input
                type="date"
                value={pfEffectiveDate}
                onChange={(e) => setPfEffectiveDate(e.target.value)}
                disabled={!canEditSettings}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono disabled:opacity-70"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Employee PF Rate (%)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={employeePfRate}
                onChange={(e) => setEmployeePfRate(e.target.value)}
                disabled={!canEditSettings}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono font-bold disabled:opacity-70"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Employer PF Rate (%)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={employerPfRate}
                onChange={(e) => setEmployerPfRate(e.target.value)}
                disabled={!canEditSettings}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono font-bold disabled:opacity-70"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Statutory Wage Ceiling (₹)
              </label>
              <input
                type="number"
                step="500"
                min="0"
                value={pfWageCap}
                onChange={(e) => setPfWageCap(e.target.value)}
                disabled={!canEditSettings}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono font-bold disabled:opacity-70"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Enforce Wage Ceiling on Basic?
              </label>
              <select
                value={pfWageCeilingEnabled ? 'yes' : 'no'}
                onChange={(e) => setPfWageCeilingEnabled(e.target.value === 'yes')}
                disabled={!canEditSettings}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white disabled:opacity-70"
              >
                <option value="yes">Yes (Cap at ₹{Number(pfWageCap || 0).toLocaleString('en-IN')})</option>
                <option value="no">No (Uncapped Basic)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Employer EPS Pension Split
              </label>
              <select
                value={defaultEpsApplicable ? 'yes' : 'no'}
                onChange={(e) => setDefaultEpsApplicable(e.target.value === 'yes')}
                disabled={!canEditSettings}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white disabled:opacity-70"
              >
                <option value="yes">Enabled (EPS + EPF Split)</option>
                <option value="no">Disabled (Full Employer EPF)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Employer EPS Rate (%)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={epsRate}
                onChange={(e) => setEpsRate(e.target.value)}
                disabled={!canEditSettings || !defaultEpsApplicable}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                PF Establishment Code
              </label>
              <input
                type="text"
                value={pfEstablishmentCode}
                onChange={(e) => setPfEstablishmentCode(e.target.value)}
                disabled={!canEditSettings}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono disabled:opacity-70"
              />
            </div>

            <div className="flex items-end">
              {canEditSettings ? (
                <button
                  type="submit"
                  className="w-full px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition-colors flex items-center justify-center gap-1.5"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  Save Statutory PF Rules
                </button>
              ) : (
                <div className="text-[11px] text-slate-400 pb-2">
                  Read-only (HR / Super Admin required to edit)
                </div>
              )}
            </div>
          </div>

          <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-[11px]">
            <span className="text-slate-600 dark:text-slate-400">
              Employer Split Preview:{' '}
              <strong className="font-mono text-slate-900 dark:text-white">
                {defaultEpsApplicable
                  ? `EPS ${Number(epsRate || 0)}% + EPF ${computedEmployerEpfShare}% = ${Number(employerPfRate || 0)}%`
                  : `EPF ${Number(employerPfRate || 0)}% (No EPS split)`}
              </strong>
            </span>
            <span className="text-slate-500">
              Applies only when an employee has <strong>PF Applicable = Yes</strong>. Employer PF never reduces employee Net Salary.
            </span>
          </div>
        </form>
      </div>

      {/* Configurable Company Salary Structure Policy */}
      <div
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-5 text-xs"
        data-testid="company-salary-policy-section"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <IndianRupee className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Company Salary Structure Policy (Auto-Calculation Rules)
            </h3>
            <p className="text-xs text-slate-500">
              Configure Basic, HRA, Conveyance, Medical, Special, and Other Allowance rules (% or fixed ₹). Drives auto-calculation in Employee 360 and new employee onboarding without hardcoded percentages.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full text-[10px] font-bold border bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800 self-start sm:self-auto">
            Database-Persisted Policy
          </span>
        </div>

        <form onSubmit={handleSaveSalaryPolicy} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Basic Salary Rule
              </label>
              <div className="flex gap-2">
                <select
                  value={policyForm.basicMode}
                  onChange={(e) =>
                    setPolicyForm((p) => ({
                      ...p,
                      basicMode: e.target.value as CompanySalaryPolicy['basicMode'],
                    }))
                  }
                  disabled={!canEditSettings}
                  className="flex-1 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white disabled:opacity-70"
                >
                  <option value="percentage_of_gross">% of Gross</option>
                  <option value="fixed">Fixed ₹</option>
                </select>
                <input
                  type="number"
                  min="1"
                  max={policyForm.basicMode === 'percentage_of_gross' ? '100' : undefined}
                  value={policyForm.basicValue}
                  onChange={(e) =>
                    setPolicyForm((p) => ({ ...p, basicValue: Number(e.target.value) || 0 }))
                  }
                  disabled={!canEditSettings}
                  className="w-24 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono disabled:opacity-70"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                HRA Rule
              </label>
              <div className="flex gap-2">
                <select
                  value={policyForm.hraMode}
                  onChange={(e) =>
                    setPolicyForm((p) => ({
                      ...p,
                      hraMode: e.target.value as CompanySalaryPolicy['hraMode'],
                    }))
                  }
                  disabled={!canEditSettings}
                  className="flex-1 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white disabled:opacity-70"
                >
                  <option value="percentage_of_basic">% of Basic</option>
                  <option value="percentage_of_gross">% of Gross</option>
                  <option value="fixed">Fixed ₹</option>
                </select>
                <input
                  type="number"
                  min="0"
                  max={policyForm.hraMode !== 'fixed' ? '100' : undefined}
                  value={policyForm.hraValue}
                  onChange={(e) =>
                    setPolicyForm((p) => ({ ...p, hraValue: Number(e.target.value) || 0 }))
                  }
                  disabled={!canEditSettings}
                  className="w-24 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono disabled:opacity-70"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Conveyance Allowance
              </label>
              <div className="flex gap-2">
                <select
                  value={policyForm.conveyanceMode}
                  onChange={(e) =>
                    setPolicyForm((p) => ({
                      ...p,
                      conveyanceMode: e.target.value as CompanySalaryPolicy['conveyanceMode'],
                    }))
                  }
                  disabled={!canEditSettings}
                  className="flex-1 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white disabled:opacity-70"
                >
                  <option value="fixed">Fixed ₹</option>
                  <option value="percentage_of_gross">% of Gross</option>
                </select>
                <input
                  type="number"
                  min="0"
                  value={policyForm.conveyanceValue}
                  onChange={(e) =>
                    setPolicyForm((p) => ({ ...p, conveyanceValue: Number(e.target.value) || 0 }))
                  }
                  disabled={!canEditSettings}
                  className="w-24 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono disabled:opacity-70"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Medical Allowance
              </label>
              <div className="flex gap-2">
                <select
                  value={policyForm.medicalMode}
                  onChange={(e) =>
                    setPolicyForm((p) => ({
                      ...p,
                      medicalMode: e.target.value as CompanySalaryPolicy['medicalMode'],
                    }))
                  }
                  disabled={!canEditSettings}
                  className="flex-1 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white disabled:opacity-70"
                >
                  <option value="fixed">Fixed ₹</option>
                  <option value="percentage_of_gross">% of Gross</option>
                </select>
                <input
                  type="number"
                  min="0"
                  value={policyForm.medicalValue}
                  onChange={(e) =>
                    setPolicyForm((p) => ({ ...p, medicalValue: Number(e.target.value) || 0 }))
                  }
                  disabled={!canEditSettings}
                  className="w-24 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono disabled:opacity-70"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Other Allowances
              </label>
              <div className="flex gap-2">
                <select
                  value={policyForm.otherAllowancesMode}
                  onChange={(e) =>
                    setPolicyForm((p) => ({
                      ...p,
                      otherAllowancesMode: e.target.value as CompanySalaryPolicy['otherAllowancesMode'],
                    }))
                  }
                  disabled={!canEditSettings}
                  className="flex-1 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white disabled:opacity-70"
                >
                  <option value="fixed">Fixed ₹</option>
                  <option value="percentage_of_gross">% of Gross</option>
                </select>
                <input
                  type="number"
                  min="0"
                  value={policyForm.otherAllowancesValue}
                  onChange={(e) =>
                    setPolicyForm((p) => ({
                      ...p,
                      otherAllowancesValue: Number(e.target.value) || 0,
                    }))
                  }
                  disabled={!canEditSettings}
                  className="w-24 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono disabled:opacity-70"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Special Allowance
              </label>
              <div className="flex gap-2">
                <select
                  value={policyForm.specialAllowanceMode}
                  onChange={(e) =>
                    setPolicyForm((p) => ({
                      ...p,
                      specialAllowanceMode: e.target.value as CompanySalaryPolicy['specialAllowanceMode'],
                    }))
                  }
                  disabled={!canEditSettings}
                  className="flex-1 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white disabled:opacity-70"
                >
                  <option value="balancing">Auto-Balancing (Remainder)</option>
                  <option value="percentage_of_gross">% of Gross</option>
                  <option value="fixed">Fixed ₹</option>
                </select>
                {policyForm.specialAllowanceMode !== 'balancing' && (
                  <input
                    type="number"
                    min="0"
                    value={policyForm.specialAllowanceValue}
                    onChange={(e) =>
                      setPolicyForm((p) => ({
                        ...p,
                        specialAllowanceValue: Number(e.target.value) || 0,
                      }))
                    }
                    disabled={!canEditSettings}
                    className="w-24 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono disabled:opacity-70"
                  />
                )}
              </div>
            </div>
          </div>

          <div className="p-3.5 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="text-[11px] space-y-1">
              <div className="font-semibold text-slate-700 dark:text-slate-200">
                Live Policy Preview for ₹30,000 Monthly Gross:
              </div>
              <div className="font-mono text-slate-600 dark:text-slate-300 flex flex-wrap gap-x-3 gap-y-1">
                <span>Basic: ₹{sampleBreakdown30k.basicSalary.toLocaleString('en-IN')}</span>
                <span>HRA: ₹{sampleBreakdown30k.hra.toLocaleString('en-IN')}</span>
                <span>Conveyance: ₹{sampleBreakdown30k.conveyanceAllowance.toLocaleString('en-IN')}</span>
                <span>Medical: ₹{sampleBreakdown30k.medicalAllowance.toLocaleString('en-IN')}</span>
                <span>Special: ₹{sampleBreakdown30k.specialAllowance.toLocaleString('en-IN')}</span>
                {sampleBreakdown30k.otherComponents > 0 && (
                  <span>Other: ₹{sampleBreakdown30k.otherComponents.toLocaleString('en-IN')}</span>
                )}
                <strong className="text-blue-700 dark:text-blue-400">
                  Total Gross: ₹{sampleBreakdown30k.grossSalary.toLocaleString('en-IN')}
                </strong>
              </div>
            </div>
            {canEditSettings && (
              <button
                type="submit"
                disabled={savingPolicy}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold transition-colors flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60"
              >
                <Check className="w-3.5 h-3.5" />
                {savingPolicy ? 'Saving...' : 'Save Salary Policy'}
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Canonical Branch Master Registry */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-xs space-y-4 text-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Building2 className="w-4 h-4 text-emerald-500" />
              Canonical Branch Master ({activeBranches.length} Active Branches)
            </h3>
            <p className="text-xs text-slate-500">
              Single source of truth for all active company branches across Employee Master, Payroll, Attendance, Gate Pass, Assets &amp; Reports
            </p>
          </div>
          {archivedBranchCount > 0 && (
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 self-start sm:self-auto">
              {archivedBranchCount} archived legacy branches preserved for historical lookup
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-3 font-semibold">Branch Code / ID</th>
                <th className="py-2.5 px-3 font-semibold">Branch Name</th>
                <th className="py-2.5 px-3 font-semibold">Location</th>
                <th className="py-2.5 px-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {activeBranches.map((b) => (
                <tr key={b.id}>
                  <td className="py-2.5 px-3 font-mono font-semibold text-slate-700 dark:text-slate-300">
                    {b.code}
                  </td>
                  <td className="py-2.5 px-3 font-semibold text-slate-900 dark:text-white">
                    {b.name}
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 dark:text-slate-400">
                    {b.address || `${b.city}, ${b.state}`}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      <Check className="w-3 h-3" />
                      {b.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
