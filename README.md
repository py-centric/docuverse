Public overview page is available at `/`. Use Sign in for the RBAC workspace.

# Docuverse (DocAtlas)

Internal documentation portal for the PyCentric FOSS intake: Docuverse, Axiom Forge, and OSS Radar.

## What changed in this pass

- Markdown with YAML frontmatter is the content source of truth.
- A build-time ingestion script generates typed portal data.
- An optional Express runtime serves `/api/content` from PostgreSQL and handles admin upload or delete.
- The portal is access-gated, `noindex`, and marked internal.
- Mermaid and Markdown rendering are sanitized with DOMPurify.
- Heavy views are lazy loaded.
- Apache-2.0 license, security policy, and third-party notices are present.

## Quick start

```bash
pc install
pc bootstrap        # create the first tenant and owner
pc dev              # http://127.0.0.1:3102
pc test --mode fast # bun test
pc ingest           # regenerate src/data/generatedContent.ts
pc build            # client build
pc build:server     # compiled server for Passenger
```

`pc` reads `pc.toml` and delegates to `Taskfile.yml`.

## Content format

Markdown plus YAML frontmatter, not JSON, is the authoring format. JSON and TypeScript are generated artifacts.

```text
content/projects/<project>/
  project.md          project identity and version
  overview.md         frontmatter plus Markdown body
  architecture.md     H2 sections, H3 subsections, mermaid fences
```

`bun scripts/ingest-content.ts` walks the tree, extracts headings, Mermaid blocks, tags, summaries, and diagrams, then writes `src/data/generatedContent.ts`.

## Admin uploads

Open **Admin** in the sidebar, choose a project, and upload one or more `.md` files or paste Markdown. The runtime writes to `content/projects/<project>/` atomically and invalidates its cache.

API:

| Method | Path | Auth |
|---|---|---|
| `GET` | `/api/content` | Access gate |
| `POST` | `/api/admin/content` | Session, owner/admin/editor |
| `DELETE` | `/api/admin/content?projectId=&id=` | Session, owner/admin/editor |
| `GET` | `/api/health` | Public |

## Environment

| Variable | Purpose |
|---|---|
| `TENANT_NAME`, `TENANT_SLUG`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Bootstrap only: create the first tenant and owner |

| `DATABASE_URL` | PostgreSQL connection string for the content projection |
| `DOCUVERSE_CONTENT_DIR` | Optional content root override. |
| `PORT` | Defaults to 3102 in the Taskfile. |
| `NODE_ENV` | `production` serves `dist/` and enables strict CSP. |

Access is session-based with tenant-scoped RBAC. Create the first owner with the bootstrap script, then add users through the admin API.

## Deployment

Static shape:

```bash
bun scripts/ingest-content.ts
bun run build
# runtime
DATABASE_URL=postgres://... bun scripts/migrate.ts
```

Upload `dist/` to `public_html/docatlas`. The `public/.htaccess` file adds HSTS, CSP, nosniff, frame denial, immutable asset caching, and SPA fallback.

Internal runtime shape:

```bash
DATABASE_URL=postgres://user:pass@host:5432/docuverse \
DATABASE_URL=postgres://... PORT=3102 bunx tsx server.ts
```

Use the compiled `dist-server/server.mjs` with the `app.js` Passenger entrypoint on Afrihost. See `../_production_readiness/07_afrihost_runbook.md`.

## Verification

- 94 tests pass, including ingestion and PostgreSQL content projection tests.
- `tsc --noEmit` passes.
- Client and server builds pass.
- `bun audit` reports no vulnerabilities.
- Zero em-dashes and en-dashes.

## Limitations

- Markdown files are the Git-authored source; the runtime content index is PostgreSQL. There is no revision history or per-user attribution.
- Search is client-side.
- API, dependency, git, release, and deployment views are disabled until generated metadata exists.
- Real Sphinx, Zensical, Cargo, and OpenAPI ingestion adapters are not implemented yet.

## License

Apache-2.0. Built by PyCentric. Internal use only.
## Quality gates

- `task tea` runs the Tea HTTP smoke contract in `tests/tea/smoke.tea`.
- `task cordon` validates `.cordon.toml`.
- `sut.yaml` scopes the Tea HTTP allowlist.

## Team and security

- Team & Roles view for owner and admin users.
- Self-service password change at `POST /api/auth/password`.
- Install `deploy/backup.cron.example` for daily encrypted PostgreSQL backups.
