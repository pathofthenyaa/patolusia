// Development Finder adapter. Live price listings and UI remain separate.
const idOf=v=>{if(!Number.isSafeInteger(v)||v<=0)throw Error("Invalid item ID");return v;};
const iconPath=id=>Number.isSafeInteger(id)&&id>0?"ui/icon/"+String(Math.floor(id/1000)*1000).padStart(6,"0")+"/"+String(id).padStart(6,"0")+".tex":"";
export async function createFinderSession(client){
 const status=await client.status();
 if(!status?.datasetVersion)throw Error("No installed dataset");
 const version=status.datasetVersion;
 async function read(name,params){
  const r=await client.query(name,params,version);
  if(r.datasetVersion!==version||!Array.isArray(r.rows))throw Error("Invalid Finder response");
  return r.rows;
 }
 function row(r){
  const path=iconPath(r.icon),fields={Name:r.name,Description:r.description,Icon:{path,path_hr1:path?path.replace(".tex","_hr1.tex"):""},IsUntradable:!!r.untradable,DyeCount:r.dye_count,ItemUICategory:{fields:{Name:r.category_name??""}},EquipSlotCategory:r.slot_id,LevelItem:r.item_level,"EquipSlotCategory@as(raw)":r.slot_id,LevelEquip:r.equip_level,"LevelItem@as(raw)":r.item_level,ClassJobCategory:{fields:{Name:r.job_category_name??"",...Object.fromEntries(JSON.parse(r.jobs).map(j=>[j,true]))}}};
  return {row_id:r.id,fields,marketable:!!r.marketable};
 }
 return {
  datasetVersion:version,
  async item(id){
   const rows=await read("finderItem",{id:idOf(id)});
   if(rows.length!==1||rows[0].id!==id)throw Error("Item not found");
   return row(rows[0]);
  },
  async extracts(id){
   const [meta,sources]=await Promise.all([read("finderExtract",{id:idOf(id)}),read("finderSources",{id})]);
   if(!meta.length){
    if(sources.length)throw Error("Orphan Finder sources");
    return {id,sources:[]};
   }
   if(meta.length!==1||meta[0].source_id!==id||meta[0].item_id!==id)throw Error("Finder extract identity mismatch");
   return {...JSON.parse(meta[0].payload),id,sources:sources.map((r,i)=>{
    const extra=JSON.parse(r.payload);
    if(r.ordinal!==i||!Number.isInteger(r.type)||!Object.hasOwn(extra,"data"))throw Error("Invalid Finder source");
    return {...extra,type:r.type};
   })};
  },
  async reference(namespace,id){
   const rows=await read("finderReference",{namespace,id:idOf(id)});
   if(rows.length>1)throw Error("Ambiguous Finder reference");
   return rows[0]?.name||null;
  },
  async marketableIds(){const ids=new Set();for(let offset=0;offset<=100000;offset+=500){const rows=await read("marketableIds",{limit:500,offset});for(const r of rows)ids.add(r.item_id);if(rows.length<500)return ids;}throw Error("Marketable list too large");},
  async catalogueSearch(params){return (await read("finderSearch",params)).map(row);},
  async equipmentSearch(params){return (await read("equipmentSearch",params)).map(row);},
  async locations(namespace,ids){return Object.fromEntries((await read("finderLocation",{namespace,ids})).map(r=>[r.id,JSON.parse(r.payload)]));},
  async search(params){
   // Same canonical IDs; existing live search ranking is not guaranteed here.
   const rows=await read("itemSearch",params);
   return rows.map(r=>({row_id:r.id,fields:{Name:r.name,Icon:{path:iconPath(r.icon),path_hr1:iconPath(r.icon).replace(".tex","_hr1.tex")}},marketable:!!r.marketable}));
  }
 };
}
