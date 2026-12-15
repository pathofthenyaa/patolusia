import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location("acquire", Path(__file__).with_name("acquire.py"))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

class AcquisitionTests(unittest.TestCase):
    def test_retry_transient_api_only(self):
        from unittest.mock import patch
        from urllib.error import HTTPError, URLError
        source={"id":"test"}
        delays=[]
        with patch.object(m,"fetch_api_once",side_effect=[URLError("timeout"),TimeoutError("timeout"),{"status":"PASS"}]) as fetch:
            self.assertEqual(m.retry_api(source,None,sleep=delays.append),{"status":"PASS"})
            self.assertEqual(fetch.call_count,3)
            self.assertEqual(delays,[5,10])
        with patch.object(m,"fetch_api_once",side_effect=ValueError("incomplete response")) as fetch:
            with self.assertRaises(ValueError):
                m.retry_api(source,None,sleep=delays.append)
            self.assertEqual(fetch.call_count,1)
        with patch.object(m,"fetch_api_once",side_effect=HTTPError("https://ffxivcollect.com",404,"Not found",{},None)) as fetch:
            with self.assertRaises(HTTPError):
                m.retry_api(source,None,sleep=delays.append)
            self.assertEqual(fetch.call_count,1)
        with patch.object(m,"fetch_api_once",side_effect=HTTPError("https://ffxivcollect.com",429,"Rate limit",{"Retry-After":"180"},None)) as fetch:
            with self.assertRaises(HTTPError):
                m.retry_api(source,None,sleep=delays.append)
            self.assertEqual(fetch.call_count,1)
        with patch.object(m,"fetch_api_once",side_effect=TimeoutError("timeout")) as fetch:
            with self.assertRaises(TimeoutError):
                m.retry_api(source,None,sleep=lambda _:None)
            self.assertEqual(fetch.call_count,3)
    def test_select(self):
        s = {"include":"csv/en/", "extensions":[".csv"]}
        self.assertTrue(m.matches("csv/en/Item.csv",s))
        self.assertFalse(m.matches("csv/ja/Item.csv",s))
        self.assertFalse(m.matches("csv/en/Item.txt",s))
        self.assertTrue(m.matches("lodestone-item-id.txt",{"include":"lodestone-item-id.txt"}))
    def test_rows(self):
        self.assertEqual(m.rows({"results":[{"id":1}]}), [{"id":1}])
        self.assertEqual(m.rows([1]),[1])
        with self.assertRaises(ValueError):
            m.rows({"error":"bad"})
    def test_verify(self):
        with tempfile.TemporaryDirectory() as t:
            p=Path(t)
            (p/"game").mkdir()
            f=p/"game"/"item.csv"
            f.write_bytes(b"1,Test")
            m.json_write(p/"manifest.json",{"status":"PASS","sources":[{"id":"game","status":"PASS","files":[{"path":"item.csv",**m.digest(f)}]}]})
            self.assertEqual(m.verify(p)["status"],"PASS")
            f.write_bytes(b"changed")
            with self.assertRaises(ValueError):
                m.verify(p)
    def test_lock(self):
        lock=json.loads(m.LOCK.read_text())
        self.assertEqual(sum(s["expected"] for s in lock["sources"]),8310)
        self.assertEqual(len({s["id"] for s in lock["sources"]+lock["api"]}),len(lock["sources"]+lock["api"]))

