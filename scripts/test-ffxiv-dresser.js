"use strict";
const assert=require("node:assert/strict"),D=require("../js/ffxiv-dresser.js");
async function run(){
assert.equal(D.itemURL(16042),"https://www.garlandtools.org/db/doc/item/en/3/16042.json");
assert.throws(()=>D.id(-1));assert.throws(()=>D.modelURL("../x","1"));assert.throws(()=>D.assetURL("bad","obj"));
const hash="A".repeat(32),meta={sets:[{name:"Other",models:[{obj:hash,diffuse:hash}]},{name:"Miqo'te Female",models:[{obj:hash,diffuse:hash}]}]};
assert.equal(D.parseModel(meta,"Miqo'te Female").name,"Miqo'te Female");assert.equal(D.parseModel(meta,"Missing").name,"Other");
assert.deepEqual(D.normalize({race:"bad",equipment:{head:{id:123},body:{id:0},unknown:{id:1}}}).equipment,{head:{id:123}});
const calls=[],steps=[],fetcher=async url=>{calls.push(url);return {ok:true,json:async()=>url.includes("/doc/")?{item:{name:"Test",slot:"Body",models:["12-1"]}}:meta,text:async()=>"v 0 0 0\nf 1 2 3\n",arrayBuffer:async()=>new Uint8Array([137,80,78,71,13,10,26,10]).buffer};};
const r=await D.probe(16042,"Miqo'te Female",s=>steps.push(s),{fetcher});assert.equal(r.variant,"Miqo'te Female");assert.equal(calls.length,4);assert.equal(calls[1],D.modelURL("Body","12-1"));assert.equal(calls[2],D.assetURL(hash,"obj"));assert.equal(steps.filter(s=>s.status==="pass").length,4);
const failed=[];await assert.rejects(D.probe(1,"Other",s=>failed.push(s),{fetcher:async()=>{throw new TypeError("fetch");}}),/CORS/);assert.equal(failed.at(-1).status,"fail");
await assert.rejects(D.request("test","obj",{fetcher:async()=>({ok:true,text:async()=>"<html>"})}),/OBJ/);
await assert.rejects(D.request("test","png",{fetcher:async()=>({ok:true,arrayBuffer:async()=>new Uint8Array(8).buffer})}),/PNG/);
console.log("Dresser: 16 assertions PASS");
}
run().catch(e=>{console.error(e);process.exitCode=1;});