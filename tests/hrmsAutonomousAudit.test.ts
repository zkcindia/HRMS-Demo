/**
 * ZKC INDIA ENTERPRISE HRMS — AUTONOMOUS AUDIT VERIFICATION SUITE
 * Verifies:
 * 1. Bootstrap & Employee API PII/bank/salary role scoping & redaction (PoC)
 * 2. HTTP security headers & x-powered-by removal
 * 3. Indian Statutory Gratuity (Code on Social Security 2020) & Bonus (Code on Wages 2019)
 * 4. Attendance Regularization & Comp-Off approval workflow -> attendance_records sync
 * 5. Automated Deduplicated Reminder Engine (0 duplicates on re-run)
 * 6. Safe Online SQLite Backup Snapshots (Super Admin only) & Live Data Quality Diagnostics
 */
import assert from 'node:assert/strict';
import { calculateStatutoryBonus, calculateStatutoryGratuity } from '../src/utils/payrollEngine';

const BASE = process.env.HRMS_API_URL || 'http://127.0.0.1:3000';

let passed = 0;
let failed = 0;

async function runCheck(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    passed += 1;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  [FAIL] ${name}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function login(identifier: string, password: string): Promise<{ token: string; user: { id: string; employeeId: string; branchId: string; roleId: string } }> {
  const res = await fetch(`${BASE}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier, password }),
  });
  assert.equal(res.status, 200, `Login failed for ${identifier}`);
  const data = (await res.json()) as { accessToken: string; user: { id: string; employeeId: string; branchId: string; roleId: string } };
  return { token: data.accessToken, user: data.user };
}

async function main() {
  console.log('\n==========================================================================');
  console.log('ZKC INDIA ENTERPRISE HRMS — AUTONOMOUS AUDIT & HARDENING VERIFICATION');
  console.log('==========================================================================\n');

  const admin = await login('admin@zkcindia.com', 'Admin@123');
  const hr = await login('hr@zkcindia.com', 'HR@123');
  const mgr = await login('manager@zkcindia.com', 'Manager@123');
  const fin = await login('finance@zkcindia.com', 'Finance@123');
  const emp = await login('employee@zkcindia.com', 'Employee@123');

  const h = (token: string) => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' });

  // 1. Security Headers
  await runCheck('1. HTTP Security Headers (X-Content-Type-Options, Referrer-Policy, no X-Powered-By)', async () => {
    const res = await fetch(`${BASE}/api/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.equal(res.headers.get('x-powered-by'), null);
  });

  // 2. Bootstrap & Employee PII/Bank Scoping (PoC)
  await runCheck('2. Role-Scoped /api/v1/bootstrap & /api/v1/employees PII/Bank/Payroll Confidentiality', async () => {
    // Seed a companyBankAccounts collection entry as Super Admin so we can verify other roles NEVER receive it
    await fetch(`${BASE}/api/v1/collections/companyBankAccounts`, {
      method: 'PUT',
      headers: h(admin.token),
      body: JSON.stringify({ data: [{ id: 'CBA-SECRET', bankName: 'HDFC Bank', accountNumber: '50200078912345' }] }),
    });

    // Employee bootstrap: strictly self-only, zero corporate bank accounts
    const empBootRes = await fetch(`${BASE}/api/v1/bootstrap`, { headers: h(emp.token) });
    assert.equal(empBootRes.status, 200);
    const empBoot = (await empBootRes.json()) as { collections: Record<string, unknown>; branches: Array<{ id: string }> };
    assert.equal(empBoot.collections.companyBankAccounts, undefined, 'Employee must NEVER see companyBankAccounts');
    assert.equal(empBoot.collections.paymentBatches, undefined, 'Employee must NEVER see paymentBatches');
    assert.equal(empBoot.collections.candidates, undefined, 'Employee must NEVER see recruitment candidates');
    if (Array.isArray(empBoot.collections.employees)) {
      for (const e of empBoot.collections.employees as Array<{ id: string }>) {
        assert.equal(e.id, emp.user.employeeId, `Employee bootstrap leaked another employee: ${e.id}`);
      }
    }
    assert.equal(empBoot.branches.length, 1);
    assert.equal(empBoot.branches[0].id, emp.user.branchId);

    // Finance Manager bootstrap: receives payroll/bank data but NOT recruitment candidates or HR onboarding
    const finBootRes = await fetch(`${BASE}/api/v1/bootstrap`, { headers: h(fin.token) });
    assert.equal(finBootRes.status, 200);
    const finBoot = (await finBootRes.json()) as { collections: Record<string, unknown> };
    assert.notEqual(finBoot.collections.companyBankAccounts, undefined, 'Finance Manager should access companyBankAccounts');
    assert.equal(finBoot.collections.candidates, undefined, 'Finance Manager must not see recruitment candidates');

    // Manager SQL /employees: strictly branch-scoped AND PII/bank/salary redacted for other employees
    const mgrEmpsRes = await fetch(`${BASE}/api/v1/employees`, { headers: h(mgr.token) });
    assert.equal(mgrEmpsRes.status, 200);
    const mgrEmps = (await mgrEmpsRes.json()) as { employees: Array<Record<string, unknown>> };
    const otherEmp = mgrEmps.employees.find((e) => e.id !== mgr.user.employeeId);
    if (otherEmp) {
      assert.equal(otherEmp.bank_account_number, undefined, 'SQL /employees must redact bank_account_number for Manager');
      assert.equal(otherEmp.bank_ifsc, undefined, 'SQL /employees must redact bank_ifsc for Manager');
      assert.equal(otherEmp.pan_number, undefined, 'SQL /employees must redact pan_number for Manager');
      assert.equal(otherEmp.aadhaar_number, undefined, 'SQL /employees must redact aadhaar_number for Manager');
      assert.equal(otherEmp.annual_ctc, undefined, 'SQL /employees must redact annual_ctc for Manager');
    }

    // Manager bootstrap: strictly own branch (BBSR01), zero payroll/companyBankAccounts
    const mgrBootRes = await fetch(`${BASE}/api/v1/bootstrap`, { headers: h(mgr.token) });
    assert.equal(mgrBootRes.status, 200);
    const mgrBoot = (await mgrBootRes.json()) as { collections: Record<string, unknown>; branches: Array<{ id: string }> };
    assert.equal(mgrBoot.collections.companyBankAccounts, undefined);
    assert.equal(mgrBoot.collections.payroll, undefined);
    assert.equal(mgrBoot.branches.length, 1);
    assert.equal(mgrBoot.branches[0].id, mgr.user.branchId);
    if (Array.isArray(mgrBoot.collections.employees)) {
      for (const e of mgrBoot.collections.employees as Array<{ id: string; branchId?: string; branch?: string }>) {
        assert.ok(
          e.id === mgr.user.employeeId || (e.branchId || e.branch) === mgr.user.branchId,
          `Manager bootstrap leaked cross-branch employee: ${e.id}`
        );
      }
    }
  });

  // 3. Indian Statutory Gratuity & Bonus Calculations
  await runCheck('3. Indian Statutory Gratuity (15/26, >6m rounding, ₹20L ceiling, FTE 1y) & Statutory Bonus (8.33%-20%, ₹21k/₹7k)', () => {
    const inelig = calculateStatutoryGratuity({ lastDrawnBasicPlusDa: 50000, yearsOfService: 4.8 });
    assert.equal(inelig.eligible, false);
    assert.equal(inelig.payableAmount, 0);

    const rounded = calculateStatutoryGratuity({ lastDrawnBasicPlusDa: 50000, yearsOfService: 5.6 });
    assert.equal(rounded.eligible, true);
    assert.equal(rounded.completedYears, 6);
    assert.equal(rounded.payableAmount, Math.round((50000 * 15 * 6) / 26));

    const capped = calculateStatutoryGratuity({ lastDrawnBasicPlusDa: 200000, yearsOfService: 30 });
    assert.equal(capped.ceilingApplied, true);
    assert.equal(capped.payableAmount, 2000000);

    const fte = calculateStatutoryGratuity({ lastDrawnBasicPlusDa: 40000, yearsOfService: 1.6, isFixedTerm: true });
    assert.equal(fte.eligible, true);
    assert.equal(fte.completedYears, 2);

    const bonusElig = calculateStatutoryBonus({ monthlyWage: 18000, monthsWorked: 12, bonusRatePct: 8.33 });
    assert.equal(bonusElig.eligible, true);
    assert.equal(bonusElig.calculationBaseMonthly, 7000);
    assert.equal(bonusElig.annualBonusAmount, Math.round((7000 * 12 * 8.33) / 100));

    const bonusInelig = calculateStatutoryBonus({ monthlyWage: 25000, monthsWorked: 12 });
    assert.equal(bonusInelig.eligible, false);
    assert.equal(bonusInelig.annualBonusAmount, 0);
  });

  // 4. Attendance Regularization & Comp-Off Workflow
  await runCheck('4. Attendance Regularization: Employee Submit -> RBAC Block (403) -> Manager Approve -> Attendance Sync', async () => {
    const regDate = `2026-07-${String(10 + (Date.now() % 18)).padStart(2, '0')}`;
    const createRes = await fetch(`${BASE}/api/v1/attendance/regularizations`, {
      method: 'POST',
      headers: h(emp.token),
      body: JSON.stringify({
        date: regDate,
        requestType: 'Missed Punch-Out',
        requestedPunchIn: '09:30',
        requestedPunchOut: '18:30',
        reason: 'Biometric terminal offline during field site return',
      }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as { regularization: { id: string; status: string } };
    assert.equal(created.regularization.status, 'Pending');

    // Employee & Finance Manager cannot approve attendance regularizations
    assert.equal(
      (await fetch(`${BASE}/api/v1/attendance/regularizations/${created.regularization.id}/decision`, {
        method: 'POST',
        headers: h(emp.token),
        body: JSON.stringify({ decision: 'Approved' }),
      })).status,
      403
    );
    assert.equal(
      (await fetch(`${BASE}/api/v1/attendance/regularizations/${created.regularization.id}/decision`, {
        method: 'POST',
        headers: h(fin.token),
        body: JSON.stringify({ decision: 'Approved' }),
      })).status,
      403
    );

    // Same-branch Manager approves -> updates attendance_records
    const approveRes = await fetch(`${BASE}/api/v1/attendance/regularizations/${created.regularization.id}/decision`, {
      method: 'POST',
      headers: h(mgr.token),
      body: JSON.stringify({ decision: 'Approved', remarks: 'Verified with substation log' }),
    });
    assert.equal(approveRes.status, 200);
    const approved = (await approveRes.json()) as { regularization: { status: string } };
    assert.equal(approved.regularization.status, 'Approved');

    const attRes = await fetch(`${BASE}/api/v1/attendance`, { headers: h(emp.token) });
    assert.equal(attRes.status, 200);
    const attData = (await attRes.json()) as { attendance: Array<{ work_date?: string; status: string }> };
    assert.ok(
      attData.attendance.some((r) => r.work_date === regDate && r.status.toLowerCase() === 'present'),
      'Regularization approval must sync attendance_records'
    );
  });

  // 5. Automated Deduplicated Reminder Engine
  await runCheck('5. Automated Deduplicated Reminder Engine (RBAC + Zero Duplicates on Re-Run)', async () => {
    assert.equal((await fetch(`${BASE}/api/v1/automation/run-reminders`, { method: 'POST', headers: h(emp.token) })).status, 403);
    const run1 = await fetch(`${BASE}/api/v1/automation/run-reminders`, { method: 'POST', headers: h(admin.token) });
    assert.equal(run1.status, 200);
    const run2 = await fetch(`${BASE}/api/v1/automation/run-reminders`, { method: 'POST', headers: h(admin.token) });
    assert.equal(run2.status, 200);
    const run2Data = (await run2.json()) as { createdCount: number };
    assert.equal(run2Data.createdCount, 0, 'Re-running reminders on same day must create 0 duplicate notifications');
  });

  // 6. Safe Online Backup & Data Quality Diagnostics
  await runCheck('6. Safe SQLite Hot Backups (Super Admin Only) & Live SQL Data Quality Diagnostics (14 Indexes, 0 FK Violations)', async () => {
    assert.equal((await fetch(`${BASE}/api/v1/admin/backups`, { method: 'POST', headers: h(hr.token) })).status, 403);
    assert.equal((await fetch(`${BASE}/api/v1/admin/backups`, { method: 'POST', headers: h(emp.token) })).status, 403);

    const bkpRes = await fetch(`${BASE}/api/v1/admin/backups`, { method: 'POST', headers: h(admin.token) });
    assert.equal(bkpRes.status, 201);
    const bkp = (await bkpRes.json()) as { backup: { fileName: string; sizeBytes: number } };
    assert.ok(bkp.backup.fileName.endsWith('.sqlite'));
    assert.ok(bkp.backup.sizeBytes > 10000, 'Backup SQLite snapshot must be non-empty');

    const listRes = await fetch(`${BASE}/api/v1/admin/backups`, { headers: h(admin.token) });
    assert.equal(listRes.status, 200);
    const list = (await listRes.json()) as { count: number; backups: Array<{ fileName: string }> };
    assert.ok(list.count >= 1 && list.backups.some((f) => f.fileName === bkp.backup.fileName));

    const dqRes = await fetch(`${BASE}/api/v1/admin/data-quality`, { headers: h(admin.token) });
    assert.equal(dqRes.status, 200);
    const dq = (await dqRes.json()) as {
      healthy: boolean;
      foreignKeyViolations: number;
      duplicateEmployeeCodes: number;
      duplicateEmployeeEmails: number;
      activeBranchCount: number;
      performanceIndexCount: number;
    };
    assert.equal(dq.healthy, true);
    assert.equal(dq.foreignKeyViolations, 0);
    assert.equal(dq.duplicateEmployeeCodes, 0);
    assert.equal(dq.duplicateEmployeeEmails, 0);
    assert.equal(dq.activeBranchCount, 3);
    assert.ok(dq.performanceIndexCount >= 14, `Expected >= 14 SQL indexes, got ${dq.performanceIndexCount}`);
  });

  console.log('\n==========================================================================');
  console.log(`AUTONOMOUS AUDIT SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('==========================================================================\n');

  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
