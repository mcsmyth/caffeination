import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { CommandPalette } from './CommandPalette';
import { PaletteCommand } from '../../utils/commandPaletteUtils';

describe('CommandPalette interactive behavior', () => {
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

  const setInputValue = (input: HTMLInputElement, value: string) => {
    const nativeSetter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype,
      'value'
    )?.set;
    nativeSetter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };

  it('filters commands with typeahead, autocompletes on Tab, and executes on Enter', () => {
    let executed = '';
    let closed = false;

    const commands: PaletteCommand[] = [
      {
        id: 'pomodoro',
        title: 'Pomodoro (25 min)',
        category: 'Timer',
        iconName: 'coffee',
        onSelect: () => {
          executed = 'pomodoro';
        },
      },
      {
        id: 'short-break',
        title: 'Short Break (5 min)',
        category: 'Timer',
        iconName: 'clock',
        onSelect: () => {
          executed = 'short-break';
        },
      },
    ];

    act(() => {
      root.render(
        <CommandPalette
          isOpen={true}
          onClose={() => {
            closed = true;
          }}
          commands={commands}
        />
      );
    });

    const input = container.querySelector('input[role="combobox"]') as HTMLInputElement;
    expect(input).not.toBeNull();

    // Type prefix "sho"
    act(() => {
      setInputValue(input, 'sho');
    });

    // Ghost text should show remaining suffix "rt Break (5 min)"
    expect(container.textContent).toContain('rt Break (5 min)');

    // Press Tab to accept inline typeahead completion
    act(() => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    });
    expect(input.value).toBe('Short Break (5 min)');

    // Press Enter to run command and close palette
    act(() => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(executed).toBe('short-break');
    expect(closed).toBe(true);
  });

  it('supports arrow navigation and quick-adding a task from search query', () => {
    let addedTask = '';
    let closed = false;

    const commands: PaletteCommand[] = [
      {
        id: 'settings',
        title: 'Open Settings',
        category: 'Navigation & Data',
        iconName: 'settings',
        onSelect: () => {},
      },
    ];

    act(() => {
      root.render(
        <CommandPalette
          isOpen={true}
          onClose={() => {
            closed = true;
          }}
          commands={commands}
          onQuickAddTask={(text) => {
            addedTask = text;
          }}
        />
      );
    });

    const input = container.querySelector('input[role="combobox"]') as HTMLInputElement;

    act(() => {
      setInputValue(input, 'Buy espresso beans');
    });

    // Quick-add option should be the active result when no command matches
    expect(container.textContent).toContain('Add task "Buy espresso beans"');

    act(() => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });

    expect(addedTask).toBe('Buy espresso beans');
    expect(closed).toBe(true);
  });
});
