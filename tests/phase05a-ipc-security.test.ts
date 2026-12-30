// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import type { IpcMain } from 'electron';
import { assertTrustedIpcSender, isTrustedIpcSenderUrl, registerIpcHandlers } from '../electron/main/ipc-handlers';
import { createIpcTestContext } from './helpers/ipc';

describe('Phase 05A privileged IPC authorization', () => {
  it('accepts only the exact intended production window and main frame', () => {
    const c = createIpcTestContext();
    expect(() => assertTrustedIpcSender(c.event, c.authorization)).not.toThrow();
    for (const event of [undefined, {}, { sender:c.sender }, { senderFrame:c.frame },
      {sender:{mainFrame:c.frame,isDestroyed:()=>false},senderFrame:c.frame},
      {sender:c.sender,senderFrame:{url:c.frame.url}},
      {sender:c.sender,senderFrame:null}]) {
      expect(() => assertTrustedIpcSender(event,c.authorization)).toThrow(/Unauthorized IPC sender/);
    }
    expect(() => assertTrustedIpcSender(c.event,{...c.authorization,getTrustedWebContents:()=>null})).toThrow();
    vi.spyOn(c.sender,'isDestroyed').mockReturnValue(true);
    expect(() => assertTrustedIpcSender(c.event,c.authorization)).toThrow();
  });

  it.each(['file:///tmp/unrelated.html','http://localhost:5173/','http://127.0.0.1:5173/',
    'https://untrusted.test/','about:blank','data:text/html,test','javascript:alert(1)',
    'file:///tmp/../etc/passwd',''])('rejects production location %s', (url) => {
    const c=createIpcTestContext();c.frame.url=url;
    expect(() => assertTrustedIpcSender(c.event,c.authorization)).toThrow();
  });

  it('uses explicit development origin, port, path and query, independent of environment', () => {
    const c=createIpcTestContext('http://localhost:5173/','development');
    expect(() => assertTrustedIpcSender(c.event,c.authorization)).not.toThrow();
    for (const url of ['http://localhost:5174/','http://localhost:5173/unrelated',
      'http://127.0.0.1:5173/','http://localhost:5173/?page=remote','file:///tmp/app.html']) {
      c.frame.url=url;expect(() => assertTrustedIpcSender(c.event,c.authorization)).toThrow();
    }
    expect(isTrustedIpcSenderUrl('https://remote.test/','https://remote.test/','development')).toBe(false);
  });

  it('enforces authorization at the handler boundary before calling privileged services', () => {
    const c=createIpcTestContext();const handlers=new Map<string, (...args: any[])=>any>();
    const loadSettings=vi.fn(()=>({} as never));
    registerIpcHandlers({authorization:c.authorization,
      ipcMain:{handle:(channel: string,handler: (...args: any[])=>any)=>handlers.set(channel,handler)} as unknown as IpcMain,
      loadSettings,getDb:()=>null as never,getDownloadService:()=>null,saveSettings:()=>true,
      windowControls:{minimize:()=>{},maximize:()=>{},close:()=>{},isMaximized:()=>false,selectDirectory:async()=>null},
      shellControls:{openExternal:async()=>{},openPath:async()=>'',showItemInFolder:()=>{}},
    } as Parameters<typeof registerIpcHandlers>[0]);
    const handler=handlers.get('settings:get')!;
    expect(()=>handler({})).toThrow();expect(loadSettings).not.toHaveBeenCalled();
    expect(()=>handler({sender:{},senderFrame:{url:c.frame.url}})).toThrow();
    handler(c.event);expect(loadSettings).toHaveBeenCalledTimes(1);
  });
});
