import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import type { Response } from 'express';
import {
  getDb,
  UPLOAD_DIR,
  BACKUP_DIR,
  loadCompanySalaryPolicy,
  computeSalaryStructureFromPolicy,
} from '../db/database.ts';
import type { AuthenticatedRequest } from '../auth/security.ts';
import {
  appendAuditLog,
  getClientIp,
  loadEffectiveRolePermissions,
  requireAuth,
  requirePermission,
  requireRoles,
} from '../auth/security.ts';
import type { RbacRoleId } from '../../src/utils/rbacPermissions.ts';
import {
  buildDefaultAllRolesPermissions,
  resolveRbacRoleKey,
} from '../../src/utils/rbacPermissions.ts';
import { canActorChangeEmployeeRole } from '../../src/utils/rbacConfig.ts';
import type { UserRole } from '../../src/types/hrms.ts';

export const hrmsRouter = Router();

// All /api/v1/* HRMS routes require valid JWT authentication
hrmsRouter.use(requireAuth);

const ALLOWED_UPLOAD_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.csv',
  '.txt',
]);

const ALLOWED_UPLOAD_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'text/csv',
  'text/plain',
  'application/octet-stream',
]);

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

// Collection-to-module RBAC map for /api/v1/collections/:key
const COLLECTION_WRITE_MODULE_MAP: Record<string, { module: string; action: 'edit' | 'create' | 'manage' }> = {
  branches: { module: 'settings', action: 'edit' },
  employees: { module: 'employees', action: 'edit' },
  onboardingProgressList: { module: 'onboarding', action: 'edit' },
  provisioningRecords: { module: 'onboarding', action: 'edit' },
  probationRecords: { module: 'probation', action: 'edit' },
  attendance: { module: 'attendance', action: 'create' },
  leaveRequests: { module: 'leave', action: 'create' },
  leaveBalances: { module: 'leave', action: 'edit' },
  staffMovements: { module: 'staff_movement', action: 'create' },
  payroll: { module: 'payroll', action: 'edit' },
  payrollRuns: { module: 'payroll', action: 'edit' },
  payrollAdjustments: { module: 'payroll', action: 'edit' },
  salaryRevisions: { module: 'payroll', action: 'edit' },
  salaryPayments: { module: 'payroll', action: 'edit' },
  paymentBatches: { module: 'payroll', action: 'edit' },
  companyBankAccounts: { module: 'payroll', action: 'manage' },
  allowanceRules: { module: 'allowances', action: 'edit' },
  employeeExpenses: { module: 'expenses_loans', action: 'create' },
  employeeLoans: { module: 'expenses_loans', action: 'create' },
  candidates: { module: 'recruitment', action: 'edit' },
  assets: { module: 'assets', action: 'edit' },
  electricalTools: { module: 'electrical_tools', action: 'edit' },
  toolGatePasses: { module: 'electrical_tools', action: 'create' },
  resignations: { module: 'resignation_exit', action: 'create' },
  helpdeskTickets: { module: 'helpdesk_grievance', action: 'create' },
  rolePermissions: { module: 'permissions', action: 'manage' },
  lmsCourses: { module: 'training_development', action: 'edit' },
  lmsTrainers: { module: 'training_development', action: 'edit' },
  lmsTrainingSessions: { module: 'training_development', action: 'edit' },
  lmsQuizResults: { module: 'training_development', action: 'create' },
  performanceCycles: { module: 'performance', action: 'edit' },
  employeeGoals: { module: 'performance', action: 'edit' },
  annualAppraisals: { module: 'performance', action: 'edit' },
  hrLetterTemplates: { module: 'documents', action: 'edit' },
  announcements: { module: 'announcements', action: 'create' },
  birthdayWishes: { module: 'celebrations', action: 'create' },
  employeeMappings: { module: 'employee_mapping', action: 'edit' },
  fullAndFinalSettlements: { module: 'full_and_final', action: 'edit' },
};

function canAccessEmployeeRecord(
  actor: NonNullable<AuthenticatedRequest['authUser']>,
  targetEmp: { id: string; branch_id: string }
): boolean {
  if (actor.roleId === 'super_admin' || actor.roleId === 'hr_manager' || actor.roleId === 'finance_manager') {
    return true;
  }
  if (actor.roleId === 'manager') {
    return targetEmp.branch_id === actor.branchId || targetEmp.id === actor.employeeId;
  }
  return targetEmp.id === actor.employeeId;
}

function redactSqlEmployeeRow(
  row: Record<string, unknown>,
  actor: NonNullable<AuthenticatedRequest['authUser']>
): Record<string, unknown> {
  const isSelf = String(row.id || '') === actor.employeeId;
  if (actor.roleId === 'super_admin' || actor.roleId === 'hr_manager' || actor.roleId === 'finance_manager' || isSelf) {
    return row;
  }
  const clone = { ...row };
  delete clone.bank_account_number;
  delete clone.bank_ifsc;
  delete clone.ifsc_code;
  delete clone.pan_number;
  delete clone.aadhaar_number;
  delete clone.annual_ctc;
  delete clone.monthly_ctc;
  return clone;
}

function redactCollectionEmployeeItem(
  item: Record<string, unknown>,
  actor: NonNullable<AuthenticatedRequest['authUser']>
): Record<string, unknown> {
  const isSelf = String(item.id || '') === actor.employeeId;
  if (actor.roleId === 'super_admin' || actor.roleId === 'hr_manager' || actor.roleId === 'finance_manager' || isSelf) {
    return item;
  }
  const clone = { ...item };
  delete clone.accountNumber;
  delete clone.ifscCode;
  delete clone.panNumber;
  delete clone.aadhaarNumber;
  delete clone.basicSalary;
  delete clone.hra;
  delete clone.conveyanceAllowance;
  delete clone.specialAllowance;
  delete clone.grossSalary;
  delete clone.monthlyCtc;
  delete clone.annualCtc;
  return clone;
}

function scopeBootstrapCollectionsForActor(
  rawCollections: Record<string, unknown>,
  actor: NonNullable<AuthenticatedRequest['authUser']>
): Record<string, unknown> {
  if (actor.roleId === 'super_admin') {
    return rawCollections;
  }

  const sharedKeys = new Set(['shifts', 'holidays', 'announcements', 'birthdayWishes', 'lmsCourses', 'lmsTrainers', 'lmsTrainingSessions', 'performanceCycles']);
  const scoped: Record<string, unknown> = {};

  if (actor.roleId === 'hr_manager') {
    const blockedForHr = new Set(['companyBankAccounts', 'paymentBatches', 'salaryPayments']);
    for (const [k, v] of Object.entries(rawCollections)) {
      if (!blockedForHr.has(k)) scoped[k] = v;
    }
    return scoped;
  }

  if (actor.roleId === 'finance_manager') {
    const blockedForFinance = new Set(['candidates', 'onboardingProgressList', 'provisioningRecords']);
    for (const [k, v] of Object.entries(rawCollections)) {
      if (!blockedForFinance.has(k)) scoped[k] = v;
    }
    return scoped;
  }

  if (actor.roleId === 'manager') {
    const branchEmpIds = new Set<string>([actor.employeeId]);
    if (Array.isArray(rawCollections.employees)) {
      const filteredEmps = (rawCollections.employees as Array<Record<string, unknown>>).filter(
        (e) =>
          String(e.branchId || e.branch || '') === actor.branchId ||
          String(e.id || '') === actor.employeeId
      );
      filteredEmps.forEach((e) => branchEmpIds.add(String(e.id || '')));
      scoped.employees = filteredEmps.map((e) => redactCollectionEmployeeItem(e, actor));
    }

    const empScopedKeys = new Set([
      'attendance',
      'leaveRequests',
      'staffMovements',
      'probationRecords',
      'employeeGoals',
      'annualAppraisals',
      'assets',
      'helpdeskTickets',
    ]);

    for (const [k, v] of Object.entries(rawCollections)) {
      if (k === 'employees') continue;
      if (sharedKeys.has(k)) {
        scoped[k] = v;
      } else if (k === 'leaveBalances' && v && typeof v === 'object' && !Array.isArray(v)) {
        const filteredBal: Record<string, unknown> = {};
        for (const [empId, bal] of Object.entries(v as Record<string, unknown>)) {
          if (branchEmpIds.has(empId)) filteredBal[empId] = bal;
        }
        scoped[k] = filteredBal;
      } else if (empScopedKeys.has(k) && Array.isArray(v)) {
        scoped[k] = (v as Array<Record<string, unknown>>).filter((item) => {
          const eid = String(item.employeeId || item.assignedEmployeeId || '');
          const br = String(item.branchId || item.branch || '');
          return (eid && branchEmpIds.has(eid)) || br === actor.branchId;
        });
      }
    }
    return scoped;
  }

  // Default: employee role (strictly self-only + public company metadata)
  const selfKeys = new Set([
    'attendance',
    'leaveRequests',
    'payroll',
    'salaryPayments',
    'staffMovements',
    'probationRecords',
    'employeeExpenses',
    'employeeLoans',
    'assets',
    'resignations',
    'helpdeskTickets',
    'employeeGoals',
    'annualAppraisals',
    'lmsQuizResults',
  ]);

  for (const [k, v] of Object.entries(rawCollections)) {
    if (sharedKeys.has(k)) {
      scoped[k] = v;
    } else if (k === 'employees' && Array.isArray(v)) {
      scoped[k] = (v as Array<Record<string, unknown>>).filter((e) => String(e.id || '') === actor.employeeId);
    } else if (k === 'leaveBalances' && v && typeof v === 'object' && !Array.isArray(v)) {
      const balMap = v as Record<string, unknown>;
      scoped[k] = balMap[actor.employeeId] ? { [actor.employeeId]: balMap[actor.employeeId] } : {};
    } else if (selfKeys.has(k) && Array.isArray(v)) {
      scoped[k] = (v as Array<Record<string, unknown>>).filter((item) => {
        const eid = String(item.employeeId || item.assignedEmployeeId || '');
        return eid === actor.employeeId;
      });
    }
  }
  return scoped;
}

// ============================================================================
// 1. BOOTSTRAP & SERVER-BACKED COLLECTIONS SYNC (REPLACES LOCALSTORAGE AS DB)
// ============================================================================

