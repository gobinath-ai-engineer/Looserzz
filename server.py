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
FIELDS = "runs balls fours sixes duck wickets special dots maidens conceded legal".split()

def score(s, role):
    runs, balls, fours, sixes, duck, wickets, special, dots, maidens, conceded, legal = [s.get(k, 0) for k in FIELDS]
    sr = 100*runs/balls if balls else 0
    ec = 6*conceded/legal if legal else 0
    rate = 0
    if balls >= 10 and role != "BOWL":
        rate = 6 if sr>170 else 4 if sr>150 else 2 if sr>=130 else -6 if sr<50 else -4 if sr<60 else -2 if sr<=70 else 0
    economy = 0
    if legal >= 12:
        economy = 6 if ec<5 else 4 if ec<6 else 2 if ec<=7 else -6 if ec>12 else -4 if ec>11 else -2 if ec>=10 else 0
    return dict(Runs=runs, Fours=4*fours, Sixes=6*sixes, Milestone=4*min(4,runs//25), Duck=-2*duck if role!="BOWL" else 0, StrikeRate=rate, Wickets=30*wickets, BowledLBW=8*special, Dots=dots, Maidens=12*maidens, Haul=4*max(0,min(5,wickets)-2), Economy=economy)

def require(ok, msg):
    if not ok: raise ValueError(msg)

def state(db):
    row=db.execute("select data from contest").fetchone()
    return json.loads(row[0]) if row else None

def now():
    return dt.datetime.now(dt.timezone.utc).timestamp()

def update(db, path, data, auth):
    m=state(db)
    if path in ("setup","scores"):
        require(bool(ADMIN) and secrets.compare_digest(auth,ADMIN),"Admin key required")
    if path=="setup":
        require(not m,"Match already published")
        players=data["players"]
        require(len(players)==22 and all(isinstance(p["name"],str) and 0<len(p["name"].strip())<=60 and p["role"] in ("BAT","WK","AR","BOWL") for p in players),"Enter 11 names and roles per side")
        require(len({p["name"].strip().casefold() for p in players})==22,"Duplicate player")
        deadline=float(data["deadline"])
        require(now()<deadline<now()+366*86400,"Choose a future deadline")
        m=dict(players=players,deadline=deadline,stats=[{} for p in players],label="Awaiting score update",final=False,version=0)
        db.execute("insert into contest values (?)",(json.dumps(m),))
    elif path=="entry":
        require(m and now()<m["deadline"],"Entries are closed")
        picks=data["picks"]
        require(isinstance(picks,list) and len(picks)==len(set(picks))==11 and all(type(i)==int and 0<=i<22 for i in picks),"Select exactly 11 players")
        require(data["cap"] in picks and data["vice"] in picks and data["cap"]!=data["vice"],"Choose different leaders from your XI")
        name=data["name"].strip()
        phone=data["phone"].strip().removeprefix("+91")
        require(0<len(name)<=40 and len(phone)==10 and phone.isascii() and phone.isdigit(),"Enter a name and 10-digit Indian mobile number")
        token=auth or secrets.token_urlsafe(32)
        existing=db.execute("select token from entries where phone=?",(phone,)).fetchone()
        require(not existing or existing[0]==auth,"This number already has an entry")
        db.execute("insert into entries values (?,?,?) on conflict(token) do update set phone=excluded.phone,data=excluded.data",(token,phone,json.dumps(dict(name=name,picks=picks,cap=data["cap"],vice=data["vice"]))))
        return dict(token=token)
    elif path=="scores":
        require(m and now()>=m["deadline"] and not m["final"],"Scoring opens at the deadline and closes at finalisation")
        require(data["version"]==m["version"],"Scorecard changed. Reload before publishing.")
        stats=data["stats"]
        require(len(stats)==22,"Incomplete scorecard")
        for s in stats:
            require(isinstance(s,dict) and all(k in FIELDS and type(v)==int and 0<=v<=1000 for k,v in s.items()),"Invalid statistics")
            g=lambda k:s.get(k,0)
            require(g("special")<=g("wickets")<=10 and g("duck")<=1 and not(g("duck") and g("runs")) and 4*g("fours")+6*g("sixes")<=g("runs") and g("dots")<=g("legal") and 6*g("maidens")<=g("legal"),"Check runs, wickets, dots and overs")
        label=data["label"].strip()
        require(0<len(label)<=80 and type(data["final"])==bool,"Enter an innings/update label")
        m.update(stats=stats,label=label,final=data["final"],version=m["version"]+1)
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
        if self.path!="/api/state": return super().do_GET()
        with sqlite3.connect(DB) as db:
            m=state(db)
            if m:
                points=[score(s,p["role"]) for s,p in zip(m["stats"],m["players"])]
                totals=[sum(p.values()) for p in points]
                board=[]
                for token,phone,raw in db.execute("select * from entries"):
                    e=json.loads(raw)
                    if token==self.headers.get("Authorization"): m["mine"]={**e,"phone":phone}
                    total=sum(totals[i] for i in e["picks"])+totals[e["cap"]]+0.5*totals[e["vice"]]
                    board.append(dict(name=e["name"],total=total))
                m.update(points=points,board=sorted(board,key=lambda r:-r["total"]),locked=now()>=m["deadline"])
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
