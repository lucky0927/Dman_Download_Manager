import React, { useMemo, useState } from 'react';
import {
  Search as SearchIcon,
  Filter,
  Globe,
  ExternalLink,
  Compass,
  FolderArchive,
  Bookmark,
  History,
  X,
} from 'lucide-react';
import { useDownloadsStore } from '../../store/useDownloadsStore';
import { useBrowserStore } from '../../store/useBrowserStore';
import { useNavStore } from '../../store/useNavStore';
import { formatBytes } from '../../utils/format';

type SearchScope = 'all' | 'downloads' | 'bookmarks' | 'history';

const OPEN_REPOSITORIES = [
  {
    name: 'Internet Archive',
    category: 'Public Archives',
    url: 'https://archive.org/search?query=',
    homeUrl: 'https://archive.org',
    description: 'Books, audio, videos, and public-domain software collections.',
  },
  {
    name: 'GitHub Repositories',
    category: 'Open Source & Code',
    url: 'https://github.com/search?type=repositories&q=',
    homeUrl: 'https://github.com',
    description: 'Open-source releases, source archives, and developer packages.',
  },
  {
    name: 'Wikimedia Commons',
    category: 'Public Archives',
    url: 'https://commons.wikimedia.org/w/index.php?search=',
    homeUrl: 'https://commons.wikimedia.org',
    description: 'Open-license images, audio files, and educational media.',
  },
  {
    name: 'Project Gutenberg',
    category: 'Education',
    url: 'https://www.gutenberg.org/ebooks/search/?query=',
    homeUrl: 'https://www.gutenberg.org',
    description: 'Free public-domain eBooks in EPUB, Kindle, and plain text formats.',
  },
];

