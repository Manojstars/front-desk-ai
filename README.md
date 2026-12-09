# FrontDesk AI

An AI front desk for small businesses — it receives calls, collects the caller's details with consent, books appointments, logs every call, and warm-transfers to the owner with a briefing first.

**This repo is the TEST version.** The web page is a browser-only demo/simulator of the full product flow. The real voice backend (LiveKit Agents + Fish Audio) is bundled in `backend/`, ready for the later VPS deploy.

> **DEMO honesty:** the web demo uses sample data and simulated calls only. There is no real phone call, no real voice agent, and no server. Everything you do in the demo is saved only in your own browser (localStorage).

## Test the demo

Open `index.html` in a browser — or, once pushed, the GitHub Pages URL — then:

1. Press **Simulate incoming call** (the main action).
2. Optionally pick a caller preset first: **New enquiry**, **Urgent issue**, or **Returning caller** (recognised by phone number from the logs).
3. Answer as the caller by typing, or use the quick-reply chips.
4. Give consent, leave a name and a valid phone number, pick a service, say what you have already tried and how urgent it is.
5. Pick a slot from the next 3 days within opening hours — already-booked slots never appear. Booking writes an appointment and a call log.
6. Choose **Transfer me now** to see the owner briefing card (what the owner hears before picking up), or finish with the booking and a callback.
7. Try the failure paths too: decline consent (nothing personal is stored — only an anonymous log line), enter a short phone number (flagged inline), or cancel an appointment in the diary and watch the slot free up.

Also on the page:

- **Business settings** — rename the business, change type (clinic / salon / real estate / coaching / custom), hours, services and the transfer-to number. Saving re-themes the greeting, services and slots everywhere, and persists.
- **Dashboard** — calls today, appointments booked, warm transfers, callbacks pending.
- **Call logs** — search, filter by outcome, expand a row for detail, export CSV or JSON, clear logs (confirm-gated).
- **Appointments** — grouped by day; cancel frees the slot.
- **Reset demo** restores the clearly-labelled sample seed data. A voice toggle can speak the agent's lines with the browser's speech synthesis (off by default).

## Architecture

| Layer | Now (this repo) | Later (VPS deploy) |
|---|---|---|
| Front end | `index.html` + `style.css` + `app.js`, vanilla, no build step, no CDN | Same demo, or a real business dashboard |
| Call handling | Step-by-step simulator in the browser, mirroring the backend's flow | `backend/agent.py` — LiveKit Agents, Fish Audio cloned voice, Deepgram STT via LiveKit Inference |
| Memory | localStorage, mirroring lookup → save (consent-gated) → close | Postgres functions `front_desk_lookup` / `front_desk_save` / `front_desk_close` in `backend/sql/` — the consent gate lives in the database |
| Telephony | Simulated | SIP trunk + number, per `backend/telephony/README.md` |

The demo deliberately mirrors the backend behaviour, including the consent gate: no consent, no stored details.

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
- No recording and no stored notes before the caller consents; the database itself refuses a save without consent.
- Do not point a real business number at the agent until one full test call has passed and the rows it wrote have been checked.

## Files

- `index.html`, `style.css`, `app.js` — the demo (design: `DESIGN-BRIEF.md`)
- `backend/` — the real voice agent: `agent.py`, `pyproject.toml`, `sql/`, `prompts/`, `scripts/`, `telephony/`, `.env.local.example`, `SETUP_CHECKLIST.md`

Planned pricing (not active in this test version): ₹9,999 setup + ₹2,999/month per business.

MIT licensed — see `LICENSE`. © 2026 Manoj Ramamurthy.
