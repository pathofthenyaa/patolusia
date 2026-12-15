import {prepareRuntimeCache} from "./runtime-cache.mjs";
import {DRESSER_RUNTIME_CACHE,validateDresserManifest} from "./dresser-runtime-contract.mjs";
export const dresserRuntimeDirectory=new URL("./vendor/dresser-runtime/",import.meta.url);
export function prepareDresserRuntime(options={}){
 return prepareRuntimeCache({...options,directory:options.directory??dresserRuntimeDirectory,cacheName:DRESSER_RUNTIME_CACHE,validateManifest:validateDresserManifest});
}

export async function dresserRuntimeStatus({storage=globalThis.caches,directory=dresserRuntimeDirectory}={}){
 if(!storage)return null;
 const root=new URL(directory,import.meta.url),cache=await storage.open(DRESSER_RUNTIME_CACHE);
 const marker=await cache.match(new URL("runtime-manifest.json",root).href);
 if(!marker)return null;
 const manifest=validateDresserManifest(await marker.json());
 const present=await Promise.all(manifest.files.map(f=>cache.match(new URL(f.path,root).href)));
 return {version:manifest.version,files:manifest.files.length,bytes:manifest.files.reduce((n,f)=>n+f.size,0),complete:present.every(Boolean)};
}
