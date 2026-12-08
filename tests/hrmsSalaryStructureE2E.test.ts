/**
 * ZKC INDIA ENTERPRISE HRMS — Real Browser E2E Verification for Salary Structure & Review Salary Panel
 *
 * Launches real headless Chromium via Playwright against http://127.0.0.1:3000 to verify:
 * 1. Super Admin Login & Shell Load
 * 2. System Settings -> Company Salary Structure Policy card & live ₹30,000 preview
 * 3. Employee 360 (2. Employment) -> Configure Salary Structure (₹30,000 Monthly Gross auto-calc -> Save -> Full Reload Persistence)
 * 4. Payroll -> Review Salary drawer for configured ₹30,000 employee shows real 6-component earnings (zero Medical-only distortion)
 * 5. Payroll -> Review Salary drawer for unconfigured employee shows exact warning & disables Approve Salary button (zero ₹1,742 Medical leakage)
 * 6. Restore original seeded data cleanly & verify zero uncaught page errors
 */
import assert from 'node:assert/strict';
import { chromium, type Browser, type Page } from 'playwright';

const BASE_URL = process.env.HRMS_BASE_URL || 'http://127.0.0.1:3000';
const EXACT_WARNING =
  'Salary structure is not configured. Please configure employee salary components in Employee 360 before approving payroll.';

let passed = 0;
let failed = 0;

