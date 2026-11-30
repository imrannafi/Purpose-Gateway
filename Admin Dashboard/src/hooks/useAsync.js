import { useEffect, useRef, useState } from 'react';

/**
 * Runs `loader` whenever `deps` change (while `enabled`). Returns `[data, loading]`.
 * The previous data is kept while a new request is in flight; stale responses are ignored.
 */
export function useAsync(loader, deps, { enabled = true, onError } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    setLoading(true);
    loaderRef.current()
      .then((result) => { if (!cancelled) { setData(result); setLoading(false); } })
      .catch((error) => { if (!cancelled) onErrorRef.current?.(error); });
    return () => { cancelled = true; };
  }, [enabled, ...deps]); // eslint-disable-line react-hooks/exhaustive-deps

  return [data, loading];
}
