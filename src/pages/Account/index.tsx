import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Save,
} from 'lucide-react';
import { useAppStatusStore } from '../../store/useAppStatusStore';
import { useDownloadsStore } from '../../store/useDownloadsStore';
import { formatBytes } from '../../utils/format';

export const AccountPage: React.FC = () => {
  const { totalDownloadedBytes, completedDownloadsCount, fetchInitialData } = useAppStatusStore();
  const { clearHistory, initializeDownloads } = useDownloadsStore();

  const [displayName, setDisplayName] = useState('Local User');
  const [avatarSeed, setAvatarSeed] = useState('D');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (window.electronAPI) {
      window.electronAPI
        .getProfile()
        .then((profile) => {
          setDisplayName(profile.displayName || 'Local User');
          setAvatarSeed(profile.avatarSeed || 'D');
        })
        .catch(() => {});
    }
  }, []);

  const handleSaveProfile = async () => {
    setErrorNotice(null);
    const trimmedName = displayName.trim();
    const trimmedSeed = avatarSeed.trim().toUpperCase() || trimmedName.charAt(0).toUpperCase() || 'D';
    if (!trimmedName) {
      setErrorNotice('Display name cannot be empty.');
      return;
    }

    setIsSaving(true);
    try {
      if (window.electronAPI) {
        const updated = await window.electronAPI.saveProfile({
          displayName: trimmedName,
          avatarSeed: trimmedSeed.slice(0, 2),
        });
        setDisplayName(updated.displayName);
        setAvatarSeed(updated.avatarSeed);
      }
      setSavedNotice('Profile preferences saved to SQLite database.');
      setTimeout(() => setSavedNotice(null), 2500);
    } catch (err) {
      setErrorNotice((err as Error).message || 'Failed to save local profile.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleClearHistory = async () => {
    setErrorNotice(null);
    try {
      const removed = await clearHistory();
      await Promise.all([initializeDownloads(), fetchInitialData()]);
      setConfirmClear(false);
      setSavedNotice(`Cleared ${removed} finished download record(s) from SQLite history.`);
      setTimeout(() => setSavedNotice(null), 2500);
    } catch (err) {
      setErrorNotice((err as Error).message || 'Failed to clear download history.');
    }
  };

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="pb-3 border-b border-background-dark-border dark:border-[#1F2E4A]">
        <h1 className="text-2xl font-bold tracking-tight text-text-dark-primary dark:text-[#F3F6FC]">
          Local Profile
        </h1>
        <p className="text-xs text-text-dark-muted mt-1">
          Manage your offline profile, usage statistics, and local database settings.
        </p>
      </div>

      {errorNotice && (
        <div className="p-3.5 rounded-xl bg-red-500/15 border border-red-500/40 text-red-400 text-xs flex items-center space-x-2">
          <AlertCircle size={16} />
          <span>{errorNotice}</span>
        </div>
      )}

      {savedNotice && (
        <div className="p-3.5 rounded-xl bg-accent-secondary/15 border border-accent-secondary/40 text-accent-secondary text-xs flex items-center space-x-2 animate-in fade-in duration-200">
          <CheckCircle2 size={16} />
          <span>{savedNotice}</span>
        </div>
      )}

      <div className="p-6 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] shadow-sm space-y-5">
        <div className="flex items-center space-x-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-accent-primary to-accent-secondary flex items-center justify-center text-[#0B1326] font-bold text-2xl shadow-lg shadow-accent-primary/20">
            {(avatarSeed || 'D').charAt(0).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-base font-bold text-text-dark-primary dark:text-[#F3F6FC]">
                {displayName}
              </h2>
              <span className="flex items-center space-x-1 px-2 py-0.5 rounded-full bg-accent-secondary/15 text-accent-secondary border border-accent-secondary/30 text-[10px] font-mono">
                <ShieldCheck size={11} />
                <span>Offline / Local Only</span>
              </span>
            </div>
            <p className="text-xs text-text-dark-muted mt-0.5">
              No cloud synchronization • Complete local privacy
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-text-dark-primary dark:text-[#F3F6FC]">
              Display Name
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none focus:border-accent-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-text-dark-primary dark:text-[#F3F6FC]">
              Avatar Letter / Monogram
            </label>
            <input
              type="text"
              maxLength={2}
              value={avatarSeed}
              onChange={(e) => setAvatarSeed(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none focus:border-accent-primary uppercase font-mono"
            />
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSaveProfile()}
            className="flex items-center space-x-1.5 px-4 py-2 rounded-lg bg-accent-primary text-[#0B1326] font-semibold text-xs shadow-md shadow-accent-primary/20 hover:bg-accent-primary-hover transition-colors disabled:opacity-50"
          >
            <Save size={14} className="stroke-[2.5]" />
            <span>{isSaving ? 'Saving...' : 'Save Profile'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <div className="p-4 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A]">
          <div className="text-[11px] text-text-dark-muted font-medium">All-time Bandwidth</div>
          <div className="text-lg font-bold text-text-dark-primary dark:text-[#F3F6FC] font-mono mt-1">
            {formatBytes(totalDownloadedBytes)}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A]">
          <div className="text-[11px] text-text-dark-muted font-medium">Files Finished</div>
          <div className="text-lg font-bold text-accent-secondary font-mono mt-1">
            {completedDownloadsCount}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A]">
          <div className="text-[11px] text-text-dark-muted font-medium">Account Mode</div>
          <div className="text-sm font-bold text-accent-primary mt-1">
            100% Local SQLite
          </div>
        </div>
      </div>

      <div className="p-6 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] space-y-4">
        <h3 className="text-sm font-bold text-text-dark-primary dark:text-[#F3F6FC]">
          Data & Privacy Management
        </h3>
        <p className="text-xs text-text-dark-muted leading-relaxed">
          You have full ownership of your data. The database file is located in your operating system application data folder and finished records can be cleared at any time without deleting downloaded files on disk.
        </p>
        {confirmClear ? (
          <div className="flex items-center space-x-2">
            <button
              onClick={() => void handleClearHistory()}
              className="px-3.5 py-2 rounded-lg bg-red-500 text-white text-xs font-semibold hover:bg-red-600 transition-colors"
            >
              Confirm Clear History
            </button>
            <button
              onClick={() => setConfirmClear(false)}
              className="px-3.5 py-2 rounded-lg bg-background-dark-secondary text-text-dark-muted text-xs hover:text-text-dark-primary transition-colors"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            onClick={() => setConfirmClear(true)}
            className="flex items-center space-x-2 px-3.5 py-2 rounded-lg bg-red-500/10 text-red-400 border border-red-500/30 text-xs font-semibold hover:bg-red-500/20 transition-colors"
          >
            <Trash2 size={14} />
            <span>Clear Download History</span>
          </button>
        )}
      </div>
    </div>
  );
};
