import type { FocusSession } from '../db/db';
import {
  getCachedProjects,
  getCachedSessions,
  replaceProjects,
  replaceSessions,
} from '../db/store';
import { loadTodos, Project, saveTodos, TodoItem } from './todoUtils';
import { getDailyGoalMinutes, setDailyGoalMinutes } from './goalsUtils';
import {
  CycleSettings,
  getCycleSettings,
  getMusicVolume,
  getSelectedCoffeeShopImageId,
  setCycleSettings,
  setMusicVolume,
  setSelectedCoffeeShopImageId,
} from './settingsUtils';
import { ChimeType, getSelectedChime, setSelectedChime } from './chimeUtils';
import { toLocalDateKey } from './focusStatsUtils';

export interface CaffeinationBackup {
  version: 1;
  app: 'caffeination';
  exportedAt: string;
  todos: TodoItem[];
  projects: Project[];
  sessions: FocusSession[];
  preferences: {
    dailyGoalMinutes: number;
    cycleSettings: CycleSettings;
    musicVolume: number;
    chime: ChimeType;
    selectedSceneId: string;
  };
}

export interface ImportResult {
  todosImported: number;
  sessionsImported: number;
}

export const createBackupPayload = (): CaffeinationBackup => ({
  version: 1,
  app: 'caffeination',
  exportedAt: new Date().toISOString(),
  todos: loadTodos(),
  projects: getCachedProjects(),
  sessions: getCachedSessions(),
  preferences: {
    dailyGoalMinutes: getDailyGoalMinutes(),
    cycleSettings: getCycleSettings(),
    musicVolume: getMusicVolume(),
    chime: getSelectedChime(),
    selectedSceneId: getSelectedCoffeeShopImageId(),
  },
});

const escapeCsvField = (value: string): string => {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
};

export const buildSessionsCsv = (): string => {
  const sessions = [...getCachedSessions()].sort(
    (a, b) => (b.endedAt || b.startedAt) - (a.endedAt || a.startedAt)
  );
  const todosById = new Map(loadTodos().map((t) => [t.id, t.text]));

  const headers = [
    'Date',
    'Start Time',
    'End Time',
    'Type',
    'Duration (min)',
    'Duration (sec)',
    'Tasks Completed',
  ];

  const rows = sessions.map((s) => {
    const date = toLocalDateKey(s.endedAt || s.startedAt);
    const startTime = new Date(s.startedAt).toISOString();
    const endTime = new Date(s.endedAt).toISOString();
    const kind = s.kind === 'break' ? 'break' : 'focus';
    const durationMin = (s.durationSeconds / 60).toFixed(1);
    const tasks = (s.taskIds ?? [])
      .map((id) => todosById.get(id))
      .filter((t): t is string => Boolean(t))
      .join('; ');

    return [
      date,
      startTime,
      endTime,
      kind,
      durationMin,
      String(s.durationSeconds),
      tasks,
    ]
      .map(escapeCsvField)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\n');
};

const triggerFileDownload = (content: string, filename: string, mimeType: string): void => {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const downloadJsonBackup = (): void => {
  const payload = createBackupPayload();
  const dateStamp = toLocalDateKey(Date.now());
  triggerFileDownload(
    JSON.stringify(payload, null, 2),
    `caffeination-backup-${dateStamp}.json`,
    'application/json'
  );
};

export const downloadSessionsCsv = (): void => {
  const csv = buildSessionsCsv();
  const dateStamp = toLocalDateKey(Date.now());
  triggerFileDownload(
    csv,
    `caffeination-sessions-${dateStamp}.csv`,
    'text/csv;charset=utf-8;'
  );
};

const isValidTodo = (item: any): item is TodoItem =>
  item &&
  typeof item.id === 'string' &&
  typeof item.text === 'string' &&
  typeof item.completed === 'boolean' &&
  typeof item.createdAt === 'number' &&
  typeof item.order === 'number';

const isValidSession = (item: any): item is FocusSession =>
  item &&
  typeof item.id === 'string' &&
  typeof item.startedAt === 'number' &&
  typeof item.endedAt === 'number' &&
  typeof item.durationSeconds === 'number' &&
  typeof item.completed === 'boolean';

const isValidProject = (item: any): item is Project =>
  item &&
  typeof item.id === 'string' &&
  typeof item.name === 'string' &&
  typeof item.createdAt === 'number' &&
  typeof item.order === 'number';

/**
 * Validates and imports a JSON backup string, merging by ID so existing entries
 * aren't accidentally lost while restoring everything in the backup.
 */
export const importBackupJson = (jsonText: string): ImportResult => {
  let parsed: any;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON file.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Backup file format is not recognized.');
  }

  const incomingTodos = Array.isArray(parsed.todos) ? parsed.todos.filter(isValidTodo) : [];
  const incomingSessions = Array.isArray(parsed.sessions)
    ? parsed.sessions.filter(isValidSession)
    : [];
  const incomingProjects = Array.isArray(parsed.projects)
    ? parsed.projects.filter(isValidProject)
    : [];

  if (
    !Array.isArray(parsed.todos) &&
    !Array.isArray(parsed.sessions) &&
    !parsed.preferences
  ) {
    throw new Error('This file does not appear to be a Caffeination backup.');
  }

  // Merge todos by ID (incoming wins on duplicate ID)
  if (incomingTodos.length > 0) {
    const todoMap = new Map<string, TodoItem>();
    loadTodos().forEach((t) => todoMap.set(t.id, t));
    incomingTodos.forEach((t: TodoItem) => todoMap.set(t.id, t));
    saveTodos(Array.from(todoMap.values()));
  }

  // Merge sessions by ID
  if (incomingSessions.length > 0) {
    const sessionMap = new Map<string, FocusSession>();
    getCachedSessions().forEach((s) => sessionMap.set(s.id, s));
    incomingSessions.forEach((s: FocusSession) => sessionMap.set(s.id, s));
    replaceSessions(Array.from(sessionMap.values()));
  }

  // Merge projects by ID
  if (incomingProjects.length > 0) {
    const projectMap = new Map<string, Project>();
    getCachedProjects().forEach((p) => projectMap.set(p.id, p));
    incomingProjects.forEach((p: Project) => projectMap.set(p.id, p));
    replaceProjects(Array.from(projectMap.values()));
  }

  // Restore preferences if present
  if (parsed.preferences && typeof parsed.preferences === 'object') {
    const prefs = parsed.preferences;
    if (typeof prefs.dailyGoalMinutes === 'number' && prefs.dailyGoalMinutes >= 15) {
      setDailyGoalMinutes(prefs.dailyGoalMinutes);
    }
    if (prefs.cycleSettings && typeof prefs.cycleSettings === 'object') {
      setCycleSettings(prefs.cycleSettings);
    }
    if (typeof prefs.musicVolume === 'number') {
      setMusicVolume(prefs.musicVolume);
    }
    if (typeof prefs.chime === 'string') {
      setSelectedChime(prefs.chime as ChimeType);
    }
    if (typeof prefs.selectedSceneId === 'string' && prefs.selectedSceneId !== 'custom') {
      setSelectedCoffeeShopImageId(prefs.selectedSceneId);
      window.dispatchEvent(new CustomEvent('coffeeShopImageChanged'));
    }
  }

  return {
    todosImported: incomingTodos.length,
    sessionsImported: incomingSessions.length,
  };
};
