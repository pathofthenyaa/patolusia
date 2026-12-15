#!/usr/bin/env python3
"""Stage a local development dataset; never upload or publish it."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import sqlite3
import tempfile

RUNTIME_VERSION="3.54.1-build1"
SCHEMA_VERSION=12
REQUIRED_TABLES={"market_item","housing_item","metadata","item","recipe","recipe_ingredient","hunt_entry","hunt_point","fate","fate_location","vista","vista_hint","item_acquisition","shop_trade_line","duty_catalogue","duty_item_display","gear_set","gear_set_item","finder_extract","finder_source","finder_reference","finder_location","treasure_map_display","treasure_reward_name","gathering_item_display","gathering_node_item","unresolved"}

def digest(path):
    h=hashlib.sha256()
    size=0
    with path.open("rb") as f:
        for chunk in iter(lambda:f.read(1024*1024),b""):
            h.update(chunk)
            size+=len(chunk)
    return {"size":size,"sha256":h.hexdigest()}

def valid_hash(value):
    return isinstance(value,str) and re.fullmatch(r"[a-f0-9]{64}",value) is not None

def inspect_db(path):
    with sqlite3.connect(path.resolve().as_uri()+"?mode=ro&immutable=1",uri=True) as db:
        db.execute("PRAGMA query_only=ON")
        db.execute("PRAGMA trusted_schema=OFF")
        schema=db.execute("PRAGMA user_version").fetchone()[0]
        if schema!=SCHEMA_VERSION:
            raise ValueError(f"incompatible schema: {schema}")
        names={r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if not REQUIRED_TABLES<=names:
            raise ValueError("missing required tables: "+str(sorted(REQUIRED_TABLES-names)))
        if db.execute("PRAGMA integrity_check").fetchone()!=("ok",) or db.execute("PRAGMA foreign_key_check").fetchone():
            raise ValueError("database integrity failed")
        snapshot=db.execute("SELECT value FROM metadata WHERE key='snapshot_sha256'").fetchone()
        if not snapshot or not valid_hash(snapshot[0]):
            raise ValueError("invalid source snapshot hash")
        if db.execute("SELECT count(*) FROM unresolved").fetchone()[0]:
            raise ValueError("unresolved relations prevent packaging")
        if db.execute("SELECT count(*) FROM duty_catalogue WHERE duty_id IS NULL").fetchone()[0]:
            raise ValueError("unlinked duty prevents packaging")
        return {"schemaVersion":schema,"sourceSnapshotSha256":snapshot[0]}

def verify_package(directory):
    manifest=json.loads((directory/"manifest.json").read_text(encoding="utf-8"))
    if manifest.get("manifestVersion")!=1 or manifest.get("channel")!="development" or manifest.get("runtimeVersion")!=RUNTIME_VERSION:
        raise ValueError("unsupported development manifest")
    payload=manifest["database"]
    if payload.get("file")!="game.sqlite3" or not valid_hash(payload.get("sha256")):
        raise ValueError("invalid database descriptor")
    expected_version=f's{manifest["schemaVersion"]}-{payload["sha256"]}'
    if manifest.get("datasetVersion")!=expected_version:
        raise ValueError("dataset version mismatch")
    path=directory/"game.sqlite3"
    if digest(path)!={"size":payload["size"],"sha256":payload["sha256"]}:
        raise ValueError("database length or checksum mismatch")
    metadata=inspect_db(path)
    if any(manifest.get(k)!=v for k,v in metadata.items()):
        raise ValueError("database metadata mismatch")
    return manifest

def package(database, build_report, output):
    if output.exists():
        raise FileExistsError(output)
    report=json.loads(build_report.read_text(encoding="utf-8"))
    if report.get("status")!="CORE_BUILT" or report.get("integrity")!="PASS" or report.get("foreign_keys")!="PASS":
        raise ValueError("clean successful build report required")
    desc=digest(database)
    if report.get("database")!=desc:
        raise ValueError("build report and database differ")
    info=inspect_db(database)
    manifest={"manifestVersion":1,"channel":"development","runtimeVersion":RUNTIME_VERSION,
              **info,"datasetVersion":f's{info["schemaVersion"]}-{desc["sha256"]}',
              "database":{"file":"game.sqlite3",**desc},
              "coverage":"development core only; not production-ready"}
    output.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        staged=Path(tmp)/"package"
        staged.mkdir()
        shutil.copyfile(database,staged/"game.sqlite3")
        (staged/"manifest.json").write_text(json.dumps(manifest,indent=2,sort_keys=True)+"\n",encoding="utf-8")
        verify_package(staged)
        if output.exists(): raise FileExistsError(output)
        staged.rename(output)
    return manifest

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--database",type=Path,required=True)
    p.add_argument("--build-report",type=Path,required=True)
    p.add_argument("--output",type=Path,required=True)
    a=p.parse_args()
    print(json.dumps(package(a.database,a.build_report,a.output),indent=2))
if __name__=="__main__":
    main()
