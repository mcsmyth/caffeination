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
import { TodoListPanel } from './TodoListPanel';
import { ModeSelector } from './ModeSelector';
import { SettingsPanel } from './SettingsPanel';
import { AnalyticsView, AnalyticsViewTab } from './AnalyticsView';
import { SongChangeToast } from './SongChangeToast';
import { SessionSummaryModal } from './SessionSummaryModal';
import { DailyStatsBar } from './DailyStatsBar';
import { KeyboardShortcutsModal } from './KeyboardShortcutsModal';
import { CoffeeProgressCup } from './CoffeeProgressCup';
import { CommandPalette } from './CommandPalette';
import { AccountMenu } from './AccountMenu';
import { UserProfileModal } from './UserProfileModal';
import { SignInModal } from './SignInModal';
import {
  markWelcomeTipsSeen,
  shouldShowWelcomeTips,
  WelcomeTipsModal,
} from './WelcomeTipsModal';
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
  ListTodo,
  Lock,
  LogIn,
  Music,
  PictureInPicture2,
  Plus,
  Search,
  Settings,
  X,
} from 'lucide-react';
import {
  formatEndsAtTime,
  getTaskNote,
  parseTaskQuickInput,
  TASK_NOTES_UPDATED_EVENT,
} from '../../utils/taskTextUtils';
import { copyStandupToClipboard } from '../../utils/standupUtils';
import {
  isDocumentPiPSupported,
  openDocumentPiPWindow,
  updateLiveFavicon,
} from '../../utils/pipAndFaviconUtils';
import { MiniTimerPiP } from './MiniTimerPiP';
import { FeedbackModalTab, FeedbackWaitlistModal } from './FeedbackWaitlistModal';
import {
  enterPageView,
  flushActivePageTime,
  handlePageVisibilityChange,
  MetricPageKey,
  recordSiteVisit,
  setMetricsAuthContext,
  SignInTriggerSource,
  trackFeatureUsage,
} from '../../utils/metricsUtils';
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
  const [isWelcomeTipsOpen, setIsWelcomeTipsOpen] = useState<boolean>(() => shouldShowWelcomeTips());
  const [isDrinkPickerOpen, setIsDrinkPickerOpen] = useState<boolean>(false);
  const [isLoyaltyCardOpen, setIsLoyaltyCardOpen] = useState<boolean>(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState<boolean>(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState<boolean>(false);
  const [isTodoPanelOpen, setIsTodoPanelOpen] = useState<boolean>(false);
  const [showAnalytics, setShowAnalytics] = useState<boolean>(false);
  const [analyticsInitialTab, setAnalyticsInitialTab] = useState<AnalyticsViewTab>('sessions');
  const [feedbackModalTab, setFeedbackModalTab] = useState<FeedbackModalTab | null>(null);
  const signInSourceRef = useRef<SignInTriggerSource>('other');

  const openSignInModal = useCallback((source: SignInTriggerSource) => {
    signInSourceRef.current = source;
    setIsSignInOpen(true);
    trackFeatureUsage('sign_in_prompt', 1, Date.now(), source);
  }, []);
  const [resetConfirm, setResetConfirm] = useState<{
    elapsedSeconds: number;
    drinkId: BrewDrinkId;
  } | null>(null);
  const [isFocusHudIdle, setIsFocusHudIdle] = useState<boolean>(false);
  const [isQuickCaptureOpen, setIsQuickCaptureOpen] = useState<boolean>(false);
  const [quickCaptureText, setQuickCaptureText] = useState<string>('');
  const quickCaptureInputRef = useRef<HTMLInputElement>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [activeTaskNote, setActiveTaskNote] = useState<string>('');
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
  const pipWindowRef = useRef<Window | null>(null);
  const isPiPOpen = Boolean(pipWindow && !pipWindow.closed);
  const pipSupported = isDocumentPiPSupported();

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 2400);
  }, []);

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

  const executeReset = useCallback(
    (spillInfo?: { drinkId: BrewDrinkId; elapsedSeconds: number }) => {
      if (spillInfo) {
        recordSpilledDrink(spillInfo.drinkId, spillInfo.elapsedSeconds);
      }
      trackFeatureUsage('timer_reset');
      setResetConfirm(null);
      extendedSecondsRef.current = 0;
      setExtendedSeconds(0);
      completedDurationOverrideRef.current = null;
      timer.reset();
    },
    [timer]
  );

  const handleReset = useCallback(() => {
    const totalPlanned = initialTime + extendedSecondsRef.current;
    const currentElapsed = Math.max(0, totalPlanned - timer.timeRemaining);
    if (sessionKind === 'focus' && !timer.isComplete && currentElapsed >= 60) {
      setResetConfirm({ elapsedSeconds: currentElapsed, drinkId: effectiveDrink.id });
      return;
    }
    executeReset();
  }, [initialTime, sessionKind, effectiveDrink.id, timer.isComplete, timer.timeRemaining, executeReset]);

  // Apple HIG Deference: softly fade secondary HUD chrome after 3.5s of stillness during focus mode
  useEffect(() => {
    const anyOverlayOpen =
      isSettingsOpen ||
      isProfileOpen ||
      isSignInOpen ||
      isDrinkPickerOpen ||
      isLoyaltyCardOpen ||
      isShortcutsOpen ||
      isCommandPaletteOpen ||
      isTodoPanelOpen ||
      isQuickCaptureOpen ||
      feedbackModalTab !== null ||
      resetConfirm !== null ||
      summary !== null;

    if (!timer.isRunning || anyOverlayOpen) {
      setIsFocusHudIdle(false);
      return;
    }

    let idleTimer: ReturnType<typeof setTimeout>;
    const resetIdleTimer = () => {
      setIsFocusHudIdle(false);
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        setIsFocusHudIdle(true);
      }, 3500);
    };

    resetIdleTimer();
    window.addEventListener('mousemove', resetIdleTimer, { passive: true });
    window.addEventListener('pointerdown', resetIdleTimer, { passive: true });
    window.addEventListener('touchstart', resetIdleTimer, { passive: true });
    window.addEventListener('keydown', resetIdleTimer);

    return () => {
      clearTimeout(idleTimer);
      window.removeEventListener('mousemove', resetIdleTimer);
      window.removeEventListener('pointerdown', resetIdleTimer);
      window.removeEventListener('touchstart', resetIdleTimer);
      window.removeEventListener('keydown', resetIdleTimer);
    };
  }, [
    timer.isRunning,
    isSettingsOpen,
    isProfileOpen,
    isSignInOpen,
    isDrinkPickerOpen,
    isLoyaltyCardOpen,
    isShortcutsOpen,
    isCommandPaletteOpen,
    isTodoPanelOpen,
    isQuickCaptureOpen,
    feedbackModalTab,
    resetConfirm,
    summary,
  ]);

  // Autofocus Quick Distraction Capture input when opened
  useEffect(() => {
    if (isQuickCaptureOpen) {
      const id = requestAnimationFrame(() => {
        quickCaptureInputRef.current?.focus();
      });
      return () => cancelAnimationFrame(id);
    }
  }, [isQuickCaptureOpen]);

  // Sync per-task "Where I left off" note for active task pill
  useEffect(() => {
    const refreshNote = () => setActiveTaskNote(getTaskNote(activeTask?.id));
    refreshNote();
    window.addEventListener(TASK_NOTES_UPDATED_EVENT, refreshNote);
    return () => {
      window.removeEventListener(TASK_NOTES_UPDATED_EVENT, refreshNote);
    };
  }, [activeTask?.id]);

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
    trackFeatureUsage('task_complete');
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
          trackFeatureUsage('timer_complete');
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
      trackFeatureUsage('preset_change');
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
    trackFeatureUsage('custom_time_set');
  };

  const handleQuickAddTask = useCallback(
    (rawText: string) => {
      const parsed = parseTaskQuickInput(rawText);
      if (!parsed.text) return;
      const nextTodo = createTodo(parsed.text, parsed.estimateMinutes);
      const updated = [...loadTodos(), nextTodo];
      saveTodos(updated);
      trackFeatureUsage('task_add');
      setShowAnalytics(false);
      showToast(
        parsed.estimateMinutes
          ? `Parked in Tasks (${parsed.estimateMinutes}m)`
          : 'Parked in Tasks'
      );
    },
    [showToast]
  );

  const handleStartDuration = useCallback(
    (minutes: number) => {
      const seconds = minutesToSeconds(minutes);
      const isFreePreset =
        seconds === DEFAULT_PRESETS.POMODORO ||
        seconds === DEFAULT_PRESETS.EXTENDED ||
        seconds === DEFAULT_PRESETS.SHORT_BREAK ||
        seconds === DEFAULT_PRESETS.MEDIUM_BREAK;

      if (!featureAccess.customTime && !isFreePreset) {
        openSignInModal('custom_time');
        return;
      }

      setShowAnalytics(false);
      setSessionKind('focus');
      setLastFocusTime(seconds);
      setInitialTime(seconds);
      if (!isFreePreset) {
        setCustomTime(seconds);
        try {
          localStorage.setItem(STORAGE_KEY, seconds.toString());
        } catch {}
      }
      extendedSecondsRef.current = 0;
      setExtendedSeconds(0);
      completedDurationOverrideRef.current = null;
      timer.setTime(seconds);
      setAutoStartTick((t) => t + 1);
      trackFeatureUsage(isFreePreset ? 'preset_change' : 'custom_time_set');
    },
    [featureAccess.customTime, openSignInModal, timer]
  );

  const handleCopyStandup = useCallback(async () => {
    const res = await copyStandupToClipboard();
    if (res.copied) {
      trackFeatureUsage('standup_copy');
    }
    showToast(res.copied ? 'Daily standup copied (Markdown)' : 'Could not copy standup');
  }, [showToast]);

  const handleTogglePiP = useCallback(async () => {
    const existing = pipWindowRef.current;
    if (existing && !existing.closed) {
      existing.close();
      pipWindowRef.current = null;
      setPipWindow(null);
      return;
    }

    const win = await openDocumentPiPWindow({ width: 360, height: 214 });
    if (win) {
      pipWindowRef.current = win;
      setPipWindow(win);
      trackFeatureUsage('pip_open');
      win.addEventListener('pagehide', () => {
        if (pipWindowRef.current === win) {
          pipWindowRef.current = null;
          setPipWindow(null);
        }
      });
    } else {
      showToast('Floating mini-timer unavailable in this browser');
    }
  }, [showToast]);

  // Close PiP window cleanly on unmount
  useEffect(() => {
    return () => {
      if (pipWindowRef.current && !pipWindowRef.current.closed) {
        pipWindowRef.current.close();
      }
      pipWindowRef.current = null;
    };
  }, []);

  // Global keyboard shortcuts (including Cmd+K / Ctrl+K Spotlight search anywhere)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Cmd+K (macOS) or Ctrl+K (Windows/Linux) toggles Spotlight command search from anywhere
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsQuickCaptureOpen(false);
        setIsCommandPaletteOpen((prev) => !prev);
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === 'Escape') {
        if (resetConfirm !== null) {
          setResetConfirm(null);
        } else if (feedbackModalTab !== null) {
          setFeedbackModalTab(null);
        } else if (isQuickCaptureOpen) {
          setIsQuickCaptureOpen(false);
        } else if (isCommandPaletteOpen) {
          setIsCommandPaletteOpen(false);
        } else if (isSignInOpen) {
          setIsSignInOpen(false);
        } else if (isWelcomeTipsOpen) {
          markWelcomeTipsSeen();
          setIsWelcomeTipsOpen(false);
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
        resetConfirm !== null ||
        feedbackModalTab !== null ||
        isQuickCaptureOpen ||
        isCommandPaletteOpen ||
        isProfileOpen ||
        isSignInOpen ||
        isWelcomeTipsOpen ||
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
      } else if (lower === 't' && featureAccess.todoList) {
        e.preventDefault();
        setIsTodoPanelOpen((prev) => !prev);
      } else if (lower === 'q' && featureAccess.todoList) {
        e.preventDefault();
        setQuickCaptureText('');
        setIsQuickCaptureOpen(true);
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
    resetConfirm,
    feedbackModalTab,
    isQuickCaptureOpen,
    isCommandPaletteOpen,
    isSignInOpen,
    isWelcomeTipsOpen,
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
  const isPausedMidSession = !timer.isRunning && !timer.isComplete && elapsedSeconds > 0;
  const isSessionActive = timer.isRunning || isPausedMidSession;
  const endsAtLabel =
    !timer.isComplete && timer.timeRemaining > 0
      ? formatEndsAtTime(timer.timeRemaining)
      : undefined;

  // Soft-Launch Telemetry: site visits, foreground visibility, pagehide beacon flush, audio/scene events
  useEffect(() => {
    recordSiteVisit();

    let lastAmbienceTrackAt = 0;
    const onVisibilityChange = () => {
      handlePageVisibilityChange(document.visibilityState !== 'hidden');
    };
    const onPageHide = () => {
      flushActivePageTime(Date.now(), true);
    };
    const onAmbienceChanged = () => {
      const now = Date.now();
      if (now - lastAmbienceTrackAt >= 1500) {
        lastAmbienceTrackAt = now;
        trackFeatureUsage('ambience_use', 1, now);
      }
    };
    const onMusicMuted = () => trackFeatureUsage('music_toggle');
    const onSceneChanged = () => trackFeatureUsage('scene_change');

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener(AMBIENT_CHANGED_EVENT, onAmbienceChanged);
    window.addEventListener('musicMuteToggled', onMusicMuted);
    window.addEventListener('coffeeShopImageChanged', onSceneChanged);

    return () => {
      flushActivePageTime(Date.now(), true);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener(AMBIENT_CHANGED_EVENT, onAmbienceChanged);
      window.removeEventListener('musicMuteToggled', onMusicMuted);
      window.removeEventListener('coffeeShopImageChanged', onSceneChanged);
    };
  }, []);

  // Keep telemetry auth tag & Firestore daily rollup sync aligned with signed-in user
  // Also record sign_in_complete with trigger source when a guest completes Google Sign-In
  const authReadyRef = useRef<boolean>(false);
  const prevAuthUidRef = useRef<string | null>(null);
  useEffect(() => {
    setMetricsAuthContext(user?.uid ?? null);
    if (authLoading) return;
    if (!authReadyRef.current) {
      authReadyRef.current = true;
      prevAuthUidRef.current = user?.uid ?? null;
      return;
    }
    if (user?.uid && !prevAuthUidRef.current) {
      trackFeatureUsage('sign_in_complete', 1, Date.now(), signInSourceRef.current);
      signInSourceRef.current = 'other';
    }
    prevAuthUidRef.current = user?.uid ?? null;
  }, [user?.uid, authLoading]);

  // Track active foreground page / view duration
  useEffect(() => {
    const activePage: MetricPageKey = isCommandPaletteOpen
      ? 'command_palette'
      : isSignInOpen
        ? 'sign_in'
        : isProfileOpen
          ? 'profile'
          : isDrinkPickerOpen
            ? 'brew_menu'
            : isLoyaltyCardOpen
              ? 'loyalty_card'
              : isSettingsOpen
                ? 'settings'
                : isTodoPanelOpen
                  ? 'tasks'
                  : showAnalytics
                    ? 'analytics'
                    : isSessionActive
                      ? 'timer_focus'
                      : 'timer_idle';
    enterPageView(activePage);
  }, [
    isCommandPaletteOpen,
    isSignInOpen,
    isProfileOpen,
    isDrinkPickerOpen,
    isLoyaltyCardOpen,
    isSettingsOpen,
    isTodoPanelOpen,
    showAnalytics,
    isSessionActive,
  ]);

  // Track discrete timer start & modal/view open events on rising edge
  const prevTimerRunningRef = useRef<boolean>(false);
  useEffect(() => {
    if (timer.isRunning && !prevTimerRunningRef.current) {
      trackFeatureUsage('timer_start');
    }
    prevTimerRunningRef.current = timer.isRunning;
  }, [timer.isRunning]);

  const prevModalTelemetryRef = useRef({
    loyalty: false,
    palette: false,
    analytics: false,
  });
  useEffect(() => {
    const prev = prevModalTelemetryRef.current;
    if (isLoyaltyCardOpen && !prev.loyalty) trackFeatureUsage('loyalty_view');
    if (isCommandPaletteOpen && !prev.palette) trackFeatureUsage('command_palette');
    if (showAnalytics && !prev.analytics) trackFeatureUsage('analytics_view');
    prevModalTelemetryRef.current = {
      loyalty: isLoyaltyCardOpen,
      palette: isCommandPaletteOpen,
      analytics: showAnalytics,
    };
  }, [isLoyaltyCardOpen, isCommandPaletteOpen, showAnalytics]);

  // Dynamic SVG browser-tab favicon showing live progress ring
  useEffect(() => {
    updateLiveFavicon({
      isActive: isSessionActive,
      isPaused: isPausedMidSession,
      isComplete: timer.isComplete,
      sessionKind,
      progressPercent: sessionProgressPercent,
    });
  }, [isSessionActive, isPausedMidSession, timer.isComplete, sessionKind, sessionProgressPercent]);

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
        title: 'Focus (25 min)',
        subtitle: 'Classic 25-minute Pomodoro focus session',
        category: 'Timer',
        keywords: ['pomodoro', 'focus', 'work', '25', 'preset', 'timer'],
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
        id: 'preset-extended',
        title: 'Deep Focus (45 min)',
        subtitle: '45-minute deep coding & focus block',
        category: 'Timer',
        keywords: ['extended', 'deep work', 'focus', '45', 'preset', 'timer'],
        badge:
          initialTime === DEFAULT_PRESETS.EXTENDED && sessionKind === 'focus'
            ? 'Selected'
            : undefined,
        iconName: 'coffee',
        onSelect: () => {
          setShowAnalytics(false);
          handlePresetSelect(DEFAULT_PRESETS.EXTENDED, 'focus');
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

      cmds.push({
        id: 'tasks-toggle-drawer',
        title: isTodoPanelOpen ? 'Close Tasks Drawer' : 'Open Tasks Drawer',
        subtitle: 'View or manage your focus tasks',
        category: 'Tasks',
        keywords: ['todos', 'tasks', 'list', 'panel', 'sidebar'],
        shortcut: 'T',
        iconName: 'list',
        onSelect: () => {
          setShowAnalytics(false);
          setIsTodoPanelOpen((prev) => !prev);
        },
      });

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
      },
      {
        id: 'open-welcome-tips',
        title: 'Quick Tips & How to Use',
        subtitle: 'Overview of timers, drinks, ambience, PiP, shortcuts & sync',
        category: 'Navigation & Data',
        keywords: ['tips', 'help', 'guide', 'welcome', 'onboarding', 'how to', 'features'],
        iconName: 'sparkles',
        onSelect: () => setIsWelcomeTipsOpen(true),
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
            keywords: ['profile', 'account', 'user', 'sync', 'google', 'github', 'stats'],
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
            title: 'Sign Out of Account',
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
          title: 'Sign In (Google or GitHub)',
          subtitle: 'Unlock Todo List, custom timers, analytics, streaks & cloud sync',
          category: 'Account',
          keywords: [
            'login',
            'google',
            'github',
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
            openSignInModal('command_palette');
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
      cmds.push(
        {
          id: 'nav-analytics',
          title: showAnalytics ? 'Back to Timer' : 'Open Focus Analytics',
          subtitle: showAnalytics
            ? 'Return to main Pomodoro timer'
            : 'View charts, 90-day heatmap, session history & insights',
          category: 'Navigation & Data',
          keywords: ['stats', 'charts', 'heatmap', 'history', 'report', 'streak'],
          iconName: 'analytics',
          onSelect: () => {
            setAnalyticsInitialTab('sessions');
            setShowAnalytics((prev) => !prev);
          },
        },
        {
          id: 'nav-launch-metrics',
          title: 'Open Soft-Launch Metrics',
          subtitle: 'View site visits, time on views, feature adoption & Cloud Logging query',
          category: 'Navigation & Data',
          keywords: ['metrics', 'telemetry', 'visits', 'retention', 'launch', 'usage', 'adoption'],
          iconName: 'analytics',
          onSelect: () => {
            setAnalyticsInitialTab('metrics');
            setShowAnalytics(true);
          },
        }
      );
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
      ...(pipSupported
        ? [
            {
              id: 'nav-popout-pip',
              title: isPiPOpen ? 'Close Floating Mini-Timer' : 'Pop Out Floating Mini-Timer',
              subtitle: 'Float a compact timer over VS Code, Terminal, or Figma',
              category: 'Navigation & Data' as const,
              keywords: ['pip', 'picture in picture', 'float', 'mini', 'overlay', 'window', 'vscode'],
              badge: isPiPOpen ? 'Open' : undefined,
              iconName: 'monitor' as const,
              onSelect: () => {
                void handleTogglePiP();
              },
            },
          ]
        : []),
      ...(featureAccess.todoList
        ? [
            {
              id: 'tasks-park-thought',
              title: 'Park a Distraction / Quick Capture',
              subtitle: 'Drop a quick note into Tasks without leaving focus mode',
              category: 'Tasks' as const,
              keywords: ['park', 'capture', 'scratchpad', 'note', 'distraction', 'inbox', 'quick'],
              shortcut: 'Q',
              iconName: 'plus' as const,
              onSelect: () => {
                setQuickCaptureText('');
                setIsQuickCaptureOpen(true);
              },
            },
          ]
        : []),
      {
        id: 'data-copy-standup',
        title: 'Copy Daily Standup (Markdown)',
        subtitle: 'Copy completed tasks, focus time & up-next list for Slack / Linear',
        category: 'Navigation & Data',
        keywords: ['standup', 'slack', 'summary', 'markdown', 'report', 'daily', 'copy'],
        iconName: 'check',
        onSelect: () => {
          void handleCopyStandup();
        },
      },
      {
        id: 'nav-feedback',
        title: 'Send Feedback or Report Bug',
        subtitle: 'Share ideas, rough edges, or feature requests with the Caffeination team',
        category: 'Navigation & Data',
        keywords: ['feedback', 'bug', 'issue', 'suggestion', 'idea', 'contact', 'support'],
        iconName: 'sparkles',
        onSelect: () => {
          setFeedbackModalTab('feedback');
        },
      },
      {
        id: 'nav-ios-waitlist',
        title: 'Join iOS App Waitlist ($1.99)',
        subtitle: 'Get notified when Caffeination for iOS (Live Activities & Dynamic Island) launches',
        category: 'Navigation & Data',
        keywords: ['ios', 'iphone', 'app store', 'mobile', 'waitlist', 'notify', 'native'],
        iconName: 'sparkles',
        onSelect: () => {
          setFeedbackModalTab('waitlist');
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
    pipSupported,
    isPiPOpen,
    handleReset,
    handleExtendSession,
    handleFinishEarly,
    handlePresetSelect,
    handleTogglePiP,
    handleCopyStandup,
    setActiveTaskId,
    setIsDarkMode,
    signOutUser,
    syncNow,
  ]);

  const pipPortal = (
    <MiniTimerPiP
      pipWindow={pipWindow}
      timeText={formatTime(timer.timeRemaining)}
      endsAtText={endsAtLabel}
      activeTaskText={
        sessionKind === 'focus' && featureAccess.todoList && activeTask ? activeTask.text : null
      }
      drinkId={effectiveDrink.id}
      sessionKind={sessionKind}
      isRunning={timer.isRunning}
      isPaused={isPausedMidSession}
      isComplete={timer.isComplete}
      progressPercent={sessionProgressPercent}
      completedFocusInCycle={completedFocusInCycle}
      sessionsPerCycle={cycleSettings.sessionsPerCycle}
      onToggleRun={() => {
        if (timer.isRunning) timer.pause();
        else timer.start();
      }}
      onReset={handleReset}
      onExtendFiveMinutes={handleExtendSession}
      onCompleteActiveTask={activeTask ? handleCompleteActiveTask : undefined}
      onStartNextSession={() => {
        if (sessionKind === 'focus') {
          handleStartBreak(summary?.suggestedBreakSeconds ?? DEFAULT_PRESETS.SHORT_BREAK);
        } else {
          handleStartFocus();
        }
      }}
    />
  );

  const feedbackModal = (
    <FeedbackWaitlistModal
      isOpen={feedbackModalTab !== null}
      initialTab={feedbackModalTab ?? 'feedback'}
      defaultEmail={user?.email ?? ''}
      onClose={() => setFeedbackModalTab(null)}
    />
  );

  // Show analytics view if requested and signed in (keep Spotlight CommandPalette, PiP & Feedback accessible here too)
  if (showAnalytics && featureAccess.analytics) {
    return (
      <>
        <AnalyticsView
          onBack={() => setShowAnalytics(false)}
          initialTab={analyticsInitialTab}
        />
        <CommandPalette
          isOpen={isCommandPaletteOpen}
          onClose={() => setIsCommandPaletteOpen(false)}
          commands={paletteCommands}
          onQuickAddTask={handleQuickAddTask}
          onStartDuration={handleStartDuration}
        />
        {feedbackModal}
        {pipPortal}
      </>
    );
  }

  const currentSong = MUSIC_PLAYLIST[currentSongIndex];
  const activeAmbientCount = Object.values(ambientVolumes).filter((v) => v > 0.001).length;
  const showNowPlaying =
    timer.isRunning &&
    !isAudioMuted &&
    ((musicVolume > 0 && currentSong) || activeAmbientCount > 0);

  const cycleDots = Array.from(
    { length: cycleSettings.sessionsPerCycle },
    (_, i) => i < completedFocusInCycle
  );
  const activeTodoCount = todosSnapshot.filter((t) => !t.completed).length;

  return (
    <>
      {/* Coffee Shop Full Screen View - Always visible */}
      <div className="fixed inset-0 z-0">
        <CoffeeMug>
          {/* ── ACTIVE FOCUS / PAUSED MODE — Apple HIG Deference (zero layout jump on pause) ── */}
          {isSessionActive && (
            <div className="relative z-20 h-full w-full flex flex-col items-center justify-center px-4 py-16">
              {/* Top Center: Frosted Mode Bar + Active Task Pill */}
              <div
                className={`fixed top-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 max-w-[92vw] transition-opacity duration-500 ${
                  isFocusHudIdle ? 'opacity-0 pointer-events-none' : 'opacity-100'
                }`}
              >
                <ModeSelector
                  selectedTime={initialTime}
                  selectedKind={sessionKind}
                  onSelectPreset={handlePresetSelect}
                />

                {sessionKind === 'focus' && activeTask && featureAccess.todoList && (
                  <div className="flex flex-col items-center gap-1 max-w-md">
                    <div
                      className="flex items-center gap-2 max-w-full min-h-[40px] px-3.5 py-1.5 rounded-full hig-glass text-white"
                      role="status"
                      aria-label={`Focusing on ${activeTask.text}`}
                    >
                      <CircleDot
                        className={`w-3.5 h-3.5 text-amber-400 flex-shrink-0 ${
                          timer.isRunning ? 'animate-pulse' : 'opacity-60'
                        }`}
                      />
                      <span className="text-xs sm:text-sm font-medium truncate">
                        {activeTask.text}
                      </span>
                      {((activeTask.minutesAccumulated ?? 0) > 0 ||
                        (activeTask.timeEstimateMinutes ?? 0) > 0) && (
                        <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 text-[11px] font-medium tabular-nums flex-shrink-0">
                          <Hourglass className="w-3 h-3" />
                          {formatMinutes(activeTask.minutesAccumulated ?? 0)}
                          {(activeTask.timeEstimateMinutes ?? 0) > 0 &&
                            ` / ${formatMinutes(activeTask.timeEstimateMinutes!)}`}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={handleCompleteActiveTask}
                        className="p-1.5 rounded-full hover:bg-emerald-500/25 text-emerald-300 hover:text-emerald-200 transition-colors flex-shrink-0"
                        title="Mark task complete"
                        aria-label={`Mark "${activeTask.text}" complete`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTaskId(null)}
                        className="p-1.5 rounded-full hover:bg-white/15 text-white/65 hover:text-white transition-colors flex-shrink-0"
                        title="Unpin active task"
                        aria-label="Unpin active task"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                    {activeTaskNote && (
                      <span className="px-3 py-0.5 rounded-full bg-black/30 text-[11px] text-amber-200/90 truncate max-w-[85vw] sm:max-w-md">
                        Next: {activeTaskNote}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Top Right: Live-Brewing Anime Progress Cup (always visible as gentle visual anchor) */}
              {showProgressCup && (
                <div className="fixed top-[76px] right-3 sm:top-4 sm:right-4 z-20">
                  <CoffeeProgressCup
                    progressPercent={sessionProgressPercent}
                    sessionKind={sessionKind}
                    isRunning={timer.isRunning}
                    drinkId={effectiveDrink.id}
                  />
                </div>
              )}

              {/* Center Hero: Clock + Controls + Mid-Session Chips + Quiet Cycle Dots */}
              <div className="flex flex-col items-center gap-6 sm:gap-7">
                <TimerDisplay
                  timeRemaining={timer.timeRemaining}
                  isComplete={timer.isComplete}
                  overlay={true}
                  endsAtLabel={endsAtLabel}
                  isPaused={isPausedMidSession}
                />

                <div
                  className={`flex flex-col items-center gap-3 transition-opacity duration-500 ${
                    isFocusHudIdle ? 'opacity-20 hover:opacity-100' : 'opacity-100'
                  }`}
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

                  {/* Subtle Mid-Session Quick Actions (+5 min / Finish & log) */}
                  <div
                    className={`flex items-center gap-2 transition-opacity duration-500 ${
                      isFocusHudIdle ? 'opacity-0 pointer-events-none' : 'opacity-100'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={handleExtendSession}
                      className="flex items-center gap-1 min-h-[36px] px-3.5 py-1 rounded-full hig-glass-interactive text-white/85 hover:text-white text-xs font-medium"
                      title="Add 5 minutes (+)"
                      aria-label="Add 5 minutes to timer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>5 min</span>
                    </button>
                    {canFinishEarly && (
                      <button
                        type="button"
                        onClick={handleFinishEarly}
                        className="flex items-center gap-1 min-h-[36px] px-3.5 py-1 rounded-full bg-emerald-600/80 hover:bg-emerald-600 text-white text-xs font-medium border border-white/15 backdrop-blur-md transition-colors"
                        title="Finish session now and log elapsed time"
                        aria-label="Finish session early and log time"
                      >
                        <Check className="w-3 h-3" />
                        <span>
                          Finish &amp; log ({Math.max(1, Math.round(elapsedSeconds / 60))}m)
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Whisper-quiet Pomodoro Cycle Dots */}
                <div
                  className={`flex items-center gap-1.5 transition-opacity duration-500 ${
                    isFocusHudIdle ? 'opacity-30' : 'opacity-80'
                  }`}
                  title={`Cycle ${completedFocusInCycle} of ${cycleSettings.sessionsPerCycle} before long break`}
                  aria-label={`Cycle ${completedFocusInCycle} of ${cycleSettings.sessionsPerCycle}`}
                >
                  {cycleDots.map((filled, idx) => (
                    <span
                      key={idx}
                      className={`w-1.5 h-1.5 rounded-full transition-colors ${
                        filled ? 'bg-amber-400' : 'bg-white/35'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* Bottom Left: Subtle Now Playing Pill */}
              {showNowPlaying && (
                <div
                  className={`fixed bottom-5 left-5 z-20 flex items-center gap-2 min-h-[44px] px-4 rounded-full hig-glass text-white/90 text-xs max-w-[60vw] sm:max-w-xs transition-opacity duration-500 ${
                    isFocusHudIdle ? 'opacity-0 pointer-events-none' : 'opacity-100'
                  }`}
                >
                  <Music className="w-3.5 h-3.5 text-amber-300 flex-shrink-0" />
                  <span className="truncate font-medium">
                    {musicVolume > 0 && currentSong
                      ? currentSong.title || currentSong.filename
                      : 'Café Ambience'}
                  </span>
                  {musicVolume > 0 && activeAmbientCount > 0 && (
                    <span className="text-white/60 flex-shrink-0">
                      +{activeAmbientCount}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── IDLE MODE — Serene, scroll-free single-screen café workspace ── */}
          {!isSessionActive && (
            <div className="relative z-20 h-full w-full flex flex-col">
              {/* Quiet Unified Top Bar (44pt HIG targets) */}
              <header className="fixed top-0 inset-x-0 z-30 flex items-center justify-between gap-3 px-4 sm:px-6 py-4 pointer-events-none">
                {/* Left: Minimal Wordmark + Inline Streak/Goal (signed-in) */}
                <div className="flex items-center gap-3 pointer-events-auto min-w-0">
                  <span
                    className="text-base sm:text-lg font-semibold tracking-tight text-white/95 truncate select-none"
                    style={{ textShadow: '0 2px 12px rgba(0, 0, 0, 0.45)' }}
                    title={profile?.tagline || 'Caffeination — Calm Café Focus Space'}
                  >
                    Caffeination
                  </span>
                  {featureAccess.streaks && featureAccess.dailyGoals && (
                    <div className="hidden md:flex">
                      <DailyStatsBar />
                    </div>
                  )}
                </div>

                {/* Right: Compact 44pt Vibrancy Glass Status Chips (Brew, Stamps, Profile/Sign In) */}
                <div className="flex items-center gap-2 pointer-events-auto">
                  <button
                    type="button"
                    onClick={() => setIsDrinkPickerOpen(true)}
                    className="inline-flex items-center gap-1.5 min-h-[44px] pl-2.5 pr-3 sm:pr-3.5 rounded-full hig-glass-interactive text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-amber-400/75"
                    title={`Brewing: ${effectiveDrink.name} — Click to change drink`}
                    aria-label={`Choose drink to brew. Currently ${effectiveDrink.name}`}
                  >
                    <AnimeDrinkIcon
                      drinkId={effectiveDrink.id}
                      size={22}
                      steaming={false}
                      sparkles={false}
                    />
                    <span className="hidden sm:inline max-w-[120px] truncate">
                      {effectiveDrink.name}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsLoyaltyCardOpen(true)}
                    className="relative inline-flex items-center gap-1.5 min-h-[44px] pl-2.5 pr-3.5 rounded-full hig-glass-interactive text-amber-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-amber-400/75"
                    title={`Loyalty Card #${loyaltyState.completedCards + 1}: ${getCurrentCardStamps(loyaltyState)}/${STAMPS_PER_CARD} stamps${todayTray.length > 0 ? ` · ${todayTray.length} on Today's Tray` : ''}`}
                    aria-label={`Open Loyalty Punch Card (${getCurrentCardStamps(loyaltyState)} of ${STAMPS_PER_CARD} stamps)`}
                  >
                    <AnimeStampIcon filled={true} size={17} />
                    <span className="tabular-nums">
                      {getCurrentCardStamps(loyaltyState)}/{STAMPS_PER_CARD}
                    </span>
                    {todayTray.length > 0 && (
                      <span
                        className="w-1.5 h-1.5 rounded-full bg-amber-400"
                        aria-hidden="true"
                      />
                    )}
                  </button>

                  {user ? (
                    <AccountMenu inline={true} onOpenProfile={() => setIsProfileOpen(true)} />
                  ) : (
                    !authLoading &&
                    isCloudConfigured && (
                      <button
                        type="button"
                        onClick={() => openSignInModal('header_button')}
                        className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-full hig-glass-interactive text-white/90 hover:text-white text-xs font-medium focus:outline-none focus:ring-2 focus:ring-amber-400/75"
                        aria-label="Open sign in dialog"
                      >
                        <LogIn className="w-3.5 h-3.5 text-amber-300" />
                        <span>Sign in</span>
                      </button>
                    )
                  )}
                </div>
              </header>

              {/* Centered Single-Screen Workspace */}
              <main className="flex-1 flex flex-col items-center justify-center px-4 pt-16 pb-20 gap-6 sm:gap-7">
                {/* Frosted Segmented Mode & Preset Bar */}
                <TimerPresets
                  selectedTime={initialTime}
                  selectedKind={sessionKind}
                  onSelectPreset={handlePresetSelect}
                  onSetCustomTime={handleCustomTimeSet}
                  customTime={customTime}
                  customTimeLocked={!featureAccess.customTime}
                  onRequestSignIn={() => openSignInModal('custom_time')}
                />

                {/* Hero Clock + Quiet Ends-At Time */}
                <TimerDisplay
                  timeRemaining={timer.timeRemaining}
                  isComplete={timer.isComplete}
                  overlay={true}
                  endsAtLabel={endsAtLabel}
                />

                {/* Primary Controls */}
                <div className="flex flex-col items-center gap-3">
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

                {/* Single-Line Focus Task Pill (44pt HIG hit target) */}
                {featureAccess.todoList ? (
                  activeTask ? (
                    <div className="flex flex-col items-center gap-1.5 max-w-[90vw] sm:max-w-md">
                      <div className="inline-flex items-center gap-2 max-w-full min-h-[44px] pl-4 pr-2 rounded-full hig-glass text-white">
                        <CircleDot className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" />
                        <button
                          type="button"
                          onClick={() => setIsTodoPanelOpen(true)}
                          className="min-h-[40px] text-xs sm:text-sm font-medium truncate hover:text-amber-200 transition-colors text-left"
                          title="Open tasks drawer (T)"
                        >
                          {activeTask.text}
                        </button>
                        <button
                          type="button"
                          onClick={handleCompleteActiveTask}
                          className="p-2 rounded-full hover:bg-emerald-500/25 text-emerald-300 hover:text-emerald-200 transition-colors flex-shrink-0"
                          title="Mark task complete"
                          aria-label={`Mark "${activeTask.text}" complete`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTaskId(null)}
                          className="p-2 rounded-full hover:bg-white/15 text-white/60 hover:text-white transition-colors flex-shrink-0"
                          title="Unpin active task"
                          aria-label="Unpin active task"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {activeTaskNote && (
                        <span className="px-3 py-0.5 rounded-full bg-black/30 text-[11px] text-amber-200/90 truncate max-w-full">
                          Next: {activeTaskNote}
                        </span>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsTodoPanelOpen(true)}
                      className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full hig-glass-interactive text-white/85 hover:text-white text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-400/75"
                      aria-label="Open focus tasks drawer"
                      title="Manage tasks (T) · Park distraction (Q)"
                    >
                      <ListTodo className="w-4 h-4 text-amber-300/90" />
                      <span>What are you focusing on?</span>
                      {activeTodoCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-white/15 text-[11px] font-semibold text-white/90 tabular-nums">
                          {activeTodoCount}
                        </span>
                      )}
                    </button>
                  )
                ) : (
                  isCloudConfigured && (
                    <button
                      type="button"
                      onClick={() => openSignInModal('todo_list')}
                      className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full bg-black/25 hover:bg-black/40 backdrop-blur-md border border-white/10 text-white/45 hover:text-white/75 text-xs font-medium transition-all focus:outline-none focus:ring-2 focus:ring-amber-400/60"
                      aria-label="Sign in to unlock Todo List and task tracking"
                      title="Sign in to organize focus tasks"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Focus tasks · Sign in</span>
                    </button>
                  )
                )}

                {/* Whisper-quiet Pomodoro Cycle Dots */}
                <div
                  className="flex items-center gap-1.5 opacity-75"
                  title={`Cycle ${completedFocusInCycle} of ${cycleSettings.sessionsPerCycle} focus sessions before long break`}
                  aria-label={`Cycle ${completedFocusInCycle} of ${cycleSettings.sessionsPerCycle}`}
                >
                  {cycleDots.map((filled, idx) => (
                    <span
                      key={idx}
                      className={`w-1.5 h-1.5 rounded-full transition-colors ${
                        filled ? 'bg-amber-400' : 'bg-white/35'
                      }`}
                    />
                  ))}
                </div>
              </main>
            </div>
          )}
        </CoffeeMug>

        {/* Slide-Over Focus Tasks Drawer — accessible in both idle and running modes for signed-in users */}
        {featureAccess.todoList && (
          <TodoListPanel
            isTimerRunning={isSessionActive}
            sessionId={timer.sessionId}
            isTimerActive={timer.isRunning}
            activeTaskId={activeTaskId}
            onStartTask={handleStartTask}
            onClearActiveTask={() => setActiveTaskId(null)}
            isOpen={isTodoPanelOpen}
            onOpenChange={setIsTodoPanelOpen}
            showFloatingToggle={isSessionActive}
            dimmed={isFocusHudIdle}
          />
        )}

        {/* Single Unified Minimal Floating Utility Dock (Bottom-Right, 44pt HIG hit targets) */}
        <div
          className={`fixed bottom-5 right-5 z-30 flex items-center gap-1 p-1 rounded-full hig-glass transition-opacity duration-500 ${
            isFocusHudIdle ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
          role="toolbar"
          aria-label="Workspace tools"
        >
          {(isSessionActive || isPiPOpen) && pipSupported && (
            <button
              type="button"
              onClick={() => void handleTogglePiP()}
              className={`flex items-center justify-center w-11 h-11 rounded-full active:scale-95 transition-all focus:outline-none focus:ring-2 focus:ring-amber-400/75 ${
                isPiPOpen
                  ? 'text-amber-300 bg-white/15'
                  : 'text-white/85 hover:text-white hover:bg-white/10'
              }`}
              aria-label={isPiPOpen ? 'Close floating mini-timer' : 'Pop out floating mini-timer'}
              title={isPiPOpen ? 'Close floating mini-timer' : 'Pop out mini-timer over IDE'}
            >
              <PictureInPicture2 className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsCommandPaletteOpen(true)}
            className="flex items-center justify-center gap-1.5 min-w-[44px] min-h-[44px] px-3 rounded-full text-white/85 hover:text-white hover:bg-white/10 active:scale-95 transition-all focus:outline-none focus:ring-2 focus:ring-amber-400/75"
            aria-label="Open command search"
            title="Command search (⌘K / Ctrl+K)"
          >
            <Search className="w-4 h-4" />
            <kbd className="hidden sm:inline text-[10px] font-mono text-white/60">⌘K</kbd>
          </button>

          {featureAccess.analytics && (
            <button
              type="button"
              onClick={() => {
                setAnalyticsInitialTab('sessions');
                setShowAnalytics(true);
              }}
              className="flex items-center justify-center w-11 h-11 rounded-full text-white/85 hover:text-white hover:bg-white/10 active:scale-95 transition-all focus:outline-none focus:ring-2 focus:ring-amber-400/75"
              aria-label="View Analytics"
              title="Focus Analytics"
            >
              <BarChart3 className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsSettingsOpen(true)}
            className="flex items-center justify-center w-11 h-11 rounded-full text-white/85 hover:text-white hover:bg-white/10 active:scale-95 transition-all focus:outline-none focus:ring-2 focus:ring-amber-400/75"
            aria-label="Open settings"
            title="Settings (S)"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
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
          openSignInModal('settings');
        }}
        onOpenFeedback={(tab) => {
          setIsSettingsOpen(false);
          setFeedbackModalTab(tab);
        }}
      />

      {/* First-Time Visitor Quick Tips Modal */}
      <WelcomeTipsModal
        isOpen={isWelcomeTipsOpen}
        onClose={() => setIsWelcomeTipsOpen(false)}
        onOpenSignIn={isCloudConfigured ? () => openSignInModal('other') : undefined}
        isSignedIn={Boolean(user)}
      />

      {/* Sign In Modal */}
      <SignInModal
        isOpen={isSignInOpen}
        onClose={() => setIsSignInOpen(false)}
        onOpenWaitlist={() => setFeedbackModalTab('waitlist')}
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
        onSelectDrink={(drinkId) => {
          setSelectedBrewDrinkId(drinkId);
          trackFeatureUsage('drink_pick');
        }}
        isSignedIn={Boolean(user)}
        completedCards={loyaltyState.completedCards}
        onRequestSignIn={isCloudConfigured ? () => openSignInModal('drink_unlock') : undefined}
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
        onStartDuration={handleStartDuration}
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
        activeTask={activeTask ? { id: activeTask.id, text: activeTask.text } : null}
        suggestedBreakSeconds={summary?.suggestedBreakSeconds}
        suggestedBreakIsLong={summary?.suggestedBreakIsLong}
        onClose={() => setSummary(null)}
        onStartBreak={handleStartBreak}
        onStartFocus={handleStartFocus}
        onOpenSignIn={() => openSignInModal('session_summary')}
        onOpenLoyaltyCard={() => {
          setSummary(null);
          setIsLoyaltyCardOpen(true);
        }}
        onOpenFeedback={(tab) => setFeedbackModalTab(tab)}
      />

      {/* Soft-Launch Feedback & Native iOS Waitlist Modal */}
      {feedbackModal}

      {/* 1-Keystroke "Park a Distraction" Quick Capture Pill (Q) */}
      {isQuickCaptureOpen && featureAccess.todoList && (
        <>
          <div
            className="fixed inset-0 z-[75] bg-black/35 backdrop-blur-xs animate-in fade-in duration-100"
            onClick={() => setIsQuickCaptureOpen(false)}
            aria-hidden="true"
          />
          <div className="fixed inset-x-0 top-[20vh] z-[80] flex justify-center px-4 pointer-events-none">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (quickCaptureText.trim()) {
                  trackFeatureUsage('quick_capture');
                  handleQuickAddTask(quickCaptureText);
                  setQuickCaptureText('');
                  setIsQuickCaptureOpen(false);
                }
              }}
              className="pointer-events-auto w-full max-w-md rounded-2xl bg-[#1c1c1e]/95 backdrop-blur-2xl border border-white/15 shadow-2xl p-2 flex items-center gap-2 animate-in fade-in zoom-in-95 duration-150"
              role="dialog"
              aria-modal="true"
              aria-label="Park a distraction in Tasks"
            >
              <ListTodo className="w-4 h-4 text-amber-400 ml-2.5 flex-shrink-0" />
              <input
                ref={quickCaptureInputRef}
                type="text"
                value={quickCaptureText}
                onChange={(e) => setQuickCaptureText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    setIsQuickCaptureOpen(false);
                  }
                }}
                maxLength={200}
                placeholder="Park a thought (e.g. Ping Alex about deploy 15m #slack)..."
                className="flex-1 min-w-0 bg-transparent text-sm text-white placeholder-white/45 py-2 focus:outline-none"
                aria-label="Quick capture task"
              />
              <button
                type="submit"
                disabled={!quickCaptureText.trim()}
                className="min-h-[38px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-gray-950 text-xs font-semibold transition-colors flex-shrink-0"
              >
                Park
              </button>
            </form>
          </div>
        </>
      )}

      {/* Subtle Apple HIG Status Toast Pill */}
      {toastMessage && (
        <div
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[90] px-4 py-2 rounded-full hig-glass text-white text-xs font-medium flex items-center gap-2 animate-in fade-in slide-in-from-bottom-2 duration-150 pointer-events-none"
          role="status"
          aria-live="polite"
        >
          <Check className="w-3.5 h-3.5 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Apple HIG Destructive Action Alert — confirms resetting an active brew (>=60s) */}
      {resetConfirm && (
        <>
          <div
            className="fixed inset-0 z-[80] bg-black/50 backdrop-blur-sm animate-in fade-in duration-150"
            onClick={() => setResetConfirm(null)}
            aria-hidden="true"
          />
          <div className="fixed inset-0 z-[85] flex items-center justify-center p-4 pointer-events-none">
            <div
              className="pointer-events-auto w-full max-w-[300px] rounded-2xl bg-white/95 dark:bg-[#1c1c1e]/95 backdrop-blur-2xl border border-black/5 dark:border-white/10 shadow-2xl overflow-hidden text-center animate-in fade-in zoom-in-95 duration-150"
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="reset-alert-title"
              aria-describedby="reset-alert-desc"
            >
              <div className="px-5 pt-5 pb-4 flex flex-col items-center">
                <div className="w-12 h-12 rounded-2xl bg-amber-100/80 dark:bg-amber-950/50 flex items-center justify-center mb-3">
                  <AnimeDrinkIcon
                    drinkId={resetConfirm.drinkId}
                    size={42}
                    spilled={true}
                    steaming={false}
                    sparkles={false}
                  />
                </div>
                <h3
                  id="reset-alert-title"
                  className="text-[17px] font-semibold text-gray-900 dark:text-white leading-snug"
                >
                  Reset Focus Session?
                </h3>
                <p
                  id="reset-alert-desc"
                  className="text-[13px] text-gray-600 dark:text-gray-300 mt-1.5 leading-relaxed"
                >
                  Resetting now will spill your {getBrewDrinkById(resetConfirm.drinkId).name} and
                  clear {Math.max(1, Math.round(resetConfirm.elapsedSeconds / 60))} min of focus.
                </p>
              </div>
              <div className="grid grid-cols-2 border-t border-gray-200/80 dark:border-white/10 divide-x divide-gray-200/80 dark:divide-white/10">
                <button
                  type="button"
                  onClick={() => setResetConfirm(null)}
                  className="min-h-[44px] px-3 text-[15px] font-semibold text-blue-600 dark:text-blue-400 hover:bg-gray-100/80 dark:hover:bg-white/5 transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-blue-500"
                >
                  Keep Brewing
                </button>
                <button
                  type="button"
                  onClick={() => executeReset(resetConfirm)}
                  className="min-h-[44px] px-3 text-[15px] font-medium text-red-600 dark:text-red-400 hover:bg-red-50/80 dark:hover:bg-red-950/30 transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-red-500"
                >
                  Reset &amp; Spill
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Branded Document Picture-in-Picture Floating Mini-Timer */}
      {pipPortal}
    </>
  );
};

