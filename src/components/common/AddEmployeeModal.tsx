import React, { useState, useEffect, useRef } from 'react';
import { useHRMS } from '../../context/HRMSContext';
import { Employee, BranchLocation, PfContributionBasis } from '../../types/hrms';
import {
  X,
  Camera,
  Upload,
  User,
  Briefcase,
  Building,
  CreditCard,
  Calculator,
  Plus,
  Trash2,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  ArrowRight,
  ArrowLeft,
  Save,
  Check,
  Shield,
  MapPin,
  RefreshCw,
  Eye,
  EyeOff,
  Sliders,
  DollarSign,
  FileCheck,
  Building2,
  Calendar,
  Lock,
  FolderLock,
  ScanFace,
  UserCheck,
} from 'lucide-react';
import { WebcamCaptureModal } from '../common/WebcamCaptureModal';
import { FaceVerificationModal } from '../common/FaceVerificationModal';
import { getBranchById, getBranchNameById } from '../../utils/branchMaster';
import {
  resolveDepartmentByIdOrName,
  resolveDesignationByIdOrName,
} from '../../utils/employeeMappingEngine';
import { calculateStatutoryContributions } from '../../utils/payrollEngine';

interface AddEmployeeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: (employee: Employee) => void;
  onStartOnboarding?: (employee: Employee) => void;
}

interface CustomCompensationField {
  id: string;
  name: string;
  type: 'Earning' | 'Deduction' | 'Employer Contribution' | 'Reimbursement' | 'Benefit';
  calculationBasis: 'Fixed Amount' | 'Percentage of CTC' | 'Percentage of Basic' | 'Percentage of Gross' | 'Manual Entry' | 'Auto Balance';
  value: number; // percentage or fixed
  monthlyAmount: number;
  annualAmount: number;
  taxable: boolean;
  pfApplicable: boolean;
  esiApplicable: boolean;
  includeInCtc: boolean;
  active: boolean;
}

