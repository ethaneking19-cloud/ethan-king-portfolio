#!/usr/bin/env node
/**
 * Smoke-test the six case-study iframes.
 *
 * `npm run smoke` builds the site, starts `astro preview` on 4321 when needed,
 * and drives the installed Chrome/Edge through playwright-core. Playwright-core
 * does not download a browser; set CHROME_PATH if Chrome is not in a standard
 * location.
 *
 * For each project it checks that:
 *   - the case study has an iframe pointing at its configured demo
 *   - the iframe actually renders a known app marker
 *   - no uncaught page error, failed demo request, or 4xx/5xx demo asset occurs
 *
 * Use SMOKE_BASE_URL to test an already-running server instead of starting one.
 */
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const CONTENT_DIR = path.join(ROOT, 'src', 'content', 'projects')
const BASE_URL = (process.env.SMOKE_BASE_URL || 'http://127.0.0.1:4321').replace(/\/+$/, '')
const BASE_ORIGIN = new URL(BASE_URL).origin
const EXPLICIT_BASE = Boolean(process.env.SMOKE_BASE_URL)

const MARKERS = {
  'cdec-website': 'CDEC',
  'gather-attendance': 'Marcus Bell',
  'judson-rec': 'Roll Call',
  'lighthouse-ministry-hub': 'SIGNED IN',
  'no-more-everyday-problems': 'No More Everyday Problems',
  'realtor-site-builder': 'AgentSites',
}

const PHONE_VIEWPORT = { width: 390, height: 844 }
const PHONE_TOLERANCE = 1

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

let preview = null
let previewLog = ''

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function readProjects() {
  const projects = []

  for (const file of fs.readdirSync(CONTENT_DIR).filter((name) => name.endsWith('.md')).sort()) {
    const source = fs.readFileSync(path.join(CONTENT_DIR, file), 'utf8')
    const frontmatter = source.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1]
    if (!frontmatter) throw new Error(`${file}: missing frontmatter`)

    const demoBlock = frontmatter.match(/^demo:\r?\n((?:[ \t]+.*\r?\n?)*)/m)?.[1]
    if (!demoBlock) continue

    const embed = demoBlock.match(/^[ \t]+embed:\s*['"]?([^'"\r\n]+)['"]?/m)?.[1]?.trim()
    if (!embed) throw new Error(`${file}: demo block has no embed`)

    const device =
      demoBlock.match(/^[ \t]+device:\s*['"]?(mobile|desktop)['"]?/m)?.[1] ?? 'desktop'

    const title =
      frontmatter.match(/^title:\s*['"]?([^'"\r\n]+)['"]?/m)?.[1]?.trim() ?? file
    const slug = path.basename(file, '.md')
    const marker = MARKERS[slug]
    if (!marker) throw new Error(`${file}: add a smoke marker for ${slug}`)

    projects.push({ slug, title, embed, marker, device })
  }

  if (projects.length !== 6) {
    throw new Error(`expected 6 case-study demos, found ${projects.length}`)
  }
  return projects
}

async function isBaseUp() {
  try {
    const response = await fetch(`${BASE_URL}/work/`, { signal: AbortSignal.timeout(2500) })
    return response.ok
  } catch {
    return false
  }
}

function stopPreview() {
  if (!preview || preview.exitCode !== null) return
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(preview.pid), '/T', '/F'], { stdio: 'ignore' })
  } else {
    preview.kill('SIGTERM')
  }
}

async function ensureBase() {
  if (await isBaseUp()) {
    // A stale preview on 4321 must not make the suite pass against the wrong
    // build. Only an explicitly selected server is reused.
    if (!EXPLICIT_BASE) {
      throw new Error(
        `a server is already running at ${BASE_URL}; stop it or set SMOKE_BASE_URL to use that exact server`,
      )
    }
    return
  }

  const distWork = path.join(ROOT, 'dist', 'work', 'index.html')
  if (!fs.existsSync(distWork)) {
    throw new Error('dist/work/ is missing; run npm run build first')
  }

  const base = new URL(BASE_URL)
  const astro = path.join(ROOT, 'node_modules', 'astro', 'bin', 'astro.mjs')
  preview = spawn(
    process.execPath,
    [astro, 'preview', '--host', base.hostname, '--port', base.port || '4321'],
    { cwd: ROOT, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] },
  )
  preview.stdout.on('data', (chunk) => {
    previewLog = `${previewLog}${chunk}`.slice(-6000)
  })
  preview.stderr.on('data', (chunk) => {
    previewLog = `${previewLog}${chunk}`.slice(-6000)
  })

  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    if (preview.exitCode !== null) {
      throw new Error(`astro preview exited (${preview.exitCode}).\n${previewLog}`)
    }
    if (await isBaseUp()) return
    await delay(250)
  }
  throw new Error(`astro preview did not become ready at ${BASE_URL}.\n${previewLog}`)
}

