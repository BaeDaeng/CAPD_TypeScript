import { useCallback, useEffect, useState, type DependencyList, type Dispatch, type SetStateAction } from 'react';

export interface UseAsyncDataOptions<T> {
  immediate?: boolean;
  initialData?: T;
}

export interface UseAsyncDataResult<T> {
  data: T;
  setData: Dispatch<SetStateAction<T>>;
  isLoading: boolean;
  error: Error | null;
  reload: () => Promise<T>;
}

export default function useAsyncData<T>(
  loader: () => Promise<T>,
  deps: DependencyList,
  options: UseAsyncDataOptions<T> & { initialData: T },
): UseAsyncDataResult<T>;
export default function useAsyncData<T>(
  loader: () => Promise<T>,
  deps?: DependencyList,
  options?: { immediate?: boolean; initialData?: null },
): UseAsyncDataResult<T | null>;
export default function useAsyncData<T>(
  loader: () => Promise<T>,
  deps: DependencyList = [],
  options: UseAsyncDataOptions<T | null> = {},
): UseAsyncDataResult<T | null> {
  const { immediate = true, initialData = null } = options;
  const [data, setData] = useState<T | null>(initialData);
  const [isLoading, setIsLoading] = useState(immediate);
  const [error, setError] = useState<Error | null>(null);

  const reload = useCallback(async (): Promise<T> => {
    setIsLoading(true);
    setError(null);

    try {
      const nextData = await loader();
      setData(nextData);
      return nextData;
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError : new Error(String(loadError)));
      throw loadError;
    } finally {
      setIsLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    if (!immediate) return undefined;

    let ignore = false;

    const load = async (): Promise<void> => {
      setIsLoading(true);
      setError(null);

      try {
        const nextData = await loader();
        if (!ignore) setData(nextData);
      } catch (loadError) {
        if (!ignore) setError(loadError instanceof Error ? loadError : new Error(String(loadError)));
      } finally {
        if (!ignore) setIsLoading(false);
      }
    };

    load();

    return () => {
      ignore = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return {
    data,
    setData,
    isLoading,
    error,
    reload,
  };
}