hrmsRouter.get('/bootstrap', (req: AuthenticatedRequest, res: Response) => {
  try {
    const db = getDb();
    const actor = req.authUser!;
    const rows = db
      .prepare('SELECT collection_key, payload_json, updated_at FROM hrms_collections')
      .all() as Array<{ collection_key: string; payload_json: string; updated_at: string }>;

    const rawCollections: Record<string, unknown> = {};
    for (const row of rows) {
      try {
        rawCollections[row.collection_key] = JSON.parse(row.payload_json);
      } catch {
        // Skip corrupt entries
      }
    }

    const collections = scopeBootstrapCollectionsForActor(rawCollections, actor);

    const branches =
      actor.roleId === 'manager' || actor.roleId === 'employee'
        ? db.prepare(`SELECT * FROM branches WHERE id = ?`).all(actor.branchId)
        : db
            .prepare(`SELECT * FROM branches WHERE status = 'Active' ORDER BY is_headquarters DESC, name ASC`)
            .all();
    const rolePermissions = loadEffectiveRolePermissions();
    const salaryPolicy = loadCompanySalaryPolicy(db);

    // Enrich bootstrap collection employees with authoritative SQL salary components where configured
    if (Array.isArray(collections.employees)) {
      const sqlEmpRows = db
        .prepare(
          `SELECT id, annual_ctc, monthly_ctc, monthly_gross, basic_salary, hra,
                  conveyance_allowance, medical_allowance, special_allowance, other_allowances,
                  salary_structure_configured
           FROM employees`
        )
        .all() as Array<Record<string, unknown>>;
      const sqlMap = new Map(sqlEmpRows.map((r) => [String(r.id), r]));
      collections.employees = (collections.employees as Array<Record<string, unknown>>).map((emp) => {
        const sqlRow = sqlMap.get(String(emp.id || ''));
        if (!sqlRow) return emp;
        const sqlConfigured = Number(sqlRow.salary_structure_configured || 0) === 1;
        if (!sqlConfigured) return emp;
        return {
          ...emp,
          annualCtc: Number(sqlRow.annual_ctc || emp.annualCtc || 0),
          monthlyCtc: Number(sqlRow.monthly_ctc || emp.monthlyCtc || 0),
          basicSalary: Number(sqlRow.basic_salary || 0),
          hra: Number(sqlRow.hra || 0),
          conveyanceAllowance: Number(sqlRow.conveyance_allowance || 0),
          medicalAllowance: Number(sqlRow.medical_allowance || 0),
          specialAllowance: Number(sqlRow.special_allowance || 0),
          otherAllowances: Number(sqlRow.other_allowances || 0),
          grossSalary: Number(sqlRow.monthly_gross || 0),
          salaryStructureConfigured: true,
        };
      });
    }

    const salaryRevisionsRaw =
      actor.roleId === 'employee'
        ? db
            .prepare('SELECT * FROM salary_revisions WHERE employee_id = ? ORDER BY effective_from DESC, created_at DESC')
            .all(actor.employeeId)
        : actor.roleId === 'manager'
        ? db
            .prepare(
              `SELECT sr.* FROM salary_revisions sr
               JOIN employees e ON e.id = sr.employee_id
               WHERE e.branch_id = ? OR sr.employee_id = ?
               ORDER BY sr.effective_from DESC, sr.created_at DESC`
            )
            .all(actor.branchId, actor.employeeId)
        : db.prepare('SELECT * FROM salary_revisions ORDER BY effective_from DESC, created_at DESC').all();

    res.json({
      collections,
      branches,
      rolePermissions,
      salaryPolicy,
      salaryRevisions: salaryRevisionsRaw,
      syncedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('Bootstrap error:', err);
    res.status(500).json({ error: 'Failed to load HRMS state from database.' });
  }
});

hrmsRouter.put('/collections/:key', (req: AuthenticatedRequest, res: Response) => {
  try {
    const key = String(req.params.key || '').trim();
    if (!key || !/^[a-zA-Z0-9_-]{2,64}$/.test(key)) {
      res.status(400).json({ error: 'Invalid collection key.' });
      return;
    }

    const actor = req.authUser!;
    const policy = COLLECTION_WRITE_MODULE_MAP[key];
    if (policy) {
      const perms = loadEffectiveRolePermissions();
      const rolePerms = perms[actor.roleId]?.modules?.[policy.module];
      const allowed = Boolean(
        actor.roleId === 'super_admin' ||
          rolePerms?.[policy.action] ||
          rolePerms?.manage ||
          rolePerms?.edit ||
          rolePerms?.create
      );
      if (!allowed) {
        res.status(403).json({
          error: `Forbidden: role '${actor.roleId}' cannot persist collection '${key}'.`,
        });
        return;
      }
    }

    const data = req.body?.data;
    if (data === undefined) {
      res.status(400).json({ error: 'Missing data payload.' });
      return;
    }

    const db = getDb();
    const serialized = JSON.stringify(data);
    db.prepare(`
      INSERT INTO hrms_collections (collection_key, payload_json, updated_by, updated_at)
      VALUES (?, ?, ?, datetime('now'))
      ON CONFLICT(collection_key) DO UPDATE SET
        payload_json = excluded.payload_json,
        updated_by = excluded.updated_by,
        updated_at = datetime('now')
    `).run(key, serialized, actor.name);

    res.json({ success: true, key, updatedAt: new Date().toISOString() });
  } catch (err) {
    console.error('Collection sync error:', err);
    res.status(500).json({ error: 'Failed to persist collection to database.' });
  }
});

// ============================================================================
// 2. CANONICAL BRANCH MASTER
// ============================================================================

hrmsRouter.get('/branches', (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const actor = req.authUser!;
  const includeInactive = req.query.includeInactive === 'true';

  let rows: unknown[];
  if (actor.roleId === 'manager' || actor.roleId === 'employee') {
    rows = db
      .prepare('SELECT * FROM branches WHERE id = ?')
      .all(actor.branchId);
  } else if (includeInactive) {
    rows = db.prepare('SELECT * FROM branches ORDER BY is_headquarters DESC, name ASC').all();
  } else {
    rows = db
      .prepare(`SELECT * FROM branches WHERE status = 'Active' ORDER BY is_headquarters DESC, name ASC`)
      .all();
  }

  res.json({ count: rows.length, branches: rows });
});

hrmsRouter.patch('/branches/:id/status', requireRoles(['super_admin']), (req: AuthenticatedRequest, res: Response) => {
  const { status } = req.body || {};
  if (status !== 'Active' && status !== 'Inactive') {
    res.status(400).json({ error: "Status must be 'Active' or 'Inactive'." });
    return;
  }
  const db = getDb();
  const existing = db.prepare('SELECT * FROM branches WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Branch not found.' });
    return;
  }
  db.prepare(`UPDATE branches SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
    status,
    req.params.id
  );
  appendAuditLog({
    userId: req.authUser!.id,
    actorName: req.authUser!.name,
    actorRole: req.authUser!.hrmsRole,
    action: 'UPDATE_BRANCH_STATUS',
    module: 'branches',
    recordId: req.params.id,
    oldValue: existing,
    newValue: { status },
    ipAddress: getClientIp(req),
  });
  res.json({ success: true, branch: db.prepare('SELECT * FROM branches WHERE id = ?').get(req.params.id) });
});

// ============================================================================
// 3. ROLES & CENTRALIZED RBAC MANAGEMENT
// ============================================================================

hrmsRouter.get('/roles', requireRoles(['super_admin', 'hr_manager']), (_req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const roles = db.prepare('SELECT * FROM roles ORDER BY id ASC').all();
  const permissions = loadEffectiveRolePermissions();
  const usersByRole = db
    .prepare('SELECT role_id, COUNT(*) as user_count FROM users WHERE is_active = 1 GROUP BY role_id')
    .all();
  const pendingReassignment = db
    .prepare(`
      SELECT id, employee_id, employee_code, name, email, department, designation, branch_id, former_role_id, updated_at
      FROM users
      WHERE role_reassignment_required = 1
      ORDER BY name ASC
    `)
    .all();
  const history = db
    .prepare('SELECT * FROM role_history ORDER BY created_at DESC LIMIT 100')
    .all();
  res.json({ roles, permissions, usersByRole, pendingReassignment, history });
});

hrmsRouter.get('/roles/pending-reassignment', requireRoles(['super_admin']), (_req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const users = db
    .prepare(`
      SELECT id, employee_id, employee_code, name, email, department, designation, branch_id, former_role_id, updated_at
      FROM users
      WHERE role_reassignment_required = 1
      ORDER BY name ASC
    `)
    .all();
  res.json({ count: users.length, users });
});

hrmsRouter.post('/roles/reassign-user', requireRoles(['super_admin']), (req: AuthenticatedRequest, res: Response) => {
  const actor = req.authUser!;
  const { userId, replacementRoleId, reason } = req.body || {};
  const allowedActiveRoles = new Set<RbacRoleId>(['super_admin', 'hr_manager', 'manager', 'finance_manager', 'employee']);

  if (typeof userId !== 'string' || !userId.trim() || !allowedActiveRoles.has(replacementRoleId as RbacRoleId)) {
    res.status(400).json({ error: 'Valid userId and one of the 5 active roles (super_admin, hr_manager, manager, finance_manager, employee) are required.' });
    return;
  }

  const db = getDb();
  const targetUser = db
    .prepare('SELECT id, employee_id, name, email, former_role_id, role_id, hrms_role FROM users WHERE id = ? OR employee_id = ?')
    .get(userId, userId) as
    | { id: string; employee_id: string; name: string; email: string; former_role_id: string | null; role_id: string; hrms_role: string }
    | undefined;

  if (!targetUser) {
    res.status(404).json({ error: 'User account not found.' });
    return;
  }

  const roleRow = db.prepare('SELECT id, hrms_role, label FROM roles WHERE id = ?').get(replacementRoleId) as
    | { id: string; hrms_role: string; label: string }
    | undefined;
  if (!roleRow) {
    res.status(400).json({ error: 'Selected replacement role is not active.' });
    return;
  }

  db.prepare(`
    UPDATE users
    SET role_id = ?, hrms_role = ?, is_active = 1, role_reassignment_required = 0, updated_at = datetime('now')
    WHERE id = ?
  `).run(roleRow.id, roleRow.hrms_role, targetUser.id);

  db.prepare(`
    UPDATE employees
    SET hrms_role = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(roleRow.hrms_role, targetUser.employee_id);

  db.prepare(`
    INSERT INTO role_history (id, employee_id, old_role, new_role, effective_date, changed_by, reason)
    VALUES (?, ?, ?, ?, date('now'), ?, ?)
  `).run(
    `RH-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    targetUser.employee_id,
    targetUser.former_role_id === 'training_manager' ? 'Training Manager (Retired)' : targetUser.role_id,
    roleRow.label,
    actor.name,
    String(reason || `Authorized reassignment by Super Administrator to ${roleRow.label}`)
  );

  appendAuditLog({
    userId: actor.id,
    actorName: actor.name,
    actorRole: actor.hrmsRole,
    action: 'REASSIGN_RETIRED_ROLE_USER',
    module: 'permissions',
    recordId: targetUser.employee_id,
    oldValue: { formerRoleId: targetUser.former_role_id, previousRoleId: targetUser.role_id },
    newValue: { roleId: roleRow.id, hrmsRole: roleRow.hrms_role, label: roleRow.label },
    ipAddress: getClientIp(req),
  });

  res.json({
    success: true,
    user: {
      id: targetUser.id,
      employeeId: targetUser.employee_id,
      name: targetUser.name,
      email: targetUser.email,
      roleId: roleRow.id,
      hrmsRole: roleRow.hrms_role,
      roleLabel: roleRow.label,
      isActive: true,
    },
  });
});

hrmsRouter.put('/roles/:roleId/permissions', requireRoles(['super_admin', 'hr_manager']), (req: AuthenticatedRequest, res: Response) => {
  const actor = req.authUser!;
  const targetRoleId = req.params.roleId as RbacRoleId;
  const defaults = buildDefaultAllRolesPermissions();

  if (!defaults[targetRoleId]) {
    res.status(404).json({ error: 'Target role not found.' });
    return;
  }

  // HR MUST NEVER modify Super Administrator permissions
  if (targetRoleId === 'super_admin' && actor.roleId !== 'super_admin') {
    res.status(403).json({
      error: 'Forbidden: HR Managers cannot modify Super Administrator permissions.',
    });
    return;
  }

  const modules = req.body?.modules;
  if (!modules || typeof modules !== 'object') {
    res.status(400).json({ error: 'Invalid permissions modules payload.' });
    return;
  }

  const db = getDb();
  const previous = loadEffectiveRolePermissions()[targetRoleId];
  const updatedProfile = {
    ...previous,
    modules: { ...previous.modules, ...modules },
  };

  db.prepare(`
    INSERT INTO role_permissions (role_id, permissions_json, updated_by, updated_at)
    VALUES (?, ?, ?, datetime('now'))
    ON CONFLICT(role_id) DO UPDATE SET
      permissions_json = excluded.permissions_json,
      updated_by = excluded.updated_by,
      updated_at = datetime('now')
  `).run(targetRoleId, JSON.stringify(updatedProfile), actor.name);

  appendAuditLog({
    userId: actor.id,
    actorName: actor.name,
    actorRole: actor.hrmsRole,
    action: 'UPDATE_ROLE_PERMISSIONS',
    module: 'permissions',
    recordId: targetRoleId,
    oldValue: previous.modules,
    newValue: updatedProfile.modules,
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, roleId: targetRoleId, profile: updatedProfile });
});

hrmsRouter.post('/roles/assign', requireRoles(['super_admin', 'hr_manager']), (req: AuthenticatedRequest, res: Response) => {
  const actor = req.authUser!;
  const { employeeId, newRole, effectiveDate, reason } = req.body || {};

  if (typeof employeeId !== 'string' || !employeeId.trim() || typeof newRole !== 'string' || !newRole.trim()) {
    res.status(400).json({ error: 'employeeId and newRole are required.' });
    return;
  }

  const db = getDb();
  const targetEmp = db
    .prepare('SELECT id, hrms_role, email FROM employees WHERE id = ? OR employee_code = ?')
    .get(employeeId, employeeId) as { id: string; hrms_role: string; email: string } | undefined;

  if (!targetEmp) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }

  const perms = loadEffectiveRolePermissions();
  const authCheck = canActorChangeEmployeeRole(
    actor.hrmsRole,
    perms,
    targetEmp.hrms_role as UserRole,
    newRole as UserRole
  );
  if (!authCheck.allowed) {
    res.status(403).json({ error: authCheck.reason || 'Forbidden role assignment.' });
    return;
  }

  const resolvedRoleId = resolveRbacRoleKey(newRole as UserRole);
  const effDate = typeof effectiveDate === 'string' && effectiveDate.trim() ? effectiveDate.trim() : new Date().toISOString().slice(0, 10);

  db.prepare(`UPDATE employees SET hrms_role = ?, updated_at = datetime('now') WHERE id = ?`).run(
    newRole,
    targetEmp.id
  );
  db.prepare(`UPDATE users SET hrms_role = ?, role_id = ?, updated_at = datetime('now') WHERE employee_id = ?`).run(
    newRole,
    resolvedRoleId,
    targetEmp.id
  );
  db.prepare(`
    INSERT INTO role_history (id, employee_id, old_role, new_role, effective_date, changed_by, reason)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    `RH-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    targetEmp.id,
    targetEmp.hrms_role,
    newRole,
    effDate,
    actor.name,
    String(reason || 'Role updated via Roles Management')
  );

  appendAuditLog({
    userId: actor.id,
    actorName: actor.name,
    actorRole: actor.hrmsRole,
    action: 'ASSIGN_ROLE',
    module: 'permissions',
    recordId: targetEmp.id,
    oldValue: { hrmsRole: targetEmp.hrms_role },
    newValue: { hrmsRole: newRole, effectiveDate: effDate },
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, employeeId: targetEmp.id, newRole, roleId: resolvedRoleId });
});

// ============================================================================
// 4. CANONICAL EMPLOYEE MASTER & EMPLOYEE 360
// ============================================================================

hrmsRouter.get('/employees', requirePermission('employees', 'view'), (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const actor = req.authUser!;
  const branchFilter = typeof req.query.branchId === 'string' ? req.query.branchId.trim() : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

  let rows: Array<Record<string, unknown>>;
  if (actor.roleId === 'employee') {
    rows = db.prepare('SELECT * FROM employees WHERE id = ?').all(actor.employeeId) as Array<Record<string, unknown>>;
  } else if (actor.roleId === 'manager') {
    rows = db
      .prepare('SELECT * FROM employees WHERE branch_id = ? ORDER BY created_at DESC')
      .all(actor.branchId) as Array<Record<string, unknown>>;
  } else if (branchFilter && branchFilter !== 'all') {
    rows = db
      .prepare('SELECT * FROM employees WHERE branch_id = ? ORDER BY created_at DESC')
      .all(branchFilter) as Array<Record<string, unknown>>;
  } else {
    rows = db.prepare('SELECT * FROM employees ORDER BY created_at DESC').all() as Array<Record<string, unknown>>;
  }

  const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  if (statusFilter) {
    rows = rows.filter((r) => String(r.status || '').toLowerCase() === statusFilter.toLowerCase());
  }

  if (search) {
    rows = rows.filter((r) =>
      `${r.id} ${r.employee_code} ${r.full_name} ${r.email} ${r.department} ${r.designation}`
        .toLowerCase()
        .includes(search)
    );
  }

  const total = rows.length;
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(200, Math.max(1, Number(req.query.limit || 100)));
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const startIdx = (page - 1) * limit;
  const paged = rows.slice(startIdx, startIdx + limit).map((r) => redactSqlEmployeeRow(r, actor));

  res.json({ count: paged.length, total, page, limit, totalPages, employees: paged });
});

hrmsRouter.post('/employees/:id/deactivate', requireRoles(['super_admin', 'hr_manager']), (req: AuthenticatedRequest, res: Response) => {
  const actor = req.authUser!;
  const db = getDb();
  const emp = db
    .prepare('SELECT id, hrms_role, status FROM employees WHERE id = ? OR employee_code = ?')
    .get(req.params.id, req.params.id) as { id: string; hrms_role: string; status: string } | undefined;
  if (!emp) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }
  if (resolveRbacRoleKey(emp.hrms_role as UserRole) === 'super_admin' && actor.roleId !== 'super_admin') {
    res.status(403).json({ error: 'HR Managers cannot deactivate a Super Administrator.' });
    return;
  }
  db.prepare(`UPDATE employees SET status = 'Inactive', updated_at = datetime('now') WHERE id = ?`).run(emp.id);
  db.prepare(`UPDATE users SET is_active = 0, updated_at = datetime('now') WHERE employee_id = ?`).run(emp.id);
  db.prepare(`
    UPDATE refresh_tokens SET revoked_at = datetime('now')
    WHERE user_id IN (SELECT id FROM users WHERE employee_id = ?) AND revoked_at IS NULL
  `).run(emp.id);
  appendAuditLog({
    userId: actor.id,
    actorName: actor.name,
    actorRole: actor.hrmsRole,
    action: 'DEACTIVATE_EMPLOYEE',
    module: 'employees',
    recordId: emp.id,
    oldValue: { status: emp.status },
    newValue: { status: 'Inactive' },
    ipAddress: getClientIp(req),
  });
  res.json({ success: true, employee: db.prepare('SELECT * FROM employees WHERE id = ?').get(emp.id) });
});

hrmsRouter.post('/employees/:id/reactivate', requireRoles(['super_admin', 'hr_manager']), (req: AuthenticatedRequest, res: Response) => {
  const actor = req.authUser!;
  const db = getDb();
  const emp = db
    .prepare('SELECT id, status FROM employees WHERE id = ? OR employee_code = ?')
    .get(req.params.id, req.params.id) as { id: string; status: string } | undefined;
  if (!emp) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }
  db.prepare(`UPDATE employees SET status = 'Active', updated_at = datetime('now') WHERE id = ?`).run(emp.id);
  db.prepare(`UPDATE users SET is_active = 1, updated_at = datetime('now') WHERE employee_id = ?`).run(emp.id);
  appendAuditLog({
    userId: actor.id,
    actorName: actor.name,
    actorRole: actor.hrmsRole,
    action: 'REACTIVATE_EMPLOYEE',
    module: 'employees',
    recordId: emp.id,
    oldValue: { status: emp.status },
    newValue: { status: 'Active' },
    ipAddress: getClientIp(req),
  });
  res.json({ success: true, employee: db.prepare('SELECT * FROM employees WHERE id = ?').get(emp.id) });
});

hrmsRouter.post('/employees', requirePermission('employees', 'create'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const actor = req.authUser!;
    const body = req.body || {};
    const fullName = String(body.fullName || body.full_name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const branchId = String(body.branchId || body.branch_id || 'LCJDV01').trim();

    if (!fullName || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Valid fullName and email are required.' });
      return;
    }

    const db = getDb();
    const branch = db
      .prepare(`SELECT id, name FROM branches WHERE id = ? AND status = 'Active'`)
      .get(branchId) as { id: string; name: string } | undefined;
    if (!branch) {
      res.status(400).json({ error: 'Invalid or inactive branchId. Must be one of LCJDV01, BBSR01, ZHBN01.' });
      return;
    }

    const countRow = db.prepare('SELECT COUNT(*) as c FROM employees').get() as { c: number };
    const nextNum = String(countRow.c + 1001).padStart(4, '0');
    const canonicalId = String(body.id || `EMP-${nextNum}`).trim().toUpperCase();
    const employeeCode = String(body.employeeCode || body.employee_code || `ZKC-${nextNum}`).trim().toUpperCase();

    const existing = db
      .prepare('SELECT id FROM employees WHERE id = ? OR employee_code = ? OR lower(email) = ?')
      .get(canonicalId, employeeCode, email);
    if (existing) {
      res.status(409).json({ error: 'Employee with this ID, Code, or Email already exists.' });
      return;
    }

    const annualCtcInput = Number(body.annualCtc ?? body.annual_ctc ?? 0);
    const monthlyGrossInput = Number(body.monthlyGross ?? body.grossSalary ?? body.monthly_gross ?? 0);
    const hasExplicitComponents =
      body.basicSalary !== undefined ||
      body.basic_salary !== undefined ||
      body.hra !== undefined ||
      body.conveyanceAllowance !== undefined ||
      body.medicalAllowance !== undefined ||
      body.specialAllowance !== undefined ||
      body.otherAllowances !== undefined;

    const policy = loadCompanySalaryPolicy(db);
    let basicSalary = 0;
    let hra = 0;
    let conveyanceAllowance = 0;
    let medicalAllowance = 0;
    let specialAllowance = 0;
    let otherAllowances = 0;
    let monthlyGross = 0;
    let annualCtc = Math.max(0, Math.round(annualCtcInput));
    let monthlyCtc = Math.max(0, Math.round(Number(body.monthlyCtc ?? body.monthly_ctc ?? Math.round(annualCtc / 12))));
    let salaryStructureConfigured = 0;

    if (hasExplicitComponents) {
      basicSalary = Math.max(0, Math.round(Number(body.basicSalary ?? body.basic_salary ?? 0)));
      hra = Math.max(0, Math.round(Number(body.hra ?? 0)));
      conveyanceAllowance = Math.max(0, Math.round(Number(body.conveyanceAllowance ?? body.conveyance_allowance ?? 0)));
      medicalAllowance = Math.max(0, Math.round(Number(body.medicalAllowance ?? body.medical_allowance ?? 0)));
      specialAllowance = Math.max(0, Math.round(Number(body.specialAllowance ?? body.special_allowance ?? 0)));
      otherAllowances = Math.max(0, Math.round(Number(body.otherAllowances ?? body.other_allowances ?? 0)));
      monthlyGross = basicSalary + hra + conveyanceAllowance + medicalAllowance + specialAllowance + otherAllowances;
      if (monthlyGrossInput > 0 && monthlyGross > 0 && Math.abs(Math.round(monthlyGrossInput) - monthlyGross) > 1) {
        res.status(400).json({
          error: `Gross Salary (₹${Math.round(monthlyGrossInput).toLocaleString('en-IN')}) must equal the sum of earning components (₹${monthlyGross.toLocaleString('en-IN')}).`,
        });
        return;
      }
      if (monthlyCtc <= 0 && monthlyGross > 0) monthlyCtc = monthlyGross;
      if (annualCtc <= 0 && monthlyGross > 0) annualCtc = monthlyGross * 12;
      salaryStructureConfigured = basicSalary > 0 && monthlyGross > 0 ? 1 : 0;
    } else if (!body.skipAutoStructure && (monthlyGrossInput > 0 || annualCtc > 0)) {
      const targetMonthly = monthlyGrossInput > 0 ? Math.round(monthlyGrossInput) : Math.round(annualCtc / 12);
      const computed = computeSalaryStructureFromPolicy(targetMonthly, policy);
      basicSalary = computed.basicSalary;
      hra = computed.hra;
      conveyanceAllowance = computed.conveyanceAllowance;
      medicalAllowance = computed.medicalAllowance;
      specialAllowance = computed.specialAllowance;
      otherAllowances = computed.otherComponents;
      monthlyGross = computed.grossSalary;
      if (monthlyCtc <= 0) monthlyCtc = computed.grossSalary;
      if (annualCtc <= 0) annualCtc = computed.grossSalary * 12;
      salaryStructureConfigured = basicSalary > 0 && monthlyGross > 0 ? 1 : 0;
    }

    const pfApplicable = body.pfApplicable === true || body.pf_applicable === 1 ? 1 : 0;
    const esiApplicable = body.esiApplicable === true || body.esi_applicable === 1 ? 1 : 0;
    const bankVerified = body.bankVerified === true || body.bank_verified === 1 ? 1 : 0;
    const hrmsRole = String(body.hrmsRole || 'employee');

    if (resolveRbacRoleKey(hrmsRole as UserRole) === 'super_admin' && actor.roleId !== 'super_admin') {
      res.status(403).json({ error: 'Only Super Administrator can create a Super Administrator employee.' });
      return;
    }

    const normalizedPayload = {
      ...body,
      annualCtc,
      monthlyCtc,
      grossSalary: monthlyGross,
      basicSalary,
      hra,
      conveyanceAllowance,
      medicalAllowance,
      specialAllowance,
      otherAllowances,
      salaryStructureConfigured: salaryStructureConfigured === 1,
    };

    db.prepare(`
      INSERT INTO employees (
        id, employee_code, full_name, email, phone, department, designation,
        branch_id, branch_name, reporting_manager_id, reporting_manager_name,
        joining_date, employment_type, status, hrms_role,
        annual_ctc, monthly_ctc, monthly_gross,
        basic_salary, hra, conveyance_allowance, medical_allowance, special_allowance, other_allowances,
        salary_structure_configured, pf_applicable, esi_applicable, bank_verified,
        bank_name, bank_account_number, bank_ifsc, pan_number, aadhaar_number, uan_number, payload_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      canonicalId,
      employeeCode,
      fullName,
      email,
      String(body.phone || ''),
      String(body.department || 'Field Testing & Operations'),
      String(body.designation || 'Engineer'),
      branch.id,
      branch.name,
      body.reportingManagerId || null,
      String(body.reportingManagerName || body.reportingManager || 'Priya Narayanan'),
      String(body.joiningDate || new Date().toISOString().slice(0, 10)),
      String(body.employmentType || 'Provision'),
      String(body.status || 'Active'),
      hrmsRole,
      annualCtc,
      monthlyCtc,
      monthlyGross,
      basicSalary,
      hra,
      conveyanceAllowance,
      medicalAllowance,
      specialAllowance,
      otherAllowances,
      salaryStructureConfigured,
      pfApplicable,
      esiApplicable,
      bankVerified,
      String(body.bankName || ''),
      String(body.bankAccountNumber || ''),
      String(body.bankIfsc || ''),
      String(body.panNumber || ''),
      String(body.aadhaarNumber || ''),
      String(body.uanNumber || ''),
      JSON.stringify(normalizedPayload)
    );

    db.prepare('INSERT OR IGNORE INTO leave_balances (employee_id) VALUES (?)').run(canonicalId);

    const created = db.prepare('SELECT * FROM employees WHERE id = ?').get(canonicalId);

    appendAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.hrmsRole,
      action: 'CREATE_EMPLOYEE',
      module: 'employees',
      recordId: canonicalId,
      newValue: { employeeCode, fullName, email, branchId: branch.id, basicSalary, hra, monthlyGross },
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ success: true, employee: created });
  } catch (err) {
    console.error('Create employee error:', err);
    res.status(500).json({ error: 'Failed to create employee record.' });
  }
});

hrmsRouter.get('/employees/:id', (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const emp = db
    .prepare('SELECT * FROM employees WHERE id = ? OR employee_code = ?')
    .get(req.params.id, req.params.id) as { id: string; branch_id: string } | undefined;

  if (!emp) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }
  if (!canAccessEmployeeRecord(req.authUser!, emp)) {
    res.status(403).json({ error: 'Forbidden: you do not have access to this employee record.' });
    return;
  }
  res.json({ employee: redactSqlEmployeeRow(emp as unknown as Record<string, unknown>, req.authUser!) });
});

