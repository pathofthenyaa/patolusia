'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const h=fs.readFileSync(path.join(__dirname,'../games/ffxiv-treasure.html'),'utf8');
const code=h.match(/^function zoomCrop\(.*$/m)[0]+'\n'+h.match(/^function liveViewCrop\(.*$/m)[0];
const {liveViewCrop,zoomCrop}=new Function(code+';return {liveViewCrop,zoomCrop};')();
for(const [w,height,z] of [[1080,1920,1],[1920,1080,1],[1080,1920,8],[1920,1080,3],[640,640,2]]){
 const r=liveViewCrop(w,height,z),q=liveViewCrop(w,height,1);
 assert.ok(Math.abs(r.width/r.height-218/189)<1e-9);
 assert.ok(Math.abs(r.x*2+r.width-w)<1e-8&&Math.abs(r.y*2+r.height-height)<1e-8);
 assert.ok(Math.abs(r.width*z-q.width)<1e-8&&r.width<=w&&r.height<=height);
}
assert.equal(zoomCrop(1920,1080,3).height,360);
assert.ok(!h.includes('--live-aspect')&&h.includes('aspect-ratio:218 / 189'));
console.log('7 live viewport checks PASS');
