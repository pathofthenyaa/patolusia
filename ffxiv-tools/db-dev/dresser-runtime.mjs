import {prepareRuntimeCache} from "./runtime-cache.mjs";
import {DRESSER_RUNTIME_CACHE,validateDresserManifest} from "./dresser-runtime-contract.mjs";
export const dresserRuntimeDirectory=new URL("./vendor/dresser-runtime/",import.meta.url);
export function prepareDresserRuntime(options={}){
 return prepareRuntimeCache({...options,directory:options.directory??dresserRuntimeDirectory,cacheName:DRESSER_RUNTIME_CACHE,validateManifest:validateDresserManifest});
}
