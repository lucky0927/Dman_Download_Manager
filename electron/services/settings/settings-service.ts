import type { AppSettings } from '../../types/ipc';
import type { DownloadService } from '../download/download-service';

type SettingsEngine = Pick<DownloadService, 'applySettings' | 'stop'>;
interface SettingsDependencies {
  load: () => AppSettings;
  persist: (patch: Partial<AppSettings>) => boolean;
  getEngine: () => SettingsEngine | null;
  onSaved?: () => void;
}
const ENGINE_KEYS: (keyof AppSettings)[] = ['downloadDir', 'maxConcurrentDownloads',
  'maxDownloadSpeedKbps', 'maxUploadSpeedKbps', 'aria2BinaryPath'];

export function readPersistedSettings(load: () => AppSettings, report: (error: unknown) => void): AppSettings {
  try { return load(); }
  catch (error) { report(error); throw error; }
}

/** Serialize engine + persistence updates, retaining the last accepted configuration on failure. */
export class SettingsService {
  private pending: Promise<void> = Promise.resolve();
  constructor(private readonly deps: SettingsDependencies) {}

  async drain(): Promise<void> { await this.pending; }

  save(patch: Partial<AppSettings>): Promise<boolean> {
    const operation = this.pending.then(async () => {
      const previous = this.deps.load();
      const proposed = { ...previous, ...patch };
      const engine = this.deps.getEngine();
      const affectsEngine = ENGINE_KEYS.some(key => proposed[key] !== previous[key]);
      try {
        if (affectsEngine) await engine?.applySettings(proposed);
        if (!this.deps.persist(patch)) throw new Error('Could not persist preferences');
      } catch (error) {
        if (affectsEngine && engine) {
          try { await engine.applySettings(previous); }
          catch {
            // An unreachable engine cannot confirm rollback. Stop it; persisted values win on restart.
            await engine.stop();
            await engine.applySettings(previous);
            throw new Error(`Preferences were not saved; the engine was stopped because rollback could not be confirmed: ${(error as Error).message}`);
          }
        }
        throw error;
      }
      this.deps.onSaved?.();
      return true;
    });
    this.pending = operation.then(() => {}, () => {});
    return operation;
  }
}
