/**
 * Writes dist/_edit-keys.json: every field the /admin editor can change.
 *
 * The registry is generated from the built HTML rather than maintained by
 * hand, so a `data-edit` attribute added to a page shows up in the editor on
 * the next build and a removed one disappears. Each entry carries the authored
 * text so the editor can show the original next to the override.
 *
 * This runs after the Astro build, next to security-headers.mjs.
 */
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const dist = join(root, 'dist');
const output = join(dist, '_edit-keys.json');

// An element's attributes may contain ">" or quotes, so match them properly
// instead of stopping at the first ">".
const ATTRIBUTES = String.raw`(?:[^>"']|"[^"]*"|'[^']*')*`;
const TEXT_EDIT = new RegExp(
  String.raw`<([a-z][a-z0-9-]*)(${ATTRIBUTES}?)\sdata-edit="([^"]+)"(${ATTRIBUTES})>([^<]*)<\/\1>`,
  'gi',
);
const IMG_TAG = /<img\b[^>]*>/gi;

// Astro escapes apostrophes as &#39;, so numeric entities are decoded by code
// point rather than from a fixed list that would keep missing one.
const ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function decode(value) {
  return value
    .replace(/&(?:#(\d+)|([a-z]+));/gi, (entity, code, name) => {
      if (code) return String.fromCodePoint(Number(code));
      return ENTITIES[name.toLowerCase()] ?? entity;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function attribute(tag, name) {
  const match = tag.match(new RegExp(String.raw`\s${name}="([^"]*)"`, 'i'));
  return match ? decode(match[1]) : '';
}

function routeFor(file) {
  const path = relative(dist, file).split(sep).join('/');
  if (path === 'index.html') return '/';
  return `/${path.replace(/\/?index\.html$/, '/')}`;
}

function labelFor(file, html, route) {
  if (route === '/') return 'Home';
  const title = html.match(/<title>([^<]*)<\/title>/i)?.[1];
  if (title) {
    const text = decode(title).replace(/\s+—\s+Ethan King$/, '');
    if (text && text !== 'Ethan King') return text;
  }
  return route;
}

async function htmlFiles(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name === 'showcase') continue;
    const file = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await htmlFiles(file)));
    else if (entry.name.endsWith('.html') && entry.name !== '404.html') files.push(file);
  }
  return files;
}

const pages = [];
const seen = new Map();

for (const file of (await htmlFiles(dist)).sort()) {
  const html = await readFile(file, 'utf8');
  if (!html.includes('data-edit=')) continue;

  const route = routeFor(file);
  const items = [];
  const keyed = new Set();

  for (const match of html.matchAll(TEXT_EDIT)) {
    const [, tag, , key, , content] = match;
    if (keyed.has(key)) continue;
    keyed.add(key);
    items.push({ key, kind: 'text', default: decode(content) });
  }

  for (const match of html.matchAll(IMG_TAG)) {
    const tag = match[0];
    const key = attribute(tag, 'data-edit');
    if (!key || keyed.has(key)) continue;
    keyed.add(key);
    items.push({
      key,
      kind: 'image',
      default: attribute(tag, 'src'),
      alt: attribute(tag, 'alt'),
    });
  }

  for (const item of items) {
    const previous = seen.get(item.key);
    if (previous) {
      throw new Error(
        `duplicate data-edit key "${item.key}" on ${previous} and ${route}; keys must be unique`,
      );
    }
    seen.set(item.key, route);
  }

  if (items.length) pages.push({ path: route, label: labelFor(file, html, route), items });
}

const registry = { generatedAt: new Date().toISOString(), pages };
await writeFile(output, `${JSON.stringify(registry, null, 2)}\n`);

const count = pages.reduce((total, page) => total + page.items.length, 0);
console.log(`edit registry: ${count} fields across ${pages.length} pages`);
