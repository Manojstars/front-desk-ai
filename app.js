"use strict";
/* FrontDesk AI demo v3 — vanilla JS. Pure core first (tested in Node), DOM after. Zero external URLs. */
const FD_STORE_KEY = "frontdesk-ai-v3";
const FD_V2_KEY = "frontdesk-ai-v2";
const FD_V1_KEY = "frontdesk-ai-v1";
const DAY_MS = 86400000;

const OUTCOMES = {
  "booked": { label: "Booked", pill: "pill-booked" },
  "transferred": { label: "Transferred", pill: "pill-transferred" },
  "callback": { label: "Callback promised", pill: "pill-callback" },
  "no-consent": { label: "No consent", pill: "pill-no-consent" },
  "ended": { label: "Ended early", pill: "pill-ended" },
  "info": { label: "Information given", pill: "pill-info" },
  "spam": { label: "Spam — ended", pill: "pill-spam" },
  "rejected": { label: "Blocked — not answered", pill: "pill-spam" },
  "message": { label: "Message taken", pill: "pill-callback" }
};
/* Planned pricing only (not on sale). India starter is our published plan;
   growth/scale prices are quoted at launch — US/UK range $79-149/mo. */
const PLANS = {
  starter: { id:"starter", label:"Starter", minutes:400, scenarioLimit:2, waterfall:false, trainingFiles:false, textingWidget:false,
    priceIN:"₹2,999/mo", priceUS:"$79/mo", note:"Capped at about 400 minutes. Overage ₹7-9/min (India), only after we warn you — never a silent auto-upgrade." },
  growth: { id:"growth", label:"Growth", minutes:1000, scenarioLimit:5, waterfall:true, trainingFiles:true, textingWidget:true,
    priceIN:"Quoted at launch", priceUS:"Within $79-149/mo", note:"For busier desks: waterfall transfers, training files and website texting." },
  scale: { id:"scale", label:"Scale", minutes:2000, scenarioLimit:Infinity, waterfall:true, trainingFiles:true, textingWidget:true,
    priceIN:"Custom quote", priceUS:"Custom quote", note:"Multi-location and high volume, by quote." }
};
const VOICE_STYLES = [
  {id:"warm-female",label:"Warm — female",pitch:1.05,rate:1.0},{id:"warm-male",label:"Warm — male",pitch:0.92,rate:1.0},
  {id:"bright-female",label:"Bright — female",pitch:1.18,rate:1.05},{id:"calm-male",label:"Calm — male",pitch:0.85,rate:0.94},
  {id:"professional-female",label:"Professional — female",pitch:1.0,rate:0.98},{id:"professional-male",label:"Professional — male",pitch:0.9,rate:0.98},
  {id:"friendly-female",label:"Friendly — female",pitch:1.12,rate:1.03},{id:"deep-male",label:"Deep — male",pitch:0.78,rate:0.95},
  {id:"soft-female",label:"Soft — female",pitch:1.08,rate:0.93},{id:"crisp-neutral",label:"Crisp — neutral",pitch:1.0,rate:1.08}
];
const SAMPLE_CALLS = [
  { id:"sample-booking", title:"Booking after hours", scenario:"A caller books tomorrow's slot at 9 pm.",
    lines:[["Agent","Hello, Sunrise Care Clinic. We are closed right now. I can book you for the next open day."],["Caller","Tomorrow morning, general consultation."],["Agent","Booked — 10:00 tomorrow. A confirmation preview is shown in the demo; nothing is sent."]] },
  { id:"sample-message", title:"Message scenario", scenario:"A caller leaves a detailed message for the team.",
    lines:[["Agent","I can take a message. What is it about, and how urgent is it?"],["Caller","My report is ready to discuss. This week is fine."],["Agent","Noted. The team gets your name, number and reason in one summary."]] },
  { id:"sample-spam", title:"Sales call ended politely", scenario:"A sales pitch is recognised and closed without wasting your minutes.",
    lines:[["Caller","We sell discounted software subscriptions for clinics..."],["Agent","Thank you, we are not looking to buy anything today. Goodbye."],["Record","Tagged SPAM in the inbox. No contact created."]] }
];

function pad(n){ return String(n).padStart(2,"0"); }
function dateKey(d){ return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate()); }
function timeToMin(t){ if(!t) return 0; const p=String(t).split(":").map(Number); return (p[0]||0)*60+(p[1]||0); }
function minToTime(m){ return pad(Math.floor(m/60))+":"+pad(m%60); }
function esc(v){ return String(v==null?"":v).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }

function normalizePhone(v){
  if(v==null) return null;
  let d = String(v).replace(/[^\d]/g,"");
  if(d.length===12 && d.startsWith("91")) d = d.slice(2);
  else if(d.length===11 && d.startsWith("0")) d = d.slice(1);
  if(d.length!==10) return null;
  if(!/^[6-9]\d{9}$/.test(d)) return null;
  return d;
}
function validPhone(v){ return normalizePhone(v)!==null; }
function formatPhone(v){
  const d = normalizePhone(v); if(!d) return v||"";
  return "+91 "+d.slice(0,5)+" "+d.slice(5);
}
function maskPhone(v){
  if(!v) return "—";
  const d = normalizePhone(v);
  if(!d) { const s=String(v); return s.length<=4 ? "••••" : s.slice(0,2)+" •••• "+s.slice(-2); }
  return "+91 •••• "+d.slice(-3);
}

const CONSENT_YES = ["yes","y","ok","okay","sure","haan","ha","hanji","fine","go ahead","yes please","that's fine","thats fine","alright","yep","yeah","consent","i consent","bilkul","theek hai","thik hai"];
const CONSENT_NO = ["no","n","nope","bilkul nahi","mat karo","nahi karo","nahi","nahin","don't","dont","do not","not ok","stop","refuse","never"];
function parseConsent(text){
  const t = String(text==null?"":text).trim().toLowerCase().replace(/[.!]+$/,"");
  if(!t) return "unclear";
  if(/^no problem( at all)?$/.test(t) || t.startsWith("no problem ")) return "yes";
  if(CONSENT_NO.some(w=> t===w || t.startsWith(w+" ") || t.startsWith(w+","))) return "no";
  if(/\bno\b/.test(t) && !/\bno problem\b/.test(t)) return "no";
  if(CONSENT_YES.some(w=> t===w)) return "yes";
  if(/^(yes|haan|ha|ok|okay|sure|fine)\b/.test(t)) return "yes";
  return "unclear";
}

