const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

/**
 * Executes a PowerShell script safely. Uses UTF-16LE Base64 -EncodedCommand for
 * compact scripts, and a temporary UTF-8 BOM .ps1 file for large batched scripts
 * so Windows command-line length limits (ENAMETOOLONG) can never be hit.
 */
function runPS(script, options = {}) {
  const timeout = options.timeout ?? 20000;
  const maxBuffer = options.maxBuffer ?? 12 * 1024 * 1024;
  const preamble = [
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    '$OutputEncoding = [System.Text.Encoding]::UTF8',
    "$ErrorActionPreference = 'SilentlyContinue'",
    '$ProgressPreference = "SilentlyContinue"',
  ].join('; ');

  const fullScript = `${preamble}\n${script}`;
  const useTempFile = fullScript.length > 5000;
  let tempFile = null;
  let args;

  if (useTempFile) {
    tempFile = path.join(os.tmpdir(), `dinaco_${process.pid}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.ps1`);
    // UTF-8 BOM ensures PowerShell 5.1 parses Cyrillic literals accurately
    fs.writeFileSync(tempFile, '\uFEFF' + fullScript, 'utf8');
    args = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', tempFile];
  } else {
    const encoded = Buffer.from(fullScript, 'utf16le').toString('base64');
    args = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encoded];
  }

  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      args,
      {
        timeout,
        maxBuffer,
        windowsHide: true,
        encoding: 'utf8',
      },
      (error, stdout, stderr) => {
        if (tempFile) {
          try { fs.unlinkSync(tempFile); } catch {}
        }
        const cleanOut = (stdout || '').replace(/^\uFEFF/, '').trim();
        const cleanErr = (stderr || '').replace(/^\uFEFF/, '').trim();
        if (error) {
          resolve({
            ok: false,
            stdout: cleanOut,
            stderr: cleanErr || error.message || 'PowerShell execution error',
            code: typeof error.code === 'number' ? error.code : 1,
            timedOut: !!error.killed,
          });
          return;
        }
        resolve({
          ok: true,
          stdout: cleanOut,
          stderr: cleanErr,
          code: 0,
          timedOut: false,
        });
      }
    );
  });
}

async function runPSJson(script, fallback = null, options = {}) {
  const res = await runPS(script, options);
  if (!res.stdout) return fallback;
  try {
    return JSON.parse(res.stdout);
  } catch {
    // Try extracting the last valid JSON object/array block in case warnings leaked
    const firstObj = res.stdout.indexOf('{');
    const firstArr = res.stdout.indexOf('[');
    let start = -1;
    if (firstObj !== -1 && firstArr !== -1) start = Math.min(firstObj, firstArr);
    else start = Math.max(firstObj, firstArr);
    if (start !== -1) {
      try {
        return JSON.parse(res.stdout.slice(start));
      } catch {
        return fallback;
      }
    }
    return fallback;
  }
}

let cachedAdmin = null;
async function isAdmin(forceRefresh = false) {
  if (cachedAdmin !== null && !forceRefresh) return cachedAdmin;
  const res = await runPS(
    '([Security.Principal.WindowsPrincipal]([Security.Principal.WindowsIdentity]::GetCurrent())).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)'
  );
  cachedAdmin = res.stdout.toLowerCase() === 'true';
  return cachedAdmin;
}

function normalizeArray(val) {
  if (Array.isArray(val)) return val;
  if (val === null || val === undefined) return [];
  return [val];
}

function escapePSString(str) {
  return String(str).replace(/'/g, "''");
}

module.exports = {
  runPS,
  runPSJson,
  isAdmin,
  normalizeArray,
  escapePSString,
};