function findChrome() {
  const found = CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate))
  if (!found) {
    throw new Error('Chrome or Edge was not found; set CHROME_PATH to its executable.')
  }
  return found
}

function isExpectedLocalConsoleError(error) {
  try {
    const url = new URL(error.url)
    return (
      (url.hostname === '127.0.0.1' || url.hostname === 'localhost') &&
      url.pathname === '/api/content' &&
      /404|not found/i.test(error.text)
    )
  } catch {
    return false
  }
}

function demoUrlFilter(project) {
  const expected = new URL(project.embed, BASE_URL)
  const demoPath = expected.pathname.replace(/index\.html$/, '')

  return (raw) => {
    try {
      const url = new URL(raw)
      if (url.origin !== expected.origin) return false
      if (/\/favicon(?:\.ico)?$/i.test(url.pathname)) return false
      return expected.origin !== BASE_ORIGIN || url.pathname.startsWith(demoPath)
    } catch {
      return false
    }
  }
}

async function checkPhoneViewport(page, iframe, frame) {
  if ((await page.locator('.demo-phone-stage').count()) !== 1) {
    throw new Error('mobile demo is missing the phone stage')
  }
  if ((await page.locator('[data-phone]').count()) !== 1) {
    throw new Error('mobile demo is missing the phone shell')
  }
  if ((await page.locator('.demo-phone-stage .demo-bar').count()) !== 0) {
    throw new Error('mobile demo still has desktop browser chrome')
  }

  const desktop = await frame.evaluate(() => ({ width: innerWidth, height: innerHeight }))
  const desktopBox = await iframe.boundingBox()
  if (
    Math.abs(desktop.width - PHONE_VIEWPORT.width) > PHONE_TOLERANCE ||
    Math.abs(desktop.height - PHONE_VIEWPORT.height) > PHONE_TOLERANCE
  ) {
    throw new Error(
      `phone viewport is ${desktop.width}x${desktop.height}, expected ${PHONE_VIEWPORT.width}x${PHONE_VIEWPORT.height}`,
    )
  }
  if (
    !desktopBox ||
    Math.round(desktopBox.width) !== PHONE_VIEWPORT.width ||
    Math.round(desktopBox.height) !== PHONE_VIEWPORT.height
  ) {
    throw new Error(
      `phone iframe is ${desktopBox ? `${Math.round(desktopBox.width)}x${Math.round(desktopBox.height)}` : 'missing'}, expected ${PHONE_VIEWPORT.width}x${PHONE_VIEWPORT.height}`,
    )
  }

  // At a narrow page width the shell must scale, not shrink the app's viewport.
  await page.setViewportSize({ width: PHONE_VIEWPORT.width, height: PHONE_VIEWPORT.height })
  await page.waitForTimeout(350)
  const narrow = await frame.evaluate(() => ({
    width: innerWidth,
    height: innerHeight,
    overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
  }))
  if (
    Math.abs(narrow.width - PHONE_VIEWPORT.width) > PHONE_TOLERANCE ||
    Math.abs(narrow.height - PHONE_VIEWPORT.height) > PHONE_TOLERANCE
  ) {
    throw new Error(
      `phone viewport collapsed to ${narrow.width}x${narrow.height} at a ${PHONE_VIEWPORT.width}px page, expected ${PHONE_VIEWPORT.width}x${PHONE_VIEWPORT.height}`,
    )
  }
  if (narrow.overflow) {
    throw new Error('phone demo overflows horizontally at a narrow page width')
  }
  if (
    await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    )
  ) {
    throw new Error('case study overflows horizontally at a narrow page width')
  }

  return PHONE_VIEWPORT
}

