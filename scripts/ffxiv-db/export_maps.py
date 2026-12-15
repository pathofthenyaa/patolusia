#!/usr/bin/env python3
"""Export composed map images from the local game; no map downloads."""
import argparse
import json
from pathlib import Path
import re
import shutil
import subprocess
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

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game")
    parser.add_argument("--work",type=Path,default=Path.home()/"FFXIV-Offline-Assets")
    parser.add_argument("--db",type=Path)
    parser.add_argument("--full",action="store_true")
    parser.add_argument("--sample",type=int,default=8)
    parser.add_argument("--part-mib",type=int,default=256,choices=range(32,1025))
    args=parser.parse_args()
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
        except (ValueError,OSError) as exc: issues.append({"url":r["url"],"error":str(exc)})
    result={"mode":tag,"game":identity,"inventory":len(inv["maps"]),"selected":len(selected),"uniqueMaps":len(paths),"ready":len(records),"bytes":total,"issues":issues,"package":None}
    report=work/("result-maps-"+tag+".json")
    write_json(report,result)
    if issues:
        print(json.dumps(result,ensure_ascii=False,indent=2));raise SystemExit(2)
    package=build_set("maps",records,export,output,args.part_mib*1024**2)
    result["package"]={"count":package["count"],"bytes":package["bytes"],"parts":len(package["parts"])}
    write_json(report,result);print(json.dumps(result,ensure_ascii=False,indent=2));print("RAPORT:",report)
if __name__=="__main__": main()
