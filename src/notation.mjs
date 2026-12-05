import { Renderer, Stave, StaveConnector, TabStave, StaveNote, TabNote, GhostNote, Voice, Formatter, Accidental, Dot, StaveTie, TabTie, Barline, Tuplet, Glyph, Beam, Stem, Articulation, Modifier, Ornament, Tremolo, GraceNote, GraceTabNote, GraceNoteGroup, ClefNote } from 'vexflow';
import { GUITAR_TUNINGS, parseChord, pitchClass, planLines, planPages, voiceChord } from './arrangement.mjs';
import { sourceAccidental, sourceSpelling } from './pitch-spelling.mjs';
import { genrePitchText, sharpWrittenScore } from './project-genre.mjs';
import { openingTonality, rockAccidentalsExplanation, rockExplicitKey, rockWrittenPitch, tonalityLabel } from './score-tonality.mjs';
import { fineLabel, isNavigationLabel, navigationLabel, toCodaLabel } from './navigation.mjs';
import {endingDisplay,endingKey,endingNumbers,hasEnding,validateEndingText} from './ending-data.mjs';
import { validateBeamMetadata } from './beam-metadata.mjs';
import { drawPhraseMarks } from './phrase-marks.mjs';
import { suggestGripFingers } from './grip-fingering.mjs';
import { noteExpressionLabels } from './note-expression.mjs';
import { scoreTempoPoints } from './tempo-model.mjs';
import {instrumentDefinition} from './instruments.mjs';
import {defaultNoteEntryPitch,percussionEntryDisplay} from './note-entry.mjs';
import {measureRhythmStatus,meterDuration,writtenMeasureRests} from './measure-rhythm.mjs';
import {scoreInWrittenPitch,writtenInterval} from './written-part.mjs';
import {sheetSizeRatio} from './sheet-sizes.mjs';
import {chordChangesOnlyEnabled,chordReminderScope,indexChordDisplay} from './chord-display.mjs';
import {usesLibraryTranscription,usesSampledLibraryReview} from './pdf-known-layouts.mjs';
import {defaultStaffClef,legacyMeasureClef,staffClefAnnotation,staffClefType,staffCount,staffMiddlePitch,showStaffClef,withStaffClefEdits} from './staff-clefs.mjs';

const EPS = 1e-6;
export const SHEET_FONTS=Object.freeze(['DM Sans','Manrope','Arial','Georgia','Times New Roman','Consolas']);
const fontFamilies=Object.freeze({
  'DM Sans':'"DM Sans Variable", Arial, sans-serif',Manrope:'"Manrope Variable", Arial, sans-serif',
  Arial:'Arial, sans-serif',Georgia:'Georgia, serif','Times New Roman':'"Times New Roman", serif',Consolas:'Consolas, monospace',
});
/** Missing font preferences retain the selected sheet style's own typography. */
export function notationFonts(settings={}) {
  const result={};
  for(const [field,family] of [['titleFont','titleFamily'],['textFont','textFamily'],['chordFont','chordFamily']]) {
    if(settings[field]===undefined)continue;
    if(!SHEET_FONTS.includes(settings[field]))throw new Error('Kies een ondersteund lettertype voor de bladmuziek.');
    result[family]=fontFamilies[settings[field]];
  }
  return result;
}
const sharpKeys = ['c','c#','d','d#','e','f','f#','g','g#','a','a#','b'];
const flatKeys = ['c','db','d','eb','e','f','gb','g','ab','a','bb','b'];
const values = ['w', 'h', 'q', '8', '16', '32', '64', '128'].flatMap((value, index) => {
  const length = 4 / 2 ** index;
  return [3,2,1,0].map(dots=>[length*(2-2**-dots),value,dots]);
});

const element = (tag, className, value) => {
  const obj = document.createElement(tag);
  if (className) obj.className = className;
  if (value !== undefined) obj.textContent = value;
  return obj;
};

const supportedTuplet = ratio => Number.isInteger(ratio?.actual) && Number.isInteger(ratio?.normal) &&
  ratio.actual >= 2 && ratio.actual <= 16 && ratio.normal >= 1 && ratio.normal <= 16 && ratio.actual !== ratio.normal;
const sameRatio = (a, b) => a?.actual === b?.actual && a?.normal === b?.normal;

export function notationInstrument(part,settings={}){
  const definition=instrumentDefinition(part,settings),requested=settings.notation??'both',tab=definition.tabCapable&&['tab','both'].includes(requested);
  return {...definition,tab,staff:requested!=='chords'&&(!tab||requested==='both'||requested==='staff'),octaveShift:definition.writtenOctaveShift??(definition.guitarCapable?12:0)};
}

/** Canonical pitches stay concert pitches. A GM sound never establishes a
 * Bb/Eb transposition; until native written-pitch support exists, say so. */
export function notationPitchDescription(part,settings={}){
  const definition=instrumentDefinition(part,settings);
  if(definition.percussion)return '';
  const written=writtenInterval(part.notationTransposition);
  if(written)return `Geschreven in ${written.name} · klinkt ${-written.semitones} halve tonen lager`;
  const octaves=definition.writtenOctaveShift/12;
  if(!octaves)return 'Concertnotatie · klinkende tonen';
  return `Noten klinken ${Math.abs(octaves)===1?'een octaaf':Math.abs(octaves)+' octaven'} ${octaves>0?'lager':'hoger'}`;
}

export function percussionWrittenPitch(note){
  const fallback=percussionEntryDisplay(note.midi),step=note.displayStep??note.unpitched?.displayStep??fallback.displayStep,octave=note.displayOctave??note.unpitched?.displayOctave??fallback.displayOctave,head=note.displayHead??fallback.displayHead;
  return `${step.toLowerCase()}/${octave}${head==='x'?'/X':''}`;
}

/** Source verification never transfers to an independently edited composition. */
export function scoreProvenance(score,settings={}) {
  const derived=score.compositionEdits?.kind==='derived-composition'||Boolean(score.noteCompositionEdits)||Boolean(score.structureCompositionEdits);
  const edited=derived||[settings.noteOverrides,settings.chordSymbolOverrides,settings.chordRootOverrides,
    settings.measureOverrides,settings.expressionOverrides,settings.voicingOverrides,settings.tempoOverrides].some(changes=>changes?.length);
  if(usesSampledLibraryReview(score))return {edited,label:'Steekproef gecontroleerd'};
  if(usesLibraryTranscription(score))return {edited,label:edited?'Bibliotheektranscriptie · bewerkt':'Bibliotheektranscriptie'};
  const label=score.recognition?.sourceVerified
    ? edited?'Bron gecontroleerd · bewerking controleren':'Melodie gecontroleerd aan de bron'
    : score.recognition?.reviewRequired?'Herkenningsconcept':'';
  return {edited,label};
}

/** A linear destination describes the ramp beginning at its previous point.
 * Keep that written start, even when the destination jumps to a different BPM. */
export function writtenTempoRamps(score) {
  const grid=score.measures??[],points=scoreTempoPoints({...score,tempo:score.tempo??90}),marks=[];
  for(let index=1;index<points.length;index++) {
    const end=points[index],start=points[index-1],target=end.beforeBpm??end.bpm;
    if(end.transition!=='linear'||Math.abs(target-start.bpm)<EPS)continue;
    let low=0,high=grid.length;
    while(low<high){const mid=(low+high)>>1;if(grid[mid].start<=start.beat+EPS)low=mid+1;else high=mid;}
    const measure=low-1,bar=grid[measure];
    if(!bar||start.beat>=bar.start+bar.length-EPS)continue;
    const offset=Math.max(0,start.beat-bar.start),kind=target>start.bpm?'accel':'rit';
    const beatLabel=String(Number((1+offset*(bar.denominator??4)/4).toFixed(3))).replace('.',',');
    marks.push({beat:start.beat,measure,kind,fromBpm:start.bpm,toBpm:target,
      label:`${kind}.${offset>EPS?` vanaf tel ${beatLabel}`:''}`});
  }
  return marks;
}

/** Index existing note objects, preserving source order and the exact segment overlap test. */
export function indexNotesByMeasure(notes,grid) {
  const overlaps=(note,measure)=>note.beat<measure.start+measure.length-EPS && note.beat+note.duration>measure.start+EPS;
  // Public callers can supply irregular grids. Retain the reference semantics there;
  // the score renderer's validated, nonoverlapping grid takes the indexed path.
  if(grid.some((measure,index)=>!Number.isFinite(measure.start)||!Number.isFinite(measure.length)||measure.length<=0 ||
      index>0&&measure.start<grid[index-1].start+grid[index-1].length) ||
      notes.some(note=>!note||!Number.isFinite(note.beat)||!Number.isFinite(note.duration)))
    return grid.map(measure=>notes.filter(note=>overlaps(note,measure)));
  const buckets=grid.map(()=>[]);
  for(const note of notes) {
    let lo=0,hi=grid.length;
    while(lo<hi) {const mid=(lo+hi)>>1;if(note.beat<grid[mid].start+grid[mid].length-EPS)hi=mid;else lo=mid+1;}
    const first=lo;
    lo=first;hi=grid.length;
    while(lo<hi) {const mid=(lo+hi)>>1;if(note.beat+note.duration>grid[mid].start+EPS)lo=mid+1;else hi=mid;}
    for(let index=first;index<lo;index++)buckets[index].push(note);
  }
  return buckets;
}

export function measureSegments(notes, measure, internalBreaks=[], {partId,measureIndex=0,staff}={}) {
  const { start, length } = measure, end = start + length;
  const active = notes.filter(note => note.beat < end - EPS && note.beat + note.duration > start + EPS);
  const points = [start, end,...internalBreaks.filter(beat=>beat>start+EPS&&beat<end-EPS)];
  for (const note of active) points.push(Math.max(start, note.beat), Math.min(end, note.beat + note.duration));
  const rests = writtenMeasureRests(measure,partId,measureIndex)
    .filter(rest=>staff===undefined||rest.staff===staff)
    .map(rest=>({...rest,end:rest.beat+rest.duration}));
  for (const rest of rests) points.push(rest.beat, rest.end);
  points.sort((a,b) => a - b);
  const times = points.filter((point, i) => !i || point - points[i - 1] > EPS);
  const segments = [];
  let approximate = false;
  for (let i = 0; i < times.length - 1; i += 1) {
    const stop = times[i + 1], pitches = active.filter(note => note.beat <= times[i] + EPS && note.beat + note.duration >= stop - EPS);
    let at = times[i];
    const rest = pitches.length ? undefined : rests.find(rest => rest.beat <= at + EPS && rest.end >= stop - EPS);
    const ratio = pitches.find(note => supportedTuplet(note.tuplet))?.tuplet ??
      (supportedTuplet(rest?.tuplet) ? rest.tuplet : undefined);
    const scale = ratio && pitches.every(note => !note.tuplet || sameRatio(note.tuplet, ratio)) ? ratio.normal / ratio.actual : 1;
    while (at < stop - EPS) {
      const remaining = (stop - at) / scale;
      let value = values.find(entry => entry[0] <= remaining + EPS);
      let advance;
      if (!value || Math.abs(remaining * 64 - Math.round(remaining * 64)) > EPS) {
        value = values.reduce((best, current) => Math.abs(current[0] - remaining) < Math.abs(best[0] - remaining) ? current : best, values[0]);
        advance = stop - at;
        approximate = true;
      } else advance = Math.min(stop - at, value[0] * scale);
      segments.push({ beat: at, end: at + advance, pitches, value: value[1], dots: value[2], ...(rest ? {rest} : {}), ...(scale !== 1 ? { ratio } : {}) });
      at += advance;
    }
  }
  return { segments, approximate };
}

const beamDepth = segment => /^\d+$/.test(segment.value) ? Math.max(0,Math.log2(Number(segment.value)/4)) : 0;

function segmentBeams(segment) {
  // Metadata belongs to one written attack, never to a fragment created while
  // laying out another voice or carrying a note across a barline.
  const declared=segment.pitches.filter(note=>Math.abs(note.beat-segment.beat)<EPS&&
    Math.abs(note.duration-(segment.end-segment.beat))<EPS&&Array.isArray(note.beams));
  if(!declared.length)return null;
  const signatures=declared.map(note=>JSON.stringify(validateBeamMetadata(note.beams)
    .map(({number,type})=>({number,type})).sort((a,b)=>a.number-b.number)));
  return signatures.every(value=>value===signatures[0])?JSON.parse(signatures[0]):[];
}

function tupletRanges(segments) {
  const ranges=[];
  for(let first=0;first<segments.length;){
    const ratio=segments[first].ratio;
    if(!ratio){first++;continue;}
    let end=first+1;
    while(end<segments.length&&end-first<ratio.actual&&sameRatio(ratio,segments[end].ratio))end++;
    ranges.push({first,last:end-1,ratio});first=end;
  }
  return ranges;
}

/** Beam groups use source declarations where present; unmarked imports use
 * the meter. The result refers only to segments of this written measure. */
export function planBeams(segments,measure) {
  const metadata=segments.map(segmentBeams),groups=[],used=new Set();
  const eligible=index=>beamDepth(segments[index])>=1&&segments[index].pitches.length>0&&!segments[index].pitches.some(note=>note.stem==='none');
  let source=[];
  for(let index=0;index<segments.length;index++){
    const segment=segments[index];
    if(!segment.pitches.length){
      if(beamDepth(segment)<1)source=[];
      continue;
    }
    const primary=metadata[index]?.find(beam=>beam.number===1)?.type;
    if(!eligible(index)||!primary){source=[];continue;}
    if(primary==='begin')source=[index];
    else if(source.length&&['continue','end'].includes(primary)){
      source.push(index);
      if(primary==='end'){
        if(source.length>=2){groups.push({indices:source,source:'source',metadata:source.map(i=>metadata[i])});for(const i of source)used.add(i);}
        source=[];
      }
    }else source=[];
  }
  const numerator=measure.numerator||4,denominator=measure.denominator||4;
  const compound=denominator>=8&&numerator%3===0;
  const unit=4/denominator;
  const span=compound?3*unit:denominator>=8?2*unit:unit;
  const tuplets=tupletRanges(segments),tupletAt=new Map();
  tuplets.forEach((group,id)=>{for(let i=group.first;i<=group.last;i++)tupletAt.set(i,id);});
  let fallback=[],previousKey;
  const flush=()=>{
    if(fallback.length>=2){
      const breaks=compound?fallback.flatMap((index,local)=>local<fallback.length-1&&
        Math.abs((segments[index].end-measure.start)/unit-Math.round((segments[index].end-measure.start)/unit))<EPS?[local]:[]):[];
      groups.push({indices:fallback,source:'meter',breakSecondaryAt:breaks});
    }
    fallback=[];previousKey=undefined;
  };
  for(let index=0;index<segments.length;index++){
    const segment=segments[index],bucket=Math.floor((segment.beat-measure.start+EPS)/span);
    const key=`${bucket}:${tupletAt.get(index)??'ordinary'}`;
    const fits=segment.end<=measure.start+(bucket+1)*span+EPS;
    if(!eligible(index)||used.has(index)||metadata[index]!==null||!fits){flush();continue;}
    if(previousKey!==undefined&&previousKey!==key)flush();
    fallback.push(index);previousKey=key;
  }
  flush();
  return groups.sort((a,b)=>a.indices[0]-b.indices[0]);
}

function sourceBeamSpans(group,segments,level) {
  const required=group.indices.map((index,local)=>({index,local})).filter(({index})=>beamDepth(segments[index])>=level);
  if(!required.length)return [];
  if(required.some(({local})=>!group.metadata[local]?.some(beam=>beam.number===level)))return null;
  const spans=[];let first;
  for(const {local} of required){
    const type=group.metadata[local].find(beam=>beam.number===level).type;
    if(type==='begin'){if(first!==undefined)return null;first=local;}
    else if(type==='continue'){if(first===undefined)return null;}
    else if(type==='end'){if(first===undefined)return null;spans.push({first,last:local});first=undefined;}
    else {if(first!==undefined)return null;spans.push({first:local,last:local,side:type==='forward hook'?1:-1});}
  }
  return first===undefined?spans:null;
}

function makeBeams(list,segments,measure,noteFactor) {
  return planBeams(segments,measure).map(group=>{
    const notes=group.indices.map(index=>list[index].symbol),beam=new Beam(notes,true);
    beam.render_options.beam_width=5*noteFactor;
    beam.render_options.partial_beam_length=10*noteFactor;
    if(group.source==='source'){
      const original=beam.getBeamLines.bind(beam);
      beam.getBeamLines=duration=>{
        const level=Math.log2(Number(duration)/4)+1;
        if(level===1)return original(duration);
        const spans=sourceBeamSpans(group,segments,level);
        if(spans===null)return original(duration);
        return spans.map(({first,last,side})=>{
          const start=notes[first].getStemX()-Stem.WIDTH/2;
          if(first!==last)return {start,end:notes[last].getStemX()-Stem.WIDTH/2};
          const neighbor=notes[first+(side>0?1:-1)]??notes[first-(side>0?1:-1)];
          const length=neighbor?Math.min(beam.render_options.partial_beam_length,Math.abs(neighbor.getStemX()-notes[first].getStemX())/2):beam.render_options.partial_beam_length;
          return {start,end:start+side*length};
        });
      };
    }else beam.breakSecondaryAt(group.breakSecondaryAt);
    return {beam,...group};
  });
}

function selectNotes(pitches, tab) {
  const seen = new Set();
  return pitches.filter(note => {
    const key = tab ? note.string : note.midi;
    if (key == null || seen.has(key) || tab && !Number.isInteger(note.fret)) return false;
    seen.add(key);
    return true;
  });
}

