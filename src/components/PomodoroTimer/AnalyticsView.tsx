import React, { useState, useEffect, useCallback } from 'react';
import {
  getTaskAnalytics,
  getDayAnalytics,
  getWeekAnalytics,
  getMonthAnalytics,
  getTotalFocusTime,
  getDailySeries,
  getHeatmapData,
  getFocusInsights,
  getSessionHistory,
  TaskAnalytics,
  DayAnalytics,
  WeekAnalytics,
  MonthAnalytics,
  DailySeriesPoint,
  HeatmapCell,
  FocusInsights,
  SessionHistoryEntry,
} from '../../utils/analyticsUtils';
import { formatTimeSpent } from '../../utils/todoUtils';
import { toLocalDateKey } from '../../utils/focusStatsUtils';
import { getStreakData, StreakData } from '../../utils/streakUtils';
import { getDailyGoalMinutes, GOAL_UPDATED_EVENT } from '../../utils/goalsUtils';
import { deleteSession, SESSIONS_UPDATED_EVENT } from '../../db/store';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Calendar,
  Check,
  ClipboardCopy,
  Clock,
  CheckCircle2,
  Coffee,
  Download,
  Eye,
  Flame,
  History,
  Hourglass,
  Layers,
  MousePointerClick,
  Sun,
  Terminal,
  Trash2,
} from 'lucide-react';
import { resolveCoffeeShopBackgroundUrl } from './CoffeeMug';
import { downloadSessionsCsv } from '../../utils/dataPortabilityUtils';
import { copyStandupToClipboard } from '../../utils/standupUtils';
import {
  AggregatedLaunchMetrics,
  downloadLaunchMetricsJson,
  flushActivePageTime,
  getAggregatedLaunchMetrics,
  isMetricsEnabled,
  METRICS_UPDATED_EVENT,
  trackFeatureUsage,
} from '../../utils/metricsUtils';

export type AnalyticsViewTab = 'sessions' | 'task' | 'day' | 'week' | 'month' | 'metrics';

const CLOUD_LOGGING_QUERY = 'jsonPayload.logType="caffeination_metric"';

interface AnalyticsViewProps {
  onBack: () => void;
  initialTab?: AnalyticsViewTab;
}

