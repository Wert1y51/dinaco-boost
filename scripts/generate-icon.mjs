// Minimalist Dinaco Boost PNG + ICO icon generator (white squircle + sculpted gray-white D)
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const assetsDir = path.join(__dirname, '..', 'assets');
if (!fs.existsSync(assetsDir)) fs.mkdirSync(assetsDir, { recursive: true });

const W = 256;
const H = 256;
const rgba = Buffer.alloc(W * H * 4);

function clamp(v, lo = 0, hi = 1) { return Math.max(lo, Math.min(hi, v)); }
function mix(a, b, t) { return a + (b - a) * t; }

function sdRoundedBox(px, py, cx, cy, bx, by, r) {
  const qx = Math.abs(px - cx) - bx + r;
  const qy = Math.abs(py - cy) - by + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function blendPixel(idx, r, g, b, a) {
  if (a <= 0) return;
  const srcA = clamp(a);
  const dstA = rgba[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;
  rgba[idx] = Math.round((r * srcA + rgba[idx] * dstA * (1 - srcA)) / outA);
  rgba[idx + 1] = Math.round((g * srcA + rgba[idx + 1] * dstA * (1 - srcA)) / outA);
  rgba[idx + 2] = Math.round((b * srcA + rgba[idx + 2] * dstA * (1 - srcA)) / outA);
  rgba[idx + 3] = Math.round(outA * 255);
}

function inLetterD(sx, sy) {
  // Clean solid geometric D matching DinacoLogo.tsx
  const inOuterRect = sx >= 84 && sx <= 128 && sy >= 64 && sy <= 192;
  const inOuterArc = sx >= 126 && Math.hypot(sx - 126, sy - 128) <= 64;
  if (!(inOuterRect || inOuterArc)) return false;

  const inInnerRect = sx >= 117.5 && sx <= 128 && sy >= 97.5 && sy <= 158.5;
  const inInnerArc = sx >= 126 && Math.hypot(sx - 126, sy - 128) <= 30.5;
  return !(inInnerRect || inInnerArc);
}

function gradT(x, y) {
  return clamp(((x - 84) / 108) * 0.42 + ((y - 64) / 128) * 0.58);
}

// Crisp supersampled rendering
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const idx = (y * W + x) * 4;
    const dBox = sdRoundedBox(x, y, 128, 128, 118, 118, 62);
    if (dBox < 1.5) {
      const boxAlpha = clamp(1 - (dBox + 0.5) / 1.5);
      const tBg = clamp((x * 0.3 + y * 0.7) / H);
      const br = mix(255, 241, tBg);
      const bg = mix(255, 244, tBg);
      const bb = mix(255, 248, tBg);

      blendPixel(idx, br, bg, bb, boxAlpha);

      // Subtle hairline border
      if (dBox > -2.5 && dBox < 0.5) {
        const ba = clamp(1 - Math.abs(dBox + 1) / 1.5) * 0.14 * boxAlpha;
        blendPixel(idx, 15, 23, 42, ba);
      }

      // Soft ambient drop under D for subtle physical depth on white
      let shadowHit = 0;
      for (const oy of [-0.5, 0.5]) {
        for (const ox of [-0.5, 0.5]) {
          if (inLetterD(x + ox, y + oy - 3.5)) shadowHit += 0.25;
        }
      }
      if (shadowHit > 0) {
        blendPixel(idx, 100, 112, 128, shadowHit * 0.11 * boxAlpha);
      }

      // 4x4 supersampled sculpted gray-white letter D
      let hit = 0;
      const samples = [-0.375, -0.125, 0.125, 0.375];
      for (const oy of samples) {
        for (const ox of samples) {
          if (inLetterD(x + ox, y + oy)) hit += 1 / 16;
        }
      }
      if (hit > 0) {
        const t = gradT(x, y);
        const r = t < 0.5 ? mix(218, 170, t * 2) : mix(170, 124, (t - 0.5) * 2);
        const g = t < 0.5 ? mix(224, 179, t * 2) : mix(179, 134, (t - 0.5) * 2);
        const b = t < 0.5 ? mix(234, 192, t * 2) : mix(192, 150, (t - 0.5) * 2);
        blendPixel(idx, r, g, b, hit * boxAlpha);
      }
    }
  }
}

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[n] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

const rawScan = Buffer.alloc((W * 4 + 1) * H);
for (let y = 0; y < H; y++) {
  rawScan[y * (W * 4 + 1)] = 0;
  rgba.copy(rawScan, y * (W * 4 + 1) + 1, y * W * 4, (y + 1) * W * 4);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8;
ihdr[9] = 6;
const pngBuf = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  pngChunk('IHDR', ihdr),
  pngChunk('IDAT', zlib.deflateSync(rawScan, { level: 9 })),
  pngChunk('IEND', Buffer.alloc(0)),
]);

fs.writeFileSync(path.join(assetsDir, 'icon.png'), pngBuf);

const icoHeader = Buffer.alloc(6);
icoHeader.writeUInt16LE(0, 0);
icoHeader.writeUInt16LE(1, 2);
icoHeader.writeUInt16LE(1, 4);
const icoEntry = Buffer.alloc(16);
icoEntry[0] = 0;
icoEntry[1] = 0;
icoEntry[2] = 0;
icoEntry[3] = 0;
icoEntry.writeUInt16LE(1, 4);
icoEntry.writeUInt16LE(32, 6);
icoEntry.writeUInt32LE(pngBuf.length, 8);
icoEntry.writeUInt32LE(22, 12);
fs.writeFileSync(path.join(assetsDir, 'icon.ico'), Buffer.concat([icoHeader, icoEntry, pngBuf]));
console.log(`Generated white/silver Dinaco icon.png (${pngBuf.length} bytes) and icon.ico`);
