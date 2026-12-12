import { Pool } from 'pg';

export function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error('DATABASE_URL is required.');
  }
  return new Pool({
    connectionString,
    max: Math.min(10, Math.max(1, Number(process.env.PG_POOL_MAX) || 4)),
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
    ssl:
      process.env.PGSSLMODE === 'require' || process.env.PGSSL === 'true'
        ? { rejectUnauthorized: false }
        : undefined,
  });
}

export async function databaseReady(pool: Pool): Promise<boolean> {
  try {
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}