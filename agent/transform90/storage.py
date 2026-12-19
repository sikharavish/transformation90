"""Repository abstraction: optimistic concurrency, private local demo or signed Sheets bridge."""
from __future__ import annotations
from dataclasses import dataclass
from typing import Protocol
import os, json, time, hashlib, hmac, uuid, tempfile, threading, re
from pathlib import Path
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError, URLError
from urllib.parse import urlparse
from .domain import State, initial_state, wire

class StorageError(RuntimeError): pass
class Conflict(StorageError): pass
@dataclass(frozen=True)
class Snapshot:
    state: State
    revision: str | None
    saved_at: str | None = None

class Repository(Protocol):
    def read(self) -> Snapshot: ...
    def write(self, state: State, expected: str|None) -> Snapshot: ...

class LocalRepository:
    """Single-process demo. Atomic replace; use Sheets revision checks in live mode."""
    def __init__(self,path: str|Path):
        self.path=Path(path); self.lock=threading.RLock()
    def read(self):
        with self.lock:
            if not self.path.exists(): return Snapshot(initial_state(),None)
            obj=json.loads(self.path.read_text(encoding="utf-8"))
            return Snapshot(State.model_validate(obj["data"]),obj["revision"],obj["savedAt"])
    def write(self,state,expected):
        with self.lock:
            now=self.read()
            if now.revision!=expected: raise Conflict("Reload: a newer save exists.")
            from datetime import datetime, timezone
            revision=str(uuid.uuid4()); saved=datetime.now(timezone.utc).isoformat()
            self.path.parent.mkdir(parents=True,exist_ok=True)
            f=None
            try:
                with tempfile.NamedTemporaryFile("w",encoding="utf-8",dir=self.path.parent,delete=False) as file:
                    f=file.name; json.dump({"data":wire(state),"revision":revision,"savedAt":saved},file,ensure_ascii=False)
                os.chmod(f,0o600); os.replace(f,self.path)
            finally:
                if f and os.path.exists(f): os.unlink(f)
            return Snapshot(state,revision,saved)

class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl): return None

class SheetsRepository:
    """Compatible with Project90Bridge.gs, but never sends credentials to redirect hosts."""
    def __init__(self,url: str,secret: str,owner: str):
        if not re.fullmatch(r"https://script\.google\.com/macros/s/[A-Za-z0-9_-]+/exec",url):
            raise ValueError("Expected official HTTPS Apps Script /exec URL.")
        if len(secret)<32 or not re.fullmatch(r"[a-f0-9]{64}",owner):
            raise ValueError("Missing bridge secret or existing tracker owner fingerprint.")
        self.url=url; self.secret=secret; self.owner=owner; self.opener=build_opener(NoRedirect())
    def envelope(self,op: str,**kw):
        payload=json.dumps({"op":op,"owner":self.owner,**kw},separators=(",",":"),ensure_ascii=False,allow_nan=False)
        ts=int(time.time()*1000); nonce=str(uuid.uuid4())
        signature=hmac.new(self.secret.encode(),f"{ts}\n{nonce}\n{payload}".encode(),hashlib.sha256).hexdigest()
        return {"ts":ts,"nonce":nonce,"payload":payload,"signature":signature}
    def _call(self,op,**kw):
        req=Request(self.url,json.dumps(self.envelope(op,**kw)).encode(),{"Content-Type":"application/json"},method="POST")
        try:
            try: response=self.opener.open(req,timeout=25)
            except HTTPError as err:
                if err.code not in (301,302,303): raise
                location=err.headers.get("Location",""); parsed=urlparse(location)
                if parsed.scheme!="https" or parsed.hostname!="script.googleusercontent.com" or parsed.username or parsed.password:
                    raise StorageError("Google authorization incomplete or unsafe redirect.")
                # ContentService returns the result via GET; do not forward the signed body.
                response=self.opener.open(Request(location,method="GET"),timeout=20)
            with response:
                result=json.loads(response.read(2_000_000).decode())
        except (URLError,ValueError,OSError) as exc:
            raise StorageError("Google Sheets response not verified; reload before retrying.") from exc
        if not isinstance(result,dict) or result.get("ok") is not True:
            if isinstance(result,dict) and result.get("code")=="conflict": raise Conflict("A newer spreadsheet save exists.")
            raise StorageError("Google Sheets did not acknowledge the operation.")
        return result
    def read(self):
        r=self._call("read")
        # Deliberately do not initialize a live workbook before the Site has migrated.
        if r.get("data") is None: raise StorageError("Live workbook not initialized; save your existing Site once first.")
        return Snapshot(State.model_validate(r["data"]),r.get("revision"),r.get("savedAt"))
    def write(self,state,expected):
        if expected is None: raise StorageError("Live workbook must be initialized by the Site first.")
        r=self._call("write",data=wire(state),revision=expected)
        return Snapshot(state,r["revision"],r.get("savedAt"))
    def ping(self): return self._call("ping")

def repository() -> Repository:
    mode=os.environ.get("TRANSFORM90_STORAGE","local")
    if mode=="local": return LocalRepository(os.environ.get("TRANSFORM90_LOCAL_FILE",".local/state.json"))
    if mode=="sheets":
        return SheetsRepository(os.environ["GOOGLE_SHEETS_BRIDGE_URL"],os.environ["GOOGLE_SHEETS_BRIDGE_SECRET"],
             os.environ["TRANSFORM90_OWNER_FINGERPRINT"])
    raise ValueError("Invalid TRANSFORM90_STORAGE")
