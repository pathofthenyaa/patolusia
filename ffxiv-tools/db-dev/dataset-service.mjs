// One dataset client per shell, shared by same-origin module frames.
// No automatic activation, network fallback, or modification of user preferences.
import {createDatasetClient} from "./client.mjs";
import {createPackageInstaller,installLocalPackage} from "./package-installer.mjs";
export function createDatasetService({clientFactory=()=>createDatasetClient({timeoutMs:180000}),installerFactory=createPackageInstaller}={}){
 let client=null,busy=false,closed=false;
 const listeners=new Set();
 const get=()=>{if(closed)throw Error("Dataset service closed");return client??(client=clientFactory());};
 function notify(status){for(const fn of [...listeners]){try{fn(status);}catch{}}}
 const reader=Object.freeze({
  async status(){return get().status();},
  async query(name,params={},expectedVersion=null){
   if(typeof expectedVersion!=="string"||!expectedVersion)throw Error("Dataset version required");
   return get().query(name,params,expectedVersion);
  }
 });
 async function mutate(fn){
  if(closed)throw Error("Dataset service closed");
  if(busy)throw Error("Dataset operation already running");
  busy=true;
  try{
   const c=get(),before=await c.status();
   const result=await fn(c);
   const after=await c.status();
   if(before?.datasetVersion!==after?.datasetVersion)notify(after);
   return result;
  }finally{busy=false;}
 }
 return Object.freeze({reader,
  install:(directory,options)=>mutate(c=>installerFactory({client:c,directory}).install(options)),
  installLocal:(files,options)=>mutate(c=>installLocalPackage({...options,client:c,files})),
  rollback:()=>mutate(c=>c.rollback()),
  subscribe(fn){if(closed||typeof fn!=="function")throw Error("Invalid dataset subscriber");listeners.add(fn);return ()=>listeners.delete(fn);},
  reset(){if(closed||busy)throw Error("Cannot reset dataset service");client?.close();client=null;},
  close(){if(busy)throw Error("Dataset operation already running");if(!closed){closed=true;client?.close();client=null;listeners.clear();}}
 });
}
export function attachDatasetService(host,options){
 if(host.FFXIVDataset)throw Error("Dataset service already attached");
 const service=createDatasetService(options);
 // Only a read facade is shared with embedded modules.
 const access=Object.freeze({reader:service.reader,subscribe:service.subscribe});
 Object.defineProperty(host,"FFXIVDataset",{value:access,configurable:true});
 return {service,detach(){service.close();delete host.FFXIVDataset;}};
}
export function resolveDatasetAccess(host=globalThis.window){
 if(!host)throw Error("Dataset window unavailable");
 const parent=host.parent;
 if(parent&&parent!==host){
  try{const shared=parent.FFXIVDataset;if(shared?.reader&&typeof shared.subscribe==="function")return {reader:shared.reader,subscribe:shared.subscribe,close:()=>{}};}catch{}
  throw Error("Embedded dataset service unavailable");
 }
 const local=createDatasetService();
 return {reader:local.reader,subscribe:local.subscribe,close:local.close};
}
