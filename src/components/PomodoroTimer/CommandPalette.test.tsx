import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { CommandPalette, PaletteCommand } from './CommandPalette';

describe('CommandPalette', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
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
  });

  const renderPalette = (overrides?: {
    query?: string;
    onClose?: () => void;
    onToggleTimer?: () => void;
    onResetTimer?: () => void;
    commands?: PaletteCommand[];
  }) => {
    const ran: string[] = [];
    const commands: PaletteCommand[] =
      overrides?.commands ??
      [
        {
          id: 'start',
          title: 'Start timer',
          group: 'Timer',
          keywords: ['play'],
          run: () => ran.push('start'),
        },
        {
          id: 'reset',
          title: 'Reset timer',
          group: 'Timer',
          keywords: ['restart'],
          run: () => ran.push('reset'),
        },
        {
          id: 'analytics',
          title: 'Open analytics',
          group: 'App',
          keywords: ['stats'],
          run: () => ran.push('analytics'),
        },
      ];

    const props = {
      isOpen: true,
      commands,
      query: overrides?.query ?? '',
      onQueryChange: jest.fn(),
      onClose: overrides?.onClose ?? jest.fn(),
      onToggleTimer: overrides?.onToggleTimer ?? jest.fn(),
      onResetTimer: overrides?.onResetTimer ?? jest.fn(),
    };

    act(() => {
      root.render(React.createElement(CommandPalette, props));
    });

    return { ran, props };
  };

  it('renders searchable commands when open', () => {
    renderPalette();
    expect(container.querySelector('[data-testid="command-palette"]')).not.toBeNull();
    expect(container.textContent).toContain('Start timer');
    expect(container.textContent).toContain('Open analytics');
  });

  it('filters commands from the current query', () => {
    renderPalette({ query: 'analytics' });
    expect(container.textContent).toContain('Open analytics');
    expect(container.textContent).not.toContain('Start timer');
  });

  it('runs the selected command on Enter after arrow navigation', () => {
    const { ran } = renderPalette();
    const dialog = container.querySelector('[data-testid="command-palette"]') as HTMLElement;

    act(() => {
      dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    });
    act(() => {
      dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });

    expect(ran).toEqual(['reset']);
  });

  it('closes on Escape', () => {
    const onClose = jest.fn();
    renderPalette({ onClose });
    const dialog = container.querySelector('[data-testid="command-palette"]') as HTMLElement;

    act(() => {
      dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });

    expect(onClose).toHaveBeenCalled();
  });

  it('starts or resets the timer from empty-query shortcuts', () => {
    const onToggleTimer = jest.fn();
    const onResetTimer = jest.fn();
    renderPalette({ onToggleTimer, onResetTimer });
    const dialog = container.querySelector('[data-testid="command-palette"]') as HTMLElement;

    act(() => {
      dialog.dispatchEvent(
        new KeyboardEvent('keydown', { key: ' ', code: 'Space', bubbles: true })
      );
    });
    act(() => {
      dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'r', bubbles: true }));
    });

    expect(onToggleTimer).toHaveBeenCalled();
    expect(onResetTimer).toHaveBeenCalled();
  });
});
