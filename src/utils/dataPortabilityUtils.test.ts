import {
  buildSessionsCsv,
  createBackupPayload,
  importBackupJson,
} from './dataPortabilityUtils';
import { getDailyGoalMinutes } from './goalsUtils';
import {
  getAmbientLightingEnabled,
  getCycleSettings,
  getMusicVolume,
  getShowProgressCup,
  setAmbientLightingEnabled,
  setShowProgressCup,
} from './settingsUtils';
import { getWakeLockEnabled, setWakeLockEnabled } from './wakeLockUtils';
import type { FocusSession } from '../db/db';
import type { TodoItem } from './todoUtils';

let mockSessions: FocusSession[] = [];
let mockTodos: TodoItem[] = [];

jest.mock('../db/store', () => ({
  getCachedSessions: () => mockSessions,
  getCachedTodos: () => mockTodos,
  getCachedProjects: () => [],
  replaceTodos: (next: TodoItem[]) => {
    mockTodos = next;
  },
  replaceProjects: () => {},
  replaceSessions: (next: FocusSession[]) => {
    mockSessions = next;
  },
  SESSIONS_UPDATED_EVENT: 'sessionsUpdated',
}));

describe('dataPortabilityUtils & Phase 4 preferences', () => {
  beforeEach(() => {
    mockSessions = [];
    mockTodos = [];
    localStorage.clear();
  });

  it('creates a valid backup payload and builds RFC-4180 escaped CSV rows', () => {
    const startedAt = new Date('2026-12-22T18:00:00.000Z').getTime();
    const endedAt = startedAt + 1500_000;

    mockTodos = [
      {
        id: 't1',
        text: 'Write "Phase 4", ship it',
        completed: true,
        createdAt: startedAt - 1000,
        completedAt: endedAt,
        order: 1,
      },
    ];
    mockSessions = [
      {
        id: 's1',
        startedAt,
        endedAt,
        durationSeconds: 1500,
        completed: true,
        kind: 'focus',
        taskIds: ['t1'],
      },
    ];

    const payload = createBackupPayload();
    expect(payload.version).toBe(1);
    expect(payload.app).toBe('caffeination');
    expect(payload.todos).toHaveLength(1);
    expect(payload.sessions).toHaveLength(1);

    const csv = buildSessionsCsv();
    const lines = csv.split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('Date,Start Time,End Time,Type');
    expect(lines[1]).toContain('focus,25.0,1500');
    expect(lines[1]).toContain('"Write ""Phase 4"", ship it"');
  });

  it('imports a JSON backup, merges records by ID, and restores preferences', () => {
    mockTodos = [
      {
        id: 'existing',
        text: 'Keep me',
        completed: false,
        createdAt: 100,
        order: 1,
      },
    ];

    const backupJson = JSON.stringify({
      version: 1,
      app: 'caffeination',
      exportedAt: new Date().toISOString(),
      todos: [
        {
          id: 'imported-1',
          text: 'Restored task',
          completed: false,
          createdAt: 200,
          order: 2,
        },
      ],
      sessions: [
        {
          id: 's-imported',
          startedAt: 1000,
          endedAt: 2500,
          durationSeconds: 1500,
          completed: true,
          kind: 'focus',
        },
      ],
      preferences: {
        dailyGoalMinutes: 180,
        cycleSettings: { sessionsPerCycle: 3, autoStartBreaks: true, autoStartFocus: false },
        musicVolume: 0.5,
      },
    });

    const result = importBackupJson(backupJson);
    expect(result).toEqual({ todosImported: 1, sessionsImported: 1 });
    expect(mockTodos).toHaveLength(2);
    expect(mockSessions).toHaveLength(1);
    expect(getDailyGoalMinutes()).toBe(180);
    expect(getCycleSettings().sessionsPerCycle).toBe(3);
    expect(getCycleSettings().autoStartBreaks).toBe(true);
    expect(getMusicVolume()).toBe(0.5);
  });

  it('rejects invalid JSON or unrecognized backup files', () => {
    expect(() => importBackupJson('{not valid json')).toThrow('Invalid JSON file.');
    expect(() => importBackupJson(JSON.stringify({ hello: 'world' }))).toThrow(
      'does not appear to be a Caffeination backup'
    );
  });

  it('persists Wake Lock, progress cup, and ambient lighting preferences', () => {
    expect(getWakeLockEnabled()).toBe(true);
    setWakeLockEnabled(false);
    expect(getWakeLockEnabled()).toBe(false);

    expect(getShowProgressCup()).toBe(true);
    setShowProgressCup(false);
    expect(getShowProgressCup()).toBe(false);

    expect(getAmbientLightingEnabled()).toBe(false);
    setAmbientLightingEnabled(true);
    expect(getAmbientLightingEnabled()).toBe(true);
  });
});
