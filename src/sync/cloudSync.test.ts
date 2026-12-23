jest.mock('../firebase/config', () => ({
  isFirebaseConfigured: false,
  firebaseApp: null,
  auth: null,
  firestoreDb: null,
  OperationType: {
    CREATE: 'create',
    UPDATE: 'update',
    DELETE: 'delete',
    LIST: 'list',
    GET: 'get',
    WRITE: 'write',
  },
  handleFirestoreError: (err: unknown) => {
    throw err;
  },
}));

import {
  buildDailySummaries,
  mergeSessions,
  mergeTodos,
  sanitizeSessionForFirestore,
  sanitizeTodoForFirestore,
} from './cloudSync';
import { FocusSession } from '../db/db';
import { TodoItem } from '../utils/todoUtils';

describe('cloudSync pure merge & sanitization', () => {
  it('merges local and remote todos additively and resolves conflicts by newest updatedAt', () => {
    const local: TodoItem[] = [
      { id: 'local-only', text: 'Guest task', completed: false, createdAt: 100, updatedAt: 100, order: 300 },
      { id: 'shared-1', text: 'Local newer edit', completed: true, createdAt: 100, updatedAt: 500, completedAt: 500, order: 200 },
      { id: 'shared-2', text: 'Stale local edit', completed: false, createdAt: 100, updatedAt: 200, order: 100 },
    ];
    const remote: TodoItem[] = [
      { id: 'remote-only', text: 'Cloud task', completed: false, createdAt: 150, updatedAt: 150, order: 400 },
      { id: 'shared-1', text: 'Older cloud edit', completed: false, createdAt: 100, updatedAt: 300, order: 200 },
      { id: 'shared-2', text: 'Newer cloud edit', completed: true, createdAt: 100, updatedAt: 600, completedAt: 600, order: 100 },
    ];

    const { merged, toPush } = mergeTodos(local, remote);

    expect(merged.map((t) => t.id)).toEqual(['remote-only', 'local-only', 'shared-1', 'shared-2']);
    expect(merged.find((t) => t.id === 'shared-1')?.text).toBe('Local newer edit');
    expect(merged.find((t) => t.id === 'shared-2')?.text).toBe('Newer cloud edit');
    expect(toPush.map((t) => t.id).sort()).toEqual(['local-only', 'shared-1']);
  });

  it('merges local and remote sessions additively sorted by startedAt', () => {
    const local: FocusSession[] = [
      { id: 's-local', startedAt: 2000, endedAt: 3500, durationSeconds: 1500, completed: true, kind: 'focus', updatedAt: 3500 },
      { id: 's-shared', startedAt: 1000, endedAt: 2500, durationSeconds: 1500, completed: true, kind: 'focus', updatedAt: 2500 },
    ];
    const remote: FocusSession[] = [
      { id: 's-remote', startedAt: 500, endedAt: 2000, durationSeconds: 1500, completed: true, kind: 'focus', updatedAt: 2000 },
      { id: 's-shared', startedAt: 1000, endedAt: 2500, durationSeconds: 1500, completed: true, kind: 'focus', updatedAt: 2600 },
    ];

    const { merged, toPush } = mergeSessions(local, remote);

    expect(merged.map((s) => s.id)).toEqual(['s-remote', 's-shared', 's-local']);
    expect(toPush.map((s) => s.id)).toEqual(['s-local']);
  });

  it('builds daily summaries from completed focus sessions (ignoring breaks) and completed todos', () => {
    const day1 = new Date(2026, 4, 10, 10, 0, 0).getTime();
    const day1Later = new Date(2026, 4, 10, 14, 0, 0).getTime();
    const sessions: FocusSession[] = [
      { id: 'f1', startedAt: day1, endedAt: day1 + 1500_000, durationSeconds: 1500, completed: true, kind: 'focus' },
      { id: 'b1', startedAt: day1 + 1600_000, endedAt: day1 + 1900_000, durationSeconds: 300, completed: true, kind: 'break' },
      { id: 'f2', startedAt: day1Later, endedAt: day1Later + 1800_000, durationSeconds: 1800, completed: true, kind: 'focus' },
    ];
    const todos: TodoItem[] = [
      { id: 't1', text: 'Ship feature', completed: true, createdAt: day1, completedAt: day1Later, order: 1 },
      { id: 't2', text: 'Still open', completed: false, createdAt: day1, order: 2 },
    ];

    const summaries = buildDailySummaries(sessions, todos, 1778400000000);
    expect(summaries).toHaveLength(1);
    expect(summaries[0]).toEqual({
      dateKey: '2026-05-10',
      focusSeconds: 3300,
      sessionCount: 2,
      tasksCompleted: 1,
      updatedAt: 1778400000000,
    });
  });

  it('sanitizes todos and sessions to satisfy Firestore rules bounds and strip undefined fields', () => {
    const todoDoc = sanitizeTodoForFirestore({
      id: 'todo-1',
      text: '   Write tests   ',
      completed: false,
      createdAt: 1000,
      order: 1000,
      timeEstimateMinutes: undefined,
      minutesAccumulated: 25,
    });

    expect(todoDoc.text).toBe('Write tests');
    expect('timeEstimateMinutes' in todoDoc).toBe(false);
    expect(todoDoc.minutesAccumulated).toBe(25);
    expect(typeof todoDoc.updatedAt).toBe('number');

    const sessionDoc = sanitizeSessionForFirestore({
      id: 'sess-1',
      startedAt: 5000,
      endedAt: 4000, // corrupted endedAt < startedAt
      durationSeconds: 0, // below min 1
      completed: true,
      taskIds: undefined,
    });

    expect(sessionDoc.endedAt).toBe(5000);
    expect(sessionDoc.durationSeconds).toBe(1);
    expect(sessionDoc.kind).toBe('focus');
    expect('taskIds' in sessionDoc).toBe(false);
  });
});
