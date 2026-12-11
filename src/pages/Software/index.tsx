import React, { useState } from 'react';
import {
  Package,
  Search,
  ExternalLink,
  Globe,
} from 'lucide-react';
import { useBrowserStore } from '../../store/useBrowserStore';
import { useNavStore } from '../../store/useNavStore';

interface SoftwareItem {
  id: string;
  name: string;
  category: string;
  description: string;
  os: ('Linux' | 'Windows')[];
  version: string;
  officialSite: string;
  downloadUrl: string;
}

export const SoftwarePage: React.FC = () => {
  const { createTab } = useBrowserStore();
  const { setActiveSection } = useNavStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedOs, setSelectedOs] = useState<'All' | 'Linux' | 'Windows'>('All');

  const categories = [
    'All',
    'Development Tools',
    'Browsers',
    'Multimedia',
    'Productivity',
    'System Utilities',
    'Security Tools',
  ];

  const softwareList: SoftwareItem[] = [
    {
      id: 'vscode',
      name: 'Visual Studio Code',
      category: 'Development Tools',
      description: 'Code editing redefined. Free, built on open source, and runs everywhere.',
      os: ['Linux', 'Windows'],
      version: '1.96.x',
      officialSite: 'https://code.visualstudio.com',
      downloadUrl: 'https://code.visualstudio.com/Download',
    },
    {
      id: 'vlc',
      name: 'VLC Media Player',
      category: 'Multimedia',
      description: 'Free, open source cross-platform multimedia player and streaming media server.',
      os: ['Linux', 'Windows'],
      version: '3.0.21',
      officialSite: 'https://www.videolan.org/vlc/',
      downloadUrl: 'https://www.videolan.org/vlc/download-sources.html',
    },
    {
      id: 'brave',
      name: 'Brave Browser',
      category: 'Browsers',
      description: 'Privacy-focused browser that automatically blocks ads and website trackers.',
      os: ['Linux', 'Windows'],
      version: '1.74.x',
      officialSite: 'https://brave.com',
      downloadUrl: 'https://brave.com/download/',
    },
    {
      id: 'gimp',
      name: 'GIMP',
      category: 'Multimedia',
      description: 'GNU Image Manipulation Program for photo retouching, image composition, and authoring.',
      os: ['Linux', 'Windows'],
      version: '3.0.0-RC',
      officialSite: 'https://www.gimp.org',
      downloadUrl: 'https://www.gimp.org/downloads/',
    },
    {
      id: 'wireshark',
      name: 'Wireshark',
      category: 'Security Tools',
      description: "The world's foremost and widely-used network protocol analyzer.",
      os: ['Linux', 'Windows'],
      version: '4.4.x',
      officialSite: 'https://www.wireshark.org',
      downloadUrl: 'https://www.wireshark.org/download.html',
    },
    {
      id: 'obs',
      name: 'OBS Studio',
      category: 'Multimedia',
      description: 'Free and open source software for video recording and live streaming.',
      os: ['Linux', 'Windows'],
      version: '31.0.x',
      officialSite: 'https://obsproject.com',
      downloadUrl: 'https://obsproject.com/download',
    },
    {
      id: 'libreoffice',
      name: 'LibreOffice',
      category: 'Productivity',
      description: 'Free, powerful office suite with writer, calc, impress, and math.',
      os: ['Linux', 'Windows'],
      version: '24.8.x',
      officialSite: 'https://www.libreoffice.org',
      downloadUrl: 'https://www.libreoffice.org/download/download-libreoffice/',
    },
    {
      id: 'keepassxc',
      name: 'KeePassXC',
      category: 'Security Tools',
      description: 'Community-driven port of the Windows password manager KeePass.',
      os: ['Linux', 'Windows'],
      version: '2.7.9',
      officialSite: 'https://keepassxc.org',
      downloadUrl: 'https://keepassxc.org/download/',
    },
  ];

  const filtered = softwareList.filter((item) => {
    const matchesSearch =
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory =
      selectedCategory === 'All' || item.category === selectedCategory;
    const matchesOs =
      selectedOs === 'All' || item.os.includes(selectedOs as 'Linux' | 'Windows');
    return matchesSearch && matchesCategory && matchesOs;
  });

  const handleOpen = (url: string) => {
    if (window.electronAPI) {
      window.electronAPI.openExternal(url).catch(() => {});
    }
  };

  const handleOpenInBrowser = async (url: string) => {
    try {
      await createTab(url);
      setActiveSection('browser');
    } catch {
      handleOpen(url);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-background-dark-border dark:border-[#1F2E4A]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-dark-primary dark:text-[#F3F6FC]">
            Software Catalogue
          </h1>
          <p className="text-xs text-text-dark-muted mt-1">
            Verified official open-source and freeware applications with direct publisher links.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-2.5 text-text-dark-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search software..."
              className="pl-8 pr-3 py-1.5 rounded-lg bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none focus:border-accent-primary"
            />
          </div>
        </div>
      </div>

      {/* Filter Row: Category & OS */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center space-x-1.5 overflow-x-auto pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                selectedCategory === cat
                  ? 'bg-accent-primary text-background-dark font-semibold'
                  : 'bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] text-text-dark-muted hover:text-text-dark-primary'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex items-center space-x-1 rounded-lg bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] p-0.5 text-xs">
          {(['All', 'Linux', 'Windows'] as const).map((os) => (
            <button
              key={os}
              onClick={() => setSelectedOs(os)}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                selectedOs === os
                  ? 'bg-accent-primary/20 text-accent-primary font-semibold'
                  : 'text-text-dark-muted hover:text-text-dark-primary'
              }`}
            >
              {os}
            </button>
          ))}
        </div>
      </div>

      {/* Software Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] p-10 text-center space-y-2.5">
          <p className="text-sm font-medium text-text-dark-primary dark:text-[#F3F6FC]">
            No applications match the active filters
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('All');
              setSelectedOs('All');
            }}
            className="px-3.5 py-1.5 rounded-lg bg-accent-primary text-[#0B1326] text-xs font-semibold"
          >
            Clear Filters
          </button>
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((item) => (
          <div
            key={item.id}
            className="p-5 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] shadow-sm hover:border-accent-primary/50 transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between">
                <div className="w-10 h-10 rounded-xl bg-accent-primary/10 border border-accent-primary/20 flex items-center justify-center text-accent-primary">
                  <Package size={20} />
                </div>
                <div className="flex space-x-1">
                  {item.os.map((os) => (
                    <span
                      key={os}
                      className="px-1.5 py-0.5 rounded bg-background-dark-secondary dark:bg-[#111C32] border border-background-dark-border dark:border-[#1F2E4A] text-[10px] font-mono text-text-dark-muted"
                    >
                      {os}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-3.5">
                <div className="flex items-baseline justify-between">
                  <h3 className="text-sm font-bold text-text-dark-primary dark:text-[#F3F6FC]">
                    {item.name}
                  </h3>
                  <span className="text-[10px] text-accent-secondary font-mono">
                    v{item.version}
                  </span>
                </div>
                <span className="text-[10px] text-accent-primary font-medium block mt-0.5">
                  {item.category}
                </span>
                <p className="text-xs text-text-dark-muted mt-2 leading-relaxed">
                  {item.description}
                </p>
              </div>
            </div>

            <div className="mt-5 pt-3 border-t border-background-dark-border dark:border-[#1F2E4A] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => void handleOpenInBrowser(item.downloadUrl)}
                className="text-[11px] text-accent-secondary hover:underline flex items-center space-x-1"
              >
                <Globe size={11} />
                <span>In Browser</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpen(item.downloadUrl)}
                className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-accent-primary text-[#0B1326] font-semibold text-xs shadow-sm hover:bg-accent-primary-hover transition-all"
              >
                <span>Official Download</span>
                <ExternalLink size={12} />
              </button>
            </div>
          </div>
        ))}
      </div>
      )}
    </div>
  );
};
