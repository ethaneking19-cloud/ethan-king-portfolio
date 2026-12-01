#!/usr/bin/env node
/**
 * Build the self-contained Lighthouse Ministry Hub demo.
 *
 * The deployed hub is a static SPA gated by Supabase. For the portfolio we need a
 * copy that opens without an account and cannot reach the real project, so this
 * script reads the local checkout, writes a patched copy under public/showcase/,
 * and never edits the source:
 *
 *   - empty Supabase config + no Supabase CDN
 *   - fictional sample roster seeded into localStorage on first load
 *   - auto sign-in as the demo staff account (Ethan / 2019)
 *   - visible "Demo — sample data" banner
 *
 * Re-run with:
 *   LIGHTHOUSE_SRC="C:/Users/.../New project" node scripts/build-lighthouse-demo.mjs
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SHOWCASE = path.join(ROOT, 'public', 'showcase')
const OUT = path.join(SHOWCASE, 'lighthouse-ministry-hub')
const TEMP = path.join(SHOWCASE, '.lighthouse-ministry-hub-build')
const BACKUP = path.join(SHOWCASE, '.lighthouse-ministry-hub-previous')
const SOURCE_PATH =
  process.env.LIGHTHOUSE_SRC ||
  path.join(os.homedir(), 'OneDrive', 'Documents', 'New project')
const SRC = path.resolve(
  // Git Bash passes /c/Users/...; make that a Windows path before resolving it.
  process.platform === 'win32' && /^\/[a-zA-Z]\//.test(SOURCE_PATH)
    ? `${SOURCE_PATH[1].toUpperCase()}:${SOURCE_PATH.slice(2)}`
    : SOURCE_PATH,
)
const STORAGE_KEY = 'ministryPointsStateV1'
const DEMO_STAFF = 'Ethan / 2019'

function read(file) {
  return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
}

function write(file, contents) {
  fs.writeFileSync(file, contents)
}

function requireFile(relative) {
  const file = path.join(SRC, relative)
  if (!fs.existsSync(file)) {
    throw new Error(
      `Lighthouse source file missing: ${file}\nSet LIGHTHOUSE_SRC to the app checkout.`,
    )
  }
  return file
}

function copyFile(relative, targetDir) {
  fs.copyFileSync(requireFile(relative), path.join(targetDir, relative))
}

function dirSize(dir) {
  let total = 0
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    total += entry.isDirectory() ? dirSize(full) : fs.statSync(full).size
  }
  return total
}

const mb = (bytes) => `${(bytes / 1024 / 1024).toFixed(2)} MB`

/**
 * The demo needs the app's local-password path on a deployed host, and it should
 * open on the dashboard rather than at the staff gate. Each anchor is asserted so
 * an upstream refactor fails the build instead of shipping a locked demo.
 */
function patchApp(source) {
  const edits = [
    {
      name: 'isLocalPasswordMode',
      from: `function isLocalPasswordMode() {
  return !isSupabaseMode() && isLocalAppHost();
}`,
      to: `function isLocalPasswordMode() {
  return Boolean(window.LIGHTHOUSE_DEMO_CONFIG?.enabled) || (!isSupabaseMode() && isLocalAppHost());
}`,
    },
    {
      name: 'staffMode',
      from: `let staffMode = isLocalPasswordMode() && sessionStorage.getItem(STAFF_MODE_KEY) === "true";`,
      to: `let staffMode =
  (isLocalPasswordMode() && sessionStorage.getItem(STAFF_MODE_KEY) === "true") ||
  Boolean(window.LIGHTHOUSE_DEMO_CONFIG?.enabled);`,
    },
    {
      name: 'currentStaffUser',
      from: `let currentStaffUser =
  isLocalPasswordMode() &&
  state.staffUsers.find((entry) => entry.id === sessionStorage.getItem(STAFF_USER_KEY)) ||
  null;`,
      to: `let currentStaffUser =
  (isLocalPasswordMode() &&
    (state.staffUsers.find((entry) => entry.id === sessionStorage.getItem(STAFF_USER_KEY)) ||
      (window.LIGHTHOUSE_DEMO_CONFIG?.enabled ? state.staffUsers[0] : null))) ||
  null;`,
    },
  ]

  let patched = source
  for (const edit of edits) {
    if (!patched.includes(edit.from)) {
      throw new Error(`app.js patch anchor missing: ${edit.name}`)
    }
    patched = patched.replace(edit.from, edit.to)
  }
  if (!patched.includes('LIGHTHOUSE_DEMO_CONFIG')) {
    throw new Error('app.js patch did not apply the demo mode')
  }
  const starterAt = patched.indexOf('ensureStarterStaffAccount();')
  const staffModeAt = patched.indexOf('let staffMode =')
  if (starterAt === -1 || staffModeAt === -1 || starterAt > staffModeAt) {
    throw new Error('app.js startup order changed: starter staff is not created before staffMode')
  }
  return patched
}

/**
 * Add the banner, demo scripts, noindex, and demo stylesheet. The Supabase CDN
 * script is removed so the demo has no third-party request and cannot sign in to
 * the production project even if a config file is accidentally restored.
 */
