import {instrumentDefinition} from './instruments.mjs';
import {transposeSpelledPitch} from './harmony-theory.mjs';
import {sourceSpelling} from './pitch-spelling.mjs';
import {percussionEntryDisplay} from './note-entry-pitches.mjs';
import {writtenEntryReference,writtenInterval,writtenKeyName} from './written-part.mjs';
import {staffMiddlePitch} from './staff-clefs.mjs';
import {keySignatureFifths,rockExplicitKey,rockKeyAlterations,rockWrittenPitch} from './score-tonality.mjs';
export {percussionEntryDisplay} from './note-entry-pitches.mjs';

const EPS=1e-7,letters=['C','D','E','F','G','A','B'],natural={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
const near=(a,b)=>Math.abs(a-b)<EPS,mod=(n,m)=>((n%m)+m)%m;
const clone=value=>structuredClone(value);
const midiFor=spelling=>(spelling.octave+1)*12+natural[spelling.step]+spelling.alter;
const cursorKey=(cursor,partId)=>`${partId}:${cursor.kind}:${cursor.beat}:${cursor.staff}:${cursor.voice}:${cursor.string??''}`;
const gridOf=context=>context.part.measures??context.score.measures;

export function noteEntryKey(context,beat){
  let key=context.part.key??context.score.key??'C',mode=context.part.mode??context.score.mode??'major';
  for(const bar of gridOf(context))if(bar.start<=beat+EPS){key=bar.key??key;mode=bar.mode??mode;}
  const notationTransposition=context.part.notationTransposition;
  const rockKey=rockExplicitKey({key:writtenKeyName(key,notationTransposition),mode},context.settings?.projectGenre??context.score.projectGenre);
  return rockKey?{key,mode,rockKey,notationTransposition}:{key,mode};
}
function signature({key='C',mode='major',rockKey}){
  if(rockKey)return rockKeyAlterations(rockKey);
  const count=keySignatureFifths(key,mode);
  if(count===undefined)throw Error('Deze toonsoort heeft nog geen ondersteunde letterspelling.');
  const result=Object.fromEntries(letters.map(letter=>[letter,0]));
  for(const letter of(count<0?'BEADGCF':'FCGDAEB').slice(0,Math.abs(count)))result[letter]=Math.sign(count);
  return result;
}
function spellingFor(note,key){
  const stored=rockWrittenPitch(note.midi,key.rockKey)??sourceSpelling(note);if(stored)return stored;
  const sig=signature(key),choices=[];
  for(const step of letters)for(let octave=-1;octave<=9;octave++){
    const alter=note.midi-(octave+1)*12-natural[step];if(Math.abs(alter)<=2)choices.push({step,alter,octave});
  }
  return choices.sort((a,b)=>Math.abs(a.alter-sig[a.step])-Math.abs(b.alter-sig[b.step])||Math.abs(a.alter)-Math.abs(b.alter)||letters.indexOf(a.step)-letters.indexOf(b.step))[0];
}
function transposeEntryPitch(note,interval,direction){
  if(!interval)return note;
  const midi=note.midi+direction*interval.semitones,spelling=sourceSpelling(note);
  if(!spelling)return {midi};
  const written=transposeSpelledPitch({...spelling,letter:spelling.step},{diatonic:direction*interval.diatonic,semitones:direction*interval.semitones});
  return {midi,spelling:{step:written.letter,octave:written.octave,alter:written.alter}};
}
export function stepNoteEntryPitch(note,steps,key={}){
  if(!Number.isInteger(steps)||Math.abs(steps)>70)throw Error('Kies een geldige letterstap.');
  const interval=key.rockKey?writtenInterval(key.notationTransposition):null;
  const sig=signature(key),before=spellingFor(transposeEntryPitch(note,interval,-1),key);
  if(!before)throw Error('De geselecteerde toon heeft geen ondersteunde spelling.');
  const index=before.octave*7+letters.indexOf(before.step)+steps,step=letters[mod(index,7)],spelling={step,octave:Math.floor(index/7),alter:sig[step]+before.alter-sig[before.step]},midi=midiFor(spelling);
  if(Math.abs(spelling.alter)>2||midi<0||midi>127)throw Error('Deze letterstap valt buiten het ondersteunde toonbereik.');
  const result=transposeEntryPitch({midi,spelling},interval,1);
  if(result.midi<0||result.midi>127||Math.abs(result.spelling.alter)>2)throw Error('Deze letterstap valt buiten het ondersteunde toonbereik.');
  return result;
}
export function defaultNoteEntryPitch(context,beat=0){
  const definition=instrumentDefinition(context.part,context.settings),shift=definition.writtenOctaveShift??(definition.guitarCapable?12:0);
  if(definition.percussion){const midi=context.settings?.entryDrumPitch??context.part.defaultDrumPitch??38;if(!Number.isInteger(midi)||midi<0||midi>127)throw Error('Kies een geldige GM-slagwerkklank.');return {midi,unpitched:true,...percussionEntryDisplay(midi)};}
  const [step,octave]=staffMiddlePitch(context.entryClef??definition.clef);
  const offsetOctave=octave-shift/12,key=noteEntryKey(context,beat),interval=key.rockKey?writtenInterval(key.notationTransposition):null;
  const reference=interval?{step,octave:offsetOctave}:writtenEntryReference(step,offsetOctave,context.part.notationTransposition);
  const spelling={...reference,alter:signature(key)[reference.step]};
  return transposeEntryPitch({midi:midiFor(spelling),spelling},interval,1);
}
function noteFor(context,cursor){
  if(cursor.noteId)return context.part.notes.find(n=>n.editId===cursor.noteId||n.id===cursor.noteId)??context.part.notes.find(n=>(n.pitchEditIds??[]).includes(cursor.noteId)&&n.beat<=cursor.beat+EPS&&n.beat+n.duration>cursor.beat+EPS);
  return cursor.kind==='tab'?context.part.notes.find(n=>near(n.beat,cursor.beat)&&n.string===cursor.string&&Number(n.staff??1)===cursor.staff):undefined;
}
export function normalizeNoteEntryCursor(context,hit){
  if(!context?.part||!context?.score||!hit||!['staff','tab'].includes(hit.kind))throw Error('Selecteer een plek in de notenbalk of tablatuur.');
  const definition=instrumentDefinition(context.part,context.settings),grid=gridOf(context),beat=Number(hit.beat),bar=grid.find(m=>beat>=m.start-EPS&&beat<m.start+m.length-EPS);
  if(!bar||!Number.isFinite(beat))throw Error('Selecteer een plek binnen de bestaande maatindeling.');
  if(hit.kind==='tab'&&!definition.tabCapable)throw Error('Deze partij heeft geen snaren voor tablatuur.');
  const cursor={kind:hit.kind,beat,duration:Number(hit.duration)>0?Number(hit.duration):1,staff:Number(hit.staff)||1,voice:String(hit.voice??'1'),...(hit.clef?{clef:hit.clef}:{}),...(hit.noteId?{noteId:String(hit.noteId)}:{})};
  if(cursor.kind==='tab')cursor.string=Math.max(1,Math.min(definition.stringCount,Number(hit.string)||1));
  const note=noteFor(context,cursor);
  Object.assign(cursor,note?{midi:note.midi,...(note.spelling?{spelling:clone(note.spelling)}:{})}:Number.isInteger(hit.midi)?{midi:hit.midi,...(hit.spelling?{spelling:clone(hit.spelling)}:{})}:defaultNoteEntryPitch({...context,entryClef:hit.clef},beat));
  if(note){cursor.noteId=note.editId??note.id??cursor.noteId;cursor.voice=String(note.voice??cursor.voice);cursor.staff=note.staff??cursor.staff;}
  return cursor;
}
function atPosition(context,cursor,beat,string=cursor.string){
  const next={...cursor,beat,...(string?{string}:{})};delete next.noteId;
  const note=cursor.kind==='tab'?noteFor(context,next):context.part.notes.find(n=>near(n.beat,beat)&&String(n.voice??'1')===cursor.voice&&(n.staff??1)===cursor.staff);
  if(note){next.noteId=note.editId??note.id;next.midi=note.midi;if(note.spelling)next.spelling=clone(note.spelling);else delete next.spelling;}
  return normalizeNoteEntryCursor(context,next);
}
function advance(context,cursor,direction){
  const grid=gridOf(context),unit=Number(context.entryDuration)>0?Number(context.entryDuration):1,end=grid.at(-1).start+grid.at(-1).length;
  let beat;
  const consider=value=>{if(value<0||value>=end-EPS||direction>0&&value<=cursor.beat+EPS||direction<0&&value>=cursor.beat-EPS)return;if(beat===undefined||direction>0&&value<beat||direction<0&&value>beat)beat=value;};
  for(const bar of grid){
    const index=direction>0?Math.max(0,Math.floor((cursor.beat-bar.start+EPS)/unit)+1):Math.min(Math.ceil((bar.length-EPS)/unit)-1,Math.ceil((cursor.beat-bar.start-EPS)/unit)-1);
    if(index>=0){const value=bar.start+index*unit;if(value<bar.start+bar.length-EPS)consider(Number(value.toFixed(9)));}
  }
  for(const note of context.part.notes){consider(note.beat);consider(note.beat+note.duration);}
  return beat===undefined?cursor:atPosition(context,cursor,beat);
}
function insertedDuration(context,cursor){
  const bar=gridOf(context).find(m=>cursor.beat>=m.start-EPS&&cursor.beat<m.start+m.length-EPS),next=context.part.notes.filter(n=>String(n.voice??'1')===cursor.voice&&(n.staff??1)===cursor.staff&&n.beat>cursor.beat+EPS).reduce((end,n)=>Math.min(end,n.beat),bar.start+bar.length);
  return Math.min(Number(context.entryDuration)>0?Number(context.entryDuration):1,cursor.duration,next-cursor.beat);
}
function stringFree(context,cursor,note,duration){
  const beat=note?.beat??cursor.beat,end=beat+(note?.duration??duration);
  if(context.part.notes.some(n=>n!==note&&n.string===cursor.string&&n.beat<end-EPS&&n.beat+n.duration>beat+EPS))throw Error('Deze snaar klinkt hier al. Selecteer die noot of kies een andere snaar of tel.');
}

/** Pure keyboard intent. Times are quarter beats; MIDI is always sounding,
 * spelling always concert pitch and TAB frets always relative to the capo. */
export function planNoteEntry(context,hit,key,{buffer=null,time=0}={}){
  const cursor=normalizeNoteEntryCursor(context,hit),definition=instrumentDefinition(context.part,context.settings),note=noteFor(context,cursor),selection={noteIds:note?[note.editId??note.id??cursor.noteId].filter(Boolean):[],measureIndices:[]};
  if(key==='ArrowLeft'||key==='ArrowRight')return {handled:true,cursor:advance(context,cursor,key==='ArrowRight'?1:-1),buffer:null};
  if(key==='Escape')return {handled:true,cursor:null,buffer:null};
  if(key==='ArrowUp'||key==='ArrowDown'){
    const direction=key==='ArrowUp'?1:-1;
    if(cursor.kind==='tab')return {handled:true,cursor:atPosition(context,cursor,cursor.beat,Math.max(1,Math.min(definition.stringCount,cursor.string-direction))),buffer:null};
    if(definition.percussion)throw Error('Slagwerk gebruikt klanken in plaats van lettertoonhoogten. Selecteer een drumklank.');
    const pitch=stepNoteEntryPitch(note??cursor,direction,noteEntryKey(context,note?.beat??cursor.beat));
    return {handled:true,cursor:{...cursor,...pitch},buffer:null,...(note?{selection,operation:{type:'diatonic',steps:direction},label:'Noot een letterstap verplaatsen'}:{})};
  }
  if(key==='Delete'||key==='Backspace'){
    const next={...cursor};delete next.noteId;
    if(note)return {handled:true,cursor:next,buffer:null,selection,operation:{type:'delete-notes'},label:'Noot verwijderen',message:'Noot verwijderd.'};
    const rest=cursor.kind==='staff'&&!context.part.notes.some(n=>(n.staff??1)===cursor.staff&&n.beat<=cursor.beat+EPS&&n.beat+n.duration>cursor.beat+EPS);
    const message=rest?'Hier staat een rust. Selecteer een noot om die te verwijderen.':'Op deze plek staat geen noot om te verwijderen.';
    return {handled:true,cursor:next,buffer:null,message};
  }
  if(cursor.kind==='staff'&&key==='1'){
    const pitch=definition.percussion?defaultNoteEntryPitch(context,cursor.beat):{midi:cursor.midi,spelling:cursor.spelling??stepNoteEntryPitch(cursor,0,noteEntryKey(context,cursor.beat)).spelling},duration=insertedDuration(context,cursor);
    if(context.part.notes.some(n=>near(n.beat,cursor.beat)&&n.midi===pitch.midi&&String(n.voice??'1')===cursor.voice&&(n.staff??1)===cursor.staff))return {handled:true,cursor,buffer:null,message:'Deze noot staat hier al.'};
    return {handled:true,cursor,buffer:null,selection:{noteIds:[],measureIndices:[]},operation:{type:'insert-note',beat:cursor.beat,duration,voice:cursor.voice,staff:cursor.staff,...pitch},label:'Noot invoegen'};
  }
  if(cursor.kind==='tab'&&/^\d$/.test(key)){
    const token=cursorKey(cursor,context.part.id),continuing=buffer&&buffer.token===token&&time>=buffer.time&&time-buffer.time<=900&&buffer.digits.length<2,digits=continuing?buffer.digits+key:key,fret=Number(digits),capo=context.part.capo??context.settings?.capo??0,max=Math.min(context.settings?.maxFret??24,24-capo);
    if(fret>max)throw Error(`Fret ${fret} ligt boven de beschikbare fret ${max}.`);
    const midi=definition.tuning[definition.stringCount-cursor.string]+capo+fret,duration=insertedDuration(context,cursor);stringFree(context,cursor,note,duration);
    const operation={type:note?'set-note-pitch':'insert-note',midi,string:cursor.string,fret,...(!note?{beat:cursor.beat,duration,voice:cursor.voice,staff:cursor.staff}:{})};
    return {handled:true,cursor:{...cursor,midi},buffer:{token,digits,time,group:continuing?buffer.group:`tab-entry:${token}:${time}`},selection,operation,label:'TAB-fret invoeren',group:continuing?buffer.group:`tab-entry:${token}:${time}`};
  }
  return {handled:false,cursor,buffer};
}

export function noteEntryHitFromTarget(target,event){
  let node=target?.closest?.('[data-entry-kind]'),d=node?.dataset,svg=node?.closest?.('svg');
  if(!node&&Number.isFinite(event?.clientX)){
    svg=target?.closest?.('svg[data-entry-surface]');if(!svg)return null;
    const bounds=svg.getBoundingClientRect(),viewBox=svg.viewBox?.baseVal,x=(event.clientX-bounds.left)*(viewBox?.width||Number(svg.getAttribute('width')))/bounds.width+(viewBox?.x??0),slots=JSON.parse(svg.dataset.entrySlots??'[]'),slot=slots.find(s=>x>=s.x1&&x<=s.x2)??slots.reduce((best,s)=>!best||Math.abs((s.x1+s.x2)/2-x)<Math.abs((best.x1+best.x2)/2-x)?s:best,null);
    if(!slot)return null;d={entryKind:slot.kind,entryBeat:slot.beat,entryDuration:slot.duration,entryStaff:slot.staff,entryVoice:slot.voice,entryMidi:slot.midi,entryMidY:slot.midY,entryStepY:slot.stepY,entryClef:slot.clef};
    if(slot.kind==='tab'){
      const y=(event.clientY-bounds.top)*(viewBox?.height||Number(svg.getAttribute('height')))/bounds.height+(viewBox?.y??0);d.entryString=Math.max(1,Math.min(Number(svg.dataset.entryStringCount),1+Math.round((y-slot.midY)/slot.stepY)));
    }
  }
  if(!d)return null;
  const hit={kind:d.entryKind,beat:Number(d.entryBeat),duration:Number(d.entryDuration),staff:Number(d.entryStaff)||1,voice:d.entryVoice??'1',clef:d.entryClef??svg?.dataset.entryClef,...(d.entryString?{string:Number(d.entryString)}:{}),...(d.entryNoteId?{noteId:d.entryNoteId}:{}),...(d.entryMidi!==undefined?{midi:Number(d.entryMidi)}:{})};
  if(!hit.noteId&&hit.kind==='staff'&&Number.isFinite(event?.clientY)&&d.entryMidY!==undefined){
    const bounds=svg.getBoundingClientRect(),viewBox=svg.viewBox?.baseVal,logical=(event.clientY-bounds.top)*(viewBox?.height||Number(svg.getAttribute('height')))/bounds.height+(viewBox?.y??0);
    hit.staffSteps=Math.round((Number(d.entryMidY)-logical)/Number(d.entryStepY));
  }
  return hit;
}

export function entryCursorMatches(element,cursor){
  if(!cursor||!element?.dataset)return false;
  const d=element.dataset;
  if(d.entryKind!==cursor.kind||Number(d.entryStaff??1)!==(cursor.staff??1)||!(cursor.noteId?near(Number(d.entryBeat),cursor.beat):Number(d.entryBeat)<=cursor.beat+EPS&&Number(d.entryBeat)+Number(d.entryDuration??1)>cursor.beat+EPS))return false;
  if(cursor.kind==='tab'&&Number(d.entryString)!==cursor.string)return false;
  if(cursor.noteId)return d.entryNoteId===cursor.noteId;
  // Blank cells on one staff can still retain the cursor's authored voice.
  return !d.entryNoteId;
}

/** Main owns commit/undo and rendering. This controller only queues intents;
 * switching part/selection cancels stale queued keys before they can commit. */
export function createNoteEntryController({getContext,apply,onCursor=()=>{},onError=()=>{},now=()=>Date.now()}={}){
  if(typeof getContext!=='function'||typeof apply!=='function')throw Error('Noteninvoer vraagt de huidige partij en een bewerkingscallback.');
  let cursor=null,buffer=null,queue=Promise.resolve(),revision=0,partId=null;
  const select=hit=>{
    const context=getContext(),before=cursor&&cursorKey(cursor,partId),next=normalizeNoteEntryCursor(context,hit);
    if(Number.isInteger(hit.staffSteps)&&hit.staffSteps&&!instrumentDefinition(context.part,context.settings).percussion)Object.assign(next,stepNoteEntryPitch(defaultNoteEntryPitch({...context,entryClef:hit.clef},next.beat),hit.staffSteps,noteEntryKey(context,next.beat)));
    // Simultaneous chord tones share a time/lane. Selecting a different head
    // must still invalidate keyboard work queued for the previous head.
    if(!before||before!==cursorKey(next,context.part.id)||cursor.noteId!==next.noteId||cursor.kind==='staff'&&cursor.midi!==next.midi){buffer=null;revision++;}
    partId=context.part.id;cursor=next;onCursor(clone(cursor));return clone(cursor);
  };
  return {
    get cursor(){return cursor?clone(cursor):null;},
    select,
    selectFromTarget(target,event){const hit=noteEntryHitFromTarget(target,event);return hit?select(hit):null;},
    reset(){cursor=null;buffer=null;revision++;onCursor(null);},
    idle(){return queue;},
    handleKey(event){
      if(!cursor||event.ctrlKey||event.metaKey||event.altKey||event.target?.closest?.('input,textarea,select,[contenteditable="true"],dialog[open]'))return false;
      const key=event.key,recognized=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Delete','Backspace','Escape'].includes(key)||(cursor.kind==='staff'?key==='1':/^\d$/.test(key));
      if(!recognized)return false;event.preventDefault?.();event.stopPropagation?.();if(event.repeat&&/^\d$/.test(key))return true;
      const captured=revision,capturedPart=partId,time=now();
      queue=queue.then(async()=>{
        if(captured!==revision||!cursor)return;
        const context=getContext();if(context.part.id!==capturedPart){this.reset();return;}
        const planned=planNoteEntry(context,cursor,key,{buffer,time});if(!planned.handled)return;
        if(planned.operation){
          const result=await apply({selection:planned.selection,operation:planned.operation,label:planned.label,cursor:clone(planned.cursor),group:planned.group});
          if(captured!==revision)return;
          if(result?.noteIds?.length&&planned.operation.type!=='delete-notes'){
            const notes=getContext().part.notes,ids=new Set(result.noteIds),atCursor=n=>n.beat<=planned.cursor.beat+EPS&&n.beat+n.duration>planned.cursor.beat+EPS;
            const target=notes.find(n=>ids.has(n.editId)&&atCursor(n))??notes.find(n=>(n.pitchEditIds??[]).some(id=>ids.has(id))&&atCursor(n));
            planned.cursor.noteId=target?.editId??result.noteIds[0];
          }
        }
        cursor=planned.cursor;buffer=planned.buffer;if(cursor)partId=getContext().part.id;onCursor(cursor?clone(cursor):null,{message:planned.message});
      }).catch(error=>{buffer=null;onError(error);});
      return true;
    },
  };
}
