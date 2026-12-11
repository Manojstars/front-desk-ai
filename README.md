# FrontDesk AI

An AI front desk for small businesses — it receives calls, collects the caller's details with consent, books appointments, logs every call, queues callbacks, and warm-transfers to the owner with a briefing first.

**This repo is the TEST version.** The web page is a browser-only demo/simulator of the full product flow. The real voice backend (LiveKit Agents + Fish Audio) is bundled in `backend/`, ready for the later VPS deploy.

> **DEMO honesty:** the web demo uses sample data and simulated calls only. There is no real phone call, no real voice agent, and no server. Everything you do in the demo is saved only in your own browser (localStorage).

## What's new in v2 (the "10x" version)

- **Real diary rules:** staff members, per-service durations, closed weekdays, a daily break, and a 3/7/14-day booking window. Two staff can hold the same time; the same staff member cannot be double-booked. Taken and past slots are shown disabled, not hidden.
- **Ring state with caller ID:** a call rings first; the caller is looked up when you answer, before the greeting. Returning callers re-confirm consent; a caller who previously said "don't save my details" is transferred without anything being saved.
- **Intent before consent (new callers):** an unknown caller is asked what they need first. A pure question (FAQ) is answered with **no consent asked and nothing saved**. Only booking or speak-to-team intents go through the consent step. An **urgent chip / urgent words at the intent step** jump straight to name → phone → owner briefing, skipping the rest of the flow.
- **Honest no-consent transfers:** declining consent no longer auto-marks a transfer. The caller is briefed to the owner as "Anonymous caller — consent declined, no details"; the log records a transfer only if the owner actually answers. If the owner doesn't answer and there is no usable number, no callback is promised or queued — the agent says so and invites a call during opening hours.
- **Real service→staff eligibility:** each service can name its eligible staff (empty = everyone), e.g. Vaccination → the nurse, Bridal package → the senior stylist. Ineligible staff are never offered and the booking core rejects them.
- **Real tone:** Warm / Professional / Brief genuinely change the greeting and closing lines in all three script languages (English, Hindi, Hinglish) — pick a tone in Business settings and the next call sounds different.
- **Fail-closed consent:** only an explicit yes counts. Anything unclear is re-asked once, then treated as no.
- **More call types:** booking, FAQ/information calls (fees, hours, address, documents — answered from your settings, no personal details required), urgent bypass straight to transfer, after-hours mode with a closed script, and a clinic-only emergency line (call 112).
- **Transfer can fail:** choose "Owner answers" (transferred) or "Owner doesn't answer" (callback promised, due in 2 hours, added to the callback queue).
- **Callback queue:** due times, overdue highlighting, mark-done, and manual add. The pending stat counts open callbacks only.
- **Diary actions:** reschedule (with an inline slot picker), cancel with a 5-second undo, statuses (Booked / Arrived / Completed / No-show), manual add, and block-a-slot entries.
- **Industry templates:** clinic, salon, real-estate and coaching each load a full sample business (staff, services with durations, sample logs, appointments, a callback) plus a type-specific question in the simulator (preferred stylist / locality + budget / batch preference).
- **Caller directory:** visit counts, full history per caller, an editable internal note, and a Forget-caller erasure action (anonymises logs, removes appointments and the directory entry).
- **Analytics, ROI estimator, setup checklist, global search, keyboard shortcuts** — all computed from the demo's own local data and labelled as such.
- **Sales wrapper:** hero with a one-click ~60-second auto-played call, planned launch pricing, a 3-step setup strip, an honest FAQ, and an enquiry panel that prepares (copies/shares) your enquiry text.
- **Script languages:** agent lines in English / Hindi / Hinglish. Honest note: the live voice agent answers in English today; the Hindi/Hinglish scripts are shown for review.

## Test the demo

Open `index.html` in a browser — or the GitHub Pages URL once pushed — then:

