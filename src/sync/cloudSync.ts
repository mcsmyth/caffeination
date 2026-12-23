import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
  deleteDoc,
  writeBatch,
  Unsubscribe,
} from 'firebase/firestore';
import { FocusSession } from '../db/db';
import {
  getCachedSessions,
  getCachedTodos,
  replaceSessionsFromRemote,
  replaceTodosFromRemote,
  SESSIONS_UPDATED_EVENT,
} from '../db/store';
import {
  firestoreDb,
  handleFirestoreError,
  isFirebaseConfigured,
  OperationType,
} from '../firebase/config';
import { AMBIENT_CHANGED_EVENT } from '../utils/ambientSoundEngine';
import { CHIME_CHANGED_EVENT } from '../utils/chimeUtils';
import { toLocalDateKey } from '../utils/focusStatsUtils';
import { GOAL_UPDATED_EVENT } from '../utils/goalsUtils';
import {
  CYCLE_SETTINGS_CHANGED_EVENT,
  MUSIC_VOLUME_CHANGED_EVENT,
  VISUAL_PREFS_CHANGED_EVENT,
} from '../utils/settingsUtils';
import { getStreakData } from '../utils/streakUtils';
import { TodoItem } from '../utils/todoUtils';
import { WAKE_LOCK_CHANGED_EVENT } from '../utils/wakeLockUtils';
import { BrewDrinkId } from '../config/brewDrinks';
import {
  getLoyaltyState,
  LOYALTY_UPDATED_EVENT,
  LoyaltyState,
  mergeLoyaltyStates,
  sanitizeDrinkId,
  sanitizeLoyaltyState,
  saveLoyaltyState,
} from '../utils/loyaltyUtils';
import {
  applyRemotePreferences,
  collectLocalPreferences,
  getLocalLongestStreak,
  isApplyingRemoteSync,
  sanitizePreferences,
  setLocalLongestStreak,
  SyncedPreferences,
  touchLocalPreferencesUpdatedAt,
  withRemoteSyncGuard,
} from './preferencesAdapter';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'error';

export interface UserStatsDoc {
  longestStreak: number;
  totalFocusSeconds: number;
  totalSessions: number;
  updatedAt: number;
}

export interface UserProfileDoc {
  uid: string;
  displayName: string;
  tagline: string;
  timezone: string;
  email?: string;
  photoURL?: string;
  createdAt: number;
  updatedAt: number;
  preferences: SyncedPreferences;
  stats: UserStatsDoc;
  loyalty?: LoyaltyState;
}

export interface DailySummaryDoc {
  dateKey: string;
  focusSeconds: number;
  sessionCount: number;
  tasksCompleted: number;
  updatedAt: number;
}

export interface FirestoreTodoDoc {
  id: string;
  text: string;
  completed: boolean;
  createdAt: number;
  updatedAt: number;
  order: number;
  completedAt?: number;
  sessionId?: number;
  timeSpent?: number;
  projectId?: string;
  timeEstimateMinutes?: number;
  minutesAccumulated?: number;
}

export interface FirestoreSessionDoc {
  id: string;
  startedAt: number;
  endedAt: number;
  durationSeconds: number;
  completed: boolean;
  kind: 'focus' | 'break';
  drinkId?: BrewDrinkId;
  updatedAt: number;
  taskIds?: string[];
}

export const getDefaultTimezone = (): string => {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (tz && tz.length >= 1 && tz.length <= 100) return tz;
  } catch {}
  return 'UTC';
};

