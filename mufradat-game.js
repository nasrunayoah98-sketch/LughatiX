(function(){
"use strict";
const catalog=[
 {id:"easy",arabic:"الْمُبْتَدِئُ",en:"Beginner",seconds:20,cats:[["ar-en","Arabic → English","الْعَرَبِيَّةُ إِلَى الْإِنْجِلِيزِيَّةِ"],["en-ar","English → Arabic","الْإِنْجِلِيزِيَّةُ إِلَى الْعَرَبِيَّةِ"],["picture","Picture vocabulary","الْمُفْرَدَاتُ بِالصُّوَرِ"],["match","Match the words","الْمُطَابَقَةُ"],["true-false","True / False","صَحِيحٌ أَمْ خَطَأٌ"],["listening","Listening practice","الِاسْتِمَاعُ"]]},
 {id:"medium",arabic:"الْمُتَوَسِّطُ",en:"Intermediate",seconds:30,cats:[["relations","Synonyms & antonyms","الْمُرَادِفُ وَالْمُضَادُّ"],["fill","Type the missing word","إِكْمَالُ الْفَرَاغِ"],["odd","Odd one out","الْكَلِمَةُ الْمُخْتَلِفَةُ"],["number","Singular, dual & plural","الْمُفْرَدُ وَالْمُثَنَّى وَالْجَمْعُ"],["writing","Writing practice","الْكِتَابَةُ"]]},
 {id:"hard",arabic:"الْمُنْتَهِي",en:"Advanced",seconds:45,cats:[["definition","Arabic definitions","التَّعْرِيفَاتُ"],["context","Meaning in context","الْمَعْنَى فِي السِّيَاقِ"],["scramble","Arrange letters","تَرْتِيبُ الْحُرُوفِ"],["situation","Phrases for situations","التَّرَاكِيبُ فِي الْمَوَاقِفِ"]]}
];
const source=id=>["listening","writing"].includes(id)?"ar-en":id;
const $=id=>document.getElementById(id);
const escapeHTML=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const normalized=s=>String(s??"").normalize("NFKC").replace(/[\u064B-\u065F\u0670\u0640]/g,"").replace(/\s+/g," ").trim();
const shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
let chapter=1,level="easy",state=null,deck={},activeMs=0,studentId=null,timer=null,lastTick=0,breakActive=false;
const quizAudio=new Audio();
quizAudio.src="lughatix-quiz.mp3";quizAudio.loop=true;quizAudio.preload="none";quizAudio.volume=.32;
let musicNotice=false;
function playMusic(){
 if(!state||state.finished||state.locked||breakActive||!musicEnabled||document.hidden||state.cat==="listening")return;
 quizAudio.play().catch(()=>{if(!musicNotice){musicNotice=true;const el=$("mfAudioHint");if(el)el.textContent="Music blocked by the browser. Tap Resume music."; }});
}
function pauseMusic(){quizAudio.pause();}
function musicChanged(){if(musicEnabled)playMusic();else pauseMusic();}
function stopTimer(){if(timer!==null){clearInterval(timer);timer=null;}}
function closeBreak(){const dlg=$("mfMotivation");if(dlg){const video=dlg.querySelector("video");if(video){video.pause();video.removeAttribute("src");video.load();}if(dlg.open)dlg.close();dlg.remove();}breakActive=false;}
function leave(reset=false){
 stopTimer();pauseMusic();if(state?.cat==="listening")window.speechSynthesis?.cancel();closeBreak();state=null;
 if(reset){deck={};studentId=null;activeMs=0;quizAudio.currentTime=0;}
}
function account(){
 const id=current?.id??null;
 if(id!==studentId){leave(true);studentId=id;}
 return Boolean(current&&studentId);
}
function area(){return $("gameArea");}
function open(which){
 if(!account())return;
 if(activeView!=="games")go("games");
 // Cancel legacy game and pending callbacks before opening this module.
 clearInterval(gameTimer);quizState=null;stopBackgroundMusic();leave(false);
 if(["easy","medium","hard"].includes(String(which).toLowerCase()))level=String(which).toLowerCase();
 const el=area();if(!el)return;
 el.classList.remove("hide");
 renderMenu();
 el.scrollIntoView({behavior:"smooth",block:"start"});
}
function openSkill(skill){open(skill==="listening"?"easy":"medium");}
function playListening(){const q=state?.questions[state.index];if(!q?.audio||state.locked)return;if(!window.speechSynthesis||!window.SpeechSynthesisUtterance){toast("Arabic audio is not available on this browser.");return;}speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(q.audio);u.lang="ar-SA";const v=speechSynthesis.getVoices().find(v=>v.lang.toLowerCase().startsWith("ar"));if(v)u.voice=v;u.rate=.8;u.onerror=()=>toast("Arabic voice unavailable. Enable an Arabic voice in your device settings.");speechSynthesis.speak(u);}
function renderMenu(){
 const el=area();if(!el)return;
 const l=catalog.find(x=>x.id===level),ch=window.LUGHATIX_CHAPTERS[chapter];
 el.innerHTML=`<div class="mf-shell">
 <div class="mf-head"><div><div class="mf-eyebrow">CHAPTER ${chapter} · ${escapeHTML(ch.ar)}</div><h2>الْمُفْرَدَاتُ</h2><p>Vocabulary Challenge</p></div><button class="btn btn-light btn-small" onclick="LughatiMufradat.close()">Close ×</button></div>
 <label class="mf-chapter"><span>Select chapter · الْبَابُ</span><select aria-label="Select chapter" onchange="LughatiMufradat.chooseChapter(Number(this.value))">${Object.entries(window.LUGHATIX_CHAPTERS).map(([n,c])=>`<option value="${n}" ${Number(n)===chapter?"selected":""}>Bab ${n} · ${escapeHTML(c.en)} · ${escapeHTML(c.ar)}</option>`).join("")}</select><small>${ch.count.toLocaleString()} questions · ${ch.vocab} vocabulary entries</small></label>
 <div class="mf-levels">${catalog.map(x=>`<button class="mf-level ${x.id} ${level===x.id?'selected':''}" aria-pressed="${level===x.id}" onclick="LughatiMufradat.chooseLevel('${x.id}')"><b lang="ar" dir="rtl">${x.arabic}</b><small>${x.en}</small><span>${x.cats.reduce((sum,[id])=>sum+(ch.bank[source(id)]?.length||0),0)} questions</span></button>`).join("")}</div>
 <div class="mf-meta"><span>Choose a challenge</span><span>10 questions per round · ${l.seconds}s per question</span></div>
 <div class="mf-modes">${l.cats.map(([id,en,ar])=>`<button class="mf-mode" onclick="LughatiMufradat.start('${id}')"><span lang="ar" dir="rtl">${ar}</span><strong>${en}</strong><small>${ch.bank[source(id)].length} questions · Play →</small></button>`).join("")}</div>
 <p class="mf-foot">+10 Dirham per correct answer · Questions are shuffled · Motivation break every 5 active minutes</p>
 </div>`;
}
function chooseChapter(n){if(window.LUGHATIX_CHAPTERS[n]){chapter=n;renderMenu();}}
function chooseLevel(id){if(catalog.some(x=>x.id===id)){level=id;renderMenu();}}
function close(){leave(false);const el=area();if(el)el.classList.add("hide");}
function draw(cat){
 const all=window.LUGHATIX_CHAPTERS[chapter].bank[source(cat)], key=chapter+":"+cat, size=Math.min(10,all.length);
 let order=deck[key]??[];
 if(order.length<size){
  const old=new Set(order);
  order=order.concat(shuffle(all.filter(q=>!old.has(q.id))).map(q=>q.id));
 }
 const ids=order.splice(0,size);deck[key]=order;
 const map=new Map(all.map(q=>[q.id,q]));
 return ids.map(id=>{const q=map.get(id);if(cat==="listening")return {...q,q:"Listen to the Arabic word, then choose its English meaning.",audio:q.ar,ar:""};if(cat==="writing")return {id:q.id,q:"Write the Arabic word for: "+q.a,kind:"type",a:q.ar};return q;});
}
function start(cat){
 if(!account())return;
 const l=catalog.find(x=>x.cats.some(y=>y[0]===cat));if(!l)return;
 level=l.id;
 if(!window.LUGHATIX_CHAPTERS?.[chapter]?.bank?.[source(cat)]?.length){toast("Question bank not loaded. Please refresh.");return;}
 stopTimer();closeBreak();pauseMusic();quizState=null;
 state={cat,level:l.id,duration:l.seconds,questions:draw(cat),index:0,score:0,locked:false,finished:false,leftMs:l.seconds*1000,selected:[],token:Symbol(),roundId:LXProfile.roundId()};
 musicNotice=false;quizAudio.currentTime=0;
 showQuestion();
}
function heading(q){
 if(state.cat==="context"&&q.start!=null){
  return escapeHTML(q.ar.slice(0,q.start))+'<mark>'+escapeHTML(q.ar.slice(q.start,q.end))+'</mark>'+escapeHTML(q.ar.slice(q.end));
 }
 return escapeHTML(q.ar??"");
}
function picture(q){
 if(q.crop){
  const [file,W,H,x,y,w,h]=q.crop;
  return `<div class="mf-picture mf-crop" role="img" aria-label="Vocabulary illustration" style="aspect-ratio:${w}/${h};background-image:url('${file}');background-size:${100*W/w}% ${100*H/h}%;background-position:${100*x/(W-w)}% ${100*y/(H-h)}%"></div>`;
 }
 const idx=q.image%16;
 const atlas=q.image<16?"mufradat-pictures.webp":"mufradat-actions.webp";
 return `<div class="mf-picture" role="img" aria-label="Vocabulary photograph" style="background-image:url('${atlas}');background-position:${(idx%4)*100/3}% ${Math.floor(idx/4)*100/3}%"></div>`;
}
const keys="ء أ إ آ ا ب ت ث ج ح خ د ذ ر ز س ش ص ض ط ظ ع غ ف ق ك ل م ن ه و ي ى ة ؤ ئ َ ُ ِ ّ ْ ً ٌ ٍ".split(" ");
function showQuestion(){
 const s=state;if(!s||s.finished)return;
 stopTimer();s.locked=false;s.selected=[];s.leftMs=s.duration*1000;
 const q=s.questions[s.index],label=catalog.find(x=>x.id===s.level).cats.find(x=>x[0]===s.cat);
 let controls="";
 if(q.kind==="match"){
  s.matchOptions=shuffle(q.pairs.map(p=>p[1]));
  controls=`<div class="mf-match">${q.pairs.map((p,i)=>`<label><span dir="rtl" lang="ar">${escapeHTML(p[0])}</span><select aria-label="Meaning for ${escapeHTML(p[0])}" id="mfMatch${i}"><option value="">Select meaning</option>${s.matchOptions.map((e,j)=>`<option value="${j}">${escapeHTML(e)}</option>`).join("")}</select></label>`).join("")}</div><button class="btn btn-primary mf-submit" onclick="LughatiMufradat.submit()">Check matches</button>`;
 }else if(q.kind==="type"){
  controls=`<form class="mf-type" onsubmit="event.preventDefault();LughatiMufradat.submit()"><input id="mfTyping" lang="ar" dir="rtl" aria-label="Arabic answer" autocomplete="off" spellcheck="false" placeholder="اُكْتُبْ هُنَا"><div class="mf-keyboard">${keys.map((k,i)=>`<button type="button" aria-label="${escapeHTML(k)}" onclick="LughatiMufradat.key(${i})">${escapeHTML(k)}</button>`).join("")}<button type="button" onclick="LughatiMufradat.backspace()">⌫</button><button type="button" onclick="LughatiMufradat.clearInput()">Clear</button></div><button type="submit" class="btn btn-primary mf-submit">Check answer</button></form>`;
 }else if(q.kind==="scramble"){
  s.letters=shuffle(q.letters);
  if(s.letters.join("")===normalized(q.a))s.letters.push(s.letters.shift());
  controls=`<div id="mfBuilt" lang="ar" dir="rtl" class="mf-built" aria-live="polite">—</div><div class="mf-letters">${s.letters.map((k,i)=>`<button id="mfLetter${i}" onclick="LughatiMufradat.letter(${i})">${escapeHTML(k)}</button>`).join("")}</div><div class="mf-inline"><button class="btn btn-light" onclick="LughatiMufradat.resetLetters()">Reset</button><button class="btn btn-light" onclick="LughatiMufradat.undoLetter()">⌫</button><button class="btn btn-primary" onclick="LughatiMufradat.submit()">Check word</button></div>`;
 }else{
  s.display=shuffle(q.opts);
  controls=`<div class="mf-answers">${s.display.map((o,i)=>`<button class="mf-option" id="mfOpt${i}" onclick="LughatiMufradat.answer(${i})"><span>${String.fromCharCode(65+i)}</span><b dir="auto">${escapeHTML(o)}</b></button>`).join("")}</div>`;
 }
 const el=area();if(!el){leave(false);return;}
 el.innerHTML=`<div class="mf-shell">
  <div class="mf-head"><div><div class="mf-eyebrow">CHAPTER ${chapter} · ${escapeHTML(label[1])}</div><h2 lang="ar" dir="rtl">${label[2]}</h2></div><button class="btn btn-light btn-small" onclick="LughatiMufradat.quitRound()">Exit round ×</button></div>
  <div class="mf-progress"><span>Question ${s.index+1} / ${s.questions.length}</span><span>${s.score} Dirham</span><strong id="mfTime">${s.duration}s</strong></div>
  <div class="mf-timebar"><div id="mfTimeBar" style="width:100%"></div></div>
  <div class="mf-question"><div class="mf-prompt" dir="auto">${escapeHTML(q.q)}</div>${q.audio?`<button class="btn btn-primary" onclick="LughatiMufradat.playListening()">🔊 Listen again</button>`:""}${(q.image!=null||q.crop)?picture(q):""}${q.ar?`<div class="mf-ar" dir="auto">${heading(q)}</div>`:""}${q.statement?`<div class="mf-statement">${escapeHTML(q.statement)}</div>`:""}${q.hint?`<div class="mf-hint">Hint: ${escapeHTML(q.hint)}</div>`:""}</div>
  <div id="mfControls">${controls}</div>
  <div id="mfFeedback" role="status"></div>
  <div class="mf-audio"><small id="mfAudioHint"></small><button class="btn btn-light btn-small" onclick="LughatiMufradat.resumeMusic()">♪ Resume music</button></div>
 </div>`;
 lastTick=performance.now();timer=setInterval(tick,150);playMusic();if(q.audio)playListening();
}
function tick(){
 const s=state;if(!s||s.locked||s.finished||breakActive||document.hidden||activeView!=="games"){lastTick=performance.now();return;}
 const now=performance.now();const dt=Math.max(0,Math.min(now-lastTick,1000));lastTick=now;
 const consumed=Math.min(dt,s.leftMs);
 s.leftMs-=consumed;activeMs+=consumed;
 updateTimer();
 if(s.leftMs<=0){grade(false,true);return;}
 if(activeMs>=300000){activeMs-=300000;showBreak();}
}
function updateTimer(){
 if(!state)return;
 const t=$("mfTime"),b=$("mfTimeBar"),sec=Math.ceil(state.leftMs/1000);
 if(t)t.textContent=sec+"s";
 if(b){b.style.width=Math.max(0,state.leftMs/(state.duration*1000)*100)+"%";b.classList.toggle("warning",sec<=10);}
}
function showBreak(){
 if(!state||breakActive||state.locked)return;
 breakActive=true;stopTimer();pauseMusic();
 const dlg=document.createElement("dialog");dlg.id="mfMotivation";dlg.className="mf-motivation";
 dlg.innerHTML=`<div class="mf-break-head"><div><b lang="ar">رِسَالَةٌ إِلَى الْمُتَعَلِّمِ</b><small>Take a short break · Your quiz timer is paused</small></div><button class="btn btn-light btn-small" id="mfSkip">Skip ↗</button></div><video playsinline controls preload="none" src="lughatix-motivation.mp4"></video><div class="mf-break-foot"><span>Continue when you are ready</span><button class="btn btn-primary" id="mfContinue">Continue quiz →</button></div>`;
 document.body.appendChild(dlg);
 const v=dlg.querySelector("video");v.muted=!musicEnabled;
 const finish=()=>resumeBreak();
 dlg.querySelector("#mfSkip").addEventListener("click",finish);
 dlg.querySelector("#mfContinue").addEventListener("click",finish);
 dlg.addEventListener("cancel",e=>{e.preventDefault();finish();});
 dlg.addEventListener("close",()=>{if(breakActive&&state)resumeBreak();});
 v.addEventListener("ended",finish,{once:true});
 v.addEventListener("error",()=>{const note=dlg.querySelector(".mf-break-foot span");if(note)note.textContent="Video is unavailable. Continue the quiz.";},{once:true});
 try{dlg.showModal();}catch(e){dlg.setAttribute("open","");}
 v.play().catch(()=>{const note=dlg.querySelector(".mf-break-foot span");if(note)note.textContent="Tap Play to hear the message, or continue.";});
}
function resumeBreak(){
 if(!breakActive)return;
 // Clear flag before closing so close event doesn't re-enter.
 breakActive=false;closeBreak();
 if(state&&!state.locked&&!state.finished&&activeView==="games"){
  lastTick=performance.now();timer=setInterval(tick,150);playMusic();if(q.audio)playListening();
 }
}
function answer(i){const s=state;if(!s||s.locked||breakActive)return;grade(s.display[i]===s.questions[s.index].a,false,i);}
function keyboardKey(i){
 if(!state||state.locked||breakActive)return;
 const el=$("mfTyping");if(!el)return;
 const a=el.selectionStart??el.value.length,b=el.selectionEnd??a;
 el.setRangeText(keys[i],a,b,"end");el.focus();
}
function backspace(){const el=$("mfTyping");if(!el||state?.locked)return;const a=el.selectionStart??el.value.length,b=el.selectionEnd??a;el.setRangeText("",a===b?Math.max(0,a-1):a,b,"end");el.focus();}
function clearInput(){const el=$("mfTyping");if(el&&!state?.locked){el.value="";el.focus();}}
function updateLetters(){if(!state)return;const el=$("mfBuilt");if(el)el.textContent=state.selected.map(i=>state.letters[i]).join("")||"—";state.letters.forEach((k,i)=>{const b=$("mfLetter"+i);if(b)b.disabled=state.selected.includes(i);});}
function letter(i){if(!state||state.locked||breakActive||state.selected.includes(i))return;state.selected.push(i);updateLetters();}
function resetLetters(){if(state&&!state.locked){state.selected=[];updateLetters();}}
function undoLetter(){if(state&&!state.locked){state.selected.pop();updateLetters();}}
function submit(){
 const s=state;if(!s||s.locked||breakActive)return;
 const q=s.questions[s.index];
 if(q.kind==="match"){
  const vals=q.pairs.map((_,i)=>$("mfMatch"+i)?.value??"");
  if(vals.some(x=>x==="")||new Set(vals).size!==vals.length){toast("Choose a different meaning for each word.");return;}
  grade(vals.every((x,i)=>s.matchOptions[Number(x)]===q.pairs[i][1]));
 }else if(q.kind==="type"){
  const val=$("mfTyping")?.value??"";if(!val.trim()){toast("Type your answer first.");return;}
  grade(normalized(val)===normalized(q.a));
 }else if(q.kind==="scramble"){
  if(s.selected.length!==s.letters.length){toast("Use all the letters.");return;}
  grade(normalized(s.selected.map(i=>s.letters[i]).join(""))===normalized(q.a));
 }
}
function grade(correct,timeout=false,choice=-1){
 const s=state;if(!s||s.locked||s.finished)return;
 s.locked=true;stopTimer();pauseMusic();if(s.cat==="listening")window.speechSynthesis?.cancel();if(!timeout)LXLegendary.attempt(s.roundId,s.index,["listening","writing"].includes(s.cat)?s.cat:"vocab",correct);const q=s.questions[s.index];
 if(correct)s.score+=10;
 const controls=$("mfControls");if(controls)controls.querySelectorAll("button,input,select").forEach(el=>el.disabled=true);
 if(q.opts&&s.display)s.display.forEach((x,i)=>{const b=$("mfOpt"+i);if(b)b.classList.toggle(x===q.a?"correct":(i===choice?"wrong":"not-selected"),true);});
 let solution=q.kind==="match"?q.pairs.map(p=>escapeHTML(p[0])+" — "+escapeHTML(p[1])).join("<br>"):escapeHTML(q.a);
 if(state.cat==="true-false")solution=escapeHTML(q.a)+" · "+escapeHTML(q.explanation);
 const fb=$("mfFeedback");
 if(fb)fb.innerHTML=`<div class="mf-result ${correct?'good':'bad'}"><strong>${correct?"أَحْسَنْتَ! · Correct +10":timeout?"Time is up":"Not quite · حَاوِلْ مَرَّةً أُخْرَى"}</strong>${!correct?`<div class="mf-solution">Correct answer: <span dir="auto">${solution}</span></div>`:""}<button class="btn btn-primary" onclick="LughatiMufradat.next()">${s.index+1===s.questions.length?"Finish round":"Next question →"}</button></div>`;
 try{playEffect(correct?"correct":"wrong");}catch(_){}
}
function next(){
 const s=state;if(!s||!s.locked||s.finished)return;
 if(s.index+1>=s.questions.length){finish();return;}
 s.index++;showQuestion();
 // A boundary hit exactly on timeout is carried into the next question.
 if(activeMs>=300000){activeMs-=300000;showBreak();}
}
function quitRound(){leave(false);renderMenu();}
async function finish(){
 const s=state;if(!s||s.finished)return;
 s.finished=true;stopTimer();pauseMusic();
 const uid=studentId,points=s.score,el=area();
 if(!el)return;
 el.innerHTML=`<div class="mf-shell mf-complete"><h2>🏆 Challenge completed!</h2><div class="mf-big">${points} / ${s.questions.length*10}</div><p>${points/10} of ${s.questions.length} correct</p><p id="mfSaveStatus">${current?.role==="student"?"Saving your score…":"Teacher preview · No score saved"}</p><div id="mfEndActions"><button class="btn btn-primary" onclick="LughatiMufradat.open()">Choose another challenge</button><button class="btn btn-light" onclick="go('dashboard')">Dashboard</button></div></div>`;
 if(current?.role!=="student")return;
 const stillHere=()=>state===s&&current?.id===uid&&activeView==="games";
 try{
  await LXLegendary.flush();
  const {error}=await LXProfile.exercise(s.roundId,'vocab',points,s.questions.length);
  if(error)throw error;
  const {data:updated,error:profileError}=await supabaseClient.from('profiles').select('id,total_points,games_played').eq('id',uid).single();
  if(current?.id===uid&&updated&&!profileError){current.score=Number(updated.total_points)||0;current.games=Number(updated.games_played)||0;}
  if(current?.id===uid){await loadLeaderboard();LXLegendary.refresh();}
  if(stillHere()&&$("mfSaveStatus"))$("mfSaveStatus").textContent=profileError?"Score saved. Refresh dashboard to update total.":"Score saved to your global leaderboard.";
 }catch(e){if(stillHere()&&$("mfSaveStatus"))$("mfSaveStatus").textContent="Score could not be confirmed. Check your dashboard before playing again.";console.error("Mufradat score",e);}
}
document.addEventListener("visibilitychange",()=>{
 lastTick=performance.now();
 if(document.hidden){pauseMusic();if(breakActive)$("mfMotivation")?.querySelector("video")?.pause();}
 else if(!breakActive)playMusic();
});
window.LughatiMufradat={openSkill,playListening,activityActive:()=>Boolean(state&&!state.locked&&!state.finished&&!breakActive&&state.leftMs>0),open,chooseChapter,chooseLevel,start,close,quitRound,leave,musicChanged,resumeMusic:()=>{if(musicEnabled)playMusic();else toast("Turn Music ON in Audio Settings.");},answer,submit,key:keyboardKey,backspace,clearInput,letter,resetLetters,undoLetter,next};
})();
