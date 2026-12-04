#!/usr/bin/env node
/**
 * Regenerate public/og.jpg — the 1200×630 social card used by the homepage and
 * the index pages (case studies render their own from their cover).
 *
 *   node scripts/build-og.mjs
 *
 * The card is HTML rather than a hand-made file so the copy cannot drift away
 * from the site again. Type sizes, colours and the corner mark come from the
 * same tokens as the pages.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
import { findChrome } from './browser-preview.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'public', 'og.jpg')

// Keep in step with the hero statement on src/pages/index.astro and the ledger
// counts the homepage prints.
const COPY = {
  label: 'Portfolio — 2026',
  name: 'Ethan King',
  statement: 'Web apps for ministries, small businesses, and the teams behind them.',
  meta: 'Seven entries / five disciplines / Nashville, TN',
}

const HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Newsreader:ital,opsz,wght@0,6..72,200..500;1,6..72,200..500&display=swap"
      rel="stylesheet"
    />
    <style>
      :root {
        --paper: #f2efe9;
        --ink: #14130f;
        --muted: #6b665c;
        --rule: #d8d3c7;
        --accent: #b23a20;
        --font-display: 'Newsreader', ui-serif, Georgia, serif;
        --font-mono: 'JetBrains Mono', ui-monospace, Consolas, monospace;
      }
      * { margin: 0; box-sizing: border-box; }
      html, body { width: 1200px; height: 630px; }
      body {
        background: var(--paper);
        color: var(--ink);
        padding: 70px 85px 62px;
        display: flex;
        flex-direction: column;
        -webkit-font-smoothing: antialiased;
        text-rendering: optimizeLegibility;
      }
      .top { display: flex; align-items: flex-start; justify-content: space-between; }
      .mark { width: 46px; height: 46px; }
      .slash { width: 96px; height: 2px; background: var(--accent); margin-top: 22px; }
      .label {
        font-family: var(--font-mono);
        font-size: 17px;
        font-weight: 400;
        letter-spacing: 0.16em;
        text-transform: uppercase;
        color: var(--muted);
        margin-top: 38px;
      }
      .name {
        font-family: var(--font-display);
        font-size: 94px;
        font-weight: 400;
        line-height: 1;
        letter-spacing: -0.015em;
        margin-top: 20px;
      }
      .statement {
        font-family: var(--font-display);
        font-style: italic;
        font-size: 43px;
        line-height: 1.24;
        max-width: 18ch;
        margin-top: 26px;
      }
      .foot {
        margin-top: auto;
        border-top: 1px solid var(--rule);
        padding-top: 22px;
        font-family: var(--font-mono);
        font-size: 15px;
        letter-spacing: 0.13em;
        text-transform: uppercase;
        color: var(--muted);
      }
    </style>
  </head>
  <body>
    <div class="top">
      <svg class="mark" viewBox="0 0 32 32" aria-hidden="true">
        <path
          d="M5 10.5V5h5.5M21.5 5H27v5.5M27 21.5V27h-5.5M10.5 27H5v-5.5"
          stroke="#14130f"
          stroke-width="2.2"
          fill="none"
          stroke-linecap="square"
        />
        <rect x="13" y="13" width="6" height="6" fill="#b23a20" />
      </svg>
      <div class="slash"></div>
    </div>
    <p class="label">${COPY.label}</p>
    <p class="name">${COPY.name}</p>
    <p class="statement">${COPY.statement}</p>
    <p class="foot">${COPY.meta}</p>
  </body>
</html>`

const browser = await chromium.launch({ executablePath: findChrome(), headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })
  await page.setContent(HTML, { waitUntil: 'networkidle' })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(400)
  await page.screenshot({ path: OUT, type: 'jpeg', quality: 88 })
} finally {
  await browser.close()
}

const { size } = fs.statSync(OUT)
console.log(`wrote public/og.jpg (${Math.round(size / 1024)} KB, 1200×630)`)
