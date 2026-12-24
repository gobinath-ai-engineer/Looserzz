const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let match, admin=false, picks=[], draft, version, busy=false;
const labels={runs:"Runs",balls:"Balls faced",fours:"Fours",sixes:"Sixes",duck:"Dismissed for zero (0 or 1)",wickets:"Bowler wickets",special:"Bowled or LBW",dots:"Dot balls",maidens:"Maidens",conceded:"Runs conceded",legal:"Legal balls bowled"};
async function api(path,data,key){
 const headers={Authorization:key||localStorage.looserzzEntry||""};
 if(data) headers["Content-Type"]="application/json";
 const r=await fetch(window.API_BASE+"/api/"+path,{method:data?"POST":"GET",headers,body:data?JSON.stringify(data):undefined});
 const result=await r.json(); if(!r.ok)throw Error(result.error||"Request failed"); return result;
}
function field(id,title,type="text",value=""){return '<label>'+title+'<input id="'+id+'" type="'+type+'" value="'+esc(value)+'"></label>'}
async function refresh(redraw=false){
 const next=await api("state");const changed=match?.locked!==next?.locked || !!match!==!!next || match?.final!==next?.final;
 match=next;
 $("status").textContent=match?(match.final?"Final result":match.locked?"Entries locked":"Entries open")+" · Deadline "+new Date(match.deadline*1000).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})+" IST":"Waiting for the announced playing XIs";
 if(redraw||changed) render();
 $("live").innerHTML=match?'<h2>Leaderboard</h2><p>'+esc(match.label)+' · '+(match.final?"Final":"Provisional")+'</p><ol>'+match.board.map((r,i,a)=>'<li value="'+(a.findIndex(x=>x.total===r.total)+1)+'">'+esc(r.name)+'<span>'+r.total+' pts</span></li>').join("")+'</ol>'+(match.board.length?"":"No entries yet.")+'<details><summary>Player points breakdown</summary>'+match.players.map((p,i)=>'<details class="player"><summary>'+esc(p.name)+' · '+Object.values(match.points[i]).reduce((a,b)=>a+b,0)+' pts</summary>'+Object.entries(match.points[i]).filter(x=>x[1]).map(([k,v])=>esc(k)+' '+v).join(" · ")+'</details>').join("")+'</details>':"";
}
function render(){
 const panel=$("panel");$("mode").textContent=admin?"Participant view":"Admin desk";
 if(admin){panel.innerHTML='<section><h2>Admin desk</h2>'+field("key","Admin key","password")+'<div id="desk"></div></section>';const d=$("desk");
 if(!match){d.innerHTML='<p>Paste 11 lines per side. Use Name, ROLE on each line (BAT, WK, AR or BOWL).</p><div class="grid">'+["India","Sri Lanka"].map((s,i)=>'<label>'+s+'<textarea id="side'+i+'" rows="11"></textarea></label>').join("")+'</div>'+field("time","Match start (IST)","datetime-local")+'<button class="primary" id="publish">Open contest</button>';
 $("publish").onclick=()=>act(async()=>{const players=[0,1].flatMap(i=>{const rows=$("side"+i).value.trim().split(/\r?\n/);if(rows.length!==11)throw Error("Each side needs 11 players");return rows.map(line=>{const [name,role]=line.split(",").map(s=>s.trim());return {name,role:role?.toUpperCase()}})});await api("setup",{players,deadline:Date.parse($("time").value+"+05:30")/1000},$("key").value)});}
 else if(!match.locked||match.final)d.textContent=match.final?"Final result published.":"Scoring opens at the match deadline.";
 else{draft=structuredClone(match.stats);version=match.version;d.innerHTML='<label>Player<select id="player">'+match.players.map((p,i)=>'<option value="'+i+'">'+esc(p.name)+'</option>').join("")+'</select></label><div class="grid" id="stats"></div>'+field("label","Score update label","text",match.version?match.label:"")+'<label><input type="checkbox" id="final"> Publish final result and close scoring</label><button class="primary" id="publish">Publish scores</button>';function inputs(){const i=+$("player").value;$("stats").innerHTML=Object.entries(labels).map(([k,v])=>field(k,v,"number",draft[i][k]||0)).join("");for(const k of Object.keys(labels))$(k).oninput=()=>draft[i][k]=Number($(k).value)}inputs();$("player").onchange=inputs;$("publish").onclick=()=>act(async()=>{if($("final").checked&&!confirm("Publish final standings and close scoring?"))throw Error("Finalisation cancelled");await api("scores",{stats:draft,version,label:$("label").value,final:$("final").checked},$("key").value)})}return}
 if(!match){panel.innerHTML="<section>The player list will appear when the admin opens the contest.</section>";return}
 const e=match.mine||{};picks=[...(e.picks||[])];
 if(match.locked&&!match.mine){panel.innerHTML="";return}
 panel.innerHTML='<section><h2>Your XI</h2><fieldset '+(match.locked?"disabled":"")+' style="border:0;padding:0"><div class="grid">'+field("name","Display name","text",e.name||"")+field("phone","Mobile number","tel",e.phone||"")+'</div><p id="count"></p><div class="grid">'+["India","Sri Lanka"].map((t,n)=>'<div><h3>'+t+'</h3>'+match.players.slice(n*11,n*11+11).map((p,j)=>{const i=n*11+j;return '<label class="player"><input type="checkbox" data-pick="'+i+'" '+(picks.includes(i)?"checked":"")+'> '+esc(p.name)+' <small>'+esc(p.role)+'</small></label>'}).join("")+'</div>').join("")+'</div><div class="grid"><label>Captain · 2×<select id="cap"></select></label><label>Vice-captain · 1.5×<select id="vice"></select></label></div><button class="primary" id="join">'+(match.locked?"Locked":e.name?"Save changes":"Join contest")+'</button></fieldset></section>';
 function leaders(c,v){$("count").textContent=picks.length+" / 11 selected";for(const [id,val] of [["cap",c],["vice",v]]){$(id).innerHTML='<option value="">Choose player</option>'+picks.map(i=>'<option value="'+i+'">'+esc(match.players[i].name)+'</option>').join("");$(id).value=val??""}}
 leaders(e.cap,e.vice);panel.querySelectorAll("[data-pick]").forEach(el=>el.onchange=()=>{const i=+el.dataset.pick;if(el.checked&&picks.length===11){el.checked=false;$("msg").textContent="Remove a player first.";return}picks=el.checked?[...picks,i]:picks.filter(n=>n!==i);leaders($("cap").value,$("vice").value)});
 $("join").onclick=()=>act(async()=>{if(!$("cap").value||!$("vice").value)throw Error("Choose both leaders");const r=await api("entry",{name:$("name").value,phone:$("phone").value,picks,cap:+$("cap").value,vice:+$("vice").value});localStorage.looserzzEntry=r.token});
}
async function act(fn){if(busy)return;busy=true;try{await fn();await refresh(true);$("msg").textContent="Saved successfully."}catch(e){$("msg").textContent=e.message}finally{busy=false}}
$("mode").onclick=()=>{admin=!admin;render();$("msg").textContent=""};
async function poll(){try{await refresh(match===undefined)}catch{$("msg").textContent="Cannot reach the contest server. Check the connection."}finally{setTimeout(poll,5000)}}poll();
