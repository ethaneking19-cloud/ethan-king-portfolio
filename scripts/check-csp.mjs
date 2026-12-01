#!/usr/bin/env node
/**
 * Browser-level CSP regression check for the portfolio.
 *
 * This is intentionally separate from the case-study smoke suite: it must run
 * against the Worker/static-assets stack so `_headers` is applied. Astro's
 * preview server does not apply Cloudflare's `_headers` file.
 *
 * For every portfolio route it:
 *   - requires a Content-Security-Policy response header
 *   - requires a hash-pinned `script-src` with no `data:` source
 *   - records `securitypolicyviolation` events for script directives
 *   - follows ClientRouter view transitions and checks them too
 *
 * Defaults to a local Worker on http://127.0.0.1:8787 and starts one with
 * `wrangler dev` if needed. Set CSP_BASE_URL to check an already-running
 * deployment; this is deliberately separate from SMOKE_BASE_URL because Astro
 * preview does not apply `_headers`.
 */
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BASE_URL = (process.env.CSP_BASE_URL || 'http://127.0.0.1:8787').replace(/\/+$/, '')
const BASE_ORIGIN = new URL(BASE_URL).origin
const BASE_HOST = new URL(BASE_URL).hostname
const EXPLICIT_BASE = Boolean(process.env.CSP_BASE_URL)

const TRANSITIONS = ['/work/', '/about/', '/contact/']

function discoverRoutes() {
  const dist = path.join(ROOT, 'dist')
  const routes = []

  function walk(directory, prefix = '') {
    for (const entry of fs
      .readdirSync(directory, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name))) {
      // The bundled demos have their own CSP/no-CSP behavior.
      if (entry.name === 'showcase') continue
      const file = path.join(directory, entry.name)
      if (entry.isDirectory()) {
        walk(file, `${prefix}/${entry.name}`.replace(/\/+/g, '/'))
        continue
      }
      if (!entry.name.endsWith('.html') || entry.name === '404.html') continue

      const route =
        entry.name === 'index.html'
          ? prefix
            ? `${prefix}/`
            : '/'
          : `${prefix}/${entry.name.replace(/\.html$/, '')}`
      routes.push({ path: route, status: 200 })
    }
  }

  if (!fs.existsSync(dist)) throw new Error('dist/ is missing; run npm run build first')
  walk(dist)
  // Exercise the Worker's synthetic 404 path, not the redirecting asset.
  routes.push({ path: '/missing-page/', status: 404 })
  return routes
}

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean)

let worker = null
let workerLog = ''

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function isBaseUp() {
  try {
    const response = await fetch(`${BASE_URL}/work/`, { signal: AbortSignal.timeout(2500) })
    return response.ok
  } catch {
    return false
  }
}

function stopWorker() {
  if (!worker || worker.exitCode !== null) return
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(worker.pid), '/T', '/F'], { stdio: 'ignore' })
  } else {
    worker.kill('SIGTERM')
  }
}

async function ensureBase() {
  if (await isBaseUp()) {
    // Do not trust a process merely because it owns the default port: it may
    // be an old build and would hide a regression.
    if (!EXPLICIT_BASE) {
      throw new Error(
        `a server is already running at ${BASE_URL}; stop it or set CSP_BASE_URL to use that exact deployment`,
      )
    }
    return
  }

  if (BASE_HOST !== '127.0.0.1' && BASE_HOST !== 'localhost') {
    throw new Error(`CSP_BASE_URL is not reachable: ${BASE_URL}`)
  }

  const base = new URL(BASE_URL)
  if (!fs.existsSync(path.join(ROOT, 'dist', 'index.html'))) {
    throw new Error('dist/ is missing; run npm run build first')
  }

  const wrangler = process.env.WRANGLER || 'wrangler'
  const args = [
    'dev',
    '--port',
    base.port || '8787',
    '--ip',
    '127.0.0.1',
    '--compatibility-date',
    // The installed Wrangler's bundled workerd does not yet know the deploy
    // compatibility date. This override only affects the local check; the
    // deployed Worker keeps the date from wrangler.jsonc.
    process.env.WRANGLER_COMPATIBILITY_DATE || '2026-08-06',
  ]
  const onWindows = process.platform === 'win32'
  worker = spawn(
    onWindows ? process.env.ComSpec || 'cmd.exe' : wrangler,
    onWindows ? ['/d', '/s', '/c', [wrangler, ...args].join(' ')] : args,
    {
      cwd: ROOT,
      env: process.env,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
  worker.stdout.on('data', (chunk) => {
    workerLog = `${workerLog}${chunk}`.slice(-6000)
  })
  worker.stderr.on('data', (chunk) => {
    workerLog = `${workerLog}${chunk}`.slice(-6000)
  })
  worker.on('error', (error) => {
    workerLog = `${workerLog}${error.message}\n`.slice(-6000)
  })

  const deadline = Date.now() + 45_000
  while (Date.now() < deadline) {
    if (worker.exitCode !== null) {
      throw new Error(`wrangler dev exited (${worker.exitCode}).\n${workerLog}`)
    }
    if (await isBaseUp()) return
    await delay(250)
  }
  throw new Error(`wrangler dev did not become ready at ${BASE_URL}.\n${workerLog}`)
}

function findChrome() {
  const found = CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate))
  if (!found) {
    throw new Error('Chrome or Edge was not found; set CHROME_PATH to its executable.')
  }
  return found
}

