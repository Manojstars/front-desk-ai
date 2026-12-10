"use strict";
/* FrontDesk AI demo v2 — vanilla JS. Pure core first (tested in Node), DOM after. Zero external URLs. */
const FD_STORE_KEY = "frontdesk-ai-v2";
const FD_V1_KEY = "frontdesk-ai-v1";
const DAY_MS = 86400000;

const OUTCOMES = {
  "booked": { label: "Booked", pill: "pill-booked" },
  "transferred": { label: "Transferred", pill: "pill-transferred" },
  "callback": { label: "Callback promised", pill: "pill-callback" },
  "no-consent": { label: "No consent", pill: "pill-no-consent" },
  "ended": { label: "Ended early", pill: "pill-ended" },
  "info": { label: "Information given", pill: "pill-info" }
};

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
  const open = timeToMin(business.open), close = timeToMin(business.close);
  const breakStart = business.breakStart ? timeToMin(business.breakStart) : null;
  const breakEnd = business.breakEnd ? timeToMin(business.breakEnd) : null;
  const horizon = business.horizon || 7;
  const closedDays = business.closedDays || [];
  const out = [];
  for(let day=0; day<horizon; day++){
    const d = new Date(now.getTime()+day*DAY_MS); const key = dateKey(d);
    const label = d.toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short"});
    const closed = closedDays.includes(d.getDay());
    const slots = [];
    if(!closed){
      for(let m=open; m<close; m+=30){
        if(m+duration>close) continue;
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
  if((business.closedDays||[]).includes(d.getDay())) return {ok:false, reason:"closed-day"};
  const start = timeToMin(slot.time), open = timeToMin(business.open), close = timeToMin(business.close);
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
  const summary = !consent && outcome!=="info"
    ? "Caller declined consent. No details were stored."+(handedOff==="yes"?" Transferred without notes.":"")
    : outcome==="info" ? (d.callerName||"Info caller")+" called for information. "+(d.faqTopic?("Asked about "+d.faqTopic+". "):"")+"No booking made."
    : (d.callerName||"Caller")+" called about "+(d.service||"an enquiry")+". "+(d.tried?("Already tried: "+d.tried+". "):"")+(appt?("Booked "+appt.time+" on "+appt.date+". "):"")+(outcome==="transferred"?"Warm-transferred to the owner after a briefing.":outcome==="callback"?"Callback promised.":"Call closed.");
  const log = { id:"log-"+Date.now(), at:new Date().toISOString(),
    callerName: consent||outcome==="info" ? (d.callerName||null) : null,
    phone: consent ? (d.phone||null) : null, anonymous: !(consent||outcome==="info"&&d.callerName),
    reason: consent||outcome==="info" ? (d.service||d.faqTopic||"Enquiry") : "Not recorded",
    tried: consent?d.tried||"":"", urgency: consent?d.urgency||"":"", summary, outcome, handedOff, consent,
    appointmentId: appt?appt.id:null, sample:false, durationSec: durationSec||0, staff: d.staffName||"", neededBy: d.neededBy||"",
    transcript: consent ? ((callLike&&callLike.transcript)||[]).slice() : [], afterHours: !!(callLike&&callLike.afterHours) };
  if(outcome==="info" && !d.callerName){ log.callerName = "Info caller"; log.anonymous = false; }
  return log;
}

/* ---------------- Templates & seeds ---------------- */
function isoAt(now, dayOffset, h, m){ const d=new Date(now.getTime()+dayOffset*DAY_MS); d.setHours(h,m,0,0); return d.toISOString(); }
function templateBusiness(kind){
  const base = { open:"09:00", close:"18:00", closedDays:[0], breakStart:"13:00", breakEnd:"14:00", horizon:7, tone:"Warm", language:"en" };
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
  return { version:2, business:b, logs, appointments, callbacks, callers,
    setup:{ settingsSaved:false, templateChosen:true, callSimulated:false, appointmentBooked:false, callbackHandled:false, greetingCustomised:false },
    theme:"light" };
}
function seedState(now){ return seedFromTemplate("clinic", now||new Date()); }
const TEMPLATES = { clinic:true, salon:true, "real-estate":true, coaching:true };

/* ---------------- Validation & migration ---------------- */
function isObj(x){ return x && typeof x==="object" && !Array.isArray(x); }
function isHHMM(t){ return typeof t==="string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t); }
function validateState(s){
  if(!isObj(s) || s.version!==2) return false;
  if(!isObj(s.business)) return false;
  const b = s.business;
  if(typeof b.name!=="string" || typeof b.open!=="string" || typeof b.close!=="string") return false;
  if(!isHHMM(b.open) || !isHHMM(b.close) || timeToMin(b.close) <= timeToMin(b.open)) return false;
  if(b.breakStart!=null && b.breakStart!=="" && !isHHMM(b.breakStart)) return false;
  if(b.breakEnd!=null && b.breakEnd!=="" && !isHHMM(b.breakEnd)) return false;
  if(!Array.isArray(b.services) || !b.services.every(x=>isObj(x)&&typeof x.name==="string"&&typeof x.duration==="number"&&Number.isFinite(x.duration)&&x.duration>0&&(!("staffIds" in x)||(Array.isArray(x.staffIds)&&x.staffIds.every(id=>typeof id==="string"))))) return false;
  if(!Array.isArray(b.staff) || !b.staff.every(x=>isObj(x)&&typeof x.id==="string"&&typeof x.name==="string")) return false;
  if(!Array.isArray(b.closedDays)) return false;
  if(!Array.isArray(s.logs) || !s.logs.every(l=>isObj(l)&&typeof l.id==="string"&&typeof l.at==="string"&&typeof l.outcome==="string"&&typeof l.consent==="boolean")) return false;
  if(!Array.isArray(s.appointments) || !s.appointments.every(a=>isObj(a)&&typeof a.id==="string"&&typeof a.date==="string"&&typeof a.time==="string"&&typeof a.status==="string")) return false;
  if(!Array.isArray(s.callbacks) || !s.callbacks.every(c=>isObj(c)&&typeof c.id==="string"&&typeof c.status==="string"&&typeof c.callerName==="string")) return false;
  if(!Array.isArray(s.callers) || !s.callers.every(c=>isObj(c)&&typeof c.name==="string"&&typeof c.phone==="string")) return false;
  if(typeof s.theme!=="string") return false;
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
    return validateState(state) ? state : null;
  }catch(e){ return null; }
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
if (typeof module!=="undefined" && module.exports){
  module.exports = { OUTCOMES, pad, dateKey, timeToMin, minToTime, esc, normalizePhone, validPhone, formatPhone, maskPhone,
    parseConsent, serviceDuration, generateSlots, attemptBook, rescheduleAppointment, nextFreeSlot, logsToCsv, analytics,
    buildDirectory, roiEstimate, seedState, seedFromTemplate, templateBusiness, TEMPLATES, validateState, migrateV1toV2, STRINGS, DAY_MS, isUrgentText, eligibleStaff, buildLogEntry, slotStatusFor };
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
    const raw2 = localStorage.getItem(FD_STORE_KEY);
    if(raw2){
      let parsed = null;
      try{ parsed = JSON.parse(raw2); }catch(e){ loadNotice = "reset"; return seedState(new Date()); }
      if(validateState(parsed)) return parsed;
      loadNotice = "reset"; return seedState(new Date());
    }
    const raw1 = localStorage.getItem(FD_V1_KEY);
    if(raw1){
      let migrated = null, parseFailed = false;
      try{ migrated = migrateV1toV2(JSON.parse(raw1)); }catch(e){ migrated = null; parseFailed = true; }
      if(migrated) return migrated;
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
  faq: { label:"Just asking", phone:"+91 98111 33344", answers:{ name:"Info caller" } }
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
  try{ const u = new SpeechSynthesisUtterance(text); u.lang = state.business.language==="hi" ? "hi-IN" : "en-IN"; u.rate = 1.02; speechSynthesis.cancel(); speechSynthesis.speak(u); }catch(e){}
}
function callerByPhone(phone){
  const d = normalizePhone(phone||""); if(!d) return null;
  return (state.callers||[]).find(c=>normalizePhone(c.phone)===d) || null;
}
function staffForService(service){
  return eligibleStaff(state.business, service);
}
function toneClosing(){ const st = S(); const m = st.closingTone||{}; return m[state.business.tone] || st.closing; }
function isOutsideHours(now){
  const m = now.getHours()*60+now.getMinutes();
  return m < timeToMin(state.business.open) || m >= timeToMin(state.business.close) || (state.business.closedDays||[]).includes(now.getDay());
}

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
      state.logs.forEach(l=>{ if(!l.anonymous && normalizePhone(l.phone||"")===key){ l.anonymous = true; l.callerName = null; l.phone = null; l.consent = false; l.transcript = []; l.reason = "Not recorded"; l.tried = ""; l.urgency = ""; l.neededBy = ""; l.summary = "Caller record erased at their request. No details retained."; } });
      state.appointments = state.appointments.filter(a=>normalizePhone(a.phone||"")!==key);
      state.callbacks = state.callbacks.filter(cb=>normalizePhone(cb.phone||"")!==key);
      state.callers = state.callers.filter(x=>normalizePhone(x.phone)!==key);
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
  $("outsideNote").hidden = !isOutsideHours(new Date());
  $("outsideNote").textContent = isOutsideHours(new Date()) ? "Right now: outside hours for "+b.name+"." : "";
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
function renderAll(){ renderStats(); renderCallbacks(); renderLogs(); renderAppointments(); renderDirectory(); renderAnalytics(); renderSetup(); renderBusiness(); }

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
  if(call) return;
  const persona = pendingPersona ? PERSONAS[pendingPersona] : null;
  const customPhone = $("customPhone").value.trim();
  const phone = persona ? persona.phone : (customPhone || "+91 90000 00000");
  $("callIdle").hidden = true; $("callOutcome").hidden = true; $("briefingCard").hidden = true; $("callLive").hidden = true;
  $("ringPanel").hidden = false;
  $("ringCaller").textContent = "Incoming call from "+maskPhone(phone)+(persona ? " ("+persona.label+")" : "");
  window._ringPhone = phone;
}
function declineCall(){ $("ringPanel").hidden = true; $("callIdle").hidden = false; toast("Demo call declined. No log was created."); }
function answerCall(){
  callGen++;
  const phone = window._ringPhone || "+91 90000 00000";
  const afterHours = $("afterHoursToggle").checked || isOutsideHours(new Date());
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
  if(afterHours){ agentSay(st.closedGreeting(b), "greeting (after-hours)"); }
  else agentSay(st.greeting(b, b.tone), "greeting");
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
  agentSay(S().transferLine, "briefing the team");
  if(!d.consent){
    $("briefingBody").innerHTML = "<dt>Caller</dt><dd>Anonymous caller — consent declined, no details</dd><dt>Phone</dt><dd>Not recorded</dd><dt>Needs</dt><dd>Speak to the team</dd>";
  } else {
  $("briefingBody").innerHTML = "<dt>Caller</dt><dd>"+esc(d.callerName||"Caller")+"</dd><dt>Phone</dt><dd>"+esc(d.phone||"")+"</dd><dt>Needs</dt><dd>"+esc(d.service||d.intent||"")+"</dd><dt>Already tried</dt><dd>"+esc(d.tried||"—")+"</dd><dt>Urgency</dt><dd>"+esc(d.urgency||"—")+"</dd><dt>Needed by</dt><dd>"+esc(d.neededBy||"—")+"</dd>"+(call.appointment?"<dt>Booked</dt><dd>"+esc(call.appointment.time+" on "+call.appointment.date)+"</dd>":"");
  }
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
  setChips([ {label:"Book an appointment", value:"__intent_book__"}, {label:"Ask a question (fees / hours / address)", value:"__intent_faq__"}, {label:"Speak to the team", value:"__intent_transfer__"}, {label:"It's urgent \u2014 connect me", value:"__intent_urgent__"} ]);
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
    else if(after==="book") startBooking();
    else if(after==="transfer"){ call.data.service = call.data.service || "Speak to the team"; showBriefingAndTransfer(); }
    else goIntent();
    return;
  }
  if(step==="intent" || value.startsWith("__intent_")){
    addMsg("caller", value.startsWith("__intent_") ? (value==="__intent_book__"?"Book an appointment":value==="__intent_faq__"?"Ask a question":value==="__intent_urgent__"?"It's urgent — connect me":"Speak to the team") : value);
    if(value==="__intent_urgent__" || isUrgentText(value)){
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
    const topic = value.startsWith("__faq__:") ? value.slice(8) : (/hour|open|close|timing/i.test(value)?"hours":/address|where|location/i.test(value)?"address":/document|bring|paper/i.test(value)?"documents":"fees");
    call.data.faqTopic = topic; addMsg("caller", topic);
    agentSay(faqAnswer(topic), "answer");
    call.step = "faq-more";
    setTimeout(()=>{ if(call) agentSay(st.faqMore, "anything else"); }, 600);
    setChips([{label:"Book an appointment", value:"__intent_book__"},{label:"Speak to the team", value:"__intent_transfer__"},{label:"That's all, thanks", value:"__faq_done__"}]);
    return;
  }
  if(step==="faq-more"){
    if(value==="__faq_done__"){ addMsg("caller","That's all, thanks."); agentSay(toneClosing(), "closing"); finishCall("info","no"); return; }
    if(value.startsWith("__faq__:")){ call.step = "faq"; submitAnswer(value); return; }
    if(value==="__intent_book__"){ addMsg("caller","Book an appointment"); if(call.preConsent){ goConsent("book"); } else startBooking(); return; }
    if(value==="__intent_transfer__"){ addMsg("caller","Speak to the team"); if(call.preConsent){ goConsent("transfer"); } else { call.data.service = call.data.service || "Speak to the team"; showBriefingAndTransfer(); } return; }
    addMsg("caller", value); return;
  }
  if(step==="name"){
    call.data.callerName = value; addMsg("caller", value); call.step = "phone";
    agentSay(st.phoneFromLine(maskPhone(call.data.phone))+" "+st.askPhone(value.split(" ")[0]), "phone");
    const p = call.persona?PERSONAS[call.persona]:null;
    setChips([{label:"Use "+maskPhone(call.data.phone), value:call.data.phone}].concat(p&&p.answers.phone&&p.answers.phone!==call.data.phone?[{label:p.answers.phone, value:p.answers.phone}]:[]));
    return;
  }
  if(step==="phone"){
    if(!validPhone(value)){ err.hidden = false; err.textContent = "That phone number doesn't look right. Enter a 10-digit Indian mobile, for example +91 98200 12345."; return; }
    call.data.phone = formatPhone(value); addMsg("caller", value); if(call.flow==="urgent"){ showBriefingAndTransfer(); } else goService(); return;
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
  if(step==="neededby"){ call.data.neededBy = value; addMsg("caller", value); showSlotPicker(); call.step = "slot"; return; }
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
    else if(step==="transfer"){ ownerAnswers(); stopAutoplay(); return; }
    else { stopAutoplay(); return; }
    autoplayStep();
  }, 1400);
}
function startAutoplay(){
  if(call) return;
  pendingPersona = "new";
  document.querySelectorAll(".persona-btn").forEach(b=>{ const on = b.dataset.persona==="new"; b.classList.toggle("is-selected", on); b.setAttribute("aria-pressed", String(on)); });
  showRing(); answerCall();
  autoplay = { gen: callGen, timer: null };
  $("stopAutoplay").hidden = false; $("watchCall").hidden = true;
  autoplayStep();
}
function ownerAnswers(){
  if(!call) return;
  agentSay(toneClosing(), "transferred");
  finishCall("transferred", "yes");
}
function ownerNoAnswer(){
  if(!call) return;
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
  Object.assign(state.business, { name, type:typeVal, open, close, closedDays,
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
saveState();
renderAll(); renderROI();
$("simLanguage").value = state.business.language || "en";
}
