import { describe, it, expect, vi, beforeEach } from 'vitest';
import { authApi } from './authApi';

vi.mock('./supabaseClient', () => ({
  isSupabaseConfigured: false,
  supabase: null,
  callRpc: vi.fn(),
  backendApiUrl: 'http://127.0.0.1:8000',
}));

const STORAGE_KEY = 'signal-desk-demo-session';

describe('authApi (mock mode)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  describe('getSession', () => {
    it('returns null when nothing is stored', async () => {
      const session = await authApi.getSession();
      expect(session).toBeNull();
    });

    it('returns a session from localStorage when one is stored', async () => {
      const sessionData = {
        user: { id: 'user-1', email: 'test@example.com', name: 'Test' },
        accessToken: 'demo-token-abc',
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sessionData));

      const session = await authApi.getSession();
      expect(session).toEqual(sessionData);
    });

    it('returns null when localStorage contains corrupted JSON and removes the key', async () => {
      window.localStorage.setItem(STORAGE_KEY, '{corrupted');
      const session = await authApi.getSession();
      expect(session).toBeNull();
      expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
    });
  });

  describe('signInWithPassword', () => {
    it('throws when password is shorter than 8 characters', async () => {
      await expect(
        authApi.signInWithPassword({ email: 'test@example.com', password: 'short' }),
      ).rejects.toThrow('at least 8 characters');
    });

    it('throws when email is empty', async () => {
      await expect(
        authApi.signInWithPassword({ email: '', password: 'longenoughpassword' }),
      ).rejects.toThrow('at least 8 characters');
    });

    it('creates a session with a display name derived from the email prefix', async () => {
      const session = await authApi.signInWithPassword({
        email: 'test@example.com',
        password: 'password123',
      });

      expect(session.user.email).toBe('test@example.com');
      expect(session.user.name).toBe('Test');
      expect(session.accessToken).toContain('demo-token-');
    });

    it('handles dotted email prefixes for display name', async () => {
      const session = await authApi.signInWithPassword({
        email: 'john.doe@example.com',
        password: 'password123',
      });

      expect(session.user.name).toBe('John Doe');
    });

    it('stores the session in localStorage', async () => {
      const session = await authApi.signInWithPassword({
        email: 'test@example.com',
        password: 'password123',
      });

      const stored = window.localStorage.getItem(STORAGE_KEY);
      expect(stored).not.toBeNull();
      expect(JSON.parse(stored!)).toEqual(session);
    });
  });

  describe('signUpWithPassword', () => {
    it('throws when password is shorter than 8 characters', async () => {
      await expect(
        authApi.signUpWithPassword({ email: 'test@example.com', password: 'short' }),
      ).rejects.toThrow('at least 8 characters');
    });

    it('creates and stores a session, returning message null', async () => {
      const result = await authApi.signUpWithPassword({
        email: 'newuser@example.com',
        password: 'password123',
      });

      expect(result.session).not.toBeNull();
      expect(result.session!.user.email).toBe('newuser@example.com');
      expect(result.message).toBeNull();

      const stored = window.localStorage.getItem(STORAGE_KEY);
      expect(stored).not.toBeNull();
      expect(JSON.parse(stored!)).toEqual(result.session);
    });
  });

  describe('signOut', () => {
    it('clears the stored session from localStorage', async () => {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          user: { id: 'user-1', email: 'test@example.com', name: 'Test' },
          accessToken: 'demo-token-abc',
        }),
      );

      expect(window.localStorage.getItem(STORAGE_KEY)).not.toBeNull();

      await authApi.signOut();

      expect(window.localStorage.getItem(STORAGE_KEY)).toBeNull();
    });
  });
});
