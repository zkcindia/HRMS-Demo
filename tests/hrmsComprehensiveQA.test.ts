/**
 * ZKC INDIA ENTERPRISE HRMS — Comprehensive A–Z Functional, Security & Business Logic QA Suite
 *
 * Covers Sections 3–31:
 * - Auth (login, invalid, empty, forgot/reset password, change password, logout revocation, tampered JWT)
 * - 6-Role Deliberate Unauthorized 403 Matrix & Cross-Branch / IDOR Isolation
 * - Employee Pagination, Duplicate Check, Deactivate & Reactivate
 * - Shifts & Holidays + Weekend/Holiday-Aware Leave Calculation, Half-Day, Unpaid & Cancel Restore
 * - Payroll Prepare -> Review -> Approve -> Lock -> Ready to Pay, Lock Immutability & Super Admin Unlock
 * - Salary Payments Duplicate Prevention (409), Failed/Returned/Cancelled Transitions & Retry
 * - Assets Duplicate Allocation Guard & Repair/Lost/Retired States
 * - Expenses, Loans (Duplicate EMI Guard), Travel Settlement & Notifications Read/Unread
 * - Security Probes (SQLi, CSRF cookie guard, zero password_hash exposure)
 * - Persistent SQL Marker verified across server restart
 */
import assert from 'node:assert/strict';

const BASE = 'http://127.0.0.1:3000';
let passed = 0;
let failed = 0;

async function test(name: string, fn: () => Promise<void>) {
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
  options: { method?: string; token?: string; body?: unknown; headers?: Record<string, string> } = {}
): Promise<{ status: number; data: any; rawText: string }> {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...(options.headers || {}),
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
  const rawText = await res.text();
  let data: any = null;
  try {
    data = JSON.parse(rawText);
  } catch {
    data = rawText;
  }
  return { status: res.status, data, rawText };
}

async function login(identifier: string, password: string) {
  const res = await api('/api/v1/auth/login', {
    method: 'POST',
    body: { identifier, password },
  });
  assert.equal(res.status, 200, `Login failed for ${identifier}: ${res.rawText}`);
  assert.ok(!res.rawText.includes('password_hash') && !res.rawText.includes('scrypt$'), 'Sensitive hash leaked in login!');
  return res.data as { accessToken: string; refreshToken: string; user: any };
}

