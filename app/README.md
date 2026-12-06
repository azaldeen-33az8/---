# app/ — Expo client (web, iOS, Android)

Expo SDK 58, expo-router (routes in `src/app/`), JavaScript.

```bash
cd app && npm install
npx expo start                      # dev (web on :8081)
npm run export:web                  # static web export -> app/dist
npm run serve:web                   # serve app/dist on :8080 with SPA fallback
EXPO_PUBLIC_API_URL=http://host:4000 npx expo export --platform web   # API base (default http://localhost:4000)
```

## Layout
```
src/app/                    routes (expo-router)
  _layout.js                providers, fonts, pattern layer, AppShell (side panel / drawer), Stack
  index.js                  landing '/'
  class/[slug].js           class page            (placeholder, to be built)
  class/[slug]/[chapter].js chapter page + quiz   (placeholder, to be built)
  +not-found.js
src/theme/                  tokens.js (all colours, dark + light), ThemeProvider (useTheme)
src/i18n/                   dict.js (UI strings en/ar), LanguageProvider (useLang, useT, useTr, pickT)
src/api/                    client.js (one function per endpoint), useFetch, ClassesProvider (useClasses)
src/components/             shared UI — import from 'src/components'
src/hooks/useLayoutMode.js  { width, height, isDesktop (>= 900) }
assets/                     logo.png, pattern-hat.svg (web), pattern-hat.png (native, see scripts/render-pattern.cjs)
```

## Rules for screens
- Colours only from `useTheme().colors` (no hex in components). 60/30/10: background / glass+text / accent.
- Text only through `<Txt>` (Arabic font, alignment and line height are automatic).
- Direction: the whole tree is inside `<DirectionRoot>`, so use `flexDirection: 'row'` and Start/End
  (`marginStart`, `paddingEnd`, `start`, `end`); they flip in Arabic on web and native. Don't use left/right.
  Arrows/chevrons: `<Icon name="chevronRight" mirror={isRTL} />`.
- Wrap every screen in `<ScreenContainer>`; use `useFetch` + `<Loading>` / `<ErrorState onRetry>` / `<EmptyState>`.
- Bilingual content `T = { en, ar }`: `const tr = useTr(); tr(chapter.title)`. UI strings: `const t = useT(); t('key', vars)` — add keys to both languages in `src/i18n/dict.js`.