const URGENT_WORDS = ["urgent","emergency","asap","immediately","right now","severe","critical","accident","bleeding","chest pain","unconscious","jaldi","bahut urgent","turant"];
function isUrgentText(text){
  const t = String(text==null?"":text).toLowerCase();
  return URGENT_WORDS.some(w=>t.includes(w));
}
function eligibleStaff(business, serviceName){
  const staff = (business&&business.staff)||[];
  const svc = ((business&&business.services)||[]).find(x=>x.name===serviceName);
  if(!svc || !Array.isArray(svc.staffIds) || !svc.staffIds.length) return staff.slice();
  return staff.filter(x=>svc.staffIds.includes(x.id));
}
function serviceDuration(business, serviceName){
  const s = (business.services||[]).find(x=>x.name===serviceName);
  return s ? (s.duration||30) : 30;
}
function slotStatusFor(business, appointments, staffId, dateStr, startMin, duration, now){
  const dayDate = new Date(dateStr+"T00:00:00");
  const slotDate = new Date(dayDate.getTime()+startMin*60000);
  if(slotDate <= now) return "past";
  const endMin = startMin + duration;
  for(const a of (appointments||[])){
    if(a.date!==dateStr) continue;
    if(a.status==="cancelled") continue;
    if(staffId && a.staffId && a.staffId!==staffId) continue;
    if(!staffId && a.staffId) continue;
    const aStart = timeToMin(a.time); const aEnd = aStart + (a.duration||30);
    if(startMin < aEnd && aStart < endMin) return "taken";
  }
  return "free";
}
function generateSlots(business, appointments, staffId, now, serviceName){
  now = now || new Date();
  const duration = serviceName ? serviceDuration(business, serviceName) : 30;
  const open = timeToMin(business.open), close = timeToMin(business.close); // per-day overrides applied below
  const breakStart = business.breakStart ? timeToMin(business.breakStart) : null;
  const breakEnd = business.breakEnd ? timeToMin(business.breakEnd) : null;
  const horizon = business.horizon || 7;
  const closedDays = business.closedDays || [];
  const out = [];
  for(let day=0; day<horizon; day++){
    const d = new Date(now.getTime()+day*DAY_MS); const key = dateKey(d);
    const label = d.toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"});
    const hd = hoursForDay(business, d.getDay());
    const dOpen = timeToMin(hd.open), dClose = timeToMin(hd.close);
    const closed = hd.closed;
    const slots = [];
    if(!closed){
      for(let m=dOpen; m<dClose; m+=30){
        if(m+duration>dClose) continue;
        if(breakStart!=null && breakEnd!=null && m<breakEnd && m+duration>breakStart) continue;
        slots.push({time:minToTime(m), status: slotStatusFor(business, appointments, staffId, key, m, duration, now)});
      }
    }
    out.push({date:key, label, closed, slots});
  }
  return out;
}
function attemptBook(state, slot, details, now){
  now = now || new Date();
  const business = state.business;
  if(!slot || !slot.date || !slot.time) return {ok:false, reason:"bad-slot"};
  if(!/^\d{4}-\d{2}-\d{2}$/.test(slot.date)) return {ok:false, reason:"bad-date"};
  const dp = slot.date.split("-").map(Number);
  const dchk = new Date(dp[0], dp[1]-1, dp[2]);
  if(dchk.getFullYear()!==dp[0] || dchk.getMonth()!==dp[1]-1 || dchk.getDate()!==dp[2]) return {ok:false, reason:"bad-date"};
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(slot.time)) return {ok:false, reason:"bad-slot"};
  if(details.phone) { if(!validPhone(details.phone)) return {ok:false, reason:"phone"}; }
  const service = details.service||"";
  const svcExists = (business.services||[]).some(s=>s.name===service) || service==="Blocked" || details.blocked;
  if(service && !svcExists) return {ok:false, reason:"no-service"};
  if(details.duration!=null && (!Number.isFinite(Number(details.duration)) || Number(details.duration)<=0)) return {ok:false, reason:"bad-duration"};
  const duration = details.duration!=null ? Number(details.duration) : (service && service!=="Blocked" ? serviceDuration(business, service) : 30);
  if(!Number.isFinite(duration) || duration<=0) return {ok:false, reason:"bad-duration"};
  const staffId = details.staffId || null;
  if(staffId && service && service!=="Blocked"){
    const elig = eligibleStaff(business, service);
    if(!elig.some(x=>x.id===staffId)) return {ok:false, reason:"staff-ineligible"};
  }
  const d = new Date(slot.date+"T00:00:00");
  const hd = hoursForDay(business, d.getDay());
  if(hd.closed) return {ok:false, reason:"closed-day"};
  const start = timeToMin(slot.time), open = timeToMin(hd.open), close = timeToMin(hd.close);
  if(start<open || start+duration>close) return {ok:false, reason:"outside-hours"};
  if(business.breakStart && business.breakEnd){
    const bs=timeToMin(business.breakStart), be=timeToMin(business.breakEnd);
    if(start<be && start+duration>bs) return {ok:false, reason:"break"};
  }
  const slotDT = new Date(d.getTime()+start*60000);
  if(slotDT <= now) return {ok:false, reason:"past"};
  const overlap = (state.appointments||[]).some(a=>{
    if(a.date!==slot.date || a.status==="cancelled") return false;
    if(staffId && a.staffId && a.staffId!==staffId) return false;
    if(!staffId && a.staffId) return false;
    const as=timeToMin(a.time), ae=as+(a.duration||30);
    return start<ae && as<start+duration;
  });
  if(overlap) return {ok:false, reason:"taken"};
  const staff = (business.staff||[]).find(s=>s.id===staffId);
  const appt = { id:"appt-"+Date.now()+"-"+Math.floor(Math.random()*1e5), date:slot.date, time:slot.time,
    callerName: details.callerName||"Caller", phone: details.phone||"", service: service||"Appointment",
    staffId: staffId, staffName: staff?staff.name:"", duration, status:"booked",
    sample: !!details.sample, manual: !!details.manual };
  state.appointments.push(appt);
  return {ok:true, appointment:appt};
}
function rescheduleAppointment(state, id, newSlot, now){
  const a = (state.appointments||[]).find(x=>x.id===id);
  if(!a) return {ok:false, reason:"not-found"};
  const old = {date:a.date, time:a.time};
  const backup = state.appointments;
  state.appointments = state.appointments.filter(x=>x.id!==id);
  const res = attemptBook(state, newSlot, {callerName:a.callerName, phone:a.phone, service:a.service, staffId:a.staffId, duration:a.duration}, now);
  if(!res.ok){ state.appointments = backup; return res; }
  res.appointment.id = a.id; res.appointment.rescheduledFrom = old.date+" "+old.time;
  res.appointment.sample = a.sample; res.appointment.manual = a.manual;
  return {ok:true, appointment:res.appointment};
}
function nextFreeSlot(business, appointments, now, staffId, serviceName){
  const days = generateSlots(business, appointments, staffId, now, serviceName);
  for(const d of days) for(const s of d.slots) if(s.status==="free") return {date:d.date, time:s.time, label:d.label};
  return null;
}
function csvCell(v){
  let s = String(v==null?"":v);
  if(/^[=+\-@\t\r]/.test(s.replace(/^[ \t]+/,""))) s = "'"+s;
  return '"'+s.replace(/"/g,'""')+'"';
}
function logsToCsv(logs){
  const head = ["id","at","callerName","phone","reason","urgency","summary","outcome","handedOff","consent","durationSec","staff","neededBy"];
  return [head.join(",")].concat((logs||[]).map(l=>head.map(h=>csvCell(l[h])).join(","))).join("\n");
}
function analytics(state, now){
  const logs = state.logs||[];
  const byOutcome = {};
  logs.forEach(l=>{ byOutcome[l.outcome]=(byOutcome[l.outcome]||0)+1; });
  const byDay = [];
  now = now || new Date();
  for(let i=6;i>=0;i--){
    const d = new Date(now.getTime()-i*DAY_MS); const k = dateKey(d);
    byDay.push({date:k, label:d.toLocaleDateString("en-IN",{weekday:"short"}), count: logs.filter(l=>dateKey(new Date(l.at))===k).length});
  }
  const slotCounts = {};
  (state.appointments||[]).filter(a=>a.status!=="cancelled").forEach(a=>{ slotCounts[a.time]=(slotCounts[a.time]||0)+1; });
  const busiestSlots = Object.keys(slotCounts).map(t=>({time:t,count:slotCounts[t]})).sort((a,b)=>b.count-a.count||a.time.localeCompare(b.time)).slice(0,3);
  return {byOutcome, byDay, busiestSlots};
}
function buildDirectory(state){
  const map = {};
  (state.callers||[]).forEach(c=>{
    const d = normalizePhone(c.phone); if(!d) return;
    map[d] = { name:c.name, phone:formatPhone(c.phone), visits:0, lastAt:null, lastOutcome:null, note:c.note||"", consentOnFile: !!c.consentOnFile };
  });
  (state.logs||[]).filter(l=>!l.anonymous && l.consent && l.phone).forEach(l=>{
    const d = normalizePhone(l.phone); if(!d) return;
    if(!map[d]) map[d] = { name:l.callerName||"Caller", phone:formatPhone(l.phone), visits:0, lastAt:null, lastOutcome:null, note:"", consentOnFile:true };
    map[d].visits += 1;
    if(!map[d].lastAt || new Date(l.at) > new Date(map[d].lastAt)){ map[d].lastAt = l.at; map[d].lastOutcome = l.outcome; }
    if(l.callerName) map[d].name = l.callerName;
  });
  return Object.values(map).sort((a,b)=> (b.lastAt||"").localeCompare(a.lastAt||""));
}
function forgetCaller(state, phoneKey){
  const key = normalizePhone(phoneKey||"") || phoneKey;
  const known = (state.callers||[]).find(c=>normalizePhone(c.phone)===key);
  const name = known ? known.name : "";
  (state.logs||[]).forEach(l=>{ if(normalizePhone(l.phone||"")===key){
    l.anonymous = true; l.callerName = null; l.phone = null; l.consent = false; l.transcript = [];
    l.reason = "Not recorded"; l.tried = ""; l.urgency = ""; l.neededBy = ""; l.staff = "";
    l.scenario = ""; l.textedLink = ""; l.transferAttempts = []; l.appointmentId = null;
    l.summary = "Caller record erased at their request. No details retained."; } });
  state.appointments = (state.appointments||[]).filter(a=>normalizePhone(a.phone||"")!==key);
  state.callbacks = (state.callbacks||[]).filter(cb=>normalizePhone(cb.phone||"")!==key);
  state.conversations = (state.conversations||[]).filter(c=>normalizePhone(c.phone||"")!==key);
  if(state.notifications && Array.isArray(state.notifications.feed))
    state.notifications.feed = state.notifications.feed.filter(f=>!(name && f.summary.includes(name)));
  state.callers = (state.callers||[]).filter(x=>normalizePhone(x.phone)!==key);
  return {ok:true};
}
function roiEstimate(missedPerWeek, avgValue){
  const missed = Math.max(0, Number(missedPerWeek)||0), val = Math.max(0, Number(avgValue)||0);
  const monthlyAtRisk = Math.round(missed*4*val);
  const bookingsNeeded = val>0 ? Math.ceil(2999/val) : 0;
  return { monthlyAtRisk, bookingsNeeded, monthlyCost: 2999 };
}

/* ---------------- Log entry builder (pure) ---------------- */
function buildLogEntry(callLike, outcome, handedOff, durationSec){
  const d = (callLike&&callLike.data)||{};
  const consent = !!d.consent;
  const appt = callLike ? callLike.appointment : null;
  const summary = outcome==="spam" ? "Sales/scam call detected and politely ended. Tagged SPAM. No contact created."
    : outcome==="rejected" ? "Blocked caller rejected before answering. No minutes used."
    : outcome==="message" && consent ? (d.callerName||"Caller")+" left a message"+(d.scenarioName?(" ("+d.scenarioName+")"):"")+". "+(d.scenarioAnswers?d.scenarioAnswers.join(" "):"")
    : !consent && outcome!=="info"
    ? "Caller declined consent. No details were stored."+(handedOff==="yes"?" Transferred without notes.":"")
    : outcome==="info" ? "Info caller called for information. "+(d.faqTopic?("Asked about "+d.faqTopic+". "):"")+"No booking made."
    : (d.callerName||"Caller")+" called about "+(d.service||"an enquiry")+". "+(d.tried?("Already tried: "+d.tried+". "):"")+(appt?("Booked "+appt.time+" on "+appt.date+". "):"")+(outcome==="transferred"?"Warm-transferred to the owner after a briefing.":outcome==="callback"?"Callback promised.":"Call closed.");
  const log = { id:"log-"+Date.now(), at:new Date().toISOString(),
    callerName: consent ? (d.callerName||null) : null,
    phone: consent ? (d.phone||null) : null, anonymous: !consent && outcome!=="info",
    reason: outcome==="spam" ? "Spam / sales" : outcome==="rejected" ? "Blocked number" : consent||outcome==="info" ? (d.service||d.scenarioName||d.faqTopic||"Enquiry") : "Not recorded",
    tried: consent?d.tried||"":"", urgency: consent?d.urgency||"":"", summary, outcome, handedOff, consent,
    appointmentId: appt?appt.id:null, sample:false, durationSec: durationSec||0, staff: d.staffName||"", neededBy: d.neededBy||"",
    transcript: consent ? ((callLike&&callLike.transcript)||[]).slice() : [], afterHours: !!(callLike&&callLike.afterHours),
    spam: outcome==="spam"||outcome==="rejected", scenario: d.scenarioName||"", transferAttempts: (callLike&&callLike.transferAttempts)||[],
    textedLink: d.textedLink||"" };
  if(outcome==="info"){ log.callerName = "Info caller"; }
  return log;
}

/* ---------------- Templates & seeds ---------------- */
function isoAt(now, dayOffset, h, m){ const d=new Date(now.getTime()+dayOffset*DAY_MS); d.setHours(h,m,0,0); return d.toISOString(); }
function templateBusiness(kind){
  const base = { open:"09:00", close:"18:00", closedDays:[0], breakStart:"13:00", breakEnd:"14:00", horizon:7, tone:"Warm", language:"en",
    pronunciation:"", email:"", overview:"", serviceAreas:[], altGreeting:"", altGreetingAllDay:false, disclaimerOn:false,
    appointmentMode:"direct", overflowOnly:false, agentName:"", voiceStyle:"warm-female", askName:true, askSpellName:false,
    collectEmail:false, dayHours:null };
  if(kind==="salon") return Object.assign({}, base, { name:"Glow & Grace Salon", type:"salon", open:"10:00", close:"20:00", closedDays:[1], breakStart:"14:00", breakEnd:"14:30",
    services:[{name:"Haircut",duration:45,staffIds:[]},{name:"Colouring",duration:90,staffIds:[]},{name:"Manicure and pedicure",duration:60,staffIds:[]},{name:"Bridal package",duration:120,staffIds:["st-meera"]}],
    staff:[{id:"st-meera",name:"Meera Kapoor",role:"Senior stylist"},{id:"st-jaya",name:"Jaya Nair",role:"Stylist"},{id:"st-rhea",name:"Rhea Bose",role:"Nail artist"}],
    transfer:"+91 98111 00000", greeting:"Hello, Glow & Grace Salon.", fees:"Haircut from ₹499; colouring from ₹2,499.", address:"2nd Floor, MG Road, Bengaluru", documents:"No documents needed. Please arrive 10 minutes early." });
  if(kind==="real-estate") return Object.assign({}, base, { name:"Skyline Properties", type:"real-estate", open:"09:30", close:"19:00", closedDays:[], breakStart:"13:30", breakEnd:"14:00",
    services:[{name:"Site visit",duration:60,staffIds:["st-arjun"]},{name:"Price enquiry",duration:30,staffIds:[]},{name:"Document verification",duration:45,staffIds:[]},{name:"Home loan help",duration:30,staffIds:[]}],
    staff:[{id:"st-arjun",name:"Arjun Mehta",role:"Sales lead"},{id:"st-divya",name:"Divya Rao",role:"Relationship manager"}],
    transfer:"+91 98111 00000", greeting:"Hello, Skyline Properties.", fees:"Brokerage 1% of sale value; site visits are free.", address:"Office 4, HSR Layout Sector 2, Bengaluru", documents:"For document verification, bring the sale deed copy and ID proof." });
  if(kind==="coaching") return Object.assign({}, base, { name:"ExcelEdge Coaching", type:"coaching", open:"08:00", close:"20:00", closedDays:[0], breakStart:"13:00", breakEnd:"14:00",
    services:[{name:"Free demo class",duration:60,staffIds:[]},{name:"Course enquiry",duration:30,staffIds:[]},{name:"Fee and batches",duration:30,staffIds:[]},{name:"Personal mentoring",duration:45,staffIds:["st-kavita"]}],
    staff:[{id:"st-kavita",name:"Kavita Singh",role:"Lead mentor"},{id:"st-rohan",name:"Rohan Verma",role:"Counsellor"}],
    transfer:"+91 98111 00000", greeting:"Hello, ExcelEdge Coaching.", fees:"Foundation course ₹24,000 per term; demo class is free.", address:"3rd Floor, Kota Towers, Indiranagar, Bengaluru", documents:"Bring last report card for the demo class assessment." });
  return Object.assign({}, base, { name:"Sunrise Care Clinic", type:"clinic",
    services:[{name:"General consultation",duration:30,staffIds:[]},{name:"Follow-up visit",duration:30,staffIds:[]},{name:"Health checkup",duration:60,staffIds:[]},{name:"Vaccination",duration:30,staffIds:["st-nurse"]}],
    staff:[{id:"st-asha",name:"Dr Asha Rao",role:"General physician"},{id:"st-vikram",name:"Dr Vikram Shah",role:"Paediatrician"},{id:"st-nurse",name:"Nurse Priya",role:"Nurse"}],
    transfer:"+91 98111 00000", greeting:"Hello, Sunrise Care Clinic.", fees:"Consultation ₹500; health checkup packages from ₹1,499.", address:"12, 100 Feet Road, Indiranagar, Bengaluru", documents:"Please bring previous prescriptions and any recent lab reports." });
}
function seedFromTemplate(kind, now){
  now = now || new Date();
  const b = templateBusiness(kind);
  const today = dateKey(now), tomorrow = dateKey(new Date(now.getTime()+DAY_MS)), plus2 = dateKey(new Date(now.getTime()+2*DAY_MS));
  const staff0 = b.staff[0], staff1 = b.staff[1]||b.staff[0];
  const svc0 = b.services[1] ? b.services[1].name : b.services[0].name;
  const svc1 = b.services[0].name;
  const returningName = "Ananya Iyer", returningPhone = "+91 98111 22233";
  const logs = [
    { id:"seed-1", at:isoAt(now,0,9,15), callerName:returningName, phone:returningPhone, anonymous:false, reason:svc0, tried:"Tried the basics first", urgency:"Routine",
      summary: returningName+" called about "+svc0+". Booked a slot.", outcome:"booked", handedOff:"no", consent:true, appointmentId:"seed-appt-1", sample:true, durationSec:142, staff:staff0.name, neededBy:"This week",
      transcript:[{who:"agent",text:"Hello, "+b.name+"."},{who:"caller",text:"I need "+svc0+"."}] },
    { id:"seed-2", at:isoAt(now,0,10,40), callerName:"Ravi Menon", phone:"+91 98450 67890", anonymous:false, reason:svc1, tried:"Nothing yet", urgency:"Routine",
      summary:"Ravi Menon called to ask about "+svc1+". Callback promised with details.", outcome:"callback", handedOff:"no", consent:true, appointmentId:null, sample:true, durationSec:96, staff:staff1.name, neededBy:"No rush", transcript:[] },
    { id:"seed-3", at:isoAt(now,0,11,5), callerName:null, phone:null, anonymous:true, reason:"Not recorded", tried:"", urgency:"",
      summary:"Caller declined consent. No details were stored. Transferred without notes.", outcome:"no-consent", handedOff:"yes", consent:false, appointmentId:null, sample:true, durationSec:38, staff:"", neededBy:"", transcript:[] }
  ];
  const appointments = [
    { id:"seed-appt-1", date:tomorrow, time:"10:00", callerName:returningName, phone:returningPhone, service:svc0, staffId:staff0.id, staffName:staff0.name, duration:serviceDuration(b,svc0), status:"booked", sample:true },
    { id:"seed-appt-2", date:plus2, time:"11:30", callerName:"Kiran Shah", phone:"+91 90080 11223", service:svc1, staffId:staff1.id, staffName:staff1.name, duration:serviceDuration(b,svc1), status:"booked", sample:true }
  ];
  const callbacks = [ { id:"seed-cb-1", callerName:"Ravi Menon", phone:"+91 98450 67890", reason:svc1+" details", due: isoAt(now,0,16,0), status:"open", sample:true, createdAt: isoAt(now,0,10,40) } ];
  const callers = [
    { name:returningName, phone:returningPhone, note:"", consentOnFile:true },
    { name:"Vikram Rao", phone:"+91 98200 99988", note:"Asked us not to save details.", consentOnFile:false }
  ];
  return withV3Defaults({ version:3, business:b, logs, appointments, callbacks, callers,
    setup:{ settingsSaved:false, templateChosen:true, callSimulated:false, appointmentBooked:false, callbackHandled:false, greetingCustomised:false },
    theme:"light" }, now, true);
}
function seedState(now){ return seedFromTemplate("clinic", now||new Date()); }
const TEMPLATES = { clinic:true, salon:true, "real-estate":true, coaching:true };

/* ---------------- Validation & migration ---------------- */
function isObj(x){ return x && typeof x==="object" && !Array.isArray(x); }
function isHHMM(t){ return typeof t==="string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t); }
function validateBusiness(b){
  if(!isObj(b)) return false;
  if(typeof b.name!=="string" || typeof b.open!=="string" || typeof b.close!=="string") return false;
  if(!isHHMM(b.open) || !isHHMM(b.close) || timeToMin(b.close) <= timeToMin(b.open)) return false;
  if(b.breakStart!=null && b.breakStart!=="" && !isHHMM(b.breakStart)) return false;
  if(b.breakEnd!=null && b.breakEnd!=="" && !isHHMM(b.breakEnd)) return false;
  if(!Array.isArray(b.services) || !b.services.every(x=>isObj(x)&&typeof x.name==="string"&&typeof x.duration==="number"&&Number.isFinite(x.duration)&&x.duration>0&&(!("staffIds" in x)||(Array.isArray(x.staffIds)&&x.staffIds.every(id=>typeof id==="string"))))) return false;
  if(!Array.isArray(b.staff) || !b.staff.every(x=>isObj(x)&&typeof x.id==="string"&&typeof x.name==="string")) return false;
  if(!Array.isArray(b.closedDays)) return false;
  if(b.dayHours!=null){
    if(!isObj(b.dayHours)) return false;
    for(let d=0;d<7;d++){ const h=b.dayHours[d]||b.dayHours[String(d)]; if(h==null) continue;
      if(!isObj(h) || typeof h.closed!=="boolean") return false;
      if(!h.closed && (!isHHMM(h.open)||!isHHMM(h.close)||timeToMin(h.close)<=timeToMin(h.open))) return false; }
  }
  return true;
}
function validateV2Shape(s){
  if(!isObj(s) || s.version!==2) return false;
  if(!validateBusiness(s.business)) return false;
  if(!Array.isArray(s.logs) || !s.logs.every(l=>isObj(l)&&typeof l.id==="string"&&typeof l.at==="string"&&typeof l.outcome==="string"&&typeof l.consent==="boolean")) return false;
  if(!Array.isArray(s.appointments) || !s.appointments.every(a=>isObj(a)&&typeof a.id==="string"&&typeof a.date==="string"&&typeof a.time==="string"&&typeof a.status==="string")) return false;
  if(!Array.isArray(s.callbacks) || !s.callbacks.every(c=>isObj(c)&&typeof c.id==="string"&&typeof c.status==="string"&&typeof c.callerName==="string")) return false;
  if(!Array.isArray(s.callers) || !s.callers.every(c=>isObj(c)&&typeof c.name==="string"&&typeof c.phone==="string")) return false;
  if(typeof s.theme!=="string") return false;
  return true;
}
function validateState(s){
  if(!isObj(s) || s.version!==3) return false;
  if(!validateBusiness(s.business)) return false;
  if(!Array.isArray(s.logs) || !s.logs.every(l=>isObj(l)&&typeof l.id==="string"&&typeof l.at==="string"&&typeof l.outcome==="string"&&typeof l.consent==="boolean")) return false;
  if(!Array.isArray(s.appointments) || !s.appointments.every(a=>isObj(a)&&typeof a.id==="string"&&typeof a.date==="string"&&typeof a.time==="string"&&typeof a.status==="string")) return false;
  if(!Array.isArray(s.callbacks) || !s.callbacks.every(c=>isObj(c)&&typeof c.id==="string"&&typeof c.status==="string"&&typeof c.callerName==="string")) return false;
  if(!Array.isArray(s.callers) || !s.callers.every(c=>isObj(c)&&typeof c.name==="string"&&typeof c.phone==="string")) return false;
  if(typeof s.theme!=="string") return false;
  if(!isObj(s.setup)) return false;
  if(!isObj(s.commerce) || !Array.isArray(s.commerce.sampleOrders)) return false;
  if(!isObj(s.knowledge) || !Array.isArray(s.knowledge.sources) || !Array.isArray(s.knowledge.pages) || !Array.isArray(s.knowledge.faqs) || !Array.isArray(s.knowledge.files)) return false;
  if(!s.knowledge.sources.every(x=>isObj(x)&&typeof x.id==="string"&&typeof x.label==="string")) return false;
  if(!s.knowledge.pages.every(x=>isObj(x)&&typeof x.id==="string"&&typeof x.url==="string")) return false;
  if(!s.knowledge.files.every(x=>isObj(x)&&typeof x.id==="string"&&typeof x.name==="string")) return false;
  if(typeof s.knowledge.notes!=="string") return false;
  if(!s.knowledge.faqs.every(f=>isObj(f)&&typeof f.q==="string"&&typeof f.a==="string")) return false;
  if(!Array.isArray(s.scenarios) || !s.scenarios.every(x=>isObj(x)&&typeof x.id==="string"&&typeof x.name==="string"&&Array.isArray(x.questions))) return false;
  if(!Array.isArray(s.transferScenarios) || !s.transferScenarios.every(x=>isObj(x)&&typeof x.id==="string"&&Array.isArray(x.numbers)&&["warm","cold","waterfall"].includes(x.type))) return false;
  if(!isObj(s.spam) || !Array.isArray(s.spam.blocked)) return false;
  if(!Array.isArray(s.textLinks) || !s.textLinks.every(x=>isObj(x)&&typeof x.topic==="string")) return false;
  if(!isObj(s.widget) || !["off","chat","texting"].includes(s.widget.mode)) return false;
  if(!Array.isArray(s.conversations) || !s.conversations.every(c=>isObj(c)&&typeof c.id==="string"&&["call","chat","text","social"].includes(c.channel))) return false;
  if(!isObj(s.notifications) || !Array.isArray(s.notifications.recipients) || !Array.isArray(s.notifications.feed) || !isObj(s.notifications.channels) || !isObj(s.notifications.types)) return false;
  if(!s.notifications.recipients.every(r=>isObj(r)&&typeof r.name==="string")) return false;
  if(!s.notifications.feed.every(f=>isObj(f)&&typeof f.id==="string"&&typeof f.summary==="string")) return false;
  if(!isObj(s.plan) || !PLANS[s.plan.id]) return false;
  if(!isObj(s.integrations) || !isObj(s.integrations.crmRules)) return false;
  if(!Array.isArray(s.team) || !s.team.every(t=>isObj(t)&&typeof t.name==="string"&&["owner","admin","viewer"].includes(t.role))) return false;
  if(!(s.draft===null || (isObj(s.draft)&&isObj(s.draft.business)))) return false;
  if(!isObj(s.forwarding) || !isObj(s.forwarding.checklist)) return false;
  if(!isObj(s.account)) return false;
  return true;
}
function migrateV1toV2(old, now){
  try{
    if(!isObj(old) || !isObj(old.business) || !Array.isArray(old.logs) || !Array.isArray(old.appointments)) return null;
    const ob = old.business;
    const kind = TEMPLATES[ob.type] ? ob.type : "clinic";
    const base = templateBusiness(kind);
    const services = (Array.isArray(ob.services)?ob.services:[]).map(s=> typeof s==="string" ? {name:s, duration:30} : {name:String(s.name||"Service"), duration: s.duration||30, staffIds: Array.isArray(s.staffIds)?s.staffIds:[]});
    const business = Object.assign({}, base, { name: ob.name||base.name, type: ob.type||base.type, open: ob.open||base.open, close: ob.close||base.close,
      services: services.length?services:base.services, transfer: ob.transfer||base.transfer });
    const logs = old.logs.map(l=>Object.assign({durationSec:0, staff:"", neededBy:"", transcript:[]}, l));
    const appointments = old.appointments.map(a=>Object.assign({staffId: business.staff[0].id, staffName: business.staff[0].name, duration:30}, a));
    now = now || new Date(); const due = new Date(now.getTime()+DAY_MS); due.setHours(10,0,0,0);
    const callbacks = logs.filter(l=>l.outcome==="callback").map((l,i)=>({ id:"cb-mig-"+i, callerName:l.callerName||"Caller", phone:l.phone||"", reason:l.reason||"Callback", due:due.toISOString(), status:"open", sample:!!l.sample, createdAt:l.at }));
    const callerMap = {};
    logs.filter(l=>!l.anonymous && l.consent && l.phone).forEach(l=>{ callerMap[l.phone]={name:l.callerName||"Caller", phone:l.phone, note:"", consentOnFile:true}; });
    const state = { version:2, business, logs, appointments, callbacks, callers:Object.values(callerMap),
      setup:{ settingsSaved:false, templateChosen:true, callSimulated:false, appointmentBooked:false, callbackHandled:false, greetingCustomised:false }, theme: old.theme||"light" };
    return validateV2Shape(state) ? state : null;
  }catch(e){ return null; }
}


/* ---------------- v3 core: knowledge, scenarios, spam, transfers, usage ---------------- */
function uid(prefix, now){ return prefix+"-"+((now?now.getTime():Date.now()))+"-"+Math.floor(Math.random()*1e5); }
function defaultFaqs(b){
  return [
    {id:"faq-fees", q:"What are your fees?", a:b.fees||"Fees are confirmed when you book."},
    {id:"faq-hours", q:"What are your opening hours?", a:"We are open "+b.open+" to "+b.close+"."},
    {id:"faq-address", q:"Where are you located?", a:b.address||"Address available on request."}
  ];
}
function withV3Defaults(state, now, seedSamples){
  now = now || new Date();
  const b = state.business;
  const defaults = { pronunciation:"", email:"", overview:"", serviceAreas:[], altGreeting:"", altGreetingAllDay:false,
    disclaimerOn:false, appointmentMode:"direct", overflowOnly:false, agentName:"", voiceStyle:"warm-female",
    askName:true, askSpellName:false, collectEmail:false, dayHours:null };
  Object.keys(defaults).forEach(k=>{ if(b[k]===undefined) b[k]=defaults[k]; });
  if(!state.knowledge) state.knowledge = {
    sources: seedSamples ? [{id:"src-sample", type:"paste", label:"Sample profile text (demo)", addedAt:now.toISOString(), lastTrainedAt:now.toISOString()}] : [],
    pages: seedSamples ? [
      {id:"page-home", url:"your-website.example/", title:"Home (sample)", enabled:true},
      {id:"page-services", url:"your-website.example/services", title:"Services (sample)", enabled:true},
      {id:"page-offers", url:"your-website.example/offers", title:"Offers (sample)", enabled:false}] : [],
    notes: [b.fees, b.documents].filter(Boolean).join("\n"),
    faqs: defaultFaqs(b), files: [] };
  if(!state.scenarios) state.scenarios = [
    {id:"sc-message", name:"Leave a message", brief:"Caller wants the team to call back. Collect what it is about, how urgent it is, and the best time to reach them.",
     questions:["What is the message about?","How urgent is it?","What is the best time to call you back?"], enabled:true}];
  if(!state.transferScenarios) state.transferScenarios = [
    {id:"tr-owner", name:"Owner", numbers: b.transfer?[b.transfer]:[], type:"warm", days:[0,1,2,3,4,5,6], from:"00:00", to:"23:59", collectFirst:true, enabled:true}];
  if(!state.spam) state.spam = { blocked:[], blockTollFree:false, detectSales:true };
  if(!state.textLinks) state.textLinks = [
    {id:"link-directions", topic:"directions", url:"your-website.example/directions"},
    {id:"link-booking", topic:"booking", url:"your-website.example/book"}];
  if(!state.widget) state.widget = { mode:"chat", colour:"teal", heading:"Chat with us" };
  if(!state.conversations) state.conversations = seedSamples ? [
    {id:"conv-sample-chat", channel:"chat", at:isoAt(now,0,9,50), name:"Website visitor (sample)", phone:"", summary:"Asked about fees in website chat. Answered from business knowledge.", outcome:"info", spam:false, sample:true, humanTakeover:false,
     messages:[{who:"caller",text:"What are your fees?"},{who:"agent",text:b.fees||"Fees are confirmed when you book."}]},
    {id:"conv-sample-social", channel:"social", at:isoAt(now,0,10,5), name:"Social DM (simulated sample)", phone:"", summary:"Simulated social message. Real social channels connect in the VPS phase.", outcome:"info", spam:false, sample:true, humanTakeover:false,
     messages:[{who:"caller",text:"Are you open on Sunday?"},{who:"agent",text:"Our hours are "+b.open+" to "+b.close+". Closed days are listed in settings."}]}
  ] : [];
  if(!state.notifications) state.notifications = {
    recipients:[{id:"rcpt-owner", name:"Owner", email:b.email||"", phone:b.transfer||""}],
    channels:{email:true, sms:true, push:false},
    types:{call:true, chat:true, text:true, social:true, spam:false}, feed:[] };
  if(!state.plan) state.plan = { id:"growth", region:"IN", trialEndsAt:new Date(now.getTime()+7*DAY_MS).toISOString(), annual:false };
  if(!state.integrations) state.integrations = { crmRules:{matchByPhone:true, createIfNew:true, excludeSpam:true, excludeHangups:true, excludeNoName:true}, connectedCrm:null };
  if(!state.team) state.team = [{id:"team-owner", name:"Owner", email:b.email||"", role:"owner"}];
  if(state.draft===undefined) state.draft = null;
  if(!state.forwarding) state.forwarding = { mode:"conditional", checklist:{}, testCallDone:false };
  if(!state.account) state.account = { recordingOn:true, smsCompliance:"not-verified", supportNote:"" };
  if(!state.setup) state.setup = { settingsSaved:false, templateChosen:true, callSimulated:false, appointmentBooked:false, callbackHandled:false, greetingCustomised:false };
  if(!state.commerce) state.commerce = { sampleOrders:[
    {orderNo:"FD-1001", phone:"+91 98200 12345", email:"priya@example.in", pin:"560038", status:"Sample order: packed, dispatch tomorrow."}] };
  state.version = 3;
  return state;
}
function migrateV2toV3(old, now){
  try{
    if(!validateV2Shape(old)) return null;
    const state = JSON.parse(JSON.stringify(old));
    withV3Defaults(state, now||new Date(), false);
    return validateState(state) ? state : null;
  }catch(e){ return null; }
}
function hoursForDay(business, dow){
  if(business.dayHours){
    const h = business.dayHours[dow] || business.dayHours[String(dow)];
    if(h) return { open:h.open||business.open, close:h.close||business.close, closed:!!h.closed };
  }
  return { open:business.open, close:business.close, closed:(business.closedDays||[]).includes(dow) };
}
function parseTrainingText(text){
  const raw = String(text||""); const lines = raw.split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
  const out = { name:"", phone:"", email:"", address:"", open:"", close:"", services:[], faqs:[], pages:[], overview:"" };
  const email = raw.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/); if(email) out.email = email[0];
  const phone = raw.match(/(?:\+91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}/); if(phone) out.phone = formatPhone(phone[0]) || phone[0];
  const toHHMM = (h,m,ap)=>{ let hh=Number(h); if(ap){ const a=ap.toLowerCase(); if(a.startsWith("p")&&hh<12)hh+=12; if(a.startsWith("a")&&hh===12)hh=0; } return pad(hh)+":"+pad(Number(m||0)); };
  const hours = raw.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*(?:-|–|to)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
  if(hours && (hours[3]||hours[6]||hours[2]||hours[5])){ out.open = toHHMM(hours[1],hours[2],hours[3]||hours[6]); out.close = toHHMM(hours[4],hours[5],hours[6]); }
  lines.forEach(l=>{
    const kv = l.match(/^([^:]{2,30}):\s*(.+)$/);
    if(kv){
      const k = kv[1].toLowerCase(), v = kv[2].trim();
      if(/^(name|business|clinic|salon|company)$/.test(k)) out.name = v;
      else if(/address|located/.test(k)) out.address = v;
      else if(/services?|offerings?/.test(k)) out.services = v.split(/[,;•]/).map(x=>x.trim()).filter(Boolean).slice(0,12);
      else if(/about|overview|description/.test(k)) out.overview = v;
      return;
    }
    const url = l.match(/\b((?:[a-z0-9-]+\.)+(?:com|in|co\.in|net|org|example)(?:\/[^\s]*)?)/i);
    if(url && !l.includes("@")) out.pages.push({url:url[1], title:url[1]});
  });
  for(let i=0;i<lines.length;i++){
    const q = lines[i].match(/^Q[:.)]\s*(.+)$/i);
    if(q && lines[i+1] && /^A[:.)]\s*/i.test(lines[i+1])) out.faqs.push({q:q[1].trim(), a:lines[i+1].replace(/^A[:.)]\s*/i,"").trim()});
  }
  if(!out.name && lines.length && lines[0].length<=60 && !lines[0].includes(":") && !lines[0].includes("@")) out.name = lines[0];
  if(!out.overview){ const long = lines.find(l=>l.length>80); if(long) out.overview = long.slice(0,300); }
  out.pages = out.pages.slice(0,200);
  return out;
}
function applyTrainingParse(state, parsed, now){
  now = now || new Date(); const b = state.business; const applied = [];
  if(parsed.name){ b.name = parsed.name; applied.push("name"); }
  if(parsed.email){ b.email = parsed.email; applied.push("email"); }
  if(parsed.address){ b.address = parsed.address; applied.push("address"); }
  if(parsed.overview){ b.overview = parsed.overview; applied.push("overview"); }
  if(parsed.open && parsed.close && timeToMin(parsed.close)>timeToMin(parsed.open)){ b.open=parsed.open; b.close=parsed.close; applied.push("hours"); }
  if(parsed.services && parsed.services.length){
    b.services = parsed.services.map(n=>{ const ex=(b.services||[]).find(s=>s.name.toLowerCase()===n.toLowerCase());
      return ex || {name:n, duration:30, staffIds:[]}; });
    applied.push("services");
  }
  if(parsed.faqs && parsed.faqs.length){
    parsed.faqs.forEach(f=>{ if(state.knowledge.faqs.length<20 && !state.knowledge.faqs.some(x=>x.q.toLowerCase()===f.q.toLowerCase()))
      state.knowledge.faqs.push({id:uid("faq",now), q:f.q, a:f.a}); });
    applied.push("faqs");
  }
  if(parsed.pages && parsed.pages.length){
    parsed.pages.forEach(pg=>{ if(state.knowledge.pages.length<200 && !state.knowledge.pages.some(x=>x.url===pg.url))
      state.knowledge.pages.push({id:uid("page",now), url:pg.url, title:pg.title||pg.url, enabled:true}); });
    applied.push("pages");
  }
  state.knowledge.sources.push({id:uid("src",now), type:"paste", label:"Pasted profile text", addedAt:now.toISOString(), lastTrainedAt:now.toISOString()});
  return applied;
}
function refreshKnowledge(state, sourceId, now){
  now = now || new Date();
  const src = state.knowledge.sources.find(x=>x.id===sourceId);
  if(!src) return {ok:false, reason:"not-found"};
  const last = src.lastTrainedAt ? new Date(src.lastTrainedAt).getTime() : 0;
  if(now.getTime()-last < DAY_MS) return {ok:false, reason:"cooldown", nextAt:new Date(last+DAY_MS).toISOString()};
  src.lastTrainedAt = now.toISOString();
  return {ok:true};
}
function wordSet(t){ return new Set(String(t||"").toLowerCase().replace(/[^a-z0-9\s]/g," ").split(/\s+/).filter(w=>w.length>2)); }
function overlapScore(text, target){
  const a = wordSet(text), b = wordSet(target); let n=0; a.forEach(w=>{ if(b.has(w)) n++; }); return n;
}
function matchScenario(scenarios, text){
  let best=null, bestScore=0;
  (scenarios||[]).filter(s=>s.enabled!==false).forEach(s=>{
    const score = overlapScore(text, s.name+" "+s.brief)*2 + overlapScore(text, s.name);
    if(score>bestScore){ bestScore=score; best=s; }
  });
  return bestScore>=2 ? best : null;
}
function suggestScenarioBrief(name, business){
  const svc = (business.services||[]).map(s=>s.name).slice(0,3).join(", ");
  return "Caller type: "+(name||"new caller")+". Greet them as "+business.name+", find out what they need"
    + (svc ? " (we offer "+svc+")" : "") + ", ask how urgent it is and the best callback time, then summarise for the team. "
    + "Local suggestion from your business details — edit it before use.";
}
function matchTextLink(links, text){
  const t = String(text||"").toLowerCase();
  return (links||[]).find(l=>l.topic && t.includes(l.topic.toLowerCase())) || null;
}
function matchFaq(faqs, text){
  let best=null, bestScore=0;
  (faqs||[]).forEach(f=>{ const sc = overlapScore(text, f.q); if(sc>bestScore){ bestScore=sc; best=f; } });
  return bestScore>=2 ? best : null;
}
function isTollFree(phone){
  const d = String(phone||"").replace(/[^\d]/g,"");
  return /^(1)?(800|888|877|866|855|844|833)\d{7}$/.test(d) || /^1800\d{6,7}$/.test(d) || /^1860\d{6,7}$/.test(d);
}
const SALES_WORDS = ["sell you","sales offer","discounted software","subscription offer","limited offer","buy now","marketing call","seo services","loan offer","credit card offer","we sell","promotional"];
function isSalesText(text){ const t=String(text||"").toLowerCase(); return SALES_WORDS.some(w=>t.includes(w)); }
function spamCheck(state, phone, text){
  const norm = normalizePhone(phone||"");
  const blocked = (state.spam.blocked||[]).some(x=>{ const bx=normalizePhone(x); return (norm&&bx&&norm===bx) || String(x).replace(/[^\d]/g,"")===String(phone||"").replace(/[^\d]/g,""); });
  if(blocked) return {action:"reject", reason:"blocked-number", minutes:0};
  if(state.spam.blockTollFree && isTollFree(phone)) return {action:"reject", reason:"toll-free", minutes:0};
  if(state.spam.detectSales && text && isSalesText(text)) return {action:"spam", reason:"sales-detected", minutes:0};
  return {action:"allow", reason:""};
}
function transferAvailable(sc, now){
  now = now || new Date();
  if(!sc || sc.enabled===false || !sc.numbers || !sc.numbers.length) return false;
  if(Array.isArray(sc.days) && sc.days.length && !sc.days.includes(now.getDay())) return false;
  const m = now.getHours()*60+now.getMinutes();
  return m>=timeToMin(sc.from||"00:00") && m<=timeToMin(sc.to||"23:59");
}
function pickTransferScenario(state, now, name){
  const waterfallAllowed = !state.plan || planLimits(state.plan.id).waterfall;
  const list = (state.transferScenarios||[]).filter(sc=>transferAvailable(sc, now) && (waterfallAllowed || sc.type!=="waterfall"));
  if(name){ const hit = list.find(sc=>sc.name.toLowerCase()===String(name).toLowerCase()); if(hit) return hit; }
  return list[0] || null;
}
function waterfallPlan(sc, answerIndex){
  const numbers = (sc.numbers||[]).slice(0,5);
  return numbers.map((num,i)=>({ number:num, ringSeconds:30,
    result: answerIndex==null ? "no-answer" : (i<answerIndex ? "no-answer" : i===answerIndex ? "answered" : "not-tried") }));
}
function planLimits(planId){ return PLANS[planId] || PLANS.starter; }
function canAddScenario(state){
  const lim = planLimits(state.plan.id).scenarioLimit;
  return { ok: state.scenarios.length < lim, limit: lim, used: state.scenarios.length };
}
function usageMinutes(logs, now){
  now = now || new Date();
  const sec = (logs||[]).filter(l=>{
    const d = new Date(l.at);
    return d.getFullYear()===now.getFullYear() && d.getMonth()===now.getMonth() && l.outcome!=="rejected" && l.outcome!=="spam";
  }).reduce((a,l)=>a+(Number(l.durationSec)||0),0);
  return Math.ceil(sec/60);
}
function usageStatus(state, now){
  const used = usageMinutes(state.logs, now);
  const cap = planLimits(state.plan.id).minutes;
  const over = Math.max(0, used-cap);
  return { used, cap, pct: cap?Math.min(100, Math.round(used/cap*100)):0,
    warn: used>=cap*0.8 && used<cap, over, overageLow: over*7, overageHigh: over*9,
    message: over>0 ? "Over the planned cap by "+over+" min. We warn you and let you choose — no silent auto-upgrade."
      : used>=cap*0.8 ? "Approaching the planned minute cap. We will warn you before any overage."
      : "Within the planned minute cap." };
}
function crmLogPreview(state){
  const rules = state.integrations.crmRules; const known = new Set((state.callers||[]).map(c=>normalizePhone(c.phone)).filter(Boolean));
  return (state.logs||[]).slice().sort((a,b)=>new Date(b.at)-new Date(a.at)).map(l=>{
    let action = "log", why = "Summary would be logged to the CRM (simulated preview).";
    if(rules.excludeSpam && (l.outcome==="spam"||l.outcome==="rejected"||l.spam)){ action="skip"; why="Excluded: spam filter on."; }
    else if(rules.excludeHangups && l.outcome==="ended" && (l.durationSec||0)<15){ action="skip"; why="Excluded: hang-up filter on."; }
    else if(!l.consent){ action="skip"; why="No consent — nothing personal is logged."; }
    else if(rules.excludeNoName && !l.callerName){ action="skip"; why="Excluded: no-name filter on."; }
    else if(rules.matchByPhone && l.phone && known.has(normalizePhone(l.phone))){ action="match"; why="Matched existing contact by phone. Existing data is never overwritten."; }
    else if(rules.createIfNew){ action="create"; why="New contact would be created, then the summary logged."; }
    else { action="skip"; why="Create-if-new is off and no match found."; }
    return { id:l.id, caller:l.callerName||"Anonymous caller", outcome:l.outcome, action, why };
  });
}
function widgetAnswer(state, text){
  const b = state.business; const t = String(text||"").toLowerCase();
  const faq = matchFaq(state.knowledge.faqs, text);
  if(faq) return faq.a;
  if(/fee|price|cost|charge/.test(t)) return b.fees || "Fees are confirmed when you book.";
  if(/hour|open|close|timing|when/.test(t)) return "We are open "+b.open+" to "+b.close+(b.closedDays&&b.closedDays.length?". Closed days are shown in our settings.":".");
  if(/where|address|location|reach/.test(t)) return b.address || "Address available on request.";
  if(/area|serve|locality|deliver/.test(t)) return (b.serviceAreas&&b.serviceAreas.length) ? "We serve "+b.serviceAreas.join(", ")+"." : "Tell us your area and the team will confirm coverage.";
  if(/book|appointment|slot/.test(t)) return b.appointmentMode==="link" ? "Use the booking link the team texts you, or leave your name and number here." : "I can help you book. Leave your name and phone, or call us and the front desk will book a slot.";
  const notes = state.knowledge.notes||"";
  const line = notes.split(/\n/).find(l=>l.trim() && overlapScore(text,l)>=2);
  if(line) return line.trim();
  return "I do not have that answer yet. Leave your name and number and the team will get back to you.";
}
function captureWidgetTexting(state, input, now){
  now = now || new Date();
  const name = String(input.name||"").trim(), phone = String(input.phone||"").trim(), message = String(input.message||"").trim();
  if(!name) return {ok:false, reason:"name"};
  if(!validPhone(phone)) return {ok:false, reason:"phone"};
  const conv = { id:uid("conv",now), channel:"text", at:now.toISOString(), name, phone:formatPhone(phone),
    summary:(message||"Website texting request")+" (simulated text — real SMS connects in the VPS phase)",
    outcome:"callback", spam:false, sample:false, humanTakeover:false,
    messages:[{who:"caller", text:message||"Please call me back."}] };
  state.conversations.push(conv);
  const due = new Date(now.getTime()+2*3600000);
  state.callbacks.push({id:uid("cb",now), callerName:name, phone:formatPhone(phone), reason:"Website texting: "+(message||"callback"), due:due.toISOString(), status:"open", sample:false, createdAt:now.toISOString()});
  return {ok:true, conversation:conv};
}
function unifiedInbox(state){
  const calls = (state.logs||[]).map(l=>({ id:"inbox-"+l.id, channel:"call", at:l.at, name:l.anonymous?"Anonymous caller":(l.callerName||"Caller"),
    phone:l.phone||"", summary:l.summary||"", outcome:l.outcome, spam:!!l.spam||l.outcome==="spam"||l.outcome==="rejected",
    sample:!!l.sample, messages:l.transcript||[], logId:l.id }));
  const rest = (state.conversations||[]).map(c=>Object.assign({}, c, {spam:!!c.spam}));
  return calls.concat(rest).sort((a,b)=>new Date(b.at)-new Date(a.at));
}
function inboxFilter(entries, channel, query, spamOnly){
  const q = String(query||"").trim().toLowerCase();
  return (entries||[]).filter(e=>{
    if(channel && channel!=="all" && e.channel!==channel) return false;
    if(spamOnly && !e.spam) return false;
    if(q && ![e.name,e.phone,e.summary,e.outcome].join(" ").toLowerCase().includes(q)) return false;
    return true;
  });
}
function pushNotification(state, entry, now){
  now = now || new Date();
  const n = state.notifications;
  if(n.types[entry.channel]===false) return null;
  if(entry.spam && !n.types.spam) return null;
  const chans = Object.keys(n.channels).filter(k=>n.channels[k]);
  const item = { id:uid("ntf",now), at:now.toISOString(), channel:entry.channel, title:"New "+entry.channel+" conversation",
    summary:entry.summary||"", recipients:n.recipients.map(r=>r.name), via:chans,
    delivery:"In-app feed only in this demo. Email/SMS/push sending connects in the VPS phase." };
  n.feed.unshift(item); n.feed = n.feed.slice(0,50);
  return item;
}
function saveDraft(state, businessSnapshot, now){
  state.draft = { business: JSON.parse(JSON.stringify(businessSnapshot)), savedAt:(now||new Date()).toISOString() };
  return state.draft;
}
function publishDraft(state){
  if(!state.draft) return {ok:false, reason:"no-draft"};
  state.business = JSON.parse(JSON.stringify(state.draft.business));
  state.draft = null;
  return {ok:true};
}
function discardDraft(state){ const had = !!state.draft; state.draft = null; return {ok:had}; }
function greetingFor(business, strings, opts){
  opts = opts || {};
  let line;
  if(opts.afterHours && business.altGreeting) line = business.altGreeting;
  else if(business.altGreetingAllDay && business.altGreeting) line = business.altGreeting;
  else if(opts.afterHours) line = strings.closedGreeting(business);
  else line = strings.greeting(business, business.tone);
  if(business.disclaimerOn) line += " This call is answered by an AI assistant and may be recorded with your consent.";
  return line;
}
function isOutsideHours(business, now){
  now = now || new Date();
  const hd = hoursForDay(business, now.getDay());
  if(hd.closed) return true;
  const m = now.getHours()*60+now.getMinutes();
  return m < timeToMin(hd.open) || m >= timeToMin(hd.close);
}
function overflowDecision(business, now, teamBusy, afterHours){
  if(afterHours) return {answer:true, reason:"after-hours"};
  if(!business.overflowOnly) return {answer:true, reason:"always-on"};
  return teamBusy ? {answer:true, reason:"overflow-team-busy"} : {answer:false, reason:"overflow-team-free"};
}
function verifyOrderLookup(orders, input){
  const order = (orders||[]).find(o=>o.orderNo===String(input.orderNo||"").trim());
  if(!order) return {ok:false, reason:"not-found"};
  const phoneOk = input.phone && normalizePhone(input.phone) && normalizePhone(input.phone)===normalizePhone(order.phone);
  const emailOk = input.email && String(input.email).trim().toLowerCase()===String(order.email).toLowerCase();
  const pinOk = input.pin && String(input.pin).trim()===String(order.pin);
  if(!(phoneOk||emailOk||pinOk)) return {ok:false, reason:"verification-failed", note:"Name alone never counts as verification."};
  return {ok:true, status:order.status};
}
function metaWindowOpen(conversation, now){
  now = now || new Date();
  const last = conversation && conversation.at ? new Date(conversation.at).getTime() : 0;
  return now.getTime()-last < DAY_MS;
}
function quickStartItems(state){
  const s = state.setup||{};
  return [
    {done:!!s.templateChosen, label:"Pick your business type", hint:"Template cards above the simulator."},
    {done:state.knowledge.sources.length>0, label:"Train from your profile text", hint:"Paste website or profile text in Knowledge and training."},
    {done:!!s.settingsSaved, label:"Save business details", hint:"Business settings, then Publish if you used a draft."},
    {done:state.scenarios.length>0, label:"Set a message scenario", hint:"Tell the agent what to collect from each caller type."},
    {done:!!s.callSimulated, label:"Run a test call", hint:"Simulate an incoming call."},
    {done:state.forwarding.testCallDone, label:"Finish the forwarding checklist", hint:"Forwarding guide section. Real forwarding connects in the VPS phase."},
    {done:state.widget.mode!=="off", label:"Turn on the website widget", hint:"Chat or texting — one at a time."}
  ];
}

