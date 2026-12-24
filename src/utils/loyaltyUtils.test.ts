import {
  BREW_DRINKS,
  DEFAULT_BREW_DRINK_ID,
  getBrewDrinkById,
  isDrinkUnlocked,
} from '../config/brewDrinks';
import { FocusSession } from '../db/db';
import {
  getCurrentCardStamps,
  getDailyBaristaOrders,
  getLoyaltyState,
  getNextCardRewardDrink,
  getTodayCafeTray,
  LOYALTY_STORAGE_KEY,
  mergeLoyaltyStates,
  recordBrewedSession,
  recordSpilledDrink,
  saveLoyaltyState,
  setSelectedBrewDrinkId,
  STAMPS_PER_CARD,
} from './loyaltyUtils';

const makeSession = (overrides: Partial<FocusSession> = {}): FocusSession => {
  // Default to 1:00 PM local time today so Morning Roast (< 11:00 AM) isn't triggered unless requested
  const base = new Date();
  base.setHours(13, 0, 0, 0);
  const startedAt = base.getTime();
  const durationSeconds = overrides.durationSeconds ?? 15 * 60;
  return {
    id: overrides.id ?? `session-${Math.random().toString(36).slice(2, 8)}`,
    startedAt,
    endedAt: startedAt + durationSeconds * 1000,
    durationSeconds,
    completed: true,
    kind: 'focus',
    drinkId: 'pour-over',
    ...overrides,
  };
};

