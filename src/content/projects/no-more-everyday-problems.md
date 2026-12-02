---
title: No More Everyday Problems
year: 2026
categories: ['Website', 'Editorial']
role: 'Design & Build'
team: 'Solo'
duration: 'One week'
tools: ['HTML', 'CSS', 'Vanilla JavaScript']
summary: 'Eleven plain-spoken guides to everyday annoyances — a content site built to be found, read fast, and maintained by one person.'
status: 'Live'
featured: true
order: 6
cover: './images/nmep-cover.jpg'
coverAlt: 'The No More Everyday Problems homepage: a serif headline over a cream ground with terracotta buttons'
gallery:
  - src: './images/nmep-guide.png'
    alt: 'A guide page headed “No More Lost Keys: 5 Smart Fixes That Actually Work”'
    caption: 'Every guide opens with the fix, then explains why the problem happens'
    wide: false
links:
  live: 'https://no-more-everyday-problems.ethanking.workers.dev'
  repo: 'https://github.com/ethaneking19-cloud/no-more-everyday-problems'
demo:
  embed: '/showcase/no-more-everyday-problems/index.html'
  label: 'Live demo'
  note: 'The whole site is bundled here — open any of the eleven guides and follow the links between them.'
  height: 760
---

## The problem

Some problems are too small to research and too annoying to ignore: lost keys, a phone that dies at four in the afternoon, pet hair on every surface of a car. The internet answers these with pages of padding before the actual recommendation.

I wanted to find out whether the opposite could work as a site. One problem per page, the best answer at the top, the reasoning after, and a comparison table for the people who want to check.

## The approach

**A fixed shape, repeated ten times.** Each guide runs the same outline — the fix, why it happens, more options by budget, then a comparison table. The consistency is the design: once a reader learns the first page, every other page is easier to read.

**A generator instead of a copy-paste.** `new-page.py` writes the HTML shell for a new guide from the shared template, and `update-related.py` rewrites the related-links blocks so adding one guide updates the nine that point at it. Ten hand-maintained pages would have drifted apart by the third.

**Search treated as the front door.** Each page carries its own title, description, Open Graph card and JSON-LD, plus a sitemap and robots file. The affiliate links live behind `affiliate.js`, so a tag change happens in one place rather than in every page.

**A warm palette with a job.** Fraunces for headings against Manrope for body text, on a cream ground with terracotta, sage and teal used strictly for category. The look is friendly because the subject is small frustrations, not because the content needed decoration.

## The outcome

Eleven published guides and a repeatable system for the next one. The part I would keep is the generator-plus-content model: the interesting decision on a site like this is not the layout, it is how much of it one person can maintain without it going soft.

The build is live on Cloudflare Workers, so what is left is a domain rather than more code. The product photos were also re-cut since the first build: every image now sits in the same 16:10 frame, filled out with a blurred copy of itself instead of being cropped by the card, which took the image payload from 10.8 MB to about 4 MB.
