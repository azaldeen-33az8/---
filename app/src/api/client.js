// API client for the Express server (SPEC "API"). All functions return parsed JSON or throw ApiError.

const DEFAULT_BASE = 'http://localhost:4000';

/**
 * Static mode (EXPO_PUBLIC_STATIC_API=1): no server. The data is pre-generated JSON beside the page
 * (scripts/build-static.mjs) and quiz answers are checked in the browser. Used for the hosted test build.
 * window.__AB is the page's own folder, captured by an inline script before the router rewrites the URL.
 */
export const STATIC = process.env.EXPO_PUBLIC_STATIC_API === '1';
const STATIC_BASE = STATIC && typeof window !== 'undefined' && window.__AB ? window.__AB : '/';

export const API_BASE = STATIC
  ? STATIC_BASE.replace(/\/+$/, '')
  : String(process.env.EXPO_PUBLIC_API_URL || DEFAULT_BASE).replace(/\/+$/, '');

/** '/api/classes/x/chapters/1/quiz' -> '<base>api/classes/x/chapters/1/quiz.json' */
const staticUrl = (path) => STATIC_BASE + path.replace(/^\/+/, '').replace(/\/+$/, '') + '.json';

async function staticCheck(questionId, choice) {
  const a = await request(`/api/answers/${encodeURIComponent(questionId)}`);
  const c = Number(choice);
  if (!Number.isInteger(c) || c < 0 || c >= a.optionCount) {
    throw new ApiError('choice out of range', { status: 400, code: 'BAD_REQUEST' });
  }
  return {
    correct: c === a.correct,
    correctIndex: a.correct,
    explanation: a.explanation,
    chosenExplanation: c === a.correct ? null : a.optionExplanations[c] || null,
  };
}

export class ApiError extends Error {
  /**
   * @param {string} message
   * @param {{ status?: number, code?: string, network?: boolean }} info
   *   status 0 + network=true means the server could not be reached.
   */
  constructor(message, { status = 0, code = 'NETWORK', network = false } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.network = network;
  }
  get notFound() {
    return this.status === 404;
  }
}

let onLoginLost = null;
/** AuthProvider registers here: async () => true when the login could be renewed and the request may be repeated. */
export const setLoginLostHandler = (fn) => {
  onLoginLost = fn;
};

/** `live` requests go to the real server even in static mode (login and admin). */
async function request(path, opts = {}) {
  try {
    return await send(path, opts);
  } catch (e) {
    if (opts.live || e.status !== 401 || !onLoginLost || !(await onLoginLost())) throw e;
    return send(path, opts);
  }
}

