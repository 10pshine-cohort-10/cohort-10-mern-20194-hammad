import type { ReactElement } from 'react';
import type { ToastItem } from '../../context/ToastContext';
import styles from './Toast.module.css';

type Props = {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
};

/**
 * Renders the toast stack. Errors use role="alert" (announced at once); others use
 * role="status" (announced politely).
 */
export function ToastViewport({ toasts, onDismiss }: Props): ReactElement {
  return (
    <div className={styles.viewport}>
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`${styles.toast} ${styles[toast.kind]}`}
          role={toast.kind === 'error' ? 'alert' : 'status'}
        >
          <span className={styles.message}>{toast.message}</span>
          {toast.action && (
            <button
              type="button"
              className={styles.action}
              onClick={() => {
                onDismiss(toast.id);
                toast.action?.onClick();
              }}
            >
              {toast.action.label}
            </button>
          )}
          <button
            type="button"
            className={styles.dismiss}
            onClick={() => onDismiss(toast.id)}
            aria-label="Dismiss notification"
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
