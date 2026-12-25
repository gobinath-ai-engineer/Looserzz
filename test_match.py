"""Run with python3 test_match.py from the project directory."""
import json, os, sqlite3, subprocess, sys, tempfile, time
from pathlib import Path
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from rules import score
from backup import copy

def test(fmt):
    with tempfile.TemporaryDirectory() as tmp:
        db=Path(tmp)/"contest"
        proc=subprocess.Popen([sys.executable,"server.py"],env={**os.environ,"DATABASE":str(db),"ADMIN_KEY":"sample","PORT":"18131"},stderr=subprocess.DEVNULL)
        def api(path,data=None,key=""):
            req=Request("http://localhost:18131/api/"+path,data=json.dumps(data).encode() if data else None,headers={"Content-Type":"application/json","Authorization":key})
            return json.load(urlopen(req))
        try:
            for _ in range(80):
                try:api("state");break
                except OSError:time.sleep(.03)
            assert api("rules")[fmt]["balls"] == (10 if fmt=="T20" else 20)
            for key in ("","incorrect"):
                try:api("admin",{"unlock":True},key);raise AssertionError("invalid admin key accepted")
                except HTTPError as err:assert err.code==400
            assert api("admin",{"unlock":True},"sample")=={"ok":True}
            assert api("state") is None
            roles=("BAT","WK","AR","BOWL")
            players=[dict(name=f"Player {i}",role=roles[i%4]) for i in range(22)]
            api("setup",dict(teams=["Falcons","Tigers"],format=fmt,players=players,deadline=time.time()+100),"sample")
            toss=dict(winner=0,decision="bowl")
            for payload,key in ((toss,""),(dict(winner=2,decision="bat"),"sample")):
                try:api("toss",payload,key);raise AssertionError("invalid toss update accepted")
                except HTTPError as err:assert err.code==400
            api("toss",toss,"sample")
            assert api("state")["toss"]=={**toss,"firstBatting":1}
            picks=[*range(10),11]
            entry=dict(phone="0000000000",name="Test",picks=picks,cap=0,vice=1)
            for invalid in (list(range(11)),[i for i in range(22) if players[i]["role"]!="BOWL"][:11]):
                try:api("entry",{**entry,"picks":invalid});raise AssertionError("invalid XI accepted")
                except HTTPError as err:assert err.code==400
            token=api("entry",entry)["token"]
            assert "picks" not in api("state")["board"][0]
            with sqlite3.connect(db) as conn:
                m=json.loads(conn.execute("select data from contest").fetchone()[0]);m["deadline"]=time.time()-1
                conn.execute("update contest set data=?",(json.dumps(m),))
            stats=[dict(runs=50,balls=30,fours=4,sixes=2,out=0)]+[{} for _ in range(21)]
            stats[12]=dict(runs=0,out=0,duck=1)
            stats[13]=dict(runs=0,out=1)
            data=dict(stats=stats,version=0,battingSide=1,label="Tigers 50/0 · 5 overs",final=False)
            try:api("scores",{**data,"stats":[{"out":2},*stats[1:]]},"sample");raise AssertionError("invalid dismissal accepted")
            except HTTPError as err:assert err.code==400
            api("scores",data,"sample")
            live=api("state")
            assert live["battingSide"]==1 and live["points"][12]["Duck"]==0
            assert live["points"][13]["Duck"]==(-3 if fmt=="ODI" else -2)
            try:api("scores",data,"sample");raise AssertionError("stale update accepted")
            except HTTPError as err:assert err.code==400
            data.update(version=1,battingSide=0,final=True);api("scores",data,"sample")
            state=api("state");row=state["board"][0]
            assert row["total"]==(184 if fmt=="ODI" else 180) and row["picks"]==picks and "phone" not in row
            assert state["teams"]==["Falcons","Tigers"]
            assert state["updatedAt"] and state["label"]==data["label"] and state["final"] and state["battingSide"]==0
            try:api("toss",toss,"sample");raise AssertionError("final toss updated")
            except HTTPError as err:assert err.code==400
            copy(db,Path(tmp)/"backup");copy(Path(tmp)/"backup",Path(tmp)/"restored")
            with sqlite3.connect(Path(tmp)/"restored") as c:assert c.execute("select token from entries").fetchone()==(token,)
        finally:proc.terminate();proc.wait()
if __name__=="__main__":
    for fmt in ("T20","ODI"):test(fmt)
    assert score({"dots":6},"BAT","T20",True)["Dots"]==6
    assert "Dots" not in score({"dots":6},"BAT","ODI")
    print("Both formats, public rules, admin sign-in, lineup limits, toss, batting status, scoring, lock privacy, finalisation and restore passed.")
