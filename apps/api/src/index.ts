import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import multer from 'multer';
import { config } from './config.js';
import { ensureSchema } from './db/index.js';
import { authRouter } from './routes/auth.js';
import { documentsRouter } from './routes/documents.js';
import { chatRouter } from './routes/chat.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  const allowedOrigins = config.corsOrigin.split(',').map((o) => o.trim());
  app.use(
    cors({
      origin: (origin, cb) => {
        if (
          !origin ||
          allowedOrigins.includes(origin) ||
          (process.env.NODE_ENV !== 'production' && /^https?:\/\/[^/]+:3201$/.test(origin))
        ) {
          cb(null, true);
        } else {
          cb(new Error('Not allowed by CORS'));
        }
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/documents', documentsRouter);
  app.use('/api/chat', chatRouter);

  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({ error: 'File exceeds the 25MB limit' });
          return;
        }
        res.status(400).json({ error: err.message });
        return;
      }

      if (err.message === 'Only PDF files are supported') {
        res.status(400).json({ error: err.message });
        return;
      }

      console.error('Unhandled API error:', err);
      res.status(500).json({ error: 'Internal server error' });
    }
  );

  return app;
}

async function start() {
  await ensureSchema();
  const app = createApp();
  app.listen(config.port, () => {
    console.log(`API server listening on http://localhost:${config.port}`);
  });
}

if (process.env.NODE_ENV !== 'test' && !process.argv[1]?.includes('e2e.test')) {
  start().catch((err) => {
    console.error('Failed to start API server:', err);
    process.exit(1);
  });
}