/* ---------------- Agent script strings ---------------- */
const STRINGS = {
  en: { greeting:(b,tone)=> tone==="Professional" ? ("Good day, thank you for calling "+b.name+".") : tone==="Brief" ? (b.name+".") : (b.greeting||("Hello, "+b.name+".")),
    greetingTone:{ Warm:(b)=>b.greeting||("Hello, "+b.name+"."), Professional:(b)=>"Good day, thank you for calling "+b.name+".", Brief:(b)=>b.name+"." },
    closingTone:{ Warm:"Thank you for calling. Goodbye.", Professional:"Thank you for your time. We will be in touch if anything changes. Goodbye.", Brief:"Thanks. Goodbye." }, disclosure:"I'm the AI front desk. I can take a few details and get you booked in or connected to the team.",
    consentAsk:"Is it OK if I save your details for this call?", consentReask:"I want to be sure — may I save your details for this call? A simple yes or no is fine.",
    knownConsent:(n)=>"Welcome back, "+n+". I have your details from last time — fine to use them for this call?",
    noConsentKnown:"You asked us not to save details, so I won't. Let me connect you to the team.",
    closedGreeting:(b)=>"Hello, "+b.name+". We're closed right now. I can book you for the next open day or arrange a callback.",
    askName:"Thank you. What's your name?", askPhone:(n)=>"And the best phone number for you, "+n+"?", phoneFromLine:(p)=>"I see you're calling from "+p+". I'll use that number — tell me if a different one is better.",
    askIntent:"How can I help today?", askService:"What can we help with today?", askTried:"Have you already tried anything for this, or spoken to us about it before?",
    askUrgency:"How urgent is it, and by when do you need it?", confirmReadback:(d)=>"Just to check — "+d.name+", "+d.service+" with "+d.staff+", "+d.when+". Shall I book it?",
    booked:(d)=>"Booked — "+d.service+" with "+d.staff+" at "+d.when+".", faqMore:"Anything else I can help with?", transferLine:"Let me brief the team and connect you.",
    closing:"Thank you for calling. Goodbye.", callbackPromise:"The team will call you back within 2 hours.", emergency:"If this is a medical emergency, hang up and call 112 / your nearest hospital.",
    askStaff:"Who would you like to see?", askExtraSalon:"Any preferred stylist?", askExtraRealEstate:"Which locality and budget should we note? For example: HSR Layout, \u20B980 lakh.", askExtraCoaching:"Which batch do you prefer?",
    askNeededBy:"By when do you need it?", faqAsk:"What would you like to know?", faqHours:(b)=>"We are open "+b.open+" to "+b.close+".",
    faqFeesFallback:"Fees are confirmed when you book.", faqAddressFallback:"Address available on request.", faqDocumentsFallback:"No specific documents needed.",
    noAnswerOpener:"Sorry, the team can't pick up right now.", noCallbackNoPhone:"The team can't call you back without a number, so please call us during opening hours and we will help you then.", slotIntro:"Here are the available slots. Pick the one that suits you." },
  hi: { greeting:(b,tone)=> tone==="Professional" ? ("नमस्कार, "+b.name+" में कॉल करने के लिए धन्यवाद।") : tone==="Brief" ? (b.name+"।") : ("नमस्ते, "+b.name+"।"),
    greetingTone:{ Warm:(b)=>"नमस्ते, "+b.name+"।", Professional:(b)=>"नमस्कार, "+b.name+" में कॉल करने के लिए धन्यवाद।", Brief:(b)=>b.name+"।" },
    closingTone:{ Warm:"कॉल करने के लिए धन्यवाद। अलविदा।", Professional:"आपके समय के लिए धन्यवाद। ज़रूरत पड़ने पर हम संपर्क करेंगे। अलविदा।", Brief:"धन्यवाद। अलविदा।" }, disclosure:"मैं AI फ्रंट डेस्क हूँ। मैं आपकी जानकारी लेकर बुकिंग कर सकती हूँ या टीम से जोड़ सकती हूँ।",
    consentAsk:"क्या मैं इस कॉल के लिए आपकी जानकारी सहेज सकती हूँ?", consentReask:"कृपया स्पष्ट बताएं — क्या मैं आपकी जानकारी सहेज सकती हूँ? हाँ या ना कहें।",
    knownConsent:(n)=>"फिर से स्वागत है, "+n+"। मेरे पास पिछली बार की जानकारी है — क्या मैं इस कॉल के लिए उसका उपयोग करूँ?",
    noConsentKnown:"आपने जानकारी न सहेजने को कहा था, इसलिए मैं नहीं सहेजूँगी। मैं आपको टीम से जोड़ती हूँ।",
    closedGreeting:(b)=>"नमस्ते, "+b.name+"। हम अभी बंद हैं। मैं अगले खुले दिन के लिए बुकिंग कर सकती हूँ या कॉलबैक की व्यवस्था कर सकती हूँ।",
    askName:"धन्यवाद। आपका नाम क्या है?", askPhone:(n)=>"और आपका सबसे अच्छा फ़ोन नंबर, "+n+"?", phoneFromLine:(p)=>"आप "+p+" से कॉल कर रहे हैं। मैं यही नंबर उपयोग करूँगी — अगर कोई और नंबर बेहतर है तो बताएं।",
    askIntent:"मैं आज आपकी कैसे मदद कर सकती हूँ?", askService:"आज हम आपकी क्या मदद कर सकते हैं?", askTried:"क्या आपने इसके लिए पहले कुछ प्रयास किया है, या हमसे पहले बात की है?",
    askUrgency:"यह कितना ज़रूरी है, और आपको कब तक चाहिए?", confirmReadback:(d)=>"बस पुष्टि कर लूँ — "+d.name+", "+d.service+", "+d.staff+" के साथ, "+d.when+"। क्या मैं बुक कर दूँ?",
    booked:(d)=>"बुक हो गया — "+d.service+", "+d.staff+" के साथ, "+d.when+"।", faqMore:"क्या मैं और कुछ मदद कर सकती हूँ?", transferLine:"मैं टीम को जानकारी देकर आपको जोड़ती हूँ।",
    closing:"कॉल करने के लिए धन्यवाद। अलविदा।", callbackPromise:"टीम 2 घंटे के भीतर आपको कॉल करेगी।", emergency:"यदि यह चिकित्सीय आपात स्थिति है, तो फ़ोन रखकर 112 पर कॉल करें / निकटतम अस्पताल जाएँ।",
    askStaff:"आप किससे मिलना चाहेंगे?", askExtraSalon:"क्या कोई पसंदीदा स्टाइलिस्ट है?", askExtraRealEstate:"कौन-सा इलाका और बजट नोट करूँ? उदाहरण: HSR Layout, \u20B980 लाख।", askExtraCoaching:"आप कौन-सा बैच पसंद करेंगे?",
    askNeededBy:"आपको यह कब तक चाहिए?", faqAsk:"आप क्या जानना चाहेंगे?", faqHours:(b)=>"हम "+b.open+" से "+b.close+" तक खुले हैं।",
    faqFeesFallback:"शुल्क बुकिंग के समय बताया जाएगा।", faqAddressFallback:"पता अनुरोध पर उपलब्ध है।", faqDocumentsFallback:"कोई विशेष दस्तावेज़ आवश्यक नहीं है।",
    noAnswerOpener:"क्षमा करें, टीम अभी फ़ोन नहीं उठा पा रही है।", noCallbackNoPhone:"बिना नंबर के टीम आपको वापस कॉल नहीं कर सकती, इसलिए कृपया खुलने के समय में हमें कॉल करें, हम तब आपकी मदद करेंगे।", slotIntro:"ये उपलब्ध स्लॉट हैं। जो आपको सुविधाजनक हो, वह चुनें।" },
  hinglish: { greeting:(b,tone)=> tone==="Professional" ? ("Good day, "+b.name+" ko call karne ke liye thank you.") : tone==="Brief" ? (b.name+".") : ("Hello, "+b.name+". Namaste!"),
    greetingTone:{ Warm:(b)=>"Hello, "+b.name+". Namaste!", Professional:(b)=>"Good day, "+b.name+" ko call karne ke liye thank you.", Brief:(b)=>b.name+"." },
    closingTone:{ Warm:"Call karne ke liye thank you. Goodbye.", Professional:"Aapke time ke liye thank you. Kuch change hoga toh hum contact karenge. Goodbye.", Brief:"Thanks. Goodbye." }, disclosure:"Main AI front desk hoon. Main aapki details lekar booking kar sakti hoon ya team se connect kar sakti hoon.",
    consentAsk:"Kya main is call ke liye aapki details save kar sakti hoon?", consentReask:"Bas confirm kar dijiye — kya main aapki details save kar sakti hoon? Haan ya na bol dijiye.",
    knownConsent:(n)=>"Welcome back, "+n+". Mere paas last time ki details hain — kya main is call ke liye use karoon?",
    noConsentKnown:"Aapne details save na karne ko kaha tha, toh main nahi karungi. Main aapko team se connect karti hoon.",
    closedGreeting:(b)=>"Hello, "+b.name+". Hum abhi closed hain. Main next open day ke liye book kar sakti hoon ya callback arrange kar sakti hoon.",
    askName:"Thank you. Aapka naam kya hai?", askPhone:(n)=>"Aur aapka best phone number, "+n+"?", phoneFromLine:(p)=>"Aap "+p+" se call kar rahe hain. Main yahi number use karungi — agar doosra number better hai toh batayein.",
    askIntent:"Aaj main aapki kya help kar sakti hoon?", askService:"Aaj hum aapki kya help kar sakte hain?", askTried:"Kya aapne iske liye pehle kuch try kiya hai, ya humse pehle baat hui hai?",
    askUrgency:"Yeh kitna urgent hai, aur aapko kab tak chahiye?", confirmReadback:(d)=>"Bas check kar loon — "+d.name+", "+d.service+" with "+d.staff+", "+d.when+". Kya main book kar doon?",
    booked:(d)=>"Booked — "+d.service+" with "+d.staff+" at "+d.when+".", faqMore:"Aur kuch help chahiye?", transferLine:"Main team ko brief karke aapko connect karti hoon.",
    closing:"Call karne ke liye thank you. Goodbye.", callbackPromise:"Team 2 ghante ke andar aapko call karegi.", emergency:"Agar yeh medical emergency hai, toh phone rakhkar 112 par call karein / nearest hospital jayein.",
    askStaff:"Aap kisse milna chahenge?", askExtraSalon:"Koi preferred stylist hai?", askExtraRealEstate:"Kaunsi locality aur budget note karoon? Example: HSR Layout, \u20B980 lakh.", askExtraCoaching:"Aap kaunsa batch prefer karenge?",
    askNeededBy:"Aapko yeh kab tak chahiye?", faqAsk:"Aap kya jaanna chahenge?", faqHours:(b)=>"Hum "+b.open+" se "+b.close+" tak open hain.",
    faqFeesFallback:"Fees booking ke time confirm hongi.", faqAddressFallback:"Address request par available hai.", faqDocumentsFallback:"Koi specific documents nahi chahiye.",
    noAnswerOpener:"Sorry, team abhi phone nahi utha pa rahi hai.", noCallbackNoPhone:"Bina number ke team aapko wapas call nahi kar sakti, isliye please opening hours mein humein call karein, hum tab aapki help karenge.", slotIntro:"Yeh available slots hain. Jo aapke liye sahi ho, woh choose karein." }
};

STRINGS.es = Object.assign({}, STRINGS.en, {
  greeting:(b)=>"Hola, "+b.name+".", greetingTone:{Warm:(b)=>"Hola, "+b.name+".",Professional:(b)=>"Buenos días, gracias por llamar a "+b.name+".",Brief:(b)=>b.name+"."},
  disclosure:"Soy la recepción con IA. Puedo tomar sus datos y reservar una cita o pasarle con el equipo. (Basic Spanish greeting in this demo.)",
  consentAsk:"¿Puedo guardar sus datos para esta llamada?", askName:"Gracias. ¿Cuál es su nombre?",
  askIntent:"¿En qué puedo ayudarle hoy?", closing:"Gracias por llamar. Adiós.",
  closingTone:{Warm:"Gracias por llamar. Adiós.",Professional:"Gracias por su tiempo. Adiós.",Brief:"Gracias. Adiós."}
});
if (typeof module!=="undefined" && module.exports){
  module.exports = { OUTCOMES, pad, dateKey, timeToMin, minToTime, esc, normalizePhone, validPhone, formatPhone, maskPhone,
    parseConsent, serviceDuration, generateSlots, attemptBook, rescheduleAppointment, nextFreeSlot, logsToCsv, analytics,
    buildDirectory, roiEstimate, seedState, seedFromTemplate, templateBusiness, TEMPLATES, validateState, migrateV1toV2, STRINGS, DAY_MS, isUrgentText, eligibleStaff, buildLogEntry, slotStatusFor, PLANS, VOICE_STYLES, SAMPLE_CALLS, withV3Defaults, migrateV2toV3, validateV2Shape,
    hoursForDay, parseTrainingText, applyTrainingParse, refreshKnowledge, matchScenario, suggestScenarioBrief, matchTextLink, matchFaq,
    isTollFree, isSalesText, spamCheck, transferAvailable, pickTransferScenario, waterfallPlan, planLimits, canAddScenario,
    usageMinutes, usageStatus, crmLogPreview, widgetAnswer, captureWidgetTexting, unifiedInbox, inboxFilter, pushNotification,
    saveDraft, publishDraft, discardDraft, greetingFor, overflowDecision, verifyOrderLookup, forgetCaller, isOutsideHours, metaWindowOpen, quickStartItems };
}

