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
    <div className="flex items-center justify-center gap-3 flex-wrap">
      <div
        className="flex items-center gap-2 px-3 py-1.5 bg-white/90 dark:bg-gray-900/80 backdrop-blur-sm rounded-full shadow-lg"
        title={`Longest streak: ${streak.longest} ${streak.longest === 1 ? 'day' : 'days'}`}
      >
        <Flame className={`w-4 h-4 ${streak.current > 0 ? 'text-orange-500' : 'text-gray-400'}`} />
        <span className="text-sm font-semibold text-gray-800 dark:text-gray-200">
          {streak.current} day{streak.current === 1 ? '' : 's'}
        </span>
      </div>

      <div
        className="flex items-center gap-2 px-3 py-1.5 bg-white/90 dark:bg-gray-900/80 backdrop-blur-sm rounded-full shadow-lg min-w-[180px]"
        title={`${formatMinutesFromSeconds(todaySeconds)} of ${goalMinutes}m today`}
      >
        <Target className={`w-4 h-4 ${goalReached ? 'text-green-500' : 'text-blue-500'}`} />
        <div className="flex-1 flex items-center gap-2">
          <div className="flex-1 h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${
                goalReached ? 'bg-green-500' : 'bg-blue-500'
              }`}
              style={{ width: `${goalPct}%` }}
            />
          </div>
          <span className="text-xs font-semibold text-gray-700 dark:text-gray-300 tabular-nums">
            {goalPct}%
          </span>
        </div>
      </div>
    </div>
  );
};
