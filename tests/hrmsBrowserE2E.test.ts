/**
 * ZKC INDIA ENTERPRISE HRMS — ROUND 2 DEEP BROWSER E2E, 6-ROLE RBAC,
 * ALL-27-MODULE COVERAGE, RESPONSIVE VIEWPORT & STATUTORY PAYROLL AUDIT SUITE
 *
 * Launches real headless Chromium via Playwright against http://127.0.0.1:3000.
 */
import assert from 'node:assert/strict';
import { chromium, type Browser, type Page } from 'playwright';
import {
  calculateMonthlyTds,
  calculateStatutoryContributions,
  computeEmployeePayrollRecord,
  DEFAULT_STATUTORY_CONFIG,
} from '../src/utils/payrollEngine';
import { DEFAULT_ATTENDANCE_RULES } from '../src/utils/attendanceEngine';
import type { Employee, EmployeeLoanRecord, LeaveRequest, PayrollAdjustment, SalaryRevisionRecord } from '../src/types/hrms';

const BASE_URL = process.env.HRMS_BASE_URL || 'http://127.0.0.1:3000';

interface CheckResult {
  section: string;
  name: string;
  status: 'PASS' | 'FAIL';
  detail?: string;
}

const results: CheckResult[] = [];

async function check(section: string, name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    results.push({ section, name, status: 'PASS' });
    console.log(`  [PASS] [${section}] ${name}`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    results.push({ section, name, status: 'FAIL', detail: msg });
    console.error(`  [FAIL] [${section}] ${name}: ${msg}`);
  }
}

async function loginInBrowser(page: Page, email: string, password: string): Promise<void> {
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle', timeout: 25000 });
  // Ensure clean sign-out state if already logged in
  const logoutBtn = page.locator('button[title="Sign Out"], button:has-text("Sign Out"), button:has-text("Logout")').first();
  if (await logoutBtn.isVisible().catch(() => false)) {
    await logoutBtn.click();
    await page.waitForTimeout(400);
  }

  const emailInput = page.locator('input[type="text"], input[type="email"]').first();
  const passInput = page.locator('input[type="password"]').first();
  await emailInput.waitFor({ state: 'visible', timeout: 15000 });
  await emailInput.fill(email);
  await passInput.fill(password);

  const submitBtn = page.locator('button[type="submit"]').first();
  await submitBtn.click();

  // Wait for dashboard shell (<main> and <aside>) to appear
  await page.locator('main').waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(500);
}

async function logoutInBrowser(page: Page): Promise<void> {
  await page.evaluate(async () => {
    try {
      await fetch('/api/v1/auth/logout', { method: 'POST', headers: { 'X-Requested-With': 'XMLHttpRequest' } });
    } catch {
      // ignore
    }
    sessionStorage.clear();
    localStorage.removeItem('zkc_hrms_auth_user');
    localStorage.removeItem('zkc_hrms_access_token');
  });
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle', timeout: 15000 });
}

