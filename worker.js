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
    if (url.pathname.startsWith('/api/')) return json({ error: 'Not found' }, 404);

    const response = await env.ASSETS.fetch(request);
    if (response.status !== 404) return response;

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
