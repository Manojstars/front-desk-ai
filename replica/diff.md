# Replica diff — FrontDesk AI vs original (replica-diff, 2026-12-10)

Clean-room comparison from recon.md/features.csv only. The original was not
loaded, screenshotted or tested in this stage.

## Feature parity score

Computed with the skill's own `parity.py` on `features.csv` (must=3,
should=2, could=1, partial=half, skip excluded), after the QA claim audit
below. Manual recomputation agrees: 116.5 / 191 weighted points.

**Parity: 61.0 / 100** (builder claimed 67.5 before audit)

| priority | yes | partial | no | total |
| --- | --- | --- | --- | --- |
| must | 6 | 32 | 0 | 38 |
| should | 12 | 19 | 0 | 31 |
| could | 0 | 15 | 0 | 15 |
| skip (excluded) | — | — | — | 9 |

84 rows counted; 18 yes / 66 partial / 0 no / 9 skip. Zero "no" is real but
flattering: every partial is UI + truthful local simulation with the external
act (telephony, SMS/email/push, OAuth, payments, live fetching, native apps)
parked and labelled VPS phase. As a *product* a user cannot yet do the core
job — receive a real call — so the score describes demo-surface parity, not
product parity.

Weakest areas (parity.py, weakest first): voice agent 50.0, call handling
50.0, scheduling 50.0, mobile 50.0, account 50.0, support 50.0, marketing
50.0, billing 56.7, integrations 56.7, training 59.4, spam 61.1, telephony
62.5, transfers 63.9, onboarding 64.3, notifications 64.3, commerce 66.7,
channels 73.3, conversations 75.0, agent settings 77.8.

## Claim audit (features.csv clone column)

Audited all 29 builder "yes" rows against code/UI, plus 20+ "partial" rows
(simultaneous-calls label, auto-training paste parser, pages/refresh, 10 voice
styles, bilingual/Spanish, booking link, diary booking, calendar/CRM/Zapier
catalogue — CRM list verified at 18 — warm/cold/waterfall, spam detection,
text-a-link, summary/transcript/recording label, notifications, forwarding,
area-code preference, usage/overage/trial/annual, website texting, native-app
absence, training files, social sample, Yelp/Shopify cards, team/account,
sample calls, industry templates, multi-location/agency/white-glove/support
copy). Partial claims held up: each has the UI/simulation claimed and a
visible VPS-phase label; none fakes the external act.

