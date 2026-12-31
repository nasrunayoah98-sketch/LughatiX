(function(){
"use strict";
const $=id=>document.getElementById(id);
const E=x=>String(x??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const faces=["Cheeky smile","Wide laugh","Wink","Surprised","Sleepy","Silly tongue","Cool grin","Curious","Big giggle","Puffy cheeks"];
const skinNames=["Putih","Hitam","Putih kekuningan","Putih kemerahan","Coklat"];
const skinColors=["#f4ded0","#5b382a","#f6d4a3","#efb9b0","#bd855c"];
const skinFilters=["brightness(1.16) saturate(.62)","brightness(.58) saturate(.88)","brightness(1.10) saturate(1.12) hue-rotate(-13deg)","brightness(1.13) saturate(.8) hue-rotate(-20deg)","brightness(.87) saturate(.92)"];
const robes=["Thawb (Thobe) Saudi","Kandura Emirati","Dishdasha (Teluk / Oman)","Bisht","Farwa","Jalabiya (Galabiya)","Djellaba (Jellaba) Maghribi","Kaftan","Abaya","Jilbab"];
const robeNames=["Putih","Hitam","Kuning","Merah","Hijau","Coklat"];
const robeColors=["#f6f3eb","#25272e","#e1b841","#ba3e38","#397e54","#795039"];
const robeFilters=["none","brightness(.35) saturate(.45)","sepia(.95) saturate(2.8) brightness(.95)","sepia(1) saturate(3) hue-rotate(310deg) brightness(.8)","sepia(1) saturate(2.1) hue-rotate(76deg) brightness(.68)","sepia(1) saturate(1.4) brightness(.54)"];
const turbans=["Gaya Klasik Teluk (Agal — Saudi & Qatar)","Hamdaniyah (tanpa Agal — UAE & Oman)","Litham (Penutup Muka & Gurun)","Al-Malakiya (Diraja / Rasmi)","Al-Cobra (Qatar)","Bint Al-Bakr (Saudi)","Hamdaniyah (Emirati / UAE)","Mussar (Oman)","Shababiya / Kasual Bahu (Levant)"];
const hijabs=["Classic Hijab","Shayla","Khimar","Turban Hijab","Niqab"];
const hairNames=["Hitam","Coklat gelap","Coklat muda","Kelabu","Putih"];
const hairColors=["#271f21","#4b2d21","#9b6c40","#777b82","#eeeef4"];
const hairFilters=["brightness(.65) saturate(.5)","sepia(.6) saturate(1.5)","sepia(1) saturate(1.7) brightness(1.7)","grayscale(1) brightness(2)","grayscale(1) brightness(3.8)"];
const hijabColorNames=["Putih","Hitam","Kuning","Merah","Hijau","Coklat","Mauve"];
const hijabColors=[...robeColors,"#ab829f"];
const hijabFilters=["grayscale(1) brightness(1.65)","grayscale(1) brightness(.45)",...robeFilters.slice(2),"none"];
const defaultLook=g=>({face:0,skin:4,robe:g==="female"?8:0,robeColor:g==="female"?1:0,headwear:0,hijabColor:6,moustache:g==="male",beard:g==="male",sideburns:false,moustacheColor:0,beardColor:0,sideburnsColor:0});
const defaultCharacter=()=>({gender:"male",male:defaultLook("male"),female:defaultLook("female")});
const defaultProfile=()=>({nickname:"",face:0,palette:0,shirt:1,trousers:9,accessories:[3,4],character:null,exercise_streak:0,best_exercise_streak:0,tournament_streak:0,best_tournament_streak:0,tournament_wins:0,online:false});
const int=(v,m,d=0)=>Number.isInteger(v)&&v>=0&&v<=m?v:d;
const limits={face:9,skin:4,robe:9,robeColor:5,headwear:8,hijabColor:6,moustacheColor:4,beardColor:4,sideburnsColor:4};
const hairs=["moustache","beard","sideburns"];
let data=null,draft=null,profileUser=null,busy=false,presenceSid=null,heartbeatTimer=null,heartbeatPending=null,presenceStatus=null,roster=new Map(),generation=0,profileLoadId=0;
function uuid(){return crypto.randomUUID();}
function normalizeLook(x,g){
 const d=defaultLook(g),v=x&&typeof x==="object"?x:{};
 for(const k of Object.keys(limits))d[k]=int(v[k],k==="headwear"&&g==="female"?4:limits[k],d[k]);
 for(const k of hairs)d[k]=typeof v[k]==="boolean"?v[k]:d[k];
 return d;
}
function normalize(p){p={...defaultProfile(),...(p||{})};const c=p.character&&typeof p.character==="object"?p.character:null;const ch=defaultCharacter();ch.gender=c?.gender==="female"?"female":"male";ch.male=normalizeLook(c?.male,"male");ch.female=normalizeLook(c?.female,"female");if(!c){ch.male.face=int(p.face,9);ch.female.face=int(p.face,9);}p.character=ch;return p;}
function denominations(value){const n=Math.max(0,Math.floor(Number(value)||0));return [Math.floor(n/1000),Math.floor(n%1000/100),n%100];}
function coins(value,compact=false){const a=denominations(value);return '<span class="lx-wallet '+(compact?'lx-wallet-compact':'')+'" aria-label="'+a[0]+' Dinar, '+a[1]+' Dirham, '+a[2]+' Fulus"><span class="lx-denom"><i class="lx-coin lx-dinar" aria-hidden="true">د</i><b>'+a[0].toLocaleString()+'</b><small>Dinar</small></span><span class="lx-denom"><i class="lx-coin lx-dirham" aria-hidden="true">د</i><b>'+a[1].toLocaleString()+'</b><small>Dirham</small></span><span class="lx-denom"><i class="lx-coin lx-fulus" aria-hidden="true">ف</i><b>'+a[2].toLocaleString()+'</b><small>Fulus</small></span></span>';}
function sprite(kind,n,cls="",filter="none"){
 const spec={male:[5,2],female:[5,2],clothes:[5,2],headwear:[5,3],hair:[3,1]}[kind];
 const [cols,rows]=spec;
 return '<i class="lx-studio-sprite lx-sprite-'+kind+' '+cls+'" style="--sx:'+(cols===1?0:n%cols*100/(cols-1))+'%;--sy:'+(rows===1?0:Math.floor(n/cols)*100/(rows-1))+'%;--sprite-filter:'+filter+'" aria-hidden="true"></i>';
}
// Alignment tuned for the 14 independent headwear cutouts; percentages relative to the headwear cell.
const headFits=[[12,3,84],[14,4,81],[15,8,70],[9,3,84],[8,4,84],[20,7,70],[15,5,80],[5,10,91],[14,7,66],[18,13,63],[22,12,63],[23,7,60],[16,13,64],[17,1,66]];
function headStack(g,v,headwear,withHair=true){
 const isMale=g==="male",i=isMale?headwear:9+headwear,[x,y,size]=headFits[i];
 const trim=isMale&&withHair?hairs.map((key,n)=>v[key]?sprite("hair",n,"lx-studio-hair lx-hair-"+key,hairFilters[v[key+"Color"]]):"").join(""):"";
 return '<span class="lx-studio-head-stack" style="--fit-x:'+x+'%;--fit-y:'+y+'%;--fit-size:'+size+'%"><span class="lx-studio-face-fit">'+sprite(g,v.face,"lx-studio-head",skinFilters[v.skin])+trim+'</span>'+sprite("headwear",i,"lx-studio-hood",isMale?"none":hijabFilters[v.hijabColor])+'</span>';
}
function lookAvatar(c,mini=false){
 const gender=c.gender==="female"?"female":"male",v=c[gender];
 const garment=sprite("clothes",v.robe,"lx-studio-garment",robeFilters[v.robeColor]);
 return '<span class="lx-studio-avatar '+(mini?"mini ":"")+gender+'" style="--skin-tone:'+skinColors[v.skin]+'" role="img" aria-label="'+E((gender==="male"?"Male":"Female")+" 3D avatar: "+faces[v.face]+", "+robes[v.robe])+'">'+(gender==="male"?'<i class="lx-studio-neck" aria-hidden="true"></i>':"")+garment+headStack(gender,v,v.headwear)+'</span>';
}
function avatar(p,mini=false){return lookAvatar(normalize(p).character,mini);}
function side(){if(!current||!data)return;const el=$("avatar"),name=$("sideName");if(el){el.classList.add("lx-side-avatar");el.innerHTML=avatar(data,true);}if(name)name.textContent=data.nickname||current.name;}
function roundId(){return uuid();}
async function loadProfile(show=true){const uid=current?.id,token=generation,request=++profileLoadId;if(!uid)return;try{const {data:p,error}=await supabaseClient.rpc("lx_profile_get_v3");if(error)throw error;if(current?.id!==uid||token!==generation||request!==profileLoadId)return;data=normalize(p);draft=normalize(p);side();if(show&&activeView==="profile")paint();}catch(e){if(current?.id===uid&&token===generation&&request===profileLoadId&&activeView==="profile"){const el=$("lxProfileNotice");if(el)el.textContent="Profile could not load. Run LughatiX_Custom_Character_Setup.sql and refresh.";}}}
async function pulse(){if(!current||!presenceSid||heartbeatPending)return;const sid=presenceSid,uid=current.id,token=generation;
 heartbeatPending=(async()=>{try{const {error}=await supabaseClient.rpc("lx_profile_heartbeat",{p_session:sid,p_online:true});if(token===generation&&current?.id===uid){presenceStatus=!error;paintOnline();}}catch(_){if(token===generation){presenceStatus=null;paintOnline();}}})();
 await heartbeatPending;heartbeatPending=null;
}
function paintOnline(){const el=$("lxProfileOnline");if(el){const ok=presenceStatus===true;el.className="lx-presence "+(ok?"online":"offline");el.textContent=ok?"● Active · Online":presenceStatus===false?"● Connection not confirmed":"● Checking online status";}}
function start(){generation++;clearInterval(heartbeatTimer);data=null;draft=null;profileUser=current?.id;presenceSid=uuid();presenceStatus=null;roster.clear();busy=false;pulse();heartbeatTimer=setInterval(()=>{pulse();if(current?.role==="teacher"&&activeView==="students")refreshRoster();},30000);loadProfile(false);window.LXLegendary.start(presenceSid);}
async function stop(){await Promise.race([window.LXLegendary.flush(),new Promise(r=>setTimeout(r,2000))]);window.LXLegendary.stop();const sid=presenceSid;generation++;clearInterval(heartbeatTimer);heartbeatTimer=null;presenceSid=null;try{if(heartbeatPending)await Promise.race([heartbeatPending,new Promise(r=>setTimeout(r,1500))]);if(sid)await Promise.race([supabaseClient.rpc("lx_profile_heartbeat",{p_session:sid,p_online:false}),new Promise(r=>setTimeout(r,2000))]);}catch(_){}data=null;draft=null;roster.clear();presenceStatus=null;}
async function refreshRoster(){if(current?.role!=="teacher")return;window.LXLegendary.roster();const token=generation;try{const {data:rows,error}=await supabaseClient.rpc("lx_profile_roster");if(error||token!==generation||current?.role!=="teacher")return;roster=new Map((Array.isArray(rows)?rows:[]).map(r=>[r.id,r]));if(activeView==="students"){const el=$("studentDirectoryTable");if(el)filterStudentDirectory();}}catch(_){}}
function onlineCell(id){const x=roster.get(id);return '<span class="lx-presence '+(x?.online?"online":x?"offline":"unknown")+'">'+(x?.online?"● Active":x?"● Inactive":"● Checking")+'</span>';}
function nickname(id){return roster.get(id)?.nickname||"";}
function currentLook(){return draft?.character?.[draft.character.gender];}
function select(k,i){
 const v=currentLook();if(!v||!Object.hasOwn(limits,k)||!Number.isInteger(i)||i<0||i>(k==="headwear"&&draft.character.gender==="female"?4:limits[k]))return;
 v[k]=i;paintEditor();
}
function setGender(g){if(!draft||!["male","female"].includes(g))return;draft.character.gender=g;paintEditor();}
function toggleHair(k){const v=currentLook();if(!v||draft.character.gender!=="male"||!hairs.includes(k))return;v[k]=!v[k];paintEditor();}
function setNickname(v){if(draft)draft.nickname=String(v).slice(0,30);}
function randomize(){if(!draft)return;const g=draft.character.gender,v=currentLook();for(const k of Object.keys(limits)){const max=k==="headwear"&&g==="female"?4:limits[k];v[k]=Math.floor(Math.random()*(max+1));}if(g==="male")for(const k of hairs)v[k]=Math.random()>.5;paintEditor();}
function swatches(k,names,colors){const v=currentLook();return '<div class="lx-studio-swatches">'+names.map((name,i)=>'<button type="button" class="lx-studio-swatch '+(v[k]===i?"selected":"")+'" style="--swatch:'+colors[i]+'" title="'+E(name)+'" aria-label="'+E(name)+'" aria-pressed="'+(v[k]===i)+'" onclick="LXProfile.select(\''+k+'\','+i+')"><i></i><small>'+E(name)+'</small></button>').join("")+'</div>';}
function choiceGrid(k,names,render,cls=""){const v=currentLook();return '<div class="lx-studio-choices '+cls+'">'+names.map((name,i)=>'<button type="button" class="lx-studio-choice '+(v[k]===i?"selected":"")+'" aria-label="'+E(name)+'" title="'+E(name)+'" aria-pressed="'+(v[k]===i)+'" onclick="LXProfile.select(\''+k+'\','+i+')">'+render(i)+'<small>'+E(name)+'</small></button>').join("")+'</div>';}
function section(title,body){return '<section class="lx-studio-section"><h4>'+E(title)+'</h4>'+body+'</section>';}
function paintEditor(){
 const el=$("lxAvatarEditor"),preview=$("lxAvatarPreview");if(!el||!draft)return;
 const g=draft.character.gender,v=currentLook();
 if(preview)preview.innerHTML=avatar(draft);
 const c=draft.character;
 const genderControls='<div class="lx-studio-gender"><button type="button" class="btn btn-light '+(g==="male"?"selected":"")+'" aria-pressed="'+(g==="male")+'" onclick="LXProfile.setGender(\'male\')">♂ Male · ذَكَرٌ</button><button type="button" class="btn btn-light '+(g==="female"?"selected":"")+'" aria-pressed="'+(g==="female")+'" onclick="LXProfile.setGender(\'female\')">♀ Female · أُنْثَى</button></div>';
 let html='<h3 class="lx-studio-title">Custom Character</h3>'+genderControls;
 html+=section("Face Expression",choiceGrid("face",faces,i=>'<span class="lx-studio-thumb">'+sprite(g,i,"",skinFilters[v.skin])+'</span>',"faces"));
 html+=section("Face Colour",swatches("skin",skinNames,skinColors));
 html+=section("Jubah Style",choiceGrid("robe",robes,i=>'<span class="lx-studio-thumb garment">'+sprite("clothes",i,"",robeFilters[v.robeColor])+'</span>',"garments"));
 html+=section("Jubah Colour",swatches("robeColor",robeNames,robeColors));
 html+=section(g==="male"?"Serban Style":"Hijab Style",choiceGrid("headwear",g==="male"?turbans:hijabs,i=>'<span class="lx-studio-thumb headwear">'+headStack(g,v,i,false)+'</span>',"headwears"));
 if(g==="female")html+=section("Hijab Colour",swatches("hijabColor",hijabColorNames,hijabColors));
 if(g==="male"){
  html+=section("Facial Hair",'<div class="lx-studio-facial">'+hairs.map((k,i)=>{const title=["Misai","Janggut","Jambang"][i];return '<div class="lx-studio-hair-item"><button type="button" class="btn btn-light '+(v[k]?"selected":"")+'" aria-pressed="'+v[k]+'" onclick="LXProfile.toggleHair(\''+k+'\')">'+(v[k]?"✓ ":"")+title+'</button><div class="lx-studio-hair-label">Warna '+title+'</div>'+swatches(k+"Color",hairNames,hairColors)+'</div>'}).join("")+'</div>');
 }
 el.innerHTML=html;
}
function badges(){const list=[["🎯","Perfect Ten","10 perfect exercise rounds in a row",data.best_exercise_streak,data.exercise_streak],["🏆","Tournament Champion","10 consecutive completed tournament wins",data.best_tournament_streak,data.tournament_streak]];return list.map(([icon,title,desc,best,streak])=>'<div class="lx-achievement '+(best>=10?"earned":"locked")+'"><span class="lx-badge-icon">'+icon+'</span><div><b>'+title+'</b><small>'+desc+'</small><div class="lx-badge-track"><i style="width:'+Math.min(100,Number(best||0)*10)+'%"></i></div><small>'+(best>=10?"UNLOCKED":"Best: "+(best||0)+"/10")+' · Current streak '+(streak||0)+'</small></div></div>').join("");}
function view(){return '<div class="welcome"><div><h1 lang="ar" dir="rtl">المَلْفُ التَّعْرِيفِي</h1><p>Profile</p></div><span id="lxProfileOnline" class="lx-presence unknown">● Checking online status</span></div><div id="lxProfileNotice" role="status" class="lx-profile-notice"></div><div id="lxProfileContent"><div class="panel">Loading profile…</div></div>';}
function paint(){const el=$("lxProfileContent");if(!el||!data||!draft||activeView!=="profile")return;el.innerHTML='<div class="lx-profile-grid"><section class="panel lx-avatar-panel"><div class="lx-avatar-preview" id="lxAvatarPreview">'+avatar(draft)+'</div><h2>'+E(current.name)+'</h2><span class="pill">'+(current.role==="teacher"?"ADMIN":"STUDENT")+'</span><label class="field lx-nickname"><span>Nickname</span><input maxlength="30" id="lxNickname" value="'+E(draft.nickname)+'" placeholder="Choose your nickname" oninput="LXProfile.setNickname(this.value)"></label><button class="btn btn-light" onclick="LXProfile.randomize()">🎲 Random look</button><button id="lxSaveProfile" class="btn btn-primary" onclick="LXProfile.save()">Save profile</button></section><section class="panel"><div class="panel-head"><h3>Profile Pictures</h3></div><div id="lxAvatarEditor"></div></section></div><section class="panel"><h3>Wallet · Learning balance</h3>'+(current.role==='student'?LXLegendary.walletPlaceholder():'<p class="sub">Admin preview · no learning balance</p>')+'<p class="sub">Dinar: Tournament · Dirham: Exercises · Fulus: Notes &amp; videos. Ranking weight 100:10:1 (virtual).</p></section><section class="panel"><h3>Achievements</h3>'+(current.role==="student"?'<div id="lxLegendaryProfileBadges">'+LXLegendary.cards()+'</div>':'<p class="sub">Student achievements are earned by completing exercises or tournaments.</p>')+'</section><section class="panel"><h3>Settings</h3><div class="lx-profile-settings"><button class="btn btn-light" id="musicToggle" onclick="toggleMusic()">'+(musicEnabled?"🎵 Music: ON":"🎵 Music: OFF")+'</button><button class="btn btn-light" id="soundToggle" onclick="toggleSound()">'+(soundEnabled?"🔊 Sound Effects: ON":"🔇 Sound Effects: OFF")+'</button></div></section>';paintEditor();paintOnline();}
function open(){loadProfile(true);}
async function save(){if(!draft||busy)return;const uid=current?.id,token=generation,copy=normalize(draft);busy=true;const b=$("lxSaveProfile");if(b)b.disabled=true;try{const {error}=await supabaseClient.rpc("lx_profile_save_v3",{p_nickname:copy.nickname.trim(),p_character:copy.character});if(error)throw error;if(current?.id===uid&&token===generation){data={...data,...copy};side();toast("Profile saved.");}}catch(e){if(current?.id===uid)toast("Profile could not be saved: "+(e.message||"connection error"));}finally{busy=false;if(b)b.disabled=false;}}
function exercise(round,type,points,total){return supabaseClient.rpc("lx_profile_submit_exercise",{p_game_type:type,p_points:points,p_total_questions:total,p_round_id:round});}
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&current){pulse();if(activeView==="students")refreshRoster();}});
window.LXProfile={start,stop,view,open,save,select,setGender,toggleHair,setNickname,randomize,coins,denominations,refreshRoster,onlineCell,nickname,roundId,exercise,avatar};
})();
