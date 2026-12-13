"use strict";
const assert=require("node:assert/strict");
const {vistaWindows,vistaAvailable,nextVista}=require("../js/ffxiv-alarms.js");
const data=require("../data/ffxiv-vistas.json");
const now=Date.UTC(2026,11,13,11,44);
const restricted=Object.values(data.groups).flat().filter(v=>v.start||v.end||v.weather.length);
let checked=0;
for(const v of restricted){
 const windows=vistaWindows(v,now,5);
 assert.equal(windows.length,5,v.name);
 assert.ok(Math.abs(nextVista(v,now)-Math.max(now,windows[0].start))<=1,v.name);
 for(let i=0;i<windows.length;i++){
  const {start,end}=windows[i];
  assert.ok(start<end&&end>now,v.name);
  assert.ok(vistaAvailable(v,start+1)&&vistaAvailable(v,end-1),v.name);
  assert.ok(!vistaAvailable(v,start-1)&&!vistaAvailable(v,end+1),v.name);
  if(i)assert.ok(start>windows[i-1].end,v.name);
  checked++;
 }
 // Query during the first interval: preserve its original start/end.
 const first=windows[0],active=vistaWindows(v,Math.floor((first.start+first.end)/2),5);
 assert.deepEqual(active[0],first,v.name);
 // At the exclusive end, the old window must no longer appear.
 assert.equal(vistaWindows(v,first.end,1)[0].start,windows[1].start,v.name);
}
const unrestricted=Object.values(data.groups).flat().find(v=>!(v.start||v.end||v.weather.length));
assert.deepEqual(vistaWindows(unrestricted,now,5),[]);
assert.throws(()=>vistaWindows(restricted[0],now,0));
console.log("PASS — "+checked+" windows; current and expired windows, alarm agreement, unrestricted vistas");
