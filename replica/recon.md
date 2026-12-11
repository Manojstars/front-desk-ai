# Recon map: Rosie AI receptionist (web admin + mobile apps + phone agent)

Scope: the full public product surface of https://heyrosie.com/ — marketing/pricing,
help center, admin structure (from their public admin guide), mobile app, channels
and integrations — mapped for replication into our existing FrontDesk AI app
(`~/workspace/front-desk-ai/`, v2 browser demo + VPS backend phases).
For: Manu — FrontDesk AI for Indian SMBs (clinics, salons, real estate, coaching),
later US/UK. Clean-room: functionality and UX patterns only; no name, logo, copy,
testimonials, images or design assets are to be carried over.
Date: 2026-12-10 (all pages read live this date unless noted)

## Verification vs market research (2026-12-10, earlier today)

Confirmed live, unchanged: Professional $49/mo 250 min; Scale $149/mo 1,000 min
(direct calendar booking + warm/live transfer start here); Growth $299/mo 2,000 min;
annual = 2 months free; 7-day trial; Website Texting add-on $50/mo for 25
conversations then $1 each; English/Spanish on every plan; auto-training from Google
Business Profile + website. New/expanded since that report: Custom tier $999+/mo
(their llms.txt), native CRM integrations (18 listed, every plan — the research
report said "Zapier" only), Facebook/Instagram DM and Yelp responders, Shopify
commerce actions, message *scenarios* with plain-language briefs (replacing legacy
custom questions), transfer scenarios with schedules, website chat free on all plans
with chat/texting as one-widget-at-a-time. One stale-page conflict: the overflow
solution page still claims "unlimited minutes" — contradicted by pricing/terms;
treat pricing as truth. Bland AI as underlying platform comes from the research
report (their customer page); not re-verified here and not needed — skip row.

## Sources

