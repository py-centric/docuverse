---
id: architecture
title: Axiom Forge Architecture
category: Architecture
tags:
  - architecture
  - express
  - react
  - pwa
  - gemini
summary: "React 19 SPA plus an Express BFF: local Ollama AI proxy, GitHub issue cache, community store, document library, and a PWA shell."
order: 2
version: v0.1.0
updated: 2026-12-12
sensitivity: internal
diagramKind: architecture
---
# Axiom Forge Architecture

Axiom Forge is a single-page application with a server-side BFF. The split exists to keep AI and GitHub calls server-side and to centralize persistence logic.

## System topology

```mermaid
flowchart LR
  U[Learner browser] --> S[React 19 SPA]
  S -->|/api/ai/*| G[Ollama local model]
  S -->|/api/foss/issues| H[GitHub Search API]
  S -->|/api/community| C[Community JSON store]
  S -->|/api/content| L[Document library files]
  S --> P[PWA service worker]
  G --> S
```

## Client

`src/App.tsx` owns navigation across seven views: Studio, DSA, Systems, Agentic, Community, Interview, and Library. Progress, streaks, and badges persist in localStorage. The PWA uses `vite-plugin-pwa` with an auto-update service worker and an offline action queue.

## Server

`server.ts` is an Express application with six API route families plus a development-only Vite shim:

- `/api/ai/feedback`, `/api/ai/evaluate-prompt`, `/api/ai/first-principles`, `/api/ai/walkthrough`: local Ollama calls with JSON output and server-side field normalization.
- `/api/foss/issues`: GitHub good-first-issue search with a five minute cache and curated fallback.
- `/api/community/*`: peer reviews, comments, helpful votes, threads, replies, and upvotes.
- `/api/content`: imported document list, read, upload, and delete.
- `/api/market-insights`: curated market and salary reference data.
- `/api/health`: liveness.
- `/@vite/client`: a WebSocket-free shim served only in development.

## Persistence

PostgreSQL stores reviews, comments, threads, replies, content documents, and rate limits. Author names, titles, notes, code, and forum content are encrypted with a Fernet-compatible AES-128-CBC plus HMAC-SHA256 envelope. SHA-256 blind indexes use a separate pepper. Writes run in transactions, and the connection pool is capped.

## Failure modes

- Database unavailable: health and readiness return 503, write routes return 503, and the server logs the failure.
- Ollama and GitHub are external dependencies. AI routes return a stable `AI_UPSTREAM_FAILED` code and log details server-side.
- Sessions use HttpOnly cookies and tenant-scoped RBAC (owner, admin, editor, viewer).
- A failed PII decryption returns `[unreadable]` rather than leaking ciphertext.

## Target state

Add per-user identity, moderation and operator delete, retention and DSAR automation, per-account AI quotas, and automated encrypted backups with a tested restore. Keep the PWA client and the local Ollama proxy shape.