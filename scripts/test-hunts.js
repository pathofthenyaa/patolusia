"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const d=require("../data/ffxiv-hunts.json"),html=fs.readFileSync(path.join(__dirname,"../games/ffxiv-hunts.html"),"utf8");
assert.equal(d.schema,1);assert.equal(d.groups.length,6);assert.equal(d.groups.flatMap(g=>g.stages).length,22);
assert.equal(new Set(d.entries.map(r=>r.id)).size,d.entries.length);
for(const g of d.groups)for(const [id] of g.stages)assert.ok(d.entries.some(r=>r.expansion===g.id&&r.stage===id));
for(const r of d.entries){assert.ok(r.name&&r.zone&&r.kills.length);assert.ok(r.kills.every(x=>Number.isInteger(x)&&x>0));assert.ok(r.points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>0&&p.x<=50&&p.y>0&&p.y<=50&&(!Object.hasOwn(p,"z")||Number.isFinite(p.z))));assert.ok(!r.fate||r.fate.name);}
const source=html.slice(html.indexOf("function searchRows("),html.indexOf("function stageLabel("));
const {searchRows,formatPoint}=new Function(source+";return {searchRows,formatPoint};")();
assert.equal(searchRows(d.entries,"","dt","elite").length,12);
assert.ok(searchRows(d.entries,"","arr","tier:0").every(r=>!r.elite));
assert.ok(searchRows(d.entries,"white joker","","").some(r=>r.elite));
assert.ok(searchRows(d.entries,"Daddy Longlegs","","").some(r=>r.fate&&r.points.length));
assert.equal(formatPoint({x:1,y:2,z:0}),"X: 1.0 · Y: 2.0 · Z: 0.0");
assert.equal(formatPoint({x:1,y:2}),"X: 1.0 · Y: 2.0");
for(const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))if(m[1].trim())new vm.Script(m[1]);
console.log("PASS — "+d.entries.length+" hunt entries, 22 stages, positions and filters");

const trackSource=html.slice(html.indexOf("function trackedIds("),html.indexOf("let validIds="));
const {trackedIds,groupTracked}=new Function(trackSource+";return {trackedIds,groupTracked};")();
const chosen=d.entries.slice(0,4).map(r=>r.id),validIds=new Set(d.entries.map(r=>r.id));
const tracked=trackedIds(JSON.stringify([chosen[0],chosen[1],chosen[0],"invalid",3]),validIds);
assert.deepEqual([...tracked],chosen.slice(0,2));assert.equal(trackedIds("{",validIds).size,0);
assert.deepEqual(groupTracked(d.entries,tracked).map(r=>r.id).sort(),chosen.slice(0,2).sort());
const grouped=groupTracked(d.entries,new Set(chosen));assert.ok(grouped.every((r,i)=>i===0||grouped[i-1].zone.localeCompare(r.zone)<=0));
assert.ok(!html.includes('trackedTab'));assert.ok(!html.includes('mode==="tracked"'));assert.ok(html.includes('data-track-id'));assert.ok(html.includes('id="routeTab" aria-pressed="false">Realizacja <span id="trackedCount">0</span>'));assert.ok(html.includes('setMode("catalog");return true;'));
console.log("PASS — persisted tracking IDs, duplicates, unknown IDs and zone grouping");