const clampInt = (val: unknown, min: number, max: number, fallback: number): number => {
  if (typeof val !== 'number' || Number.isNaN(val) || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
};

export const sanitizeTodoForFirestore = (todo: TodoItem): FirestoreTodoDoc => {
  const now = Date.now();
  const createdAt = clampInt(todo.createdAt, 0, 9999999999999, now);
  const updatedAt = clampInt(todo.updatedAt ?? todo.completedAt ?? createdAt, 0, 9999999999999, now);
  const trimmedText = (todo.text || 'Untitled task').trim().slice(0, 500) || 'Untitled task';

  const docData: FirestoreTodoDoc = {
    id: String(todo.id).slice(0, 128),
    text: trimmedText,
    completed: Boolean(todo.completed),
    createdAt,
    updatedAt,
    order: typeof todo.order === 'number' && Number.isFinite(todo.order) ? todo.order : createdAt,
  };

  if (typeof todo.completedAt === 'number' && todo.completedAt >= 0) {
    docData.completedAt = Math.round(todo.completedAt);
  }
  if (typeof todo.sessionId === 'number' && todo.sessionId >= 0) {
    docData.sessionId = Math.round(todo.sessionId);
  }
  if (typeof todo.timeSpent === 'number' && todo.timeSpent >= 0) {
    docData.timeSpent = clampInt(todo.timeSpent, 0, 86400, 0);
  }
  if (typeof todo.projectId === 'string' && todo.projectId.length <= 128) {
    docData.projectId = todo.projectId;
  }
  if (typeof todo.timeEstimateMinutes === 'number' && todo.timeEstimateMinutes >= 0) {
    docData.timeEstimateMinutes = clampInt(todo.timeEstimateMinutes, 0, 1440, 0);
  }
  if (typeof todo.minutesAccumulated === 'number' && todo.minutesAccumulated >= 0) {
    docData.minutesAccumulated = clampInt(todo.minutesAccumulated, 0, 100000, 0);
  }

  return docData;
};

export const sanitizeSessionForFirestore = (session: FocusSession): FirestoreSessionDoc => {
  const now = Date.now();
  const startedAt = clampInt(session.startedAt, 0, 9999999999999, now);
  const rawEndedAt = clampInt(session.endedAt, 0, 9999999999999, startedAt);
  const endedAt = Math.max(startedAt, rawEndedAt);
  const durationSeconds = clampInt(session.durationSeconds, 1, 86400, 60);
  const updatedAt = clampInt(session.updatedAt ?? endedAt, 0, 9999999999999, now);

  const docData: FirestoreSessionDoc = {
    id: String(session.id).slice(0, 128),
    startedAt,
    endedAt,
    durationSeconds,
    completed: Boolean(session.completed),
    kind: session.kind === 'break' ? 'break' : 'focus',
    updatedAt,
  };

  if (session.drinkId) {
    docData.drinkId = sanitizeDrinkId(session.drinkId);
  }

  if (Array.isArray(session.taskIds) && session.taskIds.length > 0) {
    docData.taskIds = session.taskIds
      .filter((id): id is string => typeof id === 'string' && id.length > 0)
      .slice(0, 100);
  }

  return docData;
};

/**
 * Pure additive merge of local and remote todos by ID.
 * When both contain the same ID, the item with the newer `updatedAt` wins.
 */
export const mergeTodos = (
  local: TodoItem[],
  remote: TodoItem[]
): { merged: TodoItem[]; toPush: TodoItem[] } => {
  const map = new Map<string, TodoItem>();
  const toPush: TodoItem[] = [];

  for (const r of remote) {
    map.set(r.id, r);
  }

  for (const l of local) {
    const existing = map.get(l.id);
    if (!existing) {
      map.set(l.id, l);
      toPush.push(l);
    } else {
      const localTs = l.updatedAt ?? l.completedAt ?? l.createdAt;
      const remoteTs = existing.updatedAt ?? existing.completedAt ?? existing.createdAt;
      if (localTs > remoteTs) {
        map.set(l.id, l);
        toPush.push(l);
      }
    }
  }

  const merged = Array.from(map.values()).sort((a, b) => b.order - a.order);
  return { merged, toPush };
};

/**
 * Pure additive merge of local and remote focus sessions by ID.
 */
export const mergeSessions = (
  local: FocusSession[],
  remote: FocusSession[]
): { merged: FocusSession[]; toPush: FocusSession[] } => {
  const map = new Map<string, FocusSession>();
  const toPush: FocusSession[] = [];

  for (const r of remote) {
    map.set(r.id, r);
  }

  for (const l of local) {
    const existing = map.get(l.id);
    if (!existing) {
      map.set(l.id, l);
      toPush.push(l);
    } else {
      const localTs = l.updatedAt ?? l.endedAt;
      const remoteTs = existing.updatedAt ?? existing.endedAt;
      if (localTs > remoteTs) {
        map.set(l.id, l);
        toPush.push(l);
      }
    }
  }

  const merged = Array.from(map.values()).sort((a, b) => a.startedAt - b.startedAt);
  return { merged, toPush };
};

/**
 * Aggregates focus sessions and completed todos into per-day summary records.
 */
export const buildDailySummaries = (
  sessions: FocusSession[],
  todos: TodoItem[],
  now: number = Date.now()
): DailySummaryDoc[] => {
  const byDay = new Map<string, { focusSeconds: number; sessionCount: number; tasksCompleted: number }>();

  for (const s of sessions) {
    if (!s.completed || s.kind === 'break') continue;
    const key = toLocalDateKey(s.endedAt || s.startedAt);
    const bucket = byDay.get(key) ?? { focusSeconds: 0, sessionCount: 0, tasksCompleted: 0 };
    bucket.focusSeconds = Math.min(86400, bucket.focusSeconds + Math.max(0, Math.round(s.durationSeconds)));
    bucket.sessionCount = Math.min(500, bucket.sessionCount + 1);
    byDay.set(key, bucket);
  }

  for (const t of todos) {
    if (!t.completed || !t.completedAt) continue;
    const key = toLocalDateKey(t.completedAt);
    const bucket = byDay.get(key) ?? { focusSeconds: 0, sessionCount: 0, tasksCompleted: 0 };
    bucket.tasksCompleted = Math.min(500, bucket.tasksCompleted + 1);
    byDay.set(key, bucket);
  }

  const summaries: DailySummaryDoc[] = [];
  byDay.forEach((vals, dateKey) => {
    if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dateKey)) {
      summaries.push({
        dateKey,
        focusSeconds: vals.focusSeconds,
        sessionCount: vals.sessionCount,
        tasksCompleted: vals.tasksCompleted,
        updatedAt: now,
      });
    }
  });
  return summaries;
};

