import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { themes } from './tokens';
import { KEYS, read, readSync, write } from '../lib/storage';

const ThemeContext = createContext(null);

function valid(mode) {
  return mode === 'dark' || mode === 'light' ? mode : null;
}

/** Provides { mode, colors (surface tokens; on-background tokens inside <OnBackground>), surfaceColors, backgroundColors, patternOpacity, blurTint, statusBar, isDark, setMode, toggleTheme, ready }. */
export function ThemeProvider({ children }) {
  const initial = valid(readSync(KEYS.theme));
  const [mode, setModeState] = useState(initial || 'dark');
  const [ready, setReady] = useState(initial != null);

  useEffect(() => {
    if (ready) return;
    let alive = true;
    read(KEYS.theme).then((v) => {
      if (!alive) return;
      if (valid(v)) setModeState(v);
      setReady(true);
    });
    return () => {
      alive = false;
    };
  }, [ready]);

  const setMode = useCallback((m) => {
    if (!valid(m)) return;
    setModeState(m);
    write(KEYS.theme, m);
  }, []);
  const toggleTheme = useCallback(() => {
    setModeState((m) => {
      const next = m === 'dark' ? 'light' : 'dark';
      write(KEYS.theme, next);
      return next;
    });
  }, []);

  const value = useMemo(() => {
    const th = themes[mode];
    const surfaceColors = th.colors;
    const backgroundColors = { ...th.colors, ...th.onBackground };
    return { ...th, surfaceColors, backgroundColors, isOnBackground: false, isDark: mode === 'dark', setMode, toggleTheme, ready };
  }, [mode, setMode, toggleTheme, ready]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}

/**
 * Content drawn directly on the 60% page background: `useTheme().colors` become the theme's onBackground tokens
 * (black / deep-teal text in the light theme). ScreenContainer wraps every screen in it.
 */
export function OnBackground({ children }) {
  const ctx = useTheme();
  const value = useMemo(() => ({ ...ctx, colors: ctx.backgroundColors, isOnBackground: true }), [ctx]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** Content inside a 30% surface (cards, panel): `useTheme().colors` are the surface tokens again. GlassCard uses it. */
export function Surface({ children }) {
  const ctx = useTheme();
  const value = useMemo(() => ({ ...ctx, colors: ctx.surfaceColors, isOnBackground: false }), [ctx]);
  if (!ctx.isOnBackground) return children;
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
