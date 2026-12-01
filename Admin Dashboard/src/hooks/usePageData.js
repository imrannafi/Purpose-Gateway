import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Loads a page's data snapshot.
 *
 * `load()` clears the current snapshot (so the loading skeleton is shown, as in the
 * original dashboard) and resolves with the fresh data. Pass `{ silent: true }` to keep
 * the current content on screen while reloading. Stale responses are ignored.
 */
export function usePageData(loader) {
  const [data, setData] = useState(null);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const requestRef = useRef(0);
  const mountedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  const load = useCallback(async ({ silent = false } = {}) => {
    const request = ++requestRef.current;
    if (!silent) setData(null);
    const result = await loaderRef.current();
    if (request === requestRef.current && mountedRef.current) setData(result);
    return result;
  }, []);

  return [data, load];
}

/** Runs `handler` when Escape is pressed while `active` is true. */
export function useEscape(active, handler) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;
  useEffect(() => {
    if (!active) return undefined;
    const onKeyDown = (event) => { if (event.key === 'Escape') handlerRef.current(event); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [active]);
}
