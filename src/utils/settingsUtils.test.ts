import {
  CYCLE_SETTINGS_CHANGED_EVENT,
  DEFAULT_CYCLE_SETTINGS,
  DEFAULT_MUSIC_VOLUME,
  getCycleSettings,
  getMusicVolume,
  getSelectedCoffeeShopImageId,
  getSelectedSongIndex,
  MUSIC_VOLUME_CHANGED_EVENT,
  setCycleSettings,
  setMusicVolume,
  setSelectedCoffeeShopImageId,
  setSelectedSongIndex,
} from './settingsUtils';
import { DEFAULT_COFFEE_SHOP_IMAGE_ID } from '../config/coffeeShopImages';

describe('settingsUtils', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.restoreAllMocks();
  });

  describe('getSelectedCoffeeShopImageId', () => {
    it('returns the default image id when nothing stored', () => {
      expect(getSelectedCoffeeShopImageId()).toBe(DEFAULT_COFFEE_SHOP_IMAGE_ID);
    });

    it('returns the stored image id when present', () => {
      setSelectedCoffeeShopImageId('custom-image');
      expect(getSelectedCoffeeShopImageId()).toBe('custom-image');
    });
  });

  describe('getSelectedSongIndex', () => {
    it('returns stored index when valid', () => {
      localStorage.setItem('pomodoro_selected_song_index', '2');
      expect(getSelectedSongIndex(5)).toBe(2);
    });

    it('falls back to zero when stored index is invalid', () => {
      localStorage.setItem('pomodoro_selected_song_index', '10');
      expect(getSelectedSongIndex(3)).toBe(0);
    });

    it('falls back to zero when stored value is not a number', () => {
      localStorage.setItem('pomodoro_selected_song_index', 'not-a-number');
      expect(getSelectedSongIndex(3)).toBe(0);
    });
  });

  describe('setSelectedSongIndex', () => {
    it('stores the index and dispatches an event', () => {
      const dispatchSpy = jest.spyOn(window, 'dispatchEvent');
      setSelectedSongIndex(1);

      expect(localStorage.getItem('pomodoro_selected_song_index')).toBe('1');
      expect(dispatchSpy).toHaveBeenCalledTimes(1);
      const event = dispatchSpy.mock.calls[0][0] as CustomEvent<{ songIndex: number }>;
      expect(event.type).toBe('selectedSongChanged');
      expect(event.detail?.songIndex).toBe(1);
    });
  });

  describe('music volume', () => {
    it('returns default volume when unset', () => {
      expect(getMusicVolume()).toBe(DEFAULT_MUSIC_VOLUME);
    });

    it('clamps volume to [0, 1] and dispatches change event', () => {
      const dispatchSpy = jest.spyOn(window, 'dispatchEvent');
      setMusicVolume(1.5);
      expect(getMusicVolume()).toBe(1);

      setMusicVolume(-0.2);
      expect(getMusicVolume()).toBe(0);

      setMusicVolume(0.65);
      expect(getMusicVolume()).toBe(0.65);

      const lastEvent = dispatchSpy.mock.calls[dispatchSpy.mock.calls.length - 1][0] as CustomEvent<{ volume: number }>;
      expect(lastEvent.type).toBe(MUSIC_VOLUME_CHANGED_EVENT);
      expect(lastEvent.detail.volume).toBe(0.65);
    });
  });

  describe('cycle settings', () => {
    it('returns defaults when unset', () => {
      expect(getCycleSettings()).toEqual(DEFAULT_CYCLE_SETTINGS);
    });

    it('clamps sessionsPerCycle to [2, 6] and persists auto-start flags', () => {
      const dispatchSpy = jest.spyOn(window, 'dispatchEvent');
      const updated = setCycleSettings({
        sessionsPerCycle: 10,
        autoStartBreaks: true,
        autoStartFocus: true,
      });

      expect(updated).toEqual({
        sessionsPerCycle: 6,
        autoStartBreaks: true,
        autoStartFocus: true,
      });
      expect(getCycleSettings()).toEqual(updated);

      const event = dispatchSpy.mock.calls[0][0] as CustomEvent;
      expect(event.type).toBe(CYCLE_SETTINGS_CHANGED_EVENT);
    });
  });
});