export const computeLifetimeStats = (
  sessions: FocusSession[],
  existingLongestStreak: number = 0,
  now: number = Date.now()
): UserStatsDoc => {
  let totalFocusSeconds = 0;
  let totalSessions = 0;
  for (const s of sessions) {
    if (!s.completed || s.kind === 'break') continue;
    totalFocusSeconds += Math.max(0, Math.round(s.durationSeconds));
    totalSessions += 1;
  }

  const localStreak = getStreakData().longest;
  const longestStreak = Math.min(
    10000,
    Math.max(existingLongestStreak, getLocalLongestStreak(), localStreak)
  );

  return {
    longestStreak,
    totalFocusSeconds: Math.min(1000000000, totalFocusSeconds),
    totalSessions: Math.min(1000000, totalSessions),
    updatedAt: now,
  };
};

const commitChunkedWrites = async (
  operations: Array<(batch: ReturnType<typeof writeBatch>) => void>
): Promise<void> => {
  if (!firestoreDb || operations.length === 0) return;
  const CHUNK_SIZE = 400;
  for (let i = 0; i < operations.length; i += CHUNK_SIZE) {
    const batch = writeBatch(firestoreDb);
    const slice = operations.slice(i, i + CHUNK_SIZE);
    slice.forEach((op) => op(batch));
    await batch.commit();
  }
};

