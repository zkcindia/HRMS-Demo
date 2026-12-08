/**
 * ZKC INDIA ENTERPRISE HRMS — Salary Structure, Payroll Validation & Safe Correction Test Suite
 *
 * Tests all 10 required scenarios against the live Express + SQLite backend (http://127.0.0.1:3000)
 * and payroll calculation engine:
 * 1. Configurable Company Salary Structure Policy CRUD + RBAC + input validation
 * 2. Policy-driven auto-calculation on Monthly Gross ₹30,000 (Basic 15000, HRA 7500, Conveyance 1600, Medical 1250, Special 4650)
 * 3. Zero-CTC / Unconfigured employee creation: ZERO Medical Allowance leakage (all components ₹0)
 * 4. Backend validation blocks Basic=0 + Medical-only misallocation, negative components, sum mismatches, and Net mismatch
 * 5. Missing Salary Structure warning & hard Payroll Approval blocking (exact message returned with HTTP 400)
 * 6. Employee 360 Salary Structure Configuration & SQLite persistence across reload
 * 7. Payroll calculations with PF enabled vs disabled, ESI, PT, TDS, and Net = Gross - Total Employee Deductions
 * 8. Effective-dated salary revisions preserve historical Approved/Locked payroll unchanged
 * 9. HR-reviewed Safe Salary Structure Correction workflow (audit-issues + safe-correct + history + immutability)
 * 10. Payslip component integrity (Earnings sum === Gross, Deductions sum === Total Deductions, Net === Gross - Deductions)
 */
import assert from 'node:assert/strict';
import {
  calculateSalaryStructureFromMonthlyGross,
  computeEmployeePayrollRecord,
  DEFAULT_COMPANY_SALARY_POLICY,
  MISSING_SALARY_STRUCTURE_WARNING,
  validatePayrollRecordsForRun,
  validateSalaryStructure,
} from '../src/utils/payrollEngine';
import { DEFAULT_ATTENDANCE_RULES } from '../src/utils/attendanceEngine';
import type { Employee } from '../src/types/hrms';

const DEFAULT_ATT_RULES = DEFAULT_ATTENDANCE_RULES;

const BASE = 'http://127.0.0.1:3000';
const EXACT_MISSING_WARNING =
  'Salary structure is not configured. Please configure employee salary components in Employee 360 before approving payroll.';

let passed = 0;
let failed = 0;

async function runTest(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`  [PASS] ${name}`);
  } catch (err: unknown) {
    failed += 1;
    console.error(`  [FAIL] ${name}`);
    console.error('        ', err instanceof Error ? err.message : err);
  }
}

