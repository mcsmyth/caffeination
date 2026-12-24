import {
  extractRepoFullName,
  fetchGitHubOpenIssuesAndPRs,
  formatGitHubItemAsTodoText,
  getCachedGitHubTasks,
  getStoredGitHubToken,
  GitHubApiError,
  GitHubTaskItem,
  isGitHubItemInTodos,
  mergeAndSortGitHubItems,
  normalizeGitHubSearchItems,
  setStoredGitHubToken,
} from './githubTasksUtils';

describe('githubTasksUtils', () => {
  beforeEach(() => {
    window.localStorage.clear();
    jest.restoreAllMocks();
  });

  test('extractRepoFullName parses repository_url and falls back to html_url', () => {
    expect(
      extractRepoFullName('https://api.github.com/repos/mcsmyth/coffee-timer')
    ).toBe('mcsmyth/coffee-timer');
    expect(
      extractRepoFullName(undefined, 'https://github.com/mcsmyth/coffee-timer/pull/9')
    ).toBe('mcsmyth/coffee-timer');
    expect(extractRepoFullName(undefined, undefined)).toBe('github');
  });

  test('normalizeGitHubSearchItems classifies issues vs PRs and validates labels', () => {
    const items = normalizeGitHubSearchItems([
      {
        id: 101,
        number: 9,
        title: 'Add admin backoffice',
        html_url: 'https://github.com/mcsmyth/coffee-timer/pull/9',
        repository_url: 'https://api.github.com/repos/mcsmyth/coffee-timer',
        pull_request: { url: 'https://api.github.com/repos/mcsmyth/coffee-timer/pulls/9' },
        draft: true,
        labels: [
          { name: 'enhancement', color: 'a2eeef' },
          { name: 'bad-color', color: 'nothex' },
        ],
        updated_at: '2026-12-23T03:27:48Z',
        user: { login: 'mcsmyth' },
      },
      {
        id: 102,
        number: 12,
        title: 'Fix dark mode contrast',
        html_url: 'https://github.com/mcsmyth/coffee-timer/issues/12',
        repository_url: 'https://api.github.com/repos/mcsmyth/coffee-timer',
        updated_at: '2026-12-24T01:00:00Z',
        user: { login: 'alice' },
      },
      { invalid: true },
    ]);

    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      id: 101,
      number: 9,
      type: 'pr',
      isDraft: true,
      repoFullName: 'mcsmyth/coffee-timer',
      labels: [
        { name: 'enhancement', color: 'a2eeef' },
        { name: 'bad-color', color: '6b7280' },
      ],
    });
    expect(items[1]).toMatchObject({
      id: 102,
      number: 12,
      type: 'issue',
      isDraft: false,
    });
  });

  test('mergeAndSortGitHubItems deduplicates by ID and sorts newest updated first', () => {
    const older: GitHubTaskItem = {
      id: 1,
      number: 1,
      title: 'Older issue',
      htmlUrl: 'https://github.com/a/b/issues/1',
      repoFullName: 'a/b',
      type: 'issue',
      isDraft: false,
      labels: [],
      updatedAt: '2026-12-20T10:00:00Z',
      authorLogin: 'a',
    };
    const newer: GitHubTaskItem = {
      ...older,
      id: 2,
      number: 2,
      title: 'Newer PR',
      type: 'pr',
      updatedAt: '2026-12-24T10:00:00Z',
    };

    const merged = mergeAndSortGitHubItems([older], [newer, older]);
    expect(merged.map((i) => i.id)).toEqual([2, 1]);
  });

  test('formatGitHubItemAsTodoText preserves URL and tag within maxLength', () => {
    const pr: GitHubTaskItem = {
      id: 9,
      number: 9,
      title: 'A very long pull request title '.repeat(10).trim(),
      htmlUrl: 'https://github.com/mcsmyth/coffee-timer/pull/9',
      repoFullName: 'mcsmyth/coffee-timer',
      type: 'pr',
      isDraft: false,
      labels: [],
      updatedAt: '2026-12-24T10:00:00Z',
      authorLogin: 'mcsmyth',
    };

    const formatted = formatGitHubItemAsTodoText(pr, 200);
    expect(formatted.length).toBeLessThanOrEqual(200);
    expect(formatted.startsWith('PR #9: ')).toBe(true);
    expect(formatted.endsWith('https://github.com/mcsmyth/coffee-timer/pull/9 #pr')).toBe(true);
    expect(isGitHubItemInTodos(pr, [{ text: formatted }])).toBe(true);
    expect(isGitHubItemInTodos(pr, [{ text: 'Unrelated task' }])).toBe(false);
  });

  test('token storage persists and clears cached tasks on disconnect', () => {
    expect(getStoredGitHubToken()).toBeNull();
    setStoredGitHubToken('gho_test_token');
    expect(getStoredGitHubToken()).toBe('gho_test_token');
    setStoredGitHubToken(null);
    expect(getStoredGitHubToken()).toBeNull();
    expect(getCachedGitHubTasks()).toBeNull();
  });

  test('fetchGitHubOpenIssuesAndPRs merges involves + owned results and caches them', async () => {
    const mockFetch = jest.spyOn(global, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/user')) {
        return new Response(JSON.stringify({ login: 'mcsmyth', avatar_url: 'https://img/a.png' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('involves%3Amcsmyth')) {
        return new Response(
          JSON.stringify({
            items: [
              {
                id: 1,
                number: 8,
                title: 'Add command palette',
                html_url: 'https://github.com/mcsmyth/coffee-timer/pull/8',
                repository_url: 'https://api.github.com/repos/mcsmyth/coffee-timer',
                pull_request: {},
                updated_at: '2026-12-22T23:14:43Z',
                user: { login: 'mcsmyth' },
              },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          items: [
            {
              id: 2,
              number: 9,
              title: 'Add admin backoffice',
              html_url: 'https://github.com/mcsmyth/coffee-timer/pull/9',
              repository_url: 'https://api.github.com/repos/mcsmyth/coffee-timer',
              pull_request: {},
              updated_at: '2026-12-23T03:27:48Z',
              user: { login: 'mcsmyth' },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    const res = await fetchGitHubOpenIssuesAndPRs('gho_abc');
    expect(mockFetch).toHaveBeenCalledTimes(3);
    expect(res.user.login).toBe('mcsmyth');
    expect(res.items.map((i) => i.number)).toEqual([9, 8]);
    expect(getCachedGitHubTasks()?.items).toHaveLength(2);
  });

  test('fetchGitHubOpenIssuesAndPRs throws reconnectable GitHubApiError on 401', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response('{}', { status: 401 }));

    await expect(fetchGitHubOpenIssuesAndPRs('expired')).rejects.toMatchObject({
      name: 'GitHubApiError',
      status: 401,
      requiresReconnect: true,
    });
    await expect(fetchGitHubOpenIssuesAndPRs('expired')).rejects.toBeInstanceOf(GitHubApiError);
  });
});
