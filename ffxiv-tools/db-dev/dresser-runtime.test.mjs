import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,dirname} from "node:path";
import {DRESSER_FILES,DRESSER_RUNTIME_VERSION,validateDresserManifest} from "./dresser-runtime-contract.mjs";
import {stageDresserRuntime} from "../../scripts/ffxiv-db/stage_dresser_runtime.mjs";
const fixture=()=>({schema:1,package:"ffxiv-dresser-runtime",version:DRESSER_RUNTIME_VERSION,files:DRESSER_FILES.map(path=>({path,size:1,sha256:"a".repeat(64)}))});
test("Dresser manifest restricts files, versions and complete pinned dependency set",()=>{
 assert.equal(validateDresserManifest(fixture()).files.length,DRESSER_FILES.length);
 assert.throws(()=>validateDresserManifest({...fixture(),version:"latest"}),/Invalid/);
 const m=fixture();m.files[0].path="three/../../other.js";assert.throws(()=>validateDresserManifest(m),/Invalid/);
 const n=fixture();n.files.pop();assert.throws(()=>validateDresserManifest(n),/Invalid/);
});
test("Dresser stager preserves exact dependencies, refuses overwrite and unexpected versions",()=>{
 const root=mkdtempSync(join(tmpdir(),"ffxiv-dresser-"));
 try{
  const three=join(root,"three"),viewer=join(root,"model-viewer");
  for(const path of DRESSER_FILES){const to=join(root,path);mkdirSync(dirname(to),{recursive:true});writeFileSync(to,"fixture");}
  writeFileSync(join(three,"package.json"),JSON.stringify({name:"three",version:"0.179.1"}));
  writeFileSync(join(viewer,"package.json"),JSON.stringify({name:"@google/model-viewer",version:"4.1.0"}));
  writeFileSync(join(three,"NOTICE"),"test notice");
  const out=join(root,"output"),m=stageDresserRuntime(three,viewer,out);
  assert.equal(m.files.length,DRESSER_FILES.length+1);
  assert.deepEqual(JSON.parse(readFileSync(join(out,"runtime-manifest.json"),"utf8")),m);
  assert.throws(()=>stageDresserRuntime(three,viewer,out),/exists/);
  writeFileSync(join(three,"package.json"),JSON.stringify({name:"three",version:"0.180.0"}));
  assert.throws(()=>stageDresserRuntime(three,viewer,join(root,"bad")),/Unexpected/);
 }finally{rmSync(root,{recursive:true,force:true});}
});
