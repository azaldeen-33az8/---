# Al-Farahidi University — AI & Robotics Learning App

A bilingual (English / العربية) study app for first-year students of the AI & Robotics department.
It explains what AI and robotics are, then lets students study each class chapter by chapter, download
slides and PDFs, and test themselves with chapter quizzes. Lessons need a login; the admin creates the accounts.
It runs on web, iOS and Android from one Expo codebase.

`SPEC.md` is the contract for layout, database schema, API, content format and theme. Read it before you change anything.

```
SPEC.md                 the contract between departments
classes/<class-slug>/   RAW lecture files you drop in (input only)
content/<class-slug>/   NN-<chapter-slug>.json  — structured chapter content (source of truth)
content/<class-slug>/files/   generated downloads (.pptx, -en.pdf, -ar.pdf)
db/                     PostgreSQL migrations, seed loader, content validator
server/                 Express API (Node.js, ESM JavaScript) — port 4000
tools/docgen/           PPTX + PDF generator (Playwright/Chromium)
app/                    Expo app (expo-router; web, iOS, Android)
legacy/                 the old single-page Study Hub (read-only reference)
```

Class slugs: `logic`, `computer-fundamentals`, `physics`, `mathematics`, `arabic-language`,
`human-rights`, `engineering-drawing`.

## Running it

### Option A — Docker Compose

Build the downloads on the host first. The server container only seeds the files that already exist in
`content/*/files/`, and it does not ship Chromium.

```bash
npm install
npm run content:build        # needs Playwright + Chromium on the host
docker compose up --build
```

- Web (static Expo export served by nginx): http://localhost:8080
- API: http://localhost:4000 (`/api/health`)
- PostgreSQL: `localhost:5432` (user/password/db `alfarabi`)

When it starts, the server container applies migrations and seeds the database from `./content`.
If the browser reaches the API at a different address, set `EXPO_PUBLIC_API_URL`, e.g.
`EXPO_PUBLIC_API_URL=http://192.168.1.10:4000 docker compose up --build`.

### Option B — Local (no Docker)

Requirements: Node 20+ (22 recommended), PostgreSQL 16, and Chromium + Playwright for `content:build`.

```bash
# 1. Database (create once)
#    createuser -s alfarabi -P   (password: alfarabi) ; createdb -O alfarabi alfarabi
export DATABASE_URL=postgresql://alfarabi:alfarabi@localhost:5432/alfarabi   # this is the default

# 2. Install, migrate, build downloads, seed
npm install
npm run db:migrate && npm run content:build && npm run db:seed

# 3. API on http://localhost:4000
npm --workspace server start          # env: PORT (4000), DATABASE_URL, CONTENT_DIR (../content)

# 4. App (in another terminal)
cd app && npm install
npx expo start                        # press w for web (:8081), or scan the QR code with Expo Go
# EXPO_PUBLIC_API_URL=http://<your-ip>:4000 npx expo start   # when testing on a phone
```

Static web build: `cd app && npm run export:web && npm run serve:web` (serves `app/dist` on :8080).

If port 4000 is already in use, the API exits with a clear message. Start it on another port with
`PORT=4100 npm --workspace server start` and point the app at it with `EXPO_PUBLIC_API_URL`.

### Scripts (repo root)

| Command | What it does |
|---|---|
| `npm run db:migrate` | applies `db/migrations/NNN_*.sql` (tracked in `schema_migrations`) |
| `npm run content:validate` | checks every `content/<class>/NN-*.json` against the content format (exit 1 on errors) |
| `npm run content:build` | generates `files/NN-slug.pptx`, `NN-slug-en.pdf`, `NN-slug-ar.pdf` for every chapter |
| `npm run db:seed` | validates, then upserts classes, chapters, quizzes and generated files (idempotent) |
| `npm --workspace server test` | API integration tests (creates and drops the `alfarabi_test` database) |

Build a single chapter: `npm run content:build -- content/<class>/NN-slug.json`.

## Instructions for Claude: adding chapters

The user drops raw lecture files (PDF / PPTX / DOCX, or images) into `classes/<class-slug>/`.
There is one folder per class (the slugs are listed above), and one file **or** one subfolder per chapter.
When asked to process them, do this for every chapter:

