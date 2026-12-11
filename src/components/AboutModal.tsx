import React, { useEffect } from 'react';
import { Download, X, ShieldCheck, Cpu, HardDrive } from 'lucide-react';
import { useNavStore } from '../store/useNavStore';

export const AboutModal: React.FC = () => {
  const { isAboutModalOpen, setAboutModalOpen } = useNavStore();

  useEffect(() => {
    if (!isAboutModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAboutModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAboutModalOpen, setAboutModalOpen]);

  if (!isAboutModalOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="About DownloadHub"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          setAboutModalOpen(false);
        }
      }}
    >
      <div className="bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] rounded-xl shadow-2xl max-w-lg w-full overflow-hidden text-text-dark-primary dark:text-[#F3F6FC] animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-5 py-4 border-b border-background-dark-border dark:border-[#1F2E4A] flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-7 h-7 rounded-lg bg-accent-primary flex items-center justify-center text-[#0B1326] font-bold">
              <Download size={16} className="stroke-[2.5]" />
            </div>
            <h3 className="font-semibold text-sm">About DownloadHub</h3>
          </div>
          <button
            type="button"
            aria-label="Close About dialog"
            onClick={() => setAboutModalOpen(false)}
            className="p-1 rounded-md text-text-dark-muted hover:text-text-dark-primary hover:bg-background-dark-secondary transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4 text-xs">
          <div className="text-center pb-2">
            <h4 className="text-base font-bold text-text-dark-primary dark:text-[#F3F6FC]">
              DownloadHub
            </h4>
            <p className="text-accent-secondary font-mono text-[11px] mt-0.5">
              Version 1.0.0 • Cross-Platform Desktop Edition
            </p>
            <p className="text-text-dark-muted mt-2 text-xs leading-relaxed max-w-sm mx-auto">
              A high-performance, cross-platform desktop download manager inspired by the organizational layout and usability of Velox Downloader.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-2">
            <div className="p-2.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-center">
              <Cpu size={16} className="mx-auto text-accent-primary mb-1" />
              <div className="font-semibold text-[11px]">Core Stack</div>
              <div className="text-[10px] text-text-dark-muted">Electron + React</div>
            </div>
            <div className="p-2.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-center">
              <ShieldCheck size={16} className="mx-auto text-accent-secondary mb-1" />
              <div className="font-semibold text-[11px]">Security</div>
              <div className="text-[10px] text-text-dark-muted">Sandboxed IPC</div>
            </div>
            <div className="p-2.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-center">
              <HardDrive size={16} className="mx-auto text-accent-primary mb-1" />
              <div className="font-semibold text-[11px]">Storage</div>
              <div className="text-[10px] text-text-dark-muted">Local SQLite DB</div>
            </div>
          </div>

          <div className="rounded-lg bg-background-dark-secondary/60 dark:bg-[#111C32]/60 p-3 border border-background-dark-border dark:border-[#1F2E4A] space-y-1.5 text-text-dark-muted">
            <div className="flex justify-between">
              <span>Primary Engine:</span>
              <span className="font-mono text-text-dark-primary dark:text-[#F3F6FC]">aria2c (Multi-connection)</span>
            </div>
            <div className="flex justify-between">
              <span>Platform Target:</span>
              <span className="font-mono text-text-dark-primary dark:text-[#F3F6FC]">Linux & Windows</span>
            </div>
            <div className="flex justify-between">
              <span>Account Model:</span>
              <span className="font-mono text-text-dark-primary dark:text-[#F3F6FC]">100% Local & Offline</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-background-dark-border dark:border-[#1F2E4A] bg-background-dark-secondary/40 flex items-center justify-between">
          <span className="text-[10px] text-text-dark-muted">
            Open Source & Commercial Grade
          </span>
          <button
            onClick={() => setAboutModalOpen(false)}
            className="px-3.5 py-1.5 rounded-lg bg-accent-primary text-background-dark font-semibold text-xs hover:bg-accent-primary-hover transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
