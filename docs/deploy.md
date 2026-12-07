# Deploying

**Live:** https://ethanking.pages.dev (Cloudflare Pages)
**Still serving:** https://ethan-king-portfolio.ethanking.workers.dev (same build)

Both hosts run the same `dist/`. The Pages copy exists because LinkedIn's link
preview (and other fetchers) cannot connect to `*.workers.dev` at all — it returns
"Unable to connect to server. Bad DNS, bad gateway" for every workers.dev host while
normal custom domains and `pages.dev` preview fine. `site` in `astro.config.mjs`
points at the Pages host, so canonical, `og:url` and the sitemap name it.

Cloudflare Worker `ethan-king-portfolio`, on the Cloudflare account with the
`ethanking` Workers subdomain. Static build from `dist/` served as Workers
assets, with the Worker also handling the contact form and the 404 fallback so
both carry the portfolio's security policy.

## Config

`wrangler.jsonc` in the project root drives the deploy:

```jsonc
{
  "name": "ethan-king-portfolio",
  "main": "worker.js",
  "compatibility_date": "2026-12-01",
  "assets": {
    "directory": "./dist",
    "binding": "ASSETS",
    "not_found_handling": "404-page",
    "html_handling": "auto-trailing-slash",
    "run_worker_first": ["/*"]
  },
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "ethan-king-portfolio-contact",
      "database_id": "e44d60c8-379a-4232-b729-fbd8809a9719"
    }
  ]
}
```

`404-page` serves the generated `404.html` for unknown paths;
`auto-trailing-slash` maps `/work/` and `/work/index.html` onto the same file.
The Worker fetches the canonical `/404` asset for unknown paths so the response
keeps the same CSP, HSTS and framing headers as the rest of the portfolio.

## Redeploy

```bash
wrangler login        # only when the OAuth token has expired
npm run deploy        # astro build, then wrangler deploy (Workers)
npm run deploy:pages  # astro build, then a Pages deployment
```

### Pages deploy

`wrangler pages deploy` refuses a custom config path and always reads the config
from the working directory, while `wrangler.jsonc` here describes the Worker
(`main`/`assets`, which Pages rejects). `scripts/deploy-pages.mjs` therefore stages
`.pages-deploy/` — a Pages-shaped `wrangler.jsonc`, the same `dist/` contents, and
`worker.js` copied in as `_worker.js` — and runs Wrangler inside it with no
directory argument. Wrangler discovers the config by walking up from the deploy
directory and prefers `wrangler.jsonc`, which is why the staged config has that
name and why the directory argument must be omitted: with a directory argument the
config (and its D1 binding) is skipped and the deploy still "succeeds".

`_worker.js` is Pages advanced mode. The Worker code is unchanged: the contact
form, the 404 fallback, the copy editor and `/media/*` all run over `env.ASSETS`
and the same D1 database, so both hosts write to one inbox. `_headers` is applied
by Pages, so every route (including the synthetic 404) keeps the hash-pinned CSP.

Secrets are per project and cannot be copied from the Worker. Set them on the
Pages project once:

```bash
wrangler pages secret put ADMIN_PASSWORD --project-name ethanking
wrangler pages secret put ADMIN_SESSION_SECRET --project-name ethanking
wrangler pages secret put CONTACT_SALT --project-name ethanking
wrangler pages secret put CONTACT_ALERT_URL --project-name ethanking
```

Until they are set, `/api/admin/session` reports `configured: false` (no editor)
and the contact form still saves to D1 but sends no alert and hashes the sender IP
without the salt.

`npm run deploy` prints the URL and a version ID. Assets are content-hashed, so
repeat deploys only upload what changed. A brand-new version can 404 for a few
seconds while it propagates; check again before debugging.

## Automatic deploys

`.github/workflows/deploy.yml` runs `npm ci`, `npm run build` and
`wrangler deploy` on every push to `main`, free on GitHub Actions. It stays a
green no-op until two repository secrets exist (Settings → Secrets and variables
→ Actions):

- `CLOUDFLARE_API_TOKEN` — My Profile → API Tokens → Create Token, using the
  **Edit Cloudflare Workers** template scoped to the account.
- `CLOUDFLARE_ACCOUNT_ID` — shown on the Workers & Pages overview page.

Until then the job logs a notice instead of failing. The NMEP repo carries the
same workflow, staging only the files its Worker serves.

## Changing the site URL

`site` in `astro.config.mjs` is the single source of truth for absolute URLs —
canonical tags, `og:url`, `og:image` and the sitemap/robots entries all derive
from it. To move to a custom domain:

