---
title: Gather
year: 2026
categories: ['Web App', 'Product Design']
role: 'Design & Development'
team: 'Solo'
duration: 'Ongoing'
tools: ['Vite', 'TypeScript', 'Supabase', 'PostgreSQL']
summary: 'Attendance and care for a college ministry — logged on a phone, in the room, in under a minute.'
status: 'Live'
featured: true
order: 6
cover: './images/gather-cover.jpg'
coverAlt: 'The Gather check-in screen: warm cream interface with stat tiles and a roll-call list'
links:
  live: 'https://gather-college-clt.vercel.app'
demo:
  embed: '/showcase/gather/index.html'
  label: 'Demo — no account'
  note: 'A browser-only build with fictional data. Pick any of the five sample leaders to sign in; everything you tap stays in your browser.'
  device: 'mobile'
---

## The problem

A college ministry gathers once a week. Attendance lives in a paper sign-in sheet that nobody totals, and the follow-up list — who has not been in three weeks, who asked for prayer — is reconstructed from memory on the drive home.

Attendance software exists, but it is built for churches with an office and a database administrator. This needed to take under a minute, on a phone, standing in a hallway.

## The approach

**Search, then one tap.** The leader types a name, sees the person's recent pattern, and taps *Log visit*. Everything else — semester view, status chips, follow-up lists — updates from that one action.

**Two modes, one codebase.** In demo mode the app runs entirely in the browser on seeded, clearly fictional data, so it can be shown without touching a real record. In live mode it syncs to a shared Supabase project, and a leader signs in with their email.

**Privacy in the database, not the UI.** Row-level security means a table leader can only ever read their own group's prayer requests. Hiding a button is not a privacy model; the rule lives in Postgres.

**First account is the administrator.** Setup has no separate step: whoever signs up first runs the team, and everyone after starts as a table leader until promoted.

## The outcome

The weekly loop now produces a record as a by-product of doing the work: who was there, who is drifting, what was asked for. The follow-up list is generated rather than remembered, which is the entire point of building it.

It is also the project that taught me the most about multi-role interfaces — the same screen has to be correct for an administrator, a team leader and a table leader without three separate builds.
