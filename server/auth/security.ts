import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { getDb } from '../db/database.ts';
import type { UserRow } from '../db/database.ts';
import type {
  AllRolesPermissionState,
  PermissionAction,
  RbacRoleId,
} from '../../src/utils/rbacPermissions.ts';
import {
  buildDefaultAllRolesPermissions,
  checkRolePermission,
  resolveRbacRoleKey,
} from '../../src/utils/rbacPermissions.ts';
import type { UserRole } from '../../src/types/hrms.ts';

const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

function getJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  return configured && configured.length >= 16 ? configured : EPHEMERAL_FALLBACK_SECRET;
}

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60; // 15 minutes
export const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
export const REFRESH_COOKIE_NAME = 'zkc_refresh_token';

export interface JwtPayload {
  sub: string;
  employeeId: string;
  employeeCode: string;
  email: string;
  name: string;
  roleId: RbacRoleId;
  hrmsRole: UserRole;
  branchId: string;
  type: 'access' | 'refresh';
  jti: string;
  iat: number;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  authUser?: {
    id: string;
    employeeId: string;
    employeeCode: string;
    email: string;
    name: string;
    phone: string;
    department: string;
    designation: string;
    branchId: string;
    roleId: RbacRoleId;
    hrmsRole: UserRole;
  };
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

export function signJwt(
  payload: Omit<JwtPayload, 'iat' | 'exp' | 'jti'>,
  ttlSeconds: number
): { token: string; jti: string; exp: number } {
  const now = Math.floor(Date.now() / 1000);
  const jti = crypto.randomUUID();
  const fullPayload: JwtPayload = {
    ...payload,
    jti,
    iat: now,
    exp: now + ttlSeconds,
  };
  const headerB64 = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadB64 = base64UrlEncode(JSON.stringify(fullPayload));
  const signingInput = `${headerB64}.${payloadB64}`;
  const sig = crypto
    .createHmac('sha256', getJwtSecret())
    .update(signingInput)
    .digest();
  const sigB64 = base64UrlEncode(sig);
  return { token: `${signingInput}.${sigB64}`, jti, exp: fullPayload.exp };
}

export function verifyJwt(token: string, expectedType: 'access' | 'refresh'): JwtPayload | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const signingInput = `${headerB64}.${payloadB64}`;
    const expectedSig = base64UrlEncode(
      crypto.createHmac('sha256', getJwtSecret()).update(signingInput).digest()
    );
    const actualBuf = Buffer.from(sigB64, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
      return null;
    }
    const header = JSON.parse(base64UrlDecode(headerB64)) as { alg?: string; typ?: string };
    if (header.alg !== 'HS256' || header.typ !== 'JWT') return null;

    const payload = JSON.parse(base64UrlDecode(payloadB64)) as JwtPayload;
    if (!payload || payload.type !== expectedType) return null;
    const now = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp <= now) return null;
    return payload;
  } catch {
    return null;
  }
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  const cookies: Record<string, string> = {};
  if (!header) return cookies;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

