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
from acquire import verify, digest

SCHEMA = """
PRAGMA foreign_keys=ON;
PRAGMA user_version=1;
CREATE TABLE metadata(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE TABLE source_file(source TEXT NOT NULL,path TEXT NOT NULL,sha256 TEXT NOT NULL,bytes INTEGER NOT NULL,PRIMARY KEY(source,path));
CREATE TABLE item(id INTEGER PRIMARY KEY,name TEXT NOT NULL,description TEXT NOT NULL,icon INTEGER NOT NULL,equip_level INTEGER NOT NULL,item_level INTEGER NOT NULL,category_id INTEGER NOT NULL,job_category_id INTEGER NOT NULL,slot_id INTEGER NOT NULL,untradable INTEGER NOT NULL);
CREATE INDEX item_name ON item(name COLLATE NOCASE);
CREATE INDEX item_category ON item(category_id,equip_level);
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
        db.execute("INSERT INTO metadata VALUES (?,?)",("coverage","relational-core-v1; not production-ready"))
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
        db.executemany("INSERT INTO item VALUES (?,?,?,?,?,?,?,?,?,?)",[(k,r["Name"],r["Description"],num(r,"Icon"),num(r,"LevelEquip"),num(r,"LevelItem"),num(r,"ItemUICategory"),num(r,"ClassJobCategory"),num(r,"EquipSlotCategory"),int(r["IsUntradable"]=="True")) for k,r in items.items()])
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
        tables=("item","job","item_job","recipe","recipe_ingredient","territory","duty","armoire","blue_spell","marketable","external_record","source_file","unresolved")
        counts={t:db.execute("SELECT count(*) FROM "+t).fetchone()[0] for t in tables}
        if any(counts[t]==0 for t in tables if t!="unresolved"):
            raise ValueError("empty required core table: "+str(counts))
        if db.execute("PRAGMA foreign_key_check").fetchone() or db.execute("PRAGMA integrity_check").fetchone()!=("ok",):
            raise ValueError("database integrity failed")
        db.commit()
        gaps=db.execute("SELECT source,field,target,count(*) FROM unresolved GROUP BY source,field,target ORDER BY source,field,target").fetchall()
        report={"status":"CORE_BUILT_WITH_GAPS" if counts["unresolved"] else "CORE_BUILT","coverage":"core only; supplemental adapters and module migration pending","counts":counts,"unresolved_groups":gaps,"foreign_keys":"PASS","integrity":"PASS"}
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
        report=build(a.snapshot,staged)
        report["database"]=digest(staged)
        staged.replace(a.output)
    a.report.write_text(json.dumps(report,indent=2)+"\n")
    print(json.dumps(report,indent=2))
if __name__=="__main__":
    main()
