/* Local title OCR: only an unambiguous known English zone may restrict the visual search. */
(function(root,factory){const api=factory();if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.FFXIVTreasureTitle=api;})(typeof globalThis!=="undefined"?globalThis:this,function(){
"use strict";
const normalize=s=>String(s||"").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g,"");
function distance(a,b){let p=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const n=[i];for(let j=1;j<=b.length;j++)n[j]=Math.min(p[j]+1,n[j-1]+1,p[j-1]+Number(a[i-1]!==b[j-1]));p=n;}return p[b.length];}
function identify(text,confidence,maps){const key=normalize(text);if(!Number.isFinite(confidence)||confidence<0||confidence>100||key.length<5)return null;const ranked=Object.values(maps).map(m=>({map:m.id,name:m.name,distance:distance(key,normalize(m.name))})).sort((a,b)=>a.distance-b.distance);const top=ranked[0],next=ranked[1];if(!top)return null;const gap=next?next.distance-top.distance:Infinity;if(top.distance===0){if(gap<2||(confidence<75&&key.length<7))return null;return {...top,method:"exact"};}if(confidence<75)return null;const limit=key.length>=10?2:key.length>=7?1:0;if(top.distance>limit||gap<3)return null;return {...top,method:"fuzzy"};}
function titlePixels(im,project,{cropWidth=500,cropHeight=75,smooth=false}={}){const w=cropWidth,h=cropHeight,mask=new Uint8Array(w*h),counts=new Uint16Array(h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const p=project((x+.5)/600,(y+.5)/520),xx=Math.floor(p.x),yy=Math.floor(p.y);if(xx<0||yy<0||xx>=im.width||yy>=im.height)continue;const i=(yy*im.width+xx)*4,fx=p.x-xx,fy=p.y-yy,ix=xx+1<im.width?4:0,iy=yy+1<im.height?im.width*4:0,sample=k=>smooth?(im.data[i+k]*(1-fx)+im.data[i+ix+k]*fx)*(1-fy)+(im.data[i+iy+k]*(1-fx)+im.data[i+iy+ix+k]*fx)*fy:im.data[i+k],r=sample(0),g=sample(1),b=sample(2);if(Math.min(r,g,b)>170&&Math.max(r,g,b)-Math.min(r,g,b)<55){mask[y*w+x]=1;counts[y]++;}}const threshold=Math.max(5,Math.max(...counts)*.12);let start=0,end=-1,best=0;for(let i=0;i<h;){if(counts[i]<threshold){i++;continue;}let j=i,sum=0;while(j<h&&counts[j]>=threshold)sum+=counts[j++];if(sum>best){best=sum;start=i;end=j-1;}i=j;}if(end-start<7)return null;let left=w,right=-1;for(let x=0;x<w;x++){let n=0;for(let y=start;y<=end;y++)n+=mask[y*w+x];if(n>=2){left=Math.min(left,x);right=x;}}if(right-left<20||right-left>490)return null;const pad=12,width=right-left+1+2*pad,height=end-start+1+2*pad,data=new Uint8ClampedArray(width*height*4).fill(255);for(let y=start;y<=end;y++)for(let x=left;x<=right;x++)if(mask[y*w+x]){const i=((y-start+pad)*width+x-left+pad)*4;data[i]=data[i+1]=data[i+2]=0;}return {width,height,data};}
const CDN="https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/";let library=null;
function load(){if(globalThis.Tesseract)return Promise.resolve(globalThis.Tesseract);if(library)return library;library=new Promise((resolve,reject)=>{const s=document.createElement("script");s.src=CDN+"tesseract.min.js";s.async=true;s.onload=()=>globalThis.Tesseract?resolve(globalThis.Tesseract):reject(Error("OCR unavailable"));s.onerror=()=>{s.remove();reject(Error("OCR download failed"));};document.head.append(s);}).catch(e=>{library=null;throw e;});return library;}
let workerPromise=null;
function worker(){if(!workerPromise)workerPromise=load().then(async T=>{const w=await T.createWorker("eng",1,{workerPath:CDN+"worker.min.js",corePath:"https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0",langPath:"https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0_best_int"});try{await w.setParameters({tessedit_pageseg_mode:"7"});return w;}catch(e){await w.terminate();throw e;}}).catch(e=>{workerPromise=null;throw e;});return workerPromise;}
async function recognize(im,quad,projection,maps){if(!quad)return {status:"no-geometry"};const pixels=titlePixels(im,projection(quad));if(!pixels)return {status:"no-title"};let timer;try{const task=(async()=>{const c=document.createElement("canvas");c.width=pixels.width;c.height=pixels.height;c.getContext("2d").putImageData(new ImageData(pixels.data,pixels.width,pixels.height),0,0);const w=await worker(),r=await w.recognize(c),text=String(r.data.text||"").trim(),confidence=r.data.confidence;return {status:"read",text,confidence,match:identify(text,confidence,maps)};})();return await Promise.race([task,new Promise(resolve=>{timer=setTimeout(()=>resolve({status:"timeout"}),6500);})]);}catch(e){return {status:"unavailable",error:String(e.message||e)};}finally{clearTimeout(timer);}}

