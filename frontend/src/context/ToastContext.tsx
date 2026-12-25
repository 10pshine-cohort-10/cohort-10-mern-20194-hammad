import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { ToastViewport } from '../components/common/Toast';

export type ToastKind = 'success' | 'error' | 'info';

/** A button in the toast, such as Undo. Clicking it also closes the toast. */
export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  action?: ToastAction;
  /** How long it stays up, if not the usual time for its kind. */
  durationMs?: number;
}

export interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
  action?: ToastAction;
}

export interface ToastApi {
  show: (message: string, kind?: ToastKind, options?: ToastOptions) => void;
  success: (message: string, options?: ToastOptions) => void;
  error: (message: string) => void;
  dismiss: (id: number) => void;
}

export const ToastContext = createContext<ToastApi | null>(null);

/** How long a toast stays up. Errors stay longer so they can be read. */
export const TOAST_DURATION_MS: Record<ToastKind, number> = {
  success: 4000,
  info: 4000,
  error: 7000,
};

/** A toast with a button stays longer, so there is time to press it. */
export const ACTION_TOAST_DURATION_MS = 8000;

const MAX_TOASTS = 4;

type Props = { children: ReactNode };

export function ToastProvider({ children }: Props): ReactElement {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback(
    (message: string, kind: ToastKind = 'info', { action, durationMs }: ToastOptions = {}) => {
      const id = nextId.current++;
      const toast: ToastItem = { id, kind, message, ...(action && { action }) };
      setToasts((current) => [...current, toast].slice(-MAX_TOASTS));
      const duration = durationMs ?? (action ? ACTION_TOAST_DURATION_MS : TOAST_DURATION_MS[kind]);
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), duration),
      );
    },
    [dismiss],
  );

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((timer) => clearTimeout(timer));
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      show,
      success: (message, options) => show(message, 'success', options),
      error: (message) => show(message, 'error'),
      dismiss,
    }),
    [show, dismiss],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <ToastViewport toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}
