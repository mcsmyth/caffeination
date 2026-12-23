import { doc, getDoc, setDoc } from 'firebase/firestore';
import { firestoreDb, isFirebaseConfigured } from '../firebase/config';
import { toLocalDateKey } from './focusStatsUtils';

export type MetricPageKey =
  | 'timer_idle'
  | 'timer_focus'
  | 'analytics'
  | 'settings'
  | 'tasks'
  | 'brew_menu'
  | 'loyalty_card'
  | 'command_palette'
  | 'profile'
  | 'sign_in';

export type MetricFeatureKey =
  | 'timer_start'
  | 'timer_complete'
  | 'timer_reset'
  | 'preset_change'
  | 'custom_time_set'
  | 'drink_pick'
  | 'loyalty_view'
  | 'task_add'
  | 'task_complete'
  | 'quick_capture'
  | 'command_palette'
  | 'pip_open'
  | 'standup_copy'
  | 'ambience_use'
  | 'music_toggle'
  | 'scene_change'
  | 'sign_in_prompt'
  | 'sign_in_complete'
  | 'analytics_view'
  | 'feedback_submit'
  | 'waitlist_signup';

export type SignInTriggerSource =
  | 'header_button'
  | 'custom_time'
  | 'todo_list'
  | 'drink_unlock'
  | 'settings'
  | 'session_summary'
  | 'command_palette'
  | 'other';

export const ALLOWED_METRIC_PAGES: readonly MetricPageKey[] = [
  'timer_idle',
  'timer_focus',
  'analytics',
  'settings',
  'tasks',
  'brew_menu',
  'loyalty_card',
  'command_palette',
  'profile',
  'sign_in',
];

export const ALLOWED_METRIC_FEATURES: readonly MetricFeatureKey[] = [
  'timer_start',
  'timer_complete',
  'timer_reset',
  'preset_change',
  'custom_time_set',
  'drink_pick',
  'loyalty_view',
  'task_add',
  'task_complete',
  'quick_capture',
  'command_palette',
  'pip_open',
  'standup_copy',
  'ambience_use',
  'music_toggle',
  'scene_change',
  'sign_in_prompt',
  'sign_in_complete',
  'analytics_view',
  'feedback_submit',
  'waitlist_signup',
];

export const METRIC_PAGE_LABELS: Record<MetricPageKey, string> = {
  timer_idle: 'Timer (Idle)',
  timer_focus: 'Focus Mode',
  analytics: 'Analytics',
  settings: 'Settings',
  tasks: 'Tasks Drawer',
  brew_menu: 'Brew Menu',
  loyalty_card: 'Loyalty Card',
  command_palette: 'Spotlight (⌘K)',
  profile: 'User Profile',
  sign_in: 'Sign In Modal',
};

export const METRIC_FEATURE_LABELS: Record<MetricFeatureKey, string> = {
  timer_start: 'Timer Started',
  timer_complete: 'Session Completed',
  timer_reset: 'Timer Reset',
  preset_change: 'Preset Switched',
  custom_time_set: 'Custom Timer Set',
  drink_pick: 'Brew Drink Changed',
  loyalty_view: 'Loyalty Card Opened',
  task_add: 'Task Added',
  task_complete: 'Task Completed',
  quick_capture: 'Quick Distraction Parked (Q)',
  command_palette: 'Spotlight Search (⌘K)',
  pip_open: 'Floating Mini-Timer (PiP)',
  standup_copy: 'Daily Standup Copied',
  ambience_use: 'Café Ambience Adjusted',
  music_toggle: 'Lofi Music Toggled',
  scene_change: 'Café Scene Changed',
  sign_in_prompt: 'Sign-In Modal Opened',
  sign_in_complete: 'Google Sign-In Completed',
  analytics_view: 'Analytics Viewed',
  feedback_submit: 'Feedback Submitted',
  waitlist_signup: 'iOS Waitlist Joined',
};

export interface UsageMetricsDaily {
  dateKey: string;
  visits: number;
  totalActiveSeconds: number;
  pageSeconds: Partial<Record<MetricPageKey, number>>;
  featureCounts: Partial<Record<MetricFeatureKey, number>>;
  updatedAt: number;
}

export interface VisitorCohortInfo {
  firstVisitDateKey: string;
  isReturning: boolean;
  daysSinceFirstVisit: number;
}

