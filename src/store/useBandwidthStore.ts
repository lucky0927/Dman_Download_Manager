import { create } from 'zustand';
import type {
  BandwidthProfile,
  BandwidthStateSnapshot,
  CreateBandwidthProfileInput,
  TrayStatusInfo,
  UpdateBandwidthProfileInput,
} from '../types';

interface BandwidthState {
  profiles: BandwidthProfile[];
  activeProfileId: string;
  maxDownloadSpeedKbps: number;
  maxUploadSpeedKbps: number;
  trayStatus: TrayStatusInfo | null;
  isLoading: boolean;
  error: string | null;
  fetchBandwidth: () => Promise<void>;
  fetchTrayStatus: () => Promise<void>;
  createProfile: (input: CreateBandwidthProfileInput) => Promise<BandwidthStateSnapshot>;
  updateProfile: (id: string, input: UpdateBandwidthProfileInput) => Promise<BandwidthStateSnapshot>;
  deleteProfile: (id: string) => Promise<BandwidthStateSnapshot>;
  activateProfile: (id: string) => Promise<BandwidthStateSnapshot>;
  applySnapshot: (snapshot: BandwidthStateSnapshot) => void;
  clearError: () => void;
  subscribeToUpdates: () => () => void;
}

export const useBandwidthStore = create<BandwidthState>((set) => ({
  profiles: [],
  activeProfileId: 'unlimited',
  maxDownloadSpeedKbps: 0,
  maxUploadSpeedKbps: 0,
  trayStatus: null,
  isLoading: false,
  error: null,

  applySnapshot: (snapshot) =>
    set({
      profiles: snapshot.profiles,
      activeProfileId: snapshot.activeProfileId,
      maxDownloadSpeedKbps: snapshot.maxDownloadSpeedKbps,
      maxUploadSpeedKbps: snapshot.maxUploadSpeedKbps,
    }),

  fetchBandwidth: async () => {
    if (!window.electronAPI?.listBandwidthProfiles) return;
    set({ isLoading: true, error: null });
    try {
      const snapshot = await window.electronAPI.listBandwidthProfiles();
      set({
        profiles: snapshot.profiles,
        activeProfileId: snapshot.activeProfileId,
        maxDownloadSpeedKbps: snapshot.maxDownloadSpeedKbps,
        maxUploadSpeedKbps: snapshot.maxUploadSpeedKbps,
        isLoading: false,
      });
    } catch (err) {
      set({ error: (err as Error).message, isLoading: false });
    }
  },

  fetchTrayStatus: async () => {
    if (!window.electronAPI?.getTrayStatus) return;
    try {
      const trayStatus = await window.electronAPI.getTrayStatus();
      set({ trayStatus });
    } catch {
      // Ignore if tray status is unavailable
    }
  },

  createProfile: async (input) => {
    if (!window.electronAPI?.createBandwidthProfile) {
      throw new Error('Desktop backend is unavailable');
    }
    set({ error: null });
    try {
      const snapshot = await window.electronAPI.createBandwidthProfile(input);
      set({
        profiles: snapshot.profiles,
        activeProfileId: snapshot.activeProfileId,
        maxDownloadSpeedKbps: snapshot.maxDownloadSpeedKbps,
        maxUploadSpeedKbps: snapshot.maxUploadSpeedKbps,
      });
      return snapshot;
    } catch (err) {
      const msg = (err as Error).message;
      set({ error: msg });
      throw err;
    }
  },

  updateProfile: async (id, input) => {
    if (!window.electronAPI?.updateBandwidthProfile) {
      throw new Error('Desktop backend is unavailable');
    }
    set({ error: null });
    try {
      const snapshot = await window.electronAPI.updateBandwidthProfile(id, input);
      set({
        profiles: snapshot.profiles,
        activeProfileId: snapshot.activeProfileId,
        maxDownloadSpeedKbps: snapshot.maxDownloadSpeedKbps,
        maxUploadSpeedKbps: snapshot.maxUploadSpeedKbps,
      });
      return snapshot;
    } catch (err) {
      const msg = (err as Error).message;
      set({ error: msg });
      throw err;
    }
  },

  deleteProfile: async (id) => {
    if (!window.electronAPI?.deleteBandwidthProfile) {
      throw new Error('Desktop backend is unavailable');
    }
    set({ error: null });
    try {
      const snapshot = await window.electronAPI.deleteBandwidthProfile(id);
      set({
        profiles: snapshot.profiles,
        activeProfileId: snapshot.activeProfileId,
        maxDownloadSpeedKbps: snapshot.maxDownloadSpeedKbps,
        maxUploadSpeedKbps: snapshot.maxUploadSpeedKbps,
      });
      return snapshot;
    } catch (err) {
      const msg = (err as Error).message;
      set({ error: msg });
      throw err;
    }
  },

  activateProfile: async (id) => {
    if (!window.electronAPI?.activateBandwidthProfile) {
      throw new Error('Desktop backend is unavailable');
    }
    set({ error: null });
    try {
      const snapshot = await window.electronAPI.activateBandwidthProfile(id);
      set({
        profiles: snapshot.profiles,
        activeProfileId: snapshot.activeProfileId,
        maxDownloadSpeedKbps: snapshot.maxDownloadSpeedKbps,
        maxUploadSpeedKbps: snapshot.maxUploadSpeedKbps,
      });
      return snapshot;
    } catch (err) {
      const msg = (err as Error).message;
      set({ error: msg });
      throw err;
    }
  },

  clearError: () => set({ error: null }),

  subscribeToUpdates: () => {
    if (!window.electronAPI?.onBandwidthUpdated) {
      return () => {};
    }
    return window.electronAPI.onBandwidthUpdated((snapshot) => {
      set({
        profiles: snapshot.profiles,
        activeProfileId: snapshot.activeProfileId,
        maxDownloadSpeedKbps: snapshot.maxDownloadSpeedKbps,
        maxUploadSpeedKbps: snapshot.maxUploadSpeedKbps,
      });
    });
  },
}));
