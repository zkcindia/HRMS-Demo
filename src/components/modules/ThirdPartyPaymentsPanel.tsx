import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { useHRMS } from '../../context/HRMSContext';
import { useRbac } from '../../hooks/useRbac';
import { BranchLocation } from '../../types/hrms';
import { getBranchNameById } from '../../utils/branchMaster';
import {
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Edit3,
  Eye,
  Plus,
  Save,
  ShieldAlert,
  Wallet,
  X,
} from 'lucide-react';
import {
  ParentCompanyRecord,
  ServiceType,
  SimplifiedThirdPartyWorker,
  formatMonthDisplay,
  maskAccount,
} from './ThirdPartyWorkforceModule';

export type ThirdPartyPaymentMethod = 'Bank Transfer' | 'Cheque' | 'Cash' | 'Other';
export type ThirdPartyPaymentStatus = 'Pending' | 'Processing' | 'Paid' | 'Cancelled';

export interface ThirdPartyPaymentRecord {
  id: string;
  paymentId: string; // e.g. TP-PAY-0001
  vendorId: string;
  parentCompanyName: string;
  service: ServiceType;
  branchId: string;
  billingMonth: string; // YYYY-MM e.g. "2026-11"
  workerCount: number;
  amount: number;
  paymentDate: string; // YYYY-MM-DD
  paymentMethod: ThirdPartyPaymentMethod;
  bankName: string;
  accountHolderName: string;
  accountNumber?: string;
  maskedAccountNumber: string; // XXXXXX1234
  ifscCode: string;
  utr: string;
  status: ThirdPartyPaymentStatus;
  remarks?: string;
  processedBy: string;
  createdAt: string;
  updatedAt: string;
}

const STORAGE_KEYS = {
  companies: 'zkc_hrms_3p_simple_companies_v2',
  workers: 'zkc_hrms_3p_simple_workers_v2',
  payments: 'zkc_hrms_3p_simple_payments_v2',
};

const SERVICE_OPTIONS: ServiceType[] = [
  'Security',
  'Housekeeping',
  'Driver',
  'Maintenance',
  'Other',
];

const PAYMENT_METHODS: ThirdPartyPaymentMethod[] = [
  'Bank Transfer',
  'Cheque',
  'Cash',
  'Other',
];

const PAYMENT_STATUSES: ThirdPartyPaymentStatus[] = [
  'Pending',
  'Processing',
  'Paid',
  'Cancelled',
];

const AVAILABLE_MONTHS: { value: string; label: string }[] = [
  { value: '2026-12', label: 'December 2026' },
  { value: '2026-11', label: 'November 2026' },
  { value: '2026-10', label: 'October 2026' },
  { value: '2026-09', label: 'September 2026' },
  { value: '2026-08', label: 'August 2026' },
  { value: '2026-07', label: 'July 2026' },
  { value: '2026-06', label: 'June 2026' },
  { value: '2026-05', label: 'May 2026' },
  { value: '2026-04', label: 'April 2026' },
  { value: '2026-03', label: 'March 2026' },
  { value: '2026-02', label: 'February 2026' },
  { value: '2026-01', label: 'January 2026' },
];

export const monthNameToYyyyMm = (monthLabel: string): string => {
  const found = AVAILABLE_MONTHS.find(
    (m) => m.label.toLowerCase() === (monthLabel || '').trim().toLowerCase()
  );
  if (found) return found.value;
  if (/^\d{4}-\d{2}$/.test(monthLabel)) return monthLabel;
  return '2026-11';
};

