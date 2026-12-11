export const REQUIRED_ARIA2_LICENSE_FILES: readonly string[];

export interface VerifyBundledAssetsOptions {
  rootDir?: string;
  platform?: NodeJS.Platform;
  statFile?: (filePath: string) => { size: number; mode: number };
  logger?: {
    log: (...args: unknown[]) => void;
    error: (...args: unknown[]) => void;
  };
}

export interface VerifyBundledAssetsResult {
  ok: boolean;
  verifiedCount: number;
  errors: string[];
}

export function verifyBundledAssets(options?: VerifyBundledAssetsOptions): VerifyBundledAssetsResult;