export interface AggregatedLaunchMetrics {
  daysTracked: number;
  totalVisits: number;
  todayVisits: number;
  totalActiveSeconds: number;
  avgVisitSeconds: number;
  cohort: VisitorCohortInfo;
  signInFunnel: {
    prompts: number;
    completions: number;
    conversionRatePct: number | null;
  };
  pageBreakdown: Array<{ page: MetricPageKey; label: string; seconds: number; pct: number }>;
  featureBreakdown: Array<{ feature: MetricFeatureKey; label: string; count: number; pct: number }>;
  dailyTrend: Array<{ dateKey: string; visits: number; activeSeconds: number }>;
}

const METRICS_STORAGE_KEY = 'pomodoro_soft_launch_metrics_v1';
const METRICS_OPT_OUT_KEY = 'pomodoro_metrics_opt_out';
const ANON_VISITOR_KEY = 'pomodoro_anon_visitor_id';
const FIRST_VISIT_DATE_KEY = 'pomodoro_first_visit_date_v1';
const VISIT_SESSION_KEY = 'pomodoro_visit_session_v1';
const LOCAL_FEEDBACK_KEY = 'pomodoro_feedback_submissions_v1';
const VISIT_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes defines a new visit
const MAX_STORED_DAYS = 60;
export const METRICS_UPDATED_EVENT = 'usageMetricsUpdated';

type AuthStateTag = 'guest' | 'signed_in';

interface BeaconEvent {
  type: 'visit' | 'page_time' | 'feature';
  visitorId: string;
  sessionId: string;
  authState: AuthStateTag;
  viewport: 'mobile' | 'tablet' | 'desktop';
  ts: number;
  referrerHost?: string;
  isReturning?: boolean;
  daysSinceFirstVisit?: number;
  page?: MetricPageKey;
  durationSeconds?: number;
  feature?: MetricFeatureKey;
  count?: number;
  source?: SignInTriggerSource;
}

// ==================== Consent & Anonymous Identity ====================

export const isMetricsEnabled = (): boolean => {
  try {
    return localStorage.getItem(METRICS_OPT_OUT_KEY) !== 'true';
  } catch {
    return true;
  }
};

export const setMetricsEnabled = (enabled: boolean): void => {
  try {
    if (enabled) localStorage.removeItem(METRICS_OPT_OUT_KEY);
    else localStorage.setItem(METRICS_OPT_OUT_KEY, 'true');
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(METRICS_UPDATED_EVENT, { detail: { enabled } }));
  }
};

const randomToken = (prefix: string): string =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;

const getAnonymousVisitorId = (): string => {
  try {
    const existing = localStorage.getItem(ANON_VISITOR_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,64}$/.test(existing)) return existing;
    const created = randomToken('v');
    localStorage.setItem(ANON_VISITOR_KEY, created);
    return created;
  } catch {
    return 'v_anon';
  }
};

const getOrCreateVisitSession = (nowMs: number = Date.now()): { sessionId: string; isNewVisit: boolean } => {
  try {
    const raw = sessionStorage.getItem(VISIT_SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { id?: string; lastSeen?: number };
      if (
        parsed.id &&
        typeof parsed.lastSeen === 'number' &&
        nowMs - parsed.lastSeen < VISIT_TIMEOUT_MS
      ) {
        sessionStorage.setItem(VISIT_SESSION_KEY, JSON.stringify({ id: parsed.id, lastSeen: nowMs }));
        return { sessionId: parsed.id, isNewVisit: false };
      }
    }
    const created = randomToken('s');
    sessionStorage.setItem(VISIT_SESSION_KEY, JSON.stringify({ id: created, lastSeen: nowMs }));
    return { sessionId: created, isNewVisit: true };
  } catch {
    return { sessionId: 's_ephemeral', isNewVisit: true };
  }
};

const getViewportBucket = (): 'mobile' | 'tablet' | 'desktop' => {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 640) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
};

const getSafeReferrerHost = (): string | undefined => {
  try {
    if (typeof document === 'undefined' || !document.referrer) return undefined;
    const refUrl = new URL(document.referrer);
    if (typeof window !== 'undefined' && refUrl.hostname === window.location.hostname) {
      return undefined;
    }
    return refUrl.hostname.slice(0, 120);
  } catch {
    return undefined;
  }
};

