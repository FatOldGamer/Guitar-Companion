import { performedScoreTiming } from './practice.mjs';
import { sourceAccidental, sourceSpelling } from './pitch-spelling.mjs';
import { fineLabel, isNavigationLabel, navigationCommand, navigationLabel, toCodaLabel, validateFineOffset, validatePerformanceOrder } from './navigation.mjs';
import {validateBeamMetadata} from './beam-metadata.mjs';
import {validatePhraseData} from './phrase-data.mjs';
import {endingKey,endingNumbers,hasEnding,validateEndingText} from './ending-data.mjs';
import {validateNoteExpression,noteExpressionLabels,noteExpressionBendTarget} from './note-expression.mjs';
import {scoreTempoPoints,expandTempoMap} from './tempo-model.mjs';
import {parseHarmonyChord,parseSpelledPitch} from './harmony-theory.mjs';
import {instrumentDefinition,notationInstrument,notationInstrumentSound} from './instruments.mjs';
import {validSourceNotation} from './source-notation.mjs';
import {scoreInWrittenPitch,writtenInterval} from './written-part.mjs';
import {defaultStaffClef,staffCount,validStaffClef,withStaffClefEdits} from './staff-clefs.mjs';
import {writeXmlMeasureVoices,xmlShift as shift} from './xml-voice-timeline.mjs';

