import React, { useEffect, useState } from 'react';
import { Flame, Target } from 'lucide-react';
import { getStreakData, StreakData } from '../../utils/streakUtils';
import { getDailyGoalMinutes, getTodayFocusSeconds, GOAL_UPDATED_EVENT } from '../../utils/goalsUtils';
import { SESSIONS_UPDATED_EVENT } from '../../db/store';

const formatMinutesFromSeconds = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
};

export const DailyStatsBar: React.FC = () => {
  const [streak, setStreak] = useState<StreakData>(() => getStreakData());
  const [todaySeconds, setTodaySeconds] = useState<number>(() => getTodayFocusSeconds());
  const [goalMinutes, setGoalMinutes] = useState<number>(() => getDailyGoalMinutes());

  useEffect(() => {
    const refresh = () => {
      setStreak(getStreakData());
      setTodaySeconds(getTodayFocusSeconds());
    };
    const refreshGoal = () => setGoalMinutes(getDailyGoalMinutes());

    window.addEventListener('todosUpdated', refresh);
    window.addEventListener(SESSIONS_UPDATED_EVENT, refresh);
    window.addEventListener(GOAL_UPDATED_EVENT, refreshGoal);
    return () => {
      window.removeEventListener('todosUpdated', refresh);
      window.removeEventListener(SESSIONS_UPDATED_EVENT, refresh);
      window.removeEventListener(GOAL_UPDATED_EVENT, refreshGoal);
    };
  }, []);

  const goalSeconds = goalMinutes * 60;
  const goalPct = Math.min(100, Math.round((todaySeconds / goalSeconds) * 100));
  const goalReached = todaySeconds >= goalSeconds;

  return (
    <div className="inline-flex items-center gap-2.5 h-9 px-3 rounded-full bg-black/35 backdrop-blur-md border border-white/15 text-white/90 shadow-md">
      <div
        className="flex items-center gap-1.5"
        title={`Current streak: ${streak.current} day${streak.current === 1 ? '' : 's'} (Longest: ${streak.longest})`}
      >
        <Flame
          className={`w-3.5 h-3.5 ${streak.current > 0 ? 'text-amber-400' : 'text-white/40'}`}
        />
        <span className="text-xs font-medium tabular-nums">
          {streak.current}d
        </span>
      </div>

      <span className="w-px h-3.5 bg-white/15" aria-hidden="true" />

      <div
        className="flex items-center gap-2"
        title={`Daily goal: ${formatMinutesFromSeconds(todaySeconds)} of ${goalMinutes}m (${goalPct}%)`}
      >
        <Target
          className={`w-3.5 h-3.5 ${goalReached ? 'text-emerald-400' : 'text-white/70'}`}
        />
        <div className="w-12 sm:w-16 h-1.5 bg-white/20 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              goalReached ? 'bg-emerald-400' : 'bg-amber-400'
            }`}
            style={{ width: `${goalPct}%` }}
          />
        </div>
        <span className="text-xs font-medium text-white/85 tabular-nums">{goalPct}%</span>
      </div>
    </div>
  );
};
