"use strict";
const assert=require("node:assert/strict");
const e=require("../js/ffxiv-alarms.js"),d=require("../data/ffxiv-gathering.json");
const base=Date.UTC(2026,11,13,16),day=4200000,etMinute=175000/60;
assert.equal(d.schema,1);
assert.equal(new Set(d.nodes.map(n=>n.id)).size,d.nodes.length);
let checked=0;
for(const n of d.nodes){
 assert.ok(n.items.length&&[...n.items,...n.hiddenItems].every(id=>d.items[id]?.name));
 assert.ok(n.type>=0&&n.type<=3&&Number.isFinite(n.x)&&Number.isFinite(n.y));
 if(!n.spawns.length){assert.equal(e.gatheringWindow(n,base),null);continue;}
 for(const now of [base,Math.floor(base/day)*day,Math.floor(base/day)*day+day-1]){
  const w=e.gatheringWindow(n,now);
  assert.ok(w&&w.end>now&&w.start<=now+day);
  assert.ok(Math.abs(w.end-w.start-n.duration*etMinute)<=1);
  const rec=e.gatheringRecord(n,now);
  assert.ok(e.valid(rec));
  assert.equal(rec.due,Math.max(now,w.start-300000));
  assert.equal(rec.windowEnd,w.end);
  assert.equal(e.alarmCategory(rec),"gathering");
  checked++;
 }
}
const cross={id:123,zone:"Test",x:1,y:2,spawns:[23,11],duration:120};
const midnight=100*day;
const w=e.gatheringWindow(cross,midnight);
assert.ok(w.start<midnight&&w.end>midnight);
assert.equal(e.gatheringRecord(cross,midnight).due,midnight);
assert.equal(e.alarmCategory({id:"vista:1"}),"vistas");
assert.equal(e.alarmCategory({id:"craft:1",category:"craft"}),"craft");
const html=require("node:fs").readFileSync(require("node:path").join(__dirname,"../games/ffxiv-gathering.html"),"utf8");
const helper=html.slice(html.indexOf("function gatheringCalendarWindows("),html.indexOf("const calendarDate="));
const calendar=new Function("FFXIVAlarms",helper+";return gatheringCalendarWindows;")(e);
let calendars=0;
for(const n of d.nodes){for(const now of [base,midnight,midnight-1]){const rows=calendar(n,now);assert.equal(rows.length,n.spawns.length?5:0);for(let i=0;i<rows.length;i++){assert.ok(rows[i].end>now);assert.deepEqual(rows[i],e.gatheringWindow(n,i?rows[i-1].end:now));if(i)assert.ok(rows[i].start>=rows[i-1].end);}calendars++;}}
assert.deepEqual(calendar(cross,midnight)[0],w);
console.log("PASS — "+calendars+" calendar checks");
console.log("PASS — "+checked+" gathering schedules, node references and midnight");