const sanitizeProfileForFirestore = (profile: UserProfileDoc): UserProfileDoc => {
  const safeDisplayName = (profile.displayName || 'Coffee Focus User').trim().slice(0, 100) || 'Coffee Focus User';
  const safeTagline = (profile.tagline ?? '').trim().slice(0, 160);
  const safeTimezone = (profile.timezone || getDefaultTimezone()).trim().slice(0, 100) || 'UTC';
  const now = Date.now();

  const out: UserProfileDoc = {
    uid: profile.uid.slice(0, 128),
    displayName: safeDisplayName,
    tagline: safeTagline,
    timezone: safeTimezone,
    createdAt: clampInt(profile.createdAt, 0, 9999999999999, now),
    updatedAt: clampInt(profile.updatedAt, 0, 9999999999999, now),
    preferences: sanitizePreferences(profile.preferences, now),
    stats: {
      longestStreak: clampInt(profile.stats?.longestStreak, 0, 10000, 0),
      totalFocusSeconds: clampInt(profile.stats?.totalFocusSeconds, 0, 1000000000, 0),
      totalSessions: clampInt(profile.stats?.totalSessions, 0, 1000000, 0),
      updatedAt: clampInt(profile.stats?.updatedAt, 0, 9999999999999, now),
    },
    loyalty: sanitizeLoyaltyState(profile.loyalty ?? getLoyaltyState(), now),
  };

  if (typeof profile.email === 'string' && profile.email.trim().length > 0) {
    out.email = profile.email.trim().slice(0, 320);
  }
  if (
    typeof profile.photoURL === 'string' &&
    (profile.photoURL.startsWith('https://') || profile.photoURL.startsWith('http://'))
  ) {
    out.photoURL = profile.photoURL.slice(0, 2048);
  }

  return out;
};

/**
 * Performs initial bidirectional merge on sign-in:
 * - Loads remote profile, todos, and sessions from Firestore.
 * - Merges local guest IndexedDB data with cloud data by ID (additive, newer updatedAt wins).
 * - Syncs preferences, loyalty punch card & lifetime stats and backfills dailySummaries.
 */
