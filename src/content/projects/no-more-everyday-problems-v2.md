---
title: No More Everyday Problems — V2
year: 2026
categories: ['Website', 'Editorial']
role: 'Design & Build'
team: 'Solo'
duration: 'Fall 2026 rework'
tools: ['Python', 'HTML', 'CSS', 'Vanilla JavaScript']
summary: 'A working Amazon affiliate site on its own domain: 17+ buying guides from one content file, with tracked links, disclosure and search metadata baked in.'
status: 'Live'
featured: true
order: 7
cover: './images/nmep-v2-cover.png'
coverAlt: 'The V2 No More Everyday Problems homepage: a large sans-serif headline, a product card and a clean white layout'
gallery:
  - src: './images/nmep-v2-guide.png'
    alt: 'The V2 guide page headed “How to Stop Losing Your Keys: 5 Fixes That Actually Work”'
    caption: 'The same guide, now generated from one content file and the shared design system'
    wide: false
links:
  live: 'https://nomoreeverydayproblems.com/'
  repo: 'https://github.com/ethaneking19-cloud/no-more-everyday-problems'
demo:
  embed: 'https://nomoreeverydayproblems.com/'
  label: 'Live site'
  note: 'The live site on its own domain — 17+ guides with live Amazon affiliate links and product picks. Open a guide to see a generated page.'
  height: 760
  # The site sends `frame-ancestors 'none'`, so it cannot render inside a frame.
  poster: './images/nmep-v2-cover.png'
  posterAlt: 'The V2 homepage: a large sans-serif headline, a product card and a clean white layout'
---

## Why rebuild

The first version worked, but it was eleven pages maintained by hand. Even with a shell generator and a related-links helper, the copy, cards and metadata lived in each page. A new guide meant starting from the shell, editing the copy, then updating the index, the sitemap and every related link. The desktop layout only fit at its full width, the photos were cropped differently from card to card, and every content change was an HTML change.

This semester I rebuilt it around the opposite idea: one content file, one generator, one design system.

## What changed

**One source of truth.** `content/articles.json` holds every guide. `build.py` renders the pages, the home index, related links, the sitemap and the JSON-LD in one pass. Adding a guide is a content change, not a copy-paste.

**A design system instead of eleven layouts.** Type, spacing, buttons, cards, the comparison table and the photo frame are defined once. The pages still feel editorial, but they share the same rules at every width.

**A photo pass.** Every product image sits in the same 16:10 frame, filled out with a blurred copy of itself instead of being cropped by the card. The image payload went from 10.8 MB to about 4 MB.

**The parts that are easy to skip.** The rebuild added responsive layouts, visible focus states, reduced-motion handling, per-page metadata, and a build that stops on a missing photo or a missing guide.

## Making it pay

The rebuild mattered because the site is not a sample any more: it has to earn. Every product pick links out to Amazon under the site's Associates tag, and those tags are written by `build.py` rather than pasted into pages — a link cannot ship untracked, and changing the account is one value in the content file instead of a find-and-replace across the library. The disclosure line is generated the same way, and the privacy and terms pages cover the tracking those links imply.

The editorial rules matter as much as the code. Each guide answers the problem first and recommends second, each pick says who it suits and why instead of being a bare button, and the comparison table is there so a reader can decide without opening five tabs. Affiliate income only follows if the recommendation is believed.

The commercial requirements also reach outside the copy. Extensionless canonical URLs, a generated sitemap and `robots.txt`, and per-page `og:` cards are how a guide gets found and then clicked; static hosting on Cloudflare keeps the running cost of the whole library close to zero, which is what makes affiliate revenue a margin rather than a subsidy.

## The outcome

The same eleven guides, with a system that can hold the twelfth. The rebuild touched 116 files (+8,636 / −5,623) and kept the voice and structure that made the first version readable. The difference is underneath: the site is now generated, not re-typed.

It now runs on its own domain, [nomoreeverydayproblems.com](https://nomoreeverydayproblems.com/), as a live Amazon affiliate site rather than a portfolio artifact, and it has grown from eleven guides to 17+. That growth is the argument for the rebuild: each new guide is a content-file edit, and `build.py` writes the page, its index card, the related links, the tracked affiliate links, the canonical and the sitemap entry in the same pass.

The original is still online: [No More Everyday Problems — V1](/work/no-more-everyday-problems/).
