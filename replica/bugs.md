# Bugs — replica-test QA (2026-12-10)

Only reproduced bugs. S1/S2 fixed this stage (failing regression test first,
kept in `tests/run-tests.mjs` §34; suite now 224 assertions, green plain /
TZ=UTC / TZ=Asia/Kolkata / TZ=America/New_York). No commit exists (nothing
pushed), so fixes are identified by file + test number.

## Fixed

### B01 · S1 · Corrupt/partial v3 store crashes the whole page on boot
- Steps: localStorage `frontdesk-ai-v3` = valid v3 missing `setup`/`commerce`,
  or `knowledge.sources:[null]`, or `notifications.feed:[null]`, or non-string
  `knowledge.notes` → reload.
- Expected: reseed with reset banner (documented behaviour), never crash.
- Actual: `validateState` accepted the shape; render threw TypeError
  (`reading 'templateChosen'`, `reading 'label'`); page dead until storage
  manually cleared.
- Evidence: DOM-shim boot ERRORs before fix; core probes validateState=true.
- Fix: deepened `validateState` (setup, commerce, sources/pages/files items,
  notes string, recipients/feed items); `withV3Defaults` defaults `setup`;
  `loadState` repairs missing v3 keys before validating (preserves data where
  possible, reseeds truly corrupt shapes). Tests 205–210.

### B02 · S2 · Blocked/toll-free caller rejection crashes (ReferenceError)
- Steps: enable "Block toll-free" (or block a number), simulate call from
  1800 123 4567 (or the blocked number).
- Expected: rejected before answering, 0 minutes, spam-tagged inbox entry,
  outcome panel.
- Actual: `ReferenceError: outcome is not defined` — a stray fragment of
  `finishCall` (message-callback block referencing `outcome`/`d`/`call`) was
  pasted into `showRing`; save/render/outcome never ran.
- Evidence: DOM-shim ERROR on both paths before fix; PASS after.
- Fix: removed stray fragment; rejection now pushes log + notification,
  saves, renders, shows outcome. Test 221 (static regression) + shim probes.

### B03 · S2 · Auto-play answers a call that was just rejected as blocked
- Steps: block the auto-play persona's number; "Watch a 60-second call".
- Expected: rejection stands.
- Actual: `startAutoplay` called `showRing(); answerCall();` unconditionally,
  so a rejected caller was answered anyway, bypassing the block.
- Fix: `showRing` returns true/false; auto-play aborts on false. Test 222.

### B04 · S2 · "Forget caller" erasure incomplete
- Steps: caller with widget-texting conversation + notification feed entry +
  transferred log → Forget caller.
- Expected: all personal records erased (UI promises anonymise + remove).
- Actual: conversations (name/phone/messages), notification feed summaries
  naming them, and log `transferAttempts`/`textedLink`/`scenario` survived.
- Fix: extracted pure `forgetCaller(state, key)` in core, scrubs logs fully,
  removes appointments/callbacks/conversations/callers and feed entries
  naming them; DOM handler uses it. Tests 214–217.

### B05 · S2 · Consent leaks in log entries (core contract)
- Steps: `buildLogEntry` message/info/spam without consent.
- Expected: no name, answers or transcript stored without consent.
- Actual: message summary embedded caller name + scenario answers; info log
  stored the caller's name; spam log retained the full transcript.
- Reachability: UI mostly gates these behind consent, but the core builder is
  the privacy contract and info/spam paths are consent-free by design.
- Fix: summaries generic without consent; info caller is the generic
  "Info caller"; transcript kept only with consent. Tests 211–213.

### B06 · S2 · Honesty: page claimed a live voice agent; agent claimed texts sent
- Evidence: index.html "the live voice agent answers in English today" (×2)
  and "current voice backend stores nothing…" — no voice backend is deployed
  (scaffold only, VPS phase). app.js agent lines "I have texted you…".
