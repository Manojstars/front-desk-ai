# FrontDesk AI — Design Brief

Written before any code, per the Design/Build Master Prompt (Manu, 2026-12-06).

## 1. Design brief

- **Product in one sentence:** FrontDesk AI is a browser-only demo of an AI receptionist for small businesses — it answers a simulated call, collects the caller's details with consent, books a real slot in the demo diary, logs the call, and briefs the owner before a warm transfer.
- **Primary action per screen:** There is one screen (a working desk, not a landing page).
  - Dashboard / desk view — **Simulate incoming call** (the one dominant button).
  - Call simulator — **Send the caller's answer** (typing or a quick-reply chip).
  - Business customizer — **Save business settings**.
  - Call logs — **Search / filter the log** (export is secondary).
  - Appointments — **Cancel an appointment** is the only destructive action; the primary job is reading the diary.
- **Emotional tone:** Calm, precise, trustworthy — like a good receptionist's desk: unhurried, legible, nothing shouting. Warmth comes from the amber "bell" accent, not from decoration.
- **Palette direction:** Derived for *this* product. A front desk is glass, daylight and a polished counter, so the family is a **cool teal-tinted neutral ramp** (hue ~200) with a **deep reception-teal primary** (hue 185 — clinical but human, suits the first demo vertical, clinics) and a **warm amber accent** (hue 75 — the desk bell, the "owner is being briefed" moment) used sparingly for badges and the transfer briefing. No per-page variants: it is a single-screen desk, so one family throughout is the honest choice. Both themes share the token structure.
- **Three reference products:**
  1. **Linear** — restraint, one dominant action, quiet secondary controls, excellent focus states.
  2. **Stripe Dashboard** — stat cards and tables that stay readable with real data, honest status pills.
  3. **Calendly** — slot picking that is unambiguous: day groups, taken slots visibly unavailable, no guessing.
- **Three things this must NOT look like:**
  1. A generic purple-gradient SaaS landing page with a hero and feature blobs — this is a working desk, first screen is the product.
  2. A chat toy — no emoji as icons, no bubbly chat-app styling; the simulator reads as a call transcript with a desk record beside it.
  3. A fake "AI" page that claims live calling — the DEMO labelling is part of the design, visible on every load, never hidden in a footer.
- **Audience and device mix:** Indian small-business owners (clinic, salon, real-estate, coaching) evaluating the product on a phone first, and Manu testing on desktop. Mobile-first at 390px, full desk layout at 1280px, mid-range Android performance — vanilla JS/CSS only, no framework, no CDN that can fail.

## 2. Visual system

### Colour — OKLCH tokens, both themes, contrast verified programmatically

Method: OKLCH → sRGB conversion and WCAG relative-luminance contrast computed in Python (script rerun for the final numbers below). Body text ≥ 4.5:1, UI/large ≥ 3:1.

| Pair | Light | Dark |
|---|---|---|
| Body text on background | 16.52:1 (`#0f1d1e` on `#f6fbfc`) | 16.78:1 (`#e7f1f1` on `#031011`) |
| Muted text on background | 8.04:1 | 9.72:1 |
| Primary button label on primary | 5.70:1 (white on `#00736a`) | 8.54:1 (dark ink on `#4eb9ad`) |
| Primary text on background | 7.71:1 | 10.00:1 |
| Error text on background | 7.76:1 | 8.24:1 |
| Success text on background | 6.67:1 | 10.11:1 |
| Warning text on background | 6.39:1 | 10.94:1 |
| Accent badge label on accent | 4.95:1 | — (badge inverts in dark) |

Core tokens (full set in `style.css`): background, surface, surface-muted, text, muted, border, primary, primary-strong, accent, success, warning, error, focus. Neutral ramp: 9 steps from `oklch(0.985 0.006 200)` to `oklch(0.16 0.02 200)`, teal-tinted so light and dark read as one family.

