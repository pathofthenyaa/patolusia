// Housing migration candidate: catalogue, filters and photo IDs are local, photos themselves are separate assets.
import {createFinderSession} from "./finder-adapter.mjs";
const categories=new Set([57,77,78,79,80,76,73,74,75,65,66,67,68,69,70,71,72,95,82,64]);
const words=v=>String(v??"").normalize("NFC").toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu)||[];
const folded=v=>String(v??"").normalize("NFKD").toLowerCase().replace(/\p{M}/gu,"").replace(/[^\p{L}\p{N}]+/gu,"");
const matches=(name,query)=>{const q=folded(query),n=folded(name);return !q||n.includes(q)||words(query).every(t=>n.includes(folded(t)));};
function item(r){
 const integer=v=>Number.isSafeInteger(v)&&v>=0;
 if(!integer(r.id)||!r.id||typeof r.name!=="string"||!r.name.trim()||!integer(r.icon)||!integer(r.dye_count)||!integer(r.category_id)||!integer(r.search_category_id)||(!categories.has(r.category_id)&&r.search_category_id!==68)||!(r.photo_hash===null||typeof r.photo_hash==="string"&&/^[a-f0-9]{11}$/.test(r.photo_hash))||![0,1].includes(r.untradable)||![0,1].includes(r.marketable))throw Error("Invalid Housing item");
 const path=r.icon?"ui/icon/"+String(Math.floor(r.icon/1000)*1000).padStart(6,"0")+"/"+String(r.icon).padStart(6,"0")+".tex":"";
 return {row_id:r.id,fields:{Name:r.name,Description:r.description,Icon:{path,path_hr1:path?path.replace(".tex","_hr1.tex"):""},ItemUICategory:{value:r.category_id,fields:{Name:r.category_name??""}},ItemSearchCategory:{value:r.search_category_id},DyeCount:r.dye_count,IsUntradable:!!r.untradable},photoHash:r.photo_hash,marketable:!!r.marketable};
}
export function filterHousing(rows,{category="",name="",dye="",trade=""}={}){
 if(category!==""&&category!=="chairs"&&!categories.has(Number(category)))throw Error("Invalid Housing category");
 if(!["","yes","no"].includes(dye)||!["","yes","no"].includes(trade))throw Error("Invalid Housing filter");
 return rows.filter(r=>{
  const f=r.fields;
  return (category===""|| (category==="chairs"?f.ItemSearchCategory.value===68:f.ItemUICategory.value===Number(category)))&&matches(f.Name,name)&&(dye===""||(f.DyeCount>0)===(dye==="yes"))&&(trade===""||(!f.IsUntradable)===(trade==="yes"));
 });
}
export async function createHousingSession(client){
 const finder=await createFinderSession(client),version=finder.datasetVersion;
 async function read(name,p){const r=await client.query(name,p,version);if(r.datasetVersion!==version||!Array.isArray(r.rows))throw Error("Invalid Housing response");return r.rows;}
 return {datasetVersion:version,
  async catalogue(){
   const result=[],seen=new Set(),limit=500;
   for(let offset=0;offset<=100000;offset+=limit){
    const rows=await read("housingCatalogue",{limit,offset});
    if(rows.length>limit)throw Error("Invalid Housing page");
    for(const raw of rows){const r=item(raw);if(seen.has(r.row_id))throw Error("Duplicate Housing item");seen.add(r.row_id);result.push(r);}
    if(rows.length<limit){if(!result.length)throw Error("Empty Housing catalogue");return result;}
   }
   throw Error("Housing catalogue too large");
  },
  async item(id){const rows=await read("housingItem",{id});if(rows.length!==1||rows[0].id!==id)throw Error("Housing item not found");return item(rows[0]);},
  sources:id=>finder.extracts(id),reference:(namespace,id)=>finder.reference(namespace,id)
 };
}
