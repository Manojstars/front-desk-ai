# Setup Checklist — in order, one step at a time

Only **Step A** needs you right now. Everything after that, Krishna does with you watching.

## ☐ Step A — Fish Audio: your voice + key (~5 min, free) — YOUR MOVE
1. Go to **fish.audio** → make an account.
2. **Create Voice → Instant Voice Clone** — record/upload **30 seconds** of your clean voice (10s minimum, 30 is the sweet spot). Play it back — it should sound like you.
3. Open the voice, copy its **ID** → that's `FISH_VOICE_ID`.
4. ⚠️ The bit nobody guesses: top-left workspace picker → switch **Creative → Developer**. Then **API Keys → Create API Key**. Copy it once (you can't see it again) → that's `FISH_API_KEY`.
5. Put both into `~/workspace/ai-front-desk/.env.local` yourself (copy `.env.local.example` first) — **don't paste them in chat**. Just tell Krishna "Fish done".

## ☐ Step B — Database (Krishna guides, 2 pastes, ~3 min)
1. Supabase → New project, name it `AI Front Desk` (free).
2. SQL Editor → paste `sql/01_create_tables.sql` → Run → expect *Success*, 3 empty tables.
3. New query → paste `sql/02_create_functions.sql` → Run → expect *Success*.
4. Project Settings → Database → copy the connection string (URI) into `.env.local` as `DATABASE_URL` (fill the password placeholder with the DB password you set at project creation — in the file, not in chat).
5. Also fill in `.env.local`: `BUSINESS_NAME` (the name callers hear — what business is this line for?) and `OWNER_PHONE` = your mobile in `+91…` format (transfer target only).
6. Krishna runs `scripts/test_db.py` with you → unknown number becomes known, consent gate refuses a no-consent save.

## ☐ Step C — LiveKit (free, ~5 min)
1. Sign up at livekit.io (Cloud) → create a project.
2. Krishna installs the LiveKit CLI here and runs `lk cloud auth` — you approve the link it shows.
3. Free plan gives 1,000 agent minutes + 1 free US number for the first voice test.

## ☐ Step D — Voice test (no phone number needed yet)
Krishna runs the agent in dev, you call the LiveKit test number → **you should hear your own cloned voice answer.** Lookup/memory already wired, so a second call greets you by name.

## ☐ Step E — Real number + transfer (DECISION + small spend)
**Decide first: who calls this line — India, or US/UK?** That picks the carrier/number (see README). Then, together, live:
Twilio (or Plivo) number → SIP trunk → LiveKit inbound trunk + dispatch rule (`front-desk`) → outbound trunk for transfers → one real end-to-end test call → check the tracker rows → only then `lk agent create` to go live.

---
**Total new signups: 3** (Fish Audio, Supabase project in your existing account, LiveKit) — done one at a time, not six at once.
**Total spend to first test call: ₹0.** First spend is the phone number in Step E (~$1/mo US, or India pricing TBD by carrier).
