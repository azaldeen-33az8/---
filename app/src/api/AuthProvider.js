import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { getMe, login as apiLogin, logout as apiLogout, setLoginLostHandler } from './client';

const AuthContext = createContext(null);
const RENEW_MS = 5 * 60 * 1000; // the login pass lasts 10 minutes (server/src/auth/pass.js)

/** Who is logged in. Renews the login while the app is open, and notices a ban or logout made elsewhere. */
export function AuthProvider({ children }) {
  const [state, setState] = useState({ user: null, ready: false, error: null });
  const running = useRef(null);

  /** Asks the server who we are. Resolves true when logged in. Simultaneous calls share one request. */
  const refresh = useCallback(() => {
    running.current ??= getMe()
      .then(
        (user) => {
          setState({ user, ready: true, error: null });
          return true;
        },
        (error) => {
          // Offline is not a logout: keep the user and try again later.
          if (error.status === 401) setState({ user: null, ready: true, error: null });
          else setState((s) => ({ ...s, ready: true, error }));
          return false;
        },
      )
      .finally(() => {
        running.current = null;
      });
    return running.current;
  }, []);

  useEffect(() => {
    setLoginLostHandler(refresh);
    refresh();
    return () => setLoginLostHandler(null);
  }, [refresh]);

  const loggedIn = Boolean(state.user);
  useEffect(() => {
    if (!loggedIn) return undefined;
    const timer = setInterval(refresh, RENEW_MS);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [loggedIn, refresh]);

  const setUser = useCallback((user) => setState({ user, ready: true, error: null }), []);
  const login = useCallback(async (username, password) => {
    const user = await apiLogin(username, password);
    setUser(user);
    return user;
  }, [setUser]);
  const logout = useCallback(async () => {
    try {
      await apiLogout();
      setUser(null);
    } catch {
      refresh(); // still logged in on the server: show the real state
    }
  }, [setUser, refresh]);

  const value = useMemo(
    () => ({ ...state, canStudy: Boolean(state.user && !state.user.mustChange && !state.user.needsProfile), refresh, login, logout, setUser }),
    [state, refresh, login, logout, setUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/** { user, ready, canStudy, error, login, logout, refresh, setUser } — canStudy: logged in, own password chosen and details filled in. */
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
