import React, { useEffect, useMemo, useState } from 'react';
import { X, Coffee, Flame, Target, CheckCircle2, Play, Lock, BarChart3, Sparkles, Gift } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { BrewDrinkId, DEFAULT_BREW_DRINK_ID, getBrewDrinkById } from '../../config/brewDrinks';
import { getFeatureAccess } from '../../utils/featureAccess';
import {
  BrewRewardResult,
  getCurrentCardStamps,
  STAMPS_PER_CARD,
} from '../../utils/loyaltyUtils';
import { loadTodos } from '../../utils/todoUtils';
import { getStreakData } from '../../utils/streakUtils';
import { getDailyGoalMinutes, getTodayFocusSeconds } from '../../utils/goalsUtils';
import { secondsToMinutes, SessionKind } from '../../utils/timerUtils';
import { getTaskNote, setTaskNote } from '../../utils/taskTextUtils';
import { AnimeDrinkIcon, AnimeStampIcon } from './AnimeDrinkIcon';
import { FeedbackModalTab } from './FeedbackWaitlistModal';

interface SessionSummaryModalProps {
  isOpen: boolean;
  sessionDurationSeconds: number;
  sessionId: number;
  sessionKind?: SessionKind;
  drinkId?: BrewDrinkId;
  brewReward?: BrewRewardResult | null;
  activeTask?: { id: string; text: string } | null;
  suggestedBreakSeconds?: number;
  suggestedBreakIsLong?: boolean;
  onClose: () => void;
  onStartBreak: (breakSeconds: number) => void;
  onStartFocus?: () => void;
  onOpenSignIn?: () => void;
  onOpenLoyaltyCard?: () => void;
  onOpenFeedback?: (tab: FeedbackModalTab) => void;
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
  drinkId = DEFAULT_BREW_DRINK_ID,
  brewReward,
  activeTask = null,
  suggestedBreakSeconds,
  suggestedBreakIsLong = false,
  onClose,
  onStartBreak,
  onStartFocus,
  onOpenSignIn,
  onOpenLoyaltyCard,
  onOpenFeedback,
}) => {
  const { user, isConfigured: isCloudConfigured, signInWithGoogle } = useAuth();
  const access = getFeatureAccess(Boolean(user));
  const showProgressMetrics = access.streaks && access.dailyGoals;

  const [snapshot, setSnapshot] = useState(() => ({
    streak: getStreakData(),
    todayFocus: getTodayFocusSeconds(),
    goalMinutes: getDailyGoalMinutes(),
  }));
  const [nextStepNote, setNextStepNote] = useState<string>('');

  useEffect(() => {
    if (isOpen && activeTask?.id) {
      setNextStepNote(getTaskNote(activeTask.id));
    } else if (!isOpen) {
      setNextStepNote('');
    }
  }, [isOpen, activeTask?.id]);

  const handleNoteChange = (value: string) => {
    setNextStepNote(value);
    if (activeTask?.id) {
      setTaskNote(activeTask.id, value);
    }
  };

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
  const drink = getBrewDrinkById(drinkId);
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

  const cardStampsAfter = brewReward ? getCurrentCardStamps(brewReward.state) : 0;

  return (
    <>
      <div
        className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm animate-in fade-in duration-200"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="fixed inset-0 z-[70] flex items-center justify-center px-4 pointer-events-none">
        <div className="pointer-events-auto w-full max-w-md max-h-[90vh] overflow-y-auto bg-white dark:bg-gray-900 rounded-2xl shadow-2xl animate-in fade-in zoom-in-95 duration-200">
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

            <div className="flex items-center gap-3.5 pr-6">
              {!isBreak ? (
                <div className="w-16 h-16 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center flex-shrink-0 shadow-inner">
                  <AnimeDrinkIcon drinkId={drink.id} size={58} steaming={true} sparkles={true} />
                </div>
              ) : (
                <div className="w-12 h-12 rounded-2xl bg-white/20 backdrop-blur-sm flex items-center justify-center flex-shrink-0">
                  <Coffee className="w-6 h-6" />
                </div>
              )}
              <div>
                <div className="text-xl font-bold leading-tight">
                  {isBreak ? 'Break Complete!' : `${drink.name} Brewed!`}
                </div>
                <p className="text-white/90 text-sm mt-1">
                  {isBreak
                    ? `You rested for ${formatDuration(sessionDurationSeconds)}. Ready to jump back in?`
                    : `Freshly brewed after ${formatDuration(sessionDurationSeconds)} of focus.`}
                </p>
              </div>
            </div>
          </div>

          <div className="px-6 py-5 space-y-4">
            {/* Loyalty Punch Card Stamp Reward */}
            {!isBreak && brewReward && brewReward.stampsAwarded > 0 && (
              <div className="rounded-xl bg-[#fffaf0] dark:bg-amber-950/25 border border-amber-300/80 dark:border-amber-800/60 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-amber-900 dark:text-amber-300 text-xs font-bold">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span>
                      +{brewReward.stampsAwarded} Loyalty Stamp
                      {brewReward.stampsAwarded === 1 ? '' : 's'} Punched!
                    </span>
                  </div>
                  {onOpenLoyaltyCard && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenLoyaltyCard();
                      }}
                      className="text-[11px] font-semibold text-amber-700 dark:text-amber-400 hover:underline"
                    >
                      View Card ({brewReward.completedCardNow ? STAMPS_PER_CARD : cardStampsAfter}/
                      {STAMPS_PER_CARD})
                    </button>
                  )}
                </div>

                {/* Mini 10-stamp visual strip */}
                <div className="flex items-center justify-between gap-1">
                  {Array.from({ length: STAMPS_PER_CARD }, (_, idx) => {
                    const filledCount = brewReward.completedCardNow
                      ? STAMPS_PER_CARD
                      : cardStampsAfter;
                    return (
                      <AnimeStampIcon
                        key={idx}
                        filled={idx < filledCount}
                        isRewardSlot={idx === STAMPS_PER_CARD - 1}
                        size={26}
                        className="text-amber-700 dark:text-amber-500"
                      />
                    );
                  })}
                </div>

                {brewReward.newlyCompletedOrders.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {brewReward.newlyCompletedOrders.map((order) => (
                      <span
                        key={order.id}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {order.title} (+{order.bonusStamps})
                      </span>
                    ))}
                  </div>
                )}

                {brewReward.completedCardNow && (
                  <div className="flex items-center gap-2 rounded-lg bg-amber-500/15 dark:bg-amber-500/20 px-2.5 py-2 text-xs font-bold text-amber-900 dark:text-amber-200">
                    <Gift className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0" />
                    <span>
                      {brewReward.unlockedDrinks.length > 0
                        ? `Stamp Card Complete! Unlocked ${brewReward.unlockedDrinks
                            .map((d) => d.name)
                            .join(', ')}!`
                        : 'Stamp Card Complete! Master Brewer Gold Star earned!'}
                    </span>
                  </div>
                )}
              </div>
            )}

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
                    Sign in with Google to save this session to your private profile, unlock Kyoto
                    Matcha Latte, and sync your Loyalty Card across devices.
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

            {/* Optional "Where did you leave off?" context recovery note */}
            {!isBreak && activeTask && (
              <div className="rounded-xl bg-gray-50 dark:bg-gray-800/70 border border-gray-200/80 dark:border-gray-700 p-3 space-y-1.5">
                <label
                  htmlFor="session-next-step-note"
                  className="block text-xs font-semibold text-gray-700 dark:text-gray-300"
                >
                  Next step note for &ldquo;{activeTask.text}&rdquo;
                </label>
                <input
                  id="session-next-step-note"
                  type="text"
                  value={nextStepNote}
                  onChange={(e) => handleNoteChange(e.target.value)}
                  maxLength={160}
                  placeholder="Where did you leave off? (e.g. Check retry backoff)"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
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

            {onOpenFeedback && (
              <div className="pt-2 border-t border-gray-100 dark:border-gray-800 flex items-center justify-center gap-3 text-[11px] text-gray-500 dark:text-gray-400">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFeedback('feedback');
                  }}
                  className="hover:text-amber-600 dark:hover:text-amber-400 transition-colors"
                >
                  Share feedback
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFeedback('waitlist');
                  }}
                  className="hover:text-amber-600 dark:hover:text-amber-400 transition-colors"
                >
                  Join iOS app waitlist
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
};
