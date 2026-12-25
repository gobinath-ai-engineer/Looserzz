function roleIcon(role){
 return '<span class="role-icon role--'+esc(role.toLowerCase())+'" aria-hidden="true"></span>';
}
function roleChip(role){
 return '<span class="role-chip role--'+esc(role.toLowerCase())+'">'+roleIcon(role)+esc(role)+'</span>';
}
function playerAvatar(player){
 const parts=player.name.trim().split(/\s+/);
 const initials=[parts[0],...(parts.length>1?[parts[parts.length-1]]:[])]
  .map(part=>Array.from(part)[0]).join("").toUpperCase();
 return '<span class="player-avatar role--'+esc(player.role.toLowerCase())+'" aria-hidden="true">'+esc(initials)+'</span>';
}
function playerTotal(i){return Object.values(match.points[i]).reduce((a,b)=>a+b,0)}
function breakdown(i){
 const rows=Object.entries(match.points[i]).filter(([,v])=>v!==0);
 const status=dismissalValue(match.stats[i]);
 const battingStatus=status===""?"":'<p class="batting-status">'+(status===1?"Out":"Not out")+'</p>';
 return battingStatus+(rows.length?'<dl>'+rows.map(([key,v])=>'<div><dt>'+({BowledLBW:"Bowled / LBW",StrikeRate:"Strike rate"}[key]||key)+'</dt><dd>'+v+'</dd></div>').join("")+'</dl>':"<p>No points yet.</p>");
}
function formatTime(seconds){
 return new Date(seconds*1000).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})+" IST";
}

let rulesSignature="";
function drawRules(){
 const sig=match?JSON.stringify([match.format,match.rulesVersion,match.rule]):"pending";
 if(sig===rulesSignature)return;
 rulesSignature=sig;
 const format=match?.format||"T20";
 const options=match?"":'<label>Match format<select id="rule-format"><option>T20</option><option>ODI</option></select></label>';
 $("ruleText").innerHTML=options+'<div class="rule-groups" id="rule-groups"></div>';
 function show(fmt){
  const r=match?.rule||formats[fmt];
  const legacy=match&&!match.rulesVersion;
  const groups=[
   ["Batting","Each run is worth 1 point. Fours add 4 and sixes add 6. Every 25 runs adds 4 milestone points, up to "+(25*r.milestones)+" runs. Dismissal for zero costs "+r.duck+" points, except for specialist bowlers."],
   ["Bowling","Wickets earn 30 points, plus 8 for bowled or LBW. Maidens earn "+r.maiden+". Hauls of "+[r.haul,r.haul+1,r.haul+2].join(", ")+" wickets earn 4, 8 or 12 points. The highest haul bonus applies. "+(legacy?"Dot balls earn 1 point each.":"Dot balls are excluded.")],
   ["Strike rate","From "+r.balls+" balls faced, except for specialist bowlers. Above "+r.sr[0]+" earns +6, above "+r.sr[1]+" earns +4, and from "+r.sr[2]+" earns +2. Below "+r.sr[5]+" earns −6, below "+r.sr[4]+" earns −4, and through "+r.sr[3]+" earns −2. Other rates earn zero."],
   ["Economy rate","From "+r.legal/6+" overs. Below "+r.econ[0]+" earns +6, below "+r.econ[1]+" earns +4, and through "+r.econ[2]+" earns +2. Above "+r.econ[5]+" earns −6, above "+r.econ[4]+" earns −4, and from "+r.econ[3]+" earns −2. Other rates earn zero."],
   ["Team selection",selectionRule+" Choose different leaders. Your captain earns 2× points and your vice-captain earns 1.5×. Only batting and bowling earn points."]
  ];
  $("rule-groups").innerHTML=groups.map(([title,copy])=>'<div><h3>'+title+'</h3><p>'+copy+'</p></div>').join("");
 }
 if(!match)$("rule-format").onchange=event=>show(event.target.value);
 show(format);
}