export function setRefreshCookie(req: Request, res: Response, refreshToken: string): void {
  const isSecureContext =
    req.secure ||
    String(req.headers['x-forwarded-proto'] || '').toLowerCase() === 'https';

  const parts = [
    `${REFRESH_COOKIE_NAME}=${encodeURIComponent(refreshToken)}`,
    'Path=/api/v1/auth',
    `Max-Age=${REFRESH_TOKEN_TTL_SECONDS}`,
    'HttpOnly',
  ];

  if (isSecureContext) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }

  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearRefreshCookie(req: Request, res: Response): void {
  const isSecureContext =
    req.secure ||
    String(req.headers['x-forwarded-proto'] || '').toLowerCase() === 'https';

  const parts = [
    `${REFRESH_COOKIE_NAME}=`,
    'Path=/api/v1/auth',
    'Max-Age=0',
    'HttpOnly',
  ];
  if (isSecureContext) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function verifyCsrfIfCookieUsed(req: Request): boolean {
  const hasCookie = Boolean(parseCookies(req)[REFRESH_COOKIE_NAME]);
  if (!hasCookie) return true;
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;
  const origin = req.headers.origin;
  const host = (req.headers['x-forwarded-host'] || req.headers.host) as string | undefined;
  if (!origin || !host) return false;
  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

export function loadEffectiveRolePermissions(): AllRolesPermissionState {
  const defaults = buildDefaultAllRolesPermissions();
  try {
    const db = getDb();
    const rows = db
      .prepare('SELECT role_id, permissions_json FROM role_permissions')
      .all() as Array<{ role_id: string; permissions_json: string }>;
    for (const row of rows) {
      const roleKey = row.role_id as RbacRoleId;
      if (defaults[roleKey]) {
        const parsed = JSON.parse(row.permissions_json);
        if (parsed && typeof parsed === 'object' && parsed.modules) {
          defaults[roleKey] = {
            ...defaults[roleKey],
            modules: { ...defaults[roleKey].modules, ...parsed.modules },
          };
        }
      }
    }
  } catch {
    // Fallback to defaults if table empty
  }
  return defaults;
}

export function appendAuditLog(entry: {
  userId?: string | null;
  actorName: string;
  actorRole: string;
  action: string;
  module: string;
  recordId?: string;
  oldValue?: unknown;
  newValue?: unknown;
  ipAddress?: string;
}): void {
  try {
    const db = getDb();
    db.prepare(`
      INSERT INTO audit_logs (
        id, user_id, actor_name, actor_role, action, module, record_id,
        old_value_json, new_value_json, ip_address
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      `AUD-${crypto.randomUUID().slice(0, 12).toUpperCase()}`,
      entry.userId || null,
      entry.actorName,
      entry.actorRole,
      entry.action,
      entry.module,
      entry.recordId || '',
      entry.oldValue !== undefined ? JSON.stringify(entry.oldValue) : null,
      entry.newValue !== undefined ? JSON.stringify(entry.newValue) : null,
      entry.ipAddress || ''
    );
  } catch (err) {
    console.error('Failed to append audit log:', err);
  }
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const decoded = verifyJwt(token, 'access');
  if (!decoded) {
    res.status(401).json({ error: 'Invalid or expired access token.' });
    return;
  }

  const db = getDb();
  const userRow = db
    .prepare('SELECT * FROM users WHERE id = ? AND is_active = 1')
    .get(decoded.sub) as UserRow | undefined;

  if (!userRow) {
    res.status(401).json({ error: 'User account is inactive or no longer exists.' });
    return;
  }

  const resolvedRoleId = resolveRbacRoleKey(userRow.hrms_role as UserRole);
  req.authUser = {
    id: userRow.id,
    employeeId: userRow.employee_id,
    employeeCode: userRow.employee_code,
    email: userRow.email,
    name: userRow.name,
    phone: userRow.phone,
    department: userRow.department,
    designation: userRow.designation,
    branchId: userRow.branch_id,
    roleId: resolvedRoleId,
    hrmsRole: userRow.hrms_role as UserRole,
  };

  next();
}

export function requireRoles(allowedRoles: RbacRoleId[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.authUser.roleId)) {
      res.status(403).json({
        error: `Forbidden: requires one of [${allowedRoles.join(', ')}] role(s).`,
      });
      return;
    }
    next();
  };
}

export function requirePermission(moduleId: string, action: PermissionAction) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const perms = loadEffectiveRolePermissions();
    const allowed = checkRolePermission(perms, req.authUser.hrmsRole, moduleId, action);
    if (!allowed) {
      res.status(403).json({
        error: `Forbidden: role '${req.authUser.roleId}' lacks '${action}' permission on '${moduleId}'.`,
      });
      return;
    }
    next();
  };
}
