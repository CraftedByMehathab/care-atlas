"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiClientError, getJson } from "@/lib/client/api";

/** Loads one /api/v1 resource and reloads it on demand. A null path loads nothing. */
export function useResource<T>(path: string | null) {
  const [state, setState] = useState<{
    path: string | null;
    data: T | null;
    error: ApiClientError | null;
  }>({ path: null, data: null, error: null });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!path) return;
    let current = true;
    getJson<T>(path)
      .then((data) => current && setState({ path, data, error: null }))
      .catch(
        (error: ApiClientError) =>
          current && setState({ path, data: null, error }),
      );
    return () => {
      current = false;
    };
  }, [path, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const fresh = state.path === path;
  return {
    data: fresh ? state.data : null,
    error: fresh ? state.error : null,
    loading: Boolean(path) && !fresh,
    reload,
  };
}
