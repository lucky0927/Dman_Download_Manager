import React, { useState } from 'react';
import { Gamepad2, Search, ExternalLink, ShieldCheck, Globe } from 'lucide-react';
import { useBrowserStore } from '../../store/useBrowserStore';
import { useNavStore } from '../../store/useNavStore';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';

interface GameItem {
  id: string;
  title: string;
  genre: string;
  platform: string[];
  description: string;
  source: string;
  link: string;
  license: string;
}

export const GamesPage: React.FC = () => {
  const { createTab } = useBrowserStore();
  const { setActiveSection } = useNavStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('All');

  const genres = ['All', 'Action', 'Strategy', 'RPG', 'Simulation', 'Puzzle', 'Indie'];

  const curatedGames: GameItem[] = [
    {
      id: '0ad',
      title: '0 A.D. Empires Ascendant',
      genre: 'Strategy',
      platform: ['Linux', 'Windows', 'macOS'],
      description: 'Historical real-time strategy game of ancient warfare.',
      source: 'Play0AD.com (Wildfire Games)',
      link: 'https://play0ad.com/download/',
      license: 'GPLv2 / CC-BY-SA',
    },
    {
      id: 'supertuxkart',
      title: 'SuperTuxKart',
      genre: 'Action',
      platform: ['Linux', 'Windows', 'Android'],
      description: '3D open-source arcade racing game with varied tracks and game modes.',
      source: 'SuperTuxKart Official',
      link: 'https://supertuxkart.net/Download',
      license: 'GPLv3',
    },
    {
      id: 'openttd',
      title: 'OpenTTD',
      genre: 'Simulation',
      platform: ['Linux', 'Windows', 'macOS'],
      description: 'Business simulation game where players manage transportation networks.',
      source: 'OpenTTD.org / Steam',
      link: 'https://www.openttd.org/downloads/openttd-releases/latest.html',
      license: 'GPLv2',
    },
    {
      id: 'mindustry',
      title: 'Mindustry',
      genre: 'Strategy',
      platform: ['Linux', 'Windows', 'Android'],
      description: 'Tower defense and factory automation game focused on resource management.',
      source: 'Anuken / GitHub',
      link: 'https://mindustrygame.github.io/',
      license: 'GPLv3',
    },
    {
      id: 'veloren',
      title: 'Veloren',
      genre: 'RPG',
      platform: ['Linux', 'Windows', 'macOS'],
      description:
        'Open-world voxel RPG inspired by Cube World, Legend of Zelda, and Dwarf Fortress.',
      source: 'Veloren.net',
      link: 'https://veloren.net/download/',
      license: 'GPLv3',
    },
    {
      id: 'wesnoth',
      title: 'Battle for Wesnoth',
      genre: 'Strategy',
      platform: ['Linux', 'Windows', 'macOS'],
      description: 'Turn-based tactical strategy game with a high fantasy theme and rich campaigns.',
      source: 'Wesnoth.org',
      link: 'https://www.wesnoth.org/download/',
      license: 'GPLv2',
    },
  ];

  const filteredGames = curatedGames.filter((g) => {
    const matchesSearch =
      g.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      g.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesGenre = selectedGenre === 'All' || g.genre === selectedGenre;
    return matchesSearch && matchesGenre;
  });

  const handleOpenGame = (url: string) => {
    if (window.electronAPI) {
      window.electronAPI.openExternal(url).catch(() => {});
    }
  };

  const handleOpenInBrowser = async (url: string) => {
    try {
      await createTab(url);
      setActiveSection('browser');
    } catch {
      handleOpenGame(url);
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <PageHeader
        title="Games Catalogue"
        description="Verified, legal, and open-source games with direct developer download links."
        icon={<Gamepad2 size={20} />}
        actions={
          <div className="relative">
            <Search size={14} className="absolute left-3 top-2.5 text-content-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search games..."
              className="pl-8 pr-3 py-1.5 rounded-lg bg-surface-card border border-surface-border text-xs text-content-primary placeholder:text-content-muted focus:outline-none focus:border-accent-primary"
            />
          </div>
        }
      />

      {/* Genre Filter Pills */}
      <div className="flex items-center space-x-1.5 overflow-x-auto pb-1">
        {genres.map((genre) => (
          <button
            type="button"
            key={genre}
            onClick={() => setSelectedGenre(genre)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
              selectedGenre === genre
                ? 'bg-accent-primary text-accent-primary-contrast font-semibold'
                : 'bg-surface-card border border-surface-border text-content-muted hover:text-content-primary'
            }`}
          >
            {genre}
          </button>
        ))}
      </div>

      {/* Games Grid */}
      {filteredGames.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Gamepad2 size={22} />}
            title={`No games match "${searchQuery || selectedGenre}"`}
            description="Reset your search or choose another genre to browse curated open-source games."
            actions={
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedGenre('All');
                }}
              >
                Clear Filters
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredGames.map((game) => (
            <Card key={game.id} interactive className="p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="w-10 h-10 rounded-xl bg-accent-primary/15 border border-accent-primary/25 flex items-center justify-center text-accent-primary">
                    <Gamepad2 size={20} />
                  </div>
                  <Badge tone="secondary">
                    <ShieldCheck size={11} />
                    <span>{game.license}</span>
                  </Badge>
                </div>

                <div className="mt-3.5">
                  <h3 className="text-sm font-bold text-content-primary">{game.title}</h3>
                  <div className="flex items-center space-x-2 text-[10px] text-content-muted mt-0.5 font-medium">
                    <span className="text-accent-primary">{game.genre}</span>
                    <span>•</span>
                    <span>{game.platform.join(', ')}</span>
                  </div>
                  <p className="text-xs text-content-muted mt-2 leading-relaxed">
                    {game.description}
                  </p>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-surface-border flex items-center justify-between gap-2">
                <Button
                  variant="secondary"
                  size="xs"
                  onClick={() => void handleOpenInBrowser(game.link)}
                  className="text-accent-secondary"
                >
                  <Globe size={12} />
                  <span>Open in Browser</span>
                </Button>
                <Button
                  variant="secondary"
                  size="xs"
                  onClick={() => handleOpenGame(game.link)}
                  className="text-accent-primary border-accent-primary/30 hover:bg-accent-primary hover:text-accent-primary-contrast"
                >
                  <span>Official Site</span>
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
