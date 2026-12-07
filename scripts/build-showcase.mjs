#!/usr/bin/env node
/**
 * Regenerate the bundled demos under public/showcase/.
 *
 * These folders are build output copied from the real projects, so they are never
 * edited by hand. Run one of:
 *
 *   node scripts/build-showcase.mjs cdec
 *   node scripts/build-showcase.mjs nmep
 *   node scripts/build-showcase.mjs gather
 *   node scripts/build-showcase.mjs optimize
 *   node scripts/build-showcase.mjs all
 *
 * See docs/showcase.md for the reasoning behind each step.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SHOWCASE = path.join(ROOT, 'public', 'showcase')
const WORK = path.join(os.tmpdir(), 'portfolio-showcase-build')

const CDEC_REPO = 'https://github.com/ethaneking19-cloud/cdec-website.git'
const NMEP_REPO = 'https://github.com/ethaneking19-cloud/no-more-everyday-problems.git'
const GATHER_SRC =
  process.env.GATHER_SRC ?? 'C:\\Users\\187ki\\OneDrive\\Documents\\Calvary College CLT App'

// Demo photos only ever render in an iframe card, so they do not need camera-sized
// originals. These two numbers keep public/showcase/ under 4 MB.
const IMAGE_WIDTH = 950
const IMAGE_QUALITY = 68

/* -------------------------------- helpers -------------------------------- */

const log = (...args) => console.log(...args)

function rmrf(target) {
  fs.rmSync(target, { recursive: true, force: true })
}

function run(command, args, options = {}) {
  execFileSync(command, args, { stdio: 'inherit', ...options })
}

/** Fresh clone of a public repo into the scratch dir. */
function clone(repo, name) {
  const dest = path.join(WORK, name)
  rmrf(dest)
  fs.mkdirSync(WORK, { recursive: true })
  log(`→ cloning ${repo}`)
  run('git', ['clone', '--depth', '1', '--quiet', repo, dest])
  return dest
}

/** Copy named files/dirs, preserving structure. Missing entries are a hard error. */
function copyEntries(from, to, entries) {
  for (const entry of entries) {
    const src = path.join(from, entry)
    if (!fs.existsSync(src)) throw new Error(`missing in source: ${entry}`)
    fs.cpSync(src, path.join(to, entry), { recursive: true })
  }
}

function htmlFiles(dir) {
  return fs.readdirSync(dir).filter((f) => f.endsWith('.html'))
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

/** Drop images no HTML/CSS/JS in the bundle mentions. */
function pruneUnusedImages(dir) {
  const imgDir = path.join(dir, 'images')
  if (!fs.existsSync(imgDir)) return 0

  const corpus = []
  ;(function walk(current) {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.name === 'images') continue
      const full = path.join(current, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (/\.(html|css|js|json|webmanifest)$/.test(entry.name)) corpus.push(fs.readFileSync(full, 'utf8'))
    }
  })(dir)

  // Case-insensitive: Windows would happily load a reference with the wrong casing, so
  // an exact-match test here deletes files the pages still point at.
  const text = corpus.join('\n').toLowerCase()
  let removed = 0
  for (const name of fs.readdirSync(imgDir)) {
    const encoded = encodeURIComponent(name).toLowerCase()
    if (text.includes(name.toLowerCase()) || text.includes(encoded)) continue
    rmrf(path.join(imgDir, name))
    removed++
  }
  return removed
}

/**
 * Resolve a page reference inside a bundle. Vite writes absolute `/showcase/<name>/…`
 * paths, which are already relative to the bundle root; everything else is page-relative.
 */
