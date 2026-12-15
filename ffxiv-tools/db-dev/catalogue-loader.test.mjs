import test from "node:test";
import assert from "node:assert/strict";
import {createCatalogueLoader} from "./catalogue-loader.mjs";
test("legacy before installation, SQLite after installation, update and rollback without stale data",async()=>{
 let prepared=false,version=null,legacyCalls=0,localCalls=0,closed=0;
 const legacyData={rows:[{id:1,name:"legacy"}]},localData={rows:[{id:1,name:"local"}]};
 const reader={status:async()=>version?{datasetVersion:version}:null};
 const loader=createCatalogueLoader("fate",{prepared:async()=>prepared,legacy:async()=>{legacyCalls++;return legacyData;},accessFactory:()=>({reader,close:()=>closed++}),readersByKind:{fate:async()=>{localCalls++;return {datasetVersion:version,data:localData};}}});
 assert.equal((await loader.load()).source,"legacy");assert.equal(legacyCalls,1);
 prepared=true;assert.equal((await loader.load()).source,"legacy");assert.equal(legacyCalls,1);
 version="A";assert.deepEqual(await loader.load(),{source:"sqlite",datasetVersion:"A",data:localData});
 await loader.load();assert.equal(localCalls,1);
 version="B";assert.equal((await loader.load()).datasetVersion,"B");assert.equal(localCalls,2);
 version="A";assert.equal((await loader.load()).datasetVersion,"A");assert.equal(localCalls,3);
 loader.close();assert.equal(closed,1);await assert.rejects(loader.load(),/closed/);
});
test("SQLite failure is reported rather than silently using a legacy index",async()=>{
 let legacyCalls=0;
 const loader=createCatalogueLoader("hunts",{prepared:async()=>true,legacy:async()=>{legacyCalls++;return {};},accessFactory:()=>({reader:{status:async()=>({datasetVersion:"A"})},close(){}}),readersByKind:{hunts:async()=>{throw Error("broken query");}}});
 await assert.rejects(loader.load(),/broken query/);assert.equal(legacyCalls,0);
});
