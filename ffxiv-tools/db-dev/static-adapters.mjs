// Migration candidates. The UI, completion data and alarm storage remain untouched.
async function session(client){
 const status=await client.status();
 if(!status?.datasetVersion)throw Error("No installed dataset");
 const version=status.datasetVersion;
 async function read(name,params={}){
  const r=await client.query(name,params,version);
  if(r.datasetVersion!==version||!Array.isArray(r.rows))throw Error("Invalid catalogue response");
  return r.rows;
 }
 async function metadata(name){
  const rows=await read(name);
  if(rows.length!==1)throw Error("Invalid catalogue metadata");
  const m=JSON.parse(rows[0].payload);
  if(m.schema!==1)throw Error("Invalid catalogue schema");
  return m;
 }
 async function pages(name){
  const result=[],limit=200;
  for(let offset=0;offset<=20000;offset+=limit){
   const rows=await read(name,{limit,offset});
   if(rows.length>limit)throw Error("Invalid catalogue page");
   result.push(...rows);
   if(rows.length<limit){if(!result.length)throw Error("Empty catalogue");return result;}
  }
  throw Error("Catalogue exceeds supported size");
 }
 return {version,metadata,pages};
}
export async function readVistaCatalogue(client){
 const s=await session(client),meta=await s.metadata("vistaMetadata"),groups={},ids=new Set();
 for(const row of await s.pages("vistaCatalogue")){
  const extra=JSON.parse(row.payload);
  const r={...extra,id:row.vista_id,n:row.number,x:row.x,y:row.y};
  if(!Object.hasOwn(groups,row.expansion))groups[row.expansion]=[];
  if(!Number.isSafeInteger(r.id)||ids.has(r.id)||r.n!==groups[row.expansion].length+1||!r.name||!r.zone||!Number.isFinite(r.x)||!Number.isFinite(r.y)||typeof r.emote!=="string"||!Array.isArray(r.weather)||!Array.isArray(r.weatherRates)||!Number.isInteger(r.start)||!Number.isInteger(r.end))throw Error("Invalid Vista row");
  ids.add(r.id);groups[row.expansion].push(r);
 }
 return {datasetVersion:s.version,data:{...meta,groups}};
}
export async function readGatheringCatalogue(client){
 const s=await session(client),meta=await s.metadata("gatheringMetadata"),items={},nodes=[],ids=new Set();
 for(const row of await s.pages("gatheringDisplay")){
  if(!Number.isSafeInteger(row.source_item_id)||Object.hasOwn(items,row.source_item_id)||typeof row.name!=="string"||![0,1].includes(row.market)||typeof row.icon!=="string")throw Error("Invalid Gathering item");
  items[row.source_item_id]={name:row.name,market:!!row.market,icon:row.icon};
 }
 for(const row of await s.pages("gatheringCatalogue")){
  const {_sourceOrdinal,...extra}=JSON.parse(row.payload);
  const r={...extra,id:row.id,kind:row.kind,level:row.level,zone:row.zone,x:row.x,y:row.y,items:JSON.parse(row.items),hiddenItems:JSON.parse(row.hiddenItems)};
  if(!Number.isSafeInteger(r.id)||ids.has(r.id)||_sourceOrdinal!==nodes.length||!Array.isArray(r.items)||!Array.isArray(r.hiddenItems)||![...r.items,...r.hiddenItems].every(id=>Object.hasOwn(items,id))||!Array.isArray(r.spawns))throw Error("Invalid Gathering node");
  ids.add(r.id);nodes.push(r);
 }
 return {datasetVersion:s.version,data:{...meta,items,nodes}};
}
function canonical(value){
 if(Array.isArray(value))return value.map(canonical);
 if(value&&typeof value==="object")return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));
 return value;
}
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
export function compareStaticCatalogues(old,next,kind){
 const count=d=>kind==="vista"?Object.values(d.groups).reduce((n,g)=>n+g.length,0):kind==="duty"?d.rows.length:d.nodes.length;
 const result={status:equal(old,next)?"PASS":"DIFF",legacyRows:count(old),relationalRows:count(next)};
 if(kind==="gathering"||kind==="duty"){result.legacyItems=Object.keys(old.items).length;result.relationalItems=Object.keys(next.items).length;}
 if(kind==="duty"){result.legacyDetails=Object.keys(old.details).length;result.relationalDetails=Object.keys(next.details).length;}
 return result;
}

