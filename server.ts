import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { metricsText, observe, recordAdrRecords, recordApiOperations, recordArchitectureNodes, recordDocument, recordDocsRender, recordRegistrySource, recordSearch, setRegistryProjects } from './src/server/obs.ts';
import { loadContent } from './src/server/contentPipeline';
import { createPool, databaseReady } from './src/server/db';
import { ContentRepository } from './src/server/contentRepo';
import { loadRegistry } from './src/server/registry';
import { registerAuthRoutes, requireAuth, requireRole, type AuthedRequest } from './src/server/authCore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3102;
const CONTENT_ROOT = process.env.DOCUVERSE_CONTENT_DIR
  ? path.resolve(process.env.DOCUVERSE_CONTENT_DIR)
  : path.resolve(process.cwd(), 'content');
const DIST_ROOT = process.env.DOCUVERSE_DIST_DIR
  ? path.resolve(process.env.DOCUVERSE_DIST_DIR)
  : path.resolve(process.cwd(), 'dist');
const REGISTRY_FILE = path.resolve(process.cwd(), 'content/registry/projects.json');
const ACCESS_USER = process.env.ACCESS_USER?.trim() ?? '';
const ACCESS_PASSWORD = process.env.ACCESS_PASSWORD ?? '';
const ADMIN_TOKEN = process.env.ADMIN_TOKEN?.trim() ?? '';
const MAX_DOCUMENT_BYTES = 1024 * 1024;

function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function secureHeaders(isProduction: boolean) {
  return (_req: express.Request, res: express.Response, next: express.NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    if (isProduction) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
      res.setHeader(
        'Content-Security-Policy',
        [
          "default-src 'self'",
          "script-src 'self'",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob:",
          "font-src 'self' data:",
          "connect-src 'self'",
          "frame-ancestors 'none'",
          "base-uri 'self'",
          "form-action 'self'",
        ].join('; ')
      );
    }
    next();
  };
}

function basicAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (!ACCESS_USER || !ACCESS_PASSWORD) return next();
  const header = req.header('authorization') ?? '';
  if (header.startsWith('Basic ')) {
    try {
      const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
      const index = decoded.indexOf(':');
      const user = decoded.slice(0, index);
      const password = decoded.slice(index + 1);
      if (safeEqual(user, ACCESS_USER) && safeEqual(password, ACCESS_PASSWORD)) {
        return next();
      }
    } catch {
      // Fall through to challenge.
    }
  }
  res.setHeader('WWW-Authenticate', 'Basic realm="Docuverse", charset="UTF-8"');
  res.status(401).send('Authentication required.');
  return undefined;
}

function adminAuth(req: express.Request, res: express.Response, next: express.NextFunction) {
  if (!ADMIN_TOKEN) {
    if (process.env.NODE_ENV === 'production') {
      res.status(503).json({
        error: 'ADMIN_TOKEN is not configured. Admin writes are disabled in production.',
      });
      return;
    }
    return next();
  }
  const provided = req.header('x-admin-token')?.trim() ?? '';
  if (provided && safeEqual(provided, ADMIN_TOKEN)) return next();
  res.status(401).json({ error: 'A valid X-Admin-Token header is required.' });
  return undefined;
}