1. Press **Watch a 60-second call** to see a full booking call play out automatically (use **Stop auto-play** any time), or press **Simulate incoming call** and answer the ring.
2. Optionally pick a caller preset first: **New enquiry**, **Urgent issue**, **Returning caller** (recognised by phone number), or **Just asking** (FAQ path).
3. Answer as the caller by typing, or use the quick-reply chips. Try saying something unclear at the consent question — the agent re-asks once, then treats it as no.
4. Book through the flow: name → phone (pre-filled from caller ID) → service → staff → type-specific question → what you've tried → urgency and needed-by → slot picker (taken slots are disabled and labelled) → read-back confirmation → booking, with a WhatsApp/SMS confirmation **preview** (labelled not sent).
5. Choose **Transfer me now** to see the owner briefing, then **Owner answers** or **Owner doesn't answer**.
6. Try the toggles: **Simulate after-hours call**, the script-language selector, and each business template.
7. Work the desk: mark a callback done, reschedule and cancel (undo) an appointment, forget a caller, search from the top bar, press **?** for keyboard shortcuts.
8. Failure paths: decline consent (only an anonymous log line), enter a bad phone number (flagged inline), save an invalid transfer number (save is blocked).

Also on the page: **Business settings** (staff and service editors with durations, closed days, break, fees/address/documents used by the FAQ branch, greeting and tone, transfer number — validated), **Call logs** (search, outcome filter including "Information given", expand for duration/staff/needed-by, per-call transcript .txt download, export of the *currently filtered* rows, clear with a count), and a **Reset demo** that restores the current template's sample data.

### Data and migration

- v2 stores under the localStorage key `frontdesk-ai-v2` with `state.version = 2` and shape validation on load.
- If only v1 data (`frontdesk-ai-v1`) exists, it is migrated: business, logs and appointments carry over; service durations default to 30 minutes; open callbacks are derived from logs with outcome "callback" (due tomorrow 10:00) and the caller directory from consented logs. Malformed data never crashes the demo — it reseeds and shows a "saved data was unreadable, demo reset" banner, distinct from the storage-unavailable banner.

### Automated tests

```bash
node --check app.js
node tests/run-tests.mjs   # 98 assertions: booking rules, eligibility, consent (incl. Hindi negatives and "no problem"), phones, CSV guard (incl. space-prefixed formulas), deep state validation, migration, analytics, ROI, directory, escaping, no-consent log hygiene
```

## Architecture

| Layer | Now (this repo) | Later (VPS deploy) |
|---|---|---|
| Front end | `index.html` + `style.css` + `app.js`, vanilla, no build step, zero external URLs | Same demo, or a real business dashboard |
| Call handling | Step-by-step simulator in the browser | `backend/agent.py` — LiveKit Agents, Fish Audio cloned voice, Deepgram STT via LiveKit Inference |
| Booking | FrontDesk AI's **diary module running in the browser** for this demo | Joins the voice backend in the VPS phase — the current backend has **no booking module yet** |
| Memory | localStorage, lookup → save (consent-gated) → close | Postgres functions `front_desk_lookup` / `front_desk_save` / `front_desk_close` in `backend/sql/` |
| Telephony | Simulated | SIP trunk + number, per `backend/telephony/README.md` |

Honesty notes:

- **No-consent behaviour differs by design:** in this demo, a no-consent call appears as an anonymous line in the diary. The current voice backend stores **nothing at all** without consent — see `PANEL-REVIEW.md`.
- **Enquiry TODO:** the enquiry panel only prepares the enquiry text (copy/share). Manu's WhatsApp number must be connected before this page is sent to prospects — no fake contact number is published.
- Confirmations are **previews** of the WhatsApp/SMS template. Nothing is sent in the demo.

## Run the real backend (later, on the VPS)

Full checklist: `backend/SETUP_CHECKLIST.md`. In short:

```bash
cd backend
cp .env.local.example .env.local   # fill it in yourself — never paste keys in chat
uv sync
uv run python scripts/test_db.py +91<your-test-number>
uv run python agent.py dev
```

## Safety rules

- Keys only in `.env.local` (gitignored). Never in code, never in a prompt, never in chat.
- The owner's personal mobile is only the **warm-transfer target** (`OWNER_PHONE`) — never the public business number.
- No recording and no stored notes before the caller consents.
- Do not point a real business number at the agent until one full test call has passed and the rows it wrote have been checked.

## Files

- `index.html`, `style.css`, `app.js` — the demo (design: `DESIGN-BRIEF.md`; panel spec: `PANEL-REVIEW.md`)
- `tests/run-tests.mjs` — Node test suite for the pure core in `app.js`
- `backend/` — the real voice agent: `agent.py`, `pyproject.toml`, `sql/`, `prompts/`, `scripts/`, `telephony/`, `.env.local.example`, `SETUP_CHECKLIST.md`

