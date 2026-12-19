import hashlib, hmac, json, tempfile, unittest
from pathlib import Path
from transform90.domain import initial_state, targets_for, wire
from transform90.analytics import checks, milestones, weekly
from transform90.agent import ProgressAgent
from transform90.storage import LocalRepository, SheetsRepository, Conflict
from transform90.service import Tracker

class ProjectTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.repo=LocalRepository(Path(self.tmp.name)/"state.json")
        self.service=Tracker(self.repo)
    def tearDown(self): self.tmp.cleanup()
    def test_plan_schedule_and_start(self):
        state=initial_state()
        self.assertEqual(targets_for(state.plan,"2027-01-05").gym,"Chest")
        self.assertEqual(targets_for(state.plan,"2027-01-08").run,"Rest")
        self.assertEqual(targets_for(state.plan,"2027-01-09").run,"Long run")
        self.assertEqual(milestones(state)[-1]["date"],"2027-04-04")
    def test_save_and_revision(self):
        first,review=self.service.checkin("2027-01-05",{"weight":105,"habits":{"abc":True}},None)
        self.assertEqual(first.state.entries["2027-01-05"].weight,"105")
        self.assertEqual(self.repo.read().revision,first.revision)
        self.assertFalse(review["auto_changes"])
        with self.assertRaises(Conflict):self.service.checkin("2027-01-05",{"weight":104},None)
        second,_=self.service.checkin("2027-01-05",{"habits":{"serum":True}},first.revision)
        self.assertEqual(second.state.entries["2027-01-05"].habits,{"abc":True,"serum":True})
    def test_snapshot_and_approval(self):
        first,_=self.service.checkin("2027-01-05",{"burpees":"40"},None)
        with self.assertRaises(ValueError): self.service.update_plan({"burpees":"50"},first.revision,False)
        second=self.service.update_plan({"burpees":"50"},first.revision,True)
        self.assertEqual(second.state.entries["2027-01-05"].targets.burpees,100)
        self.assertEqual(targets_for(second.state.plan,"2027-01-06").burpees,50)
    def test_missing_not_zero_and_recovery(self):
        state=initial_state();self.assertIsNone(weekly(state,"2027-01-05")["weight"]["mean"])
        self.assertTrue(all(c["status"]=="not_logged" for c in checks(state,"2027-01-05")))
        first,_=self.service.checkin("2027-01-05",{"recovery":True,"habits":{"serum":False}},None)
        found=checks(first.state,"2027-01-05")
        self.assertNotIn("burpees",{c["habit"] for c in found})
        self.assertEqual(next(c for c in found if c["habit"]=="serum")["status"],"missed")
    def test_signature(self):
        repo=SheetsRepository("https://script.google.com/macros/s/TEST/exec","x"*40,"a"*64)
        env=repo.envelope("read")
        expected=hmac.new(b"x"*40,f"{env['ts']}\n{env['nonce']}\n{env['payload']}".encode(),hashlib.sha256).hexdigest()
        self.assertEqual(env["signature"],expected)
        self.assertEqual(json.loads(env["payload"])["owner"],"a"*64)
        self.assertNotEqual(env["nonce"],repo.envelope("read")["nonce"])
    def test_agent_has_no_private_notes(self):
        first,review=self.service.checkin("2027-01-05",{"notes":"PRIVATE TEST","weight":"105"},None)
        self.assertNotIn("PRIVATE TEST",json.dumps(review))
        self.assertTrue(all(p["requires_approval"] for p in review["proposals"]))
    def test_invalid_date_or_metric(self):
        with self.assertRaises(ValueError): self.service.checkin("2027-01-04",{},None)
        with self.assertRaises(ValueError): self.service.checkin("2027-01-05",{"weight":-2},None)

if __name__=="__main__":unittest.main()
