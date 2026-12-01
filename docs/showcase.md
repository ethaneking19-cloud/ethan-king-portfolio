# The /showcase demos

`public/showcase/` holds **build output**, not source. Three case studies embed a working
copy of their app inside an iframe (`src/components/DemoFrame.astro`), and those copies are
checked in here so the portfolio stays deployable as plain static files — no extra hosts,
no CORS, no dead iframes if a project's own deployment goes dark.

Because it is build output, never edit a file under `public/showcase/` by hand. Change the
source project, then regenerate with `node scripts/build-showcase.mjs <name>`.

| Demo | Path | Source | How it is made |
| --- | --- | --- | --- |
| CDEC | `cdec/` | [github.com/ethaneking19-cloud/cdec-website](https://github.com/ethaneking19-cloud/cdec-website) | Static site: clone, copy the pages. |
| No More Everyday Problems | `no-more-everyday-problems/` | [github.com/ethaneking19-cloud/no-more-everyday-problems](https://github.com/ethaneking19-cloud/no-more-everyday-problems) | Static site: clone, copy, prune unused images, recompress. |
| Gather | `gather/` | local `Calvary College CLT App` repo | Vite build with no Supabase keys, plus a temporary sign-in patch. |

The other three case studies are **not** bundled:

- **Realtor Site Builder** — the live `*.pages.dev` deployment is the demo and it frames fine.
- **Judson Rec** — sends `x-frame-options: SAMEORIGIN`, so it cannot be framed; the case
  study uses a captured screen tour instead.
- **Lighthouse Ministry Hub** — login-gated; a sign-in form in a frame reads as broken, so
  it links out.

## Running it

```bash
node scripts/build-showcase.mjs cdec      # one demo
node scripts/build-showcase.mjs gather
node scripts/build-showcase.mjs nmep
node scripts/build-showcase.mjs optimize  # just recompress bundled images
node scripts/build-showcase.mjs verify    # every reference resolves, exact casing
node scripts/build-showcase.mjs all       # every demo, then images, then verify
```

Requires `git` on PATH and network access for the two clones. `sharp` comes with Astro's
image pipeline, so there is nothing to install.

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

## Checking a regenerated demo

```bash
npm run build
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:4321/showcase/gather/index.html
```

Then open the case study and confirm the iframe actually renders the app — a 200 on the
HTML says nothing about whether the hashed asset paths resolved.
