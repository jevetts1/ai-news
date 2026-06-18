import { MINIMUM_INTERESTS } from '../data/defaultInterests';
import type { SaveInterestProfileInput, UserInterestProfile } from '../types/preferences';
import { callRpc, isSupabaseConfigured } from './supabaseClient';

const STORAGE_PREFIX = 'signal-desk-interests:';

const delay = (milliseconds = 160) =>
  new Promise((resolve) => {
    window.setTimeout(resolve, milliseconds);
  });

const normalizeInterest = (interest: string) =>
  interest.trim().replace(/\s+/g, ' ').replace(/^./, (character) => character.toUpperCase());

const uniqueInterests = (interests: string[]) => {
  const seen = new Set<string>();

  return interests.reduce<string[]>((result, interest) => {
    const normalized = normalizeInterest(interest);
    const key = normalized.toLowerCase();

    if (!normalized || seen.has(key)) {
      return result;
    }

    seen.add(key);
    return [...result, normalized];
  }, []);
};

const normalizeProfile = (profile: UserInterestProfile | null): UserInterestProfile | null => {
  if (!profile) {
    return null;
  }

  return {
    ...profile,
    sourceCategories: uniqueInterests(profile.sourceCategories ?? []),
  };
};

const getStoredProfile = (userId: string): UserInterestProfile | null => {
  const storedProfile = window.localStorage.getItem(`${STORAGE_PREFIX}${userId}`);

  if (!storedProfile) {
    return null;
  }

  try {
    return normalizeProfile(JSON.parse(storedProfile) as UserInterestProfile);
  } catch {
    window.localStorage.removeItem(`${STORAGE_PREFIX}${userId}`);
    return null;
  }
};

export const preferencesApi = {
  async getInterestProfile(userId: string): Promise<UserInterestProfile | null> {
    if (isSupabaseConfigured) {
      return normalizeProfile(await callRpc<UserInterestProfile | null>('get_interest_profile'));
    }

    await delay();
    return getStoredProfile(userId);
  },

  async saveInterestProfile(userId: string, input: SaveInterestProfileInput): Promise<UserInterestProfile> {
    const nextInterests = uniqueInterests(input.interests);
    const nextSourceCategories = uniqueInterests(input.sourceCategories ?? []);

    if (nextInterests.length < MINIMUM_INTERESTS) {
      throw new Error(`Choose at least ${MINIMUM_INTERESTS} interests.`);
    }

    if (isSupabaseConfigured) {
      try {
        return normalizeProfile(await callRpc<UserInterestProfile>('save_interest_profile', {
          p_interests: nextInterests,
          p_source_categories: nextSourceCategories,
          p_interest_summary: input.interestSummary.trim(),
        })) as UserInterestProfile;
      } catch {
        return normalizeProfile(await callRpc<UserInterestProfile>('save_interest_profile', {
          p_interests: nextInterests,
          p_interest_summary: input.interestSummary.trim(),
        })) as UserInterestProfile;
      }
    }

    await delay(180);

    const now = new Date().toISOString();
    const existingProfile = getStoredProfile(userId);
    const profile: UserInterestProfile = {
      userId,
      interests: nextInterests,
      sourceCategories: nextSourceCategories,
      interestSummary: input.interestSummary.trim(),
      completedAt: existingProfile?.completedAt ?? now,
      updatedAt: now,
    };

    window.localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(profile));
    return profile;
  },
};
