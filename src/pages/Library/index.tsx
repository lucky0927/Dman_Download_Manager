import React, { useEffect, useMemo, useState } from 'react';
import {
  FolderArchive,
  Search,
  Grid,
  List,
  Film,
  Music,
  Image,
  FileText,
  Package,
  Gamepad2,
  Archive,
  Layers,
  FolderOpen,
  Trash2,
  Copy,
  ExternalLink,
  CheckCircle2,
  Play,
  Pause,
  RotateCcw,
  ArrowUpDown,
  X,
  XCircle,
  AlertCircle,
  Loader2,
  CheckSquare,
  Square,
  Gauge,
} from 'lucide-react';
import { useDownloadsStore } from '../../store/useDownloadsStore';
import { useBandwidthStore } from '../../store/useBandwidthStore';
import { formatBytes } from '../../utils/format';
import {
  filterAndSortDownloads,
  getKnownFileSizeBytes,
  getSafeDownloadName,
  getSafeDownloadTimestamp,
  SORT_OPTION_LABELS,
  type LibrarySortOption,
  type LibraryStatusFilter,
} from '../../utils/library';
import { ConfirmDialog } from './ConfirmDialog';
import type { DownloadRecord, DownloadStatus, MediaCategory } from '../../types';

const CATEGORY_TABS: { id: 'all' | MediaCategory; label: string; icon: React.ElementType }[] = [
  { id: 'all', label: 'All Items', icon: Layers },
  { id: 'videos', label: 'Videos', icon: Film },
  { id: 'audio', label: 'Audio', icon: Music },
  { id: 'images', label: 'Images', icon: Image },
  { id: 'documents', label: 'Documents', icon: FileText },
  { id: 'software', label: 'Software', icon: Package },
  { id: 'games', label: 'Games', icon: Gamepad2 },
  { id: 'archives', label: 'Archives', icon: Archive },
  { id: 'other', label: 'Other', icon: Layers },
];

const STATUS_OPTIONS: { id: LibraryStatusFilter; label: string }[] = [
  { id: 'all', label: 'All Statuses' },
  { id: 'active', label: 'Active' },
  { id: 'waiting', label: 'Waiting' },
  { id: 'queued', label: 'Queued' },
  { id: 'paused', label: 'Paused' },
  { id: 'completed', label: 'Completed' },
  { id: 'failed', label: 'Failed' },
  { id: 'removed', label: 'Removed' },
];

const STATUS_BADGE_CLASS: Record<DownloadStatus, string> = {
  active: 'bg-accent-primary/15 text-accent-primary border-accent-primary/30',
  waiting: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
  queued: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  paused: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  completed: 'bg-accent-secondary/15 text-accent-secondary border-accent-secondary/30',
  failed: 'bg-red-500/15 text-red-400 border-red-500/30',
  removed: 'bg-slate-500/15 text-text-dark-muted border-slate-500/30',
};

type BulkConfirmAction =
  | { kind: 'delete-selected'; ids: string[] }
  | { kind: 'cancel-selected'; ids: string[] }
  | { kind: 'clear-completed'; count: number }
  | { kind: 'clear-failed'; count: number };

const CANCELABLE_STATUSES = new Set<DownloadStatus>(['active', 'waiting', 'queued', 'paused']);

function formatSafeDate(item: DownloadRecord): string {
  const ts = getSafeDownloadTimestamp(item);
  if (ts <= 0) return '--';
  try {
    return new Date(ts).toLocaleDateString();
  } catch {
    return '--';
  }
}

function formatItemSize(item: DownloadRecord): string {
  const known = getKnownFileSizeBytes(item);
  return known > 0 ? formatBytes(known) : 'Unknown size';
}

