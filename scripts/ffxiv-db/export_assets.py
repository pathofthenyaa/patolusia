#!/usr/bin/env python3
"""Private read-only FFXIV icon export and optional small map probe."""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time
import urllib.request
from urllib.parse import urlsplit, parse_qs

from build_asset_pack import inventory, build_set, image_mime, MAX_FILE
from prepare_local_assets import prepare

HERE=Path(__file__).resolve().parent
REPO=HERE.parents[1]

def sqpack_path(value=None):
    if value:
        roots=[Path(value).expanduser()]
    else:
        home=Path.home()
        steam=[home/".steam/steam",home/".local/share/Steam",home/".var/app/com.valvesoftware.Steam/.local/share/Steam"]
        roots=[]
        for base in steam:
            libraries=[base]
            vdf=base/"steamapps/libraryfolders.vdf"
            if vdf.is_file():
                for path in re.findall(r'"path"\s+"([^"]+)"',vdf.read_text(errors="replace")):
                    libraries.append(Path(path.replace("\\\\","\\")))
            roots.extend(p/"steamapps/common/FINAL FANTASY XIV Online" for p in libraries)
        if os.name=="nt":
            for env in ("ProgramFiles(x86)","ProgramFiles"):
                if os.environ.get(env):
                    base=Path(os.environ[env])
                    roots.extend([base/"Steam/steamapps/common/FINAL FANTASY XIV Online",base/"SquareEnix/FINAL FANTASY XIV - A Realm Reborn"])
    for root in roots:
        for p in (root,root/"sqpack",root/"game/sqpack"):
            if p.is_dir() and (p/"ffxiv").is_dir():
                return p.resolve()
    raise SystemExit("Nie znaleziono sqpack. Podaj --game '/ścieżka/do/FINAL FANTASY XIV Online'.")

def run(*args,allow=(0,)):
    print("+"," ".join(str(a) for a in args),flush=True)
    result=subprocess.run([str(a) for a in args],cwd=REPO)
    if result.returncode not in allow: raise SystemExit(result.returncode)
    return result.returncode

