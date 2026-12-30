import React from 'react';
import { ArrowDown, ArrowUp, Activity, HardDrive, CheckCircle2, Gauge } from 'lucide-react';
import { useAppStatusStore } from '../../store/useAppStatusStore';
import { useBandwidthStore } from '../../store/useBandwidthStore';
import { formatBytes, formatSpeed } from '../../utils/format';

export const StatusBar: React.FC = () => {
  const {
    engineStatus,
    storageInfo,
    activeDownloadsCount,
    currentDownloadSpeedBytes,
    currentUploadSpeedBytes,
    appVersion,
  } = useAppStatusStore();
  const { profiles, activeProfileId, activateProfile } = useBandwidthStore();

  return (
    <footer className="h-7 w-full bg-surface-shell border-t border-surface-border flex items-center justify-between px-3.5 text-[11px] text-content-muted select-none z-30 font-sans shrink-0 gap-3">
      {/* Left side: Engine status & Active downloads */}
      <div className="flex items-center space-x-3 min-w-0">
        <div className="flex items-center space-x-1.5 shrink-0">
          <span
            className={`w-2 h-2 rounded-full ${
              engineStatus.connected
                ? 'bg-emerald-600 dark:bg-accent-secondary animate-pulse'
                : 'bg-status-danger'
            }`}
          />
          <span className="font-semibold text-content-primary">
            {engineStatus.connected ? 'Engine Ready' : 'Engine Offline'}
          </span>
          <span className="text-[10px] text-content-muted font-mono hidden md:inline">
            ({engineStatus.version})
          </span>
        </div>

        <div className="h-3 w-px bg-surface-border shrink-0" />

        <div className="flex items-center space-x-1 shrink-0">
          <Activity size={12} className="text-brand-teal dark:text-accent-primary" />
          <span>Active Tasks:</span>
          <span className="font-semibold text-content-primary font-mono-numbers">
            {activeDownloadsCount}
          </span>
        </div>
      </div>

      {/* Center: Live download and upload speed */}
      <div className="flex items-center space-x-4 shrink-0">
        <div className="flex items-center space-x-1 text-brand-teal dark:text-accent-primary">
          <ArrowDown size={12} className="stroke-[2.5]" />
          <span className="font-mono-numbers font-semibold">
            {formatSpeed(currentDownloadSpeedBytes)}
          </span>
        </div>
        <div className="flex items-center space-x-1 text-emerald-700 dark:text-accent-secondary">
          <ArrowUp size={12} className="stroke-[2.5]" />
          <span className="font-mono-numbers font-semibold">
            {formatSpeed(currentUploadSpeedBytes)}
          </span>
        </div>
      </div>

      {/* Right side: Bandwidth profile, Storage space & Version */}
      <div className="flex items-center space-x-3 min-w-0">
        {profiles.length > 0 && (
          <div className="flex items-center space-x-1.5 min-w-0" title="Active Bandwidth Profile">
            <Gauge size={12} className="text-brand-teal dark:text-accent-primary shrink-0" />
            <select
              aria-label="Quick Bandwidth Profile"
              value={activeProfileId}
              onChange={(e) => {
                void activateProfile(e.target.value);
              }}
              className="bg-transparent text-[11px] font-medium text-content-primary focus:outline-none cursor-pointer max-w-[175px] truncate"
            >
              {profiles.map((p) => (
                <option
                  key={p.id}
                  value={p.id}
                  className="bg-surface-card text-content-primary"
                >
                  {p.name} ({p.maxDownloadKbps > 0 ? `${p.maxDownloadKbps} KB/s` : 'Unlimited'})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="h-3 w-px bg-surface-border hidden sm:block" />

        <div
          className="hidden sm:flex items-center space-x-1.5 shrink-0"
          title={`Downloads directory: ${storageInfo.downloadDir}`}
        >
          <HardDrive size={12} className="text-content-muted" />
          <span>Free:</span>
          <span className="font-mono-numbers font-medium text-content-primary">
            {formatBytes(storageInfo.freeSpaceBytes)}
          </span>
        </div>

        <div className="h-3 w-px bg-surface-border shrink-0" />

        <div className="flex items-center space-x-1 shrink-0">
          <CheckCircle2 size={11} className="text-emerald-600 dark:text-accent-secondary" />
          <span className="font-mono text-[10px] text-content-muted">v{appVersion}</span>
        </div>
      </div>
    </footer>
  );
};
