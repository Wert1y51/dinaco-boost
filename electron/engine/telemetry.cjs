const os = require('os');
const net = require('net');
const dns = require('dns').promises;
const { execFile } = require('child_process');
const { runPSJson, normalizeArray } = require('./psRunner.cjs');

let prevCpuTimes = null;
let gpuProbeCache = { ts: 0, data: null };
let hasNvidiaSmi = null;

function sampleCpuUsage() {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    for (const type in cpu.times) total += cpu.times[type];
    idle += cpu.times.idle;
  }
  if (!prevCpuTimes) {
    prevCpuTimes = { idle, total };
    return 0;
  }
  const idleDiff = idle - prevCpuTimes.idle;
  const totalDiff = total - prevCpuTimes.total;
  prevCpuTimes = { idle, total };
  if (totalDiff <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((1 - idleDiff / totalDiff) * 100)));
}

function sampleRam() {
  const totalBytes = os.totalmem();
  const freeBytes = os.freemem();
  const usedBytes = Math.max(0, totalBytes - freeBytes);
  const totalGb = +(totalBytes / 1073741824).toFixed(1);
  const usedGb = +(usedBytes / 1073741824).toFixed(1);
  const percent = totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 100) : 0;
  return { totalGb, usedGb, freeGb: +(freeBytes / 1073741824).toFixed(1), percent };
}

function tcpPing(host, port = 443, timeoutMs = 900) {
  return new Promise((resolve) => {
    const start = process.hrtime.bigint();
    const socket = new net.Socket();
    let done = false;
    const finish = (val) => {
      if (done) return;
      done = true;
      try { socket.destroy(); } catch {}
      resolve(val);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => {
      const ms = Number(process.hrtime.bigint() - start) / 1e6;
      finish(Math.max(1, Math.round(ms)));
    });
    socket.once('timeout', () => finish(null));
    socket.once('error', () => finish(null));
    try {
      socket.connect(port, host);
    } catch {
      finish(null);
    }
  });
}

function probeNvidiaGpu() {
  if (hasNvidiaSmi === false) return Promise.resolve(null);
  const now = Date.now();
  if (now - gpuProbeCache.ts < 1500 && gpuProbeCache.data) {
    return Promise.resolve(gpuProbeCache.data);
  }
  return new Promise((resolve) => {
    execFile(
      'nvidia-smi',
      [
        '--query-gpu=utilization.gpu,temperature.gpu,memory.used,memory.total,power.draw',
        '--format=csv,noheader,nounits',
      ],
      { timeout: 1200, windowsHide: true, encoding: 'utf8' },
      (err, stdout) => {
        if (err || !stdout) {
          if (err && err.code === 'ENOENT') hasNvidiaSmi = false;
          resolve(null);
          return;
        }
        hasNvidiaSmi = true;
        const firstLine = stdout.trim().split(/\r?\n/)[0];
        if (!firstLine) {
          resolve(null);
          return;
        }
        const parts = firstLine.split(',').map((s) => s.trim());
        const util = parseFloat(parts[0]);
        const temp = parseFloat(parts[1]);
        const memUsed = parseFloat(parts[2]);
        const memTotal = parseFloat(parts[3]);
        const powerW = parseFloat(parts[4]);
        const data = {
          utilization: Number.isFinite(util) ? Math.round(util) : null,
          temperature: Number.isFinite(temp) ? Math.round(temp) : null,
          vramUsedMb: Number.isFinite(memUsed) ? Math.round(memUsed) : null,
          vramTotalMb: Number.isFinite(memTotal) ? Math.round(memTotal) : null,
          powerW: Number.isFinite(powerW) ? Math.round(powerW) : null,
        };
        gpuProbeCache = { ts: now, data };
        resolve(data);
      }
    );
  });
}

const PROTECTED_PROCESSES = new Set([
  'system',
  'idle',
  'smss',
  'csrss',
  'wininit',
  'services',
  'lsass',
  'svchost',
  'winlogon',
  'dwm',
  'explorer',
  'fontdrvhost',
  'spoolsv',
  'audiodg',
  'searchhost',
  'startmenuexperiencehost',
  'runtimebroker',
  'securityhealthservice',
  'msmpeng',
  'electron',
  'dinaco boost',
  'memory compression',
  'registry',
  'sihost',
  'ctfmon',
  'conhost',
  'shellexperiencehost',
  'textinputhost',
  'lockapp',
]);

async function getTopProcesses() {
  const script = `
    $procs = Get-Process | Sort-Object WorkingSet64 -Descending | Select-Object -First 14 | ForEach-Object {
      [PSCustomObject]@{
        pid = $_.Id
        name = $_.ProcessName
        ramMb = [math]::Round($_.WorkingSet64 / 1MB, 1)
        cpuSec = if ($_.CPU) { [math]::Round($_.CPU, 1) } else { 0 }
        description = try { if ($_.MainWindowTitle) { $_.MainWindowTitle } else { $_.Path | Split-Path -Leaf } } catch { '' }
      }
    }
    @($procs) | ConvertTo-Json -Compress -Depth 3
  `;
  const raw = await runPSJson(script, [], { timeout: 6000 });
  return normalizeArray(raw).map((p) => {
    const low = String(p.name || '').toLowerCase();
    return {
      pid: p.pid,
      name: p.name,
      ramMb: p.ramMb || 0,
      cpuSec: p.cpuSec || 0,
      detail: p.description || '',
      protected: PROTECTED_PROCESSES.has(low),
    };
  });
}