export async function readDutyCatalogue(client){
 const s=await session(client),meta=await s.metadata("dutyMetadata"),items={},rows=[],details={},ids=new Set();
 for(const r of await s.pages("dutyDisplay")){
  if(!Number.isSafeInteger(r.source_item_id)||Object.hasOwn(items,r.source_item_id)||(r.name!==null&&typeof r.name!=="string")||(r.icon!==null&&typeof r.icon!=="string")||typeof r.category!=="string")throw Error("Invalid Duty item");
  items[r.source_item_id]={name:r.name,icon:r.icon,category:r.category};
 }
 for(const row of await s.pages("dutyCatalogue")){
  const {_sourceOrdinal,...extra}=JSON.parse(row.payload);
  const r={...extra,id:row.id,name:row.name,type:row.type,expansion:row.expansion,level:row.level,loot:JSON.parse(row.loot)};
  if(!Number.isSafeInteger(r.id)||ids.has(r.id)||_sourceOrdinal!==rows.length||!Number.isSafeInteger(row.duty_id)||!r.name||!Array.isArray(r.loot)||!r.loot.every(id=>Object.hasOwn(items,id))||!Array.isArray(r.unlock))throw Error("Invalid Duty row");
  ids.add(r.id);rows.push(r);
 }
 for(const row of await s.pages("dutyAllDetails")){
  if(!ids.has(row.catalogue_id)||Object.hasOwn(details,row.catalogue_id))throw Error("Invalid Duty details");
  details[row.catalogue_id]=JSON.parse(row.payload);
 }
 return {datasetVersion:s.version,data:{...meta,rows,items,details}};
}

export async function readTreasureCatalogues(client){
 const s=await session(client),catalogue=await s.metadata("treasureCatalogueMetadata"),index=await s.metadata("treasureIndexMetadata"),dungeon=await s.metadata("treasureDungeonMetadata");
 const items={},maps={},mapRows=[],spots=[],rows=[],dungeons=[],rewardNames={},dungeonNames={},ids=new Set();
 for(const r of await s.pages("treasureCatalogue")){
  if(!Number.isSafeInteger(r.item_id)||Object.hasOwn(items,r.item_id)||typeof r.display_name!=="string")throw Error("Invalid treasure item");
  items[r.item_id]={id:r.item_id,name:r.display_name,party:r.party,loot:JSON.parse(r.loot)};
 }
 for(const r of await s.pages("treasureMapDisplay")){
  if(!Number.isSafeInteger(r.map_id)||Object.hasOwn(maps,r.map_id)||r.ordinal!==mapRows.length)throw Error("Invalid treasure map");
  maps[r.map_id]={id:r.map_id,name:r.name,image:r.image,size:r.size_factor};
  mapRows.push({id:r.map_id,image:r.image,sizeFactor:r.size_factor,offsetX:r.offset_x,offsetY:r.offset_y,placeNameId:r.place_id,territoryId:r.territory_id,regionId:r.region_id});
 }
 for(const r of await s.pages("treasureAllSpots")){
  const {_sourceOrdinal,...extra}=JSON.parse(r.payload);
  if(ids.has(r.id)||_sourceOrdinal!==spots.length||!Object.hasOwn(items,r.item_id)||!Object.hasOwn(maps,r.map_id)||![r.x,r.y,r.z,extra.rawCoords?.x,extra.rawCoords?.y,extra.rawCoords?.z].every(Number.isFinite))throw Error("Invalid treasure spot");
  ids.add(r.id);
  spots.push({...extra,id:r.id,item:r.item_id,map:r.map_id,coords:{x:r.x,y:r.y,z:r.z}});
  rows.push({id:r.id,item:r.item_id,map:r.map_id,x:r.x,y:r.y,rawX:extra.rawCoords.x,rawY:extra.rawCoords.y});
 }
 for(const r of await s.pages("treasureRewardNames")){
  if(r.in_catalogue)rewardNames[r.item_id]=r.name;
  if(r.in_dungeons)dungeonNames[r.item_id]=r.name;
 }
 for(const r of await s.pages("treasureDungeons")){
  if(r.ordinal!==dungeons.length)throw Error("Invalid treasure dungeon order");
  dungeons.push({id:r.id,name:r.name,level:r.level,expansion:r.expansion,mechanic:r.mechanic,possible:JSON.parse(r.possible),guaranteed:JSON.parse(r.guaranteed),loot:JSON.parse(r.loot)});
 }
 return {datasetVersion:s.version,catalogue:{...catalogue,items,maps,rows,rewardNames},index:{...index,spots,maps:mapRows},dungeon:{...dungeon,dungeons,rewardNames:dungeonNames}};
}
export function compareTreasureCatalogues(old,next){
 return {status:["catalogue","index","dungeon"].every(k=>equal(old[k],next[k]))?"PASS":"DIFF",catalogueMatches:equal(old.catalogue,next.catalogue),indexMatches:equal(old.index,next.index),dungeonMatches:equal(old.dungeon,next.dungeon),spots:next.index.spots.length,maps:next.index.maps.length,dungeons:next.dungeon.dungeons.length};
}

