import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Save,
  User,
} from 'lucide-react';
import { useAppStatusStore } from '../../store/useAppStatusStore';
import { useDownloadsStore } from '../../store/useDownloadsStore';
import { formatBytes } from '../../utils/format';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';

export const AccountPage: React.FC = () => {
  const { totalDownloadedBytes, completedDownloadsCount, fetchInitialData, setProfile } =
    useAppStatusStore();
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
          setProfile(profile);
        })
        .catch(() => {});
    }
  }, [setProfile]);

  const handleSaveProfile = async () => {
    setErrorNotice(null);
    const trimmedName = displayName.trim();
    const trimmedSeed =
      avatarSeed.trim().toUpperCase() || trimmedName.charAt(0).toUpperCase() || 'D';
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
        setProfile(updated);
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
      <PageHeader
        title="Local Profile"
        description="Manage your offline profile, usage statistics, and local database settings."
        icon={<User size={20} />}
      />

      {errorNotice && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-status-danger/12 border border-status-danger/35 text-status-danger text-xs flex items-center space-x-2"
        >
          <AlertCircle size={16} />
          <span>{errorNotice}</span>
        </div>
      )}

      {savedNotice && (
        <div className="p-3.5 rounded-xl bg-accent-secondary/12 border border-accent-secondary/35 text-accent-secondary text-xs flex items-center space-x-2">
          <CheckCircle2 size={16} />
          <span>{savedNotice}</span>
        </div>
      )}

      <Card className="p-6 space-y-5">
        <div className="flex items-center space-x-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-accent-primary to-accent-secondary flex items-center justify-center text-accent-primary-contrast font-bold text-2xl shadow-lg shadow-accent-primary/20 shrink-0">
            {(avatarSeed || 'D').charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-content-primary truncate">{displayName}</h2>
              <Badge tone="secondary">
                <ShieldCheck size={11} />
                <span>Offline / Local Only</span>
              </Badge>
            </div>
            <p className="text-xs text-content-muted mt-0.5">
              No cloud synchronization • Complete local privacy
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-content-primary">Display Name</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs text-content-primary focus:outline-none focus:border-accent-primary"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-content-primary">
              Avatar Letter / Monogram
            </label>
            <input
              type="text"
              maxLength={2}
              value={avatarSeed}
              onChange={(e) => setAvatarSeed(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs text-content-primary focus:outline-none focus:border-accent-primary uppercase font-mono"
            />
          </div>
        </div>

        <div className="pt-2 flex justify-end">
          <Button
            variant="primary"
            size="md"
            disabled={isSaving}
            onClick={() => void handleSaveProfile()}
          >
            <Save size={14} className="stroke-[2.5]" />
            <span>{isSaving ? 'Saving...' : 'Save Profile'}</span>
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <Card className="p-4">
          <div className="text-[11px] text-content-muted font-medium">All-time Bandwidth</div>
          <div className="text-lg font-bold text-content-primary font-mono mt-1">
            {formatBytes(totalDownloadedBytes)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] text-content-muted font-medium">Files Finished</div>
          <div className="text-lg font-bold text-accent-secondary font-mono mt-1">
            {completedDownloadsCount}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-[11px] text-content-muted font-medium">Account Mode</div>
          <div className="text-sm font-bold text-accent-primary mt-1">100% Local SQLite</div>
        </Card>
      </div>

      <Card className="p-6 space-y-4">
        <h3 className="text-sm font-bold text-content-primary">Data & Privacy Management</h3>
        <p className="text-xs text-content-muted leading-relaxed">
          You have full ownership of your data. The database file is located in your operating
          system application data folder and finished records can be cleared at any time without
          deleting downloaded files on disk.
        </p>
        {confirmClear ? (
          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => void handleClearHistory()}
              className="px-3.5 py-2 rounded-lg bg-red-500 text-white text-xs font-semibold hover:bg-red-600 transition-colors"
            >
              Confirm Clear History
            </button>
            <Button variant="secondary" size="md" onClick={() => setConfirmClear(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button variant="danger" size="md" onClick={() => setConfirmClear(true)}>
            <Trash2 size={14} />
            <span>Clear Download History</span>
          </Button>
        )}
      </Card>
    </div>
  );
};
