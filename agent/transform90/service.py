"""Application services: data changes are explicit; agents cannot write targets."""
from __future__ import annotations
from .domain import Entry, Plan, State, day_number, targets_for, wire
from .storage import Repository, Conflict
from .agent import ProgressAgent

class Tracker:
    def __init__(self,repo:Repository,agent:ProgressAgent|None=None):
        self.repo=repo; self.agent=agent or ProgressAgent()
    def checkin(self,day:str,patch:dict,expected_revision:str|None):
        snap=self.repo.read()
        if snap.revision!=expected_revision: raise Conflict("Reload before saving.")
        if not 1<=day_number(snap.state.plan.start,day)<=90: raise ValueError("Date outside the 90-day plan.")
        if "targets" in patch: raise ValueError("Targets are captured automatically at first check-in.")
        existing=snap.state.entries.get(day) or Entry()
        base=wire(existing)
        # Partial habit updates should never erase another habit.
        if "habits" in patch: patch={**patch,"habits":{**existing.habits,**patch["habits"]}}
        entry=Entry.model_validate({**base,**patch})
        if not existing.targets: entry.targets=targets_for(snap.state.plan,day)
        new=snap.state.model_copy(deep=True);new.entries[day]=entry
        result=self.repo.write(new,expected_revision)
        # A failed agent must never invalidate a successful journal save.
        try: review=self.agent.review(result.state,day,result.revision)
        except Exception: review={"status":"review_unavailable","auto_changes":False}
        return result,review
    def update_plan(self,patch:dict,expected_revision:str|None,confirmed:bool):
        if not confirmed: raise ValueError("Explicit confirmation required for plan updates.")
        snap=self.repo.read()
        if snap.revision!=expected_revision: raise Conflict("Reload before updating the plan.")
        plan=Plan.model_validate({**wire(snap.state.plan),**patch})
        new=snap.state.model_copy(deep=True);new.plan=plan
        return self.repo.write(new,expected_revision)
