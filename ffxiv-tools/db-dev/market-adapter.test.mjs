import test from "node:test";
import assert from "node:assert/strict";
import {marketFilters,createMarketSession} from "./market-adapter.mjs";
import {buildQuery} from "./queries.mjs";
test("Market keeps category, role, job and level contracts",()=>{
 assert.deepEqual(marketFilters({category:"weapons",sub:"tank",from:"10",to:"90"}),{categories:[10,11,76,86],jobs:[],minLevel:10,maxLevel:90,folded:"",terms:[]});
 assert.deepEqual(marketFilters({category:"armor",role:"healer",job:"WHM",name:"Élégant Coat"}).jobs,["WHM"]);
 assert.deepEqual(marketFilters({category:"armor",role:"healer"}).jobs,["WHM","SCH","AST","SGE"]);
 assert.deepEqual(marketFilters({category:"tools",sub:"tackle",from:"bad"}).categories,[30]);
 assert.throws(()=>marketFilters({category:"armor",from:"90",to:"10"}),/Invalid level range/);
 const q=buildQuery("marketCatalogue",{...marketFilters({name:"Iron"}),limit:30});assert.ok(q.bind.includes("iron"));assert.ok(!q.sql.includes("Iron"));
});
test("Market local search and topology contain no quotes and guard version",async()=>{
 let v="v11";
 const client={status:async()=>({datasetVersion:"v11"}),query:async(n,p,version)=>{assert.equal(version,"v11");return {datasetVersion:v,rows:n==="marketCatalogue"?[{id:1,name:"Iron",icon:1234,untradable:0,marketable:1,mog:null}]:[{payload:JSON.stringify(p.kind==="worlds"?{id:1,name:"World"}:{name:"Center",worlds:[1]})}]};}};
 const m=await createMarketSession(client);const [row]=await m.search({name:"Iron"});
 assert.equal(row.row_id,1);assert.equal(row.marketable,true);assert.equal(row.mog,null);assert.equal(row.fields.Icon.path,"ui/icon/001000/001234.tex");
 assert.deepEqual(await m.topology(),{worlds:[{id:1,name:"World"}],centers:[{name:"Center",worlds:[1]}]});
 v="v12";await assert.rejects(m.search(),/Invalid Market response/);
});
