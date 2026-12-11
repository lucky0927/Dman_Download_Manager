import React, { useEffect, useState } from 'react';
import {
  Clipboard,
  FolderOpen,
  Sliders,
  Play,
  Clock,
  Layers,
  Film,
  Music,
  Image,
  FileText,
  Package,
  Gamepad2,
  Archive,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useAppStatusStore } from '../../store/useAppStatusStore';
import { useDownloadsStore } from '../../store/useDownloadsStore';
import { useNavStore } from '../../store/useNavStore';
import type { MediaCategory } from '../../types';

export const NewDownloadPage: React.FC = () => {
  const { storageInfo } = useAppStatusStore();
  const { addDownload } = useDownloadsStore();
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

  useEffect(() => {
    if (!hasEditedDestination && storageInfo.downloadDir) {
      setDestination(storageInfo.downloadDir);
    }
  }, [storageInfo.downloadDir, hasEditedDestination]);

  const categories: { id: MediaCategory; label: string; icon: React.ElementType }[] = [
    { id: 'videos', label: 'Videos', icon: Film },
    { id: 'audio', label: 'Audio', icon: Music },
    { id: 'images', label: 'Images', icon: Image },
    { id: 'documents', label: 'Documents', icon: FileText },
    { id: 'software', label: 'Software', icon: Package },
    { id: 'games', label: 'Games', icon: Gamepad2 },
    { id: 'archives', label: 'Archives', icon: Archive },
    { id: 'other', label: 'Other', icon: Layers },
  ];

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrl(text.trim());
        validateUrl(text.trim());
      }
    } catch {
      // Clipboard unavailable
    }
  };

  const handleBrowseDestination = async () => {
    if (!window.electronAPI) return;
    const selected = await window.electronAPI.selectDirectory();
    if (selected) {
      setHasEditedDestination(true);
      setDestination(selected);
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

  const handleSubmit = async (startImmediately: boolean) => {
    setSubmitError(null);
    if (!validateUrl(url)) return;

    setIsSubmitting(true);
    try {
      const record = await addDownload({
        url: url.trim(),
        destination: destination.trim() || undefined,
        filename: filename.trim() || undefined,
        category,
        maxConnections,
        maxSpeedLimitKbps: maxSpeedLimit,
        maxRetries,
        startImmediately,
      });

      setSuccessNotice(
        startImmediately
          ? `Download "${record?.name || 'task'}" started and synced with aria2.`
          : `Download "${record?.name || 'task'}" added to queue.`
      );

      setUrl('');
      setFilename('');
      setTimeout(() => {
        setSuccessNotice(null);
        setActiveSection('dashboard');
      }, 900);
    } catch (err) {
      setSubmitError((err as Error).message || 'Failed to schedule download.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="pb-3 border-b border-background-dark-border dark:border-[#1F2E4A]">
        <h1 className="text-2xl font-bold tracking-tight text-text-dark-primary dark:text-[#F3F6FC]">
          New Download
        </h1>
        <p className="text-xs text-text-dark-muted mt-1">
          Add a direct link, media URL, or file download to execute immediately or queue.
        </p>
      </div>

      {successNotice && (
        <div className="p-4 rounded-xl bg-accent-secondary/15 border border-accent-secondary/40 text-accent-secondary text-xs flex items-center space-x-2.5 animate-in fade-in duration-200">
          <CheckCircle2 size={16} className="flex-shrink-0" />
          <span>{successNotice}</span>
        </div>
      )}

      {submitError && (
        <div className="p-4 rounded-xl bg-red-500/15 border border-red-500/40 text-red-400 text-xs flex items-center space-x-2.5">
          <AlertCircle size={16} className="flex-shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      <div className="p-6 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] shadow-sm space-y-5">
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-text-dark-primary dark:text-[#F3F6FC] flex items-center justify-between">
            <span>Download Source URL *</span>
            <span className="text-[11px] text-text-dark-muted font-normal">HTTP / HTTPS / FTP</span>
          </label>
          <div className="flex space-x-2">
            <input
              type="text"
              value={url}
              onChange={(e) => {
                setUrl(e.target.value);
                if (urlError) validateUrl(e.target.value);
              }}
              placeholder="https://example.com/software-release.zip"
              className="flex-1 px-3.5 py-2.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none focus:border-accent-primary transition-colors font-mono"
            />
            <button
              type="button"
              onClick={handlePaste}
              className="px-3.5 py-2.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs font-medium text-text-dark-primary dark:text-[#F3F6FC] hover:bg-background-dark-hover flex items-center space-x-1.5 transition-colors"
              title="Paste from Clipboard"
            >
              <Clipboard size={14} />
              <span>Paste</span>
            </button>
          </div>
          {urlError && (
            <div className="flex items-center space-x-1.5 text-xs text-red-400 mt-1">
              <AlertCircle size={13} />
              <span>{urlError}</span>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-text-dark-primary dark:text-[#F3F6FC]">
              Save Destination
            </label>
            <div className="flex space-x-2">
              <input
                type="text"
                value={destination}
                onChange={(e) => {
                  setHasEditedDestination(true);
                  setDestination(e.target.value);
                }}
                className="flex-1 px-3.5 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none focus:border-accent-primary font-mono"
              />
              <button
                type="button"
                onClick={handleBrowseDestination}
                className="p-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-text-dark-muted hover:text-text-dark-primary hover:bg-background-dark-hover"
                title="Browse Directory"
              >
                <FolderOpen size={16} />
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-text-dark-primary dark:text-[#F3F6FC]">
              Custom Filename (Optional)
            </label>
            <input
              type="text"
              value={filename}
              onChange={(e) => setFilename(e.target.value)}
              placeholder="Auto-detected from server header if empty"
              className="w-full px-3.5 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none focus:border-accent-primary font-mono"
            />
          </div>
        </div>

        <div className="space-y-2 pt-1">
          <label className="text-xs font-semibold text-text-dark-primary dark:text-[#F3F6FC]">
            Category
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {categories.map((cat) => {
              const Icon = cat.icon;
              const isSelected = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`flex items-center space-x-2 px-3 py-2 rounded-lg border text-xs font-medium transition-all ${
                    isSelected
                      ? 'bg-accent-primary/15 border-accent-primary text-accent-primary'
                      : 'bg-background-dark-secondary dark:bg-[#111C32] border-background-dark-border dark:border-[#1F2E4A] text-text-dark-muted hover:text-text-dark-primary'
                  }`}
                >
                  <Icon size={14} />
                  <span>{cat.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-2 border-t border-background-dark-border dark:border-[#1F2E4A]">
          <button
            type="button"
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="flex items-center space-x-2 text-xs font-semibold text-accent-primary hover:underline"
          >
            <Sliders size={14} />
            <span>{showAdvanced ? 'Hide Advanced Options' : 'Show Advanced Options'}</span>
          </button>

          {showAdvanced && (
            <div className="mt-4 p-4 rounded-lg bg-background-dark-secondary/60 dark:bg-[#111C32]/60 border border-background-dark-border dark:border-[#1F2E4A] grid grid-cols-1 md:grid-cols-3 gap-4 text-xs animate-in fade-in duration-150">
              <div className="space-y-1">
                <label className="text-text-dark-muted font-medium">Max Connections / Streams</label>
                <select
                  value={maxConnections}
                  onChange={(e) => setMaxConnections(Number(e.target.value))}
                  className="w-full px-3 py-1.5 rounded-lg bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none"
                >
                  <option value={1}>1 stream (Sequential)</option>
                  <option value={4}>4 streams</option>
                  <option value={5}>5 streams (Balanced)</option>
                  <option value={8}>8 streams</option>
                  <option value={16}>16 streams (High Acceleration)</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-text-dark-muted font-medium">Max Speed Limit</label>
                <select
                  value={maxSpeedLimit}
                  onChange={(e) => setMaxSpeedLimit(Number(e.target.value))}
                  className="w-full px-3 py-1.5 rounded-lg bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none"
                >
                  <option value={0}>Unlimited</option>
                  <option value={1024}>1 MB/s</option>
                  <option value={5120}>5 MB/s</option>
                  <option value={10240}>10 MB/s</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-text-dark-muted font-medium">Retry Attempts</label>
                <select
                  value={maxRetries}
                  onChange={(e) => setMaxRetries(Number(e.target.value))}
                  className="w-full px-3 py-1.5 rounded-lg bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none"
                >
                  <option value={1}>1 attempt</option>
                  <option value={3}>3 attempts (Recommended)</option>
                  <option value={5}>5 attempts</option>
                </select>
              </div>
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-background-dark-border dark:border-[#1F2E4A] flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => setActiveSection('scheduler')}
            className="flex items-center space-x-2 px-3.5 py-2.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs font-medium text-accent-primary hover:border-accent-primary/60 transition-colors"
          >
            <Clock size={14} />
            <span>Schedule for Later</span>
          </button>
          <div className="flex items-center space-x-3">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => void handleSubmit(false)}
            className="flex items-center space-x-2 px-4 py-2.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs font-semibold text-text-dark-primary dark:text-[#F3F6FC] hover:bg-background-dark-hover transition-colors disabled:opacity-50"
          >
            <Clock size={14} />
            <span>Add to Queue</span>
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => void handleSubmit(true)}
            className="flex items-center space-x-2 px-5 py-2.5 rounded-lg bg-accent-primary text-[#0B1326] text-xs font-semibold shadow-md shadow-accent-primary/20 hover:bg-accent-primary-hover active:scale-98 transition-all disabled:opacity-50"
          >
            <Play size={14} className="stroke-[2.5]" />
            <span>{isSubmitting ? 'Dispatching...' : 'Start Download'}</span>
          </button>
          </div>
        </div>
      </div>
    </div>
  );
};
