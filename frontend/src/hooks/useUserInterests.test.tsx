import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useUserInterests } from './useUserInterests';
import { preferencesApi } from '../services/preferencesApi';
import type { UserInterestProfile } from '../types/preferences';

vi.mock('../services/preferencesApi', () => ({
  preferencesApi: {
    getInterestProfile: vi.fn(),
    saveInterestProfile: vi.fn(),
  },
}));

const mockUserId = 'user-123';

const fullProfile: UserInterestProfile = {
  userId: mockUserId,
  interests: ['AI', 'Tech', 'Science', 'Health', 'Sports'],
  sourceCategories: ['News', 'Blog'],
  interestSummary: 'I love tech',
  completedAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
};

const incompleteProfile: UserInterestProfile = {
  userId: mockUserId,
  interests: ['AI', 'Tech'],
  sourceCategories: ['News'],
  interestSummary: 'I love tech',
  completedAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
};

describe('useUserInterests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('initial loading state', () => {
    it('isLoading is true and profile is null on mount', async () => {
      vi.mocked(preferencesApi.getInterestProfile).mockResolvedValue(null);

      const { result } = renderHook(() => useUserInterests(mockUserId, true));

      expect(result.current.isLoading).toBe(true);
      expect(result.current.profile).toBeNull();

      // Let the promise resolve to flush React state updates inside act()
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });
    });

    it('loads profile when enabled=true and userId is non-null', async () => {
      vi.mocked(preferencesApi.getInterestProfile).mockResolvedValue(fullProfile);

      const { result } = renderHook(() => useUserInterests(mockUserId, true));

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.profile).toEqual(fullProfile);
      expect(preferencesApi.getInterestProfile).toHaveBeenCalledWith(mockUserId);
    });
  });

  describe('guards', () => {
    it('skips loading when userId is null, isLoading stays false, profile stays null', () => {
      const { result } = renderHook(() => useUserInterests(null, true));

      expect(result.current.isLoading).toBe(false);
      expect(result.current.profile).toBeNull();
      expect(preferencesApi.getInterestProfile).not.toHaveBeenCalled();
    });

    it('skips loading when enabled=false even with a userId', () => {
      const { result } = renderHook(() => useUserInterests(mockUserId, false));

      expect(result.current.isLoading).toBe(false);
      expect(result.current.profile).toBeNull();
      expect(preferencesApi.getInterestProfile).not.toHaveBeenCalled();
    });
  });

  describe('hasCompletedInterests', () => {
    it('returns true when profile has 5 or more interests', async () => {
      vi.mocked(preferencesApi.getInterestProfile).mockResolvedValue(fullProfile);

      const { result } = renderHook(() => useUserInterests(mockUserId, true));

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.hasCompletedInterests).toBe(true);
    });

    it('returns false when profile has fewer than 5 interests', async () => {
      vi.mocked(preferencesApi.getInterestProfile).mockResolvedValue(incompleteProfile);

      const { result } = renderHook(() => useUserInterests(mockUserId, true));

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.hasCompletedInterests).toBe(false);
    });

    it('returns false when profile is null', () => {
      const { result } = renderHook(() => useUserInterests(null, true));

      expect(result.current.isLoading).toBe(false);
      expect(result.current.hasCompletedInterests).toBe(false);
    });
  });

  describe('saveInterests', () => {
    const interests = ['AI', 'Tech', 'Science', 'Health', 'Sports', 'Space'];
    const summary = 'Updated summary';

    it('calls saveInterestProfile with correct userId and input, sets profile, clears error', async () => {
      vi.mocked(preferencesApi.getInterestProfile).mockResolvedValue(fullProfile);

      const updatedProfile: UserInterestProfile = {
        ...fullProfile,
        interests,
        interestSummary: summary,
        updatedAt: '2024-06-01T00:00:00.000Z',
      };
      vi.mocked(preferencesApi.saveInterestProfile).mockResolvedValue(updatedProfile);

      const { result } = renderHook(() => useUserInterests(mockUserId, true));

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      await act(async () => {
        await result.current.saveInterests(interests, summary);
      });

      expect(preferencesApi.saveInterestProfile).toHaveBeenCalledWith(mockUserId, {
        interests,
        sourceCategories: undefined,
        interestSummary: summary,
      });
      expect(result.current.profile).toEqual(updatedProfile);
      expect(result.current.error).toBeNull();
    });

    it('sets error when save fails', async () => {
      vi.mocked(preferencesApi.getInterestProfile).mockResolvedValue(fullProfile);
      vi.mocked(preferencesApi.saveInterestProfile).mockRejectedValue(new Error('Save failed'));

      const { result } = renderHook(() => useUserInterests(mockUserId, true));

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      await act(async () => {
        await result.current.saveInterests(interests, summary);
      });

      expect(result.current.error).toBe('Save failed');
    });
  });

  describe('error from initial load', () => {
    it('catches error, sets error state, isLoading becomes false', async () => {
      vi.mocked(preferencesApi.getInterestProfile).mockRejectedValue(new Error('Load failed'));

      const { result } = renderHook(() => useUserInterests(mockUserId, true));

      await waitFor(() => {
        expect(result.current.error).toBe('Load failed');
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.profile).toBeNull();
    });
  });
});
