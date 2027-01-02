import cors from 'cors';
import express from 'express';
import { AUTH_SECRET, CONTENT_DIR, CORS_ORIGINS, TRUST_PROXY } from './config.js';
import { requireUser, sameOrigin } from './auth/http.js';
import { HttpError, sendError } from './errors.js';
import adminRouter from './routes/admin.js';
import authRouter from './routes/auth.js';
import classesRouter from './routes/classes.js';
import filesRouter from './routes/files.js';
import healthRouter from './routes/health.js';
import quizRouter from './routes/quiz.js';
import questionsRouter from './routes/questions.js';

export function createApp(pool, { contentDir = CONTENT_DIR, secret = AUTH_SECRET, origins = CORS_ORIGINS, trustProxy = TRUST_PROXY } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('json spaces', 0);
  app.set('trust proxy', trustProxy);

  // Login uses cookies, so only our own web origins may read answers. Content-Disposition carries the download name.
  app.use(cors({ origin: origins, credentials: true, exposedHeaders: ['Content-Disposition'] }));
  app.use('/api/admin/users/import', express.json({ limit: '64kb' }));
  app.use(express.json({ limit: '16kb' }));
  app.use(sameOrigin(origins));

  app.use('/api', healthRouter(pool));
  app.use('/api/auth', authRouter(pool, secret));
  app.use('/api/admin', adminRouter(pool));
  app.use('/api/questions', questionsRouter(pool));
  // Everything below is lesson content: students and admins only.
  app.use(['/api/classes', '/api/quiz', '/files'], requireUser(pool));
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