function patchIndex(source) {
  if (!source.includes('<body>')) throw new Error('index.html is missing <body>')

  let patched = source.replace(
    '<body>',
    `<body>
    <div class="demo-banner" role="note" title="Fictional sample data. Demo staff login: ${DEMO_STAFF}.">Demo — sample data</div>`,
  )

  const viewport = '<meta name="viewport" content="width=device-width, initial-scale=1" />'
  if (!patched.includes(viewport)) throw new Error('index.html is missing the viewport meta tag')
  patched = patched.replace(
    viewport,
    `${viewport}
    <meta name="robots" content="noindex, nofollow" />`,
  )

  const stylesheet = /<link rel="stylesheet" href="styles\.css[^"]*" \/>/
  if (!stylesheet.test(patched)) throw new Error('index.html is missing the styles.css link')
  patched = patched.replace(
    stylesheet,
    (tag) => `${tag}
    <link rel="stylesheet" href="demo.css" />`,
  )

  const supabaseCdn =
    /[ \t]*<script src="https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js[^"]*"><\/script>\n?/
  if (!supabaseCdn.test(patched)) throw new Error('index.html is missing the Supabase CDN script')
  patched = patched.replace(supabaseCdn, '')

  const appScript = /<script src="app\.js[^"]*"><\/script>/
  if (!appScript.test(patched)) throw new Error('index.html is missing the app.js script')
  patched = patched.replace(
    appScript,
    (tag) => `    <script src="demo-config.js"></script>
    <script src="demo-seed.js"></script>
    <script src="demo-bootstrap.js"></script>
${tag}`,
  )

  if (/cdn\.jsdelivr\.net/.test(patched)) throw new Error('Supabase CDN script was not removed')
  if (!patched.includes('Demo — sample data')) throw new Error('demo banner was not added')
  return patched
}

async function optimizeBanner(targetDir) {
  const source = requireFile('lighthouse-banner.png')
  const target = path.join(targetDir, 'lighthouse-banner.png')
  try {
    // sharp is available through Astro, but the demo build should not fail if a
    // future install drops it. A full-size banner is better than no demo.
    const { default: sharp } = await import('sharp')
    await sharp(source)
      .resize({ width: 1400, withoutEnlargement: true })
      .png({ compressionLevel: 9, palette: true, quality: 80 })
      .toFile(target)
  } catch (error) {
    console.warn(`  banner optimization skipped: ${error.message}`)
    fs.copyFileSync(source, target)
  }
}

function verifyOutput(outputDir) {
  const required = [
    'index.html',
    'app.js',
    'styles.css',
    'lighthouse-banner.png',
    'xlsx.full.min.js',
    'mammoth.browser.min.js',
    'supabase-config.js',
    'demo-config.js',
    'demo-seed.js',
    'demo-bootstrap.js',
    'demo.css',
  ]
  for (const file of required) {
    if (!fs.existsSync(path.join(outputDir, file))) throw new Error(`demo output missing ${file}`)
  }

  const app = read(path.join(outputDir, 'app.js'))
  if (!app.includes('LIGHTHOUSE_DEMO_CONFIG')) {
    throw new Error('demo output is missing the auto sign-in patch')
  }

  const index = read(path.join(outputDir, 'index.html'))
  if (!index.includes('Demo — sample data')) throw new Error('demo output is missing the banner')
  if (!index.includes('demo-config.js')) throw new Error('demo output is missing the demo config')
  if (!index.includes('demo-seed.js')) throw new Error('demo output is missing the seed script')
  if (!index.includes('demo-bootstrap.js')) throw new Error('demo output is missing the seed bootstrap')
  if (!index.includes('href="demo.css"')) throw new Error('demo output is missing the demo stylesheet')
  if (!index.includes('name="robots" content="noindex, nofollow"')) {
    throw new Error('demo output is missing noindex')
  }
  if (index.includes('cdn.jsdelivr.net')) throw new Error('demo output still loads the Supabase CDN')

  const demoConfig = read(path.join(outputDir, 'demo-config.js'))
  if (!demoConfig.includes('enabled: true')) throw new Error('demo config is not enabled')

  const supabaseConfig = read(path.join(outputDir, 'supabase-config.js'))
  if (!supabaseConfig.includes('window.LIGHTHOUSE_SUPABASE_CONFIG = {};')) {
    throw new Error('demo Supabase config is not empty')
  }

  const bootstrap = read(path.join(outputDir, 'demo-bootstrap.js'))
  if (!bootstrap.includes(STORAGE_KEY) || !bootstrap.includes('LIGHTHOUSE_DEMO_SEED')) {
    throw new Error('demo seed bootstrap is incomplete')
  }

  const seed = read(path.join(outputDir, 'demo-seed.js'))
  if (!seed.includes('window.LIGHTHOUSE_DEMO_SEED =') || !seed.includes('"people"')) {
    throw new Error('demo seed data is missing')
  }

  const bundleText = required
    .filter((file) => /\.(html|js|css)$/.test(file))
    .map((file) => read(path.join(outputDir, file)))
    .join('\n')
  for (const forbidden of ['cqloyhgpoftlzvkmksoy', 'sb_publishable_', 'supabase.co']) {
    if (bundleText.includes(forbidden)) {
      throw new Error(`demo output contains production Supabase material: ${forbidden}`)
    }
  }
}

