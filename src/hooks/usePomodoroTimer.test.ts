import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { usePomodoroTimer } from './usePomodoroTimer';

type TimerSnapshot = ReturnType<typeof usePomodoroTimer>;

describe('usePomodoroTimer (wall-clock accuracy)', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-22T12:00:00.000Z'));
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    jest.useRealTimers();
  });

  const mountTimer = (initialSeconds: number) => {
    const latest: { current: TimerSnapshot | null } = { current: null };
    const Harness: React.FC<{ initial: number }> = ({ initial }) => {
      latest.current = usePomodoroTimer(initial);
      return null;
    };

    act(() => {
      root.render(React.createElement(Harness, { initial: initialSeconds }));
    });

    return () => latest.current!;
  };

  it('tracks remaining time accurately from wall clock even if tab wakes up after long delay', () => {
    const getTimer = mountTimer(60);

    expect(getTimer().timeRemaining).toBe(60);
    expect(getTimer().isRunning).toBe(false);

    act(() => {
      getTimer().start();
    });

    expect(getTimer().isRunning).toBe(true);
    expect(getTimer().sessionId).toBe(1);

    // Simulate wall clock advancing 35 seconds (e.g., background tab throttle)
    act(() => {
      jest.setSystemTime(Date.now() + 35_000);
      document.dispatchEvent(new Event('visibilitychange'));
    });

    expect(getTimer().timeRemaining).toBe(25);
    expect(getTimer().isComplete).toBe(false);

    // Advance past end time
    act(() => {
      jest.setSystemTime(Date.now() + 26_000);
      jest.advanceTimersByTime(300);
    });

    expect(getTimer().timeRemaining).toBe(0);
    expect(getTimer().isRunning).toBe(false);
    expect(getTimer().isComplete).toBe(true);
  });

  it('pauses without losing elapsed time and restarts a new session after completion', () => {
    const getTimer = mountTimer(10);

    act(() => {
      getTimer().start();
    });
    expect(getTimer().sessionId).toBe(1);

    act(() => {
      jest.advanceTimersByTime(4_000);
    });
    expect(getTimer().timeRemaining).toBe(6);

    act(() => {
      getTimer().pause();
    });
    expect(getTimer().isRunning).toBe(false);
    expect(getTimer().timeRemaining).toBe(6);

    // Time passes while paused — remaining should not change
    act(() => {
      jest.advanceTimersByTime(10_000);
    });
    expect(getTimer().timeRemaining).toBe(6);

    // Resume keeps same sessionId and finishes remaining 6 seconds
    act(() => {
      getTimer().start();
    });
    expect(getTimer().sessionId).toBe(1);

    act(() => {
      jest.advanceTimersByTime(6_500);
    });
    expect(getTimer().isComplete).toBe(true);
    expect(getTimer().timeRemaining).toBe(0);

    // Starting after completion resets to full initialTime and increments sessionId
    act(() => {
      getTimer().start();
    });
    expect(getTimer().isRunning).toBe(true);
    expect(getTimer().isComplete).toBe(false);
    expect(getTimer().timeRemaining).toBe(10);
    expect(getTimer().sessionId).toBe(2);
  });

  it('extends remaining time via addTime while running and supports completeNow', () => {
    const getTimer = mountTimer(60);

    act(() => {
      getTimer().start();
    });

    act(() => {
      jest.advanceTimersByTime(10_000);
    });
    expect(getTimer().timeRemaining).toBe(50);

    // Extend by 5 minutes (300s)
    act(() => {
      getTimer().addTime(300);
    });
    expect(getTimer().timeRemaining).toBe(350);
    expect(getTimer().isRunning).toBe(true);

    // Finish early via completeNow
    act(() => {
      getTimer().completeNow();
    });
    expect(getTimer().isRunning).toBe(false);
    expect(getTimer().isComplete).toBe(true);
    expect(getTimer().timeRemaining).toBe(0);
  });
});
