import React, { useEffect, useMemo, useState } from 'react';
import { X, Coffee, Flame, Target, CheckCircle2, Play, Lock, BarChart3 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { getFeatureAccess } from '../../utils/featureAccess';
import { loadTodos } from '../../utils/todoUtils';
import { getStreakData } from '../../utils/streakUtils';
import { getDailyGoalMinutes, getTodayFocusSeconds } from '../../utils/goalsUtils';
import { secondsToMinutes, SessionKind } from '../../utils/timerUtils';

interface SessionSummaryModalProps {
  isOpen: boolean;
  sessionDurationSeconds: number;
  sessionId: number;
  sessionKind?: SessionKind;
  suggestedBreakSeconds?: number;
  suggestedBreakIsLong?: boolean;
  onClose: () => void;
  onStartBreak: (breakSeconds: number) => void;
  onStartFocus?: () => void;
  onOpenSignIn?: () => void;
}

const formatDuration = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  if (mins === 0) return `${seconds}s`;
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
};

export const SessionSummaryModal: React.FC<SessionSummaryModalProps> = ({
  isOpen,
  sessionDurationSeconds,
  sessionId,
  sessionKind = 'focus',
  suggestedBreakSeconds,
  suggestedBreakIsLong = false,
  onClose,
  onStartBreak,
  onStartFocus,
  onOpenSignIn,
}) => {
  const { user, isConfigured: isCloudConfigured, signInWithGoogle } = useAuth();
  const access = getFeatureAccess(Boolean(user));
  const showProgressMetrics = access.streaks && access.dailyGoals;

  const [snapshot, setSnapshot] = useState(() => ({
    streak: getStreakData(),
    todayFocus: getTodayFocusSeconds(),
    goalMinutes: getDailyGoalMinutes(),
  }));

  useEffect(() => {
    if (isOpen && showProgressMetrics) {
      setSnapshot({
        streak: getStreakData(),
        todayFocus: getTodayFocusSeconds(),
        goalMinutes: getDailyGoalMinutes(),
      });
    }
  }, [isOpen, sessionId, showProgressMetrics]);

  const sessionTasks = useMemo(() => {
    if (!isOpen) return [];
    return loadTodos().filter(
      (t) => t.completed && t.sessionId === sessionId && t.timeSpent && t.timeSpent > 0
    );
  }, [isOpen, sessionId]);

  if (!isOpen) return null;

  const isBreak = sessionKind === 'break';
  const sessionMinutes = secondsToMinutes(sessionDurationSeconds);
  const goalSeconds = snapshot.goalMinutes * 60;
  const goalPct = Math.min(100, Math.round((snapshot.todayFocus / goalSeconds) * 100));
  const goalReached = snapshot.todayFocus >= goalSeconds;

  const isShortSession = sessionMinutes <= 15;
  const suggestedBreak = suggestedBreakSeconds ?? (isShortSession ? 3 * 60 : 5 * 60);
  const suggestedBreakMins = Math.max(1, Math.round(suggestedBreak / 60));
  const suggestedBreakLabel = suggestedBreakIsLong
    ? `${suggestedBreakMins} min long break`
    : `${suggestedBreakMins} min break`;

  return (
    <>
      <div
        className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="fixed inset-0 z-[70] flex items-center justify-center px-4 pointer-events-none">
        <div className="pointer-events-auto w-full max-w-md bg-white dark:bg-gray-900 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
          <div
            className={`relative bg-gradient-to-br px-6 py-5 text-white ${
              isBreak ? 'from-blue-500 to-indigo-600' : 'from-amber-500 to-orange-600'
            }`}
          >
            <button
              onClick={onClose}
              className="absolute top-3 right-3 p-1.5 rounded-lg hover:bg-white/20 transition-colors"
              aria-label="Close summary"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-2xl font-bold">
              <Coffee className="w-6 h-6" />
              {isBreak ? 'Break Complete!' : 'Session Complete!'}
            </div>
            <p className="text-white/90 text-sm mt-1">
              {isBreak
                ? `You rested for ${formatDuration(sessionDurationSeconds)}. Ready to jump back in?`
                : `You focused for ${formatDuration(sessionDurationSeconds)}.`}
            </p>
          </div>

          <div className="px-6 py-5 space-y-4">
            {showProgressMetrics ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-amber-50 dark:bg-amber-950/30 rounded-lg p-3">
                    <div className="flex items-center gap-1.5 text-amber-700 dark:text-amber-300 text-xs font-medium">
                      <Flame className="w-3.5 h-3.5" />
                      Streak
                    </div>
                    <div className="text-2xl font-bold text-gray-900 dark:text-gray-100 mt-1">
                      {snapshot.streak.current} {snapshot.streak.current === 1 ? 'day' : 'days'}
                    </div>
                    {snapshot.streak.longest > snapshot.streak.current && (
                      <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                        Best: {snapshot.streak.longest}
                      </div>
                    )}
                  </div>

                  <div className="bg-blue-50 dark:bg-blue-950/30 rounded-lg p-3">
                    <div className="flex items-center gap-1.5 text-blue-700 dark:text-blue-300 text-xs font-medium">
                      <Target className="w-3.5 h-3.5" />
                      Daily Goal
                    </div>
                    <div className="text-2xl font-bold text-gray-900 dark:text-gray-100 mt-1">
                      {goalPct}%
                    </div>
                    <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                      {formatDuration(snapshot.todayFocus)} / {snapshot.goalMinutes}m
                    </div>
                  </div>
                </div>

                <div>
                  <div className="h-2 w-full bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 ${
                        goalReached ? 'bg-green-500' : 'bg-blue-500'
                      }`}
                      style={{ width: `${goalPct}%` }}
                    />
                  </div>
                  {goalReached && (
                    <p className="text-xs text-green-600 dark:text-green-400 font-medium mt-1.5">
                      🎉 Daily goal reached!
                    </p>
                  )}
                </div>
              </>
            ) : (
              isCloudConfigured && (
                <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 text-xs font-semibold">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Unlock Streaks, Daily Goals &amp; Analytics</span>
                  </div>
                  <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed">
                    Sign in with Google to save this session to your private profile, track daily
                    focus streaks, and explore 90-day analytics.
                  </p>
                  <button
                    type="button"
                    onClick={() => (onOpenSignIn ? onOpenSignIn() : void signInWithGoogle())}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white transition-colors"
                  >
                    <BarChart3 className="w-3.5 h-3.5" />
                    <span>Sign in to unlock</span>
                  </button>
                </div>
              )
            )}

            {sessionTasks.length > 0 && (
              <div>
                <div className="flex items-center gap-1.5 text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  <CheckCircle2 className="w-4 h-4 text-green-500" />
                  Completed this session ({sessionTasks.length})
                </div>
                <ul className="space-y-1 max-h-32 overflow-y-auto">
                  {sessionTasks.map((task) => (
                    <li
                      key={task.id}
                      className="text-sm text-gray-600 dark:text-gray-400 truncate pl-5"
                    >
                      • {task.text}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex gap-2 pt-1">
              {isBreak && onStartFocus ? (
                <button
                  onClick={onStartFocus}
                  className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-blue-400"
                >
                  <Play className="w-4 h-4" fill="currentColor" />
                  Start Focus Session
                </button>
              ) : (
                <button
                  onClick={() => onStartBreak(suggestedBreak)}
                  className="flex-1 px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-medium rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-amber-400"
                >
                  Take a {suggestedBreakLabel}
                </button>
              )}
              <button
                onClick={onClose}
                className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 font-medium rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-gray-400"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
