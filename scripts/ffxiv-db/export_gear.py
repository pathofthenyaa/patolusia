#!/usr/bin/env python3
"""Build a private Gear photo pack from the existing database URL inventory."""
import argparse
import json
from pathlib import Path
import time
import urllib.error
import urllib.request
import urllib.robotparser
from urllib.parse import urlsplit
from build_asset_pack import inventory, build_set, image_mime, key, MAX_FILE
from export_assets import REPO, write_json
import math

HOST="www.ffxivcollection.com"
AGENT="Patolusia-private-gear/1.0"
BASE="https://"+HOST

class SameHostRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        u=urlsplit(newurl)
        if u.scheme!="https" or u.netloc!=HOST:
            raise ValueError("Unexpected redirect host")
        return super().redirect_request(req,fp,code,msg,headers,newurl)

def robots_policy(opener):
    policy=urllib.robotparser.RobotFileParser(BASE+"/robots.txt")
    try:
        req=urllib.request.Request(policy.url,headers={"User-Agent":AGENT})
        with opener.open(req,timeout=30) as r:
            data=r.read(1024*1024+1)
        if len(data)>1024*1024: raise ValueError("robots.txt too large")
        policy.parse(data.decode("utf-8-sig").splitlines())
    except urllib.error.HTTPError as e:
        if e.code not in (404,410): raise
        policy.parse([])
    return policy

def get_photo(opener,url,target):
    kind,canonical=key(url)
    if kind!="gear" or canonical!=url: raise ValueError("Invalid Gear URL")
    request=urllib.request.Request(url,headers={"User-Agent":AGENT,"Accept":"image/jpeg,image/png,image/webp"})
    try:
        with opener.open(request,timeout=30) as response:
            if key(response.geturl())!=("gear",url): raise ValueError("Unexpected image redirect")
            data=response.read(MAX_FILE+1)
    except urllib.error.HTTPError as e:
        if e.code in (404,410): return {"status":"unavailable","httpStatus":e.code}
        raise
    if not 0<len(data)<=MAX_FILE: raise ValueError("Invalid photo size")
    mime=image_mime(data)
    target.parent.mkdir(parents=True,exist_ok=True)
    temporary=target.with_suffix(target.suffix+".partial")
    try:
        temporary.write_bytes(data);temporary.replace(target)
    finally:
        temporary.unlink(missing_ok=True)
    return {"status":"ready","bytes":len(data),"mime":mime}

def read_existing(path):
    if not path.is_file(): return None
    if not 0<path.stat().st_size<=MAX_FILE: raise ValueError("Invalid existing photo: "+str(path))
    data=path.read_bytes()
    return {"status":"ready","bytes":len(data),"mime":image_mime(data)}

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--work",type=Path,default=Path.home()/"FFXIV-Offline-Assets")
    parser.add_argument("--db",type=Path)
    parser.add_argument("--full",action="store_true",help="All inventoried Gear URLs, only where authorized")
    parser.add_argument("--plan",action="store_true",help="Show counts and minimum time without any network requests")
    parser.add_argument("--sample",type=int,default=40)
    parser.add_argument("--delay",type=float,default=2.0,help="Seconds between requests, minimum 2")
    parser.add_argument("--retry-unavailable",action="store_true",help="Explicitly retry previous 404/410")
    parser.add_argument("--part-mib",type=int,default=256,choices=range(32,1025))
    args=parser.parse_args()
    if not 1<=args.sample<=200 or not 2<=args.delay<=3600: parser.error("sample 1..200, delay 2..3600 seconds")
    work=args.work.expanduser().resolve()
    if work.is_relative_to(REPO): raise SystemExit("Katalog roboczy musi być poza repozytorium.")
    db=args.db.expanduser().resolve() if args.db else work/"ffxiv-core.sqlite"
    if not db.is_file(): raise SystemExit("Brak wcześniej zbudowanej bazy SQLite.")
    all_records=inventory(db)["gear"]
    selected=all_records if args.full else [all_records[i*(len(all_records)-1)//max(1,min(args.sample,len(all_records))-1)] for i in range(min(args.sample,len(all_records)))]
    if args.plan:
        print(json.dumps({"inventory":len(all_records),"selected":len(selected),"minimumSecondsIfAllMissing":math.ceil(len(selected)*args.delay),"networkRequests":0},indent=2));return
    if not selected: raise SystemExit("Brak adresów Gear.")
    print(f"GEAR: {len(selected)} URLs, at least {len(selected)*args.delay/60:.1f} min if all need downloading. Respect source permissions; no public redistribution.",flush=True)
    tag="full" if args.full else "sample"
    output=work/("gear-"+tag+"-set")
    partial=work/("gear-"+tag+"-partial-set")
    if output.exists() or partial.exists(): raise SystemExit("Pakiet już istnieje; zachowaj go lub przenieś przed ponownym budowaniem.")
    root=work/"gear-export";root.mkdir(parents=True,exist_ok=True)
    state_path=root/"download-state.json"
    state=json.loads(state_path.read_text()) if state_path.exists() else {}
    report_path=work/("result-gear-"+tag+".json")
    opener=urllib.request.build_opener(SameHostRedirect())
    policy=None;last_request=0.0;delay=args.delay;stopped=None
    records=[];unavailable=[];total=0
    def report(package=None):
        value={"mode":tag,"inventory":len(all_records),"selected":len(selected),"ready":len(records),"bytes":total,"unavailable":unavailable,"remaining":len(selected)-len(records)-len(unavailable),"complete":len(records)==len(selected),"stopped":stopped,"package":package}
        write_json(report_path,value);return value
    for i,r in enumerate(selected,1):
        url=r["url"];target=(root/r["file"]).resolve()
        if not target.is_relative_to(root): raise ValueError("Invalid inventory path")
        try:
            result=read_existing(target)
            if result is None and not args.retry_unavailable and state.get(url,{}).get("status")=="unavailable":
                result=state[url]
            if result is None:
                if policy is None:
                    policy=robots_policy(opener)
                    delay=max(delay,policy.crawl_delay(AGENT) or 0)
                    rate=policy.request_rate(AGENT)
                    if rate and rate.requests>0: delay=max(delay,rate.seconds/rate.requests)
                    last_request=time.monotonic()
                if not policy.can_fetch(AGENT,url): raise PermissionError("robots.txt prohibits this URL")
                time.sleep(max(0,delay-(time.monotonic()-last_request)))
                result=get_photo(opener,url,target)
                last_request=time.monotonic()
                state[url]=result;write_json(state_path,state)
            if result["status"]=="ready":
                records.append(r);total+=result["bytes"]
            else:
                unavailable.append({"url":url,**result})
            if i%10==0 or i==len(selected):
                print(f"GEAR {i}/{len(selected)} ready={len(records)} unavailable={len(unavailable)}",flush=True)
                report()
        except KeyboardInterrupt:
            stopped="Interrupted";report();raise SystemExit(130)
        except Exception as e:
            stopped=str(e)[:500];report();print("STOP:",stopped,flush=True);raise SystemExit(2)
    if not records: report();raise SystemExit("Brak dostępnych zdjęć.")
    if unavailable: output=partial
    result=report()
    pack=build_set("gear",records,root,output,args.part_mib*1024**2)
    result=report({"count":pack["count"],"bytes":pack["bytes"],"parts":len(pack["parts"]),"directory":str(output),"complete":not unavailable})
    write_json(output/"coverage-report.json",result)
    print(json.dumps({k:v for k,v in result.items() if k!="unavailable"},ensure_ascii=False,indent=2))
    print("RAPORT:",report_path)

if __name__=="__main__": main()