const PPQ=9600;
const EPS=1e-7;
const text=new TextEncoder();
const tick=beat=>Math.round(beat*PPQ);
const esc=value=>String(value??'').replace(/[&<>"']/g,character=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[character]));
const SHARP=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const FLAT=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
const MAJOR=['Cb','Gb','Db','Ab','Eb','Bb','F','C','G','D','A','E','B','F#','C#'];
const MINOR=['Ab','Eb','Bb','F','C','G','D','A','E','B','F#','C#','G#','D#','A#'];
const qualities={ '':'major',m:'minor','7':'dominant',maj7:'major-seventh',m7:'minor-seventh',dim:'diminished',dim7:'diminished-seventh',aug:'augmented',aug7:'augmented-seventh',sus4:'suspended-fourth',sus2:'suspended-second','5':'power','6':'major-sixth',m6:'minor-sixth',m7b5:'half-diminished','m(maj7)':'major-minor','9':'dominant-ninth',maj9:'major-ninth',m9:'minor-ninth','11':'dominant-11th',maj11:'major-11th',m11:'minor-11th','13':'dominant-13th',maj13:'major-13th',m13:'minor-13th' };
const harmonyBases=Object.entries(qualities).map(([suffix,kind])=>({suffix,kind,model:parseHarmonyChord('C'+suffix)})).filter(row=>row.model.status==='known').sort((a,b)=>b.suffix.length-a.suffix.length);

function measureData(score){
  const part=score?.parts?.[0];
  const bars=part?.measures??score?.measures;
  if(!part || !Array.isArray(bars) || !bars.length)throw new Error('Kies een partij met geldige maten om te exporteren.');
  if(bars.length>2000 || (part.notes?.length??0)>50000 || (part.chords?.length??0)>50000)throw new Error('Exporteer een kortere partij.');
  let position=0;
  const grid=withStaffClefEdits(part,bars).map(bar=>{
    if(!Number.isFinite(bar.start)||!Number.isFinite(bar.length)||Math.abs(bar.start-position)>.00001||bar.length<=0 ||
      !Number.isInteger(bar.numerator)||bar.numerator<1||bar.numerator>64||![1,2,4,8,16,32,64,128].includes(bar.denominator))throw new Error('De maatgrenzen of maatsoort zijn ongeldig voor export.');
    validateFineOffset(bar);
    position=bar.start+bar.length;
    const start=tick(bar.start),end=tick(position);
    if(start>=end)throw new Error('Een maat is korter dan de tijdsresolutie van de export.');
    return {...bar,startTick:start,endTick:end};
  });
  if(part.notes?.some(note=>!Number.isFinite(note.beat)||note.beat<0 || !Number.isFinite(note.duration)||note.duration<=0 ||
    !Number.isInteger(note.midi)||note.midi<0||note.midi>127 || note.beat+note.duration>position+EPS))throw new Error('Een noot heeft een ongeldige positie, toonhoogte of duur buiten de maten.');
  if(part.chords?.some(chord=>!Number.isFinite(chord.beat)||chord.beat<0||chord.beat>=position-EPS||typeof chord.symbol!=='string'))throw new Error('Een akkoord staat buiten de maten of heeft een ongeldige naam.');
  return {part,grid};
}

function tempoData(score){
  if((score.tempoMap?.length??0)>10000)throw new Error('De partij heeft te veel tempowisselingen.');
  const points=scoreTempoPoints({...score,tempo:score.tempo??90});
  for(const {bpm,beforeBpm} of points){
    if(!Number.isFinite(bpm)||bpm<15||bpm>1000)throw new Error('Een waarde valt buiten het exportbereik 15–1000 BPM.');
    if(beforeBpm!==undefined&&(!Number.isFinite(beforeBpm)||beforeBpm<15||beforeBpm>1000))throw new Error('Een waarde valt buiten het exportbereik 15–1000 BPM.');
  }
  const grid=score.parts?.[0]?.measures??score.measures??[], endBeat=grid.at(-1)?.start+grid.at(-1)?.length;
  const written=new Set(points.map(point=>tick(point.beat)));
  return expandTempoMap(points,{endBeat}).map(({beat,bpm})=>({at:tick(beat),bpm,visible:written.has(tick(beat))}));
}

function keySignature(key,mode){
  const keys=mode==='minor'?MINOR:MAJOR;
  const normal=String(key??'').replaceAll('♭','b').replaceAll('♯','#');
  let index=keys.indexOf(normal);
  if(index<0){
    const pc=SHARP.includes(normal)?SHARP.indexOf(normal):FLAT.indexOf(normal);
    if(pc>=0)index=keys.indexOf(SHARP[pc]);
    if(pc>=0&&index<0)index=keys.indexOf(FLAT[pc]);
  }
  return index<0?null:{fifths:index-7,mode:mode==='minor'?'minor':'major'};
}

function writtenPitch(midi, flats){
  const name=(flats?FLAT:SHARP)[midi%12];
  return {step:name[0],alter:name[1]==='b'?-1:name[1]==='#'?1:0,octave:Math.floor(midi/12)-1};
}

function harmony(symbol,offset,index){
  const at=offset?`<offset>${offset}</offset>`:'';
  const normalized=symbol.replace(/\s/g,'').replaceAll('♭','b').replaceAll('♯','#');
  if(/^[RX]$/i.test(normalized))return `<direction id="gc-chord-symbol-${index+1}" placement="above"><direction-type><words>${normalized.toUpperCase()}</words></direction-type>${at}</direction>`;
  if(/^N\.?C\.?$/i.test(normalized))return `<harmony><root><root-step>C</root-step></root><kind>none</kind>${at}</harmony>`;
  if(/^(?:[5679]|11|13)$/.test(normalized)){
    return `<direction id="gc-chord-shorthand-${index+1}" placement="above"><direction-type><words>${normalized}</words></direction-type>${at}</direction>`;
  }
  const model=parseHarmonyChord(symbol);
  if(model.status==='none')return `<harmony><root><root-step>C</root-step></root><kind>none</kind>${at}</harmony>`;
  const bassMatch=/\/([A-Ga-g](?:#+|b+|x)?)$/.exec(normalized);
  const main=bassMatch?normalized.slice(0,bassMatch.index):normalized;
  const rootMatch=/^([A-Ga-g](?:#+|b+|x)?)(.*)$/.exec(main);
  // Unknown notation is still a written musical fact. If no root is known,
  // export it as positioned text instead of inventing a C harmony or dropping it.
  let root,bass;
  try{root=rootMatch&&parseSpelledPitch(rootMatch[1]);bass=bassMatch&&parseSpelledPitch(bassMatch[1]);}catch{}
  if(!root||model.status==='unknown'&&(/\s/.test(symbol)||!rootMatch[2]))return `<direction id="gc-chord-symbol-${index+1}" placement="above"><direction-type><words>${esc(symbol.trim())}</words></direction-type>${at}</direction>`;
  const keyXml=(tag,pitch)=>`<${tag}><${tag}-step>${pitch.letter}</${tag}-step>${pitch.alter?`<${tag}-alter>${pitch.alter}</${tag}-alter>`:''}</${tag}>`;
  const quality=rootMatch[2];
  let kind='other',base=[];
  if(model.status==='known'){
    const modelKey=model.degrees.map(d=>d.degree+':'+d.alter).join('|');
    const exact=harmonyBases.find(row=>row.suffix===model.quality)||harmonyBases.find(row=>row.model.degrees.map(d=>d.degree+':'+d.alter).join('|')===modelKey);
    const choice=exact??harmonyBases.find(row=>row.suffix&&model.quality.startsWith(row.suffix))??harmonyBases.find(row=>row.suffix==='');
    // A free degree collection has no implied major triad. 'Other' plus explicit
    // degrees describes it without inserting a third or a perfect fifth.
    if(model.quality!=='custom'&&choice){kind=choice.kind;base=choice.model.degrees;}
  }
  const wanted=['known','ambiguous'].includes(model.status)?model.degrees:[],used=new Set(),changes=[];
  const degreeXml=(degree,alter,type)=>`<degree print-object="no"><degree-value>${degree}</degree-value><degree-alter>${alter}</degree-alter><degree-type>${type}</degree-type></degree>`;
  for(const member of base){
    const equal=wanted.findIndex((d,i)=>!used.has(i)&&d.degree===member.degree&&d.alter===member.alter);
    if(equal>=0){used.add(equal);continue;}
    const replacement=wanted.findIndex((d,i)=>!used.has(i)&&d.degree===member.degree);
    if(replacement>=0){used.add(replacement);changes.push(degreeXml(member.degree,wanted[replacement].alter-member.alter,'alter'));}
    else changes.push(degreeXml(member.degree,0,'subtract'));
  }
  for(const [i,member]of wanted.entries())if(!used.has(i)){
    // MusicXML add is relative to a dominant chord: an added seventh with
    // degree-alter=0 is b7, not the major seventh of our degree grammar.
    const reference=(member.degree-1)%7===6?-1:0;
    changes.push(degreeXml(member.degree,member.alter-reference,'add'));
  }
  return `<harmony>${keyXml('root',root)}<kind text="${esc(quality)}">${kind}</kind>${bass?keyXml('bass',bass):''}${changes.join('')}${at}</harmony>`;
}

const XML_NOTE_TYPES=[[16,'long'],[8,'breve'],[4,'whole'],[2,'half'],[1,'quarter'],[.5,'eighth'],[.25,'16th'],[.125,'32nd'],[.0625,'64th'],[.03125,'128th'],[.015625,'256th'],[.0078125,'512th'],[.00390625,'1024th']];
function xmlBeamRhythm(note,duration){
  const explicit=Object.hasOwn(note,'beams'),beams=explicit?validateBeamMetadata(note.beams):[],ratio=note.tuplet?note.tuplet.actual/note.tuplet.normal:1;
  const written=note.writtenDuration??duration*ratio;
  for(const [length,type]of XML_NOTE_TYPES)for(let dots=0;dots<=3;dots++){
    if(Math.abs(written-length*(2-2**-dots))>EPS)continue;
    return {rhythm:`<type>${type}</type>${'<dot/>'.repeat(dots)}`,beams:beams.map(beam=>`<beam number="${beam.number}">${beam.type}</beam>`).join('')};
  }
  if(explicit)throw new Error('De geschreven nootduur met bronbalken kan niet betrouwbaar als MusicXML worden genoteerd.');
  return {rhythm:'',beams:''};
}
const sourceVoice=note=>note.voice==null?'':String(note.voice);
function staffNumber(note){
  const staff=Number(note.staff??1);
  if(!Number.isInteger(staff)||staff<1||staff>32)throw new Error('Een noot heeft geen geldig notenbalknummer.');
  return staff;
}

/** Allocate complete written notes before splitting bars so a held pitch uses
 * the same voice in every fragment. Equal-duration stacks are real XML chords. */
function allocateVoices(part, grid){
  const domains=new Map(), reserved=new Map(), ties=new Map(), groups=[];
  for(const note of part.notes??[]){
    const staff=staffNumber(note);
    if(!reserved.has(staff))reserved.set(staff,new Set());
    if(sourceVoice(note))reserved.get(staff).add(sourceVoice(note));
  }
  const endLimit=grid.at(-1).endTick;
  for(const note of [...(part.notes??[])].sort((a,b)=>a.beat-b.beat||b.duration-a.duration||a.midi-b.midi)){
    const start=Math.min(endLimit-1,tick(note.beat));
    const end=Math.min(endLimit,Math.max(start+1,tick(note.beat+note.duration)));
    const staff=staffNumber(note),base=sourceVoice(note),key=JSON.stringify([staff,base]);
    const lanes=domains.get(key)??[];
    const tieKey=JSON.stringify([staff,base,note.midi,note.string??null]);
    const tied=note.tieEnd?ties.get(tieKey):null;
    let lane=tied?.end===start?tied.lane:null;
    lane??=lanes.find(candidate=>candidate.group?.start===start&&candidate.group?.end===end);
    lane??=lanes.find(candidate=>!candidate.group||candidate.group.end<=start);
    if(!lane){
      if(lanes.length>=128)throw new Error('Er zijn te veel overlappende stemmen op één notenbalk.');
      const names=reserved.get(staff);
      let voice=base&&lanes.length===0?base:'1';
      if(!(base&&lanes.length===0))for(let number=1;names.has(voice);number++)voice=String(number+1);
      names.add(voice);
      lane={voice,staff};
      lanes.push(lane);
      domains.set(key,lanes);
    }
    if(lane.group?.start!==start||lane.group?.end!==end){
      lane.group={start,end,lane,notes:[]};
      groups.push(lane.group);
    }
    lane.group.notes.push(note);
    if(note.tieStart)ties.set(tieKey,{end,lane});else if(note.tieEnd)ties.delete(tieKey);
  }
  return {groups,staves:Math.max(1,...reserved.keys())};
}

function distribute(rows,grid,startOf,endOf){
  const bins=grid.map(()=>[]);
  let cursor=0;
  for(const row of rows){
    const start=startOf(row),end=endOf(row);
    while(grid[cursor]&&start>=grid[cursor].endTick)cursor++;
    for(let index=cursor;grid[index]&&grid[index].startTick<end;index++)bins[index].push(row);
  }
  return bins;
}

function xmlExpression(note,first){
  if(!note.expression)return {technical:'',notations:'',head:''};
  const expression=validateNoteExpression(note.expression),marks=expression.techniques??[],technical=[],notations=[];
  const head=marks.some(mark=>['dead-note','muted'].includes(mark))?'<notehead>x</notehead>':
    marks.some(mark=>mark.includes('harmonic'))?'<notehead>diamond</notehead>':'';
  if(!first)return {technical:'',notations:'',head};
  if(expression.fingering)technical.push(`<fingering>${esc(expression.fingering)}</fingering>`);
  if(expression.bend){
    noteExpressionBendTarget(note);
    const alter=`<bend-alter>${expression.bend.semitones}</bend-alter>`;
    technical.push(`<bend>${alter}</bend>`);
    if(expression.bend.release)technical.push(`<bend>${alter}<release/></bend>`);
  }
  if(expression.whammy){
    noteExpressionBendTarget(note);
    const alter=`<bend-alter>${expression.whammy.semitones}</bend-alter>`;
    technical.push(`<bend>${alter}</bend>`);
    if(expression.whammy.release)technical.push(`<bend>${alter}<release/></bend>`);
    technical.push('<other-technical>whammy</other-technical>');
  }
  if(marks.includes('natural-harmonic'))technical.push('<harmonic><natural/></harmonic>');
  if(marks.some(mark=>['pinch-harmonic','artificial-harmonic','tapped-harmonic','semi-harmonic'].includes(mark)))technical.push('<harmonic><artificial/></harmonic>');
  if(marks.includes('tap'))technical.push('<tap>T</tap>');
  if(marks.includes('pick-down'))technical.push('<down-bow/>');
  if(marks.includes('pick-up'))technical.push('<up-bow/>');
  const remaining=marks.filter(mark=>!['natural-harmonic','pinch-harmonic','tap','tremolo','tremolo-picking','pick-down','pick-up'].includes(mark));
  for(const mark of remaining)technical.push(`<other-technical>${esc(mark)}</other-technical>`);
  if(expression.articulations?.includes('let-ring'))technical.push('<other-technical>let ring</other-technical>');
  const articulations=(expression.articulations??[]).filter(mark=>!['let-ring','fermata'].includes(mark)).map(mark=>mark==='marcato'?'<strong-accent type="up"/>':`<${{portato:'detached-legato',breath:'breath-mark'}[mark]??mark}/>`).join('');
  if(articulations)notations.push(`<articulations>${articulations}</articulations>`);
  if(expression.articulations?.includes('fermata'))notations.push('<fermata type="upright"/>');
  const ornaments=(expression.ornaments??[]).map(mark=>`<${mark==='trill'?'trill-mark':mark}/>`);
  const strokes=expression.tremolo?.strokes??(marks.some(mark=>['tremolo','tremolo-picking'].includes(mark))?3:0);
  if(strokes)ornaments.push(`<tremolo type="single">${strokes}</tremolo>`);
  if(ornaments.length)notations.push(`<ornaments>${ornaments.join('')}</ornaments>`);
  const arpeggio=marks.find(mark=>['brush-down','brush-up','arpeggio-down','arpeggio-up'].includes(mark));
  if(arpeggio){const up=arpeggio==='brush-down'||arpeggio==='arpeggio-up';notations.push(`<arpeggiate direction="${up?'up':'down'}"/>`);}
  // The actual duration is already written as note/tie fragments. Avoid copying
  // a whole-note duration override into only the first fragment on reimport.
  const {duration,...metadata}=expression;
  if(Object.keys(metadata).length)notations.push(`<other-notation type="single" print-object="no">${esc('guitarist-companion-expression:'+JSON.stringify({version:1,expression:metadata}))}</other-notation>`);
  return {technical:technical.join(''),notations:notations.join(''),head};
}

function xmlGrace(note,{chord,flat,staves,voice,octaveShift}){
  const grace=note.expression?.grace;if(!grace)return '';
  const pitch=writtenPitch(grace.midi+octaveShift,flat),fret=note.fret+grace.midi-note.midi;
  const target=Number.isInteger(note.string)&&note.string>=1&&note.string<=12&&Number.isInteger(fret)&&fret>=0&&fret<=36;
  return `<note><grace slash="${grace.slash?'yes':'no'}" ${grace.placement==='on'?'steal-time-following':'steal-time-previous'}="20"/>${chord?'<chord/>':''}<pitch><step>${pitch.step}</step>${pitch.alter?`<alter>${pitch.alter}</alter>`:''}<octave>${pitch.octave}</octave></pitch><voice>${esc(voice)}</voice><type>eighth</type>${staves>1?`<staff>${note.staff??1}</staff>`:''}${target?`<notations><technical><string>${note.string}</string><fret>${fret}</fret></technical></notations>`:''}</note>`;
}

function xmlNote(note,fragment,{from,end},{chord,flat,staves,octaveShift}){
  const first=from===fragment.start, last=end===fragment.end;
  const incoming=!first||note.tieEnd,outgoing=!last||note.tieStart;
  const tags=type=>`${incoming?`<${type} type="stop"/>`:''}${outgoing?`<${type} type="start"/>`:''}`;
  const pitch=sourceSpelling(note,octaveShift)??writtenPitch(note.midi+octaveShift,flat);
  const accidental=first?sourceAccidental(note):null;
  const target=Number.isInteger(note.string)&&note.string>0&&note.string<=12&&Number.isInteger(note.fret)&&note.fret>=0&&note.fret<=36;
  const harmonic=first&&note.technique==='harmonic';
  const expression=xmlExpression(note,first);
  const technical=target||harmonic||expression.technical?`<technical>${harmonic?'<harmonic/>':''}${target?`<string>${note.string}</string><fret>${note.fret}</fret>`:''}${expression.technical}</technical>`:'';
  const notations=tags('tied')+technical+expression.notations;
  const slurs=first?(note.slurs??[]).map(mark=>`<slur number="${mark.number}" type="${mark.type}"/>`).join(''):'';
  const phraseData={version:1};
  if(Object.hasOwn(note,'playbackMuted'))phraseData.playbackMuted=note.playbackMuted;
  if(Object.hasOwn(note,'omitOnFinalPass'))phraseData.omitOnFinalPass=note.omitOnFinalPass;
  if(last&&Object.hasOwn(note,'openTieStart'))phraseData.openTieStart=note.openTieStart;
  if(last&&Object.hasOwn(note,'repeatTieTo'))phraseData.repeatTieTo=note.repeatTieTo;
  const sourcePhrase=Object.keys(phraseData).length>1?`<other-notation type="single" print-object="no">${esc('guitarist-companion-phrase:'+JSON.stringify(phraseData))}</other-notation>`:'';
  const {actual,normal}=note.tuplet??{};
  const tuplet=Number.isInteger(actual)&&Number.isInteger(normal)&&actual>0&&normal>0?`<time-modification><actual-notes>${actual}</actual-notes><normal-notes>${normal}</normal-notes></time-modification>`:'';
  const {rhythm,beams}=first&&last?xmlBeamRhythm(note,(end-from)/PPQ):{rhythm:'',beams:''};
  const pitchXml=note.unpitched?`<unpitched><display-step>${/^[A-G]$/.test(note.displayStep)?note.displayStep:'C'}</display-step><display-octave>${Number.isInteger(note.displayOctave)?note.displayOctave:5}</display-octave></unpitched>`:`<pitch><step>${pitch.step}</step>${pitch.alter?`<alter>${pitch.alter}</alter>`:''}<octave>${pitch.octave}</octave></pitch>`;
  return `<note>${note.playbackMuted?'<cue/>':''}${chord?'<chord/>':''}${pitchXml}<duration>${end-from}</duration>${tags('tie')}${note.unpitched&&!note.percussionKeyUnknown?`<instrument id="P1-D${note.midi}"/>`:''}<voice>${esc(fragment.lane.voice)}</voice>${rhythm}${!note.unpitched&&accidental?`<accidental>${accidental}</accidental>`:''}${tuplet}${['up','down','none'].includes(note.stem)?`<stem>${note.stem}</stem>`:''}${expression.head}${staves>1?`<staff>${fragment.lane.staff}</staff>`:''}${beams}${notations||slurs||sourcePhrase?`<notations>${notations}${slurs}${sourcePhrase}</notations>`:''}${first&&note.lyric?`<lyric><text>${esc(note.lyric)}</text></lyric>`:''}</note>`;
}

function clefXml({staff,sign,line,octaveChange,hidden},staves){
  return `<clef${staves>1?` number="${staff}"`:''}${hidden?' print-object="no"':''}><sign>${sign}</sign>${line===undefined?'':`<line>${line}</line>`}${octaveChange===undefined?'':`<clef-octave-change>${octaveChange}</clef-octave-change>`}</clef>`;
}

function staffAttributes(part,definition,staves,changes){
  const byStaff=new Map(changes.map(change=>[change.staff,change]));
  const initial=Array.from({length:staves},(_,index)=>byStaff.get(index+1)??defaultStaffClef(part,index+1,definition));
  const tab=initial.find(change=>change.sign==='TAB');
  const tuning=Array.isArray(part.tuning)&&part.tuning.length<=12&&part.tuning.every(midi=>Number.isInteger(midi)&&midi>=0&&midi<=127)?part.tuning:[];
  const tunings=tuning.map((midi,index)=>{
    const pitch=writtenPitch(midi,false);
    return `<staff-tuning line="${index+1}"><tuning-step>${pitch.step}</tuning-step>${pitch.alter?`<tuning-alter>${pitch.alter}</tuning-alter>`:''}<tuning-octave>${pitch.octave}</tuning-octave></staff-tuning>`;
  }).join('');
  const capo=Number.isInteger(part.capo)&&part.capo>0&&part.capo<=24?`<capo>${part.capo}</capo>`:'';
  return `${staves>1?`<staves>${staves}</staves>`:''}${initial.map(clef=>clefXml(clef,staves)).join('')}${tunings||capo?`<staff-details${tab&&staves>1?` number="${tab.staff}"`:''}>${tab&&tuning.length?`<staff-lines>${tuning.length}</staff-lines>`:''}${tunings}${capo}</staff-details>`:''}`;
}

function endingOf(bar){
  return endingNumbers(bar).join(',');
}

function measureDirections(bar,index){
  const direction=(kind,tag,value)=>value?`<direction id="gc-${kind}-${index+1}" placement="above"><direction-type><${tag}>${esc(value)}</${tag}></direction-type></direction>`:'';
  const section=bar.sectionName?direction('section-name','words',bar.sectionName):direction('section','words',bar.section);
  const breakMark=bar.breakMark===true?direction('break','words','Break'):'';
  const coda=bar.coda===true?`<direction id="gc-coda-${index+1}" placement="above"><direction-type><coda/></direction-type><sound coda="${esc(bar.codaId||'coda')}"/></direction>`:'';
  const segno=bar.segno===true?`<direction id="gc-segno-${index+1}" placement="above"><direction-type><segno/></direction-type><sound segno="${esc(bar.segnoId||'segno')}"/></direction>`:'';
  const text=isNavigationLabel(bar.text,bar)?'':bar.text;
  return direction('section-letter','rehearsal',bar.sectionLetter)+section+breakMark+direction('text','words',text)+coda+segno;
}

function toCodaDirection(bar,index){
  const direction=(kind,words,sound,offset=0)=>`<direction id="gc-${kind}-${index+1}" placement="above"><direction-type><words>${esc(words)}</words></direction-type>${offset?`<offset sound="yes">${offset}</offset>`:''}<sound ${sound}/></direction>`;
  const coda=bar.toCoda===true?direction('to-coda',toCodaLabel(bar),`tocoda="${esc(bar.toCodaId||'coda')}"`):'';
  const fineOffset=bar.fineOffset===undefined?0:tick(bar.fineOffset)-(bar.endTick-bar.startTick);
  const fine=bar.fine===true?direction('fine',fineLabel(bar),'fine="yes"',fineOffset):'';
  const command=navigationCommand(bar);
  const nav=command?direction('navigation',navigationLabel(bar),command.kind==='daCapo'?'dacapo="yes"':`dalsegno="${esc(bar.dalSegnoId||'segno')}"`):'';
  return coda+fine+nav;
}

function xmlBarline(location,style,ending,repeat){
  if(!style&&!ending&&!repeat)return '';
  return `<barline location="${location}">${style?`<bar-style>${style}</bar-style>`:''}${ending}${repeat}</barline>`;
}

const xmlBarlineStyles={ single:'regular', double:'light-light', none:'none' };

function xmlInstrumentTranspose(interval,octaveShift){
  if(!interval)return octaveShift?'<transpose><chromatic>0</chromatic><octave-change>'+(-octaveShift/12)+'</octave-change></transpose>':'';
  const octaves=Math.trunc(interval.semitones/12);
  return `<transpose><diatonic>${interval.diatonic-7*octaves}</diatonic><chromatic>${interval.semitones-12*octaves}</chromatic>${octaves?`<octave-change>${octaves}</octave-change>`:''}</transpose>`;
}

function xmlInstrumentMetadata(part,definition){
  const type=notationInstrument(part.instrumentType), name=esc(type?.name??definition.name),program=definition.program+1;
  const sound=notationInstrumentSound(type?.id),taxonomy=sound?`<instrument-sound>${esc(sound)}</instrument-sound>`:'';
  if(!definition.percussion)return `<score-instrument id="P1-I1"><instrument-name>${name}</instrument-name>${taxonomy}</score-instrument><midi-instrument id="P1-I1"><midi-program>${program}</midi-program></midi-instrument>`;
  const drumKeys=[...new Set(part.notes.filter(note=>!note.percussionKeyUnknown).map(note=>note.midi))].sort((a,b)=>a-b);
  if(!drumKeys.length&&Number.isInteger(part.defaultDrumPitch))drumKeys.push(part.defaultDrumPitch);
  return drumKeys.map(midi=>`<score-instrument id="P1-D${midi}"><instrument-name>${name} · GM ${midi}</instrument-name>${taxonomy}</score-instrument>`).join('')+
    drumKeys.map(midi=>`<midi-instrument id="P1-D${midi}"><midi-channel>10</midi-channel><midi-program>${program}</midi-program><midi-unpitched>${midi+1}</midi-unpitched></midi-instrument>`).join('');
}

function xmlRest(rest, duration, staves, wholeMeasure) {
  const { actual, normal }=rest.tuplet??{};
  const ratio=Number.isInteger(actual)&&Number.isInteger(normal)&&actual>0&&normal>0;
  const timing=ratio?`<time-modification><actual-notes>${actual}</actual-notes><normal-notes>${normal}</normal-notes></time-modification>`:'';
  const {rhythm}=xmlBeamRhythm({},duration/PPQ*(ratio?actual/normal:1));
  return `<note><rest${wholeMeasure?' measure="yes"':''}/><duration>${duration}</duration><voice>${esc(rest.voice)}</voice>${wholeMeasure?'':rhythm}${timing}${staves>1?`<staff>${rest.staff}</staff>`:''}</note>`;
}

export function scoreToXml(score){
  score=scoreInWrittenPitch(score);
  const data=measureData(score),grid=data.grid,definition=instrumentDefinition(data.part),part=definition.percussion?{...data.part,notes:data.part.notes.map(n=>({...n,unpitched:true}))}:data.part,{groups}=allocateVoices(part,grid),staves=staffCount(part,grid);
  if(part.sourceNotation&&!validSourceNotation(part.sourceNotation))throw Error('De brongegevens van de instrumentnotatie zijn ongeldig.');
  for(const note of part.notes)validatePhraseData(note,grid.length);
  for(const note of part.notes)if(note.expression)validateNoteExpression(note.expression);
  for(const bar of grid)validateEndingText(bar);
  if(Object.hasOwn(score,'performanceOrder'))validatePerformanceOrder(score.performanceOrder,grid.length);
  const navigationPresent=grid.some(navigationCommand);
  const octaveShift=(part.notes??[]).every(note=>[note.midi,...(note.expression?.grace?[note.expression.grace.midi]:[])].every(p=>p+definition.writtenOctaveShift<=127&&p+definition.writtenOctaveShift>=0))?definition.writtenOctaveShift:0;
  const interval=writtenInterval(part.notationTransposition);
  const transposeTag=xmlInstrumentTranspose(interval,octaveShift);
  const notesInBars=distribute(groups,grid,row=>row.start,row=>row.end);
  const directions=tempoData(score).map(({at,bpm,visible})=>({at,xml:offset=>`<direction><direction-type><metronome${visible?'':' print-object="no"'}><beat-unit>quarter</beat-unit><per-minute>${bpm}</per-minute></metronome></direction-type>${offset?`<offset>${offset}</offset>`:''}<sound tempo="${bpm}"/></direction>`}));
  const originalTempoPoints=scoreTempoPoints({...score,tempo:score.tempo??90});
  originalTempoPoints.forEach((point,index)=>{
    const previous=originalTempoPoints[index-1];
    if(!previous||point.transition!=='linear'||(point.beforeBpm??point.bpm)===previous.bpm)return;
    const words=(point.beforeBpm??point.bpm)>previous.bpm?'accel.':'rit.';
    directions.push({at:tick(previous.beat),xml:offset=>`<direction placement="above"><direction-type><words>${words}</words></direction-type>${offset?`<offset>${offset}</offset>`:''}</direction>`});
  });
  for(const [index,{beat,symbol}] of (part.chords??[]).entries())directions.push({at:tick(beat),xml:offset=>harmony(symbol,offset,index)});
  const expressionDirections=new Set();
  for(const note of part.notes){
    const expression=note.expression;
    if(!expression)continue;
    const key=JSON.stringify([note.beat,expression.dynamic,expression.text]);
    if(expressionDirections.has(key))continue;
    expressionDirections.add(key);
    if(!expression.dynamic&&!expression.text)continue;
    directions.push({at:tick(note.beat),xml:offset=>`<direction placement="above">${expression.dynamic?`<direction-type><dynamics><${expression.dynamic}/></dynamics></direction-type>`:''}${expression.text?`<direction-type><words>${esc(expression.text)}</words></direction-type>`:''}${offset?`<offset>${offset}</offset>`:''}</direction>`});
  }
  const wedges=[],uniqueWedges=new Set(),wedgeEnds=[];
  for(const note of [...part.notes].sort((a,b)=>a.beat-b.beat)){
    const hairpin=note.expression?.hairpin;if(!hairpin)continue;
    const end=note.beat+(hairpin.beats??note.duration),key=JSON.stringify([note.beat,hairpin]);if(uniqueWedges.has(key))continue;uniqueWedges.add(key);
    if(tick(end)>grid.at(-1).endTick)throw Error('De dynamische overgang loopt voorbij het einde van het stuk.');
    let number=wedgeEnds.findIndex(stop=>stop<=note.beat);if(number<0){if(wedgeEnds.length>=16)throw Error('Gebruik maximaal zestien overlappende dynamische overgangen.');number=wedgeEnds.length;}
    wedgeEnds[number]=end;number++;
    wedges.push({at:tick(note.beat),xml:offset=>`<direction placement="below"><direction-type><wedge type="${hairpin.kind}" number="${number}"/></direction-type>${offset?`<offset>${offset}</offset>`:''}</direction>`});
    wedges.push({at:tick(end),endAtScoreBoundary:true,xml:offset=>`<direction placement="below"><direction-type><wedge type="stop" number="${number}"/></direction-type>${hairpin.toDynamic?`<direction-type><dynamics><${hairpin.toDynamic}/></dynamics></direction-type>`:''}${offset?`<offset>${offset}</offset>`:''}</direction>`});
  }
  directions.push(...wedges);
  const directionBeat=row=>row.endAtScoreBoundary?Math.min(row.at,grid.at(-1).endTick-1):row.at;
  const directionsInBars=distribute(directions.sort((a,b)=>directionBeat(a)-directionBeat(b)||a.at-b.at),grid,directionBeat,row=>directionBeat(row)+1);
  let key=part.key??score.key??'C',mode=part.mode??score.mode??'major';
  const pages=grid.map((bar,index)=>{
    const before=grid[index-1], meterChanged=!before||before.numerator!==bar.numerator||before.denominator!==bar.denominator;
    const newKey=bar.key??key,newMode=bar.mode??mode,keyChanged=!before||key!==newKey||mode!==newMode;
    key=newKey;mode=newMode;
    const signature=keySignature(key,mode),ending=endingOf(bar);
    const barsize=bar.endTick-bar.startTick;
    const implicit=barsize!==tick(bar.numerator*4/bar.denominator)?' implicit="yes"':'';
    const contents=[`<measure number="${esc(bar.label??index+1)}"${implicit}>`];
    const clefs=bar.staffClefs??[];
    if(clefs.some(change=>!validStaffClef(change,bar.length)))throw Error('De partij bevat een ongeldige tijd of notenbalk voor een sleutelwissel.');
    const atStart=clefs.filter(change=>tick(change.offset)===0);
    if(meterChanged||keyChanged||atStart.length){
      const keyTag=keyChanged&&signature?`<key><fifths>${signature.fifths}</fifths><mode>${signature.mode}</mode></key>`:'';
      const meter=meterChanged?`<time><beats>${bar.numerator}</beats><beat-type>${bar.denominator}</beat-type></time>`:'';
      const staffs=before?atStart.map(change=>clefXml(change,staves)).join(''):staffAttributes(part,definition,staves,atStart)+transposeTag;
      contents.push(`<attributes>${before?'':`<divisions>${PPQ}</divisions>`}${keyTag}${meter}${staffs}</attributes>`);
    }
    const beginStyle=Object.hasOwn(xmlBarlineStyles,bar.beginBarline)?xmlBarlineStyles[bar.beginBarline]:'';
    const endingText=Object.hasOwn(bar,'endingText') ? bar.endingText : '';
    const endingTag=type=>endingText ? `<ending number="${ending}" type="${type}">${esc(endingText)}</ending>` : `<ending number="${ending}" type="${type}"/>`;
    const firstEnding=hasEnding(bar)&&endingKey(bar)!==endingKey(before)?endingTag('start'):'';
    contents.push(xmlBarline('left',beginStyle,firstEnding,bar.repeatStart?'<repeat direction="forward"/>':''));
    contents.push(measureDirections(bar,index));
    for(const direction of directionsInBars[index])contents.push(direction.xml(direction.at-bar.startTick));
    for(const [offset,changes] of Map.groupBy(clefs.filter(change=>tick(change.offset)>0),change=>tick(change.offset))){
      contents.push(shift(offset),`<attributes>${changes.map(change=>clefXml(change,staves)).join('')}</attributes>`,shift(offset,'backup'));
    }
    const flat=signature?.fifths<0;
    writeXmlMeasureVoices(contents,bar,index,notesInBars[index],part.id,{
      tick,writeRest:(rest,duration,whole)=>xmlRest(rest,duration,staves,whole),
      writeNotes:(fragment,from,end)=>{
        if(from===fragment.start)fragment.notes.filter(note=>note.expression?.grace).forEach((note,n)=>contents.push(xmlGrace(note,{chord:n>0,flat,staves,voice:fragment.lane.voice,octaveShift})));
        fragment.notes.forEach((note,n)=>contents.push(xmlNote(note,fragment,{from,end},{chord:n>0,flat,staves,octaveShift})));
      },
    });
    // The jump follows the complete measure, including its last sustained note.
    contents.push(toCodaDirection(bar,index));
    const lastEnding=hasEnding(bar)&&endingKey(bar)!==endingKey(grid[index+1])?endingTag(bar.repeatEnd?'stop':'discontinue'):'';
    const endMark=bar.finalBarline===true?'light-heavy':bar.doubleBarline===true?'light-light':'';
    const endStyle=endMark||(Object.hasOwn(xmlBarlineStyles,bar.endBarline)?xmlBarlineStyles[bar.endBarline]:'');
    const afterJump=!hasEnding(bar)&&(navigationPresent||Object.hasOwn(bar,'repeatAfterJump'))?` after-jump="${bar.repeatAfterJump===true?'yes':'no'}"`:'';
    const times=hasEnding(bar)?'':` times="${bar.repeatEnd===true?2:bar.repeatEnd}"`;
    const repeatEnd=bar.repeatEnd?`<repeat direction="backward"${times}${afterJump}/>`:'';
    contents.push(xmlBarline('right',endStyle,lastEnding,repeatEnd));
    return contents.join('')+'</measure>';
  });
  const creator=(type,name)=>name?`<creator type="${type}">${esc(name)}</creator>`:'';
  const instrumentXml=xmlInstrumentMetadata(part,definition);
  // MusicXML restricts repeat/@after-jump and @times to repeats outside endings.
  // Keep explicit editor policies in standard, non-printing miscellaneous metadata.
  const endingRepeats=grid.flatMap((bar,index)=>{
    if(!hasEnding(bar)||!bar.repeatEnd)return [];
    const record={measure:index+1};
    if(Object.hasOwn(bar,'repeatAfterJump'))record.afterJump=bar.repeatAfterJump===true;
    if(bar.repeatEnd!==true&&bar.repeatEnd!==2)record.times=bar.repeatEnd;
    return Object.keys(record).length>1?[record]:[];
  });
  // XML readers commonly trim text nodes. Preserve an explicitly blank label
  // (different from the default number) and authored surrounding whitespace.
  const emptyEndingLabels=grid.flatMap((bar,index)=>Object.hasOwn(bar,'endingText')&&
    (bar.endingText===''||bar.endingText!==bar.endingText.trim())?[{measure:index+1,text:bar.endingText}]:[]);
  const fields=[part.sourceNotation?`<miscellaneous-field name="guitarist-companion-source-notation">${esc(JSON.stringify({version:1,partId:'P1',notation:part.sourceNotation}))}</miscellaneous-field>`:'',part.composed===true?`<miscellaneous-field name="guitarist-companion-composed-parts">${esc(JSON.stringify(['P1']))}</miscellaneous-field>`:'',emptyEndingLabels.length?`<miscellaneous-field name="guitarist-companion-ending-labels">${esc(JSON.stringify({version:1,measures:emptyEndingLabels}))}</miscellaneous-field>`:'',
    notationInstrument(part.instrumentType)?`<miscellaneous-field name="guitarist-companion-instrument-type">${esc(JSON.stringify({version:1,partId:'P1',id:part.instrumentType}))}</miscellaneous-field>`:'',
    endingRepeats.length?`<miscellaneous-field name="guitarist-companion-ending-repeats">${esc(JSON.stringify({version:1,measures:endingRepeats}))}</miscellaneous-field>`:'',
    score.performanceOrder?`<miscellaneous-field name="guitarist-companion-performance-order">${esc(JSON.stringify({version:1,measures:score.performanceOrder}))}</miscellaneous-field>`:'',
    score.tempoMap?.some(point=>point.transition==='linear'||point.beforeBpm!==undefined)?`<miscellaneous-field name="guitarist-companion-tempo-map">${esc(JSON.stringify({version:1,tempo:score.tempo,points:score.tempoMap}))}</miscellaneous-field>`:''].join('');
  const repeatMetadata=fields?`<miscellaneous>${fields}</miscellaneous>`:'';
  const concertLabel=part.sourceNotation?.display==='concert'?'<credit><credit-type>subtitle</credit-type><credit-words>Concertnotatie · klinkende tonen</credit-words></credit>':'';
  return text.encode(`<?xml version="1.0" encoding="UTF-8"?>\n<score-partwise version="4.0"><work><work-title>${esc(score.title)}</work-title></work><identification>${creator('composer',score.composer)}${creator('artist',score.artist)}${repeatMetadata}</identification>${concertLabel}<part-list><score-part id="P1"><part-name>${esc(part.name)}</part-name>${instrumentXml}</score-part></part-list><part id="P1">${pages.join('')}</part></score-partwise>`);
}

const bigEndian=(value,size)=>Array.from({length:size},(_,index)=>value>>>((size-index-1)*8)&255);
function variableLength(value){
  if(!Number.isInteger(value)||value<0||value>0x0fffffff)throw new Error('De MIDI bevat een stilte buiten het exportbereik.');
  const bytes=[value&127];
  for(let rest=value>>>7;rest;rest>>>=7)bytes.unshift((rest&127)|128);
  return bytes;
}

function midiText(value,type=3){
  const bytes=text.encode(String(value??'').slice(0,500));
  return [255,type,...variableLength(bytes.length),...bytes];
}

function trackChunk(events){
  events.sort((a,b)=>a.at-b.at||a.order-b.order);
  const bytes=[];
  let previous=0;
  for(const {at,data} of events){
    bytes.push(...variableLength(at-previous),...data);
    previous=at;
  }
  return [77,84,114,107,...bigEndian(bytes.length,4),...bytes];
}

export function scoreToMidi(score){
  const {part,grid}=measureData(score);
  tempoData(score);
  for(const note of part.notes)if(note.expression){validateNoteExpression(note.expression);noteExpressionBendTarget(note);}
  if(score.rhythmUnknown||part.rhythmUnknown)throw new Error('Deze tab heeft nog geen vaste speeltijden. MusicXML kan de voorlopige noten en snaren bewaren.');
  const definition=instrumentDefinition(part);
  if(definition.percussion&&part.notes.some(n=>n.percussionKeyUnknown))throw Error('Kies eerst de GM-slagwerktoewijzing voor de ongekende brontekens.');
  const performance=performedScoreTiming(score,part.id);
  if(!performance.notes.length)throw new Error('MIDI heeft klinkende noten nodig. Kies eerst een akkoord- of melodiebewerking.');
  const conductor=[{at:0,data:midiText(score.title),order:0}], players=[{at:0,data:midiText(part.name),order:0}];
  const tempos=new Map();
  let prior=null,key=part.key??score.key??'C',mode=part.mode??score.mode??'major';
  let written={key,mode};
  const writtenSignatures=grid.map(bar=>written={key:bar.key??written.key,mode:bar.mode??written.mode});
  for(const bar of performance.bars){
    const at=tick(bar.beat), meterChanged=!prior||prior.numerator!==bar.numerator||prior.denominator!==bar.denominator||
      Math.abs(prior.length-prior.numerator*4/prior.denominator)>EPS;
    if(meterChanged){
      const clocksPerClick=bar.denominator===8&&bar.numerator>3&&bar.numerator%3===0?36:24;
      conductor.push({at,order:1,data:[255,88,4,bar.numerator,Math.log2(bar.denominator),clocksPerClick,8]});
    }
    const reset=prior&&bar.measure<=prior.measure?writtenSignatures[bar.measure-1]:{key,mode};
    const nextKey=bar.key??reset.key,nextMode=bar.mode??reset.mode;
    if(!prior||key!==nextKey||mode!==nextMode){
      const signature=keySignature(nextKey,nextMode);
      if(signature)conductor.push({at,order:2,data:[255,89,2,signature.fifths&255,Number(signature.mode==='minor')]});
    }
    key=nextKey;mode=nextMode;
    for(const change of expandTempoMap(bar.changes,{endBeat:bar.length,step:1/128}))tempos.set(tick(bar.beat+change.beat),Math.round(60000000/change.bpm));
    prior=bar;
  }
  let earlierTempo;
  for(const [at,tempo] of tempos)if(tempo!==earlierTempo){
    conductor.push({at,order:3,data:[255,81,3,...bigEndian(tempo,3)]});
    earlierTempo=tempo;
  }
  // Unisons from separate strings can overlap. Use spare melodic channels so
  // a note-off for one string cannot cut the other string short.
  const channels=definition.percussion?[9]:Array.from({length:16},(_,index)=>index).filter(index=>index!==9);
  const occupied=channels.map(()=>new Int32Array(128));
  const used=new Set(),program=definition.program;
  let finish=tick(performance.beatLength);
  for(const note of performance.notes){
    const at=tick(note.beat),end=Math.max(at+1,tick(note.beat+note.duration));
    const channelIndex=definition.percussion?0:occupied.findIndex(pitches=>pitches[note.midi]<=at);
    if(channelIndex<0)throw new Error('Meer dan vijftien overlappende stemmen spelen dezelfde toon. Bewaar deze partij als MusicXML.');
    const channel=channels[channelIndex];
    if(!used.has(channel))players.push({at:0,order:0,data:[0xc0|channel,program]});
    used.add(channel);
    occupied[channelIndex][note.midi]=end;
    const velocity=Number.isFinite(note.velocity)?Math.max(1,Math.min(127,Math.round(note.velocity*127))):78;
    const expressionLabel=noteExpressionLabels(note).join(' / ');
    if(expressionLabel)players.push({at,order:0,data:midiText(expressionLabel,6)});
    players.push({at,order:2,data:[0x90|channel,note.midi,velocity]},{at:end,order:1,data:[0x80|channel,note.midi,0]});
    finish=Math.max(finish,end);
  }
  for(const stream of [conductor,players])stream.push({at:finish,order:4,data:[255,47,0]});
  return Uint8Array.from([77,84,104,100,0,0,0,6,0,1,0,2,...bigEndian(PPQ,2),...trackChunk(conductor),...trackChunk(players)]);
}
