import test from "node:test";
import assert from "node:assert/strict";
import {createDatasetClient} from "./client.mjs";
import {readFateCatalogue,compareFateCatalogues} from "./fate-adapter.mjs";
test("worker client correlates out-of-order replies and rejects pending requests on close",async()=>{
 const requests=[];
 const worker={postMessage:r=>requests.push(r),terminate(){this.closed=true;}};
 const client=createDatasetClient({workerFactory:()=>worker});
 const a=client.status(),b=client.query("item",{id:12},"v1");
 worker.onmessage({data:{id:requests[1].id,ok:true,result:{rows:[{id:12}]}}});
 worker.onmessage({data:{id:requests[0].id,ok:true,result:{datasetVersion:"v1"}}});
 assert.deepEqual(await a,{datasetVersion:"v1"});
 assert.deepEqual(await b,{rows:[{id:12}]});
 const pending=client.status();
 client.close();
 await assert.rejects(pending,/closed/);
 assert.equal(worker.closed,true);
 await assert.rejects(client.status(),/closed/);
});
test("FATE adapter preserves IDs and nullable zones across pages",async()=>{
 const rows=Array.from({length:501},(_,i)=>({id:i+1,name:"Fate "+i,level:1,zone:i%2?"Zone":null}));
 const calls=[];
 const client={status:async()=>({datasetVersion:"v1"}),query:async(name,p,v)=>{calls.push([name,p.offset,v]);return {datasetVersion:v,rows:rows.slice(p.offset,p.offset+p.limit)};}};
 const result=await readFateCatalogue(client);
 assert.deepEqual(result.data.rows,rows);
 assert.deepEqual(calls,[["fateCatalogue",0,"v1"],["fateCatalogue",500,"v1"]]);
 assert.equal(compareFateCatalogues(rows,result.data.rows).status,"PASS");
 const modified=rows.map(r=>({...r}));modified[0].level=2;
 assert.deepEqual(compareFateCatalogues(rows,modified).changed,[{id:1,fields:["level"]}]);
});
test("FATE adapter rejects mixed dataset versions and duplicate IDs",async()=>{
 const row={id:1,name:"Fate",level:1,zone:null};
 await assert.rejects(readFateCatalogue({status:async()=>({datasetVersion:"a"}),query:async()=>({datasetVersion:"b",rows:[row]})}),/Invalid FATE page/);
 await assert.rejects(readFateCatalogue({status:async()=>({datasetVersion:"a"}),query:async()=>({datasetVersion:"a",rows:[row,row]})}),/Invalid FATE row/);
});

test("Hunt adapter preserves source names, point order and route metadata",async()=>{
 const {readHuntCatalogue,compareHuntCatalogues}=await import("./hunt-adapter.mjs");
 const data={schema:1,groups:[{id:"arr"}],routeMaps:{"4":{zone:"Zone"}},entries:[{id:"2:4:arr",nameId:2,name:"Capitalized",mapId:4,expansion:"arr",stage:1,areas:[],kills:[1],points:[{x:2,y:3,z:4,source:"mob"}]}]};
 const {entries,...meta}=data;
 const c={status:async()=>({datasetVersion:"v1"}),query:async(name,p,v)=>({datasetVersion:v,rows:name==="huntMetadata"?[{payload:JSON.stringify(meta)}]:[{id:entries[0].id,monster_id:2,map_id:4,expansion:"arr",stage:1,payload:JSON.stringify({name:"Capitalized",_sourceOrdinal:0,areas:[],kills:[1]}),points:JSON.stringify([{x:2,y:3,z:4,payload:{source:"mob"}}])}]})};
 const actual=await readHuntCatalogue(c);
 assert.equal(compareHuntCatalogues(data,actual.data).status,"PASS");
 actual.data.entries[0].points[0].x=5;
 assert.equal(compareHuntCatalogues(data,actual.data).status,"DIFF");
});

