import { useCallback, useEffect, useRef, useState } from 'react';

interface UseApiState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

interface UseApiResult<T, P> {
  data: T | null;
  loading: boolean;
  error: string | null;
  refetch: (params?: P) => Promise<void>;
  params: P;
}

interface UseApiOptions<T, P> {
  fetcher: (params: P) => Promise<T>;
  initialParams: P;
  immediate?: boolean;
}

/**
 * Generic data-fetching hook.
 * SRP: one hook per data source, fully typed, no prop drilling.
 */
export function useApi<T, P>({
  fetcher,
  initialParams,
  immediate = true,
}: UseApiOptions<T, P>): UseApiResult<T, P> {
  const [state, setState] = useState<UseApiState<T>>({
    data: null,
    loading: immediate,
    error: null,
  });
  const [params, setParams] = useState<P>(initialParams);
  const paramsRef = useRef(initialParams);
  const requestId = useRef(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  const refetch = useCallback(
    async (overrideParams?: P) => {
      const p = overrideParams ?? paramsRef.current;
      const id = ++requestId.current;
      paramsRef.current = p;
      setParams(p);
      setState((prev) => ({ ...prev, loading: true, error: null }));
      try {
        const result = await fetcherRef.current(p);
        if (id !== requestId.current) return;
        setState({ data: result, loading: false, error: null });
      } catch (e) {
        if (id !== requestId.current) return;
        setState((prev) => ({
          ...prev,
          loading: false,
          error: e instanceof Error ? e.message : 'Unknown error',
        }));
      }
    },
    [],
  );

  // Run immediately on mount only
  const refetchRef = useRef(refetch);
  refetchRef.current = refetch;

  useEffect(() => {
    if (immediate) {
      refetchRef.current(initialParams);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { ...state, refetch, params };
}
