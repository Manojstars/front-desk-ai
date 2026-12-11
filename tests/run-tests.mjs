import assert from "node:assert";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const core = require("../app.js");
const { generateSlots, attemptBook, rescheduleAppointment, nextFreeSlot, validPhone, normalizePhone, maskPhone, logsToCsv, seedState, seedFromTemplate, parseConsent, validateState, migrateV1toV2, analytics, buildDirectory, roiEstimate, esc, dateKey, isUrgentText, eligibleStaff, buildLogEntry, STRINGS, templateBusiness, slotStatusFor, migrateV2toV3, parseTrainingText, applyTrainingParse, refreshKnowledge,
  matchScenario, suggestScenarioBrief, matchTextLink, matchFaq, isTollFree, spamCheck, transferAvailable, pickTransferScenario,
  waterfallPlan, canAddScenario, usageMinutes, usageStatus, crmLogPreview, widgetAnswer, captureWidgetTexting, unifiedInbox,
  inboxFilter, pushNotification, saveDraft, publishDraft, discardDraft, greetingFor, overflowDecision, verifyOrderLookup,
  metaWindowOpen, quickStartItems, hoursForDay, PLANS, forgetCaller, isOutsideHours, pickTransferScenario: pickTransfer } = core;

let n = 0;
function ok(cond, msg){ n++; assert.ok(cond, msg); console.log("ok "+n+" - "+msg); }
function eq(a, b, msg){ n++; assert.strictEqual(a, b, msg+" (got "+JSON.stringify(a)+")"); console.log("ok "+n+" - "+msg); }

const now = new Date(); now.setHours(8, 0, 0, 0); // before opening so today's slots are not past
function freshState(){ return seedState(new Date(now)); }

