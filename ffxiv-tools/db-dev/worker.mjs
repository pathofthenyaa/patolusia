// Development-only worker; production modules do not use this automatically.
import {createDatasetManager} from "./dataset-manager.mjs";
const localRuntime=new URL("./vendor/sqlite-wasm/dist/index.mjs",import.meta.url).href;
const diagnosticRuntime="https://cdn.jsdelivr.net/npm/@sqlite.org/sqlite-wasm@3.54.1-build1/dist/index.mjs";
let managerPromise=null;
let selectedRuntime=null;
async function manager(allowDiagnosticCdn=false){
 const runtime=allowDiagnosticCdn===true?diagnosticRuntime:localRuntime;
 if(managerPromise&&runtime!==selectedRuntime)throw Error("Runtime already selected; restart worker");
 if(!managerPromise){
  selectedRuntime=runtime;
  managerPromise=(async()=>{
   const {default:init}=await import(runtime);
   const sqlite=await init();
   if(sqlite.version.libVersion!=="3.54.1")throw Error("Unexpected SQLite version");
   return createDatasetManager({sqlite});
  })().catch(error=>{managerPromise=null;selectedRuntime=null;throw error;});
 }
 return managerPromise;
}
let queue=Promise.resolve();
self.onmessage=event=>{
 const request=event.data;
 const execute=async()=>{
  if(!request||!Number.isSafeInteger(request.id)||request.id<1)return;
  try{
   const m=await manager(request.allowDiagnosticCdn);
   let result;
   switch(request.type){
    case "status":result=await m.status();break;
    case "install":result=await m.install(request.manifest,new Uint8Array(request.bytes));break;
    case "rollback":result=await m.rollback();break;
    case "query":result=await m.query(request.name,request.params,request.expectedVersion);break;
    default:throw Error("Unknown worker operation");
   }
   self.postMessage({id:request.id,ok:true,result});
  }catch(error){self.postMessage({id:request.id,ok:false,error:String(error?.message||error)});}
 };
 queue=queue.then(execute,execute);
};
