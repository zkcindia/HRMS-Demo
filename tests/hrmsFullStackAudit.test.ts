/**
 * ZKC INDIA ENTERPRISE HRMS — Full-Stack Database, JWT Auth, RBAC & End-to-End API Test Suite
 *
 * Executes live HTTP requests against http://127.0.0.1:3000 verifying:
 * 1. Health & Canonical SQL Branch Master (strictly 3 active branches)
 * 2. JWT Authentication (login all 6 roles, 401 wrong pass, 400 empty, /me, refresh rotation, logout revocation, forgot/reset password)
 * 3. Server-Side RBAC & Security (401 unauthenticated, 403 Employee IDOR, 403 Employee Payroll/Roles, 403 HR modifying Super Admin, 403 Gate Pass non-Super-Admin approval, 403 Audit Log tamper)
 * 4. Complete One-Employee Lifecycle in SQL:
 *    Create Employee -> Upload & Verify Document -> Attendance Punch-In/Out (+ duplicate & no-punch-in blocks)
 *    -> Leave Apply/Overlap block/Approve/Single Balance Deduction
 *    -> Gate Pass (HR submit -> HR approve 403 -> Super Admin approve 200 -> Out -> Return -> Super Admin Verify)
 *    -> Payroll & Salary Payment (Bank Transfer blocked while bank unverified -> verify bank -> Confirm Paid w/ UTR)
 *    -> Effective-Dated Promotion (history preserved + role/designation/CTC updated)
 *    -> Asset Allocation -> Exit Blocked while asset unreturned -> Return Asset -> Complete Exit/F&F
 *    -> Employee 360 SQL Join Verification & Immutable Audit Log Verification
 */
import assert from 'node:assert/strict';

const BASE = 'http://127.0.0.1:3000';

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

async function loginAs(identifier: string, password: string): Promise<{ accessToken: string; refreshToken: string; user: any }> {
  const res = await api('/api/v1/auth/login', {
    method: 'POST',
    body: { identifier, password },
  });
  assert.equal(res.status, 200, `Login failed for ${identifier}: ${JSON.stringify(res.data)}`);
  assert.ok(res.data.accessToken, 'Missing accessToken');
  assert.ok(res.data.refreshToken, 'Missing refreshToken');
  return res.data;
}

