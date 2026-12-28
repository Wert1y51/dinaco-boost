const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { spawn, execFile } = require('child_process');
const { isAdmin, escapePSString } = require('./engine/psRunner.cjs');
const { performFullScan, scanTweakStates, computeScores, buildSmartInsights, scanJunk, scanStartup } = require('./engine/scanner.cjs');
const { applyTweaks, revertTweaks, revertAll, createRestorePoint, cleanJunk, toggleStartupItem, trimRam, toggleGameFocus, getHistory } = require('./engine/tweakEngine.cjs');
const { optimizeGame, revertGame, boostAndLaunch, saveCustomGame, discoverGames } = require('./engine/gameOptimizer.cjs');
const { getSnapshot, killProcessByPid, pingGameServers } = require('./engine/telemetry.cjs');
const { checkForUpdates, downloadAndApplyUpdate } = require('./engine/updater.cjs');
const { TWEAKS, getPublicTweakMeta } = require('./engine/tweaksCatalog.cjs');

let mainWindow = null;
let lastHardware = null;

function getAppVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));
    return pkg.version || '1.2.0';
  } catch {
    return '1.2.0';
  }
}

function sendToWindow(channel, data) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, data);
  }
}

const verifyLaunch = process.argv.includes('--verify-launch');

function createWindow() {
  const iconPath = path.join(__dirname, '../assets/icon.png');
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 860,
    minWidth: 1120,
    minHeight: 720,
    frame: false,
    show: false,
    backgroundColor: '#060709',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (!verifyLaunch) {
      mainWindow.show();
    }
  });

  if (verifyLaunch) {
    const os = require('os');
    mainWindow.webContents.once('did-finish-load', async () => {
      try {
        const hasApi = await mainWindow.webContents.executeJavaScript('typeof window.dinaco === "object" && typeof window.dinaco.scanSystem === "function"');
        fs.writeFileSync(path.join(os.tmpdir(), 'dinaco_verify_ok.txt'), hasApi ? 'OK' : 'NO_API', 'utf8');
      } catch (err) {
        fs.writeFileSync(path.join(os.tmpdir(), 'dinaco_verify_ok.txt'), `ERR:${err?.message || 'unknown'}`, 'utf8');
      }
      app.quit();
    });
  }

  mainWindow.on('maximize', () => {
    sendToWindow('win:maximized', true);
  });
  mainWindow.on('unmaximize', () => {
    sendToWindow('win:maximized', false);
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }
}

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  toggleGameFocus(false).catch(() => {});
});

// Helper to refresh only tweak states after apply/revert
async function refreshTweakStates() {
  const states = await scanTweakStates();
  const tweaks = TWEAKS.map((t) => ({
    ...getPublicTweakMeta(t, lastHardware),
    applied: !!states[t.id],
  })).sort((a, b) => {
    if (a.recommended !== b.recommended) return a.recommended ? -1 : 1;
    return b.priority - a.priority;
  });
  const scores = computeScores(tweaks);
  const insights = lastHardware ? buildSmartInsights(lastHardware, tweaks) : [];
  return {
    tweaks,
    scores: {
      overall: scores.score,
      potential: scores.potentialScore,
      byCategory: scores.categoryScores,
    },
    insights,
    statsUpdate: {
      appliedTweaks: tweaks.filter((t) => t.applied).length,
      recommendedPending: tweaks.filter((t) => t.recommended && !t.applied).length,
    },
  };
}

// ===== Window Controls =====
ipcMain.handle('win:minimize', () => mainWindow?.minimize());
ipcMain.handle('win:maximize', () => {
  if (!mainWindow) return false;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
    return false;
  }
  mainWindow.maximize();
  return true;
});
ipcMain.handle('win:close', () => mainWindow?.close());
ipcMain.handle('win:isMaximized', () => mainWindow?.isMaximized() || false);

// ===== App / Admin =====
ipcMain.handle('app:getAdminStatus', async () => {
  return { isAdmin: await isAdmin(true) };
});

