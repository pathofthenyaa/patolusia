// Run from the repository root: node scripts/test-armoury-browser.js
"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const html=fs.readFileSync("games/ffxiv-gear.html","utf8");
const index=JSON.parse(fs.readFileSync("ffxiv-tools/data/gear-index.json","utf8"));
for(const match of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))if(match[1].trim())new vm.Script(match[1]);
const start=html.indexOf("function gearKeys("),end=html.indexOf("function resolveGearName(");
assert.ok(start>=0&&end>start);
const helpers=new Function("publishedGearIndex","activeGearSet",html.slice(start,end)+";return {gearKeys,chooseGearSet,gearSetFor,otherGearMembers};");
let multiple=0;
for(const [id,keys] of Object.entries(index.items)){
 const row={row_id:Number(id),fields:{Name:"Unknown"}},preferred=keys.at(-1),api=helpers(index,preferred);
 assert.deepEqual(api.gearKeys(row),keys);
 assert.equal(api.chooseGearSet(row,preferred),preferred);
 assert.equal(api.gearSetFor(row).source,preferred);
 assert.ok(api.otherGearMembers(row).every(m=>m.id!==row.row_id));
 assert.equal(api.chooseGearSet(row,"invalid-key"),keys[0]);
 if(keys.length>1){multiple++;for(const k of keys)assert.equal(api.chooseGearSet(row,k),k);}
}
const absent={row_id:99999999,fields:{Name:"Unknown"}};
assert.equal(helpers(index,null).chooseGearSet(absent,null),null);
assert.deepEqual(helpers(index,null).otherGearMembers(absent),[]);
assert.deepEqual(helpers(null,null).gearKeys(absent),[]);
assert.ok(!html.includes("GEAR_PHOTO_INDEX")&&!html.includes("GEAR_PHOTO_BY_ID"));
const release=JSON.parse(fs.readFileSync("ffxiv-tools/release.json","utf8")).version;
for(const mod of ["gear","market","craft","housing","fate"]){
 const source=fs.readFileSync("games/ffxiv-"+mod+".html","utf8");
 assert.ok(source.includes('name="ffxiv-module-version" content="'+release+'"'),mod+" version");
}
console.log("PASS: "+Object.keys(index.items).length+" indexed items; "+multiple+" multi-set items; missing index/item; syntax; release consistency.");
