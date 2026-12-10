'use strict';
const assert=require('node:assert/strict'),T=require('../js/ffxiv-treasure-templates.js'),idx=require('../ffxiv-tools/data/treasure-index.json');
const im={width:256,height:256,data:Uint8ClampedArray.from({length:256*256*4},(_,i)=>i%4===3?255:(Math.floor(i/4)%256*19+Math.floor(i/1024)*37)%256)};
const map=idx.maps[0],s={map:map.id,id:"a",item:1,rawCoords:{x:0,y:0}},p=T.cropRect(map,s,2048,2048);
assert(Math.abs(p.x+p.width/2-1024)<1e-10);
const rr=T.raster(im,{x:-50,y:-50,width:100,height:100});assert(rr.mask.some(x=>x===0)&&rr.mask.some(x=>x===1));
const ts=T.buildForMap(map,[s,{...s,id:"b",item:2}],im);assert.equal(ts.length,1);assert.equal(ts[0].spotIds.length,2);assert(ts[0].feature.energy>0);
(async()=>{const r=await T.buildIndex({...idx,maps:idx.maps.slice(0,2)},{loader:async url=>{if(url===idx.maps[1].image)throw Error("test");return im;}});assert.equal(r.failed.length,1);assert(r.templates.length>0);console.log("Treasure templates PASS");})().catch(e=>{console.error(e);process.exitCode=1;});