/* ---------------- DOM app ---------------- */
if (typeof document!=="undefined"){
const $ = id => document.getElementById(id);
const prefersReduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function scrollToEl(el){ if(el) el.scrollIntoView({behavior: prefersReduced()?"auto":"smooth", block:"start"}); }

let storageOK = true, memFallback = null, loadNotice = null;
function probeStorage(){
  try{ localStorage.setItem(FD_STORE_KEY+"-probe","1"); localStorage.removeItem(FD_STORE_KEY+"-probe"); storageOK = true; }
  catch(e){ storageOK = false; }
}
function loadState(){
  probeStorage();
  try{
    const raw3 = localStorage.getItem(FD_STORE_KEY);
    if(raw3){
      let parsed = null;
      try{ parsed = JSON.parse(raw3); }catch(e){ loadNotice = "reset"; return seedState(new Date()); }
      if(isObj(parsed) && isObj(parsed.business)) withV3Defaults(parsed, new Date(), false);
      if(validateState(parsed)) return parsed;
      loadNotice = "reset"; return seedState(new Date());
    }
    const raw2 = localStorage.getItem(FD_V2_KEY);
    if(raw2){
      let migrated = null;
      try{ migrated = migrateV2toV3(JSON.parse(raw2), new Date()); }catch(e){ migrated = null; }
      if(migrated){ loadNotice = "migrated"; return migrated; }
      loadNotice = "reset"; return seedState(new Date());
    }
    const raw1 = localStorage.getItem(FD_V1_KEY);
    if(raw1){
      let migrated = null;
      try{ const v2 = migrateV1toV2(JSON.parse(raw1)); migrated = v2 ? migrateV2toV3(v2, new Date()) : null; }catch(e){ migrated = null; }
      if(migrated){ loadNotice = "migrated"; return migrated; }
      loadNotice = "reset"; return seedState(new Date());
    }
  }catch(e){ /* fall through */ }
  if(memFallback) return memFallback;
  return seedState(new Date());
}
let state = loadState();
function saveState(){
  if(!storageOK){ memFallback = state; return; }
  try{ localStorage.setItem(FD_STORE_KEY, JSON.stringify(state)); }
  catch(e){ storageOK = false; memFallback = state; showStorageBanner(); }
}
function showStorageBanner(){ const b=$("storageBanner"); if(b && storageOK===false) b.hidden=false; }
function showResetBanner(){ const b=$("resetBanner"); if(b) b.hidden=false; }

let call = null, callGen = 0, agentTimer = null, callTimer = null, callSeconds = 0;
let confirmAction = null, confirmInvoker = null, pendingPersona = null, lastCancelled = null, undoTimer = null;
let selectedCallerKey = null, autoplay = null;

const PERSONAS = {
  new: { label:"New enquiry", phone:"+91 98200 12345", answers:{ name:"Priya Nair", phone:"+91 98200 12345", tried:"Nothing yet", urgency:"Routine", neededBy:"This week" } },
  urgent: { label:"Urgent issue", phone:"+91 99300 44556", answers:{ name:"Rahul Verma", phone:"+91 99300 44556", tried:"Tried calling the usual number twice", urgency:"Urgent — today", neededBy:"Today" } },
  returning: { label:"Returning caller", phone:"+91 98111 22233", answers:{ tried:"Finished the earlier steps", urgency:"Routine", neededBy:"This week" } },
  faq: { label:"Just asking", phone:"+91 98111 33344", answers:{ name:"Info caller" } },
  sales: { label:"Sales caller", phone:"+91 90000 22222", answers:{ name:"Sales caller" } },
  tollfree: { label:"Toll-free caller", phone:"1800 123 4567", answers:{ name:"Toll-free caller" } }
};
function S(){ return STRINGS[state.business.language] || STRINGS.en; }
function toast(msg, withUndo){
  const t = $("toast"); t.innerHTML = esc(msg) + (withUndo ? ' <button type="button" class="btn btn-secondary" id="toastUndo">Undo</button>' : "");
  t.hidden = false;
  if(withUndo){ const u=$("toastUndo"); if(u) u.addEventListener("click", ()=>{ undoCancel(); }); }
  clearTimeout(t._h); t._h = setTimeout(()=>{ t.hidden=true; }, withUndo?5000:3200);
}
function undoCancel(){
  if(!lastCancelled) return;
  const a = state.appointments.find(x=>x.id===lastCancelled.id);
  if(a){ a.status = lastCancelled.status; saveState(); renderAll(); toast("Appointment restored."); }
  lastCancelled = null; $("toast").hidden = true;
}
function speak(text){
  const tg = $("voiceToggle"); if(!tg || !tg.checked) return;
  try{ const u = new SpeechSynthesisUtterance(text);
    u.lang = state.business.language==="hi" ? "hi-IN" : state.business.language==="es" ? "es-ES" : "en-IN";
    const vs = VOICE_STYLES.find(v=>v.id===state.business.voiceStyle) || VOICE_STYLES[0];
    u.pitch = vs.pitch; u.rate = vs.rate;
    const voices = speechSynthesis.getVoices ? speechSynthesis.getVoices() : [];
    const match = voices.find(v=>v.lang && v.lang.toLowerCase().startsWith(u.lang.slice(0,2)));
    if(match) u.voice = match;
    speechSynthesis.cancel(); speechSynthesis.speak(u); }catch(e){}
}
function callerByPhone(phone){
  const d = normalizePhone(phone||""); if(!d) return null;
  return (state.callers||[]).find(c=>normalizePhone(c.phone)===d) || null;
}
function staffForService(service){
  return eligibleStaff(state.business, service);
}
function toneClosing(){ const st = S(); const m = st.closingTone||{}; return m[state.business.tone] || st.closing; }
function isOutsideHoursNow(now){ return isOutsideHours(state.business, now || new Date()); }

/* ----- rendering ----- */
function outcomePill(o){ const m = OUTCOMES[o] || {label:o, pill:"pill-callback"}; return '<span class="pill '+m.pill+'">'+esc(m.label)+"</span>"; }
function renderStats(){
  const today = dateKey(new Date());
  const todays = state.logs.filter(l=>dateKey(new Date(l.at))===today);
  $("statCalls").textContent = todays.length;
  $("statBooked").textContent = todays.filter(l=>l.outcome==="booked").length;
  $("statTransfers").textContent = todays.filter(l=>l.outcome==="transferred").length;
  $("statCallbacks").textContent = state.callbacks.filter(c=>c.status==="open").length;
}
function renderCallbacks(){
  const open = state.callbacks.filter(c=>c.status==="open").slice().sort((a,b)=>new Date(a.due)-new Date(b.due));
  const wrap = $("callbackList");
  $("callbackEmpty").hidden = open.length!==0;
  wrap.innerHTML = open.map(c=>{
    const overdue = new Date(c.due) < new Date();
    return '<div class="cb-item'+(overdue?" cb-overdue":"")+'"><div class="appt-main"><strong>'+esc(c.callerName)+'</strong>'+esc(maskPhone(c.phone))+" · "+esc(c.reason||"Callback")
      +'<br>Due: '+esc(new Date(c.due).toLocaleString("en-IN",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"}))+(overdue?' · <strong>Overdue</strong>':"")+(c.sample?" · Sample":"")
      +'</div><button type="button" class="btn btn-secondary cb-done" data-id="'+esc(c.id)+'">Mark done</button></div>';
  }).join("");
  wrap.querySelectorAll(".cb-done").forEach(b=>b.addEventListener("click", ()=>{
    const c = state.callbacks.find(x=>x.id===b.dataset.id); if(!c) return;
    c.status = "done"; state.setup.callbackHandled = true; saveState(); renderAll(); toast("Callback marked done.");
  }));
}
function renderLogs(){
  const q = $("logSearch").value.trim().toLowerCase(), f = $("logFilter").value;
  const all = state.logs.slice().sort((a,b)=>new Date(b.at)-new Date(a.at));
  const rows = all.filter(l=>{
    if(f!=="all" && l.outcome!==f) return false;
    if(!q) return true;
    return [l.callerName,l.phone,l.reason,l.summary].join(" ").toLowerCase().includes(q);
  });
  window._filteredLogs = rows;
  $("logEmpty").hidden = state.logs.length!==0;
  $("logNoMatch").hidden = !(state.logs.length>0 && rows.length===0);
  $("logTableWrap").hidden = rows.length===0;
  $("exportCsv").disabled = rows.length===0; $("exportJson").disabled = rows.length===0;
  const disTitle = "Nothing to export — no rows match the current filter.";
  $("exportCsv").title = rows.length? "Export the currently filtered rows as CSV" : disTitle;
  $("exportJson").title = rows.length? "Export the currently filtered rows as JSON" : disTitle;
  $("clearLogs").textContent = "Clear logs ("+state.logs.length+")";
  $("logBody").innerHTML = rows.map(l=>{
    const when = new Date(l.at).toLocaleString("en-IN",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"});
    const caller = l.anonymous ? "Anonymous caller" : (l.callerName||"Caller");
    const detail = l.anonymous
      ? "<dl><dt>Summary</dt><dd>"+esc(l.summary)+"</dd><dt>Consent</dt><dd>Declined — no personal details stored</dd></dl>"
      : "<dl><dt>Phone</dt><dd>"+esc(l.phone||"")+"</dd><dt>Service</dt><dd>"+esc(l.reason||"")+"</dd><dt>Staff</dt><dd>"+esc(l.staff||"—")+"</dd><dt>Already tried</dt><dd>"+esc(l.tried||"—")+"</dd><dt>Urgency</dt><dd>"+esc(l.urgency||"—")+"</dd><dt>Needed by</dt><dd>"+esc(l.neededBy||"—")+"</dd><dt>Duration</dt><dd>"+esc(l.durationSec? Math.floor(l.durationSec/60)+":"+pad(l.durationSec%60) : "—")+"</dd><dt>Summary</dt><dd>"+esc(l.summary)+"</dd><dt>Handed off</dt><dd>"+esc(l.handedOff)+"</dd>"+(l.sample?"<dt>Data</dt><dd>Sample seed data</dd>":"")+"</dl>"
        + (l.transcript && l.transcript.length ? '<p><button type="button" class="btn btn-secondary log-transcript" data-id="'+esc(l.id)+'">Download transcript (.txt)</button></p>' : "");
    return "<tr><td>"+esc(when)+"</td><td>"+esc(caller)+"</td><td>"+esc(l.reason||"")+"</td><td>"+outcomePill(l.outcome)+"</td><td>"+(l.consent?"Yes":"No")+'</td><td><button type="button" class="btn btn-quiet log-toggle" data-id="'+esc(l.id)+'" aria-expanded="false">Details</button></td></tr>'
      + '<tr class="log-detail" id="detail-'+esc(l.id)+'" hidden><td colspan="6">'+detail+"</td></tr>";
  }).join("");
  document.querySelectorAll(".log-toggle").forEach(b=>b.addEventListener("click", ()=>{
    const row = $("detail-"+b.dataset.id); if(!row) return; const open = row.hidden; row.hidden = !open; b.setAttribute("aria-expanded", String(open)); b.textContent = open?"Hide":"Details";
  }));
  document.querySelectorAll(".log-transcript").forEach(b=>b.addEventListener("click", ()=>{ const l = state.logs.find(x=>x.id===b.dataset.id); if(l) downloadTranscript(l); }));
}
function transcriptText(l){
  return "FrontDesk AI — call transcript (demo)\nWhen: "+new Date(l.at).toLocaleString()+"\nCaller: "+(l.anonymous?"Anonymous":(l.callerName||"Caller"))+"\nOutcome: "+l.outcome+"\n\n"+(l.transcript||[]).map(t=>(t.who==="agent"?"Agent":t.who==="caller"?"Caller":"Record")+": "+t.text).join("\n");
}
function downloadTranscript(l){ download("frontdesk-transcript-"+l.id+".txt", transcriptText(l), "text/plain"); }
function renderAppointments(){
  const showCancelled = $("showCancelled") && $("showCancelled").checked;
  const list = state.appointments.slice().filter(a=> showCancelled || a.status!=="cancelled").sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
  $("apptEmpty").hidden = state.appointments.filter(a=>a.status!=="cancelled").length!==0;
  const groups = {}; list.forEach(a=>{ (groups[a.date]=groups[a.date]||[]).push(a); });
  const statusLabel = { booked:"Booked", arrived:"Arrived", completed:"Completed", "no-show":"No-show", cancelled:"Cancelled" };
  $("apptGroups").innerHTML = Object.keys(groups).sort().map(d=>{
    const label = new Date(d+"T09:00:00").toLocaleDateString("en-IN",{weekday:"long",day:"numeric",month:"long"});
    return '<div class="appt-day"><h3>'+esc(label)+"</h3>"+groups[d].map(a=>{
      const opts = ["booked","arrived","completed","no-show","cancelled"].map(s=>'<option value="'+s+'"'+(a.status===s?" selected":"")+">"+statusLabel[s]+"</option>").join("");
      return '<div class="appt-item"><div class="appt-main"><strong>'+esc(a.time)+" — "+esc(a.service||"Appointment")+"</strong>"
        + esc(a.callerName)+" · "+esc(maskPhone(a.phone))+(a.staffName?" · with "+esc(a.staffName):"")+(a.sample?" · Sample":"")+(a.manual?" · Added manually":"")+(a.rescheduledFrom?" · Rescheduled from "+esc(a.rescheduledFrom):"")
        +'</div><div class="appt-actions"><label class="sr-only" for="status-'+esc(a.id)+'">Status</label><select id="status-'+esc(a.id)+'" class="appt-status" data-id="'+esc(a.id)+'">'+opts+"</select>"
        + (a.status==="booked" ? '<button type="button" class="btn btn-secondary appt-resched" data-id="'+esc(a.id)+'">Reschedule</button>' : "") + (a.status!=="cancelled" ? '<button type="button" class="btn btn-danger-quiet appt-cancel" data-id="'+esc(a.id)+'">Cancel</button>' : "")
        + '</div><div class="resched-panel" id="resched-'+esc(a.id)+'" hidden></div></div>';
    }).join("")+"</div>";
  }).join("");
  document.querySelectorAll(".appt-status").forEach(sel=>sel.addEventListener("change", ()=>{
    const a = state.appointments.find(x=>x.id===sel.dataset.id); if(a){ a.status = sel.value; saveState(); renderAll(); }
  }));
  document.querySelectorAll(".appt-cancel").forEach(b=>b.addEventListener("click", ()=>{
    askConfirm("Cancel this appointment?", "The slot becomes available for other callers straight away. You can undo for 5 seconds.", ()=>{
      const a = state.appointments.find(x=>x.id===b.dataset.id); if(!a) return;
      lastCancelled = { id:a.id, status:a.status }; a.status = "cancelled"; saveState(); renderAll(); toast("Appointment cancelled. The slot is free again.", true);
      clearTimeout(undoTimer); undoTimer = setTimeout(()=>{ lastCancelled = null; }, 5000);
    }, b);
  }));
  document.querySelectorAll(".appt-resched").forEach(b=>b.addEventListener("click", ()=> openReschedule(b.dataset.id)));
}
function openReschedule(id){
  const a = state.appointments.find(x=>x.id===id); if(!a) return;
  const panel = $("resched-"+id); if(!panel) return;
  panel.hidden = false;
  const days = generateSlots(state.business, state.appointments.filter(x=>x.id!==id), a.staffId, new Date(), a.service);
  panel.innerHTML = '<p class="slot-title">Pick a new slot for '+esc(a.callerName)+'</p>' + days.map(d=>
    '<div class="slot-day"><p class="slot-day-name">'+esc(d.label)+(d.closed?" — Closed":"")+'</p><div class="slot-row">'
    + (d.slots.length ? d.slots.map(s=> s.status==="free"
        ? '<button type="button" class="btn btn-slot resched-slot" data-appt="'+esc(id)+'" data-date="'+esc(d.date)+'" data-time="'+esc(s.time)+'">'+esc(s.time)+"</button>"
        : '<button type="button" class="btn btn-slot" disabled title="Slot unavailable">'+esc(s.time)+(s.status==="taken"?" · Taken":"")+"</button>").join("")
      : '<span class="slot-none">No slots this day.</span>') + "</div></div>").join("");
  panel.querySelectorAll(".resched-slot").forEach(btn=>btn.addEventListener("click", ()=>{
    const res = rescheduleAppointment(state, btn.dataset.appt, {date:btn.dataset.date, time:btn.dataset.time});
    if(res.ok){ saveState(); renderAll(); toast("Appointment moved to "+btn.dataset.time+" on "+btn.dataset.date+"."); }
    else toast("That slot is no longer available. Pick another.");
  }));
}
function renderDirectory(){
  const dir = buildDirectory(state);
  $("directoryEmpty").hidden = dir.length!==0;
  $("directoryList").innerHTML = dir.map(c=>{
    const key = normalizePhone(c.phone);
    return '<button type="button" class="dir-item" data-key="'+esc(key)+'"><strong>'+esc(c.name)+'</strong><span>'+esc(maskPhone(c.phone))+" · "+c.visits+" visit"+(c.visits===1?"":"s")+(c.lastAt?" · last "+esc(new Date(c.lastAt).toLocaleDateString("en-IN",{day:"numeric",month:"short"})):"")+(c.consentOnFile?"":" · No consent on file")+"</span></button>";
  }).join("");
  document.querySelectorAll(".dir-item").forEach(b=>b.addEventListener("click", ()=> showCallerDetail(b.dataset.key)));
  if(selectedCallerKey) showCallerDetail(selectedCallerKey, true);
}
function showCallerDetail(key, keep){
  selectedCallerKey = key;
  const dir = buildDirectory(state); const c = dir.find(x=>normalizePhone(x.phone)===key);
  const panel = $("callerDetail");
  if(!c){ panel.hidden = true; return; }
  const logs = state.logs.filter(l=>!l.anonymous && normalizePhone(l.phone||"")===key);
  const appts = state.appointments.filter(a=>normalizePhone(a.phone||"")===key);
  panel.hidden = false;
  panel.innerHTML = "<h3>"+esc(c.name)+'</h3><p class="helper">'+esc(maskPhone(c.phone))+" · "+c.visits+" visit(s) · Last outcome: "+esc(c.lastOutcome||"—")+"</p>"
    + "<h4>History</h4>" + (logs.map(l=>"<p>"+esc(new Date(l.at).toLocaleDateString("en-IN",{day:"numeric",month:"short"}))+" — "+esc(l.reason||"")+" — "+esc((OUTCOMES[l.outcome]||{}).label||l.outcome)+"</p>").join("") || "<p>No logged calls.</p>")
    + (appts.length ? "<h4>Appointments</h4>"+appts.map(a=>"<p>"+esc(a.date)+" "+esc(a.time)+" — "+esc(a.service)+" ("+esc(a.status)+")</p>").join("") : "")
    + '<div class="field"><label for="callerNote">Internal note</label><textarea id="callerNote" rows="2" maxlength="300">'+esc(c.note||"")+'</textarea></div>'
    + '<div class="appt-actions"><button type="button" class="btn btn-secondary" id="saveCallerNote">Save note</button>'
    + '<button type="button" class="btn btn-danger-quiet" id="forgetCaller">Forget caller</button></div>'
    + '<p class="helper">Forget caller is the privacy/erasure action: it anonymises their logs, cancels and removes their appointments, and removes this directory entry.</p>';
  $("saveCallerNote").addEventListener("click", ()=>{
    let entry = state.callers.find(x=>normalizePhone(x.phone)===key);
    if(!entry){ entry = { name:c.name, phone:c.phone, note:"", consentOnFile:c.consentOnFile }; state.callers.push(entry); }
    entry.note = $("callerNote").value; saveState(); toast("Note saved.");
  });
  $("forgetCaller").addEventListener("click", (ev)=>{
    askConfirm("Forget "+c.name+"?", "Their logs are anonymised, their appointments cancelled and removed, and the directory entry deleted. This cannot be undone.", ()=>{
      forgetCaller(state, key);
      selectedCallerKey = null; saveState(); renderAll(); toast("Caller forgotten.");
    }, ev.currentTarget);
  });
}
function barSvg(pairs, color){
  const max = Math.max(1, ...pairs.map(p=>p[1]));
  const w = 260, h = 110, bw = Math.floor((w-10)/Math.max(1,pairs.length)) - 8;
  return '<svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="Bar chart" class="chart">'
    + pairs.map((p,i)=>{ const bh = Math.round((p[1]/max)*(h-36)); const x = 6+i*(bw+8); const y = h-20-bh;
        return '<rect x="'+x+'" y="'+y+'" width="'+bw+'" height="'+bh+'" fill="'+color+'"></rect><text x="'+(x+bw/2)+'" y="'+(h-6)+'" text-anchor="middle" class="chart-label">'+esc(p[0])+'</text><text x="'+(x+bw/2)+'" y="'+(y-4)+'" text-anchor="middle" class="chart-label">'+p[1]+"</text>"; }).join("") + "</svg>";
}
function renderAnalytics(){
  const a = analytics(state); const wrap = $("analyticsBody");
  if(!state.logs.length){ wrap.innerHTML = '<p class="helper">No calls yet — analytics will appear here once calls are logged.</p>'; return; }
  const outcomePairs = Object.keys(a.byOutcome).map(k=>[ (OUTCOMES[k]||{}).label||k, a.byOutcome[k] ]);
  const dayPairs = a.byDay.map(d=>[d.label, d.count]);
  wrap.innerHTML = "<h4>Calls by outcome</h4>"+barSvg(outcomePairs, "var(--primary)")+"<h4>Calls by day (last 7 days)</h4>"+barSvg(dayPairs, "var(--accent)")
    + "<h4>Busiest slots</h4>" + (a.busiestSlots.length ? "<ul>"+a.busiestSlots.map(s=>"<li>"+esc(s.time)+" — "+s.count+" booking(s)</li>").join("")+"</ul>" : '<p class="helper">No bookings yet.</p>')
    + '<p class="helper">From this demo\'s data only.</p>';
}
function renderSetup(){
  const s = state.setup, b = state.business;
  const def = templateBusiness(b.type in TEMPLATES ? b.type : "clinic");
  const items = [
    { done: !!s.templateChosen, label:"Business template chosen", hint:"Pick a template card above the simulator." },
    { done: !!s.settingsSaved, label:"Business details saved", hint:"Save Business settings once." },
    { done: b.greeting !== def.greeting, label:"Greeting customised", hint:"Edit the greeting in Business settings." },
    { done: !!s.callSimulated, label:"A call simulated", hint:"Run any simulated call (sample calls do not count)." },
    { done: !!s.appointmentBooked, label:"An appointment booked", hint:"Book through a simulated call or the manual form." },
    { done: !!s.callbackHandled, label:"A callback handled", hint:"Mark a callback done in the queue." }
  ];
  const pct = Math.round(items.filter(i=>i.done).length/items.length*100);
  $("setupProgress").style.width = pct+"%"; $("setupPct").textContent = pct+"%";
  const qs = $("quickStartList");
  if(qs) qs.innerHTML = quickStartItems(state).map(i=>'<li class="'+(i.done?"setup-done":"")+'"><span aria-hidden="true">'+(i.done?"✓":"○")+"</span> <strong>"+esc(i.label)+"</strong>"+(i.done?"":' — <span class="helper">'+esc(i.hint)+"</span>")+"</li>").join("");
  $("setupList").innerHTML = items.map(i=>'<li class="'+(i.done?"setup-done":"")+'"><span aria-hidden="true">'+(i.done?"✓":"○")+"</span> <strong>"+esc(i.label)+"</strong>"+(i.done?"":' — <span class="helper">'+esc(i.hint)+"</span>")+"</li>").join("");
}
function renderBusiness(){
  const b = state.business;
  $("bizName").value = b.name; $("bizType").value = b.type in TEMPLATES || b.type==="custom" ? b.type : "custom";
  $("bizOpen").value = b.open; $("bizClose").value = b.close;
  $("bizBreakStart").value = b.breakStart||""; $("bizBreakEnd").value = b.breakEnd||"";
  $("bizHorizon").value = String(b.horizon||7); $("bizFees").value = b.fees||""; $("bizAddress").value = b.address||"";
  $("bizDocuments").value = b.documents||""; $("bizGreeting").value = b.greeting||""; $("bizTone").value = b.tone||"Warm";
  $("bizLanguage").value = b.language||"en"; $("bizTransfer").value = b.transfer||"";
  $("transferMasked").textContent = maskPhone(b.transfer);
  $("brandSub").textContent = b.name+" — AI receptionist demo";
  document.querySelectorAll('input[name="closedDay"]').forEach(cb=>{ cb.checked = (b.closedDays||[]).includes(Number(cb.value)); });
  renderStaffEditor(); renderServicesEditor(); renderApptFormOptions(); renderCallbackFormMin();
  $("outsideNote").hidden = !isOutsideHoursNow(new Date());
  $("outsideNote").textContent = isOutsideHoursNow(new Date()) ? "Right now: outside hours for "+b.name+"." : "";
  const setIfIdle = (id,v)=>{ const el=$(id); if(el && document.activeElement!==el) el.value = v==null?"":v; };
  const setCheck = (id,v)=>{ const el=$(id); if(el) el.checked = !!v; };
  setIfIdle("bizPronunciation", b.pronunciation); setIfIdle("bizEmail", b.email); setIfIdle("bizOverview", b.overview);
  setIfIdle("bizServiceAreas", (b.serviceAreas||[]).join(", ")); setIfIdle("bizAltGreeting", b.altGreeting);
  setIfIdle("bizAgentName", b.agentName);
  setCheck("bizAltAllDay", b.altGreetingAllDay); setCheck("bizDisclaimer", b.disclaimerOn);
  setCheck("bizAskName", b.askName!==false); setCheck("bizAskSpell", b.askSpellName);
  setCheck("bizCollectEmail", b.collectEmail); setCheck("bizOverflow", b.overflowOnly);
  const voiceSel = $("bizVoice");
  if(voiceSel && !voiceSel.options.length) voiceSel.innerHTML = VOICE_STYLES.map(v=>'<option value="'+esc(v.id)+'">'+esc(v.label)+"</option>").join("");
  if(voiceSel) voiceSel.value = b.voiceStyle || "warm-female";
  const dh = $("dayHoursEditor");
  if(dh && document.activeElement && !dh.contains(document.activeElement)){
    const names = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
    dh.innerHTML = names.map((nm,d)=>{ const h = b.dayHours ? (b.dayHours[d]||b.dayHours[String(d)]||{}) : {};
      return '<div class="day-hours-row"><span>'+nm+'</span>'
      + '<label class="sr-only" for="dh-open-'+d+'">'+nm+' opens</label><input id="dh-open-'+d+'" type="time" value="'+esc(h.open||"")+'">'
      + '<label class="sr-only" for="dh-close-'+d+'">'+nm+' closes</label><input id="dh-close-'+d+'" type="time" value="'+esc(h.close||"")+'">'
      + '<label class="voice-toggle"><input type="checkbox" id="dh-closed-'+d+'"'+(h.closed?" checked":"")+'><span>Closed</span></label></div>'; }).join("");
  }
  const draftStatus = $("draftStatus");
  if(draftStatus){
    draftStatus.textContent = state.draft ? "Unpublished draft saved "+new Date(state.draft.savedAt).toLocaleString("en-IN")+". The live business is unchanged until you publish." : "No unpublished draft.";
    $("draftPublish").hidden = !state.draft; $("draftDiscard").hidden = !state.draft;
  }
}
function renderStaffEditor(){
  $("staffList").innerHTML = state.business.staff.map((s,i)=>'<div class="editor-row"><label class="sr-only" for="staff-name-'+i+'">Staff name</label><input id="staff-name-'+i+'" class="staff-name" data-i="'+i+'" value="'+esc(s.name)+'" maxlength="40"><label class="sr-only" for="staff-role-'+i+'">Role</label><input id="staff-role-'+i+'" class="staff-role" data-i="'+i+'" value="'+esc(s.role||"")+'" maxlength="40"><button type="button" class="btn btn-danger-quiet staff-remove" data-i="'+i+'">Remove</button></div>').join("");
  document.querySelectorAll(".staff-remove").forEach(b=>b.addEventListener("click", (ev)=>{ const nm = state.business.staff[Number(b.dataset.i)] ? state.business.staff[Number(b.dataset.i)].name : "this staff member"; askConfirm("Remove "+nm+"?", "They will no longer be offered for new bookings. Existing appointments keep the name recorded at booking time.", ()=>{ state.business.staff.splice(Number(b.dataset.i),1); renderStaffEditor(); }, ev.currentTarget); }));
}
function renderServicesEditor(){
  $("servicesList").innerHTML = state.business.services.map((s,i)=>{ const names = (s.staffIds||[]).map(id=>{ const st = state.business.staff.find(x=>x.id===id); return st?st.name:""; }).filter(Boolean).join(", ");
    return '<div class="editor-row"><label class="sr-only" for="svc-name-'+i+'">Service name</label><input id="svc-name-'+i+'" class="svc-name" data-i="'+i+'" value="'+esc(s.name)+'" maxlength="60"><label class="sr-only" for="svc-dur-'+i+'">Minutes</label><input id="svc-dur-'+i+'" class="svc-dur" data-i="'+i+'" type="number" min="10" max="240" step="5" value="'+esc(s.duration)+'"><span class="helper">min</span><label class="sr-only" for="svc-staff-'+i+'">Eligible staff (comma-separated names, empty = everyone)</label><input id="svc-staff-'+i+'" class="svc-staff" data-i="'+i+'" value="'+esc(names)+'" maxlength="120" placeholder="Staff names, empty = everyone"><button type="button" class="btn btn-danger-quiet svc-remove" data-i="'+i+'">Remove</button></div>'; }).join("");
  document.querySelectorAll(".svc-remove").forEach(b=>b.addEventListener("click", ()=>{ state.business.services.splice(Number(b.dataset.i),1); renderServicesEditor(); }));
}
function renderApptFormOptions(){
  const svc = $("apptService"), stf = $("apptStaff");
  if(svc){ const prevSvc = svc.value; svc.innerHTML = state.business.services.map(s=>'<option value="'+esc(s.name)+'">'+esc(s.name)+"</option>").join("") + '<option value="Blocked">Blocked (block this slot)</option>'; if(prevSvc && (state.business.services.some(x=>x.name===prevSvc)||prevSvc==="Blocked")) svc.value = prevSvc; const bf = $("blockedDurationField"); if(bf) bf.hidden = svc.value!=="Blocked"; }
  if(stf){ const elig = svc && svc.value!=="Blocked" ? eligibleStaff(state.business, svc.value) : state.business.staff; const prev = stf.value; stf.innerHTML = elig.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+"</option>").join(""); if(elig.some(x=>x.id===prev)) stf.value = prev; }
  refreshApptSlots();
}
function refreshApptSlots(){
  const sel = $("apptSlot"); if(!sel) return;
  const svc = $("apptService").value, staffId = $("apptStaff").value;
  const days = generateSlots(state.business, state.appointments, staffId, new Date(), svc==="Blocked" ? null : svc);
  sel.innerHTML = days.flatMap(d=>d.slots.filter(s=>s.status==="free").map(s=>'<option value="'+esc(d.date+"|"+s.time)+'">'+esc(d.label+" · "+s.time)+"</option>")).join("") || '<option value="">No free slots</option>';
}
function renderCallbackFormMin(){ const el = $("cbDue"); if(el && !el.value){ const d = new Date(Date.now()+2*3600000); el.value = d.toISOString().slice(0,16); } }
function renderROI(){
  const r = roiEstimate(Number($("roiMissed").value)||0, Number($("roiValue").value)||0);
  $("roiResult").textContent = "At risk: ₹"+r.monthlyAtRisk.toLocaleString("en-IN")+" per month. FrontDesk AI at ₹2,999/mo pays for itself with about "+r.bookingsNeeded+" recovered booking(s) a month. Illustrative scenario — your numbers will differ.";
}
function renderAll(){ renderStats(); renderCallbacks(); renderLogs(); renderAppointments(); renderDirectory(); renderAnalytics(); renderSetup(); renderBusiness(); renderV3(); }

/* ----- confirm modal with focus trap ----- */
let modalFocusables = [];
function askConfirm(title, text, fn, invoker){
  $("confirmTitle").textContent = title; $("confirmText").textContent = text; confirmAction = fn; confirmInvoker = invoker || document.activeElement;
  $("confirmModal").hidden = false;
  modalFocusables = [$("confirmCancel"), $("confirmOk")];
  $("confirmCancel").focus();
}
function closeConfirm(){
  $("confirmModal").hidden = true; confirmAction = null;
  if(confirmInvoker && document.contains(confirmInvoker)) confirmInvoker.focus();
  confirmInvoker = null;
}
$("confirmCancel").addEventListener("click", closeConfirm);
$("confirmOk").addEventListener("click", ()=>{ const f = confirmAction; closeConfirm(); if(f) f(); });
$("confirmModal").addEventListener("keydown", e=>{
  if(e.key!=="Tab") return;
  const items = modalFocusables.filter(el=>!el.disabled); if(!items.length) return;
  const first = items[0], last = items[items.length-1];
  if(e.shiftKey && document.activeElement===first){ e.preventDefault(); last.focus(); }
  else if(!e.shiftKey && document.activeElement===last){ e.preventDefault(); first.focus(); }
});

/* ----- simulator ----- */
function addMsg(who, text){
  const li = document.createElement("li");
  li.className = "msg "+(who==="agent"?"msg-agent":who==="caller"?"msg-caller":"msg-system");
  li.innerHTML = '<span class="msg-who">'+(who==="agent"?"Agent":who==="caller"?"Caller":"Call record")+"</span>"+esc(text);
  $("transcript").appendChild(li); $("transcript").scrollTop = $("transcript").scrollHeight;
  if(call) call.transcript.push({who, text});
  if(who==="agent") speak(text);
}
function setChips(items){
  const c = $("chips"); c.innerHTML = "";
  items.forEach(it=>{
    const b = document.createElement("button"); b.type = "button"; b.className = "btn btn-chip"; b.textContent = it.label;
    if(it.pressed!=null) b.setAttribute("aria-pressed", String(!!it.pressed));
    b.addEventListener("click", ()=> it.onPick ? it.onPick() : submitAnswer(it.value));
    c.appendChild(b);
  });
}
function agentSay(text, stepLabel){
  const gen = callGen;
  $("typingRow").hidden = false; $("callStepText").textContent = stepLabel ? ("Step: "+stepLabel) : "";
  clearTimeout(agentTimer);
  agentTimer = setTimeout(()=>{ if(gen!==callGen || !call) return; $("typingRow").hidden = true; addMsg("agent", text); }, 300);
}
function startTimer(){
  callSeconds = 0; $("callTimer").textContent = "00:00";
  clearInterval(callTimer);
  callTimer = setInterval(()=>{ callSeconds++; $("callTimer").textContent = pad(Math.floor(callSeconds/60))+":"+pad(callSeconds%60); }, 1000);
}
function stopTimer(){ clearInterval(callTimer); callTimer = null; clearTimeout(agentTimer); }

function showRing(){
  if(call) return false;
  const prePersona = pendingPersona ? PERSONAS[pendingPersona] : null;
  const prePhone = prePersona ? prePersona.phone : ($("customPhone").value.trim() || "+91 90000 00000");
  const chk = spamCheck(state, prePhone);
  if(chk.action==="reject"){
    const log = buildLogEntry({data:{consent:false, phone:prePhone}, transcript:[], appointment:null}, "rejected", "no", 0);
    state.logs.push(log);
    pushNotification(state, {channel:"call", summary:log.summary, spam:log.spam}, new Date());
    saveState(); renderAll();
    const out = $("callOutcome"); out.hidden = false;
    out.innerHTML = '<h2 tabindex="-1" id="outcomeHeading">Call blocked before answering</h2><p>'+esc(maskPhone(prePhone))+" was rejected ("+esc(chk.reason)+"). No minutes used, and the attempt is in the inbox tagged spam.</p>"
      + '<div class="appt-actions"><button type="button" class="btn btn-primary" id="outcomeDone">Done</button></div>';
    $("callIdle").hidden = true; $("ringPanel").hidden = true;
    const h = $("outcomeHeading"); if(h) h.focus();
    $("outcomeDone").addEventListener("click", ()=>{ out.hidden = true; $("callIdle").hidden = false; });
    toast("Blocked caller rejected. No minutes used.");
    return false;
  }
  const persona = pendingPersona ? PERSONAS[pendingPersona] : null;
  const customPhone = $("customPhone").value.trim();
  const phone = persona ? persona.phone : (customPhone || "+91 90000 00000");
  $("callIdle").hidden = true; $("callOutcome").hidden = true; $("briefingCard").hidden = true; $("callLive").hidden = true;
  $("ringPanel").hidden = false;
  $("ringCaller").textContent = "Incoming call from "+maskPhone(phone)+(persona ? " ("+persona.label+")" : "");
  window._ringPhone = phone;
  return true;
}
function declineCall(){ $("ringPanel").hidden = true; $("callIdle").hidden = false; toast("Demo call declined. No log was created."); }
function answerCall(){
  callGen++;
  const phone = window._ringPhone || "+91 90000 00000";
  const afterHours = $("afterHoursToggle").checked || isOutsideHoursNow(new Date());
  const known = callerByPhone(phone);
  call = { step:"start", data:{ callerName:"", phone, service:"", tried:"", urgency:"", neededBy:"", consent:false, staffId:null, staffName:"", extra:"" },
    persona: pendingPersona, appointment:null, known, afterHours, consentAttempts:0, transcript:[], startedAt:new Date().toISOString(), faqOnly:false };
  $("ringPanel").hidden = true; $("callLive").hidden = false; $("callOutcome").hidden = true; $("briefingCard").hidden = true;
  $("transcript").innerHTML = ""; $("answerInput").value = ""; hideSlotPicker(); hideTransferPanel();
  $("afterHoursTag").hidden = !afterHours;
  startTimer();
  state.setup.callSimulated = true; saveState(); renderSetup();
  const b = state.business, st = S();
  if(b.type==="clinic") addMsg("system", st.emergency);
  if(b.overflowOnly && !afterHours) addMsg("system", "Overflow mode: in the live product your team rings first and the agent answers only if they are busy. This simulation assumes the team is busy.");
  agentSay(greetingFor(b, st, {afterHours}), afterHours ? "greeting (after-hours)" : "greeting");
  setTimeout(()=>{
    if(!call) return;
    if(known && known.consentOnFile===false){
      call.step = "no-consent-transfer";
      agentSay(st.noConsentKnown, "known caller — no consent on file");
      setChips([{label:"Continue to briefing", value:"__continue__"}]);
    } else if(known && known.consentOnFile){
      call.data.callerName = known.name; call.knownConsent = true; call.step = "consent-known";
      agentSay(st.knownConsent(known.name.split(" ")[0]), "consent re-confirmation");
      setChips([{label:"Yes, that's fine", value:"yes"},{label:"No, don't use them", value:"no"}]);
    } else if(call.persona==="sales"){
      call.preConsent = true; call.step = "sales-pitch";
      agentSay(st.disclosure+" "+st.askIntent, "intent");
      setChips([{label:"We sell discounted software subscriptions for clinics", value:"We sell discounted software subscriptions for clinics"}]);
    } else {
      // Unknown caller: intent first. FAQ needs no consent; booking / speak-to-team ask consent next.
      call.preConsent = true;
      agentSay(st.disclosure, "AI disclosure");
      goIntent();
    }
  }, 500);
  $("answerInput").focus();
}
function hideSlotPicker(){ $("slotPicker").hidden = true; $("answerForm").style.display = ""; }
function showSlotPicker(){
  $("slotPicker").hidden = false; $("answerForm").style.display = "none"; setChips([]);
  agentSay(S().slotIntro, "choose a slot");
  renderSlots(); $("callStepText").textContent = "Step: choose a slot";
}
function renderSlots(){
  const days = generateSlots(state.business, state.appointments, call.data.staffId, new Date(), call.data.service);
  $("slotGroups").innerHTML = days.map(d=>
    '<div class="slot-day"><p class="slot-day-name">'+esc(d.label)+(d.closed?" — Closed":"")+'</p><div class="slot-row">'
    + (d.slots.length ? d.slots.map(s=>{
        if(s.status==="free") return '<button type="button" class="btn btn-slot" data-date="'+esc(d.date)+'" data-time="'+esc(s.time)+'">'+esc(s.time)+"</button>";
        return '<button type="button" class="btn btn-slot" disabled title="Slot unavailable">'+esc(s.time)+(s.status==="taken"?" · Taken":" · Past")+"</button>";
      }).join("") : '<span class="slot-none">No slots this day.</span>')
    + "</div></div>").join("") || '<p class="slot-none">No slots in the booking window.</p>';
  document.querySelectorAll(".btn-slot[data-date]").forEach(b=>b.addEventListener("click", ()=> proposeSlot({date:b.dataset.date, time:b.dataset.time})));
}
function proposeSlot(slot){
  call.pendingSlot = slot;
  const st = S(); const when = slot.date+" "+slot.time;
  addMsg("caller", "I'll take "+slot.time+" on "+slot.date+".");
  call.step = "confirm";
  agentSay(st.confirmReadback({name:call.data.callerName||"Caller", service:call.data.service, staff:call.data.staffName||"the team", when}), "read-back confirmation");
  hideSlotPicker();
  setChips([{label:"Yes, book it", value:"__book__"},{label:"Pick a different slot", value:"__reslot__"}]);
}
function confirmBooking(){
  const slot = call.pendingSlot; if(!slot) return;
  const res = attemptBook(state, slot, { callerName:call.data.callerName, phone:call.data.phone, service:call.data.service, staffId:call.data.staffId });
  if(!res.ok){
    const err = $("slotError"); err.hidden = false; err.textContent = "That slot has just been taken or no longer fits. Pick another slot.";
    showSlotPicker(); return;
  }
  call.appointment = res.appointment; state.setup.appointmentBooked = true; saveState(); renderAll();
  const st = S();
  agentSay(st.booked({service:call.data.service, staff:call.data.staffName||"the team", when:slot.time+" on "+slot.date}), "booked");
  showConfirmPreview();
  call.step = "resolution";
  setChips([{label:"Transfer me now", value:"transfer"},{label:"Booking is enough", value:"__done_booked__"}]);
}
function showConfirmPreview(){
  const a = call.appointment; if(!a) return;
  const b = state.business;
  const text = "Hello "+(call.data.callerName||"there")+", your "+a.service+" at "+b.name+" is booked for "+a.time+" on "+a.date+(a.staffName?" with "+a.staffName:"")+". Reply C to confirm or call us to reschedule.";
  $("confirmPreviewText").textContent = text; $("confirmPreview").hidden = false;
}
function hideTransferPanel(){ $("transferPanel").hidden = true; }
function showBriefingAndTransfer(){
  const d = call.data;
  const sc = pickTransferScenario(state, new Date());
  call.transferScenario = sc; call.transferAttempts = call.transferAttempts || [];
  if(sc && sc.type==="cold"){
    agentSay("Connecting you straight through to "+sc.name+".", "cold transfer (simulated)");
  } else if(sc && sc.type==="waterfall"){
    call.waterfallIndex = 0;
    agentSay("Let me try the "+sc.name+" team for you. I will check in while it rings.", "waterfall transfer (simulated)");
    addMsg("system", "Waterfall: trying "+maskPhone(sc.numbers[0])+" (30s ring, simulated). One transfer attempt per call.");
  } else {
    agentSay(S().transferLine, "briefing the team");
  }
  if(!d.consent){
    $("briefingBody").innerHTML = "<dt>Caller</dt><dd>Anonymous caller — consent declined, no details</dd><dt>Phone</dt><dd>Not recorded</dd><dt>Needs</dt><dd>Speak to the team</dd>";
  } else {
  $("briefingBody").innerHTML = "<dt>Caller</dt><dd>"+esc(d.callerName||"Caller")+"</dd><dt>Phone</dt><dd>"+esc(d.phone||"")+"</dd><dt>Needs</dt><dd>"+esc(d.service||d.intent||"")+"</dd><dt>Already tried</dt><dd>"+esc(d.tried||"—")+"</dd><dt>Urgency</dt><dd>"+esc(d.urgency||"—")+"</dd><dt>Needed by</dt><dd>"+esc(d.neededBy||"—")+"</dd>"+(call.appointment?"<dt>Booked</dt><dd>"+esc(call.appointment.time+" on "+call.appointment.date)+"</dd>":"");
  }
  if(sc) $("briefingBody").innerHTML += "<dt>Transfer</dt><dd>"+esc(sc.name)+" · "+esc(sc.type)+(sc.collectFirst?"":" · details not collected first")+"</dd>";
  $("briefingCard").hidden = false;
  $("briefingTitle").focus && $("briefingTitle").focus();
  scrollToEl($("briefingCard"));
  $("transferPanel").hidden = false; call.step = "transfer";
  setChips([]);
}
function finishCall(outcome, handedOff){
  if(!call) return;
  stopTimer();
  const d = call.data; const durationSec = callSeconds;
  const log = buildLogEntry(call, outcome, handedOff, durationSec);
  const summary = log.summary;
  state.logs.push(log);
  pushNotification(state, {channel:"call", summary:log.summary, spam:log.spam}, new Date());
  if(outcome==="message" && d.consent && validPhone(d.phone||"")){
    const due = new Date(Date.now()+2*3600000);
    call.callbackDue = due.toISOString();
    state.callbacks.push({id:"cb-"+Date.now(), callerName:d.callerName||"Caller", phone:d.phone,
      reason:(d.scenarioName||d.service||"Message")+" — follow up", due:due.toISOString(), status:"open", sample:false, createdAt:new Date().toISOString()});
  }
  if(d.consent && d.phone && normalizePhone(d.phone)){
    let entry = callerByPhone(d.phone);
    if(!entry){ entry = { name:d.callerName||"Caller", phone:formatPhone(d.phone), note:"", consentOnFile:true }; state.callers.push(entry); }
    entry.consentOnFile = true; if(d.callerName) entry.name = d.callerName;
  }
  saveState();
  const out = $("callOutcome"); out.hidden = false;
  out.innerHTML = '<h2 tabindex="-1" id="outcomeHeading">Call summary</h2><p>'+esc(summary)+"</p>"
    + "<dl><dt>Outcome</dt><dd>"+esc((OUTCOMES[outcome]||{}).label||outcome)+"</dd><dt>Duration</dt><dd>"+pad(Math.floor(durationSec/60))+":"+pad(durationSec%60)+"</dd>"
    + (d.callerName?"<dt>Caller</dt><dd>"+esc(d.callerName)+"</dd>":"")
    + (call.appointment?"<dt>Appointment</dt><dd>"+esc(call.appointment.service+" · "+call.appointment.time+" on "+call.appointment.date)+"</dd>":"")
    + (call.callbackDue?"<dt>Callback due</dt><dd>"+esc(new Date(call.callbackDue).toLocaleString("en-IN"))+"</dd>":"")
    + (d.neededBy?"<dt>Needed by</dt><dd>"+esc(d.neededBy)+"</dd>":"")+"</dl>"
    + '<div class="appt-actions"><button type="button" class="btn btn-secondary" id="outcomeTranscript">Export transcript (.txt)</button><button type="button" class="btn btn-secondary" id="outcomeAnother">Book another</button><button type="button" class="btn btn-primary" id="outcomeDone">Done</button></div>';
  $("callLive").hidden = true; $("ringPanel").hidden = true;
  const finished = call; call = null; pendingPersona = null;
  document.querySelectorAll(".persona-btn").forEach(b=>{ b.classList.remove("is-selected"); b.setAttribute("aria-pressed","false"); });
  renderAll();
  const h = $("outcomeHeading"); if(h) h.focus();
  $("outcomeTranscript").addEventListener("click", ()=> downloadTranscript(log));
  $("outcomeAnother").addEventListener("click", ()=>{ out.hidden = true; $("callIdle").hidden = false; });
  $("outcomeDone").addEventListener("click", ()=>{ out.hidden = true; $("callIdle").hidden = false; });
  toast("Call logged.");
}
function endCallEarly(){
  if(!call) return;
  stopTimer(); callGen++;
  finishCall(call.appointment ? "booked" : "ended", "no");
}
function faqAnswer(topic){
  const b = state.business, st = S();
  const map = { fees: b.fees||st.faqFeesFallback, hours: st.faqHours(b), address: b.address||st.faqAddressFallback, documents: b.documents||st.faqDocumentsFallback };
  return map[topic] || map.fees;
}
function goIntent(){
  call.step = "intent";
  agentSay(S().askIntent, "intent");
  setChips([ {label:"Book an appointment", value:"__intent_book__"}, {label:"Ask a question (fees / hours / address)", value:"__intent_faq__"}, {label:"Leave a message", value:"__intent_message__"}, {label:"Speak to the team", value:"__intent_transfer__"}, {label:"It's urgent \u2014 connect me", value:"__intent_urgent__"} ]);
}
function goConsent(after){
  call.afterIntent = after; call.step = "consent"; call.consentAttempts = 0;
  const st = S();
  agentSay(st.disclosure+" "+st.consentAsk, "consent");
  setChips([{label:"Yes, that's fine", value:"yes"},{label:"No, don't save anything", value:"no"}]);
}
function goUrgentTransfer(){
  call.flow = "urgent"; call.data.urgency = call.data.urgency || "Urgent \u2014 today";
  if(!call.data.callerName){ call.step = "name"; agentSay(S().askName, "name"); const p = call.persona?PERSONAS[call.persona]:null; setChips(p&&p.answers.name?[{label:p.answers.name, value:p.answers.name}]:[]); return; }
  showBriefingAndTransfer();
}
function startBooking(){
  if(call.data.callerName){ goService(); return; }
  call.step = "name"; agentSay(S().askName, "name");
  const p = call.persona?PERSONAS[call.persona]:null; setChips(p&&p.answers.name?[{label:p.answers.name, value:p.answers.name}]:[]);
}
function goService(){
  call.step = "service";
  agentSay(S().askService, "service");
  setChips(state.business.services.map(s=>({label:s.name, value:s.name})));
}
function goStaff(){
  const staff = staffForService(call.data.service);
  call.step = "staff";
  agentSay(S().askStaff, "staff");
  setChips([{label:"No preference", value:"__staff_any__"}].concat(staff.map(s=>({label:s.name, value:"__staff__:"+s.id}))));
}
function goTypeQuestion(){
  const t = state.business.type;
  if(t==="salon"){ call.step = "extra"; agentSay(S().askExtraSalon, "preferred stylist"); setChips([{label:"No preference", value:"No preference"}].concat(state.business.staff.map(s=>({label:s.name, value:s.name})))); }
  else if(t==="real-estate"){ call.step = "extra"; agentSay(S().askExtraRealEstate, "locality and budget"); setChips([{label:"HSR Layout, ₹80 lakh", value:"HSR Layout, ₹80 lakh"},{label:"Whitefield, ₹1.2 crore", value:"Whitefield, ₹1.2 crore"}]); }
  else if(t==="coaching"){ call.step = "extra"; agentSay(S().askExtraCoaching, "batch preference"); setChips([{label:"Morning batch", value:"Morning batch"},{label:"Evening batch", value:"Evening batch"}]); }
  else { goTried(); }
}
function goTried(){
  call.step = "tried";
  agentSay(S().askTried, "background");
  const p = call.persona ? PERSONAS[call.persona] : null;
  setChips([{label:"Nothing yet", value:"Nothing yet"},{label:"Spoke to the team before", value:"Spoke to the team before"}].concat(p&&p.answers.tried?[{label:p.answers.tried, value:p.answers.tried}]:[]));
}
function goUrgency(){
  call.step = "urgency";
  agentSay(S().askUrgency, "urgency and needed-by");
  setChips([ {label:"Routine", value:"Routine"}, {label:"Urgent — today", value:"Urgent — today"} ]);
}
function afterUrgency(){
  const u = (call.data.urgency||"").toLowerCase();
  if(u.includes("urgent") || call.persona==="urgent"){ showBriefingAndTransfer(); return; }
  call.step = "neededby";
  agentSay(S().askNeededBy, "needed-by");
  setChips(["Today","Tomorrow","This week","No rush"].map(v=>({label:v, value:v})));
}
function submitAnswer(raw){
  if(!call) return;
  const value = String(raw||"").trim(); const err = $("answerError"); const st = S();
  if(!value){ err.hidden = false; err.textContent = "Type an answer, or pick a quick reply above."; return; }
  err.hidden = true;
  const step = call.step;
  if(value==="__continue__"){ addMsg("caller","Continue."); showBriefingAndTransfer(); return; }
  if(step==="sales-pitch"){
    addMsg("caller", value);
    if(state.spam.detectSales && isSalesText(value)){
      agentSay("Thank you, we are not looking to buy anything today. Goodbye.", "spam — politely ended");
      setTimeout(()=>{ if(call) finishCall("spam","no"); }, 700);
    } else goIntent();
    return;
  }
  if(step==="spell"){ addMsg("caller", value); call.data.spelling = value; goPhoneStep(); return; }
  if(step==="email"){
    if(value!=="__skip_email__"){ call.data.email = value; addMsg("caller", value); } else addMsg("caller","Skip email.");
    afterPhoneStep(); return;
  }
  if(step==="scenario-q"){
    addMsg("caller", value);
    call.scenarioAnswers.push(call.scenario.questions[call.scenarioIndex]+" "+value);
    call.scenarioIndex++;
    askScenarioQuestion(); return;
  }
  if(step==="consent" || step==="consent-known"){
    addMsg("caller", value);
    const parsed = parseConsent(value);
    if(parsed==="no"){ call.data.consent = false; call.preConsent = false; showBriefingAndTransfer(); return; }
    if(parsed==="unclear"){
      call.consentAttempts++;
      if(call.consentAttempts>=2){ call.data.consent = false; call.preConsent = false; showBriefingAndTransfer(); return; }
      agentSay(st.consentReask, "consent — please confirm"); return;
    }
    call.data.consent = true; call.preConsent = false;
    if(call.knownConsent && !call.data.callerName) call.data.callerName = call.known.name;
    const after = call.afterIntent; call.afterIntent = null;
    if(after==="urgent") goUrgentTransfer();
    else if(after==="scenario") startScenarioFlow();
    else if(after==="book") startBooking();
    else if(after==="transfer"){ call.data.service = call.data.service || "Speak to the team"; showBriefingAndTransfer(); }
    else goIntent();
    return;
  }
  if(step==="intent" || value.startsWith("__intent_")){
    addMsg("caller", value.startsWith("__intent_") ? (value==="__intent_book__"?"Book an appointment":value==="__intent_faq__"?"Ask a question":value==="__intent_message__"?"Leave a message":value==="__intent_urgent__"?"It's urgent — connect me":"Speak to the team") : value);
    if(state.spam.detectSales && isSalesText(value)){
      agentSay("Thank you, we are not looking to buy anything today. Goodbye.", "spam — politely ended");
      setTimeout(()=>{ if(call) finishCall("spam","no"); }, 700); return;
    }
    const matchedScenario = !value.startsWith("__intent_") ? matchScenario(state.scenarios, value) : null;
    if(value==="__intent_message__" || matchedScenario){
      call.scenario = matchedScenario || state.scenarios.find(x=>x.enabled!==false) || null;
      if(call.preConsent){ goConsent("scenario"); } else startScenarioFlow();
    } else if(value==="__intent_urgent__" || isUrgentText(value)){
      call.data.urgency = "Urgent — today";
      if(call.preConsent){ goConsent("urgent"); } else goUrgentTransfer();
    } else if(value==="__intent_book__" || /book/i.test(value)){
      if(call.preConsent){ goConsent("book"); } else startBooking();
    } else if(value==="__intent_faq__" || /question|fees|ask/i.test(value)){
      call.faqOnly = true; call.step = "faq";
      agentSay(st.faqAsk, "question topic");
      setChips([{label:"Fees", value:"__faq__:fees"},{label:"Hours", value:"__faq__:hours"},{label:"Address", value:"__faq__:address"},{label:"Documents to bring", value:"__faq__:documents"}]);
    } else if(call.preConsent){ goConsent("transfer"); }
    else { call.data.service = call.data.service || "Speak to the team"; showBriefingAndTransfer(); }
    return;
  }
  if(step==="faq" || value.startsWith("__faq__:")){
    const custom = !value.startsWith("__faq__:") ? matchFaq(state.knowledge.faqs, value) : null;
    const topic = value.startsWith("__faq__:") ? value.slice(8) : (/hour|open|close|timing/i.test(value)?"hours":/address|where|location/i.test(value)?"address":/document|bring|paper/i.test(value)?"documents":"fees");
    call.data.faqTopic = custom ? custom.q : topic; addMsg("caller", value.startsWith("__faq__:") ? topic : value);
    agentSay(custom ? custom.a : faqAnswer(topic), "answer");
    call.step = "faq-more";
    setTimeout(()=>{ if(call) agentSay(st.faqMore, "anything else"); }, 600);
    const dirLink = state.textLinks[0];
    setChips([{label:"Book an appointment", value:"__intent_book__"},{label:"Speak to the team", value:"__intent_transfer__"}]
      .concat(dirLink?[{label:"Text me the "+dirLink.topic+" link", value:"__textlink__"}]:[])
      .concat([{label:"That's all, thanks", value:"__faq_done__"}]));
    return;
  }
  if(step==="faq-more"){
    if(value==="__textlink__"){
      const link = matchTextLink(state.textLinks, "directions") || state.textLinks[0];
      addMsg("caller","Text me the link, please.");
      if(link){
        call.data.textedLink = link.url;
        addMsg("system", "Simulated text to caller: "+link.topic+" — "+link.url+" (not sent in this demo)");
        agentSay("Done — I will text you the "+link.topic+" link. (Simulated here; nothing was sent.)", "link texted (simulated)");
        recordTextedLink(link.topic, link.url);
      }
      return;
    }
    if(value==="__faq_done__"){ addMsg("caller","That's all, thanks."); agentSay(toneClosing(), "closing"); finishCall("info","no"); return; }
    if(value.startsWith("__faq__:")){ call.step = "faq"; submitAnswer(value); return; }
    if(value==="__intent_book__"){ addMsg("caller","Book an appointment"); if(call.preConsent){ goConsent("book"); } else startBooking(); return; }
    if(value==="__intent_transfer__"){ addMsg("caller","Speak to the team"); if(call.preConsent){ goConsent("transfer"); } else { call.data.service = call.data.service || "Speak to the team"; showBriefingAndTransfer(); } return; }
    addMsg("caller", value); return;
  }
  if(step==="name"){
    call.data.callerName = value; addMsg("caller", value);
    if(state.business.askSpellName){ call.step = "spell"; agentSay("Could you spell your name for our records?", "spell name"); setChips([{label:value.split("").join("-"), value:value.split("").join("-")}]); return; }
    goPhoneStep(); return;
  }
  if(step==="phone"){
    if(!validPhone(value)){ err.hidden = false; err.textContent = "That phone number doesn't look right. Enter a 10-digit Indian mobile, for example +91 98200 12345."; return; }
    call.data.phone = formatPhone(value); addMsg("caller", value);
    if(state.business.collectEmail){ call.step = "email"; agentSay("And an email for the confirmation? You can skip this.", "email"); setChips([{label:"Skip email", value:"__skip_email__"}]); return; }
    afterPhoneStep(); return;
  }
  if(step==="service"){ call.data.service = value; addMsg("caller", value); goStaff(); return; }
  if(step==="staff"){
    addMsg("caller", value);
    if(value.startsWith("__staff__:")){ const s = state.business.staff.find(x=>x.id===value.slice(10)); call.data.staffId = s?s.id:null; call.data.staffName = s?s.name:""; }
    else { const free = staffForService(call.data.service)[0]; call.data.staffId = free?free.id:null; call.data.staffName = free?free.name:""; }
    goTypeQuestion(); return;
  }
  if(step==="extra"){ call.data.extra = value; addMsg("caller", value); goTried(); return; }
  if(step==="tried"){ call.data.tried = value; addMsg("caller", value); goUrgency(); return; }
  if(step==="urgency"){ call.data.urgency = value; addMsg("caller", value); afterUrgency(); return; }
  if(step==="neededby"){
    call.data.neededBy = value; addMsg("caller", value);
    if(state.business.appointmentMode==="link"){
      const link = state.textLinks.find(l=>l.topic.toLowerCase()==="booking");
      const url = link ? link.url : "your-website.example/book";
      call.data.textedLink = url;
      addMsg("system", "Simulated text to caller: Book your "+(call.data.service||"appointment")+" here: "+url+" (not sent in this demo)");
      agentSay("I will text you the booking link. Pick a time that suits you and you will get a confirmation. (Simulated here; nothing was sent.)", "booking link texted (simulated)");
      recordTextedLink("booking", url);
      setTimeout(()=>{ if(call) finishCall("message","no"); }, 700);
      return;
    }
    showSlotPicker(); call.step = "slot"; return;
  }
  if(step==="confirm"){
    if(value==="__book__"){ addMsg("caller","Yes, book it."); confirmBooking(); return; }
    if(value==="__reslot__"){ addMsg("caller","Pick a different slot."); showSlotPicker(); call.step = "slot"; return; }
    addMsg("caller", value); return;
  }
  if(step==="resolution"){
    addMsg("caller", value);
    if(/transfer/i.test(value)) showBriefingAndTransfer();
    else finishCall(call.appointment?"booked":"ended","no");
    return;
  }
  addMsg("caller", value);
}

/* ----- auto-play ----- */
function stopAutoplay(){ if(autoplay){ clearTimeout(autoplay.timer); autoplay = null; } $("stopAutoplay").hidden = true; $("watchCall").hidden = false; const w2=$("watchCallHero"); if(w2) w2.disabled = false; }
function autoplayStep(){
  if(!autoplay || !call) { if(!call) stopAutoplay(); return; }
  const gen = autoplay.gen;
  autoplay.timer = setTimeout(()=>{
    if(!autoplay || autoplay.gen!==gen) return;
    if(!call){ stopAutoplay(); return; }
    const step = call.step;
    if(step==="consent" || step==="consent-known") submitAnswer("yes");
    else if(step==="intent") submitAnswer("__intent_book__");
    else if(step==="name") submitAnswer("Priya Nair");
    else if(step==="phone") submitAnswer(call.data.phone || "+91 98200 12345");
    else if(step==="service") submitAnswer(state.business.services[0].name);
    else if(step==="staff") submitAnswer("__staff_any__");
    else if(step==="extra") submitAnswer(state.business.type==="coaching" ? "Morning batch" : "No preference");
    else if(step==="tried") submitAnswer("Nothing yet");
    else if(step==="urgency") submitAnswer("Routine");
    else if(step==="neededby") submitAnswer("This week");
    else if(step==="slot"){
      const days = generateSlots(state.business, state.appointments, call.data.staffId, new Date(), call.data.service);
      const first = days.flatMap(d=>d.slots.filter(s=>s.status==="free").map(s=>({date:d.date, time:s.time})))[0];
      if(first) proposeSlot(first); else { stopAutoplay(); return; }
    }
    else if(step==="confirm") submitAnswer("__book__");
    else if(step==="resolution"){ submitAnswer("transfer"); autoplayStep(); return; }
    else if(step==="scenario-q"){ submitAnswer("This week is fine"); }
    else if(step==="spell"){ submitAnswer(call.data.callerName||"Caller"); }
    else if(step==="email"){ submitAnswer("__skip_email__"); }
    else if(step==="transfer"){ ownerAnswers(); stopAutoplay(); return; }
    else { stopAutoplay(); return; }
    autoplayStep();
  }, 1400);
}
function startAutoplay(){
  if(call) return;
  pendingPersona = "new";
  document.querySelectorAll(".persona-btn").forEach(b=>{ const on = b.dataset.persona==="new"; b.classList.toggle("is-selected", on); b.setAttribute("aria-pressed", String(on)); });
  if(showRing()===false) return; answerCall();
  autoplay = { gen: callGen, timer: null };
  $("stopAutoplay").hidden = false; $("watchCall").hidden = true;
  autoplayStep();
}
function ownerAnswers(){
  if(!call) return;
  const sc = call.transferScenario;
  if(sc && sc.type==="waterfall"){
    call.transferAttempts = waterfallPlan(sc, call.waterfallIndex||0).filter(a=>a.result!=="not-tried");
  } else if(sc){
    call.transferAttempts = [{number:sc.numbers[0]||"", ringSeconds:0, result:"answered"}];
  }
  addMsg("system", "Recording stops at transfer handoff. The rest of the conversation is between the caller and the team.");
  agentSay(toneClosing(), "transferred");
  finishCall("transferred", "yes");
}
function ownerNoAnswer(){
  if(!call) return;
  const sc = call.transferScenario;
  if(sc && sc.type==="waterfall" && (call.waterfallIndex||0) < Math.min(5, sc.numbers.length)-1){
    call.waterfallIndex = (call.waterfallIndex||0)+1;
    addMsg("system", "No answer. Waterfall: trying "+maskPhone(sc.numbers[call.waterfallIndex])+" next (30s ring, simulated).");
    agentSay("Still trying for you — one moment.", "waterfall check-in");
    return;
  }
  if(sc && sc.type==="waterfall") call.transferAttempts = waterfallPlan(sc, null);
  else if(sc) call.transferAttempts = [{number:sc.numbers[0]||"", ringSeconds:30, result:"no-answer"}];
  const st = S();
  const usablePhone = !!call.data.consent && validPhone(call.data.phone||"");
  if(!usablePhone){
    agentSay(st.noAnswerOpener+" "+st.noCallbackNoPhone, "owner unavailable — no callback possible");
    const outcome = call.data.consent ? "ended" : "no-consent";
    setTimeout(()=>{ if(call) finishCall(outcome,"no"); }, 700);
    return;
  }
  const due = new Date(Date.now()+2*3600000);
  call.callbackDue = due.toISOString();
  state.callbacks.push({ id:"cb-"+Date.now(), callerName: call.data.callerName||"Caller", phone: call.data.phone, reason:(call.data.service||"Callback")+" — owner unavailable", due: due.toISOString(), status:"open", sample:false, createdAt:new Date().toISOString() });
  agentSay(st.noAnswerOpener+" "+st.callbackPromise, "callback promised");
  setTimeout(()=>{ if(call) finishCall("callback","no"); }, 700);
}

/* ----- v3 surfaces ----- */
function goPhoneStep(){
  const st = S(); call.step = "phone";
  agentSay(st.phoneFromLine(maskPhone(call.data.phone))+" "+st.askPhone((call.data.callerName||"there").split(" ")[0]), "phone");
  const p = call.persona?PERSONAS[call.persona]:null;
  const chips = isTollFree(call.data.phone)
    ? [{label:"Use +91 98200 12345 instead", value:"+91 98200 12345"}]
    : [{label:"Use "+maskPhone(call.data.phone), value:call.data.phone}].concat(p&&p.answers.phone&&p.answers.phone!==call.data.phone?[{label:p.answers.phone, value:p.answers.phone}]:[]);
  setChips(chips);
}
function afterPhoneStep(){
  if(call.flow==="urgent"){ showBriefingAndTransfer(); return; }
  if(call.scenario){ askScenarioQuestion(); return; }
  goService();
}
function startScenarioFlow(){
  if(!call.scenario) call.scenario = state.scenarios.find(x=>x.enabled!==false) || null;
  call.scenarioIndex = 0; call.scenarioAnswers = [];
  call.data.scenarioName = call.scenario ? call.scenario.name : "Message";
  if(state.business.askName!==false && !call.data.callerName){
    call.step = "name"; agentSay(S().askName, "name");
    const p = call.persona?PERSONAS[call.persona]:null;
    setChips(p&&p.answers.name?[{label:p.answers.name, value:p.answers.name}]:[]);
    return;
  }
  if(!call.data.callerName) call.data.callerName = "Caller";
  goPhoneStep();
}
function askScenarioQuestion(){
  const sc = call.scenario;
  if(!sc || call.scenarioIndex >= sc.questions.length){
    call.data.scenarioAnswers = call.scenarioAnswers;
    agentSay("Thank you. I have noted that for the team, and they will call you back.", "message taken");
    setTimeout(()=>{ if(call) finishCall("message","no"); }, 700);
    return;
  }
  call.step = "scenario-q";
  agentSay(sc.questions[call.scenarioIndex], "scenario: "+sc.name);
  setChips([{label:"This week is fine", value:"This week is fine"},{label:"It is urgent", value:"It is urgent"}]);
}
function recordTextedLink(topic, url){
  const conv = { id:"conv-"+Date.now(), channel:"text", at:new Date().toISOString(),
    name:call&&call.data.callerName?call.data.callerName:"Caller", phone:call?call.data.phone:"",
    summary:"Simulated text: "+topic+" link ("+url+"). Not sent in this demo.", outcome:"info", spam:false, sample:false, humanTakeover:false,
    messages:[{who:"agent", text:"Here is the "+topic+" link: "+url}] };
  state.conversations.push(conv);
  pushNotification(state, {channel:"text", summary:conv.summary, spam:false}, new Date());
  saveState();
}
function listItem(title, sub, actions){
  return '<div class="list-item"><div><strong>'+esc(title)+"</strong>"+(sub?'<span class="helper">'+esc(sub)+"</span>":"")+'</div><div class="appt-actions">'+(actions||"")+"</div></div>";
}
let pendingParsed = null, widgetConvId = null;

function renderSampleCalls(){
  const wrap = $("sampleCalls"); if(!wrap || wrap.dataset.done) return; wrap.dataset.done = "1";
  wrap.innerHTML = SAMPLE_CALLS.map(sc=>'<article class="sample-card"><h3>'+esc(sc.title)+'</h3><p class="helper">'+esc(sc.scenario)+"</p>"
    + "<ol>"+sc.lines.map(l=>"<li><strong>"+esc(l[0])+":</strong> "+esc(l[1])+"</li>").join("")+"</ol>"
    + '<button type="button" class="btn btn-secondary sample-play" data-id="'+esc(sc.id)+'">Play sample</button></article>').join("");
  wrap.querySelectorAll(".sample-play").forEach(b=>b.addEventListener("click", ()=>{
    const sc = SAMPLE_CALLS.find(x=>x.id===b.dataset.id); if(!sc) return;
    const tg = $("voiceToggle");
    if(tg && tg.checked){ sc.lines.forEach(l=>speak(l[1])); toast("Playing sample with your browser voice."); }
    else toast("Turn on “Read agent lines aloud” in the simulator to hear this sample. The script is shown on the card.");
  }));
}
function renderKnowledge(){
  const k = state.knowledge;
  $("sourceList").innerHTML = k.sources.length ? k.sources.map(src=>
    listItem(src.label, src.type+" · last trained "+new Date(src.lastTrainedAt||src.addedAt).toLocaleString("en-IN"),
      '<button type="button" class="btn btn-secondary src-refresh" data-id="'+esc(src.id)+'">Refresh</button>'
      + '<button type="button" class="btn btn-danger-quiet src-remove" data-id="'+esc(src.id)+'">Remove</button>')).join("")
    : '<p class="helper">No training sources yet. Paste profile text above to add one.</p>';
  document.querySelectorAll(".src-refresh").forEach(b=>b.addEventListener("click", ()=>{
    const r = refreshKnowledge(state, b.dataset.id, new Date());
    if(r.ok){ saveState(); renderKnowledge(); toast("Source marked refreshed. Live re-reading happens in the VPS phase."); }
    else toast("Refresh is limited to once per 24 hours. Next refresh after "+new Date(r.nextAt).toLocaleString("en-IN")+". The agent keeps using the current knowledge meanwhile.");
  }));
  document.querySelectorAll(".src-remove").forEach(b=>b.addEventListener("click", ()=>{
    state.knowledge.sources = state.knowledge.sources.filter(x=>x.id!==b.dataset.id); saveState(); renderKnowledge(); toast("Training source removed.");
  }));
  $("pageList").innerHTML = k.pages.length ? k.pages.map(pg=>
    listItem(pg.title||pg.url, pg.url,
      '<label class="voice-toggle"><input type="checkbox" class="page-toggle" data-id="'+esc(pg.id)+'"'+(pg.enabled?" checked":"")+'><span>Use page</span></label>'
      + '<button type="button" class="btn btn-danger-quiet page-remove" data-id="'+esc(pg.id)+'">Remove</button>')).join("")
    : '<p class="helper">No pages yet. Paste text containing page addresses, or add a website source.</p>';
  document.querySelectorAll(".page-toggle").forEach(cb=>cb.addEventListener("change", ()=>{
    const pg = state.knowledge.pages.find(x=>x.id===cb.dataset.id); if(pg){ pg.enabled = cb.checked; saveState(); toast(cb.checked?"Page will be used.":"Page ignored by the agent."); }
  }));
  document.querySelectorAll(".page-remove").forEach(b=>b.addEventListener("click", ()=>{
    state.knowledge.pages = state.knowledge.pages.filter(x=>x.id!==b.dataset.id); saveState(); renderKnowledge();
  }));
  const notes = $("notesInput"); if(document.activeElement!==notes) notes.value = k.notes||"";
  $("faqCount").textContent = "("+k.faqs.length+" of 20)";
  $("faqList").innerHTML = k.faqs.length ? k.faqs.map(f=>
    listItem(f.q, f.a, '<button type="button" class="btn btn-danger-quiet faq-remove" data-id="'+esc(f.id)+'">Remove</button>')).join("")
    : '<p class="helper">No custom FAQs yet.</p>';
  document.querySelectorAll(".faq-remove").forEach(b=>b.addEventListener("click", ()=>{
    state.knowledge.faqs = state.knowledge.faqs.filter(x=>x.id!==b.dataset.id); saveState(); renderKnowledge();
  }));
  const gated = !planLimits(state.plan.id).trainingFiles;
  $("fileInput").disabled = gated;
  $("fileList").innerHTML = (gated ? '<p class="gate-note">Training files are a Growth feature in the planned tiers. Switch the demo plan to Growth to try them.</p>' : "")
    + (k.files.length ? k.files.map(f=>listItem(f.name, f.chars? f.chars+" characters read locally" : "Listed — parsed on the server in the VPS phase",
      '<button type="button" class="btn btn-danger-quiet file-remove" data-id="'+esc(f.id)+'">Remove</button>')).join("")
      : '<p class="helper">No training files yet.</p>');
  document.querySelectorAll(".file-remove").forEach(b=>b.addEventListener("click", ()=>{
    state.knowledge.files = state.knowledge.files.filter(x=>x.id!==b.dataset.id); saveState(); renderKnowledge();
  }));
}
function renderScenarios(){
  const gate = canAddScenario(state);
  $("scenarioCount").textContent = gate.used+" of "+(gate.limit===Infinity?"unlimited":gate.limit)+" scenarios · "+planLimits(state.plan.id).label+" plan";
  const g = $("scenarioGate");
  g.hidden = gate.ok;
  if(!gate.ok) g.textContent = "You have used all "+gate.limit+" message scenarios on the "+planLimits(state.plan.id).label+" plan. Upgrade to add more — in this demo, switch the plan in Usage and plan to keep exploring.";
  $("scenarioList").innerHTML = state.scenarios.length ? state.scenarios.map(sc=>
    listItem(sc.name, sc.brief+" Questions: "+sc.questions.join(" / "),
      '<label class="voice-toggle"><input type="checkbox" class="sc-toggle" data-id="'+esc(sc.id)+'"'+(sc.enabled!==false?" checked":"")+'><span>On</span></label>'
      + '<button type="button" class="btn btn-danger-quiet sc-remove" data-id="'+esc(sc.id)+'">Remove</button>')).join("")
    : '<p class="helper">No scenarios yet. Callers who do not match get the standard message: name, phone and reason.</p>';
  document.querySelectorAll(".sc-toggle").forEach(cb=>cb.addEventListener("change", ()=>{
    const sc = state.scenarios.find(x=>x.id===cb.dataset.id); if(sc){ sc.enabled = cb.checked; saveState(); }
  }));
  document.querySelectorAll(".sc-remove").forEach(b=>b.addEventListener("click", ()=>{
    state.scenarios = state.scenarios.filter(x=>x.id!==b.dataset.id); saveState(); renderScenarios(); renderSetup();
  }));
  $("linkList").innerHTML = state.textLinks.length ? state.textLinks.map(l=>
    listItem(l.topic, l.url, '<button type="button" class="btn btn-danger-quiet link-remove" data-id="'+esc(l.id)+'">Remove</button>')).join("")
    : '<p class="helper">No text-a-link topics yet.</p>';
  document.querySelectorAll(".link-remove").forEach(b=>b.addEventListener("click", ()=>{
    state.textLinks = state.textLinks.filter(x=>x.id!==b.dataset.id); saveState(); renderScenarios();
  }));
  const am = $("apptMode"); if(document.activeElement!==am) am.value = state.business.appointmentMode||"direct";
}
function renderTransfers(){
  const wfGated = !planLimits(state.plan.id).waterfall;
  const g = $("transferGate");
  g.hidden = !wfGated;
  if(wfGated) g.textContent = "Waterfall transfers are a Growth feature in the planned tiers. Warm and cold transfers work on every plan.";
  const wfOpt = $("trType").querySelector('option[value="waterfall"]'); if(wfOpt) wfOpt.disabled = wfGated;
  $("transferList").innerHTML = state.transferScenarios.length ? state.transferScenarios.map(sc=>
    listItem(sc.name+" · "+sc.type, sc.numbers.map(maskPhone).join(", ")+" · "+(sc.from||"00:00")+"–"+(sc.to||"23:59")+(sc.collectFirst?" · collects details first":""),
      '<label class="voice-toggle"><input type="checkbox" class="tr-toggle" data-id="'+esc(sc.id)+'"'+(sc.enabled!==false?" checked":"")+'><span>On</span></label>'
      + '<button type="button" class="btn btn-danger-quiet tr-remove" data-id="'+esc(sc.id)+'">Remove</button>')).join("")
    : '<p class="helper">No transfer scenarios. The agent will take a message instead.</p>';
  document.querySelectorAll(".tr-toggle").forEach(cb=>cb.addEventListener("change", ()=>{
    const sc = state.transferScenarios.find(x=>x.id===cb.dataset.id); if(sc){ sc.enabled = cb.checked; saveState(); }
  }));
  document.querySelectorAll(".tr-remove").forEach(b=>b.addEventListener("click", ()=>{
    state.transferScenarios = state.transferScenarios.filter(x=>x.id!==b.dataset.id); saveState(); renderTransfers();
  }));
  $("spamBlockTollFree").checked = !!state.spam.blockTollFree;
  $("spamDetectSales").checked = !!state.spam.detectSales;
  $("spamBlockedList").innerHTML = state.spam.blocked.length ? state.spam.blocked.map(num=>
    listItem(maskPhone(num), "Rejected before answering · no minutes used",
      '<button type="button" class="btn btn-danger-quiet spam-unblock" data-num="'+esc(num)+'">Unblock</button>')).join("")
    : '<p class="helper">No blocked numbers yet.</p>';
  document.querySelectorAll(".spam-unblock").forEach(b=>b.addEventListener("click", ()=>{
    state.spam.blocked = state.spam.blocked.filter(x=>x!==b.dataset.num); saveState(); renderTransfers();
  }));
}
function renderInbox(){
  const entries = inboxFilter(unifiedInbox(state), $("inboxChannel").value, $("inboxSearch").value, $("inboxSpamOnly").checked);
  $("inboxEmpty").hidden = entries.length!==0;
  $("inboxList").innerHTML = entries.slice(0,40).map(e=>{
    const when = new Date(e.at).toLocaleString("en-IN",{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"});
    const conv = state.conversations.find(c=>c.id===e.id);
    const takeover = conv ? (conv.humanTakeover
      ? '<button type="button" class="btn btn-secondary inbox-handback" data-id="'+esc(e.id)+'">Hand back to AI</button>'
      : '<button type="button" class="btn btn-secondary inbox-join" data-id="'+esc(e.id)+'">Join conversation</button>') : "";
    const msgs = (e.messages||[]).length ? "<ol>"+e.messages.map(m=>"<li><strong>"+esc(m.who)+":</strong> "+esc(m.text)+"</li>").join("")+"</ol>" : "";
    return '<div class="list-item"><div><strong>'+esc(e.name||"Conversation")+'</strong>'
      + '<span class="pill pill-channel">'+esc(e.channel)+"</span> "+(e.spam?'<span class="pill pill-spam">SPAM</span> ':"")
      + outcomePill(e.outcome||"info")+' <span class="helper">'+esc(when)+(e.sample?" · Sample":"")+(conv&&conv.humanTakeover?" · You have joined — AI paused":"")+(e.channel==="social"?(metaWindowOpen(e,new Date())?" · Reply window open (24h)":" · Reply window closed — reopens on a new message"):"")+"</span>"
      + '<span class="helper">'+esc(e.summary||"")+"</span>"+msgs+'</div><div class="appt-actions">'+takeover+"</div></div>";
  }).join("");
  document.querySelectorAll(".inbox-join").forEach(b=>b.addEventListener("click", ()=>{
    const c = state.conversations.find(x=>x.id===b.dataset.id); if(!c) return;
    c.humanTakeover = true; c.messages.push({who:"system", text:"A team member has joined this conversation."});
    saveState(); renderInbox(); renderWidget(); toast("You joined. The AI is paused for this conversation.");
  }));
  document.querySelectorAll(".inbox-handback").forEach(b=>b.addEventListener("click", ()=>{
    const c = state.conversations.find(x=>x.id===b.dataset.id); if(!c) return;
    c.humanTakeover = false; c.messages.push({who:"system", text:"The team member left. The AI is answering again."});
    saveState(); renderInbox(); renderWidget(); toast("Handed back to the AI.");
  }));
}
function renderNotifications(){
  const n = state.notifications;
  $("notifRecipients").innerHTML = n.recipients.length ? n.recipients.map(r=>
    listItem(r.name, [r.email, r.phone?maskPhone(r.phone):""].filter(Boolean).join(" · ")||"No contact details yet",
      '<button type="button" class="btn btn-danger-quiet rcpt-remove" data-id="'+esc(r.id)+'">Remove</button>')).join("")
    : '<p class="helper">No recipients. Add who should hear about new conversations.</p>';
  document.querySelectorAll(".rcpt-remove").forEach(b=>b.addEventListener("click", ()=>{
    state.notifications.recipients = state.notifications.recipients.filter(x=>x.id!==b.dataset.id); saveState(); renderNotifications();
  }));
  $("nchEmail").checked = !!n.channels.email; $("nchSms").checked = !!n.channels.sms; $("nchPush").checked = !!n.channels.push;
  $("ntyCall").checked = !!n.types.call; $("ntyChat").checked = !!n.types.chat; $("ntyText").checked = !!n.types.text;
  $("ntySocial").checked = !!n.types.social; $("ntySpam").checked = !!n.types.spam;
  $("notifFeed").innerHTML = n.feed.length ? n.feed.slice(0,10).map(f=>
    listItem(f.title, f.summary+" · To: "+(f.recipients.join(", ")||"nobody")+" · Via: "+(f.via.join(", ")||"feed only")+". "+f.delivery)).join("")
    : '<p class="helper">No notifications yet. Finish a simulated call or send a widget chat.</p>';
}
function renderUsage(){
  const u = usageStatus(state, new Date());
  $("usageMeter").style.width = u.pct+"%";
  $("usageText").textContent = u.used+" of about "+u.cap+" planned minutes used this month ("+u.pct+"%). "+u.message
    + (u.over>0 ? " Overage at planned India rates would be ₹"+u.overageLow+"–₹"+u.overageHigh+"." : "");
  if(document.activeElement!==$("planSelect")) $("planSelect").value = state.plan.id;
  if(document.activeElement!==$("regionSelect")) $("regionSelect").value = state.plan.region||"IN";
  $("annualToggle").checked = !!state.plan.annual;
  const trial = state.plan.trialEndsAt ? new Date(state.plan.trialEndsAt) : null;
  $("trialNote").textContent = trial && trial>new Date()
    ? "Planned 7-day trial with all features would run to "+trial.toLocaleDateString("en-IN")+". Cancel anytime is planned; billing connects in the VPS phase."
    : "Planned 7-day trial with all features; cancel anytime. Billing connects in the VPS phase.";
  renderPricing();
}
function renderPricing(){
  const grid = $("pricingGrid"); if(!grid) return;
  const region = state.plan.region||"IN", annual = !!state.plan.annual;
  grid.innerHTML = Object.values(PLANS).map(pl=>{
    let price = region==="IN" ? pl.priceIN : pl.priceUS;
    if(annual && pl.id==="starter") price = region==="IN" ? "₹29,990/yr" : "$790/yr";
    const lim = pl.scenarioLimit===Infinity ? "Unlimited message scenarios" : pl.scenarioLimit+" message scenarios";
    return '<div class="price-box"><h3>'+esc(pl.label)+'</h3><p class="price-big">'+esc(price)+"</p><ul>"
      + "<li>About "+pl.minutes+" minutes a month</li><li>"+lim+"</li>"
      + "<li>"+(pl.waterfall?"Warm, cold and waterfall transfers":"Warm and cold transfers")+"</li>"
      + "<li>"+(pl.textingWidget?"Website chat and texting widget":"Website chat widget")+"</li>"
      + "<li>Spam blocking and unified inbox</li></ul>"
      + '<p class="helper">'+esc(pl.note)+"</p></div>";
  }).join("");
}
const INTEGRATIONS = [
  {group:"Calendars", items:["Google Calendar","Calendly","Acuity","Appointlet","GoHighLevel calendars"]},
  {group:"CRMs", items:["HubSpot","Zoho CRM","Zoho Bigin","Pipedrive","GoHighLevel","Jobber","Housecall Pro","Workiz","Salesforce","Monday CRM","Freshsales","Insightly","Close","Copper","Nutshell","Capsule","Less Annoying CRM","Keap"]},
  {group:"Channels and commerce", items:["Zapier","Facebook Messenger","Instagram DMs","Yelp Request-a-Quote","Shopify"]}
];
function renderIntegrations(){
  $("integrationCatalogue").innerHTML = INTEGRATIONS.map(g=>
    '<div class="catalogue-group"><h3 class="subhead">'+esc(g.group)+'</h3><div class="catalogue-grid">'
    + g.items.map(name=>'<div class="catalogue-card"><strong>'+esc(name)+'</strong><span class="helper">Not connected in this demo.</span>'
      + '<button type="button" class="btn btn-secondary" disabled title="Connects with your account in the VPS phase">Connect in VPS phase</button></div>').join("")
    + "</div></div>").join("");
  const r = state.integrations.crmRules;
  $("crmMatch").checked = !!r.matchByPhone; $("crmCreate").checked = !!r.createIfNew;
  $("crmExSpam").checked = !!r.excludeSpam; $("crmExHang").checked = !!r.excludeHangups; $("crmExNoName").checked = !!r.excludeNoName;
  const preview = crmLogPreview(state).slice(0,8);
  $("crmPreview").innerHTML = "<h3 class='subhead'>Simulated CRM log preview</h3>" + (preview.length
    ? preview.map(row=>listItem(row.caller+" · "+row.action, row.why)).join("")
    : '<p class="helper">No calls yet to preview.</p>');
  const latest = unifiedInbox(state)[0];
  $("zapierPayload").textContent = latest ? JSON.stringify({event:"new_conversation", channel:latest.channel, outcome:latest.outcome,
    summary:latest.summary, spam:latest.spam, at:latest.at}, null, 2) : "No conversation yet.";
}
const FWD_ITEMS = [
  ["carrier","Confirmed forwarding option with my carrier"],
  ["number","Forwarding points to the FrontDesk AI number (issued at setup)"],
  ["mode","Forwarding mode chosen (all calls / overflow / after hours)"],
  ["test-call","Made a test call from another phone"],
  ["inbox","Test summary arrived in the inbox"]
];
function renderForwarding(){
  const ac = $("fwdAreaCode"); if(ac && document.activeElement!==ac) ac.value = state.forwarding.areaCode||"";
  document.querySelectorAll('input[name="fwdMode"]').forEach(r=>{ r.checked = r.value===state.forwarding.mode; });
  $("fwdChecklist").innerHTML = FWD_ITEMS.map(([key,label])=>
    '<label class="voice-toggle" style="display:flex;margin-bottom:8px"><input type="checkbox" class="fwd-check" data-key="'+key+'"'
    +(state.forwarding.checklist[key]?" checked":"")+'><span>'+esc(label)+"</span></label>").join("");
  document.querySelectorAll(".fwd-check").forEach(cb=>cb.addEventListener("change", ()=>{
    state.forwarding.checklist[cb.dataset.key] = cb.checked;
    state.forwarding.testCallDone = !!state.forwarding.checklist["test-call"];
    saveState(); renderSetup();
  }));
}
function renderTeam(){
  $("teamList").innerHTML = state.team.map(t=>
    listItem(t.name+" · "+t.role, t.email||"No email yet",
      '<button type="button" class="btn btn-danger-quiet team-remove" data-id="'+esc(t.id)+'">Remove</button>')).join("");
  document.querySelectorAll(".team-remove").forEach(b=>b.addEventListener("click", ()=>{
    const t = state.team.find(x=>x.id===b.dataset.id);
    if(t && t.role==="owner" && state.team.filter(x=>x.role==="owner").length<=1){ toast("Keep at least one owner."); return; }
    state.team = state.team.filter(x=>x.id!==b.dataset.id); saveState(); renderTeam();
  }));
  $("acctRecording").checked = !!state.account.recordingOn;
  $("acctSmsNote").textContent = "SMS compliance verification: "+(state.account.smsCompliance==="verified"?"verified":"not verified yet — completed with your number in the VPS phase")+". Login details are managed with accounts in the VPS phase.";
}
function renderWidget(){
  const w = state.widget;
  if(document.activeElement!==$("widgetMode")) $("widgetMode").value = w.mode;
  if(document.activeElement!==$("widgetColour")) $("widgetColour").value = w.colour||"teal";
  if(document.activeElement!==$("widgetHeading")) $("widgetHeading").value = w.heading||"Chat with us";
  $("embedSnippet").value = "<script src=\"your-frontdesk-server.example/widget.js\" data-business=\""+state.business.name.replace(/"/g,"")+"\"><\/script>";
  const wrap = $("widgetWrap");
  wrap.hidden = w.mode==="off";
  wrap.dataset.colour = w.colour||"teal";
  $("widgetBubble").textContent = w.mode==="texting" ? "Text us" : "Chat";
  $("widgetTitle").textContent = w.heading||"Chat with us";
  $("widgetModeNote").textContent = w.mode==="texting"
    ? "Leave your name and number. Simulated here; real SMS connects in the VPS phase."
    : "Instant answers from "+state.business.name+" knowledge. No contact details needed.";
  $("widgetForm").hidden = w.mode!=="chat";
  $("widgetTextingForm").hidden = w.mode!=="texting";
  const conv = state.conversations.find(c=>c.id===widgetConvId);
  $("widgetTakeoverNote").hidden = !(conv && conv.humanTakeover);
}
function widgetSay(who, text){
  const li = document.createElement("li");
  li.className = "msg "+(who==="agent"?"msg-agent":who==="caller"?"msg-caller":"msg-system");
  li.innerHTML = '<span class="msg-who">'+(who==="agent"?"Agent":who==="caller"?"You":"Note")+"</span>"+esc(text);
  $("widgetMessages").appendChild(li);
  $("widgetMessages").scrollTop = $("widgetMessages").scrollHeight;
}
function renderV3(){
  renderSampleCalls(); renderKnowledge(); renderScenarios(); renderTransfers();
  renderInbox(); renderNotifications(); renderUsage(); renderIntegrations();
  renderForwarding(); renderTeam(); renderWidget();
}

/* v3 wiring */
$("trainParseBtn").addEventListener("click", ()=>{
  pendingParsed = parseTrainingText($("trainPaste").value);
  const p = pendingParsed, box = $("trainReview");
  const rows = [["Business name",p.name],["Phone",p.phone],["Email",p.email],["Address",p.address],
    ["Hours",p.open&&p.close?p.open+"–"+p.close:""],["Services",p.services.join(", ")],
    ["FAQs found",String(p.faqs.length)],["Pages found",p.pages.map(x=>x.url).join(", ")]].filter(r=>r[1]);
  box.hidden = false;
  box.innerHTML = "<h3>What was found in your text</h3>"
    + (rows.length ? "<dl>"+rows.map(r=>"<dt>"+esc(r[0])+"</dt><dd>"+esc(r[1])+"</dd>").join("")+"</dl>"
      + '<button type="button" class="btn btn-primary" id="trainApplyBtn">Apply to my business</button>'
      : "<p>Nothing recognisable was found. Try labelled lines like “Services: Cleaning, Braces” and “Hours: 9:00 am to 8:00 pm”.</p>");
  const apply = $("trainApplyBtn");
  if(apply) apply.addEventListener("click", ()=>{
    const applied = applyTrainingParse(state, pendingParsed, new Date());
    saveState(); renderAll();
    toast("Applied: "+(applied.join(", ")||"nothing new")+". Review Business settings, then publish if you keep a draft.");
  });
});
$("trainUrlBtn").addEventListener("click", ()=>{
  const url = $("trainUrl").value.trim(); if(!url){ $("trainUrl").focus(); return; }
  state.knowledge.sources.push({id:"src-"+Date.now(), type:"website", label:url, addedAt:new Date().toISOString(), lastTrainedAt:new Date().toISOString()});
  if(state.knowledge.pages.length<200 && !state.knowledge.pages.some(x=>x.url===url))
    state.knowledge.pages.push({id:"page-"+Date.now(), url, title:url, enabled:true});
  saveState(); renderKnowledge(); toast("Source saved. Reading the live site happens in the VPS phase — paste its text to train here.");
});
$("notesSave").addEventListener("click", ()=>{ state.knowledge.notes = $("notesInput").value; saveState(); toast("Knowledge notes saved."); });
$("faqForm").addEventListener("submit", e=>{
  e.preventDefault();
  if(state.knowledge.faqs.length>=20){ toast("FAQ limit reached (20). Remove one to add another."); return; }
  state.knowledge.faqs.push({id:"faq-"+Date.now(), q:$("faqQ").value.trim(), a:$("faqA").value.trim()});
  $("faqQ").value=""; $("faqA").value=""; saveState(); renderKnowledge(); toast("FAQ added.");
});
$("fileInput").addEventListener("change", e=>{
  const file = e.target.files && e.target.files[0]; if(!file) return;
  const isText = /\.(txt|md)$/i.test(file.name);
  const meta = {id:"file-"+Date.now(), name:file.name, size:file.size, addedAt:new Date().toISOString(), chars:0};
  if(isText && window.FileReader){
    const reader = new FileReader();
    reader.onload = ()=>{
      const text = String(reader.result||""); meta.chars = text.length;
      const parsed = parseTrainingText(text);
      if(parsed.faqs.length) applyTrainingParse(state, {faqs:parsed.faqs, pages:[], services:[]}, new Date());
      state.knowledge.notes = ((state.knowledge.notes||"")+"\n"+text.slice(0,1000)).trim();
      state.knowledge.files.push(meta); saveState(); renderKnowledge();
      toast("File read locally: "+meta.chars+" characters added to knowledge notes.");
    };
    reader.readAsText(file);
  } else {
    state.knowledge.files.push(meta); saveState(); renderKnowledge();
    toast("File listed. This type is parsed on the server in the VPS phase — its contents were not learned here.");
  }
  e.target.value = "";
});
$("scSuggest").addEventListener("click", ()=>{
  $("scBrief").value = suggestScenarioBrief($("scName").value.trim()||"new caller", state.business);
  toast("Local suggestion inserted. Edit it before adding.");
});
$("scenarioForm").addEventListener("submit", e=>{
  e.preventDefault();
  if(!canAddScenario(state).ok){ toast("Scenario limit reached on this plan. Switch the demo plan to add more."); return; }
  state.scenarios.push({id:"sc-"+Date.now(), name:$("scName").value.trim(), brief:$("scBrief").value.trim(),
    questions:$("scQuestions").value.split(/\n/).map(x=>x.trim()).filter(Boolean), enabled:true});
  $("scName").value=""; $("scBrief").value=""; $("scQuestions").value="";
  saveState(); renderScenarios(); renderSetup(); toast("Message scenario added.");
});
$("linkForm").addEventListener("submit", e=>{
  e.preventDefault();
  state.textLinks.push({id:"link-"+Date.now(), topic:$("linkTopic").value.trim(), url:$("linkUrl").value.trim()});
  $("linkTopic").value=""; $("linkUrl").value=""; saveState(); renderScenarios(); toast("Text-a-link topic added.");
});
$("apptMode").addEventListener("change", e=>{
  state.business.appointmentMode = e.target.value; saveState();
  toast(e.target.value==="link" ? "Callers will be texted a booking link (simulated in calls)." : "Callers book directly in the diary.");
});
$("transferForm").addEventListener("submit", e=>{
  e.preventDefault();
  if(state.transferScenarios.length>=20){ toast("Transfer scenario limit reached (20)."); return; }
  const numbers = $("trNumbers").value.split(/\n/).map(x=>x.trim()).filter(Boolean).slice(0,5);
  if(!numbers.length){ toast("Add at least one number."); return; }
  const bad = numbers.find(n=>!validPhone(n) && !isTollFree(n));
  if(bad){ toast("That number does not look valid: "+bad); return; }
  if($("trType").value==="waterfall" && !planLimits(state.plan.id).waterfall){ toast("Waterfall transfers need the Growth plan in the planned tiers."); return; }
  const days = Array.from(document.querySelectorAll('input[name="trDay"]:checked')).map(cb=>Number(cb.value));
  state.transferScenarios.push({id:"tr-"+Date.now(), name:$("trName").value.trim(), numbers:numbers.map(n=>formatPhone(n)||n),
    type:$("trType").value, days:days.length?days:[0,1,2,3,4,5,6], from:$("trFrom").value||"00:00", to:$("trTo").value||"23:59",
    collectFirst:$("trCollect").checked, enabled:true});
  $("trName").value=""; $("trNumbers").value=""; saveState(); renderTransfers(); toast("Transfer scenario added.");
});
$("spamBlockTollFree").addEventListener("change", e=>{ state.spam.blockTollFree = e.target.checked; saveState(); toast(e.target.checked?"Toll-free callers will be rejected before answering.":"Toll-free callers will ring through."); });
$("spamDetectSales").addEventListener("change", e=>{ state.spam.detectSales = e.target.checked; saveState(); });
$("spamForm").addEventListener("submit", e=>{
  e.preventDefault();
  const num = $("spamBlockInput").value.trim(); if(!num) return;
  if(!validPhone(num) && !isTollFree(num)){ toast("That number does not look valid."); return; }
  state.spam.blocked.push(formatPhone(num)||num); $("spamBlockInput").value="";
  saveState(); renderTransfers(); toast("Number blocked.");
});
$("inboxSearch").addEventListener("input", renderInbox);
$("inboxChannel").addEventListener("change", renderInbox);
$("inboxSpamOnly").addEventListener("change", renderInbox);
$("rcptForm").addEventListener("submit", e=>{
  e.preventDefault();
  state.notifications.recipients.push({id:"rcpt-"+Date.now(), name:$("rcptName").value.trim(), email:$("rcptEmail").value.trim(), phone:$("rcptPhone").value.trim()});
  $("rcptName").value=""; $("rcptEmail").value=""; $("rcptPhone").value="";
  saveState(); renderNotifications(); toast("Recipient added.");
});
[["nchEmail","channels","email"],["nchSms","channels","sms"],["nchPush","channels","push"],
 ["ntyCall","types","call"],["ntyChat","types","chat"],["ntyText","types","text"],["ntySocial","types","social"],["ntySpam","types","spam"]
].forEach(([id,group,key])=>{ $(id).addEventListener("change", e=>{ state.notifications[group][key] = e.target.checked; saveState(); }); });
$("planSelect").addEventListener("change", e=>{ state.plan.id = e.target.value;
  if(!planLimits(state.plan.id).textingWidget && state.widget.mode==="texting"){ state.widget.mode = "chat"; toast("Website texting needs Growth, so the widget switched back to chat."); }
  saveState(); renderAll(); toast("Demo plan: "+planLimits(state.plan.id).label+". Gating updated everywhere."); });
$("regionSelect").addEventListener("change", e=>{ state.plan.region = e.target.value; saveState(); renderUsage(); });
$("annualToggle").addEventListener("change", e=>{ state.plan.annual = e.target.checked; saveState(); renderUsage(); });
$("widgetMode").addEventListener("change", e=>{
  if(e.target.value==="texting" && !planLimits(state.plan.id).textingWidget){
    toast("Website texting is a Growth feature in the planned tiers. Switch the demo plan to try it.");
    e.target.value = state.widget.mode; return;
  }
  state.widget.mode = e.target.value; saveState(); renderWidget(); renderSetup();
});
$("widgetColour").addEventListener("change", e=>{ state.widget.colour = e.target.value; saveState(); renderWidget(); });
$("widgetHeading").addEventListener("input", e=>{ state.widget.heading = e.target.value; saveState(); $("widgetTitle").textContent = e.target.value||"Chat with us"; });
$("embedCopy").addEventListener("click", async ()=>{ try{ await navigator.clipboard.writeText($("embedSnippet").value); toast("Snippet copied. It goes live with your server in the VPS phase."); }catch(err){ toast("Copy failed — select the snippet manually."); } });
$("widgetBubble").addEventListener("click", ()=>{
  const box = $("widgetPanelBox"); const open = box.hidden;
  box.hidden = !open; $("widgetBubble").setAttribute("aria-expanded", String(open));
  if(open){ renderWidget(); if(!$("widgetMessages").children.length) widgetSay("agent", "Hello, "+state.business.name+". Ask me about fees, hours or booking."); $("widgetInput").focus(); }
});
$("widgetClose").addEventListener("click", ()=>{ $("widgetPanelBox").hidden = true; $("widgetBubble").setAttribute("aria-expanded","false"); $("widgetBubble").focus(); });
$("widgetForm").addEventListener("submit", e=>{
  e.preventDefault();
  const text = $("widgetInput").value.trim(); if(!text) return;
  $("widgetInput").value = "";
  widgetSay("caller", text);
  let conv = state.conversations.find(c=>c.id===widgetConvId);
  if(!conv){
    conv = {id:"conv-"+Date.now(), channel:"chat", at:new Date().toISOString(), name:"Website visitor", phone:"",
      summary:"Website chat: "+text, outcome:"info", spam:false, sample:false, humanTakeover:false, messages:[]};
    state.conversations.push(conv); widgetConvId = conv.id;
    pushNotification(state, {channel:"chat", summary:conv.summary, spam:false}, new Date());
  }
  conv.messages.push({who:"caller", text});
  if(conv.humanTakeover){
    widgetSay("system", "A team member has joined — your message is with them. The AI is paused.");
  } else {
    const answer = widgetAnswer(state, text);
    conv.messages.push({who:"agent", text:answer});
    setTimeout(()=>widgetSay("agent", answer), 250);
  }
  saveState(); renderInbox(); renderNotifications();
});
$("widgetTextingForm").addEventListener("submit", e=>{
  e.preventDefault();
  const res = captureWidgetTexting(state, {name:$("wtName").value, phone:$("wtPhone").value, message:$("wtMessage").value}, new Date());
  if(!res.ok){ toast(res.reason==="phone" ? "That mobile number does not look valid." : "Please add your name."); return; }
  pushNotification(state, {channel:"text", summary:res.conversation.summary, spam:false}, new Date());
  saveState(); renderAll();
  widgetSay("system", "Thanks, "+res.conversation.name+". Your message is in the inbox and a callback is queued. Real SMS connects in the VPS phase.");
  toast("Texting request captured in the inbox.");
});
[["crmMatch","matchByPhone"],["crmCreate","createIfNew"],["crmExSpam","excludeSpam"],["crmExHang","excludeHangups"],["crmExNoName","excludeNoName"]
].forEach(([id,key])=>{ $(id).addEventListener("change", e=>{ state.integrations.crmRules[key] = e.target.checked; saveState(); renderIntegrations(); }); });
$("orderForm").addEventListener("submit", e=>{
  e.preventDefault();
  const v = $("orderVerify").value.trim();
  const input = {orderNo:$("orderNo").value.trim()};
  if(v.includes("@")) input.email = v; else if(validPhone(v)) input.phone = v; else input.pin = v;
  const r = verifyOrderLookup(state.commerce.sampleOrders, input);
  $("orderResult").textContent = r.ok ? r.status : "We could not verify that order. Check the order number and the phone, email or PIN on the order. A name alone never counts.";
});
document.querySelectorAll('input[name="fwdMode"]').forEach(r=>r.addEventListener("change", ()=>{
  state.forwarding.mode = r.value;
  if(r.value==="after-hours") state.business.overflowOnly = false;
  saveState(); toast("Forwarding mode saved for setup.");
}));
$("fwdAreaCode").addEventListener("change", e=>{ state.forwarding.areaCode = e.target.value.trim(); saveState(); toast("Area-code preference saved. No number is reserved in this demo."); });
$("teamForm").addEventListener("submit", e=>{
  e.preventDefault();
  state.team.push({id:"team-"+Date.now(), name:$("teamName").value.trim(), email:$("teamEmail").value.trim(), role:$("teamRole").value});
  $("teamName").value=""; $("teamEmail").value=""; saveState(); renderTeam(); toast("Team member added. Their login arrives with accounts in the VPS phase.");
});
$("acctRecording").addEventListener("change", e=>{ state.account.recordingOn = e.target.checked; saveState(); });
function collectDraftSnapshot(){
  const snap = JSON.parse(JSON.stringify(state.business));
  snap.name = $("bizName").value.trim() || snap.name;
  snap.open = $("bizOpen").value || snap.open; snap.close = $("bizClose").value || snap.close;
  snap.fees = $("bizFees").value.trim(); snap.address = $("bizAddress").value.trim();
  snap.documents = $("bizDocuments").value.trim(); snap.greeting = $("bizGreeting").value.trim();
  snap.tone = $("bizTone").value; snap.language = $("bizLanguage").value;
  snap.pronunciation = $("bizPronunciation").value.trim(); snap.email = $("bizEmail").value.trim();
  snap.overview = $("bizOverview").value.trim(); snap.altGreeting = $("bizAltGreeting").value.trim();
  snap.serviceAreas = $("bizServiceAreas").value.split(",").map(x=>x.trim()).filter(Boolean);
  return snap;
}
$("draftSave").addEventListener("click", ()=>{ saveDraft(state, collectDraftSnapshot(), new Date()); saveState(); renderBusiness(); toast("Draft saved. The live business is unchanged until you publish."); });
$("draftPublish").addEventListener("click", ()=>{ const r = publishDraft(state); if(r.ok){ saveState(); renderAll(); toast("Draft published. The agent now uses these settings."); } });
$("draftDiscard").addEventListener("click", ()=>{ discardDraft(state); saveState(); renderBusiness(); toast("Draft discarded."); });


/* ----- wiring ----- */
function download(name, content, type){
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([content],{type})); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href), 2000);
}
$("startCall").addEventListener("click", showRing);
$("answerCallBtn").addEventListener("click", answerCall);
$("declineCallBtn").addEventListener("click", declineCall);
$("endCall").addEventListener("click", endCallEarly);
$("watchCall").addEventListener("click", startAutoplay);
$("watchCallHero").addEventListener("click", startAutoplay);
$("stopAutoplay").addEventListener("click", stopAutoplay);
$("ownerAnswers").addEventListener("click", ownerAnswers);
$("ownerNoAnswer").addEventListener("click", ownerNoAnswer);
$("tryItBtn").addEventListener("click", ()=>{ scrollToEl($("simulator")); $("startCall").focus(); });
$("answerForm").addEventListener("submit", e=>{ e.preventDefault(); submitAnswer($("answerInput").value); $("answerInput").value = ""; $("sendAnswer").disabled = true; });
$("answerInput").addEventListener("input", e=>{ $("sendAnswer").disabled = !e.target.value.trim(); });
document.querySelectorAll(".persona-btn").forEach(b=>b.addEventListener("click", ()=>{
  pendingPersona = b.dataset.persona;
  document.querySelectorAll(".persona-btn").forEach(x=>{ const on = x===b; x.classList.toggle("is-selected", on); x.setAttribute("aria-pressed", String(on)); });
  if(PERSONAS[pendingPersona]) $("customPhone").value = PERSONAS[pendingPersona].phone;
  toast("Caller preset loaded: "+PERSONAS[pendingPersona].label+".");
}));
$("closeBriefing").addEventListener("click", ()=>{ $("briefingCard").hidden = true; });
$("voiceToggle").disabled = !("speechSynthesis" in window);
if(!("speechSynthesis" in window)) $("voiceHelp").hidden = false;
$("simLanguage").addEventListener("change", e=>{ state.business.language = e.target.value; saveState(); toast("Script language set. Start a new call to hear it."); });
$("simLanguage").value = state.business.language || "en";

/* templates */
function applyTemplate(kind, invoker){
  askConfirm("Switch to the "+kind+" template?", "This replaces the business, sample logs, appointments and callbacks with that template's labelled sample data. Your current demo data is replaced.", ()=>{
    state = seedFromTemplate(kind, new Date()); state.theme = document.documentElement.dataset.theme || "light";
    state.setup.templateChosen = true; call = null; callGen++; stopTimer();
    $("callLive").hidden = true; $("ringPanel").hidden = true; $("callIdle").hidden = false; $("callOutcome").hidden = true;
    saveState(); renderAll(); $("simLanguage").value = state.business.language; toast("Template loaded: "+state.business.name+" (sample data).");
  }, invoker);
}
document.querySelectorAll(".template-card").forEach(b=>b.addEventListener("click", ()=> applyTemplate(b.dataset.template, b)));

/* business settings */
$("addStaff").addEventListener("click", ()=>{ state.business.staff.push({id:"st-"+Date.now(), name:"New team member", role:""}); renderStaffEditor(); });
$("addService").addEventListener("click", ()=>{ state.business.services.push({name:"New service", duration:30, staffIds:[]}); renderServicesEditor(); });
$("bizForm").addEventListener("submit", e=>{
  e.preventDefault();
  document.querySelectorAll(".staff-name").forEach(inp=>{ const s = state.business.staff[Number(inp.dataset.i)]; if(s) s.name = inp.value.trim()||s.name; });
  document.querySelectorAll(".staff-role").forEach(inp=>{ const s = state.business.staff[Number(inp.dataset.i)]; if(s) s.role = inp.value.trim(); });
  document.querySelectorAll(".svc-name").forEach(inp=>{ const s = state.business.services[Number(inp.dataset.i)]; if(s) s.name = inp.value.trim()||s.name; });
  document.querySelectorAll(".svc-dur").forEach(inp=>{ const s = state.business.services[Number(inp.dataset.i)]; if(s) s.duration = Math.max(10, Number(inp.value)||30); });
  document.querySelectorAll(".svc-staff").forEach(inp=>{ const s = state.business.services[Number(inp.dataset.i)]; if(!s) return;
    const names = inp.value.split(",").map(x=>x.trim().toLowerCase()).filter(Boolean);
    s.staffIds = names.map(nm=>{ const st = state.business.staff.find(x=>x.name.toLowerCase()===nm); return st?st.id:null; }).filter(Boolean); });
  const name = $("bizName").value.trim();
  $("bizNameError").hidden = !!name; if(!name){ $("bizName").focus(); return; }
  const open = $("bizOpen").value, close = $("bizClose").value;
  const bad = !open || !close || timeToMin(close) <= timeToMin(open);
  $("bizHoursError").hidden = !bad; if(bad) return;
  const bs = $("bizBreakStart").value, be = $("bizBreakEnd").value;
  const breakBad = !!bs && !!be && timeToMin(be) <= timeToMin(bs);
  $("bizBreakError").hidden = !breakBad; if(breakBad){ $("bizBreakEnd").focus(); return; }
  const transfer = $("bizTransfer").value.trim();
  const transferBad = transfer && !validPhone(transfer);
  $("bizTransferError").hidden = !transferBad; if(transferBad){ $("bizTransfer").focus(); return; }
  const typeVal = $("bizType").value;
  if(typeVal in TEMPLATES && typeVal !== state.business.type){ applyTemplate(typeVal, e.submitter); return; }
  const closedDays = Array.from(document.querySelectorAll('input[name="closedDay"]:checked')).map(cb=>Number(cb.value));
  const dayHours = {}; let anyDayHours = false;
  for(let d=0; d<7; d++){
    const o = $("dh-open-"+d) ? $("dh-open-"+d).value : "", c = $("dh-close-"+d) ? $("dh-close-"+d).value : "";
    const closed = $("dh-closed-"+d) ? $("dh-closed-"+d).checked : false;
    if(o || c || closed){ anyDayHours = true; dayHours[d] = {open:o||open, close:c||close, closed}; }
  }
  Object.assign(state.business, { name, type:typeVal, open, close, closedDays,
    pronunciation:$("bizPronunciation").value.trim(), email:$("bizEmail").value.trim(), overview:$("bizOverview").value.trim(),
    serviceAreas:$("bizServiceAreas").value.split(",").map(x=>x.trim()).filter(Boolean),
    altGreeting:$("bizAltGreeting").value.trim(), altGreetingAllDay:$("bizAltAllDay").checked, disclaimerOn:$("bizDisclaimer").checked,
    agentName:$("bizAgentName").value.trim(), voiceStyle:$("bizVoice").value,
    askName:$("bizAskName").checked, askSpellName:$("bizAskSpell").checked, collectEmail:$("bizCollectEmail").checked,
    overflowOnly:$("bizOverflow").checked, dayHours: anyDayHours ? dayHours : null,
    breakStart: $("bizBreakStart").value||null, breakEnd: $("bizBreakEnd").value||null,
    horizon: Number($("bizHorizon").value)||7, fees: $("bizFees").value.trim(), address: $("bizAddress").value.trim(),
    documents: $("bizDocuments").value.trim(), greeting: $("bizGreeting").value.trim(), tone: $("bizTone").value,
    language: $("bizLanguage").value, transfer: transfer ? formatPhone(transfer) : "" });
  if(!state.business.services.length) state.business.services = [{name:"General enquiry", duration:30}];
  if(!state.business.staff.length) state.business.staff = [{id:"st-owner", name:"Owner", role:"Owner"}];
  state.setup.settingsSaved = true;
  saveState(); renderAll(); $("simLanguage").value = state.business.language;
  $("bizSaved").hidden = false; setTimeout(()=>{ $("bizSaved").hidden = true; }, 3000);
  toast("Business settings saved.");
});

/* logs tools */
$("logSearch").addEventListener("input", renderLogs);
$("logFilter").addEventListener("change", renderLogs);
$("clearLogs").addEventListener("click", (ev)=> askConfirm("Clear all "+state.logs.length+" call logs?", "Appointments and callbacks stay as they are. This cannot be undone.", ()=>{ state.logs = []; saveState(); renderAll(); toast("Call logs cleared."); }, ev.currentTarget));
$("exportCsv").addEventListener("click", ()=>{ const rows = window._filteredLogs||state.logs; download("frontdesk-call-logs.csv", logsToCsv(rows), "text/csv"); toast("CSV exported — "+rows.length+" filtered row(s)."); });
$("exportJson").addEventListener("click", ()=>{ const rows = window._filteredLogs||state.logs; download("frontdesk-call-logs.json", JSON.stringify(rows, null, 2), "application/json"); toast("JSON exported — "+rows.length+" filtered row(s)."); });

/* appointments manual add */
$("apptService").addEventListener("change", ()=>{ renderApptFormOptions(); });
$("apptStaff").addEventListener("change", refreshApptSlots);
$("apptForm").addEventListener("submit", e=>{
  e.preventDefault();
  const slotVal = $("apptSlot").value; if(!slotVal){ toast("No free slot selected."); return; }
  const parts = slotVal.split("|"); const svc = $("apptService").value; const blocked = svc==="Blocked";
  const phoneVal = $("apptPhone").value.trim();
  const phoneBad = !!phoneVal && !validPhone(phoneVal);
  $("apptPhoneError").hidden = !phoneBad; if(phoneBad){ $("apptPhone").focus(); return; }
  const res = attemptBook(state, {date:parts[0], time:parts[1]}, { callerName: blocked?"Blocked":($("apptName").value.trim()||"Caller"), phone: phoneVal, service: svc, staffId: $("apptStaff").value, manual:true, blocked, duration: blocked ? Number($("apptBlockedDuration").value)||30 : undefined });
  if(!res.ok){ toast("That slot could not be booked ("+res.reason+")."); return; }
  state.setup.appointmentBooked = true; saveState(); renderAll(); toast(blocked ? "Slot blocked." : "Appointment added manually.");
});
$("showCancelled").addEventListener("change", renderAppointments);

/* callbacks add */
$("cbForm").addEventListener("submit", e=>{
  e.preventDefault();
  const name = $("cbName").value.trim(); if(!name){ $("cbName").focus(); return; }
  const cbPhoneVal = $("cbPhone").value.trim();
  const cbPhoneBad = !!cbPhoneVal && !validPhone(cbPhoneVal);
  $("cbPhoneError").hidden = !cbPhoneBad; if(cbPhoneBad){ $("cbPhone").focus(); return; }
  state.callbacks.push({ id:"cb-"+Date.now(), callerName:name, phone:cbPhoneVal, reason:$("cbReason").value.trim()||"Callback", due: new Date($("cbDue").value||Date.now()).toISOString(), status:"open", sample:false, createdAt:new Date().toISOString() });
  saveState(); renderAll(); toast("Callback added.");
});

/* ROI */
$("roiMissed").addEventListener("input", renderROI); $("roiValue").addEventListener("input", renderROI);

/* enquiry */
function enquiryText(){
  return "FrontDesk AI enquiry\nName: "+$("enqName").value.trim()+"\nBusiness type: "+$("enqType").value+"\nPhone: "+$("enqPhone").value.trim()+"\nMessage: "+$("enqMessage").value.trim();
}
$("enqCopy").addEventListener("click", async ()=>{ try{ await navigator.clipboard.writeText(enquiryText()); toast("Enquiry copied."); }catch(e){ toast("Copy failed — select the text manually."); } });
$("enqShare").addEventListener("click", async ()=>{ const text = enquiryText(); if(navigator.share){ try{ await navigator.share({title:"FrontDesk AI enquiry", text}); }catch(e){} } else { try{ await navigator.clipboard.writeText(text); toast("Enquiry copied (share not available)."); }catch(e){ toast("Copy failed."); } } });

/* global search */
function runGlobalSearch(){
  const q = $("globalSearch").value.trim().toLowerCase(); const panel = $("searchResults");
  if(!q){ panel.hidden = true; return; }
  const logs = state.logs.filter(l=>[l.callerName,l.phone,l.reason].join(" ").toLowerCase().includes(q)).slice(0,5);
  const appts = state.appointments.filter(a=>[a.callerName,a.phone,a.service].join(" ").toLowerCase().includes(q)).slice(0,5);
  const callers = buildDirectory(state).filter(c=>[c.name,c.phone].join(" ").toLowerCase().includes(q)).slice(0,5);
  const group = (title, items, target)=> items.length ? '<div class="search-group"><h4>'+title+'</h4>'+items.map(t=>'<button type="button" class="search-item" data-target="'+target+'">'+esc(t)+"</button>").join("")+"</div>" : "";
  panel.innerHTML = group("Calls", logs.map(l=>(l.callerName||"Anonymous")+" — "+(l.reason||"")), "logsTitle")
    + group("Appointments", appts.map(a=>a.callerName+" — "+a.service+" "+a.date+" "+a.time), "apptTitle")
    + group("Callers", callers.map(c=>c.name+" — "+maskPhone(c.phone)), "directoryTitle")
    || '<p class="helper">No matches.</p>';
  panel.hidden = false;
  panel.querySelectorAll(".search-item").forEach(b=>b.addEventListener("click", ()=>{
    panel.hidden = true;
    if(b.dataset.target==="logsTitle"){ $("logSearch").value = $("globalSearch").value.trim(); renderLogs(); }
    const el = $(b.dataset.target); if(el) scrollToEl(el.closest("section")||el);
  }));
}
$("globalSearch").addEventListener("input", runGlobalSearch);
$("globalSearch").addEventListener("keydown", e=>{ if(e.key==="Enter"){ e.preventDefault(); runGlobalSearch(); const first = $("searchResults").querySelector(".search-item"); if(first) first.click(); } });

/* theme / reset */
$("resetDemo").addEventListener("click", (ev)=> askConfirm("Reset the demo?", "Sample data for the current template is restored and your test calls, settings and bookings are removed.", ()=>{
  const kind = state.business.type in TEMPLATES ? state.business.type : "clinic";
  state = seedFromTemplate(kind, new Date()); state.theme = document.documentElement.dataset.theme||"light";
  call = null; callGen++; stopTimer(); $("callLive").hidden = true; $("ringPanel").hidden = true; $("callIdle").hidden = false; $("callOutcome").hidden = true;
  saveState(); renderAll(); toast("Demo reset to sample data.");
}, ev.currentTarget));
function toggleTheme(){
  const next = document.documentElement.dataset.theme==="dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next; state.theme = next; saveState();
}
$("themeToggle").addEventListener("click", toggleTheme);
document.querySelectorAll(".js-goto-sim").forEach(b=>b.addEventListener("click", ()=>{ scrollToEl($("simulator")); $("startCall").focus(); }));
let helpInvoker = null;
function openHelp(invoker){ helpInvoker = invoker || document.activeElement; $("helpModal").hidden = false; $("helpClose").focus(); }
function closeHelp(){ $("helpModal").hidden = true; if(helpInvoker && document.contains(helpInvoker)) helpInvoker.focus(); helpInvoker = null; }
$("shortcutsBtn").addEventListener("click", (ev)=> openHelp(ev.currentTarget));
$("helpClose").addEventListener("click", closeHelp);
$("helpModal").addEventListener("click", e=>{ if(e.target===$("helpModal")) closeHelp(); });
$("confirmModal").addEventListener("click", e=>{ if(e.target===$("confirmModal")) closeConfirm(); });
$("helpModal").addEventListener("keydown", e=>{
  if(e.key!=="Tab") return;
  e.preventDefault(); $("helpClose").focus();
});

/* keyboard */
function typingInField(e){ const t = e.target; return t && (t.tagName==="INPUT" || t.tagName==="TEXTAREA" || t.tagName==="SELECT" || t.isContentEditable); }
document.addEventListener("keydown", e=>{
  if(e.key==="Escape"){
    if(!$("confirmModal").hidden) closeConfirm();
    if(!$("helpModal").hidden) closeHelp();
    if(!$("briefingCard").hidden) $("briefingCard").hidden = true;
    $("searchResults").hidden = true;
    const wp = $("widgetPanelBox"); if(wp && !wp.hidden){ wp.hidden = true; $("widgetBubble").setAttribute("aria-expanded","false"); $("widgetBubble").focus(); }
    return;
  }
  if(!$("confirmModal").hidden) return;
  if(typingInField(e)) return;
  if(e.key==="/"){ e.preventDefault(); $("globalSearch").focus(); }
  else if(e.key==="?"){ openHelp(document.activeElement); }
  else if(e.key==="s" || e.key==="S"){ if(!call && $("ringPanel").hidden) showRing(); }
  else if(e.key==="e" || e.key==="E"){ if(call) endCallEarly(); }
  else if(e.key==="t" || e.key==="T"){ toggleTheme(); }
});

/* init */
document.documentElement.dataset.theme = state.theme || "light";
if(!storageOK) showStorageBanner();
if(loadNotice==="reset") showResetBanner();
if(loadNotice==="migrated"){ const mb=$("migratedBanner"); if(mb) mb.hidden=false; }
saveState();
renderAll(); renderROI();
$("simLanguage").value = state.business.language || "en";
}
