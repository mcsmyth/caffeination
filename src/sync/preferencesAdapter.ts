import {
  COFFEE_SHOP_IMAGES,
  DEFAULT_COFFEE_SHOP_IMAGE_ID,
} from '../config/coffeeShopImages';
import { MUSIC_PLAYLIST } from '../config/musicPlaylist';
import {
  AMBIENT_CHANGED_EVENT,
  AmbientVolumes,
  DEFAULT_AMBIENT_VOLUMES,
  getAmbientVolumes,
} from '../utils/ambientSoundEngine';
import {
  CHIME_CHANGED_EVENT,
  CHIME_OPTIONS,
  ChimeType,
  getSelectedChime,
} from '../utils/chimeUtils';
import { applyDarkMode, getInitialDarkMode } from '../utils/darkModeUtils';
import { getDailyGoalMinutes, GOAL_UPDATED_EVENT } from '../utils/goalsUtils';
import {
  CYCLE_SETTINGS_CHANGED_EVENT,
  CycleSettings,
  DEFAULT_CYCLE_SETTINGS,
  getAmbientLightingEnabled,
  getCycleSettings,
  getMusicVolume,
  getSelectedCoffeeShopImageId,
  getSelectedSongIndex,
  getShowProgressCup,
  MUSIC_VOLUME_CHANGED_EVENT,
  VISUAL_PREFS_CHANGED_EVENT,
} from '../utils/settingsUtils';
import { DEFAULT_PRESETS } from '../utils/timerUtils';
import {
  getWakeLockEnabled,
  WAKE_LOCK_CHANGED_EVENT,
} from '../utils/wakeLockUtils';

export const ALLOWED_SCENE_IDS = COFFEE_SHOP_IMAGES.map((img) => img.id);
export const ALLOWED_CHIME_TYPES: ChimeType[] = CHIME_OPTIONS.map((c) => c.id);

export const PREFS_UPDATED_AT_KEY = 'pomodoro_preferences_updated_at';
export const DARK_MODE_SYNCED_EVENT = 'darkModeSynced';
export const CUSTOM_TIME_SYNCED_EVENT = 'customTimeSynced';

const CUSTOM_TIME_KEY = 'pomodoro_custom_time';
const DAILY_GOAL_KEY = 'pomodoro_daily_goal_minutes';
const LONGEST_STREAK_KEY = 'pomodoro_longest_streak';
const DARK_MODE_KEY = 'pomodoro_dark_mode';
const COFFEE_SHOP_IMAGE_KEY = 'pomodoro_coffee_shop_image';
const SELECTED_SONG_INDEX_KEY = 'pomodoro_selected_song_index';
const MUSIC_VOLUME_KEY = 'pomodoro_music_volume';
const MUSIC_MUTED_KEY = 'pomodoro_music_muted';
const AMBIENT_VOLUMES_KEY = 'pomodoro_ambient_volumes';
const CHIME_TYPE_KEY = 'pomodoro_chime_type';
const CYCLE_SETTINGS_KEY = 'pomodoro_cycle_settings';
const SHOW_PROGRESS_CUP_KEY = 'pomodoro_show_progress_cup';
const AMBIENT_LIGHTING_KEY = 'pomodoro_ambient_lighting';
const WAKE_LOCK_KEY = 'pomodoro_wake_lock_enabled';

export interface SyncedPreferences {
  customTimeSeconds: number;
  dailyGoalMinutes: number;
  darkMode: boolean;
  coffeeShopImageId: string;
  selectedSongIndex: number;
  musicVolume: number;
  musicMuted: boolean;
  ambientVolumes: AmbientVolumes;
  chimeType: ChimeType;
  cycleSettings: CycleSettings;
  showProgressCup: boolean;
  ambientLighting: boolean;
  wakeLockEnabled: boolean;
  updatedAt: number;
}

/**
 * Re-entrancy flag preventing remote preference applications from echoing
 * back to Firestore as new local writes.
 */
let applyingRemoteSync = false;

export const isApplyingRemoteSync = (): boolean => applyingRemoteSync;

export const withRemoteSyncGuard = <T,>(fn: () => T): T => {
  const prev = applyingRemoteSync;
  applyingRemoteSync = true;
  try {
    return fn();
  } finally {
    applyingRemoteSync = prev;
  }
};

const clampNumber = (value: unknown, min: number, max: number, fallback: number): number => {
  if (typeof value !== 'number' || Number.isNaN(value) || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, value));
};

export const sanitizeSceneId = (sceneId: unknown): string => {
  if (typeof sceneId === 'string' && ALLOWED_SCENE_IDS.includes(sceneId)) {
    return sceneId;
  }
  return DEFAULT_COFFEE_SHOP_IMAGE_ID;
};

