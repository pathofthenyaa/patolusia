import {createAssetPackStore,inspectAssetSet} from "./asset-pack.mjs";
export async function readAssetDiagnostics({worker=globalThis.navigator?.serviceWorker?.controller,timeoutMs=5000}={}){
 if(!worker)throw Error("Brak aktywnego service workera. Zaktualizuj aplikację i otwórz ją ponownie.");
 const channel=new MessageChannel();
 return new Promise((resolve,reject)=>{
  const finish=(error,value)=>{clearTimeout(timer);channel.port1.close();if(error)reject(error);else resolve(value);};
  const timer=setTimeout(()=>finish(Error("Diagnostyka niedostępna. Sprawdź aktualizację aplikacji.")),timeoutMs);
  channel.port1.onmessage=e=>{const d=e.data;if(d?.schema!==1||!d.counts||!Number.isFinite(d.started))finish(Error("Nieprawidłowy raport grafik"));else finish(null,d);};
  try{worker.postMessage({type:"FFXIV_ASSET_READS_V1"},[channel.port2]);}catch(e){finish(e);}
 });
}
const names={icons:"Ikony",maps:"Tekstury map",housing:"Zdjęcia Housing",gear:"Zdjęcia Gear",collections:"Grafiki kolekcji"};
export function mountAssetPackSettings({document=globalThis.document,store=createAssetPackStore()}={}){
 const el=id=>document.getElementById(id);
 const input=el("assetPackFile"),message=el("assetPackStatus"),progress=el("assetPackProgress"),cancel=el("assetPackCancel");
 let busy=false,controller=null;
 const diag=el("assetDiagnostics"),diagText=el("assetDiagnosticsText");
 if(diag&&diagText)diag.onclick=async()=>{diag.disabled=true;try{const d=await readAssetDiagnostics();diagText.textContent="Od uruchomienia service workera: "+new Date(d.started).toLocaleTimeString("pl-PL")+"\n"+Object.entries(names).map(([k,name])=>{const c=d.counts[k];return name+": z pakietu "+c.local+" · spoza pakietu "+c.fallback+" · błędy "+c.failed;}).join("\n");}catch(e){diagText.textContent=String(e.message||e);}finally{diag.disabled=false;}};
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
   let lastPaint=0;
   await store.installParts(files,{signal:controller.signal,onProgress:p=>{const now=performance.now();if(p.done!==p.total&&lastPaint&&now-lastPaint<200)return;lastPaint=now;progress.value=p.bytesDone;message.textContent=names[m.kind]+" · część "+p.part+" / "+p.parts+" · "+p.done+" / "+p.total+" · "+fmt(p.bytesDone)+" / "+fmt(p.bytesTotal);}});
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
