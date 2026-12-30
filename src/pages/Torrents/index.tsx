import React, { useEffect, useMemo, useState } from 'react';
import {
  Zap,
  Plus,
  FileCode,
  Link2,
  Play,
  Pause,
  Trash2,
  Users,
  ArrowDown,
  ArrowUp,
  Clock,
  AlertCircle,
  FolderOpen,
  RotateCcw,
  XCircle,
  ChevronDown,
  ChevronUp,
  Sliders,
  CheckCircle2,
} from 'lucide-react';
import { useDownloadsStore } from '../../store/useDownloadsStore';
import { useAppStatusStore } from '../../store/useAppStatusStore';
import { formatBytes, formatDuration, formatSpeed } from '../../utils/format';
import { TorrentConfirmModal } from './TorrentConfirmModal';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge, type BadgeTone } from '../../components/ui/Badge';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { EmptyState } from '../../components/ui/EmptyState';
import type {
  CreateTorrentInput,
  DownloadRecord,
  DownloadStatus,
  TorrentDetails,
  TorrentPreviewMetadata,
} from '../../types';

function getTorrentStatusLabel(item: DownloadRecord): {
  label: string;
  tone: BadgeTone;
  barClass: string;
} {
  if (item.isSeeding && item.status === 'active') {
    return {
      label: 'Seeding',
      tone: 'secondary',
      barClass: 'bg-accent-secondary',
    };
  }
  if (item.sourceType === 'magnet' && item.status === 'active' && item.totalLength === 0) {
    return {
      label: 'Fetching Metadata',
      tone: 'info',
      barClass: 'bg-status-info',
    };
  }
  const map: Record<DownloadStatus, { label: string; tone: BadgeTone; barClass: string }> = {
    active: { label: 'Downloading', tone: 'primary', barClass: 'bg-accent-primary' },
    waiting: { label: 'Waiting', tone: 'info', barClass: 'bg-status-info' },
    queued: { label: 'Queued', tone: 'info', barClass: 'bg-accent-primary/70' },
    paused: { label: 'Paused', tone: 'warning', barClass: 'bg-status-warning' },
    completed: { label: 'Completed', tone: 'secondary', barClass: 'bg-accent-secondary' },
    failed: { label: 'Failed', tone: 'danger', barClass: 'bg-status-danger' },
    removed: { label: 'Removed', tone: 'neutral', barClass: 'bg-content-muted/50' },
  };
  return map[item.status] ?? map.paused;
}

type TorrentFilter = 'all' | 'active' | 'queued' | 'paused' | 'completed' | 'failed';

