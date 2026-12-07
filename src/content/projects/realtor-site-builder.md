---
title: Realtor Site Builder
year: 2026
categories: ['Web App', 'Product']
role: 'Design & Development'
team: 'Solo'
duration: 'Ongoing'
tools: ['Node.js', 'HTML/CSS/JS', 'Cloudflare']
summary: 'One config file to a complete real estate site — listings, neighborhoods, guides and a lead dashboard.'
status: 'Live'
featured: true
order: 5
cover: './images/realtor-cover.jpg'
coverAlt: 'The Jeffrey Smith realtor homepage with a serif headline and portrait'
gallery:
  - src: './images/realtor-shot.png'
    alt: 'Jeffrey Smith realtor homepage, desktop layout'
    caption: 'The live Jeffrey Smith site, built from a single config file'
links:
  live: 'https://agent-sites-3gb.pages.dev'
demo:
  embed: 'https://agent-sites-3gb.pages.dev'
  label: 'Live site'
  note: 'The deployed AgentSites site. Each client build — listings, neighbourhoods, guides — is generated from the same engine.'
  height: 720
---

## The problem

Every real estate agent needs the same website: listings, neighborhood pages, a buyers guide, a sellers guide, a mortgage calculator, testimonials, lead capture. Rebuilding that from scratch for each agent is weeks of work that produces the same site with a different headshot.

The business needed the second agent to cost an afternoon, not a month.

## The approach

**Separate the engine from the client.** The markup, styles and scripts live as tokenized templates. Everything an agent owns — name, brokerage, colors, service areas, neighborhoods, listings, copy — lives in one `config.json`. `build.js` reads both and writes a complete static site.

**Make the setup a conversation.** `engine/setup.js` is an interactive wizard: it asks the questions an agent can actually answer and writes the config, so onboarding a client requires no understanding of the build.

**Go the other way too.** `tokenize.js` converts a finished site back into templates, which means an edit made directly in the browser can be folded back into the engine instead of being lost.

Five client configurations now ship with the project — a live agent site alongside demo and sandbox configs for different price points and markets — including a separate build of the same engine for a pressure-washing and roofing business.

## The outcome

A new agent site goes from config to deployable in minutes, with the same structure, SEO, structured data and PWA behaviour every time. The interesting work moved up a level: deciding what the shared structure should be, and which parts genuinely deserve to be per-client.

That distinction — what is the engine, what is the client — turned out to be the whole design problem.