export const LibraryPage: React.FC = () => {
  const {
    downloads,
    initialized,
    isLoading,
    error,
    initializeDownloads,
    pauseDownload,
    resumeDownload,
    retryDownload,
    deleteDownload,
    bulkDeleteDownloads,
    bulkCancelDownloads,
    clearCompletedDownloads,
    clearFailedDownloads,
    openFile,
    revealInFolder,
  } = useDownloadsStore();

  const [activeCategory, setActiveCategory] = useState<'all' | MediaCategory>('all');
  const [statusFilter, setStatusFilter] = useState<LibraryStatusFilter>('all');
  const [sortBy, setSortBy] = useState<LibrarySortOption>('date-desc');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [bulkConfirm, setBulkConfirm] = useState<BulkConfirmAction | null>(null);
  const [isBulkProcessing, setIsBulkProcessing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const { maxDownloadSpeedKbps, maxUploadSpeedKbps } = useBandwidthStore();
  const [limitEditItem, setLimitEditItem] = useState<DownloadRecord | null>(null);
  const [limitDlKbps, setLimitDlKbps] = useState(0);
  const [limitUlKbps, setLimitUlKbps] = useState(0);
  const [limitConns, setLimitConns] = useState(5);
  const [isSavingLimits, setIsSavingLimits] = useState(false);

  useEffect(() => {
    if (!initialized) {
      void initializeDownloads();
    }
  }, [initialized, initializeDownloads]);

  useEffect(() => {
    if (!limitEditItem) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSavingLimits) {
        setLimitEditItem(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [limitEditItem, isSavingLimits]);

  const filteredDownloads = useMemo(
    () =>
      filterAndSortDownloads(downloads, {
        category: activeCategory,
        status: statusFilter,
        searchQuery,
        sortBy,
      }),
    [downloads, activeCategory, statusFilter, searchQuery, sortBy]
  );

  // Prune selections when filters or underlying downloads change so hidden records are never selected
  useEffect(() => {
    const visibleIds = new Set(filteredDownloads.map((item) => item.id));
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (visibleIds.has(id)) {
          next.add(id);
        } else {
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [filteredDownloads]);

  const completedCount = useMemo(
    () => downloads.filter((d) => d.status === 'completed').length,
    [downloads]
  );
  const failedCount = useMemo(
    () => downloads.filter((d) => d.status === 'failed').length,
    [downloads]
  );

  const selectedRecords = useMemo(
    () => filteredDownloads.filter((item) => selectedIds.has(item.id)),
    [filteredDownloads, selectedIds]
  );

  const selectedCancelableIds = useMemo(
    () => selectedRecords.filter((item) => CANCELABLE_STATUSES.has(item.status)).map((d) => d.id),
    [selectedRecords]
  );

  const allFilteredSelected =
    filteredDownloads.length > 0 && selectedIds.size === filteredDownloads.length;

  const hasActiveFilters =
    activeCategory !== 'all' || statusFilter !== 'all' || searchQuery.trim().length > 0;

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    setSelectedIds(new Set(filteredDownloads.map((item) => item.id)));
  };

  const handleDeselectAll = () => {
    setSelectedIds(new Set());
  };

  const handleToggleSelectAll = () => {
    if (allFilteredSelected) {
      handleDeselectAll();
    } else {
      handleSelectAll();
    }
  };

  const handleClearFilters = () => {
    setActiveCategory('all');
    setStatusFilter('all');
    setSearchQuery('');
  };

  const handleCopyUrl = async (item: DownloadRecord) => {
    try {
      await navigator.clipboard.writeText(item.url);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleConfirmBulkAction = async () => {
    if (!bulkConfirm) return;
    setIsBulkProcessing(true);
    setActionError(null);
    try {
      let result: { success: boolean; affectedCount: number; error?: string };
      switch (bulkConfirm.kind) {
        case 'delete-selected':
          result = await bulkDeleteDownloads(bulkConfirm.ids);
          if (result.success) {
            setSelectedIds(new Set());
          }
          break;
        case 'cancel-selected':
          result = await bulkCancelDownloads(bulkConfirm.ids);
          if (result.success) {
            setSelectedIds(new Set());
          }
          break;
        case 'clear-completed':
          result = await clearCompletedDownloads();
          break;
        case 'clear-failed':
          result = await clearFailedDownloads();
          break;
      }

      if (!result.success && result.error) {
        setActionError(result.error);
      }
      setBulkConfirm(null);
    } catch (err) {
      setActionError((err as Error).message || 'Bulk operation failed.');
      setBulkConfirm(null);
    } finally {
      setIsBulkProcessing(false);
    }
  };

  const getDialogProps = () => {
    if (!bulkConfirm) {
      return {
        isOpen: false,
        title: '',
        description: '',
        confirmLabel: 'Confirm',
      };
    }

    switch (bulkConfirm.kind) {
      case 'delete-selected':
        return {
          isOpen: true,
          title: 'Remove Selected Records',
          description: `Are you sure you want to remove ${bulkConfirm.ids.length} selected download record(s) from the Library?`,
          note: 'Downloaded files on disk will not be deleted.',
          confirmLabel: `Remove ${bulkConfirm.ids.length} Record(s)`,
          confirmVariant: 'danger' as const,
        };
      case 'cancel-selected':
        return {
          isOpen: true,
          title: 'Cancel Selected Downloads',
          description: `Cancel ${bulkConfirm.ids.length} active or queued download(s)?`,
          note: 'Active transfers will be stopped and marked as Removed in your Library.',
          confirmLabel: `Cancel ${bulkConfirm.ids.length} Download(s)`,
          confirmVariant: 'warning' as const,
        };
      case 'clear-completed':
        return {
          isOpen: true,
          title: 'Clear Completed Downloads',
          description: `Remove all ${bulkConfirm.count} completed download record(s) from the Library?`,
          note: 'Downloaded files on disk will not be deleted.',
          confirmLabel: `Clear ${bulkConfirm.count} Completed`,
          confirmVariant: 'danger' as const,
        };
      case 'clear-failed':
        return {
          isOpen: true,
          title: 'Clear Failed Downloads',
          description: `Remove all ${bulkConfirm.count} failed download record(s) from the Library?`,
          note: 'Any partial files on disk will not be deleted automatically.',
          confirmLabel: `Clear ${bulkConfirm.count} Failed`,
          confirmVariant: 'danger' as const,
        };
    }
  };

  const renderActions = (item: DownloadRecord) => {
    if (deleteConfirmId === item.id) {
      return (
        <div className="flex items-center space-x-1.5">
          <button
            type="button"
            onClick={() => {
              void deleteDownload(item.id, false);
              setDeleteConfirmId(null);
            }}
            className="px-2 py-1 rounded bg-red-500/20 text-red-400 border border-red-500/30 text-[10px] font-semibold hover:bg-red-500/30"
          >
            Remove Entry
          </button>
          <button
            type="button"
            onClick={() => {
              void deleteDownload(item.id, true);
              setDeleteConfirmId(null);
            }}
            className="px-2 py-1 rounded bg-red-500 text-white text-[10px] font-semibold hover:bg-red-600"
          >
            Delete File
          </button>
          <button
            type="button"
            onClick={() => setDeleteConfirmId(null)}
            className="px-2 py-1 rounded bg-background-dark-secondary text-text-dark-muted text-[10px] hover:text-text-dark-primary"
          >
            Cancel
          </button>
        </div>
      );
    }

    return (
      <div className="flex items-center space-x-1.5">
        {item.status === 'active' && (
          <button
            type="button"
            onClick={() => void pauseDownload(item.id)}
            className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-amber-400 hover:bg-amber-500/15"
            title="Pause"
          >
            <Pause size={13} />
          </button>
        )}
        {(item.status === 'paused' || item.status === 'queued') && (
          <button
            type="button"
            onClick={() => void resumeDownload(item.id)}
            className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-accent-secondary hover:bg-accent-secondary/15"
            title="Resume"
          >
            <Play size={13} />
          </button>
        )}
        {(item.status === 'failed' || item.status === 'removed') && (
          <button
            type="button"
            onClick={() => void retryDownload(item.id)}
            className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-accent-primary hover:bg-accent-primary/15"
            title="Retry"
          >
            <RotateCcw size={13} />
          </button>
        )}
        {CANCELABLE_STATUSES.has(item.status) && (
          <button
            type="button"
            onClick={() => {
              setLimitEditItem(item);
              setLimitDlKbps(item.maxSpeedLimitKbps || 0);
              setLimitUlKbps(item.maxUploadLimitKbps ?? 0);
              setLimitConns(item.maxConnections || 5);
            }}
            aria-label={`Speed limits for ${getSafeDownloadName(item) || 'download'}`}
            className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-accent-primary hover:bg-accent-primary/15"
            title="Task Speed Limits"
          >
            <Gauge size={13} />
          </button>
        )}
        {item.status === 'completed' && (
          <button
            type="button"
            onClick={() => void openFile(item.id)}
            className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-accent-secondary hover:bg-accent-secondary/15"
            title="Open File"
          >
            <ExternalLink size={13} />
          </button>
        )}
        <button
          type="button"
          onClick={() => void revealInFolder(item.id)}
          className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-accent-primary hover:bg-accent-primary/15"
          title="Reveal in Folder"
        >
          <FolderOpen size={13} />
        </button>
        <button
          type="button"
          onClick={() => void handleCopyUrl(item)}
          className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-text-dark-muted hover:text-text-dark-primary"
          title="Copy Source URL"
        >
          {copiedId === item.id ? (
            <CheckCircle2 size={13} className="text-accent-secondary" />
          ) : (
            <Copy size={13} />
          )}
        </button>
        {item.status !== 'active' && (
          <button
            type="button"
            onClick={() => setDeleteConfirmId(item.id)}
            className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-text-dark-muted hover:text-red-400 hover:bg-red-500/15"
            title="Delete"
          >
            <Trash2 size={13} />
          </button>
        )}
      </div>
    );
  };

  const displayError = actionError || error;
  const dialogProps = getDialogProps();

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-3 border-b border-background-dark-border dark:border-[#1F2E4A]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-dark-primary dark:text-[#F3F6FC]">
            Download Library
          </h1>
          <p className="text-xs text-text-dark-muted mt-1">
            Organized catalog of completed, active, paused, and archived downloads.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Search Input */}
          <div className="relative">
            <Search size={14} className="absolute left-3 top-2.5 text-text-dark-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search library..."
              aria-label="Search library"
              className="pl-8 pr-7 py-1.5 rounded-lg bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none focus:border-accent-primary"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2 top-2 text-text-dark-muted hover:text-text-dark-primary"
              >
                <X size={13} />
              </button>
            )}
          </div>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as LibraryStatusFilter)}
            aria-label="Filter by status"
            className="px-2.5 py-1.5 rounded-lg bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none focus:border-accent-primary"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          {/* Sort Selector */}
          <div className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A]">
            <ArrowUpDown size={13} className="text-accent-primary flex-shrink-0" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as LibrarySortOption)}
              aria-label="Sort downloads"
              className="bg-transparent text-xs text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none"
            >
              {(Object.keys(SORT_OPTION_LABELS) as LibrarySortOption[]).map((key) => (
                <option key={key} value={key} className="bg-[#16243A] text-[#F3F6FC]">
                  {SORT_OPTION_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          {/* View Mode Switcher */}
          <div className="flex items-center rounded-lg bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`p-1.5 rounded-md ${
                viewMode === 'list'
                  ? 'bg-accent-primary/20 text-accent-primary'
                  : 'text-text-dark-muted hover:text-text-dark-primary'
              }`}
              title="List View"
              aria-label="List View"
            >
              <List size={14} />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`p-1.5 rounded-md ${
                viewMode === 'grid'
                  ? 'bg-accent-primary/20 text-accent-primary'
                  : 'text-text-dark-muted hover:text-text-dark-primary'
              }`}
              title="Grid View"
              aria-label="Grid View"
            >
              <Grid size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center space-x-1.5 overflow-x-auto pb-1">
        {CATEGORY_TABS.map((cat) => {
          const Icon = cat.icon;
          const isSelected = activeCategory === cat.id;
          return (
            <button
              type="button"
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                isSelected
                  ? 'bg-accent-primary text-[#0B1326] font-semibold shadow-sm'
                  : 'bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] text-text-dark-muted hover:text-text-dark-primary'
              }`}
            >
              <Icon size={13} />
              <span>{cat.label}</span>
            </button>
          );
        })}
      </div>

      {/* Selection Summary, Sort Indicator & Cleanup Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-background-dark-secondary/70 dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A]">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <button
            type="button"
            onClick={handleToggleSelectAll}
            disabled={filteredDownloads.length === 0}
            className="flex items-center space-x-1.5 text-xs font-medium text-text-dark-primary dark:text-[#F3F6FC] hover:text-accent-primary disabled:opacity-40"
          >
            {allFilteredSelected ? (
              <CheckSquare size={15} className="text-accent-primary" />
            ) : (
              <Square size={15} className="text-text-dark-muted" />
            )}
            <span>{allFilteredSelected ? 'Deselect All' : 'Select All'}</span>
          </button>

          {selectedIds.size > 0 && (
            <button
              type="button"
              onClick={handleDeselectAll}
              className="text-xs text-text-dark-muted hover:text-text-dark-primary underline"
            >
              Deselect All
            </button>
          )}

          <span className="text-[11px] font-mono text-text-dark-muted">
            {filteredDownloads.length} item{filteredDownloads.length === 1 ? '' : 's'}
            {selectedIds.size > 0 ? ` • ${selectedIds.size} selected` : ''}
          </span>

          <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] text-[10px] font-mono text-accent-primary">
            Sorted: {SORT_OPTION_LABELS[sortBy]}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="px-2.5 py-1 rounded-lg bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-muted hover:text-text-dark-primary"
            >
              Clear Filters
            </button>
          )}
          {completedCount > 0 && (
            <button
              type="button"
              onClick={() => setBulkConfirm({ kind: 'clear-completed', count: completedCount })}
              className="px-2.5 py-1 rounded-lg bg-accent-secondary/10 border border-accent-secondary/30 text-accent-secondary text-xs font-medium hover:bg-accent-secondary/20 transition-colors"
            >
              Clear Completed ({completedCount})
            </button>
          )}
          {failedCount > 0 && (
            <button
              type="button"
              onClick={() => setBulkConfirm({ kind: 'clear-failed', count: failedCount })}
              className="px-2.5 py-1 rounded-lg bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-medium hover:bg-red-500/20 transition-colors"
            >
              Clear Failed ({failedCount})
            </button>
          )}
        </div>
      </div>

      {/* Contextual Bulk-Action Toolbar */}
      {selectedIds.size > 0 && (
        <div
          role="region"
          aria-label="Bulk actions"
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-accent-primary/10 border border-accent-primary/40"
        >
          <div className="flex items-center space-x-2.5 text-xs">
            <span className="px-2 py-0.5 rounded-full bg-accent-primary text-[#0B1326] font-bold font-mono">
              {selectedIds.size} selected
            </span>
            <span className="text-text-dark-primary dark:text-[#F3F6FC] font-medium">
              Bulk actions apply only to the currently selected records.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedCancelableIds.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setBulkConfirm({ kind: 'cancel-selected', ids: selectedCancelableIds })
                }
                className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-semibold hover:bg-amber-500/25 transition-colors"
              >
                <XCircle size={13} />
                <span>Cancel Selected ({selectedCancelableIds.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                setBulkConfirm({ kind: 'delete-selected', ids: Array.from(selectedIds) })
              }
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 text-xs font-semibold hover:bg-red-500/25 transition-colors"
            >
              <Trash2 size={13} />
              <span>Delete Selected ({selectedIds.size})</span>
            </button>

            <button
              type="button"
              onClick={handleDeselectAll}
              className="px-3 py-1.5 rounded-lg bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-muted hover:text-text-dark-primary"
            >
              Deselect
            </button>
          </div>
        </div>
      )}

      {/* Error Feedback */}
      {displayError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-xs flex items-center justify-between"
        >
          <div className="flex items-center space-x-2">
            <AlertCircle size={15} className="flex-shrink-0" />
            <span>{displayError}</span>
          </div>
          {actionError && (
            <button
              type="button"
              onClick={() => setActionError(null)}
              aria-label="Dismiss error"
              className="p-1 text-red-300 hover:text-white"
            >
              <X size={14} />
            </button>
          )}
        </div>
      )}

      {/* Loading / Empty / Data Views */}
      {isLoading && downloads.length === 0 ? (
        <div className="rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] p-12 text-center">
          <Loader2 size={24} className="animate-spin mx-auto text-accent-primary mb-2" />
          <p className="text-xs text-text-dark-muted">Loading downloads from SQLite library...</p>
        </div>
      ) : filteredDownloads.length === 0 ? (
        <div className="rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-accent-primary/10 border border-accent-primary/20 flex items-center justify-center mx-auto text-accent-primary">
            <FolderArchive size={22} />
          </div>
          <h3 className="text-sm font-semibold text-text-dark-primary dark:text-[#F3F6FC]">
            {hasActiveFilters
              ? 'No downloads match your current filters'
              : 'No downloaded files found in this category'}
          </h3>
          <p className="text-xs text-text-dark-muted max-w-sm mx-auto leading-relaxed">
            {hasActiveFilters
              ? 'Try adjusting your search query, category tab, or status filter.'
              : 'Completed downloads from the aria2 engine and SQLite library repository will automatically appear here.'}
          </p>
          {hasActiveFilters && (
            <div className="pt-1">
              <button
                type="button"
                onClick={handleClearFilters}
                className="px-4 py-1.5 rounded-lg bg-accent-primary text-[#0B1326] text-xs font-semibold hover:bg-accent-primary-hover transition-colors"
              >
                Clear All Filters
              </button>
            </div>
          )}
        </div>
      ) : viewMode === 'list' ? (
        <div className="rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] divide-y divide-background-dark-border dark:divide-[#1F2E4A] overflow-hidden">
          {filteredDownloads.map((item) => {
            const displayName = getSafeDownloadName(item) || 'Unnamed file';
            const isSelected = selectedIds.has(item.id);
            const badgeClass = STATUS_BADGE_CLASS[item.status] ?? STATUS_BADGE_CLASS.paused;
            return (
              <div
                key={item.id}
                className={`px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                  isSelected
                    ? 'bg-accent-primary/10'
                    : 'hover:bg-background-dark-secondary/40 dark:hover:bg-[#111C32]/50'
                }`}
              >
                <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelectOne(item.id)}
                    aria-label={`Select ${displayName}`}
                    className="mt-1 sm:mt-0 w-4 h-4 rounded border-background-dark-border dark:border-[#1F2E4A] text-accent-primary focus:ring-accent-primary cursor-pointer"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-text-dark-primary dark:text-[#F3F6FC] truncate">
                        {displayName}
                      </span>
                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-background-dark-secondary dark:bg-[#111C32] text-accent-primary border border-background-dark-border dark:border-[#1F2E4A]">
                        {item.categoryId ?? item.category}
                      </span>
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${badgeClass}`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-text-dark-muted font-mono">
                      <span>{formatItemSize(item)}</span>
                      <span>•</span>
                      <span>{formatSafeDate(item)}</span>
                      <span>•</span>
                      <span className="truncate max-w-md">{item.destination}</span>
                    </div>
                  </div>
                </div>
                {renderActions(item)}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDownloads.map((item) => {
            const displayName = getSafeDownloadName(item) || 'Unnamed file';
            const isSelected = selectedIds.has(item.id);
            const badgeClass = STATUS_BADGE_CLASS[item.status] ?? STATUS_BADGE_CLASS.paused;
            return (
              <div
                key={item.id}
                className={`p-4 rounded-xl border flex flex-col justify-between space-y-4 transition-colors ${
                  isSelected
                    ? 'bg-accent-primary/10 border-accent-primary/60'
                    : 'bg-background-dark-card dark:bg-[#16243A] border-background-dark-border dark:border-[#1F2E4A]'
                }`}
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelectOne(item.id)}
                        aria-label={`Select ${displayName}`}
                        className="w-4 h-4 rounded border-background-dark-border dark:border-[#1F2E4A] text-accent-primary focus:ring-accent-primary cursor-pointer"
                      />
                      <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-accent-primary/15 text-accent-primary border border-accent-primary/30">
                        {item.categoryId ?? item.category}
                      </span>
                    </div>
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${badgeClass}`}>
                      {item.status}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold text-text-dark-primary dark:text-[#F3F6FC] truncate pt-1">
                    {displayName}
                  </h3>
                  <p className="text-[11px] font-mono text-text-dark-muted">
                    {formatItemSize(item)} • {item.progressPercent.toFixed(0)}% •{' '}
                    {formatSafeDate(item)}
                  </p>
                </div>
                <div className="pt-2 border-t border-background-dark-border dark:border-[#1F2E4A] flex justify-end">
                  {renderActions(item)}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        isOpen={dialogProps.isOpen}
        title={dialogProps.title}
        description={dialogProps.description}
        note={dialogProps.note}
        confirmLabel={dialogProps.confirmLabel}
        confirmVariant={dialogProps.confirmVariant}
        isProcessing={isBulkProcessing}
        onConfirm={() => void handleConfirmBulkAction()}
        onCancel={() => setBulkConfirm(null)}
      />

      {limitEditItem && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Per-Download Speed Limits"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void (async () => {
                if (!window.electronAPI?.updateDownloadLimits) return;
                setIsSavingLimits(true);
                setActionError(null);
                try {
                  await window.electronAPI.updateDownloadLimits(limitEditItem.id, {
                    maxSpeedLimitKbps: Math.max(0, Math.floor(limitDlKbps || 0)),
                    maxUploadLimitKbps: Math.max(0, Math.floor(limitUlKbps || 0)),
                    maxConnections: Math.max(1, Math.min(16, Math.floor(limitConns || 5))),
                  });
                  await initializeDownloads();
                  setLimitEditItem(null);
                } catch (err) {
                  setActionError((err as Error).message || 'Failed to update download speed limits.');
                } finally {
                  setIsSavingLimits(false);
                }
              })();
            }}
            className="w-full max-w-md rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] p-5 space-y-4 shadow-xl"
          >
            <div>
              <h3 className="text-sm font-bold text-text-dark-primary dark:text-[#F3F6FC]">
                Per-Download Speed Limits
              </h3>
              <p className="text-[11px] text-text-dark-muted truncate mt-0.5">
                {getSafeDownloadName(limitEditItem) || 'Download'}
              </p>
            </div>

            <div className="p-2.5 rounded-lg bg-background-dark-secondary border border-background-dark-border text-[11px] text-text-dark-muted">
              Global limits active: Download{' '}
              <span className="font-mono text-text-dark-primary">
                {maxDownloadSpeedKbps > 0 ? `${maxDownloadSpeedKbps} KB/s` : 'Unlimited'}
              </span>
              , Upload{' '}
              <span className="font-mono text-text-dark-primary">
                {maxUploadSpeedKbps > 0 ? `${maxUploadSpeedKbps} KB/s` : 'Unlimited'}
              </span>
              . Engine enforces the most restrictive cap.
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label htmlFor="task-limit-dl" className="text-xs font-medium text-text-dark-muted">
                  Max Download Speed (KB/s, 0 = Unlimited)
                </label>
                <input
                  id="task-limit-dl"
                  type="number"
                  min={0}
                  value={limitDlKbps}
                  onChange={(e) => setLimitDlKbps(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs font-mono text-text-dark-primary dark:text-[#F3F6FC]"
                />
              </div>

              {(limitEditItem.sourceType === 'magnet' || limitEditItem.sourceType === 'torrent') ? (
                <div className="space-y-1">
                  <label htmlFor="task-limit-ul" className="text-xs font-medium text-text-dark-muted">
                    Max Upload Speed (KB/s, 0 = Unlimited)
                  </label>
                  <input
                    id="task-limit-ul"
                    type="number"
                    min={0}
                    value={limitUlKbps}
                    onChange={(e) => setLimitUlKbps(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs font-mono text-text-dark-primary dark:text-[#F3F6FC]"
                  />
                </div>
              ) : (
                <div className="space-y-1">
                  <label htmlFor="task-limit-conns" className="text-xs font-medium text-text-dark-muted">
                    Connections per Server (1–16)
                  </label>
                  <input
                    id="task-limit-conns"
                    type="number"
                    min={1}
                    max={16}
                    value={limitConns}
                    onChange={(e) => setLimitConns(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs font-mono text-text-dark-primary dark:text-[#F3F6FC]"
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setLimitEditItem(null)}
                className="px-3.5 py-2 rounded-lg bg-background-dark-secondary border border-background-dark-border text-xs text-text-dark-primary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingLimits}
                className="px-4 py-2 rounded-lg bg-accent-primary text-[#0B1326] font-semibold text-xs disabled:opacity-50"
              >
                {isSavingLimits ? 'Applying...' : 'Apply Limits'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
