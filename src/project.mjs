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
import {sheetSizes} from './sheet-sizes.mjs';

const finite = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const text = value => typeof value === 'string' && value.length <= 1000;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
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
    notation:choice('both','staff','tab','chords'), orientation:choice('portrait','landscape'),
    chordPosition:choice('above','above-tab'), chordLegend:flag, legendOrder:choice('appearance','alphabetical'), showChords:flag, chordsOnChangeOnly:flag,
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
    harmonyContexts:validHarmonyContexts,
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
    tempoPercent:value=>finite(value,20,200), countInBars:value=>integer(value,0,4),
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

export function verifyScore(score,{archived=false}={}) {
  if (!score || !text(score.title) || !finite(score.tempo, 15, 1000)
    || !Array.isArray(score.measures) || !score.measures.length || score.measures.length > 1500
    || !Array.isArray(score.parts) || !score.parts.length || score.parts.length > 128) throw new Error('De bron bevat geen ondersteunde partituur.');
  verifyMeasureGrid(score.measures);
  if(Object.hasOwn(score,'noteCompositionEdits')){
    const record=score.noteCompositionEdits;
    if(!object(record)||record.version!==1||!text(record.partId)||!object(record.originalPart)||record.originalPart.id!==record.partId||!Array.isArray(record.originalPart.notes)||!Array.isArray(record.originalPart.chords)||!Array.isArray(record.operations)||record.operations.length>200||record.operations.some(row=>!object(row)||!text(row.type)||!integer(row.notes,0,90000)||!Array.isArray(row.measures)||row.measures.some(index=>!integer(index,0,1499)))||JSON.stringify(record).length>12000000)throw Error('Het archief van de nootbewerkingen is ongeldig.');
    verifyScore({title:'Oorspronkelijke partij',tempo:score.tempo,measures:score.measures,parts:[record.originalPart]},{archived:true});
    if(Object.hasOwn(record,'originalParts')){if(!Array.isArray(record.originalParts)||record.originalParts.length>127)throw Error('Het partijenarchief is ongeldig.');verifyScore({title:'Oorspronkelijke partijen',tempo:score.tempo,measures:score.measures,parts:[record.originalPart,...record.originalParts]},{archived:true});}
  }
  if(Object.hasOwn(score,'compositionEdits'))validateCompositionEdits(score.compositionEdits);
  if(Object.hasOwn(score,'performanceOrder'))validatePerformanceOrder(score.performanceOrder,score.measures.length);
  const ids = new Set();
  for (const part of score.parts) {
    if (!object(part) || !text(part.id) || ids.has(part.id) || !text(part.name) || !Array.isArray(part.notes) || !Array.isArray(part.chords)
      || part.notes.length > 90000 || part.chords.length > 25000) throw new Error('De bron bevat een ongeldige partij.');
    ids.add(part.id);
    if(!optional(part,'program',value=>integer(value,0,127))||!optional(part,'midiProgram',value=>integer(value,0,127))||!optional(part,'channel',value=>integer(value,0,15))||
      !optional(part,'percussion',flag)||!optional(part,'independent',flag)||!optional(part,'clef',choice(...CLEFS,'G','F','C','TAB'))||!optional(part,'clefLine',value=>integer(value,1,5))||!optional(part,'staves',value=>integer(value,1,MAX_STAVES))||
      !optional(part,'tuning',value=>Array.isArray(value)&&value.length>=1&&value.length<=12&&value.every(n=>integer(n,0,127)))||!optional(part,'writtenOctaveShift',v=>integer(v,-24,24)&&v%12===0)||!optional(part,'defaultDrumPitch',v=>integer(v,0,127))||!optional(part,'sourceNotation',validSourceNotation))throw Error('De instrumentgegevens van de partij zijn ongeldig.');
    if(!optional(part,'notationTransposition',isWrittenTransposition))throw Error('De geschreven instrumenttranspositie is ongeldig.');
    if(!optional(part,'composed',flag)||part.notes.some(note=>!optional(note,'stem',choice('up','down','none','double'))))throw Error('De compositie bevat een ongeldige stem of stokrichting.');
    if(part.measures!=null)verifyMeasureGrid(part.measures);
    if(!optional(part,'staffClefEdits',edits=>validStaffClefEdits(edits,part,part.measures??score.measures,{requireOnGrid:!archived||Boolean(part.measures)})))throw Error('De bewerkte sleutels van de partij zijn ongeldig.');
    if(Object.hasOwn(part,'performanceOrder'))validatePerformanceOrder(part.performanceOrder,(part.measures??score.measures).length);
    if(Object.hasOwn(score,'performanceOrder')&&part.measures&&!part.independent&&!Object.hasOwn(part,'performanceOrder'))validatePerformanceOrder(score.performanceOrder,part.measures.length);
    if(Object.hasOwn(part,'tempoMap')&&(!Array.isArray(part.tempoMap)||part.tempoMap.some(p=>!p||!beat(p.beat)||!finite(p.bpm,15,1000)||!optional(p,'transition',choice('step','linear'))||!optional(p,'beforeBpm',v=>finite(v,15,1000))||Object.hasOwn(p,'beforeBpm')&&p.transition!=='linear')))throw Error('De tempogegevens van de partij zijn ongeldig.');
    if (part.notes.some(note => !note || !finite(note.beat, 0, 50000) || !finite(note.duration, .00001, 5000) || !Number.isInteger(note.midi) || !finite(note.midi, 0, 127))
      || part.chords.some(chord => !chord || !finite(chord.beat, 0, 50000) || !text(chord.symbol) ||
        !optional(chord,'strumming',validStrumming)||!optional(chord,'strummingMaterialized',flag)||
        !optional(chord,'authoredGrip',grip=>object(grip)&&text(grip.symbol)&&grip.symbol.length<=1000&&integer(grip.capo,0,12)&&
          Array.isArray(grip.tuning)&&grip.tuning.length===6&&grip.tuning.every(pitch=>integer(pitch,0,127))&&
          Array.isArray(grip.frets)&&grip.frets.length===6&&grip.frets.some(Number.isInteger)&&grip.frets.every(fret=>fret===null||integer(fret,0,24-grip.capo))))) throw new Error('De bron bevat ongeldige noten of akkoorden.');
    for(const note of part.notes)if(Object.hasOwn(note,'beams'))validateBeamMetadata(note.beams);
    for(const note of part.notes)validatePhraseData(note,(part.measures??score.measures).length);
    for(const note of part.notes)if(Object.hasOwn(note,'expression')){validateNoteExpression(note.expression);noteExpressionBendTarget(note);}
  }
  if(!optional(score,'warnings',value=>Array.isArray(value)&&value.length<=1000&&value.every(text)))throw new Error('De bron bevat ongeldige meldingen.');
  if (score.tempoMap!=null && (!Array.isArray(score.tempoMap) || score.tempoMap.length > 10000 || score.tempoMap.some(mark => !mark || !finite(mark.beat, 0, 50000) || !finite(mark.bpm, 15, 1000) || !optional(mark,'transition',choice('step','linear')) || !optional(mark,'beforeBpm',value=>finite(value,15,1000)) || Object.hasOwn(mark,'beforeBpm')&&mark.transition!=='linear'))) throw new Error('De bron bevat ongeldige tempogegevens.');
  return score;
}

