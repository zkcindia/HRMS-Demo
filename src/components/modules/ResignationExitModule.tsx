import React, { useState, useEffect } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import {
  LogOut,
  CheckCircle2,
  Clock,
  Calculator,
  Plus,
  X,
  Laptop,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import { isPhysicalAssetType } from '../../utils/assetProvisioningEngine';
import { getBranchNameById } from '../../utils/branchMaster';

export const ResignationExitModule: React.FC = () => {
  const {
    activeBranch,
    resignations,
    employees,
    assets,
    provisioningRecords,
    submitResignation,
    updateResignationExit,
    processAssetReturn,
    showToast,
    setActiveModule,
  } = useHRMS();
  const { can, currentEmployee, scopedEmployees, scopedBranches, dataScope, isEmployeeInScope, effectiveRole } = useRbac();

  const canCreate = can('resignation_exit', 'create');
  const canUpdateClearance = can('resignation_exit', 'edit') || can('resignation_exit', 'approve');

  const [selectedBranch, setSelectedBranch] = useState<string>(activeBranch || 'all');

  useEffect(() => {
    setSelectedBranch(activeBranch || 'all');
  }, [activeBranch]);

  const selectableEmployees = (dataScope === 'self' || dataScope === 'team' ? scopedEmployees : employees).filter(
    (e) => selectedBranch === 'all' || (e.branchId || e.branch) === selectedBranch
  );
  const defaultEmpId = currentEmployee?.id || selectableEmployees[0]?.id || employees[0]?.id || '';

  const [isSubmitOpen, setIsSubmitOpen] = useState(false);
  const [selectedEmpId, setSelectedEmpId] = useState(defaultEmpId);
  const [noticeDays, setNoticeDays] = useState(90);
  const [reason, setReason] = useState('');

  useEffect(() => {
    setSelectedEmpId(defaultEmpId);
  }, [defaultEmpId]);

  if (!can('resignation_exit', 'view')) {
    return (
      <AccessDeniedView
        attemptedPath="/resignation-exit"
        userRoleLabel={effectiveRole}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  const visibleResignations = resignations.filter((res) => {
    if ((dataScope === 'self' || dataScope === 'team') && !isEmployeeInScope(res.employeeId, res.employeeName)) {
      return false;
    }
    const emp = employees.find((e) => e.id === res.employeeId);
    const bId = res.branchId || emp?.branchId || emp?.branch;
    if (selectedBranch !== 'all' && bId !== selectedBranch) return false;
    return true;
  });

  const handleOpenFullAndFinal = () => {
    setActiveModule('full_and_final');
    if (window.location.pathname !== '/full-and-final') {
      window.history.pushState({}, '', '/full-and-final');
      window.dispatchEvent(new Event('zkc-route-sync'));
    }
  };

  const handleSubmitResignation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCreate) return;
    const emp = employees.find((x) => x.id === selectedEmpId);
    if (!emp || !reason.trim()) {
      showToast('error', 'Please select an employee and provide a resignation reason.', 'Validation Error');
      return;
    }
    const today = new Date();
    const lwd = new Date(today.getTime() + Math.max(0, noticeDays) * 86400000);
    submitResignation({
      employeeId: emp.id,
      employeeName: emp.fullName,
      branchId: emp.branch,
      branchName: getBranchNameById(emp.branch, emp.branchName),
      resignationDate: today.toISOString().split('T')[0],
      noticePeriodDays: Math.max(0, noticeDays),
      lastWorkingDay: lwd.toISOString().split('T')[0],
      reason: reason.trim(),
      gratuityPayable: 0,
      leaveEncashmentPayable: Math.round((emp.basicSalary / 30) * 10),
    });
    setReason('');
    setIsSubmitOpen(false);
  };

  const getEmployeeExitAssets = (employeeId: string) => {
    const prov = provisioningRecords.find((p) => p.employeeId === employeeId);
    const provAllocs = (prov?.provisionedAssets || []).filter((a) =>
      isPhysicalAssetType(a.assetType)
    );
    const seenAssetIds = new Set<string>();

    const rows: {
      key: string;
      allocationId?: string;
      assetId?: string;
      assetType: string;
      name: string;
      code: string;
      assignedDate: string;
      status: string;
      isPendingReturn: boolean;
      returnNote?: string;
    }[] = [];

    provAllocs.forEach((alloc) => {
      if (alloc.assetId) seenAssetIds.add(alloc.assetId);
      const isPendingReturn = ['Issued', 'Active', 'Reserved'].includes(alloc.status);
      rows.push({
        key: alloc.id,
        allocationId: alloc.id,
        assetId: alloc.assetId,
        assetType: alloc.assetType,
        name: alloc.assetName,
        code: alloc.assetCode || alloc.serialNumber || '—',
        assignedDate: alloc.assignedDate,
        status: alloc.returnDetails?.returnOutcome || alloc.status,
        isPendingReturn,
        returnNote: alloc.returnDetails
          ? `${alloc.returnDetails.returnOutcome} on ${alloc.returnDetails.returnedAt}`
          : undefined,
      });
    });

    assets
      .filter((a) => a.assignedEmployeeId === employeeId && !seenAssetIds.has(a.id))
      .forEach((ast) => {
        const isPendingReturn = ['Assigned', 'Allocated', 'In Use'].includes(ast.status);
        rows.push({
          key: ast.id,
          assetId: ast.id,
          assetType: ast.category,
          name: ast.name,
          code: ast.assetTag,
          assignedDate: ast.assignedDate || 'On Joining',
          status: ast.status,
          isPendingReturn,
        });
      });

    return rows;
  };

  return (
    <div className="space-y-6">
      {/* Banner */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-mono tracking-widest text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
              OFFBOARDING & SEPARATION GOVERNANCE
            </span>
            <span className="text-xs text-slate-400">· Notice Period & Knowledge Handover</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <LogOut className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            Resignation, Notice Periods & Separation Clearance
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            90-day statutory notice period tracking, live provisioned asset return clearance, and exit interview management
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <select
            value={selectedBranch}
            onChange={(e) => setSelectedBranch(e.target.value)}
            aria-label="Filter resignations by branch"
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-200"
          >
            {scopedBranches.length > 1 && <option value="all">All Branches</option>}
            {scopedBranches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>
          {canCreate && (
            <button
              type="button"
              onClick={() => setIsSubmitOpen(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs transition-colors shadow-xs"
            >
              <Plus className="w-4 h-4" />
              Submit Resignation
            </button>
          )}
          {can('full_and_final', 'view') && (
            <button
              type="button"
              onClick={handleOpenFullAndFinal}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs transition-colors shadow-xs"
            >
              <Calculator className="w-4 h-4" />
              Open Full & Final (F&F)
            </button>
          )}
        </div>
      </div>

      <div className="space-y-4">
        {visibleResignations.map((res) => {
          const exitAssets = getEmployeeExitAssets(res.employeeId);
          const pendingAssets = exitAssets.filter((a) => a.isPendingReturn);
          const emp = employees.find((e) => e.id === res.employeeId);
          const branchDisplay = getBranchNameById(res.branchId || emp?.branchId || emp?.branch, res.branchName || emp?.branchName);

          return (
            <div
              key={res.id}
              className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-4 text-xs"
            >
              <div className="flex items-start justify-between">
                <div>
                  <h4 className="text-base font-bold text-slate-900 dark:text-white">
                    {res.employeeName}{' '}
                    <span className="font-mono text-xs text-slate-400 font-normal">
                      ({res.employeeId} · {branchDisplay})
                    </span>
                  </h4>
                  <div className="text-slate-500 mt-0.5">
                    Resigned: {res.resignationDate} · Last Working Day:{' '}
                    <strong className="text-slate-800 dark:text-slate-200">{res.lastWorkingDay}</strong>
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase border ${
                    res.status === 'Settled & Exited'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800'
                      : 'bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-400 border-amber-200 dark:border-amber-800'
                  }`}
                >
                  {res.status}
                </span>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 italic">
                "{res.reason}"
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <button
                  type="button"
                  disabled={!canUpdateClearance}
                  onClick={() => updateResignationExit(res.id, { toolsCleared: !res.toolsCleared })}
                  className={`p-3 rounded-lg border flex items-center gap-2 font-mono text-left transition-colors ${
                    res.toolsCleared
                      ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800'
                      : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700'
                  } ${canUpdateClearance ? 'cursor-pointer hover:border-emerald-400' : 'cursor-default'}`}
                >
                  {res.toolsCleared ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                  )}
                  <span>Lab Tools: <strong>{res.toolsCleared ? 'Cleared' : 'Pending'}</strong></span>
                </button>
                <button
                  type="button"
                  disabled={!canUpdateClearance}
                  onClick={() => updateResignationExit(res.id, { itAssetsCleared: !res.itAssetsCleared })}
                  className={`p-3 rounded-lg border flex items-center gap-2 font-mono text-left transition-colors ${
                    res.itAssetsCleared
                      ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800'
                      : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700'
                  } ${canUpdateClearance ? 'cursor-pointer hover:border-emerald-400' : 'cursor-default'}`}
                >
                  {res.itAssetsCleared ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                  )}
                  <span>
                    IT & Company Assets:{' '}
                    <strong>
                      {res.itAssetsCleared
                        ? 'Cleared'
                        : pendingAssets.length > 0
                        ? `${pendingAssets.length} Pending`
                        : 'Pending'}
                    </strong>
                  </span>
                </button>
                <button
                  type="button"
                  disabled={!canUpdateClearance}
                  onClick={() => updateResignationExit(res.id, { financeCleared: !res.financeCleared })}
                  className={`p-3 rounded-lg border flex items-center gap-2 font-mono text-left transition-colors ${
                    res.financeCleared
                      ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800'
                      : 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-700'
                  } ${canUpdateClearance ? 'cursor-pointer hover:border-emerald-400' : 'cursor-default'}`}
                >
                  {res.financeCleared ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                  ) : (
                    <Clock className="w-4 h-4 text-amber-500 shrink-0" />
                  )}
                  <span>Finance Sign-off: <strong>{res.financeCleared ? 'Cleared' : 'Pending'}</strong></span>
                </button>
              </div>

              {/* Live Assigned & Provisioned Assets Return Clearance Register */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/30 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Laptop className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Company Assets Return Clearance ({exitAssets.length})
                  </div>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                      pendingAssets.length === 0
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                        : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                    }`}
                  >
                    {pendingAssets.length === 0
                      ? 'All Assets Accounted For'
                      : `${pendingAssets.length} Asset(s) Pending Return`}
                  </span>
                </div>

                {exitAssets.length === 0 ? (
                  <div className="text-[11px] text-slate-500 py-1">
                    No active physical company assets assigned to {res.employeeName}.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200/70 dark:divide-slate-700/70 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                    {exitAssets.map((ast) => (
                      <div
                        key={ast.key}
                        className="px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {ast.name}{' '}
                            <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                              ({ast.code})
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {ast.assetType} · Issued: {ast.assignedDate}
                            {ast.returnNote ? ` · ${ast.returnNote}` : ''}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                              ast.isPendingReturn
                                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                : ast.status === 'Returned'
                                ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                            }`}
                          >
                            {ast.status}
                          </span>

                          {canUpdateClearance && ast.isPendingReturn && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  processAssetReturn(res.employeeId, {
                                    allocationId: ast.allocationId,
                                    assetId: ast.assetId,
                                    outcome: 'Returned',
                                    condition: 'Good',
                                    remarks: `Returned during exit clearance (${res.id})`,
                                  })
                                }
                                className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-semibold inline-flex items-center gap-1"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Returned
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  processAssetReturn(res.employeeId, {
                                    allocationId: ast.allocationId,
                                    assetId: ast.assetId,
                                    outcome: 'Damaged',
                                    condition: 'Damaged',
                                    remarks: `Returned damaged during exit clearance (${res.id})`,
                                  })
                                }
                                className="px-2 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white text-[10px] font-semibold inline-flex items-center gap-1"
                              >
                                <AlertTriangle className="w-3 h-3" />
                                Damaged
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  processAssetReturn(res.employeeId, {
                                    allocationId: ast.allocationId,
                                    assetId: ast.assetId,
                                    outcome: 'Missing',
                                    remarks: `Reported missing during exit clearance (${res.id})`,
                                  })
                                }
                                className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-semibold"
                              >
                                Missing
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Submit Resignation Modal */}
      {isSubmitOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
                <LogOut className="w-4 h-4 text-emerald-500" />
                Submit Resignation Notice
              </h3>
              <button
                type="button"
                onClick={() => setIsSubmitOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitResignation} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Employee
                </label>
                <select
                  value={selectedEmpId}
                  onChange={(e) => setSelectedEmpId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {selectableEmployees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.fullName} ({emp.employeeCode})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Notice Period (Days)
                </label>
                <input
                  type="number"
                  min="0"
                  max="180"
                  required
                  value={noticeDays}
                  onChange={(e) => setNoticeDays(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Reason for Separation *
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="Provide official reason for resignation..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsSubmitOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold shadow-xs"
                >
                  Submit Notice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
