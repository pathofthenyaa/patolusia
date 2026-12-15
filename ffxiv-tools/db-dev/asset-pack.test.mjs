import test from "node:test";
import assert from "node:assert/strict";
import {createHash,webcrypto} from "node:crypto";
import {inspectAssetPack,inspectAssetSet,createAssetPackStore,validateAssetManifest} from "./asset-pack.mjs";
if(!globalThis.crypto)globalThis.crypto=webcrypto;
const url="https://v2.xivapi.com/api/asset?format=png&path=ui%2Ficon%2F000000%2F000058.tex";
const origin="https://local.test";
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=","base64");
function pack(n=0,bad=false){
 const bytes=Buffer.concat([png,Buffer.from([n])]);
 const manifest={schema:1,kind:"icons",entries:[{url,size:bytes.length,mime:"image/png",sha256:bad?"0".repeat(64):createHash("sha256").update(bytes).digest("hex")}]};
 const h=Buffer.from(JSON.stringify(manifest)),prefix=Buffer.alloc(4);prefix.writeUInt32LE(h.length);
 return new Blob([prefix,h,bytes]);
}
function fixture(){
 const all=new Map();const storage={async open(name){if(!all.has(name))all.set(name,new Map());const m=all.get(name);return {async match(k){return m.get(k)?.clone();},async put(k,r){m.set(k,r.clone());},async delete(k){return m.delete(k);},async keys(){return [...m.keys()];}};},async delete(n){return all.delete(n);}};
 const directories=new Map();
 const missing=()=>Object.assign(Error("Missing entry"),{name:"NotFoundError"});
 const root={async removeEntry(name){if(!directories.delete(name))throw missing();},async getDirectoryHandle(name,{create=false}={}){
  if(!directories.has(name)){if(!create)throw missing();directories.set(name,new Map());}
  const files=directories.get(name);
  return {async getFileHandle(n,{create=false}={}){
   if(!files.has(n)){if(!create)throw missing();files.set(n,new Blob());}
   return {async getFile(){if(!files.has(n))throw missing();return files.get(n);},async createWritable(){
    const chunks=[];return {async write(data){chunks.push(data instanceof Uint8Array?data.slice():data);},async close(){files.set(n,new Blob(chunks));},async abort(){}};
   }};
  }};
 }};
 const getDirectory=async()=>root;
 const store=createAssetPackStore({storage,origin,getDirectory,locks:{request:(n,o,fn)=>fn()}});
 return {store,all,storage,getDirectory,directories};
}
test("canonical static URLs only; query order normalized; APIs excluded",()=>{
 const C=globalThis.FFXIVOfflineAssets;
 assert.equal(C.key("https://v2.xivapi.com/api/asset?path=ui/icon/000000/000058.tex&format=png").url,url);
 assert.equal(C.key("https://universalis.app/api/v2/marketable"),null);
 assert.equal(C.key("https://v2.xivapi.com/api/sheet/Item/1"),null);
 assert.equal(C.key("https://v2.xivapi.com/api/asset?format=png&path=ui/icon/000000/000058.tex&x=1"),null);
 assert.throws(()=>validateAssetManifest({schema:1,kind:"maps",entries:[{url}]}),/Invalid/);
});
test("private asset pack validation, atomic activation, bad hash, cancellation, rollback, removal",async()=>{
 const {store}=fixture(),a=pack(1),b=pack(2);
 assert.equal(await store.status("icons"),null);
 const first=await store.install(a);assert.equal(first.count,1);assert.equal(first.complete,true);
 await assert.rejects(store.install(pack(3,true)),/Invalid asset/);
 assert.equal((await store.status("icons")).version,first.version);
 const controller=new AbortController();await assert.rejects(store.install(b,{signal:controller.signal,onProgress:()=>controller.abort()}),/abort/i);
 assert.equal((await store.status("icons")).version,first.version);
 const second=await store.install(b);assert.notEqual(second.version,first.version);assert.equal(second.previous,true);
 assert.equal((await store.rollback("icons")).version,first.version);
 await store.remove("icons");assert.equal(await store.status("icons"),null);
 await assert.rejects(inspectAssetPack(new Blob([new Uint8Array(12)])),/Invalid pack header/);
});

test("photo keys preserve Unicode paths and reject unrelated resources",()=>{
 const C=globalThis.FFXIVOfflineAssets;
 assert.equal(C.key("https://en.ff14housing.com/images/pic/abcdef12345_img1.jpg").kind,"housing");
 const photo=C.key("https://www.ffxivcollection.com/wp-content/uploads/images/patch-3/装備/写真.jpg");
 assert.equal(photo.kind,"gear");assert.match(photo.url,/%E8%A3%85%E5%82%99/);
 assert.equal(C.key("https://ffxivcollect.com/images/icons/mounts/1.png").kind,"collections");
 assert.equal(C.key("https://xivapi.com/i/004000/004501.png").kind,"collections");
 assert.equal(C.key("https://ffxivcollect.com/api/mounts"),null);
 assert.equal(C.key("https://www.ffxivcollection.com/en/abes-jacket/"),null);
 assert.equal(C.key("https://en.ff14housing.com/images/pic/abcdef12345_img1.jpg?x=1"),null);
});

