#!/usr/bin/env python3
"""Build a private, reproducible relational core from an acquired snapshot.
No network access or publication. Unmapped relationships are recorded, not guessed.
"""
import argparse
import csv
import hashlib
import json
from pathlib import Path
import sqlite3
import tempfile
import unicodedata
from acquire import verify, digest

SCHEMA = """
PRAGMA foreign_keys=ON;
PRAGMA user_version=12;
CREATE TABLE metadata(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE source_file(source TEXT NOT NULL,path TEXT NOT NULL,sha256 TEXT NOT NULL,bytes INTEGER NOT NULL,PRIMARY KEY(source,path));
CREATE TABLE item(id INTEGER PRIMARY KEY,name TEXT NOT NULL,description TEXT NOT NULL,icon INTEGER NOT NULL,equip_level INTEGER NOT NULL,item_level INTEGER NOT NULL,category_id INTEGER NOT NULL,job_category_id INTEGER NOT NULL,slot_id INTEGER NOT NULL,untradable INTEGER NOT NULL,dye_count INTEGER NOT NULL DEFAULT 0 CHECK(dye_count>=0));
CREATE INDEX item_name ON item(name COLLATE NOCASE);
CREATE INDEX item_category ON item(category_id,equip_level);
CREATE TABLE market_item(item_id INTEGER PRIMARY KEY REFERENCES item(id),search_category_id INTEGER NOT NULL,folded_name TEXT NOT NULL);
CREATE INDEX market_item_category ON market_item(search_category_id,item_id);
CREATE TABLE housing_item(item_id INTEGER PRIMARY KEY REFERENCES item(id),search_category_id INTEGER NOT NULL,dye_count INTEGER NOT NULL CHECK(dye_count>=0),photo_hash TEXT);
CREATE TABLE job(id INTEGER PRIMARY KEY,name TEXT NOT NULL,abbreviation TEXT NOT NULL);
CREATE TABLE item_job(item_id INTEGER NOT NULL REFERENCES item(id),job_id INTEGER NOT NULL REFERENCES job(id),PRIMARY KEY(item_id,job_id));
CREATE TABLE recipe(id INTEGER PRIMARY KEY,result_item_id INTEGER REFERENCES item(id),amount INTEGER NOT NULL,craft_type_id INTEGER NOT NULL,level INTEGER NOT NULL,book_id INTEGER NOT NULL);
CREATE INDEX recipe_result ON recipe(result_item_id);
CREATE TABLE recipe_ingredient(recipe_id INTEGER NOT NULL REFERENCES recipe(id),slot INTEGER NOT NULL,item_id INTEGER REFERENCES item(id),amount INTEGER NOT NULL CHECK(amount>0),PRIMARY KEY(recipe_id,slot));
CREATE INDEX ingredient_item ON recipe_ingredient(item_id);
CREATE TABLE territory(id INTEGER PRIMARY KEY,name TEXT NOT NULL,place_id INTEGER NOT NULL,map_id INTEGER NOT NULL,expansion_id INTEGER NOT NULL);
CREATE TABLE duty(id INTEGER PRIMARY KEY,name TEXT NOT NULL,territory_id INTEGER REFERENCES territory(id),level INTEGER NOT NULL,item_level INTEGER NOT NULL,content_type_id INTEGER NOT NULL,expansion_id INTEGER NOT NULL);
CREATE INDEX duty_name ON duty(name COLLATE NOCASE);
CREATE TABLE armoire(id INTEGER PRIMARY KEY,item_id INTEGER REFERENCES item(id),category_id INTEGER NOT NULL,subcategory_id INTEGER NOT NULL);
CREATE INDEX armoire_item ON armoire(item_id);
CREATE TABLE blue_spell(id INTEGER PRIMARY KEY,action_id INTEGER NOT NULL,number INTEGER,name TEXT NOT NULL,rank INTEGER NOT NULL,description TEXT NOT NULL);
CREATE UNIQUE INDEX blue_spell_number ON blue_spell(number) WHERE number>0;
CREATE TABLE marketable(item_id INTEGER PRIMARY KEY REFERENCES item(id));
CREATE TABLE external_record(source TEXT NOT NULL,source_key TEXT NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(source,source_key));
CREATE TABLE unresolved(source TEXT NOT NULL,row_key TEXT NOT NULL,field TEXT NOT NULL,target TEXT NOT NULL,target_id TEXT NOT NULL,PRIMARY KEY(source,row_key,field,target,target_id));
"""
def rows(root, name):
    with (root / "game" / "csv" / "en" / (name+".csv")).open(encoding="utf-8-sig", newline="") as f:
        reader=csv.DictReader(f)
        if not reader.fieldnames or "#" not in reader.fieldnames:
            raise ValueError("unexpected CSV schema: "+name)
        for r in reader:
            if None in r or any(v is None for v in r.values()):
                raise ValueError("invalid CSV row: "+name)
            yield r

def num(r,k):
    return int(r[k] or 0)

def index(root,name):
    return {num(r,"#"):r for r in rows(root,name)}


HOUSING_CATEGORIES = frozenset((57,77,78,79,80,76,73,74,75,65,66,67,68,69,70,71,72,95,82,64))

def import_housing(db, root, items):
    raw=(root/"lodestone"/"lodestone-item-id.txt").read_text(encoding="utf-8-sig")
    hashes=raw.split("\n")
    if hashes[-1]=="": hashes.pop()
    if len(hashes)<10000 or any(h and (len(h)!=11 or any(c not in "0123456789abcdef" for c in h)) for h in hashes):
        raise ValueError("invalid Lodestone item dictionary")
    if hashes[6517]!="cd1496f3220" or hashes[41832]!="b24a70595b2":
        raise ValueError("Lodestone item dictionary indexing mismatch")
    for k,r in items.items():
        category=num(r,"ItemUICategory")
        search=num(r,"ItemSearchCategory")
        if k<=0 or not r["Name"] or (category not in HOUSING_CATEGORIES and search!=68):
            continue
        dye=num(r,"DyeCount")
        photo=(hashes[k-1] or None) if k<=len(hashes) else None
        db.execute("INSERT INTO housing_item VALUES (?,?,?,?)",(k,search,dye,photo))