function endBarline(measure, next) {
  return measure.repeatEnd ? 'repeat' : measure.finalBarline ? 'final' : measure.doubleBarline ? 'double' :
    measure.endBarline ?? (next?.repeatStart || ['single','double','none'].includes(next?.beginBarline) ? 'none' : 'single');
}

function measureBarlines(measure, previous, next) {
  let begins = measure.repeatStart ? 'repeat' : measure.beginBarline ?? (previous ? 'none' : 'single');
  // Each ordinary boundary is drawn by one adjacent stave. Explicit double,
  // final and repeat markings keep their distinct musical meaning.
  if (begins === 'single' && previous && endBarline(previous,measure) !== 'none') begins = 'none';
  const ends = endBarline(measure,next);
  return { begins,ends };
}

function staveFor(measure, width, tab, first, plan, geometry, barlines = measureBarlines(measure)) {
  const left = barlines.begins === 'double' ? 4 : first || barlines.begins === 'repeat' ? 2 : 0;
  const spacing = tab ? geometry.tabSpacing ?? 1 : geometry.staffSpacing ?? 1;
  const options = { spacing_between_lines_px:(tab ? 13 : 10)*spacing,...(tab?{num_lines:plan.stringCount??6}:{}) };
  const stave = tab ? new TabStave(left, geometry.tabY, width-left,options) : new Stave(left, geometry.staffY, width-left,options);
  if(tab){if(first)stave.addClef('tab');}
  else{
    const clef=plan.clef??'treble';
    stave.setClefLines(clef);
    if((first||plan.clefChange)&&plan.visibleClef!==false)stave.addClef(clef,undefined,plan.clefAnnotation);
  }
  if (!tab && !plan.percussion && (plan.cancelSignature || first && plan.signature !== 'C')) stave.addKeySignature(plan.signature, plan.cancelSignature);
  if (plan.time) stave.addTimeSignature(`${measure.numerator || 4}/${measure.denominator || 4}`);
  if (spacing !== 1) for (const modifier of stave.getModifiers()) {
    if (modifier.getCategory() === 'Clef') {
      modifier.setWidth(modifier.getWidth()*spacing);
      const draw = modifier.draw.bind(modifier);
      modifier.draw = () => {
        const context = stave.checkContext(), x = modifier.getX(), y = stave.getYForLine(tab ? ((plan.stringCount??6)-1)/2 : ({bass:1,alto:2,tenor:1,percussion:2})[plan.clef]??3);
        const group = context.openGroup('sized-clef');
        group.setAttribute('transform',`translate(${x} ${y}) scale(${spacing}) translate(${-x} ${-y})`);
        draw();
        context.closeGroup();
      };
    } else if (modifier.getCategory() === 'KeySignature') {
      modifier.glyphFontScale *= spacing;
    } else if (modifier.getCategory() === 'TimeSignature') {
      modifier.point *= spacing;
      modifier.setTimeSig(modifier.getTimeSpec());
    }
  }
  if (barlines.begins === 'repeat') stave.setBegBarType(Barline.type.REPEAT_BEGIN);
  else if (barlines.begins === 'double') stave.getModifiers(undefined,Barline.CATEGORY)[0].setType(Barline.type.DOUBLE);
  else if (barlines.begins === 'none') stave.setBegBarType(Barline.type.NONE);
  if (barlines.ends === 'repeat') stave.setEndBarType(Barline.type.REPEAT_END);
  else if (barlines.ends === 'final') stave.setEndBarType(Barline.type.END);
  else if (barlines.ends === 'double') stave.setEndBarType(Barline.type.DOUBLE);
  else if (barlines.ends === 'none') stave.setEndBarType(Barline.type.NONE);
  stave.format();
  // Staff lines meet the next SVG at the measure edge. Keep the ending stroke
  // one pixel inside that edge so it remains visible when the SVG is printed.
  stave.getModifiers(undefined,Barline.CATEGORY)[1].setX(width-1);
  return stave;
}

