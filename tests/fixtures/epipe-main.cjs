// Isolated fault probe, never loaded by the application itself.
const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow, dialog } = require('electron');
const profile = process.env.DOWNLOADHUB_PROBE_PROFILE;
const report = process.env.DOWNLOADHUB_PROBE_REPORT;
const record = data => fs.appendFileSync(report, JSON.stringify({ pid: process.pid, ...data }) + '\n');
app.setPath('userData', profile);
app.setPath('downloads', path.join(profile, 'downloads'));
process.env.DOWNLOADHUB_USER_DATA_DIR = profile;
BrowserWindow.prototype.show = function () {};
dialog.showErrorBox = (title, content) => record({ event: 'dialog', title, content });
process.on('uncaughtExceptionMonitor', error => record({ event: 'uncaught', code: error.code, message: error.message, stack: error.stack }));
process.on('warning', warning => record({ event: 'warning', message: warning.message }));
const originalError = console.error.bind(console);
console.error = (...args) => {
  record({ event: 'console.error', values: args.map(value => value instanceof Error ? { message: value.message, stack: value.stack } : String(value)) });
  originalError(...args);
};
const Database = require(process.env.DOWNLOADHUB_PROBE_SQLITE || 'better-sqlite3');
const prepare = Database.prototype.prepare;
let inject = false;
Database.prototype.prepare = function (sql, ...args) {
  if (inject && /SELECT key, value FROM settings/.test(sql)) throw Error('Injected isolated settings read failure');
  return prepare.call(this, sql, ...args);
};
app.once('browser-window-created', (_, window) => window.webContents.once('did-finish-load', () => {
  record({ event: 'window-ready' });
  const timer = setInterval(async () => {
    if (!fs.existsSync(path.join(profile, 'trigger'))) return;
    clearInterval(timer);
    inject = true;
    process.stdout.write('Closed stdout reproduction\n');
    process.emitWarning('Isolated warning retained after output closes');
    try {
      const result = await window.webContents.executeJavaScript(`window.electronAPI.getSettings().then(settings=>({accepted:true,theme:settings.theme}),error=>({accepted:false,message:error.message}))`);
      record({ event: 'settings-result', ...result });
    } finally { inject = false; }
  }, 50);
}));
record({ event: 'started' });
require(process.env.DOWNLOADHUB_PROBE_MAIN || path.resolve(__dirname, '../../dist-electron/main/index.js'));
