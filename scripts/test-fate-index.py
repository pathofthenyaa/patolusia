import importlib.util
import pathlib
import unittest

spec=importlib.util.spec_from_file_location("fate",pathlib.Path(__file__).with_name("update-fate-index.py"))
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

class Tests(unittest.TestCase):
    def setUp(self):
        self.rows=[{"id":i,"name":f"FATE {i}","level":1,"zone":"Zone" if i<=800 else None} for i in range(1,1001)]

    def test_source_mapping(self):
        f={"1":{"name":{"en":" Event "},"level":10,"position":{"zoneid":2}},"2":{"name":{"en":"Unknown"},"level":2},"3":{"name":{"en":""},"level":0}}
        rows=m.compile_rows(f,{"2":{"en":"Zone"}},{"1":{}})
        self.assertEqual(rows,[{"id":1,"name":"Event","level":10,"zone":"Zone"},{"id":2,"name":"Unknown","level":2,"zone":None}])

    def test_noop_preserves_date_and_revision(self):
        old={"rows":self.rows,"updatedAt":"2026-01-01","sourceRevision":"old"}
        result,changed=m.build(old,list(reversed(self.rows)),[],"new","2026-12-10")
        self.assertFalse(changed)
        self.assertIs(result,old)

    def test_changed_rows_update_date(self):
        old={"rows":self.rows,"updatedAt":"2026-01-01"}
        rows=[*self.rows,{"id":1001,"name":"New","level":10,"zone":None}]
        result,changed=m.build(old,rows,[],"new","2026-12-10")
        self.assertTrue(changed)
        self.assertEqual(result["updatedAt"],"2026-12-10")

    def test_initial_metadata_migration(self):
        result,changed=m.build({"rows":self.rows},self.rows,[],"revision","2026-12-10")
        self.assertTrue(changed)
        self.assertEqual(result["sourceRevision"],"revision")

    def test_reject_duplicate_and_loss(self):
        for rows in [self.rows+[self.rows[0]],self.rows[:900],[dict(r,zone=None) for r in self.rows]]:
            with self.assertRaises(ValueError):
                m.validate(rows,self.rows)

if __name__=="__main__":
    unittest.main()
