import React, { useState } from 'react';
import { Layers, Search, ExternalLink, CheckCircle2, Globe, Clock, AlertCircle } from 'lucide-react';
import { useBrowserStore } from '../../store/useBrowserStore';
import { useNavStore } from '../../store/useNavStore';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';

export type IntegrationStatus =
  | 'Fully Integrated'
  | 'Browser Only'
  | 'Planned'
  | 'Temporarily Unavailable';

interface SupportedProvider {
  name: string;
  category: string;
  status: IntegrationStatus;
  operations: string[];
  url: string;
  description: string;
}

export const SupportedSitesPage: React.FC = () => {
  const { createTab } = useBrowserStore();
  const { setActiveSection } = useNavStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState<string>('All');

  const categories = [
    'All',
    'General / File Hosting',
    'Media & Video Hosting',
    'Music & Audio',
    'Open Source & Code',
    'Public Archives',
  ];

  const providers: SupportedProvider[] = [
    {
      name: 'Direct HTTP/HTTPS File Downloads',
      category: 'General / File Hosting',
      status: 'Fully Integrated',
      operations: ['Direct Acceleration', 'Multi-Stream', 'Resume/Pause'],
      url: 'https://developer.mozilla.org',
      description: 'Standard HTTP and HTTPS file downloads from direct server endpoints.',
    },
    {
      name: 'Direct FTP Servers',
      category: 'General / File Hosting',
      status: 'Fully Integrated',
      operations: ['File Transfer', 'Multi-Stream'],
      url: 'https://tools.ietf.org/html/rfc959',
      description: 'Direct FTP file distribution endpoints.',
    },
    {
      name: 'Internet Archive',
      category: 'Public Archives',
      status: 'Fully Integrated',
      operations: ['Direct File Downloads', 'Torrents', 'Browser Navigation'],
      url: 'https://archive.org',
      description: 'Public domain digital archive of books, audio, and movies.',
    },
    {
      name: 'GitHub Releases',
      category: 'Open Source & Code',
      status: 'Fully Integrated',
      operations: ['Binary Release Downloads', 'Source Archives'],
      url: 'https://github.com',
      description: 'Open source project releases and binary assets.',
    },
    {
      name: 'Wikimedia Commons',
      category: 'Public Archives',
      status: 'Fully Integrated',
      operations: ['Direct Media Downloads', 'Browser Navigation'],
      url: 'https://commons.wikimedia.org',
      description: 'Free public media repository with images, sound files, and videos.',
    },
    {
      name: 'YouTube',
      category: 'Media & Video Hosting',
      status: 'Browser Only',
      operations: ['In-Browser Playback', 'Page Navigation'],
      url: 'https://youtube.com',
      description: 'Browse in the isolated built-in browser. Direct video extraction is unavailable.',
    },
    {
      name: 'SoundCloud',
      category: 'Music & Audio',
      status: 'Browser Only',
      operations: ['In-Browser Audio', 'Page Navigation'],
      url: 'https://soundcloud.com',
      description: 'Online audio distribution platform. Use the built-in browser.',
    },
    {
      name: 'Vimeo',
      category: 'Media & Video Hosting',
      status: 'Browser Only',
      operations: ['In-Browser Playback', 'Page Navigation'],
      url: 'https://vimeo.com',
      description: 'Video hosting platform accessible via the isolated built-in browser.',
    },
    {
      name: 'Twitch Clips / VODs',
      category: 'Media & Video Hosting',
      status: 'Browser Only',
      operations: ['In-Browser Playback', 'Page Navigation'],
      url: 'https://twitch.tv',
      description: 'Live gaming and creator platform accessible via the isolated built-in browser.',
    },
  ];

  const getStatusBadge = (status: IntegrationStatus) => {
    switch (status) {
      case 'Fully Integrated':
        return (
          <Badge tone="secondary">
            <CheckCircle2 size={11} />
            <span>Fully Integrated</span>
          </Badge>
        );
      case 'Browser Only':
        return (
          <Badge tone="primary">
            <Globe size={11} />
            <span>Browser Only</span>
          </Badge>
        );
      case 'Planned':
        return (
          <Badge tone="warning">
            <Clock size={11} />
            <span>Planned</span>
          </Badge>
        );
      case 'Temporarily Unavailable':
        return (
          <Badge tone="danger">
            <AlertCircle size={11} />
            <span>Unavailable</span>
          </Badge>
        );
    }
  };

  const filtered = providers.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCat = selectedCategory === 'All' || p.category === selectedCategory;
    const matchesStatus = selectedStatus === 'All' || p.status === selectedStatus;
    return matchesSearch && matchesCat && matchesStatus;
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
        title="Supported Sites & Directory"
        description="Transparent matrix of verified sources, integration levels, and capabilities."
        icon={<Layers size={20} />}
        actions={
          <div className="relative">
            <Search size={14} className="absolute left-3 top-2.5 text-content-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search providers..."
              className="pl-8 pr-3 py-1.5 rounded-lg bg-surface-card border border-surface-border text-xs text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary"
            />
          </div>
        }
      />

      {/* Filter Row */}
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

        <div className="flex items-center space-x-1.5 text-xs">
          <span className="text-content-muted font-medium">Status:</span>
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg bg-surface-card border border-surface-border text-content-primary focus:outline-none focus:border-accent-primary"
          >
            <option value="All">All Statuses</option>
            <option value="Fully Integrated">Fully Integrated</option>
            <option value="Browser Only">Browser Only</option>
            <option value="Planned">Planned</option>
          </select>
        </div>
      </div>

      {/* Directory Grid */}
      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Layers size={22} />}
            title="No providers match the active filters"
            description="Reset category, status, or search filters to view all supported providers."
            actions={
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('All');
                  setSelectedStatus('All');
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
            <Card key={item.name} interactive className="p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[10px] text-accent-primary font-mono">{item.category}</span>
                  {getStatusBadge(item.status)}
                </div>

                <div className="mt-2.5">
                  <h3 className="text-sm font-bold text-content-primary">{item.name}</h3>
                  <p className="text-xs text-content-muted mt-1 leading-relaxed">
                    {item.description}
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap gap-1">
                  {item.operations.map((op) => (
                    <span
                      key={op}
                      className="px-1.5 py-0.5 rounded bg-surface-secondary border border-surface-border text-[10px] text-content-muted font-mono"
                    >
                      {op}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-surface-border flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => void handleOpenInBrowser(item.url)}
                  className="text-xs text-accent-secondary hover:underline flex items-center space-x-1 font-medium"
                >
                  <Globe size={12} />
                  <span>In Browser</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpen(item.url)}
                  className="text-xs text-accent-primary hover:underline flex items-center space-x-1 font-medium"
                >
                  <span>External</span>
                  <ExternalLink size={12} />
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
