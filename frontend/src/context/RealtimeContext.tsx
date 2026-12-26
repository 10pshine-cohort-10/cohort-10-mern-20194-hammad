import { createContext, type ReactElement, type ReactNode } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useSocket } from '../hooks/useSocket';
import type { EventBus } from '../utils/eventBus';

/** Null outside the provider (most tests): nothing is ever announced then. */
export const RealtimeContext = createContext<EventBus | null>(null);

/** The logged-in user's live connection. Mounted inside the protected layout. */
export function RealtimeProvider({ children }: { children: ReactNode }): ReactElement {
  const { user } = useAuth();
  const bus = useSocket(user?.id);
  return <RealtimeContext.Provider value={bus}>{children}</RealtimeContext.Provider>;
}
