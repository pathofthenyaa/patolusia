import test from "node:test";
import assert from "node:assert/strict";
import {COLLECTION_CATEGORIES,readCollections,normalizeCatalogue} from "./collections-adapter.mjs";

function client(data){
 return {status:async()=>({datasetVersion:"snapshot-A"}),query:async(name,params,version)=>{
  assert.equal(version,"snapshot-A");
  const rows=name==="marketableIds"?[{item_id:100}]:data[params.category]||[];
  return {datasetVersion:version,rows:rows.slice(params.offset,params.offset+params.limit)};
 }};
}
const record=(id,name)=>({source_key:String(id),payload:JSON.stringify({id,name,sources:[],item_id:null})});
test("eleven Collections categories use snapshot records; optional categories may be absent",async()=>{
 const data={};for(const category of ["mounts","minions","orchestrions","hairstyles","fashions"])data[category]=[record(1,category)];
 data.achievements=[record(7,"An achievement")];data["triad-cards"]=[record(8,"A card")];
 const result=await readCollections(client(data));
 assert.equal(Object.keys(COLLECTION_CATEGORIES).length,11);
 assert.equal(result.catalogue.achievements[0].name,"An achievement");
 assert.equal(result.catalogue.triadCards[0].id,"8");
 assert.deepEqual(result.catalogue.facewear,[]);
 assert.deepEqual(result.marketable,[100]);
});
test("missing required Collections catalogue fails without silently using a partial snapshot",async()=>{
 const data={};for(const category of ["mounts","minions","orchestrions","hairstyles"])data[category]=[record(1,category)];
 await assert.rejects(readCollections(client(data)),/Empty collectionRecords/);
});
test("achievement conditions and title achievements become acquisition sources",()=>{
 const records=[
  {id:11,name:"Running Feral",description:"Place highly in Crucible Rankings.",category:{name:"General"},type:{name:"Battle"}},
  {id:12,name:"Knight of the Crucible",achievement:{name:"Running Feral",description:"Place highly in Crucible Rankings."}}
 ];
 const [achievement,title]=normalizeCatalogue({count:records.length,results:records});
 assert.deepEqual(achievement.sourceDetails,[{kind:"Osiągnięcia",text:"Place highly in Crucible Rankings."}]);
 assert.deepEqual(title.sourceDetails,[{kind:"Osiągnięcia",text:"Running Feral · Place highly in Crucible Rankings."}]);
});
