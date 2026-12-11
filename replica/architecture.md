# FrontDesk AI × Rosie replica — Architecture (replica-architect stage, 2026-12-10)

Reads: `replica/recon.md`, `replica/features.csv` (93 rows: must 38 / should 31 / could 15 / skip 9).
Guardrails override the skill defaults: no new stack. We extend the existing
vanilla app (index.html / style.css / app.js, localStorage, zero external URLs)
and document the VPS backend phase in `backend/`. Clean-room: feature parity
only, own copy/branding/design tokens (existing OKLCH teal system, light+dark).

## Stack (unchanged, one line each)
- Web demo: vanilla HTML/CSS/JS single page — already verified, zero external assets, works on GitHub Pages.
- State: localStorage store, bumped to `frontdesk-ai-v3` / `version:3` with migration (below).
- Tests: `tests/run-tests.mjs` logic suite (114 assertions baseline), clock-injectable core, TZ/weekday robust.
- Backend (Phase 2–3, documented not built): LiveKit agent + Postgres on VPS behind Caddy (PQC TLS), telephony via licensed provider (Exotel/Plivo/Twilio). See `backend/REPLICA-BACKEND.md`.

## Feature mapping: browser-now vs parked-backend
Rule: if it can behave truthfully with local data, build it for real. If it
needs telephony/accounts/payments/third-party OAuth, build the UI + local
behaviour that is truthful, label it "VPS phase", never fake the external act.

### Build for real in the browser demo
1. **Train-from-source onboarding** — paste-your-website/Google-profile text parser (local extraction of name, phone, email, hours, services, FAQs from pasted text) + step-by-step progress + review-and-apply. Honest label: live URL fetching arrives with the server (browser demo cannot fetch arbitrary sites). Training sources list, per-page on/off toggles (pages from pasted URLs/sitemap text), refresh/retrain state with 24h rule simulated on local timestamps, knowledge notes editor, custom FAQs (raise cap to 20), training-file uploads read locally as text (FileReader, .txt/.md; other types listed with honest "parsed on server" note).
2. **Business information editor+** — pronunciation, address, email, overview, service areas; alternate after-hours/holiday greeting + all-day option; optional AI/legal disclaimer line in greeting; draft settings with explicit Publish + unpublished-changes warning.
3. **Message scenarios** — named scenarios with plain-language brief, questions-to-ask list, plan-limit counter (2/5/unlimited by demo plan) + upgrade banner, "suggest a brief" generator (local template from scenario name + business knowledge — labelled as local suggestion), simulator matches caller intent to a scenario and asks its questions; fallback standard message already exists.
4. **Transfer scenarios** — up to 20, each: name, number, type (warm/cold/waterfall up to 5 numbers), availability schedule (days + time window), collect-info-first toggle; simulator runs the matching scenario (warm briefing exists; cold = immediate handoff; waterfall = ordered attempts with 30s steps simulated, one attempt per call rule, attempt recorded on call record).
5. **Spam system** — blocked-numbers list (add/remove), block-toll-free toggle, sales/scam detection toggle; simulator: blocked/toll-free caller is rejected at ring with no minutes used; sales persona is politely ended and tagged SPAM in inbox; spam excluded from CRM-contact creation and stats where sensible.
6. **Text-a-link + appointment link by text** — link scenarios (topic → URL); during a simulated call the agent "texts" the link: shown in transcript as a simulated text, recorded in inbox. Appointment mode choice: direct booking (existing diary) vs text booking link.
7. **Unified conversations inbox** — calls + simulated texts + website chats + social (labelled simulated channels) in one list, channel filters, search, detail with summary + transcript; spam tag filter.
8. **Website chat widget + website texting** — working widget on the demo page (bottom-right bubble) answering from knowledge/FAQs locally; mode switch chat OR texting (one at a time, as theirs); texting mode captures name + phone into inbox/callbacks; widget colour customisation from token palette. Embed snippet shown as copyable text with honest "goes live with your server" label.
9. **Usage & plans** — minutes meter from real call durations in the store, plan tiers using OUR planned pricing (India ₹2,999 capped ~400 min + ₹7–9/min overage; US/UK $79–149; ₹9,999 done-for-you setup; labelled planned/not-on-sale), demo plan switcher, plan-gated sections show upgrade prompt, overage warning state. Deliberate difference: NO silent auto-upgrade billing (recon flagged theirs as a trap); we warn and let the owner choose.
10. **Notifications** — recipients list, per-channel (email/SMS/push) and per-conversation-type toggles, in-app notification feed generated per conversation with summary; actual email/SMS/push labelled VPS phase.
11. **Integrations catalogue** — calendars (Google/Calendly/Acuity/Appointlet/GoHighLevel), 18 CRMs, Zapier, Facebook/Instagram, Yelp, Shopify: cards with status, connect buttons disabled-labelled "Connect in VPS phase"; CRM auto-logging rules UI (match by phone, create if new, filters: exclude spam/hang-ups/no-name) with a simulated log preview computed from real local call data; caller-verification rule shown for commerce lookups.
12. **Voices & languages** — expanded voice picker (generic voice styles mapped to speechSynthesis where available), language settings en/Hindi/Hinglish kept (our edge), Spanish added as greeting option for parity honesty (labelled basic).
13. **Call forwarding setup guide** — carrier-agnostic step guide + launch/test-call checklist (interactive checkboxes), overflow/after-hours-only mode toggle wired into simulator behaviour.
14. **Team users** — local seats list with roles (owner/admin/viewer), add/remove; real login/auth labelled VPS phase.
15. **Quick-start onboarding guide** — checklist tied to real completion state (extends existing setup checklist).
16. **Try-before-signup** — existing auto-play + simulator; add sample-call player cards by scenario using speechSynthesis/text (own scripts, no recordings of theirs).
17. **Human takeover (chat)** — in widget/inbox demo: "Join conversation" switches agent off, join/leave note, hand back to AI. Locally truthful.

