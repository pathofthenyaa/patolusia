"use strict";
(function(root){
const DAY=1440,ET_MIN=175000/60,KEY="patolusia.ffxivTools.alarms.v1";
const pad=n=>String(n).padStart(2,"0");
function clock(n){n=((Math.floor(n)%DAY)+DAY)%DAY;return pad(Math.floor(n/60))+":"+pad(n%60);}
function minute(value){if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value))throw Error("Wybierz prawidłową godzinę.");const [h,m]=value.split(":").map(Number);return h*60+m;}
function etAt(ms){return clock(ms/ET_MIN);}
function ltAt(ms){const d=new Date(ms);return pad(d.getHours())+":"+pad(d.getMinutes());}
function nextET(value,now=Date.now()){const m=minute(value),current=Math.floor(now/ET_MIN);let target=Math.floor(current/DAY)*DAY+m;if(target<=current)target+=DAY;return Math.ceil(target*ET_MIN);}
function nextLT(value,now=Date.now()){const m=minute(value),d=new Date(now);d.setHours(Math.floor(m/60),m%60,0,0);if(d.getTime()<=now)d.setDate(d.getDate()+1);return d.getTime();}
function nextDue(mode,value,now){return mode==="et"?nextET(value,now):nextLT(value,now);}
function dueAlarms(rows,now){return rows.filter(a=>a.enabled&&a.due<=now).sort((a,b)=>a.due-b.due);}
function valid(a){return a&&typeof a.id==="string"&&["et","lt"].includes(a.mode)&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(a.time)&&Number.isFinite(a.due)&&a.due>0&&typeof a.text==="string"&&typeof a.enabled==="boolean"&&typeof a.sound==="boolean";}
function mount(){
 const $=id=>document.getElementById(id),dialog=$("alarmDialog"),ring=$("alarmRing"),list=$("alarmList"),status=$("alarmStatus");let rows=[],pending=[],audio=null,playing=[],timer=null,storageOK=true;
 function read(){try{const raw=JSON.parse(localStorage.getItem(KEY)||'{"rows":[],"pending":[]}');if(!Array.isArray(raw.rows)||!Array.isArray(raw.pending))throw Error();rows=raw.rows.filter(valid);pending=raw.pending.filter(valid);return true;}catch(e){storageOK=false;status.textContent="Nie można odczytać alarmów.";return false;}}
 function save(){try{localStorage.setItem(KEY,JSON.stringify({rows,pending}));storageOK=true;status.textContent="";return true;}catch(e){storageOK=false;status.textContent="Nie udało się zapisać alarmów na urządzeniu.";return false;}}
 function node(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
 function button(text,fn){const b=node("button",text,"btn");b.type="button";b.onclick=fn;return b;}
 function check(label,value,fn){const l=node("label",undefined,"alarm-check"),i=node("input");i.type="checkbox";i.checked=value;i.onchange=()=>fn(i.checked);l.append(i,document.createTextNode(label));return l;}
 function field(label,control){const l=node("label",label,"alarm-field");l.append(control);return l;}
 function unlock(){try{const A=root.AudioContext||root.webkitAudioContext;if(!A){status.textContent="Dźwięk nie jest obsługiwany.";return;}if(!audio)audio=new A();audio.resume().catch(()=>{status.textContent="Przeglądarka zablokowała dźwięk.";});}catch(e){status.textContent="Dźwięk jest niedostępny.";}}
 function stopSound(){clearInterval(timer);timer=null;for(const o of playing)try{o.stop();}catch(e){}playing=[];}
 function beep(){if(!audio||audio.state!=="running")return;for(let i=0;i<3;i++){const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+i*.24;o.frequency.value=880;o.connect(g);g.connect(audio.destination);g.gain.setValueAtTime(.12,t);g.gain.exponentialRampToValueAtTime(.001,t+.18);o.start(t);o.stop(t+.2);playing.push(o);o.onended=()=>{playing=playing.filter(x=>x!==o);o.disconnect();g.disconnect();};}}
 function badge(){const n=rows.filter(a=>a.enabled).length;$("alarmCount").hidden=!n;$("alarmCount").textContent=String(n);$("alarmBtn").setAttribute("aria-label","Alarmy"+(n?" ("+n+" aktywnych)":""));}
 function render(){list.replaceChildren();if(!rows.length)list.append(node("p","Nie masz jeszcze alarmów.","muted"));for(const a of rows){const box=node("section",undefined,"alarm-entry"),top=node("div",undefined,"alarm-entry-top"),name=node("input");name.type="text";name.maxLength=80;name.placeholder="Krótki tekst";name.value=a.text;name.onchange=()=>{a.text=name.value.trim();save();};top.append(check("Włączony",a.enabled,on=>{if(on){a.due=nextDue(a.mode,a.time);if(a.sound)unlock();}a.enabled=on;save();render();tick();}),button("Usuń",()=>{rows=rows.filter(x=>x.id!==a.id);save();render();}));const fields=node("div",undefined,"alarm-times"),et=node("input"),lt=node("input");et.type=lt.type="time";et.required=lt.required=true;
 function paint(){et.value=a.mode==="et"?a.time:etAt(a.due);lt.value=a.mode==="lt"?a.time:ltAt(a.due);when.textContent=(a.enabled?"Termin: ":"Następny termin po włączeniu: ")+new Date(a.enabled?a.due:nextDue(a.mode,a.time)).toLocaleString("pl-PL");}
 function change(mode,value){try{a.due=nextDue(mode,value);a.mode=mode;a.time=value;save();paint();}catch(e){status.textContent=e.message;paint();}}
 et.onchange=()=>change("et",et.value);lt.onchange=()=>change("lt",lt.value);fields.append(field("Eorzea (ET)",et),field("Rzeczywisty (LT)",lt));const when=node("small",undefined,"muted");box.append(top,field("Opis",name),fields,when,check("Dźwięk",a.sound,on=>{a.sound=on;if(on)unlock();save();}));list.append(box);paint();}badge();}
 function showPending(){if(ring.open||!pending.length)return;const a=pending[0];$("alarmMessage").textContent=a.text||"Alarm";$("alarmWhen").textContent="ET "+etAt(a.due)+" · "+new Date(a.due).toLocaleString("pl-PL");ring.showModal();if(a.sound){beep();timer=setInterval(beep,2200);}}
 function tick(){const now=Date.now();$("alarmClocks").textContent="ET "+etAt(now)+"  ·  LT "+ltAt(now);const due=dueAlarms(rows,now);if(due.length){for(const a of due){a.enabled=false;pending.push({...a});}save();if(dialog.open)render();else badge();}showPending();}
 read();badge();$("alarmBtn").onclick=()=>{unlock();render();dialog.showModal();};$("alarmClose").onclick=()=>dialog.close();$("alarmAdd").onclick=()=>{const now=Date.now(),due=Math.floor(now/60000)*60000+60000;rows.push({id:root.crypto?.randomUUID?.()||String(now)+"-"+Math.random(),mode:"lt",time:ltAt(due),due,text:"",enabled:false,sound:false});save();render();};$("alarmAck").onclick=()=>{stopSound();pending.shift();save();ring.close();showPending();};ring.addEventListener("cancel",e=>e.preventDefault());window.addEventListener("storage",e=>{if(e.key===KEY){read();badge();if(dialog.open)render();tick();}});document.addEventListener("visibilitychange",()=>{if(!document.hidden)tick();});window.addEventListener("pageshow",tick);setInterval(tick,500);tick();
}
const api={clock,minute,etAt,ltAt,nextET,nextLT,nextDue,dueAlarms,valid,mount};if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.FFXIVAlarms=api;
})(typeof globalThis!=="undefined"?globalThis:this);