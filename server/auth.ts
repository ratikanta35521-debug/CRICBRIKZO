import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';

const EPHEMERAL_SIGNING_KEY = crypto.randomBytes(32).toString('hex');
const DEFAULT_ADMIN_HASH =
  'cb2026salt99:4f90f954b64c2fe54c270c511ad718bea33b333aa9f586d134a527d212dff33e';

function getSigningKey(): string {
  return process.env.SESSION_SECRET?.trim() || EPHEMERAL_SIGNING_KEY;
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyScryptHash(password: string, stored: string): boolean {
  const [salt, hexHash] = stored.split(':');
  if (!salt || !hexHash) return false;
  const derived = crypto.scryptSync(password, salt, 32);
  const target = Buffer.from(hexHash, 'hex');
  if (derived.length !== target.length) return false;
  return crypto.timingSafeEqual(derived, target);
}

export function normalizeMobile(raw: string): string {
  const cleaned = raw.replace(/[\s()-]/g, '').trim();
  return cleaned;
}

export function isValidMobile(mobile: string): boolean {
  return /^\+?[0-9]{10,15}$/.test(mobile);
}

export async function verifyAdminPassword(candidate: string): Promise<boolean> {
  if (typeof candidate !== 'string' || candidate.length === 0) return false;

  const envPassword = process.env.ADMIN_PASSWORD?.trim();
  if (envPassword) {
    return timingSafeCompareStrings(candidate, envPassword);
  }

  const res = await db.execute({
    sql: `SELECT value FROM site_settings WHERE key = 'admin_password_hash'`,
    args: [],
  });
  const storedHash = res.rows[0]?.value ? String(res.rows[0].value) : DEFAULT_ADMIN_HASH;
  return verifyScryptHash(candidate, storedHash);
}

export interface AuthUserSummary {
  id: number;
  name: string;
  mobile: string;
  isAdmin: boolean;
  createdAt?: string;
}

export interface SessionTokenPayload {
  role: 'admin' | 'user';
  userId?: number;
  name?: string;
  mobile?: string;
  isAdmin: boolean;
  iat: number;
  exp: number;
}

function signPayload(payloadObj: SessionTokenPayload): string {
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningKey()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function issueAdminToken(): string {
  return signPayload({
    role: 'admin',
    isAdmin: true,
    iat: Date.now(),
    exp: Date.now() + 1000 * 60 * 60 * 12,
  });
}

export function issueUserToken(user: AuthUserSummary): string {
  return signPayload({
    role: user.isAdmin ? 'admin' : 'user',
    userId: user.id,
    name: user.name,
    mobile: user.mobile,
    isAdmin: user.isAdmin,
    iat: Date.now(),
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
  });
}

export function verifySessionToken(token: string): SessionTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSigningKey())
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as SessionTokenPayload;
    if (typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function verifyAdminToken(token: string): boolean {
  const session = verifySessionToken(token);
  return Boolean(session && (session.role === 'admin' || session.isAdmin));
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Invalid or expired session' });
    return;
  }

  // Passcode-based admin token (no userId)
  if (session.role === 'admin' && !session.userId) {
    next();
    return;
  }

  // User account token: verify live is_admin flag in Turso DB
  if (session.userId) {
    try {
      const row = await db.execute({
        sql: `SELECT is_admin FROM users WHERE id = ?`,
        args: [session.userId],
      });
      if (row.rows.length > 0 && Number(row.rows[0].is_admin) === 1) {
        next();
        return;
      }
    } catch {
      res.status(500).json({ error: 'Failed to verify admin privileges' });
      return;
    }
  }

  res.status(403).json({ error: 'Admin privileges required' });
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  return authHeader.slice(7).trim() || null;
}
