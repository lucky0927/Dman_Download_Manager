import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  Clock,
  FolderOpen,
  PlayCircle,
  Edit3,
  XCircle,
  AlertCircle,
  CheckCircle2,
  Info,
  Gauge,
} from 'lucide-react';
import { useSchedulerStore } from '../../store/useSchedulerStore';
import { useAppStatusStore } from '../../store/useAppStatusStore';
import type { ScheduledDownloadRecord, ScheduledDownloadStatus } from '../../types';

function padTwo(n: number): string {
  return String(n).padStart(2, '0');
}

function formatLocalDateTimeInputs(date: Date): { dateStr: string; timeStr: string } {
  return {
    dateStr: `${date.getFullYear()}-${padTwo(date.getMonth() + 1)}-${padTwo(date.getDate())}`,
    timeStr: `${padTwo(date.getHours())}:${padTwo(date.getMinutes())}`,
  };
}

function combineLocalDateAndTime(dateStr: string, timeStr: string): string {
  if (!dateStr || !timeStr) {
    throw new Error('Please choose both a date and time.');
  }
  const combined = new Date(`${dateStr}T${timeStr}:00`);
  if (!Number.isFinite(combined.getTime())) {
    throw new Error('Invalid scheduled date or time.');
  }
  return combined.toISOString();
}

export function formatCountdown(scheduledAtIso: string, nowMs: number): string {
  const targetMs = Date.parse(scheduledAtIso);
  if (!Number.isFinite(targetMs)) return '--';
  const diffSec = Math.floor((targetMs - nowMs) / 1000);
  if (diffSec <= 0) return 'Due now';

  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0 || days > 0) parts.push(`${hours}h`);
  if (minutes > 0 || hours > 0 || days > 0) parts.push(`${minutes}m`);
  parts.push(`${seconds}s`);
  return `Starts in ${parts.join(' ')}`;
}

const STATUS_BADGE: Record<ScheduledDownloadStatus, { label: string; className: string }> = {
  scheduled: {
    label: 'Scheduled',
    className: 'bg-accent-primary/15 text-accent-primary border-accent-primary/30',
  },
  starting: {
    label: 'Starting',
    className: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
  },
  downloading: {
    label: 'Downloading',
    className: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  },
  completed: {
    label: 'Completed',
    className: 'bg-accent-secondary/15 text-accent-secondary border-accent-secondary/30',
  },
  failed: {
    label: 'Failed',
    className: 'bg-red-500/15 text-red-400 border-red-500/30',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-slate-500/15 text-text-dark-muted border-slate-500/30',
  },
};

