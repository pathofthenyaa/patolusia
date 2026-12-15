// Run named SQL against the generated real SQLite database (native Node SQLite).
import {DatabaseSync} from "node:sqlite";
import {readFileSync,writeFileSync} from "node:fs";
import {buildQuery} from "../../ffxiv-tools/db-dev/queries.mjs";
import {readFateCatalogue,compareFateCatalogues} from "../../ffxiv-tools/db-dev/fate-adapter.mjs";
import {readHuntCatalogue,compareHuntCatalogues} from "../../ffxiv-tools/db-dev/hunt-adapter.mjs";
import {readVistaCatalogue,readGatheringCatalogue,readDutyCatalogue,compareStaticCatalogues,readTreasureCatalogues,compareTreasureCatalogues,readGearCatalogue,compareGearCatalogues} from "../../ffxiv-tools/db-dev/static-adapters.mjs";
import {runInNewContext} from "node:vm";
import {join} from "node:path";
import {readCollections,compareCollections,COLLECTION_CATEGORIES} from "../../ffxiv-tools/db-dev/collections-adapter.mjs";
import {isDeepStrictEqual} from "node:util";
import {createFinderSession} from "../../ffxiv-tools/db-dev/finder-adapter.mjs";
import {readBlueAndArmoire} from "../../ffxiv-tools/db-dev/static-adapters.mjs";
import {normalizeCraftSource,createCraftSession} from "../../ffxiv-tools/db-dev/craft-adapter.mjs";
import {createHousingSession,filterHousing} from "../../ffxiv-tools/db-dev/housing-adapter.mjs";
import {createMarketSession} from "../../ffxiv-tools/db-dev/market-adapter.mjs";
const [database,legacy,output,hunts="data/ffxiv-hunts.json",snapshot]=process.argv.slice(2);
if(!snapshot)throw Error("Missing source snapshot for Collections parity");
if(!database||!legacy||!output)throw Error("Usage: verify_reads.mjs DATABASE LEGACY_FATES REPORT");
const db=new DatabaseSync(database,{readOnly:true});
db.exec("PRAGMA query_only=ON; PRAGMA trusted_schema=OFF");
const first=(sql,key)=>{const r=db.prepare(sql).get();if(!r)throw Error("Missing query fixture: "+sql);return r[key];};
const recipeId=first("SELECT recipe_id FROM recipe_ingredient WHERE item_id IS NOT NULL LIMIT 1","recipe_id");
const itemId=first("SELECT result_item_id FROM recipe WHERE result_item_id IS NOT NULL LIMIT 1","result_item_id");
const huntId=first("SELECT entry_id FROM hunt_point LIMIT 1","entry_id");
const mapItem=first("SELECT item_id FROM treasure_spot WHERE item_id IS NOT NULL LIMIT 1","item_id");
const trade=db.prepare("SELECT shop_type,shop_id,trade_ordinal,item_id FROM shop_trade_line WHERE role='items' AND item_id IS NOT NULL LIMIT 1").get();
const npcShop=db.prepare("SELECT shop_type,shop_id FROM shop_npc WHERE npc_id IS NOT NULL LIMIT 1").get();
const parameters={
 equipmentSearch:{slots:[3],dye:"yes",limit:10},finderSearch:{folded:"iron",terms:["iron"],limit:10},finderLocation:{namespace:"maps",ids:[first("SELECT id FROM finder_location WHERE namespace=\'maps\' LIMIT 1","id")]},
 itemSearch:{search:"Iron",limit:10},item:{id:itemId},recipes:{itemId},ingredients:{recipeId},categories:{},jobs:{},
 hunts:{limit:10},huntPoints:{id:huntId},huntCatalogue:{limit:10},huntMetadata:{},fates:{limit:10},fateCatalogue:{limit:10},fateZones:{},vistas:{limit:10},vistaCatalogue:{limit:10},vistaMetadata:{},gatheringCatalogue:{limit:10},gatheringDisplay:{limit:10},gatheringMetadata:{},
 gathering:{itemId:first("SELECT source_item_id FROM gathering_node_item LIMIT 1","source_item_id")},
 treasure:{limit:10},treasureCatalogue:{limit:10},treasureAllSpots:{limit:10},treasureMapDisplay:{limit:10},treasureRewardNames:{limit:10},treasureDungeons:{limit:10},treasureCatalogueMetadata:{},treasureIndexMetadata:{},treasureDungeonMetadata:{},treasureSpots:{itemId:mapItem},treasureRewards:{itemId:first("SELECT map_item_id FROM treasure_reward LIMIT 1","map_item_id")},
 duty:{limit:10},dutyCatalogue:{limit:10},dutyDisplay:{limit:10},dutyAllDetails:{limit:10},dutyMetadata:{},dutyRewards:{id:first("SELECT catalogue_id FROM duty_reward LIMIT 1","catalogue_id")},dutyDetails:{id:first("SELECT catalogue_id FROM duty_details LIMIT 1","catalogue_id")},
 itemSources:{itemId:first("SELECT item_id FROM item_acquisition WHERE item_id IS NOT NULL LIMIT 1","item_id")},
 fishing:{itemId:first("SELECT item_id FROM fishing_spot_item WHERE item_id IS NOT NULL LIMIT 1","item_id")},
 shops:{itemId:trade.item_id},trade:{type:trade.shop_type,id:trade.shop_id,ordinal:trade.trade_ordinal},shopNpcs:{type:npcShop.shop_type,id:npcShop.shop_id},
 finderItem:{id:itemId},finderExtract:{id:first("SELECT item_id FROM finder_extract WHERE item_id IS NOT NULL LIMIT 1","item_id")},finderSources:{id:first("SELECT item_id FROM finder_extract WHERE item_id IS NOT NULL LIMIT 1","item_id")},finderReference:{namespace:"Item",id:itemId},finderExtractPage:{limit:10},finderSourcePage:{limit:10},collectionRecords:{category:"mounts",limit:10},marketableIds:{limit:10},armoire:{limit:10},blue:{limit:10},gearCatalogue:{limit:10},gearLinks:{limit:10},gearMetadata:{},gearSets:{itemId:first("SELECT item_id FROM gear_set_item WHERE item_id IS NOT NULL LIMIT 1","item_id")},map:{id:first("SELECT id FROM map LIMIT 1","id")}
};
function query(name,p){
 const {sql,bind}=buildQuery(name,p);
 return db.prepare(sql).all(...bind);
}
const report={status:"PASS",queries:{},fateParity:null};
try{
 for(const [name,p] of Object.entries(parameters)){
  const result=query(name,p);
  if(!result.length)throw Error("Empty named query: "+name);
  report.queries[name]={rows:result.length};
 }
 const adapter=await readFateCatalogue({status:async()=>({datasetVersion:"ci"}),query:async(name,p,v)=>({datasetVersion:v,rows:query(name,p)})});
 const legacyRows=JSON.parse(readFileSync(legacy,"utf8")).rows;
 report.fateParity=compareFateCatalogues(legacyRows,adapter.data.rows);
 const hunt=await readHuntCatalogue({status:async()=>({datasetVersion:"ci"}),query:async(name,p,v)=>({datasetVersion:v,rows:query(name,p)})});
 report.huntParity=compareHuntCatalogues(JSON.parse(readFileSync(hunts,"utf8")),hunt.data);
 const client={status:async()=>({datasetVersion:"ci"}),query:async(name,p,v)=>({datasetVersion:v,rows:query(name,p)})};
 const equipment=await createFinderSession(client),gearRows=await equipment.equipmentSearch({slots:[3],dye:"yes",limit:10});
 if(!gearRows.length||gearRows.some(r=>r.fields.EquipSlotCategory!==3||r.fields.DyeCount<=0))throw Error("Equipment filter mismatch");
 const finderRows=await equipment.catalogueSearch({folded:"iron",terms:["iron"],limit:30});
 if(!finderRows.length||finderRows.some(r=>!r.fields.Name.toLowerCase().includes("iron")))throw Error("Finder search mismatch");
 report.equipmentSearch={status:"PASS",rows:gearRows.length,finderRows:finderRows.length};
 const vista=await readVistaCatalogue(client),gathering=await readGatheringCatalogue(client);
 report.vistaParity=compareStaticCatalogues(JSON.parse(readFileSync("data/ffxiv-vistas.json","utf8")),vista.data,"vista");
 report.gatheringParity=compareStaticCatalogues(JSON.parse(readFileSync("data/ffxiv-gathering.json","utf8")),gathering.data,"gathering");
 const duty=await readDutyCatalogue(client);
 report.dutyParity=compareStaticCatalogues(JSON.parse(readFileSync("ffxiv-tools/data/duty-catalogue.json","utf8")),duty.data,"duty");
 const treasure=await readTreasureCatalogues(client);
 const oldTreasure=Object.fromEntries([["catalogue","treasure-catalogue"],["index","treasure-index"],["dungeon","treasure-dungeons"]].map(([key,file])=>[key,JSON.parse(readFileSync("ffxiv-tools/data/"+file+".json","utf8"))]));
 report.treasureParity=compareTreasureCatalogues(oldTreasure,treasure);
 const gear=await readGearCatalogue(client);
 report.gearParity=compareGearCatalogues(JSON.parse(readFileSync("ffxiv-tools/data/gear-index.json","utf8")),gear.data);
 const page=readFileSync("games/ffxiv-collections.html","utf8");
 const start=page.indexOf("const sourceTypes="),end=page.indexOf("function validateCachedRows",start);
 if(start<0||end<0)throw Error("Cannot locate legacy collection normalizer");
 const legacyNormalize=runInNewContext(page.slice(start,end)+"\nnormalizeCatalogue");
 const raw=source=>JSON.parse(readFileSync(join(snapshot,source,"response.json"),"utf8"));
 const legacyCollections={catalogue:Object.fromEntries(Object.entries(COLLECTION_CATEGORIES).map(([k,source])=>[k,legacyNormalize(raw("collect-"+source))])),marketable:raw("universalis-marketable")};
 report.collectionsParity=compareCollections(legacyCollections,await readCollections(client));
 const finderSource=JSON.parse(readFileSync(join(snapshot,"teamcraft/libs/data/src/lib/extracts/extracts.json"),"utf8"));
 const sourceRows=db.prepare("SELECT source_id,ordinal,type,payload FROM finder_source ORDER BY source_id,ordinal").iterate();
 const cursor=sourceRows[Symbol.iterator]();
 const craftPage=readFileSync("games/ffxiv-craft.html","utf8");
 const normalizerStart=craftPage.indexOf("function normalize(row,id){"),normalizerEnd=craftPage.indexOf("async function loadSource",normalizerStart);
 if(normalizerStart<0||normalizerEnd<0)throw Error("Cannot locate legacy Craft normalizer");
 const legacyCraftNormalize=runInNewContext('const arr=x=>Array.isArray(x)?x:[];const pos=x=>Number.isSafeInteger(Number(x))&&Number(x)>0?Number(x):0;'+craftPage.slice(normalizerStart,normalizerEnd)+"\nnormalize");
 const signature=r=>JSON.stringify({types:[...r.types],recipes:r.recipes});
 let craftRecords=0,craftRecipes=0,craftSample=null;
 let next=cursor.next(),sourceCount=0,synthetic=0,matched=0,mismatches=[];
 for(const e of db.prepare("SELECT source_id,item_id,payload FROM finder_extract ORDER BY source_id").iterate()){
  const sources=[];
  while(!next.done&&next.value.source_id===e.source_id){
   const s=next.value;
   if(s.ordinal!==sources.length)throw Error("Finder source order mismatch");
   sources.push({...JSON.parse(s.payload),type:s.type});sourceCount++;next=cursor.next();
  }
  const expected=finderSource[e.source_id];
  const restored={...JSON.parse(e.payload),id:e.source_id,sources};
  if(!isDeepStrictEqual(restored,expected))mismatches.push(e.source_id);
  if(e.item_id>0&&expected){
   const local=normalizeCraftSource(restored,e.item_id),old=legacyCraftNormalize(expected,e.item_id);
   if(signature(local)!==signature(old))throw Error("Craft source parity mismatch "+e.item_id);
   craftRecords++;craftRecipes+=local.recipes.length;
   if(craftSample===null&&local.recipes.length)craftSample=e.item_id;
  }
  if(e.source_id<0){synthetic++;if(e.item_id!==null)throw Error("Synthetic ID mapped to Item");}
  else if(e.item_id!==e.source_id)throw Error("Unmapped Finder item");
  matched++;
 }
 if(!craftRecords||!craftRecipes||craftSample===null)throw Error("Empty Craft catalogue");
 const craft=await createCraftSession(client);
 if(signature(await craft.source(craftSample))!==signature(legacyCraftNormalize(finderSource[craftSample],craftSample)))throw Error("Craft session source mismatch");
 const craftItem=await craft.metadata(craftSample);
 if(craftItem.id!==craftSample||!craftItem.name)throw Error("Craft metadata mismatch");
 report.craftParity={status:"PASS",records:craftRecords,recipes:craftRecipes,sample:craftSample};
 const housing=await createHousingSession(client),housingRows=await housing.catalogue();
 const housingCount=first("SELECT count(*) AS n FROM housing_item","n");
 if(housingRows.length!==housingCount||filterHousing(housingRows,{category:"chairs"}).length!==first("SELECT count(*) AS n FROM housing_item WHERE search_category_id=68","n")||filterHousing(housingRows,{dye:"yes"}).length!==first("SELECT count(*) AS n FROM housing_item WHERE dye_count>0","n"))throw Error("Housing catalogue filter mismatch");
 if(!isDeepStrictEqual(await housing.item(housingRows[0].row_id),housingRows[0]))throw Error("Housing item mismatch");
 report.housingParity={status:"PASS",items:housingCount,chairs:filterHousing(housingRows,{category:"chairs"}).length,dyeable:filterHousing(housingRows,{dye:"yes"}).length,photoIds:housingRows.filter(r=>r.photoHash).length};
 const market=await createMarketSession(client),marketRows=await market.search({category:"weapons",sub:"tank"},{limit:30});
 const expectedMarket=db.prepare("SELECT i.id FROM item i JOIN market_item m ON m.item_id=i.id WHERE m.search_category_id IN (10,11,76,86) AND i.equip_level BETWEEN 0 AND 999 ORDER BY i.name COLLATE NOCASE,i.id LIMIT 30").all().map(r=>r.id);
 if(!marketRows.length||!isDeepStrictEqual(marketRows.map(r=>r.row_id),expectedMarket))throw Error("Market filter parity mismatch");
 const topology=await market.topology();
 if(!isDeepStrictEqual(topology.worlds,raw("universalis-worlds"))||!isDeepStrictEqual(topology.centers,raw("universalis-data-centers")))throw Error("Market topology parity mismatch");
 report.marketParity={status:"PASS",sample:marketRows.length,worlds:topology.worlds.length,centers:topology.centers.length};
 const catalogues=await readBlueAndArmoire(client);
 const expectedBlue=db.prepare("SELECT * FROM blue_spell ORDER BY number,id").all();
 const expectedCabinet=db.prepare("SELECT a.id,a.item_id,a.category_id,a.subcategory_id,i.name,i.icon FROM armoire a JOIN item i ON i.id=a.item_id ORDER BY i.name,a.id").all();
 if(!isDeepStrictEqual(catalogues.blue,expectedBlue)||!isDeepStrictEqual(catalogues.armoire,expectedCabinet)||expectedCabinet.length!==first("SELECT count(*) AS n FROM armoire","n"))throw Error("Blue/Cabinet catalogue parity mismatch");
 report.blueCabinetParity={status:"PASS",blue:expectedBlue.length,armoire:expectedCabinet.length};
 const finder=await createFinderSession(client);
 const sample=await finder.item(itemId);
 if(sample.row_id!==itemId||!sample.fields.Name)throw Error("Finder item adapter mismatch");
 const sourceId=parameters.finderExtract.id;
 if(!isDeepStrictEqual(await finder.extracts(sourceId),finderSource[sourceId]))throw Error("Finder source adapter mismatch");
 report.finderParity={status:matched===Object.keys(finderSource).length&&next.done&&!mismatches.length?"PASS":"DIFF",legacyRecords:Object.keys(finderSource).length,relationalRecords:matched,sources:sourceCount,synthetic,mismatches:mismatches.slice(0,30)};
 if([report.fateParity,report.huntParity,report.vistaParity,report.gatheringParity,report.dutyParity,report.treasureParity,report.gearParity,report.collectionsParity,report.finderParity].some(r=>r.status!=="PASS")){report.status="PARITY_DIFF";process.exitCode=1;}
}catch(error){report.status="FAIL";report.error=String(error?.message||error);process.exitCode=1;}
finally{db.close();writeFileSync(output,JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify(report,null,2));}
