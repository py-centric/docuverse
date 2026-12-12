---
id: architecture
title: OSS Radar Architecture
category: Architecture
tags:
  - architecture
  - express
  - react
  - ssrf
  - advisories
summary: "Stateless Express BFF for GitHub, GitLab, Bitbucket, Codeberg, OSV, and a local Ollama model, plus a client-side license and SBOM engine."
order: 2
version: v0.1.0
updated: 2026-12-12
sensitivity: internal
diagramKind: architecture
---
# OSS Radar Architecture

OSS Radar keeps sensitive analysis in the browser and uses the server only where secrets, cross-origin calls, or shared state are required.

## System topology

```mermaid
flowchart LR
  U[Operator browser] --> S[React 19 SPA]
  S -->|search, sync, advisories| B[Express BFF]
  B --> GH[GitHub API]
  B --> GL[GitLab API]
  B --> BB[Bitbucket API]
  B --> CB[Codeberg API]
  B --> OSV[OSV.dev]
  B --> AI[Ollama policy audit]
  B --> WH[Slack or Teams webhook]
  S --> SBOM[SBOM and PDF engine]
```

## Client

`src/App.tsx` owns eight workspace views: radar, analytics, license matrix, enterprise copyleft matrix, policy, shortlist, webhooks, and map. Trending discovery is a modal, not a workspace view. Policy, shortlist, tags, workflow state, GitHub preferences, and webhook routing persist in localStorage. Session tokens and webhook URLs stay in memory only.

## Server

`server.ts` is a stateless Express proxy with route families for policy audit, GitHub status and search, cross-platform search, webhook status and dispatch, security advisories, and trending. It holds no database. Delivery logs are client-side.

## Security controls that exist

- Webhook URLs must be HTTPS.
- Localhost and private IP ranges are blocked.
- Redirects are rejected.
- Webhook fetches abort after 8 seconds.
- GitHub token format is validated before use.
- Repo names are validated against a strict `owner/name` pattern.
- Request counts are clamped.

## Security controls added

- There is no application sign-on. Routes are open; data uses the default tenant. Host-level network restrictions are required.
- PostgreSQL rate limits cover AI, search, advisories, webhooks, trending, and delivery logs.
- Server webhook secrets and the server GitHub token are no longer reachable anonymously.
- Security headers and a CSP restrict scripts to self. Google Maps and Places have been removed; hub links open in OpenStreetMap.
- `/api/health` and `/api/health/readiness` check the database.
- All platform search calls use explicit timeouts.
- Webhook deliveries and policy audits persist to PostgreSQL.

## Remaining target state

Add per-user identity and roles, split `server.ts` into routers and services, add a TTL cache for platform search, and expose a full audit log view.