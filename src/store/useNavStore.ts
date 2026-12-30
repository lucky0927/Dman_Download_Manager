import { create } from 'zustand';
import type { NavSection } from '../types';

interface NavState {
  activeSection: NavSection;
  isSidebarCollapsed: boolean;
  isAboutModalOpen: boolean;
  globalSearchQuery: string;
  setActiveSection: (section: NavSection) => void;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setAboutModalOpen: (open: boolean) => void;
  setGlobalSearchQuery: (query: string) => void;
}

export const useNavStore = create<NavState>((set) => ({
  activeSection: 'dashboard',
  isSidebarCollapsed: false,
  isAboutModalOpen: false,
  globalSearchQuery: '',

  setActiveSection: (section: NavSection) => set({ activeSection: section }),
  toggleSidebar: () => set((state) => ({ isSidebarCollapsed: !state.isSidebarCollapsed })),
  setSidebarCollapsed: (collapsed: boolean) => set({ isSidebarCollapsed: collapsed }),
  setAboutModalOpen: (open: boolean) => set({ isAboutModalOpen: open }),
  setGlobalSearchQuery: (query: string) => set({ globalSearchQuery: query }),
}));
