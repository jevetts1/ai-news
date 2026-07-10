import { describe, it, expect, vi, beforeEach } from 'vitest';
import { authApi } from './authApi';

const mockSupabaseAuth = vi.hoisted(() => ({
  getSession: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('./supabaseClient', () => ({
  isSupabaseConfigured: true,
  supabase: { auth: mockSupabaseAuth },
  callRpc: vi.fn(),
  backendApiUrl: 'http://127.0.0.1:8000',
}));

describe('authApi (real mode)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getSession', () => {
    it('calls supabase.auth.getSession and returns a mapped session', async () => {
      mockSupabaseAuth.getSession.mockResolvedValue({
        data: {
          session: {
            user: { id: 'real-id', email: 'real@example.com' },
            access_token: 'real-token',
          },
        },
        error: null,
      });

      const session = await authApi.getSession();

      expect(mockSupabaseAuth.getSession).toHaveBeenCalledOnce();
      expect(session).toEqual({
        user: { id: 'real-id', email: 'real@example.com', name: 'Real' },
        accessToken: 'real-token',
      });
    });

    it('returns null when supabase.auth.getSession returns an error', async () => {
      mockSupabaseAuth.getSession.mockResolvedValue({
        data: { session: null },
        error: { message: 'No session' },
      });

      const session = await authApi.getSession();
      expect(session).toBeNull();
    });

    it('returns null when session has no email', async () => {
      mockSupabaseAuth.getSession.mockResolvedValue({
        data: {
          session: {
            user: { id: 'id', email: '' },
            access_token: 'tok',
          },
        },
        error: null,
      });

      const session = await authApi.getSession();
      expect(session).toBeNull();
    });

    it('returns null when data.session is null', async () => {
      mockSupabaseAuth.getSession.mockResolvedValue({
        data: { session: null },
        error: null,
      });

      const session = await authApi.getSession();
      expect(session).toBeNull();
    });
  });

  describe('signInWithPassword', () => {
    it('calls supabase.auth.signInWithPassword with trimmed credentials', async () => {
      mockSupabaseAuth.signInWithPassword.mockResolvedValue({
        data: {
          session: {
            user: { id: 'id', email: 'real@example.com' },
            access_token: 'token',
          },
        },
        error: null,
      });

      const session = await authApi.signInWithPassword({
        email: '  REAL@EXAMPLE.COM  ',
        password: '  password123  ',
      });

      expect(mockSupabaseAuth.signInWithPassword).toHaveBeenCalledWith({
        email: 'real@example.com',
        password: 'password123',
      });
      expect(session.user.email).toBe('real@example.com');
    });

    it('throws the error message when signInWithPassword fails', async () => {
      mockSupabaseAuth.signInWithPassword.mockResolvedValue({
        data: { session: null },
        error: { message: 'Invalid login credentials' },
      });

      await expect(
        authApi.signInWithPassword({ email: 'a@b.com', password: 'password123' }),
      ).rejects.toThrow('Invalid login credentials');
    });

    it('throws a generic message when error has no message', async () => {
      mockSupabaseAuth.signInWithPassword.mockResolvedValue({
        data: { session: null },
        error: {},
      });

      await expect(
        authApi.signInWithPassword({ email: 'a@b.com', password: 'password123' }),
      ).rejects.toThrow('Unable to sign in.');
    });
  });

  describe('signUpWithPassword', () => {
    it('calls supabase.auth.signUp and returns a session when one is returned', async () => {
      mockSupabaseAuth.signUp.mockResolvedValue({
        data: {
          session: {
            user: { id: 'new-id', email: 'new@example.com' },
            access_token: 'new-token',
          },
        },
        error: null,
      });

      const result = await authApi.signUpWithPassword({
        email: 'new@example.com',
        password: 'password123',
      });

      expect(mockSupabaseAuth.signUp).toHaveBeenCalledWith({
        email: 'new@example.com',
        password: 'password123',
      });
      expect(result.session).not.toBeNull();
      expect(result.session!.user.email).toBe('new@example.com');
      expect(result.message).toBeNull();
    });

    it('returns a confirmation message when signUp succeeds but no session', async () => {
      mockSupabaseAuth.signUp.mockResolvedValue({
        data: { session: null, user: { id: 'new-id' } },
        error: null,
      });

      const result = await authApi.signUpWithPassword({
        email: 'new@example.com',
        password: 'password123',
      });

      expect(result.session).toBeNull();
      expect(result.message).toBe('Account created. Check your email to confirm it before signing in.');
    });

    it('throws when supabase.auth.signUp returns an error', async () => {
      mockSupabaseAuth.signUp.mockResolvedValue({
        data: { session: null },
        error: { message: 'User already registered' },
      });

      await expect(
        authApi.signUpWithPassword({ email: 'existing@example.com', password: 'password123' }),
      ).rejects.toThrow('User already registered');
    });
  });

  describe('signOut', () => {
    it('calls supabase.auth.signOut', async () => {
      mockSupabaseAuth.signOut.mockResolvedValue({ error: null });

      await authApi.signOut();

      expect(mockSupabaseAuth.signOut).toHaveBeenCalledOnce();
    });
  });
});
