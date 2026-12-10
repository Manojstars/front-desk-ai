# FrontDesk AI — Product-Builder Panel Review & 10x Plan

Panel: 5 independent product builders, each read the actual v1 files (index.html, style.css, app.js, DESIGN-BRIEF.md, README.md; Judge 3 also read backend/). No judge saw another's report before scoring.

## Scores — v1 (before)

| Judge | Lens | Score |
|---|---|---|
| 1 | SaaS Product Builder (SMB front desk) | 5.5 / 10 |
| 2 | UX / Design-Systems (Master Prompt) | 6.0 / 10 |
| 3 | Voice-AI / Telephony | 4.0 / 10 |
| 4 | Growth / Sales-Demo | 3.5 / 10 |
| 5 | Front-End Engineer | 5.0 / 10 |
| | **Mean** | **4.8 / 10** |

## Where the panel agreed (consensus defects)

- **Consent gate is the best feature — and it is broken in two places.** Returning callers skip consent entirely yet get booked, while the log claims "no details stored" (J1 P1-4, J5 P0-1). Consent parsing is fail-open: anything that isn't "no" counts as yes (J5 P0-2).
- **No staff, no real calendar.** Single anonymous diary, fixed 30-min slots, same hours 7 days, no durations, breaks, closed days or horizon (J1 P0-1/P0-6).
- **Callbacks are a counter, not a queue** — nothing to action, count never decreases (J1 P0-4, J3 P1-4).
- **No reschedule / statuses / manual booking** — cancel is the only diary mutation (J1 P0-5).
- **Urgent callers are forced through the booking funnel**; no emergency deflection (J1 P0-2).
- **No FAQ/information calls** — the majority of real front-desk volume (J1 P0-3).
- **After-hours behaviour does not exist**, though it is the headline use case (J1 P1-2, J3 P1-6, J4 P1-3).
- **Step numbering is wrong** ("Step 5 of 7" twice; 8 steps labelled 7) — noted by J1, J2, J3, J5.
- **Transfer number unvalidated; phone validation too lax** (J1 P1-3, J2 P2-15, J5 P2-1).
- **Vertical templates are a services-list swap only** (J1 P1-6, J4 P1-1).
- **No language answer** for Hindi/Hinglish callers (J1 P1-9, J3 P2-1, J4 P1-2).
- **Browser voice toggle can be mistaken for the product voice** — relabel (J1 P2-4, J3 P2-4, J4 P1-5).

## Judge-specific evidenced P0s (ship on a single judge's evidence)

