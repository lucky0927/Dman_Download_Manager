import type { WebContents } from 'electron';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import type { IpcAuthorization } from '../../electron/main/ipc-handlers';

export function createIpcTestContext(rendererUrl = pathToFileURL(path.resolve('dist/index.html')).href,
  mode: IpcAuthorization['mode'] = 'production') {
  const frame = { url: rendererUrl };
  const sender = { mainFrame: frame, isDestroyed: () => false } as unknown as WebContents;
  return {
    authorization: { getTrustedWebContents: () => sender, rendererUrl, mode } satisfies IpcAuthorization,
    event: { sender, senderFrame: frame },
    sender,
    frame,
  };
}
export const { authorization: ipcAuthorization, event: trustedIpcEvent } = createIpcTestContext();