// 1-2: v1-style booking still works; double-book same staff rejected
{
  const s = freshState(); s.appointments = [];
  const days = generateSlots(s.business, s.appointments, s.business.staff[0].id, now, "General consultation");
  const firstFree = days.flatMap(d=>d.slots.filter(x=>x.status==="free").map(x=>({date:d.date, time:x.time})))[0];
  ok(!!firstFree, "slots are generated");
  const r1 = attemptBook(s, firstFree, {callerName:"Test One", phone:"+91 98200 12345", service:"General consultation", staffId:s.business.staff[0].id}, now);
  ok(r1.ok, "v1-style booking succeeds");
  const r2 = attemptBook(s, firstFree, {callerName:"Test Two", phone:"+91 98200 12346", service:"General consultation", staffId:s.business.staff[0].id}, now);
  eq(r2.ok, false, "same-staff double-book rejected");
  eq(r2.reason, "taken", "double-book reason is taken");
}
// 3: per-staff parallel booking allowed
{
  const s = freshState(); s.appointments = [];
  const days = generateSlots(s.business, s.appointments, s.business.staff[0].id, now, "General consultation");
  const slot = days.flatMap(d=>d.slots.filter(x=>x.status==="free").map(x=>({date:d.date, time:x.time})))[0];
  ok(attemptBook(s, slot, {callerName:"A", phone:"+91 98200 12345", service:"General consultation", staffId:s.business.staff[0].id}, now).ok, "staff A books slot");
  ok(attemptBook(s, slot, {callerName:"B", phone:"+91 98200 12346", service:"General consultation", staffId:s.business.staff[1].id}, now).ok, "staff B can share the same time");
  const daysAfter = generateSlots(s.business, s.appointments, s.business.staff[0].id, new Date(slot.date+"T00:00:00"), "General consultation");
  const dayEntry = daysAfter.find(d=>d.date===slot.date);
  ok(dayEntry.slots.some(x=>x.time===slot.time && x.status==="taken"), "taken slot present with status taken for staff A");
  const daysB = generateSlots(s.business, s.appointments, s.business.staff[2].id, new Date(slot.date+"T00:00:00"), "General consultation");
  ok(daysB.find(d=>d.date===slot.date).slots.some(x=>x.time===slot.time && x.status==="free"), "third staff still free at same time");
}
// 4: duration respected near close and break
{
  const s = freshState(); s.appointments = [];
  const today = dateKey(now);
  eq(attemptBook(s, {date:today, time:"17:30"}, {callerName:"X", phone:"+91 98200 12345", service:"Health checkup", staffId:s.business.staff[0].id}, now).ok, false, "60-min service cannot start 30 min before close");
  eq(attemptBook(s, {date:today, time:"12:30"}, {callerName:"X", phone:"+91 98200 12345", service:"Health checkup", staffId:s.business.staff[0].id}, now).ok, false, "60-min service cannot run into the break");
  ok(attemptBook(s, {date:today, time:"12:00"}, {callerName:"X", phone:"+91 98200 12345", service:"General consultation", staffId:s.business.staff[0].id}, now).ok, "30-min service ending at break start is fine");
}
// 5: closed day yields no slots + booking rejected
{
  const s = freshState(); s.appointments = [];
  const days = generateSlots(s.business, s.appointments, s.business.staff[0].id, now);
  const closedDay = days.find(d=>d.closed);
  ok(!!closedDay, "a closed day exists in the horizon (Sunday)");
  eq(closedDay.slots.length, 0, "closed day yields no slots");
  eq(attemptBook(s, {date:closedDay.date, time:"10:00"}, {callerName:"X", phone:"+91 98200 12345", service:"General consultation", staffId:s.business.staff[0].id}, now).reason, "closed-day", "booking on closed day rejected");
}
// 6: reschedule frees old + books new
{
  const s = freshState(); s.appointments = [];
  const r = attemptBook(s, {date:dateKey(now), time:"10:00"}, {callerName:"Move Me", phone:"+91 98200 12345", service:"General consultation", staffId:s.business.staff[0].id}, now);
  ok(r.ok, "booked for reschedule test");
  const rs = rescheduleAppointment(s, r.appointment.id, {date:dateKey(now), time:"11:00"}, now);
  ok(rs.ok, "reschedule succeeds");
  eq(rs.appointment.time, "11:00", "new time recorded");
  ok(!!rs.appointment.rescheduledFrom, "rescheduledFrom recorded");
  ok(attemptBook(s, {date:dateKey(now), time:"10:00"}, {callerName:"Other", phone:"+91 98200 12346", service:"General consultation", staffId:s.business.staff[0].id}, now).ok, "old slot freed after reschedule");
}
// 7: parseConsent
eq(parseConsent("yes"), "yes", "parseConsent yes");
eq(parseConsent("Haan"), "yes", "parseConsent haan");
eq(parseConsent("ok"), "yes", "parseConsent ok");
eq(parseConsent("no"), "no", "parseConsent no");
eq(parseConsent("No, don't save"), "no", "parseConsent explicit no phrase");
eq(parseConsent("banana"), "unclear", "parseConsent banana is unclear (fail-closed)");
eq(parseConsent(""), "unclear", "parseConsent empty is unclear");
eq(parseConsent("maybe later"), "unclear", "parseConsent maybe is unclear");
// 8: validPhone
eq(validPhone("+91 98200 12345"), true, "validPhone +91 spaced");
eq(validPhone("098200 12345"), true, "validPhone leading 0");
eq(validPhone("9820012345"), true, "validPhone bare 10-digit");
eq(validPhone("12345"), false, "validPhone rejects short");
eq(validPhone("0000000000"), false, "validPhone rejects 0000000000");
eq(validPhone("abcdefghij"), false, "validPhone rejects letters");
eq(normalizePhone("+91 98200 12345"), "9820012345", "normalizePhone strips country code");
// 9: CSV injection guard
{
  const csv = logsToCsv([{id:"1", at:"x", callerName:"=2+5", phone:"+91 98200 12345", reason:"-cmd", urgency:"", summary:"@evil", outcome:"booked", handedOff:"no", consent:true}]);
  ok(csv.includes("'=2+5"), "CSV guard prefixes = cells");
  ok(csv.includes("'-cmd"), "CSV guard prefixes - cells");
  ok(csv.includes("'@evil"), "CSV guard prefixes @ cells");
}
// 10: migration
{
  const v1 = { business:{name:"Old Clinic", type:"clinic", open:"09:00", close:"17:00", services:["Checkup"], transfer:"+91 98111 00000"},
    logs:[{id:"l1", at:now.toISOString(), callerName:"Old Caller", phone:"+91 98200 12345", anonymous:false, reason:"Checkup", tried:"", urgency:"Routine", summary:"s", outcome:"callback", handedOff:"no", consent:true, appointmentId:null, sample:false}],
    appointments:[{id:"a1", date:dateKey(now), time:"10:00", callerName:"Old Caller", phone:"+91 98200 12345", service:"Checkup", status:"booked"}],
    theme:"dark" };
  const v2 = migrateV1toV2(v1, now);
  ok(!!v2 && v2.version===2, "migration produces v2 state");
  eq(v2.business.services[0].duration, 30, "migration adds default 30-min duration");
  eq(v2.callbacks.length, 1, "migration derives an open callback from callback log");
  eq(v2.callbacks[0].status, "open", "derived callback is open");
  { const dueExp = new Date(now.getTime()+86400000); dueExp.setHours(10,0,0,0); eq(v2.callbacks[0].due, dueExp.toISOString(), "migration callback due is derived from injected now, not wall clock"); }
  eq(v2.callers.length, 1, "migration derives caller directory from consented logs");
  eq(migrateV1toV2({garbage:true}, now), null, "malformed v1 migrates to null (reseed signal)");
  eq(migrateV1toV2(null, now), null, "null v1 migrates to null");
}
// 11: validateState
eq(validateState(freshState()), true, "validateState accepts seed");
eq(validateState({version:2}), false, "validateState rejects partial shape");
eq(validateState(null), false, "validateState rejects null");
{ const bad = freshState(); bad.business.services = ["string service"]; eq(validateState(bad), false, "validateState rejects v1-style string services"); }
// 12: analytics
{
  const s = freshState();
  const a = analytics(s, now);
  eq(a.byOutcome.booked, 1, "analytics counts booked outcome");
  eq(a.byDay.length, 7, "analytics byDay has 7 days");
  eq(a.byDay[6].date, dateKey(now), "analytics window ends at injected now, not wall clock");
  eq(a.byDay[6].count, 3, "analytics counts today's 3 seed logs under injected now");
  ok(Array.isArray(a.busiestSlots), "analytics busiestSlots is an array");
}
// 13: roiEstimate
{
  const r = roiEstimate(10, 1000);
  eq(r.monthlyAtRisk, 40000, "roi monthly at risk = 10*4*1000");
  eq(r.bookingsNeeded, 3, "roi bookings needed = ceil(2999/1000)");
}
// 14: directory
{
  const s = freshState();
  const dir = buildDirectory(s);
  const ananya = dir.find(c=>c.name==="Ananya Iyer");
  ok(!!ananya && ananya.visits>=1, "directory counts visits for consented caller");
  ok(!dir.some(c=>c.visits>0 && c.consentOnFile===false), "no-consent caller has no counted visits from logs");
  ok(dir.some(c=>c.name==="Vikram Rao" && c.consentOnFile===false), "known no-consent caller listed with consentOnFile false");
}
// 15: esc
eq(esc('a"b<c>&\''), "a&quot;b&lt;c&gt;&amp;&#39;", "esc escapes quotes and angle brackets for attributes");
// 16: misc core
ok(maskPhone("+91 98200 12345").includes("345"), "maskPhone shows last digits");
ok(!!nextFreeSlot(freshState().business, [], now), "nextFreeSlot finds a slot");
{ const s = seedFromTemplate("salon", new Date(now)); eq(s.business.type, "salon", "salon template seeds"); ok(s.callbacks.length>=1 && s.appointments.length>=1 && s.logs.length>=1, "template seed has logs/appointments/callback"); }

