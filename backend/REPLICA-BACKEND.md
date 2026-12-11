# FrontDesk AI — parked backend features (replica build, 2026-12-10)

Clean-room feature-parity build: the browser demo (`index.html` / `style.css` /
`app.js`, store v3) implements everything that can behave truthfully with local
data. Everything below needs telephony, accounts, payments or third-party OAuth,
so the demo ships the UI plus a visible label and **never fakes the external
act**. This file is the contract for building each one for real.

Phases are from `PRODUCT-VISION.md`:

- **Phase 1** — "Talk to the AI" browser call (LiveKit free tier, agent on VPS
  behind Caddy for PQC-hybrid TLS, stock voice first).
- **Phase 2** — real multi-tenant app on the VPS (Postgres, business login,
  dashboard on real data, simulator retained as test mode).
- **Phase 3** — phone numbers per business via a licensed provider
  (India-first: Exotel; US/UK: Plivo/Twilio), real inbound calls, warm transfer.
- **Phase 4** — sell it: onboarding, payments, enquiry/WhatsApp wiring, launch.

Guardrails that apply to every row: secrets only in server env files (never in
code, chat or this repo); the owner's personal mobile is only a transfer target,
never the public number; no recording or stored notes before caller consent;
inbound-only at launch (India outbound calling triggers TRAI 140xx/DLT rules);
no silent auto-upgrade billing — warn and let the owner choose.

| Parked feature | What it needs | Phase | In-demo label today |
|---|---|---|---|
| Real inbound telephony, 24/7 answering in the business name | Licensed provider number + SIP trunk into the LiveKit agent; per-business routing | 3 | "Simulated" pill; DEMO banner; simulator only |
| Multiple simultaneous calls, no busy signal | Provider concurrency + agent worker scaling; queue/overflow policy | 3 | Usage panel note: concurrency arrives with telephony |
| Issued business number with area-code choice | Provider number inventory + KYC/compliance per country | 3 | Forwarding panel: area-code preference saved, "no number is reserved here" |
| Call forwarding (unconditional / conditional / after-hours) | Carrier forwarding to the issued number; per-carrier setup verification | 3 | Own India-first guide + checklist; codes confirmed with carrier, no printed table |
| Warm transfer audio (hold, spoken briefing, accept/decline) | Telephony leg control: hold caller, call owner, bridge on accept | 3 | Briefing card + Owner answers / doesn't answer simulation |
| Cold transfer | Telephony redirect, agent drops off | 3 | Simulated straight-through line + briefing card |
| Waterfall transfer (up to 5 numbers, 30s each) | Sequential dialling with caller check-ins; one attempt per call enforced server-side | 3 | Simulated ring-down with attempt record on the call log |
| Recording stops at handoff; call recording storage | Provider recording controls + object storage + consent gate + retention policy | 3 | Transcript note at handoff; account toggle labelled storage VPS phase |
| Live website / Google Business Profile fetching and retraining | Server fetcher (robots/ToS-aware), page extraction, 24h refresh job, grounded answering (LLM) | 2 | Paste-text parser works locally; "live fetch: VPS phase"; refresh cooldown simulated |
| Training-file parsing (PDF/DOC) | Server document parser + knowledge indexing | 2 | .txt/.md read locally; other types listed, "parsed on the server" |
| Grounded LLM answering from knowledge/FAQs | LLM with retrieval over business knowledge; refusal when ungrounded | 1–2 | Local keyword/FAQ matching in simulator and widget |
| Real SMS (text-a-link, booking link, confirmations, website texting) | SMS provider + DLT/template compliance in India; sender ID | 3 | Simulated text shown in transcript/inbox, "not sent in this demo" |
| Email notifications | Transactional email provider + verified domain | 2 | In-app feed real; sending labelled VPS phase |
| Push notifications + native iOS/Android apps | Mobile apps (or PWA first) + APNs/FCM | 2–4 | Push toggle labelled mobile app / VPS phase; demo is mobile-web |
| Calendar OAuth + sync (Google, Calendly, Acuity, Appointlet, GoHighLevel) | Each provider's OAuth app + verification; two-way slot sync, no double-booking | 2 | Catalogue cards, connect disabled "Connect in VPS phase"; diary is local |
| CRM OAuth + auto-logging (18 CRMs) | Per-CRM OAuth/API, match-by-phone, create-if-new, filters, never overwrite | 2 | Rules UI + simulated log preview from real local calls |
| Zapier triggers via API key | Public API + per-account keys + webhook delivery with retries/idempotency | 2 | Payload preview only, "no key, no send" |
| Facebook Messenger / Instagram DM auto-responder | Meta platform app review; 24h reply-window handling; human takeover | 2–3 | Simulated social sample in inbox; takeover works locally; window state modelled |
| Yelp Request-a-Quote auto-reply | Partner/Zapier route; US-centric, low India priority | 4 | Catalogue card only |
| Shopify order lookup / returns / phone orders | Shopify app + order APIs; caller verification; payment link by text, never card on call | 2–3 | Sample-store verification demo (name alone never verifies); actions labelled |
| Accounts, login, multi-tenancy, team seats enforcement | Auth (http-only sessions), roles owner/admin/viewer, per-business data isolation | 2 | Local seats list; "login: VPS phase" |
| Payments, trials, plan switching, annual billing, usage enforcement | Payment provider (Stripe planned), webhooks as source of truth, minute metering from provider CDRs | 4 | Planned pricing labelled not-on-sale; demo plan switcher; usage from local durations; overage warns, never auto-upgrades |
| SMS compliance verification | Provider/DLT registration flow | 3 | Account note: not verified yet |
| In-admin support chat | Support tooling tied to accounts | 2 | Enquiry panel link note |
| Multi-location / franchise dashboard | Multi-tenant hierarchy, per-location training | 4 | Scale tier by quote in pricing |
| Public demo number to call (try before signup) | A real number routed to a demo business | 3 | Sample-call scripts + auto-played simulated call |
| Real product voices (10+ styles) | TTS/voice-clone provider voices, per-language | 1 | Generic styles mapped to browser speechSynthesis, labelled demo voice |
| Hindi/Hinglish/Spanish live voice | Multilingual STT/TTS in the agent | 1–2 | Script tables shown for review; live voice is English today, Spanish greeting basic |

## Build order reminder

Phase 1 proves a stranger can talk to the agent in the browser. Phase 2 turns
the demo desk into the real multi-tenant app — at that point the store-v3 data
model in `replica/architecture.md` becomes Postgres tables, and the simulator
stays as the test mode. Phase 3 adds numbers and real calls. Phase 4 adds
payments and launch. No parked feature above should be marketed as live before
its phase ships and is verified on a real call/account.
