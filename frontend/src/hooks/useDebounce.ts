import { useCallback, useEffect, useRef } from 'react';

export interface Debounced<Args extends unknown[]> {
  /** Calls the callback after the delay, unless it is run again before that. */
  run: (...args: Args) => void;
  /** Drops a call that is still waiting. */
  cancel: () => void;
}

/** Delays a callback until it has not been run for `delayMs` (e.g. until typing pauses). */
export function useDebounce<Args extends unknown[]>(
  callback: (...args: Args) => void,
  delayMs: number,
): Debounced<Args> {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(callback);
  useEffect(() => {
    latest.current = callback;
  }, [callback]);

  const cancel = useCallback(() => clearTimeout(timer.current), []);
  const run = useCallback(
    (...args: Args) => {
      cancel();
      timer.current = setTimeout(() => latest.current(...args), delayMs);
    },
    [cancel, delayMs],
  );

  useEffect(() => cancel, [cancel]);
  return { run, cancel };
}