// 17: service->staff eligibility (real)
{
  const s = freshState(); s.appointments = [];
  const nurse = s.business.staff.find(x=>x.id==="st-nurse");
  const doctor = s.business.staff.find(x=>x.id==="st-asha");
  eq(eligibleStaff(s.business, "Vaccination").map(x=>x.id).join(","), "st-nurse", "Vaccination is nurse-only in eligibleStaff");
  eq(eligibleStaff(s.business, "General consultation").length, 3, "unmapped service allows all staff");
  const days = generateSlots(s.business, s.appointments, nurse.id, now, "Vaccination");
  const slot = days.flatMap(d=>d.slots.filter(x=>x.status==="free").map(x=>({date:d.date, time:x.time})))[0];
  const bad = attemptBook(s, slot, {callerName:"E", phone:"+91 98200 12345", service:"Vaccination", staffId:doctor.id}, now);
  eq(bad.ok, false, "ineligible staff rejected by attemptBook");
  eq(bad.reason, "staff-ineligible", "ineligible reason recorded");
  ok(attemptBook(s, slot, {callerName:"E", phone:"+91 98200 12345", service:"Vaccination", staffId:nurse.id}, now).ok, "eligible nurse can book Vaccination");
  const salon = seedFromTemplate("salon", new Date(now)); salon.appointments = [];
  eq(eligibleStaff(salon.business, "Bridal package").map(x=>x.id).join(","), "st-meera", "Bridal package is senior-stylist only");
}
// 18: parseConsent new phrases
eq(parseConsent("no problem"), "yes", "parseConsent 'no problem' is yes");
eq(parseConsent("No problem at all"), "yes", "parseConsent 'no problem at all' is yes");
eq(parseConsent("nahi"), "no", "parseConsent 'nahi' is no");
eq(parseConsent("bilkul nahi"), "no", "parseConsent 'bilkul nahi' is no (checked before haan/bilkul yes)");
eq(parseConsent("mat karo"), "no", "parseConsent 'mat karo' is no");
eq(parseConsent("bilkul"), "yes", "parseConsent bare 'bilkul' stays yes");
// 19: deep validation rejections
{ const b1 = freshState(); b1.logs = [null]; eq(validateState(b1), false, "validateState rejects logs:[null]"); }
{ const b2 = freshState(); b2.appointments = [null]; eq(validateState(b2), false, "validateState rejects appointments:[null]"); }
{ const b3 = freshState(); b3.callbacks = [null]; eq(validateState(b3), false, "validateState rejects callbacks:[null]"); }
{ const b4 = freshState(); b4.callers = [null]; eq(validateState(b4), false, "validateState rejects callers:[null]"); }
{ const b5 = freshState(); b5.business.services[0].duration = NaN; eq(validateState(b5), false, "validateState rejects NaN duration"); }
{ const b6 = freshState(); b6.business.open = "99:99"; eq(validateState(b6), false, "validateState rejects open 99:99"); }
{ const b7 = freshState(); b7.business.close = "08:00"; eq(validateState(b7), false, "validateState rejects close before open"); }
{ const b8 = freshState(); b8.logs = [{id:"x", at:"y", outcome:"booked", consent:"yes"}]; eq(validateState(b8), false, "validateState rejects non-boolean consent"); }
// 20: CSV space-prefix guard
{
  const csv = logsToCsv([{id:"1", at:"x", callerName:" =2+5", phone:"+91 98200 12345", reason:"r", urgency:"", summary:"s", outcome:"booked", handedOff:"no", consent:true}]);
  ok(csv.includes("' =2+5"), "CSV guard prefixes space-prefixed = cells");
}
// 21: attemptBook hardening
{
  const s = freshState(); s.appointments = [];
  eq(attemptBook(s, {date:"2026-13-45", time:"10:00"}, {callerName:"X", phone:"+91 98200 12345", service:"General consultation", staffId:s.business.staff[0].id}, now).reason, "bad-date", "attemptBook rejects invalid calendar date");
  const days = generateSlots(s.business, s.appointments, s.business.staff[0].id, now, "General consultation");
  const slot = days.flatMap(d=>d.slots.filter(x=>x.status==="free").map(x=>({date:d.date, time:x.time})))[0];
  eq(attemptBook(s, slot, {callerName:"X", phone:"+91 98200 12345", service:"General consultation", staffId:s.business.staff[0].id, duration:0}, now).reason, "bad-duration", "attemptBook rejects zero duration");
  eq(attemptBook(s, slot, {callerName:"X", phone:"+91 98200 12345", service:"General consultation", staffId:s.business.staff[0].id, duration:NaN}, now).reason, "bad-duration", "attemptBook rejects NaN duration");
  eq(attemptBook(s, slot, {callerName:"X", phone:"12345", service:"General consultation", staffId:s.business.staff[0].id}, now).reason, "phone", "attemptBook rejects invalid supplied phone");
  const r = attemptBook(s, slot, {callerName:"Snap", phone:"+91 98200 12345", service:"General consultation", staffId:s.business.staff[1].id}, now);
  ok(r.ok && r.appointment.staffName===s.business.staff[1].name, "attemptBook stores staffName snapshot at booking");
}
// 22: no-consent log entry keeps no transcript (buildLogEntry)
{
  const entry = buildLogEntry({data:{consent:false, callerName:"Secret", phone:"+91 98200 12345", service:"Vaccination"}, transcript:[{who:"caller", text:"hi"}], appointment:null, afterHours:false}, "no-consent", "no", 12);
  eq(entry.transcript.length, 0, "no-consent log entry stores empty transcript");
  eq(entry.callerName, null, "no-consent log entry stores no caller name");
  const entry2 = buildLogEntry({data:{consent:true, callerName:"Open", phone:"+91 98200 12345", service:"Vaccination"}, transcript:[{who:"caller", text:"hi"}], appointment:null, afterHours:false}, "ended", "no", 12);
  eq(entry2.transcript.length, 1, "consented log entry keeps transcript");
}
// 23: urgent detection + tone variants
eq(isUrgentText("This is an emergency, please help"), true, "isUrgentText detects emergency");
eq(isUrgentText("just a routine visit"), false, "isUrgentText ignores routine text");
{
  const b = templateBusiness("clinic");
  ok(STRINGS.en.greeting(b, "Professional") !== STRINGS.en.greeting(b, "Warm"), "en greeting changes with tone");
  ok(STRINGS.en.greeting(b, "Brief") !== STRINGS.en.greeting(b, "Warm"), "en brief greeting differs");
  ok(STRINGS.en.closingTone.Brief !== STRINGS.en.closingTone.Warm, "en closing changes with tone");
  ok(!!STRINGS.hi.greetingTone.Professional && !!STRINGS.hi.closingTone.Brief, "hi tone variants present");
  ok(!!STRINGS.hinglish.greetingTone.Brief && !!STRINGS.hinglish.closingTone.Professional, "hinglish tone variants present");
  ok(typeof STRINGS.en.askStaff==="string" && typeof STRINGS.hi.askNeededBy==="string" && typeof STRINGS.hinglish.noCallbackNoPhone==="string", "previously hard-coded agent lines live in STRINGS for all languages");
}

