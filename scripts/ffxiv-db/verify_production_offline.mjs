// Production shell, actual service worker, private local metadata only.
// No database or image pack is served over HTTP.
import {createServer} from "node:http";
import {createRequire} from "node:module";
import {readFileSync,writeFileSync,statSync,realpathSync} from "node:fs";
import {resolve,join,extname,sep} from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
const [pkg,deps,reportPath]=process.argv.slice(2).map(p=>resolve(p));
const {chromium}=createRequire(join(deps,"package.json"))("playwright");
const root=realpathSync(fileURLToPath(new URL("../../",import.meta.url)));
const manifest=JSON.parse(readFileSync(join(pkg,"manifest.json"),"utf8"));
const scope="/patolusia/";
const dirs=new Set(["ffxiv-tools","games","js","css","data","assets","icons"]);
const files=new Set(["index.html","manifest.webmanifest","service-worker.js"]);
const mime={".css":"text/css",".html":"text/html",".mjs":"text/javascript",".js":"text/javascript",".wasm":"application/wasm",".json":"application/json",".webmanifest":"application/manifest+json",".png":"image/png",".webp":"image/webp",".jpg":"image/jpeg",".svg":"image/svg+xml"};
const misses=new Set();
const server=createServer((req,res)=>{
 let path="";
 try{
  const pathname=decodeURIComponent(new URL(req.url,"http://127.0.0.1").pathname);
  if(!pathname.startsWith(scope))throw Error("scope");
  path=pathname.slice(scope.length)||"index.html";
  if(path.endsWith("/"))path+="index.html";
  const first=path.split("/")[0];
  if(!dirs.has(first)&&!files.has(path))throw Error("not served");
  if(path.includes("/dataset/")||/\.(?:sqlite3?|ffpack)$/.test(path))throw Error("private payload");
  const target=realpathSync(resolve(root,path));
  if(!target.startsWith(root+sep)||!statSync(target).isFile())throw Error("missing");
  res.writeHead(200,{"Content-Type":mime[extname(target)]||"application/octet-stream","Cache-Control":"no-store"}).end(readFileSync(target));
 }catch{misses.add(path);res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const origin="http://127.0.0.1:"+server.address().port,home=origin+scope+"ffxiv-tools/index.html";
const report={status:"FAIL",productionOffline:false,checks:[],datasetVersion:manifest.datasetVersion,graphicsInstalled:false};
let browser;
try{
 browser=await chromium.launch({headless:true});
 const context=await browser.newContext();
 await context.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 let page=await context.newPage();
 page.setDefaultTimeout(90000);
 await page.goto(home+"#settings",{waitUntil:"load"});
 await page.waitForFunction(()=>!!navigator.serviceWorker.controller,undefined,{timeout:120000});
 await page.waitForFunction(()=>!document.querySelector("#datasetInstall")?.disabled&&document.querySelector("#datasetStatus")?.textContent.includes("Nie zainstalowano"),undefined,{timeout:120000});
 const worker=await page.evaluate(()=>navigator.serviceWorker.controller.scriptURL);
 assert.ok(worker.endsWith("/patolusia/service-worker.js"));
 await context.setOffline(true);
 await page.locator("#datasetLocalFiles").setInputFiles([join(pkg,"manifest.json"),join(pkg,"game.sqlite3")]);
 await page.waitForFunction(v=>document.querySelector("#datasetVersion")?.textContent===v&&!document.querySelector("#datasetLocalFiles").disabled&&document.querySelector("#legacyIndices").hidden,manifest.datasetVersion,{timeout:180000});
 assert.equal(await page.evaluate(()=>localStorage.getItem("patolusia.ffxivTools.sqliteActive.v1")),"1");
 report.checks.push({name:"production_shell_local_file_install_offline",status:"PASS"});
 // Prove the installed catalogue does not rely on a cached legacy index.
 const removed=await page.evaluate(async()=>{
  let count=0;
  const legacy=/\/(?:ffxiv-tools\/data\/(?:gear-index|fates|treasure-index|treasure-catalogue|treasure-dungeons|duty-catalogue)\.json|data\/ffxiv-(?:hunts|gathering|vistas)\.json)$/;
  for(const name of await caches.keys())if(name.startsWith("mini-gry-")){
   const c=await caches.open(name);
   for(const request of await c.keys())if(legacy.test(new URL(request.url).pathname)){await c.delete(request);count++;}
  }
  return count;
 });
 assert.ok(removed>0,"Expected legacy fixtures in production precache");
 report.checks.push({name:"legacy_catalogue_cache_removed_in_isolated_test",status:"PASS",removed});
 await page.close();
 // Fresh pages, still offline, with real shell and exact release URLs.
 const staticModules=["fate","hunts","vistas","gathering","duty","gear","collections","treasure"];
 const searchModules={housing:["chair","#results .housing-item"],market:["Iron Ore","#matches .pick-name"],craft:["Iron","#matches .pick"],finder:["Iron","#results .if-result"]};
 for(const name of [...staticModules,...Object.keys(searchModules),"dresser"]){
  page=await context.newPage();page.setDefaultTimeout(90000);
  await page.goto(home+"#"+name,{waitUntil:"load"});
  const frame=page.frameLocator("#workspace iframe");
  await frame.locator("body").waitFor();
  if(staticModules.includes(name)){
   await frame.locator("#catalogueSource").filter({hasText:"lokalna baza SQLite"}).waitFor();
  }else if(name==="dresser"){
   await frame.locator('[data-slot="body"]').click();
   await frame.locator("#gearSearchResults .gear-choice").first().waitFor();
  }else{
   if(name==="market"||name==="craft")await page.evaluate(async()=>{const f=document.querySelector("#workspace iframe");await f.contentWindow.ffxivModule.ready;});
   const [q,result]=searchModules[name];
   // The shell search button opens a collapsed search panel if needed.
   const input=frame.locator("#query");
   if(!await input.isVisible()){const toggle=page.locator("#moduleSearchBtn");if(await toggle.isVisible())await toggle.click();}
   await input.fill(q);
   if(name==="finder")await input.press("Enter");else await frame.locator("#searchBtn").click();
   await frame.locator("#catalogueSource").filter({hasText:"lokalna baza SQLite"}).waitFor();
   await frame.locator(result).first().waitFor();
  }
  report.checks.push({name:"cold_offline_"+name,status:"PASS"});
  console.log("PASS",name);
  await page.close();
 }
 report.productionOffline=true;report.status="PASS";
}catch(e){report.error=String(e?.stack||e);process.exitCode=1;}
finally{if(browser)await browser.close();await new Promise(r=>server.close(r));report.serverMissing=[...misses].slice(0,100);writeFileSync(reportPath,JSON.stringify(report,null,2)+"\n");console.log(JSON.stringify(report,null,2));}
