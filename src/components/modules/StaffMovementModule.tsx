import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { AccessDeniedView } from './RoleDashboardView';
import {
  GatePassItem,
  GatePassOutCondition,
  GatePassOutTimeMode,
  GatePassProofPhoto,
  GatePassPurpose,
  GatePassReturnCondition,
  GatePassToolPhoto,
  StaffMovementPass,
} from '../../types/hrms';
import {
  formatCurrentSystemTime12h,
  isBranchVisitPurpose,
  isGpsRequiredForPurpose,
  parseTimeToMinutes,
  resolveGatePassApprover,
} from '../../utils/attendanceEngine';
import {
  getBranchNameById,
  resolveBranchIdFromName,
} from '../../utils/branchMaster';
import {
  DoorOpen,
  Plus,
  Search,
  Check,
  XCircle,
  Ban,
  LogOut,
  LogIn,
  X,
  AlertTriangle,
  Clock,
  Package,
  Trash2,
  Eye,
  Upload,
  History,
  Camera,
  ShieldCheck,
  Wrench,
  MapPin,
  Navigation,
} from 'lucide-react';
import { DigitalSignaturePad } from '../common/DigitalSignaturePad';
import { GatePassLiveMap } from './GatePassLiveMap';

// Canonical Gate Pass Movement Types (Branch Visit + Customer Visit = Live Location Enabled; Personal Visit = Disabled)
const GATE_PASS_PURPOSES: GatePassPurpose[] = [
  'Personal Visit',
  'Customer Visit',
  'Branch Visit',
  'Showroom / Branch-to-Branch Visit',
];

const OFFLINE_GPS_QUEUE_KEY = 'zkc_hrms_gp_offline_gps_queue_v1';

interface QueuedGpsPoint {
  gatePassId: string;
  latitude: number;
  longitude: number;
  accuracy: number;
  timestamp: string;
}

const formatGpsTimeDisplay = (isoOrStr?: string): string => {
  if (!isoOrStr) return '—';
  const dt = new Date(isoOrStr);
  if (Number.isNaN(dt.getTime())) return isoOrStr;
  return formatCurrentSystemTime12h(dt);
};

