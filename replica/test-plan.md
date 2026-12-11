# Replica test plan + run record — FrontDesk AI v3 (replica-test, 2026-12-10)

Method (no live browser available to QA): logic suite `tests/run-tests.mjs`
(clock-injectable core), a Node DOM-shim harness booting the real `app.js`
against stub elements built from the real `index.html` ids (init, migration,
blocked-caller, widget, and 15 end-to-end simulator flows driven through the
actual handlers/chips), plus static checks (duplicate ids, JS `$("id")` refs,
labels, `[hidden]` rule, aria attributes, media queries, external-URL and
reference-brand greps). The original product was not loaded or tested.

Run summary:
- Logic suite: **224 assertions, all pass** — plain, `TZ=UTC`,
  `TZ=Asia/Kolkata`, `TZ=America/New_York` (204 builder assertions + 20 QA
  regressions added this stage).
- DOM-shim probes: 21 checks — 14 pass after fixes; 7 remaining are known
  S3/keep items listed in `bugs.md` (agent name unused, overnight transfer
  window, single-word FAQ match, training phone dropped, per-call minute
  rounding = deliberate difference, disabled scenarios count toward limit,
  Meta window from conversation start).
- DOM-shim flows: **15/15 pass** (F02, F03, F04-to-slot-picker, F05, F06 ×2,
  consent-declined, F08 sales, F10 ×2, F01/F14 training, draft publish,
  scenario gate, F12 order verification, end-call-early).
- Static: 294 ids, 0 duplicates; every JS id ref exists in HTML or is created
  dynamically; all inputs labelled (for= or wrapping label); 0 buttons without
  type; `[hidden]{display:none!important}` present; zero external URLs; zero
  reference-brand strings in app files; no emoji; no `.env.local`.
- NOT verified (needs rendered browser / Manu tap-test): layout at 390px and
  desktop, screen-reader pass, real speechSynthesis voices, clipboard/share,
  FileReader upload, focus visibility, toast/mobile-CTA overlap.

Status key: PASS = run and passed · FIXED = failed, fixed, regression test
kept · PARTIAL = logic verified, rendered/external part unverified ·
NOT RUN = cannot run without browser/backend (reason given).

## F01 Owner signs up and goes live
- F01-H1 Paste profile text → review → apply updates business, FAQs, source list. PASS (DOM flow)
- F01-H2 Quick-start checklist ticks from real state. PASS (core test 201)
- F01-H3 Forwarding guide + launch checklist checkboxes persist. PARTIAL (render code read; checkbox DOM not driven)
- F01-E1 Empty/garbage paste invents nothing. PASS (core: parser empty text)
- F01-E2 Very long paste (8000-char cap), emoji/accents in text. PARTIAL (maxlength in HTML; parser regex read, not fuzzed)
- F01-N1 Add website source: saved + labelled, nothing fetched. PASS (code + copy audit; zero external URLs)
- F01-N2 Real signup/number issuance/forwarding. NOT RUN (VPS phase, labelled)

## F02 Caller asks a question
- F02-H1 FAQ intent → fees answer → text-a-link simulated → info log. PASS (DOM flow)
- F02-H2 Custom FAQ matching in simulator/widget. PASS (core 28/32); single-word query FAILS (S3, bugs.md B10)
- F02-E1 After-hours alternate greeting + disclaimer. PASS (core 193)
- F02-E2 Hindi/Hinglish/Spanish scripts. PARTIAL (strings present + tested; rendered/voice unverified; Spanish is greeting-level, labelled basic)
- F02-N1 Unknown question: agent says it does not know, offers callback path (widget). PASS (core widgetAnswer fallback)

## F03 Caller leaves a message
- F03-H1 Scenario match → questions → message log + callback + notification. PASS (DOM flow)
- F03-H2 Free-text intent matching a scenario. PASS (core 28)
- F03-E1 No scenario matches → fallback standard message. FAIL→known gap (S3 B14: no reason question; free-text no-match does not route to fallback; claim downgraded)
- F03-E2 Scenario plan limit 2/5/unlimited + gate note. PASS (core 170–171 + DOM gate flow)
- F03-N1 Consent declined mid-scenario: no personal data stored. PASS (core QA 211; DOM consent flow)

