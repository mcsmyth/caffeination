export type CommandCategory =
  | 'Timer'
  | 'Tasks'
  | 'Audio & Ambience'
  | 'Appearance'
  | 'Account'
  | 'Navigation & Data';

export interface PaletteCommand {
  id: string;
  title: string;
  subtitle?: string;
  category: CommandCategory;
  keywords?: string[];
  shortcut?: string;
  badge?: string;
  iconName:
    | 'play'
    | 'pause'
    | 'reset'
    | 'plus'
    | 'check'
    | 'clock'
    | 'coffee'
    | 'music'
    | 'mute'
    | 'skip'
    | 'rain'
    | 'vinyl'
    | 'flame'
    | 'sparkles'
    | 'moon'
    | 'sun'
    | 'image'
    | 'settings'
    | 'analytics'
    | 'keyboard'
    | 'download'
    | 'csv'
    | 'task'
    | 'list'
    | 'trash'
    | 'x'
    | 'monitor'
    | 'repeat'
    | 'sunrise'
    | 'user'
    | 'cloud'
    | 'login'
    | 'logout';
  onSelect: () => void;
}

export interface RankedCommand {
  command: PaletteCommand;
  score: number;
  /** Matched character indices in command.title for visual highlighting */
  titleMatchIndices: number[];
}

/**
 * Computes fuzzy subsequence match indices for query inside target.
 * Returns null if query is not a subsequence of target.
 */
const fuzzySubsequenceIndices = (targetLower: string, queryLower: string): number[] | null => {
  const indices: number[] = [];
  let qi = 0;
  for (let ti = 0; ti < targetLower.length && qi < queryLower.length; ti++) {
    if (targetLower[ti] === queryLower[qi]) {
      indices.push(ti);
      qi++;
    }
  }
  return qi === queryLower.length ? indices : null;
};

/**
 * Scores a single command against a normalized query string.
 * Higher score = stronger match. Returns null if no match.
 */
export const scoreCommand = (command: PaletteCommand, rawQuery: string): RankedCommand | null => {
  const query = rawQuery.trim().toLowerCase();
  if (!query) {
    return { command, score: 0, titleMatchIndices: [] };
  }

  const titleLower = command.title.toLowerCase();
  const subtitleLower = (command.subtitle ?? '').toLowerCase();
  const categoryLower = command.category.toLowerCase();
  const keywordsLower = (command.keywords ?? []).map((k) => k.toLowerCase());

  // 1. Exact title match
  if (titleLower === query) {
    return {
      command,
      score: 1000,
      titleMatchIndices: Array.from({ length: titleLower.length }, (_, i) => i),
    };
  }

  // 2. Title prefix match (best for typeahead)
  if (titleLower.startsWith(query)) {
    return {
      command,
      score: 800 - (titleLower.length - query.length) * 0.5,
      titleMatchIndices: Array.from({ length: query.length }, (_, i) => i),
    };
  }

  // 3. Word-boundary substring match in title
  const wordBoundaryIdx = titleLower.indexOf(` ${query}`);
  if (wordBoundaryIdx !== -1) {
    const start = wordBoundaryIdx + 1;
    return {
      command,
      score: 650 - start,
      titleMatchIndices: Array.from({ length: query.length }, (_, i) => start + i),
    };
  }

  // 4. Anywhere substring match in title
  const substrIdx = titleLower.indexOf(query);
  if (substrIdx !== -1) {
    return {
      command,
      score: 520 - substrIdx,
      titleMatchIndices: Array.from({ length: query.length }, (_, i) => substrIdx + i),
    };
  }

  // 5. Multi-word token match across title + subtitle + keywords + category
  const tokens = query.split(/\s+/).filter(Boolean);
  const combinedHaystack = `${titleLower} ${subtitleLower} ${categoryLower} ${keywordsLower.join(' ')}`;
  if (tokens.length > 1 && tokens.every((tok) => combinedHaystack.includes(tok))) {
    const indices: number[] = [];
    tokens.forEach((tok) => {
      const idx = titleLower.indexOf(tok);
      if (idx !== -1) {
        for (let i = 0; i < tok.length; i++) {
          indices.push(idx + i);
        }
      }
    });
    const uniqueSorted = Array.from(new Set(indices)).sort((a, b) => a - b);
    return {
      command,
      score: 480,
      titleMatchIndices: uniqueSorted,
    };
  }

  // 6. Keyword prefix or substring match
  for (const kw of keywordsLower) {
    if (kw.startsWith(query)) {
      return { command, score: 420, titleMatchIndices: [] };
    }
    if (kw.includes(query)) {
      return { command, score: 360, titleMatchIndices: [] };
    }
  }

  // 7. Subtitle or category substring match
  if (subtitleLower.includes(query)) {
    return { command, score: 320, titleMatchIndices: [] };
  }
  if (categoryLower.includes(query)) {
    return { command, score: 280, titleMatchIndices: [] };
  }

  // 8. Fuzzy subsequence match in title (e.g., "sb" -> "Short Break")
  const fuzzyTitle = fuzzySubsequenceIndices(titleLower, query);
  if (fuzzyTitle) {
    // Prefer tighter clusters and word starts
    const span = fuzzyTitle[fuzzyTitle.length - 1] - fuzzyTitle[0] + 1;
    let boundaryBonus = 0;
    for (const idx of fuzzyTitle) {
      if (idx === 0 || titleLower[idx - 1] === ' ') {
        boundaryBonus += 15;
      }
    }
    return {
      command,
      score: Math.max(100, 240 + boundaryBonus - span),
      titleMatchIndices: fuzzyTitle,
    };
  }

  // 9. Fuzzy subsequence match in keywords
  for (const kw of keywordsLower) {
    if (fuzzySubsequenceIndices(kw, query)) {
      return { command, score: 90, titleMatchIndices: [] };
    }
  }

  return null;
};

/**
 * Filters and ranks commands for Spotlight-style typeahead search.
 */
export const filterAndRankCommands = (
  commands: PaletteCommand[],
  query: string
): RankedCommand[] => {
  const trimmed = query.trim();
  if (!trimmed) {
    return commands.map((command) => ({ command, score: 0, titleMatchIndices: [] }));
  }

  const ranked: RankedCommand[] = [];
  for (const command of commands) {
    const match = scoreCommand(command, trimmed);
    if (match) {
      ranked.push(match);
    }
  }

  return ranked.sort((a, b) => b.score - a.score);
};

/**
 * Computes an inline typeahead ghost completion suffix when the top result's
 * title starts with the user's current query (case-insensitive).
 */
export const getTypeaheadCompletion = (
  query: string,
  topCommand: PaletteCommand | undefined
): string => {
  if (!query || !topCommand) return '';
  const trimmedStart = query.trimStart();
  if (!trimmedStart) return '';

  const title = topCommand.title;
  if (title.toLowerCase().startsWith(trimmedStart.toLowerCase()) && title.length > trimmedStart.length) {
    return title.slice(trimmedStart.length);
  }
  return '';
};
