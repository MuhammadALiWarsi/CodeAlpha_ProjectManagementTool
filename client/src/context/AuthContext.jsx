import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, clearToken, getToken, setToken } from '../lib/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(getToken()));

  useEffect(() => {
    if (!getToken()) return undefined;
    let cancelled = false;
    api('/auth/me')
      .then((data) => {
        if (!cancelled) setUser(data.user);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const logout = useCallback(() => {
    clearToken();
    setUser(null);
  }, []);

  useEffect(() => {
    window.addEventListener('tandem:session-expired', logout);
    return () => window.removeEventListener('tandem:session-expired', logout);
  }, [logout]);

  const startSession = useCallback(({ token, user: nextUser }) => {
    setToken(token);
    setUser(nextUser);
  }, []);

  const login = useCallback(
    async (credentials) => startSession(await api('/auth/login', { method: 'POST', body: credentials })),
    [startSession],
  );
  const register = useCallback(
    async (details) => startSession(await api('/auth/register', { method: 'POST', body: details })),
    [startSession],
  );
  const updateProfile = useCallback(async (changes) => {
    const data = await api('/users/me', { method: 'PATCH', body: changes });
    setUser(data.user);
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, logout, updateProfile }),
    [user, loading, login, register, logout, updateProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
