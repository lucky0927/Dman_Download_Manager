import React, { useState } from 'react';
import {
  Gamepad2,
  Search,
  ExternalLink,
  ShieldCheck,
  Globe,
} from 'lucide-react';
import { useBrowserStore } from '../../store/useBrowserStore';
import { useNavStore } from '../../store/useNavStore';

interface GameItem {
  id: string;
  title: string;
  genre: string;
  platform: string[];
  description: string;
  source: string;
  link: string;
  license: string;
  rating: string;
}

export const GamesPage: React.FC = () => {
  const { createTab } = useBrowserStore();
  const { setActiveSection } = useNavStore();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('All');

  const genres = ['All', 'Action', 'Strategy', 'RPG', 'Simulation', 'Puzzle', 'Indie'];

  // Curated legal and open-source games
  const sampleGames: GameItem[] = [
    {
      id: '0ad',
      title: '0 A.D. Empires Ascendant',
      genre: 'Strategy',
      platform: ['Linux', 'Windows', 'macOS'],
      description: 'Historical real-time strategy game of ancient warfare.',
      source: 'Play0AD.com (Wildfire Games)',
      link: 'https://play0ad.com/download/',
      license: 'GPLv2 / CC-BY-SA',
      rating: '9.4/10',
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
      rating: '9.2/10',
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
      rating: '9.6/10',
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
      rating: '9.5/10',
    },
    {
      id: 'veloren',
      title: 'Veloren',
      genre: 'RPG',
      platform: ['Linux', 'Windows', 'macOS'],
      description: 'Open-world voxel RPG inspired by Cube World, Legend of Zelda, and Dwarf Fortress.',
      source: 'Veloren.net',
      link: 'https://veloren.net/download/',
      license: 'GPLv3',
      rating: '9.0/10',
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
      rating: '9.1/10',
    },
  ];

  const filteredGames = sampleGames.filter((g) => {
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
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-background-dark-border dark:border-[#1F2E4A]">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-dark-primary dark:text-[#F3F6FC]">
            Games Catalogue
          </h1>
          <p className="text-xs text-text-dark-muted mt-1">
            Verified, legal, and open-source games with direct developer download links.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-2.5 text-text-dark-muted" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search games..."
              className="pl-8 pr-3 py-1.5 rounded-lg bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] text-xs text-text-dark-primary dark:text-[#F3F6FC] focus:outline-none focus:border-accent-primary"
            />
          </div>
        </div>
      </div>

      {/* Genre Filter Pills */}
      <div className="flex items-center space-x-1.5 overflow-x-auto pb-1">
        {genres.map((genre) => (
          <button
            key={genre}
            onClick={() => setSelectedGenre(genre)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${
              selectedGenre === genre
                ? 'bg-accent-primary text-background-dark font-semibold'
                : 'bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] text-text-dark-muted hover:text-text-dark-primary'
            }`}
          >
            {genre}
          </button>
        ))}
      </div>

      {/* Games Grid */}
      {filteredGames.length === 0 ? (
        <div className="rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] p-10 text-center space-y-2.5">
          <p className="text-sm font-medium text-text-dark-primary dark:text-[#F3F6FC]">
            No games match "{searchQuery || selectedGenre}"
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedGenre('All');
            }}
            className="px-3.5 py-1.5 rounded-lg bg-accent-primary text-[#0B1326] text-xs font-semibold"
          >
            Clear Filters
          </button>
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredGames.map((game) => (
          <div
            key={game.id}
            className="p-5 rounded-xl bg-background-dark-card dark:bg-[#16243A] border border-background-dark-border dark:border-[#1F2E4A] shadow-sm hover:border-accent-primary/50 transition-all flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-accent-primary/20 to-purple-500/20 border border-accent-primary/30 flex items-center justify-center text-accent-primary">
                  <Gamepad2 size={20} />
                </div>
                <div className="flex items-center space-x-1 px-2 py-0.5 rounded bg-accent-secondary/15 text-accent-secondary border border-accent-secondary/30 text-[10px] font-mono">
                  <ShieldCheck size={11} />
                  <span>{game.license}</span>
                </div>
              </div>

              <div className="mt-3.5">
                <h3 className="text-sm font-bold text-text-dark-primary dark:text-[#F3F6FC]">
                  {game.title}
                </h3>
                <div className="flex items-center space-x-2 text-[10px] text-text-dark-muted mt-0.5 font-medium">
                  <span className="text-accent-primary">{game.genre}</span>
                  <span>•</span>
                  <span>{game.platform.join(', ')}</span>
                </div>
                <p className="text-xs text-text-dark-muted mt-2 leading-relaxed">
                  {game.description}
                </p>
              </div>
            </div>

            <div className="mt-5 pt-3 border-t border-background-dark-border dark:border-[#1F2E4A] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => void handleOpenInBrowser(game.link)}
                className="flex items-center space-x-1 px-2.5 py-1.5 rounded-lg bg-background-dark-secondary border border-background-dark-border text-accent-secondary text-xs hover:border-accent-secondary transition-colors"
              >
                <Globe size={12} />
                <span>Open in Browser</span>
              </button>
              <button
                type="button"
                onClick={() => handleOpenGame(game.link)}
                className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-accent-primary/15 text-accent-primary border border-accent-primary/30 font-semibold text-xs hover:bg-accent-primary hover:text-background-dark transition-all"
              >
                <span>Official Site</span>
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