**11 "yes" claims downgraded to "partial"** (notes appended in the CSV):
business information editor (no primary-phone editor; parsed phone dropped),
knowledge notes (no script-stripping; simulator doesn't quote notes), agent
name/greeting/tone (agent name never used), message scenarios (fixed
questions, brief is matching-only), fallback message (no reason question),
draft/publish (subset snapshot), AI-suggested brief (local template),
carrier-by-carrier forwarding (generic guide), plan-gated UI (editors not
locked), ask/spell toggles (ask-name ignored in booking), collect-email +
per-calendar switches (no per-calendar switches). Must-haves done fell
11 → 6; score 67.5 → 61.0. That is the honest number.

Migration/corrupt-store verified with QA's own fixtures: v2 store in
localStorage migrates on boot (business/logs/theme preserved, banner shown),
v1→v2→v3 chain, corrupt JSON reseeds, bad-shape v2 reseeds, and — after fix
B01 — partial/corrupt v3 shapes repair or reseed instead of crashing.

## Layout screenshot diff

Not possible and not faked: QA has no live browser, and there are no original
screenshots in `replica/screens/` (recon was public-text only, clean-room).
No layout score is claimed. Rendered layout at 1440×900 / 390×844 and a
screen-reader pass remain Manu's tap-test.

## Missing / partial, in build order

Browser-buildable first (no backend needed):
1. Primary-phone field + apply parsed phone; agent name actually spoken in
   greeting/disclosure; ask-name honoured in booking flow.
2. Fallback message asks the reason; free-text no-match routes to fallback;
   scenario flow skips already-volunteered info.
3. Draft snapshot covers all business fields (or publish merges); unpublished
   warning on template switch/reset.
4. Overnight transfer windows; single-word FAQ matching; reschedule guard for
   cancelled; texting double-submit guard; `.field-row` mobile collapse;
   inbox "showing N of M".
5. Per-calendar switches UI (once calendars exist), locked-section gating
   states, carrier-specific India forwarding guides (own research/writing),
   industry landing pages in our words.

Then VPS phase (backend/telephony/accounts/payments, per
`backend/REPLICA-BACKEND.md` phases 1–4):
6. Real inbound telephony: issued numbers, forwarding, simultaneous calls,
   recording + storage, warm/cold/waterfall audio, spam enforcement.
7. Live training fetch (website/Google profile), grounded LLM answering,
   real voices, Hindi/Hinglish/Spanish live answering.
8. Real SMS/email/push sending; website-texting SMS thread; social/Yelp/
   Shopify connections; calendar/CRM/Zapier OAuth + sync.
9. Accounts/auth/multi-tenancy, team logins, billing/trial/usage enforcement,
   native apps + push, support chat.

## Behaviour differences (original → clone, fix or keep)

| flow | original | clone | verdict |
| --- | --- | --- | --- |
| F15 overage | warning emails, then silent auto-upgrade until manually downgraded | warn-first, overage priced ₹7–9/min, owner chooses; never auto-upgrades | **Keep** — deliberate differentiator, stated in UI |
| F02 language | English/Spanish every plan | English + Hindi/Hinglish scripts (not live, labelled), basic Spanish greeting | **Keep** — India-first edge; honesty copy fixed in QA (B06) |
| F02–F04 consent | no public evidence of a consent gate | consent asked before saving; decline = anonymous help, nothing stored | **Keep** — our trust feature; leaks fixed B05 |
| F03/F06 follow-up | message + notification | message + callback queue with due times + notifications | **Keep** — ahead of original |
| F04 booking | external calendar (Scale+), link on entry tier | native diary with staff/durations/eligibility, link mode switch | **Keep** diary; calendar sync is VPS phase |
| F01 training | auto-train from Google profile/website in ~5 min | paste-text parser + review/apply; live fetch labelled VPS | **Fix** in VPS phase — their headline simplicity is our biggest gap |
| F05 link mode, no link saved | agent takes a message | falls back to sample booking URL | **Fix** (browser-buildable) |
| F15 metering | 60-second increments rounded up per call | total seconds ceil to minutes | **Keep for now**, decide at billing build; state it in pricing then |
| F03 scenarios | conversational brief gathering, skips volunteered info | fixed question list per scenario | **Fix** (browser + LLM phase) |
| Pricing | $49/$149/$299, entry tier cannot book/transfer | planned ₹2,999 capped ~400 min, booking/transfer in base story, $79–149 US/UK | **Keep** — India-first, planned/not-on-sale labelled |
| F13 analytics | none found publicly beyond usage | analytics + ROI estimator from demo data | **Keep** — ahead, labelled demo data |

## Verdict

**Not shippable** — by the skill's own rule: 32 of 38 must-haves are partial
(not done) and the score is 61.0, below the 80 shippable bar. No open S1/S2
after QA fixes, but must-have parity is not there because the backend half
(telephony, live training, sending, OAuth, billing, apps) is parked by
design. Calling this "shippable" or "better than the original" would inflate
a browser demo into a product claim.

Honest sub-verdict: as a **labelled browser demo** it is in good shape —
every parked feature says so in place, nothing fakes a connection/send/number,
sample data is labelled, 224 logic assertions + 15 DOM flows pass, and the
S1/S2 bugs QA reproduced are fixed with regression tests. What stands between
here and shippable is not demo polish; it is the VPS backend phases, starting
with real telephony and live training. Rendered tap-test (390px/desktop,
screen reader) is still owed before any public demo link is shared.
