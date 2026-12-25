import type { AppEvent, AppEvents } from '../types/realtime';

type Handler<E extends AppEvent> = (payload: AppEvents[E]) => void;

/** Passes realtime events on to the parts of the app that listen. */
export interface EventBus {
  /** Returns a function that stops listening. */
  on<E extends AppEvent>(event: E, handler: Handler<E>): () => void;
  emit<E extends AppEvent>(event: E, payload: AppEvents[E]): void;
}

export function createEventBus(): EventBus {
  const handlers = new Map<AppEvent, Set<Handler<never>>>();
  return {
    on(event, handler) {
      const known = handlers.get(event) ?? new Set();
      handlers.set(event, known.add(handler));
      return () => known.delete(handler);
    },
    emit(event, payload) {
      handlers.get(event)?.forEach((handler) => (handler as Handler<typeof event>)(payload));
    },
  };
}
