import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { asyncHandler, badRequest, notFound } from '../errors.js';

const CLASS_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
// Plain file names only: no separators, no leading dot, no "..".
const FILE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,200}$/;

const MIME = {
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.pdf': 'application/pdf',
};

// GET /files/<class>/<file> → content/<class>/files/<file> as an attachment.
export default function filesRouter(contentDir) {
  const root = path.resolve(contentDir);
  const r = Router();

  r.get('/:cls/:file', asyncHandler(async (req, res) => {
    const { cls, file } = req.params; // already URL-decoded by Express
    if (!CLASS_RE.test(cls) || !FILE_RE.test(file) || file.includes('..')) {
      throw badRequest('Invalid file path', 'INVALID_PATH');
    }
    const dir = path.join(root, cls, 'files');
    const abs = path.resolve(dir, file);
    if (path.dirname(abs) !== dir) throw badRequest('Invalid file path', 'INVALID_PATH');

    // Resolve symlinks too, so a link inside files/ cannot point outside content/.
    let real;
    try {
      real = await fs.promises.realpath(abs);
      const st = await fs.promises.stat(real);
      if (!st.isFile()) throw new Error('not a file');
    } catch {
      throw notFound(`File "${cls}/${file}" not found`);
    }
    const realRoot = await fs.promises.realpath(root).catch(() => root);
    if (!real.startsWith(realRoot + path.sep)) throw notFound(`File "${cls}/${file}" not found`);

    const type = MIME[path.extname(file).toLowerCase()];
    if (type) res.type(type);
    await new Promise((resolve, reject) => {
      res.download(real, file, { dotfiles: 'deny' }, (err) => (err && !res.headersSent ? reject(err) : resolve()));
    });
  }));

  return r;
}