describe('loyaltyUtils & brewDrinks', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test('free drinks vs signed-in & loyalty card unlocks work as configured', () => {
    const pourOver = getBrewDrinkById('pour-over');
    const espresso = getBrewDrinkById('espresso');
    const matcha = getBrewDrinkById('matcha-latte');
    const strawberry = getBrewDrinkById('strawberry-milk');
    const coldBrew = getBrewDrinkById('cold-brew');
    const cortado = getBrewDrinkById('honey-cortado');

    expect(BREW_DRINKS).toHaveLength(6);
    expect(isDrinkUnlocked(pourOver, { isSignedIn: false, completedCards: 0 })).toBe(true);
    expect(isDrinkUnlocked(espresso, { isSignedIn: false, completedCards: 0 })).toBe(true);
    expect(isDrinkUnlocked(matcha, { isSignedIn: false, completedCards: 0 })).toBe(false);
    expect(isDrinkUnlocked(matcha, { isSignedIn: true, completedCards: 0 })).toBe(true);
    expect(isDrinkUnlocked(matcha, { isSignedIn: false, completedCards: 1 })).toBe(true);

    expect(isDrinkUnlocked(strawberry, { isSignedIn: true, completedCards: 0 })).toBe(false);
    expect(isDrinkUnlocked(strawberry, { isSignedIn: false, completedCards: 1 })).toBe(true);
    expect(isDrinkUnlocked(coldBrew, { isSignedIn: true, completedCards: 1 })).toBe(false);
    expect(isDrinkUnlocked(coldBrew, { isSignedIn: true, completedCards: 2 })).toBe(true);
    expect(isDrinkUnlocked(cortado, { isSignedIn: true, completedCards: 2 })).toBe(false);
    expect(isDrinkUnlocked(cortado, { isSignedIn: true, completedCards: 3 })).toBe(true);
  });

  test('awards +1 base stamp for standard focus session and ignores breaks', () => {
    const breakSession = makeSession({ kind: 'break', durationSeconds: 5 * 60 });
    const breakRes = recordBrewedSession(breakSession, [breakSession]);
    expect(breakRes.stampsAwarded).toBe(0);
    expect(getLoyaltyState().totalStamps).toBe(0);

    const focusSession = makeSession({ durationSeconds: 15 * 60 });
    const res = recordBrewedSession(focusSession, [focusSession]);
    expect(res.stampsAwarded).toBe(1);
    expect(res.newlyCompletedOrders).toHaveLength(0);
    expect(res.completedCardNow).toBe(false);
    expect(getCurrentCardStamps(res.state)).toBe(1);
  });

  test('awards Daily Barista Order bonus stamps without double-claiming same day', () => {
    // 9:30 AM local time, 25-minute focus session -> triggers Morning Roast (+1) & Deep Pour (+1)
    const morning = new Date();
    morning.setHours(9, 30, 0, 0);
    const first = makeSession({
      id: 's1',
      startedAt: morning.getTime(),
      endedAt: morning.getTime() + 25 * 60 * 1000,
      durationSeconds: 25 * 60,
    });

    const firstRes = recordBrewedSession(first, [first]);
    expect(firstRes.stampsAwarded).toBe(3); // 1 base + Morning Roast + Deep Pour
    expect(firstRes.newlyCompletedOrders.map((o) => o.id).sort()).toEqual([
      'deep-pour',
      'morning-roast',
    ]);

    // Second session today (10:15 AM, 25m) -> triggers only Double Shot (+1), not Morning Roast or Deep Pour again
    const second = makeSession({
      id: 's2',
      startedAt: morning.getTime() + 45 * 60 * 1000,
      endedAt: morning.getTime() + 70 * 60 * 1000,
      durationSeconds: 25 * 60,
    });

    const secondRes = recordBrewedSession(second, [first, second]);
    expect(secondRes.stampsAwarded).toBe(2); // 1 base + Double Shot
    expect(secondRes.newlyCompletedOrders.map((o) => o.id)).toEqual(['double-shot']);
    expect(secondRes.state.totalStamps).toBe(5);

    const orders = getDailyBaristaOrders([first, second], secondRes.state, second.endedAt);
    expect(orders.every((o) => o.completed)).toBe(true);
  });

  test('completing a 10-stamp card increments completedCards and unlocks specialty drinks', () => {
    saveLoyaltyState({
      totalStamps: STAMPS_PER_CARD - 1,
      completedCards: 0,
      selectedDrinkId: DEFAULT_BREW_DRINK_ID,
      claimedOrderKeys: [],
      updatedAt: 1000,
    });

    expect(getNextCardRewardDrink(0)?.id).toBe('strawberry-milk');
    expect(getNextCardRewardDrink(1)?.id).toBe('cold-brew');
    expect(getNextCardRewardDrink(2)?.id).toBe('honey-cortado');
    expect(getNextCardRewardDrink(3)).toBeNull();

    const s10 = makeSession({ id: 's10', durationSeconds: 15 * 60 });
    const res = recordBrewedSession(s10, [s10]);
    expect(res.completedCardNow).toBe(true);
    expect(res.state.totalStamps).toBe(10);
    expect(res.state.completedCards).toBe(1);
    expect(getCurrentCardStamps(res.state)).toBe(0);
    expect(res.unlockedDrinks.map((d) => d.id)).toEqual(['strawberry-milk']);
  });

  test('recordSpilledDrink and getTodayCafeTray combine brewed and spilled drinks chronologically', () => {
    const base = new Date();
    base.setHours(14, 0, 0, 0);
    const brewed = makeSession({
      id: 'brewed-1',
      drinkId: 'espresso',
      startedAt: base.getTime(),
      endedAt: base.getTime() + 15 * 60 * 1000,
      durationSeconds: 15 * 60,
    });

    const spilledTime = base.getTime() + 20 * 60 * 1000;
    recordSpilledDrink('matcha-latte', 180, spilledTime);

    const tray = getTodayCafeTray([brewed], spilledTime);
    expect(tray).toHaveLength(2);
    expect(tray[0]).toMatchObject({ id: 'brewed-1', drinkId: 'espresso', spilled: false });
    expect(tray[1]).toMatchObject({ drinkId: 'matcha-latte', durationSeconds: 180, spilled: true });
  });

  test('setSelectedBrewDrinkId persists and mergeLoyaltyStates preserves highest progress & newest selection', () => {
    const updated = setSelectedBrewDrinkId('cold-brew');
    expect(updated.selectedDrinkId).toBe('cold-brew');
    expect(JSON.parse(localStorage.getItem(LOYALTY_STORAGE_KEY) || '{}').selectedDrinkId).toBe(
      'cold-brew'
    );

    const merged = mergeLoyaltyStates(
      {
        totalStamps: 7,
        completedCards: 0,
        selectedDrinkId: 'espresso',
        claimedOrderKeys: ['2026-12-22:morning-roast'],
        updatedAt: 2000,
      },
      {
        totalStamps: 12,
        completedCards: 1,
        selectedDrinkId: 'matcha-latte',
        claimedOrderKeys: ['2026-12-22:deep-pour'],
        updatedAt: 5000,
      }
    );

    expect(merged.totalStamps).toBe(12);
    expect(merged.completedCards).toBe(1);
    expect(merged.selectedDrinkId).toBe('matcha-latte');
    expect(merged.claimedOrderKeys.sort()).toEqual([
      '2026-12-22:deep-pour',
      '2026-12-22:morning-roast',
    ]);
    expect(merged.updatedAt).toBe(5000);
  });

  test('mergeLoyaltyStates lets a newer lower stamp count win so admin corrections stick', () => {
    const merged = mergeLoyaltyStates(
      {
        totalStamps: 12,
        completedCards: 1,
        selectedDrinkId: 'espresso',
        claimedOrderKeys: ['2026-12-22:morning-roast'],
        updatedAt: 2000,
      },
      {
        totalStamps: 7,
        completedCards: 0,
        selectedDrinkId: 'pour-over',
        claimedOrderKeys: ['2026-12-22:deep-pour'],
        updatedAt: 9000,
      }
    );

    expect(merged.totalStamps).toBe(7);
    expect(merged.completedCards).toBe(0);
    expect(merged.selectedDrinkId).toBe('pour-over');
    expect(merged.updatedAt).toBe(9000);
  });
});
