import {
  commandMatchesQuery,
  filterPaletteCommands,
  getEmptyQueryTimerShortcut,
  isCommandPaletteToggleEvent,
  parseCustomMinutesQuery,
  wrapIndex,
} from './commandPaletteUtils';

const sample = {
  title: 'Start timer',
  description: 'Begin the current session',
  group: 'Timer',
  keywords: ['play', 'resume'],
};

describe('commandPaletteUtils', () => {
  describe('isCommandPaletteToggleEvent', () => {
    it('matches Meta+K and Ctrl+K', () => {
      expect(
        isCommandPaletteToggleEvent(
          new KeyboardEvent('keydown', { key: 'k', metaKey: true })
        )
      ).toBe(true);
      expect(
        isCommandPaletteToggleEvent(
          new KeyboardEvent('keydown', { key: 'K', ctrlKey: true })
        )
      ).toBe(true);
    });

    it('ignores plain K and Alt combinations', () => {
      expect(isCommandPaletteToggleEvent(new KeyboardEvent('keydown', { key: 'k' }))).toBe(false);
      expect(
        isCommandPaletteToggleEvent(
          new KeyboardEvent('keydown', { key: 'k', metaKey: true, altKey: true })
        )
      ).toBe(false);
    });
  });

  describe('filterPaletteCommands', () => {
    it('returns every command when the query is empty', () => {
      expect(filterPaletteCommands([sample], '  ')).toEqual([sample]);
    });

    it('matches tokens across title, keywords, and group', () => {
      expect(commandMatchesQuery(sample, 'start')).toBe(true);
      expect(commandMatchesQuery(sample, 'resume timer')).toBe(true);
      expect(commandMatchesQuery(sample, 'analytics')).toBe(false);
    });
  });

  describe('parseCustomMinutesQuery', () => {
    it('accepts whole minutes in the custom timer range', () => {
      expect(parseCustomMinutesQuery('17')).toBe(17);
      expect(parseCustomMinutesQuery('1')).toBe(1);
      expect(parseCustomMinutesQuery('60')).toBe(60);
    });

    it('rejects values outside 1-60 and non-numeric queries', () => {
      expect(parseCustomMinutesQuery('0')).toBeNull();
      expect(parseCustomMinutesQuery('61')).toBeNull();
      expect(parseCustomMinutesQuery('pomodoro')).toBeNull();
    });
  });

  describe('getEmptyQueryTimerShortcut', () => {
    it('maps Space and R only when the search is empty', () => {
      expect(
        getEmptyQueryTimerShortcut(new KeyboardEvent('keydown', { key: ' ', code: 'Space' }), '')
      ).toBe('toggle');
      expect(getEmptyQueryTimerShortcut(new KeyboardEvent('keydown', { key: 'r' }), '')).toBe(
        'reset'
      );
      expect(getEmptyQueryTimerShortcut(new KeyboardEvent('keydown', { key: 'r' }), 'reset')).toBe(
        null
      );
    });
  });

  describe('wrapIndex', () => {
    it('wraps selection around the list', () => {
      expect(wrapIndex(0, -1, 3)).toBe(2);
      expect(wrapIndex(2, 1, 3)).toBe(0);
      expect(wrapIndex(0, 1, 0)).toBe(0);
    });
  });
});
