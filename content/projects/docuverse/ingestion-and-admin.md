---
id: ingestion-and-admin
title: Markdown Ingestion and Admin Uploads
category: Guides
tags:
  - ingestion
  - markdown
  - admin
  - frontmatter
summary: "Markdown with YAML frontmatter is the source of truth. JSON or TypeScript is the compiled runtime artifact. Admins upload Markdown through a token-gated API."
order: 3
version: v1.0.0
updated: 2026-12-12
sensitivity: internal
---
# Markdown Ingestion and Admin Uploads

Docuverse uses Markdown for authoring and a typed artifact for rendering. That split keeps diffs readable and the runtime fast.

## Why Markdown, not JSON, is the source format

JSON is effective as a compiled artifact, not as an authoring format. JSON has no comments, no natural line wrapping, and produces noisy diffs when one paragraph changes. Markdown with YAML frontmatter gives writers headings, lists, tables, fenced code, and Mermaid blocks while keeping metadata structured.

The pipeline is:

1. Authors write `content/projects/<project>/<doc>.md`.
2. `bun scripts/ingest-content.ts` parses frontmatter and headings.
3. The script writes `src/data/generatedContent.ts` as typed `ProjectRepo`, `DocPage`, and `DiagramItem` arrays.
4. The SPA imports the generated module for static hosting.
5. When the admin API is enabled, `/api/content` parses the same Markdown at request time so uploads appear without a rebuild.

## Frontmatter contract

Project files use `id`, `name`, `slug`, `engine`, `language`, `repositoryUrl`, `defaultBranch`, `description`, `maintainers`, `version`, `releasedAt`, `modulesTracked`, and `docCoverage`.

Document files use `id`, `title`, `category`, `tags`, `summary`, `order`, `version`, `updated`, `commit`, `sensitivity`, and optional `diagramKind` or `diagramTitle`.

## Admin upload API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/content` | Read projects, docs, and diagrams |
| `POST` | `/api/admin/content` | Upload or replace a Markdown document |
| `DELETE` | `/api/admin/content` | Delete a document by project and id |
| `GET` | `/api/health` | Liveness check |

`POST /api/admin/content` expects JSON:

```json
{
  "projectId": "docuverse",
  "filename": "deployment.md",
  "markdown": "---\ntitle: Deployment\n---\n# Deployment\n\nBody"
}
```

If the Markdown has no frontmatter, the server generates a minimal block from the first H1 and the filename. Uploads are size-capped and written atomically with a temporary file plus rename.

## Access control

Upload and delete require a session with the owner, admin, or editor role. The portal uses session auth with tenant-scoped RBAC (owner, admin, editor, viewer). Tenant and user administration is API-only for now.

## What is not done yet

The file store is not a database. There is no revision history, no optimistic concurrency control, and no per-user attribution. Before multi-editor use, move content metadata to PostgreSQL or MySQL with an audit table and keep Git as the durable backup.