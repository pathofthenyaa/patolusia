// Stage only the pinned SQLite runtime, not the database or game assets.
import {readFileSync,writeFileSync,mkdirSync,cpSync,readdirSync,lstatSync,existsSync,renameSync,mkdtempSync,rmSync} from "node:fs";
import {join,resolve,dirname,basename} from "node:path";
import {createHash} from "node:crypto";
import {RUNTIME_VERSION} from "../../ffxiv-tools/db-dev/dataset-manager.mjs";

export function stageRuntime(source,output){
 source=resolve(source);output=resolve(output);
 const pkg=JSON.parse(readFileSync(join(source,"package.json"),"utf8"));
 if(pkg.name!=="@sqlite.org/sqlite-wasm"||pkg.version!==RUNTIME_VERSION)throw Error("Unexpected SQLite package version");
 if(existsSync(output))throw Error("Runtime output already exists");
 const walk=(dir,prefix="")=>readdirSync(dir).sort().flatMap(name=>{
  const p=join(dir,name),rel=prefix+name,s=lstatSync(p);
  if(s.isSymbolicLink()||(!s.isDirectory()&&!s.isFile()))throw Error("Invalid runtime file");
  return s.isDirectory()?walk(p,rel+"/"):[rel];
 });
 const dist=walk(join(source,"dist"),"dist/");
 if(!dist.includes("dist/index.mjs")||!dist.some(p=>p.endsWith(".wasm")))throw Error("Incomplete SQLite runtime");
 const notices=readdirSync(source).filter(n=>/^(license|licence|copying|notice)([._-].*)?$/i.test(n)).sort();
 if(!notices.length)throw Error("SQLite license notice missing");
 const files=[...dist,"package.json",...notices].sort();
 mkdirSync(dirname(output),{recursive:true});
 const tmp=mkdtempSync(join(dirname(output),".runtime-"));
 try{
  const entries=files.map(path=>{
   const from=join(source,path);
   if(!lstatSync(from).isFile())throw Error("Invalid runtime asset");
   const bytes=readFileSync(from),to=join(tmp,path);
   mkdirSync(dirname(to),{recursive:true});writeFileSync(to,bytes);
   return {path,size:bytes.length,sha256:createHash("sha256").update(bytes).digest("hex")};
  });
  const manifest={schema:1,package:pkg.name,version:pkg.version,files:entries};
  writeFileSync(join(tmp,"runtime-manifest.json"),JSON.stringify(manifest,null,2)+"\n");
  if(existsSync(output))throw Error("Runtime output already exists");
  renameSync(tmp,output);
  return manifest;
 }finally{rmSync(tmp,{recursive:true,force:true});}
}
if(process.argv[1]&&basename(process.argv[1])==="stage_runtime.mjs"){
 const [source,output]=process.argv.slice(2);
 if(!source||!output)throw Error("Usage: stage_runtime.mjs PACKAGE_DIRECTORY OUTPUT_DIRECTORY");
 console.log(JSON.stringify(stageRuntime(source,output),null,2));
}
