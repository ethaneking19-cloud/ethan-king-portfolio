/**
 * Adds the portfolio's Content-Security-Policy to dist/_headers after a build.
 *
 * Astro's built-in CSP does not support ClientRouter, and a single static
 * header cannot know which inline scripts each page emitted. Instead we hash
 * every inline script across the portfolio pages and use the union on all
 * portfolio routes. Bundled demos under /showcase are deliberately excluded:
 * they are separate applications with their own inline scripts and APIs.
 */
import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');
const headersPath = join(dist, '_headers');

async function patchClientRouter() {
  const assets = join(dist, '_astro');
  let patched = 0;
  for (const name of await readdir(assets)) {
    if (!name.startsWith('ClientRouter') || !name.endsWith('.js')) continue;
    const file = join(assets, name);
    const source = await readFile(file, 'utf8');
    const next = source.replaceAll('data:application/javascript,', '/empty-module.js');
    if (next !== source) {
      await writeFile(file, next);
      patched += 1;
    }
  }
  if (!patched) {
    throw new Error('ClientRouter data module was not found; refusing to ship a CSP-blocked router.');
  }
}

async function htmlFiles(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name === 'showcase') continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await htmlFiles(path)));
    else if (entry.name.endsWith('.html')) files.push(path);
  }
  return files;
}

const hashes = new Set();
for (const file of await htmlFiles(dist)) {
  const html = await readFile(file, 'utf8');
  for (const match of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    const attributes = match[1];
    const body = match[2];
    if (/\bsrc\s*=/i.test(attributes) || !body.trim()) continue;
    // JSON-LD and other data blocks are not executable scripts.
    if (/\btype\s*=\s*["'](?:application\/(?:ld\+)?json|text\/plain)["']/i.test(attributes)) continue;
    hashes.add(`'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`);
  }
}

if (!hashes.size) throw new Error('No inline scripts found; refusing to emit an incomplete CSP.');

await patchClientRouter();

for (const name of await readdir(join(dist, '_astro'))) {
  if (!name.endsWith('.js')) continue;
  const source = await readFile(join(dist, '_astro', name), 'utf8');
  if (source.includes('data:application/javascript,')) {
    throw new Error('An executable data: script URL survived the build.');
  }
}

// The beacon is optional. If it is present, it is a parser-inserted external
// script and must be allowlisted by origin; normal builds have no such source.
const hasBeacon = (await readFile(join(dist, 'index.html'), 'utf8')).includes(
  'static.cloudflareinsights.com',
);

// Say so out loud: a deploy without the token silently ships no analytics.
console.log(
  hasBeacon
    ? 'analytics: Cloudflare Web Analytics beacon enabled'
    : 'analytics: PUBLIC_CF_BEACON_TOKEN not set, no beacon shipped',
);

let headers = await readFile(headersPath, 'utf8');
if (!headers.includes('__CSP_SCRIPT_HASHES__') || !headers.includes('__CSP_SCRIPT_SOURCES__')) {
  throw new Error('CSP placeholders missing from dist/_headers.');
}
headers = headers
  .replaceAll(
    '__CSP_SCRIPT_SOURCES__',
    hasBeacon ? 'https://static.cloudflareinsights.com' : '',
  )
  .replaceAll('__CSP_SCRIPT_HASHES__', [...hashes].sort().join(' '));
await writeFile(headersPath, headers);

console.log(`security headers: ${hashes.size} inline script hashes, data: disabled`);
