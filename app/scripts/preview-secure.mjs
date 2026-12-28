// Runs the Vercel build (app/dist) locally the way Vercel does: middleware.js, then api/server.js, then static files.
// Usage: DATABASE_URL=... AUTH_SECRET=... node app/scripts/preview-secure.mjs [port=8090]
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import api from '../../api/server.js';
import middleware from '../../middleware.js';

const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf', '.ico': 'image/x-icon', '.pdf': 'application/pdf', '.mp3': 'audio/mpeg' };
const file = (p) => { try { const s = statSync(p); return s.isFile() ? s : null; } catch { return null; } };

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const stop = await middleware(new Request(url, { headers: { cookie: req.headers.cookie || '' } }));
  if (stop) {
    res.writeHead(stop.status, Object.fromEntries(stop.headers));
    return res.end(await stop.text());
  }
  if (/^\/api\/(auth|admin)\//.test(url.pathname)) return api(req, res);
  let f = path.join(DIST, path.normalize(decodeURIComponent(url.pathname)));
  if (!f.startsWith(DIST)) return res.writeHead(400).end();
  let st = file(f);
  if (!st) {
    if (/^\/(api|files|video|_expo|assets)\//.test(url.pathname)) return res.writeHead(404).end('Not found');
    f = path.join(DIST, 'index.html');
    st = file(f);
  }
  const head = { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'accept-ranges': 'bytes' };
  const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  if (m) {
    const start = Number(m[1]); const end = m[2] ? Number(m[2]) : st.size - 1;
    res.writeHead(206, { ...head, 'content-range': `bytes ${start}-${end}/${st.size}`, 'content-length': end - start + 1 });
    return createReadStream(f, { start, end }).pipe(res);
  }
  res.writeHead(200, { ...head, 'content-length': st.size });
  return createReadStream(f).pipe(res);
}).listen(Number(process.argv[2]) || 8090, () => console.log('secure preview ready'));
