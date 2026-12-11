import React from 'react';
import { TitleBar } from './TitleBar';
import { Sidebar } from './Sidebar';
import { StatusBar } from './StatusBar';
import { AboutModal } from '../AboutModal';
import { useNavStore } from '../../store/useNavStore';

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
  const { activeSection } = useNavStore();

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
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-background-dark dark:bg-[#0B1326] text-text-dark-primary dark:text-[#F3F6FC]">
      {/* Frameless Desktop TitleBar */}
      <TitleBar />

      {/* Main Body */}
      <div className="flex-1 flex overflow-hidden">
        <Sidebar />
        <main className="flex-1 overflow-y-auto bg-background-dark dark:bg-[#0B1326] relative">
          {renderActiveView()}
        </main>
      </div>

      {/* Global Status Bar */}
      <StatusBar />

      {/* Modals */}
      <AboutModal />
    </div>
  );
};
