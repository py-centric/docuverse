---
id: document-library
title: Document Library and Docuverse Imports
category: Guides
tags:
  - library
  - docuverse
  - markdown
  - upload
summary: "Admins and learners import Docuverse Markdown exports. Files are parsed for title, headings, and word count, stored atomically, and rendered with DOMPurify."
order: 3
version: v0.1.0
updated: 2026-12-12
sensitivity: internal
---
# Document Library and Docuverse Imports

The Document Library turns Docuverse exports into course reading material without a second authoring system.

## Workflow

1. In Docuverse, open a page and choose **Export Offline .md**.
2. In Axiom Forge, open **Document Library** (`Alt+7`).
3. Drop the file or choose **Import markdown**.
4. Read the rendered document, or delete it when it is retired.

## API

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/content` | List summaries with title, headings, word count, and excerpt |
| `GET` | `/api/content/:id` | Read the full Markdown document |
| `POST` | `/api/content` | Import `{ markdown, originalName, tags }` |
| `DELETE` | `/api/content/:id` | Delete a document |

When `CONTENT_UPLOAD_TOKEN` is set, `POST` and `DELETE` require an `X-Upload-Token` header.

## Storage and validation

Each document is written to the PostgreSQL `content_documents` table. The id is a slug plus a timestamp and random suffix. Reads and deletes validate the id against a strict pattern. Markdown is limited to 512 KB and the Express JSON body limit is 2 MB. Upload and delete require a session with the owner, admin, or editor role.

The server extracts the first H1 as the title, collects headings, counts words, and builds a short excerpt. The client renders Markdown with `marked` and sanitizes the HTML with DOMPurify.

## Test coverage

`src/server/contentStore.test.ts` covers metadata extraction, save/list/read/delete, empty and oversized input rejection, and path traversal rejection. The suite runs under `bun test`.

## Limitations

The store is relational but it does not track authorship, revisions, or concurrent edit conflicts. Before team-wide use, add a revision table and optimistic concurrency. Keep the raw Markdown in Git as a durable backup.