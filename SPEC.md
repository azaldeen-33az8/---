# Al-Farahidi University — AI & Robotics Learning App: Build Spec

This file is the contract between departments. If you must deviate, update this file and say so in your report.

## Goal
A learning app for students of the AI & Robotics department, Al-Farahidi University:
1. Explain simply what AI and robotics are (landing page).
2. Let students study their classes chapter by chapter and test themselves with chapter quizzes.
3. Simplify lectures and reinforce learning.

Only the landing page is public; lessons, quizzes, files and videos need a login (see "Accounts"). Interface is bilingual with an Arabic/English toggle (Arabic = RTL).
Runs on web, iOS and Android from one Expo codebase.

## Repository layout
```
SPEC.md                 this contract
README.md               how to run + instructions for Claude to process classes/
docker-compose.yml      postgres + server + web (static export served)
assets/logo.png         department logo (+ logo-emblem.png, logo-512.png, logo.webp)
classes/<class-slug>/   RAW lecture files dropped by the user (input only)
content/<class-slug>/NN-<chapter-slug>.json   structured chapter content (source of truth)
content/<class-slug>/files/                    generated downloads
db/                     PostgreSQL migrations + seed loader (Database dept)
server/                 Node.js (JavaScript, ESM) + Express API (Backend dept)
tools/docgen/           PPTX + PDF generator from content JSON (Backend dept)
app/                    Expo (React Native + React Native Web, expo-router) (Frontend dept)
legacy/                 the old single-page Study Hub (read-only reference)
```

## The 7 classes (first year) — slugs, names, sort order
| sort | slug | en | ar | icon key |
|---|---|---|---|---|
| 1 | logic | Logic | المنطق | logic |
| 2 | computer-fundamentals | Computer Fundamentals | أساسيات الحاسوب | computer |
| 3 | physics | Physics | الفيزياء | physics |
| 4 | mathematics | Mathematics | الرياضيات | math |
| 5 | arabic-language | Arabic Language | اللغة العربية | arabic |
| 6 | human-rights | Human Rights | حقوق الإنسان | rights |
| 7 | engineering-drawing | Engineering Drawing | الرسم الهندسي | drawing |

## Local environment (this machine)
- PostgreSQL 16 running at `postgresql://alfarabi:alfarabi@localhost:5432/alfarabi` (env `DATABASE_URL`). The `alfarabi` role has CREATEDB, so tests may create `alfarabi_test`.
- Node 22, npm. No Docker daemon available: write docker-compose.yml but test against the local Postgres.
- Chromium + Playwright preinstalled: `require('playwright')` works; never run `playwright install`.
- Ports: API 4000, Expo web dev 8081, static web served 8080.

## Content JSON format (`content/<class-slug>/NN-<chapter-slug>.json`)
Every human-readable string is a bilingual object `{ "en": "...", "ar": "..." }` (called `T` below).
```json
{
  "class": "computer-fundamentals",
  "number": 1,
  "slug": "number-systems",
  "title": T, "summary": T,
  "blocks": [ Block, ... ],
  "quiz": [ Question, ... ]
}
```
Block types (all have `"type"`):
- `heading` { text: T, level: 2|3 }
- `paragraph` { text: T }   — may use `**bold**` inline only
- `list` { ordered: bool, items: [T] }
- `callout` { variant: "tip"|"note"|"warning", text: T }
- `definition` { term: T, text: T }
- `example` { title: T, text: T }
- `table` { headers: [T], rows: [[T]] }
- `code` { language: string, code: string }      (not translated)
- `formula` { text: string, caption?: T }           (plain text, e.g. "E = m·c²")
- `svg` { xml: string, caption?: T }                (inline diagram; must not contain language-specific text, or contain both)
- `image` { src: string (path relative to content/<class>/), alt: T }

