/* Coordinate equations adapted from Teamcraft (MIT); see data/TEAMCRAFT-LICENSE.txt. */
(function(root,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.FFXIVTreasureGeometry=api;})(typeof globalThis!=="undefined"?globalThis:this,function(){
"use strict";
const EXTENT=2048;
function check(map,raw){if(!map||!raw||!Number.isFinite(map.sizeFactor)||map.sizeFactor<=0||![map.offsetX,map.offsetY,raw.x,raw.y].every(Number.isFinite))throw Error("Invalid geometry");}
function worldToTexture(map,raw){check(map,raw);const c=map.sizeFactor/100;return {x:(raw.x+map.offsetX)*c+1024,y:(raw.y+map.offsetY)*c+1024};}
function gameCoords(map,raw){const p=worldToTexture(map,raw),c=map.sizeFactor/100;const f=v=>Math.floor((41/c*(v/EXTENT)+1)*100)/100;return {x:f(p.x),y:f(p.y)};}
function mapPercent(map,raw){const p=worldToTexture(map,raw);return {x:p.x/EXTENT*100,y:p.y/EXTENT*100};}
function texturePixel(map,raw,width,height){if(![width,height].every(n=>Number.isFinite(n)&&n>0))throw Error("Invalid image dimensions");const p=worldToTexture(map,raw);return {x:p.x/EXTENT*width,y:p.y/EXTENT*height};}
// Teamcraft's finder uses raw coordinates for Decipher previews (not the full-map transform).
// This preview convention is a hypothesis pending real game screenshot calibration.
function previewCenter(raw,width,height){if(!raw||![raw.x,raw.y,width,height].every(Number.isFinite)||width<=0||height<=0)throw Error("Invalid preview geometry");return {x:(raw.x+1024)/EXTENT*width,y:(raw.y+1024)/EXTENT*height};}
function validateGeometry(index){const maps=new Map(index.maps.map(m=>[m.id,m]));let maxError=0;for(const spot of index.spots){const m=maps.get(spot.map),g=gameCoords(m,spot.rawCoords),p=mapPercent(m,spot.rawCoords),error=Math.max(Math.abs(g.x-spot.coords.x),Math.abs(g.y-spot.coords.y));maxError=Math.max(maxError,error);if(error>0.010001||p.x<0||p.x>100||p.y<0||p.y>100)throw Error("Geometry mismatch: "+spot.id);}return {spots:index.spots.length,maxError};}
async function probeTexture(url,{timeout=12000,signal}={}){if(!/^https:\/\/v2\.xivapi\.com\/api\/asset\/map\//.test(url))throw Error("Invalid texture URL");const ctl=new AbortController(),abort=()=>ctl.abort();if(signal?.aborted)abort();else signal?.addEventListener("abort",abort,{once:true});const timer=setTimeout(abort,timeout);let img;try{const r=await fetch(url,{mode:"cors",credentials:"omit",signal:ctl.signal});if(!r.ok||!/^image\//i.test(r.headers.get("content-type")||""))throw Error("Invalid texture HTTP "+r.status);img=await createImageBitmap(await r.blob());const canvas=document.createElement("canvas");canvas.width=canvas.height=1;const ctx=canvas.getContext("2d",{willReadFrequently:true});ctx.drawImage(img,0,0,1,1);ctx.getImageData(0,0,1,1);return {width:img.width,height:img.height,readable:true};}finally{clearTimeout(timer);signal?.removeEventListener("abort",abort);img?.close();}}
return {EXTENT,worldToTexture,gameCoords,mapPercent,texturePixel,previewCenter,validateGeometry,probeTexture};
});
