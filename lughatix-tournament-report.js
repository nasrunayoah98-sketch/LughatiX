/* LughatiX tournament XLSX export. Runs locally in the teacher's browser, no external spreadsheet service. */
(function(global){
"use strict";
const enc=new TextEncoder();
const mime="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const yieldUI=()=>new Promise(r=>setTimeout(r,0));
const xml=s=>String(s??"").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g,"").slice(0,32767).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
const date=v=>v?{date:v}:null;

const labels={"ar-en":"Arabic to English","en-ar":"English to Arabic",picture:"Picture vocabulary",match:"Match words","true-false":"True / False",relations:"Synonyms & antonyms",fill:"Fill in the blank",odd:"Odd one out",number:"Singular, dual & plural",definition:"Arabic definitions",context:"Meaning in context",scramble:"Arrange the letters",situation:"Phrases for situations",all:"All question types"};
const diff={easy:"Beginner",medium:"Intermediate",hard:"Advanced",all:"All levels"};
function dateSerial(v){const ms=Date.parse(v);return Number.isFinite(ms)?(ms+8*3600000)/86400000+25569:null;}
const column=n=>{let s="";for(++n;n>0;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s;};
function cell(v,r,c,header=false){
 const a=column(c)+r,style=header?' s="1"':"";
 if(v==null||v==="")return header?'<c r="'+a+'"'+style+' t="inlineStr"><is><t></t></is></c>':"";
 if(typeof v==="object"&&v.date){const n=dateSerial(v.date);return n==null?"":'<c r="'+a+'" s="2"><v>'+n+'</v></c>';}
 if(typeof v==="number"&&Number.isFinite(v))return '<c r="'+a+'"'+style+'><v>'+v+'</v></c>';
 return '<c r="'+a+'"'+style+' t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';
}
function responseText(q,r){
 if(r===null||r===undefined)return "";
 const kind=q?.kind||"mcq";
 if(kind==="mcq")return q?.options?.[Number(r)]??String(r);
 if(kind==="match"&&Array.isArray(r))return (q.left||[]).map((left,i)=>left+" → "+(q.right?.[r[i]]??"")).join("; ");
 return typeof r==="string"?r:JSON.stringify(r);
}
function correctText(q){
 if((q.kind||"mcq")==="mcq")return responseText(q,q.correct);
 if(q.kind==="match")return responseText(q,q.correct_match);
 return q.answer??"";
}
function prompt(q){
 return [q.prompt,q.ar,q.statement,q.hint?"Hint: "+q.hint:""].filter(Boolean).join(" | ");
}
function isoPlus(value,seconds){const epoch=Date.parse(value);return Number.isFinite(epoch)?new Date(epoch+seconds*1000).toISOString():null;}
function sheets(report,answers){
 const {meta:m,players,questions}=report;
 const speed=m.scoring_rule==="speed";
 const byPlayer=new Map();
 for(const a of answers){
  if(!byPlayer.has(a.player_id))byPlayer.set(a.player_id,new Map());
  byPlayer.get(a.player_id).set(Number(a.question_no),a);
 }
 const information=[
  ["Tournament ID",m.id],["Tournament",m.title],["Chapter",m.chapter===0?"All chapters":m.chapter],["Difficulty",diff[m.difficulty]||m.difficulty],["Question type",labels[m.question_type]||m.question_type],
  ["Created at (MYT)",date(m.created_at)],["Shared scheduled start (MYT)",date(m.starts_at)],["Effective end of questions (MYT)",date(m.ended_at)],["Admin closed at (MYT)",date(m.closed_at)],["Question window (seconds)",Number(m.seconds)],
  ["Planned questions",Number(m.total)],["Opened questions",Number(m.opened)],["Actual participants",Number(m.participants)],["Submitted answers",Number(m.answer_count)],["Competition duration (seconds)",Number(m.answer_window_seconds)],
  ["Maximum Dinar per player",Number(m.total)*(10+(speed?Number(m.participants):0))],["Scoring",speed?"+10 correct; speed bonus = participant count − correct-answer arrival rank + 1. Wrong or skipped = 0.":"+10 per correct answer (classic scoring)"],["Response time definition","Server acceptance time − scheduled question opening. Includes connection and server queue delay. Blank when no answer."],["Total response time","Sum of response times of submitted answers only; does not include skipped questions or lobby waiting."],["Accuracy","Correct ÷ answered; blank when no answers."],["Records","Historical tournament points; ordinary LughatiX points are not included or changed."],["Timezone","Malaysia (UTC+08:00)"],["Wallet","Tournament scores shown as Dinar. Lifetime wallet credits only tournaments closed after the migration."]
 ];
 const rankingHeaders=["Rank","Student name","Student code","Joined (MYT)","First answer (MYT)","Last answer (MYT)","Opened questions","Answered","Correct","Incorrect","Not answered","Not opened","Base Dinar","Speed bonus (Dinar)","Total Dinar","Accuracy (%)","Total response seconds","Avg response seconds"];
 const detailsHeaders=["Rank","Student name","Student code","Question #","Category","Student answer","Correct answer","Status","Base Dinar","Speed rank (correct)","Speed bonus (Dinar)","Total Dinar","Question opened (MYT)","Answer received (MYT)","Response seconds"];
 const questionHeaders=["Question #","Category","Prompt / Arabic / context","Choices / matching pairs / letters","Correct answer"];
 return [
  {name:"Tournament Info",headers:["Field","Value"],widths:[34,90],count:information.length,rows:function*(){yield*information;}},
  {name:"Tournament Ranking",headers:rankingHeaders,widths:[10,30,18,25,25,25,19,13,12,13,16,16,15,15,15,16,22,21],count:players.length,rows:function*(){
   for(const p of players)yield [Number(p.rank),p.student_name,p.student_code,date(p.joined_at),date(p.first_answer_at),date(p.last_answer_at),Number(m.opened),Number(p.answered),Number(p.correct_count),Number(p.wrong_count),Number(p.unanswered),Number(p.not_opened),Number(p.base_points??(Number(p.correct_count)*10)),Number(p.speed_bonus||0),Number(p.points),p.accuracy==null?null:Number(p.accuracy),Number(p.total_response_seconds),p.avg_response_seconds==null?null:Number(p.avg_response_seconds)];
  }},
  {name:"Individual Answers",headers:detailsHeaders,widths:[10,30,18,13,23,48,48,18,13,22,14,14,25,25,19],count:players.length*questions.length,rows:function*(){
   for(const p of players){
    const map=byPlayer.get(p.player_id);
    for(let i=0;i<questions.length;i++){
     const q=questions[i],a=map?.get(i),opened=i<Number(m.opened);
     yield [Number(p.rank),p.student_name,p.student_code,i+1,labels[q.category]||q.category||q.kind||"Multiple choice",
      a?responseText(q,a.response):"",correctText(q),a?(a.correct?"Correct":"Incorrect"):(opened?"Not answered":"Not opened"),a?.correct?10:0,a?.speed_rank==null?null:Number(a.speed_rank),Number(a?.speed_bonus||0),a?.correct?10+Number(a?.speed_bonus||0):0,
      opened?date(isoPlus(m.starts_at,i*Number(m.seconds))):null,a?date(a.answered_at):null,a?.response_seconds==null?null:Number(a.response_seconds)];
    }
   }
  }},
  {name:"Question Bank",headers:questionHeaders,widths:[13,25,85,65,55],count:questions.length,rows:function*(){
    for(let i=0;i<questions.length;i++){
     const q=questions[i],choices=q.kind==="match"?(q.left||[]).join(" | ")+" ↔ "+(q.right||[]).join(" | "):q.kind==="scramble"?(q.letters||[]).join(" "):(q.options||[]).join(" | ");
     yield [i+1,labels[q.category]||q.category||q.kind||"Multiple choice",prompt(q),choices,correctText(q)];
    }
   }}
 ];
}
const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const prefix='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
async function sheetXml(sheet,progress){
 const last=column(sheet.headers.length-1),parts=[prefix+'<worksheet xmlns="'+NS+'"><dimension ref="A1:'+last+(sheet.count+1)+'"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+sheet.widths.map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join("")+'</cols><sheetData><row r="1">'+sheet.headers.map((v,i)=>cell(v,1,i,true)).join("")+'</row>'];
 let r=1,chunk=[];
 for(const row of sheet.rows()){
  r++;chunk.push('<row r="'+r+'">'+row.map((v,i)=>cell(v,r,i)).join("")+'</row>');
  if(chunk.length>=1200){parts.push(chunk.join(""));chunk=[];if(progress)progress("Preparing "+sheet.name+" · "+(r-1).toLocaleString()+" / "+sheet.count.toLocaleString());await yieldUI();}
 }
 parts.push(chunk.join(""),'</sheetData><autoFilter ref="A1:'+last+r+'"/></worksheet>');
 return parts;
}
const styles=prefix+'<styleSheet xmlns="'+NS+'"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd hh:mm:ss.000"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF153E57"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1" applyFont="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
const crcTable=new Uint32Array(256);
for(let i=0;i<256;i++){let c=i;for(let j=0;j<8;j++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;crcTable[i]=c>>>0;}
function crc32(bytes){let crc=0xffffffff;for(let i=0;i<bytes.length;i++)crc=crcTable[(crc^bytes[i])&255]^(crc>>>8);return (crc^0xffffffff)>>>0;}
function newHeader(size){const bytes=new Uint8Array(size),d=new DataView(bytes.buffer);return {bytes,u16:(p,v)=>d.setUint16(p,v,true),u32:(p,v)=>d.setUint32(p,v,true)};}
async function zip(files,progress){
 const parts=[],central=[];let offset=0,centralSize=0;
 for(let i=0;i<files.length;i++){
  const {name,content}=files[i];if(progress)progress("Packing "+name+" ("+(i+1)+"/"+files.length+")");await yieldUI();
  const data=new Uint8Array(await new Blob(Array.isArray(content)?content:[content]).arrayBuffer());
  const filename=enc.encode(name);let compressed=data,method=0;
  try{
   if(typeof CompressionStream==="function"){
    const out=new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
    if(out.length<data.length){compressed=out;method=8;}
   }
  }catch(_){/* Older browsers can use stored ZIP entries. */}
  const crc=crc32(data),local=newHeader(30);
  local.u32(0,0x04034b50);local.u16(4,20);local.u16(6,0x0800);local.u16(8,method);local.u16(12,33);local.u32(14,crc);local.u32(18,compressed.length);local.u32(22,data.length);local.u16(26,filename.length);
  parts.push(local.bytes,filename,compressed);
  const c=newHeader(46);
  c.u32(0,0x02014b50);c.u16(4,20);c.u16(6,20);c.u16(8,0x0800);c.u16(10,method);c.u16(14,33);c.u32(16,crc);c.u32(20,compressed.length);c.u32(24,data.length);c.u16(28,filename.length);c.u32(42,offset);
  central.push(c.bytes,filename);centralSize+=46+filename.length;offset+=30+filename.length+compressed.length;
 }
 const end=newHeader(22);end.u32(0,0x06054b50);end.u16(8,files.length);end.u16(10,files.length);end.u32(12,centralSize);end.u32(16,offset);
 return new Blob([...parts,...central,end.bytes],{type:mime});
}
async function build(report,answers,progress){
 const list=sheets(report,answers),files=[];
 const relNS="http://schemas.openxmlformats.org/package/2006/relationships",officeRel="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
 files.push({name:"[Content_Types].xml",content:prefix+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+list.map((s,i)=>'<Override PartName="/xl/worksheets/sheet'+(i+1)+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>').join("")+'</Types>'});
 files.push({name:"_rels/.rels",content:prefix+'<Relationships xmlns="'+relNS+'"><Relationship Id="rId1" Type="'+officeRel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'});
 files.push({name:"xl/workbook.xml",content:prefix+'<workbook xmlns="'+NS+'" xmlns:r="'+officeRel+'"><sheets>'+list.map((s,i)=>'<sheet name="'+xml(s.name)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join("")+'</sheets></workbook>'});
 files.push({name:"xl/_rels/workbook.xml.rels",content:prefix+'<Relationships xmlns="'+relNS+'">'+list.map((s,i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+officeRel+'/worksheet" Target="worksheets/sheet'+(i+1)+'.xml"/>').join("")+'<Relationship Id="rId'+(list.length+1)+'" Type="'+officeRel+'/styles" Target="styles.xml"/></Relationships>'});
 files.push({name:"xl/styles.xml",content:styles});
 for(let i=0;i<list.length;i++)files.push({name:"xl/worksheets/sheet"+(i+1)+".xml",content:await sheetXml(list[i],progress)});
 return zip(files,progress);
}
async function download(report,answers,progress){
 const blob=await build(report,answers,progress),m=report.meta;
 const name=String(m.title||"Tournament").replace(/[^\p{L}\p{N} _-]/gu,"_").trim().slice(0,70)||"Tournament";
 if(progress)progress("Saving Excel workbook…");
 const url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download="LughatiX_"+m.id+"_"+name+".xlsx";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
 return a.download;
}
global.LughatiTournamentXLSX={build,download};
})(typeof window!=="undefined"?window:globalThis);