export const TorrentsPage: React.FC = () => {
  const { storageInfo, maxConcurrentDownloads } = useAppStatusStore();
  const {
    torrentDownloads,
    initialized,
    error: storeError,
    initializeDownloads,
    previewMagnetUri,
    openTorrentFileDialog,
    addTorrentDownload,
    pauseDownload,
    resumeDownload,
    cancelDownload,
    retryDownload,
    deleteDownload,
    revealInFolder,
    getTorrentDetails,
    updateTorrentOptions,
  } = useDownloadsStore();

  const [magnetInput, setMagnetInput] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [previewMeta, setPreviewMeta] = useState<TorrentPreviewMetadata | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<TorrentFilter>('all');

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detailsById, setDetailsById] = useState<Record<string, TorrentDetails>>({});
  const [editingOptionsId, setEditingOptionsId] = useState<string | null>(null);
  const [optDownloadKbps, setOptDownloadKbps] = useState(0);
  const [optUploadKbps, setOptUploadKbps] = useState(0);
  const [optSeedRatio, setOptSeedRatio] = useState(0);
  const [removeConfirmId, setRemoveConfirmId] = useState<string | null>(null);

  useEffect(() => {
    if (!initialized) {
      void initializeDownloads();
    }
  }, [initialized, initializeDownloads]);

  useEffect(() => {
    if (!expandedId) return;
    let active = true;
    const fetchDetails = async () => {
      try {
        const res = await getTorrentDetails(expandedId);
        if (active) {
          setDetailsById((prev) => ({ ...prev, [expandedId]: res }));
        }
      } catch {
        // Ignore transient details error
      }
    };
    void fetchDetails();
    const item = torrentDownloads.find((t) => t.id === expandedId);
    if (item?.status !== 'active') return () => { active = false; };

    const timer = setInterval(() => {
      void fetchDetails();
    }, 1500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [expandedId, torrentDownloads, getTorrentDetails]);

  const swarmStats = useMemo(() => {
    let active = 0;
    let peers = 0;
    let downSpeed = 0;
    let upSpeed = 0;
    for (const t of torrentDownloads) {
      if (t.status === 'active' || t.status === 'waiting') active += 1;
      peers += t.peersCount ?? 0;
      downSpeed += t.downloadSpeed ?? t.speedBytesPerSec ?? 0;
      upSpeed += t.uploadSpeed ?? 0;
    }
    return { active, peers, downSpeed, upSpeed };
  }, [torrentDownloads]);

  const filteredTorrents = useMemo(() => {
    if (statusFilter === 'all') return torrentDownloads;
    return torrentDownloads.filter((t) => {
      if (statusFilter === 'active') return t.status === 'active' || t.status === 'waiting';
      return t.status === statusFilter;
    });
  }, [torrentDownloads, statusFilter]);

  const handlePreviewMagnet = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setInputError(null);
    setSubmitError(null);
    const trimmed = magnetInput.trim();
    if (!trimmed) {
      setInputError('Please enter a valid magnet:? URI.');
      return;
    }
    try {
      const meta = await previewMagnetUri(trimmed);
      setPreviewMeta(meta);
    } catch (err) {
      setInputError((err as Error).message || 'Invalid magnet URI.');
    }
  };

  const handleOpenTorrentFile = async () => {
    setInputError(null);
    setSubmitError(null);
    try {
      const meta = await openTorrentFileDialog();
      if (meta) {
        setPreviewMeta(meta);
      }
    } catch (err) {
      setInputError((err as Error).message || 'Failed to read .torrent file.');
    }
  };

  const handleConfirmAdd = async (input: CreateTorrentInput) => {
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const created = await addTorrentDownload(input);
      setPreviewMeta(null);
      setMagnetInput('');
      setNotice(
        created?.status === 'queued'
          ? `Torrent "${created.fileName}" added to download queue.`
          : `Torrent "${created?.fileName || 'task'}" started via aria2.`
      );
      setTimeout(() => setNotice(null), 3000);
    } catch (err) {
      setSubmitError((err as Error).message || 'Failed to add torrent download.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const openOptionsEditor = (item: DownloadRecord) => {
    if (editingOptionsId === item.id) {
      setEditingOptionsId(null);
      return;
    }
    setEditingOptionsId(item.id);
    setOptDownloadKbps(item.maxSpeedLimitKbps ?? 0);
    setOptUploadKbps(item.maxUploadLimitKbps ?? 0);
    setOptSeedRatio(item.seedRatio ?? 0);
  };

  const handleSaveTorrentOptions = async (id: string) => {
    try {
      await updateTorrentOptions(id, {
        maxSpeedLimitKbps: optDownloadKbps,
        maxUploadLimitKbps: optUploadKbps,
        seedRatio: optSeedRatio,
      });
      setEditingOptionsId(null);
      setNotice('Updated torrent bandwidth and seeding limits.');
      setTimeout(() => setNotice(null), 2000);
    } catch (err) {
      setInputError((err as Error).message || 'Failed to update torrent options.');
    }
  };

  const iconBtn =
    'p-1.5 rounded-lg bg-surface-secondary border border-surface-border transition-colors dh-focus-ring';

  const runAction = async (action: Promise<unknown>) => {
    try { await action; } catch (error) { setSubmitError((error as Error).message || 'Could not update the torrent.'); }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <PageHeader
        title="Torrent Manager"
        description="BitTorrent distribution manager for open-source ISOs, public media, and legal archives."
        icon={<Zap size={20} />}
        actions={
          <>
            <span className="text-[11px] font-mono text-content-muted px-2.5 py-1.5 rounded-lg bg-surface-card border border-surface-border">
              Queue Limit: {maxConcurrentDownloads}
            </span>
            <Button
              variant="secondary"
              size="md"
              onClick={() => void handleOpenTorrentFile()}
            >
              <FileCode size={14} className="text-accent-primary" />
              <span>Open .torrent File</span>
            </Button>
          </>
        }
      />

      {/* Lawful Content Notice */}
      <div className="p-3.5 rounded-xl bg-accent-primary/10 border border-accent-primary/30 text-content-muted text-xs flex items-start space-x-2.5">
        <Zap size={16} className="text-accent-primary flex-shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <span className="font-semibold text-content-primary">Lawful Distribution Only:</span>{' '}
          DownloadHub supports official Linux ISOs, open access datasets, and public domain torrents
          via the aria2 BitTorrent engine.
        </div>
      </div>

      {/* Add Magnet URI Bar */}
      <Card className="p-4 space-y-3">
        <form onSubmit={(e) => void handlePreviewMagnet(e)} className="space-y-3">
          <label className="text-xs font-semibold text-content-primary flex items-center space-x-1.5">
            <Link2 size={14} className="text-accent-primary" />
            <span>Add Magnet URI</span>
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={magnetInput}
              onChange={(e) => {
                setMagnetInput(e.target.value);
                if (inputError) setInputError(null);
              }}
              placeholder="magnet:?xt=urn:btih:..."
              aria-label="Magnet URI input"
              className="flex-1 px-3.5 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary font-mono"
            />
            <Button type="submit" variant="primary" size="md">
              <Plus size={14} className="stroke-[2.5]" />
              <span>Add Torrent</span>
            </Button>
          </div>
        </form>

        {(inputError || storeError) && (
          <div
            role="alert"
            className="p-2.5 rounded-lg bg-status-danger/12 border border-status-danger/35 text-status-danger text-xs flex items-center space-x-2"
          >
            <AlertCircle size={14} className="flex-shrink-0" />
            <span>{inputError || storeError}</span>
          </div>
        )}

        {notice && (
          <div className="p-2.5 rounded-lg bg-accent-secondary/12 border border-accent-secondary/35 text-accent-secondary text-xs flex items-center space-x-2">
            <CheckCircle2 size={14} className="flex-shrink-0" />
            <span>{notice}</span>
          </div>
        )}
      </Card>

      {/* Real Swarm Telemetry & Filter Bar */}
      {torrentDownloads.length > 0 && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-[18px] bg-pastel-aqua text-pastel-on-aqua flex items-center justify-between shadow-card">
              <div>
                <div className="text-xs opacity-80">Active Swarms</div>
                <div className="text-lg font-bold font-mono-numbers mt-0.5">
                  Active: {swarmStats.active}
                </div>
              </div>
              <div className="w-9 h-9 rounded-full bg-white/75 dark:bg-surface-card/75 flex items-center justify-center">
                <Zap size={16} />
              </div>
            </div>
            <div className="p-4 rounded-[18px] bg-pastel-lavender text-pastel-on-lavender flex items-center justify-between shadow-card">
              <div>
                <div className="text-xs opacity-80">Connected Peers</div>
                <div className="text-lg font-bold font-mono-numbers mt-0.5">
                  Peers: {swarmStats.peers}
                </div>
              </div>
              <div className="w-9 h-9 rounded-full bg-white/75 dark:bg-surface-card/75 flex items-center justify-center">
                <Users size={16} />
              </div>
            </div>
            <div className="p-4 rounded-[18px] bg-pastel-lime text-pastel-on-lime flex items-center justify-between shadow-card">
              <div>
                <div className="text-xs opacity-80">Swarm Download</div>
                <div className="text-lg font-bold font-mono-numbers mt-0.5">
                  ↓ {formatSpeed(swarmStats.downSpeed)}
                </div>
              </div>
              <div className="w-9 h-9 rounded-full bg-white/75 dark:bg-surface-card/75 flex items-center justify-center">
                <ArrowDown size={16} />
              </div>
            </div>
            <div className="p-4 rounded-[18px] bg-surface-card border border-surface-border flex items-center justify-between shadow-card">
              <div>
                <div className="text-xs text-content-muted">Swarm Upload</div>
                <div className="text-lg font-bold font-mono-numbers text-accent-secondary mt-0.5">
                  ↑ {formatSpeed(swarmStats.upSpeed)}
                </div>
              </div>
              <div className="w-9 h-9 rounded-full bg-surface-secondary flex items-center justify-center text-accent-secondary">
                <ArrowUp size={16} />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `All (${torrentDownloads.length})` },
                { id: 'active', label: 'Active' },
                { id: 'queued', label: 'Queued' },
                { id: 'paused', label: 'Paused' },
                { id: 'completed', label: 'Completed' },
                { id: 'failed', label: 'Failed' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                  statusFilter === tab.id
                    ? 'bg-accent-primary text-accent-primary-contrast'
                    : 'bg-surface-card border border-surface-border text-content-muted hover:text-content-primary hover:bg-surface-hover'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Torrent List */}
      {torrentDownloads.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Zap size={22} />}
            title="No Active Torrents"
            description="Paste a magnet link above or open a .torrent file to download with BitTorrent peer acceleration."
          />
        </Card>
      ) : filteredTorrents.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Zap size={22} />}
            title="No torrents match this status"
            description="Switch filters to inspect all queued, active, or completed torrents."
            actions={
              <Button variant="secondary" size="sm" onClick={() => setStatusFilter('all')}>
                Show All Torrents
              </Button>
            }
          />
        </Card>
      ) : (
        <Card className="divide-y divide-surface-border overflow-hidden">
          {filteredTorrents.map((item) => {
            const statusMeta = getTorrentStatusLabel(item);
            const progress =
              item.totalSizeBytes > 0
                ? Math.min(100, Math.max(0, item.progressPercent))
                : item.status === 'completed'
                ? 100
                : 0;
            const isExpanded = expandedId === item.id;
            const details = detailsById[item.id];
            const cleanTitle = (item.fileName || item.name).replace(/^\[METADATA\]/, '');

            return (
              <div key={item.id} className="p-5 space-y-3 hover:bg-surface-hover/25 transition-colors">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-content-primary truncate">
                        {cleanTitle}
                      </span>
                      <Badge tone={statusMeta.tone}>{statusMeta.label}</Badge>
                      <Badge tone="neutral" className="uppercase rounded-md">
                        {item.sourceType === 'magnet' ? 'Magnet' : '.torrent'}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-content-muted">
                      {item.infoHash && <span>Hash: {item.infoHash.slice(0, 12)}…</span>}
                      <span className="inline-flex items-center space-x-1">
                        <Users size={11} />
                        <span>
                          Peers: {item.peersCount ?? 0}
                          {(item.seedersCount ?? 0) > 0 ? ` (${item.seedersCount} seeders)` : ''}
                        </span>
                      </span>
                      <span className="inline-flex items-center space-x-1 text-accent-primary">
                        <ArrowDown size={11} />
                        <span>{formatSpeed(item.downloadSpeed ?? item.speedBytesPerSec)}</span>
                      </span>
                      <span className="inline-flex items-center space-x-1 text-accent-secondary">
                        <ArrowUp size={11} />
                        <span>{formatSpeed(item.uploadSpeed ?? 0)}</span>
                      </span>
                      {item.status === 'active' && !item.isSeeding && (
                        <span className="inline-flex items-center space-x-1">
                          <Clock size={11} />
                          <span>ETA: {formatDuration(item.etaSeconds)}</span>
                        </span>
                      )}
                    </div>

                    {item.status === 'failed' && item.errorMessage && (
                      <p className="text-[11px] text-status-danger">{item.errorMessage}</p>
                    )}
                  </div>

                  {/* Row Actions */}
                  <div className="flex items-center space-x-1.5 flex-shrink-0">
                    {removeConfirmId === item.id ? (
                      <div className="flex items-center space-x-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            void deleteDownload(item.id, false);
                            setRemoveConfirmId(null);
                          }}
                          className="px-2 py-1 rounded bg-status-danger/15 text-status-danger border border-status-danger/35 text-[10px] font-semibold"
                        >
                          Remove Entry
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void deleteDownload(item.id, true);
                            setRemoveConfirmId(null);
                          }}
                          className="px-2 py-1 rounded bg-red-500 text-white text-[10px] font-semibold"
                        >
                          Delete Data
                        </button>
                        <button
                          type="button"
                          onClick={() => setRemoveConfirmId(null)}
                          className="px-2 py-1 rounded bg-surface-secondary border border-surface-border text-content-muted text-[10px]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        {(item.status === 'active' || item.status === 'waiting') && (
                          <>
                            <button
                              type="button"
                              onClick={() => void runAction(pauseDownload(item.id))}
                              className={`${iconBtn} text-status-warning hover:bg-status-warning/15`}
                              title="Pause Torrent"
                            >
                              <Pause size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => void runAction(cancelDownload(item.id))}
                              className={`${iconBtn} text-status-danger hover:bg-status-danger/15`}
                              title="Cancel Torrent"
                            >
                              <XCircle size={14} />
                            </button>
                          </>
                        )}

                        {(item.status === 'paused' || item.status === 'queued') && (
                          <>
                            <button
                              type="button"
                              onClick={() => void runAction(resumeDownload(item.id))}
                              className={`${iconBtn} text-accent-secondary hover:bg-accent-secondary/15`}
                              title={item.status === 'queued' ? 'Start Now' : 'Resume Torrent'}
                            >
                              <Play size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => void runAction(cancelDownload(item.id))}
                              className={`${iconBtn} text-status-danger hover:bg-status-danger/15`}
                              title="Cancel Torrent"
                            >
                              <XCircle size={14} />
                            </button>
                          </>
                        )}

                        {(item.status === 'failed' || item.status === 'removed') && (
                          <button
                            type="button"
                            onClick={() => void runAction(retryDownload(item.id))}
                            className={`${iconBtn} text-accent-primary hover:bg-accent-primary/15`}
                            title="Retry Torrent"
                          >
                            <RotateCcw size={14} />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => openOptionsEditor(item)}
                          className={`${iconBtn} text-content-muted hover:text-accent-primary`}
                          title="Torrent Settings"
                        >
                          <Sliders size={14} />
                        </button>

                        <button
                          type="button"
                          onClick={() => void runAction(revealInFolder(item.id))}
                          className={`${iconBtn} text-accent-primary hover:bg-accent-primary/15`}
                          title="Reveal in Folder"
                        >
                          <FolderOpen size={14} />
                        </button>

                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : item.id)}
                          className={`${iconBtn} text-content-muted hover:text-content-primary`}
                          title="Toggle Files & Peers"
                          aria-label={`Inspect ${item.fileName || item.name}`}
                        >
                          {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </button>

                        {item.status !== 'active' && (
                          <button
                            type="button"
                            onClick={() => setRemoveConfirmId(item.id)}
                            className={`${iconBtn} text-content-muted hover:text-status-danger hover:bg-status-danger/15`}
                            title="Remove Torrent"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1">
                  <ProgressBar
                    value={progress}
                    barClassName={statusMeta.barClass}
                    label={`${cleanTitle} progress`}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-content-muted">
                    <span>
                      {formatBytes(item.completedLength)}
                      {item.totalLength > 0
                        ? ` / ${formatBytes(item.totalLength)}`
                        : item.status === 'active'
                        ? (item.peersCount ?? 0) > 0
                          ? ` / Fetching metadata (${item.peersCount} peers connected)...`
                          : ' / Fetching metadata (discovering peers)...'
                        : ''}
                      {' • '}
                      {item.totalLength > 0 || item.status === 'completed'
                        ? `${progress.toFixed(1)}%`
                        : '--'}
                    </span>
                    <span className="truncate max-w-xs">{item.destination}</span>
                  </div>
                </div>

                {/* Inline Live Options Editor */}
                {editingOptionsId === item.id && (
                  <div className="p-3.5 rounded-xl bg-surface-secondary border border-surface-border grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs items-end">
                    <div className="space-y-1">
                      <label className="text-[11px] text-content-muted">
                        Max Download (KB/s)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={optDownloadKbps}
                        onChange={(e) => setOptDownloadKbps(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-surface-card border border-surface-border font-mono text-content-primary"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-content-muted">Max Upload (KB/s)</label>
                      <input
                        type="number"
                        min={0}
                        value={optUploadKbps}
                        onChange={(e) => setOptUploadKbps(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-surface-card border border-surface-border font-mono text-content-primary"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-content-muted">Seed Ratio</label>
                      <input
                        type="number"
                        min={0}
                        step={0.1}
                        value={optSeedRatio}
                        onChange={(e) => setOptSeedRatio(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-2.5 py-1.5 rounded-lg bg-surface-card border border-surface-border font-mono text-content-primary"
                      />
                    </div>
                    <div className="flex items-center space-x-2">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => void handleSaveTorrentOptions(item.id)}
                      >
                        Apply
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => setEditingOptionsId(null)}
                      >
                        Close
                      </Button>
                    </div>
                  </div>
                )}

                {/* Expandable Files & Peers Inspector */}
                {isExpanded && (
                  <div className="p-3.5 rounded-xl bg-surface-secondary/80 border border-surface-border space-y-3 text-xs">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <h4 className="font-semibold text-content-primary mb-2">
                          Files ({details?.files.length ?? 0})
                        </h4>
                        {!details || details.files.length === 0 ? (
                          <p className="text-[11px] text-content-muted">
                            File metadata is unavailable while task is inactive or awaiting peers.
                          </p>
                        ) : (
                          <div className="max-h-36 overflow-y-auto space-y-2 font-mono text-[11px] pr-1">
                            {details.files.map((f) => {
                              const filePct =
                                f.length > 0
                                  ? Math.min(100, Math.round(((f.completedLength ?? 0) / f.length) * 100))
                                  : 0;
                              return (
                                <div key={f.index} className="space-y-1">
                                  <div className="flex justify-between gap-2">
                                    <span className="truncate text-content-primary">
                                      {f.path || `File #${f.index}`}
                                    </span>
                                    <span className="text-content-muted whitespace-nowrap">
                                      {formatBytes(f.completedLength ?? 0)} / {formatBytes(f.length)}
                                    </span>
                                  </div>
                                  <ProgressBar value={filePct} size="sm" barClassName="bg-accent-primary" />
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div>
                        <h4 className="font-semibold text-content-primary mb-2">
                          Connected Peers ({details?.peers.length ?? 0})
                        </h4>
                        {!details || details.peers.length === 0 ? (
                          <p className="text-[11px] text-content-muted">
                            No active peer connections reported by aria2.
                          </p>
                        ) : (
                          <div className="max-h-36 overflow-y-auto space-y-1.5 font-mono text-[11px] pr-1">
                            {details.peers.map((p, idx) => (
                              <div
                                key={`${p.ip}:${p.port}:${idx}`}
                                className="flex justify-between gap-2 py-1 px-2 rounded bg-surface-card/70 border border-surface-border/60"
                              >
                                <span className="text-content-primary">
                                  {p.ip}:{p.port} {p.seeder ? '(Seed)' : ''}
                                </span>
                                <span className="text-content-muted">
                                  ↓{formatSpeed(p.downloadSpeed)} ↑{formatSpeed(p.uploadSpeed)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </Card>
      )}

      <TorrentConfirmModal
        preview={previewMeta}
        defaultDestination={storageInfo.downloadDir}
        isSubmitting={isSubmitting}
        submitError={submitError}
        onClose={() => {
          setPreviewMeta(null);
          setSubmitError(null);
        }}
        onConfirm={handleConfirmAdd}
      />
    </div>
  );
};