const INITIAL_COMPANIES_FALLBACK: ParentCompanyRecord[] = [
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

const INITIAL_PAYMENTS_FALLBACK: ThirdPartyPaymentRecord[] = [
  {
    id: 'TP-PAY-0001',
    paymentId: 'TP-PAY-0001',
    vendorId: 'VND-001',
    parentCompanyName: 'ABC Security Services Pvt. Ltd.',
    service: 'Security',
    branchId: 'BBSR01',
    billingMonth: '2026-11',
    workerCount: 10,
    amount: 150000,
    paymentDate: '2026-11-30',
    paymentMethod: 'Bank Transfer',
    bankName: 'State Bank of India',
    accountHolderName: 'ABC Security Services Pvt. Ltd.',
    accountNumber: '3098741234',
    maskedAccountNumber: 'XXXXXX1234',
    ifscCode: 'SBIN0001234',
    utr: 'SBIN202611301234567',
    status: 'Paid',
    processedBy: 'Sneha Kulkarni',
    remarks: 'Monthly Security Payment (10 Workers at Lightcircle Bapuji Nagar)',
    createdAt: '2026-11-30T10:00:00.000Z',
    updatedAt: '2026-11-30T14:30:00.000Z',
  },
  {
    id: 'TP-PAY-0002',
    paymentId: 'TP-PAY-0002',
    vendorId: 'VND-002',
    parentCompanyName: 'XYZ Facility Services Pvt. Ltd.',
    service: 'Housekeeping',
    branchId: 'LCJDV01',
    billingMonth: '2026-11',
    workerCount: 4,
    amount: 48000,
    paymentDate: '',
    paymentMethod: 'Bank Transfer',
    bankName: 'HDFC Bank',
    accountHolderName: 'XYZ Facility Services Pvt. Ltd.',
    accountNumber: '502000745678',
    maskedAccountNumber: 'XXXXXX5678',
    ifscCode: 'HDFC0001204',
    utr: '',
    status: 'Pending',
    processedBy: 'Sneha Kulkarni',
    remarks: 'Monthly Housekeeping Service Payment',
    createdAt: '2026-11-28T09:00:00.000Z',
    updatedAt: '2026-11-28T09:00:00.000Z',
  },
];

function normalizePaymentId(rawId: string, index: number): string {
  if (!rawId) return `TP-PAY-${String(index + 1).padStart(4, '0')}`;
  if (rawId.startsWith('TP-PAY-')) return rawId;
  const digits = rawId.replace(/\D/g, '');
  if (digits) return `TP-PAY-${digits.padStart(4, '0')}`;
  return `TP-PAY-${String(index + 1).padStart(4, '0')}`;
}

function normalizeStoredPayments(
  rawList: Partial<ThirdPartyPaymentRecord>[],
  companies: ParentCompanyRecord[],
  workers: SimplifiedThirdPartyWorker[]
): ThirdPartyPaymentRecord[] {
  return rawList.map((item, idx) => {
    const company = companies.find((c) => c.vendorId === item.vendorId);
    const derivedService =
      item.service ||
      workers.find(
        (w) =>
          w.vendorId === item.vendorId &&
          (!item.branchId || w.branchId === item.branchId)
      )?.service ||
      (company?.companyName.toLowerCase().includes('security')
        ? 'Security'
        : company?.companyName.toLowerCase().includes('facility') ||
          company?.companyName.toLowerCase().includes('housekeeping')
        ? 'Housekeeping'
        : 'Other');

    const normalizedId = normalizePaymentId(item.paymentId || item.id || '', idx);
    const rawAccount = item.accountNumber || company?.accountNumber || '';
    const masked =
      item.maskedAccountNumber ||
      (rawAccount ? maskAccount(rawAccount) : 'XXXXXX0000');

    return {
      id: item.id || normalizedId,
      paymentId: normalizedId,
      vendorId: item.vendorId || company?.vendorId || 'VND-001',
      parentCompanyName:
        item.parentCompanyName || company?.companyName || 'Parent Company',
      service: derivedService,
      branchId: item.branchId || 'BBSR01',
      billingMonth: item.billingMonth || '2026-11',
      workerCount: Number(item.workerCount ?? 0),
      amount: Number(item.amount ?? 0),
      paymentDate: item.paymentDate || '',
      paymentMethod:
        (item.paymentMethod as ThirdPartyPaymentMethod) || 'Bank Transfer',
      bankName: item.bankName || company?.bankName || '',
      accountHolderName:
        item.accountHolderName ||
        company?.accountHolderName ||
        item.parentCompanyName ||
        company?.companyName ||
        '',
      accountNumber: rawAccount,
      maskedAccountNumber: masked,
      ifscCode: item.ifscCode || company?.ifsc || '',
      utr: item.utr || '',
      status: (item.status as ThirdPartyPaymentStatus) || 'Pending',
      remarks: item.remarks || '',
      processedBy: item.processedBy || 'Finance Team',
      createdAt: item.createdAt || new Date().toISOString(),
      updatedAt: item.updatedAt || new Date().toISOString(),
    };
  });
}

interface ThirdPartyPaymentsPanelProps {
  selectedPayrollMonthLabel?: string;
  globalBranchFilter?: BranchLocation;
}

export const ThirdPartyPaymentsPanel: React.FC<ThirdPartyPaymentsPanelProps> = ({
  selectedPayrollMonthLabel,
  globalBranchFilter = 'all',
}) => {
  const { branches, showToast } = useHRMS();
  const { roleGroup, currentEmployee, scopedBranches } = useRbac();

  // RBAC permissions (Section 22)
  const isEmployee = roleGroup === 'employee';
  const canManagePayments =
    roleGroup === 'super_admin' || roleGroup === 'finance_manager';
  const isReadOnlyRole = roleGroup === 'hr_manager' || roleGroup === 'manager';

  const allowedBranches = useMemo(() => {
    if (roleGroup === 'manager' && scopedBranches.length > 0) {
      return scopedBranches;
    }
    return branches;
  }, [branches, roleGroup, scopedBranches]);

  const allowedBranchIds = useMemo(
    () => new Set<string>(allowedBranches.map((b) => b.id)),
    [allowedBranches]
  );

  // Load shared state from localStorage
  const [parentCompanies, setParentCompanies] = useState<ParentCompanyRecord[]>(
    () => {
      try {
        const raw = localStorage.getItem(STORAGE_KEYS.companies);
        return raw ? (JSON.parse(raw) as ParentCompanyRecord[]) : INITIAL_COMPANIES_FALLBACK;
      } catch {
        return INITIAL_COMPANIES_FALLBACK;
      }
    }
  );

  const [workers, setWorkers] = useState<SimplifiedThirdPartyWorker[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.workers);
      return raw ? (JSON.parse(raw) as SimplifiedThirdPartyWorker[]) : [];
    } catch {
      return [];
    }
  });

  const [payments, setPayments] = useState<ThirdPartyPaymentRecord[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.payments);
      if (!raw) return INITIAL_PAYMENTS_FALLBACK;
      const parsed = JSON.parse(raw) as Partial<ThirdPartyPaymentRecord>[];
      return normalizeStoredPayments(parsed, parentCompanies, workers);
    } catch {
      return INITIAL_PAYMENTS_FALLBACK;
    }
  });

  // Sync with localStorage and cross-module custom event
  const reloadFromStorage = useCallback(() => {
    try {
      const rawCompanies = localStorage.getItem(STORAGE_KEYS.companies);
      const loadedCompanies = rawCompanies
        ? (JSON.parse(rawCompanies) as ParentCompanyRecord[])
        : INITIAL_COMPANIES_FALLBACK;
      const rawWorkers = localStorage.getItem(STORAGE_KEYS.workers);
      const loadedWorkers = rawWorkers
        ? (JSON.parse(rawWorkers) as SimplifiedThirdPartyWorker[])
        : [];
      const rawPayments = localStorage.getItem(STORAGE_KEYS.payments);
      const loadedPayments = rawPayments
        ? normalizeStoredPayments(
            JSON.parse(rawPayments) as Partial<ThirdPartyPaymentRecord>[],
            loadedCompanies,
            loadedWorkers
          )
        : INITIAL_PAYMENTS_FALLBACK;

      setParentCompanies(loadedCompanies);
      setWorkers(loadedWorkers);
      setPayments(loadedPayments);
    } catch {
      // ignore parse errors
    }
  }, []);

  useEffect(() => {
    const handleSync = () => reloadFromStorage();
    window.addEventListener('zkc_3p_storage_sync', handleSync);
    window.addEventListener('storage', handleSync);
    return () => {
      window.removeEventListener('zkc_3p_storage_sync', handleSync);
      window.removeEventListener('storage', handleSync);
    };
  }, [reloadFromStorage]);

  const persistCompanies = (nextCompanies: ParentCompanyRecord[]) => {
    setParentCompanies(nextCompanies);
    try {
      localStorage.setItem(STORAGE_KEYS.companies, JSON.stringify(nextCompanies));
      window.dispatchEvent(new Event('zkc_3p_storage_sync'));
    } catch {
      // ignore quota error
    }
  };

  const persistPayments = (nextPayments: ThirdPartyPaymentRecord[]) => {
    setPayments(nextPayments);
    try {
      localStorage.setItem(STORAGE_KEYS.payments, JSON.stringify(nextPayments));
      window.dispatchEvent(new Event('zkc_3p_storage_sync'));
    } catch {
      // ignore quota error
    }
  };

  // Filters (Section 5)
  const [monthFilter, setMonthFilter] = useState<string>(() =>
    selectedPayrollMonthLabel
      ? monthNameToYyyyMm(selectedPayrollMonthLabel)
      : '2026-11'
  );
  const [branchFilter, setBranchFilter] = useState<string>(
    globalBranchFilter !== 'all' ? globalBranchFilter : 'all'
  );
  const [companyFilter, setCompanyFilter] = useState<string>('all');
  const [serviceFilter, setServiceFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [methodFilter, setMethodFilter] = useState<string>('all');

  // Keep branch filter synced when global header branch changes
  useEffect(() => {
    if (globalBranchFilter !== 'all') {
      setBranchFilter(globalBranchFilter);
    }
  }, [globalBranchFilter]);

  // Scoped payments (respecting branch manager branch access)
  const branchScopedPayments = useMemo(() => {
    return payments.filter((p) => {
      if (roleGroup === 'manager' && !allowedBranchIds.has(p.branchId)) {
        return false;
      }
      return true;
    });
  }, [payments, roleGroup, allowedBranchIds]);

  // Filtered payments table rows
  const filteredPayments = useMemo(() => {
    return branchScopedPayments.filter((p) => {
      if (monthFilter !== 'all' && p.billingMonth !== monthFilter) return false;
      if (branchFilter !== 'all' && p.branchId !== branchFilter) return false;
      if (companyFilter !== 'all' && p.vendorId !== companyFilter) return false;
      if (serviceFilter !== 'all' && p.service !== serviceFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (methodFilter !== 'all' && p.paymentMethod !== methodFilter) return false;
      return true;
    });
  }, [
    branchScopedPayments,
    monthFilter,
    branchFilter,
    companyFilter,
    serviceFilter,
    statusFilter,
    methodFilter,
  ]);

  // Summary metrics (Section 4: 4 small summary cards at the top)
  const summaryStats = useMemo(() => {
    const scopeForCards = branchScopedPayments.filter((p) =>
      branchFilter === 'all' ? true : p.branchId === branchFilter
    );

    const pendingRows = scopeForCards.filter(
      (p) =>
        p.status === 'Pending' &&
        (monthFilter === 'all' || p.billingMonth === monthFilter)
    );
    const processingRows = scopeForCards.filter(
      (p) =>
        p.status === 'Processing' &&
        (monthFilter === 'all' || p.billingMonth === monthFilter)
    );
    const paidThisMonthRows = scopeForCards.filter(
      (p) =>
        p.status === 'Paid' &&
        (monthFilter === 'all' ? p.billingMonth === '2026-11' : p.billingMonth === monthFilter)
    );
    const totalPaidRows = scopeForCards.filter((p) => p.status === 'Paid');

    return {
      pendingCount: pendingRows.length,
      pendingAmount: pendingRows.reduce((s, r) => s + r.amount, 0),
      processingCount: processingRows.length,
      processingAmount: processingRows.reduce((s, r) => s + r.amount, 0),
      paidMonthCount: paidThisMonthRows.length,
      paidMonthAmount: paidThisMonthRows.reduce((s, r) => s + r.amount, 0),
      totalPaidCount: totalPaidRows.length,
      totalPaidAmount: totalPaidRows.reduce((s, r) => s + r.amount, 0),
    };
  }, [branchScopedPayments, branchFilter, monthFilter]);

  // ============================================================================
  // MODALS STATE: 1) Add / Edit Manual Payment, 2) Confirm Payment, 3) View Details
  // ============================================================================
  const [showAddEditModal, setShowAddEditModal] = useState(false);
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [isCreatingNewCompany, setIsCreatingNewCompany] = useState(false);

  const [formState, setFormState] = useState<{
    vendorId: string;
    newCompanyName: string;
    service: ServiceType;
    branchId: string;
    billingMonth: string;
    workerCount: number;
    amount: number;
    paymentDate: string;
    paymentMethod: ThirdPartyPaymentMethod;
    bankName: string;
    accountHolderName: string;
    accountNumber: string;
    ifscCode: string;
    utr: string;
    status: ThirdPartyPaymentStatus;
    remarks: string;
  }>({
    vendorId: parentCompanies[0]?.vendorId || 'VND-001',
    newCompanyName: '',
    service: 'Security',
    branchId:
      globalBranchFilter !== 'all'
        ? globalBranchFilter
        : allowedBranches[0]?.id || 'BBSR01',
    billingMonth: monthFilter !== 'all' ? monthFilter : '2026-11',
    workerCount: 10,
    amount: 150000,
    paymentDate: new Date().toISOString().split('T')[0],
    paymentMethod: 'Bank Transfer',
    bankName: parentCompanies[0]?.bankName || '',
    accountHolderName: parentCompanies[0]?.accountHolderName || '',
    accountNumber: parentCompanies[0]?.accountNumber || '',
    ifscCode: parentCompanies[0]?.ifsc || '',
    utr: '',
    status: 'Pending',
    remarks: '',
  });

  const [confirmPaymentRecord, setConfirmPaymentRecord] =
    useState<ThirdPartyPaymentRecord | null>(null);
  const [confirmForm, setConfirmForm] = useState<{
    status: ThirdPartyPaymentStatus;
    paymentDate: string;
    paymentMethod: ThirdPartyPaymentMethod;
    utr: string;
    remarks: string;
  }>({
    status: 'Paid',
    paymentDate: new Date().toISOString().split('T')[0],
    paymentMethod: 'Bank Transfer',
    utr: '',
    remarks: '',
  });

  const [viewPaymentRecord, setViewPaymentRecord] =
    useState<ThirdPartyPaymentRecord | null>(null);

  // Auto-calculate active workers for selected Parent Company + Branch when adding a new payment
  const getSuggestedWorkerCountAndService = useCallback(
    (vendorId: string, branchId: string) => {
      const matchingWorkers = workers.filter(
        (w) =>
          w.vendorId === vendorId &&
          w.branchId === branchId &&
          w.status === 'Active'
      );
      const company = parentCompanies.find((c) => c.vendorId === vendorId);
      const count = matchingWorkers.length;
      const service: ServiceType =
        matchingWorkers[0]?.service ||
        (company?.companyName.toLowerCase().includes('security')
          ? 'Security'
          : company?.companyName.toLowerCase().includes('facility') ||
            company?.companyName.toLowerCase().includes('housekeeping')
          ? 'Housekeeping'
          : 'Security');
      const suggestedAmount =
        count > 0 && company?.defaultMonthlyRatePerWorker
          ? count * company.defaultMonthlyRatePerWorker
          : 0;
      return { count, service, suggestedAmount };
    },
    [workers, parentCompanies]
  );

  const handleOpenAddModal = () => {
    if (!canManagePayments) return;
    const defaultVendor = parentCompanies[0];
    const defaultBranchId =
      branchFilter !== 'all'
        ? branchFilter
        : allowedBranches[0]?.id || 'BBSR01';
    const { count, service, suggestedAmount } = getSuggestedWorkerCountAndService(
      defaultVendor?.vendorId || '',
      defaultBranchId
    );

    setEditingPaymentId(null);
    setIsCreatingNewCompany(false);
    setFormState({
      vendorId: defaultVendor?.vendorId || '',
      newCompanyName: '',
      service,
      branchId: defaultBranchId,
      billingMonth: monthFilter !== 'all' ? monthFilter : '2026-11',
      workerCount: count,
      amount: suggestedAmount,
      paymentDate: new Date().toISOString().split('T')[0],
      paymentMethod: 'Bank Transfer',
      bankName: defaultVendor?.bankName || '',
      accountHolderName:
        defaultVendor?.accountHolderName || defaultVendor?.companyName || '',
      accountNumber: defaultVendor?.accountNumber || '',
      ifscCode: defaultVendor?.ifsc || '',
      utr: '',
      status: 'Pending',
      remarks: '',
    });
    setShowAddEditModal(true);
  };

  const handleOpenEditModal = (record: ThirdPartyPaymentRecord) => {
    if (!canManagePayments) return;
    if (record.status === 'Paid') {
      showToast(
        'warning',
        'Completed Paid records are locked and cannot be arbitrarily modified.',
        'Payment Locked'
      );
      return;
    }
    const company = parentCompanies.find((c) => c.vendorId === record.vendorId);
    setEditingPaymentId(record.paymentId);
    setIsCreatingNewCompany(false);
    setFormState({
      vendorId: record.vendorId,
      newCompanyName: '',
      service: record.service,
      branchId: record.branchId,
      billingMonth: record.billingMonth,
      workerCount: record.workerCount,
      amount: record.amount,
      paymentDate:
        record.paymentDate || new Date().toISOString().split('T')[0],
      paymentMethod: record.paymentMethod,
      bankName: record.bankName || company?.bankName || '',
      accountHolderName:
        record.accountHolderName ||
        company?.accountHolderName ||
        record.parentCompanyName,
      accountNumber: record.accountNumber || company?.accountNumber || '',
      ifscCode: record.ifscCode || company?.ifsc || '',
      utr: record.utr || '',
      status: record.status,
      remarks: record.remarks || '',
    });
    setShowAddEditModal(true);
  };

  // When user changes Parent Company in the Add/Edit modal (Section 10: auto-populate bank details)
  const handleSelectVendorInForm = (vendorId: string) => {
    if (vendorId === '__NEW__') {
      setIsCreatingNewCompany(true);
      setFormState((prev) => ({
        ...prev,
        vendorId: '__NEW__',
        newCompanyName: '',
        bankName: '',
        accountHolderName: '',
        accountNumber: '',
        ifscCode: '',
      }));
      return;
    }

    setIsCreatingNewCompany(false);
    const company = parentCompanies.find((c) => c.vendorId === vendorId);
    const { count, service, suggestedAmount } = getSuggestedWorkerCountAndService(
      vendorId,
      formState.branchId
    );

    setFormState((prev) => ({
      ...prev,
      vendorId,
      service: editingPaymentId ? prev.service : service,
      workerCount: editingPaymentId ? prev.workerCount : count,
      amount:
        editingPaymentId && prev.amount > 0
          ? prev.amount
          : suggestedAmount || prev.amount,
      bankName: company?.bankName || '',
      accountHolderName:
        company?.accountHolderName || company?.companyName || '',
      accountNumber: company?.accountNumber || '',
      ifscCode: company?.ifsc || '',
    }));
  };

  const handleSelectBranchInForm = (newBranchId: string) => {
    if (!editingPaymentId && !isCreatingNewCompany && formState.vendorId) {
      const { count, suggestedAmount } = getSuggestedWorkerCountAndService(
        formState.vendorId,
        newBranchId
      );
      setFormState((prev) => ({
        ...prev,
        branchId: newBranchId,
        workerCount: count,
        amount: suggestedAmount || prev.amount,
      }));
    } else {
      setFormState((prev) => ({ ...prev, branchId: newBranchId }));
    }
  };

  // Section 11: [ Save Company Bank Details ] button inside manual payment form
  const handleSaveCompanyBankDetails = () => {
    if (!canManagePayments) return;
    if (
      !formState.bankName.trim() ||
      !formState.accountHolderName.trim() ||
      !formState.accountNumber.trim() ||
      !formState.ifscCode.trim()
    ) {
      showToast(
        'error',
        'Please enter Bank Name, Account Holder Name, Account Number, and IFSC before saving company bank details.',
        'Missing Bank Details'
      );
      return;
    }

    if (isCreatingNewCompany) {
      if (!formState.newCompanyName.trim()) {
        showToast(
          'error',
          'Please enter the Parent Company Name first.',
          'Parent Company Required'
        );
        return;
      }
      const newVendorId = `VND-${String(parentCompanies.length + 1).padStart(
        3,
        '0'
      )}`;
      const newCompany: ParentCompanyRecord = {
        vendorId: newVendorId,
        companyName: formState.newCompanyName.trim(),
        contactPerson: '',
        phone: '',
        email: '',
        bankName: formState.bankName.trim(),
        accountHolderName: formState.accountHolderName.trim(),
        accountNumber: formState.accountNumber.trim(),
        ifsc: formState.ifscCode.trim().toUpperCase(),
      };
      persistCompanies([...parentCompanies, newCompany]);
      setIsCreatingNewCompany(false);
      setFormState((prev) => ({ ...prev, vendorId: newVendorId }));
      showToast(
        'success',
        `Created ${newCompany.companyName} and saved bank details (${maskAccount(
          newCompany.accountNumber
        )}).`,
        'Company Bank Details Saved'
      );
      return;
    }

    const targetCompany = parentCompanies.find(
      (c) => c.vendorId === formState.vendorId
    );
    if (!targetCompany) return;

    const updatedCompanies = parentCompanies.map((c) =>
      c.vendorId === targetCompany.vendorId
        ? {
            ...c,
            bankName: formState.bankName.trim(),
            accountHolderName: formState.accountHolderName.trim(),
            accountNumber: formState.accountNumber.trim(),
            ifsc: formState.ifscCode.trim().toUpperCase(),
          }
        : c
    );
    persistCompanies(updatedCompanies);
    showToast(
      'success',
      `Updated bank details for ${targetCompany.companyName} (${maskAccount(
        formState.accountNumber
      )}).`,
      'Company Bank Details Saved'
    );
  };

  // Save Manual Payment (Create or Edit)
  const handleSaveManualPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManagePayments) return;

    if (!formState.branchId) {
      showToast('error', 'Please select a canonical ZKC Branch.', 'Branch Required');
      return;
    }
    if (!formState.billingMonth) {
      showToast('error', 'Please select a Payment Month.', 'Month Required');
      return;
    }
    if (!formState.amount || Number(formState.amount) <= 0) {
      showToast(
        'error',
        'Please enter a valid Payment Amount greater than 0.',
        'Invalid Amount'
      );
      return;
    }
    if (!formState.paymentDate) {
      showToast('error', 'Please enter the Payment Date.', 'Payment Date Required');
      return;
    }

    const isBankTransfer = formState.paymentMethod === 'Bank Transfer';
    if (
      isBankTransfer &&
      (!formState.bankName.trim() ||
        !formState.accountHolderName.trim() ||
        !formState.accountNumber.trim() ||
        !formState.ifscCode.trim())
    ) {
      showToast(
        'error',
        'Bank Name, Account Holder Name, Account Number, and IFSC are required for Parent Company Bank Transfer.',
        'Bank Details Required'
      );
      return;
    }

    // Section 14 & 15: Do not mark Bank Transfer as Paid without a real UTR / Transaction ID
    if (
      formState.status === 'Paid' &&
      isBankTransfer &&
      !formState.utr.trim()
    ) {
      showToast(
        'error',
        'UTR / Transaction ID is mandatory to mark a Bank Transfer payment as Paid. Set status to Pending or Processing if payment is not yet settled.',
        'UTR Required for Paid Status'
      );
      return;
    }

    let finalVendorId = formState.vendorId;
    let finalCompanyName = '';

    if (isCreatingNewCompany) {
      if (!formState.newCompanyName.trim()) {
        showToast(
          'error',
          'Please enter the Parent Company name.',
          'Parent Company Required'
        );
        return;
      }
      finalVendorId = `VND-${String(parentCompanies.length + 1).padStart(3, '0')}`;
      finalCompanyName = formState.newCompanyName.trim();
      const newCompany: ParentCompanyRecord = {
        vendorId: finalVendorId,
        companyName: finalCompanyName,
        contactPerson: '',
        phone: '',
        email: '',
        bankName: formState.bankName.trim(),
        accountHolderName:
          formState.accountHolderName.trim() || finalCompanyName,
        accountNumber: formState.accountNumber.trim(),
        ifsc: formState.ifscCode.trim().toUpperCase(),
      };
      persistCompanies([...parentCompanies, newCompany]);
    } else {
      const existingCompany = parentCompanies.find(
        (c) => c.vendorId === formState.vendorId
      );
      if (!existingCompany) {
        showToast(
          'error',
          'Please select a valid Parent Company.',
          'Parent Company Required'
        );
        return;
      }
      finalCompanyName = existingCompany.companyName;

      // Also keep Parent Company bank details up to date if filled
      if (
        formState.bankName.trim() &&
        formState.accountNumber.trim() &&
        formState.ifscCode.trim()
      ) {
        const updatedCompanies = parentCompanies.map((c) =>
          c.vendorId === existingCompany.vendorId
            ? {
                ...c,
                bankName: formState.bankName.trim(),
                accountHolderName:
                  formState.accountHolderName.trim() || existingCompany.companyName,
                accountNumber: formState.accountNumber.trim(),
                ifsc: formState.ifscCode.trim().toUpperCase(),
              }
            : c
        );
        persistCompanies(updatedCompanies);
      }
    }

    const nowIso = new Date().toISOString();
    const actorName = currentEmployee?.fullName || 'Finance Admin';
    const maskedAcc = formState.accountNumber.trim()
      ? maskAccount(formState.accountNumber.trim())
      : 'N/A';

    if (editingPaymentId) {
      const updated = payments.map((p) =>
        p.paymentId === editingPaymentId
          ? {
              ...p,
              vendorId: finalVendorId,
              parentCompanyName: finalCompanyName,
              service: formState.service,
              branchId: formState.branchId,
              billingMonth: formState.billingMonth,
              workerCount: Number(formState.workerCount) || 0,
              amount: Number(formState.amount),
              paymentDate: formState.paymentDate,
              paymentMethod: formState.paymentMethod,
              bankName: formState.bankName.trim(),
              accountHolderName:
                formState.accountHolderName.trim() || finalCompanyName,
              accountNumber: formState.accountNumber.trim(),
              maskedAccountNumber: maskedAcc,
              ifscCode: formState.ifscCode.trim().toUpperCase(),
              utr: formState.utr.trim(),
              status: formState.status,
              remarks: formState.remarks.trim(),
              processedBy: actorName,
              updatedAt: nowIso,
            }
          : p
      );
      persistPayments(updated);
      showToast(
        'success',
        `Updated payment ${editingPaymentId} for ${finalCompanyName}.`,
        'Third-Party Payment Updated'
      );
    } else {
      const nextNum = payments.length + 1;
      const newPayId = `TP-PAY-${String(nextNum).padStart(4, '0')}`;
      const newRecord: ThirdPartyPaymentRecord = {
        id: newPayId,
        paymentId: newPayId,
        vendorId: finalVendorId,
        parentCompanyName: finalCompanyName,
        service: formState.service,
        branchId: formState.branchId,
        billingMonth: formState.billingMonth,
        workerCount: Number(formState.workerCount) || 0,
        amount: Number(formState.amount),
        paymentDate: formState.paymentDate,
        paymentMethod: formState.paymentMethod,
        bankName: formState.bankName.trim(),
        accountHolderName:
          formState.accountHolderName.trim() || finalCompanyName,
        accountNumber: formState.accountNumber.trim(),
        maskedAccountNumber: maskedAcc,
        ifscCode: formState.ifscCode.trim().toUpperCase(),
        utr: formState.utr.trim(),
        status: formState.status,
        remarks: formState.remarks.trim(),
        processedBy: actorName,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      persistPayments([newRecord, ...payments]);
      showToast(
        'success',
        `Created payment ${newPayId} (${newRecord.status}) to ${finalCompanyName}.`,
        'Third-Party Payment Recorded'
      );
    }

    setShowAddEditModal(false);
    setEditingPaymentId(null);
  };

  // Open Confirm / Process Payment Modal (Section 13, 14, 15)
  const handleOpenConfirmModal = (record: ThirdPartyPaymentRecord) => {
    if (!canManagePayments) return;
    setConfirmPaymentRecord(record);
    setConfirmForm({
      status: record.status === 'Pending' ? 'Paid' : record.status,
      paymentDate:
        record.paymentDate || new Date().toISOString().split('T')[0],
      paymentMethod: record.paymentMethod || 'Bank Transfer',
      utr: record.utr || '',
      remarks: record.remarks || '',
    });
  };

  const handleConfirmPaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmPaymentRecord || !canManagePayments) return;

    if (
      confirmForm.status === 'Paid' &&
      confirmForm.paymentMethod === 'Bank Transfer' &&
      !confirmForm.utr.trim()
    ) {
      showToast(
        'error',
        'Please enter the real bank UTR / Transaction ID before marking this Bank Transfer payment as Paid.',
        'UTR / Transaction ID Required'
      );
      return;
    }

    if (confirmForm.status === 'Paid' && !confirmForm.paymentDate) {
      showToast(
        'error',
        'Please specify the Payment Date.',
        'Payment Date Required'
      );
      return;
    }

    const actorName = currentEmployee?.fullName || 'Sneha Kulkarni';
    const nowIso = new Date().toISOString();

    const updated = payments.map((p) =>
      p.paymentId === confirmPaymentRecord.paymentId
        ? {
            ...p,
            status: confirmForm.status,
            paymentDate: confirmForm.paymentDate,
            paymentMethod: confirmForm.paymentMethod,
            utr: confirmForm.utr.trim(),
            remarks: confirmForm.remarks.trim(),
            processedBy: actorName,
            updatedAt: nowIso,
          }
        : p
    );

    persistPayments(updated);
    showToast(
      'success',
      `Payment ${confirmPaymentRecord.paymentId} to ${confirmPaymentRecord.parentCompanyName} updated to ${confirmForm.status}.`,
      'Payment Status Updated'
    );
    setConfirmPaymentRecord(null);
  };

  // Section 21: Export Payment History to Excel
  const handleExportExcel = () => {
    const rowsToExport = filteredPayments.map((p) => ({
      'Payment ID': p.paymentId,
      'Payment Month': formatMonthDisplay(p.billingMonth),
      'Payment Date': p.paymentDate || '—',
      'Parent Company': p.parentCompanyName,
      Service: p.service,
      Branch: getBranchNameById(p.branchId),
      'Worker Count': p.workerCount,
      Amount: p.amount,
      'Payment Method': p.paymentMethod,
      'Bank Name': p.paymentMethod === 'Cash' ? 'N/A (Cash)' : p.bankName || '—',
      'Account Holder':
        p.paymentMethod === 'Cash' ? 'N/A (Cash)' : p.accountHolderName || '—',
      'Masked Account Number':
        p.paymentMethod === 'Cash' ? 'N/A' : p.maskedAccountNumber || '—',
      IFSC: p.paymentMethod === 'Cash' ? 'N/A' : p.ifscCode || '—',
      UTR: p.utr || '—',
      Status: p.status,
      'Processed By': p.processedBy || '—',
      Remarks: p.remarks || '',
    }));

    const worksheet = XLSX.utils.json_to_sheet(rowsToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Third-Party Payments');

    const monthLabelForFile =
      monthFilter === 'all'
        ? 'All_Months'
        : formatMonthDisplay(monthFilter).replace(/\s+/g, '_');

    const fileName = `Third_Party_Payment_History_${monthLabelForFile}.xlsx`;
    XLSX.writeFile(workbook, fileName);
    showToast(
      'success',
      `Exported ${rowsToExport.length} third-party payment record(s) to ${fileName}.`,
      'Excel Downloaded'
    );
  };

  // Block Employee role from seeing third-party vendor bank/payment data (Section 22)
  if (isEmployee) {
    return (
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-amber-500 mx-auto" />
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          Restricted Access — Third-Party Vendor Payments
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Employee accounts do not have access to third-party parent company bank details or vendor disbursement records.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
              PARENT COMPANY DISBURSEMENT
            </span>
            {isReadOnlyRole && (
              <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                Read-Only View
              </span>
            )}
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            Third-Party Payments (Outsourced Parent Companies)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Monthly payments for Security, Housekeeping, Drivers, Maintenance &amp; outsourced services are disbursed directly to the Parent Company bank account
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            Export Payment History
          </button>

          {canManagePayments && (
            <button
              type="button"
              onClick={handleOpenAddModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs shadow-xs transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              + Add Manual Payment
            </button>
          )}
        </div>
      </div>

      {/* 4 Small Summary Cards (Section 4) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
            <span>Pending Payments</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400">
            ₹{summaryStats.pendingAmount.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {summaryStats.pendingCount} pending invoice{summaryStats.pendingCount === 1 ? '' : 's'}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
            <span>Processing</span>
            <CreditCard className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-blue-600 dark:text-blue-400">
            ₹{summaryStats.processingAmount.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {summaryStats.processingCount} in bank queue
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
            <span>
              Paid This Month (
              {monthFilter === 'all' ? 'Nov 2026' : formatMonthDisplay(monthFilter)})
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold font-mono text-emerald-600 dark:text-emerald-400">
            ₹{summaryStats.paidMonthAmount.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {summaryStats.paidMonthCount} settled this cycle
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
            <span>Total Paid</span>
            <Wallet className="w-4 h-4 text-slate-600 dark:text-slate-300" />
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
            ₹{summaryStats.totalPaidAmount.toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {summaryStats.totalPaidCount} total disbursed record{summaryStats.totalPaidCount === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {/* Filters Bar (Section 5: Month | Branch | Parent Company | Service | Payment Status | Payment Method) */}
      <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
              Month
            </label>
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium"
            >
              <option value="all">All Months</option>
              {AVAILABLE_MONTHS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
              Branch
            </label>
            <select
              value={branchFilter}
              onChange={(e) => setBranchFilter(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium"
            >
              <option value="all">All Branches</option>
              {allowedBranches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
              Parent Company
            </label>
            <select
              value={companyFilter}
              onChange={(e) => setCompanyFilter(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium"
            >
              <option value="all">All Parent Companies</option>
              {parentCompanies.map((c) => (
                <option key={c.vendorId} value={c.vendorId}>
                  {c.companyName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
              Service
            </label>
            <select
              value={serviceFilter}
              onChange={(e) => setServiceFilter(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium"
            >
              <option value="all">All Services</option>
              {SERVICE_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
              Payment Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium"
            >
              <option value="all">All Statuses</option>
              {PAYMENT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-semibold uppercase text-slate-400 mb-1">
              Payment Method
            </label>
            <select
              value={methodFilter}
              onChange={(e) => setMethodFilter(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-medium"
            >
              <option value="all">All Methods</option>
              {PAYMENT_METHODS.map((pm) => (
                <option key={pm} value={pm}>
                  {pm}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Third-Party Payment History Table (Section 16) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="text-xs font-bold text-slate-900 dark:text-white">
            Third-Party Payment History ({filteredPayments.length})
          </div>
          <div className="text-[11px] text-slate-500">
            Beneficiary: Parent Company Bank Account (Masked as XXXXXX1234)
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400">
                <th className="p-3 font-semibold">Payment ID</th>
                <th className="p-3 font-semibold">Month</th>
                <th className="p-3 font-semibold">Parent Company</th>
                <th className="p-3 font-semibold">Service</th>
                <th className="p-3 font-semibold">Branch</th>
                <th className="p-3 font-semibold text-right">Workers</th>
                <th className="p-3 font-semibold text-right">Amount</th>
                <th className="p-3 font-semibold">Payment Date</th>
                <th className="p-3 font-semibold">Payment Method</th>
                <th className="p-3 font-semibold">UTR / Transaction ID</th>
                <th className="p-3 font-semibold">Status</th>
                <th className="p-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredPayments.length === 0 ? (
                <tr>
                  <td colSpan={12} className="p-8 text-center text-slate-400">
                    No third-party payment records match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredPayments.map((row) => (
                  <tr
                    key={row.paymentId}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <td className="p-3 font-mono font-bold text-slate-900 dark:text-white">
                      {row.paymentId}
                    </td>
                    <td className="p-3 text-slate-700 dark:text-slate-300">
                      {formatMonthDisplay(row.billingMonth)}
                    </td>
                    <td className="p-3">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {row.parentCompanyName}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {row.paymentMethod === 'Cash'
                          ? 'Cash Disbursement'
                          : `${row.bankName} · ${row.maskedAccountNumber} · ${row.ifscCode}`}
                      </div>
                    </td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium text-[11px]">
                        {row.service}
                      </span>
                    </td>
                    <td className="p-3 font-medium text-slate-800 dark:text-slate-200">
                      {getBranchNameById(row.branchId)}
                    </td>
                    <td className="p-3 text-right font-mono font-semibold text-slate-800 dark:text-slate-200">
                      {row.workerCount}
                    </td>
                    <td className="p-3 text-right font-mono font-bold text-slate-900 dark:text-white">
                      ₹{row.amount.toLocaleString('en-IN')}
                    </td>
                    <td className="p-3 font-mono text-slate-600 dark:text-slate-300">
                      {row.paymentDate || '—'}
                    </td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                        {row.paymentMethod}
                      </span>
                    </td>
                    <td className="p-3 font-mono text-slate-700 dark:text-slate-300">
                      {row.utr || '—'}
                    </td>
                    <td className="p-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                          row.status === 'Paid'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                            : row.status === 'Processing'
                            ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                            : row.status === 'Cancelled'
                            ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                            : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                        }`}
                      >
                        {row.status}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewPaymentRecord(row)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-xs"
                          title="View Payment Details"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View
                        </button>

                        {canManagePayments &&
                          row.status !== 'Paid' &&
                          row.status !== 'Cancelled' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleOpenEditModal(row)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-xs"
                                title="Edit Payment"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenConfirmModal(row)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs"
                                title="Confirm / Process Payment"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Pay
                              </button>
                            </>
                          )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ==========================================================================
          MODAL 1: ADD / EDIT MANUAL THIRD-PARTY PAYMENT (Sections 6–12)
         ========================================================================== */}
      {showAddEditModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl max-h-[92vh] shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {editingPaymentId
                    ? `Edit Third-Party Payment (${editingPaymentId})`
                    : 'Add Third-Party Payment'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Payment is made to the Parent / Vendor Company bank account — never to an individual third-party worker
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddEditModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveManualPayment}
              className="p-5 overflow-y-auto space-y-4 text-xs"
            >
              {/* Parent Company & Service */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Parent Company *
                  </label>
                  <select
                    value={
                      isCreatingNewCompany ? '__NEW__' : formState.vendorId
                    }
                    onChange={(e) => handleSelectVendorInForm(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {parentCompanies.map((c) => (
                      <option key={c.vendorId} value={c.vendorId}>
                        {c.companyName}
                      </option>
                    ))}
                    <option value="__NEW__">+ Add New Parent Company...</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Service *
                  </label>
                  <select
                    value={formState.service}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        service: e.target.value as ServiceType,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {SERVICE_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {isCreatingNewCompany && (
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    New Parent Company Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.newCompanyName}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        newCompanyName: e.target.value,
                        accountHolderName:
                          prev.accountHolderName || e.target.value,
                      }))
                    }
                    placeholder="e.g. Odisha Facility & Security Services Pvt. Ltd."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  />
                </div>
              )}

              {/* Branch & Payment Month */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Branch * (Canonical Branch Master)
                  </label>
                  <select
                    value={formState.branchId}
                    onChange={(e) => handleSelectBranchInForm(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {allowedBranches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Payment Month *
                  </label>
                  <select
                    value={formState.billingMonth}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        billingMonth: e.target.value,
                      }))
                    }
                    required
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {AVAILABLE_MONTHS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Number of Workers & Payment Amount */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Number of Workers
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={formState.workerCount}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        workerCount: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Payment Amount (₹) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={formState.amount || ''}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        amount: Number(e.target.value),
                      }))
                    }
                    placeholder="e.g. 150000"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono font-bold"
                  />
                </div>
              </div>

              {/* Payment Date & Payment Method */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Payment Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={formState.paymentDate}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        paymentDate: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Payment Method *
                  </label>
                  <select
                    value={formState.paymentMethod}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        paymentMethod: e.target
                          .value as ThirdPartyPaymentMethod,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {PAYMENT_METHODS.map((pm) => (
                      <option key={pm} value={pm}>
                        {pm}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Parent Company Bank Details Block (Sections 10, 11, 12) */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      Parent Company Bank Account Details
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Auto-populated from Parent Company record. Always saved against the Parent Company — never an individual worker.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleSaveCompanyBankDetails}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 font-semibold text-xs transition-colors"
                  >
                    <Save className="w-3.5 h-3.5" />
                    Save Company Bank Details
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Bank Name {formState.paymentMethod === 'Bank Transfer' ? '*' : ''}
                    </label>
                    <input
                      type="text"
                      required={formState.paymentMethod === 'Bank Transfer'}
                      value={formState.bankName}
                      onChange={(e) =>
                        setFormState((prev) => ({
                          ...prev,
                          bankName: e.target.value,
                        }))
                      }
                      placeholder="e.g. State Bank of India"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Account Holder Name{' '}
                      {formState.paymentMethod === 'Bank Transfer' ? '*' : ''}
                    </label>
                    <input
                      type="text"
                      required={formState.paymentMethod === 'Bank Transfer'}
                      value={formState.accountHolderName}
                      onChange={(e) =>
                        setFormState((prev) => ({
                          ...prev,
                          accountHolderName: e.target.value,
                        }))
                      }
                      placeholder="e.g. ABC Security Services Pvt. Ltd."
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Account Number{' '}
                      {formState.paymentMethod === 'Bank Transfer' ? '*' : ''}
                    </label>
                    <input
                      type="text"
                      required={formState.paymentMethod === 'Bank Transfer'}
                      value={formState.accountNumber}
                      onChange={(e) =>
                        setFormState((prev) => ({
                          ...prev,
                          accountNumber: e.target.value,
                        }))
                      }
                      placeholder="e.g. 3098741234"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      IFSC {formState.paymentMethod === 'Bank Transfer' ? '*' : ''}
                    </label>
                    <input
                      type="text"
                      required={formState.paymentMethod === 'Bank Transfer'}
                      value={formState.ifscCode}
                      onChange={(e) =>
                        setFormState((prev) => ({
                          ...prev,
                          ifscCode: e.target.value.toUpperCase(),
                        }))
                      }
                      placeholder="e.g. SBIN0001234"
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono uppercase"
                    />
                  </div>
                </div>
              </div>

              {/* Payment Status & UTR / Transaction ID */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Payment Status
                  </label>
                  <select
                    value={formState.status}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        status: e.target.value as ThirdPartyPaymentStatus,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {PAYMENT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    UTR / Transaction ID{' '}
                    {formState.status === 'Paid' &&
                    formState.paymentMethod === 'Bank Transfer'
                      ? '*'
                      : ''}
                  </label>
                  <input
                    type="text"
                    required={
                      formState.status === 'Paid' &&
                      formState.paymentMethod === 'Bank Transfer'
                    }
                    value={formState.utr}
                    onChange={(e) =>
                      setFormState((prev) => ({
                        ...prev,
                        utr: e.target.value,
                      }))
                    }
                    placeholder="e.g. SBIN202611301234567"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              {/* Remarks */}
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Remarks
                </label>
                <input
                  type="text"
                  value={formState.remarks}
                  onChange={(e) =>
                    setFormState((prev) => ({
                      ...prev,
                      remarks: e.target.value,
                    }))
                  }
                  placeholder="e.g. Monthly Security Payment"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddEditModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-xs"
                >
                  {editingPaymentId ? 'Save Changes' : 'Save Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==========================================================================
          MODAL 2: PAYMENT CONFIRMATION (Sections 13, 14, 15)
         ========================================================================== */}
      {confirmPaymentRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Confirm Third-Party Payment
                </h3>
                <p className="text-[11px] text-slate-500 font-mono">
                  {confirmPaymentRecord.paymentId} ·{' '}
                  {formatMonthDisplay(confirmPaymentRecord.billingMonth)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmPaymentRecord(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleConfirmPaymentSubmit}
              className="p-5 space-y-4 text-xs"
            >
              {/* Section 13 Beneficiary Card */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5">
                <div className="text-[10px] font-mono uppercase tracking-wider font-bold text-emerald-600 dark:text-emerald-400">
                  PAYMENT TO
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {confirmPaymentRecord.parentCompanyName}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 font-mono space-y-0.5 pt-1">
                  <div>Bank: {confirmPaymentRecord.bankName || '—'}</div>
                  <div>
                    Account: {confirmPaymentRecord.maskedAccountNumber || '—'}
                  </div>
                  <div>IFSC: {confirmPaymentRecord.ifscCode || '—'}</div>
                  <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 pt-1">
                    Amount: ₹{confirmPaymentRecord.amount.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Update Status *
                  </label>
                  <select
                    value={confirmForm.status}
                    onChange={(e) =>
                      setConfirmForm((prev) => ({
                        ...prev,
                        status: e.target.value as ThirdPartyPaymentStatus,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    {PAYMENT_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Payment Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={confirmForm.paymentDate}
                    onChange={(e) =>
                      setConfirmForm((prev) => ({
                        ...prev,
                        paymentDate: e.target.value,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Payment Method *
                </label>
                <select
                  value={confirmForm.paymentMethod}
                  onChange={(e) =>
                    setConfirmForm((prev) => ({
                      ...prev,
                      paymentMethod: e.target.value as ThirdPartyPaymentMethod,
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm} value={pm}>
                      {pm}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  UTR / Transaction ID{' '}
                  {confirmForm.status === 'Paid' &&
                  confirmForm.paymentMethod === 'Bank Transfer'
                    ? '*'
                    : ''}
                </label>
                <input
                  type="text"
                  required={
                    confirmForm.status === 'Paid' &&
                    confirmForm.paymentMethod === 'Bank Transfer'
                  }
                  value={confirmForm.utr}
                  onChange={(e) =>
                    setConfirmForm((prev) => ({ ...prev, utr: e.target.value }))
                  }
                  placeholder="Enter bank UTR (e.g. SBIN202611301234567)"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Remarks
                </label>
                <input
                  type="text"
                  value={confirmForm.remarks}
                  onChange={(e) =>
                    setConfirmForm((prev) => ({
                      ...prev,
                      remarks: e.target.value,
                    }))
                  }
                  placeholder="e.g. Monthly Security Payment"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setConfirmPaymentRecord(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-xs"
                >
                  Confirm Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==========================================================================
          MODAL 3: PAYMENT DETAILS VIEW (Section 17)
         ========================================================================== */}
      {viewPaymentRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-emerald-600">
                  THIRD-PARTY PAYMENT VOUCHER
                </span>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Payment Details — {viewPaymentRecord.paymentId}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewPaymentRecord(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-y-2.5 gap-x-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800">
                <div>
                  <span className="text-slate-400 block">Payment ID</span>
                  <strong className="font-mono text-slate-900 dark:text-white">
                    {viewPaymentRecord.paymentId}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Status</span>
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    {viewPaymentRecord.status}
                  </strong>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400 block">Parent Company</span>
                  <strong className="text-slate-900 dark:text-white text-sm">
                    {viewPaymentRecord.parentCompanyName}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Service</span>
                  <strong className="text-slate-800 dark:text-slate-200">
                    {viewPaymentRecord.service}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Branch</span>
                  <strong className="text-slate-800 dark:text-slate-200">
                    {getBranchNameById(viewPaymentRecord.branchId)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Billing Month</span>
                  <strong className="text-slate-800 dark:text-slate-200">
                    {formatMonthDisplay(viewPaymentRecord.billingMonth)}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Workers</span>
                  <strong className="font-mono text-slate-800 dark:text-slate-200">
                    {viewPaymentRecord.workerCount}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Amount</span>
                  <strong className="font-mono text-sm text-emerald-600 dark:text-emerald-400">
                    ₹{viewPaymentRecord.amount.toLocaleString('en-IN')}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Payment Date</span>
                  <strong className="font-mono text-slate-800 dark:text-slate-200">
                    {viewPaymentRecord.paymentDate || '—'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Payment Method</span>
                  <strong className="text-slate-800 dark:text-slate-200">
                    {viewPaymentRecord.paymentMethod}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Bank</span>
                  <strong className="text-slate-800 dark:text-slate-200">
                    {viewPaymentRecord.bankName || '—'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Account</span>
                  <strong className="font-mono text-slate-800 dark:text-slate-200">
                    {viewPaymentRecord.maskedAccountNumber || '—'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block">IFSC</span>
                  <strong className="font-mono text-slate-800 dark:text-slate-200">
                    {viewPaymentRecord.ifscCode || '—'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block">UTR</span>
                  <strong className="font-mono text-slate-800 dark:text-slate-200">
                    {viewPaymentRecord.utr || '—'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 block">Processed By</span>
                  <strong className="text-slate-800 dark:text-slate-200">
                    {viewPaymentRecord.processedBy || '—'}
                  </strong>
                </div>
                <div className="col-span-2">
                  <span className="text-slate-400 block">Remarks</span>
                  <span className="text-slate-700 dark:text-slate-300">
                    {viewPaymentRecord.remarks || '—'}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-end pt-2">
                <button
                  type="button"
                  onClick={() => setViewPaymentRecord(null)}
                  className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white font-semibold"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
