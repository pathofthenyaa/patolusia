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
 async function readInstalledAsset(value,{storage=globalThis.caches,origin=globalThis.location?.origin}={}){
  const k=key(value);if(!k||!storage||!origin)return null;
  try{
   const r=await (await storage.open(pointers)).match(marker(origin,k.kind)),p=r?await r.json():null;
   if(p?.active&&/^[a-f0-9]{64}$/.test(p.active.version))return await (await storage.open(cacheName(k.kind,p.active.version))).match(k.url)||null;
  }catch{}
  return null;
 }
 globalThis.FFXIVOfflineAssets=Object.freeze({key,kinds,pointers,marker,cacheName,readInstalledAsset});
})();
