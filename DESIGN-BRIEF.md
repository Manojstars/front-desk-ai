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
