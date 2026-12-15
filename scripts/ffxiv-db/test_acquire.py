import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location("acquire", Path(__file__).with_name("acquire.py"))
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

class AcquisitionTests(unittest.TestCase):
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
if __name__=="__main__":
    unittest.main()
