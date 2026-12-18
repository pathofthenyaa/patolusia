import test from "node:test";
import assert from "node:assert/strict";
import {createCatalogueLoader,runtimePrepared,DATASET_REQUIRED_KEY,markDatasetRequired} from "./catalogue-loader.mjs";

test("static catalogues require an installed SQLite snapshot",async()=>{
 let legacyCalls=0,version=null,reads=0,closed=0;
 const reader={status:async()=>version?{datasetVersion:version}:null};
 const loader=createCatalogueLoader("fate",{prepared:async()=>true,legacy:async()=>{legacyCalls++;return {};},accessFactory:()=>({reader,close:()=>closed++}),readersByKind:{fate:async()=>{reads++;return {datasetVersion:version,data:{rows:[{id:reads}]}};}}});
 await assert.rejects(loader.load(),/Brak aktywnej bazy SQLite/);
 assert.equal(legacyCalls,0);
 version="A";assert.equal((await loader.load()).data.rows[0].id,1);
 await loader.load();assert.equal(reads,1);
 version="B";assert.equal((await loader.load()).data.rows[0].id,2);
 loader.close();assert.equal(closed,1);
 await assert.rejects(loader.load(),/closed/);
});

test("broken or changing SQLite never falls through to a network catalogue",async()=>{
 let legacyCalls=0;
 const legacy=async()=>{legacyCalls++;return {};};
 const absent=createCatalogueLoader("hunts",{prepared:async()=>false,legacy});
 await assert.rejects(absent.load(),/Brak aktywnej bazy SQLite/);
 const broken=createCatalogueLoader("hunts",{prepared:async()=>true,legacy,accessFactory:()=>({reader:{status:async()=>({datasetVersion:"A"})},close(){}}),readersByKind:{hunts:async()=>{throw Error("broken query");}}});
 await assert.rejects(broken.load(),/broken query/);
 const changed=createCatalogueLoader("hunts",{prepared:async()=>true,legacy,accessFactory:()=>({reader:{status:async()=>({datasetVersion:"B"})},close(){}}),readersByKind:{hunts:async()=>({datasetVersion:"A",data:{}})}});
 await assert.rejects(changed.load(),/Dataset changed/);
 assert.equal(legacyCalls,0);
});

test("missing SQLite runtime fails clearly and preserves the activation marker",async()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,"localStorage"),values=new Map();
 Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)}});
 try{
  markDatasetRequired();assert.equal(values.get(DATASET_REQUIRED_KEY),"1");
  await assert.rejects(runtimePrepared({open:async()=>({match:async()=>undefined})}),/Silnik SQLite/);
 }finally{if(original)Object.defineProperty(globalThis,"localStorage",original);else delete globalThis.localStorage;}
});
