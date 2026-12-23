import { db, FocusSession } from './db';
import type { TodoItem, Project } from '../utils/todoUtils';

export const SESSIONS_UPDATED_EVENT = 'sessionsUpdated';

export const generateSessionId = (): string =>
  `session-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;

export const logSession = async (session: FocusSession): Promise<void> => {
  const stamped: FocusSession = {
    ...session,
    updatedAt: session.updatedAt ?? Date.now(),
  };
  cache.sessions = [...cache.sessions.filter((s) => s.id !== stamped.id), stamped];
  window.dispatchEvent(
    new CustomEvent(SESSIONS_UPDATED_EVENT, {
      detail: { type: 'log', session: stamped, source: 'local' },
    })
  );
  try {
    await db.sessions.put(stamped);
  } catch (err) {
    console.error('Failed to log session', err);
  }
};

export const deleteSession = async (id: string): Promise<void> => {
  cache.sessions = cache.sessions.filter((s) => s.id !== id);
  window.dispatchEvent(
    new CustomEvent(SESSIONS_UPDATED_EVENT, {
      detail: { type: 'delete', id, source: 'local' },
    })
  );
  try {
    await db.sessions.delete(id);
  } catch (err) {
    console.error('Failed to delete session', err);
  }
};

export const getSessionsBetween = async (
  fromMs: number,
  toMs: number
): Promise<FocusSession[]> => {
  try {
    return await db.sessions
      .where('startedAt')
      .between(fromMs, toMs, true, true)
      .toArray();
  } catch (err) {
    console.error('Failed to query sessions', err);
    return [];
  }
};

export const getAllSessions = async (): Promise<FocusSession[]> => {
  try {
    return await db.sessions.orderBy('startedAt').toArray();
  } catch (err) {
    console.error('Failed to load sessions', err);
    return [];
  }
};

const TODOS_LEGACY_KEY = 'pomodoro_todos';
const PROJECTS_LEGACY_KEY = 'pomodoro_projects';
const MIGRATION_FLAG_KEY = 'pomodoro_indexeddb_migrated_v1';
export const CUSTOM_BACKGROUND_ASSET_ID = 'custom-coffee-shop-bg';

interface CacheShape {
  todos: TodoItem[];
  projects: Project[];
  sessions: FocusSession[];
  customBackground: { dataUrl: string; name: string } | null;
}

const cache: CacheShape = {
  todos: [],
  projects: [],
  sessions: [],
  customBackground: null,
};

let initialized = false;
let initPromise: Promise<void> | null = null;

const isValidTodo = (item: any): item is TodoItem =>
  item &&
  typeof item.id === 'string' &&
  typeof item.text === 'string' &&
  typeof item.completed === 'boolean' &&
  typeof item.createdAt === 'number' &&
  typeof item.order === 'number';

const isValidProject = (item: any): item is Project =>
  item &&
  typeof item.id === 'string' &&
  typeof item.name === 'string' &&
  typeof item.createdAt === 'number' &&
  typeof item.order === 'number';

const isValidSession = (item: any): item is FocusSession =>
  item &&
  typeof item.id === 'string' &&
  typeof item.startedAt === 'number' &&
  typeof item.endedAt === 'number' &&
  typeof item.durationSeconds === 'number' &&
  typeof item.completed === 'boolean';

const readLegacyArray = <T,>(key: string, validate: (item: any) => item is T): T[] => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(validate);
  } catch {
    return [];
  }
};

const migrateFromLocalStorage = async (): Promise<void> => {
  if (localStorage.getItem(MIGRATION_FLAG_KEY) === '1') return;

  const legacyTodos = readLegacyArray<TodoItem>(TODOS_LEGACY_KEY, isValidTodo);
  const legacyProjects = readLegacyArray<Project>(PROJECTS_LEGACY_KEY, isValidProject);

  if (legacyTodos.length > 0) {
    await db.todos.bulkPut(legacyTodos);
  }
  if (legacyProjects.length > 0) {
    await db.projects.bulkPut(legacyProjects);
  }

  try {
    localStorage.setItem(MIGRATION_FLAG_KEY, '1');
  } catch {}
};

export const initStore = async (): Promise<void> => {
  if (initialized) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      await migrateFromLocalStorage();
      const [todos, projects, sessions, customBg] = await Promise.all([
        db.todos.toArray(),
        db.projects.toArray(),
        db.sessions.orderBy('startedAt').toArray(),
        db.assets.get(CUSTOM_BACKGROUND_ASSET_ID).catch(() => undefined),
      ]);
      cache.todos = todos.filter(isValidTodo);
      cache.projects = projects.filter(isValidProject);
      cache.sessions = sessions.filter(isValidSession);
      cache.customBackground =
        customBg && typeof customBg.dataUrl === 'string'
          ? { dataUrl: customBg.dataUrl, name: customBg.name || 'Custom Scene' }
          : null;
      initialized = true;
    } catch (error) {
      console.error('Failed to initialize store, falling back to legacy localStorage reads', error);
      cache.todos = readLegacyArray<TodoItem>(TODOS_LEGACY_KEY, isValidTodo);
      cache.projects = readLegacyArray<Project>(PROJECTS_LEGACY_KEY, isValidProject);
      cache.sessions = [];
      cache.customBackground = null;
      initialized = true;
    }
  })();

  return initPromise;
};

export const getCachedTodos = (): TodoItem[] => cache.todos;
export const getCachedProjects = (): Project[] => cache.projects;
export const getCachedSessions = (): FocusSession[] => cache.sessions;
export const getCachedCustomBackground = (): { dataUrl: string; name: string } | null =>
  cache.customBackground;

export const saveCustomBackground = async (dataUrl: string, name: string): Promise<void> => {
  cache.customBackground = { dataUrl, name };
  window.dispatchEvent(new CustomEvent('coffeeShopImageChanged'));
  try {
    await db.assets.put({
      id: CUSTOM_BACKGROUND_ASSET_ID,
      dataUrl,
      name,
      updatedAt: Date.now(),
    });
  } catch (err) {
    console.error('Failed to save custom background', err);
  }
};

export const clearCustomBackground = async (): Promise<void> => {
  cache.customBackground = null;
  window.dispatchEvent(new CustomEvent('coffeeShopImageChanged'));
  try {
    await db.assets.delete(CUSTOM_BACKGROUND_ASSET_ID);
  } catch (err) {
    console.error('Failed to clear custom background', err);
  }
};

const hasTodoChanged = (prev: TodoItem | undefined, next: TodoItem): boolean => {
  if (!prev) return true;
  return (
    prev.text !== next.text ||
    prev.completed !== next.completed ||
    prev.completedAt !== next.completedAt ||
    prev.order !== next.order ||
    prev.timeEstimateMinutes !== next.timeEstimateMinutes ||
    prev.minutesAccumulated !== next.minutesAccumulated ||
    prev.timeSpent !== next.timeSpent ||
    prev.projectId !== next.projectId
  );
};

export const replaceTodos = (todos: TodoItem[]): void => {
  const prevById = new Map(cache.todos.map((t) => [t.id, t]));
  const now = Date.now();
  const stamped = todos.map((t) => {
    const prev = prevById.get(t.id);
    if (hasTodoChanged(prev, t)) {
      return { ...t, updatedAt: now };
    }
    return t.updatedAt ? t : { ...t, updatedAt: t.completedAt ?? t.createdAt };
  });

  cache.todos = stamped;
  void db.transaction('rw', db.todos, async () => {
    await db.todos.clear();
    if (stamped.length > 0) await db.todos.bulkPut(stamped);
  }).catch((err) => console.error('Failed to persist todos', err));
};

export const replaceTodosFromRemote = (todos: TodoItem[]): void => {
  cache.todos = todos;
  window.dispatchEvent(new CustomEvent('todosUpdated', { detail: todos }));
  void db.transaction('rw', db.todos, async () => {
    await db.todos.clear();
    if (todos.length > 0) await db.todos.bulkPut(todos);
  }).catch((err) => console.error('Failed to persist remote todos', err));
};

export const replaceProjects = (projects: Project[]): void => {
  cache.projects = projects;
  void db.transaction('rw', db.projects, async () => {
    await db.projects.clear();
    if (projects.length > 0) await db.projects.bulkPut(projects);
  }).catch((err) => console.error('Failed to persist projects', err));
};

export const replaceSessions = (sessions: FocusSession[]): void => {
  cache.sessions = sessions;
  window.dispatchEvent(
    new CustomEvent(SESSIONS_UPDATED_EVENT, {
      detail: { type: 'replace', source: 'local' },
    })
  );
  void db.transaction('rw', db.sessions, async () => {
    await db.sessions.clear();
    if (sessions.length > 0) await db.sessions.bulkPut(sessions);
  }).catch((err) => console.error('Failed to persist sessions', err));
};

export const replaceSessionsFromRemote = (sessions: FocusSession[]): void => {
  cache.sessions = sessions;
  window.dispatchEvent(
    new CustomEvent(SESSIONS_UPDATED_EVENT, {
      detail: { type: 'replace', source: 'remote' },
    })
  );
  void db.transaction('rw', db.sessions, async () => {
    await db.sessions.clear();
    if (sessions.length > 0) await db.sessions.bulkPut(sessions);
  }).catch((err) => console.error('Failed to persist remote sessions', err));
};

export const clearLocalUserData = async (): Promise<void> => {
  cache.todos = [];
  cache.sessions = [];
  cache.projects = [];
  cache.customBackground = null;
  window.dispatchEvent(new CustomEvent('todosUpdated', { detail: [] }));
  window.dispatchEvent(
    new CustomEvent(SESSIONS_UPDATED_EVENT, {
      detail: { type: 'replace', source: 'remote' },
    })
  );
  try {
    await db.transaction('rw', db.todos, db.sessions, db.projects, db.assets, async () => {
      await db.todos.clear();
      await db.sessions.clear();
      await db.projects.clear();
      await db.assets.clear();
    });
  } catch (err) {
    console.error('Failed to clear local user data', err);
  }
};
