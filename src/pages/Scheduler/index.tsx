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
import { PageHeader } from '../../components/ui/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge, type BadgeTone } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { Modal } from '../../components/ui/Modal';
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

const STATUS_BADGE: Record<ScheduledDownloadStatus, { label: string; tone: BadgeTone }> = {
  scheduled: { label: 'Scheduled', tone: 'primary' },
  starting: { label: 'Starting', tone: 'info' },
  downloading: { label: 'Downloading', tone: 'info' },
  completed: { label: 'Completed', tone: 'secondary' },
  failed: { label: 'Failed', tone: 'danger' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

type ScheduleFilter = 'all' | 'scheduled' | 'active' | 'completed' | 'ended';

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
  const [statusFilter, setStatusFilter] = useState<ScheduleFilter>('all');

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

  const handleBrowseDest = async () => {
    const selected = await window.electronAPI?.selectDirectory();
    if (selected) {
      setHasEditedDest(true);
      setDestination(selected);
    }
  };

  const applyTimePreset = (minutesFromNow: number | 'tomorrow-9am') => {
    const target =
      minutesFromNow === 'tomorrow-9am'
        ? (() => {
            const d = new Date();
            d.setDate(d.getDate() + 1);
            d.setHours(9, 0, 0, 0);
            return d;
          })()
        : new Date(Date.now() + minutesFromNow * 60 * 1000);
    const formatted = formatLocalDateTimeInputs(target);
    setDateStr(formatted.dateStr);
    setTimeStr(formatted.timeStr);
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
      setFormNotice(
        `Scheduled "${created.name}" for ${new Date(created.scheduledAt).toLocaleString()}.`
      );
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

  const filteredSchedules = useMemo(() => {
    if (statusFilter === 'all') return schedules;
    return schedules.filter((s) => {
      if (statusFilter === 'scheduled') return s.status === 'scheduled';
      if (statusFilter === 'active') return s.status === 'starting' || s.status === 'downloading';
      if (statusFilter === 'completed') return s.status === 'completed';
      return s.status === 'cancelled' || s.status === 'failed';
    });
  }, [schedules, statusFilter]);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <PageHeader
        title="Scheduled Downloads"
        description="Queue HTTP, HTTPS, FTP, and Magnet downloads to start automatically at a chosen date and time."
        icon={<CalendarClock size={20} />}
        actions={
          <div className="flex items-center space-x-2 px-3 py-1.5 rounded-lg bg-surface-card border border-surface-border text-xs">
            <Clock size={14} className="text-accent-primary" />
            <span className="text-content-muted">Pending:</span>
            <span className="font-mono font-bold text-content-primary">{pendingCount}</span>
          </div>
        }
      />

      {/* Power / Tray behavior disclosure */}
      <div className="p-3.5 rounded-xl bg-accent-primary/10 border border-accent-primary/30 text-xs flex items-start space-x-2.5">
        <Info size={16} className="text-accent-primary shrink-0 mt-0.5" />
        <p className="text-content-muted leading-relaxed">
          Schedules persist in SQLite and trigger while DownloadHub is open or minimized to the
          system tray.{' '}
          <span className="text-content-primary font-medium">
            Scheduled tasks cannot wake a powered-off computer
          </span>
          ; any missed schedules automatically recover and start on the next launch.
        </p>
      </div>

      {/* 2-Column Split Desktop Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Create Schedule Studio (5 cols) */}
        <Card className="xl:col-span-5 p-5">
          <form onSubmit={(e) => void handleCreate(e)} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-surface-border">
              <h2 className="text-sm font-bold text-content-primary">Create Scheduled Download</h2>
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => applyTimePreset(15)}
                  className="px-2 py-0.5 rounded-md bg-surface-secondary border border-surface-border text-[10px] text-content-muted hover:text-accent-primary hover:border-accent-primary/40 transition-colors"
                >
                  +15m
                </button>
                <button
                  type="button"
                  onClick={() => applyTimePreset(60)}
                  className="px-2 py-0.5 rounded-md bg-surface-secondary border border-surface-border text-[10px] text-content-muted hover:text-accent-primary hover:border-accent-primary/40 transition-colors"
                >
                  +1h
                </button>
                <button
                  type="button"
                  onClick={() => applyTimePreset(180)}
                  className="px-2 py-0.5 rounded-md bg-surface-secondary border border-surface-border text-[10px] text-content-muted hover:text-accent-primary hover:border-accent-primary/40 transition-colors"
                >
                  +3h
                </button>
                <button
                  type="button"
                  onClick={() => applyTimePreset('tomorrow-9am')}
                  className="px-2 py-0.5 rounded-md bg-surface-secondary border border-surface-border text-[10px] text-content-muted hover:text-accent-primary hover:border-accent-primary/40 transition-colors"
                >
                  Tomorrow 09:00
                </button>
              </div>
            </div>

            {formError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-status-danger/12 border border-status-danger/35 text-status-danger text-xs flex items-center space-x-2"
              >
                <AlertCircle size={15} />
                <span>{formError}</span>
              </div>
            )}

            {formNotice && (
              <div className="p-3 rounded-lg bg-accent-secondary/12 border border-accent-secondary/35 text-accent-secondary text-xs flex items-center space-x-2">
                <CheckCircle2 size={15} />
                <span>{formNotice}</span>
              </div>
            )}

            <div className="space-y-3.5">
              <div className="space-y-1.5">
                <label htmlFor="schedule-url" className="text-xs font-medium text-content-muted">
                  Download URL or Magnet URI
                </label>
                <input
                  id="schedule-url"
                  type="text"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://example.com/archive.iso or magnet:?xt=urn:btih:..."
                  className="w-full px-3.5 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs font-mono text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="schedule-name" className="text-xs font-medium text-content-muted">
                  Label / Filename (Optional)
                </label>
                <input
                  id="schedule-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Auto-detected from URL"
                  className="w-full px-3.5 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="schedule-dest" className="text-xs font-medium text-content-muted">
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
                    className="flex-1 px-3.5 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs font-mono text-content-primary focus:outline-none focus:border-accent-primary"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleBrowseDest()}
                  >
                    <FolderOpen size={14} className="text-accent-primary" />
                    <span>Browse</span>
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="schedule-date" className="text-xs font-medium text-content-muted">
                    Scheduled Date
                  </label>
                  <input
                    id="schedule-date"
                    type="date"
                    value={dateStr}
                    onChange={(e) => setDateStr(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs font-mono text-content-primary focus:outline-none focus:border-accent-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="schedule-time" className="text-xs font-medium text-content-muted">
                    Scheduled Time
                  </label>
                  <input
                    id="schedule-time"
                    type="time"
                    value={timeStr}
                    onChange={(e) => setTimeStr(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs font-mono text-content-primary focus:outline-none focus:border-accent-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="schedule-dl-limit"
                    className="text-[11px] font-medium text-content-muted"
                  >
                    Task Download Limit (KB/s)
                  </label>
                  <input
                    id="schedule-dl-limit"
                    type="number"
                    min={0}
                    value={maxSpeedLimitKbps}
                    onChange={(e) => setMaxSpeedLimitKbps(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs font-mono text-content-primary focus:outline-none focus:border-accent-primary"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="schedule-ul-limit"
                    className="text-[11px] font-medium text-content-muted"
                  >
                    Upload Limit (KB/s)
                  </label>
                  <input
                    id="schedule-ul-limit"
                    type="number"
                    min={0}
                    value={maxUploadLimitKbps}
                    onChange={(e) => setMaxUploadLimitKbps(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs font-mono text-content-primary focus:outline-none focus:border-accent-primary"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button type="submit" variant="primary" size="md" disabled={isSubmitting} className="w-full">
                <PlayCircle size={15} />
                <span>{isSubmitting ? 'Scheduling...' : 'Schedule Download'}</span>
              </Button>
            </div>
          </form>
        </Card>

        {/* Right: Schedule Queue & History (7 cols) */}
        <Card className="xl:col-span-7 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-surface-border flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h3 className="text-sm font-bold text-content-primary">
                Schedule Queue & History ({schedules.length})
              </h3>
              {schedules.length > 0 && (
                <div className="flex items-center gap-1 bg-surface-secondary p-0.5 rounded-lg border border-surface-border text-[11px]">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'scheduled', label: 'Scheduled' },
                      { id: 'active', label: 'Running' },
                      { id: 'completed', label: 'Done' },
                      { id: 'ended', label: 'Ended' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStatusFilter(tab.id)}
                      className={`px-3 py-1 rounded-full font-semibold transition-colors ${
                        statusFilter === tab.id
                          ? 'bg-accent-primary text-accent-primary-contrast'
                          : 'text-content-muted hover:text-content-primary'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {isLoading && <span className="text-xs text-content-muted">Refreshing...</span>}
          </div>

          {schedules.length === 0 ? (
            <EmptyState
              icon={<CalendarClock size={22} />}
              title="No scheduled downloads yet"
              description="Schedule an HTTP file or magnet link on the left to start automatically at a specific time."
            />
          ) : filteredSchedules.length === 0 ? (
            <EmptyState
              icon={<CalendarClock size={22} />}
              title="No schedules in this filter"
              description="Switch tabs above to view all scheduled or completed tasks."
              actions={
                <Button variant="secondary" size="sm" onClick={() => setStatusFilter('all')}>
                  Show All Schedules
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-surface-border">
              {filteredSchedules.map((item) => {
                const badge = STATUS_BADGE[item.status] || STATUS_BADGE.scheduled;
                return (
                  <div
                    key={item.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-hover/35 transition-colors"
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                        <span className="text-xs font-semibold text-content-primary truncate">
                          {item.name}
                        </span>
                        <Badge tone={badge.tone}>{badge.label}</Badge>
                        <Badge tone="neutral" className="uppercase rounded-md">
                          {item.sourceType}
                        </Badge>
                        {item.maxSpeedLimitKbps > 0 && (
                          <Badge tone="primary" className="rounded-md">
                            <Gauge size={10} />
                            <span>{item.maxSpeedLimitKbps} KB/s</span>
                          </Badge>
                        )}
                      </div>

                      <p
                        className="text-[11px] font-mono text-content-muted truncate"
                        title={item.url}
                      >
                        {item.url}
                      </p>

                      <div className="flex items-center flex-wrap gap-x-4 gap-y-1 text-[11px] text-content-muted">
                        <span>Target: {new Date(item.scheduledAt).toLocaleString()}</span>
                        {item.status === 'scheduled' && (
                          <span className="font-mono text-accent-primary font-semibold">
                            {formatCountdown(item.scheduledAt, nowMs)}
                          </span>
                        )}
                        {item.errorMessage && (
                          <span className="text-status-danger">Error: {item.errorMessage}</span>
                        )}
                      </div>
                    </div>

                    {item.status === 'scheduled' && (
                      <div className="flex items-center space-x-2 shrink-0">
                        <Button variant="secondary" size="xs" onClick={() => openEditModal(item)}>
                          <Edit3 size={13} />
                          <span>Edit</span>
                        </Button>
                        <Button
                          variant="danger"
                          size="xs"
                          onClick={() => void handleCancel(item)}
                        >
                          <XCircle size={13} />
                          <span>Cancel</span>
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Edit Schedule Modal */}
      <Modal
        isOpen={Boolean(editingItem)}
        onClose={() => setEditingItem(null)}
        title="Edit Scheduled Download"
        ariaLabel="Edit Scheduled Download"
        maxWidthClass="max-w-md"
      >
        {editingItem && (
          <form onSubmit={(e) => void handleSaveEdit(e)} className="p-5 space-y-4">
            {editError && (
              <div
                role="alert"
                className="p-2.5 rounded-lg bg-status-danger/12 border border-status-danger/35 text-status-danger text-xs"
              >
                {editError}
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="edit-schedule-name" className="text-xs font-medium text-content-muted">
                Name
              </label>
              <input
                id="edit-schedule-name"
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs text-content-primary focus:outline-none focus:border-accent-primary"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="edit-schedule-date"
                  className="text-xs font-medium text-content-muted"
                >
                  Date
                </label>
                <input
                  id="edit-schedule-date"
                  type="date"
                  value={editDateStr}
                  onChange={(e) => setEditDateStr(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs font-mono text-content-primary focus:outline-none focus:border-accent-primary"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="edit-schedule-time"
                  className="text-xs font-medium text-content-muted"
                >
                  Time
                </label>
                <input
                  id="edit-schedule-time"
                  type="time"
                  value={editTimeStr}
                  onChange={(e) => setEditTimeStr(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs font-mono text-content-primary focus:outline-none focus:border-accent-primary"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="edit-schedule-speed"
                className="text-xs font-medium text-content-muted"
              >
                Download Limit (KB/s, 0 = Unlimited)
              </label>
              <input
                id="edit-schedule-speed"
                type="number"
                min={0}
                value={editSpeedKbps}
                onChange={(e) => setEditSpeedKbps(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs font-mono text-content-primary focus:outline-none focus:border-accent-primary"
              />
            </div>

            <div className="flex justify-end space-x-2 pt-2">
              <Button variant="secondary" size="sm" onClick={() => setEditingItem(null)}>
                Close
              </Button>
              <Button type="submit" variant="primary" size="sm">
                Save Schedule
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