hrmsRouter.patch('/employees/:id', requirePermission('employees', 'edit'), (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const actor = req.authUser!;
  const emp = db
    .prepare('SELECT * FROM employees WHERE id = ? OR employee_code = ?')
    .get(req.params.id, req.params.id) as Record<string, string | number | null> | undefined;

  if (!emp) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }
  if (!canAccessEmployeeRecord(actor, { id: String(emp.id), branch_id: String(emp.branch_id) })) {
    res.status(403).json({ error: 'Forbidden: employee is outside your authorized scope.' });
    return;
  }

  const body = req.body || {};
  const nextBankVerified =
    body.bankVerified !== undefined ? (body.bankVerified ? 1 : 0) : Number(emp.bank_verified);
  const nextPfApplicable =
    body.pfApplicable !== undefined ? (body.pfApplicable ? 1 : 0) : Number(emp.pf_applicable);
  const nextEsiApplicable =
    body.esiApplicable !== undefined ? (body.esiApplicable ? 1 : 0) : Number(emp.esi_applicable);

  const nextBasic =
    body.basicSalary !== undefined ? Math.max(0, Math.round(Number(body.basicSalary))) : Number(emp.basic_salary ?? 0);
  const nextHra =
    body.hra !== undefined ? Math.max(0, Math.round(Number(body.hra))) : Number(emp.hra ?? 0);
  const nextConv =
    body.conveyanceAllowance !== undefined
      ? Math.max(0, Math.round(Number(body.conveyanceAllowance)))
      : Number(emp.conveyance_allowance ?? 0);
  const nextMed =
    body.medicalAllowance !== undefined
      ? Math.max(0, Math.round(Number(body.medicalAllowance)))
      : Number(emp.medical_allowance ?? 0);
  const nextSpec =
    body.specialAllowance !== undefined
      ? Math.max(0, Math.round(Number(body.specialAllowance)))
      : Number(emp.special_allowance ?? 0);
  const nextOther =
    body.otherAllowances !== undefined
      ? Math.max(0, Math.round(Number(body.otherAllowances)))
      : Number(emp.other_allowances ?? 0);
  const nextGross = nextBasic + nextHra + nextConv + nextMed + nextSpec + nextOther;
  const nextConfigured = nextBasic > 0 && nextGross > 0 ? 1 : 0;

  let mergedPayload: Record<string, unknown> = {};
  try {
    mergedPayload = emp.payload_json ? JSON.parse(String(emp.payload_json)) : {};
  } catch {
    mergedPayload = {};
  }
  mergedPayload = {
    ...mergedPayload,
    ...body,
    basicSalary: nextBasic,
    hra: nextHra,
    conveyanceAllowance: nextConv,
    medicalAllowance: nextMed,
    specialAllowance: nextSpec,
    otherAllowances: nextOther,
    grossSalary: nextGross,
    salaryStructureConfigured: nextConfigured === 1,
  };

  db.prepare(`
    UPDATE employees SET
      full_name = ?,
      phone = ?,
      department = ?,
      designation = ?,
      employment_type = ?,
      status = ?,
      annual_ctc = ?,
      monthly_ctc = ?,
      monthly_gross = ?,
      basic_salary = ?,
      hra = ?,
      conveyance_allowance = ?,
      medical_allowance = ?,
      special_allowance = ?,
      other_allowances = ?,
      salary_structure_configured = ?,
      pf_applicable = ?,
      esi_applicable = ?,
      bank_verified = ?,
      bank_name = ?,
      bank_account_number = ?,
      bank_ifsc = ?,
      payload_json = ?,
      updated_at = datetime('now')
    WHERE id = ?
  `).run(
    String(body.fullName ?? emp.full_name ?? ''),
    String(body.phone ?? emp.phone ?? ''),
    String(body.department ?? emp.department ?? ''),
    String(body.designation ?? emp.designation ?? ''),
    String(body.employmentType ?? emp.employment_type ?? ''),
    String(body.status ?? emp.status ?? ''),
    Number(body.annualCtc ?? emp.annual_ctc ?? (nextGross * 12)),
    Number(body.monthlyCtc ?? emp.monthly_ctc ?? nextGross),
    nextGross,
    nextBasic,
    nextHra,
    nextConv,
    nextMed,
    nextSpec,
    nextOther,
    nextConfigured,
    nextPfApplicable,
    nextEsiApplicable,
    nextBankVerified,
    String(body.bankName ?? emp.bank_name ?? ''),
    String(body.bankAccountNumber ?? emp.bank_account_number ?? ''),
    String(body.bankIfsc ?? emp.bank_ifsc ?? ''),
    JSON.stringify(mergedPayload),
    String(emp.id)
  );

  const updated = db.prepare('SELECT * FROM employees WHERE id = ?').get(String(emp.id));
  appendAuditLog({
    userId: actor.id,
    actorName: actor.name,
    actorRole: actor.hrmsRole,
    action: 'UPDATE_EMPLOYEE',
    module: 'employees',
    recordId: String(emp.id),
    oldValue: emp,
    newValue: updated,
    ipAddress: getClientIp(req),
  });
  res.json({ success: true, employee: updated });
});

hrmsRouter.get('/employees/:id/360', (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const emp = db
    .prepare('SELECT * FROM employees WHERE id = ? OR employee_code = ?')
    .get(req.params.id, req.params.id) as { id: string; branch_id: string } | undefined;

  if (!emp) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }
  if (!canAccessEmployeeRecord(req.authUser!, emp)) {
    res.status(403).json({ error: 'Forbidden: cannot view another employee 360 profile.' });
    return;
  }

  res.json({
    employee: emp,
    positionHistory: db.prepare('SELECT * FROM employee_position_history WHERE employee_id = ? ORDER BY effective_date DESC').all(emp.id),
    roleHistory: db.prepare('SELECT * FROM role_history WHERE employee_id = ? ORDER BY created_at DESC').all(emp.id),
    attendance: db.prepare('SELECT * FROM attendance_records WHERE employee_id = ? ORDER BY work_date DESC LIMIT 60').all(emp.id),
    leaveBalance: db.prepare('SELECT * FROM leave_balances WHERE employee_id = ?').get(emp.id) || null,
    leaveRequests: db.prepare('SELECT * FROM leave_requests WHERE employee_id = ? ORDER BY created_at DESC').all(emp.id),
    payroll: db.prepare('SELECT * FROM payroll_records WHERE employee_id = ? ORDER BY month_year DESC').all(emp.id),
    salaryPayments: db.prepare('SELECT * FROM salary_payments WHERE employee_id = ? ORDER BY created_at DESC').all(emp.id),
    documents: db.prepare('SELECT * FROM uploaded_files WHERE employee_id = ? ORDER BY created_at DESC').all(emp.id),
    assets: db.prepare('SELECT * FROM assets WHERE assigned_employee_id = ?').all(emp.id),
    gatePasses: db.prepare('SELECT * FROM gate_passes WHERE employee_id = ? ORDER BY created_at DESC').all(emp.id),
    loans: db.prepare('SELECT * FROM loans WHERE employee_id = ? ORDER BY created_at DESC').all(emp.id),
    expenses: db.prepare('SELECT * FROM expenses WHERE employee_id = ? ORDER BY created_at DESC').all(emp.id),
    exitRecords: db.prepare('SELECT * FROM exit_records WHERE employee_id = ? ORDER BY created_at DESC').all(emp.id),
  });
});

// ============================================================================
// 5. PROMOTIONS & POSITION CHANGES (EFFECTIVE-DATED + HISTORY PRESERVATION)
// ============================================================================

hrmsRouter.get('/promotions', requireRoles(['super_admin', 'hr_manager', 'manager']), (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM employee_position_history ORDER BY created_at DESC').all();
  res.json({ count: rows.length, promotions: rows });
});

hrmsRouter.post('/promotions', requireRoles(['super_admin', 'hr_manager']), (req: AuthenticatedRequest, res: Response) => {
  const actor = req.authUser!;
  const body = req.body || {};
  const { employeeId, changeType, newRole, newDesignation, newDepartment, newBranchId, newManagerName, newAnnualCtc, effectiveDate, remarks } = body;

  if (!employeeId || !changeType || !effectiveDate) {
    res.status(400).json({ error: 'employeeId, changeType, and effectiveDate are required.' });
    return;
  }

  const db = getDb();
  const emp = db.prepare('SELECT * FROM employees WHERE id = ?').get(String(employeeId)) as Record<string, string | number | null> | undefined;
  if (!emp) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }

  if (newRole && resolveRbacRoleKey(newRole as UserRole) === 'super_admin' && actor.roleId !== 'super_admin') {
    res.status(403).json({ error: 'HR Managers cannot promote or assign Super Administrator role.' });
    return;
  }

  const id = `POS-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  db.prepare(`
    INSERT INTO employee_position_history (
      id, employee_id, change_type, old_role, new_role, old_designation, new_designation,
      old_department, new_department, old_branch_id, new_branch_id,
      old_manager_name, new_manager_name, old_annual_ctc, new_annual_ctc,
      effective_date, status, remarks, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending Approval', ?, ?)
  `).run(
    id,
    String(emp.id),
    String(changeType),
    String(emp.hrms_role ?? 'employee'),
    String(newRole || emp.hrms_role || 'employee'),
    String(emp.designation ?? ''),
    String(newDesignation || emp.designation || ''),
    String(emp.department ?? ''),
    String(newDepartment || emp.department || ''),
    String(emp.branch_id ?? 'LCJDV01'),
    String(newBranchId || emp.branch_id || 'LCJDV01'),
    String(emp.reporting_manager_name ?? ''),
    String(newManagerName || emp.reporting_manager_name || ''),
    Number(emp.annual_ctc ?? 0),
    Number(newAnnualCtc ?? emp.annual_ctc ?? 0),
    String(effectiveDate),
    String(remarks || ''),
    actor.name
  );

  appendAuditLog({
    userId: actor.id,
    actorName: actor.name,
    actorRole: actor.hrmsRole,
    action: 'CREATE_POSITION_CHANGE',
    module: 'promotions',
    recordId: id,
    newValue: { employeeId: emp.id, changeType, effectiveDate },
    ipAddress: getClientIp(req),
  });

  res.status(201).json({ success: true, record: db.prepare('SELECT * FROM employee_position_history WHERE id = ?').get(id) });
});

hrmsRouter.post('/promotions/:id/approve', requireRoles(['super_admin', 'hr_manager']), (req: AuthenticatedRequest, res: Response) => {
  const actor = req.authUser!;
  const db = getDb();
  const record = db.prepare('SELECT * FROM employee_position_history WHERE id = ?').get(req.params.id) as Record<string, string | number | null> | undefined;
  if (!record) {
    res.status(404).json({ error: 'Position change record not found.' });
    return;
  }
  if (record.new_role && resolveRbacRoleKey(String(record.new_role) as UserRole) === 'super_admin' && actor.roleId !== 'super_admin') {
    res.status(403).json({ error: 'Only Super Administrator can approve Super Administrator role changes.' });
    return;
  }

  const today = new Date().toISOString().slice(0, 10);
  const shouldApplyNow = String(record.effective_date) <= today;
  const nextStatus = shouldApplyNow ? 'Applied' : 'Approved';
  const recordId = String(record.id);
  const targetEmployeeId = String(record.employee_id);
  const nextBranchId = String(record.new_branch_id || 'LCJDV01');

  db.prepare(`
    UPDATE employee_position_history
    SET status = ?, approved_by = ?, approved_at = datetime('now')
    WHERE id = ?
  `).run(nextStatus, actor.name, recordId);

  if (shouldApplyNow) {
    const branchRow = db.prepare('SELECT name FROM branches WHERE id = ?').get(nextBranchId) as { name: string } | undefined;
    const nextAnnual = Number(record.new_annual_ctc || 0);
    db.prepare(`
      UPDATE employees SET
        hrms_role = ?,
        designation = ?,
        department = ?,
        branch_id = ?,
        branch_name = COALESCE(?, branch_name),
        reporting_manager_name = ?,
        annual_ctc = ?,
        monthly_ctc = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(
      String(record.new_role || 'employee'),
      String(record.new_designation || ''),
      String(record.new_department || ''),
      nextBranchId,
      branchRow?.name || null,
      String(record.new_manager_name || ''),
      nextAnnual,
      Math.round(nextAnnual / 12),
      targetEmployeeId
    );

    const nextRoleId = resolveRbacRoleKey(String(record.new_role) as UserRole);
    db.prepare(`
      UPDATE users SET
        hrms_role = ?,
        role_id = ?,
        designation = ?,
        department = ?,
        branch_id = ?,
        updated_at = datetime('now')
      WHERE employee_id = ?
    `).run(
      String(record.new_role || 'employee'),
      nextRoleId,
      String(record.new_designation || ''),
      String(record.new_department || ''),
      nextBranchId,
      targetEmployeeId
    );
  }

  appendAuditLog({
    userId: actor.id,
    actorName: actor.name,
    actorRole: actor.hrmsRole,
    action: 'APPROVE_POSITION_CHANGE',
    module: 'promotions',
    recordId,
    newValue: { status: nextStatus, appliedImmediately: shouldApplyNow },
    ipAddress: getClientIp(req),
  });

  res.json({
    success: true,
    appliedImmediately: shouldApplyNow,
    record: db.prepare('SELECT * FROM employee_position_history WHERE id = ?').get(recordId),
  });
});

// ============================================================================
// 6. ATTENDANCE (PUNCH IN / PUNCH OUT / VALIDATIONS)
// ============================================================================

hrmsRouter.get('/attendance', requirePermission('attendance', 'view'), (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const actor = req.authUser!;
  let rows: unknown[];
  if (actor.roleId === 'employee') {
    rows = db.prepare('SELECT * FROM attendance_records WHERE employee_id = ? ORDER BY work_date DESC').all(actor.employeeId);
  } else if (actor.roleId === 'manager') {
    rows = db.prepare('SELECT * FROM attendance_records WHERE branch_id = ? ORDER BY work_date DESC').all(actor.branchId);
  } else {
    rows = db.prepare('SELECT * FROM attendance_records ORDER BY work_date DESC LIMIT 500').all();
  }
  res.json({ count: rows.length, attendance: rows });
});

hrmsRouter.post('/attendance/punch-in', requirePermission('attendance', 'create'), (req: AuthenticatedRequest, res: Response) => {
  const actor = req.authUser!;
  const employeeId = actor.roleId === 'employee' ? actor.employeeId : String(req.body?.employeeId || actor.employeeId);
  const workDate = String(req.body?.workDate || new Date().toISOString().slice(0, 10));
  const punchIn = String(req.body?.punchIn || new Date().toISOString());
  const mode = String(req.body?.mode || 'Office');
  const location = String(req.body?.location || '');

  const db = getDb();
  const emp = db.prepare('SELECT id, branch_id, status FROM employees WHERE id = ?').get(employeeId) as
    | { id: string; branch_id: string; status: string }
    | undefined;
  if (!emp) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }
  if (emp.status === 'Exited' || emp.status === 'Terminated') {
    res.status(400).json({ error: 'Exited employees cannot record attendance punches.' });
    return;
  }

  const existing = db
    .prepare('SELECT id, punch_in FROM attendance_records WHERE employee_id = ? AND work_date = ?')
    .get(emp.id, workDate) as { id: string; punch_in: string | null } | undefined;
  if (existing && existing.punch_in) {
    res.status(400).json({ error: 'Duplicate Punch-In blocked: employee already punched in for this date.' });
    return;
  }

  const id = `ATT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  db.prepare(`
    INSERT INTO attendance_records (id, employee_id, branch_id, work_date, punch_in, status, mode, location)
    VALUES (?, ?, ?, ?, ?, 'Present', ?, ?)
  `).run(id, emp.id, emp.branch_id, workDate, punchIn, mode, location);

  appendAuditLog({
    userId: actor.id,
    actorName: actor.name,
    actorRole: actor.hrmsRole,
    action: 'PUNCH_IN',
    module: 'attendance',
    recordId: id,
    newValue: { employeeId: emp.id, workDate, punchIn },
    ipAddress: getClientIp(req),
  });

  res.status(201).json({ success: true, record: db.prepare('SELECT * FROM attendance_records WHERE id = ?').get(id) });
});

hrmsRouter.post('/attendance/punch-out', requirePermission('attendance', 'create'), (req: AuthenticatedRequest, res: Response) => {
  const actor = req.authUser!;
  const employeeId = actor.roleId === 'employee' ? actor.employeeId : String(req.body?.employeeId || actor.employeeId);
  const workDate = String(req.body?.workDate || new Date().toISOString().slice(0, 10));
  const punchOut = String(req.body?.punchOut || new Date().toISOString());

  const db = getDb();
  const existing = db
    .prepare('SELECT * FROM attendance_records WHERE employee_id = ? AND work_date = ?')
    .get(employeeId, workDate) as { id: string; punch_in: string | null; punch_out: string | null } | undefined;

  if (!existing || !existing.punch_in) {
    res.status(400).json({ error: 'Cannot Punch Out without an active Punch-In record for this date.' });
    return;
  }
  if (existing.punch_out) {
    res.status(400).json({ error: 'Employee has already punched out for this date.' });
    return;
  }

  const inMs = new Date(existing.punch_in).getTime();
  const outMs = new Date(punchOut).getTime();
  const workingHours = Number.isFinite(inMs) && Number.isFinite(outMs) && outMs > inMs
    ? Number(((outMs - inMs) / (1000 * 60 * 60)).toFixed(2))
    : 8;
  const overtimeHours = Math.max(0, Number((workingHours - 8).toFixed(2)));
  const status = workingHours < 4.5 ? 'Half Day' : 'Present';

  db.prepare(`
    UPDATE attendance_records
    SET punch_out = ?, working_hours = ?, overtime_hours = ?, status = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(punchOut, workingHours, overtimeHours, status, existing.id);

  res.json({ success: true, record: db.prepare('SELECT * FROM attendance_records WHERE id = ?').get(existing.id) });
});

// ============================================================================
// 7. LEAVE MANAGEMENT (BALANCE, OVERLAP & SINGLE-DEDUCTION GUARANTEES)
// ============================================================================

hrmsRouter.get('/leaves', requirePermission('leave', 'view'), (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const actor = req.authUser!;
  let requests: unknown[];
  if (actor.roleId === 'employee') {
    requests = db.prepare('SELECT * FROM leave_requests WHERE employee_id = ? ORDER BY created_at DESC').all(actor.employeeId);
  } else if (actor.roleId === 'manager') {
    requests = db.prepare('SELECT * FROM leave_requests WHERE branch_id = ? ORDER BY created_at DESC').all(actor.branchId);
  } else {
    requests = db.prepare('SELECT * FROM leave_requests ORDER BY created_at DESC').all();
  }
  res.json({ count: requests.length, leaves: requests });
});

