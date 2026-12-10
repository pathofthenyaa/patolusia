(()=>{"use strict";
const files={gear:"gear-index.json",fate:"fates.json"},memory=new Map(),pending=new Map();
const raw="https://raw.githubusercontent.com/pathofthenyaa/patolusia/main/ffxiv-tools/data/";
const bundled=new URL("../ffxiv-tools/data/",document.currentScript.src);
const assert=(ok)=>{if(!ok)throw Error("Nieprawidłowy indeks");};
function imageUrl(s){if(typeof s!=="string")return false;try{const u=new URL(s);return u.protocol==="https:"&&u.hostname==="www.ffxivcollection.com"&&u.pathname.startsWith("/wp-content/uploads/images/");}catch(e){return false;}}
function valid(key,d){
 if(key==="fate"){assert(Array.isArray(d?.rows)&&d.rows.length>0&&d.rows.every(r=>Number.isSafeInteger(r.id)&&r.id>0&&typeof r.name==="string"&&r.name.trim()&&Number.isInteger(r.level)&&r.level>0&&(r.zone===null||typeof r.zone==="string")));return d;}
 assert(key==="gear"&&d?.schema===1&&Number.isFinite(Date.parse(d.updatedAt))&&d.sets&&d.items&&Object.keys(d.sets).length>0);
 const reverse={};for(const [url,s] of Object.entries(d.sets)){assert(url===s.source&&url.startsWith("https://www.ffxivcollection.com/en/")&&typeof s.name==="string"&&s.name&&Array.isArray(s.shots)&&s.shots.length&&s.shots.every(x=>imageUrl(x.url)&&typeof x.label==="string")&&Array.isArray(s.members)&&s.members.length);for(const m of s.members){assert(Number.isSafeInteger(m.id)&&m.id>0&&/^[a-f0-9]{11}$/.test(m.lodestone)&&(!m.icon||imageUrl(m.icon)));(reverse[m.id]??=[]).push(url);}}
 assert(Object.keys(reverse).length===Object.keys(d.items).length&&Object.entries(reverse).every(([id,v])=>Array.isArray(d.items[id])&&JSON.stringify(v.sort())===JSON.stringify([...d.items[id]].sort())));return d;
}
let dbPromise;function db(){if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{const r=indexedDB.open("patolusia.ffxiv.indices",1);r.onupgradeneeded=()=>r.result.createObjectStore("indices");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error("Magazyn zablokowany"));});return dbPromise;}
async function stored(k){try{const d=await db();return await new Promise((resolve,reject)=>{const r=d.transaction("indices").objectStore("indices").get(k);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}catch(e){return null;}}
async function persist(k,v){const d=await db();await new Promise((resolve,reject)=>{const t=d.transaction("indices","readwrite");t.objectStore("indices").put(v,k);t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error);});}
async function request(url){const c=new AbortController(),t=setTimeout(()=>c.abort(),20000);try{const r=await fetch(url,{cache:"no-store",signal:c.signal});if(!r.ok)throw Error("HTTP "+r.status);return await r.json();}finally{clearTimeout(t);}}
async function load(k){assert(Object.hasOwn(files,k));if(memory.has(k))return memory.get(k);if(pending.has(k))return pending.get(k);const p=(async()=>{const old=await stored(k);if(old){try{valid(k,old.data);memory.set(k,old);return old;}catch(e){}}const data=valid(k,await request(new URL(files[k],bundled)));const value={data,downloadedAt:null};memory.set(k,value);return value;})().finally(()=>pending.delete(k));pending.set(k,p);return p;}
async function update(k){const old=await load(k).catch(()=>null);const url=new URL(files[k],raw);url.searchParams.set("refresh",String(Date.now()));const data=valid(k,await request(url));if(k==="gear"&&old){assert(Date.parse(data.updatedAt)>=Date.parse(old.data.updatedAt)&&Object.keys(data.sets).length>=Object.keys(old.data.sets).length);}const value={data,downloadedAt:new Date().toISOString()};await persist(k,value);memory.set(k,value);return value;}
function invalidate(k){memory.delete(k);}
window.FFXIVIndices={load,update,invalidate,valid};
})();