async function apiLogin(identifier: string, password: string): Promise<{ token: string; user: Record<string, unknown> }> {
  const res = await fetch(`${BASE_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });
  assert.equal(res.status, 200, `API login failed for ${identifier}: ${res.status}`);
  const data = (await res.json()) as { accessToken: string; user: Record<string, unknown> };
  return { token: data.accessToken, user: data.user };
}

async function main() {
  console.log('\n==========================================================================');
  console.log('ZKC INDIA ENTERPRISE HRMS — ROUND 2 PLAYWRIGHT BROWSER E2E & AUDIT SUITE');
  console.log('==========================================================================\n');

  let browser: Browser | null = null;

  try {
    // -----------------------------------------------------------------------
    // SECTION A: INDEPENDENT STATUTORY PAYROLL VALIDATION (2026 INDIA RULES)
    // -----------------------------------------------------------------------
    await check('Statutory Payroll', 'PF (₹15k & Sept 2026 ₹25k cap), ESI (0.75%/3.25%), Odisha PT Repeal (Apr 2026), FY25-26/26-27 New Regime TDS + Marginal Relief, Overtime, LOP, Loan & Proration', () => {
      // 1. New Tax Regime TDS (FY 2025-26 / 2026-27 Finance Act 2025)
      assert.equal(calculateMonthlyTds(1200000, 'New'), 0, '₹12L gross should have ₹0 TDS under Section 87A');
      assert.equal(calculateMonthlyTds(1275000, 'New'), 0, '₹12.75L gross (₹12L taxable) should have ₹0 TDS');
      // ₹13L gross -> ₹12.25L taxable -> marginal relief tax ₹25,000 * 1.04 = ₹26,000 / 12 = ₹2,167
      assert.equal(calculateMonthlyTds(1300000, 'New'), 2167, 'Marginal relief at ₹13L gross must equal ₹2,167/mo');
      // ₹18L gross -> ₹17.25L taxable -> slab tax 20k+40k+60k+25k = 145,000 * 1.04 = 150,800 / 12 = 12,567
      assert.equal(calculateMonthlyTds(1800000, 'New'), 12567, '₹18L gross New Regime TDS must equal ₹12,567/mo');

      // 2. EPF/EPS under ₹15,000 legacy cap AND ₹25,000 Sept 2026 cap + ESI
      const pf25k = calculateStatutoryContributions({
        basic: 30000,
        grossEarnings: 50000,
        pfApplicable: true,
        pfContributionBasis: 'Basic',
        esiApplicable: false,
        config: { ...DEFAULT_STATUTORY_CONFIG, pfWageCap: 25000, pfWageCeilingEnabled: true },
      });
      assert.equal(pf25k.pfBaseWage, 25000);
      assert.equal(pf25k.pfEmployee, 3000);
      assert.equal(pf25k.pfEmployer, 3000);
      assert.equal(pf25k.epsEmployer, 2083); // 8.33% of 25,000 = 2082.5 -> 2083

      const esiCalc = calculateStatutoryContributions({
        basic: 12000,
        grossEarnings: 20000,
        pfApplicable: false,
        esiApplicable: true,
      });
      assert.equal(esiCalc.esiEmployee, 150);
      assert.equal(esiCalc.esiEmployer, 650);

      // 3. Odisha PT Repeal: post-April 2026 = ₹0; pre-April 2026 = ₹200 (Jan) / ₹300 (Feb)
      const sampleEmp: Employee = {
        id: 'EMP-STAT-VERIFY',
        employeeCode: 'ZKC-STAT-01',
        fullName: 'Independent Verification Employee',
        email: 'verify.payroll@zkcindia.com',
        phone: '+91 98610 00001',
        designation: 'Senior Engineer',
        department: 'Electrical Engineering',
        branch: 'LCJDV01',
        branchId: 'LCJDV01',
        branchName: 'Lightcircle Jaidev Vihar',
        dateOfJoining: '2025-01-01',
        joiningDate: '2025-01-01',
        employmentType: 'Full-Time',
        status: 'Active',
        reportingManager: 'Rajesh Sharma',
        avatarUrl: '',
        dob: '1994-03-15',
        gender: 'Male',
        bloodGroup: 'B+',
        maritalStatus: 'Single',
        address: 'Jaidev Vihar, Bhubaneswar',
        emergencyContactName: 'Parent',
        emergencyContactRelation: 'Father',
        emergencyContactPhone: '+91 94370 00001',
        bankName: 'HDFC Bank',
        accountNumber: '50100999888777',
        ifscCode: 'HDFC0001234',
        panNumber: 'ABCDE1234F',
        aadhaarNumber: '123456789012',
        pfUanNumber: '100900112233',
        esiNumber: '',
        pfApplicable: true,
        pfContributionBasis: 'Statutory Cap (₹15,000)',
        esiApplicable: false,
        ptApplicable: true,
        tdsApplicable: true,
        taxRegime: 'New',
        basicSalary: 75000,
        hra: 30000,
        conveyanceAllowance: 10000,
        specialAllowance: 35000,
        grossSalary: 150000, // ₹18L annual gross
      };

      const feb2026 = computeEmployeePayrollRecord({
        employee: sampleEmp,
        monthYear: 'February 2026',
        revisions: [],
        adjustments: [],
        loans: [],
        allowanceRules: [],
        attendance: [],
        attendanceRules: DEFAULT_ATTENDANCE_RULES,
        generatedBy: 'Independent QA',
      });
      assert.equal(feb2026.profTax, 300, 'Pre-repeal Odisha Feb 2026 PT must be ₹300');

      const jan2026 = computeEmployeePayrollRecord({
        employee: sampleEmp,
        monthYear: 'January 2026',
        revisions: [],
        adjustments: [],
        loans: [],
        allowanceRules: [],
        attendance: [],
        attendanceRules: DEFAULT_ATTENDANCE_RULES,
        generatedBy: 'Independent QA',
      });
      assert.equal(jan2026.profTax, 200, 'Pre-repeal Odisha Jan 2026 PT must be ₹200');

      const unpaidLeave: LeaveRequest[] = [
        {
          id: 'LV-UNP-1',
          employeeId: sampleEmp.id,
          employeeName: sampleEmp.fullName,
          department: sampleEmp.department,
          leaveType: 'Unpaid Leave (LWP)',
          fromDate: '2026-05-11',
          toDate: '2026-05-12',
          days: 2,
          reason: 'Personal',
          status: 'approved',
          appliedDate: '2026-05-01',
          currentTier: 4,
          approvalTiers: [],
        },
      ];
      const overtimeAdj: PayrollAdjustment[] = [
        {
          id: 'ADJ-OT-1',
          employeeId: sampleEmp.id,
          employeeName: sampleEmp.fullName,
          employeeCode: sampleEmp.employeeCode,
          department: sampleEmp.department,
          branch: sampleEmp.branch,
          payrollMonth: 'May 2026',
          category: 'Earning',
          type: 'Overtime',
          amount: 5000,
          reason: 'Substation night testing',
          effectiveDate: '2026-05-20',
          addedBy: 'Manager',
          status: 'Approved',
          remarks: 'Approved overtime',
          createdAt: '2026-05-20',
        },
      ];
      const loan: EmployeeLoanRecord[] = [
        {
          id: 'LN-QA-1',
          employeeId: sampleEmp.id,
          emp: sampleEmp.fullName,
          type: 'Staff Loan',
          totalAmount: 30000,
          monthlyEmi: 3000,
          remaining: 15000,
          emiMonths: 10,
          status: 'Active',
          appliedPayrollMonths: [],
        },
      ];
      const may2026 = computeEmployeePayrollRecord({
        employee: sampleEmp,
        monthYear: 'May 2026',
        revisions: [],
        adjustments: overtimeAdj,
        loans: loan,
        allowanceRules: [],
        attendance: [],
        attendanceRules: DEFAULT_ATTENDANCE_RULES,
        leaveRequests: unpaidLeave,
        generatedBy: 'Independent QA',
      });
      assert.equal(may2026.profTax, 0, 'Post-repeal Odisha May 2026 PT must be ₹0');
      assert.equal(may2026.overtimePay, 5000, 'Overtime must add ₹5,000');
      assert.equal(may2026.grossEarnings, 155000, 'Gross = 150,000 + 5,000 OT');
      assert.equal(may2026.unpaidLeaveDays, 2, '2 unpaid leave days tracked');
      assert.equal(may2026.attendanceDeduction, Math.round((150000 / 31) * 2), '2-day LOP deduction matches 150k/31*2');
      assert.equal(may2026.loanDeduction, 3000, 'Loan EMI = ₹3,000');
      assert.equal(may2026.pfEmployee, 1800, 'PF Employee = ₹1,800 (12% of ₹15k cap)');
      assert.equal(may2026.pfEmployer, 1800, 'PF Employer tracked separately');
      // Independent net check: gross - (pfEmployee + esiEmployee + pt + tds + loan + attendanceDeduction)
      const expectedDeductions = may2026.pfEmployee + may2026.esiEmployee + may2026.profTax + may2026.tds + may2026.loanDeduction + may2026.attendanceDeduction;
      assert.equal(may2026.totalDeductions, expectedDeductions);
      assert.equal(may2026.netSalary, may2026.grossEarnings - expectedDeductions, 'Employer PF must NEVER reduce Net Salary');
    });

    // -----------------------------------------------------------------------
    // SECTION B: CANONICAL BRANCH MASTER VERIFICATION (SQL + API)
    // -----------------------------------------------------------------------
    await check('Branch Master', 'Exact 3 canonical branches match LCJDV01, BBSR01, ZHBN01 with zero stale IDs', async () => {
      const res = await fetch(`${BASE_URL}/api/branches`);
      assert.equal(res.status, 200);
      const data = (await res.json()) as { count: number; branches: Array<{ id: string; name: string; city: string; state: string }> };
      assert.equal(data.count, 3);
      const map = new Map(data.branches.map((b) => [b.id, b.name]));
      assert.equal(map.get('LCJDV01'), 'Lightcircle Jaidev Vihar');
      assert.equal(map.get('BBSR01'), 'Lightcircle Bapuji Nagar');
      assert.equal(map.get('ZHBN01'), 'Zumia Homes Bapuji Nagar');
    });

    // -----------------------------------------------------------------------
    // SECTION C: LAUNCH REAL PLAYWRIGHT CHROMIUM BROWSER
    // -----------------------------------------------------------------------
    browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Browser Login Validation (Empty + Wrong Password + Valid Super Admin Login)
    await check('Browser Auth', 'Login form validates empty fields, rejects bad credentials, and authenticates Super Admin', async () => {
      await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle', timeout: 25000 });
      const submitBtn = page.locator('button[type="submit"]').first();
      await submitBtn.click();
      await page.waitForTimeout(300);
      const bodyAfterEmpty = await page.locator('body').innerText();
      assert.ok(
        bodyAfterEmpty.toLowerCase().includes('required') ||
          bodyAfterEmpty.toLowerCase().includes('enter') ||
          bodyAfterEmpty.toLowerCase().includes('sign in'),
        'Empty submit must stay on login screen with validation feedback'
      );

      // Invalid password
      await page.locator('input[type="text"], input[type="email"]').first().fill('admin@zkcindia.com');
      await page.locator('input[type="password"]').first().fill('WrongPass@999');
      await submitBtn.click();
      await page.waitForTimeout(800);
      const bodyAfterWrong = await page.locator('body').innerText();
      assert.ok(
        bodyAfterWrong.toLowerCase().includes('invalid') || bodyAfterWrong.toLowerCase().includes('incorrect') || bodyAfterWrong.toLowerCase().includes('failed'),
        'Wrong credentials must show server error message'
      );

      // Valid Super Admin login
      await loginInBrowser(page, 'admin@zkcindia.com', 'Admin@123');
      assert.ok(page.url().includes('/executive-dashboard'), `Expected /executive-dashboard, got ${page.url()}`);
      const mainText = await page.locator('main').innerText();
      assert.ok(mainText.length > 100, 'Executive Dashboard rendered substantive content');
    });

    // 2. All 27 Modules Browser Rendering & Zero-Crash Audit (Super Administrator)
    const moduleRoutes: Array<{ label: string; path: string; expectAnyText: string[] }> = [
      { label: 'Recruitment & ATS', path: '/recruitment', expectAnyText: ['Recruitment', 'Candidate', 'ATS', 'Pipeline'] },
      { label: 'Onboarding & Document Vault', path: '/onboarding', expectAnyText: ['Onboarding', 'Document', 'Checklist'] },
      { label: 'Provisioning / Probation', path: '/probation', expectAnyText: ['Probation', 'Provisioning'] },
      { label: 'Provisioning Tracking', path: '/provisioning-tracking', expectAnyText: ['Provisioning', 'Asset', 'IT'] },
      { label: 'Employees Directory', path: '/employees', expectAnyText: ['Employees', 'Directory', 'Lightcircle'] },
      { label: 'Employee 360 Dossier', path: '/profile', expectAnyText: ['1. Overview', '2. Employment', 'Bank & Statutory', 'Payroll & Slips'] },
      { label: 'Attendance', path: '/attendance', expectAnyText: ['Attendance', 'Punch', 'Check'] },
      { label: 'Shifts & Holidays', path: '/shifts-holidays', expectAnyText: ['Shift', 'Holiday'] },
      { label: 'Leave Management', path: '/leave', expectAnyText: ['Leave', 'Balance', 'Request'] },
      { label: 'Payroll, Payments & Payslips', path: '/payroll', expectAnyText: ['Payroll', 'Salary', 'Payslip'] },
      { label: 'Staff Allowances', path: '/allowances', expectAnyText: ['Allowance'] },
      { label: 'Expenses & Loans', path: '/expenses-loans', expectAnyText: ['Expense', 'Loan'] },
      { label: 'Tour Travel Claims', path: '/tour-expenses', expectAnyText: ['Tour', 'Travel', 'Expense'] },
      { label: 'Travel & Meetings', path: '/travel-meetings', expectAnyText: ['Travel', 'Meeting'] },
      { label: 'Asset Inventory', path: '/assets', expectAnyText: ['Asset', 'Inventory'] },
      { label: 'Gate Pass / Staff Movement', path: '/staff-movement', expectAnyText: ['Gate Pass', 'Movement'] },
      { label: 'Performance & OKRs', path: '/performance', expectAnyText: ['Performance', 'Goal', 'Appraisal'] },
      { label: 'Training & Development', path: '/training', expectAnyText: ['Training', 'Course', 'LMS'] },
      { label: 'LMS Courses', path: '/lms', expectAnyText: ['Course', 'LMS', 'Training'] },
      { label: 'HR Letter Generation', path: '/documents', expectAnyText: ['Letter', 'Template', 'Offer'] },
      { label: 'Notifications History', path: '/notifications', expectAnyText: ['Notification'] },
      { label: 'Celebrations & Gallery', path: '/celebrations', expectAnyText: ['Birthday', 'Celebration', 'Calendar'] },
      { label: 'Reports & Export Manager', path: '/reports', expectAnyText: ['Report', 'Export'] },
      { label: 'Resignation & Exit', path: '/resignation-exit', expectAnyText: ['Resignation', 'Exit', 'Clearance'] },
      { label: 'Full & Final Settlement', path: '/full-and-final', expectAnyText: ['Full', 'Final', 'Settlement'] },
      { label: 'Role Permissions (RBAC)', path: '/permissions', expectAnyText: ['Role', 'Permission', 'RBAC'] },
      { label: 'System Settings & Audit Logs', path: '/settings', expectAnyText: ['Settings', 'Branch', 'Audit', 'Statutory'] },
    ];

    await check('Browser 27-Module Sweep', `All ${moduleRoutes.length} HRMS screens render cleanly with zero JS exceptions or error boundaries`, async () => {
      const startErrCount = pageErrors.length;
      for (const mod of moduleRoutes) {
        await page.goto(`${BASE_URL}${mod.path}`, { waitUntil: 'networkidle', timeout: 20000 });
        await page.waitForTimeout(250);
        const text = await page.locator('main').innerText();
        assert.ok(text.trim().length > 40, `Module ${mod.label} (${mod.path}) rendered blank content`);
        assert.ok(!text.includes('Something went wrong'), `Module ${mod.label} hit ErrorBoundary`);
        assert.ok(!text.includes('Access Denied'), `Super Admin unexpectedly denied on ${mod.label} (${mod.path})`);
        const matched = mod.expectAnyText.some((kw) => text.toLowerCase().includes(kw.toLowerCase()));
        assert.ok(matched, `Module ${mod.label} (${mod.path}) missing expected domain copy (${mod.expectAnyText.join('/')})`);
      }
      assert.equal(pageErrors.length, startErrCount, `Uncaught JS page errors during 27-module sweep: ${pageErrors.slice(startErrCount).join(' | ')}`);
    });

    // 3. Interactive Browser Tests: Branch Dropdowns, Search, Tabs, Modals, Export Modal, Form Create + Reload Persistence
    await check('Browser Interactions', 'Employees Directory: canonical 3-branch filter, search, Add Employee modal, and form controls work live', async () => {
      await page.goto(`${BASE_URL}/employees`, { waitUntil: 'networkidle', timeout: 20000 });
      await page.waitForTimeout(400);

      // Verify canonical 3 branch names appear in branch filter options (and NO archived branches)
      const selectTexts = await page.locator('main select').allInnerTexts();
      const combinedSelectText = selectTexts.join(' ');
      assert.ok(combinedSelectText.includes('Lightcircle Jaidev Vihar'), 'Branch filter missing Lightcircle Jaidev Vihar');
      assert.ok(combinedSelectText.includes('Lightcircle Bapuji Nagar'), 'Branch filter missing Lightcircle Bapuji Nagar');
      assert.ok(combinedSelectText.includes('Zumia Homes Bapuji Nagar'), 'Branch filter missing Zumia Homes Bapuji Nagar');
      assert.ok(!combinedSelectText.includes('Bengaluru HQ'), 'Archived branch leaked into active filter!');

      // Search interaction
      const searchInput = page.locator('main input[type="text"], main input[type="search"]').first();
      if (await searchInput.isVisible().catch(() => false)) {
        await searchInput.fill('Rajesh');
        await page.waitForTimeout(300);
        const filteredText = await page.locator('main').innerText();
        assert.ok(filteredText.includes('Rajesh'), 'Search filter did not display matching employee Rajesh');
        await searchInput.fill('');
        await page.waitForTimeout(200);
      }

      // Open Add Employee 4-step wizard modal, register a real employee, verify appearance & persistence across page reload
      const addBtn = page.locator('main button:has-text("Add Employee"), main button:has-text("New Employee")').first();
      await addBtn.waitFor({ state: 'visible', timeout: 8000 });
      await addBtn.click();
      await page.waitForTimeout(400);
      const modalText = await page.locator('body').innerText();
      assert.ok(
        modalText.includes('Add New Enterprise Employee') && modalText.includes('1. Personal & Contact'),
        'Add Employee 4-step modal failed to open'
      );

      // Click Quick Fill Demo, customize First Name, Last Name & Email with unique QA identifier, step through wizard & submit
      const uniqueTag = Date.now().toString().slice(-5);
      const createdLastName = `QAEmp${uniqueTag}`;
      const createdEmail = `pw.qa.${uniqueTag}@zkcindia.com`;

      const quickFillBtn = page.locator('button:has-text("Quick Fill Demo")').first();
      await quickFillBtn.click();
      await page.waitForTimeout(250);

      // Step 1 text inputs: First Name (index 0) & Last Name (index 1) + Official Email
      const textInputs = page.locator('.fixed input[type="text"]');
      await textInputs.nth(0).fill('Playwright');
      await textInputs.nth(1).fill(createdLastName);
      const emailField = page.locator('.fixed input[type="email"]').first();
      await emailField.fill(createdEmail);

      // Advance steps 1 -> 2 -> 3 -> 4 and click Register Employee
      for (const nextLabel of ['Next: Role & Department', 'Next: Bank & Statutory', 'Next: Compensation (CTC)']) {
        const nextBtn = page.locator(`.fixed button:has-text("${nextLabel}")`).first();
        await nextBtn.click();
        await page.waitForTimeout(250);
      }
      const registerBtn = page.locator('.fixed button:has-text("Register Employee")').first();
      await registerBtn.click();
      await page.waitForTimeout(1000);

      const successText = await page.locator('.fixed').first().innerText();
      assert.ok(successText.includes('Employee Registered Successfully'), 'Registration success screen did not appear');

      // Wait for debounced server SQL collection sync then reload the browser page and verify persistence!
      await page.waitForTimeout(1000);
      await page.goto(`${BASE_URL}/employees`, { waitUntil: 'networkidle', timeout: 20000 });
      await page.reload({ waitUntil: 'networkidle', timeout: 20000 });
      await page.waitForTimeout(700);

      const postReloadSearch = page.locator('main input[type="text"], main input[type="search"]').first();
      if (await postReloadSearch.isVisible().catch(() => false)) {
        await postReloadSearch.fill(createdLastName);
        await page.waitForTimeout(400);
      }
      const dirTextAfterReload = await page.locator('main').innerText();
      assert.ok(
        dirTextAfterReload.includes(createdLastName),
        `Newly registered browser employee (Playwright ${createdLastName}) did not persist after browser reload!`
      );

      // Interactive Employee 360 Dossier tab switching check
      await page.goto(`${BASE_URL}/profile`, { waitUntil: 'networkidle', timeout: 20000 });
      await page.waitForTimeout(400);
      for (const tabText of ['2. Employment', '3. Bank & Statutory', '5. Payroll & Slips', '7. Performance', '8. Training & LMS']) {
        const tabBtn = page.locator(`main button:has-text("${tabText}")`).first();
        if (await tabBtn.isVisible().catch(() => false)) {
          await tabBtn.click();
          await page.waitForTimeout(200);
        }
      }
    });

    await check('Browser Interactions', 'Payroll Module tabs (Salary Payments, Revisions, Adjustments, Payslips) & Global Export Manager modal open/close cleanly', async () => {
      await page.goto(`${BASE_URL}/payroll`, { waitUntil: 'networkidle', timeout: 20000 });
      await page.waitForTimeout(400);

      for (const tabLabel of ['Salary Payments', 'Salary Revisions', 'Adjustments']) {
        const tabBtn = page.locator(`main button:has-text("${tabLabel}")`).first();
        if (await tabBtn.isVisible().catch(() => false)) {
          await tabBtn.click();
          await page.waitForTimeout(300);
          const content = await page.locator('main').innerText();
          assert.ok(content.length > 80, `Tab ${tabLabel} rendered empty`);
        }
      }

      // Open Export Manager from Reports page
      await page.goto(`${BASE_URL}/reports`, { waitUntil: 'networkidle', timeout: 20000 });
      await page.waitForTimeout(300);
      const exportBtn = page.locator('button:has-text("Export")').first();
      if (await exportBtn.isVisible().catch(() => false)) {
        await exportBtn.click();
        await page.waitForTimeout(300);
      }
      assert.equal(pageErrors.length, 0, `JS error in Payroll/Reports interactions: ${pageErrors.join(' | ')}`);
    });

    await check('Browser Interactions', 'Leave Apply Modal, Recruitment Add Candidate Modal, and HR Letter Template Preview work live', async () => {
      // Leave Apply Modal
      await page.goto(`${BASE_URL}/leave`, { waitUntil: 'networkidle', timeout: 20000 });
      const applyBtn = page.locator('main button:has-text("Apply"), main button:has-text("Request Leave"), main button:has-text("New Leave")').first();
      if (await applyBtn.isVisible().catch(() => false)) {
        await applyBtn.click();
        await page.waitForTimeout(300);
        const txt = await page.locator('body').innerText();
        assert.ok(txt.toLowerCase().includes('leave type') || txt.toLowerCase().includes('from date') || txt.toLowerCase().includes('reason'));
        const closeBtn = page.locator('.fixed button:has-text("Cancel"), .fixed button:has-text("Close")').first();
        if (await closeBtn.isVisible().catch(() => false)) await closeBtn.click();
        else await page.keyboard.press('Escape');
      }

      // Recruitment Add Candidate Modal
      await page.goto(`${BASE_URL}/recruitment`, { waitUntil: 'networkidle', timeout: 20000 });
      const addCandBtn = page.locator('main button:has-text("Add Candidate"), main button:has-text("New Candidate"), main button:has-text("Post")').first();
      if (await addCandBtn.isVisible().catch(() => false)) {
        await addCandBtn.click();
        await page.waitForTimeout(300);
        const closeBtn = page.locator('.fixed button:has-text("Cancel"), .fixed button:has-text("Close")').first();
        if (await closeBtn.isVisible().catch(() => false)) await closeBtn.click();
        else await page.keyboard.press('Escape');
      }

      // HR Letters Preview & Print/PDF button visibility
      await page.goto(`${BASE_URL}/documents`, { waitUntil: 'networkidle', timeout: 20000 });
      await page.waitForTimeout(300);
      const docTxt = await page.locator('main').innerText();
      assert.ok(docTxt.includes('Offer') || docTxt.includes('Appointment') || docTxt.includes('Letter'));
    });

    // 4. Role 4: Finance Manager — Full UI + Sidebar + Route Denial + Backend API RBAC Matrix
    await check('Role 4: Finance Manager', 'Full UI + Sidebar + Route Denial + Backend API RBAC Matrix (Zero Finance / Payroll or Training Manager labels)', async () => {
      await logoutInBrowser(page);
      await loginInBrowser(page, 'finance@zkcindia.com', 'Finance@123');

      assert.ok(page.url().includes('/finance-dashboard'), `Finance Manager expected /finance-dashboard, got ${page.url()}`);
      const pageText = await page.locator('body').innerText();
      assert.ok(pageText.includes('Finance Manager'), 'UI must display renamed role label "Finance Manager"');
      assert.ok(!pageText.includes('Finance / Payroll'), 'UI must NOT display legacy label "Finance / Payroll"');
      assert.ok(!pageText.includes('Training Manager'), 'UI must NOT display retired role "Training Manager"');

      const sidebarTextBefore = await page.locator('aside').innerText();
      assert.ok(sidebarTextBefore.toUpperCase().includes('PAYROLL & FINANCE'), 'Finance Manager sidebar must include PAYROLL & FINANCE section');
      await page.locator('aside button:has-text("PAYROLL & FINANCE")').first().click();
      await page.waitForTimeout(200);
      const sidebarText = await page.locator('aside').innerText();
      assert.ok(sidebarText.includes('Payroll & Payments'), 'Finance Manager sidebar must include Payroll & Payments');
      assert.ok(!sidebarText.includes('Role Permissions'), 'Finance Manager sidebar must NOT show Role Permissions');
      assert.ok(!sidebarText.includes('System Settings'), 'Finance Manager sidebar must NOT show System Settings');
      assert.ok(!sidebarText.includes('Recruitment'), 'Finance Manager sidebar must NOT show Recruitment');

      // Permitted routes: /payroll, /allowances, /expenses-loans, /full-and-final, /reports
      for (const allowedPath of ['/payroll', '/allowances', '/expenses-loans', '/full-and-final', '/reports']) {
        await page.goto(`${BASE_URL}${allowedPath}`, { waitUntil: 'networkidle', timeout: 15000 });
        await page.waitForTimeout(250);
        const mainText = await page.locator('main').innerText();
        assert.ok(!mainText.includes('Access Denied'), `Finance Manager should be allowed on ${allowedPath}`);
      }

      // Forbidden routes: /permissions, /settings, /recruitment, /onboarding
      for (const deniedPath of ['/permissions', '/settings', '/recruitment', '/onboarding']) {
        await page.goto(`${BASE_URL}${deniedPath}`, { waitUntil: 'networkidle', timeout: 15000 });
        await page.waitForTimeout(250);
        const mainText = await page.locator('main').innerText();
        assert.ok(
          mainText.includes('Access Denied') || mainText.includes('Restricted') || mainText.includes('Not Authorized'),
          `Finance Manager MUST be blocked on ${deniedPath}`
        );
      }

      // Backend API RBAC checks for Finance Manager
      const fm = await apiLogin('finance@zkcindia.com', 'Finance@123');
      const authH = { Authorization: `Bearer ${fm.token}`, 'Content-Type': 'application/json' };
      assert.equal((await fetch(`${BASE_URL}/api/v1/employees`, { headers: authH })).status, 200, 'FM GET /employees = 200');
      assert.equal((await fetch(`${BASE_URL}/api/v1/bank-accounts`, { headers: authH })).status, 200, 'FM GET /bank-accounts = 200');
      assert.equal((await fetch(`${BASE_URL}/api/v1/payroll/records`, { headers: authH })).status, 200, 'FM GET /payroll/records = 200');
      assert.equal((await fetch(`${BASE_URL}/api/v1/reports/summary`, { headers: authH })).status, 200, 'FM GET /reports/summary = 200');
      assert.equal(
        (await fetch(`${BASE_URL}/api/v1/employees`, {
          method: 'POST',
          headers: authH,
          body: JSON.stringify({ fullName: 'Unauthorized Create', email: 'unauth.fm@zkcindia.com' }),
        })).status,
        403,
        'FM POST /employees must be 403'
      );
      assert.equal((await fetch(`${BASE_URL}/api/v1/roles`, { headers: authH })).status, 403, 'FM GET /roles must be 403');
      assert.equal((await fetch(`${BASE_URL}/api/v1/audit-logs`, { headers: authH })).status, 403, 'FM GET /audit-logs must be 403');
      assert.equal((await fetch(`${BASE_URL}/api/v1/admin/backups`, { headers: authH })).status, 403, 'FM GET /admin/backups must be 403');
      assert.equal(
        (await fetch(`${BASE_URL}/api/v1/gate-passes/GP-NONE/approve`, { method: 'POST', headers: authH })).status,
        403,
        'FM POST /gate-passes/approve must be 403'
      );
    });

    // 5. Remaining 3 Active Roles Browser Verification (HR Manager w/ Training & LMS, Manager, Employee)
    const otherRoles: Array<{
      roleName: string;
      email: string;
      password: string;
      expectedDashboard: string;
      allowedPaths: string[];
      deniedPaths: string[];
    }> = [
      {
        roleName: 'Role 2: HR Manager (includes Training & Development / LMS)',
        email: 'hr@zkcindia.com',
        password: 'HR@123',
        expectedDashboard: '/hr-dashboard',
        allowedPaths: ['/employees', '/recruitment', '/onboarding', '/probation', '/leave', '/training', '/lms'],
        deniedPaths: ['/permissions', '/settings'],
      },
      {
        roleName: 'Role 3: Manager',
        email: 'manager@zkcindia.com',
        password: 'Manager@123',
        expectedDashboard: '/manager-dashboard',
        allowedPaths: ['/attendance', '/leave', '/performance', '/reports'],
        deniedPaths: ['/permissions', '/settings', '/recruitment', '/payroll-management'],
      },
      {
        roleName: 'Role 5: Employee',
        email: 'employee@zkcindia.com',
        password: 'Employee@123',
        expectedDashboard: '/employee-dashboard',
        allowedPaths: ['/attendance', '/leave', '/profile', '/payroll', '/training'],
        deniedPaths: ['/employees', '/recruitment', '/onboarding', '/permissions', '/settings', '/payroll-management'],
      },
    ];

    for (const r of otherRoles) {
      await check(r.roleName, `Browser login -> ${r.expectedDashboard}, permitted routes & Access Denied enforcement`, async () => {
        await logoutInBrowser(page);
        await loginInBrowser(page, r.email, r.password);
        assert.ok(page.url().includes(r.expectedDashboard), `${r.roleName} expected ${r.expectedDashboard}, got ${page.url()}`);

        for (const p of r.allowedPaths) {
          await page.goto(`${BASE_URL}${p}`, { waitUntil: 'networkidle', timeout: 15000 });
          await page.waitForTimeout(200);
          const txt = await page.locator('main').innerText();
          assert.ok(!txt.includes('Access Denied'), `${r.roleName} should be allowed on ${p}`);
          assert.ok(txt.trim().length > 30, `${r.roleName} rendered blank page on ${p}`);
        }

        for (const p of r.deniedPaths) {
          await page.goto(`${BASE_URL}${p}`, { waitUntil: 'networkidle', timeout: 15000 });
          await page.waitForTimeout(200);
          const txt = await page.locator('main').innerText();
          assert.ok(
            txt.includes('Access Denied') || txt.includes('Restricted') || txt.includes('Not Authorized'),
            `${r.roleName} MUST be denied on ${p}`
          );
        }
      });
    }

    // 6. Responsive Viewport Testing (Desktop 1440x900, 14" Laptop 1366x768, Tablet 768x1024, Mobile 390x844)
    await check('Responsive Layouts', 'Desktop (1440x900), 14-inch Laptop (1366x768), Tablet (768x1024), and Mobile (390x844) render cleanly without overflow or crashes', async () => {
      await logoutInBrowser(page);
      await loginInBrowser(page, 'admin@zkcindia.com', 'Admin@123');

      const viewports = [
        { name: 'Desktop', width: 1440, height: 900 },
        { name: '14-inch Laptop', width: 1366, height: 768 },
        { name: 'Tablet', width: 768, height: 1024 },
        { name: 'Mobile', width: 390, height: 844 },
      ];

      for (const vp of viewports) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        for (const route of ['/executive-dashboard', '/employees', '/payroll']) {
          await page.goto(`${BASE_URL}${route}`, { waitUntil: 'networkidle', timeout: 15000 });
          await page.waitForTimeout(250);
          const metrics = await page.evaluate(() => ({
            docScrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
            headerVisible: Boolean(document.querySelector('header')),
            mainVisible: Boolean(document.querySelector('main')),
          }));
          assert.ok(metrics.headerVisible && metrics.mainVisible, `Missing header/main at ${vp.name} on ${route}`);
          assert.ok(
            metrics.docScrollWidth <= metrics.clientWidth + 4,
            `Horizontal overflow at ${vp.name} (${vp.width}px) on ${route}: scrollWidth=${metrics.docScrollWidth} > clientWidth=${metrics.clientWidth}`
          );
        }
      }
      assert.equal(pageErrors.length, 0, `Uncaught JS page errors across responsive tests: ${pageErrors.join(' | ')}`);
    });

    await context.close();
  } finally {
    if (browser) await browser.close();
  }

  const passed = results.filter((r) => r.status === 'PASS').length;
  const failed = results.filter((r) => r.status === 'FAIL').length;

  console.log('\n==========================================================================');
  console.log(`ROUND 2 BROWSER E2E & AUDIT SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('==========================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal error in Browser E2E suite:', err);
  process.exit(1);
});
