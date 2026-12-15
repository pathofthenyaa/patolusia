import {runQuery} from "./queries.mjs";
// Isolated development installer. Does not access production data or user settings.
export const SCHEMA_VERSION=12;
export const RUNTIME_VERSION="3.54.1-build1";
const hashRE=/^[a-f0-9]{64}$/;
const MAX_BYTES=256*1024*1024;
const ensure=(condition,message)=>{if(!condition)throw new Error(message);};
export function validateManifest(m){
  ensure(m && m.manifestVersion===1 && m.channel==="development","Unsupported development manifest");
  ensure(m.schemaVersion===SCHEMA_VERSION && m.runtimeVersion===RUNTIME_VERSION,"Incompatible dataset/runtime");
  const d=m.database;
  ensure(d && d.file==="game.sqlite3" && Number.isSafeInteger(d.size) && d.size>=512 && d.size<=MAX_BYTES,"Invalid database size");
  ensure(hashRE.test(d.sha256) && hashRE.test(m.sourceSnapshotSha256),"Invalid checksum");
  ensure(m.datasetVersion=== "s"+SCHEMA_VERSION+"-"+d.sha256,"Invalid dataset version");
  return {manifestVersion:1,channel:"development",schemaVersion:SCHEMA_VERSION,runtimeVersion:RUNTIME_VERSION,
    sourceSnapshotSha256:m.sourceSnapshotSha256,datasetVersion:m.datasetVersion,database:{file:"game.sqlite3",size:d.size,sha256:d.sha256}};
}
export async function verifyBytes(m,bytes){
  m=validateManifest(m);
  ensure(bytes instanceof Uint8Array && bytes.byteLength===m.database.size,"Database length mismatch");
  ensure(new TextDecoder().decode(bytes.subarray(0,16))==="SQLite format 3\u0000","Invalid SQLite header");
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
  ensure(hash===m.database.sha256,"Database checksum mismatch");
}
const slotName=slot=>"/game-"+slot+".sqlite3";
const validSlot=slot=>slot===0||slot===1;
function checkDatabase(pool,entry,full){
  ensure(entry && validSlot(entry.slot),"Invalid dataset slot");
  const m=validateManifest(entry.manifest);
  ensure(pool.getFileNames().includes(slotName(entry.slot)),"Dataset missing from OPFS");
  const db=new pool.OpfsSAHPoolDb(slotName(entry.slot),"r");
  try{
    db.exec("PRAGMA query_only=ON; PRAGMA trusted_schema=OFF");
    ensure(db.selectValue("PRAGMA user_version")===SCHEMA_VERSION,"Database schema mismatch");
    ensure(db.selectValue("SELECT value FROM metadata WHERE key='snapshot_sha256'")===m.sourceSnapshotSha256,"Snapshot mismatch");
    ensure(db.selectValue("SELECT count(*) FROM unresolved")===0,"Unresolved references");
    ensure(db.selectValue("SELECT count(*) FROM duty_catalogue WHERE duty_id IS NULL")===0,"Unlinked duties");
    if(full){
      ensure(db.selectValue("PRAGMA integrity_check")==="ok","Database integrity failed");
      ensure(db.selectValue("SELECT count(*) FROM pragma_foreign_key_check")===0,"Foreign keys failed");
    }
    return {datasetVersion:m.datasetVersion,items:db.selectValue("SELECT count(*) FROM item")};
  }finally{db.close();}
}
// IndexedDB transaction completion, not request success, is the commit boundary.
function pointerStore(){
  const open=()=>new Promise((resolve,reject)=>{
    const req=indexedDB.open("patolusia-ffxiv-dev-dataset-pointer-s12",1);
    req.onupgradeneeded=()=>req.result.createObjectStore("pointer");
    req.onsuccess=()=>{const db=req.result;db.onversionchange=()=>db.close();resolve(db);};
    req.onerror=()=>reject(req.error);
    req.onblocked=()=>reject(Error("Dataset pointer blocked"));
  });
  const access=async(write,value)=>{
    const db=await open();
    try{return await new Promise((resolve,reject)=>{
      const tx=db.transaction("pointer",write?"readwrite":"readonly");
      const store=tx.objectStore("pointer");
      const req=write?store.put(value,"active"):store.get("active");
      tx.oncomplete=()=>resolve(write?value:req.result||null);
      tx.onerror=()=>reject(tx.error||req.error);
      tx.onabort=()=>reject(tx.error||Error("Pointer transaction aborted"));
    });}finally{db.close();}
  };
  return {read:()=>access(false),write:v=>access(true,v)};
}
export function createDatasetManager({sqlite,store=pointerStore(),locks=globalThis.navigator?.locks}){
  ensure(locks && typeof locks.request==="function","Web Locks required for safe concurrent access");
  let pool=null;
  const exclusive=async fn=>locks.request("patolusia-ffxiv-dev-dataset-s12",{mode:"exclusive"},async()=>{
    if(!pool)pool=await sqlite.installOpfsSAHPoolVfs({name:"ffxiv-dev-dataset-s12",directory:"patolusia-ffxiv-dev-dataset-s12",initialCapacity:8,clearOnInit:false,preserveOnInitFailure:true});
    else await pool.unpauseVfs();
    try{return await fn(pool);}finally{pool.pauseVfs();}
  });
  async function current(p){
    const pointer=await store.read();
    if(!pointer?.active)return null;
    try{checkDatabase(p,pointer.active,false);return pointer.active;}
    catch(error){
      if(!pointer.previous)throw error;
      checkDatabase(p,pointer.previous,true);
      await store.write({active:pointer.previous,previous:null});
      return pointer.previous;
    }
  }
  return {
    status:()=>exclusive(async p=>{
      const active=await current(p);
      return active?checkDatabase(p,active,false):null;
    }),
    install:async(manifest,bytes)=>{
      const m=validateManifest(manifest);
      // Own a private copy before awaiting anything; caller cannot mutate the verified bytes.
      ensure(bytes instanceof Uint8Array && bytes.byteLength===m.database.size,"Database length mismatch");
      const owned=bytes.slice();
      await verifyBytes(m,owned);
      return exclusive(async p=>{
        const active=await current(p);
        if(active?.manifest.datasetVersion===m.datasetVersion)return checkDatabase(p,active,true);
        const slot=active?1-active.slot:0;
        const entry={slot,manifest:m};
        // The inactive slot can hold the rollback copy. Invalidate its pointer
        // before any overwrite so a failed import never leaves a stale rollback.
        if(active){
          const pointer=await store.read();
          if(pointer?.previous?.slot===slot)await store.write({active,previous:null});
        }
        // Only overwrite the inactive slot. The existing active pointer remains untouched.
        p.importDb(slotName(slot),owned);
        const result=checkDatabase(p,entry,true);
        // No DB is open at this point. Only promote after validation succeeds.
        await store.write({active:entry,previous:active||null});
        return result;
      });
    },
    rollback:()=>exclusive(async p=>{
      const pointer=await store.read();
      ensure(pointer?.active && pointer?.previous && pointer.active.slot!==pointer.previous.slot,"No previous dataset");
      const result=checkDatabase(p,pointer.previous,true);
      await store.write({active:pointer.previous,previous:pointer.active});
      return result;
    }),
    query:(name,params={},expectedVersion=null)=>exclusive(async p=>{
      const active=await current(p);
      ensure(active,"No installed dataset");
      const version=active.manifest.datasetVersion;
      ensure(expectedVersion===null||expectedVersion===version,"Dataset changed; reload module");
      const db=new p.OpfsSAHPoolDb(slotName(active.slot),"r");
      try{
        db.exec("PRAGMA query_only=ON; PRAGMA trusted_schema=OFF");
        return {datasetVersion:version,rows:runQuery(db,name,params)};
      }finally{db.close();}
    }),
    // Named queries only; caller cannot provide SQL.
  };
}
