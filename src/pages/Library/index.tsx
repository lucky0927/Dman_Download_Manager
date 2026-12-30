import React, { useEffect, useMemo, useState } from 'react';
import {
  FolderArchive,
  Search,
  Grid,
  List,
  Layers,
  Trash2,
  ArrowUpDown,
  X,
  XCircle,
  AlertCircle,
  CheckSquare,
  Square,
} from 'lucide-react';
import { useDownloadsStore } from '../../store/useDownloadsStore';
import { useBandwidthStore } from '../../store/useBandwidthStore';
import { useToastStore } from '../../store/useToastStore';
import {
  filterAndSortDownloads,
  getSafeDownloadName,
  SORT_OPTION_LABELS,
  type LibrarySortOption,
  type LibraryStatusFilter,
} from '../../utils/library';
import { ConfirmDialog } from './ConfirmDialog';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingState } from '../../components/ui/LoadingState';
import { Modal } from '../../components/ui/Modal';
import { DownloadItemCard } from '../../components/ui/DownloadItemCard';
import { CATEGORY_ICONS, CATEGORY_LABELS } from '../../components/ui/categoryMeta';
import type { DownloadRecord, DownloadStatus, MediaCategory } from '../../types';

const CATEGORY_TABS: { id: 'all' | MediaCategory; label: string; icon: React.ElementType }[] = [
  { id: 'all', label: 'All Items', icon: Layers },
  ...(
    ['videos', 'audio', 'images', 'documents', 'software', 'games', 'archives', 'other'] as MediaCategory[]
  ).map((id) => ({
    id,
    label: CATEGORY_LABELS[id],
    icon: CATEGORY_ICONS[id],
  })),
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

type BulkConfirmAction =
  | { kind: 'delete-selected'; ids: string[] }
  | { kind: 'cancel-selected'; ids: string[] }
  | { kind: 'clear-completed'; count: number }
  | { kind: 'clear-failed'; count: number };

const CANCELABLE_STATUSES = new Set<DownloadStatus>(['active', 'waiting', 'queued', 'paused']);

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

  const addToast = useToastStore((s) => s.addToast);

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

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: downloads.length };
    for (const item of downloads) {
      const cat = item.categoryId ?? item.category ?? 'other';
      counts[cat] = (counts[cat] ?? 0) + 1;
    }
    return counts;
  }, [downloads]);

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
      addToast({ variant: 'info', title: 'Copied URL', message: getSafeDownloadName(item) || item.url }, 2200);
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

  const displayError = actionError || error;
  const dialogProps = getDialogProps();

  const runAction = async (action: Promise<unknown>) => {
    try { await action; } catch (error) { setActionError((error as Error).message || 'Could not update the download.'); }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      {/* Search, Filter & View Controls */}
      <PageHeader
        title="Download Library"
        description="Organized catalog of completed, active, paused, and archived downloads."
        icon={<FolderArchive size={20} />}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Search Input */}
            <div className="relative">
              <Search size={14} className="absolute left-3.5 top-2.5 text-content-muted" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search library..."
                aria-label="Search library"
                className="pl-9 pr-7 py-1.5 rounded-full bg-surface-card border border-surface-border text-xs text-content-primary placeholder:text-content-muted focus:outline-none focus:ring-2 focus:ring-brand-teal dark:focus:ring-accent-primary transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-2 text-content-muted hover:text-content-primary"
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
              className="px-3.5 py-1.5 rounded-full bg-surface-card border border-surface-border text-xs text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-teal dark:focus:ring-accent-primary"
            >
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>

            {/* Sort Selector */}
            <div className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-full bg-surface-card border border-surface-border">
              <ArrowUpDown size={13} className="text-brand-teal dark:text-accent-primary flex-shrink-0" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as LibrarySortOption)}
                aria-label="Sort downloads"
                className="bg-transparent text-xs text-content-primary focus:outline-none"
              >
                {(Object.keys(SORT_OPTION_LABELS) as LibrarySortOption[]).map((key) => (
                  <option key={key} value={key} className="bg-surface-card text-content-primary">
                    {SORT_OPTION_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>

            {/* View Mode Switcher */}
            <div className="flex items-center rounded-full bg-surface-card border border-surface-border p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`p-1.5 rounded-full transition-colors ${
                  viewMode === 'list'
                    ? 'bg-pastel-aqua text-pastel-on-aqua'
                    : 'text-content-muted hover:text-content-primary'
                }`}
                title="List View"
                aria-label="List View"
              >
                <List size={14} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className={`p-1.5 rounded-full transition-colors ${
                  viewMode === 'grid'
                    ? 'bg-pastel-aqua text-pastel-on-aqua'
                    : 'text-content-muted hover:text-content-primary'
                }`}
                title="Grid View"
                aria-label="Grid View"
              >
                <Grid size={14} />
              </button>
            </div>
          </div>
        }
      />

      {/* Category Filter Tabs */}
      <div className="flex items-center space-x-2 overflow-x-auto pb-1">
        {CATEGORY_TABS.map((cat) => {
          const Icon = cat.icon;
          const isSelected = activeCategory === cat.id;
          const count = categoryCounts[cat.id] ?? 0;
          return (
            <button
              type="button"
              key={cat.id}
              aria-label={cat.label}
              onClick={() => setActiveCategory(cat.id)}
              className={`flex items-center space-x-1.5 px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all dh-focus-ring ${
                isSelected
                  ? 'bg-accent-primary text-accent-primary-contrast shadow-sm'
                  : 'bg-surface-card border border-surface-border text-content-muted hover:text-content-primary hover:bg-surface-hover'
              }`}
            >
              <Icon size={13} />
              <span>{cat.label}</span>
              {count > 0 && (
                <span
                  aria-hidden="true"
                  className={`text-[10px] font-mono px-1.5 py-0.2 rounded-full ${
                    isSelected
                      ? 'bg-white/20 dark:bg-black/15'
                      : 'bg-surface-secondary text-content-muted'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Selection Summary, Sort Indicator & Cleanup Controls Bar */}
      <Card
        variant="secondary"
        className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5"
      >
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <button
            type="button"
            onClick={handleToggleSelectAll}
            disabled={filteredDownloads.length === 0}
            className="flex items-center space-x-1.5 text-xs font-medium text-content-primary hover:text-accent-primary disabled:opacity-40"
          >
            {allFilteredSelected ? (
              <CheckSquare size={15} className="text-accent-primary" />
            ) : (
              <Square size={15} className="text-content-muted" />
            )}
            <span>{allFilteredSelected ? 'Deselect All' : 'Select All'}</span>
          </button>

          {selectedIds.size > 0 && (
            <button
              type="button"
              onClick={handleDeselectAll}
              className="text-xs text-content-muted hover:text-content-primary underline"
            >
              Deselect All
            </button>
          )}

          <span className="text-[11px] font-mono text-content-muted">
            {filteredDownloads.length} item{filteredDownloads.length === 1 ? '' : 's'}
            {selectedIds.size > 0 ? ` • ${selectedIds.size} selected` : ''}
          </span>

          <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded bg-surface-card border border-surface-border text-[10px] font-mono text-accent-primary">
            Sorted: {SORT_OPTION_LABELS[sortBy]}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasActiveFilters && (
            <Button variant="secondary" size="xs" onClick={handleClearFilters}>
              Clear Filters
            </Button>
          )}
          {completedCount > 0 && (
            <button
              type="button"
              onClick={() => setBulkConfirm({ kind: 'clear-completed', count: completedCount })}
              className="px-2.5 py-1 rounded-lg bg-accent-secondary/12 border border-accent-secondary/30 text-accent-secondary text-xs font-medium hover:bg-accent-secondary/20 transition-colors"
            >
              Clear Completed ({completedCount})
            </button>
          )}
          {failedCount > 0 && (
            <button
              type="button"
              onClick={() => setBulkConfirm({ kind: 'clear-failed', count: failedCount })}
              className="px-2.5 py-1 rounded-lg bg-status-danger/12 border border-status-danger/30 text-status-danger text-xs font-medium hover:bg-status-danger/20 transition-colors"
            >
              Clear Failed ({failedCount})
            </button>
          )}
        </div>
      </Card>

      {/* Contextual Bulk-Action Toolbar */}
      {selectedIds.size > 0 && (
        <div
          role="region"
          aria-label="Bulk actions"
          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-accent-primary/10 border border-accent-primary/40"
        >
          <div className="flex items-center space-x-2.5 text-xs">
            <span className="px-2 py-0.5 rounded-full bg-accent-primary text-accent-primary-contrast font-bold font-mono">
              {selectedIds.size} selected
            </span>
            <span className="text-content-primary font-medium">
              Bulk actions apply only to the currently selected records.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedCancelableIds.length > 0 && (
              <Button
                variant="warning"
                size="sm"
                onClick={() =>
                  setBulkConfirm({ kind: 'cancel-selected', ids: selectedCancelableIds })
                }
              >
                <XCircle size={13} />
                <span>Cancel Selected ({selectedCancelableIds.length})</span>
              </Button>
            )}

            <Button
              variant="danger"
              size="sm"
              onClick={() =>
                setBulkConfirm({ kind: 'delete-selected', ids: Array.from(selectedIds) })
              }
            >
              <Trash2 size={13} />
              <span>Delete Selected ({selectedIds.size})</span>
            </Button>

            <Button variant="secondary" size="sm" onClick={handleDeselectAll}>
              Deselect
            </Button>
          </div>
        </div>
      )}

      {/* Error Feedback */}
      {displayError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-status-danger/12 border border-status-danger/35 text-status-danger text-xs flex items-center justify-between"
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
              className="p-1 hover:opacity-80"
            >
              <X size={14} />
            </button>
          )}
        </div>
      )}

      {/* Loading / Empty / Data Views */}
      {isLoading && downloads.length === 0 ? (
        <LoadingState label="Loading downloads from SQLite library..." />
      ) : filteredDownloads.length === 0 ? (
        <Card>
          <EmptyState
            icon={<FolderArchive size={22} />}
            title={
              hasActiveFilters
                ? 'No downloads match your current filters'
                : 'No downloaded files found in this category'
            }
            description={
              hasActiveFilters
                ? 'Try adjusting your search query, category tab, or status filter.'
                : 'Completed downloads from the aria2 engine and SQLite library repository will automatically appear here.'
            }
            actions={
              hasActiveFilters ? (
                <Button variant="primary" size="sm" onClick={handleClearFilters}>
                  Clear All Filters
                </Button>
              ) : undefined
            }
          />
        </Card>
      ) : viewMode === 'list' ? (
        <Card className="divide-y divide-surface-border overflow-hidden">
          {filteredDownloads.map((item) => (
            <DownloadItemCard
              key={item.id}
              item={item}
              variant="row"
              showProgress={item.status !== 'completed'}
              showUrl={false}
              showCheckbox
              useCompactBadgeText
              isSelected={selectedIds.has(item.id)}
              onToggleSelect={toggleSelectOne}
              onPause={(id) => void runAction(pauseDownload(id))}
              onResume={(id) => void runAction(resumeDownload(id))}
              onCancel={(id) => setBulkConfirm({ kind: 'cancel-selected', ids: [id] })}
              onRetry={(id) => void runAction(retryDownload(id))}
              onEditLimits={(rec) => {
                setLimitEditItem(rec);
                setLimitDlKbps(rec.maxSpeedLimitKbps || 0);
                setLimitUlKbps(rec.maxUploadLimitKbps ?? 0);
                setLimitConns(rec.maxConnections || 5);
              }}
              onOpenFile={(id) => void runAction(openFile(id))}
              onRevealInFolder={(id) => void runAction(revealInFolder(id))}
              onCopyUrl={(rec) => void handleCopyUrl(rec)}
              isCopied={copiedId === item.id}
              isDeleteConfirmOpen={deleteConfirmId === item.id}
              onRequestDeleteConfirm={setDeleteConfirmId}
              onDelete={(id, delFile) => void runAction(deleteDownload(id, delFile))}
            />
          ))}
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDownloads.map((item) => (
            <DownloadItemCard
              key={item.id}
              item={item}
              variant="grid"
              showProgress
              showCheckbox
              useCompactBadgeText
              isSelected={selectedIds.has(item.id)}
              onToggleSelect={toggleSelectOne}
              onPause={(id) => void runAction(pauseDownload(id))}
              onResume={(id) => void runAction(resumeDownload(id))}
              onCancel={(id) => setBulkConfirm({ kind: 'cancel-selected', ids: [id] })}
              onRetry={(id) => void runAction(retryDownload(id))}
              onEditLimits={(rec) => {
                setLimitEditItem(rec);
                setLimitDlKbps(rec.maxSpeedLimitKbps || 0);
                setLimitUlKbps(rec.maxUploadLimitKbps ?? 0);
                setLimitConns(rec.maxConnections || 5);
              }}
              onOpenFile={(id) => void runAction(openFile(id))}
              onRevealInFolder={(id) => void runAction(revealInFolder(id))}
              onCopyUrl={(rec) => void handleCopyUrl(rec)}
              isCopied={copiedId === item.id}
              isDeleteConfirmOpen={deleteConfirmId === item.id}
              onRequestDeleteConfirm={setDeleteConfirmId}
              onDelete={(id, delFile) => void runAction(deleteDownload(id, delFile))}
            />
          ))}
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

      <Modal
        isOpen={Boolean(limitEditItem)}
        onClose={() => setLimitEditItem(null)}
        title="Per-Download Speed Limits"
        subtitle={limitEditItem ? getSafeDownloadName(limitEditItem) || 'Download' : undefined}
        ariaLabel="Per-Download Speed Limits"
        maxWidthClass="max-w-md"
        disableClose={isSavingLimits}
      >
        {limitEditItem && (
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
                  setActionError(
                    (err as Error).message || 'Failed to update download speed limits.'
                  );
                } finally {
                  setIsSavingLimits(false);
                }
              })();
            }}
            className="p-5 space-y-4"
          >
            <div className="p-3 rounded-lg bg-surface-secondary border border-surface-border text-[11px] text-content-muted">
              Global limits active: Download{' '}
              <span className="font-mono text-content-primary">
                {maxDownloadSpeedKbps > 0 ? `${maxDownloadSpeedKbps} KB/s` : 'Unlimited'}
              </span>
              , Upload{' '}
              <span className="font-mono text-content-primary">
                {maxUploadSpeedKbps > 0 ? `${maxUploadSpeedKbps} KB/s` : 'Unlimited'}
              </span>
              . Engine enforces the most restrictive cap.
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label htmlFor="task-limit-dl" className="text-xs font-medium text-content-muted">
                  Max Download Speed (KB/s, 0 = Unlimited)
                </label>
                <input
                  id="task-limit-dl"
                  type="number"
                  min={0}
                  value={limitDlKbps}
                  onChange={(e) => setLimitDlKbps(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs font-mono text-content-primary focus:outline-none focus:border-accent-primary"
                />
              </div>

              {limitEditItem.sourceType === 'magnet' || limitEditItem.sourceType === 'torrent' ? (
                <div className="space-y-1">
                  <label htmlFor="task-limit-ul" className="text-xs font-medium text-content-muted">
                    Max Upload Speed (KB/s, 0 = Unlimited)
                  </label>
                  <input
                    id="task-limit-ul"
                    type="number"
                    min={0}
                    value={limitUlKbps}
                    onChange={(e) => setLimitUlKbps(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs font-mono text-content-primary focus:outline-none focus:border-accent-primary"
                  />
                </div>
              ) : (
                <div className="space-y-1">
                  <label
                    htmlFor="task-limit-conns"
                    className="text-xs font-medium text-content-muted"
                  >
                    Connections per Server (1–16)
                  </label>
                  <input
                    id="task-limit-conns"
                    type="number"
                    min={1}
                    max={16}
                    value={limitConns}
                    onChange={(e) => setLimitConns(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs font-mono text-content-primary focus:outline-none focus:border-accent-primary"
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end space-x-2 pt-2">
              <Button variant="secondary" size="sm" onClick={() => setLimitEditItem(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={isSavingLimits}>
                {isSavingLimits ? 'Applying...' : 'Apply Limits'}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