function scriptPolicy(response) {
  const csp = response?.headers()['content-security-policy']
  if (!csp) return { error: 'missing Content-Security-Policy header' }

  const directives = new Map()
  for (const part of csp.split(';')) {
    const [name, ...values] = part.trim().split(/\s+/)
    if (name) directives.set(name.toLowerCase(), values.join(' '))
  }

  const script = directives.get('script-src')
  if (!script) return { error: 'CSP has no script-src directive' }

  const allowed = new Set(["'self'", 'https://static.cloudflareinsights.com'])
  for (const name of ['script-src', 'script-src-elem']) {
    const sources = directives.get(name)
    if (!sources) continue

    const tokens = sources.split(/\s+/).filter(Boolean)
    let hashes = 0
    for (const token of tokens) {
      if (/^'sha(?:256|384|512)-[A-Za-z0-9+/=]+'$/.test(token)) {
        hashes += 1
        continue
      }
      if (allowed.has(token)) continue
      return { error: `${name} allows unexpected source ${token}` }
    }
    if (!hashes) return { error: `${name} is not hash-pinned (${sources})` }
  }

  const attr = directives.get('script-src-attr')
  if (attr !== "'none'") {
    return { error: `script-src-attr should be 'none', got ${attr ?? 'nothing'}` }
  }

  return { sources: script }
}

async function readViolations(page) {
  return page.evaluate(() => {
    const violations = window.__cspScriptViolations || []
    window.__cspScriptViolations = []
    return violations
  })
}

function formatViolation(violation) {
  return `${violation.directive || 'script-src'} blocked ${violation.blockedURI || 'inline'}${violation.sample ? ` (${violation.sample})` : ''}`
}

async function main() {
  await ensureBase()

  const browser = await chromium.launch({
    executablePath: findChrome(),
    headless: true,
    args: ['--disable-dev-shm-usage'],
  })

  const consoleCspErrors = []

  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    await context.addInitScript(() => {
      const records = []
      const record = (event) => {
        const directive = event.effectiveDirective || event.violatedDirective || ''
        if (!/^script-src(?:-|$)/i.test(directive)) return
        records.push({
          directive,
          blockedURI: event.blockedURI,
          sourceFile: event.sourceFile,
          lineNumber: event.lineNumber,
          sample: event.sample ? event.sample.slice(0, 120) : '',
          documentURI: event.documentURI,
        })
      }
      // The event is dispatched at the document; capture listeners also catch
      // it during parser-inserted scripts before the page finishes loading.
      document.addEventListener('securitypolicyviolation', record, true)
      window.addEventListener('securitypolicyviolation', record, true)
      window.__cspScriptViolations = records
    })

    const page = await context.newPage()
    page.on('console', (message) => {
      if (message.type() !== 'error') return
      const text = message.text()
      if (!/content security policy/i.test(text) || !/script/i.test(text)) return
      const location = message.location()
      try {
        if (location.url && new URL(location.url).origin !== BASE_ORIGIN) return
      } catch {
        // Keep messages with no parseable location; they belong to this page.
      }
      consoleCspErrors.push(`${page.url()}: ${text}`)
    })

    const routes = discoverRoutes()
    for (const route of routes) {
      const response = await page.goto(`${BASE_URL}${route.path}`, {
        waitUntil: 'domcontentloaded',
        timeout: 30_000,
      })
      if (!response) throw new Error(`${route.path}: no response`)
      if (response.status() !== route.status) {
        throw new Error(`${route.path}: HTTP ${response.status()}, expected ${route.status}`)
      }

      const policy = scriptPolicy(response)
      if (policy.error) throw new Error(`${route.path}: ${policy.error}`)

      // Give ClientRouter and the motion bundle a chance to execute.
      await page.waitForTimeout(400)
      const violations = await readViolations(page)
      if (violations.length) {
        throw new Error(`${route.path}: ${formatViolation(violations[0])}`)
      }

      const hashes = (policy.sources.match(/'sha256-/g) || []).length
      console.log(`✓ ${route.path} (${response.status()}, ${hashes} script hashes)`)
    }

    await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(300)
    for (const target of TRANSITIONS) {
      await page.locator(`.nav a[href="${target}"]`).click()
      await page.waitForURL(`**${target}`, { timeout: 10_000 })
      await page.waitForTimeout(400)
      const violations = await readViolations(page)
      if (violations.length) {
        throw new Error(`ClientRouter ${target}: ${formatViolation(violations[0])}`)
      }
      console.log(`✓ ClientRouter -> ${target}`)
    }

    if (consoleCspErrors.length) {
      throw new Error(`CSP script error in console: ${consoleCspErrors[0]}`)
    }

    await context.close()
  } finally {
    await browser.close()
    stopWorker()
  }

  console.log('\n✓ no script CSP violations across portfolio routes and transitions')
}

main().catch((error) => {
  stopWorker()
  console.error(`\n✗ ${error.message}`)
  process.exitCode = 1
})
