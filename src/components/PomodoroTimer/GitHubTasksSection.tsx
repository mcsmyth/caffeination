import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useDraggable } from '@dnd-kit/core';
import {
  Check,
  CircleDot,
  ExternalLink,
  GitPullRequest,
  GripVertical,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Unlink,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { TodoItem } from '../../utils/todoUtils';
import {
  fetchGitHubOpenIssuesAndPRs,
  getCachedGitHubTasks,
  GitHubApiError,
  GitHubFetchResult,
  GitHubTaskItem,
  isGitHubItemInTodos,
} from '../../utils/githubTasksUtils';

export const GITHUB_DRAG_PREFIX = 'github-item:';

type GitHubFilterTab = 'all' | 'issue' | 'pr';

export const GitHubMark: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
  </svg>
);

export const GitHubTaskCardPreview: React.FC<{ item: GitHubTaskItem }> = ({ item }) => (
  <div className="flex items-start gap-2 p-2.5 rounded-lg bg-[#231d19] border border-amber-400/70 shadow-2xl text-white max-w-[340px] pointer-events-none">
    {item.type === 'pr' ? (
      <GitPullRequest className="w-4 h-4 mt-0.5 flex-shrink-0 text-purple-400" />
    ) : (
      <CircleDot className="w-4 h-4 mt-0.5 flex-shrink-0 text-emerald-400" />
    )}
    <div className="min-w-0 flex-1">
      <p className="text-xs font-medium text-white line-clamp-2 leading-snug">
        {item.title}
      </p>
      <p className="text-[11px] text-white/60 truncate mt-0.5">
        {item.repoFullName} #{item.number}
      </p>
    </div>
  </div>
);

interface DraggableGitHubItemProps {
  item: GitHubTaskItem;
  alreadyAdded: boolean;
  onImport: (item: GitHubTaskItem) => void;
}

