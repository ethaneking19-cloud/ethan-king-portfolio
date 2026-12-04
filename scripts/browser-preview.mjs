/**
 * Shared browser and preview lifecycle for the CSP and demo smoke runners.
 *
 * Both checks need the same things before they can look at a page: a local
 * server (or an explicitly selected deployment), the installed Chrome/Edge,
 * and guaranteed teardown of both. Keeping that here means the runners only
 * own what they actually verify.
 */
import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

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

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export function findChrome() {
  const found = CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate))
  if (!found) {
    throw new Error('Chrome or Edge was not found; set CHROME_PATH to its executable.')
  }
  return found
}

function stopProcess(child) {
  if (!child || child.exitCode !== null) return
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' })
  } else {
    child.kill('SIGTERM')
  }
}

async function isServerUp(baseUrl, readyPath) {
  try {
    const response = await fetch(`${baseUrl}${readyPath}`, {
      signal: AbortSignal.timeout(2500),
    })
    return response.ok
  } catch {
    return false
  }
}

async function ensureServer({
  envName,
  defaultBaseUrl,
  readyPath = '/work/',
  serverLabel,
  requiredFile,
  timeoutMs,
  startServer,
}) {
  const selectedBase = process.env[envName]
  const baseUrl = (selectedBase || defaultBaseUrl).replace(/\/+$/, '')
  const explicitBase = Boolean(selectedBase)
  const { hostname } = new URL(baseUrl)

  if (await isServerUp(baseUrl, readyPath)) {
    // A stale process on the default port would hide a regression. Only a
    // target the caller explicitly selected is safe to reuse.
    if (!explicitBase) {
      throw new Error(
        `a server is already running at ${baseUrl}; stop it or set ${envName} to use that exact server`,
      )
    }
    return { baseUrl, stop: () => {} }
  }

  if (hostname !== '127.0.0.1' && hostname !== 'localhost') {
    throw new Error(`${envName} is not reachable: ${baseUrl}`)
  }
  if (!fs.existsSync(path.join(ROOT, requiredFile))) {
    const directory = path.dirname(requiredFile).replace(/\\/g, '/')
    throw new Error(`${directory}/ is missing; run npm run build first`)
  }

  const { command, args } = startServer(baseUrl)
  let serverLog = ''
  let spawnError = null

  const child = spawn(command, args, {
    cwd: ROOT,
    env: process.env,
    shell: false,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  const capture = (chunk) => {
    serverLog = `${serverLog}${chunk}`.slice(-6000)
  }
  child.stdout.on('data', capture)
  child.stderr.on('data', capture)
  child.on('error', (error) => {
    spawnError = error
    capture(`${error.message}\n`)
  })

  const deadline = Date.now() + timeoutMs
  try {
    while (Date.now() < deadline) {
      if (spawnError) {
        throw new Error(`${serverLabel} failed to start: ${spawnError.message}\n${serverLog}`)
      }
      if (child.exitCode !== null) {
        throw new Error(`${serverLabel} exited (${child.exitCode}).\n${serverLog}`)
      }
      if (await isServerUp(baseUrl, readyPath)) {
        return { baseUrl, stop: () => stopProcess(child) }
      }
      await delay(250)
    }
    throw new Error(`${serverLabel} did not become ready at ${baseUrl}.\n${serverLog}`)
  } catch (error) {
    stopProcess(child)
    throw error
  }
}

/**
 * Start or reuse the check's server, launch the local browser, and return one
 * session whose close() tears both down.
 */
export async function openBrowserSession(options) {
  const server = await ensureServer(options)

  let browser
  try {
    browser = await chromium.launch({
      executablePath: findChrome(),
      headless: true,
      args: ['--disable-dev-shm-usage'],
    })
  } catch (error) {
    server.stop()
    throw error
  }

  return {
    baseUrl: server.baseUrl,
    origin: new URL(server.baseUrl).origin,
    browser,
    async close() {
      try {
        await browser.close()
      } finally {
        server.stop()
      }
    },
  }
}
