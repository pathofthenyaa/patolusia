import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,rmSync,existsSync,symlinkSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {stageRuntime} from "../../scripts/ffxiv-db/stage_runtime.mjs";
import {RUNTIME_VERSION} from "./dataset-manager.mjs";

function fixture(fn){
 const dir=mkdtempSync(join(tmpdir(),"ffxiv-runtime-test-"));
 try{
  const source=join(dir,"source"),out=join(dir,"output");
  mkdirSync(join(source,"dist"),{recursive:true});
  writeFileSync(join(source,"package.json"),JSON.stringify({name:"@sqlite.org/sqlite-wasm",version:RUNTIME_VERSION}));
  writeFileSync(join(source,"LICENSE"),"test notice");
  writeFileSync(join(source,"dist/index.mjs"),"export default 1;");
  writeFileSync(join(source,"dist/sqlite3.wasm"),Buffer.from([0,97,115,109]));
  writeFileSync(join(source,"game.sqlite3"),"must not copy");
  return fn(source,out);
 }finally{rmSync(dir,{recursive:true,force:true});}
}
test("runtime staging is versioned, complete, hashed and excludes unrelated files",()=>fixture((source,out)=>{
 const m=stageRuntime(source,out);
 assert.equal(m.version,RUNTIME_VERSION);
 assert.deepEqual(m.files.map(x=>x.path),["LICENSE","dist/index.mjs","dist/sqlite3.wasm","package.json"]);
 for(const f of m.files){const bytes=readFileSync(join(out,f.path));assert.equal(bytes.length,f.size);assert.equal(createHash("sha256").update(bytes).digest("hex"),f.sha256);}
 assert.deepEqual(JSON.parse(readFileSync(join(out,"runtime-manifest.json"),"utf8")),m);
 assert.equal(existsSync(join(out,"game.sqlite3")),false);
 assert.throws(()=>stageRuntime(source,out),/already exists/);
}));
test("runtime staging rejects version mismatch, missing components and symlinks",()=>fixture((source,out)=>{
 const pkg=join(source,"package.json");
 writeFileSync(pkg,JSON.stringify({name:"@sqlite.org/sqlite-wasm",version:"0.0.0"}));
 assert.throws(()=>stageRuntime(source,out),/version/);
 writeFileSync(pkg,JSON.stringify({name:"@sqlite.org/sqlite-wasm",version:RUNTIME_VERSION}));
 symlinkSync(join(source,"LICENSE"),join(source,"dist/link"));
 assert.throws(()=>stageRuntime(source,out),/Invalid runtime file/);
 rmSync(join(source,"dist/link"));rmSync(join(source,"dist/sqlite3.wasm"));
 assert.throws(()=>stageRuntime(source,out),/Incomplete/);
 assert.equal(existsSync(out),false);
}));
