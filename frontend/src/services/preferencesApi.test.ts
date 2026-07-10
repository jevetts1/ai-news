import { describe, it, expect, vi, beforeEach } from 'vitest';
import { preferencesApi } from './preferencesApi';

vi.mock('./supabaseClient', () => ({
  isSupabaseConfigured: false,
  supabase: null,
  callRpc: vi.fn(),
  backendApiUrl: 'http://127.0.0.1:8000',
}));

const STORAGE_PREFIX = 'signal-desk-interests:';
const USER_ID = 'user-test123';

describe('preferencesApi (mock mode)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  describe('getInterestProfile', () => {
    it('returns null for an unknown user', async () => {
      const profile = await preferencesApi.getInterestProfile(USER_ID);
      expect(profile).toBeNull();
    });

    it('returns a stored profile from localStorage', async () => {
      const profile = {
        userId: USER_ID,
        interests: ['AI', 'Technology'],
        sourceCategories: ['News', 'Blog'],
        interestSummary: 'I like tech',
        completedAt: '2024-01-01T00:00:00.000Z',
        updatedAt: '2024-01-01T00:00:00.000Z',
      };
      window.localStorage.setItem(`${STORAGE_PREFIX}${USER_ID}`, JSON.stringify(profile));

      const result = await preferencesApi.getInterestProfile(USER_ID);
      expect(result).toEqual(profile);
    });

    it('returns null when localStorage contains corrupted JSON and removes the key', async () => {
      window.localStorage.setItem(`${STORAGE_PREFIX}${USER_ID}`, 'not-json');
      const result = await preferencesApi.getInterestProfile(USER_ID);
      expect(result).toBeNull();
      expect(window.localStorage.getItem(`${STORAGE_PREFIX}${USER_ID}`)).toBeNull();
    });

    it('normalizes sourceCategories on read', async () => {
      window.localStorage.setItem(
        `${STORAGE_PREFIX}${USER_ID}`,
        JSON.stringify({
          userId: USER_ID,
          interests: ['AI'],
          sourceCategories: ['  news  ', 'blog', 'news'],
          interestSummary: 'Summary',
          completedAt: '2024-01-01T00:00:00.000Z',
          updatedAt: '2024-01-01T00:00:00.000Z',
        }),
      );

      const result = await preferencesApi.getInterestProfile(USER_ID);
      expect(result!.sourceCategories).toEqual(['News', 'Blog']);
    });
  });

  describe('saveInterestProfile', () => {
    const VALID_INTERESTS = ['AI', 'Tech', 'Science', 'Health', 'Sports'];

    it('throws when fewer than 5 interests are provided', async () => {
      await expect(
        preferencesApi.saveInterestProfile(USER_ID, {
          interests: ['AI'],
          interestSummary: 'Summary',
        }),
      ).rejects.toThrow('at least 5 interests');
    });

    it('throws when less than 5 interests remain after deduplication', async () => {
      await expect(
        preferencesApi.saveInterestProfile(USER_ID, {
          interests: ['AI', 'AI', 'AI', 'AI', 'AI', 'Tech'],
          interestSummary: 'Summary',
        }),
      ).rejects.toThrow('at least 5 interests');
    });

    it('saves a profile with interests and sourceCategories', async () => {
      const saved = await preferencesApi.saveInterestProfile(USER_ID, {
        interests: VALID_INTERESTS,
        sourceCategories: ['News', 'Blog'],
        interestSummary: 'Tech enthusiast',
      });

      expect(saved.interests).toEqual(VALID_INTERESTS);
      expect(saved.sourceCategories).toEqual(['News', 'Blog']);
      expect(saved.userId).toBe(USER_ID);
      expect(saved.completedAt).toBeTruthy();
      expect(saved.updatedAt).toBeTruthy();
    });

    it('persists the profile so getInterestProfile can load it', async () => {
      await preferencesApi.saveInterestProfile(USER_ID, {
        interests: VALID_INTERESTS,
        sourceCategories: ['News', 'Blog'],
        interestSummary: 'Tech enthusiast',
      });

      const loaded = await preferencesApi.getInterestProfile(USER_ID);
      expect(loaded).not.toBeNull();
      expect(loaded!.interests).toEqual(VALID_INTERESTS);
      expect(loaded!.sourceCategories).toEqual(['News', 'Blog']);
    });

    it('preserves completedAt from an existing profile', async () => {
      const existingCompletedAt = '2023-06-15T10:00:00.000Z';
      window.localStorage.setItem(
        `${STORAGE_PREFIX}${USER_ID}`,
        JSON.stringify({
          userId: USER_ID,
          interests: VALID_INTERESTS,
          sourceCategories: [],
          interestSummary: 'Old summary',
          completedAt: existingCompletedAt,
          updatedAt: '2023-06-15T10:00:00.000Z',
        }),
      );

      const saved = await preferencesApi.saveInterestProfile(USER_ID, {
        interests: VALID_INTERESTS,
        interestSummary: 'New summary',
      });

      expect(saved.completedAt).toBe(existingCompletedAt);
      expect(saved.updatedAt).not.toBe('2023-06-15T10:00:00.000Z');
    });

    it('normalizes and deduplicates interests before saving', async () => {
      const saved = await preferencesApi.saveInterestProfile(USER_ID, {
        interests: ['  ai  ', 'AI', 'Tech', 'Science', 'Health', 'Sports'],
        interestSummary: 'Summary',
      });

      expect(saved.interests).toEqual(['Ai', 'Tech', 'Science', 'Health', 'Sports']);
    });

    it('trims trailing whitespace from sourceCategories', async () => {
      const saved = await preferencesApi.saveInterestProfile(USER_ID, {
        interests: VALID_INTERESTS,
        sourceCategories: ['  News  ', 'Blog  '],
        interestSummary: 'Summary',
      });

      expect(saved.sourceCategories).toEqual(['News', 'Blog']);
    });

    it('defaults sourceCategories to empty array when not provided', async () => {
      const saved = await preferencesApi.saveInterestProfile(USER_ID, {
        interests: VALID_INTERESTS,
        interestSummary: 'Summary',
      });

      expect(saved.sourceCategories).toEqual([]);
    });
  });
});