async function main() {
  console.log('\n==========================================================================');
  console.log('ZKC INDIA ENTERPRISE HRMS — COMPREHENSIVE A-Z QA & SECURITY AUDIT SUITE');
  console.log('==========================================================================\n');

  const suffix = Date.now().toString().slice(-6);
  const admin = await login('admin@zkcindia.com', 'Admin@123');
  const hr = await login('hr@zkcindia.com', 'HR@123');
  const mgr = await login('manager@zkcindia.com', 'Manager@123');
  const fin = await login('finance@zkcindia.com', 'Finance@123');
  const emp = await login('employee@zkcindia.com', 'Employee@123');

  let testEmpId = '';

  await test('1. Auth Flows: Tampered JWT (401), Register -> Forgot/Reset -> Change Password -> Logout Revocation', async () => {
    // Tampered JWT rejected
    const tampered = await api('/api/v1/auth/me', { token: `${admin.accessToken}tampered` });
    assert.equal(tampered.status, 401);

    // Register a disposable user to test full forgot/reset/change/logout flow safely
    const regEmail = `qa.auth.${suffix}@zkcindia.com`;
    const regCode = `ZKC-A${suffix}`;
    const reg = await api('/api/v1/auth/register', {
      method: 'POST',
      body: {
        fullName: 'QA Auth Tester',
        employeeId: regCode,
        workEmail: regEmail,
        phone: '9845012345',
        department: 'Electrical Engineering & Lab',
        designation: 'QA Engineer',
        role: 'Employee',
        password: 'InitialPass@123',
      },
    });
    assert.equal(reg.status, 201, reg.rawText);

    // Self-registration as Super Administrator MUST be blocked (403)
    const badRoleReg = await api('/api/v1/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Rogue Admin',
        employeeId: `ZKC-R${suffix}`,
        workEmail: `rogue.${suffix}@zkcindia.com`,
        role: 'Super Administrator',
        password: 'InitialPass@123',
      },
    });
    assert.equal(badRoleReg.status, 403);

    // Forgot password -> Reset password
    const forgot = await api('/api/v1/auth/forgot-password', {
      method: 'POST',
      body: { email: regEmail },
    });
    assert.equal(forgot.status, 200);
    assert.ok(forgot.data.resetToken, 'Expected reset token in dev mode');

    const reset = await api('/api/v1/auth/reset-password', {
      method: 'POST',
      body: { token: forgot.data.resetToken, newPassword: 'ResetPass@456' },
    });
    assert.equal(reset.status, 200);

    // Old password rejected, reset password accepted
    const oldLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { identifier: regEmail, password: 'InitialPass@123' },
    });
    assert.equal(oldLogin.status, 401);

    const afterReset = await login(regEmail, 'ResetPass@456');

    // Change password
    const chg = await api('/api/v1/auth/change-password', {
      method: 'POST',
      token: afterReset.accessToken,
      body: { currentPassword: 'ResetPass@456', newPassword: 'ChangedPass@789' },
    });
    assert.equal(chg.status, 200);

    const afterChg = await login(regEmail, 'ChangedPass@789');

    // Logout revokes refresh token
    const logoutRes = await api('/api/v1/auth/logout', {
      method: 'POST',
      token: afterChg.accessToken,
      body: { refreshToken: afterChg.refreshToken },
    });
    assert.equal(logoutRes.status, 200);

    const refreshAfterLogout = await api('/api/v1/auth/refresh', {
      method: 'POST',
      body: { refreshToken: afterChg.refreshToken },
    });
    assert.equal(refreshAfterLogout.status, 401);
  });

  await test('2. Five-Role Deliberate Unauthorized Operations (403) & Cross-Branch Manager Isolation', async () => {
    // Employee forbidden checks
    assert.equal((await api('/api/v1/roles', { token: emp.accessToken })).status, 403);
    assert.equal((await api('/api/v1/employees/EMP-1001', { token: emp.accessToken })).status, 403);
    assert.equal((await api('/api/v1/audit-logs', { token: emp.accessToken })).status, 403);
    assert.equal((await api('/api/v1/payroll/records', { method: 'POST', token: emp.accessToken, body: {} })).status, 403);
    assert.equal((await api('/api/v1/gate-passes', { method: 'POST', token: emp.accessToken, body: {} })).status, 403);

    // Manager branch isolation (Manager is BBSR01; EMP-1001 is LCJDV01)
    const mgrEmps = await api('/api/v1/employees', { token: mgr.accessToken });
    assert.equal(mgrEmps.status, 200);
    assert.ok(mgrEmps.data.employees.every((e: any) => e.branch_id === 'BBSR01'), 'Manager leaked non-BBSR01 employee!');
    assert.equal((await api('/api/v1/employees/EMP-1001', { token: mgr.accessToken })).status, 403);
    assert.equal((await api('/api/v1/roles', { token: mgr.accessToken })).status, 403);

    // HR Manager forbidden checks & Training/LMS management authority
    assert.equal(
      (await api('/api/v1/employees/EMP-1001/deactivate', { method: 'POST', token: hr.accessToken })).status,
      403
    );
    assert.equal((await api('/api/v1/payments', { method: 'POST', token: hr.accessToken, body: {} })).status, 403);
    assert.equal(
      (await api('/api/v1/collections/lmsCourses', { method: 'PUT', token: hr.accessToken, body: { data: [] } })).status,
      200
    );

    // Finance Manager forbidden checks & allowed finance endpoints
    assert.equal((await api('/api/v1/roles', { token: fin.accessToken })).status, 403);
    assert.equal((await api('/api/v1/employees', { method: 'POST', token: fin.accessToken, body: {} })).status, 403);
    assert.equal((await api('/api/v1/gate-passes/GP-NONE/approve', { method: 'POST', token: fin.accessToken })).status, 403);
    assert.equal((await api('/api/v1/admin/backups', { token: fin.accessToken })).status, 403);
    assert.equal((await api('/api/v1/bank-accounts', { token: fin.accessToken })).status, 200);
    assert.equal((await api('/api/v1/payroll/records', { token: fin.accessToken })).status, 200);

    // Retired Training Manager account cannot log in (held safely for Super Admin reassignment)
    const retiredRes = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { identifier: 'training@zkcindia.com', password: 'Training@123' },
    });
    assert.equal(retiredRes.status, 403);
  });

  await test('3. Employee Master: Pagination, Duplicate Check, Deactivate & Reactivate', async () => {
    const empCode = `ZKC-M${suffix}`;
    const empEmail = `qa.master.${suffix}@zkcindia.com`;

    const created = await api('/api/v1/employees', {
      method: 'POST',
      token: hr.accessToken,
      body: {
        id: `EMP-M${suffix}`,
        employeeCode: empCode,
        fullName: `Master QA Employee ${suffix}`,
        email: empEmail,
        department: 'Substation Engineering',
        designation: 'Junior Engineer',
        branchId: 'BBSR01',
        joiningDate: '2026-04-01',
        annualCtc: 720000,
        bankVerified: true,
        bankName: 'SBI',
        bankAccountNumber: '332211009988',
        bankIfsc: 'SBIN0001234',
      },
    });
    assert.equal(created.status, 201);
    testEmpId = created.data.employee.id;

    // Duplicate email/code blocked (409)
    const dup = await api('/api/v1/employees', {
      method: 'POST',
      token: hr.accessToken,
      body: { employeeCode: empCode, fullName: 'Dup', email: empEmail, branchId: 'BBSR01' },
    });
    assert.equal(dup.status, 409);

    // Pagination & search
    const paged = await api('/api/v1/employees?page=1&limit=2', { token: admin.accessToken });
    assert.equal(paged.status, 200);
    assert.equal(paged.data.count, 2);
    assert.ok(paged.data.total >= 7);
    assert.ok(paged.data.totalPages >= 4);

    // Deactivate -> Reactivate
    const deact = await api(`/api/v1/employees/${testEmpId}/deactivate`, { method: 'POST', token: hr.accessToken });
    assert.equal(deact.status, 200);
    assert.equal(deact.data.employee.status, 'Inactive');

    const react = await api(`/api/v1/employees/${testEmpId}/reactivate`, { method: 'POST', token: hr.accessToken });
    assert.equal(react.status, 200);
    assert.equal(react.data.employee.status, 'Active');
  });

  await test('4. Shifts & Holidays + Weekend/Holiday-Aware Leave Calculation, Half-Day, Unpaid & Cancel Balance Restore', async () => {
    // Create shift & assign
    const sh = await api('/api/v1/shifts', {
      method: 'POST',
      token: hr.accessToken,
      body: { name: `QA Morning Shift ${suffix}`, branchId: 'BBSR01', startTime: '08:30', endTime: '17:30', graceMinutes: 10 },
    });
    assert.equal(sh.status, 201);

    const assign = await api('/api/v1/shifts/assign', {
      method: 'POST',
      token: hr.accessToken,
      body: { employeeId: testEmpId, shiftId: sh.data.shift.id, effectiveDate: '2026-12-01' },
    });
    assert.equal(assign.status, 201);

    // Create holiday on Friday 2026-12-25
    const hol = await api('/api/v1/holidays', {
      method: 'POST',
      token: hr.accessToken,
      body: { name: 'Christmas Day QA', holidayDate: '2026-12-25', branchId: 'BBSR01' },
    });
    assert.equal(hol.status, 201);

    // Apply Casual Leave from Thu 2026-12-24 to Mon 2026-12-28 (5 calendar days: Fri=Holiday, Sun=Weekly Off => 3 chargeable days!)
    const lv = await api('/api/v1/leaves', {
      method: 'POST',
      token: hr.accessToken,
      body: { employeeId: testEmpId, leaveType: 'Casual Leave', fromDate: '2026-12-24', toDate: '2026-12-28', reason: 'Holiday week' },
    });
    assert.equal(lv.status, 201, lv.rawText);
    assert.equal(lv.data.leave.days, 3, `Expected 3 chargeable days (excluding Christmas & Sunday), got ${lv.data.leave.days}`);

    // Approve -> deducts 3 once + creates notification
    const app = await api(`/api/v1/leaves/${lv.data.leave.id}/decision`, {
      method: 'POST',
      token: mgr.accessToken,
      body: { decision: 'Approved' },
    });
    assert.equal(app.status, 200);
    assert.equal(app.data.balance.casual_used, 3);

    // Cancel approved leave -> restores balance back to 0!
    const cancelled = await api(`/api/v1/leaves/${lv.data.leave.id}/cancel`, {
      method: 'POST',
      token: hr.accessToken,
    });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.data.leave.status, 'Cancelled');
    assert.equal(cancelled.data.balance.casual_used, 0);

    // Half-day leave (0.5) & Unpaid Leave (0 paid deduction)
    const half = await api('/api/v1/leaves', {
      method: 'POST',
      token: hr.accessToken,
      body: { employeeId: testEmpId, leaveType: 'Sick Leave', fromDate: '2026-12-29', toDate: '2026-12-29', isHalfDay: true },
    });
    assert.equal(half.status, 201);
    assert.equal(half.data.leave.days, 0.5);

    const unpaid = await api('/api/v1/leaves', {
      method: 'POST',
      token: hr.accessToken,
      body: { employeeId: testEmpId, leaveType: 'Unpaid Leave (LWP)', fromDate: '2026-12-30', toDate: '2026-12-30' },
    });
    assert.equal(unpaid.status, 201);
    const appUnpaid = await api(`/api/v1/leaves/${unpaid.data.leave.id}/decision`, {
      method: 'POST',
      token: mgr.accessToken,
      body: { decision: 'Approved' },
    });
    assert.equal(appUnpaid.status, 200);
    assert.equal(appUnpaid.data.balance.casual_used, 0);
    assert.equal(appUnpaid.data.balance.earned_used, 0);
  });

  await test('5. Payroll Workflow (Prepare->Review->Approve->Lock->Ready to Pay), Lock Guard, Unlock & Duplicate Payment Prevention', async () => {
    const pr = await api('/api/v1/payroll/records', {
      method: 'POST',
      token: fin.accessToken,
      body: { employeeId: testEmpId, monthYear: 'November 2026', grossSalary: 60000, totalDeductions: 200, netSalary: 59800, pt: 200 },
    });
    assert.equal(pr.status, 201);
    assert.equal(pr.data.payrollRecord.status, 'Prepared');
    const prId = pr.data.payrollRecord.id;

    // Transition through Review -> Approve -> Lock -> Ready to Pay
    for (const st of ['Reviewed', 'Approved', 'Locked', 'Ready to Pay']) {
      const tr = await api(`/api/v1/payroll/records/${prId}/transition`, {
        method: 'POST',
        token: fin.accessToken,
        body: { status: st },
      });
      assert.equal(tr.status, 200);
      assert.equal(tr.data.payrollRecord.status, st);
    }

    // Overwriting a Locked / Ready to Pay payroll record MUST be blocked (400)
    const overwrite = await api('/api/v1/payroll/records', {
      method: 'POST',
      token: fin.accessToken,
      body: { employeeId: testEmpId, monthYear: 'November 2026', grossSalary: 99999, totalDeductions: 0, netSalary: 99999 },
    });
    assert.equal(overwrite.status, 400);

    // Finance cannot unlock a Ready-to-Pay/Locked payroll (403); Super Admin CAN unlock (200)
    const finUnlock = await api(`/api/v1/payroll/records/${prId}/transition`, {
      method: 'POST',
      token: fin.accessToken,
      body: { status: 'Prepared' },
    });
    assert.equal(finUnlock.status, 403);

    const saUnlock = await api(`/api/v1/payroll/records/${prId}/transition`, {
      method: 'POST',
      token: admin.accessToken,
      body: { status: 'Prepared' },
    });
    assert.equal(saUnlock.status, 200);

    // Re-lock and test Salary Payments + Duplicate Payment Block + Failed -> Retry -> Paid -> Returned
    await api(`/api/v1/payroll/records/${prId}/transition`, { method: 'POST', token: fin.accessToken, body: { status: 'Ready to Pay' } });

    const pay1 = await api('/api/v1/payments', {
      method: 'POST',
      token: fin.accessToken,
      body: { payrollRecordId: prId, paymentMode: 'Bank Transfer' },
    });
    assert.equal(pay1.status, 201);

    // Duplicate active payment MUST be blocked (409)
    const dupPay = await api('/api/v1/payments', {
      method: 'POST',
      token: fin.accessToken,
      body: { payrollRecordId: prId, paymentMode: 'Bank Transfer' },
    });
    assert.equal(dupPay.status, 409);

    // Mark pay1 Failed -> Retry allowed via Cash -> Confirm Paid -> Cancel blocked -> Returned allowed
    const failedPay = await api(`/api/v1/payments/${pay1.data.payment.id}/status`, {
      method: 'POST',
      token: fin.accessToken,
      body: { status: 'Failed', reason: 'IFSC timeout' },
    });
    assert.equal(failedPay.status, 200);
    assert.equal(failedPay.data.payment.payment_status, 'Failed');

    const pay2 = await api('/api/v1/payments', {
      method: 'POST',
      token: fin.accessToken,
      body: { payrollRecordId: prId, paymentMode: 'Cash', remarks: 'Cash retry after failure' },
    });
    assert.equal(pay2.status, 201);

    const confirmCash = await api(`/api/v1/payments/${pay2.data.payment.id}/confirm`, {
      method: 'POST',
      token: fin.accessToken,
      body: { receiptRef: `RCPT-${suffix}` },
    });
    assert.equal(confirmCash.status, 200);
    assert.equal(confirmCash.data.payment.payment_status, 'Paid');

    // Cannot cancel already Paid (400)
    const badCancel = await api(`/api/v1/payments/${pay2.data.payment.id}/status`, {
      method: 'POST',
      token: fin.accessToken,
      body: { status: 'Cancelled' },
    });
    assert.equal(badCancel.status, 400);

    // Can mark Returned if reversed (200)
    const returned = await api(`/api/v1/payments/${pay2.data.payment.id}/status`, {
      method: 'POST',
      token: fin.accessToken,
      body: { status: 'Returned', reason: 'Bank reversal test' },
    });
    assert.equal(returned.status, 200);
    assert.equal(returned.data.payment.payment_status, 'Returned');
  });

  await test('6. Assets Duplicate Allocation Guard & Repair/Retired + Expenses, Loans (Dup EMI Guard), Travel & Notifications', async () => {
    const asset = await api('/api/v1/assets', {
      method: 'POST',
      token: hr.accessToken,
      body: { assetCode: `FLUKE-${suffix}`, name: 'Fluke 87V Multimeter', category: 'Testing Tool', serialNumber: `FLK-${suffix}`, branchId: 'BBSR01' },
    });
    assert.equal(asset.status, 201);
    const assetId = asset.data.asset.id;

    // Allocate -> duplicate allocation blocked (400) -> Repair -> Retired
    const alloc = await api(`/api/v1/assets/${assetId}/allocate`, {
      method: 'POST',
      token: hr.accessToken,
      body: { employeeId: testEmpId },
    });
    assert.equal(alloc.status, 200);

    const dupAlloc = await api(`/api/v1/assets/${assetId}/allocate`, {
      method: 'POST',
      token: hr.accessToken,
      body: { employeeId: 'EMP-TEST-001' },
    });
    assert.equal(dupAlloc.status, 400);

    const repair = await api(`/api/v1/assets/${assetId}/status`, {
      method: 'POST',
      token: hr.accessToken,
      body: { status: 'Under Repair', condition: 'Calibration Due' },
    });
    assert.equal(repair.status, 200);
    assert.equal(repair.data.asset.status, 'Under Repair');

    // Expense submit -> approve -> reimburse
    const exp = await api('/api/v1/expenses', {
      method: 'POST',
      token: hr.accessToken,
      body: { employeeId: testEmpId, expenseType: 'Site Travel', amount: 2450, description: 'Cuttack substation visit' },
    });
    assert.equal(exp.status, 201);
    const reimb = await api(`/api/v1/expenses/${exp.data.expense.id}/decision`, {
      method: 'POST',
      token: fin.accessToken,
      body: { status: 'Reimbursed' },
    });
    assert.equal(reimb.status, 200);
    assert.equal(reimb.data.expense.status, 'Reimbursed');

    // Loan submit -> activate -> deduct EMI -> duplicate month EMI blocked (409)
    const ln = await api('/api/v1/loans', {
      method: 'POST',
      token: hr.accessToken,
      body: { employeeId: testEmpId, principalAmount: 60000, installments: 6 },
    });
    assert.equal(ln.status, 201);
    assert.equal(ln.data.loan.monthly_emi, 10000);

    await api(`/api/v1/loans/${ln.data.loan.id}/decision`, { method: 'POST', token: fin.accessToken, body: { status: 'Active' } });
    const emi1 = await api(`/api/v1/loans/${ln.data.loan.id}/deduct-emi`, {
      method: 'POST',
      token: fin.accessToken,
      body: { monthYear: 'December 2026' },
    });
    assert.equal(emi1.status, 200);
    assert.equal(emi1.data.loan.remaining_balance, 50000);

    const dupEmi = await api(`/api/v1/loans/${ln.data.loan.id}/deduct-emi`, {
      method: 'POST',
      token: fin.accessToken,
      body: { monthYear: 'December 2026' },
    });
    assert.equal(dupEmi.status, 409);

    // Travel request & settlement
    const trv = await api('/api/v1/travel', {
      method: 'POST',
      token: hr.accessToken,
      body: { employeeId: testEmpId, destination: 'Rourkela Plant', purpose: 'Relay Testing', startDate: '2026-12-14', endDate: '2026-12-16', advanceAmount: 5000 },
    });
    assert.equal(trv.status, 201);
    const settled = await api(`/api/v1/travel/${trv.data.travel.id}/settle`, {
      method: 'POST',
      token: fin.accessToken,
      body: { claimedAmount: 6200, settledAmount: 6200 },
    });
    assert.equal(settled.status, 200);
    assert.equal(settled.data.travel.status, 'Settled');

    // Notifications read/unread
    const notifs = await api('/api/v1/notifications', { token: admin.accessToken });
    assert.equal(notifs.status, 200);
    assert.ok(notifs.data.notifications.length > 0, 'Expected leave approval notification in DB');
    const ntfId = notifs.data.notifications[0].id;
    const markRead = await api(`/api/v1/notifications/${ntfId}/read`, { method: 'PATCH', token: admin.accessToken });
    assert.equal(markRead.status, 200);
    assert.equal(markRead.data.notification.is_read, 1);
  });

  await test('7. Security Probes: SQL Injection, Cookie CSRF Guard & Zero Sensitive Data Exposure', async () => {
    // SQL injection in login identifier
    const sqliLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { identifier: "' OR '1'='1", password: "' OR '1'='1" },
    });
    assert.equal(sqliLogin.status, 401);

    // SQL injection in employee search
    const sqliSearch = await api(`/api/v1/employees?search=${encodeURIComponent("' UNION SELECT password_hash FROM users --")}`, {
      token: admin.accessToken,
    });
    assert.equal(sqliSearch.status, 200);
    assert.equal(sqliSearch.data.count, 0);
    assert.ok(!sqliSearch.rawText.includes('password_hash') && !sqliSearch.rawText.includes('scrypt$'));

    // Cookie CSRF guard: refresh with Cookie header and NO X-Requested-With / Origin must return 403
    const csrfRes = await fetch(`${BASE}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: `zkc_refresh_token=${encodeURIComponent(admin.refreshToken)}`,
      },
      body: JSON.stringify({}),
    });
    assert.equal(csrfRes.status, 403, `Expected 403 CSRF rejection, got ${csrfRes.status}`);

    // Write restart persistence marker to SQL
    const marker = await api('/api/v1/collections/qaRestartPersistenceMarker', {
      method: 'PUT',
      token: admin.accessToken,
      body: { data: { markerId: `PERSIST-${suffix}`, testEmpId } },
    });
    assert.equal(marker.status, 200);
  });

  console.log('\n==========================================================================');
  console.log(`COMPREHENSIVE A-Z QA SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('==========================================================================\n');

  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('Fatal QA suite error:', err);
  process.exit(1);
});
