import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";

const sourceDir = process.argv[2];
const agent = "OdontoBrainDentalAssets/1.0 (open-license dental photographs)";
const root = resolve(import.meta.dirname, "..");
const assets = [
  {
    cache: "crown",
    file: "coroa.png",
    commons: "Single Unit Zirconia Anterior Dental Crown.jpg",
    url: "https://upload.wikimedia.org/wikipedia/commons/e/e9/Single_Unit_Zirconia_Anterior_Dental_Crown.jpg",
    crop: { left: 850, top: 475, width: 225, height: 227 },
    mask: ({ r, g, b, x, y }) => Math.min(ramp(Math.max(r, g), 119, 161), ramp(221 - .006 * (x - 111) ** 2 - y, 0, 5),
      y > 156 ? ramp(r - b, 16, 31) : 1),
  },
  {
    cache: "implant",
    file: "implante.png",
    commons: "Dentalimplant.JPG",
    url: "https://upload.wikimedia.org/wikipedia/commons/f/f7/Dentalimplant.JPG",
    crop: { left: 920, top: 190, width: 610, height: 1545 },
    mask: ({ b, baseline }) => ramp(baseline - b, 35, 60),
    fillGloss: true,
    saturation: .52,
  },
  {
    cache: "graft",
    file: "enxerto.png",
    url: "https://html.scirp.org/file/1-1030186x4.png",
    crop: { left: 0, top: 17, width: 349, height: 243 },
    mask: ({ r, b }) => 1 - ramp(b - r, 17, 58),
    saturation: .55,
  },
];

function ramp(value, low, high) {
  return Math.max(0, Math.min(1, (value - low) / (high - low)));
}

async function download(url) {
  const response = await fetch(url, { headers: { "User-Agent": agent }, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`${response.status} ao baixar ${url}`);
  return response;
}

async function original(asset) {
  if (sourceDir) return readFile(resolve(sourceDir, asset.cache));
  let url = asset.url;
  if (asset.commons) {
    try {
      const query = new URLSearchParams({
        action: "query", format: "json", formatversion: "2", prop: "imageinfo", iiprop: "url", titles: `File:${asset.commons}`,
      });
      const response = await download(`https://commons.wikimedia.org/w/api.php?${query}`);
      const info = await response.json();
      const candidate = info.query?.pages?.[0]?.imageinfo?.[0]?.url;
      if (candidate && new URL(candidate).hostname === "upload.wikimedia.org") url = candidate;
    } catch {
      // The checked Commons original is also available directly.
    }
  }
  const response = await download(url);
  if (!response.headers.get("content-type")?.startsWith("image/")) throw new Error(`Arquivo de imagem inválido: ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

async function prepare(asset) {
  const buffer = await original(asset);
  const { data, info: { width, height } } = await sharp(buffer).extract(asset.crop).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let left = width, right = 0, top = height, bottom = 0;
  for (let y = 0; y < height; y++) {
    const row = y * width * 4;
    const a = data[row + 2], b = data[row + (width - 1) * 4 + 2];
    for (let x = 0; x < width; x++) {
      const index = row + 4 * x;
      const [r, g, blue] = data.subarray(index, index + 3);
      const alpha = Math.round(255 * asset.mask({ r, g, b: blue, x, y, baseline: a + (b - a) * x / width }));
      data[index + 3] = alpha;
      if (alpha > 14) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }
  if (asset.fillGloss) {
    // Keep small metallic highlights that are enclosed by the implant silhouette.
    const bounds = Array.from({ length: height }, (_, y) => {
      let first = width, last = -1;
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] < 220) continue;
        first = Math.min(first, x);
        last = x;
      }
      return { first, last };
    });
    for (let y = 1; y < height - 1; y++) {
      const upper = bounds[Math.max(0, y - 4)];
      const lower = bounds[Math.min(height - 1, y + 4)];
      const first = Math.max(upper.first, lower.first);
      const last = Math.min(upper.last, lower.last);
      for (let x = first + 1; x < last; x++) data[(y * width + x) * 4 + 3] = 255;
    }
  }
  for (let index = 0; index < data.length; index += 4) {
    if (data[index + 3] <= 14) data.fill(0, index, index + 4);
  }
  if (right <= left || bottom <= top) throw new Error(`Recorte vazio para ${asset.file}`);
  const result = sharp(data, { raw: { width, height, channels: 4 } })
    .extract({ left, top, width: right - left + 1, height: bottom - top + 1 })
    .resize({ width: 520, height: 520, fit: "inside", withoutEnlargement: true });
  if (asset.saturation) result.modulate({ saturation: asset.saturation });
  await result.png().toFile(resolve(root, "public/dental-assets", asset.file));
}

await Promise.all(assets.map(prepare));
