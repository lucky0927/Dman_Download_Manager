import fs from 'node:fs';
import net from 'node:net';

/** A verification-only lifetime pipe. EOF also works when the supervisor is killed. */
export function watchVerificationParent(onDisconnect: () => void, onError: (error: Error) => void): net.Socket | null {
  if (process.env.DOWNLOADHUB_VERIFICATION_PARENT_FD === undefined) return null;
  if (process.env.DOWNLOADHUB_VERIFICATION_PARENT_FD !== '3') throw new Error('Invalid verification lifetime descriptor');
  const stat = fs.fstatSync(3);
  if (!stat.isSocket() && !stat.isFIFO()) throw new Error('Verification lifetime descriptor must be a pipe');
  const socket = new net.Socket({ fd: 3, readable: true, writable: false });
  socket.once('end', onDisconnect);
  socket.once('error', error => { onError(error); onDisconnect(); });
  socket.resume();
  return socket;
}
