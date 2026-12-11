import React, { useState, useEffect } from 'react';
import { Minus, Square, Copy, X, Download } from 'lucide-react';

export const TitleBar: React.FC = () => {
  const [isMaximized, setIsMaximized] = useState(false);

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
    <header className="h-9 w-full bg-background-dark-secondary dark:bg-[#0e172c] border-b border-background-dark-border dark:border-[#1F2E4A] flex items-center justify-between px-3 drag-region select-none text-text-dark-primary z-50">
      {/* Brand icon & title */}
      <div className="flex items-center space-x-2 no-drag-region">
        <div className="w-5 h-5 rounded bg-accent-primary flex items-center justify-center text-background-dark font-bold text-xs shadow-sm shadow-accent-primary/30">
          <Download size={13} className="text-[#0B1326] stroke-[2.5]" />
        </div>
        <span className="text-xs font-semibold tracking-wide text-text-dark-primary dark:text-[#F3F6FC] font-sans">
          DownloadHub
        </span>
        <span className="text-[10px] px-1.5 py-0.5 rounded bg-background-dark-card border border-background-dark-border text-accent-secondary font-mono">
          v1.0.0
        </span>
      </div>

      {/* Drag center spacer */}
      <div className="flex-1 text-center pointer-events-none">
        <span className="text-[11px] text-text-dark-muted font-medium opacity-60">
          Advanced Desktop Download Manager
        </span>
      </div>

      {/* Window Controls */}
      <div className="flex items-center space-x-1 no-drag-region">
        <button
          onClick={handleMinimize}
          className="w-7 h-6 rounded flex items-center justify-center text-text-dark-muted hover:text-text-dark-primary hover:bg-background-dark-hover transition-colors"
          title="Minimize"
          aria-label="Minimize"
        >
          <Minus size={13} />
        </button>
        <button
          onClick={handleMaximize}
          className="w-7 h-6 rounded flex items-center justify-center text-text-dark-muted hover:text-text-dark-primary hover:bg-background-dark-hover transition-colors"
          title={isMaximized ? "Restore" : "Maximize"}
          aria-label="Maximize"
        >
          {isMaximized ? <Copy size={11} /> : <Square size={11} />}
        </button>
        <button
          onClick={handleClose}
          className="w-7 h-6 rounded flex items-center justify-center text-text-dark-muted hover:text-white hover:bg-red-500/80 transition-colors"
          title="Close"
          aria-label="Close"
        >
          <X size={14} />
        </button>
      </div>
    </header>
  );
};
