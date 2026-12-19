// Collection presentation follows the existing live module. User ownership is separate.
const sourceTypes={Achievement:"Osiągnięcia",Quest:"Zadania",Crafting:"Craft",Craft:"Craft",Purchase:"Zakup",NPC:"Sprzedawcy NPC",Vendor:"Sprzedawcy NPC",Dungeon:"Instancje",Trial:"Instancje",Raid:"Instancje",Treasure:"Skarby",Retainer:"Retainer",Event:"Wydarzenia",Exchange:"Wymiana","Online Store":"Online Store",Premium:"Online Store",Market:"Market","Market Board":"Market",Marketboard:"Market","Market board":"Market"};
function collectionKind(kind){return Object.hasOwn(sourceTypes,kind)?sourceTypes[kind]:kind||"Inne źródła";}
const cleanText=v=>typeof v==="string"?v.trim():"";
function assetURL(v){const s=cleanText(v);if(s.startsWith("https://"))return s;if(s.startsWith("/")&&!s.startsWith("//"))return "https://ffxivcollect.com"+s;return "";}
function sourceEntries(raw){
 const explicit=Array.isArray(raw.sources)?raw.sources:[];
 if(explicit.length)return explicit;
 const description=cleanText(raw.description),achievement=raw.achievement;
 if(achievement&&typeof achievement==="object"){
  const name=cleanText(achievement.name),condition=cleanText(achievement.description);
  return name||condition?[{type:"Achievement",text:[name,condition].filter(Boolean).join(" · ")}]:[];
 }
 return description&&raw.category&&raw.type?[{type:"Achievement",text:description}]:[];
}
export function normalizeCatalogue(payload){
 if(!payload||!Array.isArray(payload.results)||payload.count!==payload.results.length)throw Error("Niepełny katalog.");
 const seen=new Set(),rows=[];
 for(const raw of payload.results){
  const id=String(raw?.id??""),name=cleanText(raw?.name);
  if(!/^[1-9][0-9]*$/.test(id)||!name||seen.has(id))throw Error("Nieprawidłowy wpis katalogu.");
  seen.add(id);
  const sources=[],kinds=[],sourceDetails=[];
  for(const s of sourceEntries(raw)){const type=cleanText(s?.type),text=cleanText(s?.text),kind=Object.hasOwn(sourceTypes,type)?sourceTypes[type]:type;if(kind)kinds.push(kind);const label=[kind,text&&text!==kind?text:""].filter(Boolean).join(" · ");if(label){sources.push(label);sourceDetails.push({kind:kind||"Inne źródła",text:text===kind?"":text});}}
  const icon=assetURL(raw.icon),image=assetURL(raw.image)||icon;
  rows.push({id,name,sources:[...new Set(sources)],kinds:[...new Set(kinds)],sourceDetails:[...new Map(sourceDetails.map(s=>[JSON.stringify(s),s])).values()],icon,image,description:cleanText(raw.description),itemId:Number.isSafeInteger(raw.item_id)&&raw.item_id>0?raw.item_id:null,tradeable:raw.tradeable===true});
 }
 return rows;
}

export const COLLECTION_CATEGORIES=Object.freeze({mounts:"mounts",minions:"minions",orchestrions:"orchestrions",hairstyles:"hairstyles",accessories:"fashions",achievements:"achievements",emotes:"emotes",bardings:"bardings",titles:"titles",facewear:"facewear",triadCards:"triad-cards"});
const REQUIRED_CATEGORIES=new Set(["mounts","minions","orchestrions","hairstyles","fashions"]);
export async function readCollections(client){
 const status=await client.status();
 if(!status?.datasetVersion)throw Error("No installed dataset");
 const version=status.datasetVersion;
 async function pages(name,params={},required=true){
  const limit=500,rows=[];
  for(let offset=0;offset<=100000;offset+=limit){
   const r=await client.query(name,{...params,limit,offset},version);
   if(r.datasetVersion!==version||!Array.isArray(r.rows)||r.rows.length>limit)throw Error("Invalid collection page");
   rows.push(...r.rows);
   if(r.rows.length<limit){if(required&&!rows.length)throw Error("Empty "+name);return rows;}
  }
  throw Error("Collection too large");
 }
 const catalogue={};
 for(const [key,category] of Object.entries(COLLECTION_CATEGORIES)){
  const records=await pages("collectionRecords",{category},REQUIRED_CATEGORIES.has(category));
  const raw=records.map(r=>{
   const v=JSON.parse(r.payload);
   if(String(v.id)!==r.source_key)throw Error("Collection ID mismatch");
   return v;
  });
  catalogue[key]=normalizeCatalogue({count:raw.length,results:raw});
 }
 const marketable=(await pages("marketableIds")).map(r=>r.item_id);
 if(!marketable.every(id=>Number.isSafeInteger(id)&&id>0)||new Set(marketable).size!==marketable.length)throw Error("Invalid marketable IDs");
 return {datasetVersion:version,catalogue,marketable};
}
export function compareCollections(old,next){
 const counts=Object.fromEntries(Object.keys(COLLECTION_CATEGORIES).map(k=>[k,{legacy:(old.catalogue?.[k]||[]).length,relational:next.catalogue[k].length,match:JSON.stringify(old.catalogue?.[k]||[])===JSON.stringify(next.catalogue[k])}]));
 const marketableMatches=JSON.stringify([...old.marketable].sort((a,b)=>a-b))===JSON.stringify([...next.marketable].sort((a,b)=>a-b));
 return {status:Object.values(counts).every(r=>r.match)&&marketableMatches?"PASS":"DIFF",counts,marketableMatches,marketable:next.marketable.length};
}
