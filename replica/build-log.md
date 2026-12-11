# Replica build log — FrontDesk AI v3 (2026-12-10)

Clean-room build from `architecture.md` + `features.csv` (93 rows). Own code,
copy and branding throughout; product stays FrontDesk AI with the existing
OKLCH teal identity. Local files only — nothing pushed, nothing live.

## Slices (tests run after each)

1. **Store v3 + migration + core logic** — `frontdesk-ai-v3` key, deep
   validation, v2→v3 and v1→v2→v3 migration (data preserved, defaults derived
   from the existing business), corrupt store reseeds with banner. Pure core:
   paste-training parser, scenario/text-link/FAQ matching, spam check
   (blocked/toll-free = 0 minutes), transfer availability + waterfall plan,
   usage metering + cap warning (no silent auto-upgrade), plan gating,
   CRM log preview, widget answer + texting capture, unified inbox,
   notifications, draft publish/discard, alt greeting + disclaimer, overflow
   decision, order verification, Meta 24h window, quick-start, per-day hours.
   Tests 114 → 204 assertions, green plain / TZ=UTC / TZ=Asia/Kolkata.
2. **Settings surfaces (HTML/CSS)** — collapsed `<details>` panels so the page
   is not one endless scroll: knowledge/training, scenarios + text-a-link,
   transfers + spam, unified inbox (open by default), notifications,
   usage/plans (open), widget settings, integrations catalogue, forwarding
   guide, team/account. Business settings gained pronunciation, email,
   overview, service areas, alt greeting, disclaimer, agent name, voice
   style, ask-name/spell/collect-email/overflow toggles, per-day hours and a
   draft/publish bar. New plum widget token contrast-checked (8.98:1 light,
   7.51:1 dark). Zero external URLs kept (grep = 0).
3. **Simulator + DOM wiring** — sales and toll-free personas (blocked/toll-free
   rejected at ring with 0 minutes, logged tagged spam; sales pitch politely
   ended, tagged SPAM, no contact created), leave-a-message scenario flow
   asking the scenario's questions, free-text scenario matching, text-a-link
   simulated texts recorded in the inbox, booking-link appointment mode,
   warm/cold/waterfall transfer simulation with attempt recording and
   recording-stops-at-handoff note, alt greeting/disclaimer, overflow note,
   spell-name and collect-email steps, basic Spanish greeting, voice styles
   on browser speech. Widget bubble with chat (answers from knowledge),
   texting capture into inbox + callback queue, and human takeover
   (join/leave/hand-back, AI pauses). Notification feed generated per
   conversation. Sample-call script cards. Sales wrapper: feature grid and
   3-tier planned pricing in our words (India ₹2,999/mo capped ~400 min +
   ₹7–9/min overage with warning, US/UK $79–149/mo, ₹9,999 done-for-you
   setup, annual 2-months-free toggle, trial/cancel planned, all labelled
   not-on-sale; no testimonials, logos or stats invented).
4. **Docs** — `backend/REPLICA-BACKEND.md` (every parked feature: needs,
   phase 1–4, in-demo label), `features.csv` clone column (29 yes /
   55 partial / 9 skip / 0 no), README + DESIGN-BRIEF v3 sections.

## Verification

- `node --check app.js` clean.
- `node tests/run-tests.mjs` — 204 assertions, also green under `TZ=UTC` and
  `TZ=Asia/Kolkata`. Clock-injectable core throughout (the earlier
  timezone-artefact false pass is regression-tested).
- DOM smoke harness (stub DOM in Node): init renders, store v3 saved,
  leave-a-message call completes → log outcome `message` with scenario name,
  callback queued, notification feed entry created; widget chat answers and
  creates a conversation. Migration smoke: v2 fixture → v3, name/logs
  preserved, validates.
- Every `$("id")` referenced in JS exists in the HTML; no duplicate ids;
  zero external URLs; no emoji.

## Honest limits

- No live browser was available to the builder, so rendered behaviour at
  390px/desktop and a screen-reader pass are **not** verified — Manu's
  tap-test is the deciding check (same open item as v2).
- Partial rows in `features.csv` are UI + truthful local simulation with a
  visible VPS-phase label; the external act (telephony, SMS/email/push
  sending, OAuth, payments, live fetching) is documented in
  `backend/REPLICA-BACKEND.md`, not faked.
- Named appointment scenarios are represented by the direct-vs-link mode
  switch plus text-a-link topics, not a separate named-scenario editor.
