"""Looserzz batting and bowling rules. Both new formats omit dot balls."""
FORMATS = {
    "T20": dict(milestones=4, duck=2, maiden=12, haul=3, balls=10, legal=12,
                sr=(170,150,130,70,60,50), econ=(5,6,7,10,11,12)),
    "ODI": dict(milestones=6, duck=3, maiden=4, haul=4, balls=20, legal=30,
                sr=(140,120,100,50,40,30), econ=(2.5,3.5,4.5,7,8,9)),
}

def score(stats, role, fmt, legacy=False):
    rule = FORMATS[fmt]
    def stat(key): return stats.get(key, 0)
    runs, balls, wickets, legal = map(stat, ("runs","balls","wickets","legal"))
    rate = economy = 0
    if balls >= rule["balls"] and role != "BOWL":
        v = 100*runs/balls
        a,b,c,d,e,f = rule["sr"]
        rate = 6 if v>a else 4 if v>b else 2 if v>=c else -6 if v<f else -4 if v<e else -2 if v<=d else 0
    if legal >= rule["legal"]:
        v = 6*stat("conceded")/legal
        a,b,c,d,e,f = rule["econ"]
        economy = 6 if v<a else 4 if v<b else 2 if v<=c else -6 if v>f else -4 if v>e else -2 if v>=d else 0
    result = dict(Runs=runs, Fours=4*stat("fours"), Sixes=6*stat("sixes"),
                  Milestone=4*min(rule["milestones"],runs//25),
                  Duck=-rule["duck"]*stat("duck") if role!="BOWL" else 0,
                  StrikeRate=rate, Wickets=30*wickets, BowledLBW=8*stat("special"),
                  Maidens=rule["maiden"]*stat("maidens"),
                  Haul=4*min(3,max(0,wickets-rule["haul"]+1)), Economy=economy)
    if legacy: result["Dots"]=stat("dots")
    return result
