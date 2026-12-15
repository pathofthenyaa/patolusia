// Stage pinned npm packages from separately installed directories; never copy game assets.
import {readFileSync,writeFileSync,mkdirSync,readdirSync,lstatSync,existsSync,renameSync,mkdtempSync,rmSync} from "node:fs";
import {join,resolve,dirname,basename} from "node:path";
import {createHash} from "node:crypto";
import {DRESSER_RUNTIME_VERSION,DRESSER_FILES,validateDresserManifest} from "../../ffxiv-tools/db-dev/dresser-runtime-contract.mjs";
export function stageDresserRuntime(three,viewer,output){
 const sources={"three":resolve(three),"model-viewer":resolve(viewer)};
 output=resolve(output);
 for(const [key,name,version] of [["three","three","0.179.1"],["model-viewer","@google/model-viewer","4.1.0"]]){
  const p=JSON.parse(readFileSync(join(sources[key],"package.json"),"utf8"));
  if(p.name!==name||p.version!==version)throw Error("Unexpected "+key+" package");
 }
 if(existsSync(output))throw Error("Dresser runtime output exists");
 const files=new Set(DRESSER_FILES);
 for(const [key,root] of Object.entries(sources))for(const name of readdirSync(root))if(/^(?:NOTICE|LICENSE|COPYING)(?:[._-][A-Za-z0-9_.-]+)?$/i.test(name))files.add(key+"/"+name);
 mkdirSync(dirname(output),{recursive:true});const tmp=mkdtempSync(join(dirname(output),".dresser-runtime-"));
 try{
  const entries=[...files].sort().map(path=>{
   const slash=path.indexOf("/"),from=join(sources[path.slice(0,slash)],path.slice(slash+1));
   if(!lstatSync(from).isFile())throw Error("Invalid runtime file "+path);
   const bytes=readFileSync(from),to=join(tmp,path);
   mkdirSync(dirname(to),{recursive:true});writeFileSync(to,bytes);
   return {path,size:bytes.length,sha256:createHash("sha256").update(bytes).digest("hex")};
  });
  const doc=validateDresserManifest({schema:1,package:"ffxiv-dresser-runtime",version:DRESSER_RUNTIME_VERSION,files:entries});
  writeFileSync(join(tmp,"runtime-manifest.json"),JSON.stringify(doc,null,2)+"\n");
  if(existsSync(output))throw Error("Dresser runtime output exists");
  renameSync(tmp,output);return doc;
 }finally{rmSync(tmp,{recursive:true,force:true});}
}
if(process.argv[1]&&basename(process.argv[1])==="stage_dresser_runtime.mjs"){
 const [three,viewer,out]=process.argv.slice(2);if(!three||!viewer||!out)throw Error("Usage: stage_dresser_runtime.mjs THREE_DIRECTORY VIEWER_DIRECTORY OUTPUT_DIRECTORY");
 console.log(JSON.stringify(stageDresserRuntime(three,viewer,out),null,2));
}
