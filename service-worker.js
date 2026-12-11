const CACHE="mini-gry-v2.9.13-ffxiv-1.156";
const ASSETS=["./","./index.html","./css/app.css","./js/app.js","./js/ffxiv-search.js?v=1.156","./js/ffxiv-indices.js?v=1.156","./ffxiv-tools/data/gear-index.json","./js/ffxiv-favorites.js","./js/ffxiv-favorites.js?v=1.156","./js/connect.js","./games/sudoku.html","./games/sudoku-puzzles.js","./games/battleships.html","./games/battleships-multi.html","./games/go.html","./games/minesweeper.html","./games/memory.html","./games/wordsearch.html","./games/lights-out.html","./games/charades.html","./games/randomizer.html","./games/eugenika-szynszyli.html","./ffxiv-tools/index.html","./games/ffxiv-market.html","./games/ffxiv-craft.html","./games/ffxiv-housing.html","./games/ffxiv-fate.html","./games/ffxiv-gear.html","./games/ffxiv-dresser.html","./js/ffxiv-dresser.js?v=1.156","./js/ffxiv-dresser-slots.js?v=1.156","./games/ffxiv-collections.html","./games/ffxiv-treasure.html","./js/ffxiv-treasure.js?v=1.156","./js/ffxiv-treasure-geometry.js?v=1.156","./js/ffxiv-treasure-templates.js?v=1.156","./js/ffxiv-treasure-matcher.js?v=1.156","./js/ffxiv-treasure-live-baseline.js?v=1.156","./js/ffxiv-treasure-title.js?v=1.156","./js/ffxiv-treasure-diagnostic.js?v=1.156","./js/ffxiv-treasure-worker.js?v=1.156","./ffxiv-tools/data/treasure-index.json","./ffxiv-tools/data/treasure-catalogue.json","./ffxiv-tools/data/treasure-dungeons.json","./js/ffxiv-treasure-rewards.js?v=1.156","./js/ffxiv-treasure-links.js?v=1.156","./js/ffxiv-treasure-trip.js?v=1.156","./ffxiv-tools/data/fates.json","./ffxiv-tools/data/TEAMCRAFT-LICENSE.txt","./assets/chinchilla-colors/standard.webp","./assets/chinchilla-colors/violet.webp","./assets/chinchilla-colors/sapphire.webp","./assets/chinchilla-colors/blue-diamond.webp","./assets/chinchilla-colors/beige.webp","./assets/chinchilla-colors/white-mosaic.webp","./assets/chinchilla-colors/black-velvet.webp","./assets/chinchilla-colors/pink-white.webp","./assets/chinchilla-colors/brown-velvet.webp","./games/connection-test.html","./games/chinczyk.html","./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png"];
const FFXIV_VERSION="1.156";
const FFXIV_MODULES=new Map(["market","craft","housing","fate","gear","collections","treasure","dresser"].map(name=>["ffxiv-"+name+".html",FFXIV_VERSION]));
const VERSIONED_MODULES=[...FFXIV_MODULES].map(([name,version])=>"./games/"+name+"?v="+version);
function versionMatches(html,version){return [...html.matchAll(/<meta\b[^>]*>/gi)].some(([tag])=>/\bname=["']ffxiv-module-version["']/i.test(tag)&&tag.match(/\bcontent=["']([^"']+)["']/i)?.[1]===version);}
self.addEventListener("install",e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll([...ASSETS,...VERSIONED_MODULES].map(x=>new Request(x,{cache:"reload"})));await self.skipWaiting()})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith("mini-gry-")&&k!==CACHE)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener("fetch",e=>{
 if(e.request.method!=="GET")return;
 const u=new URL(e.request.url);
 if(u.origin!==location.origin)return;
 // Explicit refresh requests go directly to the network, never a service-worker cache.
 if(u.searchParams.has("refresh"))return;
 const expected=FFXIV_MODULES.get(u.pathname.split("/").pop());
 const moduleRequest=!!expected&&u.searchParams.has("v");
 e.respondWith((async()=>{
   try{
     const fresh=await fetch(e.request,{cache:"no-store"});
     if(fresh&&fresh.ok){try{const c=await caches.open(CACHE);if(!moduleRequest||versionMatches(await fresh.clone().text(),u.searchParams.get("v")))await c.put(e.request,fresh.clone());}catch(cacheError){/* A cache failure must not discard a valid network response. */}}
     return fresh;
   }catch(err){
     if(moduleRequest){
       // A forced refresh must never silently show a previously cached module.
       if(u.searchParams.has("refresh")||u.searchParams.get("v")!==expected)return Response.error();
       const cached=await (await caches.open(CACHE)).match(e.request);return cached&&versionMatches(await cached.clone().text(),expected)?cached:Response.error();
     }
     return (await caches.match(e.request)) || (e.request.mode==="navigate" ? await caches.match("./index.html") : Response.error());
   }
 })());
});
