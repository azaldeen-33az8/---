import cors from 'cors';
import express from 'express';
import { CONTENT_DIR } from './config.js';
import { HttpError, sendError } from './errors.js';
import classesRouter from './routes/classes.js';
import filesRouter from './routes/files.js';
import healthRouter from './routes/health.js';
import quizRouter from './routes/quiz.js';

export function createApp(pool, { contentDir = CONTENT_DIR } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('json spaces', 0);

  // SPEC: CORS open. Expose Content-Disposition so web clients can read the download name.
  app.use(cors({ origin: '*', exposedHeaders: ['Content-Disposition'] }));
  app.use(express.json({ limit: '16kb' }));

  app.use('/api', healthRouter(pool));
  app.use('/api', classesRouter(pool));
  app.use('/api', quizRouter(pool));
  app.use('/files', filesRouter(contentDir));

  app.use((req, res) => sendError(res, 404, 'NOT_FOUND', `No route for ${req.method} ${req.path}`));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, _next) => {
    if (err instanceof HttpError) return sendError(res, err.status, err.code, err.message);
    if (err.type === 'entity.parse.failed') return sendError(res, 400, 'INVALID_JSON', 'Request body is not valid JSON');
    if (err.type === 'entity.too.large') return sendError(res, 413, 'PAYLOAD_TOO_LARGE', 'Request body too large');
    console.error(`${req.method} ${req.originalUrl}:`, err);
    return sendError(res, 500, 'INTERNAL', 'Internal server error');
  });

  return app;
}
