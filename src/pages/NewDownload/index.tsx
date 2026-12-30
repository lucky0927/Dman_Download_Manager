import React, { useEffect, useState } from 'react';
import {
  Clipboard,
  FolderOpen,
  Sliders,
  Play,
  Clock,
  ListPlus,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useAppStatusStore } from '../../store/useAppStatusStore';
import { useDownloadsStore } from '../../store/useDownloadsStore';
import { useNavStore } from '../../store/useNavStore';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { useSchedulerStore } from '../../store/useSchedulerStore';
import { CATEGORY_ICONS, CATEGORY_LABELS } from '../../components/ui/categoryMeta';
import type { MediaCategory } from '../../types';

const CATEGORIES: { id: MediaCategory; label: string; icon: React.ElementType }[] = (
  ['videos', 'audio', 'images', 'documents', 'software', 'games', 'archives', 'other'] as MediaCategory[]
).map((id) => ({
  id,
  label: CATEGORY_LABELS[id],
  icon: CATEGORY_ICONS[id],
}));

export const NewDownloadPage: React.FC = () => {
  const { storageInfo } = useAppStatusStore();
  const { addDownload } = useDownloadsStore();
  const createSchedule = useSchedulerStore((s) => s.createSchedule);
  const { setActiveSection } = useNavStore();

  const [url, setUrl] = useState('');
  const [destination, setDestination] = useState(storageInfo.downloadDir);
  const [hasEditedDestination, setHasEditedDestination] = useState(false);
  const [filename, setFilename] = useState('');
  const [category, setCategory] = useState<MediaCategory>('other');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [maxConnections, setMaxConnections] = useState(5);
  const [maxSpeedLimit, setMaxSpeedLimit] = useState(0);
  const [maxRetries, setMaxRetries] = useState(3);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSchedule, setShowSchedule] = useState(false);
  const [scheduleTime, setScheduleTime] = useState('');
  const [scheduleError, setScheduleError] = useState<string | null>(null);

  useEffect(() => {
    if (!successNotice) return;
    const timer = setTimeout(() => setSuccessNotice(null), 5000);
    return () => clearTimeout(timer);
  }, [successNotice]);

  useEffect(() => {
    if (!hasEditedDestination && storageInfo.downloadDir) {
      setDestination(storageInfo.downloadDir);
    }
  }, [storageInfo.downloadDir, hasEditedDestination]);

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrl(text.trim());
        validateUrl(text.trim());
      }
    } catch {
      setSubmitError('Clipboard access is unavailable. Paste the URL into the source field.');
    }
  };

  const handleBrowseDestination = async () => {
    if (!window.electronAPI) return;
    try {
      const selected = await window.electronAPI.selectDirectory();
      if (selected) {
        setHasEditedDestination(true);
        setDestination(selected);
      }
    } catch (err) {
      setSubmitError((err as Error).message || 'Could not open the destination picker.');
    }
  };

  const validateUrl = (testUrl: string): boolean => {
    setUrlError(null);
    if (!testUrl.trim()) {
      setUrlError('URL cannot be empty.');
      return false;
    }
    try {
      const parsed = new URL(testUrl.trim());
      if (!['http:', 'https:', 'ftp:'].includes(parsed.protocol)) {
        setUrlError('Only HTTP, HTTPS, and FTP protocols are supported.');
        return false;
      }
      return true;
    } catch {
      setUrlError('Please enter a valid, well-formed URL (e.g. https://example.com/file.zip)');
      return false;
    }
  };

  const downloadOptions = () => ({
    url: url.trim(),
    destination: destination.trim() || undefined,
    filename: filename.trim() || undefined,
    category,
    maxConnections,
    maxSpeedLimitKbps: maxSpeedLimit,
    maxRetries,
  });

  const openSchedule = () => {
    if (!validateUrl(url)) return;
    const date = new Date(Date.now() + 30 * 60_000);
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
    setScheduleTime(local.toISOString().slice(0, 16));
    setScheduleError(null);
    setShowSchedule(true);
  };

  const handleSchedule = async (event: React.FormEvent) => {
    event.preventDefault();
    const scheduledAt = new Date(scheduleTime);
    if (!Number.isFinite(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now()) {
      setScheduleError('Choose a date and time in the future.');
      return;
    }
    setIsSubmitting(true);
    setScheduleError(null);
    try {
      await createSchedule({ ...downloadOptions(), scheduledAt: scheduledAt.toISOString() });
      setShowSchedule(false);
      setActiveSection('scheduler');
    } catch (err) {
      setScheduleError((err as Error).message || 'Could not save the scheduled download.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (startImmediately: boolean) => {
    setSubmitError(null);
    setSuccessNotice(null);
    if (!validateUrl(url)) return;

    setIsSubmitting(true);
    try {
      const record = await addDownload({
        ...downloadOptions(),
        startImmediately,
      });
      if (!record) throw new Error('Desktop engine bridge is unavailable. Open DownloadHub to submit downloads.');

      if (record.status === 'failed') {
        throw new Error(record.errorMessage || 'The download engine could not start this download.');
      }
      const name = record.fileName || record.name || 'task';
      setSuccessNotice(record.status === 'active'
        ? `Download "${name}" started.`
        : record.status === 'completed'
          ? `Download "${name}" completed.`
          : record.status === 'queued' || record.status === 'waiting'
            ? `Download "${name}" is queued and waiting to start.`
            : `Download "${name}" is ${record.status}.`);

      setUrl('');
      setFilename('');
    } catch (err) {
      setSubmitError((err as Error).message || 'Failed to schedule download.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="p-6 lg:px-8 lg:py-6 max-w-7xl mx-auto space-y-6">
      {/* Page Header */}
      <section className="flex flex-col gap-1 max-w-4xl">
        <h1 className="text-[26px] leading-[34px] font-bold tracking-[-0.3px] text-content-primary">
          New Download
        </h1>
        <p className="text-sm text-content-muted">
          Add a direct link, media URL, or file download to execute immediately or queue.
        </p>
      </section>

      {successNotice && (
        <div role="status" className="max-w-4xl p-4 rounded-2xl bg-pastel-lime text-pastel-on-lime text-xs font-semibold flex items-center space-x-2.5">
          <CheckCircle2 size={16} className="flex-shrink-0" />
          <span>{successNotice}</span>
        </div>
      )}

      {submitError && (
        <div
          role="alert"
          className="max-w-4xl p-4 rounded-2xl bg-pastel-rose text-pastel-on-rose text-xs font-semibold flex items-center space-x-2.5"
        >
          <AlertCircle size={16} className="flex-shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      {/* Main New Download Card (matches reference 24px radius container) */}
      <section className="max-w-4xl p-6 lg:p-8 rounded-[24px] bg-surface-card border border-surface-border/70 shadow-card flex flex-col gap-7">
        {/* Download Source URL */}
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="new-download-url" className="text-sm font-semibold text-content-primary">
              Download Source URL *
            </label>
            <span className="px-3 py-1 rounded-full bg-pastel-aqua text-pastel-on-aqua font-mono text-xs font-semibold">
              HTTP / HTTPS / FTP
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <input
              id="new-download-url"
              type="text"
              aria-invalid={Boolean(urlError)}
              aria-describedby={urlError ? 'new-download-url-error' : undefined}
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                if (urlError) validateUrl(e.target.value);
              }}
              placeholder="https://example.com/software-release.zip"
              className="flex-1 min-w-0 px-4 py-3 rounded-xl border border-surface-border bg-surface-secondary text-content-primary placeholder:text-content-muted font-mono text-[13px] focus:outline-none focus:ring-2 focus:ring-brand-teal dark:focus:ring-accent-primary"
            />
            <Button
              variant="chip"
              size="md"
              onClick={() => void handlePaste()}
              className="px-5 py-3 text-sm shrink-0"
              title="Paste from Clipboard"
            >
              <Clipboard size={16} />
              <span>Paste</span>
            </Button>
          </div>

          {urlError && (
            <div id="new-download-url-error" role="alert" className="flex items-center space-x-1.5 text-xs text-status-danger">
              <AlertCircle size={13} />
              <span>{urlError}</span>
            </div>
          )}
        </div>

        {/* Destination & Custom Filename */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="flex flex-col gap-2">
            <label htmlFor="new-download-dest" className="text-sm font-semibold text-content-primary">
              Save Destination
            </label>
            <div className="flex items-center gap-2.5">
              <input
                id="new-download-dest"
                type="text"
                value={destination}
                onChange={(e) => {
                  setHasEditedDestination(true);
                  setDestination(e.target.value);
                }}
                className="flex-1 min-w-0 px-4 py-3 rounded-xl border border-surface-border bg-surface-secondary text-content-primary font-mono text-[13px] focus:outline-none focus:ring-2 focus:ring-brand-teal dark:focus:ring-accent-primary"
              />
              <button
                type="button"
                onClick={() => void handleBrowseDestination()}
                aria-label="Choose destination folder"
                title="Browse Directory"
                className="w-11 h-11 rounded-full bg-surface-hover text-content-primary flex items-center justify-center hover:opacity-90 shrink-0 transition-opacity dh-focus-ring"
              >
                <FolderOpen size={18} />
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <label htmlFor="new-download-filename" className="text-sm font-semibold text-content-primary">
              Custom Filename (Optional)
            </label>
            <input
              id="new-download-filename"
              type="text"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              placeholder="Derived from the URL if empty"
              className="w-full px-4 py-3 rounded-xl border border-surface-border bg-surface-secondary text-content-primary placeholder:text-content-muted text-sm focus:outline-none focus:ring-2 focus:ring-brand-teal dark:focus:ring-accent-primary"
            />
          </div>
        </div>

        {/* Category Selection */}
        <div className="flex flex-col gap-3">
          <span className="text-sm font-semibold text-content-primary">Category</span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const isSelected = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setCategory(cat.id)}
                  className={`flex items-center gap-2.5 px-4 py-3 rounded-2xl text-sm font-semibold transition-colors dh-focus-ring ${
                    isSelected
                      ? 'bg-pastel-aqua text-pastel-on-aqua'
                      : 'bg-surface-secondary text-content-muted hover:bg-surface-hover hover:text-content-primary'
                  }`}
                >
                  <Icon size={18} />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Advanced Options Link + Expandable Panel */}
        <div className="pt-4 border-t border-surface-border space-y-4">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              aria-expanded={showAdvanced}
              aria-controls="new-download-advanced"
              className="inline-flex items-center gap-2 text-sm font-semibold text-brand-teal dark:text-accent-primary hover:underline"
            >
              <Sliders size={16} />
              <span>{showAdvanced ? 'Hide Advanced Options' : 'Show Advanced Options'}</span>
            </button>
            <span className="font-mono text-[13px] text-content-muted">
              Default: {maxConnections} streams
            </span>
          </div>

          {showAdvanced && (
            <div id="new-download-advanced" className="p-4 rounded-2xl bg-surface-secondary border border-surface-border grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="space-y-1.5">
                <label htmlFor="new-download-connections" className="text-content-muted font-semibold">
                  Max Connections / Streams
                </label>
                <select
                  id="new-download-connections"
                  value={maxConnections}
                  onChange={(e) => setMaxConnections(Number(e.target.value))}
                  className="w-full px-3.5 py-2 rounded-xl bg-surface-card border border-surface-border text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-teal"
                >
                  <option value={1}>1 stream (Sequential)</option>
                  <option value={4}>4 streams</option>
                  <option value={5}>5 streams (Balanced)</option>
                  <option value={8}>8 streams</option>
                  <option value={16}>16 streams (High Acceleration)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="new-download-speed" className="text-content-muted font-semibold">Max Speed Limit</label>
                <select
                  id="new-download-speed"
                  value={maxSpeedLimit}
                  onChange={(e) => setMaxSpeedLimit(Number(e.target.value))}
                  className="w-full px-3.5 py-2 rounded-xl bg-surface-card border border-surface-border text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-teal"
                >
                  <option value={0}>Unlimited</option>
                  <option value={1024}>1 MB/s</option>
                  <option value={5120}>5 MB/s</option>
                  <option value={10240}>10 MB/s</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="new-download-retries" className="text-content-muted font-semibold">Retry Attempts</label>
                <select
                  id="new-download-retries"
                  value={maxRetries}
                  onChange={(e) => setMaxRetries(Number(e.target.value))}
                  className="w-full px-3.5 py-2 rounded-xl bg-surface-card border border-surface-border text-content-primary focus:outline-none focus:ring-2 focus:ring-brand-teal"
                >
                  <option value={1}>1 attempt</option>
                  <option value={3}>3 attempts (Recommended)</option>
                  <option value={5}>5 attempts</option>
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={openSchedule}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-surface-secondary text-content-primary text-sm font-semibold hover:bg-surface-hover transition-colors disabled:opacity-50 dh-focus-ring"
          >
            <Clock size={17} />
            <span>Schedule for Later</span>
          </button>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleSubmit(false)}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-surface-hover text-content-primary text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-50 dh-focus-ring"
            >
              <ListPlus size={17} />
              <span>Add to Queue</span>
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => void handleSubmit(true)}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-accent-primary text-accent-primary-contrast text-sm font-semibold hover:bg-accent-primary-hover transition-colors disabled:opacity-50 dh-focus-ring"
            >
              <Play size={16} className="fill-current" />
              <span>{isSubmitting ? 'Dispatching...' : 'Start Download'}</span>
            </button>
          </div>
        </div>
      </section>
      <Modal
        isOpen={showSchedule}
        onClose={() => setShowSchedule(false)}
        title="Schedule Download"
        subtitle="Your source, destination, category and advanced options will be saved."
        disableClose={isSubmitting}
      >
        <form onSubmit={(event) => void handleSchedule(event)} className="p-6 space-y-5">
          <p className="text-xs text-content-muted break-all">{filename || url}</p>
          <div className="space-y-2">
            <label htmlFor="new-download-schedule-time" className="block text-sm font-semibold">Start date and time</label>
            <input
              id="new-download-schedule-time"
              type="datetime-local"
              required
              value={scheduleTime}
              onChange={(event) => setScheduleTime(event.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-surface-border bg-surface-secondary text-content-primary"
            />
            <p className="text-xs text-content-muted">Local time. DownloadHub must be running or minimized to the tray.</p>
          </div>
          {scheduleError && <p role="alert" className="text-sm text-status-danger">{scheduleError}</p>}
          <div className="flex justify-end gap-3">
            <Button disabled={isSubmitting} onClick={() => setShowSchedule(false)}>Back</Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              <Clock size={16} />{isSubmitting ? 'Saving...' : 'Save Schedule'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
