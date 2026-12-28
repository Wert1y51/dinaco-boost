const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const { escapePSString } = require('./psRunner.cjs');

const GITHUB_OWNER = 'Wert1y51';
const GITHUB_REPO = 'dinaco-boost';
const REPO_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}`;
const API_LATEST = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;

function parseSemver(v) {
  const clean = String(v || '0.0.0').trim().replace(/^v/i, '').split('-')[0];
  return clean.split('.').map((n) => parseInt(n, 10) || 0);
}

function isNewerVersion(latest, current) {
  const a = parseSemver(latest);
  const b = parseSemver(current);
  const len = Math.max(a.length, b.length, 3);
  for (let i = 0; i < len; i++) {
    const ai = a[i] || 0;
    const bi = b[i] || 0;
    if (ai > bi) return true;
    if (ai < bi) return false;
  }
  return false;
}

async function checkForUpdates(currentVersion = '1.0.0') {
  try {
    const res = await fetch(API_LATEST, {
      signal: AbortSignal.timeout(8000),
      headers: {
        'User-Agent': 'DinacoBoost-Updater/1.0',
        Accept: 'application/vnd.github+json',
      },
    });
    if (res.status === 404) {
      return {
        ok: true,
        currentVersion,
        latestVersion: currentVersion,
        hasUpdate: false,
        releaseUrl: REPO_URL,
        downloadUrl: null,
        releaseName: null,
        releaseNotes: 'Релизы ещё не опубликованы.',
        publishedAt: null,
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        currentVersion,
        latestVersion: null,
        hasUpdate: false,
        releaseUrl: REPO_URL,
        downloadUrl: null,
        error: `GitHub API ответил кодом ${res.status}`,
      };
    }
    const data = await res.json();
    const latestVersion = String(data.tag_name || '').replace(/^v/i, '') || currentVersion;
    const assets = Array.isArray(data.assets) ? data.assets : [];
    const zipAsset = assets.find((a) => /dinaco-boost-update\.zip$/i.test(a.name || ''))
      || assets.find((a) => /\.zip$/i.test(a.name || ''));

    return {
      ok: true,
      currentVersion,
      latestVersion,
      hasUpdate: isNewerVersion(latestVersion, currentVersion),
      releaseName: data.name || `Dinaco Boost v${latestVersion}`,
      releaseNotes: data.body || '',
      releaseUrl: data.html_url || REPO_URL,
      downloadUrl: zipAsset ? zipAsset.browser_download_url : null,
      publishedAt: data.published_at || null,
    };
  } catch (err) {
    return {
      ok: false,
      currentVersion,
      latestVersion: null,
      hasUpdate: false,
      releaseUrl: REPO_URL,
      downloadUrl: null,
      error: err?.message || 'Не удалось связаться с GitHub',
    };
  }
}

async function downloadAndApplyUpdate(downloadUrl, appDir, exePath) {
  if (!downloadUrl || typeof downloadUrl !== 'string' || !downloadUrl.startsWith('https://')) {
    return { ok: false, error: 'Некорректная ссылка на архив обновления' };
  }

  const tmpZip = path.join(os.tmpdir(), `dinaco-update-${Date.now()}.zip`);
  const tmpExtract = path.join(os.tmpdir(), `dinaco-update-ext-${Date.now()}`);
  const psFile = path.join(os.tmpdir(), `dinaco-apply-update-${Date.now()}.ps1`);

  try {
    const res = await fetch(downloadUrl, {
      signal: AbortSignal.timeout(60000),
      headers: { 'User-Agent': 'DinacoBoost-Updater/1.0' },
    });
    if (!res.ok) return { ok: false, error: `Ошибка загрузки: HTTP ${res.status}` };
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length < 1024) return { ok: false, error: 'Загруженный файл обновления слишком мал' };
    fs.writeFileSync(tmpZip, buf);

    const pid = process.pid;
    const escZip = escapePSString(tmpZip);
    const escExt = escapePSString(tmpExtract);
    const escApp = escapePSString(appDir);
    const escExe = escapePSString(exePath);
    const escSelf = escapePSString(psFile);

    const script = [
      `$ErrorActionPreference = 'SilentlyContinue'`,
      `Wait-Process -Id ${pid} -Timeout 15`,
      `Start-Sleep -Milliseconds 400`,
      `if (Test-Path '${escExt}') { Remove-Item '${escExt}' -Recurse -Force }`,
      `Expand-Archive -Path '${escZip}' -DestinationPath '${escExt}' -Force`,
      `foreach ($item in @('dist','electron','assets','package.json')) {`,
      `  $src = Join-Path '${escExt}' $item`,
      `  $dst = Join-Path '${escApp}' $item`,
      `  if (Test-Path $src) {`,
      `    if ((Test-Path $dst) -and ((Get-Item $src) -is [System.IO.DirectoryInfo])) { Remove-Item $dst -Recurse -Force }`,
      `    Copy-Item $src -Destination $dst -Recurse -Force`,
      `  }`,
      `}`,
      `Remove-Item '${escZip}' -Force`,
      `Remove-Item '${escExt}' -Recurse -Force`,
      `if (Test-Path '${escExe}') { Start-Process -FilePath '${escExe}' }`,
      `Remove-Item '${escSelf}' -Force`,
    ].join('\r\n');

    fs.writeFileSync(psFile, '\uFEFF' + script, 'utf8');

    spawn('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-File', psFile], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    }).unref();

    return { ok: true, message: 'Обновление загружено. Перезапуск…' };
  } catch (err) {
    try { if (fs.existsSync(tmpZip)) fs.unlinkSync(tmpZip); } catch {}
    return { ok: false, error: err?.message || 'Ошибка при установке обновления' };
  }
}

module.exports = {
  GITHUB_OWNER,
  GITHUB_REPO,
  REPO_URL,
  checkForUpdates,
  downloadAndApplyUpdate,
};
