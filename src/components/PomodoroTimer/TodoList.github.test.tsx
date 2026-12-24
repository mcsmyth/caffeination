import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { TodoList } from './TodoList';
import { useAuth } from '../../contexts/AuthContext';
import { setStoredGitHubToken } from '../../utils/githubTasksUtils';

jest.mock('../../contexts/AuthContext', () => ({
  useAuth: jest.fn(),
}));

const mockUseAuth = useAuth as jest.Mock;

const makeAuthValue = (overrides: Record<string, unknown> = {}) => ({
  user: { uid: 'u1', displayName: 'Mark' },
  profile: null,
  authLoading: false,
  isConfigured: true,
  syncState: 'synced',
  lastSyncedAt: Date.now(),
  authError: null,
  authFallbackUrl: null,
  isEmbeddedPreview: false,
  linkedProviderIds: ['github.com'],
  githubAccessToken: null,
  clearAuthError: jest.fn(),
  signInWithProvider: jest.fn(),
  signInWithGoogle: jest.fn(),
  signInWithGitHub: jest.fn(),
  linkProvider: jest.fn(),
  connectGitHubForTasks: jest.fn().mockResolvedValue('gho_fresh_token'),
  disconnectGitHubTasks: jest.fn(),
  signOutUser: jest.fn(),
  updateProfile: jest.fn(),
  syncNow: jest.fn(),
  pushLocalPreferences: jest.fn(),
  deleteCloudAccountData: jest.fn(),
  ...overrides,
});

const mockGitHubResponses = () => {
  jest.spyOn(global, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    if (url.endsWith('/user')) {
      return new Response(JSON.stringify({ login: 'mcsmyth' }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.includes('involves%3Amcsmyth')) {
      return new Response(
        JSON.stringify({
          items: [
            {
              id: 201,
              number: 9,
              title: 'Add owner-only admin backoffice',
              html_url: 'https://github.com/mcsmyth/coffee-timer/pull/9',
              repository_url: 'https://api.github.com/repos/mcsmyth/coffee-timer',
              pull_request: {},
              draft: false,
              labels: [{ name: 'feature', color: '0e8a16' }],
              updated_at: '2026-12-23T03:27:48Z',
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
            id: 202,
            number: 14,
            title: 'Fix dark mode contrast on timer',
            html_url: 'https://github.com/mcsmyth/coffee-timer/issues/14',
            repository_url: 'https://api.github.com/repos/mcsmyth/coffee-timer',
            labels: [{ name: 'bug', color: 'd73a4a' }],
            updated_at: '2026-12-24T08:00:00Z',
            user: { login: 'mcsmyth' },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  });
};

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('TodoList GitHub integration', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT =
      true;
    window.localStorage.clear();
    setStoredGitHubToken(null);
    jest.restoreAllMocks();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  const findButtonByText = (pattern: RegExp): HTMLButtonElement => {
    const btn = Array.from(container.querySelectorAll('button')).find((b) =>
      pattern.test(b.textContent || '')
    );
    if (!btn) {
      throw new Error(`Button matching ${pattern} not found`);
    }
    return btn;
  };

  test('shows Connect GitHub prompt when disconnected and triggers OAuth connect', async () => {
    const connectGitHubForTasks = jest.fn().mockResolvedValue(null);
    mockUseAuth.mockReturnValue(makeAuthValue({ connectGitHubForTasks }));

    await act(async () => {
      root.render(<TodoList />);
    });

    await act(async () => {
      findButtonByText(/^GitHub$/i).click();
    });
    expect(container.textContent).toContain('Pull open GitHub Issues & PRs');

    await act(async () => {
      findButtonByText(/Connect GitHub/i).click();
      await flushPromises();
    });
    expect(connectGitHubForTasks).toHaveBeenCalledTimes(1);
  });

  test('fetches open issues and PRs, filters by tab, and imports into todo list', async () => {
    mockGitHubResponses();
    mockUseAuth.mockReturnValue(makeAuthValue({ githubAccessToken: 'gho_valid_token' }));

    await act(async () => {
      root.render(<TodoList />);
    });

    await act(async () => {
      findButtonByText(/^GitHub$/i).click();
      await flushPromises();
      await flushPromises();
    });

    expect(container.textContent).toContain('@mcsmyth');
    expect(container.textContent).toContain('Add owner-only admin backoffice');
    expect(container.textContent).toContain('Fix dark mode contrast on timer');

    // Filter to PRs only
    await act(async () => {
      findButtonByText(/PRs \(1\)/i).click();
    });
    expect(container.textContent).toContain('Add owner-only admin backoffice');
    expect(container.textContent).not.toContain('Fix dark mode contrast on timer');

    // Switch back to All and click + to import Issue #14
    await act(async () => {
      findButtonByText(/All \(2\)/i).click();
    });
    const addBtn = container.querySelector(
      'button[aria-label=\'Add "Fix dark mode contrast on timer" to tasks\']'
    ) as HTMLButtonElement;
    expect(addBtn).not.toBeNull();

    await act(async () => {
      addBtn.click();
      await flushPromises();
    });

    expect(container.textContent).toContain('Issue #14: Fix dark mode contrast on timer');
    const link = container.querySelector(
      'a[href="https://github.com/mcsmyth/coffee-timer/issues/14"]'
    );
    expect(link).not.toBeNull();
    expect(container.querySelector('[aria-label="Added to tasks"]')).not.toBeNull();
  });

  test('prompts to reconnect when GitHub token is expired (401)', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response('{}', { status: 401 }));
    mockUseAuth.mockReturnValue(makeAuthValue({ githubAccessToken: 'gho_expired' }));

    await act(async () => {
      root.render(<TodoList />);
    });

    await act(async () => {
      findButtonByText(/^GitHub$/i).click();
      await flushPromises();
      await flushPromises();
    });

    const alert = container.querySelector('[role="alert"]');
    expect(alert?.textContent).toMatch(/session expired/i);
    expect(findButtonByText(/Reconnect GitHub/i)).toBeTruthy();
  });
});
