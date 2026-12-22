import { loadTodos } from './todoUtils';
import { getUnifiedFocusEntries, toLocalDateKey } from './focusStatsUtils';
import { getCachedSessions } from '../db/store';
import type { FocusSession } from '../db/db';

export interface TaskAnalytics {
  taskName: string;
  totalTimeSpent: number; // in seconds
  estimatedTimeSeconds: number; // planned time in seconds (0 if unestimated)
  completionCount: number;
  lastCompleted?: number;
}

export interface DayAnalytics {
  date: string; // YYYY-MM-DD format (local time)
  totalTimeSpent: number; // in seconds
  taskCount: number;
  sessionCount: number;
}

export interface WeekAnalytics {
  weekStart: string; // YYYY-MM-DD format (Monday)
  weekEnd: string; // YYYY-MM-DD format (Sunday)
  totalTimeSpent: number; // in seconds
  taskCount: number;
  sessionCount: number;
}

export interface MonthAnalytics {
  month: string; // YYYY-MM format
  monthName: string; // e.g., "January 2024"
  totalTimeSpent: number; // in seconds
  taskCount: number;
  sessionCount: number;
}

export interface DailySeriesPoint {
  date: string; // YYYY-MM-DD
  label: string; // e.g. "Mon" or "Dec 22"
  focusSeconds: number;
  sessionCount: number;
}