// ==================== Sanitization & Local Storage Rollups ====================

export const sanitizeUsageMetricsDaily = (
  input: Partial<UsageMetricsDaily> | null | undefined,
  dateKeyFallback: string = toLocalDateKey(Date.now())
): UsageMetricsDaily => {
  const src = input ?? {};
  const dateKey =
    typeof src.dateKey === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(src.dateKey)
      ? src.dateKey
      : dateKeyFallback;

  const visits =
    typeof src.visits === 'number' && Number.isFinite(src.visits)
      ? Math.max(0, Math.min(10000, Math.round(src.visits)))
      : 0;

  const pageSeconds: Partial<Record<MetricPageKey, number>> = {};
  let sumPages = 0;
  if (src.pageSeconds && typeof src.pageSeconds === 'object') {
    for (const key of ALLOWED_METRIC_PAGES) {
      const val = (src.pageSeconds as Record<string, unknown>)[key];
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
        const clamped = Math.min(86400, Math.round(val));
        pageSeconds[key] = clamped;
        sumPages += clamped;
      }
    }
  }

  const rawTotal =
    typeof src.totalActiveSeconds === 'number' && Number.isFinite(src.totalActiveSeconds)
      ? Math.max(0, Math.round(src.totalActiveSeconds))
      : sumPages;
  const totalActiveSeconds = Math.min(86400, Math.max(rawTotal, sumPages));

  const featureCounts: Partial<Record<MetricFeatureKey, number>> = {};
  if (src.featureCounts && typeof src.featureCounts === 'object') {
    for (const key of ALLOWED_METRIC_FEATURES) {
      const val = (src.featureCounts as Record<string, unknown>)[key];
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
        featureCounts[key] = Math.min(100000, Math.round(val));
      }
    }
  }

  const updatedAt =
    typeof src.updatedAt === 'number' && Number.isFinite(src.updatedAt) && src.updatedAt >= 0
      ? Math.round(src.updatedAt)
      : Date.now();

  return {
    dateKey,
    visits,
    totalActiveSeconds,
    pageSeconds,
    featureCounts,
    updatedAt,
  };
};

const loadMetricsMap = (): Record<string, UsageMetricsDaily> => {
  try {
    const raw = localStorage.getItem(METRICS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, UsageMetricsDaily> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(key)) {
        out[key] = sanitizeUsageMetricsDaily(value as Partial<UsageMetricsDaily>, key);
      }
    }
    return out;
  } catch {
    return {};
  }
};

const saveMetricsMap = (map: Record<string, UsageMetricsDaily>): void => {
  // Retain latest MAX_STORED_DAYS days
  const sortedKeys = Object.keys(map).sort().slice(-MAX_STORED_DAYS);
  const pruned: Record<string, UsageMetricsDaily> = {};
  for (const k of sortedKeys) {
    pruned[k] = map[k];
  }
  try {
    localStorage.setItem(METRICS_STORAGE_KEY, JSON.stringify(pruned));
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(METRICS_UPDATED_EVENT));
  }
};

const mutateTodayMetrics = (
  nowMs: number,
  mutator: (day: UsageMetricsDaily) => void
): UsageMetricsDaily => {
  const dateKey = toLocalDateKey(nowMs);
  const map = loadMetricsMap();
  const current = map[dateKey] ?? sanitizeUsageMetricsDaily({ dateKey, updatedAt: nowMs }, dateKey);
  mutator(current);
  current.updatedAt = nowMs;
  const safe = sanitizeUsageMetricsDaily(current, dateKey);
  map[dateKey] = safe;
  saveMetricsMap(map);
  scheduleFirestoreMetricsSync(safe);
  return safe;
};

// ==================== First-Party Beacon Queue (/api/metrics) ====================

let pendingBeacons: BeaconEvent[] = [];
let beaconFlushTimer: ReturnType<typeof setTimeout> | null = null;
let currentAuthUid: string | null = null;

export const setMetricsAuthContext = (uid: string | null): void => {
  currentAuthUid = uid;
  if (uid) {
    void reconcileTodayMetricsWithFirestore(uid);
  }
};

