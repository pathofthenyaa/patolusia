'use strict';
const T=require('../js/ffxiv-treasure-templates.js'),M=require('../js/ffxiv-treasure-matcher.js');
function run(T,M){
 const W=192,H=166,make=(seed,w=W,h=H,transform=(x,y)=>[x,y],light=0,noise=0,marker=false)=>({width:w,height:h,data:Uint8ClampedArray.from({length:w*h*4},(_,i)=>{if(i%4===3)return 255;const p=Math.floor(i/4),x=p%w,y=Math.floor(p/w),[a,b]=transform(x,y);if(marker&&Math.abs(x-w/2)<9&&Math.abs(y-h/2)<9&&Math.abs(Math.abs(x-w/2)-Math.abs(y-h/2))<2)return i%4===0?230:20;return Math.round(115+29*Math.sin(a*(.10+seed*.009)+b*.071)+26*Math.cos(b*(.11+seed*.006)-a*.062)+17*Math.sin((a+b)*(.13+seed*.011))+13*Math.cos((a-b)*(.22+seed*.007))+light+noise*Math.sin(p*12.9898));})});
 const rect={x:0,y:0,width:W,height:H},q=M.rectQuad(rect),templates=Array.from({length:32},(_,i)=>({map:i+1,spotIds:[String(i+1)],items:[i+100],feature:T.feature(T.raster(make(i+1),rect))}));
 const cases=[["exact",make(11),q],["brightness +30",make(11,W,H,undefined,30),q],["darkness -35",make(11,W,H,undefined,-35),q],["noise",make(11,W,H,undefined,0,13),q],["red X",make(11,W,H,undefined,0,0,true),q],["scaled 2x",make(11,W*2,H*2,(x,y)=>[x/2,y/2]),M.rectQuad({x:0,y:0,width:W*2,height:H*2})],["auto center",make(11),null],["embedded",make(11,W*2,H*2,(x,y)=>[x-W/2,y-H/2],0,0,true),M.rectQuad({x:W/2,y:H/2,width:W,height:H})],["slight translation",make(11,W,H,(x,y)=>[x+3,y-3]),q],["wrong image",make(83),q]];
 const results=cases.map(([name,im,quad])=>{const r=M.rank(im,templates,{quad});return {name,top:r.matches[0]?.map??null,top5:r.matches.some(v=>v.map===11),score:Number((r.matches[0]?.score??-1).toFixed(3)),status:r.status};});
 const flat=M.rank({width:W,height:H,data:new Uint8ClampedArray(W*H*4).fill(255)},templates,{quad:q});if(flat.status!=="no-match")throw Error("flat image accepted");
 for(const r of results.slice(0,8))if(r.top!==11)throw Error("Synthetic regression: "+JSON.stringify(r));
 return results;
}
console.table(run(T,M));
