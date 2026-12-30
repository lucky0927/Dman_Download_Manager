import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const releaseDir = path.resolve(process.env.DOWNLOADHUB_RELEASE_DIR || path.join(rootDir, 'release'));
const checksums = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'resources', 'bin', 'checksums.json'), 'utf8')
);

function assertExists(filePath, label) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing ${label}: ${filePath}`);
  }
}

function sha256(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function verifyCommonIconsAndLicenses(resourcesDir) {
  assertExists(path.join(resourcesDir, 'icons', 'tray-icon.png'), 'tray icon PNG');
  assertExists(path.join(resourcesDir, 'icons', 'icon.png'), 'app icon PNG');
  assertExists(path.join(resourcesDir, 'icons', 'icon.ico'), 'app icon ICO');
  assertExists(path.join(resourcesDir, 'licenses', 'aria2', 'COPYING'), 'aria2 GPL COPYING');
  assertExists(
    path.join(resourcesDir, 'licenses', 'aria2', 'SOURCE_AVAILABILITY.txt'),
    'aria2 GPL source notice'
  );
  assertExists(
    path.join(resourcesDir, 'app.asar.unpacked', 'node_modules', 'better-sqlite3', 'build', 'Release', 'better_sqlite3.node'),
    'unpacked better_sqlite3.node native addon'
  );
}

// 1. Source icon & checksum check
execFileSync(process.execPath, [path.join(rootDir, 'scripts', 'verify-checksums.mjs')], {
  stdio: 'inherit',
});
assertExists(path.join(rootDir, 'resources', 'icons', 'icon.ico'), 'source icon.ico');
assertExists(path.join(rootDir, 'resources', 'icons', 'icon.png'), 'source icon.png');
assertExists(path.join(rootDir, 'resources', 'icons', 'tray-icon.png'), 'source tray-icon.png');

// 2. Verify Linux unpacked & packaged artifacts if present
const linuxUnpacked = path.join(releaseDir, 'linux-unpacked');
const winUnpacked = path.join(releaseDir, 'win-unpacked');

if (!fs.existsSync(linuxUnpacked) && !fs.existsSync(winUnpacked)) {
  throw new Error(
    `No unpacked build directory found in ${releaseDir}. Run "npm run package:linux" or "npm run package:win" first.`
  );
}

if (fs.existsSync(linuxUnpacked)) {
  const resDir = path.join(linuxUnpacked, 'resources');
  verifyCommonIconsAndLicenses(resDir);

  const aria2Bin = path.join(resDir, 'bin', 'aria2c');
  assertExists(aria2Bin, 'packaged Linux aria2c binary');
  const stat = fs.statSync(aria2Bin);
  if (process.platform !== 'win32' && (stat.mode & 0o111) === 0) {
    throw new Error(`Packaged Linux aria2c is not executable: ${aria2Bin}`);
  }
  const actualSha = sha256(aria2Bin);
  const expectedSha = checksums.files['linux/aria2c'].sha256;
  if (actualSha !== expectedSha) {
    throw new Error(`Packaged aria2c checksum mismatch: expected ${expectedSha}, got ${actualSha}`);
  }

  const libAria2 = path.join(resDir, 'bin', 'libaria2.so.0');
  assertExists(libAria2, 'packaged Linux libaria2.so.0');
  if (sha256(libAria2) !== checksums.files['linux/libaria2.so.0'].sha256) {
    throw new Error('Packaged libaria2.so.0 checksum mismatch');
  }

  // Verify chrome-sandbox exists inside Electron binary folder
  assertExists(path.join(linuxUnpacked, 'chrome-sandbox'), 'Electron chrome-sandbox binary');
  console.log('OK: Linux unpacked package verified (aria2c, libaria2.so.0, better_sqlite3.node, icons, licenses).');

  // Inspect release/*.deb and release/*.AppImage if present
  const releaseEntries = fs.readdirSync(releaseDir);
  const debFiles = releaseEntries.filter((f) => f.endsWith('.deb'));
  const appImages = releaseEntries.filter((f) => f.endsWith('.AppImage'));

  for (const deb of debFiles) {
    const debPath = path.join(releaseDir, deb);
    const info = execFileSync('dpkg-deb', ['-I', debPath], { encoding: 'utf8' });
    const contents = execFileSync('dpkg-deb', ['-c', debPath], { encoding: 'utf8' });
    if (!info.includes('aria2')) {
      throw new Error(`.deb package ${deb} missing aria2 dependency metadata`);
    }
    if (!contents.includes('.desktop') || !contents.includes('resources/bin/aria2c') || !contents.includes('better_sqlite3.node')) {
      throw new Error(`.deb package ${deb} missing expected desktop, aria2c, or better_sqlite3.node entries`);
    }
    const desktopEntry = execFileSync(
      'sh',
      ['-c', `dpkg-deb --fsys-tarfile "${debPath}" | tar -xOf - ./usr/share/applications/downloadhub.desktop`],
      { encoding: 'utf8' }
    );
    if (!desktopEntry.includes('Categories=Network;FileTransfer;') || desktopEntry.includes('[object Object]')) {
      throw new Error(`.deb desktop entry invalid:\n${desktopEntry}`);
    }
    console.log(`OK: Verified .deb package ${deb}`);
  }

  for (const img of appImages) {
    const imgPath = path.join(releaseDir, img);
    const st = fs.statSync(imgPath);
    if (st.size < 10_000_000 || (process.platform !== 'win32' && (st.mode & 0o111) === 0)) {
      throw new Error(`Invalid or non-executable AppImage: ${imgPath}`);
    }
    console.log(`OK: Verified AppImage ${img} (${(st.size / (1024 * 1024)).toFixed(1)} MB)`);
  }
}

if (fs.existsSync(winUnpacked)) {
  const resDir = path.join(winUnpacked, 'resources');
  verifyCommonIconsAndLicenses(resDir);
  const aria2Exe = path.join(resDir, 'bin', 'aria2c.exe');
  assertExists(aria2Exe, 'packaged Windows aria2c.exe');
  if (sha256(aria2Exe) !== checksums.files['win32/aria2c.exe'].sha256) {
    throw new Error('Packaged aria2c.exe checksum mismatch');
  }
  const winExes = fs.readdirSync(releaseDir).filter((f) => f.endsWith('.exe'));
  if (winExes.length === 0) {
    throw new Error(`No Windows NSIS .exe installer found in ${releaseDir}`);
  }
  for (const exe of winExes) {
    const exePath = path.join(releaseDir, exe);
    const st = fs.statSync(exePath);
    if (st.size < 10_000_000) {
      throw new Error(`Windows NSIS installer too small (${st.size} bytes): ${exePath}`);
    }
    console.log(`OK: Verified Windows NSIS installer ${exe} (${(st.size / (1024 * 1024)).toFixed(1)} MB)`);
  }
  console.log('OK: Windows unpacked package verified (aria2c.exe, better_sqlite3.node, icons, licenses).');
}
