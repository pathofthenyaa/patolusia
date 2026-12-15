// Explicit package acquisition for the private development channel.
// No automatic downloads, CDN fallback or changes to user data.
import {validateManifest,verifyBytes} from "./dataset-manager.mjs";
const MAX_MANIFEST=64*1024;
function baseURL(directory,origin){
 const u=new URL(directory,origin);
 if(u.origin!==new URL(origin).origin||u.username||u.password||u.search||u.hash||!u.pathname.endsWith("/")||!(u.protocol==="https:"||(u.protocol==="http:"&&["localhost","127.0.0.1","[::1]"].includes(u.hostname))))throw Error("Invalid dataset origin or directory");
 return u;
}
async function bounded(response,max,signal,progress,exact=false){
 if(!response.ok)throw Error("Dataset HTTP "+response.status);
 if(!response.body)throw Error("Missing dataset response body");
 const reader=response.body.getReader(),out=exact?new Uint8Array(max):null,chunks=[];
 let count=0;
 try{
  for(;;){
   signal.throwIfAborted();
   const {done,value}=await reader.read();
   if(done)break;
   if(!(value instanceof Uint8Array)||count+value.length>max)throw Error("Dataset response exceeds size");
   if(out)out.set(value,count);else chunks.push(value);
   count+=value.length;progress(count);
  }
  signal.throwIfAborted();
  if(exact&&count!==max)throw Error("Dataset length mismatch");
  if(out)return out;
  const bytes=new Uint8Array(count);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  return bytes;
 }finally{try{await reader.cancel();}catch{}reader.releaseLock();}
}
export function createPackageInstaller({client,directory,origin=globalThis.location?.origin,fetcher=globalThis.fetch,timeoutMs=180000}){
 const base=baseURL(directory,origin);
 if(!Number.isSafeInteger(timeoutMs)||timeoutMs<=0)throw Error("Invalid download timeout");
 let busy=false;
 function endpoint(name){
  const u=new URL(name,base);
  // Existing PWA worker bypasses requests with refresh; never install a stale cached package.
  u.searchParams.set("refresh","dataset");
  return u;
 }
 async function install({signal,onProgress=()=>{}}={}){
  if(busy)throw Error("Dataset install already running");
  busy=true;
  const controller=new AbortController();
  const abort=()=>controller.abort(signal.reason);
  const timer=setTimeout(()=>controller.abort(Error("Dataset download timed out")),timeoutMs);
  const check=()=>controller.signal.throwIfAborted();
  const progress=(phase,received=0,total=null)=>onProgress({phase,received,total});
  try{
   if(signal?.aborted)abort();else signal?.addEventListener("abort",abort,{once:true});
   const request=async name=>{check();return fetcher(endpoint(name).href,{cache:"no-store",redirect:"error",credentials:"same-origin",signal:controller.signal});};
   progress("manifest");
   const bytes=await bounded(await request("manifest.json"),MAX_MANIFEST,controller.signal,()=>{});
   const manifest=validateManifest(JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes)));
   check();
   const before=await client.status();check();
   if(before?.datasetVersion===manifest.datasetVersion){progress("current");return {status:"current",dataset:before};}
   progress("download",0,manifest.database.size);
   const payload=await bounded(await request(manifest.database.file),manifest.database.size,controller.signal,n=>progress("download",n,manifest.database.size),true);
   progress("verify",payload.length,payload.length);
   await verifyBytes(manifest,payload);check();
   // After this boundary, cancellation cannot interrupt atomic OPFS promotion.
   clearTimeout(timer);
   progress("install",payload.length,payload.length);
   const dataset=await client.install(manifest,payload);
   if(dataset.datasetVersion!==manifest.datasetVersion)throw Error("Unexpected installed dataset version");
   progress("complete",payload.length,payload.length);
   return {status:"installed",dataset};
  }finally{clearTimeout(timer);signal?.removeEventListener("abort",abort);busy=false;}
 }
 return {install};
}

/** Import a private package made by package_db.py, without fetching either file. */
export async function installLocalPackage({client,files,signal,onProgress=()=>{}}){
 const selected=Array.from(files??[]);
 const check=()=>signal?.throwIfAborted();
 const progress=(phase,received=0,total=null)=>onProgress({phase,received,total});
 check();
 if(selected.length!==2||selected.some(f=>!(f instanceof Blob)))throw Error("Select manifest.json and game.sqlite3 together");
 const manifestFile=selected.find(f=>f.name==="manifest.json"),database=selected.find(f=>f.name==="game.sqlite3");
 if(!manifestFile||!database||manifestFile.size<1||manifestFile.size>MAX_MANIFEST)throw Error("Invalid local package files");
 progress("manifest");
 const manifest=validateManifest(JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(await manifestFile.arrayBuffer())));
 if(database.size!==manifest.database.size)throw Error("Database length mismatch");
 check();
 const before=await client.status();check();
 progress("read",0,database.size);
 const payload=new Uint8Array(database.size);
 for(let offset=0;offset<database.size;){
  check();
  const chunk=new Uint8Array(await database.slice(offset,offset+4*1024*1024).arrayBuffer());
  if(!chunk.length||offset+chunk.length>payload.length)throw Error("Database length mismatch");
  payload.set(chunk,offset);offset+=chunk.length;
  progress("read",offset,database.size);
 }
 check();progress("verify",payload.length,payload.length);
 await verifyBytes(manifest,payload);check();
 if(before?.datasetVersion===manifest.datasetVersion){progress("current");return {status:"current",dataset:before};}
 progress("install",payload.length,payload.length);
 const dataset=await client.install(manifest,payload);
 if(dataset.datasetVersion!==manifest.datasetVersion)throw Error("Unexpected installed dataset version");
 progress("complete",payload.length,payload.length);
 return {status:"installed",dataset};
}
