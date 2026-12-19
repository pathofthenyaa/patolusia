import test from "node:test";
import assert from "node:assert/strict";
import {readBlueSpells} from "./blue-adapter.mjs";

const spell=(id,number,name)=>({id,action_id:id+100,number,name,rank:1,description:"Opis"});
const record=(id,name,sources=[])=>({source_key:String(id),payload:JSON.stringify({id,name,sources})});
function client(blue,collect=[]){
 return {status:async()=>({datasetVersion:"snapshot-A"}),query:async(name,params,v)=>({datasetVersion:v,rows:(name==="blue"?blue:collect).slice(params.offset,params.offset+params.limit)})};
}
test("Blue Mage uses canonical game spell IDs and joins Collect sources by name",async()=>{
 const result=await readBlueSpells(client([spell(20,2,"Flame Thrower"),spell(10,1,"Water Cannon")],[record(99,"Water Cannon",[{type:"Dungeon",text:"A dungeon"}])]));
 assert.deepEqual(result.spells.map(s=>s.id),[10,20]);
 assert.deepEqual(result.spells[0].sources,["Dungeon · A dungeon"]);
 assert.deepEqual(result.spells[1].sources,[]);
});
test("Blue Mage rejects duplicate spell numbers",async()=>{
 await assert.rejects(readBlueSpells(client([spell(10,1,"First"),spell(11,1,"Second")])),/Powtórzony numer/);
});
test("Blue Mage keeps the XIVAPI icon URL from Collect records",async()=>{
 const icon="https://v2.xivapi.com/api/asset?format=webp&path=ui%2Ficon%2F072000%2F072203_hr1.tex";
 const collect={id:99,name:"Water Cannon",icon,sources:[]};
 const rows=[{source_key:"99",payload:JSON.stringify(collect)}];
 const result=await readBlueSpells(client([spell(10,1,"Water Cannon")],rows));
 assert.equal(result.spells[0].icon,icon);
});
