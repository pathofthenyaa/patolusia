"""Offline regression tests for resumable Armoury scanning."""
import importlib.util
import pathlib
import unittest
from unittest.mock import patch

spec=importlib.util.spec_from_file_location("updater",pathlib.Path(__file__).with_name("update-armoury-index.py"))
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

A=m.BASE+"/en/a/"
B=m.BASE+"/en/b/"
C=m.BASE+"/en/c/"
P1=m.BASE+"/en/"
P2=m.BASE+"/en/page/2/"
cards={P1:({A:"A",B:"B"},{2}),P2:({C:"C"},{1})}

class Site:
    def __init__(self): self.calls=[]
    def page(self,url):
        self.calls.append(url)
        return url

class ScanTests(unittest.TestCase):
    def setUp(self):
        self.site=Site()
        self.a=patch.object(m,"catalog",side_effect=lambda page,url:cards[page])
        self.b=patch.object(m,"detail",side_effect=lambda page,url,name,ids:{"name":name})
        self.a.start();self.b.start()
        self.addCleanup(self.a.stop);self.addCleanup(self.b.stop)

    def test_batch_resume_and_stop_at_end(self):
        sets={A:{"name":"A"}}
        state={}
        m.scan_batch(sets,state,self.site,{},2)
        self.assertEqual(self.site.calls,[P1,B])
        self.assertFalse(state["cycleComplete"])
        m.scan_batch(sets,state,self.site,{},1)
        self.assertEqual(state["page"],1)
        self.assertEqual(state["pending"],{C:"C"})
        self.assertFalse(state["cycleComplete"])
        self.assertEqual(state["cycle"],0)
        m.scan_batch(sets,state,self.site,{},120)
        self.assertTrue(state["cycleComplete"])
        self.assertEqual(state["cycle"],1)
        self.assertEqual(self.site.calls,[P1,B,P2,C])
        self.assertEqual(set(sets),{A,B,C})

    def test_incremental_only_catalogue_pages_when_unchanged(self):
        sets={x:{"name":n} for x,n in [(A,"A"),(B,"B"),(C,"C")]}
        state={"schema":2,"page":1,"pending":{},"cycle":1,"cycleComplete":True}
        m.scan_batch(sets,state,self.site,{},120)
        self.assertEqual(self.site.calls,[P1,P2])
        self.assertEqual(state["cycle"],2)
        self.assertTrue(state["cycleComplete"])

    def test_new_set_on_later_page_not_missed(self):
        sets={A:{"name":"A"},B:{"name":"B"}}
        state={}
        m.scan_batch(sets,state,self.site,{},120)
        self.assertEqual(self.site.calls,[P1,P2,C])
        self.assertIn(C,sets)

    def test_legacy_final_pending_and_known_skip(self):
        sets={C:{"name":"C"}}
        state={"page":1,"pending":{C:"C"},"cycle":1}
        m.scan_batch(sets,state,self.site,{},120)
        self.assertEqual(self.site.calls,[])
        self.assertEqual(state["cycle"],1)
        self.assertTrue(state["cycleComplete"])

    def test_manual_refresh_revisits_known_details(self):
        sets={A:{"name":"old"}}
        state={}
        m.scan_batch(sets,state,self.site,{},120,False)
        self.assertEqual(self.site.calls,[P1,A,B,P2,C])
        self.assertEqual(sets[A],{"name":"A"})

    def test_unmapped_is_deferred_and_other_sets_are_saved(self):
        state={}
        sets={}
        def parse(page,url,name,ids):
            if url==B: raise m.UnmappedLodestone("123456789ab")
            return {"name":name}
        with patch.object(m,"detail",side_effect=parse):
            m.scan_batch(sets,state,self.site,{},120)
        self.assertEqual(set(sets),{A,C})
        self.assertTrue(state["cycleComplete"])
        self.assertEqual(state["unresolved"],{B:{"name":"B","hash":"123456789ab"}})
        self.site.calls.clear()
        m.scan_batch(sets,state,self.site,{},120)
        self.assertEqual(self.site.calls,[P1,B,P2])
        self.assertEqual(state["unresolved"],{})
        self.assertEqual(set(sets),{A,B,C})

    def test_verified_override_and_conflict_guard(self):
        rows=[""]*41000
        for i,h in m.KNOWN.items(): rows[i-1]=h
        self.assertEqual(m.dictionary("\n".join(rows)+"\n")["1a2a4866dba"],17470)
        rows[17469]="11111111111"
        with self.assertRaises(ValueError):
            m.dictionary("\n".join(rows)+"\n")

    def test_error_does_not_finish_batch(self):
        self.b.stop()
        with patch.object(m,"detail",side_effect=ValueError("blocked")):
            state={}
            with self.assertRaises(ValueError):
                m.scan_batch({},state,self.site,{},120)
            self.assertFalse(state.get("cycleComplete",False))

if __name__=="__main__":
    unittest.main()
