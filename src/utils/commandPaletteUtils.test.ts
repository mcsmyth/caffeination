import {
  filterAndRankCommands,
  getTypeaheadCompletion,
  PaletteCommand,
} from './commandPaletteUtils';

const makeCmd = (overrides: Partial<PaletteCommand> & { id: string; title: string }): PaletteCommand => ({
  category: 'Timer',
  iconName: 'coffee',
  onSelect: () => {},
  ...overrides,
});

const SAMPLE_COMMANDS: PaletteCommand[] = [
  makeCmd({
    id: 'short-break',
    title: 'Short Break (5 min)',
    category: 'Timer',
    keywords: ['rest', '5'],
  }),
  makeCmd({
    id: 'analytics',
    title: 'Open Focus Analytics',
    category: 'Navigation & Data',
    keywords: ['stats', 'heatmap', 'charts'],
  }),
  makeCmd({
    id: 'dark-mode',
    title: 'Switch to Dark Mode',
    category: 'Appearance',
    keywords: ['theme', 'night'],
  }),
  makeCmd({
    id: 'rain',
    title: 'Enable Rain on Window Ambience',
    category: 'Audio & Ambience',
    keywords: ['soundscape', 'noise', 'rain'],
  }),
  makeCmd({
    id: 'export-csv',
    title: 'Export Sessions CSV',
    category: 'Navigation & Data',
    keywords: ['spreadsheet', 'download'],
  }),
];

describe('commandPaletteUtils', () => {
  it('returns all commands when query is empty', () => {
    const results = filterAndRankCommands(SAMPLE_COMMANDS, '');
    expect(results).toHaveLength(SAMPLE_COMMANDS.length);
  });

  it('ranks prefix matches highest and records highlight indices', () => {
    const results = filterAndRankCommands(SAMPLE_COMMANDS, 'sho');
    expect(results.length).toBeGreaterThanOrEqual(1);
    expect(results[0].command.id).toBe('short-break');
    expect(results[0].titleMatchIndices).toEqual([0, 1, 2]);
    if (results.length > 1) {
      expect(results[0].score).toBeGreaterThan(results[1].score);
    }
  });

  it('matches by keywords and multi-word queries', () => {
    const byKeyword = filterAndRankCommands(SAMPLE_COMMANDS, 'heatmap');
    expect(byKeyword[0].command.id).toBe('analytics');

    const byMultiWord = filterAndRankCommands(SAMPLE_COMMANDS, 'dark theme');
    expect(byMultiWord[0].command.id).toBe('dark-mode');
  });

  it('supports fuzzy subsequence matching (e.g. "sb" -> "Short Break")', () => {
    const results = filterAndRankCommands(SAMPLE_COMMANDS, 'sbr');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].command.id).toBe('short-break');
    expect(results[0].titleMatchIndices.length).toBe(3);
  });

  it('computes inline typeahead ghost completion suffix for prefix matches', () => {
    expect(getTypeaheadCompletion('sho', SAMPLE_COMMANDS[0])).toBe('rt Break (5 min)');
    expect(getTypeaheadCompletion('SHO', SAMPLE_COMMANDS[0])).toBe('rt Break (5 min)');
    // Non-prefix match yields no inline ghost completion
    expect(getTypeaheadCompletion('break', SAMPLE_COMMANDS[0])).toBe('');
    expect(getTypeaheadCompletion('', SAMPLE_COMMANDS[0])).toBe('');
  });
});
