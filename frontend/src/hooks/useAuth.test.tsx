import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useAuth } from './useAuth';
import { authApi } from '../services/authApi';
import type { AuthSession, LoginCredentials } from '../types/auth';

vi.mock('../services/authApi', () => ({
  authApi: {
    getSession: vi.fn(),
    signInWithPassword: vi.fn(),
    signUpWithPassword: vi.fn(),
    signOut: vi.fn(),
  },
}));

const mockSession: AuthSession = {
  user: { id: 'user-1', email: 'test@example.com', name: 'Test' },
  accessToken: 'token-abc',
};

const mockCredentials: LoginCredentials = { email: 'test@example.com', password: 'password123' };

describe('useAuth', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('initial state', () => {
    it('starts as loading then becomes authenticated when getSession resolves with a session', async () => {
      vi.mocked(authApi.getSession).mockResolvedValue(mockSession);

      const { result } = renderHook(() => useAuth());

      expect(result.current.status).toBe('loading');
      expect(result.current.user).toBeNull();
      expect(result.current.session).toBeNull();

      await waitFor(() => {
        expect(result.current.status).toBe('authenticated');
      });

      expect(result.current.user).toEqual(mockSession.user);
      expect(result.current.session).toEqual(mockSession);
    });

    it('becomes unauthenticated when getSession returns null', async () => {
      vi.mocked(authApi.getSession).mockResolvedValue(null);

      const { result } = renderHook(() => useAuth());

      expect(result.current.status).toBe('loading');

      await waitFor(() => {
        expect(result.current.status).toBe('unauthenticated');
      });

      expect(result.current.user).toBeNull();
      expect(result.current.session).toBeNull();
    });
  });

  describe('signIn', () => {
    it('calls signInWithPassword, status becomes authenticated, user populated', async () => {
      vi.mocked(authApi.getSession).mockResolvedValue(null);
      vi.mocked(authApi.signInWithPassword).mockResolvedValue(mockSession);

      const { result } = renderHook(() => useAuth());

      await waitFor(() => {
        expect(result.current.status).toBe('unauthenticated');
      });

      await act(async () => {
        await result.current.signIn(mockCredentials);
      });

      expect(authApi.signInWithPassword).toHaveBeenCalledWith(mockCredentials);
      expect(result.current.status).toBe('authenticated');
      expect(result.current.user).toEqual(mockSession.user);
      expect(result.current.error).toBeNull();
    });

    it('sets error on failure, status remains unauthenticated', async () => {
      vi.mocked(authApi.getSession).mockResolvedValue(null);
      vi.mocked(authApi.signInWithPassword).mockRejectedValue(new Error('Invalid credentials'));

      const { result } = renderHook(() => useAuth());

      await waitFor(() => {
        expect(result.current.status).toBe('unauthenticated');
      });

      await act(async () => {
        await result.current.signIn(mockCredentials);
      });

      expect(result.current.error).toBe('Invalid credentials');
      expect(result.current.status).toBe('unauthenticated');
      expect(result.current.user).toBeNull();
    });
  });

  describe('signUp', () => {
    it('on success with session, becomes authenticated', async () => {
      vi.mocked(authApi.getSession).mockResolvedValue(null);
      vi.mocked(authApi.signUpWithPassword).mockResolvedValue({
        session: mockSession,
        message: null,
      });

      const { result } = renderHook(() => useAuth());

      await waitFor(() => {
        expect(result.current.status).toBe('unauthenticated');
      });

      await act(async () => {
        await result.current.signUp(mockCredentials);
      });

      expect(result.current.status).toBe('authenticated');
      expect(result.current.user).toEqual(mockSession.user);
      expect(result.current.notice).toBeNull();
    });

    it('on success without session, sets notice', async () => {
      vi.mocked(authApi.getSession).mockResolvedValue(null);
      vi.mocked(authApi.signUpWithPassword).mockResolvedValue({
        session: null,
        message: 'Check your email to confirm your account.',
      });

      const { result } = renderHook(() => useAuth());

      await waitFor(() => {
        expect(result.current.status).toBe('unauthenticated');
      });

      await act(async () => {
        await result.current.signUp(mockCredentials);
      });

      expect(result.current.notice).toBe('Check your email to confirm your account.');
      expect(result.current.status).toBe('unauthenticated');
      expect(result.current.session).toBeNull();
    });

    it('sets error on failure', async () => {
      vi.mocked(authApi.getSession).mockResolvedValue(null);
      vi.mocked(authApi.signUpWithPassword).mockRejectedValue(new Error('Account creation failed'));

      const { result } = renderHook(() => useAuth());

      await waitFor(() => {
        expect(result.current.status).toBe('unauthenticated');
      });

      await act(async () => {
        await result.current.signUp(mockCredentials);
      });

      expect(result.current.error).toBe('Account creation failed');
      expect(result.current.status).toBe('unauthenticated');
    });
  });

  describe('signOut', () => {
    it('calls signOut, clears session/user/error/notice, becomes unauthenticated', async () => {
      vi.mocked(authApi.getSession).mockResolvedValue(mockSession);
      vi.mocked(authApi.signOut).mockResolvedValue(undefined);

      const { result } = renderHook(() => useAuth());

      await waitFor(() => {
        expect(result.current.status).toBe('authenticated');
      });

      await act(async () => {
        await result.current.signOut();
      });

      expect(authApi.signOut).toHaveBeenCalledTimes(1);
      expect(result.current.status).toBe('unauthenticated');
      expect(result.current.user).toBeNull();
      expect(result.current.error).toBeNull();
      expect(result.current.notice).toBeNull();
    });
  });

  describe('error/notice clearing', () => {
    it('signIn clears previous error before the call', async () => {
      vi.mocked(authApi.getSession).mockResolvedValue(null);
      vi.mocked(authApi.signInWithPassword)
        .mockRejectedValueOnce(new Error('First error'))
        .mockResolvedValueOnce(mockSession);

      const { result } = renderHook(() => useAuth());

      await waitFor(() => expect(result.current.status).toBe('unauthenticated'));

      await act(async () => {
        await result.current.signIn(mockCredentials);
      });
      expect(result.current.error).toBe('First error');

      await act(async () => {
        await result.current.signIn(mockCredentials);
      });

      expect(result.current.error).toBeNull();
      expect(result.current.status).toBe('authenticated');
    });

    it('signUp clears previous error and notice before the call', async () => {
      vi.mocked(authApi.getSession).mockResolvedValue(null);
      vi.mocked(authApi.signUpWithPassword)
        .mockRejectedValueOnce(new Error('First error'))
        .mockResolvedValueOnce({
          session: null,
          message: 'Check your email.',
        });

      const { result } = renderHook(() => useAuth());

      await waitFor(() => expect(result.current.status).toBe('unauthenticated'));

      await act(async () => {
        await result.current.signUp(mockCredentials);
      });
      expect(result.current.error).toBe('First error');

      await act(async () => {
        await result.current.signUp(mockCredentials);
      });

      expect(result.current.error).toBeNull();
      expect(result.current.notice).toBe('Check your email.');
    });
  });
});
