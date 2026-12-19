"""Run with python -m transform90.cli demo, review, or serve."""
import argparse,json,os
from .storage import LocalRepository,repository
from .service import Tracker
from .agent import ProgressAgent

def main():
    p=argparse.ArgumentParser(description=__doc__)
    sub=p.add_subparsers(dest="command",required=True)
    sub.add_parser("demo",help="Synthetic check-in, separate local sample file")
    r=sub.add_parser("review");r.add_argument("--day",default="2027-01-05")
    s=sub.add_parser("serve");s.add_argument("--port",type=int,default=8000)
    args=p.parse_args()
    if args.command=="serve":
        import uvicorn
        uvicorn.run("transform90.api:app",host="127.0.0.1",port=args.port)
    elif args.command=="demo":
        repo=LocalRepository(".local/demo-synthetic.json"); before=repo.read()
        snap,review=Tracker(repo).checkin("2027-01-05",{"weight":"105","runKm":"3","protein":"90",
             "habits":{"abc":True,"serum":True},"notes":"Synthetic demo; not a real check-in."},before.revision)
        print(json.dumps({"synthetic":True,"revision":snap.revision,"review":review},indent=2))
    else:
        snap=repository().read()
        print(json.dumps(ProgressAgent().review(snap.state,args.day,snap.revision),indent=2))
if __name__=="__main__":main()
