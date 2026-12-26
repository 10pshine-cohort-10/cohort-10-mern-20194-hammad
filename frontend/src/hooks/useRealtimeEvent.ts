import { useContext, useEffect, useRef } from 'react';
import { RealtimeContext } from '../context/RealtimeContext';
import type { AppEvent, AppEvents } from '../types/realtime';

/** Runs the handler (always its latest version) for every such event from another tab. */
export function useRealtimeEvent<E extends AppEvent>(
  event: E,
  handler: (payload: AppEvents[E]) => void,
): void {
  const bus = useContext(RealtimeContext);
  const latest = useRef(handler);
  useEffect(() => {
    latest.current = handler;
  });
  useEffect(() => bus?.on(event, (payload) => latest.current(payload)), [bus, event]);
}