- Fix: copy now says no live voice agent is deployed yet / English planned
  first / planned backend design; agent lines say "I will text you…
  (Simulated here; nothing was sent.)". Tests 223–224.
- Rest of honesty audit PASS: integrations disabled-labelled "Connect in VPS
  phase", no fake connected state, embed snippet labelled, area code is a
  preference only, pricing planned/not-on-sale, no testimonials/logos/stats,
  sample data labelled, zero external URLs, zero reference-brand strings.

### B07 · S3 · Per-day hours ignored for outside-hours/alt greeting (fixed opportunistically)
- `isOutsideHours` used base open/close + closedDays only. Now core
  `isOutsideHours(business, now)` via `hoursForDay`. Tests 219–220.

### B08 · S3 · Plan-gating bypasses (fixed opportunistically)
- Waterfall scenario created on Growth still ran after downgrade to Starter;
  transfer form could submit waterfall with the disabled option still
  selected; widget stayed in texting mode after downgrade.
- Fix: `pickTransferScenario` filters waterfall when plan lacks it; form
  submit guard; plan change switches widget texting→chat with toast. Test 218.

## Open (reproduced, not fixed — S3/S4, no feature additions this stage)

- **B09 · S3** Overnight transfer window (22:00–06:00) is never available:
  `transferAvailable` requires from ≤ now ≤ to. Night-duty scenarios silently
  never ring. (Core probe.)
- **B10 · S3** Single-word FAQ query ("fees?") matches nothing:
  `matchFaq` needs overlap ≥2. Widget fallback masks fees/hours/address;
  custom single-word FAQs unreachable in simulator. (Core probe.)
- **B11 · S3** Agent-name field is decorative: saved/loaded but never used in
  greeting or disclosure. Claim downgraded in features.csv.
- **B12 · S3** `rescheduleAppointment` resurrects a cancelled appointment as
  booked (core probe; UI only offers reschedule on booked rows).
- **B13 · S3** Widget texting double-submit creates duplicate conversations +
  callbacks (core probe; no idempotency/disable).
- **B14 · S3** Fallback standard message incomplete: with no enabled scenario
  the flow asks name/phone but never the reason; free-text no-match intent
  does not route to fallback. Claim downgraded.
- **B15 · S3** Draft snapshot covers a subset of business fields (not staff,
  services, closed days, break, transfer, toggles, per-day hours); publish
  can silently revert edits made after the draft was saved. Claim downgraded.
- **B16 · S3** `.field-row` never collapses at ≤720px, so paired time/email
  fields stay two-column at 390px (static CSS check; rendered severity
  unverified without browser).
- **B17 · S4** Inbox silently caps at 40 entries, no "showing 40 of N" note.
- **B18 · S4** `<summary><h2>…</h2></summary>` heading inside summary in all
  v3 panels — invalid nesting, screen-reader behaviour unverified.
- **B19 · S4** Notification feed entry is created even with every channel off
  (arguably correct for an in-app feed; "via: feed only" is shown).

## To check (unreproduced suspicions — needs rendered browser / later stage)

- 390px rendered layout: topbar actions, day-hours rows, toast vs mobile CTA
  vs widget bubble overlap; dark-theme contrast of new plum widget token.
- Screen-reader pass: details/summary panels, chips, slot picker, modal focus
  trap, aria-live transcript verbosity.
- speechSynthesis: 10 voice styles are pitch/rate variants of one browser
  voice; Hindi/Spanish voice availability varies by device.
- Two tabs editing simultaneously (localStorage last-write-wins, no sync).
- Refresh/back mid-call loses the simulated call with no log (by design?).
- FileReader training-file path, clipboard/share fallbacks, print styles.
- Long-list performance: logs render all rows; inbox caps at 40 (B17).
- Timer-based finish (700ms setTimeouts) can finish a *new* call if the user
  ends and restarts within the window — no generation guard on those paths
  (agentSay has one). Suspected from code read; not reproduced in shim.
