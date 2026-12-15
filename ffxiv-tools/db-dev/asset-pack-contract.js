/* Shared static-image URL contract. No prices, JSON APIs or executable assets. */
(()=>{"use strict";
 function key(value){
  let u;try{u=new URL(value);}catch{return null;}
  if(u.protocol!=="https:"||u.hostname!=="v2.xivapi.com"||u.port||u.username||u.password||u.hash)return null;
  if(u.pathname==="/api/asset"&&[...u.searchParams.keys()].length===2&&u.searchParams.getAll("path").length===1&&u.searchParams.getAll("format").length===1&&u.searchParams.get("format")==="png"){
   const path=u.searchParams.get("path");
   if(/^ui\/icon\/\d{6}\/\d{6}(?:_hr1)?\.tex$/.test(path))return {kind:"icons",url:"https://v2.xivapi.com/api/asset?format=png&path="+encodeURIComponent(path)};
  }
  if(!u.search&&/^\/api\/asset\/map\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_-]+$/.test(u.pathname))return {kind:"maps",url:u.origin+u.pathname};
  return null;
 }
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
 globalThis.FFXIVOfflineAssets=Object.freeze({key,pointers,marker,cacheName,readInstalledAsset});
})();
