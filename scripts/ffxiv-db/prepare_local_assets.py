#!/usr/bin/env python3
"""Prepare private asset files from an authorized local export. No HTTP requests."""
import argparse
import hashlib
import json
from pathlib import Path
import shutil
import tempfile
from urllib.parse import urlsplit, parse_qs

from build_asset_pack import KINDS, MAX_FILE, key, image_mime

def under(root, value):
    if not isinstance(value,str) or not value or Path(value).is_absolute():
        raise ValueError("Expected relative asset path")
    path=(root/value).resolve()
    if not path.is_relative_to(root): raise ValueError("Asset path outside export")
    return path

def checked(path):
    if not path.is_file(): raise FileNotFoundError(path.name)
    size=path.stat().st_size
    if not 0<size<=MAX_FILE: raise ValueError("Invalid image size")
    data=path.read_bytes()
    if len(data)!=size: raise ValueError("Image changed during reading")
    return data,image_mime(data)

def icon_texture(url):
    p=urlsplit(url)
    if p.hostname=="v2.xivapi.com" and p.path=="/api/asset":
        return parse_qs(p.query)["path"][0]
    return None

def prepare(inventory, source, output, mapping=None, kinds=KINDS):
    source=source.resolve(); output=output.resolve()
    if not source.is_dir(): raise ValueError("Local export directory missing")
    if output.exists(): raise FileExistsError(output)
    if output.is_relative_to(source) or source.is_relative_to(output):
        raise ValueError("Source and destination must be separate")
    # Optional mapping is an explicit URL-to-file association for nonstandard exports.
    mapped={}
    for record in mapping or []:
        _,url=key(record["url"])
        if url in mapped: raise ValueError("Duplicate mapped URL")
        mapped[url]=under(source,record["file"])
    selected=tuple(kinds)
    if not selected or len(set(selected))!=len(selected) or any(k not in KINDS for k in selected):
        raise ValueError("Invalid categories")
    planned=[]; urls=set(); targets=set()
    for kind in selected:
        for record in inventory[kind]:
            category,url=key(record["url"])
            dest=record["file"]
            target=under(output,dest)
            if category!=kind or url in urls or target in targets: raise ValueError("Invalid inventory entries")
            urls.add(url);targets.add(target);planned.append((kind,url,dest))
    output.parent.mkdir(parents=True,exist_ok=True)
    stage=Path(tempfile.mkdtemp(prefix=".ffxiv-images-",dir=output.parent))
    report={"schema":1,"categories":{},"issues":[],"unsupported":inventory.get("unsupported",[]),"containsGameAssets":False}
    try:
        for kind in selected: report["categories"][kind]={"expected":0,"ready":0,"missing":0,"invalid":0,"bytes":0}
        for kind,url,dest in planned:
            counts=report["categories"][kind];counts["expected"]+=1
            path=mapped.get(url,under(source,dest))
            if url not in mapped and not path.is_file() and kind=="icons":
                # A local texture export is keyed by the exact original game texture,
                # not just the item ID. Normal and high-resolution textures stay distinct.
                texture=icon_texture(url)
                if texture:
                    for ext in (".png",".webp",".jpg",".jpeg"):
                        candidate=under(source,str(Path(texture).with_suffix(ext)))
                        if candidate.is_file(): path=candidate;break
            try:
                data,mime=checked(path)
            except (FileNotFoundError,ValueError,OSError) as exc:
                status="missing" if isinstance(exc,FileNotFoundError) else "invalid"
                counts[status]+=1
                report["issues"].append({"kind":kind,"url":url,"file":dest,"status":status,"error":str(exc)[:300]})
                continue
            target=under(stage,dest);target.parent.mkdir(parents=True,exist_ok=True)
            target.write_bytes(data)
            counts["ready"]+=1;counts["bytes"]+=len(data)
        report["complete"]=not report["issues"] and not report["unsupported"]
        report["containsGameAssets"]=any(v["ready"] for v in report["categories"].values())
        (stage/"coverage-report.json").write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding="utf-8")
        if output.exists(): raise FileExistsError(output)
        stage.rename(output)
        return report
    finally:
        if stage.exists(): shutil.rmtree(stage)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("inventory",type=Path)
    parser.add_argument("source",type=Path)
    parser.add_argument("output",type=Path)
    parser.add_argument("--mapping",type=Path,help="Local JSON array of {url,file} mappings")
    parser.add_argument("--kind",action="append",choices=KINDS)
    args=parser.parse_args()
    inventory=json.loads(args.inventory.read_text(encoding="utf-8"))
    mapping=json.loads(args.mapping.read_text(encoding="utf-8")) if args.mapping else None
    report=prepare(inventory,args.source,args.output,mapping,args.kind or KINDS)
    print(json.dumps({"categories":report["categories"],"unsupportedCount":len(report["unsupported"]),"complete":report["complete"]},indent=2))
    if not report["complete"]: raise SystemExit(2)

if __name__=="__main__": main()
