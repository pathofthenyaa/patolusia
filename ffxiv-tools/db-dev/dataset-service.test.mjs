import test from "node:test";
import assert from "node:assert/strict";
import {createDatasetService,attachDatasetService,resolveDatasetAccess} from "./dataset-service.mjs";
function fixture(){
 let version="v11-A",clients=0,closed=0;
 const options={clientFactory:()=>{clients++;return {status:async()=>({datasetVersion:version}),query:async(n,p,v)=>{if(v!==version)throw Error("Dataset changed");return {datasetVersion:v,rows:[{n,p}]};},rollback:async()=>({datasetVersion:version="v11-A"}),close:()=>closed++};},installerFactory:()=>({install:async()=>({dataset:{datasetVersion:version="v11-B"}})})};
 return {options,counts:()=>({clients,closed})};
}
test("shell shares one lazy client across modules, keeps version guard and notifies on update",async()=>{
 const f=fixture(),host={},owner=attachDatasetService(host,f.options),a=resolveDatasetAccess({parent:host}),b=resolveDatasetAccess({parent:host});
 assert.equal(a.reader,b.reader);assert.equal(f.counts().clients,0);
 assert.equal((await a.reader.status()).datasetVersion,"v11-A");
 assert.equal((await b.reader.query("item",{id:1},"v11-A")).rows.length,1);
 assert.equal(f.counts().clients,1);assert.equal(a.reader.install,undefined);
 await assert.rejects(a.reader.query("item"),/version required/);
 const changes=[],off=b.subscribe(s=>changes.push(s.datasetVersion));
 await owner.service.install("/dataset/");
 await assert.rejects(a.reader.query("item",{},"v11-A"),/Dataset changed/);
 assert.equal((await b.reader.query("item",{},"v11-B")).datasetVersion,"v11-B");
 a.close();assert.equal(f.counts().closed,0);
 await owner.service.rollback();assert.deepEqual(changes,["v11-B","v11-A"]);off();
 owner.detach();assert.equal(host.FFXIVDataset,undefined);assert.equal(f.counts().closed,1);
 await assert.rejects(a.reader.status(),/closed/);
});
test("reject concurrent mutations, allow explicit reset and do not notify on failed installation",async()=>{
 const f=fixture();let release;
 const s=createDatasetService({...f.options,installerFactory:()=>({install:()=>new Promise((resolve,reject)=>{release=reject;})})});
 let notices=0;s.subscribe(()=>notices++);
 const p=s.install("/dataset/");
 await assert.rejects(s.rollback(),/already running/);
 assert.throws(()=>s.reset(),/Cannot reset/);assert.throws(()=>s.close(),/already running/);
 release(Error("download failed"));await assert.rejects(p,/download failed/);
 assert.equal(notices,0);s.reset();await s.reader.status();assert.equal(f.counts().clients,2);
 s.close();assert.equal(f.counts().closed,2);
 assert.throws(()=>resolveDatasetAccess({parent:{}}),/unavailable/);
});
