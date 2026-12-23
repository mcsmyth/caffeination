import {
  ALLOWED_BREW_DRINK_IDS,
  BREW_DRINKS,
  BrewDrink,
  BrewDrinkId,
  DEFAULT_BREW_DRINK_ID,
} from '../config/brewDrinks';
import { FocusSession } from '../db/db';
import { getCachedSessions } from '../db/store';
import { toLocalDateKey } from './focusStatsUtils';

export const STAMPS_PER_CARD = 10;
export const LOYALTY_STORAGE_KEY = 'pomodoro_loyalty_state';
export const SPILLED_TRAY_PREFIX = 'pomodoro_spilled_drinks_';
export const LOYALTY_UPDATED_EVENT = 'loyaltyStateUpdated';

export interface LoyaltyState {
  totalStamps: number;
  completedCards: number;
  selectedDrinkId: BrewDrinkId;
  claimedOrderKeys: string[]; // e.g., "2026-12-22:morning-roast" (capped at 100)
  updatedAt: number;
}

export interface SpilledDrinkEntry {
  id: string;
  drinkId: BrewDrinkId;
  timestamp: number;
  elapsedSeconds: number;
}

export interface TrayDrinkItem {
  id: string;
  drinkId: BrewDrinkId;
  timestamp: number;
  durationSeconds: number;
  spilled: boolean;
}

export type DailyOrderId = 'morning-roast' | 'deep-pour' | 'double-shot';

export interface DailyBaristaOrder {
  id: DailyOrderId;
  title: string;
  description: string;
  bonusStamps: number;
  completed: boolean;
}

export interface BrewRewardResult {
  stampsAwarded: number;
  newlyCompletedOrders: DailyBaristaOrder[];
  completedCardNow: boolean;
  unlockedDrinks: BrewDrink[];
  state: LoyaltyState;
}

export const sanitizeDrinkId = (val: unknown): BrewDrinkId => {
  if (typeof val === 'string' && ALLOWED_BREW_DRINK_IDS.includes(val as BrewDrinkId)) {
    return val as BrewDrinkId;
  }
  return DEFAULT_BREW_DRINK_ID;
};

export const sanitizeLoyaltyState = (
  input: Partial<LoyaltyState> | null | undefined,
  fallbackNow: number = Date.now()
): LoyaltyState => {
  const src = input ?? {};
  const rawStamps =
    typeof src.totalStamps === 'number' && Number.isFinite(src.totalStamps)
      ? Math.max(0, Math.min(1000000, Math.round(src.totalStamps)))
      : 0;
  const computedCards = Math.floor(rawStamps / STAMPS_PER_CARD);
  const rawCards =
    typeof src.completedCards === 'number' && Number.isFinite(src.completedCards)
      ? Math.max(computedCards, Math.min(100000, Math.round(src.completedCards)))
      : computedCards;

  const claimedOrderKeys = Array.isArray(src.claimedOrderKeys)
    ? Array.from(
        new Set(
          src.claimedOrderKeys.filter(
            (k): k is string => typeof k === 'string' && k.length > 0 && k.length <= 64
          )
        )
      ).slice(-100)
    : [];

  const updatedAt =
    typeof src.updatedAt === 'number' && Number.isFinite(src.updatedAt) && src.updatedAt >= 0
      ? Math.round(src.updatedAt)
      : fallbackNow;

  return {
    totalStamps: rawStamps,
    completedCards: rawCards,
    selectedDrinkId: sanitizeDrinkId(src.selectedDrinkId),
    claimedOrderKeys,
    updatedAt,
  };
};

export const getLoyaltyState = (): LoyaltyState => {
  try {
    const raw = localStorage.getItem(LOYALTY_STORAGE_KEY);
    if (raw) {
      return sanitizeLoyaltyState(JSON.parse(raw), 0);
    }
  } catch {}
  return sanitizeLoyaltyState({}, 0);
};

export const saveLoyaltyState = (
  state: LoyaltyState,
  source: 'local' | 'remote' = 'local'
): LoyaltyState => {
  const safe = sanitizeLoyaltyState(state);
  try {
    localStorage.setItem(LOYALTY_STORAGE_KEY, JSON.stringify(safe));
  } catch (err) {
    console.error('Failed to save loyalty state:', err);
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(LOYALTY_UPDATED_EVENT, { detail: { state: safe, source } })
    );
  }
  return safe;
};