// 24: regression — the injected clock governs booking, not the wall clock.
// Before the fix, attemptBook compared the slot against `new Date()` internally, so the suite
// passed in the morning and failed every afternoon IST (and under TZ=Asia/Kolkata generally),
// even though tests simulated now=08:00. In-browser behaviour was correct; the core was not injectable.
{
  const s = freshState(); s.appointments = [];
  const staffId = s.business.staff[0].id;
  const days = generateSlots(s.business, s.appointments, staffId, now, "General consultation");
  const openDay = days.find(d=>!d.closed && d.slots.some(x=>x.time==="09:00"));
  ok(!!openDay, "regression: an open day with a 09:00 slot exists in the horizon");
  const at0800 = new Date(openDay.date+"T08:00:00");
  const at1500 = new Date(openDay.date+"T15:00:00");
  const slot = {date:openDay.date, time:"09:00"};
  const det = {callerName:"Clock Test", phone:"+91 98200 12345", service:"General consultation", staffId};
  ok(attemptBook(s, slot, det, at0800).ok, "regression: injected 08:00 lets the 09:00 booking succeed regardless of wall clock");
  const s2 = freshState(); s2.appointments = [];
  const past = attemptBook(s2, slot, det, at1500);
  eq(past.ok, false, "regression: injected 15:00 rejects the 09:00 slot");
  eq(past.reason, "past", "regression: rejection reason is past under the injected clock");
  eq(slotStatusFor(s2.business, s2.appointments, staffId, openDay.date, 9*60, 30, at0800), "free", "regression: slotStatusFor is free at injected 08:00");
  eq(slotStatusFor(s2.business, s2.appointments, staffId, openDay.date, 9*60, 30, at1500), "past", "regression: slotStatusFor is past at injected 15:00");
  const s3 = freshState(); s3.appointments = [];
  const rb = attemptBook(s3, {date:openDay.date, time:"10:00"}, det, at0800);
  ok(rb.ok, "regression: booked 10:00 under injected 08:00 for the reschedule check");
  const rPast = rescheduleAppointment(s3, rb.appointment.id, {date:openDay.date, time:"11:00"}, at1500);
  eq(rPast.ok, false, "regression: reschedule to 11:00 rejected under injected 15:00");
  eq(rPast.reason, "past", "regression: reschedule rejection reason is past");
  ok(rescheduleAppointment(s3, rb.appointment.id, {date:openDay.date, time:"11:00"}, at0800).ok, "regression: same reschedule succeeds under injected 08:00");
}

