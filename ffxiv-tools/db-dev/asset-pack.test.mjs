import test from "node:test";
import assert from "node:assert/strict";
import {createHash,webcrypto} from "node:crypto";
import {inspectAssetPack,createAssetPackStore,validateAssetManifest} from "./asset-pack.mjs";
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
 const store=createAssetPackStore({storage,origin,locks:{request:(n,o,fn)=>fn()}});
 return {store,all};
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
