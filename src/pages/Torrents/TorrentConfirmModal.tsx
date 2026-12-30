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
  AlertCircle,
} from 'lucide-react';
import { formatBytes } from '../../utils/format';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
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
    <Modal
      isOpen={Boolean(preview)}
      onClose={onClose}
      title="Confirm Torrent Download"
      ariaLabelledBy="torrent-confirm-heading"
      maxWidthClass="max-w-2xl"
      disableClose={isSubmitting}
      icon={<Link2 size={16} className="text-accent-primary shrink-0" />}
      footer={
        <>
          <Button variant="ghost" size="sm" disabled={isSubmitting} onClick={onClose}>
            Cancel
          </Button>
          <div className="flex items-center space-x-2.5">
            <Button
              variant="secondary"
              size="md"
              disabled={!canSubmit}
              onClick={() => handleSubmit(false)}
            >
              <Clock size={13} />
              <span>Add to Queue</span>
            </Button>
            <Button
              variant="primary"
              size="md"
              disabled={!canSubmit}
              onClick={() => handleSubmit(true)}
            >
              <Play size={13} className="stroke-[2.5]" />
              <span>{isSubmitting ? 'Adding...' : 'Start Torrent'}</span>
            </Button>
          </div>
        </>
      }
    >
      <div className="p-5 space-y-4 text-xs">
        {submitError && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-status-danger/12 border border-status-danger/35 text-status-danger flex items-center space-x-2"
          >
            <AlertCircle size={15} className="flex-shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        {/* Metadata Summary */}
        <div className="p-3.5 rounded-xl bg-surface-secondary border border-surface-border space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-sm text-content-primary truncate">
              {preview.name}
            </span>
            <Badge tone="primary" className="uppercase rounded-md">
              {preview.sourceType === 'magnet' ? 'Magnet URI' : '.torrent File'}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-content-muted">
            <span>Info Hash: {preview.infoHash}</span>
            <span>
              Size:{' '}
              {selectedTotalBytes > 0
                ? formatBytes(selectedTotalBytes)
                : 'Resolved via peers'}
            </span>
            <span>Trackers: {preview.trackers.length}</span>
            {preview.isPrivate && (
              <span className="inline-flex items-center space-x-1 text-status-warning">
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
              <span className="font-semibold text-content-primary">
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

            <div className="max-h-40 overflow-y-auto rounded-lg bg-surface-secondary border border-surface-border divide-y divide-surface-border">
              {preview.files.map((file) => {
                const checked = selectedFileIndices.includes(file.index);
                return (
                  <label
                    key={file.index}
                    className="px-3 py-2 flex items-center justify-between gap-3 cursor-pointer hover:bg-surface-hover/50"
                  >
                    <div className="flex items-center space-x-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleFile(file.index)}
                        aria-label={`Select torrent file ${file.path}`}
                        className="rounded border-surface-border text-accent-primary"
                      />
                      <span className="font-mono text-[11px] truncate text-content-primary">
                        {file.path}
                      </span>
                    </div>
                    <span className="font-mono text-[11px] text-content-muted whitespace-nowrap">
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
          <label className="font-semibold text-content-primary flex items-center space-x-1.5">
            <HardDrive size={13} className="text-accent-secondary" />
            <span>Save Destination</span>
          </label>
          <div className="flex space-x-2">
            <input
              type="text"
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              aria-label="Torrent save destination"
              className="flex-1 px-3 py-2 rounded-lg bg-surface-secondary border border-surface-border font-mono text-content-primary focus:outline-none focus:border-accent-primary"
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void handleBrowse()}
              title="Browse Destination"
              aria-label="Browse Destination"
            >
              <FolderOpen size={15} />
            </Button>
          </div>
        </div>

        {/* Torrent Bandwidth & Seeding Settings */}
        <div className="p-3.5 rounded-xl bg-surface-secondary/75 border border-surface-border space-y-3">
          <div className="flex items-center space-x-1.5 font-semibold text-content-primary">
            <Sliders size={13} className="text-accent-primary" />
            <span>Bandwidth & Seeding Limits</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] text-content-muted">
                Max Download Speed (KB/s, 0 = global limit)
              </label>
              <input
                type="number"
                min={0}
                value={maxDownloadKbps}
                onChange={(e) => setMaxDownloadKbps(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-1.5 rounded-lg bg-surface-card border border-surface-border font-mono text-content-primary"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-content-muted">
                Max Upload Speed (KB/s, 0 = unlimited)
              </label>
              <input
                type="number"
                min={0}
                value={maxUploadKbps}
                onChange={(e) => setMaxUploadKbps(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-1.5 rounded-lg bg-surface-card border border-surface-border font-mono text-content-primary"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-content-muted">
                Seed Ratio Limit (0 = stop immediately)
              </label>
              <select
                value={seedRatio}
                onChange={(e) => setSeedRatio(Number(e.target.value))}
                className="w-full px-3 py-1.5 rounded-lg bg-surface-card border border-surface-border font-mono text-content-primary"
              >
                <option value={0}>0.0 (Stop on completion)</option>
                <option value={0.5}>0.5x Ratio</option>
                <option value={1}>1.0x Ratio</option>
                <option value={2}>2.0x Ratio</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-content-muted">
                Seed Duration (minutes, 0 = none)
              </label>
              <input
                type="number"
                min={0}
                value={seedTimeMinutes}
                onChange={(e) => setSeedTimeMinutes(Math.max(0, Number(e.target.value) || 0))}
                className="w-full px-3 py-1.5 rounded-lg bg-surface-card border border-surface-border font-mono text-content-primary"
              />
            </div>
          </div>
          <p className="text-[11px] text-content-muted">
            Conservative defaults cap upload speed at 256 KB/s and stop seeding automatically once
            download finishes unless a seed ratio or duration is specified.
          </p>
        </div>
      </div>
    </Modal>
  );
};