let boardSignature="";
function drawBoard(){
 const board=$("live");
 if(!match){board.innerHTML="";boardSignature="";return}
 const sig=JSON.stringify([match.version,match.locked,match.final,match.board,match.deadline]);
 if(sig===boardSignature)return;
 boardSignature=sig;
 const opened=new Set([...board.querySelectorAll("details[open]")].map(x=>x.id));
 const ranked=match.board.map((row,index)=>({
  ...row,index,rank:match.board.findIndex(other=>other.total===row.total)+1
 }));
 const podium=ranked.slice(0,3).map(row=>
  '<li data-rank="'+row.rank+'"><span class="podium-rank">Rank '+row.rank+'</span><b class="podium-name">'+esc(row.name)+'</b><strong class="podium-points">'+row.total+' <small>pts</small></strong></li>'
 ).join("");
 const standings=ranked.map(row=>{
  const cells='<span class="standing-rank" aria-label="Rank '+row.rank+'">#'+row.rank+'</span><span>'+esc(row.name)+'</span><strong class="standing-points">'+row.total+' pts</strong>';
  return '<li>'+(row.picks
   ? '<details id="team'+row.index+'"><summary class="standing-row">'+cells+'</summary>'+lineup(row)+'</details>'
   : '<div class="standing-row">'+cells+'</div>')+'</li>';
 }).join("");
 const updated=match.updatedAt?'<time datetime="'+new Date(match.updatedAt*1000).toISOString()+'">Updated '+esc(formatTime(match.updatedAt))+'</time>':"";
 const tag=match.final?"Final":match.updatedAt?"Live standings":match.locked?"Entries locked":"Entries open";
 board.innerHTML='<div class="board-heading"><h2>'+(match.final?"Final leaderboard":"Leaderboard")+'</h2><span class="board-tag">'+tag+'</span></div>'+
  '<div class="scoreline"><b>'+esc(match.label)+'</b>'+updated+'</div>'+
  (match.final&&podium?'<ol class="podium" aria-label="Top finishers">'+podium+'</ol>':"")+
  (standings?'<ol class="standings" aria-label="Contest standings">'+standings+'</ol>':'<p class="section-heading">No entries yet.</p>')+
  '<h3>Player points</h3>'+teamPoints();
 for(const el of board.querySelectorAll("details"))el.open=opened.has(el.id);
}
function drawMatchToss(){
 const toss=match?.toss;
 const side=match?.final?toss?.firstBatting:(match?.battingSide??toss?.firstBatting);
 $("match-toss").hidden=!toss&&side===undefined;
 $("toss-result").hidden=!toss;
 $("toss-result").textContent=toss?teamNames()[toss.winner]+" won the toss and chose to "+toss.decision+".":"";
 $("batting-team").parentElement.hidden=side===undefined;
 $("batting-team").textContent=side===undefined?"":(match.final?"Batted first · ":match.battingSide===undefined?"Batting first · ":"Batting · ")+teamNames()[side];
 $("bowling-team").textContent=side===undefined?"":(match.final?"Bowled first · ":match.battingSide===undefined?"Bowling first · ":"Bowling · ")+teamNames()[1-side];
}

function showTossEditor(container){
 const options=teamNames().map((name,side)=>'<option value="'+side+'">'+esc(name)+'</option>').join("");
 container.innerHTML='<details class="toss-editor" '+(!match.toss?"open":"")+'><summary>Match toss</summary>'+
  '<form id="toss-form"><div class="grid"><label>Toss winner<select id="toss-winner" required><option value="">Choose a team</option>'+options+'</select></label>'+
  '<label>Decision<select id="toss-decision" required><option value="">Choose bat or bowl</option><option value="bat">Bat first</option><option value="bowl">Bowl first</option></select></label></div>'+
  '<button type="submit">Publish toss</button></form></details><div id="score-editor"></div>';
 if(match.toss){
  $("toss-winner").value=match.toss.winner;
  $("toss-decision").value=match.toss.decision;
 }
 const form=$("toss-form");
 form.onsubmit=async event=>{
  event.preventDefault();
  if(busy)return;
  busy=true;
  const button=form.querySelector("button");
  button.disabled=true;
  try{
   await api("toss",{winner:Number($("toss-winner").value),decision:$("toss-decision").value},adminKey);
   await refresh();
   if(form.isConnected&&$("side")&&match.battingSide===undefined){
    $("side").selectedIndex=match.toss.firstBatting;
    $("side").onchange();
   }
   $("msg").textContent="Toss published.";
  }catch(e){$("msg").textContent=e.message}
  finally{busy=false;button.disabled=false}
 };
}

