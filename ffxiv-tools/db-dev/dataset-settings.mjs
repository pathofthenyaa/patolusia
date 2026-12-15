// Transitional database settings: legacy indexes remain independent.
import {attachDatasetService} from "./dataset-service.mjs";
import {prepareRuntimeCache} from "./runtime-cache.mjs";
import {markDatasetRequired} from "./catalogue-loader.mjs";
export function mountDatasetSettings({host=window,document=host.document,directory=new URL("../dataset/",import.meta.url).href,options,onStatus=()=>{}}={}){
 const owner=attachDatasetService(host,options),service=owner.service;
 const el=id=>{const n=document.getElementById(id);if(!n)throw Error("Missing database panel: "+id);return n;};
 const status=el("datasetStatus"),version=el("datasetVersion"),count=el("datasetItems"),check=el("datasetCheck"),install=el("datasetInstall"),rollback=el("datasetRollback"),cancel=el("datasetCancel"),progress=el("datasetProgress"),local=el("datasetLocalFiles");
 let busy=false,ready=false,active=null,controller=null,phase="";
 function paint(){
  version.textContent=active?.datasetVersion??"—";
  count.textContent=active?String(active.items??"—"):"—";
  check.disabled=busy;local.disabled=busy;install.disabled=busy||!ready;rollback.disabled=busy||!ready||!active;
  cancel.hidden=!busy||!controller||phase==="install";cancel.disabled=phase==="install";
 }
 function display(next){active=next;ready=true;if(next?.datasetVersion)markDatasetRequired();paint();onStatus(next);}
 function resetProgress(){progress.hidden=true;progress.removeAttribute("value");}
 async function refresh(){
  if(busy)return;busy=true;paint();status.textContent="Sprawdzam lokalną bazę…";
  try{await prepareRuntimeCache();display(await service.reader.status());status.textContent=active?"Baza gotowa do odczytu.":"Nie zainstalowano bazy.";}
  catch(e){ready=false;active=null;try{service.reset();}catch{}status.textContent="Silnik SQLite lub baza niedostępne. "+String(e.message||e);}
  finally{busy=false;paint();}
 }
 async function mutate(kind,files=null){
  if(busy||(!ready&&kind!=="local"))return;busy=true;phase="";controller=kind!=="rollback"?new AbortController():null;paint();
  try{
   if(kind!=="rollback"){
    if(!ready){status.textContent="Przygotowuję silnik SQLite…";await prepareRuntimeCache();controller.signal.throwIfAborted();display(await service.reader.status());}
    const options={signal:controller.signal,onProgress:p=>{
     phase=p.phase;
     const labels={manifest:"Sprawdzam pakiet…",download:"Pobieram bazę…",read:"Odczytuję plik bazy…",verify:"Weryfikuję bazę…",install:"Instaluję bazę…",current:"Baza aktualna.",complete:"Baza zainstalowana."};
     status.textContent=labels[phase]||"";
     progress.hidden=phase!=="download"&&phase!=="read";
     if(p.total>0){progress.max=p.total;progress.value=p.received;}else progress.removeAttribute("value");
     paint();
    }};
    const result=await (kind==="local"?service.installLocal(files,options):service.install(directory,options));
    status.textContent=result.status==="current"?"Baza jest aktualna.":"Pakiet zainstalowany. Katalogi modułów korzystają z lokalnej bazy po otwarciu. Bieżące ceny wymagają internetu; grafiki wymagają osobnych zasobów.";
   }else{await service.rollback();status.textContent="Przywrócono poprzednią bazę.";}
   display(await service.reader.status());
  }catch(e){
   const aborted=controller?.signal.aborted;
   status.textContent=(aborted?"Anulowano operację.":"Operacja nie powiodła się: "+String(e.message||e))+" Sprawdzam stan bazy.";
   try{display(await service.reader.status());status.textContent+=" "+(active?"Baza jest dostępna.":"Brak aktywnej bazy.");}
   catch{ready=false;active=null;try{service.reset();}catch{}status.textContent+=" Nie udało się potwierdzić stanu; sprawdź ponownie.";}
  }finally{controller=null;phase="";busy=false;local.value="";resetProgress();paint();}
 }
 check.onclick=()=>void refresh();
 install.onclick=()=>void mutate("install");
 local.onchange=()=>{const files=Array.from(local.files??[]);if(files.length)void mutate("local",files);};
 rollback.onclick=()=>void mutate("rollback");
 cancel.onclick=()=>{if(controller&&phase!=="install")controller.abort();};
 resetProgress();paint();
 return {service,refresh,detach:owner.detach};
}
