#!/usr/bin/env python3
"""Build a metadata-only index. No image downloads, no access-control bypass."""
import argparse
import datetime as dt
import json
import re
import time
import urllib.parse as u
import urllib.request as req
import urllib.robotparser as rp
from pathlib import Path
from bs4 import BeautifulSoup

BASE = "https://www.ffxivcollection.com"
AGENT = "Patolusia-Index/1.0"
DICT = "https://raw.githubusercontent.com/Asvel/ffxiv-lodestone-item-id/master/lodestone-item-id.txt"
HASH = re.compile(r"/lodestone/playguide/db/item/([0-9a-f]{11})/?$")
SLUG = re.compile(r"/en/[^/]+/?$")
PHOTO = "/wp-content/uploads/images/"
FRONTIER = BASE + "/en/frontier-dress/"
KNOWN = {33659:"ec3c650a551",33660:"fbb0b24b821",33661:"67df5ceb262",33662:"20ffb95048d"}

# Verified Lodestone ↔ Teamcraft ID; upstream dictionary row 17470 is blank.
# https://ffxiv.consolegameswiki.com/wiki/Inferno_Jacket links both identities.
OVERRIDES = {"1a2a4866dba": 17470}

class UnmappedLodestone(ValueError):
    def __init__(self, value):
        self.hash=value
        super().__init__("Unmapped Lodestone ID: "+value)

def require(ok, msg):
    if not ok: raise ValueError(msg)

def canonical(value, base=BASE):
    p = u.urlsplit(u.urljoin(base, value))
    require(p.scheme == "https" and p.netloc == "www.ffxivcollection.com", "Unexpected source URL")
    return BASE + p.path

def get(url, maximum=8_000_000):
    request = req.Request(url, headers={"User-Agent": AGENT, "Accept":"text/html,text/plain"})
    with req.urlopen(request, timeout=25) as response:
        require(response.status == 200 and response.geturl().startswith(("https://www.ffxivcollection.com/","https://raw.githubusercontent.com/Asvel/ffxiv-lodestone-item-id/")), "Unexpected HTTP response")
        raw = response.read(maximum+1)
        require(len(raw)<=maximum,"Response too large")
        return raw.decode("utf-8-sig")

class Site:
    def __init__(self):
        self.robots = rp.RobotFileParser()
        raw = get(BASE+"/robots.txt")
        require("user-agent" in raw.lower(),"Invalid robots.txt")
        self.robots.parse(raw.splitlines())
        self.delay = max(3, self.robots.crawl_delay(AGENT) or 0, self.robots.crawl_delay("*") or 0)
        self.last = time.monotonic()
    def page(self, url):
        url = canonical(url)
        require(self.robots.can_fetch(AGENT,url), "Robots.txt disallows "+url)
        time.sleep(max(0,self.delay-(time.monotonic()-self.last)))
        try:
            return BeautifulSoup(get(url),"html.parser")
        finally:
            self.last = time.monotonic()

def dictionary(raw):
    rows = raw.splitlines()
    require(len(rows)>40000 and all(not x or re.fullmatch(r"[a-f0-9]{11}",x) for x in rows),"Invalid Lodestone dictionary")
    require(all(rows[i-1]==h for i,h in KNOWN.items()),"Lodestone indexing changed")
    result = {}
    for i,h in enumerate(rows,1):
        if h:
            require(h not in result, "Duplicate Lodestone hash")
            result[h]=i
    for h,i in OVERRIDES.items():
        require(h not in result or result[h]==i,"Override hash conflicts with upstream: "+h)
        require(not rows[i-1] or rows[i-1]==h,"Override ID conflicts with upstream: "+str(i))
        result[h]=i
    return result

def photo_url(img, url):
    try:
        value = canonical(img.get("src",""),url)
        return value if PHOTO in value else None
    except ValueError:
        return None