export const reconcileOnSignIn = async (user: User): Promise<UserProfileDoc> => {
  if (!isFirebaseConfigured || !firestoreDb) {
    throw new Error('Firebase is not configured.');
  }

  const uid = user.uid;
  const userDocRef = doc(firestoreDb, 'users', uid);
  const todosColRef = collection(firestoreDb, 'users', uid, 'todos');
  const sessionsColRef = collection(firestoreDb, 'users', uid, 'sessions');

  let remoteProfile: UserProfileDoc | null = null;
  let remoteTodos: TodoItem[] = [];
  let remoteSessions: FocusSession[] = [];

  try {
    const [profileSnap, todosSnap, sessionsSnap] = await Promise.all([
      getDoc(userDocRef),
      getDocs(todosColRef),
      getDocs(sessionsColRef),
    ]);

    if (profileSnap.exists()) {
      remoteProfile = profileSnap.data() as UserProfileDoc;
    }
    remoteTodos = todosSnap.docs.map((d) => d.data() as TodoItem);
    remoteSessions = sessionsSnap.docs.map((d) => d.data() as FocusSession);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  const localTodos = getCachedTodos();
  const localSessions = getCachedSessions();

  const { merged: mergedTodos, toPush: todosToPush } = mergeTodos(localTodos, remoteTodos);
  const { merged: mergedSessions, toPush: sessionsToPush } = mergeSessions(
    localSessions,
    remoteSessions
  );

  // Apply merged collections locally under sync guard
  withRemoteSyncGuard(() => {
    replaceTodosFromRemote(mergedTodos);
    replaceSessionsFromRemote(mergedSessions);
  });

  const now = Date.now();
  const localPrefs = collectLocalPreferences();
  let effectivePrefs: SyncedPreferences;

  if (remoteProfile?.preferences) {
    const remotePrefs = sanitizePreferences(remoteProfile.preferences, remoteProfile.updatedAt || now);
    if (remotePrefs.updatedAt >= localPrefs.updatedAt || localPrefs.updatedAt === 0) {
      effectivePrefs = applyRemotePreferences(remotePrefs);
    } else {
      effectivePrefs = localPrefs;
    }
  } else {
    effectivePrefs = localPrefs;
  }

  const mergedLoyalty = mergeLoyaltyStates(getLoyaltyState(), remoteProfile?.loyalty);
  withRemoteSyncGuard(() => {
    saveLoyaltyState(mergedLoyalty, 'remote');
  });

  const stats = computeLifetimeStats(
    mergedSessions,
    remoteProfile?.stats?.longestStreak ?? 0,
    now
  );
  setLocalLongestStreak(stats.longestStreak);

  const nextProfile = sanitizeProfileForFirestore({
    uid,
    displayName:
      remoteProfile?.displayName ||
      user.displayName ||
      user.email?.split('@')[0] ||
      'Coffee Focus User',
    tagline: remoteProfile?.tagline ?? '',
    timezone: remoteProfile?.timezone || getDefaultTimezone(),
    email: user.email || remoteProfile?.email || undefined,
    photoURL: user.photoURL || remoteProfile?.photoURL || undefined,
    createdAt: remoteProfile?.createdAt ?? now,
    updatedAt: now,
    preferences: effectivePrefs,
    stats,
    loyalty: mergedLoyalty,
  });

  const dailySummaries = buildDailySummaries(mergedSessions, mergedTodos, now);

  try {
    const writes: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    writes.push((b) => b.set(userDocRef, nextProfile));

    for (const todo of todosToPush) {
      const ref = doc(firestoreDb, 'users', uid, 'todos', todo.id);
      writes.push((b) => b.set(ref, sanitizeTodoForFirestore(todo)));
    }
    for (const session of sessionsToPush) {
      const ref = doc(firestoreDb, 'users', uid, 'sessions', session.id);
      writes.push((b) => b.set(ref, sanitizeSessionForFirestore(session)));
    }
    for (const summary of dailySummaries) {
      const ref = doc(firestoreDb, 'users', uid, 'dailySummaries', summary.dateKey);
      writes.push((b) => b.set(ref, summary));
    }

    await commitChunkedWrites(writes);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }

  return nextProfile;
};

export interface RealtimeSyncCallbacks {
  onProfileUpdate: (profile: UserProfileDoc) => void;
  onSyncStatusChange: (status: SyncStatus, errorMessage?: string) => void;
  onSyncedTimestamp: (ts: number) => void;
}

/**
 * Starts bidirectional realtime listeners for a signed-in user:
 * - Inbound: Firestore onSnapshot on profile, todos, and sessions.
 * - Outbound: Debounced sync on local todosUpdated, sessionsUpdated, loyaltyStateUpdated, and preference changes.
 */
export const startRealtimeSync = (
  uid: string,
  initialProfile: UserProfileDoc,
  callbacks: RealtimeSyncCallbacks
): (() => void) => {
  if (!isFirebaseConfigured || !firestoreDb) {
    return () => {};
  }

  const db = firestoreDb;
  let active = true;
  let latestProfile: UserProfileDoc = initialProfile;
  let knownTodoIds = new Set<string>(getCachedTodos().map((t) => t.id));
  let prefsDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let todosDebounceTimer: ReturnType<typeof setTimeout> | null = null;

  const userDocRef = doc(db, 'users', uid);
  const todosColRef = collection(db, 'users', uid, 'todos');
  const sessionsColRef = collection(db, 'users', uid, 'sessions');

  const unsubs: Unsubscribe[] = [];

  // 1. Inbound: Profile, Preferences & Loyalty listener
  unsubs.push(
    onSnapshot(
      userDocRef,
      (snap) => {
        if (!active || !snap.exists()) return;
        const remote = snap.data() as UserProfileDoc;
        latestProfile = remote;
        callbacks.onProfileUpdate(remote);

        if (remote.preferences) {
          const localTs = collectLocalPreferences().updatedAt;
          if (remote.preferences.updatedAt > localTs) {
            applyRemotePreferences(remote.preferences);
          }
        }
        if (remote.loyalty) {
          const localLoyalty = getLoyaltyState();
          if (
            remote.loyalty.updatedAt > localLoyalty.updatedAt ||
            remote.loyalty.totalStamps > localLoyalty.totalStamps
          ) {
            const merged = mergeLoyaltyStates(localLoyalty, remote.loyalty);
            withRemoteSyncGuard(() => {
              saveLoyaltyState(merged, 'remote');
            });
          }
        }
        if (remote.stats && remote.stats.longestStreak > getLocalLongestStreak()) {
          setLocalLongestStreak(remote.stats.longestStreak);
        }
        callbacks.onSyncStatusChange('synced');
        callbacks.onSyncedTimestamp(Date.now());
      },
      (err) => {
        if (!active) return;
        callbacks.onSyncStatusChange('error', err.message);
        try {
          handleFirestoreError(err, OperationType.GET, `users/${uid}`);
        } catch {}
      }
    )
  );

  // 2. Inbound: Todos listener
  unsubs.push(
    onSnapshot(
      todosColRef,
      (snap) => {
        if (!active || snap.metadata.hasPendingWrites) return;
        const remoteTodos = snap.docs
          .map((d) => d.data() as TodoItem)
          .sort((a, b) => b.order - a.order);
        knownTodoIds = new Set(remoteTodos.map((t) => t.id));
        withRemoteSyncGuard(() => {
          replaceTodosFromRemote(remoteTodos);
        });
        callbacks.onSyncStatusChange('synced');
        callbacks.onSyncedTimestamp(Date.now());
      },
      (err) => {
        if (!active) return;
        callbacks.onSyncStatusChange('error', err.message);
        try {
          handleFirestoreError(err, OperationType.LIST, `users/${uid}/todos`);
        } catch {}
      }
    )
  );

  // 3. Inbound: Sessions listener
  unsubs.push(
    onSnapshot(
      sessionsColRef,
      (snap) => {
        if (!active || snap.metadata.hasPendingWrites) return;
        const remoteSessions = snap.docs
          .map((d) => d.data() as FocusSession)
          .sort((a, b) => a.startedAt - b.startedAt);
        withRemoteSyncGuard(() => {
          replaceSessionsFromRemote(remoteSessions);
        });
        callbacks.onSyncStatusChange('synced');
        callbacks.onSyncedTimestamp(Date.now());
      },
      (err) => {
        if (!active) return;
        callbacks.onSyncStatusChange('error', err.message);
        try {
          handleFirestoreError(err, OperationType.LIST, `users/${uid}/sessions`);
        } catch {}
      }
    )
  );

  // 4. Outbound: Preferences & Loyalty sync (debounced)
  const schedulePrefsPush = () => {
    if (!active || isApplyingRemoteSync()) return;
    if (prefsDebounceTimer) clearTimeout(prefsDebounceTimer);
    prefsDebounceTimer = setTimeout(async () => {
      if (!active) return;
      callbacks.onSyncStatusChange('syncing');
      try {
        const now = touchLocalPreferencesUpdatedAt();
        const prefs = collectLocalPreferences(now);
        const stats = computeLifetimeStats(
          getCachedSessions(),
          latestProfile.stats?.longestStreak ?? 0,
          now
        );
        const updatedProfile = sanitizeProfileForFirestore({
          ...latestProfile,
          updatedAt: now,
          preferences: prefs,
          stats,
          loyalty: getLoyaltyState(),
        });
        await setDoc(userDocRef, updatedProfile);
        latestProfile = updatedProfile;
        callbacks.onProfileUpdate(updatedProfile);
        callbacks.onSyncStatusChange('synced');
        callbacks.onSyncedTimestamp(Date.now());
      } catch (err) {
        callbacks.onSyncStatusChange(
          typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
          err instanceof Error ? err.message : 'Sync failed'
        );
        try {
          handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
        } catch {}
      }
    }, 500);
  };

  // 5. Outbound: Todos sync (debounced)
  const handleTodosUpdated = () => {
    if (!active || isApplyingRemoteSync()) return;
    if (todosDebounceTimer) clearTimeout(todosDebounceTimer);
    todosDebounceTimer = setTimeout(async () => {
      if (!active) return;
      callbacks.onSyncStatusChange('syncing');
      try {
        const currentTodos = getCachedTodos();
        const currentIds = new Set(currentTodos.map((t) => t.id));
        const deletedIds: string[] = [];
        knownTodoIds.forEach((id) => {
          if (!currentIds.has(id)) deletedIds.push(id);
        });

        const writes: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
        for (const todo of currentTodos) {
          const ref = doc(db, 'users', uid, 'todos', todo.id);
          writes.push((b) => b.set(ref, sanitizeTodoForFirestore(todo)));
        }
        for (const delId of deletedIds) {
          const ref = doc(db, 'users', uid, 'todos', delId);
          writes.push((b) => b.delete(ref));
        }

        const todayKey = toLocalDateKey(Date.now());
        const summaries = buildDailySummaries(getCachedSessions(), currentTodos);
        const todaySummary = summaries.find((s) => s.dateKey === todayKey);
        if (todaySummary) {
          const summaryRef = doc(db, 'users', uid, 'dailySummaries', todaySummary.dateKey);
          writes.push((b) => b.set(summaryRef, todaySummary));
        }

        await commitChunkedWrites(writes);
        knownTodoIds = currentIds;
        callbacks.onSyncStatusChange('synced');
        callbacks.onSyncedTimestamp(Date.now());
      } catch (err) {
        callbacks.onSyncStatusChange(
          typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
          err instanceof Error ? err.message : 'Task sync failed'
        );
        try {
          handleFirestoreError(err, OperationType.WRITE, `users/${uid}/todos`);
        } catch {}
      }
    }, 400);
  };

  // 6. Outbound: Sessions sync (immediate on log/delete)
  const handleSessionsUpdated = async (event: Event) => {
    if (!active || isApplyingRemoteSync()) return;
    const custom = event as CustomEvent<{
      type?: 'log' | 'delete' | 'replace';
      session?: FocusSession;
      id?: string;
      source?: 'local' | 'remote';
    }>;
    if (custom.detail?.source === 'remote') return;

    callbacks.onSyncStatusChange('syncing');
    try {
      const now = Date.now();
      const writes: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

      if (custom.detail?.type === 'log' && custom.detail.session) {
        const s = custom.detail.session;
        const ref = doc(db, 'users', uid, 'sessions', s.id);
        writes.push((b) => b.set(ref, sanitizeSessionForFirestore(s)));
      } else if (custom.detail?.type === 'delete' && custom.detail.id) {
        const ref = doc(db, 'users', uid, 'sessions', custom.detail.id);
        writes.push((b) => b.delete(ref));
      } else {
        for (const s of getCachedSessions()) {
          const ref = doc(db, 'users', uid, 'sessions', s.id);
          writes.push((b) => b.set(ref, sanitizeSessionForFirestore(s)));
        }
      }

      const allSessions = getCachedSessions();
      const stats = computeLifetimeStats(
        allSessions,
        latestProfile.stats?.longestStreak ?? 0,
        now
      );
      setLocalLongestStreak(stats.longestStreak);

      const updatedProfile = sanitizeProfileForFirestore({
        ...latestProfile,
        updatedAt: now,
        stats,
        loyalty: getLoyaltyState(),
      });
      writes.push((b) => b.set(userDocRef, updatedProfile));

      const summaries = buildDailySummaries(allSessions, getCachedTodos(), now);
      for (const summary of summaries) {
        const sRef = doc(db, 'users', uid, 'dailySummaries', summary.dateKey);
        writes.push((b) => b.set(sRef, summary));
      }

      await commitChunkedWrites(writes);
      latestProfile = updatedProfile;
      callbacks.onProfileUpdate(updatedProfile);
      callbacks.onSyncStatusChange('synced');
      callbacks.onSyncedTimestamp(Date.now());
    } catch (err) {
      callbacks.onSyncStatusChange(
        typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error',
        err instanceof Error ? err.message : 'Session sync failed'
      );
      try {
        handleFirestoreError(err, OperationType.WRITE, `users/${uid}/sessions`);
      } catch {}
    }
  };

  const handleLoyaltyUpdated = (event: Event) => {
    const custom = event as CustomEvent<{ source?: 'local' | 'remote' }>;
    if (custom.detail?.source === 'remote') return;
    schedulePrefsPush();
  };

  const prefEvents = [
    GOAL_UPDATED_EVENT,
    'coffeeShopImageChanged',
    'selectedSongChanged',
    MUSIC_VOLUME_CHANGED_EVENT,
    'musicMuteToggled',
    AMBIENT_CHANGED_EVENT,
    CHIME_CHANGED_EVENT,
    CYCLE_SETTINGS_CHANGED_EVENT,
    VISUAL_PREFS_CHANGED_EVENT,
    WAKE_LOCK_CHANGED_EVENT,
    'localPreferenceChanged',
  ];

  const handleOnline = () => callbacks.onSyncStatusChange('synced');
  const handleOffline = () => callbacks.onSyncStatusChange('offline');

  window.addEventListener('todosUpdated', handleTodosUpdated);
  window.addEventListener(SESSIONS_UPDATED_EVENT, handleSessionsUpdated);
  window.addEventListener(LOYALTY_UPDATED_EVENT, handleLoyaltyUpdated);
  prefEvents.forEach((evt) => window.addEventListener(evt, schedulePrefsPush));
  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);

  return () => {
    active = false;
    if (prefsDebounceTimer) clearTimeout(prefsDebounceTimer);
    if (todosDebounceTimer) clearTimeout(todosDebounceTimer);
    unsubs.forEach((u) => u());
    window.removeEventListener('todosUpdated', handleTodosUpdated);
    window.removeEventListener(SESSIONS_UPDATED_EVENT, handleSessionsUpdated);
    window.removeEventListener(LOYALTY_UPDATED_EVENT, handleLoyaltyUpdated);
    prefEvents.forEach((evt) => window.removeEventListener(evt, schedulePrefsPush));
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);
  };
};