class RelationalAdapterTests(unittest.TestCase):
    def test_curated_import_preserves_unknown_and_typed_ids(self):
        import sqlite3
        from unittest.mock import patch
        import build_core as core
        with tempfile.TemporaryDirectory() as t:
            root=Path(t)
            fixtures={
                "data/ffxiv-vistas.json":{"groups":{"arr":[{"id":12,"n":1,"x":1,"y":2}]}},
                "data/ffxiv-hunts.json":{"entries":[{"id":"4:3:arr","nameId":4,"mapId":3,"expansion":"arr","stage":0,"points":[{"x":2,"y":3}]}]},
                "data/ffxiv-gathering.json":{"nodes":[{"id":5,"kind":"normal","level":1,"zone":"Zone","items":[1,1,2000001],"hiddenItems":[2]}]},
                "ffxiv-tools/data/fates.json":{"rows":[{"id":7,"zone":None}]},
                "ffxiv-tools/data/treasure-catalogue.json":{"items":{"1":{"party":1,"loot":[2]}}},
                "ffxiv-tools/data/treasure-index.json":{"spots":[{"id":"1.0","item":1,"map":3,"coords":{"x":2,"y":3}}]},
                "ffxiv-tools/data/treasure-dungeons.json":{"dungeons":[{"id":9,"name":"Treasure","level":1,"expansion":"arr","mechanic":"doors","possible":[1],"guaranteed":[],"loot":[2]}]},
                "ffxiv-tools/data/gear-index.json":{"sets":{"set":{"name":"Set"}},"items":{"1":["set"]}},
                "ffxiv-tools/data/duty-catalogue.json":{"rows":[{"id":9,"name":"Other duty","type":"Treasure Hunt","expansion":"arr","level":1,"loot":[1]},{"id":10,"name":"The Test-Duty","type":"Dungeon","expansion":"arr","level":1,"loot":[2]},{"id":20,"name":"<i>The Test-Duty</i>","type":"Dungeon","expansion":"arr","level":1,"loot":[2]}],"details":{"10":{"bosses":[]}}}
            }
            for path,data in fixtures.items():
                dest=root/"patolusia"/path
                dest.parent.mkdir(parents=True,exist_ok=True)
                dest.write_text(json.dumps(data))
            tables={
                "Map":{3:{"TerritoryType":"8","PlaceName":"1","SizeFactor":"100","OffsetX":"0","OffsetY":"0","Id":"zone/00"}},
                "Fate":{7:{"Name":" Fate ","Description":"","ClassJobLevel":"1"}},
                "Adventure":{12:{"Name":"Vista","PlaceName":"1","Description":"","Emote":"0","MinTime":"0","MaxTime":"0","Weather":"0"}},
                "BNpcName":{4:{"Singular":"Monster"}},
                "EventItem":{2000001:{"Name":"Quest item","Icon":"2","Quest":"0"}},
                "InstanceContent":{20:{"ContentFinderCondition":"10"}}
            }
            with sqlite3.connect(":memory:") as db:
                db.executescript(core.SCHEMA)
                for k in (1,2):
                    db.execute("INSERT INTO item(id,name,description,icon,equip_level,item_level,category_id,job_category_id,slot_id,untradable) VALUES (?,?,?,?,?,?,?,?,?,?)",(k,"Item","",0,1,1,1,1,1,0))
                db.execute("INSERT INTO territory VALUES (?,?,?,?,?)",(8,"Zone",1,3,0))
                for k in (9,10):
                    db.execute("INSERT INTO duty VALUES (?,?,?,?,?,?,?)",(k,"Test Duty",8,1,1,1,0))
                gaps=[]
                def unresolved(*args): gaps.append(args)
                def ref(source,key,field,target,value,valid):
                    if value<=0: return None
                    if value in valid: return value
                    unresolved(source,key,field,target,value)
                    return None
                with patch.object(core,"index",side_effect=lambda root,name:tables[name]):
                    core.import_supplemental(db,root,{1:{},2:{}},{8:{}},unresolved,ref)
                self.assertEqual(db.execute("SELECT f.name,l.zone FROM fate_location l JOIN fate f ON f.id=l.fate_id WHERE f.id=7").fetchone(),("Fate",None))
                self.assertEqual(db.execute("SELECT duty_id FROM duty_catalogue ORDER BY id").fetchall(),[(None,),(10,),(10,)])
                self.assertEqual(db.execute("SELECT item_id,event_item_id,hidden FROM gathering_node_item ORDER BY source_item_id").fetchall(),[(1,None,0),(2,None,1),(None,2000001,0)])
                self.assertEqual(db.execute("SELECT count(*) FROM local_source_metadata").fetchone(),(9,))
                self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(),[])
                self.assertEqual(gaps,[])
                with self.assertRaises(sqlite3.IntegrityError):
                    db.execute("INSERT INTO treasure_reward VALUES (1,999,999,99)")


    def test_acquisition_preserves_source_namespaces_and_trade_roles(self):
        import sqlite3
        from unittest.mock import patch
        import build_core as core
        with tempfile.TemporaryDirectory() as t:
            root=Path(t)
            base=root/"teamcraft/libs/data/src/lib/json"
            base.mkdir(parents=True)
            fixtures={name+"-sources.json":{} for name in ("drop","fate","quest","instance","loot","fishing","spearfishing","gardening","venture","voyage","mogstation")}
            fixtures.update({
                "drop-sources.json":{"1":[3]},
                "instance-sources.json":{"1":[3]},
                "fishing-sources.json":{"2":[{"spot":3,"bait":1,"hookset":2}]},
                "mogstation-sources.json":{"1":{"id":3,"price":5}},
                "fishing-spots.json":[{"id":3,"mapId":4,"placeId":5,"zoneId":6,"level":10,"coords":{"x":2.5,"y":3.5},"fishes":[2,2]}],
                "npcs.json":{"7":{"en":"Merchant"}},
                "shops.json":[
                    {"id":8,"type":"GilShop","npcs":[7,7],"trades":[{"items":[{"id":2,"amount":1}],"currencies":[{"id":1,"amount":25}]}]},
                    {"id":8,"type":"SpecialShop","npcs":[],"trades":[{"items":[{"id":2,"amount":2}],"currencies":[{"id":999,"amount":10}]}]}
                ]
            })
            for name,data in fixtures.items():
                (base/name).write_text(json.dumps(data))
            with sqlite3.connect(":memory:") as db:
                db.executescript(core.SCHEMA)
                for k in (1,2):
                    db.execute("INSERT INTO item(id,name,description,icon,equip_level,item_level,category_id,job_category_id,slot_id,untradable) VALUES (?,?,?,?,?,?,?,?,?,?)",(k,"Item","",0,1,1,1,1,1,0))
                db.executescript("CREATE TABLE map(id INTEGER PRIMARY KEY); INSERT INTO map VALUES(4);")
                gaps=[]
                def unresolved(*args): gaps.append(args)
                def ref(source,key,field,target,value,valid):
                    if value<=0: return None
                    if value in valid: return value
                    unresolved(source,key,field,target,value)
                    return None
                with patch.object(core,"index",return_value={1:{"Name":"Category","Icon":"2"}}):
                    core.import_acquisition(db,root,{1:{},2:{}},unresolved,ref)
                self.assertEqual(db.execute("SELECT source,source_target_id FROM item_acquisition WHERE item_id=1 ORDER BY source").fetchall(),[("drop","3"),("instance","3"),("mogstation","3")])
                self.assertEqual(db.execute("SELECT count(*) FROM fishing_spot_item").fetchone(),(1,))
                self.assertEqual(db.execute("SELECT count(*) FROM shop").fetchone(),(2,))
                self.assertEqual(db.execute("SELECT count(*) FROM shop_npc").fetchone(),(1,))
                self.assertEqual(db.execute("SELECT item_id,source_id FROM shop_trade_line WHERE shop_type='SpecialShop' AND role='currencies'").fetchone(),(None,999))
                self.assertEqual(db.execute("SELECT item_id,amount FROM shop_trade_line WHERE shop_type='GilShop' AND role='currencies'").fetchone(),(1,25))
                self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(),[])
                self.assertEqual(gaps,[])



    def test_finder_preserves_synthetic_ids_and_source_order(self):
        import sqlite3
        from unittest.mock import patch
        import build_core as core
        with tempfile.TemporaryDirectory() as t:
            root=Path(t)
            base=root/"teamcraft/libs/data/src/lib"
            (base/"extracts").mkdir(parents=True)
            (base/"json").mkdir()
            (base/"extracts/extracts.json").write_text(json.dumps({"1":{"id":1,"sources":[{"type":3,"data":[{"npcId":7}]},{"type":1,"data":[{"id":"2"}]}]},"-10000":{"id":-10000,"contentType":2,"sources":[{"type":-1,"data":True}]},"8":{"id":8,"sources":[{"type":6,"data":[7]}]}}))
            (base/"json/instances.json").write_text(json.dumps({"7":{"en":"Duty"}}))
            (base/"json/maps.json").write_text(json.dumps({"4":{"placename_id":5}}))
            (base/"json/places.json").write_text(json.dumps({"5":{"en":"Zone"}}))
            with sqlite3.connect(":memory:") as db:
                db.executescript(core.SCHEMA)
                db.execute("INSERT INTO item(id,name,description,icon,equip_level,item_level,category_id,job_category_id,slot_id,untradable) VALUES (?,?,?,?,?,?,?,?,?,?)",(1,"Item","",0,1,1,1,1,1,0))
                gaps=[]
                with patch.object(core,"index",return_value={}):
                    core.import_finder(db,root,{1:{}},lambda *args:gaps.append(args))
                self.assertEqual(db.execute("SELECT source_id,item_id FROM finder_extract ORDER BY source_id").fetchall(),[(-10000,None),(1,1),(8,None)])
                self.assertEqual(db.execute("SELECT ordinal,type FROM finder_source WHERE source_id=1 ORDER BY ordinal").fetchall(),[(0,3),(1,1)])
                self.assertEqual(db.execute("SELECT namespace,name FROM finder_reference").fetchall(),[("TeamcraftInstance","Duty")])
                self.assertEqual(gaps,[("extracts","8","id","Item",8)])
                self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(),[])


