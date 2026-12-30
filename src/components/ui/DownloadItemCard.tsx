import React from 'react';
import {
  Pause,
  Play,
  XCircle,
  RotateCcw,
  Trash2,
  FolderOpen,
  ExternalLink,
  Copy,
  CheckCircle2,
  Gauge,
  ArrowUp,
  ArrowDown,
  FileCheck2,
  Layers,
} from 'lucide-react';
import { Badge, DOWNLOAD_STATUS_META } from './Badge';
import { ProgressBar } from './ProgressBar';
import { CATEGORY_ICONS } from './categoryMeta';
import { formatBytes, formatDuration, formatSpeed } from '../../utils/format';
import {
  getKnownFileSizeBytes,
  getSafeDownloadName,
  getSafeDownloadTimestamp,
} from '../../utils/library';
import { cn } from '../../utils/cn';
import type { DownloadRecord, DownloadStatus, MediaCategory } from '../../types';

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

function getCategoryOrbClass(category: MediaCategory): string {
  switch (category) {
    case 'videos':
    case 'software':
      return 'bg-pastel-lavender text-pastel-on-lavender';
    case 'games':
    case 'audio':
      return 'bg-pastel-lime text-pastel-on-lime';
    case 'archives':
    case 'images':
      return 'bg-pastel-aqua text-pastel-on-aqua';
    default:
      return 'bg-pastel-aqua text-pastel-on-aqua';
  }
}

export interface DownloadItemCardProps {
  item: DownloadRecord;
  variant?: 'row' | 'grid';
  showProgress?: boolean;
  showUrl?: boolean;
  showCheckbox?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (id: string) => void;
  queueIndex?: number;
  queueTotal?: number;
  onMoveQueue?: (id: string, direction: -1 | 1) => void;
  onPause?: (id: string) => void;
  onResume?: (id: string) => void;
  onCancel?: (id: string) => void;
  onRetry?: (id: string) => void;
  onOpenFile?: (id: string) => void;
  onRevealInFolder?: (id: string) => void;
  onCopyUrl?: (item: DownloadRecord) => void;
  isCopied?: boolean;
  onEditLimits?: (item: DownloadRecord) => void;
  isDeleteConfirmOpen?: boolean;
  onRequestDeleteConfirm?: (id: string | null) => void;
  onDelete?: (id: string, deleteFile: boolean) => void;
  useCompactBadgeText?: boolean;
}

