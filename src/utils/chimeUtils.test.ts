import {
  CHIME_CHANGED_EVENT,
  getSelectedChime,
  setSelectedChime,
} from './chimeUtils';
import {
  AMBIENT_CHANGED_EVENT,
  DEFAULT_AMBIENT_VOLUMES,
  getAmbientVolumes,
  hasActiveAmbientTracks,
  setAmbientVolume,
} from './ambientSoundEngine';

describe('chimeUtils & ambientSoundEngine settings', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.restoreAllMocks();
  });

  it('defaults to bell chime and persists valid selections', () => {
    expect(getSelectedChime()).toBe('bell');

    const dispatchSpy = jest.spyOn(window, 'dispatchEvent');
    setSelectedChime('marimba');
    expect(getSelectedChime()).toBe('marimba');

    const event = dispatchSpy.mock.calls[0][0] as CustomEvent<{ chime: string }>;
    expect(event.type).toBe(CHIME_CHANGED_EVENT);
    expect(event.detail.chime).toBe('marimba');
  });

  it('falls back to bell when invalid chime is stored', () => {
    localStorage.setItem('pomodoro_chime_type', 'invalid-chime');
    expect(getSelectedChime()).toBe('bell');
  });

  it('persists clamped ambient track volumes and detects active tracks', () => {
    expect(getAmbientVolumes()).toEqual(DEFAULT_AMBIENT_VOLUMES);
    expect(hasActiveAmbientTracks(getAmbientVolumes())).toBe(false);

    const dispatchSpy = jest.spyOn(window, 'dispatchEvent');
    const updated = setAmbientVolume('rain', 0.45);
    expect(updated.rain).toBe(0.45);
    expect(hasActiveAmbientTracks(updated)).toBe(true);

    const clamped = setAmbientVolume('vinyl', 2.0);
    expect(clamped.vinyl).toBe(1);

    const lastEvent = dispatchSpy.mock.calls[dispatchSpy.mock.calls.length - 1][0] as CustomEvent;
    expect(lastEvent.type).toBe(AMBIENT_CHANGED_EVENT);
  });
});