const HEATMAP_COLORS: Record<HeatmapCell['level'], string> = {
  0: 'bg-gray-200/80 dark:bg-gray-700/70',
  1: 'bg-amber-200 dark:bg-amber-900/60',
  2: 'bg-amber-400 dark:bg-amber-700',
  3: 'bg-amber-500 dark:bg-amber-500',
  4: 'bg-emerald-500 dark:bg-emerald-500',
};

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  onBack,
  initialTab = 'sessions',
}) => {
  const [currentView, setCurrentView] = useState<AnalyticsViewTab>(initialTab);
  const [taskData, setTaskData] = useState<TaskAnalytics[]>([]);
  const [dayData, setDayData] = useState<DayAnalytics[]>([]);
  const [weekData, setWeekData] = useState<WeekAnalytics[]>([]);
  const [monthData, setMonthData] = useState<MonthAnalytics[]>([]);
  const [totalFocusTime, setTotalFocusTime] = useState<number>(0);
  const [dailySeries, setDailySeries] = useState<DailySeriesPoint[]>([]);
  const [heatmap, setHeatmap] = useState<HeatmapCell[]>([]);
  const [insights, setInsights] = useState<FocusInsights>(() => getFocusInsights());
  const [sessionHistory, setSessionHistory] = useState<SessionHistoryEntry[]>([]);
  const [streak, setStreak] = useState<StreakData>(() => getStreakData());
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState<number>(() => getDailyGoalMinutes());
  const [imagePath, setImagePath] = useState<string>(resolveCoffeeShopBackgroundUrl);
  const [standupCopied, setStandupCopied] = useState<boolean>(false);
  const [launchMetrics, setLaunchMetrics] = useState<AggregatedLaunchMetrics>(() =>
    getAggregatedLaunchMetrics(14)
  );
  const [metricsEnabled, setMetricsEnabledState] = useState<boolean>(() => isMetricsEnabled());
  const [queryCopied, setQueryCopied] = useState<boolean>(false);

  useEffect(() => {
    setCurrentView(initialTab);
  }, [initialTab]);

  const handleCopyStandup = async () => {
    const res = await copyStandupToClipboard();
    if (res.copied) {
      trackFeatureUsage('standup_copy');
      setStandupCopied(true);
      setTimeout(() => setStandupCopied(false), 2200);
    }
  };

  const handleCopyLogQuery = async () => {
    try {
      await navigator.clipboard.writeText(CLOUD_LOGGING_QUERY);
      setQueryCopied(true);
      setTimeout(() => setQueryCopied(false), 2000);
    } catch {}
  };

  const refreshData = useCallback(() => {
    const goalMins = getDailyGoalMinutes();
    setDailyGoalMinutes(goalMins);
    setTaskData(getTaskAnalytics());
    setDayData(getDayAnalytics());
    setWeekData(getWeekAnalytics());
    setMonthData(getMonthAnalytics());
    setTotalFocusTime(getTotalFocusTime());
    setDailySeries(getDailySeries(14));
    setHeatmap(getHeatmapData(goalMins, 91));
    setInsights(getFocusInsights());
    setSessionHistory(getSessionHistory());
    setStreak(getStreakData());
    setLaunchMetrics(getAggregatedLaunchMetrics(14));
    setMetricsEnabledState(isMetricsEnabled());
  }, []);

  useEffect(() => {
    refreshData();

    const handleDataUpdated = () => {
      refreshData();
    };

    window.addEventListener('todosUpdated', handleDataUpdated as EventListener);
    window.addEventListener(SESSIONS_UPDATED_EVENT, handleDataUpdated as EventListener);
    window.addEventListener(GOAL_UPDATED_EVENT, handleDataUpdated as EventListener);
    window.addEventListener(METRICS_UPDATED_EVENT, handleDataUpdated as EventListener);

    return () => {
      window.removeEventListener('todosUpdated', handleDataUpdated as EventListener);
      window.removeEventListener(SESSIONS_UPDATED_EVENT, handleDataUpdated as EventListener);
      window.removeEventListener(GOAL_UPDATED_EVENT, handleDataUpdated as EventListener);
      window.removeEventListener(METRICS_UPDATED_EVENT, handleDataUpdated as EventListener);
    };
  }, [refreshData]);

  // Flush active foreground time when switching onto Launch Metrics so numbers are up to the second
  useEffect(() => {
    if (currentView === 'metrics') {
      flushActivePageTime();
      setLaunchMetrics(getAggregatedLaunchMetrics(14));
    }
  }, [currentView]);

  // Load selected image from settings (including custom uploads)
  useEffect(() => {
    const handleSettingsChange = () => {
      setImagePath(resolveCoffeeShopBackgroundUrl());
    };

    handleSettingsChange();
    window.addEventListener('coffeeShopImageChanged', handleSettingsChange);

    return () => {
      window.removeEventListener('coffeeShopImageChanged', handleSettingsChange);
    };
  }, []);

  const formatDateDisplay = (dateString: string): string => {
    const date = new Date(`${dateString}T00:00:00`);
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
    });
  };

  const formatWeekDisplay = (weekStart: string, weekEnd: string): string => {
    const start = new Date(`${weekStart}T00:00:00`);
    const end = new Date(`${weekEnd}T00:00:00`);
    const startStr = start.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const endStr = end.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

    if (start.getMonth() === end.getMonth()) {
      return `${startStr} - ${end.getDate()}, ${end.getFullYear()}`;
    }
    return `${startStr} - ${endStr}, ${end.getFullYear()}`;
  };

  const formatTimeRange = (startedAt: number, endedAt: number): string => {
    const opts: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };
    const startStr = new Date(startedAt).toLocaleTimeString('en-US', opts);
    const endStr = new Date(endedAt).toLocaleTimeString('en-US', opts);
    return `${startStr} – ${endStr}`;
  };

  const handleDeleteSession = (id: string) => {
    void deleteSession(id);
  };

  // Compute chart scaling
  const goalSeconds = dailyGoalMinutes * 60;
  const maxBarSeconds = Math.max(
    goalSeconds,
    ...dailySeries.map((d) => d.focusSeconds),
    60
  );
  const goalLineBottomPct = Math.min(100, Math.round((goalSeconds / maxBarSeconds) * 100));

  // Chunk 91 heatmap cells into 13 columns (weeks) of 7 rows
  const heatmapWeeks: HeatmapCell[][] = [];
  for (let i = 0; i < heatmap.length; i += 7) {
    heatmapWeeks.push(heatmap.slice(i, i + 7));
  }

  const renderSessionHistoryView = () => {
    if (sessionHistory.length === 0) {
      return (
        <div className="text-center py-12 text-gray-500 dark:text-gray-400">
          <History className="w-16 h-16 mx-auto mb-4 opacity-50" />
          <p>No logged sessions yet. Complete a Pomodoro or break to build your session history!</p>
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {sessionHistory.map(({ session, taskTexts }) => {
          const isBreak = session.kind === 'break';
          const dateKey = toLocalDateKey(session.endedAt || session.startedAt);
          return (
            <div
              key={session.id}
              className="group bg-gray-50 dark:bg-gray-800 rounded-lg p-4 border border-gray-200 dark:border-gray-700 hover:shadow-md transition-shadow"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        isBreak
                          ? 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300'
                          : 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      <Coffee className="w-3 h-3" />
                      {isBreak ? 'Break' : 'Focus'}
                    </span>
                    <span className="text-sm font-semibold text-gray-900 dark:text-gray-100">
                      {formatTimeSpent(session.durationSeconds)}
                    </span>
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {formatDateDisplay(dateKey)} · {formatTimeRange(session.startedAt, session.endedAt)}
                    </span>
                  </div>

                  {taskTexts.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {taskTexts.map((text, idx) => (
                        <span
                          key={`${session.id}-task-${idx}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 text-xs"
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          {text}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => handleDeleteSession(session.id)}
                  className="opacity-60 sm:opacity-0 sm:group-hover:opacity-100 p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 transition-all focus:opacity-100 focus:outline-none focus:ring-2 focus:ring-red-500"
                  aria-label="Delete session"
                  title="Delete this session from history"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderTaskView = () => {
    if (taskData.length === 0) {
      return (
        <div className="text-center py-12 text-gray-500 dark:text-gray-400">
          <CheckCircle2 className="w-16 h-16 mx-auto mb-4 opacity-50" />
          <p>No task focus data yet. Start a session on a task or complete tasks to see analytics!</p>
        </div>
      );
    }

    return (
      <div className="space-y-3">
        {taskData.map((task, index) => {
          const hasEstimate = task.estimatedTimeSeconds > 0;
          const pctOfEstimate = hasEstimate
            ? Math.round((task.totalTimeSpent / task.estimatedTimeSeconds) * 100)
            : null;
          const barWidth = pctOfEstimate !== null ? Math.min(100, pctOfEstimate) : 0;
          const overEstimate = pctOfEstimate !== null && pctOfEstimate > 110;

          return (
            <div
              key={task.taskName}
              className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4 border border-gray-200 dark:border-gray-700 hover:shadow-md transition-shadow"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-sm font-medium text-gray-500 dark:text-gray-400">
                      #{index + 1}
                    </span>
                    <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 truncate">
                      {task.taskName}
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600 dark:text-gray-400">
                    <span className="flex items-center gap-1">
                      <Clock className="w-4 h-4" />
                      {formatTimeSpent(task.totalTimeSpent)}
                      {hasEstimate && (
                        <span className="text-xs text-gray-500 dark:text-gray-400">
                          / {formatTimeSpent(task.estimatedTimeSeconds)} est.
                        </span>
                      )}
                    </span>
                    {task.completionCount > 0 && (
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4" />
                        {task.completionCount} time{task.completionCount !== 1 ? 's' : ''}
                      </span>
                    )}
                    {task.lastCompleted && (
                      <span className="flex items-center gap-1">
                        <Calendar className="w-4 h-4" />
                        Last: {formatDateDisplay(toLocalDateKey(task.lastCompleted))}
                      </span>
                    )}
                  </div>

                  {hasEstimate && pctOfEstimate !== null && (
                    <div className="mt-3">
                      <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 mb-1">
                        <span>Actual vs. estimate</span>
                        <span
                          className={`font-semibold tabular-nums ${
                            overEstimate
                              ? 'text-orange-600 dark:text-orange-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {pctOfEstimate}%
                        </span>
                      </div>
                      <div className="h-2 w-full bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            overEstimate ? 'bg-orange-500' : 'bg-emerald-500'
                          }`}
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderDayView = () => {
    if (dayData.length === 0) {
      return (
        <div className="text-center py-12 text-gray-500 dark:text-gray-400">
          <Calendar className="w-16 h-16 mx-auto mb-4 opacity-50" />
          <p>No focus time data available. Complete a focus session to see daily analytics!</p>
        </div>
      );
    }

    const maxDaySeconds = Math.max(...dayData.map((d) => d.totalTimeSpent), 1);

    return (
      <div className="space-y-3">
        {dayData.map((day) => {
          const pct = Math.round((day.totalTimeSpent / maxDaySeconds) * 100);
          const hitGoal = day.totalTimeSpent >= goalSeconds;
          return (
            <div
              key={day.date}
              className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4 border border-gray-200 dark:border-gray-700 hover:shadow-md transition-shadow"
            >
              <div className="flex items-center justify-between gap-4 mb-2">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                  {formatDateDisplay(day.date)}
                </h3>
                {hitGoal && (
                  <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300">
                    Goal met
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600 dark:text-gray-400 mb-2.5">
                <span className="flex items-center gap-1">
                  <Clock className="w-4 h-4" />
                  {formatTimeSpent(day.totalTimeSpent)}
                </span>
                {day.sessionCount > 0 && (
                  <span className="flex items-center gap-1">
                    <Coffee className="w-4 h-4" />
                    {day.sessionCount} session{day.sessionCount !== 1 ? 's' : ''}
                  </span>
                )}
                {day.taskCount > 0 && (
                  <span className="flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" />
                    {day.taskCount} task{day.taskCount !== 1 ? 's' : ''}
                  </span>
                )}
              </div>
              <div className="h-1.5 w-full bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${hitGoal ? 'bg-emerald-500' : 'bg-amber-500'}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderWeekView = () => {
    if (weekData.length === 0) {
      return (
        <div className="text-center py-12 text-gray-500 dark:text-gray-400">
          <Calendar className="w-16 h-16 mx-auto mb-4 opacity-50" />
          <p>No focus time data available. Complete a focus session to see weekly analytics!</p>
        </div>
      );
    }

    const maxWeekSeconds = Math.max(...weekData.map((w) => w.totalTimeSpent), 1);

    return (
      <div className="space-y-3">
        {weekData.map((week) => {
          const pct = Math.round((week.totalTimeSpent / maxWeekSeconds) * 100);
          return (
            <div
              key={week.weekStart}
              className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4 border border-gray-200 dark:border-gray-700 hover:shadow-md transition-shadow"
            >
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
                {formatWeekDisplay(week.weekStart, week.weekEnd)}
              </h3>
              <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600 dark:text-gray-400 mb-2.5">
                <span className="flex items-center gap-1">
                  <Clock className="w-4 h-4" />
                  {formatTimeSpent(week.totalTimeSpent)}
                </span>
                {week.sessionCount > 0 && (
                  <span className="flex items-center gap-1">
                    <Coffee className="w-4 h-4" />
                    {week.sessionCount} session{week.sessionCount !== 1 ? 's' : ''}
                  </span>
                )}
                {week.taskCount > 0 && (
                  <span className="flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" />
                    {week.taskCount} task{week.taskCount !== 1 ? 's' : ''}
                  </span>
                )}
              </div>
              <div className="h-1.5 w-full bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                <div className="h-full rounded-full bg-blue-500" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderMonthView = () => {
    if (monthData.length === 0) {
      return (
        <div className="text-center py-12 text-gray-500 dark:text-gray-400">
          <Calendar className="w-16 h-16 mx-auto mb-4 opacity-50" />
          <p>No focus time data available. Complete a focus session to see monthly analytics!</p>
        </div>
      );
    }

    const maxMonthSeconds = Math.max(...monthData.map((m) => m.totalTimeSpent), 1);

    return (
      <div className="space-y-3">
        {monthData.map((month) => {
          const pct = Math.round((month.totalTimeSpent / maxMonthSeconds) * 100);
          return (
            <div
              key={month.month}
              className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4 border border-gray-200 dark:border-gray-700 hover:shadow-md transition-shadow"
            >
              <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 mb-2">
                {month.monthName}
              </h3>
              <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600 dark:text-gray-400 mb-2.5">
                <span className="flex items-center gap-1">
                  <Clock className="w-4 h-4" />
                  {formatTimeSpent(month.totalTimeSpent)}
                </span>
                {month.sessionCount > 0 && (
                  <span className="flex items-center gap-1">
                    <Coffee className="w-4 h-4" />
                    {month.sessionCount} session{month.sessionCount !== 1 ? 's' : ''}
                  </span>
                )}
                {month.taskCount > 0 && (
                  <span className="flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" />
                    {month.taskCount} task{month.taskCount !== 1 ? 's' : ''}
                  </span>
                )}
              </div>
              <div className="h-1.5 w-full bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                <div className="h-full rounded-full bg-indigo-500" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderLaunchMetricsView = () => {
    const totalFeatureEvents = launchMetrics.featureBreakdown.reduce((sum, f) => sum + f.count, 0);
    const maxDailyVisits = Math.max(...launchMetrics.dailyTrend.map((d) => d.visits), 1);

    return (
      <div className="space-y-6">
        {/* Status Banner + Export */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-gray-200 dark:border-gray-700/80">
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-gray-100 flex items-center gap-2">
              <Activity className="w-5 h-5 text-amber-500" />
              Soft-Launch Usage Metrics (Last 14 Days)
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              {metricsEnabled
                ? 'Tracking anonymous site visits, foreground time per view, and feature adoption.'
                : 'Metrics collection is paused in Settings → Account → Privacy & Usage Metrics.'}
            </p>
          </div>
          <button
            type="button"
            onClick={downloadLaunchMetricsJson}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-100 border border-gray-200 dark:border-gray-700 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Export Metrics JSON
          </button>
        </div>

        {/* 4 Soft-Launch KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-gray-50 dark:bg-gray-800/80 rounded-xl p-4 border border-gray-200/80 dark:border-gray-700/80">
            <div className="flex items-center gap-1.5 text-xs font-medium text-gray-500 dark:text-gray-400">
              <Eye className="w-3.5 h-3.5 text-blue-500" />
              Site Visits (14d)
            </div>
            <div className="text-2xl font-bold text-gray-900 dark:text-gray-100 mt-1 tabular-nums">
              {launchMetrics.totalVisits}
            </div>
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 tabular-nums">
              {launchMetrics.todayVisits} today · {launchMetrics.daysTracked} active day
              {launchMetrics.daysTracked === 1 ? '' : 's'}
            </div>
          </div>

          <div className="bg-gray-50 dark:bg-gray-800/80 rounded-xl p-4 border border-gray-200/80 dark:border-gray-700/80">
            <div className="flex items-center gap-1.5 text-xs font-medium text-gray-500 dark:text-gray-400">
              <Clock className="w-3.5 h-3.5 text-amber-500" />
              Active Time on App
            </div>
            <div className="text-2xl font-bold text-gray-900 dark:text-gray-100 mt-1 tabular-nums">
              {launchMetrics.totalActiveSeconds > 0
                ? formatTimeSpent(launchMetrics.totalActiveSeconds)
                : '0m'}
            </div>
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Foreground tab time only
            </div>
          </div>

          <div className="bg-gray-50 dark:bg-gray-800/80 rounded-xl p-4 border border-gray-200/80 dark:border-gray-700/80">
            <div className="flex items-center gap-1.5 text-xs font-medium text-gray-500 dark:text-gray-400">
              <Layers className="w-3.5 h-3.5 text-emerald-500" />
              Avg Visit Duration
            </div>
            <div className="text-2xl font-bold text-gray-900 dark:text-gray-100 mt-1 tabular-nums">
              {launchMetrics.avgVisitSeconds > 0
                ? formatTimeSpent(launchMetrics.avgVisitSeconds)
                : '—'}
            </div>
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              30m session window
            </div>
          </div>

          <div className="bg-gray-50 dark:bg-gray-800/80 rounded-xl p-4 border border-gray-200/80 dark:border-gray-700/80">
            <div className="flex items-center gap-1.5 text-xs font-medium text-gray-500 dark:text-gray-400">
              <MousePointerClick className="w-3.5 h-3.5 text-purple-500" />
              Feature Events
            </div>
            <div className="text-2xl font-bold text-gray-900 dark:text-gray-100 mt-1 tabular-nums">
              {totalFeatureEvents}
            </div>
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 tabular-nums">
              {launchMetrics.featureBreakdown.length} distinct feature
              {launchMetrics.featureBreakdown.length === 1 ? '' : 's'} used
            </div>
          </div>
        </div>

        {/* 14-Day Site Visits Strip */}
        <div className="bg-gray-50 dark:bg-gray-800/70 rounded-xl p-4 border border-gray-200/80 dark:border-gray-700/80">
          <div className="flex items-center justify-between mb-3">
            <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100">
              Daily Site Visits (14d)
            </h4>
            <span className="text-xs text-gray-500 dark:text-gray-400">
              Your device + synced private rollups
            </span>
          </div>
          <div className="h-24 flex items-end gap-1.5">
            {launchMetrics.dailyTrend.map((point) => {
              const heightPct =
                point.visits > 0
                  ? Math.max(12, Math.round((point.visits / maxDailyVisits) * 100))
                  : 4;
              return (
                <div
                  key={point.dateKey}
                  className="flex-1 h-full flex flex-col justify-end items-center group"
                  title={`${formatDateDisplay(point.dateKey)}: ${point.visits} visit${point.visits === 1 ? '' : 's'} · ${formatTimeSpent(point.activeSeconds)} active`}
                >
                  <div
                    className={`w-full rounded-t-md transition-all ${
                      point.visits > 0
                        ? 'bg-blue-500 group-hover:bg-blue-400'
                        : 'bg-gray-200 dark:bg-gray-700/70'
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex justify-between text-[11px] text-gray-500 dark:text-gray-400 mt-2">
            <span>{formatDateDisplay(launchMetrics.dailyTrend[0]?.dateKey ?? '')}</span>
            <span>Today</span>
          </div>
        </div>

        {/* Two-Column Breakdown: Time on Pages + Features Used */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Time on Pages / Views */}
          <div className="bg-gray-50 dark:bg-gray-800/70 rounded-xl p-4 border border-gray-200/80 dark:border-gray-700/80">
            <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3">
              Time on Pages &amp; Views
            </h4>
            {launchMetrics.pageBreakdown.length === 0 ? (
              <p className="text-xs text-gray-500 dark:text-gray-400 py-6 text-center">
                Foreground view durations will appear here as you navigate Caffeination.
              </p>
            ) : (
              <div className="space-y-3">
                {launchMetrics.pageBreakdown.map((item) => (
                  <div key={item.page}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-gray-800 dark:text-gray-200">
                        {item.label}
                      </span>
                      <span className="text-gray-500 dark:text-gray-400 tabular-nums">
                        {formatTimeSpent(item.seconds)} ({item.pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-500 transition-all duration-300"
                        style={{ width: `${Math.max(4, item.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Features Used */}
          <div className="bg-gray-50 dark:bg-gray-800/70 rounded-xl p-4 border border-gray-200/80 dark:border-gray-700/80">
            <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3">
              Features Used
            </h4>
            {launchMetrics.featureBreakdown.length === 0 ? (
              <p className="text-xs text-gray-500 dark:text-gray-400 py-6 text-center">
                Feature adoption counts (timer starts, presets, ⌘K, tasks, PiP, standup) will appear
                here.
              </p>
            ) : (
              <div className="space-y-3">
                {launchMetrics.featureBreakdown.map((item) => (
                  <div key={item.feature}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-medium text-gray-800 dark:text-gray-200">
                        {item.label}
                      </span>
                      <span className="text-gray-500 dark:text-gray-400 tabular-nums">
                        {item.count} ({item.pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                        style={{ width: `${Math.max(4, item.pct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Cohort & Sign-In Conversion Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="bg-gray-50 dark:bg-gray-800/70 rounded-xl p-3.5 border border-gray-200/80 dark:border-gray-700/80 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                Visitor Retention Cohort
              </p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5">
                First seen {formatDateDisplay(launchMetrics.cohort.firstVisitDateKey)}
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-semibold tabular-nums ${
                launchMetrics.cohort.isReturning
                  ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                  : 'bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300'
              }`}
            >
              {launchMetrics.cohort.isReturning
                ? `Returning · Day ${launchMetrics.cohort.daysSinceFirstVisit}`
                : 'New · Day 0'}
            </span>
          </div>

          <div className="bg-gray-50 dark:bg-gray-800/70 rounded-xl p-3.5 border border-gray-200/80 dark:border-gray-700/80 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-gray-800 dark:text-gray-200">
                Sign-In Funnel (14d)
              </p>
              <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 tabular-nums">
                {launchMetrics.signInFunnel.prompts} prompt
                {launchMetrics.signInFunnel.prompts === 1 ? '' : 's'} →{' '}
                {launchMetrics.signInFunnel.completions} sign-in
                {launchMetrics.signInFunnel.completions === 1 ? '' : 's'}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full text-xs font-semibold tabular-nums bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300">
              {launchMetrics.signInFunnel.conversionRatePct !== null
                ? `${launchMetrics.signInFunnel.conversionRatePct}% conv.`
                : '—'}
            </span>
          </div>
        </div>

        {/* All-Visitors Aggregate Telemetry Note (Cloud Run -> Cloud Logging) */}
        <div className="rounded-xl bg-gray-900 text-gray-100 p-4 border border-gray-700/80 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <Terminal className="w-4 h-4" />
              All-Visitors Soft-Launch Streams (Cloud Logging)
            </div>
            <button
              type="button"
              onClick={handleCopyLogQuery}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium bg-white/10 hover:bg-white/20 text-white transition-colors"
            >
              {queryCopied ? <Check className="w-3 h-3 text-emerald-400" /> : <ClipboardCopy className="w-3 h-3" />}
              {queryCopied ? 'Copied Query' : 'Copy Log Filter'}
            </button>
          </div>
          <p className="text-xs text-gray-300 leading-relaxed">
            Visits (with <code className="text-amber-200">isReturning</code> &amp;{' '}
            <code className="text-amber-200">daysSinceFirstVisit</code>), view durations, sign-in
            conversion (<code className="text-amber-200">source</code>), feedback, and iOS waitlist
            signups stream to Cloud Logging:
          </p>
          <pre className="text-xs font-mono bg-black/50 text-emerald-300 px-3 py-2 rounded-lg overflow-x-auto">
            {`${CLOUD_LOGGING_QUERY}\njsonPayload.logType=("caffeination_feedback" OR "caffeination_ios_waitlist")`}
          </pre>
        </div>
      </div>
    );
  };

  const tabs = [
    { id: 'sessions' as AnalyticsViewTab, label: 'Sessions', icon: History },
    { id: 'task' as AnalyticsViewTab, label: 'Per Task', icon: CheckCircle2 },
    { id: 'day' as AnalyticsViewTab, label: 'Day', icon: Calendar },
    { id: 'week' as AnalyticsViewTab, label: 'Week', icon: Calendar },
    { id: 'month' as AnalyticsViewTab, label: 'Month', icon: Calendar },
    { id: 'metrics' as AnalyticsViewTab, label: 'Launch Metrics', icon: Activity },
  ];

  return (
    <div className="fixed inset-0 w-screen h-screen overflow-y-auto">
      {/* Background Image */}
      {imagePath && (
        <>
          <img
            src={imagePath}
            alt="Coffee Shop Background"
            className="fixed inset-0 w-full h-full object-cover transition-opacity duration-500"
            style={{
              objectPosition: 'center',
              display: 'block',
              zIndex: 0,
            }}
            onError={(e) => {
              console.error('Failed to load coffee shop image:', imagePath);
              (e.target as HTMLImageElement).style.display = 'none';
            }}
          />
          <div className="fixed inset-0 bg-gradient-to-b from-black/45 via-black/35 to-black/55 pointer-events-none z-10" />
        </>
      )}

      <div className="relative z-20 max-w-6xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="mb-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <button
              onClick={onBack}
              className="flex items-center gap-2 text-white hover:text-white/80 transition-colors drop-shadow-lg backdrop-blur-sm bg-black/40 hover:bg-black/50 px-4 py-2 rounded-lg border border-white/30"
              style={{ textShadow: '0 2px 8px rgba(0, 0, 0, 0.7)' }}
            >
              <ArrowLeft className="w-5 h-5" />
              <span>Back to Timer</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyStandup}
                className="flex items-center gap-2 text-white hover:text-white/90 transition-colors drop-shadow-lg backdrop-blur-sm bg-amber-500/85 hover:bg-amber-500 px-4 py-2 rounded-lg border border-amber-300/40 text-sm font-medium"
                style={{ textShadow: '0 1px 6px rgba(0, 0, 0, 0.4)' }}
                aria-label="Copy daily standup summary as Markdown"
              >
                {standupCopied ? <Check className="w-4 h-4" /> : <ClipboardCopy className="w-4 h-4" />}
                <span>{standupCopied ? 'Standup Copied!' : 'Copy Standup'}</span>
              </button>

              <button
                type="button"
                onClick={downloadSessionsCsv}
                className="flex items-center gap-2 text-white hover:text-white/90 transition-colors drop-shadow-lg backdrop-blur-sm bg-black/40 hover:bg-black/55 px-4 py-2 rounded-lg border border-white/30 text-sm font-medium"
                style={{ textShadow: '0 2px 8px rgba(0, 0, 0, 0.7)' }}
                aria-label="Export sessions as CSV"
              >
                <Download className="w-4 h-4" />
                <span>Export CSV</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 mb-1">
            <BarChart3
              className="w-8 h-8 text-white drop-shadow-lg"
              style={{ textShadow: '0 2px 10px rgba(0, 0, 0, 0.8)' }}
            />
            <h1
              className="text-4xl font-bold text-white drop-shadow-lg"
              style={{ textShadow: '0 4px 20px rgba(0, 0, 0, 0.8)' }}
            >
              Focus Analytics
            </h1>
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
          <div className="bg-white/90 dark:bg-gray-900/85 backdrop-blur-md rounded-xl p-4 shadow-lg border border-white/30">
            <div className="flex items-center gap-1.5 text-xs font-medium text-gray-500 dark:text-gray-400">
              <Clock className="w-3.5 h-3.5 text-amber-500" />
              Total Focus
            </div>
            <div className="text-2xl font-bold text-gray-900 dark:text-gray-100 mt-1">
              {totalFocusTime > 0 ? formatTimeSpent(totalFocusTime) : '0m'}
            </div>
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              {insights.focusSessionCount} focus session{insights.focusSessionCount === 1 ? '' : 's'}
            </div>
          </div>

          <div className="bg-white/90 dark:bg-gray-900/85 backdrop-blur-md rounded-xl p-4 shadow-lg border border-white/30">
            <div className="flex items-center gap-1.5 text-xs font-medium text-gray-500 dark:text-gray-400">
              <Flame className="w-3.5 h-3.5 text-orange-500" />
              Focus Streak
            </div>
            <div className="text-2xl font-bold text-gray-900 dark:text-gray-100 mt-1">
              {streak.current} {streak.current === 1 ? 'day' : 'days'}
            </div>
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              Best: {streak.longest} {streak.longest === 1 ? 'day' : 'days'}
            </div>
          </div>

          <div className="bg-white/90 dark:bg-gray-900/85 backdrop-blur-md rounded-xl p-4 shadow-lg border border-white/30">
            <div className="flex items-center gap-1.5 text-xs font-medium text-gray-500 dark:text-gray-400">
              <Sun className="w-3.5 h-3.5 text-yellow-500" />
              Peak Focus Hour
            </div>
            <div className="text-2xl font-bold text-gray-900 dark:text-gray-100 mt-1">
              {insights.peakHourLabel ?? '—'}
            </div>
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              {insights.totalBreakSeconds > 0
                ? `${insights.focusRatioPercent}% focus / ${100 - insights.focusRatioPercent}% break`
                : 'Based on focus sessions'}
            </div>
          </div>

          <div className="bg-white/90 dark:bg-gray-900/85 backdrop-blur-md rounded-xl p-4 shadow-lg border border-white/30">
            <div className="flex items-center gap-1.5 text-xs font-medium text-gray-500 dark:text-gray-400">
              <Hourglass className="w-3.5 h-3.5 text-blue-500" />
              Estimate Accuracy
            </div>
            <div className="text-2xl font-bold text-gray-900 dark:text-gray-100 mt-1">
              {insights.averageEstimateAccuracyPercent !== null
                ? `${insights.averageEstimateAccuracyPercent}%`
                : '—'}
            </div>
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              {insights.estimatedTaskCount > 0
                ? `Actual vs. est. (${insights.estimatedTaskCount} task${insights.estimatedTaskCount === 1 ? '' : 's'})`
                : 'Add estimates to tasks'}
            </div>
          </div>
        </div>

        {/* Visual Charts Grid: Last 14 Days Bar Chart + 90-Day Heatmap */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
          {/* Last 14 Days Bar Chart */}
          <div className="bg-white/90 dark:bg-gray-900/85 backdrop-blur-md rounded-xl p-5 shadow-lg border border-white/30">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                  Last 14 Days
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Daily focus minutes vs. {dailyGoalMinutes}m goal
                </p>
              </div>
              <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400">
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />
                  Goal met
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-sm bg-amber-500 inline-block" />
                  Focus
                </span>
              </div>
            </div>

            <div className="relative h-40 flex items-end gap-1.5 pt-4">
              {/* Daily Goal Reference Line */}
              <div
                className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-blue-400/80 dark:border-blue-400/60"
                style={{ bottom: `${goalLineBottomPct}%` }}
                aria-hidden="true"
              >
                <span className="absolute right-0 -top-4 text-[10px] font-medium text-blue-600 dark:text-blue-300 bg-white/80 dark:bg-gray-900/80 px-1 rounded">
                  Goal {dailyGoalMinutes}m
                </span>
              </div>

              {dailySeries.map((point) => {
                const heightPct =
                  point.focusSeconds > 0
                    ? Math.max(6, Math.round((point.focusSeconds / maxBarSeconds) * 100))
                    : 2;
                const hitGoal = point.focusSeconds >= goalSeconds;
                const mins = Math.round(point.focusSeconds / 60);
                return (
                  <div
                    key={point.date}
                    className="flex-1 h-full flex flex-col justify-end items-center group"
                    title={`${point.label}: ${mins}m (${point.sessionCount} session${point.sessionCount === 1 ? '' : 's'})`}
                  >
                    <div
                      className={`w-full rounded-t-md transition-all duration-300 ${
                        point.focusSeconds === 0
                          ? 'bg-gray-200 dark:bg-gray-700/70'
                          : hitGoal
                            ? 'bg-emerald-500 group-hover:bg-emerald-400'
                            : 'bg-amber-500 group-hover:bg-amber-400'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between text-[11px] text-gray-500 dark:text-gray-400 mt-2">
              <span>{dailySeries[0]?.label}</span>
              <span>{dailySeries[Math.floor(dailySeries.length / 2)]?.label}</span>
              <span>Today</span>
            </div>
          </div>

          {/* 90-Day Focus Heatmap */}
          <div className="bg-white/90 dark:bg-gray-900/85 backdrop-blur-md rounded-xl p-5 shadow-lg border border-white/30 flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-semibold text-gray-900 dark:text-gray-100">
                  90-Day Consistency
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Daily intensity relative to your {dailyGoalMinutes}m goal
                </p>
              </div>
              <div className="flex items-center gap-1 text-[11px] text-gray-500 dark:text-gray-400">
                <span>Less</span>
                {([0, 1, 2, 3, 4] as const).map((lvl) => (
                  <span
                    key={lvl}
                    className={`w-3 h-3 rounded-sm ${HEATMAP_COLORS[lvl]}`}
                    aria-hidden="true"
                  />
                ))}
                <span>More</span>
              </div>
            </div>

            <div className="overflow-x-auto pb-1">
              <div
                className="grid gap-1.5"
                style={{ gridTemplateColumns: `repeat(${heatmapWeeks.length}, minmax(0, 1fr))` }}
                role="img"
                aria-label="90-day focus consistency heatmap"
              >
                {heatmapWeeks.map((week, wIdx) => (
                  <div key={wIdx} className="flex flex-col gap-1.5">
                    {week.map((cell) => {
                      const mins = Math.round(cell.focusSeconds / 60);
                      return (
                        <div
                          key={cell.date}
                          className={`aspect-square w-full min-w-[12px] rounded-sm transition-transform hover:scale-125 ${HEATMAP_COLORS[cell.level]}`}
                          title={`${formatDateDisplay(cell.date)}: ${mins > 0 ? `${mins}m focused` : 'No focus logged'}`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-between text-[11px] text-gray-500 dark:text-gray-400 mt-2">
              <span>13 weeks ago</span>
              <span>Today</span>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 mb-6 border-b border-white/30">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setCurrentView(tab.id)}
                className={`flex items-center gap-2 px-4 py-2 font-medium transition-colors border-b-2 ${
                  currentView === tab.id
                    ? 'text-white border-white'
                    : 'text-white/80 border-transparent hover:text-white'
                }`}
                style={{ textShadow: '0 2px 8px rgba(0, 0, 0, 0.7)' }}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="bg-white/90 dark:bg-gray-900/90 backdrop-blur-md rounded-xl shadow-lg p-6 border border-white/30 mb-8">
          {currentView === 'sessions' && renderSessionHistoryView()}
          {currentView === 'task' && renderTaskView()}
          {currentView === 'day' && renderDayView()}
          {currentView === 'week' && renderWeekView()}
          {currentView === 'month' && renderMonthView()}
          {currentView === 'metrics' && renderLaunchMetricsView()}
        </div>
      </div>
    </div>
  );
};
