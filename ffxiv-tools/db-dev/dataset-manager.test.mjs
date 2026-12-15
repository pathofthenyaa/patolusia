import test from "node:test";
import assert from "node:assert/strict";
import {webcrypto} from "node:crypto";
import {buildQuery,runQuery} from "./queries.mjs";
import {validateManifest,verifyBytes,createDatasetManager} from "./dataset-manager.mjs";
if(!globalThis.crypto)globalThis.crypto=webcrypto;
async function fixture(marker){
 const bytes=new Uint8Array(512);
 bytes.set(new TextEncoder().encode("SQLite format 3\u0000"));
 bytes[20]=marker;
 const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
 return {bytes,manifest:{manifestVersion:1,channel:"development",schemaVersion:11,runtimeVersion:"3.54.1-build1",sourceSnapshotSha256:"a".repeat(64),datasetVersion:"s11-"+sha256,database:{file:"game.sqlite3",size:bytes.length,sha256}}};
}
function fake(){
 let pointer=null,failWrite=false,failImport=false,failIntegrity=false;
 const files=new Map();
 let queue=Promise.resolve(),open=0;
 const pool={
  getFileNames:()=>[...files.keys()],
  importDb(name,bytes){assert.equal(open,0);if(failImport)throw Error("import failed");files.set(name,bytes.slice());},
  pauseVfs(){assert.equal(open,0);},async unpauseVfs(){},
  OpfsSAHPoolDb:class{
   constructor(name,mode){assert.equal(mode,"r");assert.ok(files.has(name));open++;}
   exec(options){if(typeof options==="object"){assert.equal(options.rowMode,"object");return [{id:1,name:"Test"}];}}
   selectValue(sql){
    if(sql==="PRAGMA user_version")return 11;
    if(sql.includes("snapshot_sha256"))return "a".repeat(64);
    if(sql==="PRAGMA integrity_check")return failIntegrity?"bad":"ok";
    if(sql.includes("count(*) FROM item"))return 3;
    return 0;
   }
   close(){open--;}
  }
 };
 const manager=createDatasetManager({sqlite:{installOpfsSAHPoolVfs:async()=>pool},store:{read:async()=>structuredClone(pointer),write:async v=>{if(failWrite)throw Error("write failed");pointer=structuredClone(v);}},locks:{request(name,opts,fn){const run=queue.then(fn);queue=run.catch(()=>{});return run;}}});
 return {manager,files,pointer:()=>pointer,failWrite:v=>failWrite=v,failImport:v=>failImport=v,failIntegrity:v=>failIntegrity=v};
}
test("manifest and bytes reject corruption and unsafe names",async()=>{
 const {manifest,bytes}=await fixture(1);
 assert.equal(validateManifest(manifest).datasetVersion,manifest.datasetVersion);
 await verifyBytes(manifest,bytes);
 const corrupted=bytes.slice();corrupted[20]++;
 await assert.rejects(verifyBytes(manifest,corrupted),/checksum/);
 assert.throws(()=>validateManifest({...manifest,database:{...manifest.database,file:"../bad"}}),/size/);
 assert.throws(()=>validateManifest({...manifest,schemaVersion:manifest.schemaVersion-1}),/Incompatible/);
 assert.throws(()=>validateManifest({...manifest,schemaVersion:manifest.schemaVersion+1}),/Incompatible/);
});
test("atomic promotion, rollback and import failure leave active version",async()=>{
 const f=fake(),a=await fixture(1),b=await fixture(2),c=await fixture(3);
 assert.equal(await f.manager.status(),null);
 await f.manager.install(a.manifest,a.bytes);
 await f.manager.install(b.manifest,b.bytes);
 assert.equal((await f.manager.rollback()).datasetVersion,a.manifest.datasetVersion);
 f.failImport(true);
 await assert.rejects(f.manager.install(c.manifest,c.bytes),/import failed/);
 assert.equal((await f.manager.status()).datasetVersion,a.manifest.datasetVersion);
 f.failImport(false);f.failWrite(true);
 await assert.rejects(f.manager.install(c.manifest,c.bytes),/write failed/);
 assert.equal((await f.manager.status()).datasetVersion,a.manifest.datasetVersion);
 f.failWrite(false);
 await f.manager.install(c.manifest,c.bytes);
 assert.equal((await f.manager.status()).datasetVersion,c.manifest.datasetVersion);
});
test("concurrent installs are serialized",async()=>{
 const f=fake(),a=await fixture(1),b=await fixture(2);
 await Promise.all([f.manager.install(a.manifest,a.bytes),f.manager.install(b.manifest,b.bytes)]);
 assert.ok(f.pointer().previous);
 assert.notEqual(f.pointer().active.slot,f.pointer().previous.slot);
 assert.equal(f.files.size,2);
});

test("named read contract binds user inputs and rejects unknown operations",()=>{
 const value="a%'_\\";
 const {sql,bind}=buildQuery("itemSearch",{search:value,limit:10,job:9});
 assert.ok(!sql.includes(value));
 assert.equal(bind[0],"%a\\%'\\_\\\\%");
 assert.ok(bind.includes(9));
 assert.throws(()=>buildQuery("DROP TABLE item"),/Unknown/);
 assert.throws(()=>buildQuery("constructor"),/Unknown/);
 assert.throws(()=>buildQuery("fates",{limit:501}),/Invalid integer/);
 assert.throws(()=>buildQuery("item",{id:"1"}),/Invalid integer/);
 assert.deepEqual(runQuery({exec:options=>options.bind},"item",{id:12}),[12]);
});
test("queries require installed version and reject stale session",async()=>{
 const f=fake(),a=await fixture(1),b=await fixture(2);
 await assert.rejects(f.manager.query("item",{id:1}),/No installed/);
 await f.manager.install(a.manifest,a.bytes);
 const result=await f.manager.query("item",{id:1},a.manifest.datasetVersion);
 assert.equal(result.datasetVersion,a.manifest.datasetVersion);
 assert.deepEqual(result.rows,[{id:1,name:"Test"}]);
 await f.manager.install(b.manifest,b.bytes);
 await assert.rejects(f.manager.query("item",{id:1},a.manifest.datasetVersion),/Dataset changed/);
});
