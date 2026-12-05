import {isDataRecord as object,validateScoreShape} from './core/music-model.ts';
import {readProjectBytes,readProjectRecord} from './core/project-boundary.ts';
import {validateFineOffset,validatePerformanceOrder} from './navigation.mjs';
import {validateBeamMetadata} from './beam-metadata.mjs';
import {validatePhraseData} from './phrase-data.mjs';
import {validEndingText,validateEndingText} from './ending-data.mjs';
import {preferenceFields} from './harmony-preferences.mjs';
import {validHarmonyContexts} from './harmony-contexts.mjs';
import {validStrumming} from './strumming.mjs';
import {validateNoteExpression,validateNoteExpressionOverrides,noteExpressionBendTarget} from './note-expression.mjs';
import {validateCompositionEdits} from './composition-model.mjs';

import {playbackPreset,CLEFS} from './instruments.mjs';
import {validSourceNotation} from './source-notation.mjs';
import {MAX_STAVES,validStaffClef,validStaffClefEdits} from './staff-clefs.mjs';
import {isWrittenTransposition} from './written-part.mjs';
import {CLICK_OFFSET_MS} from './practice.mjs';
import {validPracticeMix} from './practice-mix.mjs';
import {isTempoLadder} from './practice-tempo-ladder.mjs';
import {sheetSizes} from './sheet-sizes.mjs';
import {projectGenres} from './project-genre.mjs';
import {validSourceReview} from './source-review-marks.mjs';

