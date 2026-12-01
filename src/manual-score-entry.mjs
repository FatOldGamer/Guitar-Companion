import {parseSpelledPitch,parseHarmonyChord} from './harmony-theory.mjs';

const EPS=1e-7,clone=value=>structuredClone(value);
const end=n=>n.beat+n.duration,near=(a,b)=>Math.abs(a-b)<EPS;
const notesLimit=90000,chordsLimit=25000,measureLimit=1500;
const accidental=value=>value.replaceAll('♯','#').replaceAll('♭','b');
const MODES=new Set(['major','minor']);

/** Delimiters inside quoted text or a simultaneous-note bracket are literal.
 * This lexer never evaluates input or passes text to an import/OMR engine. */
function splitOutside(text,delimiter){
 const rows=[];let start=0,quote=null,escaped=false,brackets=0;
 for(let i=0;i<text.length;i++){
  const c=text[i];if(escaped){escaped=false;continue;}if(c==='\\'){escaped=true;continue;}
  if(quote){if(c===quote)quote=null;continue;}
  if(c==='"'||c==="'"){quote=c;continue;}
  if(c==='[')brackets++;if(c===']')brackets--;
  if(brackets<0)throw Error('Een sluitende ] heeft geen bijbehorende [.');
  if(c===delimiter&&brackets===0){rows.push(text.slice(start,i));start=i+1;}
 }
 if(quote)throw Error('Sluit de aangehaalde tekst met hetzelfde aanhalingsteken.');
 if(brackets)throw Error('Sluit gelijktijdige tonen met ].');
 rows.push(text.slice(start));return rows;
}
function textValue(value){
 let result=String(value).trim();
 if((result.startsWith('"')&&result.endsWith('"'))||(result.startsWith("'")&&result.endsWith("'")))result=result.slice(1,-1);
 return result.replace(/\\([\\;|'"=])/g,'$1');
}
function tokens(text){
 const result=[];let start=null,depth=0;
 for(let i=0;i<text.length;i++){
  const c=text[i];if(c==='[')depth++;if(c===']')depth--;
  if(/\s/.test(c)&&depth===0){if(start!==null){result.push(text.slice(start,i));start=null;}}
  else if(start===null)start=i;
 }
 if(start!==null)result.push(text.slice(start));return result;
}
function number(value,name,{zero=false,max=50000}={}){
 const input=String(value).trim(),match=/^(\d+(?:\.\d*)?|\.\d+)(?:\/(\d+(?:\.\d*)?|\.\d+))?$/.exec(input);
 if(!match)throw Error(`${name}: gebruik een positief getal of een breuk, bijvoorbeeld 0.5 of 1/3.`);
 const n=Number(match[1])/(match[2]===undefined?1:Number(match[2]));
 if(!Number.isFinite(n)||(zero?n<0:n<=0)||n>max)throw Error(`${name} ligt buiten het geldige bereik.`);
 return n;
}
function meter(value){
 const match=/^(\d+)\/(\d+)$/.exec(String(value).trim()),top=Number(match?.[1]),bottom=Number(match?.[2]);
 if(!match||top<1||top>32||![1,2,4,8,16,32,64].includes(bottom))throw Error('Maatsoort: gebruik bijvoorbeeld 4/4, 3/4 of 6/8.');
 return [top,bottom];
}
function key(value,mode='major'){
 const source=accidental(String(value).trim()),minor=source.endsWith('m'),name=minor?source.slice(0,-1):source;
 if(!/^[A-G](?:#{1,2}|b{1,2})?$/.test(name))throw Error('Toonsoort: gebruik een grondtoon zoals F, Bb of F#m.');
 const pitch=parseSpelledPitch(name);if(Math.abs(pitch.alter)>2)throw Error('De grondtoon ondersteunt maximaal twee voortekens.');
 return {key:pitch.name,mode:minor?'minor':mode};
}
function flag(value,name){
 if(value===true||/^(?:true|on|1|ja)$/i.test(String(value)))return true;
 if(/^(?:false|off|0|nee)$/i.test(String(value)))return false;
 throw Error(`${name}: gebruik true/false, of laat alleen de naam staan om het aan te zetten.`);
}

const boolNames=new Set(['repeatStart','finalBarline','doubleBarline','coda','toCoda','segno','fine','repeatAfterJump','breakMark']);
const textNames=new Map([['sectionLetter',12],['sectionName',70],['text',120],['endingText',120]]);
function attributes(text){
 const result={},seen=new Set();
 for(const token of splitOutside(text,';').map(s=>s.trim()).filter(Boolean)){
  const equal=token.indexOf('='),rawName=(equal<0?token:token.slice(0,equal)).trim(),name=({startBarline:'beginBarline',break:'breakMark',pickup:'length'})[rawName]??rawName,value=equal<0?true:textValue(token.slice(equal+1));
  if(seen.has(name))throw Error(`Kenmerk ${name} is tweemaal ingevuld.`);seen.add(name);
  if(boolNames.has(name)){result[name]=flag(value,name);continue;}
  if(textNames.has(name)){if(value===true||String(value).length>textNames.get(name))throw Error(`${name}: gebruik maximaal ${textNames.get(name)} tekens.`);result[name]=String(value);continue;}
  if(name==='meter'){result.meter=meter(value);continue;}
  if(name==='key'){result.keyText=String(value);continue;}
  if(name==='mode'){if(!MODES.has(value))throw Error('Toongeslacht is major of minor.');result.mode=value;continue;}
  if(name==='tempo'){const bpm=number(value,'Tempo',{max:1000});if(bpm<15)throw Error('Tempo ligt tussen 15 en 1000 BPM.');result.tempo=bpm;continue;}
  if(name==='length'){result.length=number(value,'Maatlengte',{max:128});continue;}
  if(name==='repeatEnd'){const count=value===true?2:Number(value);if(!Number.isInteger(count)||count<2||count>16)throw Error('repeatEnd vraagt een geheel aantal van 2 tot en met 16.');result.repeatEnd=count;continue;}
  if(name==='beginBarline'||name==='endBarline'){
   if(!['single','double','none',...(name==='endBarline'?['final']:[])].includes(value))throw Error(`${name}: kies single, double, none${name==='endBarline'?' of final':''}.`);
   if(value==='final')result.finalBarline=true;else result[name]=value;continue;
  }
  if(name==='volta'){
   if(value===true||!/^\d+(?:\s*,\s*\d+)*$/.test(value))throw Error('volta: gebruik bijvoorbeeld 1 of 1,2.');
   result.volta=[...new Set(value.split(',').map(Number))].sort((a,b)=>a-b);if(result.volta.some(n=>n<1||n>16))throw Error('Alternatieve eindes liggen tussen 1 en 16.');continue;
  }
  if(name==='daCapo'||name==='dalSegno'){if(!['end','fine','coda'].includes(value))throw Error(`${name}: kies end, fine of coda.`);result[name]=value;continue;}
  throw Error(`Onbekend kenmerk ${rawName}; controleer de spelling.`);
 }
 if(result.daCapo&&result.dalSegno)throw Error('Een maat kan niet tegelijk D.C. en D.S. zijn.');
 if(result.mode==='major'&&result.keyText?.endsWith('m'))throw Error('Een mineurgrondtoon met mode=major spreekt zichzelf tegen.');
 return result;
}

function eventHead(token){
 const colon=token.indexOf(':');if(colon<1)throw Error(`Onleesbare inzet ${token}. Gebruik bijvoorbeeld 0:F5/0.5.`);
 return {offset:number(token.slice(0,colon),'Inzet',{zero:true}),tail:token.slice(colon+1)};
}
function noteToken(token,{start,length,shift,line,label}){
 const {offset,tail:raw}=eventHead(token);let tail=raw,tie=false,tuplet=null,voice='1',staff=1;
 if(tail.includes('~')){if((tail.match(/~/g)||[]).length!==1)throw Error('Gebruik één ~ na de duur voor een overbinding.');tie=true;tail=tail.replace('~','');}
 const tuplets=[...tail.matchAll(/\{(\d+):(\d+)\}/g)];
 if(tuplets.length>1)throw Error('Gebruik één antimetrische verhouding per noot.');
 if(tuplets.length){const t=tuplets[0],actual=Number(t[1]),normal=Number(t[2]);if(actual<2||actual>32||normal<1||normal>32||actual===normal)throw Error('Antimetrische verhouding: gebruik bijvoorbeeld {3:2}.');tuplet={actual,normal};tail=tail.replace(t[0],'');}
 const lane=/@([1-4])(?:\.([1-4]))?$/.exec(tail);if(lane){voice=lane[1];staff=Number(lane[2]??1);tail=tail.slice(0,lane.index);}
 const slash=tail.indexOf('/');if(slash<=0)throw Error(`Noot ${token} mist een toon of duur. Gebruik bijvoorbeeld 0:F5/0.5.`);
 const pitchText=tail.slice(0,slash),duration=number(tail.slice(slash+1),'Nootduur',{max:256});
 if(offset>=length-EPS||offset+duration>length+EPS)throw Error(`De noot of rust op ${offset} past niet in ${length} kwarttellen. Splits een overbinding op de maatgrens met ~.`);
 const common={beat:start+offset,duration,voice,staff,...(tuplet?{tuplet,writtenDuration:duration*tuplet.actual/tuplet.normal}:{})};
 if(pitchText==='-'||pitchText==='r'){
  if(tie)throw Error('Een rust kan geen overbinding naar een volgende noot hebben.');
  return {notes:[],rests:[{...common}],pending:[]};
 }
 const tones=pitchText.startsWith('[')&&pitchText.endsWith(']')?pitchText.slice(1,-1).split(',').map(t=>t.trim()):[pitchText];
 if(!tones.length||tones.length>12||tones.some(t=>!t))throw Error('Gebruik één toon, of maximaal twaalf tonen tussen [ en ].');
 const notes=tones.map(text=>{
  const p=parseSpelledPitch(text),midi=p.midi-shift;
  if(!Number.isInteger(p.midi)||p.octave===undefined||!Number.isInteger(midi)||midi<0||midi>127)throw Error(`Toon ${text} vraagt een geldig octaaf en klinkt buiten het bereik, of mist dat octaaf.`);
  if(Math.abs(p.alter)>2)throw Error('Gebruik maximaal twee voortekens per toon.');
  return {...common,midi,spelling:{step:p.letter,alter:p.alter,octave:p.octave-shift/12}};
 });
 if(new Set(notes.map(n=>n.midi)).size!==notes.length)throw Error('Een gelijktijdige groep bevat dezelfde toon tweemaal. Gebruik voor zelfstandige unisono’s aparte stemmen.');
 return {notes,rests:[],pending:tie?notes.map(note=>({note,line,label})):[]};
}

function chordTokens(text,{start,length,line,label,allowUnknown,warnings}){
 const result=[];
 for(const token of tokens(text)){
  const {offset,tail:symbol}=eventHead(token);if(offset>=length-EPS)throw Error('Een akkoordinzet moet binnen de maat vallen.');
  if(!symbol||symbol.length>180)throw Error('Gebruik een akkoordnaam van maximaal 180 tekens.');
  const definition=parseHarmonyChord(symbol);
  if(definition.status==='unknown'&&!allowUnknown)throw Error(`Akkoord ${symbol} wordt niet herkend. Vul de naam correct in; er wordt geen majeurakkoord verondersteld.`);
  if(['ambiguous','unknown'].includes(definition.status))warnings.push({line,measure:label,message:`${symbol}: akkoordtekst blijft behouden; de concrete klank wordt niet aangevuld of geraden.`});
  result.push({beat:start+offset,symbol});
 }
 result.sort((a,b)=>a.beat-b.beat);if(result.some((c,i)=>i&&near(c.beat,result[i-1].beat)))throw Error('Gebruik één akkoordnaam per inzet; een slashbas hoort bij diezelfde naam.');
 return result;
}

/** Hand-authored ledger, one existing musical measure per nonempty line:
 * 1 | 0:F5/0.5 0.5:E5/0.5 1:-/1 | 0:F 2:C7 | repeatStart;sectionLetter=A
 * Names are explicit scientific pitches as WRITTEN on the sheet; only the
 * declared octave shift converts them to sounding MIDI. No key accidental is
 * inferred, no file is imported, and no accompaniment is generated. */
export function parseManualPart(text,options={}){
 const errors=[],warnings=[],measures=[],notes=[],chords=[],rests=[],pending=[];
 const result=()=>({valid:errors.length===0&&measures.length>0,errors,warnings,measures,notes,chords,rests,tempo:tempoMap[0]?.bpm??current.tempo,tempoMap,key:measures[0]?.key??current.key,mode:measures[0]?.mode??current.mode,meter:measures[0]?[measures[0].numerator,measures[0].denominator]:current.meter});
 let current={meter:[4,4],key:'C',mode:'major',tempo:90},shift=0,start=0,tempoMap=[];
 try{
  if(typeof text!=='string'||text.length>2*1024*1024)throw Error('Gebruik maximaal 2 MB handmatig ingevoerde notatie.');
  const initialMeter=Array.isArray(options.meter)?options.meter.join('/'):options.meter??'4/4',initialMode=options.mode??'major';if(!MODES.has(initialMode))throw Error('Toongeslacht is major of minor.');
  current={meter:meter(initialMeter),...key(options.key??'C',initialMode),tempo:number(options.tempo??90,'Tempo',{max:1000})};if(current.tempo<15)throw Error('Tempo ligt tussen 15 en 1000 BPM.');
  shift=options.writtenOctaveShift??0;if(!Number.isInteger(shift)||shift%12||Math.abs(shift)>24)throw Error('De geschreven octaafverschuiving is -24, -12, 0, 12 of 24.');
 }catch(error){errors.push({line:0,measure:null,message:error.message});return result();}
 const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/);let logical=0;
 for(const [index,raw]of lines.entries()){
  const source=raw.trim(),line=index+1;if(!source||source.startsWith('//')||/^#\s/.test(source))continue;logical++;
  if(logical>measureLimit){errors.push({line,measure:null,message:`Gebruik maximaal ${measureLimit} maten.`});break;}
  let label=String(logical);
  try{
   const cols=splitOutside(source,'|').map(s=>s.trim());if(cols.length<2||cols.length>4)throw Error('Gebruik label | noten | akkoorden | kenmerken. Lege kolommen mogen leeg blijven.');
   label=textValue(cols[0])||label;if(label.length>40)throw Error('Een maatlabel bevat maximaal 40 tekens.');
   const attrs=attributes(cols[3]??''),next={...current,meter:attrs.meter??current.meter,...(attrs.keyText?key(attrs.keyText,attrs.mode??current.mode):{mode:attrs.mode??current.mode}),tempo:attrs.tempo??current.tempo};
   const full=next.meter[0]*4/next.meter[1],length=attrs.length??full;if(length>full+EPS)throw Error('Een verkorte maat kan niet langer zijn dan de gekozen maatsoort.');if(start+length>50000)throw Error('De totale partij mag maximaal 50000 kwarttellen beslaan.');
   const bar={start,length,numerator:next.meter[0],denominator:next.meter[1],label,key:next.key,mode:next.mode};
   for(const[name,value]of Object.entries(attrs))if(!['meter','keyText','mode','tempo','length'].includes(name)&&value!==false)bar[name]=clone(value);
   const localNotes=[],localRests=[],localPending=[];
   for(const token of tokens(cols[1]??'')){
    const event=noteToken(token,{start,length,shift,line,label});localNotes.push(...event.notes);localRests.push(...event.rests);localPending.push(...event.pending);
    if(notes.length+localNotes.length>notesLimit)throw Error('Deze invoer bevat te veel noten.');
   }
   const localChords=chordTokens(cols[2]??'',{start,length,line,label,allowUnknown:options.allowUnknownChords===true,warnings});
   if(notes.length+localNotes.length>notesLimit||chords.length+localChords.length>chordsLimit)throw Error('Deze invoer bevat te veel noten of akkoorden.');
   const lanes=new Map(),lastPitch=new Map();
   for(const rest of localRests){const lane=rest.voice+':'+rest.staff;if(!lanes.has(lane))lanes.set(lane,{notes:[],rests:[]});lanes.get(lane).rests.push(rest);}
   for(const note of localNotes){const lane=note.voice+':'+note.staff;if(!lanes.has(lane))lanes.set(lane,{notes:[],rests:[]});lanes.get(lane).notes.push(note);}
   for(const [lane,events]of lanes){
    events.notes.sort((a,b)=>a.beat-b.beat||a.midi-b.midi);events.rests.sort((a,b)=>a.beat-b.beat);let at=0;
    for(const note of events.notes){const pitch=lane+':'+note.midi,previous=lastPitch.get(pitch);if(previous&&end(previous)>note.beat+EPS)throw Error('Dezelfde toon overlapt zichzelf binnen één stem. Gebruik een overbinding of aparte stem.');lastPitch.set(pitch,note);
     while(events.rests[at]&&end(events.rests[at])<=note.beat+EPS)at++;if(events.rests[at]&&events.rests[at].beat<end(note)-EPS)throw Error('Een rust en noot overlappen in dezelfde stem.');
    }
   }
   if(!tempoMap.length||next.tempo!==current.tempo)tempoMap.push({beat:start,bpm:next.tempo});
   measures.push(bar);notes.push(...localNotes);chords.push(...localChords);rests.push(...localRests);pending.push(...localPending);current=next;start+=length;
  }catch(error){errors.push({line,measure:label,message:error.message});}
 }
 if(!logical)errors.push({line:1,measure:null,message:'Vul minstens één maat in.'});
 notes.sort((a,b)=>a.beat-b.beat||a.staff-b.staff||a.voice.localeCompare(b.voice)||a.midi-b.midi);
 const tieIndex=new Map(),tieKey=(note,at)=>`${note.midi}:${note.voice}:${note.staff}:${at}`;
 for(const note of notes){const k=tieKey(note,Math.round(note.beat/EPS));if(!tieIndex.has(k))tieIndex.set(k,[]);tieIndex.get(k).push(note);}
 for(const tied of pending){const at=Math.round(end(tied.note)/EPS),targets=[-1,0,1].flatMap(offset=>tieIndex.get(tieKey(tied.note,at+offset))??[]).filter(n=>n!==tied.note&&near(n.beat,end(tied.note)));
  if(targets.length!==1){errors.push({line:tied.line,measure:tied.label,message:'Een ~ vraagt precies één aansluitende noot met dezelfde toon en stem.'});continue;}tied.note.tieStart=true;targets[0].tieEnd=true;
 }
 chords.sort((a,b)=>a.beat-b.beat);for(const [i,chord]of chords.entries())chord.duration=(chords[i+1]?.beat??start)-chord.beat;
 if(notes.some(n=>n.beat+n.duration>start+EPS))errors.push({line:0,measure:null,message:'Een noot loopt voorbij het einde van de ingevoerde partij.'});
 return result();
}

/** Throw before any caller can commit invalid or partial input. The input
 * remains available for correction; this module never changes a score. */
export function compileManualPart(text,options={}){
 const result=parseManualPart(text,options);if(!result.valid){const error=Error(result.errors.map(row=>`${row.line?'Regel '+row.line+': ':''}${row.message}`).join('\n'));error.issues=result.errors;throw error;}return result;
}

export const MANUAL_ENTRY_EXAMPLE='1 | 0:F5/0.5 0.5:E5/0.5 1:-/1 2:C5/2 | 0:F 2:C7 | meter=4/4;key=F;repeatStart;sectionLetter=A\n2 | 0:F5/4 | 0:F | repeatEnd=2;finalBarline';
