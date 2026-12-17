const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const https = require('https');
const { spawn } = require('child_process');

const DATA_DIR = path.join(app.getPath('userData'), 'bulka-data');
const FILES_DIR = path.join(DATA_DIR, 'files');
const CHAT_IMAGES_DIR = path.join(DATA_DIR, 'chat-images');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const STATS_FILE = path.join(DATA_DIR, 'stats.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const FILES_META = path.join(DATA_DIR, 'files.json');
const CHAT_FILE = path.join(DATA_DIR, 'chat.json');
const FRIENDS_FILE = path.join(DATA_DIR, 'friends.json');

const GITHUB_OWNER = 'OFFICIALBULKA';
const GITHUB_REPO  = 'bulka-app';

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(FILES_DIR)) fs.mkdirSync(FILES_DIR, { recursive: true });
  if (!fs.existsSync(CHAT_IMAGES_DIR)) fs.mkdirSync(CHAT_IMAGES_DIR, { recursive: true });
}

function readJson(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) { return fallback; }
}

function writeJson(file, data) {
  try {
    fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
    return true;
  } catch (e) { return false; }
}

let mainWindow;

function createWindow() {
  ensureDirs();
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 820,
    minWidth: 800,
    minHeight: 600,
    backgroundColor: '#000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  mainWindow.setMenuBarVisibility(false);
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.whenReady().then(createWindow);
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });

// ===== Пользователи =====
ipcMain.handle('users:get', () => readJson(USERS_FILE, []));
ipcMain.handle('users:save', (e, users) => writeJson(USERS_FILE, users));

// ===== Статистика =====
ipcMain.handle('stats:get', () => readJson(STATS_FILE, { total: 0, byKey: {} }));
ipcMain.handle('stats:save', (e, stats) => writeJson(STATS_FILE, stats));

// ===== Настройки =====
ipcMain.handle('settings:get', () => readJson(SETTINGS_FILE, {}));
ipcMain.handle('settings:save', (e, s) => writeJson(SETTINGS_FILE, s));

// ===== Файлы =====
ipcMain.handle('files:list', () => readJson(FILES_META, []));

