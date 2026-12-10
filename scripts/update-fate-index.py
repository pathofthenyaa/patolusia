#!/usr/bin/env python3
"""Refresh the static FATE catalogue from one pinned Teamcraft source revision."""
import argparse
import datetime as dt
import hashlib
import json
import re
import urllib.request
from pathlib import Path

REPO="ffxiv-teamcraft/ffxiv-teamcraft"
PREFIX="libs/data/src/lib/json/"
FILES=("fates.json","places.json","maps.json")
SOURCE="FFXIV Teamcraft (MIT), game data catalog"

def require(ok,message):
    if not ok:
        raise ValueError(message)

def fetch(url,limit=20_000_000):
    request=urllib.request.Request(url,headers={"User-Agent":"Patolusia-FATE-Index/1.0","Accept":"application/json"})
    with urllib.request.urlopen(request,timeout=45) as response:
        require(response.status==200,"Unexpected HTTP response")
        raw=response.read(limit+1)
        require(len(raw)<=limit,"Source response too large")
        return raw

def blob(raw):
    return hashlib.sha1(("blob "+str(len(raw))+"\0").encode()+raw).hexdigest()

def compile_rows(fates,places,maps):
    require(all(isinstance(x,dict) and x for x in (fates,places,maps)),"Invalid source schema")
    rows=[]
    for key,value in fates.items():
        require(re.fullmatch(r"[1-9][0-9]*",key) and isinstance(value,dict),"Invalid FATE row")
        name=value.get("name",{}).get("en","")
        level=value.get("level",0)
        require(isinstance(name,str) and type(level) is int and level>=0,"Invalid name or level")
        if not name.strip() or level==0:
            continue
        position=value.get("position") or {}
        zone=places.get(str(position.get("zoneid")),{}).get("en","")
        require(isinstance(zone,str),"Invalid place name")
        rows.append({"id":int(key),"name":name.strip(),"level":level,"zone":zone.strip() or None})
    rows.sort(key=lambda r:(r["zone"] is None,(r["zone"] or "").casefold(),r["level"],r["name"].casefold(),r["id"]))
    return rows

def validate(rows,previous=None):
    require(isinstance(rows,list) and len(rows)>=1000,"Unexpectedly small FATE catalogue")
    seen=set()
    for r in rows:
        require(type(r["id"]) is int and r["id"]>0 and r["id"] not in seen,"Duplicate or invalid FATE ID")
        require(isinstance(r["name"],str) and r["name"].strip() and type(r["level"]) is int and r["level"]>0,"Invalid FATE row")
        require(r["zone"] is None or isinstance(r["zone"],str) and r["zone"].strip(),"Invalid FATE zone")
        seen.add(r["id"])
    known=sum(r["zone"] is not None for r in rows)
    require(known>=len(rows)*0.5,"Unexpected loss of location data")
    if previous:
        require(len(rows)>=len(previous)*0.95,"Catalogue shrank by more than 5%; review required")
        require(known>=sum(r["zone"] is not None for r in previous)*0.95,"Location coverage shrank by more than 5%; review required")
    return rows

def normalized(rows):
    return sorted(rows,key=lambda r:r["id"])

def build(old,rows,source_files,revision,now):
    validate(rows,old.get("rows") if old else None)
    if old and normalized(old["rows"])==normalized(rows) and old.get("updatedAt"):
        return old,False
    return {"source":SOURCE,"sourceFiles":source_files,"sourceRevision":revision,"updatedAt":now,"rows":rows},True

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--output",type=Path,default=Path("ffxiv-tools/data/fates.json"))
    parser.add_argument("--check",action="store_true",help="Validate live source without writing files.")
    args=parser.parse_args()
    old=json.loads(args.output.read_text(encoding="utf-8")) if args.output.exists() else None
    revision=json.loads(fetch("https://api.github.com/repos/"+REPO+"/commits/staging",1_000_000))["sha"]
    require(re.fullmatch(r"[0-9a-f]{40}",revision),"Invalid upstream revision")
    payloads=[]
    source_files=[]
    for filename in FILES:
        path=PREFIX+filename
        raw=fetch("https://raw.githubusercontent.com/"+REPO+"/"+revision+"/"+path)
        payloads.append(json.loads(raw))
        source_files.append({"path":path,"blob":blob(raw)})
    rows=compile_rows(*payloads)
    result,changed=build(old,rows,source_files,revision,dt.datetime.now(dt.timezone.utc).isoformat())
    if changed and not args.check:
        args.output.parent.mkdir(parents=True,exist_ok=True)
        tmp=args.output.with_suffix(".tmp")
        tmp.write_text(json.dumps(result,ensure_ascii=False,separators=(",",":"))+"\n",encoding="utf-8")
        tmp.replace(args.output)
    known=sum(r["zone"] is not None for r in rows)
    print(f"PASS: {len(rows)} FATEs; {known} with locations; {len(rows)-known} without location; changed={changed}; source={revision}")
    if not changed:
        print("Index unchanged; preserving published revision and date.")

if __name__=="__main__":
    main()
