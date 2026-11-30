import { useCallback, useEffect, useRef, useState } from 'preact/hooks'
import { errorMessage } from './api'

/** Loads async data with loading/error state and manual reload. Ignores stale responses. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true })
  const run = useRef(0)
  const load = useCallback(() => {
    const id = ++run.current
    setState((s) => ({ ...s, loading: true, error: null }))
    fn()
      .then((data) => id === run.current && setState({ data, error: null, loading: false }))
      .catch((e) => id === run.current && setState((s) => ({ data: s.data, error: errorMessage(e), loading: false })))
  }, deps) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(load, [load])
  return { ...state, reload: load }
}