ipcMain.handle('app:relaunchAsAdmin', async () => {
  const exePath = process.execPath;
  const escapedExe = escapePSString(exePath);
  let psCmd;
  if (app.isPackaged) {
    psCmd = `try { Start-Process -FilePath '${escapedExe}' -Verb RunAs -PassThru -ErrorAction Stop | Out-Null; exit 0 } catch { exit 1 }`;
  } else {
    const appDir = path.resolve(__dirname, '..').replace(/[\\/]+$/, '');
    const escapedDir = escapePSString(appDir);
    psCmd = `try { Start-Process -FilePath '${escapedExe}' -ArgumentList '.' -WorkingDirectory '${escapedDir}' -Verb RunAs -PassThru -ErrorAction Stop | Out-Null; exit 0 } catch { exit 1 }`;
  }
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', psCmd],
      { windowsHide: true, timeout: 60000 },
      (err) => {
        if (err) {
          resolve({ ok: false, canceled: true });
          return;
        }
        resolve({ ok: true });
        setTimeout(() => app.quit(), 300);
      }
    );
  });
});

ipcMain.handle('app:openExternal', async (_, url) => {
  if (typeof url === 'string' && (url.startsWith('http://') || url.startsWith('https://'))) {
    await shell.openExternal(url);
  }
});

// Attach native Windows .exe icon fallback for custom/non-catalog games
async function attachGameIcons(games) {
  if (!Array.isArray(games)) return games;
  await Promise.all(
    games.map(async (g) => {
      if (g.iconKey || !g.exePath || !fs.existsSync(g.exePath)) return;
      try {
        const img = await app.getFileIcon(g.exePath, { size: 'large' });
        if (img && !img.isEmpty()) {
          g.iconDataUrl = img.toDataURL();
        }
      } catch {}
    })
  );
  return games;
}

// ===== Full Scan =====
ipcMain.handle('system:scan', async () => {
  const data = await performFullScan((prog) => {
    sendToWindow('scan:progress', prog);
  });
  await attachGameIcons(data.games);
  lastHardware = data.hardware;
  return data;
});

// ===== Tweaks =====
ipcMain.handle('tweaks:apply', async (_, tweakIds) => {
  const result = await applyTweaks(tweakIds, (prog) => {
    sendToWindow('tweak:progress', prog);
  });
  const updated = await refreshTweakStates();
  return { ...result, updated };
});

ipcMain.handle('tweaks:revert', async (_, tweakIds) => {
  const result = await revertTweaks(tweakIds, (prog) => {
    sendToWindow('tweak:progress', prog);
  });
  const updated = await refreshTweakStates();
  return { ...result, updated };
});

ipcMain.handle('tweaks:revertAll', async () => {
  const result = await revertAll((prog) => {
    sendToWindow('tweak:progress', prog);
  });
  const updated = await refreshTweakStates();
  return { ...result, updated };
});

ipcMain.handle('tweaks:getHistory', async () => {
  return getHistory();
});

ipcMain.handle('tweaks:exportProfile', async (_, profileData) => {
  const { filePath, canceled } = await dialog.showSaveDialog(mainWindow, {
    title: 'Экспорт профиля Dinaco Boost',
    defaultPath: 'dinaco-boost-profile.json',
    filters: [{ name: 'Профиль Dinaco Boost', extensions: ['json'] }],
  });
  if (canceled || !filePath) return { ok: false, canceled: true };
  fs.writeFileSync(filePath, JSON.stringify({
    app: 'Dinaco Boost',
    version: getAppVersion(),
    exportedAt: new Date().toISOString(),
    ...profileData,
  }, null, 2), 'utf8');
  return { ok: true, filePath };
});

