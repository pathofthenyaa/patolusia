// Verified runtime cache, independent of application and dataset caches.
import {RUNTIME_VERSION} from "./dataset-manager.mjs";
export const RUNTIME_CACHE="ffxiv-sqlite-runtime-"+RUNTIME_VERSION;
const LIMIT=64*1024*1024;
const hashRE=/^[a-f0-9]{64}$/;
export function validateRuntimeManifest(doc){
 if(doc?.schema!==1||doc.package!=="@sqlite.org/sqlite-wasm"||doc.version!==RUNTIME_VERSION||!Array.isArray(doc.files)||doc.files.length<3||doc.files.length>1000)throw Error("Invalid runtime manifest");
 const seen=new Set();let total=0;
 for(const f of doc.files){
  const validPath=typeof f?.path==="string"&&f.path.length<=300&&(/^(?:dist\/)(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*\/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(f.path)||/^(?:package\.json|(?:license|licence|copying|notice)(?:[._-][A-Za-z0-9_.-]+)?)$/i.test(f.path));
  if(!validPath||seen.has(f.path)||!Number.isSafeInteger(f.size)||f.size<0||f.size>LIMIT||typeof f.sha256!=="string"||!hashRE.test(f.sha256))throw Error("Invalid runtime asset");
  seen.add(f.path);total+=f.size;if(total>LIMIT)throw Error("Runtime package too large");
 }
 if(!seen.has("dist/index.mjs")||![...seen].some(p=>p.endsWith(".wasm"))||!seen.has("package.json"))throw Error("Incomplete runtime package");
 return doc;
}
async function sha256(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");}
const mime=path=>path.endsWith(".wasm")?"application/wasm":/\.(?:mjs|js)$/.test(path)?"text/javascript":path.endsWith(".json")?"application/json":"application/octet-stream";
export async function prepareRuntimeCache({directory=new URL("./vendor/sqlite-wasm/",import.meta.url),origin=globalThis.location?.origin,cacheStorage=globalThis.caches,locks=globalThis.navigator?.locks,fetcher=globalThis.fetch,timeoutMs=120000,cacheName=RUNTIME_CACHE,validateManifest=validateRuntimeManifest}={}){
 const root=new URL(directory,origin);
 if(root.origin!==origin||root.search||root.hash||root.username||root.password||!root.pathname.endsWith("/"))throw Error("Invalid runtime directory");
 if(!cacheStorage||typeof locks?.request!=="function")throw Error("Local runtime cache unavailable");
 const marker=new URL("runtime-manifest.json",root).href;
 const url=path=>new URL(path,root).href;
 return locks.request(cacheName,{mode:"exclusive"},async()=>{
  const cache=await cacheStorage.open(cacheName);
  const old=await cache.match(marker);
  let previous=null;
  if(old){previous=validateManifest(await old.json());if((await Promise.all(previous.files.map(f=>cache.match(url(f.path))))).every(Boolean))return {version:previous.version,files:previous.files.length,cached:true};}
  const signal=AbortSignal.timeout(timeoutMs);
  async function get(path,max,exact=false){
   const u=new URL(path,root);u.searchParams.set("refresh","runtime");
   const r=await fetcher(u.href,{cache:"no-store",redirect:"error",credentials:"same-origin",signal});
   if(!r.ok||!r.body)throw Error("Runtime HTTP "+r.status);
   const reader=r.body.getReader(),chunks=[];let size=0;
   try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>max)throw Error("Runtime asset exceeds size");chunks.push(value);}if(exact&&size!==max)throw Error("Runtime asset length mismatch");}
   finally{try{await reader.cancel();}catch{}reader.releaseLock();}
   const out=new Uint8Array(size);let offset=0;for(const c of chunks){out.set(c,offset);offset+=c.length;}return out;
  }
  const manifest=validateManifest(JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(await get("runtime-manifest.json",256*1024))));
  if(previous&&JSON.stringify(previous)!==JSON.stringify(manifest))throw Error("Runtime content changed without version change");
  for(const f of manifest.files){
   if(previous&&await cache.match(url(f.path)))continue;
   const bytes=await get(f.path,f.size,true);
   if(await sha256(bytes)!==f.sha256)throw Error("Runtime asset checksum mismatch: "+f.path);
   await cache.put(url(f.path),new Response(bytes,{headers:{"Content-Type":mime(f.path)}}));
  }
  await cache.put(marker,new Response(JSON.stringify(manifest),{headers:{"Content-Type":"application/json"}}));
  return {version:manifest.version,files:manifest.files.length,cached:true};
 });
}
