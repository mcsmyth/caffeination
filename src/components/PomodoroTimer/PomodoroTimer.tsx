import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { usePomodoroTimer } from '../../hooks/usePomodoroTimer';
import {
  DEFAULT_PRESETS,
  formatTime,
  getDefaultKindForSeconds,
  minutesToSeconds,
  secondsToMinutes,
  SessionKind,
} from '../../utils/timerUtils';
import { CoffeeMug } from './CoffeeMug';
import { TimerDisplay } from './TimerDisplay';
import { TimerControls } from './TimerControls';
import { TimerPresets } from './TimerPresets';
import { TodoList } from './TodoList';
import { TodoListPanel } from './TodoListPanel';
import { ModeSelector } from './ModeSelector';
import { SettingsButton } from './SettingsButton';
import { SettingsPanel } from './SettingsPanel';
import { AnalyticsView } from './AnalyticsView';
import { SongChangeToast } from './SongChangeToast';
import { SessionSummaryModal } from './SessionSummaryModal';
import { DailyStatsBar } from './DailyStatsBar';
import { KeyboardShortcutsModal } from './KeyboardShortcutsModal';
import { CoffeeProgressCup } from './CoffeeProgressCup';
import { CommandPalette, PaletteCommand } from './CommandPalette';
import {
  BarChart3,
  Check,
  CheckCircle2,
  CircleDot,
  Hourglass,
  Keyboard,
  Music,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import { generateSessionId, logSession } from '../../db/store';
import { formatMinutes, loadProjects, loadTodos, saveTodos, TodoItem } from '../../utils/todoUtils';
import { sendSessionCompleteNotification } from '../../utils/notificationUtils';
import { playCompletionChime } from '../../utils/chimeUtils';
import {
  AMBIENT_CHANGED_EVENT,
  ambientSoundEngine,
  AmbientVolumes,
  getAmbientVolumes,
} from '../../utils/ambientSoundEngine';
import {
  CYCLE_SETTINGS_CHANGED_EVENT,
  CycleSettings,
  getCycleSettings,
  getMusicVolume,
  getSelectedSongIndex,
  getShowProgressCup,
  MUSIC_VOLUME_CHANGED_EVENT,
  setSelectedSongIndex,
  VISUAL_PREFS_CHANGED_EVENT,
} from '../../utils/settingsUtils';
import {
  getWakeLockEnabled,
  WAKE_LOCK_CHANGED_EVENT,
  wakeLockManager,
} from '../../utils/wakeLockUtils';
import { toggleDarkMode } from '../../utils/darkModeUtils';
import {
  getPaletteToggleShortcutLabel,
  isCommandPaletteToggleEvent,
  parseCustomMinutesQuery,
  readMusicMuted,
  toggleMusicMuted,
} from '../../utils/commandPaletteUtils';
import { MUSIC_PLAYLIST } from '../../config/musicPlaylist';

const ACTIVE_TASK_KEY = 'pomodoro_active_task_id';
const STORAGE_KEY = 'pomodoro_custom_time';
const MUTE_STORAGE_KEY = 'pomodoro_music_muted';
const DEFAULT_DOCUMENT_TITLE = 'Caffeination - Pomodoro Timer';

interface PomodoroTimerProps {
  isDarkMode: boolean;
  setIsDarkMode: (isDarkMode: boolean) => void;
}

const isEditableElement = (target: EventTarget | null): boolean => {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
};

export const PomodoroTimer: React.FC<PomodoroTimerProps> = ({ isDarkMode, setIsDarkMode }) => {
  // Load saved custom time from localStorage or use default Pomodoro
  const getInitialTime = (): number => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = parseInt(saved, 10);
      if (!isNaN(parsed) && parsed > 0) {
        return parsed;
      }
    }
    return DEFAULT_PRESETS.POMODORO;
  };

  const getCustomTime = (): number => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = parseInt(saved, 10);
      if (!isNaN(parsed) && parsed > 0) {
        return parsed;
      }
    }
    return minutesToSeconds(1); // Default to 1 minute
  };

  const [initialTime, setInitialTime] = useState<number>(getInitialTime);
  const [customTime, setCustomTime] = useState<number>(getCustomTime);
  const [sessionKind, setSessionKind] = useState<SessionKind>(() =>
    getDefaultKindForSeconds(getInitialTime())
  );
  const [lastFocusTime, setLastFocusTime] = useState<number>(() => {
    const init = getInitialTime();
    return getDefaultKindForSeconds(init) === 'focus' ? init : DEFAULT_PRESETS.POMODORO;
  });

  // Cycle & automation state
  const [cycleSettings, setCycleSettingsState] = useState<CycleSettings>(getCycleSettings);
  const [completedFocusInCycle, setCompletedFocusInCycle] = useState<number>(0);

  // Audio / ambience / now-playing state
  const [ambientVolumes, setAmbientVolumesState] = useState<AmbientVolumes>(getAmbientVolumes);
  const [isAudioMuted, setIsAudioMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem(MUTE_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [musicVolume, setMusicVolumeState] = useState<number>(getMusicVolume);
  const [currentSongIndex, setCurrentSongIndex] = useState<number>(() =>
    getSelectedSongIndex(MUSIC_PLAYLIST.length)
  );

  // Overlays & modals
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState<boolean>(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState<boolean>(false);
  const [commandPaletteQuery, setCommandPaletteQuery] = useState<string>('');
  const [isTodoPanelOpen, setIsTodoPanelOpen] = useState<boolean>(false);
  const [showAnalytics, setShowAnalytics] = useState<boolean>(false);
  const [todoCatalog, setTodoCatalog] = useState<TodoItem[]>(() => {
    try {
      return loadTodos();
    } catch {
      return [];
    }
  });
  const [projectCatalog, setProjectCatalog] = useState(() => {
    try {
      return loadProjects();
    } catch {
      return [];
    }
  });
  const [summary, setSummary] = useState<{
    duration: number;
    sessionId: number;
    kind: SessionKind;
    suggestedBreakSeconds?: number;
    suggestedBreakIsLong?: boolean;
  } | null>(null);
  const [autoStartTick, setAutoStartTick] = useState<number>(0);

  const [activeTaskId, setActiveTaskIdState] = useState<string | null>(() => {
    try {
      return localStorage.getItem(ACTIVE_TASK_KEY);
    } catch {
      return null;
    }
  });
  const [activeTask, setActiveTask] = useState<TodoItem | null>(() => {
    try {
      const savedId = localStorage.getItem(ACTIVE_TASK_KEY);
      if (!savedId) return null;
      const match = loadTodos().find((t) => t.id === savedId && !t.completed);
      return match ?? null;
    } catch {
      return null;
    }
  });

  const timer = usePomodoroTimer(initialTime);

  // Track mid-session extensions and early finish overrides
  const [extendedSeconds, setExtendedSeconds] = useState<number>(0);
  const extendedSecondsRef = useRef<number>(0);
  const completedDurationOverrideRef = useRef<number | null>(null);
  const [wakeLockEnabled, setWakeLockEnabledState] = useState<boolean>(getWakeLockEnabled);
  const [showProgressCup, setShowProgressCupState] = useState<boolean>(getShowProgressCup);

  // Keep Settings-driven state synced
  useEffect(() => {
    const handleCycleChange = (e: Event) => {
      const custom = e as CustomEvent<CycleSettings>;
      if (custom.detail) setCycleSettingsState(custom.detail);
      else setCycleSettingsState(getCycleSettings());
    };
    const handleAmbientChange = (e: Event) => {
      const custom = e as CustomEvent<AmbientVolumes>;
      if (custom.detail) setAmbientVolumesState(custom.detail);
      else setAmbientVolumesState(getAmbientVolumes());
    };
    const handleMuteChange = (e: Event) => {
      const custom = e as CustomEvent<{ isMuted: boolean }>;
      if (custom.detail !== undefined) setIsAudioMuted(custom.detail.isMuted);
    };
    const handleSongChange = (e: Event) => {
      const custom = e as CustomEvent<{ songIndex: number }>;
      if (custom.detail && typeof custom.detail.songIndex === 'number') {
        setCurrentSongIndex(custom.detail.songIndex);
      }
    };
    const handleVolumeChange = (e: Event) => {
      const custom = e as CustomEvent<{ volume: number }>;
      if (custom.detail && typeof custom.detail.volume === 'number') {
        setMusicVolumeState(custom.detail.volume);
      }
    };
    const handleWakeLockChange = () => setWakeLockEnabledState(getWakeLockEnabled());
    const handleVisualPrefsChange = () => setShowProgressCupState(getShowProgressCup());

    window.addEventListener(CYCLE_SETTINGS_CHANGED_EVENT, handleCycleChange);
    window.addEventListener(AMBIENT_CHANGED_EVENT, handleAmbientChange);
    window.addEventListener('musicMuteToggled', handleMuteChange);
    window.addEventListener('selectedSongChanged', handleSongChange);
    window.addEventListener(MUSIC_VOLUME_CHANGED_EVENT, handleVolumeChange);
    window.addEventListener(WAKE_LOCK_CHANGED_EVENT, handleWakeLockChange);
    window.addEventListener(VISUAL_PREFS_CHANGED_EVENT, handleVisualPrefsChange);

    return () => {
      window.removeEventListener(CYCLE_SETTINGS_CHANGED_EVENT, handleCycleChange);
      window.removeEventListener(AMBIENT_CHANGED_EVENT, handleAmbientChange);
      window.removeEventListener('musicMuteToggled', handleMuteChange);
      window.removeEventListener('selectedSongChanged', handleSongChange);
      window.removeEventListener(MUSIC_VOLUME_CHANGED_EVENT, handleVolumeChange);
      window.removeEventListener(WAKE_LOCK_CHANGED_EVENT, handleWakeLockChange);
      window.removeEventListener(VISUAL_PREFS_CHANGED_EVENT, handleVisualPrefsChange);
    };
  }, []);

  // Sync procedural café ambience engine (plays when timer runs or live-previews while Settings is open)
  useEffect(() => {
    const shouldPlayAmbience = (timer.isRunning || isSettingsOpen) && !isAudioMuted;
    ambientSoundEngine.sync(shouldPlayAmbience, ambientVolumes);
  }, [timer.isRunning, isSettingsOpen, isAudioMuted, ambientVolumes]);

  // Keep screen awake via Wake Lock API while timer runs
  useEffect(() => {
    if (!timer.isRunning || !wakeLockEnabled) {
      void wakeLockManager.release();
      return;
    }

    void wakeLockManager.acquire();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void wakeLockManager.acquire();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      void wakeLockManager.release();
    };
  }, [timer.isRunning, wakeLockEnabled]);

  useEffect(() => {
    return () => {
      ambientSoundEngine.stopAll();
      void wakeLockManager.release();
    };
  }, []);

  const setActiveTaskId = useCallback((id: string | null) => {
    setActiveTaskIdState(id);
    try {
      if (id) localStorage.setItem(ACTIVE_TASK_KEY, id);
      else localStorage.removeItem(ACTIVE_TASK_KEY);
    } catch {}
  }, []);

  // Keep activeTask synced with todos and clear activeTaskId if task is completed or deleted
  useEffect(() => {
    const syncActiveTask = () => {
      if (!activeTaskId) {
        setActiveTask(null);
        return;
      }
      const match = loadTodos().find((t) => t.id === activeTaskId);
      if (!match || match.completed) {
        setActiveTask(null);
        setActiveTaskId(null);
      } else {
        setActiveTask(match);
      }
    };

    syncActiveTask();
    window.addEventListener('todosUpdated', syncActiveTask);
    return () => {
      window.removeEventListener('todosUpdated', syncActiveTask);
    };
  }, [activeTaskId, setActiveTaskId]);

  useEffect(() => {
    const syncCatalogs = () => {
      try {
        setTodoCatalog(loadTodos());
        setProjectCatalog(loadProjects());
      } catch {
        setTodoCatalog([]);
        setProjectCatalog([]);
      }
    };
    syncCatalogs();
    window.addEventListener('todosUpdated', syncCatalogs);
    window.addEventListener('projectsUpdated', syncCatalogs);
    return () => {
      window.removeEventListener('todosUpdated', syncCatalogs);
      window.removeEventListener('projectsUpdated', syncCatalogs);
    };
  }, []);

  const handleStartTask = (taskId: string) => {
    setActiveTaskId(taskId);
    if (sessionKind === 'break') {
      setSessionKind('focus');
      setInitialTime(lastFocusTime);
      extendedSecondsRef.current = 0;
      setExtendedSeconds(0);
      timer.setTime(lastFocusTime);
      setAutoStartTick((t) => t + 1);
      return;
    }
    if (timer.isComplete || timer.timeRemaining === 0) {
      extendedSecondsRef.current = 0;
      setExtendedSeconds(0);
      timer.setTime(initialTime);
    }
    timer.start();
  };

  // Track when the current session started so we can log it on completion
  const sessionStartedAtRef = useRef<number | null>(null);
  const loggedSessionIdRef = useRef<number>(-1);

  useEffect(() => {
    if (timer.sessionId > 0 && timer.sessionId !== loggedSessionIdRef.current) {
      sessionStartedAtRef.current = Date.now();
      extendedSecondsRef.current = 0;
      setExtendedSeconds(0);
      completedDurationOverrideRef.current = null;
    }
  }, [timer.sessionId]);

  const handleExtendSession = useCallback(() => {
    const extra = 5 * 60;
    extendedSecondsRef.current += extra;
    setExtendedSeconds((prev) => prev + extra);
    timer.addTime(extra);
  }, [timer]);

  const handleFinishEarly = useCallback(() => {
    const totalPlanned = initialTime + extendedSecondsRef.current;
    const elapsed = Math.max(1, totalPlanned - timer.timeRemaining);
    completedDurationOverrideRef.current = elapsed;
    timer.completeNow();
  }, [initialTime, timer]);

  const handleReset = useCallback(() => {
    extendedSecondsRef.current = 0;
    setExtendedSeconds(0);
    completedDurationOverrideRef.current = null;
    timer.reset();
  }, [timer]);

  const handleCompleteActiveTask = () => {
    if (!activeTask) return;
    const now = Date.now();
    const elapsedSeconds =
      timer.isRunning && sessionStartedAtRef.current
        ? Math.max(1, Math.floor((now - sessionStartedAtRef.current) / 1000))
        : undefined;

    const updated = loadTodos().map((t) =>
      t.id === activeTask.id
        ? {
            ...t,
            completed: true,
            completedAt: now,
            sessionId: timer.isRunning ? timer.sessionId : undefined,
            timeSpent: elapsedSeconds ?? t.timeSpent,
          }
        : t
    );
    saveTodos(updated);
    setActiveTaskId(null);
  };

  // Live browser tab title with countdown and active task
  useEffect(() => {
    if (timer.isRunning) {
      const timeStr = formatTime(timer.timeRemaining);
      const label =
        sessionKind === 'break'
          ? 'Break'
          : activeTask
            ? activeTask.text
            : 'Focus';
      document.title = `${timeStr} · ${label} — Caffeination`;
    } else if (timer.isComplete) {
      document.title = "Time's up! ☕ — Caffeination";
    } else {
      document.title = DEFAULT_DOCUMENT_TITLE;
    }

    return () => {
      document.title = DEFAULT_DOCUMENT_TITLE;
    };
  }, [timer.isRunning, timer.isComplete, timer.timeRemaining, sessionKind, activeTask]);

  // Start the timer after a break/focus-initiated time change has propagated
  useEffect(() => {
    if (autoStartTick > 0) {
      timer.start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartTick]);

  const handleStartBreak = useCallback(
    (breakSeconds: number) => {
      setSummary(null);
      setSessionKind('break');
      setInitialTime(breakSeconds);
      extendedSecondsRef.current = 0;
      setExtendedSeconds(0);
      completedDurationOverrideRef.current = null;
      timer.setTime(breakSeconds);
      setAutoStartTick((t) => t + 1);
    },
    [timer]
  );

  const handleStartFocus = useCallback(() => {
    setSummary(null);
    setSessionKind('focus');
    setInitialTime(lastFocusTime);
    extendedSecondsRef.current = 0;
    setExtendedSeconds(0);
    completedDurationOverrideRef.current = null;
    timer.setTime(lastFocusTime);
    setAutoStartTick((t) => t + 1);
  }, [lastFocusTime, timer]);

  // Capture completed session details once when timer hits complete
  useEffect(() => {
    if (timer.isComplete && !summary && timer.sessionId !== loggedSessionIdRef.current) {
      const effectiveDuration =
        completedDurationOverrideRef.current ?? initialTime + extendedSecondsRef.current;
      completedDurationOverrideRef.current = null;
      extendedSecondsRef.current = 0;
      setExtendedSeconds(0);

      // Play selectable completion chime
      playCompletionChime();

      // Log the session to IndexedDB before updating cycle / opening summary
      if (sessionStartedAtRef.current) {
        const endedAt = Date.now();
        const startedAt = sessionStartedAtRef.current;
        const taskIds = loadTodos()
          .filter((t) => t.completed && t.sessionId === timer.sessionId)
          .map((t) => t.id);

        void logSession({
          id: generateSessionId(),
          startedAt,
          endedAt,
          durationSeconds: effectiveDuration,
          completed: true,
          taskIds: taskIds.length > 0 ? taskIds : undefined,
          kind: sessionKind,
        });
        loggedSessionIdRef.current = timer.sessionId;

        // Add focus minutes to the active task (focus sessions only)
        if (sessionKind === 'focus' && activeTaskId) {
          const minutesToAdd = Math.max(1, Math.round(effectiveDuration / 60));
          const current = loadTodos();
          const updated = current.map((t) =>
            t.id === activeTaskId && !t.completed
              ? { ...t, minutesAccumulated: (t.minutesAccumulated ?? 0) + minutesToAdd }
              : t
          );
          saveTodos(updated);
        }

        // Send optional desktop notification
        sendSessionCompleteNotification(sessionKind, effectiveDuration, activeTask?.text);
      } else {
        loggedSessionIdRef.current = timer.sessionId;
      }

      if (sessionKind === 'focus') {
        const nextCount =
          completedFocusInCycle >= cycleSettings.sessionsPerCycle
            ? 1
            : completedFocusInCycle + 1;
        const isLongBreakDue = nextCount >= cycleSettings.sessionsPerCycle;
        const suggestedBreakSeconds = isLongBreakDue
          ? DEFAULT_PRESETS.MEDIUM_BREAK
          : DEFAULT_PRESETS.SHORT_BREAK;

        setCompletedFocusInCycle(nextCount);

        if (cycleSettings.autoStartBreaks) {
          handleStartBreak(suggestedBreakSeconds);
          return;
        }

        setSummary({
          duration: effectiveDuration,
          sessionId: timer.sessionId,
          kind: 'focus',
          suggestedBreakSeconds,
          suggestedBreakIsLong: isLongBreakDue,
        });
      } else {
        // Break completed — reset cycle counter if a long break just finished
        if (completedFocusInCycle >= cycleSettings.sessionsPerCycle) {
          setCompletedFocusInCycle(0);
        }

        if (cycleSettings.autoStartFocus) {
          handleStartFocus();
          return;
        }

        setSummary({
          duration: effectiveDuration,
          sessionId: timer.sessionId,
          kind: 'break',
        });
      }
    }
  }, [
    timer.isComplete,
    timer.sessionId,
    initialTime,
    summary,
    activeTaskId,
    activeTask,
    sessionKind,
    completedFocusInCycle,
    cycleSettings,
    handleStartBreak,
    handleStartFocus,
  ]);

  const handlePresetSelect = (seconds: number, kind?: SessionKind) => {
    const resolvedKind = kind ?? getDefaultKindForSeconds(seconds);
    setSessionKind(resolvedKind);
    if (resolvedKind === 'focus') {
      setLastFocusTime(seconds);
    }
    setInitialTime(seconds);
    extendedSecondsRef.current = 0;
    setExtendedSeconds(0);
    completedDurationOverrideRef.current = null;
    timer.setTime(seconds);
  };

  const handleCustomTimeSet = (seconds: number) => {
    setSessionKind('focus');
    setLastFocusTime(seconds);
    setInitialTime(seconds);
    setCustomTime(seconds);
    extendedSecondsRef.current = 0;
    setExtendedSeconds(0);
    completedDurationOverrideRef.current = null;
    timer.setTime(seconds);
    // Save to localStorage
    localStorage.setItem(STORAGE_KEY, seconds.toString());
  };

  const closeCommandPalette = useCallback(() => {
    setIsCommandPaletteOpen(false);
    setCommandPaletteQuery('');
  }, []);

  const openCommandPalette = useCallback(() => {
    setIsShortcutsOpen(false);
    setCommandPaletteQuery('');
    setIsCommandPaletteOpen(true);
  }, []);

  const toggleTimerFromPalette = useCallback(() => {
    if (timer.isRunning) timer.pause();
    else timer.start();
  }, [timer]);

  const focusTaskComposer = useCallback(() => {
    if (showAnalytics) setShowAnalytics(false);
    if (timer.isRunning) setIsTodoPanelOpen(true);
    window.setTimeout(() => {
      const inputs = Array.from(
        document.querySelectorAll<HTMLInputElement>('[aria-label="Add a new task"]')
      );
      const visible = inputs.find((input) => input.offsetParent !== null) ?? inputs[0];
      visible?.focus();
    }, 80);
  }, [showAnalytics, timer.isRunning]);

  const paletteShortcutLabel = getPaletteToggleShortcutLabel();

  const totalSessionSeconds = initialTime + extendedSeconds;
  const elapsedSeconds = Math.max(0, totalSessionSeconds - timer.timeRemaining);
  const sessionProgressPercent =
    totalSessionSeconds > 0 ? Math.min(100, (elapsedSeconds / totalSessionSeconds) * 100) : 0;
  const canFinishEarly = !timer.isComplete && elapsedSeconds >= 10;

  const paletteCommands = useMemo<PaletteCommand[]>(() => {
    const run = (action: () => void) => () => {
      closeCommandPalette();
      action();
    };

    const commands: PaletteCommand[] = [];
    const customMinutesFromQuery = parseCustomMinutesQuery(commandPaletteQuery);
    const projectNameById = new Map(projectCatalog.map((project) => [project.id, project.name]));

    if (customMinutesFromQuery !== null) {
      commands.push({
        id: 'custom-from-query',
        title: `Set timer to ${customMinutesFromQuery} minutes`,
        description: 'Apply a custom focus length',
        group: 'Timer',
        keywords: ['custom', 'minutes', String(customMinutesFromQuery)],
        run: run(() => handleCustomTimeSet(minutesToSeconds(customMinutesFromQuery))),
      });
    }

    commands.push(
      {
        id: 'timer-toggle',
        title: timer.isRunning ? 'Pause timer' : 'Start timer',
        description: timer.isRunning ? 'Pause the current session' : 'Start or resume the timer',
        group: 'Timer',
        shortcut: 'Space',
        keywords: ['play', 'pause', 'resume', 'begin'],
        run: run(toggleTimerFromPalette),
      },
      {
        id: 'timer-reset',
        title: 'Reset timer',
        description: 'Restore the current preset length',
        group: 'Timer',
        shortcut: 'R',
        keywords: ['restart', 'clear'],
        run: run(handleReset),
      }
    );

    if (timer.isRunning || canFinishEarly) {
      commands.push({
        id: 'timer-extend',
        title: 'Add 5 minutes',
        description: 'Extend the current session',
        group: 'Timer',
        shortcut: '+',
        keywords: ['extend', 'plus', 'five'],
        run: run(handleExtendSession),
      });
    }

    if (canFinishEarly) {
      commands.push({
        id: 'timer-finish-early',
        title: 'Finish and log session',
        description: 'Complete now and record elapsed time',
        group: 'Timer',
        keywords: ['complete', 'done', 'log'],
        run: run(handleFinishEarly),
      });
    }

    commands.push(
      {
        id: 'preset-short-break',
        title: 'Short Break · 5 min',
        group: 'Presets',
        keywords: ['break', '5', 'short'],
        run: run(() => handlePresetSelect(DEFAULT_PRESETS.SHORT_BREAK, 'break')),
      },
      {
        id: 'preset-medium-break',
        title: 'Medium Break · 15 min',
        group: 'Presets',
        keywords: ['break', '15', 'long', 'medium'],
        run: run(() => handlePresetSelect(DEFAULT_PRESETS.MEDIUM_BREAK, 'break')),
      },
      {
        id: 'preset-pomodoro',
        title: 'Pomodoro · 25 min',
        group: 'Presets',
        keywords: ['focus', '25', 'classic'],
        run: run(() => handlePresetSelect(DEFAULT_PRESETS.POMODORO, 'focus')),
      },
      {
        id: 'preset-extended',
        title: 'Extended · 30 min',
        group: 'Presets',
        keywords: ['focus', '30', 'extended'],
        run: run(() => handlePresetSelect(DEFAULT_PRESETS.EXTENDED, 'focus')),
      },
      {
        id: 'preset-custom',
        title: `Custom timer · ${secondsToMinutes(customTime)} min`,
        description: 'Use the saved custom length (1–60 minutes)',
        group: 'Presets',
        keywords: ['custom', 'minutes', String(secondsToMinutes(customTime))],
        run: run(() => handleCustomTimeSet(customTime)),
      }
    );

    commands.push(
      {
        id: 'toggle-dark-mode',
        title: isDarkMode ? 'Switch to light mode' : 'Switch to dark mode',
        group: 'Settings',
        keywords: ['theme', 'dark', 'light', 'appearance'],
        run: run(() => setIsDarkMode(toggleDarkMode(isDarkMode))),
      },
      {
        id: 'open-settings',
        title: isSettingsOpen ? 'Close settings' : 'Open settings',
        group: 'Settings',
        shortcut: 'S',
        keywords: ['preferences', 'options'],
        run: run(() => setIsSettingsOpen((open) => !open)),
      },
      {
        id: 'open-shortcuts',
        title: 'Show keyboard shortcuts',
        group: 'Settings',
        shortcut: '?',
        keywords: ['help', 'keys', 'hotkeys'],
        run: run(() => setIsShortcutsOpen(true)),
      }
    );

    const muted = isAudioMuted || readMusicMuted();
    commands.push({
      id: 'music-mute',
      title: muted ? 'Unmute music and ambience' : 'Mute music and ambience',
      group: 'Music',
      shortcut: 'M',
      keywords: ['audio', 'sound', 'volume', 'mute'],
      run: run(() => {
        toggleMusicMuted();
      }),
    });

    if (MUSIC_PLAYLIST.length > 1) {
      commands.push({
        id: 'music-skip',
        title: 'Skip to next track',
        description: MUSIC_PLAYLIST[currentSongIndex]?.title,
        group: 'Music',
        shortcut: 'N',
        keywords: ['playlist', 'song', 'next'],
        run: run(() => {
          const nextIndex = (currentSongIndex + 1) % MUSIC_PLAYLIST.length;
          setSelectedSongIndex(nextIndex);
        }),
      });
    }

    MUSIC_PLAYLIST.forEach((song, index) => {
      commands.push({
        id: `music-song-${index}`,
        title: `Play ${song.title || song.filename}`,
        description: index === currentSongIndex ? 'Currently selected' : 'Switch playlist track',
        group: 'Music',
        keywords: ['playlist', 'song', song.title || '', song.filename],
        run: run(() => setSelectedSongIndex(index)),
      });
    });

    commands.push({
      id: 'add-task',
      title: 'Add a task',
      description: 'Focus the task composer',
      group: 'Tasks',
      keywords: ['todo', 'new', 'create'],
      run: run(focusTaskComposer),
    });

    if (timer.isRunning) {
      commands.push({
        id: 'toggle-task-panel',
        title: isTodoPanelOpen ? 'Close task drawer' : 'Open task drawer',
        group: 'Tasks',
        shortcut: 'T',
        keywords: ['todo', 'panel', 'drawer'],
        run: run(() => setIsTodoPanelOpen((open) => !open)),
      });
    }

    if (activeTask) {
      commands.push(
        {
          id: 'complete-active-task',
          title: `Complete “${activeTask.text}”`,
          group: 'Tasks',
          keywords: ['done', 'finish', activeTask.text],
          run: run(handleCompleteActiveTask),
        },
        {
          id: 'unpin-active-task',
          title: 'Unpin active task',
          group: 'Tasks',
          keywords: ['clear', 'active', activeTask.text],
          run: run(() => setActiveTaskId(null)),
        }
      );
    }

    todoCatalog
      .filter((todo) => !todo.completed)
      .forEach((todo) => {
        const projectName = todo.projectId ? projectNameById.get(todo.projectId) : undefined;
        commands.push({
          id: `start-task-${todo.id}`,
          title: `Start task: ${todo.text}`,
          description: projectName ? `Project · ${projectName}` : 'Pin as the active focus task',
          group: 'Tasks',
          keywords: ['todo', 'focus', todo.text, projectName ?? ''],
          run: run(() => handleStartTask(todo.id)),
        });
      });

    projectCatalog.forEach((project) => {
      const nextTask = todoCatalog.find(
        (todo) => !todo.completed && todo.projectId === project.id
      );
      commands.push({
        id: `project-${project.id}`,
        title: nextTask ? `Start next task in ${project.name}` : `Project: ${project.name}`,
        description: nextTask ? nextTask.text : 'No open tasks in this project',
        group: 'Projects',
        keywords: ['project', project.name, nextTask?.text ?? ''],
        run: run(() => {
          if (nextTask) handleStartTask(nextTask.id);
          else focusTaskComposer();
        }),
      });
    });

    commands.push({
      id: 'open-analytics',
      title: showAnalytics ? 'Back to timer' : 'Open analytics',
      group: 'App',
      keywords: ['stats', 'history', 'insights'],
      run: run(() => setShowAnalytics((open) => !open)),
    });

    return commands;
  }, [
    activeTask,
    canFinishEarly,
    closeCommandPalette,
    commandPaletteQuery,
    currentSongIndex,
    customTime,
    focusTaskComposer,
    handleCompleteActiveTask,
    handleCustomTimeSet,
    handleExtendSession,
    handleFinishEarly,
    handlePresetSelect,
    handleReset,
    handleStartTask,
    isAudioMuted,
    isDarkMode,
    isSettingsOpen,
    isTodoPanelOpen,
    projectCatalog,
    setActiveTaskId,
    setIsDarkMode,
    showAnalytics,
    timer.isRunning,
    todoCatalog,
    toggleTimerFromPalette,
  ]);

  // Command/Ctrl+K opens the palette even while typing in task fields.
  useEffect(() => {
    const handlePaletteChord = (event: KeyboardEvent) => {
      if (!isCommandPaletteToggleEvent(event)) return;
      event.preventDefault();
      event.stopPropagation();
      if (isCommandPaletteOpen) closeCommandPalette();
      else openCommandPalette();
    };
    window.addEventListener('keydown', handlePaletteChord, true);
    return () => {
      window.removeEventListener('keydown', handlePaletteChord, true);
    };
  }, [closeCommandPalette, isCommandPaletteOpen, openCommandPalette]);

  // Global keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isCommandPaletteOpen) return;
      if (isEditableElement(e.target)) return;

      if (e.key === 'Escape') {
        if (isShortcutsOpen) {
          setIsShortcutsOpen(false);
        } else if (summary !== null) {
          setSummary(null);
        } else if (isSettingsOpen) {
          setIsSettingsOpen(false);
        } else if (isTodoPanelOpen) {
          setIsTodoPanelOpen(false);
        } else if (showAnalytics) {
          setShowAnalytics(false);
        }
        return;
      }

      if (showAnalytics) return;

      if (e.key === '?') {
        e.preventDefault();
        setIsShortcutsOpen((prev) => !prev);
        return;
      }

      if (isShortcutsOpen || summary !== null) return;

      const lower = e.key.toLowerCase();

      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        if (timer.isRunning) timer.pause();
        else timer.start();
      } else if (lower === 'r') {
        e.preventDefault();
        handleReset();
      } else if (lower === 'm') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('musicMuteToggleRequested'));
      } else if (lower === 'n') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('musicSkipRequested'));
      } else if (lower === 's') {
        e.preventDefault();
        setIsSettingsOpen((prev) => !prev);
      } else if (lower === 't' && timer.isRunning) {
        e.preventDefault();
        setIsTodoPanelOpen((prev) => !prev);
      } else if ((e.key === '+' || e.key === '=') && timer.isRunning) {
        e.preventDefault();
        handleExtendSession();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    timer,
    handleReset,
    handleExtendSession,
    isCommandPaletteOpen,
    isSettingsOpen,
    isShortcutsOpen,
    isTodoPanelOpen,
    showAnalytics,
    summary,
  ]);

  const commandPalette = (
    <CommandPalette
      isOpen={isCommandPaletteOpen}
      commands={paletteCommands}
      query={commandPaletteQuery}
      onQueryChange={setCommandPaletteQuery}
      onClose={closeCommandPalette}
      onToggleTimer={toggleTimerFromPalette}
      onResetTimer={handleReset}
    />
  );

  // Show analytics view if requested
  if (showAnalytics) {
    return (
      <>
        <AnalyticsView onBack={() => setShowAnalytics(false)} />
        {commandPalette}
        <KeyboardShortcutsModal
          isOpen={isShortcutsOpen}
          onClose={() => setIsShortcutsOpen(false)}
        />
      </>
    );
  }

  const currentSong = MUSIC_PLAYLIST[currentSongIndex];
  const activeAmbientCount = Object.values(ambientVolumes).filter((v) => v > 0.001).length;
  const showNowPlaying =
    timer.isRunning &&
    !isAudioMuted &&
    ((musicVolume > 0 && currentSong) || activeAmbientCount > 0);

  const cycleDots = Array.from({ length: cycleSettings.sessionsPerCycle }, (_, i) => i < completedFocusInCycle);

  return (
    <>
      {/* Coffee Shop Full Screen View - Always visible */}
      <div className="fixed inset-0 z-0">
        <CoffeeMug>
          {/* When timer is running - Centered layout */}
          {timer.isRunning && (
            <>
              {/* Animated Coffee Brew Progress Cup - Top Right */}
              {showProgressCup && (
                <div className="fixed top-4 right-4 z-20">
                  <CoffeeProgressCup
                    progressPercent={sessionProgressPercent}
                    sessionKind={sessionKind}
                    isRunning={timer.isRunning}
                  />
                </div>
              )}

              {/* Mode Selector + Cycle Dots + Active Task Banner - Top Center */}
              <div className="absolute top-5 left-1/2 transform -translate-x-1/2 z-20 flex flex-col items-center gap-2.5 w-full max-w-md px-4">
                <ModeSelector
                  selectedTime={initialTime}
                  selectedKind={sessionKind}
                  onSelectPreset={handlePresetSelect}
                />

                {/* Pomodoro Cycle Progress Dots */}
                <div
                  className="flex items-center gap-2 px-3 py-1 rounded-full bg-black/35 backdrop-blur-sm text-white/90 text-xs"
                  title={`Cycle progress: ${completedFocusInCycle} of ${cycleSettings.sessionsPerCycle} focus sessions before long break`}
                >
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    {cycleDots.map((filled, idx) => (
                      <span
                        key={idx}
                        className={`w-2 h-2 rounded-full transition-colors ${
                          filled ? 'bg-amber-400 shadow-sm' : 'bg-white/35'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="tabular-nums font-medium">
                    {completedFocusInCycle}/{cycleSettings.sessionsPerCycle}
                  </span>
                </div>

                {/* Active Task Banner during Focus Session */}
                {sessionKind === 'focus' && activeTask && (
                  <div
                    className="flex items-center gap-2.5 max-w-full px-4 py-2 rounded-full bg-black/55 backdrop-blur-md border border-white/25 text-white shadow-xl"
                    role="status"
                    aria-label={`Focusing on ${activeTask.text}`}
                  >
                    <CircleDot className="w-4 h-4 text-amber-400 animate-pulse flex-shrink-0" />
                    <span className="text-sm font-medium truncate">{activeTask.text}</span>
                    {((activeTask.minutesAccumulated ?? 0) > 0 ||
                      (activeTask.timeEstimateMinutes ?? 0) > 0) && (
                      <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 text-xs font-medium tabular-nums flex-shrink-0">
                        <Hourglass className="w-3 h-3" />
                        {formatMinutes(activeTask.minutesAccumulated ?? 0)}
                        {(activeTask.timeEstimateMinutes ?? 0) > 0 &&
                          ` / ${formatMinutes(activeTask.timeEstimateMinutes!)}`}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={handleCompleteActiveTask}
                      className="p-1 rounded-full hover:bg-green-500/30 text-green-300 hover:text-green-200 transition-colors flex-shrink-0"
                      title="Mark task complete"
                      aria-label={`Mark "${activeTask.text}" complete`}
                    >
                      <CheckCircle2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTaskId(null)}
                      className="p-1 rounded-full hover:bg-white/20 text-white/75 hover:text-white transition-colors flex-shrink-0"
                      title="Unpin active task"
                      aria-label="Unpin active task"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Timer Display - Centered */}
              <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 z-20">
                <TimerDisplay
                  timeRemaining={timer.timeRemaining}
                  isComplete={timer.isComplete}
                  overlay={true}
                />
              </div>

              {/* Timer Controls + Mid-Session Actions - Below Timer */}
              <div
                className="absolute top-1/2 left-1/2 transform -translate-x-1/2 z-20 flex flex-col items-center gap-3"
                style={{ marginTop: '170px' }}
              >
                <TimerControls
                  isRunning={timer.isRunning}
                  isComplete={timer.isComplete}
                  onStart={timer.start}
                  onPause={timer.pause}
                  onReset={handleReset}
                  overlay={true}
                  sessionId={timer.sessionId}
                />

                {/* Mid-Session Quick Actions (+5m / Finish & Log) */}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExtendSession}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-black/50 hover:bg-black/70 text-white text-xs font-medium border border-white/20 backdrop-blur-md transition-colors shadow-lg"
                    title="Add 5 minutes (+)"
                    aria-label="Add 5 minutes to timer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>5 min</span>
                  </button>
                  {canFinishEarly && (
                    <button
                      type="button"
                      onClick={handleFinishEarly}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-600/80 hover:bg-emerald-600 text-white text-xs font-medium border border-white/20 backdrop-blur-md transition-colors shadow-lg"
                      title="Finish session now and log elapsed time"
                      aria-label="Finish session early and log time"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Finish &amp; log</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Subtle Now Playing Pill - Bottom Left */}
              {showNowPlaying && (
                <div className="fixed bottom-4 left-4 z-20 flex items-center gap-2 px-3.5 py-2 rounded-full bg-black/45 backdrop-blur-md border border-white/20 text-white/95 text-xs shadow-lg max-w-xs">
                  <Music className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                  <span className="truncate font-medium">
                    {musicVolume > 0 && currentSong
                      ? currentSong.title || currentSong.filename
                      : 'Café Ambience'}
                  </span>
                  {musicVolume > 0 && activeAmbientCount > 0 && (
                    <span className="text-white/70 flex-shrink-0">
                      +{activeAmbientCount} ambience
                    </span>
                  )}
                </div>
              )}
            </>
          )}

          {/* When timer is NOT running - Scrollable content layout */}
          {!timer.isRunning && (
            <div className="absolute inset-0 z-20 overflow-y-auto">
              {/* Readability vignette — darker at top/bottom, light in the middle so the timer hero keeps its vivid background */}
              <div
                className="pointer-events-none fixed inset-0 z-0"
                style={{
                  background:
                    'linear-gradient(to bottom, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.15) 35%, rgba(0,0,0,0.15) 55%, rgba(0,0,0,0.55) 100%)',
                }}
                aria-hidden="true"
              />
              <div className="relative min-h-full flex flex-col items-center justify-center px-4 py-8">
                {/* Header */}
                <div className="text-center mb-8">
                  <h1 className="text-4xl md:text-5xl font-bold text-white mb-2 drop-shadow-lg" style={{ textShadow: '0 4px 20px rgba(0, 0, 0, 0.8)' }}>
                    ☕ Caffeination
                  </h1>
                  <p className="text-white text-lg drop-shadow-md mb-4" style={{ textShadow: '0 2px 10px rgba(0, 0, 0, 0.7)' }}>
                    Stay focused in your workflow with a cup of coffee (or matcha), some lofi jazz, and some coffee shop vibes.
                  </p>
                  <div className="flex flex-col items-center gap-2.5">
                    <DailyStatsBar />
                    {/* Cycle progress indicator */}
                    <div
                      className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/35 backdrop-blur-sm text-white/90 text-xs"
                      title={`Long break after ${cycleSettings.sessionsPerCycle} focus sessions`}
                    >
                      <div className="flex items-center gap-1.5" aria-hidden="true">
                        {cycleDots.map((filled, idx) => (
                          <span
                            key={idx}
                            className={`w-2 h-2 rounded-full transition-colors ${
                              filled ? 'bg-amber-400' : 'bg-white/35'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="font-medium tabular-nums">
                        Cycle {completedFocusInCycle}/{cycleSettings.sessionsPerCycle}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Content Container with semi-transparent background */}
                <div className="w-full max-w-4xl">
                  {/* Timer Display */}
                  <div className="mb-6">
                    <TimerDisplay
                      timeRemaining={timer.timeRemaining}
                      isComplete={timer.isComplete}
                      overlay={true}
                    />
                  </div>

                  {/* Timer Controls */}
                  <div className="mb-4">
                    <TimerControls
                      isRunning={timer.isRunning}
                      isComplete={timer.isComplete}
                      onStart={timer.start}
                      onPause={timer.pause}
                      onReset={handleReset}
                      overlay={true}
                      sessionId={timer.sessionId}
                    />
                  </div>

                  {/* Paused mid-session actions */}
                  {canFinishEarly && (
                    <div className="flex justify-center gap-2 mb-6">
                      <button
                        type="button"
                        onClick={handleExtendSession}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-black/50 hover:bg-black/70 text-white text-xs font-medium border border-white/25 backdrop-blur-sm transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>+5 min</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleFinishEarly}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-emerald-600/85 hover:bg-emerald-600 text-white text-xs font-medium border border-white/25 backdrop-blur-sm transition-colors"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Finish &amp; log ({Math.max(1, Math.round(elapsedSeconds / 60))}m)</span>
                      </button>
                    </div>
                  )}

                  {/* Timer Presets */}
                  <div className="mb-8">
                    <TimerPresets
                      selectedTime={initialTime}
                      selectedKind={sessionKind}
                      onSelectPreset={handlePresetSelect}
                      onSetCustomTime={handleCustomTimeSet}
                      customTime={customTime}
                    />
                  </div>

                  {/* Todo List — wrapped in a glass card for readability over busy backgrounds */}
                  <div className="mb-8 rounded-2xl bg-white/15 dark:bg-gray-900/40 backdrop-blur-md ring-1 ring-white/20 shadow-2xl p-5 md:p-6">
                    <TodoList
                      isTimerRunning={timer.isRunning}
                      sessionId={timer.sessionId}
                      isTimerActive={timer.isRunning}
                      activeTaskId={activeTaskId}
                      onStartTask={handleStartTask}
                      onClearActiveTask={() => setActiveTaskId(null)}
                    />
                  </div>

                  {/* Settings, Analytics, and Shortcuts Buttons */}
                  <div className="flex flex-wrap justify-center gap-3 pb-8">
                    <button
                      onClick={() => setIsSettingsOpen(true)}
                      className="flex items-center gap-2 px-4 py-2 bg-white/90 hover:bg-white text-gray-900 rounded-lg transition-colors duration-200 shadow-lg backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-white/50"
                      aria-label="Open settings"
                    >
                      <Settings className="w-5 h-5" />
                      <span>Settings</span>
                    </button>
                    <button
                      onClick={() => setShowAnalytics(true)}
                      className="flex items-center gap-2 px-4 py-2 bg-white/90 hover:bg-white text-gray-900 rounded-lg transition-colors duration-200 shadow-lg backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-white/50"
                      aria-label="View Analytics"
                    >
                      <BarChart3 className="w-5 h-5" />
                      <span>Analytics</span>
                    </button>
                    <button
                      onClick={() => setIsShortcutsOpen(true)}
                      className="flex items-center gap-2 px-4 py-2 bg-white/90 hover:bg-white text-gray-900 rounded-lg transition-colors duration-200 shadow-lg backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-white/50"
                      aria-label="Keyboard shortcuts"
                      title="Keyboard shortcuts (?)"
                    >
                      <Keyboard className="w-5 h-5" />
                      <span>Shortcuts</span>
                    </button>
                    <button
                      onClick={openCommandPalette}
                      className="flex items-center gap-2 px-4 py-2 bg-amber-900/80 hover:bg-amber-900 text-amber-50 rounded-lg transition-colors duration-200 shadow-lg backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-amber-200/70 border border-amber-700/70"
                      aria-label="Open command palette"
                      title={`Command palette (${paletteShortcutLabel})`}
                    >
                      <span className="font-mono text-sm">{paletteShortcutLabel}</span>
                      <span>Commands</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

        </CoffeeMug>
        
        {/* Todo List Panel - accessible during timer */}
        {timer.isRunning && (
          <TodoListPanel
            isTimerRunning={timer.isRunning}
            sessionId={timer.sessionId}
            isTimerActive={timer.isRunning}
            activeTaskId={activeTaskId}
            onStartTask={handleStartTask}
            onClearActiveTask={() => setActiveTaskId(null)}
            isOpen={isTodoPanelOpen}
            onOpenChange={setIsTodoPanelOpen}
          />
        )}

        {/* Floating shortcuts & settings controls in full-screen running mode */}
        {timer.isRunning && (
          <>
            <button
              onClick={() => setIsShortcutsOpen(true)}
              className="fixed bottom-4 right-20 z-20 p-3 rounded-full bg-black/20 backdrop-blur-md hover:bg-black/30 text-white border border-white/20 focus:outline-none focus:ring-2 focus:ring-white/50 transition-all duration-200 shadow-lg hover:scale-110"
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)"
            >
              <Keyboard className="w-6 h-6" />
            </button>
            <SettingsButton onClick={() => setIsSettingsOpen(true)} overlay={true} />
          </>
        )}
      </div>

      {/* Settings Panel */}
      <SettingsPanel
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        isDarkMode={isDarkMode}
        setIsDarkMode={setIsDarkMode}
      />

      {/* Keyboard Shortcuts Modal */}
      <KeyboardShortcutsModal
        isOpen={isShortcutsOpen}
        onClose={() => setIsShortcutsOpen(false)}
      />

      {commandPalette}

      {/* Song Change Toast */}
      <SongChangeToast />

      {/* Session Summary Modal — shown when a focus or break session completes */}
      <SessionSummaryModal
        isOpen={summary !== null}
        sessionDurationSeconds={summary?.duration ?? 0}
        sessionId={summary?.sessionId ?? 0}
        sessionKind={summary?.kind ?? 'focus'}
        suggestedBreakSeconds={summary?.suggestedBreakSeconds}
        suggestedBreakIsLong={summary?.suggestedBreakIsLong}
        onClose={() => setSummary(null)}
        onStartBreak={handleStartBreak}
        onStartFocus={handleStartFocus}
      />
    </>
  );
};

