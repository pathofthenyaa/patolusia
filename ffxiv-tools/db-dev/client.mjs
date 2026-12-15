// Explicit development client, no automatic network fallback.
export function createDatasetClient({allowDiagnosticCdn=false,timeoutMs=120000,workerFactory=()=>new Worker(new URL("./worker.mjs",import.meta.url),{type:"module"})}={}){
 const worker=workerFactory();
 const pending=new Map();
 let sequence=0,closed=false;
 function close(reason="Dataset worker closed"){
  if(closed)return;
  closed=true;
  worker.terminate();
  for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error(reason));}
  pending.clear();
 }
 worker.onmessage=({data})=>{
  const p=pending.get(data?.id);
  if(!p)return;
  pending.delete(data.id);clearTimeout(p.timer);
  if(data.ok)p.resolve(data.result);else p.reject(Error(data.error||"Worker failed"));
 };
 worker.onerror=()=>close("Dataset worker failed");
 worker.onmessageerror=()=>close("Invalid worker response");
 function request(type,args={},transfer=[]){
  if(closed)return Promise.reject(Error("Dataset worker closed"));
  const id=++sequence;
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>close("Dataset worker timed out; reopen and check active version"),timeoutMs);
   pending.set(id,{resolve,reject,timer});
   try{worker.postMessage({id,type,allowDiagnosticCdn,...args},transfer);}
   catch(error){pending.delete(id);clearTimeout(timer);reject(error);}
  });
 }
 return {
  status:()=>request("status"),
  install:(manifest,bytes)=>{
   if(!(bytes instanceof Uint8Array))return Promise.reject(Error("Expected database bytes"));
   const copy=bytes.slice();
   return request("install",{manifest,bytes:copy.buffer},[copy.buffer]);
  },
  rollback:()=>request("rollback"),
  query:(name,params={},expectedVersion=null)=>request("query",{name,params,expectedVersion}),
  close
 };
}
