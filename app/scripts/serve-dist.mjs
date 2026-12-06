// Tiny static server for the web export (app/dist) with SPA fallback — mirrors the nginx config in app/Dockerfile.
// Usage: node scripts/serve-dist.mjs [port=8080] [dir=dist]
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';

const port = Number(process.argv[2] || process.env.PORT || 8080);
const root = resolve(process.argv[3] || new URL('../dist', import.meta.url).pathname);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2', '.webp': 'image/webp',
};

function fileFor(urlPath) {
  let p;
  try {
    p = normalize(decodeURIComponent(urlPath.split('?')[0]));
  } catch {
    return null;
  }
  const abs = join(root, p);
  if (abs !== root && !abs.startsWith(root + sep)) return null;
  for (const c of [abs, abs + '.html', join(abs, 'index.html')]) {
    try {
      if (statSync(c).isFile()) return c;
    } catch {}
  }
  return null;
}

createServer((req, res) => {
  // Same rules as the nginx config in app/Dockerfile: /_expo/ and /assets/ are static-only (404 when missing);
  // every other unknown path — including client routes containing a dot, e.g. /class/x/1.5 — gets the app
  // shell (try_files … /index.html), which renders its own not-found page.
  const path = req.url.split('?')[0];
  const staticOnly = path.startsWith('/_expo/') || path.startsWith('/assets/');
  const f = fileFor(req.url) || (staticOnly ? null : join(root, 'index.html'));
  if (!f) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    return res.end('Not found');
  }
  res.writeHead(200, { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream' });
  createReadStream(f).pipe(res);
}).listen(port, () => console.log(`serving ${root} on http://localhost:${port}`));
