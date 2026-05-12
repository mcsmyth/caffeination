import { loadTodos } from './todoUtils';

const DAILY_GOAL_KEY = 'pomodoro_daily_goal_minutes';
const DEFAULT_DAILY_GOAL_MINUTES = 120;
export const GOAL_UPDATED_EVENT = 'dailyGoalUpdated';

export const getDailyGoalMinutes = (): number => {
  try {
    const v = localStorage.getItem(DAILY_GOAL_KEY);
    if (v) {
      const n = parseInt(v, 10);
      if (!isNaN(n) && n > 0) return n;
    }
  } catch {}
  return DEFAULT_DAILY_GOAL_MINUTES;
};

export const setDailyGoalMinutes = (minutes: number): void => {
  try {
    localStorage.setItem(DAILY_GOAL_KEY, String(minutes));
    window.dispatchEvent(new CustomEvent(GOAL_UPDATED_EVENT, { detail: { minutes } }));
  } catch (error) {
    console.error('Error saving daily goal:', error);
  }
};

const isToday = (timestamp: number): boolean => {
  const now = new Date();
  const d = new Date(timestamp);
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
};

export const getTodayFocusSeconds = (): number => {
  const todos = loadTodos();
  return todos.reduce((total, todo) => {
    if (
      todo.completed &&
      todo.timeSpent &&
      todo.timeSpent > 0 &&
      todo.completedAt &&
      isToday(todo.completedAt)
    ) {
      return total + todo.timeSpent;
    }
    return total;
  }, 0);
};
