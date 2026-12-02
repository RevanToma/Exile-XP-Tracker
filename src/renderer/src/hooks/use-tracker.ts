import { useCallback, useEffect, useState } from 'react';
import type { AppSnapshot, TrackerSettingsPatch } from '@shared/types';

interface TrackerHook {
  snapshot: AppSnapshot | null;
  loading: boolean;
  error: string | null;
  updateSettings(patch: TrackerSettingsPatch): Promise<AppSnapshot>;
  refresh(): Promise<void>;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'The operation failed.';
}

export function useTracker(): TrackerHook {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    try {
      const next = await window.exileApi.getSnapshot();
      setSnapshot(next);
      setError(null);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = window.exileApi.onSnapshot((next) => {
      setSnapshot(next);
      setLoading(false);
    });
    void refresh();
    return unsubscribe;
  }, [refresh]);

  const updateSettings = useCallback(
    async (patch: TrackerSettingsPatch): Promise<AppSnapshot> => {
      try {
        const next = await window.exileApi.updateSettings(patch);
        setSnapshot(next);
        setError(null);
        return next;
      } catch (requestError) {
        const message = errorMessage(requestError);
        setError(message);
        throw requestError;
      }
    },
    [],
  );

  return { snapshot, loading, error, updateSettings, refresh };
}
