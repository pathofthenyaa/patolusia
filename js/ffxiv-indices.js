(()=>{"use strict";
const files={gear:"gear-index.json",fate:"fates.json",treasure:"treasure-catalogue.json"},memory=new Map(),pending=new Map(),legacyChecks=new Map();
const raw="https://raw.githubusercontent.com/pathofthenyaa/patolusia/main/ffxiv-tools/data/";
const bundled=new URL("../ffxiv-tools/data/",document.currentScript.src);
const assert=(ok)=>{if(!ok)throw Error("Nieprawidłowy indeks");};
function imageUrl(s){if(typeof s!=="string")return false;try{const u=new URL(s);return u.protocol==="https:"&&u.hostname==="www.ffxivcollection.com"&&u.pathname.startsWith("/wp-content/uploads/images/");}catch(e){return false;}}
function valid(key,d){
 if(key==="treasure"){assert(d?.schema===1&&Number.isFinite(Date.parse(d.updatedAt))&&d.items&&d.maps&&Array.isArray(d.rows)&&d.rows.length>0);for(const [id,m] of Object.entries(d.maps))assert(String(m.id)===id&&typeof m.name==="string"&&m.name&&/^https:\/\/v2\.xivapi\.com\/api\/asset\/map\/[a-z0-9]+\/[0-9]+$/i.test(m.image)&&Number.isFinite(m.size)&&m.size>0);for(const [id,m] of Object.entries(d.items))assert(String(m.id)===id&&typeof m.name==="string"&&m.name&&Number.isInteger(m.party)&&m.party>0&&Array.isArray(m.loot)&&m.loot.every(x=>Number.isSafeInteger(x)&&x>0));const ids=new Set();for(const r of d.rows){assert(typeof r.id==="string"&&!ids.has(r.id)&&Object.hasOwn(d.items,r.item)&&Object.hasOwn(d.maps,r.map)&&[r.x,r.y,r.rawX,r.rawY].every(Number.isFinite));ids.add(r.id);}return d;}
 if(key==="fate"){assert(Array.isArray(d?.rows)&&d.rows.length>0&&d.rows.every(r=>Number.isSafeInteger(r.id)&&r.id>0&&typeof r.name==="string"&&r.name.trim()&&Number.isInteger(r.level)&&r.level>0&&(r.zone===null||typeof r.zone==="string")));return d;}
 assert(key==="gear"&&d?.schema===1&&Number.isFinite(Date.parse(d.updatedAt))&&d.sets&&d.items&&Object.keys(d.sets).length>0);
 const reverse={};for(const [url,s] of Object.entries(d.sets)){assert(url===s.source&&url.startsWith("https://www.ffxivcollection.com/en/")&&typeof s.name==="string"&&s.name&&Array.isArray(s.shots)&&s.shots.length&&s.shots.every(x=>imageUrl(x.url)&&typeof x.label==="string")&&Array.isArray(s.members)&&s.members.length);for(const m of s.members){assert(Number.isSafeInteger(m.id)&&m.id>0&&/^[a-f0-9]{11}$/.test(m.lodestone)&&(!m.icon||imageUrl(m.icon)));(reverse[m.id]??=[]).push(url);}}
 assert(Object.keys(reverse).length===Object.keys(d.items).length&&Object.entries(reverse).every(([id,v])=>Array.isArray(d.items[id])&&JSON.stringify(v.sort())===JSON.stringify([...d.items[id]].sort())));return d;
}
let dbPromise;function db(){if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{const r=indexedDB.open("patolusia.ffxiv.indices",1);r.onupgradeneeded=()=>r.result.createObjectStore("indices");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error("Magazyn zablokowany"));});return dbPromise;}
async function stored(k){try{const d=await db();return await new Promise((resolve,reject)=>{const r=d.transaction("indices").objectStore("indices").get(k);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}catch(e){return null;}}
async function persist(k,v){const d=await db();await new Promise((resolve,reject)=>{const t=d.transaction("indices","readwrite");t.objectStore("indices").put(v,k);t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error);});}
async function requestBytes(url){const c=new AbortController(),t=setTimeout(()=>c.abort(),20000);try{const r=await fetch(url,{cache:"no-store",signal:c.signal});if(!r.ok)throw Error("HTTP "+r.status);return new Uint8Array(await r.arrayBuffer());}finally{clearTimeout(t);}}
async function blobSha(bytes){const prefix=new TextEncoder().encode("blob "+bytes.length+"\0"),buffer=new Uint8Array(prefix.length+bytes.length);buffer.set(prefix);buffer.set(bytes,prefix.length);const digest=await crypto.subtle.digest("SHA-1",buffer);return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");}
const decode=bytes=>JSON.parse(new TextDecoder().decode(bytes));
async function requestFile(k,url){const bytes=await requestBytes(url),data=valid(k,decode(bytes));let sha=null;try{sha=await blobSha(bytes);}catch(e){}return {data,sha};}
function remoteURL(k){const url=new URL(files[k],raw);url.searchParams.set("refresh",String(Date.now()));return url;}
function canonical(v){if(Array.isArray(v))return "["+v.map(canonical).join(",")+"]";if(v&&typeof v==="object")return "{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+canonical(v[k])).join(",")+"}";return JSON.stringify(v);}
const masterKey="patolusia.ffxiv.indices.master.v1";let masterMemory=null;
function masterCached(){if(masterMemory)return masterMemory;try{const v=JSON.parse(localStorage.getItem(masterKey)||"null");if(v&&typeof v.version==="string"&&typeof v.fingerprint==="string"&&Number.isFinite(Date.parse(v.updatedAt)))masterMemory=v;}catch(e){}return masterMemory;}
async function masterInfo(entries){
 const matches=Object.keys(files).map(k=>entries.find(x=>x.type==="file"&&x.name===files[k]));
 if(!matches.every(e=>e&&/^[a-f0-9]{40}$/.test(e.sha)))return null;
 const fingerprint=matches.map(e=>e.sha).join(":"),version="r"+matches.map(e=>e.sha.slice(0,7)).join(".");
 const old=masterCached();if(old?.fingerprint===fingerprint)return old;
 try{const dates=await Promise.all(matches.map(async e=>{const url=new URL("https://api.github.com/repos/pathofthenyaa/patolusia/commits");url.searchParams.set("sha","main");url.searchParams.set("path","ffxiv-tools/data/"+e.name);url.searchParams.set("per_page","1");const rows=decode(await requestBytes(url));const date=rows?.[0]?.commit?.committer?.date;assert(Number.isFinite(Date.parse(date)));return Date.parse(date);}));
 const v={fingerprint,version,updatedAt:new Date(Math.max(...dates)).toISOString()};masterMemory=v;try{localStorage.setItem(masterKey,JSON.stringify(v));}catch(e){}return v;
 }catch(e){return {fingerprint,version,updatedAt:null};}
}
async function available(){const url=new URL("https://api.github.com/repos/pathofthenyaa/patolusia/contents/ffxiv-tools/data");url.searchParams.set("ref","main");const entries=decode(await requestBytes(url));assert(Array.isArray(entries));const result={master:await masterInfo(entries)};for(const k of Object.keys(files)){const remote=entries.find(x=>x.type==="file"&&x.name===files[k]);if(!remote||!/^[a-f0-9]{40}$/.test(remote.sha)){result[k]=null;continue;}try{const local=await load(k);if(local.sha){result[k]=local.sha!==remote.sha;continue;}const memo=legacyChecks.get(k);if(memo?.remote===remote.sha&&memo.local===local){result[k]=memo.changed;continue;}
 const next=await requestFile(k,remoteURL(k));if(next.sha!==remote.sha){result[k]=null;continue;}const changed=canonical(local.data)!==canonical(next.data);legacyChecks.set(k,{remote:remote.sha,local,changed});if(!changed){const upgraded={...local,sha:next.sha};try{await persist(k,upgraded);memory.set(k,upgraded);}catch(e){}}result[k]=changed;
 }catch(e){result[k]=null;}}return result;}
async function load(k){assert(Object.hasOwn(files,k));if(memory.has(k))return memory.get(k);if(pending.has(k))return pending.get(k);const p=(async()=>{const old=await stored(k);if(old){try{valid(k,old.data);memory.set(k,old);return old;}catch(e){}}const value={...await requestFile(k,new URL(files[k],bundled)),downloadedAt:null};memory.set(k,value);return value;})().finally(()=>pending.delete(k));pending.set(k,p);return p;}
async function update(k){const old=await load(k).catch(()=>null);const next=await requestFile(k,remoteURL(k)),data=next.data;if(k==="gear"&&old){assert(Date.parse(data.updatedAt)>=Date.parse(old.data.updatedAt)&&Object.keys(data.sets).length>=Object.keys(old.data.sets).length);}const value={...next,downloadedAt:new Date().toISOString()};await persist(k,value);memory.set(k,value);return value;}
function invalidate(k){memory.delete(k);}
window.FFXIVIndices={load,update,invalidate,valid,available,masterCached};
})();