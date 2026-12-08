import * as XLSX from 'xlsx';
import {
  HousekeepingChecklistRecord,
  SecurityIncidentRecord,
  ThirdPartyAssetAllocation,
  ThirdPartyAttendanceRecord,
  ThirdPartyAuditLogEntry,
  ThirdPartyServiceCategory,
  ThirdPartyVendor,
  ThirdPartyWorker,
  ThirdPartyWorkerExitRecord,
  VendorComplianceDocument,
  VendorContract,
  VendorInvoice,
  VendorPaymentRecord,
  VendorPerformanceRecord,
} from '../types/thirdPartyWorkforce';
import { getBranchNameById } from './branchMaster';

export const maskBankAccountNumber = (accountNumber: string): string => {
  const clean = (accountNumber || '').replace(/\s+/g, '');
  if (clean.length <= 4) return clean;
  return `${'X'.repeat(Math.max(4, clean.length - 4))}${clean.slice(-4)}`;
};

export interface ContractExpiryEvaluation {
  level: 'Expired' | 'Expiring in 15 Days' | 'Expiring in 30 Days' | 'Active';
  daysRemaining: number;
  badgeClass: string;
}

export const evaluateContractExpiry = (contractEndDate: string): ContractExpiryEvaluation => {
  if (!contractEndDate) {
    return {
      level: 'Active',
      daysRemaining: 999,
      badgeClass: 'bg-emerald-950/70 text-emerald-300 border-emerald-800/70',
    };
  }
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const end = new Date(contractEndDate);
  end.setHours(0, 0, 0, 0);
  const diffDays = Math.ceil((end.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return {
      level: 'Expired',
      daysRemaining: diffDays,
      badgeClass: 'bg-rose-950/80 text-rose-300 border-rose-800',
    };
  }
  if (diffDays <= 15) {
    return {
      level: 'Expiring in 15 Days',
      daysRemaining: diffDays,
      badgeClass: 'bg-rose-950/70 text-rose-300 border-rose-700/80',
    };
  }
  if (diffDays <= 30) {
    return {
      level: 'Expiring in 30 Days',
      daysRemaining: diffDays,
      badgeClass: 'bg-amber-950/70 text-amber-300 border-amber-700/80',
    };
  }
  return {
    level: 'Active',
    daysRemaining: diffDays,
    badgeClass: 'bg-emerald-950/70 text-emerald-300 border-emerald-800/70',
  };
};

export const calculateContractInvoiceBaseAmount = (
  contract: VendorContract,
  params: {
    activeWorkersCount: number;
    verifiedAttendanceDays: number;
    verifiedShiftsCount: number;
    customBaseAmount?: number;
  }
): number => {
  switch (contract.billingModel) {
    case 'Fixed Monthly Contract':
      return contract.fixedMonthlyAmount || contract.contractAmount || 0;
    case 'Per Worker':
      return (contract.perWorkerRate || 0) * Math.max(1, params.activeWorkersCount);
    case 'Per Shift':
      return (contract.perShiftRate || 0) * Math.max(1, params.verifiedShiftsCount);
    case 'Per Day (Attendance-Based)':
      return (contract.perDayRate || 0) * Math.max(1, params.verifiedAttendanceDays);
    case 'Custom':
    default:
      return params.customBaseAmount ?? contract.contractAmount ?? 0;
  }
};

export const INITIAL_THIRD_PARTY_CATEGORIES: ThirdPartyServiceCategory[] = [
  {
    categoryId: 'CAT-HK',
    name: 'Housekeeping',
    code: 'HK',
    description: 'Facility cleaning, sanitization, pantry & washroom upkeep across ZKC branches',
    isDefault: true,
    status: 'Active',
    createdAt: '2025-01-01',
  },
  {
    categoryId: 'CAT-SEC',
    name: 'Security',
    code: 'SEC',
    description: 'Gate security, visitor management, NABL lab entry patrol & CCTV surveillance',
    isDefault: true,
    status: 'Active',
    createdAt: '2025-01-01',
  },
  {
    categoryId: 'CAT-DRV',
    name: 'Driver',
    code: 'DRV',
    description: 'Outsourced fleet drivers for field testing vehicles & executive transport',
    isDefault: true,
    status: 'Active',
    createdAt: '2025-01-01',
  },
  {
    categoryId: 'CAT-MNT',
    name: 'Maintenance',
    code: 'MNT',
    description: 'Building electrical, plumbing, HVAC & generator maintenance support',
    isDefault: true,
    status: 'Active',
    createdAt: '2025-01-01',
  },
  {
    categoryId: 'CAT-TEC',
    name: 'Technician',
    code: 'TEC',
    description: 'Auxiliary contract technicians and rigging/yard helpers',
    isDefault: true,
    status: 'Active',
    createdAt: '2025-01-01',
  },
  {
    categoryId: 'CAT-GRD',
    name: 'Gardener',
    code: 'GRD',
    description: 'Campus landscaping, green belt & outdoor grounds maintenance',
    isDefault: true,
    status: 'Active',
    createdAt: '2025-01-01',
  },
  {
    categoryId: 'CAT-FAC',
    name: 'Facility Management',
    code: 'FAC',
    description: 'Integrated facility management & multi-utility operations',
    isDefault: true,
    status: 'Active',
    createdAt: '2025-01-01',
  },
  {
    categoryId: 'CAT-OTH',
    name: 'Other',
    code: 'OTH',
    description: 'Other specialized outsourced workforce & contract services',
    isDefault: true,
    status: 'Active',
    createdAt: '2025-01-01',
  },
];

// Dynamically compute dates relative to today so contract expiry alerts work reliably
const getRelativeDateStr = (offsetDays: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().split('T')[0];
};

const currentMonthStr = new Date().toISOString().slice(0, 7);

export const INITIAL_THIRD_PARTY_VENDORS: ThirdPartyVendor[] = [
  {
    vendorId: 'VND-001',
    vendorCode: 'ZKC-VND-SEC01',
    companyName: 'ABC Security Services Pvt. Ltd.',
    serviceCategoryIds: ['CAT-SEC'],
    primaryServiceCategory: 'Security',
    contactPerson: 'Col. R. K. Mohanty (Retd.)',
    phone: '9437011223',
    email: 'billing@abcsecurityodisha.in',
    address: 'Plot 42, Sahid Nagar Commercial Complex, Bhubaneswar, Odisha - 751007',
    gstin: '21AABCA8821K1Z5',
    pan: 'AABCA8821K',
    bankName: 'State Bank of India',
    accountHolderName: 'ABC Security Services Pvt. Ltd.',
    accountNumber: '30987451236',
    ifsc: 'SBIN0003341',
    paymentTerms: 'Net 10 Days from Invoice Verification',
    contractStartDate: '2025-01-01',
    contractEndDate: getRelativeDateStr(180),
    status: 'Active',
    remarks: 'PSARA Licensed Security Agency for ZKC Bapujinagar HQ, CSD & Cuttack',
    createdAt: '2025-01-01',
  },
  {
    vendorId: 'VND-002',
    vendorCode: 'ZKC-VND-HK01',
    companyName: 'SparkleClean Facility & Housekeeping Pvt. Ltd.',
    serviceCategoryIds: ['CAT-HK', 'CAT-FAC', 'CAT-GRD'],
    primaryServiceCategory: 'Housekeeping',
    contactPerson: 'Smt. Ananya Patnaik',
    phone: '9861044512',
    email: 'accounts@sparklecleanfacility.com',
    address: '2nd Floor, Janpath Arcade, Bapuji Nagar, Bhubaneswar, Odisha - 751009',
    gstin: '21AADCS4910M1Z9',
    pan: 'AADCS4910M',
    bankName: 'HDFC Bank',
    accountHolderName: 'SparkleClean Facility & Housekeeping Pvt. Ltd.',
    accountNumber: '50200074125896',
    ifsc: 'HDFC0001204',
    paymentTerms: 'Monthly by 7th of Next Month',
    contractStartDate: '2025-01-01',
    contractEndDate: getRelativeDateStr(12), // Expiring in 12 days to trigger 15-day alert
    status: 'Active',
    remarks: 'ISO 9001 Housekeeping & Sanitization Partner across ZKC Branches',
    createdAt: '2025-01-01',
  },
  {
    vendorId: 'VND-003',
    vendorCode: 'ZKC-VND-MNT01',
    companyName: 'Kalinga Technical & Fleet Manpower LLP',
    serviceCategoryIds: ['CAT-DRV', 'CAT-MNT', 'CAT-TEC'],
    primaryServiceCategory: 'Maintenance',
    contactPerson: 'Debashish Nayak',
    phone: '9937099110',
    email: 'ops@kalingamanpower.co.in',
    address: 'Link Road Industrial Estate, Cuttack, Odisha - 753012',
    gstin: '21AAEFK7712P1Z2',
    pan: 'AAEFK7712P',
    bankName: 'ICICI Bank',
    accountHolderName: 'Kalinga Technical & Fleet Manpower LLP',
    accountNumber: '006105009841',
    ifsc: 'ICIC0000061',
    paymentTerms: 'Net 15 Days',
    contractStartDate: '2024-06-01',
    contractEndDate: getRelativeDateStr(24), // Expiring in 24 days to trigger 30-day alert
    status: 'Active',
    remarks: 'Drivers, Yard Technicians & Electrical Facility Maintenance',
    createdAt: '2024-06-01',
  },
];

export const INITIAL_THIRD_PARTY_WORKERS: ThirdPartyWorker[] = [
  // 10 Security Workers under ABC Security Services Pvt. Ltd. deployed at BBSR01 (LC BAPUJINAGER)
  {
    workerId: '3PW-0001',
    workerCode: 'ABC-SEC-101',
    workerName: 'Bikram Keshari Swain',
    photo: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120&auto=format&fit=crop&q=80',
    gender: 'Male',
    dateOfBirth: '1986-04-12',
    phone: '9437100101',
    emergencyContact: '9437100901',
    vendorId: 'VND-001',
    serviceCategoryId: 'CAT-SEC',
    serviceCategoryName: 'Security',
    branchId: 'BBSR01',
    workLocation: 'Lightcircle Bapuji Nagar',
    postLocation: 'Gate 1 - Main Corporate Entry',
    designation: 'Security Supervisor',
    joiningDate: '2025-01-01',
    contractStartDate: '2025-01-01',
    contractEndDate: getRelativeDateStr(180),
    status: 'Active',
    shiftId: 'SH-GEN',
    shiftName: 'Morning Shift (06:00 AM - 02:00 PM)',
    employmentType: 'Third Party / Contract',
    employerType: 'External Vendor',
    payrollChannel: 'Vendor Billing',
    paymentTarget: 'Vendor Company',
    remarks: 'Ex-Serviceman Shift In-Charge at Main Gate 1',
    createdAt: '2025-01-01',
  },
  {
    workerId: '3PW-0002',
    workerCode: 'ABC-SEC-102',
    workerName: 'Suresh Chandra Behera',
    photo: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=120&auto=format&fit=crop&q=80',
    gender: 'Male',
    dateOfBirth: '1991-08-19',
    phone: '9437100102',
    emergencyContact: '9437100902',
    vendorId: 'VND-001',
    serviceCategoryId: 'CAT-SEC',
    serviceCategoryName: 'Security',
    branchId: 'BBSR01',
    workLocation: 'Lightcircle Bapuji Nagar',
    postLocation: 'Main Reception & Visitor Desk',
    designation: 'Security Guard',
    joiningDate: '2025-01-01',
    contractStartDate: '2025-01-01',
    contractEndDate: getRelativeDateStr(180),
    status: 'Active',
    shiftId: 'SH-GEN',
    shiftName: 'General Shift (09:00 AM - 06:00 PM)',
    employmentType: 'Third Party / Contract',
    employerType: 'External Vendor',
    payrollChannel: 'Vendor Billing',
    paymentTarget: 'Vendor Company',
    createdAt: '2025-01-01',
  },
  {
    workerId: '3PW-0003',
    workerCode: 'ABC-SEC-103',
    workerName: 'Manoj Kumar Sahoo',
    photo: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=120&auto=format&fit=crop&q=80',
    gender: 'Male',
    dateOfBirth: '1993-02-15',
    phone: '9437100103',
    emergencyContact: '9437100903',
    vendorId: 'VND-001',
    serviceCategoryId: 'CAT-SEC',
    serviceCategoryName: 'Security',
    branchId: 'BBSR01',
    workLocation: 'Lightcircle Bapuji Nagar',
    postLocation: 'NABL High-Voltage Lab Entry',
    designation: 'Security Guard',
    joiningDate: '2025-01-01',
    contractStartDate: '2025-01-01',
    contractEndDate: getRelativeDateStr(180),
    status: 'Active',
    shiftId: 'SH-MOR',
    shiftName: 'Morning Shift (06:00 AM - 02:00 PM)',
    employmentType: 'Third Party / Contract',
    employerType: 'External Vendor',
    payrollChannel: 'Vendor Billing',
    paymentTarget: 'Vendor Company',
    createdAt: '2025-01-01',
  },
  {
    workerId: '3PW-0004',
    workerCode: 'ABC-SEC-104',
    workerName: 'Prakash Rout',
    photo: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=120&auto=format&fit=crop&q=80',
    gender: 'Male',
    dateOfBirth: '1989-11-05',
    phone: '9437100104',
    emergencyContact: '9437100904',
    vendorId: 'VND-001',
    serviceCategoryId: 'CAT-SEC',
    serviceCategoryName: 'Security',
    branchId: 'BBSR01',
    workLocation: 'Lightcircle Bapuji Nagar',
    postLocation: 'Gate 2 - Transformer Yard & Loading Bay',
    designation: 'Security Guard',
    joiningDate: '2025-01-01',
    contractStartDate: '2025-01-01',
    contractEndDate: getRelativeDateStr(180),
    status: 'Active',
    shiftId: 'SH-EVE',
    shiftName: 'Evening Shift (02:00 PM - 10:00 PM)',
    employmentType: 'Third Party / Contract',
    employerType: 'External Vendor',
    payrollChannel: 'Vendor Billing',
    paymentTarget: 'Vendor Company',
    createdAt: '2025-01-01',
  },
  {
    workerId: '3PW-0005',
    workerCode: 'ABC-SEC-105',
    workerName: 'Gopal Krushna Das',
    photo: 'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=120&auto=format&fit=crop&q=80',
    gender: 'Male',
    dateOfBirth: '1990-07-23',
    phone: '9437100105',
    emergencyContact: '9437100905',
    vendorId: 'VND-001',
    serviceCategoryId: 'CAT-SEC',
    serviceCategoryName: 'Security',
    branchId: 'BBSR01',
    workLocation: 'Lightcircle Bapuji Nagar',
    postLocation: 'Warehouse & Calibration Store',
    designation: 'Security Guard',
    joiningDate: '2025-01-01',
    contractStartDate: '2025-01-01',
    contractEndDate: getRelativeDateStr(180),
    status: 'Active',
    shiftId: 'SH-NGT',
    shiftName: 'Night Shift (10:00 PM - 06:00 AM)',
    employmentType: 'Third Party / Contract',
    employerType: 'External Vendor',
    payrollChannel: 'Vendor Billing',
    paymentTarget: 'Vendor Company',
    createdAt: '2025-01-01',
  },
  {
    workerId: '3PW-0006',
    workerCode: 'ABC-SEC-106',
    workerName: 'Niranjan Mallick',
    photo: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=120&auto=format&fit=crop&q=80',
    gender: 'Male',
    dateOfBirth: '1992-03-30',
    phone: '9437100106',
    emergencyContact: '9437100906',
    vendorId: 'VND-001',
    serviceCategoryId: 'CAT-SEC',
    serviceCategoryName: 'Security',
    branchId: 'BBSR01',
    workLocation: 'Lightcircle Bapuji Nagar',
    postLocation: 'Gate 1 - Night Patrol',
    designation: 'Security Guard',
    joiningDate: '2025-01-01',
    contractStartDate: '2025-01-01',
    contractEndDate: getRelativeDateStr(180),
    status: 'Active',
    shiftId: 'SH-NGT',
    shiftName: 'Night Shift (10:00 PM - 06:00 AM)',
    employmentType: 'Third Party / Contract',
    employerType: 'External Vendor',
    payrollChannel: 'Vendor Billing',
    paymentTarget: 'Vendor Company',
    createdAt: '2025-01-01',
  },
  {
    workerId: '3PW-0007',
    workerCode: 'ABC-SEC-107',
    workerName: 'Santosh Kumar Nayak',
    photo: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80',
    gender: 'Male',
    dateOfBirth: '1988-09-14',
    phone: '9437100107',
    emergencyContact: '9437100907',
    vendorId: 'VND-001',
    serviceCategoryId: 'CAT-SEC',
    serviceCategoryName: 'Security',
    branchId: 'BBSR01',
    workLocation: 'Lightcircle Bapuji Nagar',
    postLocation: 'CCTV Control Room',
    designation: 'Security Officer',
    joiningDate: '2025-01-01',
    contractStartDate: '2025-01-01',
    contractEndDate: getRelativeDateStr(180),
    status: 'Active',
    shiftId: 'SH-GEN',
    shiftName: 'General Shift (09:00 AM - 06:00 PM)',
    employmentType: 'Third Party / Contract',
    employerType: 'External Vendor',
    payrollChannel: 'Vendor Billing',
    paymentTarget: 'Vendor Company',
    createdAt: '2025-01-01',
  },
  {
    workerId: '3PW-0008',
    workerCode: 'ABC-SEC-108',
    workerName: 'Ranjan Kumar Sethi',
    photo: 'https://images.unsplash.com/photo-1522075469751-3a6694fb2f61?w=120&auto=format&fit=crop&q=80',
    gender: 'Male',
    dateOfBirth: '1994-05-18',
    phone: '9437100108',
    emergencyContact: '9437100908',
    vendorId: 'VND-001',
    serviceCategoryId: 'CAT-SEC',
    serviceCategoryName: 'Security',
    branchId: 'BBSR01',
    workLocation: 'Lightcircle Bapuji Nagar',
    postLocation: 'Basement Parking & Fleet Bay',
    designation: 'Security Guard',
    joiningDate: '2025-01-01',
    contractStartDate: '2025-01-01',
    contractEndDate: getRelativeDateStr(180),
    status: 'Active',
    shiftId: 'SH-MOR',
    shiftName: 'Morning Shift (06:00 AM - 02:00 PM)',
    employmentType: 'Third Party / Contract',
    employerType: 'External Vendor',
    payrollChannel: 'Vendor Billing',
    paymentTarget: 'Vendor Company',
    createdAt: '2025-01-01',
  },
  {
    workerId: '3PW-0009',
    workerCode: 'ABC-SEC-109',
    workerName: 'Dillip Kumar Jena',
    photo: 'https://images.unsplash.com/photo-1501196354995-cbb51c65aaea?w=120&auto=format&fit=crop&q=80',
    gender: 'Male',
    dateOfBirth: '1991-12-09',
    phone: '9437100109',
    emergencyContact: '9437100909',
    vendorId: 'VND-001',
    serviceCategoryId: 'CAT-SEC',
    serviceCategoryName: 'Security',
    branchId: 'BBSR01',
    workLocation: 'Lightcircle Bapuji Nagar',
    postLocation: 'Executive Block & Server Room Floor',
    designation: 'Security Guard',
    joiningDate: '2025-01-01',
    contractStartDate: '2025-01-01',
    contractEndDate: getRelativeDateStr(180),
    status: 'Active',
    shiftId: 'SH-EVE',
    shiftName: 'Evening Shift (02:00 PM - 10:00 PM)',
    employmentType: 'Third Party / Contract',
    employerType: 'External Vendor',
    payrollChannel: 'Vendor Billing',
    paymentTarget: 'Vendor Company',
    createdAt: '2025-01-01',
  },
  {
    workerId: '3PW-0010',
    workerCode: 'ABC-SEC-110',
    workerName: 'Ashok Kumar Parida',
    photo: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=120&auto=format&fit=crop&q=80',
    gender: 'Male',
    dateOfBirth: '1987-06-25',
    phone: '9437100110',
    emergencyContact: '9437100910',
    vendorId: 'VND-001',
    serviceCategoryId: 'CAT-SEC',
    serviceCategoryName: 'Security',
    branchId: 'BBSR01',
    workLocation: 'Lightcircle Bapuji Nagar',
    postLocation: 'Perimeter & DG Yard Post',
    designation: 'Security Guard',
    joiningDate: '2025-01-01',
    contractStartDate: '2025-01-01',
    contractEndDate: getRelativeDateStr(180),
    status: 'Active',
    shiftId: 'SH-NGT',
    shiftName: 'Night Shift (10:00 PM - 06:00 AM)',
    employmentType: 'Third Party / Contract',
    employerType: 'External Vendor',
    payrollChannel: 'Vendor Billing',
    paymentTarget: 'Vendor Company',
    createdAt: '2025-01-01',
  },
  // Security Workers at CUTTACK01 and BBSR03
  {
    workerId: '3PW-0011',
    workerCode: 'ABC-SEC-201',
    workerName: 'Subash Chandra Samal',
    photo: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120&auto=format&fit=crop&q=80',
    gender: 'Male',
    dateOfBirth: '1989-01-17',
    phone: '9437100201',
    emergencyContact: '9437100911',
    vendorId: 'VND-001',
    serviceCategoryId: 'CAT-SEC',
    serviceCategoryName: 'Security',
    branchId: 'LCJDV01',
    workLocation: 'Lightcircle Jaidev Vihar',
    postLocation: 'Gate 1 - Lightcircle Jaidev Vihar',
    designation: 'Security Guard',
    joiningDate: '2025-01-15',
    contractStartDate: '2025-01-15',
    contractEndDate: getRelativeDateStr(180),
    status: 'Active',
    shiftId: 'SH-MOR',
    shiftName: 'Morning Shift (06:00 AM - 02:00 PM)',
    employmentType: 'Third Party / Contract',
    employerType: 'External Vendor',
    payrollChannel: 'Vendor Billing',
    paymentTarget: 'Vendor Company',
    createdAt: '2025-01-15',
  },
  // Housekeeping Workers under SparkleClean Facility & Housekeeping Pvt. Ltd. (VND-002)
  {
    workerId: '3PW-0012',
    workerCode: 'SPK-HK-101',
    workerName: 'Mamata Rani Dei',
    photo: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=120&auto=format&fit=crop&q=80',
    gender: 'Female',
    dateOfBirth: '1990-03-10',
    phone: '9861200101',
    emergencyContact: '9861200901',
    vendorId: 'VND-002',
    serviceCategoryId: 'CAT-HK',
    serviceCategoryName: 'Housekeeping',
    branchId: 'BBSR01',
    workLocation: 'Lightcircle Bapuji Nagar',
    postLocation: 'Executive Floor & Conference Rooms',
    designation: 'Housekeeping Supervisor',
    joiningDate: '2025-01-01',
    contractStartDate: '2025-01-01',
    contractEndDate: getRelativeDateStr(12),
    status: 'Active',
    shiftId: 'SH-MOR',
    shiftName: 'Morning Shift (07:00 AM - 03:30 PM)',
    employmentType: 'Third Party / Contract',
    employerType: 'External Vendor',
    payrollChannel: 'Vendor Billing',
    paymentTarget: 'Vendor Company',
    createdAt: '2025-01-01',
  },
  {
    workerId: '3PW-0013',
    workerCode: 'SPK-HK-102',
    workerName: 'Laxmi Priya Bhoi',
    photo: 'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=120&auto=format&fit=crop&q=80',
    gender: 'Female',
    dateOfBirth: '1993-07-14',
    phone: '9861200102',
    emergencyContact: '9861200902',
    vendorId: 'VND-002',
    serviceCategoryId: 'CAT-HK',
    serviceCategoryName: 'Housekeeping',
    branchId: 'BBSR01',
    workLocation: 'Lightcircle Bapuji Nagar',
    postLocation: 'NABL Testing Labs & Clean Room Corridor',
    designation: 'Housekeeping Staff',
    joiningDate: '2025-01-01',
    contractStartDate: '2025-01-01',
    contractEndDate: getRelativeDateStr(12),
    status: 'Active',
    shiftId: 'SH-MOR',
    shiftName: 'Morning Shift (07:00 AM - 03:30 PM)',
    employmentType: 'Third Party / Contract',
    employerType: 'External Vendor',
    payrollChannel: 'Vendor Billing',
    paymentTarget: 'Vendor Company',
    createdAt: '2025-01-01',
  },
  {
    workerId: '3PW-0014',
    workerCode: 'SPK-HK-103',
    workerName: 'Bishnu Charan Murmu',
    photo: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=120&auto=format&fit=crop&q=80',
    gender: 'Male',
    dateOfBirth: '1995-11-21',
    phone: '9861200103',
    emergencyContact: '9861200903',
    vendorId: 'VND-002',
    serviceCategoryId: 'CAT-HK',
    serviceCategoryName: 'Housekeeping',
    branchId: 'LCJDV01',
    workLocation: 'Lightcircle Jaidev Vihar',
    postLocation: 'Jaidev Vihar Customer Desk & Training Wing',
    designation: 'Housekeeping Staff',
    joiningDate: '2025-01-05',
    contractStartDate: '2025-01-05',
    contractEndDate: getRelativeDateStr(12),
    status: 'Active',
    shiftId: 'SH-GEN',
    shiftName: 'General Shift (08:30 AM - 05:30 PM)',
    employmentType: 'Third Party / Contract',
    employerType: 'External Vendor',
    payrollChannel: 'Vendor Billing',
    paymentTarget: 'Vendor Company',
    createdAt: '2025-01-05',
  },
  {
    workerId: '3PW-0015',
    workerCode: 'SPK-HK-104',
    workerName: 'Kalyani Patra',
    photo: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=120&auto=format&fit=crop&q=80',
    gender: 'Female',
    dateOfBirth: '1992-05-03',
    phone: '9861200104',
    emergencyContact: '9861200904',
    vendorId: 'VND-002',
    serviceCategoryId: 'CAT-HK',
    serviceCategoryName: 'Housekeeping',
    branchId: 'ZHBN01',
    workLocation: 'Zumia Homes Bapuji Nagar',
    postLocation: 'Zumia Homes Experience Center & Pantry',
    designation: 'Housekeeping Staff',
    joiningDate: '2025-01-10',
    contractStartDate: '2025-01-10',
    contractEndDate: getRelativeDateStr(12),
    status: 'Active',
    shiftId: 'SH-GEN',
    shiftName: 'General Shift (08:30 AM - 05:30 PM)',
    employmentType: 'Third Party / Contract',
    employerType: 'External Vendor',
    payrollChannel: 'Vendor Billing',
    paymentTarget: 'Vendor Company',
    createdAt: '2025-01-10',
  },
  // Maintenance & Driver under Kalinga Technical & Fleet Manpower LLP (VND-003)
  {
    workerId: '3PW-0016',
    workerCode: 'KAL-DRV-101',
    workerName: 'Pradeep Kumar Barik',
    photo: 'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=120&auto=format&fit=crop&q=80',
    gender: 'Male',
    dateOfBirth: '1985-10-12',
    phone: '9937300101',
    emergencyContact: '9937300901',
    vendorId: 'VND-003',
    serviceCategoryId: 'CAT-DRV',
    serviceCategoryName: 'Driver',
    branchId: 'ZHBN01',
    workLocation: 'Zumia Homes Bapuji Nagar',
    postLocation: 'Mobile Testing Van Fleet Bay',
    designation: 'Heavy Vehicle Driver',
    joiningDate: '2024-06-15',
    contractStartDate: '2024-06-15',
    contractEndDate: getRelativeDateStr(24),
    status: 'Active',
    shiftId: 'SH-GEN',
    shiftName: 'General Shift (09:00 AM - 06:00 PM)',
    employmentType: 'Third Party / Contract',
    employerType: 'External Vendor',
    payrollChannel: 'Vendor Billing',
    paymentTarget: 'Vendor Company',
    createdAt: '2024-06-15',
  },
  {
    workerId: '3PW-0017',
    workerCode: 'KAL-MNT-102',
    workerName: 'Trilochan Maharana',
    photo: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=120&auto=format&fit=crop&q=80',
    gender: 'Male',
    dateOfBirth: '1988-02-28',
    phone: '9937300102',
    emergencyContact: '9937300902',
    vendorId: 'VND-003',
    serviceCategoryId: 'CAT-MNT',
    serviceCategoryName: 'Maintenance',
    branchId: 'LCJDV01',
    workLocation: 'Lightcircle Jaidev Vihar',
    postLocation: 'HVAC & DG Maintenance Room',
    designation: 'Facility Electrician & DG Operator',
    joiningDate: '2024-07-01',
    contractStartDate: '2024-07-01',
    contractEndDate: getRelativeDateStr(24),
    status: 'Active',
    shiftId: 'SH-GEN',
    shiftName: 'General Shift (09:00 AM - 06:00 PM)',
    employmentType: 'Third Party / Contract',
    employerType: 'External Vendor',
    payrollChannel: 'Vendor Billing',
    paymentTarget: 'Vendor Company',
    createdAt: '2024-07-01',
  },
];

export const INITIAL_VENDOR_CONTRACTS: VendorContract[] = [
  {
    contractId: 'CNT-2025-001',
    contractNumber: 'ZKC/CNT/BBSR01/SEC-001',
    vendorId: 'VND-001',
    serviceCategoryId: 'CAT-SEC',
    serviceCategory: 'Security',
    branchId: 'BBSR01',
    contractStartDate: '2025-01-01',
    contractEndDate: getRelativeDateStr(180),
    billingCycle: 'Monthly',
    billingModel: 'Fixed Monthly Contract',
    contractAmount: 150000,
    fixedMonthlyAmount: 150000,
    perWorkerRate: 15000,
    sanctionedWorkersCount: 10,
    paymentTerms: 'Net 10 Days',
    taxPercentage: 18,
    slaTerms: '24x7 3-Shift Perimeter, Gate & NABL Lab Access Control with 10 Guards',
    status: 'Active',
    remarks: '10 Security Guards deployed at Lightcircle Bapuji Nagar @ ₹1,50,000/month + 18% GST',
    createdAt: '2025-01-01',
  },
  {
    contractId: 'CNT-2025-002',
    contractNumber: 'ZKC/CNT/LCJDV01/SEC-002',
    vendorId: 'VND-001',
    serviceCategoryId: 'CAT-SEC',
    serviceCategory: 'Security',
    branchId: 'LCJDV01',
    contractStartDate: '2025-01-15',
    contractEndDate: getRelativeDateStr(180),
    billingCycle: 'Monthly',
    billingModel: 'Per Worker',
    contractAmount: 32000,
    perWorkerRate: 16000,
    sanctionedWorkersCount: 2,
    paymentTerms: 'Net 10 Days',
    taxPercentage: 18,
    slaTerms: 'Day & Night Gate Security for Lightcircle Jaidev Vihar Branch',
    status: 'Active',
    createdAt: '2025-01-15',
  },
  {
    contractId: 'CNT-2025-003',
    contractNumber: 'ZKC/CNT/BBSR01/HK-001',
    vendorId: 'VND-002',
    serviceCategoryId: 'CAT-HK',
    serviceCategory: 'Housekeeping',
    branchId: 'BBSR01',
    contractStartDate: '2025-01-01',
    contractEndDate: getRelativeDateStr(12), // Expiring in 12 days
    billingCycle: 'Monthly',
    billingModel: 'Fixed Monthly Contract',
    contractAmount: 65000,
    fixedMonthlyAmount: 65000,
    perWorkerRate: 13000,
    sanctionedWorkersCount: 5,
    paymentTerms: 'Monthly by 7th',
    taxPercentage: 18,
    slaTerms: 'Daily opening/closing cleaning, NABL lab sanitization & consumables',
    status: 'Expiring Soon',
    createdAt: '2025-01-01',
  },
  {
    contractId: 'CNT-2025-004',
    contractNumber: 'ZKC/CNT/LCJDV01/HK-002',
    vendorId: 'VND-002',
    serviceCategoryId: 'CAT-HK',
    serviceCategory: 'Housekeeping',
    branchId: 'LCJDV01',
    contractStartDate: '2025-01-05',
    contractEndDate: getRelativeDateStr(12),
    billingCycle: 'Monthly',
    billingModel: 'Per Day (Attendance-Based)',
    contractAmount: 26000,
    perDayRate: 500,
    sanctionedWorkersCount: 2,
    paymentTerms: 'Monthly by 7th',
    taxPercentage: 18,
    slaTerms: 'Attendance-verified daily housekeeping at Lightcircle Jaidev Vihar',
    status: 'Expiring Soon',
    createdAt: '2025-01-05',
  },
  {
    contractId: 'CNT-2025-005',
    contractNumber: 'ZKC/CNT/ZHBN01/DRV-001',
    vendorId: 'VND-003',
    serviceCategoryId: 'CAT-DRV',
    serviceCategory: 'Driver',
    branchId: 'ZHBN01',
    contractStartDate: '2024-06-15',
    contractEndDate: getRelativeDateStr(24),
    billingCycle: 'Monthly',
    billingModel: 'Per Shift',
    contractAmount: 42000,
    perShiftRate: 700,
    sanctionedWorkersCount: 2,
    paymentTerms: 'Net 15 Days',
    taxPercentage: 18,
    slaTerms: 'Shift-verified fleet drivers for Zumia Homes Bapuji Nagar',
    status: 'Expiring Soon',
    createdAt: '2024-06-15',
  },
];

export const INITIAL_VENDOR_INVOICES: VendorInvoice[] = [
  {
    invoiceId: 'INV-3P-2025-001',
    invoiceNumber: 'ABC/25-26/INV-104',
    vendorId: 'VND-001',
    contractId: 'CNT-2025-001',
    branchId: 'BBSR01',
    serviceCategory: 'Security',
    billingPeriod: `Monthly Billing (${currentMonthStr})`,
    billingMonth: currentMonthStr,
    invoiceDate: getRelativeDateStr(-8),
    dueDate: getRelativeDateStr(2),
    workersBilledCount: 10,
    verifiedAttendanceDays: 300,
    verifiedShiftsCount: 300,
    baseAmount: 150000,
    taxPercentage: 18,
    taxAmount: 27000,
    otherCharges: 0,
    deductions: 0,
    penalty: 0,
    netPayable: 177000,
    status: 'Paid',
    paymentStatus: 'Paid',
    verifiedBy: 'Priya Narayanan (HR Manager)',
    verifiedAt: getRelativeDateStr(-6),
    approvedBy: 'Sneha Kulkarni (Finance Lead)',
    approvedAt: getRelativeDateStr(-5),
    attachmentName: 'ABC_Security_BBSR01_Invoice.pdf',
    remarks: '10 Security Guards verified for Lightcircle Bapuji Nagar; Paid to ABC Security Services Pvt. Ltd.',
    createdAt: getRelativeDateStr(-8),
  },
  {
    invoiceId: 'INV-3P-2025-002',
    invoiceNumber: 'SPK/25-26/INV-088',
    vendorId: 'VND-002',
    contractId: 'CNT-2025-003',
    branchId: 'BBSR01',
    serviceCategory: 'Housekeeping',
    billingPeriod: `Monthly Billing (${currentMonthStr})`,
    billingMonth: currentMonthStr,
    invoiceDate: getRelativeDateStr(-5),
    dueDate: getRelativeDateStr(5),
    workersBilledCount: 5,
    verifiedAttendanceDays: 130,
    verifiedShiftsCount: 130,
    baseAmount: 65000,
    taxPercentage: 18,
    taxAmount: 11700,
    otherCharges: 1500,
    deductions: 1000,
    penalty: 0,
    netPayable: 77200,
    status: 'Paid',
    paymentStatus: 'Paid',
    verifiedBy: 'Priya Narayanan (HR Manager)',
    verifiedAt: getRelativeDateStr(-4),
    approvedBy: 'Sneha Kulkarni (Finance Lead)',
    approvedAt: getRelativeDateStr(-3),
    attachmentName: 'SparkleClean_BBSR01_Invoice.pdf',
    remarks: 'Monthly Housekeeping & Lab Sanitization Invoice for Lightcircle Bapuji Nagar',
    createdAt: getRelativeDateStr(-5),
  },
  {
    invoiceId: 'INV-3P-2025-003',
    invoiceNumber: 'ABC/25-26/INV-109',
    vendorId: 'VND-001',
    contractId: 'CNT-2025-002',
    branchId: 'LCJDV01',
    serviceCategory: 'Security',
    billingPeriod: `Monthly Billing (${currentMonthStr})`,
    billingMonth: currentMonthStr,
    invoiceDate: getRelativeDateStr(-3),
    dueDate: getRelativeDateStr(7),
    workersBilledCount: 2,
    verifiedAttendanceDays: 60,
    verifiedShiftsCount: 60,
    baseAmount: 32000,
    taxPercentage: 18,
    taxAmount: 5760,
    otherCharges: 0,
    deductions: 0,
    penalty: 0,
    netPayable: 37760,
    status: 'Approved',
    paymentStatus: 'Pending',
    verifiedBy: 'Priya Narayanan (HR Manager)',
    verifiedAt: getRelativeDateStr(-2),
    approvedBy: 'Sneha Kulkarni (Finance Lead)',
    approvedAt: getRelativeDateStr(-1),
    attachmentName: 'ABC_Security_LCJDV01_Invoice.pdf',
    remarks: 'Approved for vendor disbursement to ABC Security Services Pvt. Ltd.',
    createdAt: getRelativeDateStr(-3),
  },
  {
    invoiceId: 'INV-3P-2025-004',
    invoiceNumber: 'KAL/25-26/INV-041',
    vendorId: 'VND-003',
    contractId: 'CNT-2025-005',
    branchId: 'ZHBN01',
    serviceCategory: 'Driver',
    billingPeriod: `Monthly Billing (${currentMonthStr})`,
    billingMonth: currentMonthStr,
    invoiceDate: getRelativeDateStr(-1),
    dueDate: getRelativeDateStr(14),
    workersBilledCount: 2,
    verifiedAttendanceDays: 56,
    verifiedShiftsCount: 60,
    baseAmount: 42000,
    taxPercentage: 18,
    taxAmount: 7560,
    otherCharges: 0,
    deductions: 500,
    penalty: 0,
    netPayable: 49060,
    status: 'Submitted',
    paymentStatus: 'Pending',
    attachmentName: 'Kalinga_Fleet_ZHBN01_Invoice.pdf',
    remarks: '60 verified driver shifts at Zumia Homes Bapuji Nagar',
    createdAt: getRelativeDateStr(-1),
  },
];

export const INITIAL_VENDOR_PAYMENTS: VendorPaymentRecord[] = [
  {
    paymentId: 'VPAY-2025-001',
    invoiceId: 'INV-3P-2025-001',
    invoiceNumber: 'ABC/25-26/INV-104',
    vendorId: 'VND-001',
    contractId: 'CNT-2025-001',
    branchId: 'BBSR01',
    serviceCategory: 'Security',
    billingPeriod: `Monthly Billing (${currentMonthStr})`,
    billingMonth: currentMonthStr,
    workersCount: 10,
    baseAmount: 150000,
    taxAmount: 27000,
    deductions: 0,
    penalty: 0,
    netPayable: 177000,
    paymentDate: getRelativeDateStr(-4),
    paymentAmount: 177000,
    paymentMethod: 'Bank Transfer',
    bankName: 'State Bank of India',
    accountHolderName: 'ABC Security Services Pvt. Ltd.',
    accountNumber: '30987451236',
    maskedAccountNumber: maskBankAccountNumber('30987451236'),
    ifsc: 'SBIN0003341',
    utr: 'SBIN520250318994120',
    paymentStatus: 'Paid',
    approvedBy: 'Sneha Kulkarni',
    processedBy: 'Sneha Kulkarni (Finance & Accounts)',
    remarks: 'NEFT/RTGS Settlement to Corporate Vendor Account of ABC Security Services Pvt. Ltd.',
    createdAt: getRelativeDateStr(-4),
  },
  {
    paymentId: 'VPAY-2025-002',
    invoiceId: 'INV-3P-2025-002',
    invoiceNumber: 'SPK/25-26/INV-088',
    vendorId: 'VND-002',
    contractId: 'CNT-2025-003',
    branchId: 'BBSR01',
    serviceCategory: 'Housekeeping',
    billingPeriod: `Monthly Billing (${currentMonthStr})`,
    billingMonth: currentMonthStr,
    workersCount: 5,
    baseAmount: 65000,
    taxAmount: 11700,
    deductions: 1000,
    penalty: 0,
    netPayable: 77200,
    paymentDate: getRelativeDateStr(-2),
    paymentAmount: 77200,
    paymentMethod: 'Cheque',
    bankName: 'HDFC Bank',
    accountHolderName: 'SparkleClean Facility & Housekeeping Pvt. Ltd.',
    accountNumber: '50200074125896',
    maskedAccountNumber: maskBankAccountNumber('50200074125896'),
    ifsc: 'HDFC0001204',
    chequeNumber: '482910',
    chequeDate: getRelativeDateStr(-2),
    chequeBank: 'HDFC Bank - Bapuji Nagar Corporate Branch',
    paymentStatus: 'Paid',
    approvedBy: 'Sneha Kulkarni',
    processedBy: 'Sneha Kulkarni (Finance & Accounts)',
    remarks: 'A/C Payee Corporate Cheque issued to SparkleClean Facility & Housekeeping Pvt. Ltd.',
    createdAt: getRelativeDateStr(-2),
  },
];

export const INITIAL_THIRD_PARTY_ATTENDANCE: ThirdPartyAttendanceRecord[] = [
  {
    id: '3P-ATT-001',
    workerId: '3PW-0001',
    vendorId: 'VND-001',
    branchId: 'BBSR01',
    date: getRelativeDateStr(0),
    shiftId: 'SH-MOR',
    shiftName: 'Morning Shift (06:00 AM - 02:00 PM)',
    inTime: '05:55',
    outTime: '14:05',
    status: 'Present',
    verifiedBy: 'Gate Biometric & Admin Desk',
    remarks: 'Gate 1 Shift Supervisor On-Time',
  },
  {
    id: '3P-ATT-002',
    workerId: '3PW-0002',
    vendorId: 'VND-001',
    branchId: 'BBSR01',
    date: getRelativeDateStr(0),
    shiftId: 'SH-GEN',
    shiftName: 'General Shift (09:00 AM - 06:00 PM)',
    inTime: '08:52',
    outTime: '18:04',
    status: 'Present',
    verifiedBy: 'Gate Biometric & Admin Desk',
  },
  {
    id: '3P-ATT-003',
    workerId: '3PW-0012',
    vendorId: 'VND-002',
    branchId: 'BBSR01',
    date: getRelativeDateStr(0),
    shiftId: 'SH-MOR',
    shiftName: 'Morning Shift (07:00 AM - 03:30 PM)',
    inTime: '06:50',
    outTime: '15:35',
    status: 'Present',
    verifiedBy: 'Facility Admin',
  },
  {
    id: '3P-ATT-004',
    workerId: '3PW-0014',
    vendorId: 'VND-002',
    branchId: 'LCJDV01',
    date: getRelativeDateStr(0),
    shiftId: 'SH-GEN',
    shiftName: 'General Shift (08:30 AM - 05:30 PM)',
    inTime: '08:25',
    outTime: '17:30',
    status: 'Present',
    verifiedBy: 'Lightcircle Jaidev Vihar Branch Admin',
  },
];

export const INITIAL_THIRD_PARTY_ASSETS: ThirdPartyAssetAllocation[] = [
  {
    allocationId: '3P-AST-001',
    workerId: '3PW-0001',
    vendorId: 'VND-001',
    branchId: 'BBSR01',
    itemType: 'Access Card',
    itemName: 'ZKC Gate & Perimeter RFID Pass',
    identifierCode: 'RFID-3P-BBSR01-01',
    issuedDate: '2025-01-01',
    status: 'Issued',
    remarks: 'Main Gate & Reception Security Supervisor Access',
  },
  {
    allocationId: '3P-AST-002',
    workerId: '3PW-0003',
    vendorId: 'VND-001',
    branchId: 'BBSR01',
    itemType: 'Safety Equipment',
    itemName: 'Walkie-Talkie Handset & Reflective Baton',
    identifierCode: 'WT-SEC-03',
    issuedDate: '2025-01-01',
    status: 'Issued',
    remarks: 'NABL Lab Entry Security Post Equipment',
  },
  {
    allocationId: '3P-AST-003',
    workerId: '3PW-0012',
    vendorId: 'VND-002',
    branchId: 'BBSR01',
    itemType: 'ID Card',
    itemName: 'Outsourced Housekeeping Contractor Badge',
    identifierCode: 'ID-3P-HK-101',
    issuedDate: '2025-01-01',
    status: 'Issued',
  },
];

export const INITIAL_THIRD_PARTY_EXITS: ThirdPartyWorkerExitRecord[] = [];

export const INITIAL_VENDOR_COMPLIANCE_DOCS: VendorComplianceDocument[] = [
  {
    documentId: 'VDOC-001',
    vendorId: 'VND-001',
    documentType: 'GST Certificate',
    documentNumber: '21AABCA8821K1Z5',
    issueDate: '2020-07-01',
    expiryDate: '2099-12-31',
    fileName: 'ABC_Security_GST_Certificate.pdf',
    status: 'Valid',
    verifiedBy: 'Sneha Kulkarni',
  },
  {
    documentId: 'VDOC-002',
    vendorId: 'VND-001',
    documentType: 'Labour License',
    documentNumber: 'CLRA/BBSR/2024/1198',
    issueDate: '2024-04-01',
    expiryDate: getRelativeDateStr(180),
    fileName: 'ABC_Security_CLRA_Labour_License.pdf',
    status: 'Valid',
    verifiedBy: 'Priya Narayanan',
  },
  {
    documentId: 'VDOC-003',
    vendorId: 'VND-001',
    documentType: 'PF Registration',
    documentNumber: 'ORBBS0019283000',
    issueDate: '2019-01-10',
    expiryDate: '2099-12-31',
    fileName: 'ABC_Security_EPFO_Code.pdf',
    status: 'Valid',
    verifiedBy: 'Sneha Kulkarni',
    remarks: 'Vendor handles statutory PF for its deployed guards directly',
  },
  {
    documentId: 'VDOC-004',
    vendorId: 'VND-002',
    documentType: 'Contract Agreement',
    documentNumber: 'ZKC-SPK-MSA-2025',
    issueDate: '2025-01-01',
    expiryDate: getRelativeDateStr(12),
    fileName: 'SparkleClean_Master_Agreement_2025.pdf',
    status: 'Expiring Soon',
    verifiedBy: 'Priya Narayanan',
    remarks: 'Renewal due in 12 days',
  },
];

export const INITIAL_VENDOR_PERFORMANCE: VendorPerformanceRecord[] = [
  {
    evaluationId: 'VPERF-001',
    vendorId: 'VND-001',
    branchId: 'BBSR01',
    contractId: 'CNT-2025-001',
    evaluationPeriod: currentMonthStr,
    attendanceComplianceScore: 5,
    serviceQualityScore: 4.8,
    complaintsCount: 0,
    incidentsCount: 1,
    contractComplianceScore: 5,
    overallRating: 4.9,
    evaluatedBy: 'Priya Narayanan',
    evaluatedAt: getRelativeDateStr(-2),
    remarks: '100% guard deployment across all 3 shifts at Lightcircle Bapuji Nagar; prompt gate visitor logging.',
  },
  {
    evaluationId: 'VPERF-002',
    vendorId: 'VND-002',
    branchId: 'BBSR01',
    contractId: 'CNT-2025-003',
    evaluationPeriod: currentMonthStr,
    attendanceComplianceScore: 4.6,
    serviceQualityScore: 4.7,
    complaintsCount: 1,
    incidentsCount: 0,
    contractComplianceScore: 4.8,
    overallRating: 4.7,
    evaluatedBy: 'Priya Narayanan',
    evaluatedAt: getRelativeDateStr(-2),
    remarks: 'High sanitization standards in NABL testing lab wing.',
  },
];

export const INITIAL_SECURITY_INCIDENTS: SecurityIncidentRecord[] = [
  {
    incidentId: 'SINC-2025-001',
    workerId: '3PW-0004',
    vendorId: 'VND-001',
    branchId: 'BBSR01',
    date: getRelativeDateStr(-3),
    time: '19:40',
    location: 'Gate 2 - Transformer Yard & Loading Bay',
    incidentType: 'Material Gate Pass Discrepancy',
    severity: 'Medium',
    description: 'Courier vehicle attempted exit with unverified calibration test lead box without signed Gate Pass.',
    actionTaken: 'Vehicle held at Gate 2; Store In-Charge summoned and proper returnable gate pass verified before release.',
    reportedBy: 'Bikram Keshari Swain (3PW-0001)',
    status: 'Resolved',
  },
];

export const INITIAL_HOUSEKEEPING_CHECKLISTS: HousekeepingChecklistRecord[] = [
  {
    checklistId: 'HKC-2025-001',
    workerId: '3PW-0012',
    vendorId: 'VND-002',
    branchId: 'BBSR01',
    date: getRelativeDateStr(0),
    shiftName: 'Morning Shift (07:00 AM - 03:30 PM)',
    cleaningArea: 'Executive Floor, Reception & Conference Rooms',
    openingChecklistDone: true,
    closingChecklistDone: true,
    sanitizationVerified: true,
    wasteDisposalDone: true,
    cleaningStatus: 'Completed',
    supervisorVerification: 'Verified',
    verifiedBy: 'Priya Narayanan',
    remarks: 'All glass partitions, boardroom tables and reception lobby sanitized before 08:45 AM.',
  },
  {
    checklistId: 'HKC-2025-002',
    workerId: '3PW-0013',
    vendorId: 'VND-002',
    branchId: 'BBSR01',
    date: getRelativeDateStr(0),
    shiftName: 'Morning Shift (07:00 AM - 03:30 PM)',
    cleaningArea: 'NABL High-Voltage Lab & Calibration Bay',
    openingChecklistDone: true,
    closingChecklistDone: false,
    sanitizationVerified: true,
    wasteDisposalDone: true,
    cleaningStatus: 'In Progress',
    supervisorVerification: 'Verified',
    verifiedBy: 'Mamata Rani Dei (3PW-0012)',
    remarks: 'Anti-static floor mopping completed; evening closing checklist scheduled at 03:15 PM.',
  },
];

export const INITIAL_THIRD_PARTY_AUDIT_LOGS: ThirdPartyAuditLogEntry[] = [
  {
    id: '3P-AUD-001',
    eventType: 'VENDOR_CREATED',
    timestamp: '2025-01-01T09:00:00.000Z',
    actorName: 'Rajesh Sharma',
    actorRole: 'Super Administrator',
    branchId: 'BBSR01',
    vendorId: 'VND-001',
    summary: 'Registered vendor ABC Security Services Pvt. Ltd. (ZKC-VND-SEC01)',
  },
  {
    id: '3P-AUD-002',
    eventType: 'VENDOR_CONTRACT_CREATED',
    timestamp: '2025-01-01T09:30:00.000Z',
    actorName: 'Priya Narayanan',
    actorRole: 'HR Manager',
    branchId: 'BBSR01',
    vendorId: 'VND-001',
    contractId: 'CNT-2025-001',
    summary: 'Created Branch Contract ZKC/CNT/BBSR01/SEC-001 for 10 Security Workers @ ₹1,50,000/month',
  },
  {
    id: '3P-AUD-003',
    eventType: 'VENDOR_INVOICE_APPROVED',
    timestamp: new Date(Date.now() - 5 * 86400000).toISOString(),
    actorName: 'Sneha Kulkarni',
    actorRole: 'Finance Manager',
    branchId: 'BBSR01',
    vendorId: 'VND-001',
    contractId: 'CNT-2025-001',
    invoiceId: 'INV-3P-2025-001',
    summary: 'Approved Vendor Invoice ABC/25-26/INV-104 (Net Payable: ₹1,77,000)',
  },
  {
    id: '3P-AUD-004',
    eventType: 'VENDOR_PAYMENT_PAID',
    timestamp: new Date(Date.now() - 4 * 86400000).toISOString(),
    actorName: 'Sneha Kulkarni',
    actorRole: 'Finance Manager',
    branchId: 'BBSR01',
    vendorId: 'VND-001',
    contractId: 'CNT-2025-001',
    invoiceId: 'INV-3P-2025-001',
    paymentId: 'VPAY-2025-001',
    summary: 'Paid ₹1,77,000 to ABC Security Services Pvt. Ltd. via Bank Transfer (UTR: SBIN520250318994120)',
  },
];

export const exportThirdPartyPaymentHistoryExcel = (params: {
  payments: VendorPaymentRecord[];
  invoices: VendorInvoice[];
  vendors: ThirdPartyVendor[];
  contracts: VendorContract[];
  workers: ThirdPartyWorker[];
  monthFilter: string;
  branchFilter: string;
}): string => {
  const { payments, invoices, vendors, contracts, workers, monthFilter, branchFilter } = params;
  const vendorMap = new Map(vendors.map((v) => [v.vendorId, v]));

  // All 22 required columns in Sheet 1
  const paymentRows = payments.map((p) => {
    const vendor = vendorMap.get(p.vendorId);
    const branchName = getBranchNameById(p.branchId);
    return {
      'Payment ID': p.paymentId,
      'Invoice Number': p.invoiceNumber,
      'Vendor Name': vendor?.companyName || p.vendorId,
      'Service Category': p.serviceCategory,
      Branch: `${branchName} (${p.branchId})`,
      'Billing Period': p.billingPeriod,
      'Workers Count': p.workersCount,
      'Base Amount': p.baseAmount,
      'Tax Amount': p.taxAmount,
      Deductions: p.deductions,
      Penalty: p.penalty,
      'Net Payable': p.netPayable,
      'Payment Method': p.paymentMethod as string,
      'Bank Name': p.bankName,
      'Account Number (Masked)': p.maskedAccountNumber || maskBankAccountNumber(p.accountNumber),
      IFSC: p.ifsc,
      'UTR / Reference Number': p.utr || '—',
      'Cheque Number': p.chequeNumber || '—',
      'Cheque Date': p.chequeDate || '—',
      'Payment Date': p.paymentDate,
      'Payment Status': p.paymentStatus,
      'Approved By': p.approvedBy,
    };
  });

  // Also include unpaid/pending invoices if user wants complete visibility in export
  const paidInvoiceIds = new Set(payments.map((p) => p.invoiceId));
  invoices
    .filter((inv) => !paidInvoiceIds.has(inv.invoiceId))
    .forEach((inv) => {
      const vendor = vendorMap.get(inv.vendorId);
      const branchName = getBranchNameById(inv.branchId);
      paymentRows.push({
        'Payment ID': 'PENDING',
        'Invoice Number': inv.invoiceNumber,
        'Vendor Name': vendor?.companyName || inv.vendorId,
        'Service Category': inv.serviceCategory,
        Branch: `${branchName} (${inv.branchId})`,
        'Billing Period': inv.billingPeriod,
        'Workers Count': inv.workersBilledCount,
        'Base Amount': inv.baseAmount,
        'Tax Amount': inv.taxAmount,
        Deductions: inv.deductions,
        Penalty: inv.penalty,
        'Net Payable': inv.netPayable,
        'Payment Method': 'Pending Settlement',
        'Bank Name': vendor?.bankName || '—',
        'Account Number (Masked)': vendor ? maskBankAccountNumber(vendor.accountNumber) : '—',
        IFSC: vendor?.ifsc || '—',
        'UTR / Reference Number': '—',
        'Cheque Number': '—',
        'Cheque Date': '—',
        'Payment Date': '—',
        'Payment Status': inv.paymentStatus,
        'Approved By': inv.approvedBy || 'Pending Approval',
      });
    });

  // Sheet 2: Branch-Wise Third-Party Summary
  const branchGroups = new Map<
    string,
    {
      branchId: string;
      branchName: string;
      vendorIds: Set<string>;
      workersCount: number;
      hkWorkers: number;
      secWorkers: number;
      otherWorkers: number;
      contractAmount: number;
      invoicedAmount: number;
      paidAmount: number;
      pendingAmount: number;
    }
  >();

  const ensureBranch = (branchId: string) => {
    const key = branchId || 'BBSR01';
    if (!branchGroups.has(key)) {
      branchGroups.set(key, {
        branchId: key,
        branchName: getBranchNameById(key),
        vendorIds: new Set<string>(),
        workersCount: 0,
        hkWorkers: 0,
        secWorkers: 0,
        otherWorkers: 0,
        contractAmount: 0,
        invoicedAmount: 0,
        paidAmount: 0,
        pendingAmount: 0,
      });
    }
    return branchGroups.get(key)!;
  };

  workers
    .filter((w) => w.status === 'Active')
    .forEach((w) => {
      if (branchFilter !== 'ALL' && w.branchId !== branchFilter) return;
      const g = ensureBranch(w.branchId);
      g.vendorIds.add(w.vendorId);
      g.workersCount += 1;
      if (w.serviceCategoryName.toLowerCase() === 'housekeeping') g.hkWorkers += 1;
      else if (w.serviceCategoryName.toLowerCase() === 'security') g.secWorkers += 1;
      else g.otherWorkers += 1;
    });

  contracts.forEach((c) => {
    if (branchFilter !== 'ALL' && c.branchId !== branchFilter) return;
    const g = ensureBranch(c.branchId);
    g.vendorIds.add(c.vendorId);
    g.contractAmount += c.contractAmount;
  });

  invoices.forEach((inv) => {
    if (branchFilter !== 'ALL' && inv.branchId !== branchFilter) return;
    if (monthFilter !== 'ALL' && inv.billingMonth !== monthFilter) return;
    const g = ensureBranch(inv.branchId);
    g.vendorIds.add(inv.vendorId);
    g.invoicedAmount += inv.netPayable;
    if (inv.paymentStatus === 'Paid') {
      g.paidAmount += inv.netPayable;
    } else if (inv.status !== 'Rejected') {
      g.pendingAmount += inv.netPayable;
    }
  });

  const branchSummaryRows = Array.from(branchGroups.values()).map((g) => ({
    'Branch ID': g.branchId,
    'Branch Name': g.branchName,
    'Active Vendors': g.vendorIds.size,
    'Total Third-Party Workers': g.workersCount,
    'Housekeeping Workers': g.hkWorkers,
    'Security Workers': g.secWorkers,
    'Other Workers': g.otherWorkers,
    'Monthly Contract Value (INR)': g.contractAmount,
    'Total Invoiced (INR)': g.invoicedAmount,
    'Total Paid to Vendors (INR)': g.paidAmount,
    'Total Pending (INR)': g.pendingAmount,
  }));

  const workbook = XLSX.utils.book_new();
  const wsHistory = XLSX.utils.json_to_sheet(
    paymentRows.length > 0
      ? paymentRows
      : [
          {
            'Payment ID': 'No records found for selected filters',
          },
        ]
  );
  const wsSummary = XLSX.utils.json_to_sheet(
    branchSummaryRows.length > 0
      ? branchSummaryRows
      : [
          {
            'Branch ID': 'No branch summary records',
          },
        ]
  );

  XLSX.utils.book_append_sheet(workbook, wsHistory, 'Third_Party_Payments');
  XLSX.utils.book_append_sheet(workbook, wsSummary, 'Branch_Wise_Summary');

  const cleanMonth = monthFilter === 'ALL' ? 'All_Months' : monthFilter.replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanBranch =
    branchFilter === 'ALL' ? 'All_Branches' : getBranchNameById(branchFilter).replace(/\s+/g, '_');
  const fileName = `Third_Party_Payment_History_${cleanMonth}_${cleanBranch}.xlsx`;

  XLSX.writeFile(workbook, fileName);
  return fileName;
};
