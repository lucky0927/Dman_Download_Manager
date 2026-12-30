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
import { PageHeader } from '../../components/ui/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';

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
  const { setActiveSection, globalSearchQuery, setGlobalSearchQuery } = useNavStore();

  const [query, setQuery] = useState(globalSearchQuery || '');
  const [scope, setScope] = useState<SearchScope>('all');
  const [launchError, setLaunchError] = useState<string | null>(null);

  React.useEffect(() => {
    if (globalSearchQuery) {
      setQuery(globalSearchQuery);
      setGlobalSearchQuery('');
    }
  }, [globalSearchQuery, setGlobalSearchQuery]);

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
      <PageHeader
        title="Search & Discovery"
        description="Search across your SQLite downloads, bookmarks, and history, or launch open-web searches in the isolated Built-in Browser."
        icon={<SearchIcon size={20} />}
      />

      {/* Search Bar & Scopes */}
      <Card className="p-4">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <SearchIcon size={16} className="absolute left-3.5 top-3 text-content-muted" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLaunchError(null);
                }}
                placeholder="Filter local library, bookmarks, history, or search the web..."
                aria-label="Search query"
                className="w-full pl-10 pr-8 py-2.5 rounded-lg bg-surface-secondary border border-surface-border text-xs text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary font-sans"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear search query"
                  onClick={() => {
                    setQuery('');
                    setLaunchError(null);
                  }}
                  className="absolute right-2.5 top-2.5 text-content-muted hover:text-content-primary"
                >
                  <X size={14} />
                </button>
              )}
            </div>
            <Button type="submit" variant="primary" size="md">
              <Globe size={14} className="stroke-[2.5]" />
              <span>Search in Browser</span>
            </Button>
          </div>

          {launchError && <p className="text-xs text-status-warning">{launchError}</p>}

          <div className="flex items-center space-x-2 overflow-x-auto pt-1">
            <span className="text-[11px] font-medium text-content-muted flex items-center space-x-1 pr-1">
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
                    : 'bg-surface-secondary border border-surface-border text-content-muted hover:text-content-primary'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </form>
      </Card>

      {/* Open Repositories Quick Search Launchers */}
      <div className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-content-muted flex items-center space-x-1.5">
          <Compass size={14} className="text-accent-primary" />
          <span>Open Repositories (Opens in Built-in Browser)</span>
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {OPEN_REPOSITORIES.map((repo) => {
            const targetUrl = normalizedQuery
              ? `${repo.url}${encodeURIComponent(query.trim())}`
              : repo.homeUrl;
            return (
              <Card key={repo.name} interactive className="p-4 flex flex-col justify-between space-y-3">
                <div>
                  <span className="text-[10px] font-mono text-accent-primary">{repo.category}</span>
                  <h3 className="text-sm font-bold text-content-primary mt-0.5">{repo.name}</h3>
                  <p className="text-[11px] text-content-muted mt-1 leading-relaxed">
                    {repo.description}
                  </p>
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void handleOpenInBrowser(targetUrl)}
                  className="w-full text-accent-primary hover:border-accent-primary/50"
                >
                  <span>{normalizedQuery ? `Search ${repo.name}` : `Open ${repo.name}`}</span>
                  <ExternalLink size={12} />
                </Button>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Local SQLite Search Results */}
      <Card className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-surface-border flex items-center justify-between">
          <h2 className="text-sm font-bold text-content-primary">
            Local Matches ({totalLocalMatches})
          </h2>
        </div>

        {totalLocalMatches === 0 ? (
          <EmptyState
            icon={<SearchIcon size={22} />}
            title={
              normalizedQuery
                ? `No local items matching "${query.trim()}"`
                : 'No local records in this scope'
            }
            description={
              normalizedQuery
                ? 'Press "Search in Browser" above or choose an open repository card to search online.'
                : 'Add downloads or save bookmarks in the Built-in Browser to see quick results here.'
            }
          />
        ) : (
          <div className="divide-y divide-surface-border">
            {matchingDownloads.map((item) => (
              <div
                key={`dl-${item.id}`}
                className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-surface-hover/35 transition-colors"
              >
                <div className="flex items-center space-x-3 min-w-0">
                  <FolderArchive size={16} className="text-accent-primary shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-content-primary truncate">
                      {item.fileName}
                    </p>
                    <p className="text-[11px] font-mono text-content-muted truncate">
                      Download • {item.status} •{' '}
                      {formatBytes(item.totalSizeBytes || item.completedLength)}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSection('library')}
                  className="text-xs text-accent-primary hover:underline shrink-0 font-medium"
                >
                  Open Library
                </button>
              </div>
            ))}

            {matchingBookmarks.map((bm) => (
              <div
                key={`bm-${bm.id}`}
                className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-surface-hover/35 transition-colors"
              >
                <div className="flex items-center space-x-3 min-w-0">
                  <Bookmark size={16} className="text-accent-secondary shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-content-primary truncate">
                      {bm.title}
                    </p>
                    <p className="text-[11px] font-mono text-content-muted truncate">{bm.url}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleOpenInBrowser(bm.url)}
                  className="text-xs text-accent-primary hover:underline shrink-0 font-medium"
                >
                  Open Tab
                </button>
              </div>
            ))}

            {matchingHistory.map((h) => (
              <div
                key={`hist-${h.id}`}
                className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-surface-hover/35 transition-colors"
              >
                <div className="flex items-center space-x-3 min-w-0">
                  <History size={16} className="text-content-muted shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-content-primary truncate">{h.title}</p>
                    <p className="text-[11px] font-mono text-content-muted truncate">{h.url}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleOpenInBrowser(h.url)}
                  className="text-xs text-accent-primary hover:underline shrink-0 font-medium"
                >
                  Revisit
                </button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
