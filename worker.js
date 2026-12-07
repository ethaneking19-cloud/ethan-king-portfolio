/**
 * Static asset host plus the portfolio's contact endpoint.
 *
 * Every page is prerendered, so the Worker serves `dist/` and hands unknown
 * paths the generated 404 page instead of a blank Cloudflare error. The
 * dynamic routes are `POST /api/contact`, which stores a message in D1 and
 * alerts a private ntfy-compatible topic after the commit, and `GET /api/health`,
 * a read-only D1 connectivity check.
 */

const MAX_BODY_BYTES = 12_000;
const MAX_NAME = 80;
const MAX_EMAIL = 200;
const MAX_MESSAGE = 4000;

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    },
  });

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === '/api/health') return handleHealth(request, env);
    if (url.pathname === '/api/contact') return handleContact(request, env, ctx);
    if (url.pathname.startsWith('/media/')) return handleMedia(request, env, url);
    if (url.pathname.startsWith('/api/admin/')) return handleAdmin(request, env, url);
    if (url.pathname.startsWith('/api/')) return json({ error: 'Not found' }, 404);

    if (isNavigation(request, url) && env.DB) ctx.waitUntil(countView(env, url.pathname));

    const response = await env.ASSETS.fetch(request);
    if (response.status !== 404) return applyEdits(response, env, url);

    // `/404` is the canonical 404 asset. Its _headers rule carries the CSP;
    // requesting `/404.html` would redirect and lose the policy.
    const fallback = await env.ASSETS.fetch(new URL('/404', request.url));
    if (!fallback.ok) return response;

    // Preserve the security headers from _headers on the synthetic 404. The
    // asset is already decoded here, so drop entity headers that would lie
    // about the new response body.
    const headers = new Headers(fallback.headers);
    headers.delete('Content-Encoding');
    headers.delete('Content-Length');
    headers.delete('Transfer-Encoding');
    headers.set('Content-Type', 'text/html; charset=utf-8');

    return new Response(fallback.body, { status: 404, headers });
  },
};

async function handleHealth(request, env) {
  if (request.method !== 'GET') {
    return json({ error: 'Method not allowed' }, 405, { Allow: 'GET' });
  }
  if (!env.DB) return json({ ok: false, d1: 'unavailable' }, 503);

  try {
    // Read-only and column-aware: a missing table or a partial migration must
    // fail. The result is intentionally not returned or counted.
    await env.DB.prepare(
      'SELECT id, name, email, message, ip_hash, created_at FROM messages LIMIT 1',
    ).first()
    return json({ ok: true, d1: 'ok' })
  } catch (cause) {
    console.error('health check failed', cause)
    return json({ ok: false, d1: 'unavailable' }, 503)
  }
}

