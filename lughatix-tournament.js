(function(){
"use strict";
const E=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const $=id=>document.getElementById(id);
const wallet=n=>window.LXLegendary?window.LXLegendary.tournamentWallet(n):E(n)+" Dinar";
const shuffle=input=>{const a=[...input];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
let poll=null,clock=null,state=null,sequence=0,loading=false,working=false,offset=0,renderKey="",seenMatch=false,notice="",sessionId=null,submittedKey="",joinPin="",joinError="";
const onPage=()=>Boolean(current&&activeView==="tournament"&&$("lxTournamentRoot"));
const isTeacher=()=>current?.role==="teacher";
const LEVELS={easy:"Beginner",medium:"Intermediate",hard:"Advanced",all:"All levels"};
const TYPES={
 "ar-en":["easy","Arabic → English"],"en-ar":["easy","English → Arabic"],"picture":["easy","Picture vocabulary"],"match":["easy","Match words"],"true-false":["easy","True / False"],
 "relations":["medium","Synonyms & antonyms"],"fill":["medium","Type the missing word"],"odd":["medium","Odd one out"],"number":["medium","Singular, dual & plural"],
 "definition":["hard","Arabic definitions"],"context":["hard","Meaning in context"],"scramble":["hard","Arrange the letters"],"situation":["hard","Phrases for situations"]
};
let localFeedback=null,playedFeedbackKey="",lastBoundaryRefresh=0;
let tourneyAudio=null;
const cueNodes=new Set();
let cueMatch=null,cueCountdown=Infinity,cueQuestion=-1,cueSecond=Infinity,cueTimeout=false,cueFinished=false;
function effectsOn(){return typeof soundEnabled!=="undefined"&&soundEnabled===true;}
function resetCueState(){cueMatch=null;cueCountdown=Infinity;cueQuestion=-1;cueSecond=Infinity;cueTimeout=false;cueFinished=false;}
function stopCues(){
 for(const node of cueNodes){try{node.stop();}catch(_){}}
 cueNodes.clear();
}
function updateSoundButton(){
 const b=$("lxTournamentSound");if(!b)return;
 const ready=effectsOn()&&tourneyAudio?.state==="running";
 const label=ready?"🔊 Sound Effects: ON":effectsOn()?"🔊 Enable sound":"🔇 Sound Effects: OFF";
 if(b.textContent!==label)b.textContent=label;
 b.setAttribute("aria-pressed",String(ready));
}
// Web Audio needs a real click on many browsers, especially phones.
function unlockSound(){
 if(!effectsOn())return;
 try{
  if(typeof getAudioContext!=="function")return;
  tourneyAudio=getAudioContext();
  if(tourneyAudio?.state==="suspended"){
   const resumed=tourneyAudio.resume();
   if(resumed?.then)resumed.then(()=>{if(onPage())updateSoundButton();}).catch(()=>{});
  }
 }catch(_){}
 updateSoundButton();
}
function soundAllowed(){return Boolean(onPage()&&!isTeacher()&&!document.hidden&&effectsOn()&&tourneyAudio?.state==="running");}
// Short, original UI tones are synthesized locally, no audio downloads or background music.
function tone(freq,finish,delay,duration,volume,wave="sine"){
 if(!soundAllowed())return;
 try{
  const ctx=tourneyAudio,osc=ctx.createOscillator(),gain=ctx.createGain(),t=ctx.currentTime+delay;
  osc.type=wave;osc.frequency.setValueAtTime(freq,t);
  if(finish!==freq)osc.frequency.exponentialRampToValueAtTime(finish,t+duration*.8);
  gain.gain.setValueAtTime(.0001,t);
  gain.gain.exponentialRampToValueAtTime(volume,t+Math.min(.012,duration*.2));
  gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
  osc.connect(gain);gain.connect(ctx.destination);cueNodes.add(osc);
  osc.onended=()=>{cueNodes.delete(osc);try{osc.disconnect();gain.disconnect();}catch(_){}};
  osc.start(t);osc.stop(t+duration+.01);
 }catch(_){}
}
function cue(type){
 if(!soundAllowed())return;
 switch(type){
  case "countdown": tone(420,420,0,.11,.09,"triangle");break;
  case "ready": tone(580,690,0,.15,.11,"triangle");break;
  case "question": tone(540,790,0,.12,.10,"triangle");tone(920,920,.13,.17,.08,"sine");break;
  case "tick": tone(310,250,0,.06,.025,"sine");break;
  case "urgent": tone(640,470,0,.075,.06,"triangle");tone(640,440,.11,.075,.045,"triangle");break;
  case "select": tone(600,480,0,.045,.035,"sine");break;
  case "submit": tone(390,540,0,.085,.07,"triangle");break;
  case "timeout": tone(285,145,0,.22,.075,"triangle");break;
  case "finish": tone(500,740,0,.22,.08,"triangle");tone(920,920,.24,.24,.09,"sine");break;
  case "preview": tone(660,820,0,.15,.08,"triangle");break;
 }
}
function toggleTournamentSound(){
 if(effectsOn()&&tourneyAudio?.state==="running"){
  if(typeof toggleSound==="function")toggleSound();
  stopCues();
 }else{
  if(!effectsOn()&&typeof toggleSound==="function")toggleSound();
  unlockSound();cue("preview");
 }
 updateSoundButton();
}
function clockCues(s,left){
 if(!s?.id||!s.joined||isTeacher())return;
 if(cueMatch!==s.id){resetCueState();cueMatch=s.id;}
 if(!soundAllowed())return;
 const remain=Math.ceil(left/1000);
 if(s.phase==="countdown"&&remain>=1&&remain<=5&&remain<cueCountdown){
  cueCountdown=remain;cue(remain===1?"ready":"countdown");return;
 }
 if(s.phase==="running"&&s.question){
  const idx=Number(s.index),key=s.id+":"+idx,done=s.answered||submittedKey===key||working;
  if(cueQuestion!==idx){
   cueQuestion=idx;cueSecond=remain;cueTimeout=false;
   if(!done&&remain>0)cue("question");
   return;
  }
  if(done)return; // No ticking or urgent beeps after this student's submission.
  if(remain===0&&!cueTimeout){cueTimeout=true;cue("timeout");return;}
  if(remain>0&&remain<cueSecond){cueSecond=remain;cue(remain<=5?"urgent":"tick");}
 }
 if(s.phase==="results"&&!cueFinished){cueFinished=true;cue("finish");}
}
let draft={key:"",text:"",matches:[],letters:[]};
let historyOpen=false,historyLoading=false,historyRows=[],historyMore=false,exportBusy=false,historyMessage="";
const keyboard=[..."ء أ إ آ ا ب ت ث ج ح خ د ذ ر ز س ش ص ض ط ظ ع غ ف ق ك ل م ن ه و ي ى ة ؤ ئ َ ُ ِ ّ ْ ً ٌ ٍ".split(" ")," "];
const statusNames={none:"No tournament",lobby:"Lobby open",countdown:"Starting soon",running:"In progress",results:"Final results"};
function view(){return '<div class="welcome"><div><h1 lang="ar" dir="rtl">بُطُولَةُ الْمُفْرَدَاتِ</h1><p>Mufradat Tournament · Live competition</p></div><span class="pill">Separate tournament wallet</span></div>'+(isTeacher()?'<div class="lx-tourney-history-toolbar"><button class="btn btn-light" onclick="LughatiTournament.toggleHistory()">📊 Tournament History &amp; Excel</button></div><section id="lxTournamentHistory" class="lx-tourney-history" hidden></section>': '<div class="lx-tourney-sound-toolbar"><button type="button" id="lxTournamentSound" class="btn btn-light" aria-pressed="false" onclick="LughatiTournament.toggleTournamentSound()">🔊 Enable sound</button></div>')+'<div id="lxTournamentRoot" class="lx-tournament"><div class="panel">Loading tournament…</div></div>';}
function stop(){
 sequence++;clearInterval(poll);clearInterval(clock);poll=clock=null;state=null;loading=working=false;renderKey="";submittedKey="";joinPin="";joinError="";draft={key:"",text:"",matches:[],letters:[]};historyOpen=false;historyLoading=false;historyRows=[];historyMore=false;exportBusy=false;historyMessage="";localFeedback=null;playedFeedbackKey="";lastBoundaryRefresh=0;stopCues();resetCueState();tourneyAudio=null;
}
function start(){
 stop();if(!onPage())return;
 if(sessionId!==current.id){sessionId=current.id;seenMatch=false;notice="";}
 updateSoundButton();refresh();poll=setInterval(refresh,2300);clock=setInterval(updateClock,200);
}
function modalError(error){
 const msg=error?.message||String(error||"Request failed");
 if(error?.code==="PGRST202"||/Could not find the function|schema cache/i.test(msg))return "Tournament has not been set up in Supabase. Ask your teacher to run the setup SQL.";
 return msg;
}
async function refresh(){
 if(!onPage()||loading||working)return;
 const token=sequence;loading=true;const sentAt=Date.now();
 try{
  const {data,error}=await supabaseClient.rpc("lx_tournament_state");
  if(token!==sequence||!onPage()||working)return;
  if(error)throw error;
  if(!data||typeof data!=="object")throw new Error("Invalid tournament response");
  if(state?.id&&data.phase==="none"){window.LXLegendary.refresh();seenMatch=true;notice="Tournament ended. Current tournament Dinar reset to 0; lifetime Dinar remains archived.";}
  if(data.id)seenMatch=true;
  if(state?.id!==data.id){joinPin="";joinError="";localFeedback=null;playedFeedbackKey="";stopCues();resetCueState();}
  if(data.feedback&&localFeedback?.key===data.id+":"+data.index) localFeedback=null;
  if(localFeedback?.key===data.id+":"+data.index&&!data.feedback){data.feedback=localFeedback.result;data.answered=true;data.my_points=Math.max(Number(data.my_points)||0,Number(localFeedback.result.my_points)||0);}
  state=data;offset=Number(data.server_ms||Date.now())-(sentAt+Date.now())/2;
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
function typeOptions(level){
 return '<option value="all">All question types</option>'+Object.entries(TYPES).filter(([cat,t])=>level==="all"||t[0]===level).map(([cat,t])=>'<option value="'+E(cat)+'">'+E(t[1])+'</option>').join("");
}
function noMatch(){
 return isTeacher()?'<div class="panel lx-tourney-create"><h2>Create tournament</h2><p>Open a lobby for students, then start when everyone has joined.</p>'+ (notice?'<div class="lx-tourney-notice">'+E(notice)+'</div>':'')+
 '<form id="lxTournamentForm" onsubmit="event.preventDefault();LughatiTournament.create()"><label>Competition name<input id="lxTournamentTitle" maxlength="80" value="Mufradat Tournament" required></label><div class="lx-tourney-form-grid"><label>Chapter<select id="lxTournamentChapter" onchange="LughatiTournament.settingsChanged()">'+chapterOptions()+'</select></label>'+
 '<label>Difficulty level<select id="lxTournamentLevel" onchange="LughatiTournament.settingsChanged()"><option value="all">All levels</option><option value="easy">Beginner</option><option value="medium">Intermediate</option><option value="hard">Advanced</option></select></label><label>Question type<select id="lxTournamentType" onchange="LughatiTournament.settingsChanged()">'+typeOptions("all")+'</select></label>'+
 '<label>Number of questions (1 – 500)<input id="lxTournamentCount" type="number" inputmode="numeric" min="1" max="500" step="1" required value="10" oninput="LughatiTournament.settingsChanged()"><small id="lxTournamentAvailable" class="lx-tourney-small"></small></label><label>Time per question<select id="lxTournamentSeconds" onchange="LughatiTournament.settingsChanged()"><option value="20">20 seconds</option><option value="30" selected>30 seconds</option><option value="45">45 seconds</option></select></label></div>'+
 '<label>6-digit tournament PIN<div class="lx-tourney-pin-inputrow"><input id="lxTournamentPin" type="text" inputmode="numeric" autocomplete="off" pattern="[0-9]{6}" maxlength="6" minlength="6" value="'+randomPin()+'" required aria-label="Six-digit tournament PIN"><button class="btn btn-light" type="button" onclick="LughatiTournament.generatePin()">Generate new PIN</button></div></label><p class="lx-tourney-small">Share this code only with participants. You can change all six digits before opening the lobby.</p><button class="btn btn-primary" type="submit">Open tournament lobby →</button></form><p class="lx-tourney-small">+10 Dinar for each correct answer, plus a speed bonus. Fastest correct answer earns a bonus equal to the number of participants; next correct answer earns one less. Incorrect answers receive 0. Closing the tournament clears only tournament balance. Lifetime Dinar is archived; Dirham and Fulus remain unchanged.</p></div>':
 '<div class="panel lx-tourney-empty"><div class="lx-tourney-icon">🏆</div><h2>'+ (seenMatch?"Tournament closed":"Waiting for a tournament") +'</h2><p>'+E(notice||"Your teacher will open the tournament lobby. Leave this page open to see it automatically.")+'</p><div class="lx-tourney-score">'+wallet(0)+'</div><button class="btn btn-light" onclick="LughatiTournament.refresh()">Check now</button></div>';
}
function board(s){
 const rows=Array.isArray(s.leaderboard)?s.leaderboard:[];
 return '<div class="panel lx-tourney-board"><div class="lx-tourney-board-head"><h3>'+ (isTeacher()?"Live student progress":"Tournament leaderboard") +'</h3><span class="pill">'+E(s.participants)+' participants</span></div>'+
 (rows.length?'<div class="lx-tourney-scroll"><table><thead><tr><th>Rank</th><th>Student</th><th>Answered</th><th>Speed bonus (Dinar)</th><th>Dinar</th></tr></thead><tbody>'+rows.map(r=>{
   const ratio=Math.max(0,Math.min(100,Number(r.answered)*100/Number(s.total||1)));
   return '<tr class="'+(r.is_me?'lx-tourney-me':'')+'"><td>'+E(r.position)+'</td><td><strong>'+E(r.name)+'</strong>'+(r.is_me?' <small>(You)</small>':'')+'</td><td><div class="lx-tourney-progress"><i style="width:'+ratio+'%"></i></div><small>'+E(r.answered)+' / '+E(s.total)+'</small></td><td>+'+E(r.speed_bonus||0)+'</td><td>'+wallet(r.points)+'</td></tr>';
 }).join("")+'</tbody></table></div>':'<p>No participants yet.</p>')+'</div>';
}
function matchView(s){
 const title='<div class="panel lx-tourney-header"><div class="lx-tourney-header-top"><span class="lx-tourney-status status-'+E(s.phase)+'">'+E(statusNames[s.phase]||s.phase)+'</span><span id="lxTourneyConnection" class="lx-tourney-small">Live · refreshes every few seconds</span></div><h2>'+E(s.title)+'</h2><p class="lx-tourney-small">'+E(LEVELS[s.difficulty]||"All levels")+' · '+E(TYPES[s.question_type]?.[1]||"All question types")+'</p><div class="lx-tourney-metrics"><div><small>Questions</small><strong>'+E(s.total)+'</strong></div><div><small>Seconds / question</small><strong>'+E(s.seconds)+'</strong></div><div><small>Players</small><strong>'+E(s.participants)+'</strong></div>'+(!isTeacher()?'<div><small>My tournament wallet</small>'+wallet(s.my_points||0)+'</div>':'')+'</div>'+
 '<div class="lx-tourney-timer" id="lxTourneyTimer" aria-live="polite"></div><div class="lx-tourney-progress lx-tourney-time-track"><i id="lxTourneyTimeBar"></i></div></div>';
 let ctrl="";
 if(isTeacher()){
  if(s.owner){
   ctrl='<div class="panel lx-tourney-controls"><h3>Host controls</h3>'+(s.pin?'<div class="lx-tourney-pin-card"><small>TOURNAMENT PIN · Share with students</small><strong dir="ltr">'+E(s.pin)+'</strong></div>':'')+'<p>'+E(s.phase==="lobby"?"Share the six-digit PIN and Tournament page with students. Start when your participants are ready.":s.phase==="results"?"Time is up. Review the final ranking, then end the tournament to archive the report and reset every participant’s tournament balance.":"You can monitor progress as the questions advance together.")+'</p><div class="lx-tourney-actions">'+
   (s.phase==="lobby"?'<button class="btn btn-primary" onclick="LughatiTournament.startMatch()" '+(s.participants<1?'disabled':'')+'>▶ Start tournament</button>':'')+
   '<button class="btn lx-tourney-danger" onclick="LughatiTournament.closeMatch()">'+(s.phase==="lobby"?"Cancel lobby":"End & reset balance")+'</button></div></div>';
  }else ctrl='<div class="panel"><p>Another teacher is hosting this tournament. Only the host can start or close it.</p></div>';
  ctrl+=board(s);
 }else if(!s.joined){
  ctrl='<div class="panel lx-tourney-empty"><h2>'+ (s.phase==="lobby"?"Ready to compete?":"Joining is closed") +'</h2><p>'+ (s.phase==="lobby"?"Join before the teacher begins. All players receive the same questions at the same time.":"Wait for the next tournament.")+'</p>'+(s.phase==="lobby"?'<form class="lx-tourney-join-form" onsubmit="event.preventDefault();LughatiTournament.join()"><label for="lxTournamentJoinPin">Enter the 6-digit PIN from your teacher</label><input id="lxTournamentJoinPin" type="text" inputmode="numeric" autocomplete="off" pattern="[0-9]{6}" minlength="6" maxlength="6" required value="'+E(joinPin)+'" oninput="LughatiTournament.setJoinPin(this)" placeholder="000000" aria-label="Tournament PIN"><button class="btn btn-primary" type="submit">Join tournament →</button>'+(joinError?'<p class="lx-tourney-pin-error" role="alert">'+E(joinError)+'</p>':'')+'</form>':'')+'</div>';
 }else if(s.phase==="lobby"||s.phase==="countdown"){
  ctrl='<div class="panel lx-tourney-empty"><div class="lx-tourney-icon">✓</div><h2>'+ (s.phase==="countdown"?"Get ready!":"You have joined") +'</h2><p>Stay on this page. The quiz will start automatically.</p></div>'+board(s);
 }else if(s.phase==="results"){
  ctrl='<div class="panel lx-tourney-empty"><div class="lx-tourney-icon">🏆</div><h2>Time is up!</h2><div class="lx-tourney-score">'+wallet(s.my_points)+'</div><p>Final results are available until your teacher ends and resets the tournament. Your permanent balance are unchanged.</p></div>'+board(s);
 }else if(s.phase==="running"&&s.question){
  const q=s.question,key=s.id+":"+s.index,done=s.answered||submittedKey===key,fb=s.feedback||(localFeedback?.key===key?localFeedback.result:null);
  if(draft.key!==key)draft={key,text:"",matches:[],letters:[]};
  ctrl='<div class="panel lx-tourney-question"><span class="pill">QUESTION '+E(Number(s.index)+1)+' / '+E(s.total)+'</span><p class="lx-tourney-prompt">'+E(q.prompt)+'</p>'+questionPicture(q)+(q.ar?'<div class="lx-tourney-ar" dir="auto">'+contextText(q)+'</div>':'')+(q.statement?'<p class="lx-tourney-statement" dir="auto">'+E(q.statement)+'</p>':'')+(q.hint?'<p class="lx-tourney-hint">Hint: '+E(q.hint)+'</p>':'')+
  questionControls(q,done,fb)+
  (fb?feedbackView(fb):done?'<p class="lx-tourney-notice">✓ Answer recorded. Wait for the next question.</p>':'<p class="lx-tourney-small">Submit your answer before the timer ends.</p>')+'</div>'+board(s);
 }else ctrl='<div class="panel">Waiting for the next question…</div>';
 return title+ctrl;
}
function contextText(q){
 const text=String(q.ar||""),a=q.focus_start,b=q.focus_end;
 if(Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&b>a&&b<=text.length)return E(text.slice(0,a))+'<mark>'+E(text.slice(a,b))+'</mark>'+E(text.slice(b));
 return E(text);
}
function questionPicture(q){
 if(Array.isArray(q.crop)&&q.crop.length===7){
  const [file,W,H,x,y,w,h]=q.crop;
  if(/^mufradat-c(?:[2-9]|1[0-2])\.webp$/.test(file)&&[W,H,x,y,w,h].every(Number.isFinite)&&W<=2000&&H<=2000&&w>0&&h>0&&x>=0&&y>=0&&x+w<=W&&y+h<=H&&W>w&&H>h){
   return '<div class="lx-tourney-image" role="img" aria-label="Vocabulary illustration" style="aspect-ratio:'+w+'/'+h+';background-image:url('+file+');background-size:'+(100*W/w)+'% '+(100*H/h)+'%;background-position:'+(100*x/(W-w))+'% '+(100*y/(H-h))+'%"></div>';
  }
 }
 if(Number.isInteger(q.image)&&q.image>=0&&q.image<32){
  const i=q.image%16,atlas=q.image<16?"mufradat-pictures.webp":"mufradat-actions.webp";
  return '<div class="lx-tourney-image" aria-label="Vocabulary illustration" role="img" style="aspect-ratio:1;background-image:url('+atlas+');background-size:400% 400%;background-position:'+(i%4)*100/3+'% '+Math.floor(i/4)*100/3+'%"></div>';
 }
 return "";
}
function feedbackView(f){
 const correct=f.correct===true,bonus=Number(f.speed_bonus)||0,rank=Number(f.speed_rank)||0;
 return '<div role="status" aria-live="polite" class="lx-tourney-feedback '+(correct?'lx-feedback-correct':'lx-feedback-wrong')+'"><strong>'+ (correct?'✓ CORRECT! +'+E(f.points)+' DINAR':'✗ INCORRECT · 0 DINAR')+'</strong><span>'+(correct?'+10 correct answer'+(bonus?' · +'+E(bonus)+' speed bonus · Fastest correct #'+E(rank):''):'Keep trying!')+'</span><small>Wait for the next question.</small></div>';
}
function questionControls(q,done,fb){
 const disabled=done?" disabled":"",kind=q.kind||"mcq";
 if(kind==="match")return '<div class="lx-tourney-match">'+(q.left||[]).map((label,i)=>'<label><b dir="auto">'+E(label)+'</b><select id="lxTourneyMatch'+i+'" onchange="LughatiTournament.setMatch('+i+',this.value)"'+disabled+'><option value="">Select meaning</option>'+(q.right||[]).map((name,j)=>'<option value="'+j+'" '+(draft.matches[i]===j?'selected':'')+'>'+E(name)+'</option>').join("")+'</select></label>').join("")+'</div><button class="btn btn-primary lx-tourney-submit" onclick="LughatiTournament.submitSpecial()"'+disabled+'>Submit matches</button>';
 if(kind==="type")return '<form class="lx-tourney-typed" onsubmit="event.preventDefault();LughatiTournament.submitSpecial()"><input id="lxTourneyTyped" dir="rtl" lang="ar" autocomplete="off" aria-label="Arabic answer" maxlength="500" value="'+E(draft.text)+'" oninput="LughatiTournament.setText(this.value)" placeholder="اكتب الإجابة هنا"'+disabled+'><div class="lx-tourney-keyboard">'+keyboard.map((k,i)=>'<button type="button" onclick="LughatiTournament.typeKey('+i+')"'+disabled+'>'+E(k===" "?"␣":k)+'</button>').join("")+'<button type="button" onclick="LughatiTournament.typeKey(-1)"'+disabled+'>⌫</button></div><button class="btn btn-primary lx-tourney-submit" type="submit"'+disabled+'>Submit answer</button></form>';
 if(kind==="scramble"){
  const letters=q.letters||[];
  return '<div class="lx-tourney-built" dir="rtl">'+E(draft.letters.map(i=>letters[i]).join("")||"—")+'</div><div class="lx-tourney-letters">'+letters.map((l,i)=>'<button type="button" onclick="LughatiTournament.pickLetter('+i+')"'+(done||draft.letters.includes(i)?' disabled':'')+'>'+E(l)+'</button>').join("")+'</div><div class="lx-tourney-actions lx-tourney-answer-actions"><button class="btn btn-light" onclick="LughatiTournament.pickLetter(-1)"'+disabled+'>⌫ Undo</button><button class="btn btn-primary" onclick="LughatiTournament.submitSpecial()"'+disabled+'>Submit word</button></div>';
 }
 return '<div class="lx-tourney-options">'+(q.options||[]).map((o,i)=>'<button type="button" class="lx-tourney-option'+(fb&&fb.response===i?(fb.correct?" lx-option-correct":" lx-option-wrong"):"")+'" onclick="LughatiTournament.answer('+i+')"'+disabled+'><span>'+String.fromCharCode(65+i)+'</span><b dir="auto">'+E(o)+'</b></button>').join("")+'</div>';
}
function render(force=false){
 if(!onPage()||!state)return;
 const key=JSON.stringify([state.phase,state.id,state.owner,state.joined,state.index,state.answered,state.feedback,state.my_points,state.participants,state.leaderboard,state.pin,state.difficulty,state.question_type,submittedKey,notice,joinError]);
 if(!force&&key===renderKey)return;
 // Preserve the previous form input values when waiting for a match.
 if(state.phase==="none"&&renderKey&&$("lxTournamentForm")&&!force){renderKey=key;return;}
 if(!force&&state.phase==="running"&&draft.key===state.id+":"+state.index&&["lxTourneyTyped","lxTourneyMatch0","lxTourneyMatch1","lxTourneyMatch2","lxTourneyMatch3"].includes(document.activeElement?.id))return;
 $("lxTournamentRoot").innerHTML=state.phase==="none"?noMatch():matchView(state);renderKey=key;
 if(state.phase==="none"&&isTeacher())settingsChanged();
}
function updateClock(){
 if(!state||!onPage())return;
 updateSoundButton();
 const el=$("lxTourneyTimer"),bar=$("lxTourneyTimeBar");if(!el||!bar)return;
 const now=Date.now()+offset,start=Number(state.starts_ms),seconds=Number(state.seconds)*1000;
 let text="",left=0,pct=0;
 if(state.phase==="lobby")text="Waiting for the teacher to start";
 else if(state.phase==="countdown"){left=Math.max(0,start-now);text="Starting in "+Math.ceil(left/1000)+"s";pct=Math.min(100,left/5000*100);}
 else if(state.phase==="running"){left=Math.max(0,start+(Number(state.index)+1)*seconds-now);text="Question "+(Number(state.index)+1)+" of "+state.total+" · "+Math.ceil(left/1000)+"s";pct=Math.min(100,left/seconds*100);}
 else if(state.phase==="results")text="Completed · waiting for host to reset";
 el.textContent=text;bar.style.width=pct+"%";clockCues(state,left);
 if((state.phase==="countdown"||state.phase==="running")&&left<=0&&Date.now()-lastBoundaryRefresh>600){lastBoundaryRefresh=Date.now();refresh();}
 if(state.phase==="running"&&left<=0){$("lxTournamentRoot").querySelectorAll(".lx-tourney-question button,.lx-tourney-question input,.lx-tourney-question select").forEach(b=>b.disabled=true);}
}
function getPool(chapter,level,type){
 const bank=window.LUGHATIX_CHAPTERS||{};
 const chapters=chapter===0?Object.values(bank):[bank[chapter]];
 const types=Object.keys(TYPES).filter(cat=>(level==="all"||TYPES[cat][0]===level)&&(type==="all"||cat===type));
 return chapters.filter(Boolean).flatMap(ch=>types.flatMap(cat=>(ch.bank[cat]||[]).map(q=>({cat,q}))));
}
function isValid(entry){
 const {cat,q}=entry;
 if(!q||!q.q)return false;
 if(cat==="match")return Array.isArray(q.pairs)&&q.pairs.length===4&&q.pairs.every(p=>Array.isArray(p)&&p.length===2)&&new Set(q.pairs.map(p=>p[0])).size===4&&new Set(q.pairs.map(p=>p[1])).size===4;
 if(cat==="fill")return typeof q.a==="string"&&q.a.trim().length>0;
 if(cat==="scramble")return typeof q.a==="string"&&Array.isArray(q.letters)&&q.letters.length>=2&&q.letters.length<=50;
 if(cat==="picture"&&q.image==null&&!q.crop)return false;
 return Array.isArray(q.opts)&&q.opts.length>=2&&q.opts.length<=4&&q.opts.includes(q.a)&&new Set(q.opts).size===q.opts.length;
}
const poolCache=new Map();
function validPool(chapter,level,type){
 const cacheKey=[chapter,level,type].join(":");
 if(poolCache.has(cacheKey))return poolCache.get(cacheKey);
 const seen=new Set();
 const list=getPool(chapter,level,type).filter(entry=>{
  if(!isValid(entry))return false;
  const {cat,q}=entry;
  const key=JSON.stringify([cat,q.q,q.ar,q.statement,q.a,q.crop,q.image,q.hint,q.start,q.end,q.opts?[...q.opts].sort():null,q.pairs,q.letters]);
  if(seen.has(key))return false;seen.add(key);return true;
 });
 if(poolCache.size>=24)poolCache.delete(poolCache.keys().next().value);
 if(list.length)poolCache.set(cacheKey,list);
 return list;
}
function settingsChanged(){
 const ch=$("lxTournamentChapter"),lev=$("lxTournamentLevel"),type=$("lxTournamentType"),count=$("lxTournamentCount"),info=$("lxTournamentAvailable");
 if(!ch||!lev||!type||!count||!info)return;
 const previous=type.value,options=typeOptions(lev.value);
 if(type.dataset.level!==lev.value){type.innerHTML=options;type.dataset.level=lev.value;type.value=(previous==="all"||TYPES[previous]&&(lev.value==="all"||TYPES[previous][0]===lev.value))?previous:"all";}
 const total=validPool(Number(ch.value),lev.value,type.value).length,max=Math.min(500,total);
 count.max=String(Math.max(1,max));
 const n=Number(count.value),minutes=n*Number($("lxTournamentSeconds")?.value||30)/60;
 count.setCustomValidity(max<1?"No valid questions in this selection.":!Number.isInteger(n)||n<1||n>max?"Choose 1 to "+max+" available questions.":"");
 info.textContent=total.toLocaleString()+" distinct questions available · Maximum "+max+(Number.isInteger(n)&&n>=1&&n<=max?" · Approx. "+Number(minutes.toFixed(1))+" min":"");
}
function selectedQuestions(chapter,level,type,count){
 if(!Number.isInteger(count)||count<1||count>500)throw Error("Choose between 1 and 500 questions.");
 const pool=shuffle(validPool(chapter,level,type));
 if(pool.length<count)throw Error("Only "+pool.length+" questions are available. Reduce the count or choose more chapters or question types.");
 // Prefer different stems before using variants with different distractors.
 const first=[],later=[],stems=new Set();
 for(const item of pool){const q=item.q,key=JSON.stringify([item.cat,q.q,q.ar,q.a,q.statement,q.crop,q.image,q.hint]);(stems.has(key)?later:first).push(item);stems.add(key);}
 return first.concat(later).slice(0,count).map(({cat,q})=>{
  const base={category:cat,prompt:String(q.q||"Choose the correct answer."),ar:String(q.ar||""),statement:String(q.statement||""),hint:String(q.hint||"")};
  if(cat==="match"){
   const left=q.pairs.map(p=>String(p[0])),right=shuffle(q.pairs.map(p=>String(p[1])));
   return {...base,kind:"match",left,right,correct_match:q.pairs.map(p=>right.indexOf(String(p[1])))};
  }
  if(cat==="fill")return {...base,kind:"type",answer:String(q.a)};
  if(cat==="scramble")return {...base,kind:"scramble",answer:String(q.a),letters:shuffle(q.letters.map(String))};
  const options=shuffle(q.opts.map(String));
  const result={...base,kind:"mcq",options,correct:options.indexOf(String(q.a))};
  if(cat==="picture"){if(q.crop)result.crop=q.crop;else result.image=q.image;}
  if(cat==="context"){result.focus_start=q.start;result.focus_end=q.end;}
  return result;
 });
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
  if(after)after(data);
 }catch(error){if(token===sequence&&onPage())toast(modalError(error));}
 finally{
  if(token===sequence&&onPage()){working=false;renderKey="";render(true);refresh();}
 }
}
async function create(){
 try{
  const title=$("lxTournamentTitle").value.trim(),chapter=Number($("lxTournamentChapter").value),level=$("lxTournamentLevel").value,type=$("lxTournamentType").value,count=Number($("lxTournamentCount").value),seconds=Number($("lxTournamentSeconds").value);
  const pin=$("lxTournamentPin")?.value.trim()||"";
  if(!/^[0-9]{6}$/.test(pin))throw new Error("Enter exactly six numeric digits for the PIN.");
  const questions=selectedQuestions(chapter,level,type,count);
  await act("lx_tournament_create",{p_title:title,p_chapter:chapter,p_seconds:seconds,p_questions:questions,p_pin:pin,p_level:level,p_question_type:type},()=>{notice="";});
 }catch(error){toast(modalError(error));}
}
function join(){
 if(state?.phase!=="lobby"||state.joined)return;
 const pin=$("lxTournamentJoinPin")?.value.trim()||joinPin;
 if(!/^[0-9]{6}$/.test(pin)){joinError="Enter the six-digit PIN from your teacher.";render(true);return;}
 joinPin=pin;joinError="";unlockSound();
 act("lx_tournament_join",{p_id:state.id,p_pin:pin},()=>{joinPin="";joinError="";});
}
function startMatch(){if(state?.phase==="lobby"&&state.owner)act("lx_tournament_start",{p_id:state.id});}
function canAnswer(){return Boolean(state?.phase==="running"&&state.question&&!state.answered&&submittedKey!==state.id+":"+state.index&&!working);}
function answer(response){
 if(!canAnswer())return;
 const key=state.id+":"+state.index;
 // Unlock the existing sound engine during the user's click, before the asynchronous RPC.
 unlockSound();stopCues();cue("submit");
 act("lx_tournament_submit_answer",{p_id:state.id,p_question:state.index,p_response:response},result=>{
  if(!result||typeof result.correct!=="boolean")throw Error("Answer confirmation unavailable. Refresh to check your result.");
  submittedKey=key;localFeedback={key,result};
  if(state&&state.id+":"+state.index===key){state.feedback=result;state.answered=true;state.my_points=result.my_points;}
  if(playedFeedbackKey!==key){
   playedFeedbackKey=key;
   stopCues();
   try{if(effectsOn()&&!document.hidden&&typeof playEffect==="function")playEffect(result.correct?"correct":"wrong");}catch(_){}
  }
 });
}
function setText(v){if(canAnswer())draft.text=String(v||"").slice(0,500);}
function setMatch(i,v){if(canAnswer()){unlockSound();cue("select");draft.matches[i]=v===""?null:Number(v);}}
function typeKey(i){if(!canAnswer())return;unlockSound();cue("select");const field=$("lxTourneyTyped");if(!field)return;const start=field.selectionStart??field.value.length,end=field.selectionEnd??start;const pos=i<0&&start===end?Math.max(0,start-1):start;field.setRangeText(i<0?"":keyboard[i],pos,end,"end");setText(field.value);field.focus();}
function pickLetter(i){if(!canAnswer())return;unlockSound();cue("select");const letters=state.question.letters||[];if(i===-1)draft.letters.pop();else if(Number.isInteger(i)&&i>=0&&i<letters.length&&!draft.letters.includes(i))draft.letters.push(i);render(true);}
function submitSpecial(){
 if(!canAnswer())return;const q=state.question;
 if(q.kind==="match"){if(draft.matches.length!==4||Array.from({length:4},(_,i)=>draft.matches[i]).some(v=>!Number.isInteger(v))||new Set(draft.matches).size!==4){toast("Match every word to a different meaning.");return;}answer([...draft.matches]);}
 else if(q.kind==="type"){const val=$("lxTourneyTyped")?.value??draft.text;if(!val.trim()){toast("Type your answer first.");return;}answer(val);}
 else if(q.kind==="scramble"){if(draft.letters.length!==q.letters.length){toast("Use all the letters.");return;}answer(draft.letters.map(i=>q.letters[i]).join(""));}
}
function formatMYT(s){
 if(!s)return "—";try{return new Intl.DateTimeFormat("en-MY",{timeZone:"Asia/Kuala_Lumpur",dateStyle:"medium",timeStyle:"short"}).format(new Date(s));}catch(_){return String(s);}
}
function historyAllowed(){return onPage()&&isTeacher()&&$("lxTournamentHistory");}
function renderHistory(){
 if(!historyAllowed())return;
 const el=$("lxTournamentHistory");el.hidden=!historyOpen;
 if(!historyOpen)return;
 el.innerHTML='<div class="panel lx-history-panel"><div class="lx-tourney-board-head"><div><h2>Tournament History</h2><p>Final results for tournaments you hosted. Historical balances do not affect the normal scoreboard.</p></div><button class="btn btn-light" onclick="LughatiTournament.toggleHistory()">Hide</button></div><p id="lxTournamentHistoryMessage" class="lx-history-status" role="status">'+E(historyMessage|| (historyLoading?"Loading archived tournaments…":""))+'</p>'+
 (historyRows.length?'<div class="lx-tourney-scroll"><table class="lx-history-table"><thead><tr><th>Tournament</th><th>Closed (MYT)</th><th>Participants</th><th>Questions</th><th>Report</th></tr></thead><tbody>'+
 historyRows.map(r=>'<tr><td><b>'+E(r.title)+'</b><br><small>'+E(r.chapter===0?"All chapters":"Chapter "+r.chapter)+' · '+E(LEVELS[r.difficulty]||"All levels")+'</small></td><td>'+E(formatMYT(r.closed_at))+'</td><td>'+E(r.participants)+'</td><td>'+E(r.total)+'</td><td><button class="btn btn-primary" onclick="LughatiTournament.exportReport('+Number(r.id)+')" '+(exportBusy?'disabled':'')+'>⬇ Excel (.xlsx)</button></td></tr>').join("")+'</tbody></table></div>':
 '<p>'+(historyLoading?'Loading…':'No archived tournaments yet. End a tournament to save its report.')+'</p>')+
 '<div class="lx-history-actions"><button class="btn btn-light" onclick="LughatiTournament.loadHistory(true)" '+(historyLoading||exportBusy?'disabled':'')+'>Refresh history</button>'+(historyMore?'<button class="btn btn-light" onclick="LughatiTournament.loadHistory(false)" '+(historyLoading||exportBusy?'disabled':'')+'>Load older tournaments</button>':'')+'</div></div>';
}
function toggleHistory(){
 if(!historyAllowed())return;historyOpen=!historyOpen;renderHistory();if(historyOpen&&!historyRows.length&&!historyLoading)loadHistory(true);
}
async function loadHistory(reset=true){
 if(!historyAllowed()||historyLoading||exportBusy)return;
 const token=sequence;historyLoading=true;historyMessage="";renderHistory();
 try{
  const before=reset||!historyRows.length?null:historyRows[historyRows.length-1].id;
  const {data,error}=await supabaseClient.rpc("lx_tournament_history",{p_before:before,p_limit:30});
  if(token!==sequence||!historyAllowed())return;if(error)throw error;if(!Array.isArray(data))throw Error("Invalid history response");
  historyRows=reset?data:historyRows.concat(data);historyMore=data.length===30;
 }catch(e){if(token===sequence&&historyAllowed())historyMessage=modalError(e);}
 finally{if(token===sequence&&historyAllowed()){historyLoading=false;renderHistory();}}
}
async function exportReport(id){
 if(!historyAllowed()||exportBusy||!historyRows.some(r=>Number(r.id)===Number(id)))return;
 const token=sequence;exportBusy=true;historyMessage="Loading tournament report…";renderHistory();
 const progress=text=>{
  if(token!==sequence||!historyAllowed())throw Error("Download cancelled");
  historyMessage=text;const el=$("lxTournamentHistoryMessage");if(el)el.textContent=text;
 };
 try{
  if(!window.LughatiTournamentXLSX)throw Error("Excel exporter not loaded. Refresh the page.");
  const {data:report,error}=await supabaseClient.rpc("lx_tournament_report",{p_id:id});
  if(error)throw error;progress("Loading archived answers…");
  if(!report?.meta||!Array.isArray(report.players)||!Array.isArray(report.questions))throw Error("Invalid report response");
  let answers=[],afterPlayer=null,afterQuestion=-1;
  const expected=Number(report.meta.answer_count)||0;
  while(answers.length<expected){
   const {data:batch,error:err}=await supabaseClient.rpc("lx_tournament_report_answers",{p_id:id,p_after_player:afterPlayer,p_after_question:afterQuestion,p_limit:3000});
   if(err)throw err;if(!Array.isArray(batch)||!batch.length)throw Error("Incomplete archive response. Please try again.");
   const last=batch[batch.length-1];if(last.player_id===afterPlayer&&last.question_no===afterQuestion)throw Error("Archive pagination did not advance");
   answers.push(...batch);afterPlayer=last.player_id;afterQuestion=last.question_no;
   progress("Archived answers loaded: "+answers.length.toLocaleString()+" / "+expected.toLocaleString());
  }
  if(answers.length!==expected)throw Error("Archive count did not match. Please try again.");
  progress("Building Excel workbook…");
  const file=await window.LughatiTournamentXLSX.download(report,answers,progress);
  progress("Excel download prepared: "+file);
 }catch(e){if(token===sequence&&historyAllowed())historyMessage=modalError(e);}
 finally{if(token===sequence&&historyAllowed()){exportBusy=false;renderHistory();}}
}
function closeMatch(){
 if(!state?.owner)return;
 if(!confirm("End this tournament? Results will be archived for Excel download, then all tournament balance will reset to zero. Normal game balance remain unchanged."))return;
 act("lx_tournament_close",{p_id:state.id},()=>{notice="Tournament ended. Report archived in Tournament History. Tournament balance reset to 0.";seenMatch=true;if(historyOpen)loadHistory(true);});
}
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&onPage())refresh();});
window.LughatiTournament={activityActive:()=>Boolean(canAnswer()&&state.joined&&!isTeacher()&&Date.now()+offset<Number(state.starts_ms)+(Number(state.index)+1)*Number(state.seconds)*1000),view,start,stop,refresh,create,join,startMatch,answer,closeMatch,generatePin,setJoinPin,settingsChanged,setText,setMatch,typeKey,pickLetter,submitSpecial,toggleHistory,loadHistory,exportReport,toggleTournamentSound};
})();
