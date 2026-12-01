// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  // Canonical URLs, the sitemap and absolute og:image URLs all derive from this.
  site: 'https://ethan-king-portfolio.judson-rec.workers.dev',
  // Astro 7 defaults to JSX whitespace rules, which can join inline words.
  compressHTML: true,
  integrations: [
    sitemap({
      // The contact confirmation page is noindex; keep it out of the sitemap too.
      filter: (page) => !page.endsWith('/contact/thanks/'),
    }),
  ],
  server: {
    host: '127.0.0.1',
    port: 4321,
  },
});
