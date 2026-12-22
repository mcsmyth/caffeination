import { DEFAULT_COFFEE_SHOP_IMAGE_ID } from '../config/coffeeShopImages';

const COFFEE_SHOP_IMAGE_STORAGE_KEY = 'pomodoro_coffee_shop_image';
const SELECTED_SONG_INDEX_STORAGE_KEY = 'pomodoro_selected_song_index';

/**
 * Get the selected coffee shop image ID from localStorage
 * @returns Selected image ID or default if not set
 */
export const getSelectedCoffeeShopImageId = (): string => {
  try {
    const saved = localStorage.getItem(COFFEE_SHOP_IMAGE_STORAGE_KEY);
    if (saved) {
      return saved;
    }
  } catch (error) {
    console.error('Error reading coffee shop image setting:', error);
  }
  return DEFAULT_COFFEE_SHOP_IMAGE_ID;
};

/**
 * Save the selected coffee shop image ID to localStorage
 * @param imageId - The image ID to save
 */
export const setSelectedCoffeeShopImageId = (imageId: string): void => {
  try {
    localStorage.setItem(COFFEE_SHOP_IMAGE_STORAGE_KEY, imageId);
  } catch (error) {
    console.error('Error saving coffee shop image setting:', error);
  }
};

/**
 * Get the selected song index from localStorage
 * @param playlistLength - Length of the playlist to validate the index
 * @returns Selected song index or 0 if not set or invalid
 */
export const getSelectedSongIndex = (playlistLength: number): number => {
  try {
    const saved = localStorage.getItem(SELECTED_SONG_INDEX_STORAGE_KEY);
    if (saved !== null) {
      const index = parseInt(saved, 10);
      if (!isNaN(index) && index >= 0 && index < playlistLength) {
        return index;
      }
    }
  } catch (error) {
    console.error('Error reading selected song index:', error);
  }
  return 0;
};

/**
 * Save the selected song index to localStorage
 * @param songIndex - The song index to save
 */
export const setSelectedSongIndex = (songIndex: number): void => {
  try {
    localStorage.setItem(SELECTED_SONG_INDEX_STORAGE_KEY, songIndex.toString());
    // Dispatch event so MusicPlayer component can update
    window.dispatchEvent(new CustomEvent('selectedSongChanged', { detail: { songIndex } }));
  } catch (error) {
    console.error('Error saving selected song index:', error);
  }
};

// ==================== Music Volume ====================

const MUSIC_VOLUME_STORAGE_KEY = 'pomodoro_music_volume';
export const DEFAULT_MUSIC_VOLUME = 0.3;
export const MUSIC_VOLUME_CHANGED_EVENT = 'musicVolumeChanged';

export const getMusicVolume = (): number => {
  try {
    const saved = localStorage.getItem(MUSIC_VOLUME_STORAGE_KEY);
    if (saved !== null) {
      const parsed = parseFloat(saved);
      if (!isNaN(parsed) && parsed >= 0 && parsed <= 1) {
        return parsed;
      }
    }
  } catch (error) {
    console.error('Error reading music volume:', error);
  }
  return DEFAULT_MUSIC_VOLUME;
};

export const setMusicVolume = (volume: number): void => {
  const clamped = Math.max(0, Math.min(1, volume));
  try {
    localStorage.setItem(MUSIC_VOLUME_STORAGE_KEY, clamped.toString());
    window.dispatchEvent(new CustomEvent(MUSIC_VOLUME_CHANGED_EVENT, { detail: { volume: clamped } }));
  } catch (error) {
    console.error('Error saving music volume:', error);
  }
};

// ==================== Pomodoro Cycle Settings ====================

export interface CycleSettings {
  sessionsPerCycle: number; // Number of focus sessions before a long break (2-6)
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
}

export const DEFAULT_CYCLE_SETTINGS: CycleSettings = {
  sessionsPerCycle: 4,
  autoStartBreaks: false,
  autoStartFocus: false,
};

const CYCLE_SETTINGS_STORAGE_KEY = 'pomodoro_cycle_settings';
export const CYCLE_SETTINGS_CHANGED_EVENT = 'cycleSettingsChanged';

export const getCycleSettings = (): CycleSettings => {
  try {
    const raw = localStorage.getItem(CYCLE_SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const sessions =
        typeof parsed?.sessionsPerCycle === 'number' &&
        parsed.sessionsPerCycle >= 2 &&
        parsed.sessionsPerCycle <= 6
          ? Math.round(parsed.sessionsPerCycle)
          : DEFAULT_CYCLE_SETTINGS.sessionsPerCycle;
      return {
        sessionsPerCycle: sessions,
        autoStartBreaks: Boolean(parsed?.autoStartBreaks),
        autoStartFocus: Boolean(parsed?.autoStartFocus),
      };
    }
  } catch (error) {
    console.error('Error reading cycle settings:', error);
  }
  return { ...DEFAULT_CYCLE_SETTINGS };
};

export const setCycleSettings = (updates: Partial<CycleSettings>): CycleSettings => {
  const current = getCycleSettings();
  const next: CycleSettings = {
    sessionsPerCycle:
      updates.sessionsPerCycle !== undefined
        ? Math.max(2, Math.min(6, Math.round(updates.sessionsPerCycle)))
        : current.sessionsPerCycle,
    autoStartBreaks:
      updates.autoStartBreaks !== undefined ? updates.autoStartBreaks : current.autoStartBreaks,
    autoStartFocus:
      updates.autoStartFocus !== undefined ? updates.autoStartFocus : current.autoStartFocus,
  };
  try {
    localStorage.setItem(CYCLE_SETTINGS_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(CYCLE_SETTINGS_CHANGED_EVENT, { detail: next }));
  } catch (error) {
    console.error('Error saving cycle settings:', error);
  }
  return next;
};

// ==================== Visual Personalization ====================

export const CUSTOM_SCENE_ID = 'custom';
const SHOW_PROGRESS_CUP_KEY = 'pomodoro_show_progress_cup';
const AMBIENT_LIGHTING_KEY = 'pomodoro_ambient_lighting';
export const VISUAL_PREFS_CHANGED_EVENT = 'visualPrefsChanged';

export const getShowProgressCup = (): boolean => {
  try {
    const saved = localStorage.getItem(SHOW_PROGRESS_CUP_KEY);
    if (saved !== null) return saved === 'true';
  } catch {}
  return true;
};

export const setShowProgressCup = (enabled: boolean): void => {
  try {
    localStorage.setItem(SHOW_PROGRESS_CUP_KEY, String(enabled));
    window.dispatchEvent(new CustomEvent(VISUAL_PREFS_CHANGED_EVENT));
  } catch (error) {
    console.error('Error saving progress cup setting:', error);
  }
};

export const getAmbientLightingEnabled = (): boolean => {
  try {
    const saved = localStorage.getItem(AMBIENT_LIGHTING_KEY);
    if (saved !== null) return saved === 'true';
  } catch {}
  return false;
};

export const setAmbientLightingEnabled = (enabled: boolean): void => {
  try {
    localStorage.setItem(AMBIENT_LIGHTING_KEY, String(enabled));
    window.dispatchEvent(new CustomEvent(VISUAL_PREFS_CHANGED_EVENT));
  } catch (error) {
    console.error('Error saving ambient lighting setting:', error);
  }
};