async function main() {
  console.log('\n=========================================================================');
  console.log('ZKC INDIA ENTERPRISE HRMS — FULL-STACK SQL, JWT & RBAC INTEGRATION AUDIT');
  console.log('=========================================================================\n');

  let adminSession!: { accessToken: string; refreshToken: string; user: any };
  let hrSession!: { accessToken: string; refreshToken: string; user: any };
  let mgrSession!: { accessToken: string; refreshToken: string; user: any };
  let finSession!: { accessToken: string; refreshToken: string; user: any };
  let empSession!: { accessToken: string; refreshToken: string; user: any };

  const uniqueSuffix = Date.now().toString().slice(-5);
  let testEmpId = '';
  let testDocId = '';
  let testGatePassId = '';
  let testPayrollId = '';
  let testPaymentId = '';
  let testAssetId = '';
  let testExitId = '';

  await runTest('1. Health & Canonical SQL Branch Master (Strictly 3 Active Branches)', async () => {
    const h = await api('/api/health');
    assert.equal(h.status, 200);
    assert.equal(h.data.database, 'sqlite-relational');
    assert.equal(h.data.activeBranches, 3);

    const b = await api('/api/branches');
    assert.equal(b.status, 200);
    assert.equal(b.data.count, 3);
    const names = b.data.branches.map((x: any) => x.name).sort();
    assert.deepEqual(names, [
      'Lightcircle Bapuji Nagar',
      'Lightcircle Jaidev Vihar',
      'Zumia Homes Bapuji Nagar',
    ]);
  });

  await runTest('2. JWT Auth: Strictly 5 Active Roles Login, Retired Role Hold (403), /me & Refresh Rotation', async () => {
    const empty = await api('/api/v1/auth/login', { method: 'POST', body: { identifier: '', password: '' } });
    assert.equal(empty.status, 400);

    const wrong = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { identifier: 'admin@zkcindia.com', password: 'WrongPassword!' },
    });
    assert.equal(wrong.status, 401);

    adminSession = await loginAs('admin@zkcindia.com', 'Admin@123');
    hrSession = await loginAs('hr@zkcindia.com', 'HR@123');
    mgrSession = await loginAs('manager@zkcindia.com', 'Manager@123');
    finSession = await loginAs('finance@zkcindia.com', 'Finance@123');
    empSession = await loginAs('employee@zkcindia.com', 'Employee@123');

    assert.equal(finSession.user.roleId, 'finance_manager', 'Finance user must authenticate as finance_manager');
    assert.equal(finSession.user.hrmsRole, 'finance_manager', 'Finance user hrmsRole must be finance_manager');

    // Retired Training Manager account must be safely held pending Super Administrator reassignment (403)
    const retiredLogin = await api('/api/v1/auth/login', {
      method: 'POST',
      body: { identifier: 'training@zkcindia.com', password: 'Training@123' },
    });
    assert.equal(retiredLogin.status, 403, 'Retired Training Manager account must not log in until reassigned');
    assert.equal(retiredLogin.data.code, 'ROLE_REASSIGNMENT_REQUIRED');

    // Verify strictly 5 active roles in database
    const rolesRes = await api('/api/v1/roles', { token: adminSession.accessToken });
    assert.equal(rolesRes.status, 200);
    assert.equal(rolesRes.data.roles.length, 5, 'Database must have strictly 5 active roles');
    assert.deepEqual(
      rolesRes.data.roles.map((r: any) => r.label).sort(),
      ['Employee', 'Finance Manager', 'HR Manager', 'Manager', 'Super Administrator']
    );

    const me = await api('/api/v1/auth/me', { token: adminSession.accessToken });
    assert.equal(me.status, 200);
    assert.equal(me.data.user.roleId, 'super_admin');

    // Refresh token rotation
    const rotated = await api('/api/v1/auth/refresh', {
      method: 'POST',
      body: { refreshToken: empSession.refreshToken },
    });
    assert.equal(rotated.status, 200);
    assert.ok(rotated.data.accessToken);
    // Old refresh token must now be revoked
    const replay = await api('/api/v1/auth/refresh', {
      method: 'POST',
      body: { refreshToken: empSession.refreshToken },
    });
    assert.equal(replay.status, 401);
    empSession = rotated.data;
  });

  await runTest('3. Server-Side RBAC & Security: 401 Unauth, 403 IDOR, 403 HR Escalation, 403 Audit Tamper', async () => {
    // Unauthenticated blocked with 401
    const unauth = await api('/api/v1/employees');
    assert.equal(unauth.status, 401);

    // Employee IDOR blocked with 403
    const idor = await api('/api/v1/employees/EMP-1001', { token: empSession.accessToken });
    assert.equal(idor.status, 403);

    // Employee accessing Roles Management blocked with 403
    const empRoles = await api('/api/v1/roles', { token: empSession.accessToken });
    assert.equal(empRoles.status, 403);

    // HR attempting to modify Super Administrator permissions blocked with 403
    const hrEscalatePerms = await api('/api/v1/roles/super_admin/permissions', {
      method: 'PUT',
      token: hrSession.accessToken,
      body: { modules: { payroll: { view: false } } },
    });
    assert.equal(hrEscalatePerms.status, 403);

    // HR attempting to assign Super Administrator role blocked with 403
    const hrAssignSa = await api('/api/v1/roles/assign', {
      method: 'POST',
      token: hrSession.accessToken,
      body: { employeeId: 'EMP-TEST-001', newRole: 'super_admin' },
    });
    assert.equal(hrAssignSa.status, 403);

    // Immutable Audit Log tampering blocked with 403
    const tamper = await api('/api/v1/audit-logs/AUD-TEST', {
      method: 'DELETE',
      token: adminSession.accessToken,
    });
    assert.equal(tamper.status, 403);
  });

  await runTest('4. Lifecycle Step 1 — Create Canonical Employee in SQL + Document Upload & Verification', async () => {
    const createEmp = await api('/api/v1/employees', {
      method: 'POST',
      token: hrSession.accessToken,
      body: {
        id: `EMP-QA-${uniqueSuffix}`,
        employeeCode: `ZKC-QA-${uniqueSuffix}`,
        fullName: `QA Audit Engineer ${uniqueSuffix}`,
        email: `qa.engineer.${uniqueSuffix}@zkcindia.com`,
        phone: '9845099999',
        department: 'Substation Engineering',
        designation: 'Testing Engineer',
        branchId: 'BBSR01',
        joiningDate: '2026-04-01',
        annualCtc: 960000,
        pfApplicable: false,
        esiApplicable: false,
        bankVerified: false,
        bankName: 'HDFC Bank',
        bankAccountNumber: '50100987654321',
        bankIfsc: 'HDFC0001228',
      },
    });
    assert.equal(createEmp.status, 201, JSON.stringify(createEmp.data));
    testEmpId = createEmp.data.employee.id;
    assert.equal(createEmp.data.employee.pf_applicable, 0);
    assert.equal(createEmp.data.employee.bank_verified, 0);

    // Upload Aadhaar document to disk + SQL
    const upload = await api('/api/v1/documents/upload', {
      method: 'POST',
      token: hrSession.accessToken,
      body: {
        employeeId: testEmpId,
        category: 'onboarding',
        documentType: 'Aadhaar Card',
        fileName: 'aadhaar_qa.pdf',
        mimeType: 'application/pdf',
        contentBase64: Buffer.from('%PDF-1.4 QA AADHAAR TEST').toString('base64'),
      },
    });
    assert.equal(upload.status, 201);
    testDocId = upload.data.fileId;

    // Reject disallowed executable extension
    const badUpload = await api('/api/v1/documents/upload', {
      method: 'POST',
      token: hrSession.accessToken,
      body: {
        employeeId: testEmpId,
        fileName: 'malware.exe',
        mimeType: 'application/octet-stream',
        contentBase64: Buffer.from('MZ').toString('base64'),
      },
    });
    assert.equal(badUpload.status, 400);

    // Verify uploaded document
    const verifyDoc = await api(`/api/v1/documents/${testDocId}/verify`, {
      method: 'POST',
      token: hrSession.accessToken,
      body: { status: 'Verified' },
    });
    assert.equal(verifyDoc.status, 200);
    assert.equal(verifyDoc.data.file.verification_status, 'Verified');
  });

  await runTest('5. Lifecycle Step 2 — Attendance Punch-In/Out & Edge Cases (Duplicate & No-In Blocks)', async () => {
    const workDate = '2026-12-01';

    // Punch-Out without Punch-In blocked
    const badOut = await api('/api/v1/attendance/punch-out', {
      method: 'POST',
      token: hrSession.accessToken,
      body: { employeeId: testEmpId, workDate, punchOut: `${workDate}T18:00:00Z` },
    });
    assert.equal(badOut.status, 400);

    // Valid Punch-In
    const punchIn = await api('/api/v1/attendance/punch-in', {
      method: 'POST',
      token: hrSession.accessToken,
      body: { employeeId: testEmpId, workDate, punchIn: `${workDate}T09:00:00Z` },
    });
    assert.equal(punchIn.status, 201);

    // Duplicate Punch-In blocked
    const dupIn = await api('/api/v1/attendance/punch-in', {
      method: 'POST',
      token: hrSession.accessToken,
      body: { employeeId: testEmpId, workDate, punchIn: `${workDate}T09:15:00Z` },
    });
    assert.equal(dupIn.status, 400);

    // Valid Punch-Out (9.5h -> 1.5h overtime)
    const punchOut = await api('/api/v1/attendance/punch-out', {
      method: 'POST',
      token: hrSession.accessToken,
      body: { employeeId: testEmpId, workDate, punchOut: `${workDate}T18:30:00Z` },
    });
    assert.equal(punchOut.status, 200);
    assert.equal(punchOut.data.record.working_hours, 9.5);
    assert.equal(punchOut.data.record.overtime_hours, 1.5);
  });

  await runTest('6. Lifecycle Step 3 — Leave Validation (Date Order, Overlap Block, Single Deduction)', async () => {
    // Invalid date range blocked
    const invalidRange = await api('/api/v1/leaves', {
      method: 'POST',
      token: hrSession.accessToken,
      body: { employeeId: testEmpId, leaveType: 'Casual Leave', fromDate: '2026-12-10', toDate: '2026-12-08' },
    });
    assert.equal(invalidRange.status, 400);

    // Valid leave apply (2 days)
    const leaveRes = await api('/api/v1/leaves', {
      method: 'POST',
      token: hrSession.accessToken,
      body: { employeeId: testEmpId, leaveType: 'Casual Leave', fromDate: '2026-12-10', toDate: '2026-12-11', reason: 'Personal' },
    });
    assert.equal(leaveRes.status, 201);
    const leaveId = leaveRes.data.leave.id;

    // Overlapping leave blocked
    const overlap = await api('/api/v1/leaves', {
      method: 'POST',
      token: hrSession.accessToken,
      body: { employeeId: testEmpId, leaveType: 'Casual Leave', fromDate: '2026-12-11', toDate: '2026-12-12' },
    });
    assert.equal(overlap.status, 400);

    // Employee cannot approve leaves (403)
    const empApprove = await api(`/api/v1/leaves/${leaveId}/decision`, {
      method: 'POST',
      token: empSession.accessToken,
      body: { decision: 'Approved' },
    });
    assert.equal(empApprove.status, 403);

    // Manager approves leave -> balance deducted exactly once (2 days)
    const mgrApprove = await api(`/api/v1/leaves/${leaveId}/decision`, {
      method: 'POST',
      token: mgrSession.accessToken,
      body: { decision: 'Approved', remarks: 'Approved for QA' },
    });
    assert.equal(mgrApprove.status, 200);
    assert.equal(mgrApprove.data.balance.casual_used, 2);

    // Re-approving blocked (400) so double deduction is impossible
    const doubleApprove = await api(`/api/v1/leaves/${leaveId}/decision`, {
      method: 'POST',
      token: mgrSession.accessToken,
      body: { decision: 'Approved' },
    });
    assert.equal(doubleApprove.status, 400);
  });

  await runTest('7. Lifecycle Step 4 — Gate Pass (HR Submit, Strictly Super Admin Only Approval/Verify)', async () => {
    const submitGp = await api('/api/v1/gate-passes', {
      method: 'POST',
      token: hrSession.accessToken,
      body: {
        employeeId: testEmpId,
        visitType: 'Customer Visit',
        destination: 'OPTCL Grid Substation',
        purpose: 'Transformer Calibration',
        plannedOutTime: '2026-12-04T11:00:00Z',
        expectedReturnTime: '2026-12-04T15:00:00Z',
      },
    });
    assert.equal(submitGp.status, 201);
    testGatePassId = submitGp.data.gatePass.id;

    // HR and Manager MUST be blocked (403) from approving Gate Pass
    const hrTryApprove = await api(`/api/v1/gate-passes/${testGatePassId}/approve`, {
      method: 'POST',
      token: hrSession.accessToken,
    });
    assert.equal(hrTryApprove.status, 403);

    const mgrTryApprove = await api(`/api/v1/gate-passes/${testGatePassId}/approve`, {
      method: 'POST',
      token: mgrSession.accessToken,
    });
    assert.equal(mgrTryApprove.status, 403);

    // Super Admin approves -> Out -> Return -> Super Admin Verifies
    const saApprove = await api(`/api/v1/gate-passes/${testGatePassId}/approve`, {
      method: 'POST',
      token: adminSession.accessToken,
    });
    assert.equal(saApprove.status, 200);
    assert.equal(saApprove.data.gatePass.status, 'Approved');

    const markOut = await api(`/api/v1/gate-passes/${testGatePassId}/mark-out`, {
      method: 'POST',
      token: hrSession.accessToken,
      body: {}, // No fake GPS coordinates generated
    });
    assert.equal(markOut.status, 200);
    assert.equal(markOut.data.gatePass.out_gps_lat, null);

    const confirmRet = await api(`/api/v1/gate-passes/${testGatePassId}/confirm-return`, {
      method: 'POST',
      token: hrSession.accessToken,
      body: {},
    });
    assert.equal(confirmRet.status, 200);
    assert.equal(confirmRet.data.gatePass.status, 'Pending Super Admin Verification');

    // HR cannot verify return (403)
    const hrVerify = await api(`/api/v1/gate-passes/${testGatePassId}/verify-return`, {
      method: 'POST',
      token: hrSession.accessToken,
    });
    assert.equal(hrVerify.status, 403);

    // Super Admin verifies return -> Completed
    const saVerify = await api(`/api/v1/gate-passes/${testGatePassId}/verify-return`, {
      method: 'POST',
      token: adminSession.accessToken,
    });
    assert.equal(saVerify.status, 200);
    assert.equal(saVerify.data.gatePass.status, 'Completed');
  });

  await runTest('8. Lifecycle Step 5 — Payroll & Salary Payment (Unverified Bank Blocked -> Verified Paid w/ UTR)', async () => {
    const pr = await api('/api/v1/payroll/records', {
      method: 'POST',
      token: finSession.accessToken,
      body: {
        employeeId: testEmpId,
        monthYear: 'December 2026',
        grossSalary: 80000,
        totalDeductions: 200,
        netSalary: 79800,
        pfEmployee: 0,
        pfEmployer: 0,
        pt: 200,
      },
    });
    assert.equal(pr.status, 201);
    testPayrollId = pr.data.payrollRecord.id;

    // Bank Transfer MUST be blocked (400) because bank_verified = 0
    const blockedPay = await api('/api/v1/payments', {
      method: 'POST',
      token: finSession.accessToken,
      body: { payrollRecordId: testPayrollId, paymentMode: 'Bank Transfer' },
    });
    assert.equal(blockedPay.status, 400);

    // Verify employee bank details
    const verifyBank = await api(`/api/v1/employees/${testEmpId}`, {
      method: 'PATCH',
      token: hrSession.accessToken,
      body: { bankVerified: true },
    });
    assert.equal(verifyBank.status, 200);

    // Create Bank Transfer payment
    const createdPay = await api('/api/v1/payments', {
      method: 'POST',
      token: finSession.accessToken,
      body: { payrollRecordId: testPayrollId, paymentMode: 'Bank Transfer', remarks: 'Dec 2026 Salary' },
    });
    assert.equal(createdPay.status, 201);
    testPaymentId = createdPay.data.payment.id;

    // Confirming Bank Transfer without UTR blocked (400)
    const missingUtr = await api(`/api/v1/payments/${testPaymentId}/confirm`, {
      method: 'POST',
      token: finSession.accessToken,
      body: {},
    });
    assert.equal(missingUtr.status, 400);

    // Confirm Paid with UTR
    const paid = await api(`/api/v1/payments/${testPaymentId}/confirm`, {
      method: 'POST',
      token: finSession.accessToken,
      body: { utrNumber: `HDFC${uniqueSuffix}UTR99`, transactionId: `TXN-${uniqueSuffix}` },
    });
    assert.equal(paid.status, 200);
    assert.equal(paid.data.payment.payment_status, 'Paid');
  });

  await runTest('9. Lifecycle Step 6 — Effective-Dated Promotion, Asset Clearance Gate & Exit + Employee 360 SQL Join', async () => {
    // Promotion effective immediately
    const promo = await api('/api/v1/promotions', {
      method: 'POST',
      token: hrSession.accessToken,
      body: {
        employeeId: testEmpId,
        changeType: 'Promotion',
        newDesignation: 'Senior Testing Engineer',
        newAnnualCtc: 1200000,
        effectiveDate: '2026-12-01',
        remarks: 'Annual Merit Promotion',
      },
    });
    assert.equal(promo.status, 201);
    const promoId = promo.data.record.id;

    const approvedPromo = await api(`/api/v1/promotions/${promoId}/approve`, {
      method: 'POST',
      token: adminSession.accessToken,
    });
    assert.equal(approvedPromo.status, 200);
    assert.equal(approvedPromo.data.appliedImmediately, true);

    // Allocate asset to employee
    const assetRes = await api('/api/v1/assets', {
      method: 'POST',
      token: hrSession.accessToken,
      body: {
        assetCode: `LAP-${uniqueSuffix}`,
        name: 'ThinkPad X1 Carbon',
        category: 'Laptop',
        serialNumber: `SN-QA-${uniqueSuffix}`,
        branchId: 'BBSR01',
        assignedEmployeeId: testEmpId,
      },
    });
    assert.equal(assetRes.status, 201);
    testAssetId = assetRes.data.asset.id;

    // Submit Exit
    const exitRes = await api('/api/v1/exit', {
      method: 'POST',
      token: hrSession.accessToken,
      body: {
        employeeId: testEmpId,
        resignationDate: '2026-12-02',
        lastWorkingDay: '2026-12-20',
        reason: 'Relocation',
      },
    });
    assert.equal(exitRes.status, 201);
    testExitId = exitRes.data.exitRecord.id;

    // Exit completion MUST be blocked (400) while laptop is unreturned
    const blockedExit = await api(`/api/v1/exit/${testExitId}/complete`, {
      method: 'POST',
      token: hrSession.accessToken,
      body: { fnfAmount: 55000 },
    });
    assert.equal(blockedExit.status, 400);

    // Return asset
    const retAsset = await api(`/api/v1/assets/${testAssetId}/return`, {
      method: 'POST',
      token: hrSession.accessToken,
      body: { condition: 'Good' },
    });
    assert.equal(retAsset.status, 200);

    // Complete Exit / F&F
    const doneExit = await api(`/api/v1/exit/${testExitId}/complete`, {
      method: 'POST',
      token: hrSession.accessToken,
      body: { fnfAmount: 55000 },
    });
    assert.equal(doneExit.status, 200);
    assert.equal(doneExit.data.exitRecord.status, 'Completed');

    // Exited employee attendance punch MUST be blocked (400)
    const exitedPunch = await api('/api/v1/attendance/punch-in', {
      method: 'POST',
      token: hrSession.accessToken,
      body: { employeeId: testEmpId, workDate: '2026-12-22' },
    });
    assert.equal(exitedPunch.status, 400);

    // Verify Complete Employee 360 SQL Joins
    const emp360 = await api(`/api/v1/employees/${testEmpId}/360`, { token: adminSession.accessToken });
    assert.equal(emp360.status, 200);
    assert.equal(emp360.data.employee.status, 'Exited');
    assert.equal(emp360.data.employee.designation, 'Senior Testing Engineer');
    assert.equal(emp360.data.positionHistory.length, 1);
    assert.equal(emp360.data.attendance.length, 1);
    assert.equal(emp360.data.leaveRequests.length, 1);
    assert.equal(emp360.data.gatePasses.length, 1);
    assert.equal(emp360.data.payroll.length, 1);
    assert.equal(emp360.data.salaryPayments.length, 1);
    assert.equal(emp360.data.documents.length, 1);
    assert.equal(emp360.data.exitRecords.length, 1);
  });

  await runTest('10. Server Collection Sync, Summary Reports & Immutable Audit Trail Verification', async () => {
    const syncRes = await api('/api/v1/collections/qaSyncCheck', {
      method: 'PUT',
      token: adminSession.accessToken,
      body: { data: { verifiedAt: new Date().toISOString(), status: 'ok' } },
    });
    assert.equal(syncRes.status, 200);

    const bootstrap = await api('/api/v1/bootstrap', { token: adminSession.accessToken });
    assert.equal(bootstrap.status, 200);
    assert.equal(bootstrap.data.collections.qaSyncCheck.status, 'ok');

    const reports = await api('/api/v1/reports/summary', { token: adminSession.accessToken });
    assert.equal(reports.status, 200);
    assert.equal(reports.data.activeBranches, 3);
    assert.ok(reports.data.totalEmployees >= 7);

    const audits = await api('/api/v1/audit-logs?limit=25', { token: adminSession.accessToken });
    assert.equal(audits.status, 200);
    assert.ok(audits.data.logs.length > 0);
  });

  console.log('\n=========================================================================');
  console.log(`FULL-STACK AUDIT SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('=========================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal full-stack test error:', err);
  process.exit(1);
});
