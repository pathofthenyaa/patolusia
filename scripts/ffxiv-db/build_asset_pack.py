#!/usr/bin/env python3
"""Build a private image pack from local, authorized files. No downloads or publication."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import struct
import tempfile
from urllib.parse import quote, urlsplit, parse_qs

BASE = "https://v2.xivapi.com"
MAX_FILE = 32 * 1024**2
MAX_PACK = 1024**3
MAX_SET = 64*1024**3
MAX_PARTS = 128
KINDS = ("icons","maps","housing","gear","collections")

def key(url):
    u = urlsplit(url)
    if u.scheme != "https" or u.fragment or u.username or u.password or u.port is not None:
        raise ValueError("Unsupported image URL: " + url)
    path=quote(u.path,safe="/%:@!$&'()*+,;=-._~")
    # Match the browser's canonical HTTPS path for Unicode Gear photo names.
    if not u.query and u.netloc=="en.ff14housing.com" and re.fullmatch(r"/images/pic/[a-f0-9]{11}_img[12]\.jpg",path):
        return "housing","https://"+u.netloc+path
    if not u.query and u.netloc=="www.ffxivcollection.com" and path.startswith("/wp-content/uploads/images/") and re.search(r"\.(?:png|jpe?g|webp)$",path,re.I):
        return "gear","https://"+u.netloc+path
    if not u.query and u.netloc in ("ffxivcollect.com","www.ffxivcollect.com") and path.startswith("/images/") and re.search(r"\.(?:png|jpe?g|webp)$",path,re.I):
        return "collections","https://"+u.netloc+path
    if not u.query and u.netloc=="xivapi.com" and re.fullmatch(r"/i/\d{6}/\d{6}(?:_hr1)?\.png",path):
        return "collections","https://"+u.netloc+path
    if u.netloc != "v2.xivapi.com":
        raise ValueError("Unsupported image URL: " + url)
    if u.path == "/api/asset":
        q = parse_qs(u.query, strict_parsing=True)
        if set(q) == {"format", "path"} and q["format"] in (["png"],["webp"],["jpg"]) and len(q["path"]) == 1 and re.fullmatch(r"ui/icon/\d{6}/\d{6}(?:_hr1)?\.tex", q["path"][0]):
            return "icons", BASE + "/api/asset?format="+q["format"][0]+"&path=" + quote(q["path"][0], safe="")
    if re.fullmatch(r"/api/asset/map/[a-zA-Z0-9_-]+/[a-zA-Z0-9_-]+", u.path):
        if not u.query: return "maps", BASE + u.path
        q=parse_qs(u.query,strict_parsing=True)
        if set(q)=={"format"} and q["format"] in (["png"],["webp"],["jpg"]): return "maps", BASE+u.path+"?format="+q["format"][0]
    raise ValueError("Unsupported image URL: " + url)

def inventory(database):
    groups = {k:{} for k in KINDS}
    unsupported=set()
    def add(url):
        if not url: return
        if url.startswith("/") and not url.startswith("//"): url="https://ffxivcollect.com"+url
        try: kind,canonical=key(url)
        except ValueError:
            unsupported.add(url);return
        parsed=urlsplit(canonical)
        ext=Path(parsed.path).suffix.lower()
        if parsed.netloc=="v2.xivapi.com": ext="."+parse_qs(parsed.query).get("format",["png"])[0]
        groups[kind].setdefault(canonical,kind+"/"+hashlib.sha256(canonical.encode()).hexdigest()+(ext or ".png"))
    with sqlite3.connect(database.resolve().as_uri() + "?mode=ro", uri=True) as db:
        for (icon,) in db.execute("SELECT DISTINCT icon FROM item WHERE icon>0 UNION SELECT DISTINCT icon FROM event_item WHERE icon>0 ORDER BY 1"):
            for suffix in ("", "_hr1"):
                path = f"ui/icon/{icon//1000*1000:06d}/{icon:06d}{suffix}.tex"
                _, url = key(BASE + "/api/asset?format=png&path=" + quote(path, safe=""))
                groups["icons"][url] = f"icons/{icon:06d}{suffix}.png"
        for (payload,) in db.execute("SELECT payload FROM finder_location WHERE namespace='maps' ORDER BY id"):
            url = json.loads(payload).get("image")
            if not url: continue
            try: _, canonical = key(url)
            except ValueError:
                unsupported.add(url);continue
            parsed=urlsplit(canonical)
            fmt=parse_qs(parsed.query).get("format",["png"])[0]
            groups["maps"][canonical] = "maps/" + parsed.path.split("/api/asset/map/")[1] + "."+fmt
        for icon in (58,59,67,86):
            path=f"ui/icon/000000/{icon:06d}.tex"
            _,url=key(BASE+"/api/asset?format=png&path="+quote(path,safe=""))
            groups["icons"][url]=f"icons/{icon:06d}.png"
        for (h,) in db.execute("SELECT DISTINCT photo_hash FROM housing_item WHERE photo_hash IS NOT NULL"):
            for n in (1,2): add(f"https://en.ff14housing.com/images/pic/{h}_img{n}.jpg")
        for (payload,) in db.execute("SELECT payload FROM gear_set ORDER BY id"):
            row=json.loads(payload)
            for shot in row.get("shots",[]): add(shot.get("url"))
            for member in row.get("members",[]): add(member.get("icon"))
        for (payload,) in db.execute("SELECT payload FROM external_record WHERE source LIKE 'collect-%' ORDER BY source,source_key"):
            row=json.loads(payload)
            add(row.get("icon"));add(row.get("image"))
    return {**{k:[{"url":u,"file":p} for u,p in sorted(v.items())] for k,v in groups.items()},"unsupported":sorted(unsupported)}

def image_mime(data):
    if len(data)>=24 and data.startswith(b"\x89PNG\r\n\x1a\n"): return "image/png"
    if len(data)>=4 and data.startswith(b"\xff\xd8") and data.endswith(b"\xff\xd9"): return "image/jpeg"
    if len(data)>=12 and data[:4]==b"RIFF" and data[8:12]==b"WEBP": return "image/webp"
    raise ValueError("Unsupported image bytes")

def build(kind, records, root, output, part=None, expected=None):
    if kind not in KINDS or not 0<len(records)<=100000: raise ValueError("Invalid pack")
    root=root.resolve(); entries=[]; seen=set(); total=0
    # Spool each validated image once, avoiding an in-memory copy of the complete pack.
    with tempfile.TemporaryFile() as spool:
        for record in records:
            category,url=key(record["url"])
            path=(root/record["file"]).resolve()
            if category!=kind or url in seen or not path.is_relative_to(root) or not path.is_file():
                raise ValueError("Invalid or missing image: "+str(path))
            size=path.stat().st_size
            if not 0<size<=MAX_FILE or total+size>MAX_PACK: raise ValueError("Pack size limit exceeded")
            data=path.read_bytes()
            if len(data)!=size: raise ValueError("Image changed during import")
            entries.append({"url":url,"size":size,"sha256":hashlib.sha256(data).hexdigest(),"mime":image_mime(data)})
            spool.write(data);seen.add(url);total+=size
        if expected is not None and entries!=expected: raise ValueError("Source images changed after set inventory")
        doc={"schema":2 if part else 1,"kind":kind,"entries":entries}
        if part: doc["part"]=part
        header=json.dumps(doc,separators=(",",":"),ensure_ascii=True).encode()
        if len(header)>16*1024**2: raise ValueError("Pack manifest too large")
        import shutil
        # A partial output must never look like a finished pack.
        with tempfile.NamedTemporaryFile(dir=output.parent,prefix=".ffpack-",delete=False) as tmp:
            stage=Path(tmp.name)
            try:
                tmp.write(struct.pack("<I",len(header)));tmp.write(header);spool.seek(0);shutil.copyfileobj(spool,tmp)
                tmp.flush()
                if output.exists(): raise FileExistsError(output)
                tmp.close();stage.replace(output)
            finally: stage.unlink(missing_ok=True)
    return {"kind":kind,"count":len(entries),"bytes":total,"version":hashlib.sha256(header).hexdigest()}

def build_set(kind, records, root, output, part_limit=256*1024**2):
    """Split one complete category into atomic, jointly verifiable parts."""
    if kind not in KINDS or not 0<len(records)<=100000 or not 0<part_limit<=MAX_PACK:
        raise ValueError("Invalid pack set")
    root=root.resolve(); output=output.resolve()
    if output.exists(): raise FileExistsError(output)
    batches=[]; batch=[]; entries=[]; all_entries=[]; seen=set(); batch_bytes=0; total=0
    for record in records:
        category,url=key(record["url"])
        path=(root/record["file"]).resolve()
        if category!=kind or url in seen or not path.is_relative_to(root) or not path.is_file():
            raise ValueError("Invalid or missing image: "+str(path))
        size=path.stat().st_size
        if not 0<size<=min(MAX_FILE,part_limit) or total+size>MAX_SET: raise ValueError("Set size limit exceeded")
        data=path.read_bytes()
        if len(data)!=size: raise ValueError("Image changed during inventory")
        if batch and batch_bytes+size>part_limit:
            batches.append((batch,entries));batch=[];entries=[];batch_bytes=0
        entry={"url":url,"size":size,"sha256":hashlib.sha256(data).hexdigest(),"mime":image_mime(data)}
        batch.append(record);entries.append(entry);all_entries.append(entry)
        seen.add(url);batch_bytes+=size;total+=size
    if batch: batches.append((batch,entries))
    if len(batches)>MAX_PARTS: raise ValueError("Too many parts; choose a larger part size")
    # Canonical field order is shared with inspectAssetSet in the browser.
    fingerprint=hashlib.sha256(json.dumps({"kind":kind,"entries":all_entries},separators=(",",":"),ensure_ascii=True).encode()).hexdigest()
    import shutil
    stage=Path(tempfile.mkdtemp(prefix=".ffpack-set-",dir=output.parent))
    try:
        count=len(batches);reports=[]
        for i,(records,expected) in enumerate(batches,1):
            part={"setId":fingerprint,"index":i,"count":count} if count>1 else None
            name=f"{kind}-{i:03d}-of-{count:03d}.ffpack"
            result=build(kind,records,root,stage/name,part=part,expected=expected)
            reports.append({"file":name,**result})
        report={"kind":kind,"version":fingerprint if count>1 else reports[0]["version"],"count":len(all_entries),"bytes":total,"parts":reports}
        (stage/"set-report.json").write_text(json.dumps(report,indent=2),encoding="utf-8")
        if output.exists(): raise FileExistsError(output)
        stage.rename(output)
        return report
    finally:
        if stage.exists(): shutil.rmtree(stage)

def main():
    parser=argparse.ArgumentParser()
    sub=parser.add_subparsers(dest="cmd",required=True)
    p=sub.add_parser("inventory");p.add_argument("database",type=Path);p.add_argument("output",type=Path)
    p=sub.add_parser("summary");p.add_argument("database",type=Path);p.add_argument("output",type=Path)
    p=sub.add_parser("build");p.add_argument("kind",choices=KINDS);p.add_argument("inventory",type=Path);p.add_argument("root",type=Path);p.add_argument("output",type=Path)
    p=sub.add_parser("build-set");p.add_argument("kind",choices=KINDS);p.add_argument("inventory",type=Path);p.add_argument("root",type=Path);p.add_argument("output",type=Path);p.add_argument("--part-mib",type=int,default=256,choices=range(1,1025),metavar="1..1024")
    args=parser.parse_args()
    if args.cmd=="inventory":
        with args.output.open("x",encoding="utf-8") as f: json.dump(inventory(args.database),f,indent=2)
    elif args.cmd=="summary":
        data=inventory(args.database)
        from collections import Counter
        report={"candidateCounts":{k:len(data[k]) for k in KINDS},"unsupportedCount":len(data["unsupported"]),"unsupportedHosts":dict(Counter(urlsplit(u).hostname or "(invalid)" for u in data["unsupported"])),"unsupportedPatterns":dict(Counter((urlsplit(u).hostname or "(invalid)") + " " + ("/api/asset" if urlsplit(u).path=="/api/asset" else "/api/asset/map/…" if urlsplit(u).path.startswith("/api/asset/map/") else "(other)") + " params="+",".join(sorted(parse_qs(urlsplit(u).query))) for u in data["unsupported"])),"containsGameAssets":False}
        with args.output.open("x",encoding="utf-8") as f: json.dump(report,f,indent=2)
        print(json.dumps(report,indent=2))
    elif args.cmd=="build-set":
        print(json.dumps(build_set(args.kind,json.loads(args.inventory.read_text())[args.kind],args.root,args.output,args.part_mib*1024**2)))
    else:
        print(json.dumps(build(args.kind,json.loads(args.inventory.read_text())[args.kind],args.root,args.output)))

if __name__=="__main__": main()
