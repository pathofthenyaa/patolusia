// Real browser test; all game files stay inside the private runner directory.
import {createServer} from "node:http";
import {createRequire} from "node:module";
import {createHash} from "node:crypto";
import {readFileSync,writeFileSync,mkdirSync,cpSync,readdirSync,statSync} from "node:fs";
import {resolve,join,extname,sep,relative} from "node:path";
import {DatabaseSync} from "node:sqlite";
import assert from "node:assert/strict";
import {stageRuntime} from "./stage_runtime.mjs";
import {stageDresserRuntime} from "./stage_dresser_runtime.mjs";
import {buildQuery} from "../../ffxiv-tools/db-dev/queries.mjs";
import {normalizeCraftSource,createCraftSession} from "../../ffxiv-tools/db-dev/craft-adapter.mjs";
import {createHousingSession} from "../../ffxiv-tools/db-dev/housing-adapter.mjs";
import {createMarketSession} from "../../ffxiv-tools/db-dev/market-adapter.mjs";
const [packageDir,depsDir,testRoot,reportPath]=process.argv.slice(2).map(p=>resolve(p));
const {chromium}=createRequire(join(depsDir,"package.json"))("playwright");
const root=join(testRoot,"site");
mkdirSync(join(root,"ffxiv-tools/db-dev/vendor"),{recursive:true});
for(const f of ["worker.mjs","client.mjs","dataset-manager.mjs","queries.mjs","fate-adapter.mjs","hunt-adapter.mjs","static-adapters.mjs","collections-adapter.mjs","finder-adapter.mjs","craft-adapter.mjs","housing-adapter.mjs","market-adapter.mjs","package-installer.mjs","dataset-service.mjs","dataset-settings.mjs","runtime-cache.mjs","catalogue-loader.mjs","item-access.mjs","asset-pack-contract.js","asset-pack.mjs","asset-pack-settings.mjs","dresser-runtime-contract.mjs","dresser-runtime.mjs"]){
 cpSync(new URL("../../ffxiv-tools/db-dev/"+f,import.meta.url),join(root,"ffxiv-tools/db-dev",f));
}
const runtimeManifest=stageRuntime(join(depsDir,"node_modules/@sqlite.org/sqlite-wasm"),join(root,"ffxiv-tools/db-dev/vendor/sqlite-wasm"));
const dresserRuntime=stageDresserRuntime(join(depsDir,"node_modules/three"),join(depsDir,"dresser-viewer/node_modules/@google/model-viewer"),join(root,"ffxiv-tools/db-dev/vendor/dresser-runtime"));
const manifest=JSON.parse(readFileSync(join(packageDir,"manifest.json"),"utf8"));
mkdirSync(join(root,"dataset"));
cpSync(join(packageDir,"game.sqlite3"),join(root,"dataset/game.sqlite3"));
cpSync(join(packageDir,"manifest.json"),join(root,"dataset/manifest.json"));
// Produce a second valid dataset with a deliberately different content hash.
mkdirSync(join(root,"update"));
const updatedPath=join(root,"update/game.sqlite3");
cpSync(join(packageDir,"game.sqlite3"),updatedPath);
const updateDb=new DatabaseSync(updatedPath);
updateDb.exec("INSERT INTO metadata VALUES('browser_test_variant','B')");
const expectedBlue=updateDb.prepare("SELECT * FROM blue_spell ORDER BY number,id").all();
const expectedCabinet=updateDb.prepare("SELECT a.id,a.item_id,a.category_id,a.subcategory_id,i.name,i.icon FROM armoire a JOIN item i ON i.id=a.item_id ORDER BY i.name,a.id").all();
const catalogueDigest=rows=>createHash("sha256").update(JSON.stringify(rows)).digest("hex");
let craftId=null;
for(const r of updateDb.prepare("SELECT source_id,payload FROM finder_source WHERE type=1 AND source_id>0 ORDER BY source_id,ordinal").iterate()){
 if(normalizeCraftSource({id:r.source_id,sources:[{type:1,...JSON.parse(r.payload)}]},r.source_id).recipes.length){craftId=r.source_id;break;}
}
if(craftId===null)throw Error("Missing Craft browser fixture");
const nativeCraft=await createCraftSession({status:async()=>({datasetVersion:manifest.datasetVersion}),query:async(name,p,v)=>{
 const {sql,bind}=buildQuery(name,p);return {datasetVersion:v,rows:updateDb.prepare(sql).all(...bind)};
}});
const nativeSource=await nativeCraft.source(craftId),nativeMeta=await nativeCraft.metadata(craftId);
const expectedCraft={types:[...nativeSource.types],recipes:nativeSource.recipes,metadata:nativeMeta};
if(!expectedCraft.recipes.length)throw Error("Empty Craft browser fixture");
const nativeHousing=await createHousingSession({status:async()=>({datasetVersion:manifest.datasetVersion}),query:async(name,p,v)=>{const {sql,bind}=buildQuery(name,p);return {datasetVersion:v,rows:updateDb.prepare(sql).all(...bind)};}});
const expectedHousing=await nativeHousing.catalogue();
const nativeMarket=await createMarketSession({status:async()=>({datasetVersion:manifest.datasetVersion}),query:async(name,p,v)=>{const {sql,bind}=buildQuery(name,p);return {datasetVersion:v,rows:updateDb.prepare(sql).all(...bind)};}});
const expectedMarket={rows:await nativeMarket.search({category:"weapons",sub:"tank"}),topology:await nativeMarket.topology()};
assert.ok(expectedMarket.rows.length);
const expectedIronOre=await nativeMarket.search({name:"Iron Ore"},{limit:30,offset:0});
assert.ok(expectedIronOre.some(r=>r.fields.Name==="Iron Ore"&&r.marketable),"Missing marketable Iron Ore in first native search page");
const expectedIronNames=expectedIronOre.map(r=>r.fields.Name).sort((a,b)=>a.localeCompare(b,"en"));
updateDb.close();
const updateBytes=readFileSync(updatedPath);
const hash=createHash("sha256").update(updateBytes).digest("hex");
const updated={...manifest,datasetVersion:"s"+manifest.schemaVersion+"-"+hash,database:{...manifest.database,size:updateBytes.length,sha256:hash}};
writeFileSync(join(root,"update/manifest.json"),JSON.stringify(updated));
writeFileSync(join(root,"index.html"),"<!doctype html><meta charset=utf-8><title>Private SQLite browser test</title>");
const walk=dir=>readdirSync(dir).flatMap(name=>{const p=join(dir,name);return statSync(p).isDirectory()?walk(p):[p];});
const shellMarkup=readFileSync(new URL("../../ffxiv-tools/index.html",import.meta.url),"utf8");
const panelStart=shellMarkup.indexOf('<section class="index-card" id="datasetPanel">');
const panelEnd=shellMarkup.indexOf("</section>",panelStart);
assert.ok(panelStart>=0&&panelEnd>panelStart);
writeFileSync(join(root,"panel.html"),"<!doctype html><meta charset=utf-8>"+shellMarkup.slice(panelStart,panelEnd+10)+'<script type="module">import {mountDatasetSettings} from "/ffxiv-tools/db-dev/dataset-settings.mjs";mountDatasetSettings({directory:"/update/"});</script>');
// Stage unmodified production FATE/Hunt pages with their real relative URLs.
const moduleAssets=["games/ffxiv-dresser.html","js/ffxiv-dresser.js","js/ffxiv-dresser-slots.js","games/ffxiv-housing.html","games/ffxiv-market.html","games/ffxiv-craft.html","games/ffxiv-finder.html","games/ffxiv-gear.html","games/ffxiv-collections.html","games/ffxiv-treasure.html","js/ffxiv-treasure-geometry.js","js/ffxiv-treasure-templates.js","js/ffxiv-treasure-matcher.js","js/ffxiv-treasure-live-baseline.js","js/ffxiv-treasure-title.js","js/ffxiv-treasure-diagnostic.js","js/ffxiv-treasure-rewards.js","js/ffxiv-treasure-links.js","js/ffxiv-treasure-trip.js","js/ffxiv-treasure.js","js/ffxiv-treasure-worker.js","games/ffxiv-vistas.html","games/ffxiv-gathering.html","games/ffxiv-duty.html","js/ffxiv-alarms.js","js/ffxiv-neko-sources.js?v=4","data/ffxiv-vistas.json","data/ffxiv-gathering.json","ffxiv-tools/data/duty-catalogue.json","games/ffxiv-fate.html","games/ffxiv-hunts.html","css/app.css","css/ffxiv-neko.css?v=13","js/ffxiv-neko-controls.js?v=7","js/app.js","js/ffxiv-search.js","js/ffxiv-indices.js","js/ffxiv-favorites.js","js/ffxiv-hunts-route.js","ffxiv-tools/data/fates.json","data/ffxiv-hunts.json"];
for(const url of moduleAssets){
 const path=url.split("?")[0],destination=join(root,path);
 mkdirSync(resolve(destination,".."),{recursive:true});
 cpSync(new URL("../../"+path,import.meta.url),destination);
}
writeFileSync(join(root,"dresser-probe.html"),'<!doctype html><meta charset=utf-8><title>Local Dresser runtime</title><script type="importmap">{"imports":{"three":"/ffxiv-tools/db-dev/vendor/dresser-runtime/three/build/three.module.js","three/addons/":"/ffxiv-tools/db-dev/vendor/dresser-runtime/three/examples/jsm/"}}</script>');
const assets=["/index.html","/panel.html","/dresser-probe.html",...moduleAssets.map(x=>"/"+x),...walk(join(root,"ffxiv-tools/db-dev")).filter(p=>!p.startsWith(join(root,"ffxiv-tools/db-dev/vendor")+sep)&&[".mjs",".js",".wasm"].includes(extname(p))).map(p=>"/"+relative(root,p).split(sep).join("/"))];
const productionSW=readFileSync(new URL("../../service-worker.js",import.meta.url),"utf8");
const runtimeCacheName=productionSW.match(/^const RUNTIME_CACHE=.*;$/m)?.[0];
const dresserCacheName=productionSW.match(/^const DRESSER_RUNTIME_CACHE=.*;$/m)?.[0];
assert.ok(dresserCacheName);
const routeStart=productionSW.indexOf("async function runtimeCachedResponse("),routeEnd=productionSW.indexOf('self.addEventListener("fetch"',routeStart);
assert.ok(runtimeCacheName&&routeStart>=0&&routeEnd>routeStart);
const runtimeRoute=productionSW.slice(routeStart,routeEnd);
const crossStart=productionSW.indexOf(" if(u.origin!==location.origin){"),crossEnd=productionSW.indexOf(' if(u.searchParams.has("refresh"))return;',crossStart);
assert.ok(crossStart>=0&&crossEnd>crossStart);
const crossRoute=productionSW.slice(crossStart,crossEnd);
writeFileSync(join(root,"service-worker.js"),'importScripts("./ffxiv-tools/db-dev/asset-pack-contract.js");\n'+runtimeCacheName+"\n"+dresserCacheName+"\n"+runtimeRoute+"\nconst assets="+JSON.stringify(assets)+";self.addEventListener('install',e=>e.waitUntil(caches.open('private-db-browser-test').then(c=>c.addAll(assets)).then(()=>self.skipWaiting())));self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET')return;"+crossRoute+"if(!u.searchParams.has('refresh'))e.respondWith((async()=>await runtimeCachedResponse(e.request,new URL('ffxiv-tools/db-dev/vendor/sqlite-wasm/',self.registration.scope))||await runtimeCachedResponse(e.request,new URL('ffxiv-tools/db-dev/vendor/dresser-runtime/',self.registration.scope),DRESSER_RUNTIME_CACHE)||await caches.match(e.request)||await fetch(e.request))());});");
const mime={".css":"text/css",".html":"text/html",".mjs":"text/javascript",".js":"text/javascript",".wasm":"application/wasm",".json":"application/json",".sqlite3":"application/octet-stream"};
const server=createServer((req,res)=>{
 try{
  const path=resolve(root,"."+decodeURIComponent(new URL(req.url,"http://127.0.0.1").pathname));
  if(!path.startsWith(root+sep)||!statSync(path).isFile()){res.writeHead(404).end();return;}
  res.writeHead(200,{"Content-Type":mime[extname(path)]||"application/octet-stream","Cache-Control":"no-store"}).end(readFileSync(path));
 }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port;
const report={status:"FAIL",checks:[],browser:"Chromium",productionOffline:false,runtime:{version:runtimeManifest.version,files:runtimeManifest.files.length,bytes:runtimeManifest.files.reduce((n,f)=>n+f.size,0)}};
let browser;
try{
 browser=await chromium.launch({headless:true});
 const context=await browser.newContext();
 const page=await context.newPage();
 page.setDefaultTimeout(180000);
 await page.goto(origin+"/index.html");
 await page.evaluate(async()=>{
  await navigator.serviceWorker.register("/service-worker.js");
  await navigator.serviceWorker.ready;
  if(!navigator.serviceWorker.controller)await new Promise(resolve=>navigator.serviceWorker.addEventListener("controllerchange",resolve,{once:true}));
 });
 // Legacy path is still usable before a local runtime or dataset is installed.
 await page.evaluate(()=>{window.FFXIVShell={};for(const name of ["fate","hunts"]){const f=document.createElement("iframe");f.id=name;f.src="/games/ffxiv-"+name+".html";document.body.append(f);}});
 const fateFrame=page.frameLocator("#fate"),huntFrame=page.frameLocator("#hunts");
 await fateFrame.locator("#catalogueSource").filter({hasText:"dotychczasowy indeks"}).waitFor();
 await huntFrame.locator("#catalogueSource").filter({hasText:"dotychczasowy indeks"}).waitFor();
 await fateFrame.locator("#groups summary").first().click();
 await fateFrame.locator("#groups .ffxiv-fav-heart").first().click();
 await huntFrame.locator("#list .h-track").first().click();
 const savedUserData=await page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).filter(k=>k.includes("favorite")||k.includes("hunts.tracked")).map(k=>[k,localStorage.getItem(k)])));
 assert.ok(Object.keys(savedUserData).some(k=>k.includes("favorite"))&&Object.keys(savedUserData).some(k=>k.includes("hunts.tracked")));
 await page.evaluate(()=>{document.querySelector("#fate").remove();document.querySelector("#hunts").remove();});
 report.checks.push({name:"production_fate_hunts_legacy_before_install",status:"PASS"});
 const prepared=await page.evaluate(async()=>{const {prepareRuntimeCache}=await import("/ffxiv-tools/db-dev/runtime-cache.mjs");return prepareRuntimeCache();});
 assert.equal(prepared.version,runtimeManifest.version);assert.equal(prepared.files,runtimeManifest.files.length);
 report.checks.push({name:"verified_runtime_cache",status:"PASS",...prepared});
 const initial=await page.evaluate(async()=>{
  const {createDatasetClient}=await import("/ffxiv-tools/db-dev/client.mjs");
  const {readFateCatalogue}=await import("/ffxiv-tools/db-dev/fate-adapter.mjs");
  const c=createDatasetClient({timeoutMs:180000});
  try{
   if(await c.status()!==null)throw Error("Expected clean storage");
   const {createPackageInstaller}=await import("/ffxiv-tools/db-dev/package-installer.mjs");
   const installer=createPackageInstaller({client:c,directory:"/dataset/"});
   const phases=[];
   const result=await installer.install({onProgress:p=>{if(phases.at(-1)!==p.phase)phases.push(p.phase);}});
   if(result.status!=="installed"||phases.join(",")!=="manifest,download,verify,install,complete")throw Error("Unexpected install phases");
   const installed=result.dataset;
   if((await installer.install()).status!=="current")throw Error("Unnecessary dataset update");
   const m=await (await fetch("/dataset/manifest.json")).json();
   const bytes=new Uint8Array(await (await fetch("/dataset/game.sqlite3")).arrayBuffer());
   const fates=await readFateCatalogue(c);
   const corrupt=bytes.slice();corrupt[100]^=1;
   let rejected=false;try{await c.install(m,corrupt);}catch(e){rejected=/checksum/.test(e.message);}
   if(!rejected)throw Error("Corrupt database not rejected");
   if((await c.status()).datasetVersion!==m.datasetVersion)throw Error("Active dataset changed");
   return {installed,rows:fates.data.rows.length,unknownZones:fates.data.rows.filter(r=>r.zone===null).length};
  }finally{c.close();}
 });
 assert.equal(initial.installed.datasetVersion,manifest.datasetVersion);
 assert.equal(initial.rows,1712);
 report.checks.push({name:"full_install_and_fate_reads",...initial},{name:"corruption_rejected",status:"PASS"});
 // Independent worker and tab use the same persistent origin storage.
 const second=await context.newPage();
 await second.goto(origin+"/index.html");
 const update=await second.evaluate(async()=>{
  const {createDatasetClient}=await import("/ffxiv-tools/db-dev/client.mjs");
  const c=createDatasetClient({timeoutMs:180000});
  try{
   const before=await c.status();
   const {createPackageInstaller}=await import("/ffxiv-tools/db-dev/package-installer.mjs");
   const result=await createPackageInstaller({client:c,directory:"/update/"}).install();
   if(result.status!=="installed")throw Error("Expected dataset update");
   const after=result.dataset;
   const rollback=await c.rollback();
   return {before,after,rollback};
  }finally{c.close();}
 });
 assert.equal(update.before.datasetVersion,manifest.datasetVersion);
 assert.equal(update.after.datasetVersion,updated.datasetVersion);
 assert.equal(update.rollback.datasetVersion,manifest.datasetVersion);
 report.checks.push({name:"independent_tab_update_and_rollback",status:"PASS"});
 await second.close();
 const preparedDresser=await page.evaluate(async()=>{const {prepareDresserRuntime}=await import("/ffxiv-tools/db-dev/dresser-runtime.mjs");return prepareDresserRuntime();});
 assert.equal(preparedDresser.version,dresserRuntime.version);
 await context.setOffline(true);
 await page.reload({waitUntil:"load"});
 const offlineRuntime=await page.evaluate(async()=>{const {prepareRuntimeCache}=await import("/ffxiv-tools/db-dev/runtime-cache.mjs");return prepareRuntimeCache();});
 assert.deepEqual(offlineRuntime,prepared);
 const offline=await page.evaluate(async craftId=>{
  const {createDatasetClient}=await import("/ffxiv-tools/db-dev/client.mjs");
  const {readFateCatalogue}=await import("/ffxiv-tools/db-dev/fate-adapter.mjs");
  const c=createDatasetClient({timeoutMs:180000});
  try{
   const status=await c.status(),fates=await readFateCatalogue(c);
   const {readHuntCatalogue}=await import("/ffxiv-tools/db-dev/hunt-adapter.mjs");
   const {readVistaCatalogue,readGatheringCatalogue,readDutyCatalogue,readTreasureCatalogues,readGearCatalogue,readBlueAndArmoire}=await import("/ffxiv-tools/db-dev/static-adapters.mjs");
   const hunts=await readHuntCatalogue(c),vistas=await readVistaCatalogue(c),gathering=await readGatheringCatalogue(c),duty=await readDutyCatalogue(c),treasure=await readTreasureCatalogues(c),gear=await readGearCatalogue(c);
   const {readCollections}=await import("/ffxiv-tools/db-dev/collections-adapter.mjs");
   const collections=await readCollections(c);
   const {createFinderSession}=await import("/ffxiv-tools/db-dev/finder-adapter.mjs");
   const finder=await createFinderSession(c),finderItem=await finder.item(2),finderExtract=await finder.extracts(2);
   const finderName=await finder.reference("Item",2);
   if(finderItem.fields.Name!==finderName||!finderExtract.sources.length)throw Error("Offline Finder mismatch");
   const {createCraftSession}=await import("/ffxiv-tools/db-dev/craft-adapter.mjs");
   const craft=await createCraftSession(c),craftSource=await craft.source(craftId),craftMeta=await craft.metadata(craftId);
   const craftData={types:[...craftSource.types],recipes:craftSource.recipes,metadata:craftMeta};
   const {blue,armoire}=await readBlueAndArmoire(c);
   const digest=async rows=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(rows)))),b=>b.toString(16).padStart(2,"0")).join("");
   const blueDigest=await digest(blue),armoireDigest=await digest(armoire);
   const {createHousingSession}=await import("/ffxiv-tools/db-dev/housing-adapter.mjs");
   const housing=await createHousingSession(c),housingRows=await housing.catalogue();
   const housingDigest=await digest(housingRows);
   const {createMarketSession}=await import("/ffxiv-tools/db-dev/market-adapter.mjs");
   const market=await createMarketSession(c),marketData={rows:await market.search({category:"weapons",sub:"tank"}),topology:await market.topology()};
   const marketDigest=await digest(marketData);
   if(JSON.stringify(await housing.item(housingRows[0].row_id))!==JSON.stringify(housingRows[0]))throw Error("Offline Housing item mismatch");
   const items=await c.query("itemSearch",{search:"Iron",limit:10},status.datasetVersion);
   return {version:status.datasetVersion,fates:fates.data.rows.length,items:items.rows.length,
     hunts:hunts.data.entries.length,huntPoints:hunts.data.entries.reduce((n,r)=>n+r.points.length,0),
     vistas:Object.values(vistas.data.groups).flat().length,gatheringNodes:gathering.data.nodes.length,gatheringItems:Object.keys(gathering.data.items).length,duties:duty.data.rows.length,dutyItems:Object.keys(duty.data.items).length,dutyDetails:Object.keys(duty.data.details).length,treasureSpots:treasure.index.spots.length,treasureMaps:treasure.index.maps.length,treasureItems:Object.keys(treasure.catalogue.items).length,treasureDungeons:treasure.dungeon.dungeons.length,gearSets:Object.keys(gear.data.sets).length,gearItems:Object.keys(gear.data.items).length,gearLinks:Object.values(gear.data.items).reduce((n,r)=>n+r.length,0),collections:Object.fromEntries(Object.entries(collections.catalogue).map(([k,v])=>[k,v.length])),marketable:collections.marketable.length,finderSources:finderExtract.sources.length,blue:blue.length,armoire:armoire.length,blueDigest,armoireDigest,craftData,housingCount:housingRows.length,housingDigest,marketDigest};
  }finally{c.close();}
 },craftId);
 assert.equal(offline.version,manifest.datasetVersion);
 assert.equal(offline.fates,1712);
 assert.ok(offline.items>0);
 assert.equal(offline.hunts,1079);
 assert.equal(offline.huntPoints,26474);
 assert.equal(offline.vistas,340);
 assert.equal(offline.gatheringNodes,592);
 assert.equal(offline.gatheringItems,1127);
 assert.equal(offline.duties,669);
 assert.equal(offline.dutyItems,7015);
 assert.equal(offline.dutyDetails,418);
 assert.equal(offline.treasureSpots,1005);
 assert.equal(offline.treasureMaps,46);
 assert.equal(offline.treasureItems,27);
 assert.equal(offline.treasureDungeons,10);
 assert.equal(offline.gearSets,2485);
 assert.equal(offline.gearItems,10914);
 assert.equal(offline.gearLinks,11114);
 assert.equal(Object.keys(offline.collections).length,5);
 assert.ok(Object.values(offline.collections).every(n=>n>0));
 assert.ok(offline.marketable>0);
 assert.ok(offline.finderSources>0);
 assert.equal(offline.blue,expectedBlue.length);
 assert.equal(offline.armoire,expectedCabinet.length);
 assert.equal(offline.blueDigest,catalogueDigest(expectedBlue));
 assert.equal(offline.armoireDigest,catalogueDigest(expectedCabinet));
 assert.equal(offline.housingCount,expectedHousing.length);
 assert.equal(offline.housingDigest,catalogueDigest(expectedHousing));
 assert.equal(offline.marketDigest,catalogueDigest(expectedMarket));
 assert.deepEqual(JSON.parse(JSON.stringify(offline.craftData)),JSON.parse(JSON.stringify(expectedCraft)));
 const {craftData,...offlineSummary}=offline;
 report.checks.push({name:"offline_reload_local_wasm_and_persistent_opfs",...offlineSummary,craft:{itemId:craftId,recipes:craftData.recipes.length,sourceTypes:craftData.types.length}});
 const shared=await page.evaluate(async()=>{
  const {attachDatasetService}=await import("/ffxiv-tools/db-dev/dataset-service.mjs");
  const owner=attachDatasetService(window),frames=[];
  try{
   for(let i=0;i<2;i++){
    const frame=document.createElement("iframe");frames.push(frame);
    await new Promise((resolve,reject)=>{frame.onload=resolve;frame.onerror=reject;frame.src="/index.html";document.body.append(frame);});
   }
   const access=await Promise.all(frames.map(f=>f.contentWindow.eval('(async()=>{const {resolveDatasetAccess}=await import("/ffxiv-tools/db-dev/dataset-service.mjs");return resolveDatasetAccess(window);})()')));
   if(access[0].reader!==access[1].reader||access[0].reader.install!==undefined)throw Error("Shared reader mismatch");
   const status=await access[0].reader.status();
   const fates=await access[0].reader.query("fateCatalogue",{limit:5},status.datasetVersion);
   access[0].close();
   const items=await access[1].reader.query("itemSearch",{search:"Iron",limit:5},status.datasetVersion);
   let rejected=false;try{await access[1].reader.query("itemSearch",{},"obsolete");}catch(e){rejected=/Dataset changed/.test(e.message);}
   if(!rejected)throw Error("Stale module query accepted");
   return {version:status.datasetVersion,fates:fates.rows.length,items:items.rows.length};
  }finally{for(const frame of frames)frame.remove();owner.detach();}
 });
 assert.equal(shared.version,manifest.datasetVersion);
 assert.equal(shared.fates,5);assert.ok(shared.items>0);
 report.checks.push({name:"shared_shell_reader_two_iframes_offline",status:"PASS",...shared});
 // Real module scripts and markup, using the same read facade as the live shell.
 await page.evaluate(async()=>{
  const {attachDatasetService}=await import("/ffxiv-tools/db-dev/dataset-service.mjs");
  window.testDatasetOwner=attachDatasetService(window);window.FFXIVShell={};
  for(const name of ["fate","hunts"]){const f=document.createElement("iframe");f.id=name;f.src="/games/ffxiv-"+name+".html";document.body.append(f);}
 });
 await fateFrame.locator("#catalogueSource").filter({hasText:"lokalna baza SQLite"}).waitFor();
 await huntFrame.locator("#catalogueSource").filter({hasText:"lokalna baza SQLite"}).waitFor();
 await huntFrame.locator("#list .h-title").first().waitFor();
 await fateFrame.locator("#groups summary").first().waitFor();
 assert.equal(await huntFrame.locator("#trackedCount").textContent(),"1");
 const afterUserData=await page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),Object.keys(savedUserData));
 assert.deepEqual(afterUserData,savedUserData);
 await page.evaluate(()=>{document.querySelector("#fate").remove();document.querySelector("#hunts").remove();window.testDatasetOwner.detach();delete window.testDatasetOwner;});
 report.checks.push({name:"production_fate_hunts_sqlite_offline_preserve_user_data",status:"PASS"});
 await page.evaluate(async()=>{
  const {attachDatasetService}=await import("/ffxiv-tools/db-dev/dataset-service.mjs");
  window.testDatasetOwner=attachDatasetService(window);window.FFXIVShell={};window.FFXIVVistaAlarms={remove(){},toggle(){}};
  localStorage.setItem("patolusia.ffxivVistas.expansion.v1","arr");
  for(const name of ["vistas","gathering","duty"]){const f=document.createElement("iframe");f.id=name;f.src="/games/ffxiv-"+name+".html";document.body.append(f);}
 });
 const vistasFrame=page.frameLocator("#vistas"),gatheringFrame=page.frameLocator("#gathering"),dutyFrame=page.frameLocator("#duty");
 for(const frame of [vistasFrame,gatheringFrame,dutyFrame])await frame.locator("#catalogueSource").filter({hasText:"lokalna baza SQLite"}).waitFor();
 await vistasFrame.locator(".vista-row").first().waitFor();
 assert.equal(await vistasFrame.locator(".vista-row").count(),80);
 await vistasFrame.locator(".vista-row input[type=checkbox]").first().check();
 assert.equal(await vistasFrame.locator("#count").textContent(),"1 / 80");
 await gatheringFrame.locator("#list .g-row").first().waitFor();
 await dutyFrame.locator("#results .duty-result").first().click();
 await dutyFrame.locator("#detail h1").waitFor();
 await dutyFrame.locator("#detail .duty-heart").click();
 const savedStatic=await page.evaluate(()=>({vistas:localStorage.getItem("patolusia.ffxivVistas.completed.v1"),duty:localStorage.getItem("patolusia.duty.favorites.v1")}));
 assert.equal(JSON.parse(savedStatic.vistas).length,1);assert.equal(JSON.parse(savedStatic.duty).length,1);
 await page.evaluate(()=>{for(const name of ["vistas","gathering","duty"])document.getElementById(name).contentWindow.location.reload();});
 await vistasFrame.locator("#catalogueSource").filter({hasText:"lokalna baza SQLite"}).waitFor();
 assert.equal(await vistasFrame.locator("#count").textContent(),"1 / 80");
 assert.deepEqual(await page.evaluate(()=>({vistas:localStorage.getItem("patolusia.ffxivVistas.completed.v1"),duty:localStorage.getItem("patolusia.duty.favorites.v1")})),savedStatic);
 await page.evaluate(()=>{for(const name of ["vistas","gathering","duty"])document.getElementById(name).remove();window.testDatasetOwner.detach();delete window.testDatasetOwner;});
 report.checks.push({name:"production_vistas_gathering_duty_sqlite_offline_preserve_user_data",status:"PASS"});
 // Actual collection, treasure and gear catalogue pages; no external image packs.
 await page.evaluate(async()=>{
  const {attachDatasetService}=await import("/ffxiv-tools/db-dev/dataset-service.mjs");
  window.testDatasetOwner=attachDatasetService(window);window.FFXIVShell={changed(){},gearView(){},collectionsView(){},searchChanged(){}};
  for(const name of ["gear","collections","treasure"]){const f=document.createElement("iframe");f.id=name;f.src="/games/ffxiv-"+name+".html";document.body.append(f);}
 });
 const gearFrame=page.frameLocator("#gear"),collectionsFrame=page.frameLocator("#collections"),treasureFrame=page.frameLocator("#treasure");
 for(const frame of [gearFrame,collectionsFrame,treasureFrame])await frame.locator("#catalogueSource").filter({hasText:"lokalna baza SQLite"}).waitFor();
 assert.equal(await collectionsFrame.locator("#categoryList .category").count(),5);
 await collectionsFrame.locator("#categoryList .category").first().click();
 await collectionsFrame.locator("#items .item input[type=checkbox]").first().check();
 const savedCollection=await page.evaluate(()=>localStorage.getItem("patolusia.ffxivCollections.state.v1"));
 assert.ok(savedCollection);
 await treasureFrame.locator("#templateLoading").waitFor({state:"hidden"});
 await treasureFrame.locator('[data-tab="catalog"]').click();
 assert.equal(await treasureFrame.locator("#catalog .catalog-item").count(),27);
 await treasureFrame.locator("#catalog .ffxiv-fav-heart").first().click();
 const savedTreasure=await page.evaluate(()=>localStorage.getItem("patolusia.treasure.favorites.v1"));
 assert.equal(JSON.parse(savedTreasure).length,1);
 await treasureFrame.locator('[data-tab="dungeons"]').click();
 await treasureFrame.locator("#dungeonList").waitFor();
 assert.ok((await treasureFrame.locator("#dungeonList").textContent()).trim().length>0);
 await page.evaluate(()=>{for(const name of ["collections","treasure"])document.getElementById(name).contentWindow.location.reload();});
 await collectionsFrame.locator("#catalogueSource").filter({hasText:"lokalna baza SQLite"}).waitFor();
 await treasureFrame.locator("#catalogueSource").filter({hasText:"lokalna baza SQLite"}).waitFor();
 assert.deepEqual(await page.evaluate(()=>[localStorage.getItem("patolusia.ffxivCollections.state.v1"),localStorage.getItem("patolusia.treasure.favorites.v1")]),[savedCollection,savedTreasure]);
 await page.evaluate(()=>{for(const name of ["gear","collections","treasure"])document.getElementById(name).remove();window.testDatasetOwner.detach();delete window.testDatasetOwner;});
 report.checks.push({name:"production_gear_sets_collections_treasure_sqlite_offline",status:"PASS"});
 // Actual Item Finder and Gear search, with the network disabled.
 await page.evaluate(async()=>{
  const {attachDatasetService}=await import("/ffxiv-tools/db-dev/dataset-service.mjs");
  window.testDatasetOwner=attachDatasetService(window);window.FFXIVShell={changed(){},gearView(){},searchChanged(){}};
  for(const name of ["finder","gear"]){const f=document.createElement("iframe");f.id=name;f.src="/games/ffxiv-"+name+".html";document.body.append(f);}
 });
 const finderUI=page.frameLocator("#finder"),gearUI=page.frameLocator("#gear");
 await finderUI.locator("#query").fill("Iron");
 await finderUI.locator("#query").press("Enter");
 await finderUI.locator("#catalogueSource").filter({hasText:"lokalna baza SQLite"}).waitFor();
 await finderUI.locator("#results .if-result").first().click();
 await finderUI.locator("#itemDetails[open]").waitFor();
 assert.ok((await finderUI.locator("#itemName").textContent()).toLowerCase().includes("iron"));
 await gearUI.locator("#catalogueSource").filter({hasText:"lokalna baza SQLite"}).waitFor();
 await gearUI.locator("#category").selectOption("head");
 await gearUI.locator("#dye").selectOption("yes");
 await gearUI.locator("#searchBtn").click();
 await gearUI.locator("#results .housing-item").first().waitFor();
 const equipmentCards=await gearUI.locator("#results .housing-item").allTextContents();
 assert.ok(equipmentCards.every(t=>/Barwienie: [1-9]/.test(t)));
 await page.evaluate(()=>{for(const name of ["finder","gear"])document.getElementById(name).remove();window.testDatasetOwner.detach();delete window.testDatasetOwner;});
 report.checks.push({name:"production_finder_and_gear_search_sqlite_offline",status:"PASS"});
 // Actual Housing, Craft and Market pages with external requests disabled.
 await page.evaluate(async()=>{
  const {attachDatasetService}=await import("/ffxiv-tools/db-dev/dataset-service.mjs");
  window.testDatasetOwner=attachDatasetService(window);window.FFXIVShell={changed(){},housingView(){},gearView(){},searchChanged(){}};
  for(const name of ["housing","market","craft"]){const f=document.createElement("iframe");f.id=name;f.src="/games/ffxiv-"+name+".html";document.body.append(f);}
 });
 const housingUI=page.frameLocator("#housing"),marketUI=page.frameLocator("#market"),craftUI=page.frameLocator("#craft");
 await housingUI.locator("#query").fill("chair");
 await housingUI.locator("#searchBtn").click();
 await housingUI.locator("#catalogueSource").filter({hasText:"lokalna baza SQLite"}).waitFor();
 await housingUI.locator("#results .housing-item").first().waitFor();
 // Wait for the initial topology operation, then compare the real DOM to the native SQLite page.
 await page.waitForFunction(()=>!!document.querySelector("#market")?.contentWindow?.ffxivModule?.ready);
 await page.evaluate(()=>document.querySelector("#market").contentWindow.ffxivModule.ready);
 await marketUI.locator("#query").fill("Iron Ore");
 await marketUI.locator("#searchBtn").click();
 try{
  await marketUI.locator("#catalogueSource").filter({hasText:"lokalna baza SQLite"}).waitFor({timeout:60000});
  await page.waitForFunction(()=>{const d=document.querySelector("#market").contentDocument;return !d.querySelector("#searchBtn").disabled;},null,{timeout:60000});
  assert.deepEqual(await marketUI.locator("#matches .pick-name").allTextContents(),expectedIronNames,"Market UI results differ from native SQLite");
  await marketUI.locator("#matches .pick-name").filter({hasText:/^Iron Ore$/}).first().click({timeout:30000});
 }catch(e){
  const diagnostics=await page.evaluate(()=>{const d=document.querySelector("#market").contentDocument;return {status:d.querySelector("#searchStatus").textContent,source:d.querySelector("#catalogueSource").textContent,results:[...d.querySelectorAll("#matches .pick-name")].map(x=>x.textContent),worldStatus:d.querySelector("#worldStatus").textContent};});
  throw Error("Market offline search regression: "+JSON.stringify(diagnostics),{cause:e});
 }
 await marketUI.locator("#priceStatus").filter({hasText:"niedostępne offline"}).waitFor();
 await craftUI.locator("#query").fill("Iron");
 await craftUI.locator("#searchBtn").click();
 await craftUI.locator("#catalogueSource").filter({hasText:"lokalna baza SQLite"}).waitFor();
 await craftUI.locator("#matches .pick").first().waitFor();
 await page.evaluate(async id=>{
  const w=document.querySelector("#craft").contentWindow;
  const {createFinderSession}=await import("/ffxiv-tools/db-dev/finder-adapter.mjs");
  const session=await createFinderSession(window.FFXIVDataset.reader);
  await w.ffxivModule.openItem(await session.item(id));
 },craftId);
 await craftUI.locator("#priceStatus").filter({hasText:"Ceny niedostępne offline"}).waitFor();
 await craftUI.locator("#listRows .planner-row").first().waitFor();
 await page.evaluate(()=>{for(const name of ["housing","market","craft"])document.getElementById(name).remove();window.testDatasetOwner.detach();delete window.testDatasetOwner;});
 report.checks.push({name:"production_housing_craft_market_sqlite_offline",status:"PASS"});
 const panel=await context.newPage();
 await panel.goto(origin+"/panel.html");
 await panel.locator("#datasetCheck").click();
 await panel.waitForFunction(v=>document.querySelector("#datasetVersion").textContent===v&&document.querySelector("#datasetInstall").disabled===false,manifest.datasetVersion);
 await context.setOffline(false);
 await panel.locator("#datasetInstall").click();
 await panel.waitForFunction(v=>document.querySelector("#datasetVersion").textContent===v&&document.querySelector("#datasetInstall").disabled===false,updated.datasetVersion);
 await panel.locator("#datasetRollback").click();
 await panel.waitForFunction(v=>document.querySelector("#datasetVersion").textContent===v&&document.querySelector("#datasetInstall").disabled===false,manifest.datasetVersion);
 await context.setOffline(true);
 await panel.reload({waitUntil:"load"});
 await panel.locator("#datasetCheck").click();
 await panel.waitForFunction(v=>document.querySelector("#datasetVersion").textContent===v&&document.querySelector("#datasetInstall").disabled===false,manifest.datasetVersion);
 // Both package files are selected with the browser offline.
 await panel.locator("#datasetLocalFiles").setInputFiles([join(root,"update/manifest.json"),join(root,"update/game.sqlite3")]);
 await panel.waitForFunction(v=>document.querySelector("#datasetVersion").textContent===v&&!document.querySelector("#datasetLocalFiles").disabled,updated.datasetVersion,{timeout:180000});
 assert.equal(await panel.evaluate(()=>localStorage.getItem("patolusia.ffxivTools.sqliteActive.v1")),"1");
 await panel.locator("#datasetRollback").click();
 await panel.waitForFunction(v=>document.querySelector("#datasetVersion").textContent===v&&!document.querySelector("#datasetLocalFiles").disabled,manifest.datasetVersion);
 await panel.close();
 report.checks.push({name:"shell_database_panel_install_rollback_offline_status",status:"PASS"},{name:"private_dataset_file_import_offline",status:"PASS"});
 // Generated test PNG only: no game asset is published or transferred.
 const imagePack=await page.evaluate(async()=>{
  const {createAssetPackStore}=await import("/ffxiv-tools/db-dev/asset-pack.mjs");
  const canvas=document.createElement("canvas");canvas.width=2;canvas.height=2;
  const g=canvas.getContext("2d");g.fillStyle="#aabbcc";g.fillRect(0,0,2,2);
  const png=await new Promise(r=>canvas.toBlob(r,"image/png"));
  const bytes=new Uint8Array(await png.arrayBuffer()),sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
  const url="https://v2.xivapi.com/api/asset?format=png&path=ui%2Ficon%2F000000%2F000058.tex";
  const map="https://v2.xivapi.com/api/asset/map/test/00";
  const store=createAssetPackStore();
  const photos={housing:"https://en.ff14housing.com/images/pic/abcdef12345_img1.jpg",gear:"https://www.ffxivcollection.com/wp-content/uploads/images/patch-3/装備/写真.jpg",collections:"https://ffxivcollect.com/images/icons/mounts/1.png"};
  for(const [kind,u] of [["icons",url],["maps",map],...Object.entries(photos)]){
   const header=new TextEncoder().encode(JSON.stringify({schema:1,kind,entries:[{url:u,size:bytes.length,mime:"image/png",sha256}]})),prefix=new Uint8Array(4);new DataView(prefix.buffer).setUint32(0,header.length,true);
   const result=await store.install(new Blob([prefix,header,bytes]));if(!result.complete)throw Error("Incomplete image pack");
  }
  return {url,map,sha256,photos};
 });
 await page.reload({waitUntil:"load"});
 const loaded=await page.evaluate(async({url,map,sha256,photos})=>{
  const img=new Image();img.src=url.replace("?format=png&path=","?path=")+"&format=png";await img.decode();
  const r=await fetch(map,{mode:"cors"}),bytes=await r.arrayBuffer();
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
  if(hash!==sha256)throw Error("Map image bytes mismatch");
  const {createAssetPackStore}=await import("/ffxiv-tools/db-dev/asset-pack.mjs");
  const store=createAssetPackStore(),icons=await store.status("icons"),maps=await store.status("maps");
  if(!icons.complete||!maps.complete)throw Error("Image pack missing after reload");
  const photoCounts={};
  for(const [kind,u] of Object.entries(photos)){
   const photo=new Image();photo.src=u;await photo.decode();
   if(photo.naturalWidth!==2||photo.naturalHeight!==2)throw Error("Invalid offline photo");
   const installed=await store.status(kind);if(!installed?.complete)throw Error("Missing photo pack "+kind);
   photoCounts[kind]=installed.count;
  }
  return {width:img.naturalWidth,height:img.naturalHeight,icons:icons.count,maps:maps.count,...photoCounts};
 },imagePack);
 assert.deepEqual(loaded,{width:2,height:2,icons:1,maps:1,housing:1,gear:1,collections:1});
 report.checks.push({name:"private_image_packs_offline_reload",status:"PASS",...loaded});
 const diagnostics=await page.evaluate(async url=>{
  const {readAssetDiagnostics}=await import("/ffxiv-tools/db-dev/asset-pack-settings.mjs");
  const before=await readAssetDiagnostics();
  const response=await fetch(url,{cache:"no-store"});
  if(!response.ok)throw Error("Local icon unavailable");
  await response.arrayBuffer();
  const after=await readAssetDiagnostics();
  if(after.started!==before.started||after.counts.icons.local!==before.counts.icons.local+1||after.counts.icons.fallback!==before.counts.icons.fallback)throw Error("Icon source diagnostic mismatch");
  const missing=url.replace("000058.tex","000099.tex");
  try{await fetch(missing,{cache:"no-store"});}catch{}
  const final=await readAssetDiagnostics();
  if(final.started!==after.started||final.counts.icons.fallback!==after.counts.icons.fallback+1||final.counts.icons.failed!==after.counts.icons.failed+1)throw Error("Missing icon diagnostic mismatch");
  return {local:after.counts.icons.local-before.counts.icons.local,fallback:final.counts.icons.fallback-after.counts.icons.fallback,failed:final.counts.icons.failed-after.counts.icons.failed};
 },imagePack.url);
 assert.deepEqual(diagnostics,{local:1,fallback:1,failed:1});
 report.checks.push({name:"actual_asset_route_diagnostics",status:"PASS",...diagnostics});
 const multipart=await page.evaluate(async()=>{
  const {createAssetPackStore}=await import("/ffxiv-tools/db-dev/asset-pack.mjs");
  const store=createAssetPackStore(),old=await store.status("icons"),C=globalThis.FFXIVOfflineAssets;
  const canvas=document.createElement("canvas");canvas.width=3;canvas.height=3;
  const g=canvas.getContext("2d");g.fillStyle="#445566";g.fillRect(0,0,3,3);
  const bytes=new Uint8Array(await (await new Promise(r=>canvas.toBlob(r,"image/png"))).arrayBuffer());
  const digest=async v=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",v)),x=>x.toString(16).padStart(2,"0")).join("");
  const sha256=await digest(bytes);
  const urls=[58,59].map(n=>C.key("https://v2.xivapi.com/api/asset?format=png&path=ui/icon/000000/"+String(n).padStart(6,"0")+".tex").url);
  const entries=urls.map(url=>({url,size:bytes.length,sha256,mime:"image/png"}));
  const setId=await digest(new TextEncoder().encode(JSON.stringify({kind:"icons",entries})));
  const parts=entries.map((entry,i)=>{
   const header=new TextEncoder().encode(JSON.stringify({schema:2,kind:"icons",entries:[entry],part:{setId,index:i+1,count:2}}));
   const prefix=new Uint8Array(4);new DataView(prefix.buffer).setUint32(0,header.length,true);return new Blob([prefix,header,bytes]);
  });
  let rejected=false;try{await store.installParts([parts[0]]);}catch{rejected=true;}
  if(!rejected||(await store.status("icons")).version!==old.version)throw Error("Incomplete set changed active package");
  const active=await store.installParts(parts.slice().reverse());
  if(active.backend!=="ffpack-opfs-v1"||active.parts.length!==2)throw Error("Original containers not installed");
  const dir=await (await navigator.storage.getDirectory()).getDirectoryHandle(C.packDirectory("icons",active.version));
  for(let i=0;i<parts.length;i++){
   const file=await (await dir.getFileHandle(C.partName(i))).getFile();
   if(await digest(await file.arrayBuffer())!==await digest(await parts[i].arrayBuffer()))throw Error("Stored container differs from original");
  }
  if((await (await caches.open(C.cacheName("icons",active.version))).keys()).length!==1)throw Error("Unexpected per-image cache writes");
  async function width(url){const response=await fetch(url,{cache:"no-store"}),object=URL.createObjectURL(await response.blob());try{const img=new Image();img.src=object;await img.decode();return img.naturalWidth;}finally{URL.revokeObjectURL(object);}}
  for(const url of urls)if(await width(url)!==3)throw Error("Wrong installed multipart asset");
  if((await store.rollback("icons")).version!==old.version)throw Error("Rollback failed");
  if(await width(urls[0])!==2)throw Error("Wrong restored image");
  return {count:active.count,parts:parts.length,incompleteRejected:rejected,rollback:true};
 });
 assert.deepEqual(multipart,{count:2,parts:2,incompleteRejected:true,rollback:true});
 report.checks.push({name:"private_multipart_image_pack_atomic_offline",status:"PASS",...multipart});
 const dresser=await context.newPage();
 await dresser.goto(origin+"/dresser-probe.html");
 const engine=await dresser.evaluate(async()=>{
  const T=await import("three"),{GLTFLoader}=await import("three/addons/loaders/GLTFLoader.js"),{OrbitControls}=await import("three/addons/controls/OrbitControls.js");
  // A generated triangle; no game model or external resources.
  const positions=new Float32Array([0,0,0,1,0,0,0,1,0]);
  const model={asset:{version:"2.0"},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0}}]}],buffers:[{byteLength:positions.byteLength}],bufferViews:[{buffer:0,byteOffset:0,byteLength:positions.byteLength,target:34962}],accessors:[{bufferView:0,componentType:5126,count:3,type:"VEC3",min:[0,0,0],max:[1,1,0]}]};
  const raw=new TextEncoder().encode(JSON.stringify(model)),jsonSize=Math.ceil(raw.length/4)*4,total=12+8+jsonSize+8+positions.byteLength,bytes=new Uint8Array(total),view=new DataView(bytes.buffer);
  view.setUint32(0,0x46546c67,true);view.setUint32(4,2,true);view.setUint32(8,total,true);view.setUint32(12,jsonSize,true);view.setUint32(16,0x4e4f534a,true);bytes.fill(32,20,20+jsonSize);bytes.set(raw,20);view.setUint32(20+jsonSize,positions.byteLength,true);view.setUint32(24+jsonSize,0x004e4942,true);bytes.set(new Uint8Array(positions.buffer),28+jsonSize);
  const gltf=await new GLTFLoader().parseAsync(bytes.buffer,"");
  const mesh=gltf.scene.children[0];if(!mesh?.isMesh||mesh.geometry.attributes.position.count!==3)throw Error("Local GLB parse failed");
  const renderer=new T.WebGLRenderer({antialias:false});renderer.setSize(32,32);document.body.append(renderer.domElement);
  const camera=new T.PerspectiveCamera(45,1,.1,10);camera.position.set(.5,.5,3);
  const controls=new OrbitControls(camera,renderer.domElement);controls.target.set(.5,.5,0);controls.update();renderer.render(gltf.scene,camera);
  const calls=renderer.info.render.calls;controls.dispose();renderer.dispose();renderer.domElement.remove();
  await import("/ffxiv-tools/db-dev/vendor/dresser-runtime/model-viewer/dist/model-viewer.min.js");await customElements.whenDefined("model-viewer");
  return {revision:T.REVISION,vertices:mesh.geometry.attributes.position.count,drawCalls:calls,viewer:!!customElements.get("model-viewer"),fixture:Array.from(bytes)};
 });
 assert.equal(engine.revision,"179");assert.equal(engine.vertices,3);assert.ok(engine.drawCalls>0&&engine.viewer);
 await dresser.close();
 const {fixture,...engineReport}=engine;
 report.checks.push({name:"local_dresser_runtime_offline_glb_render",status:"PASS",...engineReport,version:dresserRuntime.version});
 // Model-independent outfit UI is required even while 3D assets are in development.
 const outfit=await context.newPage();
 await outfit.goto(origin+"/games/ffxiv-dresser.html");
 await outfit.locator("#previewEmpty").filter({hasText:"Podgląd 3D w przygotowaniu"}).waitFor();
 await outfit.locator('[data-slot="body"]').click();
 const firstBody=outfit.locator("#gearSearchResults .gear-choice").first();
 await firstBody.waitFor({timeout:60000});
 const bodyId=Number(await firstBody.getAttribute("data-item-id")),bodyName=await firstBody.locator("strong").textContent();
 await firstBody.click();
 assert.ok((await outfit.locator('[data-slot="body"]').textContent()).includes(bodyName));
 assert.equal(await outfit.locator("#outfitCount").textContent(),"1 / 12 slotów");
 await outfit.reload({waitUntil:"load"});
 await outfit.locator('[data-slot="body"]').filter({hasText:bodyName}).waitFor({timeout:30000});
 const savedOutfit=await outfit.evaluate(()=>JSON.parse(localStorage.getItem("ffxiv-dresser-draft-v1")));
 assert.equal(savedOutfit.equipment.body.id,bodyId);
 await outfit.locator('[data-slot="body"]').click();
 await outfit.locator("#remove").click();
 assert.equal(await outfit.locator("#outfitCount").textContent(),"0 / 12 slotów");
 await outfit.close();
 report.checks.push({name:"dresser_outfit_catalogue_offline_without_models",status:"PASS"});
 if(process.env.FFXIV_DRESSER_UI_TEST==="1"){
 const ui=await context.newPage();
 await ui.goto(origin+"/games/ffxiv-dresser.html");
 await ui.locator("#engineStatus").filter({hasText:"Silnik lokalny gotowy"}).waitFor({timeout:30000});
 const sample=Buffer.from(fixture);
 await ui.locator("#previewFile").setInputFiles({name:"offline-triangle.glb",mimeType:"model/gltf-binary",buffer:sample});
 await ui.locator("#previewStatus").filter({hasText:"model lokalny"}).waitFor({timeout:60000});
 assert.equal(await ui.locator("#rotateRight").isEnabled(),true);
 await ui.locator("#rotateRight").click();
 await ui.locator("#slotTab").click();
 await ui.locator("#slotFiles").setInputFiles(["keeper-base.glb",...["body","hands","legs","feet"].map(x=>"keeper-"+x+"-0000.glb")].map(name=>({name,mimeType:"model/gltf-binary",buffer:sample})));
 await ui.locator("#slotStatus").filter({hasText:"5 aktywnych modeli"}).waitFor({timeout:60000});
 assert.equal(await ui.locator("#slotViewport canvas").count(),1);
 await ui.locator("#slotRight").click();
 await ui.locator("#shapeTab").click();
 await ui.locator("#shapeFiles").setInputFiles(["keeper-base.glb",...["body","hands","legs","feet"].map(x=>"keeper-"+x+"-0000.glb")].map(name=>({name,mimeType:"model/gltf-binary",buffer:sample})));
 await ui.locator("#shapeStatus").filter({hasText:"5 aktywnych modeli"}).waitFor({timeout:60000});
 assert.equal(await ui.locator("#shapeViewport canvas").count(),1);
 await ui.close();
 report.checks.push({name:"production_dresser_preview_slots_shape_offline",status:"PASS"});
 }else report.checks.push({name:"production_dresser_preview_slots_shape_offline",status:"SKIPPED",reason:"Dresser renovation; UI acceptance deferred by project owner"});
 report.status="PASS";
}catch(e){report.error=String(e?.stack||e);process.exitCode=1;}
finally{if(browser)await browser.close();await new Promise(r=>server.close(r));writeFileSync(reportPath,JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify(report,null,2));}
