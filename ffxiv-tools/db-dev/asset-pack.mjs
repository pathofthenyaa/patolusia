// Private local .ffpack import. No network download, no executable content.
import "./asset-pack-contract.js";
const C=globalThis.FFXIVOfflineAssets;
const MAX_HEADER=16*1024*1024,MAX_FILE=32*1024*1024,MAX_PACK=1024*1024*1024,MAX_PARTS=128,MAX_SET=64*1024*1024*1024;
const hashRE=/^[a-f0-9]{64}$/;
const check=(ok,message)=>{if(!ok)throw Error(message);};
async function digest(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),v=>v.toString(16).padStart(2,"0")).join("");}
export function validateAssetManifest(doc){
 check([1,2].includes(doc?.schema)&&C.kinds.includes(doc.kind)&&Array.isArray(doc.entries)&&doc.entries.length>0&&doc.entries.length<=100000,"Invalid asset manifest");
 let total=0;const seen=new Set(),entries=[];
 for(const e of doc.entries){
  const k=C.key(e?.url);
  check(k&&k.kind===doc.kind&&!seen.has(k.url),"Invalid or duplicate asset URL");
  check(Number.isSafeInteger(e.size)&&e.size>0&&e.size<=MAX_FILE&&typeof e.sha256==="string"&&hashRE.test(e.sha256)&&["image/png","image/jpeg","image/webp"].includes(e.mime),"Invalid asset metadata");
  seen.add(k.url);total+=e.size;check(total<=MAX_PACK,"Asset pack too large");
  entries.push({url:k.url,size:e.size,sha256:e.sha256,mime:e.mime});
 }
 let part=null;
 if(doc.schema===2){
  const p=doc.part;
  check(p&&typeof p.setId==="string"&&hashRE.test(p.setId)&&Number.isSafeInteger(p.index)&&Number.isSafeInteger(p.count)&&p.count>=2&&p.count<=MAX_PARTS&&p.index>=1&&p.index<=p.count,"Invalid multipart metadata");
  part={setId:p.setId,index:p.index,count:p.count};
 }
 return {kind:doc.kind,entries,total,part};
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
export async function inspectAssetSet(files){
 const list=Array.from(files??[]);
 check(list.length>0&&list.length<=MAX_PARTS,"Select all parts of one image pack");
 const parts=[];
 for(const file of list)parts.push({...await inspectAssetPack(file),file});
 const first=parts[0],kind=first.kind;
 if(!first.part){check(parts.length===1,"Select one single-file pack or all parts of one multipart pack");return {kind,parts,version:first.version,total:first.total,count:first.entries.length};}
 const {setId,count}=first.part;
 check(parts.length===count&&parts.every(p=>p.kind===kind&&p.part?.setId===setId&&p.part.count===count),"Incomplete or mixed multipart pack");
 parts.sort((a,b)=>a.part.index-b.part.index);
 check(parts.every((p,i)=>p.part.index===i+1),"Duplicate or missing pack part");
 const entries=parts.flatMap(p=>p.entries),total=parts.reduce((sum,p)=>sum+p.total,0);
 check(entries.length<=100000&&total<=MAX_SET&&new Set(entries.map(e=>e.url)).size===entries.length,"Invalid multipart entries");
 check(await digest(new TextEncoder().encode(JSON.stringify({kind,entries})))===setId,"Multipart set checksum mismatch");
 return {kind,parts,version:setId,total,count:entries.length};
}
export function createAssetPackStore({storage=globalThis.caches,locks=globalThis.navigator?.locks,origin=globalThis.location?.origin}={}){
 check(storage&&typeof locks?.request==="function"&&origin,"Local pack storage unavailable");
 const kindCheck=kind=>check(C.kinds.includes(kind),"Unknown pack");
 async function pointer(kind){kindCheck(kind);const c=await storage.open(C.pointers),r=await c.match(C.marker(origin,kind));return r?await r.json():null;}
 const putPointer=async(kind,value)=>(await storage.open(C.pointers)).put(C.marker(origin,kind),new Response(JSON.stringify(value),{headers:{"Content-Type":"application/json"}}));
 async function complete(kind,active){
  const c=await storage.open(C.cacheName(kind,active.version));
  const keys=await c.keys();
  if(active.backend!=="packed-v1")return keys.length===active.count;
  if(!Number.isSafeInteger(active.chunks)||active.chunks<1||keys.length!==active.chunks+1)return false;
  const urls=new Set(keys.map(k=>typeof k==="string"?k:k.url));
  if(!urls.has(C.packedIndex(origin)))return false;
  for(let i=0;i<active.chunks;i++)if(!urls.has(C.packedChunk(origin,i)))return false;
  return true;
 }
 async function status(kind){const p=await pointer(kind);if(!p?.active)return null;return {...p.active,complete:await complete(kind,p.active),previous:!!p.previous};}
 async function installParts(files,{signal,onProgress=()=>{}}={}){
  signal?.throwIfAborted();const m=await inspectAssetSet(files),kind=m.kind;
  return locks.request(C.pointers+"-"+kind,{mode:"exclusive"},async()=>{
   signal?.throwIfAborted();const old=await pointer(kind);
   if(old?.active?.version===m.version){const current=await status(kind);if(current.complete)return current;throw Error("Installed pack incomplete; remove it and import again");}
   // Do not write to either retained version. Reuse an already complete rollback copy.
   if(old?.previous?.version===m.version){
    if(await complete(kind,old.previous)){await putPointer(kind,{active:old.previous,previous:old.active});return status(kind);}
    throw Error("Previous pack incomplete");
   }
   const name=C.cacheName(kind,m.version);
   await storage.delete(name);const cache=await storage.open(name);let done=0,bytesDone=0,promoted=false,chunks=0;
   const index=[];
   // Target 1 MiB per disk write; very large images occupy their own block.
   // No full-part allocation. Verify all images using bounded concurrent hashes.
   const BLOCK=1024*1024,HASH_BATCH=32;
   try{
    for(const part of m.parts){
     let offset=part.offset,at=0;
     while(at<part.entries.length){
      signal?.throwIfAborted();
      const start=at;let length=0;
      do{length+=part.entries[at++].size;}while(at<part.entries.length&&length+part.entries[at].size<=BLOCK);
      const bytes=new Uint8Array(await part.file.slice(offset,offset+length).arrayBuffer());
      check(bytes.length===length,"Asset block length mismatch");offset+=length;
      let pos=0;
      for(let i=start;i<at;){
       const batch=[];
       while(i<at&&batch.length<HASH_BATCH){
        const e=part.entries[i++],entryOffset=pos;
        const view=bytes.subarray(pos,pos+e.size);pos+=e.size;
        batch.push((async()=>{
         check(signature(view,e.mime)&&await digest(view)===e.sha256,"Invalid asset: "+e.url);
         return {url:e.url,chunk:chunks,offset:entryOffset,size:e.size,mime:e.mime};
        })());
       }
       index.push(...await Promise.all(batch));signal?.throwIfAborted();
      }
      check(pos===length,"Asset block offset mismatch");
      await cache.put(C.packedChunk(origin,chunks),new Response(bytes,{headers:{"Content-Type":"application/octet-stream"}}));
      chunks++;done+=at-start;bytesDone+=length;
      onProgress({done,total:m.count,bytesDone,bytesTotal:m.total,part:part.part?.index??1,parts:m.parts.length});
     }
    }
    signal?.throwIfAborted();
    check(done===m.count&&bytesDone===m.total,"Incomplete packed asset set");
    await cache.put(C.packedIndex(origin),new Response(JSON.stringify({schema:1,version:m.version,chunks,entries:index}),{headers:{"Content-Type":"application/json"}}));
    signal?.throwIfAborted();
    const active={version:m.version,count:m.count,bytes:m.total,backend:"packed-v1",chunks};
    check(await complete(kind,active),"Incomplete packed cache");
    await putPointer(kind,{active,previous:old?.active??null});promoted=true;
    if(old?.previous)try{await storage.delete(C.cacheName(kind,old.previous.version));}catch{}
    return {...active,complete:true,previous:!!old?.active};
   }finally{if(!promoted)await storage.delete(name);}
  });
 }
 async function rollback(kind){kindCheck(kind);return locks.request(C.pointers+"-"+kind,{mode:"exclusive"},async()=>{const p=await pointer(kind);check(p?.previous,"No previous pack");check(await complete(kind,p.previous),"Previous pack incomplete");await putPointer(kind,{active:p.previous,previous:p.active});return status(kind);});}
 async function remove(kind){kindCheck(kind);return locks.request(C.pointers+"-"+kind,{mode:"exclusive"},async()=>{const p=await pointer(kind);await (await storage.open(C.pointers)).delete(C.marker(origin,kind));for(const e of [p?.active,p?.previous])if(e)await storage.delete(C.cacheName(kind,e.version));});}
 return {status,install:(file,options)=>installParts([file],options),installParts,rollback,remove};
}
