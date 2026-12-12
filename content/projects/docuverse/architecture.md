---
id: architecture
title: Docuverse Architecture
category: Architecture
tags:
  - architecture
  - react
  - express
  - ingestion
summary: "Three layers: Markdown content sources, a build-time parser and optional API, and a React 19 SPA with Mermaid and a search index."
order: 2
version: v1.0.0
updated: 2026-12-12
sensitivity: internal
diagramKind: architecture
---
# Docuverse Architecture

Docuverse separates content authoring from presentation. Markdown is the durable source, typed data is the runtime contract, and React renders the workspace.

## System topology

```mermaid
flowchart LR
  A[Markdown content] --> B[Ingestion parser]
  B --> C[Typed portal data]
  C --> D[React 19 SPA]
  E[Admin upload API] --> A
  D --> F[Search index]
  D --> G[Mermaid diagrams]
  D --> H[Static bundle]
```

## Content pipeline

The parser walks `content/projects/<project>/`. Each project has a `project.md` with identity and version metadata. Every other Markdown file becomes a document. Headings split into sections and subsections, fenced `mermaid` blocks become diagrams, and frontmatter supplies category, tags, summary, and sensitivity.

## Runtime surfaces

- Static build: `bun scripts/ingest-content.ts` writes `src/data/generatedContent.ts`. This is the Afrihost-friendly path with no server.
- Runtime API: `server.ts` exposes `/api/content` and admin upload or delete endpoints. This path is for internal editing and requires an operator token. Runtime reads come from PostgreSQL `content_projects`, `content_docs`, and `content_meta`; admin uploads write the Markdown file and resync the database projection.
- Viewer: React renders documentation, diagrams, stack guides, search, bookmarks, and PDF review. API, dependency, git, release, and deployment views are intentionally disabled until generated metadata exists.

## Data contract

`ProjectRepo`, `DocPage`, and `DiagramItem` from `src/types/docs.ts` are the contract between ingestion and UI. The same types are used for fixture data and generated data, so the viewer does not branch on source.

## Security boundary

The admin API is not a public surface. It requires a session with the owner, admin, or editor role, and the whole portal requires session auth when it carries internal findings. The SPA is marked `noindex` and ships `robots.txt` with a full disallow.