async function checkDemo(browser, project) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await context.newPage()
  const expected = new URL(project.embed, BASE_URL)
  const demoPath = expected.pathname.replace(/index\.html$/, '')
  const isDemoUrl = demoUrlFilter(project)
  const pageErrors = []
  const consoleErrors = []
  const failedRequests = []
  const badResponses = []

  page.on('pageerror', (error) => pageErrors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push({ url: message.location().url || 'inline', text: message.text() })
    }
  })
  page.on('requestfailed', (request) => {
    if (!isDemoUrl(request.url())) return
    const errorText = request.failure()?.errorText || 'request failed'
    if (errorText === 'net::ERR_ABORTED') return
    failedRequests.push(`${request.url()} — ${errorText}`)
  })
  page.on('response', (response) => {
    if (!isDemoUrl(response.url()) || response.status() < 400) return
    badResponses.push(`${response.status()} ${response.url()}`)
  })

  try {
    await page.goto(`${BASE_URL}/work/${project.slug}/`, {
      waitUntil: 'domcontentloaded',
      timeout: 30_000,
    })

    const iframe = page.locator('.demo-frame iframe')
    await iframe.waitFor({ state: 'attached', timeout: 10_000 })
    const src = await iframe.getAttribute('src')
    if (!src) throw new Error('the case study has no iframe src')

    const actualSrc = new URL(src, BASE_URL)
    if (actualSrc.origin !== expected.origin) {
      throw new Error(`iframe src is ${actualSrc.href}, expected ${expected.href}`)
    }
    if (expected.origin === BASE_ORIGIN && !actualSrc.pathname.startsWith(demoPath)) {
      throw new Error(`iframe src path is ${actualSrc.pathname}, expected ${demoPath}`)
    }

    // The iframes are lazy-loaded; put this one in view so it actually starts.
    await iframe.scrollIntoViewIfNeeded()

    const demo = page.frameLocator('.demo-frame iframe')
    await demo
      .locator('body')
      .filter({ hasText: project.marker })
      .waitFor({ timeout: 30_000 })

    const handle = await iframe.elementHandle()
    const frame = handle ? await handle.contentFrame() : null
    if (!frame) throw new Error('the iframe has no document')

    let frameUrl
    try {
      frameUrl = new URL(frame.url())
    } catch {
      throw new Error(`iframe did not navigate (${frame.url()})`)
    }
    if (frameUrl.origin !== expected.origin) {
      throw new Error(`iframe landed on ${frameUrl.href}, expected ${expected.origin}`)
    }
    if (expected.origin === BASE_ORIGIN && !frameUrl.pathname.startsWith(demoPath)) {
      throw new Error(`iframe landed on ${frameUrl.pathname}, expected ${demoPath}`)
    }

    const bodyText = await demo.locator('body').innerText()
    if (!bodyText.toLowerCase().includes(project.marker.toLowerCase())) {
      throw new Error(`demo did not render the "${project.marker}" marker`)
    }

    if (pageErrors.length) throw new Error(`page error: ${pageErrors[0]}`)
    if (failedRequests.length) throw new Error(`failed demo request: ${failedRequests[0]}`)
    if (badResponses.length) throw new Error(`demo asset returned ${badResponses[0]}`)

    const unexpectedConsoleErrors = consoleErrors.filter(
      (error) => !isExpectedLocalConsoleError(error),
    )
    if (unexpectedConsoleErrors.length) {
      throw new Error(`console error: ${unexpectedConsoleErrors[0].text}`)
    }

    const phoneViewport =
      project.device === 'mobile' ? await checkPhoneViewport(page, iframe, frame) : null

    return { phoneViewport }
  } finally {
    await context.close()
  }
}

async function main() {
  const projects = readProjects()
  await ensureBase()

  const browser = await chromium.launch({
    executablePath: findChrome(),
    headless: true,
    args: ['--disable-dev-shm-usage'],
  })

  const failures = []
  try {
    for (const project of projects) {
      const started = Date.now()
      try {
        const { phoneViewport } = await checkDemo(browser, project)
        const phone = phoneViewport
          ? ` [phone ${phoneViewport.width}×${phoneViewport.height}, desktop + narrow]`
          : ''
        console.log(`✓ ${project.slug} (${Date.now() - started} ms)${phone}`)
      } catch (error) {
        failures.push(`${project.slug}: ${error.message}`)
        console.error(`✗ ${project.slug}: ${error.message}`)
      }
    }
  } finally {
    await browser.close()
    stopPreview()
  }

  if (failures.length) {
    throw new Error(`${failures.length} of ${projects.length} demos failed`)
  }
  console.log(`\n✓ all ${projects.length} case-study iframes loaded`)
}

main().catch((error) => {
  stopPreview()
  console.error(`\n✗ ${error.message}`)
  process.exitCode = 1
})
