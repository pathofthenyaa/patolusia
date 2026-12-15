// Development adapter for the existing Craft Planner. Keep Teamcraft recipe keys and source order.
import {createFinderSession} from "./finder-adapter.mjs";
const arr=x=>Array.isArray(x)?x:[];
const pos=x=>Number.isSafeInteger(Number(x))&&Number(x)>0?Number(x):0;
export function normalizeCraftSource(row,id){
 if(!row||Number(row.id)!==id||!Array.isArray(row.sources))throw Error("Brak rekordu Teamcraft #"+id);
 const types=new Map();
 for(const s of row.sources){if(!Number.isInteger(s?.type))continue;types.set(s.type,s.data);}
 const recipes=arr(types.get(1)).filter(x=>pos(x?.itemId)===id&&pos(x.yield)&&x.id!=null&&Array.isArray(x.ingredients)&&x.ingredients.every(p=>pos(p?.id)&&pos(p.amount)));
 return {types,recipes};
}
export async function createCraftSession(client){
 const finder=await createFinderSession(client);
 return {
  datasetVersion:finder.datasetVersion,
  search:params=>finder.search(params),
  reference:(namespace,id)=>finder.reference(namespace,id),
  async source(id){return normalizeCraftSource(await finder.extracts(id),id);},
  async metadata(id){
   const item=await finder.item(id);
   return {id:item.row_id,name:item.fields.Name,fields:item.fields,marketable:item.marketable};
  }
 };
}
