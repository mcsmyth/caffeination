import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  CloudRain,
  Coffee,
  CornerDownLeft,
  Disc3,
  Download,
  FileSpreadsheet,
  Flame,
  Image as ImageIcon,
  Keyboard,
  List,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  Music,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  Settings,
  SkipForward,
  Sparkles,
  Sun,
  Sunrise,
  Trash2,
  User as UserIcon,
  VolumeX,
  X,
} from 'lucide-react';
import {
  CommandCategory,
  filterAndRankCommands,
  getTypeaheadCompletion,
  PaletteCommand,
  RankedCommand,
} from '../../utils/commandPaletteUtils';
import { parseDurationQuery, parseTaskQuickInput } from '../../utils/taskTextUtils';

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  commands: PaletteCommand[];
  onQuickAddTask?: (text: string) => void;
  onStartDuration?: (minutes: number) => void;
}

const renderCommandIcon = (iconName: PaletteCommand['iconName']) => {
  const cls = 'w-4 h-4 flex-shrink-0';
  switch (iconName) {
    case 'play':
      return <Play className={cls} />;
    case 'pause':
      return <Pause className={cls} />;
    case 'reset':
      return <RotateCcw className={cls} />;
    case 'plus':
      return <Plus className={cls} />;
    case 'check':
      return <Check className={cls} />;
    case 'clock':
      return <Clock className={cls} />;
    case 'coffee':
      return <Coffee className={cls} />;
    case 'music':
      return <Music className={cls} />;
    case 'mute':
      return <VolumeX className={cls} />;
    case 'skip':
      return <SkipForward className={cls} />;
    case 'rain':
      return <CloudRain className={cls} />;
    case 'vinyl':
      return <Disc3 className={cls} />;
    case 'flame':
      return <Flame className={cls} />;
    case 'sparkles':
      return <Sparkles className={cls} />;
    case 'moon':
      return <Moon className={cls} />;
    case 'sun':
      return <Sun className={cls} />;
    case 'image':
      return <ImageIcon className={cls} />;
    case 'settings':
      return <Settings className={cls} />;
    case 'analytics':
      return <BarChart3 className={cls} />;
    case 'keyboard':
      return <Keyboard className={cls} />;
    case 'download':
      return <Download className={cls} />;
    case 'csv':
      return <FileSpreadsheet className={cls} />;
    case 'task':
      return <CheckCircle2 className={cls} />;
    case 'list':
      return <List className={cls} />;
    case 'trash':
      return <Trash2 className={cls} />;
    case 'x':
      return <X className={cls} />;
    case 'monitor':
      return <Monitor className={cls} />;
    case 'repeat':
      return <Repeat className={cls} />;
    case 'sunrise':
      return <Sunrise className={cls} />;
    case 'user':
      return <UserIcon className={cls} />;
    case 'cloud':
      return <Cloud className={cls} />;
    case 'login':
      return <LogIn className={cls} />;
    case 'logout':
      return <LogOut className={cls} />;
  }
};

