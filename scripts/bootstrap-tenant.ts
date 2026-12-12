#!/usr/bin/env bun
/**
 * Creates a tenant and an owner user. Idempotent on tenant slug.
 * Required env: TENANT_NAME, TENANT_SLUG, ADMIN_EMAIL, ADMIN_PASSWORD (12+ chars)
 * Optional: ADMIN_NAME, DATABASE_URL
 */
import { Pool } from 'pg';
import { hashPassword, newId } from '../src/server/authCore';

const url = process.env.DATABASE_URL?.trim();
if (!url) {
  console.error('DATABASE_URL is required.');
  process.exit(1);
}
const tenantName = process.env.TENANT_NAME?.trim();
const tenantSlug = process.env.TENANT_SLUG?.trim().toLowerCase();
const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD ?? '';
if (!tenantName || !tenantSlug || !email || password.length < 12) {
  console.error('TENANT_NAME, TENANT_SLUG, ADMIN_EMAIL, and ADMIN_PASSWORD (12+ chars) are required.');
  process.exit(1);
}

const pool = new Pool({ connectionString: url, max: 2 });
try {
  const tenantId = newId('ten');
  await pool.query(
    'INSERT INTO tenants (id, name, slug) VALUES ($1,$2,$3) ON CONFLICT (slug) DO NOTHING',
    [tenantId, tenantName, tenantSlug]
  );
  const tenant = await pool.query('SELECT id FROM tenants WHERE slug = $1', [tenantSlug]);
  const id = tenant.rows[0].id as string;
  const passwordHash = await hashPassword(password);
  const userId = newId('usr');
  await pool.query(
    `INSERT INTO users (id, tenant_id, email, password_hash, role)
     VALUES ($1,$2,$3,$4,'owner')
     ON CONFLICT (tenant_id, lower(email)) DO NOTHING`,
    [userId, id, email, passwordHash]
  );
  console.log(`tenant=${tenantSlug} owner=${email}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await pool.end();
}