export const updateUserProfileFields = async (
  uid: string,
  currentProfile: UserProfileDoc,
  updates: { displayName?: string; tagline?: string; timezone?: string }
): Promise<UserProfileDoc> => {
  if (!firestoreDb) throw new Error('Firebase is not configured.');
  const now = Date.now();
  const nextProfile = sanitizeProfileForFirestore({
    ...currentProfile,
    displayName: updates.displayName !== undefined ? updates.displayName : currentProfile.displayName,
    tagline: updates.tagline !== undefined ? updates.tagline : currentProfile.tagline,
    timezone: updates.timezone !== undefined ? updates.timezone : currentProfile.timezone,
    updatedAt: now,
  });

  try {
    await setDoc(doc(firestoreDb, 'users', uid), nextProfile);
    return nextProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
};

export const pushLocalPreferencesToCloud = async (
  uid: string,
  currentProfile: UserProfileDoc
): Promise<UserProfileDoc> => {
  if (!firestoreDb) throw new Error('Firebase is not configured.');
  const now = touchLocalPreferencesUpdatedAt();
  const prefs = collectLocalPreferences(now);
  const nextProfile = sanitizeProfileForFirestore({
    ...currentProfile,
    updatedAt: now,
    preferences: prefs,
  });

  try {
    await setDoc(doc(firestoreDb, 'users', uid), nextProfile);
    return nextProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
};

export const deleteAllCloudData = async (uid: string): Promise<void> => {
  if (!firestoreDb) throw new Error('Firebase is not configured.');
  const db = firestoreDb;
  const subcollections = ['todos', 'sessions', 'dailySummaries'] as const;

  try {
    const writes: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    for (const sub of subcollections) {
      const snap = await getDocs(collection(db, 'users', uid, sub));
      snap.docs.forEach((d) => {
        writes.push((b) => b.delete(d.ref));
      });
    }
    await commitChunkedWrites(writes);
    await deleteDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
};
