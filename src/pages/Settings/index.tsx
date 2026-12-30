import React, { useState, useEffect } from 'react';
import {
  Settings as SettingsIcon,
  Moon,
  Sun,
  Laptop,
  FolderOpen,
  Sliders,
  Gauge,
  Bell,
  Globe,
  HardDrive,
  CheckCircle2,
  Save,
  Languages,
  Plus,
  Edit3,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import { useThemeStore } from '../../store/useThemeStore';
import { useAppStatusStore } from '../../store/useAppStatusStore';
import { useBandwidthStore } from '../../store/useBandwidthStore';
import { useToastStore } from '../../store/useToastStore';
import { formatBytes } from '../../utils/format';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { ProgressBar } from '../../components/ui/ProgressBar';
import type { BandwidthProfile } from '../../types';

export const SettingsPage: React.FC = () => {
  const { mode, setMode } = useThemeStore();
  const { storageInfo, fetchInitialData } = useAppStatusStore();
  const {
    profiles,
    activeProfileId,
    maxDownloadSpeedKbps,
    maxUploadSpeedKbps,
    trayStatus,
    fetchBandwidth,
    fetchTrayStatus,
    createProfile,
    updateProfile,
    deleteProfile,
    activateProfile,
  } = useBandwidthStore();
  const addToast = useToastStore((s) => s.addToast);

  const [activeTab, setActiveTab] = useState<
    'appearance' | 'downloads' | 'bandwidth' | 'browser' | 'notifications' | 'storage' | 'advanced'
  >('appearance');

  const [language, setLanguage] = useState<'en' | 'si'>('en');
  const [downloadDir, setDownloadDir] = useState(storageInfo.downloadDir);
  const [maxConcurrent, setMaxConcurrent] = useState(3);
  const [maxSpeed, setMaxSpeed] = useState(0);
  const [maxUploadSpeed, setMaxUploadSpeed] = useState(0);
  const [aria2BinaryPath, setAria2BinaryPath] = useState('');
  const [notifyComplete, setNotifyComplete] = useState(true);
  const [notifyFail, setNotifyFail] = useState(true);
  const [minimizeToTray, setMinimizeToTray] = useState(false);
  const [browserHomePage, setBrowserHomePage] = useState('https://archive.org');
  const [browserSearchEngine, setBrowserSearchEngine] = useState<'duckduckgo' | 'brave' | 'google'>('duckduckgo');
  const [savedNotice, setSavedNotice] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Custom bandwidth profile editor state
  const [editingProfileId, setEditingProfileId] = useState<string | null>(null);
  const [profileName, setProfileName] = useState('');
  const [profileDlKbps, setProfileDlKbps] = useState(2048);
  const [profileUlKbps, setProfileUlKbps] = useState(512);
  const [profileMaxConns, setProfileMaxConns] = useState(5);
  const [bandwidthError, setBandwidthError] = useState<string | null>(null);
  const [bandwidthNotice, setBandwidthNotice] = useState<string | null>(null);

  useEffect(() => {
    void fetchBandwidth();
    void fetchTrayStatus();
    if (window.electronAPI) {
      window.electronAPI
        .getSettings()
        .then((s) => {
          setLanguage(s.language || 'en');
          setDownloadDir(s.downloadDir || storageInfo.downloadDir);
          setMaxConcurrent(s.maxConcurrentDownloads || 3);
          setMaxSpeed(s.maxDownloadSpeedKbps || 0);
          setMaxUploadSpeed(s.maxUploadSpeedKbps ?? 0);
          setAria2BinaryPath(s.aria2BinaryPath || '');
          setNotifyComplete(s.notifyOnComplete ?? true);
          setNotifyFail(s.notifyOnFail ?? true);
          setMinimizeToTray(s.minimizeToTray ?? false);
          setBrowserHomePage(s.browserHomePage || 'https://archive.org');
          setBrowserSearchEngine(s.browserSearchEngine || 'duckduckgo');
        })
        .catch(() => {});
    }
  }, [storageInfo.downloadDir, fetchBandwidth, fetchTrayStatus]);

  useEffect(() => {
    setMaxSpeed(maxDownloadSpeedKbps);
    setMaxUploadSpeed(maxUploadSpeedKbps);
  }, [maxDownloadSpeedKbps, maxUploadSpeedKbps]);

  const handleBrowseDir = async () => {
    if (!window.electronAPI) return;
    const selected = await window.electronAPI.selectDirectory();
    if (selected) {
      setDownloadDir(selected);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    setSaveError(null);
    setSavedNotice(false);
    try {
      if (!window.electronAPI) throw new Error('Desktop settings service is unavailable.');
      const saved = await window.electronAPI.saveSettings({
        language, downloadDir, maxConcurrentDownloads: maxConcurrent,
        maxDownloadSpeedKbps: maxSpeed, maxUploadSpeedKbps: maxUploadSpeed,
        aria2BinaryPath, notifyOnComplete: notifyComplete, notifyOnFail: notifyFail,
        minimizeToTray, browserHomePage: browserHomePage.trim() || 'https://archive.org', browserSearchEngine,
      });
      if (!saved) throw new Error('Could not save preferences. Please try again.');
      await fetchInitialData();
      await fetchBandwidth();
      await fetchTrayStatus();
      setSavedNotice(true);
      addToast({ variant: 'success', title: 'Settings Saved', message: 'Preferences saved.' }, 2500);
    } catch (error) {
      setSaveError((error as Error).message || 'Could not save preferences.');
    } finally {
      setIsSaving(false);
    }
  };

  useEffect(() => {
    if (!savedNotice) return;
    const timer = setTimeout(() => setSavedNotice(false), 2000);
    return () => clearTimeout(timer);
  }, [savedNotice]);

  const resetProfileForm = () => {
    setEditingProfileId(null);
    setProfileName('');
    setProfileDlKbps(2048);
    setProfileUlKbps(512);
    setProfileMaxConns(5);
    setBandwidthError(null);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setBandwidthError(null);
    setBandwidthNotice(null);

    if (!profileName.trim()) {
      setBandwidthError('Profile name is required.');
      return;
    }

    try {
      if (editingProfileId) {
        await updateProfile(editingProfileId, {
          name: profileName.trim(),
          maxDownloadKbps: Math.max(0, Math.floor(profileDlKbps || 0)),
          maxUploadKbps: Math.max(0, Math.floor(profileUlKbps || 0)),
          maxConnections: Math.max(0, Math.min(16, Math.floor(profileMaxConns || 0))),
        });
        setBandwidthNotice(`Updated profile "${profileName.trim()}".`);
      } else {
        await createProfile({
          name: profileName.trim(),
          maxDownloadKbps: Math.max(0, Math.floor(profileDlKbps || 0)),
          maxUploadKbps: Math.max(0, Math.floor(profileUlKbps || 0)),
          maxConnections: Math.max(0, Math.min(16, Math.floor(profileMaxConns || 0))),
        });
        setBandwidthNotice(`Created custom profile "${profileName.trim()}".`);
      }
      resetProfileForm();
    } catch (err) {
      setBandwidthError((err as Error).message || 'Could not save bandwidth profile.');
    }
  };

  const startEditProfile = (p: BandwidthProfile) => {
    setEditingProfileId(p.id);
    setProfileName(p.name);
    setProfileDlKbps(p.maxDownloadKbps);
    setProfileUlKbps(p.maxUploadKbps);
    setProfileMaxConns(p.maxConnections);
    setBandwidthError(null);
  };

  const handleActivateProfile = async (p: BandwidthProfile) => {
    setBandwidthError(null);
    setBandwidthNotice(null);
    try {
      await activateProfile(p.id);
      setBandwidthNotice(`Activated "${p.name}" bandwidth profile.`);
    } catch (err) {
      setBandwidthError((err as Error).message || 'Could not activate profile.');
    }
  };

  const handleDeleteProfile = async (p: BandwidthProfile) => {
    setBandwidthError(null);
    setBandwidthNotice(null);
    try {
      await deleteProfile(p.id);
      if (editingProfileId === p.id) {
        resetProfileForm();
      }
      setBandwidthNotice(`Deleted profile "${p.name}".`);
    } catch (err) {
      setBandwidthError((err as Error).message || 'Could not delete profile.');
    }
  };

  const activeProfile = profiles.find((p) => p.id === activeProfileId) ?? profiles[0] ?? null;

  const storageUsedPercent =
    storageInfo.totalSpaceBytes > 0
      ? Math.min(
          100,
          Math.round(
            ((storageInfo.totalSpaceBytes - storageInfo.freeSpaceBytes) /
              storageInfo.totalSpaceBytes) *
              100
          )
        )
      : 0;

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      <PageHeader
        title="Settings"
        description="Configure appearance, network limits, storage destinations, and desktop behavior."
        icon={<SettingsIcon size={20} />}
        actions={
          <Button variant="primary" size="md" disabled={isSaving} onClick={() => void handleSave()}>
            <Save size={14} className="stroke-[2.5]" />
            <span>Save Changes</span>
          </Button>
        }
      />

      {saveError && <p role="alert" className="p-4 rounded-xl bg-pastel-rose text-pastel-on-rose text-sm">{saveError}</p>}

      {savedNotice && (
        <div className="p-3.5 rounded-xl bg-accent-secondary/12 border border-accent-secondary/35 text-accent-secondary text-xs flex items-center space-x-2">
          <CheckCircle2 size={16} />
          <span>Preferences saved successfully and persisted to SQLite database.</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <div className="space-y-1">
          {[
            { id: 'appearance', label: 'Appearance & UI', icon: Moon },
            { id: 'downloads', label: 'Download Engine', icon: Sliders },
            { id: 'bandwidth', label: 'Bandwidth & Speed', icon: Gauge },
            { id: 'browser', label: 'Built-in Browser', icon: Globe },
            { id: 'notifications', label: 'Notifications', icon: Bell },
            { id: 'storage', label: 'Storage & DB', icon: HardDrive },
            { id: 'advanced', label: 'Advanced & Tray', icon: SettingsIcon },
          ].map((tab) => {
            const Icon = tab.icon;
            const isCurrent = activeTab === tab.id;
            return (
              <button
                type="button"
                key={tab.id}
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`w-full flex items-center space-x-2.5 px-4 py-2.5 rounded-full text-xs font-semibold transition-all dh-focus-ring ${
                  isCurrent
                    ? 'bg-accent-primary text-accent-primary-contrast shadow-sm'
                    : 'text-content-muted hover:text-content-primary hover:bg-surface-card'
                }`}
              >
                <Icon size={15} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <Card className="md:col-span-3 p-6 space-y-6">
          {activeTab === 'appearance' && (
            <div className="space-y-5">
              <h3 className="text-sm font-bold text-content-primary pb-2 border-b border-surface-border">
                Appearance & Theme
              </h3>

              <div className="space-y-2.5">
                <label className="text-xs font-medium text-content-muted">Color Theme</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <button
                    type="button"
                    onClick={() => setMode('dark')}
                    className={`p-4 rounded-[18px] border flex flex-col items-center space-y-2 transition-all dh-focus-ring ${
                      mode === 'dark'
                        ? 'border-brand-teal dark:border-pastel-aqua bg-pastel-aqua/20 text-content-primary'
                        : 'border-surface-border bg-surface-secondary text-content-muted hover:text-content-primary'
                    }`}
                  >
                    <div className="w-full h-11 rounded-xl bg-[#111215] border border-[#2A2C34] p-2 flex items-center gap-1.5">
                      <div className="w-3 h-full rounded bg-[#16171B]" />
                      <div className="flex-1 space-y-1">
                        <div className="h-1.5 w-2/3 rounded bg-[#9FE5D9]" />
                        <div className="h-1.5 w-1/2 rounded bg-[#D3EE9E]/80" />
                      </div>
                    </div>
                    <Moon size={18} />
                    <span className="text-xs font-semibold">Dark Theme</span>
                    <span className="text-[10px] opacity-80">#111215 / #1C1D22</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMode('light')}
                    className={`p-4 rounded-[18px] border flex flex-col items-center space-y-2 transition-all dh-focus-ring ${
                      mode === 'light'
                        ? 'border-brand-teal dark:border-pastel-aqua bg-pastel-aqua/20 text-content-primary'
                        : 'border-surface-border bg-surface-secondary text-content-muted hover:text-content-primary'
                    }`}
                  >
                    <div className="w-full h-11 rounded-xl bg-[#F2F8F7] border border-[#D5E2E0] p-2 flex items-center gap-1.5">
                      <div className="w-3 h-full rounded bg-[#FFFFFF] border border-[#D5E2E0]" />
                      <div className="flex-1 space-y-1">
                        <div className="h-1.5 w-2/3 rounded bg-[#0F3D3E]" />
                        <div className="h-1.5 w-1/2 rounded bg-[#B8EAE1]" />
                      </div>
                    </div>
                    <Sun size={18} />
                    <span className="text-xs font-semibold">Light Theme</span>
                    <span className="text-[10px] opacity-80">Mint-Slate / Teal</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setMode('system')}
                    className={`p-4 rounded-[18px] border flex flex-col items-center space-y-2 transition-all dh-focus-ring ${
                      mode === 'system'
                        ? 'border-brand-teal dark:border-pastel-aqua bg-pastel-aqua/20 text-content-primary'
                        : 'border-surface-border bg-surface-secondary text-content-muted hover:text-content-primary'
                    }`}
                  >
                    <div className="w-full h-11 rounded-xl overflow-hidden border border-surface-border flex">
                      <div className="w-1/2 bg-[#111215] p-2 flex flex-col justify-center gap-1">
                        <div className="h-1.5 w-3/4 rounded bg-[#9FE5D9]" />
                      </div>
                      <div className="w-1/2 bg-[#F2F8F7] p-2 flex flex-col justify-center gap-1">
                        <div className="h-1.5 w-3/4 rounded bg-[#0F3D3E]" />
                      </div>
                    </div>
                    <Laptop size={18} />
                    <span className="text-xs font-semibold">System Default</span>
                    <span className="text-[10px] opacity-80">Auto OS sync</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <label className="text-xs font-medium text-content-muted flex items-center space-x-1.5">
                  <Languages size={14} />
                  <span>Display Language</span>
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as 'en' | 'si')}
                  className="w-full max-w-xs px-3.5 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                >
                  <option value="en">English (US)</option>
                  <option value="si">Sinhala (සිංහල)</option>
                </select>
              </div>
            </div>
          )}

          {activeTab === 'downloads' && (
            <div className="space-y-5">
              <h3 className="text-sm font-bold text-content-primary pb-2 border-b border-surface-border">
                Download Engine Configuration
              </h3>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-content-muted">
                  Default Save Directory
                </label>
                <div className="flex space-x-2">
                  <input
                    type="text"
                    value={downloadDir}
                    onChange={(e) => setDownloadDir(e.target.value)}
                    className="flex-1 px-3.5 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs text-content-primary focus:outline-none focus:border-accent-primary font-mono"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleBrowseDir()}
                    title="Browse Directory"
                    aria-label="Browse Directory"
                  >
                    <FolderOpen size={16} />
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-content-muted">
                    Maximum Concurrent Tasks
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={maxConcurrent}
                    onChange={(e) => setMaxConcurrent(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs text-content-primary focus:outline-none focus:border-accent-primary font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-content-muted">
                    Global Download Limit (KB/s, 0 = unlimited)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={maxSpeed}
                    onChange={(e) => setMaxSpeed(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs text-content-primary focus:outline-none focus:border-accent-primary font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-content-muted">
                    Global Upload Limit (KB/s, 0 = unlimited)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={maxUploadSpeed}
                    onChange={(e) => setMaxUploadSpeed(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs text-content-primary focus:outline-none focus:border-accent-primary font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-content-muted">
                  Custom aria2c Binary Path (Optional, leave blank for auto-detection)
                </label>
                <input
                  type="text"
                  value={aria2BinaryPath}
                  onChange={(e) => setAria2BinaryPath(e.target.value)}
                  placeholder="/usr/bin/aria2c"
                  className="w-full px-3.5 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary font-mono"
                />
              </div>
            </div>
          )}

          {activeTab === 'bandwidth' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-surface-border">
                <h3 className="text-sm font-bold text-content-primary">
                  Bandwidth Profiles & Global Speed Limits
                </h3>
                {activeProfile && (
                  <Badge tone="primary">Active: {activeProfile.name}</Badge>
                )}
              </div>

              {bandwidthError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-status-danger/12 border border-status-danger/35 text-status-danger text-xs flex items-center space-x-2"
                >
                  <AlertCircle size={15} />
                  <span>{bandwidthError}</span>
                </div>
              )}

              {bandwidthNotice && (
                <div className="p-3 rounded-lg bg-accent-secondary/12 border border-accent-secondary/35 text-accent-secondary text-xs flex items-center space-x-2">
                  <CheckCircle2 size={15} />
                  <span>{bandwidthNotice}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-surface-secondary border border-surface-border">
                  <p className="text-[11px] text-content-muted">Global Download Limit</p>
                  <p className="text-sm font-bold font-mono text-accent-primary mt-0.5">
                    {maxDownloadSpeedKbps > 0 ? `${maxDownloadSpeedKbps} KB/s` : 'Unlimited'}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-surface-secondary border border-surface-border">
                  <p className="text-[11px] text-content-muted">Global Upload Limit</p>
                  <p className="text-sm font-bold font-mono text-accent-secondary mt-0.5">
                    {maxUploadSpeedKbps > 0 ? `${maxUploadSpeedKbps} KB/s` : 'Unlimited'}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {profiles.map((p) => {
                  const isActive = p.id === activeProfileId;
                  return (
                    <div
                      key={p.id}
                      className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                        isActive
                          ? 'border-accent-primary/60 bg-accent-primary/10'
                          : 'border-surface-border bg-surface-secondary'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center space-x-2">
                          <span className="text-xs font-bold text-content-primary">{p.name}</span>
                          <Badge tone="neutral" className="rounded-md">
                            {p.isBuiltin ? 'Built-in' : 'Custom'}
                          </Badge>
                          {isActive && <Badge tone="secondary">Active</Badge>}
                        </div>
                        <p className="text-[11px] font-mono text-content-muted">
                          Download:{' '}
                          {p.maxDownloadKbps > 0 ? `${p.maxDownloadKbps} KB/s` : 'Unlimited'} •
                          Upload: {p.maxUploadKbps > 0 ? `${p.maxUploadKbps} KB/s` : 'Unlimited'}
                          {p.maxConnections > 0 ? ` • Connections: ${p.maxConnections}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center space-x-2 shrink-0">
                        {!isActive && (
                          <Button
                            variant="primary"
                            size="xs"
                            onClick={() => void handleActivateProfile(p)}
                          >
                            Activate
                          </Button>
                        )}
                        {!p.isBuiltin && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditProfile(p)}
                              aria-label={`Edit profile ${p.name}`}
                              className="p-1.5 rounded-lg bg-surface-card border border-surface-border text-content-muted hover:text-content-primary transition-colors"
                              title="Edit Profile"
                            >
                              <Edit3 size={13} />
                            </button>
                            <button
                              type="button"
                              disabled={isActive}
                              onClick={() => void handleDeleteProfile(p)}
                              aria-label={`Delete profile ${p.name}`}
                              title={isActive ? 'Cannot delete active profile' : 'Delete Profile'}
                              className="p-1.5 rounded-lg bg-surface-card border border-surface-border text-content-muted hover:text-status-danger disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                            >
                              <Trash2 size={13} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={(e) => void handleSaveProfile(e)}
                className="p-4 rounded-xl bg-surface-secondary border border-surface-border space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-content-primary flex items-center space-x-1.5">
                    <Plus size={14} className="text-accent-primary" />
                    <span>{editingProfileId ? 'Edit Custom Profile' : 'Create Custom Profile'}</span>
                  </h4>
                  {editingProfileId && (
                    <button
                      type="button"
                      onClick={resetProfileForm}
                      className="text-[11px] text-content-muted hover:text-content-primary"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="bw-profile-name" className="text-[11px] text-content-muted">
                      Profile Name
                    </label>
                    <input
                      id="bw-profile-name"
                      type="text"
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      placeholder="e.g. Night Mode"
                      className="w-full px-3 py-1.5 rounded-lg bg-surface-card border border-surface-border text-xs text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="bw-profile-dl" className="text-[11px] text-content-muted">
                      Max Download (KB/s)
                    </label>
                    <input
                      id="bw-profile-dl"
                      type="number"
                      min={0}
                      value={profileDlKbps}
                      onChange={(e) => setProfileDlKbps(Number(e.target.value))}
                      className="w-full px-3 py-1.5 rounded-lg bg-surface-card border border-surface-border text-xs font-mono text-content-primary focus:outline-none focus:border-accent-primary"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="bw-profile-ul" className="text-[11px] text-content-muted">
                      Max Upload (KB/s)
                    </label>
                    <input
                      id="bw-profile-ul"
                      type="number"
                      min={0}
                      value={profileUlKbps}
                      onChange={(e) => setProfileUlKbps(Number(e.target.value))}
                      className="w-full px-3 py-1.5 rounded-lg bg-surface-card border border-surface-border text-xs font-mono text-content-primary focus:outline-none focus:border-accent-primary"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="bw-profile-conn" className="text-[11px] text-content-muted">
                      Max Connections (0 = default)
                    </label>
                    <input
                      id="bw-profile-conn"
                      type="number"
                      min={0}
                      max={16}
                      value={profileMaxConns}
                      onChange={(e) => setProfileMaxConns(Number(e.target.value))}
                      className="w-full px-3 py-1.5 rounded-lg bg-surface-card border border-surface-border text-xs font-mono text-content-primary focus:outline-none focus:border-accent-primary"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button type="submit" variant="primary" size="sm">
                    {editingProfileId ? 'Update Profile' : 'Create Profile'}
                  </Button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'browser' && (
            <div className="space-y-5">
              <h3 className="text-sm font-bold text-content-primary pb-2 border-b border-surface-border">
                Built-in Browser Settings
              </h3>

              <div className="space-y-1.5">
                <label
                  htmlFor="settings-browser-homepage"
                  className="text-xs font-medium text-content-muted"
                >
                  Home Page
                </label>
                <input
                  id="settings-browser-homepage"
                  type="text"
                  value={browserHomePage}
                  onChange={(e) => setBrowserHomePage(e.target.value)}
                  placeholder="https://archive.org"
                  className="w-full px-3.5 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs text-content-primary focus:outline-none focus:border-accent-primary font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="settings-browser-search-engine"
                  className="text-xs font-medium text-content-muted"
                >
                  Default Search Engine
                </label>
                <select
                  id="settings-browser-search-engine"
                  value={browserSearchEngine}
                  onChange={(e) =>
                    setBrowserSearchEngine(e.target.value as 'duckduckgo' | 'brave' | 'google')
                  }
                  className="w-full max-w-xs px-3.5 py-2 rounded-lg bg-surface-secondary border border-surface-border text-xs text-content-primary focus:outline-none focus:border-accent-primary"
                >
                  <option value="duckduckgo">DuckDuckGo</option>
                  <option value="brave">Brave Search</option>
                  <option value="google">Google</option>
                </select>
              </div>
            </div>
          )}

          {activeTab === 'notifications' && (
            <div className="space-y-5">
              <h3 className="text-sm font-bold text-content-primary pb-2 border-b border-surface-border">
                Notification Rules
              </h3>

              <div className="space-y-3">
                <label className="flex items-center space-x-3 cursor-pointer p-3 rounded-xl bg-surface-secondary border border-surface-border">
                  <input
                    type="checkbox"
                    checked={notifyComplete}
                    onChange={(e) => setNotifyComplete(e.target.checked)}
                    className="rounded text-accent-primary focus:ring-accent-primary"
                  />
                  <span className="text-xs text-content-primary">
                    Show desktop notification when a download completes
                  </span>
                </label>

                <label className="flex items-center space-x-3 cursor-pointer p-3 rounded-xl bg-surface-secondary border border-surface-border">
                  <input
                    type="checkbox"
                    checked={notifyFail}
                    onChange={(e) => setNotifyFail(e.target.checked)}
                    className="rounded text-accent-primary focus:ring-accent-primary"
                  />
                  <span className="text-xs text-content-primary">
                    Show desktop notification when a task encounters an error
                  </span>
                </label>
              </div>
            </div>
          )}

          {activeTab === 'storage' && (
            <div className="space-y-5">
              <h3 className="text-sm font-bold text-content-primary pb-2 border-b border-surface-border">
                Database & Local Storage
              </h3>

              <div className="p-4 rounded-xl bg-surface-secondary border border-surface-border space-y-2.5 text-xs">
                <div className="flex justify-between gap-2 text-content-muted">
                  <span>Engine:</span>
                  <span className="font-mono text-content-primary">SQLite 3 (WAL mode)</span>
                </div>
                <div className="flex justify-between gap-2 text-content-muted">
                  <span>Database State:</span>
                  <span className="font-mono text-accent-secondary">Normalized & Ready</span>
                </div>
                <div className="flex justify-between gap-2 text-content-muted">
                  <span>Active Download Folder:</span>
                  <span className="font-mono text-content-primary truncate max-w-xs">
                    {storageInfo.downloadDir}
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-content-muted">
                  <span>Available Disk Space:</span>
                  <span className="font-mono text-content-primary">
                    {formatBytes(storageInfo.freeSpaceBytes)} /{' '}
                    {formatBytes(storageInfo.totalSpaceBytes)}
                  </span>
                </div>
                <ProgressBar
                  value={storageUsedPercent}
                  size="md"
                  barClassName="bg-gradient-to-r from-accent-primary to-accent-secondary"
                  label="Storage capacity"
                />
              </div>
            </div>
          )}

          {activeTab === 'advanced' && (
            <div className="space-y-5">
              <h3 className="text-sm font-bold text-content-primary pb-2 border-b border-surface-border">
                System Tray & Background Behavior
              </h3>

              <div className="space-y-3">
                <label className="flex items-center space-x-3 cursor-pointer p-3 rounded-xl bg-surface-secondary border border-surface-border">
                  <input
                    id="settings-minimize-to-tray"
                    type="checkbox"
                    checked={minimizeToTray}
                    onChange={(e) => setMinimizeToTray(e.target.checked)}
                    className="rounded text-accent-primary focus:ring-accent-primary"
                  />
                  <span className="text-xs text-content-primary">
                    Minimize to system tray on window close
                  </span>
                </label>

                <div className="p-3.5 rounded-xl bg-surface-secondary border border-surface-border text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-content-muted">System Tray Status:</span>
                    <span
                      className={`font-mono font-semibold ${
                        trayStatus?.active ? 'text-accent-secondary' : 'text-status-warning'
                      }`}
                    >
                      {trayStatus?.active
                        ? 'Active'
                        : trayStatus?.error
                          ? `Unavailable (${trayStatus.error})`
                          : 'Inactive / Initializing'}
                    </span>
                  </div>
                  <p className="text-[11px] text-content-muted leading-relaxed">
                    When enabled, clicking the close button hides the window to the system tray so
                    active and scheduled downloads keep running. Use "Quit DownloadHub" in the tray
                    menu to exit completely.
                  </p>
                </div>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
};
