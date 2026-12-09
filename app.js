"use strict";
/* FrontDesk AI demo — vanilla JS. Pure core first (also tested in Node), DOM after. */
const FD_STORE_KEY = "frontdesk-ai-v1";
const DAY_MS = 86400000;

function pad(n){return String(n).padStart(2,"0");}
function dateKey(d){return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());}
function timeToMin(t){const[a,b]=t.split(":").map(Number);return a*60+b;}
function minToTime(m){return pad(Math.floor(m/60))+":"+pad(m%60);}
function validPhone(v){
  if(!v) return false;
  const d = String(v).replace(/[^\d]/g,"");
  return d.length>=10 && d.length<=13;
}
function maskPhone(v){
  if(!v) return "—";
  const s=String(v); if(s.length<=4) return "••••";
  return s.slice(0,4)+" •••• "+s.slice(-3);
}
function generateSlots(business, appointments, now){
  const out=[]; const open=timeToMin(business.open), close=timeToMin(business.close);
  for(let day=0; day<3; day++){
    const d=new Date(now.getTime()+day*DAY_MS); const key=dateKey(d); const slots=[];
    for(let m=open; m+30<=close; m+=30){
      const t=minToTime(m);
      const taken=(appointments||[]).some(a=>a.date===key&&a.time===t&&a.status==="booked");
      const past = day===0 && (m <= now.getHours()*60+now.getMinutes());
      if(!taken && !past) slots.push(t);
    }
    out.push({date:key, label:d.toLocaleDateString(undefined,{weekday:"short",day:"numeric",month:"short"}), slots});
  }
  return out;
}
function attemptBook(state, slot, details){
  const taken=state.appointments.some(a=>a.date===slot.date&&a.time===slot.time&&a.status==="booked");
  if(taken) return {ok:false, reason:"taken"};
  const appt={id:"appt-"+Date.now()+"-"+Math.floor(Math.random()*1e4), date:slot.date, time:slot.time,
    callerName:details.callerName||"Caller", phone:details.phone||"", service:details.service||"", status:"booked"};
  state.appointments.push(appt);
  return {ok:true, appointment:appt};
}
function nextFreeSlot(business, appointments, now, after){
  const days=generateSlots(business, appointments, now);
  for(const d of days) for(const t of d.slots){
    if(!after || d.date>after.date || (d.date===after.date && t>after.time)) return {date:d.date,time:t,label:d.label};
  }
  return null;
}
function logsToCsv(logs){
  const esc=v=>'"'+String(v==null?"":v).replace(/"/g,'""')+'"';
  const head=["id","at","callerName","phone","reason","urgency","summary","outcome","handedOff","consent"];
  return [head.join(",")].concat(logs.map(l=>head.map(h=>esc(l[h])).join(","))).join("\n");
}
function seedState(now){
  const today=dateKey(now), tomorrow=dateKey(new Date(now.getTime()+DAY_MS)), plus2=dateKey(new Date(now.getTime()+2*DAY_MS));
  const at=(d,h,m)=>{const x=new Date(d); x.setHours(h,m,0,0); return x.toISOString();};
  return {
    business:{name:"Sunrise Care Clinic", type:"clinic", open:"09:00", close:"18:00",
      services:["General consultation","Follow-up visit","Health checkup","Vaccination"],
      transfer:"+91 98111 00000"},
    logs:[
      {id:"seed-1", at:at(now,9,15), callerName:"Ananya Iyer", phone:"+91 98111 22233", anonymous:false,
       reason:"Follow-up visit", tried:"Took the prescribed course for a week", urgency:"Routine",
       summary:"Ananya Iyer called about a follow-up visit. She has finished her prescribed course. Booked a slot.",
       outcome:"booked", handedOff:"no", consent:true, appointmentId:"seed-appt-1", sample:true},
      {id:"seed-2", at:at(now,10,40), callerName:"Ravi Menon", phone:"+91 98450 67890", anonymous:false,
       reason:"Health checkup", tried:"Nothing yet", urgency:"Routine",
       summary:"Ravi Menon called to ask about a health checkup. Callback promised with package details.",
       outcome:"callback", handedOff:"no", consent:true, appointmentId:null, sample:true},
      {id:"seed-3", at:at(now,11,5), callerName:null, phone:null, anonymous:true,
       reason:"Not recorded", tried:"", urgency:"",
       summary:"Caller declined consent. No details were stored. Transferred without notes.",
       outcome:"no-consent", handedOff:"yes", consent:false, appointmentId:null, sample:true}
    ],
    appointments:[
      {id:"seed-appt-1", date:tomorrow, time:"10:00", callerName:"Ananya Iyer", phone:"+91 98111 22233", service:"Follow-up visit", status:"booked", sample:true},
      {id:"seed-appt-2", date:plus2, time:"11:30", callerName:"Kiran Shah", phone:"+91 90080 11223", service:"General consultation", status:"booked", sample:true}
    ],
    theme:"light"
  };
}
if (typeof module!=="undefined" && module.exports){
  module.exports={generateSlots,attemptBook,nextFreeSlot,validPhone,maskPhone,logsToCsv,seedState,dateKey};
}

/* ---------------- DOM app ---------------- */
if (typeof document!=="undefined"){
const $=id=>document.getElementById(id);
let storageOK=true, memFallback=null;
function loadState(){
  try{
    const raw=localStorage.getItem(FD_STORE_KEY);
    if(raw) return JSON.parse(raw);
  }catch(e){ storageOK=false; }
  if(memFallback) return memFallback;
  return seedState(new Date());
}
function saveState(){
  if(!storageOK){ memFallback=state; return; }
  try{ localStorage.setItem(FD_STORE_KEY, JSON.stringify(state)); }
  catch(e){ storageOK=false; memFallback=state; showStorageBanner(); }
}
function showStorageBanner(){ const b=$("storageBanner"); if(b) b.hidden=false; }

let state=loadState();
try{ localStorage.setItem(FD_STORE_KEY+"-probe","1"); localStorage.removeItem(FD_STORE_KEY+"-probe"); }
catch(e){ storageOK=false; showStorageBanner(); }

let call=null;       // active call object
let confirmAction=null;

const PERSONAS={
  new:{label:"New enquiry", answers:{name:"Priya Nair", phone:"+91 98200 12345", service:null, tried:"Nothing yet", urgency:"Routine"}},
  urgent:{label:"Urgent issue", answers:{name:"Rahul Verma", phone:"+91 99300 44556", service:null, tried:"Tried calling the usual number twice", urgency:"Urgent — today if possible"}},
  returning:{label:"Returning caller", incomingPhone:"+91 98111 22233", answers:{tried:"Finished the prescribed course", urgency:"Routine"}}
};
let pendingPersona=null;

function toast(msg){
  const t=$("toast"); t.textContent=msg; t.hidden=false;
  clearTimeout(t._h); t._h=setTimeout(()=>{t.hidden=true;},3200);
}
function speak(text){
  if(!$("voiceToggle").checked) return;
  try{ const u=new SpeechSynthesisUtterance(text); u.rate=1.02; speechSynthesis.cancel(); speechSynthesis.speak(u);}catch(e){}
}
function findCallerByPhone(phone){
  if(!phone) return null;
  const d=phone.replace(/[^\d]/g,"");
  return state.logs.find(l=>!l.anonymous && l.phone && l.phone.replace(/[^\d]/g,"")===d && l.consent) || null;
}

/* ----- rendering: stats, logs, appointments, business ----- */
function renderStats(){
  const today=dateKey(new Date());
  const todays=state.logs.filter(l=>dateKey(new Date(l.at))===today);
  $("statCalls").textContent=todays.length;
  $("statBooked").textContent=state.appointments.filter(a=>a.status==="booked").length;
  $("statTransfers").textContent=state.logs.filter(l=>l.handedOff==="yes").length;
  $("statCallbacks").textContent=state.logs.filter(l=>l.outcome==="callback").length;
}
function outcomePill(o){
  const map={booked:"Booked",transferred:"Transferred",callback:"Callback promised","no-consent":"No consent",ended:"Ended early"};
  return '<span class="pill pill-'+o+'">'+(map[o]||o)+"</span>";
}
function renderLogs(){
  const q=$("logSearch").value.trim().toLowerCase(), f=$("logFilter").value;
  const rows=state.logs.slice().sort((a,b)=>new Date(b.at)-new Date(a.at)).filter(l=>{
    if(f!=="all"&&l.outcome!==f) return false;
    if(!q) return true;
    return [l.callerName,l.phone,l.reason,l.summary].join(" ").toLowerCase().includes(q);
  });
  $("logEmpty").hidden=state.logs.length!==0;
  $("logNoMatch").hidden=!(state.logs.length>0&&rows.length===0);
  $("logTableWrap").hidden=rows.length===0;
  $("exportCsv").disabled=state.logs.length===0; $("exportJson").disabled=state.logs.length===0;
  $("logBody").innerHTML=rows.map(l=>{
    const when=new Date(l.at).toLocaleString(undefined,{day:"numeric",month:"short",hour:"numeric",minute:"2-digit"});
    const caller=l.anonymous?"Anonymous caller":(l.callerName||"Caller");
    const detail=l.anonymous
      ? "<dl><dt>Summary</dt><dd>"+esc(l.summary)+"</dd><dt>Consent</dt><dd>Declined — no personal details stored</dd></dl>"
      : "<dl><dt>Phone</dt><dd>"+esc(l.phone||"")+"</dd><dt>Service</dt><dd>"+esc(l.reason||"")+"</dd><dt>Already tried</dt><dd>"+esc(l.tried||"—")+"</dd><dt>Urgency</dt><dd>"+esc(l.urgency||"—")+"</dd><dt>Summary</dt><dd>"+esc(l.summary)+"</dd><dt>Handed off</dt><dd>"+esc(l.handedOff)+"</dd>"+(l.sample?"<dt>Data</dt><dd>Sample seed data</dd>":"")+"</dl>";
    return "<tr><td>"+when+"</td><td>"+esc(caller)+"</td><td>"+esc(l.reason||"")+"</td><td>"+outcomePill(l.outcome)+"</td><td>"+(l.consent?"Yes":"No")+'</td><td><button type="button" class="btn btn-quiet log-toggle" data-id="'+l.id+'" aria-expanded="false">Details</button></td></tr>'
      +'<tr class="log-detail" id="detail-'+l.id+'" hidden><td colspan="6">'+detail+"</td></tr>";
  }).join("");
  document.querySelectorAll(".log-toggle").forEach(b=>b.addEventListener("click",()=>{
    const row=$("detail-"+b.dataset.id); const open=row.hidden; row.hidden=!open; b.setAttribute("aria-expanded",String(open)); b.textContent=open?"Hide":"Details";
  }));
}
function renderAppointments(){
  const booked=state.appointments.slice().sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
  $("apptEmpty").hidden=booked.length!==0;
  const groups={}; booked.forEach(a=>{(groups[a.date]=groups[a.date]||[]).push(a);});
  $("apptGroups").innerHTML=Object.keys(groups).sort().map(d=>{
    const label=new Date(d+"T09:00:00").toLocaleDateString(undefined,{weekday:"long",day:"numeric",month:"long"});
    return '<div class="appt-day"><h3>'+label+"</h3>"+groups[d].map(a=>
      '<div class="appt-item"><div class="appt-main"><strong>'+esc(a.time)+" — "+esc(a.service||"Appointment")+"</strong>"
      +esc(a.callerName)+" · "+esc(maskPhone(a.phone))+(a.sample?" · Sample":"")+'</div><div class="appt-actions">'
      +'<span class="pill pill-'+a.status+'">'+(a.status==="booked"?"Booked":"Cancelled")+"</span>"
      +(a.status==="booked"?'<button type="button" class="btn btn-danger-quiet appt-cancel" data-id="'+a.id+'">Cancel appointment</button>':"")
      +"</div></div>").join("")+"</div>";
  }).join("");
  document.querySelectorAll(".appt-cancel").forEach(b=>b.addEventListener("click",()=>{
    askConfirm("Cancel this appointment?","The slot becomes available for other callers straight away.",()=>{
      const a=state.appointments.find(x=>x.id===b.dataset.id); if(a){a.status="cancelled"; saveState(); renderAll(); toast("Appointment cancelled. The slot is free again.");}
    });
  }));
}
function renderBusiness(){
  const b=state.business;
  $("bizName").value=b.name; $("bizType").value=b.type; $("bizOpen").value=b.open; $("bizClose").value=b.close;
  $("bizServices").value=b.services.join("\n"); $("bizTransfer").value=b.transfer||"";
  $("transferMasked").textContent=maskPhone(b.transfer);
  $("brandSub").textContent=b.name+" — AI receptionist demo";
}
function renderAll(){ renderStats(); renderLogs(); renderAppointments(); renderBusiness(); }
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}

/* ----- confirm modal ----- */
function askConfirm(title,text,fn){
  $("confirmTitle").textContent=title; $("confirmText").textContent=text; confirmAction=fn;
  $("confirmModal").hidden=false; $("confirmOk").focus();
}
function closeConfirm(){ $("confirmModal").hidden=true; confirmAction=null; }
$("confirmCancel").addEventListener("click",closeConfirm);
$("confirmOk").addEventListener("click",()=>{ const f=confirmAction; closeConfirm(); if(f) f(); });
document.addEventListener("keydown",e=>{
  if(e.key==="Escape"){ if(!$("confirmModal").hidden) closeConfirm(); if(!$("briefingCard").hidden) $("briefingCard").hidden=true; }
});

/* ----- simulator ----- */
const STEPS=["consent","name","phone","service","tried","urgency","slot","resolution"];
function addMsg(who,text){
  const li=document.createElement("li");
  li.className="msg "+(who==="agent"?"msg-agent":who==="caller"?"msg-caller":"msg-system");
  li.innerHTML='<span class="msg-who">'+(who==="agent"?"Agent":who==="caller"?"Caller":"Call record")+"</span>"+esc(text);
  $("transcript").appendChild(li); $("transcript").scrollTop=$("transcript").scrollHeight;
  if(who==="agent") speak(text);
}
function setChips(items){
  const c=$("chips"); c.innerHTML="";
  items.forEach(it=>{
    const b=document.createElement("button"); b.type="button"; b.className="btn btn-chip"; b.textContent=it.label;
    b.addEventListener("click",()=>it.onPick?it.onPick():submitAnswer(it.value));
    c.appendChild(b);
  });
}
function agentSay(text,stepLabel){
  $("typingRow").hidden=false; $("typingText").textContent="Agent is replying…";
  $("callStepText").textContent=stepLabel||"";
  setTimeout(()=>{ $("typingRow").hidden=true; addMsg("agent",text); }, 350);
}
function startCall(){
  const persona=pendingPersona?PERSONAS[pendingPersona]:null;
  call={stepIdx:0, data:{callerName:"",phone:"",service:"",tried:"",urgency:"",consent:false},
        persona:pendingPersona, appointment:null, known:null, startedAt:new Date().toISOString()};
  if(persona&&persona.incomingPhone){ call.data.phone=persona.incomingPhone; call.known=findCallerByPhone(persona.incomingPhone); }
  $("callIdle").hidden=true; $("callLive").hidden=false; $("callOutcome").hidden=true; $("briefingCard").hidden=true;
  $("transcript").innerHTML=""; $("answerInput").value=""; hideSlotPicker();
  const b=state.business;
  if(call.known){
    call.data.callerName=call.known.callerName||"";
    agentSay("Hello, "+b.name+". Welcome back, "+(call.data.callerName.split(" ")[0])+". Is this about your "+(call.known.reason||"last visit")+", or something new?","Step: returning caller recognised");
    call.stepIdx=STEPS.indexOf("service");
    setChips([{label:call.known.reason||"Same as last time",value:call.known.reason||"Follow-up visit"}].concat(b.services.map(s=>({label:s,value:s}))));
  }else{
    agentSay("Hello, "+b.name+". I'm the AI front desk — I can take a few details and get you booked in or connected to the team. Is it OK if I save your details for this call?","Step 1 of 7: consent");
    setChips([{label:"Yes, that's fine",value:"yes"},{label:"No, don't save anything",value:"no"}]);
  }
  $("answerInput").focus();
}
function hideSlotPicker(){ $("slotPicker").hidden=true; $("answerForm").style.display=""; }
function showSlotPicker(){
  $("slotPicker").hidden=false; $("answerForm").style.display="none"; setChips([]);
  renderSlots();
  $("callStepText").textContent="Step 6 of 7: choose a slot";
}
function renderSlots(){
  const days=generateSlots(state.business, state.appointments, new Date());
  $("slotGroups").innerHTML=days.map(d=>
    '<div class="slot-day"><p class="slot-day-name">'+esc(d.label)+'</p><div class="slot-row">'
    +(d.slots.length? d.slots.map(t=>'<button type="button" class="btn btn-slot" data-date="'+d.date+'" data-time="'+t+'">'+t+"</button>").join("")
                     : '<span class="slot-none">No slots left this day — pick another day.</span>')
    +"</div></div>").join("") || '<p class="slot-none">No slots in the next 3 days. Widen the opening hours in Business settings.</p>';
  document.querySelectorAll(".btn-slot").forEach(b=>b.addEventListener("click",()=>pickSlot({date:b.dataset.date,time:b.dataset.time})));
}
function pickSlot(slot){
  const res=attemptBook(state, slot, {callerName:call.data.callerName, phone:call.data.phone, service:call.data.service});
  if(!res.ok){
    const nx=nextFreeSlot(state.business, state.appointments, new Date(), slot);
    const err=$("slotError"); err.hidden=false;
    err.textContent="That slot has just been taken. "+(nx? "The next free slot is "+nx.time+" on "+nx.label+"." : "No other slot is free in the next 3 days.");
    renderSlots();
    if(nx) setChips([{label:"Book "+nx.time+" on "+nx.label, onPick:()=>{ $("slotError").hidden=true; pickSlot(nx); }}]);
    return;
  }
  $("slotError").hidden=true;
  call.appointment=res.appointment; saveState(); renderAppointments(); renderStats();
  addMsg("caller","I'll take "+slot.time+" on "+slot.date+".");
  agentSay("Booked — "+call.data.service+" at "+slot.time+" on "+slot.date+". Would you like me to transfer you to the team now, or is the booking enough and we'll call you back to confirm?","Step 7 of 7: transfer or callback");
  hideSlotPicker(); call.stepIdx=STEPS.indexOf("resolution");
  setChips([{label:"Transfer me now",value:"transfer"},{label:"Booking is enough — call back to confirm",value:"callback"}]);
}
function finishCall(outcome, handedOff){
  const d=call.data;
  const summary = d.consent
    ? (d.callerName||"Caller")+" called about "+(d.service||"an enquiry")+". "+(d.tried?("Already tried: "+d.tried+". "):"")+(call.appointment?("Booked "+call.appointment.time+" on "+call.appointment.date+". "):"")+(outcome==="transferred"?"Warm-transferred to the owner after a briefing.":outcome==="callback"?"Callback promised.":"Call closed.")
    : "Caller declined consent. No details were stored. Transferred without notes.";
  const log={id:"log-"+Date.now(), at:new Date().toISOString(),
    callerName:d.consent?(d.callerName||null):null, phone:d.consent?(d.phone||null):null, anonymous:!d.consent,
    reason:d.consent?(d.service||"Enquiry"):"Not recorded", tried:d.consent?d.tried:"", urgency:d.consent?d.urgency:"",
    summary, outcome, handedOff, consent:d.consent, appointmentId:call.appointment?call.appointment.id:null, sample:false};
  state.logs.push(log); saveState();
  if(outcome==="transferred" && d.consent){
    $("briefingBody").innerHTML="<dt>Caller</dt><dd>"+esc(d.callerName||"Caller")+"</dd><dt>Phone</dt><dd>"+esc(d.phone||"")+"</dd><dt>Needs</dt><dd>"+esc(d.service||"")+"</dd><dt>Already tried</dt><dd>"+esc(d.tried||"—")+"</dd><dt>Urgency</dt><dd>"+esc(d.urgency||"—")+"</dd>"+(call.appointment?"<dt>Booked</dt><dd>"+esc(call.appointment.time+" on "+call.appointment.date)+"</dd>":"");
    $("briefingCard").hidden=false; $("briefingCard").scrollIntoView({behavior:"smooth",block:"nearest"});
  }
  const out=$("callOutcome"); out.hidden=false;
  out.innerHTML="<h2>Call closed</h2><p>"+esc(summary)+"</p><p>Outcome recorded in Call logs: <strong>"+esc(outcome)+"</strong>"+(handedOff==="yes"?" · handed off to the owner":"")+".</p>";
  $("callLive").hidden=true; $("callIdle").hidden=false; call=null; pendingPersona=null;
  document.querySelectorAll(".persona-btn").forEach(b=>b.classList.remove("btn-primary"));
  renderAll(); toast("Call logged.");
}
function submitAnswer(raw){
  if(!call) return;
  const value=String(raw||"").trim();
  const err=$("answerError");
  const step=STEPS[call.stepIdx];
  if(step!=="slot" && !value){ err.hidden=false; err.textContent="Type an answer, or pick a quick reply above."; return; }
  err.hidden=true;
  if(step==="consent"){
    addMsg("caller",value);
    if(/^(no|n|don)/i.test(value)){ call.data.consent=false; finishCall("no-consent","yes"); return; }
    call.data.consent=true; call.stepIdx=STEPS.indexOf("name");
    agentSay("Thank you. What's your name?","Step 2 of 7: name");
    setChips(personaChips("name")); return;
  }
  if(step==="name"){
    call.data.callerName=value; addMsg("caller",value); call.stepIdx=STEPS.indexOf("phone");
    agentSay("And the best phone number for you, "+value.split(" ")[0]+"?","Step 3 of 7: phone");
    setChips(personaChips("phone")); return;
  }
  if(step==="phone"){
    if(!validPhone(value)){ err.hidden=false; err.textContent="That phone number looks too short. Enter at least 10 digits, for example +91 98200 12345."; return; }
    call.data.phone=value; addMsg("caller",value);
    const known=findCallerByPhone(value);
    if(known && !call.known){ call.known=known; if(!call.data.callerName) call.data.callerName=known.callerName||""; addMsg("system","Number recognised — welcome back, "+(call.data.callerName||"caller")+". Details from the earlier call were found with consent on file."); }
    call.stepIdx=STEPS.indexOf("service");
    agentSay("What can we help with today?","Step 4 of 7: reason");
    setChips(state.business.services.map(s=>({label:s,value:s}))); return;
  }
  if(step==="service"){
    call.data.service=value; addMsg("caller",value); call.stepIdx=STEPS.indexOf("tried");
    agentSay("Have you already tried anything for this, or spoken to us about it before?","Step 5 of 7: background");
    setChips([{label:"Nothing yet",value:"Nothing yet"},{label:"Spoke to the team before",value:"Spoke to the team before"}].concat(personaChips("tried"))); return;
  }
  if(step==="tried"){
    call.data.tried=value; addMsg("caller",value); call.stepIdx=STEPS.indexOf("urgency");
    agentSay("How urgent is it?","Step 5 of 7: urgency");
    setChips([{label:"Routine",value:"Routine"},{label:"This week",value:"This week"},{label:"Urgent — today if possible",value:"Urgent — today if possible"}]); return;
  }
  if(step==="urgency"){
    call.data.urgency=value; addMsg("caller",value); call.stepIdx=STEPS.indexOf("slot");
    agentSay("Let me offer you the next free slots.","Step 6 of 7: choose a slot");
    showSlotPicker(); return;
  }
  if(step==="resolution"){
    addMsg("caller",value);
    if(/transfer/i.test(value)) finishCall("transferred","yes");
    else if(call.appointment) finishCall("booked","no");
    else finishCall("callback","no");
    return;
  }
}
function personaChips(field){
  if(!call||!call.persona) return [];
  const p=PERSONAS[call.persona]; if(!p||!p.answers||!p.answers[field]) return [];
  return [{label:p.answers[field], value:p.answers[field]}];
}

/* ----- wiring ----- */
$("startCall").addEventListener("click",startCall);
$("endCall").addEventListener("click",()=>{
  if(!call) return;
  if(call.appointment) finishCall("booked","no");
  else if(call.data.consent) finishCall("ended","no");
  else finishCall("no-consent","yes");
});
$("answerForm").addEventListener("submit",e=>{ e.preventDefault(); submitAnswer($("answerInput").value); $("answerInput").value=""; $("sendAnswer").disabled=true; });
$("answerInput").addEventListener("input",e=>{ $("sendAnswer").disabled=!e.target.value.trim(); });
document.querySelectorAll(".persona-btn").forEach(b=>b.addEventListener("click",()=>{
  pendingPersona=b.dataset.persona;
  document.querySelectorAll(".persona-btn").forEach(x=>x.classList.remove("btn-primary"));
  b.classList.add("btn-primary");
  toast("Caller preset loaded: "+PERSONAS[pendingPersona].label+". Start the call when ready.");
  if(!call) startCall();
}));
$("closeBriefing").addEventListener("click",()=>{ $("briefingCard").hidden=true; });
$("voiceToggle").disabled = !("speechSynthesis" in window);
if(!("speechSynthesis" in window)) $("voiceHelp").hidden=false;

$("bizForm").addEventListener("submit",e=>{
  e.preventDefault();
  const name=$("bizName").value.trim();
  $("bizNameError").hidden=!!name; if(!name){ $("bizName").focus(); return; }
  const open=$("bizOpen").value, close=$("bizClose").value;
  const bad=!open||!close||timeToMin(close)<=timeToMin(open);
  $("bizHoursError").hidden=!bad; if(bad) return;
  const services=$("bizServices").value.split("\n").map(s=>s.trim()).filter(Boolean);
  state.business={name, type:$("bizType").value, open, close, services:services.length?services:["General enquiry"], transfer:$("bizTransfer").value.trim()};
  saveState(); renderAll(); $("bizSaved").hidden=false; setTimeout(()=>{$("bizSaved").hidden=true;},3000);
  toast("Business settings saved.");
});
$("bizType").addEventListener("change",e=>{
  const presets={clinic:["General consultation","Follow-up visit","Health checkup","Vaccination"],
    salon:["Haircut","Colouring","Manicure and pedicure","Bridal package"],
    "real-estate":["Site visit","Price enquiry","Document verification","Home loan help"],
    coaching:["Free demo class","Course enquiry","Fee and batches","Personal mentoring"], custom:null};
  const p=presets[e.target.value]; if(p) $("bizServices").value=p.join("\n");
});
$("logSearch").addEventListener("input",renderLogs);
$("logFilter").addEventListener("change",renderLogs);
$("clearLogs").addEventListener("click",()=>askConfirm("Clear all call logs?","Appointments stay as they are. This cannot be undone.",()=>{
  state.logs=[]; saveState(); renderAll(); toast("Call logs cleared.");
}));
function download(name,content,type){
  const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([content],{type})); a.download=name; a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
$("exportCsv").addEventListener("click",()=>{ download("frontdesk-call-logs.csv",logsToCsv(state.logs),"text/csv"); toast("CSV exported."); });
$("exportJson").addEventListener("click",()=>{ download("frontdesk-call-logs.json",JSON.stringify(state.logs,null,2),"application/json"); toast("JSON exported."); });
$("resetDemo").addEventListener("click",()=>askConfirm("Reset the demo?","Sample data is restored and your test calls, settings and bookings are removed.",()=>{
  state=seedState(new Date()); saveState(); call=null; $("callLive").hidden=true; $("callIdle").hidden=false; renderAll(); toast("Demo reset to sample data.");
}));
$("themeToggle").addEventListener("click",()=>{
  const next=document.documentElement.dataset.theme==="dark"?"light":"dark";
  document.documentElement.dataset.theme=next; state.theme=next; saveState();
});
document.querySelectorAll(".js-goto-sim").forEach(b=>b.addEventListener("click",()=>{ $("simulator").scrollIntoView({behavior:"smooth"}); $("startCall").focus(); }));

document.documentElement.dataset.theme=state.theme||"light";
renderAll();
}