async function send(path, { method = 'GET', body, signal, timeoutMs = 15000, live = false } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const onAbort = () => ctrl.abort();
  if (signal) {
    if (signal.aborted) ctrl.abort();
    else signal.addEventListener('abort', onAbort);
  }
  let res;
  try {
    res = await fetch(live && STATIC ? path : STATIC ? staticUrl(path) : API_BASE + path, {
      method,
      credentials: 'include',
      headers: body !== undefined ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
  } catch (e) {
    if (signal?.aborted) throw e; // caller cancelled — let it propagate as AbortError
    throw new ApiError(e?.message || 'Network request failed', { network: true });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener?.('abort', onAbort);
  }
  let data = null;
  const text = await res.text();
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    const err = data?.error || {};
    throw new ApiError(err.message || `HTTP ${res.status}`, { status: res.status, code: err.code || 'HTTP_ERROR' });
  }
  return data;
}

const enc = encodeURIComponent;

/** GET /api/health -> { ok, db } */
export const getHealth = (opts) => request('/api/health', opts);

/** GET /api/classes -> [{ slug, name: T, icon, chapterCount }] */
export const getClasses = (opts) => request('/api/classes', opts);

/** GET /api/classes/:slug -> { slug, name, icon, chapters: [{ number, slug, title, summary, questionCount, files }] } */
export const getClass = (slug, opts) => request(`/api/classes/${enc(slug)}`, opts);

/** GET /api/classes/:slug/chapters/:number -> { class, number, slug, title, summary, blocks, files, prev, next } */
export const getChapter = (slug, number, opts) => request(`/api/classes/${enc(slug)}/chapters/${enc(number)}`, opts);

/** GET /api/classes/:slug/chapters/:number/quiz -> [{ id, type, prompt, options }] (no answers) */
export const getQuiz = (slug, number, opts) => request(`/api/classes/${enc(slug)}/chapters/${enc(number)}/quiz`, opts);

/**
 * POST /api/quiz/:id/check { choice } -> { correct, correctIndex, explanation: T, chosenExplanation: T|null }
 * `choice` must be a JSON number (the server rejects strings).
 */
export const checkAnswer = (questionId, choice, opts) =>
  STATIC
    ? staticCheck(questionId, choice)
    : request(`/api/quiz/${enc(questionId)}/check`, { ...opts, method: 'POST', body: { choice: Number(choice) } });

/** Turn a relative `/files/...` URL from a Files object into an absolute URL (null stays null). */
export function fileUrl(relative) {
  if (!relative) return null;
  if (/^https?:\/\//i.test(relative)) return relative;
  return API_BASE + (relative.startsWith('/') ? relative : `/${relative}`);
}

export const api = { getHealth, getClasses, getClass, getChapter, getQuiz, checkAnswer, fileUrl, API_BASE };

// --- login and admin (SPEC "Accounts") ---
const post = (path, body = {}) => request(path, { method: 'POST', body, live: true, timeoutMs: 60000 });

/** -> { username, name, role: 'admin'|'student', mustChange }. Errors: WRONG_LOGIN, TOO_MANY_TRIES, DEVICE_BLOCKED, BANNED */
export const login = (username, password) => post('/api/auth/login', { username, password });
export const getMe = (opts) => request('/api/auth/me', { ...opts, live: true });
export const logout = () => post('/api/auth/logout');
export const changePassword = (current, next) => post('/api/auth/password', { current, next });
export const requestDevice = (username, password, reason) => post('/api/auth/device-request', { username, password, reason });

export const getUsers = (opts) => request('/api/admin/users', { ...opts, live: true });
export const getEvents = (opts) => request('/api/admin/events', { ...opts, live: true });
export const addUser = (user) => post('/api/admin/users', user);
export const importUsers = (rows) => post('/api/admin/users/import', { rows });
/** action: 'ban' | 'unban' | 'password' | 'delete' */
export const userAction = (id, action) => post(`/api/admin/users/${id}/${action}`);
export const removeDevice = (id, deviceId) => post(`/api/admin/users/${id}/devices/${deviceId}/remove`);
/** decision: { action: 'extra' } | { action: 'swap', removeDeviceId } | { action: 'refuse' } */
export const decideRequest = (id, requestId, decision) => post(`/api/admin/users/${id}/requests/${requestId}`, decision);

// --- "Ask me": private conversations between a student and the admin (SPEC "Ask me") ---
/** -> { items: [{ id, classSlug, chapter, status, name, username, text, last, lastAt, answered, unread }], leftToday } (leftToday: null for the admin) */
export const getQuestions = (opts) => request('/api/questions', { ...opts, live: true });
/** -> { count } */
export const getUnread = (opts) => request('/api/questions/unread', { ...opts, live: true });
/** -> { id, classSlug, chapter, status, name, username, messages: [{ id, fromAdmin, text, at }] } */
export const getQuestion = (id, opts) => request(`/api/questions/${enc(id)}`, { ...opts, live: true });
/** lecture: { classSlug, chapter }. Errors: QUESTION_LIMIT, LECTURE_REQUIRED */
export const askQuestion = (text, lecture) => post('/api/questions', { text, ...lecture });
export const replyTo = (id, text) => post(`/api/questions/${enc(id)}/messages`, { text });
export const markSeen = (id, upTo) => post(`/api/questions/${enc(id)}/seen`, { upTo });
/** status: 'open' | 'closed' | 'rejected' (admin only) */
export const setQuestionStatus = (id, status) => post(`/api/questions/${enc(id)}/status`, { status });
