const fs = require('fs');
const path = require('path');
const os = require('os');
const { runPS, isAdmin, escapePSString } = require('./psRunner.cjs');
const { getTweakById, TWEAKS } = require('./tweaksCatalog.cjs');

const DATA_DIR = path.join(os.homedir(), 'AppData', 'Roaming', 'DinacoBoost');
const HISTORY_FILE = path.join(DATA_DIR, 'history.json');
const DISABLED_STARTUP_FILE = path.join(DATA_DIR, 'disabled-startup.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function readJsonFile(file, fallback) {
  try {
    if (!fs.existsSync(file)) return fallback;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonFile(file, data) {
  ensureDataDir();
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
}

function getHistory() {
  return readJsonFile(HISTORY_FILE, []);
}

function appendHistory(entry) {
  const hist = getHistory();
  hist.unshift({
    id: `h_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  });
  writeJsonFile(HISTORY_FILE, hist.slice(0, 120));
}

function getDisabledStartup() {
  return readJsonFile(DISABLED_STARTUP_FILE, []);
}

async function applyTweaks(tweakIds, onProgress) {
  const admin = await isAdmin();
  const ids = Array.from(new Set(tweakIds || []));
  const results = [];
  let appliedCount = 0;
  let skippedAdminCount = 0;
  let errorCount = 0;
  let rebootRecommended = false;

  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    const tweak = getTweakById(id);
    if (!tweak) continue;

    if (onProgress) {
      onProgress({
        index: i,
        total: ids.length,
        tweakId: id,
        title: tweak.title,
        status: 'running',
      });
    }

    if (tweak.requiresAdmin && !admin) {
      const r = {
        tweakId: id,
        title: tweak.title,
        status: 'skipped_admin',
        durationMs: 0,
        message: 'Требуются права администратора',
      };
      results.push(r);
      skippedAdminCount++;
      if (onProgress) onProgress({ index: i, total: ids.length, ...r });
      continue;
    }

    const start = Date.now();
    const res = await runPS(tweak.applyScript, { timeout: 20000 });
    const durationMs = Date.now() - start;
    const errText = `${res.stderr || ''}\n${res.stdout || ''}`.toLowerCase();
    const denied = errText.includes('access is denied') || errText.includes('отказано в доступе') || errText.includes('err::');
    const ok = res.ok && !denied;

    const r = {
      tweakId: id,
      title: tweak.title,
      status: ok ? 'success' : 'error',
      durationMs,
      message: ok ? 'Применено' : (res.stderr || 'Ошибка доступа или выполнения команды'),
    };
    results.push(r);
    if (ok) {
      appliedCount++;
      if (tweak.requiresReboot) rebootRecommended = true;
      appendHistory({ action: 'apply', tweakId: id, title: tweak.title, category: tweak.category });
    } else {
      errorCount++;
    }

    if (onProgress) onProgress({ index: i, total: ids.length, ...r });
  }

  return {
    ok: true,
    appliedCount,
    skippedAdminCount,
    errorCount,
    rebootRecommended,
    results,
  };
}

async function revertTweaks(tweakIds, onProgress) {
  const admin = await isAdmin();
  const ids = Array.from(new Set(tweakIds || []));
  const results = [];
  let revertedCount = 0;
  let skippedAdminCount = 0;
  let errorCount = 0;
  let rebootRecommended = false;

  for (let i = 0; i < ids.length; i++) {
    const id = ids[i];
    const tweak = getTweakById(id);
    if (!tweak) continue;

    if (onProgress) {
      onProgress({
        index: i,
        total: ids.length,
        tweakId: id,
        title: tweak.title,
        status: 'running',
      });
    }

    if (tweak.requiresAdmin && !admin) {
      const r = {
        tweakId: id,
        title: tweak.title,
        status: 'skipped_admin',
        durationMs: 0,
        message: 'Требуются права администратора',
      };
      results.push(r);
      skippedAdminCount++;
      if (onProgress) onProgress({ index: i, total: ids.length, ...r });
      continue;
    }

    const start = Date.now();
    const res = await runPS(tweak.revertScript, { timeout: 20000 });
    const durationMs = Date.now() - start;
    const errText = `${res.stderr || ''}\n${res.stdout || ''}`.toLowerCase();
    const denied = errText.includes('access is denied') || errText.includes('отказано в доступе') || errText.includes('err::');
    const ok = res.ok && !denied;

    const r = {
      tweakId: id,
      title: tweak.title,
      status: ok ? 'success' : 'error',
      durationMs,
      message: ok ? 'Откат выполнен' : (res.stderr || 'Ошибка отката'),
    };
    results.push(r);
    if (ok) {
      revertedCount++;
      if (tweak.requiresReboot) rebootRecommended = true;
      appendHistory({ action: 'revert', tweakId: id, title: tweak.title, category: tweak.category });
    } else {
      errorCount++;
    }

    if (onProgress) onProgress({ index: i, total: ids.length, ...r });
  }

  return {
    ok: true,
    appliedCount: revertedCount,
    skippedAdminCount,
    errorCount,
    rebootRecommended,
    results,
  };
}

async function revertAll(onProgress) {
  const hist = getHistory();
  const appliedSet = new Set();
  for (const h of hist) {
    if (h.action === 'apply' && h.tweakId) appliedSet.add(h.tweakId);
  }
  const targetIds = appliedSet.size > 0 ? Array.from(appliedSet) : TWEAKS.map((t) => t.id);
  return revertTweaks(targetIds, onProgress);
}

async function createRestorePoint(description = 'Dinaco Boost Backup') {
  const admin = await isAdmin();
  if (!admin) {
    return {
      ok: false,
      needsAdmin: true,
      message: 'Для создания точки восстановления Windows запустите Dinaco Boost от имени администратора.',
    };
  }
  const safeDesc = escapePSString(description);
  const script = `
    $ErrorActionPreference = 'Stop'
    try {
      Enable-ComputerRestore -Drive 'C:\\' -ErrorAction SilentlyContinue
      Checkpoint-Computer -Description '${safeDesc}' -RestorePointType 'MODIFY_SETTINGS'
      'OK'
    } catch {
      "ERR::$($_.Exception.Message)"
    }
  `;
  const res = await runPS(script, { timeout: 60000 });
  if (res.stdout.includes('OK')) {
    appendHistory({ action: 'restore_point', tweakId: null, title: description, category: 'safety' });
    return { ok: true, message: `Точка восстановления «${description}» успешно создана.` };
  }
  const errMsg = res.stdout.includes('ERR::') ? res.stdout.split('ERR::')[1].trim() : res.stderr;
  return {
    ok: false,
    message: errMsg || 'Не удалось создать точку восстановления (возможно, защита системы отключена или лимит 24 часа).',
  };
}

const JUNK_TARGETS = [
  { id: 'user_temp', path: () => os.tmpdir() },
  { id: 'win_temp', path: () => 'C:\\Windows\\Temp' },
  { id: 'dx_cache', path: () => path.join(os.homedir(), 'AppData', 'Local', 'D3DSCache') },
  { id: 'nvidia_dxcache', path: () => path.join(os.homedir(), 'AppData', 'Local', 'NVIDIA', 'DXCache') },
  { id: 'nvidia_glcache', path: () => path.join(os.homedir(), 'AppData', 'Local', 'NVIDIA', 'GLCache') },
  { id: 'amd_dxcache', path: () => path.join(os.homedir(), 'AppData', 'Local', 'AMD', 'DxCache') },
  { id: 'discord_cache', path: () => path.join(os.homedir(), 'AppData', 'Roaming', 'discord', 'Cache', 'Cache_Data') },
  { id: 'steam_htmlcache', path: () => path.join(os.homedir(), 'AppData', 'Local', 'Steam', 'htmlcache', 'Cache', 'Cache_Data') },
  { id: 'crash_dumps', path: () => path.join(os.homedir(), 'AppData', 'Local', 'CrashDumps') },
];

function getDirSize(dirPath) {
  let bytes = 0;
  let files = 0;
  if (!dirPath || !fs.existsSync(dirPath)) return { bytes: 0, files: 0 };
  const stack = [dirPath];
  let guard = 0;
  while (stack.length && guard < 8000) {
    const cur = stack.pop();
    guard++;
    let entries;
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const full = path.join(cur, e.name);
      if (e.isDirectory()) {
        stack.push(full);
      } else if (e.isFile()) {
        try {
          bytes += fs.statSync(full).size;
          files++;
        } catch {}
      }
    }
  }
  return { bytes, files };
}

function cleanFolderContents(dirPath) {
  let freedBytes = 0;
  let deletedFiles = 0;
  if (!dirPath || !fs.existsSync(dirPath)) return { freedBytes, deletedFiles };
  let entries = [];
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return { freedBytes, deletedFiles };
  }
  for (const e of entries) {
    const full = path.join(dirPath, e.name);
    try {
      if (e.isDirectory()) {
        const size = getDirSize(full);
        fs.rmSync(full, { recursive: true, force: true });
        freedBytes += size.bytes;
        deletedFiles += size.files;
      } else {
        const sz = fs.statSync(full).size;
        fs.unlinkSync(full);
        freedBytes += sz;
        deletedFiles++;
      }
    } catch {
      // File locked by active process — skip safely
    }
  }
  return { freedBytes, deletedFiles };
}

async function cleanJunk(targetIds) {
  const wanted = new Set(targetIds || []);
  let totalFreedBytes = 0;
  let totalFiles = 0;
  const details = [];

  for (const t of JUNK_TARGETS) {
    if (!wanted.has(t.id)) continue;
    const p = t.path();
    const res = cleanFolderContents(p);
    totalFreedBytes += res.freedBytes;
    totalFiles += res.deletedFiles;
    details.push({ id: t.id, freedMb: +(res.freedBytes / 1048576).toFixed(1), files: res.deletedFiles });
  }

  if (wanted.has('recycle_bin')) {
    await runPS('Clear-RecycleBin -Force -ErrorAction SilentlyContinue; "OK"', { timeout: 15000 });
    details.push({ id: 'recycle_bin', freedMb: 0, files: 1 });
  }

  const freedMb = +(totalFreedBytes / 1048576).toFixed(1);
  if (freedMb > 0 || totalFiles > 0) {
    appendHistory({ action: 'clean', tweakId: null, title: `Очистка кэшей (${freedMb} МБ)`, category: 'cleaner' });
  }

  return { ok: true, freedMb, deletedFiles: totalFiles, details };
}

async function toggleStartupItem(item, enabled) {
  const { name, scope, command } = item || {};
  if (!name || !scope) return { ok: false, error: 'Неверные данные элемента автозагрузки' };

  const regPath = scope === 'HKLM'
    ? 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run'
    : 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
  const safeName = escapePSString(name);
  const disabledList = getDisabledStartup();

  if (!enabled) {
    // Disable: read exact value, save to disabled-startup.json, remove from Run
    const readRes = await runPS(`(Get-ItemProperty -Path '${regPath}' -Name '${safeName}').'${safeName}'`);
    const cmdToSave = readRes.stdout || command || '';
    const res = await runPS(`Remove-ItemProperty -Path '${regPath}' -Name '${safeName}' -ErrorAction Stop; 'OK'`);
    if (!res.stdout.includes('OK')) {
      return { ok: false, error: scope === 'HKLM' ? 'Нужны права администратора для изменения HKLM' : 'Не удалось отключить запись' };
    }
    const filtered = disabledList.filter((x) => !(x.name === name && x.scope === scope));
    filtered.push({ name, scope, command: cmdToSave });
    writeJsonFile(DISABLED_STARTUP_FILE, filtered);
    return { ok: true, enabled: false };
  } else {
    // Enable: restore from disabled-startup.json
    const saved = disabledList.find((x) => x.name === name && x.scope === scope);
    const cmdToRestore = saved?.command || command || '';
    if (!cmdToRestore) return { ok: false, error: 'Команда запуска не найдена в резервной копии' };
    const safeCmd = escapePSString(cmdToRestore);
    const res = await runPS(`Set-ItemProperty -Path '${regPath}' -Name '${safeName}' -Value '${safeCmd}' -Force -ErrorAction Stop; 'OK'`);
    if (!res.stdout.includes('OK')) {
      return { ok: false, error: scope === 'HKLM' ? 'Нужны права администратора для изменения HKLM' : 'Не удалось включить запись' };
    }
    const filtered = disabledList.filter((x) => !(x.name === name && x.scope === scope));
    writeJsonFile(DISABLED_STARTUP_FILE, filtered);
    return { ok: true, enabled: true };
  }
}

async function trimRam() {
  const beforeFree = os.freemem();
  const script = `
    Add-Type -TypeDefinition @"
    using System;
    using System.Runtime.InteropServices;
    public class MemCleaner {
      [DllImport("psapi.dll")]
      public static extern bool EmptyWorkingSet(IntPtr hProcess);
    }
"@ -ErrorAction SilentlyContinue
    Get-Process | ForEach-Object {
      try { [void][MemCleaner]::EmptyWorkingSet($_.Handle) } catch {}
    }
    [System.GC]::Collect()
    'OK'
  `;
  await runPS(script, { timeout: 10000 });
  const afterFree = os.freemem();
  const freedMb = Math.max(0, Math.round((afterFree - beforeFree) / 1048576));
  return { ok: true, freedMb };
}

let savedPowerPlanGuid = null;

async function toggleGameFocus(enable) {
  if (enable) {
    // Save current power plan GUID before activating High/Ultimate performance
    try {
      const cur = await runPS(`(powercfg /getactivescheme) -join ' '`, { timeout: 4000 });
      const m = String(cur.stdout || '').match(/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/);
      if (m) savedPowerPlanGuid = m[1];
    } catch {}

    const ramRes = await trimRam();
    await runPS(`
      ipconfig /flushdns | Out-Null
      $perf = powercfg /list | Select-String -Pattern 'e9a42b02|8c5e7fda|Максимальная производительность|Ultimate Performance|High performance|Высокая производительность' | Select-Object -First 1
      if ($perf -and ($perf.Line -match '([0-9a-fA-F-]{36})')) {
        powercfg -setactive $matches[1] | Out-Null
      }
      'OK'
    `, { timeout: 8000 });

    return { ok: true, active: true, ramFreedMb: ramRes.freedMb || 0, dnsFlushed: true };
  }

  if (savedPowerPlanGuid) {
    try {
      await runPS(`powercfg -setactive ${savedPowerPlanGuid} | Out-Null; 'OK'`, { timeout: 4000 });
    } catch {}
    savedPowerPlanGuid = null;
  }
  return { ok: true, active: false, ramFreedMb: 0, dnsFlushed: false };
}

module.exports = {
  getHistory,
  getDisabledStartup,
  applyTweaks,
  revertTweaks,
  revertAll,
  createRestorePoint,
  cleanJunk,
  toggleStartupItem,
  trimRam,
  toggleGameFocus,
  getDirSize,
  JUNK_TARGETS,
};
