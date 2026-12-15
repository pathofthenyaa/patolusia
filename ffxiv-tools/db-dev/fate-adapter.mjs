// Migration candidate. Does not replace the live FATE loader.
export async function readFateCatalogue(client){
 const status=await client.status();
 if(!status?.datasetVersion)throw Error("No installed dataset");
 const datasetVersion=status.datasetVersion;
 const rows=[],ids=new Set(),limit=500;
 for(let offset=0;offset<=10000;offset+=limit){
  const result=await client.query("fateCatalogue",{limit,offset},datasetVersion);
  if(result.datasetVersion!==datasetVersion||!Array.isArray(result.rows)||result.rows.length>limit)throw Error("Invalid FATE page");
  for(const r of result.rows){
   if(!Number.isSafeInteger(r.id)||r.id<=0||typeof r.name!=="string"||!r.name.trim()||!Number.isInteger(r.level)||r.level<=0||(r.zone!==null&&typeof r.zone!=="string")||ids.has(r.id))throw Error("Invalid FATE row");
   ids.add(r.id);rows.push({id:r.id,name:r.name,level:r.level,zone:r.zone});
  }
  if(result.rows.length<limit){
   if(!rows.length)throw Error("Empty FATE catalogue");
   return {datasetVersion,data:{rows}};
  }
 }
 throw Error("FATE catalogue exceeds supported size");
}
export function compareFateCatalogues(legacy,relational){
 const old=new Map(legacy.map(r=>[r.id,r]));
 const next=new Map(relational.map(r=>[r.id,r]));
 const missing=[...old.keys()].filter(k=>!next.has(k));
 const added=[...next.keys()].filter(k=>!old.has(k));
 const changed=[];
 for(const [id,r] of old){
  const n=next.get(id);
  if(!n)continue;
  const fields=["name","level","zone"].filter(k=>r[k]!==n[k]);
  if(fields.length)changed.push({id,fields});
 }
 return {status:!missing.length&&!added.length&&!changed.length&&old.size===legacy.length&&next.size===relational.length?"PASS":"DIFF",legacyRows:legacy.length,relationalRows:relational.length,missing,added,changed};
}