async function check(name: string, fn: () => Promise<void>) {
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

async function apiLogin(identifier: string, password: string): Promise<string> {
  const res = await fetch(`${BASE_URL}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    body: JSON.stringify({ identifier, password }),
  });
  const data = await res.json();
  assert.equal(res.status, 200, `API login failed: ${JSON.stringify(data)}`);
  return data.accessToken;
}

async function loginInBrowser(page: Page, email: string, password: string): Promise<void> {
  await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle', timeout: 25000 });
  const emailInput = page.locator('input[type="text"], input[type="email"]').first();
  const passInput = page.locator('input[type="password"]').first();
  await emailInput.waitFor({ state: 'visible', timeout: 15000 });
  await emailInput.fill(email);
  await passInput.fill(password);
  await page.locator('button[type="submit"]').first().click();
  await page.locator('main').waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(800);
}

async function goToRoute(page: Page, path: string): Promise<void> {
  await page.goto(`${BASE_URL}${path}`, { waitUntil: 'networkidle', timeout: 25000 });
  await page.locator('main').waitFor({ state: 'visible', timeout: 15000 });
  await page.waitForTimeout(700);
}

async function openEmployee360EmploymentTab(page: Page, employeeName: string): Promise<void> {
  await goToRoute(page, '/employees');
  const searchInput = page.locator('input[placeholder*="Search" i]').first();
  await searchInput.fill(employeeName);
  await page.waitForTimeout(400);

  const row = page.locator('tr').filter({ hasText: employeeName }).first();
  await row.waitFor({ state: 'visible', timeout: 10000 });
  await row.locator('button').filter({ hasText: /^View$/i }).first().click();
  await page.waitForTimeout(700);

  const empTab = page.locator('button').filter({ hasText: /2\.\s*Employment/i }).first();
  await empTab.waitFor({ state: 'visible', timeout: 10000 });
  await empTab.click();
  await page.waitForTimeout(500);
}

async function main() {
  console.log('\n=================================================================================');
  console.log('ZKC INDIA ENTERPRISE HRMS — SALARY STRUCTURE PLAYWRIGHT BROWSER E2E VERIFICATION');
  console.log('=================================================================================\n');

  const adminToken = await apiLogin('admin@zkcindia.com', 'Admin@123');
  const suffix = Date.now().toString().slice(-5);
  const targetSeededName = 'Sneha Kulkarni';
  const unconfEmpId = `EMP-E2E-UNCONF-${suffix}`;
  const unconfEmpName = `E2E Unconfigured ${suffix}`;

  const browser: Browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page: Page = await context.newPage();

  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

  let originalAnnualCtc = '720000';
  let originalCollectionEmployees: unknown[] | null = null;

  try {
    await check('1. Login as Super Administrator in Chromium', async () => {
      await loginInBrowser(page, 'admin@zkcindia.com', 'Admin@123');
      const mainText = await page.locator('main').innerText();
      assert.ok(mainText.length > 50, 'Dashboard main shell must render');
    });

    await check('2. System Settings -> Company Salary Structure Policy & Live ₹30,000 Preview', async () => {
      await goToRoute(page, '/settings');
      const policyCard = page.getByTestId('company-salary-policy-section');
      await policyCard.waitFor({ state: 'visible', timeout: 10000 });
      const cardText = await policyCard.innerText();
      assert.ok(cardText.includes('Company Salary Structure Policy'), 'Policy card heading visible');
      assert.ok(cardText.includes('₹15,000'), 'Live preview shows ₹15,000 Basic');
      assert.ok(cardText.includes('₹7,500'), 'Live preview shows ₹7,500 HRA');
      assert.ok(cardText.includes('₹1,600'), 'Live preview shows ₹1,600 Conveyance');
      assert.ok(cardText.includes('₹1,250'), 'Live preview shows ₹1,250 Medical');
      assert.ok(cardText.includes('₹4,650'), 'Live preview shows ₹4,650 Special');
      assert.ok(cardText.includes('₹30,000'), 'Live preview shows ₹30,000 Gross');
    });

    await check('3. Employee 360 (2. Employment) -> Configure Salary Structure (₹30,000 Gross) & Reload Persistence', async () => {
      await openEmployee360EmploymentTab(page, targetSeededName);

      const configBtn = page.getByTestId('configure-salary-structure-btn');
      await configBtn.waitFor({ state: 'visible', timeout: 10000 });
      await configBtn.click();
      await page.waitForTimeout(400);

      originalAnnualCtc = await page.getByTestId('salary-annual-ctc-input').inputValue();

      // Enter Monthly Gross ₹30,000 and assert policy auto-calculation
      await page.getByTestId('salary-monthly-gross-input').fill('30000');
      await page.waitForTimeout(300);

      assert.equal(await page.getByTestId('salary-basic-input').inputValue(), '15000');
      assert.equal(await page.getByTestId('salary-hra-input').inputValue(), '7500');
      assert.equal((await page.getByTestId('salary-computed-gross').innerText()).trim(), '₹30,000');

      // Save Salary Structure to SQLite
      await page.getByTestId('save-salary-structure-submit-btn').click();
      await page.waitForTimeout(1000);

      // Reload & re-open Employee 360 to prove persistence across page refresh
      await openEmployee360EmploymentTab(page, targetSeededName);
      const persistedText = await page.locator('body').innerText();
      assert.ok(persistedText.includes('₹15,000'), 'Reloaded Employee 360 displays persisted ₹15,000 Basic');
      assert.ok(persistedText.includes('₹7,500'), 'Reloaded Employee 360 displays persisted ₹7,500 HRA');
      assert.ok(persistedText.includes('₹1,600'), 'Reloaded Employee 360 displays persisted ₹1,600 Conveyance');
      assert.ok(persistedText.includes('₹1,250'), 'Reloaded Employee 360 displays persisted ₹1,250 Medical');
      assert.ok(persistedText.includes('₹4,650'), 'Reloaded Employee 360 displays persisted ₹4,650 Special');
    });

    await check('4. Payroll -> Review Salary Drawer: Historical Ready-to-Pay Stays Immutable & Configured Employee Shows Real 6-Component Earnings', async () => {
      await goToRoute(page, '/payroll');

      // Click Prepare Salary so any unlocked drafts use updated salary structures while locked records stay immutable
      const prepBtn = page.locator('button').filter({ hasText: /Prepare Salary|Recalculate/i }).first();
      if (await prepBtn.isVisible().catch(() => false)) {
        await prepBtn.click();
        await page.waitForTimeout(900);
      }

      const payrollSearch = page.locator('input[placeholder*="Search employee" i]').first();
      await payrollSearch.waitFor({ state: 'visible', timeout: 10000 });
      await payrollSearch.fill(targetSeededName);
      await page.waitForTimeout(500);

      const row = page.locator('tr').filter({ hasText: targetSeededName }).first();
      await row.waitFor({ state: 'visible', timeout: 10000 });
      await row.locator('button').filter({ hasText: /Review|View/i }).first().click();
      await page.waitForTimeout(500);

      const drawer = page.locator('.fixed.inset-0').filter({ hasText: 'Review Salary' }).last();
      await drawer.waitFor({ state: 'visible', timeout: 10000 });
      const drawerText = await drawer.innerText();
      assert.ok(drawerText.includes('Basic Salary'), 'Review Salary shows Basic Salary');
      assert.ok(drawerText.includes('HRA'), 'Review Salary shows HRA');
      assert.ok(drawerText.includes('Conveyance'), 'Review Salary shows Conveyance');
      assert.ok(drawerText.includes('Medical Allowance'), 'Review Salary shows Medical Allowance');
      assert.ok(drawerText.includes('Special Allowance'), 'Review Salary shows Special Allowance');
      // If locked Ready-to-Pay record existed, verify it stayed immutable (₹60,000 Basic / ₹1,10,000 Gross);
      // otherwise if unlocked draft, verify the newly saved ₹15,000 Basic / ₹30,000 Gross!
      if (drawerText.includes('Ready to Pay') || drawerText.includes('Approved') || drawerText.includes('Paid')) {
        assert.ok(drawerText.includes('₹60,000'), 'Locked/Ready-to-Pay payroll record preserved original ₹60,000 Basic');
        assert.ok(drawerText.includes('₹1,10,000'), 'Locked/Ready-to-Pay payroll record preserved original ₹1,10,000 Gross');
      } else {
        assert.ok(drawerText.includes('₹15,000'), 'Unlocked draft displays newly saved ₹15,000 Basic');
        assert.ok(drawerText.includes('₹30,000'), 'Unlocked draft displays newly saved ₹30,000 Gross');
      }
      assert.ok(!drawerText.includes(EXACT_WARNING), 'Configured employee must NOT show missing structure warning');

      // Close drawer cleanly
      await drawer.locator('button').filter({ hasText: /^Close$/i }).first().click();
      await page.waitForTimeout(300);
    });

    await check('5. Payroll -> Review Salary Drawer: Unlocked ₹30,000 Employee Shows Exact Split & Unconfigured Employee Blocks Approval', async () => {
      // Inject two clean temporary employees into collection:
      // (a) Configured ₹30,000 Monthly Gross employee (unlocked draft -> exact ₹15,000 / ₹7,500 / ₹1,600 / ₹1,250 / ₹4,650)
      // (b) Unconfigured ₹0 employee (exact missing-structure warning + disabled Approve button + zero ₹1,742 leakage)
      const bootRes = await fetch(`${BASE_URL}/api/v1/bootstrap`, {
        headers: { Authorization: `Bearer ${adminToken}`, 'X-Requested-With': 'XMLHttpRequest' },
      });
      const bootData = await bootRes.json();
      const existingList = Array.isArray(bootData?.collections?.employees) ? bootData.collections.employees : [];
      originalCollectionEmployees = existingList;

      const confTempName = `E2E Configured30K ${suffix}`;
      const tempConfEmp = {
        id: `EMP-E2E-CONF-${suffix}`,
        employeeCode: `ZKC-C30-${suffix}`,
        fullName: confTempName,
        email: `e2e.conf30k.${suffix}@zkcindia.com`,
        phone: '+91 9810000222',
        department: 'Finance & Accounts',
        designation: 'Executive',
        branch: 'Lightcircle Bapuji Nagar',
        branchId: 'BBSR01',
        joinDate: '2025-01-01',
        status: 'Active',
        role: 'Employee',
        annualCtc: 360000,
        monthlyCtc: 30000,
        basicSalary: 15000,
        hra: 7500,
        conveyanceAllowance: 1600,
        medicalAllowance: 1250,
        specialAllowance: 4650,
        otherAllowances: 0,
        grossSalary: 30000,
        pfApplicable: true,
        esiApplicable: false,
        ptApplicable: true,
        salaryStructureConfigured: true,
      };

      const tempUnconfEmp = {
        id: unconfEmpId,
        employeeCode: `ZKC-E2E-${suffix}`,
        fullName: unconfEmpName,
        email: `e2e.unconf.${suffix}@zkcindia.com`,
        phone: '+91 9810000111',
        department: 'Operations',
        designation: 'Associate',
        branch: 'Lightcircle Bapuji Nagar',
        branchId: 'BBSR01',
        joinDate: '2026-04-01',
        status: 'Active',
        role: 'Employee',
        annualCtc: 0,
        monthlyCtc: 0,
        basicSalary: 0,
        hra: 0,
        conveyanceAllowance: 0,
        medicalAllowance: 0,
        specialAllowance: 0,
        otherAllowances: 0,
        salaryStructureConfigured: false,
      };

      const putRes = await fetch(`${BASE_URL}/api/v1/collections/employees`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ data: [tempConfEmp, tempUnconfEmp, ...existingList] }),
      });
      assert.equal(putRes.status, 200, 'Inject temporary E2E employees failed');

      await goToRoute(page, '/payroll');
      const prepBtn = page.locator('button').filter({ hasText: /Prepare Salary|Recalculate/i }).first();
      if (await prepBtn.isVisible().catch(() => false)) {
        await prepBtn.click();
        await page.waitForTimeout(900);
      }

      // (a) Verify ₹30,000 configured employee in Review Salary Drawer
      const payrollSearch = page.locator('input[placeholder*="Search employee" i]').first();
      await payrollSearch.waitFor({ state: 'visible', timeout: 10000 });
      await payrollSearch.fill(confTempName);
      await page.waitForTimeout(500);

      const confRow = page.locator('tr').filter({ hasText: confTempName }).first();
      await confRow.waitFor({ state: 'visible', timeout: 10000 });
      await confRow.locator('button').filter({ hasText: /Review|View/i }).first().click();
      await page.waitForTimeout(500);

      const confDrawer = page.locator('.fixed.inset-0').filter({ hasText: 'Review Salary' }).last();
      await confDrawer.waitFor({ state: 'visible', timeout: 10000 });
      const confDrawerText = await confDrawer.innerText();
      assert.ok(confDrawerText.includes('₹15,000'), 'Configured ₹30,000 Review Salary displays ₹15,000 Basic');
      assert.ok(confDrawerText.includes('₹7,500'), 'Configured ₹30,000 Review Salary displays ₹7,500 HRA');
      assert.ok(confDrawerText.includes('₹1,600'), 'Configured ₹30,000 Review Salary displays ₹1,600 Conveyance');
      assert.ok(confDrawerText.includes('₹1,250'), 'Configured ₹30,000 Review Salary displays ₹1,250 Medical');
      assert.ok(confDrawerText.includes('₹4,650'), 'Configured ₹30,000 Review Salary displays ₹4,650 Special');
      assert.ok(confDrawerText.includes('₹30,000'), 'Configured ₹30,000 Review Salary displays ₹30,000 Gross');
      assert.ok(!confDrawerText.includes(EXACT_WARNING), 'Configured employee shows no missing-structure warning');

      await confDrawer.locator('button').filter({ hasText: /^Close$/i }).first().click();
      await page.waitForTimeout(300);

      // (b) Verify unconfigured employee in Review Salary Drawer
      await payrollSearch.fill(unconfEmpName);
      await page.waitForTimeout(500);

      const row = page.locator('tr').filter({ hasText: unconfEmpName }).first();
      await row.waitFor({ state: 'visible', timeout: 10000 });
      await row.locator('button').filter({ hasText: /Review|View/i }).first().click();
      await page.waitForTimeout(500);

      const drawer = page.locator('.fixed.inset-0').filter({ hasText: 'Review Salary' }).last();
      await drawer.waitFor({ state: 'visible', timeout: 10000 });

      const alertsEl = drawer.getByTestId('review-salary-validation-alerts');
      await alertsEl.waitFor({ state: 'visible', timeout: 5000 });
      const alertText = await alertsEl.innerText();
      assert.ok(alertText.includes(EXACT_WARNING), `Expected exact missing warning, got: ${alertText}`);

      const drawerText = await drawer.innerText();
      assert.ok(!drawerText.includes('1,742'), 'Unconfigured employee must never display leaked ₹1,742 Medical Allowance');

      const approveBtn = drawer.getByTestId('drawer-approve-salary-btn');
      await approveBtn.waitFor({ state: 'visible', timeout: 5000 });
      assert.equal(await approveBtn.isDisabled(), true, 'Approve Salary button MUST be disabled');
    });

    await check('6. Restore Seeded Data Cleanly & Verify Zero Uncaught Page Errors', async () => {
      // Restore original collection & Sneha Kulkarni's original SQL salary structure cleanly
      if (originalCollectionEmployees) {
        await fetch(`${BASE_URL}/api/v1/collections/employees`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify({ data: originalCollectionEmployees }),
        });
      }
      await fetch(`${BASE_URL}/api/v1/employees/EMP-1006/salary-structure`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          annualCtc: Number(originalAnnualCtc || 1560000),
          monthlyCtc: 130000,
          monthlyGross: 110000,
          basicSalary: 60000,
          hra: 24000,
          conveyanceAllowance: 4000,
          medicalAllowance: 0,
          specialAllowance: 22000,
          otherAllowances: 0,
          reason: 'Restore original seeded salary after Playwright E2E verification',
        }),
      });

      assert.equal(pageErrors.length, 0, `Uncaught page errors: ${pageErrors.join(' | ')}`);
    });
  } finally {
    if (originalCollectionEmployees) {
      await fetch(`${BASE_URL}/api/v1/collections/employees`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ data: originalCollectionEmployees }),
      }).catch(() => {});
    }
    await browser.close();
  }

  console.log('\n---------------------------------------------------------------------------------');
  console.log(`PLAYWRIGHT SALARY STRUCTURE E2E SUMMARY: ${passed} passed, ${failed} failed`);
  console.log('---------------------------------------------------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal E2E error:', err);
  process.exit(1);
});
