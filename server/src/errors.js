export class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const notFound = (message = 'Not found') => new HttpError(404, 'NOT_FOUND', message);
export const badRequest = (message, code = 'BAD_REQUEST') => new HttpError(400, code, message);

export function sendError(res, status, code, message) {
  res.status(status).json({ error: { code, message } });
}

// Express 4 does not catch rejected promises from async handlers.
export const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const INT_RE = /^[1-9]\d{0,8}$/;

export function parseSlug(value, name = 'slug') {
  if (typeof value !== 'string' || !SLUG_RE.test(value)) throw badRequest(`Invalid ${name}: must be a lowercase slug`, 'INVALID_PARAM');
  return value;
}

export function parsePositiveInt(value, name) {
  if (typeof value !== 'string' || !INT_RE.test(value)) throw badRequest(`Invalid ${name}: must be a positive integer`, 'INVALID_PARAM');
  return Number(value);
}