export const DownloadItemCard: React.FC<DownloadItemCardProps> = ({
  item,
  variant = 'row',
  showProgress = true,
  showUrl = true,
  showCheckbox = false,
  isSelected = false,
  onToggleSelect,
  queueIndex = -1,
  queueTotal = 0,
  onMoveQueue,
  onPause,
  onResume,
  onCancel,
  onRetry,
  onOpenFile,
  onRevealInFolder,
  onCopyUrl,
  isCopied = false,
  onEditLimits,
  isDeleteConfirmOpen = false,
  onRequestDeleteConfirm,
  onDelete,
  useCompactBadgeText = false,
}) => {
  const displayName = getSafeDownloadName(item) || 'Unnamed file';
  const category = (item.categoryId ?? item.category ?? 'other') as MediaCategory;
  const CategoryIcon = CATEGORY_ICONS[category] ?? Layers;
  const statusMeta = DOWNLOAD_STATUS_META[item.status] ?? DOWNLOAD_STATUS_META.paused;
  const knownSize = getKnownFileSizeBytes(item);
  const progress =
    item.totalSizeBytes > 0
      ? Math.min(100, Math.max(0, item.progressPercent))
      : item.status === 'completed'
      ? 100
      : 0;

  const shouldRenderBar =
    showProgress &&
    (item.status === 'active' ||
      item.status === 'waiting' ||
      item.status === 'queued' ||
      item.status === 'paused' ||
      progress > 0);

  const renderActionButtons = () => {
    if (isDeleteConfirmOpen && onDelete && onRequestDeleteConfirm) {
      return (
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => {
              onDelete(item.id, false);
              onRequestDeleteConfirm(null);
            }}
            className="px-2.5 py-1 rounded-full bg-pastel-rose text-pastel-on-rose text-[11px] font-semibold hover:opacity-90 transition-opacity"
          >
            Remove Entry
          </button>
          <button
            type="button"
            onClick={() => {
              onDelete(item.id, true);
              onRequestDeleteConfirm(null);
            }}
            className="px-2.5 py-1 rounded-full bg-red-600 text-white text-[11px] font-semibold hover:bg-red-700 transition-colors"
          >
            Delete File
          </button>
          <button
            type="button"
            onClick={() => onRequestDeleteConfirm(null)}
            className="px-2.5 py-1 rounded-full bg-surface-secondary border border-surface-border text-content-muted text-[11px] hover:text-content-primary transition-colors"
          >
            Cancel
          </button>
        </div>
      );
    }

    const iconBtn =
      'w-8 h-8 rounded-full bg-surface-secondary flex items-center justify-center transition-colors dh-focus-ring hover:bg-surface-hover';

    return (
      <div className="flex items-center gap-1.5 flex-shrink-0">
        {(item.status === 'active' || item.status === 'waiting') && onPause && (
          <button
            type="button"
            onClick={() => onPause(item.id)}
            className={cn(iconBtn, 'text-content-primary')}
            title="Pause Download"
          >
            <Pause size={14} />
          </button>
        )}

        {(item.status === 'paused' || item.status === 'queued') && (
          <>
            {item.status === 'queued' && queueIndex >= 0 && onMoveQueue && (
              <>
                <button
                  type="button"
                  onClick={() => onMoveQueue(item.id, -1)}
                  disabled={queueIndex === 0}
                  className={cn(iconBtn, 'text-content-muted hover:text-content-primary disabled:opacity-35')}
                  title="Move Up in Queue"
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  type="button"
                  onClick={() => onMoveQueue(item.id, 1)}
                  disabled={queueIndex >= queueTotal - 1}
                  className={cn(iconBtn, 'text-content-muted hover:text-content-primary disabled:opacity-35')}
                  title="Move Down in Queue"
                >
                  <ArrowDown size={13} />
                </button>
              </>
            )}
            {onResume && (
              <button
                type="button"
                onClick={() => onResume(item.id)}
                className={cn(iconBtn, 'text-accent-secondary')}
                title={item.status === 'queued' ? 'Start Now' : 'Resume Download'}
              >
                <Play size={14} />
              </button>
            )}
          </>
        )}

        {CANCELABLE_STATUSES.has(item.status) && onCancel && (
          <button
            type="button"
            onClick={() => onCancel(item.id)}
            className={cn(iconBtn, 'text-status-danger')}
            title="Cancel Download"
          >
            <XCircle size={14} />
          </button>
        )}

        {CANCELABLE_STATUSES.has(item.status) && onEditLimits && (
          <button
            type="button"
            onClick={() => onEditLimits(item)}
            aria-label={`Speed limits for ${displayName}`}
            className={cn(iconBtn, 'text-accent-primary')}
            title="Task Speed Limits"
          >
            <Gauge size={14} />
          </button>
        )}

        {(item.status === 'failed' || item.status === 'removed') && onRetry && (
          <button
            type="button"
            onClick={() => onRetry(item.id)}
            className={cn(iconBtn, 'text-accent-primary')}
            title="Retry Download"
          >
            <RotateCcw size={14} />
          </button>
        )}

        {item.status === 'completed' && onOpenFile && (
          <button
            type="button"
            onClick={() => onOpenFile(item.id)}
            className={cn(iconBtn, 'text-accent-secondary')}
            title="Open File"
          >
            {variant === 'row' && !onCopyUrl ? <FileCheck2 size={14} /> : <ExternalLink size={14} />}
          </button>
        )}

        {onRevealInFolder && (
          <button
            type="button"
            onClick={() => onRevealInFolder(item.id)}
            className={cn(iconBtn, 'text-content-primary')}
            title="Reveal in Folder"
          >
            <FolderOpen size={14} />
          </button>
        )}

        {onCopyUrl && (
          <button
            type="button"
            onClick={() => onCopyUrl(item)}
            className={cn(iconBtn, 'text-content-muted hover:text-content-primary')}
            title="Copy Source URL"
          >
            {isCopied ? <CheckCircle2 size={14} className="text-accent-secondary" /> : <Copy size={14} />}
          </button>
        )}

        {item.status !== 'active' && item.status !== 'waiting' && onDelete && (
          <button
            type="button"
            onClick={() => {
              if (onRequestDeleteConfirm) {
                onRequestDeleteConfirm(item.id);
              } else {
                onDelete(item.id, false);
              }
            }}
            className={cn(iconBtn, 'text-content-muted hover:text-status-danger')}
            title={onRequestDeleteConfirm ? 'Delete' : 'Remove from List'}
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>
    );
  };

  if (variant === 'grid') {
    return (
      <div
        className={cn(
          'p-5 rounded-[18px] border flex flex-col justify-between gap-4 transition-all',
          isSelected
            ? 'bg-pastel-aqua/20 border-accent-primary'
            : 'bg-surface-card border-surface-border/80 shadow-card hover:border-accent-primary/45'
        )}
      >
        <div className="space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {showCheckbox && onToggleSelect && (
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => onToggleSelect(item.id)}
                  aria-label={`Select ${displayName}`}
                  className="w-4 h-4 rounded border-surface-border text-brand-teal focus:ring-brand-teal cursor-pointer"
                />
              )}
              <div
                className={cn(
                  'w-9 h-9 rounded-full flex items-center justify-center shrink-0',
                  getCategoryOrbClass(category)
                )}
              >
                <CategoryIcon size={16} />
              </div>
              <Badge tone="neutral" className="uppercase">
                {category}
              </Badge>
            </div>
            <Badge tone={statusMeta.tone}>
              {useCompactBadgeText ? item.status : statusMeta.label}
            </Badge>
          </div>

          <h3 className="text-[15px] font-semibold text-content-primary truncate" title={displayName}>
            {displayName}
          </h3>

          <p className="text-xs font-mono text-content-muted">
            <span>{knownSize > 0 ? formatBytes(knownSize) : 'Unknown size'}</span> •{' '}
            {item.progressPercent.toFixed(0)}% • {formatSafeDate(item)}
          </p>

          {shouldRenderBar && (
            <ProgressBar
              value={progress}
              barClassName={statusMeta.barClass}
              label={`${displayName} progress`}
            />
          )}
        </div>

        <div className="pt-3 border-t border-surface-border flex justify-end">
          {renderActionButtons()}
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'py-4 px-2 transition-colors rounded-xl',
        isSelected ? 'bg-pastel-aqua/15' : 'hover:bg-surface-secondary/50'
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          {showCheckbox && onToggleSelect && (
            <input
              type="checkbox"
              checked={isSelected}
              onChange={() => onToggleSelect(item.id)}
              aria-label={`Select ${displayName}`}
              className="w-4 h-4 rounded border-surface-border text-brand-teal focus:ring-brand-teal cursor-pointer shrink-0"
            />
          )}

          <div
            className={cn(
              'w-10 h-10 rounded-full flex items-center justify-center shrink-0',
              item.status === 'failed'
                ? 'bg-pastel-rose text-pastel-on-rose'
                : getCategoryOrbClass(category)
            )}
          >
            <CategoryIcon size={18} />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <p
                className="text-[15px] font-semibold text-content-primary truncate max-w-full sm:max-w-[340px] md:max-w-[440px]"
                title={displayName}
              >
                {displayName}
              </p>
              <Badge tone={statusMeta.tone}>
                {useCompactBadgeText ? item.status : statusMeta.label}
              </Badge>
              <Badge tone="neutral" className="uppercase">
                {category}
              </Badge>
              {item.maxSpeedLimitKbps > 0 && (
                <Badge tone="primary">
                  <Gauge size={10} />
                  <span>{item.maxSpeedLimitKbps} KB/s</span>
                </Badge>
              )}
            </div>

            {showUrl ? (
              <p className="text-xs text-content-muted truncate mt-0.5" title={item.url}>
                {knownSize > 0
                  ? `${formatBytes(item.downloadedSizeBytes)} / ${formatBytes(knownSize)} • ${item.maxConnections} streams`
                  : <><span>Unknown size</span> • {item.maxConnections} streams • {item.url}</>}
              </p>
            ) : (
              <p className="text-xs text-content-muted font-mono truncate mt-0.5">
                <span>{knownSize > 0 ? formatBytes(knownSize) : 'Unknown size'}</span> • {formatSafeDate(item)} •{' '}
                {item.destination}
              </p>
            )}

            {item.status === 'failed' && item.errorMessage && (
              <p className="text-[11px] text-status-danger mt-0.5">{item.errorMessage}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3.5 shrink-0">
          {shouldRenderBar && (
            <div className="hidden sm:flex items-center gap-3">
              <div className="w-28">
                <ProgressBar
                  value={progress}
                  barClassName={statusMeta.barClass}
                  label={`${displayName} progress`}
                />
              </div>
              <span className="font-mono text-xs tabular-nums text-content-primary min-w-[68px] text-right">
                {item.status === 'active'
                  ? formatSpeed(item.speedBytesPerSec)
                  : `${progress.toFixed(0)}%`}
              </span>
            </div>
          )}

          {item.status === 'active' && (
            <span className="hidden md:inline font-mono text-[11px] text-content-muted">
              {formatDuration(item.etaSeconds)}
            </span>
          )}

          {renderActionButtons()}
        </div>
      </div>
    </div>
  );
};
