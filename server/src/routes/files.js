import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { asyncHandler, badRequest, notFound } from '../errors.js';

const CLASS_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// One path segment: no separators, no leading dot, no "..".
const SEGMENT_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,200}$/;
const MAX_SEGMENTS = 8;

const DOWNLOAD_MIME = {
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.pdf': 'application/pdf',
};
// Images referenced by `image` blocks (src is relative to content/<class>/) are served inline.
const IMAGE_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

async function realFile(abs) {
  try {
    const real = await fs.promises.realpath(abs);
    const st = await fs.promises.stat(real);
    return st.isFile() ? real : null;
  } catch {
    return null;
  }
}

/**
 * GET /files/<class>/<path...>
 *  1. content/<class>/files/<path>  — generated downloads (any type; pptx/pdf as attachments).
 *  2. content/<class>/<path>        — fallback for images only (png/jpg/gif/webp/svg), so an
 *     `image` block with src "images/x.png" is reachable at /files/<class>/images/x.png and
 *     src "files/x.png" at /files/<class>/x.png. JSON and other content files are never served.
 * Images are sent inline; everything else as an attachment.
 */
export default function filesRouter(contentDir) {
  const root = path.resolve(contentDir);
  const r = Router();

  r.get('/:cls/*', asyncHandler(async (req, res) => {
    const { cls } = req.params;
    const rest = req.params[0] ?? ''; // already URL-decoded by Express ("%2F" becomes "/")
    const segments = rest.split('/');
    if (
      !CLASS_RE.test(cls) ||
      segments.length > MAX_SEGMENTS ||
      !segments.every((s) => SEGMENT_RE.test(s) && !s.includes('..'))
    ) {
      throw badRequest('Invalid file path', 'INVALID_PATH');
    }
    const rel = segments.join(path.sep);
    const name = segments[segments.length - 1];
    const ext = path.extname(name).toLowerCase();
    const isImage = Object.hasOwn(IMAGE_MIME, ext);

    const classDir = path.join(root, cls);
    const candidates = [path.join(classDir, 'files', rel)];
    if (isImage) candidates.push(path.join(classDir, rel));

    // Resolve symlinks too, so a link cannot point outside content/<class>/.
    const realClassDir = await fs.promises.realpath(classDir).catch(() => null);
    let real = null;
    if (realClassDir) {
      for (const c of candidates) {
        const f = await realFile(c);
        if (f && f.startsWith(realClassDir + path.sep)) { real = f; break; }
      }
    }
    if (!real) throw notFound(`File "${cls}/${segments.join('/')}" not found`);

    if (isImage) {
      res.type(IMAGE_MIME[ext]);
      res.set('Content-Disposition', 'inline');
      res.set('X-Content-Type-Options', 'nosniff');
      // SVGs opened directly must not run scripts on the API origin.
      res.set('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; img-src data:");
      res.set('Cache-Control', 'private, max-age=300');
      await new Promise((resolve, reject) => {
        res.sendFile(real, { dotfiles: 'deny' }, (err) => (err && !res.headersSent ? reject(err) : resolve()));
      });
      return;
    }

    const type = DOWNLOAD_MIME[ext];
    if (type) res.type(type);
    await new Promise((resolve, reject) => {
      res.download(real, name, { dotfiles: 'deny' }, (err) => (err && !res.headersSent ? reject(err) : resolve()));
    });
  }));

  return r;
}