// 25: stuck-modal regression (2026-12-10 live bug): .modal-backdrop sets display:grid,
// which overrides the UA [hidden] rule — both modals rendered on load and Close appeared
// dead. Guard: the stylesheet must carry the global [hidden] override, and both modals
// must have backdrop click-to-close wired in app.js.
{
  const fs = await import("node:fs");
  const css = fs.readFileSync(new URL("../style.css", import.meta.url), "utf8");
  ok(/\[hidden\]\s*\{\s*display:\s*none\s*!important\s*\}/.test(css), "regression: style.css carries [hidden]{display:none!important} so modals/banners can actually hide");
  const js = fs.readFileSync(new URL("../app.js", import.meta.url), "utf8");
  ok(js.includes('$("helpModal").addEventListener("click"'), "regression: help modal closes on backdrop click");
  ok(js.includes('$("confirmModal").addEventListener("click"'), "regression: confirm modal closes on backdrop click");
}


// 26: v3 store, migration v2->v3 and v1->v3 chain, corrupt v3 reseeds (validate false)
{
  const s = freshState();
  eq(s.version, 3, "seed is store v3");
  eq(validateState(s), true, "validateState accepts v3 seed");
  ok(Array.isArray(s.scenarios) && s.scenarios.length===1, "v3 seed has a default message scenario");
  ok(s.transferScenarios.length===1 && s.transferScenarios[0].numbers[0]===s.business.transfer, "v3 seed transfer scenario derived from owner number");
  const v2 = { version:2, business:Object.assign({}, templateBusiness("clinic")), logs:s.logs, appointments:s.appointments,
    callbacks:s.callbacks, callers:s.callers, setup:s.setup, theme:"dark" };
  delete v2.business.pronunciation; delete v2.business.altGreeting;
  const v3 = migrateV2toV3(JSON.parse(JSON.stringify(v2)), now);
  ok(!!v3 && v3.version===3, "v2 fixture migrates to v3");
  eq(v3.logs.length, v2.logs.length, "migration preserves logs");
  eq(v3.appointments.length, v2.appointments.length, "migration preserves appointments");
  eq(v3.business.name, v2.business.name, "migration preserves business name");
  eq(v3.theme, "dark", "migration preserves theme");
  ok(v3.knowledge.faqs.length>=3, "migration derives FAQs from existing business fields");
  eq(validateState(v3), true, "migrated v3 validates");
  eq(migrateV2toV3({version:2, garbage:true}, now), null, "malformed v2 migrates to null (reseed signal)");
  eq(migrateV2toV3(null, now), null, "null v2 migrates to null");
  const corrupt = freshState(); corrupt.scenarios = [null];
  eq(validateState(corrupt), false, "corrupt v3 (scenarios:[null]) rejected -> reseed");
  const corrupt2 = freshState(); corrupt2.plan = {id:"nope"};
  eq(validateState(corrupt2), false, "corrupt v3 plan rejected");
  const v1 = { business:{name:"Old Clinic", type:"clinic", open:"09:00", close:"17:00", services:["Checkup"], transfer:"+91 98111 00000"},
    logs:[], appointments:[], theme:"light" };
  const chain = migrateV2toV3(migrateV1toV2(v1, now), now);
  ok(!!chain && chain.version===3 && chain.business.name==="Old Clinic", "v1 -> v2 -> v3 chain preserves business");
}
// 27: paste training parser + apply + 24h refresh rule (injected clock)
{
  const text = ["Bright Dental Studio","Address: 4, MG Road, Bengaluru","Email: care@brightdental.example","Phone: +91 98200 12345",
    "Hours: 9:00 am to 8:00 pm","Services: Cleaning, Braces, Implants","your-website.example/services",
    "Q: Do you accept walk-ins?","A: Yes, before 6 pm."].join("\n");
  const parsed = parseTrainingText(text);
  eq(parsed.name, "Bright Dental Studio", "parser extracts business name");
  eq(parsed.email, "care@brightdental.example", "parser extracts email");
  eq(parsed.open, "09:00", "parser extracts opening hour");
  eq(parsed.close, "20:00", "parser extracts closing hour");
  eq(parsed.services.join(","), "Cleaning,Braces,Implants", "parser extracts services");
  eq(parsed.faqs.length, 1, "parser extracts Q/A FAQ");
  ok(parsed.pages.some(pg=>pg.url.includes("your-website.example")), "parser extracts page URLs");
  const s = freshState();
  const applied = applyTrainingParse(s, parsed, now);
  ok(applied.includes("name") && s.business.name==="Bright Dental Studio", "apply writes parsed name");
  ok(s.knowledge.faqs.some(f=>f.q.includes("walk-ins")), "apply adds parsed FAQ");
  eq(refreshKnowledge(s, s.knowledge.sources[s.knowledge.sources.length-1].id, now).ok, false, "refresh inside 24h is refused (cooldown)");
  eq(refreshKnowledge(s, s.knowledge.sources[s.knowledge.sources.length-1].id, new Date(now.getTime()+25*3600000)).ok, true, "refresh after 24h allowed under injected clock");
  eq(parseTrainingText("").name, "", "parser on empty text invents nothing");
}
// 28: scenario matching, brief suggestion, text links, FAQ matching
{
  const s = freshState();
  const hit = matchScenario(s.scenarios, "I want to leave a message, please call me back");
  ok(!!hit && hit.id==="sc-message", "scenario matching routes leave-a-message intent");
  eq(matchScenario(s.scenarios, "banana weather today"), null, "unrelated text matches no scenario (fallback message)");
  ok(suggestScenarioBrief("Report query", s.business).includes("Local suggestion"), "suggested brief is labelled a local suggestion");
  ok(!!matchTextLink(s.textLinks, "please send directions"), "text-a-link matches directions topic");
  eq(matchTextLink(s.textLinks, "hello there"), null, "text-a-link no match returns null");
  ok(!!matchFaq(s.knowledge.faqs, "what are your fees please"), "FAQ matching finds fees answer");
}
// 29: spam system — blocked/toll-free rejected with 0 minutes, sales tagged
{
  const s = freshState();
  s.spam.blocked = ["+91 90000 11111"]; s.spam.blockTollFree = true; s.spam.detectSales = true;
  eq(spamCheck(s, "+91 90000 11111").action, "reject", "blocked number rejected at ring");
  eq(spamCheck(s, "+91 90000 11111").minutes, 0, "blocked rejection uses 0 minutes");
  eq(isTollFree("1800 123 4567"), true, "isTollFree detects 1800");
  eq(spamCheck(s, "1800 123 4567").reason, "toll-free", "toll-free blocked when toggle on");
  s.spam.blockTollFree = false;
  eq(spamCheck(s, "1800 123 4567").action, "allow", "toll-free allowed when toggle off");
  eq(spamCheck(s, "+91 98200 12345", "We sell discounted software subscriptions").action, "spam", "sales pitch detected as spam");
  eq(spamCheck(s, "+91 98200 12345", "I need an appointment").action, "allow", "normal caller allowed");
  const entry = buildLogEntry({data:{consent:false}, transcript:[{who:"caller",text:"buy now"}], appointment:null}, "spam", "no", 20);
  eq(entry.spam, true, "spam log entry tagged spam");
  eq(entry.callerName, null, "spam log stores no caller name");
}
// 30: transfer scenarios — availability, waterfall order/attempts, one attempt rule data
{
  const s = freshState();
  const wf = {id:"tr-wf", name:"Duty team", numbers:["+91 98111 00001","+91 98111 00002","+91 98111 00003"], type:"waterfall",
    days:[now.getDay()], from:"00:00", to:"23:59", collectFirst:true, enabled:true};
  s.transferScenarios = [wf];
  eq(transferAvailable(wf, now), true, "transfer scenario available inside its schedule (injected now)");
  const otherDay = Object.assign({}, wf, {days:[(now.getDay()+1)%7]});
  eq(transferAvailable(otherDay, now), false, "transfer scenario unavailable outside its days");
  eq(pickTransferScenario(s, now).id, "tr-wf", "pickTransferScenario returns the available scenario");
  const plan = waterfallPlan(wf, 1);
  eq(plan.map(x=>x.result).join(","), "no-answer,answered,not-tried", "waterfall attempts run in order and stop at the answer");
  eq(plan[0].ringSeconds, 30, "waterfall rings each number 30s (simulated)");
  eq(waterfallPlan(wf, null).every(x=>x.result==="no-answer"), true, "waterfall with no answer tries every number once");
}
// 31: usage metering, cap warning, plan gating (no silent auto-upgrade)
{
  const s = freshState(); s.plan.id = "starter";
  s.logs = [{id:"u1", at:now.toISOString(), outcome:"booked", consent:true, durationSec: 399*60}];
  eq(usageMinutes(s.logs, now), 399, "usage sums current-month call minutes under injected now");
  eq(usageStatus(s, now).warn, true, "usage warns near the cap");
  s.logs[0].durationSec = 410*60;
  const over = usageStatus(s, now);
  eq(over.over, 10, "usage overage minutes computed");
  ok(over.message.includes("no silent auto-upgrade"), "overage warns instead of auto-upgrading");
  s.logs.push({id:"u2", at:now.toISOString(), outcome:"spam", consent:false, durationSec:600});
  eq(usageMinutes(s.logs, now), 410, "spam minutes excluded from usage");
  const lastMonth = new Date(now.getFullYear(), now.getMonth()-1, 15, 10, 0, 0);
  s.logs = [{id:"u3", at:lastMonth.toISOString(), outcome:"booked", consent:true, durationSec:3600}];
  eq(usageMinutes(s.logs, now), 0, "last month's minutes do not count this month");
  s.scenarios = [{id:"a",name:"A",brief:"",questions:[],enabled:true},{id:"b",name:"B",brief:"",questions:[],enabled:true}];
  eq(canAddScenario(s).ok, false, "starter plan gates the 3rd message scenario (limit 2)");
  s.plan.id = "growth";
  eq(canAddScenario(s).ok, true, "growth plan allows more scenarios (limit 5)");
  eq(PLANS.starter.minutes, 400, "starter cap is about 400 minutes as planned");
}
// 32: CRM preview rules, widget answer + texting capture, inbox, notifications
{
  const s = freshState();
  const preview = crmLogPreview(s);
  ok(preview.some(r=>r.action==="match"||r.action==="create"), "CRM preview matches/creates from real local logs");
  ok(preview.some(r=>r.action==="skip" && /consent/i.test(r.why)), "CRM preview skips no-consent callers");
  s.logs.push({id:"spam1", at:now.toISOString(), outcome:"spam", consent:false, durationSec:10, callerName:null, summary:"spam"});
  ok(crmLogPreview(s).find(r=>r.id==="spam1").action==="skip", "CRM preview excludes spam when filter on");
  ok(widgetAnswer(s, "what are your fees?").length>3, "widget answers fees from knowledge");
  ok(/open/i.test(widgetAnswer(s, "when do you open?")), "widget answers hours");
  const before = s.conversations.length, cbBefore = s.callbacks.length;
  const cap = captureWidgetTexting(s, {name:"Meera", phone:"+91 98200 99999", message:"Need a slot"}, now);
  eq(cap.ok, true, "widget texting capture succeeds with valid phone");
  eq(s.conversations.length, before+1, "widget texting creates an inbox conversation");
  eq(s.callbacks.length, cbBefore+1, "widget texting creates a callback");
  eq(captureWidgetTexting(s, {name:"Meera", phone:"123"}, now).ok, false, "widget texting rejects bad phone");
  const inbox = unifiedInbox(s);
  ok(inbox.some(e=>e.channel==="call") && inbox.some(e=>e.channel==="chat") && inbox.some(e=>e.channel==="text"), "unified inbox merges calls, chats and texts");
  ok(inboxFilter(inbox, "chat", "", false).every(e=>e.channel==="chat"), "inbox channel filter works");
  ok(inboxFilter(inbox, "all", "", true).every(e=>e.spam), "inbox spam filter works");
  const ntf = pushNotification(s, {channel:"chat", summary:"New chat", spam:false}, now);
  ok(!!ntf && s.notifications.feed[0].id===ntf.id, "notification feed entry generated per conversation");
  ok(ntf.delivery.includes("VPS phase"), "notification delivery honestly labelled VPS phase");
  eq(pushNotification(s, {channel:"call", summary:"spam", spam:true}, now), null, "spam notifications off by default");
}
// 33: draft publish/discard, greeting alt+disclaimer, overflow, order verification, meta window, quick-start, per-day hours
{
  const s = freshState();
  const snap = JSON.parse(JSON.stringify(s.business)); snap.name = "Draft Name Clinic";
  saveDraft(s, snap, now);
  eq(s.business.name === "Draft Name Clinic", false, "draft does not change the live business before publish");
  eq(publishDraft(s).ok, true, "publish applies the draft");
  eq(s.business.name, "Draft Name Clinic", "published draft is live");
  saveDraft(s, snap, now); eq(discardDraft(s).ok, true, "discard drops the draft");
  eq(s.draft, null, "no draft after discard");
  const b = templateBusiness("clinic"); b.altGreeting = "Hello, we are on a holiday break."; b.disclaimerOn = true;
  const g = greetingFor(b, STRINGS.en, {afterHours:true});
  ok(g.includes("holiday break") && g.includes("AI assistant"), "alt greeting + disclaimer line used after hours");
  b.overflowOnly = true;
  eq(overflowDecision(b, now, false, false).answer, false, "overflow mode: team free -> team takes the call");
  eq(overflowDecision(b, now, true, false).answer, true, "overflow mode: team busy -> agent answers");
  eq(overflowDecision(b, now, false, true).answer, true, "overflow mode: after hours -> agent answers");
  const orders = s.commerce.sampleOrders;
  eq(verifyOrderLookup(orders, {orderNo:"FD-1001", phone:"+91 98200 12345"}).ok, true, "order lookup verifies by phone");
  eq(verifyOrderLookup(orders, {orderNo:"FD-1001", name:"Priya"}).ok, false, "order lookup: name alone never verifies");
  eq(metaWindowOpen({at:now.toISOString()}, now), true, "meta 24h window open for a fresh conversation");
  eq(metaWindowOpen({at:new Date(now.getTime()-25*3600000).toISOString()}, now), false, "meta 24h window closed after 24h");
  ok(quickStartItems(s).length>=6, "quick-start items derive from real state");
  const b2 = templateBusiness("clinic");
  b2.dayHours = {}; for(let d=0;d<7;d++) b2.dayHours[d] = {open:"10:00", close:"12:00", closed:d===0};
  eq(hoursForDay(b2, 1).open, "10:00", "per-day hours override applies");
  eq(hoursForDay(b2, 0).closed, true, "per-day closed flag applies");
  ok(!!STRINGS.es && STRINGS.es.greeting(b2).startsWith("Hola"), "basic Spanish greeting present");
}