Question:
```json
{ "type": "mcq"|"truefalse", "prompt": T, "options": [T], "correct": 0,
  "explanation": T,                       // why the correct answer is correct
  "optionExplanations": [T|null] }        // per option: why it is wrong (null for the correct one)
```
Each chapter has 30 different quiz questions (`content:validate` fails otherwise).
truefalse options are always `[{"en":"True","ar":"صح"},{"en":"False","ar":"خطأ"}]`.

Generated downloads (by tools/docgen) for chapter `NN-slug`:
- `content/<class>/files/NN-slug.pptx`  (bilingual: English and Arabic on every slide, Arabic RTL)
- `content/<class>/files/NN-slug-en.pdf`
- `content/<class>/files/NN-slug-ar.pdf` (RTL, proper Arabic shaping — render via Chromium)

## Database (PostgreSQL) — `db/`
Tables (snake_case, migrations in `db/migrations/NNN_name.sql`, applied by `db/migrate.js` tracking a `schema_migrations` table):
- `classes(id serial pk, slug text unique, name_en, name_ar, icon text, sort_order int)`
- `chapters(id serial pk, class_id fk→classes on delete cascade, number int, slug text, title_en, title_ar, summary_en, summary_ar, blocks jsonb not null, updated_at timestamptz, unique(class_id, number))`
- `quiz_questions(id serial pk, chapter_id fk→chapters on delete cascade, position int, type text check in ('mcq','truefalse'), prompt_en, prompt_ar, options jsonb /*[T]*/, correct_index int, explanation_en, explanation_ar, option_explanations jsonb /*[T|null]*/, unique(chapter_id, position))`
- `chapter_files(id serial pk, chapter_id fk→chapters on delete cascade, kind text check in ('pptx','pdf_en','pdf_ar'), path text /*relative to content/*/, bytes int, unique(chapter_id, kind))`
Seed: `db/seed.js` upserts the 7 classes, then every `content/**/*.json` (validated), its quiz (replace), and any generated files present. Idempotent.
npm scripts at repo root `package.json` (workspaces: db, server, tools/docgen): `db:migrate`, `db:seed`, `content:build` (docgen all), `content:validate`.

## API (server/, Express, ESM JavaScript) — base `http://localhost:4000`
CORS: only the origins in `CORS_ORIGINS`, with cookies. JSON. Errors: `{ "error": { "code": "NOT_FOUND", "message": "..." } }` with proper status.
- `GET /api/health` → `{ ok: true, db: true }`
- `GET /api/classes` → `[{ slug, name: T, icon, chapterCount }]` sorted by sort_order
- `GET /api/classes/:slug` → `{ slug, name: T, icon, chapters: [{ number, slug, title: T, summary: T, questionCount, files: Files }] }`
- `GET /api/classes/:slug/chapters/:number` → `{ class: { slug, name: T }, number, slug, title: T, summary: T, blocks: [Block], files: Files, prev: {number,title}|null, next: {number,title}|null }`
- `GET /api/classes/:slug/chapters/:number/quiz` → `[{ id, type, prompt: T, options: [T] }]` (NO answers)
- `POST /api/quiz/:questionId/check` body `{ choice: int }` → `{ correct: bool, correctIndex, explanation: T, chosenExplanation: T|null }`; 400 on bad choice.
- `GET /files/<class>/<file>` → downloads from content/<class>/files with Content-Disposition attachment.
- `GET /files/<class>/<path>` also serves `image` block sources inline: it looks in `content/<class>/files/<path>` first, then (images only: png/jpg/jpeg/gif/webp/svg) in `content/<class>/<path>`. So `src: "images/x.png"` → `/files/<class>/images/x.png`, `src: "files/x.png"` → `/files/<class>/x.png`. Chapter JSON is never served.
`Files` = `{ pptx: url|null, pdfEn: url|null, pdfAr: url|null }` (absolute URLs built from request host, or relative `/files/...` — be consistent: use relative paths, client prefixes API base).
Config via env: `DATABASE_URL`, `PORT` (4000), `CONTENT_DIR` (../content).

