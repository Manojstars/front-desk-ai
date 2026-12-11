# FrontDesk AI — Complete Product Vision (Manu, 2026-12-10)

Manu's words, structured: *"At the required time we can actually buy an online SIM and also get a license for a SIM card but it should be able to integrate and we should be able to oversee [it via] VPN [VPS] so it will be one place where completely customizable for a business once they have their own login and all the data is there they can just contact and collect the required data and they should also be able to just simulate this via AI as well so AI picking the calls giving them the information and taking the bookings and this all should be able to do in one place from our front desk AI app so this is the complete idea."*

## The idea in one line
One app where a business logs in, customizes everything, and the AI answers their calls, gives information, takes bookings, and collects caller data — all data visible in that one place. Plus a simulator so they can test/try the AI before and after going live.

## Pillars
1. **One place, own login** — each business has its own account/login; all their data (calls, bookings, callers, callbacks) lives in their workspace.
2. **Completely customizable** — business name, hours, services, staff, greeting/tone, FAQs, booking rules (demo v2 already models all of this).
3. **AI picks the calls** — voice agent answers in the business's name, gives information (FAQ branch), collects required data (name, phone, reason, urgency, consent), takes bookings into the diary, warm-transfers or queues callbacks when needed.
4. **Phone connectivity, integrated** — a number per business that rings the AI. Manu's route: online SIM / licensed SIM integrated and overseen from our VPS. (See honest note below.)
5. **Overseen from our VPS** — agent, database, dashboard backend hosted on the HosterDaddy VPS (cotax), behind Caddy (TLS 1.3 X25519MLKEM768 hybrid PQC per standing rule).
6. **Simulate via AI** — the simulator stays: prospects try before buying; businesses test their own setup after customizing.

## Honest note on SIM + license (one pushback, recorded 2026-12-10)
A physical/online SIM lives in a phone or GSM gateway; plugging it into a cloud AI reliably for many businesses is fragile (one call at a time per SIM, hardware uptime, carrier ToS). Getting our own telecom license in India (DoT VNO/OSP route) is a heavy, slow, capital process — a scale-stage move, not a launch move.
The industry-standard equivalent that gives the same result: **virtual numbers from a licensed provider** (Exotel / Plivo / Twilio hold the licenses; we integrate via API/SIP). Each business gets its own number, calls route straight into our AI on the VPS, everything logs into their dashboard. A business that wants to keep its existing shop number simply forwards it to ours. If volume later justifies it, the license conversation can reopen with revenue behind it.

## Build phases
- **Phase 1 — Talk to the AI (browser call):** "Talk to the AI" button on the demo page; LiveKit free tier (1,000 min), agent on VPS behind Caddy, stock voice first, Fish clone later. Proof a stranger can call and book by voice.
- **Phase 2 — Real app, one place:** backend on VPS (Postgres), business login (multi-tenant), dashboard wired to real data, customization saved per business, browser calls per business, simulator retained as test mode.
- **Phase 3 — Phone numbers:** provider integration (India-first: Exotel; US/UK: Plivo/Twilio), one number per business, AI answers real calls, bookings/logs/callbacks flow into the dashboard, warm transfer to owner.
- **Phase 4 — Sell it:** onboarding flow, payments (planned ₹9,999 setup + ₹2,999/mo), enquiry/WhatsApp wiring, launch.

## Already true today
- Demo v2 live (customization, simulator, bookings, logs, callbacks, directory, analytics, templates) — the Phase 2 UI in embryo.
- Backend scaffold (LiveKit agent + Postgres caller memory + consent gate) in `backend/`.
- VPS live: Docker, key-only SSH, Tailscale. Next infra: Postgres, Caddy, backups.
- Open decisions: callers India vs US/UK (picks Phase 3 provider); Fish voice clone (Manu's 5-min step, not blocking Phase 1); WhatsApp number for enquiry panel.
