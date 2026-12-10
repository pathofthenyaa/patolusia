/* Local image matching prototype. */
(function(root){"use strict";
const W=32,H=28;
function signature(pixels,w=W,h=H){if(pixels.length!==w*h*4)throw Error("Invalid pixels");const g=new Float32Array(w*h),mask=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let i=y*w+x,j=i*4;g[i]=.299*pixels[j]+.587*pixels[j+1]+.114*pixels[j+2];mask[i]=pixels[j+3]>200&&!(Math.abs(x-(w-1)/2)<4&&Math.abs(y-(h-1)/2)<4)&&!(pixels[j]>pixels[j+1]*1.5&&pixels[j]>pixels[j+2]*1.5&&pixels[j]>90)?1:0;}return {g,mask,w,h};}
function score(a,b){if(a.w!==b.w||a.h!==b.h)return -1;let n=0,sx=0,sy=0,xx=0,yy=0,xy=0,gn=0,gxx=0,gyy=0,gxy=0;for(let y=1;y<a.h-1;y++)for(let x=1;x<a.w-1;x++){let i=y*a.w+x;if(!a.mask[i]||!b.mask[i])continue;let u=a.g[i],v=b.g[i];n++;sx+=u;sy+=v;xx+=u*u;yy+=v*v;xy+=u*v;for(const k of [1,a.w])if(a.mask[i+k]&&a.mask[i-k]&&b.mask[i+k]&&b.mask[i-k]){let dx=a.g[i+k]-a.g[i-k],dy=b.g[i+k]-b.g[i-k];gn++;gxx+=dx*dx;gyy+=dy*dy;gxy+=dx*dy;}}if(n<a.w*a.h*.45||gn<100)return -1;let vx=xx-sx*sx/n,vy=yy-sy*sy/n;if(vx/n<16||vy/n<16||gxx<1||gyy<1)return -1;return .55*(xy-sx*sy/n)/Math.sqrt(vx*vy)+.45*gxy/Math.sqrt(gxx*gyy);}
function crop(row,width,height,scale=1){return {x:(row.rawX+1024)*width/2048,y:(row.rawY+1024)*height/2048,w:196.2*scale*width/2048,h:170.1*scale*height/2048};}
function marker(row,map){return {x:((row.rawX+(map.offsetX??0))*(map.size/100)+1024)/2048,y:((row.rawY+(map.offsetY??0))*(map.size/100)+1024)/2048};}
function group(rows){const out=new Map();for(const r of rows){const key=[r.map,r.rawX,r.rawY].join(":");if(!out.has(key))out.set(key,{...r,items:[]});const v=out.get(key);if(!v.items.includes(r.item))v.items.push(r.item);}return [...out.values()];}
root.FFXIVTreasure={W,H,signature,score,crop,marker,group};
})(typeof window==="undefined"?globalThis:window);
