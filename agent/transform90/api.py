"""FastAPI boundary. Local demo is loopback-only; live access requires a secret token."""
from __future__ import annotations
from datetime import date
from zoneinfo import ZoneInfo
from datetime import datetime
import hmac, os
from fastapi import FastAPI, HTTPException, Depends, Header, Request
from pydantic import BaseModel
from .storage import repository, StorageError, Conflict
from .domain import wire
from .service import Tracker
from .analytics import weekly, milestones
from .agent import ProgressAgent

app=FastAPI(title="Transform 90 AI",version="0.1.0")
def authorize(request:Request,authorization:str|None=Header(default=None)):
    token=os.environ.get("TRANSFORM90_API_TOKEN","")
    if token:
        actual=(authorization or "").removeprefix("Bearer ")
        if not hmac.compare_digest(token,actual): raise HTTPException(401,"Unauthorized")
    elif os.environ.get("TRANSFORM90_STORAGE","local")!="local" or not request.client or request.client.host not in ("127.0.0.1","::1"):
        raise HTTPException(503,"Configure an API token for live or remote access")
def tracker(): return Tracker(repository())
class Change(BaseModel):
    expected_revision:str|None
    patch:dict
    confirmed:bool=False

def day_today(): return datetime.now(ZoneInfo("Asia/Kolkata")).date().isoformat()
def error(e):
    if isinstance(e,Conflict): return HTTPException(409,str(e))
    if isinstance(e,StorageError): return HTTPException(503,str(e))
    if isinstance(e,(ValueError,TypeError)): return HTTPException(422,str(e))
    return HTTPException(500,"Operation failed")
def response(snap):
    return {"data":wire(snap.state),"revision":snap.revision,"savedAt":snap.saved_at}
@app.get("/health")
def health(): return {"status":"ok","mode":os.environ.get("TRANSFORM90_STORAGE","local")}
@app.get("/state",dependencies=[Depends(authorize)])
def get_state():
    try:return response(repository().read())
    except Exception as e: raise error(e)
@app.put("/checkins/{day}",dependencies=[Depends(authorize)])
def save(day:date,change:Change):
    try:
        saved,review=tracker().checkin(day.isoformat(),change.patch,change.expected_revision)
        return {**response(saved),"agent":review}
    except Exception as e: raise error(e)
@app.put("/plan",dependencies=[Depends(authorize)])
def plan(change:Change):
    try:return response(tracker().update_plan(change.patch,change.expected_revision,change.confirmed))
    except Exception as e:raise error(e)
@app.get("/weekly",dependencies=[Depends(authorize)])
def week(day:date|None=None):
    try:return weekly(repository().read().state,day.isoformat() if day else day_today())
    except Exception as e:raise error(e)
@app.get("/milestones",dependencies=[Depends(authorize)])
def phases():
    try:return milestones(repository().read().state)
    except Exception as e:raise error(e)
@app.get("/agent/review",dependencies=[Depends(authorize)])
def review(day:date|None=None):
    try:
        s=repository().read()
        return ProgressAgent().review(s.state,day.isoformat() if day else day_today(),s.revision)
    except Exception as e:raise error(e)
