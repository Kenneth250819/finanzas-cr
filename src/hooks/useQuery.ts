import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useApp } from '@/context/AppProvider';

/**
 * Load data from SQLite whenever the screen gains focus or the app revision
 * changes (after any write). Keeps the previous data while reloading.
 */
export function useQuery<T>(loader: () => Promise<T>, initial: T, deps: unknown[] = []) {
  const { revision } = useApp();
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(true);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(async (active: { current: boolean }) => {
    try {
      const result = await loaderRef.current();
      if (active.current) setData(result);
    } catch {
      // Do not log financial data. Screens show their own error states on actions.
    } finally {
      if (active.current) setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      const active = { current: true };
      setLoading(true);
      run(active);
      return () => {
        active.current = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [revision, run, ...deps]),
  );

  return { data, setData, loading };
}
