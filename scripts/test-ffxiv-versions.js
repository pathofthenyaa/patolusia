"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),vm=require("node:vm");
const root=path.join(__dirname,".."),read=p=>fs.readFileSync(path.join(root,p),"utf8");
const manifest=JSON.parse(read("ffxiv-tools/release.json")),names=Object.keys(manifest.modules);
assert.equal(manifest.schema,1);assert.equal(names.length,13);assert.ok(!("version" in manifest));
const shell=read("ffxiv-tools/index.html"),sw=read("service-worker.js");
assert.ok(!shell.includes('name="ffxiv-release"'));assert.ok(!shell.includes('version:RELEASE'));
const validation=shell.slice(shell.indexOf("function validateVersions("),shell.indexOf("async function fetchVersions("));
const validate=new Function("moduleNames",validation+"\nreturn validateVersions;")(names);
assert.deepEqual(validate(manifest),manifest.modules);
assert.throws(()=>validate({schema:1,modules:{}}));
assert.throws(()=>validate({schema:1,modules:{...manifest.modules,vistas:"invalid"}}));
const urls=new Function("self",sw+"\nreturn versionedAssets;")({addEventListener(){}})(manifest);
for(const [name,v] of Object.entries(manifest.modules)){
 assert.match(v,/^\d+\.\d+(?:\.\d+)?$/);
 assert.ok(urls.includes("./games/ffxiv-"+name+".html?v="+v));
 const html=read("games/ffxiv-"+name+".html");
 assert.ok(!html.includes('name="ffxiv-module-version"'));
 assert.ok(!/\?v=\d+\.\d+/.test(html));
 for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)){
  if(!m[2].trim())continue;
  if(/type=["'](?:application\/(?:ld\+)?json|importmap)["']/.test(m[1]))JSON.parse(m[2]);
  else if(!/type=["']module["']/.test(m[1]))new vm.Script(m[2]);
 }
}
const vista=read("games/ffxiv-vistas.html"),rare=new Function(vista.match(/function isExtremelyRare\(r\)\{[^}]+\}/)[0]+";return isExtremelyRare;")();
assert.equal(rare({meanActivationDays:14}),false);assert.equal(rare({meanActivationDays:14.001}),true);assert.equal(rare({rarity:"extreme"}),false);
const data=JSON.parse(read("data/ffxiv-vistas.json")),restricted=Object.values(data.groups).flat().filter(v=>v.start||v.end||v.weather.length);
assert.equal(restricted.length,82);assert.ok(restricted.every(v=>Number.isFinite(v.meanActivationDays)));
console.log("PASS — registry, cache URLs, module scripts, rarity threshold");

const nekoStyle=read("css/ffxiv-neko.css");
assert.ok(sw.includes('"./css/ffxiv-neko.css?v=13"'));
for(const p of ["ffxiv-tools/index.html",...names.map(n=>"games/ffxiv-"+n+".html")]){
 const h=read(p);
 assert.match(h,/<html class="ffxiv-neko"/);
 assert.ok(h.includes('href="../css/ffxiv-neko.css?v=13"'));
 assert.ok(h.indexOf('href="../css/ffxiv-neko.css?v=13"')>h.lastIndexOf("</style>"));
}
assert.ok(nekoStyle.includes("html.ffxiv-neko[data-theme=dark]"));
assert.ok(nekoStyle.includes("@media(prefers-color-scheme:dark)"));
assert.ok(nekoStyle.includes("dialog:not(.drawer):not(.photo-viewer):not(.execution-map-dialog)"));
assert.ok(nekoStyle.includes("html.ffxiv-neko .if-section .if-price{color:var(--text);font-weight:400}"));
console.log("PASS — shared Neko UI stylesheet on shell and every FFXIV module");

const nekoControls=read("js/ffxiv-neko-controls.js");
new vm.Script(nekoControls);
assert.ok(sw.includes('"./js/ffxiv-neko-controls.js?v=7"'));
for(const p of ["ffxiv-tools/index.html",...names.map(n=>"games/ffxiv-"+n+".html")])assert.ok(read(p).includes('src="../js/ffxiv-neko-controls.js?v=7"'));
console.log("PASS — Neko controls script and cache wiring");

const craftControls=read("games/ffxiv-craft.html");
assert.ok(!craftControls.includes("if(options.length)row.append(select)"));
assert.ok(craftControls.includes("};row.append(select);"));
assert.ok(craftControls.includes(".planner-row > .neko-choice:has(> .planner-method){grid-column:3/-1"));

const hasChoices=new Function(nekoControls.slice(nekoControls.indexOf("function hasChoices("),nekoControls.indexOf("function sync("))+";return hasChoices;")();
const option=(over={})=>({disabled:false,hidden:false,dataset:{},closest:()=>null,...over});
assert.equal(hasChoices({options:[]}),false);
assert.equal(hasChoices({options:[option({dataset:{nekoPlaceholder:"true"}})]}),false);
assert.equal(hasChoices({options:[option({disabled:true})]}),false);
assert.equal(hasChoices({options:[option({hidden:true})]}),false);
assert.equal(hasChoices({options:[option({value:""})]}),true);
assert.equal(hasChoices({options:[option({dataset:{nekoPlaceholder:"true"}}),option()]}),true);
console.log("PASS — shared empty dropdown policy");

const spinBounds=new Function(nekoControls.slice(nekoControls.indexOf("function spinBounds("),nekoControls.indexOf("function spinBlocked("))+";return spinBounds;")();
assert.deepEqual(spinBounds({min:"",max:""}),{min:-Infinity,max:Infinity});
assert.deepEqual(spinBounds({min:"1",max:"9999"}),{min:1,max:9999});
assert.ok(nekoControls.includes('input[type="number"]'));
assert.ok(nekoStyle.includes(".neko-number-stepper"));
console.log("PASS — shared SpinEdit wiring and bounds");

assert.ok(nekoStyle.includes("linear-gradient(145deg,var(--accent),var(--accent2))"));
assert.ok(nekoStyle.includes("min-height:43px;display:inline-flex"));
assert.ok(nekoStyle.includes("button.neko-text-action"));
assert.ok(craftControls.includes('class="neko-primary-button" id="goExecution"'));
console.log("PASS — shared Neko standard button variants");

for(const name of ["housing","gear"]){const h=read("games/ffxiv-"+name+".html");assert.ok(h.includes('class="btn primary wide" id="searchBtn"'));assert.ok(!h.includes(".housing-btn.primary{"));assert.ok(!h.includes('"housing-btn source-action'));}
console.log("PASS — Housing and Gear use shared action buttons");

assert.ok(nekoControls.includes('button.classList.add("neko-search-button")'));
assert.ok(nekoControls.includes('button.type=form?"submit":"button"'));
assert.ok(nekoControls.includes("row.append(button)"));
assert.ok(nekoStyle.includes("width:42px;height:42px;min-width:42px"));
console.log("PASS — shared adjacent search icon");

const drawerMarkup=shell.slice(shell.indexOf('<dialog class="drawer"'),shell.indexOf("</dialog>",shell.indexOf('<dialog class="drawer"')));
assert.ok(!drawerMarkup.includes("⚙"));
for(const m of drawerMarkup.matchAll(/<button class="nav-button[^"]*"[^>]*>([\s\S]*?)<\/button>/g)){assert.ok(m[1].includes("<svg"));assert.ok(m[1].includes('class="menu-label"'));}
assert.ok(drawerMarkup.includes('id="menuTheme"'));
assert.ok(shell.includes('proxy.click()'));
console.log("PASS — coherent shell menu rows");

const searchButtonRule=nekoStyle.match(/\.neko-search-row \.neko-search-button\s*\{([^}]+)\}/)[1];
assert.ok(searchButtonRule.includes("border:1px solid var(--line)"));
assert.ok(searchButtonRule.includes("background:var(--card)"));
console.log("PASS — search action has visible button surface");

const searchFieldRule=nekoStyle.match(/\.neko-search-field\s*\{([^}]+)\}/)[1];
assert.ok(searchFieldRule.includes("height:42px;min-height:42px"));
assert.ok(searchButtonRule.includes("height:42px"));
console.log("PASS — search field and button have equal height");

assert.ok(shell.includes('id="moduleSearchBtn"'));
assert.ok(shell.includes('searchChanged:paintSearch'));
assert.ok(nekoStyle.includes('[data-neko-search-panel].neko-search-collapsed'));
for(const name of ["market","craft","housing","gear","fate","collections","treasure","gathering","hunts","finder","duty"]){
 const h=read("games/ffxiv-"+name+".html");assert.ok(h.includes("data-neko-search-panel"),name);
 if(["fate","collections","treasure","gathering","hunts","duty"].includes(name))assert.ok(h.includes('addEventListener("neko-search-submit"'),name);
}
for(const name of ["housing","gear"]){const h=read("games/ffxiv-"+name+".html");assert.ok(!h.includes('<main id="resultsScreen"'));assert.ok(h.includes('<section id="resultsScreen"'));}
assert.ok(!read("games/ffxiv-finder.html").includes('setTimeout(()=>search(),250)'));
console.log("PASS — explicit search, collapsible panels and shared header action");

const searchModules=["market","craft","housing","gear","fate","collections","treasure","gathering","hunts","finder","duty"];
let fieldCount=0;
for(const name of searchModules){
 const h=read("games/ffxiv-"+name+".html");
 for(const m of h.matchAll(/<input\b[^>]*type="search"[^>]*>/g)){fieldCount++;assert.ok(m[0].includes('placeholder="Szukaj…"'),name);assert.match(m[0],/aria-label="[^"]+"/);}
 assert.ok(!/data-neko-search-panel>\s*<h[1-6]\b/.test(h),name);
 assert.ok(!/<label\b[^>]*>[^<]*<input\b[^>]*type="search"/.test(h),name);
 assert.ok(!/Wpisz (?:co najmniej|przynajmniej) dwa znaki/.test(h),name);
}
assert.equal(fieldCount,12);
assert.ok(craftControls.includes('<form id="searchForm" novalidate>'));
assert.ok(!read("games/ffxiv-market.html").includes('<label for="query">'));
console.log("PASS — minimal search sections and silent query validation");

assert.ok(nekoStyle.includes("grid-template-columns:minmax(0,1fr) 42px"));
assert.ok(nekoStyle.includes(".neko-search-row .neko-search-field{min-width:0;width:100%"));
assert.ok(!nekoControls.includes('input.closest(".if-search")'));
assert.ok(nekoControls.includes("input.dataset.nekoSearchClear"));
const finderMarkup=read("games/ffxiv-finder.html");
assert.ok(finderMarkup.includes('id="query" type="search" data-neko-search-clear="clear"'));
assert.ok(finderMarkup.includes('class="card neko-search-panel neko-search-form" id="searchForm"'));
for(const [name,id] of [["market","searchSection"],["craft","searchBox"]]){
 const h=read("games/ffxiv-"+name+".html");
 assert.ok(h.includes('class="neko-search-list" id="'+id+'"'));
 assert.ok(h.includes('class="card neko-search-panel" id="nekoSearchPanel"'));
 assert.ok(h.includes('class="status neko-search-status"'));
}
assert.ok(nekoStyle.includes(".neko-search-list:has(>[data-neko-search-panel].neko-search-collapsed)"));
console.log("PASS — search field geometry and empty container regression");

const finderGearCode=finderMarkup.slice(finderMarkup.indexOf("const FINDER_ITEM_FIELDS="),finderMarkup.indexOf("function appendGearInfo("));
const finderGearTest=new Function(finderGearCode+";return {finderGearInfo,FINDER_ITEM_FIELDS};")();
const gearInfo=finderGearTest.finderGearInfo;
assert.ok(finderGearTest.FINDER_ITEM_FIELDS.includes("EquipSlotCategory@as(raw)"));
assert.ok(finderGearTest.FINDER_ITEM_FIELDS.includes("LevelItem@as(raw)"));
assert.deepEqual(gearInfo({"EquipSlotCategory@as(raw)":4,LevelEquip:100,"LevelItem@as(raw)":750,ClassJobCategory:{fields:{Name:"WHM SCH AST SGE",WHM:true,SCH:true,AST:true,SGE:true,DRG:false}}}),{level:100,itemLevel:750,jobs:"WHM / SCH / AST / SGE"});
assert.deepEqual(gearInfo({EquipSlotCategory:{row_id:1},LevelEquip:90,LevelItem:{value:660},ClassJobCategory:{fields:{Name:"DRG"}}}),{level:90,itemLevel:660,jobs:"DRG"});
assert.deepEqual(gearInfo({EquipSlotCategory:3,LevelEquip:1,LevelItem:1,ClassJobCategory:{fields:{Name:"All Classes"}}}),{level:1,itemLevel:1,jobs:"Wszystkie klasy i joby"});
assert.equal(gearInfo({EquipSlotCategory:0,LevelEquip:0,LevelItem:1}),null);
assert.equal(gearInfo({EquipSlotCategory:4,LevelEquip:0}),null);
assert.equal(gearInfo({LevelEquip:100}),null);
assert.deepEqual(gearInfo({EquipSlotCategory:1,LevelEquip:1,ClassJobCategory:{fields:{Name:"MIN"}}}),{level:1,itemLevel:null,jobs:"MIN"});
assert.ok(finderMarkup.includes('body.replaceChildren();appendGearInfo(body,row.fields);appendItemDescription(body,row.fields);marketSection=section("market").box'));
console.log("PASS — Finder equipment levels and jobs");

const sourceUI=read("js/ffxiv-neko-sources.js");
new vm.Script(sourceUI);
assert.ok(sw.includes('"./js/ffxiv-neko-sources.js?v=4"'));
for(const n of ["housing","gear","finder","collections","treasure"]){const h=read("games/ffxiv-"+n+".html");assert.ok(h.includes('src="../js/ffxiv-neko-sources.js?v=4"'));assert.ok(h.includes("FFXIVSourceUI.card"));}
const sourceTest=new Function("window",sourceUI+";return window.FFXIVSourceUI;")({});
assert.equal(sourceTest.title(1),"Craft");assert.equal(sourceTest.title("Marketboard"),"Market Board");
assert.deepEqual(sourceTest.lowest({listings:[{quantity:1,pricePerUnit:100,worldName:"Alpha"},{quantity:2,pricePerUnit:80,worldName:"Raiden"}]},true),{price:84,world:"Raiden",worldId:null});
assert.deepEqual(sourceTest.recipe({lvl:90,yield:1,name:"12345"},"Riviera Chair","Carpenter"),{name:"Carpenter · Lv 90",meta:""});
assert.ok(nekoStyle.includes(".neko-source-card:not([open])>.neko-source-body{display:none}"));
console.log("PASS — shared collapsed acquisition cards, market and recipe metadata");

assert.ok(read("games/ffxiv-collections.html").includes('delete $("detailSources").dataset.sourceItem'));
assert.ok(read("games/ffxiv-treasure.html").includes('delete $("mapMarketSource").dataset.item'));
const fakeDocument={createElement(tag){return {tag,className:"",textContent:"",children:[],open:false,append(...children){this.children.push(...children);}};}};
const sourceDom=new Function("window","document",sourceUI+";return window.FFXIVSourceUI;")({},fakeDocument);
const sourceCard=sourceDom.card(1);assert.equal(sourceCard.box.tag,"details");assert.equal(sourceCard.box.open,false);assert.equal(sourceCard.box.children[0].tag,"summary");assert.equal(sourceCard.box.children[0].textContent,"Craft");
sourceDom.rows(sourceCard.body,[sourceDom.row("A"),sourceDom.row("B")]);assert.equal(sourceCard.body.children[1].tag,"details");assert.equal(sourceCard.body.children[1].open,false);
console.log("PASS — default collapsed sources and independent nested entries");

const housingFavoritesMarkup=read("games/ffxiv-housing.html");
assert.ok(!/searchFavoritesPanel|favoriteEmpty|renderFavorites|id="favorites"|id="favoriteStatus"/.test(housingFavoritesMarkup));
assert.ok(housingFavoritesMarkup.includes('id="detailFavorite"'));
assert.ok(housingFavoritesMarkup.includes('localStorage.setItem(FAVORITES_KEY'));
assert.ok(housingFavoritesMarkup.includes('openFavorite:row=>'));
assert.ok(housingFavoritesMarkup.includes('id="catalogStatus"'));
console.log("PASS — Housing favorites live on the home screen, detail toggle retained");

const marketCard=sourceDom.card("market"),marketFields=sourceDom.marketFields(marketCard.body);
assert.equal(marketCard.body.children.length,1);
assert.equal(marketCard.body.children[0].className,"neko-source-market-line");
assert.equal(marketCard.body.children[0].children.length,2);
assert.equal(marketFields.server.textContent,"");
assert.ok(!sourceUI.includes('server.textContent="Serwer:'));
assert.ok(!sourceUI.includes('price.textContent="Najniższa cena:'));
assert.ok(nekoStyle.includes(".neko-source-market-line{display:flex"));
console.log("PASS — compact market quote in one row");

assert.ok(nekoStyle.includes(".neko-source-market-line{display:flex;align-items:baseline;justify-content:flex-start;gap:6px"));
console.log("PASS — market server and price grouped at the left");

const bookRecipe={itemId:42,job:13,lvl:70,yield:1,masterbook:{id:123,name:{en:"Master Weaver VI"}}};
assert.deepEqual(sourceTest.recipe(bookRecipe,"Test Robe","Weaver"),{name:"Weaver · Lv 70 · Master Weaver VI",meta:""});
assert.deepEqual(sourceTest.recipe({lvl:70,masterbook:{id:123}},"Test Robe","Weaver","Master Weaver VI"),{name:"Weaver · Lv 70 · Master Weaver VI",meta:""});
assert.deepEqual(sourceTest.recipe({lvl:70,masterbook:{id:123}},"Test Robe","Weaver","#123"),{name:"Weaver · Lv 70 · Wymagana księga (nazwa niedostępna)",meta:""});
const mixedBooks=[{type:1,data:[bookRecipe,{itemId:42,job:8,lvl:70}]},{type:12,data:[{id:123},{id:456}]}];
assert.deepEqual(sourceTest.withoutCraftBooks(mixedBooks,42),[mixedBooks[0],{type:12,data:[{id:456}]}]);
assert.deepEqual(sourceTest.withoutCraftBooks([mixedBooks[0],{type:12,data:[{id:"123"}]}],42),[mixedBooks[0]]);
assert.deepEqual(sourceTest.withoutCraftBooks(mixedBooks,99),mixedBooks);
assert.ok(finderMarkup.includes("FFXIVSourceUI.withoutCraftBooks(displaySources(sources),row.row_id)"));
console.log("PASS — craft masterbook inline and recipe-specific deduplication");

assert.deepEqual(sourceTest.recipe({lvl:70,yield:3,name:"Repeated name"},"Repeated name","Weaver"),{name:"Weaver · Lv 70",meta:"Wynik ×3"});
assert.equal(sourceDom.recipeRow(bookRecipe,"Test Robe","Weaver").children.length,1);
console.log("PASS — no repeated recipe name in Craft card");

assert.ok(nekoStyle.includes(".neko-source-market-server:not(:empty)+.neko-source-market-price::before{content:\"·\";margin-right:6px}"));
console.log('PASS — market middle-dot separator only when a server is present');

const fateGroupingMarkup=read("games/ffxiv-fate.html");
const fatePanel=fateGroupingMarkup.match(/<section[^>]*id="nekoSearchPanel"[^>]*>[\s\S]*?<\/section>/)[0];
assert.ok(!fatePanel.includes("fate-grouping"));
assert.ok(fateGroupingMarkup.indexOf('<div class="fate-grouping"')>fateGroupingMarkup.indexOf(fatePanel)+fatePanel.length);
const modeControls={groupZone:{setAttribute(k,v){this[k]=v;}},groupLevel:{setAttribute(k,v){this[k]=v;}}};
const modeCode=fateGroupingMarkup.slice(fateGroupingMarkup.indexOf("function setMode("),fateGroupingMarkup.indexOf("async function load("));
const modeTest=new Function("$","let mode='zone',rows=[1],renders=0;function render(){renders++;}"+modeCode+";setMode('level');setMode('level');return {mode,renders};")(id=>modeControls[id]);
assert.deepEqual(modeTest,{mode:"level",renders:1});
assert.equal(modeControls.groupLevel["aria-pressed"],"true");
assert.equal(modeControls.groupZone["aria-pressed"],"false");
assert.ok(!fateGroupingMarkup.match(/function captureFate\(\)\{[^}]*\}/)[0].includes("mode="));
console.log("PASS — FATE grouping independent of search and immediately applied");

const dutyMarkup=read("games/ffxiv-duty.html");
assert.ok(dutyMarkup.includes("FFXIVIndices.load(\"duty\")"));
assert.ok(dutyMarkup.includes('plainSection("Warunki odblokowania")'));
assert.ok(dutyMarkup.includes('plainSection("Bossowie")'));
assert.ok(dutyMarkup.includes('plainSection("Nagrody")'));
assert.ok(!dutyMarkup.includes("TimeLimit")&&!dutyMarkup.includes("members"));
assert.ok(shell.includes('duty:{name:"Duty Browser",file:"ffxiv-duty.html"}'));
assert.ok(shell.includes("openDutyFromSource,openFinderFromDuty"));
assert.ok(finderMarkup.includes("openItem:openFinderItem"));
assert.ok(finderMarkup.includes("FFXIVShell.openDutyFromSource(id)"));
assert.ok(sw.includes('"./ffxiv-tools/data/duty-catalogue.json"'));
const filterDutyTest=new Function(dutyMarkup.slice(dutyMarkup.indexOf("function filterDuty("),dutyMarkup.indexOf("function fillSelects("))+";return filterDuty;")();
assert.equal(filterDutyTest([{name:"Sastasha",expansion:"A Realm Reborn",type:"Dungeon",level:15},{name:"Test",expansion:"Endwalker",type:"Trial",level:90}],{query:"",expansion:"A Realm Reborn",type:"Dungeon",min:1,max:50},()=>true).length,1);
console.log("PASS — Duty Browser registration, filtering, detail sections and links");

assert.ok(dutyMarkup.includes("localRewardRows(r.loot,rewardIndex)"));
assert.ok(!dutyMarkup.includes('batch("Item"'));
const rewardRowsTest=new Function(dutyMarkup.slice(dutyMarkup.indexOf("function localRewardRows("),dutyMarkup.indexOf("function renderRewardList("))+";return localRewardRows;")();
const rewardSample=rewardRowsTest([1,2],{1:{name:"Test",icon:"/api/asset?path=ui/icon/020000/020001_hr1.tex&format=png",category:"Materia"},2:{name:null,icon:null,category:"Inne"}});
assert.equal(rewardSample.length,2);assert.equal(rewardSample[0].row_id,1);assert.equal(rewardSample[0].fields.Icon.path_hr1,"ui/icon/020000/020001_hr1.tex");
console.log("PASS — local duty reward metadata");


const dutyScopeTest=new Function(dutyMarkup.slice(dutyMarkup.indexOf("const DUTY_FINDER_TYPES="),dutyMarkup.indexOf("function filterDuty("))+";return dutyFinderRows;")();
const dutyAllowed=["Dungeon","Trial","Alliance Raid","Normal Raid","Extreme","Savage","Ultimate","Unreal","Chaotic Alliance Raid","Deep Dungeons","Variant / Criterion"];
const dutyExcluded=["Guildhests","PvP","Quest Battles","Gold Saucer","Disciples of the Land","Disciples of the Hand","Treasure Hunt","The Masked Carnivale","Inne","●XBM","Future unknown"];
assert.deepEqual(dutyScopeTest([...dutyAllowed,...dutyExcluded].map(type=>({type}))).map(r=>r.type),dutyAllowed);
const dutySnapshot=JSON.parse(read("ffxiv-tools/data/duty-catalogue.json"));
const visibleDuties=dutyScopeTest(dutySnapshot.rows);
assert.ok(visibleDuties.length>0&&visibleDuties.length<dutySnapshot.rows.length);
assert.ok(visibleDuties.every(r=>dutyAllowed.includes(r.type)));
assert.ok(dutyMarkup.includes("rows=dutyFinderRows(v.data.rows);"));
assert.ok(dutyMarkup.includes("byId=new Map(rows.map(r=>[r.id,r]))"));
console.log("PASS — Duty Finder scope for local and previously downloaded indices");

assert.match(dutyMarkup,/<div class="duty-filter-row"><label>Dodatek<select id="expansion">[\s\S]*?<\/select><\/label><label>Rodzaj instancji<select id="type">[\s\S]*?<\/select><\/label><\/div><div class="duty-levels">/);
assert.ok(dutyMarkup.includes(".duty-filter-row,.duty-levels{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))"));
console.log("PASS — Duty expansion and instance type share a two-column filter row");

assert.equal(dutyScopeTest([{id:94,type:"Dungeon",expansion:"Endwalker",patch:"6.0"}])[0].expansion,"Dawntrail");
assert.equal(dutyScopeTest([{id:36004,type:"Variant / Criterion",level:90,expansion:"Endwalker",patch:"6.5"}])[0].patch,"7.45");
assert.equal(dutyScopeTest([{id:30145,type:"Normal Raid",expansion:null,patch:null}])[0].patch,"7.2");
assert.equal(dutyScopeTest([{id:999999,type:"Dungeon",expansion:null}])[0].expansion,null);
assert.ok(visibleDuties.every(r=>r.expansion));
assert.ok(visibleDuties.filter(r=>r.expansion==="Dawntrail").length>=73);
console.log("PASS — Dawntrail expansion and patch corrections on old snapshots");

assert.ok(dutySnapshot.details&&Object.keys(dutySnapshot.details).length>200);
assert.ok(dutySnapshot.details[4].quests.length>0&&dutySnapshot.details[4].bosses.length>0);
for(const r of dutySnapshot.rows){const detail=dutySnapshot.details[r.id];if(!detail)continue;for(const q of detail.quests){assert.ok(r.unlock.includes(q.id)&&q.name);}for(const b of detail.bosses){assert.ok(b.names.length&&b.order>0&&b.loot.every(id=>r.loot.includes(id)&&Object.hasOwn(dutySnapshot.items,id)));}}
console.log("PASS — local duty quest and encounter data, loot references");

assert.ok(Object.values(dutySnapshot.details).filter(d=>d.quests.some(q=>q.npc)).length>=200);
assert.ok(dutySnapshot.details[4].quests.some(q=>q.npc==="Baderon"&&q.zone==="Limsa Lominsa Upper Decks"));
assert.ok(Object.values(dutySnapshot.items).filter(x=>!x.name).length<100);
assert.ok(dutyMarkup.includes("r.unlock.some(id=>!localQuests.some(q=>q.id===id&&q.npc))"));
console.log("PASS — local NPC names, quest start coordinates and additional reward metadata");

assert.ok(dutyMarkup.includes('<p class="duty-source">© SQUARE ENIX</p>'));
const bossRowsCode=dutyMarkup.split("\n").find(line=>line.startsWith("function bossRows("));
const dutyBossRows=new Function("FFXIVSourceUI",bossRowsCode+";return bossRows;")({row:(name)=>name});
const bossOutput=[];dutyBossRows({append:x=>bossOutput.push(x)},[{order:1,names:["A","B"],loot:[1,2]},{order:2,names:["C"],loot:[2,3]}]);
assert.deepEqual(bossOutput,["1. A / B","2. C"]);
assert.equal(rewardRowsTest([1,1,1],{1:{name:"Test",icon:null,category:"Materia"}}).length,1);
console.log("PASS — one common Duty reward list, deduplicated IDs, compact boss rows and copyright");

assert.ok(!dutyMarkup.includes("Sprawdź w FFXIV Wiki")&&!dutyMarkup.includes("wiki(r)"));
const dutyCategoryTest=new Function(dutyMarkup.slice(dutyMarkup.indexOf("const DUTY_REWARD_CATEGORIES="),dutyMarkup.indexOf("function localRewardRows("))+";return itemCategory;")();
for(const [raw,expected] of Object.entries({"Head":"Gear","Body":"Gear","Outfits":"Gear","Ring":"Akcesoria","Necklace":"Akcesoria","Gladiator's Arm":"Broń","Two-handed Conjurer's Arm":"Broń","Arcanist's Grimoire":"Broń","Shield":"Broń","Orchestrion Roll":"Muzyczki","Minion":"Miniony","Triple Triad Card":"Karty","Furnishing":"Meble","Stone":"Materiały","Miscellany":"Inne"})){
 assert.equal(dutyCategoryTest({fields:{ItemUICategory:{fields:{Name:raw}}}}),expected);
}
assert.equal(dutyCategoryTest({}),"Inne");
console.log("PASS — broad Duty reward categories and no Wiki links");

const finderReturnCode=finderMarkup.split("\n").find(line=>line.startsWith("function closeFinderDetails("));
const closeFromDutyCode=shell.split("\n").find(line=>line.startsWith("function closeFinderFromDuty("));
const checkShellReturn=new Function("active","history",closeFromDutyCode+";return closeFinderFromDuty();");
let finderReturns=0;
assert.equal(checkShellReturn("finder",{state:{linked:true,finderFromDuty:4},back(){finderReturns++;}}),true);
assert.equal(checkShellReturn("finder",{state:{linked:false,finderFromDuty:4},back(){finderReturns++;}}),false);
assert.equal(checkShellReturn("finder",{state:{linked:true},back(){finderReturns++;}}),false);
assert.equal(checkShellReturn("duty",{state:{linked:true,finderFromDuty:4},back(){finderReturns++;}}),false);
assert.equal(finderReturns,1);
const userClose=new Function("closeDetails","window","location","URLSearchParams",finderReturnCode+";return closeFinderDetails();");
let closeCount=0,returnCount=0;const embeddedFinder={parent:{FFXIVShell:{closeFinderFromDuty(){returnCount++;return true;}}}};
assert.equal(userClose(()=>{closeCount++;return true;},embeddedFinder,{},URLSearchParams),true);
assert.equal(userClose(()=>false,embeddedFinder,{},URLSearchParams),false);
assert.equal(closeCount,1);assert.equal(returnCount,1);
const standaloneFinder={};standaloneFinder.parent=standaloneFinder;let returnUrl="";
assert.equal(userClose(()=>true,standaloneFinder,{search:"?item=21&fromDuty=4",replace(u){returnUrl=u;}},URLSearchParams),true);
assert.equal(returnUrl,"ffxiv-duty.html?duty=4");
assert.ok(finderMarkup.includes('$("close").onclick=closeFinderDetails'));
assert.ok(finderMarkup.includes('back:closeDetails'));
assert.ok(dutyMarkup.includes('"&fromDuty="+encodeURIComponent(selected.id)'));
assert.ok(shell.includes('finderFromDuty:dutyId,finderItem:row.row_id'));
console.log("PASS — closing a linked Finder item returns to its Duty; ordinary close remains local");

assert.ok(finderGearTest.FINDER_ITEM_FIELDS.split(",").includes("Description"));
const finderPlainTextCode=finderMarkup.split("\n").find(line=>line.startsWith("function plainText("));
const finderDescriptionCode=finderMarkup.slice(finderMarkup.indexOf("function itemDescription("),finderMarkup.indexOf("function appendGearInfo("));
const descriptionAPI=new Function("el",finderPlainTextCode+"\n"+finderDescriptionCode+"\nreturn {itemDescription,appendItemDescription};")((tag,cls,value)=>({tag,cls,value}));
assert.equal(descriptionAPI.itemDescription({Description:"A <i>small</i> minion.\nSecond line &amp; more."}),"A small minion.\nSecond line & more.");
assert.equal(descriptionAPI.itemDescription({Description:"First<br/>Second"}),"First\nSecond");
assert.equal(descriptionAPI.itemDescription({Description:"  "}),"");
assert.equal(descriptionAPI.itemDescription({}),"");
const descriptionNodes=[];const descriptionHost={append:n=>descriptionNodes.push(n)};
descriptionAPI.appendItemDescription(descriptionHost,{Description:"<b> </b>"});
descriptionAPI.appendItemDescription(descriptionHost,{Description:"An item."});
assert.deepEqual(descriptionNodes,[{tag:"p",cls:"if-description",value:"An item."}]);
assert.ok(finderMarkup.includes('body.replaceChildren();appendGearInfo(body,row.fields);appendItemDescription(body,row.fields);marketSection=section("market").box'));
console.log("PASS — Finder item descriptions, markup removal, line breaks and missing descriptions");
