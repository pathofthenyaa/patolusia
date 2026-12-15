#!/usr/bin/env python3
"""Export maps locally; optional targeted recovery of the seven observed missing maps."""
import argparse
import json
from pathlib import Path
import re
import shutil
import subprocess
import time
import urllib.request
import urllib.error
from urllib.parse import urlsplit
from export_assets import HERE, REPO, sqpack_path, run, write_json
from build_asset_pack import inventory, build_set, image_mime, MAX_FILE

def map_plan(records, limit=0):
    groups={}
    for record in records:
        match=re.fullmatch(r"/api/asset/map/([a-zA-Z0-9_-]+)/([a-zA-Z0-9_-]+)",urlsplit(record["url"]).path)
        if not match: raise ValueError("Invalid map URL")
        name="maps/"+"/".join(match.groups())
        groups.setdefault(name,[]).append(record)
    paths=sorted(groups)
    if limit and len(paths)>limit:
        chosen=[paths[i*(len(paths)-1)//max(1,limit-1)] for i in range(limit)]
        if "maps/s1d1/00" in groups and "maps/s1d1/00" not in chosen:
            chosen[-1]="maps/s1d1/00"
        paths=sorted(set(chosen))
    return paths,[r for name in paths for r in groups[name]]

# Exact texture IDs reported missing by the full local export on 2026-12-15.
KNOWN_MISSING={"c1w1/00","c1w2/00","c1w3/01","c1w4/01","n4fd/00","x6d9/04","x6d9/05"}

def recover_maps(selected, export, missing):
    results=[]
    for r in selected:
        url=r["url"]
        name=urlsplit(url).path.split("/api/asset/map/",1)[1]
        if name not in KNOWN_MISSING or "maps/"+name not in missing: continue
        target=export/"maps"/(name+".png")
        if target.is_file(): continue
        try:
            request=urllib.request.Request(url,headers={"User-Agent":"Patolusia-private-map-recovery/1.0","Accept":"image/png"})
            with urllib.request.urlopen(request,timeout=30) as response:
                if urlsplit(response.geturl()).hostname!="v2.xivapi.com":
                    raise ValueError("Unexpected response host")
                data=response.read(MAX_FILE+1)
            if not 0<len(data)<=MAX_FILE or image_mime(data)!="image/png": raise ValueError("Invalid PNG response")
            target.parent.mkdir(parents=True,exist_ok=True)
            temp=target.with_suffix(".png.partial")
            temp.write_bytes(data);temp.replace(target)
            results.append({"url":url,"status":"recovered","bytes":len(data)})
        except urllib.error.HTTPError as exc:
            status="not-found" if exc.code==404 else "http-error"
            results.append({"url":url,"status":status,"httpStatus":exc.code})
            if status!="not-found": break
        except Exception as exc:
            results.append({"url":url,"status":"failed","error":str(exc)[:300]})
            break
        time.sleep(2)
    return results

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game")
    parser.add_argument("--work",type=Path,default=Path.home()/"FFXIV-Offline-Assets")
    parser.add_argument("--db",type=Path)
    parser.add_argument("--full",action="store_true")
    parser.add_argument("--sample",type=int,default=8)
    parser.add_argument("--part-mib",type=int,default=256,choices=range(32,1025))
    parser.add_argument("--recover-missing",action="store_true",help="Try only the seven known missing maps via XIVAPI")
    parser.add_argument("--allow-unavailable",action="store_true",help="Build explicitly partial pack only for verified local missing + HTTP 404 maps")
    args=parser.parse_args()
    if args.allow_unavailable and not args.recover_missing: parser.error("--allow-unavailable requires --recover-missing")
    if not 1<=args.sample<=200: parser.error("sample must be 1..200")
    work=args.work.expanduser().resolve();sqpack=sqpack_path(args.game)
    if work.is_relative_to(REPO) or work.is_relative_to(sqpack.parent.parent):
        raise SystemExit("Katalog roboczy musi być poza repozytorium i grą.")
    db=args.db.expanduser().resolve() if args.db else work/"ffxiv-core.sqlite"
    if not db.is_file(): raise SystemExit("Brak wcześniej zbudowanej bazy SQLite.")
    if not shutil.which("dotnet") or not re.search(r"^10\.",subprocess.check_output(["dotnet","--list-sdks"],text=True),re.M):
        raise SystemExit("Wymagany .NET SDK 10.0.")
    version=sqpack.parent/"ffxivgame.ver"
    identity={"sqpack":str(sqpack),"version":version.read_text(errors="replace").strip() if version.is_file() else None}
    identity_file=work/"game-identity.json"
    if identity_file.exists() and json.loads(identity_file.read_text())!=identity:
        raise SystemExit("Inna wersja gry; wybierz oddzielny katalog roboczy.")
    write_json(identity_file,identity)
    inv=inventory(db)
    paths,selected=map_plan(inv["maps"],0 if args.full else args.sample)
    if not paths: raise SystemExit("Brak map w inwentarzu.")
    tag="full" if args.full else "sample"
    output=work/("maps-"+tag+"-set")
    if output.exists(): raise SystemExit("Pakiet już istnieje: "+str(output))
    plan=work/("map-plan-"+tag+".json");write_json(plan,paths)
    project=work/"icon-export";project.mkdir(exist_ok=True)
    for name in ("IconExport.csproj","Program.cs"): shutil.copyfile(HERE/"icon-export"/name,project/name)
    export=work/"map-export";export.mkdir(exist_ok=True)
    run("dotnet","build",project/"IconExport.csproj","-c","Release","--nologo")
    run("dotnet",project/"bin/Release/net10.0/IconExport.dll",sqpack,plan,export,allow=(0,3))
    local_report=json.loads((export/"icon-export-report.json").read_text())
    missing={f["texture"] for f in local_report["failures"] if f["status"]=="missing"}
    recovery=recover_maps(selected,export,missing) if args.recover_missing else []
    not_found={r["url"] for r in recovery if r["status"]=="not-found"}
    records=[];issues=[];total=0
    for r in selected:
        path="maps/"+urlsplit(r["url"]).path.split("/api/asset/map/",1)[1]+".png"
        f=export/path
        try:
            if not f.is_file(): raise FileNotFoundError(path)
            if not 0<f.stat().st_size<=MAX_FILE: raise ValueError("Invalid image size")
            if image_mime(f.read_bytes())!="image/png": raise ValueError("Expected PNG")
            total+=f.stat().st_size
            records.append({"url":r["url"],"file":path})
        except (ValueError,OSError) as exc:
            issues.append({"url":r["url"],"error":str(exc),"status":"unavailable" if isinstance(exc,FileNotFoundError) and r["url"] in not_found else "unresolved"})
    result={"mode":tag,"game":identity,"inventory":len(inv["maps"]),"selected":len(selected),"uniqueMaps":len(paths),"ready":len(records),"bytes":total,"issues":issues,"recovery":recovery,"complete":not issues,"package":None}
    report=work/("result-maps-"+tag+".json")
    write_json(report,result)
    if issues and not (args.allow_unavailable and all(r["status"]=="unavailable" for r in issues)):
        print(json.dumps(result,ensure_ascii=False,indent=2));raise SystemExit(2)
    if issues:
        output=work/("maps-"+tag+"-partial-set")
        if output.exists(): raise FileExistsError(output)
    package=build_set("maps",records,export,output,args.part_mib*1024**2)
    result["package"]={"count":package["count"],"bytes":package["bytes"],"parts":len(package["parts"]),"directory":str(output),"complete":not issues}
    write_json(output/"coverage-report.json",result)
    write_json(report,result);print(json.dumps(result,ensure_ascii=False,indent=2));print("RAPORT:",report)
if __name__=="__main__": main()
