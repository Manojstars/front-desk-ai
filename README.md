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