### Parked for VPS backend (UI + label only, documented in backend/REPLICA-BACKEND.md)
Real inbound telephony + issued numbers + simultaneous calls; live website/GBP fetching and grounded LLM answering; real SMS/email/push sending; calendar/CRM/Zapier/social/Shopify OAuth + sync; payments, trials, billing, usage enforcement; accounts/auth/multi-tenancy; native mobile apps + push; call recording storage; human warm-transfer audio. Each gets: what it needs, which phase (1–4 per PRODUCT-VISION.md), and the honest in-demo label.

### Skip (9 rows, unchanged)
Their brand/name/logo/copy, testimonials/logos/stats, carrier numbers, licensed voices, Bland internals, proprietary training data, etc. — see features.csv skip rows.

## Data model changes (store v3)
New top-level keys, all defaulted on migration:
- `knowledge`: { sources:[{id,type:'website'|'profile'|'file'|'paste',label,addedAt,lastTrainedAt}], pages:[{id,url,title,enabled}], notes, faqs[] (cap 20), files:[{id,name,size,addedAt,chars}] }
- `scenarios`: [{id,name,brief,questions[],enabled}] (message scenarios)
- `transferScenarios`: [{id,name,numbers[],type:'warm'|'cold'|'waterfall',days[],from,to,collectFirst,enabled}]
- `spam`: { blocked:[], blockTollFree:bool, detectSales:bool }
- `textLinks`: [{id,topic,url}]
- `widget`: { mode:'off'|'chat'|'texting', colour }
- `conversations`: unified inbox entries {id,channel:'call'|'chat'|'text'|'social',...} — call entries derive from existing logs; chat/text/social entries stored here.
- `notifications`: { recipients:[{id,name,email,phone}], channels:{email,sms,push}, types:{...}, feed:[] }
- `plan`: { id:'starter'|'growth'|'scale', region:'IN'|'US', trialEndsAt } + usage derived from call durations (clock-injectable).
- `integrations`: { crmRules:{matchByPhone,createIfNew,excludeSpam,excludeHangups,excludeNoName} } (catalogue itself is static data in code)
- `team`: [{id,name,email,role}]
- `draft`: null | { business snapshot, savedAt } for draft/publish.
- business gains: pronunciation, address, email, overview, serviceAreas[], altGreeting, altGreetingAllDay, disclaimerOn, appointmentMode:'direct'|'link', overflowOnly.

## Migration v2 → v3 (and v1 → v3 via existing v1→v2)
- Deep-validate like v2 loader; on load of v2 store: carry everything, add new keys with seed defaults derived from existing business (e.g. FAQs from existing FAQ data, one default message scenario, one transfer scenario from existing owner number, knowledge notes from existing settings).
- Malformed/corrupt store: reseed + reset banner (existing behaviour), never crash.
- Tests must cover: v2 fixture migrates with data intact; corrupt v3 reseeds; scenario matching; spam rejection uses 0 minutes; waterfall order/attempt recording; usage metering + cap warning; plan gating limits; paste-parser extraction; widget texting capture creates inbox entry; draft publish/discard.

## Build order
1. Store v3 + migration + core logic (parser, scenarios, spam, transfers, usage, gating) with tests.
2. Settings surfaces: knowledge/training, business info+, scenarios, transfers, spam, text-links, notifications, team, integrations, plans/usage, forwarding guide.
3. Simulator wiring: scenario questions, spam personas, transfer types, text-a-link, alt greeting/disclaimer, overflow mode.
4. Inbox unification + widget (chat/texting/takeover) + notification feed.
5. Sales wrapper updates: feature sections in our words, pricing tiers with caps, sample calls; README/DESIGN-BRIEF; features.csv clone column; replica-diff.

## Riskiest parts
1. Scope creep inside one page — keep one primary action per section, collapse secondary panels.
2. Migration correctness — v2 data is real user demo data; fixture tests mandatory.
3. Honesty labelling — every parked feature visibly labelled; no fake "connected" states.
