import { create } from 'zustand';
import type {
  CreateScheduleInput,
  ScheduledDownloadRecord,
  UpdateScheduleInput,
} from '../types';

interface SchedulerState {
  schedules: ScheduledDownloadRecord[];
  isLoading: boolean;
  error: string | null;
  fetchSchedules: () => Promise<void>;
  createSchedule: (input: CreateScheduleInput) => Promise<ScheduledDownloadRecord>;
  updateSchedule: (id: string, input: UpdateScheduleInput) => Promise<ScheduledDownloadRecord | null>;
  cancelSchedule: (id: string) => Promise<ScheduledDownloadRecord | null>;
  setSchedules: (schedules: ScheduledDownloadRecord[]) => void;
  clearError: () => void;
  subscribeToUpdates: () => () => void;
}

export const useSchedulerStore = create<SchedulerState>((set) => ({
  schedules: [],
  isLoading: false,
  error: null,

  fetchSchedules: async () => {
    if (!window.electronAPI?.listSchedules) return;
    set({ isLoading: true, error: null });
    try {
      const schedules = await window.electronAPI.listSchedules();
      set({ schedules, isLoading: false });
    } catch (err) {
      set({ error: (err as Error).message, isLoading: false });
    }
  },

  createSchedule: async (input) => {
    if (!window.electronAPI?.createSchedule) {
      throw new Error('Desktop backend is unavailable');
    }
    set({ error: null });
    try {
      const created = await window.electronAPI.createSchedule(input);
      const schedules = await window.electronAPI.listSchedules();
      set({ schedules });
      return created;
    } catch (err) {
      const msg = (err as Error).message;
      set({ error: msg });
      throw err;
    }
  },

  updateSchedule: async (id, input) => {
    if (!window.electronAPI?.updateSchedule) {
      throw new Error('Desktop backend is unavailable');
    }
    set({ error: null });
    try {
      const updated = await window.electronAPI.updateSchedule(id, input);
      const schedules = await window.electronAPI.listSchedules();
      set({ schedules });
      return updated;
    } catch (err) {
      const msg = (err as Error).message;
      set({ error: msg });
      throw err;
    }
  },

  cancelSchedule: async (id) => {
    if (!window.electronAPI?.cancelSchedule) {
      throw new Error('Desktop backend is unavailable');
    }
    set({ error: null });
    try {
      const cancelled = await window.electronAPI.cancelSchedule(id);
      const schedules = await window.electronAPI.listSchedules();
      set({ schedules });
      return cancelled;
    } catch (err) {
      const msg = (err as Error).message;
      set({ error: msg });
      throw err;
    }
  },

  setSchedules: (schedules) => set({ schedules }),
  clearError: () => set({ error: null }),

  subscribeToUpdates: () => {
    if (!window.electronAPI?.onSchedulesUpdated) {
      return () => {};
    }
    return window.electronAPI.onSchedulesUpdated((schedules) => {
      set({ schedules });
    });
  },
}));
