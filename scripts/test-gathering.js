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

const pricing=html.slice(html.indexOf("function sortedOffers("),html.indexOf("async function fetchMarket("));
const {sortedOffers,homeResults,priceText,homeText}=new Function(pricing+";return {sortedOffers,homeResults,priceText,homeText};")();
const offers=[{pricePerUnit:100,quantity:1},{pricePerUnit:4,quantity:2},{pricePerUnit:2,quantity:0},{pricePerUnit:5,quantity:1}];
assert.deepEqual(sortedOffers({listings:offers},2).map(x=>x.pricePerUnit),[4,5]);
assert.equal(sortedOffers({listings:Array.from({length:15},(_,i)=>({pricePerUnit:15-i,quantity:1}))},10).length,10);
assert.deepEqual(homeResults({listings:offers},[1]).get(1),{status:"ok",price:4});
const multi=homeResults({items:{1:{listings:offers},2:{listings:[]}}},[1,2,3]);
assert.equal(multi.get(1).price,4);assert.equal(multi.get(2).status,"empty");assert.equal(multi.get(3).status,"missing");
assert.equal(priceText(100,true),"105 gil/szt.");assert.equal(priceText(100,false),"100 gil/szt.");
assert.equal(homeText({status:"missing"},false),"Brak danych o cenie");
const shell=require("node:fs").readFileSync(require("node:path").join(__dirname,"../ffxiv-tools/index.html"),"utf8");
assert.ok(shell.includes('id="homeWorld"'));assert.ok(shell.includes('homeWorldKey="patolusia.ffxivMarket.homeWorld"'));
console.log("PASS — home world, batch response, top ten and tax");

assert.ok(!html.includes("najtańszych ofert · dane z ostatnich zgłoszeń"));
assert.match(html,/#gMarket\[open\]\{[^}]*height:min\(720px,calc\(100% - 24px\)\);overflow:hidden/);
assert.match(html,/#gMarketList\{[^}]*overflow-y:auto/);
assert.ok(html.includes('status.hidden=rows.length>0;status.textContent=rows.length?"":"Brak aktywnych ofert"'));
console.log("PASS — stable Market dialog and hidden success status");

assert.ok(d.nodes.every(n=>["arr","hw","sb","shb","ew","dt"].includes(n.expansion)));
assert.ok(d.nodes.filter(n=>n.zone==="The Diadem").every(n=>n.expansion==="shb"));
assert.ok(Object.values(d.items).every(item=>!item.icon||/^ui\/icon\/\d{6}\/\d{6}(?:_hr1)?\.tex$/.test(item.icon)));
const selectSource=html.slice(html.indexOf("function materialIds("),html.indexOf("function selectedIds("));
const sortSource=html.slice(html.indexOf("function sortGroups("),html.indexOf("function cancelRank("));
const {materialIds,sortGroups}=new Function(selectSource+sortSource+";return {materialIds,sortGroups};")();
const itemData={1:{name:"Ore"},2:{name:"Log"},3:{name:"Sand"}};
const groups=[{id:1,zone:"A",area:"B",items:[1,2],hiddenItems:[],spawns:[]},{id:2,zone:"C",area:"D",items:[3],hiddenItems:[],spawns:[]},{id:3,zone:"E",area:"F",items:[4],hiddenItems:[],spawns:[]}];
assert.deepEqual(materialIds(groups[0],true,new Set([2]),"",itemData),[2]);
assert.deepEqual(materialIds(groups[0],false,new Set(),"ore",itemData),[1]);
assert.deepEqual(materialIds(groups[0],true,new Set([2]),"ore",itemData),[]);
assert.deepEqual(materialIds(groups[0],true,new Set([2]),"a",itemData),[2]);
const priceMap=new Map([[1,{status:"ok",price:10}],[2,{status:"ok",price:100}],[3,{status:"ok",price:50}]]);
assert.deepEqual(sortGroups(groups,"price-desc",priceMap,n=>n.items,0,()=>null).map(n=>n.id),[1,2,3]);
assert.deepEqual(sortGroups(groups,"price-asc",priceMap,n=>n.items,0,()=>null).map(n=>n.id),[1,2,3]);
assert.deepEqual(sortGroups(groups,"price-desc",priceMap,n=>n.id===1?[1]:n.items,0,()=>null).map(n=>n.id),[2,1,3]);
console.log("PASS — expansions, item icons, favorites and filtered price sorting");

assert.ok(Object.values(d.items).every(item=>/^ui\/icon\/\d{6}\/\d{6}(?:_hr1)?\.tex$/.test(item.icon||"")));
const timed=[{id:2,spawns:[1]},{id:1,spawns:[]},{id:3,spawns:[2]}];
assert.deepEqual(sortGroups(timed,"next",new Map(),()=>[],100,n=>({start:n.id===2?200:150})).map(n=>n.id),[1,3,2]);
console.log("PASS — complete item icon paths and next availability order");

const alertNode={...cross,label:"Test Ore / Test Log",type:0,level:100,kind:"legendary",area:"Area",folklore:true};
const alert=e.gatheringRecord(alertNode,midnight),notice=e.gatheringNotice(alert,midnight);
assert.equal(notice.title,alertNode.label);assert.equal(notice.zone,"Test · Area");assert.equal(notice.coords,"X: 1.0 · Y: 2.0");assert.equal(notice.kind,"Mining · Lv. 100 · Legendary");assert.equal(notice.time,"23:00–01:00 ET");assert.ok(notice.activation.startsWith("Dostępne teraz"));assert.ok(e.gatheringNotice(alert,alert.availableAt-300000).activation==="Dostępne za 5 min");assert.equal(e.gatheringNotice(alert,alert.windowEnd).activation,"Termin minął");assert.ok(notice.requirement);
for(const key of Object.keys(notice))assert.ok(shell.includes('id="alarmGathering'+key[0].toUpperCase()+key.slice(1)+'"'));
assert.equal(e.gatheringNotice(e.gatheringRecord(cross,midnight),midnight).kind,"");
console.log("PASS — structured Gathering alarm, activation states and DOM fields");
