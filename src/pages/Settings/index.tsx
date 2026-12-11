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
    if (window.electronAPI) {
      await window.electronAPI
        .saveSettings({
          language,
          downloadDir,
          maxConcurrentDownloads: maxConcurrent,
          maxDownloadSpeedKbps: maxSpeed,
          maxUploadSpeedKbps: maxUploadSpeed,
          aria2BinaryPath,
          notifyOnComplete: notifyComplete,
          notifyOnFail: notifyFail,
          minimizeToTray,
          browserHomePage: browserHomePage.trim() || 'https://archive.org',
          browserSearchEngine,
        })
        .catch(() => {});
      await fetchInitialData();
      await fetchBandwidth();
      await fetchTrayStatus();
    }
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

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

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between pb-3 border-b border-background-dark-border dark:border-[#1F2E4A]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-dark-primary dark:text-[#F3F6FC]">
            Settings
          </h1>
          <p className="text-xs text-text-dark-muted mt-1">
            Configure appearance, network limits, storage destinations, and behavior.
          </p>
        </div>

        <button
          onClick={() => void handleSave()}
          className="flex items-center space-x-2 px-4 py-2 rounded-lg bg-accent-primary text-[#0B1326] font-semibold text-xs shadow-md shadow-accent-primary/20 hover:bg-accent-primary-hover transition-colors"
        >
          <Save size={14} className="stroke-[2.5]" />
          <span>Save Changes</span>
        </button>
      </div>

      {savedNotice && (
        <div className="p-3.5 rounded-xl bg-accent-secondary/15 border border-accent-secondary/40 text-accent-secondary text-xs flex items-center space-x-2 animate-in fade-in duration-200">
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
                key={tab.id}
                onClick={() => setActiveTab(tab.id as typeof activeTab)}
                className={`w-full flex items-center space-x-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                  isCurrent
                    ? 'bg-accent-primary/15 text-accent-primary font-semibold border border-accent-primary/30'
                    : 'text-text-dark-muted hover:text-text-dark-primary hover:bg-background-dark-card'
                }`}
              >
                <Icon size={15} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="md:col-span-3 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] p-6 shadow-sm space-y-6">
          {activeTab === 'appearance' && (
            <div className="space-y-5">
              <h3 className="text-sm font-bold text-text-dark-primary dark:text-[#F3F6FC] pb-2 border-b border-background-dark-border dark:border-[#1F2E4A]">
                Appearance & Theme
              </h3>

              <div className="space-y-2">
                <label className="text-xs font-medium text-text-dark-muted">Color Theme</label>
                <div className="grid grid-cols-3 gap-3">
                  <button
                    onClick={() => setMode('dark')}
                    className={`p-3 rounded-xl border flex flex-col items-center space-y-2 transition-all ${
                      mode === 'dark'
                        ? 'border-accent-primary bg-accent-primary/10 text-accent-primary'
                        : 'border-background-dark-border dark:border-[#1F2E4A] bg-background-dark-secondary dark:bg-[#111C32] text-text-dark-muted hover:text-text-dark-primary'
                    }`}
                  >
                    <Moon size={20} />
                    <span className="text-xs font-semibold">Dark Theme</span>
                    <span className="text-[10px] opacity-75">#0B1326 / #16243A</span>
                  </button>

                  <button
                    onClick={() => setMode('light')}
                    className={`p-3 rounded-xl border flex flex-col items-center space-y-2 transition-all ${
                      mode === 'light'
                        ? 'border-accent-primary bg-accent-primary/10 text-accent-primary'
                        : 'border-background-dark-border dark:border-[#1F2E4A] bg-background-dark-secondary dark:bg-[#111C32] text-text-dark-muted hover:text-text-dark-primary'
                    }`}
                  >
                    <Sun size={20} />
                    <span className="text-xs font-semibold">Light Theme</span>
                    <span className="text-[10px] opacity-75">Clean White/Slate</span>
                  </button>

                  <button
                    onClick={() => setMode('system')}
                    className={`p-3 rounded-xl border flex flex-col items-center space-y-2 transition-all ${
                      mode === 'system'
                        ? 'border-accent-primary bg-accent-primary/10 text-accent-primary'
                        : 'border-background-dark-border dark:border-[#1F2E4A] bg-background-dark-secondary dark:bg-[#111C32] text-text-dark-muted hover:text-text-dark-primary'
                    }`}
                  >
                    <Laptop size={20} />
                    <span className="text-xs font-semibold">System Default</span>
                    <span className="text-[10px] opacity-75">Auto OS sync</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <label className="text-xs font-medium text-text-dark-muted flex items-center space-x-1.5">
                  <Languages size={14} />
                  <span>Display Language</span>
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as 'en' | 'si')}
                  className="w-full max-w-xs px-3.5 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none"
                >
                  <option value="en">English (US)</option>
                  <option value="si">Sinhala (සිංහල)</option>
                </select>
              </div>
            </div>
          )}

          {activeTab === 'downloads' && (
            <div className="space-y-5">
              <h3 className="text-sm font-bold text-text-dark-primary dark:text-[#F3F6FC] pb-2 border-b border-background-dark-border dark:border-[#1F2E4A]">
                Download Engine Configuration
              </h3>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-dark-muted">
                  Default Save Directory
                </label>
                <div className="flex space-x-2">
                  <input
                    type="text"
                    value={downloadDir}
                    onChange={(e) => setDownloadDir(e.target.value)}
                    className="flex-1 px-3.5 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => void handleBrowseDir()}
                    className="p-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-text-dark-muted hover:text-text-dark-primary"
                    title="Browse Directory"
                  >
                    <FolderOpen size={16} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-text-dark-muted">
                    Maximum Concurrent Tasks
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={maxConcurrent}
                    onChange={(e) => setMaxConcurrent(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-text-dark-muted">
                    Global Download Limit (KB/s, 0 = unlimited)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={maxSpeed}
                    onChange={(e) => setMaxSpeed(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-text-dark-muted">
                    Global Upload Limit (KB/s, 0 = unlimited)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={maxUploadSpeed}
                    onChange={(e) => setMaxUploadSpeed(Number(e.target.value))}
                    className="w-full px-3.5 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-text-dark-muted">
                  Custom aria2c Binary Path (Optional, leave blank for auto-detection)
                </label>
                <input
                  type="text"
                  value={aria2BinaryPath}
                  onChange={(e) => setAria2BinaryPath(e.target.value)}
                  placeholder="/usr/bin/aria2c"
                  className="w-full px-3.5 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none font-mono"
                />
              </div>
            </div>
          )}

          {activeTab === 'bandwidth' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between pb-2 border-b border-background-dark-border dark:border-[#1F2E4A]">
                <h3 className="text-sm font-bold text-text-dark-primary dark:text-[#F3F6FC]">
                  Bandwidth Profiles & Global Speed Limits
                </h3>
                {activeProfile && (
                  <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-accent-primary/15 text-accent-primary border border-accent-primary/30">
                    Active: {activeProfile.name}
                  </span>
                )}
              </div>

              {bandwidthError && (
                <div className="p-3 rounded-lg bg-red-500/15 border border-red-500/40 text-red-400 text-xs flex items-center space-x-2">
                  <AlertCircle size={15} />
                  <span>{bandwidthError}</span>
                </div>
              )}

              {bandwidthNotice && (
                <div className="p-3 rounded-lg bg-accent-secondary/15 border border-accent-secondary/40 text-accent-secondary text-xs flex items-center space-x-2">
                  <CheckCircle2 size={15} />
                  <span>{bandwidthNotice}</span>
                </div>
              )}

              {/* Active Restrictions Overview */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A]">
                  <p className="text-[11px] text-text-dark-muted">Global Download Limit</p>
                  <p className="text-sm font-bold font-mono text-accent-primary mt-0.5">
                    {maxDownloadSpeedKbps > 0 ? `${maxDownloadSpeedKbps} KB/s` : 'Unlimited'}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A]">
                  <p className="text-[11px] text-text-dark-muted">Global Upload Limit</p>
                  <p className="text-sm font-bold font-mono text-accent-secondary mt-0.5">
                    {maxUploadSpeedKbps > 0 ? `${maxUploadSpeedKbps} KB/s` : 'Unlimited'}
                  </p>
                </div>
              </div>

              {/* Profile List */}
              <div className="space-y-2">
                {profiles.map((p) => {
                  const isActive = p.id === activeProfileId;
                  return (
                    <div
                      key={p.id}
                      className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isActive
                          ? 'border-accent-primary/60 bg-accent-primary/10'
                          : 'border-background-dark-border dark:border-[#1F2E4A] bg-background-dark-secondary dark:bg-[#111C32]'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center space-x-2">
                          <span className="text-xs font-bold text-text-dark-primary dark:text-[#F3F6FC]">
                            {p.name}
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-background-dark-card border border-background-dark-border text-text-dark-muted">
                            {p.isBuiltin ? 'Built-in' : 'Custom'}
                          </span>
                          {isActive && (
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-accent-secondary/15 text-accent-secondary">
                              Active
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] font-mono text-text-dark-muted">
                          Download: {p.maxDownloadKbps > 0 ? `${p.maxDownloadKbps} KB/s` : 'Unlimited'} •{' '}
                          Upload: {p.maxUploadKbps > 0 ? `${p.maxUploadKbps} KB/s` : 'Unlimited'}
                          {p.maxConnections > 0 ? ` • Connections: ${p.maxConnections}` : ''}
                        </p>
                      </div>

                      <div className="flex items-center space-x-2 shrink-0">
                        {!isActive && (
                          <button
                            type="button"
                            onClick={() => void handleActivateProfile(p)}
                            className="px-3 py-1.5 rounded-lg bg-accent-primary text-[#0B1326] font-semibold text-xs hover:bg-accent-primary-hover"
                          >
                            Activate
                          </button>
                        )}
                        {!p.isBuiltin && (
                          <>
                            <button
                              type="button"
                              onClick={() => startEditProfile(p)}
                              aria-label={`Edit profile ${p.name}`}
                              className="p-1.5 rounded-lg bg-background-dark-card border border-background-dark-border text-text-dark-muted hover:text-text-dark-primary"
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
                              className="p-1.5 rounded-lg bg-background-dark-card border border-background-dark-border text-text-dark-muted hover:text-red-400 disabled:opacity-40 disabled:cursor-not-allowed"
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

              {/* Create / Edit Custom Profile Form */}
              <form
                onSubmit={(e) => void handleSaveProfile(e)}
                className="p-4 rounded-xl bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-text-dark-primary dark:text-[#F3F6FC] flex items-center space-x-1.5">
                    <Plus size={14} className="text-accent-primary" />
                    <span>{editingProfileId ? 'Edit Custom Profile' : 'Create Custom Profile'}</span>
                  </h4>
                  {editingProfileId && (
                    <button
                      type="button"
                      onClick={resetProfileForm}
                      className="text-[11px] text-text-dark-muted hover:text-text-dark-primary"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label htmlFor="bw-profile-name" className="text-[11px] text-text-dark-muted">
                      Profile Name
                    </label>
                    <input
                      id="bw-profile-name"
                      type="text"
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      placeholder="e.g. Night Mode"
                      className="w-full px-3 py-1.5 rounded-lg bg-background-dark-card border border-background-dark-border text-xs text-text-dark-primary dark:text-[#F3F6FC]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="bw-profile-dl" className="text-[11px] text-text-dark-muted">
                      Max Download (KB/s)
                    </label>
                    <input
                      id="bw-profile-dl"
                      type="number"
                      min={0}
                      value={profileDlKbps}
                      onChange={(e) => setProfileDlKbps(Number(e.target.value))}
                      className="w-full px-3 py-1.5 rounded-lg bg-background-dark-card border border-background-dark-border text-xs font-mono text-text-dark-primary dark:text-[#F3F6FC]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="bw-profile-ul" className="text-[11px] text-text-dark-muted">
                      Max Upload (KB/s)
                    </label>
                    <input
                      id="bw-profile-ul"
                      type="number"
                      min={0}
                      value={profileUlKbps}
                      onChange={(e) => setProfileUlKbps(Number(e.target.value))}
                      className="w-full px-3 py-1.5 rounded-lg bg-background-dark-card border border-background-dark-border text-xs font-mono text-text-dark-primary dark:text-[#F3F6FC]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="bw-profile-conn" className="text-[11px] text-text-dark-muted">
                      Max Connections (0 = default)
                    </label>
                    <input
                      id="bw-profile-conn"
                      type="number"
                      min={0}
                      max={16}
                      value={profileMaxConns}
                      onChange={(e) => setProfileMaxConns(Number(e.target.value))}
                      className="w-full px-3 py-1.5 rounded-lg bg-background-dark-card border border-background-dark-border text-xs font-mono text-text-dark-primary dark:text-[#F3F6FC]"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg bg-accent-primary text-[#0B1326] font-semibold text-xs hover:bg-accent-primary-hover"
                  >
                    {editingProfileId ? 'Update Profile' : 'Create Profile'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'browser' && (
            <div className="space-y-5">
              <h3 className="text-sm font-bold text-text-dark-primary dark:text-[#F3F6FC] pb-2 border-b border-background-dark-border dark:border-[#1F2E4A]">
                Built-in Browser Settings
              </h3>

              <div className="space-y-1.5">
                <label
                  htmlFor="settings-browser-homepage"
                  className="text-xs font-medium text-text-dark-muted"
                >
                  Home Page
                </label>
                <input
                  id="settings-browser-homepage"
                  type="text"
                  value={browserHomePage}
                  onChange={(e) => setBrowserHomePage(e.target.value)}
                  placeholder="https://archive.org"
                  className="w-full px-3.5 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="settings-browser-search-engine"
                  className="text-xs font-medium text-text-dark-muted"
                >
                  Default Search Engine
                </label>
                <select
                  id="settings-browser-search-engine"
                  value={browserSearchEngine}
                  onChange={(e) =>
                    setBrowserSearchEngine(e.target.value as 'duckduckgo' | 'brave' | 'google')
                  }
                  className="w-full max-w-xs px-3.5 py-2 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none"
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
              <h3 className="text-sm font-bold text-text-dark-primary dark:text-[#F3F6FC] pb-2 border-b border-background-dark-border dark:border-[#1F2E4A]">
                Notification Rules
              </h3>

              <div className="space-y-3">
                <label className="flex items-center space-x-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifyComplete}
                    onChange={(e) => setNotifyComplete(e.target.checked)}
                    className="rounded text-accent-primary focus:ring-accent-primary"
                  />
                  <span className="text-xs text-text-dark-primary dark:text-[#F3F6FC]">
                    Show desktop notification when a download completes
                  </span>
                </label>

                <label className="flex items-center space-x-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={notifyFail}
                    onChange={(e) => setNotifyFail(e.target.checked)}
                    className="rounded text-accent-primary focus:ring-accent-primary"
                  />
                  <span className="text-xs text-text-dark-primary dark:text-[#F3F6FC]">
                    Show desktop notification when a task encounters an error
                  </span>
                </label>
              </div>
            </div>
          )}

          {activeTab === 'storage' && (
            <div className="space-y-5">
              <h3 className="text-sm font-bold text-text-dark-primary dark:text-[#F3F6FC] pb-2 border-b border-background-dark-border dark:border-[#1F2E4A]">
                Database & Local Storage
              </h3>

              <div className="p-3.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] space-y-1.5 text-xs">
                <div className="flex justify-between text-text-dark-muted">
                  <span>Engine:</span>
                  <span className="font-mono text-text-dark-primary dark:text-[#F3F6FC]">SQLite 3</span>
                </div>
                <div className="flex justify-between text-text-dark-muted">
                  <span>Database State:</span>
                  <span className="font-mono text-accent-secondary">Normalized & Ready</span>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'advanced' && (
            <div className="space-y-5">
              <h3 className="text-sm font-bold text-text-dark-primary dark:text-[#F3F6FC] pb-2 border-b border-background-dark-border dark:border-[#1F2E4A]">
                System Tray & Background Behavior
              </h3>

              <div className="space-y-3">
                <label className="flex items-center space-x-3 cursor-pointer">
                  <input
                    id="settings-minimize-to-tray"
                    type="checkbox"
                    checked={minimizeToTray}
                    onChange={(e) => setMinimizeToTray(e.target.checked)}
                    className="rounded text-accent-primary focus:ring-accent-primary"
                  />
                  <span className="text-xs text-text-dark-primary dark:text-[#F3F6FC]">
                    Minimize to system tray on window close
                  </span>
                </label>

                <div className="p-3.5 rounded-lg bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-text-dark-muted">System Tray Status:</span>
                    <span
                      className={`font-mono font-semibold ${
                        trayStatus?.active ? 'text-accent-secondary' : 'text-amber-400'
                      }`}
                    >
                      {trayStatus?.active
                        ? 'Active'
                        : trayStatus?.error
                          ? `Unavailable (${trayStatus.error})`
                          : 'Inactive / Initializing'}
                    </span>
                  </div>
                  <p className="text-[11px] text-text-dark-muted">
                    When enabled, clicking the close button hides the window to the system tray so active and scheduled downloads keep running. Use "Quit DownloadHub" in the tray menu to exit completely.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