Planned launch pricing (not active in this test version): ₹9,999 one-time setup + ₹2,999/month per business.

MIT licensed — see `LICENSE`. © 2026 Manoj Ramamurthy.

## What's new in v3 (feature-parity build, 2026-12-10)

Built clean-room from a feature map of the reference product (`replica/`):
everything that can behave truthfully in the browser is real; everything that
needs telephony, accounts, payments or third-party OAuth has UI plus a visible
"VPS phase" label and is documented in `backend/REPLICA-BACKEND.md`. Nothing is
faked — no pretend connections, sent messages, fetched websites or phone numbers.

- **Knowledge and training:** paste website/profile text and the demo parses it
  locally (name, phone, email, hours, services, FAQs, pages), shows a review,
  then applies. Training sources with a real 24-hour refresh rule, per-page
  on/off toggles (up to 200), knowledge notes, custom FAQs (up to 20), and
  training files (.txt/.md read locally; other types listed for server parsing).
  Live website/profile fetching is labelled VPS phase.
- **Business settings+:** pronunciation, email, overview, service areas,
  alternate after-hours/holiday greeting (+ all-day), AI disclaimer line,
  agent name, 10 voice styles on the browser voice, ask-name/spell-name/
  collect-email toggles, per-day hours, and draft settings with explicit
  Publish and an unpublished-changes warning.
- **Message scenarios:** plain-language briefs with questions to ask, plan
  limits (2/5/unlimited) with counter and upgrade banner, a local
  "suggest a brief" generator, and simulator matching — "Leave a message"
  asks the scenario's questions and queues a callback. Text-a-link topics
  text a simulated link during calls; appointment mode is direct diary
  booking or a texted booking link.
- **Transfers and spam:** up to 20 transfer scenarios (warm/cold/waterfall up
  to 5 numbers, availability schedule, collect-info-first), simulated in
  calls with attempts recorded on the log. Blocked numbers and toll-free
  callers are rejected before answering with no minutes used; sales pitches
  are politely ended and tagged SPAM, with no contact created.
- **One inbox:** calls, website chats, texts and simulated social in one
  list with channel/search/spam filters, summaries and transcripts, and
  human takeover (join/leave/hand back — the AI pauses). The website widget
  on this page chats from your knowledge or captures name+number for texting
  (one mode at a time, colour customisable); the embed snippet is labelled
  VPS phase.
- **Usage, plans, notifications:** minutes metered from real demo call
  durations, planned tiers (India Starter ₹2,999/mo capped ~400 min +
  ₹7–9/min overage, US/UK $79–149/mo, ₹9,999 done-for-you setup, annual
  2-months-free, 7-day trial planned — all not on sale), demo plan switcher
  with real gating, and a warn-first overage policy: **your plan never
  upgrades itself silently**. Notification recipients, channel/type switches
  and a real in-app feed; email/SMS/push sending is VPS phase.
- **Integrations, forwarding, team:** calendar/CRM/channel catalogue (18
  CRMs) with connect buttons honestly disabled, CRM auto-logging rules with a
  simulated preview from your real demo calls, automation payload preview,
  sample-store order verification (name alone never verifies), an India-first
  call-forwarding guide with launch checklist and overflow mode, team seats
  with roles, account settings, a quick-start guide tied to real completion,
  and sample-call scripts. Spanish basic greeting added; Hindi/Hinglish stay.

### Data and migration (v3)

- v3 stores under `frontdesk-ai-v3` (`state.version = 3`) with deep validation.
- Existing v2 data migrates in place (business, logs, appointments, callbacks
  and callers preserved; new sections seeded from your business) with an
  "upgraded" banner; v1 data chains v1→v2→v3. Corrupt data reseeds with the
  reset banner and never crashes the demo.

### Automated tests (v3)

```bash
node --check app.js
node tests/run-tests.mjs          # 204 assertions
TZ=UTC node tests/run-tests.mjs
TZ=Asia/Kolkata node tests/run-tests.mjs
```

Coverage adds: v2→v3/v1→v3 migration and corrupt-v3 rejection, paste parser,
24h refresh rule, scenario/link/FAQ matching, spam rejection at 0 minutes,
waterfall order/attempts, usage metering + cap warning, plan gating, CRM
preview rules, widget answer/texting capture, unified inbox filters,
notification feed, draft publish/discard, alt greeting + disclaimer,
overflow decision, order verification, Meta 24h window, per-day hours.
