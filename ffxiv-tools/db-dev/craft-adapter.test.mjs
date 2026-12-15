import test from "node:test";
import assert from "node:assert/strict";
import {normalizeCraftSource,createCraftSession} from "./craft-adapter.mjs";
const recipe={id:"legacy-123",itemId:42,yield:3,job:8,lvl:70,ingredients:[{id:2,amount:4},{id:2,amount:1}],book:500};
const vendor=[{npcId:123,price:50}];
const row={id:42,sources:[{type:3,data:vendor},{type:1,data:[recipe,{...recipe,itemId:99},{...recipe,ingredients:[{id:2,amount:0}]}]}]};
test("Craft preserves Teamcraft keys, yields, book, ingredient order and other methods",()=>{
 const r=normalizeCraftSource(row,42);
 assert.deepEqual(r.recipes,[recipe]);assert.deepEqual([...r.types.keys()],[3,1]);assert.deepEqual(r.types.get(3),vendor);
 assert.deepEqual(normalizeCraftSource({id:42,sources:[]},42).recipes,[]);
 assert.throws(()=>normalizeCraftSource(row,43),/Brak rekordu/);
});
test("Craft local session uses canonical item ID and one dataset version",async()=>{
 const data={finderExtract:[{source_id:42,item_id:42,payload:"{}"}],finderSources:row.sources.map((s,ordinal)=>({ordinal,type:s.type,payload:JSON.stringify({data:s.data})})),finderItem:[{id:42,name:"Craft item",description:"",icon:123,untradable:0,slot_id:0,equip_level:1,item_level:1,jobs:"[]",marketable:1}]};
 let version="v9";
 const client={status:async()=>({datasetVersion:"v9"}),query:async(name,p,v)=>{assert.equal(v,"v9");assert.equal(p.id,42);return {datasetVersion:version,rows:data[name]};}};
 const c=await createCraftSession(client);
 assert.deepEqual((await c.source(42)).recipes,[recipe]);
 const m=await c.metadata(42);assert.equal(m.id,42);assert.equal(m.name,"Craft item");assert.equal(m.marketable,true);
 version="v10";await assert.rejects(c.source(42),/Invalid Finder response/);
});
