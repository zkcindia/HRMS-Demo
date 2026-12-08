import crypto from 'node:crypto';
import { Router } from 'express';
import type { Request, Response } from 'express';
import {
  getDb,
  hashPasswordSync,
  verifyPasswordSync,
  sha256Hex,
} from '../db/database.ts';
import type { UserRow } from '../db/database.ts';
import type { AuthenticatedRequest } from '../auth/security.ts';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_TTL_SECONDS,
  REFRESH_COOKIE_NAME,
  appendAuditLog,
  clearRefreshCookie,
  getClientIp,
  loadEffectiveRolePermissions,
  parseCookies,
  requireAuth,
  setRefreshCookie,
  signJwt,
  verifyCsrfIfCookieUsed,
  verifyJwt,
} from '../auth/security.ts';
import {
  mapRoleLabelToUserRole,
  mapUserRoleToRoleLabel,
} from '../../src/utils/rbacConfig.ts';
import { resolveRbacRoleKey } from '../../src/utils/rbacPermissions.ts';
import type { UserRole } from '../../src/types/hrms.ts';

export const authRouter = Router();

function formatPublicUser(user: UserRow) {
  const hrmsRole = user.hrms_role as UserRole;
  return {
    id: user.employee_id,
    userId: user.id,
    employeeId: user.employee_code,
    canonicalEmployeeId: user.employee_id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    department: user.department,
    designation: user.designation,
    branchId: user.branch_id,
    role: mapUserRoleToRoleLabel(hrmsRole),
    hrmsRole,
    roleId: resolveRbacRoleKey(hrmsRole),
  };
}

