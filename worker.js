/**
 * Static asset host for the Astro build.
 *
 * Every page is prerendered, so the Worker only serves `dist/` and hands
 * unknown paths the generated 404 page instead of a blank Cloudflare error.
 */
export default {
  async fetch(request, env) {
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
