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

## Desktop app

The same React frontend also ships as a Tauri v2 desktop app with an offline local workspace.

```bash
bun run tauri:dev
bun run tauri:build
```

Artifacts:

- `src-tauri/target/release/bundle/deb/Docuverse_1.0.0_amd64.deb`
- `src-tauri/target/release/bundle/appimage/Docuverse_1.0.0_amd64.AppImage`

The desktop build uses `dist-desktop/` so the Afrihost `dist/` output remains independent. It runs in a local owner session, reads the generated content bundle, and does not require PostgreSQL or the Express server.

### Desktop preferences

Open the gear or Preferences button in the top bar. Preferences include:

- Documentation workspace directory, with a native folder picker.
- Documentation clone directory, with a native folder picker.
- HTTPS or SSH clone protocol.
- Preferred command tool (`git` or `gh`) for generated commands.
- Default branch.
- Maximum Markdown files per scan.
- Confirmation before each native clone.
- Offline mode, enabled by default on desktop.
- Optional server enrichment for PostgreSQL content, admin uploads, and tenant features.

Preferences are stored in the Tauri application config directory as `preferences.json`. No telemetry is enabled by default.

### Local Workspace

The **Local Workspace** view scans Markdown roots and lists document titles, relative paths, and sizes. It can scan either the documentation workspace or the clone directory.

Native clone is implemented in Rust:

- Repository slugs are validated as `owner/name`.
- Only `github.com`, `gitlab.com`, `bitbucket.org`, and `codeberg.org` are accepted.
- Git runs without a shell.
- The destination must resolve inside the configured clone directory.
- Existing destinations are refused.
- The optional branch is validated.
- Clone timeout is 300 seconds.
- SSH uses `BatchMode=yes` and does not prompt for credentials.

The web build keeps the server-backed workspace and does not execute Git.

## Project Cockpit and documentation registration

Every project can publish a versioned `docs.manifest.json` at its repository root. The manifest declares:

- Project identity, layer, engagement tier, license posture, version, and sensitivity.
- Entry points for overview, documentation, architecture, API, ADRs, radar, and releases.
- Sources for Markdown, `pc-sitemap.arch/v1` Architecture IR, OpenAPI, ADR registers, and Mermaid.
- Links to Docuverse, OSS Radar, and the pc_sitemap workbench.

The JSON Schema is `docs.manifest.schema.json`. `pc.toml` declares the manifest path:

```toml
[documentation]
manifest = "docs.manifest.json"
docuverse_project = "my-project"
```

Register one project or the full portfolio:

```bash
pc docs:register --manifest ../my-app/docs.manifest.json
pc docs:register:all
```

Registration writes `content/registry/projects.json` and the generated module `src/data/generatedRegistry.ts`. The **Project Cockpit** view then exposes Overview, Architecture, Documentation, API, ADRs, Radar, Releases, and Evidence tabs for every registered project.

The current registry includes Docuverse, Axiom Forge, OSS Radar, AutoSpec SA, Apex View, the PyCentric ADR Evaluator, pc_atlas, and PyCentric AI Core. The registration command reads `.pc_sitemap/arch-ir.json` when present and summarizes nodes, edges, trust zones, and evidence without copying the full graph into the client.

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
bun run build:afrihost
DATABASE_URL=postgres://... PORT=3102 bun run start:prod
```

Use the compiled `dist-server/server.mjs` with the `app.js` Passenger entrypoint on Afrihost. Set `DOCUVERSE_DIST_DIR` only if the built client is not at `./dist`. See `../_production_readiness/07_afrihost_runbook.md`.

## Grafana

The sovereign dashboard is `deploy/sovereign_infra/grafana/dashboards/PyCentric Platform/docuverse.json`. It covers registry coverage, HTTP requests, source status, documents, architecture nodes, API operations, ADR records, native clones, and scan duration.

## Verification

- 97 Bun tests, 96 pass and 1 skip, including ingestion, PostgreSQL content projection, and registry adapter tests.
- 5 Vitest desktop preference tests pass.
- 4 Rust tests pass, including Markdown scanning and a real local Git clone.
- `tsc --noEmit` passes.
- Client, desktop, and server builds pass.
- Tauri `.deb` and AppImage bundles pass.
- `bun audit` reports no vulnerabilities.
- Zero em-dashes and en-dashes.

## Limitations

- Markdown files are the Git-authored source; the runtime content index is PostgreSQL. There is no revision history or per-user attribution.
- Search is client-side.
- API, dependency, git, release, and deployment views are disabled until generated metadata exists.
- Real Sphinx, Zensical, Cargo, and OpenAPI ingestion adapters are not implemented yet.
- The desktop local workspace lists Markdown files but does not yet render them as new portal pages. Use the generated content bundle or the web runtime for rendering.
- Desktop server enrichment requires a reachable Docuverse server and PostgreSQL database.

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
