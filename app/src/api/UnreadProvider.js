import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { usePathname } from 'expo-router';
import { useAuth } from './AuthProvider';
import { getUnread } from './client';

const UnreadContext = createContext({ unread: 0, refreshUnread() {} });
const EVERY_MS = 5 * 60 * 1000; // same rhythm as the login renewal, so an idle page does not keep the database awake

/** How many "Ask me" conversations have something new. Checked on every page change, on return to the app, and every 5 minutes. */
export function UnreadProvider({ children }) {
  const { canStudy, user } = useAuth();
  const path = usePathname();
  const [unread, setUnread] = useState(0);
  const who = canStudy ? user.username : null;

  const refreshUnread = useCallback(() => {
    if (!who) return;
    getUnread().then((r) => setUnread(r.count), () => {}); // the badge is not worth an error message
  }, [who]);

  useEffect(() => {
    if (!who) setUnread(0);
    refreshUnread();
  }, [who, path, refreshUnread]);

  useEffect(() => {
    if (!who) return undefined;
    const timer = setInterval(refreshUnread, EVERY_MS);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refreshUnread());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [who, refreshUnread]);

  const value = useMemo(() => ({ unread: who ? unread : 0, refreshUnread }), [who, unread, refreshUnread]);
  return <UnreadContext.Provider value={value}>{children}</UnreadContext.Provider>;
}

/** { unread, refreshUnread } */
export const useUnread = () => useContext(UnreadContext);
