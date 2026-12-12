---
id: overview
title: Axiom Forge Overview
category: Overview
tags:
  - elearning
  - academy
  - react
  - gemini
summary: "A first-principles coding academy with AI feedback, interactive visualizers, peer review, offline PWA mode, and a document library that imports Docuverse Markdown."
order: 1
version: v0.1.0
updated: 2026-12-12
sensitivity: public
---
# Axiom Forge Overview

Axiom Forge teaches systems programming and computer science first principles across Rust, Python, Go, Dart, C++, Java, Scala, and Julia. It combines lessons, exercises, visualizers, and AI feedback in one workspace.

## Learning surfaces

- Coding Studio with language-specific challenges and AI review.
- DSA and Big O lab with stack, heap, and complexity visualizers.
- Systems and infrastructure lab covering operating systems, networking, Tor, FOSS licensing, and blockchain fundamentals.
- Agentic and prompt engineering lab with evaluation scoring.
- Peer review and community forum.
- Interview preparation and quick quizzes.
- Document Library for imported Docuverse reading material.
- Offline PWA mode with a queued action sync.

## Technical shape

The client is React 19 with Vite, Tailwind CSS v4, and Motion. The server is an Express BFF that proxies a local Ollama model, caches GitHub good-first-issue searches, persists community data, and stores imported documents. The app is installable as a PWA and caches fonts and assets.

## Audience and data

The product targets motivated learners, including career switchers and early-career engineers. Community features collect display names, free-text notes, and code snippets. That is standard personal information under POPIA and must be encrypted and retained under an approved policy before public launch.

## Current status

The app has a public marketing overview plus an authenticated RBAC workspace with 30 passing tests, PostgreSQL persistence, Fernet PII encryption, session auth, tenant-scoped RBAC, per-IP rate limits, an 18+ confirmation gate, and health probes. Tenant administration UI and backup drills remain.