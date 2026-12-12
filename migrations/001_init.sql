CREATE TABLE IF NOT EXISTS content_projects (
  project_id TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS content_docs (
  doc_id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  payload JSONB NOT NULL,
  diagrams JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS content_docs_project_idx ON content_docs (project_id);

CREATE TABLE IF NOT EXISTS content_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);