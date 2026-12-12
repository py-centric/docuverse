---
id: overview
title: OSS Radar Overview
category: Overview
tags:
  - ospo
  - licensing
  - sbom
  - compliance
summary: "Repository radar for license compliance: trending discovery, cross-platform search, SPDX matrices, SBOM export, advisories, and webhook alerts."
order: 1
version: v0.1.0
updated: 2026-12-12
sensitivity: public
---
# OSS Radar Overview

OSS Radar helps engineering and legal teams decide which open-source projects are safe to adopt. It combines discovery, license analysis, security intelligence, and exportable evidence.

## Capabilities

- Trending discovery across GitHub, GitLab, and Bitbucket.
- Cross-platform search for repositories.
- SPDX license compatibility and copyleft matrices.
- Enterprise adoption policies with risk tolerance profiles.
- CycloneDX and SPDX SBOM export.
- PDF audit reports and CSV exports.
- GitHub and OSV security advisory lookup.
- AI policy audit against an organization policy.
- Slack and Teams webhook alerts.
- Shortlist decisions with notes.

## Architecture in one sentence

A React 19 SPA performs license, SBOM, and PDF work in the browser, while a stateless Express BFF proxies GitHub, GitLab, Bitbucket, Codeberg, OSV, and a local Ollama model, and dispatches webhooks.

## Data honesty

The curated catalog is a snapshot with hand-maintained metadata. Live sync updates stars, forks, issues, and commit age. Bitbucket does not expose stars, so the UI shows `n/a` instead of invented values. GitHub trending is a real crawl of the public trending page. GitLab is ranked by stars among projects active in the window because GitLab has no public trending page.

## Current status

94 tests pass and the production build is clean. The app is an internal production candidate with open access, per-IP rate limits, PostgreSQL audit logs, health probes, and explicit upstream timeouts. Authentication is intentionally absent; protect the host with network policy. Backup drills and hosting notices remain open.