hrmsRouter.post('/leaves', requirePermission('leave', 'create'), (req: AuthenticatedRequest, res: Response) => {
  const actor = req.authUser!;
  const employeeId = actor.roleId === 'employee' ? actor.employeeId : String(req.body?.employeeId || actor.employeeId);
  const { leaveType, fromDate, toDate, isHalfDay, reason } = req.body || {};

  if (!leaveType || !fromDate || !toDate) {
    res.status(400).json({ error: 'leaveType, fromDate, and toDate are required.' });
    return;
  }
  if (String(fromDate) > String(toDate)) {
    res.status(400).json({ error: 'Invalid date range: fromDate cannot be after toDate.' });
    return;
  }

  const db = getDb();
  const emp = db.prepare('SELECT id, branch_id FROM employees WHERE id = ?').get(employeeId) as
    | { id: string; branch_id: string }
    | undefined;
  if (!emp) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }

  // Block overlapping pending or approved leaves
  const overlap = db
    .prepare(`
      SELECT id FROM leave_requests
      WHERE employee_id = ?
        AND status IN ('Pending', 'Approved')
        AND NOT (to_date < ? OR from_date > ?)
      LIMIT 1
    `)
    .get(emp.id, fromDate, toDate);
  if (overlap) {
    res.status(400).json({ error: 'Overlapping leave request exists for this date range.' });
    return;
  }

  let diffDays = 0.5;
  if (!isHalfDay) {
    const holidayRows = db
      .prepare('SELECT holiday_date FROM holidays WHERE branch_id IS NULL OR branch_id = ?')
      .all(emp.branch_id) as Array<{ holiday_date: string }>;
    const holidaySet = new Set(holidayRows.map((h) => h.holiday_date));
    let chargeable = 0;
    const cursor = new Date(`${String(fromDate)}T00:00:00Z`);
    const end = new Date(`${String(toDate)}T00:00:00Z`);
    while (cursor <= end) {
      const iso = cursor.toISOString().slice(0, 10);
      const dayOfWeek = cursor.getUTCDay(); // 0 = Sunday weekly off
      if (dayOfWeek !== 0 && !holidaySet.has(iso)) {
        chargeable += 1;
      }
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    if (chargeable === 0) {
      res.status(400).json({ error: 'Selected leave range falls exclusively on weekly offs / holidays.' });
      return;
    }
    diffDays = chargeable;
  }

  db.prepare('INSERT OR IGNORE INTO leave_balances (employee_id) VALUES (?)').run(emp.id);
  const bal = db.prepare('SELECT * FROM leave_balances WHERE employee_id = ?').get(emp.id) as {
    casual_total: number;
    casual_used: number;
    sick_total: number;
    sick_used: number;
    earned_total: number;
    earned_used: number;
  };

  const lowerType = String(leaveType).toLowerCase();
  if (!lowerType.includes('unpaid') && !lowerType.includes('lwp') && !lowerType.includes('wfh')) {
    const avail = lowerType.includes('casual')
      ? bal.casual_total - bal.casual_used
      : lowerType.includes('sick')
      ? bal.sick_total - bal.sick_used
      : bal.earned_total - bal.earned_used;
    if (diffDays > avail) {
      res.status(400).json({ error: `Insufficient ${leaveType} balance (${avail} days remaining).` });
      return;
    }
  }

  const id = `LV-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  db.prepare(`
    INSERT INTO leave_requests (id, employee_id, branch_id, leave_type, from_date, to_date, days, is_half_day, reason, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')
  `).run(id, emp.id, emp.branch_id, leaveType, fromDate, toDate, diffDays, isHalfDay ? 1 : 0, String(reason || ''));

  res.status(201).json({ success: true, leave: db.prepare('SELECT * FROM leave_requests WHERE id = ?').get(id) });
});

hrmsRouter.post('/leaves/:id/cancel', requirePermission('leave', 'view'), (req: AuthenticatedRequest, res: Response) => {
  const actor = req.authUser!;
  const db = getDb();
  const leave = db.prepare('SELECT * FROM leave_requests WHERE id = ?').get(req.params.id) as {
    id: string;
    employee_id: string;
    branch_id: string;
    leave_type: string;
    days: number;
    status: string;
    balance_deducted: number;
  } | undefined;
  if (!leave) {
    res.status(404).json({ error: 'Leave request not found.' });
    return;
  }
  if (actor.roleId === 'employee' && leave.employee_id !== actor.employeeId) {
    res.status(403).json({ error: 'Forbidden: cannot cancel another employee leave request.' });
    return;
  }
  if (leave.status === 'Cancelled' || leave.status === 'Rejected') {
    res.status(400).json({ error: `Leave request is already ${leave.status}.` });
    return;
  }

  // Restore deducted paid leave balance exactly once on cancellation
  if (leave.status === 'Approved' && leave.balance_deducted === 1) {
    const lowerType = leave.leave_type.toLowerCase();
    if (lowerType.includes('casual')) {
      db.prepare(`UPDATE leave_balances SET casual_used = MAX(0, casual_used - ?), updated_at = datetime('now') WHERE employee_id = ?`).run(
        leave.days,
        leave.employee_id
      );
    } else if (lowerType.includes('sick')) {
      db.prepare(`UPDATE leave_balances SET sick_used = MAX(0, sick_used - ?), updated_at = datetime('now') WHERE employee_id = ?`).run(
        leave.days,
        leave.employee_id
      );
    } else if (!lowerType.includes('unpaid') && !lowerType.includes('lwp') && !lowerType.includes('wfh')) {
      db.prepare(`UPDATE leave_balances SET earned_used = MAX(0, earned_used - ?), updated_at = datetime('now') WHERE employee_id = ?`).run(
        leave.days,
        leave.employee_id
      );
    }
  }

  db.prepare(`
    UPDATE leave_requests
    SET status = 'Cancelled', balance_deducted = 0, updated_at = datetime('now')
    WHERE id = ?
  `).run(leave.id);

  appendAuditLog({
    userId: actor.id,
    actorName: actor.name,
    actorRole: actor.hrmsRole,
    action: 'CANCEL_LEAVE',
    module: 'leave',
    recordId: leave.id,
    newValue: { status: 'Cancelled', balanceRestored: leave.balance_deducted === 1 },
    ipAddress: getClientIp(req),
  });

  res.json({
    success: true,
    leave: db.prepare('SELECT * FROM leave_requests WHERE id = ?').get(leave.id),
    balance: db.prepare('SELECT * FROM leave_balances WHERE employee_id = ?').get(leave.employee_id),
  });
});

hrmsRouter.post('/leaves/:id/decision', requirePermission('leave', 'approve'), (req: AuthenticatedRequest, res: Response) => {
  const actor = req.authUser!;
  const { decision, remarks } = req.body || {};
  if (decision !== 'Approved' && decision !== 'Rejected') {
    res.status(400).json({ error: "decision must be 'Approved' or 'Rejected'." });
    return;
  }

  const db = getDb();
  const leave = db.prepare('SELECT * FROM leave_requests WHERE id = ?').get(req.params.id) as {
    id: string;
    employee_id: string;
    branch_id: string;
    leave_type: string;
    days: number;
    status: string;
    balance_deducted: number;
  } | undefined;
  if (!leave) {
    res.status(404).json({ error: 'Leave request not found.' });
    return;
  }
  if (actor.roleId === 'manager' && leave.branch_id !== actor.branchId) {
    res.status(403).json({ error: 'Forbidden: cannot approve leave outside your branch.' });
    return;
  }
  if (leave.status !== 'Pending') {
    res.status(400).json({ error: `Leave request is already ${leave.status}.` });
    return;
  }

  // Deduct balance exactly once upon approval
  if (decision === 'Approved' && leave.balance_deducted === 0) {
    const lowerType = leave.leave_type.toLowerCase();
    if (lowerType.includes('casual')) {
      db.prepare('UPDATE leave_balances SET casual_used = casual_used + ?, updated_at = datetime(\'now\') WHERE employee_id = ?').run(
        leave.days,
        leave.employee_id
      );
    } else if (lowerType.includes('sick')) {
      db.prepare('UPDATE leave_balances SET sick_used = sick_used + ?, updated_at = datetime(\'now\') WHERE employee_id = ?').run(
        leave.days,
        leave.employee_id
      );
    } else if (!lowerType.includes('unpaid') && !lowerType.includes('lwp') && !lowerType.includes('wfh')) {
      db.prepare('UPDATE leave_balances SET earned_used = earned_used + ?, updated_at = datetime(\'now\') WHERE employee_id = ?').run(
        leave.days,
        leave.employee_id
      );
    }
  }

  db.prepare(`
    UPDATE leave_requests
    SET status = ?, balance_deducted = ?, reviewed_by = ?, reviewed_at = datetime('now'), remarks = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(decision, decision === 'Approved' ? 1 : 0, actor.name, String(remarks || ''), leave.id);

  appendAuditLog({
    userId: actor.id,
    actorName: actor.name,
    actorRole: actor.hrmsRole,
    action: decision === 'Approved' ? 'APPROVE_LEAVE' : 'REJECT_LEAVE',
    module: 'leave',
    recordId: leave.id,
    newValue: { status: decision, days: leave.days },
    ipAddress: getClientIp(req),
  });

  db.prepare(`
    INSERT INTO notifications (id, recipient_employee_id, category, title, message)
    VALUES (?, ?, 'leave', ?, ?)
  `).run(
    `NTF-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    leave.employee_id,
    `Leave ${decision}`,
    `Your ${leave.leave_type} request (${leave.days} day(s)) was ${decision.toLowerCase()} by ${actor.name}.`
  );

  res.json({
    success: true,
    leave: db.prepare('SELECT * FROM leave_requests WHERE id = ?').get(leave.id),
    balance: db.prepare('SELECT * FROM leave_balances WHERE employee_id = ?').get(leave.employee_id),
  });
});

// ============================================================================
// 8. GATE PASS WORKFLOW (HR & MANAGER SUBMIT; SUPER ADMIN ONLY APPROVAL/VERIFY)
// ============================================================================

hrmsRouter.get('/gate-passes', (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const actor = req.authUser!;
  let rows: unknown[];
  if (actor.roleId === 'employee') {
    rows = db.prepare('SELECT * FROM gate_passes WHERE employee_id = ? ORDER BY created_at DESC').all(actor.employeeId);
  } else if (actor.roleId === 'manager') {
    rows = db.prepare('SELECT * FROM gate_passes WHERE branch_id = ? ORDER BY created_at DESC').all(actor.branchId);
  } else {
    rows = db.prepare('SELECT * FROM gate_passes ORDER BY created_at DESC').all();
  }
  res.json({ count: rows.length, gatePasses: rows });
});

hrmsRouter.post('/gate-passes', requireRoles(['super_admin', 'hr_manager', 'manager']), (req: AuthenticatedRequest, res: Response) => {
  const actor = req.authUser!;
  const { employeeId, visitType, destination, purpose, plannedOutTime, expectedReturnTime } = req.body || {};

  if (!employeeId || !visitType || !destination || !purpose || !plannedOutTime || !expectedReturnTime) {
    res.status(400).json({ error: 'All gate pass fields are required.' });
    return;
  }
  if (!['Personal Visit', 'Customer Visit', 'Branch Visit'].includes(visitType)) {
    res.status(400).json({ error: 'Invalid visitType.' });
    return;
  }

  const db = getDb();
  const emp = db.prepare('SELECT id, branch_id FROM employees WHERE id = ?').get(employeeId) as
    | { id: string; branch_id: string }
    | undefined;
  if (!emp) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }
  if (actor.roleId === 'manager' && emp.branch_id !== actor.branchId) {
    res.status(403).json({ error: 'Managers can only create Gate Passes for employees in their own branch.' });
    return;
  }

  const id = `GP-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const passNumber = `ZKC-GP-${Date.now().toString().slice(-6)}`;

  db.prepare(`
    INSERT INTO gate_passes (
      id, pass_number, employee_id, branch_id, visit_type, destination, purpose,
      planned_out_time, expected_return_time, status, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending Super Admin Approval', ?)
  `).run(id, passNumber, emp.id, emp.branch_id, visitType, destination, purpose, plannedOutTime, expectedReturnTime, actor.name);

  appendAuditLog({
    userId: actor.id,
    actorName: actor.name,
    actorRole: actor.hrmsRole,
    action: 'SUBMIT_GATE_PASS',
    module: 'gatepass',
    recordId: id,
    newValue: { employeeId: emp.id, visitType, destination },
    ipAddress: getClientIp(req),
  });

  res.status(201).json({ success: true, gatePass: db.prepare('SELECT * FROM gate_passes WHERE id = ?').get(id) });
});

// STRICT: ONLY Super Administrator can Approve, Reject, or Verify Return
hrmsRouter.post('/gate-passes/:id/approve', requireRoles(['super_admin']), (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const gp = db.prepare('SELECT * FROM gate_passes WHERE id = ?').get(req.params.id) as { id: string; status: string } | undefined;
  if (!gp) {
    res.status(404).json({ error: 'Gate pass not found.' });
    return;
  }
  if (gp.status !== 'Pending Super Admin Approval') {
    res.status(400).json({ error: `Cannot approve gate pass in '${gp.status}' state.` });
    return;
  }
  db.prepare(`
    UPDATE gate_passes
    SET status = 'Approved', approved_by = ?, approved_at = datetime('now'), updated_at = datetime('now')
    WHERE id = ?
  `).run(req.authUser!.name, gp.id);

  appendAuditLog({
    userId: req.authUser!.id,
    actorName: req.authUser!.name,
    actorRole: req.authUser!.hrmsRole,
    action: 'APPROVE_GATE_PASS',
    module: 'gatepass',
    recordId: gp.id,
    ipAddress: getClientIp(req),
  });
  res.json({ success: true, gatePass: db.prepare('SELECT * FROM gate_passes WHERE id = ?').get(gp.id) });
});

hrmsRouter.post('/gate-passes/:id/reject', requireRoles(['super_admin']), (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const gp = db.prepare('SELECT * FROM gate_passes WHERE id = ?').get(req.params.id) as { id: string; status: string } | undefined;
  if (!gp) {
    res.status(404).json({ error: 'Gate pass not found.' });
    return;
  }
  db.prepare(`
    UPDATE gate_passes
    SET status = 'Rejected', approved_by = ?, approved_at = datetime('now'), rejection_reason = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(req.authUser!.name, String(req.body?.reason || 'Rejected by Super Administrator'), gp.id);
  res.json({ success: true, gatePass: db.prepare('SELECT * FROM gate_passes WHERE id = ?').get(gp.id) });
});

hrmsRouter.post('/gate-passes/:id/mark-out', (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const gp = db.prepare('SELECT * FROM gate_passes WHERE id = ?').get(req.params.id) as {
    id: string;
    employee_id: string;
    status: string;
  } | undefined;
  if (!gp) {
    res.status(404).json({ error: 'Gate pass not found.' });
    return;
  }
  if (req.authUser!.roleId === 'employee' && gp.employee_id !== req.authUser!.employeeId) {
    res.status(403).json({ error: 'Forbidden: cannot mark out another employee gate pass.' });
    return;
  }
  if (gp.status !== 'Approved') {
    res.status(400).json({ error: 'Gate pass must be Approved by Super Admin before marking Out.' });
    return;
  }
  const lat = typeof req.body?.gpsLat === 'number' && Number.isFinite(req.body.gpsLat) ? req.body.gpsLat : null;
  const lng = typeof req.body?.gpsLng === 'number' && Number.isFinite(req.body.gpsLng) ? req.body.gpsLng : null;

  db.prepare(`
    UPDATE gate_passes
    SET status = 'Out / Active', actual_out_time = datetime('now'), out_gps_lat = ?, out_gps_lng = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(lat, lng, gp.id);
  res.json({ success: true, gatePass: db.prepare('SELECT * FROM gate_passes WHERE id = ?').get(gp.id) });
});

hrmsRouter.post('/gate-passes/:id/confirm-return', (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const gp = db.prepare('SELECT * FROM gate_passes WHERE id = ?').get(req.params.id) as {
    id: string;
    employee_id: string;
    status: string;
  } | undefined;
  if (!gp) {
    res.status(404).json({ error: 'Gate pass not found.' });
    return;
  }
  if (req.authUser!.roleId === 'employee' && gp.employee_id !== req.authUser!.employeeId) {
    res.status(403).json({ error: 'Forbidden: cannot confirm return for another employee.' });
    return;
  }
  if (gp.status !== 'Out / Active') {
    res.status(400).json({ error: 'Gate pass must be Out / Active before confirming return.' });
    return;
  }
  const lat = typeof req.body?.gpsLat === 'number' && Number.isFinite(req.body.gpsLat) ? req.body.gpsLat : null;
  const lng = typeof req.body?.gpsLng === 'number' && Number.isFinite(req.body.gpsLng) ? req.body.gpsLng : null;

  db.prepare(`
    UPDATE gate_passes
    SET status = 'Pending Super Admin Verification', actual_return_time = datetime('now'), return_gps_lat = ?, return_gps_lng = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(lat, lng, gp.id);
  res.json({ success: true, gatePass: db.prepare('SELECT * FROM gate_passes WHERE id = ?').get(gp.id) });
});

hrmsRouter.post('/gate-passes/:id/verify-return', requireRoles(['super_admin']), (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const gp = db.prepare('SELECT * FROM gate_passes WHERE id = ?').get(req.params.id) as { id: string; status: string } | undefined;
  if (!gp) {
    res.status(404).json({ error: 'Gate pass not found.' });
    return;
  }
  if (gp.status !== 'Pending Super Admin Verification') {
    res.status(400).json({ error: 'Gate pass is not awaiting Super Admin return verification.' });
    return;
  }
  db.prepare(`
    UPDATE gate_passes
    SET status = 'Completed', verified_by = ?, verified_at = datetime('now'), updated_at = datetime('now')
    WHERE id = ?
  `).run(req.authUser!.name, gp.id);

  appendAuditLog({
    userId: req.authUser!.id,
    actorName: req.authUser!.name,
    actorRole: req.authUser!.hrmsRole,
    action: 'VERIFY_GATE_PASS_RETURN',
    module: 'gatepass',
    recordId: gp.id,
    ipAddress: getClientIp(req),
  });
  res.json({ success: true, gatePass: db.prepare('SELECT * FROM gate_passes WHERE id = ?').get(gp.id) });
});

// ============================================================================
// 8B. COMPANY SALARY POLICY, EMPLOYEE SALARY STRUCTURE & SAFE CORRECTION APIS
// ============================================================================

const MISSING_SALARY_STRUCTURE_MSG =
  'Salary structure is not configured. Please configure employee salary components in Employee 360 before approving payroll.';

function syncEmployeeCollectionSalary(
  db: ReturnType<typeof getDb>,
  employeeId: string,
  structure: {
    annualCtc: number;
    monthlyCtc: number;
    basicSalary: number;
    hra: number;
    conveyanceAllowance: number;
    medicalAllowance: number;
    specialAllowance: number;
    otherAllowances: number;
    grossSalary: number;
  },
  updatedBy: string
) {
  try {
    const row = db
      .prepare("SELECT payload_json FROM hrms_collections WHERE collection_key = 'employees'")
      .get() as { payload_json?: string } | undefined;
    if (!row?.payload_json) return;
    const list = JSON.parse(row.payload_json);
    if (!Array.isArray(list)) return;
    let changed = false;
    const nextList = list.map((item: Record<string, unknown>) => {
      if (String(item.id || '') !== employeeId) return item;
      changed = true;
      return {
        ...item,
        annualCtc: structure.annualCtc,
        monthlyCtc: structure.monthlyCtc,
        basicSalary: structure.basicSalary,
        hra: structure.hra,
        conveyanceAllowance: structure.conveyanceAllowance,
        medicalAllowance: structure.medicalAllowance,
        specialAllowance: structure.specialAllowance,
        otherAllowances: structure.otherAllowances,
        grossSalary: structure.grossSalary,
        salaryStructureConfigured: structure.basicSalary > 0 && structure.grossSalary > 0,
      };
    });
    if (changed) {
      db.prepare(
        `UPDATE hrms_collections SET payload_json = ?, updated_by = ?, updated_at = datetime('now') WHERE collection_key = 'employees'`
      ).run(JSON.stringify(nextList), updatedBy);
    }
  } catch {
    // Non-fatal collection sync fallback
  }
}

hrmsRouter.get('/salary-policy', (_req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  res.json({ policy: loadCompanySalaryPolicy(db) });
});

hrmsRouter.put(
  '/salary-policy',
  requireRoles(['super_admin', 'hr_manager', 'finance_manager']),
  (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const actor = req.authUser!;
    const body = req.body || {};
    const current = loadCompanySalaryPolicy(db);

    const basicMode = body.basicMode === 'fixed' ? 'fixed' : 'percentage_of_gross';
    const basicValue = Number(body.basicValue ?? current.basicValue);
    const hraMode =
      body.hraMode === 'fixed'
        ? 'fixed'
        : body.hraMode === 'percentage_of_gross'
        ? 'percentage_of_gross'
        : 'percentage_of_basic';
    const hraValue = Number(body.hraValue ?? current.hraValue);
    const conveyanceMode = body.conveyanceMode === 'percentage_of_gross' ? 'percentage_of_gross' : 'fixed';
    const conveyanceValue = Number(body.conveyanceValue ?? current.conveyanceValue);
    const medicalMode = body.medicalMode === 'percentage_of_gross' ? 'percentage_of_gross' : 'fixed';
    const medicalValue = Number(body.medicalValue ?? current.medicalValue);
    const otherAllowancesMode =
      body.otherAllowancesMode === 'percentage_of_gross' ? 'percentage_of_gross' : 'fixed';
    const otherAllowancesValue = Number(body.otherAllowancesValue ?? current.otherAllowancesValue);
    const specialAllowanceMode =
      body.specialAllowanceMode === 'fixed'
        ? 'fixed'
        : body.specialAllowanceMode === 'percentage_of_gross'
        ? 'percentage_of_gross'
        : 'balancing';
    const specialAllowanceValue = Number(body.specialAllowanceValue ?? current.specialAllowanceValue);
    const effectiveFrom = String(body.effectiveFrom || current.effectiveFrom || '2026-04-01').slice(0, 10);

    const values = [basicValue, hraValue, conveyanceValue, medicalValue, otherAllowancesValue, specialAllowanceValue];
    if (values.some((v) => !Number.isFinite(v) || v < 0)) {
      res.status(400).json({ error: 'All salary policy values must be non-negative numbers.' });
      return;
    }
    if (basicMode === 'percentage_of_gross' && (basicValue <= 0 || basicValue > 100)) {
      res.status(400).json({ error: 'Basic Salary percentage must be between 1% and 100%.' });
      return;
    }
    if (basicMode === 'fixed' && basicValue <= 0) {
      res.status(400).json({ error: 'Fixed Basic Salary must be greater than ₹0.' });
      return;
    }
    if ((hraMode === 'percentage_of_basic' || hraMode === 'percentage_of_gross') && hraValue > 100) {
      res.status(400).json({ error: 'HRA percentage cannot exceed 100%.' });
      return;
    }

    db.prepare(`
      INSERT INTO company_salary_policy (
        id, basic_mode, basic_value, hra_mode, hra_value,
        conveyance_mode, conveyance_value, medical_mode, medical_value,
        other_allowances_mode, other_allowances_value,
        special_allowance_mode, special_allowance_value, effective_from, updated_by, updated_at
      ) VALUES ('DEFAULT', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        basic_mode = excluded.basic_mode,
        basic_value = excluded.basic_value,
        hra_mode = excluded.hra_mode,
        hra_value = excluded.hra_value,
        conveyance_mode = excluded.conveyance_mode,
        conveyance_value = excluded.conveyance_value,
        medical_mode = excluded.medical_mode,
        medical_value = excluded.medical_value,
        other_allowances_mode = excluded.other_allowances_mode,
        other_allowances_value = excluded.other_allowances_value,
        special_allowance_mode = excluded.special_allowance_mode,
        special_allowance_value = excluded.special_allowance_value,
        effective_from = excluded.effective_from,
        updated_by = excluded.updated_by,
        updated_at = datetime('now')
    `).run(
      basicMode,
      basicValue,
      hraMode,
      hraValue,
      conveyanceMode,
      conveyanceValue,
      medicalMode,
      medicalValue,
      otherAllowancesMode,
      otherAllowancesValue,
      specialAllowanceMode,
      specialAllowanceValue,
      effectiveFrom,
      actor.name
    );

    const updated = loadCompanySalaryPolicy(db);
    appendAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.hrmsRole,
      action: 'UPDATE_COMPANY_SALARY_POLICY',
      module: 'payroll',
      recordId: 'DEFAULT',
      oldValue: current,
      newValue: updated,
      ipAddress: getClientIp(req),
    });

    res.json({ success: true, policy: updated });
  }
);

hrmsRouter.get('/employees/:id/salary-structure', (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const emp = db
    .prepare('SELECT * FROM employees WHERE id = ? OR employee_code = ?')
    .get(req.params.id, req.params.id) as Record<string, unknown> | undefined;
  if (!emp) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }
  if (!canAccessEmployeeRecord(req.authUser!, { id: String(emp.id), branch_id: String(emp.branch_id) })) {
    res.status(403).json({ error: 'Forbidden: you do not have access to this salary structure.' });
    return;
  }

  const basicSalary = Number(emp.basic_salary || 0);
  const hra = Number(emp.hra || 0);
  const conveyanceAllowance = Number(emp.conveyance_allowance || 0);
  const medicalAllowance = Number(emp.medical_allowance || 0);
  const specialAllowance = Number(emp.special_allowance || 0);
  const otherAllowances = Number(emp.other_allowances || 0);
  const computedGross = basicSalary + hra + conveyanceAllowance + medicalAllowance + specialAllowance + otherAllowances;
  const isMisallocated = basicSalary <= 0 && (medicalAllowance > 0 || conveyanceAllowance > 0 || specialAllowance > 0 || otherAllowances > 0);
  const configured = basicSalary > 0 && computedGross > 0 && !isMisallocated;

  const revisions = db
    .prepare('SELECT * FROM salary_revisions WHERE employee_id = ? ORDER BY effective_from DESC, created_at DESC')
    .all(String(emp.id));

  res.json({
    employeeId: String(emp.id),
    employeeCode: String(emp.employee_code),
    fullName: String(emp.full_name),
    configured,
    isMisallocated,
    warning: configured ? null : MISSING_SALARY_STRUCTURE_MSG,
    structure: {
      annualCtc: Number(emp.annual_ctc || computedGross * 12),
      monthlyCtc: Number(emp.monthly_ctc || computedGross),
      monthlyGross: computedGross,
      basicSalary,
      hra,
      conveyanceAllowance,
      medicalAllowance,
      specialAllowance,
      otherAllowances,
      grossSalary: computedGross,
      designation: String(emp.designation || ''),
    },
    policy: loadCompanySalaryPolicy(db),
    revisions,
  });
});

hrmsRouter.put(
  '/employees/:id/salary-structure',
  requireRoles(['super_admin', 'hr_manager', 'finance_manager']),
  (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const actor = req.authUser!;
    const emp = db
      .prepare('SELECT * FROM employees WHERE id = ? OR employee_code = ?')
      .get(req.params.id, req.params.id) as Record<string, unknown> | undefined;
    if (!emp) {
      res.status(404).json({ error: 'Employee not found.' });
      return;
    }

    const body = req.body || {};
    const policy = loadCompanySalaryPolicy(db);
    let basicSalary: number;
    let hra: number;
    let conveyanceAllowance: number;
    let medicalAllowance: number;
    let specialAllowance: number;
    let otherAllowances: number;
    let annualCtc: number;
    let monthlyCtc: number;

    if (body.autoCalculateFromMonthlyGross || body.autoCalculateFromAnnualCtc) {
      const targetGross = body.autoCalculateFromMonthlyGross
        ? Math.round(Number(body.monthlyGross ?? body.grossSalary ?? 0))
        : Math.round(Number(body.annualCtc ?? 0) / 12);
      if (!Number.isFinite(targetGross) || targetGross <= 0) {
        res.status(400).json({ error: 'Monthly Gross Salary or Annual CTC must be greater than ₹0.' });
        return;
      }
      const computed = computeSalaryStructureFromPolicy(targetGross, policy);
      basicSalary = computed.basicSalary;
      hra = computed.hra;
      conveyanceAllowance = computed.conveyanceAllowance;
      medicalAllowance = computed.medicalAllowance;
      specialAllowance = computed.specialAllowance;
      otherAllowances = computed.otherComponents;
      monthlyCtc = computed.grossSalary;
      annualCtc = body.annualCtc && Number(body.annualCtc) > 0 ? Math.round(Number(body.annualCtc)) : computed.grossSalary * 12;
    } else {
      basicSalary = Math.round(Number(body.basicSalary ?? 0));
      hra = Math.round(Number(body.hra ?? 0));
      conveyanceAllowance = Math.round(Number(body.conveyanceAllowance ?? 0));
      medicalAllowance = Math.round(Number(body.medicalAllowance ?? 0));
      specialAllowance = Math.round(Number(body.specialAllowance ?? 0));
      otherAllowances = Math.round(Number(body.otherAllowances ?? body.otherComponents ?? 0));
      const computedGross = basicSalary + hra + conveyanceAllowance + medicalAllowance + specialAllowance + otherAllowances;
      monthlyCtc = body.monthlyCtc && Number(body.monthlyCtc) > 0 ? Math.round(Number(body.monthlyCtc)) : computedGross;
      annualCtc = body.annualCtc && Number(body.annualCtc) > 0 ? Math.round(Number(body.annualCtc)) : computedGross * 12;
    }

    const nums = [basicSalary, hra, conveyanceAllowance, medicalAllowance, specialAllowance, otherAllowances];
    if (nums.some((n) => !Number.isFinite(n) || n < 0)) {
      res.status(400).json({ error: 'All salary components must be valid non-negative numbers.' });
      return;
    }

    const computedGross = basicSalary + hra + conveyanceAllowance + medicalAllowance + specialAllowance + otherAllowances;
    if (basicSalary <= 0 || computedGross <= 0) {
      res.status(400).json({
        error:
          'Basic Salary must be greater than ₹0. Do not assign the entire gross salary to Medical or a single allowance.',
      });
      return;
    }

    const declaredGross = body.monthlyGross ?? body.grossSalary;
    if (
      declaredGross !== undefined &&
      Number.isFinite(Number(declaredGross)) &&
      Number(declaredGross) > 0 &&
      Math.abs(Math.round(Number(declaredGross)) - computedGross) > 1
    ) {
      res.status(400).json({
        error: `Gross Salary (₹${Math.round(Number(declaredGross)).toLocaleString('en-IN')}) must equal Basic + HRA + Conveyance + Medical + Special + Other Allowances (₹${computedGross.toLocaleString('en-IN')}).`,
      });
      return;
    }

    const previousStructure = {
      annualCtc: Number(emp.annual_ctc || 0),
      monthlyCtc: Number(emp.monthly_ctc || 0),
      basicSalary: Number(emp.basic_salary || 0),
      hra: Number(emp.hra || 0),
      conveyanceAllowance: Number(emp.conveyance_allowance || 0),
      medicalAllowance: Number(emp.medical_allowance || 0),
      specialAllowance: Number(emp.special_allowance || 0),
      otherComponents: Number(emp.other_allowances || 0),
      grossSalary: Number(emp.monthly_gross || 0),
      designation: String(emp.designation || ''),
    };

    const newStructure = {
      annualCtc,
      monthlyCtc,
      basicSalary,
      hra,
      conveyanceAllowance,
      medicalAllowance,
      specialAllowance,
      otherComponents: otherAllowances,
      grossSalary: computedGross,
      designation: String(body.designation || emp.designation || ''),
    };

    let payloadObj: Record<string, unknown> = {};
    try {
      payloadObj = emp.payload_json ? JSON.parse(String(emp.payload_json)) : {};
    } catch {
      payloadObj = {};
    }
    payloadObj = {
      ...payloadObj,
      annualCtc,
      monthlyCtc,
      basicSalary,
      hra,
      conveyanceAllowance,
      medicalAllowance,
      specialAllowance,
      otherAllowances,
      grossSalary: computedGross,
      salaryStructureConfigured: true,
    };

    const effectiveFrom = String(body.effectiveFrom || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const revisionType = String(body.revisionType || 'Salary Revision');
    const reason = String(body.reason || 'Salary structure configured in Employee 360');
    const remarks = String(body.remarks || 'Historical approved/locked payroll records remain unchanged.');
    const revisionId = `SREV-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    db.prepare(`
      UPDATE employees SET
        annual_ctc = ?,
        monthly_ctc = ?,
        monthly_gross = ?,
        basic_salary = ?,
        hra = ?,
        conveyance_allowance = ?,
        medical_allowance = ?,
        special_allowance = ?,
        other_allowances = ?,
        salary_structure_configured = 1,
        designation = ?,
        payload_json = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(
      annualCtc,
      monthlyCtc,
      computedGross,
      basicSalary,
      hra,
      conveyanceAllowance,
      medicalAllowance,
      specialAllowance,
      otherAllowances,
      newStructure.designation,
      JSON.stringify(payloadObj),
      String(emp.id)
    );

    db.prepare(`
      INSERT INTO salary_revisions (
        id, employee_id, revision_type, effective_from, status,
        previous_ctc, new_ctc, previous_monthly_gross, new_monthly_gross,
        previous_structure_json, new_structure_json, reason, remarks,
        created_by, approved_by, approval_date
      ) VALUES (?, ?, ?, ?, 'Effective', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      revisionId,
      String(emp.id),
      revisionType,
      effectiveFrom,
      previousStructure.annualCtc,
      annualCtc,
      previousStructure.grossSalary,
      computedGross,
      JSON.stringify(previousStructure),
      JSON.stringify(newStructure),
      reason,
      remarks,
      actor.name,
      actor.name,
      new Date().toISOString().slice(0, 10)
    );

    syncEmployeeCollectionSalary(
      db,
      String(emp.id),
      {
        annualCtc,
        monthlyCtc,
        basicSalary,
        hra,
        conveyanceAllowance,
        medicalAllowance,
        specialAllowance,
        otherAllowances,
        grossSalary: computedGross,
      },
      actor.name
    );

    appendAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.hrmsRole,
      action: 'UPDATE_EMPLOYEE_SALARY_STRUCTURE',
      module: 'payroll',
      recordId: String(emp.id),
      oldValue: previousStructure,
      newValue: { ...newStructure, effectiveFrom, revisionId },
      ipAddress: getClientIp(req),
    });

    res.json({
      success: true,
      employeeId: String(emp.id),
      revisionId,
      structure: { ...newStructure, otherAllowances, monthlyGross: computedGross },
      employee: db.prepare('SELECT * FROM employees WHERE id = ?').get(String(emp.id)),
    });
  }
);

hrmsRouter.get(
  '/salary-structures/audit-issues',
  requireRoles(['super_admin', 'hr_manager', 'finance_manager']),
  (_req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const policy = loadCompanySalaryPolicy(db);
    const emps = db
      .prepare(
        `SELECT id, employee_code, full_name, department, designation, branch_id, status,
                annual_ctc, monthly_ctc, monthly_gross, basic_salary, hra,
                conveyance_allowance, medical_allowance, special_allowance, other_allowances,
                salary_structure_configured
         FROM employees
         WHERE status NOT IN ('Terminated', 'Resigned', 'Inactive')
         ORDER BY employee_code ASC`
      )
      .all() as Array<Record<string, unknown>>;

    const approvedCounts = db
      .prepare(
        `SELECT employee_id, COUNT(*) as cnt
         FROM payroll_records
         WHERE status IN ('Approved', 'Locked', 'Ready to Pay', 'Paid')
         GROUP BY employee_id`
      )
      .all() as Array<{ employee_id: string; cnt: number }>;
    const approvedMap = new Map(approvedCounts.map((r) => [r.employee_id, Number(r.cnt)]));

    const issues: Array<Record<string, unknown>> = [];
    for (const emp of emps) {
      const basic = Number(emp.basic_salary || 0);
      const hra = Number(emp.hra || 0);
      const conv = Number(emp.conveyance_allowance || 0);
      const med = Number(emp.medical_allowance || 0);
      const spec = Number(emp.special_allowance || 0);
      const other = Number(emp.other_allowances || 0);
      const computedGross = basic + hra + conv + med + spec + other;
      const storedGross = Number(emp.monthly_gross || 0);
      const monthlyCtc = Number(emp.monthly_ctc || Math.round(Number(emp.annual_ctc || 0) / 12));

      let issueType: string | null = null;
      let issueSummary = '';
      if (basic <= 0 && med > 0) {
        issueType = 'MISALLOCATED_MEDICAL';
        issueSummary = `Basic Salary is ₹0 while Medical Allowance is ₹${med.toLocaleString('en-IN')}.`;
      } else if (basic <= 0 && computedGross > 0) {
        issueType = 'ZERO_BASIC';
        issueSummary = `Basic Salary is ₹0 despite monthly earnings of ₹${computedGross.toLocaleString('en-IN')}.`;
      } else if (basic <= 0 || computedGross <= 0 || Number(emp.salary_structure_configured || 0) === 0) {
        issueType = 'UNCONFIGURED';
        issueSummary = 'Salary structure components are not configured in Employee 360.';
      } else if (storedGross > 0 && Math.abs(storedGross - computedGross) > 1) {
        issueType = 'SUM_MISMATCH';
        issueSummary = `Stored Monthly Gross (₹${storedGross.toLocaleString('en-IN')}) does not match component total (₹${computedGross.toLocaleString('en-IN')}).`;
      }

      if (!issueType) continue;

      const basisGross = monthlyCtc > 0 ? monthlyCtc : storedGross > 0 ? storedGross : computedGross > 0 ? computedGross : 30000;
      const suggested = computeSalaryStructureFromPolicy(basisGross, policy);

      issues.push({
        employeeId: String(emp.id),
        employeeCode: String(emp.employee_code),
        employeeName: String(emp.full_name),
        department: String(emp.department || ''),
        designation: String(emp.designation || ''),
        branchId: String(emp.branch_id || ''),
        issueType,
        issueSummary,
        approvedPayrollCount: approvedMap.get(String(emp.id)) || 0,
        currentStructure: {
          annualCtc: Number(emp.annual_ctc || 0),
          monthlyCtc,
          basicSalary: basic,
          hra,
          conveyanceAllowance: conv,
          medicalAllowance: med,
          specialAllowance: spec,
          otherComponents: other,
          grossSalary: computedGross,
          designation: String(emp.designation || ''),
        },
        suggestedStructure: {
          ...suggested,
          designation: String(emp.designation || ''),
        },
      });
    }

    res.json({ count: issues.length, policy, issues });
  }
);

hrmsRouter.post(
  '/salary-structures/safe-correct',
  requireRoles(['super_admin', 'hr_manager', 'finance_manager']),
  (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const actor = req.authUser!;
    const corrections = Array.isArray(req.body?.corrections) ? req.body.corrections : [];
    if (corrections.length === 0) {
      res.status(400).json({ error: 'Provide at least one reviewed employee salary correction.' });
      return;
    }

    const results: Array<Record<string, unknown>> = [];
    for (const item of corrections) {
      const employeeId = String(item.employeeId || '').trim();
      const emp = db.prepare('SELECT * FROM employees WHERE id = ?').get(employeeId) as
        | Record<string, unknown>
        | undefined;
      if (!emp) {
        res.status(404).json({ error: `Employee '${employeeId}' not found.` });
        return;
      }

      const basicSalary = Math.round(Number(item.basicSalary ?? 0));
      const hra = Math.round(Number(item.hra ?? 0));
      const conveyanceAllowance = Math.round(Number(item.conveyanceAllowance ?? 0));
      const medicalAllowance = Math.round(Number(item.medicalAllowance ?? 0));
      const specialAllowance = Math.round(Number(item.specialAllowance ?? 0));
      const otherAllowances = Math.round(Number(item.otherAllowances ?? item.otherComponents ?? 0));
      const nums = [basicSalary, hra, conveyanceAllowance, medicalAllowance, specialAllowance, otherAllowances];
      if (nums.some((n) => !Number.isFinite(n) || n < 0) || basicSalary <= 0) {
        res.status(400).json({
          error: `Invalid correction for ${employeeId}: Basic Salary must be > ₹0 and all components non-negative.`,
        });
        return;
      }

      const grossSalary = basicSalary + hra + conveyanceAllowance + medicalAllowance + specialAllowance + otherAllowances;
      const annualCtc = item.annualCtc && Number(item.annualCtc) > 0 ? Math.round(Number(item.annualCtc)) : grossSalary * 12;
      const monthlyCtc = item.monthlyCtc && Number(item.monthlyCtc) > 0 ? Math.round(Number(item.monthlyCtc)) : grossSalary;
      const effectiveFrom = String(item.effectiveFrom || new Date().toISOString().slice(0, 10)).slice(0, 10);
      const reason = String(item.reason || 'HR-approved safe salary structure correction (historical approved payroll preserved)');

      const previousStructure = {
        annualCtc: Number(emp.annual_ctc || 0),
        monthlyCtc: Number(emp.monthly_ctc || 0),
        basicSalary: Number(emp.basic_salary || 0),
        hra: Number(emp.hra || 0),
        conveyanceAllowance: Number(emp.conveyance_allowance || 0),
        medicalAllowance: Number(emp.medical_allowance || 0),
        specialAllowance: Number(emp.special_allowance || 0),
        otherComponents: Number(emp.other_allowances || 0),
        grossSalary: Number(emp.monthly_gross || 0),
        designation: String(emp.designation || ''),
      };

      const newStructure = {
        annualCtc,
        monthlyCtc,
        basicSalary,
        hra,
        conveyanceAllowance,
        medicalAllowance,
        specialAllowance,
        otherComponents: otherAllowances,
        grossSalary,
        designation: String(emp.designation || ''),
      };

      let payloadObj: Record<string, unknown> = {};
      try {
        payloadObj = emp.payload_json ? JSON.parse(String(emp.payload_json)) : {};
      } catch {
        payloadObj = {};
      }
      payloadObj = {
        ...payloadObj,
        annualCtc,
        monthlyCtc,
        basicSalary,
        hra,
        conveyanceAllowance,
        medicalAllowance,
        specialAllowance,
        otherAllowances,
        grossSalary,
        salaryStructureConfigured: true,
      };

      // Update employee master ONLY — approved/locked payroll_records are NEVER modified
      db.prepare(`
        UPDATE employees SET
          annual_ctc = ?, monthly_ctc = ?, monthly_gross = ?,
          basic_salary = ?, hra = ?, conveyance_allowance = ?,
          medical_allowance = ?, special_allowance = ?, other_allowances = ?,
          salary_structure_configured = 1, payload_json = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(
        annualCtc,
        monthlyCtc,
        grossSalary,
        basicSalary,
        hra,
        conveyanceAllowance,
        medicalAllowance,
        specialAllowance,
        otherAllowances,
        JSON.stringify(payloadObj),
        employeeId
      );

      const revisionId = `SCOR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      db.prepare(`
        INSERT INTO salary_revisions (
          id, employee_id, revision_type, effective_from, status,
          previous_ctc, new_ctc, previous_monthly_gross, new_monthly_gross,
          previous_structure_json, new_structure_json, reason, remarks,
          created_by, approved_by, approval_date
        ) VALUES (?, ?, 'Salary Correction', ?, 'Effective', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        revisionId,
        employeeId,
        effectiveFrom,
        previousStructure.annualCtc,
        annualCtc,
        previousStructure.grossSalary,
        grossSalary,
        JSON.stringify(previousStructure),
        JSON.stringify(newStructure),
        reason,
        'Safe correction reviewed and approved by HR/Admin; approved and locked payroll records untouched.',
        actor.name,
        actor.name,
        new Date().toISOString().slice(0, 10)
      );

      syncEmployeeCollectionSalary(
        db,
        employeeId,
        {
          annualCtc,
          monthlyCtc,
          basicSalary,
          hra,
          conveyanceAllowance,
          medicalAllowance,
          specialAllowance,
          otherAllowances,
          grossSalary,
        },
        actor.name
      );

      appendAuditLog({
        userId: actor.id,
        actorName: actor.name,
        actorRole: actor.hrmsRole,
        action: 'SAFE_CORRECT_SALARY_STRUCTURE',
        module: 'payroll',
        recordId: employeeId,
        oldValue: previousStructure,
        newValue: { ...newStructure, revisionId, effectiveFrom },
        ipAddress: getClientIp(req),
      });

      results.push({ employeeId, revisionId, grossSalary, basicSalary, hra });
    }

    res.json({
      success: true,
      correctedCount: results.length,
      results,
      note: 'Approved and locked historical payroll records were strictly preserved unchanged.',
    });
  }
);

// ============================================================================
// 9. PAYROLL, COMPANY BANK ACCOUNTS & SALARY PAYMENTS
// ============================================================================

hrmsRouter.get('/bank-accounts', requireRoles(['super_admin', 'finance_manager']), (_req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  res.json({ accounts: db.prepare('SELECT * FROM company_bank_accounts ORDER BY created_at DESC').all() });
});

hrmsRouter.post('/payroll/records', requireRoles(['super_admin', 'finance_manager']), (req: AuthenticatedRequest, res: Response) => {
  const actor = req.authUser!;
  const body = req.body || {};
  const { employeeId, monthYear } = body;

  if (!employeeId || !monthYear) {
    res.status(400).json({ error: 'employeeId and monthYear are required.' });
    return;
  }
  const db = getDb();
  const emp = db
    .prepare(
      `SELECT id, branch_id, annual_ctc, monthly_ctc, monthly_gross, basic_salary, hra,
              conveyance_allowance, medical_allowance, special_allowance, other_allowances,
              salary_structure_configured
       FROM employees WHERE id = ?`
    )
    .get(employeeId) as Record<string, unknown> | undefined;
  if (!emp) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }

  const existingPr = db
    .prepare('SELECT id, status FROM payroll_records WHERE employee_id = ? AND month_year = ?')
    .get(String(emp.id), monthYear) as { id: string; status: string } | undefined;

  if (existingPr && ['Locked', 'Ready to Pay', 'Paid'].includes(existingPr.status)) {
    res.status(400).json({
      error: `Cannot overwrite payroll record in '${existingPr.status}' state. Super Administrator must unlock it first.`,
    });
    return;
  }

  const hasExplicitEarnings =
    body.basicSalary !== undefined ||
    body.basic !== undefined ||
    body.hra !== undefined ||
    body.conveyanceAllowance !== undefined ||
    body.conveyance !== undefined ||
    body.medicalAllowance !== undefined ||
    body.specialAllowance !== undefined ||
    body.otherEarnings !== undefined;

  let basic = 0;
  let hra = 0;
  let conveyance = 0;
  let medical = 0;
  let special = 0;
  let otherEarnings = 0;

  if (hasExplicitEarnings) {
    basic = Math.round(Number(body.basicSalary ?? body.basic ?? 0));
    hra = Math.round(Number(body.hra ?? 0));
    conveyance = Math.round(Number(body.conveyanceAllowance ?? body.conveyance ?? 0));
    medical = Math.round(Number(body.medicalAllowance ?? 0));
    special = Math.round(Number(body.specialAllowance ?? 0));
    otherEarnings = Math.round(Number(body.otherEarnings ?? body.otherAllowances ?? 0));
    if ([basic, hra, conveyance, medical, special, otherEarnings].some((n) => !Number.isFinite(n) || n < 0)) {
      res.status(400).json({ error: 'Payroll earning components must be non-negative numbers.' });
      return;
    }
  } else if (Number(emp.salary_structure_configured || 0) === 1 && Number(emp.basic_salary || 0) > 0) {
    const empGross = Number(emp.monthly_gross || 0);
    const requestedGross = Number(body.grossSalary || empGross);
    const ratio = empGross > 0 && requestedGross > 0 ? requestedGross / empGross : 1;
    basic = Math.round(Number(emp.basic_salary || 0) * ratio);
    hra = Math.round(Number(emp.hra || 0) * ratio);
    conveyance = Math.round(Number(emp.conveyance_allowance || 0) * ratio);
    medical = Math.round(Number(emp.medical_allowance || 0) * ratio);
    otherEarnings = Math.round(Number(emp.other_allowances || 0) * ratio);
    const partial = basic + hra + conveyance + medical + otherEarnings;
    special = Math.max(0, Math.round(requestedGross - partial));
  }

  const sumEarnings = basic + hra + conveyance + medical + special + otherEarnings;
  const grossSalary =
    body.grossSalary !== undefined && !hasExplicitEarnings
      ? Math.round(Number(body.grossSalary || 0))
      : sumEarnings;

  if (
    hasExplicitEarnings &&
    body.grossSalary !== undefined &&
    Number(body.grossSalary) > 0 &&
    Math.abs(Math.round(Number(body.grossSalary)) - sumEarnings) > 1
  ) {
    res.status(400).json({
      error: `Gross Salary (₹${Math.round(Number(body.grossSalary)).toLocaleString('en-IN')}) must equal the sum of earning components (₹${sumEarnings.toLocaleString('en-IN')}).`,
    });
    return;
  }

  const pfEmployee = Math.max(0, Math.round(Number(body.pfEmployee || 0)));
  const pfEmployer = Math.max(0, Math.round(Number(body.pfEmployer || 0)));
  const esiEmployee = Math.max(0, Math.round(Number(body.esiEmployee || 0)));
  const esiEmployer = Math.max(0, Math.round(Number(body.esiEmployer || 0)));
  const pt = Math.max(0, Math.round(Number(body.pt ?? body.profTax ?? 0)));
  const tds = Math.max(0, Math.round(Number(body.tds || 0)));
  const loanRecovery = Math.max(0, Math.round(Number(body.loanRecovery ?? body.loanDeduction ?? 0)));
  const otherDeductions = Math.max(0, Math.round(Number(body.otherDeductions || 0)));

  const itemizedDeductions = pfEmployee + esiEmployee + pt + tds + loanRecovery + otherDeductions;
  const totalDeductions =
    body.totalDeductions !== undefined && Number(body.totalDeductions) >= itemizedDeductions
      ? Math.round(Number(body.totalDeductions))
      : itemizedDeductions;

  const computedNet = Math.max(0, grossSalary - totalDeductions);
  if (
    body.netSalary !== undefined &&
    Number.isFinite(Number(body.netSalary)) &&
    Math.abs(Math.round(Number(body.netSalary)) - computedNet) > 1
  ) {
    res.status(400).json({
      error: `Net Salary (₹${Math.round(Number(body.netSalary)).toLocaleString('en-IN')}) must equal Gross Salary minus Total Employee Deductions (₹${computedNet.toLocaleString('en-IN')}).`,
    });
    return;
  }
  const netSalary = computedNet;

  const initialStatus =
    typeof body.status === 'string' && ['Prepared', 'Reviewed', 'Approved'].includes(body.status)
      ? body.status
      : 'Prepared';

  if (
    initialStatus === 'Approved' &&
    (basic <= 0 || grossSalary <= 0 || Number(emp.salary_structure_configured || 0) !== 1)
  ) {
    res.status(400).json({ error: MISSING_SALARY_STRUCTURE_MSG });
    return;
  }

  const id = `PR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  const payloadJson = JSON.stringify({
    basic,
    hra,
    conveyance,
    medicalAllowance: medical,
    specialAllowance: special,
    otherEarnings,
    grossSalary,
    pfEmployee,
    pfEmployer,
    esiEmployee,
    esiEmployer,
    pt,
    tds,
    loanRecovery,
    otherDeductions,
    totalDeductions,
    netSalary,
  });

  db.prepare(`
    INSERT INTO payroll_records (
      id, employee_id, branch_id, month_year,
      basic_salary, hra, conveyance_allowance, medical_allowance, special_allowance, other_earnings,
      gross_salary, total_deductions, net_salary,
      pf_employee, pf_employer, esi_employee, esi_employer, pt, tds, loan_recovery, other_deductions,
      status, payload_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(employee_id, month_year) DO UPDATE SET
      basic_salary = excluded.basic_salary,
      hra = excluded.hra,
      conveyance_allowance = excluded.conveyance_allowance,
      medical_allowance = excluded.medical_allowance,
      special_allowance = excluded.special_allowance,
      other_earnings = excluded.other_earnings,
      gross_salary = excluded.gross_salary,
      total_deductions = excluded.total_deductions,
      net_salary = excluded.net_salary,
      pf_employee = excluded.pf_employee,
      pf_employer = excluded.pf_employer,
      esi_employee = excluded.esi_employee,
      esi_employer = excluded.esi_employer,
      pt = excluded.pt,
      tds = excluded.tds,
      loan_recovery = excluded.loan_recovery,
      other_deductions = excluded.other_deductions,
      status = excluded.status,
      payload_json = excluded.payload_json,
      updated_at = datetime('now')
  `).run(
    id,
    String(emp.id),
    String(emp.branch_id),
    monthYear,
    basic,
    hra,
    conveyance,
    medical,
    special,
    otherEarnings,
    grossSalary,
    totalDeductions,
    netSalary,
    pfEmployee,
    pfEmployer,
    esiEmployee,
    esiEmployer,
    pt,
    tds,
    loanRecovery,
    otherDeductions,
    initialStatus,
    payloadJson
  );

  const saved = db
    .prepare('SELECT * FROM payroll_records WHERE employee_id = ? AND month_year = ?')
    .get(String(emp.id), monthYear);

  appendAuditLog({
    userId: actor.id,
    actorName: actor.name,
    actorRole: actor.hrmsRole,
    action: 'UPSERT_PAYROLL_RECORD',
    module: 'payroll',
    recordId: String((saved as { id: string }).id),
    newValue: { employeeId: emp.id, monthYear, basic, hra, grossSalary, totalDeductions, netSalary, status: initialStatus },
    ipAddress: getClientIp(req),
  });

  res.status(201).json({ success: true, payrollRecord: saved });
});

hrmsRouter.post('/payroll/records/:id/transition', requireRoles(['super_admin', 'finance_manager']), (req: AuthenticatedRequest, res: Response) => {
  const actor = req.authUser!;
  const targetStatus = String(req.body?.status || '').trim();
  const validStates = ['Prepared', 'Reviewed', 'Approved', 'Locked', 'Ready to Pay'];
  if (!validStates.includes(targetStatus)) {
    res.status(400).json({ error: `Invalid payroll status. Allowed: ${validStates.join(', ')}.` });
    return;
  }

  const db = getDb();
  const pr = db.prepare('SELECT * FROM payroll_records WHERE id = ?').get(req.params.id) as {
    id: string;
    employee_id: string;
    month_year: string;
    basic_salary: number;
    gross_salary: number;
    status: string;
  } | undefined;
  if (!pr) {
    res.status(404).json({ error: 'Payroll record not found.' });
    return;
  }

  // Unlocking a Locked/Ready-to-Pay record back to Prepared/Reviewed requires Super Administrator
  if (
    (pr.status === 'Locked' || pr.status === 'Ready to Pay') &&
    (targetStatus === 'Prepared' || targetStatus === 'Reviewed') &&
    actor.roleId !== 'super_admin'
  ) {
    res.status(403).json({ error: 'Forbidden: only Super Administrator can unlock a locked payroll record.' });
    return;
  }

  // Block payroll approval/lock/ready-to-pay if salary structure is unconfigured or Basic Salary is ₹0
  if (['Approved', 'Locked', 'Ready to Pay'].includes(targetStatus)) {
    const empRow = db
      .prepare('SELECT basic_salary, monthly_gross, salary_structure_configured FROM employees WHERE id = ?')
      .get(pr.employee_id) as
      | { basic_salary: number; monthly_gross: number; salary_structure_configured: number }
      | undefined;

    const recordInvalid = Number(pr.basic_salary || 0) <= 0 || Number(pr.gross_salary || 0) <= 0;
    const empInvalid =
      !empRow ||
      Number(empRow.basic_salary || 0) <= 0 ||
      Number(empRow.monthly_gross || 0) <= 0 ||
      Number(empRow.salary_structure_configured || 0) !== 1;

    if (recordInvalid || empInvalid) {
      res.status(400).json({ error: MISSING_SALARY_STRUCTURE_MSG });
      return;
    }
  }

  db.prepare(`UPDATE payroll_records SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(
    targetStatus,
    pr.id
  );

  appendAuditLog({
    userId: actor.id,
    actorName: actor.name,
    actorRole: actor.hrmsRole,
    action: 'TRANSITION_PAYROLL_STATUS',
    module: 'payroll',
    recordId: pr.id,
    oldValue: { status: pr.status },
    newValue: { status: targetStatus },
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, payrollRecord: db.prepare('SELECT * FROM payroll_records WHERE id = ?').get(pr.id) });
});

hrmsRouter.get('/payroll/records', requirePermission('payroll', 'view'), (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const actor = req.authUser!;
  if (actor.roleId === 'employee') {
    const rows = db.prepare('SELECT * FROM payroll_records WHERE employee_id = ? ORDER BY month_year DESC').all(actor.employeeId);
    res.json({ count: rows.length, records: rows });
    return;
  }
  if (actor.roleId !== 'super_admin' && actor.roleId !== 'finance_manager' && actor.roleId !== 'hr_manager') {
    res.status(403).json({ error: 'Forbidden: role cannot view company payroll records.' });
    return;
  }
  const rows = db.prepare('SELECT * FROM payroll_records ORDER BY month_year DESC').all();
  res.json({ count: rows.length, records: rows });
});

hrmsRouter.post('/payments', requireRoles(['super_admin', 'finance_manager']), (req: AuthenticatedRequest, res: Response) => {
  const actor = req.authUser!;
  const { payrollRecordId, paymentMode, companyBankAccountId, remarks } = req.body || {};
  if (!payrollRecordId || !['Bank Transfer', 'Cash', 'Cheque'].includes(paymentMode)) {
    res.status(400).json({ error: 'Valid payrollRecordId and paymentMode (Bank Transfer, Cash, Cheque) are required.' });
    return;
  }

  const db = getDb();
  const pr = db.prepare('SELECT * FROM payroll_records WHERE id = ?').get(payrollRecordId) as {
    id: string;
    employee_id: string;
    month_year: string;
    net_salary: number;
    status: string;
  } | undefined;
  if (!pr) {
    res.status(404).json({ error: 'Payroll record not found.' });
    return;
  }

  // Prevent duplicate active or already-paid payments for the same payroll record
  const duplicatePay = db
    .prepare(`
      SELECT id, payment_status FROM salary_payments
      WHERE payroll_record_id = ? AND payment_status IN ('Ready to Pay', 'Processing', 'Paid')
      LIMIT 1
    `)
    .get(pr.id) as { id: string; payment_status: string } | undefined;
  if (duplicatePay) {
    res.status(409).json({
      error: `Duplicate salary payment blocked: payment ${duplicatePay.id} is already '${duplicatePay.payment_status}' for this payroll record.`,
    });
    return;
  }

  const emp = db.prepare('SELECT id, bank_verified, bank_account_number FROM employees WHERE id = ?').get(pr.employee_id) as {
    id: string;
    bank_verified: number;
    bank_account_number: string;
  } | undefined;
  if (!emp) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }

  // Block Bank Transfer when employee bank details are NOT verified
  if (paymentMode === 'Bank Transfer' && emp.bank_verified !== 1) {
    res.status(400).json({
      error: 'Bank Transfer blocked: employee bank details are not verified.',
    });
    return;
  }

  const id = `PAY-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  db.prepare(`
    INSERT INTO salary_payments (
      id, payroll_record_id, employee_id, company_bank_account_id,
      month_year, amount, payment_mode, payment_status, remarks
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'Processing', ?)
  `).run(id, pr.id, pr.employee_id, companyBankAccountId || 'CBA-001', pr.month_year, pr.net_salary, paymentMode, String(remarks || ''));

  res.status(201).json({ success: true, payment: db.prepare('SELECT * FROM salary_payments WHERE id = ?').get(id) });
});

hrmsRouter.post('/payments/:id/status', requireRoles(['super_admin', 'finance_manager']), (req: AuthenticatedRequest, res: Response) => {
  const actor = req.authUser!;
  const { status, reason } = req.body || {};
  if (!['Failed', 'Returned', 'Cancelled'].includes(String(status))) {
    res.status(400).json({ error: "status must be 'Failed', 'Returned', or 'Cancelled'." });
    return;
  }
  const db = getDb();
  const pay = db.prepare('SELECT * FROM salary_payments WHERE id = ?').get(req.params.id) as {
    id: string;
    payment_status: string;
  } | undefined;
  if (!pay) {
    res.status(404).json({ error: 'Payment record not found.' });
    return;
  }
  if (pay.payment_status === 'Paid' && status === 'Cancelled') {
    res.status(400).json({ error: 'Cannot cancel a payment that is already marked Paid; mark Returned if reversed by bank.' });
    return;
  }
  db.prepare(`
    UPDATE salary_payments
    SET payment_status = ?, failure_reason = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(status, String(reason || `Marked ${status} by ${actor.name}`), pay.id);

  appendAuditLog({
    userId: actor.id,
    actorName: actor.name,
    actorRole: actor.hrmsRole,
    action: `PAYMENT_${String(status).toUpperCase()}`,
    module: 'payments',
    recordId: pay.id,
    oldValue: { status: pay.payment_status },
    newValue: { status, reason },
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, payment: db.prepare('SELECT * FROM salary_payments WHERE id = ?').get(pay.id) });
});

hrmsRouter.post('/payments/:id/confirm', requireRoles(['super_admin', 'finance_manager']), (req: AuthenticatedRequest, res: Response) => {
  const actor = req.authUser!;
  const { utrNumber, transactionId, receiptRef, paymentDate, remarks } = req.body || {};
  const db = getDb();
  const pay = db.prepare('SELECT * FROM salary_payments WHERE id = ?').get(req.params.id) as {
    id: string;
    payment_mode: string;
  } | undefined;
  if (!pay) {
    res.status(404).json({ error: 'Payment record not found.' });
    return;
  }
  if (pay.payment_mode === 'Bank Transfer' && (!utrNumber || !String(utrNumber).trim())) {
    res.status(400).json({ error: 'UTR number is required to confirm a Bank Transfer payment.' });
    return;
  }

  db.prepare(`
    UPDATE salary_payments
    SET payment_status = 'Paid',
        payment_date = ?,
        utr_number = ?,
        transaction_id = ?,
        receipt_ref = ?,
        remarks = COALESCE(NULLIF(?, ''), remarks),
        confirmed_by = ?,
        confirmed_at = datetime('now'),
        updated_at = datetime('now')
    WHERE id = ?
  `).run(
    paymentDate || new Date().toISOString().slice(0, 10),
    utrNumber || null,
    transactionId || null,
    receiptRef || null,
    String(remarks || ''),
    actor.name,
    pay.id
  );

  appendAuditLog({
    userId: actor.id,
    actorName: actor.name,
    actorRole: actor.hrmsRole,
    action: 'CONFIRM_SALARY_PAYMENT',
    module: 'payments',
    recordId: pay.id,
    newValue: { utrNumber, paymentStatus: 'Paid' },
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, payment: db.prepare('SELECT * FROM salary_payments WHERE id = ?').get(pay.id) });
});

// ============================================================================
// 10. ASSETS & EXIT / FULL & FINAL CLEARANCE GATE
// ============================================================================

hrmsRouter.post('/assets', requireRoles(['super_admin', 'hr_manager']), (req: AuthenticatedRequest, res: Response) => {
  const { assetCode, name, category, serialNumber, branchId, assignedEmployeeId } = req.body || {};
  if (!assetCode || !name || !category || !serialNumber) {
    res.status(400).json({ error: 'assetCode, name, category, and serialNumber are required.' });
    return;
  }
  const db = getDb();
  const id = `AST-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  db.prepare(`
    INSERT INTO assets (id, asset_code, name, category, serial_number, branch_id, assigned_employee_id, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    assetCode,
    name,
    category,
    serialNumber,
    branchId || 'LCJDV01',
    assignedEmployeeId || null,
    assignedEmployeeId ? 'Allocated' : 'Available'
  );
  res.status(201).json({ success: true, asset: db.prepare('SELECT * FROM assets WHERE id = ?').get(id) });
});

hrmsRouter.post('/assets/:id/return', requireRoles(['super_admin', 'hr_manager', 'manager']), (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const asset = db.prepare('SELECT * FROM assets WHERE id = ?').get(req.params.id);
  if (!asset) {
    res.status(404).json({ error: 'Asset not found.' });
    return;
  }
  db.prepare(`
    UPDATE assets SET assigned_employee_id = NULL, status = 'Available', condition = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(String(req.body?.condition || 'Good'), req.params.id);
  res.json({ success: true, asset: db.prepare('SELECT * FROM assets WHERE id = ?').get(req.params.id) });
});

hrmsRouter.post('/exit', requirePermission('resignation_exit', 'create'), (req: AuthenticatedRequest, res: Response) => {
  const actor = req.authUser!;
  const employeeId = actor.roleId === 'employee' ? actor.employeeId : String(req.body?.employeeId || actor.employeeId);
  const { resignationDate, lastWorkingDay, reason } = req.body || {};
  if (!resignationDate || !lastWorkingDay) {
    res.status(400).json({ error: 'resignationDate and lastWorkingDay are required.' });
    return;
  }
  const db = getDb();
  const id = `EXT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  db.prepare(`
    INSERT INTO exit_records (id, employee_id, resignation_date, last_working_day, reason, status)
    VALUES (?, ?, ?, ?, ?, 'Notice Period')
  `).run(id, employeeId, resignationDate, lastWorkingDay, String(reason || ''));
  db.prepare(`UPDATE employees SET status = 'Notice Period', updated_at = datetime('now') WHERE id = ?`).run(employeeId);
  res.status(201).json({ success: true, exitRecord: db.prepare('SELECT * FROM exit_records WHERE id = ?').get(id) });
});

hrmsRouter.post('/exit/:id/complete', requireRoles(['super_admin', 'hr_manager', 'finance_manager']), (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const exitRec = db.prepare('SELECT * FROM exit_records WHERE id = ?').get(req.params.id) as {
    id: string;
    employee_id: string;
  } | undefined;
  if (!exitRec) {
    res.status(404).json({ error: 'Exit record not found.' });
    return;
  }

  // Strictly block Exit/F&F completion if employee holds unreturned assets
  const unreturned = db
    .prepare(`SELECT id, asset_code, name FROM assets WHERE assigned_employee_id = ? AND status = 'Allocated'`)
    .all(exitRec.employee_id) as Array<{ id: string; asset_code: string; name: string }>;

  if (unreturned.length > 0) {
    res.status(400).json({
      error: `Cannot complete Exit / F&F: ${unreturned.length} allocated asset(s) must be returned first.`,
      unreturnedAssets: unreturned,
    });
    return;
  }

  db.prepare(`
    UPDATE exit_records
    SET status = 'Completed',
        asset_clearance_status = 'Cleared',
        finance_clearance_status = 'Cleared',
        fnf_amount = ?,
        completed_by = ?,
        completed_at = datetime('now'),
        updated_at = datetime('now')
    WHERE id = ?
  `).run(Number(req.body?.fnfAmount || 0), req.authUser!.name, exitRec.id);

  db.prepare(`UPDATE employees SET status = 'Exited', updated_at = datetime('now') WHERE id = ?`).run(
    exitRec.employee_id
  );

  appendAuditLog({
    userId: req.authUser!.id,
    actorName: req.authUser!.name,
    actorRole: req.authUser!.hrmsRole,
    action: 'COMPLETE_EXIT_FNF',
    module: 'exit',
    recordId: exitRec.id,
    newValue: { employeeId: exitRec.employee_id, status: 'Exited' },
    ipAddress: getClientIp(req),
  });

  res.json({ success: true, exitRecord: db.prepare('SELECT * FROM exit_records WHERE id = ?').get(exitRec.id) });
});

// ============================================================================
// 11. SECURE SERVER-SIDE DOCUMENT UPLOAD, VERIFICATION & DOWNLOAD
// ============================================================================

hrmsRouter.post('/documents/upload', (req: AuthenticatedRequest, res: Response) => {
  try {
    const actor = req.authUser!;
    const { employeeId, category, documentType, fileName, mimeType, contentBase64 } = req.body || {};

    if (typeof fileName !== 'string' || !fileName.trim() || typeof contentBase64 !== 'string' || !contentBase64.trim()) {
      res.status(400).json({ error: 'fileName and contentBase64 are required.' });
      return;
    }

    const safeOriginalName = path.basename(fileName.trim()).replace(/[^a-zA-Z0-9._ -]/g, '_');
    const ext = path.extname(safeOriginalName).toLowerCase();
    if (!ALLOWED_UPLOAD_EXTENSIONS.has(ext)) {
      res.status(400).json({ error: `Unsupported file extension '${ext}'.` });
      return;
    }

    const normalizedMime = String(mimeType || 'application/octet-stream').toLowerCase();
    if (!ALLOWED_UPLOAD_MIMES.has(normalizedMime)) {
      res.status(400).json({ error: `Unsupported MIME type '${normalizedMime}'.` });
      return;
    }

    const cleanBase64 = contentBase64.includes(',') ? contentBase64.split(',')[1] : contentBase64;
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
      res.status(400).json({ error: 'File must be non-empty and at most 15 MB.' });
      return;
    }

    const targetEmployeeId =
      actor.roleId === 'employee'
        ? actor.employeeId
        : typeof employeeId === 'string' && employeeId.trim()
        ? employeeId.trim()
        : actor.employeeId;

    const fileId = `DOC-${crypto.randomUUID().slice(0, 12).toUpperCase()}`;
    const storedFilename = `${fileId}${ext}`;
    const targetPath = path.resolve(UPLOAD_DIR, storedFilename);
    if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload destination path.' });
      return;
    }

    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    fs.writeFileSync(targetPath, buffer);

    const db = getDb();
    db.prepare(`
      INSERT INTO uploaded_files (
        id, employee_id, category, document_type, original_name,
        stored_filename, mime_type, size_bytes, uploaded_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      fileId,
      targetEmployeeId,
      String(category || 'onboarding'),
      String(documentType || 'Other Document'),
      safeOriginalName,
      storedFilename,
      normalizedMime,
      buffer.length,
      actor.name
    );

    appendAuditLog({
      userId: actor.id,
      actorName: actor.name,
      actorRole: actor.hrmsRole,
      action: 'UPLOAD_DOCUMENT',
      module: 'documents',
      recordId: fileId,
      newValue: { employeeId: targetEmployeeId, documentType, originalName: safeOriginalName, sizeBytes: buffer.length },
      ipAddress: getClientIp(req),
    });

    res.status(201).json({
      success: true,
      fileId,
      url: `/api/v1/documents/files/${fileId}`,
      file: db.prepare('SELECT * FROM uploaded_files WHERE id = ?').get(fileId),
    });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: 'Failed to store uploaded document.' });
  }
});

hrmsRouter.post('/documents/:id/verify', requireRoles(['super_admin', 'hr_manager']), (req: AuthenticatedRequest, res: Response) => {
  const { status } = req.body || {};
  if (status !== 'Verified' && status !== 'Rejected') {
    res.status(400).json({ error: "status must be 'Verified' or 'Rejected'." });
    return;
  }
  const db = getDb();
  const doc = db.prepare('SELECT * FROM uploaded_files WHERE id = ?').get(req.params.id);
  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }
  db.prepare(`
    UPDATE uploaded_files
    SET verification_status = ?, verified_by = ?, verified_at = datetime('now')
    WHERE id = ?
  `).run(status, req.authUser!.name, req.params.id);
  res.json({ success: true, file: db.prepare('SELECT * FROM uploaded_files WHERE id = ?').get(req.params.id) });
});

hrmsRouter.get('/documents/files/:id', (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const doc = db.prepare('SELECT * FROM uploaded_files WHERE id = ?').get(req.params.id) as {
    id: string;
    employee_id: string | null;
    original_name: string;
    stored_filename: string;
    mime_type: string;
  } | undefined;

  if (!doc) {
    res.status(404).json({ error: 'Document not found.' });
    return;
  }

  if (req.authUser!.roleId === 'employee' && doc.employee_id && doc.employee_id !== req.authUser!.employeeId) {
    res.status(403).json({ error: 'Forbidden: cannot access another employee document.' });
    return;
  }

  const filePath = path.resolve(UPLOAD_DIR, path.basename(doc.stored_filename));
  if (!filePath.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Stored file missing on server.' });
    return;
  }

  res.setHeader('Content-Type', doc.mime_type);
  res.setHeader('Content-Disposition', `inline; filename="${doc.original_name.replace(/"/g, '')}"`);
  res.sendFile(filePath);
});

// ============================================================================
// 12. IMMUTABLE AUDIT LOGS & SUMMARY REPORTS
// ============================================================================

hrmsRouter.get('/audit-logs', requireRoles(['super_admin', 'hr_manager']), (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const limit = Math.min(500, Math.max(1, Number(req.query.limit || 100)));
  const rows = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT ?').all(limit);
  res.json({ count: rows.length, logs: rows });
});

hrmsRouter.all('/audit-logs/:id', (_req: AuthenticatedRequest, res: Response) => {
  res.status(403).json({ error: 'Forbidden: audit logs are immutable and cannot be modified or deleted.' });
});

hrmsRouter.get('/reports/summary', requireRoles(['super_admin', 'hr_manager', 'finance_manager', 'manager']), (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const actor = req.authUser!;
  const isMgr = actor.roleId === 'manager';

  const totalEmployees = isMgr
    ? (db.prepare('SELECT COUNT(*) as c FROM employees WHERE branch_id = ?').get(actor.branchId) as { c: number }).c
    : (db.prepare('SELECT COUNT(*) as c FROM employees').get() as { c: number }).c;

  const activeBranches = (db.prepare(`SELECT COUNT(*) as c FROM branches WHERE status = 'Active'`).get() as { c: number }).c;
  const pendingLeaves = isMgr
    ? (db.prepare(`SELECT COUNT(*) as c FROM leave_requests WHERE status = 'Pending' AND branch_id = ?`).get(actor.branchId) as { c: number }).c
    : (db.prepare(`SELECT COUNT(*) as c FROM leave_requests WHERE status = 'Pending'`).get() as { c: number }).c;
  const pendingGatePasses = (db.prepare(`SELECT COUNT(*) as c FROM gate_passes WHERE status = 'Pending Super Admin Approval'`).get() as { c: number }).c;
  const payrollTotals = db
    .prepare('SELECT COUNT(*) as count, COALESCE(SUM(net_salary), 0) as totalNet FROM payroll_records')
    .get() as { count: number; totalNet: number };

  res.json({
    totalEmployees,
    activeBranches,
    pendingLeaves,
    pendingGatePasses,
    payrollRecordsCount: payrollTotals.count,
    payrollTotalNet: payrollTotals.totalNet,
    generatedAt: new Date().toISOString(),
  });
});

// ============================================================================
// 13. SHIFTS & HOLIDAYS
// ============================================================================

hrmsRouter.get('/shifts', (_req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  res.json({
    shifts: db.prepare('SELECT * FROM shifts WHERE is_active = 1 ORDER BY name ASC').all(),
    assignments: db.prepare('SELECT * FROM shift_assignments ORDER BY effective_date DESC').all(),
  });
});

hrmsRouter.post('/shifts', requireRoles(['super_admin', 'hr_manager']), (req: AuthenticatedRequest, res: Response) => {
  const { name, branchId, startTime, endTime, graceMinutes, weeklyOffs } = req.body || {};
  if (!name || !startTime || !endTime) {
    res.status(400).json({ error: 'name, startTime, and endTime are required.' });
    return;
  }
  const db = getDb();
  const id = `SHF-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  db.prepare(`
    INSERT INTO shifts (id, name, branch_id, start_time, end_time, grace_minutes, weekly_offs_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    String(name),
    branchId ? String(branchId) : 'LCJDV01',
    String(startTime),
    String(endTime),
    Number(graceMinutes ?? 15),
    JSON.stringify(Array.isArray(weeklyOffs) ? weeklyOffs : ['Sunday'])
  );
  res.status(201).json({ success: true, shift: db.prepare('SELECT * FROM shifts WHERE id = ?').get(id) });
});

hrmsRouter.post('/shifts/assign', requireRoles(['super_admin', 'hr_manager', 'manager']), (req: AuthenticatedRequest, res: Response) => {
  const { employeeId, shiftId, effectiveDate } = req.body || {};
  if (!employeeId || !shiftId || !effectiveDate) {
    res.status(400).json({ error: 'employeeId, shiftId, and effectiveDate are required.' });
    return;
  }
  const db = getDb();
  const id = `SA-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  db.prepare(`
    INSERT INTO shift_assignments (id, employee_id, shift_id, effective_date, assigned_by)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, String(employeeId), String(shiftId), String(effectiveDate), req.authUser!.name);
  res.status(201).json({ success: true, assignment: db.prepare('SELECT * FROM shift_assignments WHERE id = ?').get(id) });
});

hrmsRouter.get('/holidays', (_req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  res.json({ holidays: db.prepare('SELECT * FROM holidays ORDER BY holiday_date ASC').all() });
});

hrmsRouter.post('/holidays', requireRoles(['super_admin', 'hr_manager']), (req: AuthenticatedRequest, res: Response) => {
  const { name, holidayDate, branchId, holidayType } = req.body || {};
  if (!name || !holidayDate) {
    res.status(400).json({ error: 'name and holidayDate are required.' });
    return;
  }
  const db = getDb();
  const id = `HOL-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  db.prepare(`
    INSERT INTO holidays (id, name, holiday_date, branch_id, holiday_type)
    VALUES (?, ?, ?, ?, ?)
  `).run(id, String(name), String(holidayDate), branchId ? String(branchId) : null, String(holidayType || 'Public'));
  res.status(201).json({ success: true, holiday: db.prepare('SELECT * FROM holidays WHERE id = ?').get(id) });
});

// ============================================================================
// 14. ASSETS FULL LIFECYCLE (DUPLICATE ALLOCATION GUARD, TRANSFER, REPAIR/LOST/RETIRED)
// ============================================================================

hrmsRouter.get('/assets', (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const actor = req.authUser!;
  const rows =
    actor.roleId === 'employee'
      ? db.prepare('SELECT * FROM assets WHERE assigned_employee_id = ?').all(actor.employeeId)
      : actor.roleId === 'manager'
      ? db.prepare('SELECT * FROM assets WHERE branch_id = ?').all(actor.branchId)
      : db.prepare('SELECT * FROM assets ORDER BY created_at DESC').all();
  res.json({ count: rows.length, assets: rows });
});

hrmsRouter.post('/assets/:id/allocate', requireRoles(['super_admin', 'hr_manager']), (req: AuthenticatedRequest, res: Response) => {
  const { employeeId } = req.body || {};
  if (!employeeId) {
    res.status(400).json({ error: 'employeeId is required.' });
    return;
  }
  const db = getDb();
  const asset = db.prepare('SELECT * FROM assets WHERE id = ?').get(req.params.id) as {
    id: string;
    status: string;
    assigned_employee_id: string | null;
  } | undefined;
  if (!asset) {
    res.status(404).json({ error: 'Asset not found.' });
    return;
  }
  if (asset.status !== 'Available' || asset.assigned_employee_id) {
    res.status(400).json({
      error: `Duplicate allocation blocked: asset is currently '${asset.status}'${asset.assigned_employee_id ? ` (assigned to ${asset.assigned_employee_id})` : ''}.`,
    });
    return;
  }
  db.prepare(`
    UPDATE assets SET assigned_employee_id = ?, status = 'Allocated', updated_at = datetime('now')
    WHERE id = ?
  `).run(String(employeeId), asset.id);
  db.prepare(`
    INSERT INTO asset_history (id, asset_id, employee_id, action, actor_name)
    VALUES (?, ?, ?, 'Allocated', ?)
  `).run(`AH-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, asset.id, String(employeeId), req.authUser!.name);
  res.json({ success: true, asset: db.prepare('SELECT * FROM assets WHERE id = ?').get(asset.id) });
});

hrmsRouter.post('/assets/:id/status', requireRoles(['super_admin', 'hr_manager']), (req: AuthenticatedRequest, res: Response) => {
  const { status, condition, remarks } = req.body || {};
  if (!['Available', 'Under Repair', 'Lost', 'Retired'].includes(String(status))) {
    res.status(400).json({ error: 'Invalid asset status.' });
    return;
  }
  const db = getDb();
  const asset = db.prepare('SELECT * FROM assets WHERE id = ?').get(req.params.id) as { id: string } | undefined;
  if (!asset) {
    res.status(404).json({ error: 'Asset not found.' });
    return;
  }
  db.prepare(`
    UPDATE assets SET status = ?, assigned_employee_id = NULL, condition = COALESCE(?, condition), updated_at = datetime('now')
    WHERE id = ?
  `).run(String(status), condition ? String(condition) : null, asset.id);
  db.prepare(`
    INSERT INTO asset_history (id, asset_id, action, condition, remarks, actor_name)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    `AH-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    asset.id,
    String(status),
    String(condition || 'Good'),
    String(remarks || ''),
    req.authUser!.name
  );
  res.json({ success: true, asset: db.prepare('SELECT * FROM assets WHERE id = ?').get(asset.id) });
});

// ============================================================================
// 15. EXPENSES, LOANS & TRAVEL CLAIMS
// ============================================================================

hrmsRouter.get('/expenses', (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const actor = req.authUser!;
  const rows =
    actor.roleId === 'employee'
      ? db.prepare('SELECT * FROM expenses WHERE employee_id = ? ORDER BY created_at DESC').all(actor.employeeId)
      : db.prepare('SELECT * FROM expenses ORDER BY created_at DESC').all();
  res.json({ count: rows.length, expenses: rows });
});

hrmsRouter.post('/expenses', (req: AuthenticatedRequest, res: Response) => {
  const actor = req.authUser!;
  const employeeId = actor.roleId === 'employee' ? actor.employeeId : String(req.body?.employeeId || actor.employeeId);
  const { expenseType, amount, expenseDate, description } = req.body || {};
  if (!expenseType || !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
    res.status(400).json({ error: 'Valid expenseType and positive amount are required.' });
    return;
  }
  const db = getDb();
  const emp = db.prepare('SELECT id, branch_id FROM employees WHERE id = ?').get(employeeId) as { id: string; branch_id: string } | undefined;
  if (!emp) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }
  const id = `EXP-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  db.prepare(`
    INSERT INTO expenses (id, employee_id, branch_id, expense_type, amount, expense_date, description, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, 'Pending')
  `).run(id, emp.id, emp.branch_id, String(expenseType), Number(amount), String(expenseDate || new Date().toISOString().slice(0, 10)), String(description || ''));
  res.status(201).json({ success: true, expense: db.prepare('SELECT * FROM expenses WHERE id = ?').get(id) });
});

hrmsRouter.post('/expenses/:id/decision', requireRoles(['super_admin', 'finance_manager', 'hr_manager']), (req: AuthenticatedRequest, res: Response) => {
  const { status } = req.body || {};
  if (!['Approved', 'Rejected', 'Reimbursed'].includes(String(status))) {
    res.status(400).json({ error: "status must be 'Approved', 'Rejected', or 'Reimbursed'." });
    return;
  }
  const db = getDb();
  const existing = db.prepare('SELECT * FROM expenses WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Expense not found.' });
    return;
  }
  db.prepare(`UPDATE expenses SET status = ?, reviewed_by = ?, updated_at = datetime('now') WHERE id = ?`).run(
    String(status),
    req.authUser!.name,
    req.params.id
  );
  res.json({ success: true, expense: db.prepare('SELECT * FROM expenses WHERE id = ?').get(req.params.id) });
});

hrmsRouter.get('/loans', (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const actor = req.authUser!;
  const rows =
    actor.roleId === 'employee'
      ? db.prepare('SELECT * FROM loans WHERE employee_id = ? ORDER BY created_at DESC').all(actor.employeeId)
      : db.prepare('SELECT * FROM loans ORDER BY created_at DESC').all();
  res.json({ count: rows.length, loans: rows });
});

hrmsRouter.post('/loans', (req: AuthenticatedRequest, res: Response) => {
  const actor = req.authUser!;
  const employeeId = actor.roleId === 'employee' ? actor.employeeId : String(req.body?.employeeId || actor.employeeId);
  const principal = Number(req.body?.principalAmount || 0);
  const installments = Number(req.body?.installments || 0);
  if (principal <= 0 || installments <= 0) {
    res.status(400).json({ error: 'Positive principalAmount and installments are required.' });
    return;
  }
  const db = getDb();
  const emp = db.prepare('SELECT id, branch_id FROM employees WHERE id = ?').get(employeeId) as { id: string; branch_id: string } | undefined;
  if (!emp) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }
  const monthlyEmi = Math.round(principal / installments);
  const id = `LN-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  db.prepare(`
    INSERT INTO loans (id, employee_id, branch_id, principal_amount, interest_rate, installments, monthly_emi, remaining_balance, start_date, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')
  `).run(
    id,
    emp.id,
    emp.branch_id,
    principal,
    Number(req.body?.interestRate || 0),
    installments,
    monthlyEmi,
    principal,
    String(req.body?.startDate || new Date().toISOString().slice(0, 10))
  );
  res.status(201).json({ success: true, loan: db.prepare('SELECT * FROM loans WHERE id = ?').get(id) });
});

hrmsRouter.post('/loans/:id/decision', requireRoles(['super_admin', 'finance_manager']), (req: AuthenticatedRequest, res: Response) => {
  const { status } = req.body || {};
  if (!['Active', 'Rejected', 'Closed'].includes(String(status))) {
    res.status(400).json({ error: "status must be 'Active', 'Rejected', or 'Closed'." });
    return;
  }
  const db = getDb();
  const existing = db.prepare('SELECT * FROM loans WHERE id = ?').get(req.params.id);
  if (!existing) {
    res.status(404).json({ error: 'Loan not found.' });
    return;
  }
  db.prepare(`UPDATE loans SET status = ?, approved_by = ?, updated_at = datetime('now') WHERE id = ?`).run(
    String(status),
    req.authUser!.name,
    req.params.id
  );
  res.json({ success: true, loan: db.prepare('SELECT * FROM loans WHERE id = ?').get(req.params.id) });
});

hrmsRouter.post('/loans/:id/deduct-emi', requireRoles(['super_admin', 'finance_manager']), (req: AuthenticatedRequest, res: Response) => {
  const monthYear = String(req.body?.monthYear || '').trim();
  if (!monthYear) {
    res.status(400).json({ error: 'monthYear is required.' });
    return;
  }
  const db = getDb();
  const loan = db.prepare('SELECT * FROM loans WHERE id = ?').get(req.params.id) as {
    id: string;
    monthly_emi: number;
    remaining_balance: number;
    applied_months_json: string;
    status: string;
  } | undefined;
  if (!loan || loan.status !== 'Active') {
    res.status(400).json({ error: 'Active loan not found.' });
    return;
  }
  const applied = JSON.parse(loan.applied_months_json || '[]') as string[];
  if (applied.includes(monthYear)) {
    res.status(409).json({ error: `Duplicate EMI deduction blocked for ${monthYear}.` });
    return;
  }
  const deduction = Math.min(loan.monthly_emi, loan.remaining_balance);
  const nextBalance = Math.max(0, loan.remaining_balance - deduction);
  const nextStatus = nextBalance === 0 ? 'Closed' : 'Active';
  applied.push(monthYear);

  db.prepare(`
    UPDATE loans SET remaining_balance = ?, applied_months_json = ?, status = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(nextBalance, JSON.stringify(applied), nextStatus, loan.id);

  res.json({ success: true, deducted: deduction, loan: db.prepare('SELECT * FROM loans WHERE id = ?').get(loan.id) });
});

hrmsRouter.post('/travel', (req: AuthenticatedRequest, res: Response) => {
  const actor = req.authUser!;
  const employeeId = actor.roleId === 'employee' ? actor.employeeId : String(req.body?.employeeId || actor.employeeId);
  const { destination, purpose, startDate, endDate, advanceAmount } = req.body || {};
  if (!destination || !purpose || !startDate || !endDate) {
    res.status(400).json({ error: 'destination, purpose, startDate, and endDate are required.' });
    return;
  }
  const db = getDb();
  const emp = db.prepare('SELECT id, branch_id FROM employees WHERE id = ?').get(employeeId) as { id: string; branch_id: string } | undefined;
  if (!emp) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }
  const id = `TRV-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  db.prepare(`
    INSERT INTO travel_requests (id, employee_id, branch_id, destination, purpose, start_date, end_date, advance_amount, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending')
  `).run(id, emp.id, emp.branch_id, String(destination), String(purpose), String(startDate), String(endDate), Number(advanceAmount || 0));
  res.status(201).json({ success: true, travel: db.prepare('SELECT * FROM travel_requests WHERE id = ?').get(id) });
});

hrmsRouter.post('/travel/:id/settle', requireRoles(['super_admin', 'finance_manager']), (req: AuthenticatedRequest, res: Response) => {
  const { claimedAmount, settledAmount } = req.body || {};
  const db = getDb();
  const trv = db.prepare('SELECT * FROM travel_requests WHERE id = ?').get(req.params.id);
  if (!trv) {
    res.status(404).json({ error: 'Travel request not found.' });
    return;
  }
  db.prepare(`
    UPDATE travel_requests
    SET claimed_amount = ?, settled_amount = ?, status = 'Settled', reviewed_by = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(Number(claimedAmount || 0), Number(settledAmount || 0), req.authUser!.name, req.params.id);
  res.json({ success: true, travel: db.prepare('SELECT * FROM travel_requests WHERE id = ?').get(req.params.id) });
});

// ============================================================================
// 16. CENTRALIZED NOTIFICATIONS
// ============================================================================

hrmsRouter.get('/notifications', (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const actor = req.authUser!;
  const rows =
    actor.roleId === 'super_admin' || actor.roleId === 'hr_manager'
      ? db.prepare('SELECT * FROM notifications ORDER BY created_at DESC LIMIT 100').all()
      : db
          .prepare('SELECT * FROM notifications WHERE recipient_employee_id = ? OR recipient_role = ? ORDER BY created_at DESC LIMIT 100')
          .all(actor.employeeId, actor.roleId);
  res.json({ count: rows.length, notifications: rows });
});

hrmsRouter.patch('/notifications/:id/read', (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const ntf = db.prepare('SELECT * FROM notifications WHERE id = ?').get(req.params.id) as {
    id: string;
    recipient_employee_id: string | null;
  } | undefined;
  if (!ntf) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  if (req.authUser!.roleId === 'employee' && ntf.recipient_employee_id && ntf.recipient_employee_id !== req.authUser!.employeeId) {
    res.status(403).json({ error: 'Forbidden: cannot modify another user notification.' });
    return;
  }
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(ntf.id);
  res.json({ success: true, notification: db.prepare('SELECT * FROM notifications WHERE id = ?').get(ntf.id) });
});

// ============================================================================
// 17. ATTENDANCE REGULARIZATION & COMP-OFF WORKFLOW
// ============================================================================

hrmsRouter.get('/attendance/regularizations', requirePermission('attendance', 'view'), (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const actor = req.authUser!;
  let rows: unknown[];
  if (actor.roleId === 'employee') {
    rows = db
      .prepare('SELECT * FROM attendance_regularizations WHERE employee_id = ? ORDER BY created_at DESC')
      .all(actor.employeeId);
  } else if (actor.roleId === 'manager') {
    rows = db
      .prepare('SELECT * FROM attendance_regularizations WHERE branch_id = ? ORDER BY created_at DESC')
      .all(actor.branchId);
  } else {
    rows = db.prepare('SELECT * FROM attendance_regularizations ORDER BY created_at DESC LIMIT 200').all();
  }
  res.json({ count: rows.length, regularizations: rows });
});

hrmsRouter.post('/attendance/regularizations', requirePermission('attendance', 'create'), (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const actor = req.authUser!;
  const {
    employeeId = actor.employeeId,
    date,
    requestType = 'Time Correction',
    requestedPunchIn = '09:30',
    requestedPunchOut = '18:30',
    reason,
  } = req.body || {};

  const targetEmpId = actor.roleId === 'employee' ? actor.employeeId : String(employeeId || actor.employeeId);
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(String(date))) {
    res.status(400).json({ error: 'Valid regularization date (YYYY-MM-DD) is required.' });
    return;
  }
  if (!reason || String(reason).trim().length < 3) {
    res.status(400).json({ error: 'Regularization reason (minimum 3 characters) is required.' });
    return;
  }
  const allowedTypes = new Set(['Missed Punch-In', 'Missed Punch-Out', 'Time Correction', 'Comp-Off Credit']);
  if (!allowedTypes.has(String(requestType))) {
    res.status(400).json({ error: 'Invalid regularization requestType.' });
    return;
  }

  const emp = db.prepare('SELECT id, branch_id FROM employees WHERE id = ?').get(targetEmpId) as
    | { id: string; branch_id: string }
    | undefined;
  if (!emp) {
    res.status(404).json({ error: 'Employee not found.' });
    return;
  }
  if (!canAccessEmployeeRecord(actor, emp)) {
    res.status(403).json({ error: 'Forbidden: cannot submit attendance regularization outside your scope.' });
    return;
  }

  const id = `REG-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  db.prepare(`
    INSERT INTO attendance_regularizations (
      id, employee_id, branch_id, date, request_type, requested_punch_in, requested_punch_out, reason, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pending')
  `).run(
    id,
    emp.id,
    emp.branch_id,
    String(date),
    String(requestType),
    String(requestedPunchIn || ''),
    String(requestedPunchOut || ''),
    String(reason).trim()
  );

  appendAuditLog({
    userId: actor.id,
    actorName: actor.name,
    actorRole: actor.hrmsRole,
    action: 'SUBMIT_ATTENDANCE_REGULARIZATION',
    module: 'attendance',
    recordId: id,
    newValue: { employeeId: emp.id, date, requestType },
    ipAddress: getClientIp(req),
  });

  res.status(201).json({
    success: true,
    regularization: db.prepare('SELECT * FROM attendance_regularizations WHERE id = ?').get(id),
  });
});

hrmsRouter.post('/attendance/regularizations/:id/decision', requireRoles(['super_admin', 'hr_manager', 'manager']), (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const actor = req.authUser!;
  const { decision, remarks = '' } = req.body || {};
  if (decision !== 'Approved' && decision !== 'Rejected') {
    res.status(400).json({ error: "Decision must be 'Approved' or 'Rejected'." });
    return;
  }

  const reg = db.prepare('SELECT * FROM attendance_regularizations WHERE id = ?').get(req.params.id) as {
    id: string;
    employee_id: string;
    branch_id: string;
    date: string;
    request_type: string;
    requested_punch_in: string | null;
    requested_punch_out: string | null;
    status: string;
  } | undefined;

  if (!reg) {
    res.status(404).json({ error: 'Regularization request not found.' });
    return;
  }
  if (actor.roleId === 'manager' && reg.branch_id !== actor.branchId) {
    res.status(403).json({ error: 'Forbidden: Manager can only decide regularizations for their own branch.' });
    return;
  }
  if (reg.status !== 'Pending') {
    res.status(400).json({ error: `Regularization already finalized as '${reg.status}'.` });
    return;
  }

  db.prepare(`
    UPDATE attendance_regularizations
    SET status = ?, reviewed_by = ?, reviewed_at = datetime('now'), review_remarks = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(decision, actor.name, String(remarks || ''), reg.id);

  // On approval, update or insert the canonical attendance_records row
  if (decision === 'Approved') {
    const existingAtt = db
      .prepare('SELECT id FROM attendance_records WHERE employee_id = ? AND work_date = ?')
      .get(reg.employee_id, reg.date) as { id: string } | undefined;

    if (existingAtt) {
      db.prepare(`
        UPDATE attendance_records
        SET punch_in = COALESCE(NULLIF(?, ''), punch_in),
            punch_out = COALESCE(NULLIF(?, ''), punch_out),
            status = 'Present',
            working_hours = 8,
            correction_reason = ?,
            approved_by = ?,
            updated_at = datetime('now')
        WHERE id = ?
      `).run(reg.requested_punch_in || '', reg.requested_punch_out || '', reg.request_type, actor.name, existingAtt.id);
    } else {
      db.prepare(`
        INSERT INTO attendance_records (id, employee_id, branch_id, work_date, punch_in, punch_out, working_hours, status, mode, correction_reason, approved_by)
        VALUES (?, ?, ?, ?, ?, ?, 8, 'Present', 'Regularized', ?, ?)
      `).run(
        `ATT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
        reg.employee_id,
        reg.branch_id,
        reg.date,
        reg.requested_punch_in || '09:30',
        reg.requested_punch_out || '18:30',
        reg.request_type,
        actor.name
      );
    }
  }

  db.prepare(`
    INSERT INTO notifications (id, recipient_employee_id, title, message, category, is_read)
    VALUES (?, ?, ?, ?, 'attendance', 0)
  `).run(
    `NTF-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
    reg.employee_id,
    `Attendance Regularization ${decision}`,
    `Your ${reg.request_type} request for ${reg.date} was ${decision.toLowerCase()} by ${actor.name}.`
  );

  appendAuditLog({
    userId: actor.id,
    actorName: actor.name,
    actorRole: actor.hrmsRole,
    action: 'DECIDE_ATTENDANCE_REGULARIZATION',
    module: 'attendance',
    recordId: reg.id,
    oldValue: { status: 'Pending' },
    newValue: { status: decision, remarks },
    ipAddress: getClientIp(req),
  });

  res.json({
    success: true,
    regularization: db.prepare('SELECT * FROM attendance_regularizations WHERE id = ?').get(reg.id),
  });
});

// ============================================================================
// 18. AUTOMATED DEDUPLICATED REMINDER ENGINE
// ============================================================================

hrmsRouter.post('/automation/run-reminders', requireRoles(['super_admin', 'hr_manager']), (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const actor = req.authUser!;
  const today = new Date().toISOString().slice(0, 10);

  const created: Array<{ dedupeKey: string; category: string; title: string }> = [];
  const skippedDuplicates: string[] = [];

  const emitOnce = (dedupeKey: string, category: string, recipientRole: string | null, recipientEmpId: string | null, title: string, message: string) => {
    const exists = db.prepare('SELECT id FROM automation_reminder_log WHERE dedupe_key = ?').get(dedupeKey);
    if (exists) {
      skippedDuplicates.push(dedupeKey);
      return;
    }
    db.prepare(`
      INSERT INTO automation_reminder_log (id, dedupe_key, category, recipient_user_id, title)
      VALUES (?, ?, ?, ?, ?)
    `).run(`REM-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, dedupeKey, category, recipientEmpId, title);

    db.prepare(`
      INSERT INTO notifications (id, recipient_employee_id, recipient_role, title, message, category, is_read)
      VALUES (?, ?, ?, ?, ?, ?, 0)
    `).run(
      `NTF-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      recipientEmpId,
      recipientRole,
      title,
      message,
      category
    );
    created.push({ dedupeKey, category, title });
  };

  // 1. Pending Leave Approvals
  const pendingLeaves = (db.prepare(`SELECT COUNT(*) AS c FROM leave_requests WHERE status = 'Pending'`).get() as { c: number }).c;
  if (pendingLeaves > 0) {
    emitOnce(
      `pending-leaves:${today}`,
      'leave',
      'hr_manager',
      null,
      'Pending Leave Approvals Reminder',
      `${pendingLeaves} leave request(s) are awaiting manager/HR approval.`
    );
  }

  // 2. Pending Gate Pass Approvals (Super Admin only)
  const pendingGatePasses = (
    db
      .prepare(`SELECT COUNT(*) AS c FROM gate_passes WHERE status IN ('Pending Super Admin Approval', 'Pending Super Admin Verification')`)
      .get() as { c: number }
  ).c;
  if (pendingGatePasses > 0) {
    emitOnce(
      `pending-gate-passes:${today}`,
      'gate_pass',
      'super_admin',
      null,
      'Pending Gate Pass Approvals',
      `${pendingGatePasses} gate pass request(s) require Super Administrator review.`
    );
  }

  // 3. Pending Attendance Regularizations
  const pendingRegs = (db.prepare(`SELECT COUNT(*) AS c FROM attendance_regularizations WHERE status = 'Pending'`).get() as { c: number }).c;
  if (pendingRegs > 0) {
    emitOnce(
      `pending-regularizations:${today}`,
      'attendance',
      'hr_manager',
      null,
      'Pending Attendance Regularizations',
      `${pendingRegs} attendance correction request(s) are pending review.`
    );
  }

  // 4. Unverified Documents
  const unverifiedDocs = (db.prepare(`SELECT COUNT(*) AS c FROM uploaded_files WHERE verification_status = 'Pending'`).get() as { c: number }).c;
  if (unverifiedDocs > 0) {
    emitOnce(
      `pending-docs:${today}`,
      'documents',
      'hr_manager',
      null,
      'Pending Document Verification',
      `${unverifiedDocs} uploaded employee document(s) await HR verification.`
    );
  }

  // 5. Unreturned Assets for Exiting Employees
  const exitAssetRows = db.prepare(`
    SELECT e.id AS exit_id, e.employee_id, COUNT(a.id) AS asset_count
    FROM exit_records e
    JOIN assets a ON a.assigned_employee_id = e.employee_id AND a.status IN ('Assigned', 'Allocated', 'In Use')
    WHERE e.status != 'Completed'
    GROUP BY e.id, e.employee_id
  `).all() as Array<{ exit_id: string; employee_id: string; asset_count: number }>;

  for (const row of exitAssetRows) {
    emitOnce(
      `exit-asset-return:${row.exit_id}:${today}`,
      'assets',
      'hr_manager',
      row.employee_id,
      'Exit Asset Clearance Reminder',
      `Employee ${row.employee_id} has ${row.asset_count} unreturned company asset(s) blocking exit clearance.`
    );
  }

  appendAuditLog({
    userId: actor.id,
    actorName: actor.name,
    actorRole: actor.hrmsRole,
    action: 'RUN_AUTOMATION_REMINDERS',
    module: 'automation',
    recordId: today,
    newValue: { createdCount: created.length, skippedDuplicatesCount: skippedDuplicates.length },
    ipAddress: getClientIp(req),
  });

  res.json({
    success: true,
    date: today,
    createdCount: created.length,
    skippedDuplicatesCount: skippedDuplicates.length,
    created,
  });
});

// ============================================================================
// 19. SAFE ONLINE DATABASE BACKUP & SNAPSHOTS (SUPER ADMIN ONLY)
// ============================================================================

hrmsRouter.get('/admin/backups', requireRoles(['super_admin']), (_req: AuthenticatedRequest, res: Response) => {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const files = fs
    .readdirSync(BACKUP_DIR)
    .filter((f) => f.endsWith('.sqlite'))
    .map((fileName) => {
      const resolved = path.resolve(BACKUP_DIR, fileName);
      if (!resolved.startsWith(BACKUP_DIR + path.sep)) return null;
      const stat = fs.statSync(resolved);
      return {
        fileName,
        sizeBytes: stat.size,
        createdAt: stat.mtime.toISOString(),
      };
    })
    .filter(Boolean)
    .sort((a, b) => (b!.createdAt > a!.createdAt ? 1 : -1));

  res.json({ count: files.length, backups: files });
});

hrmsRouter.post('/admin/backups', requireRoles(['super_admin']), (req: AuthenticatedRequest, res: Response) => {
  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = `zkc_hrms_backup_${stamp}.sqlite`;
    const targetPath = path.resolve(BACKUP_DIR, fileName);

    if (!targetPath.startsWith(BACKUP_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid backup destination path.' });
      return;
    }

    const db = getDb();
    // Safe hot online SQLite backup using VACUUM INTO (WAL-safe, atomic snapshot)
    const escapedPath = targetPath.replace(/'/g, "''");
    db.exec(`VACUUM INTO '${escapedPath}'`);
    const stat = fs.statSync(targetPath);

    appendAuditLog({
      userId: req.authUser!.id,
      actorName: req.authUser!.name,
      actorRole: req.authUser!.hrmsRole,
      action: 'CREATE_DATABASE_BACKUP',
      module: 'system_admin',
      recordId: fileName,
      newValue: { fileName, sizeBytes: stat.size },
      ipAddress: getClientIp(req),
    });

    res.status(201).json({
      success: true,
      backup: { fileName, sizeBytes: stat.size, createdAt: stat.mtime.toISOString() },
    });
  } catch (err) {
    console.error('Database backup error:', err);
    res.status(500).json({ error: 'Failed to create database backup snapshot.' });
  }
});

// ============================================================================
// 20. LIVE SQL DATA QUALITY & INTEGRITY DIAGNOSTICS
// ============================================================================

hrmsRouter.get('/admin/data-quality', requireRoles(['super_admin', 'hr_manager']), (_req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const fkViolations = db.prepare('PRAGMA foreign_key_check').all();
  const dupEmpCodes = db
    .prepare('SELECT employee_code, COUNT(*) AS cnt FROM employees GROUP BY employee_code HAVING cnt > 1')
    .all();
  const dupEmpEmails = db
    .prepare('SELECT LOWER(email) AS email, COUNT(*) AS cnt FROM employees GROUP BY LOWER(email) HAVING cnt > 1')
    .all();
  const unverifiedBankCount = (
    db.prepare(`SELECT COUNT(*) AS c FROM employees WHERE status = 'Active' AND bank_verified = 0`).get() as { c: number }
  ).c;
  const activeBranchCount = (
    db.prepare(`SELECT COUNT(*) AS c FROM branches WHERE status = 'Active'`).get() as { c: number }
  ).c;
  const indexList = db
    .prepare(`SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%' ORDER BY name`)
    .all() as Array<{ name: string }>;

  res.json({
    healthy: fkViolations.length === 0 && dupEmpCodes.length === 0 && dupEmpEmails.length === 0 && activeBranchCount === 3,
    foreignKeyViolations: fkViolations.length,
    duplicateEmployeeCodes: dupEmpCodes.length,
    duplicateEmployeeEmails: dupEmpEmails.length,
    activeBranchCount,
    activeEmployeesWithUnverifiedBank: unverifiedBankCount,
    performanceIndexCount: indexList.length,
    checkedAt: new Date().toISOString(),
  });
});


