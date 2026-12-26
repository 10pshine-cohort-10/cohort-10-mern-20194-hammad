import { renderHook } from '@testing-library/react';
import { useDebounce } from './useDebounce';

describe('useDebounce', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('runs once, with the last arguments, after the pause', () => {
    const callback = jest.fn();
    const { result } = renderHook(() => useDebounce(callback, 300));

    result.current.run('a');
    jest.advanceTimersByTime(299);
    result.current.run('ab');
    jest.advanceTimersByTime(299);
    expect(callback).not.toHaveBeenCalled();

    jest.advanceTimersByTime(1);
    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith('ab');
  });

  it('calls the newest callback', () => {
    const [first, second] = [jest.fn(), jest.fn()];
    const { result, rerender } = renderHook(({ cb }) => useDebounce(cb, 300), {
      initialProps: { cb: first },
    });
    result.current.run();
    rerender({ cb: second });
    jest.advanceTimersByTime(300);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('can be cancelled, and unmounting cancels too', () => {
    const callback = jest.fn();
    const { result, unmount } = renderHook(() => useDebounce(callback, 300));
    result.current.run();
    result.current.cancel();
    jest.advanceTimersByTime(300);

    result.current.run();
    unmount();
    jest.advanceTimersByTime(300);
    expect(callback).not.toHaveBeenCalled();
  });
});
