import { useContext } from 'react';
import { ToastContext, type ToastApi } from '../context/ToastContext';

/** Shows toast notifications: toast.success('Saved'), toast.error('Could not save'). */
export function useToast(): ToastApi {
  const api = useContext(ToastContext);
  if (!api) throw new Error('useToast must be used inside <ToastProvider>');
  return api;
}
