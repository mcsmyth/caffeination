import { getCachedSessions } from '../db/store';
import { loadTodos } from './todoUtils';

export interface UnifiedFocusEntry {
  timestamp: number;
  durationSeconds: number;
  source: 'session' | 'todo';
  taskCount: number;
}

/**
 * Combines completed focus sessions from IndexedDB with legacy completed-todo
 * time entries that are not already covered by a logged focus session.
 */
export const getUnifiedFocusEntries = (): UnifiedFocusEntry[] => {
  const sessions = getCachedSessions();
  const todos = loadTodos();

  const focusSessions = sessions.filter(
    (s) => s.completed && s.kind !== 'break' && s.durationSeconds > 0
  );

  const coveredTaskIds = new Set<string>();
  const entries: UnifiedFocusEntry[] = [];

  for (const session of focusSessions) {
    if (session.taskIds) {
      for (const taskId of session.taskIds) {
        coveredTaskIds.add(taskId);
      }
    }
    entries.push({
      timestamp: session.endedAt || session.startedAt,
      durationSeconds: session.durationSeconds,
      source: 'session',
      taskCount: session.taskIds?.length ?? 0,
    });
  }

  // Include legacy completed todos (or mid-session checkoffs whose timer didn't finish)
  // without double-counting tasks completed during an already-logged focus session.
  for (const todo of todos) {
    if (todo.completed && todo.timeSpent && todo.timeSpent > 0 && todo.completedAt) {
      const completedAt = todo.completedAt;
      const coveredBySession =
        coveredTaskIds.has(todo.id) ||
        focusSessions.some(
          (s) => completedAt >= s.startedAt && completedAt <= s.endedAt + 2000
        );

      if (!coveredBySession) {
        entries.push({
          timestamp: completedAt,
          durationSeconds: todo.timeSpent,
          source: 'todo',
          taskCount: 1,
        });
      }
    }
  }

  return entries;
};

/**
 * Formats a timestamp to a local YYYY-MM-DD key (avoids UTC date shifting).
 */
export const toLocalDateKey = (timestamp: number): string => {
  const date = new Date(timestamp);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};
