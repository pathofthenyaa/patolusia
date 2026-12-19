import {resolveDatasetAccess} from "./dataset-service.mjs";

const positive=n=>Number.isSafeInteger(n)&&n>0;
const folded=s=>String(s??"").normalize("NFKD").toLowerCase().replace(/\p{M}/gu,"").trim();

export async function readBlueSpells(client){
 const status=await client.status(),version=status?.datasetVersion;
 if(!version)throw Error("Brak aktywnej bazy SQLite.");
 async function pages(name,params={},required=false){
  const rows=[],limit=200;
  for(let offset=0;offset<=10000;offset+=limit){
   const page=await client.query(name,{...params,limit,offset},version);
   if(page.datasetVersion!==version||!Array.isArray(page.rows)||page.rows.length>limit)throw Error("Baza zmieniła się podczas odczytu.");
   rows.push(...page.rows);
   if(page.rows.length<limit){if(required&&!rows.length)throw Error("Brak zaklęć Blue Mage w bazie.");return rows;}
  }
  throw Error("Katalog zaklęć przekracza limit.");
 }
 const rows=await pages("blue",{search:""},true),records=await pages("collectionRecords",{category:"blue"});
 const collected=new Map();
 for(const record of records){
  let entry;try{entry=JSON.parse(record.payload);}catch{continue;}
  if(String(entry?.id)!==record.source_key||typeof entry.name!=="string")continue;
  const key=folded(entry.name);
  if(collected.has(key))collected.set(key,null);
  else collected.set(key,entry);
 }
 const ids=new Set(),numbers=new Set();
 const spells=rows.map(row=>{
  if(!Number.isSafeInteger(row.id)||row.id<0||ids.has(row.id)||!positive(row.action_id)||!Number.isSafeInteger(row.number)||row.number<0||!Number.isSafeInteger(row.rank)||row.rank<0||typeof row.name!=="string"||!row.name.trim()||typeof row.description!=="string")throw Error("Nieprawidłowy rekord zaklęcia.");
  if(row.number>0&&numbers.has(row.number))throw Error("Powtórzony numer zaklęcia.");
  ids.add(row.id);if(row.number>0)numbers.add(row.number);
  const external=collected.get(folded(row.name));
  const sources=Array.isArray(external?.sources)?external.sources.filter(s=>typeof s?.type==="string"||typeof s?.text==="string").map(s=>[s.type,s.text].filter(x=>typeof x==="string"&&x.trim()).join(" · ")).filter(Boolean):[];
  const url=external?.icon||external?.image||"";
  let icon="";try{
   const u=new URL(url);
   if(u.protocol==="https:"&&(
    (u.hostname==="ffxivcollect.com"&&u.pathname.startsWith("/images/"))||
    (u.hostname==="v2.xivapi.com"&&u.pathname==="/api/asset"&&["webp","png"].includes(u.searchParams.get("format"))&&/^ui\/icon\/\d{6}\/\d{6}(?:_hr1)?\.tex$/.test(u.searchParams.get("path")||""))
   ))icon=u.href;
  }catch{}
  return {id:row.id,actionId:row.action_id,number:row.number,name:row.name,rank:row.rank,description:row.description,sources:[...new Set(sources)],icon};
 });
 spells.sort((a,b)=>(a.number||Infinity)-(b.number||Infinity)||a.id-b.id);
 return {datasetVersion:version,spells};
}

export function createBlueLoader(accessFactory=resolveDatasetAccess){
 let access=null;
 return {async load(){access??=accessFactory();return readBlueSpells(access.reader);},close(){access?.close();access=null;}};
}
