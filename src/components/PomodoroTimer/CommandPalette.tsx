import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import {
  filterPaletteCommands,
  getEmptyQueryTimerShortcut,
  getPaletteToggleShortcutLabel,
  wrapIndex,
} from '../../utils/commandPaletteUtils';

export interface PaletteCommand {
  id: string;
  title: string;
  description?: string;
  group: string;
  shortcut?: string;
  keywords: string[];
  run: () => void;
}

interface CommandPaletteProps {
  isOpen: boolean;
  commands: PaletteCommand[];
  query: string;
  onQueryChange: (query: string) => void;
  onClose: () => void;
  onToggleTimer: () => void;
  onResetTimer: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  commands,
  query,
  onQueryChange,
  onClose,
  onToggleTimer,
  onResetTimer,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const visibleCommands = useMemo(
    () => filterPaletteCommands(commands, query),
    [commands, query]
  );

  useEffect(() => {
    if (!isOpen) return;
    previouslyFocusedRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSelectedIndex(0);
    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    return () => {
      window.cancelAnimationFrame(frame);
      const previous = previouslyFocusedRef.current;
      if (previous && document.contains(previous)) {
        previous.focus();
      }
    };
  }, [isOpen]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (selectedIndex >= visibleCommands.length) {
      setSelectedIndex(Math.max(0, visibleCommands.length - 1));
    }
  }, [selectedIndex, visibleCommands.length]);

  useEffect(() => {
    if (!isOpen) return;
    const selected = listRef.current?.querySelector<HTMLElement>(
      `[data-command-index="${selectedIndex}"]`
    );
    if (selected && typeof selected.scrollIntoView === 'function') {
      selected.scrollIntoView({ block: 'nearest' });
    }
  }, [isOpen, selectedIndex, visibleCommands]);

  if (!isOpen) return null;

  const runSelected = () => {
    const command = visibleCommands[selectedIndex];
    if (!command) return;
    command.run();
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelectedIndex((index) => wrapIndex(index, 1, visibleCommands.length));
      return;
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelectedIndex((index) => wrapIndex(index, -1, visibleCommands.length));
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      runSelected();
      return;
    }

    if (event.key === 'Tab') {
      event.preventDefault();
      inputRef.current?.focus();
      return;
    }

    const nativeEvent = event.nativeEvent;
    const timerShortcut = getEmptyQueryTimerShortcut(nativeEvent, query);
    if (timerShortcut === 'toggle') {
      event.preventDefault();
      onToggleTimer();
      return;
    }
    if (timerShortcut === 'reset') {
      event.preventDefault();
      onResetTimer();
    }
  };

  const shortcutLabel = getPaletteToggleShortcutLabel();

  return (
    <>
      <div
        className="fixed inset-0 z-[80] bg-black/55 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
        data-testid="command-palette-backdrop"
      />
      <div className="fixed inset-0 z-[90] flex items-start justify-center px-4 pt-[12vh] pointer-events-none">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="command-palette-title"
          data-testid="command-palette"
          className="pointer-events-auto w-full max-w-xl overflow-hidden rounded-xl border-2 border-gray-500/80 bg-[#1f1f1f] text-gray-50 shadow-[6px_6px_0_0_rgba(0,0,0,0.55)]"
          onKeyDown={handleKeyDown}
        >
          <div className="flex items-center gap-3 border-b-2 border-gray-600/80 bg-[#2a2a2a] px-4 py-3">
            <Search className="h-5 w-5 flex-shrink-0 text-gray-300" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <h2 id="command-palette-title" className="sr-only">
                Command palette
              </h2>
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(event) => onQueryChange(event.target.value)}
                placeholder="Search timer, tasks, music, settings…"
                className="w-full bg-transparent text-base text-gray-50 placeholder:text-gray-400 focus:outline-none"
                aria-label="Search commands"
                aria-controls="command-palette-list"
                aria-autocomplete="list"
                autoComplete="off"
                spellCheck={false}
                data-testid="command-palette-input"
              />
            </div>
            <kbd className="hidden sm:inline-flex rounded border border-gray-500/70 bg-[#1f1f1f] px-2 py-1 font-mono text-xs text-gray-200">
              {shortcutLabel}
            </kbd>
          </div>

          <div
            ref={listRef}
            id="command-palette-list"
            role="listbox"
            aria-label="Commands"
            className="max-h-[min(24rem,50vh)] overflow-y-auto py-2"
          >
            {visibleCommands.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-gray-400">
                No matching café commands.
              </p>
            ) : (
              visibleCommands.map((command, index) => {
                const previousGroup = index > 0 ? visibleCommands[index - 1].group : null;
                const showGroup = command.group !== previousGroup;
                const selected = index === selectedIndex;
                return (
                  <React.Fragment key={command.id}>
                    {showGroup && (
                      <div className="px-4 pb-1 pt-2 font-mono text-[10px] uppercase tracking-[0.18em] text-gray-400">
                        {command.group}
                      </div>
                    )}
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      data-command-index={index}
                      data-testid={`command-palette-item-${command.id}`}
                      className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors ${
                        selected
                          ? 'bg-white/15 text-gray-50'
                          : 'text-gray-200 hover:bg-white/10'
                      }`}
                      onMouseEnter={() => setSelectedIndex(index)}
                      onClick={() => command.run()}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold">{command.title}</span>
                        {command.description && (
                          <span className="block truncate text-xs text-gray-400">
                            {command.description}
                          </span>
                        )}
                      </span>
                      {command.shortcut && (
                        <kbd className="flex-shrink-0 rounded border border-gray-500/70 bg-[#141414] px-1.5 py-0.5 font-mono text-[11px] text-gray-200">
                          {command.shortcut}
                        </kbd>
                      )}
                    </button>
                  </React.Fragment>
                );
              })
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t-2 border-gray-600/80 bg-[#171717] px-4 py-2 font-mono text-[11px] text-gray-400">
            <span>↑↓ navigate</span>
            <span>Enter run</span>
            <span>Esc close</span>
            <span>Space start/pause</span>
            <span>R reset</span>
          </div>
        </div>
      </div>
    </>
  );
};
