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

    const fallback = await env.ASSETS.fetch(new URL('/404.html', request.url));
    if (!fallback.ok) return response;

    return new Response(fallback.body, {
      status: 404,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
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

  const length = Number(request.headers.get('Content-Length') || 0);
  if (length > MAX_BODY_BYTES) return json({ error: 'That message is too long.' }, 413);

  const type = request.headers.get('Content-Type') || '';
  const isJson = type.includes('application/json');
  const isForm =
    type.includes('application/x-www-form-urlencoded') || type.includes('multipart/form-data');
  if (!isJson && !isForm) return json({ error: 'Unsupported content type.' }, 415);

  const error = (message, status = 400) =>
    isForm ? redirect(url, 'error', message) : json({ error: message }, status);

  let data;
  try {
    data = isJson ? await request.json() : Object.fromEntries(await request.formData());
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