async function api(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {}
): Promise<{ status: number; data: any }> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  const res = await fetch(`${BASE}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => null);
  return { status: res.status, data };
}

async function loginAs(identifier: string, password: string): Promise<{ accessToken: string; user: any }> {
  const res = await api('/api/v1/auth/login', {
    method: 'POST',
    body: { identifier, password },
  });
  assert.equal(res.status, 200, `Login failed for ${identifier}: ${JSON.stringify(res.data)}`);
  return res.data;
}

async function main() {
  console.log('\n=============================================================================');
  console.log('ZKC INDIA ENTERPRISE HRMS — SALARY STRUCTURE & PAYROLL INTEGRITY TEST SUITE');
  console.log('=============================================================================\n');

  const admin = await loginAs('admin@zkcindia.com', 'Admin@123');
  const hr = await loginAs('hr@zkcindia.com', 'HR@123');
  const finance = await loginAs('finance@zkcindia.com', 'Finance@123');
  const empUser = await loginAs('employee@zkcindia.com', 'Employee@123');

  const suffix = Date.now().toString().slice(-6);
  let unconfiguredEmpId = '';
  let configuredEmpId = '';
  let unconfiguredPayrollId = '';
  let configuredPayrollId = '';

  // 1. Engine & Policy Auto-Calculation Verification
  await runTest('1. Salary Structure Engine: ₹30,000 Monthly Gross Policy Split & Zero-CTC Guard', async () => {
    const split = calculateSalaryStructureFromMonthlyGross(30000, DEFAULT_COMPANY_SALARY_POLICY, 'Executive');
    assert.equal(split.basicSalary, 15000);
    assert.equal(split.hra, 7500);
    assert.equal(split.conveyanceAllowance, 1600);
    assert.equal(split.medicalAllowance, 1250);
    assert.equal(split.specialAllowance, 4650);
    assert.equal(split.otherComponents, 0);
    assert.equal(split.grossSalary, 30000);
    assert.equal(
      split.basicSalary +
        split.hra +
        split.conveyanceAllowance +
        split.medicalAllowance +
        split.specialAllowance +
        split.otherComponents,
      split.grossSalary
    );

    // Zero Monthly Gross must NEVER leak fixed Conveyance/Medical allowances
    const zeroSplit = calculateSalaryStructureFromMonthlyGross(0, DEFAULT_COMPANY_SALARY_POLICY, 'Trainee');
    assert.equal(zeroSplit.basicSalary, 0);
    assert.equal(zeroSplit.hra, 0);
    assert.equal(zeroSplit.conveyanceAllowance, 0);
    assert.equal(zeroSplit.medicalAllowance, 0);
    assert.equal(zeroSplit.specialAllowance, 0);
    assert.equal(zeroSplit.grossSalary, 0);

    // Validation catches Medical-only misallocation (Basic 0, Medical 1742)
    const badCheck = validateSalaryStructure({
      basicSalary: 0,
      hra: 0,
      conveyanceAllowance: 0,
      medicalAllowance: 1742,
      specialAllowance: 0,
      otherComponents: 0,
      grossSalary: 1742,
    });
    assert.equal(badCheck.valid, false);
    assert.equal(badCheck.isMisallocated, true);
    assert.equal(MISSING_SALARY_STRUCTURE_WARNING, EXACT_MISSING_WARNING);
  });

  // 2. Company Salary Policy CRUD + RBAC + Validation
  await runTest('2. Company Salary Structure Policy API (GET/PUT, RBAC 403, Invalid 400 & Restore)', async () => {
    const getRes = await api('/api/v1/salary-policy', { token: admin.accessToken });
    assert.equal(getRes.status, 200);
    const originalPolicy = getRes.data.policy;
    assert.equal(originalPolicy.basicMode, 'percentage_of_gross');
    assert.equal(originalPolicy.basicValue, 50);

    // Employee role must be blocked (403)
    const empForbidden = await api('/api/v1/salary-policy', {
      method: 'PUT',
      token: empUser.accessToken,
      body: { basicValue: 45 },
    });
    assert.equal(empForbidden.status, 403);

    // Invalid policy values rejected (400)
    const invalidRes = await api('/api/v1/salary-policy', {
      method: 'PUT',
      token: admin.accessToken,
      body: { basicMode: 'percentage_of_gross', basicValue: 0 },
    });
    assert.equal(invalidRes.status, 400);

    // Update policy to 40% Basic, 50% HRA of Basic, ₹1,800 Conveyance, ₹1,500 Medical
    const updRes = await api('/api/v1/salary-policy', {
      method: 'PUT',
      token: hr.accessToken,
      body: {
        basicMode: 'percentage_of_gross',
        basicValue: 40,
        hraMode: 'percentage_of_basic',
        hraValue: 50,
        conveyanceMode: 'fixed',
        conveyanceValue: 1800,
        medicalMode: 'fixed',
        medicalValue: 1500,
        specialAllowanceMode: 'balancing',
      },
    });
    assert.equal(updRes.status, 200);
    assert.equal(updRes.data.policy.basicValue, 40);
    assert.equal(updRes.data.policy.conveyanceValue, 1800);

    // Verify persistence via GET
    const verifyRes = await api('/api/v1/salary-policy', { token: finance.accessToken });
    assert.equal(verifyRes.status, 200);
    assert.equal(verifyRes.data.policy.basicValue, 40);

    // Restore default policy (50% Basic, 50% HRA of Basic, ₹1,600 Conveyance, ₹1,250 Medical)
    const restoreRes = await api('/api/v1/salary-policy', {
      method: 'PUT',
      token: admin.accessToken,
      body: originalPolicy,
    });
    assert.equal(restoreRes.status, 200);
    assert.equal(restoreRes.data.policy.basicValue, 50);
    assert.equal(restoreRes.data.policy.conveyanceValue, 1600);
    assert.equal(restoreRes.data.policy.medicalValue, 1250);
  });

  // 3. Create Unconfigured Employee (0 CTC / skipAutoStructure) — zero Medical Allowance leakage
  await runTest('3. Unconfigured Employee Creation: Zero Medical Allowance Leakage & SQLite State', async () => {
    const createRes = await api('/api/v1/employees', {
      method: 'POST',
      token: hr.accessToken,
      body: {
        fullName: `QA Unconfigured ${suffix}`,
        email: `qa.unconf.${suffix}@zkcindia.com`,
        phone: '+91 9810011223',
        department: 'Operations',
        designation: 'Executive',
        branchId: 'BBSR01',
        annualCtc: 0,
        skipAutoStructure: true,
      },
    });
    assert.equal(createRes.status, 201, `Create failed: ${JSON.stringify(createRes.data)}`);
    unconfiguredEmpId = createRes.data.employee.id;
    assert.equal(Number(createRes.data.employee.basic_salary), 0);
    assert.equal(Number(createRes.data.employee.hra), 0);
    assert.equal(Number(createRes.data.employee.conveyance_allowance), 0);
    assert.equal(Number(createRes.data.employee.medical_allowance), 0);
    assert.equal(Number(createRes.data.employee.special_allowance), 0);
    assert.equal(Number(createRes.data.employee.salary_structure_configured), 0);

    const structRes = await api(`/api/v1/employees/${unconfiguredEmpId}/salary-structure`, {
      token: hr.accessToken,
    });
    assert.equal(structRes.status, 200);
    assert.equal(structRes.data.configured, false);
    assert.equal(structRes.data.warning, EXACT_MISSING_WARNING);
    assert.equal(structRes.data.structure.medicalAllowance, 0);
  });

  // 4. Backend Validation Rejects Misallocated Medical-Only / Mismatched Totals
  await runTest('4. Backend Validation Blocks Medical-Only (Basic=0, Medical=1742) & Sum Mismatches', async () => {
    const misallocRes = await api(`/api/v1/employees/${unconfiguredEmpId}/salary-structure`, {
      method: 'PUT',
      token: hr.accessToken,
      body: {
        monthlyGross: 1742,
        basicSalary: 0,
        hra: 0,
        conveyanceAllowance: 0,
        medicalAllowance: 1742,
        specialAllowance: 0,
        otherAllowances: 0,
      },
    });
    assert.equal(misallocRes.status, 400);
    assert.ok(String(misallocRes.data.error).includes('Basic Salary must be greater than ₹0'));

    const mismatchRes = await api(`/api/v1/employees/${unconfiguredEmpId}/salary-structure`, {
      method: 'PUT',
      token: hr.accessToken,
      body: {
        monthlyGross: 30000,
        basicSalary: 15000,
        hra: 7500,
        conveyanceAllowance: 1600,
        medicalAllowance: 1250,
        specialAllowance: 1000, // sum = 26350 !== 30000
        otherAllowances: 0,
      },
    });
    assert.equal(mismatchRes.status, 400);
    assert.ok(String(mismatchRes.data.error).includes('Gross Salary'));

    const negativeRes = await api(`/api/v1/employees/${unconfiguredEmpId}/salary-structure`, {
      method: 'PUT',
      token: hr.accessToken,
      body: {
        basicSalary: 15000,
        hra: -500,
        conveyanceAllowance: 1600,
        medicalAllowance: 1250,
        specialAllowance: 4650,
        otherAllowances: 0,
      },
    });
    assert.equal(negativeRes.status, 400);
  });

  // 5. Missing Salary Structure Blocks Payroll Approval on Backend & Frontend Validator
  await runTest('5. Missing Salary Structure Blocks Payroll Approval with Exact Warning Message', async () => {
    const draftRes = await api('/api/v1/payroll/records', {
      method: 'POST',
      token: finance.accessToken,
      body: {
        employeeId: unconfiguredEmpId,
        monthYear: 'April 2026',
        basicSalary: 0,
        hra: 0,
        conveyanceAllowance: 0,
        medicalAllowance: 0,
        specialAllowance: 0,
        otherEarnings: 0,
        grossSalary: 0,
        pfEmployee: 0,
        esiEmployee: 0,
        pt: 0,
        tds: 0,
        otherDeductions: 0,
        totalDeductions: 0,
        netSalary: 0,
        status: 'Reviewed',
      },
    });
    assert.equal(draftRes.status, 201, `Draft payroll failed: ${JSON.stringify(draftRes.data)}`);
    unconfiguredPayrollId = draftRes.data.payrollRecord.id;

    // Attempt to Approve must fail with HTTP 400 and EXACT warning string
    const approveRes = await api(`/api/v1/payroll/records/${unconfiguredPayrollId}/transition`, {
      method: 'POST',
      token: admin.accessToken,
      body: { status: 'Approved' },
    });
    assert.equal(approveRes.status, 400);
    assert.equal(approveRes.data.error, EXACT_MISSING_WARNING);

    // Frontend engine validator also flags blocking error with exact warning
    const mockUnconfEmp = {
      id: unconfiguredEmpId,
      employeeCode: 'ZKC-UNCONF',
      fullName: `QA Unconfigured ${suffix}`,
      annualCtc: 0,
      monthlyCtc: 0,
      basicSalary: 0,
      hra: 0,
      conveyanceAllowance: 0,
      medicalAllowance: 0,
      specialAllowance: 0,
      status: 'Active',
      branchId: 'BR-LB',
      branch: 'Lightcircle Bapuji Nagar',
      department: 'Operations',
      designation: 'Executive',
      joinDate: '2026-04-01',
    } as unknown as Employee;
    const generated = computeEmployeePayrollRecord({
      employee: mockUnconfEmp,
      monthYear: 'April 2026',
      revisions: [],
      adjustments: [],
      loans: [],
      allowanceRules: [],
      attendance: [],
      attendanceRules: DEFAULT_ATT_RULES,
      generatedBy: 'QA Test',
    });
    assert.equal(generated.basic, 0);
    assert.equal(generated.medicalAllowance, 0);
    assert.equal(generated.grossEarnings, 0);
    assert.equal(generated.salaryStructureConfigured, false);

    const validation = validatePayrollRecordsForRun({
      records: [generated],
      employees: [mockUnconfEmp],
      employeeMappings: {},
      salaryRevisions: [],
      payrollAdjustments: [],
      monthYear: 'April 2026',
    });
    assert.equal(validation.canApprove, false);
    assert.ok(
      validation.issues.some((i) => i.code === 'MISSING_SALARY_STRUCTURE' && i.message === EXACT_MISSING_WARNING),
      'Frontend validator must emit exact missing salary structure warning'
    );
  });

  // 6. Create Employee with ₹30,000 Monthly Gross & Verify SQLite Persistence + Auto-Calculation
  await runTest('6. Employee 360 Salary Structure Configuration (₹30,000 Gross) & SQLite Persistence', async () => {
    const createRes = await api('/api/v1/employees', {
      method: 'POST',
      token: hr.accessToken,
      body: {
        fullName: `QA Configured ${suffix}`,
        email: `qa.conf.${suffix}@zkcindia.com`,
        phone: '+91 9810099887',
        department: 'Finance',
        designation: 'Accountant',
        branchId: 'LCJDV01',
        annualCtc: 360000,
      },
    });
    assert.equal(createRes.status, 201);
    configuredEmpId = createRes.data.employee.id;

    // Auto-populated from Company Salary Policy (30,000 monthly gross)
    assert.equal(Number(createRes.data.employee.basic_salary), 15000);
    assert.equal(Number(createRes.data.employee.hra), 7500);
    assert.equal(Number(createRes.data.employee.conveyance_allowance), 1600);
    assert.equal(Number(createRes.data.employee.medical_allowance), 1250);
    assert.equal(Number(createRes.data.employee.special_allowance), 4650);
    assert.equal(Number(createRes.data.employee.monthly_gross), 30000);
    assert.equal(Number(createRes.data.employee.salary_structure_configured), 1);

    // Re-fetch via GET salary-structure (simulates page reload persistence)
    const fetchRes = await api(`/api/v1/employees/${configuredEmpId}/salary-structure`, {
      token: finance.accessToken,
    });
    assert.equal(fetchRes.status, 200);
    assert.equal(fetchRes.data.configured, true);
    assert.equal(fetchRes.data.structure.basicSalary, 15000);
    assert.equal(fetchRes.data.structure.hra, 7500);
    assert.equal(fetchRes.data.structure.conveyanceAllowance, 1600);
    assert.equal(fetchRes.data.structure.medicalAllowance, 1250);
    assert.equal(fetchRes.data.structure.specialAllowance, 4650);
    assert.equal(fetchRes.data.structure.grossSalary, 30000);
  });

  // 7. Payroll Calculations (PF enabled vs disabled, ESI, PT, TDS, Net = Gross - Employee Deductions)
  await runTest('7. Payroll Deductions & Net Salary Math (PF On/Off, ESI, PT, TDS) & Approval Flow', async () => {
    const baseEmp = {
      id: configuredEmpId,
      employeeCode: 'ZKC-CONF',
      fullName: `QA Configured ${suffix}`,
      annualCtc: 360000,
      monthlyCtc: 30000,
      basicSalary: 15000,
      hra: 7500,
      conveyanceAllowance: 1600,
      medicalAllowance: 1250,
      specialAllowance: 4650,
      otherAllowances: 0,
      salaryStructureConfigured: true,
      status: 'Active',
      branchId: 'BR-LJ',
      branch: 'Lightcircle Jaidev Vihar',
      department: 'Finance',
      designation: 'Accountant',
      joinDate: '2025-01-01',
      pfApplicable: true,
      esiApplicable: false,
      ptApplicable: true,
      employeePfRate: 12,
      employerPfRate: 12,
    } as unknown as Employee;

    // PF enabled (12% of 15,000 = 1,800; PT = 200; ESI = 0; Gross = 30,000; Net = 30,000 - totalDeductions)
    const recPfOn = computeEmployeePayrollRecord({
      employee: baseEmp,
      monthYear: 'March 2026',
      revisions: [],
      adjustments: [],
      loans: [],
      allowanceRules: [],
      attendance: [],
      attendanceRules: DEFAULT_ATT_RULES,
      generatedBy: 'QA Test',
    });
    assert.equal(recPfOn.basic, 15000);
    assert.equal(recPfOn.hra, 7500);
    assert.equal(recPfOn.conveyance, 1600);
    assert.equal(recPfOn.medicalAllowance, 1250);
    assert.equal(recPfOn.specialAllowance, 4650);
    assert.equal(recPfOn.grossEarnings, 30000);
    assert.equal(recPfOn.pfEmployee, 1800);
    assert.equal(recPfOn.profTax, 200);
    assert.equal(recPfOn.esiEmployee, 0);
    // Employer PF must NOT be subtracted from employee Net Salary
    assert.equal(
      recPfOn.totalDeductions,
      recPfOn.pfEmployee + recPfOn.esiEmployee + recPfOn.profTax + recPfOn.tds + (recPfOn.otherDeductions || 0)
    );
    assert.equal(recPfOn.netSalary, recPfOn.grossEarnings - recPfOn.totalDeductions);

    // PF disabled -> pfEmployee === 0
    const recPfOff = computeEmployeePayrollRecord({
      employee: { ...baseEmp, pfApplicable: false },
      monthYear: 'March 2026',
      revisions: [],
      adjustments: [],
      loans: [],
      allowanceRules: [],
      attendance: [],
      attendanceRules: DEFAULT_ATT_RULES,
      generatedBy: 'QA Test',
    });
    assert.equal(recPfOff.pfEmployee, 0);
    assert.equal(recPfOff.netSalary, recPfOff.grossEarnings - recPfOff.totalDeductions);

    // Backend rejects Net Salary mismatch (HTTP 400)
    const badNetRes = await api('/api/v1/payroll/records', {
      method: 'POST',
      token: finance.accessToken,
      body: {
        employeeId: configuredEmpId,
        monthYear: 'March 2026',
        basicSalary: 15000,
        hra: 7500,
        conveyanceAllowance: 1600,
        medicalAllowance: 1250,
        specialAllowance: 4650,
        otherEarnings: 0,
        grossSalary: 30000,
        pfEmployee: 1800,
        esiEmployee: 0,
        pt: 200,
        tds: 0,
        otherDeductions: 0,
        totalDeductions: 2000,
        netSalary: 29999, // Wrong! Should be 28000
        status: 'Reviewed',
      },
    });
    assert.equal(badNetRes.status, 400);

    // Valid payroll record persists & approves cleanly through Approved -> Locked
    const goodPayrollRes = await api('/api/v1/payroll/records', {
      method: 'POST',
      token: finance.accessToken,
      body: {
        employeeId: configuredEmpId,
        monthYear: 'March 2026',
        basicSalary: 15000,
        hra: 7500,
        conveyanceAllowance: 1600,
        medicalAllowance: 1250,
        specialAllowance: 4650,
        otherEarnings: 0,
        grossSalary: 30000,
        pfEmployee: 1800,
        esiEmployee: 0,
        pt: 200,
        tds: 0,
        otherDeductions: 0,
        totalDeductions: 2000,
        netSalary: 28000,
        status: 'Reviewed',
      },
    });
    assert.equal(goodPayrollRes.status, 201);
    configuredPayrollId = goodPayrollRes.data.payrollRecord.id;
    assert.equal(Number(goodPayrollRes.data.payrollRecord.basic_salary), 15000);
    assert.equal(Number(goodPayrollRes.data.payrollRecord.hra), 7500);
    assert.equal(Number(goodPayrollRes.data.payrollRecord.medical_allowance), 1250);
    assert.equal(Number(goodPayrollRes.data.payrollRecord.net_salary), 28000);

    const approveRes = await api(`/api/v1/payroll/records/${configuredPayrollId}/transition`, {
      method: 'POST',
      token: admin.accessToken,
      body: { status: 'Approved' },
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.data.payrollRecord.status, 'Approved');

    const lockRes = await api(`/api/v1/payroll/records/${configuredPayrollId}/transition`, {
      method: 'POST',
      token: finance.accessToken,
      body: { status: 'Locked' },
    });
    assert.equal(lockRes.status, 200);
    assert.equal(lockRes.data.payrollRecord.status, 'Locked');
  });

  // 8. Effective-Dated Revision Preserves Historical Locked Payroll Unchanged
  await runTest('8. Salary Revision Updates Future Structure While Preserving Historical Locked Payroll', async () => {
    const revRes = await api(`/api/v1/employees/${configuredEmpId}/salary-structure`, {
      method: 'PUT',
      token: hr.accessToken,
      body: {
        autoCalculateFromMonthlyGross: true,
        monthlyGross: 40000,
        effectiveFrom: '2026-04-01',
        revisionType: 'Annual Increment',
        reason: 'FY2026 annual appraisal increment',
      },
    });
    assert.equal(revRes.status, 200);
    assert.equal(revRes.data.structure.basicSalary, 20000);
    assert.equal(revRes.data.structure.hra, 10000);
    assert.equal(revRes.data.structure.conveyanceAllowance, 1600);
    assert.equal(revRes.data.structure.medicalAllowance, 1250);
    assert.equal(revRes.data.structure.specialAllowance, 7150);
    assert.equal(revRes.data.structure.grossSalary, 40000);

    // Historical March 2026 Locked payroll record must remain 100% UNCHANGED (Basic 15000, Gross 30000, Net 28000)
    const histRes = await api(`/api/v1/payroll/records?employeeId=${configuredEmpId}`, {
      token: finance.accessToken,
    });
    assert.equal(histRes.status, 200);
    const marchRec = histRes.data.records.find((r: any) => r.id === configuredPayrollId);
    assert.ok(marchRec, 'Historical March 2026 payroll record must still exist');
    assert.equal(marchRec.status, 'Locked');
    assert.equal(Number(marchRec.basic_salary), 15000);
    assert.equal(Number(marchRec.gross_salary), 30000);
    assert.equal(Number(marchRec.net_salary), 28000);

    // Salary revision history is recorded in SQLite
    const empStructRes = await api(`/api/v1/employees/${configuredEmpId}/salary-structure`, {
      token: hr.accessToken,
    });
    assert.ok(Array.isArray(empStructRes.data.revisions) && empStructRes.data.revisions.length >= 1);
    assert.equal(empStructRes.data.revisions[0].revision_type, 'Annual Increment');
  });

  // 9. HR-Reviewed Safe Correction Workflow
  await runTest('9. Safe Salary Structure Correction Workflow (Audit Issues -> HR Approval -> Unlock Approval)', async () => {
    const auditRes = await api('/api/v1/salary-structures/audit-issues', { token: hr.accessToken });
    assert.equal(auditRes.status, 200);
    const flagged = auditRes.data.issues.find((i: any) => i.employeeId === unconfiguredEmpId);
    assert.ok(flagged, 'Unconfigured employee must appear in salary structure audit issues');
    assert.equal(flagged.issueType, 'UNCONFIGURED');

    // Apply HR-approved safe correction for unconfiguredEmpId (₹30,000 Monthly Gross)
    const corrRes = await api('/api/v1/salary-structures/safe-correct', {
      method: 'POST',
      token: hr.accessToken,
      body: {
        corrections: [
          {
            employeeId: unconfiguredEmpId,
            basicSalary: 15000,
            hra: 7500,
            conveyanceAllowance: 1600,
            medicalAllowance: 1250,
            specialAllowance: 4650,
            otherAllowances: 0,
            reason: 'HR-approved safe salary correction during QA verification',
          },
        ],
      },
    });
    assert.equal(corrRes.status, 200);
    assert.equal(corrRes.data.correctedCount, 1);

    // Verify employee is now configured and removed from audit issues
    const afterAudit = await api('/api/v1/salary-structures/audit-issues', { token: hr.accessToken });
    assert.ok(
      !afterAudit.data.issues.some((i: any) => i.employeeId === unconfiguredEmpId),
      'Corrected employee must no longer appear in audit issues'
    );

    // Verify salary_revisions entry created with type 'Salary Correction'
    const structAfter = await api(`/api/v1/employees/${unconfiguredEmpId}/salary-structure`, {
      token: hr.accessToken,
    });
    assert.equal(structAfter.data.configured, true);
    assert.equal(structAfter.data.structure.basicSalary, 15000);
    assert.equal(structAfter.data.structure.grossSalary, 30000);
    assert.ok(
      structAfter.data.revisions.some((r: any) => r.revision_type === 'Salary Correction'),
      'Safe correction must create an audited Salary Correction revision record'
    );

    // Now regenerate unlocked May 2026 payroll for the newly configured employee and approve cleanly
    const fixedPayRes = await api('/api/v1/payroll/records', {
      method: 'POST',
      token: finance.accessToken,
      body: {
        employeeId: unconfiguredEmpId,
        monthYear: 'May 2026',
        basicSalary: 15000,
        hra: 7500,
        conveyanceAllowance: 1600,
        medicalAllowance: 1250,
        specialAllowance: 4650,
        otherEarnings: 0,
        grossSalary: 30000,
        pfEmployee: 1800,
        esiEmployee: 0,
        pt: 200,
        tds: 0,
        otherDeductions: 0,
        totalDeductions: 2000,
        netSalary: 28000,
        status: 'Reviewed',
      },
    });
    assert.equal(fixedPayRes.status, 201);
    const approveNow = await api(`/api/v1/payroll/records/${fixedPayRes.data.payrollRecord.id}/transition`, {
      method: 'POST',
      token: admin.accessToken,
      body: { status: 'Approved' },
    });
    assert.equal(approveNow.status, 200);
    assert.equal(approveNow.data.payrollRecord.status, 'Approved');
  });

  // 10. Bootstrap Hydrates Salary Policy & Clean Configured Components for Active Employees
  await runTest('10. Bootstrap Integrity: Salary Policy Hydrated & Zero Seeded Medical-Only Distortions', async () => {
    const boot = await api('/api/v1/bootstrap', { token: admin.accessToken });
    assert.equal(boot.status, 200);
    assert.ok(boot.data.salaryPolicy, 'Bootstrap must return company salaryPolicy');
    assert.equal(boot.data.salaryPolicy.basicValue, 50);

    // Verify canonical active employees have Basic > 0 and never Medical-only distortion
    const empsRes = await api('/api/v1/employees?status=Active&limit=20', { token: admin.accessToken });
    assert.equal(empsRes.status, 200);
    assert.ok(empsRes.data.employees.length >= 5, 'Expected seeded active employees');
    const canonicalEmps = empsRes.data.employees.filter((e: any) => String(e.employee_code || '').startsWith('ZKC-'));
    assert.ok(canonicalEmps.length >= 5, 'Expected canonical ZKC-* employees');
    for (const emp of canonicalEmps.slice(0, 6)) {
      const sRes = await api(`/api/v1/employees/${emp.id}/salary-structure`, { token: admin.accessToken });
      assert.equal(sRes.status, 200, `Employee ${emp.id} missing`);
      assert.equal(sRes.data.isMisallocated, false, `Employee ${emp.id} must not be misallocated`);
      if (sRes.data.configured) {
        assert.ok(sRes.data.structure.basicSalary > 0, `Employee ${emp.id} Basic must be > 0`);
        const sum =
          sRes.data.structure.basicSalary +
          sRes.data.structure.hra +
          sRes.data.structure.conveyanceAllowance +
          sRes.data.structure.medicalAllowance +
          sRes.data.structure.specialAllowance +
          sRes.data.structure.otherAllowances;
        assert.equal(sum, sRes.data.structure.grossSalary, `Employee ${emp.id} Gross must equal component sum`);
      }
    }
  });

  console.log('\n-----------------------------------------------------------------------------');
  console.log(`SALARY STRUCTURE TEST SUMMARY: ${passed} passed, ${failed} failed`);
  console.log('-----------------------------------------------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