const batting=[["runs","Runs"],["balls","Balls"],["fours","4s"],["sixes","6s"],["out","Batting status"]];
const bowling=[["legal","Overs"],["maidens","Maidens"],["conceded","Runs"],["wickets","Wickets"],["special","Bowled/LBW"]];
function dismissalValue(stats){
 return stats.out??(stats.duck===1?1:"");
}
function readValue(k,v){
 if(k==="out"){
  if(v==="-")return "";
  if(v==="0"||v==="1")return Number(v);
  throw Error("Use 0 for not out, 1 for out, or - to clear the batting status.");
 }
 if(k==="legal"){
  if(!/^\d+(\.[0-5])?$/.test(v))throw Error("Use cricket overs such as 3.2 (20 legal balls).");
  const [overs,balls="0"]=v.split(".");return Number(overs)*6+Number(balls);
 }
 if(!/^\d+$/.test(v))throw Error("Use whole numbers.");
 return Number(v);
}
function showEditor(d){
 const original=match.stats;
 draft=structuredClone(original);version=match.version;
 d.innerHTML='<label>Batting team<select id="side">'+teamNames().map(t=>'<option>'+esc(t)+'</option>').join('')+'</select></label><div id="tables"></div>'+field("label","Latest score and over (example: 48/1 · 5.0 overs)","text",match.version?match.label:"")+'<label><input type="checkbox" id="final"> Final result</label><button class="primary" id="publish">Review update</button><div id="review"></div>';
 $("side").selectedIndex=match.battingSide??match.toss?.firstBatting??0;
 function set(i,k,v){
  const stats=draft[i];
  if(k==="runs"&&stats.out===undefined&&stats.duck===1)stats.out=1;
  if(k==="out"&&v==="")delete stats.out;
  else stats[k]=v;
  if(k==="out"||k==="runs")stats.duck=Number((k==="out"?v:dismissalValue(stats))===1&&!stats.runs);
 }
 function table(title,cols,offset){
  const section=document.createElement("section");section.innerHTML='<h3>'+esc(teamNames()[offset/11])+' · '+title+'</h3><div class="scroll"><table><thead><tr><th>Player</th>'+cols.map(c=>'<th>'+c[1]+'</th>').join("")+'</tr></thead><tbody></tbody></table></div><details><summary>Paste '+title.toLowerCase()+' rows</summary><p>Paste name and values in the column order above, separated by tabs or commas. Empty cells keep existing values.</p><textarea aria-label="Bulk '+title+'" rows="3"></textarea><button>Apply to draft</button></details>';
  const players=match.players.slice(offset,offset+11);
  const isBatting=title==="Batting";
  const exampleValues=isBatting?["24","19","3","0","0"]:["3.2","0","24","2","1",...(cols.length>5?["10"]:[])];
  const delimiter=players[0].name.includes(",")?"\t":", ";
  section.querySelector("textarea").placeholder=[players[0].name,...exampleValues].join(delimiter);
  if(isBatting)section.querySelector("p").textContent+=" Batting status: 0 = not out, 1 = out, - = clear.";
  players.forEach((p,j)=>{const i=offset+j,tr=section.querySelector("tbody").insertRow();tr.insertCell().textContent=p.name;
   for(const [k,label] of cols){
    if(k==="out"){
     const select=document.createElement("select");
     select.innerHTML='<option value="">Unrecorded</option><option value="0">Not out</option><option value="1">Out</option>';
     select.setAttribute("aria-label",p.name+" batting status");
     select.value=dismissalValue(draft[i]);
     select.onchange=()=>{set(i,k,select.value===""?"":Number(select.value));$("review").innerHTML=""};
     tr.insertCell().append(select);
     continue;
    }
    let v=draft[i][k]||0;if(k==="legal")v=Math.floor(v/6)+"."+v%6;
    const input=document.createElement("input");input.value=v;input.setAttribute("aria-label",p.name+" "+label);tr.insertCell().append(input);
    input.onchange=()=>{try{set(i,k,readValue(k,input.value.trim()));input.setCustomValidity("");$("review").innerHTML=""}catch(e){input.setCustomValidity(e.message);input.reportValidity()}};
   }
  });
  section.querySelector("button").onclick=()=>{try{const changes=[],seen=new Set();
   for(const line of section.querySelector("textarea").value.split(/\r?\n/).filter(l=>l.trim())){
    const [name,...values]=line.split(line.includes("\t")?"\t":",").map(s=>s.trim());const j=players.findIndex(p=>p.name.toLowerCase()===name.toLowerCase());
    if(j<0||seen.has(j)||values.length!==cols.length)throw Error("Check player name, duplicate rows and number of columns: "+name);
    seen.add(j);values.forEach((v,n)=>{if(v!=="")changes.push([offset+j,cols[n][0],readValue(cols[n][0],v)])});
   }changes.forEach(args=>set(...args));draw();$("msg").textContent="Bulk rows added to draft.";
  }catch(e){$("msg").textContent=e.message}};
  return section;
 }
 function draw(){const n=$("side").selectedIndex*11;$("tables").replaceChildren(table("Batting",batting,n),table("Bowling",match.rulesVersion?bowling:[...bowling,["dots","Dots"]],11-n));$("review").innerHTML=""}
 draw();$("side").onchange=draw;
 $("publish").onclick=()=>{
  if(![...d.querySelectorAll("input")].every(i=>i.reportValidity()))return;
  const changes=draft.flatMap((s,i)=>{
   const edits=Object.entries(s).filter(([k,v])=>k!=="out"&&(original[i][k]||0)!==v)
    .map(([k,v])=>k+' '+(original[i][k]||0)+' → '+v);
   const before=dismissalValue(original[i]),after=dismissalValue(s);
   const statuses={"":"Unrecorded",0:"Not out",1:"Out"};
   if(before!==after)edits.push("Batting status "+statuses[before]+" → "+statuses[after]);
   return edits.length?['<li>'+esc(match.players[i].name)+': '+edits.join(", ")+'</li>']:[];
  });
  $("review").innerHTML='<ul>'+changes.join("")+'</ul><button class="primary">Publish '+($("final").checked?"final result":"scores")+'</button>';
  $("review").querySelector("button").onclick=()=>act(async()=>{if($("final").checked&&!confirm("Close scoring and publish final result?"))throw Error("Cancelled");await api("scores",{stats:draft,version,battingSide:$("side").selectedIndex,label:$("label").value,final:$("final").checked},adminKey)});
 };
}