async function handleContact(request, env, ctx) {
  if (request.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405, { Allow: 'POST' });
  }
  if (!env.DB) return json({ error: 'The contact form is not configured yet.' }, 503);

  const url = new URL(request.url);
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) return json({ error: 'Forbidden' }, 403);

  // Modern browsers label the request context. Reject cross-site form posts
  // even when a client omits the Origin header.
  const fetchSite = request.headers.get('Sec-Fetch-Site');
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'none') {
    return json({ error: 'Forbidden' }, 403);
  }

  const type = request.headers.get('Content-Type') || '';
  const mediaType = type.split(';', 1)[0].trim().toLowerCase();
  const isJson = mediaType === 'application/json';
  const isForm =
    mediaType === 'application/x-www-form-urlencoded' || mediaType === 'multipart/form-data';
  if (!isJson && !isForm) return json({ error: 'Unsupported content type.' }, 415);

  const error = (message, status = 400) =>
    isForm ? redirect(url, 'error', message) : json({ error: message }, status);

  // A declared, bounded length is what makes the body safe to read: reject
  // chunked uploads instead of buffering a stream of unknown size. Browsers
  // send Content-Length for both JSON fetch and normal form submissions.
  const declaredLength = request.headers.get('Content-Length');
  if (declaredLength === null) return error('A content length is required.', 411);
  const length = Number(declaredLength);
  if (!Number.isInteger(length) || length < 0) return error('The message could not be read.');
  if (length > MAX_BODY_BYTES) return error('That message is too long.', 413);

  const encoding = request.headers.get('Content-Encoding');
  if (encoding && encoding.toLowerCase() !== 'identity') {
    return error('Unsupported content encoding.', 415);
  }

  let body;
  try {
    body = new Uint8Array(await request.arrayBuffer());
  } catch {
    return error('The message could not be read.');
  }
  if (body.byteLength !== length) return error('The message could not be read.');

  let data;
  try {
    data = isJson
      ? JSON.parse(new TextDecoder().decode(body))
      : Object.fromEntries(
          await new Response(body, { headers: { 'Content-Type': type } }).formData(),
        );
  } catch {
    return error('The message could not be read.');
  }
  if (!data || typeof data !== 'object') return error('The message could not be read.');

  // Hidden field that only a bot fills in. Accept silently so it does not retry.
  if (typeof data.website === 'string' && data.website.trim()) {
    return isForm ? successRedirect(url) : json({ ok: true });
  }

  const name = clean(data.name, MAX_NAME);
  const email = String(data.email ?? '').replace(/\s+/g, '').slice(0, MAX_EMAIL);
  const message = String(data.message ?? '').trim().slice(0, MAX_MESSAGE);

  if (!name) return error('Please add your name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return error('That email address does not look right.');
  }
  if (message.length < 10) return error('Please add a little more detail.');

  const ipHash = await sha256(
    `${request.headers.get('CF-Connecting-IP') || 'unknown'}:${env.CONTACT_SALT || ''}`,
  );

  let messageId = null;
  try {
    const recent = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM messages WHERE ip_hash = ? AND created_at > datetime('now', '-1 minute')",
    )
      .bind(ipHash)
      .first();
    if ((recent?.n ?? 0) >= 2) {
      return error('Please wait a minute before sending another message.', 429);
    }

    const inserted = await env.DB.prepare(
      'INSERT INTO messages (name, email, message, ip_hash) VALUES (?, ?, ?, ?)',
    )
      .bind(name, email, message, ipHash)
      .run();
    messageId = inserted.meta?.last_row_id ?? null;
  } catch (cause) {
    console.error('contact insert failed', cause);
    return error('The message could not be saved. Please try again.', 500);
  }

  // The insert is the source of truth. A notification failure must not turn a
  // saved inquiry into an error for the sender, and waitUntil keeps the fetch
  // off the response path.
  const alert = sendContactAlert(env, { id: messageId }).catch((cause) => {
    console.error(`contact alert failed for inquiry #${messageId ?? 'unknown'}`, cause);
  });
  if (ctx?.waitUntil) ctx.waitUntil(alert);
  else await alert;

  return isForm ? successRedirect(url) : json({ ok: true });
}

async function sendContactAlert(env, { id }) {
  if (!env.CONTACT_ALERT_URL) return;

  const body = [
    id === null ? 'New inquiry saved.' : `Inquiry #${id} saved.`,
    'Read it with: npm run messages',
  ].join('\n');

  // One retry covers a transient fetch or 5xx. A delivered alert can be
  // duplicated if the first response was lost, but a missed inquiry is worse.
  let lastError;
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    try {
      const response = await fetch(env.CONTACT_ALERT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain; charset=utf-8',
          Title: 'New portfolio inquiry',
          Priority: 'high',
          Tags: 'email',
        },
        body,
        signal: AbortSignal.timeout(5000),
      });

      if (response.ok) return;
      throw new Error(`alert webhook returned HTTP ${response.status}`);
    } catch (cause) {
      lastError = cause;
      if (attempt === 1) await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }

  throw lastError;
}

function clean(value, max) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function successRedirect(url) {
  return Response.redirect(new URL('/contact/thanks/', url.origin).href, 303);
}

function redirect(url, key, value) {
  const target = new URL('/contact/', url.origin);
  target.searchParams.set(key, value);
  return Response.redirect(target.href, 303);
}