test("Vista and Gathering preserve timing, source order and item presentation",async()=>{
 const {readVistaCatalogue,readGatheringCatalogue,compareStaticCatalogues}=await import("./static-adapters.mjs");
 const v={id:1,n:1,name:"Vista",zone:"Zone",x:2,y:3,emote:"/lookout",weather:["Rain"],weatherRates:[["Rain",100]],start:800,end:1159,hint:"Hint"};
 const g={id:2,kind:"normal",level:5,zone:"Zone",x:2,y:3,spawns:[1],items:[9,7],hiddenItems:[]};
 const display={7:{name:"Seven",market:true,icon:"seven"},9:{name:"Nine",market:false,icon:"nine"}};
 const {id,n,x,y,...vExtra}=v;
 const {id:nodeId,kind,level,zone,x:gx,y:gy,items,hiddenItems,...gExtra}=g;
 const fixtures={
  vistaMetadata:[{payload:'{"schema":1}'}],
  vistaCatalogue:[{vista_id:id,number:n,x,y,expansion:"arr",payload:JSON.stringify(vExtra)}],
  gatheringMetadata:[{payload:'{"schema":1}'}],
  gatheringDisplay:Object.entries(display).map(([k,r])=>({source_item_id:+k,...r,market:Number(r.market)})),
  gatheringCatalogue:[{id:nodeId,kind,level,zone,x:gx,y:gy,items:JSON.stringify(items),hiddenItems:JSON.stringify(hiddenItems),payload:JSON.stringify({...gExtra,_sourceOrdinal:0})}]
 };
 const c={status:async()=>({datasetVersion:"v5"}),query:async(name,p,version)=>({datasetVersion:version,rows:fixtures[name]})};
 assert.equal(compareStaticCatalogues({schema:1,groups:{arr:[v]}},(await readVistaCatalogue(c)).data,"vista").status,"PASS");
 const result=await readGatheringCatalogue(c);
 const legacy={schema:1,items:display,nodes:[g]};
 assert.equal(compareStaticCatalogues(legacy,result.data,"gathering").status,"PASS");
 result.data.nodes[0].items.reverse();
 assert.equal(compareStaticCatalogues(legacy,result.data,"gathering").status,"DIFF");
});

test("Duty adapter preserves original IDs, reward order, nullable display fields and unlock details",async()=>{
 const {readDutyCatalogue,compareStaticCatalogues}=await import("./static-adapters.mjs");
 const legacy={schema:1,rows:[{id:20,name:"Duty",type:"Dungeon",expansion:"A Realm Reborn",level:24,loot:[9,7],unlock:[66050],banner:null,patch:"2.0",ilvl:0}],items:{"7":{name:null,icon:null,category:"Other"},"9":{name:"Reward",icon:"icon",category:"Other"}},details:{"20":{quests:[{id:66050}],bosses:[{order:1,loot:[9]}]}}};
 const fixtures={dutyMetadata:[{payload:'{"schema":1}'}],dutyDisplay:Object.entries(legacy.items).map(([k,r])=>({source_item_id:+k,...r})),dutyCatalogue:[{id:20,duty_id:10,name:"Duty",type:"Dungeon",expansion:"A Realm Reborn",level:24,loot:"[9,7]",payload:JSON.stringify({_sourceOrdinal:0,unlock:[66050],banner:null,patch:"2.0",ilvl:0})}],dutyAllDetails:[{catalogue_id:20,payload:JSON.stringify(legacy.details["20"])}]};
 const client={status:async()=>({datasetVersion:"v6"}),query:async(name,p,version)=>({datasetVersion:version,rows:fixtures[name]})};
 const actual=(await readDutyCatalogue(client)).data;
 assert.equal(compareStaticCatalogues(legacy,actual,"duty").status,"PASS");
 actual.rows[0].loot.reverse();
 assert.equal(compareStaticCatalogues(legacy,actual,"duty").status,"DIFF");
});