const finite = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const text = value => typeof value === 'string' && value.length <= 1000;
const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const choice = (...values) => value => values.includes(value);
const flag = value => typeof value === 'boolean';
const beat = value => finite(value,0,50000);
const family = choice('auto','open','barre','power','shell');
const neck = value => value==='auto'||integer(value,1,21);
const key = value => typeof value==='string'&&/^[A-G](?:[#♯]{1,2}|[b♭]{1,2})?$/.test(value);
const sheetSizeFields = Object.fromEntries(sheetSizes.map(({name,min,max,step})=>[
  name,value=>finite(value,min,max)&&(step!==1||Number.isInteger(value)),
]));

function optional(row,field,test){
  return !Object.hasOwn(row,field)||test(row[field]);
}

const rows = (limit, valid) => value => Array.isArray(value) && value.length<=limit &&
  value.every(item=>object(item)&&valid(item));

const uniqueBy = (items, field) => new Set(items.map(item=>item[field])).size===items.length;

function settingsAreValid(settings, measureCount){
  if(!object(settings))return false;
  const shape = {
    mode:choice('original','melody','accompaniment','combined'), targetKey:key,
    tempo:value=>finite(value,15,1000), capo:value=>integer(value,0,12), maxFret:value=>integer(value,0,24),
    family, neckPosition:neck, inversions:flag,
    tempoOverrides:value=>rows(64,item=>integer(item.measure,1,measureCount)&&finite(item.bpm,15,1000)&&optional(item,'transition',choice('step','linear'))&&optional(item,'beforeBpm',value=>finite(value,15,1000))&&(!Object.hasOwn(item,'beforeBpm')||item.transition==='linear'))(value)&&uniqueBy(value,'measure'),
    tuning:value=>choice('source','standard','drop-d','dadgad','open-g')(value)||Array.isArray(value)&&value.length>=1&&value.length<=12&&value.every(note=>integer(note,0,127)),
    clef:choice(...CLEFS,'G','F','C','TAB'),clefLine:value=>integer(value,1,5),
    writtenOctaveShift:value=>integer(value,-24,24)&&value%12===0,
    entryDrumPitch:value=>integer(value,0,127),
    notation:choice('both','staff','tab','chords'), orientation:choice('portrait','landscape'), paperSize:choice('a4','letter'), printTheory:flag,
    chordPosition:choice('above','above-tab'), chordLegend:flag, legendOrder:choice('appearance','alphabetical'), showChords:flag, chordsOnChangeOnly:flag,
    chordsOnEveryMeasure:flag, chordsOnEverySystem:flag, chordsOnEveryPage:flag,
    chordGripDisplay:choice('none','inline','overview','both'), chordGripPlacement:choice('above','below'),
    fitPages:value=>integer(value,0,40), ...sheetSizeFields,
    sheetStyle:text, title:text, subtitle:text,
    titleFont:choice('DM Sans','Manrope','Arial','Georgia','Times New Roman','Consolas'),
    textFont:choice('DM Sans','Manrope','Arial','Georgia','Times New Roman','Consolas'),
    chordFont:choice('DM Sans','Manrope','Arial','Georgia','Times New Roman','Consolas'),
    measuresPerLine:value=>integer(value,1,32), rowsPerPage:value=>value==='auto'||integer(value,1,32),
    margin:value=>finite(value,24,100), systemGap:value=>finite(value,7,34),
    walkdownGenre:text,
    annotations:rows(2000,item=>integer(item.measure,0,1999)&&text(item.text)),
    sections:rows(2000,item=>integer(item.measure,0,1999)&&text(item.text)),
    lineBreaks:value=>Array.isArray(value)&&value.length<measureCount&&
      value.every(index=>integer(index,1,measureCount-1))&&new Set(value).size===value.length,
    lineOverrides:value=>rows(2000,item=>integer(item.startMeasure,0,measureCount-1)&&integer(item.count,1,32))(value)
      &&uniqueBy(value,'startMeasure'),
    pageOverrides:value=>rows(2000,item=>integer(item.page,1,2000)&&integer(item.count,1,32))(value)
      &&uniqueBy(value,'page'),
    chordRootOverrides:rows(5000,item=>beat(item.beat)&&key(item.root)),
    noteOverrides:value=>rows(90000,item=>text(item.id)&&item.id.length>0&&integer(item.shift,-127,127))(value)&&uniqueBy(value,'id'),
    chordSymbolOverrides:value=>rows(25000,item=>text(item.id)&&item.id.length>0&&typeof item.symbol==='string'&&item.symbol.trim().length>0&&item.symbol.length<=60&&
      optional(item,'transposition',value=>integer(value,-6,5)))(value)&&uniqueBy(value,'id'),
    measureOverrides:value=>rows(measureCount,item=>integer(item.measure,0,measureCount-1)&&
      optional(item,'beginBarline',choice('single','double','none'))&&optional(item,'endBarline',choice('single','double','final','none'))&&
      optional(item,'breakMark',flag)&&optional(item,'repeatStart',flag)&&optional(item,'coda',flag)&&optional(item,'toCoda',flag)&&
      optional(item,'repeatEnd',value=>value===0||integer(value,2,16))&&
      optional(item,'volta',value=>Array.isArray(value)&&value.length<=16&&value.every(pass=>integer(pass,1,16))&&new Set(value).size===value.length)&&
      optional(item,'endingText',validEndingText)&&
      ['sectionLetter','sectionName','text'].every(field=>optional(item,field,value=>typeof value==='string'&&value.length<=120)))(value)&&uniqueBy(value,'measure'),
    harmonyOverrides:rows(5000,item=>beat(item.startBeat)&&beat(item.endBeat)&&item.startBeat<=item.endBeat&&
      optional(item,'family',family)&&optional(item,'inversions',flag)&&optional(item,'neckPosition',neck)&&
      optional(item,'inherit',value=>Array.isArray(value)&&value.length<=3&&new Set(value).size===value.length&&
        value.every(field=>preferenceFields.includes(field)))),
    harmonyContexts:validHarmonyContexts, sourceReview:validSourceReview,
    fingeringOverrides:value=>rows(5000,item=>beat(item.beat)&&Array.isArray(item.fingers)&&item.fingers.length===6&&item.fingers.every(finger=>integer(finger,0,4)))(value)&&uniqueBy(value,'beat'),
    voicingOverrides:value=>rows(5000,item=>beat(item.beat)&&Array.isArray(item.frets)&&item.frets.length===6&&item.frets.every(fret=>fret===null||integer(fret,0,24)))(value)&&uniqueBy(value,'beat'),
    expressionOverrides:value=>{try{validateNoteExpressionOverrides(value);return true;}catch{return false;}},
    walkdownChoices:rows(5000,item=>text(item.id)&&choice('apply','skip')(item.action)&&
      optional(item,'variant',value=>value===null||text(value))&&optional(item,'texture',choice('notes','chords','combined'))),
    range:value=>value===null||object(value)&&beat(value.startBeat)&&beat(value.endBeat)&&value.startBeat<value.endBeat,
  };
  return Object.entries(shape).every(([field,test])=>optional(settings,field,test));
}

const count = value=>integer(value,0,100000);
const practiceMode=choice('score','metronome','manual');
const attemptShape = {
  when:text, partId:text, mode:practiceMode, bpm:value=>finite(value,3,2000),
  firstMeasure:value=>integer(value,1,2000), lastMeasure:value=>integer(value,1,2000),
  matched:count, uncertain:count, different:count, missed:count, extra:count, total:count,
  offsetMs:value=>value===null||finite(value,-1000,1000), timingErrorMs:value=>value===null||finite(value,0,1000),
  issues:rows(2000,item=>integer(item.measure,1,2000)&&['early','late','different','missed'].every(field=>optional(item,field,count))),
};

const presetIsValid=value=>{try{playbackPreset(value);return typeof value==='string';}catch{return false;}};

function practiceIsValid(practice){
  if(!object(practice))return false;
  const shape={
    instrumentPreset:presetIsValid,
    mix:validPracticeMix,
    bpm:value=>finite(value,15,1000), firstMeasure:value=>integer(value,1,2000), lastMeasure:value=>integer(value,1,2000),
    tempoPercent:value=>finite(value,20,200), countInBars:value=>integer(value,0,4), tempoLadder:isTempoLadder,
    metronomeNumerator:value=>integer(value,1,32),metronomeDenominator:choice(1,2,4,8,16,32,64),
    clickOffsetMs:value=>integer(value,CLICK_OFFSET_MS.min,CLICK_OFFSET_MS.max),
    instrumentProgram:value=>integer(value,0,127),
    loops:value=>value===null||Number.isSafeInteger(value)&&value>=1,loopCountSet:flag,loopLocked:flag,followTempo:flag, latencyMs:value=>finite(value,-300,400), manual:text, mode:practiceMode, click:flag, backing:flag,
    tempoEdits:rows(64,item=>integer(item.measure,1,2000)&&finite(item.bpm,15,1000)&&optional(item,'transition',choice('step','linear'))),
    attempts:rows(100,item=>text(item.partId)&&finite(item.bpm,3,2000)&&
      ['matched','uncertain','different','missed'].every(field=>count(item[field]))&&
      Object.entries(attemptShape).every(([field,test])=>optional(item,field,test))),
  };
  return Object.entries(shape).every(([field,test])=>optional(practice,field,test));
}

/** @param {unknown} score @returns {import('./core/music-model.ts').Score} */
export function verifyScore(score,{archived=false}={}) {
  validateScoreShape(score);
  if(!optional(score,'projectGenre',choice(...projectGenres)))throw Error('Kies een geldig projectgenre.');
  verifyMeasureMetadata(score.measures);
  if(Object.hasOwn(score,'noteCompositionEdits')){
    const record=score.noteCompositionEdits;
    if(!object(record)||record.version!==1||!text(record.partId)||!object(record.originalPart)||record.originalPart.id!==record.partId||!Array.isArray(record.originalPart.notes)||!Array.isArray(record.originalPart.chords)||!Array.isArray(record.operations)||record.operations.length>200||record.operations.some(row=>!object(row)||!text(row.type)||!integer(row.notes,0,90000)||!Array.isArray(row.measures)||row.measures.some(index=>!integer(index,0,1499)))||JSON.stringify(record).length>12000000)throw Error('Het archief van de nootbewerkingen is ongeldig.');
    verifyScore({title:'Oorspronkelijke partij',tempo:score.tempo,measures:score.measures,parts:[record.originalPart]},{archived:true});
    if(Object.hasOwn(record,'originalParts')){if(!Array.isArray(record.originalParts)||record.originalParts.length>127)throw Error('Het partijenarchief is ongeldig.');verifyScore({title:'Oorspronkelijke partijen',tempo:score.tempo,measures:score.measures,parts:[record.originalPart,...record.originalParts]},{archived:true});}
  }
  if(Object.hasOwn(score,'compositionEdits'))validateCompositionEdits(score.compositionEdits);
  if(Object.hasOwn(score,'performanceOrder'))validatePerformanceOrder(score.performanceOrder,score.measures.length);
  for (const part of score.parts) {
    if(!archived&&!optional(part,'audioSourceIndex',index=>integer(index,0,(score.audioAnalysis?.sources.length??0)-1)))throw Error('Een partij verwijst naar een onbekende audio-opname.');
    if(!optional(part,'program',value=>integer(value,0,127))||!optional(part,'midiProgram',value=>integer(value,0,127))||!optional(part,'channel',value=>integer(value,0,15))||
      !optional(part,'percussion',flag)||!optional(part,'independent',flag)||!optional(part,'clef',choice(...CLEFS,'G','F','C','TAB'))||!optional(part,'clefLine',value=>integer(value,1,5))||!optional(part,'staves',value=>integer(value,1,MAX_STAVES))||
      !optional(part,'tuning',value=>Array.isArray(value)&&value.length>=1&&value.length<=12&&value.every(n=>integer(n,0,127)))||!optional(part,'writtenOctaveShift',v=>integer(v,-24,24)&&v%12===0)||!optional(part,'defaultDrumPitch',v=>integer(v,0,127))||!optional(part,'sourceNotation',validSourceNotation))throw Error('De instrumentgegevens van de partij zijn ongeldig.');
    if(!optional(part,'notationTransposition',isWrittenTransposition))throw Error('De geschreven instrumenttranspositie is ongeldig.');
    if(part.notes.some(note=>!optional(note,'stem',choice('up','down','none','double'))))throw Error('De compositie bevat een ongeldige stem of stokrichting.');
    if(part.measures!=null)verifyMeasureMetadata(part.measures);
    if(!optional(part,'staffClefEdits',edits=>validStaffClefEdits(edits,part,part.measures??score.measures,{requireOnGrid:!archived||Boolean(part.measures)})))throw Error('De bewerkte sleutels van de partij zijn ongeldig.');
    if(Object.hasOwn(part,'performanceOrder'))validatePerformanceOrder(part.performanceOrder,(part.measures??score.measures).length);
    if(Object.hasOwn(score,'performanceOrder')&&part.measures&&!part.independent&&!Object.hasOwn(part,'performanceOrder'))validatePerformanceOrder(score.performanceOrder,part.measures.length);
    if(part.chords.some(chord=>!optional(chord,'strumming',validStrumming)||!optional(chord,'strummingMaterialized',flag)||
      !optional(chord,'authoredGrip',grip=>object(grip)&&text(grip.symbol)&&grip.symbol.length<=1000&&integer(grip.capo,0,12)&&
        Array.isArray(grip.tuning)&&grip.tuning.length===6&&grip.tuning.every(pitch=>integer(pitch,0,127))&&
        Array.isArray(grip.frets)&&grip.frets.length===6&&grip.frets.some(Number.isInteger)&&grip.frets.every(fret=>fret===null||integer(fret,0,24-grip.capo))))) throw new Error('De bron bevat ongeldige noten of akkoorden.');
    for(const note of part.notes)if(Object.hasOwn(note,'beams'))validateBeamMetadata(note.beams);
    for(const note of part.notes)validatePhraseData(note,(part.measures??score.measures).length);
    for(const note of part.notes)if(Object.hasOwn(note,'expression')){validateNoteExpression(note.expression);noteExpressionBendTarget(note);}
  }
  return score;
}

function verifyMeasureMetadata(measures){
  const error=()=>new Error('De bron bevat een ongeldige maatindeling.');
  for(const bar of measures){
    validateEndingText(bar);
    if(!optional(bar,'sourceMeasureIndex',value=>value===null||integer(value,0,1499)) ||
      !optional(bar,'sourceSystem',value=>integer(value,1,1500)) ||
      !optional(bar,'compositionInserted',flag))throw error();
    if(!optional(bar,'staffClefs',changes=>Array.isArray(changes)&&changes.length<=256&&changes.every(change=>validStaffClef(change,bar.length))))throw error();
    validateFineOffset(bar);
  }
}

const projectValidation = {verifyScore,settingsAreValid,practiceIsValid};

export function parseProject(bytes) {
  return readProjectBytes(bytes,projectValidation);
}

function projectRecord(score,partId,settings,practice,partStates,documents) {
  const used=new Set(score.parts.map(p=>p.sourceId).filter(Boolean));
  const kept=documents===undefined?undefined:Object.fromEntries(Object.entries(documents).filter(([id])=>used.has(id)));
  return {kind:'guitarist-companion',version:1,score,partId,settings,practice,...(partStates===undefined?{}:{partStates}),...(kept===undefined?{}:{documents:kept})};
}

export function projectBytes(score, partId, settings, practice,partStates,documents) {
  return new TextEncoder().encode(JSON.stringify(projectRecord(score,partId,settings,practice,partStates,documents)));
}

export function validateWorkspaceProject({score,partId,settings,practice,partStates,documents}) {
  const {documents:kept,...record}=projectRecord(score,partId,settings,practice,partStates,documents);
  const normalized=JSON.parse(JSON.stringify(record));
  if (kept!==undefined) normalized.documents=Object.fromEntries(Object.entries(kept).map(([id,document])=>{
    if (!object(document)) return [id,document];
    const {base64,...metadata}=document;
    return [id,{...JSON.parse(JSON.stringify(metadata)),base64}];
  }));
  return readProjectRecord(normalized,projectValidation);
}