export const setSelectedBrewDrinkId = (drinkId: BrewDrinkId): LoyaltyState => {
  const current = getLoyaltyState();
  return saveLoyaltyState(
    {
      ...current,
      selectedDrinkId: sanitizeDrinkId(drinkId),
      updatedAt: Date.now(),
    },
    'local'
  );
};

export const getCurrentCardStamps = (state: LoyaltyState): number =>
  state.totalStamps % STAMPS_PER_CARD;

export const getNextCardRewardDrink = (completedCards: number): BrewDrink | null => {
  const nextCardNumber = completedCards + 1;
  return (
    BREW_DRINKS.find(
      (d) => d.unlockRule === 'cards' && d.requiredCompletedCards === nextCardNumber
    ) ?? null
  );
};

export const getDailyBaristaOrders = (
  sessions: FocusSession[] = getCachedSessions(),
  state: LoyaltyState = getLoyaltyState(),
  nowMs: number = Date.now()
): DailyBaristaOrder[] => {
  const todayKey = toLocalDateKey(nowMs);
  const todayFocusSessions = sessions.filter(
    (s) => s.completed && s.kind !== 'break' && toLocalDateKey(s.endedAt || s.startedAt) === todayKey
  );

  const hasMorningSession = todayFocusSessions.some((s) => {
    const hour = new Date(s.startedAt).getHours();
    return hour < 11;
  });
  const hasDeepPour = todayFocusSessions.some((s) => s.durationSeconds >= 25 * 60);
  const hasDoubleShot = todayFocusSessions.length >= 2;

  const isClaimed = (id: DailyOrderId) => state.claimedOrderKeys.includes(`${todayKey}:${id}`);

  return [
    {
      id: 'morning-roast',
      title: 'Morning Roast',
      description: 'Brew a focus session before 11:00 AM',
      bonusStamps: 1,
      completed: isClaimed('morning-roast') || hasMorningSession,
    },
    {
      id: 'deep-pour',
      title: 'Deep Pour',
      description: 'Finish a 25+ minute focus session',
      bonusStamps: 1,
      completed: isClaimed('deep-pour') || hasDeepPour,
    },
    {
      id: 'double-shot',
      title: 'Double Shot',
      description: 'Complete 2 focus sessions today',
      bonusStamps: 1,
      completed: isClaimed('double-shot') || hasDoubleShot,
    },
  ];
};

/**
 * Awards loyalty stamps for a completed focus session (+1 base stamp + any newly
 * completed Daily Barista Orders) and detects newly completed punch cards / drink unlocks.
 */
export const recordBrewedSession = (
  session: FocusSession,
  allSessionsIncludingNew: FocusSession[] = getCachedSessions()
): BrewRewardResult => {
  const prevState = getLoyaltyState();
  if (!session.completed || session.kind === 'break') {
    return {
      stampsAwarded: 0,
      newlyCompletedOrders: [],
      completedCardNow: false,
      unlockedDrinks: [],
      state: prevState,
    };
  }

  const now = session.endedAt || Date.now();
  const todayKey = toLocalDateKey(now);
  const sessionsWithCurrent = allSessionsIncludingNew.some((s) => s.id === session.id)
    ? allSessionsIncludingNew
    : [...allSessionsIncludingNew, session];

  const orders = getDailyBaristaOrders(sessionsWithCurrent, prevState, now);
  const newlyCompletedOrders: DailyBaristaOrder[] = [];
  const nextClaimed = [...prevState.claimedOrderKeys];

  for (const order of orders) {
    const key = `${todayKey}:${order.id}`;
    if (order.completed && !nextClaimed.includes(key)) {
      nextClaimed.push(key);
      newlyCompletedOrders.push(order);
    }
  }

  const bonusStamps = newlyCompletedOrders.reduce((sum, o) => sum + o.bonusStamps, 0);
  const stampsAwarded = 1 + bonusStamps;
  const nextTotalStamps = prevState.totalStamps + stampsAwarded;
  const nextCompletedCards = Math.max(
    prevState.completedCards,
    Math.floor(nextTotalStamps / STAMPS_PER_CARD)
  );
  const completedCardNow = nextCompletedCards > prevState.completedCards;

  const unlockedDrinks = completedCardNow
    ? BREW_DRINKS.filter(
        (d) =>
          d.unlockRule === 'cards' &&
          (d.requiredCompletedCards ?? 0) > prevState.completedCards &&
          (d.requiredCompletedCards ?? 0) <= nextCompletedCards
      )
    : [];

  const nextState = saveLoyaltyState(
    {
      ...prevState,
      totalStamps: nextTotalStamps,
      completedCards: nextCompletedCards,
      claimedOrderKeys: nextClaimed.slice(-100),
      updatedAt: now,
    },
    'local'
  );

  return {
    stampsAwarded,
    newlyCompletedOrders,
    completedCardNow,
    unlockedDrinks,
    state: nextState,
  };
};