## F04 Caller books (direct)
- F04-H1 Booking flow reaches slot picker with free/taken/past states. PASS (DOM flow; slot click itself is innerHTML in shim — booking write covered by core attemptBook tests 1–9, 21, 24)
- F04-H2 No double-booking same staff; parallel staff allowed; eligibility enforced. PASS (core 3–8, 67–70)
- F04-E1 Closed day / break / duration edges; per-day hours override. PASS (core 9–14, 202–203)
- F04-E2 DST horizon dates (America/New_York spring/fall). PASS (probe: consecutive dates, no skip/dup)
- F04-E3 Reschedule frees old slot; past-slot reschedule rejected under injected clock. PASS (core 16–19, 24)
- F04-N1 Invalid date/duration/phone rejected with reasons. PASS (core 86–89)
- F04-N2 Reschedule a cancelled appointment. FAIL (S3 B12: resurrects as booked; UI does not offer it)

## F05 Caller books via link
- F05-H1 Link mode: simulated booking-link text, inbox record, no diary booking. PASS (DOM flow)
- F05-E1 Link mode with booking link deleted: falls back to sample URL. PARTIAL (code read; original takes a message instead — noted in diff.md)
- F05-N1 Agent claims text sent. FIXED (B06 honesty wording + regression test)

## F06 Warm transfer
- F06-H1 Briefing card → owner answers → transferred log + attempt recorded. PASS (DOM flow)
- F06-H2 Owner no-answer → callback promised + queue entry. PASS (DOM flow)
- F06-E1 Consent declined → anonymous briefing, no details. PASS (DOM flow)
- F06-E2 Known no-consent caller → transfer without notes. PARTIAL (code path read; persona DOM not driven)
- F06-N1 Transfer outside scenario schedule: scenario not picked. PASS (core 30 availability)

## F07 Waterfall transfer
- F07-H1 Ordered attempts, stop at answer, 30s rings, attempts recorded. PASS (core 30; DOM ring-down read, not driven)
- F07-E1 All numbers no-answer → message/callback offer. PARTIAL (core plan + ownerNoAnswer code read)
- F07-N1 Waterfall on starter plan. FIXED (B08: pick + form gated; regression test)
- F07-N2 Overnight availability window (22:00–06:00). FAIL (S3 B09: never available)

## F08 Spam/sales call
- F08-H1 Blocked number rejected at ring, 0 minutes, spam-tagged log. FIXED (B02 crash; DOM probe passes)
- F08-H2 Toll-free blocked when toggle on; allowed when off. PASS (core 29 + DOM probe)
- F08-H3 Sales pitch politely ended, SPAM tag, no contact created. PASS (DOM flow)
- F08-E1 Auto-play must not answer a rejected call. FIXED (B03; regression test)
- F08-N1 Spam minutes excluded from usage; spam notifications off by default. PASS (core 168, 187)

## F09 Website visitor chat
- F09-H1 Widget answers fees/hours from knowledge, no contact details, conversation in inbox. PASS (DOM probe + core 176–177)
- F09-H2 Human takeover: join pauses AI, hand back resumes. PARTIAL (core state + render code read; inbox button DOM not driven in shim)
- F09-E1 Widget off/chat/texting single mode + colour customisation. PARTIAL (render code read; rendered colours unverified)

## F10 Website visitor texting
- F10-H1 Name+phone capture → inbox conversation + callback. PASS (DOM flow)
- F10-N1 Bad phone rejected. PASS (core 181)
- F10-N2 Texting gated on starter; downgrade switches widget back to chat. PASS (DOM flow + B08 fix)
- F10-E1 Double submit creates duplicates. FAIL (S3 B13, core probe)

