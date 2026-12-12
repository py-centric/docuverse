import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { hash as argonHash, verify as argonVerify } from '@node-rs/argon2';
import type { Pool } from 'pg';

export type Role = 'owner' | 'admin' | 'editor' | 'viewer';

export interface AuthContext {
  userId: string;
  tenantId: string;
  tenantSlug: string;
  tenantName: string;
  email: string;
  role: Role;
  isPlatformAdmin: boolean;
}

export interface AuthedRequest extends Request {
  auth?: AuthContext;
}

const COOKIE = 'pc_session';
const TTL_MS = 8 * 60 * 60 * 1000;

export function newId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(6).toString('hex')}`;
}

export async function hashPassword(password: string): Promise<string> {
  return argonHash(password, { memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 });
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argonVerify(hash, password);
  } catch {
    return false;
  }
}

function tokenHash(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export async function createSession(pool: Pool, userId: string): Promise<string> {
  const token = crypto.randomBytes(32).toString('base64url');
  await pool.query(
    'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1,$2,now() + interval \'8 hours\')',
    [tokenHash(token), userId]
  );
  return token;
}

export async function deleteSession(pool: Pool, token: string): Promise<void> {
  await pool.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash(token)]);
}

function parseCookie(req: Request, name: string): string | null {
  const raw = req.headers.cookie;
  if (!raw) return null;
  for (const part of raw.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

function setCookie(res: Response, token: string, secure: boolean): void {
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: TTL_MS,
  });
}

export async function readSession(pool: Pool, token: string | null): Promise<AuthContext | null> {
  if (!token) return null;
  const result = await pool.query(
    `
      SELECT u.id AS user_id, u.tenant_id, u.email, u.role, u.is_platform_admin,
             t.slug AS tenant_slug, t.name AS tenant_name
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      JOIN tenants t ON t.id = u.tenant_id
      WHERE s.token_hash = $1 AND s.expires_at > now() AND u.disabled = false
    `,
    [tokenHash(token)]
  );
  if (result.rowCount === 0) return null;
  const row = result.rows[0];
  return {
    userId: row.user_id,
    tenantId: row.tenant_id,
    tenantSlug: row.tenant_slug,
    tenantName: row.tenant_name,
    email: row.email,
    role: row.role as Role,
    isPlatformAdmin: Boolean(row.is_platform_admin),
  };
}

function originAllowed(req: Request): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return true;
  const origin = req.header('origin');
  if (!origin) return true;
  const allowed = process.env.APP_URL?.trim();
  if (allowed) {
    try {
      return new URL(origin).origin === new URL(allowed).origin;
    } catch {
      return false;
    }
  }
  const host = req.header('host');
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function requireAuth(pool: Pool) {
  return async (req: AuthedRequest, res: Response, next: NextFunction) => {
    const publicApi =
      req.path === '/api/health' ||
      req.path === '/api/health/readiness' ||
      req.path === '/api/auth/login';
    if (publicApi) return next();
    if (!req.path.startsWith('/api/')) return next();
    if (!originAllowed(req)) {
      res.status(403).json({ error: 'Origin not allowed.' });
      return;
    }
    const auth = await readSession(pool, parseCookie(req, COOKIE));
    if (!auth) {
      res.status(401).json({ error: 'AUTH_REQUIRED' });
      return;
    }
    req.auth = auth;
    return next();
  };
}

export function requireRole(...roles: Role[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.auth) {
      res.status(401).json({ error: 'AUTH_REQUIRED' });
      return;
    }
    if (req.auth.isPlatformAdmin || roles.includes(req.auth.role)) return next();
    res.status(403).json({ error: 'FORBIDDEN' });
    return undefined;
  };
}

const loginAttempts = new Map<string, { count: number; reset: number }>();

export function registerAuthRoutes(
  app: { post: Function; get: Function },
  pool: Pool,
  isProduction: boolean
): void {
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const attempt = loginAttempts.get(ip);
    if (attempt && attempt.reset > now && attempt.count >= 10) {
      res.status(429).json({ error: 'Too many login attempts.' });
      return;
    }
    if (attempt && attempt.reset <= now) loginAttempts.delete(ip);

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) {
      res.status(400).json({ error: 'email and password are required.' });
      return;
    }
    const result = await pool.query(
      'SELECT id, password_hash FROM users WHERE lower(email) = $1 AND disabled = false LIMIT 1',
      [email]
    );
    const user = result.rows[0];
    const valid = user ? await verifyPassword(user.password_hash, password) : false;
    if (!valid) {
      loginAttempts.set(ip, {
        count: (attempt?.count ?? 0) + 1,
        reset: now + 5 * 60 * 1000,
      });
      res.status(401).json({ error: 'INVALID_CREDENTIALS' });
      return;
    }
    loginAttempts.delete(ip);
    const token = await createSession(pool, user.id);
    setCookie(res, token, isProduction);
    const auth = await readSession(pool, token);
    res.json({ ok: true, user: auth });
  });

  app.post('/api/auth/logout', async (req: Request, res: Response) => {
    const token = parseCookie(req, COOKIE);
    if (token) await deleteSession(pool, token);
    res.clearCookie(COOKIE, { path: '/' });
    res.json({ ok: true });
  });

  app.get('/api/auth/me', async (req: AuthedRequest, res: Response) => {
    const auth = await readSession(pool, parseCookie(req, COOKIE));
    if (!auth) {
      res.status(401).json({ error: 'AUTH_REQUIRED' });
      return;
    }
    res.json({ user: auth });
  });


  app.post('/api/auth/password', requireAuth(pool), async (req: AuthedRequest, res: Response) => {
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (newPassword.length < 12) {
      res.status(400).json({ error: 'New password must be at least 12 characters.' });
      return;
    }
    const result = await pool.query('SELECT password_hash FROM users WHERE id = $1', [req.auth?.userId]);
    const valid = result.rows[0]
      ? await verifyPassword(result.rows[0].password_hash, currentPassword)
      : false;
    if (!valid) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    const passwordHash = await hashPassword(newPassword);
    await pool.query('UPDATE users SET password_hash = $1 WHERE id = $2', [
      passwordHash,
      req.auth?.userId,
    ]);
    await pool.query('DELETE FROM sessions WHERE user_id = $1', [req.auth?.userId]);
    const token = await createSession(pool, req.auth!.userId);
    setCookie(res, token, isProduction);
    res.json({ ok: true });
  });

  app.get('/api/admin/users', requireAuth(pool), requireRole('owner', 'admin'), async (req: AuthedRequest, res: Response) => {
    const result = await pool.query(
      'SELECT id, email, role, disabled, created_at FROM users WHERE tenant_id = $1 ORDER BY created_at',
      [req.auth?.tenantId]
    );
    res.json({ users: result.rows });
  });

  app.post('/api/admin/users', requireAuth(pool), requireRole('owner', 'admin'), async (req: AuthedRequest, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = req.body?.role as Role;
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || password.length < 12) {
      res.status(400).json({ error: 'A valid email and a password of at least 12 characters are required.' });
      return;
    }
    if (!['admin', 'editor', 'viewer'].includes(role)) {
      res.status(400).json({ error: 'role must be admin, editor, or viewer.' });
      return;
    }
    try {
      const passwordHash = await hashPassword(password);
      const id = newId('usr');
      await pool.query(
        'INSERT INTO users (id, tenant_id, email, password_hash, role) VALUES ($1,$2,$3,$4,$5)',
        [id, req.auth?.tenantId, email, passwordHash, role]
      );
      res.status(201).json({ ok: true, id, email, role });
    } catch {
      res.status(409).json({ error: 'A user with that email already exists in this tenant.' });
    }
  });

  app.post('/api/admin/users/:id/disable', requireAuth(pool), requireRole('owner', 'admin'), async (req: AuthedRequest, res: Response) => {
    if (req.params.id === req.auth?.userId) {
      res.status(400).json({ error: 'You cannot disable your own account.' });
      return;
    }
    await pool.query('UPDATE users SET disabled = true WHERE id = $1 AND tenant_id = $2', [
      req.params.id,
      req.auth?.tenantId,
    ]);
    await pool.query('DELETE FROM sessions WHERE user_id = $1', [req.params.id]);
    res.json({ ok: true });
  });
}