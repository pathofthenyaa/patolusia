// Pinned local Dresser dependencies. No game files and no CDN fallback.
export const DRESSER_RUNTIME_VERSION="three-0.179.1_model-viewer-4.1.0";
export const DRESSER_RUNTIME_CACHE="ffxiv-dresser-runtime-"+DRESSER_RUNTIME_VERSION;
export const DRESSER_FILES=Object.freeze([
 "three/build/three.module.js","three/build/three.core.js",
 "three/examples/jsm/loaders/GLTFLoader.js","three/examples/jsm/controls/OrbitControls.js",
 "three/examples/jsm/utils/BufferGeometryUtils.js","model-viewer/dist/model-viewer.min.js",
 "three/package.json","model-viewer/package.json","three/LICENSE","model-viewer/LICENSE"
]);
export function validateDresserManifest(doc){
 if(doc?.schema!==1||doc.package!=="ffxiv-dresser-runtime"||doc.version!==DRESSER_RUNTIME_VERSION||!Array.isArray(doc.files)||doc.files.length< DRESSER_FILES.length||doc.files.length>100)throw Error("Invalid Dresser runtime manifest");
 const seen=new Set();let total=0;
 for(const f of doc.files){
  if(typeof f?.path!=="string"||(!DRESSER_FILES.includes(f.path)&&!/^(?:three|model-viewer)\/(?:NOTICE|LICENSE|COPYING)(?:[._-][A-Za-z0-9_.-]+)?$/i.test(f.path))||seen.has(f.path)||!Number.isSafeInteger(f.size)||f.size<=0||f.size>32*1024*1024||typeof f.sha256!=="string"||!/^[a-f0-9]{64}$/.test(f.sha256))throw Error("Invalid Dresser runtime asset");
  seen.add(f.path);total+=f.size;if(total>64*1024*1024)throw Error("Dresser runtime too large");
 }
 if(!DRESSER_FILES.every(p=>seen.has(p)))throw Error("Incomplete Dresser runtime");
 return doc;
}
