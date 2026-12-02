import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, getToken, setToken } from './api';

const USER_KEY = 'pro2_user';
const AuthContext = createContext(null);

function readCachedUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeCachedUser(user) {
  try {
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    else localStorage.removeItem(USER_KEY);
  } catch {
    /* ignorar */
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setTokenState] = useState(() => getToken());
  const [loading, setLoading] = useState(() => Boolean(getToken()));
  const mounted = useRef(true);

  const logout = useCallback(() => {
    setToken('');
    setTokenState('');
    setUser(null);
    writeCachedUser(null);
  }, []);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    function onUnauthorized() {
      logout();
    }
    window.addEventListener('pro2:unauthorized', onUnauthorized);
    return () => window.removeEventListener('pro2:unauthorized', onUnauthorized);
  }, [logout]);

  useEffect(() => {
    const existing = getToken();
    if (!existing) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get('/auth/me');
        const me = res?.user || res;
        if (!cancelled && mounted.current) {
          setUser(me);
          setTokenState(existing);
          writeCachedUser(me);
        }
      } catch (err) {
        if (cancelled || !mounted.current) return;
        if (err && err.status === 401) {
          logout();
        } else if (err && err.isNetwork) {
          const cached = readCachedUser();
          if (cached) {
            setUser(cached);
            setTokenState(existing);
          } else {
            logout();
          }
        } else {
          logout();
        }
      } finally {
        if (!cancelled && mounted.current) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [logout]);

  const login = useCallback(async (email, password) => {
    const res = await api.post('/auth/login', { email, password }, { auth: false });
    const nextToken = res?.token || '';
    const nextUser = res?.user || null;
    if (!nextToken) throw new Error('El servidor no devolvió un token de sesión.');
    setToken(nextToken);
    setTokenState(nextToken);
    setUser(nextUser);
    writeCachedUser(nextUser);
    return nextUser;
  }, []);

  const value = useMemo(
    () => ({ user, token, loading, login, logout }),
    [user, token, loading, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
