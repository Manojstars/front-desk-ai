import assert from "node:assert";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const core = require("../app.js");
const { generateSlots, attemptBook, rescheduleAppointment, nextFreeSlot, validPhone, normalizePhone, maskPhone, logsToCsv, seedState, seedFromTemplate, parseConsent, validateState, migrateV1toV2, analytics, buildDirectory, roiEstimate, esc, dateKey, isUrgentText, eligibleStaff, buildLogEntry, STRINGS, templateBusiness, slotStatusFor } = core;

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

console.log("\nAll "+n+" assertions passed.");
