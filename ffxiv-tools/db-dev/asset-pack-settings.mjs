import {createAssetPackStore,inspectAssetSet} from "./asset-pack.mjs";
const names={icons:"Ikony",maps:"Tekstury map",housing:"Zdjęcia Housing",gear:"Zdjęcia Gear",collections:"Grafiki kolekcji"};
export function mountAssetPackSettings({document=globalThis.document,store=createAssetPackStore()}={}){
 const el=id=>document.getElementById(id);
 const input=el("assetPackFile"),message=el("assetPackStatus"),progress=el("assetPackProgress"),cancel=el("assetPackCancel");
 let busy=false,controller=null;
 const fmt=n=>(n/1048576).toFixed(1)+" MiB";
 async function refresh(){
  for(const kind of Object.keys(names)){
   const s=await store.status(kind);
   el("assetPack-"+kind).textContent=s?(s.complete?"Zainstalowano":"Niekompletny")+" · "+s.count+" plików · "+fmt(s.bytes):"Nie zainstalowano";
   el("assetRollback-"+kind).disabled=busy||!s?.previous;
   el("assetRemove-"+kind).disabled=busy||!s;
  }
 }
 async function run(task){
  if(busy)return;busy=true;input.disabled=true;cancel.hidden=!controller;progress.hidden=true;
  try{await refresh();await task();}catch(e){message.textContent=controller?.signal.aborted?"Anulowano.":String(e.message||e);}
  finally{busy=false;controller=null;input.disabled=false;cancel.hidden=true;progress.hidden=true;input.value="";try{await refresh();}catch(e){message.textContent=String(e.message||e);}}
 }
 input.onchange=()=>{
  const files=Array.from(input.files??[]);if(!files.length||busy)return;
  controller=new AbortController();
  void run(async()=>{
   message.textContent="Sprawdzam wszystkie części pakietu…";const m=await inspectAssetSet(files);
   message.textContent="Instaluję: "+names[m.kind];progress.hidden=false;progress.max=m.total;progress.value=0;
   await store.installParts(files,{signal:controller.signal,onProgress:p=>{progress.value=p.bytesDone;message.textContent=names[m.kind]+" · część "+p.part+" / "+p.parts+" · "+p.done+" / "+p.total+" · "+fmt(p.bytesDone)+" / "+fmt(p.bytesTotal);}});
   message.textContent="Pakiet zainstalowany. Otwórz ponownie moduł, aby odświeżyć grafiki.";
  });
 };
 cancel.onclick=()=>controller?.abort();
 for(const kind of Object.keys(names)){
  el("assetRollback-"+kind).onclick=()=>void run(async()=>{await store.rollback(kind);message.textContent="Przywrócono: "+names[kind];});
  el("assetRemove-"+kind).onclick=()=>{if(globalThis.confirm("Usunąć pakiet "+names[kind]+" wraz z jego poprzednią wersją?"))void run(async()=>{await store.remove(kind);message.textContent="Usunięto: "+names[kind];});};
 }
 void refresh().catch(e=>{message.textContent=String(e.message||e);});
 return {refresh};
}
