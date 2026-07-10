import { useEffect, useMemo, useState } from 'react';
import { MINIMUM_INTERESTS } from '../data/defaultInterests';
import { preferencesApi } from '../services/preferencesApi';
import type { UserInterestProfile } from '../types/preferences';

export const useUserInterests = (userId: string | null, enabled: boolean) => {
  const [profile, setProfile] = useState<UserInterestProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    if (!enabled || !userId) {
      setProfile(null);
      setIsLoading(false);
      return () => {
        isMounted = false;
      };
    }

    setIsLoading(true);
    setError(null);
    preferencesApi.getInterestProfile(userId).then((nextProfile) => {
      if (!isMounted) {
        return;
      }

      setProfile(nextProfile);
      setIsLoading(false);
    }).catch((caughtError) => {
      if (!isMounted) {
        return;
      }

      const message = caughtError instanceof Error ? caughtError.message : 'Unable to load interests.';
      setError(message);
      setIsLoading(false);
    });

    return () => {
      isMounted = false;
    };
  }, [enabled, userId]);

  const hasCompletedInterests = useMemo(
    () => Boolean(profile && profile.interests.length >= MINIMUM_INTERESTS),
    [profile],
  );

  const saveInterests = async (interests: string[], interestSummary: string, sourceCategories?: string[]) => {
    if (!userId) {
      return;
    }

    setError(null);

    try {
      setProfile(await preferencesApi.saveInterestProfile(userId, { interests, sourceCategories, interestSummary }));
    } catch (caughtError) {
      const message = caughtError instanceof Error ? caughtError.message : 'Unable to save interests.';
      setError(message);
    }
  };

  return {
    profile,
    isLoading,
    error,
    hasCompletedInterests,
    saveInterests,
  };
};