## Frontend (app/, Expo SDK latest stable, expo-router, JavaScript is fine; TypeScript optional)
API base: `process.env.EXPO_PUBLIC_API_URL` default `http://localhost:4000`.

### Themes — 60 / 30 / 10, with a theme switcher
A theme switch (sun/moon icon button next to the language toggle at the bottom of the side panel) toggles two themes; the choice persists (AsyncStorage) and applies instantly. All colours come from theme tokens — no hard-coded colours in components.
- **Dark (default)** — 60% black `#0A0A0B` background · 30% light gray: glass side panel `rgba(220,224,230,0.10)` + border `rgba(220,224,230,0.18)`, cards `rgba(220,224,230,0.06)`, body text `#D6D9DE`, muted `#9AA0A8`, headings `#FFFFFF` · 10% cyan `#0FE6DD` accents only (active nav, buttons, badges, links, focus, quiz correct). Pattern layer opacity 0.075.
- **Light** — 60% cyan `#0FE6DD` background · 30% black: glass side panel `rgba(10,10,11,0.86)`, cards `rgba(10,10,11,0.84)`, top bar/drawer black, with light text inside them (`#D6D9DE`, muted `#A3A9B1`, headings `#FFFFFF`) · 10% light gray `#E6E8EB` accents (active nav, buttons, badges, icons, quiz states). Text placed directly on the cyan (page title, intro, eyebrow, call to action) is black `#0A0A0B` / `#0B3B39` for contrast — use separate `onBackground` tokens for it. Pattern layer opacity 0.2.
- Error state: soft red `#FF6B6B` (dark) / `#B3261E` (light), sparingly.
- **Background pattern**: the aperiodic "hat" monotile tiling over its kite grid (hexagons + spokes), as in the user's reference image. Use the generated asset `assets/pattern-hat.svg` (white strokes; made by `tools/pattern/generate-hat-pattern.mjs`, 2560×1600, slice-scaled) as a fixed full-screen layer behind everything, with the theme's pattern opacity so it is barely visible. On native render it with react-native-svg `SvgXml`/`SvgUri` (or a pre-rendered PNG if performance requires).
- Logo: the AI & Robotics department emblem. `assets/logo.png` = full logo with the cream "AI & ROBOTICS" caption (use on dark/black surfaces only: side panel, slides); `assets/logo-emblem.png` = round emblem only (small sizes such as the phone top bar, app icon, favicon, and next to text on the PDF band). Both have real transparency. In Arabic the side panel shows the Arabic department name under the logo, since the caption is English.
- Font: system; Arabic text uses a font with Arabic glyphs (e.g. `@expo-google-fonts/noto-naskh-arabic` or Cairo).

### Layout
**Visual reference:** `prototype/landing.html` is the approved look for the side panel, pattern and colours (the landing page has since been redesigned, see below) — match it (copy, sizes, icons, both themes and the theme switch, Sense→Think→Act diagram incl. its RTL mirroring) in React Native.