async function sha256(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/* ===========================================================================
 * Editable copy
 *
 * The site is prerendered, so an edit cannot rebuild HTML. Instead every
 * editable node carries `data-edit="key"`, and the build writes the list of
 * those keys to dist/_edit-keys.json. Overrides live in D1 and the Worker
 * swaps them into the HTML as the page leaves; with no overrides saved the
 * response is passed through untouched.
 *
 * Editable elements are leaves: the rewrite only matches elements whose
 * content has no child tag, so nested markup is never mangled.
 * ========================================================================= */

const SESSION_COOKIE = 'portfolio_admin';
const SESSION_SECONDS = 12 * 60 * 60;
const MAX_TEXT = 8000;
const MAX_MEDIA_BYTES = 700_000;
const MAX_LOGIN_ATTEMPTS = 8;
const EDIT_CACHE_MS = 30_000;
const ATTRIBUTES = `(?:[^>"']|"[^"]*"|'[^']*')*`;
const TEXT_EDIT = new RegExp(`<([a-z][a-z0-9-]*)(${ATTRIBUTES}?)\\sdata-edit="([^"]+)"(${ATTRIBUTES})>([^<]*)<\\/\\1>`, 'gi');
const REGISTRY_PATH = '/_edit-keys.json';

let editsCache = { at: 0, map: new Map() };
let registryCache = null;

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function readAttribute(tag, name) {
  const match = tag.match(new RegExp(`\\s${name}="([^"]*)"`, 'i'));
  return match ? match[1] : null;
}

/** Constant-time comparison so a wrong password leaks nothing by timing. */
function timingSafeEqual(a, b) {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  let difference = left.length ^ right.length;
  const length = Math.max(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    difference |= (left[index] ?? 0) ^ (right[index] ?? 0);
  }
  return difference === 0;
}

async function loadRegistry(env, requestUrl) {
  if (registryCache) return registryCache;
  const empty = { pages: [], paths: new Set() };
  try {
    const response = await env.ASSETS.fetch(new URL(REGISTRY_PATH, requestUrl));
    if (!response.ok) return empty;
    const data = await response.json();
    const pages = Array.isArray(data?.pages) ? data.pages : [];
    registryCache = { pages, paths: new Set(pages.map((page) => page.path)) };
  } catch (cause) {
    console.error('edit registry unavailable', cause);
    return empty;
  }
  return registryCache;
}

async function loadEdits(env) {
  const now = Date.now();
  if (now - editsCache.at < EDIT_CACHE_MS) return editsCache.map;
  const map = new Map();
  try {
    const { results } = await env.DB.prepare('SELECT key, kind, value FROM edits').all();
    for (const row of results || []) map.set(row.key, { kind: row.kind, value: row.value });
  } catch (cause) {
    // A missing table must not take the site down; it only means no overrides.
    console.error('edits load failed', cause);
  }
  editsCache = { at: now, map };
  return map;
}

function rewriteHtml(html, map) {
  let out = html.replace(TEXT_EDIT, (match, tag, before, key, after) => {
    const row = map.get(key);
    if (!row || row.kind !== 'text') return match;
    return `<${tag}${before} data-edit="${key}"${after}>${escapeHtml(row.value)}</${tag}>`;
  });

  out = out.replace(/<img\b[^>]*>/gi, (tag) => {
    const key = readAttribute(tag, 'data-edit');
    if (!key) return tag;
    const row = map.get(key);
    if (!row || row.kind !== 'image') return tag;

    let data;
    try {
      data = JSON.parse(row.value);
    } catch {
      return tag;
    }
    if (!data || typeof data.src !== 'string' || !data.src) return tag;

    // A replaced picture has no responsive renditions and may not share the
    // original's aspect ratio, so drop the attributes that describe the old one.
    let next = tag
      .replace(/\ssrcset="[^"]*"/i, '')
      .replace(/\ssizes="[^"]*"/i, '')
      .replace(/\swidth="[^"]*"/i, '')
      .replace(/\sheight="[^"]*"/i, '')
      .replace(/\ssrc="[^"]*"/i, ` src="${escapeHtml(data.src)}"`);

    if (typeof data.alt === 'string') {
      next = readAttribute(next, 'alt') === null
        ? next.replace(/>$/, ` alt="${escapeHtml(data.alt)}">`)
        : next.replace(/\salt="[^"]*"/i, ` alt="${escapeHtml(data.alt)}"`);
    }
    return next;
  });

  return out;
}

async function applyEdits(response, env, url) {
  if (!env.DB || response.status !== 200) return response;
  const type = response.headers.get('content-type') || '';
  if (!type.includes('text/html')) return response;
  // A compressed body cannot be rewritten as text without decoding it first.
  const encoding = (response.headers.get('content-encoding') || 'identity').toLowerCase();
  if (encoding !== 'identity') return response;

  const registry = await loadRegistry(env, url.href);
  if (!registry.paths.has(url.pathname)) return response;

  const map = await loadEdits(env);
  if (!map.size) return response;

  const html = await response.text();
  const headers = new Headers(response.headers);
  // The asset's validators describe the authored file, not the rewritten body.
  headers.delete('etag');
  headers.delete('content-length');
  headers.set('Content-Type', 'text/html; charset=utf-8');
  return new Response(rewriteHtml(html, map), { status: 200, headers });
}

/* ------------------------------ /media/* -------------------------------- */

function base64ToBytes(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function handleMedia(request, env, url) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return json({ error: 'Method not allowed' }, 405, { Allow: 'GET, HEAD' });
  }

  const key = decodeURIComponent(url.pathname.slice('/media/'.length));
  if (!key || !/^[a-z0-9][a-z0-9._-]*$/i.test(key) || !env.DB) return new Response('Not found', { status: 404 });

  let row = null;
  try {
    row = await env.DB.prepare('SELECT mime, b64 FROM images WHERE key = ?').bind(key).first();
  } catch {
    return new Response('Not found', { status: 404 });
  }
  if (!row) return new Response('Not found', { status: 404 });

  return new Response(request.method === 'HEAD' ? null : base64ToBytes(row.b64), {
    headers: {
      'Content-Type': row.mime,
      // The editor links the file with a ?v= of its own hash, so this is safe.
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/* ------------------------------ /api/admin/* ----------------------------- */

function isConfigured(env) {
  return Boolean(env.ADMIN_PASSWORD);
}

function crossSite(request, url) {
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) return true;
  const site = request.headers.get('Sec-Fetch-Site');
  return Boolean(site && site !== 'same-origin' && site !== 'none');
}

async function readJson(request, limit) {
  const type = (request.headers.get('Content-Type') || '').split(';', 1)[0].trim().toLowerCase();
  if (type !== 'application/json') return { ok: false, status: 415, error: 'Send JSON.' };

  const declared = request.headers.get('Content-Length');
  if (declared === null) return { ok: false, status: 411, error: 'A content length is required.' };
  const length = Number(declared);
  if (!Number.isInteger(length) || length < 0) {
    return { ok: false, status: 400, error: 'That request could not be read.' };
  }
  if (length > limit) return { ok: false, status: 413, error: 'That is too large.' };

  try {
    const data = JSON.parse(await request.text());
    if (!data || typeof data !== 'object') throw new Error('not an object');
    return { ok: true, data };
  } catch {
    return { ok: false, status: 400, error: 'That request could not be read.' };
  }
}

async function sessionSigner(env) {
  const secret = env.ADMIN_SESSION_SECRET || env.ADMIN_PASSWORD || '';
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
}

async function createSession(env, expires) {
  const signer = await sessionSigner(env);
  const signature = new Uint8Array(
    await crypto.subtle.sign('HMAC', signer, new TextEncoder().encode(`v1.${expires}`)),
  );
  return `v1.${expires}.${[...signature].map((byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

async function readSession(request, env) {
  if (!isConfigured(env)) return null;
  const header = request.headers.get('Cookie') || '';
  const match = header.match(new RegExp(`(?:^|;\\s*)${SESSION_COOKIE}=([^;]+)`));
  if (!match) return null;

  const [version, expires] = match[1].split('.');
  if (version !== 'v1' || !/^\d+$/.test(expires || '')) return null;
  if (Number(expires) * 1000 <= Date.now()) return null;

  const expected = await createSession(env, expires);
  return timingSafeEqual(match[1], expected) ? Number(expires) : null;
}

function sessionCookie(value, url, maxAge) {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

function missingTables() {
  return json(
    { error: 'The editor tables are missing. Run `npm run admin:schema` once, then reload.' },
    503,
  );
}

async function handleAdmin(request, env, url) {
  const { pathname } = url;

  if (pathname === '/api/admin/session') {
    if (request.method === 'GET') {
      return json({
        configured: isConfigured(env),
        authenticated: Boolean(await readSession(request, env)),
      });
    }
    if (request.method === 'POST') return signIn(request, env, url);
    if (request.method === 'DELETE') {
      return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', url, 0) });
    }
    return json({ error: 'Method not allowed' }, 405, { Allow: 'GET, POST, DELETE' });
  }

  if (!(await readSession(request, env))) {
    return json({ error: 'Sign in to use the editor.' }, 401);
  }

  if (pathname === '/api/admin/status') {
    if (request.method !== 'GET') {
      return json({ error: 'Method not allowed' }, 405, { Allow: 'GET' });
    }
    return readStatus(env);
  }

  if (pathname === '/api/admin/content') {
    if (request.method === 'GET') return readContent(request, env);
    if (request.method === 'PUT') {
      if (crossSite(request, url)) return json({ error: 'Forbidden' }, 403);
      return saveContent(request, env);
    }
    return json({ error: 'Method not allowed' }, 405, { Allow: 'GET, PUT' });
  }

  if (pathname === '/api/admin/media') {
    if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, { Allow: 'POST' });
    if (crossSite(request, url)) return json({ error: 'Forbidden' }, 403);
    return uploadMedia(request, env);
  }

  return json({ error: 'Not found' }, 404);
}

/* --------------------------- page-view counting -------------------------- */

/**
 * A page view is a request the browser itself labels a navigation, for an HTML
 * document. Bots and asset requests never carry both, so the counter stays free
 * of crawler noise without a user-agent list.
 */
function isNavigation(request, url) {
  if (request.method !== 'GET') return false;
  if ((request.headers.get('Sec-Fetch-Mode') || '') !== 'navigate') return false;
  if (!(request.headers.get('Accept') || '').includes('text/html')) return false;
  const path = url.pathname;
  if (/^\/(api|media|showcase)\//.test(path)) return false;
  return !['/admin', '/admin/', '/status', '/status/', '/404', '/404.html'].includes(path);
}

/** One integer per path per UTC day. Failure here must never affect the page. */
async function countView(env, pathname) {
  const path = (pathname.replace(/index\.html$/, '') || '/').slice(0, 120);
  try {
    await env.DB.prepare(
      "INSERT INTO views (path, day, hits) VALUES (?, date('now'), 1) " +
        'ON CONFLICT(path, day) DO UPDATE SET hits = hits + 1',
    )
      .bind(path)
      .run();
  } catch (cause) {
    // A missing table is expected until `npm run analytics:schema` has run.
    console.error('view count skipped', cause?.message ?? cause);
  }
}

/* ------------------------------ /status data ----------------------------- */

/**
 * Everything the private status page shows. Counts and timestamps only: no
 * message bodies, no email addresses and no IP hashes leave the database.
 */
async function readStatus(env) {
  const config = {
    adminPassword: Boolean(env.ADMIN_PASSWORD),
    adminSessionSecret: Boolean(env.ADMIN_SESSION_SECRET),
    contactSalt: Boolean(env.CONTACT_SALT),
    contactAlert: Boolean(env.CONTACT_ALERT_URL),
  };

  try {
    const messages = await env.DB.prepare(
      'SELECT COUNT(*) AS total, MAX(created_at) AS latest FROM messages',
    ).first();
    const recentMessages = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM messages WHERE created_at > datetime('now', '-7 days')",
    ).first();
    const edits = await env.DB.prepare('SELECT COUNT(*) AS n FROM edits').first();
    const images = await env.DB.prepare(
      'SELECT COUNT(*) AS n, COALESCE(SUM(bytes), 0) AS bytes FROM images',
    ).first();
    const attempts = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM admin_attempts WHERE created_at > datetime('now', '-24 hours')",
    ).first();

    let traffic = null;
    try {
      const today = await env.DB.prepare(
        "SELECT COALESCE(SUM(hits), 0) AS n FROM views WHERE day = date('now')",
      ).first();
      const week = await env.DB.prepare(
        "SELECT COALESCE(SUM(hits), 0) AS n FROM views WHERE day > date('now', '-7 days')",
      ).first();
      const total = await env.DB.prepare('SELECT COALESCE(SUM(hits), 0) AS n FROM views').first();
      const top = await env.DB.prepare(
        "SELECT path, SUM(hits) AS hits FROM views WHERE day > date('now', '-30 days') " +
          'GROUP BY path ORDER BY hits DESC LIMIT 8',
      ).all();
      const days = await env.DB.prepare(
        "SELECT day, SUM(hits) AS hits FROM views WHERE day > date('now', '-14 days') " +
          'GROUP BY day ORDER BY day',
      ).all();
      traffic = {
        today: today?.n ?? 0,
        week: week?.n ?? 0,
        total: total?.n ?? 0,
        top: top.results ?? [],
        days: days.results ?? [],
      };
    } catch (cause) {
      console.error('traffic unavailable', cause?.message ?? cause);
    }

    return json({
      ok: true,
      config,
      data: {
        messages: messages?.total ?? 0,
        messagesLast7: recentMessages?.n ?? 0,
        latestMessageAt: messages?.latest ?? null,
        edits: edits?.n ?? 0,
        images: images?.n ?? 0,
        imageBytes: images?.bytes ?? 0,
        failedSignIns24h: attempts?.n ?? 0,
      },
      traffic,
    });
  } catch (cause) {
    console.error('status unavailable', cause);
    return json(
      { error: 'The editor tables are missing. Run `npm run admin:schema`, then reload.' },
      503,
    );
  }
}

async function signIn(request, env, url) {
  if (!isConfigured(env)) {
    return json(
      { error: 'The editor is not configured. Set the ADMIN_PASSWORD secret, then reload.' },
      503,
    );
  }

  const body = await readJson(request, 4000);
  if (!body.ok) return json({ error: body.error }, body.status);

  const password = typeof body.data.password === 'string' ? body.data.password : '';
  if (!password) return json({ error: 'Enter your password.' }, 400);

  const ipHash = await sha256(
    `${request.headers.get('CF-Connecting-IP') || 'unknown'}:${env.CONTACT_SALT || ''}`,
  );

  let attempts = 0;
  try {
    const recent = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM admin_attempts WHERE ip_hash = ? AND created_at > datetime('now', '-15 minutes')",
    )
      .bind(ipHash)
      .first();
    attempts = recent?.n ?? 0;
  } catch (cause) {
    console.error('admin attempts unavailable', cause);
    return missingTables();
  }

  if (attempts >= MAX_LOGIN_ATTEMPTS) {
    return json({ error: 'Too many attempts. Try again in fifteen minutes.' }, 429);
  }

  const matches = timingSafeEqual(await sha256(password), await sha256(env.ADMIN_PASSWORD));
  if (!matches) {
    try {
      await env.DB.prepare('INSERT INTO admin_attempts (ip_hash) VALUES (?)').bind(ipHash).run();
    } catch (cause) {
      console.error('admin attempt log failed', cause);
    }
    return json({ error: 'That password is not right.' }, 401);
  }

  try {
    await env.DB.prepare('DELETE FROM admin_attempts WHERE ip_hash = ?').bind(ipHash).run();
  } catch {
    // A stale counter is harmless; the window expires on its own.
  }

  const expires = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  return json(
    { ok: true, expires },
    200,
    { 'Set-Cookie': sessionCookie(await createSession(env, expires), url, SESSION_SECONDS) },
  );
}

async function readContent(request, env) {
  if (!env.DB) return missingTables();
  const registry = await loadRegistry(env, request.url);

  let values = {};
  try {
    const { results } = await env.DB.prepare('SELECT key, kind, value, updated_at FROM edits').all();
    for (const row of results || []) {
      values[row.key] = { kind: row.kind, value: row.value, updatedAt: row.updated_at };
    }
  } catch (cause) {
    console.error('edits read failed', cause);
    return missingTables();
  }

  return json({ registry: { pages: registry.pages }, values });
}

function allowedImageSrc(src) {
  return /^\/media\/[a-z0-9][a-z0-9._-]*(\?v=[a-z0-9]+)?$/i.test(src) || /^https:\/\/[^\s"'<>]+$/i.test(src);
}

async function saveContent(request, env) {
  if (!env.DB) return missingTables();

  const body = await readJson(request, 400_000);
  if (!body.ok) return json({ error: body.error }, body.status);

  const registry = await loadRegistry(env, request.url);
  const known = new Map();
  for (const page of registry.pages) for (const item of page.items) known.set(item.key, item);
  if (!known.size) return json({ error: 'No editable fields were found. Run a build first.' }, 503);

  const updates = Array.isArray(body.data.updates) ? body.data.updates : [];
  const removals = Array.isArray(body.data.removals) ? body.data.removals : [];
  if (updates.length + removals.length > 80) {
    return json({ error: 'That is too many changes at once.' }, 413);
  }

  const statements = [];
  for (const update of updates) {
    const item = update && known.get(update.key);
    if (!item) return json({ error: `Unknown field: ${update?.key ?? 'missing'}` }, 400);

    if (item.kind === 'image') {
      const value = update.value || {};
      const src = typeof value.src === 'string' ? value.src.trim() : '';
      const alt = typeof value.alt === 'string' ? value.alt.trim() : '';
      if (!allowedImageSrc(src)) {
        return json({ error: 'An image address must be an uploaded file or an https URL.' }, 400);
      }
      if (alt.length > 400) return json({ error: 'That description is too long.' }, 400);
      statements.push(
        env.DB.prepare(
          "INSERT INTO edits (key, kind, value) VALUES (?, 'image', ?) ON CONFLICT(key) DO UPDATE SET kind = 'image', value = excluded.value, updated_at = datetime('now')",
        ).bind(item.key, JSON.stringify({ src, alt })),
      );
      continue;
    }

    const value = typeof update.value === 'string' ? update.value.trim() : '';
    if (!value) {
      statements.push(env.DB.prepare('DELETE FROM edits WHERE key = ?').bind(item.key));
      continue;
    }
    if (value.length > MAX_TEXT) return json({ error: 'That text is too long.' }, 400);
    statements.push(
      env.DB.prepare(
        "INSERT INTO edits (key, kind, value) VALUES (?, 'text', ?) ON CONFLICT(key) DO UPDATE SET kind = 'text', value = excluded.value, updated_at = datetime('now')",
      ).bind(item.key, value),
    );
  }

  for (const key of removals) {
    if (!known.has(key)) return json({ error: `Unknown field: ${key}` }, 400);
    statements.push(env.DB.prepare('DELETE FROM edits WHERE key = ?').bind(key));
  }

  if (!statements.length) return json({ ok: true, saved: 0 });

  try {
    await env.DB.batch(statements);
  } catch (cause) {
    console.error('edits save failed', cause);
    return json({ error: 'The changes could not be saved. Please try again.' }, 500);
  }

  // The next request reloads from D1 instead of serving the previous map.
  editsCache = { at: 0, map: new Map() };
  return json({ ok: true, saved: statements.length });
}

async function uploadMedia(request, env) {
  if (!env.DB) return missingTables();

  const body = await readJson(request, 1_500_000);
  if (!body.ok) return json({ error: body.error }, body.status);

  const key = typeof body.data.key === 'string' ? body.data.key : '';
  const dataUrl = typeof body.data.dataUrl === 'string' ? body.data.dataUrl : '';

  const registry = await loadRegistry(env, request.url);
  const known = new Map();
  for (const page of registry.pages) for (const item of page.items) known.set(item.key, item);
  const item = known.get(key);
  if (!item || item.kind !== 'image') return json({ error: 'Unknown image field.' }, 400);

  const match = dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return json({ error: 'Use a JPEG, PNG or WebP image.' }, 415);

  const [, mime, b64] = match;
  const bytes = Math.floor((b64.length * 3) / 4);
  if (bytes > MAX_MEDIA_BYTES) {
    return json({ error: 'That image is still too large after resizing.' }, 413);
  }

  try {
    await env.DB.prepare(
      "INSERT INTO images (key, mime, b64, bytes) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET mime = excluded.mime, b64 = excluded.b64, bytes = excluded.bytes, updated_at = datetime('now')",
    )
      .bind(key, mime, b64, bytes)
      .run();
  } catch (cause) {
    console.error('media insert failed', cause);
    return missingTables();
  }

  const version = (await sha256(b64)).slice(0, 10);
  return json({ ok: true, src: `/media/${key}?v=${version}` });
}
