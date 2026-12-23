import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { usePomodoroTimer } from '../../hooks/usePomodoroTimer';
import {
  DEFAULT_PRESETS,
  formatTime,
  getDefaultKindForSeconds,
  minutesToSeconds,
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
import { CommandPalette } from './CommandPalette';
import { AccountMenu } from './AccountMenu';
import { UserProfileModal } from './UserProfileModal';
import { SignInModal } from './SignInModal';
import { AnimeDrinkIcon, AnimeStampIcon } from './AnimeDrinkIcon';
import { DrinkPickerModal } from './DrinkPickerModal';
import { LoyaltyCardModal } from './LoyaltyCardModal';
import { useAuth } from '../../contexts/AuthContext';
import { CUSTOM_TIME_SYNCED_EVENT } from '../../sync/preferencesAdapter';
import { getFeatureAccess } from '../../utils/featureAccess';
import {
  BrewDrinkId,
  DEFAULT_BREW_DRINK_ID,
  getBrewDrinkById,
  isDrinkUnlocked,
} from '../../config/brewDrinks';
import {
  BrewRewardResult,
  getCurrentCardStamps,
  getDailyBaristaOrders,
  getLoyaltyState,
  getTodayCafeTray,
  LOYALTY_UPDATED_EVENT,
  LoyaltyState,
  recordBrewedSession,
  recordSpilledDrink,
  setSelectedBrewDrinkId,
  STAMPS_PER_CARD,
} from '../../utils/loyaltyUtils';
import {
  BarChart3,
  Check,
  CheckCircle2,
  CircleDot,
  Hourglass,
  Keyboard,
  Lock,
  LogIn,
  Music,
  Plus,
  Search,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import { FocusSession } from '../../db/db';
import {
  generateSessionId,
  getCachedSessions,
  logSession,
  SESSIONS_UPDATED_EVENT,
} from '../../db/store';
import {
  createTodo,
  formatMinutes,
  loadTodos,
  saveTodos,
  TodoItem,
} from '../../utils/todoUtils';
import { sendSessionCompleteNotification } from '../../utils/notificationUtils';
import {
  CHIME_OPTIONS,
  getSelectedChime,
  playCompletionChime,
  setSelectedChime,
} from '../../utils/chimeUtils';
import {
  AMBIENT_CHANGED_EVENT,
  AMBIENT_TRACKS,
  ambientSoundEngine,
  AmbientTrackId,
  AmbientVolumes,
  getAmbientVolumes,
  setAmbientVolume,
} from '../../utils/ambientSoundEngine';
import {
  CYCLE_SETTINGS_CHANGED_EVENT,
  CycleSettings,
  getAmbientLightingEnabled,
  getCycleSettings,
  getMusicVolume,
  getSelectedCoffeeShopImageId,
  getSelectedSongIndex,
  getShowProgressCup,
  MUSIC_VOLUME_CHANGED_EVENT,
  setAmbientLightingEnabled,
  setCycleSettings,
  setSelectedCoffeeShopImageId,
  setSelectedSongIndex,
  setShowProgressCup,
  VISUAL_PREFS_CHANGED_EVENT,
} from '../../utils/settingsUtils';
import {
  getWakeLockEnabled,
  setWakeLockEnabled,
  WAKE_LOCK_CHANGED_EVENT,
  wakeLockManager,
} from '../../utils/wakeLockUtils';
import { saveDarkModePreference } from '../../utils/darkModeUtils';
import {
  downloadJsonBackup,
  downloadSessionsCsv,
} from '../../utils/dataPortabilityUtils';
import { PaletteCommand } from '../../utils/commandPaletteUtils';
import { COFFEE_SHOP_IMAGES } from '../../config/coffeeShopImages';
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
  const {
    user,
    profile,
    authLoading,
    isConfigured: isCloudConfigured,
    signOutUser,
    syncNow,
  } = useAuth();
  const featureAccess = getFeatureAccess(Boolean(user));
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isProfileOpen, setIsProfileOpen] = useState<boolean>(false);
  const [isSignInOpen, setIsSignInOpen] = useState<boolean>(false);
  const [isDrinkPickerOpen, setIsDrinkPickerOpen] = useState<boolean>(false);
  const [isLoyaltyCardOpen, setIsLoyaltyCardOpen] = useState<boolean>(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState<boolean>(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState<boolean>(false);
  const [isTodoPanelOpen, setIsTodoPanelOpen] = useState<boolean>(false);
  const [showAnalytics, setShowAnalytics] = useState<boolean>(false);

  // Brew-a-Drink & Loyalty Punch Card state
  const [loyaltyState, setLoyaltyState] = useState<LoyaltyState>(() => getLoyaltyState());
  const [cafeRefreshTick, setCafeRefreshTick] = useState<number>(0);

  useEffect(() => {
    const refreshCafe = () => {
      setLoyaltyState(getLoyaltyState());
      setCafeRefreshTick((t) => t + 1);
    };
    window.addEventListener(LOYALTY_UPDATED_EVENT, refreshCafe);
    window.addEventListener(SESSIONS_UPDATED_EVENT, refreshCafe);
    return () => {
      window.removeEventListener(LOYALTY_UPDATED_EVENT, refreshCafe);
      window.removeEventListener(SESSIONS_UPDATED_EVENT, refreshCafe);
    };
  }, []);

  const effectiveDrink = useMemo(() => {
    const selected = getBrewDrinkById(loyaltyState.selectedDrinkId);
    if (
      isDrinkUnlocked(selected, {
        isSignedIn: Boolean(user),
        completedCards: loyaltyState.completedCards,
      })
    ) {
      return selected;
    }
    return getBrewDrinkById(DEFAULT_BREW_DRINK_ID);
  }, [loyaltyState.selectedDrinkId, loyaltyState.completedCards, user]);

  const todayTray = useMemo(() => {
    void cafeRefreshTick;
    return getTodayCafeTray(getCachedSessions());
  }, [cafeRefreshTick]);

  const dailyBaristaOrders = useMemo(() => {
    void cafeRefreshTick;
    return getDailyBaristaOrders(getCachedSessions(), loyaltyState);
  }, [cafeRefreshTick, loyaltyState]);

  // Ensure logged-out guests cannot stay in signed-in views or drawers
  useEffect(() => {
    if (!featureAccess.analytics && showAnalytics) {
      setShowAnalytics(false);
    }
    if (!featureAccess.todoList && isTodoPanelOpen) {
      setIsTodoPanelOpen(false);
    }
  }, [featureAccess.analytics, featureAccess.todoList, showAnalytics, isTodoPanelOpen]);
  const [todosSnapshot, setTodosSnapshot] = useState<TodoItem[]>(() => loadTodos());
  const [summary, setSummary] = useState<{
    duration: number;
    sessionId: number;
    kind: SessionKind;
    drinkId?: BrewDrinkId;
    brewReward?: BrewRewardResult | null;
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
    const handleCustomTimeSynced = (e: Event) => {
      const custom = e as CustomEvent<{ seconds: number }>;
      if (custom.detail && typeof custom.detail.seconds === 'number' && custom.detail.seconds >= 60) {
        setCustomTime(custom.detail.seconds);
      }
    };

    window.addEventListener(CYCLE_SETTINGS_CHANGED_EVENT, handleCycleChange);
    window.addEventListener(AMBIENT_CHANGED_EVENT, handleAmbientChange);
    window.addEventListener('musicMuteToggled', handleMuteChange);
    window.addEventListener('selectedSongChanged', handleSongChange);
    window.addEventListener(MUSIC_VOLUME_CHANGED_EVENT, handleVolumeChange);
    window.addEventListener(WAKE_LOCK_CHANGED_EVENT, handleWakeLockChange);
    window.addEventListener(VISUAL_PREFS_CHANGED_EVENT, handleVisualPrefsChange);
    window.addEventListener(CUSTOM_TIME_SYNCED_EVENT, handleCustomTimeSynced);

    return () => {
      window.removeEventListener(CYCLE_SETTINGS_CHANGED_EVENT, handleCycleChange);
      window.removeEventListener(AMBIENT_CHANGED_EVENT, handleAmbientChange);
      window.removeEventListener('musicMuteToggled', handleMuteChange);
      window.removeEventListener('selectedSongChanged', handleSongChange);
      window.removeEventListener(MUSIC_VOLUME_CHANGED_EVENT, handleVolumeChange);
      window.removeEventListener(WAKE_LOCK_CHANGED_EVENT, handleWakeLockChange);
      window.removeEventListener(VISUAL_PREFS_CHANGED_EVENT, handleVisualPrefsChange);
      window.removeEventListener(CUSTOM_TIME_SYNCED_EVENT, handleCustomTimeSynced);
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

  // Keep activeTask and todosSnapshot synced with todos and clear activeTaskId if task is completed or deleted
  useEffect(() => {
    const syncActiveTask = () => {
      const currentTodos = loadTodos();
      setTodosSnapshot(currentTodos);
      if (!activeTaskId) {
        setActiveTask(null);
        return;
      }
      const match = currentTodos.find((t) => t.id === activeTaskId);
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
    const totalPlanned = initialTime + extendedSecondsRef.current;
    const currentElapsed = Math.max(0, totalPlanned - timer.timeRemaining);
    if (sessionKind === 'focus' && !timer.isComplete && currentElapsed >= 60) {
      recordSpilledDrink(effectiveDrink.id, currentElapsed);
    }
    extendedSecondsRef.current = 0;
    setExtendedSeconds(0);
    completedDurationOverrideRef.current = null;
    timer.reset();
  }, [initialTime, sessionKind, effectiveDrink.id, timer]);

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

      let brewReward: BrewRewardResult | null = null;

      // Log the session to IndexedDB before updating cycle / opening summary
      if (sessionStartedAtRef.current) {
        const endedAt = Date.now();
        const startedAt = sessionStartedAtRef.current;
        const taskIds = loadTodos()
          .filter((t) => t.completed && t.sessionId === timer.sessionId)
          .map((t) => t.id);

        const newSession: FocusSession = {
          id: generateSessionId(),
          startedAt,
          endedAt,
          durationSeconds: effectiveDuration,
          completed: true,
          taskIds: taskIds.length > 0 ? taskIds : undefined,
          kind: sessionKind,
          drinkId: sessionKind === 'focus' ? effectiveDrink.id : undefined,
        };

        void logSession(newSession);
        loggedSessionIdRef.current = timer.sessionId;

        if (sessionKind === 'focus') {
          brewReward = recordBrewedSession(newSession, getCachedSessions());
        }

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
          drinkId: effectiveDrink.id,
          brewReward,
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
    effectiveDrink.id,
    completedFocusInCycle,
    cycleSettings,
    handleStartBreak,
    handleStartFocus,
  ]);

  const handlePresetSelect = useCallback(
    (seconds: number, kind?: SessionKind) => {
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
    },
    [timer]
  );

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
    window.dispatchEvent(new CustomEvent('localPreferenceChanged', { detail: { key: STORAGE_KEY } }));
  };

  const handleQuickAddTask = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const nextTodo = createTodo(trimmed);
    const updated = [...loadTodos(), nextTodo];
    saveTodos(updated);
    setShowAnalytics(false);
  }, []);

  // Global keyboard shortcuts (including Cmd+K / Ctrl+K Spotlight search anywhere)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Cmd+K (macOS) or Ctrl+K (Windows/Linux) toggles Spotlight command search from anywhere
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'Escape') {
        if (isCommandPaletteOpen) {
          setIsCommandPaletteOpen(false);
        } else if (isSignInOpen) {
          setIsSignInOpen(false);
        } else if (isDrinkPickerOpen) {
          setIsDrinkPickerOpen(false);
        } else if (isLoyaltyCardOpen) {
          setIsLoyaltyCardOpen(false);
        } else if (isProfileOpen) {
          setIsProfileOpen(false);
        } else if (isShortcutsOpen) {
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

      if (
        isCommandPaletteOpen ||
        isProfileOpen ||
        isSignInOpen ||
        isDrinkPickerOpen ||
        isLoyaltyCardOpen
      )
        return;
      if (isEditableElement(e.target)) return;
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
      } else if (lower === 't' && timer.isRunning && featureAccess.todoList) {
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
    isSignInOpen,
    isDrinkPickerOpen,
    isLoyaltyCardOpen,
    isProfileOpen,
    isSettingsOpen,
    isShortcutsOpen,
    isTodoPanelOpen,
    showAnalytics,
    summary,
    featureAccess.todoList,
  ]);

  const totalSessionSeconds = initialTime + extendedSeconds;
  const elapsedSeconds = Math.max(0, totalSessionSeconds - timer.timeRemaining);
  const sessionProgressPercent =
    totalSessionSeconds > 0 ? Math.min(100, (elapsedSeconds / totalSessionSeconds) * 100) : 0;
  const canFinishEarly = !timer.isComplete && elapsedSeconds >= 10;

  // Build live Spotlight command catalog across all Caffeination features
  const paletteCommands = useMemo<PaletteCommand[]>(() => {
    const selectedSceneId = getSelectedCoffeeShopImageId();
    const currentChime = getSelectedChime();
    const ambientLighting = getAmbientLightingEnabled();
    const activeTodos = todosSnapshot
      .filter((t) => !t.completed)
      .sort((a, b) => b.order - a.order);
    const completedCount = todosSnapshot.filter((t) => t.completed).length;

    const cmds: PaletteCommand[] = [];

    // ── Timer Controls & Modes ──────────────────────────────────────────────
    cmds.push({
      id: 'timer-toggle',
      title: timer.isRunning ? 'Pause Timer' : 'Start Timer',
      subtitle: timer.isRunning
        ? `Pause active ${sessionKind} session (${formatTime(timer.timeRemaining)} left)`
        : `Start ${formatTime(timer.timeRemaining)} ${sessionKind} session`,
      category: 'Timer',
      keywords: ['play', 'pause', 'resume', 'focus', 'countdown', 'begin'],
      shortcut: 'Space',
      iconName: timer.isRunning ? 'pause' : 'play',
      onSelect: () => {
        setShowAnalytics(false);
        if (timer.isRunning) timer.pause();
        else timer.start();
      },
    });

    cmds.push({
      id: 'timer-reset',
      title: 'Reset Timer',
      subtitle: `Reset back to ${formatTime(initialTime)}`,
      category: 'Timer',
      keywords: ['restart', 'clear', 'zero'],
      shortcut: 'R',
      iconName: 'reset',
      onSelect: () => {
        setShowAnalytics(false);
        handleReset();
      },
    });

    if (timer.isRunning || canFinishEarly) {
      cmds.push({
        id: 'timer-extend-5m',
        title: 'Add 5 Minutes',
        subtitle: 'Extend the current session by 5 minutes',
        category: 'Timer',
        keywords: ['extend', 'more time', '+5', 'plus'],
        shortcut: '+',
        iconName: 'plus',
        onSelect: () => {
          setShowAnalytics(false);
          handleExtendSession();
        },
      });
    }

    if (canFinishEarly) {
      cmds.push({
        id: 'timer-finish-early',
        title: 'Finish & Log Session Early',
        subtitle: `Log ${Math.max(1, Math.round(elapsedSeconds / 60))} min elapsed so far`,
        category: 'Timer',
        keywords: ['complete', 'done', 'end', 'save'],
        iconName: 'check',
        onSelect: () => {
          setShowAnalytics(false);
          handleFinishEarly();
        },
      });
    }

    cmds.push(
      {
        id: 'preset-pomodoro',
        title: 'Pomodoro (25 min)',
        subtitle: 'Classic 25-minute focus session',
        category: 'Timer',
        keywords: ['focus', 'work', '25', 'preset', 'timer'],
        badge:
          initialTime === DEFAULT_PRESETS.POMODORO && sessionKind === 'focus'
            ? 'Selected'
            : undefined,
        iconName: 'coffee',
        onSelect: () => {
          setShowAnalytics(false);
          handlePresetSelect(DEFAULT_PRESETS.POMODORO, 'focus');
        },
      },
      {
        id: 'preset-short-break',
        title: 'Short Break (5 min)',
        subtitle: 'Quick 5-minute breather',
        category: 'Timer',
        keywords: ['rest', 'break', '5', 'preset', 'timer'],
        badge:
          initialTime === DEFAULT_PRESETS.SHORT_BREAK && sessionKind === 'break'
            ? 'Selected'
            : undefined,
        iconName: 'clock',
        onSelect: () => {
          setShowAnalytics(false);
          handlePresetSelect(DEFAULT_PRESETS.SHORT_BREAK, 'break');
        },
      },
      {
        id: 'preset-medium-break',
        title: 'Long Break (15 min)',
        subtitle: '15-minute recharge break',
        category: 'Timer',
        keywords: ['medium break', 'long break', 'rest', '15', 'preset', 'timer'],
        badge:
          initialTime === DEFAULT_PRESETS.MEDIUM_BREAK && sessionKind === 'break'
            ? 'Selected'
            : undefined,
        iconName: 'clock',
        onSelect: () => {
          setShowAnalytics(false);
          handlePresetSelect(DEFAULT_PRESETS.MEDIUM_BREAK, 'break');
        },
      },
      {
        id: 'preset-extended',
        title: 'Extended Focus (30 min)',
        subtitle: '30-minute deep work session',
        category: 'Timer',
        keywords: ['deep work', 'focus', '30', 'preset', 'timer'],
        badge:
          initialTime === DEFAULT_PRESETS.EXTENDED && sessionKind === 'focus'
            ? 'Selected'
            : undefined,
        iconName: 'coffee',
        onSelect: () => {
          setShowAnalytics(false);
          handlePresetSelect(DEFAULT_PRESETS.EXTENDED, 'focus');
        },
      }
    );

    // ── Tasks (Signed-In Feature) ───────────────────────────────────────────
    if (featureAccess.todoList) {
      activeTodos.slice(0, 8).forEach((todo) => {
        const est = todo.timeEstimateMinutes ? ` / ${formatMinutes(todo.timeEstimateMinutes)}` : '';
        const acc = formatMinutes(todo.minutesAccumulated ?? 0);
        cmds.push({
          id: `task-focus-${todo.id}`,
          title: `Focus on "${todo.text}"`,
          subtitle:
            (todo.minutesAccumulated ?? 0) > 0 || todo.timeEstimateMinutes
              ? `Start timer · ${acc}${est}`
              : 'Pin task and start focus timer',
          category: 'Tasks',
          keywords: ['task', 'todo', 'start', 'work', todo.text],
          badge: activeTaskId === todo.id ? 'Active' : undefined,
          iconName: 'task',
          onSelect: () => {
            setShowAnalytics(false);
            handleStartTask(todo.id);
          },
        });
      });

      if (timer.isRunning) {
        cmds.push({
          id: 'tasks-toggle-drawer',
          title: isTodoPanelOpen ? 'Close Task Drawer' : 'Open Task Drawer',
          subtitle: 'View or manage your Todo List during focus mode',
          category: 'Tasks',
          keywords: ['todos', 'list', 'panel', 'sidebar'],
          shortcut: 'T',
          iconName: 'list',
          onSelect: () => setIsTodoPanelOpen((prev) => !prev),
        });
      }

      if (activeTask) {
        cmds.push({
          id: 'tasks-unpin-active',
          title: 'Unpin Active Task',
          subtitle: `Stop tracking "${activeTask.text}"`,
          category: 'Tasks',
          keywords: ['clear active', 'stop task', 'detach'],
          iconName: 'x',
          onSelect: () => setActiveTaskId(null),
        });
      }

      if (completedCount > 0) {
        cmds.push({
          id: 'tasks-clear-completed',
          title: `Clear Completed Tasks (${completedCount})`,
          subtitle: 'Remove all checked-off tasks from your list',
          category: 'Tasks',
          keywords: ['delete completed', 'clean', 'prune', 'todos'],
          iconName: 'trash',
          onSelect: () => {
            const remaining = loadTodos().filter((t) => !t.completed);
            saveTodos(remaining);
          },
        });
      }
    }

    // ── Audio & Café Ambience ───────────────────────────────────────────────
    cmds.push({
      id: 'audio-mute',
      title: isAudioMuted ? 'Unmute Audio' : 'Mute Audio',
      subtitle: 'Toggle background lofi music & café ambience',
      category: 'Audio & Ambience',
      keywords: ['sound', 'volume', 'silence', 'music'],
      shortcut: 'M',
      badge: isAudioMuted ? 'Muted' : 'On',
      iconName: isAudioMuted ? 'music' : 'mute',
      onSelect: () => window.dispatchEvent(new CustomEvent('musicMuteToggleRequested')),
    });

    cmds.push({
      id: 'audio-next-track',
      title: 'Next Lofi Track',
      subtitle: `Currently: ${MUSIC_PLAYLIST[currentSongIndex]?.title || 'Track'}`,
      category: 'Audio & Ambience',
      keywords: ['skip', 'song', 'music', 'playlist', 'jazz'],
      shortcut: 'N',
      iconName: 'skip',
      onSelect: () => window.dispatchEvent(new CustomEvent('musicSkipRequested')),
    });

    MUSIC_PLAYLIST.forEach((song, idx) => {
      cmds.push({
        id: `music-track-${idx}`,
        title: `Play "${song.title || song.filename}"`,
        subtitle: 'Switch background lofi track',
        category: 'Audio & Ambience',
        keywords: ['song', 'music', 'lofi', 'jazz', 'track', 'playlist'],
        badge: currentSongIndex === idx ? 'Selected' : undefined,
        iconName: 'music',
        onSelect: () => setSelectedSongIndex(idx),
      });
    });

    const ambientIconMap: Record<AmbientTrackId, PaletteCommand['iconName']> = {
      rain: 'rain',
      cafe: 'coffee',
      vinyl: 'vinyl',
      fireplace: 'flame',
    };

    AMBIENT_TRACKS.forEach((track) => {
      const currentVol = ambientVolumes[track.id] ?? 0;
      const isOn = currentVol > 0.001;
      cmds.push({
        id: `ambient-${track.id}`,
        title: `${isOn ? 'Mute' : 'Enable'} ${track.label} Ambience`,
        subtitle: track.description,
        category: 'Audio & Ambience',
        keywords: ['ambience', 'soundscape', 'noise', 'cafe', 'audio', track.id, track.label],
        badge: isOn ? `${Math.round(currentVol * 100)}%` : 'Off',
        iconName: ambientIconMap[track.id],
        onSelect: () => setAmbientVolume(track.id, isOn ? 0 : 0.45),
      });
    });

    if (Object.values(ambientVolumes).some((v) => v > 0.001)) {
      cmds.push({
        id: 'ambient-mute-all',
        title: 'Mute All Café Ambience',
        subtitle: 'Turn off rain, café hum, vinyl, and fireplace layers',
        category: 'Audio & Ambience',
        keywords: ['stop ambience', 'silence', 'soundscape'],
        iconName: 'mute',
        onSelect: () => {
          AMBIENT_TRACKS.forEach((track) => setAmbientVolume(track.id, 0));
        },
      });
    }

    CHIME_OPTIONS.forEach((chime) => {
      cmds.push({
        id: `chime-${chime.id}`,
        title: `Chime: ${chime.label}`,
        subtitle: chime.description,
        category: 'Audio & Ambience',
        keywords: ['chime', 'alarm', 'bell', 'sound', 'notification', chime.id],
        badge: currentChime === chime.id ? 'Selected' : undefined,
        iconName: 'sparkles',
        onSelect: () => {
          setSelectedChime(chime.id);
          if (chime.id !== 'none') playCompletionChime(chime.id);
        },
      });
    });

    // ── Appearance & Settings Toggles ───────────────────────────────────────
    cmds.push({
      id: 'theme-toggle',
      title: isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode',
      subtitle: 'Toggle light and dark interface theme',
      category: 'Appearance',
      keywords: ['theme', 'dark', 'light', 'night', 'color'],
      badge: isDarkMode ? 'Dark' : 'Light',
      iconName: isDarkMode ? 'sun' : 'moon',
      onSelect: () => {
        const next = !isDarkMode;
        setIsDarkMode(next);
        saveDarkModePreference(next);
      },
    });

    COFFEE_SHOP_IMAGES.forEach((img) => {
      cmds.push({
        id: `scene-${img.id}`,
        title: `Scene: ${img.name}`,
        subtitle: 'Change full-screen café background',
        category: 'Appearance',
        keywords: ['background', 'wallpaper', 'coffee', 'matcha', 'scene', 'theme'],
        badge: selectedSceneId === img.id ? 'Active' : undefined,
        iconName: 'image',
        onSelect: () => {
          setSelectedCoffeeShopImageId(img.id);
          window.dispatchEvent(new CustomEvent('coffeeShopImageChanged'));
        },
      });
    });

    cmds.push(
      {
        id: 'toggle-progress-cup',
        title: showProgressCup ? 'Hide Brew Progress Cup' : 'Show Brew Progress Cup',
        subtitle: 'Animated coffee mug fill indicator in focus mode',
        category: 'Appearance',
        keywords: ['mug', 'cup', 'progress', 'animation'],
        badge: showProgressCup ? 'On' : 'Off',
        iconName: 'coffee',
        onSelect: () => setShowProgressCup(!showProgressCup),
      },
      {
        id: 'toggle-ambient-lighting',
        title: ambientLighting ? 'Disable Time-of-Day Lighting' : 'Enable Time-of-Day Lighting',
        subtitle: 'Subtle morning, sunset, and night tint on background',
        category: 'Appearance',
        keywords: ['lighting', 'sunset', 'morning', 'night', 'tint'],
        badge: ambientLighting ? 'On' : 'Off',
        iconName: 'sunrise',
        onSelect: () => setAmbientLightingEnabled(!ambientLighting),
      },
      {
        id: 'toggle-wake-lock',
        title: wakeLockEnabled ? 'Disable Keep Screen Awake' : 'Enable Keep Screen Awake',
        subtitle: 'Prevent display sleep while timer is running',
        category: 'Appearance',
        keywords: ['wake lock', 'screen', 'sleep', 'display'],
        badge: wakeLockEnabled ? 'On' : 'Off',
        iconName: 'monitor',
        onSelect: () => setWakeLockEnabled(!wakeLockEnabled),
      },
      {
        id: 'toggle-auto-breaks',
        title: cycleSettings.autoStartBreaks
          ? 'Disable Auto-Start Breaks'
          : 'Enable Auto-Start Breaks',
        subtitle: 'Automatically begin break after each focus session',
        category: 'Appearance',
        keywords: ['cycle', 'pomodoro', 'auto', 'break'],
        badge: cycleSettings.autoStartBreaks ? 'On' : 'Off',
        iconName: 'repeat',
        onSelect: () =>
          setCycleSettings({ autoStartBreaks: !cycleSettings.autoStartBreaks }),
      },
      {
        id: 'toggle-auto-focus',
        title: cycleSettings.autoStartFocus
          ? 'Disable Auto-Start Next Focus'
          : 'Enable Auto-Start Next Focus',
        subtitle: 'Automatically begin focus session after each break',
        category: 'Appearance',
        keywords: ['cycle', 'pomodoro', 'auto', 'focus'],
        badge: cycleSettings.autoStartFocus ? 'On' : 'Off',
        iconName: 'repeat',
        onSelect: () =>
          setCycleSettings({ autoStartFocus: !cycleSettings.autoStartFocus }),
      }
    );

    // ── Account & Cloud Sync ────────────────────────────────────────────────
    if (isCloudConfigured) {
      if (user) {
        cmds.push(
          {
            id: 'account-open-profile',
            title: 'Open User Profile',
            subtitle: `Private account (${profile?.displayName || user.email || 'Signed in'})`,
            category: 'Account',
            keywords: ['profile', 'account', 'user', 'sync', 'google', 'stats'],
            iconName: 'user',
            onSelect: () => {
              setShowAnalytics(false);
              setIsProfileOpen(true);
            },
          },
          {
            id: 'account-sync-now',
            title: 'Sync Cloud Data Now',
            subtitle: 'Reconcile tasks, sessions, and settings with cloud',
            category: 'Account',
            keywords: ['cloud', 'sync', 'refresh', 'backup', 'firestore'],
            iconName: 'cloud',
            onSelect: () => {
              void syncNow();
            },
          },
          {
            id: 'account-sign-out',
            title: 'Sign Out of Google Account',
            subtitle: 'Return to local Guest Mode on this device',
            category: 'Account',
            keywords: ['logout', 'sign out', 'disconnect', 'account'],
            iconName: 'logout',
            onSelect: () => {
              void signOutUser(false);
            },
          }
        );
      } else {
        cmds.push({
          id: 'account-sign-in',
          title: 'Sign In with Google',
          subtitle: 'Unlock Todo List, custom timers, analytics, streaks & cloud sync',
          category: 'Account',
          keywords: [
            'login',
            'google',
            'oauth',
            'account',
            'profile',
            'cloud',
            'sync',
            'analytics',
            'streaks',
            'goals',
            'heatmap',
            'stats',
            'todo',
            'tasks',
            'custom',
          ],
          iconName: 'login',
          onSelect: () => {
            setIsSignInOpen(true);
          },
        });
      }
    }

    // ── Navigation & Data ───────────────────────────────────────────────────
    cmds.push({
      id: 'nav-settings',
      title: isSettingsOpen ? 'Close Settings' : 'Open Settings',
      subtitle: 'Customize goals, cycles, audio, scenes, and backups',
      category: 'Navigation & Data',
      keywords: ['preferences', 'config', 'options'],
      shortcut: 'S',
      iconName: 'settings',
      onSelect: () => {
        setShowAnalytics(false);
        setIsSettingsOpen((prev) => !prev);
      },
    });

    if (featureAccess.analytics) {
      cmds.push({
        id: 'nav-analytics',
        title: showAnalytics ? 'Back to Timer' : 'Open Focus Analytics',
        subtitle: showAnalytics
          ? 'Return to main Pomodoro timer'
          : 'View charts, 90-day heatmap, session history & insights',
        category: 'Navigation & Data',
        keywords: ['stats', 'charts', 'heatmap', 'history', 'report', 'streak'],
        iconName: 'analytics',
        onSelect: () => setShowAnalytics((prev) => !prev),
      });
    }

    cmds.push(
      {
        id: 'brew-pick-drink',
        title: 'Choose Brew Drink',
        subtitle: `Currently brewing: ${effectiveDrink.name}`,
        category: 'Navigation & Data',
        keywords: [
          'brew',
          'drink',
          'menu',
          'coffee',
          'matcha',
          'espresso',
          'strawberry',
          'cold brew',
          'cortado',
          'anime',
          'kissaten',
        ],
        badge: effectiveDrink.name,
        iconName: 'coffee',
        onSelect: () => {
          setShowAnalytics(false);
          setIsDrinkPickerOpen(true);
        },
      },
      {
        id: 'loyalty-open-card',
        title: 'Open Loyalty Punch Card',
        subtitle: `${getCurrentCardStamps(loyaltyState)}/${STAMPS_PER_CARD} stamps · Card #${loyaltyState.completedCards + 1}`,
        category: 'Navigation & Data',
        keywords: ['loyalty', 'stamp', 'punch card', 'rewards', 'orders', 'tray', 'barista'],
        badge: `${getCurrentCardStamps(loyaltyState)}/${STAMPS_PER_CARD}`,
        iconName: 'sparkles',
        onSelect: () => {
          setShowAnalytics(false);
          setIsLoyaltyCardOpen(true);
        },
      },
      {
        id: 'nav-shortcuts',
        title: 'Show Keyboard Shortcuts',
        subtitle: 'View all keyboard shortcuts cheat sheet',
        category: 'Navigation & Data',
        keywords: ['keys', 'hotkeys', 'help', 'guide'],
        shortcut: '?',
        iconName: 'keyboard',
        onSelect: () => {
          setShowAnalytics(false);
          setIsShortcutsOpen(true);
        },
      },
      {
        id: 'data-export-json',
        title: 'Export JSON Backup',
        subtitle: 'Download tasks, sessions, and settings as JSON',
        category: 'Navigation & Data',
        keywords: ['backup', 'save', 'download', 'json', 'data'],
        iconName: 'download',
        onSelect: () => downloadJsonBackup(),
      },
      {
        id: 'data-export-csv',
        title: 'Export Sessions CSV',
        subtitle: 'Download focus & break history as a spreadsheet CSV',
        category: 'Navigation & Data',
        keywords: ['csv', 'spreadsheet', 'excel', 'export', 'sessions'],
        iconName: 'csv',
        onSelect: () => downloadSessionsCsv(),
      }
    );

    return cmds;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    timer.isRunning,
    timer.timeRemaining,
    sessionKind,
    initialTime,
    canFinishEarly,
    elapsedSeconds,
    todosSnapshot,
    activeTaskId,
    activeTask,
    isTodoPanelOpen,
    isAudioMuted,
    currentSongIndex,
    ambientVolumes,
    isDarkMode,
    showProgressCup,
    wakeLockEnabled,
    cycleSettings,
    isSettingsOpen,
    showAnalytics,
    user,
    profile,
    isCloudConfigured,
    featureAccess.analytics,
    featureAccess.todoList,
    effectiveDrink.name,
    loyaltyState,
    handleReset,
    handleExtendSession,
    handleFinishEarly,
    handlePresetSelect,
    setActiveTaskId,
    setIsDarkMode,
    signOutUser,
    syncNow,
  ]);

  // Show analytics view if requested and signed in (keep Spotlight CommandPalette accessible here too)
  if (showAnalytics && featureAccess.analytics) {
    return (
      <>
        <AnalyticsView onBack={() => setShowAnalytics(false)} />
        <CommandPalette
          isOpen={isCommandPaletteOpen}
          onClose={() => setIsCommandPaletteOpen(false)}
          commands={paletteCommands}
          onQuickAddTask={handleQuickAddTask}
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
                    drinkId={effectiveDrink.id}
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

                {/* Active Task Banner during Focus Session (Signed-In Feature) */}
                {sessionKind === 'focus' && activeTask && featureAccess.todoList && (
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
              {/* Top-right Account & Cloud Sync Pill */}
              <AccountMenu onOpenProfile={() => setIsProfileOpen(true)} />

              {/* Readability vignette — darker at top/bottom, light in the middle so the timer hero keeps its vivid background */}
              <div
                className="pointer-events-none fixed inset-0 z-0"
                style={{
                  background:
                    'linear-gradient(to bottom, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.15) 35%, rgba(0,0,0,0.15) 55%, rgba(0,0,0,0.55) 100%)',
                }}
                aria-hidden="true"
              />
              <div className={`relative min-h-full flex flex-col items-center justify-center px-4 pb-8 ${user ? 'pt-16 sm:pt-10' : 'pt-8'}`}>
                {/* Header */}
                <div className="text-center mb-8">
                  <h1 className="text-4xl md:text-5xl font-bold text-white mb-2 drop-shadow-lg" style={{ textShadow: '0 4px 20px rgba(0, 0, 0, 0.8)' }}>
                    ☕ Caffeination
                  </h1>
                  <p className="text-white text-lg drop-shadow-md mb-4" style={{ textShadow: '0 2px 10px rgba(0, 0, 0, 0.7)' }}>
                    {profile?.tagline
                      ? profile.tagline
                      : 'Stay focused in your workflow with a cup of coffee (or matcha), some lofi jazz, and some coffee shop vibes.'}
                  </p>
                  <div className="flex flex-col items-center gap-2.5">
                    {featureAccess.streaks && featureAccess.dailyGoals ? (
                      <DailyStatsBar />
                    ) : (
                      !authLoading &&
                      isCloudConfigured && (
                        <button
                          type="button"
                          onClick={() => setIsSignInOpen(true)}
                          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-black/45 hover:bg-black/60 backdrop-blur-md border border-white/25 text-white/95 text-xs font-medium shadow-lg transition-all focus:outline-none focus:ring-2 focus:ring-amber-400"
                          aria-label="Sign in to unlock streaks, daily goals, and analytics"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                          <span>
                            Free Mode ·{' '}
                            <span className="underline decoration-amber-400/80 underline-offset-2 font-semibold">
                              Sign in
                            </span>{' '}
                            for custom timers, tasks, streaks &amp; analytics
                          </span>
                        </button>
                      )
                    )}
                    {/* Brew Drink Pill, Loyalty Punch Card Pill & Cycle Progress */}
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setIsDrinkPickerOpen(true)}
                        className="inline-flex items-center gap-1.5 pl-2 pr-3 py-1 rounded-full bg-black/45 hover:bg-black/60 backdrop-blur-md border border-white/25 text-white text-xs font-medium shadow-md transition-all focus:outline-none focus:ring-2 focus:ring-amber-400"
                        title="Pick which anime café drink to brew during your focus session"
                        aria-label={`Choose drink to brew. Currently ${effectiveDrink.name}`}
                      >
                        <AnimeDrinkIcon
                          drinkId={effectiveDrink.id}
                          size={22}
                          steaming={false}
                          sparkles={false}
                        />
                        <span>Brewing: {effectiveDrink.name}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setIsLoyaltyCardOpen(true)}
                        className="inline-flex items-center gap-1.5 pl-2 pr-3 py-1 rounded-full bg-amber-950/65 hover:bg-amber-950/80 backdrop-blur-md border border-amber-300/40 text-amber-100 text-xs font-semibold shadow-md transition-all focus:outline-none focus:ring-2 focus:ring-amber-400"
                        title={`Loyalty Card #${loyaltyState.completedCards + 1}: ${getCurrentCardStamps(loyaltyState)} of ${STAMPS_PER_CARD} stamps`}
                        aria-label={`Open Loyalty Punch Card (${getCurrentCardStamps(loyaltyState)} of ${STAMPS_PER_CARD} stamps)`}
                      >
                        <AnimeStampIcon filled={true} size={18} />
                        <span className="tabular-nums">
                          {getCurrentCardStamps(loyaltyState)}/{STAMPS_PER_CARD} Stamps
                        </span>
                      </button>

                      <div
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/35 backdrop-blur-sm text-white/90 text-xs"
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

                    {/* Today's Café Tray mini preview */}
                    {todayTray.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setIsLoyaltyCardOpen(true)}
                        className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/40 hover:bg-black/55 backdrop-blur-md border border-white/15 text-white/90 text-[11px] font-medium shadow transition-all focus:outline-none focus:ring-2 focus:ring-amber-400"
                        title="View Today's Café Tray on your Loyalty Card"
                        aria-label={`Today's Café Tray: ${todayTray.length} cup${todayTray.length === 1 ? '' : 's'}`}
                      >
                        <span className="text-amber-200/90 font-semibold">Today&apos;s Tray</span>
                        <span className="flex items-center -space-x-1">
                          {todayTray.slice(-8).map((item) => (
                            <span
                              key={item.id}
                              className="inline-flex items-center justify-center rounded-full bg-white/10 p-0.5"
                            >
                              <AnimeDrinkIcon
                                drinkId={item.drinkId}
                                size={22}
                                spilled={item.spilled}
                                steaming={false}
                                sparkles={false}
                              />
                            </span>
                          ))}
                        </span>
                        {todayTray.length > 8 && (
                          <span className="text-white/75 tabular-nums">
                            +{todayTray.length - 8}
                          </span>
                        )}
                      </button>
                    )}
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
                      customTimeLocked={!featureAccess.customTime}
                      onRequestSignIn={() => setIsSignInOpen(true)}
                    />
                  </div>

                  {/* Todo List — active for signed-in users, visibly grayed out & locked for guests */}
                  <div className="relative mb-8 rounded-2xl bg-white/15 dark:bg-gray-900/40 backdrop-blur-md ring-1 ring-white/20 shadow-2xl p-5 md:p-6 overflow-hidden">
                    <div
                      className={
                        featureAccess.todoList
                          ? ''
                          : 'grayscale opacity-40 pointer-events-none select-none'
                      }
                      aria-hidden={!featureAccess.todoList}
                    >
                      <TodoList
                        isTimerRunning={timer.isRunning}
                        sessionId={timer.sessionId}
                        isTimerActive={timer.isRunning}
                        activeTaskId={featureAccess.todoList ? activeTaskId : null}
                        onStartTask={handleStartTask}
                        onClearActiveTask={() => setActiveTaskId(null)}
                      />
                    </div>
                    {!featureAccess.todoList && isCloudConfigured && (
                      <button
                        type="button"
                        onClick={() => setIsSignInOpen(true)}
                        className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-gray-950/35 hover:bg-gray-950/45 backdrop-blur-[1.5px] transition-colors text-white px-4 text-center focus:outline-none focus:ring-2 focus:ring-inset focus:ring-amber-400"
                        aria-label="Sign in to unlock Todo List and task tracking"
                      >
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/60 border border-white/20 text-xs font-semibold text-amber-300 shadow">
                          <Lock className="w-3.5 h-3.5" />
                          <span>Sign in to unlock</span>
                        </span>
                        <span className="text-base font-bold drop-shadow">
                          Todo List &amp; Task Tracking
                        </span>
                        <span className="text-xs text-white/85 max-w-sm">
                          Organize tasks, set focus estimates, and pin your active task while
                          working.
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Search, Settings, Analytics (signed-in), Sign In (guest), and Shortcuts Buttons */}
                  <div className="flex flex-wrap justify-center gap-3 pb-8">
                    <button
                      onClick={() => setIsCommandPaletteOpen(true)}
                      className="flex items-center gap-2 px-4 py-2 bg-white/90 hover:bg-white text-gray-900 rounded-lg transition-colors duration-200 shadow-lg backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-white/50"
                      aria-label="Open command search"
                      title="Spotlight search (⌘K / Ctrl+K)"
                    >
                      <Search className="w-5 h-5" />
                      <span>Search</span>
                      <kbd className="ml-0.5 px-1.5 py-0.5 text-[11px] font-mono font-semibold bg-gray-200/80 text-gray-700 rounded">
                        ⌘K
                      </kbd>
                    </button>
                    <button
                      onClick={() => setIsSettingsOpen(true)}
                      className="flex items-center gap-2 px-4 py-2 bg-white/90 hover:bg-white text-gray-900 rounded-lg transition-colors duration-200 shadow-lg backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-white/50"
                      aria-label="Open settings"
                    >
                      <Settings className="w-5 h-5" />
                      <span>Settings</span>
                    </button>
                    {featureAccess.analytics && (
                      <button
                        onClick={() => setShowAnalytics(true)}
                        className="flex items-center gap-2 px-4 py-2 bg-white/90 hover:bg-white text-gray-900 rounded-lg transition-colors duration-200 shadow-lg backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-white/50"
                        aria-label="View Analytics"
                      >
                        <BarChart3 className="w-5 h-5" />
                        <span>Analytics</span>
                      </button>
                    )}
                    {!authLoading && !user && isCloudConfigured && (
                      <button
                        onClick={() => setIsSignInOpen(true)}
                        className="flex items-center gap-2 px-4 py-2 bg-amber-500/95 hover:bg-amber-500 text-white font-medium rounded-lg transition-colors duration-200 shadow-lg backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-amber-300"
                        aria-label="Open sign in dialog"
                      >
                        <LogIn className="w-5 h-5" />
                        <span>Sign In</span>
                      </button>
                    )}
                    <button
                      onClick={() => setIsShortcutsOpen(true)}
                      className="flex items-center gap-2 px-4 py-2 bg-white/90 hover:bg-white text-gray-900 rounded-lg transition-colors duration-200 shadow-lg backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-white/50"
                      aria-label="Keyboard shortcuts"
                      title="Keyboard shortcuts (?)"
                    >
                      <Keyboard className="w-5 h-5" />
                      <span>Shortcuts</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

        </CoffeeMug>
        
        {/* Todo List Panel - accessible during timer for signed-in users */}
        {timer.isRunning && featureAccess.todoList && (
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

        {/* Floating search, shortcuts & settings controls in full-screen running mode */}
        {timer.isRunning && (
          <>
            <button
              onClick={() => setIsCommandPaletteOpen(true)}
              className="fixed bottom-4 right-36 z-20 p-3 rounded-full bg-black/20 backdrop-blur-md hover:bg-black/30 text-white border border-white/20 focus:outline-none focus:ring-2 focus:ring-white/50 transition-all duration-200 shadow-lg hover:scale-110"
              aria-label="Open command search"
              title="Spotlight search (⌘K / Ctrl+K)"
            >
              <Search className="w-6 h-6" />
            </button>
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
        onOpenProfile={() => {
          setIsSettingsOpen(false);
          setIsProfileOpen(true);
        }}
        onOpenSignIn={() => {
          setIsSettingsOpen(false);
          setIsSignInOpen(true);
        }}
      />

      {/* Sign In Modal */}
      <SignInModal
        isOpen={isSignInOpen}
        onClose={() => setIsSignInOpen(false)}
      />

      {/* Private User Profile & Cloud Sync Modal */}
      <UserProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
      />

      {/* Kissaten Anime Brew Drink Picker Modal */}
      <DrinkPickerModal
        isOpen={isDrinkPickerOpen}
        onClose={() => setIsDrinkPickerOpen(false)}
        selectedDrinkId={effectiveDrink.id}
        onSelectDrink={(drinkId) => setSelectedBrewDrinkId(drinkId)}
        isSignedIn={Boolean(user)}
        completedCards={loyaltyState.completedCards}
        onRequestSignIn={isCloudConfigured ? () => setIsSignInOpen(true) : undefined}
      />

      {/* Coffee Shop Loyalty Punch Card Modal */}
      <LoyaltyCardModal
        isOpen={isLoyaltyCardOpen}
        onClose={() => setIsLoyaltyCardOpen(false)}
        loyaltyState={loyaltyState}
        dailyOrders={dailyBaristaOrders}
        todayTray={todayTray}
        onOpenDrinkPicker={() => setIsDrinkPickerOpen(true)}
      />

      {/* Keyboard Shortcuts Modal */}
      <KeyboardShortcutsModal
        isOpen={isShortcutsOpen}
        onClose={() => setIsShortcutsOpen(false)}
      />

      {/* Spotlight Command Palette (⌘K / Ctrl+K) */}
      <CommandPalette
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        commands={paletteCommands}
        onQuickAddTask={featureAccess.todoList ? handleQuickAddTask : undefined}
      />

      {/* Song Change Toast */}
      <SongChangeToast />

      {/* Session Summary Modal — shown when a focus or break session completes */}
      <SessionSummaryModal
        isOpen={summary !== null}
        sessionDurationSeconds={summary?.duration ?? 0}
        sessionId={summary?.sessionId ?? 0}
        sessionKind={summary?.kind ?? 'focus'}
        drinkId={summary?.drinkId ?? effectiveDrink.id}
        brewReward={summary?.brewReward}
        suggestedBreakSeconds={summary?.suggestedBreakSeconds}
        suggestedBreakIsLong={summary?.suggestedBreakIsLong}
        onClose={() => setSummary(null)}
        onStartBreak={handleStartBreak}
        onStartFocus={handleStartFocus}
        onOpenSignIn={() => setIsSignInOpen(true)}
        onOpenLoyaltyCard={() => {
          setSummary(null);
          setIsLoyaltyCardOpen(true);
        }}
      />
    </>
  );
};

