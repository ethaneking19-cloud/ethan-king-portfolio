// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  // Canonical URLs, the sitemap and absolute og:image URLs all derive from this.
  site: 'https://ethan-king-portfolio.ethanking.workers.dev',
  // Astro 7 defaults to JSX whitespace rules, which can join inline words.
  compressHTML: true,
  integrations: [
    sitemap({
      // The contact confirmation page and the private editor are noindex;
      // keep them out of the sitemap too.
      filter: (page) => !page.endsWith('/contact/thanks/') && !page.endsWith('/admin/'),
    }),
  ],
  server: {
    host: '127.0.0.1',
    port: 4321,
  },
});
