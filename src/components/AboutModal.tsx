import React from 'react';
import { CloudDownload, ShieldCheck, Cpu, HardDrive } from 'lucide-react';
import { useNavStore } from '../store/useNavStore';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';

export const AboutModal: React.FC = () => {
  const { isAboutModalOpen, setAboutModalOpen } = useNavStore();

  return (
    <Modal
      isOpen={isAboutModalOpen}
      onClose={() => setAboutModalOpen(false)}
      title="About DownloadHub"
      ariaLabel="About DownloadHub"
      icon={
        <div className="w-8 h-8 rounded-full bg-brand-teal text-white flex items-center justify-center shrink-0">
          <CloudDownload size={16} />
        </div>
      }
      footer={
        <>
          <span className="text-[11px] text-content-muted">
            Open Source & Commercial Grade
          </span>
          <Button variant="primary" size="sm" onClick={() => setAboutModalOpen(false)}>
            Close
          </Button>
        </>
      }
    >
      <div className="p-6 space-y-4 text-xs">
        <div className="text-center pb-2">
          <h4 className="text-base font-bold text-content-primary">DownloadHub</h4>
          <p className="text-accent-secondary font-mono text-[11px] mt-0.5">
            Version 1.0.0 • Cross-Platform Desktop Edition
          </p>
          <p className="text-content-muted mt-2 text-xs leading-relaxed max-w-sm mx-auto">
            A high-performance, cross-platform desktop download manager built on Electron, aria2,
            and local SQLite storage.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5 pt-2">
          <div className="p-3 rounded-2xl bg-pastel-aqua text-pastel-on-aqua text-center">
            <Cpu size={16} className="mx-auto mb-1" />
            <div className="font-semibold text-[11px]">Core Stack</div>
            <div className="text-[10px] opacity-80">Electron + React</div>
          </div>
          <div className="p-3 rounded-2xl bg-pastel-lime text-pastel-on-lime text-center">
            <ShieldCheck size={16} className="mx-auto mb-1" />
            <div className="font-semibold text-[11px]">Security</div>
            <div className="text-[10px] opacity-80">Sandboxed IPC</div>
          </div>
          <div className="p-3 rounded-2xl bg-pastel-lavender text-pastel-on-lavender text-center">
            <HardDrive size={16} className="mx-auto mb-1" />
            <div className="font-semibold text-[11px]">Storage</div>
            <div className="text-[10px] opacity-80">Local SQLite DB</div>
          </div>
        </div>

        <div className="rounded-xl bg-surface-secondary p-3.5 border border-surface-border space-y-1.5 text-content-muted">
          <div className="flex justify-between gap-2">
            <span>Primary Engine:</span>
            <span className="font-mono text-content-primary">aria2c (Multi-connection)</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Platform Target:</span>
            <span className="font-mono text-content-primary">Linux & Windows</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Account Model:</span>
            <span className="font-mono text-content-primary">100% Local & Offline</span>
          </div>
        </div>
      </div>
    </Modal>
  );
};