/**
 * Pure merge of local and remote loyalty states for bidirectional Firestore sync.
 */
export const mergeLoyaltyStates = (
  local: LoyaltyState,
  remote: LoyaltyState | undefined
): LoyaltyState => {
  if (!remote) return sanitizeLoyaltyState(local);
  const safeLocal = sanitizeLoyaltyState(local);
  const safeRemote = sanitizeLoyaltyState(remote);
  const claimedOrderKeys = Array.from(
    new Set([...safeRemote.claimedOrderKeys, ...safeLocal.claimedOrderKeys])
  ).slice(-100);

  // A newer cloud write, including an admin stamp correction, must win over a
  // stale device. Equal timestamps keep the historical max-progress merge.
  if (safeRemote.updatedAt > safeLocal.updatedAt) {
    return sanitizeLoyaltyState({
      ...safeRemote,
      claimedOrderKeys,
      updatedAt: safeRemote.updatedAt,
    });
  }
  if (safeLocal.updatedAt > safeRemote.updatedAt) {
    return sanitizeLoyaltyState({
      ...safeLocal,
      claimedOrderKeys,
      updatedAt: safeLocal.updatedAt,
    });
  }

  const totalStamps = Math.max(safeLocal.totalStamps, safeRemote.totalStamps);
  const completedCards = Math.max(
    safeLocal.completedCards,
    safeRemote.completedCards,
    Math.floor(totalStamps / STAMPS_PER_CARD)
  );

  return sanitizeLoyaltyState({
    totalStamps,
    completedCards,
    selectedDrinkId: safeLocal.selectedDrinkId,
    claimedOrderKeys,
    updatedAt: safeLocal.updatedAt,
  });
};

// ==================== Today's Café Tray (Brewed + Spilled Cups) ====================

export const getTodaySpilledDrinks = (nowMs: number = Date.now()): SpilledDrinkEntry[] => {
  const key = `${SPILLED_TRAY_PREFIX}${toLocalDateKey(nowMs)}`;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SpilledDrinkEntry =>
        item &&
        typeof item.id === 'string' &&
        typeof item.timestamp === 'number' &&
        typeof item.elapsedSeconds === 'number'
    );
  } catch {
    return [];
  }
};

export const recordSpilledDrink = (
  drinkId: BrewDrinkId,
  elapsedSeconds: number,
  nowMs: number = Date.now()
): SpilledDrinkEntry => {
  const entry: SpilledDrinkEntry = {
    id: `spilled-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
    drinkId: sanitizeDrinkId(drinkId),
    timestamp: nowMs,
    elapsedSeconds: Math.max(1, Math.round(elapsedSeconds)),
  };
  const key = `${SPILLED_TRAY_PREFIX}${toLocalDateKey(nowMs)}`;
  const existing = getTodaySpilledDrinks(nowMs);
  const next = [...existing, entry].slice(-20);
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {}
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(LOYALTY_UPDATED_EVENT, { detail: { spilled: entry } }));
  }
  return entry;
};

export const getTodayCafeTray = (
  sessions: FocusSession[] = getCachedSessions(),
  nowMs: number = Date.now()
): TrayDrinkItem[] => {
  const todayKey = toLocalDateKey(nowMs);
  const brewed: TrayDrinkItem[] = sessions
    .filter(
      (s) =>
        s.completed &&
        s.kind !== 'break' &&
        toLocalDateKey(s.endedAt || s.startedAt) === todayKey
    )
    .map((s) => ({
      id: s.id,
      drinkId: sanitizeDrinkId(s.drinkId),
      timestamp: s.endedAt || s.startedAt,
      durationSeconds: s.durationSeconds,
      spilled: false,
    }));

  const spilled: TrayDrinkItem[] = getTodaySpilledDrinks(nowMs).map((sp) => ({
    id: sp.id,
    drinkId: sanitizeDrinkId(sp.drinkId),
    timestamp: sp.timestamp,
    durationSeconds: sp.elapsedSeconds,
    spilled: true,
  }));

  return [...brewed, ...spilled].sort((a, b) => a.timestamp - b.timestamp);
};