export interface HeatmapCell {
  date: string; // YYYY-MM-DD
  focusSeconds: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface FocusInsights {
  totalFocusSeconds: number;
  totalBreakSeconds: number;
  focusSessionCount: number;
  breakSessionCount: number;
  focusRatioPercent: number; // 0-100
  peakHour: number | null; // 0-23 or null if no sessions
  peakHourLabel: string | null; // e.g. "10 AM"
  estimatedTaskCount: number;
  averageEstimateAccuracyPercent: number | null; // actual / estimated * 100
}

export interface SessionHistoryEntry {
  session: FocusSession;
  taskTexts: string[];
}

/**
 * Get start of day timestamp
 */
const getStartOfDay = (timestamp: number): number => {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
};

/**
 * Get start of week (Monday) timestamp
 */
const getStartOfWeek = (timestamp: number): number => {
  const date = new Date(timestamp);
  const day = date.getDay();
  const diff = date.getDate() - day + (day === 0 ? -6 : 1); // Adjust when day is Sunday
  date.setDate(diff);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
};

/**
 * Get start of month timestamp
 */
const getStartOfMonth = (timestamp: number): number => {
  const date = new Date(timestamp);
  date.setDate(1);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
};

/**
 * Format date to local YYYY-MM-DD
 */
const formatDate = toLocalDateKey;

/**
 * Format date to YYYY-MM
 */
const formatMonth = (timestamp: number): string => {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
};

/**
 * Get month name string
 */
const getMonthName = (timestamp: number): string => {
  const date = new Date(timestamp);
  return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
};

/**
 * Format 0-23 hour into readable label (e.g. "9 AM", "2 PM")
 */
export const formatHourLabel = (hour: number): string => {
  const normalized = ((hour % 24) + 24) % 24;
  if (normalized === 0) return '12 AM';
  if (normalized === 12) return '12 PM';
  return normalized < 12 ? `${normalized} AM` : `${normalized - 12} PM`;
};

/**
 * Get analytics data for all tasks with tracked focus time
 */
export const getTaskAnalytics = (): TaskAnalytics[] => {
  const todos = loadTodos();
  const taskMap = new Map<string, TaskAnalytics>();

  todos.forEach((todo) => {
    const accumulatedSeconds = (todo.minutesAccumulated ?? 0) * 60;
    const completedSeconds = todo.completed && todo.timeSpent && todo.timeSpent > 0 ? todo.timeSpent : 0;
    const trackedSeconds = Math.max(accumulatedSeconds, completedSeconds);
    const estSeconds = (todo.timeEstimateMinutes ?? 0) * 60;

    if (trackedSeconds > 0) {
      // Normalize task name for grouping (case-insensitive, trimmed)
      const normalizedKey = todo.text.toLowerCase().trim();
      const existing = taskMap.get(normalizedKey);
      const completedIncrement = todo.completed ? 1 : 0;

      if (existing) {
        existing.totalTimeSpent += trackedSeconds;
        existing.estimatedTimeSeconds += estSeconds;
        existing.completionCount += completedIncrement;
        if (!existing.lastCompleted || (todo.completedAt && todo.completedAt > existing.lastCompleted)) {
          existing.lastCompleted = todo.completedAt;
        }
      } else {
        // Use the original text for display (preserve the first occurrence's casing)
        taskMap.set(normalizedKey, {
          taskName: todo.text,
          totalTimeSpent: trackedSeconds,
          estimatedTimeSeconds: estSeconds,
          completionCount: completedIncrement,
          lastCompleted: todo.completedAt,
        });
      }
    }
  });

  return Array.from(taskMap.values()).sort((a, b) => b.totalTimeSpent - a.totalTimeSpent);
};

/**
 * Get analytics data grouped by day
 */
export const getDayAnalytics = (): DayAnalytics[] => {
  const entries = getUnifiedFocusEntries();
  const dayMap = new Map<string, DayAnalytics>();

  entries.forEach((entry) => {
    const dayStart = getStartOfDay(entry.timestamp);
    const dateKey = formatDate(dayStart);

    const existing = dayMap.get(dateKey) || {
      date: dateKey,
      totalTimeSpent: 0,
      taskCount: 0,
      sessionCount: 0,
    };

    existing.totalTimeSpent += entry.durationSeconds;
    existing.taskCount += entry.taskCount;
    if (entry.source === 'session') {
      existing.sessionCount += 1;
    }
    dayMap.set(dateKey, existing);
  });

  return Array.from(dayMap.values()).sort((a, b) => b.date.localeCompare(a.date));
};

/**
 * Get analytics data grouped by week
 */
export const getWeekAnalytics = (): WeekAnalytics[] => {
  const entries = getUnifiedFocusEntries();
  const weekMap = new Map<string, WeekAnalytics>();

  entries.forEach((entry) => {
    const weekStart = getStartOfWeek(entry.timestamp);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    const weekKey = formatDate(weekStart);

    const existing = weekMap.get(weekKey) || {
      weekStart: formatDate(weekStart),
      weekEnd: formatDate(weekEnd.getTime()),
      totalTimeSpent: 0,
      taskCount: 0,
      sessionCount: 0,
    };

    existing.totalTimeSpent += entry.durationSeconds;
    existing.taskCount += entry.taskCount;
    if (entry.source === 'session') {
      existing.sessionCount += 1;
    }
    weekMap.set(weekKey, existing);
  });

  return Array.from(weekMap.values()).sort((a, b) => b.weekStart.localeCompare(a.weekStart));
};

/**
 * Get analytics data grouped by month
 */
export const getMonthAnalytics = (): MonthAnalytics[] => {
  const entries = getUnifiedFocusEntries();
  const monthMap = new Map<string, MonthAnalytics>();

  entries.forEach((entry) => {
    const monthStart = getStartOfMonth(entry.timestamp);
    const monthKey = formatMonth(monthStart);

    const existing = monthMap.get(monthKey) || {
      month: monthKey,
      monthName: getMonthName(monthStart),
      totalTimeSpent: 0,
      taskCount: 0,
      sessionCount: 0,
    };

    existing.totalTimeSpent += entry.durationSeconds;
    existing.taskCount += entry.taskCount;
    if (entry.source === 'session') {
      existing.sessionCount += 1;
    }
    monthMap.set(monthKey, existing);
  });

  return Array.from(monthMap.values()).sort((a, b) => b.month.localeCompare(a.month));
};

/**
 * Get total focus time across all completed focus sessions and legacy tasks
 */
export const getTotalFocusTime = (): number => {
  return getUnifiedFocusEntries().reduce((total, entry) => total + entry.durationSeconds, 0);
};

/**
 * Returns a contiguous series for the last N days (oldest -> newest) for bar charts
 */
export const getDailySeries = (days: number = 14): DailySeriesPoint[] => {
  const dayData = getDayAnalytics();
  const byDate = new Map(dayData.map((d) => [d.date, d]));
  const result: DailySeriesPoint[] = [];

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = formatDate(d.getTime());
    const match = byDate.get(key);
    result.push({
      date: key,
      label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      focusSeconds: match?.totalTimeSpent ?? 0,
      sessionCount: match?.sessionCount ?? 0,
    });
  }