/* Photo OCR considers every possible top edge. Keep live OCR unchanged. */
async function readPhotoOrientations(im,quad,projection,maps,read,active=()=>true){
 if(!quad)return {status:"no-geometry",match:null};
 const attempts=[],hits=[];
 for(let n=0;n<8;n++){if(n===4&&hits.length)break;
  if(!active())return {status:"cancelled",match:null,attempts};
  const k=n%4,q=quad.slice(k).concat(quad.slice(0,k)),rotation=k*90;
  let pixels;try{pixels=titlePixels(im,projection(q),{cropWidth:n<4?365:500,cropHeight:95,smooth:true});}catch(e){continue;}
  if(!pixels)continue;
  const r=await read(pixels);if(!active())return {status:"cancelled",match:null,attempts};
  const text=String(r.text||"").trim(),confidence=r.confidence,match=identify(text,confidence,maps);
  const entry={text,confidence,rotation,match,crop:n<4?"narrow":"wide"};attempts.push(entry);
  if(match){hits.push(entry);if(match.method==="exact"&&confidence>=75)break;}
 }
 const exact=hits.filter(h=>h.match.method==="exact"),pool=exact.length?exact:hits;
 if(!pool.length)return {status:"no-match",match:null,attempts};
 if(new Set(pool.map(h=>h.match.map)).size!==1)return {status:"ambiguous",match:null,attempts};
 pool.sort((a,b)=>a.match.distance-b.match.distance||b.confidence-a.confidence);
 const best=pool[0],rotation=pool.every(h=>h.rotation===best.rotation)?best.rotation:null;
 return {status:"read",...best,rotation,attempts};
}
async function recognizePhoto(im,quad,projection,maps,active=()=>true){
 if(!quad)return {status:"no-geometry",match:null};
 let timer,expired=false;
 const current=()=>!expired&&active();
 try{
  const read=async pixels=>{const c=document.createElement("canvas");c.width=pixels.width;c.height=pixels.height;c.getContext("2d").putImageData(new ImageData(pixels.data,pixels.width,pixels.height),0,0);const w=await worker();if(!current())return {};const r=await w.recognize(c);return r.data;};
  return await Promise.race([readPhotoOrientations(im,quad,projection,maps,read,current),new Promise(resolve=>{timer=setTimeout(()=>{expired=true;resolve({status:"timeout",match:null});},6500);})]);
 }catch(e){return {status:"unavailable",match:null,error:String(e.message||e)};}finally{clearTimeout(timer);expired=true;}
}
function photoGeometry(manual,detected,title){if(!detected||!title?.match)return {quad:manual,liveQuad:null,rotationHint:null};if(!manual)return {quad:null,liveQuad:detected,rotationHint:title.rotation};const xs=manual.map(p=>p.x),ys=manual.map(p=>p.y),left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys),w=right-left,h=bottom-top;const dx=detected.map(p=>p.x),dy=detected.map(p=>p.y),dw=Math.max(...dx)-Math.min(...dx),dh=Math.max(...dy)-Math.min(...dy);const contains=detected.every(p=>p.x>=left-w*.12&&p.x<=right+w*.12&&p.y>=top-h*.12&&p.y<=bottom+h*.12);if(contains&&dw>=w*.55&&dh>=h*.55)return {quad:null,liveQuad:detected,rotationHint:title.rotation};return {quad:manual,liveQuad:null,rotationHint:null};}
return {normalize,distance,identify,titlePixels,recognize,recognizePhoto,readPhotoOrientations,photoGeometry};
});