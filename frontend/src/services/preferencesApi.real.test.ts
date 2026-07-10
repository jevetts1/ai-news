import { describe, it, expect, vi, beforeEach } from 'vitest';
import { preferencesApi } from './preferencesApi';

const mockCallRpc = vi.hoisted(() => vi.fn());

vi.mock('./supabaseClient', () => ({
  isSupabaseConfigured: true,
  supabase: {},
  callRpc: mockCallRpc,
  backendApiUrl: 'http://127.0.0.1:8000',
}));

const VALID_INTERESTS = ['AI', 'Tech', 'Science', 'Health', 'Sports'];
const USER_ID = 'user-test456';

const buildRpcProfile = (overrides: Record<string, unknown> = {}) => ({
  userId: USER_ID,
  interests: VALID_INTERESTS,
  sourceCategories: [],
  interestSummary: 'Summary',
  completedAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
  ...overrides,
});

describe('preferencesApi (real mode)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getInterestProfile', () => {
    it('calls callRpc("get_interest_profile") and returns the profile', async () => {
      mockCallRpc.mockResolvedValue(buildRpcProfile());

      const profile = await preferencesApi.getInterestProfile(USER_ID);

      expect(mockCallRpc).toHaveBeenCalledOnce();
      expect(mockCallRpc).toHaveBeenCalledWith('get_interest_profile');
      expect(profile).not.toBeNull();
      expect(profile!.userId).toBe(USER_ID);
      expect(profile!.interests).toEqual(VALID_INTERESTS);
    });

    it('returns null when callRpc returns null', async () => {
      mockCallRpc.mockResolvedValue(null);

      const profile = await preferencesApi.getInterestProfile(USER_ID);

      expect(profile).toBeNull();
    });

    it('normalizes sourceCategories from the RPC response', async () => {
      mockCallRpc.mockResolvedValue(
        buildRpcProfile({ sourceCategories: ['  news  ', 'Blog', 'news'] }),
      );

      const profile = await preferencesApi.getInterestProfile(USER_ID);

      expect(profile!.sourceCategories).toEqual(['News', 'Blog']);
    });

    it('propagates errors from callRpc', async () => {
      const rpcError = new Error('RPC failed');
      mockCallRpc.mockRejectedValue(rpcError);

      await expect(preferencesApi.getInterestProfile(USER_ID)).rejects.toThrow('RPC failed');
    });
  });

  describe('saveInterestProfile', () => {
    it('calls callRpc("save_interest_profile") with normalized params', async () => {
      mockCallRpc.mockResolvedValue(buildRpcProfile());

      const profile = await preferencesApi.saveInterestProfile(USER_ID, {
        interests: VALID_INTERESTS,
        interestSummary: 'Tech enthusiast',
      });

      expect(mockCallRpc).toHaveBeenCalledWith('save_interest_profile', {
        p_interests: VALID_INTERESTS,
        p_source_categories: [],
        p_interest_summary: 'Tech enthusiast',
      });
      expect(profile.userId).toBe(USER_ID);
    });

    it('passes sourceCategories when provided', async () => {
      mockCallRpc.mockResolvedValue(
        buildRpcProfile({ sourceCategories: ['News', 'Blog'] }),
      );

      await preferencesApi.saveInterestProfile(USER_ID, {
        interests: VALID_INTERESTS,
        sourceCategories: ['News', 'Blog'],
        interestSummary: 'Summary',
      });

      expect(mockCallRpc).toHaveBeenCalledWith('save_interest_profile', {
        p_interests: VALID_INTERESTS,
        p_source_categories: ['News', 'Blog'],
        p_interest_summary: 'Summary',
      });
    });

    it('trims interestSummary before sending', async () => {
      mockCallRpc.mockResolvedValue(buildRpcProfile());

      await preferencesApi.saveInterestProfile(USER_ID, {
        interests: VALID_INTERESTS,
        interestSummary: '  My Summary  ',
      });

      expect(mockCallRpc).toHaveBeenCalledWith('save_interest_profile', {
        p_interests: VALID_INTERESTS,
        p_source_categories: [],
        p_interest_summary: 'My Summary',
      });
    });

    it('falls back to retrying without p_source_categories when the first call fails', async () => {
      mockCallRpc
        .mockRejectedValueOnce(new Error('first attempt failed'))
        .mockResolvedValueOnce(buildRpcProfile());

      const profile = await preferencesApi.saveInterestProfile(USER_ID, {
        interests: VALID_INTERESTS,
        sourceCategories: ['News', 'Blog'],
        interestSummary: 'Fallback',
      });

      expect(mockCallRpc).toHaveBeenCalledTimes(2);
      expect(mockCallRpc).toHaveBeenNthCalledWith(1, 'save_interest_profile', {
        p_interests: VALID_INTERESTS,
        p_source_categories: ['News', 'Blog'],
        p_interest_summary: 'Fallback',
      });
      expect(mockCallRpc).toHaveBeenNthCalledWith(2, 'save_interest_profile', {
        p_interests: VALID_INTERESTS,
        p_interest_summary: 'Fallback',
      });
      expect(profile.userId).toBe(USER_ID);
    });

    it('propagates the error when both RPC calls fail', async () => {
      mockCallRpc.mockRejectedValue(new Error('always fails'));

      await expect(
        preferencesApi.saveInterestProfile(USER_ID, {
          interests: VALID_INTERESTS,
          interestSummary: 'Summary',
        }),
      ).rejects.toThrow('always fails');
    });

    it('still validates minimum interests before calling RPC', async () => {
      await expect(
        preferencesApi.saveInterestProfile(USER_ID, {
          interests: ['AI'],
          interestSummary: 'Summary',
        }),
      ).rejects.toThrow('at least 5 interests');
      expect(mockCallRpc).not.toHaveBeenCalled();
    });
  });
});
