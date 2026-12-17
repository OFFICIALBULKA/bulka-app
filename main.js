// ===== Обновления =====
const https = require('https');
const { spawn } = require('child_process');

// Проверка последнего релиза на GitHub
ipcMain.handle('updates:check', async () => {
  return new Promise((resolve) => {
    const options = {
      hostname: 'api.github.com',
      path: '/repos/OFFICIALBULKA/bulka-app/releases/latest',
      headers: { 'User-Agent': 'BULKA-App' }
    };
    https.get(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          if (!json.tag_name) return resolve({ ok: false, error: 'Релизов пока нет' });
          // Ищем .exe-ассет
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
    }).on('error', (err) => {
      resolve({ ok: false, error: err.message });
    });
  });
});

// Скачать установщик и запустить его
ipcMain.handle('updates:download', async (e, url) => {
  return new Promise((resolve) => {
    const fileName = 'BULKA-Update-Setup.exe';
    const dest = path.join(app.getPath('temp'), fileName);
    const file = fs.createWriteStream(dest);

    https.get(url, { headers: { 'User-Agent': 'BULKA-App' } }, (res) => {
      // Если редирект — переходим по новому адресу
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        file.close();
        try { fs.unlinkSync(dest); } catch (err) {}
        return resolve(ipcMain.emit('__redirect', url, res.headers.location) || downloadFollow(res.headers.location, dest, resolve));
      }
      res.pipe(file);
      file.on('finish', () => {
        file.close(() => {
          try {
            // Запускаем установщик
            const child = spawn(dest, [], { detached: true, stdio: 'ignore' });
            child.unref();
            resolve({ ok: true, path: dest });
          } catch (err) {
            resolve({ ok: false, error: err.message });
          }
        });
      });
    }).on('error', (err) => {
      try { fs.unlinkSync(dest); } catch (e) {}
      resolve({ ok: false, error: err.message });
    });
  });
});

function downloadFollow(url, dest, resolve) {
  const file = fs.createWriteStream(dest);
  https.get(url, { headers: { 'User-Agent': 'BULKA-App' } }, (res) => {
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
      file.close();
      try { fs.unlinkSync(dest); } catch (e) {}
      return downloadFollow(res.headers.location, dest, resolve);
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
  }).on('error', (err) => resolve({ ok: false, error: err.message }));
}

ipcMain.handle('updates:currentVersion', () => app.getVersion());