function teamNames(){return match.teams || ["India","Sri Lanka"]}
function teamPoints(){
 return '<div class="team-points">'+teamNames().map((team,n)=>{
   const rows=match.players.slice(n*11,n*11+11).map((p,j)=>{
     const i=n*11+j;
     return '<details class="player" id="pts'+i+'"><summary><span class="player-summary"><span class="player-identity">'+playerAvatar(p)+'<span>'+esc(p.name)+'</span></span><span class="player-score">'+roleChip(p.role)+'<strong>'+playerTotal(i)+' pts</strong></span></span></summary>'+breakdown(i)+'</details>';
   }).join("");
   return '<details class="team-accordion" id="points-side'+n+'"><summary>'+esc(team)+'</summary>'+rows+'</details>';
 }).join("")+'</div>';
}
function lineup(row){
 const bands=Object.entries(selectionRoles).map(([role,title])=>{
   const tiles=row.picks.filter(i=>match.players[i].role===role).map(i=>{
     const badge=i===row.cap?"C":i===row.vice?"VC":"";
     const factor=badge==="C"?2:badge==="VC"?1.5:1;
     const player=match.players[i];
     return '<div class="tile">'+playerAvatar(player)+'<b>'+esc(player.name)+'</b><small>'+esc(teamNames()[Math.floor(i/11)])+'</small><em>'+playerTotal(i)*factor+' pts</em>'+(badge?'<mark>'+badge+' · '+factor+'×</mark>':'')+'</div>';
   }).join("");
   return tiles?'<h4>'+roleIcon(role)+title+'</h4><div class="band">'+tiles+'</div>':"";
 }).join("");
 return '<div class="lineup">'+bands+'</div>';
}
