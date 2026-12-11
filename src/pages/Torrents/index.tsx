import React, { useEffect, useState } from 'react';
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
import type {
  CreateTorrentInput,
  DownloadRecord,
  DownloadStatus,
  TorrentDetails,
  TorrentPreviewMetadata,
} from '../../types';

function getTorrentStatusLabel(item: DownloadRecord): { label: string; className: string } {
  if (item.isSeeding && item.status === 'active') {
    return {
      label: 'Seeding',
      className: 'bg-accent-secondary/15 text-accent-secondary border-accent-secondary/30',
    };
  }
  if (item.sourceType === 'magnet' && item.status === 'active' && item.totalLength === 0) {
    return {
      label: 'Fetching Metadata',
      className: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
    };
  }
  const map: Record<DownloadStatus, { label: string; className: string }> = {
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
  return map[item.status] ?? map.paused;
}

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

  // Refresh expanded torrent's real files & peers while active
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

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-background-dark-border dark:border-[#1F2E4A]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-dark-primary dark:text-[#F3F6FC]">
            Torrent Manager
          </h1>
          <p className="text-xs text-text-dark-muted mt-1">
            BitTorrent distribution manager for open-source ISOs, public media, and legal archives.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[11px] font-mono text-text-dark-muted px-2.5 py-1.5 rounded-lg bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A]">
            Queue Limit: {maxConcurrentDownloads}
          </span>
          <button
            type="button"
            onClick={() => void handleOpenTorrentFile()}
            className="flex items-center space-x-2 px-3.5 py-2 rounded-lg bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] text-text-dark-primary dark:text-[#F3F6FC] font-semibold text-xs hover:border-accent-primary/60 transition-colors"
          >
            <FileCode size={14} className="text-accent-primary" />
            <span>Open .torrent File</span>
          </button>
        </div>
      </div>

      {/* Lawful Content Notice */}
      <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-300 text-xs flex items-start space-x-2.5">
        <Zap size={16} className="text-accent-primary flex-shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <span className="font-semibold text-text-dark-primary dark:text-[#F3F6FC]">
            Lawful Distribution Only:
          </span>{' '}
          DownloadHub supports official Linux ISOs, open access datasets, and public domain torrents via the aria2 BitTorrent engine.
        </div>
      </div>

      {/* Add Magnet URI Bar */}
      <form
        onSubmit={(e) => void handlePreviewMagnet(e)}
        className="p-4 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] space-y-3"
      >
        <label className="text-xs font-semibold text-text-dark-primary dark:text-[#F3F6FC] flex items-center space-x-1.5">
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
            className="flex-1 px-3.5 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none focus:border-accent-primary font-mono"
          />
          <button
            type="submit"
            className="flex items-center justify-center space-x-2 px-4 py-2 rounded-lg bg-accent-primary text-[#0B1326] font-semibold text-xs shadow-md shadow-accent-primary/20 hover:bg-accent-primary-hover transition-colors"
          >
            <Plus size={14} className="stroke-[2.5]" />
            <span>Add Torrent</span>
          </button>
        </div>

        {(inputError || storeError) && (
          <div
            role="alert"
            className="p-2.5 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 text-xs flex items-center space-x-2"
          >
            <AlertCircle size={14} className="flex-shrink-0" />
            <span>{inputError || storeError}</span>
          </div>
        )}

        {notice && (
          <div className="p-2.5 rounded-lg bg-accent-secondary/15 border border-accent-secondary/40 text-accent-secondary text-xs flex items-center space-x-2">
            <CheckCircle2 size={14} className="flex-shrink-0" />
            <span>{notice}</span>
          </div>
        )}
      </form>

      {/* Torrent List */}
      {torrentDownloads.length === 0 ? (
        <div className="rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] p-12 text-center">
          <div className="w-12 h-12 rounded-2xl bg-accent-primary/10 border border-accent-primary/20 flex items-center justify-center mx-auto text-accent-primary mb-3">
            <Zap size={22} />
          </div>
          <h3 className="text-sm font-semibold text-text-dark-primary dark:text-[#F3F6FC]">
            No Active Torrents
          </h3>
          <p className="text-xs text-text-dark-muted max-w-sm mx-auto mt-1 leading-relaxed">
            Paste a magnet link above or open a .torrent file to download with BitTorrent peer acceleration.
          </p>
        </div>
      ) : (
        <div className="rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] divide-y divide-background-dark-border dark:divide-[#1F2E4A] overflow-hidden">
          {torrentDownloads.map((item) => {
            const statusMeta = getTorrentStatusLabel(item);
            const progress =
              item.totalSizeBytes > 0
                ? Math.min(100, Math.max(0, item.progressPercent))
                : item.status === 'completed'
                ? 100
                : 0;
            const isExpanded = expandedId === item.id;
            const details = detailsById[item.id];

            return (
              <div key={item.id} className="p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-text-dark-primary dark:text-[#F3F6FC] truncate">
                        {(item.fileName || item.name).replace(/^\[METADATA\]/, '')}
                      </span>
                      <span
                        className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${statusMeta.className}`}
                      >
                        {statusMeta.label}
                      </span>
                      <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-background-dark-secondary dark:bg-[#111C32] text-text-dark-muted border border-background-dark-border dark:border-[#1F2E4A]">
                        {item.sourceType === 'magnet' ? 'Magnet' : '.torrent'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-text-dark-muted">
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
                      <p className="text-[11px] text-red-400">{item.errorMessage}</p>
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
                          className="px-2 py-1 rounded bg-red-500/20 text-red-400 border border-red-500/30 text-[10px] font-semibold"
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
                          className="px-2 py-1 rounded bg-background-dark-secondary text-text-dark-muted text-[10px]"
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
                              onClick={() => void pauseDownload(item.id)}
                              className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-amber-400 hover:bg-amber-500/15"
                              title="Pause Torrent"
                            >
                              <Pause size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => void cancelDownload(item.id)}
                              className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-red-400 hover:bg-red-500/15"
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
                              onClick={() => void resumeDownload(item.id)}
                              className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-accent-secondary hover:bg-accent-secondary/15"
                              title={item.status === 'queued' ? 'Start Now' : 'Resume Torrent'}
                            >
                              <Play size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => void cancelDownload(item.id)}
                              className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-red-400 hover:bg-red-500/15"
                              title="Cancel Torrent"
                            >
                              <XCircle size={14} />
                            </button>
                          </>
                        )}

                        {(item.status === 'failed' || item.status === 'removed') && (
                          <button
                            type="button"
                            onClick={() => void retryDownload(item.id)}
                            className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-accent-primary hover:bg-accent-primary/15"
                            title="Retry Torrent"
                          >
                            <RotateCcw size={14} />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => openOptionsEditor(item)}
                          className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-text-dark-muted hover:text-accent-primary"
                          title="Torrent Settings"
                        >
                          <Sliders size={14} />
                        </button>

                        <button
                          type="button"
                          onClick={() => void revealInFolder(item.id)}
                          className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-accent-primary hover:bg-accent-primary/15"
                          title="Reveal in Folder"
                        >
                          <FolderOpen size={14} />
                        </button>

                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : item.id)}
                          className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-text-dark-muted hover:text-text-dark-primary"
                          title="Toggle Files & Peers"
                          aria-label={`Inspect ${item.fileName || item.name}`}
                        >
                          {isExpanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        </button>

                        {item.status !== 'active' && (
                          <button
                            type="button"
                            onClick={() => setRemoveConfirmId(item.id)}
                            className="p-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-text-dark-muted hover:text-red-400 hover:bg-red-500/15"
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
                  <div className="w-full h-1.5 rounded-full bg-background-dark-secondary dark:bg-[#111C32] overflow-hidden border border-background-dark-border/60 dark:border-[#1F2E4A]">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        item.status === 'completed' || item.isSeeding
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
                  <div className="flex items-center justify-between text-[11px] font-mono text-text-dark-muted">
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
                  <div className="p-3.5 rounded-lg bg-background-dark-secondary/80 dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs items-end">
                    <div className="space-y-1">
                      <label className="text-[11px] text-text-dark-muted">
                        Max Download (KB/s)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={optDownloadKbps}
                        onChange={(e) => setOptDownloadKbps(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-2.5 py-1.5 rounded bg-background-dark-card dark:bg-[#16243A] border border-[#1F2E4A] font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-text-dark-muted">
                        Max Upload (KB/s)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={optUploadKbps}
                        onChange={(e) => setOptUploadKbps(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-2.5 py-1.5 rounded bg-background-dark-card dark:bg-[#16243A] border border-[#1F2E4A] font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-text-dark-muted">Seed Ratio</label>
                      <input
                        type="number"
                        min={0}
                        step={0.1}
                        value={optSeedRatio}
                        onChange={(e) => setOptSeedRatio(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full px-2.5 py-1.5 rounded bg-background-dark-card dark:bg-[#16243A] border border-[#1F2E4A] font-mono"
                      />
                    </div>
                    <div className="flex items-center space-x-2">
                      <button
                        type="button"
                        onClick={() => void handleSaveTorrentOptions(item.id)}
                        className="px-3 py-1.5 rounded bg-accent-primary text-[#0B1326] font-semibold text-xs"
                      >
                        Apply
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingOptionsId(null)}
                        className="px-3 py-1.5 rounded bg-background-dark-card text-text-dark-muted text-xs"
                      >
                        Close
                      </button>
                    </div>
                  </div>
                )}

                {/* Expandable Files & Peers Inspector */}
                {isExpanded && (
                  <div className="p-3.5 rounded-lg bg-background-dark-secondary/60 dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] space-y-3 text-xs">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <h4 className="font-semibold text-text-dark-primary dark:text-[#F3F6FC] mb-1.5">
                          Files ({details?.files.length ?? 0})
                        </h4>
                        {!details || details.files.length === 0 ? (
                          <p className="text-[11px] text-text-dark-muted">
                            File metadata is unavailable while task is inactive or awaiting peers.
                          </p>
                        ) : (
                          <div className="max-h-32 overflow-y-auto space-y-1 font-mono text-[11px]">
                            {details.files.map((f) => (
                              <div key={f.index} className="flex justify-between gap-2">
                                <span className="truncate text-text-dark-primary dark:text-[#F3F6FC]">
                                  {f.path || `File #${f.index}`}
                                </span>
                                <span className="text-text-dark-muted whitespace-nowrap">
                                  {formatBytes(f.completedLength ?? 0)} / {formatBytes(f.length)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div>
                        <h4 className="font-semibold text-text-dark-primary dark:text-[#F3F6FC] mb-1.5">
                          Connected Peers ({details?.peers.length ?? 0})
                        </h4>
                        {!details || details.peers.length === 0 ? (
                          <p className="text-[11px] text-text-dark-muted">
                            No active peer connections reported by aria2.
                          </p>
                        ) : (
                          <div className="max-h-32 overflow-y-auto space-y-1 font-mono text-[11px]">
                            {details.peers.map((p, idx) => (
                              <div key={`${p.ip}:${p.port}:${idx}`} className="flex justify-between gap-2">
                                <span className="text-text-dark-primary dark:text-[#F3F6FC]">
                                  {p.ip}:{p.port} {p.seeder ? '(Seed)' : ''}
                                </span>
                                <span className="text-text-dark-muted">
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
        </div>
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
