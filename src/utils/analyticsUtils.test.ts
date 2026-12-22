import {
  formatHourLabel,
  getDailySeries,
  getFocusInsights,
  getHeatmapData,
  getSessionHistory,
  getTaskAnalytics,
} from './analyticsUtils';
import type { FocusSession } from '../db/db';
import type { TodoItem } from './todoUtils';

let mockSessions: FocusSession[] = [];
let mockTodos: TodoItem[] = [];

jest.mock('../db/store', () => ({
  getCachedSessions: () => mockSessions,
  getCachedTodos: () => mockTodos,
  getCachedProjects: () => [],
  replaceTodos: jest.fn(),
  replaceProjects: jest.fn(),
  SESSIONS_UPDATED_EVENT: 'sessionsUpdated',
}));

describe('analyticsUtils (Phase 3 rich insights)', () => {
  beforeEach(() => {
    mockSessions = [];
    mockTodos = [];
    localStorage.clear();
  });

  it('formats 24-hour values into readable AM/PM labels', () => {
    expect(formatHourLabel(0)).toBe('12 AM');
    expect(formatHourLabel(9)).toBe('9 AM');
    expect(formatHourLabel(12)).toBe('12 PM');
    expect(formatHourLabel(15)).toBe('3 PM');
  });

  it('builds a contiguous 14-day focus series with today at the end', () => {
    const now = Date.now();
    mockSessions = [
      {
        id: 's1',
        startedAt: now - 1500_000,
        endedAt: now,
        durationSeconds: 1500,
        completed: true,
        kind: 'focus',
      },
    ];

    const series = getDailySeries(14);
    expect(series).toHaveLength(14);
    expect(series[13].focusSeconds).toBe(1500);
    expect(series[13].sessionCount).toBe(1);
    expect(series[0].focusSeconds).toBe(0);
  });

  it('computes 91-day heatmap intensity levels relative to daily goal', () => {
    const today = new Date();
    today.setHours(10, 0, 0, 0);
    const todayMs = today.getTime();
    const yesterdayMs = todayMs - 86400000;

    mockSessions = [
      {
        id: 's-today',
        startedAt: todayMs - 3600_000,
        endedAt: todayMs,
        durationSeconds: 3600, // 60m => hits 60m goal (level 4)
        completed: true,
        kind: 'focus',
      },
      {
        id: 's-yesterday',
        startedAt: yesterdayMs - 1500_000,
        endedAt: yesterdayMs,
        durationSeconds: 1500, // 25m / 60m => ~41% (level 2)
        completed: true,
        kind: 'focus',
      },
    ];

    const cells = getHeatmapData(60, 91);
    expect(cells).toHaveLength(91);
    expect(cells[90].level).toBe(4);
    expect(cells[89].level).toBe(2);
    expect(cells[0].level).toBe(0);
  });

  it('computes focus/break ratio, peak focus hour, and estimate accuracy', () => {
    const tenAm = new Date();
    tenAm.setHours(10, 30, 0, 0);
    const tenAmMs = tenAm.getTime();

    mockSessions = [
      {
        id: 'f1',
        startedAt: tenAmMs - 1800_000,
        endedAt: tenAmMs,
        durationSeconds: 1800, // 30m focus
        completed: true,
        kind: 'focus',
        taskIds: ['t1'],
      },
      {
        id: 'b1',
        startedAt: tenAmMs,
        endedAt: tenAmMs + 600_000,
        durationSeconds: 600, // 10m break
        completed: true,
        kind: 'break',
      },
    ];

    mockTodos = [
      {
        id: 't1',
        text: 'Design review',
        completed: true,
        createdAt: tenAmMs - 3600_000,
        completedAt: tenAmMs,
        order: 1,
        timeEstimateMinutes: 60,
        minutesAccumulated: 30, // 50% of estimate
      },
    ];

    const insights = getFocusInsights();
    expect(insights.focusSessionCount).toBe(1);
    expect(insights.breakSessionCount).toBe(1);
    expect(insights.focusRatioPercent).toBe(75);
    expect(insights.peakHour).toBe(10);
    expect(insights.peakHourLabel).toBe('10 AM');
    expect(insights.estimatedTaskCount).toBe(1);
    expect(insights.averageEstimateAccuracyPercent).toBe(50);

    const tasks = getTaskAnalytics();
    expect(tasks[0].estimatedTimeSeconds).toBe(3600);
    expect(tasks[0].totalTimeSpent).toBe(1800);

    const history = getSessionHistory();
    expect(history).toHaveLength(2);
    expect(history[0].session.id).toBe('b1'); // newest first
    expect(history[1].taskTexts).toEqual(['Design review']);
  });
});