export const SearchPage: React.FC = () => {
  const { downloads } = useDownloadsStore();
  const { bookmarks, history, createTab } = useBrowserStore();
  const { setActiveSection } = useNavStore();

  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');
  const [launchError, setLaunchError] = useState<string | null>(null);

  const normalizedQuery = query.trim().toLowerCase();

  const matchingDownloads = useMemo(() => {
    if (scope !== 'all' && scope !== 'downloads') return [];
    const list = normalizedQuery
      ? downloads.filter(
          (d) =>
            d.fileName.toLowerCase().includes(normalizedQuery) ||
            d.url.toLowerCase().includes(normalizedQuery)
        )
      : downloads;
    return list.slice(0, 10);
  }, [downloads, normalizedQuery, scope]);

  const matchingBookmarks = useMemo(() => {
    if (scope !== 'all' && scope !== 'bookmarks') return [];
    const list = normalizedQuery
      ? bookmarks.filter(
          (b) =>
            b.title.toLowerCase().includes(normalizedQuery) ||
            b.url.toLowerCase().includes(normalizedQuery)
        )
      : bookmarks;
    return list.slice(0, 8);
  }, [bookmarks, normalizedQuery, scope]);

  const matchingHistory = useMemo(() => {
    if (scope !== 'all' && scope !== 'history') return [];
    const list = normalizedQuery
      ? history.filter(
          (h) =>
            h.title.toLowerCase().includes(normalizedQuery) ||
            h.url.toLowerCase().includes(normalizedQuery)
        )
      : history;
    return list.slice(0, 8);
  }, [history, normalizedQuery, scope]);

  const handleOpenInBrowser = async (targetUrlOrQuery: string) => {
    setLaunchError(null);
    const input = targetUrlOrQuery.trim();
    if (!input) {
      setLaunchError('Enter a search query or choose an open repository first.');
      return;
    }
    try {
      await createTab(input);
      setActiveSection('browser');
    } catch (err) {
      setLaunchError((err as Error).message || 'Could not open search in built-in browser.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) {
      setLaunchError('Type keywords to filter local items or search in the Built-in Browser.');
      return;
    }
    void handleOpenInBrowser(query.trim());
  };

  const totalLocalMatches =
    matchingDownloads.length + matchingBookmarks.length + matchingHistory.length;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="pb-3 border-b border-background-dark-border dark:border-[#1F2E4A]">
        <h1 className="text-2xl font-bold tracking-tight text-text-dark-primary dark:text-[#F3F6FC]">
          Search & Discovery
        </h1>
        <p className="text-xs text-text-dark-muted mt-1">
          Search across your SQLite downloads, bookmarks, and history, or launch open-web searches in the isolated Built-in Browser.
        </p>
      </div>

      {/* Search Bar & Scopes */}
      <form
        onSubmit={handleSubmit}
        className="p-4 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] shadow-sm space-y-3"
      >
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <SearchIcon size={16} className="absolute left-3.5 top-3 text-text-dark-muted" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setLaunchError(null);
              }}
              placeholder="Filter local library, bookmarks, history, or search the web..."
              aria-label="Search query"
              className="w-full pl-10 pr-8 py-2.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none focus:border-accent-primary font-sans"
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search query"
                onClick={() => {
                  setQuery('');
                  setLaunchError(null);
                }}
                className="absolute right-2.5 top-2.5 text-text-dark-muted hover:text-text-dark-primary"
              >
                <X size={14} />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-accent-primary text-[#0B1326] font-semibold text-xs shadow-md shadow-accent-primary/20 hover:bg-accent-primary-hover transition-colors flex items-center justify-center space-x-2"
          >
            <Globe size={14} className="stroke-[2.5]" />
            <span>Search in Browser</span>
          </button>
        </div>

        {launchError && (
          <p className="text-xs text-amber-400">{launchError}</p>
        )}

        <div className="flex items-center space-x-2 overflow-x-auto pt-1">
          <span className="text-[11px] font-medium text-text-dark-muted flex items-center space-x-1 pr-1">
            <Filter size={12} />
            <span>Scope:</span>
          </span>
          {(
            [
              { id: 'all', label: 'All Local Items' },
              { id: 'downloads', label: `Downloads (${downloads.length})` },
              { id: 'bookmarks', label: `Bookmarks (${bookmarks.length})` },
              { id: 'history', label: `History (${history.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setScope(tab.id)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap transition-all ${
                scope === tab.id
                  ? 'bg-accent-primary/20 text-accent-primary border border-accent-primary/40'
                  : 'bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-text-dark-muted hover:text-text-dark-primary'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </form>

      {/* Open Repositories Quick Search Launchers */}
      <div className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-text-dark-muted flex items-center space-x-1.5">
          <Compass size={14} className="text-accent-primary" />
          <span>Open Repositories (Opens in Built-in Browser)</span>
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {OPEN_REPOSITORIES.map((repo) => {
            const targetUrl = normalizedQuery
              ? `${repo.url}${encodeURIComponent(query.trim())}`
              : repo.homeUrl;
            return (
              <div
                key={repo.name}
                className="p-4 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] flex flex-col justify-between space-y-3"
              >
                <div>
                  <span className="text-[10px] font-mono text-accent-primary">{repo.category}</span>
                  <h3 className="text-sm font-bold text-text-dark-primary dark:text-[#F3F6FC] mt-0.5">
                    {repo.name}
                  </h3>
                  <p className="text-[11px] text-text-dark-muted mt-1 leading-relaxed">
                    {repo.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleOpenInBrowser(targetUrl)}
                  className="w-full py-1.5 px-3 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] hover:border-accent-primary text-xs font-medium text-accent-primary flex items-center justify-center space-x-1.5 transition-colors"
                >
                  <span>{normalizedQuery ? `Search ${repo.name}` : `Open ${repo.name}`}</span>
                  <ExternalLink size={12} />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Local SQLite Search Results */}
      <div className="rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-background-dark-border dark:border-[#1F2E4A] flex items-center justify-between">
          <h2 className="text-sm font-bold text-text-dark-primary dark:text-[#F3F6FC]">
            Local Matches ({totalLocalMatches})
          </h2>
        </div>

        {totalLocalMatches === 0 ? (
          <div className="p-10 text-center space-y-2">
            <SearchIcon size={28} className="mx-auto text-text-dark-muted opacity-50" />
            <p className="text-sm font-medium text-text-dark-primary dark:text-[#F3F6FC]">
              {normalizedQuery ? `No local items matching "${query.trim()}"` : 'No local records in this scope'}
            </p>
            <p className="text-xs text-text-dark-muted">
              {normalizedQuery
                ? 'Press "Search in Browser" above or choose an open repository card to search online.'
                : 'Add downloads or save bookmarks in the Built-in Browser to see quick results here.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-background-dark-border dark:divide-[#1F2E4A]">
            {matchingDownloads.map((item) => (
              <div key={`dl-${item.id}`} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center space-x-3 min-w-0">
                  <FolderArchive size={16} className="text-accent-primary shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-text-dark-primary dark:text-[#F3F6FC] truncate">
                      {item.fileName}
                    </p>
                    <p className="text-[11px] font-mono text-text-dark-muted truncate">
                      Download • {item.status} • {formatBytes(item.totalSizeBytes || item.completedLength)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSection('library')}
                  className="text-xs text-accent-primary hover:underline shrink-0"
                >
                  Open Library
                </button>
              </div>
            ))}

            {matchingBookmarks.map((bm) => (
              <div key={`bm-${bm.id}`} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center space-x-3 min-w-0">
                  <Bookmark size={16} className="text-accent-secondary shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-text-dark-primary dark:text-[#F3F6FC] truncate">
                      {bm.title}
                    </p>
                    <p className="text-[11px] font-mono text-text-dark-muted truncate">{bm.url}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleOpenInBrowser(bm.url)}
                  className="text-xs text-accent-primary hover:underline shrink-0"
                >
                  Open Tab
                </button>
              </div>
            ))}

            {matchingHistory.map((h) => (
              <div key={`hist-${h.id}`} className="px-5 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center space-x-3 min-w-0">
                  <History size={16} className="text-text-dark-muted shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-text-dark-primary dark:text-[#F3F6FC] truncate">
                      {h.title}
                    </p>
                    <p className="text-[11px] font-mono text-text-dark-muted truncate">{h.url}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleOpenInBrowser(h.url)}
                  className="text-xs text-accent-primary hover:underline shrink-0"
                >
                  Revisit
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
