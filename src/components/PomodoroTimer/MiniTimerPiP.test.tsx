import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { MiniTimerPiPContent } from './MiniTimerPiP';

describe('MiniTimerPiPContent', () => {
  let container: HTMLDivElement;
  let root: Root;

  const createProps = () => ({
    timeText: '18:42',
    endsAtText: '2:45 PM',
    activeTaskText: 'Ship PiP café redesign',
    drinkId: 'matcha-latte' as const,
    sessionKind: 'focus' as const,
    isRunning: true,
    isPaused: false,
    isComplete: false,
    progressPercent: 42,
    completedFocusInCycle: 2,
    sessionsPerCycle: 4,
    onToggleRun: jest.fn(),
    onReset: jest.fn(),
    onExtendFiveMinutes: jest.fn(),
    onCompleteActiveTask: jest.fn(),
    onStartNextSession: jest.fn(),
  });

  beforeEach(() => {
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  test('renders Caffeination brand identity, drink progress, active task, and cycle dots', () => {
    const props = createProps();
    act(() => {
      root.render(<MiniTimerPiPContent {...props} />);
    });

    expect(container.textContent).toContain('Caffeination');
    expect(container.textContent).toContain('18:42');
    expect(container.textContent).toContain('Ends 2:45 PM');
    expect(container.textContent).toContain('Kyoto Matcha Latte · 42%');
    expect(container.textContent).toContain('Ship PiP café redesign');
    expect(container.querySelector('[aria-label="Cycle 2 of 4"]')).not.toBeNull();
  });

  test('fires pause, +5m extend, reset, and 1-click task completion callbacks', () => {
    const props = createProps();
    act(() => {
      root.render(<MiniTimerPiPContent {...props} />);
    });

    const clickLabel = (label: string) => {
      const btn = container.querySelector(`[aria-label='${label}']`) as HTMLButtonElement | null;
      expect(btn).not.toBeNull();
      act(() => {
        btn!.click();
      });
    };

    clickLabel('Pause timer');
    expect(props.onToggleRun).toHaveBeenCalledTimes(1);

    clickLabel('Add 5 minutes');
    expect(props.onExtendFiveMinutes).toHaveBeenCalledTimes(1);

    clickLabel('Reset timer');
    expect(props.onReset).toHaveBeenCalledTimes(1);

    clickLabel('Mark "Ship PiP café redesign" complete');
    expect(props.onCompleteActiveTask).toHaveBeenCalledTimes(1);
  });

  test('renders paused state cleanly with calm Paused badge and Start control', () => {
    const props = createProps();
    act(() => {
      root.render(<MiniTimerPiPContent {...props} isRunning={false} isPaused={true} />);
    });

    expect(container.textContent).toContain('Paused');
    expect(container.querySelector('[aria-label="Start timer"]')).not.toBeNull();
  });

  test('renders break state with Sipping break label and hides focus task pill', () => {
    const props = createProps();
    act(() => {
      root.render(
        <MiniTimerPiPContent {...props} sessionKind="break" timeText="04:10" />
      );
    });

    expect(container.textContent).toContain('Sipping break');
    expect(container.textContent).not.toContain('Ship PiP café redesign');
  });

  test('renders celebratory completion state with Start Break action', () => {
    const props = createProps();
    act(() => {
      root.render(
        <MiniTimerPiPContent
          {...props}
          isRunning={false}
          isComplete={true}
          timeText="00:00"
          progressPercent={100}
        />
      );
    });

    expect(container.textContent).toContain('Brew Ready');
    expect(container.textContent).toContain('Kyoto Matcha Latte served');

    const startBreakBtn = container.querySelector('[aria-label="Start break"]') as HTMLButtonElement;
    expect(startBreakBtn).not.toBeNull();
    act(() => {
      startBreakBtn.click();
    });
    expect(props.onStartNextSession).toHaveBeenCalledTimes(1);
  });
});
