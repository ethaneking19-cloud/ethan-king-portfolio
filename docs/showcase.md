# The /showcase demos

`public/showcase/` holds **build output**, not source. Seven case studies open with a
working demo inside an iframe (`src/components/DemoFrame.astro`). CDEC, Gather and
Lighthouse Ministry Hub use the static builds checked in here; No More Everyday Problems V1
frames its archive Worker and V2 frames the live site on `nomoreeverydayproblems.com`, so
the original and the rebuild can be compared without overwriting either. The old V1 bundle remains in
`public/showcase/no-more-everyday-problems/` as an offline copy. Judson Rec is
server-rendered and writes to D1, so it embeds a separate demo Worker; Realtor Site Builder
frames its live deployment.

Judson Rec and Gather are presented at a fixed 390 × 844 app viewport in a device shell
(`demo.device: 'mobile'`) so their mobile layouts are what visitors see. On narrow pages
the shell scales down rather than narrowing the app viewport. The other demos use the
desktop browser frame.

Because it is build output, never edit a file under `public/showcase/` by hand. Change the
source project, then regenerate with `node scripts/build-showcase.mjs <name>`.

| Demo | Path | Source | How it is made |
| --- | --- | --- | --- |
| CDEC | `cdec/` | [github.com/ethaneking19-cloud/cdec-website](https://github.com/ethaneking19-cloud/cdec-website) | Static site: clone, copy the pages. |
| No More Everyday Problems — V1 (offline copy) | `no-more-everyday-problems/` | [github.com/ethaneking19-cloud/no-more-everyday-problems](https://github.com/ethaneking19-cloud/no-more-everyday-problems) | Static site: clone, copy, prune unused images, recompress. The case studies embed the archive Workers, not this copy. |
| No More Everyday Problems — V1 archive | — (external) | [github.com/ethaneking19-cloud/no-more-everyday-problems](https://github.com/ethaneking19-cloud/no-more-everyday-problems) | Archived static build on `no-more-everyday-problems-v1.ethanking.workers.dev`, noindex. |
| No More Everyday Problems — V2 (live) | — (external) | [github.com/ethaneking19-cloud/no-more-everyday-problems](https://github.com/ethaneking19-cloud/no-more-everyday-problems) | Production on `nomoreeverydayproblems.com`, with Amazon affiliate links. The `no-more-everyday-problems-v2` archive Worker is retained for reference but no longer framed. |
| Gather | `gather/` | local `Calvary College CLT App` repo | Vite build with no Supabase keys, plus a temporary sign-in patch. |
| Lighthouse Ministry Hub | `lighthouse-ministry-hub/` | local `New project` checkout | Static copy with Supabase disabled, fictional sample roster, auto demo staff, banner. |
| Judson Rec | — (external) | local `Judson Rec App` checkout | Next.js/OpenNext build with `DEMO_DATA=on`, a separate D1, and a CSP frame allowlist. |

Realtor Site Builder frames its live deployment, as No More Everyday Problems — V2 now
does; V1 frames its archive Worker; Judson Rec is also external, from a dedicated demo
Worker. See below.

## Running it

```bash
node scripts/build-showcase.mjs cdec      # one demo
node scripts/build-showcase.mjs gather
node scripts/build-showcase.mjs nmep
node scripts/build-lighthouse-demo.mjs   # hub demo (local checkout)
node scripts/build-showcase.mjs optimize  # just recompress bundled images
node scripts/build-showcase.mjs verify    # every reference resolves, exact casing
node scripts/build-showcase.mjs all       # cloned demos, then images, then verify
```

The `nmep` target still builds the checked-in V1 copy for offline review; the portfolio
frames the V1 archive Worker and the live V2 domain.

Requires `git` on PATH and network access for the two clones. `sharp` comes with Astro's
image pipeline. The Lighthouse builder uses it when available and falls back to copying
the original banner if it is not.

The Gather build needs its local checkout. It looks at `GATHER_SRC`, falling back to
`C:\Users\187ki\OneDrive\Documents\Calvary College CLT App`:

```bash
GATHER_SRC="/c/Users/187ki/OneDrive/Documents/Calvary College CLT App" \
  node scripts/build-showcase.mjs gather
```

## The Gather patch, in detail

Gather is a local-first React app, but with no Supabase keys it shows "This app isn't
connected to its database yet — add your Supabase keys and reload." That is honest for a
real deployment and useless as a demo. The app's own auth is a reducer action
(`useSignIn()` dispatches `sign-in` with a leader id), so the demo does not need Supabase
at all — it needs a way to pick who you are.

`scripts/build-showcase.mjs gather` therefore:

1. **Backs up** `src/screens/SignInScreen.tsx` to the OS temp dir.
2. **Rewrites it in place**: imports `useSignIn`, `useStore` and `roleLabel`, and replaces
   the two "isn't connected" paragraphs with a list of the five seeded leaders
   (Marcus Bell, Priya Raman, Jordan Okafor, Sophie Chen, Tyler Nguyen) that call
   `signInAs(leader.id)` on click. Three anchored edits; each one asserts its anchor
   exists, so a refactor upstream fails loudly instead of producing a silently broken demo.
3. **Builds** with the Supabase vars forced **empty**, `--base=/showcase/gather/` and
   `--outDir` pointed at a temp folder outside the app, so the app's own `dist/` is never
   touched:

   ```bash
   VITE_SUPABASE_URL= VITE_SUPABASE_ANON_KEY= \
     vite build --base=/showcase/gather/ --outDir <tmp> --emptyOutDir
   ```

   With both keys empty the Supabase client never initialises, so no project URL or anon
   key can end up in the bundle. The resulting build is a pure localStorage demo: 27 sample
   people, fictional care notes, everything resets with site data.
4. **Restores** the original `SignInScreen.tsx` in a `finally` block, then copies the build
   into `public/showcase/gather/`.

The app repo is left exactly as it was found. The base path matters: without
`--base=/showcase/gather/` every asset resolves from `/` and the iframe loads a blank page.

## The Lighthouse Ministry Hub demo

The deployed hub is a static SPA with a Supabase staff gate.
`scripts/build-lighthouse-demo.mjs` reads the local checkout and writes a separate copy
under `public/showcase/lighthouse-ministry-hub/`:

- writes an empty `supabase-config.js` and removes the Supabase CDN script, so the demo
  cannot reach the production project
- seeds the fictional roster from `sample-data/sample-roster-backup.json` into
  `localStorage` on first load
- auto-signs in as the demo staff account (`Ethan` / `2019`) and shows a
  `Demo — sample data` banner
- leaves the source checkout untouched

```bash
LIGHTHOUSE_SRC="C:/Users/187ki/OneDrive/Documents/New project" \
  node scripts/build-lighthouse-demo.mjs
```

`LIGHTHOUSE_SRC` falls back to `~/OneDrive/Documents/New project`; Git Bash `/c/...` paths
are normalized too. The short form is `npm run showcase:lighthouse`. The output is about
2.2 MB and contains no production Supabase URL or key. Demo changes persist in the
browser's local storage until site data is cleared. The builder writes a scratch copy and
swaps it in only after verification, so a failed rebuild leaves the previous demo intact.

## The Judson Rec demo Worker

Judson Rec is a server-rendered Next.js/OpenNext app, and Roll Call writes answers to D1,
so a static copy would not be the app. The case study embeds a separate free Worker:

- `https://judson-rec-demo.ethanking.workers.dev`
- D1 database `judson-rec-demo`, separate from production `judson-rec`
- `DEMO_DATA=on` applies the sample seed to that database
- `DEMO_FRAME_ORIGINS` swaps `X-Frame-Options` for `Content-Security-Policy:
  frame-ancestors ...` and adds `X-Robots-Tag: noindex`; production builds leave it unset
  and keep `X-Frame-Options: SAMEORIGIN`

The deployed demo's CSP is baked at build time. It still names the old portfolio
origin, so the new portfolio's iframe will be blocked until the demo is rebuilt
with `DEMO_FRAME_ORIGINS` including
`https://ethan-king-portfolio.ethanking.workers.dev`.

From the local checkout:

```bash
node scripts/patch-opennext.mjs
SITE_URL=https://judson-rec-demo.ethanking.workers.dev \
DEMO_DATA=on \
DEMO_FRAME_ORIGINS="https://ethan-king-portfolio.ethanking.workers.dev https://ethan-king-portfolio-6811w7.freebuff.site http://localhost:4321 http://127.0.0.1:4321" \
  npx opennextjs-cloudflare build
rm -rf .deploy-build/judson-demo
cp -a .open-next .deploy-build/judson-demo
npx wrangler deploy --config wrangler.demo.jsonc
```

The demo build uses the working copy's `next.config.ts` header branch and
`wrangler.demo.jsonc`; the production Worker keeps its own vars, D1, and frame rule. The
demo database starts empty and seeds itself on first request, so visitor RSVPs never touch
the ministry's real headcounts.

## Two source bugs the build repairs

- **Wrong filename casing.** The No More Everyday Problems pages link
  `under_bed_Storage_bags.jpg` while the repo ships `under_bed_storage_bags.jpg`. Windows
  serves it, Linux 404s. `nmep` renames the file to the casing the page asks for, and
  `verify` fails the build on any remaining mismatch instead of shipping a broken image.
- **Unreferenced uploads.** A dozen product photos are in the repo with no page pointing at
  them; `nmep` prunes them.

## Images

`optimize` re-encodes the bundled JPEGs to a 950 px long edge at quality 68 (mozjpeg,
progressive, metadata stripped, and skipped when the result would be bigger). Product photos
in the No More Everyday Problems guides were 1500 px Amazon exports, which is what pushed the
folder past 12 MB; they now render in a card a few hundred pixels wide. The whole showcase
went from 12 MB to about 4.3 MB (11 MB of it images, now 3.3 MB). Run it after `nmep`, and after adding any new demo with
image assets — it reports before/after bytes per bundle.

The NMEP photos were also re-cut to a single 16:10 frame (`scripts/prep-nmep-photos.mjs`)
so the cards stop cropping square product shots. The re-cut photos are committed, so a
fresh clone already has them and the script is a no-op there; see `docs/deploy.md` for the
photo pass and the staging deploy.

Two Windows details are baked into the script because both crashed it once: libvips holds a
path open, so images are read into a buffer and written through a temp file instead of being
rewritten in place, and sharp is given no backslash paths.

## Checking the seven demos

```bash
npm run smoke
```

This builds the site, runs the browser CSP regression check, then starts `astro preview`
on `127.0.0.1:4321` when nothing is already running there, and drives the installed Chrome
or Edge through `playwright-core`. It does not download a browser; set `CHROME_PATH` if the
browser is not in a standard location. If a server is already listening on 4321 or 8787,
the runner stops with an error instead of trusting a possibly stale build; pass
`SMOKE_BASE_URL` or `CSP_BASE_URL` to explicitly select an existing server.

The CSP check runs separately from the preview because Astro preview does not apply
Cloudflare's `_headers` file. It starts a local Worker with `wrangler dev` on
`127.0.0.1:8787` when needed, or checks the deployment passed in `CSP_BASE_URL`. It
discovers portfolio routes from the built HTML, requires a hash-pinned `script-src` (and
`script-src-elem` when present), allows only `'self'` and the optional Cloudflare beacon,
rejects `data:`, `unsafe-inline`, `unsafe-eval`, nonces and `strict-dynamic`, requires
`script-src-attr 'none'`, and fails on any `securitypolicyviolation` for a script directive
across every route, the synthetic 404, and ClientRouter transitions. Run only that check
with:

```bash
npm run csp
CSP_BASE_URL=https://ethan-king-portfolio.ethanking.workers.dev npm run csp
```

For every case study it checks the iframe's `src`, waits for a demo-specific marker inside
the iframe, and fails on uncaught page errors, console errors, 4xx/5xx demo assets, or
failed demo requests. The one expected exception is the local Astro preview's 404 for
Gather's `/api/content` endpoint; explicit live targets never get that exemption. For
mobile demos it also requires the phone shell, checks the 390 × 844 app
viewport at desktop width, then resizes the page to 390px and requires the same viewport
with no horizontal overflow. Set `SMOKE_BASE_URL` to point the demo smoke at an existing
server; Judson's CSP currently allows `http://127.0.0.1:4321`. When testing the full live
suite, set both targets explicitly:

```bash
CSP_BASE_URL=https://ethan-king-portfolio.ethanking.workers.dev \
SMOKE_BASE_URL=https://ethan-king-portfolio.ethanking.workers.dev \
  npm run smoke
```

The site is built first, because a 200 on the case-study HTML says nothing about whether
the iframe itself rendered.
