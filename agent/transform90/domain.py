"""Wire-compatible data model; no implicit zero-fill for unlogged measurements."""
from __future__ import annotations
from datetime import date, timedelta
from typing import Any
from math import isfinite
from pydantic import BaseModel, ConfigDict, field_validator, model_validator

HABITS = {"oats": "nutrition", "abc": "nutrition", "methi": "nutrition",
          "serum": "hair", "amla": "hair", "curd": "hair", "oil": "hair", "hairOil": "hair"}
NUMERICS = ("runKm","runMin","burpees","protein","seaBuckthorn","weight","waist","chest","arm","hips","thigh","sleep","hairShedding","hairDensity")

def measured(value: Any) -> float | None:
    if value is None or value == "" or isinstance(value, bool):
        return None
    try:
        n = float(value)
        return n if isfinite(n) and n >= 0 else None
    except (ValueError, TypeError):
        return None

def day_number(start: str, day: str) -> int:
    return (date.fromisoformat(day)-date.fromisoformat(start)).days+1

def add_days(day: str, offset: int) -> str:
    return (date.fromisoformat(day)+timedelta(days=offset)).isoformat()

class WireModel(BaseModel):
    model_config = ConfigDict(extra="allow")

class Exercise(WireModel):
    exercise: str = ""
    weight: str = ""
    sets: str = ""
    reps: str = ""

    @field_validator("weight","sets","reps",mode="before")
    @classmethod
    def numeric(cls, value):
        if value in ("", None): return ""
        if measured(value) is None: raise ValueError("expected nonnegative number")
        return str(value)

class Targets(WireModel):
    run: str
    runKm: float = 0
    gym: str
    burpees: float = 0
    protein: float = 0
    seaBuckthorn: float = 0
    habits: list[str] = []

class DayPlan(WireModel):
    run: str
    gym: str
    habits: list[str] = []

class Plan(WireModel):
    start: str = "2027-01-05"
    runKm: str = "4"
    longRunKm: str = ""
    burpees: str = "100"
    protein1: str = "105"
    protein2: str = ""
    protein3: str = ""
    seaBuckthorn: str = "10"
    schedule: list[DayPlan]
    exercises: dict[str,list[Exercise]] = {}
    @field_validator("start")
    @classmethod
    def valid_date(cls,v): return date.fromisoformat(v).isoformat()
    @field_validator("runKm","longRunKm","burpees","protein1","protein2","protein3","seaBuckthorn",mode="before")
    @classmethod
    def numeric(cls,value):
        if value in ("",None): return ""
        if measured(value) is None: raise ValueError("expected nonnegative number")
        return str(value)
    @model_validator(mode="after")
    def seven_days(self):
        if len(self.schedule)!=7: raise ValueError("schedule must contain Sun–Sat")
        return self

class Entry(WireModel):
    runKm: str = ""; runMin: str = ""; burpees: str = ""; protein: str = ""; seaBuckthorn: str = ""
    weight: str = ""; waist: str = ""; chest: str = ""; arm: str = ""; hips: str = ""; thigh: str = ""
    sleep: str = ""; energy: str = ""; hairShedding: str = ""; hairDensity: str = ""; scalp: str = ""
    habits: dict[str,bool] = {}; sets: list[Exercise] = []; meals: str = ""; notes: str = ""; hairNotes: str = ""
    recovery: bool = False
    targets: Targets | None = None
    @field_validator(*NUMERICS, mode="before")
    @classmethod
    def numeric(cls,v):
        if v in ("",None): return ""
        if measured(v) is None: raise ValueError("expected nonnegative number")
        return str(v)

class State(WireModel):
    plan: Plan
    entries: dict[str,Entry] = {}
    photos: dict[str,str] = {}
    @model_validator(mode="after")
    def valid_entries(self):
        for day in self.entries: date.fromisoformat(day)
        if len(self.entries)>365: raise ValueError("maximum 365 entries")
        return self

def initial_state() -> State:
    return State(plan=Plan(schedule=[
        DayPlan(run="Rest",gym="Rest",habits=["abc","methi","serum","amla"]),
        DayPlan(run="Rest",gym="Rest",habits=["abc","methi","serum","curd"]),
        DayPlan(run="Run",gym="Chest",habits=["abc","methi","serum","oats","oil"]),
        DayPlan(run="Run",gym="Back",habits=["abc","methi","serum"]),
        DayPlan(run="Run",gym="Legs",habits=["abc","methi","serum","oats","curd"]),
        DayPlan(run="Rest",gym="Rest",habits=["abc","methi","serum","oil"]),
        DayPlan(run="Long run",gym="Biceps",habits=["abc","methi","serum","oats"]),
    ], exercises={name:[Exercise(exercise=x) for x in items] for name,items in {
        "Chest":["Bench press","Incline dumbbell press","Cable fly"],"Legs":["Squat","Leg press","Leg curl"],
        "Back":["Lat pulldown","Seated row","Deadlift"],"Biceps":["Barbell curl","Hammer curl"]
    }.items()}))

def targets_for(plan: Plan, day: str) -> Targets:
    idx=day_number(plan.start,day)
    scheduled=plan.schedule[(date.fromisoformat(day).weekday()+1)%7]
    protein=plan.protein1 if idx<=30 else plan.protein2 if idx<=60 else plan.protein3
    return Targets(run=scheduled.run, gym=scheduled.gym, habits=scheduled.habits.copy(),
        runKm=measured(plan.longRunKm if scheduled.run=="Long run" else plan.runKm) or 0,
        burpees=measured(plan.burpees) or 0, protein=measured(protein) or 0, seaBuckthorn=measured(plan.seaBuckthorn) or 0)

def wire(model: BaseModel) -> dict:
    return model.model_dump(mode="json",exclude_none=True)