class HousingTests(unittest.TestCase):
    def test_housing_filters_and_photo_dictionary(self):
        import sqlite3
        import build_core as core
        with tempfile.TemporaryDirectory() as t:
            root=Path(t)
            (root/"lodestone").mkdir()
            hashes=[""]*41833
            hashes[6517]="cd1496f3220"
            hashes[41832]="b24a70595b2"
            (root/"lodestone/lodestone-item-id.txt").write_text("\n".join(hashes)+"\n")
            items={6518:{"Name":"Chair","ItemUICategory":"57","ItemSearchCategory":"68","DyeCount":"2"},
                   41833:{"Name":"Bed","ItemUICategory":"1","ItemSearchCategory":"68","DyeCount":"0"},
                   8:{"Name":"Table","ItemUICategory":"77","ItemSearchCategory":"1","DyeCount":"1"},
                   9:{"Name":"Weapon","ItemUICategory":"1","ItemSearchCategory":"1","DyeCount":"0"}}
            with sqlite3.connect(":memory:") as db:
                db.executescript(core.SCHEMA)
                for k,r in items.items():
                    db.execute("INSERT INTO item(id,name,description,icon,equip_level,item_level,category_id,job_category_id,slot_id,untradable) VALUES (?,?,?,?,?,?,?,?,?,?)",(k,r["Name"],"",1,0,0,int(r["ItemUICategory"]),0,0,0))
                core.import_housing(db,root,items)
                self.assertEqual(db.execute("SELECT * FROM housing_item ORDER BY item_id").fetchall(),[(8,1,1,None),(6518,68,2,"cd1496f3220"),(41833,68,0,"b24a70595b2")])
                self.assertEqual(db.execute("PRAGMA foreign_key_check").fetchall(),[])
                (root/"lodestone/lodestone-item-id.txt").write_text("bad")
                with self.assertRaises(ValueError):
                    core.import_housing(db,root,items)

