import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Laptop,
  Mail,
  PackagePlus,
  Search,
  ShieldAlert,
  Smartphone,
  X,
} from 'lucide-react';
import {
  AssetRecord,
  BranchLocation,
  Employee,
  ProvisionedAssetCondition,
  ProvisionedAssetSpecifications,
  ProvisionedAssetStatus,
  ProvisioningAssetType,
} from '../../types/hrms';
import {
  PROVISIONED_ASSET_CONDITIONS,
  PROVISIONING_ASSET_TYPES,
  isPhysicalAssetType,
  mapAssetConditionToProvisionedCondition,
  mapProvisioningTypeToAssetCategory,
} from '../../utils/assetProvisioningEngine';
import { getBranchNameById } from '../../utils/branchMaster';
import { useHRMS } from '../../context/HRMSContext';

interface ProvisionAssetModalProps {
  isOpen: boolean;
  employee: Employee;
  assignedBranchId?: BranchLocation;
  defaultAssetType?: ProvisioningAssetType;
  issuedByLabel: string;
  onClose: () => void;
}

export const ProvisionAssetModal: React.FC<ProvisionAssetModalProps> = ({
  isOpen,
  employee,
  assignedBranchId,
  defaultAssetType = 'Laptop',
  issuedByLabel,
  onClose,
}) => {
  const { assets, provisionEmployeeAsset, showToast } = useHRMS();

  const todayIso = new Date().toISOString().split('T')[0];
  const currentTimeStr = new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const [assetType, setAssetType] = useState<ProvisioningAssetType>(defaultAssetType);
  const [sourceMode, setSourceMode] = useState<'inventory' | 'quick_register'>('inventory');
  const [inventorySearch, setInventorySearch] = useState('');
  const [selectedExistingAssetId, setSelectedExistingAssetId] = useState('');

  // Core allocation fields
  const [assetName, setAssetName] = useState('');
  const [assetCode, setAssetCode] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [assignedDate, setAssignedDate] = useState(todayIso);
  const [issuedTime, setIssuedTime] = useState(currentTimeStr);
  const [condition, setCondition] = useState<ProvisionedAssetCondition>('New');
  const [status, setStatus] = useState<ProvisionedAssetStatus>('Issued');
  const [accessories, setAccessories] = useState('');
  const [remarks, setRemarks] = useState('');
  const [damagedOverrideConfirmed, setDamagedOverrideConfirmed] = useState(false);
  const [allowCrossBranchTransfer, setAllowCrossBranchTransfer] = useState(false);
  const [crossBranchTransferReason, setCrossBranchTransferReason] = useState('');

  const targetBranchId = assignedBranchId || employee.branchId || employee.branch;

  // Category-specific specifications (ZERO passwords stored)
  const [specs, setSpecs] = useState<ProvisionedAssetSpecifications>({
    emailAddress: employee.officialEmail || employee.email || '',
    emailProvider: 'Microsoft 365',
    createdDate: todayIso,
    activationDate: todayIso,
  });

  useEffect(() => {
    if (!isOpen) return;
    setAssetType(defaultAssetType);
    setSelectedExistingAssetId('');
    setInventorySearch('');
    setAssetName(defaultAssetType === 'Company Email' ? employee.officialEmail || employee.email || '' : '');
    setAssetCode('');
    setSerialNumber('');
    setQuantity(1);
    setAssignedDate(todayIso);
    setIssuedTime(currentTimeStr);
    setCondition('New');
    setStatus('Issued');
    setAccessories('');
    setRemarks('');
    setDamagedOverrideConfirmed(false);
    setAllowCrossBranchTransfer(false);
    setCrossBranchTransferReason('');
    setSpecs({
      emailAddress: employee.officialEmail || employee.email || '',
      emailProvider: 'Microsoft 365',
      createdDate: todayIso,
      activationDate: todayIso,
    });
  }, [isOpen, defaultAssetType, employee.id, employee.officialEmail, employee.email]);

  const physical = isPhysicalAssetType(assetType);
  const targetCategory = mapProvisioningTypeToAssetCategory(assetType);

  const availableInventoryAssets = useMemo(() => {
    const q = inventorySearch.trim().toLowerCase();
    return assets
      .filter((a) => a.status === 'Available')
      .filter((a) => {
        if (allowCrossBranchTransfer) return true;
        const assetBranch = a.branchId;
        return !assetBranch || assetBranch === targetBranchId;
      })
      .filter((a) => {
        if (!q) return true;
        return (
          a.name.toLowerCase().includes(q) ||
          a.assetTag.toLowerCase().includes(q) ||
          a.serialNo.toLowerCase().includes(q) ||
          a.modelNo.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aSameBranch = a.branchId === targetBranchId ? 0 : 1;
        const bSameBranch = b.branchId === targetBranchId ? 0 : 1;
        if (aSameBranch !== bSameBranch) return aSameBranch - bSameBranch;
        const aMatch = a.category === targetCategory ? 0 : 1;
        const bMatch = b.category === targetCategory ? 0 : 1;
        if (aMatch !== bMatch) return aMatch - bMatch;
        return a.assetTag.localeCompare(b.assetTag);
      });
  }, [assets, inventorySearch, targetCategory, allowCrossBranchTransfer, targetBranchId]);

  const selectedInventoryAsset = useMemo(
    () => assets.find((a) => a.id === selectedExistingAssetId),
    [assets, selectedExistingAssetId]
  );
  const isCrossBranchAssetSelected = Boolean(
    selectedInventoryAsset &&
      selectedInventoryAsset.branchId &&
      selectedInventoryAsset.branchId !== targetBranchId
  );

  // If no matching inventory stock exists for selected type in this branch, default smoothly to quick_register when switching type
  useEffect(() => {
    if (!physical) return;
    const hasCategoryStock = assets.some(
      (a) =>
        a.status === 'Available' &&
        a.category === targetCategory &&
        (allowCrossBranchTransfer || a.branchId === targetBranchId)
    );
    if (!hasCategoryStock && !selectedExistingAssetId) {
      setSourceMode('quick_register');
    } else if (hasCategoryStock && !selectedExistingAssetId) {
      setSourceMode('inventory');
    }
  }, [assetType, physical, targetCategory, assets, allowCrossBranchTransfer, targetBranchId]);

  const handleSelectExistingAsset = (asset: AssetRecord) => {
    setSelectedExistingAssetId(asset.id);
    setAssetName(asset.name);
    setAssetCode(asset.assetTag);
    setSerialNumber(asset.serialNo);
    setCondition(mapAssetConditionToProvisionedCondition(asset.condition));
    setDamagedOverrideConfirmed(false);
    setSpecs((prev) => ({
      ...prev,
      brand: asset.manufacturer || prev.brand,
      model: asset.modelNo || prev.model,
    }));
  };

  const requiresDamageGuard =
    physical && condition === 'Damaged' && (status === 'Issued' || status === 'Active');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (physical && sourceMode === 'inventory' && !selectedExistingAssetId) {
      showToast(
        'error',
        'Select an available asset from Asset Inventory or switch to Quick-Register New Asset.',
        'Asset Selection Required'
      );
      return;
    }

    if (assetType === 'Company Email') {
      const emailVal = (specs.emailAddress || assetName).trim();
      if (!emailVal || !emailVal.includes('@')) {
        showToast('error', 'Please enter a valid company email address.', 'Validation Error');
        return;
      }
    } else if (!assetName.trim()) {
      showToast('error', 'Please enter an Asset Name / Model description.', 'Validation Error');
      return;
    }

    if (requiresDamageGuard && !damagedOverrideConfirmed) {
      showToast(
        'warning',
        'Issuing a Damaged asset requires explicit confirmation before proceeding.',
        'Condition Guard Active'
      );
      return;
    }

    if (isCrossBranchAssetSelected && !crossBranchTransferReason.trim()) {
      showToast(
        'error',
        'Please enter an authorized Inter-Branch Asset Transfer reason when assigning an asset from another branch.',
        'Inter-Branch Transfer Reason Required'
      );
      return;
    }

    const sanitizedSpecs: ProvisionedAssetSpecifications = { ...specs };
    if (assetType === 'Company Email') {
      sanitizedSpecs.emailAddress = (specs.emailAddress || assetName).trim();
      sanitizedSpecs.createdDate = specs.createdDate || assignedDate;
    }

    const ok = provisionEmployeeAsset(employee.id, {
      assetType,
      existingAssetId:
        physical && sourceMode === 'inventory' ? selectedExistingAssetId : undefined,
      assetName:
        assetType === 'Company Email'
          ? sanitizedSpecs.emailAddress || assetName.trim()
          : assetName.trim(),
      assetCode: assetCode.trim() || undefined,
      serialNumber:
        serialNumber.trim() ||
        specs.simIccid?.trim() ||
        specs.imei1?.trim() ||
        specs.cardNumber?.trim() ||
        undefined,
      quantity,
      assignedDate,
      issuedTime,
      condition,
      status,
      accessories: accessories.trim() || undefined,
      remarks: remarks.trim() || undefined,
      specifications: sanitizedSpecs,
      authorizeCrossBranchTransfer: isCrossBranchAssetSelected && allowCrossBranchTransfer,
      transferReason: isCrossBranchAssetSelected ? crossBranchTransferReason.trim() : undefined,
    });

    if (ok) {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden my-6">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <PackagePlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Provision Company Asset / Resource
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Canonical Employee & Asset Master linked provisioning
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-5 text-xs max-h-[80vh] overflow-y-auto">
          {/* Locked Canonical Employee Banner */}
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                Target Employee (Locked to Canonical Record)
              </span>
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                {employee.fullName}
              </span>{' '}
              <span className="font-mono text-emerald-600 dark:text-emerald-400 font-semibold">
                ({employee.id})
              </span>
            </div>
            <div className="text-right text-[11px] text-slate-500 dark:text-slate-400">
              <div>{employee.designation} · {employee.department}</div>
              <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                Assigned Branch: {assignedBranchId ? getBranchNameById(assignedBranchId) : employee.branchName}
              </div>
            </div>
          </div>

          {/* Asset Type & Status Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Asset / Resource Type *
              </label>
              <select
                aria-label="Asset Type"
                value={assetType}
                onChange={(e) => {
                  const nextType = e.target.value as ProvisioningAssetType;
                  setAssetType(nextType);
                  setSelectedExistingAssetId('');
                  if (nextType === 'Company Email') {
                    setAssetName(employee.officialEmail || employee.email || '');
                  } else {
                    setAssetName('');
                  }
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
              >
                {PROVISIONING_ASSET_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Initial Status *
              </label>
              <select
                aria-label="Initial Status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ProvisionedAssetStatus)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium"
              >
                <option value="Issued">Issued (Handover to Employee)</option>
                <option value="Active">Active (In Use)</option>
                <option value="Reserved">Reserved (Ready for Collection)</option>
                <option value="Requested">Requested (Procurement Pending)</option>
              </select>
            </div>
          </div>

          {/* Physical Asset Source Toggle: Asset Inventory Picker vs Quick-Register Inline */}
          {physical && (
            <div className="space-y-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/30">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Laptop className="w-3.5 h-3.5 text-emerald-500" />
                  Asset Master Source ({targetCategory})
                </span>
                <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSourceMode('inventory')}
                    className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                      sourceMode === 'inventory'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                    }`}
                  >
                    Select from Asset Inventory
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSourceMode('quick_register');
                      setSelectedExistingAssetId('');
                    }}
                    className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                      sourceMode === 'quick_register'
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                    }`}
                  >
                    + Quick-Register New Asset
                  </button>
                </div>
              </div>

              {sourceMode === 'inventory' ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="text-slate-600 dark:text-slate-300">
                      Showing stock for branch:{' '}
                      <strong className="text-emerald-700 dark:text-emerald-400">
                        {getBranchNameById(targetBranchId)}
                      </strong>
                    </span>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700 dark:text-slate-300 font-medium">
                      <input
                        type="checkbox"
                        checked={allowCrossBranchTransfer}
                        onChange={(e) => {
                          setAllowCrossBranchTransfer(e.target.checked);
                          if (!e.target.checked && isCrossBranchAssetSelected) {
                            setSelectedExistingAssetId('');
                          }
                        }}
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      Allow Authorized Inter-Branch Asset Transfer
                    </label>
                  </div>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={inventorySearch}
                      onChange={(e) => setInventorySearch(e.target.value)}
                      placeholder="Search available Asset Master stock by name, tag, model or serial..."
                      className="w-full pl-8 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="max-h-36 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                    {availableInventoryAssets.length === 0 ? (
                      <div className="p-3 text-center text-slate-500">
                        No matching available stock in {getBranchNameById(targetBranchId)} Asset Inventory.{' '}
                        <button
                          type="button"
                          onClick={() => setSourceMode('quick_register')}
                          className="text-emerald-600 dark:text-emerald-400 font-semibold underline"
                        >
                          Quick-Register New Asset
                        </button>
                      </div>
                    ) : (
                      availableInventoryAssets.map((ast) => {
                        const isSelected = selectedExistingAssetId === ast.id;
                        const astBranchId = ast.branchId;
                        const isOtherBranch = astBranchId && astBranchId !== targetBranchId;
                        return (
                          <button
                            key={ast.id}
                            type="button"
                            onClick={() => handleSelectExistingAsset(ast)}
                            className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 transition-colors ${
                              isSelected
                                ? 'bg-emerald-50 dark:bg-emerald-950/40'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-white truncate">
                                {ast.name} ·{' '}
                                <span className="font-mono text-emerald-600 dark:text-emerald-400">
                                  {ast.assetTag}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono truncate">
                                {ast.category} · {getBranchNameById(astBranchId)} · Model: {ast.modelNo} · S/N: {ast.serialNo}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {isOtherBranch && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                  Inter-Branch ({getBranchNameById(astBranchId)})
                                </span>
                              )}
                              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                                {ast.condition || 'Good'}
                              </span>
                              {isSelected && <CheckCircle2 className="w-4 h-4 text-emerald-600" />}
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                  {isCrossBranchAssetSelected && (
                    <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 space-y-1.5">
                      <div className="text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                        Inter-Branch Asset Transfer Authorization ({getBranchNameById(selectedInventoryAsset?.branchId)} → {getBranchNameById(targetBranchId)})
                      </div>
                      <input
                        type="text"
                        required
                        value={crossBranchTransferReason}
                        onChange={(e) => setCrossBranchTransferReason(e.target.value)}
                        placeholder="Enter reason for transferring this asset across branches..."
                        className="w-full px-2.5 py-1.5 rounded border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-xs"
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-lg px-3 py-2">
                  Quick-Register automatically creates a canonical record in <strong>Asset Inventory</strong> and links it to {employee.fullName} ({employee.id}) in one step.
                </div>
              )}
            </div>
          )}

          {/* Core Asset Identification Fields */}
          {assetType !== 'Company Email' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Asset Name / Description *
                </label>
                <input
                  type="text"
                  required
                  value={assetName}
                  onChange={(e) => setAssetName(e.target.value)}
                  placeholder={
                    assetType === 'Laptop'
                      ? 'e.g. Dell Latitude 5440 Business Laptop'
                      : assetType === 'SIM Card'
                      ? 'e.g. Airtel Corporate 5G SIM'
                      : assetType === 'ID Card'
                      ? 'e.g. ZKC Official Employee ID Card'
                      : `e.g. Corporate ${assetType}`
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Quantity
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Asset ID / Tag
                </label>
                <input
                  type="text"
                  value={assetCode}
                  onChange={(e) => setAssetCode(e.target.value)}
                  placeholder="e.g. LAP-0042 (auto if blank)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Serial Number / Identifier
                </label>
                <input
                  type="text"
                  value={serialNumber}
                  onChange={(e) => setSerialNumber(e.target.value)}
                  placeholder="Serial Number / Service Tag / Card ID"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                />
              </div>
            </div>
          )}

          {/* Category-Specific Fields */}
          {(assetType === 'Laptop' || assetType === 'Desktop') && (
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Laptop className="w-3.5 h-3.5 text-blue-500" />
                {assetType} Technical Specifications
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  placeholder="Brand (e.g. Dell, Lenovo)"
                  value={specs.brand || ''}
                  onChange={(e) => setSpecs((p) => ({ ...p, brand: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <input
                  type="text"
                  placeholder="Model (e.g. Latitude 5440)"
                  value={specs.model || ''}
                  onChange={(e) => setSpecs((p) => ({ ...p, model: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <input
                  type="text"
                  placeholder="Hostname (e.g. ZKC-LAP-1003)"
                  value={specs.hostname || ''}
                  onChange={(e) => setSpecs((p) => ({ ...p, hostname: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                />
                <input
                  type="text"
                  placeholder="Processor (e.g. Intel i7 13th Gen)"
                  value={specs.processor || ''}
                  onChange={(e) => setSpecs((p) => ({ ...p, processor: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <input
                  type="text"
                  placeholder="RAM / Storage (e.g. 16GB / 512GB SSD)"
                  value={specs.ram || ''}
                  onChange={(e) => setSpecs((p) => ({ ...p, ram: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <input
                  type="text"
                  placeholder="OS (e.g. Windows 11 Pro)"
                  value={specs.os || ''}
                  onChange={(e) => setSpecs((p) => ({ ...p, os: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
            </div>
          )}

          {assetType === 'SIM Card' && (
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-emerald-500" />
                SIM Card Telecom Details
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Corporate Mobile Number (e.g. +91 98450 22103)"
                  value={specs.mobileNumber || ''}
                  onChange={(e) => setSpecs((p) => ({ ...p, mobileNumber: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                />
                <input
                  type="text"
                  placeholder="SIM Number / ICCID (19-20 digits)"
                  value={specs.simIccid || ''}
                  onChange={(e) => setSpecs((p) => ({ ...p, simIccid: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                />
                <input
                  type="text"
                  placeholder="Telecom Provider (e.g. Airtel / Jio Corporate)"
                  value={specs.telecomProvider || ''}
                  onChange={(e) => setSpecs((p) => ({ ...p, telecomProvider: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <input
                  type="text"
                  placeholder="Plan (e.g. Corporate Unlimited 5G)"
                  value={specs.plan || ''}
                  onChange={(e) => setSpecs((p) => ({ ...p, plan: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Activation Date</label>
                  <input
                    type="date"
                    value={specs.activationDate || assignedDate}
                    onChange={(e) => setSpecs((p) => ({ ...p, activationDate: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {assetType === 'Mobile Phone' && (
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Smartphone className="w-3.5 h-3.5 text-blue-500" />
                Company Mobile Phone Details
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Brand (e.g. Samsung, Apple)"
                  value={specs.brand || ''}
                  onChange={(e) => setSpecs((p) => ({ ...p, brand: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <input
                  type="text"
                  placeholder="Model (e.g. Galaxy A55 5G)"
                  value={specs.model || ''}
                  onChange={(e) => setSpecs((p) => ({ ...p, model: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                <input
                  type="text"
                  placeholder="IMEI 1"
                  value={specs.imei1 || ''}
                  onChange={(e) => setSpecs((p) => ({ ...p, imei1: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                />
                <input
                  type="text"
                  placeholder="IMEI 2 (Optional)"
                  value={specs.imei2 || ''}
                  onChange={(e) => setSpecs((p) => ({ ...p, imei2: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                />
                <input
                  type="text"
                  placeholder="Phone Number (Optional)"
                  value={specs.phoneNumber || ''}
                  onChange={(e) => setSpecs((p) => ({ ...p, phoneNumber: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                />
              </div>
            </div>
          )}

          {(assetType === 'ID Card' || assetType === 'Access Card') && (
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="font-bold text-slate-800 dark:text-slate-200">
                {assetType} Identification Details
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder={assetType === 'ID Card' ? 'Employee ID Card Number' : 'Access Card / RFID Number'}
                  value={specs.cardNumber || ''}
                  onChange={(e) => setSpecs((p) => ({ ...p, cardNumber: e.target.value }))}
                  className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                />
                {assetType === 'Access Card' && (
                  <input
                    type="text"
                    placeholder="Access Level (e.g. Office + Lab + Showroom)"
                    value={specs.accessLevel || ''}
                    onChange={(e) => setSpecs((p) => ({ ...p, accessLevel: e.target.value }))}
                    className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                )}
              </div>
            </div>
          )}

          {assetType === 'Company Email' && (
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-blue-500" />
                  Company Email Provisioning
                </span>
                <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800">
                  Zero Password Storage Policy
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Official Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={specs.emailAddress || ''}
                    onChange={(e) => {
                      setSpecs((p) => ({ ...p, emailAddress: e.target.value }));
                      setAssetName(e.target.value);
                    }}
                    placeholder="employee@zkcindia.com"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Email Provider
                  </label>
                  <select
                    value={specs.emailProvider || 'Microsoft 365'}
                    onChange={(e) => setSpecs((p) => ({ ...p, emailProvider: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  >
                    <option value="Microsoft 365">Microsoft 365</option>
                    <option value="Google Workspace">Google Workspace</option>
                    <option value="ZKC Corporate Mail">ZKC Corporate Mail</option>
                  </select>
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                Security Notice: Email credentials and passwords are never collected or stored in HRMS.
              </p>
            </div>
          )}

          {assetType === 'Company Vehicle' && (
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="font-bold text-slate-800 dark:text-slate-200">Vehicle Registration</div>
              <input
                type="text"
                placeholder="Registration Number (e.g. KA-01-MN-4421)"
                value={specs.vehicleNumber || ''}
                onChange={(e) => setSpecs((p) => ({ ...p, vehicleNumber: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
              />
            </div>
          )}

          {/* Handover Details */}
          <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="font-bold text-slate-800 dark:text-slate-200">
              Handover Details & Condition
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Issued Date *
                </label>
                <input
                  type="date"
                  required
                  value={assignedDate}
                  onChange={(e) => setAssignedDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Issued Time
                </label>
                <input
                  type="text"
                  value={issuedTime}
                  onChange={(e) => setIssuedTime(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Asset Condition *
                </label>
                <select
                  aria-label="Asset Condition"
                  value={condition}
                  onChange={(e) => {
                    setCondition(e.target.value as ProvisionedAssetCondition);
                    setDamagedOverrideConfirmed(false);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-medium"
                >
                  {PROVISIONED_ASSET_CONDITIONS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
              <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <span className="text-slate-400 block">Issued By</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {issuedByLabel}
                </span>
              </div>
              <div className="px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <span className="text-slate-400 block">Received By</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {employee.fullName} ({employee.id})
                </span>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Accessories Included
              </label>
              <input
                type="text"
                value={accessories}
                onChange={(e) => setAccessories(e.target.value)}
                placeholder="e.g. Charger, Laptop Bag, USB-C Dock, Lanyard, SIM Ejector"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Remarks / Handover Notes
              </label>
              <textarea
                rows={2}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Optional handover remarks, configuration notes, or special instructions..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
            </div>
          </div>

          {/* Condition Guard for Damaged Assets */}
          {requiresDamageGuard && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 space-y-2">
              <div className="flex items-start gap-2 text-rose-700 dark:text-rose-300 font-bold">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>Condition Guard Warning: Asset Marked as Damaged</span>
              </div>
              <p className="text-[11px] text-rose-600 dark:text-rose-400">
                Issuing a damaged asset to a probation employee is restricted. Inspect or repair the item first, or confirm explicit exception approval below.
              </p>
              <label className="flex items-center gap-2 text-xs font-semibold text-rose-800 dark:text-rose-200 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={damagedOverrideConfirmed}
                  onChange={(e) => setDamagedOverrideConfirmed(e.target.checked)}
                  className="rounded border-rose-400 text-rose-600 focus:ring-rose-500"
                />
                I confirm issuing this Damaged asset with documented condition remarks
              </label>
            </div>
          )}

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={requiresDamageGuard && !damagedOverrideConfirmed}
              className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold shadow-xs flex items-center gap-1.5"
            >
              {requiresDamageGuard && !damagedOverrideConfirmed && (
                <AlertTriangle className="w-3.5 h-3.5" />
              )}
              Save & Provision Asset
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
