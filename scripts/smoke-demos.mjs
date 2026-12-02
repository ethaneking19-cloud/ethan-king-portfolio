#!/usr/bin/env node
/**
 * Smoke-test the seven case-study iframes.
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
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { openBrowserSession } from './browser-preview.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const CONTENT_DIR = path.join(ROOT, 'src', 'content', 'projects')

const MARKERS = {
  'cdec-website': 'CDEC',
  'gather-attendance': 'Marcus Bell',
  'judson-rec': 'Roll Call',
  'lighthouse-ministry-hub': 'SIGNED IN',
  'no-more-everyday-problems': 'No More Everyday Problems',
  'no-more-everyday-problems-v2': 'Everyday problems, solved with one good purchase.',
  'realtor-site-builder': 'AgentSites',
}

const PHONE_VIEWPORT = { width: 390, height: 844 }
const PHONE_TOLERANCE = 1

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

  if (projects.length !== 7) {
    throw new Error(`expected 7 case-study demos, found ${projects.length}`)
  }
  return projects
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

function demoUrlFilter(project, baseUrl, baseOrigin) {
  const expected = new URL(project.embed, baseUrl)
  const demoPath = expected.pathname.replace(/index\.html$/, '')

  return (raw) => {
    try {
      const url = new URL(raw)
      if (url.origin !== expected.origin) return false
      if (/\/favicon(?:\.ico)?$/i.test(url.pathname)) return false
      return expected.origin !== baseOrigin || url.pathname.startsWith(demoPath)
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

async function checkDemo(browser, project, baseUrl, baseOrigin) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
  const page = await context.newPage()
  const expected = new URL(project.embed, baseUrl)
  const demoPath = expected.pathname.replace(/index\.html$/, '')
  const isDemoUrl = demoUrlFilter(project, baseUrl, baseOrigin)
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
    await page.goto(`${baseUrl}/work/${project.slug}/`, {
      waitUntil: 'domcontentloaded',
      timeout: 30_000,
    })

    const iframe = page.locator('.demo-frame iframe')
    await iframe.waitFor({ state: 'attached', timeout: 10_000 })
    const src = await iframe.getAttribute('src')
    if (!src) throw new Error('the case study has no iframe src')

    const actualSrc = new URL(src, baseUrl)
    if (actualSrc.origin !== expected.origin) {
      throw new Error(`iframe src is ${actualSrc.href}, expected ${expected.href}`)
    }
    if (expected.origin === baseOrigin && !actualSrc.pathname.startsWith(demoPath)) {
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
    if (expected.origin === baseOrigin && !frameUrl.pathname.startsWith(demoPath)) {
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
  const session = await openBrowserSession({
    envName: 'SMOKE_BASE_URL',
    defaultBaseUrl: 'http://127.0.0.1:4321',
    serverLabel: 'astro preview',
    requiredFile: 'dist/work/index.html',
    timeoutMs: 30_000,
    startServer: (baseUrl) => {
      const base = new URL(baseUrl)
      const astro = path.join(ROOT, 'node_modules', 'astro', 'bin', 'astro.mjs')
      return {
        command: process.execPath,
        args: [astro, 'preview', '--host', base.hostname, '--port', base.port || '4321'],
      }
    },
  })
  const { browser, baseUrl, origin } = session

  const failures = []
  try {
    for (const project of projects) {
      const started = Date.now()
      try {
        const { phoneViewport } = await checkDemo(browser, project, baseUrl, origin)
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
    await session.close()
  }

  if (failures.length) {
    throw new Error(`${failures.length} of ${projects.length} demos failed`)
  }
  console.log(`\n✓ all ${projects.length} case-study iframes loaded`)
}

main().catch((error) => {
  console.error(`\n✗ ${error.message}`)
  process.exitCode = 1
})