export const SchedulerPage: React.FC = () => {
  const { storageInfo } = useAppStatusStore();
  const {
    schedules,
    isLoading,
    fetchSchedules,
    createSchedule,
    updateSchedule,
    cancelSchedule,
  } = useSchedulerStore();

  const defaultFuture = useMemo(() => {
    const dt = new Date(Date.now() + 30 * 60 * 1000);
    return formatLocalDateTimeInputs(dt);
  }, []);

  const [url, setUrl] = useState('');
  const [name, setName] = useState('');
  const [destination, setDestination] = useState(storageInfo.downloadDir);
  const [hasEditedDest, setHasEditedDest] = useState(false);
  const [dateStr, setDateStr] = useState(defaultFuture.dateStr);
  const [timeStr, setTimeStr] = useState(defaultFuture.timeStr);
  const [maxSpeedLimitKbps, setMaxSpeedLimitKbps] = useState(0);
  const [maxUploadLimitKbps, setMaxUploadLimitKbps] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);
  const [formNotice, setFormNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [editingItem, setEditingItem] = useState<ScheduledDownloadRecord | null>(null);
  const [editName, setEditName] = useState('');
  const [editDateStr, setEditDateStr] = useState('');
  const [editTimeStr, setEditTimeStr] = useState('');
  const [editSpeedKbps, setEditSpeedKbps] = useState(0);
  const [editError, setEditError] = useState<string | null>(null);

  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    void fetchSchedules();
  }, [fetchSchedules]);

  useEffect(() => {
    if (!hasEditedDest && storageInfo.downloadDir) {
      setDestination(storageInfo.downloadDir);
    }
  }, [storageInfo.downloadDir, hasEditedDest]);

  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!editingItem) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditingItem(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingItem]);

  const handleBrowseDest = async () => {
    const selected = await window.electronAPI?.selectDirectory();
    if (selected) {
      setHasEditedDest(true);
      setDestination(selected);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormNotice(null);

    if (!url.trim()) {
      setFormError('Please enter an HTTP, HTTPS, FTP, or magnet URL.');
      return;
    }

    let scheduledIso: string;
    try {
      scheduledIso = combineLocalDateAndTime(dateStr, timeStr);
    } catch (err) {
      setFormError((err as Error).message);
      return;
    }

    if (Date.parse(scheduledIso) <= Date.now()) {
      setFormError('Scheduled time must be in the future.');
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await createSchedule({
        url: url.trim(),
        name: name.trim() || undefined,
        destination: destination.trim() || undefined,
        scheduledAt: scheduledIso,
        maxSpeedLimitKbps: Math.max(0, Math.floor(maxSpeedLimitKbps || 0)),
        maxUploadLimitKbps: Math.max(0, Math.floor(maxUploadLimitKbps || 0)),
      });
      setFormNotice(`Scheduled "${created.name}" for ${new Date(created.scheduledAt).toLocaleString()}.`);
      setUrl('');
      setName('');
    } catch (err) {
      setFormError((err as Error).message || 'Failed to schedule download.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const openEditModal = (item: ScheduledDownloadRecord) => {
    const parts = formatLocalDateTimeInputs(new Date(item.scheduledAt));
    setEditingItem(item);
    setEditName(item.name);
    setEditDateStr(parts.dateStr);
    setEditTimeStr(parts.timeStr);
    setEditSpeedKbps(item.maxSpeedLimitKbps);
    setEditError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setEditError(null);

    let scheduledIso: string;
    try {
      scheduledIso = combineLocalDateAndTime(editDateStr, editTimeStr);
    } catch (err) {
      setEditError((err as Error).message);
      return;
    }

    if (Date.parse(scheduledIso) <= Date.now()) {
      setEditError('Scheduled time must be in the future.');
      return;
    }

    try {
      await updateSchedule(editingItem.id, {
        name: editName.trim() || editingItem.name,
        scheduledAt: scheduledIso,
        maxSpeedLimitKbps: Math.max(0, Math.floor(editSpeedKbps || 0)),
      });
      setEditingItem(null);
      setFormNotice('Scheduled download updated.');
    } catch (err) {
      setEditError((err as Error).message || 'Failed to update schedule.');
    }
  };

  const handleCancel = async (item: ScheduledDownloadRecord) => {
    setFormError(null);
    try {
      await cancelSchedule(item.id);
      setFormNotice(`Cancelled schedule "${item.name}".`);
    } catch (err) {
      setFormError((err as Error).message || 'Could not cancel schedule.');
    }
  };

  const pendingCount = schedules.filter((s) => s.status === 'scheduled').length;

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-background-dark-border dark:border-[#1F2E4A]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-dark-primary dark:text-[#F3F6FC] flex items-center space-x-2.5">
            <CalendarClock size={24} className="text-accent-primary" />
            <span>Scheduled Downloads</span>
          </h1>
          <p className="text-xs text-text-dark-muted mt-1">
            Queue HTTP, HTTPS, FTP, and Magnet downloads to start automatically at a chosen date and time.
          </p>
        </div>

        <div className="flex items-center space-x-2 px-3 py-1.5 rounded-lg bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] text-xs">
          <Clock size={14} className="text-accent-primary" />
          <span className="text-text-dark-muted">Pending:</span>
          <span className="font-mono font-bold text-text-dark-primary dark:text-[#F3F6FC]">
            {pendingCount}
          </span>
        </div>
      </div>

      {/* Power / Tray behavior disclosure */}
      <div className="p-3.5 rounded-xl bg-accent-primary/10 border border-accent-primary/30 text-xs text-text-dark-primary dark:text-[#F3F6FC] flex items-start space-x-2.5">
        <Info size={16} className="text-accent-primary shrink-0 mt-0.5" />
        <p className="text-text-dark-muted leading-relaxed">
          Schedules persist in SQLite and trigger while DownloadHub is open or minimized to the system tray.{' '}
          <span className="text-text-dark-primary font-medium">
            Scheduled tasks cannot wake a powered-off computer
          </span>
          ; any missed schedules automatically recover and start on the next launch.
        </p>
      </div>

      {/* Create Schedule Form */}
      <form
        onSubmit={(e) => void handleCreate(e)}
        className="rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] p-5 space-y-4 shadow-sm"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-text-dark-primary dark:text-[#F3F6FC]">
            Create Scheduled Download
          </h2>
        </div>

        {formError && (
          <div className="p-3 rounded-lg bg-red-500/15 border border-red-500/40 text-red-400 text-xs flex items-center space-x-2">
            <AlertCircle size={15} />
            <span>{formError}</span>
          </div>
        )}

        {formNotice && (
          <div className="p-3 rounded-lg bg-accent-secondary/15 border border-accent-secondary/40 text-accent-secondary text-xs flex items-center space-x-2">
            <CheckCircle2 size={15} />
            <span>{formNotice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5 md:col-span-2">
            <label htmlFor="schedule-url" className="text-xs font-medium text-text-dark-muted">
              Download URL or Magnet URI
            </label>
            <input
              id="schedule-url"
              type="text"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/archive.iso or magnet:?xt=urn:btih:..."
              className="w-full px-3.5 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs font-mono text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none focus:border-accent-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="schedule-name" className="text-xs font-medium text-text-dark-muted">
              Label / Filename (Optional)
            </label>
            <input
              id="schedule-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Auto-detected from URL"
              className="w-full px-3.5 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none focus:border-accent-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="schedule-dest" className="text-xs font-medium text-text-dark-muted">
              Destination Folder
            </label>
            <div className="flex space-x-2">
              <input
                id="schedule-dest"
                type="text"
                value={destination}
                onChange={(e) => {
                  setHasEditedDest(true);
                  setDestination(e.target.value);
                }}
                className="flex-1 px-3.5 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs font-mono text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => void handleBrowseDest()}
                className="px-3 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary hover:bg-background-dark-hover flex items-center space-x-1"
              >
                <FolderOpen size={14} className="text-accent-primary" />
                <span>Browse</span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="schedule-date" className="text-xs font-medium text-text-dark-muted">
              Scheduled Date
            </label>
            <input
              id="schedule-date"
              type="date"
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs font-mono text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="schedule-time" className="text-xs font-medium text-text-dark-muted">
              Scheduled Time
            </label>
            <input
              id="schedule-time"
              type="time"
              value={timeStr}
              onChange={(e) => setTimeStr(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs font-mono text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="schedule-dl-limit" className="text-xs font-medium text-text-dark-muted">
              Task Download Limit (KB/s, 0 = Unlimited)
            </label>
            <input
              id="schedule-dl-limit"
              type="number"
              min={0}
              value={maxSpeedLimitKbps}
              onChange={(e) => setMaxSpeedLimitKbps(Number(e.target.value))}
              className="w-full px-3.5 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs font-mono text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="schedule-ul-limit" className="text-xs font-medium text-text-dark-muted">
              Upload Limit for Magnets (KB/s, 0 = Unlimited)
            </label>
            <input
              id="schedule-ul-limit"
              type="number"
              min={0}
              value={maxUploadLimitKbps}
              onChange={(e) => setMaxUploadLimitKbps(Number(e.target.value))}
              className="w-full px-3.5 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs font-mono text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={isSubmitting}
            className="flex items-center space-x-2 px-4 py-2 rounded-lg bg-accent-primary text-[#0B1326] font-semibold text-xs shadow-md shadow-accent-primary/20 hover:bg-accent-primary-hover disabled:opacity-50"
          >
            <PlayCircle size={15} />
            <span>{isSubmitting ? 'Scheduling...' : 'Schedule Download'}</span>
          </button>
        </div>
      </form>

      {/* Scheduled Items Table */}
      <div className="rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-background-dark-border dark:border-[#1F2E4A] flex items-center justify-between">
          <h3 className="text-sm font-bold text-text-dark-primary dark:text-[#F3F6FC]">
            Schedule Queue & History ({schedules.length})
          </h3>
          {isLoading && <span className="text-xs text-text-dark-muted">Refreshing...</span>}
        </div>

        {schedules.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <CalendarClock size={32} className="mx-auto text-text-dark-muted opacity-50" />
            <p className="text-sm font-medium text-text-dark-primary dark:text-[#F3F6FC]">
              No scheduled downloads yet
            </p>
            <p className="text-xs text-text-dark-muted">
              Schedule an HTTP file or magnet link above to start automatically at a specific time.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-background-dark-border dark:divide-[#1F2E4A]">
            {schedules.map((item) => {
              const badge = STATUS_BADGE[item.status] || STATUS_BADGE.scheduled;
              return (
                <div
                  key={item.id}
                  className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-background-dark-secondary/40 transition-colors"
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                      <span className="text-xs font-semibold text-text-dark-primary dark:text-[#F3F6FC] truncate">
                        {item.name}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-background-dark-secondary border border-background-dark-border text-text-dark-muted">
                        {item.sourceType}
                      </span>
                      {item.maxSpeedLimitKbps > 0 && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-accent-primary/10 text-accent-primary flex items-center space-x-1">
                          <Gauge size={10} />
                          <span>{item.maxSpeedLimitKbps} KB/s</span>
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] font-mono text-text-dark-muted truncate" title={item.url}>
                      {item.url}
                    </p>

                    <div className="flex items-center flex-wrap gap-x-4 gap-y-1 text-[11px] text-text-dark-muted">
                      <span>Target: {new Date(item.scheduledAt).toLocaleString()}</span>
                      {item.status === 'scheduled' && (
                        <span className="font-mono text-accent-primary font-medium">
                          {formatCountdown(item.scheduledAt, nowMs)}
                        </span>
                      )}
                      {item.errorMessage && (
                        <span className="text-red-400">Error: {item.errorMessage}</span>
                      )}
                    </div>
                  </div>

                  {item.status === 'scheduled' && (
                    <div className="flex items-center space-x-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="px-2.5 py-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary hover:border-accent-primary flex items-center space-x-1"
                      >
                        <Edit3 size={13} />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCancel(item)}
                        className="px-2.5 py-1.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-red-400 hover:bg-red-500/15 flex items-center space-x-1"
                      >
                        <XCircle size={13} />
                        <span>Cancel</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Edit Schedule Modal */}
      {editingItem && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Scheduled Download"
        >
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            className="w-full max-w-md rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] p-5 space-y-4 shadow-xl"
          >
            <h3 className="text-sm font-bold text-text-dark-primary dark:text-[#F3F6FC]">
              Edit Scheduled Download
            </h3>

            {editError && (
              <div className="p-2.5 rounded-lg bg-red-500/15 border border-red-500/40 text-red-400 text-xs">
                {editError}
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="edit-schedule-name" className="text-xs font-medium text-text-dark-muted">
                Name
              </label>
              <input
                id="edit-schedule-name"
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary dark:text-[#F3F6FC]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="edit-schedule-date" className="text-xs font-medium text-text-dark-muted">
                  Date
                </label>
                <input
                  id="edit-schedule-date"
                  type="date"
                  value={editDateStr}
                  onChange={(e) => setEditDateStr(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs font-mono text-text-dark-primary dark:text-[#F3F6FC]"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="edit-schedule-time" className="text-xs font-medium text-text-dark-muted">
                  Time
                </label>
                <input
                  id="edit-schedule-time"
                  type="time"
                  value={editTimeStr}
                  onChange={(e) => setEditTimeStr(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs font-mono text-text-dark-primary dark:text-[#F3F6FC]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="edit-schedule-speed" className="text-xs font-medium text-text-dark-muted">
                Download Limit (KB/s, 0 = Unlimited)
              </label>
              <input
                id="edit-schedule-speed"
                type="number"
                min={0}
                value={editSpeedKbps}
                onChange={(e) => setEditSpeedKbps(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs font-mono text-text-dark-primary dark:text-[#F3F6FC]"
              />
            </div>

            <div className="flex justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="px-3.5 py-2 rounded-lg bg-background-dark-secondary border border-background-dark-border text-xs text-text-dark-primary"
              >
                Close
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-accent-primary text-[#0B1326] font-semibold text-xs"
              >
                Save Schedule
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
