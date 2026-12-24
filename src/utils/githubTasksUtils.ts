export interface GitHubLabel {
  name: string;
  color: string;
}

export interface GitHubTaskItem {
  id: number;
  number: number;
  title: string;
  htmlUrl: string;
  repoFullName: string;
  type: 'issue' | 'pr';
  isDraft: boolean;
  labels: GitHubLabel[];
  updatedAt: string;
  authorLogin: string;
}

export interface GitHubUserInfo {
  login: string;
  avatarUrl?: string;
  name?: string;
}

export interface GitHubFetchResult {
  user: GitHubUserInfo;
  items: GitHubTaskItem[];
  fetchedAt: number;
}

export class GitHubApiError extends Error {
  status: number;
  requiresReconnect: boolean;

  constructor(message: string, status: number, requiresReconnect = false) {
    super(message);
    this.name = 'GitHubApiError';
    this.status = status;
    this.requiresReconnect = requiresReconnect;
  }
}

const GITHUB_TOKEN_KEY = 'coffee_timer_github_oauth_token_v1';
const GITHUB_CACHE_KEY = 'coffee_timer_github_tasks_cache_v1';
export const GITHUB_TOKEN_CHANGED_EVENT = 'githubTokenChanged';
const GITHUB_API_BASE = 'https://api.github.com';

export const getStoredGitHubToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  try {
    const token = window.localStorage.getItem(GITHUB_TOKEN_KEY);
    return token && token.trim().length > 0 ? token.trim() : null;
  } catch {
    return null;
  }
};

export const setStoredGitHubToken = (token: string | null): void => {
  if (typeof window === 'undefined') return;
  try {
    if (token && token.trim().length > 0) {
      window.localStorage.setItem(GITHUB_TOKEN_KEY, token.trim());
    } else {
      window.localStorage.removeItem(GITHUB_TOKEN_KEY);
      window.localStorage.removeItem(GITHUB_CACHE_KEY);
    }
  } catch {}
  window.dispatchEvent(
    new CustomEvent(GITHUB_TOKEN_CHANGED_EVENT, {
      detail: { connected: Boolean(token && token.trim().length > 0) },
    })
  );
};

export const getCachedGitHubTasks = (): GitHubFetchResult | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(GITHUB_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GitHubFetchResult;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.user?.login ||
      !Array.isArray(parsed.items)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

export const setCachedGitHubTasks = (data: GitHubFetchResult | null): void => {
  if (typeof window === 'undefined') return;
  try {
    if (data) {
      window.localStorage.setItem(GITHUB_CACHE_KEY, JSON.stringify(data));
    } else {
      window.localStorage.removeItem(GITHUB_CACHE_KEY);
    }
  } catch {}
};

/**
 * Extracts "owner/repo" from a GitHub API repository_url or html_url.
 */
export const extractRepoFullName = (
  repositoryUrl?: string,
  htmlUrl?: string
): string => {
  if (repositoryUrl) {
    const match = repositoryUrl.match(/\/repos\/([^/]+\/[^/]+)$/);
    if (match) return match[1];
  }
  if (htmlUrl) {
    try {
      const parsed = new URL(htmlUrl);
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts.length >= 2) {
        return `${parts[0]}/${parts[1]}`;
      }
    } catch {}
  }
  return 'github';
};

interface RawGitHubSearchItem {
  id?: unknown;
  number?: unknown;
  title?: unknown;
  html_url?: unknown;
  repository_url?: unknown;
  pull_request?: unknown;
  draft?: unknown;
  labels?: unknown;
  updated_at?: unknown;
  user?: { login?: unknown } | null;
}

export const normalizeGitHubSearchItems = (rawItems: unknown[]): GitHubTaskItem[] => {
  if (!Array.isArray(rawItems)) return [];
  const items: GitHubTaskItem[] = [];

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as RawGitHubSearchItem;
    if (
      typeof item.id !== 'number' ||
      typeof item.number !== 'number' ||
      typeof item.title !== 'string' ||
      typeof item.html_url !== 'string'
    ) {
      continue;
    }

    const labels: GitHubLabel[] = Array.isArray(item.labels)
      ? item.labels
          .filter(
            (l): l is { name: string; color?: string } =>
              Boolean(l) &&
              typeof l === 'object' &&
              typeof (l as { name?: unknown }).name === 'string'
          )
          .slice(0, 4)
          .map((l) => ({
            name: l.name,
            color: typeof l.color === 'string' && /^[0-9a-fA-F]{6}$/.test(l.color) ? l.color : '6b7280',
          }))
      : [];

    items.push({
      id: item.id,
      number: item.number,
      title: item.title.trim(),
      htmlUrl: item.html_url,
      repoFullName: extractRepoFullName(
        typeof item.repository_url === 'string' ? item.repository_url : undefined,
        item.html_url
      ),
      type: item.pull_request ? 'pr' : 'issue',
      isDraft: Boolean(item.draft),
      labels,
      updatedAt: typeof item.updated_at === 'string' ? item.updated_at : new Date().toISOString(),
      authorLogin:
        item.user && typeof item.user.login === 'string' ? item.user.login : 'unknown',
    });
  }

  return items;
};