## F11 Social/Yelp lead
- F11-H1 Simulated social sample in unified inbox with channel badge + 24h window state. PASS (seed + core 199–200; window measured from conversation start — S4)
- F11-N1 Real Meta/Yelp connection. NOT RUN (VPS phase; cards disabled-labelled, copy audited)

## F12 Shopify caller
- F12-H1 Order lookup verifies by phone/email/PIN. PASS (core 197 + DOM flow)
- F12-N1 Name alone never verifies; wrong order number fails. PASS (core 198 + DOM flow)
- F12-N2 Returns/cancel/phone-order actions. NOT RUN (pattern stated in UI only; VPS phase, labelled)

## F13 Owner reviews and follows up
- F13-H1 Unified inbox filters (channel/search/spam) + detail messages. PASS (core 182–184; render read)
- F13-H2 Notification feed per conversation with honest delivery label. PASS (core 185–186)
- F13-H3 CRM log preview: match/create/skip rules incl. spam, hang-up, no-name, no-consent. PASS (core 173–175)
- F13-E1 Forget caller erases logs, conversations, callbacks, appointments, feed, directory. FIXED (B04; core tests 214–217)
- F13-N1 Email/SMS/push sending, CRM sync, Zapier send. NOT RUN (VPS phase; preview-only, labelled)

## F14 Owner retrains / edits knowledge
- F14-H1 Sources list, per-page toggles (max 200), notes, FAQs cap 20. PARTIAL (render + core caps read/tested; toggle DOM not driven)
- F14-H2 Refresh 24h cooldown under injected clock. PASS (core 27)
- F14-H3 Draft save/publish/discard; live unchanged until publish. PASS (core 188–192 + DOM flow; snapshot is subset — S3 B15)
- F14-E1 Training file .txt/.md read locally; other types listed for server parsing. PARTIAL (code read; FileReader not run in shim)
- F14-N1 Corrupt store reseeds with banner; v2→v3 and v1→v2→v3 migration preserve data. FIXED/PASS (B01; own v2 fixture via localStorage boot, corrupt JSON, bad-shape v2 — all PASS)

## F15 Usage/billing
- F15-H1 Usage meter from real local durations; cap warning; overage priced, warn-first. PASS (core 164–169)
- F15-H2 Plan switcher re-gates scenarios/waterfall/files/texting. PASS (core + DOM; B08 fixes)
- F15-E1 Month boundary: last month excluded; spam/rejected excluded. PASS (core 168–169)
- F15-E2 Per-call 60s rounding. NOT RUN as parity (deliberate difference: total-minutes ceil; see diff.md)
- F15-N1 Trial/billing/cancel execution. NOT RUN (planned pricing labelled not-on-sale; VPS phase)

## Cross-cutting edge list (skill checklist)
- Empty input: PASS (consent unclear fail-closed, parser empty, answer-empty error)
- Very long input: PARTIAL (maxlength attributes throughout; core parsers slice/cap)
- Emoji/accents: PARTIAL (esc() + UTF-8; Hindi strings tested; no fuzz run)
- Two tabs at once: NOT RUN (localStorage last-write-wins; no storage-event sync — to-check)
- Double-click submit: PARTIAL (end-call double-fire logs once PASS; texting double-submit FAIL S3)
- Back button / refresh mid-call: NOT RUN (call state is in-memory; refresh loses the simulated call, no log — acceptable demo behaviour, unverified in browser)
- Slow network / offline: PASS by construction (zero external URLs; single local files)
- Expired session / second user: N/A (no accounts; labelled VPS phase)
- Time zones/DST: PASS (suite in 4 TZs; DST horizon probe)
- Mobile width 390px: PARTIAL (CSS rules present; `.field-row` never collapses — S3 B16; rendered check pending)
- Keyboard only: PARTIAL (shortcuts, focus trap, Esc, skip link in code; not driven)
- Screen reader: NOT RUN (aria-live transcript/widget, labels, roles present statically; real SR pass pending)
