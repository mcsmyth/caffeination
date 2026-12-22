import { getTodayFocusSeconds } from './goalsUtils';
import { getStreakData } from './streakUtils';
import {
  getDayAnalytics,
  getMonthAnalytics,
  getTaskAnalytics,
  getTotalFocusTime,
  getWeekAnalytics,
} from './analyticsUtils';
import { toLocalDateKey } from './focusStatsUtils';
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

describe('unified focus stats (sessions + legacy todos)', () => {
  beforeEach(() => {
    mockSessions = [];
    mockTodos = [];
    localStorage.clear();
  });

  it('counts completed focus sessions toward daily goal, streak, and analytics without any todos', () => {
    const now = Date.now();
    mockSessions = [
      {
        id: 'session-1',
        startedAt: now - 25 * 60 * 1000,
        endedAt: now,
        durationSeconds: 1500,
        completed: true,
        kind: 'focus',
      },
    ];

    expect(getTodayFocusSeconds()).toBe(1500);
    expect(getTotalFocusTime()).toBe(1500);

    const streak = getStreakData();
    expect(streak.current).toBe(1);
    expect(streak.longest).toBe(1);
    expect(streak.lastFocusDate).toBe(toLocalDateKey(now));

    const days = getDayAnalytics();
    expect(days).toHaveLength(1);
    expect(days[0].totalTimeSpent).toBe(1500);
    expect(days[0].sessionCount).toBe(1);

    expect(getWeekAnalytics()).toHaveLength(1);
    expect(getMonthAnalytics()).toHaveLength(1);
  });

  it('excludes break sessions (including 15-minute medium breaks) from focus goals, streaks, and analytics', () => {
    const now = Date.now();
    mockSessions = [
      {
        id: 'break-15m',
        startedAt: now - 15 * 60 * 1000,
        endedAt: now,
        durationSeconds: 900,
        completed: true,
        kind: 'break',
      },
    ];

    expect(getTodayFocusSeconds()).toBe(0);
    expect(getTotalFocusTime()).toBe(0);
    expect(getStreakData().current).toBe(0);
    expect(getDayAnalytics()).toHaveLength(0);
  });

  it('does not double-count todos completed during an already-logged focus session', () => {
    const now = Date.now();
    const startedAt = now - 25 * 60 * 1000;

    mockSessions = [
      {
        id: 'session-1',
        startedAt,
        endedAt: now,
        durationSeconds: 1500,
        completed: true,
        kind: 'focus',
        taskIds: ['todo-1'],
      },
    ];
    mockTodos = [
      {
        id: 'todo-1',
        text: 'Draft roadmap',
        completed: true,
        createdAt: startedAt - 1000,
        completedAt: startedAt + 10 * 60 * 1000,
        order: 1,
        sessionId: 1,
        timeSpent: 600,
      },
    ];

    // Should equal the 25m focus session (1500s), NOT 1500 + 600
    expect(getTodayFocusSeconds()).toBe(1500);
    expect(getTotalFocusTime()).toBe(1500);
    expect(getDayAnalytics()[0].taskCount).toBe(1);
  });

  it('preserves legacy completed todos that have no matching session', () => {
    const yesterday = Date.now() - 86400000;
    const today = Date.now();

    mockTodos = [
      {
        id: 'legacy-1',
        text: 'Legacy task',
        completed: true,
        createdAt: yesterday - 5000,
        completedAt: yesterday,
        order: 1,
        timeSpent: 1200,
      },
    ];
    mockSessions = [
      {
        id: 'session-today',
        startedAt: today - 1500 * 1000,
        endedAt: today,
        durationSeconds: 1500,
        completed: true,
        kind: 'focus',
      },
    ];

    expect(getTotalFocusTime()).toBe(2700);
    expect(getTodayFocusSeconds()).toBe(1500);
    expect(getStreakData().current).toBe(2);
  });

  it('includes task minutesAccumulated in per-task analytics even before completion', () => {
    mockTodos = [
      {
        id: 'todo-active',
        text: 'Deep work essay',
        completed: false,
        createdAt: Date.now(),
        order: 1,
        minutesAccumulated: 50,
      },
    ];

    const tasks = getTaskAnalytics();
    expect(tasks).toHaveLength(1);
    expect(tasks[0].taskName).toBe('Deep work essay');
    expect(tasks[0].totalTimeSpent).toBe(3000);
    expect(tasks[0].completionCount).toBe(0);
  });
});
