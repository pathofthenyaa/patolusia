'use strict';
const assert=require('node:assert/strict'),T=require('../js/ffxiv-treasure-title.js');
async function run(){
 const maps=[{id:862,name:'Living Memory'},{id:492,name:'Kholusia'}],quad=[{x:0,y:0},{x:1,y:0},{x:1,y:1},{x:0,y:1}],im={width:600,height:520,data:new Uint8ClampedArray(600*520*4).fill(255)};
 // Synthetic title strip on every edge; mock OCR isolates orientation selection logic.
 const projection=q=>(u,v)=>({x:u*500,y:v*520}),pixels=new Uint8ClampedArray(im.data.length);
 for(let y=10;y<25;y++)for(let x=10;x<200;x++){const i=(y*600+x)*4;pixels.fill(255,i,i+4);}
 im.data=pixels;
 let n=0;const r=await T.readPhotoOrientations(im,quad,projection,maps,async()=>({text:++n===2?'Living Memory':'?',confidence:0}));
 assert.equal(r.match.map,862);assert.equal(r.rotation,90);assert.equal(r.attempts.length,4);
 n=0;const conflict=await T.readPhotoOrientations(im,quad,projection,maps,async()=>({text:++n%2?'Living Memory':'Kholusia',confidence:0}));
 assert.equal(conflict.status,'ambiguous');assert.equal(conflict.match,null);
 const none=await T.readPhotoOrientations(im,quad,projection,maps,async()=>({text:'?',confidence:0}));assert.equal(none.match,null);
 const cancelled=await T.readPhotoOrientations(im,quad,projection,maps,async()=>{throw Error('must not read')},()=>false);assert.equal(cancelled.status,'cancelled');
 const noGeometry=await T.readPhotoOrientations(im,null,projection,maps,async()=>{});assert.equal(noGeometry.status,'no-geometry');
 console.log('8 photo OCR checks PASS');
}
run().catch(e=>{console.error(e);process.exitCode=1;});