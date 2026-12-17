const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const DATA_DIR = path.join(app.getPath('userData'), 'bulka-data');
const FILES_DIR = path.join(DATA_DIR, 'files');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const STATS_FILE = path.join(DATA_DIR, 'stats.json');
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const FILES_META = path.join(DATA_DIR, 'files.json');

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(FILES_DIR)) fs.mkdirSync(FILES_DIR, { recursive: true });
}
function readJson(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) { return fallback; }
}
function writeJson(file, data) {
  try { fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8'); return true; }
  catch (e) { return false; }
}

let mainWindow;
function createWindow() {
  ensureDirs();
  mainWindow = new BrowserWindow({
    width: 1200, height: 820, minWidth: 800, minHeight: 600,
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

ipcMain.handle('users:get', () => readJson(USERS_FILE, []));
ipcMain.handle('users:save', (e, users) => writeJson(USERS_FILE, users));
ipcMain.handle('stats:get', () => readJson(STATS_FILE, { total: 0, byKey: {} }));
ipcMain.handle('stats:save', (e, stats) => writeJson(STATS_FILE, stats));
ipcMain.handle('settings:get', () => readJson(SETTINGS_FILE, {}));
ipcMain.handle('settings:save', (e, s) => writeJson(SETTINGS_FILE, s));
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