const canSendFirstPartyBeacon = (): boolean => {
  if (typeof window === 'undefined') return false;
  // Avoid 404 noise on GitHub Pages static host or JSDOM test runner
  const host = window.location.hostname;
  if (!host || host.endsWith('github.io') || process.env.NODE_ENV === 'test') {
    return false;
  }
  return true;
};

export const flushMetricsBeacons = (useBeacon: boolean = false): void => {
  if (beaconFlushTimer) {
    clearTimeout(beaconFlushTimer);
    beaconFlushTimer = null;
  }
  if (pendingBeacons.length === 0 || !isMetricsEnabled() || !canSendFirstPartyBeacon()) {
    pendingBeacons = [];
    return;
  }

  const batch = pendingBeacons.splice(0, 30);
  const payload = JSON.stringify({ events: batch });

  try {
    if (useBeacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([payload], { type: 'application/json' });
      navigator.sendBeacon('/api/metrics', blob);
      return;
    }
    if (typeof fetch === 'function') {
      void fetch('/api/metrics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    }
  } catch {}
};

const enqueueBeacon = (event: Omit<BeaconEvent, 'visitorId' | 'sessionId' | 'authState' | 'viewport' | 'ts'>, nowMs: number = Date.now()): void => {
  if (!isMetricsEnabled()) return;
  const { sessionId } = getOrCreateVisitSession(nowMs);
  pendingBeacons.push({
    ...event,
    visitorId: getAnonymousVisitorId(),
    sessionId,
    authState: currentAuthUid ? 'signed_in' : 'guest',
    viewport: getViewportBucket(),
    ts: nowMs,
  });

  if (pendingBeacons.length >= 10) {
    flushMetricsBeacons(false);
    return;
  }

  if (!beaconFlushTimer) {
    beaconFlushTimer = setTimeout(() => {
      flushMetricsBeacons(false);
    }, 6000);
  }
};

export const getVisitorCohortInfo = (nowMs: number = Date.now()): VisitorCohortInfo => {
  const todayKey = toLocalDateKey(nowMs);
  let firstVisitDateKey = todayKey;
  try {
    const stored = localStorage.getItem(FIRST_VISIT_DATE_KEY);
    if (stored && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(stored)) {
      firstVisitDateKey = stored;
    } else {
      localStorage.setItem(FIRST_VISIT_DATE_KEY, todayKey);
    }
  } catch {}

  const firstMs = new Date(`${firstVisitDateKey}T00:00:00`).getTime();
  const todayMs = new Date(`${todayKey}T00:00:00`).getTime();
  const daysSinceFirstVisit =
    Number.isFinite(firstMs) && Number.isFinite(todayMs)
      ? Math.max(0, Math.min(3650, Math.round((todayMs - firstMs) / 86_400_000)))
      : 0;

  return {
    firstVisitDateKey,
    isReturning: daysSinceFirstVisit > 0,
    daysSinceFirstVisit,
  };
};

// ==================== Public Tracking API ====================

/**
 * Records a site visit once per 30-minute session window.
 */
export const recordSiteVisit = (nowMs: number = Date.now()): boolean => {
  if (!isMetricsEnabled()) return false;
  const { isNewVisit } = getOrCreateVisitSession(nowMs);
  if (!isNewVisit) return false;

  const cohort = getVisitorCohortInfo(nowMs);

  mutateTodayMetrics(nowMs, (day) => {
    day.visits = (day.visits ?? 0) + 1;
  });

  enqueueBeacon(
    {
      type: 'visit',
      referrerHost: getSafeReferrerHost(),
      isReturning: cohort.isReturning,
      daysSinceFirstVisit: cohort.daysSinceFirstVisit,
    },
    nowMs
  );
  flushMetricsBeacons(false);
  return true;
};

/**
 * Tracks a discrete feature usage event (e.g., timer_start, command_palette, pip_open).
 */
export const trackFeatureUsage = (
  feature: MetricFeatureKey,
  count: number = 1,
  nowMs: number = Date.now(),
  source?: SignInTriggerSource
): void => {
  if (!isMetricsEnabled()) return;
  if (!ALLOWED_METRIC_FEATURES.includes(feature)) return;
  const safeCount = Math.max(1, Math.min(100, Math.round(count)));

  mutateTodayMetrics(nowMs, (day) => {
    day.featureCounts[feature] = (day.featureCounts[feature] ?? 0) + safeCount;
  });

  enqueueBeacon(
    source ? { type: 'feature', feature, count: safeCount, source } : { type: 'feature', feature, count: safeCount },
    nowMs
  );
};

export interface FeedbackSubmissionPayload {
  kind: 'feedback' | 'bug' | 'ios_waitlist';
  message?: string;
  email?: string;
  rating?: number;
}

export interface FeedbackSubmissionResult {
  ok: boolean;
  delivered: 'cloud' | 'local_fallback';
  error?: string;
}

/**
 * Sends soft-launch user feedback or iOS App waitlist signup to POST /api/feedback
 * (indexed in Google Cloud Logging). Falls back to localStorage on static hosts/offline.
 */
export const submitSoftLaunchFeedback = async (
  payload: FeedbackSubmissionPayload
): Promise<FeedbackSubmissionResult> => {
  const email = payload.email?.trim().slice(0, 254) || undefined;
  const message = payload.message?.trim().slice(0, 1000) || undefined;
  const rating =
    typeof payload.rating === 'number' && Number.isFinite(payload.rating)
      ? Math.max(1, Math.min(5, Math.round(payload.rating)))
      : undefined;

  if (payload.kind === 'ios_waitlist') {
    if (!email || !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email)) {
      return { ok: false, delivered: 'local_fallback', error: 'Please enter a valid email address.' };
    }
  } else {
    if (!message && rating === undefined) {
      return { ok: false, delivered: 'local_fallback', error: 'Please add a rating or short note.' };
    }
    if (email && !/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(email)) {
      return { ok: false, delivered: 'local_fallback', error: 'Please enter a valid email address.' };
    }
  }

  const featureKey: MetricFeatureKey =
    payload.kind === 'ios_waitlist' ? 'waitlist_signup' : 'feedback_submit';

  const recordLocally = () => {
    try {
      const existing = JSON.parse(localStorage.getItem(LOCAL_FEEDBACK_KEY) || '[]');
      const next = Array.isArray(existing) ? existing.slice(-19) : [];
      next.push({ kind: payload.kind, rating, hasMessage: Boolean(message), ts: Date.now() });
      localStorage.setItem(LOCAL_FEEDBACK_KEY, JSON.stringify(next));
    } catch {}
  };

  if (!canSendFirstPartyBeacon() || typeof fetch !== 'function') {
    recordLocally();
    trackFeatureUsage(featureKey);
    return { ok: true, delivered: 'local_fallback' };
  }

  try {
    const resp = await fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: payload.kind,
        message,
        email,
        rating,
        authState: currentAuthUid ? 'signed_in' : 'guest',
        viewport: getViewportBucket(),
        visitorId: getAnonymousVisitorId(),
      }),
    });
    if (!resp.ok) {
      return {
        ok: false,
        delivered: 'cloud',
        error: resp.status === 429 ? 'Too many submissions. Please try again in a minute.' : 'Could not send right now. Please try again.',
      };
    }
    recordLocally();
    trackFeatureUsage(featureKey);
    flushMetricsBeacons(false);
    return { ok: true, delivered: 'cloud' };
  } catch {
    return { ok: false, delivered: 'cloud', error: 'Network error. Please try again when online.' };
  }
};

