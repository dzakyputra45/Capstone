import { useState, useEffect } from 'react';
import { api, type Session } from '../../lib/api';

export function useSession() {
  const [session, setSession] = useState<Session | null>(() => api.getCurrentSession());

  useEffect(() => {
    const sync = () => {
      setSession(api.getCurrentSession());
    };
    window.addEventListener('storage', sync);
    window.addEventListener('aa-session-change', sync);

    api.refreshSession().then((fresh) => {
      if (fresh) setSession(fresh);
    });

    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('aa-session-change', sync);
    };
  }, []);

  const login = async (username: string, pass: string, keep: boolean) => {
    const sess = await api.login(username, pass, keep);
    setSession(sess);
    return sess;
  };

  const logout = () => {
    api.logout();
    setSession(null);
  };

  return {
    session,
    user: session?.user || null,
    isLoggedIn: !!session,
    login,
    logout,
  };
}
