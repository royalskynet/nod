import { useCallback, useEffect, useRef, useState } from 'react';
import { apiResponse } from '../lib/api';

export type MuseLoad = <T>(path: string, options?: RequestInit) => Promise<T>;

export function museRequest(
  send: (path: string, options?: RequestInit) => Promise<Response>,
): MuseLoad {
  return async <T>(path: string, options?: RequestInit): Promise<T> => {
    const response = await send(path, options);
    if (response.status === 204) return undefined as T;
    if (!response.ok) {
      const body = (await response.json().catch(() => null)) as { error?: unknown } | null;
      throw new Error(
        typeof body?.error === 'string' ? body.error : `Request failed (${response.status})`,
      );
    }
    return (await response.json()) as T;
  };
}

export const museLoad: MuseLoad = museRequest(apiResponse);

export function useMuseData<T>(
  path: string | null,
  load: MuseLoad = museLoad,
): {
  data: T | undefined;
  error: string | undefined;
  loading: boolean;
  refresh: () => void;
} {
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState<{
    data: T | undefined;
    error: string | undefined;
    loading: boolean;
  }>({ data: undefined, error: undefined, loading: path !== null });
  const previousPath = useRef(path);
  const refresh = useCallback(() => setNonce((value) => value + 1), []);

  useEffect(() => {
    if (path === null) {
      previousPath.current = path;
      setState({ data: undefined, error: undefined, loading: false });
      return;
    }
    const currentPath = path;
    let active = true;
    const changed = previousPath.current !== path;
    previousPath.current = path;
    setState((current) => ({
      data: changed ? undefined : current.data,
      error: undefined,
      loading: true,
    }));
    async function run() {
      try {
        const data = await load<T>(currentPath);
        if (!active) return;
        setState({ data, error: undefined, loading: false });
      } catch (error) {
        if (!active) return;
        setState((current) => ({
          data: current.data,
          error: error instanceof Error ? error.message : String(error),
          loading: false,
        }));
      }
    }
    void run();
    return () => {
      active = false;
    };
  }, [path, load, nonce]);

  return { ...state, refresh };
}