// ==================== Foreground Time-on-Page Tracker ====================

let activePage: MetricPageKey | null = null;
let activePageStartedAt: number | null = null;
let pageVisible: boolean =
  typeof document === 'undefined' ? true : document.visibilityState !== 'hidden';

export const flushActivePageTime = (
  nowMs: number = Date.now(),
  useBeacon: boolean = false
): number => {
  if (!activePage || activePageStartedAt === null || !pageVisible) {
    if (useBeacon) flushMetricsBeacons(true);
    return 0;
  }

  const elapsedSeconds = Math.floor((nowMs - activePageStartedAt) / 1000);
  activePageStartedAt = nowMs;

  if (elapsedSeconds >= 1 && isMetricsEnabled()) {
    const clamped = Math.min(14400, elapsedSeconds);
    const page = activePage;
    mutateTodayMetrics(nowMs, (day) => {
      day.pageSeconds[page] = (day.pageSeconds[page] ?? 0) + clamped;
      day.totalActiveSeconds = (day.totalActiveSeconds ?? 0) + clamped;
    });
    enqueueBeacon({ type: 'page_time', page, durationSeconds: clamped }, nowMs);
  }

  if (useBeacon) {
    flushMetricsBeacons(true);
  }
  return elapsedSeconds;
};

export const enterPageView = (page: MetricPageKey, nowMs: number = Date.now()): void => {
  if (!ALLOWED_METRIC_PAGES.includes(page)) return;
  if (activePage === page) return;
  flushActivePageTime(nowMs, false);
  activePage = page;
  activePageStartedAt = pageVisible ? nowMs : null;
};

