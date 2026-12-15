// Standalone diagnostic only. No production DB or user data is opened.
const runtime="https://cdn.jsdelivr.net/npm/@sqlite.org/sqlite-wasm@3.54.1-build1/dist/index.mjs";
const step=text=>postMessage({type:"step",text});
const ensure=(condition,message)=>{if(!condition)throw Error(message);};
const fixtureSize=20*1024*1024;
async function rawProbe(seed){
 const dir=await (await navigator.storage.getDirectory()).getDirectoryHandle("patolusia-ffxiv-db-probe-raw-v1",{create:seed});
 const file=await dir.getFileHandle("fixture.bin",{create:seed});
 const h=await file.createSyncAccessHandle(),chunk=new Uint8Array(1024*1024),t=performance.now();
 try{
  if(seed){h.truncate(0);for(let i=0;i<20;i++){chunk.fill(i+1);ensure(h.write(chunk,{at:i*chunk.length})===chunk.length,"Niepełny zapis OPFS");}h.flush();}
  else{ensure(h.getSize()===fixtureSize,"Błędny rozmiar OPFS");for(let i=0;i<20;i++){ensure(h.read(chunk,{at:i*chunk.length})===chunk.length&&chunk.every(v=>v===i+1),"Błędne dane OPFS");}}
  ensure(h.getSize()===fixtureSize,"Błędny rozmiar pliku");step("PASS — OPFS "+(seed?"zapis":"odczyt")+" 20 MiB: "+Math.round(performance.now()-t)+" ms");
 }finally{h.close();}
}
const schema=`CREATE TABLE IF NOT EXISTS item(id INTEGER PRIMARY KEY,name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS recipe(id INTEGER PRIMARY KEY,item_id INTEGER NOT NULL REFERENCES item(id));
CREATE TABLE IF NOT EXISTS ingredient(recipe_id INTEGER NOT NULL REFERENCES recipe(id),item_id INTEGER NOT NULL REFERENCES item(id),quantity INTEGER NOT NULL CHECK(quantity>0),PRIMARY KEY(recipe_id,item_id));
CREATE TABLE IF NOT EXISTS metadata(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS item_name ON item(name COLLATE NOCASE);`;
function check(db){
 ensure(db.selectValue("SELECT count(*) FROM item")===30000,"Błędna liczba przedmiotów");
 ensure(db.selectValue("SELECT i.name || ':' || g.quantity FROM ingredient g JOIN item i ON i.id=g.item_id WHERE g.recipe_id=1")==="Item 00002:3","Błędna relacja");
 const t=performance.now();ensure(db.selectValue("SELECT count(*) FROM item WHERE name LIKE 'Item 012%'")===100,"Błędne wyszukiwanie");
 step("PASS — relacje i wyszukiwanie 30 000 rekordów: "+Math.round(performance.now()-t)+" ms");
 ensure(db.selectValue("PRAGMA integrity_check")==="ok","Błąd integralności SQLite");ensure(db.selectValue("SELECT count(*) FROM pragma_foreign_key_check")===0,"Błąd kluczy obcych");step("PASS — integralność i klucze obce");
 const marker=db.selectValue("SELECT value FROM metadata WHERE key='marker'");ensure(typeof marker==="string"&&marker.length>0,"Brak markera");
 return marker;
}
self.onmessage=async e=>{
 const seed=e.data?.mode==="seed";let db,pool;
 try{
  ensure(seed||e.data?.mode==="verify","Nieznany tryb");
  await rawProbe(seed);
  const t=performance.now(),{default:init}=await import(runtime),sqlite=await init();
  ensure(typeof sqlite.installOpfsSAHPoolVfs==="function","Brak SQLite OPFS SAH Pool");
  step("SQLite "+sqlite.version.libVersion+" · inicjalizacja "+Math.round(performance.now()-t)+" ms");
  pool=await sqlite.installOpfsSAHPoolVfs({name:"ffxiv-probe-v1",directory:"patolusia-ffxiv-db-probe-sqlite-v1",initialCapacity:6,clearOnInit:false,preserveOnInitFailure:true});
  if(!seed)ensure(pool.getFileNames().includes("/fixture.sqlite3"),"Brak istniejącej bazy testowej — najpierw pełny test");
  db=new pool.OpfsSAHPoolDb("/fixture.sqlite3",seed?"c":"r");
  db.exec("PRAGMA foreign_keys=ON");
  if(seed){
   const start=performance.now();
   db.exec(schema);
   db.exec("BEGIN; DELETE FROM ingredient; DELETE FROM recipe; DELETE FROM item; DELETE FROM metadata; WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<30000) INSERT INTO item SELECT n,printf('Item %05d',n) FROM seq; INSERT INTO recipe VALUES(1,1); INSERT INTO ingredient VALUES(1,2,3);");
   try{db.exec({sql:"INSERT INTO metadata VALUES('marker',?)",bind:[crypto.randomUUID()]});db.exec("COMMIT");}catch(e){db.exec("ROLLBACK");throw e;}
   step("PASS — zapis 30 000 rekordów: "+Math.round(performance.now()-start)+" ms");
   let rejected=false;try{db.exec("INSERT INTO ingredient VALUES(1,999999,1)");}catch(e){rejected=true;}ensure(rejected,"Nie odrzucono błędnego klucza obcego");
   db.exec("BEGIN; DELETE FROM ingredient; ROLLBACK;");ensure(db.selectValue("SELECT count(*) FROM ingredient")===1,"Rollback nie odtworzył danych");step("PASS — odrzucono błędny klucz obcy, rollback");
  }
  const marker=check(db);
  const bytes=db.selectValue("PRAGMA page_count")*db.selectValue("PRAGMA page_size");step("Baza SQLite: "+bytes+" B");
  db.close();db=null;pool.pauseVfs();pool=null;
  postMessage({type:"done",result:{marker,bytes}});
 }catch(e){try{db?.close();pool?.pauseVfs();}catch(_){}postMessage({type:"error",message:String(e?.message||e)});}
};
