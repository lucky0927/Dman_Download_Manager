import React, { useState } from 'react';
import { Search, Sun, Moon } from 'lucide-react';
import { TitleBar } from './TitleBar';
import { Sidebar } from './Sidebar';
import { StatusBar } from './StatusBar';
import { AboutModal } from '../AboutModal';
import { ToastContainer } from '../ui/ToastContainer';
import { useNavStore } from '../../store/useNavStore';
import { useThemeStore } from '../../store/useThemeStore';
import { useAppStatusStore } from '../../store/useAppStatusStore';

// Page components
import { DashboardPage } from '../../pages/Dashboard';
import { NewDownloadPage } from '../../pages/NewDownload';
import { LibraryPage } from '../../pages/Library';
import { SchedulerPage } from '../../pages/Scheduler';
import { BrowserPage } from '../../pages/Browser';
import { SearchPage } from '../../pages/Search';
import { TorrentsPage } from '../../pages/Torrents';
import { GamesPage } from '../../pages/Games';
import { SoftwarePage } from '../../pages/Software';
import { HelpPage } from '../../pages/Help';
import { AccountPage } from '../../pages/Account';
import { SupportedSitesPage } from '../../pages/SupportedSites';
import { SettingsPage } from '../../pages/Settings';

export const Layout: React.FC = () => {
  const { activeSection, setActiveSection, setGlobalSearchQuery } = useNavStore();
  const { effectiveTheme, setMode } = useThemeStore();
  const { engineStatus, profile } = useAppStatusStore();
  const [headerSearch, setHeaderSearch] = useState('');

  const handleHeaderSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setGlobalSearchQuery(headerSearch.trim());
    setActiveSection('search');
  };

  const toggleTheme = () => {
    setMode(effectiveTheme === 'dark' ? 'light' : 'dark');
  };

  const profileInitial = (profile?.avatarSeed || profile?.displayName || 'L')
    .charAt(0)
    .toUpperCase();
  const hasCustomProfileName =
    Boolean(profile?.displayName) && profile?.displayName !== 'Local User';

  const renderActiveView = () => {
    switch (activeSection) {
      case 'dashboard':
        return <DashboardPage />;
      case 'new-download':
        return <NewDownloadPage />;
      case 'library':
        return <LibraryPage />;
      case 'scheduler':
        return <SchedulerPage />;
      case 'browser':
        return <BrowserPage />;
      case 'search':
        return <SearchPage />;
      case 'torrents':
        return <TorrentsPage />;
      case 'games':
        return <GamesPage />;
      case 'software':
        return <SoftwarePage />;
      case 'help':
        return <HelpPage />;
      case 'account':
        return <AccountPage />;
      case 'supported-sites':
        return <SupportedSitesPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage />;
    }
  };

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-surface text-content-primary">
      {/* Frameless Desktop TitleBar */}
      <TitleBar />

      {/* Main Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <Sidebar />
        <main className="flex-1 min-w-0 overflow-y-auto bg-surface relative flex flex-col">
          {/* Reference Top Search, Theme Toggle & Local Account Bar (hidden on full-bleed Browser view) */}
          {activeSection !== 'browser' && (
            <div className="px-6 lg:px-8 pt-5 pb-1 flex flex-wrap items-center justify-between gap-4 shrink-0 max-w-7xl w-full mx-auto">
              <form onSubmit={handleHeaderSearchSubmit} className="relative w-full sm:w-80">
                <Search
                  size={16}
                  className="text-content-muted absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="search"
                  aria-label="Search downloads"
                  value={headerSearch}
                  onChange={(e) => setHeaderSearch(e.target.value)}
                  placeholder="Search downloads, URLs..."
                  className="w-full pl-11 pr-4 py-2 rounded-full border border-surface-border/60 bg-surface-card text-content-primary placeholder:text-content-muted text-xs focus:outline-none focus:ring-2 focus:ring-brand-teal dark:focus:ring-accent-primary shadow-card"
                />
              </form>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label="Toggle dark and light mode"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-surface-card border border-surface-border/60 text-content-primary text-xs font-semibold hover:bg-surface-hover transition-colors shadow-card dh-focus-ring"
                >
                  {effectiveTheme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
                  <span>{effectiveTheme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSection('account')}
                  className="flex items-center gap-2.5 pl-1.5 pr-4 py-1.5 rounded-full bg-surface-card border border-surface-border/60 hover:bg-surface-hover transition-colors shadow-card dh-focus-ring text-left"
                >
                  <div className="w-7 h-7 rounded-full bg-brand-teal text-white flex items-center justify-center font-bold text-xs shrink-0">
                    {profileInitial}
                  </div>
                  <div className="hidden sm:flex flex-col leading-tight">
                    <span className="text-[11px] font-semibold text-content-primary">
                      {hasCustomProfileName ? profile?.displayName : 'Local Account'}
                    </span>
                    <span className="text-[10px] text-content-muted font-mono">
                      {engineStatus.version}
                    </span>
                  </div>
                </button>
              </div>
            </div>
          )}

          <div className={activeSection === 'browser' ? 'flex-1 min-h-0' : 'flex-1'}>
            {renderActiveView()}
          </div>
        </main>
      </div>

      {/* Global Status Bar */}
      <StatusBar />

      {/* Global Notifications & Modals */}
      <ToastContainer />
      <AboutModal />
    </div>
  );
};