export const handlePageVisibilityChange = (
  visible: boolean,
  nowMs: number = Date.now()
): void => {
  if (visible === pageVisible) return;
  if (!visible) {
    flushActivePageTime(nowMs, true);
    pageVisible = false;
    activePageStartedAt = null;
  } else {
    pageVisible = true;
    activePageStartedAt = activePage ? nowMs : null;
  }
};

export const resetPageTrackerForTest = (): void => {
  activePage = null;
  activePageStartedAt = null;
  pageVisible = true;
  pendingBeacons = [];
  if (beaconFlushTimer) {
    clearTimeout(beaconFlushTimer);
    beaconFlushTimer = null;
  }
};

// ==================== Firestore Private Daily Sync ====================

let firestoreSyncTimer: ReturnType<typeof setTimeout> | null = null;

export const mergeUsageMetricsDaily = (
  local: UsageMetricsDaily,
  remote: UsageMetricsDaily | undefined
): UsageMetricsDaily => {
  if (!remote) return sanitizeUsageMetricsDaily(local);
  const a = sanitizeUsageMetricsDaily(local);
  const b = sanitizeUsageMetricsDaily(remote, a.dateKey);

  const pageSeconds: Partial<Record<MetricPageKey, number>> = {};
  for (const key of ALLOWED_METRIC_PAGES) {
    const val = Math.max(a.pageSeconds[key] ?? 0, b.pageSeconds[key] ?? 0);
    if (val > 0) pageSeconds[key] = val;
  }

  const featureCounts: Partial<Record<MetricFeatureKey, number>> = {};
  for (const key of ALLOWED_METRIC_FEATURES) {
    const val = Math.max(a.featureCounts[key] ?? 0, b.featureCounts[key] ?? 0);
    if (val > 0) featureCounts[key] = val;
  }

  return sanitizeUsageMetricsDaily(
    {
      dateKey: a.dateKey,
      visits: Math.max(a.visits, b.visits),
      totalActiveSeconds: Math.max(a.totalActiveSeconds, b.totalActiveSeconds),
      pageSeconds,
      featureCounts,
      updatedAt: Math.max(a.updatedAt, b.updatedAt),
    },
    a.dateKey
  );
};

const scheduleFirestoreMetricsSync = (day: UsageMetricsDaily): void => {
  if (!currentAuthUid || !isFirebaseConfigured || !firestoreDb || !isMetricsEnabled()) return;
  if (process.env.NODE_ENV === 'test') return;
  const uid = currentAuthUid;

  if (firestoreSyncTimer) clearTimeout(firestoreSyncTimer);
  firestoreSyncTimer = setTimeout(() => {
    if (!firestoreDb || currentAuthUid !== uid) return;
    const ref = doc(firestoreDb, 'users', uid, 'usageMetrics', day.dateKey);
    void setDoc(ref, sanitizeUsageMetricsDaily(day, day.dateKey), { merge: true }).catch(() => {});
  }, 4000);
};

export const reconcileTodayMetricsWithFirestore = async (uid: string): Promise<void> => {
  if (!uid || !isFirebaseConfigured || !firestoreDb || !isMetricsEnabled()) return;
  if (process.env.NODE_ENV === 'test') return;

  const dateKey = toLocalDateKey(Date.now());
  const map = loadMetricsMap();
  const localDay = map[dateKey] ?? sanitizeUsageMetricsDaily({ dateKey }, dateKey);

  try {
    const ref = doc(firestoreDb, 'users', uid, 'usageMetrics', dateKey);
    const snap = await getDoc(ref);
    const remoteDay = snap.exists()
      ? sanitizeUsageMetricsDaily(snap.data() as Partial<UsageMetricsDaily>, dateKey)
      : undefined;
    const merged = mergeUsageMetricsDaily(localDay, remoteDay);
    map[dateKey] = merged;
    saveMetricsMap(map);
    await setDoc(ref, merged, { merge: true });
  } catch {}
};

