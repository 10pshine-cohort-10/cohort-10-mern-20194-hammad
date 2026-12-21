import { act, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactElement } from 'react';
import { TOAST_DURATION_MS, ToastProvider } from '../../context/ToastContext';
import { useToast } from '../../hooks/useToast';

function Trigger(): ReactElement {
  const toast = useToast();
  return (
    <>
      <button type="button" onClick={() => toast.success('Note saved')}>
        success
      </button>
      <button type="button" onClick={() => toast.error('Could not save')}>
        error
      </button>
    </>
  );
}

describe('Toast', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('shows a success toast as a status and an error toast as an alert', async () => {
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );

    await userEvent.click(screen.getByRole('button', { name: 'success' }));
    await userEvent.click(screen.getByRole('button', { name: 'error' }));

    expect(screen.getByRole('status')).toHaveTextContent('Note saved');
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save');
  });

  it('can be dismissed', async () => {
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'success' }));

    await userEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));

    expect(screen.queryByText('Note saved')).not.toBeInTheDocument();
  });

  it('disappears on its own after its duration', () => {
    jest.useFakeTimers();
    render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );

    act(() => screen.getByRole('button', { name: 'success' }).click());
    expect(screen.getByText('Note saved')).toBeInTheDocument();

    act(() => jest.advanceTimersByTime(TOAST_DURATION_MS.success));
    expect(screen.queryByText('Note saved')).not.toBeInTheDocument();
  });

  it('useToast throws outside the provider', () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(() => useToast())).toThrow(/inside <ToastProvider>/);
  });
});