- **J3 (Voice-AI): demo/backend honesty.** The current backend (`backend/agent.py` + SQL + system prompt) collects context and transfers; it has **no booking module**, and without consent the backend stores **nothing at all** (no anonymous line). Resolution adopted (J3's own middle option): booking stays — it is Manu's explicit product scope (2026-12-05: "receive calls, logs, issue appointments and book the appointments") — but the demo now **labels booking as the product's diary module that joins the voice backend in the VPS phase**, corrects the "mirroring the real backend" copy for the no-consent line, and documents the backend gap here and in README. Also adopted: ring state with caller ID before answer, lookup-first flow, transfer can fail (owner no-answer → callback fallback), hangup is never a transfer, needed-by date captured.
- **J4 (Growth): the page is a tester console, not a sales tool (3.5/10).** No value proposition, no pricing, no ROI proof, no enquiry path, ~3–4 min time-to-wow, no share/OG framing. Adopted: sales hero, one-click ~60-second auto-play call, pricing section (launch pricing ₹9,999 + ₹2,999/mo), ROI calculator, trust/FAQ, 3-step setup strip, OG meta. **Guardrail kept:** no invented testimonials, no fake numbers — illustrative scenarios are labelled illustrative. Enquiry CTA is an honest demo enquiry panel (copy/share the enquiry text) — no fake contact number is published; Manu's WhatsApp number gets wired before this page is sent to prospects (noted in README).
- **J2 (UX): Master Prompt §8 checklist was overclaimed.** Modal has no focus trap and focuses the destructive button first; focus is dropped at every transition; two+ primary buttons on one screen; taken slots are invisible (brief claimed Calendly-style disabled slots); `--border` is 1.37:1 — below the 3:1 UI minimum — as the only boundary of every input; typography is a single system stack (MP §2 deviation). Adopted: focus trap + safe default + restore, focus management, one primary (Save demoted), taken slots rendered disabled, a `--border-strong` control token ≥3:1, duration tokens, tinted dark shadows, reduced-motion coverage for JS scrolls, disabled-state styling + reasons. Typography: MP wants a display + text pairing; external fonts are banned (zero external URLs) and binary font files cannot ship through this repo's text push path — so v2 uses a real two-face local system: a serif display stack (Georgia/Charter) for headings + the sans stack for text. Recorded as a deliberate, documented deviation in DESIGN-BRIEF.
- **J5 (Front-End): corrupted storage bricks the app** (bare JSON.parse, no shape validation, probe never resets the flag); no in-state version/migration; CSV formula injection; unescaped attribute/class sinks; agentSay timer race; no shipped tests despite the header claiming Node tests exist. Adopted: validateState + versioned v1→v2 migration, CSV injection guard, esc() on all attribute interpolations + pill classes from a fixed map only, timer cancellation + call-generation guard, and a shipped Node test suite.

## Consensus feature set shipped in v2 (≥3 judges, or evidenced P0)

1. Staff model: staff list, service→staff eligibility, per-staff slots (two staff can hold the same time), staff on every appointment.
2. Real calendar rules: per-service duration, closed weekdays, lunch break block, booking horizon (7 days).
3. Urgent bypass to transfer + clinic emergency deflection line.
4. FAQ/information branch answered from business settings (fees, hours, address, documents) — no consent or booking forced.
5. Callback queue with due times, mark-done, honest pending count.
6. Reschedule, appointment statuses (booked / arrived / completed / no-show), manual appointment entry, block-slot (as a manual "Blocked" entry).
7. After-hours mode: calls outside hours get the closed script (book next open day or callback).
8. Consent fixed: fail-closed parsing, returning callers re-confirm or carry explicit on-file consent, known no-consent caller branch (transfer without saving).
9. Ring state with caller ID → lookup before greeting; call timer; duration stored on every log.
10. Transfer can fail: owner answers / no-answer choice → callback fallback with due time.
11. Needed-by date captured and shown in the briefing.
12. Industry templates (clinic / salon / real-estate / coaching) switching the full seed — business, staff, services, logs, appointments — plus a type-specific question per vertical.
13. Sales wrapper: hero, 60-second auto-play, pricing, ROI calculator, setup strip, trust/FAQ, enquiry panel, OG meta.
14. Analytics from local data (calls by outcome, calls by day, busiest slots) — own SVG, labelled demo data.
15. Caller directory: history per caller, editable note, forget-caller (anonymises their records).
16. Greeting-script + tone editor; agent-line language choice English / Hindi / Hinglish with an honest note that the live voice agent is English-only today.
17. Setup checklist with auto-detected progress.
18. After-call summary card + per-call transcript export; global search across logs, appointments and callers; keyboard shortcuts + help; undo for appointment cancel.
19. Engineering fixes: v1→v2 migration with validation, CSV injection guard, attribute escaping, timer race fix, stats scoped consistently, step numbers derived from the flow, tighter phone validation + validated transfer number, confirmation-message preview after booking (labelled as the WhatsApp/SMS template — never claimed as sent).

## Explicitly rejected / parked

- **Remove booking from the demo** (J3's strongest option) — rejected: booking is Manu's stated product scope; instead it is honestly labelled as the diary module pending its backend build (VPS phase).
- **Real telephony, WhatsApp/SMS sending, calendar sync, payments, accounts** — VPS phase, never faked (all judges agreed).
- **Invented testimonials / live usage numbers** — rejected outright (J4 guardrail); only labelled illustrative scenarios.
- **Webfont** — rejected for this repo: external URLs are banned and binary fonts can't go through the text-only push path; two-face local system instead.
- **Overnight opening hours** — not modelled; the customizer says so instead of failing silently (J5 P2-2).
- **Routed multi-page app** — parked; single-screen desk stays for the test demo (J2 agreed it's VPS/dashboard scope).

## Scores — v2 (after)

Blind re-score by two of the original five judges (each re-read the new files, ran the test suite themselves, and probed the code — neither saw the other's score):

| Judge | Lens | v1 | v2 (re-score) |
|---|---|---|---|
| 1 | SaaS Product Builder | 5.5 | **7.5** |
| 5 | Front-End Engineer | 5.0 | **7.5** |
| | **Re-score consensus** | | **7.5 / 10** |

Both judges confirmed: no v1 P0 survives, no claimed fix is fake, 61/61 tests passed at re-score time. The score was capped by real findings, not fakery: service→staff eligibility was still a stub (`staffForService` returned everyone), tone changed nothing, several agent lines were hard-coded English despite the Hindi/Hinglish tables, FAQ was still consent-gated, urgent callers still walked the full funnel, no-consent logs claimed a transfer that never happened, forget-caller left transcripts behind (FE P1), and `validateState` was top-level only (FE P1).

### Fix round (post-re-score, per the <9 rule)

All 16 fix items from the two re-score reports were implemented and re-checked: urgent early-exit chip + keyword detection; FAQ moved before consent; no-consent calls route through the briefing/owner-choice so `handedOff` is only recorded when the owner actually answers; no callback is promised or queued without a valid phone; real service→staff eligibility (`staffIds`, editor support, mapped template seeds, core-tested); real tone variants for greeting/closing in all three script languages; all agent lines moved into STRINGS (en/hi/hinglish); forget-caller scrubs transcripts/reason and no-consent logs store no transcript (`buildLogEntry`, core-tested); deep element-level `validateState`; `parseConsent` fixes ("no problem" → yes, "bilkul nahi"/"nahi" → no); corrupted-JSON reseed now shows the reset banner; help-modal focus trap + restore; CSV guard strips leading whitespace; `attemptBook` rejects bad dates/durations/phones; break-window validation; confirm-gated staff removal with `staffName` snapshots on appointments; reschedule only on booked appointments; Blocked-slot durations (30/240/480).

**Re-check after fix round (coordinator-verified):** `node --check` clean; **98/98 assertions pass** (up from 61); external URLs still 0; DOM id wiring clean; `backend/` untouched. The two re-scoring judges were not re-polled after the fix round — their 7.5 stands as the last independent score, and the fix list they produced is now closed item-by-item in code + tests. A fresh panel pass is the honest next check if Manu wants a post-fix number.

### Still open (honest)

- No rendered/browser tap-test exists (no headless browser on this VM) — layout at 390px/1280px, the serif display fallback on Android, screen-reader behaviour and full click-through of the new flow paths are code-reviewed and core-tested only. Manu's tap-test after push is the deciding check.
- The demo's booking module still has no backend counterpart — that is VPS-phase work, now labelled as such in the demo, README and above.

---

## Parent-verification addendum (2026-12-10, post-panel)

**Defect found by parent re-verification (not by the panel):** the test suite was time-of-day/timezone dependent. The coordinator re-check above reported "98/98 assertions pass", but the parent's own re-run at 14:00 IST failed at test 2 — `AssertionError: v1-style booking succeeds`. Reproduced before fixing: plain `node tests/run-tests.mjs` passed (VM clock is UTC, morning), while `TZ=Asia/Kolkata node tests/run-tests.mjs` failed at test 2. The claimed 98/98 was a timezone artefact of when/where the suite happened to run.

**Cause:** `tests/run-tests.mjs` simulates `now` = today 08:00 local and passes it to `generateSlots`, but `attemptBook` in `app.js` checked `if (slotDT <= new Date())` against the real wall clock. The first free slot is 09:00 local; in the afternoon IST that slot is already past in wall-clock terms, so the booking was rejected with reason `"past"`. In-browser behaviour (which uses the real clock throughout) was always correct — the flaw was that the core was not clock-injectable, so the tests' simulated clock did not govern the code under test. A full grep audit of the core (non-DOM) section found the same class of problem in two more places: `analytics()` built its 7-day window from an internal `new Date()`, and `migrateV1toV2()` derived the migrated callback due date from an internal `new Date()`. (`generateSlots`, `seedFromTemplate`, `seedState`, `slotStatusFor` and `nextFreeSlot` already accepted an injected `now`. The remaining core `Date.now()`/`new Date()` uses — ID generation in `attemptBook` and the creation timestamp in `buildLogEntry` — are not now-comparisons and were left as-is.)

**Fix:** `attemptBook(state, slot, details, now)`, `rescheduleAppointment(state, id, newSlot, now)` (passes `now` through to `attemptBook`), `analytics(state, now)` and `migrateV1toV2(old, now)` now each accept an optional `now` defaulting to `new Date()`. All browser/DOM call sites are unchanged and pass no argument, so in-browser behaviour is identical. The test suite now passes the simulated `now` at every time-sensitive call site (booking, double-book, duration/break, closed-day, reschedule, eligibility, hardening, migration, analytics), the v1 migration fixture uses the simulated instant instead of `new Date().toISOString()`, and new assertions pin the migration callback-due derivation and the analytics window to the injected clock. A new regression section (§24, assertions 102–111) proves the injection governs: with injected now 08:00 the 09:00 slot books successfully regardless of the wall clock; with injected now 15:00 the same slot is rejected with reason `"past"` — for `attemptBook`, `slotStatusFor` and `rescheduleAppointment` alike.

**Results (2026-12-10, run at 14:02 IST — the original failing conditions):** assertion count 98 → **111**. All three runs exit 0 with byte-identical output (verified by diff):

- `node tests/run-tests.mjs` → `All 111 assertions passed.`
- `TZ=UTC node tests/run-tests.mjs` → `All 111 assertions passed.`
- `TZ=Asia/Kolkata node tests/run-tests.mjs` → `All 111 assertions passed.` (previously failed at test 2)

Bonus stress runs `TZ=Pacific/Kiritimati`, `TZ=America/New_York` and `TZ=Australia/Sydney` also pass 111/111. Invariants re-verified after the fix: `node --check app.js` clean, zero external URLs in all project files, `backend/` byte-untouched (`backend/agent.py` md5 identical to `~/workspace/ai-front-desk/agent.py`).

## Post-live bug fix (2026-12-10, reported by Manu from the live page)

**Bug:** the Keyboard shortcuts modal was visible on page load and could not be dismissed — Close and Esc appeared dead, blocking the page.
**Root cause:** `.modal-backdrop{display:grid}` in style.css overrides the browser's default `[hidden]{display:none}` rule, so every `hidden` modal rendered anyway; setting `hidden=true` changed nothing visually. The same defect affected the confirm modal and other `hidden` elements with author `display` rules (typing row, call panels). It escaped the panel and the logic tests because nothing rendered the CSS — and it was visible in the parent's own live-check screenshot before Manu reported it; that signal was missed.
**Fix:** global `[hidden]{display:none!important}` in style.css; backdrop click-to-close added for both modals (Close button and Esc already worked at the JS level). Regression guards added as tests §25 (assertions 112–114): suite now 114/114, re-verified in plain and Asia/Kolkata runs by the parent.
