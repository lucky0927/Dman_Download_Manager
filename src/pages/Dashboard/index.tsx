import React from 'react';
import {
  DownloadCloud,
  CheckCircle2,
  Clock,
  AlertCircle,
  HardDrive,
  Cpu,
  ArrowDown,
  PlusCircle,
  ExternalLink,
  FolderOpen,
  Sparkles,
  Pause,
  Play,
  XCircle,
  RotateCcw,
  Trash2,
  FileCheck2,
  Film,
  Music,
  Image,
  FileText,
  Package,
  Gamepad2,
  Archive,
  Layers,
  ArrowUp,
  ArrowDown as ArrowDownIcon,
} from 'lucide-react';
import { useAppStatusStore } from '../../store/useAppStatusStore';
import { useDownloadsStore } from '../../store/useDownloadsStore';
import { useNavStore } from '../../store/useNavStore';
import { formatBytes, formatDuration, formatSpeed } from '../../utils/format';
import type { DownloadRecord, DownloadStatus, MediaCategory } from '../../types';

const STATUS_BADGES: Record<
  DownloadStatus,
  { label: string; className: string }
> = {
  active: {
    label: 'Downloading',
    className: 'bg-accent-primary/15 text-accent-primary border-accent-primary/30',
  },
  waiting: {
    label: 'Waiting',
    className: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
  },
  queued: {
    label: 'Queued',
    className: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  },
  paused: {
    label: 'Paused',
    className: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  },
  completed: {
    label: 'Completed',
    className: 'bg-accent-secondary/15 text-accent-secondary border-accent-secondary/30',
  },
  failed: {
    label: 'Failed',
    className: 'bg-red-500/15 text-red-400 border-red-500/30',
  },
  removed: {
    label: 'Removed',
    className: 'bg-slate-500/15 text-text-dark-muted border-slate-500/30',
  },
};

const CATEGORY_ICONS: Record<MediaCategory, React.ElementType> = {
  videos: Film,
  audio: Music,
  images: Image,
  documents: FileText,
  software: Package,
  games: Gamepad2,
  archives: Archive,
  other: Layers,
};