1. **Read every file fully.** Read every page, slide, table, speaker note and figure, not just the first part.
   For PPTX/DOCX, extract the text (for example by unzipping the XML, or with python-pptx / python-docx).
   For PDFs, use a text extractor, and render the pages to images where diagrams or formulas matter.
   Work out the chapter order from the file names or the lecture numbers.
2. **Write `content/<class-slug>/NN-<chapter-slug>.json`** for each chapter. `NN` is the two-digit chapter
   number (`01`, `02`, …) and `<chapter-slug>` is lowercase kebab-case. Both must match the `number` and
   `slug` fields in the file. Follow the content format in `SPEC.md` exactly:
   - Every human-readable string is `{ "en": "...", "ar": "..." }`. Write good Modern Standard Arabic
     (not a word-for-word translation), and keep technical terms in English in brackets where it helps.
   - **Simplify**: use short paragraphs, `list`s, `definition`s for key terms, `callout` tips and warnings,
     and `table`s for comparisons.
   - **Add worked `example`s and diagrams.** Draw diagrams as `svg` blocks with no language-specific text,
     or with both languages, and use `formula` blocks for equations. To use an image, put it in
     `content/<class>/images/` and reference it as `{ "type": "image", "src": "images/<name>.png", "alt": T }`.
   - **Keep every examinable fact**: every definition, list, number, formula and classification from the
     lecture must appear. Simplifying must not drop content.
   - `title` and `summary` are short. `paragraph` text may use `**bold**` and nothing else.
3. **Write 30 different quiz questions** per chapter in `quiz`. Mix `mcq` and `truefalse`, and cover the whole chapter.
   Each question has `correct` (a 0-based index), an `explanation` of why the answer is correct, and
   `optionExplanations` with one entry per option: `null` for the correct option, and a bilingual
   explanation of **why that option is wrong** for every other option. `truefalse` options are always
   `[{"en":"True","ar":"صح"},{"en":"False","ar":"خطأ"}]`.
4. **Validate, build, seed** from the repo root, and fix every error:
   ```bash
   npm run content:validate     # must report 0 errors (30 questions, bilingual strings, image files exist, …)
   npm run content:build        # PPTX + English PDF + Arabic PDF in content/<class>/files/
   npm run db:seed              # loads the chapters, quizzes and files into PostgreSQL
   ```
   Then check the chapter in the app: open the class, the chapter and the quiz, in both languages.
5. **Commit** the new `content/<class>/*.json`, any `content/<class>/images/*`, and the generated
   `content/<class>/files/*`, with a message like `content(<class>): add chapters NN–MM`.
   Leave the raw files in `classes/` unchanged.

Use `content/computer-fundamentals/01-introduction-to-computer.json` as a reference example.

## Login and accounts

Rules are in `SPEC.md` ("Accounts"). Settings are environment variables and never go in this repository:

| Variable | What it is |
|---|---|
| `DATABASE_URL` | PostgreSQL address |
| `AUTH_SECRET` | random text of 32+ characters (`openssl rand -base64 48`); needed for Docker Compose and other servers; optional on Vercel, where the database address is used as the key |
| `ADMIN_INITIAL_PASSWORD` | first password of the admin `AZ-Aldeen`; must be replaced at first login, then this variable can be removed |
| `CORS_ORIGINS` | optional: web addresses that may call the API from another host |

`npm run db:admin` creates the admin; the server and the Vercel build also do it.

After each deploy, `node app/scripts/check-live.mjs https://the-address` checks that visitors without a login get no lessons.

**Vercel:** in the project, open **Storage**, create a **Neon** database and connect it to all environments (this adds `DATABASE_URL`).
Then add `ADMIN_INITIAL_PASSWORD` under **Settings > Environment Variables** and redeploy. The build creates the tables and the admin.
A database made on neon.tech works too: add its address yourself as `DATABASE_URL` (Production and Preview). If it already has an admin account,
`ADMIN_INITIAL_PASSWORD` is not needed.
Without the database every lesson, file and video stays closed and nobody can log in, so a production build without a working database and admin account stops, and Vercel keeps the old live site.
To try the Vercel build locally:
`node app/scripts/build-vercel.mjs && node app/scripts/preview-secure.mjs` (with `DATABASE_URL` and `AUTH_SECRET` set), then open http://localhost:8090.

This repository is public, so lesson content in `content/` and `classes/` can be read on GitHub without a login.
