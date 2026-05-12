import React, { useState, useEffect } from 'react';
import { usePomodoroTimer } from '../../hooks/usePomodoroTimer';
import { DEFAULT_PRESETS, minutesToSeconds } from '../../utils/timerUtils';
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
import { BarChart3 } from 'lucide-react';
import { generateSessionId, logSession } from '../../db/store';
import { loadTodos, saveTodos } from '../../utils/todoUtils';

const ACTIVE_TASK_KEY = 'pomodoro_active_task_id';

const STORAGE_KEY = 'pomodoro_custom_time';

interface PomodoroTimerProps {
  isDarkMode: boolean;
  setIsDarkMode: (isDarkMode: boolean) => void;
}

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
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [showAnalytics, setShowAnalytics] = useState<boolean>(false);
  const [summary, setSummary] = useState<{ duration: number; sessionId: number } | null>(null);
  const [autoStartTick, setAutoStartTick] = useState<number>(0);
  const [activeTaskId, setActiveTaskIdState] = useState<string | null>(() => {
    try {
      return localStorage.getItem(ACTIVE_TASK_KEY);
    } catch {
      return null;
    }
  });
  const timer = usePomodoroTimer(initialTime);

  const setActiveTaskId = (id: string | null) => {
    setActiveTaskIdState(id);
    try {
      if (id) localStorage.setItem(ACTIVE_TASK_KEY, id);
      else localStorage.removeItem(ACTIVE_TASK_KEY);
    } catch {}
  };

  const handleStartTask = (taskId: string) => {
    setActiveTaskId(taskId);
    if (timer.isComplete || timer.timeRemaining === 0) {
      timer.setTime(initialTime);
    }
    timer.start();
  };

  // Track when the current session started so we can log it on completion
  const sessionStartedAtRef = React.useRef<number | null>(null);
  const loggedSessionIdRef = React.useRef<number>(-1);

  useEffect(() => {
    if (timer.sessionId > 0 && timer.sessionId !== loggedSessionIdRef.current) {
      sessionStartedAtRef.current = Date.now();
    }
  }, [timer.sessionId]);

  // Capture completed session details once when timer hits complete
  useEffect(() => {
    if (timer.isComplete && !summary) {
      setSummary({ duration: initialTime, sessionId: timer.sessionId });

      // Log the session to IndexedDB (only once per sessionId)
      if (timer.sessionId !== loggedSessionIdRef.current && sessionStartedAtRef.current) {
        const endedAt = Date.now();
        const startedAt = sessionStartedAtRef.current;
        const taskIds = loadTodos()
          .filter((t) => t.completed && t.sessionId === timer.sessionId)
          .map((t) => t.id);
        // Sessions ≤5 minutes are treated as breaks for analytics purposes
        const kind: 'focus' | 'break' = initialTime <= 5 * 60 ? 'break' : 'focus';
        void logSession({
          id: generateSessionId(),
          startedAt,
          endedAt,
          durationSeconds: initialTime,
          completed: true,
          taskIds: taskIds.length > 0 ? taskIds : undefined,
          kind,
        });
        loggedSessionIdRef.current = timer.sessionId;

        // Add focus minutes to the active task (focus sessions only)
        if (kind === 'focus' && activeTaskId) {
          const minutesToAdd = Math.round(initialTime / 60);
          const current = loadTodos();
          const updated = current.map((t) =>
            t.id === activeTaskId
              ? { ...t, minutesAccumulated: (t.minutesAccumulated ?? 0) + minutesToAdd }
              : t
          );
          saveTodos(updated);
        }
      }
    }
  }, [timer.isComplete, timer.sessionId, initialTime, summary, activeTaskId]);

  // Start the timer after a break-initiated time change has propagated
  useEffect(() => {
    if (autoStartTick > 0) {
      timer.start();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartTick]);

  const handleStartBreak = (breakSeconds: number) => {
    setSummary(null);
    setInitialTime(breakSeconds);
    timer.setTime(breakSeconds);
    setAutoStartTick((t) => t + 1);
  };

  // Reusable AudioContext to prevent memory leaks
  const audioContextRef = React.useRef<AudioContext | null>(null);

  // Initialize AudioContext once
  useEffect(() => {
    return () => {
      // Cleanup AudioContext on unmount
      if (audioContextRef.current) {
        audioContextRef.current.close();
        audioContextRef.current = null;
      }
    };
  }, []);

  // Play notification sound when timer completes
  useEffect(() => {
    if (timer.isComplete) {
      // Create AudioContext lazily on first use
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }

      const audioContext = audioContextRef.current;
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();

      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);

      oscillator.frequency.value = 800;
      oscillator.type = 'sine';

      gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5);

      oscillator.start(audioContext.currentTime);
      oscillator.stop(audioContext.currentTime + 0.5);

      // Disconnect nodes after sound completes to free memory
      setTimeout(() => {
        oscillator.disconnect();
        gainNode.disconnect();
      }, 600);
    }
  }, [timer.isComplete]);

  const handlePresetSelect = (seconds: number) => {
    setInitialTime(seconds);
    timer.setTime(seconds);
  };

  const handleCustomTimeSet = (seconds: number) => {
    setInitialTime(seconds);
    setCustomTime(seconds);
    timer.setTime(seconds);
    // Save to localStorage
    localStorage.setItem(STORAGE_KEY, seconds.toString());
  };

  // Show analytics view if requested
  if (showAnalytics) {
    return <AnalyticsView onBack={() => setShowAnalytics(false)} />;
  }

  return (
    <>
      {/* Coffee Shop Full Screen View - Always visible */}
      <div className="fixed inset-0 z-0">
        <CoffeeMug>
          {/* When timer is running - Centered layout */}
          {timer.isRunning && (
            <>
              {/* Mode Selector - Top Center */}
              <div className="absolute top-5 left-1/2 transform -translate-x-1/2 z-20">
                <ModeSelector
                  selectedTime={initialTime}
                  onSelectPreset={handlePresetSelect}
                />
              </div>

              {/* Timer Display - Centered */}
              <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 z-20">
                <TimerDisplay
                  timeRemaining={timer.timeRemaining}
                  isComplete={timer.isComplete}
                  overlay={true}
                />
              </div>

              {/* Timer Controls - Below Timer */}
              <div className="absolute top-1/2 left-1/2 transform -translate-x-1/2 z-20" style={{ marginTop: '180px' }}>
                <TimerControls
                  isRunning={timer.isRunning}
                  isComplete={timer.isComplete}
                  onStart={timer.start}
                  onPause={timer.pause}
                  onReset={timer.reset}
                  overlay={true}
                  sessionId={timer.sessionId}
                />
              </div>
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
                  <DailyStatsBar />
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
                  <div className="mb-6">
                    <TimerControls
                      isRunning={timer.isRunning}
                      isComplete={timer.isComplete}
                      onStart={timer.start}
                      onPause={timer.pause}
                      onReset={timer.reset}
                      overlay={true}
                      sessionId={timer.sessionId}
                    />
                  </div>

                  {/* Timer Presets */}
                  <div className="mb-8">
                    <TimerPresets
                      selectedTime={initialTime}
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
                    />
                  </div>

                  {/* Settings and Analytics Buttons */}
                  <div className="flex justify-center gap-4 pb-8">
                    <SettingsButton onClick={() => setIsSettingsOpen(true)} overlay={true} />
                    <button
                      onClick={() => setShowAnalytics(true)}
                      className="flex items-center gap-2 px-4 py-2 bg-white/90 hover:bg-white text-gray-900 rounded-lg transition-colors duration-200 shadow-lg backdrop-blur-sm focus:outline-none focus:ring-2 focus:ring-white/50"
                      aria-label="View Analytics"
                    >
                      <BarChart3 className="w-5 h-5" />
                      <span>Analytics</span>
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
          />
        )}

        {/* Settings Button - bottom-right corner */}
        <SettingsButton onClick={() => setIsSettingsOpen(true)} overlay={true} />
      </div>

      {/* Settings Panel */}
      <SettingsPanel
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        isDarkMode={isDarkMode}
        setIsDarkMode={setIsDarkMode}
      />

      {/* Song Change Toast */}
      <SongChangeToast />

      {/* Session Summary Modal — shown when a focus session completes */}
      <SessionSummaryModal
        isOpen={summary !== null}
        sessionDurationSeconds={summary?.duration ?? 0}
        sessionId={summary?.sessionId ?? 0}
        onClose={() => setSummary(null)}
        onStartBreak={handleStartBreak}
      />
    </>
  );
};

