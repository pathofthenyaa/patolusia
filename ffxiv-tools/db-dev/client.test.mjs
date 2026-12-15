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
