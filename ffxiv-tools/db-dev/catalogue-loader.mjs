// Transitional catalogue selection. Never mask an active SQLite query failure.
import {resolveDatasetAccess} from "./dataset-service.mjs";
import {RUNTIME_CACHE} from "./runtime-cache.mjs";
import {readFateCatalogue} from "./fate-adapter.mjs";
import {readHuntCatalogue} from "./hunt-adapter.mjs";
import {readVistaCatalogue,readGatheringCatalogue,readDutyCatalogue,readGearCatalogue,readTreasureCatalogues} from "./static-adapters.mjs";
import {readCollections} from "./collections-adapter.mjs";
const readers=Object.freeze({fate:readFateCatalogue,hunts:readHuntCatalogue,vistas:readVistaCatalogue,gathering:readGatheringCatalogue,duty:readDutyCatalogue,gear:readGearCatalogue,
 collections:async client=>{const {datasetVersion,...data}=await readCollections(client);return {datasetVersion,data};},
 treasure:async client=>{const {datasetVersion,...data}=await readTreasureCatalogues(client);return {datasetVersion,data};}});
export const DATASET_REQUIRED_KEY="patolusia.ffxivTools.sqliteActive.v1";
export function datasetRequired(){try{return globalThis.localStorage?.getItem(DATASET_REQUIRED_KEY)==="1";}catch{return false;}}
export function markDatasetRequired(){globalThis.localStorage?.setItem(DATASET_REQUIRED_KEY,"1");}
export async function runtimePrepared(storage=globalThis.caches){
 const ready=!!storage&&!!await (await storage.open(RUNTIME_CACHE)).match(new URL("./vendor/sqlite-wasm/runtime-manifest.json",import.meta.url).href);
 if(!ready&&datasetRequired())throw Error("Silnik SQLite niedostępny. Przywróć go w ustawieniach.");
 return ready;
}
export function createCatalogueLoader(kind,{legacy,accessFactory=resolveDatasetAccess,prepared=runtimePrepared,readersByKind=readers}={}){
 if(!Object.hasOwn(readersByKind,kind)||typeof legacy!=="function")throw Error("Invalid catalogue loader");
 let access=null,last=null,closed=false;
 async function load({invalidate=false}={}){
  if(closed)throw Error("Catalogue loader closed");
  const ready=await prepared();
  if(ready){
   access??=accessFactory();
   const status=await access.reader.status();
   if(status?.datasetVersion){
    if(!invalidate&&last?.source==="sqlite"&&last.datasetVersion===status.datasetVersion)return last;
    const result=await readersByKind[kind](access.reader);
    if(result.datasetVersion!==status.datasetVersion)throw Error("Dataset changed; reload module");
    last={source:"sqlite",datasetVersion:result.datasetVersion,data:result.data};
    return last;
   }
  }
  if(datasetRequired())throw Error("Brak aktywnej bazy SQLite. Zainstaluj ją w ustawieniach.");
  if(!invalidate&&last?.source==="legacy")return last;
  last={source:"legacy",datasetVersion:null,data:await legacy(invalidate)};
  return last;
 }
 return {load,localReader(){return last?.source==="sqlite"?access.reader:null;},close(){if(!closed){closed=true;access?.close();last=null;}}};
}