def catalog(page, url):
    found={}
    for img in page.find_all("img"):
        alt=img.get("alt","")
        if not alt.endswith("'s gearset image.") or not photo_url(img,url): continue
        name=alt.removesuffix("'s gearset image.")
        # Locate a link enclosing the image, or the nearest card with one unique matching link.
        for parent in [img,*img.parents]:
            candidates=set()
            links=[parent] if parent.name=="a" else parent.find_all("a",href=True)
            for a in links:
                try: dest=canonical(a.get("href",""),url)
                except ValueError: continue
                if SLUG.fullmatch(u.urlsplit(dest).path) and dest!=BASE+"/en/policy/" and (a.get_text(" ",strip=True)==name or img in a.descendants):
                    candidates.add(dest.rstrip("/")+"/")
            if len(candidates)==1:
                found[next(iter(candidates))]=name
                break
            if len(candidates)>1: break
    require(found,"No catalogue cards parsed")
    pages=set()
    for a in page.find_all("a",href=True):
        try: dest=canonical(a["href"],url)
        except ValueError: continue
        m=re.fullmatch(r"/en/page/(\d+)/?",u.urlsplit(dest).path)
        if m: pages.add(int(m[1]))
    return found, pages

def lodestone(a):
    p=u.urlsplit(a.get("href",""))
    if p.scheme!="https" or not p.hostname or not (p.hostname=="finalfantasyxiv.com" or p.hostname.endswith(".finalfantasyxiv.com")): return None
    m=HASH.search(p.path)
    return m[1] if m else None

def detail(page,url,name,ids):
    prefix=name+"'s gearset image"
    candidates=[]
    for img in page.find_all("img"):
        src=photo_url(img,url)
        alt=img.get("alt","")
        if src and alt.startswith(prefix) and re.search(r"-square(?:-[^/]+)?\.(?:jpg|jpeg|png|webp)$",src,re.I):
            candidates.append((src,alt))
    require(candidates,"No matching gearset photos: "+url)
    folder=candidates[0][0].rsplit("/",1)[0]+"/"
    shots=[]
    for src,alt in candidates:
        if not src.startswith(folder) or any(x["url"]==src for x in shots): continue
        shots.append({"url":src,"label":alt[len(prefix):].strip(". ") or "set"})
    members={}
    for a in page.find_all("a",href=True):
        h=lodestone(a)
        if not h: continue
        if h not in ids: raise UnmappedLodestone(h)
        icon=None
        # Only associate an icon inside a container with one distinct item link.
        for parent in a.parents:
            hashes={v for link in parent.find_all("a",href=True) if (v:=lodestone(link))}
            if hashes!={h}: break
            options={src for im in parent.find_all("img") if (src:=photo_url(im,url)) and src.startswith(folder) and src.endswith(".png") and "-square" not in src}
            if len(options)==1:
                icon=next(iter(options));break
            if len(options)>1: break
        members[h]={"id":ids[h],"lodestone":h,"icon":icon}
    require(members,"No Lodestone members: "+url)
    return {"name":name,"source":url,"shots":shots,"members":sorted(members.values(),key=lambda x:x["id"])}

def validate(index):
    require(index.get("schema")==1 and isinstance(index.get("sets"),dict),"Invalid index schema")
    expected={}
    for url,entry in index["sets"].items():
        require(canonical(url)==url and entry["source"]==url and entry["name"] and entry["shots"] and entry["members"],"Invalid set")
        for shot in entry["shots"]:
            require(canonical(shot["url"])==shot["url"] and PHOTO in shot["url"],"Invalid image URL")
        for member in entry["members"]:
            require(isinstance(member["id"],int) and member["id"]>0 and re.fullmatch(r"[a-f0-9]{11}",member["lodestone"]),"Invalid item")
            if member["icon"]: require(canonical(member["icon"])==member["icon"] and PHOTO in member["icon"],"Invalid icon")
            expected.setdefault(str(member["id"]),[]).append(url)
    require(index["items"]=={k:sorted(v) for k,v in expected.items()},"Invalid reverse index")
    return index

def write(path,data):
    path.parent.mkdir(parents=True,exist_ok=True)
    tmp=path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data,ensure_ascii=False,separators=(",",":"),sort_keys=True)+"\n",encoding="utf-8")
    tmp.replace(path)

