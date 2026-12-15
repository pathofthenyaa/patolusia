// Migration candidate; no changes to existing tracking or route state.
export async function readHuntCatalogue(client){
 const status=await client.status();
 if(!status?.datasetVersion)throw Error("No installed dataset");
 const version=status.datasetVersion;
 async function read(name,params={}){
  const r=await client.query(name,params,version);
  if(r.datasetVersion!==version||!Array.isArray(r.rows))throw Error("Invalid Hunt response");
  return r.rows;
 }
 const meta=await read("huntMetadata");
 if(meta.length!==1)throw Error("Invalid Hunt metadata");
 const data=JSON.parse(meta[0].payload);
 if(data.schema!==1||!Array.isArray(data.groups)||!data.routeMaps)throw Error("Invalid Hunt metadata");
 const entries=[],ids=new Set(),limit=100;
 for(let offset=0;offset<=10000;offset+=limit){
  const rows=await read("huntCatalogue",{limit,offset});
  if(rows.length>limit)throw Error("Invalid Hunt page");
  for(const row of rows){
   const {name,_sourceOrdinal,...extra}=JSON.parse(row.payload);
   const points=JSON.parse(row.points).map(p=>({...p.payload,x:p.x,y:p.y,z:p.z}));
   if(typeof row.id!=="string"||ids.has(row.id)||typeof name!=="string"||!name||_sourceOrdinal!==entries.length||
      !Number.isSafeInteger(row.monster_id)||!Number.isSafeInteger(row.map_id)||!data.routeMaps[row.map_id]||
      !Array.isArray(extra.areas)||!Array.isArray(extra.kills)||points.some(p=>![p.x,p.y,p.z].every(Number.isFinite)))throw Error("Invalid Hunt row");
   ids.add(row.id);
   entries.push({...extra,id:row.id,nameId:row.monster_id,name,mapId:row.map_id,expansion:row.expansion,stage:row.stage,points});
  }
  if(rows.length<limit){
   if(!entries.length)throw Error("Empty Hunt catalogue");
   return {datasetVersion:version,data:{...data,entries}};
  }
 }
 throw Error("Hunt catalogue exceeds supported size");
}
function canonical(value){
 if(Array.isArray(value))return value.map(canonical);
 if(value&&typeof value==="object")return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));
 return value;
}
export function compareHuntCatalogues(legacy,relational){
 const {entries:old,...oldMeta}=legacy;
 const {entries:next,...nextMeta}=relational;
 const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
 const lookup=new Map(next.map(r=>[r.id,r]));
 const oldIds=new Set(old.map(r=>r.id));
 const missing=old.filter(r=>!lookup.has(r.id)).map(r=>r.id);
 const added=next.filter(r=>!oldIds.has(r.id)).map(r=>r.id);
 const changed=old.filter(r=>lookup.has(r.id)&&!equal(r,lookup.get(r.id))).map(r=>r.id);
 const metaMatches=equal(oldMeta,nextMeta);
 const orderMatches=old.length===next.length&&old.every((r,i)=>r.id===next[i].id);
 return {status:metaMatches&&orderMatches&&!missing.length&&!added.length&&!changed.length&&lookup.size===next.length&&oldIds.size===old.length?"PASS":"DIFF",legacyEntries:old.length,relationalEntries:next.length,legacyPoints:old.reduce((n,r)=>n+r.points.length,0),relationalPoints:next.reduce((n,r)=>n+r.points.length,0),metaMatches,orderMatches,missing,added,changed};
}
