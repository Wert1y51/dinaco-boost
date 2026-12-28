import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, '..', 'public', 'game-icons');
fs.mkdirSync(outDir, { recursive: true });

function isValidImage(buf) {
  if (!buf || buf.length < 1024) return false;
  // JPEG
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true;
  // PNG
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true;
  // WebP
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return true;
  return false;
}

async function fetchBuf(url, timeoutMs = 6000) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const ab = await res.arrayBuffer();
  return Buffer.from(ab);
}

async function fetchJson(url, timeoutMs = 6000) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'User-Agent': 'Mozilla/5.0 DinacoBoost/1.0' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

async function downloadFirst(id, candidates) {
  for (const cand of candidates) {
    try {
      const url = typeof cand === 'function' ? await cand() : cand;
      if (!url) continue;
      const buf = await fetchBuf(url);
      if (!isValidImage(buf)) continue;
      const ext = buf[0] === 0x89 ? 'png' : (buf[0] === 0xff ? 'jpg' : 'webp');
      const target = path.join(outDir, `${id}.${ext}`);
      // Remove any stale file with a different extension
      for (const oldExt of ['png', 'jpg', 'webp']) {
        const oldPath = path.join(outDir, `${id}.${oldExt}`);
        if (oldExt !== ext && fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }
      fs.writeFileSync(target, buf);
      console.log(`OK ${id} -> ${id}.${ext} (${buf.length} bytes)`);
      return `${id}.${ext}`;
    } catch (e) {
      // try next candidate
    }
  }
  console.log(`FAIL ${id}`);
  return null;
}

const targets = {
  fortnite: [
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/1d/b5/2f/1db52f02-53d4-722e-daa9-e5a80903f333/AppIcon-0-0-1x_U007epad-0-1-85-220.png/512x512bb.jpg',
    'https://www.google.com/s2/favicons?domain=fortnite.com&sz=256',
  ],
  minecraft: [
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/d6/db/8d/d6db8ddf-4c14-6966-97c8-8bca2e3fcb18/AppIcon-0-0-1x_U007emarketing-0-10-0-85-220.png/512x512bb.jpg',
    'https://www.google.com/s2/favicons?domain=minecraft.net&sz=256',
  ],
  roblox: [
    async () => {
      const j = await fetchJson('https://itunes.apple.com/lookup?id=431946152');
      return j.results?.[0]?.artworkUrl512 || j.results?.[0]?.artworkUrl100;
    },
    'https://images.rbxcdn.com/7c5fe83dffa97250aaddd54f78900051.png',
    'https://www.google.com/s2/favicons?domain=roblox.com&sz=256',
  ],
  valorant: [
    async () => {
      const j = await fetchJson('https://commons.wikimedia.org/w/api.php?action=query&titles=File:Valorant_logo_-_pink_color_version.svg&prop=imageinfo&iiprop=url&iiurlwidth=256&format=json');
      const pages = Object.values(j.query?.pages || {});
      return pages[0]?.imageinfo?.[0]?.thumburl || null;
    },
    'https://www.google.com/s2/favicons?domain=playvalorant.com&sz=256',
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/9e/33/64/9e336442-00bb-670b-9115-42b96a46ffc3/Prod_AppIcon-0-0-1x_U007ephone-0-1-0-sRGB-0-85-220.png/512x512bb.jpg',
  ],
  lol: [
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/4c/10/e5/4c10e5d1-2fbb-48f2-0851-49d5c0b30ee9/AppIcon-0-0-1x_U007emarketing-0-8-0-85-220.png/512x512bb.jpg',
    'https://www.google.com/s2/favicons?domain=leagueoflegends.com&sz=256',
  ],
  warzone: [
    'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/2d/4c/30/2d4c300d-738d-a754-60aa-5e75e22f1e1a/AppIcon-0-0-1x_U007emarketing-0-10-0-85-220.png/512x512bb.jpg',
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1938090/23af6cf41e2d09620caa07700a4cb3288dbcbaa8/header.jpg',
  ],
  pubg: [
    'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/0c/1a/dc/0c1adcc0-b63f-6bdb-3cba-d74161aad06a/AppIcon-0-0-1x_U007emarketing-0-7-0-85-220.png/512x512bb.jpg',
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/578080/841ea38bc58cabb70aef65365cf50bc2d79329d9/header.jpg',
  ],
  r6s: [
    async () => {
      const j = await fetchJson('https://itunes.apple.com/search?term=Rainbow+Six+Mobile&entity=software&limit=3');
      return j.results?.[0]?.artworkUrl512 || null;
    },
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/359550/header.jpg',
    'https://www.google.com/s2/favicons?domain=ubisoft.com&sz=256',
  ],
  cs2: [
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/730/162664aa5da85f418105350c5d67ca565f6c3713/header.jpg',
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/730/header.jpg',
  ],
  apex: [
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1172470/4219c147f1e094297c726d537518babba7f3ae2d/header.jpg',
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1172470/header.jpg',
  ],
  gtav: [
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/271590/header.jpg',
  ],
  cyberpunk: [
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1091500/e9047d8ec47ae3d94bb8b464fb0fc9e9972b4ac7/header.jpg',
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1091500/header.jpg',
  ],
  dota2: [
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/570/header.jpg',
  ],
  rust: [
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/252490/header.jpg',
  ],
  overwatch2: [
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2357570/32426bd27ad8b76d17a19452ffb56f327a1b7fec/header_alt_assets_24.jpg',
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/2357570/header.jpg',
  ],
  eldenring: [
    'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1245620/header.jpg',
  ],
};

const manifest = {};
await Promise.all(
  Object.entries(targets).map(async ([id, list]) => {
    const file = await downloadFirst(id, list);
    if (file) manifest[id] = file;
  })
);
console.log('SUMMARY:', Object.keys(manifest).length, '/', Object.keys(targets).length);
console.log(JSON.stringify(manifest, null, 2));
