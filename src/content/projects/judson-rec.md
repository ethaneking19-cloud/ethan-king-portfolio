---
title: Judson Rec
year: 2026
categories: ['Web App', 'Product Design']
role: 'Design & Development'
team: 'Solo'
duration: 'Ongoing'
tools: ['Next.js 16', 'React 19', 'Tailwind CSS v4', 'Cloudflare Workers', 'Cloudflare D1']
summary: 'The public front door to a church recreation ministry — live schedules, headcounts and leagues.'
status: 'Live'
featured: true
order: 1
cover: './images/judson-cover.jpg'
coverAlt: 'Judson Rec brand card in navy with the ministry mark and a basketball icon'
gallery:
  - src: './images/judson-demo.jpg'
    alt: 'Three screens side by side: the this-week board, the Roll Call headcount page, and the staff administration dashboard'
    caption: 'The seeded demo build: this week’s board, Roll Call for pick-up basketball, and the staff dashboard that edits both'
    wide: true
  - src: './images/judson-admin.jpg'
    alt: 'Staff editor for the leagues and camps section, with heading, link label and league cards'
    caption: 'Staff rewrite the page copy and reorder league cards without touching code'
links:
  live: 'https://judson-rec.ethanking.workers.dev'
demo:
  embed: 'https://judson-rec-demo.ethanking.workers.dev/'
  label: 'Live demo — sample data'
  note: "A separate demo copy on its own free Worker and database. Try the week board, then open Roll Call and tap I'm in on an open session — the ministry's live site and real headcounts are untouched."
  device: 'mobile'
  # The demo Worker's `frame-ancestors` allowlists the workers.dev host only, so
  # it is a linked screenshot here rather than an empty frame on the Pages copy.
  poster: './images/judson-demo.jpg'
  posterAlt: 'Three screens side by side: the this-week board, the Roll Call headcount page, and the staff administration dashboard'
---

## The problem

Judson Baptist Church runs drop-in sports most nights of the week. The only way to know what was on was a printed handout and a group text — so people drove to an empty gym, and the recreation director answered the same three questions every evening.

The site had to do one thing better than a Facebook page: be right at the moment someone looks at it.

## The approach

Three decisions shaped the build.

**A board that is true when asked for.** Every route renders on demand rather than at build time. A card that says "Happening now" is worthless if it was accurate on Tuesday, so the page cannot be a static file.

**Roll Call instead of a schedule.** Rather than publishing a list of times and hoping, the site asks who is coming and shows a headcount. The database in Cloudflare D1 stores answers, staff overrides and settings; the number on the page is the number of people who said yes.

**Copy the staff owns.** The recreation director should not open a code editor to change a heading. Everything that reads like copy is editable at `/admin`, with the shipped text as the fallback — so a partially edited page still reads properly.

The rest of the stack follows from those: Tailwind v4 with the design tokens and measured contrast ratios documented in one stylesheet, and deployment as a Cloudflare Worker through the OpenNext adapter.

## The outcome

The ministry now has a single link to send. The page answers the question that used to generate three phone calls a night, and the league content stays current because the person who runs the leagues can edit it.

Building it also set the pattern I now use for every small organisation: content the staff can change, a database that holds the one number that matters, and a deploy that costs nothing to keep running.