  return result;
};

/**
 * Returns a 91-day (13-week) heatmap aligned to full weeks for streak visualization
 */
export const getHeatmapData = (dailyGoalMinutes: number = 120, days: number = 91): HeatmapCell[] => {
  const dayData = getDayAnalytics();
  const byDate = new Map(dayData.map((d) => [d.date, d.totalTimeSpent]));
  const goalSeconds = Math.max(60, dailyGoalMinutes * 60);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const cells: HeatmapCell[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = formatDate(d.getTime());
    const focusSeconds = byDate.get(key) ?? 0;

    let level: 0 | 1 | 2 | 3 | 4 = 0;
    if (focusSeconds > 0) {
      const ratio = focusSeconds / goalSeconds;
      if (ratio >= 1) level = 4;
      else if (ratio >= 0.65) level = 3;
      else if (ratio >= 0.3) level = 2;
      else level = 1;
    }

    cells.push({ date: key, focusSeconds, level });
  }

  return cells;
};

/**
 * High-level productivity insights: focus vs break ratio, peak focus hour, estimate accuracy
 */
export const getFocusInsights = (): FocusInsights => {
  const sessions = getCachedSessions();
  const unifiedEntries = getUnifiedFocusEntries();

  const totalFocusSeconds = unifiedEntries.reduce((sum, e) => sum + e.durationSeconds, 0);
  const focusSessions = sessions.filter((s) => s.completed && s.kind !== 'break' && s.durationSeconds > 0);
  const breakSessions = sessions.filter((s) => s.completed && s.kind === 'break' && s.durationSeconds > 0);

  const totalBreakSeconds = breakSessions.reduce((sum, s) => sum + s.durationSeconds, 0);
  const combined = totalFocusSeconds + totalBreakSeconds;
  const focusRatioPercent = combined > 0 ? Math.round((totalFocusSeconds / combined) * 100) : 100;

  // Compute peak focus hour across unified focus entries
  const hourBuckets = new Array<number>(24).fill(0);
  for (const entry of unifiedEntries) {
    const hour = new Date(entry.timestamp).getHours();
    hourBuckets[hour] += entry.durationSeconds;
  }

  let peakHour: number | null = null;
  let maxHourSeconds = 0;
  for (let h = 0; h < 24; h++) {
    if (hourBuckets[h] > maxHourSeconds) {
      maxHourSeconds = hourBuckets[h];
      peakHour = h;
    }
  }

  // Estimate accuracy across tasks that have both an estimate and tracked focus time
  const tasks = getTaskAnalytics().filter((t) => t.estimatedTimeSeconds > 0 && t.totalTimeSpent > 0);
  const averageEstimateAccuracyPercent =
    tasks.length > 0
      ? Math.round(
          (tasks.reduce((sum, t) => sum + t.totalTimeSpent / t.estimatedTimeSeconds, 0) /
            tasks.length) *
            100
        )
      : null;

  return {
    totalFocusSeconds,
    totalBreakSeconds,
    focusSessionCount: focusSessions.length,
    breakSessionCount: breakSessions.length,
    focusRatioPercent,
    peakHour,
    peakHourLabel: peakHour !== null ? formatHourLabel(peakHour) : null,
    estimatedTaskCount: tasks.length,
    averageEstimateAccuracyPercent,
  };
};

/**
 * Chronological session history (newest first) enriched with completed task names
 */
export const getSessionHistory = (): SessionHistoryEntry[] => {
  const sessions = getCachedSessions();
  const todosById = new Map(loadTodos().map((t) => [t.id, t.text]));

  return [...sessions]
    .sort((a, b) => (b.endedAt || b.startedAt) - (a.endedAt || a.startedAt))
    .map((session) => ({
      session,
      taskTexts: (session.taskIds ?? [])
        .map((id) => todosById.get(id))
        .filter((text): text is string => Boolean(text)),
    }));
};
