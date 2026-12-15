// Read-only named query contract. No caller-supplied SQL.
const int=(v,min=0,max=2147483647)=>{if(!Number.isSafeInteger(v)||v<min||v>max)throw Error("Invalid integer");return v;};
const str=(v,max=200)=>{if(typeof v!=="string"||v.length>max)throw Error("Invalid text");return v;};
const page=p=>[int(p.limit??50,1,500),int(p.offset??0,0,1000000)];
const like=v=>"%"+str(v??"").replace(/[\\%_]/g,x=>"\\"+x)+"%";
const q=(sql,bind=[])=>({sql,bind});
const definitions={
 itemSearch:p=>q("SELECT i.id,i.name,i.icon,i.equip_level,i.item_level,i.category_id,CASE WHEN m.item_id IS NULL THEN 0 ELSE 1 END AS marketable FROM item i LEFT JOIN marketable m ON m.item_id=i.id WHERE i.name<>'' AND i.name LIKE ? ESCAPE '\\' AND (? IS NULL OR i.category_id=?) AND i.equip_level BETWEEN ? AND ? AND (? IS NULL OR EXISTS (SELECT 1 FROM item_job j WHERE j.item_id=i.id AND j.job_id=?)) AND (?=0 OR m.item_id IS NOT NULL) ORDER BY i.name COLLATE NOCASE,i.id LIMIT ? OFFSET ?",[like(p.search),p.category==null?null:int(p.category),p.category==null?null:int(p.category),int(p.minLevel??0),int(p.maxLevel??999),p.job==null?null:int(p.job),p.job==null?null:int(p.job),p.marketableOnly===true?1:0,...page(p)]),
 item:p=>q("SELECT i.*,c.name AS category,CASE WHEN m.item_id IS NULL THEN 0 ELSE 1 END AS marketable FROM item i LEFT JOIN item_ui_category c ON c.id=i.category_id LEFT JOIN marketable m ON m.item_id=i.id WHERE i.id=?",[int(p.id)]),
 recipes:p=>q("SELECT r.*,i.name,i.icon FROM recipe r JOIN item i ON i.id=r.result_item_id WHERE r.result_item_id=? ORDER BY r.level,r.id",[int(p.itemId)]),
 ingredients:p=>q("SELECT g.slot,g.item_id,g.amount,i.name,i.icon FROM recipe_ingredient g LEFT JOIN item i ON i.id=g.item_id WHERE g.recipe_id=? ORDER BY g.slot",[int(p.recipeId)]),
 categories:()=>q("SELECT id,name,icon FROM item_ui_category WHERE name<>'' ORDER BY name,id"),
 jobs:()=>q("SELECT id,name,abbreviation FROM job WHERE abbreviation<>'' ORDER BY id"),
 hunts:p=>q("SELECT h.id,h.monster_id,h.map_id,h.expansion,h.stage,h.payload,m.name FROM hunt_entry h LEFT JOIN monster m ON m.id=h.monster_id WHERE (? IS NULL OR h.expansion=?) AND (? IS NULL OR h.stage=?) AND COALESCE(m.name,'') LIKE ? ESCAPE '\\' ORDER BY m.name COLLATE NOCASE,h.id LIMIT ? OFFSET ?",[p.expansion==null?null:str(p.expansion,16),p.expansion==null?null:str(p.expansion,16),p.stage==null?null:int(p.stage),p.stage==null?null:int(p.stage),like(p.search),...page(p)]),
 huntCatalogue:p=>q("SELECT h.id,h.monster_id,h.map_id,h.expansion,h.stage,h.payload,(SELECT json_group_array(json_object('x',p.x,'y',p.y,'z',p.z,'payload',json(p.payload))) FROM (SELECT x,y,z,payload FROM hunt_point WHERE entry_id=h.id ORDER BY ordinal) p) AS points FROM hunt_entry h ORDER BY CAST(json_extract(h.payload,'$._sourceOrdinal') AS INTEGER),h.id LIMIT ? OFFSET ?",page(p)),
 huntMetadata:()=>q("SELECT payload FROM local_source_metadata WHERE path='data/ffxiv-hunts.json'"),
 huntPoints:p=>q("SELECT ordinal,x,y,z,payload FROM hunt_point WHERE entry_id=? ORDER BY ordinal",[str(p.id)]),
 fates:p=>q("SELECT f.id,f.name,f.level,f.description,l.zone FROM fate f LEFT JOIN fate_location l ON l.fate_id=f.id WHERE f.name<>'' AND f.name LIKE ? ESCAPE '\\' AND (? IS NULL OR l.zone=?) AND f.level BETWEEN ? AND ? ORDER BY f.name COLLATE NOCASE,f.id LIMIT ? OFFSET ?",[like(p.search),p.zone==null?null:str(p.zone),p.zone==null?null:str(p.zone),int(p.minLevel??0),int(p.maxLevel??999),...page(p)]),
 fateCatalogue:p=>q("SELECT f.id,f.name,f.level,l.zone FROM fate_location l JOIN fate f ON f.id=l.fate_id ORDER BY f.id LIMIT ? OFFSET ?",page(p)),
 fateZones:()=>q("SELECT DISTINCT zone FROM fate_location WHERE zone IS NOT NULL ORDER BY zone COLLATE NOCASE"),
 vistas:p=>q("SELECT v.*,h.expansion,h.number,h.x,h.y,h.payload FROM vista v JOIN vista_hint h ON h.vista_id=v.id WHERE (? IS NULL OR h.expansion=?) ORDER BY h.expansion,h.number,v.id LIMIT ? OFFSET ?",[p.expansion==null?null:str(p.expansion,16),p.expansion==null?null:str(p.expansion,16),...page(p)]),
 vistaCatalogue:p=>q("SELECT vista_id,expansion,number,x,y,payload FROM vista_hint ORDER BY expansion,number,vista_id LIMIT ? OFFSET ?",page(p)),
 vistaMetadata:()=>q("SELECT payload FROM local_source_metadata WHERE path='data/ffxiv-vistas.json'"),
 gatheringCatalogue:p=>q("SELECT n.*,(SELECT json_group_array(source_item_id) FROM (SELECT source_item_id FROM gathering_node_item WHERE node_id=n.id AND hidden=0 ORDER BY ordinal)) AS items,(SELECT json_group_array(source_item_id) FROM (SELECT source_item_id FROM gathering_node_item WHERE node_id=n.id AND hidden=1 ORDER BY ordinal)) AS hiddenItems FROM gathering_node n ORDER BY CAST(json_extract(n.payload,'$._sourceOrdinal') AS INTEGER),n.id LIMIT ? OFFSET ?",page(p)),
 gatheringDisplay:p=>q("SELECT source_item_id,name,market,icon FROM gathering_item_display ORDER BY source_item_id LIMIT ? OFFSET ?",page(p)),
 gatheringMetadata:()=>q("SELECT payload FROM local_source_metadata WHERE path='data/ffxiv-gathering.json'"),
 gathering:p=>q("SELECT n.*,g.source_item_id,g.hidden,COALESCE(i.name,e.name) AS item_name FROM gathering_node_item g JOIN gathering_node n ON n.id=g.node_id LEFT JOIN item i ON i.id=g.item_id LEFT JOIN event_item e ON e.id=g.event_item_id WHERE g.source_item_id=? ORDER BY n.level,n.id,g.hidden",[int(p.itemId)]),
 treasure:p=>q("SELECT t.*,i.name,i.icon FROM treasure_map t JOIN item i ON i.id=t.item_id WHERE i.name LIKE ? ESCAPE '\\' ORDER BY i.name,i.id LIMIT ? OFFSET ?",[like(p.search),...page(p)]),
 treasureCatalogue:p=>q("SELECT t.item_id,t.party,t.display_name,(SELECT json_group_array(source_item_id) FROM (SELECT source_item_id FROM treasure_reward WHERE map_item_id=t.item_id ORDER BY ordinal)) AS loot FROM treasure_map t ORDER BY t.item_id LIMIT ? OFFSET ?",page(p)),
 treasureAllSpots:p=>q("SELECT * FROM treasure_spot ORDER BY CAST(json_extract(payload,'$._sourceOrdinal') AS INTEGER),id LIMIT ? OFFSET ?",page(p)),
 treasureMapDisplay:p=>q("SELECT * FROM treasure_map_display ORDER BY ordinal LIMIT ? OFFSET ?",page(p)),
 treasureRewardNames:p=>q("SELECT * FROM treasure_reward_name ORDER BY item_id LIMIT ? OFFSET ?",page(p)),
 treasureDungeons:p=>q("SELECT d.*,(SELECT json_group_array(source_item_id) FROM (SELECT source_item_id FROM treasure_dungeon_item WHERE dungeon_id=d.id AND kind='possible' ORDER BY ordinal)) AS possible,(SELECT json_group_array(source_item_id) FROM (SELECT source_item_id FROM treasure_dungeon_item WHERE dungeon_id=d.id AND kind='guaranteed' ORDER BY ordinal)) AS guaranteed,(SELECT json_group_array(source_item_id) FROM (SELECT source_item_id FROM treasure_dungeon_item WHERE dungeon_id=d.id AND kind='loot' ORDER BY ordinal)) AS loot FROM treasure_dungeon d ORDER BY ordinal LIMIT ? OFFSET ?",page(p)),
 treasureCatalogueMetadata:()=>q("SELECT payload FROM local_source_metadata WHERE path='ffxiv-tools/data/treasure-catalogue.json'"),
 treasureIndexMetadata:()=>q("SELECT payload FROM local_source_metadata WHERE path='ffxiv-tools/data/treasure-index.json'"),
 treasureDungeonMetadata:()=>q("SELECT payload FROM local_source_metadata WHERE path='ffxiv-tools/data/treasure-dungeons.json'"),
 treasureSpots:p=>q("SELECT * FROM treasure_spot WHERE item_id=? ORDER BY map_id,id",[int(p.itemId)]),
 treasureRewards:p=>q("SELECT r.item_id,i.name,i.icon FROM treasure_reward r LEFT JOIN item i ON i.id=r.item_id WHERE r.map_item_id=? ORDER BY i.name,r.source_item_id",[int(p.itemId)]),
 duty:p=>q("SELECT c.id,c.duty_id,c.name,c.type,c.expansion,c.level,c.payload FROM duty_catalogue c WHERE c.name LIKE ? ESCAPE '\\' AND (? IS NULL OR c.type=?) ORDER BY c.level,c.name,c.id LIMIT ? OFFSET ?",[like(p.search),p.type==null?null:str(p.type),p.type==null?null:str(p.type),...page(p)]),
 dutyCatalogue:p=>q("SELECT d.*,(SELECT json_group_array(source_item_id) FROM (SELECT source_item_id FROM duty_reward WHERE catalogue_id=d.id ORDER BY ordinal)) AS loot FROM duty_catalogue d ORDER BY CAST(json_extract(d.payload,'$._sourceOrdinal') AS INTEGER),d.id LIMIT ? OFFSET ?",page(p)),
 dutyDisplay:p=>q("SELECT source_item_id,name,icon,category FROM duty_item_display ORDER BY source_item_id LIMIT ? OFFSET ?",page(p)),
 dutyAllDetails:p=>q("SELECT catalogue_id,payload FROM duty_details ORDER BY catalogue_id LIMIT ? OFFSET ?",page(p)),
 dutyMetadata:()=>q("SELECT payload FROM local_source_metadata WHERE path='ffxiv-tools/data/duty-catalogue.json'"),
 dutyRewards:p=>q("SELECT r.item_id,i.name,i.icon FROM duty_reward r LEFT JOIN item i ON i.id=r.item_id WHERE r.catalogue_id=? ORDER BY i.name,r.source_item_id",[int(p.id)]),
 dutyDetails:p=>q("SELECT payload FROM duty_details WHERE catalogue_id=?",[int(p.id)]),
 itemSources:p=>q("SELECT source,source_target_id,payload FROM item_acquisition WHERE item_id=? ORDER BY source,ordinal LIMIT ? OFFSET ?",[int(p.itemId),...page(p)]),
 fishing:p=>q("SELECT s.* FROM fishing_spot_item i JOIN fishing_spot s ON s.id=i.spot_id WHERE i.item_id=? ORDER BY s.level,s.id",[int(p.itemId)]),
 shops:p=>q("SELECT s.shop_type,s.shop_id,s.trade_ordinal,s.amount,s.payload FROM shop_trade_line s WHERE s.role='items' AND s.item_id=? ORDER BY s.shop_type,s.shop_id,s.trade_ordinal LIMIT ? OFFSET ?",[int(p.itemId),...page(p)]),
 trade:p=>q("SELECT t.role,t.source_id,t.item_id,t.amount,t.payload,i.name,i.icon FROM shop_trade_line t LEFT JOIN item i ON i.id=t.item_id WHERE t.shop_type=? AND t.shop_id=? AND t.trade_ordinal=? ORDER BY t.role,t.line_ordinal",[str(p.type),int(p.id),int(p.ordinal)]),
 shopNpcs:p=>q("SELECT n.id,n.name,n.payload FROM shop_npc s JOIN source_npc n ON n.id=s.npc_id WHERE s.shop_type=? AND s.shop_id=? ORDER BY n.name,n.id",[str(p.type),int(p.id)]),
 armoire:p=>q("SELECT a.id,a.item_id,a.category_id,a.subcategory_id,i.name,i.icon FROM armoire a JOIN item i ON i.id=a.item_id WHERE i.name LIKE ? ESCAPE '\\' ORDER BY i.name,a.id LIMIT ? OFFSET ?",[like(p.search),...page(p)]),
 blue:p=>q("SELECT * FROM blue_spell WHERE name LIKE ? ESCAPE '\\' ORDER BY number,id LIMIT ? OFFSET ?",[like(p.search),...page(p)]),
 finderItem:p=>q("SELECT i.*,u.name AS category_name,c.name AS job_category_name,(SELECT json_group_array(abbreviation) FROM (SELECT j.abbreviation FROM item_job ij JOIN job j ON j.id=ij.job_id WHERE ij.item_id=i.id ORDER BY j.id)) AS jobs,EXISTS(SELECT 1 FROM marketable m WHERE m.item_id=i.id) AS marketable FROM item i LEFT JOIN item_ui_category u ON u.id=i.category_id LEFT JOIN finder_reference c ON c.namespace='ClassJobCategory' AND c.id=i.job_category_id WHERE i.id=?",[int(p.id,1)]),
 equipmentSearch:p=>{
  const list=(v,fn)=>{if(!Array.isArray(v)||v.length>100)throw Error("Invalid filter list");return JSON.stringify(v.map(fn));};
  const slots=list(p.slots??[],v=>int(v,1,23)),terms=list(p.terms??[],v=>str(v,200));
  const min=int(p.minLevel??1,1,999),max=int(p.maxLevel??999,1,999),ilvlMin=int(p.minItemLevel??0,0,9999),ilvlMax=int(p.maxItemLevel??9999,0,9999);
  if(min>max||ilvlMin>ilvlMax||!["","yes","no"].includes(p.dye??"")||!["","yes","no"].includes(p.trade??""))throw Error("Invalid equipment filters");
  const job=str(p.job??"",8),dye=p.dye??"",trade=p.trade??"";
  return q("SELECT i.*,u.name AS category_name,c.name AS job_category_name,(SELECT json_group_array(abbreviation) FROM (SELECT j.abbreviation FROM item_job ij JOIN job j ON j.id=ij.job_id WHERE ij.item_id=i.id ORDER BY j.id)) AS jobs,EXISTS(SELECT 1 FROM marketable x WHERE x.item_id=i.id) AS marketable FROM item i JOIN market_item m ON m.item_id=i.id LEFT JOIN item_ui_category u ON u.id=i.category_id LEFT JOIN finder_reference c ON c.namespace='ClassJobCategory' AND c.id=i.job_category_id WHERE i.slot_id BETWEEN 1 AND 23 AND (json_array_length(?)=0 OR i.slot_id IN (SELECT value FROM json_each(?))) AND i.equip_level BETWEEN ? AND ? AND i.item_level BETWEEN ? AND ? AND (?='' OR EXISTS(SELECT 1 FROM item_job ij JOIN job j ON j.id=ij.job_id WHERE ij.item_id=i.id AND j.abbreviation=?)) AND (?='' OR (i.dye_count>0)=(?='yes')) AND (?='' OR (i.untradable=0)=(?='yes')) AND (instr(m.folded_name,?)>0 OR NOT EXISTS(SELECT 1 FROM json_each(?) t WHERE instr(m.folded_name,t.value)=0)) ORDER BY i.name COLLATE NOCASE,i.id LIMIT ? OFFSET ?",[slots,slots,min,max,ilvlMin,ilvlMax,job,job,dye,dye,trade,trade,str(p.folded??"",200),terms,...page(p)]);
 },
 finderSearch:p=>{
  if(!Array.isArray(p.terms)||p.terms.length>100)throw Error("Invalid search terms");
  const terms=JSON.stringify(p.terms.map(v=>str(v,200)));
  return q("SELECT i.*,u.name AS category_name,c.name AS job_category_name,(SELECT json_group_array(abbreviation) FROM (SELECT j.abbreviation FROM item_job ij JOIN job j ON j.id=ij.job_id WHERE ij.item_id=i.id ORDER BY j.id)) AS jobs,EXISTS(SELECT 1 FROM marketable x WHERE x.item_id=i.id) AS marketable FROM item i JOIN market_item m ON m.item_id=i.id LEFT JOIN item_ui_category u ON u.id=i.category_id LEFT JOIN finder_reference c ON c.namespace='ClassJobCategory' AND c.id=i.job_category_id WHERE (instr(m.folded_name,?)>0 OR NOT EXISTS(SELECT 1 FROM json_each(?) t WHERE instr(m.folded_name,t.value)=0)) ORDER BY i.name COLLATE NOCASE,i.id LIMIT ? OFFSET ?",[str(p.folded??"",200),terms,...page(p)]);
 },
 finderLocation:p=>{
  if(!["maps","places"].includes(p.namespace))throw Error("Invalid location namespace");
  if(!Array.isArray(p.ids)||p.ids.length>500)throw Error("Invalid location IDs");
  return q("SELECT id,payload FROM finder_location WHERE namespace=? AND id IN (SELECT value FROM json_each(?))",[p.namespace,JSON.stringify(p.ids.map(v=>int(v,1)))]);
 },
 finderExtract:p=>q("SELECT source_id,item_id,payload FROM finder_extract WHERE item_id=?",[int(p.id,1)]),
 finderSources:p=>q("SELECT s.ordinal,s.type,s.payload FROM finder_extract e JOIN finder_source s ON s.source_id=e.source_id WHERE e.item_id=? ORDER BY s.ordinal",[int(p.id,1)]),
 finderReference:p=>{
  const id=int(p.id,1);
  switch(p.namespace){
   case "Item":return q("SELECT name FROM item WHERE id=?",[id]);
   case "BNpcName":return q("SELECT name FROM monster WHERE id=?",[id]);
   case "Fate":return q("SELECT name FROM fate WHERE id=?",[id]);
   case "PlaceName":case "Quest":case "Achievement":case "ENpcResident":case "TeamcraftInstance":return q("SELECT name FROM finder_reference WHERE namespace=? AND id=?",[p.namespace,id]);
   default:throw Error("Unsupported Finder namespace");
  }
 },
 finderExtractPage:p=>q("SELECT source_id,item_id,payload FROM finder_extract ORDER BY source_id LIMIT ? OFFSET ?",page(p)),
 finderSourcePage:p=>q("SELECT source_id,ordinal,type,payload FROM finder_source ORDER BY source_id,ordinal LIMIT ? OFFSET ?",page(p)),
 collectionRecords:p=>{
  const sources=["mounts","minions","orchestrions","hairstyles","fashions","achievements","emotes","bardings","titles","facewear","triad-cards","blue"];
  if(!sources.includes(p.category))throw Error("Invalid collection category");
  return q("SELECT source_key,payload FROM external_record WHERE source=? ORDER BY rowid LIMIT ? OFFSET ?",["collect-"+p.category,...page(p)]);
 },
 marketableIds:p=>q("SELECT item_id FROM marketable ORDER BY item_id LIMIT ? OFFSET ?",page(p)),
 gearCatalogue:p=>q("SELECT id,name,payload FROM gear_set ORDER BY id LIMIT ? OFFSET ?",page(p)),
 gearLinks:p=>q("SELECT source_item_id,set_id,ordinal FROM gear_set_item ORDER BY source_item_id,ordinal LIMIT ? OFFSET ?",page(p)),
 gearMetadata:()=>q("SELECT payload FROM local_source_metadata WHERE path='ffxiv-tools/data/gear-index.json'"),
 gearSets:p=>q("SELECT s.id,s.name,s.payload FROM gear_set_item i JOIN gear_set s ON s.id=i.set_id WHERE i.item_id=? ORDER BY i.ordinal",[int(p.itemId)]),
 housingCatalogue:p=>q("SELECT i.id,i.name,i.description,i.icon,i.category_id,c.name AS category_name,h.search_category_id,h.dye_count,i.untradable,h.photo_hash,EXISTS(SELECT 1 FROM marketable m WHERE m.item_id=i.id) AS marketable FROM housing_item h JOIN item i ON i.id=h.item_id LEFT JOIN item_ui_category c ON c.id=i.category_id ORDER BY i.name COLLATE NOCASE,i.id LIMIT ? OFFSET ?",page(p)),
 housingItem:p=>q("SELECT i.id,i.name,i.description,i.icon,i.category_id,c.name AS category_name,h.search_category_id,h.dye_count,i.untradable,h.photo_hash,EXISTS(SELECT 1 FROM marketable m WHERE m.item_id=i.id) AS marketable FROM housing_item h JOIN item i ON i.id=h.item_id LEFT JOIN item_ui_category c ON c.id=i.category_id WHERE i.id=?",[int(p.id,1)]),
 marketCatalogue:p=>{
  const list=(v,fn)=>{if(!Array.isArray(v)||v.length>100)throw Error("Invalid filter list");return JSON.stringify(v.map(fn));};
  const cats=list(p.categories??[],v=>int(v)),jobs=list(p.jobs??[],v=>str(v,8)),terms=list(p.terms??[],v=>str(v,200));
  const min=int(p.minLevel??0,0,999),max=int(p.maxLevel??999,0,999);
  if(min>max)throw Error("Invalid level range");
  return q("SELECT i.id,i.name,i.icon,i.untradable,i.equip_level,m.search_category_id,EXISTS(SELECT 1 FROM marketable x WHERE x.item_id=i.id) AS marketable,CASE WHEN NOT EXISTS(SELECT 1 FROM finder_extract e WHERE e.item_id=i.id) THEN NULL ELSE EXISTS(SELECT 1 FROM finder_extract e JOIN finder_source s ON s.source_id=e.source_id WHERE e.item_id=i.id AND s.type=21) END AS mog FROM market_item m JOIN item i ON i.id=m.item_id WHERE (json_array_length(?)=0 OR m.search_category_id IN (SELECT value FROM json_each(?))) AND i.equip_level BETWEEN ? AND ? AND (json_array_length(?)=0 OR EXISTS(SELECT 1 FROM item_job ij JOIN job j ON j.id=ij.job_id WHERE ij.item_id=i.id AND j.abbreviation IN (SELECT value FROM json_each(?)))) AND (instr(m.folded_name,?)>0 OR NOT EXISTS(SELECT 1 FROM json_each(?) t WHERE instr(m.folded_name,t.value)=0)) ORDER BY i.name COLLATE NOCASE,i.id LIMIT ? OFFSET ?",[cats,cats,min,max,jobs,jobs,str(p.folded??"",200),terms,...page(p)]);
 },
 marketTopology:p=>{
  if(!["worlds","data-centers"].includes(p.kind))throw Error("Invalid Market topology");
  return q("SELECT payload FROM external_record WHERE source=? ORDER BY rowid LIMIT ? OFFSET ?",["universalis-"+p.kind,...page(p)]);
 },
 map:p=>q("SELECT * FROM map WHERE id=?",[int(p.id)])
};
export function buildQuery(name,params={}){
 if(typeof name!=="string"||!Object.hasOwn(definitions,name))throw Error("Unknown query");
 if(!params||typeof params!=="object"||Array.isArray(params))throw Error("Invalid parameters");
 return definitions[name](params);
}
export function runQuery(db,name,params={}){
 const {sql,bind}=buildQuery(name,params);
 return db.exec({sql,bind,rowMode:"object",returnValue:"resultRows"});
}
