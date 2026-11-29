import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Loads data with `loader()` on mount (and when `deps` change).
 * `reload()` refetches in place, keeping the current data visible meanwhile.
 */
export function useAsyncData(loader, deps = []) {
  const [state, setState] = useState({ data: null, error: null });
  const alive = useRef(true);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const reload = useCallback(
    () =>
      Promise.resolve()
        .then(() => loaderRef.current())
        .then(
          (data) => { if (alive.current) setState({ data, error: null }); },
          (error) => { if (alive.current) setState((s) => ({ data: s.data, error })); }
        ),
    []
  );

  useEffect(() => {
    alive.current = true;
    reload();
    return () => { alive.current = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data: state.data, error: state.error, reload };
}
