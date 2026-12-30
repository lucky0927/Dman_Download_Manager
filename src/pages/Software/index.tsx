import React, { useState } from 'react';
import { Package, Search, ExternalLink, Globe } from 'lucide-react';
import { useBrowserStore } from '../../store/useBrowserStore';
import { useNavStore } from '../../store/useNavStore';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';

interface SoftwareItem {
  id: string;
  name: string;
  category: string;
  description: string;
  os: ('Linux' | 'Windows')[];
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
      officialSite: 'https://code.visualstudio.com',
      downloadUrl: 'https://code.visualstudio.com/Download',
    },
    {
      id: 'vlc',
      name: 'VLC Media Player',
      category: 'Multimedia',
      description: 'Free, open source cross-platform multimedia player and streaming media server.',
      os: ['Linux', 'Windows'],
      officialSite: 'https://www.videolan.org/vlc/',
      downloadUrl: 'https://www.videolan.org/vlc/download-sources.html',
    },
    {
      id: 'brave',
      name: 'Brave Browser',
      category: 'Browsers',
      description: 'Privacy-focused browser that automatically blocks ads and website trackers.',
      os: ['Linux', 'Windows'],
      officialSite: 'https://brave.com',
      downloadUrl: 'https://brave.com/download/',
    },
    {
      id: 'gimp',
      name: 'GIMP',
      category: 'Multimedia',
      description:
        'GNU Image Manipulation Program for photo retouching, image composition, and authoring.',
      os: ['Linux', 'Windows'],
      officialSite: 'https://www.gimp.org',
      downloadUrl: 'https://www.gimp.org/downloads/',
    },
    {
      id: 'wireshark',
      name: 'Wireshark',
      category: 'Security Tools',
      description: "The world's foremost and widely-used network protocol analyzer.",
      os: ['Linux', 'Windows'],
      officialSite: 'https://www.wireshark.org',
      downloadUrl: 'https://www.wireshark.org/download.html',
    },
    {
      id: 'obs',
      name: 'OBS Studio',
      category: 'Multimedia',
      description: 'Free and open source software for video recording and live streaming.',
      os: ['Linux', 'Windows'],
      officialSite: 'https://obsproject.com',
      downloadUrl: 'https://obsproject.com/download',
    },
    {
      id: 'libreoffice',
      name: 'LibreOffice',
      category: 'Productivity',
      description: 'Free, powerful office suite with writer, calc, impress, and math.',
      os: ['Linux', 'Windows'],
      officialSite: 'https://www.libreoffice.org',
      downloadUrl: 'https://www.libreoffice.org/download/download-libreoffice/',
    },
    {
      id: 'keepassxc',
      name: 'KeePassXC',
      category: 'Security Tools',
      description: 'Community-driven port of the Windows password manager KeePass.',
      os: ['Linux', 'Windows'],
      officialSite: 'https://keepassxc.org',
      downloadUrl: 'https://keepassxc.org/download/',
    },
  ];

  const filtered = softwareList.filter((item) => {
    const matchesSearch =
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === 'All' || item.category === selectedCategory;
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
      <PageHeader
        title="Software Catalogue"
        description="Verified official open-source and freeware applications with direct publisher links."
        icon={<Package size={20} />}
        actions={
          <div className="relative">
            <Search size={14} className="absolute left-3 top-2.5 text-content-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search software..."
              className="pl-8 pr-3 py-1.5 rounded-lg bg-surface-card border border-surface-border text-xs text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary"
            />
          </div>
        }
      />

      {/* Filter Row: Category & OS */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center space-x-1.5 overflow-x-auto pb-1">
          {categories.map((cat) => (
            <button
              type="button"
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
                selectedCategory === cat
                  ? 'bg-accent-primary text-accent-primary-contrast font-semibold'
                  : 'bg-surface-card border border-surface-border text-content-muted hover:text-content-primary'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex items-center space-x-1 rounded-lg bg-surface-card border border-surface-border p-0.5 text-xs">
          {(['All', 'Linux', 'Windows'] as const).map((os) => (
            <button
              type="button"
              key={os}
              onClick={() => setSelectedOs(os)}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                selectedOs === os
                  ? 'bg-accent-primary/20 text-accent-primary font-semibold'
                  : 'text-content-muted hover:text-content-primary'
              }`}
            >
              {os}
            </button>
          ))}
        </div>
      </div>

      {/* Software Grid */}
      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Package size={22} />}
            title="No applications match the active filters"
            description="Reset category, OS, or search filters to view the full verified software catalogue."
            actions={
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('All');
                  setSelectedOs('All');
                }}
              >
                Clear Filters
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => (
            <Card key={item.id} interactive className="p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between">
                  <div className="w-10 h-10 rounded-xl bg-accent-primary/12 border border-accent-primary/25 flex items-center justify-center text-accent-primary">
                    <Package size={20} />
                  </div>
                  <div className="flex space-x-1">
                    {item.os.map((os) => (
                      <span
                        key={os}
                        className="px-1.5 py-0.5 rounded bg-surface-secondary border border-surface-border text-[10px] font-mono text-content-muted"
                      >
                        {os}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-3.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-bold text-content-primary">{item.name}</h3>
                  </div>
                  <span className="text-[10px] text-accent-primary font-medium block mt-0.5">
                    {item.category}
                  </span>
                  <p className="text-xs text-content-muted mt-2 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-surface-border flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void handleOpenInBrowser(item.downloadUrl)}
                  className="text-[11px] text-accent-secondary hover:underline flex items-center space-x-1 font-medium"
                >
                  <Globe size={11} />
                  <span>In Browser</span>
                </button>
                <Button
                  variant="primary"
                  size="xs"
                  onClick={() => handleOpen(item.downloadUrl)}
                >
                  <span>Official Download</span>
                  <ExternalLink size={12} />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