def import_supplemental(db, root, items, territories, unresolved, ref):
    """Relational adapters for game tables and existing curated module data."""
    db.executescript("""
    PRAGMA foreign_keys=ON;
    CREATE TABLE map(id INTEGER PRIMARY KEY,territory_id INTEGER REFERENCES territory(id),place_id INTEGER NOT NULL,scale INTEGER NOT NULL,offset_x INTEGER NOT NULL,offset_y INTEGER NOT NULL,asset_key TEXT NOT NULL);
    CREATE TABLE fate(id INTEGER PRIMARY KEY,name TEXT NOT NULL,description TEXT NOT NULL,level INTEGER NOT NULL);
    CREATE TABLE vista(id INTEGER PRIMARY KEY,name TEXT NOT NULL,place_id INTEGER NOT NULL,description TEXT NOT NULL,emote_id INTEGER NOT NULL,start_et INTEGER NOT NULL,end_et INTEGER NOT NULL,weather_id INTEGER NOT NULL);
    CREATE TABLE vista_hint(vista_id INTEGER PRIMARY KEY REFERENCES vista(id),expansion TEXT NOT NULL,number INTEGER NOT NULL,x REAL,y REAL,payload TEXT NOT NULL);
    CREATE TABLE monster(id INTEGER PRIMARY KEY,name TEXT NOT NULL);
    CREATE TABLE hunt_entry(id TEXT PRIMARY KEY,monster_id INTEGER REFERENCES monster(id),map_id INTEGER REFERENCES map(id),expansion TEXT NOT NULL,stage INTEGER NOT NULL,payload TEXT NOT NULL);
    CREATE TABLE hunt_point(entry_id TEXT NOT NULL REFERENCES hunt_entry(id),ordinal INTEGER NOT NULL,x REAL,y REAL,z REAL,payload TEXT NOT NULL,PRIMARY KEY(entry_id,ordinal));
    CREATE TABLE gathering_node(id INTEGER PRIMARY KEY,kind TEXT NOT NULL,level INTEGER NOT NULL,zone TEXT NOT NULL,x REAL,y REAL,payload TEXT NOT NULL);
    CREATE TABLE event_item(id INTEGER PRIMARY KEY,name TEXT NOT NULL,icon INTEGER NOT NULL,quest_id INTEGER NOT NULL);
    CREATE TABLE gathering_item_display(source_item_id INTEGER PRIMARY KEY,item_id INTEGER REFERENCES item(id),event_item_id INTEGER REFERENCES event_item(id),name TEXT NOT NULL,market INTEGER NOT NULL,icon TEXT NOT NULL,CHECK(item_id IS NULL OR event_item_id IS NULL));
    CREATE TABLE gathering_node_item(node_id INTEGER NOT NULL REFERENCES gathering_node(id),item_id INTEGER REFERENCES item(id),event_item_id INTEGER REFERENCES event_item(id),source_item_id INTEGER NOT NULL,hidden INTEGER NOT NULL,ordinal INTEGER NOT NULL,CHECK(item_id IS NULL OR event_item_id IS NULL),PRIMARY KEY(node_id,source_item_id,hidden),UNIQUE(node_id,hidden,ordinal));
    CREATE INDEX gathering_item_lookup ON gathering_node_item(item_id);
    CREATE TABLE treasure_map(item_id INTEGER PRIMARY KEY REFERENCES item(id),party INTEGER NOT NULL,display_name TEXT);
    CREATE TABLE treasure_map_display(map_id INTEGER PRIMARY KEY REFERENCES map(id),name TEXT NOT NULL,image TEXT NOT NULL,size_factor INTEGER NOT NULL,offset_x INTEGER NOT NULL,offset_y INTEGER NOT NULL,place_id INTEGER NOT NULL,territory_id INTEGER NOT NULL,region_id INTEGER NOT NULL,ordinal INTEGER NOT NULL UNIQUE);
    CREATE TABLE treasure_reward_name(item_id INTEGER PRIMARY KEY REFERENCES item(id),name TEXT NOT NULL,in_catalogue INTEGER NOT NULL,in_dungeons INTEGER NOT NULL);
    CREATE TABLE treasure_reward(map_item_id INTEGER NOT NULL REFERENCES treasure_map(item_id),item_id INTEGER REFERENCES item(id),source_item_id INTEGER NOT NULL,ordinal INTEGER NOT NULL,PRIMARY KEY(map_item_id,source_item_id),UNIQUE(map_item_id,ordinal));
    CREATE TABLE treasure_spot(id TEXT PRIMARY KEY,item_id INTEGER REFERENCES item(id),map_id INTEGER REFERENCES map(id),x REAL,y REAL,z REAL,payload TEXT NOT NULL);
    CREATE TABLE treasure_dungeon(id INTEGER PRIMARY KEY,name TEXT NOT NULL,level INTEGER NOT NULL,expansion TEXT NOT NULL,mechanic TEXT NOT NULL,ordinal INTEGER NOT NULL UNIQUE);
    CREATE TABLE treasure_dungeon_item(dungeon_id INTEGER NOT NULL REFERENCES treasure_dungeon(id),kind TEXT NOT NULL,item_id INTEGER REFERENCES item(id),source_item_id INTEGER NOT NULL,ordinal INTEGER NOT NULL,PRIMARY KEY(dungeon_id,kind,source_item_id),UNIQUE(dungeon_id,kind,ordinal));
    CREATE TABLE gear_set(id TEXT PRIMARY KEY,name TEXT NOT NULL,payload TEXT NOT NULL);
    CREATE TABLE gear_set_item(set_id TEXT NOT NULL REFERENCES gear_set(id),item_id INTEGER REFERENCES item(id),source_item_id INTEGER NOT NULL,ordinal INTEGER NOT NULL,PRIMARY KEY(set_id,source_item_id),UNIQUE(source_item_id,ordinal));
    CREATE INDEX gear_item_lookup ON gear_set_item(item_id);
    CREATE TABLE duty_catalogue(id INTEGER PRIMARY KEY,duty_id INTEGER REFERENCES duty(id),name TEXT NOT NULL,type TEXT NOT NULL,expansion TEXT,level INTEGER NOT NULL,payload TEXT NOT NULL);
    CREATE TABLE duty_item_display(source_item_id INTEGER PRIMARY KEY,item_id INTEGER REFERENCES item(id),name TEXT,icon TEXT,category TEXT NOT NULL);
    CREATE TABLE duty_reward(catalogue_id INTEGER NOT NULL REFERENCES duty_catalogue(id),item_id INTEGER REFERENCES item(id),source_item_id INTEGER NOT NULL,ordinal INTEGER NOT NULL,PRIMARY KEY(catalogue_id,source_item_id),UNIQUE(catalogue_id,ordinal));
    CREATE INDEX duty_reward_item ON duty_reward(item_id);
    CREATE TABLE duty_details(catalogue_id INTEGER PRIMARY KEY REFERENCES duty_catalogue(id),payload TEXT NOT NULL);
    CREATE TABLE local_source_metadata(path TEXT PRIMARY KEY,payload TEXT NOT NULL);
    CREATE TABLE fate_location(fate_id INTEGER PRIMARY KEY REFERENCES fate(id),zone TEXT);
    """)
    def dump(v): return json.dumps(v,ensure_ascii=False,separators=(",",":"))
    def local(path): return json.loads((root/"patolusia"/path).read_text(encoding="utf-8"))
    def meta(path,d,exclude):
        db.execute("INSERT INTO local_source_metadata VALUES (?,?)",(path,dump({k:v for k,v in d.items() if k not in exclude})))
    def payload(r,exclude): return dump({k:v for k,v in r.items() if k not in exclude})
    def require_unique(values, label):
        if len(set(values))!=len(values): raise ValueError("duplicate IDs: "+label)
    maps=index(root,"Map")
    for k,r in maps.items():
        db.execute("INSERT INTO map VALUES (?,?,?,?,?,?,?)",(k,ref("Map",k,"TerritoryType","TerritoryType",num(r,"TerritoryType"),territories),num(r,"PlaceName"),num(r,"SizeFactor"),num(r,"OffsetX"),num(r,"OffsetY"),r["Id"]))
    fates=index(root,"Fate")
    db.executemany("INSERT INTO fate VALUES (?,?,?,?)",[(k,r["Name"].strip(),r["Description"],num(r,"ClassJobLevel")) for k,r in fates.items()])
    vistas=index(root,"Adventure")
    db.executemany("INSERT INTO vista VALUES (?,?,?,?,?,?,?,?)",[(k,r["Name"],num(r,"PlaceName"),r["Description"],num(r,"Emote"),num(r,"MinTime"),num(r,"MaxTime"),num(r,"Weather")) for k,r in vistas.items()])
    monsters=index(root,"BNpcName")
    db.executemany("INSERT INTO monster VALUES (?,?)",[(k,r["Singular"]) for k,r in monsters.items()])
    path="data/ffxiv-vistas.json"
    d=local(path)
    meta(path,d,{"groups"})
    for group,entries in d["groups"].items():
        for r in entries:
            k=int(r["id"])
            if k not in vistas:
                unresolved(path,k,"id","Adventure",k)
                continue
            db.execute("INSERT INTO vista_hint VALUES (?,?,?,?,?,?)",(k,group,r["n"],r.get("x"),r.get("y"),payload(r,{"id","n","x","y"})))
    path="data/ffxiv-hunts.json"
    d=local(path)
    meta(path,d,{"entries"})
    for ordinal,r in enumerate(d["entries"]):
        k=str(r["id"])
        extra={key:value for key,value in r.items() if key not in {"id","nameId","mapId","expansion","stage","points"}}
        extra["_sourceOrdinal"]=ordinal
        db.execute("INSERT INTO hunt_entry VALUES (?,?,?,?,?,?)",(k,ref(path,k,"nameId","BNpcName",r["nameId"],monsters),ref(path,k,"mapId","Map",r["mapId"],maps),r["expansion"],r["stage"],dump(extra)))
        for i,p in enumerate(r["points"]):
            db.execute("INSERT INTO hunt_point VALUES (?,?,?,?,?,?)",(k,i,p.get("x"),p.get("y"),p.get("z"),payload(p,{"x","y","z"})))
    event_items=index(root,"EventItem")
    db.executemany("INSERT INTO event_item VALUES (?,?,?,?)",[(k,r["Name"],num(r,"Icon"),num(r,"Quest")) for k,r in event_items.items()])
    path="data/ffxiv-gathering.json"
    d=local(path)
    meta(path,d,{"nodes","items"})
    for key,r in d.get("items",{}).items():
        v=int(key)
        item_id,event_id=(None,v) if v in event_items and v not in items else (ref(path,key,"display","Item",v,items),None)
        db.execute("INSERT INTO gathering_item_display VALUES (?,?,?,?,?,?)",(v,item_id,event_id,r["name"],int(r["market"]),r["icon"]))
    for ordinal,r in enumerate(d["nodes"]):
        k=int(r["id"])
        extra={key:value for key,value in r.items() if key not in {"id","kind","level","zone","x","y","items","hiddenItems"}}
        extra["_sourceOrdinal"]=ordinal
        db.execute("INSERT INTO gathering_node VALUES (?,?,?,?,?,?,?)",(k,r["kind"],r["level"],r["zone"],r.get("x"),r.get("y"),dump(extra)))
        for hidden,key in [(0,"items"),(1,"hiddenItems")]:
            for position,v in enumerate(dict.fromkeys(r.get(key,[]))):
                item_id,event_id=(None,v) if v in event_items and v not in items else (ref(path,k,key,"Item",v,items),None)
                db.execute("INSERT INTO gathering_node_item VALUES (?,?,?,?,?,?)",(k,item_id,event_id,v,hidden,position))
    path="ffxiv-tools/data/fates.json"
    d=local(path)
    meta(path,d,{"rows"})
    for r in d["rows"]:
        k=int(r["id"])
        if k not in fates:
            unresolved(path,k,"id","Fate",k)
            continue
        db.execute("INSERT INTO fate_location VALUES (?,?)",(k,r["zone"]))
    path="ffxiv-tools/data/treasure-catalogue.json"
    d=local(path)
    catalogue=d
    meta(path,d,{"items","maps","rows","rewardNames"})
    for key,r in d["items"].items():
        k=int(key)
        if k not in items:
            unresolved(path,k,"id","Item",k)
            continue
        db.execute("INSERT INTO treasure_map VALUES (?,?,?)",(k,r["party"],r.get("name")))
        for ordinal,v in enumerate(dict.fromkeys(r["loot"])):
            db.execute("INSERT INTO treasure_reward VALUES (?,?,?,?)",(k,ref(path,k,"loot","Item",v,items),v,ordinal))
    path="ffxiv-tools/data/treasure-index.json"
    d=local(path)
    meta(path,d,{"spots","maps"})
    for ordinal,r in enumerate(d.get("maps",[])):
        k=r["id"]
        display=catalogue["maps"][str(k)]
        if display["image"]!=r["image"] or display["size"]!=r["sizeFactor"]:
            raise ValueError("treasure map catalogues disagree: "+str(k))
        db.execute("INSERT INTO treasure_map_display VALUES (?,?,?,?,?,?,?,?,?,?)",(k,display["name"],r["image"],r["sizeFactor"],r["offsetX"],r["offsetY"],r["placeNameId"],r["territoryId"],r["regionId"],ordinal))
    projected=[]
    for ordinal,r in enumerate(d["spots"]):
        k=str(r["id"])
        c=r["coords"]
        extra={key:value for key,value in r.items() if key not in {"id","item","map","coords"}}
        extra["_sourceOrdinal"]=ordinal
        db.execute("INSERT INTO treasure_spot VALUES (?,?,?,?,?,?,?)",(k,ref(path,k,"item","Item",r["item"],items),ref(path,k,"map","Map",r["map"],maps),c.get("x"),c.get("y"),c.get("z"),dump(extra)))
        if "rawCoords" in r:
            projected.append({"id":k,"item":r["item"],"map":r["map"],"x":c["x"],"y":c["y"],"rawX":r["rawCoords"]["x"],"rawY":r["rawCoords"]["y"]})
    if "rows" in catalogue and catalogue["rows"]!=projected:
        raise ValueError("treasure spot catalogues disagree")
    path="ffxiv-tools/data/treasure-dungeons.json"
    d=local(path)
    meta(path,d,{"dungeons","rewardNames"})
    cat_names=catalogue.get("rewardNames",{})
    dungeon_names=d.get("rewardNames",{})
    for key in sorted(set(cat_names)|set(dungeon_names),key=int):
        if key in cat_names and key in dungeon_names and cat_names[key]!=dungeon_names[key]:
            raise ValueError("treasure reward names disagree: "+key)
        v=int(key)
        if v not in items:
            unresolved(path,key,"rewardNames","Item",v)
            continue
        db.execute("INSERT INTO treasure_reward_name VALUES (?,?,?,?)",(v,cat_names.get(key,dungeon_names.get(key)),int(key in cat_names),int(key in dungeon_names)))
    for ordinal,r in enumerate(d["dungeons"]):
        k=r["id"]
        db.execute("INSERT INTO treasure_dungeon VALUES (?,?,?,?,?,?)",(k,r["name"],r["level"],r["expansion"],r["mechanic"],ordinal))
        for field in ("possible","guaranteed","loot"):
            for position,v in enumerate(dict.fromkeys(r[field])):
                db.execute("INSERT INTO treasure_dungeon_item VALUES (?,?,?,?,?)",(k,field,ref(path,k,field,"Item",v,items),v,position))
    path="ffxiv-tools/data/gear-index.json"
    d=local(path)
    meta(path,d,{"items","sets"})
    for k,r in d["sets"].items():
        db.execute("INSERT INTO gear_set VALUES (?,?,?)",(k,r["name"],payload(r,{"name"})))
    for key,sets in d["items"].items():
        v=int(key)
        for ordinal,k in enumerate(dict.fromkeys(sets)):
            if k not in d["sets"]:
                unresolved(path,key,"set","gear_set",k)
                continue
            db.execute("INSERT INTO gear_set_item VALUES (?,?,?,?)",(k,ref(path,k,"item","Item",v,items),v,ordinal))
    path="ffxiv-tools/data/duty-catalogue.json"
    d=local(path)
    meta(path,d,{"rows","items","details"})
    duties=dict(db.execute("SELECT id,name FROM duty"))
    # ID + name guard: only link matching CFC IDs, never join by name alone.
    import unicodedata
    import re
    import html
    instance_content=index(root,"InstanceContent")
    def norm(s):
        s=html.unescape(re.sub(r"<[^>]*>","",s)).replace("*","")
        return "".join(c for c in unicodedata.normalize("NFKC",s).casefold().removeprefix("the ") if c.isalnum())
    for key,r in d.get("items",{}).items():
        v=int(key)
        db.execute("INSERT INTO duty_item_display VALUES (?,?,?,?,?)",(v,ref(path,key,"display","Item",v,items),r["name"],r["icon"],r["category"]))
    ids=set()
    for ordinal,r in enumerate(d["rows"]):
        k=r["id"]
        ids.add(k)
        candidates={k,num(instance_content[k],"ContentFinderCondition") if k in instance_content else -1}
        matches={v for v in candidates if v in duties and norm(duties[v])==norm(r["name"])}
        target=next(iter(matches)) if len(matches)==1 else None
        if len(matches)>1: unresolved(path,k,"id","ambiguous duty",",".join(map(str,sorted(matches))))
        extra={key:value for key,value in r.items() if key not in {"id","name","type","expansion","level","loot"}}
        extra["_sourceOrdinal"]=ordinal
        db.execute("INSERT INTO duty_catalogue VALUES (?,?,?,?,?,?,?)",(k,target,r["name"],r["type"],r.get("expansion"),r["level"],dump(extra)))
        for position,v in enumerate(dict.fromkeys(r["loot"])):
            db.execute("INSERT INTO duty_reward VALUES (?,?,?,?)",(k,ref(path,k,"loot","Item",v,items),v,position))
    for key,r in d["details"].items():
        k=int(key)
        if k not in ids:
            unresolved(path,k,"details","duty_catalogue",k)
            continue
        db.execute("INSERT INTO duty_details VALUES (?,?)",(k,dump(r)))
    return ("map","fate","vista","vista_hint","monster","hunt_entry","hunt_point","gathering_node","event_item","gathering_item_display","gathering_node_item","treasure_map","treasure_map_display","treasure_reward_name","treasure_reward","treasure_spot","treasure_dungeon","treasure_dungeon_item","gear_set","gear_set_item","duty_catalogue","duty_item_display","duty_reward","duty_details","local_source_metadata","fate_location")