// ==================== Dashboard Aggregation & Export ====================

export const getUsageMetricsDays = (days: number = 14, nowMs: number = Date.now()): UsageMetricsDaily[] => {
  const map = loadMetricsMap();
  const result: UsageMetricsDaily[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(nowMs);
    d.setDate(d.getDate() - i);
    const key = toLocalDateKey(d.getTime());
    result.push(map[key] ?? sanitizeUsageMetricsDaily({ dateKey: key, updatedAt: 0 }, key));
  }
  return result;
};

export const getAggregatedLaunchMetrics = (
  days: number = 14,
  nowMs: number = Date.now()
): AggregatedLaunchMetrics => {
  const series = getUsageMetricsDays(days, nowMs);
  const todayKey = toLocalDateKey(nowMs);

  let totalVisits = 0;
  let todayVisits = 0;
  let totalActiveSeconds = 0;
  const pageTotals: Record<string, number> = {};
  const featureTotals: Record<string, number> = {};

  for (const day of series) {
    totalVisits += day.visits;
    if (day.dateKey === todayKey) todayVisits = day.visits;
    totalActiveSeconds += day.totalActiveSeconds;

    for (const key of ALLOWED_METRIC_PAGES) {
      const v = day.pageSeconds[key] ?? 0;
      if (v > 0) pageTotals[key] = (pageTotals[key] ?? 0) + v;
    }
    for (const key of ALLOWED_METRIC_FEATURES) {
      const v = day.featureCounts[key] ?? 0;
      if (v > 0) featureTotals[key] = (featureTotals[key] ?? 0) + v;
    }
  }

  const totalPageSeconds = Object.values(pageTotals).reduce((s, n) => s + n, 0);
  const pageBreakdown = ALLOWED_METRIC_PAGES.filter((p) => (pageTotals[p] ?? 0) > 0)
    .map((page) => ({
      page,
      label: METRIC_PAGE_LABELS[page],
      seconds: pageTotals[page],
      pct: totalPageSeconds > 0 ? Math.round((pageTotals[page] / totalPageSeconds) * 100) : 0,
    }))
    .sort((a, b) => b.seconds - a.seconds);

  const totalFeatureEvents = Object.values(featureTotals).reduce((s, n) => s + n, 0);
  const featureBreakdown = ALLOWED_METRIC_FEATURES.filter((f) => (featureTotals[f] ?? 0) > 0)
    .map((feature) => ({
      feature,
      label: METRIC_FEATURE_LABELS[feature],
      count: featureTotals[feature],
      pct: totalFeatureEvents > 0 ? Math.round((featureTotals[feature] / totalFeatureEvents) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  const daysTracked = series.filter((d) => d.visits > 0 || d.totalActiveSeconds > 0).length;
  const prompts = featureTotals.sign_in_prompt ?? 0;
  const completions = featureTotals.sign_in_complete ?? 0;
  const conversionRatePct =
    prompts > 0 ? Math.min(100, Math.round((completions / prompts) * 100)) : null;

  return {
    daysTracked,
    totalVisits,
    todayVisits,
    totalActiveSeconds,
    avgVisitSeconds: totalVisits > 0 ? Math.round(totalActiveSeconds / totalVisits) : 0,
    cohort: getVisitorCohortInfo(nowMs),
    signInFunnel: {
      prompts,
      completions,
      conversionRatePct,
    },
    pageBreakdown,
    featureBreakdown,
    dailyTrend: series.map((d) => ({
      dateKey: d.dateKey,
      visits: d.visits,
      activeSeconds: d.totalActiveSeconds,
    })),
  };
};

export const downloadLaunchMetricsJson = (): void => {
  const payload = {
    exportedAt: new Date().toISOString(),
    summary14d: getAggregatedLaunchMetrics(14),
    daily: getUsageMetricsDays(30),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `caffeination-launch-metrics-${toLocalDateKey(Date.now())}.json`;
  a.click();
  URL.revokeObjectURL(url);
};
