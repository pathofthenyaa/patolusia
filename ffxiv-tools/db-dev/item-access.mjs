// Resolve the installed snapshot once per operation; never hide an active database failure.
import {runtimePrepared,datasetRequired} from "./catalogue-loader.mjs";
import {resolveDatasetAccess} from "./dataset-service.mjs";
import {createFinderSession} from "./finder-adapter.mjs";
import {createHousingSession} from "./housing-adapter.mjs";
import {createMarketSession} from "./market-adapter.mjs";
import {readGatheringCatalogue} from "./static-adapters.mjs";
export function createItemAccess({prepared=runtimePrepared,accessFactory=resolveDatasetAccess}={}){
 let access=null,session=null,gathering=null,housing=null,market=null;
 async function local(){
  if(!await prepared())return null;
  access??=accessFactory();
  const status=await access.reader.status();
  if(!status?.datasetVersion){if(datasetRequired())throw Error("Brak aktywnej bazy SQLite. Zainstaluj ją w ustawieniach.");return null;}
  if(session?.datasetVersion!==status.datasetVersion){
   session=await createFinderSession(access.reader);
   if(session.datasetVersion!==status.datasetVersion)throw Error("Dataset changed");
   gathering=null;housing=null;market=null;
  }
  return session;
 }
 async function gather(s){
  if(gathering?.datasetVersion!==s.datasetVersion){gathering=await readGatheringCatalogue(access.reader);if(gathering.datasetVersion!==s.datasetVersion){gathering=null;throw Error("Dataset changed");}}
  return gathering.data;
 }
 async function tc(s,kind,ids){
  if(kind==="maps"||kind==="places")return s.locations(kind,ids);
  if(kind==="extracts")return Object.fromEntries(await Promise.all(ids.map(async id=>[id,await s.extracts(id)])));
  if(kind==="instances")return Object.fromEntries(await Promise.all(ids.map(async id=>[id,{en:await s.reference("TeamcraftInstance",id)}])));
  throw Error("Unsupported source");
 }
 async function extra(kind){const s=await local();if(!s)return null;const result=kind==="housing"?(housing??=await createHousingSession(access.reader)):(market??=await createMarketSession(access.reader));if(result.datasetVersion!==s.datasetVersion){housing=null;market=null;throw Error("Dataset changed");}return result;}
 return {local,gather,tc,housing:()=>extra("housing"),market:()=>extra("market"),close(){access?.close();access=null;session=null;gathering=null;housing=null;market=null;}};
}
export function localSearchTerms(value){
 const folded=v=>String(v??"").normalize("NFKD").toLowerCase().replace(/\p{M}/gu,"").replace(/[^\p{L}\p{N}]+/gu,"");
 return {folded:folded(value),terms:[...new Set((String(value??"").normalize("NFC").toLowerCase().match(/[\p{L}\p{N}\p{M}]+/gu)||[]).map(folded).filter(Boolean))]};
}