export const sanitizeChimeType = (chime: unknown): ChimeType => {
  if (typeof chime === 'string' && ALLOWED_CHIME_TYPES.includes(chime as ChimeType)) {
    return chime as ChimeType;
  }
  return 'bell';
};

export const sanitizePreferences = (
  input: Partial<SyncedPreferences> | null | undefined,
  fallbackUpdatedAt: number = Date.now()
): SyncedPreferences => {
  const src = input ?? {};
  const maxSongIndex = Math.max(0, Math.min(50, MUSIC_PLAYLIST.length - 1));
  const rawAmb = src.ambientVolumes ?? DEFAULT_AMBIENT_VOLUMES;
  const rawCycle = src.cycleSettings ?? DEFAULT_CYCLE_SETTINGS;

  return {
    customTimeSeconds: Math.round(
      clampNumber(src.customTimeSeconds, 60, 14400, DEFAULT_PRESETS.POMODORO)
    ),
    dailyGoalMinutes: Math.round(clampNumber(src.dailyGoalMinutes, 15, 480, 120)),
    darkMode: Boolean(src.darkMode),
    coffeeShopImageId: sanitizeSceneId(src.coffeeShopImageId),
    selectedSongIndex: Math.round(clampNumber(src.selectedSongIndex, 0, maxSongIndex, 0)),
    musicVolume: Number(clampNumber(src.musicVolume, 0, 1, 0.3).toFixed(4)),
    musicMuted: Boolean(src.musicMuted),
    ambientVolumes: {
      rain: Number(clampNumber(rawAmb.rain, 0, 1, 0).toFixed(4)),
      cafe: Number(clampNumber(rawAmb.cafe, 0, 1, 0).toFixed(4)),
      vinyl: Number(clampNumber(rawAmb.vinyl, 0, 1, 0).toFixed(4)),
      fireplace: Number(clampNumber(rawAmb.fireplace, 0, 1, 0).toFixed(4)),
    },
    chimeType: sanitizeChimeType(src.chimeType),
    cycleSettings: {
      sessionsPerCycle: Math.round(clampNumber(rawCycle.sessionsPerCycle, 2, 6, 4)),
      autoStartBreaks: Boolean(rawCycle.autoStartBreaks),
      autoStartFocus: Boolean(rawCycle.autoStartFocus),
    },
    showProgressCup: src.showProgressCup !== undefined ? Boolean(src.showProgressCup) : true,
    ambientLighting: Boolean(src.ambientLighting),
    wakeLockEnabled: src.wakeLockEnabled !== undefined ? Boolean(src.wakeLockEnabled) : true,
    updatedAt: Math.max(0, Math.round(clampNumber(src.updatedAt, 0, 9999999999999, fallbackUpdatedAt))),
  };
};

export const getLocalPreferencesUpdatedAt = (): number => {
  try {
    const raw = localStorage.getItem(PREFS_UPDATED_AT_KEY);
    if (raw) {
      const parsed = parseInt(raw, 10);
      if (!Number.isNaN(parsed) && parsed >= 0) return parsed;
    }
  } catch {}
  return 0;
};

export const touchLocalPreferencesUpdatedAt = (timestamp: number = Date.now()): number => {
  try {
    localStorage.setItem(PREFS_UPDATED_AT_KEY, String(timestamp));
  } catch {}
  return timestamp;
};

export const getLocalLongestStreak = (): number => {
  try {
    const raw = localStorage.getItem(LONGEST_STREAK_KEY);
    if (raw) {
      const n = parseInt(raw, 10);
      if (!Number.isNaN(n) && n >= 0) return Math.min(10000, n);
    }
  } catch {}
  return 0;
};

export const setLocalLongestStreak = (streak: number): void => {
  const safe = Math.max(0, Math.min(10000, Math.round(streak)));
  try {
    localStorage.setItem(LONGEST_STREAK_KEY, String(safe));
  } catch {}
};

/**
 * Collects all synced Caffeination settings from localStorage and sanitizes
 * them to strictly satisfy firestore.rules isValidPreferences().
 */
