export const MUSIC_MUTE_STORAGE_KEY = 'pomodoro_music_muted';

export interface PaletteSearchable {
  title: string;
  description?: string;
  group: string;
  keywords: string[];
}

export const isMacPlatform = (): boolean => {
  if (typeof navigator === 'undefined') return false;
  const platform = navigator.platform || '';
  const ua = navigator.userAgent || '';
  return /Mac|iPhone|iPad|iPod/.test(platform) || /Mac OS|iPhone|iPad/.test(ua);
};

export const getPaletteModifierLabel = (): string => (isMacPlatform() ? '⌘' : 'Ctrl');

export const getPaletteToggleShortcutLabel = (): string =>
  `${getPaletteModifierLabel()}+K`;

/**
 * Command+K on Mac, Ctrl+K elsewhere. Also accepts Ctrl+K on Mac so remote
 * keyboards and Playwright still open the palette.
 */
export const isCommandPaletteToggleEvent = (event: KeyboardEvent): boolean => {
  if (event.altKey) return false;
  if (!(event.metaKey || event.ctrlKey)) return false;
  const key = event.key.toLowerCase();
  return key === 'k' || event.code === 'KeyK';
};

export const normalizeSearch = (value: string): string =>
  value.trim().toLowerCase().replace(/\s+/g, ' ');

export const commandMatchesQuery = (command: PaletteSearchable, query: string): boolean => {
  const normalized = normalizeSearch(query);
  if (!normalized) return true;
  const haystack = [command.title, command.description ?? '', command.group, ...command.keywords]
    .join(' ')
    .toLowerCase();
  return normalized.split(' ').every((token) => haystack.includes(token));
};

export const filterPaletteCommands = <T extends PaletteSearchable>(
  commands: T[],
  query: string
): T[] => commands.filter((command) => commandMatchesQuery(command, query));

export const wrapIndex = (index: number, delta: number, length: number): number => {
  if (length <= 0) return 0;
  return (index + delta + length) % length;
};

/** Integers 1–60 typed into the palette map to the existing custom-timer range. */
export const parseCustomMinutesQuery = (query: string): number | null => {
  const trimmed = query.trim();
  if (!/^\d{1,2}$/.test(trimmed)) return null;
  const minutes = parseInt(trimmed, 10);
  if (minutes < 1 || minutes > 60) return null;
  return minutes;
};

export type EmptyQueryTimerShortcut = 'toggle' | 'reset';

/**
 * While the palette search is empty, Space and R control the timer without
 * requiring the user to arrow to those commands.
 */
export const getEmptyQueryTimerShortcut = (
  event: KeyboardEvent,
  query: string
): EmptyQueryTimerShortcut | null => {
  if (normalizeSearch(query)) return null;
  if (event.metaKey || event.ctrlKey || event.altKey) return null;
  if (event.code === 'Space' || event.key === ' ') return 'toggle';
  if (event.key.toLowerCase() === 'r') return 'reset';
  return null;
};

export const readMusicMuted = (): boolean => {
  try {
    return localStorage.getItem(MUSIC_MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
};

export const setMusicMuted = (isMuted: boolean): void => {
  try {
    localStorage.setItem(MUSIC_MUTE_STORAGE_KEY, String(isMuted));
  } catch {
    // Ignore quota / private-mode failures; still broadcast so the UI can sync.
  }
  window.dispatchEvent(new CustomEvent('musicMuteToggled', { detail: { isMuted } }));
};

export const toggleMusicMuted = (): boolean => {
  const next = !readMusicMuted();
  setMusicMuted(next);
  return next;
};