export const DashboardPage: React.FC = () => {
  const {
    activeDownloadsCount,
    completedDownloadsCount,
    queuedDownloadsCount,
    failedDownloadsCount,
    totalDownloadedBytes,
    currentDownloadSpeedBytes,
    currentUploadSpeedBytes,
    maxConcurrentDownloads,
    engineStatus,
    storageInfo,
  } = useAppStatusStore();

  const {
    downloads,
    queuedDownloads,
    queueState,
    pauseDownload,
    resumeDownload,
    cancelDownload,
    retryDownload,
    pauseAll,
    resumeAll,
    pauseQueue,
    resumeQueue,
    reorderQueue,
    deleteDownload,
    openFile,
    revealInFolder,
  } = useDownloadsStore();

  const { setActiveSection } = useNavStore();

  const hasAnyDownloads =
    downloads.length > 0 ||
    activeDownloadsCount > 0 ||
    completedDownloadsCount > 0 ||
    queuedDownloadsCount > 0 ||
    failedDownloadsCount > 0;

  const storageUsedPercent =
    storageInfo.totalSpaceBytes > 0
      ? Math.min(
          100,
          Math.round(
            ((storageInfo.totalSpaceBytes - storageInfo.freeSpaceBytes) /
              storageInfo.totalSpaceBytes) *
              100
          )
        )
      : 0;

  const handleMoveQueuedItem = (downloadId: string, direction: -1 | 1) => {
    const orderedIds = queuedDownloads.map((item) => item.id);
    const index = orderedIds.indexOf(downloadId);
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= orderedIds.length) return;
    const nextOrder = [...orderedIds];
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(targetIndex, 0, moved);
    void reorderQueue(nextOrder);
  };

  const renderTaskRow = (item: DownloadRecord) => {
    const badge = STATUS_BADGES[item.status] ?? STATUS_BADGES.paused;
    const progress =
      item.totalSizeBytes > 0
        ? Math.min(100, Math.max(0, item.progressPercent))
        : item.status === 'completed'
        ? 100
        : 0;
    const CategoryIcon = CATEGORY_ICONS[item.category] ?? Layers;
    const queueIdx =
      item.status === 'queued' ? queuedDownloads.findIndex((q) => q.id === item.id) : -1;

    return (
      <div
        key={item.id}
        className="px-5 py-4 hover:bg-background-dark-secondary/40 dark:hover:bg-[#111C32]/50 transition-colors space-y-2.5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center space-x-2.5">
              <div className="w-6 h-6 rounded-md bg-accent-primary/10 border border-accent-primary/20 flex items-center justify-center text-accent-primary flex-shrink-0">
                <CategoryIcon size={13} />
              </div>
              <span className="text-sm font-semibold text-text-dark-primary dark:text-[#F3F6FC] truncate">
                {item.name}
              </span>
              <span
                className={`text-[10px] font-mono px-2 py-0.5 rounded-full border whitespace-nowrap ${badge.className}`}
              >
                {badge.label}
              </span>
              <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-background-dark-secondary dark:bg-[#111C32] text-text-dark-muted border border-background-dark-border dark:border-[#1F2E4A]">
                {item.category}
              </span>
            </div>
            <p className="text-[11px] text-text-dark-muted font-mono truncate mt-0.5">
              {item.url}
            </p>
            {item.status === 'failed' && item.errorMessage && (
              <p className="text-[11px] text-red-400 mt-1">{item.errorMessage}</p>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex items-center space-x-1.5 flex-shrink-0">
            {(item.status === 'active' || item.status === 'waiting') && (
              <>
                <button
                  onClick={() => void pauseDownload(item.id)}
                  className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-amber-400 hover:bg-amber-500/15 transition-colors"
                  title="Pause Download"
                >
                  <Pause size={14} />
                </button>
                <button
                  onClick={() => void cancelDownload(item.id)}
                  className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-red-400 hover:bg-red-500/15 transition-colors"
                  title="Cancel Download"
                >
                  <XCircle size={14} />
                </button>
              </>
            )}

            {(item.status === 'paused' || item.status === 'queued') && (
              <>
                {item.status === 'queued' && queueIdx >= 0 && (
                  <>
                    <button
                      onClick={() => handleMoveQueuedItem(item.id, -1)}
                      disabled={queueIdx === 0}
                      className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-text-dark-muted hover:text-text-dark-primary disabled:opacity-40 transition-colors"
                      title="Move Up in Queue"
                    >
                      <ArrowUp size={13} />
                    </button>
                    <button
                      onClick={() => handleMoveQueuedItem(item.id, 1)}
                      disabled={queueIdx === queuedDownloads.length - 1}
                      className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-text-dark-muted hover:text-text-dark-primary disabled:opacity-40 transition-colors"
                      title="Move Down in Queue"
                    >
                      <ArrowDownIcon size={13} />
                    </button>
                  </>
                )}
                <button
                  onClick={() => void resumeDownload(item.id)}
                  className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-accent-secondary hover:bg-accent-secondary/15 transition-colors"
                  title={item.status === 'queued' ? 'Start Now' : 'Resume Download'}
                >
                  <Play size={14} />
                </button>
                <button
                  onClick={() => void cancelDownload(item.id)}
                  className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-red-400 hover:bg-red-500/15 transition-colors"
                  title="Cancel Download"
                >
                  <XCircle size={14} />
                </button>
              </>
            )}

            {(item.status === 'failed' || item.status === 'removed') && (
              <button
                onClick={() => void retryDownload(item.id)}
                className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-accent-primary hover:bg-accent-primary/15 transition-colors"
                title="Retry Download"
              >
                <RotateCcw size={14} />
              </button>
            )}

            {item.status === 'completed' && (
              <>
                <button
                  onClick={() => void openFile(item.id)}
                  className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-accent-secondary hover:bg-accent-secondary/15 transition-colors"
                  title="Open File"
                >
                  <FileCheck2 size={14} />
                </button>
                <button
                  onClick={() => void revealInFolder(item.id)}
                  className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-accent-primary hover:bg-accent-primary/15 transition-colors"
                  title="Reveal in Folder"
                >
                  <FolderOpen size={14} />
                </button>
              </>
            )}

            {item.status !== 'active' && item.status !== 'waiting' && (
              <button
                onClick={() => void deleteDownload(item.id, false)}
                className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-text-dark-muted hover:text-red-400 hover:bg-red-500/15 transition-colors"
                title="Remove from List"
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1">
          <div className="w-full h-1.5 rounded-full bg-background-dark-secondary dark:bg-[#111C32] overflow-hidden border border-background-dark-border/60 dark:border-[#1F2E4A]">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                item.status === 'completed'
                  ? 'bg-accent-secondary'
                  : item.status === 'failed'
                  ? 'bg-red-400'
                  : item.status === 'paused'
                  ? 'bg-amber-400'
                  : 'bg-accent-primary'
              }`}
              style={{ width: `${progress}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] text-text-dark-muted font-mono">
            <span>
              {formatBytes(item.downloadedSizeBytes)}
              {item.totalSizeBytes > 0
                ? ` / ${formatBytes(item.totalSizeBytes)}`
                : item.status === 'active' || item.status === 'paused'
                ? ' / Unknown size'
                : ''}
              {' • '}
              {item.totalSizeBytes > 0 || item.status === 'completed'
                ? `${progress.toFixed(1)}%`
                : '--'}
            </span>
            <div className="flex items-center space-x-3">
              {item.status === 'active' && (
                <>
                  <span className="text-accent-primary">{formatSpeed(item.speedBytesPerSec)}</span>
                  <span>ETA: {formatDuration(item.etaSeconds)}</span>
                </>
              )}
              <span>{item.maxConnections} streams</span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-background-dark-border dark:border-[#1F2E4A]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-dark-primary dark:text-[#F3F6FC]">
            Overview
          </h1>
          <p className="text-xs text-text-dark-muted mt-1">
            System health, active throughput, and download activity dashboard.
          </p>
        </div>

        <div className="flex items-center space-x-2.5">
          {hasAnyDownloads && (
            <>
              <button
                onClick={() => void pauseAll()}
                className="flex items-center space-x-1.5 px-3 py-2 rounded-lg bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] text-xs font-medium text-text-dark-primary dark:text-[#F3F6FC] hover:bg-background-dark-hover transition-colors"
                title="Pause All Active Downloads"
              >
                <Pause size={13} className="text-amber-400" />
                <span>Pause All</span>
              </button>
              <button
                onClick={() => void resumeAll()}
                className="flex items-center space-x-1.5 px-3 py-2 rounded-lg bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] text-xs font-medium text-text-dark-primary dark:text-[#F3F6FC] hover:bg-background-dark-hover transition-colors"
                title="Resume All Paused Downloads"
              >
                <Play size={13} className="text-accent-secondary" />
                <span>Resume All</span>
              </button>
            </>
          )}
          <button
            onClick={() => setActiveSection('new-download')}
            className="flex items-center space-x-2 px-4 py-2 rounded-lg bg-accent-primary text-[#0B1326] font-semibold text-xs shadow-md shadow-accent-primary/25 hover:bg-accent-primary-hover active:scale-98 transition-all"
          >
            <PlusCircle size={15} className="stroke-[2.5]" />
            <span>New Download</span>
          </button>
        </div>
      </div>

      {/* Primary Metrics Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="p-4 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] flex flex-col justify-between shadow-sm">
          <div className="flex items-center justify-between text-text-dark-muted">
            <span className="text-[11px] font-medium">Active</span>
            <div className="w-6 h-6 rounded-md bg-accent-primary/10 flex items-center justify-center text-accent-primary">
              <DownloadCloud size={14} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-text-dark-primary dark:text-[#F3F6FC] font-mono-numbers">
              {activeDownloadsCount}
            </div>
            <div className="text-[10px] text-accent-primary font-medium mt-0.5">Live tasks</div>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] flex flex-col justify-between shadow-sm">
          <div className="flex items-center justify-between text-text-dark-muted">
            <span className="text-[11px] font-medium">Queued</span>
            <div className="w-6 h-6 rounded-md bg-blue-500/10 flex items-center justify-center text-blue-400">
              <Clock size={14} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-text-dark-primary dark:text-[#F3F6FC] font-mono-numbers">
              {queuedDownloadsCount}
            </div>
            <div className="text-[10px] text-text-dark-muted font-medium mt-0.5">
              {queueState.paused ? 'Queue paused' : 'Pending execution'}
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] flex flex-col justify-between shadow-sm">
          <div className="flex items-center justify-between text-text-dark-muted">
            <span className="text-[11px] font-medium">Completed</span>
            <div className="w-6 h-6 rounded-md bg-accent-secondary/15 flex items-center justify-center text-accent-secondary">
              <CheckCircle2 size={14} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-accent-secondary font-mono-numbers">
              {completedDownloadsCount}
            </div>
            <div className="text-[10px] text-accent-secondary/80 font-medium mt-0.5">
              Successfully finished
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] flex flex-col justify-between shadow-sm">
          <div className="flex items-center justify-between text-text-dark-muted">
            <span className="text-[11px] font-medium">Failed</span>
            <div className="w-6 h-6 rounded-md bg-red-500/10 flex items-center justify-center text-red-400">
              <AlertCircle size={14} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl font-bold text-text-dark-primary dark:text-[#F3F6FC] font-mono-numbers">
              {failedDownloadsCount}
            </div>
            <div className="text-[10px] text-text-dark-muted font-medium mt-0.5">
              Errors / retries
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] flex flex-col justify-between shadow-sm">
          <div className="flex items-center justify-between text-text-dark-muted">
            <span className="text-[11px] font-medium">Total Data</span>
            <div className="w-6 h-6 rounded-md bg-purple-500/10 flex items-center justify-center text-purple-400">
              <HardDrive size={14} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-lg font-bold text-text-dark-primary dark:text-[#F3F6FC] font-mono-numbers truncate">
              {formatBytes(totalDownloadedBytes)}
            </div>
            <div className="text-[10px] text-text-dark-muted font-medium mt-0.5">
              Across all tasks
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] flex flex-col justify-between shadow-sm">
          <div className="flex items-center justify-between text-text-dark-muted">
            <span className="text-[11px] font-medium">Throughput</span>
            <div className="w-6 h-6 rounded-md bg-accent-primary/10 flex items-center justify-center text-accent-primary">
              <ArrowDown size={14} />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-lg font-bold text-accent-primary font-mono-numbers truncate">
              {formatSpeed(currentDownloadSpeedBytes)}
            </div>
            <div className="text-[10px] text-text-dark-muted font-medium mt-0.5">
              Live bandwidth
            </div>
          </div>
        </div>
      </div>

      {/* Engine Status & Disk Storage Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Cpu size={16} className="text-accent-primary" />
              <h2 className="text-xs font-semibold text-text-dark-primary dark:text-[#F3F6FC]">
                Engine Diagnostic
              </h2>
            </div>
            <span
              className={`flex items-center space-x-1 text-[10px] px-2 py-0.5 rounded-full font-mono border ${
                engineStatus.connected
                  ? 'bg-accent-secondary/15 text-accent-secondary border-accent-secondary/30'
                  : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  engineStatus.connected ? 'bg-accent-secondary animate-pulse' : 'bg-amber-400'
                }`}
              />
              <span>{engineStatus.connected ? 'Operational' : 'Offline'}</span>
            </span>
          </div>

          <div className="mt-4 space-y-2 text-xs">
            <div className="flex justify-between text-text-dark-muted">
              <span>Backend Core:</span>
              <span className="font-mono text-text-dark-primary dark:text-[#F3F6FC]">
                {engineStatus.version}
              </span>
            </div>
            <div className="flex justify-between text-text-dark-muted">
              <span>Concurrent Limit:</span>
              <span className="font-mono text-text-dark-primary dark:text-[#F3F6FC]">
                {maxConcurrentDownloads} Tasks
              </span>
            </div>
            <div className="flex justify-between text-text-dark-muted">
              <span>Upload Bandwidth:</span>
              <span className="font-mono text-accent-secondary">
                {formatSpeed(currentUploadSpeedBytes)}
              </span>
            </div>
            {!engineStatus.connected && engineStatus.lastError && (
              <p className="text-[11px] text-amber-400 pt-1 leading-snug">
                {engineStatus.lastError}
              </p>
            )}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] flex flex-col justify-between md:col-span-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <HardDrive size={16} className="text-accent-secondary" />
              <h2 className="text-xs font-semibold text-text-dark-primary dark:text-[#F3F6FC]">
                Storage Availability
              </h2>
            </div>
            <div className="flex items-center space-x-1.5 text-xs text-text-dark-muted">
              <FolderOpen size={13} />
              <span className="font-mono text-[11px] truncate max-w-xs">
                {storageInfo.downloadDir}
              </span>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            <div className="flex justify-between text-xs">
              <span className="text-text-dark-muted">
                Free:{' '}
                <strong className="text-text-dark-primary dark:text-[#F3F6FC] font-mono">
                  {formatBytes(storageInfo.freeSpaceBytes)}
                </strong>
              </span>
              <span className="text-text-dark-muted">
                Total:{' '}
                <strong className="text-text-dark-primary dark:text-[#F3F6FC] font-mono">
                  {formatBytes(storageInfo.totalSpaceBytes)}
                </strong>
              </span>
            </div>

            <div className="w-full h-2 rounded-full bg-background-dark-secondary dark:bg-[#111C32] overflow-hidden border border-background-dark-border dark:border-[#1F2E4A]">
              <div
                className="h-full bg-gradient-to-r from-accent-primary to-accent-secondary rounded-full transition-all duration-500"
                style={{ width: `${storageUsedPercent}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Main Download Activity Area */}
      <div className="rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] overflow-hidden shadow-sm">
        <div className="px-5 py-4 border-b border-background-dark-border dark:border-[#1F2E4A] flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <DownloadCloud size={16} className="text-accent-primary" />
            <h2 className="text-sm font-semibold text-text-dark-primary dark:text-[#F3F6FC]">
              Download Tasks
            </h2>
          </div>
          <div className="flex items-center space-x-3">
            {queuedDownloadsCount > 0 && (
              <button
                onClick={() => void (queueState.paused ? resumeQueue() : pauseQueue())}
                className="text-xs px-2.5 py-1 rounded-md bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-text-dark-primary dark:text-[#F3F6FC] hover:border-accent-primary/50 transition-colors"
              >
                {queueState.paused ? 'Resume Queue' : 'Pause Queue'}
              </button>
            )}
            <button
              onClick={() => setActiveSection('library')}
              className="text-xs text-accent-primary hover:underline flex items-center space-x-1"
            >
              <span>View Library</span>
              <ExternalLink size={12} />
            </button>
          </div>
        </div>

        {!hasAnyDownloads ? (
          <div className="py-14 px-4 text-center max-w-md mx-auto space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-accent-primary/10 border border-accent-primary/20 flex items-center justify-center mx-auto text-accent-primary">
              <Sparkles size={24} />
            </div>
            <h3 className="text-base font-semibold text-text-dark-primary dark:text-[#F3F6FC]">
              Ready for your first download
            </h3>
            <p className="text-xs text-text-dark-muted leading-relaxed">
              Paste any HTTP/HTTPS URL, direct file link, or authorized media stream to download with multi-connection acceleration.
            </p>
            <div className="pt-2 flex justify-center space-x-3">
              <button
                onClick={() => setActiveSection('new-download')}
                className="px-4 py-2 rounded-lg bg-accent-primary text-[#0B1326] font-semibold text-xs shadow-md shadow-accent-primary/20 hover:bg-accent-primary-hover transition-colors"
              >
                Add Download
              </button>
              <button
                onClick={() => setActiveSection('supported-sites')}
                className="px-4 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-text-dark-primary dark:text-[#F3F6FC] font-medium text-xs hover:bg-background-dark-hover transition-colors"
              >
                Explore Supported Sites
              </button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-background-dark-border dark:divide-[#1F2E4A]">
            {downloads.slice(0, 30).map(renderTaskRow)}
          </div>
        )}
      </div>
    </div>
  );
};