### Typography
No external font dependency (reliability for GitHub Pages testing was chosen over a webfont — see least-sure decisions). Display/headings use a strong system display stack (`"Avenir Next", "Segoe UI", system-ui…`) at 600–700 weight with tight tracking; body uses the same stack at 400/500 for maximum legibility on mid-range Android. Scale: 12 / 14 / 16 / 20 / 28 / 36 px, line heights 1.25 (headings) / 1.5 (body).

### Spacing, radii, elevation, icons, motion
- 4px base grid; all spacing in 4px multiples.
- Radii: **soft** — 8px controls, 12px cards, 999px pills — applied everywhere.
- Elevation: 2 levels, shadows tinted to the teal palette, never pure black.
- Icons: one set — inline SVG, Lucide-style 24px stroke icons. No emoji as UI icons.
- Motion: 150–300ms, `--ease: cubic-bezier(0.2, 0, 0, 1)`; used only to confirm an action or show a new transcript line / briefing card arriving. `prefers-reduced-motion` disables transitions and the typing indicator animation.

## 3. States designed (Master Prompt §3)

- **Empty:** no calls yet → log table empty state with "Simulate a call" next step; no appointments → diary empty state; search with no results → distinct "no matches" state, not the same as empty.
- **Loading:** simulator "agent is typing" indicator naming the step; initial render is synchronous (local data) so no fake spinner.
- **Success:** toast + inline confirmation card after booking, after saving settings, after export.
- **Error:** inline phone validation; double-book error offering the next free slot; storage-unavailable banner with in-memory mode; clear-logs is confirm-gated.
- **Edge:** very long caller names/reasons truncate safely in the table and wrap in detail; a fully-booked day shows "No slots left — pick another day"; declining consent stores only an anonymous log line.
- **Interactive:** hover, focus-visible (2px focus ring token), active, disabled (taken slots, Send with empty input) for every control.
- **Layouts:** checked at 390px (single column, simulator stacks above the record panel) and 1280px (two-column desk), no horizontal scroll.

## 4–6. Interaction, hierarchy, feature depth

- One primary action per view (see §1). Keyboard end-to-end: logical tab order, Enter submits the caller answer, Escape closes the briefing/modal and expanded rows, focus ring always visible.
- Feature depth, happy + failure paths:
  - *Customizer* — happy: save re-themes greeting, services and slots everywhere instantly and persists. Failures: empty business name rejected inline; close-time ≤ open-time rejected inline.
  - *Simulator* — happy: 7-step flow books a slot and writes log + appointment. Failures: invalid phone flagged inline and not advanced; slot taken between offer and pick → error + next slot offered; consent declined → nothing personal stored.
  - *Logs* — happy: search, outcome filter, expand, export CSV/JSON. Failures: no-match state; clear requires confirm; export with zero rows is disabled with a reason.
  - *Appointments* — happy: grouped by day, cancel frees the slot immediately. Failures: cancelling is confirm-gated; a cancelled appointment never blocks a slot again.
  - *Persistence* — happy: localStorage. Failure: storage throws → banner + in-memory mode, demo still fully works for the session.
  - *Voice* — optional speechSynthesis for agent lines, default off; if the browser has no speechSynthesis the toggle is disabled with a helper line.

## 7. Copy voice
Short, active, specific. "Simulate incoming call", "Book this slot", "Cancel appointment". Errors say what to do next. No exclamation marks. DEMO labelling is plain and repeated: banner, seed-data labels, README.

## 8. Self-review checklist

- [x] Contrast passes in both themes — computed, numbers in §2 above
- [x] Every state from §3 is designed, not stubbed — empty / no-results / loading (typing) / success / error / double-book / storage failure / disabled
- [x] No emoji used as UI icons — inline SVG only (verified by grep)
- [x] One clear primary action per screen — Simulate incoming call dominates the desk
- [x] Spacing uses the 4px grid; no arbitrary pixel values in layout spacing
- [x] Works at 390px and 1280px without horizontal scroll — responsive grid, tables scroll inside their card only on small screens
- [x] Keyboard-only use is possible end to end — tab order, Enter to send, Escape closes overlays, visible focus
- [x] Reads like a finished product, not a demo — while honestly labelled DEMO everywhere it matters

