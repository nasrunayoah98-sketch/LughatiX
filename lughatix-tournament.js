(function(){
"use strict";
const E=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const $=id=>document.getElementById(id);
const shuffle=input=>{const a=[...input];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
let poll=null,clock=null,state=null,sequence=0,loading=false,working=false,offset=0,renderKey="",seenMatch=false,notice="",sessionId=null,submittedKey="",joinPin="",joinError="";
const onPage=()=>Boolean(current&&activeView==="tournament"&&$("lxTournamentRoot"));
const isTeacher=()=>current?.role==="teacher";
const statusNames={none:"No tournament",lobby:"Lobby open",countdown:"Starting soon",running:"In progress",results:"Final results"};
function view(){return '<div class="welcome"><div><h1 lang="ar" dir="rtl">بُطُولَةُ الْمُفْرَدَاتِ</h1><p>Mufradat Tournament · Live competition</p></div><span class="pill">Separate tournament points</span></div><div id="lxTournamentRoot" class="lx-tournament"><div class="panel">Loading tournament…</div></div>';}
function stop(){
 sequence++;clearInterval(poll);clearInterval(clock);poll=clock=null;state=null;loading=working=false;renderKey="";submittedKey="";joinPin="";joinError="";
}
function start(){
 stop();if(!onPage())return;
 if(sessionId!==current.id){sessionId=current.id;seenMatch=false;notice="";}
 refresh();poll=setInterval(refresh,2300);clock=setInterval(updateClock,200);
}
function modalError(error){
 const msg=error?.message||String(error||"Request failed");
 if(error?.code==="PGRST202"||/Could not find the function|schema cache/i.test(msg))return "Tournament has not been set up in Supabase. Ask your teacher to run the setup SQL.";
 return msg;
}
async function refresh(){
 if(!onPage()||loading||working)return;
 const token=sequence;loading=true;
 try{
  const {data,error}=await supabaseClient.rpc("lx_tournament_state");
  if(token!==sequence||!onPage())return;
  if(error)throw error;
  if(!data||typeof data!=="object")throw new Error("Invalid tournament response");
  if(state?.id&&data.phase==="none"){seenMatch=true;notice="Tournament ended. All tournament points have been reset to 0.";}
  if(data.id)seenMatch=true;
  if(state?.id!==data.id){joinPin="";joinError="";}
  state=data;offset=Number(data.server_ms||Date.now())-Date.now();
  render();updateClock();
 }catch(error){
  if(token!==sequence||!onPage())return;
  if(!state){$("lxTournamentRoot").innerHTML='<div class="panel lx-tourney-error"><h3>Unable to load tournament</h3><p>'+E(modalError(error))+'</p><button class="btn btn-light" onclick="LughatiTournament.refresh()">Try again</button></div>';renderKey="";}
  else {const el=$("lxTourneyConnection");if(el)el.textContent="Connection interrupted. Reconnecting…";}
 }finally{if(token===sequence)loading=false;}
}
function chapterOptions(){const chapters=window.LUGHATIX_CHAPTERS||{};return '<option value="0">All chapters</option>'+Object.entries(chapters).map(([i,c])=>'<option value="'+E(i)+'">Bab '+E(i)+' · '+E(c.ar)+' · '+E(c.en)+'</option>').join("");}
function randomPin(){
 const a=new Uint32Array(1);
 if(window.crypto?.getRandomValues){window.crypto.getRandomValues(a);return String(a[0]%1000000).padStart(6,"0");}
 return String(Math.floor(Math.random()*1000000)).padStart(6,"0");
}
function generatePin(){const input=$("lxTournamentPin");if(input)input.value=randomPin();}
function setJoinPin(el){joinPin=String(el.value||"").replace(/[^0-9]/g,"").slice(0,6);el.value=joinPin;joinError="";}
function noMatch(){
 return isTeacher()?'<div class="panel lx-tourney-create"><h2>Create tournament</h2><p>Open a lobby for students, then start when everyone has joined.</p>'+ (notice?'<div class="lx-tourney-notice">'+E(notice)+'</div>':'')+
 '<form id="lxTournamentForm" onsubmit="event.preventDefault();LughatiTournament.create()"><label>Competition name<input id="lxTournamentTitle" maxlength="80" value="Mufradat Tournament" required></label><div class="lx-tourney-form-grid"><label>Chapter<select id="lxTournamentChapter">'+chapterOptions()+'</select></label>'+
 '<label>Question type<select id="lxTournamentType"><option value="mixed">Mixed vocabulary (translation & true/false)</option><option value="ar-en">Arabic → English</option><option value="en-ar">English → Arabic</option><option value="true-false">True / False</option></select></label>'+
 '<label>Questions<select id="lxTournamentCount"><option value="10">10 questions</option><option value="15">15 questions</option><option value="20">20 questions</option></select></label><label>Time per question<select id="lxTournamentSeconds"><option value="20">20 seconds</option><option value="30" selected>30 seconds</option><option value="45">45 seconds</option></select></label></div>'+
 '<label>6-digit tournament PIN<div class="lx-tourney-pin-inputrow"><input id="lxTournamentPin" type="text" inputmode="numeric" autocomplete="off" pattern="[0-9]{6}" maxlength="6" minlength="6" value="'+randomPin()+'" required aria-label="Six-digit tournament PIN"><button class="btn btn-light" type="button" onclick="LughatiTournament.generatePin()">Generate new PIN</button></div></label><p class="lx-tourney-small">Share this code only with participants. You can change all six digits before opening the lobby.</p><button class="btn btn-primary" type="submit">Open tournament lobby →</button></form><p class="lx-tourney-small">+10 tournament points per correct answer. Closing the tournament clears only tournament points. Permanent points remain unchanged.</p></div>':
 '<div class="panel lx-tourney-empty"><div class="lx-tourney-icon">🏆</div><h2>'+ (seenMatch?"Tournament closed":"Waiting for a tournament") +'</h2><p>'+E(notice||"Your teacher will open the tournament lobby. Leave this page open to see it automatically.")+'</p><div class="lx-tourney-score">0 <small>tournament points</small></div><button class="btn btn-light" onclick="LughatiTournament.refresh()">Check now</button></div>';
}
function board(s){
 const rows=Array.isArray(s.leaderboard)?s.leaderboard:[];
 return '<div class="panel lx-tourney-board"><div class="lx-tourney-board-head"><h3>'+ (isTeacher()?"Live student progress":"Tournament leaderboard") +'</h3><span class="pill">'+E(s.participants)+' participants</span></div>'+
 (rows.length?'<div class="lx-tourney-scroll"><table><thead><tr><th>Rank</th><th>Student</th><th>Answered</th><th>Points</th></tr></thead><tbody>'+rows.map(r=>{
   const ratio=Math.max(0,Math.min(100,Number(r.answered)*100/Number(s.total||1)));
   return '<tr class="'+(r.is_me?'lx-tourney-me':'')+'"><td>'+E(r.position)+'</td><td><strong>'+E(r.name)+'</strong>'+(r.is_me?' <small>(You)</small>':'')+'</td><td><div class="lx-tourney-progress"><i style="width:'+ratio+'%"></i></div><small>'+E(r.answered)+' / '+E(s.total)+'</small></td><td><strong class="lx-tourney-points">'+E(r.points)+'</strong></td></tr>';
 }).join("")+'</tbody></table></div>':'<p>No participants yet.</p>')+'</div>';
}
function matchView(s){
 const title='<div class="panel lx-tourney-header"><div class="lx-tourney-header-top"><span class="lx-tourney-status status-'+E(s.phase)+'">'+E(statusNames[s.phase]||s.phase)+'</span><span id="lxTourneyConnection" class="lx-tourney-small">Live · refreshes every few seconds</span></div><h2>'+E(s.title)+'</h2><div class="lx-tourney-metrics"><div><small>Questions</small><strong>'+E(s.total)+'</strong></div><div><small>Seconds / question</small><strong>'+E(s.seconds)+'</strong></div><div><small>Players</small><strong>'+E(s.participants)+'</strong></div>'+(!isTeacher()?'<div><small>My tournament points</small><strong>'+E(s.my_points||0)+'</strong></div>':'')+'</div>'+
 '<div class="lx-tourney-timer" id="lxTourneyTimer" aria-live="polite"></div><div class="lx-tourney-progress lx-tourney-time-track"><i id="lxTourneyTimeBar"></i></div></div>';
 let ctrl="";
 if(isTeacher()){
  if(s.owner){
   ctrl='<div class="panel lx-tourney-controls"><h3>Host controls</h3>'+(s.pin?'<div class="lx-tourney-pin-card"><small>TOURNAMENT PIN · Share with students</small><strong dir="ltr">'+E(s.pin)+'</strong></div>':'')+'<p>'+E(s.phase==="lobby"?"Share the six-digit PIN and Tournament page with students. Start when your participants are ready.":s.phase==="results"?"Time is up. Review the final ranking, then end the tournament to reset every participant’s tournament points.":"You can monitor progress as the questions advance together.")+'</p><div class="lx-tourney-actions">'+
   (s.phase==="lobby"?'<button class="btn btn-primary" onclick="LughatiTournament.startMatch()" '+(s.participants<1?'disabled':'')+'>▶ Start tournament</button>':'')+
   '<button class="btn lx-tourney-danger" onclick="LughatiTournament.closeMatch()">'+(s.phase==="lobby"?"Cancel lobby":"End & reset points")+'</button></div></div>';
  }else ctrl='<div class="panel"><p>Another teacher is hosting this tournament. Only the host can start or close it.</p></div>';
  ctrl+=board(s);
 }else if(!s.joined){
  ctrl='<div class="panel lx-tourney-empty"><h2>'+ (s.phase==="lobby"?"Ready to compete?":"Joining is closed") +'</h2><p>'+ (s.phase==="lobby"?"Join before the teacher begins. All players receive the same questions at the same time.":"Wait for the next tournament.")+'</p>'+(s.phase==="lobby"?'<form class="lx-tourney-join-form" onsubmit="event.preventDefault();LughatiTournament.join()"><label for="lxTournamentJoinPin">Enter the 6-digit PIN from your teacher</label><input id="lxTournamentJoinPin" type="text" inputmode="numeric" autocomplete="off" pattern="[0-9]{6}" minlength="6" maxlength="6" required value="'+E(joinPin)+'" oninput="LughatiTournament.setJoinPin(this)" placeholder="000000" aria-label="Tournament PIN"><button class="btn btn-primary" type="submit">Join tournament →</button>'+(joinError?'<p class="lx-tourney-pin-error" role="alert">'+E(joinError)+'</p>':'')+'</form>':'')+'</div>';
 }else if(s.phase==="lobby"||s.phase==="countdown"){
  ctrl='<div class="panel lx-tourney-empty"><div class="lx-tourney-icon">✓</div><h2>'+ (s.phase==="countdown"?"Get ready!":"You have joined") +'</h2><p>Stay on this page. The quiz will start automatically.</p></div>'+board(s);
 }else if(s.phase==="results"){
  ctrl='<div class="panel lx-tourney-empty"><div class="lx-tourney-icon">🏆</div><h2>Time is up!</h2><div class="lx-tourney-score">'+E(s.my_points)+' <small>tournament points</small></div><p>Final results are available until your teacher ends and resets the tournament. Your permanent points are unchanged.</p></div>'+board(s);
 }else if(s.phase==="running"&&s.question){
  const q=s.question,key=s.id+":"+s.index,done=s.answered||submittedKey===key;
  ctrl='<div class="panel lx-tourney-question"><span class="pill">QUESTION '+E(Number(s.index)+1)+' / '+E(s.total)+'</span><p class="lx-tourney-prompt">'+E(q.prompt)+'</p>'+(q.ar?'<div class="lx-tourney-ar" dir="auto">'+E(q.ar)+'</div>':'')+(q.statement?'<p class="lx-tourney-statement" dir="auto">'+E(q.statement)+'</p>':'')+
  '<div class="lx-tourney-options">'+q.options.map((o,i)=>'<button type="button" class="lx-tourney-option" onclick="LughatiTournament.answer('+i+')" '+(done?'disabled':'')+'><span>'+String.fromCharCode(65+i)+'</span><b dir="auto">'+E(o)+'</b></button>').join("")+'</div>'+
  (done?'<p class="lx-tourney-notice">✓ Answer recorded. Wait for the next question.</p>':'<p class="lx-tourney-small">Choose one answer before the timer ends.</p>')+'</div>'+board(s);
 }else ctrl='<div class="panel">Waiting for the next question…</div>';
 return title+ctrl;
}
function render(force=false){
 if(!onPage()||!state)return;
 const key=JSON.stringify([state.phase,state.id,state.owner,state.joined,state.index,state.answered,state.my_points,state.participants,state.leaderboard,state.pin,submittedKey,notice,joinError]);
 if(!force&&key===renderKey)return;
 // Preserve the previous form input values when waiting for a match.
 if(state.phase==="none"&&renderKey&&$("lxTournamentForm")&&!force){renderKey=key;return;}
 $("lxTournamentRoot").innerHTML=state.phase==="none"?noMatch():matchView(state);renderKey=key;
}
function updateClock(){
 if(!state||!onPage())return;
 const el=$("lxTourneyTimer"),bar=$("lxTourneyTimeBar");if(!el||!bar)return;
 const now=Date.now()+offset,start=Number(state.starts_ms),seconds=Number(state.seconds)*1000;
 let text="",left=0,pct=0;
 if(state.phase==="lobby")text="Waiting for the teacher to start";
 else if(state.phase==="countdown"){left=Math.max(0,start-now);text="Starting in "+Math.ceil(left/1000)+"s";pct=Math.min(100,left/5000*100);}
 else if(state.phase==="running"){left=Math.max(0,start+(Number(state.index)+1)*seconds-now);text="Question "+(Number(state.index)+1)+" of "+state.total+" · "+Math.ceil(left/1000)+"s";pct=Math.min(100,left/seconds*100);}
 else if(state.phase==="results")text="Completed · waiting for host to reset";
 el.textContent=text;bar.style.width=pct+"%";
 if(state.phase==="running"&&left<=0){$("lxTournamentRoot").querySelectorAll(".lx-tourney-option").forEach(b=>b.disabled=true);}
}
function selectedQuestions(chapter,type,count){
 const bank=window.LUGHATIX_CHAPTERS||{};
 const chapters=chapter===0?Object.values(bank):[bank[chapter]];
 const types=type==="mixed"?["ar-en","en-ar","true-false"]:[type];
 const pool=chapters.filter(Boolean).flatMap(ch=>types.flatMap(t=>ch.bank[t]||[]));
 const picked=[],seen=new Set();
 for(const q of shuffle(pool)){
  if(!Array.isArray(q.opts)||q.opts.length<2||q.opts.length>4||!q.opts.includes(q.a)||new Set(q.opts).size!==q.opts.length||q.image!=null||q.crop)continue;
  const key=[q.q,q.ar,q.statement,q.a].join("|");if(seen.has(key))continue;seen.add(key);
  const options=shuffle(q.opts.map(String));
  picked.push({prompt:String(q.q||"Choose the correct answer."),ar:String(q.ar||""),statement:String(q.statement||""),options,correct:options.indexOf(String(q.a))});
  if(picked.length===count)break;
 }
 if(picked.length<count)throw new Error("Not enough valid questions for this selection. Choose a different chapter or type.");
 return picked;
}
async function act(fn,args,after){
 if(working||!onPage())return;
 const token=sequence;working=true;
 $("lxTournamentRoot").querySelectorAll("button").forEach(b=>b.disabled=true);
 try{
  const {data,error}=await supabaseClient.rpc(fn,args);
  if(token!==sequence||!onPage())return;
  if(error)throw error;
  if(fn==="lx_tournament_join"&&data!==true){joinError="Incorrect PIN or too many attempts. Try again with the correct code; after five incorrect attempts, wait 60 seconds.";return;}
  if(after)after();
 }catch(error){if(token===sequence&&onPage())toast(modalError(error));}
 finally{
  if(token===sequence&&onPage()){working=false;renderKey="";render(true);refresh();}
 }
}
async function create(){
 try{
  const title=$("lxTournamentTitle").value.trim(),chapter=Number($("lxTournamentChapter").value),type=$("lxTournamentType").value,count=Number($("lxTournamentCount").value),seconds=Number($("lxTournamentSeconds").value);
  const pin=$("lxTournamentPin")?.value.trim()||"";
  if(!/^[0-9]{6}$/.test(pin))throw new Error("Enter exactly six numeric digits for the PIN.");
  const questions=selectedQuestions(chapter,type,count);
  await act("lx_tournament_create",{p_title:title,p_chapter:chapter,p_seconds:seconds,p_questions:questions,p_pin:pin},()=>{notice="";});
 }catch(error){toast(modalError(error));}
}
function join(){
 if(state?.phase!=="lobby"||state.joined)return;
 const pin=$("lxTournamentJoinPin")?.value.trim()||joinPin;
 if(!/^[0-9]{6}$/.test(pin)){joinError="Enter the six-digit PIN from your teacher.";render(true);return;}
 joinPin=pin;joinError="";
 act("lx_tournament_join",{p_id:state.id,p_pin:pin},()=>{joinPin="";joinError="";});
}
function startMatch(){if(state?.phase==="lobby"&&state.owner)act("lx_tournament_start",{p_id:state.id});}
function answer(i){
 if(!state||state.phase!=="running"||!state.question||state.answered||submittedKey===state.id+":"+state.index)return;
 const key=state.id+":"+state.index;
 act("lx_tournament_answer",{p_id:state.id,p_question:state.index,p_choice:i},()=>{submittedKey=key;});
}
function closeMatch(){
 if(!state?.owner)return;
 if(!confirm("End this tournament and reset ALL tournament points to zero? Normal game points will remain unchanged."))return;
 act("lx_tournament_close",{p_id:state.id},()=>{notice="Tournament ended. Tournament points reset to 0.";seenMatch=true;});
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&onPage())refresh();});
window.LughatiTournament={view,start,stop,refresh,create,join,startMatch,answer,closeMatch,generatePin,setJoinPin};
})();
