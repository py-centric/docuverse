---
id: deployment
title: Docuverse Deployment
category: Operations
tags:
  - deployment
  - afrihost
  - afrihost
  - static
summary: "Two deployment shapes: a static Afrihost build with no server, or an internal Node runtime with admin upload behind session auth and RBAC."
order: 4
version: v1.0.0
updated: 2026-12-12
sensitivity: internal
---
# Docuverse Deployment

Docuverse supports a static shape and an internal runtime shape. Choose based on whether admins must upload content without a rebuild.

## Static shape

Use this for a read-only portal.

```bash
pc install
pc build
bun scripts/ingest-content.ts
```

Upload `dist/` to `public_html/docatlas` on Afrihost. Add the `.htaccess` from the production-readiness folder with HSTS, nosniff, frame-ancestors, and immutable asset caching. Serve it over Afrihost HTTPS with a valid certificate.

Because the build imports generated content, any content change requires a rebuild. That is acceptable for a gated internal portal and is the lowest-risk deployment.

## Internal runtime shape

Use this when admins upload Markdown through the UI.

```bash
DATABASE_URL=postgres://... PORT=3102 bunx tsx server.ts
```

The server serves `dist/` in production and proxies Vite in development. It syncs `content/` into PostgreSQL on startup and after admin uploads, then serves `/api/content` from the database. Uploads write Markdown to disk and resync the projection.

Requirements:

- Session auth with tenant-scoped RBAC.
- The first tenant and owner bootstrapped.
- The first tenant and owner bootstrapped with strong credentials.
- Encrypted daily backups of `content/` to an off-host backup target.
- SSH plus rsync deployment to timestamped release directories, with a symlink flip and Passenger restart.

## Environment variables

| Variable | Purpose |
|---|---|
| `PORT` | Listen port, default 3102 in the Taskfile |
| `DATABASE_URL` | PostgreSQL connection string |


| `DOCUVERSE_CONTENT_DIR` | Optional content root override |
| `DATABASE_URL` | PostgreSQL connection string, required |
| `NODE_ENV` | `production` serves `dist/` |

## Health and rollback

`GET /api/health` is public and returns a timestamp. Poll it every 60 seconds from the sovereign monitor. Roll back by flipping the release symlink and restarting Passenger. Content lives outside the release directory so a rollback does not lose uploads.