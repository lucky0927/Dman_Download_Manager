const { app, BrowserWindow, webContents } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const crypto = require('node:crypto');
const project = path.resolve(__dirname, '..');
const evidence = process.env.DOWNLOADHUB_VERIFICATION_OUTPUT
  ? path.resolve(process.env.DOWNLOADHUB_VERIFICATION_OUTPUT)
  : path.join(project, 'docs/phase05b-hotfix');
const output = path.join(evidence, 'screenshots');
// Software rendering makes screenshots reliable on headless Linux.
app.disableHardwareAcceleration();
fs.mkdirSync(output, { recursive: true });
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'downloadhub-phase05-runtime-'));
fs.mkdirSync(path.join(data, 'downloads'), { recursive: true });
app.setPath('downloads', path.join(data, 'downloads'));
app.setPath('userData', data);
process.env.DOWNLOADHUB_USER_DATA_DIR = data;
const results = [];
const errors = [];
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const server = http.createServer((req, res) => {
  if (req.url === '/fixture.zip') {
    const body = Buffer.alloc(262144, 82);
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': body.length, 'Accept-Ranges': 'bytes' });
    res.end(body);
  } else if (req.url === '/slow') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.write('<title>Slow fixture</title>');
    const timer = setTimeout(() => res.end('finished'), 10000);
    res.on('close', () => clearTimeout(timer));
  } else {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<title>DownloadHub local browser check</title><h1>Embedded browser works</h1><a href="/fixture.zip" download>Download local fixture</a>');
  }
});
async function waitFor(check, label, timeout = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await check()) return;
    await pause(100);
  }
  throw new Error('Timed out: ' + label);
}
function record(name, details = {}) { results.push({ name, ...details }); console.log('PASS', name); }
let primaryWindow;
app.on('browser-window-created', (_, win) => {
  if (primaryWindow) return;
  primaryWindow = win;
  win.webContents.on('render-process-gone', (_, detail) => errors.push(detail));
  win.webContents.on('console-message', ({ level, message }) => {
    if (level === 'error' && !message.includes('fonts.googleapis') && !message.includes('ERR_')) errors.push(message);
  });
  win.webContents.once('did-finish-load', async () => {
    try {
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const origin = `http://127.0.0.1:${server.address().port}`;
      const evaluate = (script) => win.webContents.executeJavaScript(script, true);
      const click = (name) => evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === ${JSON.stringify(name)} || b.textContent.trim().startsWith(${JSON.stringify(name)}) || b.title === ${JSON.stringify(name)}); if (!b) throw Error('Missing button: ' + ${JSON.stringify(name)}); b.click(); })()`);
      const fill = (selector, value) => evaluate(`(() => { const input = document.querySelector(${JSON.stringify(selector)}); if (!input) throw Error('Missing input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)}); input.dispatchEvent(new Event('input', { bubbles: true })); input.dispatchEvent(new Event('change', { bubbles: true })); })()`);
      const shot = async (name) => {
        await pause(200);
        let timer;
        try {
          const image = await Promise.race([win.capturePage(), new Promise((_, reject) => {
            timer = setTimeout(() => reject(Error('Screenshot capture timed out: ' + name)), 15000);
          })]);
          fs.writeFileSync(path.join(output, name + '.png'), image.toPNG());
        } finally { clearTimeout(timer); }
      };
      await waitFor(() => evaluate(`!!document.querySelector('h1') && !!window.electronAPI`), 'renderer');
      const preferences = win.webContents.getLastWebPreferences();
      if (!preferences.sandbox || !preferences.contextIsolation || preferences.nodeIntegration) throw Error('Window security mismatch');
      record('Sandbox, context isolation and disabled Node integration');
      await evaluate(`window.electronAPI.saveSettings({ downloadDir: ${JSON.stringify(path.join(data, 'downloads'))}, notifyOnComplete: false, notifyOnFail: false, browserHomePage: ${JSON.stringify(origin + '/browser')} })`);
      for (const theme of ['dark', 'light']) {
        await click('Settings'); await pause(100);
        await click(theme === 'dark' ? 'Dark Theme' : 'Light Theme');
        const routes = ['Dashboard', 'New Download', 'Library', 'Scheduled', 'Torrents', 'Browser', 'Search', 'Games', 'Software', 'Get Help', 'Account', 'Supported Sites', 'Settings'];
        for (const route of routes) {
          await click(route); await pause(160);
          const state = await evaluate(`({ theme: document.documentElement.dataset.theme, heading: document.querySelector('h1,h2')?.textContent, mainWidth: document.querySelector('main').clientWidth, scrollWidth: document.querySelector('main').scrollWidth, text: document.querySelector('main').innerText.length })`);
          if (state.theme !== theme || state.text < 10 || state.scrollWidth > state.mainWidth + 2) throw Error('Route rendering/overflow failure: ' + route + ' ' + JSON.stringify(state));
          if (route === 'Dashboard' || route === 'New Download') await shot(route.toLowerCase().replace(' ', '-') + '-' + theme);
          record(route + ' / ' + theme, state);
        }
      }
      await click('Dashboard');
      win.setSize(1024, 680); await pause(200); await shot('dashboard-light-1024');
      const overflow = await evaluate(`document.querySelector('main').scrollWidth > document.querySelector('main').clientWidth + 2`);
      if (overflow) throw Error('Dashboard minimum window overflow');
      record('Minimum supported window size: 1024 x 680');
      win.setSize(1440, 1000);
      await click('New Download');
      await fill('#new-download-url', origin + '/fixture.zip');
      await fill('#new-download-dest', path.join(data, 'downloads'));
      await click('Start Download');
      await waitFor(() => evaluate(`window.electronAPI.listDownloads().then(items => items.some(d => d.status === 'completed'))`), 'real HTTP download');
      const file = path.join(data, 'downloads/fixture.zip');
      const received = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
      const expected = crypto.createHash('sha256').update(Buffer.alloc(262144, 82)).digest('hex');
      if (received !== expected) throw Error('Downloaded fixture checksum mismatch');
      record('Renderer submitted real aria2 HTTP download; 262144 bytes verified', { sha256: received });
      // Submit the same output name again through the actual renderer/IPC/engine path.
      await fill('#new-download-url', origin + '/fixture.zip');
      await click('Start Download');
      await waitFor(() => evaluate(`window.electronAPI.listDownloads().then(items => items.filter(d => d.status === 'completed').length === 2)`), 'collision-safe real HTTP download');
      const collisionFile = path.join(data, 'downloads/fixture (1).zip');
      if (!fs.existsSync(collisionFile) || crypto.createHash('sha256').update(fs.readFileSync(collisionFile)).digest('hex') !== expected ||
          crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') !== expected) throw Error('Existing file was changed by colliding download');
      record('Same-name real downloads preserve the first file and verify both payloads');
      const untrusted = new BrowserWindow({ show: false, webPreferences: {
        preload: path.join(project, 'dist-electron/preload/index.js'), sandbox: true, contextIsolation: true, nodeIntegration: false,
      } });
      try {
        await untrusted.loadFile(path.join(project, 'dist/index.html'));
        const rejected = await untrusted.webContents.executeJavaScript(`window.electronAPI.getSettings().then(() => false, error => error.message.includes('Unauthorized IPC sender'))`);
        if (!rejected) throw Error('Unrelated window accessed privileged application IPC');
        record('Privileged IPC rejects a second window even at the exact application URL');
      } finally { untrusted.destroy(); }

      await fill('#new-download-url', origin + '/fixture.zip');
      await fill('#new-download-filename', 'scheduled-fixture.zip');
      await click('Schedule for Later');
      await click('Save Schedule');
      await waitFor(() => evaluate(`window.electronAPI.listSchedules().then(items => items.some(d => d.filename === 'scheduled-fixture.zip' && d.status === 'scheduled'))`), 'schedule from form');
      record('New Download creates persistent schedule with custom filename');
      await click('Browser'); await pause(400);
      await fill('[aria-label="Address or search bar"]', origin + '/browser');
      await evaluate(`document.querySelector('[aria-label="Address or search bar"]').closest('form').requestSubmit()`);
      await waitFor(() => Promise.resolve(webContents.getAllWebContents().some(w => w.getURL() === origin + '/browser' && w.getTitle() === 'DownloadHub local browser check')), 'WebContentsView navigation');
      const browser = webContents.getAllWebContents().find(w => w.getURL() === origin + '/browser');
      const browserSecurity = browser.getLastWebPreferences();
      if (!browserSecurity.sandbox || !browserSecurity.contextIsolation || browserSecurity.nodeIntegration) throw Error('Browser security mismatch');
      if (await browser.executeJavaScript(`typeof window.electronAPI !== 'undefined'`)) throw Error('Remote browser exposed privileged preload');
      if (browser.session === win.webContents.session) throw Error('Remote browser shares application session');
      await fill('[aria-label="Address or search bar"]', origin + '/second');
      await evaluate(`document.querySelector('[aria-label="Address or search bar"]').closest('form').requestSubmit()`);
      await waitFor(() => browser.getURL() === origin + '/second' && !browser.isLoading(), 'second history entry');
      await click('Go back');
      await waitFor(() => browser.getURL() === origin + '/browser' && !browser.isLoading(), 'navigationHistory back');
      await click('Go forward');
      await waitFor(() => browser.getURL() === origin + '/second' && !browser.isLoading(), 'navigationHistory forward');
      record('Browser back and forward through navigationHistory');
      const reloaded = new Promise(resolve => browser.once('did-finish-load', resolve));
      await click('Reload page'); await reloaded;
      record('Browser reload through renderer and IPC');
      const browserTabId = (await evaluate('window.electronAPI.getBrowserState()')).activeTabId;
      await evaluate(`void window.electronAPI.navigateBrowser(${JSON.stringify(browserTabId)}, ${JSON.stringify(origin + '/slow')}).catch(() => {}); true`);
      await waitFor(() => browser.isLoading(), 'slow navigation');
      await click('Stop loading');
      await waitFor(() => !browser.isLoading(), 'stop loading via IPC');
      await evaluate(`window.electronAPI.navigateBrowser(${JSON.stringify(browserTabId)}, ${JSON.stringify(origin + '/browser')})`);
      record('Browser stop through renderer bridge; isolated session');
      await shot('embedded-browser-light');
      await click('Add bookmark');
      await click('Bookmarks');
      await waitFor(() => evaluate(`document.querySelector('main').innerText.includes('Saved Bookmarks')`), 'bookmarks drawer');
      const snapshot = await evaluate(`window.electronAPI.getBrowserState()`);
      record('WebContentsView navigation, bookmark drawer and isolation', { tabs: snapshot.tabs.length });
      await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`);
      await click('Dashboard');
      await shot('dashboard-light-completed');
      await click('Toggle dark and light mode'); await pause(200);
      const before = await evaluate(`localStorage.getItem('downloadhub_theme')`);
      win.webContents.once('did-finish-load', () => {});
      win.webContents.reload();
      await pause(1200);
      const after = await evaluate(`document.documentElement.dataset.theme`);
      if (before !== after) throw Error('Theme did not persist through reload');
      record('Theme persists across renderer reload');
      if (errors.length) throw Error('Renderer errors: ' + JSON.stringify(errors));
      fs.writeFileSync(path.join(evidence, 'runtime-results.json'), JSON.stringify({ versions: process.versions, temporaryUserData: data, results, errors }, null, 2));
      console.log('RUNTIME_CHECK_COMPLETE');
      server.close(); app.quit();
    } catch (error) {
      console.error(error.stack);
      fs.writeFileSync(path.join(evidence, 'runtime-results.json'), JSON.stringify({ temporaryUserData: data, results, errors, failure: error.message }, null, 2));
      server.close(); process.exitCode = 1; app.quit();
    }
  });
});
require(path.join(project, 'dist-electron/main/index.js'));
setTimeout(() => { console.error('Runtime harness timeout'); process.exitCode = 1; app.quit(); }, 90000).unref();