def import_acquisition(db, root, items, unresolved, ref):
    """Import typed acquisition relations from the pinned Teamcraft snapshot.
    Source IDs are not assumed to be interchangeable across catalogues.
    """
    db.executescript("""
    PRAGMA foreign_keys=ON;
    CREATE TABLE item_ui_category(id INTEGER PRIMARY KEY,name TEXT NOT NULL,icon INTEGER NOT NULL);
    CREATE TABLE item_acquisition(source TEXT NOT NULL,source_item_id INTEGER NOT NULL,ordinal INTEGER NOT NULL,item_id INTEGER REFERENCES item(id),source_target_id TEXT,payload TEXT NOT NULL,PRIMARY KEY(source,source_item_id,ordinal));
    CREATE INDEX acquisition_item ON item_acquisition(item_id,source);
    CREATE TABLE fishing_spot(id INTEGER PRIMARY KEY,map_id INTEGER REFERENCES map(id),place_id INTEGER,zone_id INTEGER,level INTEGER NOT NULL,x REAL,y REAL,payload TEXT NOT NULL);
    CREATE TABLE fishing_spot_item(spot_id INTEGER NOT NULL REFERENCES fishing_spot(id),source_item_id INTEGER NOT NULL,item_id INTEGER REFERENCES item(id),PRIMARY KEY(spot_id,source_item_id));
    CREATE INDEX fishing_spot_item_lookup ON fishing_spot_item(item_id);
    CREATE TABLE source_npc(id INTEGER PRIMARY KEY,name TEXT NOT NULL,payload TEXT NOT NULL);
    CREATE TABLE shop(type TEXT NOT NULL,id INTEGER NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(type,id));
    CREATE TABLE shop_npc(shop_type TEXT NOT NULL,shop_id INTEGER NOT NULL,source_npc_id INTEGER NOT NULL,npc_id INTEGER REFERENCES source_npc(id),PRIMARY KEY(shop_type,shop_id,source_npc_id),FOREIGN KEY(shop_type,shop_id) REFERENCES shop(type,id));
    CREATE TABLE shop_trade(shop_type TEXT NOT NULL,shop_id INTEGER NOT NULL,ordinal INTEGER NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(shop_type,shop_id,ordinal),FOREIGN KEY(shop_type,shop_id) REFERENCES shop(type,id));
    CREATE TABLE shop_trade_line(shop_type TEXT NOT NULL,shop_id INTEGER NOT NULL,trade_ordinal INTEGER NOT NULL,role TEXT NOT NULL,line_ordinal INTEGER NOT NULL,source_id INTEGER NOT NULL,item_id INTEGER REFERENCES item(id),amount INTEGER NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(shop_type,shop_id,trade_ordinal,role,line_ordinal),FOREIGN KEY(shop_type,shop_id,trade_ordinal) REFERENCES shop_trade(shop_type,shop_id,ordinal));
    CREATE INDEX shop_trade_item ON shop_trade_line(item_id,role);
    """)
    def dump(v): return json.dumps(v,ensure_ascii=False,separators=(",",":"))
    def tc(name):
        return json.loads((root/"teamcraft"/"libs/data/src/lib/json"/name).read_text(encoding="utf-8-sig"))
    categories=index(root,"ItemUICategory")
    db.executemany("INSERT INTO item_ui_category VALUES (?,?,?)",[(k,r["Name"],num(r,"Icon")) for k,r in categories.items()])
    for name in ("drop","fate","quest","instance","loot","fishing","spearfishing","gardening","venture","voyage","mogstation"):
        data=tc(name+"-sources.json")
        if not isinstance(data,dict): raise ValueError("unexpected acquisition source shape: "+name)
        for key,records in data.items():
            item_key=int(key)
            canonical=ref(name+"-sources",key,"item","Item",item_key,items)
            if not isinstance(records,list): records=[records]
            for i,record in enumerate(records):
                # Typed source-local ID, not a guessed canonical foreign key.
                target=record if isinstance(record,int) else record.get("spot",record.get("id")) if isinstance(record,dict) else None
                db.execute("INSERT INTO item_acquisition VALUES (?,?,?,?,?,?)",(name,item_key,i,canonical,str(target) if target is not None else None,dump(record)))
    maps={k for k, in db.execute("SELECT id FROM map")}
    for r in tc("fishing-spots.json"):
        k=int(r["id"])
        coords=r.get("coords") or {}
        db.execute("INSERT INTO fishing_spot VALUES (?,?,?,?,?,?,?,?)",(k,ref("fishing-spots",k,"mapId","Map",int(r.get("mapId") or 0),maps),r.get("placeId"),r.get("zoneId"),r["level"],coords.get("x"),coords.get("y"),dump({key:v for key,v in r.items() if key not in {"id","mapId","placeId","zoneId","level","coords","fishes"}})))
        for v in dict.fromkeys(r.get("fishes",[])):
            db.execute("INSERT INTO fishing_spot_item VALUES (?,?,?)",(k,v,ref("fishing-spots",k,"fishes","Item",v,items)))
    npcs=tc("npcs.json")
    db.executemany("INSERT INTO source_npc VALUES (?,?,?)",[(int(k),r.get("en") or "",dump({key:v for key,v in r.items() if key!="en"})) for k,r in npcs.items()])
    npc_ids={int(k) for k in npcs}
    for shop in tc("shops.json"):
        kind=str(shop["type"])
        k=int(shop["id"])
        db.execute("INSERT INTO shop VALUES (?,?,?)",(kind,k,dump({key:v for key,v in shop.items() if key not in {"id","type","npcs","trades"}})))
        for v in dict.fromkeys(shop.get("npcs",[])):
            db.execute("INSERT INTO shop_npc VALUES (?,?,?,?)",(kind,k,v,ref("shops",f"{kind}:{k}","npcs","Teamcraft:npcs",v,npc_ids)))
        for ordinal,trade in enumerate(shop.get("trades",[])):
            db.execute("INSERT INTO shop_trade VALUES (?,?,?,?)",(kind,k,ordinal,dump({key:v for key,v in trade.items() if key not in {"currencies","items"}})))
            for role in ("currencies","items"):
                for line_ordinal,line in enumerate(trade.get(role,[])):
                    v=int(line["id"])
                    # Non-item currencies can be source-specific; preserve their ID and payload.
                    canonical=v if v in items else None
                    if role=="items" and canonical is None:
                        unresolved("shops",f"{kind}:{k}:{ordinal}:{line_ordinal}",role,"Item",v)
                    db.execute("INSERT INTO shop_trade_line VALUES (?,?,?,?,?,?,?,?,?)",(kind,k,ordinal,role,line_ordinal,v,canonical,int(line["amount"]),dump({key:value for key,value in line.items() if key not in {"id","amount"}})))
    return ("item_ui_category","item_acquisition","fishing_spot","fishing_spot_item","source_npc","shop","shop_npc","shop_trade","shop_trade_line")