1. Set `site: 'https://yourdomain.com'` in `astro.config.mjs`.
2. `npm run deploy`.
3. Cloudflare dashboard → Workers & Pages → `ethan-king-portfolio` → Settings →
   Domains & Routes → **Add custom domain**, then point the domain's DNS at it
   (the domain's zone must be on the same Cloudflare account).

Without step 1 the pages would still serve, but canonical and social URLs would
keep pointing at the `workers.dev` host.

## Second Worker — No More Everyday Problems

**Live:** https://nomoreeverydayproblems.com
**Archive:** https://no-more-everyday-problems.ethanking.workers.dev

Same shape as the portfolio: a static site uploaded as Workers assets, worker name
`no-more-everyday-problems`. The domain is attached to this Worker as a custom domain, so
the portfolio's V2 case study frames `nomoreeverydayproblems.com` — `public/_headers` must
keep it in `frame-src` for that iframe to render. The source is its own repo. Clone it, run the photo pass,
commit anything it changed, then stage **only tracked site files** before deploying:

```bash
git clone https://github.com/ethaneking19-cloud/no-more-everyday-problems.git nmep
node scripts/prep-nmep-photos.mjs nmep     # no-op unless a photo is not 16:10
git -C nmep add -A && git -C nmep commit -m "Re-cut photos to 16:10"

mkdir -p nmep-deploy/site
git -C nmep archive HEAD -- '*.html' styles.css app.js affiliate.js \
  robots.txt sitemap.xml images | tar -x -C nmep-deploy/site
```

The pathspec exports only the files the site serves — no `.git`, no repo tooling, no
Wrangler state. Deploying from the checkout root once uploaded a `.git` directory (those
assets are gone now; `/.git/config` returns 404), and Wrangler can also upload its own
temp files if it runs inside the assets folder.

Keep the config **above** the assets folder, in `nmep-deploy/wrangler.jsonc`:

```jsonc
{
  "name": "no-more-everyday-problems",
  "compatibility_date": "2026-12-01",
  "assets": { "directory": "./site", "html_handling": "auto-trailing-slash" }
}
```

Then run from `nmep-deploy`, so Wrangler's `.wrangler` folder lands outside `site/`:

```bash
cd nmep-deploy && wrangler deploy
```

`auto-trailing-slash` keeps `/` working and redirects the site's own `*.html` links to
the extensionless URL; `html_handling: none` serves the `.html` files directly but 404s
at `/`, so do not switch it.

The re-cut photos are committed (`b567cc2`, `e508763`): 63 photos, 10.84 MB → 4.35 MB,
and every referenced image is now 16:10 except the 32×32 favicon. The script skips
anything already at 16:10, so re-running it is a no-op rather than a lossy second pass.

The site's canonical, Open Graph, JSON-LD and sitemap URLs were also repaired: they
either named `nomoreeverydayproblems.com`, which was not pointed at the Worker then, or
were missing or relative. Every page now declares
`https://nomoreeverydayproblems.com` at its final extensionless path, with absolute
social images, and the sitemap lists those same URLs; `build.py` writes the same for
future guides. `www` 301s to the apex, and `auto-trailing-slash` redirects both the
`*.html` and the trailing-slash form to the extensionless URL, so old links keep working.

GitHub Pages also builds the repo at
`https://ethaneking19-cloud.github.io/no-more-everyday-problems/`. Those canonical tags
point the copy at the Worker, so the two hosts do not compete as separate originals;
disabling Pages in the repo settings would remove the duplicate altogether.

Four dead image references were also fixed before it went live (all of them metadata,
so nothing was visible on the page):

```bash
# app.js pointed at a photo that is not in the repo
sed -i 's|image: "images/messy_car_organizer.jpg"|image: "images/NoMoreMessyCarHome.jpg"|' app.js
# og:image / JSON-LD asked for .svg covers; the files are .jpg
sed -i 's/\(shoe_fresh_cover\|alarm_cover\|cables_cover\|steamer_cover\)\.svg/\1.jpg/g' *.html
# wrinkled-clothes JSON-LD pointed at a photo that is not in the repo
sed -i 's|images/NoMoreWrinkledClothes\.jpg|images/NoMoreWrinkledClothesHome.jpg|g' no-more-wrinkled-clothes.html
```

## Third Worker — Judson Rec demo

**Live:** https://judson-rec-demo.ethanking.workers.dev

Separate from the production `judson-rec` Worker and database. It runs the same app with
`DEMO_DATA=on`, a dedicated D1 database, and a CSP `frame-ancestors` allowlist for this
portfolio. Rebuild it from the local Judson checkout with `wrangler.demo.jsonc`; see
`docs/showcase.md` for the build command and header details.

The allowlist must contain every origin that frames it. It currently names the
`workers.dev` host only, so the demo renders in the case study on the Workers copy and
is refused on `ethanking.pages.dev` (`frame-ancestors` belongs to the framed page, not
to this site's `frame-src`). Add `https://ethanking.pages.dev` there and redeploy the
demo before retiring the Workers host.

## Fallback host

`sites.manifest.json` + `worker.js` describe the same build for Freebuff Sites
(Cloudflare-hosted, address `ethan-king-portfolio-6811w7.freebuff.site`). That
deployment is currently unpublished; it is not needed while the Worker is the
live host. The manifest has no D1 binding, so the contact endpoint returns 503
there while the static pages keep rendering.

## Editing the site

The site is prerendered, so copy changes normally need a rebuild and a deploy.
The editor at `/admin` removes that step: it writes overrides to D1, and the
Worker swaps them into the HTML on its way out.

- Fields are declared in the markup with `data-edit="key"`. The build collects
them into `dist/_edit-keys.json` (`scripts/edit-registry.mjs`), and that file is
what fills the editor. Add the attribute to a leaf element — one whose content
is text only — and the field appears on the next build. Elements containing
child tags are ignored on purpose, so nested markup is never mangled.
- Keys must be unique across the site; the build fails on a duplicate.
- Pictures are replaced by upload. The browser resizes to a 1600 px long edge
and re-encodes as JPEG before sending; the bytes are stored in D1 and served
from `/media/<key>?v=<hash>`. No bucket, token or second service is involved.
- Saved edits survive deploys. "Reset" on a field deletes its row and restores
the text or picture from the build.
- With no rows in `edits` the Worker passes the asset through untouched, which
is why an empty editor costs nothing.

One-time setup, after the first deploy that includes `db/admin.sql`:

```bash
npm run admin:schema                    # creates edits, images, admin_attempts
wrangler secret put ADMIN_PASSWORD      # the sign-in password
wrangler secret put ADMIN_SESSION_SECRET  # optional; cookie signing key
```

`ADMIN_SESSION_SECRET` is optional but recommended: without it the cookie is
signed with the password itself, so changing the password still ends every
session. Sessions last twelve hours and are `HttpOnly`, `SameSite=Strict`, and
`Secure` on https. Eight failed attempts per IP in fifteen minutes are refused.
For local work:

```bash
npm run admin:schema:local
npx wrangler dev --var ADMIN_PASSWORD:local-test
# then open http://127.0.0.1:8787/admin/
```

The editor page is `noindex` and out of the sitemap, but it is still a public
URL: the login form is the only thing behind it that anyone can reach.

## Status page

`/status` is the private control panel: the security headers the live site
actually sends, page-view traffic, and what is stored in D1. It is `noindex` and
uses the same `ADMIN_PASSWORD` sign-in as the editor, but unlike `/admin` it can
be read before signing in only as far as the header audit goes — traffic and data
counts need a session (`/api/admin/status` answers 401 without one).

- The header audit runs in the browser: it re-fetches `/` and reads CSP, HSTS,
  `nosniff`, referrer, permissions and COOP from the response the visitor got, so
  it describes the deployment rather than the source files.
- Traffic is first-party and coarse. The Worker counts one integer per path per
  UTC day for requests the browser marks `Sec-Fetch-Mode: navigate` with an HTML
  `Accept` header, which excludes crawler and asset traffic without a bot list.
  No IP, user agent or cookie is stored, and `/api`, `/media`, `/showcase`,
  `/admin`, `/status` and `/404` are never counted. Writes are skipped when D1 is
  absent and failures are logged, never surfaced to the visitor.
- Counts only leave the database: message totals and the latest timestamp, never
  a name, address or body.

One-time setup for the traffic table (the header audit and the data panel work
without it):

```bash
npm run analytics:schema             # creates views (path, day, hits)
npm run analytics:schema:local       # same, against local workerd
```

Until `ADMIN_PASSWORD` is set on a deployment, `/status` says so and offers the
`wrangler` command, exactly like `/api/admin/session` reports
`configured: false` for the editor.

## Headers and analytics

`public/_headers` sets `nosniff`, a strict referrer policy, `SAMEORIGIN` framing
for the portfolio itself (child demos may be same-origin or a separate Worker that
allows this origin), a tight permissions policy, HSTS, and a one-year immutable
cache for `/_astro/*` (Astro fingerprints those filenames). Portfolio routes get a
hash-based Content-Security-Policy; `scripts/security-headers.mjs` fills in the
hashes after each build. The bundled demos under `/showcase/*` intentionally do
not get that CSP because they have their own inline scripts and APIs; they still
get `X-Robots-Tag: noindex, nofollow`. Workers Static Assets applies the file at
deploy time and does not serve it.

Cloudflare Web Analytics is free and cookieless. Create a Web Analytics site for
the Worker in the dashboard, then build with its beacon token:

```bash
PUBLIC_CF_BEACON_TOKEN=your-token npm run deploy
```

`BaseLayout.astro` renders the beacon only when that variable is present, so an
ordinary build makes no third-party request. The token is public by design — it
identifies the site and grants nothing. `security-headers.mjs` prints whether the
beacon shipped after each build, so a deploy that forgets the token says so in the
log instead of quietly collecting nothing. The CSP already allowlists
`static.cloudflareinsights.com` for scripts and `cloudflareinsights.com` for
`connect-src`; both only take effect when the beacon is present.

Social cards: the homepage and index pages share `public/og.jpg`, but each case
study renders its own 1200×630 JPEG at build time from its cover (`getImage` with
`fit: 'cover'`), so sharing one project on LinkedIn shows that project.
`public/og.jpg` is generated, not hand-drawn: `npm run og` renders it from HTML in
`scripts/build-og.mjs`, whose `COPY` block must match the homepage hero and ledger,
so a positioning change does not leave the card advertising the old wording.

## Contact form

`/contact/` posts to `/api/contact` in `worker.js`. The form is the primary
contact path and appears above LinkedIn and GitHub. The Worker validates the
message, hashes the sender IP with `CONTACT_SALT` for a two-per-minute limit, and
stores it in D1 (`DB` → `ethan-king-portfolio-contact`). The form works without
JavaScript through a normal form POST plus a 303 redirect to `/contact/thanks/`
(which is `noindex`); the browser script upgrades it to an inline fetch and
status message. No email address is exposed.

- Schema: `db/contact.sql`. Apply it with `npm run contact:schema`; for local
  workerd use `npm run contact:schema:local` after `wrangler dev` has created
  the local database.
- Read submissions: `npm run messages` (latest 50, newest first). This remains
  the full message source of truth.
- Local preview of the API needs `wrangler dev`, not `astro dev`, because the
  endpoint lives in the Worker.
- Spam controls: off-screen honeypot field, 4,000-character message cap,
  12 KB request cap, and the per-IP limit. A request without a declared
  `Content-Length` is rejected with 411 rather than buffered as an unbounded
  chunked stream. There is no captcha, so a determined bot can still get through;
  the D1 inbox is easy to clean with one SQL delete.
- Secret: `wrangler secret put CONTACT_SALT` salts the IP hash used for rate
  limiting. Without it the form still works, but the hash is less private.
- Alerts: set `CONTACT_ALERT_URL` to a private ntfy-compatible topic URL. After
  each successful D1 insert, the Worker POSTs the inquiry number only; the name,
  email and message stay in D1. Delivery is retried once, then failures are logged
  with the inquiry number and do not turn a saved message into an error. The live
  topic is on `ntfy.envs.net`; `ntfy.sh` times out from Workers' shared egress IPs,
  so test a replacement host with a live insert before switching. Subscribe to the
  topic in ntfy's web or mobile client. Never commit the topic URL.
- Health: `GET /api/health` runs a read-only query over every contact column
  (`SELECT id, name, email, message, ip_hash, created_at FROM messages LIMIT 1`)
  against D1 and returns `{ "ok": true, "d1": "ok" }`; an unavailable binding,
  missing table or partial schema returns 503. It exposes no row data or counts.
  Check it with `curl -fsS https://ethan-king-portfolio.ethanking.workers.dev/api/health`.
- Privacy/retention: the form tells visitors that their note is stored for
  replies, that the owner receives a short alert that a message arrived, that
  their name/email/note and salted IP hash stay in D1, that data is not sold or
  shared, and that inquiries are deleted when no longer needed or on request.

## Print

Case studies carry a print stylesheet: navigation, demo frames, the pager and the
filter chips drop out, the story body goes to one column, figures avoid page
breaks, and external links print their URL after the link text. So `Ctrl/Cmd + P`
on a case study gives a readable PDF without extra work.

The scroll-reveal layer is forced visible with no transition in print. Without
that override Chrome snapshots the page while the 0.8s fade is still at opacity
zero, so only the header reaches the PDF. Verified with headless Chrome's
`--print-to-pdf`: the prose, aside and links render, and the demo/pager do not.