export const collectLocalPreferences = (updatedAtOverride?: number): SyncedPreferences => {
  let customTimeSeconds = DEFAULT_PRESETS.POMODORO;
  let musicMuted = false;

  try {
    const rawCustom = localStorage.getItem(CUSTOM_TIME_KEY);
    if (rawCustom) {
      const parsed = parseInt(rawCustom, 10);
      if (!Number.isNaN(parsed) && parsed >= 60) {
        customTimeSeconds = parsed;
      }
    }
    musicMuted = localStorage.getItem(MUSIC_MUTED_KEY) === 'true';
  } catch {}

  const storedUpdatedAt = getLocalPreferencesUpdatedAt();
  const updatedAt = updatedAtOverride ?? (storedUpdatedAt > 0 ? storedUpdatedAt : Date.now());

  return sanitizePreferences(
    {
      customTimeSeconds,
      dailyGoalMinutes: getDailyGoalMinutes(),
      darkMode: getInitialDarkMode(),
      coffeeShopImageId: getSelectedCoffeeShopImageId(),
      selectedSongIndex: getSelectedSongIndex(MUSIC_PLAYLIST.length),
      musicVolume: getMusicVolume(),
      musicMuted,
      ambientVolumes: getAmbientVolumes(),
      chimeType: getSelectedChime(),
      cycleSettings: getCycleSettings(),
      showProgressCup: getShowProgressCup(),
      ambientLighting: getAmbientLightingEnabled(),
      wakeLockEnabled: getWakeLockEnabled(),
      updatedAt,
    },
    updatedAt
  );
};

/**
 * Applies a remote SyncedPreferences snapshot into localStorage and notifies
 * mounted React components via CustomEvents while holding the sync guard.
 */
export const applyRemotePreferences = (remotePrefs: Partial<SyncedPreferences>): SyncedPreferences => {
  const safe = sanitizePreferences(remotePrefs);

  return withRemoteSyncGuard(() => {
    try {
      localStorage.setItem(CUSTOM_TIME_KEY, String(safe.customTimeSeconds));
      localStorage.setItem(DAILY_GOAL_KEY, String(safe.dailyGoalMinutes));
      localStorage.setItem(DARK_MODE_KEY, String(safe.darkMode));
      localStorage.setItem(COFFEE_SHOP_IMAGE_KEY, safe.coffeeShopImageId);
      localStorage.setItem(SELECTED_SONG_INDEX_KEY, String(safe.selectedSongIndex));
      localStorage.setItem(MUSIC_VOLUME_KEY, String(safe.musicVolume));
      localStorage.setItem(MUSIC_MUTED_KEY, String(safe.musicMuted));
      localStorage.setItem(AMBIENT_VOLUMES_KEY, JSON.stringify(safe.ambientVolumes));
      localStorage.setItem(CHIME_TYPE_KEY, safe.chimeType);
      localStorage.setItem(CYCLE_SETTINGS_KEY, JSON.stringify(safe.cycleSettings));
      localStorage.setItem(SHOW_PROGRESS_CUP_KEY, String(safe.showProgressCup));
      localStorage.setItem(AMBIENT_LIGHTING_KEY, String(safe.ambientLighting));
      localStorage.setItem(WAKE_LOCK_KEY, String(safe.wakeLockEnabled));
      localStorage.setItem(PREFS_UPDATED_AT_KEY, String(safe.updatedAt));
    } catch (error) {
      console.error('Failed to persist synced preferences locally:', error);
    }

    if (typeof document !== 'undefined') {
      applyDarkMode(safe.darkMode);
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent(DARK_MODE_SYNCED_EVENT, { detail: { isDarkMode: safe.darkMode } })
      );
      window.dispatchEvent(
        new CustomEvent(CUSTOM_TIME_SYNCED_EVENT, {
          detail: { seconds: safe.customTimeSeconds },
        })
      );
      window.dispatchEvent(
        new CustomEvent(GOAL_UPDATED_EVENT, { detail: { minutes: safe.dailyGoalMinutes } })
      );
      window.dispatchEvent(new CustomEvent('coffeeShopImageChanged'));
      window.dispatchEvent(
        new CustomEvent('selectedSongChanged', { detail: { songIndex: safe.selectedSongIndex } })
      );
      window.dispatchEvent(
        new CustomEvent(MUSIC_VOLUME_CHANGED_EVENT, { detail: { volume: safe.musicVolume } })
      );
      window.dispatchEvent(
        new CustomEvent('musicMuteToggled', { detail: { isMuted: safe.musicMuted } })
      );
      window.dispatchEvent(
        new CustomEvent(AMBIENT_CHANGED_EVENT, { detail: safe.ambientVolumes })
      );
      window.dispatchEvent(
        new CustomEvent(CHIME_CHANGED_EVENT, { detail: { chime: safe.chimeType } })
      );
      window.dispatchEvent(
        new CustomEvent(CYCLE_SETTINGS_CHANGED_EVENT, { detail: safe.cycleSettings })
      );
      window.dispatchEvent(new CustomEvent(VISUAL_PREFS_CHANGED_EVENT));
      window.dispatchEvent(
        new CustomEvent(WAKE_LOCK_CHANGED_EVENT, { detail: { enabled: safe.wakeLockEnabled } })
      );
    }

    return safe;
  });
};