export const StaffMovementModule: React.FC = () => {
  const {
    staffMovements,
    employees,
    branches,
    electricalTools,
    attendanceRules,
    createStaffMovement,
    approveMovementDirect,
    rejectMovementDirect,
    cancelMovement,
    startMovementOut,
    recordGatePassLocationPoint,
    updateGatePassGpsStatus,
    updateGatePassItems,
    confirmMovementReturnVerification,
    verifyGatePassBySuperAdmin,
    resolveGatePassVerificationIssue,
    uploadGatePassProof,
    setActiveModule,
    showToast,
  } = useHRMS();

  const {
    can,
    effectiveRole,
    roleGroup,
    dataScope,
    currentEmployee,
    scopedEmployees,
    isEmployeeInScope,
    isOwnRecord,
  } = useRbac();

  const canViewModule = can('staff_movement', 'view');
  const canCreatePass = can('staff_movement', 'create');
  const canApprovePass =
    roleGroup === 'super_admin' && can('staff_movement', 'approve');
  const canRejectPass =
    roleGroup === 'super_admin' && can('staff_movement', 'reject');
  const canManagePass =
    roleGroup === 'super_admin' && can('staff_movement', 'manage');

  const canCreateOwnPass =
    roleGroup !== 'employee' &&
    canCreatePass &&
    Boolean(currentEmployee || employees.length > 0);

  const canSelectBranchEmployee =
    roleGroup !== 'employee' && canCreatePass;

  const availableEmployees = useMemo(
    () => (dataScope === 'self' || dataScope === 'team' ? scopedEmployees : employees),
    [dataScope, scopedEmployees, employees]
  );

  const creatableBranchEmployees = useMemo(() => {
    const activeInScope = availableEmployees.filter((e) => e.status === 'Active');
    const pool = activeInScope.length > 0 ? activeInScope : availableEmployees;
    if (dataScope === 'team' && currentEmployee) {
      const staffOnly = pool.filter((e) => e.id !== currentEmployee.id);
      if (staffOnly.length > 0) return staffOnly;
    }
    return pool;
  }, [availableEmployees, dataScope, currentEmployee]);

  const [isNewPassOpen, setIsNewPassOpen] = useState(false);
  const [viewPassId, setViewPassId] = useState<string | null>(null);
  const [verifyModalPassId, setVerifyModalPassId] = useState<string | null>(null);
  const [verifyModalRemarks, setVerifyModalRemarks] = useState('');
  const [verifyModalError, setVerifyModalError] = useState<string | null>(null);
  const [saVerifyRemarks, setSaVerifyRemarks] = useState('');
  const [saVerifyError, setSaVerifyError] = useState<string | null>(null);
  const [resolveRemarks, setResolveRemarks] = useState('');
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [manageToolsTarget, setManageToolsTarget] = useState<StaffMovementPass | null>(null);
  const [manageToolsDraft, setManageToolsDraft] = useState<GatePassItem[]>([]);
  const [manageToolsError, setManageToolsError] = useState<string | null>(null);
  const [returnTarget, setReturnTarget] = useState<StaffMovementPass | null>(null);
  const [rvActualReturnTime, setRvActualReturnTime] = useState('');
  const [rvActualReturnDate, setRvActualReturnDate] = useState('');
  const [rvReturnedBy, setRvReturnedBy] = useState('');
  const [rvReturnRemarks, setRvReturnRemarks] = useState('');
  const [rvVisitCompleted, setRvVisitCompleted] = useState<'Yes' | 'No'>('Yes');
  const [rvVisitOutcomeNotes, setRvVisitOutcomeNotes] = useState('');
  const [rvError, setRvError] = useState<string | null>(null);
  const [rvItems, setRvItems] = useState<
    Array<{
      itemId: string;
      toolId?: string;
      toolAssetCode?: string;
      itemName: string;
      takenQuantity: number;
      outCondition: string;
      outRemarks?: string;
      outPhoto?: GatePassToolPhoto;
      returnedQuantity: number;
      returnCondition: GatePassReturnCondition;
      returnRemarks: string;
      returnPhoto?: GatePassToolPhoto;
    }>
  >([]);
  const [rejectTarget, setRejectTarget] = useState<StaffMovementPass | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState('');
  const [approveTarget, setApproveTarget] = useState<StaffMovementPass | null>(null);
  const [approveRemarksInput, setApproveRemarksInput] = useState('');
  const [approveProofPhoto, setApproveProofPhoto] = useState<GatePassProofPhoto | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [filterBranchId, setFilterBranchId] = useState('all');
  const [filterEmpId, setFilterEmpId] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterTrackingStatus, setFilterTrackingStatus] = useState('all');
  const [filterPurpose, setFilterPurpose] = useState('all');
  const [filterDate, setFilterDate] = useState('');
  const [securityDeniedBanner, setSecurityDeniedBanner] = useState<string | null>(null);

  // Create Gate Pass Form State
  const [employeeId, setEmployeeId] = useState(
    currentEmployee?.id || availableEmployees[0]?.id || ''
  );
  const [movementDate, setMovementDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [purpose, setPurpose] = useState<GatePassPurpose>('Personal Visit');
  const [outTimeMode, setOutTimeMode] = useState<GatePassOutTimeMode>(
    attendanceRules.gatePassSettings.outTimeMode
  );
  const [manualOutTime, setManualOutTime] = useState('');
  const [liveNowDisplay, setLiveNowDisplay] = useState(() =>
    formatCurrentSystemTime12h(new Date())
  );
  const [expectedReturnTime, setExpectedReturnTime] = useState('');
  const [reason, setReason] = useState('');
  const [remarks, setRemarks] = useState('');
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [approverEmployeeId, setApproverEmployeeId] = useState('');

  // Customer Visit fields
  const [customerName, setCustomerName] = useState('');
  const [customerContact, setCustomerContact] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [billInvoiceNumber, setBillInvoiceNumber] = useState('');
  const [salesOrderNumber, setSalesOrderNumber] = useState('');

  // Branch Visit fields
  const [sourceBranchId, setSourceBranchId] = useState('');
  const [destinationBranchId, setDestinationBranchId] = useState('');

  // Location Access Required Modal State
  const [gpsPermissionTarget, setGpsPermissionTarget] = useState<StaffMovementPass | null>(null);
  const [gpsPermissionError, setGpsPermissionError] = useState<string | null>(null);
  const [gpsRequesting, setGpsRequesting] = useState(false);

  // Active watchPosition refs
  const watchIdRef = useRef<number | null>(null);
  const watchedGatePassIdRef = useRef<string | null>(null);

  // Items / Tools Taken
  const [itemsTaken, setItemsTaken] = useState<GatePassItem[]>([]);
  const [draftProofPhoto, setDraftProofPhoto] = useState<GatePassProofPhoto | null>(null);
  const [signatureData, setSignatureData] = useState<string | null>(null);
  const [showSignaturePad, setShowSignaturePad] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const canonicalBranches = useMemo(
    () =>
      branches
        .filter((b) => b.status === 'Active')
        .map((b) => ({
          branchId: b.branchId || b.id,
          branchName: b.name,
          branchCode: b.code || b.branchId || b.id,
        })),
    [branches]
  );

  useEffect(() => {
    setOutTimeMode(attendanceRules.gatePassSettings.outTimeMode);
  }, [attendanceRules.gatePassSettings.outTimeMode]);

  useEffect(() => {
    if (!isNewPassOpen) return;
    setLiveNowDisplay(formatCurrentSystemTime12h(new Date()));
    const timer = window.setInterval(() => {
      setLiveNowDisplay(formatCurrentSystemTime12h(new Date()));
    }, 15000);
    return () => window.clearInterval(timer);
  }, [isNewPassOpen]);

  useEffect(() => {
    if (roleGroup === 'employee') {
      if (currentEmployee?.id && employeeId !== currentEmployee.id) {
        setEmployeeId(currentEmployee.id);
      }
    } else {
      const isValidSelection = creatableBranchEmployees.some((e) => e.id === employeeId);
      if (!isValidSelection && creatableBranchEmployees[0]?.id) {
        setEmployeeId(creatableBranchEmployees[0].id);
      }
    }
  }, [roleGroup, currentEmployee, employeeId, creatableBranchEmployees]);

  const selectedEmployee = useMemo(
    () =>
      roleGroup === 'employee'
        ? currentEmployee || employees.find((e) => e.id === employeeId)
        : creatableBranchEmployees.find((e) => e.id === employeeId) ||
          creatableBranchEmployees[0] ||
          employees.find((e) => e.id === employeeId) ||
          currentEmployee,
    [roleGroup, currentEmployee, employees, creatableBranchEmployees, employeeId]
  );

  useEffect(() => {
    if (!selectedEmployee) return;
    // Always route Gate Pass approvals to Super Administrator (HR and Manager cannot approve)
    const resolved = resolveGatePassApprover(
      selectedEmployee,
      employees,
      attendanceRules.gatePassSettings
    );
    setApproverEmployeeId(resolved.approverEmployeeId);
    const empBranchId =
      selectedEmployee.branchId ||
      resolveBranchIdFromName(selectedEmployee.branch) ||
      canonicalBranches[0]?.branchId ||
      '';
    setSourceBranchId(empBranchId);
  }, [
    selectedEmployee,
    employees,
    attendanceRules.gatePassSettings,
    canonicalBranches,
  ]);

  const eligibleApprovers = useMemo(() => {
    const superAdmins = employees.filter(
      (e) =>
        e.id !== (selectedEmployee?.id || employeeId) &&
        (e.hrmsRole === 'super_admin' ||
          e.hrmsRole === 'managing_director' ||
          e.id === 'EMP-1001' ||
          /super\s*admin|managing\s*director/i.test(e.designation || ''))
    );
    if (superAdmins.length > 0) return superAdmins;
    return employees.filter((e) => e.id === 'EMP-1001' || e.hrmsRole === 'super_admin');
  }, [employees, selectedEmployee, employeeId]);

  const resetForm = () => {
    setPurpose('Personal Visit');
    setOutTimeMode(attendanceRules.gatePassSettings.outTimeMode);
    setManualOutTime('');
    setLiveNowDisplay(formatCurrentSystemTime12h(new Date()));
    setExpectedReturnTime('');
    setReason('');
    setRemarks('');
    setVehicleNumber('');
    setCustomerName('');
    setCustomerContact('');
    setCustomerAddress('');
    setCompanyName('');
    setBillInvoiceNumber('');
    setSalesOrderNumber('');
    const defaultFromId =
      selectedEmployee?.branchId ||
      resolveBranchIdFromName(selectedEmployee?.branch) ||
      canonicalBranches[0]?.branchId ||
      '';
    setSourceBranchId(defaultFromId);
    setDestinationBranchId('');
    setItemsTaken([]);
    setDraftProofPhoto(null);
    setSignatureData(null);
    setShowSignaturePad(false);
    setFormError(null);
  };

  // Offline GPS queue helpers (internal persistence)
  const enqueueOfflineGpsPoint = useCallback((point: QueuedGpsPoint) => {
    try {
      const raw = localStorage.getItem(OFFLINE_GPS_QUEUE_KEY);
      const list: QueuedGpsPoint[] = raw ? JSON.parse(raw) : [];
      list.push(point);
      localStorage.setItem(OFFLINE_GPS_QUEUE_KEY, JSON.stringify(list));
    } catch {
      // ignore storage errors
    }
  }, []);

  const flushOfflineGpsQueue = useCallback(() => {
    try {
      const raw = localStorage.getItem(OFFLINE_GPS_QUEUE_KEY);
      if (!raw) return;
      const list: QueuedGpsPoint[] = JSON.parse(raw);
      if (!Array.isArray(list) || list.length === 0) return;
      localStorage.removeItem(OFFLINE_GPS_QUEUE_KEY);
      list.forEach((pt) => {
        recordGatePassLocationPoint({
          gatePassId: pt.gatePassId,
          latitude: pt.latitude,
          longitude: pt.longitude,
          accuracy: pt.accuracy,
          timestamp: pt.timestamp,
          forceRecord: true,
        });
      });
    } catch {
      // ignore storage errors
    }
  }, [recordGatePassLocationPoint]);

  useEffect(() => {
    const onOnline = () => flushOfflineGpsQueue();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [flushOfflineGpsQueue]);

  // Active Out Gate Pass requiring live location tracking
  const activeOwnGpsOutPass = useMemo(() => {
    const ownActive = currentEmployee
      ? staffMovements.find(
          (m) =>
            m.employeeId === currentEmployee.id &&
            (m.status === 'Out' || m.status === 'Out of Office' || m.status === 'Overdue') &&
            isGpsRequiredForPurpose(m.purpose)
        )
      : null;
    if (ownActive) return ownActive;
    return (
      staffMovements.find(
        (m) =>
          (m.status === 'Out' || m.status === 'Out of Office' || m.status === 'Overdue') &&
          isGpsRequiredForPurpose(m.purpose) &&
          (isEmployeeInScope(m.employeeId, m.employeeName) ||
            (currentEmployee?.branchId &&
              (m.branchId === currentEmployee.branchId ||
                m.sourceBranchId === currentEmployee.branchId)))
      ) || null
    );
  }, [staffMovements, currentEmployee, isEmployeeInScope]);

  const stopActiveGpsWatch = useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }
    watchIdRef.current = null;
    watchedGatePassIdRef.current = null;
  }, []);

  const formatGeolocationError = useCallback((err?: GeolocationPositionError | null): string => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return 'Location services are not supported by this browser.';
    }
    const rawMsg = err?.message || '';
    if (/permissions policy|feature policy|disabled in this document/i.test(rawMsg)) {
      return 'Location services are not supported by this browser.';
    }
    if (err?.code === 1) {
      return 'Location permission denied. Please allow location access and try again.';
    }
    if (err?.code === 2) {
      return 'Location unavailable.';
    }
    if (err?.code === 3) {
      return 'Location request timed out. Please try again.';
    }
    return 'Location unavailable.';
  }, []);

  const requestBrowserCurrentPosition = useCallback(
    (
      onSuccess: (position: GeolocationPosition) => void,
      onError: (error: GeolocationPositionError | null) => void
    ) => {
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        onError(null);
        return;
      }

      try {
        navigator.geolocation.getCurrentPosition(
          (pos) => onSuccess(pos),
          (highAccErr) => {
            if (
              highAccErr.code === 1 ||
              /permissions policy|feature policy|disabled in this document/i.test(
                highAccErr.message || ''
              )
            ) {
              onError(highAccErr);
              return;
            }
            navigator.geolocation.getCurrentPosition(
              (fallbackPos) => onSuccess(fallbackPos),
              (fallbackErr) => onError(fallbackErr),
              { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 }
            );
          },
          { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
        );
      } catch {
        onError(null);
      }
    },
    []
  );

  // Manage real browser watchPosition ONLY while an active 'Out' Branch/Customer Visit pass is open
  useEffect(() => {
    if (!activeOwnGpsOutPass) {
      stopActiveGpsWatch();
      return;
    }
    if (watchedGatePassIdRef.current === activeOwnGpsOutPass.id && watchIdRef.current !== null) {
      return;
    }

    stopActiveGpsWatch();

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      updateGatePassGpsStatus(
        activeOwnGpsOutPass.id,
        'Temporarily Unavailable',
        'Location services are not supported by this browser.'
      );
      return;
    }

    const passId = activeOwnGpsOutPass.id;
    watchedGatePassIdRef.current = passId;
    let usingLowAccuracyFallback = false;

    const handleWatchSuccess = (pos: GeolocationPosition) => {
      const tsIso = new Date(pos.timestamp || Date.now()).toISOString();
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const acc = pos.coords.accuracy;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        enqueueOfflineGpsPoint({
          gatePassId: passId,
          latitude: lat,
          longitude: lng,
          accuracy: acc,
          timestamp: tsIso,
        });
        return;
      }

      flushOfflineGpsQueue();
      recordGatePassLocationPoint({
        gatePassId: passId,
        latitude: lat,
        longitude: lng,
        accuracy: acc,
        timestamp: tsIso,
      });
    };

    const startWatch = (highAccuracy: boolean) => {
      try {
        const wId = navigator.geolocation.watchPosition(
          handleWatchSuccess,
          (err) => {
            if (highAccuracy && !usingLowAccuracyFallback && (err.code === 2 || err.code === 3)) {
              usingLowAccuracyFallback = true;
              if (watchIdRef.current !== null) {
                navigator.geolocation.clearWatch(watchIdRef.current);
              }
              startWatch(false);
              return;
            }
            updateGatePassGpsStatus(passId, 'Temporarily Unavailable', 'Live tracking stopped.');
          },
          highAccuracy
            ? { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 }
            : { enableHighAccuracy: false, maximumAge: 30000, timeout: 25000 }
        );
        watchIdRef.current = wId;
      } catch {
        updateGatePassGpsStatus(passId, 'Temporarily Unavailable', 'Live tracking stopped.');
      }
    };

    startWatch(true);

    return () => {
      stopActiveGpsWatch();
    };
  }, [
    activeOwnGpsOutPass,
    stopActiveGpsWatch,
    recordGatePassLocationPoint,
    updateGatePassGpsStatus,
    enqueueOfflineGpsPoint,
    flushOfflineGpsQueue,
  ]);

  const handleInitiateMarkOut = (pass: StaffMovementPass) => {
    if (pass.status !== 'Approved') {
      showToast('error', 'Gate Pass must be Approved before marking Out.', 'Approval Required');
      return;
    }
    if (!isGpsRequiredForPurpose(pass.purpose)) {
      startMovementOut(
        pass.id,
        undefined,
        currentEmployee
          ? { employeeId: currentEmployee.id, name: currentEmployee.fullName }
          : undefined
      );
      return;
    }
    setGpsPermissionTarget(pass);
    setGpsPermissionError(null);
    setGpsRequesting(false);
  };

  const handleConfirmAllowLocationAndStart = () => {
    if (!gpsPermissionTarget || gpsRequesting) return;
    setGpsPermissionError(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsPermissionError('Location services are not supported by this browser.');
      return;
    }

    setGpsRequesting(true);
    requestBrowserCurrentPosition(
      (position) => {
        setGpsRequesting(false);
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;
        const acc = position.coords.accuracy;
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          setGpsPermissionError('Location unavailable.');
          return;
        }
        const ok = startMovementOut(
          gpsPermissionTarget.id,
          undefined,
          currentEmployee
            ? { employeeId: currentEmployee.id, name: currentEmployee.fullName }
            : undefined,
          {
            latitude: lat,
            longitude: lng,
            accuracy: acc,
            timestamp: new Date(position.timestamp || Date.now()).toISOString(),
          }
        );
        if (ok) {
          setGpsPermissionTarget(null);
          setGpsPermissionError(null);
        }
      },
      (err) => {
        setGpsRequesting(false);
        setGpsPermissionError(formatGeolocationError(err));
      }
    );
  };

  const openNewPassModal = () => {
    resetForm();
    setIsNewPassOpen(true);
  };

  const addExistingTool = (toolId: string) => {
    if (!toolId) return;
    const tool = electricalTools.find((t) => t.id === toolId);
    if (!tool) {
      showToast('error', `Tool ${toolId} was not found in Tool Master.`, 'Tool Not Found');
      return;
    }
    if (tool.status !== 'Available') {
      showToast(
        'error',
        `${tool.name} (${tool.id}) is currently "${tool.status}" and unavailable.`,
        'Tool Unavailable'
      );
      return;
    }
    if (itemsTaken.some((it) => it.toolId === tool.id)) {
      showToast('warning', `${tool.name} (${tool.id}) is already added to this Gate Pass.`, 'Already Added');
      return;
    }
    const defaultCondition: GatePassOutCondition =
      tool.condition === 'Fair' ? 'Fair' : tool.condition === 'Damaged' ? 'Damaged' : 'Good';
    setItemsTaken((prev) => [
      ...prev,
      {
        id: `ITEM-${Date.now()}-${prev.length + 1}`,
        toolId: tool.id,
        toolAssetCode: tool.assetCode,
        toolCategory: tool.category,
        toolLocation: tool.currentLocation || 'Central Tool Crib',
        itemName: tool.name,
        quantity: 1,
        details: `${tool.brand} ${tool.modelNumber} · S/N: ${tool.serialNumber}`,
        condition: defaultCondition,
        remarks: '',
      },
    ]);
  };

  const addItemRow = () => {
    setItemsTaken((prev) => [
      ...prev,
      {
        id: `ITEM-${Date.now()}-${prev.length + 1}`,
        itemName: '',
        quantity: 1,
        details: '',
        condition: 'Good',
        remarks: '',
      },
    ]);
  };

  const updateItemRow = (idx: number, patch: Partial<GatePassItem>) => {
    setItemsTaken((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const removeItemRow = (idx: number) => {
    setItemsTaken((prev) => prev.filter((_, i) => i !== idx));
  };

  const readToolPhotoFile = (
    file: File | undefined,
    meta: { gatePassId: string; employeeId: string; toolId?: string; action: 'OUT' | 'RETURN' },
    onLoaded: (photo: GatePassToolPhoto) => void
  ) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('error', 'Only image files (PNG, JPG, WebP) are supported for tool photos.', 'Invalid File');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        showToast('error', 'Failed to read tool photo file.', 'Upload Error');
        return;
      }
      onLoaded({
        dataUrl,
        fileName: file.name,
        gatePassId: meta.gatePassId,
        employeeId: meta.employeeId,
        toolId: meta.toolId,
        action: meta.action,
        uploadedBy: currentEmployee?.fullName || effectiveRole,
        uploadedByEmployeeId: currentEmployee?.id,
        uploadedAt: new Date().toLocaleString(),
      });
    };
    reader.onerror = () => {
      showToast('error', 'Error reading image file.', 'Upload Error');
    };
    reader.readAsDataURL(file);
  };

  const readImageFile = (
    file: File | undefined,
    gatePassId: string,
    onLoaded: (photo: GatePassProofPhoto) => void
  ) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('error', 'Only image files (PNG, JPG, WebP) are supported for Gate Pass proof.', 'Invalid File');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        showToast('error', 'Failed to read proof photo file.', 'Upload Error');
        return;
      }
      onLoaded({
        dataUrl,
        fileName: file.name,
        uploadedBy: currentEmployee?.fullName || effectiveRole,
        uploadedByEmployeeId: currentEmployee?.id,
        uploadedAt: new Date().toLocaleString(),
        gatePassId,
      });
    };
    reader.onerror = () => {
      showToast('error', 'Error reading image file.', 'Upload Error');
    };
    reader.readAsDataURL(file);
  };

  // Resolve canonical employeeBranchId
  const resolvePassEmployeeBranchId = useCallback(
    (pass: StaffMovementPass): string => {
      const empRec = employees.find((e) => e.id === pass.employeeId);
      return (
        pass.employeeBranchId ||
        pass.branchId ||
        pass.sourceBranchId ||
        empRec?.branchId ||
        resolveBranchIdFromName(empRec?.branch || pass.branchName) ||
        ''
      );
    },
    [employees]
  );

  const managerOwnBranchId = useMemo(() => {
    if (!currentEmployee) return '';
    return currentEmployee.branchId || resolveBranchIdFromName(currentEmployee.branch) || '';
  }, [currentEmployee]);

  useEffect(() => {
    if (dataScope === 'team' && managerOwnBranchId && filterBranchId !== managerOwnBranchId) {
      setFilterBranchId(managerOwnBranchId);
    }
  }, [dataScope, managerOwnBranchId, filterBranchId]);

  const canAccessGatePassRecord = useCallback(
    (pass: StaffMovementPass): boolean => {
      if (!canViewModule) return false;
      if (
        roleGroup === 'super_admin' ||
        effectiveRole === 'super_admin' ||
        effectiveRole === 'managing_director'
      ) {
        return true;
      }
      if (roleGroup === 'hr_manager') {
        return dataScope === 'all' || dataScope === 'hr_company';
      }
      if (dataScope === 'self' || roleGroup === 'employee') {
        return Boolean(currentEmployee && pass.employeeId === currentEmployee.id);
      }
      if (dataScope === 'team' || roleGroup === 'manager') {
        const passEmpBranchId = resolvePassEmployeeBranchId(pass);
        if (managerOwnBranchId && passEmpBranchId) {
          return managerOwnBranchId === passEmpBranchId;
        }
        return isEmployeeInScope(pass.employeeId, pass.employeeName);
      }
      return false;
    },
    [
      canViewModule,
      roleGroup,
      effectiveRole,
      dataScope,
      currentEmployee,
      resolvePassEmployeeBranchId,
      managerOwnBranchId,
      isEmployeeInScope,
    ]
  );

  const scopedMovements = useMemo(
    () => staffMovements.filter((p) => canAccessGatePassRecord(p)),
    [staffMovements, canAccessGatePassRecord]
  );

  const canViewGpsTrackingForPass = useCallback(
    (pass: StaffMovementPass): boolean => {
      if (!canAccessGatePassRecord(pass)) return false;
      if (!isGpsRequiredForPurpose(pass.purpose)) return false;
      return true;
    },
    [canAccessGatePassRecord]
  );

  const openAuthorizedGatePassDetails = useCallback(
    (passIdOrPass: string | StaffMovementPass) => {
      const target =
        typeof passIdOrPass === 'string'
          ? staffMovements.find((m) => m.id === passIdOrPass || m.passNumber === passIdOrPass)
          : passIdOrPass;

      if (!target) {
        setSecurityDeniedBanner('Gate Pass record was not found.');
        return;
      }

      if (!canAccessGatePassRecord(target)) {
        const msg =
          dataScope === 'self' || roleGroup === 'employee'
            ? 'Access Denied: Employees cannot view another employee’s Gate Pass or live location.'
            : `Access Denied: Branch Managers (${managerOwnBranchId || 'Your Branch'}) cannot access Gate Pass records for another branch.`;
        setSecurityDeniedBanner(msg);
        setViewPassId(null);
        showToast('error', msg, 'Branch Security Enforced');
        return;
      }

      setSecurityDeniedBanner(null);
      setViewPassId(target.id);
      setSaVerifyRemarks(target.verificationRemarks || '');
      setSaVerifyError(null);
      setResolveRemarks(target.verificationResolutionRemarks || '');
      setResolveError(null);
    },
    [
      staffMovements,
      canAccessGatePassRecord,
      dataScope,
      roleGroup,
      managerOwnBranchId,
      showToast,
    ]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const qGatePassId = params.get('gatePassId') || params.get('trackGatePassId');
    const qEmployeeId = params.get('employeeId');
    const qBranchId = params.get('branchId');

    if (qBranchId && dataScope === 'team' && managerOwnBranchId && qBranchId !== managerOwnBranchId) {
      setSecurityDeniedBanner(
        `Access Denied: Branch Manager (${managerOwnBranchId}) cannot access records for branch ${qBranchId}.`
      );
      return;
    }

    if (qEmployeeId) {
      const targetEmp = employees.find((e) => e.id === qEmployeeId);
      if (dataScope === 'self' && currentEmployee && qEmployeeId !== currentEmployee.id) {
        setSecurityDeniedBanner(
          'Access Denied: Employees cannot access another employee’s Gate Pass.'
        );
        return;
      }
      if (dataScope === 'team' && managerOwnBranchId && targetEmp) {
        const empBranch = targetEmp.branchId || resolveBranchIdFromName(targetEmp.branch);
        if (empBranch && empBranch !== managerOwnBranchId) {
          setSecurityDeniedBanner(
            `Access Denied: Employee ${targetEmp.fullName} belongs to another branch.`
          );
          return;
        }
      }
    }

    if (qGatePassId) {
      const targetPass = staffMovements.find(
        (m) => m.id === qGatePassId || m.passNumber === qGatePassId
      );
      if (targetPass) {
        openAuthorizedGatePassDetails(targetPass);
      }
    }
  }, [
    staffMovements,
    employees,
    dataScope,
    currentEmployee,
    managerOwnBranchId,
    openAuthorizedGatePassDetails,
  ]);

  const canActAsApproverForPass = (pass: StaffMovementPass): boolean => {
    if (roleGroup !== 'super_admin') return false;
    if (!canApprovePass && !canRejectPass) return false;
    if (currentEmployee && pass.employeeId === currentEmployee.id) return false;
    return true;
  };

  const canConfirmOwnReturn = (pass: StaffMovementPass): boolean => {
    if (currentEmployee && pass.employeeId === currentEmployee.id) return true;
    return roleGroup === 'super_admin' && canManagePass && currentEmployee?.id !== pass.employeeId;
  };

  const openManageToolsModal = (pass: StaffMovementPass) => {
    const isOwner = Boolean(currentEmployee && pass.employeeId === currentEmployee.id);
    const isManagerForPass = canActAsApproverForPass(pass);
    if (!isOwner && !isManagerForPass) {
      showToast(
        'error',
        'Only the owning employee or their Branch Manager can attach or update tools on this Gate Pass.',
        'Permission Denied'
      );
      return;
    }
    setManageToolsTarget(pass);
    setManageToolsDraft((pass.itemsTaken || []).map((it) => ({ ...it })));
    setManageToolsError(null);
  };

  const addExistingToolToManage = (toolId: string) => {
    if (!toolId || !manageToolsTarget) return;
    const tool = electricalTools.find((t) => t.id === toolId);
    if (!tool) {
      showToast('error', `Tool ${toolId} was not found in Tool Master.`, 'Tool Not Found');
      return;
    }
    const alreadyLinkedToThisPass = tool.activeGatePassId === manageToolsTarget.id;
    if (tool.status !== 'Available' && !alreadyLinkedToThisPass) {
      showToast('error', `${tool.name} (${tool.id}) is currently "${tool.status}" and unavailable.`, 'Tool Unavailable');
      return;
    }
    if (manageToolsDraft.some((it) => it.toolId === tool.id)) {
      showToast('warning', `${tool.name} (${tool.id}) is already attached to this Gate Pass.`, 'Already Added');
      return;
    }
    const defaultCondition: GatePassOutCondition =
      tool.condition === 'Fair' ? 'Fair' : tool.condition === 'Damaged' ? 'Damaged' : 'Good';
    setManageToolsDraft((prev) => [
      ...prev,
      {
        id: `ITEM-${Date.now()}-${prev.length + 1}`,
        toolId: tool.id,
        toolAssetCode: tool.assetCode,
        toolCategory: tool.category,
        toolLocation: tool.currentLocation || 'Central Tool Crib',
        itemName: tool.name,
        quantity: 1,
        details: `${tool.brand} ${tool.modelNumber} · S/N: ${tool.serialNumber}`,
        condition: defaultCondition,
        remarks: '',
      },
    ]);
  };

  const openReturnVerificationModal = (pass: StaffMovementPass) => {
    const isOwner = Boolean(currentEmployee && pass.employeeId === currentEmployee.id);
    const isManagerForPass = canActAsApproverForPass(pass);
    if (!isOwner && !isManagerForPass) {
      showToast(
        'error',
        'Only the employee who owns this Gate Pass or their Branch Manager can confirm return.',
        'Employee-Owned Return'
      );
      return;
    }
    setReturnTarget(pass);
    setRvActualReturnTime(formatCurrentSystemTime12h(new Date()));
    setRvActualReturnDate(new Date().toISOString().split('T')[0]);
    setRvReturnedBy(`${pass.employeeName} (${pass.employeeId})`);
    setRvReturnRemarks('');
    setRvVisitCompleted('Yes');
    setRvVisitOutcomeNotes('');
    setRvError(null);
    setRvItems(
      (pass.itemsTaken || []).map((it) => ({
        itemId: it.id,
        toolId: it.toolId,
        toolAssetCode: it.toolAssetCode,
        itemName: it.itemName,
        takenQuantity: Math.max(1, Number(it.quantity) || 1),
        outCondition: it.condition,
        outRemarks: it.remarks || it.details,
        outPhoto: it.outPhoto,
        returnedQuantity: Math.max(1, Number(it.quantity) || 1),
        returnCondition: 'Good' as GatePassReturnCondition,
        returnRemarks: '',
        returnPhoto: undefined,
      }))
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const emp = selectedEmployee;
    if (!emp || !canCreateOwnPass) {
      const msg = 'Only an authorized Branch Manager, HR, or Super Admin can create a Gate Pass.';
      setFormError(msg);
      showToast('error', msg, 'Permission Denied');
      return;
    }
    if (
      dataScope === 'team' &&
      currentEmployee &&
      (emp.branchId || emp.branch) !== (currentEmployee.branchId || currentEmployee.branch)
    ) {
      const msg = 'Branch Managers can only create Gate Passes for employees in their own branch.';
      setFormError(msg);
      showToast('error', msg, 'Cross-Branch Access Denied');
      return;
    }
    if (!GATE_PASS_PURPOSES.includes(purpose)) {
      const msg = 'Please select a valid Gate Pass Purpose.';
      setFormError(msg);
      showToast('error', msg, 'Validation Error');
      return;
    }
    if (attendanceRules.gatePassSettings.approvalRequired && !approverEmployeeId) {
      const msg = 'Approver is required.';
      setFormError(msg);
      showToast('error', msg, 'Validation Error');
      return;
    }
    if (outTimeMode === 'MANUAL') {
      if (!manualOutTime.trim() || parseTimeToMinutes(manualOutTime) === null) {
        const msg = 'Please enter a valid Manual Out Time (e.g., 04:00 PM or 16:00).';
        setFormError(msg);
        showToast('error', msg, 'Validation Error');
        return;
      }
    }
    if (attendanceRules.gatePassSettings.returnTimeRequired && !expectedReturnTime.trim()) {
      const msg = 'Expected Return Time is required.';
      setFormError(msg);
      showToast('error', msg, 'Validation Error');
      return;
    }
    if (expectedReturnTime.trim() && parseTimeToMinutes(expectedReturnTime) === null) {
      const msg = 'Expected Return Time format is invalid (use e.g. 05:30 PM or 17:30).';
      setFormError(msg);
      showToast('error', msg, 'Validation Error');
      return;
    }
    if (!reason.trim()) {
      const msg = 'Visit / Movement Reason is required.';
      setFormError(msg);
      showToast('error', msg, 'Validation Error');
      return;
    }

    let computedDestination = '';
    const effectiveSourceBranchId =
      sourceBranchId ||
      emp.branchId ||
      resolveBranchIdFromName(emp.branch) ||
      canonicalBranches[0]?.branchId ||
      '';
    const fromBranchName = getBranchNameById(effectiveSourceBranchId) || emp.branch;
    const toBranchName = destinationBranchId ? getBranchNameById(destinationBranchId) : '';

    if (purpose === 'Personal Visit') {
      computedDestination = 'Personal Visit';
    } else if (purpose === 'Customer Visit') {
      if (!customerName.trim() || !customerContact.trim() || !customerAddress.trim()) {
        const msg = 'Customer Name, Contact, and Address are required for Customer Visit.';
        setFormError(msg);
        showToast('error', msg, 'Customer Details Required');
        return;
      }
      computedDestination = companyName.trim()
        ? `${companyName.trim()} (${customerName.trim()})`
        : `${customerName.trim()} — ${customerAddress.trim()}`;
    } else if (isBranchVisitPurpose(purpose)) {
      if (!effectiveSourceBranchId || !destinationBranchId) {
        const msg = 'From Branch and To Branch are required for Branch Visit.';
        setFormError(msg);
        showToast('error', msg, 'Branch Details Required');
        return;
      }
      if (effectiveSourceBranchId === destinationBranchId) {
        const msg = 'From Branch and To Branch cannot be identical.';
        setFormError(msg);
        showToast('error', msg, 'Invalid Branch Selection');
        return;
      }
      computedDestination = `${fromBranchName} → ${toBranchName}`;
    }

    for (let i = 0; i < itemsTaken.length; i += 1) {
      const it = itemsTaken[i];
      if (!it.itemName.trim()) {
        const msg = `Item #${i + 1}: Item Name is required.`;
        setFormError(msg);
        showToast('error', msg, 'Item Validation Error');
        return;
      }
      if (!Number.isFinite(it.quantity) || it.quantity <= 0) {
        const msg = `Item #${i + 1} (${it.itemName}): Quantity must be greater than 0.`;
        setFormError(msg);
        showToast('error', msg, 'Invalid Quantity');
        return;
      }
      if (attendanceRules.gatePassSettings.itemsDetailsRequired && !it.details.trim()) {
        const msg = `Item #${i + 1} (${it.itemName}): Item Details are required under Gate Pass Settings.`;
        setFormError(msg);
        showToast('error', msg, 'Item Details Required');
        return;
      }
    }

    const created = createStaffMovement({
      employeeId: emp.id,
      employeeCode: emp.employeeCode,
      employeeName: emp.fullName,
      department: emp.department,
      designation: emp.designation,
      branchId: effectiveSourceBranchId,
      branchName: fromBranchName,
      sourceBranchId: effectiveSourceBranchId,
      destinationBranchId: isBranchVisitPurpose(purpose) ? destinationBranchId : undefined,
      purpose,
      movementType: purpose,
      date: movementDate,
      outTimeMode,
      departureTime: outTimeMode === 'MANUAL' ? manualOutTime.trim() : undefined,
      expectedReturnTime: expectedReturnTime.trim(),
      destination: computedDestination,
      reason: reason.trim(),
      remarks: remarks.trim() || undefined,
      vehicleNumber: vehicleNumber.trim() || undefined,
      approverEmployeeId,
      customerDetails:
        purpose === 'Customer Visit'
          ? {
              customerName: customerName.trim(),
              customerContact: customerContact.trim(),
              customerAddress: customerAddress.trim(),
              companyName: companyName.trim() || undefined,
              visitReason: reason.trim(),
              billInvoiceNumber: billInvoiceNumber.trim() || undefined,
              salesOrderNumber: salesOrderNumber.trim() || undefined,
            }
          : undefined,
      branchVisitDetails: isBranchVisitPurpose(purpose)
        ? {
            sourceBranchId: effectiveSourceBranchId,
            destinationBranchId,
            fromBranch: fromBranchName,
            toBranch: toBranchName,
            visitReason: reason.trim(),
          }
        : undefined,
      outsideToolsAttached: itemsTaken.map((it) => `${it.itemName} (Qty ${it.quantity})`),
      itemsTaken,
      proofPhoto: draftProofPhoto || undefined,
      digitalSignature: signatureData || undefined,
      createdBy: currentEmployee?.fullName || effectiveRole.replace(/_/g, ' '),
      createdByEmployeeId: currentEmployee?.id,
      createdByRole: effectiveRole,
    });

    if (created) {
      setIsNewPassOpen(false);
      resetForm();
    }
  };

  const isPassOverdue = (pass: StaffMovementPass) => {
    if (pass.status === 'Overdue' || (pass.overdueMinutes && pass.overdueMinutes > 0)) return true;
    if (pass.status === 'Out' || pass.status === 'Out of Office') {
      const expected = parseTimeToMinutes(pass.expectedReturnTime);
      const now = new Date();
      const nowMins = now.getHours() * 60 + now.getMinutes();
      const todayStr = now.toISOString().split('T')[0];
      if (pass.date && pass.date < todayStr) return true;
      if (pass.date === todayStr && expected !== null && nowMins > expected) return true;
    }
    return false;
  };

  const getEffectiveTrackingStatusLabel = useCallback((pass: StaffMovementPass): string => {
    if (!isGpsRequiredForPurpose(pass.purpose)) return 'Not Required';
    const isOutNow =
      pass.status === 'Out' || pass.status === 'Out of Office' || pass.status === 'Overdue';
    if (isOutNow) {
      return pass.gpsTrackingStatus === 'Temporarily Unavailable'
        ? 'Live tracking stopped.'
        : 'Tracking Active';
    }
    if (
      pass.returnConfirmedBy ||
      pass.actualReturnTime ||
      pass.gpsTrackingStatus === 'Completed' ||
      pass.gpsTrackingStatus === 'Stopped' ||
      pass.status === 'Return Confirmed' ||
      pass.status === 'Verified' ||
      pass.status === 'Completed' ||
      pass.status === 'Returned'
    ) {
      return 'Tracking Completed';
    }
    return 'Not Started';
  }, []);

  const filteredPasses = useMemo(() => {
    return scopedMovements.filter((p) => {
      const passEmpBranchId = resolvePassEmployeeBranchId(p);
      const activeBranchFilter =
        dataScope === 'team' && managerOwnBranchId ? managerOwnBranchId : filterBranchId;
      if (activeBranchFilter !== 'all' && passEmpBranchId !== activeBranchFilter) {
        return false;
      }

      if (filterEmpId !== 'all' && p.employeeId !== filterEmpId) return false;
      if (filterPurpose !== 'all' && p.purpose !== filterPurpose) return false;
      if (filterDate && p.date !== filterDate) return false;

      if (filterTrackingStatus !== 'all') {
        const trackLabel = getEffectiveTrackingStatusLabel(p);
        if (filterTrackingStatus === 'Active' && trackLabel !== 'Tracking Active') return false;
        if (filterTrackingStatus === 'Completed' && trackLabel !== 'Tracking Completed') return false;
        if (filterTrackingStatus === 'Not Started' && trackLabel !== 'Not Started') return false;
        if (filterTrackingStatus === 'Disabled' && trackLabel !== 'Not Required') return false;
      }

      if (filterStatus !== 'all') {
        if (filterStatus === 'Pending') {
          if (p.status !== 'Pending' && p.status !== 'Requested') return false;
        } else if (filterStatus === 'Out') {
          if (p.status !== 'Out' && p.status !== 'Out of Office') return false;
        } else if (filterStatus === 'Return Pending') {
          if (p.status !== 'Return Pending' && p.status !== 'Return Verification') return false;
        } else if (filterStatus === 'Verification Required') {
          if (
            p.status !== 'Verification Required' &&
            p.status !== 'Returned - Verification Required'
          )
            return false;
        } else if (filterStatus === 'Verified') {
          if (p.status !== 'Verified') return false;
        } else if (filterStatus === 'Completed') {
          if (p.status !== 'Completed' && p.status !== 'Returned') return false;
        } else if (filterStatus === 'Overdue') {
          if (!isPassOverdue(p)) return false;
        } else if (p.status !== filterStatus) {
          return false;
        }
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          p.employeeName.toLowerCase().includes(q) ||
          p.employeeId.toLowerCase().includes(q) ||
          passEmpBranchId.toLowerCase().includes(q) ||
          p.passNumber.toLowerCase().includes(q) ||
          p.purpose.toLowerCase().includes(q) ||
          p.destination.toLowerCase().includes(q) ||
          p.reason.toLowerCase().includes(q) ||
          (p.itemsTaken || []).some(
            (it) =>
              it.itemName.toLowerCase().includes(q) ||
              (it.toolId || '').toLowerCase().includes(q)
          )
        );
      }
      return true;
    });
  }, [
    scopedMovements,
    resolvePassEmployeeBranchId,
    dataScope,
    managerOwnBranchId,
    filterBranchId,
    filterEmpId,
    filterPurpose,
    filterDate,
    filterTrackingStatus,
    getEffectiveTrackingStatusLabel,
    filterStatus,
    searchQuery,
  ]);

  // Authorized Live Location Tracking Dashboard records
  const authorizedTrackingPasses = useMemo(() => {
    return filteredPasses.filter(
      (p) => isGpsRequiredForPurpose(p.purpose) && canViewGpsTrackingForPass(p)
    );
  }, [filteredPasses, canViewGpsTrackingForPass]);

  const stats = useMemo(() => {
    return {
      total: scopedMovements.length,
      pending: scopedMovements.filter((m) => m.status === 'Pending' || m.status === 'Requested').length,
      out: scopedMovements.filter(
        (m) => m.status === 'Out' || m.status === 'Out of Office' || m.status === 'Approved'
      ).length,
      returnPending: scopedMovements.filter(
        (m) =>
          m.status === 'Return Pending' ||
          m.status === 'Return Verification' ||
          m.status === 'Return Confirmed' ||
          m.status === 'Verified'
      ).length,
      returned: scopedMovements.filter((m) => m.status === 'Completed' || m.status === 'Returned').length,
      alerts: scopedMovements.filter(
        (m) =>
          m.status === 'Item Discrepancy' ||
          m.status === 'Returned - Damaged' ||
          m.status === 'Verification Required' ||
          m.status === 'Returned - Verification Required' ||
          isPassOverdue(m)
      ).length,
    };
  }, [scopedMovements]);

  const viewingPass = useMemo(() => {
    if (!viewPassId) return null;
    const found = staffMovements.find((m) => m.id === viewPassId) || null;
    if (!found || !canAccessGatePassRecord(found)) return null;
    return found;
  }, [staffMovements, viewPassId, canAccessGatePassRecord]);

  const verifyModalPass = useMemo(() => {
    if (!verifyModalPassId) return null;
    const found = staffMovements.find((m) => m.id === verifyModalPassId) || null;
    if (!found || !canAccessGatePassRecord(found)) return null;
    return found;
  }, [staffMovements, verifyModalPassId, canAccessGatePassRecord]);

  const isReturnEligibleForMgmtVerify = (pass: StaffMovementPass): boolean =>
    Boolean(
      pass.returnConfirmedBy ||
        pass.status === 'Return Confirmed' ||
        pass.status === 'Verification Required' ||
        pass.status === 'Verified' ||
        pass.status === 'Returned' ||
        pass.status === 'Completed' ||
        pass.status === 'Item Discrepancy' ||
        pass.status === 'Returned - Damaged' ||
        pass.status === 'Returned - Verification Required'
    );

  const hasUnresolvedPassIssue = (pass: StaffMovementPass): boolean =>
    Boolean(
      pass.hasDiscrepancy ||
        pass.status === 'Item Discrepancy' ||
        pass.status === 'Returned - Damaged' ||
        pass.status === 'Verification Required' ||
        pass.status === 'Returned - Verification Required' ||
        pass.verificationStatus === 'Verification Issue' ||
        pass.hrVerificationStatus === 'Verification Issue' ||
        pass.adminVerificationStatus === 'Verification Issue'
    );

  const getCurrentUserVerifierRole = (
    pass: StaffMovementPass
  ): 'super_admin' | null => {
    if (
      roleGroup === 'super_admin' &&
      canManagePass &&
      currentEmployee?.id !== pass.employeeId
    ) {
      return 'super_admin';
    }
    return null;
  };

  const isRoleAlreadyVerified = (
    pass: StaffMovementPass,
    _verifierRole: 'super_admin'
  ): boolean => {
    return pass.verificationStatus === 'Verified';
  };

  const formatGatePassStatusLabel = (status: StaffMovementPass['status']): string => {
    if (status === 'Pending' || status === 'Requested') return 'Pending Super Admin Approval';
    if (status === 'Approved') return 'Approved (Ready for Out)';
    if (status === 'Return Confirmed') return 'Return Pending Super Admin Verification';
    return status;
  };

  const openMgmtVerifyModal = (pass: StaffMovementPass) => {
    const vRole = getCurrentUserVerifierRole(pass);
    if (!vRole) {
      showToast(
        'error',
        'Only Super Administrator can verify Gate Pass returns.',
        'Access Denied'
      );
      return;
    }
    setVerifyModalPassId(pass.id);
    setVerifyModalError(null);
    if (hasUnresolvedPassIssue(pass)) {
      setVerifyModalRemarks(pass.verificationResolutionRemarks || '');
    } else {
      setVerifyModalRemarks(pass.verificationRemarks || '');
    }
  };

  if (!canViewModule) {
    return (
      <AccessDeniedView
        attemptedPath="/staff-movement"
        userRoleLabel={effectiveRole.replace(/_/g, ' ')}
        onBackToDashboard={() => setActiveModule('dashboard')}
      />
    );
  }

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 px-4 py-3 rounded-xl border border-slate-200/70 dark:border-slate-800">
        <div>
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-slate-900 dark:text-white flex items-center gap-2">
            <DoorOpen className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            Staff Movement &amp; Gate Passes
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Branch Visit, Customer Visit &amp; Personal Visit Gate Passes · Out Time Mode:{' '}
            <strong className="text-slate-700 dark:text-slate-200">
              {attendanceRules.gatePassSettings.outTimeMode === 'AUTOMATIC' ? 'Automatic' : 'Manual'}
            </strong>
          </p>
        </div>

        {canCreateOwnPass && (
          <button
            type="button"
            data-testid="open-new-gatepass-btn"
            onClick={openNewPassModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-xs transition-colors self-start sm:self-auto whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Gate Pass
          </button>
        )}
      </div>

      {/* Live Movement KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {[
          { label: 'Total Passes', value: stats.total, tone: 'text-slate-900 dark:text-white' },
          { label: 'Pending Approval', value: stats.pending, tone: 'text-amber-600 dark:text-amber-400' },
          { label: 'Approved / Out', value: stats.out, tone: 'text-blue-600 dark:text-blue-400' },
          { label: 'Return Pending', value: stats.returnPending, tone: 'text-indigo-600 dark:text-indigo-400' },
          {
            label: 'Completed / Alerts',
            value: `${stats.returned} / ${stats.alerts}`,
            tone:
              stats.alerts > 0
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400',
          },
        ].map((s) => (
          <div
            key={s.label}
            className="bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-xl px-3.5 py-2.5 flex flex-col justify-between"
          >
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{s.label}</div>
            <div className={`text-lg font-semibold tabular-nums leading-tight mt-1 ${s.tone}`}>
              {s.value}
            </div>
          </div>
        ))}
      </div>

      {securityDeniedBanner && (
        <div
          data-testid="gp-security-denied-banner"
          className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{securityDeniedBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setSecurityDeniedBanner(null)}
            className="text-rose-600 hover:text-rose-800 font-semibold text-[11px]"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white dark:bg-slate-900 p-2 rounded-xl border border-slate-200/70 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2 text-xs">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search employee, ID, branch, pass #..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-transparent bg-slate-50/90 dark:bg-slate-800/70 hover:bg-slate-100/70 dark:hover:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-blue-500/60 transition-colors"
          />
        </div>

        <select
          aria-label="Filter by branch"
          data-testid="gp-branch-filter"
          disabled={dataScope === 'team' || dataScope === 'self'}
          value={dataScope === 'team' && managerOwnBranchId ? managerOwnBranchId : filterBranchId}
          onChange={(e) => {
            if (dataScope === 'team' && managerOwnBranchId) {
              setFilterBranchId(managerOwnBranchId);
              return;
            }
            setFilterBranchId(e.target.value);
          }}
          className="px-2.5 py-1.5 rounded-lg border border-transparent bg-slate-50/90 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 disabled:opacity-80"
        >
          {dataScope === 'team' && managerOwnBranchId ? (
            <option value={managerOwnBranchId}>
              Branch: {managerOwnBranchId} ({getBranchNameById(managerOwnBranchId) || managerOwnBranchId})
            </option>
          ) : (
            <>
              <option value="all">All Branches</option>
              {canonicalBranches.map((b) => (
                <option key={b.branchId} value={b.branchId}>
                  {b.branchId} — {b.branchName}
                </option>
              ))}
            </>
          )}
        </select>

        <select
          aria-label="Filter by employee"
          data-testid="gp-employee-filter"
          value={filterEmpId}
          onChange={(e) => setFilterEmpId(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg border border-transparent bg-slate-50/90 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100"
        >
          <option value="all">All Employees</option>
          {availableEmployees
            .filter((e) => {
              const activeBranchFilter =
                dataScope === 'team' && managerOwnBranchId ? managerOwnBranchId : filterBranchId;
              if (activeBranchFilter === 'all') return true;
              const empBId = e.branchId || resolveBranchIdFromName(e.branch);
              return empBId === activeBranchFilter;
            })
            .map((e) => (
              <option key={e.id} value={e.id}>
                {e.fullName} ({e.id})
              </option>
            ))}
        </select>

        <select
          aria-label="Filter by gate pass purpose"
          data-testid="gp-purpose-filter"
          value={filterPurpose}
          onChange={(e) => setFilterPurpose(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg border border-transparent bg-slate-50/90 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100"
        >
          <option value="all">All Visit Types</option>
          {GATE_PASS_PURPOSES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by tracking status"
          data-testid="gp-tracking-status-filter"
          value={filterTrackingStatus}
          onChange={(e) => setFilterTrackingStatus(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg border border-transparent bg-slate-50/90 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100"
        >
          <option value="all">All Location Statuses</option>
          <option value="Active">Tracking Active</option>
          <option value="Completed">Tracking Completed</option>
          <option value="Not Started">Not Started</option>
          <option value="Disabled">Not Required</option>
        </select>

        <select
          aria-label="Filter by status"
          data-testid="gp-status-filter"
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg border border-transparent bg-slate-50/90 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100"
        >
          <option value="all">All Gate Pass Statuses</option>
          <option value="Pending">Pending Approval</option>
          <option value="Approved">Approved</option>
          <option value="Out">Currently Out</option>
          <option value="Return Pending">Return Pending</option>
          <option value="Return Confirmed">Return Confirmed</option>
          <option value="Verification Required">Verification Required</option>
          <option value="Verified">Verified</option>
          <option value="Completed">Completed</option>
          <option value="Item Discrepancy">Item Discrepancy</option>
          <option value="Returned - Damaged">Returned - Damaged</option>
          <option value="Returned - Verification Required">Returned - Verification Required</option>
          <option value="Overdue">Overdue</option>
          <option value="Rejected">Rejected</option>
          <option value="Cancelled">Cancelled</option>
        </select>

        <input
          type="date"
          aria-label="Filter by date"
          data-testid="gp-date-filter"
          value={filterDate}
          onChange={(e) => setFilterDate(e.target.value)}
          className="px-2.5 py-1.5 rounded-lg border border-transparent bg-slate-50/90 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100 tabular-nums"
        />
      </div>

      {/* Live Location Overview Table (Business info only — no raw coordinates or technical IDs) */}
      {authorizedTrackingPasses.length > 0 && (
        <div
          data-testid="gp-live-tracking-dashboard"
          className="bg-white dark:bg-slate-900 border border-slate-200/75 dark:border-slate-800 rounded-xl overflow-hidden text-xs"
        >
          <div className="px-4 py-2.5 border-b border-slate-200/70 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60 dark:bg-slate-800/40">
            <div className="flex items-center gap-2">
              <Navigation className="w-3.5 h-3.5 text-emerald-600" />
              <span className="font-semibold text-slate-900 dark:text-white">
                Live Location Overview
              </span>
              <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                ·{' '}
                {
                  authorizedTrackingPasses.filter(
                    (p) =>
                      p.status === 'Out' ||
                      p.status === 'Out of Office' ||
                      p.status === 'Overdue'
                  ).length
                }{' '}
                Active
              </span>
            </div>
            <span className="text-[11px] text-slate-500">
              Branch Visit &amp; Customer Visit Movements
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="border-b border-slate-200/70 dark:border-slate-800 text-slate-500 bg-slate-50/40 dark:bg-slate-800/30">
                  <th className="py-2 px-3 font-medium">Employee</th>
                  <th className="py-2 px-3 font-medium">Employee ID</th>
                  <th className="py-2 px-3 font-medium">Branch</th>
                  <th className="py-2 px-3 font-medium">Gate Pass No.</th>
                  <th className="py-2 px-3 font-medium">Visit Type</th>
                  <th className="py-2 px-3 font-medium">Out Time</th>
                  <th className="py-2 px-3 font-medium">Last Updated</th>
                  <th className="py-2 px-3 font-medium">Live Location</th>
                  <th className="py-2 px-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {authorizedTrackingPasses.map((tPass) => {
                  const empBranchId = resolvePassEmployeeBranchId(tPass);
                  const trackStatus = getEffectiveTrackingStatusLabel(tPass);
                  const isTrackActive = trackStatus === 'Tracking Active';
                  return (
                    <tr
                      key={`track-row-${tPass.id}`}
                      data-testid={`gp-tracking-row-${tPass.id}`}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                    >
                      <td className="py-2 px-3 font-semibold text-slate-900 dark:text-white">
                        {tPass.employeeName}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-700 dark:text-slate-300">
                        {tPass.employeeId}
                      </td>
                      <td className="py-2 px-3 text-slate-700 dark:text-slate-300 font-medium">
                        {empBranchId || tPass.branchName || '—'}
                      </td>
                      <td className="py-2 px-3 font-mono text-blue-600 dark:text-blue-400">
                        {tPass.passNumber}
                      </td>
                      <td className="py-2 px-3 text-slate-700 dark:text-slate-200">
                        {tPass.purpose}
                      </td>
                      <td className="py-2 px-3 tabular-nums text-slate-700 dark:text-slate-300">
                        {tPass.actualOutTime || tPass.departureTime}
                      </td>
                      <td className="py-2 px-3 tabular-nums text-slate-700 dark:text-slate-300">
                        {formatGpsTimeDisplay(tPass.lastLocationAt)}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded font-semibold text-[10px] ${
                            isTrackActive
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : trackStatus === 'Tracking Completed'
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : trackStatus === 'Live tracking stopped.'
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {isTrackActive && (
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          )}
                          {trackStatus}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          data-testid={`gp-dashboard-view-location-${tPass.id}`}
                          onClick={() => openAuthorizedGatePassDetails(tPass)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px] whitespace-nowrap"
                        >
                          <MapPin className="w-3 h-3" /> View Location
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detailed Staff Movement & Gate Pass Cards */}
      <div className="space-y-3">
        {filteredPasses.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-800 rounded-xl p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            No Gate Passes match the selected filters.
          </div>
        ) : (
          filteredPasses.map((pass) => {
            const overdue = isPassOverdue(pass);
            const isPending = pass.status === 'Requested' || pass.status === 'Pending';
            const isApproved = pass.status === 'Approved';
            const isOut =
              pass.status === 'Out' ||
              pass.status === 'Out of Office' ||
              pass.status === 'Overdue';
            const isReturnPending =
              pass.status === 'Return Pending' || pass.status === 'Return Verification';
            const isReturnConfirmed = pass.status === 'Return Confirmed';
            const isVerified = pass.status === 'Verified';
            const isCompleted = pass.status === 'Completed' || pass.status === 'Returned';
            const isDiscrepancy =
              pass.status === 'Item Discrepancy' || pass.status === 'Returned - Damaged';
            const isVerificationRequired =
              pass.status === 'Verification Required' ||
              pass.status === 'Returned - Verification Required';
            const canApproveThis = canActAsApproverForPass(pass);
            const canConfirmReturnThis = canConfirmOwnReturn(pass);
            const isOwnPass = isOwnRecord(pass.employeeId, pass.employeeName);
            const empBranchId = resolvePassEmployeeBranchId(pass);

            return (
              <div
                key={pass.id}
                data-testid={`gatepass-card-${pass.id}`}
                className="bg-white dark:bg-slate-900 border border-slate-200/75 dark:border-slate-800 rounded-xl p-4 space-y-3"
              >
                {/* Top Row: Employee Identity + Status + Actions */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-medium text-blue-600 dark:text-blue-400">
                        {pass.passNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {pass.purpose}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{pass.date}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-500">{pass.employeeId}</span>
                      {empBranchId && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-slate-600 dark:text-slate-300">
                            {empBranchId}
                          </span>
                        </>
                      )}
                    </div>
                    <h4 className="font-semibold text-sm text-slate-900 dark:text-white mt-0.5 truncate">
                      {pass.employeeName}{' '}
                      <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
                        · {pass.department}
                        {pass.designation ? ` · ${pass.designation}` : ''}
                      </span>
                    </h4>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-xs shrink-0">
                    {overdue && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 text-[11px] font-medium">
                        <AlertTriangle className="w-3 h-3" />
                        Overdue {pass.overdueMinutes ? `(${pass.overdueMinutes}m)` : ''}
                      </span>
                    )}

                    {isOut && isGpsRequiredForPurpose(pass.purpose) && (
                      <span
                        data-testid={`gatepass-gps-badge-${pass.id}`}
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                          pass.gpsTrackingStatus === 'Temporarily Unavailable'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            pass.gpsTrackingStatus === 'Temporarily Unavailable'
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                          }`}
                        />
                        {pass.gpsTrackingStatus === 'Temporarily Unavailable'
                          ? 'Live tracking stopped.'
                          : 'Tracking Active'}
                      </span>
                    )}

                    <span
                      data-testid={`gatepass-status-${pass.id}`}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${
                        isCompleted
                          ? 'bg-emerald-50 text-emerald-700'
                          : isVerified
                          ? 'bg-sky-50 text-sky-700'
                          : isReturnConfirmed
                          ? 'bg-teal-50 text-teal-700'
                          : isReturnPending || isVerificationRequired
                          ? 'bg-indigo-50 text-indigo-700'
                          : isOut
                          ? 'bg-blue-50 text-blue-700'
                          : isApproved
                          ? 'bg-cyan-50 text-cyan-700'
                          : isDiscrepancy || pass.status === 'Rejected' || pass.status === 'Cancelled'
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {formatGatePassStatusLabel(pass.status)}
                    </span>

                    {canViewGpsTrackingForPass(pass) && isGpsRequiredForPurpose(pass.purpose) && (
                      <button
                        type="button"
                        data-testid={`gatepass-live-location-btn-${pass.id}`}
                        onClick={() => openAuthorizedGatePassDetails(pass)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold text-[11px] whitespace-nowrap"
                      >
                        <MapPin className="w-3 h-3 text-emerald-600" /> Live Location
                      </button>
                    )}

                    <button
                      type="button"
                      data-testid={`gatepass-view-${pass.id}`}
                      onClick={() => openAuthorizedGatePassDetails(pass)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium text-[11px] whitespace-nowrap"
                    >
                      <Eye className="w-3 h-3" /> {roleGroup === 'super_admin' && !isOwnPass ? 'Review Details' : 'Details'}
                    </button>

                    {/* Super Admin-Only Return Verification Action */}
                    {(() => {
                      if (!isReturnEligibleForMgmtVerify(pass)) return null;
                      const vRole = getCurrentUserVerifierRole(pass);
                      if (!vRole) return null;
                      const unresolved = hasUnresolvedPassIssue(pass);
                      const alreadyVerified = isRoleAlreadyVerified(pass, vRole);

                      if (unresolved) {
                        return (
                          <button
                            type="button"
                            data-testid={`gatepass-verify-return-${pass.id}`}
                            onClick={() => openMgmtVerifyModal(pass)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-medium text-[11px] whitespace-nowrap"
                          >
                            <ShieldCheck className="w-3 h-3" /> Resolve &amp; Complete
                          </button>
                        );
                      }

                      if (alreadyVerified) {
                        return (
                          <span
                            data-testid={`gatepass-role-verified-${pass.id}`}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-medium text-[11px] whitespace-nowrap"
                          >
                            <Check className="w-3 h-3" /> Verified
                          </span>
                        );
                      }

                      return (
                        <button
                          type="button"
                          data-testid={`gatepass-verify-return-${pass.id}`}
                          onClick={() => openMgmtVerifyModal(pass)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium text-[11px] whitespace-nowrap"
                        >
                          <ShieldCheck className="w-3 h-3" /> Verify &amp; Complete
                        </button>
                      );
                    })()}

                    {canApproveThis && canApprovePass && isPending && (
                      <button
                        type="button"
                        data-testid={`gatepass-approve-${pass.id}`}
                        onClick={() => {
                          setApproveTarget(pass);
                          setApproveRemarksInput('');
                          setApproveProofPhoto(null);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-[11px] whitespace-nowrap"
                      >
                        <Check className="w-3 h-3" /> Approve
                      </button>
                    )}

                    {canApproveThis && canRejectPass && isPending && (
                      <button
                        type="button"
                        data-testid={`gatepass-reject-${pass.id}`}
                        onClick={() => {
                          setRejectTarget(pass);
                          setRejectReasonInput('');
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-medium text-[11px] whitespace-nowrap"
                      >
                        <XCircle className="w-3 h-3" /> Reject
                      </button>
                    )}

                    {(isApproved || isOut) && canConfirmReturnThis && (
                      <button
                        type="button"
                        data-testid={`gatepass-manage-tools-${pass.id}`}
                        onClick={() => openManageToolsModal(pass)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-medium text-[11px] whitespace-nowrap"
                      >
                        <Wrench className="w-3 h-3" /> Tools ({pass.itemsTaken?.length || 0})
                      </button>
                    )}

                    {isApproved && canConfirmReturnThis && (
                      <button
                        type="button"
                        data-testid={`gatepass-mark-out-${pass.id}`}
                        onClick={() => handleInitiateMarkOut(pass)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium text-[11px] whitespace-nowrap"
                      >
                        <LogOut className="w-3 h-3" /> Mark Out
                      </button>
                    )}

                    {isOut && canConfirmReturnThis && (
                      <button
                        type="button"
                        data-testid={`gatepass-confirm-return-${pass.id}`}
                        onClick={() => openReturnVerificationModal(pass)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium text-[11px] whitespace-nowrap"
                      >
                        <LogIn className="w-3 h-3" /> Confirm Return
                      </button>
                    )}

                    {((isPending || isApproved) && canManagePass) ||
                    (isPending &&
                      currentEmployee &&
                      (pass.createdByEmployeeId === currentEmployee.id || isOwnPass)) ? (
                      <button
                        type="button"
                        data-testid={`gatepass-cancel-${pass.id}`}
                        onClick={() => {
                          stopActiveGpsWatch();
                          cancelMovement(pass.id, undefined, {
                            employeeId: currentEmployee?.id,
                            name: currentEmployee?.fullName,
                          });
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 hover:border-rose-200 text-[11px] whitespace-nowrap"
                      >
                        <Ban className="w-3 h-3" /> Cancel
                      </button>
                    ) : null}
                  </div>
                </div>

                {/* Business Timing & Approver Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                  <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-400">
                    <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>
                      Out:{' '}
                      <strong className="text-slate-900 dark:text-white tabular-nums">
                        {pass.actualOutTime || pass.departureTime}
                      </strong>
                    </span>
                  </div>
                  <div className="text-slate-600 dark:text-slate-400">
                    Expected Return:{' '}
                    <strong className="text-slate-900 dark:text-white tabular-nums">
                      {pass.expectedReturnTime}
                    </strong>
                  </div>
                  <div className="text-slate-600 dark:text-slate-400">
                    Actual Return:{' '}
                    <strong className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                      {pass.actualReturnTime || 'Pending'}
                    </strong>
                  </div>
                  <div className="text-slate-600 dark:text-slate-400 truncate">
                    Approver:{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {pass.approverName || 'Assigned Manager'}
                    </strong>
                  </div>
                </div>

                {/* Movement / Customer / Branch / Reason / Remarks Details */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs bg-slate-50/70 dark:bg-slate-800/40 rounded-lg p-3 border border-slate-100 dark:border-slate-800">
                  <div className="space-y-1">
                    <div>
                      <span className="text-slate-500">Destination:</span>{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {isBranchVisitPurpose(pass.purpose) && pass.branchVisitDetails
                          ? `${pass.branchVisitDetails.fromBranch} → ${pass.branchVisitDetails.toBranch}`
                          : pass.destination}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Purpose / Reason:</span>{' '}
                      <span className="text-slate-800 dark:text-slate-200">{pass.reason}</span>
                    </div>
                    {pass.remarks && (
                      <div>
                        <span className="text-slate-500">Remarks:</span>{' '}
                        <span className="text-slate-700 dark:text-slate-300">{pass.remarks}</span>
                      </div>
                    )}
                    {pass.vehicleNumber && (
                      <div>
                        <span className="text-slate-500">Vehicle:</span>{' '}
                        <span className="font-mono text-slate-800 dark:text-slate-200">
                          {pass.vehicleNumber}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1">
                    {pass.purpose === 'Customer Visit' && pass.customerDetails && (
                      <>
                        <div>
                          <span className="text-slate-500">Customer:</span>{' '}
                          <strong className="text-slate-900 dark:text-white">
                            {pass.customerDetails.customerName}
                          </strong>{' '}
                          <span className="text-slate-500">({pass.customerDetails.customerContact})</span>
                        </div>
                        <div className="text-slate-600 dark:text-slate-300">
                          <span className="text-slate-500">Address:</span>{' '}
                          {pass.customerDetails.customerAddress}
                        </div>
                        {(pass.customerDetails.companyName ||
                          pass.customerDetails.billInvoiceNumber ||
                          pass.customerDetails.salesOrderNumber) && (
                          <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                            {pass.customerDetails.companyName && (
                              <span>Company: {pass.customerDetails.companyName}</span>
                            )}
                            {pass.customerDetails.billInvoiceNumber && (
                              <span>Invoice: {pass.customerDetails.billInvoiceNumber}</span>
                            )}
                            {pass.customerDetails.salesOrderNumber && (
                              <span>SO: {pass.customerDetails.salesOrderNumber}</span>
                            )}
                          </div>
                        )}
                      </>
                    )}

                    {pass.itemsTaken && pass.itemsTaken.length > 0 && (
                      <div className="flex items-start gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 pt-0.5">
                        <Package className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
                        <span>
                          Tools Taken:{' '}
                          <strong className="text-slate-800 dark:text-slate-200">
                            {pass.itemsTaken
                              .map((it) => `${it.itemName} (×${it.quantity})`)
                              .join(', ')}
                          </strong>
                        </span>
                      </div>
                    )}

                    {isGpsRequiredForPurpose(pass.purpose) && pass.lastLocationAt && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        Live Location Last Updated:{' '}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {formatGpsTimeDisplay(pass.lastLocationAt)}
                        </strong>
                      </div>
                    )}

                    {isReturnEligibleForMgmtVerify(pass) && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                        <span className="text-slate-500">Return Verification:</span>
                        <span
                          className={
                            pass.verificationStatus === 'Verified'
                              ? 'text-emerald-700 font-medium'
                              : pass.verificationStatus === 'Verification Issue'
                              ? 'text-rose-600 font-medium'
                              : 'text-amber-700 font-medium'
                          }
                        >
                          Super Admin: {pass.verificationStatus || 'Pending Verification'}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* DETAILED GATE PASS DETAILS MODAL */}
      {viewingPass && (
        <div
          data-testid="gatepass-details-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-3xl max-h-[92vh] shadow-xl flex flex-col overflow-hidden text-xs">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <DoorOpen className="w-4 h-4 text-emerald-600" />
                  Gate Pass Details — {viewingPass.passNumber}
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {viewingPass.purpose} · {viewingPass.date} · Status:{' '}
                  <strong className="text-slate-800 dark:text-slate-200">{viewingPass.status}</strong>
                </p>
              </div>
              <button
                type="button"
                aria-label="Close details"
                onClick={() => setViewPassId(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* 1. EMPLOYEE DETAILS */}
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-1.5">
                <div className="font-semibold text-slate-800 dark:text-white">Employee Details</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-slate-600 dark:text-slate-300">
                  <div>
                    Employee Name:{' '}
                    <strong className="text-slate-900 dark:text-white">{viewingPass.employeeName}</strong>
                  </div>
                  <div>
                    Employee ID:{' '}
                    <strong className="font-mono text-slate-900 dark:text-white">
                      {viewingPass.employeeId}
                    </strong>
                  </div>
                  <div>
                    Department:{' '}
                    <strong className="text-slate-900 dark:text-white">{viewingPass.department}</strong>
                  </div>
                  {viewingPass.designation && (
                    <div>
                      Designation:{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {viewingPass.designation}
                      </strong>
                    </div>
                  )}
                  <div>
                    Branch:{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {viewingPass.branchName || resolvePassEmployeeBranchId(viewingPass) || '—'}
                    </strong>
                  </div>
                  <div>
                    Date:{' '}
                    <strong className="tabular-nums text-slate-900 dark:text-white">
                      {viewingPass.date}
                    </strong>
                  </div>
                </div>
              </div>

              {/* 2. MOVEMENT STATUS & TIMING */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200/70 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500">Out Time</div>
                  <div className="font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    {viewingPass.actualOutTime || viewingPass.departureTime}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200/70 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500">Expected Return</div>
                  <div className="font-bold text-slate-900 dark:text-white mt-0.5 tabular-nums">
                    {viewingPass.expectedReturnTime}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-800/40 rounded-lg border border-slate-200/70 dark:border-slate-800">
                  <div className="text-[11px] text-slate-500">Actual Return</div>
                  <div className="font-bold text-emerald-700 dark:text-emerald-400 mt-0.5 tabular-nums">
                    {viewingPass.actualReturnTime || 'Pending'}
                  </div>
                </div>
              </div>

              {/* 3. MOVEMENT / CUSTOMER / BRANCH DETAILS */}
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold text-slate-800 dark:text-white">Movement Details</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-600 dark:text-slate-300">
                  <div>
                    Movement Type:{' '}
                    <strong className="text-slate-900 dark:text-white">{viewingPass.purpose}</strong>
                  </div>
                  <div>
                    Destination:{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {isBranchVisitPurpose(viewingPass.purpose) && viewingPass.branchVisitDetails
                        ? `${viewingPass.branchVisitDetails.fromBranch} → ${viewingPass.branchVisitDetails.toBranch}`
                        : viewingPass.destination}
                    </strong>
                  </div>
                  <div className="sm:col-span-2">
                    Purpose / Reason:{' '}
                    <strong className="text-slate-900 dark:text-white">{viewingPass.reason}</strong>
                  </div>
                  {viewingPass.remarks && (
                    <div className="sm:col-span-2">
                      Remarks:{' '}
                      <strong className="text-slate-900 dark:text-white">{viewingPass.remarks}</strong>
                    </div>
                  )}
                  {viewingPass.vehicleNumber && (
                    <div>
                      Vehicle Number:{' '}
                      <strong className="font-mono text-slate-900 dark:text-white">
                        {viewingPass.vehicleNumber}
                      </strong>
                    </div>
                  )}
                </div>

                {viewingPass.purpose === 'Customer Visit' && viewingPass.customerDetails && (
                  <div
                    data-testid="gp-details-customer-section"
                    className="pt-2.5 border-t border-slate-100 dark:border-slate-800 space-y-1.5"
                  >
                    <div className="font-semibold text-slate-800 dark:text-white">
                      Customer Visit Details
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-slate-600 dark:text-slate-300">
                      <div>
                        Customer Name:{' '}
                        <strong className="text-slate-900 dark:text-white">
                          {viewingPass.customerDetails.customerName}
                        </strong>
                      </div>
                      <div>
                        Contact:{' '}
                        <strong className="text-slate-900 dark:text-white">
                          {viewingPass.customerDetails.customerContact}
                        </strong>
                      </div>
                      <div className="col-span-2">
                        Address:{' '}
                        <strong className="text-slate-900 dark:text-white">
                          {viewingPass.customerDetails.customerAddress}
                        </strong>
                      </div>
                      {viewingPass.customerDetails.companyName && (
                        <div>
                          Company:{' '}
                          <strong className="text-slate-900 dark:text-white">
                            {viewingPass.customerDetails.companyName}
                          </strong>
                        </div>
                      )}
                      {viewingPass.customerDetails.billInvoiceNumber && (
                        <div>
                          Bill / Invoice:{' '}
                          <strong className="font-mono text-slate-900 dark:text-white">
                            {viewingPass.customerDetails.billInvoiceNumber}
                          </strong>
                        </div>
                      )}
                      {viewingPass.customerDetails.salesOrderNumber && (
                        <div>
                          Sales Order:{' '}
                          <strong className="font-mono text-slate-900 dark:text-white">
                            {viewingPass.customerDetails.salesOrderNumber}
                          </strong>
                        </div>
                      )}
                      {viewingPass.visitCompleted && (
                        <div>
                          Visit Completed:{' '}
                          <strong
                            className={
                              viewingPass.visitCompleted === 'Yes'
                                ? 'text-emerald-700'
                                : 'text-amber-700'
                            }
                          >
                            {viewingPass.visitCompleted}
                          </strong>
                        </div>
                      )}
                      {viewingPass.visitOutcomeNotes && (
                        <div className="col-span-2">
                          Visit Outcome Notes:{' '}
                          <strong className="text-slate-900 dark:text-white">
                            {viewingPass.visitOutcomeNotes}
                          </strong>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {isBranchVisitPurpose(viewingPass.purpose) && viewingPass.branchVisitDetails && (
                  <div
                    data-testid="gp-details-branch-section"
                    className="pt-2.5 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-1.5 text-slate-600 dark:text-slate-300"
                  >
                    <div>
                      From Branch:{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {viewingPass.branchVisitDetails.fromBranch}
                      </strong>
                    </div>
                    <div>
                      To Branch:{' '}
                      <strong className="text-slate-900 dark:text-white">
                        {viewingPass.branchVisitDetails.toBranch}
                      </strong>
                    </div>
                  </div>
                )}
              </div>

              {/* 4. LIVE LOCATION (CLEAN — MAP, STATUS, LAST UPDATED ONLY; NO RAW GPS COORDINATES OR ACCURACY) */}
              {isGpsRequiredForPurpose(viewingPass.purpose) &&
                canViewGpsTrackingForPass(viewingPass) &&
                (() => {
                  const empBranchLabel =
                    resolvePassEmployeeBranchId(viewingPass) || viewingPass.branchName || 'Branch';
                  const isPassCurrentlyOut =
                    viewingPass.status === 'Out' ||
                    viewingPass.status === 'Out of Office' ||
                    viewingPass.status === 'Overdue';
                  const isPassCompletedOrReturned = Boolean(
                    viewingPass.returnConfirmedBy ||
                      viewingPass.actualReturnTime ||
                      viewingPass.gpsTrackingStatus === 'Completed' ||
                      viewingPass.gpsTrackingStatus === 'Stopped' ||
                      viewingPass.status === 'Return Confirmed' ||
                      viewingPass.status === 'Verified' ||
                      viewingPass.status === 'Completed' ||
                      viewingPass.status === 'Returned'
                  );
                  const isTrackingActive =
                    isPassCurrentlyOut &&
                    viewingPass.gpsTrackingStatus !== 'Temporarily Unavailable';

                  return (
                    <div
                      data-testid="gp-details-gps-section"
                      className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <MapPin className="w-4 h-4 text-emerald-600" />
                          <span>Live Location</span>
                        </div>
                        {isPassCurrentlyOut ? (
                          <span
                            data-testid="gp-details-gps-status-badge"
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded font-semibold text-[11px] ${
                              isTrackingActive
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${
                                isTrackingActive ? 'bg-emerald-500' : 'bg-amber-500'
                              }`}
                            />
                            {isTrackingActive ? 'Tracking Active' : 'Live tracking stopped.'}
                          </span>
                        ) : isPassCompletedOrReturned ? (
                          <span
                            data-testid="gp-details-gps-status-badge"
                            className="px-2.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-semibold text-[11px]"
                          >
                            Tracking Completed
                          </span>
                        ) : (
                          <span
                            data-testid="gp-details-gps-status-badge"
                            className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-medium text-[11px]"
                          >
                            Starts on Mark Out
                          </span>
                        )}
                      </div>

                      <GatePassLiveMap
                        gatePassId={viewingPass.id}
                        employeeName={viewingPass.employeeName}
                        branchLabel={empBranchLabel}
                        isTrackingActive={isTrackingActive}
                        currentLatitude={viewingPass.lastLatitude}
                        currentLongitude={viewingPass.lastLongitude}
                        currentAccuracy={viewingPass.lastAccuracy}
                        lastUpdatedDisplay={formatGpsTimeDisplay(viewingPass.lastLocationAt)}
                        locationHistory={viewingPass.locationHistory || []}
                        formatTimeDisplay={formatGpsTimeDisplay}
                      />

                      {viewingPass.lastLocationAt && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          <strong className="text-slate-700 dark:text-slate-200">Last Updated:</strong>{' '}
                          {formatGpsTimeDisplay(viewingPass.lastLocationAt)}
                        </div>
                      )}
                    </div>
                  );
                })()}

              {/* 5. GATE PASS APPROVAL SUMMARY */}
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                <div className="font-semibold text-slate-800 dark:text-white">Gate Pass Approval (Super Admin Authority)</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-slate-600 dark:text-slate-300">
                  <div>
                    Created By:{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {viewingPass.createdBy || viewingPass.employeeName}
                      {viewingPass.createdByRole ? ` (${viewingPass.createdByRole.replace(/_/g, ' ')})` : ''}
                    </strong>
                  </div>
                  <div>
                    Approving Authority:{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {viewingPass.approverName || 'Super Administrator'}
                    </strong>
                  </div>
                  <div>
                    Approval Status:{' '}
                    <strong className="text-slate-900 dark:text-white">
                      {viewingPass.approvedAt
                        ? `Approved by ${viewingPass.approvedBy || viewingPass.approverName || 'Super Admin'} (${viewingPass.approvedAt})`
                        : formatGatePassStatusLabel(viewingPass.status)}
                    </strong>
                  </div>
                </div>
                {viewingPass.rejectionReason && (
                  <div className="text-rose-700 font-medium">
                    Rejection Reason: {viewingPass.rejectionReason}
                  </div>
                )}
              </div>

              {/* 6. EMPLOYEE RETURN CONFIRMATION SUMMARY */}
              {(viewingPass.returnConfirmedBy || viewingPass.returnVerifiedBy) && (
                <div
                  data-testid="gp-details-return-summary"
                  className={`p-3.5 rounded-lg border space-y-1.5 ${
                    viewingPass.hasDiscrepancy
                      ? 'bg-rose-50/70 border-rose-200'
                      : 'bg-emerald-50/70 border-emerald-200'
                  }`}
                >
                  <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                    <ShieldCheck
                      className={`w-3.5 h-3.5 ${
                        viewingPass.hasDiscrepancy ? 'text-rose-600' : 'text-emerald-600'
                      }`}
                    />
                    Employee Return Confirmed — {viewingPass.status}
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-slate-700">
                    <div>
                      Confirmed By:{' '}
                      <strong>
                        {viewingPass.returnConfirmedByName || viewingPass.returnVerifiedBy}
                      </strong>
                    </div>
                    <div>
                      Confirmed At:{' '}
                      <strong>{viewingPass.returnConfirmedAt || viewingPass.returnVerifiedAt}</strong>
                    </div>
                    {viewingPass.actualReturnTime && (
                      <div>
                        Actual Return Time: <strong>{viewingPass.actualReturnTime}</strong>
                      </div>
                    )}
                    {viewingPass.actualReturnDate && (
                      <div>
                        Return Date: <strong>{viewingPass.actualReturnDate}</strong>
                      </div>
                    )}
                  </div>
                  {viewingPass.returnRemarks && (
                    <div className="text-slate-700">
                      Return Remarks: <strong>{viewingPass.returnRemarks}</strong>
                    </div>
                  )}
                  {viewingPass.hasDiscrepancy && (
                    <div className="text-rose-700 font-semibold pt-1">
                      Discrepancy: {viewingPass.discrepancySummary}
                    </div>
                  )}
                </div>
              )}

              {/* 7. ASSETS / TOOLS TAKEN & RETURNED */}
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="font-semibold text-slate-800 dark:text-white">
                  Assets / Tools Taken &amp; Returned ({viewingPass.itemsTaken?.length || 0})
                </div>
                {!viewingPass.itemsTaken || viewingPass.itemsTaken.length === 0 ? (
                  <div className="text-slate-500">No physical tools/items recorded on this Gate Pass.</div>
                ) : (
                  <div className="space-y-2.5">
                    {viewingPass.itemsTaken.map((it) => (
                      <div
                        key={it.id}
                        className="p-2.5 rounded-lg border border-slate-200 bg-slate-50/60 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <span className="font-semibold text-slate-900">{it.itemName}</span>
                            {it.toolAssetCode && (
                              <span className="ml-1.5 font-mono text-[10px] px-1.5 py-0.5 rounded bg-blue-50 text-blue-700">
                                {it.toolAssetCode}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-[11px]">
                            <span>
                              Taken: <strong>{it.quantity}</strong>
                            </span>
                            {typeof it.returnedQuantity === 'number' && (
                              <>
                                <span>
                                  Returned: <strong>{it.returnedQuantity}</strong>
                                </span>
                                {(it.missingQuantity || 0) > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold">
                                    Missing: {it.missingQuantity}
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                          <div className="p-2 rounded bg-white border border-slate-200 space-y-1">
                            <div className="font-semibold text-slate-700">Outgoing</div>
                            <div>
                              Condition: <strong>{it.condition}</strong>
                            </div>
                            {(it.remarks || it.details) && (
                              <div className="text-slate-500">Notes: {it.remarks || it.details}</div>
                            )}
                            {it.outPhoto && (
                              <img
                                src={it.outPhoto.dataUrl}
                                alt={it.outPhoto.fileName}
                                className="w-14 h-14 object-cover rounded border border-slate-200 mt-1"
                              />
                            )}
                          </div>

                          <div className="p-2 rounded bg-white border border-slate-200 space-y-1">
                            <div className="font-semibold text-slate-700">Return</div>
                            {typeof it.returnedQuantity === 'number' ? (
                              <>
                                <div>
                                  Return Condition:{' '}
                                  <strong
                                    className={
                                      it.returnCondition === 'Damaged' ||
                                      it.returnCondition === 'Missing'
                                        ? 'text-rose-600'
                                        : 'text-emerald-700'
                                    }
                                  >
                                    {it.returnCondition || 'Good'}
                                  </strong>
                                </div>
                                {it.returnRemarks && (
                                  <div className="text-slate-600">Remarks: {it.returnRemarks}</div>
                                )}
                                {it.returnPhoto && (
                                  <img
                                    src={it.returnPhoto.dataUrl}
                                    alt={it.returnPhoto.fileName}
                                    className="w-14 h-14 object-cover rounded border border-emerald-300 mt-1"
                                  />
                                )}
                              </>
                            ) : (
                              <div className="text-slate-400">Pending employee return confirmation</div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 8. GATE PASS VERIFICATION (EMPLOYEE RETURN · SUPER ADMIN VERIFICATION) */}
              {isReturnEligibleForMgmtVerify(viewingPass) && (
                <div
                  data-testid="gp-verification-panel"
                  className="p-3.5 rounded-lg border border-blue-200/80 bg-blue-50/30 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-blue-600" />
                      Return Verification (Super Admin Authority)
                    </div>
                    <span
                      data-testid="gp-details-final-status"
                      className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-semibold text-[10px]"
                    >
                      Status: {formatGatePassStatusLabel(viewingPass.status)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                    <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                      <div className="text-slate-500">Employee Return Confirmation</div>
                      <div className="font-semibold text-emerald-700 mt-0.5">Return Confirmed</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">
                        {viewingPass.returnConfirmedByName || viewingPass.employeeName}
                        {viewingPass.returnConfirmedAt ? ` · ${viewingPass.returnConfirmedAt}` : ''}
                      </div>
                    </div>

                    <div
                      data-testid="gp-sa-verification-status"
                      className="p-2.5 rounded-lg bg-white border border-slate-200"
                    >
                      <div className="text-slate-500">Super Admin Return Verification</div>
                      <div
                        className={`font-semibold mt-0.5 ${
                          viewingPass.verificationStatus === 'Verified'
                            ? 'text-emerald-700'
                            : viewingPass.verificationStatus === 'Verification Issue'
                            ? 'text-rose-600'
                            : 'text-amber-700'
                        }`}
                      >
                        {viewingPass.verificationStatus || 'Pending Super Admin Verification'}
                      </div>
                      {viewingPass.verifiedByName && (
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {viewingPass.verifiedByName}
                          {viewingPass.verifiedAt ? ` · ${viewingPass.verifiedAt}` : ''}
                        </div>
                      )}
                      {viewingPass.verificationRemarks && (
                        <div className="text-[10px] text-slate-700 mt-0.5">
                          {viewingPass.verificationRemarks}
                        </div>
                      )}
                    </div>
                  </div>

                  {viewingPass.verificationIssueResolved && (
                    <div
                      data-testid="gp-issue-resolved-banner"
                      className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] space-y-0.5"
                    >
                      <div className="font-semibold">
                        Issue Resolved by {viewingPass.verificationResolvedByName}
                      </div>
                      {viewingPass.verificationResolutionRemarks && (
                        <div>Resolution Notes: {viewingPass.verificationResolutionRemarks}</div>
                      )}
                    </div>
                  )}

                  {/* Super Admin-Only Inline Verification Controls */}
                  {getCurrentUserVerifierRole(viewingPass) === 'super_admin' &&
                    viewingPass.verificationStatus !== 'Verified' && (
                      <div className="p-3 rounded-lg bg-white border border-blue-200 space-y-2">
                        <div className="font-semibold text-slate-800">
                          Super Admin Return Verification
                        </div>
                        {saVerifyError && (
                          <div className="text-rose-600 font-medium text-[11px]">{saVerifyError}</div>
                        )}
                        <input
                          type="text"
                          data-testid="sa-verify-remarks"
                          value={saVerifyRemarks}
                          onChange={(e) => setSaVerifyRemarks(e.target.value)}
                          placeholder="Verification remarks..."
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-900"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            data-testid="sa-verify-btn"
                            onClick={() => {
                              setSaVerifyError(null);
                              const res = verifyGatePassBySuperAdmin({
                                gatePassId: viewingPass.id,
                                status: 'Verified',
                                remarks: saVerifyRemarks,
                                actor: {
                                  employeeId: currentEmployee?.id,
                                  name: currentEmployee?.fullName || 'Super Administrator',
                                  role: effectiveRole,
                                },
                              });
                              if (!res.success) setSaVerifyError(res.error || 'Verification failed.');
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold text-[11px]"
                          >
                            <Check className="w-3.5 h-3.5" />{' '}
                            {hasUnresolvedPassIssue(viewingPass)
                              ? 'Verify Return'
                              : 'Verify & Complete'}
                          </button>
                          <button
                            type="button"
                            data-testid="sa-issue-btn"
                            onClick={() => {
                              setSaVerifyError(null);
                              const res = verifyGatePassBySuperAdmin({
                                gatePassId: viewingPass.id,
                                status: 'Verification Issue',
                                remarks: saVerifyRemarks,
                                actor: {
                                  employeeId: currentEmployee?.id,
                                  name: currentEmployee?.fullName || 'Super Administrator',
                                  role: effectiveRole,
                                },
                              });
                              if (!res.success)
                                setSaVerifyError(res.error || 'Failed to raise issue.');
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold text-[11px]"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" /> Raise Verification Issue
                          </button>
                        </div>
                      </div>
                    )}

                  {/* Super Admin-Only Discrepancy / Issue Resolution */}
                  {roleGroup === 'super_admin' &&
                    canManagePass &&
                    currentEmployee?.id !== viewingPass.employeeId &&
                    hasUnresolvedPassIssue(viewingPass) && (
                      <div
                        data-testid="gp-issue-resolution-panel"
                        className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 space-y-2"
                      >
                        <div className="font-semibold text-amber-900 flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                          Resolve Discrepancy / Verification Issue (Super Admin)
                        </div>
                        {resolveError && (
                          <div className="text-rose-600 font-medium text-[11px]">{resolveError}</div>
                        )}
                        <input
                          type="text"
                          data-testid="resolve-issue-remarks"
                          value={resolveRemarks}
                          onChange={(e) => setResolveRemarks(e.target.value)}
                          placeholder="Resolution remarks (required)..."
                          className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-slate-900"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            data-testid="resolve-issue-btn"
                            onClick={() => {
                              setResolveError(null);
                              const res = resolveGatePassVerificationIssue({
                                gatePassId: viewingPass.id,
                                resolutionRemarks: resolveRemarks,
                                completePass: false,
                                actor: {
                                  employeeId: currentEmployee?.id,
                                  name: currentEmployee?.fullName || effectiveRole,
                                  role: effectiveRole,
                                },
                              });
                              if (!res.success) setResolveError(res.error || 'Resolution failed.');
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold text-[11px]"
                          >
                            <Check className="w-3.5 h-3.5" /> Resolve Issue
                          </button>
                          <button
                            type="button"
                            data-testid="resolve-complete-btn"
                            onClick={() => {
                              setResolveError(null);
                              const res = resolveGatePassVerificationIssue({
                                gatePassId: viewingPass.id,
                                resolutionRemarks: resolveRemarks,
                                completePass: true,
                                actor: {
                                  employeeId: currentEmployee?.id,
                                  name: currentEmployee?.fullName || effectiveRole,
                                  role: effectiveRole,
                                },
                              });
                              if (!res.success) setResolveError(res.error || 'Resolution failed.');
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-[11px]"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" /> Resolve &amp; Complete
                          </button>
                        </div>
                      </div>
                    )}
                </div>
              )}

              {/* 9. MANUAL GATE PASS PHOTO / PROOF */}
              <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800 dark:text-white">
                    Gate Pass Photo / Proof
                  </span>
                  <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer text-[11px] font-medium">
                    <Upload className="w-3 h-3" /> Upload / Replace Photo
                    <input
                      type="file"
                      accept="image/*"
                      data-testid="detail-proof-upload-input"
                      className="hidden"
                      onChange={(e) =>
                        readImageFile(e.target.files?.[0], viewingPass.id, (photo) => {
                          uploadGatePassProof(viewingPass.id, photo);
                        })
                      }
                    />
                  </label>
                </div>
                {viewingPass.proofPhoto ? (
                  <div className="flex items-start gap-3">
                    <img
                      src={viewingPass.proofPhoto.dataUrl}
                      alt={viewingPass.proofPhoto.fileName}
                      className="w-20 h-20 object-cover rounded-lg border border-slate-200"
                    />
                    <div className="space-y-1 text-[11px] text-slate-600">
                      <div className="font-semibold text-slate-900">
                        {viewingPass.proofPhoto.fileName}
                      </div>
                      <div>Uploaded By: {viewingPass.proofPhoto.uploadedBy}</div>
                      <div>Uploaded At: {viewingPass.proofPhoto.uploadedAt}</div>
                    </div>
                  </div>
                ) : (
                  <div className="text-slate-500">No proof photo uploaded yet.</div>
                )}
              </div>

              {/* 10. BUSINESS TIMELINE (Hiding noisy technical GPS pings & developer codes) */}
              {(() => {
                const businessActivity = (viewingPass.activityLog || []).filter(
                  (act) =>
                    act.action !== 'GPS Location Recorded' &&
                    act.eventCode !== 'GPS_LOCATION_RECORDED'
                );
                if (businessActivity.length === 0) return null;
                return (
                  <div className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="font-semibold text-slate-800 dark:text-white flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-blue-600" />
                      Activity Timeline ({businessActivity.length})
                    </div>
                    <div className="space-y-1.5">
                      {businessActivity.map((act) => (
                        <div
                          key={act.id}
                          className="flex items-start justify-between gap-2 p-2 rounded bg-slate-50 dark:bg-slate-800/40 text-[11px]"
                        >
                          <div>
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {act.action}
                            </span>
                            <span className="text-slate-500"> · by {act.user}</span>
                          </div>
                          <span className="tabular-nums text-slate-400 shrink-0">
                            {act.timestamp}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* APPROVE MODAL */}
      {approveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[90vh] overflow-y-auto p-5 shadow-xl space-y-3.5 text-xs">
            <h4 className="font-semibold text-sm text-slate-900">
              Review &amp; Approve Gate Pass — {approveTarget.passNumber}
            </h4>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5 text-[11px] text-slate-700">
              <div>
                <strong>{approveTarget.employeeName}</strong> ({approveTarget.employeeId}) ·{' '}
                {approveTarget.department}
                {approveTarget.branchName ? ` · ${approveTarget.branchName}` : ''}
              </div>
              <div>
                Purpose: <strong>{approveTarget.purpose}</strong> · Out:{' '}
                <strong>{approveTarget.departureTime}</strong> · Expected Return:{' '}
                <strong>{approveTarget.expectedReturnTime}</strong>
              </div>
              <div>
                Reason: <strong>{approveTarget.reason}</strong>
              </div>
              {approveTarget.remarks && <div>Remarks: {approveTarget.remarks}</div>}
              {approveTarget.customerDetails && (
                <div className="pt-1 border-t border-slate-200">
                  Customer: <strong>{approveTarget.customerDetails.customerName}</strong> (
                  {approveTarget.customerDetails.customerContact}) ·{' '}
                  {approveTarget.customerDetails.customerAddress}
                  {approveTarget.customerDetails.billInvoiceNumber
                    ? ` · Invoice: ${approveTarget.customerDetails.billInvoiceNumber}`
                    : ''}
                  {approveTarget.customerDetails.salesOrderNumber
                    ? ` · SO: ${approveTarget.customerDetails.salesOrderNumber}`
                    : ''}
                </div>
              )}
              {approveTarget.branchVisitDetails && (
                <div className="pt-1 border-t border-slate-200">
                  Route:{' '}
                  <strong>
                    {approveTarget.branchVisitDetails.fromBranch} →{' '}
                    {approveTarget.branchVisitDetails.toBranch}
                  </strong>
                </div>
              )}
              {approveTarget.itemsTaken && approveTarget.itemsTaken.length > 0 && (
                <div className="pt-1 border-t border-slate-200 space-y-1">
                  <div className="font-semibold text-slate-800">
                    Tools / Assets Taken ({approveTarget.itemsTaken.length}):
                  </div>
                  {approveTarget.itemsTaken.map((it) => (
                    <div key={it.id} className="flex items-center justify-between gap-2">
                      <span>
                        {it.itemName} (Qty: {it.quantity} · {it.condition})
                      </span>
                      {it.outPhoto && (
                        <img
                          src={it.outPhoto.dataUrl}
                          alt={it.itemName}
                          className="w-7 h-7 rounded object-cover border border-slate-200"
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Manual Gate Pass Proof Photo{' '}
                {attendanceRules.gatePassSettings.proofPhotoRequired && !approveTarget.proofPhoto
                  ? '*'
                  : '(Optional)'}
              </label>
              <input
                type="file"
                accept="image/*"
                data-testid="approve-modal-proof-input"
                onChange={(e) =>
                  readImageFile(e.target.files?.[0], approveTarget.id, (photo) => {
                    setApproveProofPhoto(photo);
                  })
                }
                className="w-full text-[11px] text-slate-500 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:bg-blue-50 file:text-blue-700"
              />
              {(approveProofPhoto || approveTarget.proofPhoto) && (
                <div className="text-[11px] text-emerald-700 mt-1">
                  Attached: {(approveProofPhoto || approveTarget.proofPhoto)?.fileName}
                </div>
              )}
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">Approval Remarks</label>
              <input
                type="text"
                data-testid="approve-modal-remarks"
                value={approveRemarksInput}
                onChange={(e) => setApproveRemarksInput(e.target.value)}
                placeholder="Approved for movement..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setApproveTarget(null)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="approve-modal-confirm-btn"
                onClick={() => {
                  const ok = approveMovementDirect(
                    approveTarget.id,
                    approveRemarksInput,
                    approveProofPhoto || undefined,
                    currentEmployee
                      ? { employeeId: currentEmployee.id, name: currentEmployee.fullName }
                      : undefined
                  );
                  if (ok) setApproveTarget(null);
                }}
                className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
              >
                Confirm Approval
              </button>
            </div>
          </div>
        </div>
      )}

      {/* REJECT MODAL */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-5 shadow-xl space-y-3.5 text-xs">
            <h4 className="font-semibold text-sm text-rose-700">
              Reject Gate Pass — {rejectTarget.passNumber}
            </h4>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Rejection Reason{' '}
                {attendanceRules.gatePassSettings.rejectionReasonRequired ? '*' : '(Optional)'}
              </label>
              <textarea
                rows={3}
                data-testid="reject-modal-reason-input"
                value={rejectReasonInput}
                onChange={(e) => setRejectReasonInput(e.target.value)}
                placeholder="Provide clear reason for rejecting this Gate Pass..."
                className="w-full px-3 py-2 rounded-lg border border-rose-300"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-slate-600"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="reject-modal-confirm-btn"
                onClick={() => {
                  const ok = rejectMovementDirect(
                    rejectTarget.id,
                    rejectReasonInput,
                    currentEmployee
                      ? { employeeId: currentEmployee.id, name: currentEmployee.fullName }
                      : undefined
                  );
                  if (ok) setRejectTarget(null);
                }}
                className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MANAGE OUT TOOLS MODAL */}
      {manageToolsTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-2xl max-h-[90vh] shadow-xl flex flex-col overflow-hidden text-xs">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-indigo-600" />
                  Attach / Update Out Tools — {manageToolsTarget.passNumber}
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {manageToolsTarget.employeeName} ({manageToolsTarget.employeeId}) · Select tools
                  from Tool Master and attach Out Photos.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManageToolsTarget(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {manageToolsError && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                  {manageToolsError}
                </div>
              )}

              <div>
                <label className="block font-medium text-slate-600 mb-1">
                  Select Existing Tool from Tool Master (
                  {
                    electricalTools.filter(
                      (t) => t.status === 'Available' || t.activeGatePassId === manageToolsTarget.id
                    ).length
                  }{' '}
                  available)
                </label>
                <select
                  aria-label="Select Existing Tool from Tool Master"
                  data-testid="manage-tool-select"
                  value=""
                  onChange={(e) => {
                    if (e.target.value) addExistingToolToManage(e.target.value);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-indigo-200 bg-white text-slate-900 font-medium"
                >
                  <option value="">[ Select Existing Tool from Tool Master ]</option>
                  {electricalTools.map((tool) => {
                    const alreadySelected = manageToolsDraft.some((it) => it.toolId === tool.id);
                    const linkedHere = tool.activeGatePassId === manageToolsTarget.id;
                    const isUnavailable = (tool.status !== 'Available' && !linkedHere) || alreadySelected;
                    return (
                      <option key={tool.id} value={tool.id} disabled={isUnavailable}>
                        {tool.name} — {tool.assetCode} [{alreadySelected ? 'Selected' : tool.status}]
                      </option>
                    );
                  })}
                </select>
              </div>

              {manageToolsDraft.length === 0 ? (
                <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 text-slate-500 text-center">
                  No tools attached yet. Select a tool from Tool Master above.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {manageToolsDraft.map((item, idx) => (
                    <div
                      key={item.id}
                      data-testid={`manage-item-row-${idx}`}
                      className="p-3 rounded-lg border border-slate-200 bg-slate-50/60 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-slate-900 flex flex-wrap items-center gap-1.5">
                            <span>{item.itemName}</span>
                            {item.toolAssetCode && (
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                {item.toolAssetCode}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">{item.details}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setManageToolsDraft((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label="Remove tool"
                          className="p-1 text-rose-500 hover:text-rose-700"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <div className="sm:col-span-2">
                          <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                            Taken Qty *
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={item.quantity}
                            onChange={(e) =>
                              setManageToolsDraft((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, quantity: Number(e.target.value) } : r
                                )
                              )
                            }
                            className="w-full px-2 py-1.5 border border-slate-200 rounded-lg bg-white font-mono"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                            Condition at Out *
                          </label>
                          <select
                            value={item.condition}
                            onChange={(e) =>
                              setManageToolsDraft((prev) =>
                                prev.map((r, i) =>
                                  i === idx
                                    ? { ...r, condition: e.target.value as GatePassOutCondition }
                                    : r
                                )
                              )
                            }
                            className="w-full px-2 py-1.5 border border-slate-200 rounded-lg bg-white"
                          >
                            <option value="Good">Good</option>
                            <option value="Fair">Fair</option>
                            <option value="Damaged">Damaged</option>
                            <option value="Other">Other</option>
                          </select>
                        </div>
                        <div className="sm:col-span-4">
                          <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                            Out Remarks
                          </label>
                          <input
                            type="text"
                            value={item.remarks || ''}
                            onChange={(e) =>
                              setManageToolsDraft((prev) =>
                                prev.map((r, i) =>
                                  i === idx ? { ...r, remarks: e.target.value } : r
                                )
                              )
                            }
                            placeholder="Condition notes at exit..."
                            className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg bg-white"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                            Out Photo
                          </label>
                          <label className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer text-[11px] font-medium">
                            <Camera className="w-3 h-3 text-blue-600" />
                            {item.outPhoto ? 'Change' : 'Upload'}
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              className="hidden"
                              onChange={(e) =>
                                readToolPhotoFile(
                                  e.target.files?.[0],
                                  {
                                    gatePassId: manageToolsTarget.id,
                                    employeeId: manageToolsTarget.employeeId,
                                    toolId: item.toolId,
                                    action: 'OUT',
                                  },
                                  (photo) =>
                                    setManageToolsDraft((prev) =>
                                      prev.map((r, i) =>
                                        i === idx ? { ...r, outPhoto: photo } : r
                                      )
                                    )
                                )
                              }
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setManageToolsTarget(null)}
                className="px-4 py-1.5 rounded-lg border border-slate-200 bg-white font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                data-testid="manage-tools-save-btn"
                onClick={() => {
                  setManageToolsError(null);
                  const ok = updateGatePassItems(
                    manageToolsTarget.id,
                    manageToolsDraft,
                    currentEmployee
                      ? { employeeId: currentEmployee.id, name: currentEmployee.fullName }
                      : undefined
                  );
                  if (ok) {
                    setManageToolsTarget(null);
                  } else {
                    setManageToolsError('Failed to update Gate Pass tools.');
                  }
                }}
                className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold"
              >
                Save Tools
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CONFIRM RETURN MODAL */}
      {returnTarget &&
        (() => {
          const hasPendingMissing = rvItems.some(
            (r) => Math.max(0, r.takenQuantity - r.returnedQuantity) > 0 || r.returnCondition === 'Missing'
          );
          const hasPendingDamaged = rvItems.some((r) => r.returnCondition === 'Damaged');
          const hasPendingVisitIssue =
            returnTarget.purpose === 'Customer Visit' && rvVisitCompleted === 'No';
          const previewStatusLabel = hasPendingMissing
            ? 'Item Discrepancy'
            : hasPendingDamaged
            ? 'Returned - Damaged'
            : hasPendingVisitIssue
            ? 'Returned - Verification Required'
            : 'Return Confirmed';
          const ownerRecord = employees.find((e) => e.id === returnTarget.employeeId);
          const ownerDesignation = returnTarget.designation || ownerRecord?.designation || 'Staff';
          const ownerBranch =
            returnTarget.branchName || ownerRecord?.branchName || ownerRecord?.branch || 'Head Office';

          return (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-3xl max-h-[92vh] shadow-xl flex flex-col overflow-hidden text-xs">
                <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <div>
                    <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <LogIn className="w-4 h-4 text-emerald-600" />
                      Confirm Return — {returnTarget.passNumber}
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {returnTarget.employeeName} ({returnTarget.employeeId}) ·{' '}
                      {returnTarget.department} · {returnTarget.purpose}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReturnTarget(null)}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                  {rvError && (
                    <div
                      data-testid="rv-error-banner"
                      className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium"
                    >
                      {rvError}
                    </div>
                  )}

                  {/* Original Gate Pass Summary */}
                  <div
                    data-testid="rv-original-summary"
                    className="p-3.5 rounded-lg bg-slate-50 border border-slate-200/80 space-y-2.5"
                  >
                    <div className="font-semibold text-slate-800">Employee &amp; Gate Pass Summary</div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] text-slate-600">
                      <div>
                        Employee ID: <strong className="font-mono text-slate-900">{returnTarget.employeeId}</strong>
                      </div>
                      <div>
                        Employee Name: <strong className="text-slate-900">{returnTarget.employeeName}</strong>
                      </div>
                      <div>
                        Department: <strong className="text-slate-900">{returnTarget.department}</strong>
                      </div>
                      <div>
                        Designation: <strong className="text-slate-900">{ownerDesignation}</strong>
                      </div>
                      <div>
                        Branch: <strong className="text-slate-900">{ownerBranch}</strong>
                      </div>
                      <div>
                        Out Time: <strong className="tabular-nums text-slate-900">{returnTarget.actualOutTime || returnTarget.departureTime}</strong>
                      </div>
                      <div>
                        Expected Return: <strong className="tabular-nums text-slate-900">{returnTarget.expectedReturnTime}</strong>
                      </div>
                      <div>
                        Approver: <strong className="text-slate-900">{returnTarget.approverName}</strong>
                      </div>
                      <div>
                        Purpose: <strong className="text-slate-900">{returnTarget.purpose}</strong>
                      </div>
                    </div>

                    {returnTarget.purpose === 'Customer Visit' && returnTarget.customerDetails && (
                      <div className="pt-2 border-t border-slate-200 grid grid-cols-2 gap-1.5 text-[11px] text-slate-600">
                        <div>
                          Customer: <strong className="text-slate-900">{returnTarget.customerDetails.customerName}</strong>
                        </div>
                        <div>
                          Contact: <strong className="text-slate-900">{returnTarget.customerDetails.customerContact}</strong>
                        </div>
                        <div className="col-span-2">
                          Address: <strong className="text-slate-900">{returnTarget.customerDetails.customerAddress}</strong>
                        </div>
                      </div>
                    )}

                    {isBranchVisitPurpose(returnTarget.purpose) && returnTarget.branchVisitDetails && (
                      <div className="pt-2 border-t border-slate-200 grid grid-cols-2 gap-1.5 text-[11px] text-slate-600">
                        <div>
                          From Branch: <strong className="text-slate-900">{returnTarget.branchVisitDetails.fromBranch}</strong>
                        </div>
                        <div>
                          To Branch: <strong className="text-slate-900">{returnTarget.branchVisitDetails.toBranch}</strong>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Actual Return Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block font-medium text-slate-600 mb-1">
                        Actual Return Time *
                      </label>
                      <input
                        type="text"
                        data-testid="rv-actual-return-time"
                        value={rvActualReturnTime}
                        readOnly={outTimeMode === 'AUTOMATIC'}
                        onChange={(e) => setRvActualReturnTime(e.target.value)}
                        placeholder="e.g. 05:18 PM"
                        className="w-full px-3 py-2 rounded-lg border border-blue-200 bg-blue-50/50 font-mono font-semibold text-blue-900"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-600 mb-1">Return Date *</label>
                      <input
                        type="date"
                        data-testid="rv-actual-return-date"
                        value={rvActualReturnDate}
                        onChange={(e) => setRvActualReturnDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 font-mono text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-600 mb-1">Returned By</label>
                      <input
                        type="text"
                        data-testid="rv-returned-by"
                        value={rvReturnedBy}
                        readOnly
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-100 text-slate-800 font-medium"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-600 mb-1">Return Status</label>
                      <div
                        data-testid="rv-return-status"
                        className={`w-full px-3 py-2 rounded-lg border font-semibold ${
                          hasPendingMissing || hasPendingDamaged
                            ? 'border-rose-200 bg-rose-50 text-rose-700'
                            : hasPendingVisitIssue
                            ? 'border-amber-200 bg-amber-50 text-amber-700'
                            : 'border-teal-200 bg-teal-50 text-teal-800'
                        }`}
                      >
                        {previewStatusLabel}
                      </div>
                    </div>
                  </div>

                  {returnTarget.purpose === 'Customer Visit' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-lg border border-blue-200/70 bg-blue-50/30">
                      <div>
                        <label className="block font-medium text-slate-700 mb-1">
                          Visit Completed *
                        </label>
                        <select
                          data-testid="rv-visit-completed"
                          value={rvVisitCompleted}
                          onChange={(e) => setRvVisitCompleted(e.target.value as 'Yes' | 'No')}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-200 bg-white font-medium text-slate-900"
                        >
                          <option value="Yes">Yes — Completed</option>
                          <option value="No">No — Verification Required</option>
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-medium text-slate-700 mb-1">
                          Visit Outcome / Notes (Optional)
                        </label>
                        <input
                          type="text"
                          data-testid="rv-visit-outcome"
                          value={rvVisitOutcomeNotes}
                          onChange={(e) => setRvVisitOutcomeNotes(e.target.value)}
                          placeholder="Customer demo completed, invoice acknowledged..."
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-900"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label className="block font-medium text-slate-600 mb-1">Return Remarks</label>
                    <input
                      type="text"
                      data-testid="rv-return-remarks"
                      value={rvReturnRemarks}
                      onChange={(e) => setRvReturnRemarks(e.target.value)}
                      placeholder="General notes on return..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-900"
                    />
                  </div>

                  {/* Per-Tool Return Verification */}
                  {rvItems.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                        <Wrench className="w-3.5 h-3.5 text-indigo-600" />
                        Assets / Tools Taken &amp; Returned ({rvItems.length})
                      </div>

                      {rvItems.map((it, idx) => {
                        const missingQty = Math.max(0, it.takenQuantity - it.returnedQuantity);
                        const remarkRequired =
                          it.returnCondition === 'Damaged' || it.returnCondition === 'Missing';

                        return (
                          <div
                            key={it.itemId}
                            data-testid={`rv-item-card-${idx}`}
                            className={`p-3 rounded-lg border space-y-2.5 ${
                              missingQty > 0 || remarkRequired
                                ? 'border-rose-200 bg-rose-50/30'
                                : 'border-slate-200 bg-slate-50/50'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <div className="font-semibold text-slate-900">{it.itemName}</div>
                                <div className="text-[11px] text-slate-500 mt-0.5">
                                  Taken Qty: <strong className="text-slate-800">{it.takenQuantity}</strong> · Condition at Out:{' '}
                                  <strong className="text-slate-800">{it.outCondition}</strong>
                                </div>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                              <div>
                                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                  Returned Qty *
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={it.takenQuantity}
                                  data-testid={`rv-returned-qty-${idx}`}
                                  value={it.returnedQuantity}
                                  onChange={(e) => {
                                    const val = Math.max(
                                      0,
                                      Math.min(it.takenQuantity, Number(e.target.value))
                                    );
                                    setRvItems((prev) =>
                                      prev.map((row, i) =>
                                        i === idx
                                          ? { ...row, returnedQuantity: Number.isFinite(val) ? val : 0 }
                                          : row
                                      )
                                    );
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                  Missing Qty
                                </label>
                                <div
                                  className={`px-2.5 py-1.5 rounded-lg border font-mono font-bold ${
                                    missingQty > 0
                                      ? 'bg-rose-50 border-rose-200 text-rose-700'
                                      : 'bg-slate-100 border-slate-200 text-slate-600'
                                  }`}
                                >
                                  {missingQty}
                                </div>
                              </div>

                              <div className="sm:col-span-2">
                                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                  Return Condition *
                                </label>
                                <select
                                  data-testid={`rv-return-condition-${idx}`}
                                  value={it.returnCondition}
                                  onChange={(e) => {
                                    const cond = e.target.value as GatePassReturnCondition;
                                    setRvItems((prev) =>
                                      prev.map((row, i) =>
                                        i === idx
                                          ? {
                                              ...row,
                                              returnCondition: cond,
                                              returnedQuantity:
                                                cond === 'Missing' ? 0 : row.returnedQuantity,
                                            }
                                          : row
                                      )
                                    );
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                                >
                                  <option value="Good">Good</option>
                                  <option value="Fair">Fair</option>
                                  <option value="Damaged">Damaged</option>
                                  <option value="Missing">Missing</option>
                                  <option value="Other">Other</option>
                                </select>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-start">
                              <div>
                                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                  Return Remarks{' '}
                                  {remarkRequired ? (
                                    <span className="text-rose-600">* (Required)</span>
                                  ) : (
                                    '(Optional)'
                                  )}
                                </label>
                                <input
                                  type="text"
                                  value={it.returnRemarks}
                                  onChange={(e) =>
                                    setRvItems((prev) =>
                                      prev.map((row, i) =>
                                        i === idx ? { ...row, returnRemarks: e.target.value } : row
                                      )
                                    )
                                  }
                                  placeholder="Inspection notes..."
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                  Return Photo
                                </label>
                                <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer text-[11px] font-medium">
                                  <Camera className="w-3.5 h-3.5 text-emerald-600" />
                                  {it.returnPhoto ? 'Replace Photo' : 'Upload / Capture'}
                                  <input
                                    type="file"
                                    accept="image/*"
                                    capture="environment"
                                    className="hidden"
                                    onChange={(e) =>
                                      readToolPhotoFile(
                                        e.target.files?.[0],
                                        {
                                          gatePassId: returnTarget.id,
                                          employeeId: returnTarget.employeeId,
                                          toolId: it.toolId,
                                          action: 'RETURN',
                                        },
                                        (photo) =>
                                          setRvItems((prev) =>
                                            prev.map((row, i) =>
                                              i === idx ? { ...row, returnPhoto: photo } : row
                                            )
                                          )
                                      )
                                    }
                                  />
                                </label>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500">
                    Confirmed By:{' '}
                    <strong className="text-slate-700">
                      {currentEmployee?.fullName || effectiveRole}
                    </strong>
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setReturnTarget(null)}
                      className="px-4 py-1.5 rounded-lg border border-slate-200 bg-white font-medium text-slate-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      data-testid="rv-confirm-btn"
                      onClick={() => {
                        setRvError(null);
                        stopActiveGpsWatch();

                        const finalizeReturn = (returnGps?: {
                          latitude?: number;
                          longitude?: number;
                          accuracy?: number;
                        }) => {
                          const actualSysReturnTime =
                            outTimeMode === 'AUTOMATIC'
                              ? formatCurrentSystemTime12h(new Date())
                              : rvActualReturnTime;
                          const res = confirmMovementReturnVerification({
                            gatePassId: returnTarget.id,
                            actualReturnTime: actualSysReturnTime,
                            actualReturnDate: rvActualReturnDate,
                            returnedBy: currentEmployee?.fullName || returnTarget.employeeName,
                            returnedByEmployeeId: currentEmployee?.id || returnTarget.employeeId,
                            returnRemarks: rvReturnRemarks,
                            visitCompleted:
                              returnTarget.purpose === 'Customer Visit'
                                ? rvVisitCompleted
                                : undefined,
                            visitOutcomeNotes:
                              returnTarget.purpose === 'Customer Visit'
                                ? rvVisitOutcomeNotes
                                : undefined,
                            returnGps,
                            verifiedItems: rvItems.map((row) => ({
                              itemId: row.itemId,
                              toolId: row.toolId,
                              returnedQuantity: row.returnedQuantity,
                              returnCondition: row.returnCondition,
                              returnRemarks: row.returnRemarks,
                              returnPhoto: row.returnPhoto,
                            })),
                            verifier: {
                              employeeId: currentEmployee?.id,
                              name: currentEmployee?.fullName || effectiveRole,
                              role: effectiveRole,
                            },
                          });
                          if (!res.success) {
                            setRvError(res.error || 'Return confirmation failed.');
                            return;
                          }
                          setReturnTarget(null);
                        };

                        if (
                          isGpsRequiredForPurpose(returnTarget.purpose) &&
                          typeof navigator !== 'undefined' &&
                          navigator.geolocation
                        ) {
                          requestBrowserCurrentPosition(
                            (pos) => {
                              finalizeReturn({
                                latitude: pos.coords.latitude,
                                longitude: pos.coords.longitude,
                                accuracy: pos.coords.accuracy,
                              });
                            },
                            () => {
                              finalizeReturn({
                                latitude: returnTarget.lastLatitude ?? returnTarget.outLatitude,
                                longitude: returnTarget.lastLongitude ?? returnTarget.outLongitude,
                                accuracy: returnTarget.lastAccuracy ?? returnTarget.outAccuracy,
                              });
                            }
                          );
                        } else {
                          finalizeReturn();
                        }
                      }}
                      className={`px-4 py-1.5 rounded-lg text-white font-semibold ${
                        hasPendingMissing || hasPendingDamaged
                          ? 'bg-rose-600 hover:bg-rose-500'
                          : 'bg-emerald-600 hover:bg-emerald-500'
                      }`}
                    >
                      {previewStatusLabel === 'Return Confirmed'
                        ? 'Confirm Return'
                        : `Confirm Return (${previewStatusLabel})`}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

      {/* CREATE GATE PASS MODAL (ALL BUSINESS FIELDS RESTORED) */}
      {isNewPassOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-2xl max-h-[92vh] shadow-xl flex flex-col overflow-hidden text-slate-800 dark:text-white">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h4 className="font-semibold text-sm">Create Staff Movement Gate Pass</h4>
              <button
                type="button"
                onClick={() => setIsNewPassOpen(false)}
                aria-label="Close modal"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {formError && (
                <div
                  data-testid="gatepass-form-error"
                  className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium"
                >
                  {formError}
                </div>
              )}

              {/* Row 1: Employee, Date, Movement Type */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">
                    {canSelectBranchEmployee ? 'Employee *' : 'Employee *'}
                  </label>
                  {canSelectBranchEmployee ? (
                    <select
                      data-testid="gp-employee-select"
                      value={selectedEmployee?.id || employeeId}
                      onChange={(e) => setEmployeeId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-800 font-medium"
                    >
                      {creatableBranchEmployees.map((empItem) => (
                        <option key={empItem.id} value={empItem.id}>
                          {empItem.fullName} ({empItem.id} · {empItem.branchId || empItem.branch})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      readOnly
                      data-testid="gp-employee-select"
                      value={
                        currentEmployee
                          ? `${currentEmployee.fullName} (${currentEmployee.id})`
                          : ''
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-100 text-slate-800 font-medium cursor-not-allowed"
                    />
                  )}
                </div>

                <div>
                  <label className="block font-medium text-slate-600 mb-1">Date *</label>
                  <input
                    type="date"
                    required
                    value={movementDate}
                    onChange={(e) => setMovementDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-600 mb-1">Movement Type *</label>
                  <select
                    data-testid="gp-purpose-select"
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value as GatePassPurpose)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 font-semibold"
                  >
                    {GATE_PASS_PURPOSES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 2: Out Time, Expected Return Time, Approver */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Out Time *</label>
                  {outTimeMode === 'AUTOMATIC' ? (
                    <div
                      data-testid="gp-auto-outtime-display"
                      className="w-full px-3 py-2 rounded-lg border border-blue-200 bg-blue-50/70 font-mono font-semibold text-blue-800"
                    >
                      {liveNowDisplay}
                    </div>
                  ) : (
                    <input
                      type="text"
                      data-testid="gp-manual-outtime-input"
                      value={manualOutTime}
                      onChange={(e) => setManualOutTime(e.target.value)}
                      placeholder="e.g. 04:00 PM"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 font-mono"
                    />
                  )}
                </div>

                <div>
                  <label className="block font-medium text-slate-600 mb-1">
                    Expected Return Time{' '}
                    {attendanceRules.gatePassSettings.returnTimeRequired ? '*' : ''}
                  </label>
                  <input
                    type="text"
                    data-testid="gp-expected-return-input"
                    value={expectedReturnTime}
                    onChange={(e) => setExpectedReturnTime(e.target.value)}
                    placeholder="e.g. 05:30 PM"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-600 mb-1">
                    Approver / Authority *
                  </label>
                  <select
                    data-testid="gp-approver-select"
                    value={approverEmployeeId}
                    onChange={(e) => setApproverEmployeeId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  >
                    <option value="">Select Approver</option>
                    {eligibleApprovers.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.fullName} ({a.id} · {a.designation})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Conditional Customer Visit Details */}
              {purpose === 'Customer Visit' && (
                <div
                  data-testid="gp-customer-fields"
                  className="p-3.5 rounded-lg border border-blue-200/70 bg-blue-50/30 space-y-3"
                >
                  <div className="font-semibold text-slate-800">Customer Visit Details</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-600 mb-1">
                        Customer Name *
                      </label>
                      <input
                        type="text"
                        data-testid="gp-customer-name"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="e.g. Apex Electricals"
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-600 mb-1">
                        Customer Contact *
                      </label>
                      <input
                        type="text"
                        data-testid="gp-customer-contact"
                        value={customerContact}
                        onChange={(e) => setCustomerContact(e.target.value)}
                        placeholder="e.g. 9876543210"
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-medium text-slate-600 mb-1">
                        Customer Address *
                      </label>
                      <input
                        type="text"
                        data-testid="gp-customer-address"
                        value={customerAddress}
                        onChange={(e) => setCustomerAddress(e.target.value)}
                        placeholder="Full client site / office address"
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-600 mb-1">Company Name</label>
                      <input
                        type="text"
                        data-testid="gp-customer-company"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="Optional company name"
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block font-medium text-slate-600 mb-1">
                          Bill / Invoice #
                        </label>
                        <input
                          type="text"
                          data-testid="gp-customer-invoice"
                          value={billInvoiceNumber}
                          onChange={(e) => setBillInvoiceNumber(e.target.value)}
                          placeholder="Optional"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-600 mb-1">
                          Sales Order #
                        </label>
                        <input
                          type="text"
                          data-testid="gp-customer-so"
                          value={salesOrderNumber}
                          onChange={(e) => setSalesOrderNumber(e.target.value)}
                          placeholder="Optional"
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Conditional Branch Visit Details */}
              {isBranchVisitPurpose(purpose) && (
                <div
                  data-testid="gp-branch-fields"
                  className="p-3.5 rounded-lg border border-indigo-200/70 bg-indigo-50/30 space-y-3"
                >
                  <div className="font-semibold text-slate-800">Branch Visit Details</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-600 mb-1">From Branch *</label>
                      <select
                        data-testid="gp-from-branch"
                        value={sourceBranchId}
                        onChange={(e) => setSourceBranchId(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                      >
                        <option value="">Select From Branch</option>
                        {canonicalBranches.map((b) => (
                          <option key={b.branchId} value={b.branchId}>
                            {b.branchId} — {b.branchName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-600 mb-1">
                        Destination Branch *
                      </label>
                      <select
                        data-testid="gp-to-branch"
                        value={destinationBranchId}
                        onChange={(e) => setDestinationBranchId(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
                      >
                        <option value="">Select Destination Branch</option>
                        {canonicalBranches
                          .filter((b) => b.branchId !== sourceBranchId)
                          .map((b) => (
                            <option key={b.branchId} value={b.branchId}>
                              {b.branchId} — {b.branchName}
                            </option>
                          ))}
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* Reason, Remarks & Vehicle */}
              <div className="space-y-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">
                    {purpose === 'Personal Visit' ? 'Reason *' : 'Visit Purpose / Reason *'}
                  </label>
                  <input
                    type="text"
                    data-testid="gp-reason-input"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Enter purpose or reason for movement..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-medium text-slate-600 mb-1">Remarks</label>
                    <input
                      type="text"
                      data-testid="gp-remarks-input"
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      placeholder="Additional instructions or notes (optional)"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 mb-1">Vehicle Number</label>
                    <input
                      type="text"
                      value={vehicleNumber}
                      onChange={(e) => setVehicleNumber(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Tools / Items Taken Out */}
              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                      <Wrench className="w-3.5 h-3.5 text-indigo-600" />
                      Tools / Items Taken Out
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Select tools from Tool Master (
                      {electricalTools.filter((t) => t.status === 'Available').length} available).
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid="gp-add-item-btn"
                    onClick={addItemRow}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-medium text-[11px] self-start sm:self-auto"
                  >
                    <Plus className="w-3 h-3" /> Add Non-Catalog Item
                  </button>
                </div>

                <select
                  aria-label="Select Existing Tool from Tool Master"
                  data-testid="gp-tool-select"
                  value=""
                  onChange={(e) => {
                    if (e.target.value) addExistingTool(e.target.value);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-indigo-200 bg-white text-slate-900 font-medium"
                >
                  <option value="">[ Select Existing Tool from Tool Master ]</option>
                  {electricalTools.map((tool) => {
                    const alreadySelected = itemsTaken.some((it) => it.toolId === tool.id);
                    const isUnavailable = tool.status !== 'Available' || alreadySelected;
                    return (
                      <option key={tool.id} value={tool.id} disabled={isUnavailable}>
                        {tool.name} — {tool.assetCode} [{alreadySelected ? 'Selected' : tool.status}]
                      </option>
                    );
                  })}
                </select>

                {itemsTaken.length > 0 && (
                  <div className="space-y-2.5">
                    {itemsTaken.map((item, idx) => (
                      <div
                        key={item.id}
                        data-testid={`gp-item-row-${idx}`}
                        className="bg-white p-3 rounded-lg border border-slate-200 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          {item.toolId ? (
                            <div className="space-y-0.5">
                              <div className="font-semibold text-slate-900 flex flex-wrap items-center gap-1.5">
                                <span>{item.itemName}</span>
                                {item.toolAssetCode && (
                                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                    {item.toolAssetCode}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500">{item.details}</div>
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-1">
                              <input
                                type="text"
                                data-testid={`gp-item-name-${idx}`}
                                value={item.itemName}
                                onChange={(e) => updateItemRow(idx, { itemName: e.target.value })}
                                placeholder="Item Name *"
                                className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
                              />
                              <input
                                type="text"
                                data-testid={`gp-item-details-${idx}`}
                                value={item.details}
                                onChange={(e) => updateItemRow(idx, { details: e.target.value })}
                                placeholder="Details / Serial / Model"
                                className="px-2.5 py-1.5 border border-slate-200 rounded-lg"
                              />
                            </div>
                          )}

                          <button
                            type="button"
                            data-testid={`gp-item-remove-${idx}`}
                            onClick={() => removeItemRow(idx)}
                            aria-label="Remove item"
                            className="p-1 text-rose-500 hover:text-rose-700 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                          <div className="sm:col-span-2">
                            <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                              Qty *
                            </label>
                            <input
                              type="number"
                              min="1"
                              value={item.quantity}
                              onChange={(e) =>
                                updateItemRow(idx, { quantity: Number(e.target.value) })
                              }
                              className="w-full px-2 py-1.5 border border-slate-200 rounded-lg font-mono"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                              Condition *
                            </label>
                            <select
                              value={item.condition}
                              onChange={(e) =>
                                updateItemRow(idx, {
                                  condition: e.target.value as GatePassItem['condition'],
                                })
                              }
                              className="w-full px-2 py-1.5 border border-slate-200 rounded-lg bg-white"
                            >
                              <option value="Good">Good</option>
                              <option value="Fair">Fair</option>
                              <option value="Damaged">Damaged</option>
                              <option value="Other">Other</option>
                            </select>
                          </div>
                          <div className="sm:col-span-4">
                            <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                              Remarks
                            </label>
                            <input
                              type="text"
                              value={item.remarks || ''}
                              onChange={(e) => updateItemRow(idx, { remarks: e.target.value })}
                              placeholder="Condition notes..."
                              className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-[10px] font-medium text-slate-500 mb-0.5">
                              Out Photo
                            </label>
                            <label className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 cursor-pointer text-[11px] font-medium">
                              <Camera className="w-3 h-3 text-blue-600" />
                              {item.outPhoto ? 'Change' : 'Upload'}
                              <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                className="hidden"
                                onChange={(e) =>
                                  readToolPhotoFile(
                                    e.target.files?.[0],
                                    {
                                      gatePassId: 'NEW',
                                      employeeId,
                                      toolId: item.toolId,
                                      action: 'OUT',
                                    },
                                    (photo) => updateItemRow(idx, { outPhoto: photo })
                                  )
                                }
                              />
                            </label>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Gate Pass Proof & Employee Digital Signature */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">
                    Manual Gate Pass Photo / Proof (Optional)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    data-testid="gp-create-proof-input"
                    onChange={(e) =>
                      readImageFile(e.target.files?.[0], 'NEW', (photo) =>
                        setDraftProofPhoto(photo)
                      )
                    }
                    className="w-full text-[11px] text-slate-500 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:bg-blue-50 file:text-blue-700"
                  />
                  {draftProofPhoto && (
                    <div className="text-[11px] text-emerald-700 mt-1">
                      Attached: {draftProofPhoto.fileName}
                    </div>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-medium text-slate-600">Employee Digital Signature</label>
                    <button
                      type="button"
                      onClick={() => setShowSignaturePad(!showSignaturePad)}
                      className="text-xs text-blue-600 hover:underline"
                    >
                      {signatureData ? 'Re-draw Signature' : '+ Sign with Pad'}
                    </button>
                  </div>
                  {showSignaturePad && (
                    <DigitalSignaturePad
                      signerName={selectedEmployee?.fullName}
                      onSave={(dataUrl) => {
                        setSignatureData(dataUrl);
                        setShowSignaturePad(false);
                      }}
                      onCancel={() => setShowSignaturePad(false)}
                    />
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsNewPassOpen(false)}
                  className="px-4 py-1.5 rounded-lg border border-slate-200 font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="gp-submit-btn"
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                >
                  Submit Gate Pass
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DEDICATED RETURN VERIFICATION MODAL (SUPER ADMIN ONLY) */}
      {verifyModalPass &&
        (() => {
          const vRole = getCurrentUserVerifierRole(verifyModalPass);
          if (!vRole) return null;
          const unresolved = hasUnresolvedPassIssue(verifyModalPass);
          const alreadyVerified = isRoleAlreadyVerified(verifyModalPass, vRole);
          const roleLabel = 'Super Admin';

          const handleVerifyAction = (status: 'Verified' | 'Verification Issue') => {
            setVerifyModalError(null);
            const actor = {
              employeeId: currentEmployee?.id,
              name: currentEmployee?.fullName || roleLabel,
              role: effectiveRole,
            };
            const res = verifyGatePassBySuperAdmin({
              gatePassId: verifyModalPass.id,
              status,
              remarks: verifyModalRemarks,
              actor,
            });

            if (!res.success) {
              setVerifyModalError(res.error || 'Verification failed.');
            } else {
              setVerifyModalPassId(null);
              setVerifyModalRemarks('');
              setVerifyModalError(null);
            }
          };

          const handleResolveAction = (completePass: boolean) => {
            setVerifyModalError(null);
            const res = resolveGatePassVerificationIssue({
              gatePassId: verifyModalPass.id,
              resolutionRemarks: verifyModalRemarks,
              completePass,
              actor: {
                employeeId: currentEmployee?.id,
                name: currentEmployee?.fullName || roleLabel,
                role: effectiveRole,
              },
            });
            if (!res.success) {
              setVerifyModalError(res.error || 'Resolution failed.');
            } else {
              setVerifyModalPassId(null);
              setVerifyModalRemarks('');
              setVerifyModalError(null);
            }
          };

          return (
            <div
              data-testid="verify-return-modal"
              className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
            >
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl text-xs">
                <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-blue-600" />
                      {roleLabel} Return Verification — {verifyModalPass.passNumber}
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      {verifyModalPass.purpose} · Current Status:{' '}
                      <strong>{verifyModalPass.status}</strong>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setVerifyModalPassId(null)}
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-5 space-y-4">
                  <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/60 grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-slate-600">
                    <div>
                      Employee: <strong className="text-slate-900">{verifyModalPass.employeeName}</strong>
                    </div>
                    <div>
                      Employee ID:{' '}
                      <strong className="font-mono text-slate-900">{verifyModalPass.employeeId}</strong>
                    </div>
                    <div>
                      Department:{' '}
                      <strong className="text-slate-900">{verifyModalPass.department}</strong>
                    </div>
                    <div>
                      Out Time:{' '}
                      <strong className="text-slate-900">
                        {verifyModalPass.actualOutTime || verifyModalPass.departureTime}
                      </strong>
                    </div>
                    <div>
                      Expected Return:{' '}
                      <strong className="text-slate-900">{verifyModalPass.expectedReturnTime}</strong>
                    </div>
                    <div>
                      Actual Return:{' '}
                      <strong className="text-emerald-700">
                        {verifyModalPass.actualReturnTime || 'Pending'}
                      </strong>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50/50 space-y-1">
                    <div className="font-semibold text-emerald-900">
                      Employee Return Confirmation: Confirmed
                    </div>
                    <div className="text-emerald-800 text-[11px]">
                      Confirmed By:{' '}
                      <strong>
                        {verifyModalPass.returnConfirmedByName || verifyModalPass.employeeName}
                      </strong>
                      {verifyModalPass.returnConfirmedAt
                        ? ` · ${verifyModalPass.returnConfirmedAt}`
                        : ''}
                    </div>
                    {verifyModalPass.returnRemarks && (
                      <div className="text-emerald-800 text-[11px]">
                        Employee Return Remarks: <strong>{verifyModalPass.returnRemarks}</strong>
                      </div>
                    )}
                  </div>

                  {verifyModalPass.purpose === 'Customer Visit' && verifyModalPass.customerDetails && (
                    <div className="p-3 rounded-lg border border-slate-200 space-y-1">
                      <div className="font-semibold text-slate-800">Customer Visit Details</div>
                      <div className="grid grid-cols-2 gap-1.5 text-slate-600 text-[11px]">
                        <div>
                          Customer:{' '}
                          <strong className="text-slate-900">
                            {verifyModalPass.customerDetails.customerName}
                          </strong>
                        </div>
                        <div>
                          Contact:{' '}
                          <strong className="text-slate-900">
                            {verifyModalPass.customerDetails.customerContact}
                          </strong>
                        </div>
                        <div className="col-span-2">
                          Address:{' '}
                          <strong className="text-slate-900">
                            {verifyModalPass.customerDetails.customerAddress}
                          </strong>
                        </div>
                        {verifyModalPass.visitCompleted && (
                          <div>
                            Visit Completed:{' '}
                            <strong className="text-slate-900">
                              {verifyModalPass.visitCompleted}
                            </strong>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {isBranchVisitPurpose(verifyModalPass.purpose) &&
                    verifyModalPass.branchVisitDetails && (
                      <div className="p-3 rounded-lg border border-slate-200 space-y-1">
                        <div className="font-semibold text-slate-800">Branch Visit Details</div>
                        <div className="text-slate-600 text-[11px]">
                          Route:{' '}
                          <strong className="text-slate-900">
                            {verifyModalPass.branchVisitDetails.fromBranch} →{' '}
                            {verifyModalPass.branchVisitDetails.toBranch}
                          </strong>
                        </div>
                      </div>
                    )}

                  {/* Clean Location Tracking Summary (No raw coordinates) */}
                  {isGpsRequiredForPurpose(verifyModalPass.purpose) && (
                    <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50/30 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="font-semibold text-slate-800">
                        Live Location Status ({verifyModalPass.purpose})
                      </div>
                      <div className="text-slate-600 tabular-nums">
                        Tracking Completed
                        {verifyModalPass.lastLocationAt
                          ? ` · Last Updated: ${formatGpsTimeDisplay(verifyModalPass.lastLocationAt)}`
                          : ''}
                      </div>
                    </div>
                  )}

                  {verifyModalPass.itemsTaken && verifyModalPass.itemsTaken.length > 0 && (
                    <div className="p-3 rounded-lg border border-slate-200 space-y-2">
                      <div className="font-semibold text-slate-800">
                        Tools / Items Taken &amp; Returned ({verifyModalPass.itemsTaken.length})
                      </div>
                      {verifyModalPass.itemsTaken.map((it) => (
                        <div
                          key={it.id}
                          className="p-2 rounded border border-slate-200 bg-slate-50/60 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="font-semibold text-slate-900">{it.itemName}</span>
                          <span>
                            Taken: <strong>{it.quantity}</strong> · Returned:{' '}
                            <strong className="text-emerald-700">
                              {typeof it.returnedQuantity === 'number'
                                ? it.returnedQuantity
                                : 'Pending'}
                            </strong>
                            {it.returnCondition ? ` (${it.returnCondition})` : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {unresolved && (
                    <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 space-y-1">
                      <div className="font-semibold flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                        Discrepancy / Verification Issue Requires Resolution
                      </div>
                      <div className="text-[11px] text-amber-800">
                        {verifyModalPass.discrepancySummary ||
                          verifyModalPass.verificationIssue ||
                          'This Gate Pass has a flagged discrepancy or verification issue.'}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label className="block font-semibold text-slate-800">
                      {unresolved
                        ? 'Resolution / Verification Remarks (Required)'
                        : 'Super Admin Verification Remarks'}
                    </label>
                    <textarea
                      rows={2}
                      data-testid="verify-modal-remarks"
                      value={verifyModalRemarks}
                      onChange={(e) => setVerifyModalRemarks(e.target.value)}
                      placeholder="Verification remarks..."
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 text-slate-900"
                    />
                    {verifyModalError && (
                      <div data-testid="verify-modal-error" className="text-rose-600 font-medium text-[11px]">
                        {verifyModalError}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setVerifyModalPassId(null)}
                      className="px-3.5 py-1.5 rounded-lg border border-slate-200 font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Cancel
                    </button>

                    {unresolved ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleResolveAction(false)}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-semibold"
                        >
                          <Check className="w-3.5 h-3.5" /> Resolve Issue
                        </button>
                        <button
                          type="button"
                          onClick={() => handleResolveAction(true)}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" /> Resolve &amp; Complete
                        </button>
                      </>
                    ) : !alreadyVerified ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleVerifyAction('Verification Issue')}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" /> Raise Verification Issue
                        </button>
                        <button
                          type="button"
                          data-testid="verify-modal-confirm-btn"
                          onClick={() => handleVerifyAction('Verified')}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold"
                        >
                          <Check className="w-3.5 h-3.5" /> Verify &amp; Complete
                        </button>
                      </>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold">
                        <Check className="w-3.5 h-3.5" /> Already Verified
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

      {/* LOCATION ACCESS REQUIRED MODAL (CLEAN, NO TECHNICAL JARGON) */}
      {gpsPermissionTarget && (
        <div
          data-testid="gps-permission-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl w-full max-w-md p-5 shadow-xl space-y-4 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                    Location Access Required
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    {gpsPermissionTarget.passNumber} · {gpsPermissionTarget.purpose}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setGpsPermissionTarget(null);
                  setGpsPermissionError(null);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5 text-slate-700 dark:text-slate-300 leading-relaxed">
              <p>
                Live location is required for Branch and Customer Visits while the Gate Pass is
                active.
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                Location tracking stops automatically once you confirm your return.
              </p>
            </div>

            {gpsPermissionError && (
              <div
                data-testid="gps-permission-error"
                className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium text-[11px]"
              >
                {gpsPermissionError}
              </div>
            )}

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                data-testid="gps-permission-cancel-btn"
                onClick={() => {
                  setGpsPermissionTarget(null);
                  setGpsPermissionError(null);
                }}
                className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={gpsRequesting}
                data-testid="gps-permission-allow-btn"
                onClick={handleConfirmAllowLocationAndStart}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-semibold"
              >
                <Navigation className="w-3.5 h-3.5" />
                {gpsRequesting ? 'Starting...' : 'Allow Location & Start'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
