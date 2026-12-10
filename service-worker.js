const CACHE="mini-gry-v2.9.13-ffxiv-1.76";
const ASSETS=["./","./index.html","./css/app.css","./js/app.js","./js/ffxiv-indices.js?v=1.76","./ffxiv-tools/data/gear-index.json","./js/ffxiv-favorites.js","./js/ffxiv-favorites.js?v=1.66","./js/connect.js","./games/sudoku.html","./games/sudoku-puzzles.js","./games/battleships.html","./games/battleships-multi.html","./games/go.html","./games/minesweeper.html","./games/memory.html","./games/wordsearch.html","./games/lights-out.html","./games/charades.html","./games/randomizer.html","./games/eugenika-szynszyli.html","./ffxiv-tools/index.html","./games/ffxiv-market.html","./games/ffxiv-craft.html","./games/ffxiv-housing.html","./games/ffxiv-fate.html","./games/ffxiv-gear.html","./ffxiv-tools/data/fates.json","./ffxiv-tools/data/TEAMCRAFT-LICENSE.txt","./assets/chinchilla-colors/standard.webp","./assets/chinchilla-colors/violet.webp","./assets/chinchilla-colors/sapphire.webp","./assets/chinchilla-colors/blue-diamond.webp","./assets/chinchilla-colors/beige.webp","./assets/chinchilla-colors/white-mosaic.webp","./assets/chinchilla-colors/black-velvet.webp","./assets/chinchilla-colors/pink-white.webp","./assets/chinchilla-colors/brown-velvet.webp","./games/connection-test.html","./games/chinczyk.html","./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png"];
const FFXIV_VERSION="1.76";
const FFXIV_MODULES=new Set(["ffxiv-market.html","ffxiv-craft.html","ffxiv-housing.html","ffxiv-fate.html","ffxiv-gear.html"]);
const VERSIONED_MODULES=[...FFXIV_MODULES].map(name=>"./games/"+name+"?v="+FFXIV_VERSION);VERSIONED_MODULES.push("./ffxiv-tools/data/fates.json?v="+FFXIV_VERSION);
self.addEventListener("install",e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll([...ASSETS,...VERSIONED_MODULES].map(x=>new Request(x,{cache:"reload"})));await self.skipWaiting()})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith("mini-gry-")&&k!==CACHE)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener("fetch",e=>{
 if(e.request.method!=="GET")return;
 const u=new URL(e.request.url);
 if(u.origin!==location.origin)return;
 const moduleRequest=FFXIV_MODULES.has(u.pathname.split("/").pop())&&u.searchParams.has("v");
 e.respondWith((async()=>{
   try{
     const fresh=await fetch(e.request,{cache:"no-store"});
     if(fresh&&fresh.ok){const c=await caches.open(CACHE);if(!u.searchParams.has("refresh"))await c.put(e.request,fresh.clone())}
     return fresh;
   }catch(err){
     if(moduleRequest){
       // A forced refresh must never silently show a previously cached module.
       if(u.searchParams.has("refresh")||u.searchParams.get("v")!==FFXIV_VERSION)return Response.error();
       return (await (await caches.open(CACHE)).match(e.request))||Response.error();
     }
     return (await caches.match(e.request)) || (e.request.mode==="navigate" ? await caches.match("./index.html") : Response.error());
   }
 })());
});