export async function readGearCatalogue(client){
 const s=await session(client),meta=await s.metadata("gearMetadata"),sets=Object.create(null),items=Object.create(null);
 for(const row of await s.pages("gearCatalogue")){
  const extra=JSON.parse(row.payload);
  if(typeof row.id!=="string"||!row.id||Object.hasOwn(sets,row.id)||typeof row.name!=="string"||!Array.isArray(extra.members)||!Array.isArray(extra.shots))throw Error("Invalid gear set");
  sets[row.id]={...extra,name:row.name};
 }
 for(const row of await s.pages("gearLinks")){
  if(!Number.isSafeInteger(row.source_item_id)||row.source_item_id<=0||!Object.hasOwn(sets,row.set_id))throw Error("Invalid gear link");
  const links=items[row.source_item_id]??(items[row.source_item_id]=[]);
  if(row.ordinal!==links.length||links.includes(row.set_id))throw Error("Invalid gear link order");
  links.push(row.set_id);
 }
 return {datasetVersion:s.version,data:{...meta,sets,items}};
}
export function compareGearCatalogues(old,next){
 return {status:equal(old,next)?"PASS":"DIFF",legacySets:Object.keys(old.sets).length,relationalSets:Object.keys(next.sets).length,legacyItems:Object.keys(old.items).length,relationalItems:Object.keys(next.items).length,legacyLinks:Object.values(old.items).reduce((n,r)=>n+r.length,0),relationalLinks:Object.values(next.items).reduce((n,r)=>n+r.length,0)};
}

// Game Cabinet membership is distinct from the existing Armoury gallery catalogue.
export async function readBlueAndArmoire(client){
 const s=await session(client);
 const blue=await s.pages("blue"),armoire=await s.pages("armoire");
 const ids=new Set(),numbers=new Set();
 const positive=v=>Number.isSafeInteger(v)&&v>0;
 const nonnegative=v=>Number.isSafeInteger(v)&&v>=0;
 for(const r of blue){
  if(!nonnegative(r.id)||ids.has(r.id)||!positive(r.action_id)||!nonnegative(r.number)||!nonnegative(r.rank)||typeof r.name!=="string"||typeof r.description!=="string")throw Error("Invalid Blue spell");
  if(r.number>0&&numbers.has(r.number))throw Error("Duplicate Blue spell number");
  ids.add(r.id);if(r.number>0)numbers.add(r.number);
 }
 ids.clear();
 for(const r of armoire){
  if(!nonnegative(r.id)||ids.has(r.id)||!positive(r.item_id)||!nonnegative(r.category_id)||!nonnegative(r.subcategory_id)||!nonnegative(r.icon)||typeof r.name!=="string")throw Error("Invalid Cabinet item");
  ids.add(r.id);
 }
 return {datasetVersion:s.version,blue,armoire};
}
