import test from "node:test";
import assert from "node:assert/strict";
import {createHash,webcrypto} from "node:crypto";
import {prepareRuntimeCache,validateRuntimeManifest,RUNTIME_CACHE} from "./runtime-cache.mjs";
import {RUNTIME_VERSION} from "./dataset-manager.mjs";
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const directory="https://example.test/vendor/sqlite-wasm/",origin="https://example.test";
const fixture=()=>{
 const data=Object.fromEntries(["dist/index.mjs","dist/sqlite3.wasm","package.json","LICENSE"].map(path=>[path,new TextEncoder().encode(path)]));
 const manifest={schema:1,package:"@sqlite.org/sqlite-wasm",version:RUNTIME_VERSION,files:Object.entries(data).map(([path,bytes])=>({path,size:bytes.length,sha256:createHash("sha256").update(bytes).digest("hex")}))};
 const values=new Map(),calls=[];
 const cacheStorage={open:async name=>{assert.equal(name,RUNTIME_CACHE);return {match:async u=>values.get(u)?.clone(),put:async(u,r)=>values.set(u,r.clone())};}};
 const locks={request:async(n,o,fn)=>fn()};
 let bad=null,offline=false;
 const fetcher=async href=>{if(offline)throw Error("Offline");const u=new URL(href),path=u.pathname.slice(new URL(directory).pathname.length);calls.push(path);assert.equal(u.searchParams.get("refresh"),"runtime");
  if(path==="runtime-manifest.json")return new Response(JSON.stringify(manifest));
  if(path===bad)return new Response(new Uint8Array(data[path].length));
  return new Response(data[path]);};
 return {manifest,values,calls,options:{directory,origin,cacheStorage,locks,fetcher},bad:v=>bad=v,offline:()=>offline=true};
};
test("runtime manifest disallows traversal, duplicate files, unpinned versions",()=>{
 const f=fixture();assert.equal(validateRuntimeManifest(f.manifest),f.manifest);
 for(const path of ["dist/../secret","dist/%2e%2e/secret","https://else.test/file","game.sqlite3"]){
  const files=[...f.manifest.files,{...f.manifest.files[0],path}];
  assert.throws(()=>validateRuntimeManifest({...f.manifest,files}),/Invalid runtime asset/);
 }
 assert.throws(()=>validateRuntimeManifest({...f.manifest,files:[...f.manifest.files,f.manifest.files[0]]}),/Invalid runtime asset/);
 assert.throws(()=>validateRuntimeManifest({...f.manifest,version:"other"}),/Invalid runtime manifest/);
});
test("verify all assets before commit marker; reuse complete runtime offline",async()=>{
 const f=fixture(),marker=directory+"runtime-manifest.json";f.bad("dist/sqlite3.wasm");
 await assert.rejects(prepareRuntimeCache(f.options),/checksum/);assert.equal(f.values.has(marker),false);
 f.bad(null);const result=await prepareRuntimeCache(f.options);assert.equal(result.files,4);assert.ok(f.values.has(marker));
 const n=f.calls.length;f.offline();assert.deepEqual(await prepareRuntimeCache(f.options),result);assert.equal(f.calls.length,n);
});