export const AddEmployeeModal: React.FC<AddEmployeeModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  onStartOnboarding,
}) => {
  const {
    employees,
    branches,
    departmentMaster: canonicalDepartments,
    designationMaster: canonicalDesignations,
    addEmployee,
    showToast,
    activeRole,
    setActiveModule,
    openDossier,
    statutoryPayrollConfig,
    companySalaryPolicy,
  } = useHRMS();

  // Active step: 1: Personal & Contact, 2: Role & Department, 3: Bank & Statutory, 4: Compensation (CTC)
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(1);

  // Unsaved changes confirmation modal
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [isDraftSaved, setIsDraftSaved] = useState(false);
  const [registrationSuccess, setRegistrationSuccess] = useState<Employee | null>(null);

  // Live Camera & Face Registration state
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isFaceRegisterOpen, setIsFaceRegisterOpen] = useState(false);
  const [pendingFaceTemplate, setPendingFaceTemplate] = useState<{
    descriptor: number[];
    thumbnailUrl?: string;
    registeredAt: string;
    updatedAt: string;
  } | null>(null);

  // Custom component add popup state
  const [isAddCompFieldOpen, setIsAddCompFieldOpen] = useState(false);

  // Field error state for validation
  const [errors, setErrors] = useState<Record<string, string>>({});

  // STEP 1: Personal & Contact State
  const [profilePhoto, setProfilePhoto] = useState<string>(
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80'
  );
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [officialEmail, setOfficialEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female' | 'Other' | 'Prefer not to say'>('Male');
  const [bloodGroup, setBloodGroup] = useState('O+');
  const [dob, setDob] = useState('1994-06-15');
  const [fatherOrMotherName, setFatherOrMotherName] = useState('');
  const [personalEmail, setPersonalEmail] = useState('');
  const [alternatePhone, setAlternatePhone] = useState('');

  // Residential Address
  const [addressLine1, setAddressLine1] = useState('');
  const [addressLine2, setAddressLine2] = useState('');
  const [city, setCity] = useState('Bhubaneswar');
  const [state, setState] = useState('Odisha');
  const [district, setDistrict] = useState('Khordha');
  const [pincode, setPincode] = useState('751013');
  const [country, setCountry] = useState('India');

  // Emergency Contact
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactRelation, setEmergencyContactRelation] = useState('Father');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');

  // STEP 2: Role & Department State
  const [designation, setDesignation] = useState('Senior Electrical Hardware Engineer');
  const [department, setDepartment] = useState('Electrical Engineering & Lab');
  const [branch, setBranch] = useState<BranchLocation | ''>('');
  const ONBOARDING_EMPLOYMENT_TYPE_OPTIONS = ['Provision'] as const;
  const [employmentCategory, setEmploymentCategory] = useState<'Provision'>('Provision');
  const [joiningDate, setJoiningDate] = useState(new Date().toISOString().split('T')[0]);
  const [reportingManagerId, setReportingManagerId] = useState<string>(
    employees[0]?.id || ''
  );
  const [reportingManager, setReportingManager] = useState(
    employees[0]?.fullName || ''
  );

  // STEP 3: Bank & Statutory State
  const ONBOARDING_SALARY_PAYMENT_METHODS = ['Bank Transfer', 'Cash'] as const;
  const [salaryPaymentMethod, setSalaryPaymentMethod] = useState<'Bank Transfer' | 'Cash'>('Bank Transfer');
  const [bankName, setBankName] = useState('HDFC Bank Ltd');
  const [accountHolderName, setAccountHolderName] = useState('');
  const [accountNumber, setAccountNumber] = useState('50100456789123');
  const [confirmAccountNumber, setConfirmAccountNumber] = useState('50100456789123');
  const [ifscCode, setIfscCode] = useState('HDFC0000123');
  const [bankBranchName, setBankBranchName] = useState('Bhubaneswar Main Branch');
  const [accountType, setAccountType] = useState<'Salary Account' | 'Savings Account' | 'Current Account'>('Salary Account');

  // Indian Statutory IDs (PF is strictly optional and defaults to No / false)
  const [panNumber, setPanNumber] = useState('ABCPS1234F');
  const [aadhaarNumber, setAadhaarNumber] = useState('4481 9920 6613');
  const [pfApplicable, setPfApplicable] = useState<boolean>(
    Boolean(statutoryPayrollConfig.defaultPfApplicable)
  );
  const [pfMemberId, setPfMemberId] = useState('');
  const [pfUanNumber, setPfUanNumber] = useState('');
  const [pfContributionBasis, setPfContributionBasis] = useState<PfContributionBasis>(
    statutoryPayrollConfig.defaultPfContributionBasis || 'Statutory Cap (₹15,000)'
  );
  const [pfCustomWage, setPfCustomWage] = useState<number>(statutoryPayrollConfig.pfWageCap || 15000);
  const [employeePfRate, setEmployeePfRate] = useState<number>(
    statutoryPayrollConfig.defaultEmployeePfRate ?? 12
  );
  const [employerPfRate, setEmployerPfRate] = useState<number>(
    statutoryPayrollConfig.defaultEmployerPfRate ?? 12
  );
  const [epsApplicable, setEpsApplicable] = useState<boolean>(
    statutoryPayrollConfig.defaultEpsApplicable !== false
  );
  const [esiApplicable, setEsiApplicable] = useState(false);
  const [esiNumber, setEsiNumber] = useState('51000987650001');
  const [ptApplicable, setPtApplicable] = useState(true);
  const [taxRegime, setTaxRegime] = useState<'New' | 'Old'>('New');

  // STEP 4: Compensation & CTC Engine State
  const [annualCtc, setAnnualCtc] = useState<number>(960000);
  const [monthlyCtc, setMonthlyCtc] = useState<number>(80000);

  // Core component parameters initialized from configurable Company Salary Policy
  const [basicBasis, setBasicBasis] = useState<'% of CTC' | 'Fixed Amount'>(
    companySalaryPolicy.basicMode === 'fixed' ? 'Fixed Amount' : '% of CTC'
  );
  const [basicPctOrVal, setBasicPctOrVal] = useState<number>(companySalaryPolicy.basicValue || 50);
  const [hraBasis, setHraBasis] = useState<'% of Basic' | 'Fixed Amount'>(
    companySalaryPolicy.hraMode === 'fixed' ? 'Fixed Amount' : '% of Basic'
  );
  const [hraPctOrVal, setHraPctOrVal] = useState<number>(companySalaryPolicy.hraValue || 50);
  const [conveyanceVal, setConveyanceVal] = useState<number>(
    companySalaryPolicy.conveyanceMode === 'fixed' ? companySalaryPolicy.conveyanceValue : 1600
  );
  const [medicalVal, setMedicalVal] = useState<number>(
    companySalaryPolicy.medicalMode === 'fixed' ? companySalaryPolicy.medicalValue : 1250
  );

  // Custom components list
  const [customComponents, setCustomComponents] = useState<CustomCompensationField[]>([]);

  // New Custom Field Popup State
  const [newFieldName, setNewFieldName] = useState('');
  const [newFieldType, setNewFieldType] = useState<CustomCompensationField['type']>('Earning');
  const [newFieldBasis, setNewFieldBasis] = useState<CustomCompensationField['calculationBasis']>('Fixed Amount');
  const [newFieldValue, setNewFieldValue] = useState<number>(3000);
  const [newFieldTaxable, setNewFieldTaxable] = useState(true);
  const [newFieldPf, setNewFieldPf] = useState(false);
  const [newFieldEsi, setNewFieldEsi] = useState(false);
  const [newFieldIncludeCtc, setNewFieldIncludeCtc] = useState(true);

  // File Upload Ref
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Masters dynamically derived from canonical HRMS masters
  const designationMaster = Array.from(
    new Set([
      ...canonicalDesignations.map((d) => d.name),
      'Senior Electrical Hardware Engineer',
      'Lead Substation Testing Engineer',
      'Protection Relay Metrology Specialist',
      'Firmware & SCADA Lead',
      'Field Operations Supervisor',
      'NABL Quality & Calibration Incharge',
      'HR & Statutory Compliance Specialist',
      'Finance & Payroll Manager',
      'Assistant Electrical Technician',
    ])
  );

  const departmentMaster = Array.from(
    new Set([
      ...canonicalDepartments.map((d) => d.name),
      'Electrical Engineering & Lab',
      'Field Telemetry & Inspection',
      'Human Resources & Statutory',
      'Accounts, Finance & Audit',
      'Quality, NABL & Calibration',
    ])
  );

  // Restore saved draft when modal opens so previously selected branchId & fields reappear automatically
  useEffect(() => {
    if (!isOpen) return;
    try {
      const rawDraft = localStorage.getItem('zkc_hrms_employee_registration_draft');
      if (!rawDraft) return;
      const draft = JSON.parse(rawDraft);
      if (!draft || typeof draft !== 'object') return;

      if (draft.firstName !== undefined) setFirstName(draft.firstName);
      if (draft.lastName !== undefined) setLastName(draft.lastName);
      if (draft.officialEmail !== undefined) setOfficialEmail(draft.officialEmail);
      if (draft.phone !== undefined) setPhone(draft.phone);
      if (draft.gender !== undefined) setGender(draft.gender);
      if (draft.bloodGroup !== undefined) setBloodGroup(draft.bloodGroup);
      if (draft.dob !== undefined) setDob(draft.dob);
      if (draft.fatherOrMotherName !== undefined) setFatherOrMotherName(draft.fatherOrMotherName);
      if (draft.personalEmail !== undefined) setPersonalEmail(draft.personalEmail);
      if (draft.alternatePhone !== undefined) setAlternatePhone(draft.alternatePhone);
      if (draft.addressLine1 !== undefined) setAddressLine1(draft.addressLine1);
      if (draft.addressLine2 !== undefined) setAddressLine2(draft.addressLine2);
      if (draft.city !== undefined) setCity(draft.city);
      if (draft.state !== undefined) setState(draft.state);
      if (draft.district !== undefined) setDistrict(draft.district);
      if (draft.pincode !== undefined) setPincode(draft.pincode);
      if (draft.emergencyContactName !== undefined) setEmergencyContactName(draft.emergencyContactName);
      if (draft.emergencyContactRelation !== undefined) setEmergencyContactRelation(draft.emergencyContactRelation);
      if (draft.emergencyContactPhone !== undefined) setEmergencyContactPhone(draft.emergencyContactPhone);

      if (draft.designation !== undefined) setDesignation(draft.designation);
      if (draft.department !== undefined) setDepartment(draft.department);
      const restoredBranchId = draft.branchId ?? draft.branch ?? '';
      setBranch(restoredBranchId as BranchLocation | '');
      if (draft.employmentCategory === 'Provision') setEmploymentCategory('Provision');
      if (draft.joiningDate !== undefined) setJoiningDate(draft.joiningDate);
      if (draft.reportingManagerId !== undefined) {
        setReportingManagerId(draft.reportingManagerId);
        const mgr = employees.find((e) => e.id === draft.reportingManagerId);
        if (mgr) setReportingManager(mgr.fullName);
      } else if (draft.reportingManager !== undefined) {
        setReportingManager(draft.reportingManager);
        const mgr = employees.find((e) => e.fullName === draft.reportingManager);
        if (mgr) setReportingManagerId(mgr.id);
      }

      if (draft.salaryPaymentMethod === 'Bank Transfer' || draft.salaryPaymentMethod === 'Cash') {
        setSalaryPaymentMethod(draft.salaryPaymentMethod);
      } else {
        setSalaryPaymentMethod('Bank Transfer');
      }
      if (draft.bankName !== undefined) setBankName(draft.bankName);
      if (draft.accountHolderName !== undefined) setAccountHolderName(draft.accountHolderName);
      if (draft.accountNumber !== undefined) setAccountNumber(draft.accountNumber);
      if (draft.confirmAccountNumber !== undefined) setConfirmAccountNumber(draft.confirmAccountNumber);
      if (draft.ifscCode !== undefined) setIfscCode(draft.ifscCode);
      if (draft.bankBranchName !== undefined) setBankBranchName(draft.bankBranchName);
      if (draft.panNumber !== undefined) setPanNumber(draft.panNumber);
      if (draft.aadhaarNumber !== undefined) setAadhaarNumber(draft.aadhaarNumber);
      if (draft.pfApplicable !== undefined) setPfApplicable(Boolean(draft.pfApplicable));
      if (draft.pfMemberId !== undefined) setPfMemberId(draft.pfMemberId);
      if (draft.pfUanNumber !== undefined) setPfUanNumber(draft.pfUanNumber);
      if (draft.pfContributionBasis !== undefined) setPfContributionBasis(draft.pfContributionBasis);
      if (draft.pfCustomWage !== undefined) setPfCustomWage(Number(draft.pfCustomWage) || 0);
      if (draft.employeePfRate !== undefined) setEmployeePfRate(Number(draft.employeePfRate));
      if (draft.employerPfRate !== undefined) setEmployerPfRate(Number(draft.employerPfRate));
      if (draft.epsApplicable !== undefined) setEpsApplicable(Boolean(draft.epsApplicable));
      if (draft.esiApplicable !== undefined) setEsiApplicable(Boolean(draft.esiApplicable));
      if (draft.esiNumber !== undefined) setEsiNumber(draft.esiNumber);
      if (draft.ptApplicable !== undefined) setPtApplicable(Boolean(draft.ptApplicable));
      if (draft.taxRegime !== undefined) setTaxRegime(draft.taxRegime);

      if (draft.annualCtc !== undefined) setAnnualCtc(Number(draft.annualCtc));
      if (draft.monthlyCtc !== undefined) setMonthlyCtc(Number(draft.monthlyCtc));
      if (draft.currentStep && [1, 2, 3, 4].includes(Number(draft.currentStep))) {
        setCurrentStep(Number(draft.currentStep) as 1 | 2 | 3 | 4);
      }
      setIsDraftSaved(true);
    } catch {
      // Ignore malformed draft
    }
  }, [isOpen]);

  // ==========================================
  // REAL-TIME COMPENSATION BALANCING ENGINE
  // ==========================================
  // Guard: If monthlyCtc is 0, all components MUST be 0 (never leak fixed Medical/Conveyance allowances)
  const hasPositiveCtc = monthlyCtc > 0;

  // 1. Basic Salary
  const calculatedBasicMonthly = hasPositiveCtc
    ? Math.max(
        0,
        Math.round(
          basicBasis === '% of CTC'
            ? (monthlyCtc * basicPctOrVal) / 100
            : Math.min(basicPctOrVal, monthlyCtc)
        )
      )
    : 0;
  const calculatedBasicAnnual = calculatedBasicMonthly * 12;

  // 2. HRA
  const calculatedHraMonthly = hasPositiveCtc
    ? Math.max(
        0,
        Math.round(
          hraBasis === '% of Basic'
            ? (calculatedBasicMonthly * hraPctOrVal) / 100
            : Math.min(hraPctOrVal, Math.max(0, monthlyCtc - calculatedBasicMonthly))
        )
      )
    : 0;
  const calculatedHraAnnual = calculatedHraMonthly * 12;

  // 3. Conveyance & Medical (capped cleanly within remaining gross after Basic + HRA)
  const remainingAfterBasicHra = hasPositiveCtc
    ? Math.max(0, monthlyCtc - calculatedBasicMonthly - calculatedHraMonthly)
    : 0;
  const rawConv = hasPositiveCtc ? Math.max(0, Math.round(conveyanceVal || 0)) : 0;
  const rawMed = hasPositiveCtc ? Math.max(0, Math.round(medicalVal || 0)) : 0;
  const rawFixedTotal = rawConv + rawMed;
  const calculatedConvMonthly =
    rawFixedTotal > remainingAfterBasicHra && rawFixedTotal > 0
      ? Math.floor((rawConv * remainingAfterBasicHra) / rawFixedTotal)
      : rawConv;
  const calculatedMedMonthly =
    rawFixedTotal > remainingAfterBasicHra && rawFixedTotal > 0
      ? Math.max(0, remainingAfterBasicHra - calculatedConvMonthly)
      : rawMed;
  const calculatedConvAnnual = calculatedConvMonthly * 12;
  const calculatedMedAnnual = calculatedMedMonthly * 12;

  // 4. Employer Contributions — strictly driven by centralized Statutory PF/ESI Config & employee.pfApplicable
  const isEsiEligible = esiApplicable && monthlyCtc <= statutoryPayrollConfig.esiWageThreshold;
  const employerStatutoryPreview = calculateStatutoryContributions({
    basic: calculatedBasicMonthly,
    grossEarnings: monthlyCtc,
    pfApplicable,
    pfContributionBasis,
    pfWage: pfContributionBasis === 'Custom PF Wage' ? pfCustomWage : undefined,
    employeePfRate,
    employerPfRate,
    epsApplicable,
    esiApplicable: isEsiEligible,
    config: statutoryPayrollConfig,
  });

  const isPfActiveForEmployee = employerStatutoryPreview.pfApplicable;
  const employerPfMonthly = employerStatutoryPreview.pfEmployer;
  const employerPfAnnual = employerPfMonthly * 12;
  const epsEmployerMonthly = employerStatutoryPreview.epsEmployer;
  const epfEmployerShareMonthly = Math.max(0, employerPfMonthly - epsEmployerMonthly);
  const employerEsiMonthly = employerStatutoryPreview.esiEmployer;
  const employerEsiAnnual = employerEsiMonthly * 12;

  // 5. Custom components sums
  const customEarningsMonthly = customComponents
    .filter((c) => c.active && c.type === 'Earning' && c.includeInCtc)
    .reduce((sum, c) => sum + c.monthlyAmount, 0);

  // 6. Special Allowance (AUTO-BALANCING COMPONENT)
  // Monthly CTC = Basic + HRA + Conveyance + Medical + SpecialAllowance + CustomEarnings + EmployerPF + EmployerESI
  const allocatedSoFar =
    calculatedBasicMonthly +
    calculatedHraMonthly +
    calculatedConvMonthly +
    calculatedMedMonthly +
    customEarningsMonthly +
    employerPfMonthly +
    employerEsiMonthly;

  const balancingSpecialAllowanceMonthly = Math.max(0, monthlyCtc - allocatedSoFar);
  const balancingSpecialAllowanceAnnual = balancingSpecialAllowanceMonthly * 12;

  // Total Gross Salary (All Employee Earnings)
  const calculatedGrossMonthly =
    calculatedBasicMonthly +
    calculatedHraMonthly +
    calculatedConvMonthly +
    calculatedMedMonthly +
    balancingSpecialAllowanceMonthly +
    customEarningsMonthly;
  const calculatedGrossAnnual = calculatedGrossMonthly * 12;

  // Employee Deductions (Strictly employee share only — Employer PF NEVER reduces Net Salary)
  const employeeStatutoryCalc = calculateStatutoryContributions({
    basic: calculatedBasicMonthly,
    grossEarnings: calculatedGrossMonthly,
    pfApplicable,
    pfContributionBasis,
    pfWage: pfContributionBasis === 'Custom PF Wage' ? pfCustomWage : undefined,
    employeePfRate,
    employerPfRate,
    epsApplicable,
    esiApplicable: isEsiEligible,
    config: statutoryPayrollConfig,
  });

  const pfWageBaseMonthly = employeeStatutoryCalc.pfBaseWage;
  const employeePfMonthly = employeeStatutoryCalc.pfEmployee;
  const employeeEsiMonthly = employeeStatutoryCalc.esiEmployee;
  const professionalTaxMonthly =
    ptApplicable && calculatedGrossMonthly > statutoryPayrollConfig.ptThreshold
      ? statutoryPayrollConfig.ptAmount
      : 0;
  const totalDeductionsMonthly = employeePfMonthly + employeeEsiMonthly + professionalTaxMonthly;
  const netTakeHomeMonthly = Math.max(0, calculatedGrossMonthly - totalDeductionsMonthly);

  // Total Computed Monthly CTC (Gross Earnings + Employer Statutory Overheads)
  const computedMonthlyCtc = calculatedGrossMonthly + employerPfMonthly + employerEsiMonthly;
  const differenceBalance = monthlyCtc - computedMonthlyCtc;

  // Handle Annual / Monthly CTC input synchronization
  const handleAnnualCtcChange = (val: number) => {
    setAnnualCtc(val);
    setMonthlyCtc(Math.round(val / 12));
  };

  const handleMonthlyCtcChange = (val: number) => {
    setMonthlyCtc(val);
    setAnnualCtc(val * 12);
  };

  // Profile image upload handler
  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      showToast('error', 'Image size must be less than 5MB.', 'File Size Exceeded');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) {
        setProfilePhoto(event.target.result as string);
        showToast('success', 'Profile photo updated.', 'Photo Uploaded');
      }
    };
    reader.readAsDataURL(file);
  };

  // Add custom compensation field
  const handleAddCustomField = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFieldName.trim()) return;

    let monthly = newFieldValue;
    if (newFieldBasis === 'Percentage of CTC') {
      monthly = Math.round((monthlyCtc * newFieldValue) / 100);
    } else if (newFieldBasis === 'Percentage of Basic') {
      monthly = Math.round((calculatedBasicMonthly * newFieldValue) / 100);
    }

    const newField: CustomCompensationField = {
      id: `CCF-${Date.now()}`,
      name: newFieldName,
      type: newFieldType,
      calculationBasis: newFieldBasis,
      value: newFieldValue,
      monthlyAmount: monthly,
      annualAmount: monthly * 12,
      taxable: newFieldTaxable,
      pfApplicable: newFieldPf,
      esiApplicable: newFieldEsi,
      includeInCtc: newFieldIncludeCtc,
      active: true,
    };

    setCustomComponents((prev) => [...prev, newField]);
    setIsAddCompFieldOpen(false);
    setNewFieldName('');
    showToast('success', `Compensation component "${newField.name}" added.`, 'Component Added');
  };

  // Delete custom compensation field
  const handleDeleteCustomField = (id: string) => {
    setCustomComponents((prev) => prev.filter((c) => c.id !== id));
  };

  // Step Validation logic
  const validateStep = (step: number): boolean => {
    const newErrors: Record<string, string> = {};

    if (step === 1) {
      if (!firstName.trim()) newErrors.firstName = 'First Name is required.';
      if (!lastName.trim()) newErrors.lastName = 'Last Name is required.';
      if (!officialEmail.trim()) {
        newErrors.officialEmail = 'Official Email is required.';
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(officialEmail)) {
        newErrors.officialEmail = 'Enter a valid corporate email format (e.g. name@zkcindia.com).';
      } else if (employees.some((e) => e.email.toLowerCase() === officialEmail.toLowerCase())) {
        newErrors.officialEmail = 'An employee with this official email already exists.';
      }

      if (!phone.trim()) {
        newErrors.phone = 'Phone number is required.';
      } else if (!/^[0-9+\s-]{10,15}$/.test(phone)) {
        newErrors.phone = 'Enter a valid Indian phone number (+91 98450 12345).';
      }

      if (!addressLine1.trim()) newErrors.addressLine1 = 'Residential Address Line 1 is required.';
      if (!city.trim()) newErrors.city = 'City is required.';
      if (!state.trim()) newErrors.state = 'State is required.';
      if (!pincode.trim()) {
        newErrors.pincode = 'PIN Code is required.';
      } else if (!/^[1-9][0-9]{5}$/.test(pincode.replace(/\s+/g, ''))) {
        newErrors.pincode = 'Enter a valid 6-digit Indian PIN Code.';
      }
    }

    if (step === 2) {
      if (!branch || !getBranchById(branch)) {
        newErrors.branch = "Please select the employee's branch.";
      }
      if (!department.trim()) newErrors.department = 'Department is required.';
      if (!designation.trim()) newErrors.designation = 'Designation is required.';
      if (employmentCategory !== 'Provision') {
        newErrors.employmentCategory = 'Employment Type is required.';
      }
      if (!joiningDate.trim()) newErrors.joiningDate = 'Joining Date is required.';
    }

    if (step === 3) {
      if (salaryPaymentMethod !== 'Cash') {
        if (!bankName.trim()) newErrors.bankName = 'Bank Name is required.';
        if (!accountNumber.trim()) newErrors.accountNumber = 'Account Number is required.';
        if (accountNumber !== confirmAccountNumber) {
          newErrors.confirmAccountNumber = 'Account numbers do not match.';
        }
        if (!ifscCode.trim()) {
          newErrors.ifscCode = 'IFSC Code is required.';
        } else if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifscCode.toUpperCase())) {
          newErrors.ifscCode = 'Enter a valid 11-character Indian IFSC code (e.g. HDFC0000123).';
        }
      }

      if (!panNumber.trim()) {
        newErrors.panNumber = 'Income Tax PAN Number is required.';
      } else if (!/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(panNumber.toUpperCase())) {
        newErrors.panNumber = 'Enter a valid 10-character Indian PAN (e.g. ABCPS1234F).';
      }

      const cleanAadhaar = aadhaarNumber.replace(/\s+/g, '');
      if (!cleanAadhaar) {
        newErrors.aadhaarNumber = 'Aadhaar Number is required.';
      } else if (!/^\d{12}$/.test(cleanAadhaar)) {
        newErrors.aadhaarNumber = 'Aadhaar must be exactly 12 digits.';
      }
    }

    if (step === 4) {
      if (annualCtc <= 0 || monthlyCtc <= 0) {
        newErrors.ctc = 'Please enter a valid Cost to Company (CTC).';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Navigation handlers
  const handleNext = () => {
    if (validateStep(currentStep)) {
      if (currentStep < 4) {
        setCurrentStep((prev) => (prev + 1) as any);
      }
    } else {
      if (currentStep === 2 && (!branch || !getBranchById(branch))) {
        showToast('error', "Please select the employee's branch.", 'Branch Required');
      } else {
        showToast('error', 'Please resolve highlighted validation errors before proceeding.', 'Validation Required');
      }
    }
  };

  const handlePrevious = () => {
    if (currentStep > 1) {
      setCurrentStep((prev) => (prev - 1) as any);
    }
  };

  // Save Draft Handler
  const handleSaveDraft = () => {
    const nextIdNum =
      employees.reduce((max, emp) => {
        const idMatch = emp.id?.match(/(\d+)$/);
        const codeMatch = emp.employeeCode?.match(/(\d+)$/);
        return Math.max(
          max,
          idMatch ? parseInt(idMatch[1], 10) : 0,
          codeMatch ? parseInt(codeMatch[1], 10) : 0
        );
      }, 1000) + 1;
    const resolvedDept = resolveDepartmentByIdOrName(department, canonicalDepartments);
    const resolvedDesig = resolveDesignationByIdOrName(designation, canonicalDesignations);
    const draftData = {
      employeeId: `EMP-${nextIdNum}`,
      firstName,
      lastName,
      officialEmail,
      phone,
      gender,
      bloodGroup,
      dob,
      fatherOrMotherName,
      personalEmail,
      alternatePhone,
      addressLine1,
      addressLine2,
      city,
      state,
      district,
      pincode,
      emergencyContactName,
      emergencyContactRelation,
      emergencyContactPhone,
      designation,
      designationId: resolvedDesig?.id,
      department,
      departmentId: resolvedDept?.id,
      branch,
      branchId: branch,
      employmentCategory,
      joiningDate,
      reportingManagerId,
      reportingManager,
      salaryPaymentMethod,
      bankName,
      accountHolderName,
      accountNumber,
      confirmAccountNumber,
      ifscCode,
      bankBranchName,
      panNumber,
      aadhaarNumber,
      pfMemberId: pfApplicable ? pfMemberId : '',
      pfUanNumber: pfApplicable ? pfUanNumber : '',
      pfApplicable,
      pfContributionBasis,
      pfCustomWage,
      employeePfRate,
      employerPfRate,
      epsApplicable,
      esiApplicable,
      esiNumber,
      ptApplicable,
      taxRegime,
      annualCtc,
      monthlyCtc,
      currentStep,
    };
    localStorage.setItem('zkc_hrms_employee_registration_draft', JSON.stringify(draftData));
    setIsDraftSaved(true);
    showToast('info', 'Registration draft saved locally. You can resume anytime.', 'Draft Saved');
  };

  // Final Registration Submission
  const handleRegisterEmployee = () => {
    // Validate all 4 steps
    const step1Valid = validateStep(1);
    const step2Valid = validateStep(2);
    const step3Valid = validateStep(3);
    const step4Valid = validateStep(4);

    if (!step1Valid || !step2Valid || !step3Valid || !step4Valid) {
      if (!branch || !getBranchById(branch)) {
        showToast('error', "Please select the employee's branch.", 'Branch Required');
      } else {
        showToast('error', 'Please check all required fields across the 4 steps.', 'Incomplete Form');
      }
      if (!step1Valid) setCurrentStep(1);
      else if (!step2Valid) {
        validateStep(2);
        setCurrentStep(2);
      } else if (!step3Valid) {
        validateStep(3);
        setCurrentStep(3);
      } else if (!step4Valid) {
        validateStep(4);
        setCurrentStep(4);
      }
      return;
    }

    const canonicalBranch = getBranchById(branch);
    if (!canonicalBranch) {
      setErrors((prev) => ({ ...prev, branch: "Please select the employee's branch." }));
      setCurrentStep(2);
      showToast('error', "Please select the employee's branch.", 'Branch Required');
      return;
    }

    const maxExistingNum = employees.reduce((max, emp) => {
      const idMatch = emp.id?.match(/(\d+)$/);
      const codeMatch = emp.employeeCode?.match(/(\d+)$/);
      const idNum = idMatch ? parseInt(idMatch[1], 10) : 0;
      const codeNum = codeMatch ? parseInt(codeMatch[1], 10) : 0;
      return Math.max(max, idNum, codeNum);
    }, 1000);
    const nextIdNum = maxExistingNum + 1;
    const generatedEmployeeCode = `ZKC-${nextIdNum}`;
    const fullLegalName = `${firstName.trim()} ${lastName.trim()}`;
    const resolvedDept = resolveDepartmentByIdOrName(department, canonicalDepartments);
    const resolvedDesig = resolveDesignationByIdOrName(designation, canonicalDesignations);
    const resolvedManager =
      employees.find((e) => e.id === reportingManagerId) ||
      employees.find((e) => e.fullName === reportingManager);

    const newEmp: Omit<Employee, 'id'> = {
      employeeCode: generatedEmployeeCode,
      fullName: fullLegalName,
      email: officialEmail.trim(),
      phone: phone.trim(),
      designation,
      designationId: resolvedDesig?.id,
      department,
      departmentId: resolvedDept?.id,
      branch: canonicalBranch.id,
      branchId: canonicalBranch.id,
      branchName: canonicalBranch.name,
      branchMappingRequired: false,
      dateOfJoining: joiningDate,
      joiningDate,
      employmentType: employmentCategory,
      status: 'Active',
      reportingManager: resolvedManager?.fullName || reportingManager,
      reportingManagerId: resolvedManager?.id || reportingManagerId || undefined,
      avatarUrl: profilePhoto,

      // Personal & Emergency
      dob,
      gender: gender as any,
      bloodGroup,
      maritalStatus: 'Single',
      address: `${addressLine1}${addressLine2 ? ', ' + addressLine2 : ''}, ${city}, ${state} - ${pincode}`,
      emergencyContactName: emergencyContactName || 'Family Member',
      emergencyContactRelation: emergencyContactRelation || 'Next of Kin',
      emergencyContactPhone: emergencyContactPhone || phone,

      // Banking & Statutory
      salaryPaymentMethod,
      bankName: salaryPaymentMethod === 'Cash' ? bankName.trim() || 'N/A' : bankName,
      accountHolderName: accountHolderName.trim() || fullLegalName,
      accountNumber: salaryPaymentMethod === 'Cash' ? accountNumber.trim() || 'N/A' : accountNumber,
      ifscCode: salaryPaymentMethod === 'Cash' ? ifscCode.trim().toUpperCase() || 'N/A' : ifscCode.toUpperCase(),
      bankBranch: salaryPaymentMethod === 'Cash' ? bankBranchName.trim() || 'N/A' : bankBranchName.trim() || 'Bhubaneswar Main Branch',
      accountType,
      paymentMode: salaryPaymentMethod === 'Cash' ? 'Other' : 'NEFT',
      bankVerificationStatus: 'Pending',
      panNumber: panNumber.toUpperCase(),
      aadhaarNumber: aadhaarNumber.replace(/(\d{4})(\d{4})(\d{4})/, '$1 $2 $3'),
      pfApplicable,
      pfMemberId: pfApplicable ? pfMemberId.trim() : '',
      pfUanNumber: pfApplicable ? pfUanNumber.trim() : '',
      pfJoiningDate: pfApplicable ? joiningDate : '',
      pfContributionBasis,
      pfWage: pfApplicable
        ? pfContributionBasis === 'Custom PF Wage'
          ? pfCustomWage
          : pfWageBaseMonthly
        : 0,
      employeePfRate: pfApplicable ? employeePfRate : 0,
      employerPfRate: pfApplicable ? employerPfRate : 0,
      epsApplicable: pfApplicable ? epsApplicable : false,
      pfEstablishmentCode: pfApplicable ? statutoryPayrollConfig.pfEstablishmentCode : '',
      pfEffectiveFrom: pfApplicable ? joiningDate : '',
      esiNumber: esiApplicable ? esiNumber : 'N/A',

      // Compensation Breakdown
      basicSalary: calculatedBasicMonthly,
      hra: calculatedHraMonthly,
      conveyanceAllowance: calculatedConvMonthly,
      specialAllowance: balancingSpecialAllowanceMonthly,
      otherAllowances: customEarningsMonthly,
      grossSalary: calculatedGrossMonthly,
      salaryStructureConfigured: calculatedBasicMonthly > 0 && calculatedGrossMonthly > 0,

      // Enhanced Enterprise fields
      firstName,
      lastName,
      officialEmail,
      personalEmail,
      alternatePhone,
      fatherOrMotherName,
      addressLine1,
      addressLine2,
      city,
      state,
      district,
      pincode,
      country,
      esiApplicable,
      ptApplicable,
      taxRegime,
      annualCtc,
      monthlyCtc,
      medicalAllowance: calculatedMedMonthly,
      faceRegistered: Boolean(pendingFaceTemplate),
      faceTemplate: pendingFaceTemplate || undefined,
      customComponents: customComponents.map((c) => ({
        name: c.name,
        type: c.type === 'Benefit' ? 'Earning' : c.type,
        calculationBasis: c.calculationBasis,
        value: c.value,
        monthlyAmount: c.monthlyAmount,
        annualAmount: c.annualAmount,
        taxable: c.taxable,
        pfApplicable: c.pfApplicable,
        esiApplicable: c.esiApplicable,
        includeInCtc: c.includeInCtc,
      })),
    };

    const createdEmployee = addEmployee(newEmp);
    if (!createdEmployee) {
      return;
    }
    setPendingFaceTemplate(null);
    localStorage.removeItem('zkc_hrms_employee_registration_draft');
    setRegistrationSuccess(createdEmployee);
    if (onSuccess) onSuccess(createdEmployee);
    showToast('success', `${fullLegalName} registered with Code ${createdEmployee.employeeCode}.`, 'Employee Registered');
  };

  // Quick fill enterprise demo data
  const handleQuickFillDemo = () => {
    setFirstName('Aakash');
    setLastName('Venkatesh');
    setOfficialEmail('aakash.v@zkcindia.com');
    setPhone('+91 98450 77889');
    setGender('Male');
    setBloodGroup('O+');
    setDob('1994-08-12');
    setFatherOrMotherName('Venkatesh Raman');
    setPersonalEmail('aakash.v94@gmail.com');
    setAlternatePhone('+91 98450 77880');
    setAddressLine1('Plot 402, Jayadev Vihar Main Road');
    setAddressLine2('Jayadev Vihar');
    setCity('Bhubaneswar');
    setState('Odisha');
    setDistrict('Khordha');
    setPincode('751013');
    setCountry('India');
    setEmergencyContactName('Venkatesh Raman');
    setEmergencyContactRelation('Father');
    setEmergencyContactPhone('+91 98450 11223');
    setDesignation('Lead Substation Testing Engineer');
    setDepartment('Electrical Engineering & Lab');
    const activeBranches = branches.filter((b) => b.status === 'Active');
    const demoBranch = (activeBranches[0]?.id || 'LCJDV01') as BranchLocation;
    setBranch(demoBranch);
    if (employees[0]) {
      setReportingManagerId(employees[0].id);
      setReportingManager(employees[0].fullName);
    }
    setEmploymentCategory('Provision');
    setSalaryPaymentMethod('Bank Transfer');
    setBankName('HDFC Bank Ltd');
    setAccountNumber('50100456789123');
    setConfirmAccountNumber('50100456789123');
    setIfscCode('HDFC0000123');
    setBankBranchName('Jayadev Vihar Branch');
    setPanNumber('ABCPS8812F');
    setAadhaarNumber('4481 9920 6613');
    setPfApplicable(false);
    setPfMemberId('');
    setPfUanNumber('');
    setPfContributionBasis(statutoryPayrollConfig.defaultPfContributionBasis || 'Statutory Cap (₹15,000)');
    setEmployeePfRate(statutoryPayrollConfig.defaultEmployeePfRate ?? 12);
    setEmployerPfRate(statutoryPayrollConfig.defaultEmployerPfRate ?? 12);
    setEpsApplicable(statutoryPayrollConfig.defaultEpsApplicable !== false);
    setPtApplicable(true);
    setTaxRegime('New');
    handleAnnualCtcChange(960000);
    showToast('info', 'Enterprise engineer template populated across all 4 steps.', 'Demo Data Loaded');
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-5xl h-[94vh] shadow-2xl flex flex-col overflow-hidden text-slate-800 dark:text-slate-100">
        {/* ========================================================================= */}
        {/* MODAL HEADER WITH CLOSE CONFIRMATION & TITLE */}
        {/* ========================================================================= */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono tracking-widest text-blue-600 dark:text-blue-400 font-bold bg-blue-50 dark:bg-blue-950 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-800">
                ENTERPRISE REGISTRATION
              </span>
              <span className="text-xs text-slate-400">· ZKC India Workforce Master</span>
            </div>
            <h2 className="text-lg font-bold text-[#0b1329] dark:text-white mt-0.5">
              Add New Enterprise Employee
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Complete KYC, statutory PF/ESI, bank and compensation structure
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleQuickFillDemo}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:text-blue-700 hover:underline flex items-center gap-1"
            >
              <FileCheck className="w-3.5 h-3.5" />
              Quick Fill Demo
            </button>
            <button
              onClick={() => {
                if (firstName || officialEmail || phone) {
                  setShowExitConfirm(true);
                } else {
                  onClose();
                }
              }}
              className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              title="Close Modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* 4-STEP HORIZONTAL NAVIGATION */}
        {/* ========================================================================= */}
        <div className="bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 px-6 shrink-0">
          <div className="flex items-center justify-between sm:justify-start sm:gap-8 overflow-x-auto">
            {[
              { num: 1, label: '1. Personal & Contact', desc: 'KYC & Demographics' },
              { num: 2, label: '2. Role & Department', desc: 'Role & Organizational Placement' },
              { num: 3, label: '3. Bank & Statutory', desc: 'PF, ESI, PAN & Aadhaar' },
              { num: 4, label: '4. Compensation (CTC)', desc: 'Salary Balancing Engine' },
            ].map((step) => {
              const isActive = currentStep === step.num;
              const isPassed = currentStep > step.num;

              return (
                <button
                  key={step.num}
                  type="button"
                  onClick={() => {
                    if (step.num < currentStep) {
                      setCurrentStep(step.num as any);
                      return;
                    }
                    // Validate current and any intermediate steps before advancing
                    for (let s = currentStep; s < step.num; s++) {
                      if (!validateStep(s)) {
                        setCurrentStep(s as any);
                        if (s === 2 && (!branch || !getBranchById(branch))) {
                          showToast('error', "Please select the employee's branch.", 'Branch Required');
                        } else {
                          showToast('error', 'Please resolve highlighted validation errors before proceeding.', 'Validation Required');
                        }
                        return;
                      }
                    }
                    setCurrentStep(step.num as any);
                  }}
                  className={`py-3.5 border-b-2 text-xs font-bold transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                      : isPassed
                      ? 'border-transparent text-emerald-600 dark:text-emerald-400 hover:text-blue-600'
                      : 'border-transparent text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-mono ${
                      isActive
                        ? 'bg-blue-600 text-white'
                        : isPassed
                        ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                    }`}
                  >
                    {isPassed ? '✓' : step.num}
                  </span>
                  <span>{step.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* MAIN SCROLLABLE FORM BODY */}
        {/* ========================================================================= */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
          {/* SUCCESS MODAL OVERLAY */}
          {registrationSuccess && (
            <div className="p-6 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-center space-y-4 animate-in zoom-in-95">
              <div className="w-16 h-16 rounded-full bg-emerald-500 text-white flex items-center justify-center mx-auto shadow-lg">
                <Check className="w-8 h-8" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-white">
                  Employee Registered Successfully!
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Master workforce records, statutory KYC, bank mandate and CTC architecture generated.
                </p>
              </div>

              <div className="max-w-md mx-auto p-4 bg-white dark:bg-slate-900 rounded-xl border border-emerald-200 dark:border-emerald-800/80 shadow-xs text-left space-y-2 font-mono">
                <div className="flex justify-between">
                  <span className="text-slate-400 font-sans">Full Name:</span>
                  <strong className="text-slate-900 dark:text-white font-sans">{registrationSuccess.fullName}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-sans">Employee ID / Code:</span>
                  <strong className="text-emerald-600 dark:text-emerald-400">{registrationSuccess.id} · {registrationSuccess.employeeCode}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-sans">Branch:</span>
                  <strong className="text-slate-900 dark:text-white font-sans">
                    {getBranchNameById(registrationSuccess.branchId || registrationSuccess.branch, registrationSuccess.branchName)}
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-sans">Department:</span>
                  <span className="text-slate-800 dark:text-slate-200 font-sans">{registrationSuccess.department}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-sans">Designation:</span>
                  <span className="text-slate-800 dark:text-slate-200 font-sans">{registrationSuccess.designation}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 font-sans">Annual CTC:</span>
                  <strong className="text-blue-600 dark:text-blue-400">₹{(registrationSuccess.grossSalary * 12).toLocaleString('en-IN')}</strong>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const emp = registrationSuccess;
                    setRegistrationSuccess(null);
                    onClose();
                    if (emp) {
                      openDossier(emp);
                    }
                  }}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold hover:bg-slate-800 transition-colors shadow-xs flex items-center gap-2"
                >
                  <Eye className="w-4 h-4" />
                  View Employee
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const emp = registrationSuccess;
                    setRegistrationSuccess(null);
                    onClose();
                    if (emp) {
                      if (onStartOnboarding) {
                        onStartOnboarding(emp);
                      } else {
                        setActiveModule('onboarding');
                      }
                    }
                  }}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition-colors shadow-xs flex items-center gap-2"
                >
                  <FolderLock className="w-4 h-4" />
                  Start Onboarding
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRegistrationSuccess(null);
                    setFirstName('');
                    setLastName('');
                    setOfficialEmail('');
                    setPhone('');
                    setCurrentStep(1);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 font-semibold border border-blue-200 dark:border-blue-800 hover:bg-blue-100 transition-colors shadow-xs text-xs"
                >
                  + Add Another Employee
                </button>
              </div>
            </div>
          )}

          {!registrationSuccess && (
            <>
              {/* ========================================================================= */}
              {/* STEP 1: PERSONAL & CONTACT */}
              {/* ========================================================================= */}
              {currentStep === 1 && (
                <div className="space-y-6">
                  {/* Profile Photo Card */}
                  <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row items-center gap-6">
                    <div className="relative shrink-0">
                      <img
                        src={profilePhoto}
                        alt="Employee Profile"
                        className="w-24 h-24 rounded-full object-cover border-4 border-slate-100 dark:border-slate-800 shadow-md ring-2 ring-blue-500/30"
                      />
                    </div>
                    <div className="flex-1 text-center sm:text-left space-y-2">
                      <h4 className="font-bold text-sm text-[#0b1329] dark:text-white">
                        Employee Profile Photograph
                      </h4>
                      <p className="text-slate-500 dark:text-slate-400 text-xs">
                        Provide a clear passport-style portrait. You can capture live with the webcam camera or upload JPG/PNG/WebP.
                      </p>
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => setIsCameraOpen(true)}
                          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold flex items-center gap-2 shadow-xs transition-colors"
                        >
                          <Camera className="w-4 h-4" />
                          Take Photo with Camera
                        </button>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold flex items-center gap-2 border border-slate-300 dark:border-slate-700 transition-colors"
                        >
                          <Upload className="w-4 h-4" />
                          Upload Image File
                        </button>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/png, image/jpeg, image/jpg, image/webp"
                          className="hidden"
                          onChange={handlePhotoUpload}
                        />
                      </div>

                      {/* Biometric Face Registration (stored separately from profile display photo) */}
                      <div className="pt-2.5 mt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-center sm:justify-between gap-3">
                        <div className="flex items-center gap-2 text-xs">
                          {pendingFaceTemplate ? (
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1.5">
                              <UserCheck className="w-4 h-4" />
                              Face Registered ✓
                            </span>
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400">
                              Face Verification Reference: Not registered
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setIsFaceRegisterOpen(true)}
                          className="px-3.5 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
                        >
                          <ScanFace className="w-3.5 h-3.5" />
                          {pendingFaceTemplate ? 'Retake / Update Face' : 'Register Face'}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Personal Information (2-Column Grid) */}
                  <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
                    <h4 className="font-bold text-sm text-[#0b1329] dark:text-white flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                      <User className="w-4 h-4 text-blue-600" />
                      Personal Information
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* First Name */}
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          First Name <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={firstName}
                          onChange={(e) => setFirstName(e.target.value)}
                          placeholder="e.g. Aakash"
                          className={`w-full px-3.5 py-2.5 rounded-xl border bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${
                            errors.firstName
                              ? 'border-rose-400 focus:ring-rose-400'
                              : 'border-slate-200 dark:border-slate-700 focus:ring-blue-500'
                          }`}
                        />
                        {errors.firstName && (
                          <p className="text-rose-500 text-[11px] mt-1">{errors.firstName}</p>
                        )}
                      </div>

                      {/* Last Name */}
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Last Name <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={lastName}
                          onChange={(e) => setLastName(e.target.value)}
                          placeholder="e.g. Venkatesh"
                          className={`w-full px-3.5 py-2.5 rounded-xl border bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${
                            errors.lastName
                              ? 'border-rose-400 focus:ring-rose-400'
                              : 'border-slate-200 dark:border-slate-700 focus:ring-blue-500'
                          }`}
                        />
                        {errors.lastName && (
                          <p className="text-rose-500 text-[11px] mt-1">{errors.lastName}</p>
                        )}
                      </div>

                      {/* Official Email */}
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Official Corporate Email <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="email"
                          required
                          value={officialEmail}
                          onChange={(e) => setOfficialEmail(e.target.value)}
                          placeholder="name@zkcindia.com"
                          className={`w-full px-3.5 py-2.5 rounded-xl border bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 ${
                            errors.officialEmail
                              ? 'border-rose-400 focus:ring-rose-400'
                              : 'border-slate-200 dark:border-slate-700 focus:ring-blue-500'
                          }`}
                        />
                        {errors.officialEmail && (
                          <p className="text-rose-500 text-[11px] mt-1">{errors.officialEmail}</p>
                        )}
                      </div>

                      {/* Phone Number */}
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Primary Phone Number <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="+91 98450 12345"
                          className={`w-full px-3.5 py-2.5 rounded-xl border bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-2 ${
                            errors.phone
                              ? 'border-rose-400 focus:ring-rose-400'
                              : 'border-slate-200 dark:border-slate-700 focus:ring-blue-500'
                          }`}
                        />
                        {errors.phone && (
                          <p className="text-rose-500 text-[11px] mt-1">{errors.phone}</p>
                        )}
                      </div>

                      {/* Gender */}
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Gender
                        </label>
                        <select
                          value={gender}
                          onChange={(e) => setGender(e.target.value as any)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white"
                        >
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                          <option value="Prefer not to say">Prefer not to say</option>
                        </select>
                      </div>

                      {/* Blood Group */}
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Blood Group
                        </label>
                        <select
                          value={bloodGroup}
                          onChange={(e) => setBloodGroup(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono"
                        >
                          <option value="A+">A+</option>
                          <option value="A-">A-</option>
                          <option value="B+">B+</option>
                          <option value="B-">B-</option>
                          <option value="AB+">AB+</option>
                          <option value="AB-">AB-</option>
                          <option value="O+">O+</option>
                          <option value="O-">O-</option>
                        </select>
                      </div>

                      {/* Date of Birth */}
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Date of Birth
                        </label>
                        <input
                          type="date"
                          value={dob}
                          onChange={(e) => setDob(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono"
                        />
                      </div>

                      {/* Father / Mother Name */}
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Father's / Mother's Name
                        </label>
                        <input
                          type="text"
                          value={fatherOrMotherName}
                          onChange={(e) => setFatherOrMotherName(e.target.value)}
                          placeholder="e.g. Raman Venkatesh"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white"
                        />
                      </div>

                      {/* Personal Email */}
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Personal Email
                        </label>
                        <input
                          type="email"
                          value={personalEmail}
                          onChange={(e) => setPersonalEmail(e.target.value)}
                          placeholder="personal@gmail.com"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white"
                        />
                      </div>

                      {/* Alternate Phone */}
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Alternate Phone Number
                        </label>
                        <input
                          type="text"
                          value={alternatePhone}
                          onChange={(e) => setAlternatePhone(e.target.value)}
                          placeholder="+91 98450 99887"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Residential Address Section */}
                  <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
                    <h4 className="font-bold text-sm text-[#0b1329] dark:text-white flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                      <MapPin className="w-4 h-4 text-blue-600" />
                      Residential Address
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Address Line 1 <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={addressLine1}
                          onChange={(e) => setAddressLine1(e.target.value)}
                          placeholder="House / Flat / Building No, Street Name"
                          className={`w-full px-3.5 py-2.5 rounded-xl border bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white ${
                            errors.addressLine1 ? 'border-rose-400' : 'border-slate-200 dark:border-slate-700'
                          }`}
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Address Line 2
                        </label>
                        <input
                          type="text"
                          value={addressLine2}
                          onChange={(e) => setAddressLine2(e.target.value)}
                          placeholder="Area, Landmark, Sector"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          City <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="e.g. Bhubaneswar"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          State <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={state}
                          onChange={(e) => setState(e.target.value)}
                          placeholder="e.g. Odisha"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          District
                        </label>
                        <input
                          type="text"
                          value={district}
                          onChange={(e) => setDistrict(e.target.value)}
                          placeholder="e.g. Khordha"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          PIN Code (India) <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={pincode}
                          onChange={(e) => setPincode(e.target.value)}
                          placeholder="e.g. 751013"
                          className={`w-full px-3.5 py-2.5 rounded-xl border font-mono bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white ${
                            errors.pincode ? 'border-rose-400' : 'border-slate-200 dark:border-slate-700'
                          }`}
                        />
                        {errors.pincode && (
                          <p className="text-rose-500 text-[11px] mt-1">{errors.pincode}</p>
                        )}
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Country
                        </label>
                        <input
                          type="text"
                          disabled
                          value={country}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-semibold"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Emergency Contact */}
                  <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
                    <h4 className="font-bold text-sm text-[#0b1329] dark:text-white flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                      <Shield className="w-4 h-4 text-emerald-600" />
                      Emergency Contact Details
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Emergency Contact Name
                        </label>
                        <input
                          type="text"
                          value={emergencyContactName}
                          onChange={(e) => setEmergencyContactName(e.target.value)}
                          placeholder="e.g. Venkatesh Raman"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Relationship
                        </label>
                        <select
                          value={emergencyContactRelation}
                          onChange={(e) => setEmergencyContactRelation(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white"
                        >
                          <option value="Father">Father</option>
                          <option value="Mother">Mother</option>
                          <option value="Spouse">Spouse</option>
                          <option value="Sibling">Sibling</option>
                          <option value="Guardian">Guardian</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Emergency Contact Phone
                        </label>
                        <input
                          type="text"
                          value={emergencyContactPhone}
                          onChange={(e) => setEmergencyContactPhone(e.target.value)}
                          placeholder="+91 98450 11223"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ========================================================================= */}
              {/* STEP 2: ROLE & DEPARTMENT */}
              {/* ========================================================================= */}
              {currentStep === 2 && (
                <div className="space-y-6">
                  <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
                    <h4 className="font-bold text-sm text-[#0b1329] dark:text-white flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                      <Briefcase className="w-4 h-4 text-blue-600" />
                      Role, Department &amp; Organizational Placement
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Department */}
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Department <span className="text-rose-500">*</span>
                        </label>
                        <select
                          value={department}
                          onChange={(e) => {
                            setDepartment(e.target.value);
                            if (e.target.value && errors.department) {
                              setErrors((prev) => {
                                const next = { ...prev };
                                delete next.department;
                                return next;
                              });
                            }
                          }}
                          className={`w-full px-3.5 py-2.5 rounded-xl border bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${
                            errors.department
                              ? 'border-rose-400 focus:ring-rose-400'
                              : 'border-slate-200 dark:border-slate-700 focus:ring-blue-500'
                          }`}
                        >
                          <option value="">Select Department</option>
                          {departmentMaster.map((d) => (
                            <option key={d} value={d}>
                              {d}
                            </option>
                          ))}
                        </select>
                        {errors.department && (
                          <p className="text-rose-500 text-[11px] mt-1">{errors.department}</p>
                        )}
                      </div>

                      {/* Designation */}
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Designation <span className="text-rose-500">*</span>
                        </label>
                        <input
                          list="designations-list"
                          type="text"
                          required
                          value={designation}
                          onChange={(e) => {
                            setDesignation(e.target.value);
                            if (e.target.value && errors.designation) {
                              setErrors((prev) => {
                                const next = { ...prev };
                                delete next.designation;
                                return next;
                              });
                            }
                          }}
                          placeholder="Select or enter designation..."
                          className={`w-full px-3.5 py-2.5 rounded-xl border bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${
                            errors.designation
                              ? 'border-rose-400 focus:ring-rose-400'
                              : 'border-slate-200 dark:border-slate-700 focus:ring-blue-500'
                          }`}
                        />
                        <datalist id="designations-list">
                          {designationMaster.map((d) => (
                            <option key={d} value={d} />
                          ))}
                        </datalist>
                        {errors.designation && (
                          <p className="text-rose-500 text-[11px] mt-1">{errors.designation}</p>
                        )}
                      </div>

                      {/* Branch * */}
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Branch <span className="text-rose-500">*</span>
                        </label>
                        <select
                          aria-label="Branch"
                          value={branch}
                          onChange={(e) => {
                            const nextBranchId = e.target.value as BranchLocation | '';
                            setBranch(nextBranchId);
                            if (nextBranchId && errors.branch) {
                              setErrors((prev) => {
                                const next = { ...prev };
                                delete next.branch;
                                return next;
                              });
                            }
                          }}
                          className={`w-full px-3.5 py-2.5 rounded-xl border bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${
                            errors.branch
                              ? 'border-rose-400 focus:ring-rose-400'
                              : 'border-slate-200 dark:border-slate-700 focus:ring-blue-500'
                          }`}
                        >
                          <option value="">Select Branch</option>
                          {branches
                            .filter((b) => b.status === 'Active')
                            .map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.name} ({b.code}) — {b.state}
                              </option>
                            ))}
                        </select>
                        {errors.branch && (
                          <p className="text-rose-500 text-[11px] mt-1">{errors.branch}</p>
                        )}
                      </div>

                      {/* Reporting Manager */}
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Reporting Manager
                        </label>
                        <select
                          value={reportingManagerId}
                          onChange={(e) => {
                            const mgrId = e.target.value;
                            setReportingManagerId(mgrId);
                            const mgrObj = employees.find((emp) => emp.id === mgrId);
                            if (mgrObj) setReportingManager(mgrObj.fullName);
                          }}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white"
                        >
                          {employees.map((emp) => (
                            <option key={emp.id} value={emp.id}>
                              {emp.fullName} ({emp.employeeCode}) — {emp.designation} [{getBranchNameById(emp.branchId || emp.branch, emp.branchName)}]
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Employment Type * */}
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Employment Type <span className="text-rose-500">*</span>
                        </label>
                        <select
                          aria-label="Employment Type"
                          value={employmentCategory}
                          onChange={(e) => {
                            setEmploymentCategory(e.target.value as 'Provision');
                            if (e.target.value && errors.employmentCategory) {
                              setErrors((prev) => {
                                const next = { ...prev };
                                delete next.employmentCategory;
                                return next;
                              });
                            }
                          }}
                          className={`w-full px-3.5 py-2.5 rounded-xl border bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white focus:outline-none focus:ring-2 ${
                            errors.employmentCategory
                              ? 'border-rose-400 focus:ring-rose-400'
                              : 'border-slate-200 dark:border-slate-700 focus:ring-blue-500'
                          }`}
                        >
                          {ONBOARDING_EMPLOYMENT_TYPE_OPTIONS.map((option) => (
                            <option key={option} value={option}>
                              {option}
                            </option>
                          ))}
                        </select>
                        {errors.employmentCategory && (
                          <p className="text-rose-500 text-[11px] mt-1">{errors.employmentCategory}</p>
                        )}
                      </div>

                      {/* Joining Date * */}
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Joining Date <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="date"
                          required
                          value={joiningDate}
                          onChange={(e) => {
                            setJoiningDate(e.target.value);
                            if (e.target.value && errors.joiningDate) {
                              setErrors((prev) => {
                                const next = { ...prev };
                                delete next.joiningDate;
                                return next;
                              });
                            }
                          }}
                          className={`w-full px-3.5 py-2.5 rounded-xl border bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono ${
                            errors.joiningDate ? 'border-rose-400' : 'border-slate-200 dark:border-slate-700'
                          }`}
                        />
                        {errors.joiningDate && (
                          <p className="text-rose-500 text-[11px] mt-1">{errors.joiningDate}</p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ========================================================================= */}
              {/* STEP 3: BANK & STATUTORY */}
              {/* ========================================================================= */}
              {currentStep === 3 && (
                <div className="space-y-6">
                  {/* Bank Salary Account */}
                  <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
                    <h4 className="font-bold text-sm text-[#0b1329] dark:text-white flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                      <CreditCard className="w-4 h-4 text-blue-600" />
                      Bank Salary Account Mandate
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Salary Payment Method <span className="text-rose-500">*</span>
                        </label>
                        <select
                          value={salaryPaymentMethod}
                          onChange={(e) =>
                            setSalaryPaymentMethod(e.target.value as 'Bank Transfer' | 'Cash')
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-semibold"
                        >
                          {ONBOARDING_SALARY_PAYMENT_METHODS.map((method) => (
                            <option key={method} value={method}>
                              {method}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="flex items-end">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 pb-1">
                          {salaryPaymentMethod === 'Cash'
                            ? 'Bank details are optional for Cash salary employees. Payroll disbursements will issue Cash Receipts.'
                            : 'Default salary channel. Detailed transfer modes are managed in Salary Payments.'}
                        </p>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Bank Name {salaryPaymentMethod === 'Cash' ? '(Optional)' : <span className="text-rose-500">*</span>}
                        </label>
                        <input
                          type="text"
                          required={salaryPaymentMethod !== 'Cash'}
                          value={bankName}
                          onChange={(e) => setBankName(e.target.value)}
                          placeholder="e.g. HDFC Bank Ltd"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Bank Branch Name
                        </label>
                        <input
                          type="text"
                          value={bankBranchName}
                          onChange={(e) => setBankBranchName(e.target.value)}
                          placeholder="e.g. Bhubaneswar Main Branch"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Account Number {salaryPaymentMethod === 'Cash' ? '(Optional)' : <span className="text-rose-500">*</span>}
                        </label>
                        <input
                          type="password"
                          required={salaryPaymentMethod !== 'Cash'}
                          value={accountNumber}
                          onChange={(e) => setAccountNumber(e.target.value)}
                          placeholder="Bank Account Number"
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Confirm Account Number {salaryPaymentMethod === 'Cash' ? '(Optional)' : <span className="text-rose-500">*</span>}
                        </label>
                        <input
                          type="text"
                          required={salaryPaymentMethod !== 'Cash'}
                          value={confirmAccountNumber}
                          onChange={(e) => setConfirmAccountNumber(e.target.value)}
                          placeholder="Re-enter Bank Account Number"
                          className={`w-full px-3.5 py-2.5 rounded-xl border font-mono bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white ${
                            errors.confirmAccountNumber ? 'border-rose-400' : 'border-slate-200 dark:border-slate-700'
                          }`}
                        />
                        {errors.confirmAccountNumber && (
                          <p className="text-rose-500 text-[11px] mt-1">{errors.confirmAccountNumber}</p>
                        )}
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Account Holder Name
                        </label>
                        <input
                          type="text"
                          value={accountHolderName}
                          onChange={(e) => setAccountHolderName(e.target.value)}
                          placeholder={`${firstName} ${lastName}`.trim() || 'Account Holder Legal Name'}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          IFSC Code {salaryPaymentMethod === 'Cash' ? '(Optional)' : <span className="text-rose-500">*</span>}
                        </label>
                        <input
                          type="text"
                          required={salaryPaymentMethod !== 'Cash'}
                          value={ifscCode}
                          onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                          placeholder="e.g. HDFC0000123"
                          className={`w-full px-3.5 py-2.5 rounded-xl border font-mono uppercase bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white ${
                            errors.ifscCode ? 'border-rose-400' : 'border-slate-200 dark:border-slate-700'
                          }`}
                        />
                        {errors.ifscCode && (
                          <p className="text-rose-500 text-[11px] mt-1">{errors.ifscCode}</p>
                        )}
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Account Type
                        </label>
                        <select
                          value={accountType}
                          onChange={(e) =>
                            setAccountType(
                              e.target.value as 'Salary Account' | 'Savings Account' | 'Current Account'
                            )
                          }
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white"
                        >
                          <option value="Salary Account">Salary Account</option>
                          <option value="Savings Account">Savings Account</option>
                          <option value="Current Account">Current Account</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Indian Statutory Compliance IDs */}
                  <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
                    <h4 className="font-bold text-sm text-[#0b1329] dark:text-white flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
                      <FileCheck className="w-4 h-4 text-emerald-600" />
                      Indian Statutory Compliance & EPFO/ESIC Identifiers
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Income Tax PAN */}
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Income Tax PAN Number <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={panNumber}
                          onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                          placeholder="e.g. ABCPS1234F"
                          className={`w-full px-3.5 py-2.5 rounded-xl border font-mono uppercase bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white ${
                            errors.panNumber ? 'border-rose-400' : 'border-slate-200 dark:border-slate-700'
                          }`}
                        />
                        {errors.panNumber && (
                          <p className="text-rose-500 text-[11px] mt-1">{errors.panNumber}</p>
                        )}
                      </div>

                      {/* Aadhaar (12 Digits) */}
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Aadhaar Number (12 Digits) <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          value={aadhaarNumber}
                          onChange={(e) => setAadhaarNumber(e.target.value)}
                          placeholder="4481 9920 6613"
                          className={`w-full px-3.5 py-2.5 rounded-xl border font-mono bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white ${
                            errors.aadhaarNumber ? 'border-rose-400' : 'border-slate-200 dark:border-slate-700'
                          }`}
                        />
                        {errors.aadhaarNumber && (
                          <p className="text-rose-500 text-[11px] mt-1">{errors.aadhaarNumber}</p>
                        )}
                      </div>

                      {/* PF Applicable? (Optional — Defaults to No) */}
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          PF Applicable?
                        </label>
                        <select
                          value={pfApplicable ? 'yes' : 'no'}
                          onChange={(e) => {
                            const nextApplicable = e.target.value === 'yes';
                            setPfApplicable(nextApplicable);
                            if (nextApplicable) {
                              setPfContributionBasis(
                                statutoryPayrollConfig.defaultPfContributionBasis || 'Statutory Cap (₹15,000)'
                              );
                              setEmployeePfRate(statutoryPayrollConfig.defaultEmployeePfRate ?? 12);
                              setEmployerPfRate(statutoryPayrollConfig.defaultEmployerPfRate ?? 12);
                              setEpsApplicable(statutoryPayrollConfig.defaultEpsApplicable !== false);
                            } else {
                              setPfMemberId('');
                              setPfUanNumber('');
                            }
                          }}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-semibold"
                        >
                          <option value="no">No</option>
                          <option value="yes">Yes</option>
                        </select>
                      </div>

                      <div className="flex items-end">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 pb-1">
                          {pfApplicable
                            ? statutoryPayrollConfig.pfActive === false
                              ? 'Company statutory PF rule is currently Inactive in System Settings (PF ₹0 until activated).'
                              : `Statutory PF Rule: Emp ${employeePfRate}% / Er ${employerPfRate}% · Wage Ceiling ₹${statutoryPayrollConfig.pfWageCap.toLocaleString('en-IN')} · Effective ${statutoryPayrollConfig.pfEffectiveDate}.`
                            : 'PF is optional and not applicable for this employee. Employee PF = ₹0 and Employer PF = ₹0.'}
                        </p>
                      </div>

                      {/* PF Fields — Shown & Enabled ONLY when PF Applicable = Yes */}
                      {pfApplicable && (
                        <>
                          {/* PF Member ID */}
                          <div>
                            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              Provident Fund (PF) Member ID
                            </label>
                            <input
                              type="text"
                              value={pfMemberId}
                              onChange={(e) => setPfMemberId(e.target.value)}
                              placeholder="e.g. KN/BNG/0049182/000/7857"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono"
                            />
                          </div>

                          {/* UAN */}
                          <div>
                            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              UAN (Universal Account Number)
                            </label>
                            <input
                              type="text"
                              value={pfUanNumber}
                              onChange={(e) => setPfUanNumber(e.target.value)}
                              placeholder="12-digit EPFO UAN"
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono"
                            />
                          </div>

                          {/* PF Contribution Wage Base */}
                          <div>
                            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              PF Wage / Contribution Basis
                            </label>
                            <select
                              value={pfContributionBasis}
                              onChange={(e) => setPfContributionBasis(e.target.value as PfContributionBasis)}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white"
                            >
                              <option value="Statutory Cap (₹15,000)">
                                Statutory Cap (₹{statutoryPayrollConfig.pfWageCap.toLocaleString('en-IN')})
                              </option>
                              <option value="Basic">
                                Basic Salary {statutoryPayrollConfig.pfWageCeilingEnabled ? `(Capped at ₹${statutoryPayrollConfig.pfWageCap.toLocaleString('en-IN')})` : '(Uncapped)'}
                              </option>
                              <option value="Custom PF Wage">Custom PF Wage</option>
                            </select>
                          </div>

                          {/* Custom PF Wage or EPS Split */}
                          {pfContributionBasis === 'Custom PF Wage' ? (
                            <div>
                              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                Custom PF Wage Base (₹ / month)
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="500"
                                value={pfCustomWage}
                                onChange={(e) => setPfCustomWage(Math.max(0, Number(e.target.value) || 0))}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono"
                              />
                            </div>
                          ) : (
                            <div>
                              <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                Employer EPS Pension Split ({statutoryPayrollConfig.epsRate}%)
                              </label>
                              <select
                                value={epsApplicable ? 'yes' : 'no'}
                                onChange={(e) => setEpsApplicable(e.target.value === 'yes')}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white"
                              >
                                <option value="yes">Yes (EPS + EPF Split)</option>
                                <option value="no">No (Full Employer EPF)</option>
                              </select>
                            </div>
                          )}

                          {/* Employee & Employer PF Rates (pre-populated from centralized statutory config) */}
                          <div>
                            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              Employee PF Rate (%)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              max="100"
                              value={employeePfRate}
                              onChange={(e) => setEmployeePfRate(Math.max(0, Number(e.target.value) || 0))}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono"
                            />
                          </div>

                          <div>
                            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                              Employer PF Rate (%)
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              max="100"
                              value={employerPfRate}
                              onChange={(e) => setEmployerPfRate(Math.max(0, Number(e.target.value) || 0))}
                              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono"
                            />
                          </div>
                        </>
                      )}

                      {/* ESI Applicable Toggle */}
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          ESI Applicable?
                        </label>
                        <div className="flex items-center gap-4 py-2">
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="radio"
                              name="esiApp"
                              checked={esiApplicable}
                              onChange={() => setEsiApplicable(true)}
                              className="text-blue-600 focus:ring-blue-500"
                            />
                            <span>Yes (Applicable under ₹21,000 gross)</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="radio"
                              name="esiApp"
                              checked={!esiApplicable}
                              onChange={() => setEsiApplicable(false)}
                              className="text-blue-600 focus:ring-blue-500"
                            />
                            <span>No</span>
                          </label>
                        </div>
                      </div>

                      {/* ESI Number if applicable */}
                      {esiApplicable && (
                        <div>
                          <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            ESI Insurance Number (17 digits)
                          </label>
                          <input
                            type="text"
                            value={esiNumber}
                            onChange={(e) => setEsiNumber(e.target.value)}
                            placeholder="51000987650001"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono"
                          />
                        </div>
                      )}

                      {/* Tax Regime */}
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Income Tax Regime
                        </label>
                        <select
                          value={taxRegime}
                          onChange={(e) => setTaxRegime(e.target.value as any)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white"
                        >
                          <option value="New">New Tax Regime (Section 115BAC — Default)</option>
                          <option value="Old">Old Tax Regime (With 80C/80D Exemptions)</option>
                        </select>
                      </div>

                      {/* PT Applicable */}
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Professional Tax (PT)
                        </label>
                        <select
                          value={ptApplicable ? 'yes' : 'no'}
                          onChange={(e) => setPtApplicable(e.target.value === 'yes')}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white"
                        >
                          <option value="yes">Applicable (Standard ₹200 / month)</option>
                          <option value="no">Exempt</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ========================================================================= */}
              {/* STEP 4: COMPENSATION (CTC) ARCHITECTURE & BALANCING ENGINE */}
              {/* ========================================================================= */}
              {currentStep === 4 && (
                <div className="space-y-6">
                  {/* Blue/Dark-Blue Gradient Information Panel */}
                  <div className="rounded-2xl p-6 bg-gradient-to-r from-[#0b1329] via-[#0f1d40] to-[#0b1329] text-white border border-slate-800 shadow-xl flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                    <div>
                      <span className="text-[10px] font-mono tracking-widest text-blue-400 font-bold bg-blue-950/80 px-2.5 py-1 rounded border border-blue-800">
                        COMPENSATION & CTC CONFIGURATOR
                      </span>
                      <h3 className="text-xl font-bold tracking-tight text-white mt-2">
                        Manual Salary Percentage & Component Architecture
                      </h3>
                      <p className="text-xs text-slate-300 mt-1 max-w-xl">
                        Enter manual percentages, select custom calculation bases, and configure dynamic custom fields.
                      </p>
                      <button
                        type="button"
                        onClick={() => setIsAddCompFieldOpen(true)}
                        className="mt-4 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs flex items-center gap-2 shadow-md transition-colors"
                      >
                        <Plus className="w-4 h-4" />
                        + Add Compensation Field
                      </button>
                    </div>

                    {/* CTC Summary Widget */}
                    <div className="bg-slate-900/90 p-5 rounded-2xl border border-slate-700/80 text-right min-w-[240px] shrink-0 shadow-lg">
                      <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block">
                        Annual Cost to Company (CTC)
                      </span>
                      <div className="text-2xl font-bold font-mono text-emerald-400 mt-0.5">
                        ₹ {annualCtc.toLocaleString('en-IN')}
                      </div>
                      <div className="text-xs text-slate-300 font-mono mt-1 pt-2 border-t border-slate-800">
                        Monthly CTC: <strong className="text-white">₹{monthlyCtc.toLocaleString('en-IN')}</strong>
                      </div>
                    </div>
                  </div>

                  {/* Real-time Status Banner / Salary Balancing Engine */}
                  <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span className="font-semibold text-slate-900 dark:text-white">
                        Salary Structure Balanced. Balancing Special Allowance:{' '}
                        <strong className="font-mono text-blue-700 dark:text-blue-300">
                          ₹{balancingSpecialAllowanceMonthly.toLocaleString('en-IN', { minimumFractionDigits: 2 })} / month.
                        </strong>
                      </span>
                    </div>

                    <div className="flex items-center gap-4 font-mono text-[11px]">
                      <span>Gross: ₹{calculatedGrossMonthly.toLocaleString('en-IN')}</span>
                      <span>Deductions: ₹{totalDeductionsMonthly.toLocaleString('en-IN')}</span>
                      <span className="text-emerald-600 font-bold">Net: ₹{netTakeHomeMonthly.toLocaleString('en-IN')}</span>
                    </div>
                  </div>

                  {/* CTC Input Controller */}
                  <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
                    <h4 className="font-bold text-sm text-[#0b1329] dark:text-white">
                      Baseline CTC Configuration
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Annual CTC (₹)
                        </label>
                        <input
                          type="number"
                          step="1000"
                          value={annualCtc}
                          onChange={(e) => handleAnnualCtcChange(parseFloat(e.target.value) || 0)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono text-base font-bold"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Monthly CTC (₹)
                        </label>
                        <input
                          type="number"
                          step="100"
                          value={monthlyCtc}
                          onChange={(e) => handleMonthlyCtcChange(parseFloat(e.target.value) || 0)}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-900 dark:text-white font-mono text-base font-bold"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Core Earnings Table */}
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
                    <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                      <div>
                        <h4 className="font-bold text-sm text-[#0b1329] dark:text-white">
                          1. CORE EARNINGS COMPONENTS & CALCULATION BASIS
                        </h4>
                        <p className="text-slate-500 text-[11px]">
                          {isPfActiveForEmployee
                            ? `PF Applicable (${employeePfRate}% Emp / ${employerPfRate}% Er on ₹${pfWageBaseMonthly.toLocaleString('en-IN')} PF wage)`
                            : 'PF Not Applicable (₹0 PF deduction / ₹0 Employer PF) · Dynamic salary breakdown'}
                        </p>
                      </div>
                      <span className="text-[10px] font-mono text-blue-600 bg-blue-50 dark:bg-blue-950 px-2.5 py-1 rounded border border-blue-200 dark:border-blue-900 font-bold">
                        {isPfActiveForEmployee ? 'PF Enabled' : 'PF Not Applicable'}
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400">
                            <th className="p-3 font-semibold">Component</th>
                            <th className="p-3 font-semibold">Calculation Basis</th>
                            <th className="p-3 font-semibold">Manual Value</th>
                            <th className="p-3 font-semibold">Calculated Monthly Amount</th>
                            <th className="p-3 font-semibold">Annualized Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono">
                          {/* Basic Salary */}
                          <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                            <td className="p-3 font-sans font-bold text-slate-900 dark:text-white">
                              Basic Salary
                            </td>
                            <td className="p-3 font-sans">
                              <select
                                value={basicBasis}
                                onChange={(e) => setBasicBasis(e.target.value as any)}
                                className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                              >
                                <option value="% of CTC">% of CTC</option>
                                <option value="Fixed Amount">Fixed Amount</option>
                              </select>
                            </td>
                            <td className="p-3">
                              <input
                                type="number"
                                value={basicPctOrVal}
                                onChange={(e) => setBasicPctOrVal(parseFloat(e.target.value) || 0)}
                                className="w-20 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
                              />
                              <span className="ml-1 text-slate-500 font-sans">{basicBasis === '% of CTC' ? '%' : '₹'}</span>
                            </td>
                            <td className="p-3 font-bold text-slate-900 dark:text-white">
                              ₹ {calculatedBasicMonthly.toLocaleString('en-IN')}
                            </td>
                            <td className="p-3 text-slate-600 dark:text-slate-400">
                              ₹ {calculatedBasicAnnual.toLocaleString('en-IN')}
                            </td>
                          </tr>

                          {/* House Rent Allowance (HRA) */}
                          <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                            <td className="p-3 font-sans font-bold text-slate-900 dark:text-white">
                              House Rent Allowance (HRA)
                            </td>
                            <td className="p-3 font-sans">
                              <select
                                value={hraBasis}
                                onChange={(e) => setHraBasis(e.target.value as any)}
                                className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                              >
                                <option value="% of Basic">% of Basic</option>
                                <option value="Fixed Amount">Fixed Amount</option>
                              </select>
                            </td>
                            <td className="p-3">
                              <input
                                type="number"
                                value={hraPctOrVal}
                                onChange={(e) => setHraPctOrVal(parseFloat(e.target.value) || 0)}
                                className="w-20 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
                              />
                              <span className="ml-1 text-slate-500 font-sans">{hraBasis === '% of Basic' ? '%' : '₹'}</span>
                            </td>
                            <td className="p-3 font-bold text-slate-900 dark:text-white">
                              ₹ {calculatedHraMonthly.toLocaleString('en-IN')}
                            </td>
                            <td className="p-3 text-slate-600 dark:text-slate-400">
                              ₹ {calculatedHraAnnual.toLocaleString('en-IN')}
                            </td>
                          </tr>

                          {/* Conveyance Allowance */}
                          <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                            <td className="p-3 font-sans font-bold text-slate-900 dark:text-white">
                              Conveyance Allowance
                            </td>
                            <td className="p-3 font-sans text-slate-500">Fixed Amount</td>
                            <td className="p-3">
                              <input
                                type="number"
                                value={conveyanceVal}
                                onChange={(e) => setConveyanceVal(parseFloat(e.target.value) || 0)}
                                className="w-24 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
                              />
                              <span className="ml-1 text-slate-500 font-sans">₹</span>
                            </td>
                            <td className="p-3 font-bold text-slate-900 dark:text-white">
                              ₹ {calculatedConvMonthly.toLocaleString('en-IN')}
                            </td>
                            <td className="p-3 text-slate-600 dark:text-slate-400">
                              ₹ {calculatedConvAnnual.toLocaleString('en-IN')}
                            </td>
                          </tr>

                          {/* Medical Allowance */}
                          <tr className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                            <td className="p-3 font-sans font-bold text-slate-900 dark:text-white">
                              Medical Allowance
                            </td>
                            <td className="p-3 font-sans text-slate-500">Fixed Amount</td>
                            <td className="p-3">
                              <input
                                type="number"
                                value={medicalVal}
                                onChange={(e) => setMedicalVal(parseFloat(e.target.value) || 0)}
                                className="w-24 px-2 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-xs"
                              />
                              <span className="ml-1 text-slate-500 font-sans">₹</span>
                            </td>
                            <td className="p-3 font-bold text-slate-900 dark:text-white">
                              ₹ {calculatedMedMonthly.toLocaleString('en-IN')}
                            </td>
                            <td className="p-3 text-slate-600 dark:text-slate-400">
                              ₹ {calculatedMedAnnual.toLocaleString('en-IN')}
                            </td>
                          </tr>

                          {/* Special Allowance (Auto Balance) */}
                          <tr className="bg-blue-50/40 dark:bg-blue-950/20 font-bold">
                            <td className="p-3 font-sans text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                              <span>Special Allowance</span>
                              <span className="text-[10px] bg-blue-100 dark:bg-blue-900 px-1.5 py-0.2 rounded font-mono">
                                Auto Balance
                              </span>
                            </td>
                            <td className="p-3 font-sans text-blue-600 dark:text-blue-400">Auto Balancing Remainder</td>
                            <td className="p-3 text-slate-400">Computed</td>
                            <td className="p-3 text-blue-700 dark:text-blue-300">
                              ₹ {balancingSpecialAllowanceMonthly.toLocaleString('en-IN')}
                            </td>
                            <td className="p-3 text-blue-600 dark:text-blue-400">
                              ₹ {balancingSpecialAllowanceAnnual.toLocaleString('en-IN')}
                            </td>
                          </tr>

                          {/* Custom Components */}
                          {customComponents.map((comp) => (
                            <tr key={comp.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                              <td className="p-3 font-sans font-bold text-slate-900 dark:text-white flex items-center justify-between">
                                <span>{comp.name}</span>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCustomField(comp.id)}
                                  className="text-slate-400 hover:text-rose-500"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                              <td className="p-3 font-sans text-slate-500">{comp.calculationBasis}</td>
                              <td className="p-3 text-slate-700 dark:text-slate-300">{comp.value}</td>
                              <td className="p-3 font-bold text-slate-900 dark:text-white">
                                ₹ {comp.monthlyAmount.toLocaleString('en-IN')}
                              </td>
                              <td className="p-3 text-slate-600 dark:text-slate-400">
                                ₹ {comp.annualAmount.toLocaleString('en-IN')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Summary Breakdown Grid (Monthly vs Annual) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Monthly Summary */}
                    <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3 font-mono">
                      <h4 className="font-sans font-bold text-sm text-[#0b1329] dark:text-white flex items-center justify-between border-b pb-2 border-slate-100 dark:border-slate-800">
                        <span>Monthly Salary Breakdown</span>
                        <span className="text-emerald-600 text-xs">Take-Home Estimator</span>
                      </h4>
                      <div className="space-y-1.5 text-xs">
                        <div className="flex justify-between text-slate-600 dark:text-slate-400 font-sans">
                          <span>Total Gross Earnings:</span>
                          <strong className="text-slate-900 dark:text-white font-mono">₹{calculatedGrossMonthly.toLocaleString('en-IN')}</strong>
                        </div>
                        <div className="flex justify-between text-slate-500 font-sans">
                          <span>
                            {isPfActiveForEmployee
                              ? `Employee PF (${employeePfRate}% on ₹${pfWageBaseMonthly.toLocaleString('en-IN')}):`
                              : 'Employee PF (Not Applicable):'}
                          </span>
                          <span className={isPfActiveForEmployee ? 'text-rose-600 font-mono' : 'text-slate-500 font-mono'}>
                            {isPfActiveForEmployee ? `-₹${employeePfMonthly.toLocaleString('en-IN')}` : '₹0'}
                          </span>
                        </div>
                        {isEsiEligible && (
                          <div className="flex justify-between text-slate-500 font-sans">
                            <span>Employee ESI ({statutoryPayrollConfig.defaultEmployeeEsiRate}%):</span>
                            <span className="text-rose-600 font-mono">-₹{employeeEsiMonthly.toLocaleString('en-IN')}</span>
                          </div>
                        )}
                        <div className="flex justify-between text-slate-500 font-sans">
                          <span>Professional Tax (PT):</span>
                          <span className="text-rose-600 font-mono">-₹{professionalTaxMonthly}</span>
                        </div>
                        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between font-bold text-sm font-sans">
                          <span className="text-emerald-600">Net Take-Home Salary:</span>
                          <span className="text-emerald-600 font-mono">₹{netTakeHomeMonthly.toLocaleString('en-IN')}</span>
                        </div>
                      </div>
                    </div>

                    {/* Employer Contributions & Cost Breakdown */}
                    <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-3 font-mono">
                      <h4 className="font-sans font-bold text-sm text-[#0b1329] dark:text-white flex items-center justify-between border-b pb-2 border-slate-100 dark:border-slate-800">
                        <span>Employer Contributions</span>
                        <span className="text-blue-600 text-xs">Employer Cost (Not Deducted from Net)</span>
                      </h4>
                      <div className="space-y-1.5 text-xs">
                        <div className="flex justify-between text-slate-600 dark:text-slate-400 font-sans">
                          <span>
                            {isPfActiveForEmployee
                              ? `Employer PF Contribution (${employerPfRate}%):`
                              : 'Employer PF Contribution (Not Applicable):'}
                          </span>
                          <strong className="text-slate-900 dark:text-white font-mono">
                            ₹{employerPfMonthly.toLocaleString('en-IN')}
                          </strong>
                        </div>
                        {isPfActiveForEmployee && epsApplicable && (
                          <div className="flex justify-between text-[11px] text-slate-400 font-sans pl-2">
                            <span>Employer Split (EPS + EPF):</span>
                            <span className="font-mono">
                              EPS ₹{epsEmployerMonthly.toLocaleString('en-IN')} + EPF ₹{epfEmployerShareMonthly.toLocaleString('en-IN')}
                            </span>
                          </div>
                        )}
                        {isEsiEligible && (
                          <div className="flex justify-between text-slate-500 font-sans">
                            <span>Employer ESI Contribution ({statutoryPayrollConfig.defaultEmployerEsiRate}%):</span>
                            <span className="text-slate-700 dark:text-slate-300 font-mono">₹{employerEsiMonthly.toLocaleString('en-IN')}</span>
                          </div>
                        )}
                        <div className="flex justify-between text-slate-600 dark:text-slate-400 font-sans">
                          <span>Annualized Cost to Company:</span>
                          <strong className="text-blue-600 dark:text-blue-400 font-mono">₹{annualCtc.toLocaleString('en-IN')}</strong>
                        </div>
                        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-between font-bold text-sm font-sans">
                          <span className="text-blue-700 dark:text-blue-300">Total Monthly CTC:</span>
                          <span className="text-blue-700 dark:text-blue-300 font-mono">₹{computedMonthlyCtc.toLocaleString('en-IN')}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* ========================================================================= */}
        {/* FIXED / STICKY BOTTOM ACTION BAR */}
        {/* ========================================================================= */}
        {!registrationSuccess && (
          <div className="p-4 px-6 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  if (firstName || officialEmail || phone) {
                    setShowExitConfirm(true);
                  } else {
                    onClose();
                  }
                }}
                className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleSaveDraft}
                className="px-4 py-2.5 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/60 dark:bg-blue-950/40 text-blue-700 dark:text-blue-400 text-xs font-semibold hover:bg-blue-100 dark:hover:bg-blue-900/60 transition-colors flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                Save Draft
              </button>
            </div>

            <div className="flex items-center gap-3">
              {currentStep > 1 && (
                <button
                  type="button"
                  onClick={handlePrevious}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Previous
                </button>
              )}

              {currentStep < 4 ? (
                <button
                  type="button"
                  onClick={handleNext}
                  className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-colors flex items-center gap-2 shadow-md"
                >
                  <span>
                    {currentStep === 1
                      ? 'Next: Role & Department'
                      : currentStep === 2
                      ? 'Next: Bank & Statutory'
                      : 'Next: Compensation (CTC)'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleRegisterEmployee}
                  className="px-7 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-colors flex items-center gap-2 shadow-lg shadow-blue-500/20"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Register Employee
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* EXIT CONFIRMATION MODAL IF UNSAVED DATA */}
      {/* ========================================================================= */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-sm p-6 shadow-2xl text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div>
              <h4 className="font-bold text-base text-slate-900 dark:text-white">
                Discard Registration?
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                You have unsaved employee registration details. You can save as a draft or discard.
              </p>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setShowExitConfirm(false);
                  onClose();
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-semibold"
              >
                Discard & Close
              </button>
              <button
                type="button"
                onClick={() => {
                  handleSaveDraft();
                  setShowExitConfirm(false);
                  onClose();
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 text-white font-bold"
              >
                Save Draft & Exit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* ADD COMPENSATION FIELD MODAL POPUP */}
      {/* ========================================================================= */}
      {isAddCompFieldOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Sliders className="w-4 h-4 text-blue-600" />
                Add Custom Compensation Component
              </h3>
              <button
                onClick={() => setIsAddCompFieldOpen(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddCustomField} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Field / Component Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Performance Incentive, High-Voltage Lab Allowance"
                  value={newFieldName}
                  onChange={(e) => setNewFieldName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Component Type
                  </label>
                  <select
                    value={newFieldType}
                    onChange={(e) => setNewFieldType(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Earning">Earning</option>
                    <option value="Deduction">Deduction</option>
                    <option value="Employer Contribution">Employer Contribution</option>
                    <option value="Reimbursement">Reimbursement</option>
                    <option value="Benefit">Benefit</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Calculation Basis
                  </label>
                  <select
                    value={newFieldBasis}
                    onChange={(e) => setNewFieldBasis(e.target.value as any)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white"
                  >
                    <option value="Fixed Amount">Fixed Amount (₹)</option>
                    <option value="Percentage of CTC">Percentage of CTC (%)</option>
                    <option value="Percentage of Basic">Percentage of Basic (%)</option>
                    <option value="Manual Entry">Manual Entry</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Value ({newFieldBasis.includes('Percentage') ? '%' : '₹'})
                </label>
                <input
                  type="number"
                  required
                  value={newFieldValue}
                  onChange={(e) => setNewFieldValue(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={newFieldTaxable}
                    onChange={(e) => setNewFieldTaxable(e.target.checked)}
                    className="rounded text-blue-600"
                  />
                  <span>Taxable Component</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={newFieldPf}
                    onChange={(e) => setNewFieldPf(e.target.checked)}
                    className="rounded text-blue-600"
                  />
                  <span>PF Applicable</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={newFieldEsi}
                    onChange={(e) => setNewFieldEsi(e.target.checked)}
                    className="rounded text-blue-600"
                  />
                  <span>ESI Applicable</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={newFieldIncludeCtc}
                    onChange={(e) => setNewFieldIncludeCtc(e.target.checked)}
                    className="rounded text-blue-600"
                  />
                  <span>Include in Total CTC</span>
                </label>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddCompFieldOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold"
                >
                  Save Component
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* LIVE WEBCAM CAPTURE MODAL */}
      {/* ========================================================================= */}
      <WebcamCaptureModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCapture={(imgData) => {
          setProfilePhoto(imgData);
          setIsCameraOpen(false);
          showToast('success', 'Employee live camera portrait captured.', 'Photo Captured');
        }}
        title="Live Camera Portrait Capture"
        subTitle="Position the employee face inside the frame for official HRMS identification"
        employeeName={`${firstName || 'New'} ${lastName || 'Employee'}`}
      />

      <FaceVerificationModal
        isOpen={isFaceRegisterOpen}
        intent="register"
        employeeId="PENDING-NEW-EMP"
        employeeName={`${firstName || 'New'} ${lastName || 'Employee'}`.trim()}
        employeeCode={`ZKC-${
          employees.reduce((max, emp) => {
            const idMatch = emp.id?.match(/(\d+)$/);
            const codeMatch = emp.employeeCode?.match(/(\d+)$/);
            return Math.max(
              max,
              idMatch ? parseInt(idMatch[1], 10) : 0,
              codeMatch ? parseInt(codeMatch[1], 10) : 0
            );
          }, 1000) + 1
        }`}
        onClose={() => setIsFaceRegisterOpen(false)}
        onFaceRegistered={(template) => {
          setPendingFaceTemplate({
            descriptor: template.descriptor,
            thumbnailUrl: template.thumbnailUrl,
            registeredAt: template.registeredAt,
            updatedAt: template.updatedAt,
          });
          showToast('success', 'Face reference registered for this employee.', 'Face Registered ✓');
        }}
      />
    </div>
  );
};
