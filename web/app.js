const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let match, formats, admin=false, adminKey="", picks=[], draft, version, busy=false;
const selectionRoles={WK:"Wicketkeepers",BAT:"Batters",AR:"All-rounders",BOWL:"Bowlers"};
const selectionRule="Pick 11 from both teams, with up to 10 from either side and at least one player in each role.";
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
 const stage=!match?"waiting":match.final?"final":match.locked?"locked":"open";
 document.querySelector(".hero").dataset.state=stage;
 $("match-title").textContent=match?teamNames().join(" vs "):"Match centre";
 $("match-format").textContent=match?(match.format||"T20")+" fantasy cricket":"Fantasy cricket";
 $("status").textContent={waiting:"Lineups pending",open:"Entries open",locked:"Entries locked",final:"Final result"}[stage];
 $("match-detail").textContent=match
  ? (match.final?match.label:"Entry deadline · "+formatTime(match.deadline))
  : "Read the rules while the playing XIs are confirmed.";
 drawMatchToss();
 $("standings-link").hidden=!match;
 $("live").hidden=!match;
 if(redraw||changed) render();
 if(!match&&!formats) formats=await api("rules");
 drawRules();
 drawBoard();
}
function render(){
 const panel=$("panel");
 if(match?.locked&&!admin)panel.before($("live"));
 else $("rules").after($("live"));
 $("mode").setAttribute("aria-label",admin?"Return to participant view":"Admin sign-in");
 $("mode").setAttribute("aria-expanded",String(admin));
 if(admin&&!adminKey){
  panel.innerHTML='<section><div class="section-heading admin-heading"><h2>Admin sign-in</h2><button type="button" id="exit-admin">Back to match</button></div><form id="admin-unlock"><label>Admin key<input id="key" type="password" required></label><button class="primary" type="submit">Unlock</button></form></section>';
  $("exit-admin").onclick=()=>{$("mode").click();$("mode").focus()};
  const form=$("admin-unlock");
  form.onsubmit=async event=>{
   event.preventDefault();
   const key=$("key").value;
   const button=form.querySelector("button");
   button.disabled=true;
   try{
    await api("admin",{},key);
    if(!form.isConnected)return;
    adminKey=key;
    $("msg").textContent="";
    render();
    $("desk").focus();
   }catch(e){
    if(form.isConnected)$("msg").textContent=e.message;
   }finally{button.disabled=false}
  };
  return;
 }
 if(admin){panel.innerHTML='<section><div class="section-heading admin-heading"><h2>Match operations</h2><button type="button" id="exit-admin">Back to match</button></div><div id="desk" tabindex="-1"></div></section>';const d=$("desk");
 $("exit-admin").onclick=()=>{$("mode").click();$("mode").focus()};
 if(!match){d.innerHTML='<label>Match format<select id="format"><option>T20</option><option>ODI</option></select></label><p>Paste 11 lines per side. Use Name, ROLE on each line (BAT, WK, AR or BOWL).</p><div class="grid">'+["Team 1","Team 2"].map((s,i)=>'<div>'+field("team"+i,s+" name")+'<label>Playing XI'+'<textarea id="side'+i+'" rows="11" placeholder="Example:&#10;Asha Patel, WK&#10;Dev Sharma, BAT&#10;Ravi Singh, AR&#10;Sam Rao, BOWL"></textarea></label></div>').join("")+'</div>'+field("time","Match start (IST)","datetime-local")+'<button class="primary" id="publish">Open contest</button>';
 $("publish").onclick=()=>act(async()=>{const players=[0,1].flatMap(i=>{const rows=$("side"+i).value.trim().split(/\r?\n/);if(rows.length!==11)throw Error("Each side needs 11 players");return rows.map(line=>{const [name,role]=line.split(",").map(s=>s.trim());return {name,role:role?.toUpperCase()}})});await api("setup",{players,teams:[$("team0").value,$("team1").value],format:$("format").value,deadline:Date.parse($("time").value+"+05:30")/1000},adminKey)});}
 else if(match.final)d.textContent="Final result published.";
 else{
  showTossEditor(d);
  if(match.locked)showEditor($("score-editor"));
  else $("score-editor").textContent="Scoring opens at the match deadline.";
 }
 return}
 if(!match){panel.innerHTML="";return}
 const e=match.mine||{};picks=[...(e.picks||[])];
 if(match.locked&&!match.mine){panel.innerHTML="";return}
 const heading='<div class="section-heading"><h2>Your XI</h2><p>'+(match.locked?"Entry locked":selectionRule)+'</p></div>';
 panel.innerHTML='<section>'+heading+'<fieldset '+(match.locked?"disabled":"")+' style="border:0;padding:0"><div class="grid">'+field("name","Display name","text",e.name||"")+field("phone","Mobile number","tel",e.phone||"")+'</div><div class="pick-meter"><span id="count" aria-live="polite"></span><progress id="pick-progress" max="11" aria-label="Players selected"></progress></div><div class="grid roster">'+teamNames().map((t,n)=>'<div><h3>'+esc(t)+'</h3>'+match.players.slice(n*11,n*11+11).map((p,j)=>{const i=n*11+j;return '<label class="player"><input type="checkbox" data-pick="'+i+'" '+(picks.includes(i)?"checked":"")+'> '+playerAvatar(p)+'<span>'+esc(p.name)+'</span>'+roleChip(p.role)+'</label>'}).join("")+'</div>').join("")+'</div><div class="grid leader-fields"><label>Captain · 2×<select id="cap"></select></label><label>Vice-captain · 1.5×<select id="vice"></select></label></div><button class="primary" id="join">'+(match.locked?"Locked":e.name?"Save changes":"Join contest")+'</button></fieldset></section>';
 $("count").closest(".pick-meter").insertAdjacentHTML("afterend",'<p id="role-counts" class="role-counts" aria-live="polite"></p>');
 function leaders(c,v){
  $("count").textContent=picks.length+" / 11 selected";
  $("pick-progress").value=picks.length;
  $("role-counts").innerHTML=Object.entries(selectionRoles).map(([role,name])=>{
   const count=picks.filter(i=>match.players[i].role===role).length;
   return '<span class="role-chip role--'+role.toLowerCase()+'">'+roleIcon(role)+name+' <b>'+count+'</b></span>';
  }).join("");
  for(const [id,val] of [["cap",c],["vice",v]]){
   $(id).innerHTML='<option value="">Choose player</option>'+picks.map(i=>'<option value="'+i+'">'+esc(match.players[i].name)+'</option>').join("");
   $(id).value=val??"";
  }
 }
 leaders(e.cap,e.vice);
 panel.querySelectorAll("[data-pick]").forEach(el=>el.onchange=()=>{
  const i=+el.dataset.pick;
  if(el.checked){
   const sameSide=picks.filter(n=>Math.floor(n/11)===Math.floor(i/11)).length;
   if(sameSide>=10||picks.length===11){
    el.checked=false;
    $("msg").textContent=sameSide>=10?"Choose up to 10 players from either team.":"Remove a player first.";
    return;
   }
  }
  picks=el.checked?[...picks,i]:picks.filter(n=>n!==i);
  $("msg").textContent="";
  leaders($("cap").value,$("vice").value);
 });
 $("join").onclick=()=>act(async()=>{
  if(picks.length!==11)throw Error("Select exactly 11 players");
  const missing=Object.keys(selectionRoles).filter(role=>!picks.some(i=>match.players[i].role===role));
  if(missing.length)throw Error("Pick at least one player in each role. Missing: "+missing.map(role=>selectionRoles[role]).join(", "));
  if(!$("cap").value||!$("vice").value)throw Error("Choose both leaders");
  const r=await api("entry",{name:$("name").value,phone:$("phone").value,picks,cap:+$("cap").value,vice:+$("vice").value});
  localStorage.looserzzEntry=r.token;
 });
}
async function act(fn){if(busy)return;busy=true;try{await fn();await refresh(true);$("msg").textContent="Saved successfully."}catch(e){$("msg").textContent=e.message}finally{busy=false}}
$("mode").onclick=()=>{
 admin=!admin;
 if(!admin)adminKey="";
 render();
 $("msg").textContent="";
 if(admin)$("key")?.focus();
};
async function poll(){try{await refresh(match===undefined)}catch{$("msg").textContent="Cannot reach the contest server. Check the connection."}finally{setTimeout(poll,5000)}}poll();
