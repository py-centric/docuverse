---
id: trending-and-search
title: Trending and Search
category: Guides
tags:
  - trending
  - search
  - github
  - gitlab
  - bitbucket
summary: "Trending sources, search routes, cache behavior, and the gh CLI token fallback, including the honest limits of each platform."
order: 3
version: v0.1.0
updated: 2026-12-12
sensitivity: internal
---
# Trending and Search

OSS Radar discovers repositories through a unified trending route, per-platform search, and local scripts.

## Trending API

`GET /api/trending?platform=github|gitlab|bitbucket&window=daily|weekly|monthly&language=&limit=`

Responses are cached for 10 minutes per filter. The payload includes `sourceLabel`, an optional `notice`, and mapped `Repository` records.

## Platform behavior

### GitHub

The server fetches `https://github.com/trending/{language}?since={window}` and parses the public HTML. It extracts repository path, description, language, total stars, forks, topics, and stars gained in the window. No token is required for the page.

### GitLab

The server calls the public projects API with `order_by=star_count`, `sort=desc`, and a `last_activity_after` window. GitLab has no public trending page, so the feed is labeled as active popular projects, not a platform trending list.

### Bitbucket

Bitbucket Cloud has no global trending endpoint and no public star counts. The feed reads public workspace repositories from `BITBUCKET_WORKSPACES` (default `atlassian`), sorts by recent activity, and shows `n/a` for stars. This limit is disclosed in the UI.

## Search

`GET /api/platforms/search?platform=...&q=...&per_page=...` proxies GitHub, GitLab, Bitbucket, and Codeberg. GitHub benefits from a token. The client search modal also searches the local tracked catalog instantly.

## Scripts

```bash
bun scripts/webcrawler/trending.ts --platform github --window daily --limit 10
bun scripts/webcrawler/trending.ts --platform gitlab --language fastapi
bun scripts/webcrawler/search.ts --platform gitlab --q fastapi
BITBUCKET_WORKSPACES=atlassian bun scripts/webcrawler/trending.ts --platform bitbucket
bun scripts/webcrawler/gh-token.ts
```

Taskfile shortcuts: `task trending`, `task trending:gitlab`, `task trending:bitbucket`, `task trending:all`, `task search PLATFORM=github QUERY=rust`, and `task gh:token`.

## Token resolution

1. `X-GitHub-Token` request header from the session.
2. `GITHUB_TOKEN` environment variable.
3. `gh auth token` from the logged-in GitHub CLI, cached for five minutes.

The active source is reported by `GET /api/github/status`. Tokens are never written to localStorage.