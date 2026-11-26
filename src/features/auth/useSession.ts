import { useState, useEffect } from 'react';
import { api, type Session } from '../../lib/api';

export function useSession() {
  const [session, setSession] = useState<Session | null>(() => api.getCurrentSession());

  useEffect(() => {
    const handleStorage = () => {
      setSession(api.getCurrentSession());
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const login = async (email: string, pass: string, keep: boolean) => {
    const sess = await api.login(email, pass, keep);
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