function replaceOutput(sourceDir) {
  fs.rmSync(BACKUP, { recursive: true, force: true })
  if (fs.existsSync(OUT)) fs.renameSync(OUT, BACKUP)
  try {
    fs.renameSync(sourceDir, OUT)
  } catch (error) {
    if (fs.existsSync(BACKUP)) fs.renameSync(BACKUP, OUT)
    throw error
  }
  try {
    fs.rmSync(BACKUP, { recursive: true, force: true })
  } catch (error) {
    console.warn(`  previous demo kept at ${path.relative(ROOT, BACKUP)}: ${error.message}`)
  }
}

async function main() {
  if (!fs.existsSync(SRC)) {
    throw new Error(
      `Lighthouse source not found: ${SRC}\nSet LIGHTHOUSE_SRC to the app checkout.`,
    )
  }

  const sample = JSON.parse(read(requireFile('sample-data/sample-roster-backup.json')))
  if (!sample.state || !Array.isArray(sample.state.people) || sample.state.people.length === 0) {
    throw new Error('sample-roster-backup.json is not a Lighthouse backup payload')
  }
  if (!Array.isArray(sample.state.staffUsers)) sample.state.staffUsers = []
  if (sample.state.staffUsers.length) {
    throw new Error('sample backup contains staff accounts; remove them before building the demo')
  }

  // Build beside the live bundle and swap only after verification, so a missing
  // upstream file or a changed anchor cannot delete a working demo.
  fs.rmSync(TEMP, { recursive: true, force: true })
  fs.mkdirSync(TEMP, { recursive: true })

  try {
    write(path.join(TEMP, 'index.html'), patchIndex(read(requireFile('index.html'))))
    write(path.join(TEMP, 'app.js'), patchApp(read(requireFile('app.js'))))
    copyFile('styles.css', TEMP)
    copyFile('xlsx.full.min.js', TEMP)
    copyFile('mammoth.browser.min.js', TEMP)
    await optimizeBanner(TEMP)

    // The live config is intentionally not copied. An empty object makes the app
    // choose its local-password path, and no production URL or key reaches the demo.
    write(
      path.join(TEMP, 'supabase-config.js'),
      `// Demo build: no Supabase project. All data stays in this browser's localStorage.
window.LIGHTHOUSE_SUPABASE_CONFIG = {};
`,
    )

    write(
      path.join(TEMP, 'demo-config.js'),
      `// Injected by the portfolio's build-lighthouse-demo.mjs.
window.LIGHTHOUSE_DEMO_CONFIG = { enabled: true };
`,
    )

    const seed = JSON.stringify(sample.state).replace(/</g, '\\u003c')
    write(
      path.join(TEMP, 'demo-seed.js'),
      `// Fictional sample roster from sample-data/sample-roster-backup.json.
window.LIGHTHOUSE_DEMO_SEED = ${seed};
`,
    )

    write(
      path.join(TEMP, 'demo-bootstrap.js'),
      `(function () {
  var key = "${STORAGE_KEY}";
  try {
    if (!localStorage.getItem(key) && window.LIGHTHOUSE_DEMO_SEED) {
      localStorage.setItem(key, JSON.stringify(window.LIGHTHOUSE_DEMO_SEED));
    }
  } catch (error) {
    console.warn("Lighthouse demo sample data could not be stored.", error);
  }
})();
`,
    )

    write(
      path.join(TEMP, 'demo.css'),
      `/* Injected by the portfolio's build-lighthouse-demo.mjs. */
.demo-banner {
  position: relative;
  z-index: 90;
  padding: 9px 16px;
  background: #111827;
  color: #fff;
  text-align: center;
  font-family: inherit;
  font-size: 0.78rem;
  font-weight: 800;
  letter-spacing: 0.04em;
  line-height: 1.3;
}

.demo-banner::before {
  content: "";
  display: inline-block;
  width: 6px;
  height: 6px;
  margin-right: 8px;
  border-radius: 50%;
  background: #d8a44a;
  vertical-align: 1px;
}

@media print {
  .demo-banner {
    display: none;
  }
}
`,
    )

    verifyOutput(TEMP)
    replaceOutput(TEMP)
  } finally {
    fs.rmSync(TEMP, { recursive: true, force: true })
  }

  console.log(
    `✓ lighthouse-ministry-hub → ${path.relative(ROOT, OUT)} (${mb(dirSize(OUT))})`,
  )
  console.log('  fictional sample roster, local-only data, auto demo staff, banner')
  console.log('\nDone. Rebuild the site with: npm run build')
}

main().catch((error) => {
  console.error(`\n✗ ${error.message}`)
  process.exit(1)
})
