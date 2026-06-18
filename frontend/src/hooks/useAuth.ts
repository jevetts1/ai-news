import { useEffect, useState } from 'react';
import { authApi } from '../services/authApi';
import type { AuthSession, AuthStatus, LoginCredentials } from '../types/auth';

export const useAuth = () => {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    authApi.getSession().then((nextSession) => {
      if (!isMounted) {
        return;
      }

      setSession(nextSession);
      setStatus(nextSession ? 'authenticated' : 'unauthenticated');
    });

    return () => {
      isMounted = false;
    };
  }, []);

  const signIn = async (credentials: LoginCredentials) => {
    setError(null);
    setNotice(null);

    try {
      const nextSession = await authApi.signInWithPassword(credentials);
      setSession(nextSession);
      setStatus('authenticated');
    } catch (caughtError) {
      const message = caughtError instanceof Error ? caughtError.message : 'Unable to sign in.';
      setError(message);
      setStatus('unauthenticated');
    }
  };

  const signUp = async (credentials: LoginCredentials) => {
    setError(null);
    setNotice(null);

    try {
      const result = await authApi.signUpWithPassword(credentials);

      if (result.session) {
        setSession(result.session);
        setStatus('authenticated');
        return;
      }

      setSession(null);
      setStatus('unauthenticated');
      setNotice(result.message);
    } catch (caughtError) {
      const message = caughtError instanceof Error ? caughtError.message : 'Unable to create account.';
      setError(message);
      setStatus('unauthenticated');
    }
  };

  const signOut = async () => {
    await authApi.signOut();
    setSession(null);
    setStatus('unauthenticated');
    setNotice(null);
  };

  return {
    session,
    user: session?.user ?? null,
    status,
    error,
    notice,
    signIn,
    signUp,
    signOut,
  };
};