function resolveRef(bundle, page, ref) {
  if (ref.startsWith('/')) {
    const prefix = `/showcase/${bundle}/`
    return ref.startsWith(prefix) ? ref.slice(prefix.length) : ref.replace(/^\//, '')
  }
  return path.posix.normalize(path.posix.join(path.posix.dirname(page), ref.replace(/^\.\//, '')))
}

/**
 * Rename files whose reference differs only by case. Windows serves them either way; a
 * Linux host (Netlify, Cloudflare) 404s, so the demo would ship with broken images.
 */
function fixCaseMismatches(dir, bundle) {
  const files = []
  ;(function walk(current) {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name)
      if (entry.isDirectory()) walk(full)
      else files.push(path.relative(dir, full).replace(/\\/g, '/'))
    }
  })(dir)

  const byLower = new Map(files.map((f) => [f.toLowerCase(), f]))
  const renames = []

  for (const page of files.filter((f) => /\.(html|css)$/.test(f))) {
    const text = fs.readFileSync(path.join(dir, page), 'utf8')
    for (const match of text.matchAll(/(?:src|href)="([^"#?]+)(?:[?#][^"]*)?"/g)) {
      let ref = decodeURIComponent(match[1])
      if (/^(https?:|data:|mailto:|tel:|\/\/|#)/.test(ref)) continue
      if (!ref || ref.endsWith('/')) continue
      const resolved = resolveRef(bundle, page, ref)
      if (files.includes(resolved)) continue
      const actual = byLower.get(resolved.toLowerCase())
      if (actual && !renames.some((r) => r.actual === actual)) renames.push({ actual, wanted: resolved })
    }
  }

  for (const { actual, wanted } of renames) {
    fs.renameSync(path.join(dir, actual), path.join(dir, wanted))
    files.splice(files.indexOf(actual), 1, wanted)
    byLower.set(wanted.toLowerCase(), wanted)
  }
  return renames
}

/** Report every reference in a bundle that does not resolve with exact casing. */
function verifyBundle(name) {
  const root = path.join(SHOWCASE, name)
  if (!fs.existsSync(root)) return [`${name}: bundle missing`]

  const files = []
  ;(function walk(current) {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name)
      if (entry.isDirectory()) walk(full)
      else files.push(path.relative(root, full).replace(/\\/g, '/'))
    }
  })(root)

  const problems = []
  for (const page of files.filter((f) => /\.(html|css)$/.test(f))) {
    const text = fs.readFileSync(path.join(root, page), 'utf8')
    for (const match of text.matchAll(/(?:src|href)="([^"#?]+)(?:[?#][^"]*)?"/g)) {
      let ref = decodeURIComponent(match[1])
      if (/^(https?:|data:|mailto:|tel:|\/\/|#)/.test(ref)) continue
      if (!ref || ref.endsWith('/')) continue
      const resolved = resolveRef(name, page, ref)
      if (!files.includes(resolved)) problems.push(`${name}/${page} → ${resolved}`)
    }
  }
  return [...new Set(problems)]
}

/* --------------------------------- demos --------------------------------- */

/** CDEC is a plain static site: the repo is already the finished pages. */
function buildCdec() {
  const src = clone(CDEC_REPO, 'cdec')
  const out = path.join(SHOWCASE, 'cdec')
  rmrf(out)
  fs.mkdirSync(out, { recursive: true })

  copyEntries(src, out, htmlFiles(src))
  // css/js/img live in assets/; the QR check-in page has its own folder.
  const shared = ['assets', 'qr'].filter((dir) => fs.existsSync(path.join(src, dir)))
  copyEntries(src, out, shared)

  // Guard against copying pages without the stylesheet they link to.
  const css = path.join(out, 'assets', 'css', 'style.css')
  if (!fs.existsSync(css)) throw new Error('cdec: assets/css/style.css missing from the copy')

  log(`✓ cdec → ${path.relative(ROOT, out)} (${mb(dirSize(out))})`)
}

/** No More Everyday Problems is a static site with 60+ product photos. */
function buildNmep() {
  const src = clone(NMEP_REPO, 'nmep')
  const out = path.join(SHOWCASE, 'no-more-everyday-problems')
  rmrf(out)
  fs.mkdirSync(out, { recursive: true })

  const staticAssets = ['styles.css', 'app.js', 'affiliate.js', 'robots.txt', 'sitemap.xml', 'netlify.toml']
  copyEntries(src, out, [...htmlFiles(src), ...staticAssets.filter((f) => fs.existsSync(path.join(src, f)))])
  copyEntries(src, out, ['images'])

  const pruned = pruneUnusedImages(out)
  if (pruned) log(`  pruned ${pruned} unreferenced images`)

  const renames = fixCaseMismatches(out, 'no-more-everyday-problems')
  for (const { actual, wanted } of renames) log(`  case fix: ${actual} → ${wanted}`)

  log(`✓ nmep → ${path.relative(ROOT, out)} (${mb(dirSize(out))}) — run "optimize" next`)
}

/**
 * No More Everyday Problems V2 lives on its own domain, which sends
 * `frame-ancestors 'none'`, so the case study embeds this same-origin copy.
 * Every page sits flat at the site root, so dropping the leading slash from its
 * links is enough to keep navigation working inside the copy.
 */
function buildNmepV2() {
  const src = clone(NMEP_REPO, 'nmep-v2')
  const out = path.join(SHOWCASE, 'no-more-everyday-problems-v2')
  rmrf(out)
  fs.mkdirSync(out, { recursive: true })

  const staticAssets = ['styles.css', 'app.js', 'affiliate.js', 'fonts']
  copyEntries(src, out, [
    ...htmlFiles(src),
    ...staticAssets.filter((f) => fs.existsSync(path.join(src, f))),
  ])
  copyEntries(src, out, ['images'])

  const pruned = pruneUnusedImages(out)
  if (pruned) log(`  pruned ${pruned} unreferenced images`)

  // The live site uses extensionless root URLs (`/about`, `/?cat=car`). A static
  // copy needs explicit files, on both the Pages deploy and the Worker's assets.
  const pages = new Set(htmlFiles(out).map((file) => file.replace(/\.html$/, '')))
  let relinked = 0
  for (const file of htmlFiles(out)) {
    const target = path.join(out, file)
    const before = fs.readFileSync(target, 'utf8')
    const after = before.replace(/(href|src)="\/([^"']*)"/g, (match, attr, rest) => {
      if (/^[a-z]+:/i.test(rest) || rest.startsWith('/')) return match
      const [, base, tail] = rest.match(/^([^?#]*)(.*)$/)
      const target = base === '' ? 'index' : base
      if (!pages.has(target)) return match
      return `${attr}="${target}.html${tail}"`
    })
    if (after !== before) {
      fs.writeFileSync(target, after)
      relinked += 1
    }
  }
  log(`  relinked root URLs in ${relinked} pages`)

  log(`✓ nmep-v2 → ${path.relative(ROOT, out)} (${mb(dirSize(out))})`)
}

/**
 * Gather has no remote, and its demo needs a leader picker that the real app does not
 * have. The patch is applied to a backup-protected copy of one screen, built, and then
 * the original file is restored no matter how the build goes.
 */
function buildGather() {
  const app = path.resolve(GATHER_SRC)
  const screen = path.join(app, 'src', 'screens', 'SignInScreen.tsx')
  const viteEntry = path.join(app, 'node_modules', 'vite', 'bin', 'vite.js')
  for (const target of [screen, viteEntry]) {
    if (!fs.existsSync(target)) throw new Error(`Gather source not found: ${target}\nSet GATHER_SRC to the app checkout.`)
  }

  const original = fs.readFileSync(screen, 'utf8')
  const backup = path.join(WORK, 'SignInScreen.original.tsx')
  fs.mkdirSync(WORK, { recursive: true })
  fs.writeFileSync(backup, original)

  const buildDir = path.join(WORK, 'gather-dist')

  try {
    fs.writeFileSync(screen, patchSignInDemo(original))

    rmrf(buildDir)
    log('→ vite build (no Supabase keys, base=/showcase/gather/)')
    run(
      process.execPath,
      [viteEntry, 'build', '--base=/showcase/gather/', '--outDir', buildDir, '--emptyOutDir'],
      {
        cwd: app,
        env: { ...process.env, VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' },
      },
    )
  } finally {
    fs.writeFileSync(screen, original)
    const restored = fs.readFileSync(screen, 'utf8') === original
    log(`← SignInScreen.tsx restored: ${restored ? 'yes' : 'NO — check the file!'}`)
    if (!restored) log(`  backup kept at ${backup}`)
  }

  const out = path.join(SHOWCASE, 'gather')
  rmrf(out)
  fs.mkdirSync(out, { recursive: true })
  for (const entry of fs.readdirSync(buildDir)) {
    fs.cpSync(path.join(buildDir, entry), path.join(out, entry), { recursive: true })
  }

  log(`✓ gather → ${path.relative(ROOT, out)} (${mb(dirSize(out))})`)
}

/**
 * Swap the "isn't connected" screen for a list of the seeded leaders. Each anchor must
 * exist, so an upstream refactor fails here instead of shipping a blank demo.
 */
function patchSignInDemo(source) {
  const anchors = {
    icons: "import { Icon } from '../components/Icons'",
    configured: 'const cloud = isCloudConfigured()',
    offlineLead: "This app isn’t connected to its database yet — add your Supabase keys and reload.",
    offlineFoot: 'Nothing is sent anywhere until the connection is set up.',
  }
  for (const [name, anchor] of Object.entries(anchors)) {
    if (!source.includes(anchor)) throw new Error(`Gather patch anchor missing: ${name} (${anchor})`)
  }

  const picker = `            <p className="signin-lead">
              Demo mode — everything runs in your browser with fictional sample data. Pick one of the sample leaders
              to look around.
            </p>
            <div style={{ display: 'grid', gap: 10, marginTop: 18 }}>
              {db.users.map((leader) => (
                <button
                  key={leader.id}
                  type="button"
                  onClick={() => signInAs(leader.id)}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                    gap: 16,
                    width: '100%',
                    padding: '13px 15px',
                    borderRadius: 12,
                    border: '1px solid rgba(20, 20, 20, 0.14)',
                    background: 'transparent',
                    font: 'inherit',
                    color: 'inherit',
                    textAlign: 'left',
                    cursor: 'pointer',
                  }}
                >
                  <span>
                    {leader.firstName} {leader.lastName}
                  </span>
                  <span style={{ fontSize: 12, opacity: 0.6 }}>{roleLabel(leader.role)}</span>
                </button>
              ))}
            </div>
            <p className="signin-foot">
              <Icon name="shield" size={13} /> Nothing is sent anywhere — this build has no database connected.
            </p>`

  // Replace both "isn't connected" paragraphs with the picker, leaving the <>…</> wrapper.
  const blockStart = source.indexOf(`            <p className="signin-lead">${anchors.offlineLead}</p>`)
  const blockEnd = source.indexOf(`            </p>`, source.indexOf(anchors.offlineFoot))
  if (blockStart === -1 || blockEnd === -1) throw new Error('Gather patch could not locate the offline block')
  let patched = source.slice(0, blockStart) + picker + source.slice(blockEnd + '            </p>'.length)

  patched = patched.replace(
    anchors.icons,
    `${anchors.icons}\nimport { roleLabel, useSignIn, useStore } from '../state/store'`,
  )
  patched = patched.replace(
    anchors.configured,
    `${anchors.configured}\n  const { db } = useStore()\n  const signInAs = useSignIn()`,
  )
  return patched
}

/* -------------------------------- images --------------------------------- */

/**
 * Recompress bundled photos in place: 950 px long edge, quality 68, mozjpeg.
 * Filenames stay identical so the pages keep working.
 */
async function optimizeImages(
  targets = ['no-more-everyday-problems', 'no-more-everyday-problems-v2', 'gather', 'cdec'],
) {
  for (const name of targets) {
    const dir = path.join(SHOWCASE, name)
    if (!fs.existsSync(dir)) continue

    const before = dirSize(dir)
    let converted = 0

    const files = []
    ;(function walk(current) {
      for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
        const full = path.join(current, entry.name)
        if (entry.isDirectory()) walk(full)
        else if (/\.(jpe?g|png)$/i.test(entry.name)) files.push(full)
      }
    })(dir)

    for (const file of files) {
      const original = fs.statSync(file).size
      const isPng = file.toLowerCase().endsWith('.png')
      // Read into a buffer first: libvips holds the source open, and Windows refuses to
      // rewrite a path that is still mapped.
      const pipeline = sharp(fs.readFileSync(file)).rotate()
      const meta = await pipeline.metadata()
      const longEdge = Math.max(meta.width ?? 0, meta.height ?? 0)
      if (longEdge > IMAGE_WIDTH) {
        pipeline.resize({ width: IMAGE_WIDTH, height: IMAGE_WIDTH, fit: 'inside', withoutEnlargement: true })
      }

      const buffer = isPng
        ? await pipeline.png({ compressionLevel: 9, palette: true, quality: 80 }).toBuffer()
        : await pipeline.jpeg({ quality: IMAGE_QUALITY, mozjpeg: true, progressive: true }).toBuffer()

      if (buffer.length >= original) continue
      const temp = `${file}.tmp`
      fs.writeFileSync(temp, buffer)
      fs.renameSync(temp, file)
      converted++
    }

    const after = dirSize(dir)
    log(`✓ ${name}: ${mb(before)} → ${mb(after)} (${converted} images recompressed)`)
  }
}

/* ---------------------------------- main ---------------------------------- */

const command = process.argv[2] ?? 'all'

function verify() {
  const problems = ['cdec', 'no-more-everyday-problems', 'gather', 'lighthouse-ministry-hub'].flatMap(
    verifyBundle,
  )
  if (problems.length) {
    console.error(`✗ ${problems.length} unresolved reference(s):`)
    for (const problem of problems) console.error(`  ${problem}`)
    return false
  }
  log('✓ every bundled reference resolves with exact casing')
  return true
}

const tasks = {
  cdec: buildCdec,
  nmep: buildNmep,
  nmepv2: buildNmepV2,
  gather: buildGather,
  optimize: () => optimizeImages(),
  verify,
}

if (!tasks[command] && command !== 'all') {
  console.error(`Unknown target "${command}". Use: ${[...Object.keys(tasks), 'all'].join(', ')}`)
  process.exit(1)
}

try {
  if (command === 'all') {
    buildCdec()
    buildNmep()
    buildNmepV2()
    buildGather()
    await optimizeImages()
    if (!verify()) process.exitCode = 1
  } else {
    const result = await tasks[command]()
    if (result === false) process.exitCode = 1
  }
  log('\nDone. Rebuild the site with: npm run build')
} catch (error) {
  console.error(`\n✗ ${error.message}`)
  process.exit(1)
}