const route=require("../js/ffxiv-hunts-route.js");
assert.ok(d.entries.every(r=>d.routeMaps[r.mapId]));assert.equal(Object.keys(d.routeMaps).length,47);assert.equal(d.routeMaps[213].via,"Idyllshire");
const maps={1:{scale:1,region:1,rx:0,ry:0,world:1,wx:0,wy:0,gates:[{name:"Far",x:40,y:40},{name:"Near",x:1,y:1}]},2:{scale:1,region:1,rx:200,ry:0,world:1,wx:0,wy:0,gates:[{name:"B",x:1,y:1}]},3:{scale:1,region:1,rx:1000,ry:0,world:1,wx:0,wy:0,gates:[{name:"C",x:1,y:1}]}};
const mk=(id,mapId,points,kills=[1])=>({id,mapId,points,kills});const rs=[mk("a",1,[{x:2,y:2},{x:39,y:39}],[2]),mk("b",1,[{x:3,y:3}]),mk("c",2,[{x:2,y:2}]),mk("d",3,[])];
let s={...route.empty(),start:1};let p=route.plan(rs,s,maps);
assert.deepEqual(p.map(x=>x.row.id),["a","b","c","d"]);assert.equal(p[0].gate,"Near");assert.equal(p[0].point.x,2);assert.equal(p[3].point,null);
s=route.update(s,rs[0],"kill",p[0].point);assert.equal(s.done.a,1);assert.equal(route.plan(rs,s,maps)[0].row.id,"a");
s=route.update(s,rs[0],"done",p[0].point);p=route.plan(rs,s,maps);assert.equal(p[0].row.id,"b");assert.equal(p[0].enter,false);
s=route.update(s,rs[1],"skip",p[0].point);assert.equal(route.plan(rs,s,maps)[0].row.id,"c");assert.equal(s.origin.mapId,1);
assert.deepEqual(route.load(JSON.stringify(s),rs,maps),s);assert.equal(route.reconcile(s,new Set(["c"])).done.a,undefined);
for(const g of d.groups){const sample=d.entries.filter(r=>r.expansion===g.id).slice(0,25),p=route.plan(sample,route.empty(),d.routeMaps);assert.equal(p.length,sample.length);assert.equal(new Set(p.map(x=>x.row.id)).size,sample.length);}
console.log("PASS — route metadata, gate choice, open path, partial kills, completion, skip and persistence");

const initialIds=new Set(["a","b","c"]);const finished=route.complete(route.empty(),rs[0],rs[0].points[0],initialIds);
assert.deepEqual([...finished.ids],["b","c"]);assert.equal(initialIds.size,3);
assert.deepEqual(route.progress(finished.state,finished.ids,rs),{completed:1,total:3});
const restored=route.reconcile(route.load(JSON.stringify(finished.state),rs,maps),finished.ids,rs);
assert.equal(restored.done.a,2);assert.equal(route.plan(rs.filter(r=>finished.ids.has(r.id)),restored,maps)[0].row.id,"b");
const retracked=route.uncomplete(restored,"a");assert.equal(retracked.done.a,undefined);assert.deepEqual(route.progress(retracked,initialIds,rs),{completed:0,total:3});
const final=route.complete(finished.state,rs[1],rs[1].points[0],new Set(["b"]));assert.deepEqual(route.progress(final.state,final.ids,rs),{completed:2,total:2});assert.equal(final.ids.size,0);
assert.ok(html.includes('routeButton("Zrobione",()=>finishTarget(r,chosenPoint),true)'));
console.log("PASS — completed target untracked, progress retained after reload and repeat tracking");

assert.ok(!html.includes('routeButton("Resetuj"'));
assert.ok(html.includes('if(total>0&&completed===total)head.append(routeButton("Zakończ",finishHunt,true))'));
const finishSource=html.slice(html.indexOf("function finishHunt("),html.indexOf("function restoreTracking("));
const simulateFinish=new Function("FFXIVHuntsRoute","data","initialState","initialIds","shouldSave",`let routeState=initialState,chosenPoint={x:1,y:1},ids=initialIds,rendered=0,writes=0;const readTracked=()=>ids;function persistTracking(s,i){writes++;if(!shouldSave)return false;routeState=s;ids=i;return true;}function render(){rendered++;}`+finishSource+`;finishHunt();return {routeState,chosenPoint,ids,rendered,writes};`);
const activeFinish=simulateFinish(route,{entries:rs},finished.state,finished.ids,true);assert.equal(activeFinish.writes,0);
const skippedFinish=simulateFinish(route,{entries:rs},route.update(finished.state,rs[1],"skip",null),finished.ids,true);assert.equal(skippedFinish.writes,0);
const failedFinish=simulateFinish(route,{entries:rs},final.state,final.ids,false);assert.equal(failedFinish.rendered,0);assert.deepEqual(failedFinish.routeState,final.state);
const successFinish=simulateFinish(route,{entries:rs},final.state,final.ids,true);assert.deepEqual(successFinish.routeState,route.empty());assert.equal(successFinish.ids.size,0);assert.equal(successFinish.chosenPoint,null);assert.equal(successFinish.rendered,1);
assert.equal(simulateFinish(route,{entries:rs},route.empty(),new Set(),true).writes,0);
console.log("PASS — finish only completed hunt, clear tracking and progress, preserve skipped targets and failed writes");
