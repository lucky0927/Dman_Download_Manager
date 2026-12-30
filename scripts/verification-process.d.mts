import type { ChildProcess } from 'node:child_process';
export interface VerificationResult {
  pid: number; code: number | null; signal: string | null; forced: boolean; remaining: number[];
  wrapperCode: number | null; stdout: string; stderr: string;
}
export function launchVerificationProcess(binary: string, args: string[], options?: {
  cwd?: string; env?: NodeJS.ProcessEnv; onOutput?: (name: 'stdout' | 'stderr', text: string) => void;
}): {
  child: ChildProcess; pid?: number;
  exitState: { exited: boolean; code: number | null; signal: string | null };
  closed: Promise<VerificationResult>; stop(): Promise<VerificationResult>;
  getLogs(): { stdout: string; stderr: string; xvfbErr: string };
  commandInfo: { cmd: string; args: string[] };
};
