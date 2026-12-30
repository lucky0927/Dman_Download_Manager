import React from 'react';
import {
  CloudDownload,
  Home,
  PlusCircle,
  Folders,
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
} from 'lucide-react';
import { useNavStore } from '../../store/useNavStore';
import { useAppStatusStore } from '../../store/useAppStatusStore';
import { useDownloadsStore } from '../../store/useDownloadsStore';
import { useSchedulerStore } from '../../store/useSchedulerStore';
import { cn } from '../../utils/cn';
import type { NavSection } from '../../types';

interface NavItem {
  id: NavSection;
  label: string;
  icon: React.ElementType;
  badgeCount?: number;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

export const Sidebar: React.FC = () => {
  const {
    activeSection,
    isSidebarCollapsed,
    setActiveSection,
    toggleSidebar,
    setAboutModalOpen,
  } = useNavStore();

  const {
    activeDownloadsCount,
    queuedDownloadsCount,
    engineStatus,
    appVersion,
  } = useAppStatusStore();
  const totalDownloadsCount = useDownloadsStore((s) => s.downloads.length);
  const torrentDownloads = useDownloadsStore((s) => s.torrentDownloads);
  const schedules = useSchedulerStore((s) => s.schedules);

  const activeTorrentsCount = torrentDownloads.filter(
    (t) => t.status === 'active' || t.status === 'waiting' || t.status === 'queued'
  ).length;
  const pendingSchedulesCount = schedules.filter((s) => s.status === 'scheduled').length;

  const navGroups: NavGroup[] = [
    {
      title: 'Main Menu',
      items: [
        {
          id: 'dashboard',
          label: 'Dashboard',
          icon: Home,
          badgeCount: activeDownloadsCount > 0 ? activeDownloadsCount : undefined,
        },
        { id: 'new-download', label: 'New Download', icon: PlusCircle },
        {
          id: 'library',
          label: 'Library',
          icon: Folders,
          badgeCount:
            totalDownloadsCount > 0
              ? totalDownloadsCount
              : activeDownloadsCount + queuedDownloadsCount > 0
              ? activeDownloadsCount + queuedDownloadsCount
              : undefined,
        },
      ],
    },
    {
      title: 'Transfers',
      items: [
        {
          id: 'torrents',
          label: 'Torrents',
          icon: Zap,
          badgeCount: activeTorrentsCount > 0 ? activeTorrentsCount : undefined,
        },
        {
          id: 'scheduler',
          label: 'Scheduled',
          icon: CalendarClock,
          badgeCount: pendingSchedulesCount > 0 ? pendingSchedulesCount : undefined,
        },
        { id: 'browser', label: 'Browser', icon: Globe },
        { id: 'search', label: 'Search', icon: Search },
      ],
    },
    {
      title: 'System & Catalog',
      items: [
        { id: 'games', label: 'Games', icon: Gamepad2 },
        { id: 'software', label: 'Software', icon: Package },
        { id: 'help', label: 'Get Help', icon: HelpCircle },
        { id: 'account', label: 'Account', icon: User },
      ],
    },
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
      aria-label="Main navigation"
      className={cn(
        'relative flex flex-col justify-between h-full bg-surface-secondary border-r border-surface-border transition-all duration-200 z-30 select-none shrink-0',
        isSidebarCollapsed ? 'w-[72px] p-3' : 'w-64 p-4'
      )}
    >
      <div className="flex flex-col gap-5 min-h-0 flex-1">
        {/* Brand Header */}
        <div className="flex items-center justify-between px-1.5 shrink-0">
          {!isSidebarCollapsed ? (
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-9 h-9 rounded-full bg-brand-teal text-white flex items-center justify-center shrink-0 shadow-sm">
                <CloudDownload size={19} />
              </div>
              <div className="flex flex-col truncate">
                <span className="text-[17px] font-bold tracking-[-0.15px] text-content-primary leading-tight">
                  DownloadHub
                </span>
                <span className="text-[10px] text-content-muted font-medium">
                  Universal Engine
                </span>
              </div>
            </div>
          ) : (
            <div className="mx-auto">
              <div className="w-9 h-9 rounded-full bg-brand-teal text-white flex items-center justify-center shadow-sm">
                <CloudDownload size={19} />
              </div>
            </div>
          )}

          {!isSidebarCollapsed && (
            <button
              type="button"
              onClick={toggleSidebar}
              aria-expanded
              className="w-7 h-7 rounded-full flex items-center justify-center text-content-muted hover:text-content-primary hover:bg-surface-hover transition-colors dh-focus-ring"
              title="Collapse Sidebar"
              aria-label="Collapse Sidebar"
            >
              <ChevronLeft size={15} />
            </button>
          )}
        </div>

        {isSidebarCollapsed && (
          <div className="flex justify-center shrink-0">
            <button
              type="button"
              onClick={toggleSidebar}
              aria-expanded={false}
              className="w-8 h-8 rounded-full flex items-center justify-center text-content-muted hover:text-content-primary hover:bg-surface-hover transition-colors dh-focus-ring"
              title="Expand Sidebar"
              aria-label="Expand Sidebar"
            >
              <ChevronRight size={15} />
            </button>
          </div>
        )}

        {/* Grouped Pill Navigation */}
        <nav className="flex-1 overflow-y-auto space-y-5 pr-0.5">
          {navGroups.map((group) => (
            <div key={group.title} className="space-y-1">
              {!isSidebarCollapsed && (
                <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-content-muted">
                  {group.title}
                </div>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => setActiveSection(item.id)}
                    title={isSidebarCollapsed ? item.label : undefined}
                    aria-label={item.label}
                    aria-current={isActive ? 'page' : undefined}
                    className={cn(
                      'relative w-full flex items-center rounded-full transition-colors text-sm font-semibold dh-focus-ring',
                      isSidebarCollapsed
                        ? 'justify-center py-2.5 px-0'
                        : 'justify-between gap-3 px-4 py-2.5',
                      isActive
                        ? 'bg-brand-teal text-white dark:bg-content-primary dark:text-surface shadow-sm'
                        : 'text-content-muted hover:bg-surface-hover hover:text-content-primary'
                    )}
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon size={18} className="shrink-0" />
                      {!isSidebarCollapsed && <span className="truncate">{item.label}</span>}
                    </span>
                    {!isSidebarCollapsed && item.badgeCount !== undefined && (
                      <span
                        aria-hidden="true"
                        className={cn(
                          'font-mono text-[11px] font-semibold',
                          isActive ? 'opacity-90' : 'text-content-muted'
                        )}
                      >
                        {item.badgeCount}
                      </span>
                    )}
                    {isSidebarCollapsed && item.badgeCount !== undefined && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1.5 right-2.5 w-2 h-2 rounded-full bg-accent-primary"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      {/* Bottom System Links & Engine Status Pill */}
      <div className="pt-3 mt-3 border-t border-surface-border space-y-1.5 shrink-0">
        {bottomNavItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              type="button"
              key={item.id}
              onClick={item.action}
              title={isSidebarCollapsed ? item.label : undefined}
              aria-label={item.label}
              aria-current={item.isActive ? 'page' : undefined}
              className={cn(
                'w-full flex items-center rounded-full transition-colors text-sm font-semibold dh-focus-ring',
                isSidebarCollapsed ? 'justify-center py-2 px-0' : 'gap-3 px-4 py-2',
                item.isActive
                  ? 'bg-brand-teal text-white dark:bg-content-primary dark:text-surface shadow-sm'
                  : 'text-content-muted hover:bg-surface-hover hover:text-content-primary'
              )}
            >
              <Icon size={17} className="shrink-0" />
              {!isSidebarCollapsed && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}

        {!isSidebarCollapsed ? (
          <div className="mt-2 px-4 py-2.5 rounded-xl bg-surface-card border border-surface-border/70 flex items-center gap-2.5">
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                engineStatus.connected ? 'bg-emerald-600 dark:bg-accent-secondary' : 'bg-status-warning'
              }`}
              aria-hidden="true"
            />
            <span className="text-xs font-medium text-content-primary truncate">
              {engineStatus.connected ? `aria2 Ready • v${appVersion}` : `Engine Offline • v${appVersion}`}
            </span>
          </div>
        ) : (
          <div
            className="mt-2 py-2 flex justify-center rounded-xl bg-surface-card border border-surface-border/70"
            title={engineStatus.connected ? `aria2 Ready • v${appVersion}` : 'Engine Offline'}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                engineStatus.connected ? 'bg-emerald-600 dark:bg-accent-secondary' : 'bg-status-warning'
              }`}
            />
          </div>
        )}
      </div>
    </aside>
  );
};
