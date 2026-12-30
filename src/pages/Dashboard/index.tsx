import React, { useMemo, useState } from 'react';
import {
  DownloadCloud,
  CheckCircle2,
  AlertCircle,
  Pause,
  Play,
  PlusCircle,
  ExternalLink,
  Sparkles,
  Gauge,
  FolderOpen,
  CalendarClock,
} from 'lucide-react';
import { useAppStatusStore } from '../../store/useAppStatusStore';
import { useDownloadsStore } from '../../store/useDownloadsStore';
import { useBandwidthStore } from '../../store/useBandwidthStore';
import { useSchedulerStore } from '../../store/useSchedulerStore';
import { useNavStore } from '../../store/useNavStore';
import { useToastStore } from '../../store/useToastStore';
import { formatBytes, formatSpeed } from '../../utils/format';
import { getSafeDownloadTimestamp } from '../../utils/library';
import { buildStorageSplit, buildCompletedWeek } from '../../utils/dashboard';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { LoadingState } from '../../components/ui/LoadingState';
import { DownloadItemCard } from '../../components/ui/DownloadItemCard';

type ActivityFilter = 'all' | 'active' | 'completed' | 'attention';

const BAR_COLORS = [
  'bg-pastel-rose dark:bg-pastel-on-rose/75',
  'bg-pastel-lavender dark:bg-pastel-on-lavender/75',
  'bg-pastel-lime dark:bg-pastel-on-lime',
  'bg-pastel-aqua dark:bg-pastel-on-aqua/85',
  'bg-pastel-rose dark:bg-pastel-on-rose/75',
  'bg-pastel-aqua dark:bg-pastel-on-aqua/85',
  'bg-brand-teal dark:bg-pastel-aqua',
];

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
    storageInfo,
    speedHistory,
  } = useAppStatusStore();

  const {
    downloads,
    activeDownloads,
    queuedDownloads,
    failedDownloads,
    queueState,
    initialized,
    isLoading,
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

  const { profiles, activeProfileId } = useBandwidthStore();
  const schedules = useSchedulerStore((s) => s.schedules);
  const { setActiveSection } = useNavStore();
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');
  const [historyView, setHistoryView] = useState<'week' | 'live'>('week');
  const addToast = useToastStore((s) => s.addToast);
  const runAction = async (action: Promise<unknown>) => {
    try { await action; } catch (error) {
      addToast({ variant: 'error', title: 'Download action failed', message: (error as Error).message || 'Please try again.' });
    }
  };

  const hasAnyDownloads =
    downloads.length > 0 ||
    activeDownloadsCount > 0 ||
    completedDownloadsCount > 0 ||
    queuedDownloadsCount > 0 ||
    failedDownloadsCount > 0;

  const activeProfile =
    profiles.find((p) => p.id === activeProfileId) ?? profiles[0] ?? null;

  const activeStreamsCount = useMemo(
    () => activeDownloads.reduce((sum, item) => sum + (item.maxConnections || 0), 0),
    [activeDownloads]
  );

  const latestFailedMessage = useMemo(() => {
    const failed = failedDownloads[0] ?? downloads.find((d) => d.status === 'failed');
    return failed?.errorMessage || null;
  }, [failedDownloads, downloads]);

  const nextSchedule = useMemo(() => {
    return (
      schedules
        .filter((s) => s.status === 'scheduled')
        .sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))[0] ?? null
    );
  }, [schedules]);

  const filteredActivity = useMemo(() => {
    const sorted = [...downloads].sort((a, b) => getSafeDownloadTimestamp(b) - getSafeDownloadTimestamp(a));
    switch (activityFilter) {
      case 'active': return sorted.filter((d) => ['active', 'waiting', 'queued'].includes(d.status));
      case 'completed': return sorted.filter((d) => d.status === 'completed');
      case 'attention': return sorted.filter((d) => ['failed', 'paused'].includes(d.status));
      default: return sorted;
    }
  }, [downloads, activityFilter]);

  const peakSpeed = useMemo(() => {
    const fromHistory = speedHistory.reduce((max, s) => Math.max(max, s.dl), 0);
    return Math.max(fromHistory, currentDownloadSpeedBytes);
  }, [speedHistory, currentDownloadSpeedBytes]);

  // Real 4-bar vertical indicator heights derived from recent live speed samples
  const liveEqualizerBars = useMemo(() => {
    const recent = speedHistory.slice(-4);
    const maxSample = Math.max(1024, ...recent.map((s) => s.dl), currentDownloadSpeedBytes);
    const values = [
      recent[0]?.dl ?? 0,
      recent[1]?.dl ?? 0,
      recent[2]?.dl ?? 0,
      recent[3]?.dl ?? currentDownloadSpeedBytes,
    ];
    return values.map((val) => {
      if (val <= 0) return 18;
      return Math.max(22, Math.min(100, Math.round((val / maxSample) * 100)));
    });
  }, [speedHistory, currentDownloadSpeedBytes]);

  const storageSplit = useMemo(() => buildStorageSplit(downloads), [downloads]);
  const weeklyBars = useMemo(() => buildCompletedWeek(downloads), [downloads]);
  const livePoints = useMemo(() => {
    const peak = Math.max(1, ...speedHistory.map((sample) => sample.dl));
    const start = speedHistory[0]?.timestamp ?? 0;
    const duration = Math.max(1, (speedHistory.at(-1)?.timestamp ?? start) - start);
    return speedHistory.map((sample) =>
      `${(sample.timestamp - start) / duration * 600},${120 - sample.dl / peak * 110}`
    ).join(' ');
  }, [speedHistory]);

  const handleMoveQueuedItem = (downloadId: string, direction: -1 | 1) => {
    const orderedIds = queuedDownloads.map((item) => item.id);
    const index = orderedIds.indexOf(downloadId);
    const targetIndex = index + direction;
    if (index < 0 || targetIndex < 0 || targetIndex >= orderedIds.length) return;
    const nextOrder = [...orderedIds];
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(targetIndex, 0, moved);
    void runAction(reorderQueue(nextOrder));
  };

  const activeAndQueuedCount = downloads.filter(
    (d) => d.status === 'active' || d.status === 'waiting' || d.status === 'queued'
  ).length;
  const attentionCount = downloads.filter(
    (d) => d.status === 'failed' || d.status === 'paused'
  ).length;

  return (
    <div className="p-6 lg:px-8 lg:py-6 space-y-6 max-w-7xl mx-auto">
      {/* Greeting & Primary Action */}
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-[26px] leading-[34px] font-bold tracking-[-0.3px] text-content-primary">
            DownloadHub Overview
          </h1>
          <p className="text-sm text-content-muted">
            Live transfer speeds, storage health, and recent activity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {hasAnyDownloads && (
            <>
              <Button
                variant="secondary"
                size="md"
                onClick={() => void runAction(pauseAll())}
                title="Pause All Active Downloads"
              >
                <Pause size={16} />
                <span>Pause All</span>
              </Button>
              <Button
                variant="secondary"
                size="md"
                onClick={() => void runAction(resumeAll())}
                title="Resume All Paused Downloads"
              >
                <Play size={16} />
                <span>Resume All</span>
              </Button>
            </>
          )}
          <Button
            variant="primary"
            size="md"
            onClick={() => setActiveSection('new-download')}
          >
            <PlusCircle size={17} />
            <span>New Download</span>
          </Button>
        </div>
      </section>

      {/* 4 Signature Pastel KPI Cards */}
      <section
        aria-label="Download metrics"
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch"
      >
        {/* Card 1: Pastel Lime — Live Speed */}
        <article className="p-5 rounded-[18px] bg-pastel-lime text-pastel-on-lime flex flex-col justify-between gap-4 shadow-card">
          <div className="flex items-center justify-between">
            <span className="w-9 h-9 rounded-full bg-white/75 dark:bg-surface-card/75 flex items-center justify-center">
              <Gauge size={18} />
            </span>
            <span className="text-xs font-semibold opacity-80">Live</span>
          </div>
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] opacity-80">Live Speed</p>
              <p className="font-mono text-[24px] leading-[30px] font-bold tracking-[-0.4px] tabular-nums truncate">
                {formatSpeed(currentDownloadSpeedBytes)}
              </p>
              <p className="text-xs font-semibold opacity-80 mt-0.5 truncate">
                Streams: {activeStreamsCount} • ↑ {formatSpeed(currentUploadSpeedBytes)}
              </p>
            </div>
            <div className="flex items-end gap-1 h-10 shrink-0" aria-hidden="true">
              {liveEqualizerBars.map((pct, i) => (
                <span
                  key={i}
                  className="w-1.5 rounded-full bg-pastel-on-lime transition-all duration-300"
                  style={{ height: `${pct}%`, opacity: i === 3 ? 1 : 0.35 + i * 0.15 }}
                />
              ))}
            </div>
          </div>
        </article>

        {/* Card 2: Pastel Aqua — Active Tasks */}
        <article className="p-5 rounded-[18px] bg-pastel-aqua text-pastel-on-aqua flex flex-col justify-between gap-4 shadow-card">
          <div className="flex items-center justify-between">
            <span className="w-9 h-9 rounded-full bg-white/75 dark:bg-surface-card/75 flex items-center justify-center">
              <DownloadCloud size={18} />
            </span>
            <span className="text-xs font-semibold opacity-80">Queue</span>
          </div>
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] opacity-80">Active Tasks</p>
              <p className="font-mono text-[24px] leading-[30px] font-bold tracking-[-0.4px] tabular-nums">
                {activeDownloadsCount} Running
              </p>
              <p className="text-xs font-semibold opacity-80 mt-0.5">
                {queuedDownloadsCount} queued • {activeDownloadsCount} / {maxConcurrentDownloads} slots
              </p>
            </div>
            <div className="flex items-end gap-1 h-10 shrink-0" aria-hidden="true">
              <span className="w-1.5 h-4 rounded-full bg-pastel-on-aqua/30" />
              <span className="w-1.5 h-8 rounded-full bg-pastel-on-aqua" />
              <span className="w-1.5 h-6 rounded-full bg-pastel-on-aqua/55" />
              <span className="w-1.5 h-3.5 rounded-full bg-pastel-on-aqua/25" />
            </div>
          </div>
        </article>

        {/* Card 3: Pastel Rose — Failed Tasks */}
        <article className="p-5 rounded-[18px] bg-pastel-rose text-pastel-on-rose flex flex-col justify-between gap-4 shadow-card">
          <div className="flex items-center justify-between">
            <span className="w-9 h-9 rounded-full bg-white/75 dark:bg-surface-card/75 flex items-center justify-center">
              <AlertCircle size={18} />
            </span>
            <span className="text-xs font-semibold opacity-80">Retry</span>
          </div>
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] opacity-80">Failed Tasks</p>
              <p className="font-mono text-[24px] leading-[30px] font-bold tracking-[-0.4px] tabular-nums">
                {failedDownloadsCount} {failedDownloadsCount === 1 ? 'Task' : 'Tasks'}
              </p>
              <p className="text-xs font-semibold opacity-80 mt-0.5 truncate">
                {latestFailedMessage ? latestFailedMessage : 'All transfers healthy'}
              </p>
            </div>
            <div className="flex items-end gap-1 h-10 shrink-0" aria-hidden="true">
              <span className="w-1.5 h-7 rounded-full bg-pastel-on-rose/35" />
              <span className="w-1.5 h-5 rounded-full bg-pastel-on-rose/25" />
              <span className="w-1.5 h-9 rounded-full bg-pastel-on-rose" />
              <span className="w-1.5 h-3 rounded-full bg-pastel-on-rose/20" />
            </div>
          </div>
        </article>

        {/* Card 4: Pastel Lavender — Completed */}
        <article className="p-5 rounded-[18px] bg-pastel-lavender text-pastel-on-lavender flex flex-col justify-between gap-4 shadow-card">
          <div className="flex items-center justify-between">
            <span className="w-9 h-9 rounded-full bg-white/75 dark:bg-surface-card/75 flex items-center justify-center">
              <CheckCircle2 size={18} />
            </span>
            <span className="text-xs font-semibold opacity-80">Library</span>
          </div>
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[13px] opacity-80">Completed</p>
              <p className="font-mono text-[24px] leading-[30px] font-bold tracking-[-0.4px] tabular-nums">
                {completedDownloadsCount} {completedDownloadsCount === 1 ? 'File' : 'Files'}
              </p>
              <p className="text-xs font-semibold opacity-80 mt-0.5">
                {formatBytes(totalDownloadedBytes)} saved
              </p>
            </div>
            <div className="flex items-end gap-1 h-10 shrink-0" aria-hidden="true">
              <span className="w-1.5 h-5 rounded-full bg-pastel-on-lavender/35" />
              <span className="w-1.5 h-7 rounded-full bg-pastel-on-lavender/60" />
              <span className="w-1.5 h-4 rounded-full bg-pastel-on-lavender/30" />
              <span className="w-1.5 h-10 rounded-full bg-pastel-on-lavender" />
            </div>
          </div>
        </article>
      </section>

      {/* Middle Analytics Row: Storage Split Donut + Bandwidth Overview Pill Bars */}
      <section
        aria-label="Storage and bandwidth overview"
        className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
      >
        {/* Left: Storage Split Donut Card (4 cols) */}
        <Card className="lg:col-span-4 p-6 flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold tracking-[-0.15px] text-content-primary">
              Storage Split
            </h2>
            <span className="font-mono text-[13px] font-medium text-content-muted">
              {formatBytes(storageInfo.totalSpaceBytes)}
            </span>
          </div>

          <div className="relative flex items-center justify-center py-1">
            <svg
              viewBox="0 0 120 120"
              className="w-40 h-40 -rotate-90"
              aria-label="Storage breakdown donut chart"
            >
              <circle
                cx="60"
                cy="60"
                r="46"
                fill="none"
                stroke="currentColor"
                strokeWidth="14"
                className="text-surface-hover"
              />
              {storageSplit.arcs.map((arc) => (
                <circle
                  key={arc.label}
                  cx="60"
                  cy="60"
                  r="46"
                  fill="none"
                  stroke="currentColor"
                  className={arc.colorClass}
                  strokeWidth="14"
                  strokeDasharray={arc.dashArray}
                  strokeDashoffset={arc.dashOffset}
                  strokeLinecap="butt"
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-xs text-content-muted">Received</span>
              <span className="font-mono text-lg font-bold text-content-primary tabular-nums">
                {formatBytes(storageSplit.total)}
              </span>
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs text-content-muted text-center">Received bytes in download records</p>
            <p className="text-xs text-content-muted text-center">Disk free: {formatBytes(storageInfo.freeSpaceBytes)}</p>
            <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-content-muted">
              {storageSplit.legend.map((item) => (
                <span key={item.label} className="inline-flex items-center gap-1.5">
                  <span className={`w-2.5 h-2.5 rounded-full ${item.dotClass}`} />
                  <span>{item.label} · {formatBytes(item.bytes)}</span>
                </span>
              ))}
            </div>
            <div
              className="flex items-center justify-center gap-1.5 text-[11px] text-content-muted font-mono truncate"
              title={storageInfo.downloadDir}
            >
              <FolderOpen size={12} className="shrink-0" />
              <span className="truncate">{storageInfo.downloadDir}</span>
            </div>
          </div>
        </Card>

        {/* Right: Total Bandwidth Overview Pill Bars (8 cols) */}
        <Card className="lg:col-span-8 p-6 flex flex-col justify-between gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-[-0.15px] text-content-primary">
                Total Bandwidth Overview
              </h2>
              <p className="text-[13px] text-content-muted">
                Completed file volume • Profile:{' '}
                <span className="font-semibold text-content-primary">
                  {activeProfile?.name || 'Unlimited'}
                </span>
              </p>
            </div>
            <div className="flex items-center gap-2">
              {nextSchedule && (
                <button
                  type="button"
                  onClick={() => setActiveSection('scheduler')}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-secondary border border-surface-border text-[11px] font-medium text-content-primary hover:bg-surface-hover transition-colors"
                >
                  <CalendarClock size={12} />
                  <span className="truncate max-w-[140px]">Next: {nextSchedule.name}</span>
                </button>
              )}
              <span className="px-3.5 py-1.5 rounded-full bg-accent-primary text-accent-primary-contrast font-mono text-xs font-semibold tabular-nums">
                Peak: {formatSpeed(peakSpeed)}
              </span>
            </div>
          </div>

          <div className="flex gap-2" aria-label="Bandwidth history period">
            <Button size="xs" variant={historyView === 'week' ? 'primary' : 'ghost'} aria-pressed={historyView === 'week'} onClick={() => setHistoryView('week')}>7 days</Button>
            <Button size="xs" variant={historyView === 'live' ? 'primary' : 'ghost'} aria-pressed={historyView === 'live'} onClick={() => setHistoryView('live')}>Live session</Button>
          </div>
          {historyView === 'live' ? (
            <div className="h-44 flex flex-col justify-end gap-3">
              {speedHistory.length < 2 ? (
                <p className="text-sm text-content-muted text-center my-auto">Collecting live bandwidth samples...</p>
              ) : (
                <svg viewBox="0 0 600 130" preserveAspectRatio="none" className="w-full h-32 text-accent-primary" role="img" aria-label="Live session download speed history">
                  <line x1="0" y1="120" x2="600" y2="120" stroke="currentColor" opacity="0.15" />
                  <polyline points={livePoints} fill="none" stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
                </svg>
              )}
              <div className="flex justify-between text-xs text-content-muted"><span>Recent session samples</span><span>↓ {formatSpeed(currentDownloadSpeedBytes)}</span></div>
            </div>
          ) : <div
            className="grid grid-cols-7 gap-3 items-end h-44 pt-3"
            aria-label="7-day downloaded volume chart"
            title="Received bytes in completed files, grouped by completion date. Not daily network traffic."
          >
            {weeklyBars.map((day, idx) => (
              <div
                key={`${day.label}-${idx}`}
                className="flex flex-col items-center gap-2 h-full justify-end"
                title={`${day.label}: ${formatBytes(day.bytes)}`}
              >
                <div className="w-full max-w-[38px] h-full rounded-full bg-surface-secondary flex items-end p-1">
                  <div
                    className={`w-full rounded-full transition-all duration-300 ${BAR_COLORS[idx]}`}
                    style={{ height: `${day.heightPercent}%` }}
                  />
                </div>
                <span
                  className={`text-xs ${
                    day.isToday
                      ? 'font-semibold text-content-primary'
                      : 'font-medium text-content-muted'
                  }`}
                >
                  {day.label}
                </span>
              </div>
            ))}
          </div>}
        </Card>
      </section>

      {/* Recent Download Tasks */}
      <Card className="p-6 flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold tracking-[-0.15px] text-content-primary">
            Recent Download Tasks
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            {hasAnyDownloads && (
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: `All (${downloads.length})` },
                    { id: 'active', label: `Active (${activeAndQueuedCount})` },
                    { id: 'completed', label: `Done (${completedDownloadsCount})` },
                    { id: 'attention', label: `Attention (${attentionCount})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActivityFilter(tab.id)}
                    className={`px-3.5 py-1 rounded-full text-xs font-semibold transition-colors ${
                      activityFilter === tab.id
                        ? 'bg-accent-primary text-accent-primary-contrast'
                        : 'bg-surface-secondary text-content-muted hover:text-content-primary hover:bg-surface-hover'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            )}

            {queuedDownloadsCount > 0 && (
              <Button
                variant="secondary"
                size="xs"
                onClick={() => void runAction(queueState.paused ? resumeQueue() : pauseQueue())}
              >
                {queueState.paused ? 'Resume Queue' : 'Pause Queue'}
              </Button>
            )}

            <button
              type="button"
              onClick={() => setActiveSection('library')}
              className="text-xs text-brand-teal dark:text-accent-primary hover:underline flex items-center space-x-1 font-semibold ml-1"
            >
              <span>View Library</span>
              <ExternalLink size={12} />
            </button>
          </div>
        </div>

        {!initialized && isLoading && downloads.length === 0 ? (
          <LoadingState label="Synchronizing with aria2 engine and SQLite database..." />
        ) : !hasAnyDownloads ? (
          <EmptyState
            icon={<Sparkles size={24} />}
            title="Ready for your first download"
            description="Paste any HTTP/HTTPS URL, direct file link, or authorized media stream to download with multi-connection acceleration."
            actions={
              <>
                <Button variant="primary" size="md" onClick={() => setActiveSection('new-download')}>
                  Add Download
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => setActiveSection('supported-sites')}
                >
                  Explore Supported Sites
                </Button>
              </>
            }
          />
        ) : filteredActivity.length === 0 ? (
          <EmptyState
            icon={<DownloadCloud size={22} />}
            title="No downloads in this filter"
            description="Switch filter pills or view the full Library to manage all records."
            actions={
              <Button variant="secondary" size="sm" onClick={() => setActivityFilter('all')}>
                Show All Tasks
              </Button>
            }
          />
        ) : (
          <div className="flex flex-col divide-y divide-surface-border">
            {filteredActivity.slice(0, 30).map((item) => {
              const queueIdx =
                item.status === 'queued'
                  ? queuedDownloads.findIndex((q) => q.id === item.id)
                  : -1;
              return (
                <DownloadItemCard
                  key={item.id}
                  item={item}
                  variant="row"
                  showProgress
                  showUrl
                  queueIndex={queueIdx}
                  queueTotal={queuedDownloads.length}
                  onMoveQueue={handleMoveQueuedItem}
                  onPause={(id) => void runAction(pauseDownload(id))}
                  onResume={(id) => void runAction(resumeDownload(id))}
                  onCancel={(id) => void runAction(cancelDownload(id))}
                  onRetry={(id) => void runAction(retryDownload(id))}
                  onOpenFile={(id) => void runAction(openFile(id))}
                  onRevealInFolder={(id) => void runAction(revealInFolder(id))}
                  onDelete={(id, delFile) => void runAction(deleteDownload(id, delFile))}
                />
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
};