class PackageTests(unittest.TestCase):
    def test_package_validates_and_rejects_corruption(self):
        import sqlite3
        import package_db as pkg
        with tempfile.TemporaryDirectory() as t:
            root=Path(t)
            path=root/"input.sqlite"
            with sqlite3.connect(path) as db:
                db.execute("PRAGMA user_version=12")
                for name in sorted(pkg.REQUIRED_TABLES-{"metadata","duty_catalogue"}):
                    db.execute("CREATE TABLE "+name+"(id INTEGER PRIMARY KEY)")
                db.execute("CREATE TABLE metadata(key TEXT PRIMARY KEY,value TEXT NOT NULL)")
                db.execute("INSERT INTO metadata VALUES('snapshot_sha256',?)",("a"*64,))
                db.execute("CREATE TABLE duty_catalogue(id INTEGER PRIMARY KEY,duty_id INTEGER)")
                db.execute("INSERT INTO duty_catalogue VALUES(1,1)")
            report=root/"report.json"
            report.write_text(json.dumps({"status":"CORE_BUILT","integrity":"PASS","foreign_keys":"PASS","database":pkg.digest(path)}))
            out=root/"dataset"
            manifest=pkg.package(path,report,out)
            self.assertEqual(pkg.verify_package(out),manifest)
            self.assertEqual(manifest["channel"],"development")
            with self.assertRaises(FileExistsError):
                pkg.package(path,report,out)
            with (out/"game.sqlite3").open("ab") as f:
                f.write(b"corrupted")
            with self.assertRaises(ValueError):
                pkg.verify_package(out)
            with sqlite3.connect(path) as db:
                db.execute("PRAGMA user_version=999")
            report.write_text(json.dumps({"status":"CORE_BUILT","integrity":"PASS","foreign_keys":"PASS","database":pkg.digest(path)}))
            with self.assertRaises(ValueError):
                pkg.package(path,report,root/"bad")
            self.assertFalse((root/"bad").exists())

