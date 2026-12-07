---
title: CDEC
year: 2026
categories: ['Website', 'Web App']
role: 'Design & Front-end'
team: 'Solo'
duration: 'Ongoing'
tools: ['HTML', 'CSS', 'Vanilla JavaScript']
summary: "Union University's computing club site, plus a free phishing-awareness toolkit for the whole campus."
status: 'Live'
featured: true
order: 3
cover: './images/cdec-cover.jpg'
coverAlt: 'CDEC homepage in Union University red with the headline We build, break, and defend technology'
gallery:
  - src: './images/cdec-hub.png'
    alt: 'The CDEC Phishing Hub page with the heading Learn to spot a fake before you click it'
    caption: 'The Phishing Hub states its safety model before showing a single tool'
    wide: false
links:
  live: 'https://site-a8c8be058e9a47d1aea8f75cf95c1665.freebuff.page'
  repo: 'https://github.com/ethaneking19-cloud/cdec-website'
demo:
  # The deployed site rather than the repository copy: content edited through the
  # staff CMS lives in its database, so only the deployment shows the current
  # wording. Its own bundle stays in public/showcase/cdec as the rebuild fallback.
  embed: 'https://site-a8c8be058e9a47d1aea8f75cf95c1665.freebuff.page/'
  label: 'Live site'
  note: 'The real deployment, frame and all — the phishing toolkit, the quiz and the staff CMS are fully interactive.'
  height: 760
---

## The problem

The Computer Development and Engagement Club at Union University needed two things that do not usually live in one website: a public home for a student organisation, and a reason for the rest of campus to care about it.

The second job was the interesting one. Students get phished because spotting a fake email is a skill nobody teaches — and the resources that do teach it are either a corporate compliance module or a wall of text. The club wanted free, browser-based training that a first-year could use in five minutes without handing over an email address.

## The approach

**Three tools, all completely inert.** *Real or Fake?* is a six-email quiz. *Spot the Difference* puts a safe and a malicious version of the same email side by side and computes the differences automatically. *Scan It — Is It Real?* renders demo QR codes and includes a link inspector that reads pasted text without fetching it.

Safety is the design constraint, not an afterthought:

- Nothing is transmitted, stored or logged. All three tools are client-side JavaScript.
- No link in any mockup is clickable — they render as styled `<span>` elements.
- Every sample address uses a reserved `.example` domain, which cannot receive mail.
- The demo QR codes encode the site's own result page, never an outside destination.

**Content the officers own.** Every officer, meeting time, contact and quiz email lives in `assets/js/content.js` — not in the HTML. Next year's leadership updates a JavaScript object, not a layout.

**Honesty built into the interface.** Two flags do the work: `isPlaceholder` draws a visible *Placeholder* badge wherever stand-in content is used, and `verified` labels each history entry as sourced from the university's published chapter record or explicitly not verified. Fake content cannot quietly pass as real.

**No build step.** Plain HTML, CSS and JavaScript with one vendored MIT-licensed QR generator. Open the folder and it runs, which matters for a student club with no budget and no infrastructure.

## The outcome

The club has a home and a toolkit it can hand to any student, with a design system built around Union's own brand red. The parts I am proudest of are the parts that refuse to do something: links that cannot be clicked, addresses that cannot resolve, codes that only point back at themselves.

The project also became my clearest lesson in writing for a non-technical maintainer — the content file, the placeholder badges, and the verified/unverified labels exist so the site stays honest after I stop touching it.
