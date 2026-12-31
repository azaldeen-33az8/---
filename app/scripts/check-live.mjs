// Checks a published site as a visitor who is not logged in: lesson data and videos must be refused, login must answer.
// Usage: node app/scripts/check-live.mjs https://the-address        (exit 1 = not protected; behind a proxy: NODE_USE_ENV_PROXY=1)
const base = (process.argv[2] || '').replace(/\/+$/, '');
if (!/^https?:\/\//.test(base)) { console.error('Usage: node app/scripts/check-live.mjs https://the-address'); process.exit(2); }

// [path, expected status, expected error code]
const CHECKS = [
  ['/', 200, null],
  ['/api/auth/me', 401, null],
  ['/api/classes.json', 401, 'LOGIN_REQUIRED'],
  ['/api/%63lasses.json', 401, 'LOGIN_REQUIRED'],
  ['/api/classes/logic/chapters/1.json', 401, 'LOGIN_REQUIRED'],
  ['/api/answers/1.json', 401, 'LOGIN_REQUIRED'],
  ['/video/logic/01.html', 401, 'LOGIN_REQUIRED'],
  ['/files/logic/x.pdf', 401, 'LOGIN_REQUIRED'],
];
const results = await Promise.all(CHECKS.map(async ([path, status, code]) => {
  try {
    const res = await fetch(base + path, { redirect: 'manual', signal: AbortSignal.timeout(20000) });
    const text = await res.text();
    const ok = res.status === status && (!code || text.includes(code));
    return [ok, `${ok ? 'ok  ' : 'FAIL'} ${path} -> ${res.status}${ok ? '' : ` (expected ${status}${code ? ` ${code}` : ''})`}`];
  } catch (e) {
    return [false, `FAIL ${path} -> ${e.cause?.code || e.message}`];
  }
}));
for (const [, line] of results) console.log(line);
const safe = results.every(([ok]) => ok);
console.log(safe ? 'The site is protected by the login.' : 'The site is NOT protected by the login (or could not be checked).');
process.exit(safe ? 0 : 1);
