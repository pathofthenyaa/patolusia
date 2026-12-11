/* Immutable per-analysis diagnostic. The export never reads a later camera frame. */
(function(root,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.FFXIVTreasureDiagnostic=api;})(typeof globalThis!=="undefined"?globalThis:this,function(){
"use strict";
let sequence=0;
function id(now=new Date(),random=()=>globalThis.crypto?.randomUUID?.()){return now.toISOString().replace(/[:.]/g,"-")+"-"+(random()||String(++sequence));}
function snapshot(record,frame=null){const copy=JSON.parse(JSON.stringify(record));if(!copy.captureId||!copy.release||!["photo","live"].includes(copy.mode))throw Error("Invalid diagnostic identity");if(copy.mode==="live"){if(frame&&frame.captureId===copy.captureId&&frame.width===copy.image.width&&frame.height===copy.image.height&&typeof frame.png==="string"&&frame.png.startsWith("data:image/png;base64,"))copy.framePng=frame.png;else copy.frameExportError="Missing or mismatched captured frame";}return Object.freeze(copy);}
function filename(r){return "treasure-"+r.mode+"-v"+r.release+"-"+r.captureId+".json";}
function exportReport(record,now=new Date()){if(!record)throw Error("No diagnostic");return {name:filename(record),json:JSON.stringify({...record,exportedAt:now.toISOString()},null,2)};}
return {id,snapshot,filename,exportReport};
});