// 34: QA regressions (replica-test, 2026-12-10) — corrupt-store validation,
// consent privacy in log entries, forget-caller erasure, plan gating,
// per-day outside-hours, and honesty copy.
{
  const noSetup = freshState(); delete noSetup.setup;
  eq(validateState(noSetup), false, "QA: validateState rejects v3 missing setup (boot crash before)");
  const noCommerce = freshState(); delete noCommerce.commerce;
  eq(validateState(noCommerce), false, "QA: validateState rejects v3 missing commerce");
  const badSources = freshState(); badSources.knowledge.sources = [null];
  eq(validateState(badSources), false, "QA: validateState rejects knowledge.sources:[null]");
  const badFeed = freshState(); badFeed.notifications.feed = [null];
  eq(validateState(badFeed), false, "QA: validateState rejects notifications.feed:[null]");
  const badNotes = freshState(); badNotes.knowledge.notes = 42;
  eq(validateState(badNotes), false, "QA: validateState rejects non-string knowledge notes");
  const v2NoSetup = { version:2, business:templateBusiness("clinic"), logs:[], appointments:[], callbacks:[], callers:[], theme:"light" };
  const migrated = migrateV2toV3(JSON.parse(JSON.stringify(v2NoSetup)), now);
  ok(!!migrated && !!migrated.setup, "QA: v2 without setup migrates with setup defaulted, not a boot crash");
  const msg = buildLogEntry({data:{consent:false, callerName:"Secret Name", scenarioName:"Leave a message", scenarioAnswers:["Q: private detail"]}, transcript:[]}, "message", "no", 30);
  ok(!msg.summary.includes("Secret Name") && !msg.summary.includes("private detail"), "QA: message log without consent stores no name/answers in summary");
  const info = buildLogEntry({data:{consent:false, callerName:"Known Name", faqTopic:"fees"}, transcript:[]}, "info", "no", 30);
  ok(info.callerName !== "Known Name" && !info.summary.includes("Known Name"), "QA: info log without consent stores no caller name");
  const spam = buildLogEntry({data:{consent:false}, transcript:[{who:"caller", text:"pitch"}]}, "spam", "no", 20);
  eq(spam.transcript.length, 0, "QA: spam log keeps no transcript without consent");
  const s = freshState();
  s.logs.push({id:"fg1", at:now.toISOString(), callerName:"Forget Me", phone:"+91 98200 77777", anonymous:false, reason:"Checkup", summary:"Forget Me called", outcome:"booked", consent:true, transcript:[{who:"caller",text:"hi"}], transferAttempts:[{number:"+91 98111 00000"}], textedLink:"your-website.example/book", scenario:"Leave a message"});
  s.conversations.push({id:"fg-conv", channel:"text", at:now.toISOString(), name:"Forget Me", phone:"+91 98200 77777", summary:"text from Forget Me", outcome:"callback", spam:false, messages:[{who:"caller",text:"hi"}]});
  s.notifications.feed.unshift({id:"fg-ntf", at:now.toISOString(), channel:"text", title:"New text", summary:"Forget Me asked for a callback", recipients:["Owner"], via:["email"], delivery:"x"});
  s.callers.push({name:"Forget Me", phone:"+91 98200 77777", note:"", consentOnFile:true});
  forgetCaller(s, "9820077777");
  const fgLog = s.logs.find(l=>l.id==="fg1");
  ok(fgLog.anonymous && !fgLog.summary.includes("Forget Me") && fgLog.transcript.length===0 && (fgLog.transferAttempts||[]).length===0 && !fgLog.textedLink, "QA: forgetCaller anonymises logs incl. transfer attempts and texted link");
  ok(!s.conversations.some(c=>c.id==="fg-conv"), "QA: forgetCaller removes widget/texting conversations");
  ok(!s.notifications.feed.some(f=>f.id==="fg-ntf"), "QA: forgetCaller removes notification feed entries naming them");
  ok(!s.callers.some(c=>c.name==="Forget Me"), "QA: forgetCaller removes directory entry");
  const gated = freshState(); gated.plan.id = "starter";
  gated.transferScenarios = [{id:"tr-wf2", name:"Duty", numbers:["+91 98111 00001"], type:"waterfall", days:[0,1,2,3,4,5,6], from:"00:00", to:"23:59", collectFirst:true, enabled:true}];
  eq(pickTransfer(gated, now), null, "QA: starter plan cannot run a waterfall transfer scenario (plan gating)");
  const b = templateBusiness("clinic"); b.dayHours = {}; for(let d=0;d<7;d++) b.dayHours[d] = {open:"10:00", close:"12:00", closed:d===0};
  const mon10 = new Date(now); mon10.setDate(mon10.getDate() + ((8 - mon10.getDay()) % 7 || 7)); mon10.setHours(10,30,0,0);
  eq(isOutsideHours(b, mon10), false, "QA: per-day hours govern outside-hours (open 10:00-12:00)");
  const mon9 = new Date(mon10); mon9.setHours(9,30,0,0);
  eq(isOutsideHours(b, mon9), true, "QA: 09:30 is outside per-day 10:00 open even though base open is 09:00");
}
{
  const fs = await import("node:fs");
  const js = fs.readFileSync(new URL("../app.js", import.meta.url), "utf8");
  const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const ringSlice = js.slice(js.indexOf("function showRing()"), js.indexOf("function declineCall()"));
  ok(!ringSlice.includes('outcome==="message"'), "QA regression: blocked-caller branch has no stray finishCall fragment (ReferenceError before)");
  ok(js.includes("if(showRing()===false) return;") || js.includes("showRing() && answerCall()"), "QA regression: auto-play does not answer a rejected/blocked call");
  ok(!html.includes("live voice agent answers in English today"), "QA honesty: page does not claim a live voice agent that is not deployed");
  ok(!js.includes("I have texted you"), "QA honesty: agent never claims a text was sent in the demo");
  ok(/href="style\.css\?v=\d+"/.test(html) && /src="app\.js\?v=\d+"/.test(html), "QA regression: asset URLs are versioned so a Pages rebuild never mixes new HTML with cached old CSS/JS (live widget breakage 2026-12-11)");
}

console.log("\nAll "+n+" assertions passed.");
