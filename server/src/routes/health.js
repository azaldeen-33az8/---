import { Router } from 'express';

export default function healthRouter(pool) {
  const r = Router();
  r.get('/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ ok: true, db: true });
    } catch (err) {
      res.status(503).json({ ok: false, db: false, error: { code: 'DB_UNAVAILABLE', message: err.message } });
    }
  });
  return r;
}
