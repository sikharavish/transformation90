"""Agent orchestration: event -> read tools -> observe -> propose -> human review.
No automatic exercise, nutrition, medication, or hair-treatment changes.
"""
from __future__ import annotations
from dataclasses import dataclass, asdict
from typing import Protocol
from .domain import State
from .analytics import weekly, milestones

@dataclass(frozen=True)
class Proposal:
    category: str
    evidence: str
    action: str
    requires_approval: bool = True

class Reasoner(Protocol):
    def propose(self, observations: dict) -> list[Proposal]: ...

class RuleReasoner:
    """Executable offline baseline; swap for approved LLM reasoner later."""
    def propose(self, o):
        actions=[]
        for label in ("body","hair"):
            group=o[label]
            if group["not_logged"]:
                actions.append(Proposal(label,f"{group['not_logged']} planned items have no recorded actual.",
                    "Review unlogged entries; mark only actual activity or a planned recovery day."))
            if group["missed"]:
                actions.append(Proposal(label,f"{group['missed']} recorded habits were below the configured target.",
                    "Review schedule, recovery and target suitability; do not compensate by doubling workouts or intake."))
        if o["logged_days"]==0:
            actions.append(Proposal("body","No check-ins recorded in this review window.","Record a baseline and daily actuals when the plan begins."))
        elif o["weight"]["observations"]<2:
            actions.append(Proposal("body","Fewer than two weight readings.","Collect consistent measurements before interpreting change."))
        if o["hairDensity"]["observations"]<2:
            actions.append(Proposal("hair","Fewer than two hair-density observations.","Record comparable photos or observations under the same lighting; avoid predicting regrowth."))
        return actions

class ProgressAgent:
    def __init__(self,reasoner: Reasoner|None=None): self.reasoner=reasoner or RuleReasoner()
    def review(self,state: State,day: str,revision: str|None):
        data=weekly(state,day)
        # Only aggregate evidence enters the reasoning layer, not photos, private notes or identifiers.
        observations={k:v for k,v in data.items() if k not in ("checks","days")}
        return {"trigger":"checkin.saved_or_review.requested","source_revision":revision,
            "as_of":day,"observations":observations,"milestones":milestones(state),
            "proposals":[asdict(p) for p in self.reasoner.propose(observations)],
            "mode":"read_only_proposals","auto_changes":False}
