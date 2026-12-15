import test from "node:test";
import assert from "node:assert/strict";
import {webcrypto} from "node:crypto";
import {createPackageInstaller,installLocalPackage} from "./package-installer.mjs";
import {SCHEMA_VERSION,RUNTIME_VERSION} from "./dataset-manager.mjs";
if(!globalThis.crypto)globalThis.crypto=webcrypto;
async function fixture(){
 const bytes=new Uint8Array(512);
 bytes.set(new TextEncoder().encode("SQLite format 3\u0000"));
 const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
 return {bytes,manifest:{manifestVersion:1,channel:"development",schemaVersion:SCHEMA_VERSION,runtimeVersion:RUNTIME_VERSION,sourceSnapshotSha256:"a".repeat(64),datasetVersion:"s"+SCHEMA_VERSION+"-"+sha256,database:{file:"game.sqlite3",size:bytes.length,sha256}}};
}
function fake(f,{active=null,payload=f.bytes,manifest=f.manifest}={}){
 const calls=[],progress=[];let installs=0;
 const client={status:async()=>active,install:async(m,b)=>{installs++;assert.deepEqual(b,f.bytes);active={datasetVersion:m.datasetVersion};return active;}};
 const fetcher=async(url,opts)=>{
  calls.push(url);assert.equal(opts.cache,"no-store");assert.equal(opts.redirect,"error");assert.equal(opts.credentials,"same-origin");
  return new Response(new URL(url).pathname.endsWith("manifest.json")?JSON.stringify(manifest):payload);
 };
 const installer=createPackageInstaller({client,directory:"/dataset/",origin:"https://example.test",fetcher});
 return {calls,progress,installs:()=>installs,active:()=>active,installer};
}
test("download verifies bytes before install and reports phases",async()=>{
 const f=await fixture(),x=fake(f);
 const result=await x.installer.install({onProgress:p=>x.progress.push(p)});
 assert.equal(result.status,"installed");assert.equal(x.installs(),1);assert.equal(result.dataset.datasetVersion,f.manifest.datasetVersion);
 assert.deepEqual(x.calls,["https://example.test/dataset/manifest.json?refresh=dataset","https://example.test/dataset/game.sqlite3?refresh=dataset"]);
 assert.deepEqual([...new Set(x.progress.map(p=>p.phase))],["manifest","download","verify","install","complete"]);
 assert.equal((await x.installer.install()).status,"current");assert.equal(x.installs(),1);assert.equal(x.calls.length,3);
});
test("rejects corruption, incompatible schema, short and oversized payload without changing active dataset",async()=>{
 const f=await fixture(),active={datasetVersion:"previous"},bad=f.bytes.slice();bad[30]=1;
 for(const [options,error] of [[{payload:bad},/checksum/],[{payload:f.bytes.slice(0,511)},/length/],[{payload:new Uint8Array(513)},/exceeds/],[{manifest:{...f.manifest,schemaVersion:SCHEMA_VERSION+1}},/Incompatible/]]){
  const x=fake(f,{active,...options});
  await assert.rejects(x.installer.install(),error);assert.equal(x.installs(),0);assert.equal(x.active(),active);
 }
});
test("rejects cross-origin and pre-aborted requests, concurrent installation",async()=>{
 const f=await fixture(),x=fake(f);
 assert.throws(()=>createPackageInstaller({client:{},directory:"https://other.test/dataset/",origin:"https://example.test"}),/Invalid dataset origin/);
 const c=new AbortController();c.abort();
 await assert.rejects(x.installer.install({signal:c.signal}),/abort/i);assert.equal(x.calls.length,0);
 const pending=x.installer.install();await assert.rejects(x.installer.install(),/already running/);await pending;
});

test("local package verifies files without network; rejects corruption and cancellation",async()=>{
 const f=await fixture();
 let active={datasetVersion:"previous"},installs=0;
 const client={status:async()=>active,install:async(m,b)=>{installs++;assert.deepEqual(b,f.bytes);return active={datasetVersion:m.datasetVersion};}};
 const files=(payload=f.bytes,manifest=f.manifest)=>[new File([payload],"game.sqlite3"),new File([JSON.stringify(manifest)],"manifest.json")];
 const progress=[];
 const bad=f.bytes.slice();bad[30]=1;
 await assert.rejects(installLocalPackage({client,files:files(bad)}),/checksum/);
 await assert.rejects(installLocalPackage({client,files:files().slice(1)}),/Select/);
 await assert.rejects(installLocalPackage({client,files:files(f.bytes.slice(1))}),/length/);
 const controller=new AbortController();
 await assert.rejects(installLocalPackage({client,files:files(),signal:controller.signal,onProgress:p=>{if(p.phase==="read")controller.abort();}}),/abort/i);
 assert.equal(installs,0);assert.equal(active.datasetVersion,"previous");
 const result=await installLocalPackage({client,files:files(),onProgress:p=>progress.push(p.phase)});
 assert.equal(result.status,"installed");assert.equal(installs,1);
 assert.deepEqual([...new Set(progress)],["manifest","read","verify","install","complete"]);
 assert.equal((await installLocalPackage({client,files:files()})).status,"current");
 await assert.rejects(installLocalPackage({client,files:files(bad)}),/checksum/);
 assert.equal(installs,1);
});