| # | source | URL | notes |
| --- | --- | --- | --- |
| 1 | Homepage | https://heyrosie.com/ | positioning, 3-step setup, feature blocks, sample-call scenarios, FAQ list, demo number in header |
| 2 | Pricing | https://heyrosie.com/pricing | plan gating, minute pools, add-ons, all-plans list, FAQ list (answers not in fetched text) |
| 3 | Public llms.txt | https://heyrosie.com/llms.txt | their own product summary: plans incl. Custom $999+, industries, solutions, trial terms |
| 4 | Public admin guide (llms.txt) | https://heyrosie.com/admin/admin/llms.txt | admin pages, every settings/account section, toggles, draft/publish, plan-limit UI — richest structural source |
| 5 | Help center home | https://heyrosie.com/support | 6 collections: Getting Started (5), Handling Calls (6), Scheduling (6), Website/Chat/Social (5), CRM & Automation (22), Billing (3) |
| 6 | Help: call forwarding | https://heyrosie.com/support/en/articles/11058354-get-rosie-to-answer-your-calls-set-up-call-forwarding | unconditional vs conditional forwarding, per-carrier setup, keep your number |
| 7 | Help: business information | https://heyrosie.com/support/en/articles/13722191-business-information-setting-up-your-agent | training sources, website pages (≤200, per-page switch), refresh/retrain, fields, hours, service areas, FAQs ≤20, publish |
| 8 | Help: message scenarios | https://heyrosie.com/support/en/articles/15171354-message-scenarios-have-rosie-collect-the-right-info-from-every-caller | brief model, matching, fallback message, AI-suggested briefs, plan limits |
| 9 | Help: call transfers | https://heyrosie.com/support/en/articles/16548766-call-transfers-cold-warm-and-waterfall | cold/warm/waterfall mechanics, ≤20 scenarios, schedules, one attempt, recording stops |
| 10 | Help: text a link | https://heyrosie.com/support/en/articles/10716212-using-rosie-to-text-a-link-to-callers | link scenarios texted mid-call |
| 11 | Help: spam blocking | https://heyrosie.com/support/en/articles/9944309-how-to-block-spam-calls-to-your-rosie-number | block 1-800, smart sales detection + SPAM tag, blocked list, no minutes used |
| 12 | Help: notifications | https://heyrosie.com/support/en/articles/9899243-how-to-set-up-email-and-text-notifications | email/SMS per call with summary + deep link |
| 13 | Help: scheduling integrations | https://heyrosie.com/support/en/articles/12998658-scheduling-integrations | Google Calendar, Calendly, Acuity, Appointlet, GoHighLevel; direct booking |
| 14 | Help: appointment links | https://heyrosie.com/support/en/articles/9778437-scheduling-how-to-setup-appointment-links | scheduling link texted during call, custom SMS text |
| 15 | Help: CRM integrations | https://heyrosie.com/support/en/articles/16419280-crm-integrations | 18 CRMs, phone-match/create, required fields, new-contact filters, one CRM/account |
| 16 | Help: website widgets | https://heyrosie.com/support/en/articles/13369509-website-widgets-chat-texting | chat (free) vs texting (add-on), one widget, same snippet, inbox |
| 17 | Help: Facebook/Instagram | https://heyrosie.com/support/en/articles/16141245-facebook-instagram-have-rosie-answer-your-messenger-and-instagram-dms | DM responder, booking in chat, takeover, 24h window |
| 18 | Help: Yelp | https://heyrosie.com/support/en/articles/18528677-yelp-have-rosie-reply-to-your-yelp-quote-requests | quote-request replies via Zapier, takeover |
| 19 | Help: Shopify | https://heyrosie.com/support/en/articles/16419926-shopify-have-rosie-look-up-orders-handle-returns-and-take-orders-by-phone | order lookup/verification, returns/cancel, address fix, phone orders + checkout link |
| 20 | Help: Zapier | https://heyrosie.com/support/en/articles/9718226-integrating-with-zapier | API-key install, triggers e.g. New Call |
| 21 | Help: training files | https://heyrosie.com/support/en/articles/12315632-training-files-what-to-include-what-not-to-include-and-how-to-format-for-the-best-results | uploaded docs as reference knowledge, not scripts |
| 22 | Mobile app page | https://heyrosie.com/features/mobile-app | native iOS/Android, push, unified inbox, tap-to-call-back; store links |
| 23 | Overflow solution page | https://heyrosie.com/solutions/overflow-answering-service | overflow/after-hours positioning (note stale "unlimited minutes" line) |
| 24 | Market research report | ~/workspace/research_notes/ai-receptionist-market-research-20261210-1230/report.md | prior verified pricing, Bland AI platform note, complaint patterns |
| 25 | Our app (gap baseline) | ~/workspace/front-desk-ai/ (index.html, app.js headings, DESIGN-BRIEF.md, PANEL-REVIEW.md, PRODUCT-VISION.md) | v2 feature set used for our_status in features.csv |

Not used: no account, no login, no test call, no JS bundles, no private APIs.
FAQ *answers* on homepage/pricing were not present in fetched text (questions only);
where an answer matters (overage, recording retention, data security) it is marked
unverified below, except overage auto-upgrade which multiple secondary sources
quoting their terms agree on (confidence: medium-high, still flag for architect).

## Core loop

A small business forwards its existing number (or takes an issued number); the AI
answers every inbound call 24/7 in the business's name using knowledge auto-trained
from its Google profile/website plus owner FAQs — answering questions, taking
scenario-shaped messages, texting links, booking into a connected calendar, or
transferring to a human — and the owner gets an instant summary/transcript/recording
in a unified inbox (web + mobile), with everything optionally logged to their CRM.

## Pricing / feature gating (the map of what they think matters)

| | Professional $49 | Scale $149 | Growth $299 | Custom $999+ |
| --- | --- | --- | --- | --- |
| Minutes/mo | 250 | 1,000 | 2,000 | custom |
| Message scenarios | 2 | 5 | unlimited | ? |
| Appointment link by text | yes | yes | yes | ? |
| Direct calendar booking | — | yes | yes | ? |
| Cold + warm transfer | — | yes | yes | ? |
| Text caller during call | — | yes | yes | ? |
| Waterfall transfer (≤5 numbers) | — | — | yes | ? |
| Custom training file uploads | — | — | yes | ? |
| White-glove onboarding, priority support | — | — | yes | ? |

