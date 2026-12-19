// Cache format revision, not an FFXIV release number.
importScripts("./ffxiv-tools/db-dev/asset-pack-contract.js");
const CACHE="mini-gry-v2.9.13-ffxiv-registry-v62";
const RUNTIME_CACHE="ffxiv-sqlite-runtime-3.54.1-build1";
const DRESSER_RUNTIME_CACHE="ffxiv-dresser-runtime-three-0.179.1_model-viewer-4.1.0";
const ASSETS=["./","./index.html","./css/app.css","./css/ffxiv-neko.css?v=13","./js/ffxiv-neko-controls.js?v=7","./js/ffxiv-neko-sources.js?v=4","./js/app.js","./js/ffxiv-search.js","./js/ffxiv-indices.js","./ffxiv-tools/data/gear-index.json","./js/ffxiv-favorites.js","./js/connect.js","./games/sudoku.html","./games/sudoku-puzzles.js","./games/battleships.html","./games/battleships-multi.html","./games/go.html","./games/minesweeper.html","./games/memory.html","./games/wordsearch.html","./games/lights-out.html","./games/charades.html","./games/randomizer.html","./games/eugenika-szynszyli.html","./ffxiv-tools/index.html","./ffxiv-tools/db-probe/index.html","./ffxiv-tools/db-probe/worker.mjs","./ffxiv-tools/db-dev/dataset-settings.mjs","./ffxiv-tools/db-dev/runtime-cache.mjs","./ffxiv-tools/db-dev/dresser-runtime-contract.mjs","./ffxiv-tools/db-dev/dresser-runtime.mjs","./ffxiv-tools/db-dev/catalogue-loader.mjs","./ffxiv-tools/db-dev/fate-adapter.mjs","./ffxiv-tools/db-dev/hunt-adapter.mjs","./ffxiv-tools/db-dev/static-adapters.mjs","./ffxiv-tools/db-dev/collections-adapter.mjs","./ffxiv-tools/db-dev/blue-adapter.mjs","./ffxiv-tools/db-dev/finder-adapter.mjs","./ffxiv-tools/db-dev/item-access.mjs","./ffxiv-tools/db-dev/asset-pack-contract.js","./ffxiv-tools/db-dev/asset-pack.mjs","./ffxiv-tools/db-dev/asset-pack-settings.mjs","./ffxiv-tools/db-dev/craft-adapter.mjs","./ffxiv-tools/db-dev/housing-adapter.mjs","./ffxiv-tools/db-dev/market-adapter.mjs","./ffxiv-tools/db-dev/dataset-service.mjs","./ffxiv-tools/db-dev/client.mjs","./ffxiv-tools/db-dev/package-installer.mjs","./ffxiv-tools/db-dev/dataset-manager.mjs","./ffxiv-tools/db-dev/queries.mjs","./ffxiv-tools/db-dev/worker.mjs","./games/ffxiv-market.html","./games/ffxiv-craft.html","./games/ffxiv-housing.html","./games/ffxiv-fate.html","./games/ffxiv-gear.html","./games/ffxiv-dresser.html","./js/ffxiv-dresser.js","./js/ffxiv-dresser-slots.js","./games/ffxiv-collections.html","./games/ffxiv-blue.html","./games/ffxiv-treasure.html","./js/ffxiv-treasure.js","./js/ffxiv-treasure-geometry.js","./js/ffxiv-treasure-templates.js","./js/ffxiv-treasure-matcher.js","./js/ffxiv-treasure-live-baseline.js","./js/ffxiv-treasure-title.js","./js/ffxiv-treasure-diagnostic.js","./js/ffxiv-treasure-worker.js","./ffxiv-tools/data/treasure-index.json","./ffxiv-tools/data/treasure-catalogue.json","./ffxiv-tools/data/treasure-dungeons.json","./js/ffxiv-treasure-rewards.js","./js/ffxiv-treasure-links.js","./js/ffxiv-treasure-trip.js","./ffxiv-tools/data/fates.json","./ffxiv-tools/data/TEAMCRAFT-LICENSE.txt","./assets/chinchilla-colors/standard.webp","./assets/chinchilla-colors/violet.webp","./assets/chinchilla-colors/sapphire.webp","./assets/chinchilla-colors/blue-diamond.webp","./assets/chinchilla-colors/beige.webp","./assets/chinchilla-colors/white-mosaic.webp","./assets/chinchilla-colors/black-velvet.webp","./assets/chinchilla-colors/pink-white.webp","./assets/chinchilla-colors/brown-velvet.webp","./games/connection-test.html","./games/chinczyk.html","./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png","./ffxiv-tools/release.json","./games/ffxiv-vistas.html","./js/ffxiv-alarms.js","./data/ffxiv-vistas.json","./games/ffxiv-gathering.html","./data/ffxiv-gathering.json","./games/ffxiv-hunts.html","./data/ffxiv-hunts.json","./js/ffxiv-hunts-route.js","./games/ffxiv-finder.html","./games/ffxiv-duty.html","./ffxiv-tools/data/duty-catalogue.json","./ffxiv-tools/data/FFXIV-TODO-LICENSE.txt"];
const MODULE_DEPS={
  "market": [
    "ffxiv-search.js",
    "ffxiv-favorites.js"
  ],
  "craft": [
    "ffxiv-search.js",
    "ffxiv-favorites.js"
  ],
  "housing": [
    "ffxiv-search.js"
  ],
  "fate": [
    "ffxiv-search.js",
    "ffxiv-indices.js",
    "ffxiv-favorites.js"
  ],
  "gear": [
    "ffxiv-search.js",
    "ffxiv-indices.js"
  ],
  "dresser": [
    "ffxiv-dresser.js",
    "ffxiv-dresser-slots.js"
  ],
  "collections": [
    "ffxiv-search.js",
    "ffxiv-treasure-links.js"
  ],
  "blue": [],
  "treasure": [
    "ffxiv-indices.js",
    "ffxiv-favorites.js",
    "ffxiv-treasure-geometry.js",
    "ffxiv-treasure-templates.js",
    "ffxiv-treasure-matcher.js",
    "ffxiv-treasure-live-baseline.js",
    "ffxiv-treasure-title.js",
    "ffxiv-treasure-diagnostic.js",
    "ffxiv-treasure-rewards.js",
    "ffxiv-treasure-links.js",
    "ffxiv-treasure-trip.js",
    "ffxiv-treasure.js",
    "ffxiv-treasure-worker.js"
  ],
  "vistas": ["ffxiv-alarms.js"],
  "gathering": ["ffxiv-alarms.js"],
  "hunts": ["ffxiv-hunts-route.js"],
  "finder": ["ffxiv-search.js"],
  "duty": ["ffxiv-search.js","ffxiv-indices.js","ffxiv-favorites.js"]
};
const MODULE_FILES=new Set(Object.keys(MODULE_DEPS).map(name=>"ffxiv-"+name+".html"));
function versionedAssets(doc){
 if(doc?.schema!==1||!doc.modules)throw Error("Invalid FFXIV module registry");
 const urls=[];
 for(const [name,deps] of Object.entries(MODULE_DEPS)){
  const v=doc.modules[name];if(typeof v!=="string"||!/^\d+\.\d+(?:\.\d+)?$/.test(v))throw Error("Invalid version: "+name);
  const suffix="?v="+encodeURIComponent(v);urls.push("./games/ffxiv-"+name+".html"+suffix,...deps.map(d=>"./js/"+d+suffix));
  if(name==="vistas"||name==="gathering"||name==="hunts")urls.push("./data/ffxiv-"+name+".json"+suffix);
 }
 return [...new Set(urls)];
}
self.addEventListener("install",e=>e.waitUntil((async()=>{
 const c=await caches.open(CACHE);
 await c.addAll(ASSETS.map(x=>new Request(x,{cache:"reload"})));
 const registry=await c.match("./ffxiv-tools/release.json");
 await c.addAll(versionedAssets(await registry.json()).map(x=>new Request(x,{cache:"reload"})));
 await self.skipWaiting();
})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{
 for(const k of await caches.keys())if(k.startsWith("mini-gry-")&&k!==CACHE)await caches.delete(k);
 await self.clients.claim();
})()));
async function runtimeCachedResponse(request,root,cacheName=RUNTIME_CACHE){
 const u=new URL(request.url);
 if(u.origin!==root.origin||!u.pathname.startsWith(root.pathname)||u.search||u.hash)return null;
 const cache=await caches.open(cacheName);
 if(!await cache.match(new URL("runtime-manifest.json",root).href))return null;
 return (await cache.match(request))||null;
}
// Counts refer to actual routed requests, not cache inventory or unique images.
// They are deliberately in-memory: the browser can restart a service worker.
const assetReads=Object.fromEntries(globalThis.FFXIVOfflineAssets.kinds.map(kind=>[kind,{local:0,fallback:0,failed:0}]));
const assetReadsStarted=Date.now();
self.addEventListener("message",e=>{
 if(e.data?.type!=="FFXIV_ASSET_READS_V1"||!e.ports?.[0])return;
 if(!e.source?.url||new URL(e.source.url).origin!==location.origin)return;
 e.ports[0].postMessage({schema:1,started:assetReadsStarted,counts:assetReads});
});
async function routeInstalledAsset(request,k){
 const counts=assetReads[k.kind];
 const local=await globalThis.FFXIVOfflineAssets.readInstalledAsset(k.url);
 if(local){counts.local++;return local;}
 counts.fallback++;
 try{
  const result=await fetch(request);
  if(!result.ok&&result.type!=="opaque")counts.failed++;
  return result;
 }catch(error){counts.failed++;throw error;}
}
self.addEventListener("fetch",e=>{
 if(e.request.method!=="GET")return;
 const u=new URL(e.request.url);
 if(u.origin!==location.origin){
  const c=globalThis.FFXIVOfflineAssets,k=c.key(u.href);
  if(k&&(e.request.destination==="image"||e.request.destination===""))e.respondWith(routeInstalledAsset(e.request,k));
  return;
 }
 if(u.searchParams.has("refresh"))return;
 const moduleRequest=MODULE_FILES.has(u.pathname.split("/").pop());
 const exactVersion=u.searchParams.has("v");
 e.respondWith((async()=>{
  try{
   const runtime=await runtimeCachedResponse(e.request,new URL("ffxiv-tools/db-dev/vendor/sqlite-wasm/",self.registration.scope));
   if(runtime)return runtime;
   const dresser=await runtimeCachedResponse(e.request,new URL("ffxiv-tools/db-dev/vendor/dresser-runtime/",self.registration.scope),DRESSER_RUNTIME_CACHE);
   if(dresser)return dresser;
   const fresh=await fetch(e.request,{cache:"no-store"});
   if(fresh.ok){try{const c=await caches.open(CACHE);await c.put(e.request,fresh.clone());}catch(cacheError){}}
   return fresh;
  }catch(err){
   const cached=await (await caches.open(CACHE)).match(e.request);
   if(cached)return cached;
   // Never silently substitute another module or asset version.
   if(moduleRequest||exactVersion)return Response.error();
   return (e.request.mode==="navigate"?await caches.match("./index.html"):null)||Response.error();
  }
 })());
});