def write_json(path,value):
    temp=path.with_suffix(path.suffix+".tmp")
    temp.write_text(json.dumps(value,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    temp.replace(path)

def icon_plan(records,limit):
    paths=sorted({parse_qs(urlsplit(r["url"]).query)["path"][0] for r in records})
    if limit and len(paths)>limit:
        # Evenly spaced texture paths across the catalogue, not tens of copies of one icon.
        paths=[paths[i*(len(paths)-1)//max(1,limit-1)] for i in range(limit)]
    selected=set(paths)
    return paths,[r for r in records if parse_qs(urlsplit(r["url"]).query)["path"][0] in selected]

def map_probe(records,export,count):
    # Explicit, small diagnostic only. Never crawl or parallelize external sites.
    report=[]
    for r in records[:count]:
        url=r["url"]
        target=export/r["file"]
        if target.is_file():
            report.append({"url":url,"status":"existing"});continue
        try:
            request=urllib.request.Request(url,headers={"User-Agent":"Patolusia-private-map-probe/1.0","Accept":"image/png,image/webp,image/jpeg"})
            with urllib.request.urlopen(request,timeout=30) as response:
                if urlsplit(response.geturl()).hostname!="v2.xivapi.com":
                    raise ValueError("Unexpected map response host")
                data=response.read(MAX_FILE+1)
            if not 0<len(data)<=MAX_FILE: raise ValueError("Invalid map size")
            image_mime(data)
            target.parent.mkdir(parents=True,exist_ok=True)
            temporary=target.with_suffix(target.suffix+".partial")
            temporary.write_bytes(data);temporary.replace(target)
            report.append({"url":url,"status":"ready","bytes":len(data)})
        except Exception as exc:
            report.append({"url":url,"status":"failed","error":str(exc)[:300]})
            # Stop on server/connection problems; do not hammer the service.
            break
        time.sleep(2)
    return report

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--game",help="Game root, game folder or sqpack directory")
    parser.add_argument("--work",type=Path,default=Path.home()/"FFXIV-Offline-Assets")
    parser.add_argument("--db",type=Path,help="Existing SQLite core; otherwise build from pinned sources")
    parser.add_argument("--full-icons",action="store_true",help="Export all inventoried icon textures")
    parser.add_argument("--sample",type=int,default=40,help="Number of textures in diagnostic sample")
    parser.add_argument("--map-samples",type=int,choices=range(0,6),default=0,help="Optional small XIVAPI map sample; only with permission")
    parser.add_argument("--part-mib",type=int,default=256,choices=range(1,1025),metavar="1..1024")
    args=parser.parse_args()
    if not 1<=args.sample<=200: parser.error("--sample must be 1..200")
    sqpack=sqpack_path(args.game)
    work=args.work.expanduser().resolve()
    if work.is_relative_to(REPO) or work.is_relative_to(sqpack.parent.parent):
        raise SystemExit("Katalog roboczy musi być poza repozytorium i instalacją gry.")
    if not shutil.which("dotnet"): raise SystemExit("Wymagany dotnet SDK 10.0 (dotnet --list-sdks).")
    sdks=subprocess.check_output(["dotnet","--list-sdks"],text=True)
    if not re.search(r"^10\.",sdks,re.M): raise SystemExit("Brak .NET SDK 10.0.")
    work.mkdir(parents=True,exist_ok=True)
    if shutil.disk_usage(work).free<2*1024**3: raise SystemExit("Za mało wolnego miejsca (minimum 2 GiB na próbę).")
    version=sqpack.parent/"ffxivgame.ver"
    identity={"sqpack":str(sqpack),"version":version.read_text(errors="replace").strip() if version.is_file() else None}
    identity_file=work/"game-identity.json"
    if identity_file.exists() and json.loads(identity_file.read_text())!=identity:
        raise SystemExit("Zmieniła się instalacja lub wersja gry. Użyj nowego --work.")
    write_json(identity_file,identity)
    db=args.db.expanduser().resolve() if args.db else work/"ffxiv-core.sqlite"
    if args.db and not db.is_file(): raise SystemExit("Nie znaleziono wskazanej bazy.")
    if not db.is_file():
        snapshot=work/"snapshot"
        if not snapshot.exists():
            run(sys.executable,HERE/"acquire.py","--output",snapshot,"--report",work/"source-report.json")
        run(sys.executable,HERE/"build_core.py","--snapshot",snapshot,"--output",db,"--report",work/"core-report.json")
    inv=inventory(db)
    write_json(work/"image-inventory.json",inv)
    print("INVENTORY",json.dumps({k:len(v) for k,v in inv.items()}),flush=True)
    paths,icons=icon_plan(inv["icons"],0 if args.full_icons else args.sample)
    plan=work/"icon-plan.json";write_json(plan,paths)
    export=work/"export";export.mkdir(exist_ok=True)
    project=work/"icon-export";project.mkdir(exist_ok=True)
    for name in ("IconExport.csproj","Program.cs"):
        shutil.copyfile(HERE/"icon-export"/name,project/name)
    run("dotnet","build",project/"IconExport.csproj","-c","Release","--nologo")
    run("dotnet",project/"bin/Release/net10.0/IconExport.dll",sqpack,plan,export,allow=(0,3))
    maps=map_probe(inv["maps"],export,args.map_samples)
    write_json(work/"map-probe-report.json",maps)
    # A probe package must be clearly separated from the full category.
    # An incomplete full export is never published as a complete pack.
    tag="full" if args.full_icons else "sample"
    selected={**inv,"icons":icons,"maps":inv["maps"][:args.map_samples]}
    categories=["icons"]+(["maps"] if args.map_samples else [])
    prepared=work/("prepared-"+tag)
    if prepared.exists():
        raise SystemExit("Wynik przygotowania już istnieje: "+str(prepared)+". Usuń tylko ten wynik po sprawdzeniu lub wybierz nowy --work.")
    report=prepare(selected,export,prepared,kinds=categories)
    packages={}
    for kind in categories:
        counts=report["categories"][kind]
        if counts["expected"] and counts["ready"]==counts["expected"]:
            out=work/(kind+"-"+tag+"-set")
            packages[kind]=build_set(kind,selected[kind],prepared,out,args.part_mib*1024**2)
    result={"mode":tag,"game":identity,"inventoryCounts":{k:len(v) for k,v in inv.items()},"iconCandidatesSelected":len(icons),"texturePathsSelected":len(paths),"coverage":report["categories"],"unsupportedCount":len(inv["unsupported"]),"packages":{k:{"count":v["count"],"bytes":v["bytes"],"parts":len(v["parts"])} for k,v in packages.items()},"mapsProbe":maps}
    write_json(work/("result-"+tag+".json"),result)
    print(json.dumps(result,ensure_ascii=False,indent=2))
    print("RAPORT:",work/("result-"+tag+".json"),flush=True)
    if any(v["missing"] or v["invalid"] for v in report["categories"].values()):
        raise SystemExit(2)

if __name__=="__main__":
    main()
