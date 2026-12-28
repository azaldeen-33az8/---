import { createContext, useContext, useMemo } from 'react';
import { getClasses } from './client';
import { useAuth } from './AuthProvider';
import { useFetch } from './useFetch';
import { STATIC_CLASSES } from '../i18n/dict';

const ClassesContext = createContext(null);

/** Loads GET /api/classes once for the whole app (side panel + any screen). */
export function ClassesProvider({ children }) {
  const { canStudy } = useAuth();
  // The class list is part of the lessons: it loads only after login.
  const { data, error, loading, retry } = useFetch(canStudy ? (signal) => getClasses({ signal }) : null, [canStudy]);
  const value = useMemo(() => {
    // Offline fallback: SPEC fixes the 7 classes, so the nav still works when the API is down (no counts).
    const classes = data || (error ? STATIC_CLASSES.map((c) => ({ ...c, chapterCount: null })) : null);
    const bySlug = {};
    (classes || []).forEach((c) => {
      bySlug[c.slug] = c;
    });
    return { classes, bySlug, error, loading, retry };
  }, [data, error, loading, retry]);
  return <ClassesContext.Provider value={value}>{children}</ClassesContext.Provider>;
}

/**
 * { classes, bySlug, loading, error, retry }
 * classes: [{ slug, name: T, icon, chapterCount }] (chapterCount null when using the offline fallback), or null while loading.
 */
export function useClasses() {
  const ctx = useContext(ClassesContext);
  if (!ctx) throw new Error('useClasses must be used inside <ClassesProvider>');
  return ctx;
}
