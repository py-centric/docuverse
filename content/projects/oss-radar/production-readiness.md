---
id: production-readiness
title: OSS Radar Production Readiness
category: Operations
tags:
  - production
  - security
  - postgres
  - audit
summary: "Internal readiness record. OSS Radar is open access with no sign-on. Per-IP rate limits, PostgreSQL audit logs, health probes, and timeouts are implemented. Tenant scoping uses the default tenant until an auth ADR is approved."
order: 9
version: v0.1.0
updated: 2026-12-12
sensitivity: internal
---
# OSS Radar Production Readiness

OSS Radar is now an internal production candidate. It runs on Afrihost behind HTTPS with no application sign-on. Backup drills and a legal review of public exposure remain.

## Implemented in this pass

### Authentication

The application has no sign-on. All data uses the default tenant. Anyone who can reach the host can run policy audits and dispatch webhooks, so host-level network restrictions are mandatory.

### Rate limits

- AI policy audit: 10 per minute per IP.
- GitHub and platform search: 30 per minute per IP.
- Security advisories: 20 per minute per IP.
- Webhook dispatch: 10 per minute per IP.
- Trending: 20 per minute per IP.
- Delivery log reads: 60 per minute per IP.

Limits are stored in PostgreSQL `rate_limits` with an atomic upsert.

### Durable audit

`webhook_deliveries` records every delivered, simulated, and failed webhook with provider, trigger, status, HTTP status, matched count, detail, actor, and timestamp. `audit_events` records policy audit success and failure. `GET /api/webhooks/deliveries` returns the durable log.

### Reliability

- Public `/api/health` and `/api/health/readiness` with database checks.
- Explicit timeouts on GitHub, GitLab, Bitbucket, Codeberg, and rate-limit calls.
- TTL cache for trending, keyed by platform, window, language, and limit.
- Graceful shutdown with a 15 second drain.
- HSTS, nosniff, frame denial, and a CSP limited to self. Google Maps and Places are removed.

### CI

GitHub Actions runs PostgreSQL, migrations, typecheck, tests, client build, server build, audit, and dash checks.

## Open findings

### OR-P0-01: no application authentication

Sign-on was removed at maintainer request. The app must be protected by network policy, a reverse-proxy allowlist, or an accepted auth ADR before public exposure.

### OR-P0-02: backup and restore drill

Backup and restore scripts exist in `scripts/backup.sh` and `scripts/restore.sh`. Run an encrypted daily dump to an off-host target, `RPO <= 24h`, `RTO <= 4h`, and record a restore drill per environment.

### OR-P0-03: legal and privacy notices

Closed. `PRIVACY.md` lists data flows and third-party processors. `LEGAL.md` states that the tool is not legal advice and provides no warranty. Publish both internally and link them from the UI.

## Open P1 findings

- Shortlist, policy, and tags remain browser-local. Multi-device use needs server persistence.
- No UI for the durable audit log beyond the existing delivery log panel.
- Hub links open in OpenStreetMap. A self-hosted openmap_rs tile layer is the next integration.
- No TTL cache for platform search yet. Trending is cached.
- `server.ts` remains a single large module. Split it into routers and services.
- No load test or SLO measurement.
- LICENSE and SECURITY.md are present. Third-party notices remain to be generated.

## Release gates

1. PostgreSQL provisioned with a least-privilege user and migrations applied.
2. Host-level network restriction or reverse-proxy allowlist configured.
3. HTTPS enforced at Afrihost.
4. Health and readiness polled every 60 seconds.
5. Backup and restore drill recorded.
6. Privacy notice, legal disclaimer, and sub-processor list published internally.
7. Hub links and the OpenStreetMap integration verified.
8. CI green on GitHub or Forgejo.