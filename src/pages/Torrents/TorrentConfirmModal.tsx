import React, { useEffect, useState } from 'react';
import {
  CheckSquare,
  Clock,
  FolderOpen,
  HardDrive,
  Link2,
  Play,
  ShieldCheck,
  Sliders,
  Square,
  X,
  AlertCircle,
} from 'lucide-react';
import { formatBytes } from '../../utils/format';
import type { CreateTorrentInput, TorrentPreviewMetadata } from '../../types';

interface TorrentConfirmModalProps {
  preview: TorrentPreviewMetadata | null;
  defaultDestination: string;
  isSubmitting: boolean;
  submitError: string | null;
  onClose: () => void;
  onConfirm: (input: CreateTorrentInput) => Promise<void>;
}

export const TorrentConfirmModal: React.FC<TorrentConfirmModalProps> = ({
  preview,
  defaultDestination,
  isSubmitting,
  submitError,
  onClose,
  onConfirm,
}) => {
  const [destination, setDestination] = useState(defaultDestination);
  const [maxDownloadKbps, setMaxDownloadKbps] = useState(0);
  const [maxUploadKbps, setMaxUploadKbps] = useState(256);
  const [seedRatio, setSeedRatio] = useState(0);
  const [seedTimeMinutes, setSeedTimeMinutes] = useState(0);
  const [selectedFileIndices, setSelectedFileIndices] = useState<number[]>([]);

  useEffect(() => {
    setDestination(defaultDestination);
  }, [defaultDestination]);

  useEffect(() => {
    if (!preview) return;
    if (preview.files.length > 0) {
      setSelectedFileIndices(preview.files.map((f) => f.index));
    } else {
      setSelectedFileIndices([]);
    }
  }, [preview]);

  useEffect(() => {
    if (!preview) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [preview, isSubmitting, onClose]);

  if (!preview) return null;

  const handleBrowse = async () => {
    if (!window.electronAPI) return;
    const dir = await window.electronAPI.selectDirectory();
    if (dir) setDestination(dir);
  };

  const toggleFile = (index: number) => {
    setSelectedFileIndices((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]
    );
  };

  const allFilesSelected =
    preview.files.length > 0 && selectedFileIndices.length === preview.files.length;

  const selectedTotalBytes =
    preview.files.length > 0
      ? preview.files
          .filter((f) => selectedFileIndices.includes(f.index))
          .reduce((acc, f) => acc + f.length, 0)
      : preview.totalSizeBytes;

  const handleSubmit = (startImmediately: boolean) => {
    void onConfirm({
      sourceType: preview.sourceType,
      magnetUri: preview.magnetUri,
      torrentToken: preview.torrentToken,
      destination: destination.trim() || undefined,
      maxSpeedLimitKbps: maxDownloadKbps,
      maxUploadLimitKbps: maxUploadKbps,
      seedRatio,
      seedTimeMinutes,
      selectedFileIndices:
        preview.sourceType === 'torrent' && preview.files.length > 0
          ? selectedFileIndices
          : undefined,
      startImmediately,
    });
  };

  const canSubmit =
    !isSubmitting &&
    (preview.sourceType === 'magnet' ||
      preview.files.length === 0 ||
      selectedFileIndices.length > 0);

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="torrent-confirm-heading"
    >
      <div className="bg-background-light-card dark:bg-[#16243A] border border-background-light-border dark:border-[#1F2E4A] rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-background-light-border dark:border-[#1F2E4A] flex items-center justify-between">
          <div className="flex items-center space-x-2.5 min-w-0">
            <Link2 size={16} className="text-accent-primary flex-shrink-0" />
            <h3
              id="torrent-confirm-heading"
              className="text-sm font-bold text-text-light-primary dark:text-[#F3F6FC] truncate"
            >
              Confirm Torrent Download
            </h3>
          </div>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            aria-label="Close torrent confirmation"
            className="p-1 rounded-md text-text-dark-muted hover:text-text-dark-primary"
          >
            <X size={16} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 space-y-4 overflow-y-auto text-xs">
          {submitError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 flex items-center space-x-2"
            >
              <AlertCircle size={15} className="flex-shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Metadata Summary */}
          <div className="p-3.5 rounded-xl bg-background-light-secondary dark:bg-[#111C32] border border-background-light-border dark:border-[#1F2E4A] space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-sm text-text-light-primary dark:text-[#F3F6FC] truncate">
                {preview.name}
              </span>
              <span className="px-2 py-0.5 rounded bg-accent-primary/15 text-accent-primary border border-accent-primary/30 text-[10px] font-mono uppercase">
                {preview.sourceType === 'magnet' ? 'Magnet URI' : '.torrent File'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-text-dark-muted">
              <span>Info Hash: {preview.infoHash}</span>
              <span>
                Size:{' '}
                {selectedTotalBytes > 0
                  ? formatBytes(selectedTotalBytes)
                  : 'Resolved via peers'}
              </span>
              <span>Trackers: {preview.trackers.length}</span>
              {preview.isPrivate && (
                <span className="inline-flex items-center space-x-1 text-amber-400">
                  <ShieldCheck size={12} />
                  <span>Private Torrent</span>
                </span>
              )}
            </div>
          </div>

          {/* Multi-file Selection */}
          {preview.files.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-text-light-primary dark:text-[#F3F6FC]">
                  Files ({selectedFileIndices.length} / {preview.files.length} selected)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedFileIndices(
                      allFilesSelected ? [] : preview.files.map((f) => f.index)
                    )
                  }
                  className="flex items-center space-x-1 text-accent-primary hover:underline"
                >
                  {allFilesSelected ? <CheckSquare size={13} /> : <Square size={13} />}
                  <span>{allFilesSelected ? 'Deselect All' : 'Select All'}</span>
                </button>
              </div>

              <div className="max-h-40 overflow-y-auto rounded-lg bg-background-light-secondary dark:bg-[#111C32] border border-background-light-border dark:border-[#1F2E4A] divide-y divide-background-light-border dark:divide-[#1F2E4A]">
                {preview.files.map((file) => {
                  const checked = selectedFileIndices.includes(file.index);
                  return (
                    <label
                      key={file.index}
                      className="px-3 py-2 flex items-center justify-between gap-3 cursor-pointer hover:bg-background-dark-hover/40"
                    >
                      <div className="flex items-center space-x-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleFile(file.index)}
                          aria-label={`Select torrent file ${file.path}`}
                          className="rounded border-[#1F2E4A] text-accent-primary"
                        />
                        <span className="font-mono text-[11px] truncate text-text-light-primary dark:text-[#F3F6FC]">
                          {file.path}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-text-dark-muted whitespace-nowrap">
                        {formatBytes(file.length)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Destination */}
          <div className="space-y-1.5">
            <label className="font-semibold text-text-light-primary dark:text-[#F3F6FC] flex items-center space-x-1.5">
              <HardDrive size={13} className="text-accent-secondary" />
              <span>Save Destination</span>
            </label>
            <div className="flex space-x-2">
              <input
                type="text"
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                aria-label="Torrent save destination"
                className="flex-1 px-3 py-2 rounded-lg bg-background-light-secondary dark:bg-[#111C32] border border-background-light-border dark:border-[#1F2E4A] font-mono text-text-light-primary dark:text-[#F3F6FC] focus:outline-none focus:border-accent-primary"
              />
              <button
                type="button"
                onClick={() => void handleBrowse()}
                className="px-3 py-2 rounded-lg bg-background-light-secondary dark:bg-[#111C32] border border-background-light-border dark:border-[#1F2E4A] text-text-dark-muted hover:text-text-dark-primary"
                title="Browse Destination"
              >
                <FolderOpen size={15} />
              </button>
            </div>
          </div>

          {/* Torrent Bandwidth & Seeding Settings */}
          <div className="p-3.5 rounded-xl bg-background-light-secondary/70 dark:bg-[#111C32]/70 border border-background-light-border dark:border-[#1F2E4A] space-y-3">
            <div className="flex items-center space-x-1.5 font-semibold text-text-light-primary dark:text-[#F3F6FC]">
              <Sliders size={13} className="text-accent-primary" />
              <span>Bandwidth & Seeding Limits</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] text-text-dark-muted">
                  Max Download Speed (KB/s, 0 = global limit)
                </label>
                <input
                  type="number"
                  min={0}
                  value={maxDownloadKbps}
                  onChange={(e) => setMaxDownloadKbps(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-1.5 rounded-lg bg-background-light-card dark:bg-[#16243A] border border-background-light-border dark:border-[#1F2E4A] font-mono text-text-light-primary dark:text-[#F3F6FC]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-text-dark-muted">
                  Max Upload Speed (KB/s, 0 = unlimited)
                </label>
                <input
                  type="number"
                  min={0}
                  value={maxUploadKbps}
                  onChange={(e) => setMaxUploadKbps(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-1.5 rounded-lg bg-background-light-card dark:bg-[#16243A] border border-background-light-border dark:border-[#1F2E4A] font-mono text-text-light-primary dark:text-[#F3F6FC]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-text-dark-muted">
                  Seed Ratio Limit (0 = stop immediately)
                </label>
                <select
                  value={seedRatio}
                  onChange={(e) => setSeedRatio(Number(e.target.value))}
                  className="w-full px-3 py-1.5 rounded-lg bg-background-light-card dark:bg-[#16243A] border border-background-light-border dark:border-[#1F2E4A] font-mono text-text-light-primary dark:text-[#F3F6FC]"
                >
                  <option value={0}>0.0 (Stop on completion)</option>
                  <option value={0.5}>0.5x Ratio</option>
                  <option value={1}>1.0x Ratio</option>
                  <option value={2}>2.0x Ratio</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] text-text-dark-muted">
                  Seed Duration (minutes, 0 = none)
                </label>
                <input
                  type="number"
                  min={0}
                  value={seedTimeMinutes}
                  onChange={(e) => setSeedTimeMinutes(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-3 py-1.5 rounded-lg bg-background-light-card dark:bg-[#16243A] border border-background-light-border dark:border-[#1F2E4A] font-mono text-text-light-primary dark:text-[#F3F6FC]"
                />
              </div>
            </div>
            <p className="text-[11px] text-text-dark-muted">
              Conservative defaults cap upload speed at 256 KB/s and stop seeding automatically once download finishes unless a seed ratio or duration is specified.
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-background-light-border dark:border-[#1F2E4A] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg text-xs font-medium text-text-dark-muted hover:text-text-dark-primary"
          >
            Cancel
          </button>

          <div className="flex items-center space-x-2.5">
            <button
              type="button"
              disabled={!canSubmit}
              onClick={() => handleSubmit(false)}
              className="flex items-center space-x-1.5 px-3.5 py-2 rounded-lg bg-background-light-secondary dark:bg-[#111C32] border border-background-light-border dark:border-[#1F2E4A] text-xs font-semibold text-text-light-primary dark:text-[#F3F6FC] hover:bg-background-dark-hover disabled:opacity-50"
            >
              <Clock size={13} />
              <span>Add to Queue</span>
            </button>

            <button
              type="button"
              disabled={!canSubmit}
              onClick={() => handleSubmit(true)}
              className="flex items-center space-x-1.5 px-4 py-2 rounded-lg bg-accent-primary text-[#0B1326] text-xs font-semibold hover:bg-accent-primary-hover disabled:opacity-50"
            >
              <Play size={13} className="stroke-[2.5]" />
              <span>{isSubmitting ? 'Adding...' : 'Start Torrent'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
