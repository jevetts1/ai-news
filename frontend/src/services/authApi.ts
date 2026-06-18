import type { AuthSession, LoginCredentials, SignUpResult } from '../types/auth';
import { isSupabaseConfigured, supabase } from './supabaseClient';

const STORAGE_KEY = 'signal-desk-demo-session';

const delay = (milliseconds = 180) =>
  new Promise((resolve) => {
    window.setTimeout(resolve, milliseconds);
  });

const createDisplayName = (email: string) => {
  const [prefix] = email.split('@');
  return prefix
    .split(/[._-]/)
    .filter(Boolean)
    .map((part) => `${part.slice(0, 1).toUpperCase()}${part.slice(1)}`)
    .join(' ') || 'News Reader';
};

const createUserId = (email: string) =>
  `user-${Array.from(email)
    .map((character) => character.charCodeAt(0).toString(16))
    .join('')}`;

const readStoredSession = (): AuthSession | null => {
  const storedSession = window.localStorage.getItem(STORAGE_KEY);

  if (!storedSession) {
    return null;
  }

  try {
    return JSON.parse(storedSession) as AuthSession;
  } catch {
    window.localStorage.removeItem(STORAGE_KEY);
    return null;
  }
};

const storeSession = (session: AuthSession) => {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
};

const toAuthSession = (userId: string, email: string, accessToken: string): AuthSession => ({
  user: {
    id: userId,
    email,
    name: createDisplayName(email),
  },
  accessToken,
});

export const authApi = {
  async getSession(): Promise<AuthSession | null> {
    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.getSession();

      if (error || !data.session?.user.email) {
        return null;
      }

      return toAuthSession(
        data.session.user.id,
        data.session.user.email,
        data.session.access_token,
      );
    }

    await delay(120);
    return readStoredSession();
  },

  async signInWithPassword(credentials: LoginCredentials): Promise<AuthSession> {
    if (isSupabaseConfigured && supabase) {
      const email = credentials.email.trim().toLowerCase();
      const password = credentials.password.trim();
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });

      if (error || !data.session?.user.email) {
        throw new Error(error?.message ?? 'Unable to sign in.');
      }

      return toAuthSession(
        data.session.user.id,
        data.session.user.email,
        data.session.access_token,
      );
    }

    await delay(220);

    const email = credentials.email.trim().toLowerCase();
    const password = credentials.password.trim();

    if (!email || password.length < 8) {
      throw new Error('Enter an email and a password with at least 8 characters.');
    }

    const session: AuthSession = {
      user: {
        id: createUserId(email),
        email,
        name: createDisplayName(email),
      },
      accessToken: `demo-token-${crypto.randomUUID()}`,
    };

    storeSession(session);
    return session;
  },

  async signUpWithPassword(credentials: LoginCredentials): Promise<SignUpResult> {
    const email = credentials.email.trim().toLowerCase();
    const password = credentials.password.trim();

    if (!email || password.length < 8) {
      throw new Error('Enter an email and a password with at least 8 characters.');
    }

    if (isSupabaseConfigured && supabase) {
      const { data, error } = await supabase.auth.signUp({ email, password });

      if (error) {
        throw new Error(error.message);
      }

      if (data.session?.user.email) {
        return {
          session: toAuthSession(
            data.session.user.id,
            data.session.user.email,
            data.session.access_token,
          ),
          message: null,
        };
      }

      return {
        session: null,
        message: 'Account created. Check your email to confirm it before signing in.',
      };
    }

    await delay(220);

    const session: AuthSession = {
      user: {
        id: createUserId(email),
        email,
        name: createDisplayName(email),
      },
      accessToken: `demo-token-${crypto.randomUUID()}`,
    };

    storeSession(session);
    return { session, message: null };
  },

  async signOut(): Promise<void> {
    if (isSupabaseConfigured && supabase) {
      await supabase.auth.signOut();
      return;
    }

    await delay(90);
    window.localStorage.removeItem(STORAGE_KEY);
  },
};