def scan_batch(sets,state,site,ids,budget,new_only=True):
    """Advance exactly one bounded batch, stopping after the final pending detail."""
    page=int(state.get("page",1))
    pending=dict(state.get("pending",{}))
    unresolved=dict(state.get("unresolved",{}))
    cycle=int(state.get("cycle",0))
    if state.get("schema")!=2 and page==1 and pending and cycle>0:
        # Legacy state counted a cycle before its final pending details were drained.
        cycle-=1
    require(page>=1 and cycle>=0,"Invalid checkpoint")
    final_pending=page==1 and bool(pending)
    if new_only:
        pending={url:name for url,name in pending.items() if url not in sets or url in unresolved}
    used=0
    complete=final_pending and not pending
    changed=0
    while used<budget and not complete:
        if not pending:
            url=BASE+"/en/" if page==1 else BASE+f"/en/page/{page}/"
            cards,pages=catalog(site.page(url),url)
            used+=1
            pending={url:name for url,name in cards.items() if not new_only or url not in sets or url in unresolved}
            page=page+1 if any(n>page for n in pages) else 1
            if not pending:
                complete=page==1
                continue
        if used>=budget: break
        url,name=next(iter(pending.items()))
        source=site.page(url)
        used+=1
        try:
            entry=detail(source,url,name,ids)
        except UnmappedLodestone as exc:
            unresolved[url]={"name":name,"hash":exc.hash}
            print(f"::warning::Deferred {url}: {exc}",flush=True)
        else:
            unresolved.pop(url,None)
            if sets.get(url)!=entry:
                sets[url]=entry
                changed+=1
        del pending[url]
        print(f"{used}/{budget}: {name}",flush=True)
        if not pending and page==1:
            complete=True
    if complete:
        cycle+=1
        state["lastCompletedAt"]=dt.datetime.now(dt.timezone.utc).isoformat()
    state.update(schema=2,page=page,pending=pending,cycle=cycle,cycleComplete=complete,unresolved=unresolved)
    print(f"Batch: {used} requests, {changed} changed sets; next page {page}, pending {len(pending)}, cycle complete: {complete}",flush=True)
    return state

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--sample",action="store_true")
    p.add_argument("--new-only",action="store_true",help="Skip detail requests for indexed sets.")
    p.add_argument("--restart",action="store_true",help="Start a manual refresh from the first catalogue page.")
    p.add_argument("--budget",type=int,default=120)
    p.add_argument("--output",type=Path,required=True)
    p.add_argument("--state",type=Path,default=Path("ffxiv-tools/data/gear-index-state.json"))
    args=p.parse_args()
    require(1<=args.budget<=120,"Request budget outside 1–120")
    ids=dictionary(get(DICT))
    site=Site()
    previous=None
    if args.sample:
        cards,pages=catalog(site.page(BASE+"/en/"),BASE+"/en/")
        entry=detail(site.page(FRONTIER),FRONTIER,"Frontier Dress",ids)
        require({x["id"]:x["lodestone"] for x in entry["members"]}==KNOWN,"Frontier membership mismatch")
        require(len(entry["shots"])==4,"Frontier photos mismatch")
        sets={FRONTIER:entry}
        print(f"Sample: {len(cards)} catalogue cards, {len(entry['shots'])} photos, {len(entry['members'])} members; icons {sum(bool(x['icon']) for x in entry['members'])}")
    else:
        previous=validate(json.loads(args.output.read_text())) if args.output.exists() else None
        sets=dict(previous["sets"]) if previous else {}
        state=json.loads(args.state.read_text()) if args.state.exists() else {"page":1,"pending":{},"cycle":0}
        if args.restart:
            state.update(schema=2,page=1,pending={},cycleComplete=False)
        state=scan_batch(sets,state,site,ids,args.budget,args.new_only)
    items={}
    for url,entry in sets.items():
        for member in entry["members"]:items.setdefault(str(member["id"]),[]).append(url)
    index=validate({"schema":1,"updatedAt":dt.datetime.now(dt.timezone.utc).isoformat(),"sets":sets,"items":{k:sorted(v) for k,v in items.items()}})
    # Never advertise a new index merely because a scan checked unchanged data.
    if previous is None or previous["sets"]!=index["sets"] or previous["items"]!=index["items"]:
        write(args.output,index)
    else:
        print("Index unchanged; preserving published revision and timestamp.",flush=True)
    if not args.sample: write(args.state,state)
    print(f"PASS: {len(sets)} sets, {len(items)} unique item IDs")

if __name__=="__main__":
    main()
