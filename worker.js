/**
 * Static asset host plus the portfolio's contact endpoint.
 *
 * Every page is prerendered, so the Worker serves `dist/` and hands unknown
 * paths the generated 404 page instead of a blank Cloudflare error. The one
 * dynamic route is `POST /api/contact`, which stores a message in D1 and
 * optionally pushes a notification to a private ntfy topic.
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
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/contact') return handleContact(request, env);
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

async function handleContact(request, env) {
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

  try {
    const recent = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM messages WHERE ip_hash = ? AND created_at > datetime('now', '-1 minute')",
    )
      .bind(ipHash)
      .first();
    if ((recent?.n ?? 0) >= 2) {
      return error('Please wait a minute before sending another message.', 429);
    }

    await env.DB.prepare(
      'INSERT INTO messages (name, email, message, ip_hash) VALUES (?, ?, ?, ?)',
    )
      .bind(name, email, message, ipHash)
      .run();
  } catch (cause) {
    console.error('contact insert failed', cause);
    return error('The message could not be saved. Please try again.', 500);
  }

  return isForm ? successRedirect(url) : json({ ok: true });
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