const DraggableGitHubItem: React.FC<DraggableGitHubItemProps> = ({
  item,
  alreadyAdded,
  onImport,
}) => {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: `${GITHUB_DRAG_PREFIX}${item.id}`,
    data: {
      type: 'github-item',
      item,
    },
    disabled: alreadyAdded,
  });

  return (
    <div
      ref={setNodeRef}
      {...(alreadyAdded ? {} : attributes)}
      {...(alreadyAdded ? {} : listeners)}
      className={`group flex items-start gap-2 p-2 rounded-lg border transition-all select-none ${
        alreadyAdded
          ? 'bg-white/[0.04] border-white/10 opacity-60 cursor-default'
          : isDragging
            ? 'bg-amber-500/20 border-amber-400/60 opacity-40 cursor-grabbing'
            : 'bg-white/[0.07] hover:bg-white/[0.12] border-white/10 hover:border-amber-400/40 cursor-grab active:cursor-grabbing touch-none'
      }`}
      title={
        alreadyAdded
          ? 'Already in your task list'
          : 'Drag into your Tasks list below, or click + to add'
      }
    >
      <div className="flex items-center gap-1 pt-0.5 flex-shrink-0">
        {!alreadyAdded && (
          <GripVertical className="w-3.5 h-3.5 text-white/35 group-hover:text-amber-300/80 transition-colors" />
        )}
        {item.type === 'pr' ? (
          <GitPullRequest
            className={`w-3.5 h-3.5 ${
              item.isDraft ? 'text-gray-400' : 'text-purple-400'
            }`}
          />
        ) : (
          <CircleDot className="w-3.5 h-3.5 text-emerald-400" />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium text-white/95 leading-snug line-clamp-2 break-words">
          {item.title}
        </p>
        <div className="flex flex-wrap items-center gap-1.5 mt-1">
          <span className="text-[10px] text-white/55 truncate max-w-[165px]">
            {item.repoFullName} #{item.number}
          </span>
          {item.isDraft && (
            <span className="px-1.5 py-0.2 rounded text-[9px] font-medium bg-white/10 text-white/70">
              Draft
            </span>
          )}
          {item.labels.slice(0, 2).map((label) => (
            <span
              key={label.name}
              className="px-1.5 py-0.2 rounded-full text-[9px] font-medium bg-white/10 text-white/80 truncate max-w-[90px]"
              style={{ borderLeft: `2px solid #${label.color}` }}
            >
              {label.name}
            </span>
          ))}
        </div>
      </div>

      <div
        className="flex items-center gap-1 flex-shrink-0 pt-0.5"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <a
          href={item.htmlUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="p-1 rounded text-white/45 hover:text-white hover:bg-white/10 transition-colors"
          title="Open on GitHub"
          aria-label={`Open ${item.title} on GitHub`}
        >
          <ExternalLink className="w-3 h-3" />
        </a>
        {alreadyAdded ? (
          <span
            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/20 text-emerald-300"
            aria-label="Added to tasks"
          >
            <Check className="w-2.5 h-2.5" />
          </span>
        ) : (
          <button
            type="button"
            onClick={() => onImport(item)}
            className="p-1 rounded bg-amber-500/20 hover:bg-amber-500 text-amber-300 hover:text-white transition-colors"
            title="Add to tasks"
            aria-label={`Add "${item.title}" to tasks`}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};

interface GitHubTasksSectionProps {
  todos: TodoItem[];
  onImportItem: (item: GitHubTaskItem) => void;
}

export const GitHubTasksSection: React.FC<GitHubTasksSectionProps> = ({
  todos,
  onImportItem,
}) => {
  const {
    githubAccessToken,
    connectGitHubForTasks,
    disconnectGitHubTasks,
    isConfigured,
  } = useAuth();

  const [data, setData] = useState<GitHubFetchResult | null>(() =>
    githubAccessToken ? getCachedGitHubTasks() : null
  );
  const [loading, setLoading] = useState<boolean>(false);
  const [connecting, setConnecting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [needsReconnect, setNeedsReconnect] = useState<boolean>(false);
  const [filterTab, setFilterTab] = useState<GitHubFilterTab>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const loadGitHubItems = useCallback(async (token: string) => {
    setLoading(true);
    setError(null);
    setNeedsReconnect(false);
    try {
      const result = await fetchGitHubOpenIssuesAndPRs(token);
      setData(result);
    } catch (err) {
      if (err instanceof GitHubApiError) {
        setError(err.message);
        setNeedsReconnect(err.requiresReconnect);
      } else {
        setError(err instanceof Error ? err.message : 'Failed to load GitHub issues and PRs.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!githubAccessToken) {
      setData(null);
      setError(null);
      setNeedsReconnect(false);
      return;
    }
    const cached = getCachedGitHubTasks();
    if (cached) {
      setData(cached);
    }
    void loadGitHubItems(githubAccessToken);
  }, [githubAccessToken, loadGitHubItems]);

  const handleConnect = async () => {
    setConnecting(true);
    setError(null);
    setNeedsReconnect(false);
    try {
      const token = await connectGitHubForTasks();
      if (token) {
        await loadGitHubItems(token);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect to GitHub.');
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = () => {
    disconnectGitHubTasks();
    setData(null);
    setError(null);
    setNeedsReconnect(false);
    setSearchQuery('');
  };

  const items = useMemo(() => data?.items ?? [], [data]);

  const counts = useMemo(() => {
    let issues = 0;
    let prs = 0;
    for (const item of items) {
      if (item.type === 'pr') prs += 1;
      else issues += 1;
    }
    return { all: items.length, issues, prs };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (filterTab !== 'all' && item.type !== filterTab) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.repoFullName.toLowerCase().includes(q) ||
        `#${item.number}`.includes(q)
      );
    });
  }, [items, filterTab, searchQuery]);

  if (!isConfigured) {
    return (
      <div className="mb-3 p-3 rounded-xl border border-white/15 bg-white/[0.06] text-xs text-white/70">
        GitHub integration requires Firebase Authentication to be configured.
      </div>
    );
  }

  if (!githubAccessToken) {
    return (
      <div className="mb-3 p-3.5 rounded-xl border border-white/15 bg-white/[0.06] space-y-2.5">
        <div className="flex items-start gap-2.5">
          <div className="p-2 rounded-lg bg-white/10 text-white flex-shrink-0">
            <GitHubMark className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-xs font-semibold text-white">
              Pull open GitHub Issues &amp; PRs
            </h3>
            <p className="text-[11px] text-white/65 mt-0.5 leading-relaxed">
              Connect your GitHub account to fetch open issues and pull requests, then drag &amp; drop them into your tasks.
            </p>
          </div>
        </div>

        {error && (
          <p className="text-[11px] text-red-300 bg-red-500/15 border border-red-400/30 rounded-lg px-2.5 py-1.5" role="alert">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={() => void handleConnect()}
          disabled={connecting}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-white text-gray-900 hover:bg-gray-100 disabled:opacity-60 text-xs font-semibold transition-colors"
        >
          {connecting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <GitHubMark className="w-3.5 h-3.5" />
          )}
          <span>{connecting ? 'Connecting GitHub…' : 'Connect GitHub'}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="mb-3 p-3 rounded-xl border border-white/15 bg-white/[0.06] space-y-2.5">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <GitHubMark className="w-4 h-4 text-white flex-shrink-0" />
          <span className="text-xs font-semibold text-white truncate">
            {data?.user?.login ? `@${data.user.login}` : 'GitHub'}
          </span>
          {loading && <Loader2 className="w-3 h-3 text-amber-300 animate-spin flex-shrink-0" />}
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          <button
            type="button"
            onClick={() => githubAccessToken && void loadGitHubItems(githubAccessToken)}
            disabled={loading}
            className="p-1.5 rounded-md text-white/65 hover:text-white hover:bg-white/10 disabled:opacity-50 transition-colors"
            title="Refresh GitHub issues & PRs"
            aria-label="Refresh GitHub issues and pull requests"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={handleDisconnect}
            className="p-1.5 rounded-md text-white/55 hover:text-red-300 hover:bg-red-500/15 transition-colors"
            title="Disconnect GitHub"
            aria-label="Disconnect GitHub"
          >
            <Unlink className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Filter Tabs + Search */}
      <div className="flex items-center gap-1.5" role="tablist" aria-label="Filter GitHub items">
        {(
          [
            { id: 'all', label: `All (${counts.all})` },
            { id: 'issue', label: `Issues (${counts.issues})` },
            { id: 'pr', label: `PRs (${counts.prs})` },
          ] as Array<{ id: GitHubFilterTab; label: string }>
        ).map((tab) => {
          const active = filterTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilterTab(tab.id)}
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                active
                  ? 'bg-amber-500 text-white'
                  : 'bg-white/10 text-white/70 hover:bg-white/15 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {items.length > 0 && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-white/45 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by title, repo, or #number…"
            aria-label="Filter GitHub issues and PRs"
            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-black/25 border border-white/10 text-xs text-white placeholder-white/45 focus:outline-none focus:ring-1 focus:ring-amber-400/70"
          />
        </div>
      )}

      {/* Error State */}
      {error && (
        <div className="p-2.5 rounded-lg bg-red-500/15 border border-red-400/30 space-y-2" role="alert">
          <p className="text-[11px] text-red-200">{error}</p>
          {needsReconnect && (
            <button
              type="button"
              onClick={() => void handleConnect()}
              disabled={connecting}
              className="px-2.5 py-1 rounded-md bg-white text-gray-900 hover:bg-gray-100 text-[11px] font-semibold transition-colors"
            >
              {connecting ? 'Reconnecting…' : 'Reconnect GitHub'}
            </button>
          )}
        </div>
      )}

      {/* Items List */}
      {!error && loading && items.length === 0 ? (
        <div className="py-5 text-center text-xs text-white/60 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
          <span>Fetching open issues &amp; PRs…</span>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="py-4 text-center text-xs text-white/60 space-y-1.5">
          <p>
            {items.length === 0
              ? 'No open issues or pull requests found.'
              : 'No matching issues or PRs.'}
          </p>
          {items.length === 0 && (
            <button
              type="button"
              onClick={() => void handleConnect()}
              disabled={connecting}
              className="text-[11px] text-amber-300 hover:text-amber-200 underline"
            >
              Need private repos? Reconnect with repo access
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="max-h-56 overflow-y-auto space-y-1.5 pr-0.5">
            {filteredItems.map((item) => (
              <DraggableGitHubItem
                key={item.id}
                item={item}
                alreadyAdded={isGitHubItemInTodos(item, todos)}
                onImport={onImportItem}
              />
            ))}
          </div>
          <p className="text-[10px] text-white/50 text-center">
            Drag any issue or PR into your Tasks list below (or click +)
          </p>
        </>
      )}
    </div>
  );
};
