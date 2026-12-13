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
assert.ok(html.includes('id="trackedTab"'));assert.ok(html.includes('data-track-id'));
console.log("PASS — persisted tracking IDs, duplicates, unknown IDs and zone grouping");