All plans: native iOS/Android apps, simultaneous calls, auto-training, custom FAQs,
10+ voices, custom agent name/greeting, English+Spanish, choice of area code,
summaries/transcripts/recordings, email+text notifications, Zapier, native CRM
integrations, website chat widget, Facebook/Instagram + Yelp responders, Shopify
basics, spam detection. Add-on: Website Texting $50/mo (25 conversations, $1 extra).
Annual = 2 months free. 7-day trial, all features. Overage: warning emails, then
automatic upgrade to the next plan at its price until manually downgraded; minutes
billed in 60-second increments rounded up (secondary sources quoting terms,
confidence medium-high). Lesson for us, not a feature to copy blindly: the entry
tier cannot book or transfer, and the auto-upgrade is the category's most-complained
billing trap — our transparent cap + overage rate is a differentiator.

## Screens

Marketing screens are observed; product screens are from the public admin guide +
help articles (marked inferred where layout/states were not directly seen).

| ID | screen | route / how to reach | purpose | key components | states seen |
| --- | --- | --- | --- | --- | --- |
| S01 | Homepage | heyrosie.com | sell + demo | hero, demo number, sample-call players by scenario, 3-step setup, feature blocks, pricing teaser, FAQ | observed |
| S02 | Pricing | /pricing | plan choice | monthly/annual toggle, 3 plan cards, all-plans list, add-on cards (chat free, texting $50), FAQ | observed |
| S03 | Industry/solution pages | /industries/*, /solutions/* | vertical SEO + use-case framing | per-vertical pain points, feature list, pricing, FAQ | observed (overflow) |
| S04 | Mobile app page | /features/mobile-app | app pitch | push/inbox/tap-to-call-back blocks, store badges | observed |
| S05 | Help center | /support | docs | 6 collections, article lists | observed |
| S06 | Signup/trial onboarding | from trial CTA (inferred) | create agent in ~5 min from website/Google profile | business lookup, training progress, voice/greeting pick, number/area-code pick, scenario setup guidance | inferred (llms.txt + message-scenarios article) |
| S07 | Conversations inbox | /admin/conversations | every call/text/chat/social in one list | channel filters + badges, SPAM tag, summary rows | inferred (admin guide + help) |
| S08 | Conversation detail | /admin/conversations;id= | full record | summary, transcript, recording player, caller info, transfer attempt record, takeover control for chats | inferred |
| S09 | Agent settings shell | /admin/settings;section= | configure agent | section nav, Publish button, unpublished-changes prompt | inferred (admin guide) |
| S10 | Business Information | section=business | knowledge base | training sources, website pages switches, refresh/retrain, name+pronunciation, address, phone, email, overview, services, hours per day, service areas, notes | inferred (help article detailed) |
| S11 | Agent Profile | section=agent | persona | agent name, voice picker (10+), tone, languages | inferred |
| S12 | Greeting | section=greeting | opening line | greeting editor, legal-disclaimer toggle, alternate (after-hours/holiday) greeting + all-day toggle | inferred |
| S13 | FAQs | section=faqs | pre-written answers | up to 20 Q&A editors | inferred |
| S14 | Take a Message | section=message | message scenarios | scenario list with plan counter, brief editor, AI-suggest button, ask-name/spell-name toggles | inferred |
| S15 | Spam Filters | section=spam | spam control | block 1-800, detect-sales-and-hang-up, block-before-connect toggles, blocked-numbers list | inferred |
| S16 | Appointments | section=appointments | booking behaviour | link-mode vs direct-mode switch (mutually exclusive), scenario editors, collect-email toggle, per-calendar switches | inferred |
| S17 | Text a Link | section=text | mid-call link scenarios | link scenario list/editor | inferred |
| S18 | Transfer Calls | section=calls | routing to humans | scenario list (≤20), number(s), type (cold/warm/waterfall), availability schedule, collect-info toggle; upgrade prompt on entry plan | inferred |
| S19 | Custom Training | section=training | uploaded knowledge | file upload/list (Growth) | inferred |
| S20 | Commerce (Shopify) | section=commerce | store actions | 6 toggle groups: identification, tracking, returns/cancel, phone orders, after-call summary, inventory wording; tag→phrase map | inferred (help article detailed) |
| S21 | Website Widgets | section=website-widgets | chat/texting widget | widget choice, customisation (colour/text/placement), embed snippet, subscribe for texting | inferred |
| S22 | Launch Instructions | section=launch | go live | call-forwarding setup per carrier, test calls | inferred |
| S23 | Integrations | /admin/integrations | connect tools | calendar/CRM/Zapier/social/Yelp/Shopify cards, connect/disconnect, CRM settings + new-contact filters, status (in progress/finish setup) | inferred |
| S24 | Account settings | /account;section=profile | login + compliance | login details, SMS compliance verification, recording settings | inferred |
| S25 | Notifications | section=notifications | alert routing | email/text/push toggles, per-conversation-type switches, recipients | inferred |
| S26 | Users | section=users | team seats | team member list/invites | inferred |
| S27 | Billing | section=billing | plan + usage | current plan, included minutes, usage, payment method, invoices, upgrade/downgrade/cancel | inferred |
| S28 | Quick Start Guide | /admin/setup | new-account setup steps | checklist | inferred |
| S29 | Mobile app: inbox | iOS/Android app | leads on the go | push notifications, unified inbox, summary/transcript, tap-to-call-back | observed via marketing page only |
| S30 | Website widget (visitor view) | embed on customer site | visitor chat or text capture | chat panel (no details needed) OR name+phone form → SMS thread | inferred (help + pricing mock) |

## Flows

```
F01 Owner signs up and goes live
    S01/S02 -> S06 (enter business/website, auto-train ~5 min) -> pick voice/greeting
    -> S28 quick start -> S22 forwarding instructions -> forward existing number
    (unconditional, or conditional for overflow/after-hours) -> test call
    edge: card required only when taking live calls (llms.txt); iPhone Live Voicemail
    must be off for conditional forwarding; US numbers only
F02 Caller asks a question (FAQ/info)
    inbound call -> greeting (alternate if after-hours) -> answer from trained
    knowledge/FAQs -> optional text-a-link -> summary/transcript/recording -> S07
    + email/SMS/push notification; logged to CRM if connected
F03 Caller leaves a message
    call -> match message scenario by reason -> gather brief items conversationally
    (skip already-volunteered info) -> fallback name/phone/reason if no match
    -> notification + inbox + CRM contact create/match
F04 Caller books (direct, Scale+)
    call -> booking scenario -> check connected calendar -> offer/confirm slot
    -> create event -> (email collected if toggle on) -> summary to owner
    edge: entry plan instead texts a scheduling link (F05); link vs direct modes
    cannot both be on
F05 Caller books via link (entry tier)
    call -> agent texts scheduling link with custom SMS text -> caller self-books
    edge: link mode on but no link saved -> agent takes a message instead
F06 Warm transfer
    call -> match transfer scenario inside its schedule -> collect info ->
    caller on hold with music -> agent calls human, briefs, asks accept ->
    accept: merge calls, recording stops / decline or no answer: back to caller,
    offer message. One attempt per call.
F07 Waterfall transfer (Growth)
    as F06 but ring ordered list up to 5 numbers, 30s each, brief whoever answers,
    check in with caller between attempts; all fail -> message offer
F08 Spam/sales call
    blocked number / 1-800 -> blocked message before connect, no minutes used;
    in-call sales detection -> polite hang-up, conversation tagged SPAM in inbox;
    CRM new-contact filter can keep it out of CRM
F09 Website visitor chat (free widget)
    S30 chat panel -> instant answers from same knowledge, no contact details ->
    conversation in S07 labelled Website Chat; owner can take over
F10 Website visitor texting (add-on)
    S30 name+phone form -> SMS thread with agent -> lead in inbox, follow-up by text;
    conversation stays open for days; metered per conversation
F11 Social/Yelp lead
    Messenger/IG DM or Yelp quote request -> agent replies 24/7 from same knowledge,
    can book in-thread -> inbox with channel badge -> owner takeover with join note
    edge: Meta 24h reply window closes thread; photo/voice-note-only DMs get no reply
F12 Shopify caller
    call -> verify (order no. + ZIP, fallbacks email/phone; name never counts) ->
    order status/tracking (+text link Scale+), product/policy answers, notes,
    returns/cancel with explicit yes, address fix (Scale+), phone order ->
    draft order + checkout link by text (Growth); summary saved to Shopify (toggle)
F13 Owner reviews and follows up
    push/SMS/email alert -> S08/S29 summary+transcript+recording -> tap to call back;
    CRM already updated; Zapier triggers fire (e.g. New Call)
F14 Owner retrains / edits knowledge
    S10 change source -> retrain rewrites business fields (notes preserved), or
    refresh website (≤1/24h), toggle pages, edit FAQs -> Publish (draft until then)
F15 Usage/billing
    minutes metered (60s rounding) -> warning emails near cap -> auto-upgrade to
    next plan until manually downgraded; S27 plan/usage/invoices; cancel anytime,
    access to end of cycle (secondary sources)
```

## Components

| component | variants | states | used on |
| --- | --- | --- | --- |
| Plan card + monthly/annual toggle | 3 tiers, most-popular highlight | monthly/annual prices | S02, S03 |
| Scenario editor (name + when-to-use description + brief/fields) | message, appointment-link, booking, transfer, text-a-link | add disabled at plan limit + upgrade banner | S14, S16, S17, S18 |
| Settings section nav + Publish bar | 13 agent sections, 4 account sections | draft, unpublished-changes prompt, locked/upgrade prompt | S09–S27 |
| Toggle switch | feature on/off, per-page, per-calendar, per-notification-type | on, off, disabled (locked: needs setup or higher plan) | S10–S27 |
| Conversation row + channel badge | call, text, website chat/texting, Facebook, Instagram, Yelp; SPAM tag | unread (inferred), closed (24h window) | S07, S29 |
| Conversation detail | summary, transcript, recording, transfer record, takeover | live chat takeover join/leave note | S08 |
| Integration card | calendar, CRM, Zapier, social, Yelp, Shopify | connect, connected, in-progress/finish-setup, disconnect | S23 |
| Widget | chat panel, texting form | customised colour/text/placement; one active at a time | S21, S30 |
| Notification settings | email/SMS/push × conversation type, recipients | toggles save ~1s (account/integrations save immediately; agent settings need Publish) | S25 |
| Sample-call player | by scenario (cleaning, haircut, quote, HOA) | play/pause (inferred) | S01 |
| Usage meter | minutes used/included | warning state near cap (inferred) | S27 |

## Inferred data model

```
Account/Business  id, plan (professional|scale|growth|custom), billing cycle,
                  minutes included/used, trial state, issued number, area code
                  evidence: S02, S27, llms.txt   confidence: high
User              id, account_id, login email, role (inferred)
                  evidence: S26 users section   confidence: medium
BusinessProfile   name, name_pronunciation, address, primary_phone, email, overview,
                  core_services[], hours per weekday, service_areas[], notes,
                  training_sources (google profile, website), website_pages[]
                  (url, enabled), last_refresh_at
                  evidence: S10 help article   confidence: high
AgentProfile      name, voice_id, tone, languages[], greeting, legal_disclaimer on/off,
                  alternate_greeting, alternate all-day flag
                  evidence: S11, S12   confidence: high
FAQ               id, question, answer (max 20 per account)
                  evidence: S13   confidence: high
MessageScenario   id, name, description (when to use), brief, plan-limited count
                  evidence: S14   confidence: high
AppointmentScenario id, name, description, mode (link|direct), link_url, sms_text,
                  collect_email, calendar_ids[]
                  evidence: S16   confidence: high
TransferScenario  id, name, type (cold|warm|waterfall), numbers[] (≤5 waterfall),
                  availability schedule, collect_info_first (max 20 per account)
                  evidence: S18   confidence: high
TextLinkScenario  id, name/topic, url   evidence: S17   confidence: medium
SpamSettings      block_toll_free, detect_sales_hangup, block_before_connect,
                  blocked_numbers[]   evidence: S15   confidence: high
TrainingFile      id, filename, uploaded_at (Growth)  evidence: S19  confidence: medium
Conversation      id, channel (call|text|website_chat|website_texting|facebook|
                  instagram|yelp), caller name/phone, started_at, duration,
                  summary, transcript, recording_url, tags (SPAM), scenario matched,
                  transfer_attempt (scenario, numbers tried, outcome), status
                  (open|closed), crm_sync state
                  evidence: S07, S08, CRM + transfer articles   confidence: high
Contact (CRM-side) matched/created by phone, name filled if missing, never overwritten
                  evidence: CRM article   confidence: high
Integration       type (calendar|crm|zapier|social|yelp|shopify), provider, status,
                  settings (CRM new-contact filters, required fields)
                  evidence: S23   confidence: high
Widget            mode (chat|texting), colour/text/placement, texting number,
                  conversations metered   evidence: S21   confidence: high
NotificationRule  channel (email|sms|push), conversation_type, recipients[]
                  evidence: S25   confidence: high
CommerceSettings  toggles (find order w/o number, verify by phone, text tracking,
                  returns, auto-approve, cancel, address fix, product link,
                  phone orders, add items, save summary), tag->phrase map
                  evidence: S20   confidence: high
Subscription/AddOn plan, add-ons (website texting), payment method, invoices
                  evidence: S02, S27   confidence: medium
```

Relationships: Account 1-n Users, 1-1 BusinessProfile/AgentProfile/SpamSettings/
Widget, 1-n Scenarios (message/appointment/transfer/text-link), FAQs (≤20),
TrainingFiles, Conversations, Integrations (but exactly ≤1 CRM, ≤1 Shopify store,
≤1 Facebook Page, ≤1 Yelp business per account). Conversation n-1 scenario matched.
Multi-location: one account per location implied (Yelp article: separate account per
location); franchise central management is sales-led/custom (confidence: low-medium).

## Gap analysis vs FrontDesk AI v2 (what we already have / lack)

Already have (equal or ahead): simulated call with ring state/caller ID, consent
gate (they show no equivalent in public docs — keep ours), FAQ branch from business
settings, greeting + tone variants, after-hours mode, warm-transfer simulation with
owner briefing and no-answer fallback, callback queue (no public evidence they have
one — messages + notifications instead), caller directory with history/notes/
forget-caller, staff + service-duration diary with eligibility, reschedule/statuses/
manual booking/blocked slots (their booking writes to an external calendar; no
native diary found), analytics + ROI estimator (no analytics dashboard found in
their public docs beyond usage), 4 industry templates, English/Hindi/Hinglish
scripts (theirs English/Spanish), setup checklist, pricing/FAQ/enquiry sales wrapper,
transcript export, CSV/JSON log export.

Top must-haves we lack (from features.csv our_status=missing/partial, priority must):
1. Auto-training onboarding from Google profile/website (+ pages toggle, refresh,
   retrain) — their headline simplicity.
2. Message scenarios with plain-language briefs (+ AI-suggested brief, plan limits).
3. Unified conversations inbox across channels (calls/texts/chat/social) with
   channel filters — we have call logs only.
4. Website chat widget (free) and website texting lead capture.
5. Spam system: block list, toll-free block, sales-call detection + SPAM tag.
6. Transfer scenarios (≤20, schedules, cold/warm/waterfall) — we have one number.
7. Text-a-link scenarios mid-call; appointment-link-by-text mode.
8. Notifications system (email/SMS/push, per-type, recipients) + usage/billing
   meter, trial/plan gating UI.
9. Integrations catalogue UI (calendars, 18 CRMs, Zapier) — real connections parked.
10. Custom training file uploads; alternate greeting + legal disclaimer; service
    areas; name pronunciation; draft/publish settings; team users.
11. Mobile app / PWA with push + tap-to-call-back (real telephony phase).
12. Real telephony itself: issued number, forwarding, simultaneous calls, recording.

## Feature matrix

See `features.csv` (columns: feature, area, priority, original, clone, notes,
source_url, our_status). Must: 38, should: 31, could: 15, skip: 9 (total 93).
our_status across must/should/could: have 3, partial 26, missing 55. Every
must/should note states browser-demo-buildable vs backend/telephony/accounts/
payments-dependent (parked for VPS phase, UI + honest label only).

## Out of scope (cannot or should not be cloned)

- Their brand/name/logo/persona and visual identity; their marketing copy,
  testimonials, customer logos and usage statistics.
- Their demo phone number and carrier number inventory; licensed agent voices.
- Bland AI (or any vendor) internals, their prompts and scenario-matching logic,
  training data, and their customers' data/recordings.
- Their exact prices as our prices (copy the tiering pattern; price for India).
- US carrier forwarding-code tables verbatim (write our own India guides).
- Anything requiring their proprietary data or partner deals (e.g. their Yelp/
  Shopify app-store arrangements as-is; we integrate via public partner routes).

## Unverifiable from public sources (do not claim)

- Appointment reminders/confirmations by the agent: no evidence found (likely the
  calendar provider's job). Outbound calling: no evidence; positioned inbound-only.
- Analytics/reporting dashboard beyond usage: none found in help/admin guide.
- Recording retention period, data-security specifics, FAQ answers generally
  (questions visible, answers not in fetched text); exact Custom-tier features;
  team-seat limits/roles; whether CRM/social/Yelp/Shopify are truly all-plan
  (help articles say included on every plan — taken at face value, confidence high).
- Voice quality/latency (no test call made, per guardrails); real onboarding time;
  customer/call counts (vendor claims only).
- Overage auto-upgrade + 60s rounding: secondary sources quoting terms, not read
  in primary text this run (confidence medium-high).

## Size

Screens 30 (6 marketing/docs observed, 24 product inferred from public admin guide
+ help), flows 15, entities ~17. Hard parts: (1) real telephony — numbers,
forwarding, simultaneous calls, warm/waterfall transfer mechanics, recording;
(2) auto-training pipeline — Google profile/website ingestion, per-page control,
refresh/retrain, grounded answering; (3) integrations breadth — 4 calendars,
18 CRMs, Zapier, Meta/Yelp/Shopify, each with OAuth + sync rules; (4) multi-channel
inbox + notifications + mobile push; (5) accounts/billing/usage metering with plan
gating. Size: browser-demo parity slice (settings/scenarios/inbox/widget/spam/
gating UI + simulations) = M (a few weeks, much already exists in v2); full product
parity incl. telephony/integrations/apps = XL as one project — it is exactly our
Phase 1–4 VPS roadmap, so rescope by phase, not by feature count.

## Five-line summary

Core loop: forward your number, AI answers 24/7 from auto-trained business
knowledge, messages/books/transfers, owner gets summary+transcript+recording in a
unified inbox. Map: 30 screens, 15 flows, 93 features (38 must / 31 should /
15 could / 9 skip); we already have 3, partially have 26, lack 55. Hardest:
telephony + transfers, auto-training pipeline, integrations breadth (calendars/
18 CRMs/social/Shopify). Out of scope: their brand, copy, testimonials/stats,
numbers, voices, vendor internals and customer data. Next step: replica-architect
— split must-haves into browser-demo buildable now vs VPS-phase parked, and decide
where we deliberately differ (Hindi/Hinglish, consent, callbacks, transparent caps).
