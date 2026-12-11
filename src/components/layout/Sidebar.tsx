import React from 'react';
import {
  DownloadCloud,
  FolderArchive,
  CalendarClock,
  Globe,
  Search,
  Zap,
  Gamepad2,
  Package,
  HelpCircle,
  User,
  Layers,
  Info,
  Settings,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
} from 'lucide-react';
import { useNavStore } from '../../store/useNavStore';
import type { NavSection } from '../../types';

interface NavItem {
  id: NavSection;
  label: string;
  icon: React.ElementType;
  badge?: string;
}

export const Sidebar: React.FC = () => {
  const {
    activeSection,
    isSidebarCollapsed,
    setActiveSection,
    toggleSidebar,
    setAboutModalOpen,
  } = useNavStore();

  const mainNavItems: NavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'new-download', label: 'New Download', icon: DownloadCloud },
    { id: 'library', label: 'Library', icon: FolderArchive },
    { id: 'scheduler', label: 'Scheduled', icon: CalendarClock },
    { id: 'browser', label: 'Browser', icon: Globe },
    { id: 'search', label: 'Search', icon: Search },
    { id: 'torrents', label: 'Torrents', icon: Zap },
    { id: 'games', label: 'Games', icon: Gamepad2 },
    { id: 'software', label: 'Software', icon: Package },
    { id: 'help', label: 'Get Help', icon: HelpCircle },
    { id: 'account', label: 'Account', icon: User },
  ];

  const bottomNavItems = [
    {
      id: 'supported-sites' as NavSection,
      label: 'Supported Sites',
      icon: Layers,
      action: () => setActiveSection('supported-sites'),
      isActive: activeSection === 'supported-sites',
    },
    {
      id: 'about' as const,
      label: 'About',
      icon: Info,
      action: () => setAboutModalOpen(true),
      isActive: false,
    },
    {
      id: 'settings' as NavSection,
      label: 'Settings',
      icon: Settings,
      action: () => setActiveSection('settings'),
      isActive: activeSection === 'settings',
    },
  ];

  return (
    <aside
      className={`relative flex flex-col h-full bg-background-dark-secondary dark:bg-[#111C32] border-r border-background-dark-border dark:border-[#1F2E4A] transition-all duration-300 z-30 select-none ${
        isSidebarCollapsed ? 'w-16' : 'w-60'
      }`}
    >
      {/* Brand Header */}
      <div className="h-14 flex items-center justify-between px-3.5 border-b border-background-dark-border dark:border-[#1F2E4A]">
        {!isSidebarCollapsed ? (
          <div className="flex items-center space-x-2.5 overflow-hidden">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-accent-primary to-[#3A82EE] flex items-center justify-center shadow-md shadow-accent-primary/20 flex-shrink-0">
              <DownloadCloud size={18} className="text-[#0B1326] stroke-[2.5]" />
            </div>
            <div className="flex flex-col truncate">
              <span className="text-sm font-bold tracking-tight text-text-dark-primary dark:text-[#F3F6FC]">
                DownloadHub
              </span>
              <span className="text-[10px] text-text-dark-muted font-medium">
                Universal Engine
              </span>
            </div>
          </div>
        ) : (
          <div className="mx-auto">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-accent-primary to-[#3A82EE] flex items-center justify-center shadow-md shadow-accent-primary/20">
              <DownloadCloud size={18} className="text-[#0B1326] stroke-[2.5]" />
            </div>
          </div>
        )}

        {/* Sidebar Collapse Toggle */}
        <button
          onClick={toggleSidebar}
          className={`p-1.5 rounded-md text-text-dark-muted hover:text-text-dark-primary hover:bg-background-dark-card transition-colors ${
            isSidebarCollapsed ? 'hidden' : 'block'
          }`}
          title="Collapse Sidebar"
          aria-label="Collapse Sidebar"
        >
          <ChevronLeft size={16} />
        </button>
      </div>

      {isSidebarCollapsed && (
        <div className="py-2 flex justify-center border-b border-background-dark-border dark:border-[#1F2E4A]">
          <button
            onClick={toggleSidebar}
            className="p-1 rounded text-text-dark-muted hover:text-text-dark-primary hover:bg-background-dark-card"
            title="Expand Sidebar"
            aria-label="Expand Sidebar"
          >
            <ChevronRight size={16} />
          </button>
        </div>
      )}

      {/* Main Nav Items List */}
      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-1">
        {mainNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveSection(item.id)}
              title={isSidebarCollapsed ? item.label : undefined}
              className={`w-full flex items-center rounded-lg transition-all text-xs font-medium ${
                isSidebarCollapsed
                  ? 'justify-center py-2.5 px-0'
                  : 'space-x-3 px-3 py-2'
              } ${
                isActive
                  ? 'bg-accent-primary/15 text-accent-primary font-semibold shadow-sm border border-accent-primary/30'
                  : 'text-text-dark-muted hover:text-text-dark-primary hover:bg-background-dark-card/60'
              }`}
            >
              <Icon
                size={18}
                className={`flex-shrink-0 transition-colors ${
                  isActive ? 'text-accent-primary' : 'text-text-dark-muted'
                }`}
              />
              {!isSidebarCollapsed && (
                <span className="truncate flex-1 text-left">{item.label}</span>
              )}
              {!isSidebarCollapsed && item.badge && (
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-accent-primary/20 text-accent-primary font-mono">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Bottom Nav Items */}
      <div className="p-2 border-t border-background-dark-border dark:border-[#1F2E4A] space-y-1">
        {bottomNavItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              onClick={item.action}
              title={isSidebarCollapsed ? item.label : undefined}
              className={`w-full flex items-center rounded-lg transition-all text-xs font-medium ${
                isSidebarCollapsed
                  ? 'justify-center py-2 px-0'
                  : 'space-x-3 px-3 py-1.5'
              } ${
                item.isActive
                  ? 'bg-accent-primary/15 text-accent-primary font-semibold border border-accent-primary/30'
                  : 'text-text-dark-muted hover:text-text-dark-primary hover:bg-background-dark-card/60'
              }`}
            >
              <Icon size={16} className="flex-shrink-0" />
              {!isSidebarCollapsed && (
                <span className="truncate text-left">{item.label}</span>
              )}
            </button>
          );
        })}

        {/* Local Profile Badge at bottom */}
        {!isSidebarCollapsed ? (
          <div
            onClick={() => setActiveSection('account')}
            className="mt-2 pt-2 border-t border-background-dark-border/60 dark:border-[#1F2E4A]/60 flex items-center space-x-2.5 px-2 py-1.5 rounded-lg hover:bg-background-dark-card cursor-pointer transition-colors"
          >
            <div className="w-7 h-7 rounded-full bg-accent-secondary/20 border border-accent-secondary/40 flex items-center justify-center text-accent-secondary font-bold text-xs">
              L
            </div>
            <div className="flex flex-col truncate">
              <span className="text-xs font-medium text-text-dark-primary dark:text-[#F3F6FC] truncate">
                Local Account
              </span>
              <span className="text-[10px] text-accent-secondary font-medium">
                Offline Profile
              </span>
            </div>
          </div>
        ) : (
          <div
            onClick={() => setActiveSection('account')}
            className="mt-1 pt-1 border-t border-background-dark-border/60 flex justify-center py-1 cursor-pointer"
            title="Local Account"
          >
            <div className="w-7 h-7 rounded-full bg-accent-secondary/20 border border-accent-secondary/40 flex items-center justify-center text-accent-secondary font-bold text-xs">
              L
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
