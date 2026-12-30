import { DatabaseService } from '../database';
import type {
  AppSettings,
  BandwidthStateSnapshot,
  CreateBandwidthProfileInput,
  UpdateBandwidthProfileInput,
} from '../../types/ipc';

export interface BandwidthServiceCallbacks {
  getSettings: () => AppSettings;
  saveSettings: (partial: Partial<AppSettings>) => boolean | Promise<boolean>;
  onBandwidthUpdated?: (snapshot: BandwidthStateSnapshot) => void;
}

export class BandwidthService {
  constructor(
    private readonly db: DatabaseService,
    private readonly callbacks: BandwidthServiceCallbacks
  ) {}

  getSnapshot(): BandwidthStateSnapshot {
    const settings = this.callbacks.getSettings();
    const profiles = this.db.listBandwidthProfiles();
    const activeId =
      settings.activeBandwidthProfileId &&
      profiles.some((p) => p.id === settings.activeBandwidthProfileId)
        ? settings.activeBandwidthProfileId
        : 'unlimited';

    return {
      profiles,
      activeProfileId: activeId,
      maxDownloadSpeedKbps: Math.max(0, Number(settings.maxDownloadSpeedKbps) || 0),
      maxUploadSpeedKbps: Math.max(0, Number(settings.maxUploadSpeedKbps ?? 0) || 0),
    };
  }

  async createProfile(input: CreateBandwidthProfileInput): Promise<BandwidthStateSnapshot> {
    this.db.createBandwidthProfile({
      name: input.name,
      maxDownloadKbps: Math.max(0, Math.floor(Number(input.maxDownloadKbps) || 0)),
      maxUploadKbps: Math.max(0, Math.floor(Number(input.maxUploadKbps) || 0)),
      maxConnections: Math.max(0, Math.min(16, Math.floor(Number(input.maxConnections ?? 0) || 0))),
    });
    const snapshot = this.getSnapshot();
    this.callbacks.onBandwidthUpdated?.(snapshot);
    return snapshot;
  }

  async updateProfile(
    id: string,
    input: UpdateBandwidthProfileInput
  ): Promise<BandwidthStateSnapshot> {
    const previous = this.db.getBandwidthProfileById(id);
    const updated = this.db.updateBandwidthProfile(id, input);
    if (!updated) {
      throw new Error('Bandwidth profile not found');
    }

    const currentSettings = this.callbacks.getSettings();
    if (currentSettings.activeBandwidthProfileId === id) {
      try {
        if (!await this.callbacks.saveSettings({
          maxDownloadSpeedKbps: updated.maxDownloadKbps,
          maxUploadSpeedKbps: updated.maxUploadKbps,
        })) throw new Error('Could not save bandwidth preferences');
      } catch (error) {
        if (previous) this.db.updateBandwidthProfile(id, previous);
        throw error;
      }
    }

    const snapshot = this.getSnapshot();
    this.callbacks.onBandwidthUpdated?.(snapshot);
    return snapshot;
  }

  async deleteProfile(id: string): Promise<BandwidthStateSnapshot> {
    const activeId = this.callbacks.getSettings().activeBandwidthProfileId || 'unlimited';
    const deleted = this.db.deleteBandwidthProfile(id, activeId);
    if (!deleted) {
      throw new Error('Bandwidth profile not found');
    }
    const snapshot = this.getSnapshot();
    this.callbacks.onBandwidthUpdated?.(snapshot);
    return snapshot;
  }

  async activateProfile(id: string): Promise<BandwidthStateSnapshot> {
    const profile = this.db.getBandwidthProfileById(id);
    if (!profile) {
      throw new Error(`Bandwidth profile "${id}" does not exist`);
    }

    if (!await this.callbacks.saveSettings({
      activeBandwidthProfileId: profile.id,
      maxDownloadSpeedKbps: profile.maxDownloadKbps,
      maxUploadSpeedKbps: profile.maxUploadKbps,
    })) throw new Error('Could not save bandwidth preferences');

    const snapshot = this.getSnapshot();
    this.callbacks.onBandwidthUpdated?.(snapshot);
    return snapshot;
  }
}
