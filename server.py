"""Single-match Looserzz API. Run with python3 server.py."""
import datetime as dt
import json
import os
import secrets
import sqlite3
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DB = os.environ.get("DATABASE", str(ROOT / "contest.sqlite"))
ADMIN = os.environ.get("ADMIN_KEY")
ORIGIN = os.environ.get("FRONTEND_ORIGIN", "")
FIELDS = "runs balls fours sixes duck out wickets special dots maidens conceded legal".split()
ROLES = ("WK", "BAT", "AR", "BOWL")
MAX_FROM_SIDE = 10

from rules import FORMATS, score

def require(ok, msg):
    if not ok: raise ValueError(msg)

def state(db):
    row=db.execute("select data from contest").fetchone()
    return json.loads(row[0]) if row else None

def now():
    return dt.datetime.now(dt.timezone.utc).timestamp()

def update(db, path, data, auth):
    m=state(db)
    if path in ("admin","setup","toss","scores"):
        require(bool(ADMIN) and secrets.compare_digest(auth,ADMIN),"Admin key required")
    if path=="admin":
        return dict(ok=True)
    if path=="setup":
        require(not m,"Match already published")
        players=data["players"]
        require(len(players)==22 and all(isinstance(p["name"],str) and 0<len(p["name"].strip())<=60 and p["role"] in ROLES for p in players),"Enter 11 names and roles per side")
        require({p["role"] for p in players}==set(ROLES),"Include a wicketkeeper, batter, all-rounder and bowler across the playing XIs")
        require(len({p["name"].strip().casefold() for p in players})==22,"Duplicate player")
        deadline=float(data["deadline"])
        require(now()<deadline<now()+366*86400,"Choose a future deadline")
        fmt=data.get("format")
        require(fmt in FORMATS,"Select T20 or ODI")
        teams=data.get("teams")
        require(isinstance(teams,list) and len(teams)==2 and all(isinstance(t,str) and 0<len(t.strip())<=48 for t in teams),"Enter two team names")
        teams=[t.strip() for t in teams]
        require(teams[0].casefold()!=teams[1].casefold(),"Choose different teams")
        m=dict(teams=teams,format=fmt,rulesVersion=2,players=players,deadline=deadline,stats=[{} for p in players],label="Awaiting score update",final=False,version=0)
        db.execute("insert into contest values (?)",(json.dumps(m),))
    elif path=="entry":
        require(m and now()<m["deadline"],"Entries are closed")
        picks=data["picks"]
        require(isinstance(picks,list) and len(picks)==len(set(picks))==11 and all(type(i)==int and 0<=i<22 for i in picks),"Select exactly 11 players")
        require(max(sum(i<11 for i in picks),sum(i>=11 for i in picks))<=MAX_FROM_SIDE,"Select players from both teams, up to 10 from either team")
        require({m["players"][i]["role"] for i in picks}==set(ROLES),"Select at least one wicketkeeper, batter, all-rounder and bowler")
        require(data["cap"] in picks and data["vice"] in picks and data["cap"]!=data["vice"],"Choose different leaders from your XI")
        name=data["name"].strip()
        phone=data["phone"].strip().removeprefix("+91")
        require(0<len(name)<=40 and len(phone)==10 and phone.isascii() and phone.isdigit(),"Enter a name and 10-digit Indian mobile number")
        token=auth or secrets.token_urlsafe(32)
        existing=db.execute("select token from entries where phone=?",(phone,)).fetchone()
        require(not existing or existing[0]==auth,"This number already has an entry")
        db.execute("insert into entries values (?,?,?) on conflict(token) do update set phone=excluded.phone,data=excluded.data",(token,phone,json.dumps(dict(name=name,picks=picks,cap=data["cap"],vice=data["vice"]))))
        return dict(token=token)
    elif path=="toss":
        require(m and not m["final"],"Toss updates close at finalisation")
        winner,decision=data["winner"],data["decision"]
        require(type(winner)==int and winner in (0,1) and decision in ("bat","bowl"),"Select the toss winner and their decision")
        m["toss"]=dict(winner=winner,decision=decision,firstBatting=winner if decision=="bat" else 1-winner)
        db.execute("update contest set data=?",(json.dumps(m),))
    elif path=="scores":
        require(m and now()>=m["deadline"] and not m["final"],"Scoring opens at the deadline and closes at finalisation")
        require(data["version"]==m["version"],"Scorecard changed. Reload before publishing.")
        stats=data["stats"]
        require(len(stats)==22,"Incomplete scorecard")
        for s in stats:
            require(isinstance(s,dict) and all(k in FIELDS and type(v)==int and 0<=v<=1000 for k,v in s.items()),"Invalid statistics")
            g=lambda k:s.get(k,0)
            if "out" in s:
                require(s["out"] in (0,1),"Dismissal must be 0 (not out) or 1 (out)")
                s["duck"]=int(s["out"]==1 and g("runs")==0)
            require(g("special")<=g("wickets")<=10 and g("duck")<=1 and not(g("duck") and g("runs")) and 4*g("fours")+6*g("sixes")<=g("runs") and g("dots")<=g("legal") and 6*g("maidens")<=g("legal"),"Check runs, wickets, dots and overs")
        label=data["label"].strip()
        require(0<len(label)<=80 and type(data["final"])==bool,"Enter an innings/update label")
        if m.get("rulesVersion")==2:
            require(all(not s.get("dots") for s in stats),"Dot balls are excluded")
        if "battingSide" in data:
            side=data["battingSide"]
            require(type(side)==int and side in (0,1),"Select the batting team")
            m["battingSide"]=side
        m.update(updatedAt=now(),stats=stats,label=label,final=data["final"],version=m["version"]+1)
        db.execute("update contest set data=?",(json.dumps(m),))
    else: raise ValueError("Unknown action")
    return dict(ok=True)

