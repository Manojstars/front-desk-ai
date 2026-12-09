# Telephony — Steps 3 & 6 (do these with Krishna, live, watching the numbers)

> ⚠️ This step spends money and changes live call routing. Krishna will show you
> the exact number + area code and every ID before you say yes. Keys go in
> `.env.local` only — never in chat.

## Step 3 — Get a call INTO the agent

1. Install LiveKit CLI, link the project:
   ```
   lk cloud auth
   ```
2. Carrier (guide default: Twilio):
   - Buy a local number (US local in the guide: ~$1.15/mo. For India, see README's India note — Twilio India numbers have KYC rules; Plivo/Telnyx may be easier. Decide BEFORE buying.)
   - Create an **Elastic SIP Trunk** (use the SIP-trunking product, NOT Programmable Voice — trunking is ~half the per-minute price).
   - Origination URI = the SIP URI from your **LiveKit project settings page**, exactly, with `;transport=tcp` appended:
     `sip:<something>.sip.livekit.cloud;transport=tcp`
     Guessing this = trunk accepts nothing, silently.
   - Attach the number to the trunk.
3. LiveKit inbound trunk (create once, reuse — never per call):
   ```
   lk sip inbound create   # listing the same number
   ```
4. Dispatch rule — individual, roomPrefix `call-`, agentName must be exactly `front-desk`:
   - ⚠️ An individual dispatch rule puts the caller's phone number in the room name, which lands in logs. That's how the guide is written; know it before going live.

**Done when:** agent prints a trunk ID + dispatch rule ID, and calling the number rings then goes quiet (pipe works, nobody home yet).

## Step 6 — Hand the call to you, then ship it

1. Twilio trunk → Termination tab: set a Termination SIP URI + a Credential List.
2. Create a LiveKit **outbound** trunk pointing at `<my-trunk>.pstn.twilio.com` with those credentials.
3. Put its ID in `.env.local` as `LIVEKIT_SIP_OUTBOUND_TRUNK`.
4. Test on `lk agent dev` FIRST. Make one real end-to-end call. Check the rows it wrote (callers / cases / calls).
5. Only then deploy — the moment you run the deploy command, every real caller reaches it:
   ```
   lk agent create
   lk agent status
   lk agent logs
   ```

**Done when:** your phone rings, you hear who is holding and what they want, you say yes, and you're talking to them. They heard hold music and none of the briefing.
