import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { Pool } from 'pg';
import { ContentRepository } from './contentRepo';
import { loadContent } from './contentPipeline';

const DATABASE_URL = process.env.DATABASE_URL;
const maybe = DATABASE_URL ? it : it.skip;
let pool: Pool | null = null;
let repo: ContentRepository | null = null;

before(async () => {
  if (!DATABASE_URL) return;
  pool = new Pool({ connectionString: DATABASE_URL, max: 2 });
  repo = new ContentRepository(pool, 'default');
});

after(async () => {
  if (pool) await pool.end();
});

describe('content repository', () => {
  maybe('syncs the Markdown bundle into PostgreSQL', async () => {
    if (!repo) throw new Error('database unavailable');
    const bundle = loadContent();
    await repo.sync(bundle);
    assert.equal(await repo.count(), bundle.docs.length);
    const loaded = await repo.getBundle();
    assert.equal(loaded.projects.length, bundle.projects.length);
    assert.equal(loaded.docs.length, bundle.docs.length);
    assert.equal(loaded.diagrams.length, bundle.diagrams.length);
    assert.equal(loaded.generatedAt, bundle.generatedAt);
  });
});