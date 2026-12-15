import test from "node:test";
import assert from "node:assert/strict";
import {readBlueAndArmoire} from "./static-adapters.mjs";
const spell=i=>({id:i,action_id:i+100,number:i+1,name:"Spell "+i,rank:1,description:"Description"});
const cabinet=i=>({id:i,item_id:i+1000,category_id:1,subcategory_id:0,name:"Item "+i,icon:i});
function fake(blue,armoire){
 const calls=[];
 return {calls,status:async()=>({datasetVersion:"v9"}),query:async(name,p,v)=>{
  assert.equal(v,"v9");calls.push([name,p.offset]);
  return {datasetVersion:v,rows:({blue,armoire})[name].slice(p.offset,p.offset+p.limit)};
 }};
}
test("Blue and Cabinet full pages preserve canonical IDs and presentation",async()=>{
 const blue=Array.from({length:201},(_,i)=>spell(i));
 const armoire=Array.from({length:400},(_,i)=>cabinet(i));
 const c=fake(blue,armoire),r=await readBlueAndArmoire(c);
 assert.deepEqual(r,{datasetVersion:"v9",blue,armoire});
 assert.deepEqual(c.calls,[["blue",0],["blue",200],["armoire",0],["armoire",200],["armoire",400]]);
});
test("Blue and Cabinet reject duplicates, invalid item links and changed version",async()=>{
 await assert.rejects(readBlueAndArmoire(fake([spell(1),spell(1)],[cabinet(1)])),/Invalid Blue/);
 await assert.rejects(readBlueAndArmoire(fake([spell(1),{...spell(2),number:2}],[cabinet(1)])),/Duplicate Blue/);
 await assert.rejects(readBlueAndArmoire(fake([spell(1)],[{...cabinet(1),item_id:null}])),/Invalid Cabinet/);
 await assert.rejects(readBlueAndArmoire(fake([spell(1)],[cabinet(1),cabinet(1)])),/Invalid Cabinet/);
 await assert.rejects(readBlueAndArmoire({status:async()=>({datasetVersion:"v9"}),query:async()=>({datasetVersion:"other",rows:[spell(1)]})}),/Invalid catalogue response/);
});