test("XIVAPI WebP and JPEG are distinct canonical assets",()=>{
 const C=globalThis.FFXIVOfflineAssets;
 const webp="https://v2.xivapi.com/api/asset?format=webp&path=ui%2Ficon%2F068000%2F068352_hr1.tex";
 assert.equal(C.key("https://v2.xivapi.com/api/asset?path=ui/icon/068000/068352_hr1.tex&format=webp").url,webp);
 assert.equal(C.key(webp.replace("webp","jpg")).kind,"icons");
 assert.notEqual(C.key(webp.replace("webp","png")).url,webp);
 assert.equal(C.key("https://v2.xivapi.com/api/asset/map/s1d1/00?format=webp").kind,"maps");
 assert.equal(C.key(webp.replace("webp","html")),null);
});
function multipart({bad=false,duplicate=false,wrongGroup=false}={}){
 const entries=[0,1].map(i=>({url:i&&!duplicate?url.replace("000058.tex","000059.tex"):url,size:png.length,sha256:createHash("sha256").update(png).digest("hex"),mime:"image/png"}));
 const setId=wrongGroup?"0".repeat(64):createHash("sha256").update(JSON.stringify({kind:"icons",entries})).digest("hex");
 return entries.map((entry,i)=>{
  const h=Buffer.from(JSON.stringify({schema:2,kind:"icons",entries:[entry],part:{setId,index:i+1,count:2}}));
  const prefix=Buffer.alloc(4);prefix.writeUInt32LE(h.length);
  const bytes=Buffer.from(png);if(bad&&i===1)bytes[bytes.length-1]^=1;
  return new Blob([prefix,h,bytes]);
 });
}
test("multipart requires complete coherent set; failed update keeps active package",async()=>{
 const {store}=fixture(),old=await store.install(pack(4)),parts=multipart();
 const inspected=await inspectAssetSet(parts.slice().reverse());
 assert.equal(inspected.count,2);assert.equal(inspected.parts[0].part.index,1);
 await assert.rejects(store.installParts([parts[0]]),/Incomplete/);
 await assert.rejects(store.installParts([parts[0],parts[0]]),/Duplicate/);
 await assert.rejects(store.installParts(multipart({duplicate:true})),/Invalid multipart entries/);
 await assert.rejects(store.installParts(multipart({wrongGroup:true})),/checksum/);
 await assert.rejects(store.installParts(multipart({bad:true})),/Invalid asset/);
 assert.equal((await store.status("icons")).version,old.version);
 const controller=new AbortController();
 await assert.rejects(store.installParts(parts,{signal:controller.signal,onProgress:p=>{if(p.part===2)controller.abort();}}),/abort/i);
 assert.equal((await store.status("icons")).version,old.version);
 const current=await store.installParts(parts.slice().reverse());assert.equal(current.count,2);assert.equal(current.version,inspected.version);
 assert.equal((await store.rollback("icons")).version,old.version);
 assert.equal((await store.installParts(parts)).version,current.version);
});


test("intact containers retain exact bytes, direct slices and legacy compatibility",async()=>{
 const {store,all,storage,getDirectory,directories}=fixture(),C=globalThis.FFXIVOfflineAssets;
 const bytes=Buffer.concat([png,Buffer.alloc(4096,7)]);
 const sha256=createHash("sha256").update(bytes).digest("hex");
 const entries=Array.from({length:1024},(_,i)=>({url:C.key("https://v2.xivapi.com/api/asset?format=png&path=ui/icon/000000/"+String(i+1).padStart(6,"0")+".tex").url,size:bytes.length,mime:"image/png",sha256}));
 const h=Buffer.from(JSON.stringify({schema:1,kind:"icons",entries})),prefix=Buffer.alloc(4);prefix.writeUInt32LE(h.length);
 const original=new Blob([prefix,h,...entries.map(()=>bytes)]);
 const active=await store.install(original);
 assert.equal(active.backend,"ffpack-opfs-v1");assert.equal(active.count,1024);assert.deepEqual(active.parts,[original.size]);
 const cache=all.get(C.cacheName("icons",active.version));
 assert.equal(cache.size,1);
 const dir=directories.get(C.packDirectory("icons",active.version));assert.equal(dir.size,1);
 assert.deepEqual(Buffer.from(await dir.get(C.partName(0)).arrayBuffer()),Buffer.from(await original.arrayBuffer()));
 for(const n of [0,252,512,1023]){
  const r=await C.readInstalledAsset(entries[n].url,{storage,origin,getDirectory});
  assert.equal(r.headers.get("Content-Type"),"image/png");
  assert.deepEqual(Buffer.from(await r.arrayBuffer()),bytes);
 }
 dir.delete(C.partName(0));
 assert.equal((await store.status("icons")).complete,false);
 assert.equal(await C.readInstalledAsset(entries[0].url,{storage,origin,getDirectory}),null);
 const legacyVersion="a".repeat(64);
 all.set(C.cacheName("icons",legacyVersion),new Map([[url,new Response(png,{headers:{"Content-Type":"image/png"}})]]));
 all.get(C.pointers).set(C.marker(origin,"icons"),new Response(JSON.stringify({active:{version:legacyVersion,count:1,bytes:png.length},previous:null})));
 assert.equal((await store.status("icons")).complete,true);
 assert.deepEqual(Buffer.from(await (await C.readInstalledAsset(url,{storage,origin,getDirectory})).arrayBuffer()),png);
 await store.remove("icons");
 assert.equal(await store.status("icons"),null);
});
