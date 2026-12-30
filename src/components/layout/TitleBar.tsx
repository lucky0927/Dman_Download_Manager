import React, { useState, useEffect } from 'react';
import { Minus, Square, Copy, X, CloudDownload } from 'lucide-react';
import { useAppStatusStore } from '../../store/useAppStatusStore';

export const TitleBar: React.FC = () => {
  const [isMaximized, setIsMaximized] = useState(false);
  const { appVersion } = useAppStatusStore();

  useEffect(() => {
    if (window.electronAPI) {
      window.electronAPI.isMaximized().then(setIsMaximized).catch(() => {});
    }
  }, []);

  const handleMinimize = () => {
    window.electronAPI?.minimize().catch(() => {});
  };

  const handleMaximize = async () => {
    if (window.electronAPI) {
      await window.electronAPI.maximize().catch(() => {});
      const max = await window.electronAPI.isMaximized().catch(() => false);
      setIsMaximized(max);
    }
  };

  const handleClose = () => {
    window.electronAPI?.close().catch(() => {});
  };

  return (
    <header className="h-8 w-full bg-surface-shell border-b border-surface-border flex items-center justify-between px-3.5 drag-region select-none text-content-primary z-50 shrink-0">
      <div className="flex items-center space-x-2 no-drag-region">
        <div className="w-5 h-5 rounded-full bg-brand-teal text-white flex items-center justify-center">
          <CloudDownload size={12} />
        </div>
        <span className="text-xs font-bold tracking-tight text-content-primary">
          DownloadHub
        </span>
        <span className="text-[10px] px-2 py-0.2 rounded-full bg-surface-card border border-surface-border text-content-muted font-mono">
          v{appVersion}
        </span>
      </div>

      <div className="flex-1 text-center pointer-events-none hidden sm:block">
        <span className="text-[11px] text-content-muted font-medium">
          Desktop Download Manager
        </span>
      </div>

      <div className="flex items-center space-x-1 no-drag-region">
        <button
          type="button"
          onClick={handleMinimize}
          className="w-7 h-6 rounded-full flex items-center justify-center text-content-muted hover:text-content-primary hover:bg-surface-hover transition-colors dh-focus-ring"
          title="Minimize"
          aria-label="Minimize"
        >
          <Minus size={13} />
        </button>
        <button
          type="button"
          onClick={() => void handleMaximize()}
          className="w-7 h-6 rounded-full flex items-center justify-center text-content-muted hover:text-content-primary hover:bg-surface-hover transition-colors dh-focus-ring"
          title={isMaximized ? 'Restore' : 'Maximize'}
          aria-label="Maximize"
        >
          {isMaximized ? <Copy size={11} /> : <Square size={11} />}
        </button>
        <button
          type="button"
          onClick={handleClose}
          className="w-7 h-6 rounded-full flex items-center justify-center text-content-muted hover:text-white hover:bg-red-500/90 transition-colors dh-focus-ring"
          title="Close"
          aria-label="Close"
        >
          <X size={13} />
        </button>
      </div>
    </header>
  );
};