async function getSnapshot(includeProcesses = false) {
  const cpuPercent = sampleCpuUsage();
  const ram = sampleRam();
  const [gpu, pingCloudflare, pingGoogle, processes] = await Promise.all([
    probeNvidiaGpu(),
    tcpPing('1.1.1.1', 443, 850),
    tcpPing('8.8.8.8', 443, 850),
    includeProcesses ? getTopProcesses() : Promise.resolve(null),
  ]);

  return {
    timestamp: Date.now(),
    cpuPercent,
    ram,
    gpu,
    ping: {
      cloudflareMs: pingCloudflare,
      googleMs: pingGoogle,
    },
    uptimeHours: +(os.uptime() / 3600).toFixed(1),
    processes,
  };
}

async function killProcessByPid(pid) {
  const safePid = parseInt(pid, 10);
  if (!Number.isFinite(safePid) || safePid <= 4) {
    return { ok: false, error: 'Недопустимый PID процесса' };
  }
  const script = `
    $p = Get-Process -Id ${safePid} -ErrorAction Stop
    Stop-Process -Id ${safePid} -Force -ErrorAction Stop
    'OK'
  `;
  const { runPS } = require('./psRunner.cjs');
  const res = await runPS(script, { timeout: 5000 });
  if (res.stdout.includes('OK')) {
    return { ok: true };
  }
  return { ok: false, error: res.stderr || 'Не удалось завершить процесс (нужны права администратора или процесс защищён)' };
}

const GAME_SERVER_ENDPOINTS = [
  { id: 'cf-dns', region: 'Cloudflare DNS', detail: '1.1.1.1 · Anycast (ближайший узел)', host: '1.1.1.1' },
  { id: 'yandex-dns', region: 'Яндекс DNS', detail: '77.88.8.8 · РФ / СНГ', host: '77.88.8.8' },
  { id: 'google-dns', region: 'Google DNS', detail: '8.8.8.8 · Anycast', host: '8.8.8.8' },
  { id: 'quad9-dns', region: 'Quad9 DNS', detail: '9.9.9.9 · Европа / Global', host: '9.9.9.9' },
  { id: 'eu-central', region: 'Франкфурт', detail: 'EU Central · AWS / Fortnite / Valorant', host: 's3.eu-central-1.amazonaws.com' },
  { id: 'eu-north', region: 'Стокгольм', detail: 'EU North · AWS / CS2 / Apex', host: 's3.eu-north-1.amazonaws.com' },
];

async function resolveHost(host) {
  if (net.isIP(host)) return host;
  try {
    const res = await dns.lookup(host, { family: 4 });
    return res.address || host;
  } catch {
    return null;
  }
}

async function pingGameServers() {
  const results = await Promise.all(
    GAME_SERVER_ENDPOINTS.map(async (ep) => {
      const ip = await resolveHost(ep.host);
      if (!ip) {
        return {
          id: ep.id,
          region: ep.region,
          detail: ep.detail,
          host: ep.host,
          avgMs: null,
          minMs: null,
          maxMs: null,
          jitterMs: null,
          lossPct: 100,
        };
      }
      const samples = [];
      for (let i = 0; i < 3; i++) {
        const ms = await tcpPing(ip, 443, 1200);
        if (ms !== null) samples.push(ms);
      }
      const lossPct = Math.round(((3 - samples.length) / 3) * 100);
      if (samples.length === 0) {
        return {
          id: ep.id,
          region: ep.region,
          detail: ep.detail,
          host: ep.host,
          avgMs: null,
          minMs: null,
          maxMs: null,
          jitterMs: null,
          lossPct: 100,
        };
      }
      const minMs = Math.min(...samples);
      const maxMs = Math.max(...samples);
      const avgMs = Math.round(samples.reduce((a, b) => a + b, 0) / samples.length);
      const jitterMs = samples.length >= 2 ? Math.round(maxMs - minMs) : 0;
      return {
        id: ep.id,
        region: ep.region,
        detail: ep.detail,
        host: ep.host,
        avgMs,
        minMs,
        maxMs,
        jitterMs,
        lossPct,
      };
    })
  );

  results.sort((a, b) => {
    if (a.avgMs === null && b.avgMs === null) return 0;
    if (a.avgMs === null) return 1;
    if (b.avgMs === null) return -1;
    return a.avgMs - b.avgMs;
  });
  return results;
}

module.exports = {
  getSnapshot,
  killProcessByPid,
  sampleCpuUsage,
  sampleRam,
  probeNvidiaGpu,
  pingGameServers,
};
