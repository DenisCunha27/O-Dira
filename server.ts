import express from 'express';
import type { Request, Response } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import driveTokenHandler from './api/drive-token';
import turnCredentialsHandler from './api/turn-credentials';
import pinterestBoardHandler from './api/pinterest-board';

async function startServer(): Promise<void> {
  const app = express();
  const httpServer = http.createServer(app);
  const port = Number(process.env.PORT || 3000);
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const distDir = path.resolve(__dirname, 'dist');

  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.all('/api/drive-token', async (req: Request, res: Response) => {
    await driveTokenHandler(req, res);
  });

  app.all('/api/turn-credentials', async (req: Request, res: Response) => {
    await turnCredentialsHandler(req, res);
  });

  app.all('/api/pinterest-board', async (req: Request, res: Response) => {
    await pinterestBoardHandler(req as never, res as never);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR !== 'true',
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/.*/, (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`O-Dirã server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
