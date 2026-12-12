---
id: production-readiness
title: Axiom Forge Production Readiness
category: Operations
tags:
  - production
  - security
  - postgres
  - popia
summary: "Internal readiness record. PostgreSQL, PII envelopes, session auth, tenant-scoped RBAC, rate limits, and age confirmation are implemented. Tenant administration UI and backup drills remain open."
order: 9
version: v0.1.0
updated: 2026-12-12
sensitivity: internal
---
# Axiom Forge Production Readiness

Axiom Forge is now an internal multi-tenant production candidate. It runs on Afrihost behind HTTPS with session auth and tenant-scoped RBAC. It is not yet a public multi-tenant platform.

## Implemented in this pass

### PostgreSQL persistence

`migrations/001_init.sql` creates `community_reviews`, `community_comments`, `forum_threads`, `forum_replies`, `content_documents`, and `rate_limits`. The JSON community store and the file-based document store are gone. Writes are transactional.

### PII protection

Author names, review titles, notes, code, forum titles, summaries, and replies are encrypted with a Fernet-compatible AES-128-CBC plus HMAC-SHA256 envelope. Lookup uses SHA-256 blind indexes with a separate pepper. The server refuses to start without `PII_ENCRYPTION_KEY`.

### Authentication and authorization

Session auth gates the application. Tenants, users, sessions, and roles are stored in PostgreSQL. Owner and admin can manage users; owner, admin, and editor can write content. Document upload and delete require the editor role or higher.

### Rate limits and age gate

AI routes are limited to 10 requests per minute per IP. Community writes are limited to 30 per minute per IP. Community writes require `ageConfirmed=true`, and the client asks for explicit 18+ confirmation before posting.

### Operations

- Public `/api/health` and `/api/health/readiness` with database checks.
- HSTS, nosniff, frame denial, permissions policy, and a strict production CSP.
- Graceful shutdown with a 15 second drain.
- Connection pool capped at 10, default 4.
- CI with PostgreSQL service, migrations, typecheck, tests, client build, server build, audit, and dash check.

## Open findings

### AF-P0-01: tenant administration UI

Per-user sessions, tenant scoping, and RBAC are implemented, but tenant and user management is API-only. Add an operator UI for creating users, assigning roles, and disabling accounts.

### AF-P0-02: minors policy needs legal sign-off

The application now enforces an 18+ confirmation, but it does not verify age. If the product intends to serve minors, POPIA section 35 applies and Afrihost shared hosting is not eligible. The decision must be documented and approved.

### AF-P0-03: backup and restore drill

Backup and restore scripts exist in `scripts/backup.sh` and `scripts/restore.sh`. Run an encrypted daily dump to an off-host target, `RPO <= 24h`, `RTO <= 4h`, and record a restore drill per environment.

## Open P1 findings

- Operator delete endpoints exist for reviews, comments, threads, and replies. A moderation UI queue is still missing.
- A `purge-author` endpoint provides a DSAR deletion primitive. Scheduled retention and export remain to be added.
- AI cost is capped per IP, not per user. Add a per-account quota when identity exists.
- Main bundle still exceeds 500 KB. Split the systems and hardware labs.
- LICENSE and SECURITY.md are present. Email verification and abuse reporting remain open.
- No privacy notice for Ollama, GitHub, or community data.

## Release gates

1. PostgreSQL provisioned in cPanel with a least-privilege user.
2. Migrations applied.
3. `PII_ENCRYPTION_KEY` set and the first tenant and owner bootstrapped.
4. HTTPS enforced at Afrihost.
5. Health and readiness polled every 60 seconds.
6. Backup and restore drill recorded.
7. Age policy approved.
8. CI green on GitHub or Forgejo.