ipcMain.handle('tweaks:importProfile', async () => {
  const { filePaths, canceled } = await dialog.showOpenDialog(mainWindow, {
    title: 'Импорт профиля Dinaco Boost',
    filters: [{ name: 'Профиль Dinaco Boost', extensions: ['json'] }],
    properties: ['openFile'],
  });
  if (canceled || !filePaths?.[0]) return { ok: false, canceled: true };
  try {
    const raw = JSON.parse(fs.readFileSync(filePaths[0], 'utf8'));
    const ids = Array.isArray(raw.tweakIds) ? raw.tweakIds : [];
    return { ok: true, tweakIds: ids, filePath: filePaths[0] };
  } catch {
    return { ok: false, error: 'Некорректный файл профиля JSON' };
  }
});

// ===== Safety =====
ipcMain.handle('safety:createRestorePoint', async (_, description) => {
  return createRestorePoint(description || 'Dinaco Boost Backup');
});

// ===== Cleaner & Startup =====
ipcMain.handle('cleaner:run', async (_, targetIds) => {
  const res = await cleanJunk(targetIds);
  const junk = await scanJunk();
  return { ...res, junk };
});

ipcMain.handle('startup:toggle', async (_, payload) => {
  const res = await toggleStartupItem(payload.item, payload.enabled);
  const startup = await scanStartup();
  return { ...res, startup };
});

ipcMain.handle('ram:trim', async () => {
  return trimRam();
});

// ===== Games =====
ipcMain.handle('games:optimize', async (_, payload) => {
  const res = await optimizeGame(payload);
  const games = await attachGameIcons(await discoverGames(lastHardware));
  return { ...res, games };
});

ipcMain.handle('games:revert', async (_, payload) => {
  const res = await revertGame(payload);
  const games = await attachGameIcons(await discoverGames(lastHardware));
  return { ...res, games };
});

ipcMain.handle('games:pickExe', async () => {
  const { filePaths, canceled } = await dialog.showOpenDialog(mainWindow, {
    title: 'Выберите исполняемый файл игры (.exe)',
    filters: [{ name: 'Приложения Windows', extensions: ['exe'] }],
    properties: ['openFile'],
  });
  if (canceled || !filePaths?.[0]) return { ok: false, canceled: true };
  return { ok: true, exePath: filePaths[0] };
});

ipcMain.handle('games:addCustom', async (_, entry) => {
  const added = saveCustomGame(entry);
  const games = await attachGameIcons(await discoverGames(lastHardware));
  return { ok: true, added, games };
});

ipcMain.handle('games:boostLaunch', async (_, payload) => {
  return boostAndLaunch(payload);
});

// ===== Telemetry & Processes =====
ipcMain.handle('telemetry:snapshot', async (_, includeProcesses) => {
  return getSnapshot(!!includeProcesses);
});

ipcMain.handle('telemetry:pingServers', async () => {
  return pingGameServers();
});

ipcMain.handle('app:toggleGameFocus', async (_, enable) => {
  return toggleGameFocus(!!enable);
});

ipcMain.handle('process:kill', async (_, pid) => {
  return killProcessByPid(pid);
});

// ===== Auto-Updates (GitHub Releases) =====
ipcMain.handle('app:getVersion', () => {
  return getAppVersion();
});

ipcMain.handle('updater:check', async () => {
  return checkForUpdates(getAppVersion());
});

ipcMain.handle('updater:install', async (_, downloadUrl) => {
  const appDir = path.resolve(__dirname, '..');
  const res = await downloadAndApplyUpdate(downloadUrl, appDir, process.execPath);
  if (res.ok) {
    setTimeout(() => app.quit(), 450);
  }
  return res;
});

ipcMain.handle('app:rebootToBios', async () => {
  const admin = await isAdmin(true);
  if (!admin) {
    return {
      ok: false,
      needsAdmin: true,
      error: 'Для перезагрузки в BIOS/UEFI требуются права администратора.',
    };
  }
  try {
    spawn('shutdown.exe', ['/r', '/fw', '/t', '3'], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    }).unref();
    return { ok: true, message: 'ПК перезагрузится в BIOS/UEFI через 3 секунды…' };
  } catch (err) {
    return { ok: false, error: err?.message || 'Не удалось запланировать перезагрузку в UEFI' };
  }
});
