"use strict";
(function(root){
const SLOTS=[["body","Korpus"],["hands","Dłonie"],["legs","Nogi"],["feet","Stopy"]];
function indexFiles(files,shapeMode=false){
 const index=new Map(),ignored=[];
 for(const file of files){
  const n=file.name.toLowerCase();
  if(!/^keeper-(base|(?:body|hands|legs|feet)-\d{4})\.glb$/.test(n)&&!(shapeMode&&/^before-keeper-(?:body|hands|legs|feet)-\d{4}\.glb$/.test(n))&&!(shapeMode&&/^(?:0101|0201)-(?:body|hands|legs|feet)-\d{4}-shp_[a-z]+\.glb$/.test(n))){ignored.push(file.name);continue;}
  if(index.has(n))throw Error("Powtórzony plik: "+n);
  index.set(n,file);
 }
 for(const n of ["keeper-base.glb",...SLOTS.map(([s])=>"keeper-"+s+"-0000.glb")])if(!index.has(n))throw Error("Brak "+n);
 return {index,ignored};
}
function options(index,slot){return [...index.keys()].filter(n=>n.startsWith("keeper-"+slot+"-")).sort().map(n=>({name:n,id:n.slice(-8,-4)}));}
function disposeObject(obj){
 if(!obj)return;const geometries=new Set(),materials=new Set(),textures=new Set(),bitmaps=new Set();
 obj.traverse(o=>{if(o.geometry)geometries.add(o.geometry);for(const m of (Array.isArray(o.material)?o.material:[o.material]))if(m){materials.add(m);for(const t of Object.values(m))if(t?.isTexture)textures.add(t);}});
 for(const t of textures){const im=t.source?.data;if(im&&typeof im.close==="function")bitmaps.add(im);t.dispose();}
 for(const im of bitmaps)im.close();for(const m of materials)m.dispose();for(const g of geometries)g.dispose();obj.removeFromParent();
}
function validateRanges(entry,meshes){
 if(!entry||!Array.isArray(entry.meshes)||entry.meshes.length!==meshes.length)throw Error("Niezgodna liczba siatek");
 const matched=new Set(),out=[];
 for(const m of entry.meshes){
  const found=meshes.filter(o=>o.name===m.mesh);if(found.length!==1||matched.has(found[0]))throw Error("Niejednoznaczna siatka: "+m.mesh);
  const o=found[0],g=o.geometry,idx=g.index;if(!idx||idx.count!==m.indexCount||g.groups.length||Array.isArray(o.material)||g.drawRange.start!==0||g.drawRange.count<idx.count)throw Error("Niezgodny bufor: "+m.mesh);
  let cursor=0;if(!Array.isArray(m.ranges))throw Error("Brak zakresów");
  for(const q of m.ranges){if(q.start!==cursor||!Number.isSafeInteger(q.count)||q.count<=0||q.count%3||!Array.isArray(q.attributes)||q.attributes.some(a=>typeof a!=="string"||!/^atr_[a-z0-9_]+$/.test(a)))throw Error("Nieprawidłowy zakres");cursor+=q.count;}
  if(cursor!==idx.count)throw Error("Niepełny zakres");matched.add(o);out.push({o,idx,ranges:m.ranges});
 }return out;
}
function filterIndices(original,ranges,hidden){const out=new original.constructor(original.length);let n=0;for(const q of ranges){if(q.attributes.some(a=>hidden.has(a)))continue;out.set(original.subarray(q.start,q.start+q.count),n);n+=q.count;}return out.slice(0,n);}
// Laboratory EQP snapshot: only the visually confirmed rule is enabled.
// 0101-feet-0633: EnableFootFlags + FootHideCalf + FootHideAnkle.
// FootHideAnkle is intentionally not interpreted yet.
const LAB_EQP=Object.freeze({"0101-feet-0633":Object.freeze(["EnableFootFlags","FootHideCalf","FootHideAnkle"])});
function eqpHidden(source,slot,enabled){const flags=LAB_EQP[source]||[];return new Set(enabled&&slot==="legs"&&flags.includes("EnableFootFlags")&&flags.includes("FootHideCalf")?["atr_sne"]:[]);}
const LAB_HAND_EQP=Object.freeze({"0201-hands-0000":Object.freeze(["EnableHandFlags","HandHideElbow"]),"0201-hands-0633":Object.freeze(["EnableHandFlags","HandHideElbow"])});
function gloveShape(source){const flags=LAB_HAND_EQP[source]||[];return flags.includes("EnableHandFlags")&&flags.includes("HandHideElbow")&&!flags.includes("HandHideForearm")?"shp_hij":null;}
function equipmentPlan({feet,hands,enabled,shapeOverride=false}){return {hidden:eqpHidden(feet,"legs",enabled),shape:enabled&&!shapeOverride?gloveShape(hands):null};}
function mount({panel,checkGLB,shapeMode=false}){
 const $=id=>panel.querySelector("#"+id),status=$("slotStatus"),host=$("slotViewport"),input=$("slotFiles"),selectors=$("slotSelectors");
 let run=0,world=null,index=new Map(),busy=false,libs=null,attributeMap=null;
 const attrData=new WeakMap(),hiddenBySlot=new Map(),attrPanels=new Map(),slotSelects=new Map();let autoApplied=null,autoRunning=false,shapeOverride=false;
 function plan(w){return equipmentPlan({feet:attrData.get(w.parts.get("feet"))?.source,hands:attrData.get(w.parts.get("hands"))?.source,enabled:!!$("shapeEqp")?.checked,shapeOverride});}
 function equipmentStatus(w){const el=$("shapeEqpStatus");if(!el)return;const p=plan(w),legs=attrData.get(w.parts.get("legs"));const has=legs?.meshes?.some(m=>m.ranges.some(q=>q.attributes.includes("atr_sne")));el.textContent=!$("shapeEqp")?.checked?"EQP: automatyka wyłączona":p.hidden.size?(has?"EQP: FootHideCalf → nogi / atr_sne":"EQP: FootHideCalf — brak zweryfikowanego atr_sne w nogach"):"EQP: brak aktywnej potwierdzonej reguły";}
 function shapeStatus(message){const el=$("shapeAutoStatus");if(el)el.textContent=message;}
 async function reconcileShape(w,token){
  if(!shapeMode||autoRunning||busy||world!==w||token!==run)return;
  const select=slotSelects.get("body");if(!select)return;
  const enabled=!!$("shapeEqp")?.checked&&!shapeOverride,current=select.value,base=/^keeper-body-(\d{4})\.glb$/.exec(current);
  const hands=attrData.get(w.parts.get("hands")),desired=plan(w).shape;
  let next=null,activation=null;
  if(autoApplied&&current===autoApplied.variant&&!desired){next=autoApplied.base;}
  else if(enabled&&desired&&base){const candidate="0201-body-"+base[1]+"-"+desired+".glb";if(index.has(candidate)){next=candidate;activation={variant:candidate,base:current};}else{shapeStatus("Brak wariantu "+candidate);return;}}
  if(!next||next===current){shapeStatus(!enabled?(shapeOverride?"Shape Keys: tryb ręczny":"Automatyka wyłączona"):!desired?"Brak potwierdzonej reguły dłoni: "+(hands?.error||hands?.source||"brak danych"):autoApplied&&current===autoApplied.variant?"Aktywna: "+desired+" · "+hands.source:"Wybierz podstawowy model korpusu po PBD.");return;}
  autoRunning=true;shapeStatus("Przełączam: "+next);
  try{select.value=next;await select.onchange();if(token!==run||world!==w)return;if(select.value===next){autoApplied=activation;shapeStatus(activation?"Aktywna: "+desired+" · "+hands.source:"Przywrócono model podstawowy");}else{shapeStatus("Nie udało się przełączyć: "+next);}}
  finally{if(token===run)autoRunning=false;}
 }
 function refreshAll(w){for(const [slot] of SLOTS)refreshAttributes(w,slot);if(shapeMode)equipmentStatus(w);}
 async function reconcileEquipment(w,token){if(!shapeMode||world!==w||token!==run||busy||autoRunning)return;refreshAll(w);await reconcileShape(w,token);if(world===w&&token===run)equipmentStatus(w); }
 function autoHidden(w,slot){return slot==="legs"?plan(w).hidden:new Set();}
 function refreshAttributes(w,slot){const panel=attrPanels.get(slot),obj=w.parts.get(slot);if(!panel||!obj)return;panel.replaceChildren();const data=attrData.get(obj);if(!data||data.error){panel.textContent=data?.error||"Brak mapy atrybutów";return;}
 const hidden=hiddenBySlot.get(slot)||new Set();hiddenBySlot.set(slot,hidden);
 const automatic=autoHidden(w,slot);
 const names=[...new Set(data.meshes.flatMap(m=>m.ranges.flatMap(q=>q.attributes)))].sort();
 const count=document.createElement("small");
 function apply(){let total=0,visible=0;for(const m of data.meshes){const filtered=filterIndices(m.idx.array,m.ranges,new Set([...hidden,...automatic]));total+=m.idx.count;visible+=filtered.length;m.o.geometry.setIndex(filtered.length===m.idx.count?m.idx:new w.T.BufferAttribute(filtered,1));}count.textContent="Trójkąty: "+visible/3+" widocznych / "+(total-visible)/3+" ukrytych";w.draw();}
 for(const name of names){const label=document.createElement("label"),cb=document.createElement("input");cb.type="checkbox";cb.style.width="auto";cb.checked=hidden.has(name)||automatic.has(name);cb.disabled=automatic.has(name);label.style.display="flex";label.style.gap="6px";label.append(cb,document.createTextNode("Ukryj "+name+(automatic.has(name)?" · EQP":"")));cb.onchange=()=>{if(cb.checked)hidden.add(name);else hidden.delete(name);apply();};panel.append(label);}
 const reset=document.createElement("button");reset.type="button";reset.className="control";reset.textContent="Wyczyść ręczne ukrywanie";reset.onclick=()=>{hidden.clear();refreshAttributes(w,slot);};if(names.length)panel.append(reset);panel.append(count);apply();
 }
 function say(s){status.textContent=s;}
 function reset(){
  run++;busy=false;attributeMap=null;hiddenBySlot.clear();attrPanels.clear();slotSelects.clear();shapeStatus("Wczytaj modele");autoApplied=null;autoRunning=false;shapeOverride=false;if(shapeMode&&$("shapeEqp"))$("shapeEqp").checked=true;if(shapeMode&&$("shapeEqpStatus"))$("shapeEqpStatus").textContent="Wczytaj modele";
 if(shapeMode&&$("shapeWire"))for(const id of ["shapeWire","shapeSolid","shapeDouble","shapeHidebase",...SLOTS.map(([s])=>"shapeHide"+s)])$(id).checked=false;input.value="";index.clear();selectors.replaceChildren();$("slotReset").disabled=true;
  const w=world;world=null;if(w){w.observer.disconnect();w.controls.dispose();for(const obj of w.parts.values()){restore(obj);disposeObject(obj);}w.parts.clear();w.renderer.dispose();w.renderer.forceContextLoss();w.renderer.domElement.remove();}
  host.replaceChildren();host.textContent="Wybierz lokalne pliki Miqo’te.";for(const id of ["slotLeft","slotRight","slotMinus","slotPlus"])$(id).disabled=true;
 }
 async function library(){
  await root.ensureDresserRuntime();
  if(!libs){let timer;libs=Promise.race([Promise.all([import("three"),import("three/addons/loaders/GLTFLoader.js"),import("three/addons/controls/OrbitControls.js")]),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("Przekroczono czas ładowania silnika 3D")),15000);})]).finally(()=>clearTimeout(timer)).catch(e=>{libs=null;throw e;});}
  return libs;
 }
 function createWorld(T,OrbitControls,GLTFLoader){
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,powerPreference:"high-performance"});renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));renderer.outputColorSpace=T.SRGBColorSpace;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.01,100),group=new T.Group();scene.add(group);camera.position.set(0,1.3,4);
  scene.add(new T.HemisphereLight(0xffffff,0x596579,2.1));const key=new T.DirectionalLight(0xffffff,2.2);key.position.set(3,5,4);scene.add(key);const fill=new T.DirectionalLight(0xffffff,0.65);fill.position.set(-3,2,-4);scene.add(fill);
  host.replaceChildren(renderer.domElement);
  const controls=new OrbitControls(camera,renderer.domElement);controls.enablePan=false;controls.enableDamping=false;controls.target.set(0,0.9,0);controls.minDistance=.2;controls.maxDistance=15;controls.update();
  const draw=()=>renderer.render(scene,camera);
  const resize=()=>{const width=host.clientWidth,height=host.clientHeight;if(!width||!height)return;renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();draw();};
  const observer=new ResizeObserver(resize);observer.observe(host);controls.addEventListener("change",draw);resize();
  return {T,renderer,scene,camera,group,controls,observer,draw,loader:new GLTFLoader(),parts:new Map()};
 }
 function fit(w){const box=new w.T.Box3().setFromObject(w.group),size=box.getSize(new w.T.Vector3()),center=box.getCenter(new w.T.Vector3());if(!Number.isFinite(size.y)||size.y<=0)throw Error("Nieprawidłowy rozmiar postaci");w.controls.target.copy(center);const h=Math.max(size.y,size.x/Math.max(.1,w.camera.aspect),size.z);const d=h/(2*Math.tan(w.camera.fov*Math.PI/360))*1.18;w.camera.position.copy(center).add(new w.T.Vector3(0,0,d));w.controls.minDistance=Math.max(.08,d*.15);w.controls.maxDistance=d*4;w.controls.update();w.draw();}
 async function loadPart(w,file,token){
  await checkGLB(file);if(token!==run||w!==world)throw Error("Anulowano");
  const buffer=await file.arrayBuffer();if(token!==run||w!==world)throw Error("Anulowano");
  const gltf=await w.loader.parseAsync(buffer,"");
  if(token!==run||w!==world){disposeObject(gltf.scene);throw Error("Anulowano");}
  if(shapeMode&&file.name.toLowerCase()!=="keeper-base.glb"){
  try{const entry=attributeMap?.files?.[file.name.toLowerCase()];if(!entry)throw Error("Brak mapy dla modelu");
   if(!/^[a-f0-9]{64}$/.test(entry.sha256))throw Error("Nieprawidłowy SHA-256");
   const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",buffer)),b=>b.toString(16).padStart(2,"0")).join("");if(hash!==entry.sha256)throw Error("Niezgodny SHA-256");
   const meshes=[];gltf.scene.traverse(o=>{if(o.isMesh)meshes.push(o);});const filename=file.name.toLowerCase();const source=filename==="keeper-feet-0633.glb"||filename==="before-keeper-feet-0633.glb"||filename==="0101-feet-0633-shp_leg.glb"?"0101-feet-0633":/^(?:before-)?keeper-hands-0000\.glb$/.test(filename)?"0201-hands-0000":/^(?:(?:before-)?keeper-hands-0633|0201-hands-0633-shp_arm)\.glb$/.test(filename)?"0201-hands-0633":null;
   if(source&&entry.source!==source)throw Error("Niezgodne źródło EQP");attrData.set(gltf.scene,{meshes:validateRanges(entry,meshes),source});
  }catch(e){attrData.set(gltf.scene,{error:"Atrybuty zablokowane: "+e.message});}
 }
 if(token!==run||w!==world){disposeObject(gltf.scene);throw Error("Anulowano");}
 return gltf.scene;
 }
 const originalMaterials=new WeakMap();
 function restore(obj){obj?.traverse(o=>{if(originalMaterials.has(o)){const old=originalMaterials.get(o);for(const m of (Array.isArray(o.material)?o.material:[o.material]))m.dispose();o.material=old;originalMaterials.delete(o);}});}
 function diagnostic(w){if(!shapeMode||!$("shapeWire"))return;for(const [slot,obj] of w.parts){obj.visible=!$("shapeHide"+slot)?.checked;restore(obj);obj.traverse(o=>{if(!o.isMesh||!o.material)return;const wire=$("shapeWire").checked,solid=$("shapeSolid").checked,double=$("shapeDouble").checked;if(!wire&&!solid&&!double)return;originalMaterials.set(o,o.material);const make=m=>{const c=solid?new w.T.MeshStandardMaterial({color:0xb8b8b8,roughness:.8,side:m.side}):m.clone();if(wire)c.wireframe=true;if(double)c.side=w.T.DoubleSide;return c;};o.material=Array.isArray(o.material)?o.material.map(make):make(o.material);});}w.draw();}
 function replacePart(w,slot,obj){const old=w.parts.get(slot);w.group.add(obj);w.parts.set(slot,obj);restore(old);disposeObject(old);if(shapeMode)refreshAll(w);diagnostic(w);w.draw();}
 function setSelectors(w,token){
  selectors.replaceChildren();
  for(const [slot,label] of SLOTS){
   const wrapper=document.createElement("label");wrapper.textContent=label;const select=document.createElement("select");
   for(const {name,id} of options(index,slot)){const opt=document.createElement("option");opt.value=name;opt.textContent=id==="0000"?"SmallClothes":"Model e"+id;select.append(opt);}
   if(shapeMode)for(const name of [...index.keys()].sort()){const m=/^(?:0101|0201)-(body|hands|legs|feet)-(\d{4})-(shp_[a-z]+)\.glb$/.exec(name);if(!m||m[1]!==slot||!index.has("keeper-"+slot+"-"+m[2]+".glb"))continue;const opt=document.createElement("option");opt.value=name;opt.textContent=(m[2]==="0000"?"SmallClothes":"Model e"+m[2])+" · "+m[3];select.append(opt);}
   if(shapeMode)for(const name of [...index.keys()].sort()){if(!name.startsWith("before-keeper-"+slot+"-"))continue;const id=name.slice(-8,-4);const opt=document.createElement("option");opt.value=name;opt.textContent=(id==="0000"?"SmallClothes":"Model e"+id)+" · przed PBD";select.append(opt);}
   let current="keeper-"+slot+"-0000.glb";select.value=current;slotSelects.set(slot,select);
   select.onchange=async()=>{if(busy||token!==run||world!==w)return;const next=select.value;if(next===current)return;if(slot==="body"&&!autoRunning){autoApplied=null;if(/-shp_/.test(next))shapeOverride=true;}busy=true;for(const s of selectors.querySelectorAll("select"))s.disabled=true;say("Wczytuję "+label+"…");
    try{const obj=await loadPart(w,index.get(next),token);replacePart(w,slot,obj);current=next;say(label+": "+select.selectedOptions[0].textContent+" · pozostałe sloty bez zmian.");}
    catch(e){if(token===run){select.value=current;say("Błąd "+label+": "+e.message);}}
    finally{if(token===run){busy=false;for(const s of selectors.querySelectorAll("select"))s.disabled=false;}}if(!autoRunning&&token===run)await reconcileEquipment(w,token);
   };wrapper.append(select);if(shapeMode){const compare=document.createElement("button");compare.type="button";compare.className="control";compare.textContent="Przed / po PBD";compare.onclick=()=>{if(busy)return;const m=/^(before-)?keeper-(body|hands|legs|feet)-(\d{4})\.glb$/.exec(current);if(!m){say("Najpierw wyłącz Shape Key.");return;}const next=(m[1]?"":"before-")+"keeper-"+slot+"-"+m[3]+".glb";if(!index.has(next)){say("Brak pliku "+next);return;}select.value=next;select.onchange();};wrapper.append(compare);const off=document.createElement("button");off.type="button";off.className="control";off.textContent="Wyłącz Shape Key";off.onclick=()=>{if(busy)return;if(slot==="body")shapeOverride=true;const m=/^(?:0101|0201)-(body|hands|legs|feet)-(\d{4})-shp_/.exec(current);if(m){select.value="keeper-"+slot+"-"+m[2]+".glb";select.onchange();}};wrapper.append(off);const attrs=document.createElement("div");attrs.className="attribute-controls";wrapper.append(attrs);attrPanels.set(slot,attrs);}selectors.append(wrapper);refreshAttributes(w,slot);
  }
 }
 input.onchange=async()=>{const files=Array.from(input.files||[]);if(!files.length)return;reset();const token=run;busy=true;$("slotReset").disabled=false;say("Sprawdzam zestaw plików…");try{
  const maps=shapeMode?files.filter(f=>f.name.toLowerCase()==="attribute-glb-map.json"):[];if(maps.length>1)throw Error("Wybierz jedną mapę atrybutów");if(maps.length){if(maps[0].size>5000000)throw Error("Mapa za duża");const parsed=JSON.parse(await maps[0].text());if(token!==run)return;if(parsed.schema!==1||!parsed.files||typeof parsed.files!=="object"||Array.isArray(parsed.files))throw Error("Nieobsługiwana mapa atrybutów");attributeMap=parsed;}
 const result=indexFiles(files.filter(f=>!maps.includes(f)),shapeMode);index=result.index;const [T,L,C]=await library();if(token!==run)return;const w=createWorld(T,C.OrbitControls,L.GLTFLoader);world=w;
  const initial=[["base","keeper-base.glb"],...SLOTS.map(([s])=>[s,"keeper-"+s+"-0000.glb"])];
  for(let i=0;i<initial.length;i++){const [slot,name]=initial[i];say("Wczytuję część "+(i+1)+"/"+initial.length+"…");replacePart(w,slot,await loadPart(w,index.get(name),token));}
  fit(w);setSelectors(w,token);for(const id of ["slotLeft","slotRight","slotMinus","slotPlus"])$(id).disabled=false;say("Gotowe: "+index.size+" plików w indeksie, 5 aktywnych modeli"+(result.ignored.length?" · pominięto "+result.ignored.length:"")+".");
 }catch(e){if(token===run){reset();say("Błąd: "+e.message);}}finally{if(token===run)busy=false;}if(token===run&&world)await reconcileEquipment(world,token);};
 function orbit(angle,scale){const w=world;if(!w||!w.parts.size)return;const offset=w.camera.position.clone().sub(w.controls.target),s=new w.T.Spherical().setFromVector3(offset);s.theta+=angle;s.radius=Math.max(w.controls.minDistance,Math.min(w.controls.maxDistance,s.radius*scale));w.camera.position.copy(w.controls.target).add(new w.T.Vector3().setFromSpherical(s));w.controls.update();w.draw();}
 if(shapeMode&&$("shapeWire"))for(const id of ["shapeWire","shapeSolid","shapeDouble","shapeHidebase",...SLOTS.map(([s])=>"shapeHide"+s)])$(id).onchange=()=>{if(world)diagnostic(world);};
 if(shapeMode&&$("shapeEqp"))$("shapeEqp").onchange=()=>{if(world)reconcileEquipment(world,run);};
 if(shapeMode&&$("shapeResume"))$("shapeResume").onclick=async()=>{if(busy||autoRunning||!world)return;shapeOverride=false;const select=slotSelects.get("body");const m=/^(?:0101|0201)-body-(\d{4})-shp_/.exec(select?.value||"");if(m&&!autoApplied){select.value="keeper-body-"+m[1]+".glb";await select.onchange();}else await reconcileEquipment(world,run);};
 if(shapeMode&&$("shapeReset"))$("shapeReset").onclick=async()=>{if(busy)return;shapeOverride=true;for(const select of selectors.querySelectorAll("select")){const m=/^(?:0101|0201)-(body|hands|legs|feet)-(\d{4})-shp_/.exec(select.value);if(m){select.value="keeper-"+m[1]+"-"+m[2]+".glb";await select.onchange();}}};
 $("slotLeft").onclick=()=>orbit(-Math.PI/8,1);$("slotRight").onclick=()=>orbit(Math.PI/8,1);$("slotMinus").onclick=()=>orbit(0,1.2);$("slotPlus").onclick=()=>orbit(0,1/1.2);$("slotReset").onclick=()=>{reset();say("");};
 return {reset:()=>{reset();say("");}};
}
const api={indexFiles,options,disposeObject,mount,validateRanges,filterIndices,eqpHidden,gloveShape,equipmentPlan};if(typeof module!=="undefined"&&module.exports)module.exports=api;else root.DresserSlotLab=api;
})(typeof globalThis!=="undefined"?globalThis:this);