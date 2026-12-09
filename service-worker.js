const CACHE="mini-gry-v2.9.13-ffxiv-1.52";
const ASSETS=["./","./index.html","./css/app.css","./js/app.js","./js/connect.js","./games/sudoku.html","./games/sudoku-puzzles.js","./games/battleships.html","./games/battleships-multi.html","./games/go.html","./games/minesweeper.html","./games/memory.html","./games/wordsearch.html","./games/lights-out.html","./games/charades.html","./games/randomizer.html","./games/eugenika-szynszyli.html","./ffxiv-tools/index.html","./games/ffxiv-market.html","./games/ffxiv-craft.html","./games/ffxiv-housing.html","./assets/chinchilla-colors/standard.webp","./assets/chinchilla-colors/violet.webp","./assets/chinchilla-colors/sapphire.webp","./assets/chinchilla-colors/blue-diamond.webp","./assets/chinchilla-colors/beige.webp","./assets/chinchilla-colors/white-mosaic.webp","./assets/chinchilla-colors/black-velvet.webp","./assets/chinchilla-colors/pink-white.webp","./assets/chinchilla-colors/brown-velvet.webp","./games/connection-test.html","./games/chinczyk.html","./manifest.webmanifest","./icons/icon-192.png","./icons/icon-512.png"];
self.addEventListener("install",e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);await c.addAll(ASSETS.map(x=>new Request(x,{cache:"reload"})));await self.skipWaiting()})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith("mini-gry-")&&k!==CACHE)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener("fetch",e=>{
 if(e.request.method!=="GET")return;
 const u=new URL(e.request.url);
 if(u.origin!==location.origin)return;
 e.respondWith((async()=>{
   try{
     const fresh=await fetch(e.request,{cache:"no-store"});
     if(fresh&&fresh.ok){const c=await caches.open(CACHE);c.put(e.request,fresh.clone())}
     return fresh;
   }catch(err){
     return (await caches.match(e.request)) || (e.request.mode==="navigate" ? await caches.match("./index.html") : Response.error());
   }
 })());
});
