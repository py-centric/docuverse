---
id: overview
title: Docuverse Overview
category: Overview
tags:
  - docuverse
  - portal
  - documentation
summary: "Docuverse is a static-first documentation portal with build-time Markdown ingestion, an optional admin upload API, and a React 19 viewer."
order: 1
version: v1.0.0
updated: 2026-12-12
sensitivity: public
---
# Docuverse Overview

Docuverse is the documentation surface for the PyCentric FOSS intake portfolio. It presents project documentation, API references, architecture diagrams, dependency graphs, git history, releases, and deployments in one workspace.

## Why it exists

The three applications in this intake (Docuverse, Axiom Forge, and OSS Radar) each have different runtime models. A shared portal gives reviewers one place to compare architecture, security posture, and deployment plans without reading three repositories.

## Operating model

Docuverse is static-first. Markdown files under `content/projects/` are the source of truth. The ingestion script converts them into typed portal data at build time. When the admin API is enabled, uploaded Markdown is parsed at request time and served through `/api/content`, so edits appear after a refresh without a rebuild.

## Key capabilities

- Build-time Markdown ingestion with YAML frontmatter.
- Admin upload and delete endpoints gated by an operator token.
- Documentation reader with table of contents, reading progress, and speech narration.
- Mermaid architecture diagrams extracted from fenced blocks.
- Search index generated from ingested documents and diagrams.
- Dark mode, reading layouts, bookmarks, and PDF review.
- Admin upload and delete for Markdown sources.

API, dependency, git, release, and deployment views remain in the codebase but are disabled until generated metadata is available.

## Current status

The portal has a public documentation preview for overview pages. Full production-readiness reports contain exploitable findings, so internal pages require session auth and tenant-scoped RBAC on Afrihost HTTPS with `noindex` enforced. This document is marked `sensitivity: internal` and must not be redistributed.