import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { themes } from './tokens';
import { KEYS, read, readSync, write } from '../lib/storage';

const ThemeContext = createContext(null);

function valid(mode) {
  return mode === 'dark' || mode === 'light' ? mode : null;
}

/** Provides { mode, colors, patternOpacity, blurTint, statusBar, isDark, setMode, toggleTheme, ready }. */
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

  const value = useMemo(
    () => ({ ...themes[mode], isDark: mode === 'dark', setMode, toggleTheme, ready }),
    [mode, setMode, toggleTheme, ready],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside <ThemeProvider>');
  return ctx;
}
