'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const h=fs.readFileSync(path.join(__dirname,'../games/ffxiv-treasure.html'),'utf8'),code=h.split('\n').find(l=>l.startsWith('$("match").onclick='));
async function scenario(manual,match,firstStatus='candidate'){
 const nodes=new Map(),$=id=>{if(!nodes.has(id))nodes.set(id,{checked:manual,replaceChildren(){}});return nodes.get(id);},query={width:901,height:1600,data:new Uint8ClampedArray(4)},quad=[{x:3,y:4}],detected=[{x:10,y:20}],calls=[],reports=[];
 const M={rectQuad:()=>quad,parchmentQuad:q=>{assert.equal(q,query);return detected;},projection:()=>{}};
 const OCR={photoGeometry:(manual,detected,title)=>({quad:manual,liveQuad:!manual&&title?.match?detected:null,rotationHint:!manual&&title?.match?title.rotation:null}),recognizePhoto:async(q,d)=>{assert.equal(q,query);assert.equal(d,detected);calls.push('ocr');return {status:match?'read':'no-match',match,rotation:90};}};
 const rankLocal=async(q,t,o)=>{calls.push(o);return {status:calls.length===2?firstStatus:'candidate',matches:[]};};
 const run=new Function('$','M','FFXIVTreasureTitle','rankLocal','rememberDiagnostic','rgbaImage','photoRect','query','setup',setupCode()+code+';return $("match").onclick();');
 function setupCode(){return 'let data={maps:{}},photo={naturalWidth:901,naturalHeight:1600},busy=false,liveActive=false,loadTask=null,prepared={templates:[{map:862}]},run=0;const D={id:()=>"test"},clearDiagnostic=()=>{},matchOptions=q=>({quad:q,liveQuad:null,limit:6}),matchMessage=()=>"",showMatches=async()=>{};';}
 await run($,M,OCR,rankLocal,(...args)=>reports.push(args),()=>query,()=>({x:1,y:2,w:3,h:4}),query);
 assert.equal(calls[0],'ocr');assert.equal(calls[1].quad,manual?quad:null);assert.equal(calls[1].map,match?862:undefined);
 assert.equal(calls[1].rotationHint,match?(manual?null:90):undefined);
 assert.equal(reports.length,1);assert.equal(reports[0][4].capture.manual,manual);
 if(firstStatus==='no-match'&&match){assert.equal(calls.length,3);assert.equal(calls[2].map,undefined);assert.equal(calls[2].quad,manual?quad:null);assert.equal(reports[0][4].title.filterFallback,true);}
}
async function run(){await scenario(true,{map:862,name:'Living Memory'});await scenario(false,{map:862,name:'Living Memory'});await scenario(true,null);await scenario(true,{map:862,name:'Living Memory'},'no-match');console.log('4 photo integration scenarios PASS');}
run().catch(e=>{console.error(e);process.exitCode=1;});