"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const read=p=>fs.readFileSync(path.join(__dirname,"..",p),"utf8"),html=read("games/ffxiv-finder.html"),shell=read("ffxiv-tools/index.html"),gather=read("games/ffxiv-gathering.html");
const source=html.slice(html.indexOf("const $=id"),html.indexOf("const nameOf="));
const {normalizeSources,canCraft,gatherNodes,lowestPrice}=new Function(source+";return {normalizeSources,canCraft,gatherNodes,lowestPrice};")();
const craft={type:1,data:[{itemId:42,id:1,yield:1,ingredients:[{id:2,amount:3}]}]};
assert.deepEqual(normalizeSources({id:42,sources:[craft,{type:3,data:[]}]},42),[craft]);
assert.throws(()=>normalizeSources({id:43,sources:[]},42));
assert.equal(canCraft(craft,42),true);assert.equal(canCraft(craft,43),false);
assert.equal(lowestPrice({listings:[{quantity:1,pricePerUnit:100},{quantity:2,pricePerUnit:20},{quantity:0,pricePerUnit:1}]},true),21);
assert.equal(lowestPrice({listings:[]},false),null);
const nodes=[{items:[42],hiddenItems:[]},{items:[2],hiddenItems:[42]},{items:[9],hiddenItems:[]}];assert.deepEqual(gatherNodes({nodes},42),nodes.slice(0,2));
assert.equal((shell.match(/data-module="finder"/g)||[]).length,2);assert.ok(shell.includes("openFromFinder"));assert.ok(gather.includes("linkedItem!==null?[...n.items,...n.hiddenItems].filter(id=>id===linkedItem)"));assert.ok(gather.includes("openItem:async row=>"));
for(const h of [html,shell,gather])for(const x of h.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi))if(x[2].trim()&&!/type=["'](?:module|importmap|application\/(?:ld\+)?json)["']/.test(x[1]))new vm.Script(x[2]);
console.log("PASS — source validation, craft eligibility, gathering ID, market price and module links");

assert.match(html,/\.if-search\{[^}]*border-radius:12px;box-shadow:none/);
assert.match(html,/\.if-result\{[^}]*border-radius:12px;box-shadow:none/);
assert.match(html,/#itemDetails\{[^}]*border-radius:14px/);
console.log("PASS — Finder search and results follow Market row styling");

const marketSource=html.slice(html.indexOf("function marketSettings()"),html.indexOf("async function fillMarket("));
const readSettings=(p,tax)=>new Function("localStorage",marketSource+";return marketSettings();")({getItem:key=>key==="patolusia.ffxivMarket.market"?JSON.stringify(p):key==="patolusia.ffxivMarket.includeTax"?String(tax):"HomeWorld"});
assert.deepEqual(readSettings({region:"Europe",dc:"__all__",world:""},true),{scope:"Europe",tax:true});
assert.deepEqual(readSettings({region:"Europe",dc:"Chaos",world:""},false),{scope:"Chaos",tax:false});
assert.deepEqual(readSettings({region:"Europe",dc:"Chaos",world:"Ragnarok"},false),{scope:"Ragnarok",tax:false});
assert.deepEqual(readSettings({},false),{scope:"",tax:false});
assert.ok(!html.includes("patolusia.ffxivMarket.homeWorld"));
assert.ok(html.includes('encodeURIComponent(scope)+"/"+row.row_id'));
console.log("PASS — Finder uses the selected market scope, independent of home world");

assert.ok(html.includes('s.append(body);if(canCraft(src,row.row_id))s.append(linkButton("Przejdź do planera","craft",row))'));
assert.ok(html.includes('recipeName+" · Wynik ×"+r.yield'));
assert.ok(html.includes('sourceRows(adjusted,row.row_id,signal,row.fields.Name)'));
assert.ok(!html.includes('"Receptura #"+r.id'));
console.log("PASS — craft recipe details precede planner action");

const cheapest=new Function(source+";return cheapestListing;")();
assert.deepEqual(cheapest({listings:[{quantity:1,pricePerUnit:100,worldName:"Ragnarok"},{quantity:2,pricePerUnit:20,worldName:"Moogle"},{quantity:0,pricePerUnit:1,worldName:"Omega"}]},true),{price:21,worldName:"Moogle",worldId:null});
assert.deepEqual(cheapest({worldName:"Ragnarok",listings:[{quantity:1,pricePerUnit:15}]},false),{price:15,worldName:"Ragnarok",worldId:null});
assert.deepEqual(cheapest({listings:[{quantity:1,pricePerUnit:15,worldID:10}]},false),{price:15,worldName:"",worldId:10});
assert.equal(cheapest({listings:[]},false),null);
assert.ok(html.includes('world+" · "+gil(offer.price)'));
console.log("PASS — cheapest listing retains its actual world");

assert.match(html,/\.if-section \.if-price\{font-size:13px;color:var\(--text\);font-weight:400\}/);
assert.match(html,/#itemDetails\{width:min\(calc\(100% - 24px\),420px\);[^}]*padding:16px/);
assert.match(html,/\.if-source-list\{display:grid;gap:12px\}/);
assert.match(html,/\.if-section \.btn,#more\{[^}]*border:1px solid var\(--line\);background:var\(--card\);color:var\(--text\)/);
console.log("PASS — consistent modal spacing, neutral price and uniform section actions");

const {plainText,splitGathering}=new Function(source+";return {plainText,splitGathering};")();
assert.equal(plainText('<span class="star">90</span> &lt;b&gt;★&lt;/b&gt;&nbsp;'),"90 ★");
const fish={type:-5,level:"<span>50</span>"},mine={type:0,level:30};
assert.deepEqual(splitGathering([{type:7,data:{nodes:[fish,mine]}}]),{fishing:[fish],gathering:[mine]});
assert.ok(html.includes('appendRows(body,rows,[1,2,3,6,10].includes(src.type)?1:6)'));
assert.ok(html.includes('if(nodes.length||gathering.length)'));
assert.ok(gather.includes('Brak tego przedmiotu w lokalnym indeksie Gatheringu.'));
console.log("PASS — recipe, exchange and vendor collapse, fishing text cleanup, separated gathering sources and exact-ID links");

assert.ok(html.includes('appendRows(body,rows,[1,2,3,6,10].includes(src.type)?1:6)'));
console.log("PASS — recipes, exchanges, vendors, duties and mob drops show one row before collapsed remainder");

const recipeRows=new Function(source+html.slice(html.indexOf("function line("),html.indexOf("const names=new Map()"))+";return sourceRows;")();
recipeRows({type:1,data:[{itemId:42,id:12345,job:13,lvl:25,yield:2}]},42,null,"Cotton Yarn").then(rows=>{assert.equal(rows[0].text,"Weaver · Lv. 25");assert.equal(rows[0].sub,"Cotton Yarn · Wynik ×2");assert.ok(!rows[0].sub.includes("12345"));console.log("PASS — recipes display the crafted item name, not the internal recipe ID");}).catch(e=>{console.error(e);process.exitCode=1;});

const visibleSources=new Function(source+";return displaySources;")();
assert.deepEqual(visibleSources([{type:11,data:[{}]},{type:12,data:[{id:1}]},{type:20,data:[{id:2,amount:1}]},{type:99,data:true},{type:3,data:[{}]}]).map(s=>s.type),[12,20,3]);
assert.ok(!html.includes("Inne źródło"));
assert.ok(!html.includes("Źródło dostępne, brak szczegółowych danych."));
console.log("PASS — metadata excluded, masterbooks and requirements recognized");