function verifyMeasureGrid(measures){
  const error=()=>new Error('De bron bevat een ongeldige maatindeling.');
  if(!Array.isArray(measures)||!measures.length||measures.length>1500)throw error();
  let end=0;
  for(const bar of measures){
    if(!object(bar))throw error();
    validateEndingText(bar);
    if(!optional(bar,'sourceMeasureIndex',value=>value===null||integer(value,0,1499)) ||
      !optional(bar,'compositionInserted',flag))throw error();
    if(!beat(bar.start)||!finite(bar.length,.01,256)||Math.abs(bar.start-end)>=1e-7
      ||!integer(bar.numerator,1,64)||![1,2,4,8,16,32,64,128].includes(bar.denominator))throw error();
    if(!optional(bar,'staffClefs',changes=>Array.isArray(changes)&&changes.length<=256&&changes.every(change=>validStaffClef(change,bar.length))))throw error();
    validateFineOffset(bar);
    end=bar.start+bar.length;
  }
}

export function parseProject(bytes) {
  let value;
  try { value = JSON.parse(new TextDecoder().decode(bytes)); }
  catch { throw new Error('Dit projectbestand kan niet worden gelezen.'); }
  return validateProjectRecord(value);
}

function validateProjectRecord(value) {
  if (value?.kind !== 'guitarist-companion' || value.version !== 1) throw new Error('Dit is geen ondersteund Guitarist Companion-project.');
  verifyScore(value.score);
  const selected=value.score.parts.find(part=>part.id===value.partId);
  if (!selected || !(selected.notes.length||selected.chords.length||selected.composed===true)) throw new Error('De gekozen partij ontbreekt in het project.');
  if (!optional(value,'settings',settings=>settingsAreValid(settings,(selected.measures??value.score.measures).length)))throw new Error('De projectinstellingen zijn ongeldig.');
  if (!optional(value,'practice',practiceIsValid))throw new Error('De oefeninstellingen zijn ongeldig.');
  if(Object.hasOwn(value,'partStates')){
    if(!object(value.partStates)||Object.keys(value.partStates).length>128)throw Error('De partijinstellingen zijn ongeldig.');
    for(const [id,state]of Object.entries(value.partStates)){
      const part=value.score.parts.find(p=>p.id===id);
      if(!part||!object(state)||!optional(state,'settings',s=>settingsAreValid(s,(part.measures??value.score.measures).length))||!optional(state,'practice',practiceIsValid))throw Error('De partijinstellingen zijn ongeldig.');
    }
  }
  if(Object.hasOwn(value,'documents')){
    if(!object(value.documents)||Object.keys(value.documents).length>128)throw Error('De bronverzameling is ongeldig.');
    for(const [id,document]of Object.entries(value.documents))if(!id||id.length>180||!object(document)||!text(document.name)||
      typeof document.base64!=='string'||!document.base64.length||document.base64.length>28*1024*1024||document.base64.length%4||!/^[A-Za-z0-9+/]*={0,2}$/.test(document.base64)||
      document.base64.length/4*3-(document.base64.endsWith('==')?2:document.base64.endsWith('=')?1:0)>20*1024*1024||
      !optional(document,'sha256',v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v))||!optional(document,'mime',text))throw Error('Een opgeslagen bronbestand is ongeldig.');
  }
  for(const part of value.score.parts)if(part.sourceId!==undefined&&(!text(part.sourceId)||!value.documents?.[part.sourceId]))throw Error('De bronverwijzing van een partij ontbreekt.');
  value.settings ??= {};
  return value;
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
  return validateProjectRecord(normalized);
}
