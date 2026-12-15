/* Shared static-image URL contract. No prices, JSON APIs or executable assets. */
(()=>{"use strict";
 function key(value){
  let u;try{u=new URL(value);}catch{return null;}
  if(u.protocol!=="https:"||u.port||u.username||u.password||u.hash)return null;
  if(!u.search&&u.hostname==="en.ff14housing.com"&&/^\/images\/pic\/[a-f0-9]{11}_img[12]\.jpg$/.test(u.pathname))return {kind:"housing",url:u.href};
  if(!u.search&&u.hostname==="www.ffxivcollection.com"&&u.pathname.startsWith("/wp-content/uploads/images/")&&/\.(?:png|jpe?g|webp)$/i.test(u.pathname))return {kind:"gear",url:u.href};
  if(!u.search&&["ffxivcollect.com","www.ffxivcollect.com"].includes(u.hostname)&&u.pathname.startsWith("/images/")&&/\.(?:png|jpe?g|webp)$/i.test(u.pathname))return {kind:"collections",url:u.href};
  if(!u.search&&u.hostname==="xivapi.com"&&/^\/i\/\d{6}\/\d{6}(?:_hr1)?\.png$/.test(u.pathname))return {kind:"collections",url:u.href};
  if(u.hostname!=="v2.xivapi.com")return null;
  if(u.pathname==="/api/asset"&&[...u.searchParams.keys()].length===2&&u.searchParams.getAll("path").length===1&&u.searchParams.getAll("format").length===1&&["png","webp","jpg"].includes(u.searchParams.get("format"))){
   const path=u.searchParams.get("path");
   if(/^ui\/icon\/\d{6}\/\d{6}(?:_hr1)?\.tex$/.test(path))return {kind:"icons",url:"https://v2.xivapi.com/api/asset?format="+u.searchParams.get("format")+"&path="+encodeURIComponent(path)};
  }
  if(/^\/api\/asset\/map\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+$/.test(u.pathname)&&(!u.search||([...u.searchParams.keys()].length===1&&["png","webp","jpg"].includes(u.searchParams.get("format")))))return {kind:"maps",url:u.origin+u.pathname+(u.search?"?format="+u.searchParams.get("format"):"")};
  return null;
 }
 const kinds=Object.freeze(["icons","maps","housing","gear","collections"]);
 const prefix="ffxiv-offline-images-v1";
 const pointers=prefix+"-pointers";
 const marker=(origin,kind)=>new URL("/__ffxiv_offline_pack__/"+kind,origin).href;
 const cacheName=(kind,version)=>prefix+"-"+kind+"-"+version;
 // The original .ffpack files are kept intact in private origin storage.
 const packDirectory=(kind,version)=>{if(!kinds.includes(kind)||!/^[a-f0-9]{64}$/.test(version))throw Error("Invalid pack directory");return prefix+"-files-"+kind+"-"+version;};
 const partName=n=>"part-"+n+".ffpack";
 const packedIndex=origin=>new URL("/__ffxiv_offline_pack__/index-v2",origin).href;
 const indexes=new WeakMap();
 async function loadPackIndex(storage,origin,kind,active,cache){
  let states=indexes.get(storage);if(!states){states=new Map();indexes.set(storage,states);}
  const id=origin+"|"+kind,old=states.get(id);
  if(old?.version===active.version)return old.promise;
  const promise=(async()=>{
   const response=await cache.match(packedIndex(origin));if(!response)throw Error("Missing pack index");
   const doc=await response.json();
   if(doc?.schema!==2||doc.version!==active.version||!Array.isArray(doc.entries)||doc.entries.length!==active.count||!Array.isArray(active.parts)||JSON.stringify(doc.parts)!==JSON.stringify(active.parts))throw Error("Invalid pack index");
   const entries=new Map();
   for(const e of doc.entries){
    const k=key(e.url);
    if(k?.kind!==kind||k.url!==e.url||entries.has(e.url)||!Number.isSafeInteger(e.part)||e.part<0||e.part>=doc.parts.length||!Number.isSafeInteger(e.offset)||e.offset<4||!Number.isSafeInteger(e.size)||e.size<=0||e.size>32*1024*1024||e.offset+e.size>doc.parts[e.part]||!["image/png","image/jpeg","image/webp"].includes(e.mime))throw Error("Invalid pack entry");
    entries.set(e.url,e);
   }
   return entries;
  })();
  states.set(id,{version:active.version,promise});
  try{return await promise;}catch(e){if(states.get(id)?.promise===promise)states.delete(id);throw e;}
 }
 async function readInstalledAsset(value,{storage=globalThis.caches,origin=globalThis.location?.origin,getDirectory=()=>globalThis.navigator.storage.getDirectory()}={}){

  const k=key(value);if(!k||!storage||!origin)return null;
  try{
   const r=await (await storage.open(pointers)).match(marker(origin,k.kind)),p=r?await r.json():null;
   if(p?.active&&/^[a-f0-9]{64}$/.test(p.active.version)){
    const active=p.active,cache=await storage.open(cacheName(k.kind,active.version));
    if(active.backend!=="ffpack-opfs-v1")return await cache.match(k.url)||null;
    const entry=(await loadPackIndex(storage,origin,k.kind,active,cache)).get(k.url);
    if(!entry)return null;
    const root=await getDirectory(),dir=await root.getDirectoryHandle(packDirectory(k.kind,active.version));
    const file=await (await dir.getFileHandle(partName(entry.part))).getFile();
    if(file.size!==active.parts[entry.part])return null;
    return new Response(file.slice(entry.offset,entry.offset+entry.size,entry.mime),{headers:{"Content-Type":entry.mime,"X-Content-Type-Options":"nosniff"}});
   }
  }catch{}
  return null;
 }
 globalThis.FFXIVOfflineAssets=Object.freeze({key,kinds,pointers,marker,cacheName,packedIndex,packDirectory,partName,readInstalledAsset});
})();