/**
 * Merges multiple GitHub item lists, deduplicating by ID and sorting newest-updated first.
 */
export const mergeAndSortGitHubItems = (
  ...lists: GitHubTaskItem[][]
): GitHubTaskItem[] => {
  const byId = new Map<number, GitHubTaskItem>();
  for (const list of lists) {
    for (const item of list) {
      if (!byId.has(item.id)) {
        byId.set(item.id, item);
      }
    }
  }
  return Array.from(byId.values()).sort((a, b) => {
    const ta = Date.parse(a.updatedAt) || 0;
    const tb = Date.parse(b.updatedAt) || 0;
    return tb - ta;
  });
};

/**
 * Formats a GitHub Issue or PR into a Coffee Timer todo string that preserves
 * the clickable GitHub URL and adds a #pr or #issue filter tag within maxLength.
 */
export const formatGitHubItemAsTodoText = (
  item: GitHubTaskItem,
  maxLength = 200
): string => {
  const prefix = item.type === 'pr' ? `PR #${item.number}: ` : `Issue #${item.number}: `;
  const tag = item.type === 'pr' ? '#pr' : '#issue';
  const suffix = ` ${item.htmlUrl} ${tag}`;
  const cleanTitle = item.title.replace(/\s+/g, ' ').trim();
  const availableForTitle = maxLength - prefix.length - suffix.length;

  if (availableForTitle <= 4) {
    // Fallback if URL is unusually long: keep prefix + title within maxLength
    const fallback = `${prefix}${cleanTitle} ${tag}`;
    return fallback.length > maxLength ? `${fallback.slice(0, maxLength - 1)}…` : fallback;
  }

  const finalTitle =
    cleanTitle.length > availableForTitle
      ? `${cleanTitle.slice(0, availableForTitle - 1).trimEnd()}…`
      : cleanTitle;

  return `${prefix}${finalTitle}${suffix}`;
};

/**
 * Returns true if any todo in the list already references this GitHub item's URL.
 */
export const isGitHubItemInTodos = (
  item: GitHubTaskItem,
  todos: Array<{ text: string }>
): boolean => {
  if (!item.htmlUrl) return false;
  return todos.some((t) => t.text.includes(item.htmlUrl));
};

const githubRequest = async <T>(path: string, token: string): Promise<T> => {
  const response = await fetch(`${GITHUB_API_BASE}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });

  if (response.status === 401) {
    throw new GitHubApiError(
      'Your GitHub session expired. Please reconnect GitHub.',
      401,
      true
    );
  }

  if (response.status === 403) {
    const remaining = response.headers.get('x-ratelimit-remaining');
    if (remaining === '0') {
      throw new GitHubApiError(
        'GitHub API rate limit reached. Try refreshing in a minute.',
        403,
        false
      );
    }
    throw new GitHubApiError(
      'GitHub permission denied. Reconnect GitHub to grant repository access.',
      403,
      true
    );
  }

  if (!response.ok) {
    throw new GitHubApiError(
      `GitHub returned an error (${response.status}). Please try again.`,
      response.status,
      false
    );
  }

  return (await response.json()) as T;
};

interface RawGitHubUser {
  login?: string;
  avatar_url?: string;
  name?: string | null;
}

interface RawGitHubSearchResponse {
  items?: unknown[];
}

/**
 * Fetches all open issues and pull requests for the authenticated GitHub user
 * (both items involving the user and open items in repos owned by the user).
 */
export const fetchGitHubOpenIssuesAndPRs = async (
  token: string
): Promise<GitHubFetchResult> => {
  const rawUser = await githubRequest<RawGitHubUser>('/user', token);
  const login = rawUser.login?.trim();
  if (!login) {
    throw new GitHubApiError(
      'Could not determine your GitHub username. Please reconnect GitHub.',
      500,
      true
    );
  }

  const involvesQuery = encodeURIComponent(`is:open involves:${login}`);
  const ownedQuery = encodeURIComponent(`is:open user:${login}`);

  const [involvesRes, ownedRes] = await Promise.all([
    githubRequest<RawGitHubSearchResponse>(
      `/search/issues?q=${involvesQuery}&sort=updated&order=desc&per_page=50`,
      token
    ),
    githubRequest<RawGitHubSearchResponse>(
      `/search/issues?q=${ownedQuery}&sort=updated&order=desc&per_page=50`,
      token
    ).catch(() => ({ items: [] })),
  ]);

  const items = mergeAndSortGitHubItems(
    normalizeGitHubSearchItems(involvesRes.items ?? []),
    normalizeGitHubSearchItems(ownedRes.items ?? [])
  );

  const result: GitHubFetchResult = {
    user: {
      login,
      avatarUrl: rawUser.avatar_url,
      name: rawUser.name ?? undefined,
    },
    items,
    fetchedAt: Date.now(),
  };

  setCachedGitHubTasks(result);
  return result;
};
