// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SettingsService } from '../electron/services/settings/settings-service';
import { BandwidthService } from '../electron/services/bandwidth/bandwidth-service';
import { serviceFixture } from './helpers/download';

let tmp: string;
beforeEach(() => { tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'downloadhub-05a-reliability-')); });
afterEach(() => { vi.restoreAllMocks(); fs.rmSync(tmp, { recursive:true,force:true }); });

describe('Phase 05A download options and persisted engine settings', () => {
  it('rejects live limit RPC failures, preserves SQLite, and permits a subsequent successful update', async () => {
    const f=serviceFixture(tmp);
    try {
      const item=await f.service.addDownload({url:'https://a.test/file.bin'});
      f.rpc.changeOption.mockRejectedValueOnce(new Error('RPC rejected limit'));
      await expect(f.service.updateDownloadLimits(item.id,{maxSpeedLimitKbps:64})).rejects.toThrow(/RPC rejected/);
      expect(f.db.getDownloadById(item.id)?.maxSpeedLimitKbps).toBe(0);
      expect((await f.service.updateDownloadLimits(item.id,{maxSpeedLimitKbps:128}))?.maxSpeedLimitKbps).toBe(128);
    } finally {await f.service.stop();f.db.close();}
  });

  it('restores live task options if SQLite refuses persistence', async () => {
    const f=serviceFixture(tmp);
    try {
      const item=await f.service.addDownload({url:'https://a.test/file.bin'});
      vi.spyOn(f.db,'updateDownload').mockImplementationOnce(()=>{throw new Error('database failure')});
      await expect(f.service.updateDownloadLimits(item.id,{maxSpeedLimitKbps:64})).rejects.toThrow(/database failure/);
      expect(f.rpc.changeOption).toHaveBeenLastCalledWith(item.gid,{'max-download-limit':'0'});
      expect(f.db.getDownloadById(item.id)?.maxSpeedLimitKbps).toBe(0);
    } finally {await f.service.stop();f.db.close();}
  });

  it('does not persist global settings or startup options after a rejected engine update', async () => {
    const f=serviceFixture(tmp); const persist=vi.fn((patch)=>f.db.saveSettings(patch));
    const writer=new SettingsService({load:()=>f.db.getSettings(f.settings),persist,getEngine:()=>f.service});
    try {
      f.rpc.changeGlobalOption.mockRejectedValueOnce(new Error('global RPC failure'));
      await expect(writer.save({maxDownloadSpeedKbps:64})).rejects.toThrow(/global RPC failure/);
      expect(persist).not.toHaveBeenCalled();expect(f.db.getSettings(f.settings).maxDownloadSpeedKbps).toBe(0);
      expect(f.manager.updateOptions).not.toHaveBeenCalledWith(expect.objectContaining({maxOverallDownloadLimitKbps:64}));
      await writer.save({maxDownloadSpeedKbps:128});expect(f.db.getSettings(f.settings).maxDownloadSpeedKbps).toBe(128);
    } finally {await f.service.stop();f.db.close();}
  });

  it('rolls back global engine settings on a failed SQLite save', async () => {
    const f=serviceFixture(tmp);
    const writer=new SettingsService({load:()=>f.settings,persist:()=>false,getEngine:()=>f.service});
    try {
      await expect(writer.save({maxDownloadSpeedKbps:64})).rejects.toThrow(/persist preferences/);
      expect(f.rpc.changeGlobalOption).toHaveBeenLastCalledWith(expect.objectContaining({'max-overall-download-limit':'0'}));
      expect(f.manager.updateOptions).toHaveBeenLastCalledWith(expect.objectContaining({maxOverallDownloadLimitKbps:0}));
    } finally {await f.service.stop();f.db.close();}
  });

  it('stops an engine that cannot confirm rollback, retaining persisted preferences', async () => {
    let connected=true;const persist=vi.fn(()=>false);
    const engine={applySettings:vi.fn(async()=>{if(connected)throw new Error('engine unreachable')}),stop:vi.fn(async()=>{connected=false})};
    const f=serviceFixture(tmp);
    try {
      const writer=new SettingsService({load:()=>f.settings,persist,getEngine:()=>engine});
      await expect(writer.save({maxDownloadSpeedKbps:64})).rejects.toThrow(/engine was stopped/);
      expect(engine.stop).toHaveBeenCalledTimes(1);expect(persist).not.toHaveBeenCalled();
      expect(engine.applySettings).toHaveBeenLastCalledWith(f.settings);
    } finally {await f.service.stop();f.db.close();}
  });

  it('serializes concurrent settings updates without dropping previously saved fields', async () => {
    const f=serviceFixture(tmp);const writer=new SettingsService({load:()=>f.db.getSettings(f.settings),persist:p=>f.db.saveSettings(p),getEngine:()=>f.service});
    try {
      await Promise.all([writer.save({maxDownloadSpeedKbps:64}),writer.save({maxUploadSpeedKbps:32})]);
      expect(f.rpc.changeGlobalOption).toHaveBeenLastCalledWith(expect.objectContaining({'max-overall-download-limit':'64K','max-overall-upload-limit':'32K'}));
      expect(f.db.getSettings(f.settings)).toMatchObject({maxDownloadSpeedKbps:64,maxUploadSpeedKbps:32});
    } finally {await f.service.stop();f.db.close();}
  });

  it('reports bandwidth activation/update failure and restores the active profile definition', async () => {
    const f=serviceFixture(tmp); const save=vi.fn(async()=>false);
    const bandwidth=new BandwidthService(f.db,{getSettings:()=>f.db.getSettings(f.settings),saveSettings:save});
    try {
      await expect(bandwidth.activateProfile('normal')).rejects.toThrow(/save bandwidth/);
      expect(bandwidth.getSnapshot().activeProfileId).toBe('unlimited');
      const created=await bandwidth.createProfile({name:'Custom',maxDownloadKbps:100,maxUploadKbps:10});
      const custom=created.profiles.find(p=>p.name==='Custom')!;f.db.saveSettings({activeBandwidthProfileId:custom.id});
      await expect(bandwidth.updateProfile(custom.id,{maxDownloadKbps:200})).rejects.toThrow(/save bandwidth/);
      expect(f.db.getBandwidthProfileById(custom.id)?.maxDownloadKbps).toBe(100);
    } finally {await f.service.stop();f.db.close();}
  });

  it('keeps retries queued while the queue is paused', async () => {
    const f=serviceFixture(tmp);
    try {
      const item=await f.service.addDownload({url:'https://a.test/file.bin',startImmediately:false});
      f.service.pauseQueue();f.db.updateDownload(item.id,{status:'failed'});
      expect((await f.service.retryDownload(item.id))?.status).toBe('queued');expect(f.rpc.addUri).not.toHaveBeenCalled();
      await f.service.resumeQueue();expect(f.db.getDownloadById(item.id)?.status).toBe('active');
    } finally {await f.service.stop();f.db.close();}
  });
});