const HighlightedTitle: React.FC<{
  title: string;
  indices: number[];
  isSelected: boolean;
}> = ({ title, indices, isSelected }) => {
  if (indices.length === 0) {
    return <span className="truncate">{title}</span>;
  }

  const indexSet = new Set(indices);
  return (
    <span className="truncate">
      {Array.from(title).map((char, idx) =>
        indexSet.has(idx) ? (
          <mark
            key={idx}
            className={`bg-transparent font-bold ${
              isSelected
                ? 'text-gray-900 dark:text-white'
                : 'text-gray-700 dark:text-gray-200'
            }`}
          >
            {char}
          </mark>
        ) : (
          <React.Fragment key={idx}>{char}</React.Fragment>
        )
      )}
    </span>
  );
};

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onClose,
  commands,
  onQuickAddTask,
  onStartDuration,
}) => {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      previouslyFocusedRef.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null;
      setQuery('');
      setSelectedIndex(0);
      // Focus on next frame so the dialog mounts cleanly first
      const id = requestAnimationFrame(() => {
        inputRef.current?.focus();
      });
      return () => {
        cancelAnimationFrame(id);
        const previous = previouslyFocusedRef.current;
        if (previous && document.contains(previous)) {
          previous.focus();
        }
      };
    }
  }, [isOpen]);

  const rankedResults: RankedCommand[] = useMemo(() => {
    const base = filterAndRankCommands(commands, query);
    const trimmed = query.trim();
    const extraTop: RankedCommand[] = [];

    // Instant duration shortcut (e.g. "45m", "50 min", "1h 30m")
    const parsedMins = onStartDuration ? parseDurationQuery(trimmed) : null;
    if (parsedMins !== null && onStartDuration) {
      extraTop.push({
        command: {
          id: `__start_duration_${parsedMins}__`,
          title: `Start ${parsedMins}m Focus Session`,
          subtitle: 'Set focus timer and start brewing immediately',
          category: 'Timer',
          iconName: 'play',
          badge: `${parsedMins}m`,
          onSelect: () => onStartDuration(parsedMins),
        },
        score: 1000,
        titleMatchIndices: [],
      });
    }

    if (trimmed.length > 0 && onQuickAddTask && parsedMins === null) {
      const parsedTask = parseTaskQuickInput(trimmed);
      const quickAddCommand: PaletteCommand = {
        id: '__quick_add_task__',
        title: `Add task "${parsedTask.text || trimmed}"`,
        subtitle: parsedTask.estimateMinutes
          ? `Add to Tasks with ${parsedTask.estimateMinutes}m estimate`
          : 'Add to Tasks (append e.g. "30m" or "#pr" for estimate/tag)',
        category: 'Tasks',
        iconName: 'plus',
        badge: parsedTask.estimateMinutes ? `${parsedTask.estimateMinutes}m` : undefined,
        onSelect: () => onQuickAddTask(trimmed),
      };
      return [
        ...extraTop,
        ...base,
        { command: quickAddCommand, score: 1, titleMatchIndices: [] },
      ];
    }

    return [...extraTop, ...base];
  }, [commands, query, onQuickAddTask, onStartDuration]);

  // Reset active highlight when results change
  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  // Keep selected item visible when navigating with arrow keys
  useEffect(() => {
    const el = itemRefs.current[selectedIndex];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex]);

  const topRealCommand =
    rankedResults[0]?.command.id !== '__quick_add_task__'
      ? rankedResults[0]?.command
      : undefined;
  const ghostCompletion = getTypeaheadCompletion(query, topRealCommand);

  const executeItem = (item: RankedCommand | undefined) => {
    if (!item) return;
    onClose();
    item.command.onSelect();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }

    if (e.key === 'ArrowDown' || (e.ctrlKey && e.key.toLowerCase() === 'n')) {
      e.preventDefault();
      if (rankedResults.length > 0) {
        setSelectedIndex((prev) => (prev + 1) % rankedResults.length);
      }
      return;
    }

    if (e.key === 'ArrowUp' || (e.ctrlKey && e.key.toLowerCase() === 'p')) {
      e.preventDefault();
      if (rankedResults.length > 0) {
        setSelectedIndex((prev) => (prev - 1 + rankedResults.length) % rankedResults.length);
      }
      return;
    }

    if (e.key === 'Tab') {
      e.preventDefault();
      if (ghostCompletion && topRealCommand) {
        setQuery(topRealCommand.title);
      } else if (rankedResults.length > 0) {
        setSelectedIndex((prev) =>
          e.shiftKey
            ? (prev - 1 + rankedResults.length) % rankedResults.length
            : (prev + 1) % rankedResults.length
        );
      }
      return;
    }

    if (
      e.key === 'ArrowRight' &&
      ghostCompletion &&
      topRealCommand &&
      inputRef.current &&
      inputRef.current.selectionStart === query.length &&
      inputRef.current.selectionEnd === query.length
    ) {
      e.preventDefault();
      setQuery(topRealCommand.title);
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      executeItem(rankedResults[selectedIndex]);
      return;
    }

    // Empty search keeps the timer shortcuts available inside the palette.
    if (!query.trim() && !e.metaKey && !e.ctrlKey && !e.altKey) {
      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        commands.find((command) => command.id === 'timer-toggle')?.onSelect();
        return;
      }
      if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        commands.find((command) => command.id === 'timer-reset')?.onSelect();
      }
    }
  };

  if (!isOpen) return null;

  const isBrowsing = query.trim().length === 0;

  // Group items by category when browsing (empty query), preserving flat indices for keyboard nav
  const groupedSections: Array<{
    category: CommandCategory | null;
    items: Array<{ entry: RankedCommand; flatIndex: number }>;
  }> = [];

  if (isBrowsing) {
    const map = new Map<CommandCategory, Array<{ entry: RankedCommand; flatIndex: number }>>();
    rankedResults.forEach((entry, flatIndex) => {
      const cat = entry.command.category;
      const list = map.get(cat) ?? [];
      list.push({ entry, flatIndex });
      map.set(cat, list);
    });
    map.forEach((items, category) => {
      groupedSections.push({ category, items });
    });
  } else {
    groupedSections.push({
      category: null,
      items: rankedResults.map((entry, flatIndex) => ({ entry, flatIndex })),
    });
  }

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-[75] bg-black/55 backdrop-blur-sm animate-in fade-in duration-150"
        onClick={onClose}
        aria-hidden="true"
        data-testid="command-palette-backdrop"
      />

      {/* Spotlight Container */}
      <div className="fixed inset-0 z-[80] flex items-start justify-center pt-[10vh] sm:pt-[13vh] px-4 pointer-events-none">
        <div
          className="pointer-events-auto w-full max-w-xl rounded-2xl bg-white/95 dark:bg-gray-900/95 backdrop-blur-xl shadow-2xl border border-gray-200/80 dark:border-gray-700/80 overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          role="dialog"
          aria-modal="true"
          aria-label="Spotlight command search"
          data-testid="command-palette"
        >
          {/* Search Input Bar with Inline Typeahead Ghost */}
          <div className="flex items-center gap-3 px-4 py-3.5 border-b border-gray-200 dark:border-gray-800">
            <Search className="w-5 h-5 text-gray-500 dark:text-gray-300 flex-shrink-0" />
            <div className="relative flex-1 min-w-0">
              {/* Inline typeahead ghost suggestion */}
              {ghostCompletion && (
                <div
                  className="pointer-events-none absolute inset-0 flex items-center text-base whitespace-pre overflow-hidden"
                  aria-hidden="true"
                >
                  <span className="invisible">{query}</span>
                  <span className="text-gray-400 dark:text-gray-500">{ghostCompletion}</span>
                </div>
              )}
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Search features, timers, scenes, music, or tasks..."
                className="relative w-full bg-transparent text-base text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none"
                role="combobox"
                aria-expanded={true}
                aria-controls="command-palette-listbox"
                aria-activedescendant={
                  rankedResults[selectedIndex]
                    ? `cmd-option-${rankedResults[selectedIndex].command.id}`
                    : undefined
                }
                aria-autocomplete="both"
                spellCheck={false}
                autoComplete="off"
                data-testid="command-palette-input"
                aria-label="Search commands"
              />
            </div>
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  inputRef.current?.focus();
                }}
                className="p-1 rounded-md text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[11px] font-mono font-semibold text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded">
              ESC
            </kbd>
          </div>

          {/* Results List */}
          <div
            id="command-palette-listbox"
            role="listbox"
            className="max-h-[55vh] overflow-y-auto py-2 px-2"
          >
            {rankedResults.length === 0 ? (
              <div className="py-10 text-center text-sm text-gray-500 dark:text-gray-400">
                No matching features found for &ldquo;{query}&rdquo;.
              </div>
            ) : (
              groupedSections.map((section, sIdx) => (
                <div key={section.category ?? `flat-${sIdx}`} className="mb-1.5 last:mb-0">
                  {section.category && (
                    <div className="px-3 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                      {section.category}
                    </div>
                  )}
                  <div className="space-y-0.5">
                    {section.items.map(({ entry, flatIndex }) => {
                      const { command, titleMatchIndices } = entry;
                      const isSelected = flatIndex === selectedIndex;

                      return (
                        <button
                          key={command.id}
                          id={`cmd-option-${command.id}`}
                          ref={(el) => {
                            itemRefs.current[flatIndex] = el;
                          }}
                          type="button"
                          role="option"
                          aria-selected={isSelected}
                          data-testid={`command-palette-item-${command.id}`}
                          onMouseEnter={() => setSelectedIndex(flatIndex)}
                          onClick={() => executeItem(entry)}
                          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-colors ${
                            isSelected
                              ? 'bg-gray-200 dark:bg-white/15 text-gray-900 dark:text-white'
                              : 'text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800/70'
                          }`}
                        >
                          <span
                            className={`p-1.5 rounded-lg flex-shrink-0 ${
                              isSelected
                                ? 'bg-gray-700 text-white shadow-sm'
                                : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'
                            }`}
                          >
                            {renderCommandIcon(command.iconName)}
                          </span>

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 text-sm font-medium">
                              <HighlightedTitle
                                title={command.title}
                                indices={titleMatchIndices}
                                isSelected={isSelected}
                              />
                              {command.badge && (
                                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 flex-shrink-0">
                                  {command.badge}
                                </span>
                              )}
                            </div>
                            {command.subtitle && (
                              <p className="text-xs text-gray-500 dark:text-gray-400 truncate mt-0.5">
                                {command.subtitle}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-2 flex-shrink-0">
                            {!isBrowsing && (
                              <span className="hidden sm:inline-block text-[11px] text-gray-400 dark:text-gray-500">
                                {command.category}
                              </span>
                            )}
                            {command.shortcut ? (
                              <kbd className="px-1.5 py-0.5 text-[11px] font-mono font-semibold rounded bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-300 dark:border-gray-700 min-w-[24px] text-center">
                                {command.shortcut}
                              </kbd>
                            ) : isSelected ? (
                              <CornerDownLeft className="w-3.5 h-3.5 text-gray-500" />
                            ) : null}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Footer Hints */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-gray-50/90 dark:bg-gray-800/70 border-t border-gray-200 dark:border-gray-800 text-[11px] text-gray-500 dark:text-gray-400">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1">
                <kbd className="px-1 py-0.5 rounded bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 font-mono">
                  ↑↓
                </kbd>
                Navigate
              </span>
              <span className="flex items-center gap-1">
                <kbd className="px-1 py-0.5 rounded bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 font-mono">
                  ↵
                </kbd>
                Run
              </span>
              {ghostCompletion && (
                <span className="flex items-center gap-1 text-gray-600 dark:text-gray-300 font-medium">
                  <kbd className="px-1 py-0.5 rounded bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 font-mono">
                    Tab
                  </kbd>
                  Autocomplete
                </span>
              )}
              <span>Space start/pause</span>
              <span>R reset</span>
            </div>
            <span className="tabular-nums">
              {rankedResults.length} action{rankedResults.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>
      </div>
    </>
  );
};
