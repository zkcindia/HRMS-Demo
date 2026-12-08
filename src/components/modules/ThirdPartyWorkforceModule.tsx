import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { BranchLocation } from '../../types/hrms';
import { getBranchNameById } from '../../utils/branchMaster';
import { mapUserRoleToRoleLabel } from '../../utils/rbacConfig';
import {
  Building2,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Edit3,
  LogIn,
  LogOut,
  Plus,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';

// ============================================================================
// SIMPLIFIED DATA MODELS
// ============================================================================

export type ServiceType = 'Security' | 'Housekeeping' | 'Driver' | 'Maintenance' | 'Other';

export type WorkerStatus = 'Active' | 'Inactive';

export type PaymentStatus = 'Pending' | 'Processing' | 'Paid' | 'Cancelled';

export interface ParentCompanyRecord {
  vendorId: string;
  companyName: string;
  contactPerson: string;
  phone: string;
  email: string;
  bankName: string;
  accountHolderName: string;
  accountNumber: string;
  ifsc: string;
  defaultMonthlyRatePerWorker?: number;
}

export interface SimplifiedThirdPartyWorker {
  workerId: string; // e.g. 3PW-0001
  workerName: string;
  phone: string;
  vendorId: string;
  branchId: string;
  service: ServiceType;
  shift: string;
  joiningDate: string;
  status: WorkerStatus;
}

export interface SimplifiedThirdPartyAttendance {
  id: string;
  workerId: string;
  vendorId: string;
  branchId: string;
  date: string; // YYYY-MM-DD
  punchIn: string;
  punchOut: string;
  status: 'Present' | 'Absent';
}

export interface SimplifiedThirdPartyPayment {
  paymentId: string;
  vendorId: string;
  branchId: string;
  billingMonth: string; // e.g. "2026-11"
  workerCount: number;
  amount: number;
  paymentDate: string;
  paymentMethod: 'Bank Transfer' | 'Cheque' | 'Cash' | 'Other';
  bankName: string;
  accountHolderName: string;
  maskedAccountNumber: string;
  ifscCode: string;
  utr: string;
  status: PaymentStatus;
  processedBy: string;
  remarks?: string;
}

// ============================================================================
// HELPERS & SEED DATA (Implementing exact ABC Security Services example)
// ============================================================================

const STORAGE_KEYS = {
  companies: 'zkc_hrms_3p_simple_companies_v2',
  workers: 'zkc_hrms_3p_simple_workers_v2',
  attendance: 'zkc_hrms_3p_simple_attendance_v2',
  payments: 'zkc_hrms_3p_simple_payments_v2',
};

export const maskAccount = (acc: string): string => {
  const clean = (acc || '').replace(/\s+/g, '');
  if (clean.length <= 4) return clean;
  return `XXXXXX${clean.slice(-4)}`;
};

export const formatMonthDisplay = (yyyyMm: string): string => {
  if (!yyyyMm || !yyyyMm.includes('-')) return yyyyMm;
  const [y, m] = yyyyMm.split('-');
  const date = new Date(Number(y), Number(m) - 1, 1);
  return date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
};

const getTodayIso = (): string => new Date().toISOString().split('T')[0];

const formatCurrentTime = (): string =>
  new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

const INITIAL_PARENT_COMPANIES: ParentCompanyRecord[] = [
  {
    vendorId: 'VND-001',
    companyName: 'ABC Security Services Pvt. Ltd.',
    contactPerson: 'R. K. Mohanty',
    phone: '9437011223',
    email: 'billing@abcsecurity.in',
    bankName: 'State Bank of India',
    accountHolderName: 'ABC Security Services Pvt. Ltd.',
    accountNumber: '3098741234',
    ifsc: 'SBIN0001234',
    defaultMonthlyRatePerWorker: 15000,
  },
  {
    vendorId: 'VND-002',
    companyName: 'XYZ Facility Services Pvt. Ltd.',
    contactPerson: 'Ananya Patnaik',
    phone: '9861044512',
    email: 'accounts@xyzfacility.com',
    bankName: 'HDFC Bank',
    accountHolderName: 'XYZ Facility Services Pvt. Ltd.',
    accountNumber: '502000745678',
    ifsc: 'HDFC0001204',
    defaultMonthlyRatePerWorker: 13000,
  },
];

// 10 Security Workers under ABC Security Services Pvt. Ltd. at BBSR01 (₹1,50,000 monthly)
// + 2 Housekeeping Workers under XYZ Facility Services Pvt. Ltd.
const INITIAL_WORKERS: SimplifiedThirdPartyWorker[] = [
  {
    workerId: '3PW-0001',
    workerName: 'Ramesh Kumar',
    phone: '9437100101',
    vendorId: 'VND-001',
    branchId: 'BBSR01',
    service: 'Security',
    shift: 'Morning',
    joiningDate: '2026-01-01',
    status: 'Active',
  },
  {
    workerId: '3PW-0002',
    workerName: 'Suresh Das',
    phone: '9861200102',
    vendorId: 'VND-002',
    branchId: 'LCJDV01',
    service: 'Housekeeping',
    shift: 'General',
    joiningDate: '2026-01-05',
    status: 'Active',
  },
  {
    workerId: '3PW-0003',
    workerName: 'Bikram Swain',
    phone: '9437100103',
    vendorId: 'VND-001',
    branchId: 'BBSR01',
    service: 'Security',
    shift: 'Morning',
    joiningDate: '2026-01-01',
    status: 'Active',
  },
  {
    workerId: '3PW-0004',
    workerName: 'Manoj Sahoo',
    phone: '9437100104',
    vendorId: 'VND-001',
    branchId: 'BBSR01',
    service: 'Security',
    shift: 'General',
    joiningDate: '2026-01-01',
    status: 'Active',
  },
  {
    workerId: '3PW-0005',
    workerName: 'Prakash Rout',
    phone: '9437100105',
    vendorId: 'VND-001',
    branchId: 'BBSR01',
    service: 'Security',
    shift: 'Evening',
    joiningDate: '2026-01-01',
    status: 'Active',
  },
  {
    workerId: '3PW-0006',
    workerName: 'Gopal Das',
    phone: '9437100106',
    vendorId: 'VND-001',
    branchId: 'BBSR01',
    service: 'Security',
    shift: 'Night',
    joiningDate: '2026-01-01',
    status: 'Active',
  },
  {
    workerId: '3PW-0007',
    workerName: 'Niranjan Mallick',
    phone: '9437100107',
    vendorId: 'VND-001',
    branchId: 'BBSR01',
    service: 'Security',
    shift: 'Night',
    joiningDate: '2026-01-01',
    status: 'Active',
  },
  {
    workerId: '3PW-0008',
    workerName: 'Santosh Nayak',
    phone: '9437100108',
    vendorId: 'VND-001',
    branchId: 'BBSR01',
    service: 'Security',
    shift: 'General',
    joiningDate: '2026-01-01',
    status: 'Active',
  },
  {
    workerId: '3PW-0009',
    workerName: 'Ranjan Sethi',
    phone: '9437100109',
    vendorId: 'VND-001',
    branchId: 'BBSR01',
    service: 'Security',
    shift: 'Morning',
    joiningDate: '2026-01-01',
    status: 'Active',
  },
  {
    workerId: '3PW-0010',
    workerName: 'Dillip Jena',
    phone: '9437100110',
    vendorId: 'VND-001',
    branchId: 'BBSR01',
    service: 'Security',
    shift: 'Evening',
    joiningDate: '2026-01-01',
    status: 'Active',
  },
  {
    workerId: '3PW-0011',
    workerName: 'Ashok Parida',
    phone: '9437100111',
    vendorId: 'VND-001',
    branchId: 'BBSR01',
    service: 'Security',
    shift: 'Night',
    joiningDate: '2026-01-01',
    status: 'Active',
  },
  {
    workerId: '3PW-0012',
    workerName: 'Mamata Dei',
    phone: '9861200112',
    vendorId: 'VND-002',
    branchId: 'BBSR01',
    service: 'Housekeeping',
    shift: 'Morning',
    joiningDate: '2026-01-05',
    status: 'Active',
  },
];

const INITIAL_ATTENDANCE: SimplifiedThirdPartyAttendance[] = [
  {
    id: 'ATT-3P-1',
    workerId: '3PW-0001',
    vendorId: 'VND-001',
    branchId: 'BBSR01',
    date: getTodayIso(),
    punchIn: '09:02 AM',
    punchOut: '06:04 PM',
    status: 'Present',
  },
  {
    id: 'ATT-3P-2',
    workerId: '3PW-0002',
    vendorId: 'VND-002',
    branchId: 'LCJDV01',
    date: getTodayIso(),
    punchIn: '08:55 AM',
    punchOut: '',
    status: 'Present',
  },
  {
    id: 'ATT-3P-3',
    workerId: '3PW-0003',
    vendorId: 'VND-001',
    branchId: 'BBSR01',
    date: getTodayIso(),
    punchIn: '06:01 AM',
    punchOut: '02:03 PM',
    status: 'Present',
  },
];

const INITIAL_PAYMENTS: SimplifiedThirdPartyPayment[] = [
  {
    paymentId: 'TP-PAY-0001',
    vendorId: 'VND-001',
    branchId: 'BBSR01',
    billingMonth: '2026-11',
    workerCount: 10,
    amount: 150000,
    paymentDate: '2026-11-30',
    paymentMethod: 'Bank Transfer',
    bankName: 'State Bank of India',
    accountHolderName: 'ABC Security Services Pvt. Ltd.',
    maskedAccountNumber: 'XXXXXX1234',
    ifscCode: 'SBIN0001234',
    utr: 'SBIN202611301234567',
    status: 'Paid',
    processedBy: 'Sneha Kulkarni',
    remarks: 'Monthly Security Workforce Settlement (10 Workers at Lightcircle Bapuji Nagar)',
  },
  {
    paymentId: 'TP-PAY-0002',
    vendorId: 'VND-002',
    branchId: 'LCJDV01',
    billingMonth: '2026-11',
    workerCount: 1,
    amount: 13000,
    paymentDate: '',
    paymentMethod: 'Bank Transfer',
    bankName: 'HDFC Bank',
    accountHolderName: 'XYZ Facility Services Pvt. Ltd.',
    maskedAccountNumber: 'XXXXXX5678',
    ifscCode: 'HDFC0001204',
    utr: '',
    status: 'Pending',
    processedBy: 'Sneha Kulkarni',
    remarks: 'Monthly Housekeeping Settlement',
  },
];

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const ThirdPartyWorkforceModule: React.FC = () => {
  const {
    branches,
    activeBranch,
    setActiveBranch,
    shifts,
    showToast: rawShowToast,
  } = useHRMS();

  const showToast = (
    title: string,
    type: 'success' | 'info' | 'warning' | 'error' = 'success'
  ) => rawShowToast(type, title);

  const { effectiveRole, roleGroup, can, currentEmployee, allowedBranchIds } = useRbac();
  const roleLabel = mapUserRoleToRoleLabel(effectiveRole);

  // RBAC permissions
  const canViewThirdParty = can('third_party_workforce', 'view');
  const isSuperAdmin = roleGroup === 'super_admin';
  const isHR = roleGroup === 'hr_manager';
  const isFinance = roleGroup === 'finance_manager';
  const isBranchManager = roleGroup === 'manager';

  const canManageWorkers = isSuperAdmin || isHR;
  const canManageAttendance = isSuperAdmin || isHR || isBranchManager;
  const canManagePayments = isSuperAdmin || isFinance;
  const canViewPayments = isSuperAdmin || isFinance || isHR;

  // Persistent state
  const [companies, setCompanies] = useState<ParentCompanyRecord[]>(() =>
    loadFromStorage(STORAGE_KEYS.companies, INITIAL_PARENT_COMPANIES)
  );
  const [workers, setWorkers] = useState<SimplifiedThirdPartyWorker[]>(() =>
    loadFromStorage(STORAGE_KEYS.workers, INITIAL_WORKERS)
  );
  const [attendance, setAttendance] = useState<SimplifiedThirdPartyAttendance[]>(() =>
    loadFromStorage(STORAGE_KEYS.attendance, INITIAL_ATTENDANCE)
  );
  const [payments, setPayments] = useState<SimplifiedThirdPartyPayment[]>(() =>
    loadFromStorage(STORAGE_KEYS.payments, INITIAL_PAYMENTS)
  );

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.companies, JSON.stringify(companies));
  }, [companies]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.workers, JSON.stringify(workers));
  }, [workers]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.attendance, JSON.stringify(attendance));
  }, [attendance]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.payments, JSON.stringify(payments));
  }, [payments]);

  useEffect(() => {
    const handleSync = () => {
      setCompanies(loadFromStorage(STORAGE_KEYS.companies, INITIAL_PARENT_COMPANIES));
      setWorkers(loadFromStorage(STORAGE_KEYS.workers, INITIAL_WORKERS));
      setPayments(loadFromStorage(STORAGE_KEYS.payments, INITIAL_PAYMENTS));
    };
    window.addEventListener('zkc_3p_storage_sync', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('zkc_3p_storage_sync', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, []);

  // Filters & active tab
  const [activeTab, setActiveTab] = useState<'workers' | 'attendance' | 'payment'>('workers');
  const [serviceFilter, setServiceFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('Active');
  const [attendanceDateFilter, setAttendanceDateFilter] = useState<string>(getTodayIso());

  const permittedBranchIds = useMemo(() => Array.from(allowedBranchIds), [allowedBranchIds]);

  const availableBranches = useMemo(() => {
    const activeList = branches.filter((b) => b.status === 'Active');
    if (isSuperAdmin || isHR || isFinance) return activeList;
    if (permittedBranchIds.length > 0) {
      const set = new Set<string>(permittedBranchIds);
      return activeList.filter((b) => set.has(b.branchId || b.id));
    }
    return activeList;
  }, [branches, isSuperAdmin, isHR, isFinance, permittedBranchIds]);

  const selectedBranchId: string = useMemo(() => {
    if (activeBranch !== 'all') return activeBranch;
    if (isBranchManager && availableBranches.length === 1) {
      return availableBranches[0].branchId || availableBranches[0].id || 'BBSR01';
    }
    return 'ALL';
  }, [activeBranch, isBranchManager, availableBranches]);

  const handleBranchChange = (branchId: string) => {
    setActiveBranch(branchId === 'ALL' ? 'all' : (branchId as BranchLocation));
  };

  const isBranchInScope = (branchId: string): boolean => {
    if (selectedBranchId !== 'ALL' && branchId !== selectedBranchId) return false;
    if (!isSuperAdmin && !isHR && !isFinance && permittedBranchIds.length > 0) {
      return (permittedBranchIds as string[]).includes(branchId);
    }
    return true;
  };

  const companyMap = useMemo(
    () => new Map(companies.map((c) => [c.vendorId, c])),
    [companies]
  );

  const workerMap = useMemo(
    () => new Map(workers.map((w) => [w.workerId, w])),
    [workers]
  );

  // Scoped entities
  const scopedWorkers = useMemo(
    () => workers.filter((w) => isBranchInScope(w.branchId)),
    [workers, selectedBranchId, permittedBranchIds, isSuperAdmin, isHR, isFinance]
  );

  const filteredWorkers = useMemo(() => {
    return scopedWorkers.filter((w) => {
      if (serviceFilter !== 'ALL' && w.service !== serviceFilter) return false;
      if (statusFilter !== 'ALL' && w.status !== statusFilter) return false;
      return true;
    });
  }, [scopedWorkers, serviceFilter, statusFilter]);

  const scopedAttendance = useMemo(() => {
    return attendance.filter((a) => {
      if (!isBranchInScope(a.branchId)) return false;
      if (serviceFilter !== 'ALL') {
        const w = workerMap.get(a.workerId);
        if (w && w.service !== serviceFilter) return false;
      }
      return true;
    });
  }, [attendance, selectedBranchId, serviceFilter, workerMap, permittedBranchIds]);

  const scopedPayments = useMemo(
    () => payments.filter((p) => isBranchInScope(p.branchId)),
    [payments, selectedBranchId, permittedBranchIds, isSuperAdmin, isHR, isFinance]
  );

  // 4 Simple Summary KPIs
  const summaryStats = useMemo(() => {
    const today = getTodayIso();
    const totalWorkers = scopedWorkers.length;
    const activeWorkers = scopedWorkers.filter((w) => w.status === 'Active').length;
    const presentToday = new Set(
      scopedAttendance
        .filter((a) => a.date === today && a.status === 'Present')
        .map((a) => a.workerId)
    ).size;
    const pendingPayments = scopedPayments.filter((p) => p.status !== 'Paid').length;

    return {
      totalWorkers,
      activeWorkers,
      presentToday,
      pendingPayments,
    };
  }, [scopedWorkers, scopedAttendance, scopedPayments]);

  // ============================================================================
  // MODALS STATE
  // ============================================================================

  // 1. Add / Edit Worker Modal
  const [showWorkerModal, setShowWorkerModal] = useState(false);
  const [editingWorkerId, setEditingWorkerId] = useState<string | null>(null);
  const [workerForm, setWorkerForm] = useState({
    workerName: '',
    phone: '',
    vendorId: companies[0]?.vendorId || 'VND-001',
    service: 'Security' as ServiceType,
    branchId: 'BBSR01',
    shift: 'Morning',
    joiningDate: getTodayIso(),
    status: 'Active' as WorkerStatus,
  });

  // 2. View Worker Details Modal
  const [viewingWorker, setViewingWorker] = useState<SimplifiedThirdPartyWorker | null>(null);

  // 3. Parent Company Modal (Add / Edit Parent Company & Bank Account)
  const [showCompanyModal, setShowCompanyModal] = useState(false);
  const [editingCompanyId, setEditingCompanyId] = useState<string | null>(null);
  const [companyForm, setCompanyForm] = useState({
    companyName: '',
    contactPerson: '',
    phone: '',
    email: '',
    bankName: '',
    accountHolderName: '',
    accountNumber: '',
    ifsc: '',
  });

  // 4. Monthly Payment Form & Confirmation Modal
  const [payMonth, setPayMonth] = useState<string>('2026-11');
  const [payBranchId, setPayBranchId] = useState<string>('BBSR01');
  const [payVendorId, setPayVendorId] = useState<string>(companies[0]?.vendorId || 'VND-001');
  const [payAmount, setPayAmount] = useState<number>(150000);
  const [showPayConfirmModal, setShowPayConfirmModal] = useState(false);
  const [editingPaymentRecord, setEditingPaymentRecord] =
    useState<SimplifiedThirdPartyPayment | null>(null);
  const [payConfirmForm, setPayConfirmForm] = useState({
    status: 'Paid' as PaymentStatus,
    paymentDate: getTodayIso(),
    utr: '',
    remarks: '',
  });

  // Automatically calculate workers count, attendance days & default monthly amount when Month / Branch / Parent Company changes
  const monthlyPaymentPreview = useMemo(() => {
    const company = companyMap.get(payVendorId);
    const matchingWorkers = workers.filter(
      (w) => w.vendorId === payVendorId && w.branchId === payBranchId && w.status === 'Active'
    );
    const matchingAttendanceDays = attendance.filter(
      (a) =>
        a.vendorId === payVendorId &&
        a.branchId === payBranchId &&
        a.date.startsWith(payMonth) &&
        a.status === 'Present'
    ).length;

    const rate = company?.defaultMonthlyRatePerWorker || 15000;
    const suggestedAmount = matchingWorkers.length * rate;

    return {
      company,
      workerCount: matchingWorkers.length,
      attendanceDays: matchingAttendanceDays || matchingWorkers.length * 26,
      suggestedAmount,
    };
  }, [payVendorId, payBranchId, payMonth, workers, attendance, companyMap]);

  useEffect(() => {
    if (monthlyPaymentPreview.suggestedAmount > 0) {
      setPayAmount(monthlyPaymentPreview.suggestedAmount);
    }
  }, [monthlyPaymentPreview.suggestedAmount]);

  // ============================================================================
  // HANDLERS
  // ============================================================================

  const shiftOptions = useMemo(() => {
    const base = ['Morning', 'General', 'Evening', 'Night'];
    shifts.forEach((s) => {
      if (!base.includes(s.name)) base.push(s.name);
    });
    return base;
  }, [shifts]);

  const openAddWorker = () => {
    setEditingWorkerId(null);
    const defaultBranch =
      selectedBranchId !== 'ALL'
        ? selectedBranchId
        : availableBranches[0]?.branchId || availableBranches[0]?.id || 'BBSR01';
    setWorkerForm({
      workerName: '',
      phone: '',
      vendorId: companies[0]?.vendorId || 'VND-001',
      service: 'Security',
      branchId: defaultBranch,
      shift: 'Morning',
      joiningDate: getTodayIso(),
      status: 'Active',
    });
    setShowWorkerModal(true);
  };

  const openEditWorker = (w: SimplifiedThirdPartyWorker) => {
    setEditingWorkerId(w.workerId);
    setWorkerForm({
      workerName: w.workerName,
      phone: w.phone,
      vendorId: w.vendorId,
      service: w.service,
      branchId: w.branchId,
      shift: w.shift,
      joiningDate: w.joiningDate,
      status: w.status,
    });
    setShowWorkerModal(true);
  };

  const handleSaveWorker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!workerForm.workerName.trim() || !workerForm.vendorId || !workerForm.branchId) {
      showToast('Worker Name, Parent Company and Branch are required', 'warning');
      return;
    }

    if (editingWorkerId) {
      setWorkers((prev) =>
        prev.map((w) =>
          w.workerId === editingWorkerId
            ? {
                ...w,
                workerName: workerForm.workerName.trim(),
                phone: workerForm.phone.trim(),
                vendorId: workerForm.vendorId,
                service: workerForm.service,
                branchId: workerForm.branchId,
                shift: workerForm.shift,
                joiningDate: workerForm.joiningDate,
                status: workerForm.status,
              }
            : w
        )
      );
      showToast(`Worker ${editingWorkerId} updated`, 'success');
    } else {
      const nextNum = workers.length + 1;
      const newWorker: SimplifiedThirdPartyWorker = {
        workerId: `3PW-${nextNum.toString().padStart(4, '0')}`,
        workerName: workerForm.workerName.trim(),
        phone: workerForm.phone.trim(),
        vendorId: workerForm.vendorId,
        service: workerForm.service,
        branchId: workerForm.branchId,
        shift: workerForm.shift,
        joiningDate: workerForm.joiningDate,
        status: workerForm.status,
      };
      setWorkers((prev) => [...prev, newWorker]);
      showToast(`Added Third-Party Worker ${newWorker.workerId}`, 'success');
    }
    setShowWorkerModal(false);
  };

  // Real-time Punch In / Punch Out using current date & time
  const handlePunchIn = (worker: SimplifiedThirdPartyWorker) => {
    const today = getTodayIso();
    const nowTime = formatCurrentTime();
    const existing = attendance.find(
      (a) => a.workerId === worker.workerId && a.date === today
    );

    if (existing) {
      showToast(`${worker.workerName} has already punched in today at ${existing.punchIn}`, 'info');
      return;
    }

    const newRecord: SimplifiedThirdPartyAttendance = {
      id: `ATT-3P-${Date.now()}`,
      workerId: worker.workerId,
      vendorId: worker.vendorId,
      branchId: worker.branchId,
      date: today,
      punchIn: nowTime,
      punchOut: '',
      status: 'Present',
    };

    setAttendance((prev) => [newRecord, ...prev]);
    showToast(`Punch In recorded for ${worker.workerName} at ${nowTime}`, 'success');
  };

  const handlePunchOut = (worker: SimplifiedThirdPartyWorker) => {
    const today = getTodayIso();
    const nowTime = formatCurrentTime();
    const existing = attendance.find(
      (a) => a.workerId === worker.workerId && a.date === today
    );

    if (!existing) {
      showToast(`Please Punch In first for ${worker.workerName}`, 'warning');
      return;
    }

    if (existing.punchOut) {
      showToast(`${worker.workerName} already punched out at ${existing.punchOut}`, 'info');
      return;
    }

    setAttendance((prev) =>
      prev.map((a) => (a.id === existing.id ? { ...a, punchOut: nowTime } : a))
    );
    showToast(`Punch Out recorded for ${worker.workerName} at ${nowTime}`, 'success');
  };

  const openAddCompanyModal = () => {
    setEditingCompanyId(null);
    setCompanyForm({
      companyName: '',
      contactPerson: '',
      phone: '',
      email: '',
      bankName: '',
      accountHolderName: '',
      accountNumber: '',
      ifsc: '',
    });
    setShowCompanyModal(true);
  };

  const openEditCompanyModal = (c: ParentCompanyRecord) => {
    setEditingCompanyId(c.vendorId);
    setCompanyForm({
      companyName: c.companyName,
      contactPerson: c.contactPerson,
      phone: c.phone,
      email: c.email,
      bankName: c.bankName,
      accountHolderName: c.accountHolderName,
      accountNumber: c.accountNumber,
      ifsc: c.ifsc,
    });
    setShowCompanyModal(true);
  };

  const handleSaveCompany = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !companyForm.companyName.trim() ||
      !companyForm.bankName.trim() ||
      !companyForm.accountHolderName.trim() ||
      !companyForm.accountNumber.trim() ||
      !companyForm.ifsc.trim()
    ) {
      showToast('Company Name and all Bank Account fields are required', 'warning');
      return;
    }

    if (editingCompanyId) {
      setCompanies((prev) =>
        prev.map((c) =>
          c.vendorId === editingCompanyId
            ? {
                ...c,
                ...companyForm,
                ifsc: companyForm.ifsc.toUpperCase(),
              }
            : c
        )
      );
      showToast(`Parent company ${companyForm.companyName} updated`, 'success');
    } else {
      const nextId = `VND-${(companies.length + 1).toString().padStart(3, '0')}`;
      const newCompany: ParentCompanyRecord = {
        vendorId: nextId,
        ...companyForm,
        ifsc: companyForm.ifsc.toUpperCase(),
        defaultMonthlyRatePerWorker: 15000,
      };
      setCompanies((prev) => [...prev, newCompany]);
      showToast(`Parent company ${newCompany.companyName} added`, 'success');
    }
    setShowCompanyModal(false);
  };

  const openProcessPaymentModal = () => {
    if (!monthlyPaymentPreview.company) {
      showToast('Please select a Parent Company', 'warning');
      return;
    }
    if (payAmount <= 0) {
      showToast('Monthly amount must be greater than zero', 'warning');
      return;
    }
    setEditingPaymentRecord(null);
    setPayConfirmForm({
      status: 'Paid',
      paymentDate: getTodayIso(),
      utr: '',
      remarks: '',
    });
    setShowPayConfirmModal(true);
  };

  const openUpdateExistingPaymentModal = (payment: SimplifiedThirdPartyPayment) => {
    setEditingPaymentRecord(payment);
    setPayVendorId(payment.vendorId);
    setPayBranchId(payment.branchId);
    setPayMonth(payment.billingMonth);
    setPayAmount(payment.amount);
    setPayConfirmForm({
      status: payment.status === 'Paid' ? 'Paid' : 'Paid',
      paymentDate: payment.paymentDate || getTodayIso(),
      utr: payment.utr || '',
      remarks: payment.remarks || '',
    });
    setShowPayConfirmModal(true);
  };

  const handleConfirmPayment = (e: React.FormEvent) => {
    e.preventDefault();
    const company = companyMap.get(payVendorId);
    if (!company) return;

    if (payConfirmForm.status === 'Paid' && !payConfirmForm.utr.trim()) {
      showToast('UTR / Transaction ID is required when status is Paid', 'warning');
      return;
    }

    if (editingPaymentRecord) {
      setPayments((prev) =>
        prev.map((p) =>
          p.paymentId === editingPaymentRecord.paymentId
            ? {
                ...p,
                amount: Number(payAmount),
                status: payConfirmForm.status,
                paymentDate:
                  payConfirmForm.status === 'Paid' ? payConfirmForm.paymentDate : p.paymentDate,
                utr: payConfirmForm.utr.trim(),
                processedBy: currentEmployee?.fullName || roleLabel,
                remarks: payConfirmForm.remarks,
              }
            : p
        )
      );
      showToast(`Updated payment ${editingPaymentRecord.paymentId}`, 'success');
    } else {
      const nextId = `TPAY-${(payments.length + 1).toString().padStart(4, '0')}`;
      const newPayment: SimplifiedThirdPartyPayment = {
        paymentId: nextId,
        vendorId: company.vendorId,
        branchId: payBranchId,
        billingMonth: payMonth,
        workerCount: monthlyPaymentPreview.workerCount,
        amount: Number(payAmount),
        paymentDate: payConfirmForm.status === 'Paid' ? payConfirmForm.paymentDate : '',
        paymentMethod: 'Bank Transfer',
        bankName: company.bankName,
        accountHolderName: company.accountHolderName,
        maskedAccountNumber: maskAccount(company.accountNumber),
        ifscCode: company.ifsc,
        utr: payConfirmForm.utr.trim(),
        status: payConfirmForm.status,
        processedBy: currentEmployee?.fullName || roleLabel,
        remarks: payConfirmForm.remarks,
      };
      setPayments((prev) => [newPayment, ...prev]);
      showToast(
        `Payment of ₹${Number(payAmount).toLocaleString('en-IN')} recorded to ${company.companyName}`,
        'success'
      );
    }

    setShowPayConfirmModal(false);
  };

  const handleExportExcel = () => {
    const rows = scopedPayments.map((p) => {
      const company = companyMap.get(p.vendorId);
      return {
        Month: formatMonthDisplay(p.billingMonth),
        'Parent Company': company?.companyName || p.vendorId,
        Branch: `${p.branchId} (${getBranchNameById(p.branchId)})`,
        'Worker Count': p.workerCount,
        Amount: p.amount,
        'Bank Name': p.bankName,
        'Account Holder': p.accountHolderName,
        'Account Number': p.maskedAccountNumber,
        IFSC: p.ifscCode,
        'Payment Date': p.paymentDate || '—',
        UTR: p.utr || '—',
        Status: p.status,
      };
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(
      rows.length > 0 ? rows : [{ Month: 'No payment records found' }]
    );
    XLSX.utils.book_append_sheet(wb, ws, 'Third_Party_Payments');
    const fileName = `Third_Party_Payments_${
      selectedBranchId === 'ALL' ? 'All_Branches' : selectedBranchId
    }.xlsx`;
    XLSX.writeFile(wb, fileName);
    showToast(`Exported ${fileName}`, 'success');
  };

  if (!canViewThirdParty) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-lg mx-auto my-6 shadow-xs">
        <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto mb-2" />
        <h2 className="text-base font-semibold text-slate-900">Access Restricted</h2>
        <p className="text-xs text-slate-600 mt-1">
          Your role ({roleLabel}) does not have permission to access Third-Party Workforce management.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white text-slate-900 rounded-xl border border-slate-200 shadow-xs p-5 sm:p-6 space-y-6">
      {/* =====================================================================
          HEADER & TOP CONTROLS
      ====================================================================== */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Third-Party Workforce</h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Manage outsourced workers, attendance and company payments.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Branch Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-slate-600">Branch:</span>
            <select
              value={selectedBranchId}
              onChange={(e) => handleBranchChange(e.target.value)}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:border-emerald-600"
            >
              {(isSuperAdmin || isHR || isFinance || availableBranches.length > 1) && (
                <option value="ALL">All Branches</option>
              )}
              {availableBranches.map((b) => {
                const bId = b.branchId || b.id;
                return (
                  <option key={bId} value={bId}>
                    {bId} - {b.name}
                  </option>
                );
              })}
            </select>
          </div>

          {/* Service Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-slate-600">Service:</span>
            <select
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:border-emerald-600"
            >
              <option value="ALL">All Services</option>
              <option value="Security">Security</option>
              <option value="Housekeeping">Housekeeping</option>
              <option value="Driver">Driver</option>
              <option value="Maintenance">Maintenance</option>
              <option value="Other">Other</option>
            </select>
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-slate-600">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:outline-none focus:border-emerald-600"
            >
              <option value="ALL">All</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>

          {canManageWorkers && (
            <button
              type="button"
              onClick={openAddWorker}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              + Add Worker
            </button>
          )}
        </div>
      </div>

      {/* =====================================================================
          4 SMALL SUMMARY CARDS
      ====================================================================== */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <div className="text-xs text-slate-500">Total Workers</div>
          <div className="text-xl font-bold text-slate-900 mt-1">{summaryStats.totalWorkers}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <div className="text-xs text-slate-500">Active Workers</div>
          <div className="text-xl font-bold text-emerald-700 mt-1">
            {summaryStats.activeWorkers}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <div className="text-xs text-slate-500">Today&apos;s Present</div>
          <div className="text-xl font-bold text-blue-700 mt-1">{summaryStats.presentToday}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-3.5">
          <div className="text-xs text-slate-500">Pending Payments</div>
          <div className="text-xl font-bold text-amber-700 mt-1">
            {canViewPayments ? summaryStats.pendingPayments : '—'}
          </div>
        </div>
      </div>

      {/* =====================================================================
          SIMPLE 3 TABS: Workers | Attendance | Payment
      ====================================================================== */}
      <div className="flex items-center justify-between border-b border-slate-200">
        <div className="flex items-center gap-6">
          <button
            type="button"
            onClick={() => setActiveTab('workers')}
            className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'workers'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Workers ({filteredWorkers.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('attendance')}
            className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'attendance'
                ? 'border-emerald-600 text-emerald-700'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Attendance
          </button>
          {canViewPayments && (
            <button
              type="button"
              onClick={() => setActiveTab('payment')}
              className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                activeTab === 'payment'
                  ? 'border-emerald-600 text-emerald-700'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Payment
            </button>
          )}
        </div>

        {canManageWorkers && (
          <button
            type="button"
            onClick={openAddCompanyModal}
            className="text-xs font-medium text-blue-600 hover:text-blue-800 pb-2 cursor-pointer"
          >
            + Add Parent Company
          </button>
        )}
      </div>

      {/* =====================================================================
          TAB 1: WORKERS (+ RECENT PAYMENTS BELOW)
      ====================================================================== */}
      {activeTab === 'workers' && (
        <div className="space-y-6">
          {/* Third-Party Workers Table */}
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Third-Party Workers
              </h2>
              <span className="text-[11px] text-slate-500">
                Paid via Parent Company Bank Account (Excluded from ZKC Employee Payroll)
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-3">Worker ID</th>
                    <th className="py-2.5 px-3">Worker Name</th>
                    <th className="py-2.5 px-3">Parent Company</th>
                    <th className="py-2.5 px-3">Service</th>
                    <th className="py-2.5 px-3">Branch</th>
                    <th className="py-2.5 px-3">Shift</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredWorkers.map((w) => {
                    const company = companyMap.get(w.vendorId);
                    return (
                      <tr key={w.workerId} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-800">
                          {w.workerId}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-slate-900">{w.workerName}</td>
                        <td className="py-2.5 px-3 text-slate-700">
                          {company?.companyName || w.vendorId}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{w.service}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-800">{w.branchId}</td>
                        <td className="py-2.5 px-3 text-slate-700">{w.shift}</td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${
                              w.status === 'Active'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border border-slate-200'
                            }`}
                          >
                            {w.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setViewingWorker(w)}
                              className="text-blue-600 hover:text-blue-800 font-medium cursor-pointer"
                            >
                              View
                            </button>
                            {canManageWorkers && (
                              <>
                                <span className="text-slate-300">|</span>
                                <button
                                  type="button"
                                  onClick={() => openEditWorker(w)}
                                  className="text-slate-700 hover:text-slate-900 font-medium cursor-pointer"
                                >
                                  Edit
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredWorkers.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-6 text-center text-xs text-slate-500">
                        No third-party workers found for the selected filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent Payments Table (only for authorized roles) */}
          {canViewPayments && (
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Recent Payments (To Parent Company Bank Account)
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('payment')}
                  className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer"
                >
                  Manage Payments →
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                      <th className="py-2.5 px-3">Month</th>
                      <th className="py-2.5 px-3">Parent Company</th>
                      <th className="py-2.5 px-3">Branch</th>
                      <th className="py-2.5 px-3">Workers</th>
                      <th className="py-2.5 px-3">Amount</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">UTR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {scopedPayments.slice(0, 5).map((p) => {
                      const company = companyMap.get(p.vendorId);
                      return (
                        <tr key={p.paymentId} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 font-medium text-slate-900">
                            {formatMonthDisplay(p.billingMonth)}
                          </td>
                          <td className="py-2.5 px-3 text-slate-800">
                            {company?.companyName || p.vendorId}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-700">{p.branchId}</td>
                          <td className="py-2.5 px-3 text-slate-700">{p.workerCount}</td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900">
                            ₹{p.amount.toLocaleString('en-IN')}
                          </td>
                          <td className="py-2.5 px-3">
                            <span
                              className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${
                                p.status === 'Paid'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : p.status === 'Processing'
                                  ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}
                            >
                              {p.status}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-600">
                            {p.utr || '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          TAB 2: PUNCH / ATTENDANCE
      ====================================================================== */}
      {activeTab === 'attendance' && (
        <div className="space-y-6">
          {/* Quick Punch In / Punch Out Panel for Today */}
          {canManageAttendance && (
            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Today&apos;s Live Punch Desk ({getTodayIso()})
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Click Punch In or Punch Out to record the exact current system date and time.
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                      <th className="py-2 px-3">Worker ID</th>
                      <th className="py-2 px-3">Worker</th>
                      <th className="py-2 px-3">Parent Company</th>
                      <th className="py-2 px-3">Branch</th>
                      <th className="py-2 px-3">Punch In</th>
                      <th className="py-2 px-3">Punch Out</th>
                      <th className="py-2 px-3 text-right">Punch Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {filteredWorkers
                      .filter((w) => w.status === 'Active')
                      .map((w) => {
                        const today = getTodayIso();
                        const todayRecord = attendance.find(
                          (a) => a.workerId === w.workerId && a.date === today
                        );
                        const company = companyMap.get(w.vendorId);
                        return (
                          <tr key={w.workerId} className="hover:bg-slate-50">
                            <td className="py-2 px-3 font-mono font-semibold text-slate-800">
                              {w.workerId}
                            </td>
                            <td className="py-2 px-3 font-medium text-slate-900">
                              {w.workerName}
                            </td>
                            <td className="py-2 px-3 text-slate-700">
                              {company?.companyName || w.vendorId}
                            </td>
                            <td className="py-2 px-3 font-mono text-slate-700">{w.branchId}</td>
                            <td className="py-2 px-3 font-mono text-emerald-700">
                              {todayRecord?.punchIn || '—'}
                            </td>
                            <td className="py-2 px-3 font-mono text-blue-700">
                              {todayRecord?.punchOut || '—'}
                            </td>
                            <td className="py-2 px-3 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={Boolean(todayRecord?.punchIn)}
                                  onClick={() => handlePunchIn(w)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                                    todayRecord?.punchIn
                                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                  }`}
                                >
                                  <LogIn className="w-3 h-3" />
                                  Punch In
                                </button>
                                <button
                                  type="button"
                                  disabled={!todayRecord?.punchIn || Boolean(todayRecord?.punchOut)}
                                  onClick={() => handlePunchOut(w)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                                    !todayRecord?.punchIn || todayRecord?.punchOut
                                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                      : 'bg-blue-600 hover:bg-blue-700 text-white'
                                  }`}
                                >
                                  <LogOut className="w-3 h-3" />
                                  Punch Out
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Attendance Log Table */}
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Attendance Records
              </h2>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-600">Date:</span>
                <input
                  type="date"
                  value={attendanceDateFilter}
                  onChange={(e) => setAttendanceDateFilter(e.target.value)}
                  className="bg-white border border-slate-300 rounded px-2 py-1 text-xs text-slate-800"
                />
                {attendanceDateFilter && (
                  <button
                    type="button"
                    onClick={() => setAttendanceDateFilter('')}
                    className="text-xs text-blue-600 hover:underline cursor-pointer"
                  >
                    Show All Dates
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Worker</th>
                    <th className="py-2.5 px-3">Parent Company</th>
                    <th className="py-2.5 px-3">Branch</th>
                    <th className="py-2.5 px-3">Punch In</th>
                    <th className="py-2.5 px-3">Punch Out</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {scopedAttendance
                    .filter((a) => !attendanceDateFilter || a.date === attendanceDateFilter)
                    .map((a) => {
                      const worker = workerMap.get(a.workerId);
                      const company = companyMap.get(a.vendorId);
                      return (
                        <tr key={a.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 text-slate-800">{a.date}</td>
                          <td className="py-2.5 px-3 font-medium text-slate-900">
                            {worker?.workerName || a.workerId}{' '}
                            <span className="text-slate-500 font-mono text-[11px]">
                              ({a.workerId})
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">
                            {company?.companyName || a.vendorId}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-800">{a.branchId}</td>
                          <td className="py-2.5 px-3 font-mono text-emerald-700">
                            {a.punchIn || '—'}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-blue-700">
                            {a.punchOut || '—'}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="inline-block px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                              {a.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  {scopedAttendance.filter(
                    (a) => !attendanceDateFilter || a.date === attendanceDateFilter
                  ).length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-xs text-slate-500">
                        No attendance records found for the selected date/branch.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 3: PAYMENT TO PARENT COMPANY
      ====================================================================== */}
      {activeTab === 'payment' && canViewPayments && (
        <div className="space-y-6">
          {/* Monthly Payment Processor Box */}
          {canManagePayments && (
            <div className="border border-slate-200 rounded-lg p-4 bg-slate-50/50 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Monthly Payment to Parent Company
                  </h2>
                  <p className="text-xs text-slate-600">
                    Payments go directly to the Parent Company&apos;s bank account, never to an
                    individual worker&apos;s personal account.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Select Month</label>
                  <input
                    type="month"
                    value={payMonth}
                    onChange={(e) => setPayMonth(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">Select Branch</label>
                  <select
                    value={payBranchId}
                    onChange={(e) => setPayBranchId(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                  >
                    {availableBranches.map((b) => {
                      const bId = b.branchId || b.id;
                      return (
                        <option key={bId} value={bId}>
                          {bId} - {b.name}
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">
                    Select Parent Company
                  </label>
                  <select
                    value={payVendorId}
                    onChange={(e) => setPayVendorId(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                  >
                    {companies.map((c) => (
                      <option key={c.vendorId} value={c.vendorId}>
                        {c.companyName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-medium mb-1">
                    Monthly Amount (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={payAmount}
                    onChange={(e) => setPayAmount(Number(e.target.value))}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 font-semibold text-slate-900"
                  />
                </div>
              </div>

              {/* Summary & Beneficiary Bank Account Preview */}
              <div className="bg-white border border-slate-200 rounded-lg p-3.5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 text-xs">
                <div className="flex flex-wrap items-center gap-6">
                  <div>
                    <span className="text-slate-500">Total Workers:</span>{' '}
                    <strong className="text-slate-900">{monthlyPaymentPreview.workerCount}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Attendance Days:</span>{' '}
                    <strong className="text-slate-900">
                      {monthlyPaymentPreview.attendanceDays}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-500">Monthly Amount:</span>{' '}
                    <strong className="text-emerald-700 text-sm">
                      ₹{Number(payAmount).toLocaleString('en-IN')}
                    </strong>
                  </div>
                </div>

                {monthlyPaymentPreview.company && (
                  <div className="text-slate-600">
                    <span className="font-semibold text-slate-800">
                      Payee: {monthlyPaymentPreview.company.companyName}
                    </span>{' '}
                    · {monthlyPaymentPreview.company.bankName} · A/C:{' '}
                    <span className="font-mono">
                      {maskAccount(monthlyPaymentPreview.company.accountNumber)}
                    </span>{' '}
                    · IFSC:{' '}
                    <span className="font-mono">{monthlyPaymentPreview.company.ifsc}</span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={openProcessPaymentModal}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs shrink-0 cursor-pointer"
                >
                  Process Payment
                </button>
              </div>
            </div>
          )}

          {/* Parent Company Bank Accounts Reference Table */}
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Parent Companies & Bank Accounts
              </h2>
              {canManageWorkers && (
                <button
                  type="button"
                  onClick={openAddCompanyModal}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-800 cursor-pointer"
                >
                  + Add Parent Company
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                    <th className="py-2 px-3">Company Name</th>
                    <th className="py-2 px-3">Contact Person</th>
                    <th className="py-2 px-3">Bank Name</th>
                    <th className="py-2 px-3">Account Holder</th>
                    <th className="py-2 px-3">Account Number</th>
                    <th className="py-2 px-3">IFSC</th>
                    <th className="py-2 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {companies.map((c) => (
                    <tr key={c.vendorId} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-semibold text-slate-900">{c.companyName}</td>
                      <td className="py-2 px-3 text-slate-700">
                        {c.contactPerson} ({c.phone})
                      </td>
                      <td className="py-2 px-3 text-slate-800">{c.bankName}</td>
                      <td className="py-2 px-3 text-slate-700">{c.accountHolderName}</td>
                      <td className="py-2 px-3 font-mono text-slate-800">
                        {maskAccount(c.accountNumber)}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-800">{c.ifsc}</td>
                      <td className="py-2 px-3 text-right">
                        {(canManageWorkers || canManagePayments) && (
                          <button
                            type="button"
                            onClick={() => openEditCompanyModal(c)}
                            className="text-blue-600 hover:text-blue-800 font-medium cursor-pointer"
                          >
                            Edit
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Parent Company Payment History Table */}
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Parent Company Payment History
              </h2>
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-emerald-700" />
                Export Excel
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-3">Month</th>
                    <th className="py-2.5 px-3">Parent Company</th>
                    <th className="py-2.5 px-3">Branch</th>
                    <th className="py-2.5 px-3">Worker Count</th>
                    <th className="py-2.5 px-3">Amount</th>
                    <th className="py-2.5 px-3">Payment Date</th>
                    <th className="py-2.5 px-3">UTR</th>
                    <th className="py-2.5 px-3">Status</th>
                    {canManagePayments && <th className="py-2.5 px-3 text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {scopedPayments.map((p) => {
                    const company = companyMap.get(p.vendorId);
                    return (
                      <tr key={p.paymentId} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-medium text-slate-900">
                          {formatMonthDisplay(p.billingMonth)}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-slate-900">
                            {company?.companyName || p.vendorId}
                          </div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            {p.bankName} · {p.maskedAccountNumber} · {p.ifscCode}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-800">{p.branchId}</td>
                        <td className="py-2.5 px-3 text-slate-800">{p.workerCount}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          ₹{p.amount.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">{p.paymentDate || '—'}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-700">{p.utr || '—'}</td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${
                              p.status === 'Paid'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : p.status === 'Processing'
                                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                            }`}
                          >
                            {p.status}
                          </span>
                        </td>
                        {canManagePayments && (
                          <td className="py-2.5 px-3 text-right">
                            <button
                              type="button"
                              onClick={() => openUpdateExistingPaymentModal(p)}
                              className="text-blue-600 hover:text-blue-800 font-medium cursor-pointer"
                            >
                              {p.status === 'Paid' ? 'Edit UTR' : 'Confirm Payment'}
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 1: ADD / EDIT THIRD-PARTY WORKER (Simple Form)
      ====================================================================== */}
      {showWorkerModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-lg text-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                {editingWorkerId ? `Edit Worker (${editingWorkerId})` : 'Add Third-Party Worker'}
              </h3>
              <button
                type="button"
                onClick={() => setShowWorkerModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveWorker} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-medium mb-1">Worker Name *</label>
                <input
                  type="text"
                  required
                  value={workerForm.workerName}
                  onChange={(e) => setWorkerForm({ ...workerForm, workerName: e.target.value })}
                  placeholder="e.g. Ramesh Kumar"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">Phone</label>
                <input
                  type="text"
                  value={workerForm.phone}
                  onChange={(e) => setWorkerForm({ ...workerForm, phone: e.target.value })}
                  placeholder="e.g. 9437100101"
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">Parent Company *</label>
                <select
                  value={workerForm.vendorId}
                  onChange={(e) => setWorkerForm({ ...workerForm, vendorId: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                >
                  {companies.map((c) => (
                    <option key={c.vendorId} value={c.vendorId}>
                      {c.companyName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Service *</label>
                  <select
                    value={workerForm.service}
                    onChange={(e) =>
                      setWorkerForm({ ...workerForm, service: e.target.value as ServiceType })
                    }
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                  >
                    <option value="Security">Security</option>
                    <option value="Housekeeping">Housekeeping</option>
                    <option value="Driver">Driver</option>
                    <option value="Maintenance">Maintenance</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-medium mb-1">Branch *</label>
                  <select
                    value={workerForm.branchId}
                    onChange={(e) => setWorkerForm({ ...workerForm, branchId: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                  >
                    {availableBranches.map((b) => {
                      const bId = b.branchId || b.id;
                      return (
                        <option key={bId} value={bId}>
                          {bId} - {b.name}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Shift</label>
                  <select
                    value={workerForm.shift}
                    onChange={(e) => setWorkerForm({ ...workerForm, shift: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                  >
                    {shiftOptions.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-medium mb-1">Joining Date</label>
                  <input
                    type="date"
                    value={workerForm.joiningDate}
                    onChange={(e) =>
                      setWorkerForm({ ...workerForm, joiningDate: e.target.value })
                    }
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-medium mb-1">Status</label>
                  <select
                    value={workerForm.status}
                    onChange={(e) =>
                      setWorkerForm({ ...workerForm, status: e.target.value as WorkerStatus })
                    }
                    className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-2 text-slate-900"
                  >
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowWorkerModal(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                >
                  {editingWorkerId ? 'Save Changes' : 'Add Worker'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 2: VIEW WORKER DETAILS (Worker Info, Recent Punches, Parent Payment)
      ====================================================================== */}
      {viewingWorker && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-5 space-y-5 shadow-lg text-slate-900">
            {(() => {
              const company = companyMap.get(viewingWorker.vendorId);
              const workerPunches = attendance
                .filter((a) => a.workerId === viewingWorker.workerId)
                .slice(0, 5);
              const companyPayments = payments
                .filter(
                  (p) =>
                    p.vendorId === viewingWorker.vendorId &&
                    p.branchId === viewingWorker.branchId
                )
                .slice(0, 3);

              return (
                <>
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        {viewingWorker.workerName}
                      </h3>
                      <p className="text-xs text-slate-500 font-mono">{viewingWorker.workerId}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setViewingWorker(null)}
                      className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* 1. Worker Information */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1">
                      Worker Information
                    </h4>
                    <div className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs">
                      <div>
                        <span className="text-slate-500">Name:</span>{' '}
                        <strong className="text-slate-900">{viewingWorker.workerName}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Worker ID:</span>{' '}
                        <strong className="font-mono text-slate-900">
                          {viewingWorker.workerId}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Phone:</span>{' '}
                        <span className="text-slate-800">{viewingWorker.phone || '—'}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Parent Company:</span>{' '}
                        <strong className="text-slate-900">
                          {company?.companyName || viewingWorker.vendorId}
                        </strong>
                      </div>
                      <div>
                        <span className="text-slate-500">Service:</span>{' '}
                        <span className="text-slate-800">{viewingWorker.service}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Branch:</span>{' '}
                        <span className="font-mono text-slate-800">{viewingWorker.branchId}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Shift:</span>{' '}
                        <span className="text-slate-800">{viewingWorker.shift}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Status:</span>{' '}
                        <span className="font-semibold text-emerald-700">
                          {viewingWorker.status}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 2. Attendance - Recent Punches */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1">
                      Attendance (Recent Punches)
                    </h4>
                    {workerPunches.length > 0 ? (
                      <div className="border border-slate-200 rounded-lg overflow-hidden">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] text-slate-600">
                              <th className="py-1.5 px-2.5">Date</th>
                              <th className="py-1.5 px-2.5">Punch In</th>
                              <th className="py-1.5 px-2.5">Punch Out</th>
                              <th className="py-1.5 px-2.5">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {workerPunches.map((p) => (
                              <tr key={p.id}>
                                <td className="py-1.5 px-2.5">{p.date}</td>
                                <td className="py-1.5 px-2.5 font-mono text-emerald-700">
                                  {p.punchIn || '—'}
                                </td>
                                <td className="py-1.5 px-2.5 font-mono text-blue-700">
                                  {p.punchOut || '—'}
                                </td>
                                <td className="py-1.5 px-2.5 text-emerald-700 font-medium">
                                  {p.status}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">No recent punches recorded.</p>
                    )}
                  </div>

                  {/* 3. Payment (Parent Company) */}
                  {canViewPayments && (
                    <div className="space-y-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-slate-200 pb-1">
                        Payment (To Parent Company)
                      </h4>
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1">
                        <div>
                          <span className="text-slate-500">Parent Company:</span>{' '}
                          <strong className="text-slate-900">
                            {company?.companyName || viewingWorker.vendorId}
                          </strong>
                        </div>
                        {company && (
                          <div className="text-slate-600 font-mono text-[11px]">
                            Bank: {company.bankName} · A/C: {maskAccount(company.accountNumber)} ·
                            IFSC: {company.ifsc}
                          </div>
                        )}
                        {companyPayments.length > 0 ? (
                          <div className="pt-1.5 mt-1.5 border-t border-slate-200 flex items-center justify-between">
                            <span>
                              Payment Month:{' '}
                              <strong>{formatMonthDisplay(companyPayments[0].billingMonth)}</strong>
                            </span>
                            <span>
                              Amount:{' '}
                              <strong>
                                ₹{companyPayments[0].amount.toLocaleString('en-IN')}
                              </strong>
                            </span>
                            <span>
                              Status:{' '}
                              <strong className="text-emerald-700">
                                {companyPayments[0].status}
                              </strong>
                            </span>
                          </div>
                        ) : (
                          <div className="text-slate-500 pt-1">
                            No monthly payment processed yet for this branch.
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="flex justify-end pt-2 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setViewingWorker(null)}
                      className="px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 3: ADD / EDIT PARENT COMPANY & BANK ACCOUNT
      ====================================================================== */}
      {showCompanyModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-lg text-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                {editingCompanyId ? 'Edit Parent Company' : 'Add Parent Company'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCompanyModal(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCompany} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-medium mb-1">Company Name *</label>
                <input
                  type="text"
                  required
                  value={companyForm.companyName}
                  onChange={(e) =>
                    setCompanyForm({
                      ...companyForm,
                      companyName: e.target.value,
                      accountHolderName: companyForm.accountHolderName || e.target.value,
                    })
                  }
                  placeholder="e.g. ABC Security Services Pvt. Ltd."
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Contact Person</label>
                  <input
                    type="text"
                    value={companyForm.contactPerson}
                    onChange={(e) =>
                      setCompanyForm({ ...companyForm, contactPerson: e.target.value })
                    }
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Phone</label>
                  <input
                    type="text"
                    value={companyForm.phone}
                    onChange={(e) => setCompanyForm({ ...companyForm, phone: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-medium mb-1">Email</label>
                <input
                  type="email"
                  value={companyForm.email}
                  onChange={(e) => setCompanyForm({ ...companyForm, email: e.target.value })}
                  className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                />
              </div>

              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
                <div className="text-[11px] font-bold uppercase text-slate-700">
                  Company Bank Account (Receives Monthly Payment)
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">Bank Name *</label>
                  <input
                    type="text"
                    required
                    value={companyForm.bankName}
                    onChange={(e) => setCompanyForm({ ...companyForm, bankName: e.target.value })}
                    placeholder="e.g. State Bank of India"
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 font-medium mb-1">
                    Account Holder Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={companyForm.accountHolderName}
                    onChange={(e) =>
                      setCompanyForm({ ...companyForm, accountHolderName: e.target.value })
                    }
                    className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-slate-900"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-slate-700 font-medium mb-1">
                      Account Number *
                    </label>
                    <input
                      type="text"
                      required
                      value={companyForm.accountNumber}
                      onChange={(e) =>
                        setCompanyForm({ ...companyForm, accountNumber: e.target.value })
                      }
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-slate-900 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-medium mb-1">IFSC *</label>
                    <input
                      type="text"
                      required
                      value={companyForm.ifsc}
                      onChange={(e) =>
                        setCompanyForm({ ...companyForm, ifsc: e.target.value.toUpperCase() })
                      }
                      placeholder="SBIN0001234"
                      className="w-full bg-white border border-slate-300 rounded-lg px-3 py-1.5 text-slate-900 font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowCompanyModal(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                >
                  Save Parent Company
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 4: SIMPLE PAYMENT CONFIRMATION
      ====================================================================== */}
      {showPayConfirmModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-5 space-y-4 shadow-lg text-slate-900">
            {(() => {
              const company = companyMap.get(payVendorId);
              if (!company) return null;
              return (
                <>
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <h3 className="text-sm font-bold text-slate-900">
                      Confirm Payment to Parent Company
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowPayConfirmModal(false)}
                      className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Payment Beneficiary Summary */}
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Payment To:</span>
                      <strong className="text-slate-900">{company.companyName}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Bank:</span>
                      <span className="text-slate-800">{company.bankName}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Account:</span>
                      <span className="font-mono text-slate-900">
                        {maskAccount(company.accountNumber)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">IFSC:</span>
                      <span className="font-mono text-slate-900">{company.ifsc}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Branch & Month:</span>
                      <span className="text-slate-800">
                        {payBranchId} · {formatMonthDisplay(payMonth)}
                      </span>
                    </div>
                    <div className="flex justify-between pt-1.5 border-t border-slate-200">
                      <span className="text-slate-600 font-semibold">Amount:</span>
                      <strong className="text-emerald-700 text-sm">
                        ₹{Number(payAmount).toLocaleString('en-IN')}
                      </strong>
                    </div>
                  </div>

                  <form onSubmit={handleConfirmPayment} className="space-y-3 text-xs">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-slate-700 font-medium mb-1">
                          Payment Status
                        </label>
                        <select
                          value={payConfirmForm.status}
                          onChange={(e) =>
                            setPayConfirmForm({
                              ...payConfirmForm,
                              status: e.target.value as PaymentStatus,
                            })
                          }
                          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                        >
                          <option value="Pending">Pending</option>
                          <option value="Processing">Processing</option>
                          <option value="Paid">Paid</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-slate-700 font-medium mb-1">
                          Payment Date
                        </label>
                        <input
                          type="date"
                          value={payConfirmForm.paymentDate}
                          onChange={(e) =>
                            setPayConfirmForm({ ...payConfirmForm, paymentDate: e.target.value })
                          }
                          className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-slate-700 font-medium mb-1">
                        UTR / Transaction ID {payConfirmForm.status === 'Paid' ? '*' : ''}
                      </label>
                      <input
                        type="text"
                        required={payConfirmForm.status === 'Paid'}
                        value={payConfirmForm.utr}
                        onChange={(e) =>
                          setPayConfirmForm({
                            ...payConfirmForm,
                            utr: e.target.value.toUpperCase(),
                          })
                        }
                        placeholder="Enter bank UTR / Transaction Reference"
                        className="w-full bg-white border border-slate-300 rounded-lg px-3 py-2 text-slate-900 font-mono"
                      />
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                      <button
                        type="button"
                        onClick={() => setShowPayConfirmModal(false)}
                        className="px-3.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold cursor-pointer"
                      >
                        Confirm Payment
                      </button>
                    </div>
                  </form>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
};
