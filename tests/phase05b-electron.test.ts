// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import type { WebContents } from 'electron';
import { wrapElectronWebContents } from '../electron/services/browser/browser-manager';

describe('Electron 45 browser adapter', () => {
  it('uses navigationHistory and preserves reload/stop delegation', () => {
    const navigationHistory = { canGoBack: vi.fn(() => true), canGoForward: vi.fn(() => false), goBack: vi.fn(), goForward: vi.fn() };
    const removed = () => { throw new Error('Deprecated WebContents history API used'); };
    const wc = { navigationHistory, canGoBack: removed, canGoForward: removed,
      goBack: removed, goForward: removed, reload: vi.fn(), stop: vi.fn() };
    const browser = wrapElectronWebContents(wc as unknown as WebContents);
    expect(browser.canGoBack()).toBe(true);
    expect(browser.canGoForward()).toBe(false);
    browser.goBack(); browser.goForward(); browser.reload(); browser.stop();
    for (const fn of Object.values(navigationHistory)) expect(fn).toHaveBeenCalledOnce();
    expect(wc.reload).toHaveBeenCalledOnce(); expect(wc.stop).toHaveBeenCalledOnce();
  });
});