def import_finder(db, root, items, unresolved):
    """Preserve the exact Teamcraft extract contract, including source-local synthetic IDs.
    Source type and ordinal describe acquisition relationships, not new global item IDs.
    """
    db.executescript("""
    PRAGMA foreign_keys=ON;
    CREATE TABLE finder_extract(source_id INTEGER PRIMARY KEY,item_id INTEGER REFERENCES item(id),payload TEXT NOT NULL);
    CREATE UNIQUE INDEX finder_extract_item ON finder_extract(item_id) WHERE item_id IS NOT NULL;
    CREATE TABLE finder_source(source_id INTEGER NOT NULL REFERENCES finder_extract(source_id),ordinal INTEGER NOT NULL,type INTEGER NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(source_id,ordinal));
    CREATE TABLE finder_reference(namespace TEXT NOT NULL,id INTEGER NOT NULL,name TEXT NOT NULL,PRIMARY KEY(namespace,id));
    """)
    def dump(v): return json.dumps(v,ensure_ascii=False,separators=(",",":"))
    path=root/"teamcraft/libs/data/src/lib/extracts/extracts.json"
    extracts=json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(extracts,dict) or not extracts:
        raise ValueError("invalid Teamcraft extracts")
    for key,r in extracts.items():
        k=int(key)
        if str(k)!=key or k==0 or type(r.get("id")) is not int or r["id"]!=k or not isinstance(r.get("sources"),list):
            raise ValueError("invalid extract identity: "+key)
        target=k if k>0 and k in items else None
        if k>0 and target is None:
            unresolved("extracts",key,"id","Item",k)
        db.execute("INSERT INTO finder_extract VALUES (?,?,?)",(k,target,dump({x:v for x,v in r.items() if x not in {"id","sources"}})))
        for ordinal,s in enumerate(r["sources"]):
            if type(s.get("type")) is not int or "data" not in s:
                raise ValueError("invalid extract source: "+key)
            db.execute("INSERT INTO finder_source VALUES (?,?,?,?)",(k,ordinal,s["type"],dump({x:v for x,v in s.items() if x!="type"})))
    # These are typed source references; a Teamcraft Instance ID is not a CFC ID.
    for sheet,column in (("PlaceName","Name"),("ClassJobCategory","Name"),("Quest","Name"),("Achievement","Name"),("ENpcResident","Singular")):
        db.executemany("INSERT INTO finder_reference VALUES (?,?,?)",[(sheet,k,r[column]) for k,r in index(root,sheet).items() if r[column]])
    instances=json.loads((root/"teamcraft/libs/data/src/lib/json/instances.json").read_text(encoding="utf-8-sig"))
    db.executemany("INSERT INTO finder_reference VALUES (?,?,?)",[("TeamcraftInstance",int(k),r["en"]) for k,r in instances.items() if r.get("en")])
    # Retain exact source-local records for map/area hydration, never conflate IDs.
    db.execute("CREATE TABLE finder_location(namespace TEXT NOT NULL,id INTEGER NOT NULL,payload TEXT NOT NULL,PRIMARY KEY(namespace,id))")
    for namespace,file in (("maps","maps.json"),("places","places.json")):
        data=json.loads((root/"teamcraft/libs/data/src/lib/json"/file).read_text(encoding="utf-8-sig"))
        if not isinstance(data,dict) or not data: raise ValueError("invalid Teamcraft "+namespace)
        db.executemany("INSERT INTO finder_location VALUES (?,?,?)",[(namespace,int(k),dump(v)) for k,v in data.items() if int(k)>0])
    return ("finder_extract","finder_source","finder_reference","finder_location")

