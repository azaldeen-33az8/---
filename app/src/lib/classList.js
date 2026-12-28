// Turns the rows of an Excel sheet into students. Finds the columns by their titles (English or Arabic).
const TITLES = {
  username: ['username', 'user', 'user name', 'login', 'account', 'id', 'student id', 'اسم المستخدم', 'المستخدم', 'الحساب', 'الرقم الجامعي', 'رقم الطالب'],
  name: ['name', 'full name', 'fullname', 'student', 'student name', 'الاسم', 'الاسم الكامل', 'اسم الطالب', 'الاسم الثلاثي', 'الاسم الرباعي'],
  password: ['password', 'pass', 'كلمة المرور', 'كلمة السر', 'الرمز', 'رمز الدخول'],
};
const clean = (v) => (v == null ? '' : String(v)).normalize('NFKC').replace(/[\u200e\u200f\u0640]/g, '').replace(/\s+/g, ' ').trim();
const fail = (code) => Object.assign(new Error(code), { code });

/** rows: array of arrays -> [{ name, username, password }]. A list with names only uses the name as the username. */
export function toStudents(rows) {
  const filled = rows.filter((r) => r.some((c) => clean(c)));
  if (!filled.length) throw fail('EMPTY_FILE');
  let head = -1;
  let col = {};
  for (let i = 0; i < Math.min(10, filled.length) && head < 0; i++) {
    const found = {};
    filled[i].forEach((c, k) => {
      const title = clean(c).toLowerCase().replace(/[_-]/g, ' ');
      for (const key of Object.keys(TITLES)) if (found[key] === undefined && TITLES[key].includes(title)) found[key] = k;
    });
    if (found.username !== undefined || found.name !== undefined) {
      head = i;
      col = found;
    }
  }
  if (head < 0) throw fail('NO_USERNAMES');
  const at = (r, key) => (col[key] === undefined ? '' : clean(r[col[key]]));
  const out = filled.slice(head + 1).map((r) => {
    const name = at(r, 'name');
    return { name, username: at(r, 'username') || name, password: at(r, 'password') };
  }).filter((s) => s.username);
  if (!out.length) throw fail('EMPTY_FILE');
  return out;
}

/** Password list for Excel (UTF-8 with BOM so Arabic shows correctly; leading = + - @ made harmless). */
export function toCsv(titles, rows) {
  const cell = (v) => `"${String(v ?? '').replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`;
  return '\ufeff' + [titles, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
}
