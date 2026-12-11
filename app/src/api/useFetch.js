import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Small data-fetching hook.
 *   const { data, error, loading, retry, setData } = useFetch((signal) => getClass(slug, { signal }), [slug]);
 * - `fetcher(signal)` returns a promise; pass `signal` to the API function so stale requests are cancelled.
 * - Re-runs when `deps` change; `retry()` re-runs manually (e.g. ErrorState's button).
 * - Pass `null` as fetcher to skip (e.g. while params are missing).
 */
export function useFetch(fetcher, deps = []) {
  const [state, setState] = useState({ data: null, error: null, loading: fetcher != null });
  const [nonce, setNonce] = useState(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    const fn = fetcherRef.current;
    if (!fn) {
      setState({ data: null, error: null, loading: false });
      return undefined;
    }
    const ctrl = new AbortController();
    setState((s) => ({ data: s.data, error: null, loading: true }));
    Promise.resolve()
      .then(() => fn(ctrl.signal))
      .then(
        (data) => {
          if (!ctrl.signal.aborted) setState({ data, error: null, loading: false });
        },
        (error) => {
          if (!ctrl.signal.aborted) setState({ data: null, error, loading: false });
        },
      );
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  const retry = useCallback(() => setNonce((n) => n + 1), []);
  const setData = useCallback((data) => setState((s) => ({ ...s, data })), []);
  return { ...state, retry, setData };
}