const fifths = {
  Cb:-7, Gb:-6, Db:-5, Ab:-4, Eb:-3, Bb:-2, F:-1, C:0, G:1, D:2, A:3, E:4, B:5, 'F#':6, 'C#':7,
  Abm:-7, Ebm:-6, Bbm:-5, Fm:-4, Cm:-3, Gm:-2, Dm:-1, Am:0, Em:1, Bm:2, 'F#m':3, 'C#m':4, 'G#m':5, 'D#m':6, 'A#m':7,
};
const naturals = { c:0, d:2, e:4, f:5, g:7, a:9, b:11 };
export function signatureFor(score) {
  const key = String(score.key || 'C').replace('♯', '#').replace('♭', 'b');
  const modeKey = `${key}${score.mode === 'minor' && !key.endsWith('m') ? 'm' : ''}`;
  if (Object.hasOwn(fifths,modeKey)) return modeKey;
  const tonic = /^([A-G][#b]{0,2})(m?)$/.exec(modeKey);
  if (!tonic) return 'C';
  const [,name,minor] = tonic;
  const pitch = pitchClass(name);
  return Object.keys(fifths).find(signature => signature.endsWith('m') === Boolean(minor) && pitchClass(signature.replace(/m$/,'')) === pitch) || 'C';
}
function genreSignature(key,genre){
  if(genre!=='rock')return signatureFor(key);
  if(rockExplicitKey(key,genre))return 'C';
  const signature=signatureFor({...key,key:genrePitchText(key.key,genre,{syntax:true})});
  return (fifths[signature]??0)<0?'C':signature;
}

export function writtenPitch(midi, signature, octaveShift = 0, spelling) {
  const original = sourceSpelling({ midi,spelling },octaveShift);
  if (original) return `${original.step.toLowerCase()}${original.alter < 0 ? 'b'.repeat(-original.alter) : '#'.repeat(original.alter)}/${original.octave}`;
  const pitch = midi + octaveShift;
  const pc = (pitch % 12 + 12) % 12;
  const number = fifths[signature] || 0;
  const signatureLetters = (number < 0 ? 'beadgcf' : 'fcgdaeb').slice(0, Math.abs(number));
  const letter = Object.keys(naturals).find(name => (naturals[name] + (signatureLetters.includes(name) ? Math.sign(number) : 0) + 12) % 12 === pc);
  const pitchName = letter ? letter + (signatureLetters.includes(letter) ? number < 0 ? 'b' : '#' : '') : (number < 0 ? flatKeys : sharpKeys)[pc];
  const alteration = pitchName[1] === '#' ? 1 : pitchName[1] === 'b' ? -1 : 0;
  return `${pitchName}/${(pitch - naturals[pitchName[0]] - alteration) / 12 - 1}`;
}

const vexAccidentals = { 'flat-flat':'bb',flat:'b',natural:'n',sharp:'#','double-sharp':'##' };
const sharpMark = key => /#{1,2}$/.exec(key.split('/')[0])?.[0];

function staffPitch(note, signature, octaveShift, plan) {
  if (plan.percussion) return percussionWrittenPitch(note);
  const spelling = rockWrittenPitch(note.midi, plan.rockKey) ?? note.spelling;
  return writtenPitch(note.midi, signature, octaveShift - (note.sourceOctaveUp === true ? 12 : 0), spelling);
}

function planStaffClefs(part,native,grid,instrument,settings){
  const count=staffCount(part,native),events=Array.from({length:count},()=>[]);
  for(const bar of withStaffClefEdits(part,native)){
    if(bar.clef&&!bar.staffClefs?.some(change=>change.staff===1&&change.offset===0)){
      events[0].push({...legacyMeasureClef(part,bar),beat:bar.start});
    }
    for(const change of bar.staffClefs??[])events[change.staff-1].push({...change,beat:bar.start+change.offset});
  }
  const tabStaff=events.findIndex(rows=>rows.find(change=>change.beat<=EPS)?.sign==='TAB')+1;
  const active=events.map((_,index)=>index===0&&settings.clef?{staff:1,offset:0,sign:instrument.clefSign,line:instrument.clefLine}:defaultStaffClef(part,index+1,instrument));
  const positions=events.map(()=>0),displayed=[];
  for(const rows of events)rows.sort((a,b)=>a.beat-b.beat);
  const firstBeat=native[0].start;
  const editableStaff=events.map((changes,index)=>!instrument.percussion&&
    (changes.findLast(change=>change.beat<=firstBeat+EPS)??active[index]).sign!=='TAB');
  const clefOf=(clef,fallback)=>instrument.percussion?'percussion':staffClefType(clef,fallback);
  return grid.map(bar=>{
    const end=bar.start+bar.length;
    const staffFrames=events.flatMap((changes,index)=>{
      const staffNumber=index+1;
      if(count>1&&staffNumber===tabStaff)return [];
      let clef=displayed[index]?.clef??clefOf(active[index],instrument.clef);
      const update=()=>{
        const change=changes[positions[index]++];
        active[index]=change;
        clef=clefOf(change,clef);
        return {beat:change.beat,clef,annotation:staffClefAnnotation(change),visible:showStaffClef(change),selectable:editableStaff[index]&&change.sign!=='TAB'&&change.beat>firstBeat+EPS};
      };
      while(changes[positions[index]]?.beat<=bar.start+EPS)update();
      const opening=active[index],clefAnnotation=staffClefAnnotation(opening),visibleClef=showStaffClef(opening),before=displayed[index];
      const frame={staffNumber,clef,clefAnnotation,visibleClef,clefChange:Boolean(before&&(before.clef!==clef||before.clefAnnotation!==clefAnnotation||before.visibleClef!==visibleClef)),clefChanges:[]};
      if(frame.clefChange&&editableStaff[index]&&opening.sign!=='TAB'&&opening.beat>firstBeat+EPS&&Math.abs(opening.beat-bar.start)<=EPS)frame.openingClefBeat=opening.beat;
      while(changes[positions[index]]?.beat<end-EPS)frame.clefChanges.push(update());
      displayed[index]={clef,clefAnnotation:staffClefAnnotation(active[index]),visibleClef:showStaffClef(active[index])};
      return [frame];
    });
    return {staffFrames,tabStaff:tabStaff||1,sourceTab:tabStaff>0,staffCount:count};
  });
}

function engravingPlan(base,frame,notes,measure,restContext){
  if(frame.staffCount===1&&!frame.staffFrames[0]?.clefChanges.length)return {...base,...frame.staffFrames[0]};
  const {signature,cancelSignature,time,percussion,stringCount,rockKey}=base;
  const staffPlans=frame.staffFrames.map(staff=>{
    const {segments,approximate}=measureSegments(notes.filter(note=>Number(note.staff??1)===staff.staffNumber),measure,staff.clefChanges.map(change=>change.beat),{...restContext,staff:staff.staffNumber});
    return {signature,cancelSignature,time,percussion,stringCount,rockKey,...staff,segments,approximate,beams:planBeams(segments,measure)};
  });
  const tabPlan={signature,cancelSignature,time,percussion,stringCount,staffNumber:frame.tabStaff,
    segments:frame.sourceTab?measureSegments(notes.filter(note=>Number(note.staff??1)===frame.tabStaff),measure,[],{...restContext,staff:frame.tabStaff}).segments:base.segments};
  return {...base,staffPlans,tabPlan,approximate:base.approximate||staffPlans.some(staff=>staff.approximate)};
}

function notationLanes(plan,staff,tab){
  return [...(staff?(plan.staffPlans??[plan]).map(lane=>({lane,isTab:false})):[]),...(tab?[{lane:plan.tabPlan??plan,isTab:true}]:[])];
}

function addSourceGraces(symbol, chords, signature, octaveShift, plan, clef, index) {
  const durationFor = { 2:'h', 1:'q', 0.5:'8', 0.25:'16', 0.125:'32' };
  const valid = chords.slice(0, 12).filter(chord => Array.isArray(chord) && chord.length <= 6 &&
    chord.length && chord.every(note => Number.isInteger(note?.midi) && note.midi >= 0 && note.midi <= 127));
  const notes = valid.map(chord => {
    const keys = chord.map(note => staffPitch(note, signature, octaveShift, plan));
    const small = new GraceNote({ keys, duration: durationFor[chord[0].duration] ?? '8', clef, slash: chord[0].slash === true });
    for (const [head, note] of chord.entries()) {
      const accidental = plan.rockKey ? sharpMark(keys[head]) : vexAccidentals[sourceAccidental(note)];
      if (accidental) small.addModifier(new Accidental(accidental), head);
    }
    return small;
  });
  if (notes.length) symbol.addModifier(new GraceNoteGroup(notes, true), index);
}

function addGraceAtOnset(symbol, note, index, segment, { tab, signature, octaveShift, plan, clef }) {
  if (Math.abs(note.beat - segment.beat) > EPS) return;
  if (!tab && Array.isArray(note.sourceGraces) && note.sourceGraces.length) {
    addSourceGraces(symbol, note.sourceGraces, signature, octaveShift, plan, clef, index);
    return;
  }
  const grace = note.expression?.grace;
  if (!grace) return;
  const fret = note.fret + grace.midi - note.midi;
  const pitch = tab ? '' : staffPitch({ midi: grace.midi }, signature, octaveShift, plan);
  const small = tab && Number.isInteger(note.string) && Number.isInteger(fret) && fret >= 0 && fret <= 36
    ? new GraceTabNote({ duration:'8', positions:[{str:note.string,fret}] })
    : !tab ? new GraceNote({ duration:'8', clef, keys:[pitch], slash:grace.slash===true }) : null;
  if (!small) return;
  const sharp = plan.rockKey && !tab && sharpMark(pitch);
  if (sharp) small.addModifier(new Accidental(sharp), 0);
  const group = new GraceNoteGroup([small], true);
  if (tab) { group.preFormat(); group.setWidth(group.getWidth()+8); }
  symbol.addModifier(group,index);
}

function makeVoice(stave, measure, tab, signature, octaveShift, segments, tabRests = false, sizes = {},plan={},editable=false) {
  const noteFactor = sizes.noteFactor ?? 1, fretFactor = sizes.fretFactor ?? 1;
  let currentClef=plan.clef??'treble',changeIndex=0;
  const list = segments.map(segment => {
    const changes=[];
    while(!tab&&plan.clefChanges?.[changeIndex]?.beat<=segment.beat+EPS){
      const change=plan.clefChanges[changeIndex++];currentClef=change.clef;
      if(change.visible){
        const symbol=new ClefNote(change.clef,'small',change.annotation).setStave(stave),draw=symbol.draw.bind(symbol);
        symbol.draw=()=>{
          const context=symbol.checkContext(),group=context.openGroup('staff-clef-change');
          group.dataset.clefChange=change.clef;group.dataset.beat=change.beat;
          if(editable&&change.selectable)markEditableClef(group,plan.staffNumber,change.beat,measure);
          draw();context.closeGroup();
        };
        changes.push(symbol);
      }
    }
    const notes = selectNotes(segment.pitches, tab);
    const duration = { duration: segment.value, dots: segment.dots };
    const keys = tab ? [] : notes.map(note => {
      const techniques = note.expression?.techniques ?? [];
      const head = techniques.some(mark=>['dead-note','muted'].includes(mark)) ? '/X' :
        techniques.some(mark=>mark.includes('harmonic')) ? '/D' : '';
      return staffPitch(note, signature, octaveShift, plan) + (plan.percussion?'':head);
    });
    const positions = notes.map(note => ({ str: note.string, fret: note.expression?.techniques?.some(mark=>['dead-note','muted'].includes(mark)) ? 'x' : note.fret }));
    const explicitStem=notes.find(note=>['up','down','none'].includes(note.stem))?.stem;
    const visibleRest = Boolean(segment.rest) && (!tab || tabRests);
    const symbol = !tab && segment.pitches.length || visibleRest ? new StaveNote({ ...duration,glyph_font_scale:39*noteFactor,
      clef:tab?'treble':currentClef,keys:keys.length ? keys : [tab?'b/5':staffMiddlePitch(currentClef).join('/').toLowerCase()],type:keys.length ? 'n' : 'r',auto_stem:!explicitStem,...(explicitStem&&explicitStem!=='none'?{stem_direction:explicitStem==='up'?Stem.UP:Stem.DOWN}:{}) }) :
      !segment.pitches.length ? new GhostNote(duration) : new TabNote({ ...duration, positions: positions.length ? positions : [{ str: 3, fret: '?' }] }, explicitStem!=='none');
    if (symbol instanceof TabNote && fretFactor !== 1) {
      symbol.render_options.scale = fretFactor;
      symbol.render_options.font = symbol.render_options.font.replace(/^[\d.]+/,String(10*fretFactor));
      symbol.updateWidth();
    }
    if (symbol instanceof StaveNote && noteFactor !== 1) symbol.setStemLength(35*noteFactor);
    if(explicitStem&&(symbol instanceof StaveNote||symbol instanceof TabNote)){
      if(explicitStem==='none'&&symbol instanceof StaveNote){symbol.setStemStyle({strokeStyle:'transparent',fillStyle:'transparent'});symbol.setFlagStyle({strokeStyle:'transparent',fillStyle:'transparent'});}
      else if(explicitStem!=='none')symbol.setStemDirection(explicitStem==='up'?Stem.UP:Stem.DOWN);
    }
    if (segment.dots && !(symbol instanceof GhostNote)) {
      for(let dot=0;dot<segment.dots;dot++)Dot.buildAndAttach([symbol], { all:symbol instanceof StaveNote });
      for (const dot of symbol.getModifiersByType(Dot.CATEGORY)) {
        dot.radius *= noteFactor;
        dot.setWidth(dot.getWidth()*noteFactor);
      }
    }
    symbol.setStave(stave);
    if(symbol instanceof StaveNote && notes.length) {
      const attached = new Set();
      notes.forEach((note,index)=>{
        if(Math.abs(note.beat-segment.beat) > EPS) return;
        for(const mark of note.expression?.articulations ?? []) {
          const types = {accent:['a>'],staccato:['a.'],tenuto:['a-'],marcato:['a^'],staccatissimo:['av'],portato:['a.','a-'],spiccato:['a.'],fermata:['a@a']}[mark]??[];
          for(const type of types){if(attached.has(type))continue;symbol.addModifier(new Articulation(type).setPosition(Modifier.Position.ABOVE),index);attached.add(type);}
          const jazz={scoop:'scoop',doit:'doit',falloff:'fall'}[mark];
          if(jazz&&!attached.has(jazz)){symbol.addModifier(new Ornament(jazz),index);attached.add(jazz);}
        }
        for(const ornament of note.expression?.ornaments??[]){
          const kind={trill:'tr',turn:'turn','inverted-turn':'turn_inverted','delayed-turn':'turn',mordent:'mordent_inverted','inverted-mordent':'mordent'}[ornament];
          if(!kind||attached.has('ornament:'+ornament))continue;
          const mark=new Ornament(kind);if(ornament==='delayed-turn')mark.setDelayed(true);symbol.addModifier(mark,index);attached.add('ornament:'+ornament);
        }
        const strokes=note.expression?.tremolo?.strokes??(note.expression?.techniques?.some(mark=>['tremolo','tremolo-picking'].includes(mark))?3:0);
        if(strokes&&!attached.has('tremolo')){symbol.addModifier(new Tremolo(strokes),index);attached.add('tremolo');}
      });
    }
    if(notes.length&&!(symbol instanceof GhostNote))notes.forEach((note,index)=>
      addGraceAtOnset(symbol,note,index,segment,{tab,signature,octaveShift,plan,clef:currentClef}));
    return { symbol, notes, ...segment,clef:currentClef,changes };
  });
  const tuplets = [];
  for (const {first,last,ratio} of tupletRanges(list)) {
    const members = list.slice(first,last+1).map(entry => entry.symbol);
    new Tuplet(members, { num_notes: ratio.actual, notes_occupied: ratio.normal });
    tuplets.push({ first,last,ratio });
  }
  const voice = new Voice({ num_beats: measure.numerator || 4, beat_value: measure.denominator || 4 }).setMode(Voice.Mode.SOFT);
  voice.addTickables(list.flatMap(entry=>[...entry.changes,entry.symbol]));
  const beams=makeBeams(list,segments,measure,noteFactor);
  if (!tab && !plan.percussion) {
    Accidental.applyAccidentals([voice], signature);
    for (const { symbol,notes,beat } of list) for (const [index,note] of notes.entries()) {
      const accidental = plan.rockKey ? sharpMark(symbol.getKeys()[index]) : vexAccidentals[sourceAccidental(note)];
      if (accidental && Math.abs(note.beat-beat) < EPS && !symbol.getModifiersByType(Accidental.CATEGORY).some(modifier => modifier.getIndex() === index)) {
        symbol.addModifier(new Accidental(accidental),index);
      }
    }
    if (noteFactor !== 1) for (const {symbol} of list) for (const accidental of symbol.getModifiersByType(Accidental.CATEGORY)) {
      accidental.render_options.font_scale *= noteFactor;
      accidental.reset();
    }
  }
  return { list, voice, tab, stave, tuplets, beams };
}

function alignVoices(voices) {
  const start = Math.max(...voices.map(entry => entry.stave.getNoteStartX()));
  const end = Math.min(...voices.map(entry => entry.stave.getNoteEndX()));
  const formatter = new Formatter();
  for (const entry of voices) {
    entry.stave.setNoteStartX(start);
    formatter.joinVoices([entry.voice]);
  }
  return { start, end, formatter, tickables:voices.map(entry => entry.voice) };
}

function drawTie(current, before, after, context, boundary) {
  if (!before || !after) return;
  const first_indices = [], last_indices = [];
  before.notes.forEach((note, index) => {
    const match = after.notes.findIndex(next => (next === note || note.tieStart && next.tieEnd && note.midi === next.midi) &&
      (!current.tab || note.string === next.string && note.fret === next.fret));
    if (match >= 0) { first_indices.push(index); last_indices.push(match); }
  });
  if (!first_indices.length) return;
  const group = context.openGroup('gc-tie');
  group.dataset.tie = boundary || 'within';
  group.dataset.pitchCount = first_indices.length;
  new (current.tab ? TabTie : StaveTie)({ first_note: before.symbol, last_note: after.symbol, first_indices, last_indices }).setContext(context).draw();
  context.closeGroup();
}

const svgNode = (tag, attrs, value) => {
  const node = document.createElementNS('http://www.w3.org/2000/svg',tag);
  for (const [key, attr] of Object.entries(attrs)) node.setAttribute(key, String(attr));
  if (value !== undefined) node.textContent = value;
  return node;
};

function drawTuplets(svg, group, width, bottom, scale = 1) {
  for (const { first, last, ratio } of group.tuplets) {
    const x1 = group.list[first].symbol.getAbsoluteX() - 5;
    const x2 = Math.min(width - 2, group.list[last].symbol.getAbsoluteX() + (first === last ? 20 : 12));
    const y = bottom - Math.max(8,8*scale);
    const label = ratio.actual === 3 && ratio.normal === 2 ? '3' : `${ratio.actual}:${ratio.normal}`;
    const center = (x1 + x2) / 2, half = (3 + label.length * 3)*scale;
    const marker = svgNode('g', { 'data-tuplet':`${ratio.actual}:${ratio.normal}`,'data-size':'noteSize', fill:'currentColor', stroke:'none' });
    marker.append(svgNode('path', { d:`M${x1},${y - 4}v4H${Math.max(x1, center - half)}M${Math.min(x2, center + half)},${y}H${x2}v-4`, fill:'none', stroke:'currentColor' }),
      svgNode('text', { x:center, y:y+3*scale, 'font-family':'system-ui', 'font-size':10*scale, 'text-anchor':'middle' },label));
    svg.append(marker);
  }
}

function drawSourceOctaves(svg, list, width) {
  let first = -1;
  for (let index = 0; index <= list.length; index++) {
    const active = list[index]?.notes.some(note => note.sourceOctaveUp === true);
    if (active && first < 0) first = index;
    if (active || first < 0) continue;
    const x = list[first].symbol.getAbsoluteX() - 3;
    const end = Math.min(width - 1, list[index - 1].symbol.getAbsoluteX() + 12);
    const group = svgNode('g', { 'data-source-octave': '8va', fill:'currentColor' });
    group.append(svgNode('text', { x, y:11, 'font-size':11, 'font-family':'system-ui' }, '8va'));
    if (end > x + 23) group.append(svgNode('path', { d:`M${x + 20},7H${end}v5`, fill:'none', stroke:'currentColor', 'stroke-dasharray':'3 2' }));
    svg.append(group);
    first = -1;
  }
}

function markEntryTarget(target,{kind,beat,duration,staff=1,voice='1',string,noteId,midi,midY,stepY,clef}){
  Object.assign(target.dataset,{entryKind:kind,entryBeat:String(beat),entryDuration:String(duration),entryStaff:String(staff),entryVoice:String(voice)});
  for(const [key,value]of Object.entries({entryString:string,entryNoteId:noteId,entryMidi:midi,entryMidY:midY,entryStepY:stepY,entryClef:clef}))if(value!==undefined)target.dataset[key]=String(value);
}

export function noteEntrySlots(segments,measure,unit=1){
  if(!Number.isFinite(unit)||unit<1/128||unit>256)throw Error('Kies een geldige tijdstap voor noteninvoer.');
  const times=new Set([measure.start,measure.start+measure.length]);
  for(let at=measure.start;at<measure.start+measure.length-EPS;at+=unit)times.add(Number(at.toFixed(9)));
  for(const segment of segments){times.add(segment.beat);times.add(segment.end);}
  const ordered=[...times].filter(n=>n>=measure.start-EPS&&n<=measure.start+measure.length+EPS).sort((a,b)=>a-b);
  return ordered.slice(0,-1).map((beat,index)=>({beat,duration:ordered[index+1]-beat}));
}

function markEntrySlots(svg,current,measure,width,height,entryContext,plan){
  const {stave,list,tab}=current,kind=tab?'tab':'staff',midY=stave.getYForLine(tab?0:2),stepY=stave.getSpacingBetweenLines()/(tab?1:2),strings=tab?plan.stringCount:1,tuning=instrumentDefinition(entryContext.part,entryContext.settings).tuning;
  const left=stave.getNoteStartX()+5,right=stave.getNoteEndX()-5;
  const anchors=[{beat:measure.start,x:left},...list.filter(entry=>entry.notes.length||entry.rest).map(entry=>({beat:entry.beat,x:entry.symbol.getAbsoluteX()})),{beat:measure.start+measure.length,x:right}].sort((a,b)=>a.beat-b.beat);
  const xFor=beat=>{
    const before=anchors.findLast(a=>a.beat<=beat+EPS)??anchors[0],after=anchors.find(a=>a.beat>beat+EPS)??anchors.at(-1);
    return before===after||nearBeat(before.beat,after.beat)?before.x:before.x+(after.x-before.x)*(beat-before.beat)/(after.beat-before.beat);
  };
  const slots=noteEntrySlots(list,measure,4/(measure.denominator??4)),group=svgNode('g',{'data-entry-grid':kind,'data-screen-only':'true'}),surface=[],pitches=new Map();
  const voice=String(list.find(entry=>entry.notes.length)?.notes[0].voice??'1');
  for(const [index,slot]of slots.entries()){
    const x1=index?Math.max(left,(xFor(slots[index-1].beat)+xFor(slot.beat))/2):left,x2=index+1<slots.length?Math.max(x1+5,(xFor(slot.beat)+xFor(slots[index+1].beat))/2):right;
    const clef=list.findLast(entry=>entry.beat<=slot.beat+EPS)?.clef??plan.clef;
    if(!pitches.has(clef))pitches.set(clef,defaultNoteEntryPitch({...entryContext,entryClef:clef},measure.start).midi);
    const meta={kind,...slot,staff:plan.staffNumber??1,voice,midi:pitches.get(clef),midY,stepY,clef};surface.push({...meta,x1,x2});
    for(let string=1;string<=strings;string++){
      const y=tab?stave.getYForLine(string-1):midY,half=tab?stepY/2:stave.getSpacingBetweenLines()*3;
      const tel=Number((1+(slot.beat-measure.start)*(measure.denominator??4)/4).toFixed(3));
      const rect=svgNode('rect',{x:x1,y:y-half,width:Math.max(5,x2-x1),height:2*half,fill:'transparent',stroke:'none','pointer-events':'all',role:'button',tabindex:index===0&&string===1?'0':'-1','aria-label':tab?`TAB-invoer · tel ${tel} · snaar ${string}`:`Noot invoeren · tel ${tel}`});
      markEntryTarget(rect,{...meta,...(tab?{string,midi:tuning[plan.stringCount-string]+(entryContext.part.capo??0)}:{})});group.append(rect);
    }
  }
  svg.insertBefore(group,svg.firstChild);svg.dataset.entrySurface=kind;svg.dataset.entrySlots=JSON.stringify(surface);svg.dataset.entryStringCount=String(strings);svg.dataset.entryMidY=String(midY);svg.dataset.entryStepY=String(stepY);svg.dataset.entryClef=plan.clef;
  if(!svg.hasAttribute('viewBox'))svg.setAttribute('viewBox',`0 0 ${width} ${height}`);
}
const nearBeat=(a,b)=>Math.abs(a-b)<EPS;

function gapEdges(symbol){
  const {glyphWidth,notePx,modLeftPx,modRightPx,leftDisplacedHeadPx,rightDisplacedHeadPx}=symbol.getMetrics();
  const x=symbol.getAbsoluteX();
  return {
    left:x-Math.max(0,modLeftPx)-leftDisplacedHeadPx,
    right:x+Math.max(glyphWidth,notePx)+Math.max(0,modRightPx)+rightDisplacedHeadPx,
  };
}

function markInsertionGaps(svg,{stave,list,tab,lane},measure){
  const kind=tab?'tab':'staff',lastLine=tab?lane.stringCount-1:4,space=stave.getSpacingBetweenLines();
  const y=stave.getYForLine(0)-space*.65,bottom=stave.getYForLine(lastLine)+space*.65;
  for(const [index,entry]of list.entries()){
    const previous=list[index-1],onset=entry.notes.find(note=>nearBeat(note.beat,entry.beat));
    if(!onset||!previous?.notes.length)continue;
    const left=gapEdges(previous.symbol).right,right=gapEdges(entry.symbol).left;
    const padding=2,hitWidth=Math.min(18,right-left-padding*2);
    if(hitWidth<3)continue;
    const x=(left+right)/2,tel=Number((1+(entry.beat-measure.start)*measure.denominator/4).toFixed(7));
    const label=`Noot invoegen vóór tel ${tel}`;
    const group=svgNode('g',{'data-note-insert-gap':'','data-screen-only':'true'});
    group.append(
      svgNode('rect',{
        x:x-hitWidth/2,y,width:hitWidth,height:bottom-y,fill:'transparent',stroke:'none','pointer-events':'all',
        role:'button',tabindex:'0','aria-label':label,'aria-expanded':'false',
        'data-note-insert-before':entry.beat,'data-note-insert-staff':lane.staffNumber??1,
        'data-note-insert-voice':onset.voice??'1','data-note-insert-kind':kind,'data-note-insert-clef':entry.clef,
      }),
      svgNode('line',{x1:x,x2:x,y1:y,y2:bottom,class:'note-insert-caret','aria-hidden':'true','pointer-events':'none'}),
    );
    svg.append(group);
  }
}

function markRenderedNotes(svg, list, tablature, editable, selectable) {
  for (const { notes, symbol,beat,end,clef } of list) {
    if (!notes.some(note => note.editId)) continue;
    const tabChildren = tablature ? svg.getElementById(`vf-${symbol.getAttribute('id')}`)?.children : null;
    for (const [index, note] of notes.entries()) {
      if (!note.editId) continue;
      // VexFlow paints each TAB position as an erasing rectangle followed by
      // the fret number or the muted-note glyph, before drawing the stems.
      const target = tablature ? tabChildren?.[index*2+1] : svg.getElementById(`vf-${symbol.noteHeads[index]?.getAttribute('id')}`);
      if (!target || tablature && (tabChildren[index*2]?.localName !== 'rect' || !['text','path'].includes(target.localName))) continue;
      if (!selectable) {target.dataset.renderNoteId=note.editId;continue;}
      target.dataset.noteId = note.editId;
      if(editable)markEntryTarget(target,{kind:tablature?'tab':'staff',beat,duration:end-beat,noteId:note.editId,midi:note.midi,staff:note.staff??1,voice:note.voice??'1',clef,...(tablature?{string:note.string}:{})});
      target.setAttribute('role','button');
      target.setAttribute('tabindex','0');
      const label=tablature?`snaar ${note.string}, fret ${note.fret}`:symbol.getKeys()[index].replace('/',' ');
      target.setAttribute('aria-label',`Noot ${editable?'bewerken':'selecteren'} · ${label}`);
    }
  }
}

function markWrittenRests(svg,list,measure,editable){
  const seen=new Set();
  for(const {rest,symbol} of list){
    if(!rest||!(symbol instanceof StaveNote))continue;
    const target=svg.getElementById(`vf-${symbol.getAttribute('id')}`);
    if(!target)continue;
    target.dataset.writtenRest='true';
    if(!editable)continue;
    Object.assign(target.dataset,{restId:rest.id,restDuration:String(rest.duration),entryBeat:String(rest.beat),
      entryStaff:String(rest.staff),entryVoice:rest.voice});
    target.setAttribute('role','button');target.setAttribute('tabindex',seen.has(rest.id)?'-1':'0');
    target.setAttribute('aria-pressed','false');
    target.setAttribute('aria-label',`Rust · ${meterDuration(rest.duration,measure)}`);
    seen.add(rest.id);
  }
}

function markEditableClef(glyph,staff,beat,measure){
  const tel=Number((1+(beat-measure.start)*measure.denominator/4).toFixed(7));
  const label=`Sleutelwissel · balk ${staff} · tel ${tel}`;
  glyph.dataset.selectClef='';glyph.dataset.clefStaff=staff;glyph.dataset.clefBeat=beat;
  glyph.setAttribute('role','button');glyph.setAttribute('tabindex','0');
  glyph.setAttribute('aria-label',label);glyph.setAttribute('aria-pressed','false');glyph.setAttribute('aria-keyshortcuts','Delete');
  glyph.append(svgNode('title',{},`${label} · Delete om te verwijderen`));
}

function makeMeasureVoices(holder, measure, width, plan, geometry, opts) {
  const { staff, tab, first, octaveShift, aboveTab, engravingScale, sizes, theme, barlines } = opts;
  const logicalWidth = width / engravingScale;
  const voices = [];
  for (const {lane,isTab:tablature} of notationLanes(plan,staff,tab)) {
    if (tablature && aboveTab) holder.append(opts.harmony);
    const engraving = element('div',tablature ? 'engraving tab' : 'engraving staff');
    engraving.dataset.size = tablature ? 'tabHeight' : 'staffHeight';
    engraving.dataset.staffNumber=lane.staffNumber??1;
    if(!tablature)engraving.dataset.staffClef=lane.clef;
    holder.append(engraving);
    const renderer = new Renderer(engraving,Renderer.Backends.SVG);
    const laneGeometry=tablature?geometry:geometry.staffGeometry?.get(lane.staffNumber)??geometry;
    const height = tablature ? geometry.tabHeight : laneGeometry.staffHeight;
    renderer.resize(logicalWidth,height);
    const context = renderer.getContext();
    if (theme.colorMusic) context.setFillStyle(theme.ink).setStrokeStyle(theme.ink);
    const stave = staveFor(measure,logicalWidth,tablature,first,lane,laneGeometry,barlines);
    if (theme.colorMusic) stave.setStyle({ strokeStyle:theme.staffInk, lineWidth:theme.staffThickness });
    stave.setContext(context).draw();
    if(opts.editable===true&&!tablature&&Number.isFinite(lane.openingClefBeat)){
      const glyph=engraving.querySelector('.vf-clef');
      if(glyph)markEditableClef(glyph,lane.staffNumber,lane.openingClefBeat,measure);
    }
    for (const [index,group] of [...engraving.querySelectorAll('.vf-stavebarline')].entries()) {
      group.dataset.barlinePosition = index === 0 ? 'begin' : 'end';
      group.dataset.barlineType = index === 0 ? barlines.begins : barlines.ends;
      if (group.dataset.barlineType === 'repeat') {
        for (const dot of group.querySelectorAll('path')) {
          if (dot.getAttribute('d')?.includes('A')) dot.dataset.repeatDot = 'true';
        }
      }
    }
    voices.push({ ...makeVoice(stave,measure,tablature,lane.signature,octaveShift,lane.segments,tablature && !staff,sizes,lane,opts.editable===true), context, engraving, height,lane });
  }
  return voices;
}

function engraveMeasureVoices(voices, measure, width, plan, opts) {
  const { tab, previousPlan, nextPlan, engravingScale, sizes, editable } = opts;
  const selectable=editable===true||opts.selectable===true;
  const logicalWidth = width / engravingScale;
  for (const current of voices) {
    const { context, stave, voice, list, engraving,lane } = current;
    voice.draw(context,stave);
    for(const {beam,indices,source} of current.beams){
      const group=context.openGroup('gc-beam');group.dataset.beamSource=source;group.dataset.beamSegments=indices.join(',');
      beam.setContext(context).draw();context.closeGroup();
    }
    const svg = engraving.querySelector('svg');
    svg.style.width = `${width}px`;
    svg.style.height = `${current.height * engravingScale}px`;
    svg.dataset.noteScale = sizes.noteFactor*engravingScale;
    svg.dataset.lineSpacing = stave.getSpacingBetweenLines()*engravingScale;
    svg.dataset.staffInk = stave.getStyle().strokeStyle;
    svg.dataset.rhythmicPositions = JSON.stringify(list.map(entry => ({ beat:entry.beat,x:entry.symbol.getAbsoluteX(),duration:entry.end-entry.beat,
      notes:entry.notes.map(note => current.tab ? [note.string,note.fret] : note.midi),beamed:entry.symbol.hasBeam(),
      flag:entry.symbol instanceof GhostNote?false:entry.symbol instanceof StaveNote?entry.symbol.shouldDrawFlag():Boolean(entry.symbol.getGlyphProps().flag&&!entry.symbol.hasBeam()),
       ...(!current.tab && entry.notes.length ? { clef:entry.clef,written:entry.symbol.getKeys(),accidentals:entry.symbol.getModifiersByType(Accidental.CATEGORY).map(modifier=>modifier.type) } : {}) })));
    const matchingLane=other=>current.tab?other?.tabPlan??other:other?.staffPlans?.find(row=>row.staffNumber===lane.staffNumber)??other;
    const previous=matchingLane(previousPlan)?.segments.at(-1),next=matchingLane(nextPlan)?.segments[0];
    if (previous && Math.abs(previous.end - measure.start) < EPS) drawTie(current,{ notes:selectNotes(previous.pitches,current.tab) },list[0],context,'in');
    for (let i = 1; i < list.length; i++) drawTie(current,list[i - 1],list[i],context);
    if (next && Math.abs(next.beat - (measure.start + measure.length)) < EPS) drawTie(current,list.at(-1),{ notes:selectNotes(next.pitches,current.tab) },context,'out');
    drawPhraseMarks({svg,current,list,measure,width:logicalWidth});
    if (!current.tab) drawSourceOctaves(svg,list,logicalWidth);
    if (current.tab || !tab) drawTuplets(svg,current,logicalWidth,current.height,sizes.noteFactor);
    for (const note of svg.querySelectorAll('.vf-stavenote')) note.dataset.size = 'noteSize';
    for (const digit of svg.querySelectorAll('.vf-tabnote > text')) digit.dataset.size = 'tabNumberSize';
    markRenderedNotes(svg,list,current.tab,editable===true,selectable);
    markWrittenRests(svg,list,measure,selectable);
    if(editable===true){
      markEntrySlots(svg,current,measure,logicalWidth,current.height,opts.entryContext,lane);
      markInsertionGaps(svg,current,measure);
    }
  }
}

function rhythmicAnchors(voices, measure, {start,end}, scale) {
  const attacks = voices.flatMap(({list})=>list).map(entry => ({ beat:entry.beat, x:entry.symbol.getAbsoluteX() }));
  attacks.sort((a,b)=>a.beat-b.beat);
  if (!attacks.length || !nearBeat(attacks[0].beat,measure.start)) attacks.unshift({beat:measure.start,x:start});
  const last = attacks.at(-1);
  attacks.push({ beat:measure.start + measure.length, x:Math.max(last?.x || start,end - 8) });
  return attacks.filter(({beat},index)=>!index||!nearBeat(beat,attacks[index-1].beat)).map(({beat,x})=>({beat,x:x*scale}));
}

function drawGrandStaffBrace(voices, scale, theme) {
  const staves=voices.filter(lane=>!lane.tab);
  if(staves.length!==2)return;
  const [upper,lower]=staves;
  const gutter=24,width=gutter+Math.max(upper.stave.getX(),lower.stave.getX())+2;
  const box=lane=>lane.engraving.firstElementChild.viewBox.baseVal;
  const upperBox=box(upper),lowerBox=box(lower);
  const upperHeight=upperBox.height||upper.height,lowerHeight=lowerBox.height||lower.height;
  const position=(lane,y)=>new Stave(lane.stave.getX()+gutter,y,1,{
    spacing_between_lines_px:lane.stave.getSpacingBetweenLines(),
  });
  const first=position(upper,upper.stave.getY()-upperBox.y);
  const last=position(lower,upperHeight+lower.stave.getY()-lowerBox.y);
  const overlay=element('div','grand-staff-brace');
  overlay.setAttribute('aria-hidden','true');
  overlay.style.cssText=`position:absolute;pointer-events:none;left:${-gutter*scale}px;top:0;width:${width*scale}px;height:${(upperHeight+lowerHeight)*scale}px`;
  upper.engraving.style.position='relative';
  upper.engraving.append(overlay);
  const renderer=new Renderer(overlay,Renderer.Backends.SVG);
  renderer.resize(width,upperHeight+lowerHeight);
  const context=renderer.getContext();
  if(theme.colorMusic)context.setFillStyle(theme.staffInk).setStrokeStyle(theme.staffInk);
  new StaveConnector(first,last).setContext(context).setType('brace').draw();
  new StaveConnector(first,last).setContext(context).setType('singleLeft').draw();
  const svg=overlay.firstElementChild;
  svg.style.width='100%';
  svg.style.height='100%';
}

function drawMeasure(holder, measure, width, plan, geometry, opts) {
  const voices=makeMeasureVoices(holder,measure,width,plan,geometry,opts);
  const format=alignVoices(voices);
  format.formatter.format(format.tickables,Math.max(16,format.end-format.start-15));
  engraveMeasureVoices(voices,measure,width,plan,opts);
  if(opts.first&&opts.piano)drawGrandStaffBrace(voices,opts.engravingScale,opts.theme);
  // Keep the existing chord-label anchors when the tab lane is present.
  return rhythmicAnchors(opts.tab?voices.slice(-1):voices,measure,format,opts.engravingScale);
}

const techniques = { slide:'gl.', bend:'bend', 'hammer-on':'H', 'pull-off':'P', harmonic:'harm.', vibrato:'vib.', 'palm-mute':'P.M.', muted:'x' };
export function techniqueMarks(segments,{staff=false}={}) {
  return segments.flatMap(({ beat,pitches }) => {
    const seen = new Set();
    const labels = pitches.flatMap(note => {
      if(Math.abs(note.beat - beat) > EPS) return [];
      const kind = typeof note.technique === 'string' ? note.technique : note.technique?.kind;
      const expressionLabels=noteExpressionLabels(note);
      if(staff){
        // Engraved symbols carry these meanings already. Do not repeat every
        // accent, ornament or grace note as prose beneath the complete system.
        const rendered={...note.expression};
        rendered.articulations=(rendered.articulations??[]).filter(mark=>!['accent','staccato','tenuto','marcato','staccatissimo','portato','spiccato','fermata','scoop','doit','falloff'].includes(mark));
        rendered.ornaments=(rendered.ornaments??[]).filter(mark=>!['trill','turn','inverted-turn','delayed-turn','mordent','inverted-mordent'].includes(mark));
        rendered.techniques=(rendered.techniques??[]).filter(mark=>!['tremolo','tremolo-picking'].includes(mark));
        delete rendered.tremolo;delete rendered.grace;
        expressionLabels.splice(0,expressionLabels.length,...noteExpressionLabels({...note,expression:rendered}));
      }
      const labels = [...(kind ? [techniques[kind] || String(kind).slice(0,24)] : []),...expressionLabels];
      return labels.filter(label=>{if(seen.has(label))return false;seen.add(label);return true;});
    });
    return labels.length ? [{ beat,label:labels.join(' / ') }] : [];
  });
}

const textWidth = (context, value, font) => {
  context.font = font;
  return Math.ceil(context.measureText(value).width);
};
const chordFont = (scale, theme) => `${theme.chordStyle || 'normal'} ${theme.chordWeight} ${13 * scale}px ${theme.chordFamily}`;
const techFont = (scale,theme={}) => `650 ${10 * scale}px ${theme.textFamily??'"DM Sans Variable", system-ui'}`;
const spacingWidth = marks => (marks || []).reduce((width,item) => width + item.width + 3, 5);

function inkGeometry(plans, octaveShift, staff, tab, sizes = {}) {
  const lanes=staff?plans[0]?.staffPlans:undefined;
  if(lanes?.length>1){
    const base=laneInkGeometry(plans.map(plan=>plan.tabPlan??plan),octaveShift,false,tab,sizes),staffGeometry=new Map();
    for(const [index,lane] of lanes.entries())staffGeometry.set(lane.staffNumber,laneInkGeometry(plans.map(plan=>plan.staffPlans[index]),octaveShift,true,false,sizes));
    return {...base,staffGeometry,staffHeight:[...staffGeometry.values()].reduce((sum,geometry)=>sum+geometry.staffHeight,0)};
  }
  const staffPlans=lanes?.length?plans.map(plan=>plan.staffPlans[0]):plans;
  return laneInkGeometry(staffPlans,octaveShift,staff,tab,sizes);
}

function laneInkGeometry(plans, octaveShift, staff, tab, sizes) {
  const staffSpacing = sizes.staffSpacing ?? 1, tabSpacing = sizes.tabSpacing ?? 1;
  const glyphGrowth = Math.max(0,(sizes.noteFactor ?? 1)-1);
  // A tightly spaced staff still needs space for full-sized stems and flags.
  const staffOverhang = Math.max(0,.5*(sizes.noteFactor ?? 1)-staffSpacing);
  let high = 5, low = 1;
  if (staff) for (const plan of plans) for (const segment of plan.segments) for (const note of segment.pitches) {
    const [spelling,octave] = staffPitch(note,plan.signature,octaveShift,plan).split('/');
    const clef=plan.clefChanges?.findLast(change=>change.beat<=segment.beat+EPS)?.clef??plan.clef;
    const [middle,octaveAtMiddle]=staffMiddlePitch(clef),bottom=octaveAtMiddle*7+'CDEFGAB'.indexOf(middle)-4;
    const line = 1 + (Number(octave)*7+'cdefgab'.indexOf(spelling[0])-bottom)/2;
    high = Math.max(high,line);
    low = Math.min(low,line);
  }
  let articulationPadding = 0;
  for(const plan of plans)for(const segment of plan.segments)for(const note of segment.pitches)
    articulationPadding=Math.max(articulationPadding,(note.expression?.articulations??[]).filter(mark=>mark!=='let-ring').length*12+(note.expression?.ornaments?.length??0)*14+(note.expression?.grace?10:0));
  const octavePadding = plans.some(plan => plan.segments.some(segment => segment.pitches.some(note => note.sourceOctaveUp === true))) ? 15 : 0;
  const staffY = -7 + Math.max(0,high - 6)*10*staffSpacing + Math.max(0,1-staffSpacing)*40 + 36*glyphGrowth + 42*staffOverhang + articulationPadding + octavePadding;
  const stemPadding = { 32:9,64:13,128:22 };
  let tabPadding = 0;
  if (tab) for (const plan of plans) for (const segment of plan.segments) {
    if (segment.pitches.length || !staff) tabPadding = Math.max(tabPadding,stemPadding[segment.value] || 0);
  }
  const extraTuplet = plans.some(plan => plan.segments.some(segment => segment.ratio)) ? 14*Math.max(1,sizes.noteFactor ?? 1) : 0;
  const beamPadding = plans.some(plan=>plan.beams?.length) ? 12*Math.max(1,sizes.noteFactor ?? 1) : 0;
  const tabY = -7 + tabPadding + Math.max(0,1-tabSpacing)*52 + 10*Math.max(0,(sizes.fretFactor ?? 1)-1);
  return { staffY,staffSpacing,tabSpacing,
    staffHeight:staff ? staffY + 90*staffSpacing + 12 + Math.max(0,1-low)*10*staffSpacing + 36*glyphGrowth + 22*staffOverhang + beamPadding + (tab ? 0 : extraTuplet) : 0,
    tabY,tabHeight:tab ? tabY + (117+((sizes.stringCount??6)-6)*13)*tabSpacing + 13 + extraTuplet + 10*Math.max(0,(sizes.fretFactor ?? 1)-1) : 0 };
}

function minimumWidths(measure, plan, octaveShift, staff, tab, sizes = {}) {
  const nominalWidth = 1000;
  const geometry = { staffY:0,tabY:0,...sizes };
  const staves = [];
  const voices = [];
  for (const {lane,isTab:tablature} of notationLanes(plan,staff,tab)) {
    const stave = staveFor(measure,nominalWidth,tablature,false,lane,geometry);
    staves.push(staveFor(measure,nominalWidth,tablature,true,lane,geometry));
    voices.push(makeVoice(stave,measure,tablature,lane.signature,octaveShift,lane.segments,tablature && !staff,sizes,lane));
  }
  const { start,end,formatter,tickables } = alignVoices(voices);
  const contentWidth = formatter.preCalculateMinTotalWidth(tickables) + 20;
  const rowStart = Math.max(...staves.map(stave => stave.getNoteStartX()));
  const rowEnd = Math.min(...staves.map(stave => stave.getNoteEndX()));
  return [start + nominalWidth - end + contentWidth, rowStart + nominalWidth - rowEnd + contentWidth];
}

const styles = {
  standard:{ ink:'#322921',accent:'#8a551f',chordFamily:'"DM Sans Variable", system-ui',chordWeight:800 },
  rock:{ ink:'#261f35',accent:'#8b3652',staffInk:'#61536e',staffThickness:1.25,colorMusic:true,
    titleFamily:'"Arial Black", "Manrope Variable", sans-serif',titleWeight:900,chordFamily:'"Manrope Variable", system-ui',chordWeight:900 },
  acoustic:{ ink:'#503327',accent:'#8f5128',staffInk:'#806454',staffThickness:.82,colorMusic:true,
    titleFamily:'Palatino, "Palatino Linotype", Georgia, serif',titleWeight:650,chordFamily:'"DM Sans Variable", system-ui',chordWeight:650 },
  jazz:{ ink:'#25213d',accent:'#675493',staffInk:'#645c83',staffThickness:.85,colorMusic:true,
    titleFamily:'Georgia, serif',titleWeight:700,chordFamily:'Georgia, serif',chordStyle:'italic',chordWeight:700 },
  blues:{ ink:'#16324b',accent:'#2d6494',staffInk:'#4e6c87',staffThickness:1.1,colorMusic:true,
    titleFamily:'"Courier New", monospace',titleWeight:700,chordFamily:'"Courier New", monospace',chordWeight:700 },
  classical:{ ink:'#28241e',accent:'#655641',staffInk:'#514b42',staffThickness:.73,colorMusic:true,
    titleFamily:'"Times New Roman", serif',titleWeight:650,chordFamily:'"Times New Roman", serif',chordWeight:700 },
};

export function sheetStyleSample(style) {
  const theme = Object.hasOwn(styles,style) ? styles[style] : styles.standard;
  return {
    ink: theme.staffInk ?? theme.ink, thickness: theme.staffThickness ?? 1,
    family: theme.chordFamily, weight: theme.chordWeight, emphasis: theme.chordStyle ?? 'normal',
    chord: formatChordLabel('Cmaj7',style),
  };
}

const chordSpellings = {
  rock:{ major:'M',minor:'m',diminished:'dim',augmented:'+' },
  acoustic:{ major:'maj',minor:'m',diminished:'dim',augmented:'aug' },
  jazz:{ major:'Δ',minor:'−',diminished:'°',augmented:'+' },
  blues:{ major:'maj',minor:'m',diminished:'°',augmented:'+' },
  classical:{ major:'maj',minor:'min',diminished:'dim',augmented:'aug' },
};
const majorQualifier = /^(maj|Maj|M|△|Δ)/;
const chordQualifiers = [
  ['major',majorQualifier], ['minor',/^(min|m|−|-)/],
  ['diminished',/^(dim|°|o)/], ['augmented',/^(aug|\+)/],
];

export function formatChordLabel(symbol, style = 'standard') {
  const spelling = Object.hasOwn(chordSpellings,style) && chordSpellings[style];
  const chord = spelling && parseChord(symbol);
  if (!chord) return symbol;
  const source = symbol.replace(/\s/g,'').replaceAll('♭','b').replaceAll('♯','#');
  let suffix = source.slice(chord.name.length,chord.bassName ? -chord.bassName.length-1 : undefined);
  for (const [kind,pattern] of chordQualifiers) {
    const prefix = pattern.exec(suffix)?.[0];
    if (!prefix) continue;
    const remainder = suffix.slice(prefix.length);
    suffix = spelling[kind] + (kind === 'minor' ? remainder.replace(majorQualifier,spelling.major) : remainder);
    break;
  }
  if (style === 'classical' && !suffix) suffix = 'maj';
  const name = chord.name + suffix + (chord.bassName ? '/' + chord.bassName : '');
  return style === 'rock' ? name : name.replace(/(?<=[A-G#])#|#(?=\d)/g,'♯').replace(/(?<=[A-Gb])b|b(?=\d)/g,'♭');
}

export function chordChanges(chords) {
  const identities=new Map();
  let previous;
  return chords.filter(({symbol,printedSourceChange})=>{
    if(!identities.has(symbol)){
      const chord=parseChord(symbol);
      const identity=chord
        ? JSON.stringify([chord.name,chord.bassName??chord.name,[...new Set(chord.intervals)].sort((a,b)=>a-b)])
        : String(symbol??'').replace(/\s/g,'').replaceAll('♭','b').replaceAll('♯','#');
      identities.set(symbol,identity);
    }
    const identity=identities.get(symbol);
    const changed=identity!==previous;
    previous=identity;
    return changed || printedSourceChange === true;
  });
}

function anchorAt(beat, anchors) {
  const right = anchors.findIndex(point => point.beat >= beat - EPS);
  if (right < 1) return anchors[right < 0 ? anchors.length - 1 : right].x;
  const a = anchors[right - 1], b = anchors[right];
  return a.x + (b.x - a.x) * Math.max(0,Math.min(1,(beat - a.beat) / (b.beat - a.beat)));
}

function sizeMarkRow(row, chords, scale, gripBand = 0) {
  row.style.cssText = `position:relative;height:${(chords ? 24 : 16) * scale + gripBand}px;min-height:0;padding:0`;
}

function markChordSymbol(marker, mark, selectable) {
  marker.dataset.chordSymbol = mark.symbol;
  if (mark.reminder) marker.dataset.chordReminder = mark.carried ? 'held' : 'onset';
  if (selectable) {
    marker.type = 'button';
    marker.dataset.chordBeat = mark.beat;
    if (mark.editId) marker.dataset.chordId = mark.editId;
  } else {
    marker.dataset.renderChordBeat = mark.beat;
    if (mark.editId) marker.dataset.renderChordId = mark.editId;
    marker.style.pointerEvents = 'none';
  }
  marker.setAttribute('aria-label',`Akkoord ${mark.symbol}`);
}

function positionMarks(row, marks, anchors, width, chords, scale, theme, gripLayout, editable = false) {
  const { band = 0, placement, width:gripWidth } = gripLayout ?? {};
  let occupied = 2, reserved = spacingWidth(marks) - 5;
  sizeMarkRow(row,chords,scale,band);
  if (band) row.dataset.gripPlacement = placement;
  for (const mark of marks) {
    const selectable = chords && editable===true && !mark.carried;
    const marker = element(selectable ? 'button' : 'span',chords ? 'chord-symbol' : 'technique-mark',mark.label);
    const anchor = anchorAt(mark.beat, anchors);
    const left = Math.max(occupied, Math.min(width - 2 - reserved, Math.round(anchor) - 3));
    const top = placement === 'above' ? band : 0;
    marker.style.cssText = `position:absolute;left:${left}px;width:${mark.width}px;top:${top}px;white-space:nowrap;text-align:${mark.grip ? 'center' : 'left'};font:${chords ? chordFont(scale,theme) : techFont(scale,theme)};min-height:0`;
    marker.dataset.size = chords ? 'chordSize' : 'techniqueSize';
    marker.dataset.onsetX = anchor.toFixed(2);
    if (chords) markChordSymbol(marker,mark,selectable);
    else marker.dataset.techniqueBeat = mark.beat;
    row.append(marker);
    if (mark.grip && band) {
      const diagram = chordGrip(mark.label,mark.grip.frets,gripWidth,mark.grip.suggested,'gripSize',mark.grip.fingers);
      const height = Number(diagram.getAttribute('height'));
      diagram.classList.add('inline-chord-grip');
      diagram.dataset.gripPosition = placement;
      diagram.dataset.gripBeat = mark.beat;
      diagram.style.cssText = `position:absolute;left:${left+(mark.width-gripWidth)/2}px;top:${placement === 'above' ? band-height-2 : 24*scale}px`;
      row.append(diagram);
    }
    occupied = left + mark.width + 3;
    reserved -= mark.width + 3;
  }
  return row;
}

function observedChordGrips(part, chords) {
  const notes = [...(part.notes || [])].sort((a,b) => a.beat - b.beat);
  const tuning = part.tuning;
  const grips = new Map();
  let cursor = 0;
  for (const [index,chord] of chords.entries()) {
    const authored=chord.authoredGrip;
    if(authored?.symbol===chord.symbol&&authored.capo===(part.capo??0)&&tuning?.length===6&&authored.tuning.every((pitch,i)=>pitch===tuning[i])){
      grips.set(chord,{frets:authored.frets,count:authored.frets.filter(Number.isInteger).length,onsetBeat:chord.beat});
      continue;
    }
    const definition = parseChord(chord.symbol);
    const stop = chords[index + 1]?.beat ?? Infinity;
    while (cursor < notes.length && notes[cursor].beat < chord.beat - EPS) cursor++;
    while (cursor < notes.length && notes[cursor].beat < stop - EPS) {
      const beat = notes[cursor].beat, onset = [];
      while (cursor < notes.length && Math.abs(notes[cursor].beat - beat) < EPS) onset.push(notes[cursor++]);
      if (!definition || tuning?.length !== 6 || onset.every(note => note.role === 'walkdown')) continue;
      const tagged = onset.filter(note => note.role === 'accompaniment' && note.chord === chord.symbol);
      const candidates = tagged.length ? tagged : onset.filter(note => !note.role);
      const frets = Array(6).fill(null), pitches = [];
      let conflict = false;
      for (const note of candidates) {
        const slot = 6 - note.string;
        if (!Number.isInteger(slot) || slot < 0 || slot > 5 || !Number.isInteger(note.fret) || note.fret < 0 || note.fret > 24 ||
          note.midi !== tuning[slot] + (part.capo || 0) + note.fret || frets[slot] !== null && frets[slot] !== note.fret) {
          conflict = true;
          break;
        }
        if (frets[slot] === null) pitches.push(note.midi);
        frets[slot] = note.fret;
      }
      const classes = new Set(pitches.map(pitch => pitch % 12));
      if (conflict || classes.size < 2) continue;
      if (!tagged.length) {
        const required = new Set(definition.intervals.map(interval => (definition.root + interval) % 12));
        const bass = definition.bass;
        if (![...required].every(pitch => classes.has(pitch)) || [...classes].some(pitch => !required.has(pitch) && pitch !== bass) ||
          bass !== null && Math.min(...pitches) % 12 !== bass) continue;
      }
      if (pitches.length > (grips.get(chord)?.count ?? 0)) grips.set(chord,{frets,count:pitches.length,onsetBeat:beat});
    }
  }
  return grips;
}

function summarizeGrips(chords, grips, order) {
  const items = new Map();
  for (const chord of chords) {
    const grip = grips.get(chord);
    const id=JSON.stringify([chord.symbol,...(grip?.fingers?[grip.frets,grip.fingers]:[])]);
    if (!items.has(id)) items.set(id,{symbol:chord.symbol,grip:null});
    const item=items.get(id),past=item.grip;
    if (grip && (!past || (past.suggested ? -1 : past.count) < (grip.suggested ? -1 : grip.count))) item.grip=grip;
  }
  const result = [...items.values()].map(({symbol,grip})=>({symbol,frets:grip?.frets ?? null,...(grip?.suggested ? {suggested:true} : {}),
    ...(grip?.fingers?{fingers:grip.fingers,beat:grip.onsetBeat}:{})}));
  return order === 'alphabetical' ? result.sort((a,b) => a.symbol.localeCompare(b.symbol,'nl')) : result;
}

function applyManualGripFingers(part,chords,grips,settings) {
  const overrides=new Map((settings.fingeringOverrides||[]).map(row=>[row.beat,row]));
  const warnings=[];
  for(const chord of chords) {
    const override=overrides.get(chord.beat);
    if(!override)continue;
    const grip=grips.get(chord);
    if(!grip || grip.suggested || Math.abs(grip.onsetBeat-chord.beat)>EPS) {
      warnings.push('Een handmatige vingerzetting heeft hier geen gelijktijdig gespeelde akkoordgreep; de cijfers zijn weggelaten.');continue;
    }
    if(!Array.isArray(override.fingers)||override.fingers.length!==6||override.fingers.some(value=>!Number.isInteger(value)||value<0||value>4)) {
      warnings.push('Een handmatige vingerzetting is ongeldig; de gespeelde frets blijven behouden.');continue;
    }
    const manualFingers=Object.fromEntries(override.fingers.flatMap((finger,index)=>finger?[[6-index,finger]]:[]));
    if(!Object.keys(manualFingers).length)continue;
    const notes=grip.frets.flatMap((fret,index)=>fret===null?[]:[{string:6-index,fret,midi:part.tuning[index]+(part.capo||0)+fret,role:'accompaniment'}]);
    const suggestion=suggestGripFingers(notes,{tuning:part.tuning,capo:part.capo||0,manualFingers});
    if(suggestion.status==='unavailable') {
      warnings.push(`Handmatige vingerzetting voor ${chord.symbol} niet weergegeven: ${suggestion.message}`);continue;
    }
    grip.fingers=Array.from({length:6},(_,index)=>suggestion.fingers[6-index]||0);
  }
  return warnings;
}

export function chordOverview(part, order = 'appearance',settings = {}) {
  const chords = [...(part.chords || [])].sort((a,b) => a.beat - b.beat);
  const grips=observedChordGrips(part,chords);
  applyManualGripFingers(part,chords,grips,settings);
  return summarizeGrips(chords,grips,order);
}

const gripCache = new WeakMap();

function suggestedChordGrips(part, chords, grips, settings) {
  const tuning = part.tuning?.length === 6 ? part.tuning : part.instrument === 'guitar' ? GUITAR_TUNINGS.standard : null;
  if (!tuning) return;
  const capo = part.capo || 0;
  const sounding = [...tuning].reverse().map(note=>note+capo);
  const maxFret = Math.min(settings.maxFret ?? 24,24-capo);
  if (!gripCache.has(part)) gripCache.set(part,new Map());
  const cache = gripCache.get(part);
  for (const chord of chords) {
    if (grips.has(chord) || !parseChord(chord.symbol)) continue;
    const {family,neckPosition,inversions} = (settings.harmonyOverrides || [])
      .filter(row=>row.startBeat <= chord.beat+EPS && row.endBeat >= chord.beat-EPS)
      .reduce((all,row)=>({...all,...row}),settings);
    const key = JSON.stringify([chord.symbol,family,neckPosition,inversions,maxFret,sounding]);
    if (!cache.has(key)) {
      const positions = voiceChord(chord.symbol,sounding,{family,neckPosition,inversions,maxFret});
      const frets = Array(6).fill(null);
      for (const {str,fret} of positions || []) frets[6-str] = fret;
      cache.set(key,positions ? {frets,count:positions.length,suggested:true} : null);
    }
    const grip = cache.get(key);
    if (grip) grips.set(chord,grip);
  }
}

function gripSize(frets,fingers) {
  const pressed = frets.filter(fret => fret > 0);
  const highest = Math.max(0,...pressed), base = highest <= 4 ? 1 : Math.min(...pressed);
  const rows = Math.max(4,highest - base + 1);
  return {base,rows,height:27+rows*9+(fingers?11:0)};
}

function chordGrip(symbol, frets, width = 76, suggested = false, sizeField = 'gripSize',fingers) {
  if(suggested)fingers=null;
  const {base,rows,height} = gripSize(frets,fingers);
  const label = `${suggested ? 'Voorgestelde greep' : 'Greep'} ${symbol}. ${frets.map((fret,index) => `snaar ${6-index} ${fret === null ? 'niet aanslaan' : `fret ${fret}${fingers?.[index]?`, vinger ${fingers[index]}`:''}`}`).join(', ')}`;
  const svg = svgNode('svg',{ width,height:height*width/76,viewBox:`0 0 76 ${height}`,role:'img',
    'aria-label':label,'data-size':sizeField,'data-grip-source':suggested ? 'suggested' : 'played','data-grip-frets':JSON.stringify(frets),'data-base-fret':base });
  svg.append(svgNode('title',{},label));
  if(fingers)svg.setAttribute('data-grip-fingers',JSON.stringify(fingers));
  const top = 16, bottom = top + rows*9;
  const line = (x1,y1,x2,y2,width=1) => svgNode('line',{ x1,y1,x2,y2,stroke:'currentColor','stroke-width':width });
  for (let row = 0; row <= rows; row++) svg.append(line(19,top+row*9,69,top+row*9,row === 0 && base === 1 ? 2.5 : .8));
  for (const [index,fret] of frets.entries()) {
    const x = 19 + index*10;
    svg.append(line(x,top,x,bottom,.8));
    if (fret > 0) svg.append(svgNode('circle',{ cx:x,cy:top+(fret-base+.5)*9,r:3.1,fill:'currentColor' }));
    else if (fret === 0) svg.append(svgNode('circle',{ cx:x,cy:8,r:2.6,fill:'none',stroke:'currentColor','data-open-string':6-index }));
    else svg.append(svgNode('text',{ x,y:12,fill:'currentColor','font-size':10,'font-family':'system-ui','text-anchor':'middle','data-muted-string':6-index },'×'));
    if(fingers?.[index] && fret>0)svg.append(svgNode('text',{x,y:bottom+13,fill:'currentColor','font-size':9,'font-weight':650,'font-family':'system-ui','text-anchor':'middle','data-grip-finger':fingers[index],'data-grip-finger-string':6-index},String(fingers[index])));
  }
  if (base > 1) svg.append(svgNode('text',{ x:14,y:top+7,fill:'currentColor','font-size':9,'font-family':'system-ui','text-anchor':'end' },String(base)));
  return svg;
}

function legendSection(columns, continuation, capo, sizes) {
  const section = element('section','chord-legend');
  section.style.fontSize = `${12 * sizes.chordSize}px`;
  const title = element('h4','legend-title',`${continuation ? 'Akkoordoverzicht (vervolg)' : 'Akkoordoverzicht'}${capo ? ` · Capo ${capo}` : ''}`);
  title.dataset.size = 'legendTitleSize';
  title.style.cssText = `margin:0 0 6px;font:700 ${12 * sizes.legendTitleSize}px/1.3 ${sizes.titleFamily??sizes.textFamily??'system-ui'}`;
  const grid = element('div','chord-legend-grids');
  grid.style.cssText = `display:grid;grid-template-columns:repeat(${columns},minmax(0,1fr));gap:7px`;
  section.append(title,grid);
  return { section,grid };
}

function legendCell(item, sizes) {
  const cell = element('div','chord-legend-item');
  cell.dataset.legendChord = item.symbol;
  cell.style.cssText = 'color:var(--ink);overflow-wrap:anywhere;display:grid;justify-items:start;align-content:start';
  const label = element('strong','legend-chord-name',item.label ?? item.symbol);
  if(sizes.chordFamily)label.style.fontFamily=sizes.chordFamily;
  label.dataset.size = 'chordSize';
  cell.append(label);
  if(item.fingers&&item.measureLabel)cell.append(element('span','legend-grip-measure',item.measureLabel));
  if (item.frets) cell.append(chordGrip(item.label ?? item.symbol,item.frets,76*sizes.gripSize,item.suggested,'legendGripSize',item.fingers));
  return cell;
}

function fitLegend(probe, items, columns, capacity, continuation, capo, height, sizes) {
  const { section,grid } = legendSection(columns,continuation,capo,sizes);
  probe.append(section);
  let count = 0;
  while (count < items.length) {
    const cells = items.slice(count,count+columns).map(item=>legendCell(item,sizes));
    grid.append(...cells);
    if (height(section) > capacity) { for (const cell of cells) cell.remove(); break; }
    count += cells.length;
  }
  if (!count) section.remove();
  return { section:count ? section : null,count };
}

function placeOnPages(pages, count, { rowHeights, openingRowHeights, availableHeight, gap }) {
  pages = [...pages];
  while (pages.length < count) {
    const index = pages.reduce((largest,page,i) => page.count > pages[largest].count ? i : largest,0);
    const page = pages[index];
    if (!page || page.count < 2) break;
    let firstCount = Math.ceil(page.count / 2);
    const end = page.firstRow + page.count;
    const tailHeight = first => openingRowHeights[first] + rowHeights.slice(first + 1,end).reduce((sum,height)=>sum + gap + height,0);
    while (firstCount < page.count - 1 && tailHeight(page.firstRow + firstCount) > availableHeight) firstCount++;
    pages.splice(index,1,{ firstRow:page.firstRow,count:firstCount },{ firstRow:page.firstRow+firstCount,count:page.count-firstCount });
  }
  return pages;
}

function codaSymbol(scale,kind='coda') {
  const holder = element('span',`${kind}-symbol`);
  holder.dataset.size = 'sectionSize';
  holder.style.cssText = 'display:inline-flex;align-items:center;flex-shrink:0';
  const glyph = new Glyph(kind,22);
  const { width,height } = glyph.getMetrics();
  const renderer = new Renderer(holder,Renderer.Backends.SVG);
  renderer.resize(Math.ceil(width+2),Math.ceil(height+2));
  const context = renderer.getContext();
  context.setFillStyle('currentColor').setStrokeStyle('currentColor');
  glyph.setOrigin(0,0);
  glyph.render(context,1,1);
  const svg = holder.querySelector('svg');
  svg.dataset[kind==='coda'?'codaGlyph':'segnoGlyph'] = 'true';
  svg.setAttribute('role','img');
  svg.setAttribute('aria-label',kind==='coda'?'Coda':'Segno');
  svg.setAttribute('viewBox',`0 0 ${Math.ceil(width+2)} ${Math.ceil(height+2)}`);
  svg.style.width = `${Math.ceil(width+2)*scale}px`;
  svg.style.height = `${Math.ceil(height+2)*scale}px`;
  return holder;
}

function endingLineCount(context,label,width,font) {
  let count=1,line='';
  for(const word of label.split(' ')) {
    if(textWidth(context,word,font)>width) {
      if(line) { count++; line=''; }
      for(const character of word) {
        if(line && textWidth(context,line+character,font)>width) { count++; line=''; }
        line+=character;
      }
    } else if(line && textWidth(context,`${line} ${word}`,font)>width) { count++; line=word; }
    else line+=`${line?' ':''}${word}`;
  }
  return count;
}

function endingBracket({ label, display, active, starts, ends, number, textScale, height, labelWidth, fontFamily='system-ui' }) {
  const bracket = element('div','volta-mark');
  bracket.dataset.size = 'variationSize';
  bracket.style.cssText = `height:${height}px;position:relative;padding-inline:3px;font:${11*textScale}px/1.2 ${fontFamily}`;
  if(number && display) {
    const text=element('span','ending-label',display);
    text.style.cssText=`position:absolute;left:3px;top:1px;width:${labelWidth}px;overflow-wrap:anywhere`;
    bracket.append(text);
  }
  if (active) {
    bracket.dataset.endingBracket = 'true';
    bracket.dataset.endingText = display;
    bracket.dataset.volta = label.replaceAll(' ','');
    bracket.style.borderTop = '1px solid currentColor';
    if (starts) {
      bracket.dataset.voltaStart = 'true';
      bracket.style.borderLeft = '1px solid currentColor';
      bracket.setAttribute('aria-label',display ? `Alternatief einde ${display}` : 'Alternatief einde zonder tekst');
    }
    if (ends) {
      bracket.dataset.voltaEnd = 'true';
      bracket.style.borderRight = '1px solid currentColor';
    }
  } else bracket.setAttribute('aria-hidden','true');
  return bracket;
}

const cachedSheetEngraving = new WeakMap();

export function renderSheet(container, score, settings = {}, {reuseEngraving=false,analysisBands=null,analysisBand} = {}) {
  const soundingScore=score?.parts?.[0]?.measures?{...score,measures:score.parts[0].measures}:score;
  const genre=settings.projectGenre??score?.projectGenre;
  score=sharpWrittenScore(scoreInWrittenPitch(soundingScore),genre);
  const part = score?.parts?.[0];
  if (!part || !score.measures?.length) throw new Error('De partij bevat geen maten.');
  for(const measure of score.measures)validateEndingText(measure);
  const notation = settings.notation || 'both';
  if(!['both','staff','tab','chords'].includes(notation))throw Error('Kies een geldige notatieweergave.');
  const instrument=notationInstrument(part,settings),chordOnly=notation==='chords',{staff,tab}=instrument;
  const cacheKey = reuseEngraving ? JSON.stringify([settings,instrument,Boolean(analysisBands),part.id,part.staves,part.capo,part.tuning,
    part.defaultDrumPitch,part.notationTransposition,soundingScore.key,soundingScore.mode]) : null;
  const candidateCache = reuseEngraving ? cachedSheetEngraving.get(container) : null;
  const previousCache = candidateCache?.key === cacheKey ? candidateCache : null;
  const nextCache = reuseEngraving ? {key:cacheKey,widths:new Map(),rows:new Map()} : null;
  if (!chordOnly && !staff && !tab) throw new Error('Kies een geldige notatieweergave.');
  const landscape = settings.orientation === 'landscape', paperSize = settings.paperSize === 'letter' ? 'letter' : 'a4';
  const [shortEdge,longEdge] = paperSize === 'letter' ? [816,1056] : [794,1122];
  const paperWidth = landscape ? longEdge : shortEdge, paperHeight = landscape ? shortEdge : longEdge;
  const margin = Math.max(24, Math.min(100, Number(settings.margin) || 50)), availableWidth = paperWidth - 2 * margin;
  const noteScale = sheetSizeRatio('noteSize',settings.noteSize), staffWidth = sheetSizeRatio('staffWidth',settings.staffWidth), textScale = sheetSizeRatio('textSize',settings.textSize);
  const independentEngraving = ['staffHeight','tabHeight','tabNumberSize'].some(name=>Object.hasOwn(settings,name));
  const engravingScale = noteScale;
  const engravingSizes = {
    stringCount:instrument.stringCount,
    noteFactor:noteScale/engravingScale,
    fretFactor:(independentEngraving ? sheetSizeRatio('tabNumberSize',settings.tabNumberSize) : noteScale)/engravingScale,
    staffSpacing:(independentEngraving ? sheetSizeRatio('staffHeight',settings.staffHeight ?? settings.noteSize) : noteScale)/engravingScale,
    tabSpacing:(independentEngraving ? sheetSizeRatio('tabHeight',settings.tabHeight ?? settings.noteSize) : noteScale)/engravingScale,
  };
  const textSizes = Object.fromEntries([
    'titleSize','subtitleSize','headingSize','creditSize','chordSize','annotationSize','sectionSize',
    'sectionLetterSize','variationSize','measureNumberSize','pageNumberSize','sourceTextSize','techniqueSize','formSize','legendTitleSize',
  ].map(name=>[name,textScale*sheetSizeRatio(name,settings[name])]));
  const legendSizes = {...textSizes,gripSize:sheetSizeRatio('legendGripSize',settings.legendGripSize)};
  const target = Number.isInteger(settings.fitPages) && settings.fitPages > 0 ? Math.min(40,settings.fitPages) : 0;
  const gap = Math.max(7, Math.min(34, Number(settings.systemGap) || 15));
  const showChords = chordOnly || settings.showChords !== false;
  const gripDisplay = settings.chordGripDisplay ?? (settings.chordLegend ? 'overview' : 'none');
  const showChordLegend = instrument.guitarCapable && showChords && ['overview','both'].includes(gripDisplay);
  const showInlineGrips = instrument.guitarCapable && showChords && ['inline','both'].includes(gripDisplay);
  const gripPlacement = settings.chordGripPlacement === 'above' ? 'above' : 'below';
  const gripWidth = Object.hasOwn(settings,'gripSize') ? 60*sheetSizeRatio('gripSize',settings.gripSize) : Math.round(Math.max(42,Math.min(90,60*textScale)));
  const chordEvents = showChords ? [...(part.chords || [])].sort((a,b) => a.beat - b.beat) : [];
  const changesOnly=chordChangesOnlyEnabled(settings);
  const chordsToPrint=changesOnly?chordChanges(chordEvents):chordEvents;
  const reminderScope = chordReminderScope(settings);
  const chordBuckets = indexChordDisplay(score.measures,chordEvents,chordsToPrint);
  const chordsWithDiagrams = showChordLegend ? chordEvents : [...new Set([
    ...chordsToPrint,...(reminderScope.page ? chordBuckets.flatMap(({reminder})=>reminder ? [reminder.source] : []) : []),
  ])];
  const noteBuckets=chordOnly&&settings.editable!==true?null:indexNotesByMeasure(part.notes||[],score.measures);
  const grips = showInlineGrips || showChordLegend ? observedChordGrips(part,chordEvents) : new Map();
  if ((showInlineGrips || showChordLegend) && settings.chordGripDisplay) suggestedChordGrips(part,chordsWithDiagrams,grips,settings);
  const fingerWarnings=(showInlineGrips || showChordLegend)?applyManualGripFingers(part,chordsWithDiagrams,grips,settings):[];
  const hasPrintedFingers=chordsWithDiagrams.some(chord=>grips.get(chord)?.fingers);
  const style = Object.hasOwn(styles,settings.sheetStyle) ? settings.sheetStyle : 'standard';
  const fonts=notationFonts(settings),theme = {...styles[style],...fonts};
  Object.assign(legendSizes,fonts);
  const rampsByMeasure=score.measures.map(()=>[]);
  for(const mark of writtenTempoRamps(score))rampsByMeasure[mark.measure].push(mark);
  const octaveShift = instrument.octaveShift;
  const canvas = document.createElement('canvas').getContext('2d');
  const chordMark = chord => {
    const label = genrePitchText(formatChordLabel(chord.symbol,style),genre);
    const grip = showInlineGrips ? grips.get(chord) : null;
    const width = Math.max(18,textWidth(canvas,label,chordFont(textSizes.chordSize,theme)) + 10,grip ? gripWidth : 0);
    return { ...chord,label,grip,width };
  };
  const staffFrames=chordOnly?[]:planStaffClefs(part,score.measures,score.measures,instrument,settings);
  let activeKey = { key:part.key??score.key, mode:part.mode??score.mode };
  const plans = score.measures.map((measure,index) => {
    const previous = score.measures[index - 1];
    const time = !previous || previous.numerator !== measure.numerator || previous.denominator !== measure.denominator;
    const restContext={partId:part.id,measureIndex:index};
    const { segments, approximate } = chordOnly ? { segments:[], approximate:false } : measureSegments(noteBuckets[index],measure,[],restContext);
    const { chords: printed, reminder } = chordBuckets[index];
    const chords = printed.map(chordMark);
    const openingChords = reminderScope.page && reminder
      ? [{ ...chordMark(reminder.source), beat:reminder.beat, reminder:true, carried:reminder.carried,
          editId:reminder.carried ? undefined : reminder.source.editId }, ...chords]
      : chords;
    const marks = techniqueMarks(segments,{staff}).map(mark => ({ ...mark, width:textWidth(canvas,mark.label,techFont(textSizes.techniqueSize,theme)) + 7 }));
    const previousSignature = genreSignature(activeKey,genre);
    if (measure.key || measure.mode) activeKey = { key:measure.key??activeKey.key, mode:measure.mode??activeKey.mode };
    const signature = instrument.percussion?'C':genreSignature(activeKey,genre);
    const cancelSignature = index > 0 && previousSignature !== signature ? previousSignature : undefined;
    const rockKey=instrument.percussion?'':rockExplicitKey(activeKey,genre);
    const base={segments,approximate,chords:reminderScope.measure?openingChords:chords,marks,time,signature,cancelSignature,rockKey,clef:instrument.clef,percussion:instrument.percussion,stringCount:instrument.stringCount,beams:planBeams(segments,measure)};
    const plan=chordOnly?base:engravingPlan(base,staffFrames[index],noteBuckets[index],measure,restContext);
    if(settings.editable===true)plan.rhythmStatus=measureRhythmStatus(measure,noteBuckets[index],part.id);
    const labelWidth = Math.max(chordOnly ? 67 * textScale : 92 * noteScale,spacingWidth(marks));
    const widthFor = (width,harmony) => Math.ceil(Math.max(labelWidth,spacingWidth(harmony),width * engravingScale));
    let widths = [0,0];
    if (!chordOnly) {
      const stamp = nextCache ? JSON.stringify([measure,plan]) : null;
      const saved = previousCache?.widths.get(index);
      widths = saved?.stamp === stamp ? saved.widths : minimumWidths(measure,plan,octaveShift,staff,tab,engravingSizes);
      nextCache?.widths.set(index,{stamp,widths});
    }
    const [inside,start] = widths;
    plan.minimumWidth = widthFor(inside,base.chords);
    plan.startMinimumWidth = widthFor(start,openingChords);
    if (openingChords !== base.chords) plan.openingChords = openingChords;
    return plan;
  });
  const widthPlan = plans.map(plan => plan.minimumWidth);
  const startWidthPlan = plans.map(plan => plan.startMinimumWidth);
  const widest = Math.max(...widthPlan,...startWidthPlan,1);
  const warnings = new Set(score.warnings || []);
  for (const [index,measure] of score.measures.entries()) if (measure.reviewRequired === true) {
    warnings.add(measure.reviewReason || `Controleer maat ${measure.label ?? index+1} aan de oorspronkelijke bron; de herkenning is onvolledig.`);
  }
  for(const warning of fingerWarnings)warnings.add(warning);
  if (plans.some(plan => plan.approximate)) warnings.add('Een onregelmatige duur is in het drukbeeld benaderd. De aanzetten, gespeelde duur en het muziekbestand behouden de oorspronkelijke timing.');
  if (tab && plans.some(plan => (plan.tabPlan??plan).segments.some(segment => selectNotes(segment.pitches,true).length < segment.pitches.length))) warnings.add('Niet alle samenklinkende noten hebben een afzonderlijke snaarpositie. TAB toont de beschikbare grepen.');
  if (staff && plans.some(plan => (plan.staffPlans??[plan]).some(lane=>lane.segments.some(segment => selectNotes(segment.pitches,false).length < segment.pitches.length)))) warnings.add('Gelijktijdige gelijke toonhoogten delen één notenkop op de notenbalk. In TAB blijven afzonderlijke gespeelde snaarposities zichtbaar.');
  if (score.rhythmUnknown) warnings.add('De bron geeft geen exacte ritmen. De getoonde lengtes zijn een leesindeling.');
  if (settings.chordGripDisplay && (showInlineGrips || showChordLegend) && chordsWithDiagrams.some(chord=>!grips.has(chord) && parseChord(chord.symbol))) {
    warnings.add('Voor enkele akkoorden is met deze stemming en greepvorm geen gitaarvingerzetting gevonden.');
  }
  const makePaper = scale => {
    const paper = element('article', 'paper');
    paper.dataset.sheetGenre = ({ standard: 'standaard', acoustic: 'akoestisch', classical: 'klassiek' })[style] ?? style;
    paper.dataset.sheetStyle = style;
    paper.dataset.paperSize = paperSize;
    paper.style.cssText = `--paper-width:${paperWidth}px;--paper-height:${paperHeight}px;--paper-margin:${margin}px;--ink:${theme.ink};--sheet-accent:${theme.accent};--system-gap:${gap}px;--sheet-note-scale:${noteScale};--sheet-staff-width:${staffWidth};--sheet-text-scale:${textScale}`;
    if(theme.textFamily)paper.style.fontFamily=theme.textFamily;
    if (target) {
      paper.dataset.fitTarget = target;
      paper.dataset.fitScale = scale;
    }
    return paper;
  };
  const makeHeader = first => {
    const header = element('header','paper-head');
    const opening = openingTonality(score, part);
    const keyName = tonalityLabel(opening,genre);
    header.dataset.projectKey = tonalityLabel(openingTonality(soundingScore),genre);
    const {edited,label:provenance}=scoreProvenance(score,settings);
    const details = [part.name,keyName,`${Number(Number(score.tempo || 90).toFixed(2))} BPM`,staff ? notationPitchDescription(part,settings) : '',
      showInlineGrips && part.capo ? `Capo ${part.capo}` : '',score.rhythmUnknown ? 'Ritme als leesindeling' : '',edited ? 'Bewerkte partij' : '',provenance];
    const title = element(first ? 'h2' : 'h3',first ? 'paper-title' : 'paper-heading',settings.title || score.title);
    title.dataset.size = first ? 'titleSize' : 'headingSize';
    if (theme.titleFamily) {
      title.style.fontFamily = theme.titleFamily;
      title.style.fontWeight = theme.titleWeight;
    }
    const credit = element('p','paper-credit',genrePitchText([score.artist || score.composer,...details].filter(Boolean).join(' · '),genre));
    credit.dataset.size = 'creditSize';
    header.append(title,credit);
    if(first&&staff&&plans.some(({rockKey})=>rockKey)){
      const explanation=element('p','paper-credit',rockAccidentalsExplanation);
      explanation.dataset.size='creditSize';
      explanation.dataset.rockAccidentalsHint='';
      header.append(explanation);
    }
    if(first&&hasPrintedFingers) {
      const explanation=element('p','paper-grip-fingers-key','Akkoordgrepen: het cijfer links is de fret. Cijfers onder de snaren zijn vingers: 1 wijsvinger, 2 middelvinger, 3 ringvinger, 4 pink.');
      explanation.dataset.size='creditSize';header.append(explanation);
    }
    if (first && settings.subtitle) {
      const subtitle = element('p','paper-subtitle',settings.subtitle);
      subtitle.dataset.size = 'subtitleSize';
      header.append(subtitle);
    }
    if (first && typeof score.formText === 'string' && score.formText) {
      const form = element('p','paper-form',score.formText);
      form.dataset.size = 'formSize';
      header.append(form);
    }
    header.style.overflowWrap = 'anywhere';
    for (const node of header.children) node.style.fontSize = `${(node.tagName === 'H2' ? 39 : node.tagName === 'H3' ? 19 : 12) * textSizes[node.dataset.size]}px`;
    return header;
  };
  const legendItems = showChordLegend ? summarizeGrips(chordEvents,grips,settings.legendOrder)
    .map(item=>({...item,label:genrePitchText(formatChordLabel(item.symbol,style),genre),...(item.fingers?{measureLabel:`Maat ${score.measures.findIndex(measure=>item.beat>=measure.start-EPS&&item.beat<measure.start+measure.length-EPS)+1}`}:{})})) : [];
  const makeBlock = (className, width, scale) => {
    const block = element('div',className);
    block.style.cssText = `width:${width}px;margin-inline:auto;zoom:${scale}`;
    if (className === 'music-lines') block.style.rowGap = `${gap/scale}px`;
    return block;
  };
  const probe = makePaper(1);
  probe.style.cssText += ';position:fixed;left:-12000px;top:0;visibility:hidden;pointer-events:none';
  const firstHeader = makeHeader(true), runningHeader = makeHeader(false);
  probe.append(firstHeader,runningHeader);
  const makeFooter = (index, count) => {
    const footer = element('footer','paper-foot');
    const source = element('span','paper-source',score.origin?.filename || score.origin?.title || '');
    if(score.origin?.filename)source.dataset.fileName='';
    const number = element('span','paper-page-number',`${index + 1} / ${count}`);
    source.dataset.size = 'sourceTextSize';
    number.dataset.size = 'pageNumberSize';
    source.style.cssText = `font-size:${11*textSizes.sourceTextSize}px;min-width:0;max-width:80%;overflow-wrap:anywhere`;
    number.style.cssText = `font-size:${11*textSizes.pageNumberSize}px;white-space:nowrap`;
    footer.append(source,number);
    return footer;
  };
  const footerProbe = makeFooter(0,999);
  probe.append(footerProbe);
  container.append(probe);
  const makeRows = (lines, logicalWidth, maximumWidth, engrave, pageStarts) => lines.map(line => {
      // Keep unchanged VexFlow rows in the editor. The layout and the print
      // renderer still use the complete current measure plan.
      const saveRow = engrave && nextCache;
      const showOpeningChord = (reminderScope.system || pageStarts?.has(line.first)) && plans[line.first].openingChords;
      const rowStamp = saveRow ? JSON.stringify([line,logicalWidth,maximumWidth,Boolean(showOpeningChord),
        ...line.indices.map(index=>[score.measures[index],plans[index],rampsByMeasure[index],analysisBands?.[index],
          (score.tempoMap||[]).find(mark=>Math.abs(mark.beat-score.measures[index].start)<EPS)]),
        score.measures[line.first-1],score.measures[line.first+line.count],
        plans[line.first-1]?.segments.at(-1),plans[line.first+line.count]?.segments[0],
      ]) : null;
      const saved = saveRow && previousCache?.rows.get(line.first);
      if (saved?.stamp === rowStamp) {
        nextCache.rows.set(line.first,saved);
        return saved;
      }
      const row = element('section', 'music-line');
      row.dataset.rowStart = line.first;
      const linePlans = line.indices.map(index => plans[index]);
      if (showOpeningChord) linePlans[0] = { ...linePlans[0], chords:showOpeningChord };
      const hasHarmony=showChords&&(!changesOnly||chordOnly||linePlans.some(plan=>plan.chords.length));
      const widths = linePlans.map((plan,index) => index === 0 ? plan.startMinimumWidth : plan.minimumWidth);
      const rowWidth = Math.max(logicalWidth,line.width);
      const rowScale = Math.min(1,maximumWidth/rowWidth);
      const drawnWidth = rowWidth * rowScale;
      const remaining = rowWidth - line.width;
      const units = widths.map((value,index) => value + Math.floor((index+1)*remaining / line.count) - Math.floor(index*remaining / line.count));
      row.style.width = `${rowWidth}px`;
      if (rowScale < 1) {
        row.style.zoom = String(rowScale);
        row.dataset.rowScale = String(rowScale);
      }
      if (drawnWidth > logicalWidth + 1e-6) row.dataset.rowWidened = 'true';
      if (rowWidth > logicalWidth) row.style.marginInlineStart = `${(logicalWidth - drawnWidth)/(2*rowScale)}px`;
      row.style.gridTemplateColumns = units.map(value => `${value}px`).join(' ');
      const geometry = inkGeometry(linePlans,octaveShift,staff,tab,engravingSizes);
      const hasTechniques = linePlans.some(plan => plan.marks.length);
      const hasEndings = line.indices.some(index => hasEnding(score.measures[index]));
      const endingSpecs=line.indices.map((index,position)=>{
        const measure=score.measures[index],key=endingKey(measure),active=hasEnding(measure);
        const starts=key!==endingKey(score.measures[index-1]),ends=key!==endingKey(score.measures[index+1]);
        let end=position+1;
        while(active && end<line.count && endingKey(score.measures[line.indices[end]])===key)end++;
        return {label:endingNumbers(measure).join(', '),display:endingDisplay(measure),active,starts,ends,
          number:starts||position===0,labelWidth:Math.max(1,units.slice(position,end).reduce((sum,n)=>sum+n,0)-6)};
      });
      const endingHeight=Math.max(Math.ceil(17*textSizes.variationSize),...endingSpecs.map(spec=>
        spec.active&&spec.number ? Math.ceil(endingLineCount(canvas,spec.display,spec.labelWidth,`${11*textSizes.variationSize}px ${theme.textFamily??'system-ui'}`)*13.2*textSizes.variationSize+2) : 0));
      const gripBand = linePlans.reduce((band,plan)=>plan.chords.reduce((height,{grip})=>
        grip ? Math.max(height,Math.ceil(gripSize(grip.frets,grip.fingers).height*gripWidth/76)+4) : height,band),0);
      const preludes = [];
      for (const [position, measureIndex] of line.indices.entries()) {
        const measure = score.measures[measureIndex], plan = linePlans[position], width = units[position];
        const barlines = measureBarlines(measure,score.measures[line.indices[position-1]],score.measures[line.indices[position+1]]);
        const bar = element('div', 'music-bar');
        bar.dataset.measureIndex = measureIndex;
        bar.dataset.measure = String(measureIndex + 1);
        bar.dataset.measureLabel = measure.label ?? measureIndex + 1;
        bar.dataset.beginBarline = barlines.begins;
        bar.dataset.endBarline = barlines.ends;
        if (measure.doubleBarline === true) bar.dataset.doubleBarline = 'true';
        if (measure.finalBarline === true) bar.dataset.finalBarline = 'true';
        if (measure.repeatStart) bar.dataset.repeatStart = 'true';
        if (measure.repeatEnd) bar.dataset.repeatEnd = measure.repeatEnd === true ? '2' : measure.repeatEnd;
        if (measure.breakMark) bar.dataset.breakMark = 'true';
        if (measure.coda) bar.dataset.coda = 'true';
        if (measure.toCoda) bar.dataset.toCoda = 'true';
        if (measure.segno) bar.dataset.segno = 'true';
        if (measure.fine) bar.dataset.fine = 'true';
        if (measure.daCapo) bar.dataset.daCapo = measure.daCapo;
        if (measure.dalSegno) bar.dataset.dalSegno = measure.dalSegno;
        if (chordOnly) {
          const edge = barlines.ends === 'final' ? 'inset -4px 0 var(--sheet-accent)' : ['repeat','double'].includes(barlines.ends)
            ? 'inset -1px 0 var(--sheet-accent),inset -2px 0 white,inset -3px 0 var(--sheet-accent)'
            : barlines.ends === 'single' ? 'inset -1px 0 var(--sheet-accent)' : '';
          const doubleBegin = barlines.begins === 'double' ? 'inset 1px 0 var(--sheet-accent),inset 2px 0 white,inset 3px 0 var(--sheet-accent)' : '';
          bar.style.boxShadow = [edge,doubleBegin].filter(Boolean).join(',');
        }
        if (staff && (position === 0 || plan.cancelSignature)) bar.dataset.keySignature = plan.signature;
        const marker = element(settings.editable===true?'button':'span', 'bar-index', measure.label ?? measureIndex + 1);
        if(settings.editable===true){marker.type='button';marker.dataset.selectMeasure=measureIndex;}
        else{marker.dataset.renderMeasure=measureIndex;marker.style.pointerEvents='none';}
        marker.setAttribute('aria-label', `Maat ${measure.label ?? measureIndex + 1}`);
        if(plan.rhythmStatus){
          const {kind,amount,label:description}=plan.rhythmStatus;
          bar.dataset.measureRhythm=kind;
          bar.dataset.measureRhythmAmount=String(amount);
          bar.title=description;
          marker.title=description;
          marker.setAttribute('aria-description',description);
        }
        const repeats = [measure.repeatStart ? '𝄆' : '', measure.repeatEnd ? `𝄇${measure.repeatEnd > 2 ? measure.repeatEnd + '×' : ''}` : ''];
        if (chordOnly && plan.time) repeats.push(`${measure.numerator}/${measure.denominator}`);
        const anchor = (settings.sections || []).find(value => value.measure === measureIndex);
        const label = element('div','bar-label');
        label.style.flexWrap = 'wrap';
        label.style.minHeight = `${21 * textSizes.measureNumberSize}px`;
        marker.dataset.size = 'measureNumberSize';
        marker.style.minWidth = `${20 * textSizes.measureNumberSize}px`;
        marker.style.minHeight = `${20 * textSizes.measureNumberSize}px`;
        label.append(marker);
        if(plan.rhythmStatus){
          const delta=element('span','measure-rhythm-delta',plan.rhythmStatus.sign);
          delta.dataset.measureRhythmDelta='';delta.dataset.screenOnly='true';
          delta.title=plan.rhythmStatus.label;
          delta.setAttribute('aria-hidden','true');
          label.append(delta);
        }
        if (measure.coda) label.append(codaSymbol(textSizes.sectionSize));
        if (measure.segno) label.append(codaSymbol(textSizes.sectionSize,'segno'));
        if (measure.sectionLetter) {
          const letter = element('strong','section-letter',measure.sectionLetter);
          letter.dataset.size = 'sectionLetterSize';
          letter.style.cssText = 'padding:0 3px;border:1px solid currentColor;border-radius:2px';
          label.append(letter);
        }
        const name = measure.sectionName || anchor?.text || measure.section;
        if (name) {
          const section = element('span','form-label section-name',name);
          section.dataset.size = 'sectionSize';
          label.append(section);
        }
        if (repeats.some(Boolean)) {
          const repeat = element('span','form-label',repeats.filter(Boolean).join(' '));
          repeat.dataset.size = 'sectionSize';
          label.append(repeat);
        }
        const prelude = element('div','bar-prelude');
        prelude.style.overflowWrap = 'anywhere';
        prelude.append(label);
        if (measure.reviewRequired === true) {
          bar.dataset.reviewRequired = 'true';
          const reason = measure.reviewReason || 'De herkenning van deze maat is onvolledig. Vergelijk de maat met de oorspronkelijke bron.';
          const page = Number.isInteger(measure.sourcePage) && measure.sourcePage > 0 ? ` · p. ${measure.sourcePage}` : '';
          const mark = element('strong','bar-annotation source-review-warning',`Controleer bron${page}`);
          mark.title = reason;
          mark.setAttribute('aria-label',`Controleer bron. ${reason}`);
          mark.style.cssText = 'display:table;max-width:100%;box-sizing:border-box;border:1px solid currentColor;border-radius:3px;padding:1px 4px;margin:0 3px 3px;line-height:1.35';
          prelude.append(mark);
        }
        if (measure.breakMark) {
          const mark = element('strong','bar-annotation break-mark','Break');
          mark.style.cssText = 'display:table;border:1px solid var(--sheet-accent);border-radius:3px;color:var(--sheet-accent);margin:0 3px 3px';
          prelude.append(mark);
        }
        preludes.push(prelude);
        bar.append(prelude);
        const change = (score.tempoMap || []).find(tempo => Math.abs(tempo.beat - measure.start) < EPS);
        if (change && measureIndex > 0) prelude.append(element('div', 'tempo-mark', `♩ = ${Number(Number(change.bpm).toFixed(2))}`));
        for(const ramp of rampsByMeasure[measureIndex]){
          const mark=element('div','tempo-mark tempo-ramp',ramp.label);
          mark.dataset.tempoRamp=ramp.kind;mark.dataset.rampBeat=String(ramp.beat);
          mark.style.fontStyle='italic';
          prelude.append(mark);
        }
        if (measure.toCoda) {
          const mark = element('div','bar-annotation to-coda');
          mark.append(element('span','to-coda-label',toCodaLabel(measure)));
          mark.dataset.toCodaMark = 'true';
          mark.dataset.placement = 'end';
          prelude.append(mark);
        }
        for(const [kind,text] of [['fine',measure.fine?fineLabel(measure):''],['navigation',navigationLabel(measure)]]){
          if(!text)continue;
          const mark=element('div',`bar-annotation ${kind}-direction`);
          mark.style.textAlign='right';
          mark.append(element('span',`${kind}-label`,text));
          mark.dataset.navigationMark=kind;
          mark.dataset.placement='end';
          prelude.append(mark);
        }
        if (measure.text && !isNavigationLabel(measure.text,measure)) {
          const text=element('div','bar-annotation measure-text',measure.text);
          if(settings.editable){text.dataset.selectText=measureIndex;text.setAttribute('role','button');text.tabIndex=0;text.setAttribute('aria-pressed','false');}
          prelude.append(text);
        }
        const annotations = (settings.annotations || []).filter(note => note.measure === measureIndex);
        for (const note of annotations) {
          if (isNavigationLabel(note.text,measure)) continue;
          prelude.append(element('div','bar-annotation',note.text));
        }
        const analysis=analysisBands?.[measureIndex];
        if(analysis&&(analysis.key||analysis.rows.length))prelude.append(analysisBand(analysis));
        for (const node of label.children) node.style.fontSize = `${11 * textSizes[node.dataset.size]}px`;
        for (const node of label.querySelectorAll('.form-label')) {
          node.style.minWidth = '0';
          node.style.maxWidth = '100%';
          node.style.overflowWrap = 'anywhere';
        }
        for (const node of prelude.children) if (node !== label&&!node.matches('.score-theory-band')) {
          node.dataset.size = 'annotationSize';
          node.style.fontSize = `${11 * textSizes.annotationSize}px`;
        }
        if (hasEndings) {
          bar.append(endingBracket({ ...endingSpecs[position],height:endingHeight,textScale:textSizes.variationSize,fontFamily:theme.textFamily??'system-ui' }));
        }
        const harmony = hasHarmony ? element('div','harmony') : null;
        const aboveTab = harmony && settings.chordPosition === 'above-tab' && staff && tab;
        const tech = hasTechniques ? element('div','technique-marks') : null;
        if (!engrave) {
          if (harmony) { sizeMarkRow(harmony,true,textSizes.chordSize,gripBand); bar.append(harmony); }
          if (staff || tab) {
            const placeholder = element('div');
            placeholder.style.height = `${(geometry.staffHeight + geometry.tabHeight) * engravingScale}px`;
            bar.append(placeholder);
          }
          if (tech) { sizeMarkRow(tech,false,textSizes.techniqueSize); bar.append(tech); }
        } else {
          if (harmony && !aboveTab) bar.append(harmony);
          const attacks = chordOnly ? [{ beat:measure.start,x:6 },{ beat:measure.start+measure.length,x:width-7 }] : drawMeasure(bar,measure,width,plan,geometry,{
            staff,tab,first:position === 0,piano:instrument.program<8,octaveShift,aboveTab,harmony,engravingScale,sizes:engravingSizes,editable:settings.editable,theme,barlines,entryContext:{part:soundingScore.parts[0],score:soundingScore,settings},
            previousPlan:plans[measureIndex-1],nextPlan:plans[measureIndex+1],
          });
          if (settings.editable===true) bar.dataset.playbackAnchors=JSON.stringify(attacks.map(({beat,x})=>[beat,x]));
          if (measure.fine&&measure.fineOffset!==undefined) {
            const mark=prelude.querySelector('[data-navigation-mark="fine"]');
            const x=anchorAt(measure.start+measure.fineOffset,attacks);
            mark.style.width=`${Math.min(width,Math.max(28,x))}px`;
            mark.dataset.placement='beat';
          }
          if (harmony) {
            positionMarks(harmony,plan.chords,attacks,width,true,textSizes.chordSize,theme,{band:gripBand,placement:gripPlacement,width:gripWidth},settings.editable);
            if (chordOnly && !plan.chords.length) harmony.append(element('span','continuation','·'));
          }
          if (tech) bar.append(positionMarks(tech,plan.marks,attacks,width,false,textSizes.techniqueSize));
        }
        row.append(bar);
      }
      const result = {row,preludes,rowScale};
      if (saveRow) nextCache.rows.set(line.first,{...result,stamp:rowStamp});
      return result;
  });
  const contentHeight = paperHeight - 2 * margin - Math.max(Math.ceil(27*Math.max(1,textScale)),footerProbe.offsetHeight+8);
  const height = node => (node?.offsetHeight || 0) + (node ? parseFloat(getComputedStyle(node).marginBottom) || 0 : 0);
  const firstCapacity = contentHeight - height(firstHeader);
  const runningHeight = contentHeight - height(runningHeader);
  const requestedWidth = Math.floor(availableWidth * staffWidth);
  const smallestManualRowScale = .9;
  const calculate = (scale, measuresPerLine) => {
    // Work in unscaled notation units. The printable size of this block is width * scale.
    const width = Math.max(Math.floor(requestedWidth / scale),widest);
    const maximumWidth = Math.max(width,Math.floor(availableWidth / scale));
    const horizontal = planLines(score.measures, { ...settings, measuresPerLine, availableWidth:width,
      explicitAvailableWidth:Math.floor(maximumWidth / smallestManualRowScale),
      measureWidths:widthPlan, firstMeasureWidths:startWidthPlan });
    const measuringRows = makeBlock('music-lines',width,scale);
    const measuringLegend = makeBlock('legend-layout',width,scale);
    const rows = makeRows(horizontal.lines,width,maximumWidth,false);
    const pageOnly = reminderScope.page && !reminderScope.system;
    const openingLines = pageOnly ? horizontal.lines.filter(line=>plans[line.first].openingChords) : [];
    const openingRows = makeRows(openingLines,width,maximumWidth,false,new Set(openingLines.map(line=>line.first)));
    measuringRows.append(...[...rows,...openingRows].map(({ row }) => row));
    probe.append(measuringRows,measuringLegend);
    const legendPages = [];
    let legend;
    const legendHeight = node => Math.ceil(height(node) * scale);
    try {
      const preludeSizes = rows.map(({ preludes }) => Math.max(...preludes.map(prelude => prelude.offsetHeight)));
      const heightOf = ({ row,rowScale }) => Math.ceil(row.offsetHeight * rowScale * scale + 1);
      const rowHeights = rows.map(heightOf);
      const pageVariants = new Map(openingLines.map(({first},index)=>[first,heightOf(openingRows[index])]));
      const openingRowHeights = horizontal.lines.map(({first},index)=>pageVariants.get(first)??rowHeights[index]);
      if ([rowHeights,openingRowHeights].some(heights=>heights.some(height=>height>runningHeight))) return { scale,count:Infinity };
      if (legendItems.length) {
        const columns = Math.max(1,Math.floor((width - 8)/Math.max(90,76*legendSizes.gripSize+14)));
        const first = fitLegend(measuringLegend,legendItems,columns,firstCapacity - 1,false,part.capo,legendHeight,legendSizes);
        legend = first.section;
        let index = first.count;
        while (index < legendItems.length) {
          const next = fitLegend(measuringLegend,legendItems.slice(index),columns,runningHeight,Boolean(legend || legendPages.length),part.capo,legendHeight,legendSizes);
          if (!next.count) throw new Error('Een akkoorddiagram past niet op het gekozen papier.');
          legendPages.push(next.section);
          index += next.count;
        }
      }
      const firstHeight = firstCapacity - legendHeight(legend);
      const pagination = target ? { rowsPerPage:'auto',pageOverrides:[] } : settings;
      const vertical = planPages(horizontal.lines,{ ...pagination,availableHeight:runningHeight,firstPageHeight:firstHeight,rowHeights,openingRowHeights,gap });
      return { scale,width,maximumWidth,horizontal,vertical,legend,legendPages,preludeSizes,rowHeights,openingRowHeights,count:vertical.pages.length+legendPages.length };
    } finally {
      measuringRows.remove();
      measuringLegend.remove();
    }
  };

  let layout;
  let resizedForHeight = false;
  const shrink = (baseScale, measuresPerLine, pageLimit) => {
    let low = Math.min(.25,baseScale), high = baseScale;
    let result = calculate(low,measuresPerLine);
    const fits = plan => Number.isFinite(plan.count) && plan.count <= pageLimit;
    if (fits(result)) {
      for (let attempt = 0; attempt < 6; attempt++) {
        const candidate = calculate((low+high)/2,measuresPerLine);
        if (fits(candidate)) { result = candidate; low = candidate.scale; }
        else high = candidate.scale;
      }
    }
    return result;
  };
  try {
    const preferred = settings.measuresPerLine ?? 4;
    const baseScale = Math.min(1,availableWidth / widest);
    const firstCount = target ? Math.max(1,Math.min(preferred,Math.floor(score.measures.length/target))) : preferred;
    layout = calculate(baseScale,firstCount);
    if (target && layout.count > target) {
      layout = calculate(baseScale,32);
      if (layout.count > target) layout = shrink(baseScale,32,target);
    } else if (!target && !Number.isFinite(layout.count)) {
      layout = shrink(baseScale,preferred,Infinity);
      resizedForHeight = true;
    }
  } finally { probe.remove(); }
  if (!Number.isFinite(layout.count)) throw new Error('Een muziekregel past niet op het papier. Kies een grotere bladruimte of verklein de noten.');

  const { scale,width,maximumWidth,horizontal,vertical,legend,legendPages,preludeSizes } = layout;
  const musicPages = target && layout.count < target
    ? placeOnPages(vertical.pages,target-legendPages.length,{...layout,availableHeight:runningHeight,gap})
    : vertical.pages;
  const pageStarts = reminderScope.page ? new Set(musicPages.map(page=>horizontal.lines[page.firstRow]?.first)) : undefined;
  const rows = makeRows(horizontal.lines,width,maximumWidth,true,pageStarts).map(({ row,preludes },index) => {
    for (const prelude of preludes) prelude.style.minHeight = `${preludeSizes[index]}px`;
    return row;
  });
  if (width * scale > requestedWidth + 1) warnings.add('De balken zijn verbreed zodat de dichtst genoteerde maat volledig zichtbaar blijft.');
  if (horizontal.lines.some(line => line.width > maximumWidth)) {
    warnings.add('Sommige aangepaste regels zijn licht verkleind om de maten binnen de paginamarges te plaatsen.');
  }
  if (!target) for (const warning of [...horizontal.warnings,...vertical.warnings]) warnings.add(warning);
  else for (const line of horizontal.lines.filter(line => line.explicit && line.count < line.requested)) {
    warnings.add(`Regel vanaf maat ${score.measures[line.first].label ?? line.first+1}: ${line.count} van ${line.requested} maten passen.`);
  }
  const pages = [];
  const pageCount = musicPages.length + legendPages.length;
  if (target && pageCount !== target) warnings.add(pageCount > target
    ? `De volledige partij past op minimaal ${pageCount} pagina’s met deze zichtbare onderdelen en grootte-instellingen.`
    : `Deze partij heeft genoeg muziekregels voor ${pageCount === 1 ? '1 pagina' : `${pageCount} pagina’s`}.`);
  if (resizedForHeight) warnings.add(`De bladinhoud is verkleind tot ${Math.round(scale*100)}% van de gekozen grootte zodat te hoge regels volledig binnen het papier passen.`);
  if (scale < .65 && !resizedForHeight) warnings.add(`De notatie staat op ${Math.round(scale*100)}% van de gekozen grootte. ${target ? 'Kies meer pagina’s voor een beter leesbaar blad.' : 'Liggend papier kan meer ruimte geven.'}`);
  const withFooter = (paper,index) => {
    paper.append(makeFooter(index,pageCount));
    return paper;
  };
  for (const [index,page] of musicPages.entries()) {
    const paper = makePaper(scale);
    paper.append(index ? makeHeader(false) : firstHeader);
    if (!index && legend) {
      const block = makeBlock('legend-layout',width,scale);
      block.append(legend);
      paper.append(block);
    }
    const music = makeBlock('music-lines',width,scale);
    music.append(...rows.slice(page.firstRow,page.firstRow + page.count));
    paper.append(music);
    pages.push(withFooter(paper,index));
  }
  for (const section of legendPages) {
    const paper = makePaper(scale);
    const block = makeBlock('legend-layout',width,scale);
    block.append(section);
    paper.append(makeHeader(false),block);
    pages.push(withFooter(paper,pages.length));
  }
  container.classList.toggle('landscape', landscape);
  container.replaceChildren(...pages);
  if (nextCache) cachedSheetEngraving.set(container,nextCache);
  else cachedSheetEngraving.delete(container);
  return { pages: pages.length, measures: score.measures.length, warnings: [...warnings],
    ...(resizedForHeight ? { automaticScale:scale } : {}),
    ...(target ? { fit:{ target,scale,reached:pageCount === target } } : {}) };
}

const ensembleScale = .79;

function compactEnsembleStaves(holders) {
  for(const bars of holders)for(const kind of ['staff','tab']){
    const staves=bars.flatMap(bar=>[...bar.querySelectorAll(`.engraving.${kind} svg`)]);
    if(!staves.length)continue;
    const bounds=staves.map(svg=>svg.getBBox());
    // Crop only empty vertical space. All SVGs in a track keep the same
    // origin and size, so barlines, beams and pitch positions stay aligned.
    const top=Math.floor(Math.min(...bounds.map(box=>box.y))-5);
    const bottom=Math.ceil(Math.max(...bounds.map(box=>box.y+box.height))+5);
    if(!Number.isFinite(top)||!Number.isFinite(bottom)||bottom<=top+10)continue;
    for(const svg of staves){
      const {width,height}=svg.viewBox.baseVal;
      if(width<=0||height<=0||bottom-top>=height)continue;
      svg.setAttribute('viewBox',`0 ${top} ${width} ${bottom-top}`);
      svg.style.height=`${(bottom-top)*ensembleScale}px`;
    }
  }
}

function prepareEnsembleTrack({score,settings={}}, reference) {
  const genre=settings.projectGenre??score.projectGenre;
  const written=sharpWrittenScore(scoreInWrittenPitch(score),genre),part=written.parts[0];
  const instrument=notationInstrument(part,settings),chordOnly=settings.notation==='chords';
  const style=Object.hasOwn(styles,settings.sheetStyle)?settings.sheetStyle:'standard';
  const theme={...styles[style],...notationFonts(settings)};
  const sizes={stringCount:instrument.stringCount,noteFactor:1,fretFactor:1,staffSpacing:.84,tabSpacing:.8};
  const showChords=chordOnly||settings.showChords!==false;
  const notes=chordOnly?null:indexNotesByMeasure(part.notes??[],reference);
  const chordEvents=showChords?[...(part.chords??[])].sort((a,b)=>a.beat-b.beat):[];
  const chords=chordChangesOnlyEnabled(settings)?chordChanges(chordEvents):chordEvents;
  const reminderScope=chordReminderScope(settings),textScale=.84;
  const chordMark=chord=>({...chord,label:genrePitchText(formatChordLabel(chord.symbol,style),genre)});
  const chordBuckets=indexChordDisplay(reference,chordEvents,chords).map(({chords:events,reminder})=>{
    const printed=events.map(chordMark);
    const opening=reminderScope.system&&reminder
      ? [{ ...chordMark(reminder.source), beat:reminder.beat, reminder:true, carried:reminder.carried }, ...printed]
      : printed;
    return { printed:reminderScope.measure?opening:printed, opening };
  });
  const native=part.measures??written.measures;
  const staffFrames=chordOnly?[]:planStaffClefs(part,native,reference,instrument,settings);
  let nativeIndex=-1,activeKey={key:part.key??written.key,mode:part.mode??written.mode},lastSignature=genreSignature(activeKey,genre);
  const measures=[],frames=[],nativeIndices=[];
  for(const [index,bar] of reference.entries()){
    while(native[nativeIndex+1]?.start<=bar.start+EPS){
      const current=native[++nativeIndex];
      if(current.key||current.mode)activeKey={key:current.key??activeKey.key,mode:current.mode??activeKey.mode};
    }
    const source=native[nativeIndex],aligned=source&&nearBeat(source.start,bar.start)&&nearBeat(source.length,bar.length);
    const measure=aligned?{...source,numerator:bar.numerator,denominator:bar.denominator}:{start:bar.start,length:bar.length,numerator:bar.numerator,denominator:bar.denominator};
    measures.push(measure);
    nativeIndices.push(nativeIndex);
    const signature=instrument.percussion?'C':genreSignature(activeKey,genre);
    const previous=reference[index-1],time=!previous||previous.numerator!==bar.numerator||previous.denominator!==bar.denominator;
    const rockKey=instrument.percussion?'':rockExplicitKey(activeKey,genre);
    frames.push({signature,cancelSignature:index&&signature!==lastSignature?lastSignature:undefined,rockKey,clef:instrument.clef,time,
      percussion:instrument.percussion,stringCount:instrument.stringCount});
    lastSignature=signature;
  }
  const cached=[];
  const planAt=(index,opening=false)=>{
    if(index<0||index>=measures.length)return null;
    if(!cached[index]){
      const measure=measures[index],framesAt=frames[index];
      const restContext={partId:part.id,measureIndex:nativeIndices[index]};
      const {segments}=chordOnly?{segments:[]}:measureSegments(notes[index],measure,[],restContext);
      const base={...framesAt,segments,chords:chordBuckets[index].printed,marks:techniqueMarks(segments,{staff:instrument.staff}),beams:planBeams(segments,measure)};
      cached[index]=chordOnly?base:engravingPlan(base,staffFrames[index],notes[index],measure,restContext);
    }
    const plan=cached[index],openingChords=chordBuckets[index].opening;
    return opening&&openingChords!==plan.chords?{...plan,chords:openingChords}:plan;
  };
  return {instrument,sizes,theme,measures,planAt,textScale};
}

/** Prepare compact, written-pitch tracks once, then engrave each visible system
 * with one VexFlow formatter per measure, shared by every staff and TAB lane. */
export function createEnsembleEngraver(tracks, reference, {compact=false}={}) {
  const prepared=tracks.map(track=>prepareEnsembleTrack(track,reference));
  const canvas=document.createElement('canvas').getContext('2d');
  const markRows=(track,plan)=>{
    for(const chord of plan.chords)chord.width??=Math.max(18,textWidth(canvas,chord.label,chordFont(track.textScale,track.theme))+10);
    for(const mark of plan.marks)mark.width??=textWidth(canvas,mark.label,techFont(track.textScale,track.theme))+7;
  };
  return {
    draw(indices, minimumWidth, holders) {
      const nominal=1000;
      const rows=prepared.map(track=>{
        const plans=indices.map((index,column)=>track.planAt(index,column===0));
        for(const plan of plans)markRows(track,plan);
        const {staff,tab,octaveShift}=track.instrument;
        return {...track,plans,geometry:inkGeometry(plans,octaveShift,staff,tab,track.sizes),
          harmony:plans.some(plan=>plan.chords.length),techniques:plans.some(plan=>plan.marks.length)};
      });
      const minimums=indices.map((index,column)=>{
        const voices=[];
        let labelWidth=92;
        for(const row of rows){
          const {staff,tab,octaveShift}=row.instrument,measure=row.measures[index],plan=row.plans[column];
          labelWidth=Math.max(labelWidth,spacingWidth(plan.chords),spacingWidth(plan.marks));
          for(const {lane,isTab} of notationLanes(plan,staff,tab)){
            const stave=staveFor(measure,nominal,isTab,column===0,lane,isTab?row.geometry:row.geometry.staffGeometry?.get(lane.staffNumber)??row.geometry);
            voices.push(makeVoice(stave,measure,isTab,lane.signature,octaveShift,lane.segments,isTab&&!staff,row.sizes,lane));
          }
        }
        if(!voices.length)return labelWidth;
        const {start,end,formatter,tickables}=alignVoices(voices);
        return Math.ceil(Math.max(labelWidth,(start+nominal-end+formatter.preCalculateMinTotalWidth(tickables)+22)*ensembleScale));
      });
      const remaining=Math.max(0,minimumWidth-minimums.reduce((sum,width)=>sum+width,0));
      const widths=minimums.map((width,index)=>width+Math.floor((index+1)*remaining/minimums.length)-Math.floor(index*remaining/minimums.length));
      const grandStaves=[];
      const anchors=indices.map((index,column)=>{
        const width=widths[column],first=column===0,referenceBar=reference[index];
        const layers=rows.map((row,rowIndex)=>{
          const holder=holders[rowIndex][column],measure=row.measures[index],plan=row.plans[column];
          holder.style.setProperty('--ink',row.theme.ink);
          holder.style.setProperty('--sheet-accent',row.theme.accent);
          const harmony=row.harmony?element('div','harmony'):null;
          if(harmony)holder.append(harmony);
          const {staff,tab,octaveShift}=row.instrument;
          const opts={staff,tab,first,octaveShift,sizes:row.sizes,theme:row.theme,engravingScale:ensembleScale,selectable:true,
            previousPlan:row.planAt(index-1),nextPlan:row.planAt(index+1),
            barlines:measureBarlines(measure,first?null:row.measures[index-1],column===indices.length-1?null:row.measures[index+1])};
          const voices=makeMeasureVoices(holder,measure,width,plan,row.geometry,opts);
          return {row,holder,measure,plan,opts,voices,harmony};
        });
        const voices=layers.flatMap(layer=>layer.voices);
        let points=[{beat:referenceBar.start,x:6},{beat:referenceBar.start+referenceBar.length,x:width-7}];
        if(voices.length){
          const format=alignVoices(voices);
          format.formatter.format(format.tickables,Math.max(16,format.end-format.start-15));
          points=rhythmicAnchors(voices,referenceBar,format,ensembleScale);
        }
        for(const {row,holder,measure,plan,opts,voices:trackVoices,harmony} of layers){
          engraveMeasureVoices(trackVoices,measure,width,plan,opts);
          if(first&&row.instrument.program<8)grandStaves.push({voices:trackVoices,theme:row.theme});
          if(harmony)positionMarks(harmony,plan.chords,points,width,true,row.textScale,row.theme,undefined,true);
          if(row.techniques)holder.append(positionMarks(element('div','technique-marks'),plan.marks,points,width,false,row.textScale,row.theme));
        }
        return points.map(({beat,x})=>[beat,x]);
      });
      if(compact)compactEnsembleStaves(holders);
      for(const {voices,theme} of grandStaves)drawGrandStaffBrace(voices,ensembleScale,theme);
      return {widths,anchors};
    },
  };
}
