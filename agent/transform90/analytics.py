"""Deterministic, auditable tools. Unknown values remain unknown."""
from __future__ import annotations
from collections import Counter
from statistics import mean
from .domain import State, Entry, HABITS, add_days, day_number, measured, targets_for

def checks(state: State, day: str) -> list[dict]:
    e=state.entries.get(day)
    t=(e.targets if e else None) or targets_for(state.plan,day)
    out=[]
    def put(key,category,actual,target,done):
        out.append({"habit":key,"category":category,"actual":actual,"target":target,
                    "status":"not_logged" if actual is None else "complete" if done else "missed"})
    def metric(key,value,target,cat="body",any_positive=False):
        n=measured(value)
        if target>0 or any_positive:
            put(key,cat,n,target,n is not None and (n>0 if any_positive and target==0 else n>=target))
    if not (e and e.recovery):
        if t.run!="Rest": metric("run",e.runKm if e else None,t.runKm,any_positive=True)
        if t.gym!="Rest":
            actual=None if not e or not e.sets else sum(1 for s in e.sets if s.exercise.strip() and (measured(s.sets) or 0)>0 and (measured(s.reps) or 0)>0)
            put("strength","body",actual,1,actual is not None and actual>0)
        metric("burpees",e.burpees if e else None,t.burpees)
    metric("protein",e.protein if e else None,t.protein)
    metric("seaBuckthorn",e.seaBuckthorn if e else None,t.seaBuckthorn)
    for habit in t.habits:
        value=e.habits.get(habit) if e else None
        put(habit,"hair" if HABITS.get(habit)=="hair" else "nutrition",value,True,value is True)
    return out

def weekly(state: State, end: str) -> dict:
    last=min(90,day_number(state.plan.start,end))
    days=[add_days(state.plan.start,i-1) for i in range(max(1,last-6),last+1)]
    all_checks=[{"date":d,**c} for d in days for c in checks(state,d)]
    result={}
    for label, cats in {"body":{"body","nutrition"},"hair":{"hair"}}.items():
        relevant=[x for x in all_checks if x["category"] in cats]
        counts=Counter(x["status"] for x in relevant)
        result[label]={"complete":counts["complete"],"missed":counts["missed"],"not_logged":counts["not_logged"],
                       "planned":len(relevant),"adherence_pct":round(100*counts["complete"]/len(relevant),1) if relevant else None}
    logged=[state.entries[d] for d in days if d in state.entries]
    for name in ["weight","protein","sleep","hairShedding","hairDensity"]:
        values=[measured(getattr(e,name)) for e in logged]; values=[x for x in values if x is not None]
        result[name]={"mean":round(mean(values),2) if values else None,"observations":len(values)}
    result.update(days=days,logged_days=len(logged),checks=all_checks)
    return result

def milestones(state: State) -> list[dict]:
    output=[]
    for day_index in (1,30,60,90):
        target=add_days(state.plan.start,day_index-1)
        # Exact checkpoint only, not a guess or extrapolation.
        e=state.entries.get(target)
        output.append({"day":day_index,"date":target,
            "body":{k:measured(getattr(e,k)) if e else None for k in ("weight","waist","chest","arm","hips","thigh")},
            "hair":{k:measured(getattr(e,k)) if e else None for k in ("hairShedding","hairDensity")},
            "recorded":e is not None,"photo_available":any(target in k for k in state.photos)})
    return output
