const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('bulkaAPI', {
  users: {
    get: () => ipcRenderer.invoke('users:get'),
    save: (u) => ipcRenderer.invoke('users:save', u)
  },
  stats: {
    get: () => ipcRenderer.invoke('stats:get'),
    save: (s) => ipcRenderer.invoke('stats:save', s)
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    save: (s) => ipcRenderer.invoke('settings:save', s)
  },
  files: {
    list: () => ipcRenderer.invoke('files:list'),
    chooseAndUpload: () => ipcRenderer.invoke('files:chooseAndUpload'),
    delete: (id) => ipcRenderer.invoke('files:delete', id),
    download: (id) => ipcRenderer.invoke('files:download', id),
    openFolder: () => ipcRenderer.invoke('files:openFolder')
  },
  chat: {
    get: () => ipcRenderer.invoke('chat:get'),
    save: (m) => ipcRenderer.invoke('chat:save', m),
    chooseAndSendPhoto: () => ipcRenderer.invoke('chat:chooseAndSendPhoto'),
    openImage: (fileName) => ipcRenderer.invoke('chat:openImage', fileName)
  },
  friends: {
    get: () => ipcRenderer.invoke('friends:get'),
    save: (list) => ipcRenderer.invoke('friends:save', list)
  },
  voice: {
    get: () => ipcRenderer.invoke('voice:get'),
    save: (rooms) => ipcRenderer.invoke('voice:save', rooms)
  },
  updates: {
    check: () => ipcRenderer.invoke('updates:check'),
    download: (url) => ipcRenderer.invoke('updates:download', url),
    currentVersion: () => ipcRenderer.invoke('updates:currentVersion'),
    openRelease: (url) => ipcRenderer.invoke('updates:openRelease', url)
  }
});