async function createServer() {
  const app = express();
  app.disable('x-powered-by');
  const isProduction = process.env.NODE_ENV === 'production';
  const pool = createPool();
  const tenantOf = (req: express.Request) =>
    (req as AuthedRequest).auth?.tenantId ?? 'default';
  const tenantRoot = (tenantId: string) =>
    tenantId === 'default' ? CONTENT_ROOT : path.join(CONTENT_ROOT, 'tenants', tenantId);
  const repositoryFor = (req: express.Request) =>
    new ContentRepository(pool, tenantOf(req));

  try {
    const seed = loadContent(CONTENT_ROOT);
    if (seed.projects.length > 0) {
      await new ContentRepository(pool, 'default').sync(seed);
    }
  } catch (error) {
    console.error(
      'Initial content sync failed:',
      error instanceof Error ? error.message : error
    );
  }

  app.use(secureHeaders(isProduction));
  app.use(express.json({ limit: '2mb' }));
  app.use(observe);

  app.get('/metrics', (_req, res) => {
    res.type('text/plain').send(metricsText());
  });

  function relativizeMarkdownPaths(
    registry: ReturnType<typeof loadRegistry>,
  ): ReturnType<typeof loadRegistry> {
    if (!registry) return registry;
    return {
      ...registry,
      projects: registry.projects.map((project) => {
        const root = project.root.endsWith(path.sep)
          ? project.root.slice(0, -path.sep.length)
          : project.root;
        const markdown = project.markdown
          ? {
              ...project.markdown,
              files: project.markdown.files.map((file) => {
                let relativized = file.path;
                try {
                  if (root && file.path.startsWith(root + path.sep)) {
                    relativized = file.path.slice(root.length + path.sep.length);
                  } else if (root && file.path === root) {
                    relativized = '.';
                  }
                } catch {
                  // Leave the path unchanged if relativization fails.
                }
                return { ...file, path: relativized };
              }),
            }
          : project.markdown;
        return { ...project, markdown, root: '.' };
      }),
    };
  }

  app.get('/api/health', async (_req, res) => {
    const db = await databaseReady(pool);
    res.status(db ? 200 : 503).json({
      ok: db,
      db,
      timestamp: new Date().toISOString(),
      contentRoot: CONTENT_ROOT,
    });
  });

  app.get('/api/health/readiness', async (_req, res) => {
    const db = await databaseReady(pool);
    res.status(db ? 200 : 503).json({ ok: db, db, timestamp: new Date().toISOString() });
  });

  app.get('/robots.txt', (_req, res) => {
    res.type('text/plain').send('User-agent: *\nDisallow: /\n');
  });

  app.get('/api/public/content', async (_req, res) => {
    try {
      const bundle = await new ContentRepository(pool, 'default').getBundle();
      const docs = bundle.docs.filter((doc) => doc.sensitivity === 'public');
      const projectIds = new Set(docs.map((doc) => doc.projectId));
      const docIds = new Set(docs.map((doc) => doc.id));
      res.json({
        projects: bundle.projects.filter((project) => projectIds.has(project.id)),
        docs,
        diagrams: bundle.diagrams.filter((diagram) =>
          diagram.linkedDocIds.some((id) => docIds.has(id))
        ),
        generatedAt: bundle.generatedAt,
      });
    } catch {
      res.status(503).json({ error: 'Public content unavailable.' });
    }
  });

  registerAuthRoutes(app, pool, isProduction);

  // Public counters the client increments for telemetry (no session required).
  app.post('/api/metrics/docs-render', (_req, res) => {
    recordDocsRender();
    res.status(204).end();
  });

  app.post('/api/metrics/search', (_req, res) => {
    recordSearch();
    res.status(204).end();
  });

  app.use(requireAuth(pool));

  app.get('/api/registry', async (_req, res) => {
    const registry = loadRegistry(REGISTRY_FILE);
    if (!registry) {
      res.status(404).json({
        error: 'REGISTRY_NOT_FOUND',
        detail: 'Run bun scripts/register-docs.ts to build content/registry/projects.json.',
      });
      return;
    }
    setRegistryProjects(registry.projects.length);
    for (const project of registry.projects) {
      for (const source of project.sources) {
        recordRegistrySource(source.status);
      }
      if (project.architecture) {
        recordArchitectureNodes(project.project.id, project.architecture.nodeCount);
      }
      if (project.openapi) {
        recordApiOperations(project.project.id, project.openapi.operationCount);
      }
      if (project.adrs) {
        recordAdrRecords(project.project.id, project.adrs.total);
      }
      if (project.markdown) {
        recordDocument(project.project.id, project.markdown.totalFiles);
      }
    }
    res.json(relativizeMarkdownPaths(registry));
  });

  app.get('/api/content', async (req, res) => {
    try {
      const tenantId = tenantOf(req);
      const repository = repositoryFor(req);
      if (tenantId !== 'default' && (await repository.count()) === 0) {
        await repository.sync(loadContent(CONTENT_ROOT));
      }
      const bundle = await repository.getBundle();
      for (const project of bundle.projects) {
        const projectDocs = bundle.docs.filter((doc) => doc.projectId === project.id);
        recordDocument(project.id, projectDocs.length);
      }
      res.json(bundle);
    } catch {
      res.status(503).json({ error: 'Content store unavailable.' });
    }
  });

  app.post('/api/admin/content', requireRole('owner', 'admin', 'editor'), async (req, res) => {
    const body = req.body ?? {};
    const projectId = typeof body.projectId === 'string' ? body.projectId.trim() : '';
    const rawFilename = typeof body.filename === 'string' ? body.filename.trim() : '';
    const markdown = typeof body.markdown === 'string' ? body.markdown : '';

    if (!projectId || !rawFilename || !markdown.trim()) {
      res.status(400).json({ error: 'projectId, filename, and markdown are required.' });
      return;
    }
    if (Buffer.byteLength(markdown, 'utf8') > MAX_DOCUMENT_BYTES) {
      res.status(413).json({ error: 'Document exceeds the 1 MB limit.' });
      return;
    }

    const repository = repositoryFor(req);
    const bundle = await repository.getBundle();
    if (!bundle.projects.some((project) => project.id === projectId)) {
      res.status(404).json({ error: `Unknown project "${projectId}".` });
      return;
    }

    const baseName = path.basename(rawFilename).replace(/\.(md|markdown|txt)$/i, '');
    const filename = `${slugify(baseName) || 'document'}.md`;
    const root = tenantRoot(tenantOf(req));
    if (root !== CONTENT_ROOT && !fs.existsSync(root)) {
      fs.mkdirSync(root, { recursive: true });
      fs.cpSync(CONTENT_ROOT, root, { recursive: true, filter: (src) => !src.includes(`${path.sep}tenants`) });
    }
    const projectDir = path.join(root, 'projects', projectId);
    const targetPath = path.join(projectDir, filename);
    if (!targetPath.startsWith(projectDir + path.sep)) {
      res.status(400).json({ error: 'Invalid target path.' });
      return;
    }

    const hasFrontmatter = /^---\s*\n/.test(markdown);
    const title =
      markdown.match(/^#\s+(.+)$/m)?.[1]?.replace(/[#*_`]/g, '').trim() ||
      baseName.replace(/[-_]/g, ' ');
    const prepared = hasFrontmatter
      ? markdown
      : `---\ntitle: "${title.replace(/"/g, '\\"').slice(0, 160)}"\ncategory: "Imported"\ntags:\n  - imported\nsummary: "Imported document."\norder: 50\nversion: v1.0.0\nupdated: ${new Date()
          .toISOString()
          .slice(0, 10)}\nsensitivity: internal\n---\n\n${markdown}`;

    try {
      fs.mkdirSync(projectDir, { recursive: true });
      const tempPath = `${targetPath}.tmp-${process.pid}-${crypto.randomBytes(3).toString('hex')}`;
      fs.writeFileSync(tempPath, prepared, 'utf8');
      fs.renameSync(tempPath, targetPath);
      await repository.sync(loadContent(tenantRoot(tenantOf(req))));
      res.status(201).json({
        ok: true,
        path: path.relative(root, targetPath),
        projectId,
        filename,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to write the document.',
      });
    }
  });

  app.delete('/api/admin/content', requireRole('owner', 'admin', 'editor'), async (req, res) => {
    const projectId = typeof req.query.projectId === 'string' ? req.query.projectId.trim() : '';
    const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    if (!projectId || !id) {
      res.status(400).json({ error: 'projectId and id are required.' });
      return;
    }
    const repository = repositoryFor(req);
    const bundle = await repository.getBundle();
    const doc = bundle.docs.find((item) => item.id === id && item.projectId === projectId);
    if (!doc) {
      res.status(404).json({ error: 'Document not found.' });
      return;
    }
    const root = tenantRoot(tenantOf(req));
    const targetPath = path.resolve(root, doc.path);
    if (!targetPath.startsWith(path.resolve(root) + path.sep)) {
      res.status(400).json({ error: 'Invalid document path.' });
      return;
    }
    try {
      fs.unlinkSync(targetPath);
      await repository.sync(loadContent(tenantRoot(tenantOf(req))));
      res.status(204).end();
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Unable to delete the document.',
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(DIST_ROOT));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(DIST_ROOT, 'index.html'));
    });
  }

  const dbReady = await databaseReady(pool);
  if (!dbReady) {
    console.error('Database is not reachable. Check DATABASE_URL and migrations.');
  }
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Docuverse server listening on http://0.0.0.0:${PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}. Draining connections.`);
    server.close(() => {
      void pool.end().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 15_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

createServer().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});