function issueSessionTokens(user: UserRow, req: Request, res: Response) {
  const db = getDb();
  const roleId = resolveRbacRoleKey(user.hrms_role as UserRole);
  const access = signJwt(
    {
      sub: user.id,
      employeeId: user.employee_id,
      employeeCode: user.employee_code,
      email: user.email,
      name: user.name,
      roleId,
      hrmsRole: user.hrms_role as UserRole,
      branchId: user.branch_id,
      type: 'access',
    },
    ACCESS_TOKEN_TTL_SECONDS
  );

  const refresh = signJwt(
    {
      sub: user.id,
      employeeId: user.employee_id,
      employeeCode: user.employee_code,
      email: user.email,
      name: user.name,
      roleId,
      hrmsRole: user.hrms_role as UserRole,
      branchId: user.branch_id,
      type: 'refresh',
    },
    REFRESH_TOKEN_TTL_SECONDS
  );

  const expiresAtIso = new Date(refresh.exp * 1000).toISOString();
  db.prepare(`
    INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, user_agent, ip_address)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    refresh.jti,
    user.id,
    sha256Hex(refresh.token),
    expiresAtIso,
    String(req.headers['user-agent'] || '').slice(0, 255),
    getClientIp(req)
  );

  db.prepare(`UPDATE users SET last_login_at = datetime('now'), updated_at = datetime('now') WHERE id = ?`).run(
    user.id
  );

  setRefreshCookie(req, res, refresh.token);

  return {
    accessToken: access.token,
    refreshToken: refresh.token,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    user: formatPublicUser(user),
  };
}

// POST /api/v1/auth/login
authRouter.post('/login', (req: Request, res: Response) => {
  try {
    const rawIdentifier = req.body?.identifier ?? req.body?.email;
    const rawPassword = req.body?.password;

    if (typeof rawIdentifier !== 'string' || !rawIdentifier.trim() || typeof rawPassword !== 'string' || !rawPassword.trim()) {
      res.status(400).json({ error: 'Email / Employee ID and password are both required.' });
      return;
    }

    const identifier = rawIdentifier.trim().toLowerCase();
    const db = getDb();

    // Support email, employee_code, and canonical employee_id
    let lookupId = identifier;
    if (identifier === 'zkc-1008' || identifier === 'emp-1008' || identifier === 'rahul.sharma@zkcindia.com') {
      lookupId = 'employee@zkcindia.com';
    }

    const user = db
      .prepare(`
        SELECT * FROM users
        WHERE (lower(email) = ? OR lower(employee_code) = ? OR lower(employee_id) = ?)
        LIMIT 1
      `)
      .get(lookupId, lookupId, lookupId) as UserRow | undefined;

    if (!user || !verifyPasswordSync(rawPassword, user.password_hash)) {
      res.status(401).json({
        error: 'Invalid email / employee ID or password. Please verify your credentials.',
      });
      return;
    }

    if (user.role_reassignment_required === 1) {
      res.status(403).json({
        error: 'Your former role (Training Manager) has been retired. Please contact a Super Administrator to assign one of the five active roles.',
        code: 'ROLE_REASSIGNMENT_REQUIRED',
      });
      return;
    }

    if (user.is_active !== 1) {
      res.status(403).json({
        error: 'This account is currently inactive. Please contact your administrator.',
      });
      return;
    }

    const sessionPayload = issueSessionTokens(user, req, res);

    appendAuditLog({
      userId: user.id,
      actorName: user.name,
      actorRole: user.hrms_role,
      action: 'LOGIN',
      module: 'auth',
      recordId: user.employee_id,
      ipAddress: getClientIp(req),
    });

    res.json(sessionPayload);
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Authentication service failed.' });
  }
});

// POST /api/v1/auth/register
authRouter.post('/register', (req: Request, res: Response) => {
  try {
    const {
      fullName,
      employeeId,
      workEmail,
      phone,
      department,
      designation,
      role,
      password,
      branchId,
    } = req.body || {};

    if (
      typeof fullName !== 'string' ||
      fullName.trim().length < 2 ||
      typeof employeeId !== 'string' ||
      !/^[A-Za-z0-9-]{4,20}$/.test(employeeId.trim()) ||
      typeof workEmail !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(workEmail.trim()) ||
      typeof password !== 'string' ||
      password.length < 8
    ) {
      res.status(400).json({
        error: 'Valid full name, employee ID, work email, and password (min 8 chars) are required.',
      });
      return;
    }

    // Never allow self-registration as Super Administrator or Finance Manager
    if (role !== 'Employee' && role !== 'Manager' && role !== 'HR Manager') {
      res.status(403).json({
        error: 'Selected role is restricted and requires administrator provisioning.',
      });
      return;
    }

    const db = getDb();
    const emailLower = workEmail.trim().toLowerCase();
    const empCodeUpper = employeeId.trim().toUpperCase();

    const existing = db
      .prepare('SELECT id FROM users WHERE lower(email) = ? OR upper(employee_code) = ? OR upper(employee_id) = ?')
      .get(emailLower, empCodeUpper, empCodeUpper);

    if (existing) {
      res.status(409).json({
        error: 'An account with this Work Email or Employee ID already exists.',
      });
      return;
    }

    const resolvedBranchId =
      typeof branchId === 'string' && ['LCJDV01', 'BBSR01', 'ZHBN01'].includes(branchId)
        ? branchId
        : 'LCJDV01';
    const branchRow = db
      .prepare('SELECT name FROM branches WHERE id = ?')
      .get(resolvedBranchId) as { name: string } | undefined;

    const hrmsRole = mapRoleLabelToUserRole(role);
    const roleId = resolveRbacRoleKey(hrmsRole);
    const newUserId = `USR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
    const canonicalEmpId = empCodeUpper.startsWith('EMP-') ? empCodeUpper : `EMP-${empCodeUpper.replace(/^ZKC-/, '')}`;

    db.prepare(`
      INSERT INTO users (
        id, employee_id, employee_code, name, email, phone,
        department, designation, branch_id, role_id, hrms_role, password_hash, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(
      newUserId,
      canonicalEmpId,
      empCodeUpper,
      fullName.trim(),
      emailLower,
      String(phone || '').trim(),
      String(department || 'Field Testing & Operations').trim(),
      String(designation || 'Engineer').trim(),
      resolvedBranchId,
      roleId,
      hrmsRole,
      hashPasswordSync(password)
    );

    db.prepare(`
      INSERT OR IGNORE INTO employees (
        id, employee_code, full_name, email, phone, department, designation,
        branch_id, branch_name, reporting_manager_name, joining_date, employment_type,
        status, hrms_role, annual_ctc, monthly_ctc, pf_applicable, esi_applicable, bank_verified
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Priya Narayanan', date('now'), 'Provision', 'Active', ?, 0, 0, 0, 0, 0)
    `).run(
      canonicalEmpId,
      empCodeUpper,
      fullName.trim(),
      emailLower,
      String(phone || '').trim(),
      String(department || 'Field Testing & Operations').trim(),
      String(designation || 'Engineer').trim(),
      resolvedBranchId,
      branchRow?.name || 'Lightcircle Jaidev Vihar',
      hrmsRole
    );

    db.prepare(`
      INSERT OR IGNORE INTO leave_balances (employee_id) VALUES (?)
    `).run(canonicalEmpId);

    appendAuditLog({
      userId: newUserId,
      actorName: fullName.trim(),
      actorRole: hrmsRole,
      action: 'REGISTER',
      module: 'auth',
      recordId: canonicalEmpId,
      newValue: { email: emailLower, employeeCode: empCodeUpper, role },
      ipAddress: getClientIp(req),
    });

    res.status(201).json({
      success: true,
      user: {
        id: canonicalEmpId,
        employeeId: empCodeUpper,
        email: emailLower,
        role,
        hrmsRole,
      },
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Unable to create account at this time.' });
  }
});

// POST /api/v1/auth/refresh
authRouter.post('/refresh', (req: Request, res: Response) => {
  try {
    if (!verifyCsrfIfCookieUsed(req)) {
      res.status(403).json({ error: 'CSRF validation failed for cookie refresh.' });
      return;
    }

    const cookies = parseCookies(req);
    const providedRefresh =
      (typeof req.body?.refreshToken === 'string' && req.body.refreshToken.trim()) ||
      cookies[REFRESH_COOKIE_NAME];

    if (!providedRefresh) {
      res.status(401).json({ error: 'No active refresh token found.' });
      return;
    }

    const decoded = verifyJwt(providedRefresh, 'refresh');
    if (!decoded) {
      clearRefreshCookie(req, res);
      res.status(401).json({ error: 'Refresh token expired or invalid.' });
      return;
    }

    const db = getDb();
    const tokenHash = sha256Hex(providedRefresh);
    const storedToken = db
      .prepare(`
        SELECT id, user_id, revoked_at, expires_at
        FROM refresh_tokens
        WHERE token_hash = ?
      `)
      .get(tokenHash) as { id: string; user_id: string; revoked_at: string | null; expires_at: string } | undefined;

    if (!storedToken || storedToken.revoked_at || new Date(storedToken.expires_at).getTime() <= Date.now()) {
      clearRefreshCookie(req, res);
      res.status(401).json({ error: 'Refresh token has been revoked or expired.' });
      return;
    }

    const user = db
      .prepare('SELECT * FROM users WHERE id = ? AND is_active = 1')
      .get(storedToken.user_id) as UserRow | undefined;

    if (!user) {
      clearRefreshCookie(req, res);
      res.status(401).json({ error: 'User account not found or inactive.' });
      return;
    }

    // Rotate refresh token
    db.prepare(`UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE id = ?`).run(storedToken.id);

    const nextSession = issueSessionTokens(user, req, res);
    res.json(nextSession);
  } catch (err) {
    console.error('Refresh error:', err);
    res.status(500).json({ error: 'Unable to refresh session.' });
  }
});

// POST /api/v1/auth/logout
authRouter.post('/logout', (req: Request, res: Response) => {
  try {
    const cookies = parseCookies(req);
    const providedRefresh =
      (typeof req.body?.refreshToken === 'string' && req.body.refreshToken.trim()) ||
      cookies[REFRESH_COOKIE_NAME];

    if (providedRefresh) {
      const db = getDb();
      db.prepare(`UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE token_hash = ?`).run(
        sha256Hex(providedRefresh)
      );
    }

    clearRefreshCookie(req, res);
    res.json({ success: true });
  } catch (err) {
    console.error('Logout error:', err);
    res.status(500).json({ error: 'Logout failed.' });
  }
});

// GET /api/v1/auth/me
authRouter.get('/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.authUser!.id) as UserRow | undefined;
  if (!user) {
    res.status(401).json({ error: 'Session user not found.' });
    return;
  }
  const permissions = loadEffectiveRolePermissions();
  res.json({
    user: formatPublicUser(user),
    permissions: permissions[req.authUser!.roleId],
  });
});

// POST /api/v1/auth/change-password
authRouter.post('/change-password', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (
      typeof currentPassword !== 'string' ||
      !currentPassword.trim() ||
      typeof newPassword !== 'string' ||
      newPassword.trim().length < 8
    ) {
      res.status(400).json({
        error: 'Current password and a new password (minimum 8 characters) are required.',
      });
      return;
    }

    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.authUser!.id) as UserRow | undefined;
    if (!user || !verifyPasswordSync(currentPassword, user.password_hash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }

    db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
      hashPasswordSync(newPassword.trim()),
      user.id
    );
    // Revoke existing refresh tokens after password change
    db.prepare(`UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at IS NULL`).run(
      user.id
    );

    appendAuditLog({
      userId: user.id,
      actorName: user.name,
      actorRole: user.hrms_role,
      action: 'CHANGE_PASSWORD',
      module: 'auth',
      recordId: user.employee_id,
      ipAddress: getClientIp(req),
    });

    res.json({ success: true });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ error: 'Failed to update password.' });
  }
});

// POST /api/v1/auth/forgot-password
authRouter.post('/forgot-password', (req: Request, res: Response) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Please enter a valid work email address.' });
      return;
    }

    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE lower(email) = ? AND is_active = 1').get(email) as UserRow | undefined;

    let resetTokenForDev: string | undefined;
    if (user) {
      const rawToken = crypto.randomBytes(24).toString('hex');
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
      db.prepare(`
        INSERT INTO password_reset_tokens (id, user_id, token_hash, expires_at)
        VALUES (?, ?, ?, ?)
      `).run(crypto.randomUUID(), user.id, sha256Hex(rawToken), expiresAt);

      appendAuditLog({
        userId: user.id,
        actorName: user.name,
        actorRole: user.hrms_role,
        action: 'FORGOT_PASSWORD_REQUEST',
        module: 'auth',
        recordId: user.employee_id,
        ipAddress: getClientIp(req),
      });

      if (process.env.NODE_ENV !== 'production') {
        resetTokenForDev = rawToken;
      }
    }

    res.json({
      success: true,
      message: 'If an active account matches this email, password reset instructions have been issued.',
      ...(resetTokenForDev ? { resetToken: resetTokenForDev } : {}),
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ error: 'Unable to process password reset request.' });
  }
});

// POST /api/v1/auth/reset-password
authRouter.post('/reset-password', (req: Request, res: Response) => {
  try {
    const { token, newPassword } = req.body || {};
    if (typeof token !== 'string' || !token.trim() || typeof newPassword !== 'string' || newPassword.trim().length < 8) {
      res.status(400).json({ error: 'Valid reset token and new password (min 8 chars) are required.' });
      return;
    }

    const db = getDb();
    const row = db
      .prepare(`
        SELECT id, user_id, expires_at, used_at
        FROM password_reset_tokens
        WHERE token_hash = ?
      `)
      .get(sha256Hex(token.trim())) as
      | { id: string; user_id: string; expires_at: string; used_at: string | null }
      | undefined;

    if (!row || row.used_at || new Date(row.expires_at).getTime() <= Date.now()) {
      res.status(400).json({ error: 'Reset token is invalid or expired.' });
      return;
    }

    db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(
      hashPasswordSync(newPassword.trim()),
      row.user_id
    );
    db.prepare(`UPDATE password_reset_tokens SET used_at = datetime('now') WHERE id = ?`).run(row.id);
    db.prepare(`UPDATE refresh_tokens SET revoked_at = datetime('now') WHERE user_id = ? AND revoked_at IS NULL`).run(
      row.user_id
    );

    appendAuditLog({
      userId: row.user_id,
      actorName: 'Password Reset Flow',
      actorRole: 'system',
      action: 'RESET_PASSWORD',
      module: 'auth',
      recordId: row.user_id,
      ipAddress: getClientIp(req),
    });

    res.json({ success: true });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ error: 'Unable to reset password.' });
  }
});