test("Gear catalogue preserves set preference, members and image references",async()=>{
 const {readGearCatalogue,compareGearCatalogues}=await import("./static-adapters.mjs");
 const legacy={schema:1,updatedAt:"test",sets:{a:{name:"A",members:[{id:7,lodestone:"abc",icon:"icon"}],shots:[{label:"set",url:"image"}],source:"a"},b:{name:"B",members:[],shots:[],source:"b"}},items:{7:["b","a"]}};
 const fixtures={gearMetadata:[{payload:'{"schema":1,"updatedAt":"test"}'}],gearCatalogue:Object.entries(legacy.sets).map(([id,{name,...extra}])=>({id,name,payload:JSON.stringify(extra)})),gearLinks:[{source_item_id:7,set_id:"b",ordinal:0},{source_item_id:7,set_id:"a",ordinal:1}]};
 const client={status:async()=>({datasetVersion:"v8"}),query:async(name,p,version)=>({datasetVersion:version,rows:fixtures[name]})};
 const actual=(await readGearCatalogue(client)).data;
 assert.equal(compareGearCatalogues(legacy,actual).status,"PASS");
 actual.items[7].reverse();
 assert.equal(compareGearCatalogues(legacy,actual).status,"DIFF");
 fixtures.gearLinks[1].ordinal=2;
 await assert.rejects(readGearCatalogue(client),/Invalid gear link order/);
});

test("Collections adapter preserves category-local IDs and existing presentation",async()=>{
 const {readCollections,compareCollections,normalizeCatalogue,COLLECTION_CATEGORIES}=await import("./collections-adapter.mjs");
 const raw={id:1,name:" Test ",sources:[{type:"Achievement",text:"A"},{type:"Achievement",text:"A"}],icon:"/icon.png",image:"",item_id:7,tradeable:true};
 const fixtures=Object.fromEntries(Object.entries(COLLECTION_CATEGORIES).map(([k,source])=>[source,[{source_key:"1",payload:JSON.stringify(raw)}]]));
 const c={status:async()=>({datasetVersion:"v8"}),query:async(name,p,version)=>({datasetVersion:version,rows:name==="marketableIds"?[{item_id:7}]:fixtures[p.category]})};
 const actual=await readCollections(c);
 const old={catalogue:Object.fromEntries(Object.keys(COLLECTION_CATEGORIES).map(k=>[k,normalizeCatalogue({count:1,results:[raw]})])),marketable:[7]};
 assert.equal(compareCollections(old,actual).status,"PASS");
 assert.equal(actual.catalogue.mounts[0].id,"1");
 assert.deepEqual(actual.catalogue.mounts[0].sources,["Osiągnięcia · A"]);
 fixtures.mounts[0].source_key="2";
 await assert.rejects(readCollections(c),/Collection ID mismatch/);
});

test("Finder keeps typed source data and rejects mixed dataset versions",async()=>{
 const {createFinderSession}=await import("./finder-adapter.mjs");
 let version="v9";
 const records={finderItem:[{id:2,name:"Shard",description:"",icon:20001,untradable:0,slot_id:0,equip_level:1,item_level:1,job_category_name:"All Classes",jobs:'["CRP"]',marketable:1}],finderExtract:[{source_id:2,item_id:2,payload:"{}"}],finderSources:[{ordinal:0,type:3,payload:'{"data":[{"npcId":7}]}'},{ordinal:1,type:1,payload:'{"data":[{"id":"7"}]}'}],finderReference:[{name:"Shard"}]};
 const client={status:async()=>({datasetVersion:"v9"}),query:async name=>({datasetVersion:version,rows:records[name]})};
 const finder=await createFinderSession(client);
 const item=await finder.item(2);
 assert.equal(item.row_id,2);
 assert.equal(item.fields.Icon.path,"ui/icon/020000/020001.tex");
 assert.equal(item.fields.ClassJobCategory.fields.CRP,true);
 assert.deepEqual((await finder.extracts(2)).sources,[{type:3,data:[{npcId:7}]},{type:1,data:[{id:"7"}]}]);
 assert.equal(await finder.reference("Item",2),"Shard");
 version="v10";
 await assert.rejects(finder.item(2),/Invalid Finder response/);
});
