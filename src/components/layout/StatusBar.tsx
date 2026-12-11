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
    <footer className="h-7 w-full bg-background-dark-secondary dark:bg-[#0e172c] border-t border-background-dark-border dark:border-[#1F2E4A] flex items-center justify-between px-3 text-[11px] text-text-dark-muted select-none z-30 font-sans">
      {/* Left side: Engine status & Active downloads */}
      <div className="flex items-center space-x-4">
        {/* Engine status indicator */}
        <div className="flex items-center space-x-1.5">
          <span
            className={`w-2 h-2 rounded-full ${
              engineStatus.connected
                ? 'bg-accent-secondary animate-pulse'
                : 'bg-red-400'
            }`}
          />
          <span className="font-medium text-text-dark-primary dark:text-[#F3F6FC]">
            {engineStatus.connected ? 'Engine Ready' : 'Engine Offline'}
          </span>
          <span className="text-[10px] text-text-dark-muted/80 font-mono">
            ({engineStatus.version})
          </span>
        </div>

        <div className="h-3 w-px bg-background-dark-border dark:bg-[#1F2E4A]" />

        {/* Active downloads count */}
        <div className="flex items-center space-x-1">
          <Activity size={12} className="text-accent-primary" />
          <span>Active Tasks:</span>
          <span className="font-semibold text-text-dark-primary dark:text-[#F3F6FC] font-mono-numbers">
            {activeDownloadsCount}
          </span>
        </div>
      </div>

      {/* Center: Live download and upload speed */}
      <div className="flex items-center space-x-4">
        <div className="flex items-center space-x-1 text-accent-primary">
          <ArrowDown size={12} className="stroke-[2.5]" />
          <span className="font-mono-numbers font-medium">
            {formatSpeed(currentDownloadSpeedBytes)}
          </span>
        </div>
        <div className="flex items-center space-x-1 text-accent-secondary">
          <ArrowUp size={12} className="stroke-[2.5]" />
          <span className="font-mono-numbers font-medium">
            {formatSpeed(currentUploadSpeedBytes)}
          </span>
        </div>
      </div>

      {/* Right side: Bandwidth profile, Storage space & Version */}
      <div className="flex items-center space-x-4">
        {profiles.length > 0 && (
          <div className="flex items-center space-x-1.5" title="Active Bandwidth Profile">
            <Gauge size={12} className="text-accent-primary" />
            <select
              aria-label="Quick Bandwidth Profile"
              value={activeProfileId}
              onChange={(e) => {
                void activateProfile(e.target.value);
              }}
              className="bg-transparent text-[11px] font-medium text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none cursor-pointer"
            >
              {profiles.map((p) => (
                <option
                  key={p.id}
                  value={p.id}
                  className="bg-background-dark-card dark:bg-[#16243A] text-text-dark-primary dark:text-[#F3F6FC]"
                >
                  {p.name} ({p.maxDownloadKbps > 0 ? `${p.maxDownloadKbps} KB/s` : 'Unlimited'})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="h-3 w-px bg-background-dark-border dark:bg-[#1F2E4A]" />

        <div className="flex items-center space-x-1.5" title={`Downloads directory: ${storageInfo.downloadDir}`}>
          <HardDrive size={12} className="text-text-dark-muted" />
          <span>Free:</span>
          <span className="font-mono-numbers font-medium text-text-dark-primary dark:text-[#F3F6FC]">
            {formatBytes(storageInfo.freeSpaceBytes)}
          </span>
        </div>

        <div className="h-3 w-px bg-background-dark-border dark:bg-[#1F2E4A]" />

        <div className="flex items-center space-x-1">
          <CheckCircle2 size={11} className="text-accent-secondary" />
          <span className="font-mono text-[10px] text-text-dark-muted">v{appVersion}</span>
        </div>
      </div>
    </footer>
  );
};
