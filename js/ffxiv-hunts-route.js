(function(root,factory){if(typeof module!=="undefined"&&module.exports)module.exports=factory();else root.FFXIVHuntsRoute=factory();})(typeof globalThis!=="undefined"?globalThis:this,function(){"use strict";
const KEY="patolusia.hunts.route.v1",empty=()=>({schema:1,done:{},skipped:[],origin:null,start:null,active:null}),required=r=>Math.max(1,...r.kills);
const good=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>0&&p.x<=50&&p.y>0&&p.y<=50;
function load(raw,entries,maps){let s;try{s=JSON.parse(raw||"null");}catch(e){}const out=empty(),byId=new Map(entries.map(r=>[r.id,r]));if(s?.schema!==1)return out;
 for(const [id,n] of Object.entries(s.done||{})){const r=byId.get(id);if(r&&Number.isSafeInteger(n)&&n>0)out.done[id]=Math.min(n,required(r));}
 out.skipped=[...new Set((Array.isArray(s.skipped)?s.skipped:[]).filter(id=>byId.has(id)&&!(out.done[id]>=required(byId.get(id)))))];
 if(s.origin&&Object.hasOwn(maps,s.origin.mapId))out.origin={mapId:Number(s.origin.mapId),point:good(s.origin.point)?{x:s.origin.point.x,y:s.origin.point.y}:null};
 if(s.start!==null&&Object.hasOwn(maps,s.start))out.start=Number(s.start);
 if(byId.has(s.active))out.active=s.active;return out;}
function completedIds(s,entries){return new Set(entries.filter(r=>(s.done[r.id]||0)>=required(r)).map(r=>r.id));}
function reconcile(s,ids,entries=[]){const completed=completedIds(s,entries);return {...s,done:Object.fromEntries(Object.entries(s.done).filter(([id])=>ids.has(id)||completed.has(id))),skipped:s.skipped.filter(id=>ids.has(id)),active:ids.has(s.active)?s.active:null};}
function uncomplete(s,id){const done={...s.done};delete done[id];return {...s,done,skipped:s.skipped.filter(x=>x!==id)};}
function complete(s,r,point,ids){const next=update(s,r,"done",point),remaining=new Set(ids);remaining.delete(r.id);return {state:next,ids:remaining};}
function progress(s,ids,entries){const completed=completedIds(s,entries);return {completed:completed.size,total:new Set([...ids,...completed]).size};}

function update(s,r,action,point){const next={...s,done:{...s.done},skipped:[...s.skipped]};
 if(action==="skip"){if(!next.skipped.includes(r.id))next.skipped.push(r.id);next.active=null;return next;}
 if(action!=="kill"&&action!=="done")return s;
 next.done[r.id]=action==="done"?required(r):Math.min(required(r),(next.done[r.id]||0)+1);
 next.skipped=next.skipped.filter(id=>id!==r.id);next.origin={mapId:r.mapId,point:good(point)?{x:point.x,y:point.y}:null};next.active=next.done[r.id]<required(r)?r.id:null;return next;}
function local(a,b,m){return a&&b?Math.hypot(a.x-b.x,a.y-b.y)*m.scale:0;}
function zoneDistance(a,b,maps){if(a===b)return 0;const x=maps[a],y=maps[b];if(!x||!y)return 250;
 if(x.region===y.region)return 25+Math.hypot(x.rx-y.rx,x.ry-y.ry)/30;
 if(x.world===y.world)return 80+Math.hypot(x.wx-y.wx,x.wy-y.wy)/5;
 return 600;}
function pathCost(path,dist,start=null){let n=0,prev=start;for(const p of path){if(prev!==null)n+=dist(prev,p);prev=p;}return n;}
function improveOrder(path,dist,start=null,fixedFirst=false){let result=path.slice(),cost=pathCost(result,dist,start);
 for(let pass=0;pass<4;pass++){let changed=false;for(let i=fixedFirst?1:0;i<result.length-1;i++){for(let j=i+1;j<result.length;j++){const before=i?result[i-1]:start,after=j+1<result.length?result[j+1]:null;
 const delta=(before===null?0:dist(before,result[j])-dist(before,result[i]))+(after===null?0:dist(result[i],after)-dist(result[j],after));
 if(delta < -1e-8){result.splice(i,j-i+1,...result.slice(i,j+1).reverse());cost+=delta;changed=true;}}}if(!changed)break;}return {path:result,cost};}
function areaOrder(ids,maps,start){const dist=(a,b)=>zoneDistance(a,b,maps),sorted=ids.slice().sort((a,b)=>a-b);let best=null;
 for(const first of (start!==null&&sorted.includes(start)?[start]:sorted)){const pending=sorted.filter(id=>id!==first),path=[first];while(pending.length){const last=path[path.length-1];let k=0;for(let i=1;i<pending.length;i++)if(dist(last,pending[i])<dist(last,pending[k]))k=i;path.push(pending.splice(k,1)[0]);}
 const choice=improveOrder(path,dist,start,start!==null&&sorted.includes(start));if(!best||choice.cost<best.cost-1e-8)best=choice;}return best?.path||[];}
function nearest(points,from,m){if(!points.length)return null;if(!from)return points[0];let best=points[0],score=local(from,best,m);for(const p of points){const x=local(from,p,m);if(x<score){best=p;score=x;}}return best;}
function localPlan(rows,m,origin=null,active=null){const known=rows.filter(r=>r.points.length),unknown=rows.filter(r=>!r.points.length),locked=known.find(r=>r.id===active);let best=null;
 const starts=origin?[{point:origin,gate:null}]:m.gates.length?m.gates.map(g=>({point:g,gate:g.name})):[{point:null,gate:m.via||null}];
 for(const start of starts){let p=start.point;const pending=known.slice(),path=[];
 if(locked){const i=pending.indexOf(locked),r=pending.splice(i,1)[0],point=nearest(r.points,p,m);path.push({row:r,point});p=point;}
 while(pending.length){let idx=0,point=nearest(pending[0].points,p,m),cost=local(p,point,m);for(let i=1;i<pending.length;i++){const q=nearest(pending[i].points,p,m),v=local(p,q,m);if(v<cost){idx=i;point=q;cost=v;}}path.push({row:pending.splice(idx,1)[0],point});p=point;}
 const dist=(a,b)=>local(a.point,b.point,m),first=start.point?{point:start.point}:null;let opt=improveOrder(path,dist,first,!!locked).path;
 for(let pass=0;pass<2;pass++){for(let i=0;i<opt.length;i++){const prev=i?opt[i-1].point:start.point,next=opt[i+1]?.point||null;let selected=opt[i].point,cost=local(prev,selected,m)+local(selected,next,m);for(const q of opt[i].row.points){const c=local(prev,q,m)+local(q,next,m);if(c<cost-1e-8){selected=q;cost=c;}}opt[i]={row:opt[i].row,point:selected};}opt=improveOrder(opt,dist,first,!!locked).path;}
 const cost=pathCost(opt,dist,first);if(!best||cost<best.cost-1e-8)best={path:opt,gate:start.gate,cost};}
 const path=[...(best?.path||[]),...unknown.map(row=>({row,point:null}))];
 if(active&&path[0]?.row.id!==active){const i=path.findIndex(x=>x.row.id===active);if(i>=0)path.unshift(path.splice(i,1)[0]);}
 return {path,gate:best?.gate||null};}
function plan(rows,s,maps){const todo=rows.filter(r=>(s.done[r.id]||0)<required(r)&&!s.skipped.includes(r.id)),groups=new Map();
 for(const r of todo){if(!groups.has(r.mapId))groups.set(r.mapId,[]);groups.get(r.mapId).push(r);}
 const originMap=s.origin?.mapId??s.start,active=todo.find(r=>r.id===s.active),order=areaOrder([...groups.keys()],maps,active?.mapId??originMap);const result=[];
 for(const id of order){const current=s.origin?.mapId===id,lp=localPlan(groups.get(id),maps[id],current?s.origin.point:null,active?.mapId===id?active.id:null);
 for(let i=0;i<lp.path.length;i++){const x=lp.path[i];result.push({...x,gate:i===0&&!current?lp.gate:null,via:i===0&&!current?maps[id].via||null:null,enter:i===0&&!current});}}
 return result;}
return {KEY,empty,required,load,reconcile,completedIds,uncomplete,complete,progress,update,zoneDistance,areaOrder,localPlan,plan,pathCost,improveOrder};});
