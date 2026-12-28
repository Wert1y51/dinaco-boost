const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('dinaco', {
  // Window
  minimize: () => ipcRenderer.invoke('win:minimize'),
  toggleMaximize: () => ipcRenderer.invoke('win:maximize'),
  close: () => ipcRenderer.invoke('win:close'),
  isMaximized: () => ipcRenderer.invoke('win:isMaximized'),
  onMaximized: (cb) => {
    const fn = (_, v) => cb(v);
    ipcRenderer.on('win:maximized', fn);
    return () => ipcRenderer.removeListener('win:maximized', fn);
  },

  // Admin
  getAdminStatus: () => ipcRenderer.invoke('app:getAdminStatus'),
  relaunchAsAdmin: () => ipcRenderer.invoke('app:relaunchAsAdmin'),
  openExternal: (url) => ipcRenderer.invoke('app:openExternal', url),

  // Scan
  scanSystem: () => ipcRenderer.invoke('system:scan'),
  onScanProgress: (cb) => {
    const fn = (_, data) => cb(data);
    ipcRenderer.on('scan:progress', fn);
    return () => ipcRenderer.removeListener('scan:progress', fn);
  },

  // Tweaks
  applyTweaks: (ids) => ipcRenderer.invoke('tweaks:apply', ids),
  revertTweaks: (ids) => ipcRenderer.invoke('tweaks:revert', ids),
  revertAllTweaks: () => ipcRenderer.invoke('tweaks:revertAll'),
  onTweakProgress: (cb) => {
    const fn = (_, data) => cb(data);
    ipcRenderer.on('tweak:progress', fn);
    return () => ipcRenderer.removeListener('tweak:progress', fn);
  },
  getHistory: () => ipcRenderer.invoke('tweaks:getHistory'),
  exportProfile: (data) => ipcRenderer.invoke('tweaks:exportProfile', data),
  importProfile: () => ipcRenderer.invoke('tweaks:importProfile'),

  // Safety
  createRestorePoint: (desc) => ipcRenderer.invoke('safety:createRestorePoint', desc),

  // Cleaner / Startup / RAM
  cleanJunk: (targetIds) => ipcRenderer.invoke('cleaner:run', targetIds),
  toggleStartup: (item, enabled) => ipcRenderer.invoke('startup:toggle', { item, enabled }),
  trimRam: () => ipcRenderer.invoke('ram:trim'),

  // Games
  optimizeGame: (payload) => ipcRenderer.invoke('games:optimize', payload),
  revertGame: (payload) => ipcRenderer.invoke('games:revert', payload),
  pickGameExe: () => ipcRenderer.invoke('games:pickExe'),
  addCustomGame: (entry) => ipcRenderer.invoke('games:addCustom', entry),
  boostAndLaunch: (payload) => ipcRenderer.invoke('games:boostLaunch', payload),

  // Telemetry
  getTelemetry: (includeProcesses = false) => ipcRenderer.invoke('telemetry:snapshot', includeProcesses),
  pingServers: () => ipcRenderer.invoke('telemetry:pingServers'),
  toggleGameFocus: (enable) => ipcRenderer.invoke('app:toggleGameFocus', enable),
  killProcess: (pid) => ipcRenderer.invoke('process:kill', pid),

  // Updates
  getAppVersion: () => ipcRenderer.invoke('app:getVersion'),
  checkForUpdates: () => ipcRenderer.invoke('updater:check'),
  installUpdate: (downloadUrl) => ipcRenderer.invoke('updater:install', downloadUrl),
  rebootToBios: () => ipcRenderer.invoke('app:rebootToBios'),
});
