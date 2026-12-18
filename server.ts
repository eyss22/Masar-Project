import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { getDb } from './server/db.ts';
import { ensureDemoSeed } from './server/seed.ts';
import { attachAuth, csrfProtection } from './server/security.ts';
import { createAuthRouter } from './server/routes/auth.ts';
import { createAcademicRouter } from './server/routes/academic.ts';
import { createLearningRouter } from './server/routes/learning.ts';
import { createProductivityRouter } from './server/routes/productivity.ts';
import { createAccountRouter } from './server/routes/account.ts';
import { createAdminRouter } from './server/routes/admin.ts';
import { createV1Router } from './server/routes/v1.ts';
import { renderApiDocsHtml } from './server/routes/v1Docs.ts';

export function createMasarApp(customDbPath?: string) {
  const db = getDb(customDbPath);
  ensureDemoSeed(db);

  const app = express();
  app.set('trust proxy', 1);

  // Baseline security headers (no X-Frame-Options to preserve AI Studio iframe preview; use CSP frame-ancestors)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(['/api/admin/books', '/api/admin/resources'], express.json({ limit: '30mb' }));
  app.use(express.json({ limit: '1mb' }));
  app.use(attachAuth(db));
  app.use('/api', csrfProtection);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'masar', timestamp: new Date().toISOString() });
  });

  app.get('/api/docs', (req, res) => {
    const host = String(req.get('x-forwarded-host') || req.get('host') || 'localhost:3000').split(',')[0].trim();
    const proto = String(req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
    const safeHost = host.replace(/[^a-zA-Z0-9.:-]/g, '') || 'localhost:3000';
    const origin = `${proto === 'https' ? 'https' : 'http'}://${safeHost}`;
    res.type('html').send(renderApiDocsHtml(origin));
  });

  app.use('/api/auth', createAuthRouter());
  app.use('/api', createAcademicRouter());
  app.use('/api', createLearningRouter());
  app.use('/api', createProductivityRouter());
  app.use('/api', createAccountRouter());
  app.use('/api/admin', createAdminRouter());
  app.use('/api/v1', createV1Router());

  // Error handler avoiding stack trace leaks
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[MASAR Server Error]', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'internal_server_error' });
    }
  });

  return { app, db };
}

async function startServer() {
  const { app } = createMasarApp();
  const port = Number(process.env.PORT ?? 3000);

  if (process.env.NODE_ENV === 'production') {
    app.use('/api', (_req, res) => {
      res.status(404).json({ error: 'not_found' });
    });
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`MASAR server running on http://0.0.0.0:${port}`);
  });
}

// Start HTTP server only when executed directly (allows importing createMasarApp in integration tests)
const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);
if (isDirectRun) {
  startServer().catch((err) => {
    console.error('Failed to start MASAR server:', err);
    process.exit(1);
  });
}
