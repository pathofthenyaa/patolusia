import test from "node:test";
import assert from "node:assert/strict";
import {createHousingSession,filterHousing} from "./housing-adapter.mjs";
const raw=(id,extra={})=>({id,name:"Table "+id,description:"Description",icon:1234,category_id:77,category_name:"Tables",search_category_id:1,dye_count:0,untradable:0,photo_hash:null,marketable:1,...extra});
function client(rows){return {status:async()=>({datasetVersion:"v10"}),query:async(n,p,v)=>({datasetVersion:v,rows:n==="housingItem"?rows.filter(r=>r.id===p.id):rows.slice(p.offset,p.offset+p.limit)})};}
test("Housing preserves IDs, dye count, chairs and photo hash; filters locally",async()=>{
 const c=await createHousingSession(client([raw(1,{name:"Élégant Bed",category_id:57,search_category_id:68,dye_count:2,photo_hash:"cd1496f3220"}),raw(2,{untradable:1,marketable:0}),raw(3)]));
 const rows=await c.catalogue();
 assert.equal(rows[0].photoHash,"cd1496f3220");assert.equal(rows[0].fields.DyeCount,2);assert.equal(rows[0].fields.Icon.path,"ui/icon/001000/001234.tex");
 assert.deepEqual(filterHousing(rows,{category:"chairs",name:"elegant bed",dye:"yes",trade:"yes"}).map(r=>r.row_id),[1]);
 assert.deepEqual(filterHousing(rows,{category:"77",dye:"no",trade:"no"}).map(r=>r.row_id),[2]);
 assert.deepEqual(await c.item(1),rows[0]);
 assert.throws(()=>filterHousing(rows,{category:"999"}),/Invalid Housing category/);
});
test("Housing paginates and rejects duplicate or malformed records",async()=>{
 const rows=Array.from({length:501},(_,i)=>raw(i+1));
 assert.equal((await (await createHousingSession(client(rows))).catalogue()).length,501);
 await assert.rejects((await createHousingSession(client([raw(1),raw(1)]))).catalogue(),/Duplicate Housing/);
 await assert.rejects((await createHousingSession(client([raw(1,{photo_hash:"bad"})]))).catalogue(),/Invalid Housing/);
});