### (b) Three least-sure design decisions
1. **No webfont.** I chose zero external dependencies for GitHub Pages reliability over a more expressive display face. The system display stack looks good on macOS/Windows/Android but is the least "designed" part of the page.
2. **Single-screen desk vs. separate pages.** Stacking dashboard, simulator, logs and diary on one scrolling page makes a 2-minute test effortless, but a real business with 200 calls a day would need routed views. For a test demo I kept one screen.
3. **Teal primary.** It fits the seeded clinic and reads trustworthy, but salon / real-estate testers may read it as "medical software". The token structure makes a per-vertical re-hue a one-line change later.

### (c) First improvement with another pass
Add a real audio-style call timer and waveform-free "on call" header to the simulator, so the transcript feels like a call in progress rather than a chat — without pretending it is a real phone call.


---

## 9. 10x (v2) — what changed

Built to the consensus spec in `PANEL-REVIEW.md` (items 1–19). The single-screen desk stays; a sales wrapper (hero, pricing, setup strip, FAQ, enquiry) now sits around it, and the desk itself gained the callback queue, caller directory, analytics, ROI estimator and setup checklist.

- **State & engineering:** versioned store (`frontdesk-ai-v2`, `state.version = 2`), shape validation on load, loose v1→v2 migration (malformed data reseeds with a distinct banner), fail-closed consent parsing, tightened Indian-mobile validation (also enforced on the transfer number), CSV formula-injection guard, `esc()` in the pure core used for every `innerHTML` interpolation including attributes, pill classes only from a fixed `OUTCOMES` map, agent-timer cancellation + call-generation guard, and a shipped Node suite (`tests/run-tests.mjs`, 61 assertions).
- **Calendar truth:** staff, per-service durations, closed weekdays, break block, 3/7/14-day horizon; slots render with status — taken and past slots are visible and disabled (the Calendly behaviour v1's brief claimed but did not ship).
- **Call flow:** ring state with caller ID → lookup before greeting → consent (returning callers re-confirm; known no-consent callers transfer with nothing saved) → intent (book / FAQ / speak to team) → type-specific question per template → urgency with urgent bypass → needed-by → slot picker → read-back confirmation → confirmation-message preview (labelled not sent) → transfer attempt that can fail into a callback due in 2 hours. Call timer + stored duration, after-call summary with transcript (.txt) export, after-hours mode, clinic emergency line, English/Hindi/Hinglish script table with an honest "live voice is English today" note.
- **Accessibility & interaction:** modal focus trap with safe-button initial focus and focus restore, focus moved to the outcome/briefing headings, Esc closes modal/briefing/search/help, keyboard shortcuts (`s`/`e`/`/`/`t`/`?`) ignored while typing, persona chips use `aria-pressed` + outline (not the primary style), disabled buttons carry a `title` reason, JS smooth scrolls honour `prefers-reduced-motion`, sticky mobile CTA bar ≤720px.
- **Visual system changes:** headings now use a serif display stack (`--font-display`: Georgia, "Iowan Old", Charter, serif) with the sans stack for body — a deliberate two-face local system; webfonts remain rejected (zero external URLs, text-only push path). New `--border-strong` control token (≥3:1 in both themes) for inputs, chips, slots and selects, while faint `--border` remains for card boundaries. Duration tokens `--dur-1: 150ms` / `--dur-2: 250ms`. Dark-theme shadows re-tinted to the teal palette (no pure black). One primary action per view kept: Save business settings was demoted to secondary; Simulate incoming call / Watch a 60-second call carry the primary style.

### Contrast — recomputed for v2 (same OKLCH→sRGB method as §2)

| Pair | Light | Dark |
|---|---|---|
| Body text on background | 16.52:1 | 16.78:1 |
| Body text on surface | 17.22:1 | 15.29:1 |
| Muted text on background | 8.04:1 | 9.72:1 |
| Muted text on surface | 8.38:1 | 8.86:1 |
| Primary text on background | 5.47:1 | 8.16:1 |
| Primary button label on primary | 5.70:1 | 8.54:1 |
| Error text on background | 7.76:1 | 8.24:1 |
| Success text on background | 6.67:1 | 10.11:1 |
| Warning text on background | 6.39:1 | 10.94:1 |
| Warning on warning background | 5.87:1 | 7.76:1 |
| Success on success background | 6.07:1 | 7.48:1 |
| Error on error background | 7.03:1 | 5.92:1 |
| **Border-strong on background** | **4.59:1** | **7.90:1** |
| **Border-strong on surface** | **4.78:1** | **7.20:1** |
| Border (cards only) on background | 1.37:1 | 1.66:1 |
| Focus ring on background | 5.47:1 | 10.00:1 |
| Primary-strong on surface | 8.04:1 | 9.12:1 |

All text pairs ≥4.5:1 and all control boundaries (border-strong) ≥3:1 in both themes. The faint `--border` is used only for card/table hairlines, never as the sole boundary of an interactive control.

### §8 self-review checklist — v2, stated honestly

- [x] Contrast passes in both themes — recomputed above, including border-strong
- [x] Every state designed — empty / no-results / taken + past + closed slots / storage-unavailable / unreadable-data reset / transfer no-answer / double-book race
- [x] No emoji used as UI icons — inline SVG only (grep-verified, zero emoji characters)
- [x] One clear primary action per view — Save demoted to secondary; call actions carry primary
- [x] Spacing on the 4px grid in new components; duration tokens used for transitions
- [x] Zero external URLs — grep-verified across HTML/CSS/JS
- [x] Keyboard-only use — focus trap, focus restore, shortcuts + help, Esc handling
- [ ] Rendered tap-test at 390px/1280px — **not done in this pass** (no live browser available to the builder); layout reuses v1's verified responsive grid plus a ≤720px CTA bar, but Manu's tap-test is still the deciding check
- [ ] Full screen-reader pass — aria attributes added (pressed states, live transcript, labelled controls) but not verified with a real screen reader

### (b) Three least-sure design decisions — v2

1. **Serif display stack.** Georgia/Charter gives the desk a more "front-desk ledger" feel than v1's single sans, but on Android devices without those faces it falls back to a generic serif whose weight rendering varies. If it reads poorly on Manu's phone, reverting headings to the sans stack is a one-token change.
2. **Sales wrapper on the same page as the desk.** The hero/pricing/FAQ make the page shareable with prospects, but they push the working desk further down the scroll for Manu's own testing. The sticky mobile CTA and "Try it yourself" scroll mitigate this; a separate landing page remains parked per the panel.
3. **Tone as a settings field with minimal script effect.** ~~Cut in the fix round:~~ tone now has real Warm/Professional/Brief greeting and closing variants in all three script languages, and selecting a tone visibly changes the next call. The remaining least-sure part is that mid-call lines do not yet vary by tone — only greeting and closing do.

### (c) First improvement with another pass

A rendered-device pass: tap-test the full booking, reschedule and auto-play flows at 390px, fix whatever the serif fallback and the longer v2 page do to first-screen focus, then re-run this checklist's two open boxes.

### Fix round (post-panel re-score, 7.5/10 ×2 judges) — what changed

- **Flow honesty:** unknown callers now hit intent before consent (FAQ answered with no consent asked); an urgent chip + urgent-keyword detection at intent jumps to name → phone → briefing; declining consent routes through the briefing card as an anonymous caller and the log's handed-off flag reflects what actually happened; owner-no-answer with no usable phone creates no callback entry and makes no callback promise.
- **Real eligibility & tone:** services carry `staffIds` (editor field: comma-separated staff names, empty = everyone; Vaccination → nurse, Bridal package → senior stylist, plus one mapped service per template), enforced in the booking core and the staff picker; Warm/Professional/Brief greeting + closing variants exist in English, Hindi and Hinglish and are applied from the tone setting. All remaining agent lines moved into the STRINGS table for all three languages.
- **Privacy & validation depth:** Forget-caller also wipes transcripts and reasons; no-consent logs store no transcript at all (pure `buildLogEntry()` helper, unit-tested); `validateState` now deep-checks every log/appointment/callback/caller element, service durations and HH:MM open/close ordering; corrupted-JSON loads show the reset banner; consent parsing handles "no problem (at all)" as yes and Hindi negatives ("nahi", "bilkul nahi", "mat karo") as no, checked first.
- **Hardening:** CSV guard strips leading spaces/tabs before the formula check; `attemptBook` rejects invalid calendar dates, non-positive/NaN durations and invalid supplied phones; break-end must be after break-start; staff removal is confirm-gated; appointments keep a `staffName` snapshot from booking time; reschedule shows only on booked appointments; manual Blocked entries pick a duration (30 / half-day / full-day); the help modal has the same focus trap + restore as the confirm modal. CSS tokens untouched — v2 contrast numbers above stand. Test suite: **98 assertions, all passing.**

---

## 10. v3 — feature-parity build (2026-12-10)

Same desk, same OKLCH teal identity; the new surfaces are collapsed
`<details>` panels (knowledge, scenarios, transfers/spam, notifications,
widget, integrations, forwarding, team) so one primary action per section
survives a much bigger feature set. Inbox and usage stay open — they are the
daily-glance surfaces. Every parked backend feature carries a visible
"VPS phase" pill or inline label in the same visual language as the DEMO
banner; disabled connect buttons say why in their label and title.

- **States:** each new list has an empty state with the next step; gating
  (scenario limit, waterfall/files/texting on Starter) shows an upgrade
  banner instead of a dead control; usage meter warns near cap and states
  the no-silent-auto-upgrade policy; blocked-call outcome is its own card.
- **Motion:** existing 150/250ms tokens only; widget bubble and panels reuse
  card/button transitions; `prefers-reduced-motion` still disables all.
- **Keyboard:** panels are native `<details>` (Enter/Space on summary),
  widget closes with Esc and returns focus to the bubble, modals keep the
  v2 focus trap; shortcuts unchanged.
- **New token:** `--widget-plum` for the widget colour option.
  Contrast (same OKLCH→sRGB method): white on plum **8.98:1** (light),
  dark ink on plum **7.51:1** (dark); amber widget pair reuses
  warning-on-accent-bg **5.73:1 / 7.76:1**. All ≥4.5:1. No other tokens added.

### §8 self-review — v3, stated honestly

- [x] Contrast passes in both themes, including the one new token pair
- [x] Every state designed — empty lists, gating banners, cap warning,
  blocked/spam outcomes, cooldown refusal, no-match inbox
- [x] No emoji as UI icons (grep-verified); zero external URLs (grep = 0)
- [x] One primary action per section; secondary panels collapsed
- [x] Spacing on the 4px grid in new components; duration tokens reused
- [x] Keyboard: native details, Esc closes widget/modals, focus restore
- [ ] Rendered tap-test at 390px/1280px — **not done** (no live browser for
  the builder); DOM smoke harness passed, Manu's tap-test decides
- [ ] Full screen-reader pass — aria labels/live regions added, not verified
  with a real screen reader

### (b) Three least-sure design decisions — v3

1. **Collapsed panels vs. routed settings pages.** `<details>` keeps the
   one-screen desk and the 2-minute test, but a real owner with 20 transfer
   scenarios will outgrow it. Phase 2 (real app) should route these.
2. **Demo plan switcher defaulting to Growth.** It shows gating honestly and
   lets testers try Growth features, but a prospect may read Growth as the
   default price. The pricing section leads with Starter to counter this.
3. **Widget bubble on the sales page.** It proves the widget instantly, but
   it floats over the desk on mobile (lifted above the CTA bar). If it
   annoys in tap-testing, default the widget mode to off for prospects.

### (c) First improvement with another pass

A rendered-device pass at 390px across the new panels and widget, then
promote the two most-used panels (inbox, scenarios) out of `<details>` if
the scroll length still reads well.