class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kw): super().__init__(*args,directory=str(ROOT/"web"),**kw)
    def end_headers(self):
        if ORIGIN and self.headers.get("Origin")==ORIGIN:
            self.send_header("Access-Control-Allow-Origin",ORIGIN)
            self.send_header("Access-Control-Allow-Headers","Content-Type, Authorization")
        self.send_header("Cache-Control","no-store")
        super().end_headers()
    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Methods","GET, POST, OPTIONS")
        self.end_headers()
    def sendjson(self,obj,status=200):
        self.send_response(status)
        self.send_header("Content-Type","application/json")
        self.end_headers()
        self.wfile.write(json.dumps(obj).encode())
    def do_GET(self):
        if self.path=="/api/rules": return self.sendjson(FORMATS)
        if self.path!="/api/state": return super().do_GET()
        with sqlite3.connect(DB) as db:
            m=state(db)
            if m:
                points=[score(s,p["role"],m.get("format","T20"),"rulesVersion" not in m) for s,p in zip(m["stats"],m["players"])]
                totals=[sum(p.values()) for p in points]
                board=[]
                for token,phone,raw in db.execute("select * from entries"):
                    e=json.loads(raw)
                    if token==self.headers.get("Authorization"): m["mine"]={**e,"phone":phone}
                    total=sum(totals[i] for i in e["picks"])+totals[e["cap"]]+0.5*totals[e["vice"]]
                    row=dict(name=e["name"],total=total)
                    if now()>=m["deadline"]: row.update(picks=e["picks"],cap=e["cap"],vice=e["vice"])
                    board.append(row)
                m.update(rule=FORMATS[m.get("format","T20")],points=points,board=sorted(board,key=lambda r:-r["total"]),locked=now()>=m["deadline"])
            self.sendjson(m)
    def do_POST(self):
        try:
            require(self.headers.get("Content-Type","").startswith("application/json"),"JSON required")
            n=int(self.headers.get("Content-Length",0))
            require(0<n<=50000,"Invalid request size")
            data=json.loads(self.rfile.read(n))
            with sqlite3.connect(DB) as db:
                db.execute("begin immediate")
                result=update(db,self.path.removeprefix("/api/"),data,self.headers.get("Authorization",""))
            self.sendjson(result)
        except (ValueError,KeyError,TypeError,AttributeError,sqlite3.IntegrityError) as err: self.sendjson(dict(error=str(err)),400)

if __name__=="__main__":
    if not ADMIN: raise SystemExit("Set ADMIN_KEY to a private random password first.")
    with sqlite3.connect(DB) as db:
        db.executescript("create table if not exists contest(data text); create table if not exists entries(token text primary key,phone text unique,data text)")
    ThreadingHTTPServer(("0.0.0.0",int(os.getenv("PORT","8000"))),Handler).serve_forever()
