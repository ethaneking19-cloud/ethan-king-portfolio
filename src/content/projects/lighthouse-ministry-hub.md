---
title: Lighthouse Ministry Hub
year: 2026
categories: ['Web App', 'Product Design']
role: 'Product design & build'
team: 'Solo — senior project'
duration: 'Senior project, 2025–26'
tools: ['Vanilla JavaScript', 'CSS', 'Supabase', 'Cloudflare']
summary: 'A staff operations console for a community ministry: intake, check-ins, points, reports and backups.'
status: 'Live'
featured: true
order: 4
cover: './images/lighthouse-cover.jpg'
coverAlt: 'A church at sunset with an open book in the foreground'
links:
  live: 'https://lighthouse-ministry-hub.netlify.app'
demo:
  embed: '/showcase/lighthouse-ministry-hub/index.html'
  label: 'Demo — sample data'
  note: 'A self-contained copy with fictional sample data. It opens already signed in as the demo staff account (Ethan / 2019), and changes stay in your browser. The live app is login-gated.'
  height: 860
---

## The problem

Community ministries run on paper and memory. Who came last week, who is owed a follow-up, which household has already collected its monthly items, who donated the coats in the back room — that information lives in a notebook, a spreadsheet, and one volunteer's head.

The brief was to design the console that replaces all three, for a team that is not technical and a room where the same laptop is used by five different people in an evening.

## The approach

**One view at a time.** Nine views on a fixed sidebar with hash routes, so any screen can be bookmarked, reloaded and sent to a coworker. No dashboards stacked on dashboards.

**Auditable by default.** Every point balance records the value before and after each change. A number that cannot be explained six weeks later is not a number you can act on.

**Nothing destructive on one click.** Removing a member, deleting a staff account, restoring a backup: each asks for confirmation, the highest-impact ones re-authenticate the staff member, and each writes a safety backup first.

**Built for the room it lives in.** A skip link, visible focus rings on every control, focus moved to the page heading after navigation, dialogs that keep Tab inside themselves and close on Escape. Layout was measured for horizontal overflow at 320, 375, 768, 1024 and 1440 pixels across all nine views.

## The outcome

The hub handles the full daily loop — intake, check-in, points and rewards, resources, events, reports — in a single static application that can run on free infrastructure. Reports export to a spreadsheet, and the whole dataset exports as JSON, so the organisation is never locked in.

The part I am most pleased with is the least visible: the confirmation and re-authentication model. It is the difference between software a volunteer will trust with a family's record and software they will quietly stop using.
