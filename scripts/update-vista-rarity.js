"use strict";
// Rebuild the rarity statistics with: node scripts/update-vista-rarity.js
// Sample distinct real-time availability windows using the alarm engine's weather rules.
// One Eorzean day is 4,200,000 real milliseconds.
const fs=require("node:fs"),path=require("node:path"),{vistaAvailable}=require("../js/ffxiv-alarms.js");
const ET_DAY=4200000,ET_MIN=ET_DAY/1440,REAL_DAY=86400000;
const START=Math.floor(Date.UTC(2026,0,1)/ET_DAY),END=Math.floor(Date.UTC(2036,0,1)/ET_DAY);
const toMinute=t=>Math.floor(t/100)*60+t%100;
function stats(v){
 if(!(v.start||v.end||v.weather.length))return null;
 const bounds=[0,480,960,1440];
 if(v.start||v.end)bounds.push(toMinute(v.start),toMinute(v.end)+1);
 const edges=[...new Set(bounds)].sort((a,b)=>a-b);
 let prev=false,first=null,last=null,count=0,maxGap=0;
 for(let day=START;day<END;day++){
  for(let i=0;i<edges.length-1;i++){
   // Midpoint of an ET minute avoids floating point boundary errors.
   const ms=day*ET_DAY+(edges[i]+0.5)*ET_MIN;
   const available=vistaAvailable(v,ms);
   if(available&&!prev){count++;if(first===null)first=ms;if(last!==null)maxGap=Math.max(maxGap,ms-last);last=ms;}
   prev=available;
  }
 }
 return {windows:count,meanDays:count>1?(last-first)/(count-1)/REAL_DAY:null,maxDays:count>1?maxGap/REAL_DAY:null};
}
function rebuild(data){
 const rows=[];
 for(const [group,vistas] of Object.entries(data.groups))for(const v of vistas){
  delete v.rarity;delete v.meanActivationDays;
  const s=stats(v);if(s&&s.meanDays!==null)v.meanActivationDays=s.meanDays;
  if(s)rows.push({group,n:v.n,name:v.name,...s});
 }
 data.raritySource={method:"Mean interval between distinct availability windows (real days)",from:"2026-01-01",to:"2036-01-01",thresholdDays:14};
 return rows;
}
if(require.main===module){
 const file=path.join(__dirname,"../data/ffxiv-vistas.json"),data=JSON.parse(fs.readFileSync(file,"utf8")),rows=rebuild(data);
 fs.writeFileSync(file,JSON.stringify(data,null,2)+"\n");
 console.log(JSON.stringify(rows.sort((a,b)=>(b.meanDays||0)-(a.meanDays||0)).slice(0,10),null,2));
}
module.exports={stats,rebuild};
