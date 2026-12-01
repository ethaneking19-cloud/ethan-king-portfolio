#!/usr/bin/env node
/**
 * Re-cut the No More Everyday Problems product photos.
 *
 *   node scripts/prep-nmep-photos.mjs <path-to-nmep-checkout>
 *
 * Cards render images with `object-fit: cover` inside a 16:10 frame, and the
 * source photos run from 1:1 to 1.83:1 — so square product shots were losing
 * their tops and bottoms. Every referenced photo is centred at full height in a
 * 16:10 frame and the space either side is filled with a blurred, zoomed copy of
 * the same photo. Nothing is cropped and there is no flat band to read as a
 * mistake. Filenames are unchanged, so no HTML has to move.
 *
 * Run it against a fresh clone, then deploy that clone; see docs/deploy.md.
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const dir = path.resolve(process.argv[2] ?? '.');
const imgDir = path.join(dir, 'images');

if (!fs.existsSync(imgDir)) {
  console.error(`No images/ folder in ${dir} — point this at the NMEP checkout.`);
  process.exit(1);
}

const RATIO = 1.6; // 16:10, matching .card-photo
const MAX_W = 1200;

/**
 * Every `images/<file>` reference across the site's HTML, CSS and JS.
 * Filenames may contain literal spaces (and `%20` for the same), so both are
 * allowed here — otherwise square product shots are silently left uncut.
 */
function referencedImages() {
  const names = new Set();
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'images' && !entry.name.startsWith('.')) walk(full);
      } else if (/\.(html|css|js|json)$/.test(entry.name)) {
        const text = fs.readFileSync(full, 'utf8');
        for (const match of text.matchAll(/images\/([A-Za-z0-9_.\-% ]+\.(?:jpe?g|png|webp))/gi)) {
          names.add(decodeURIComponent(match[1]));
        }
      }
    }
  };
  walk(dir);
  return [...names];
}

let changed = 0;
let before = 0;
let after = 0;
let skipped = 0;
let alreadyCut = 0;

for (const name of referencedImages()) {
  const file = path.join(imgDir, name);
  if (!fs.existsSync(file)) {
    console.log(`  missing in repo (already broken upstream): ${name}`);
    continue;
  }
  if (!/\.(jpe?g|png)$/i.test(name)) continue;

  const original = fs.readFileSync(file);
  before += original.length;

  const meta = await sharp(original).metadata();
  // Already 16:10: leave the pixels alone. Re-encoding a cut photo again would
  // lose quality and rewrite every file on a second pass.
  if (meta.width && Math.abs(meta.width / meta.height - RATIO) < 0.01) {
    alreadyCut++;
    after += original.length;
    continue;
  }
  const isPng = name.toLowerCase().endsWith('.png');
  const targetW = Math.min(meta.width ?? MAX_W, MAX_W);
  const targetH = Math.round(targetW / RATIO);

  const backdrop = await sharp(original)
    .resize({ width: targetW, height: targetH, fit: 'cover', position: 'centre' })
    .blur(26)
    .modulate({ brightness: 0.98 })
    .toBuffer();

  const subject = await sharp(original)
    .resize({ width: targetW, height: targetH, fit: 'contain', position: 'centre' })
    .toBuffer();

  const pipeline = sharp(backdrop).composite([{ input: subject, gravity: 'centre' }]);
  const buffer = isPng
    ? await pipeline.png({ compressionLevel: 9, palette: true, quality: 82 }).toBuffer()
    : await pipeline.jpeg({ quality: 80, mozjpeg: true, progressive: true }).toBuffer();

  if (buffer.length >= original.length) {
    skipped++;
    after += original.length;
    continue;
  }

  // libvips keeps the source mapped; write beside it and rename instead.
  const temp = `${file}.tmp`;
  fs.writeFileSync(temp, buffer);
  fs.renameSync(temp, file);
  changed++;
  after += buffer.length;
}

const mb = (n) => `${(n / 1024 / 1024).toFixed(2)} MB`;
console.log(
  `photos: ${changed} rewritten, ${alreadyCut} already 16:10, ${skipped} left as-is — ${mb(before)} → ${mb(after)}`
);
