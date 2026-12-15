// Private local .ffpack import. No network download, no executable content.
import "./asset-pack-contract.js";
const C=globalThis.FFXIVOfflineAssets;
const MAX_HEADER=16*1024*1024,MAX_FILE=32*1024*1024,MAX_PACK=1024*1024*1024;
const hashRE=/^[a-f0-9]{64}$/;
const check=(ok,message)=>{if(!ok)throw Error(message);};
async function digest(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),v=>v.toString(16).padStart(2,"0")).join("");}
export function validateAssetManifest(doc){
 check(doc?.schema===1&&["icons","maps"].includes(doc.kind)&&Array.isArray(doc.entries)&&doc.entries.length>0&&doc.entries.length<=100000,"Invalid asset manifest");
 let total=0;const seen=new Set(),entries=[];
 for(const e of doc.entries){
  const k=C.key(e?.url);
  check(k&&k.kind===doc.kind&&!seen.has(k.url),"Invalid or duplicate asset URL");
  check(Number.isSafeInteger(e.size)&&e.size>0&&e.size<=MAX_FILE&&typeof e.sha256==="string"&&hashRE.test(e.sha256)&&["image/png","image/jpeg","image/webp"].includes(e.mime),"Invalid asset metadata");
  seen.add(k.url);total+=e.size;check(total<=MAX_PACK,"Asset pack too large");
  entries.push({url:k.url,size:e.size,sha256:e.sha256,mime:e.mime});
 }
 return {kind:doc.kind,entries,total};
}
function signature(bytes,mime){
 if(mime==="image/png")return bytes.length>=24&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
 if(mime==="image/jpeg")return bytes.length>=4&&bytes[0]===255&&bytes[1]===216&&bytes[bytes.length-2]===255&&bytes[bytes.length-1]===217;
 if(mime==="image/webp")return bytes.length>=12&&String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WEBP";
 return false;
}
export async function inspectAssetPack(file){
 check(file instanceof Blob&&file.size>=8&&file.size<=MAX_PACK+MAX_HEADER+4,"Invalid pack size");
 const size=new DataView(await file.slice(0,4).arrayBuffer()).getUint32(0,true);
 check(size>0&&size<=MAX_HEADER&&size+4<=file.size,"Invalid pack header");
 const header=new Uint8Array(await file.slice(4,4+size).arrayBuffer());
 const manifest=validateAssetManifest(JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(header)));
 check(file.size===4+size+manifest.total,"Asset pack length mismatch");
 return {...manifest,version:await digest(header),offset:4+size};
}
export function createAssetPackStore({storage=globalThis.caches,locks=globalThis.navigator?.locks,origin=globalThis.location?.origin}={}){
 check(storage&&typeof locks?.request==="function"&&origin,"Local pack storage unavailable");
 const kindCheck=kind=>check(["icons","maps"].includes(kind),"Unknown pack");
 async function pointer(kind){kindCheck(kind);const c=await storage.open(C.pointers),r=await c.match(C.marker(origin,kind));return r?await r.json():null;}
 const putPointer=async(kind,value)=>(await storage.open(C.pointers)).put(C.marker(origin,kind),new Response(JSON.stringify(value),{headers:{"Content-Type":"application/json"}}));
 async function status(kind){const p=await pointer(kind);if(!p?.active)return null;const c=await storage.open(C.cacheName(kind,p.active.version));const count=(await c.keys()).length;return {...p.active,complete:count===p.active.count,previous:!!p.previous};}
 async function install(file,{signal,onProgress=()=>{}}={}){
  const m=await inspectAssetPack(file),kind=m.kind;
  return locks.request(C.pointers+"-"+kind,{mode:"exclusive"},async()=>{
   signal?.throwIfAborted();const old=await pointer(kind);
   if(old?.active?.version===m.version){const current=await status(kind);if(current.complete)return current;throw Error("Installed pack incomplete; remove it and import again");}
   // Do not write to either retained version. Reuse an already complete rollback copy.
   if(old?.previous?.version===m.version){
    const c=await storage.open(C.cacheName(kind,m.version));
    if((await c.keys()).length===m.entries.length){await putPointer(kind,{active:old.previous,previous:old.active});return status(kind);}
    throw Error("Previous pack incomplete");
   }
   const name=C.cacheName(kind,m.version);
   await storage.delete(name);const cache=await storage.open(name);let offset=m.offset,done=0,bytesDone=0,promoted=false;
   try{
    for(const entry of m.entries){
     signal?.throwIfAborted();const bytes=new Uint8Array(await file.slice(offset,offset+entry.size).arrayBuffer());offset+=entry.size;
     check(bytes.length===entry.size&&signature(bytes,entry.mime)&&await digest(bytes)===entry.sha256,"Invalid asset: "+entry.url);
     await cache.put(entry.url,new Response(bytes,{headers:{"Content-Type":entry.mime,"X-Content-Type-Options":"nosniff"}}));
     done++;bytesDone+=entry.size;onProgress({done,total:m.entries.length,bytesDone,bytesTotal:m.total});
    }
    signal?.throwIfAborted();
    const active={version:m.version,count:m.entries.length,bytes:m.total};
    await putPointer(kind,{active,previous:old?.active??null});promoted=true;
    if(old?.previous)try{await storage.delete(C.cacheName(kind,old.previous.version));}catch{}
    return {...active,complete:true,previous:!!old?.active};
   }finally{if(!promoted)await storage.delete(name);}
  });
 }
 async function rollback(kind){kindCheck(kind);return locks.request(C.pointers+"-"+kind,{mode:"exclusive"},async()=>{const p=await pointer(kind);check(p?.previous,"No previous pack");const c=await storage.open(C.cacheName(kind,p.previous.version));check((await c.keys()).length===p.previous.count,"Previous pack incomplete");await putPointer(kind,{active:p.previous,previous:p.active});return status(kind);});}
 async function remove(kind){kindCheck(kind);return locks.request(C.pointers+"-"+kind,{mode:"exclusive"},async()=>{const p=await pointer(kind);await (await storage.open(C.pointers)).delete(C.marker(origin,kind));for(const e of [p?.active,p?.previous])if(e)await storage.delete(C.cacheName(kind,e.version));});}
 return {status,install,rollback,remove};
}
