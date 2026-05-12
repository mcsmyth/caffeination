import { db, FocusSession } from './db';
import type { TodoItem, Project } from '../utils/todoUtils';

export const SESSIONS_UPDATED_EVENT = 'sessionsUpdated';

export const generateSessionId = (): string =>
  `session-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;

export const logSession = async (session: FocusSession): Promise<void> => {
  try {
    await db.sessions.put(session);
    window.dispatchEvent(new CustomEvent(SESSIONS_UPDATED_EVENT));
  } catch (err) {
    console.error('Failed to log session', err);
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

interface CacheShape {
  todos: TodoItem[];
  projects: Project[];
}

const cache: CacheShape = {
  todos: [],
  projects: [],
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
      const [todos, projects] = await Promise.all([
        db.todos.toArray(),
        db.projects.toArray(),
      ]);
      cache.todos = todos.filter(isValidTodo);
      cache.projects = projects.filter(isValidProject);
      initialized = true;
    } catch (error) {
      console.error('Failed to initialize store, falling back to legacy localStorage reads', error);
      cache.todos = readLegacyArray<TodoItem>(TODOS_LEGACY_KEY, isValidTodo);
      cache.projects = readLegacyArray<Project>(PROJECTS_LEGACY_KEY, isValidProject);
      initialized = true;
    }
  })();

  return initPromise;
};

export const getCachedTodos = (): TodoItem[] => cache.todos;
export const getCachedProjects = (): Project[] => cache.projects;

export const replaceTodos = (todos: TodoItem[]): void => {
  cache.todos = todos;
  void db.transaction('rw', db.todos, async () => {
    await db.todos.clear();
    if (todos.length > 0) await db.todos.bulkPut(todos);
  }).catch((err) => console.error('Failed to persist todos', err));
};

export const replaceProjects = (projects: Project[]): void => {
  cache.projects = projects;
  void db.transaction('rw', db.projects, async () => {
    await db.projects.clear();
    if (projects.length > 0) await db.projects.bulkPut(projects);
  }).catch((err) => console.error('Failed to persist projects', err));
};