ipcMain.handle('files:chooseAndUpload', async () => {
  const res = await dialog.showOpenDialog(mainWindow, { properties: ['openFile'] });
  if (res.canceled || !res.filePaths[0]) return { ok: false, canceled: true };
  const src = res.filePaths[0];
  const name = path.basename(src);
  const id = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  const safeName = id + '__' + name.replace(/[\\/:*?"<>|]/g, '_');
  const dest = path.join(FILES_DIR, safeName);
  try {
    fs.copyFileSync(src, dest);
    const stat = fs.statSync(dest);
    const meta = readJson(FILES_META, []);
    const entry = { id, name, storedName: safeName, size: stat.size, date: new Date().toISOString() };
    meta.push(entry);
    writeJson(FILES_META, meta);
    return { ok: true, entry };
  } catch (err) { return { ok: false, error: err.message }; }
});

ipcMain.handle('files:delete', (e, id) => {
  try {
    const meta = readJson(FILES_META, []);
    const idx = meta.findIndex(f => f.id === id);
    if (idx === -1) return { ok: false, error: 'not found' };
    const filePath = path.join(FILES_DIR, meta[idx].storedName);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    meta.splice(idx, 1);
    writeJson(FILES_META, meta);
    return { ok: true };
  } catch (err) { return { ok: false, error: err.message }; }
});

ipcMain.handle('files:download', async (e, id) => {
  const meta = readJson(FILES_META, []);
  const f = meta.find(x => x.id === id);
  if (!f) return { ok: false, error: 'not found' };
  const src = path.join(FILES_DIR, f.storedName);
  if (!fs.existsSync(src)) return { ok: false, error: 'file missing' };
  const res = await dialog.showSaveDialog(mainWindow, { defaultPath: f.name });
  if (res.canceled || !res.filePath) return { ok: false, canceled: true };
  try { fs.copyFileSync(src, res.filePath); return { ok: true, path: res.filePath }; }
  catch (err) { return { ok: false, error: err.message }; }
});

ipcMain.handle('files:openFolder', () => { shell.openPath(FILES_DIR); return { ok: true }; });

// ===== ЧАТ И ДРУЗЬЯ =====
ipcMain.handle('chat:get', () => readJson(CHAT_FILE, []));
ipcMain.handle('chat:save', (e, messages) => writeJson(CHAT_FILE, messages));

ipcMain.handle('friends:get', () => readJson(FRIENDS_FILE, []));
ipcMain.handle('friends:save', (e, list) => writeJson(FRIENDS_FILE, list));

ipcMain.handle('chat:chooseAndSendPhoto', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    properties: ['openFile'],
    filters: [{ name: 'Изображения', extensions: ['png','jpg','jpeg','gif','webp','bmp'] }]
  });
  if (res.canceled || !res.filePaths[0]) return { ok: false, canceled: true };
  const src = res.filePaths[0];
  const name = path.basename(src);
  const id = Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  const safeName = id + '__' + name.replace(/[\\/:*?"<>|]/g, '_');
  const dest = path.join(CHAT_IMAGES_DIR, safeName);
  try {
    fs.copyFileSync(src, dest);
    return { ok: true, fileName: safeName, originalName: name };
  } catch (err) { return { ok: false, error: err.message }; }
});

ipcMain.handle('chat:openImage', (e, fileName) => {
  const full = path.join(CHAT_IMAGES_DIR, fileName);
  if (fs.existsSync(full)) shell.openPath(full);
  return { ok: true };
});
// ===== ГОЛОСОВЫЕ КОМНАТЫ =====
const VOICE_FILE = path.join(DATA_DIR, 'voice.json');

ipcMain.handle('voice:get', () => readJson(VOICE_FILE, []));
ipcMain.handle('voice:save', (e, rooms) => writeJson(VOICE_FILE, rooms));
// ===== ОБНОВЛЕНИЯ =====
ipcMain.handle('updates:currentVersion', () => app.getVersion());

ipcMain.handle('updates:check', () => {
  return new Promise((resolve) => {
    const options = {
      hostname: 'api.github.com',
      path: `/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`,
      headers: { 'User-Agent': 'BULKA-App' }
    };
    https.get(options, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (json.message) return resolve({ ok: false, error: json.message });
          if (!json.tag_name) return resolve({ ok: false, error: 'Релизов пока нет' });
          const asset = (json.assets || []).find(a => /\.exe$/i.test(a.name));
          resolve({
            ok: true,
            version: String(json.tag_name).replace(/^v/, ''),
            name: json.name || json.tag_name,
            body: json.body || '',
            publishedAt: json.published_at,
            downloadUrl: asset ? asset.browser_download_url : null,
            htmlUrl: json.html_url
          });
        } catch (e) {
          resolve({ ok: false, error: 'Ошибка разбора ответа GitHub' });
        }
      });
    }).on('error', (err) => resolve({ ok: false, error: err.message }));
  });
});

function downloadToFile(url, dest, resolve) {
  const file = fs.createWriteStream(dest);
  https.get(url, { headers: { 'User-Agent': 'BULKA-App' } }, (res) => {
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
      file.close();
      try { fs.unlinkSync(dest); } catch (e) {}
      return downloadToFile(res.headers.location, dest, resolve);
    }
    res.pipe(file);
    file.on('finish', () => {
      file.close(() => {
        try {
          const child = spawn(dest, [], { detached: true, stdio: 'ignore' });
          child.unref();
          resolve({ ok: true, path: dest });
        } catch (err) { resolve({ ok: false, error: err.message }); }
      });
    });
  }).on('error', (err) => {
    try { fs.unlinkSync(dest); } catch (e) {}
    resolve({ ok: false, error: err.message });
  });
}

ipcMain.handle('updates:download', (e, url) => {
  return new Promise((resolve) => {
    const dest = path.join(app.getPath('temp'), 'BULKA-Update-Setup.exe');
    downloadToFile(url, dest, resolve);
  });
});

ipcMain.handle('updates:openRelease', (e, url) => {
  if (url) shell.openExternal(url);
  return { ok: true };
});
