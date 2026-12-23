import {
  applyRemotePreferences,
  collectLocalPreferences,
  DARK_MODE_SYNCED_EVENT,
  isApplyingRemoteSync,
  sanitizePreferences,
} from './preferencesAdapter';

describe('preferencesAdapter', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('sanitizes out-of-range values and coerces unsupported scene/chime IDs', () => {
    const sanitized = sanitizePreferences({
      customTimeSeconds: 10, // below min 60
      dailyGoalMinutes: 999, // above max 480
      darkMode: true,
      coffeeShopImageId: 'custom', // custom upload disabled -> fallback to coffee-shop-1
      selectedSongIndex: 99,
      musicVolume: 2.5,
      musicMuted: true,
      ambientVolumes: { rain: -0.5, cafe: 1.5, vinyl: 0.4, fireplace: NaN },
      chimeType: 'unknown-chime' as any,
      cycleSettings: { sessionsPerCycle: 10, autoStartBreaks: true, autoStartFocus: false },
      showProgressCup: false,
      ambientLighting: true,
      wakeLockEnabled: false,
      updatedAt: 1700000000000,
    });

    expect(sanitized.customTimeSeconds).toBe(60);
    expect(sanitized.dailyGoalMinutes).toBe(480);
    expect(sanitized.coffeeShopImageId).toBe('coffee-shop-1');
    expect(sanitized.musicVolume).toBe(1);
    expect(sanitized.ambientVolumes).toEqual({
      rain: 0,
      cafe: 1,
      vinyl: 0.4,
      fireplace: 0,
    });
    expect(sanitized.chimeType).toBe('bell');
    expect(sanitized.cycleSettings.sessionsPerCycle).toBe(6);
    expect(sanitized.showProgressCup).toBe(false);
    expect(sanitized.ambientLighting).toBe(true);
    expect(sanitized.wakeLockEnabled).toBe(false);
  });

  it('round-trips remote preferences to localStorage and back via collectLocalPreferences', () => {
    const applied = applyRemotePreferences({
      customTimeSeconds: 2700,
      dailyGoalMinutes: 180,
      darkMode: true,
      coffeeShopImageId: 'matcha-shop-1',
      selectedSongIndex: 1,
      musicVolume: 0.65,
      musicMuted: true,
      ambientVolumes: { rain: 0.5, cafe: 0.2, vinyl: 0.1, fireplace: 0.3 },
      chimeType: 'marimba',
      cycleSettings: { sessionsPerCycle: 3, autoStartBreaks: true, autoStartFocus: true },
      showProgressCup: false,
      ambientLighting: true,
      wakeLockEnabled: false,
      updatedAt: 1730000000000,
    });

    const collected = collectLocalPreferences();
    expect(collected).toEqual(applied);
  });

  it('holds the remote-sync re-entrancy guard while dispatching events and releases it after', () => {
    let flagDuringEvent: boolean | null = null;
    const listener = () => {
      flagDuringEvent = isApplyingRemoteSync();
    };
    window.addEventListener(DARK_MODE_SYNCED_EVENT, listener);

    expect(isApplyingRemoteSync()).toBe(false);
    applyRemotePreferences({ darkMode: true, updatedAt: 1730000000001 });
    expect(flagDuringEvent).toBe(true);
    expect(isApplyingRemoteSync()).toBe(false);

    window.removeEventListener(DARK_MODE_SYNCED_EVENT, listener);
  });
});
