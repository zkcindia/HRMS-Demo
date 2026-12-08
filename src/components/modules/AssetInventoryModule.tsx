import React, { useEffect, useMemo, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { mapUserRoleToRoleLabel } from '../../utils/rbacConfig';
import { AccessDeniedView } from './RoleDashboardView';
import { AssetRecord, BranchLocation } from '../../types/hrms';
import { computeAssetWarrantyStatus } from '../../utils/fieldOperationsEngine';
import { getBranchNameById } from '../../utils/branchMaster';
import {
  AlertTriangle,
  ArrowRightLeft,
  Building2,
  Eye,
  HardDrive,
  History,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';

export const AssetInventoryModule: React.FC = () => {
  const {
    activeRole,
    activeBranch,
    assets,
    employees,
    projects,
    sites,
    assetAssignmentHistory,
    addAsset,
    assignAsset,
    returnAsset,
    updateAssetStatus,
    setActiveModule,
    showToast,
  } = useHRMS();

  const {
    can,
    dataScope,
    scopedBranches,
    isEmployeeInScope,
    isBranchInScope,
    effectiveRole,
  } = useRbac();

  const canCreateAsset = can('assets', 'create') || can('assets', 'manage');
  const canManageAssets = can('assets', 'edit') || can('assets', 'manage');

  const perms = useMemo(
    () => ({
      canManageAssets,
    }),
    [canManageAssets]
  );
  const todayStr = '2026-11-12';

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBranch, setSelectedBranch] = useState<string>(activeBranch || 'all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  useEffect(() => {
    setSelectedBranch(activeBranch || 'all');
  }, [activeBranch]);

  // Register Asset Modal
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newForm, setNewForm] = useState({
    name: '',
    category: 'Laptop & IT' as AssetRecord['category'],
    assetTag: '',
    serialNo: '',
    modelNo: '',
    manufacturer: 'Dell Technologies',
    purchaseDate: todayStr,
    purchaseCost: 95000,
    warrantyExpiry: '2028-11-12',
    branchId: (activeBranch !== 'all' ? activeBranch : scopedBranches[0]?.id || 'LCJDV01') as BranchLocation,
    currentLocation: 'Lightcircle Jaidev Vihar Store',
    condition: 'Excellent' as NonNullable<AssetRecord['condition']>,
    assignedEmployeeId: '',
    assignedProjectId: '',
    assignedSiteId: '',
  });

  // Assign / Transfer Modal
  const [assignTargetAsset, setAssignTargetAsset] = useState<AssetRecord | null>(null);
  const [assignEmpId, setAssignEmpId] = useState('EMP-1008');
  const [assignProjId, setAssignProjId] = useState(projects[3]?.id || '');
  const [assignSiteId, setAssignSiteId] = useState(sites[3]?.id || '');
  const [assignExpectedReturn, setAssignExpectedReturn] = useState('2026-12-31');
  const [assignCondition, setAssignCondition] = useState<NonNullable<AssetRecord['condition']>>('Good');
  const [assignRemarks, setAssignRemarks] = useState('');
  const [authorizeCrossBranchTransfer, setAuthorizeCrossBranchTransfer] = useState(false);
  const [transferReason, setTransferReason] = useState('');

  // Return Asset Modal
  const [returnTargetAsset, setReturnTargetAsset] = useState<AssetRecord | null>(null);
  const [returnCond, setReturnCond] = useState<NonNullable<AssetRecord['condition']>>('Good');
  const [returnRemarks, setReturnRemarks] = useState('');

  // Asset 360 & History Modal
  const [detailAsset, setDetailAsset] = useState<AssetRecord | null>(null);

  const resolveAssetBranchId = (asset: AssetRecord): BranchLocation => {
    if (asset.branchId) return asset.branchId;
    if (asset.assignedEmployeeId) {
      const emp = employees.find((e) => e.id === asset.assignedEmployeeId);
      if (emp) return emp.branchId || emp.branch;
    }
    return 'LCJDV01';
  };

  const scopedAssets = useMemo(() => {
    return assets.filter((a) => {
      const aBranch = resolveAssetBranchId(a);
      if (!isBranchInScope(aBranch)) return false;
      if (dataScope === 'all' || dataScope === 'hr_company' || dataScope === 'limited') return true;
      return a.status === 'Available' || isEmployeeInScope(a.assignedEmployeeId, a.assignedTo);
    });
  }, [assets, employees, dataScope, isEmployeeInScope, isBranchInScope]);

  const branchFocusedAssets = useMemo(() => {
    if (selectedBranch === 'all') return scopedAssets;
    return scopedAssets.filter((a) => resolveAssetBranchId(a) === selectedBranch);
  }, [scopedAssets, selectedBranch, employees]);

  const filteredAssets = useMemo(() => {
    return branchFocusedAssets.filter((a) => {
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        a.name.toLowerCase().includes(q) ||
        a.assetTag.toLowerCase().includes(q) ||
        a.serialNo.toLowerCase().includes(q) ||
        (a.assignedTo && a.assignedTo.toLowerCase().includes(q)) ||
        (a.assignedProjectName && a.assignedProjectName.toLowerCase().includes(q));
      const matchesCat = selectedCategory === 'all' || a.category === selectedCategory;
      const matchesStatus = statusFilter === 'all' || a.status === statusFilter;
      return matchesSearch && matchesCat && matchesStatus;
    });
  }, [branchFocusedAssets, searchQuery, selectedCategory, statusFilter]);

  const branchSummaryRows = useMemo(() => {
    return scopedBranches.map((b) => {
      const bAssets = scopedAssets.filter((a) => resolveAssetBranchId(a) === b.id);
      const total = bAssets.length;
      const available = bAssets.filter((a) => a.status === 'Available').length;
      const assigned = bAssets.filter((a) => a.status === 'Assigned' || a.status === 'Allocated' || a.status === 'In Use').length;
      const maintenance = bAssets.filter(
        (a) => a.status === 'Under Maintenance' || a.status === 'In Repair' || a.status === 'Damaged'
      ).length;
      const laptops = bAssets.filter((a) => a.category === 'Laptop & IT' || a.category === 'Office Hardware').length;
      const sims = bAssets.filter((a) => a.category === 'SIM & Telecom').length;
      const tools = bAssets.filter((a) => a.category === 'Electrical Lab Tool').length;
      const vehicles = bAssets.filter((a) => a.category === 'Corporate Vehicle').length;
      return {
        branchId: b.id,
        branchName: b.name,
        branchCode: b.code,
        total,
        available,
        assigned,
        maintenance,
        laptops,
        sims,
        tools,
        vehicles,
      };
    });
  }, [scopedBranches, scopedAssets, employees]);

  const kpis = useMemo(() => {
    const total = branchFocusedAssets.length;
    const assigned = branchFocusedAssets.filter((a) => a.status === 'Assigned' || a.status === 'Allocated' || a.status === 'In Use').length;
    const available = branchFocusedAssets.filter((a) => a.status === 'Available').length;
    const maintenance = branchFocusedAssets.filter(
      (a) => a.status === 'Under Maintenance' || a.status === 'In Repair' || a.status === 'Damaged'
    ).length;
    const warrantyAlerts = branchFocusedAssets.filter((a) => {
      const w = computeAssetWarrantyStatus(a, todayStr);
      return w === 'Expiring Soon' || w === 'Expired';
    }).length;
    return { total, assigned, available, maintenance, warrantyAlerts };
  }, [branchFocusedAssets]);

  if (!can('assets', 'view')) {
    return (
      <AccessDeniedView
        attemptedPath="/assets"
        userRoleLabel={mapUserRoleToRoleLabel(effectiveRole)}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  const handleAddAsset = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newForm.name.trim() || !newForm.assetTag.trim() || !newForm.serialNo.trim()) {
      showToast('error', 'Please fill in asset name, tag, and serial number.', 'Validation Error');
      return;
    }

    const assignedEmp = employees.find((x) => x.id === newForm.assignedEmployeeId);
    const assignedProj = projects.find((p) => p.id === newForm.assignedProjectId);
    const assignedSite = sites.find((s) => s.id === newForm.assignedSiteId);
    const effectiveBranchId = assignedEmp ? assignedEmp.branch : newForm.branchId;

    addAsset({
      name: newForm.name.trim(),
      category: newForm.category,
      assetTag: newForm.assetTag.trim().toUpperCase(),
      serialNo: newForm.serialNo.trim(),
      modelNo: newForm.modelNo.trim() || 'Enterprise Spec',
      manufacturer: newForm.manufacturer.trim(),
      purchaseDate: newForm.purchaseDate,
      purchaseCost: newForm.purchaseCost,
      warrantyExpiry: newForm.warrantyExpiry,
      branchId: effectiveBranchId,
      branchName: getBranchNameById(effectiveBranchId),
      currentLocation: assignedSite?.name || `${getBranchNameById(effectiveBranchId)} Store`,
      condition: newForm.condition,
      assignedTo: assignedEmp?.fullName,
      assignedEmployeeId: assignedEmp?.id,
      assignedDepartment: assignedEmp?.department,
      assignedProjectId: assignedProj?.id,
      assignedProjectName: assignedProj?.name,
      assignedSiteId: assignedSite?.id,
      assignedSiteName: assignedSite?.name,
      assignedDate: assignedEmp ? todayStr : undefined,
      status: assignedEmp ? 'Assigned' : 'Available',
    });

    setIsAddModalOpen(false);
    setNewForm((p) => ({ ...p, name: '', assetTag: '', serialNo: '', modelNo: '' }));
  };

  const assignTargetEmployee = employees.find((e) => e.id === assignEmpId);
  const isCrossBranchAssign = Boolean(
    assignTargetAsset &&
      assignTargetEmployee &&
      resolveAssetBranchId(assignTargetAsset) !== (assignTargetEmployee.branchId || assignTargetEmployee.branch)
  );

  const handleAssignSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTargetAsset) return;
    if (isCrossBranchAssign && !authorizeCrossBranchTransfer) {
      showToast(
        'error',
        'Asset belongs to a different branch. Please authorize the Inter-Branch Asset Transfer to proceed.',
        'Cross-Branch Guard'
      );
      return;
    }
    assignAsset({
      assetId: assignTargetAsset.id,
      employeeId: assignEmpId || undefined,
      projectId: assignProjId || undefined,
      siteId: assignSiteId || undefined,
      expectedReturnDate: assignExpectedReturn,
      condition: assignCondition,
      remarks: assignRemarks,
      authorizeCrossBranchTransfer: isCrossBranchAssign ? authorizeCrossBranchTransfer : undefined,
      transferReason: isCrossBranchAssign ? transferReason || assignRemarks : undefined,
    });
    setAssignTargetAsset(null);
    setAssignRemarks('');
    setAuthorizeCrossBranchTransfer(false);
    setTransferReason('');
  };

  const handleReturnSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnTargetAsset) return;
    returnAsset(returnTargetAsset.id, returnCond, returnRemarks);
    setReturnTargetAsset(null);
    setReturnRemarks('');
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-mono tracking-widest text-emerald-600 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
              IT HARDWARE · FLEET · PROJECT & SITE ASSET CUSTODY
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <HardDrive className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            Corporate Asset Inventory & Custody Ledger
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Track laptops, corporate vehicles, 5G telecom & field hardware across Branches, Employees, Projects & Sites
          </p>
        </div>

        {canCreateAsset && (
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs flex items-center gap-2 self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            Register New Asset
          </button>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
        {[
          { label: 'Total Assets', val: kpis.total, tone: 'text-slate-900 dark:text-white' },
          { label: 'Assigned / In Use', val: kpis.assigned, tone: 'text-blue-600' },
          { label: 'Available in Store', val: kpis.available, tone: 'text-emerald-600' },
          { label: 'Maintenance / Damaged', val: kpis.maintenance, tone: 'text-amber-600' },
          { label: 'Warranty Alerts', val: kpis.warrantyAlerts, tone: kpis.warrantyAlerts > 0 ? 'text-rose-600' : 'text-emerald-600' },
        ].map((k) => (
          <div key={k.label} className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
            <div className="text-[10px] font-bold uppercase text-slate-400">{k.label}</div>
            <div className={`text-2xl font-bold font-mono tabular-nums mt-1 ${k.tone}`}>{k.val}</div>
          </div>
        ))}
      </div>

      {/* Branch-wise Asset Inventory Summary Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <Building2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Branch-Wise Asset Inventory Summary
          </h3>
          <span className="text-[11px] text-slate-400">Click any branch row to filter inventory</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                <th className="py-2 px-3 font-semibold">Branch</th>
                <th className="py-2 px-3 font-semibold text-right">Total Assets</th>
                <th className="py-2 px-3 font-semibold text-right">Available</th>
                <th className="py-2 px-3 font-semibold text-right">Assigned</th>
                <th className="py-2 px-3 font-semibold text-right">Maintenance</th>
                <th className="py-2 px-3 font-semibold text-right">Laptop & IT</th>
                <th className="py-2 px-3 font-semibold text-right">SIM & Telecom</th>
                <th className="py-2 px-3 font-semibold text-right">Lab Tools</th>
                <th className="py-2 px-3 font-semibold text-right">Vehicles</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
              {branchSummaryRows.map((row) => (
                <tr
                  key={row.branchId}
                  onClick={() => setSelectedBranch(selectedBranch === row.branchId ? 'all' : row.branchId)}
                  className={`cursor-pointer transition-colors ${
                    selectedBranch === row.branchId
                      ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <td className="py-2 px-3 font-sans font-semibold text-slate-900 dark:text-white">
                    {row.branchName} <span className="text-[10px] font-mono text-slate-400">({row.branchCode})</span>
                  </td>
                  <td className="py-2 px-3 text-right font-bold text-slate-900 dark:text-white">{row.total}</td>
                  <td className="py-2 px-3 text-right text-emerald-600 font-semibold">{row.available}</td>
                  <td className="py-2 px-3 text-right text-blue-600 font-semibold">{row.assigned}</td>
                  <td className="py-2 px-3 text-right text-amber-600">{row.maintenance}</td>
                  <td className="py-2 px-3 text-right text-slate-600 dark:text-slate-300">{row.laptops}</td>
                  <td className="py-2 px-3 text-right text-slate-600 dark:text-slate-300">{row.sims}</td>
                  <td className="py-2 px-3 text-right text-slate-600 dark:text-slate-300">{row.tools}</td>
                  <td className="py-2 px-3 text-right text-slate-600 dark:text-slate-300">{row.vehicles}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3 bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
        <div className="relative md:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by tag, model, serial, employee, or project..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />
        </div>
        <select
          value={selectedBranch}
          onChange={(e) => setSelectedBranch(e.target.value)}
          aria-label="Filter by branch"
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        >
          {scopedBranches.length > 1 && <option value="all">All Branches</option>}
          {scopedBranches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.code})
            </option>
          ))}
        </select>
        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        >
          <option value="all">All Categories</option>
          <option value="Laptop & IT">Laptop & IT</option>
          <option value="Corporate Vehicle">Corporate Vehicle</option>
          <option value="SIM & Telecom">SIM & Telecom</option>
          <option value="Electrical Lab Tool">Electrical Lab Tool</option>
          <option value="Office Hardware">Office Hardware</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
        >
          <option value="all">All Lifecycle Statuses</option>
          {['Available', 'Assigned', 'Allocated', 'In Use', 'Under Maintenance', 'Damaged', 'Lost', 'Retired', 'Disposed'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {/* Assets Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
        {filteredAssets.map((asset) => {
          const warrantyState = computeAssetWarrantyStatus(asset, todayStr);
          const assetBranchId = resolveAssetBranchId(asset);
          const assetBranchLabel = getBranchNameById(assetBranchId, asset.branchName);
          return (
            <div
              key={asset.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-3"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                      {asset.assetTag}
                    </span>
                    <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                      {assetBranchLabel}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      asset.status === 'Available'
                        ? 'bg-emerald-50 text-emerald-700'
                        : asset.status === 'Assigned' || asset.status === 'Allocated' || asset.status === 'In Use'
                        ? 'bg-blue-50 text-blue-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {asset.status}
                  </span>
                </div>

                <h4 className="font-bold text-sm text-slate-900 dark:text-white">{asset.name}</h4>
                <div className="text-[11px] text-slate-500 font-mono">
                  {asset.manufacturer || asset.category} · {asset.modelNo} · S/N: {asset.serialNo}
                </div>

                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 space-y-1">
                  <div className="font-semibold text-slate-800 dark:text-slate-200">
                    Custodian: {asset.assignedTo || `${assetBranchLabel} Store`}
                  </div>
                  {asset.assignedProjectName && (
                    <div className="text-blue-600 font-semibold">Project: {asset.assignedProjectName}</div>
                  )}
                  {asset.assignedSiteName && (
                    <div className="text-slate-500">Site: {asset.assignedSiteName}</div>
                  )}
                  <div className="flex justify-between font-mono text-[10px] text-slate-400 pt-0.5">
                    <span>Branch: {assetBranchLabel}</span>
                    <span
                      className={
                        warrantyState === 'Expired'
                          ? 'text-rose-600 font-bold'
                          : warrantyState === 'Expiring Soon'
                          ? 'text-amber-600 font-bold'
                          : 'text-emerald-600'
                      }
                    >
                      Warranty: {warrantyState}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setDetailAsset(asset)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-semibold flex items-center gap-1"
                >
                  <History className="w-3.5 h-3.5" /> History
                </button>
                {perms.canManageAssets && (
                  <>
                    <button
                      onClick={() => {
                        setAssignTargetAsset(asset);
                        const sameBranchEmp = employees.find((e) => (e.branchId || e.branch) === assetBranchId);
                        setAssignEmpId(asset.assignedEmployeeId || sameBranchEmp?.id || employees[0]?.id || 'EMP-1008');
                        setAuthorizeCrossBranchTransfer(false);
                        setTransferReason('');
                      }}
                      className="flex-1 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold flex items-center justify-center gap-1"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5" /> {asset.assignedTo ? 'Reassign' : 'Assign'}
                    </button>
                    {asset.assignedTo && (
                      <button
                        onClick={() => setReturnTargetAsset(asset)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Return
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Register Asset Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">Register Corporate Asset</h3>
              <button onClick={() => setIsAddModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleAddAsset} className="space-y-3">
              <input
                required
                placeholder="Asset Name (e.g. Dell Latitude 7440)"
                value={newForm.name}
                onChange={(e) => setNewForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={newForm.category}
                  onChange={(e) => setNewForm((p) => ({ ...p, category: e.target.value as any }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="Laptop & IT">Laptop & IT</option>
                  <option value="Corporate Vehicle">Corporate Vehicle</option>
                  <option value="SIM & Telecom">SIM & Telecom</option>
                  <option value="Electrical Lab Tool">Electrical Lab Tool</option>
                  <option value="Office Hardware">Office Hardware</option>
                </select>
                <select
                  value={newForm.branchId}
                  onChange={(e) => setNewForm((p) => ({ ...p, branchId: e.target.value as BranchLocation }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {scopedBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      Branch: {b.name} ({b.code})
                    </option>
                  ))}
                </select>
                <input
                  required
                  placeholder="Asset Tag (e.g. ZKC-IT-099)"
                  value={newForm.assetTag}
                  onChange={(e) => setNewForm((p) => ({ ...p, assetTag: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono uppercase"
                />
                <input
                  required
                  placeholder="Serial Number"
                  value={newForm.serialNo}
                  onChange={(e) => setNewForm((p) => ({ ...p, serialNo: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
                <input
                  placeholder="Manufacturer"
                  value={newForm.manufacturer}
                  onChange={(e) => setNewForm((p) => ({ ...p, manufacturer: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                <input
                  type="number"
                  placeholder="Purchase Cost (INR)"
                  value={newForm.purchaseCost}
                  onChange={(e) => setNewForm((p) => ({ ...p, purchaseCost: Number(e.target.value) }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                />
                <input
                  type="date"
                  value={newForm.warrantyExpiry}
                  onChange={(e) => setNewForm((p) => ({ ...p, warrantyExpiry: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono col-span-2"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={newForm.assignedEmployeeId}
                  onChange={(e) => setNewForm((p) => ({ ...p, assignedEmployeeId: e.target.value }))}
                  className="px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="">Store (Unassigned)</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName} ({getBranchNameById(e.branch, e.branchName)})
                    </option>
                  ))}
                </select>
                <select
                  value={newForm.assignedProjectId}
                  onChange={(e) => setNewForm((p) => ({ ...p, assignedProjectId: e.target.value }))}
                  className="px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="">No Project</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.code}</option>
                  ))}
                </select>
                <select
                  value={newForm.assignedSiteId}
                  onChange={(e) => setNewForm((p) => ({ ...p, assignedSiteId: e.target.value }))}
                  className="px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="">No Site</option>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>{s.city}</option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setIsAddModalOpen(false)} className="px-3 py-1.5 rounded-lg border">Cancel</button>
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-bold">Register Asset</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign / Transfer Asset Modal */}
      {assignTargetAsset && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-lg p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-bold text-sm">Assign Asset — {assignTargetAsset.assetTag} ({assignTargetAsset.name})</h4>
                <span className="text-[11px] text-slate-500">
                  Asset Branch: <strong>{getBranchNameById(resolveAssetBranchId(assignTargetAsset), assignTargetAsset.branchName)}</strong>
                </span>
              </div>
              <button onClick={() => setAssignTargetAsset(null)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleAssignSubmit} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-500 mb-1">Employee *</label>
                  <select
                    value={assignEmpId}
                    onChange={(e) => setAssignEmpId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.fullName} ({getBranchNameById(e.branch, e.branchName)} · {e.department})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-500 mb-1">Linked Project</label>
                  <select
                    value={assignProjId}
                    onChange={(e) => setAssignProjId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="">-- Optional Project --</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-500 mb-1">Linked Site</label>
                  <select
                    value={assignSiteId}
                    onChange={(e) => setAssignSiteId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="">-- Optional Site --</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-500 mb-1">Expected Return</label>
                  <input
                    type="date"
                    value={assignExpectedReturn}
                    onChange={(e) => setAssignExpectedReturn(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                  />
                </div>
              </div>

              {isCrossBranchAssign && assignTargetEmployee && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-2">
                  <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-semibold">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      Inter-Branch Asset Assignment: {getBranchNameById(resolveAssetBranchId(assignTargetAsset))} →{' '}
                      {getBranchNameById(assignTargetEmployee.branch, assignTargetEmployee.branchName)}
                    </span>
                  </div>
                  <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={authorizeCrossBranchTransfer}
                      onChange={(e) => setAuthorizeCrossBranchTransfer(e.target.checked)}
                      className="rounded border-amber-300"
                    />
                    <span>Authorize Inter-Branch Asset Transfer to employee&apos;s branch</span>
                  </label>
                  <input
                    value={transferReason}
                    onChange={(e) => setTransferReason(e.target.value)}
                    placeholder="Inter-branch transfer authorization reason..."
                    className="w-full px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800 bg-white dark:bg-slate-900"
                  />
                </div>
              )}

              <input
                value={assignRemarks}
                onChange={(e) => setAssignRemarks(e.target.value)}
                placeholder="Handover remarks..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setAssignTargetAsset(null)} className="px-3 py-1.5 rounded-lg border">Cancel</button>
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-bold">Confirm Assignment</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Return Asset Modal */}
      {returnTargetAsset && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm">Return Asset — {returnTargetAsset.assetTag}</h4>
              <button onClick={() => setReturnTargetAsset(null)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleReturnSubmit} className="space-y-3">
              <select
                value={returnCond}
                onChange={(e) => setReturnCond(e.target.value as any)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              >
                <option value="Excellent">Excellent</option>
                <option value="Good">Good</option>
                <option value="Fair">Fair</option>
                <option value="Damaged">Damaged</option>
                <option value="Under Maintenance">Under Maintenance</option>
              </select>
              <textarea
                rows={2}
                value={returnRemarks}
                onChange={(e) => setReturnRemarks(e.target.value)}
                placeholder="Return inspection remarks..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setReturnTargetAsset(null)} className="px-3 py-1.5 rounded-lg border">Cancel</button>
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-bold">Confirm Return</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Asset 360 & Immutable Custody History Modal */}
      {detailAsset && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <span className="font-mono font-bold text-emerald-600">{detailAsset.assetTag}</span>
                <h4 className="font-bold text-base text-slate-900 dark:text-white">{detailAsset.name}</h4>
              </div>
              <button onClick={() => setDetailAsset(null)}><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 font-mono">
              <div><span className="text-slate-400 font-sans block">Serial Number</span>{detailAsset.serialNo}</div>
              <div><span className="text-slate-400 font-sans block">Warranty Expiry</span>{detailAsset.warrantyExpiry || 'N/A'}</div>
              <div>
                <span className="text-slate-400 font-sans block">Lifecycle Status</span>
                <select
                  value={detailAsset.status}
                  disabled={!perms.canManageAssets}
                  onChange={(e) => {
                    updateAssetStatus(detailAsset.id, e.target.value as AssetRecord['status']);
                    setDetailAsset({ ...detailAsset, status: e.target.value as AssetRecord['status'] });
                  }}
                  className="mt-0.5 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-sans font-semibold"
                >
                  {['Available', 'Assigned', 'In Use', 'Under Maintenance', 'Damaged', 'Lost', 'Retired', 'Disposed'].map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="font-bold text-slate-800 dark:text-slate-200">
                Asset Assignment History (Employee → Asset → Project → Site)
              </div>
              {assetAssignmentHistory.filter((h) => h.assetId === detailAsset.id).length === 0 ? (
                <p className="text-slate-400">No historical custody records logged yet.</p>
              ) : (
                assetAssignmentHistory
                  .filter((h) => h.assetId === detailAsset.id)
                  .map((h) => (
                    <div key={h.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <strong className="text-slate-900 dark:text-white">{h.employeeName || h.department || 'Unassigned'}</strong>
                        {' → '}
                        <span className="font-semibold text-blue-600">{h.assetName}</span>
                        {h.projectName && <> {' → '} <span>{h.projectName}</span></>}
                        {h.siteName && <> {' → '} <span>{h.siteName}</span></>}
                      </div>
                      <div className="font-mono text-slate-500">
                        {h.assignedDate} → {h.returnDate || 'Active'} ({h.condition})
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