- **Side panel (navbar)**: glassy, full height. Top: logo + "AI & Robotics" / "الذكاء الاصطناعي والروبوتات". Then "Home" and the 7 classes (icon + name, chapter count). Bottom: language toggle (عربي / English). Width ≥ 900px: fixed 280px panel on the start side (left in EN, right in AR). Below 900px: hidden, opened by a hamburger as a slide-in drawer with backdrop; closes on navigate.
- **Landing (`/`)**: the only public page. A robot arm whose camera, controller or motors light up for Sense, Think and Act; AI and robotics compared; six ideas from the lessons and their use in a robot; a short history from Al-Khwarizmi to today. General information only: no class list or lesson links for visitors. Login opens as a panel over this page (`/?login=1`, also reached from `/login`). The side panel exists only for logged-in users.
- **Class page (`/class/[slug]`)**: header (icon, name), grid of chapter cards (number badge, title, summary, question count, file badges). Empty state when no chapters.
- **Chapter page (`/class/[slug]/[chapter]`)**: lesson rendered from blocks with native components (one renderer component per block type, RTL-aware), then a **Downloads** section with three buttons: "Slides (PPTX, AR+EN)", "PDF — English", "PDF — العربية" (disabled with tooltip/label when missing; on web trigger download, on native open via expo-linking/WebBrowser), then the **Chapter Quiz**: one question at a time or full list; on answer, call the check endpoint, show correct/incorrect, the explanation and why the chosen option is wrong; final score with retry. Prev/next chapter navigation.
- Language: i18n dictionary for UI strings; toggling flips `I18nManager`-independent layout using explicit `direction`/row-reverse styles so web and native both work without reload. Persist choice (AsyncStorage).
- Accessibility: touch targets ≥ 44px, labels on buttons, contrast AA.

## Seed content
Convert the two Computer Fundamentals lectures (and their quizzes) from `legacy/index.html` into content JSON (chapters 1 and 2), keeping both languages. Other classes start empty.

## README.md must contain
How to run (docker compose; or local: Postgres + `npm run db:migrate && npm run content:build && npm run db:seed`, `npm --workspace server start`, `cd app && npx expo start`), and a section **"Instructions for Claude: adding chapters"**: the user drops raw lecture files (PDF/PPTX/DOCX) into `classes/<class-slug>/`, one folder per class (one file or subfolder per chapter). Claude must: read every file fully; write a simplified, bilingual `content/<class>/NN-<slug>.json` per chapter following the content format (simplify, add examples/diagrams, keep every examinable fact); write 30 different quiz questions with explanations for every wrong option; run `npm run content:validate`, `npm run content:build`, `npm run db:seed`; commit.

## Accounts

- Roles: `admin` (no device limit, can never be banned) and `student`. Only the admin creates accounts, one by one or from an Excel file read in the browser.
- The first password is temporary: nothing opens until the user has chosen their own.
- A device is a browser with our random `az_device` cookie. IP addresses are recorded, not counted. Private windows and cleared browser data count as new devices.
- A student has 2 devices. The next new device is blocked with a warning and may ask the admin for permission; retrying on it changes nothing. One more new device bans the account until the admin unbans it. Only a correct password counts.
- The admin answers a request with an extra device (limit +1), a swap for an old device, or a refusal.
- Session: random `az_session` cookie, 30 days, stored hashed, checked in the database on every API request.
- Pass: `az_pass`, signed with `AUTH_SECRET`, 10 minutes. `middleware.js` checks it in front of the static lesson files on Vercel, so a ban reaches those files within 10 minutes.
- API: `/api/auth/{login,logout,me,password,device-request}`, `/api/admin/users…`, `/api/admin/events` (`server/src/routes/auth.js`, `admin.js`).
- Secrets, student lists and passwords are never committed.

## Ask me

- Private conversations between one student and the admin, stored in our own database. No other service is involved.
- It looks like a messenger: the chat list beside the open chat from 1080px wide, one at a time below that (`/ask`, `/ask/new`, `/ask/:id`).
- A student opens it from the side panel (under the classes) or from the card under a lecture, which attaches that lecture. From the side panel the student must choose a class and a lecture before sending.
- Students see only their own conversations; somebody else's answers 404. The admin sees all, with the student's name and username (names can repeat, usernames cannot). The sender is always the logged-in account; the app never sends a name.
- 10 new questions a day for each student (Baghdad time) and 50 replies a day. At most 2000 characters each.
- The red number counts conversations with unopened messages from the other side. The admin can close a conversation, reject one that is not about the lectures (the student is told, and it still counts toward the 10), and open either again. Nothing is rejected automatically.
- API: `/api/questions…` (`server/src/routes/questions.js`). Deleting a student deletes their conversations.