def benchmark_queries(db):
    """Read-only smoke tests on actual imported data, not a mobile benchmark."""
    import time
    checks = [
        ("item_search", "SELECT id,name FROM item WHERE name LIKE ? ORDER BY name COLLATE NOCASE LIMIT 50", ("Iron%",)),
        ("recipe_ingredients", "SELECT r.id,i.name,g.amount FROM recipe r JOIN recipe_ingredient g ON g.recipe_id=r.id JOIN item i ON i.id=g.item_id WHERE r.id=?", (db.execute("SELECT id FROM recipe WHERE result_item_id IS NOT NULL AND EXISTS (SELECT 1 FROM recipe_ingredient g WHERE g.recipe_id=recipe.id AND g.item_id IS NOT NULL) LIMIT 1").fetchone()[0],)),
        ("hunt_points", "SELECT h.id,m.name,p.x,p.y FROM hunt_entry h JOIN monster m ON m.id=h.monster_id JOIN hunt_point p ON p.entry_id=h.id WHERE h.id=?", (db.execute("SELECT id FROM hunt_entry WHERE monster_id IS NOT NULL AND EXISTS (SELECT 1 FROM hunt_point p WHERE p.entry_id=hunt_entry.id) LIMIT 1").fetchone()[0],)),
        ("fate_catalogue", "SELECT f.id,f.name,l.zone FROM fate_location l JOIN fate f ON f.id=l.fate_id WHERE l.zone IS NOT NULL ORDER BY f.name LIMIT 100", ()),
        ("duty_rewards", "SELECT i.id,i.name FROM duty_reward r JOIN item i ON i.id=r.item_id WHERE r.catalogue_id=?", (db.execute("SELECT catalogue_id FROM duty_reward WHERE item_id IS NOT NULL LIMIT 1").fetchone()[0],)),
        ("item_sources", "SELECT source,source_target_id,payload FROM item_acquisition WHERE item_id=?", (db.execute("SELECT item_id FROM item_acquisition WHERE item_id IS NOT NULL LIMIT 1").fetchone()[0],)),
        ("shop_lookup", "SELECT s.shop_id,s.amount,n.name FROM shop_trade_line s JOIN shop_npc sn ON sn.shop_type=s.shop_type AND sn.shop_id=s.shop_id JOIN source_npc n ON n.id=sn.npc_id WHERE s.role='items' AND s.item_id=? LIMIT 100", (db.execute("SELECT s.item_id FROM shop_trade_line s JOIN shop_npc sn ON sn.shop_type=s.shop_type AND sn.shop_id=s.shop_id WHERE s.role='items' AND s.item_id IS NOT NULL AND sn.npc_id IS NOT NULL LIMIT 1").fetchone()[0],)),
        ("fishing_spots", "SELECT s.id,s.x,s.y FROM fishing_spot_item i JOIN fishing_spot s ON s.id=i.spot_id WHERE i.item_id=?", (db.execute("SELECT item_id FROM fishing_spot_item WHERE item_id IS NOT NULL LIMIT 1").fetchone()[0],)),
    ]
    report={}
    for name,sql,args in checks:
        durations=[]
        for _ in range(5):
            start=time.perf_counter()
            result=db.execute(sql,args).fetchall()
            durations.append((time.perf_counter()-start)*1000)
            if not result: raise ValueError("empty smoke query: "+name)
        report[name]={"rows":len(result),"median_ms":round(sorted(durations)[2],3)}
    return report

