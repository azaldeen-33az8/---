import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { dict } from './dict';
import { KEYS, read, readSync, write } from '../lib/storage';

const LangContext = createContext(null);

const valid = (l) => (l === 'en' || l === 'ar' ? l : null);

/** Pick the string for `lang` from a bilingual T object { en, ar }; falls back to the other language. */
export function pickT(obj, lang) {
  if (obj == null) return '';
  if (typeof obj === 'string') return obj;
  return obj[lang] ?? obj[lang === 'ar' ? 'en' : 'ar'] ?? '';
}

/** CLDR plural category for an integer count (Arabic: zero/one/two/few/many/other; English: one/other). */
export function pluralCategory(n, lang) {
  const i = Math.abs(Math.trunc(Number(n) || 0));
  if (lang === 'ar') {
    if (i === 0) return 'zero';
    if (i === 1) return 'one';
    if (i === 2) return 'two';
    const m = i % 100;
    if (m >= 3 && m <= 10) return 'few';
    if (m >= 11 && m <= 99) return 'many';
    return 'other';
  }
  return i === 1 ? 'one' : 'other';
}

function resolve(entry, vars, lang) {
  if (entry == null || typeof entry === 'string') return entry;
  // plural object
  return entry[pluralCategory(vars?.count, lang)] ?? entry.other;
}

function interpolate(str, vars) {
  if (!vars) return str;
  return str.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m));
}

export function LanguageProvider({ children }) {
  const initial = valid(readSync(KEYS.lang));
  const [lang, setLangState] = useState(initial || 'en');
  const [ready, setReady] = useState(initial != null);

  useEffect(() => {
    if (ready) return;
    let alive = true;
    read(KEYS.lang).then((v) => {
      if (!alive) return;
      if (valid(v)) setLangState(v);
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, [ready]);

  // Web: keep <html lang/dir> in sync (screen readers, browser text shaping, scrollbars).
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  const setLang = useCallback((l) => {
    if (!valid(l)) return;
    setLangState(l);
    write(KEYS.lang, l);
  }, []);
  const toggleLang = useCallback(() => {
    setLangState((l) => {
      const next = l === 'en' ? 'ar' : 'en';
      write(KEYS.lang, next);
      return next;
    });
  }, []);

  const value = useMemo(() => {
    const isRTL = lang === 'ar';
    const strings = dict[lang];
    const t = (key, vars) => {
      const own = resolve(strings[key], vars, lang);
      return interpolate(own ?? resolve(dict.en[key], vars, 'en') ?? key, vars);
    };
    const tr = (obj) => pickT(obj, lang);
    return {
      lang,
      isRTL,
      ready,
      setLang,
      toggleLang,
      t,
      tr,
      // Direction helpers — layout uses explicit values so web and native flip without a reload.
      dir: isRTL ? 'rtl' : 'ltr',
      textAlign: isRTL ? 'right' : 'left',
      row: 'row', // inside <DirectionRoot> rows already follow the language direction
      rowReverse: 'row-reverse',
      // For arrows/chevrons that should point the other way in RTL.
      flip: isRTL ? [{ scaleX: -1 }] : undefined,
    };
  }, [lang, ready, setLang, toggleLang]);

  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

/** Full language context: { lang, isRTL, dir, textAlign, flip, setLang, toggleLang, t, tr, ready }. */
export function useLang() {
  const ctx = useContext(LangContext);
  if (!ctx) throw new Error('useLang must be used inside <LanguageProvider>');
  return ctx;
}

/** Shorthand: const t = useT(); t('home'); t('chapter', { number: 2 }) */
export function useT() {
  return useLang().t;
}

/** Shorthand: const tr = useTr(); tr(chapter.title)  -> string in current language */
export function useTr() {
  return useLang().tr;
}
