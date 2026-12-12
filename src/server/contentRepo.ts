import type { Pool } from 'pg';
import type { ContentBundle } from './contentPipeline';

interface ProjectRow {
  payload: unknown;
}

interface DocRow {
  payload: unknown;
  diagrams: unknown;
}

export class ContentRepository {
  constructor(
    private readonly pool: Pool,
    private readonly tenantId: string
  ) {}

  async count(): Promise<number> {
    const result = await this.pool.query<{ count: string }>('SELECT count(*)::text AS count FROM content_docs WHERE tenant_id = $1', [this.tenantId]);
    return Number(result.rows[0]?.count ?? 0);
  }

  async sync(bundle: ContentBundle): Promise<void> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM content_docs WHERE tenant_id = $1', [this.tenantId]);
      await client.query('DELETE FROM content_projects WHERE tenant_id = $1', [this.tenantId]);
      for (const project of bundle.projects) {
        await client.query(
          'INSERT INTO content_projects (tenant_id, project_id, payload) VALUES ($1,$2,$3::jsonb)',
          [this.tenantId, project.id, JSON.stringify(project)]
        );
      }
      for (const doc of bundle.docs) {
        const diagrams = bundle.diagrams.filter((diagram) => diagram.linkedDocIds.includes(doc.id));
        await client.query(
          'INSERT INTO content_docs (tenant_id, doc_id, project_id, payload, diagrams) VALUES ($1,$2,$3,$4::jsonb,$5::jsonb)',
          [this.tenantId, doc.id, doc.projectId, JSON.stringify(doc), JSON.stringify(diagrams)]
        );
      }
      await client.query(
        "INSERT INTO content_meta (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
        [`generated_at:${this.tenantId}`, bundle.generatedAt]
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async getBundle(): Promise<ContentBundle> {
    const [projects, docs, meta] = await Promise.all([
      this.pool.query<ProjectRow>('SELECT payload FROM content_projects WHERE tenant_id = $1 ORDER BY project_id', [this.tenantId]),
      this.pool.query<DocRow>('SELECT payload, diagrams FROM content_docs WHERE tenant_id = $1 ORDER BY doc_id', [this.tenantId]),
      this.pool.query<{ value: string }>('SELECT value FROM content_meta WHERE key = $1', [`generated_at:${this.tenantId}`]),
    ]);
    return {
      projects: projects.rows.map((row) => row.payload as ContentBundle['projects'][number]),
      docs: docs.rows.map((row) => row.payload as ContentBundle['docs'][number]),
      diagrams: docs.rows.flatMap((row) =>
        Array.isArray(row.diagrams) ? (row.diagrams as ContentBundle['diagrams']) : []
      ),
      generatedAt: meta.rows[0]?.value ?? '1970-01-01T00:00:00.000Z',
    };
  }
}