class AssetPackTests(unittest.TestCase):
    def test_inventory_build_private_images(self):
        import base64
        import hashlib
        import sqlite3
        import struct
        import build_asset_pack as pack
        with tempfile.TemporaryDirectory() as t:
            root=Path(t)
            path=root/"input.sqlite"
            with sqlite3.connect(path) as db:
                db.executescript("CREATE TABLE item(icon INTEGER); INSERT INTO item VALUES(58),(58); CREATE TABLE event_item(icon INTEGER); INSERT INTO event_item VALUES(59); CREATE TABLE finder_location(namespace TEXT,id INTEGER,payload TEXT); CREATE TABLE housing_item(photo_hash TEXT); CREATE TABLE gear_set(id TEXT,payload TEXT); CREATE TABLE external_record(source TEXT,source_key TEXT,payload TEXT);")
                db.execute("INSERT INTO finder_location VALUES('maps',1,?)",(json.dumps({"image":"https://v2.xivapi.com/api/asset/map/test/00"}),))
                db.execute("INSERT INTO housing_item VALUES(?)",("abcdef12345",))
                db.execute("INSERT INTO gear_set VALUES(?,?)",("gear",json.dumps({"shots":[{"url":"https://www.ffxivcollection.com/wp-content/uploads/images/patch-3/装備/写真.jpg"}],"members":[{"icon":"https://www.ffxivcollection.com/wp-content/uploads/images/patch-3/装備/icon.png"}]})))
                db.execute("INSERT INTO external_record VALUES(?,?,?)",("collect-mounts","1",json.dumps({"icon":"/images/icons/mounts/1.png","image":"https://unknown.example/asset.png"})))
            inv=pack.inventory(path)
            self.assertEqual(len(inv["icons"]),6)
            self.assertEqual(len(inv["housing"]),2)
            self.assertEqual(len(inv["gear"]),2)
            self.assertEqual(len(inv["collections"]),1)
            self.assertEqual(inv["unsupported"],["https://unknown.example/asset.png"])
            self.assertTrue(any("%E8%A3%85%E5%82%99" in r["url"] for r in inv["gear"]))
            self.assertEqual(len(inv["maps"]),1)
            png=base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=")
            for record in inv["icons"]:
                target=root/record["file"]
                target.parent.mkdir(parents=True,exist_ok=True)
                target.write_bytes(png)
            out=root/"icons.ffpack"
            result=pack.build("icons",inv["icons"],root,out)
            data=out.read_bytes()
            n=struct.unpack("<I",data[:4])[0]
            m=json.loads(data[4:4+n])
            self.assertEqual(result["count"],6)
            self.assertEqual(result["version"],hashlib.sha256(data[4:4+n]).hexdigest())
            self.assertEqual(data[4+n:],png*6)
            self.assertTrue(all(x["sha256"]==hashlib.sha256(png).hexdigest() for x in m["entries"]))
            with self.assertRaises(FileExistsError): pack.build("icons",inv["icons"],root,out)
            with self.assertRaises(ValueError): pack.build("icons",[{"url":inv["icons"][0]["url"],"file":"../outside.png"}],root,root/"bad.ffpack")
            self.assertFalse((root/"bad.ffpack").exists())
            with self.assertRaises(ValueError): pack.key("https://universalis.app/api/v2/marketable")

    def test_multipart_builder_and_new_formats(self):
        import base64
        import hashlib
        import struct
        import build_asset_pack as pack
        with tempfile.TemporaryDirectory() as t:
            root=Path(t)
            png=base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=")
            records=[]
            for n in (58,59,60):
                path=root/f"{n}.png";path.write_bytes(png)
                records.append({"url":f"https://v2.xivapi.com/api/asset?format=png&path=ui/icon/000000/{n:06d}.tex","file":path.name})
            out=root/"set"
            report=pack.build_set("icons",records,root,out,part_limit=len(png)*2)
            self.assertEqual(len(report["parts"]),2)
            entries=[]
            for i,part in enumerate(report["parts"],1):
                data=(out/part["file"]).read_bytes()
                n=struct.unpack("<I",data[:4])[0]
                header=json.loads(data[4:4+n])
                self.assertEqual(header["schema"],2)
                self.assertEqual(header["part"],{"index":i,"count":2,"setId":report["version"]})
                entries.extend(header["entries"])
                self.assertEqual(data[4+n:],png*len(header["entries"]))
            self.assertEqual(report["count"],3)
            self.assertEqual(hashlib.sha256(json.dumps({"kind":"icons","entries":entries},separators=(",",":"),ensure_ascii=True).encode()).hexdigest(),report["version"])
            with self.assertRaises(FileExistsError): pack.build_set("icons",records,root,out)
            with self.assertRaises(ValueError): pack.build_set("icons",[records[0],records[0]],root,root/"bad")
            self.assertFalse((root/"bad").exists())
            kind,url=pack.key("https://v2.xivapi.com/api/asset?path=ui/icon/068000/068352_hr1.tex&format=webp")
            self.assertEqual((kind,url),("icons","https://v2.xivapi.com/api/asset?format=webp&path=ui%2Ficon%2F068000%2F068352_hr1.tex"))
            self.assertEqual(pack.key("https://v2.xivapi.com/api/asset/map/s1d1/00?format=jpg")[0],"maps")

    def test_prepare_private_local_images_and_coverage(self):
        import base64
        import prepare_local_assets as local
        from build_asset_pack import KINDS
        with tempfile.TemporaryDirectory() as t:
            root=Path(t);source=root/"source";source.mkdir()
            png=base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=")
            def url(n,suffix="",fmt="png"):
                return f"https://v2.xivapi.com/api/asset?format={fmt}&path=ui/icon/000000/{n:06d}{suffix}.tex"
            inv={k:[] for k in KINDS}
            inv["unsupported"]=[]
            inv["icons"]=[{"url":url(58),"file":"icons/a.png"},{"url":url(58,fmt="webp"),"file":"icons/a.webp"},{"url":url(58,"_hr1"),"file":"icons/hr.png"},{"url":url(59),"file":"icons/b.png"}]
            tex=source/"ui/icon/000000/000058.png";tex.parent.mkdir(parents=True);tex.write_bytes(png)
            bad=source/"icons/b.png";bad.parent.mkdir();bad.write_text("invalid")
            report=local.prepare(inv,source,root/"out")
            self.assertEqual(report["categories"]["icons"],{"expected":4,"ready":2,"missing":1,"invalid":1,"bytes":len(png)*2})
            self.assertFalse(report["complete"])
            self.assertEqual((root/"out/icons/a.webp").read_bytes(),png)
            self.assertFalse((root/"out/icons/hr.png").exists())
            self.assertFalse((root/"out/icons/b.png").exists())
            with self.assertRaises(FileExistsError): local.prepare(inv,source,root/"out")
            with self.assertRaises(ValueError): local.prepare(inv,source,root/"invalid",mapping=[{"url":url(58),"file":"../outside.png"}])
            bad.write_bytes(png)
            (tex.parent/"000058_hr1.png").write_bytes(png)
            full=local.prepare(inv,source,root/"full")
            self.assertTrue(full["complete"])
            self.assertEqual(full["categories"]["icons"]["ready"],4)
            self.assertEqual(json.loads((root/"full/coverage-report.json").read_text()),full)

    def test_icon_export_plan_and_game_directory(self):
        import export_assets as export
        with tempfile.TemporaryDirectory() as t:
            root=Path(t)
            sqpack=root/"game"/"sqpack"
            (sqpack/"ffxiv").mkdir(parents=True)
            self.assertEqual(export.sqpack_path(root),sqpack.resolve())
            self.assertEqual(export.sqpack_path(sqpack),sqpack.resolve())
            rows=[]
            for n in range(50,56):
                for fmt in ("png","webp"):
                    rows.append({"url":f"https://v2.xivapi.com/api/asset?format={fmt}&path=ui%2Ficon%2F000000%2F{n:06d}.tex","file":f"icons/{n}.{fmt}"})
            paths,selected=export.icon_plan(rows,3)
            self.assertEqual(len(paths),3)
            self.assertEqual(len(selected),6)
            self.assertEqual(paths[0],"ui/icon/000000/000050.tex")
            self.assertEqual(paths[-1],"ui/icon/000000/000055.tex")
            self.assertEqual(len(export.icon_plan(rows,0)[0]),6)
            with self.assertRaises(SystemExit): export.sqpack_path(root/"missing")

if __name__=="__main__":
    unittest.main()
