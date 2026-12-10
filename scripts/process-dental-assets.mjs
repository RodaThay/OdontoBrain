import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import sharp from "sharp";

const assets = resolve(import.meta.dirname, "../public/dental-assets");
const raw = join(assets, "raw");
const fdi = ["17", "16", "15", "14", "13", "12", "11", "21", "22", "23", "24", "25", "26", "27"];
const jobs = [
  { source: "arcada-coroas", folder: "coroas", names: fdi, arch: true },
  { source: "arcada-implantes", folder: "implantes", names: fdi, arch: true },
  { source: "parafusos-raw", folder: "parafusos", names: ["parafuso-largo", "parafuso-fino"] },
  { source: "enxerto-raw", folder: "", names: ["enxerto"] },
];

function softenBackground(data) {
  for (let i = 0; i < data.length; i += 4) {
    const light = Math.max(data[i], data[i + 1], data[i + 2]);
    if (light < 32) {
      data.fill(0, i, i + 4);
    } else if (light < 48) {
      data[i + 3] = Math.round(data[i + 3] * (light - 32) / 16);
    }
  }
}

function detectPieces(data, width, height, expected, source) {
  // Find connected foreground using the solid edge, leaving the soft edge for the final extraction.
  const used = new Uint8Array(width * height);
  const components = [];
  const solid = (i) => data[4 * i + 3] >= 128;
  const queue = new Int32Array(used.length);
  for (let i = 0; i < used.length; i++) {
    if (used[i] || !solid(i)) continue;
    let size = 1;
    queue[0] = i;
    used[i] = 1;
    let left = width, right = 0, top = height, bottom = 0;
    for (let read = 0; read < size; read++) {
      const pixel = queue[read];
      const x = pixel % width;
      const y = Math.floor(pixel / width);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      for (let row = Math.max(0, y - 1); row <= Math.min(height - 1, y + 1); row++) {
        for (let col = Math.max(0, x - 1); col <= Math.min(width - 1, x + 1); col++) {
          const next = row * width + col;
          if (used[next] || !solid(next)) continue;
          used[next] = 1;
          queue[size++] = next;
        }
      }
    }
    components.push({ size, left, right, top, bottom });
  }
  const largest = components.reduce((max, piece) => Math.max(max, piece.size), 0);
  const pieces = components.filter((piece) => piece.size >= largest * .15 && piece.right - piece.left >= width * .018);
  if (pieces.length !== expected) throw new Error(`${source}: ${pieces.length} peças detectadas, esperadas ${expected}.`);
  return pieces.sort((a, b) => (a.left + a.right) - (b.left + b.right)).map(({ left, right, top, bottom }, i, ordered) => {
    const previous = ordered[i - 1];
    const next = ordered[i + 1];
    const start = Math.max(previous ? Math.floor((previous.right + left) / 2) + 1 : 0, left - 3);
    const end = Math.min(next ? Math.floor((right + next.left) / 2) : width - 1, right + 3);
    const upper = Math.max(0, top - 3);
    return { left: start, top: upper, width: end - start + 1, height: Math.min(height - 1, bottom + 3) - upper + 1 };
  });
}

const filenames = await readdir(raw);
const results = [];
for (const { source, folder, names, arch } of jobs) {
  const matches = filenames.filter((file) => file.replace(/\.(png|jpe?g)$/i, "") === source && /\.(png|jpe?g)$/i.test(file));
  if (matches.length !== 1) throw new Error(`Esperado um arquivo PNG, JPG ou JPEG para ${source} em ${raw}.`);
  const file = join(raw, matches[0]);
  const meta = await sharp(file).metadata();
  const height = arch ? Math.floor(meta.height * .82) : meta.height;
  const width = meta.width;
  const data = await sharp(file).extract({ left: 0, top: 0, width, height }).toColourspace("srgb").ensureAlpha().raw().toBuffer();
  softenBackground(data);
  const image = sharp(data, { raw: { width, height, channels: 4 } });
  const regions = names.length > 1 ? detectPieces(data, width, height, names.length, source) : [{ left: 0, top: 0, width, height }];
  const crops = await Promise.all(regions.map(async (region, i) => {
    // Use a new pipeline so trim happens after the extraction.
    const crop = await image.clone().extract(region).png().toBuffer();
    const output = await sharp(crop)
      .trim({ background: "#00000000", threshold: 0 })
      .resize({ width: 768, height: 768, fit: "inside", withoutEnlargement: true })
      .png()
      .toBuffer();
    return { directory: join(assets, folder), file: `${names[i]}.png`, output };
  }));
  results.push(...crops);
}

for (const { directory, file, output } of results) {
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, file), output);
}
console.log(`${results.length} peças geradas em ${assets}.`);