def build(root, output):
    manifest=verify(root)
    if manifest["status"]!="PASS":
        raise ValueError("complete source snapshot required")
    if output.exists():
        raise FileExistsError(output)
    db=sqlite3.connect(output)
    try:
        db.executescript(SCHEMA)
        db.execute("INSERT INTO metadata VALUES (?,?)",("snapshot_sha256",digest(root/"manifest.json")["sha256"]))
        db.execute("INSERT INTO metadata VALUES (?,?)",("coverage","relational-core-v12; not production-ready"))
        for s in manifest["sources"]:
            db.executemany("INSERT INTO source_file VALUES (?,?,?,?)",[(s["id"],f["path"],f["sha256"],f["size"]) for f in s["files"]])
        def unresolved(source,key,field,target,value):
            db.execute("INSERT INTO unresolved VALUES (?,?,?,?,?)",(source,str(key),field,target,str(value)))
        def ref(source,key,field,target,value,valid):
            if value<=0: return None
            if value in valid: return value
            unresolved(source,key,field,target,value)
            return None
        items=index(root,"Item")
        jobs=index(root,"ClassJob")
        categories=index(root,"ClassJobCategory")
        db.executemany("INSERT INTO job VALUES (?,?,?)",[(k,r["NameEnglish"],r["Abbreviation"]) for k,r in jobs.items()])
        db.executemany("INSERT INTO item VALUES (?,?,?,?,?,?,?,?,?,?,?)",[(k,r["Name"],r["Description"],num(r,"Icon"),num(r,"LevelEquip"),num(r,"LevelItem"),num(r,"ItemUICategory"),num(r,"ClassJobCategory"),num(r,"EquipSlotCategory"),int(r["IsUntradable"]=="True"),num(r,"DyeCount")) for k,r in items.items()])
        for k,r in items.items():
            cat=num(r,"ClassJobCategory")
            if cat not in categories:
                if cat: unresolved("Item",k,"ClassJobCategory","ClassJobCategory",cat)
                continue
            c=categories[cat]
            db.executemany("INSERT INTO item_job VALUES (?,?)",[(k,j) for j,v in jobs.items() if v["Abbreviation"] and c.get(v["Abbreviation"])=="True"])
        levels=index(root,"RecipeLevelTable")
        for r in rows(root,"Recipe"):
            k=num(r,"#")
            result=num(r,"ItemResult")
            if result<=0: continue # empty game slot, not a recipe
            lv=num(r,"RecipeLevelTable")
            if lv not in levels: unresolved("Recipe",k,"RecipeLevelTable","RecipeLevelTable",lv)
            db.execute("INSERT INTO recipe VALUES (?,?,?,?,?,?)",(k,ref("Recipe",k,"ItemResult","Item",result,items),num(r,"AmountResult"),num(r,"CraftType"),num(levels[lv],"ClassJobLevel") if lv in levels else 0,num(r,"SecretRecipeBook")))
            for i in range(8):
                field=f"Ingredient[{i}]"
                v=num(r,field)
                amount=num(r,f"AmountIngredient[{i}]")
                if amount<=0 and v<=0: continue
                if amount<=0 or v<=0:
                    unresolved("Recipe",k,field,"invalid ingredient slot",f"{v}:{amount}")
                    continue
                db.execute("INSERT INTO recipe_ingredient VALUES (?,?,?,?)",(k,i,ref("Recipe",k,field,"Item",v,items),amount))
        places=index(root,"PlaceName")
        territories=index(root,"TerritoryType")
        for k,r in territories.items():
            place=num(r,"PlaceName")
            if place and place not in places: unresolved("TerritoryType",k,"PlaceName","PlaceName",place)
            db.execute("INSERT INTO territory VALUES (?,?,?,?,?)",(k,places.get(place,{}).get("Name") or r["Name"],place,num(r,"Map"),num(r,"ExVersion")))
        for r in rows(root,"ContentFinderCondition"):
            k=num(r,"#")
            if not r["Name"]: continue
            db.execute("INSERT INTO duty VALUES (?,?,?,?,?,?,?)",(k,r["Name"],ref("ContentFinderCondition",k,"TerritoryType","TerritoryType",num(r,"TerritoryType"),territories),num(r,"ClassJobLevelRequired"),num(r,"ItemLevelRequired"),num(r,"ContentType"),num(r,"RequiredExVersion")))
        for r in rows(root,"Cabinet"):
            k=num(r,"#")
            if num(r,"Item")<=0: continue
            db.execute("INSERT INTO armoire VALUES (?,?,?,?)",(k,ref("Cabinet",k,"Item","Item",num(r,"Item"),items),num(r,"Category"),num(r,"SubCategory")))
        actions=index(root,"Action")
        transient=index(root,"AozActionTransient")
        for r in rows(root,"AozAction"):
            k=num(r,"#")
            a=num(r,"Action")
            if a<=0: continue
            if a not in actions: unresolved("AozAction",k,"Action","Action",a)
            t=transient.get(k)
            if t is None: unresolved("AozAction",k,"transient","AozActionTransient",k)
            db.execute("INSERT INTO blue_spell VALUES (?,?,?,?,?,?)",(k,a,num(t,"Number") if t else None,actions.get(a,{}).get("Name",""),num(r,"Rank"),t["Description"] if t else ""))
        for s in manifest["sources"]:
            source=s["id"]
            if not (source.startswith("collect-") or source.startswith("universalis-")): continue
            payload=json.loads((root/source/"response.json").read_text())
            records=payload if isinstance(payload,list) else payload["results"]
            for i,record in enumerate(records):
                if source=="universalis-marketable":
                    v=int(record)
                    if v in items: db.execute("INSERT INTO marketable VALUES (?)",(v,))
                    else: unresolved(source,i,"id","Item",v)
                else:
                    # Preserve upstream record without assuming cross-source ID equivalence.
                    key=str(record["id"]) if isinstance(record,dict) and record.get("id") is not None else str(i)
                    db.execute("INSERT INTO external_record VALUES (?,?,?)",(source,key,json.dumps(record,ensure_ascii=False,separators=(",",":"))))
        db.executemany("INSERT INTO market_item VALUES (?,?,?)",[(k,num(r,"ItemSearchCategory"),"".join(c for c in unicodedata.normalize("NFKD",r["Name"]).lower() if unicodedata.category(c)[0] in ("L","N"))) for k,r in items.items() if k>0 and r["Name"].strip()])
        import_housing(db,root,items)
        tables=("market_item","housing_item","item","job","item_job","recipe","recipe_ingredient","territory","duty","armoire","blue_spell","marketable","external_record","source_file","unresolved")
        tables+=import_supplemental(db,root,items,territories,unresolved,ref)
        tables+=import_acquisition(db,root,items,unresolved,ref)
        tables+=import_finder(db,root,items,unresolved)
        counts={t:db.execute("SELECT count(*) FROM "+t).fetchone()[0] for t in tables}
        if any(counts[t]==0 for t in tables if t!="unresolved"):
            raise ValueError("empty required core table: "+str(counts))
        if db.execute("PRAGMA foreign_key_check").fetchone() or db.execute("PRAGMA integrity_check").fetchone()!=("ok",):
            raise ValueError("database integrity failed")
        db.commit()
        gaps=db.execute("SELECT source,field,target,count(*) FROM unresolved GROUP BY source,field,target ORDER BY source,field,target").fetchall()
        report={"read_query_smoke":benchmark_queries(db),"acquisition_counts":dict(db.execute("SELECT source,count(*) FROM item_acquisition GROUP BY source ORDER BY source")),"unknown_shop_currency_lines":db.execute("SELECT count(*) FROM shop_trade_line WHERE role=\'currencies\' AND item_id IS NULL").fetchone()[0],"unknown_fate_zones":db.execute("SELECT count(*) FROM fate_location WHERE zone IS NULL").fetchone()[0],"unlinked_duty_catalogue":db.execute("SELECT count(*) FROM duty_catalogue WHERE duty_id IS NULL").fetchone()[0],"status":"CORE_BUILT_WITH_GAPS" if counts["unresolved"] else "CORE_BUILT","coverage":"core, curated module adapters and Teamcraft acquisition; full upstream normalization and migration pending","counts":counts,"unresolved_groups":gaps,"foreign_keys":"PASS","integrity":"PASS"}
    finally:
        db.close()
    return report

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--snapshot",type=Path,required=True)
    p.add_argument("--output",type=Path,required=True)
    p.add_argument("--report",type=Path,required=True)
    a=p.parse_args()
    a.output.parent.mkdir(parents=True,exist_ok=True)
    if a.output.exists(): raise FileExistsError(a.output)
    with tempfile.TemporaryDirectory(dir=a.output.parent) as tmp:
        staged=Path(tmp)/"core.sqlite"
        try:
            report=build(a.snapshot,staged)
        except Exception as exc:
            a.report.parent.mkdir(parents=True,exist_ok=True)
            a.report.write_text(json.dumps({"status":"FAIL","error_type":type(exc).__name__,"error":str(exc)},indent=2)+"\n")
            raise
        report["database"]=digest(staged)
        staged.replace(a.output)
    a.report.parent.mkdir(parents=True,exist_ok=True)
    a.report.write_text(json.dumps(report,indent=2)+"\n")
    print(json.dumps(report,indent=2))
if __name__=="__main__":
    main()
