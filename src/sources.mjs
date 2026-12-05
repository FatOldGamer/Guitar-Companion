/* File readers emit concert MIDI pitches and use quarter-note units throughout. */
import {validatedImportScore as checkScore} from './core/music-model.ts';
import { parseChord, transposeChord } from './arrangement.mjs';
import { fileByteArray } from './file-bytes.mjs';
import { reviewRecognizedPdfChords } from './pdf-chord-review.mjs';
import { applyPdfHeader } from './pdf-metadata.mjs';
import { OPENING_METER_MEASURES, uncertainOpeningMeter } from './recognition-meter.mjs';
import { mergeRecognizedLeadSheet } from './recognized-lead-sheet.mjs';
import { joinRecognizedMeasures } from './recognized-measures.mjs';
import { verifiedPdfTranscription } from './verified-pdf.mjs';
import { parseNavigationWords, validatePerformanceOrder } from './navigation.mjs';
import {validateBeamMetadata} from './beam-metadata.mjs';
import { validSlurMark, validatePhraseData } from './phrase-data.mjs';
import { MAX_PDF_BYTES, MAX_PDF_MB, MAX_PDF_PAGES } from './pdf-limits.mjs';
import {hasEnding,validEndingText} from './ending-data.mjs';
import {validateNoteExpression,noteExpressionBendTarget,NOTE_DYNAMICS,NOTE_ARTICULATIONS,NOTE_TECHNIQUES,NOTE_ORNAMENTS} from './note-expression.mjs';
import {scoreTempoPoints} from './tempo-model.mjs';
import {parseHarmonyChord,transposeSpelledPitch} from './harmony-theory.mjs';
import {declaredWrittenPreset,retainSourceNotation,sourceWrittenPreset} from './source-notation.mjs';
import {MAX_STAVES,staffCount,validStaffClef} from './staff-clefs.mjs';
import {notationInstrument,notationInstrumentFromMusicXml} from './instruments.mjs';
import {writtenInterval} from './written-part.mjs';
import { validSourceRectangle } from './source-review.mjs';
import { asciiPitchText } from './project-genre.mjs';
import { applyKnownPdfLayout } from './pdf-layout-review.mjs';
import { identityForPdfBytes, pdfLayoutPart } from './pdf-known-layouts.mjs';
import { reviewedPaganiniScore } from './paganini-transcription.mjs';
import { audioImportSettings, isAudioSource, MAX_AUDIO_BYTES } from './audio-import-options.mjs';
import { rhythmForAudioScore, rhythmForRockScore, rhythmForViolinScore } from './core/audio-rhythm.ts';
import { refineOrchestra } from './core/audio-orchestra.ts';
import { refineRock } from './core/audio-rock-parts.ts';
import { audioAnalysisFromRecognition } from './core/audio-analysis.ts';

export { isAudioSource } from './audio-import-options.mjs';

const MAX_BYTES = 20 * 1024 * 1024;
const MAX_BARS = 1500;
const MAX_NOTES = 50_000;
const MAX_PARTS = 128;
const sourceDocuments = new WeakMap();
export const getSourceDocument=score=>sourceDocuments.get(score)??null;
const recognizedScoreChoices = new WeakMap();
export const getRecognizedScoreChoices=score=>recognizedScoreChoices.get(score)??null;
const standardTuning = [40, 45, 50, 55, 59, 64];
const defaultMeter = [4, 4];
const chromatic = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const keys = { '-7': 'Cb', '-6': 'Gb', '-5': 'Db', '-4': 'Ab', '-3': 'Eb', '-2': 'Bb', '-1': 'F', 0: 'C', 1: 'G', 2: 'D', 3: 'A', 4: 'E', 5: 'B', 6: 'F#', 7: 'C#' };
const minorKeys = { '-7': 'Ab', '-6': 'Eb', '-5': 'Bb', '-4': 'F', '-3': 'C', '-2': 'G', '-1': 'D', 0: 'A', 1: 'E', 2: 'B', 3: 'F#', 4: 'C#', 5: 'G#', 6: 'D#', 7: 'A#' };
const decode = new TextDecoder();
const clean = (value, max = 240) => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
const titleFrom = name => clean(String(name || '').replace(/\.[^./\\]+$/, '')) || 'Ongetiteld';
const extension = name => String(name).split('.').at(-1).toLowerCase();
const pitches = value => Number.isInteger(value) && value >= 0 && value <= 127;
const meterIsValid = (n, d) => Number.isInteger(n) && n > 0 && n <= 64 && [1, 2, 4, 8, 16, 32, 64].includes(d);
const tempoIsValid = value => Number.isFinite(value) && value >= 15 && value <= 1000;
const aborted = signal => signal?.throwIfAborted();

function newScore(name, format, title, tempo = 90) {
  return { title: clean(title) || titleFrom(name), key: 'C', tempo, tempoMap: [{ beat: 0, bpm: tempo }], measures: [], parts: [], warnings: [], origin: { filename: name, format } };
}

function measure(output, start, length, [numerator, denominator], label, extras = {}) {
  if (output.length >= MAX_BARS) throw new Error('Kies een fragment van maximaal 1.500 maten.');
  const next = { start, length, numerator, denominator, label: String(label ?? output.length + 1), ...extras };
  output.push(next);
  return next;
}

function rhythmicGrid(end, changes = []) {
  const output = [];
  let cursor = 0, meter = defaultMeter, changeIndex = 0;
  while (cursor < end - 1e-7) {
    while (changes[changeIndex]?.beat <= cursor + 1e-7) meter = changes[changeIndex++].meter;
    const next = Math.min(end, cursor + meter[0] * 4 / meter[1], changes[changeIndex]?.beat ?? Infinity);
    measure(output, cursor, next - cursor, meter);
    cursor = next;
  }
  return output;
}

function instrumentOf(name, program, percussion = false) {
  if (percussion || /\b(?:drums?|perc(?:ussion)?|slagwerk|batterie)\b/i.test(name)) return 'drums';
  if (program >= 32 && program <= 39 || program !== 43 && /\b(?:bass|basgitaar)\b/i.test(name) && !/bass\s+(?:clarinet|trombone)/i.test(name)) return 'bass';
  if (program >= 24 && program <= 31 || /guitar|gitaar|guitare|gitarre|guitarra/i.test(name)) return 'guitar';
  return 'other';
}

const chordToken = /^(?:N\.?C\.?|[A-G](?:[#b♯♭]{1,2})?(?:6\/9|m(?:aj|in)?|M|dim|aug|sus|add|omit|no|alt|[\d+#b°øΔ()-])*(?:\/[A-G][#b♯♭]{0,2})?)$/u;
const chordForm = token => token.replaceAll('♯', '#').replaceAll('♭', 'b');
const directive = /^\{([a-z_]+)\s*:\s*([^}]*)\}$/i;

/** Ordered chord symbols in a written bar share its current meter. Lyrics may carry [chord] markers. */
export function parseChordText(input, { name = 'Eigen akkoorden.cho' } = {}) {
  const text = String(input ?? '');
  if (text.length > MAX_BYTES) throw new Error('Kies een kleiner akkoordbestand.');
  const score = newScore(name, 'ChordPro');
  const part = { id: 'chords', name: 'Akkoorden', instrument: 'guitar', notes: [], chords: [] };
  score.parts.push(part);
  let cursor = 0, meter = defaultMeter, repeats = false;
  const addBar = (symbols, endRepeat = false) => {
    if (!symbols.length && !endRepeat) return;
    if (!symbols.length && score.measures.length) { score.measures.at(-1).repeatEnd = 2; return; }
    const length = meter[0] * 4 / meter[1];
    measure(score.measures, cursor, length, meter, undefined, { ...(repeats ? { repeatStart: true } : {}), ...(endRepeat ? { repeatEnd: 2 } : {}) });
    repeats = false;
    if (part.chords.length + symbols.length > MAX_NOTES) throw new Error('Dit schema bevat meer dan 50.000 akkoorden.');
    symbols.forEach((symbol, index) => part.chords.push({ beat: cursor + index * length / symbols.length, symbol: chordForm(symbol) }));
    cursor += length;
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const field = directive.exec(line);
    if (field) {
      const value = clean(field[2]);
      switch (field[1].toLowerCase()) {
        case 'title': case 't': if (value) score.title = value; break;
        case 'composer': case 'artist': score[field[1].toLowerCase()] = value; break;
        case 'key': if (/^[A-G][b#]?(?:m)?$/.test(value)) { score.key = value.replace(/m$/, ''); if (value.endsWith('m')) score.mode = 'minor'; } break;
        case 'tempo': case 'bpm': if (tempoIsValid(Number(value))) {
          if (cursor === 0) score.tempo = Number(value);
          score.tempoMap = score.tempoMap.filter(row => row.beat !== cursor);
          score.tempoMap.push({ beat: cursor, bpm: Number(value) });
        } break;
        case 'time': case 'meter': { const [n, d] = value.split('/').map(Number); if (meterIsValid(n, d)) meter = [n, d]; break; }
        case 'capo': if (/^\d{1,2}$/.test(value) && Number(value) <= 24) part.capo = Number(value); break;
      }
      continue;
    }
    if (line.includes('|')) {
      const segments = line.split(/(\|:|:\||\|)/);
      for (let index = 0; index < segments.length; index += 2) {
        const tokens = segments[index].trim().split(/\s+/).filter(Boolean);
        if (tokens.length && !tokens.every(token => chordToken.test(token))) throw new Error(`Onleesbaar akkoord in ‘${clean(segments[index], 80)}’.`);
        addBar(tokens, segments[index + 1] === ':|');
        if (segments[index + 1] === '|:') repeats = true;
      }
      continue;
    }
    const inline = [...line.matchAll(/\[([^\]]{1,48})\]/g)].map(match => match[1]).filter(token => chordToken.test(token));
    const tokens = line.split(/\s+/);
    if (inline.length) addBar(inline);
    else if (tokens.every(token => chordToken.test(token))) addBar(tokens);
  }
  if (!part.chords.length) throw new Error('Voer akkoorden in, bijvoorbeeld | Am | Dm G7 | C |.');
  return checkScore(score);
}

function tuningOf(labels) {
  const highToLow = labels.map(({ pitch, octave }, index) => {
    if (Number.isInteger(octave)) return (octave + 1) * 12 + pitch;
    const usual = standardTuning[5 - index];
    return usual + ((pitch - usual % 12 + 18) % 12) - 6;
  });
  if (highToLow.some((pitch, index) => !pitches(pitch) || index && pitch >= highToLow[index - 1])) throw new Error('Geef een oplopende gitaartemming op met zes snaarnamen, hoge snaar bovenaan.');
  return highToLow.reverse();
}

const stringRow = /^\s*([a-g])([#b♯♭]?)(\d?)\s*\|([^\r\n]*)$/i;
const tabTechnique = { h: 'hammer-on', p: 'pull-off', '/': 'slide', '\\': 'slide', r: 'release', '~': 'vibrato', t: 'tap' };

/** ASCII columns identify simultaneous attacks. A display grid is provisional until rhythm is entered. */
export function parseAsciiTab(input, { name = 'Tablatuur.tab' } = {}) {
  const text = String(input ?? '');
  if (text.length > MAX_BYTES) throw new Error('Kies een kleiner tabbestand.');
  const lines = text.split(/\r?\n/), score = newScore(name, 'ASCII TAB');
  score.rhythmUnknown = true;
  score.warnings.push('Deze teksttab bevat geen betrouwbaar ritme. De afstanden in het blad zijn voorlopig. Gebruik een vrije metronoom of voer zelf timing in.');
  const part = { id: 'ascii-guitar', name: 'Gitaar · teksttab', instrument: 'guitar', notes: [], chords: [], rhythmUnknown: true };
  score.parts.push(part);
  let cursor = 0, skippedMarks = false, bends = false, noteCount = 0;
  for (let index = 0; index < lines.length; index++) {
    const first = stringRow.exec(lines[index]);
    if (!first) continue;
    const rows = lines.slice(index, index + 6).map(line => stringRow.exec(line));
    if (rows.length !== 6 || rows.some(row => !row)) throw new Error('Een teksttabblok moet uit zes opeenvolgende snaarregels bestaan.');
    index += 5;
    const tuning = tuningOf(rows.map(([, note, accidental, octave]) => ({ pitch: (chromatic[note.toUpperCase()] + (accidental === '#' || accidental === '♯' ? 1 : accidental ? -1 : 0) + 12) % 12, octave: octave ? Number(octave) : NaN })));
    if (part.tuning && tuning.some((pitch, string) => pitch !== part.tuning[string])) throw new Error('Een teksttab met verschillende stemmingen kan niet als één gitaarpartij worden gelezen.');
    part.tuning = tuning;
    const sections = rows.map(row => row[4].trimEnd().replace(/\|+$/, '').split('|'));
    if (sections.some(row => row.length !== sections[0].length)) throw new Error('Zet de maatstrepen op alle zes regels van de teksttab.');

    for (let barIndex = 0; barIndex < sections[0].length; barIndex++) {
      const attacks = new Map();
      for (const [string, section] of sections.entries()) {
        const tab = section[barIndex];
        if (/[^0-9a-z.,^/*~\\()<>\s-]/i.test(tab)) throw new Error('Onleesbaar teken op een snaarregel.');
        if (/[x.()<>^]/i.test(tab)) skippedMarks = true;
        for (const fretText of tab.matchAll(/(\d+)(?:b(\d+)(?:r(\d+))?)?/gi)) {
          if (++noteCount > MAX_NOTES) throw new Error('Kies een teksttab met maximaal 50.000 noten.');
          const fret = Number(fretText[1]), open = tuning[5 - string], midi = open + fret;
          if (fret > 36 || !pitches(midi)) throw new Error('Een fret in de teksttab valt buiten het bereik 0–36.');
          const column = fretText.index, before = tab[column - 1], after = tab[column + fretText[0].length];
          let technique = tabTechnique[before] || (after === '~' ? 'vibrato' : undefined);
          if (fretText[2] !== undefined) {
            const target = Number(fretText[2]), release = fretText[3] === undefined ? undefined : Number(fretText[3]);
            if (target <= fret || target > 36 || !pitches(open + target) || release !== undefined && (release < fret || release >= target)) throw new Error('Een buiging in de teksttab heeft een ongeldig doel of een ongeldige terugkeer.');
            technique = { kind:'bend', targetMidi:open+target, ...(release !== undefined ? { releaseSemitones:release-fret } : {}) };
            bends = true;
          } else if (/^b/i.test(before || '')) skippedMarks = true;
          const at = attacks.get(column) || [];
          at.push({ midi, string: string + 1, fret, ...(technique ? { technique } : {}) });
          attacks.set(column, at);
        }
      }
      const ordered = [...attacks.entries()].sort(([a], [b]) => a - b);
      const slots = Math.max(4, ordered.length), length = 4 / slots;
      measure(score.measures, cursor, 4, defaultMeter);
      ordered.forEach(([, notes], position) => {
        for (const note of notes) part.notes.push({ beat: cursor + position * length, duration: length, ...note });
      });
      cursor += 4;
    }
  }
  if (skippedMarks) score.warnings.push('Dode snaren en onduidelijke versieringssymbolen uit de teksttab zijn niet als toonhoogten ingevoerd.');
  if (bends) score.warnings.push('De buigdoelen staan bij de gespeelde fret. De audio gebruikt de aanzet zonder toonbuiging.');
  return checkScore(score);
}

const children = (node, name) => node?.filter(child => Object.hasOwn(child, name)).map(child => child[name]) || [];
const child = (node, name) => children(node, name)[0];
const value = node => node?.filter(item => '#text' in item).map(item => String(item['#text'])).join('').trim() || '';
const textAt = (node, name) => value(child(node, name));
const numberAt = (node, name, fallback = 0) => textAt(node, name) === '' ? fallback : Number(textAt(node, name));
const attrs = node => node?.[':@'] || {};
const has = (node, name) => Boolean(child(node, name));
const xmlPitch = (node, key) => {
  const step = textAt(node, `${key}step`), octave = numberAt(node, `${key}octave`, NaN), alter = numberAt(node, `${key}alter`);
  return (octave + 1) * 12 + chromatic[step] + alter;
};

/** Read standard external MusicXML too; editor metadata is not required for
 * common articulations, ornaments, fingering, picking or harmonic marks. */
function standardNoteExpression(note,notations){
  const expression={},articulations=[],ornaments=[],techniques=[];
  for(const marks of children(notations,'articulations'))for(const row of marks){
    const type=Object.keys(row).find(key=>key!==':@'),mark=({'strong-accent':'marcato','detached-legato':'portato','breath-mark':'breath'})[type]??type;
    if(NOTE_ARTICULATIONS.includes(mark))articulations.push(mark);
  }
  if(has(notations,'fermata'))articulations.push('fermata');
  for(const marks of children(notations,'ornaments'))for(const row of marks){
    const type=Object.keys(row).find(key=>key!==':@'),mark=type==='trill-mark'?'trill':type;
    if(NOTE_ORNAMENTS.includes(mark))ornaments.push(mark);
    if(type==='tremolo'){const strokes=Number(value(row.tremolo));if(Number.isInteger(strokes)&&strokes>=1&&strokes<=5)expression.tremolo={strokes};}
  }
  const technical=children(notations,'technical').flat();
  const finger=textAt(technical,'fingering');if(['0','1','2','3','4','5','p','i','m','a','c','T'].includes(finger))expression.fingering=finger;
  for(const row of technical){
    if(row['other-technical']){const mark=value(row['other-technical']);if(NOTE_TECHNIQUES.includes(mark))techniques.push(mark);if(mark==='let ring')articulations.push('let-ring');}
    if(row.harmonic)techniques.push(has(row.harmonic,'artificial')?'artificial-harmonic':'natural-harmonic');
    if(row.tap)techniques.push('tap');if(row['hammer-on'])techniques.push('hammer-on');if(row['pull-off'])techniques.push('pull-off');
    if(row['down-bow'])techniques.push('pick-down');if(row['up-bow'])techniques.push('pick-up');
  }
  const bends=children(technical,'bend');
  if(bends.length){const semitones=numberAt(bends[0],'bend-alter',NaN),whammy=semitones<0||techniques.includes('whammy');if(Number.isFinite(semitones)&&Math.abs(semitones)<=12)expression[whammy?'whammy':'bend']={semitones,...(bends.some(bend=>has(bend,'release'))?{release:true}:{})};}
  for(const [key,marks] of Object.entries({articulations,ornaments,techniques}))if(marks.length)expression[key]=[...new Set(marks)];
  validateNoteExpression(expression);noteExpressionBendTarget({...note,expression});return expression;
}

/** Visible, unambiguous MusicXML is authoritative. Optional metadata retains
 * detail that the standard cannot distinguish, such as a pinch vs tap harmonic. */
function reconcileWrittenNoteExpression(note,metadata,notations){
  const standard=standardNoteExpression(note,notations),result=structuredClone(metadata);
  const setArray=(key,items)=>{const wanted=new Set(items),unique=[...(metadata[key]??[]).filter(mark=>wanted.delete(mark)),...wanted];if(unique.length)result[key]=unique;else delete result[key];};
  setArray('articulations',[...(standard.articulations??[]),...(metadata.articulations??[]).filter(mark=>mark==='let-ring')]);
  setArray('ornaments',standard.ornaments??[]);
  if(standard.fingering!==undefined)result.fingering=standard.fingering;else delete result.fingering;
  const marks=[...(metadata.techniques??[])],common=['natural-harmonic','artificial-harmonic','pinch-harmonic','tapped-harmonic','semi-harmonic','tap','hammer-on','pull-off','pick-up','pick-down','tremolo','tremolo-picking'];
  const preserved=marks.filter(mark=>!common.includes(mark)),written=standard.techniques??[];
  for(const mark of ['tap','hammer-on','pull-off','pick-up','pick-down'])if(written.includes(mark))preserved.push(mark);
  if(written.includes('natural-harmonic'))preserved.push('natural-harmonic');
  else if(written.includes('artificial-harmonic')){
    const precise=marks.filter(mark=>['artificial-harmonic','pinch-harmonic','tapped-harmonic','semi-harmonic'].includes(mark));preserved.push(...(precise.length?precise:['artificial-harmonic']));
  }
  if(standard.tremolo){
    const legacy=marks.filter(mark=>['tremolo','tremolo-picking'].includes(mark));preserved.push(...legacy);
    if(metadata.tremolo||!legacy.length||standard.tremolo.strokes!==3)result.tremolo=standard.tremolo;
  }else delete result.tremolo;
  setArray('techniques',preserved);
  const bend=standard.bend??standard.whammy;
  if(!bend){delete result.bend;delete result.whammy;}
  else if(!(metadata.bend&&metadata.whammy)){
    if(metadata.whammy){result.whammy=bend;delete result.bend;}
    else if(standard.whammy){result.whammy=bend;delete result.bend;}
    else {result.bend=bend;delete result.whammy;}
  }
  validateNoteExpression(result);noteExpressionBendTarget({...note,expression:result});return result;
}

function reconcileWrittenDirections(part,directions,grid,metadataState,warnings){
  const rows=directions.map(row=>({...row,at:grid[row.index].start+row.beat})).sort((a,b)=>a.at-b.at),key=beat=>Math.round(beat*1e7);
  const atBeat=new Map(),notesAtBeat=new Map(),pairsAtBeat=new Map(),unresolved=new Set(),open=new Map(),selectionCache=new Map();
  const compatible=(row,note)=>(!row.staff||row.staff===note.staff)&&(!row.voice||row.voice===String(note.voice??'1'));
  const eligible=note=>{const state=metadataState.get(note);return !state?.present||state.valid;};
  const dynamicRecipients=new Set(part.notes.filter(note=>note.expression?.dynamic));
  for(const row of rows){if(!atBeat.has(key(row.at)))atBeat.set(key(row.at),[]);atBeat.get(key(row.at)).push(row);}
  for(const note of part.notes){if(!notesAtBeat.has(key(note.beat)))notesAtBeat.set(key(note.beat),[]);notesAtBeat.get(key(note.beat)).push(note);}
  for(const row of rows)for(const wedge of row.wedges){
    if(!['crescendo','diminuendo','stop'].includes(wedge.type)||!Number.isInteger(wedge.number)||wedge.number<1||wedge.number>16)continue;
    const id=`${row.staff??'*'}:${row.voice??'*'}:${wedge.number}`;
    if(wedge.type!=='stop'){if(open.has(id))unresolved.add(key(open.get(id).at));open.set(id,{...row,kind:wedge.type});continue;}
    const start=open.get(id);if(!start)continue;open.delete(id);
    if(row.at<=start.at||row.at>grid.at(-1).start+grid.at(-1).length+1e-7){unresolved.add(key(start.at));continue;}
    const dynamicRows=(atBeat.get(key(row.at))??[]).filter(point=>point.dynamic&&(!point.staff||!start.staff||point.staff===start.staff)),values=[...new Set(dynamicRows.map(point=>point.dynamic))];
    const pair={...start,end:row.at,beats:row.at-start.at,...(values.length===1?{toDynamic:values[0]}:{})};
    if(!pairsAtBeat.has(key(start.at)))pairsAtBeat.set(key(start.at),[]);pairsAtBeat.get(key(start.at)).push(pair);
  }
  for(const row of open.values())unresolved.add(key(row.at));
  if(unresolved.size)warnings.add('Een onvolledige of dubbelzinnige dynamische wig is niet uit de extra metadata afgeleid; controleer de geschreven overgang.');
  for(const note of part.notes){
    if(!eligible(note))continue;
    const expression={...note.expression},scope=`${key(note.beat)}:${note.staff??1}:${note.voice??'1'}`;
    let selection=selectionCache.get(scope);
    if(!selection){
      const dynamicRows=(atBeat.get(key(note.beat))??[]).filter(row=>row.dynamic&&compatible(row,note)),values=[...new Set(dynamicRows.map(row=>row.dynamic))];
      const dynamicGroup=dynamicRows.length?(notesAtBeat.get(key(note.beat))??[]).filter(candidate=>eligible(candidate)&&dynamicRows.some(row=>compatible(row,candidate))):[];
      const choices=(pairsAtBeat.get(key(note.beat))??[]).filter(pair=>compatible(pair,note));
      const group=choices.length?(notesAtBeat.get(key(note.beat))??[]).filter(candidate=>eligible(candidate)&&choices.some(pair=>compatible(pair,candidate))):[];
      selection={values,dynamicFirst:dynamicGroup[0],hasMarkedDynamics:dynamicGroup.some(candidate=>dynamicRecipients.has(candidate)),choices,hairpinFirst:group[0],hasMarkedHairpins:group.some(candidate=>candidate.expression?.hairpin)};
      selectionCache.set(scope,selection);
    }
    const {values,choices}=selection;
    if(values.length===1&&(selection.hasMarkedDynamics?dynamicRecipients.has(note):selection.dynamicFirst===note))expression.dynamic=values[0];
    else if(values.length===1)delete expression.dynamic;
    else if(!values.length)delete expression.dynamic;
    else warnings.add('Verschillende dynamische tekens staan op hetzelfde nootbegin; specifieke nootmetadata is behouden.');
    const mayAdd=selection.hasMarkedHairpins?Boolean(expression.hairpin):selection.hairpinFirst===note;
    if(choices.length&&mayAdd){
      const selected=choices.length===1?choices[0]:choices.filter(pair=>expression.hairpin&&pair.kind===expression.hairpin.kind&&Math.abs(pair.beats-(expression.hairpin.beats??note.duration))<1e-7);
      const pair=Array.isArray(selected)?selected.length===1?selected[0]:null:selected;
      if(pair)expression.hairpin={kind:pair.kind,...(expression.hairpin?.beats!==undefined||Math.abs(pair.beats-note.duration)>1e-7?{beats:pair.beats}:{}),...(pair.toDynamic?{toDynamic:pair.toDynamic}:{})};
      else warnings.add('Meerdere dynamische wiggen beginnen tegelijk; de specifieke nootmetadata is behouden.');
    }else if(!choices.length&&!unresolved.has(key(note.beat)))delete expression.hairpin;
    if(Object.keys(expression).length){validateNoteExpression(expression);note.expression=expression;}else delete note.expression;
  }
}

async function xmlTree(input) {
  if (input.length > MAX_BYTES) throw new Error('Kies een kleiner MusicXML-bestand.');
  // MusicXML's optional public DOCTYPE identifies the format. The reader does
  // not load a DTD or substitute custom entities.
  const text = input.replace(/<!DOCTYPE\s+[\w:-]+(?:\s+(?:PUBLIC|SYSTEM)\s+(?:"[^"<>]*"|'[^'<>]*')(?:\s+(?:"[^"<>]*"|'[^'<>]*'))?)?\s*>/gi, '');
  if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error('Een MusicXML-bestand mag geen eigen documenttype of entiteiten definiëren.');
  const { XMLParser, XMLValidator } = await import('fast-xml-parser');
  const valid = XMLValidator.validate(text);
  if (valid !== true) throw new Error(`MusicXML is ongeldig bij regel ${valid.err.line}.`);
  return new XMLParser({ preserveOrder: true, ignoreAttributes: false, attributeNamePrefix: '', parseTagValue: false, processEntities: true }).parse(text);
}

const qualityByKind = {
  major: '', minor: 'm', augmented: 'aug', diminished: 'dim', dominant: '7', 'major-seventh': 'maj7', 'minor-seventh': 'm7',
  'diminished-seventh': 'dim7', 'augmented-seventh': 'aug7', 'half-diminished': 'm7b5', 'major-minor': 'm(maj7)',
  'major-sixth': '6', 'minor-sixth': 'm6', 'dominant-ninth': '9', 'major-ninth': 'maj9', 'minor-ninth': 'm9',
  'dominant-11th': '11', 'major-11th': 'maj11', 'minor-11th': 'm11', 'dominant-13th': '13', 'major-13th': 'maj13',
  'minor-13th': 'm13', 'suspended-second': 'sus2', 'suspended-fourth': 'sus4', power: '5', none: 'N.C.',
};
const accidental = steps => Number.isInteger(steps) && Math.abs(steps) <= 8 ? (steps < 0 ? 'b' : '#').repeat(Math.abs(steps)) : '';
const chordShorthand = /^(?:[5679]|11|13)$/;

function harmonySymbol(node) {
  // Stacked harmonies are not a slash bass. Retain every written chord as an
  // unclassified stacked symbol instead of silently keeping only the first one.
  const starts=node?.map((item,i)=>item.root||item.numeral||item.function?i:-1).filter(i=>i>=0)??[];
  if(starts.length>1)return starts.map((start,i)=>harmonySymbol(node.slice(start,starts[i+1]??node.length))).filter(Boolean).join(' | ')||null;
  const kind = textAt(node, 'kind');
  if (kind === 'none') return 'N.C.';
  const root = child(node, 'root'), step = textAt(root, 'root-step');
  const printed=clean(attrs(node.find(item=>item.kind)).text||'',180);
  if(!Object.hasOwn(chromatic,step)){
    const functional=clean(textAt(node,'function'),180),numeral=textAt(child(node,'numeral'),'numeral-root');
    // Nashville / functional numerals are not the rootless quality shorthand
    // used by imported lead sheets. Keep their identity explicit.
    return functional||(numeral?'[MusicXML:graad '+numeral+(printed?' '+printed:'')+']':printed)||null;
  }
  const rootAlter=numberAt(root,'root-alter'),rootName=step+(Number.isInteger(rootAlter)&&Math.abs(rootAlter)<=8?accidental(rootAlter):`{alter=${rootAlter}}`);
  const standardKind=Object.hasOwn(qualityByKind,kind),quality=standardKind?qualityByKind[kind]:'';
  const bass = child(node, 'bass'), bassStep = textAt(bass, 'bass-step');
  const bassAlter=numberAt(bass,'bass-alter'),bassName=Object.hasOwn(chromatic,bassStep)?'/'+bassStep+(Number.isInteger(bassAlter)&&Math.abs(bassAlter)<=8?accidental(bassAlter):`{alter=${bassAlter}}`):'';
  const edits=children(node,'degree').map(row=>({degree:numberAt(row,'degree-value',NaN),alter:numberAt(row,'degree-alter',NaN),type:textAt(row,'degree-type')}));
  const valid=edits.every(d=>Number.isInteger(d.degree)&&d.degree>=1&&d.degree<=99&&Number.isInteger(d.alter)&&Math.abs(d.alter)<=8&&['add','alter','subtract'].includes(d.type));
  if(!valid)return rootName+(printed||quality)+`{MusicXML:degree}`+bassName;
  const base=standardKind?parseHarmonyChord('C'+quality):null;
  const original=base?.status==='known'?base.degrees.map(d=>({degree:d.degree,alter:d.alter})):[];
  let formula=original.map(d=>({...d}));
  const changed=new Set(),tokens=[];
  for(const edit of edits){
    const reference=original.find(d=>d.degree===edit.degree)?.alter??((edit.degree-1)%7===6?-1:0);
    const alteration=edit.alter+(edit.type==='add'?((edit.degree-1)%7===6?-1:0):reference);
    if(edit.type==='subtract'){
      formula=formula.filter(d=>d.degree!==edit.degree||d.alter!==alteration);tokens.push('no'+edit.degree);
    }else if(edit.type==='alter'){
      if(!changed.has(edit.degree))formula=formula.filter(d=>d.degree!==edit.degree);
      changed.add(edit.degree);formula.push({degree:edit.degree,alter:alteration});tokens.push(accidental(alteration)+edit.degree);
    }else{formula.push({degree:edit.degree,alter:alteration});tokens.push('add'+accidental(alteration)+edit.degree);}
  }
  formula=[...new Map(formula.map(d=>[d.degree+':'+d.alter,d])).values()].sort((a,b)=>a.degree-b.degree||a.alter-b.alter);
  const key=rows=>rows.map(d=>d.degree+':'+d.alter).sort().join('|');
  const candidate=rootName+printed+bassName,parsed=printed?parseHarmonyChord(candidate):null;
  // Printed text can already include every modification. Use it only when it
  // agrees with the semantic degrees, except for explicitly unclassified text.
  if(printed&&((kind==='other'&&(!edits.length||parsed.status==='unknown'))||parsed?.status==='ambiguous'&&!edits.length||['known','ambiguous'].includes(parsed?.status)&&key(parsed.degrees)===key(formula)))return candidate;
  if(!standardKind)return formula.length?rootName+'['+formula.map(d=>accidental(d.alter)+d.degree).join(',')+']'+bassName:rootName+'['+(printed||kind||'onbekend')+']'+bassName;
  const symbol=rootName+quality+tokens.join('')+bassName,constructed=parseHarmonyChord(symbol);
  // Subtracting one of two variants of a degree cannot be described as no5,
  // which removes both. Fall back to the exact free degree collection.
  return constructed.status==='known'&&key(constructed.degrees)===key(formula)?symbol:formula.length?rootName+'['+formula.map(d=>accidental(d.alter)+d.degree).join(',')+']'+bassName:rootName+'[MusicXML:leeg]'+bassName;
}

const measureDirections = { 'section-letter':['sectionLetter','rehearsal'], 'section-name':['sectionName','words'], section:['section','words'], text:['text','words'] };

function readNavigationSound(sound,details,words='') {
  const data=attrs(sound),parsed=parseNavigationWords(words);
  for(const [attribute,field,idField] of [['coda','coda','codaId'],['segno','segno','segnoId'],['tocoda','toCoda','toCodaId']]){
    if(data[attribute]){details[field]=true;details[idField]=clean(data[attribute],160);}
  }
  if(data.fine&&data.fine!=='no')details.fine=true;
  if(parsed){details[parsed.kind]=parsed.mode;details.navigationText=clean(words);}
  const mode=parsed?.mode??(/\b(?:al|to)\s+fine\b/i.test(words)?'fine':/\b(?:al|to)\s+coda\b/i.test(words)?'coda':'end');
  if(data.dacapo==='yes')details.daCapo=mode;
  if(data.dalsegno){details.dalSegno=mode;details.dalSegnoId=clean(data.dalsegno,160);}
  if((data.dacapo==='yes'||data.dalsegno)&&words)details.navigationText=clean(words);
  if(details.fine&&/^fine[.!]?$/i.test(words.trim()))details.fineText=clean(words);
  if(details.toCoda&&words&&!parsed)details.toCodaText=clean(words);
}

function readFinePosition(direction,sound,details,cursor,divisions) {
  const soundFine=attrs(sound).fine;
  if(!soundFine||soundFine==='no')return;
  const offset=has(sound?.sound,'offset')?numberAt(sound.sound,'offset',NaN)
    :attrs(direction?.find(row=>Object.hasOwn(row,'offset'))).sound==='yes'?numberAt(direction,'offset',NaN):0;
  const finePosition=cursor+offset/divisions;
  if(Number.isFinite(finePosition)&&finePosition>0)details.fineOffset=finePosition;
}

function readMeasureDirection(event,details,cursor,divisions) {
  if(/^gc-chord-(?:shorthand|symbol)-\d+$/.test(attrs(event).id))return;
  const types = children(event.direction,'direction-type');
  const sound = event.direction.find(item=>item.sound);
  if(types.some(type=>has(type,'coda')) || attrs(sound).coda)details.coda=true;
  if(types.some(type=>has(type,'segno')))details.segno=true;
  const words=types.map(type=>textAt(type,'words')).filter(Boolean).join(' ').trim();
  readNavigationSound(sound,details,words);
  readFinePosition(event.direction,sound,details,cursor,divisions);
  if(/^fine[.!]?$/i.test(words)){details.fine=true;details.fineText=clean(words);}
  if(/^to\s+coda[.!]?$/i.test(words)){details.toCoda=true;details.toCodaText=clean(words);}
  const kind = /^gc-(section-letter|section-name|section|text|break)-\d+$/.exec(attrs(event).id)?.[1];
  if (kind === 'break') {
    if (types.some(type=>textAt(type,'words') === 'Break')) details.breakMark = true;
    return;
  }
  const [field,tag] = measureDirections[kind] ?? ['section','rehearsal'];
  const text = clean(types.map(type => textAt(type,tag)).find(Boolean));
  if (text) details[field] ??= text;
}

function readChordShorthand(event) {
  const id=attrs(event).id;
  if (!/^gc-chord-(?:shorthand|symbol)-\d+$/.test(id)) return null;
  const symbol = textAt(child(event.direction, 'direction-type'), 'words');
  return /^gc-chord-symbol-/.test(id)?clean(symbol,1000)||null:chordShorthand.test(symbol)?symbol:null;
}

// OMR may omit a measure in just one part. Only align when a single complete
// part proves every other part's page-and-label sequence without ambiguity.
function recognizedMeasureIndexes(partEntries) {
  const sequences=partEntries.map(entry=>{
    let page=0;
    return entry.part.filter(row=>row.measure).map((bar,index)=>{
      if(index>0&&bar.measure.some(event=>event.print&&attrs(event)['new-page']==='yes'))page++;
      return {bar,key:JSON.stringify([page,attrs(bar).number])};
    });
  });
  const reference=[...sequences].sort((a,b)=>b.length-a.length)[0]??[];
  if(sequences.every(rows=>rows.length===reference.length&&rows.every((row,index)=>row.key===reference[index].key)))return null;
  const positions=new Map();
  for(const [index,row]of reference.entries()){
    if(positions.has(row.key)||attrs(row.bar).number===undefined)throw new Error('De herkende maatnummers zijn niet eenduidig uit te lijnen. Kies de gewenste partij of bronpagina’s apart.');
    positions.set(row.key,index);
  }
  const indexes=new Map();
  for(const rows of sequences){
    let previous=-1;
    for(const row of rows){
      const index=positions.get(row.key);
      if(index===undefined||index<=previous)throw new Error('Maatnummers komen niet overeen tussen de MusicXML-partijen. Exporteer de gewenste partij apart.');
      indexes.set(row.bar,index);previous=index;
    }
  }
  return indexes;
}

function recognitionMeasureIssue(bar, overflow) {
  const [event, ...others] = bar.measure.filter((row) => row.note);
  const rest = event?.note.find((row) => row.rest);
  // Audiveris can export a zero-duration dummy rest when it omits a part in a system.
  if (!others.length && attrs(rest).measure === 'yes' && numberAt(event.note, 'duration', NaN) === 0)
    return 'De herkenner leverde alleen een maatvullende rust zonder duur. Controleer de noten en akkoorden in het origineel.';
  if (overflow) return 'De herkende noten duren samen langer dan de maat. Controleer het ritme in het origineel.';
}

const recognizedAlterations = { 'flat-flat': -2, flat: -1, natural: 0, sharp: 1, 'double-sharp': 2, 'sharp-sharp': 2 };

function recognitionPitchConflict(data, pitch) {
  const accidental = data.find((row) => row.accidental);
  if (!pitch || !accidental) return false;
  const flags = attrs(accidental);
  if (['cautionary', 'editorial', 'parentheses', 'bracket'].some((key) => flags[key] === 'yes')) return false;
  const kind = value(accidental.accidental);
  const alter = numberAt(pitch, 'alter');
  return Object.hasOwn(recognizedAlterations, kind) && Number.isInteger(alter) && recognizedAlterations[kind] !== alter;
}

function collectRecognitionNoteIssues(issues, data, pitch, note) {
  if (has(data, 'cue')) return;
  if (recognitionPitchConflict(data, pitch))
    issues.add('Voorteken en ingelezen toonhoogte spreken elkaar tegen. Vergelijk de noot met het origineel.');
  if (note.writtenDuration && !has(data, 'time-modification') && Math.abs(note.writtenDuration - note.duration) > 1e-7)
    issues.add('Geschreven nootwaarde en ingelezen duur spreken elkaar tegen. Vergelijk het ritme met het origineel.');
}

function readNoteSlurs(notations, recognitionIssues) {
  const marks = (notations ?? []).filter(row => row.slur && attrs(row).type !== 'continue')
    .map(row => ({ number: Number(attrs(row).number ?? 1), type: attrs(row).type }));
  if (!recognitionIssues) return marks;
  const distinct = new Map(marks.filter(validSlurMark).map(mark => [`${mark.number}:${mark.type}`, mark]));
  if (distinct.size !== marks.length) {
    recognitionIssues.add('De herkenner gaf een dubbele of ongeldige fraseboog. De noten zijn behouden. Vergelijk de boog met het origineel.');
  }
  return [...distinct.values()];
}

function markRecognitionMeasures(part, score, timeline, { aligned, singlePart }) {
  const grid = part.measures ?? score.measures;
  const missing = aligned && timeline.filter(Boolean).length < grid.length;
  if (!missing && !timeline.some((entry) => entry?.reviewReason)) return;
  const marked = grid.map((bar, index) => {
    const page = bar.sourcePage ? ` op bronpagina ${bar.sourcePage}` : '';
    const reviewReason = timeline[index]?.reviewReason ?? (missing && !timeline[index]
      ? `De herkenner mist maat ${bar.label} in partij ${part.name}${page}. Vergelijk deze plaats met de oorspronkelijke PDF; er zijn geen noten aangevuld.`
      : undefined);
    if (!reviewReason) return bar;
    if (!timeline[index]) score.warnings.push(reviewReason);
    return { ...bar, reviewRequired: true, reviewReason };
  });
  if (singlePart && !part.measures) score.measures = marked;
  else part.measures = marked;
}

function xmlTypeDefaults(type,percussion){
  if(!type)return {};
  return {
    ...(type.percussion===percussion?{instrumentType:type.id}:{}),
    ...(type.tuning?{tuning:[...type.tuning]}:{}),
    ...(type.writtenOctaveShift===undefined?{}:{writtenOctaveShift:0}),
    ...(type.percussion&&type.id!=='drum-kit'?{defaultDrumPitch:type.defaultDrumPitch}:{}),
  };
}

function musicXmlPart(info,id,name,storedType,composed){
  const scoreInstrument=child(info,'score-instrument'),midiInstrument=child(info,'midi-instrument');
  const encoded=numberAt(midiInstrument,'midi-program',0)-1;
  const encodedProgram=Number.isInteger(encoded)&&encoded>=0&&encoded<=127?encoded:undefined;
  const channelPercussion=numberAt(midiInstrument,'midi-channel')===10;
  const type=storedType??notationInstrumentFromMusicXml({
    instrumentName:textAt(scoreInstrument,'instrument-name'),partName:name,sound:textAt(scoreInstrument,'instrument-sound'),
    program:encodedProgram,percussion:channelPercussion,
  });
  const percussion=channelPercussion||Boolean(type?.percussion),program=type?.program??encodedProgram;
  return {id,name,instrument:percussion?'drums':type?.instrument??instrumentOf(name,program),notes:[],chords:[],
    ...(composed?{composed:true}:{}),...(program===undefined?{}:{program}),
    ...xmlTypeDefaults(type,percussion),
    ...(percussion?{percussion:true,channel:9}:{}),
  };
}

function musicXmlBars(partEntries, catalog, score, { recognizedPdf, recognizedScan, sourcePages, composedParts, storedTypes }) {
  const tempos = new Map(), warnings = new Set(), tempoReadings = [], barReadings = [], timelines = [];
  const expressionState=new WeakMap();
  const alignedIndexes=recognizedPdf?recognizedMeasureIndexes(partEntries):null;
  if(alignedIndexes)warnings.add('De herkenner heeft niet in elke partij dezelfde maten gelezen. De behouden maten zijn op hun bronpagina en geschreven maatnummer uitgelijnd; ontbrekende noten zijn niet aangevuld. Controleer deze plaatsen aan de bron.');
  let noteCount = 0;
  for (const entry of partEntries) {
    const id = clean(attrs(entry).id, 160);
    if (!id || score.parts.some(part => part.id === id)) throw new Error('Elke MusicXML-partij moet een eigen naamcode hebben.');
    const info = catalog.find(candidate => attrs(candidate).id === id)?.['score-part'];
    const name = clean(textAt(info, 'part-name')) || `Partij ${score.parts.length + 1}`;
    const part=musicXmlPart(info,id,name,storedTypes.get(id),composedParts.includes(id));
    const percussionKeys=new Map();
    for(const row of info??[])if(row['midi-instrument']){
      const value=numberAt(row['midi-instrument'],'midi-unpitched',NaN)-1;
      if(Number.isInteger(value)&&value>=0&&value<=127)percussionKeys.set(attrs(row).id,value);
    }
    if(percussionKeys.size){part.percussion=true;part.channel=9;part.instrument='drums';}
    score.parts.push(part);
    let meter = defaultMeter, divisions = 1, transposition = 0, activeVolta, activeEndingText,sourcePageIndex=0,sourceSystem;
    const transposeByStaff = new Map(),sourceNotation={version:1,display:'concert',transpositions:[],clefOctaves:[]};
    let writtenPresetEligible=true;
    const bars = entry.part.filter(row => row.measure);
    const timeline = [], keyChanges = new Map(),writtenDirections=[],staffClefs=new Map(),opening=[];
    timelines.push({ part, timeline, keyChanges,writtenDirections,staffClefs,opening });
    if (bars.length > MAX_BARS) throw new Error('Kies maximaal 1.500 MusicXML-maten.');
    for (const [localIndex, bar] of bars.entries()) {
      const index=alignedIndexes?.get(bar)??localIndex;
      const print = recognizedPdf ? bar.measure.find((event) => event.print) : undefined;
      const printFlags = attrs(print);
      if (printFlags['new-page'] === 'yes' && localIndex > 0) sourcePageIndex++;
      if (printFlags['new-page'] === 'yes' ||
        (localIndex === 0 && print && (printFlags['new-system'] === 'yes' || child(print.print,'system-layout')))) sourceSystem = 1;
      else if (printFlags['new-system'] === 'yes' && sourceSystem !== undefined) sourceSystem++;
      const notesBefore = part.notes.length, chordsBefore = part.chords.length, gracesBefore = part.graceNotes?.length || 0;
      let cursor = 0, used = 0, onset = 0, barMeter = meter, details = activeVolta ? { volta: activeVolta } : {};
      const writtenGraces=[],clefsInBar=new Map();
      const noteIssues = recognizedScan ? new Set() : null;
      if(recognizedPdf&&Number.isInteger(sourcePages[sourcePageIndex])){
        details.sourcePage=sourcePages[sourcePageIndex];
        if(sourceSystem!==undefined)details.sourceSystem=sourceSystem;
      }
      if(activeEndingText!==undefined)details.endingText=activeEndingText;
      for (const event of bar.measure) {
        if (event.attributes) {
          const data = event.attributes;
          divisions = numberAt(data, 'divisions', divisions);
          if (!Number.isFinite(divisions) || divisions <= 0) throw new Error('MusicXML bevat een ongeldige tijdsverdeling.');
          const time = child(data, 'time');
          if (time) {
            const n = numberAt(time, 'beats'), d = numberAt(time, 'beat-type');
            if (!meterIsValid(n, d)) throw new Error('Deze MusicXML-maatsoort kan niet betrouwbaar als enkelvoudige maat worden gelezen.');
            meter = [n, d];
            if (cursor === 0) barMeter = meter;
            else warnings.add('Een maatsoort wisselt binnen een maat. De notenposities zijn behouden.');
          }
          if(has(data,'staves')){
            const declared=numberAt(data,'staves',NaN);
            if(!Number.isInteger(declared)||declared<1||declared>MAX_STAVES)throw Error('MusicXML bevat een ongeldig aantal notenbalken.');
            part.staves=Math.max(part.staves??1,declared);
            if(declared>1)writtenPresetEligible=false;
          }
          for(const row of data.filter(row=>row.clef)){
            const {clef}=row,attributes=attrs(row),staff=Number(attributes.number??1),sign=textAt(clef,'sign');
            const change={staff,offset:cursor,sign,...(has(clef,'line')?{line:numberAt(clef,'line',NaN)}:{}),
              ...(has(clef,'clef-octave-change')?{octaveChange:numberAt(clef,'clef-octave-change',NaN)}:{}),...(attributes['print-object']==='no'?{hidden:true}:{})};
            if(!validStaffClef(change,Infinity))throw Error('MusicXML bevat een ongeldige sleutel of notenbalk voor een sleutelwissel.');
            clefsInBar.set(`${staff}:${cursor}`,change);
            if(sign!=='G'||(change.line??2)!==2||staff!==1)writtenPresetEligible=false;
            if(localIndex===0&&staff===1&&cursor===0&&['G','F','C','TAB','percussion'].includes(sign)){
              part.clef=sign;
              if(change.line!==undefined)part.clefLine=change.line;
            }
            if(change.octaveChange!==undefined)sourceNotation.clefOctaves.push({measure:index,beat:cursor,octaveChange:change.octaveChange,...(attributes.number!==undefined?{staff}:{})});
          }
          for (const change of data.filter(row => row.transpose)) {
            const transpose = change.transpose;
            const amount = numberAt(transpose, 'chromatic') + 12 * numberAt(transpose, 'octave-change');
            if (!Number.isInteger(amount) || Math.abs(amount) > 48) throw new Error('MusicXML bevat een ongeldige instrumenttranspositie.');
            const staff=Number(attrs(change).number),diatonic=numberAt(transpose,'diatonic',NaN);
            sourceNotation.transpositions.push({measure:index,beat:cursor,chromatic:numberAt(transpose,'chromatic'),octaveChange:numberAt(transpose,'octave-change'),...(Number.isInteger(diatonic)?{diatonic}:{}),...(Number.isInteger(staff)&&staff>0?{staff}:{})});
            if (attrs(change).number) transposeByStaff.set(String(attrs(change).number), amount);
            else { transposition = amount; transposeByStaff.clear(); }
          }
          const keyEntry = data.find(row => row.key);
          if (keyEntry) {
            const mode = textAt(keyEntry.key, 'mode'), fifths = numberAt(keyEntry.key, 'fifths', NaN);
            const written = (mode === 'minor' ? minorKeys : keys)[fifths];
            if (written) {
              const offset = transposeByStaff.get(String(attrs(keyEntry).number || '1')) ?? transposition;
              const tonic = transposeChord(written, offset % 12, fifths < 0 || offset < 0);
              if (localIndex === 0 && cursor === 0) {
                part.key = tonic;
                if (mode) part.mode = mode;
                if (tonic !== written) part.writtenKey = written;
                if (score.parts.length === 1) { score.key = tonic; if (mode) score.mode = mode; }
              } else if (recognizedPdf) {
                if (score.parts.length === 1) { details.key = tonic; if (mode) details.mode = mode; }
              } else {
                keyChanges.set(index, { key: tonic, ...(mode ? { mode } : {}) });
                if (cursor > 1e-7) warnings.add('Een toonsoortwissel binnen een maat wordt aan het maatbegin getoond. De notentijden zijn behouden.');
              }
            }
          }
          const staff = child(data, 'staff-details');
          const tuning = staff?.filter(row => row['staff-tuning']);
          if (tuning?.length && !part.tuning) {
            const sound = tuning.map(row => ({ line: Number(attrs(row).line), midi: xmlPitch(row['staff-tuning'], 'tuning-') })).sort((a, b) => a.line - b.line);
            if (sound.every(row => pitches(row.midi))) part.tuning = sound.map(row => row.midi);
          }
          const capo = numberAt(staff, 'capo', NaN);
          if (localIndex === 0 && Number.isInteger(capo) && capo >= 0 && capo <= 24) part.capo = capo;
        }
        if (event.backup || event.forward) {
          const duration = numberAt(event.backup || event.forward, 'duration') / divisions;
          if (!Number.isFinite(duration) || duration < 0) throw new Error('Een MusicXML-positie is ongeldig.');
          cursor += event.backup ? -duration : duration;
          if (cursor < -1e-7) throw new Error('Een MusicXML-stem springt terug vóór het maatbegin.');
          cursor = Math.max(0, cursor);
          used = Math.max(used, cursor);
        }
        if (event.direction || event.sound) {
          const sound = event.sound ? event : event.direction.find(item => item.sound);
          const beat = cursor + numberAt(event.direction, 'offset') / divisions;
          let bpm = Number(attrs(sound).tempo);
          if (!tempoIsValid(bpm)) {
            const metronome = child(child(event.direction, 'direction-type'), 'metronome');
            const unit = { whole: 4, half: 2, quarter: 1, eighth: .5, '16th': .25 }[textAt(metronome, 'beat-unit')];
            const dots = children(metronome, 'beat-unit-dot').length;
            bpm = numberAt(metronome, 'per-minute') * unit * (2 - 2 ** -dots);
          }
          if (Number.isFinite(beat) && tempoIsValid(bpm)) tempoReadings.push({ index, beat, bpm });
          if(event.direction&&Number.isFinite(beat)&&beat>=0){
            const types=children(event.direction,'direction-type').flat(),dynamic=children(types,'dynamics').flat().map(row=>Object.keys(row).find(key=>NOTE_DYNAMICS.includes(key))).find(Boolean);
            const wedges=types.filter(row=>row.wedge).map(row=>({type:attrs(row).type,number:Number(attrs(row).number??1)}));
            if(dynamic||wedges.length)writtenDirections.push({index,beat,dynamic,wedges,staff:Number(textAt(event.direction,'staff'))||null,voice:textAt(event.direction,'voice')||null});
          }
          if (event.direction) readMeasureDirection(event,details,cursor,divisions);
          else {
            readNavigationSound(event,details);
            readFinePosition(null,event,details,cursor,divisions);
          }
        }
        const shorthand = event.direction && readChordShorthand(event);
        if (event.harmony || shorthand) {
          const node = event.harmony || event.direction;
          const written = shorthand || harmonySymbol(node);
          const staff = textAt(node, 'staff') || '1';
          const offset = transposeByStaff.get(staff) ?? transposition;
          const symbol = written && !/^N\.C\.$/.test(written) ? transposeChord(written, offset % 12, offset < 0 || /b/.test(part.key || '')) : written;
          const beat = cursor + numberAt(node, 'offset') / divisions;
          if (symbol && Number.isFinite(beat)) {
            if (++noteCount > MAX_NOTES) throw new Error('Gebruik een fragment met maximaal 50.000 noten en akkoorden.');
            part.chords.push({ beat, symbol, ...(written === symbol ? {} : { writtenSymbol: written }) });
          }
          else warnings.add('Sommige akkoordnamen konden niet eenduidig worden gelezen.');
        }
        if (event.barline) {
          if(has(event.barline,'coda'))details.coda=true;
          if(has(event.barline,'segno'))details.segno=true;
          const location = attrs(event).location || 'right';
          const style = textAt(event.barline,'bar-style');
          if (location === 'left' && style === 'light-light') details.beginBarline = 'double';
          if (location === 'left' && (style === 'none' || style === 'regular')) details.beginBarline = style === 'regular' ? 'single' : 'none';
          if (location === 'right' && style === 'light-light') details.doubleBarline = true;
          if (location === 'right' && style === 'light-heavy') details.finalBarline = true;
          if (location === 'right' && (style === 'none' || style === 'regular')) details.endBarline = style === 'regular' ? 'single' : 'none';
          for (const marker of event.barline) {
            if (marker.repeat) {
              if (attrs(marker).direction === 'forward') details.repeatStart = true;
              if (attrs(marker).direction === 'backward') {
                details.repeatEnd = Math.max(2, Math.min(16, Number(attrs(marker).times) || 2));
                if(['yes','no'].includes(attrs(marker)['after-jump']))details.repeatAfterJump=attrs(marker)['after-jump']==='yes';
              }
            }
            if (marker.ending) {
              const kind = attrs(marker).type;
              if (kind === 'start') {
                const numbers = String(attrs(marker).number || '').split(',').map(Number).filter(value => Number.isInteger(value) && value > 0 && value <= 16);
                activeVolta = numbers.length ? numbers : undefined;
                if (activeVolta) details.volta = activeVolta;
                const label=marker.ending.filter(item=>'#text'in item).map(item=>String(item['#text'])).join('')
                  .replace(/[\u0000-\u001f\u007f]/g,' ').slice(0,120);
                activeEndingText=label || (!numbers.length ? '' : undefined);
                if(activeEndingText!==undefined)details.endingText=activeEndingText;
              } else if (kind === 'stop' || kind === 'discontinue') {
                activeVolta = undefined;
                activeEndingText = undefined;
              }
            }
          }
        }
        if (!event.note) continue;
        const data = event.note, duration = numberAt(data, 'duration') / divisions;
        if (!Number.isFinite(duration) || duration < 0) throw new Error('Een MusicXML-noot heeft een ongeldige duur.');
        if (has(data, 'grace')) {
          const staff = textAt(data, 'staff') || '1';
          const midi = xmlPitch(child(data, 'pitch'), '') + (transposeByStaff.get(staff) ?? transposition);
          if (pitches(midi)) {
            if (++noteCount > MAX_NOTES) throw new Error('Gebruik een fragment met maximaal 50.000 noten en akkoorden.');
            (part.graceNotes ??= []).push({ beat: cursor, midi, type: textAt(data, 'type'), staff: Number(staff) || 1 });
            const grace=attrs(data.find(row=>Object.hasOwn(row,'grace')));
            writtenGraces.push({beat:cursor,midi,staff:Number(staff)||1,voice:textAt(data,'voice')||'1',...(Number(grace['steal-time-following'])>0?{placement:'on'}:Number(grace['steal-time-previous'])>0?{placement:'before'}:{}),slash:grace.slash==='yes'});
          }
          warnings.add('Voorslagen zonder vaste tijd staan buiten de afspeeltijdlijn.');
          continue;
        }
        if (!has(data, 'chord')) { onset = cursor; cursor += duration; }
        used = Math.max(used, cursor, onset + duration);
        if (has(data, 'rest')) {
          if (duration > 0) {
            if (++noteCount > MAX_NOTES) throw Error('Gebruik een fragment met maximaal 50.000 noten, rusten en akkoorden.');
            const ratio=child(data,'time-modification');
            const actual=numberAt(ratio,'actual-notes'),normal=numberAt(ratio,'normal-notes');
            (details.sourceRests??=[]).push({offset:onset,duration,partId:part.id,staff:Number(textAt(data,'staff'))||1,
              voice:textAt(data,'voice')||'1',...(actual>0&&normal>0?{tuplet:{actual,normal}}:{})});
          }
          continue;
        }
        const pitch = child(data, 'pitch'), unpitched = child(data, 'unpitched');
        const staff = textAt(data, 'staff') || '1';
        const instrumentId=attrs(data.find(row=>Object.hasOwn(row,'instrument'))).id;
        const drumKey=(instrumentId?percussionKeys.get(instrumentId):percussionKeys.size===1?[...percussionKeys.values()][0]:undefined)??part.defaultDrumPitch;
        let midi = pitch ? xmlPitch(pitch, '') + (transposeByStaff.get(staff) ?? transposition) : drumKey??xmlPitch(unpitched, 'display-');
        if (Number.isFinite(midi) && !Number.isInteger(midi)) { midi = Math.round(midi); warnings.add('Een microtonale toon is afgerond naar de dichtstbijzijnde MIDI-noot.'); }
        if (!pitches(midi) || duration <= 0) throw new Error('Een MusicXML-noot heeft een onleesbare toonhoogte of duur.');
        if (++noteCount > MAX_NOTES) throw new Error('Gebruik een fragment met maximaal 50.000 noten.');
        const note = { beat: onset, duration, midi, staff: Number(staff) || 1, voice: textAt(data, 'voice') || '1', ...(unpitched ? { unpitched:true,displayStep:textAt(unpitched,'display-step'),displayOctave:numberAt(unpitched,'display-octave',5),...(drumKey===undefined?{percussionKeyUnknown:true}:{}) } : {}) };
        if(unpitched&&drumKey===undefined)warnings.add('Ongestemde bronnoten zonder GM-toewijzing behouden hun geschreven positie. Kies de slagwerkklank vóór afspelen of MIDI-export.');
        const stem=textAt(data,'stem');if(['up','down','none'].includes(stem))note.stem=stem;
        const sourceTranspose=transposeByStaff.get(staff)??transposition,alter=numberAt(pitch,'alter'),writtenOctave=numberAt(pitch,'octave',NaN),writtenStep=textAt(pitch,'step'),writtenAccidental=textAt(data,'accidental');
        const declaredInterval=writtenInterval(declaredWrittenPreset(sourceNotation.transpositions.at(-1)));
        if(pitch&&part.composed&&writtenPresetEligible&&declaredInterval&&
          Number.isInteger(alter)&&Math.abs(alter)<=2&&Object.hasOwn(chromatic,writtenStep)&&Number.isInteger(writtenOctave)){
          const moved=transposeSpelledPitch({letter:writtenStep,alter,octave:writtenOctave},declaredInterval);
          if(moved.midi===midi&&Math.abs(moved.alter)<=2){note.spelling={step:moved.letter,alter:moved.alter,octave:moved.octave};if(writtenAccidental)note.accidental=['flat-flat','flat','natural','sharp','double-sharp'][moved.alter+2];}
          else warnings.add('De bronspelling valt buiten de ondersteunde dubbele voortekens; de klinkende toon is behouden.');
        }
        if(pitch&&sourceTranspose%12===0&&Number.isInteger(alter)&&alter>=-2&&alter<=2&&Object.hasOwn(chromatic,writtenStep)&&Number.isInteger(writtenOctave)&&(alter!==0||writtenAccidental)){
          const spelling={step:writtenStep,alter,octave:writtenOctave+sourceTranspose/12};
          if((spelling.octave+1)*12+chromatic[spelling.step]+spelling.alter===midi){note.spelling=spelling;if(['flat-flat','flat','natural','sharp','double-sharp'][alter+2]===writtenAccidental)note.accidental=writtenAccidental;}
        }
        if(has(data,'cue'))note.playbackMuted=true;
        const beamRows=data.filter(row=>row.beam),writtenType=textAt(data,'type');
        if(beamRows.length||writtenType){
          note.beams=validateBeamMetadata(beamRows.map(row=>({number:Number(attrs(row).number??1),type:value(row.beam)})));
          const unit={long:16,breve:8,whole:4,half:2,quarter:1,eighth:.5,'16th':.25,'32nd':.125,'64th':.0625,'128th':.03125,'256th':.015625,'512th':.0078125,'1024th':.00390625}[writtenType];
          if(unit)note.writtenDuration=unit*(2-2**-children(data,'dot').length);
        }
        if (noteIssues) collectRecognitionNoteIssues(noteIssues, data, pitch, note);
        const notations = child(data, 'notations');
        const expressionRows=(notations??[]).filter(row=>row['other-notation']&&value(row['other-notation']).startsWith('guitarist-companion-expression:'));
        let validExpressionMetadata=false;
        if(expressionRows.length){
          try{
            const raw=value(expressionRows[0]['other-notation']).slice('guitarist-companion-expression:'.length);
            if(expressionRows.length!==1||raw.length>4096)throw Error('expression metadata size');
            const extra=JSON.parse(raw);
            if(!extra||Array.isArray(extra)||extra.version!==1||Object.keys(extra).some(key=>!['version','expression'].includes(key)))throw Error('expression metadata shape');
            const expression=extra.expression&&typeof extra.expression==='object'&&!Array.isArray(extra.expression)?{...extra.expression}:extra.expression;
            if(expression&&Object.hasOwn(expression,'duration')){
              delete expression.duration;
              warnings.add('Een nootduur in extra expressie is overgeslagen; de geschreven MusicXML-duur is behouden.');
            }
            validateNoteExpression(expression);noteExpressionBendTarget({...note,expression});validExpressionMetadata=true;
            const written=reconcileWrittenNoteExpression(note,expression,notations);
            if(Object.keys(written).length)note.expression=written;
          }catch{warnings.add('Extra nootexpressie is ongeldig en overgeslagen; de geschreven noten zijn behouden.');}
        }else{
          try{const expression=standardNoteExpression(note,notations);if(Object.keys(expression).length)note.expression=expression;}
          catch{warnings.add('Een standaardexpressieteken valt buiten het ondersteunde bereik; de bronnoot is behouden.');}
        }
        expressionState.set(note,{present:expressionRows.length>0,valid:validExpressionMetadata});
        const slurs = readNoteSlurs(notations, noteIssues);
        if(slurs.length)note.slurs=slurs;
        const phraseRows=(notations??[]).filter(row=>row['other-notation']&&value(row['other-notation']).startsWith('guitarist-companion-phrase:'));
        if(phraseRows.length){
          try{
            const raw=value(phraseRows[0]['other-notation']).slice('guitarist-companion-phrase:'.length);
            if(phraseRows.length!==1||raw.length>512)throw new Error('phrase metadata size');
            const extra=JSON.parse(raw);
            if(!extra||Array.isArray(extra)||extra.version!==1||Object.keys(extra).some(key=>!['version','openTieStart','repeatTieTo','playbackMuted','omitOnFinalPass'].includes(key)))throw new Error('phrase metadata structure');
            validatePhraseData(extra);
            if(Object.hasOwn(extra,'openTieStart'))note.openTieStart=extra.openTieStart;
            if(Object.hasOwn(extra,'repeatTieTo'))note.repeatTieTo=extra.repeatTieTo;
            if(Object.hasOwn(extra,'playbackMuted'))note.playbackMuted=extra.playbackMuted;
            if(Object.hasOwn(extra,'omitOnFinalPass'))note.omitOnFinalPass=extra.omitOnFinalPass;
          }catch{warnings.add('Een extra open bindboog is ongeldig en is overgeslagen; de geschreven noten zijn behouden.');}
        }
        validatePhraseData(note);
        const tieMarks = [...data.filter(item => item.tie), ...(notations || []).filter(item => item.tied)];
        if (tieMarks.some(item => ['start', 'continue'].includes(attrs(item).type))) note.tieStart = true;
        if (tieMarks.some(item => ['stop', 'continue'].includes(attrs(item).type))) note.tieEnd = true;
        const technical = child(notations, 'technical');
        const string = numberAt(technical, 'string'), fret = numberAt(technical, 'fret', NaN);
        if (Number.isInteger(string) && string >= 1 && string <= 12 && Number.isInteger(fret) && fret >= 0 && fret <= 36) { note.string = string; note.fret = fret; }
        if (has(technical, 'hammer-on')) note.technique = 'hammer-on';
        else if (has(technical, 'pull-off')) note.technique = 'pull-off';
        else if (has(notations, 'slide')) note.technique = 'slide';
        else if (has(technical, 'harmonic')) note.technique = 'harmonic';
        else if (has(technical, 'bend')) note.technique = 'bend';
        const actual = numberAt(child(data, 'time-modification'), 'actual-notes'), normal = numberAt(child(data, 'time-modification'), 'normal-notes');
        if (actual > 0 && normal > 0) note.tuplet = { actual, normal };
        const lyric = textAt(child(data, 'lyric'), 'text');
        if (lyric) note.lyric = clean(lyric);
        part.notes.push(note);
      }
      const meteredLength = barMeter[0] * 4 / barMeter[1];
      const implicit = attrs(bar).implicit === 'yes' || attrs(bar).number === '0';
      const length = implicit && used > 0 ? used : Math.max(meteredLength, used);
      if(clefsInBar.size)staffClefs.set(index,[...clefsInBar.values()].sort((a,b)=>a.offset-b.offset||a.staff-b.staff));
      if(details.fineOffset>=length-1e-7)delete details.fineOffset;
      const label = attrs(bar).number, previous = barReadings[index];
      if (!previous) barReadings[index] = { length, meter: barMeter, label, details };
      else {
        if (previous.label !== label) throw new Error('Maatnummers komen niet overeen tussen de MusicXML-partijen. Exporteer de gewenste partij apart.');
        if (Math.abs(previous.length - length) > 1e-7) warnings.add('Sommige stemmen vullen een maat verschillend. De langste stem bepaalt de maatgrens; aanslagen en nootduren binnen de maat zijn behouden.');
        if (String(previous.meter) !== String(barMeter)) warnings.add('Partijen gebruiken verschillende maatsoorten. Het blad gebruikt de maatsoort van de eerste partij.');
        previous.length = Math.max(previous.length, length);
        const rests=[...(previous.details.sourceRests??[]),...(details.sourceRests??[])];
        previous.details = { ...details, ...previous.details, ...(rests.length ? {sourceRests:rests} : {}) };
      }
      const overflow = used > meteredLength + 1e-7 && part.notes.length > notesBefore;
      if (overflow) warnings.add('Een maat bevat meer notentijd dan de maatsoort aangeeft. De bronduur is behouden.');
      const barIssue = recognizedScan ? recognitionMeasureIssue(bar, overflow) : undefined;
      const reviewReason = noteIssues && [barIssue, ...noteIssues].filter(Boolean).join(' ');
      if (recognizedPdf && localIndex < OPENING_METER_MEASURES) {
        opening.push({
          index, used, implicit, hasNotes: part.notes.length > notesBefore,
          declaredTime: bar.measure.some((event) => has(event.attributes, 'time')),
        });
      }
      const graceGroups=Map.groupBy(writtenGraces,grace=>`${grace.beat}:${grace.staff}:${grace.voice}`),noteGroups=Map.groupBy(part.notes.slice(notesBefore),note=>`${note.beat}:${note.staff}:${note.voice}`);
      for(const [key,notes]of noteGroups){
        const graces=graceGroups.get(key)??[];
        if(notes.length!==1||graces.length>1)continue;
        const note=notes[0],state=expressionState.get(note);if(state?.present&&!state.valid)continue;
        const expression={...note.expression};
        if(graces.length){const {midi,placement,slash}=graces[0];const original=expression.grace;expression.grace={midi,placement:placement??original?.placement??'before',...(slash===true||original?.slash!==undefined?{slash:slash??original.slash}:{})};}
        else delete expression.grace;
        if(Object.keys(expression).length)note.expression=expression;else delete note.expression;
      }
      timeline[index]={ notesBefore, chordsBefore, gracesBefore, notesAfter: part.notes.length, chordsAfter: part.chords.length, gracesAfter: part.graceNotes?.length || 0, reviewReason };
    }
    if(sourceNotation.transpositions.length||sourceNotation.clefOctaves.length)retainSourceNotation(part,sourceNotation,warnings,{allowWrittenPreset:writtenPresetEligible});
  }
  let start = 0;
  for (const bar of barReadings) {
    measure(score.measures, start, bar.length, bar.meter, bar.label, bar.details);
    start += bar.length;
  }
  if (!recognizedPdf) {
    const bars = score.measures;
    const primaryKeys = timelines[0].keyChanges;
    const primarySignature = JSON.stringify([...primaryKeys]);
    score.measures = applyMeasureKeys(bars, primaryKeys);
    for (const { part, keyChanges } of timelines.slice(1)) {
      if ((part.key || keyChanges.size) && JSON.stringify([...keyChanges]) !== primarySignature) part.measures = applyMeasureKeys(bars, keyChanges);
    }
  }
  const openingIssues = recognizedPdf ? uncertainOpeningMeter(timelines.map(({ opening }) => opening), defaultMeter) : [];
  for (const [partIndex, { part, timeline,writtenDirections,staffClefs }] of timelines.entries()) {
    const issue = openingIssues[partIndex];
    if (issue) {
      const entry = timeline[issue.index];
      entry.reviewReason = [entry.reviewReason, issue.reason].filter(Boolean).join(' ');
    }
    if (recognizedScan) markRecognitionMeasures(part, score, timeline, { aligned: Boolean(alignedIndexes), singlePart: timelines.length === 1 });
    const simpleRecognizedClef=recognizedPdf&&staffClefs.size===1&&staffClefs.get(0)?.length===1&&
      staffClefs.get(0).every(change=>change.staff===1&&change.offset===0&&change.sign===part.clef&&!change.hidden&&change.octaveChange===undefined&&
        (change.sign!=='TAB'||change.line===undefined));
    if(staffClefs.size&&!simpleRecognizedClef)part.measures=(part.measures??score.measures).map((bar,index)=>{
      const changes=staffClefs.get(index);
      return changes?{...bar,staffClefs:changes}:bar;
    });
    const count=staffCount(part);
    if(count>1)part.staves=count;else delete part.staves;
    for (const [index, slice] of timeline.entries()) {
      if(!slice)continue;
      const offset = score.measures[index].start;
      for (let note = slice.notesBefore; note < slice.notesAfter; note++) part.notes[note].beat += offset;
      for (let chord = slice.chordsBefore; chord < slice.chordsAfter; chord++) part.chords[chord].beat += offset;
      for (let grace = slice.gracesBefore; grace < slice.gracesAfter; grace++) part.graceNotes[grace].beat += offset;
    }
    part.chords = part.chords.filter(chord => chord.beat >= 0);
    const unpitched = part.notes.filter(note => note.unpitched);
    if (unpitched.length && part.instrument !== 'drums') {
      if (unpitched.length === part.notes.length && !part.chords.length) part.instrument = 'drums';
      else {
        part.unpitchedNotes = unpitched;
        part.notes = part.notes.filter(note => !note.unpitched);
        warnings.add('Ongestemde tekens blijven als brongegevens bij hun partij en worden niet als gitaarnoten gespeeld.');
      }
    }
    part.notes.sort((a, b) => a.beat - b.beat || a.midi - b.midi);
    part.chords.sort((a, b) => a.beat - b.beat);
    reconcileWrittenDirections(part,writtenDirections,score.measures,expressionState,warnings);
  }
  for (const entry of tempoReadings) {
    const beat = score.measures[entry.index].start + entry.beat;
    if (beat < 0) continue;
    if (!tempos.has(beat)) tempos.set(beat, entry.bpm);
    else if (tempos.get(beat) !== entry.bpm) warnings.add('Partijen vermelden verschillende tempi. Het eerste tempo op elke positie is gebruikt.');
  }
  score.tempo = tempos.get(0) ?? score.tempo;
  score.tempoMap = [{ beat: 0, bpm: score.tempo }, ...[...tempos].filter(([beat]) => beat > 0).sort(([a], [b]) => a - b).map(([beat, bpm]) => ({ beat, bpm }))];
  score.warnings.push(...warnings);
  return score;
}

function storedMusicXmlTypes(identification,parts){
  const fields=(child(identification,'miscellaneous')??[]).filter(row=>row['miscellaneous-field']&&attrs(row).name==='guitarist-companion-instrument-type');
  const known=new Set(parts.map(part=>clean(attrs(part).id,160))), types=new Map();
  for(const field of fields.slice(0,MAX_PARTS)){
    try{
      const raw=value(field['miscellaneous-field']);
      if(raw.length>1024)continue;
      const record=JSON.parse(raw),type=notationInstrument(record?.id);
      if(record?.version===1&&known.has(record.partId)&&type&&!types.has(record.partId))types.set(record.partId,type);
    }catch{}
  }
  return types;
}

export async function parseMusicXml(text, { name = 'Partituur.musicxml', recognizedPdf = false, recognizedScan = recognizedPdf, sourcePages = [] } = {}) {
  const tree = await xmlTree(String(text));
  const root = child(tree, 'score-partwise');
  if (!root) throw new Error('Kies MusicXML in het score-partwise-formaat.');
  const score = newScore(name, 'MusicXML', textAt(child(root, 'work'), 'work-title') || textAt(root, 'movement-title'));
  const identification = child(root, 'identification');
  const composer = identification?.find(row => row.creator && attrs(row).type === 'composer');
  const artist = identification?.find(row => row.creator && attrs(row).type === 'performer');
  if (composer) score.composer = clean(value(composer.creator));
  if (artist) score.artist = clean(value(artist.creator));
  const parts = root.filter(row => row.part);
  if (!parts.length || parts.length > MAX_PARTS) throw new Error('MusicXML moet tussen 1 en 128 partijen bevatten.');
  const composedRows=(child(identification,'miscellaneous')||[]).filter(row=>row['miscellaneous-field']&&attrs(row).name==='guitarist-companion-composed-parts');
  let composedParts=[],badComposed=false;
  if(composedRows.length)try{
    const raw=value(composedRows[0]['miscellaneous-field']);if(composedRows.length!==1||raw.length>24000)throw Error('composed size');
    const ids=JSON.parse(raw),known=new Set(parts.map(part=>clean(attrs(part).id,160)));
    if(!Array.isArray(ids)||ids.length>MAX_PARTS||new Set(ids).size!==ids.length||ids.some(id=>typeof id!=='string'||!id.length||id.length>160||/[\u0000-\u001f\u007f]/.test(id)||!known.has(id)))throw Error('composed ids');
    composedParts=ids;
  }catch{badComposed=true;}
  const storedTypes=storedMusicXmlTypes(identification,parts);
  const result=musicXmlBars(parts, child(root, 'part-list') || [], score, { recognizedPdf, recognizedScan, sourcePages, composedParts,storedTypes });
  const notationMetadata=(child(identification,'miscellaneous')||[]).filter(row=>row['miscellaneous-field']&&attrs(row).name==='guitarist-companion-source-notation');
  if(notationMetadata.length){try{
    const raw=value(notationMetadata[0]['miscellaneous-field']);if(notationMetadata.length!==1||raw.length>2*1024*1024)throw Error('source notation size');
    const stored=JSON.parse(raw),part=result.parts.find(part=>part.id===stored.partId);
    if(!stored||Array.isArray(stored)||stored.version!==1||Object.keys(stored).some(key=>!['version','partId','notation'].includes(key))||!part)throw Error('source notation target');
    const currentWrittenPreset=part.notationTransposition;
    retainSourceNotation(part,stored.notation,result.warnings,{allowWrittenPreset:Boolean(currentWrittenPreset&&sourceWrittenPreset(stored.notation)===currentWrittenPreset)});
    // The current XML's explicit, checked interval owns the display choice.
    // Archived source metadata alone never opts a concert document into it.
    if(currentWrittenPreset){part.notationTransposition=currentWrittenPreset;part.writtenOctaveShift=0;part.sourceNotation.display='written-preset';}
  }catch{result.warnings.push('Extra bronnotatiegegevens zijn ongeldig en overgeslagen; de klinkende MusicXML-tonen zijn behouden.');}}
  if(badComposed)result.warnings.push('Extra compositiegegevens zijn ongeldig en overgeslagen; de geschreven muziek is behouden.');
  const tempoMetadata=(child(identification,'miscellaneous')||[]).filter(row=>row['miscellaneous-field']&&attrs(row).name==='guitarist-companion-tempo-map');
  if(tempoMetadata.length){
    try{
      const raw=value(tempoMetadata[0]['miscellaneous-field']);if(tempoMetadata.length!==1||raw.length>1024*1024)throw Error('tempo metadata size');
      const extra=JSON.parse(raw);
      if(!extra||Array.isArray(extra)||extra.version!==1||Object.keys(extra).some(key=>!['version','tempo','points'].includes(key))||!Number.isFinite(extra.tempo)||extra.tempo<15||extra.tempo>1000||!Array.isArray(extra.points)||extra.points.length>10000||extra.points.some(row=>!row||Object.keys(row).some(key=>!['beat','bpm','transition','beforeBpm'].includes(key))||!Number.isFinite(row.beat)||row.beat<0||row.beat>50000||!Number.isFinite(row.bpm)||row.bpm<15||row.bpm>1000||Object.hasOwn(row,'beforeBpm')&&(!Number.isFinite(row.beforeBpm)||row.beforeBpm<15||row.beforeBpm>1000)))throw Error('tempo metadata shape');
      scoreTempoPoints({tempo:extra.tempo,tempoMap:extra.points});result.tempo=extra.tempo;result.tempoMap=extra.points;
    }catch{result.warnings.push('Extra tempocurve is ongeldig en overgeslagen; de geschreven tempi zijn behouden.');}
  }
  const endingLabels=(child(identification,'miscellaneous')||[]).filter(row=>row['miscellaneous-field']&&attrs(row).name==='guitarist-companion-ending-labels');
  if(endingLabels.length){
    try{
      const raw=value(endingLabels[0]['miscellaneous-field']);
      if(endingLabels.length!==1||raw.length>256*1024)throw new Error('ending label metadata size');
      const data=JSON.parse(raw),seen=new Set();
      if(!data||Array.isArray(data)||data.version!==1||Object.keys(data).some(key=>!['version','measures'].includes(key))||!Array.isArray(data.measures)||data.measures.length>MAX_BARS)throw new Error('ending label metadata structure');
      for(const entry of data.measures){
        if(!entry||Array.isArray(entry)||Object.keys(entry).some(key=>!['measure','text'].includes(key))||!Number.isInteger(entry.measure)||entry.measure<1||entry.measure>result.measures.length||seen.has(entry.measure)||!validEndingText(entry.text)||!hasEnding(result.measures[entry.measure-1]))throw new Error('ending label metadata target');
        if(entry.text!=='' && (entry.text===entry.text.trim()||entry.text.trim() && entry.text.trim()!==result.measures[entry.measure-1].endingText))throw new Error('ending label metadata text');
        seen.add(entry.measure);
      }
      for(const entry of data.measures)for(const grid of [result.measures,...result.parts.map(part=>part.measures).filter(Boolean)])grid[entry.measure-1].endingText=entry.text;
    }catch{
      result.warnings.push('Extra lege eindeteksten zijn ongeldig en zijn overgeslagen; de geschreven MusicXML-muziek is behouden.');
    }
  }
  for(const part of result.parts)for(const note of part.notes){
    if(note.repeatTieTo>(part.measures??result.measures).length){delete note.repeatTieTo;result.warnings.push('Een bindboog verwijst naar een ontbrekende bronmaat; het ongeldige herhalingsdoel is overgeslagen.');}
  }
  const metadata=(child(identification,'miscellaneous')||[]).filter(row=>row['miscellaneous-field']&&attrs(row).name==='guitarist-companion-ending-repeats');
  if(metadata.length){
    try{
      const raw=value(metadata[0]['miscellaneous-field']);
      if(metadata.length!==1||raw.length>64*1024)throw new Error('metadata size');
      const data=JSON.parse(raw),seen=new Set();
      if(!data||Array.isArray(data)||data.version!==1||Object.keys(data).some(key=>!['version','measures'].includes(key))||!Array.isArray(data.measures)||data.measures.length>MAX_BARS)throw new Error('metadata structure');
      for(const entry of data.measures){
        if(!entry||Array.isArray(entry)||Object.keys(entry).some(key=>!['measure','afterJump','times'].includes(key))||!Number.isInteger(entry.measure)||entry.measure<1||entry.measure>result.measures.length||seen.has(entry.measure))throw new Error('metadata measure');
        seen.add(entry.measure);
        if(!Object.hasOwn(entry,'afterJump')&&!Object.hasOwn(entry,'times')||Object.hasOwn(entry,'afterJump')&&typeof entry.afterJump!=='boolean'||Object.hasOwn(entry,'times')&&(!Number.isInteger(entry.times)||entry.times<2||entry.times>16))throw new Error('metadata repeat');
        const bar=result.measures[entry.measure-1];
        if(!bar.repeatEnd||!hasEnding(bar))throw new Error('metadata target');
      }
      for(const entry of data.measures){
        for(const grid of [result.measures,...result.parts.map(part=>part.measures).filter(Boolean)]){
          const bar=grid[entry.measure-1];
          if(Object.hasOwn(entry,'afterJump'))bar.repeatAfterJump=entry.afterJump;
          if(Object.hasOwn(entry,'times'))bar.repeatEnd=entry.times;
        }
      }
    }catch{
      result.warnings.push('Extra herhaalinstellingen van Guitarist Companion zijn ongeldig en zijn overgeslagen. De geschreven MusicXML-muziek is behouden.');
    }
  }
  const routeMetadata=(child(identification,'miscellaneous')||[]).filter(row=>row['miscellaneous-field']&&attrs(row).name==='guitarist-companion-performance-order');
  if(routeMetadata.length){
    try{
      const raw=value(routeMetadata[0]['miscellaneous-field']);
      if(routeMetadata.length!==1||raw.length>128*1024)throw new Error('route metadata size');
      const data=JSON.parse(raw);
      if(!data||Array.isArray(data)||data.version!==1||Object.keys(data).some(key=>!['version','measures'].includes(key)))throw new Error('route metadata structure');
      validatePerformanceOrder(data.measures,result.measures.length);
      for(const part of result.parts)if(part.measures)validatePerformanceOrder(data.measures,part.measures.length);
      result.performanceOrder=data.measures;
    }catch{
      result.warnings.push('De extra uitvoeringsroute van Guitarist Companion is ongeldig en is overgeslagen. De geschreven MusicXML-muziek is behouden.');
    }
  }
  return checkScore(result);
}

async function compressedScore(bytes) {
  const { unzipSync } = await import('fflate');
  const containerPath = 'META-INF/container.xml';
  const select = path => {
    let entries=0,matches=0;
    const limit=path===containerPath?64*1024:MAX_BYTES;
    const result=unzipSync(bytes, { filter: ({ name, originalSize }) => {
      if(++entries>2048)throw new Error('Dit MXL-bestand bevat te veel archiefbestanden.');
      if (name !== path) return false;
      if(++matches>1)throw new Error('Dit MXL-bestand bevat een dubbele hoofdpartituur of bestandslijst.');
      if (originalSize > limit) throw new Error('De uitgepakte MusicXML is te groot.');
      return true;
    } })[path];
    if(result?.byteLength>limit)throw new Error('De uitgepakte MusicXML is te groot.');
    return result;
  };
  const container = select(containerPath);
  if (!container) throw new Error('Dit MXL-bestand mist de lijst met partituren.');
  const root = child(await xmlTree(decode.decode(container)), 'container');
  const rootfiles = child(root, 'rootfiles')?.filter(entry => entry.rootfile) || [];
  const selected = rootfiles.find(entry => attrs(entry)['media-type'] === 'application/vnd.recordare.musicxml+xml') || rootfiles[0];
  const path = attrs(selected)['full-path'];
  if (typeof path !== 'string' || !/\.(?:xml|musicxml)$/i.test(path) || path.split('/').some(segment => !segment || segment === '.' || segment === '..') || /[\\:\x00]/.test(path)) throw new Error('Dit MXL-bestand noemt geen geldige hoofdpartituur.');
  const xml = select(path);
  if (!xml) throw new Error('De hoofdpartituur ontbreekt in dit MXL-bestand.');
  return decode.decode(xml);
}

export async function parseMidi(bytes, { name = 'Partituur.mid' } = {}) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 14 || decode.decode(bytes.subarray(0, 4)) !== 'MThd' || view.getUint32(4) !== 6) throw new Error('Dit bestand heeft geen geldige MIDI-header.');
  if (view.getUint16(8) > 1) throw new Error('MIDI type 2 bevat losse patronen; exporteer het gekozen patroon als type 0 of 1.');
  const tracks = view.getUint16(10), ppq = view.getUint16(12);
  if (!tracks || tracks > 256 || !ppq || ppq >= 0x8000) throw new Error('Deze MIDI gebruikt een niet-ondersteunde tijdsverdeling of te veel sporen.');
  const midiPackage = await import('@tonejs/midi');
  const Midi = midiPackage.Midi ?? midiPackage.default?.Midi;
  const file = new Midi(bytes);
  const score = newScore(name, 'MIDI', file.name, 120);
  const mappedTempos = new Map([[0, 120]]);
  for (const tempo of file.header.tempos) if (tempoIsValid(tempo.bpm)) mappedTempos.set(tempo.ticks / ppq, tempo.bpm);
  score.tempoMap = [...mappedTempos].sort(([a], [b]) => a - b).map(([beat, bpm]) => ({ beat, bpm }));
  score.tempo = score.tempoMap[0].bpm;
  const key = file.header.keySignatures.find(entry => entry.ticks === 0);
  const fifths = key && Object.keys(keys).find(value => keys[value] === key.key);
  if (fifths !== undefined) {
    score.key = key.scale === 'minor' ? minorKeys[fifths] : keys[fifths];
    score.mode = key.scale;
  }
  const meters = new Map();
  for (const time of file.header.timeSignatures) if (meterIsValid(...time.timeSignature)) meters.set(time.ticks / ppq, time.timeSignature);
  let end = 0, count = 0;
  for (const [index, track] of file.tracks.entries()) {
    if (!track.notes.length) continue;
    const title = clean(track.name) || clean(track.instrument.name) || `Spoor ${index + 1}`;
    const notes = track.notes.filter(note => note.durationTicks > 0).map(note => ({ beat: note.ticks / ppq, duration: note.durationTicks / ppq, midi: note.midi, velocity: note.velocity }));
    count += notes.length;
    if (count > MAX_NOTES) throw new Error('Kies maximaal 50.000 MIDI-noten.');
    if (!notes.length) continue;
    score.parts.push({ id: `midi-track-${index + 1}`, name: title, instrument: instrumentOf(title, track.instrument.number, track.channel === 9),program:track.instrument.number,channel:track.channel,percussion:track.channel===9, notes, chords: [] });
    end = Math.max(end, track.durationTicks / ppq, (track.endOfTrackTicks || 0) / ppq);
  }
  score.measures = rhythmicGrid(end, [...meters].sort(([a], [b]) => a - b).map(([beat, meter]) => ({ beat, meter })));
  return checkScore(score);
}

const isZip = bytes => bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
const isLegacyGp = bytes => /^.FICHIER GUITAR PRO v[345]/i.test(decode.decode(bytes.subarray(0, 32)));
const gpVolume = bytes => decode.decode(bytes.subarray(0, 4));

function guitarProKeys(staff) {
  const changes = new Map();
  let initial, previous;
  for (const bar of staff.bars) {
    const mode = bar.keySignatureType === 1 ? 'minor' : 'major';
    const key = (mode === 'minor' ? minorKeys : keys)[bar.keySignature];
    if (!key || previous?.key === key && previous.mode === mode) continue;
    const signature = { key, mode };
    if (!initial) initial = signature;
    else changes.set(bar.masterBar.index, signature);
    previous = signature;
  }
  return { initial, changes };
}

function applyMeasureKeys(bars, changes) {
  return changes.size ? bars.map((bar, index) => changes.has(index) ? { ...bar, ...changes.get(index) } : bar) : bars;
}

export async function parseGuitarPro(bytes, { name = 'Partituur.gp' } = {}) {
  const zipped = isZip(bytes), volume = gpVolume(bytes);
  if (!isLegacyGp(bytes) && !zipped && volume !== 'BCFS' && volume !== 'BCFZ') throw new Error('Dit bestand heeft geen herkenbare Guitar Pro-inhoud.');
  if (volume === 'BCFZ' && (bytes.length < 8 || new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(4, true) > MAX_BYTES * 2)) throw new Error('De uitgepakte Guitar Pro-inhoud is te groot.');
  if (zipped) {
    const { unzipSync } = await import('fflate');
    let size = 0, entries = 0, found = false;
    unzipSync(bytes, { filter({ name, originalSize }) {
      size += originalSize;
      if (++entries > 2048 || size > MAX_BYTES * 2) throw new Error('De uitgepakte Guitar Pro-inhoud is te groot.');
      if (/^Content\/score\.gpif$/i.test(name)) found = true;
      return false;
    } });
    if (!found) throw new Error('De Guitar Pro-partituur ontbreekt in dit archief.');
  }
  const { importer } = await import('@coderline/alphatab');
  const source = importer.ScoreLoader.loadScoreFromBytes(bytes);
  const ppq = 960; // alphaTab's display tick grid uses 960 ticks per quarter note.
  if (source.masterBars.length > MAX_BARS || source.tracks.length > MAX_PARTS) throw new Error('Kies een fragment met minder maten of partijen.');
  const score = newScore(name, 'Guitar Pro', source.title, tempoIsValid(source.tempo) ? source.tempo : 90);
  if (source.artist) score.artist = clean(source.artist);
  if (source.music) score.composer = clean(source.music);
  const starts = [], tempos = new Map([[0, score.tempo]]);
  let start = 0;
  for (const bar of source.masterBars) {
    const n = bar.timeSignatureNumerator, d = bar.timeSignatureDenominator;
    if (!meterIsValid(n, d)) throw new Error('Guitar Pro bevat een ongeldige maatsoort.');
    const duration = bar.calculateDuration(true) / ppq;
    const length = Number.isFinite(duration) && duration > 0 ? duration : n * 4 / d;
    const volta = Array.from({ length: 8 }, (_, index) => index + 1).filter(number => bar.alternateEndings & (1 << (number - 1)));
    starts.push(start);
    measure(score.measures, start, length, [n, d], undefined, {
      ...(bar.isRepeatStart ? { repeatStart: true } : {}), ...(bar.isRepeatEnd ? { repeatEnd: bar.repeatCount } : {}), ...(volta.length ? { volta } : {}),
      ...(bar.section?.text ? { section: clean(bar.section.text) } : {}),
    });
    for (const tempo of bar.tempoAutomations || []) if (tempoIsValid(tempo.value) && Number.isFinite(tempo.ratioPosition)) tempos.set(start + tempo.ratioPosition * length, tempo.value);
    start += length;
  }
  score.tempoMap = [...tempos].sort(([a], [b]) => a - b).map(([beat, bpm]) => ({ beat, bpm }));
  score.tempo = score.tempoMap[0].bpm;
  let count = 0;
  const keyChangesByPart = new Map();
  for (const [trackIndex, track] of source.tracks.entries()) for (const [staffIndex, staff] of track.staves.entries()) {
    const title = clean(track.name) || `Spoor ${trackIndex + 1}`;
    const part = { id: `gp-track-${trackIndex + 1}-staff-${staffIndex + 1}`, name: track.staves.length > 1 ? `${title} · balk ${staffIndex + 1}` : title,
      instrument: instrumentOf(title, track.playbackInfo.program, staff.isPercussion),program:track.playbackInfo.program,percussion:Boolean(staff.isPercussion),...(staff.isPercussion?{channel:9}:{}), notes: [], chords: [] };
    const { initial, changes } = guitarProKeys(staff);
    if (initial) Object.assign(part, initial);
    keyChangesByPart.set(part.id, changes);
    if (staff.tuning?.length && staff.tuning.every(pitches)) { part.tuning = [...staff.tuning].reverse(); part.capo = staff.capo || 0; }
    for (const bar of staff.bars) {
      const barStart = starts[bar.masterBar.index];
      for (const voice of bar.voices) for (const beat of voice.beats) {
        const begin = barStart + beat.displayStart / ppq, duration = beat.displayDuration / ppq;
        if (!Number.isFinite(begin) || begin < 0 || !Number.isFinite(duration) || duration <= 0) continue;
        if (beat.chord?.name) part.chords.push({ beat: begin, symbol: clean(beat.chord.name, 60) });
        if (beat.isRest && !beat.isEmpty) {
          if (++count > MAX_NOTES) throw Error('Kies maximaal 50.000 Guitar Pro-noten en rusten.');
          const target=score.measures[bar.masterBar.index],offset=begin-barStart;
          const writtenDuration=beat.isFullBarRest?target.length:duration;
          (target.sourceRests??=[]).push({offset,duration:writtenDuration,partId:part.id,voice:String(voice.index+1),
            ...(beat.hasTuplet?{tuplet:{actual:beat.tupletNumerator,normal:beat.tupletDenominator}}:{})});
        }
        for (const sourceNote of beat.notes) {
          if (++count > MAX_NOTES) throw new Error('Kies maximaal 50.000 Guitar Pro-noten.');
          const midi = sourceNote.realValue;
          if (!pitches(midi)) {
            if (staff.isPercussion) continue;
            throw new Error('Een Guitar Pro-noot valt buiten het MIDI-bereik.');
          }
          const note = { beat: begin, duration, midi, ...(voice.index>0?{voice:String(voice.index+1)}:{}) };
          if (sourceNote.string > 0 && sourceNote.string <= staff.tuning?.length && sourceNote.fret >= 0 && sourceNote.fret <= 36) {
            note.string = staff.tuning.length - sourceNote.string + 1; note.fret = sourceNote.fret;
          }
          if (sourceNote.tieDestination) note.tieStart = true;
          if (sourceNote.isTieDestination) note.tieEnd = true;
          if (sourceNote.isHammerPullOrigin && sourceNote.hammerPullDestination) note.technique = sourceNote.hammerPullDestination.fret > sourceNote.fret ? 'hammer-on' : 'pull-off';
          else if (sourceNote.bendPoints?.length) note.technique = 'bend';
          else if (sourceNote.slideOutType || sourceNote.slideInType) note.technique = 'slide';
          else if (sourceNote.harmonicType) note.technique = 'harmonic';
          else if (sourceNote.vibrato) note.technique = 'vibrato';
          if (beat.hasTuplet) note.tuplet = { actual: beat.tupletNumerator, normal: beat.tupletDenominator };
          part.notes.push(note);
        }
      }
    }
    part.notes.sort((a, b) => a.beat - b.beat || a.midi - b.midi);
    part.chords.sort((a, b) => a.beat - b.beat);
    score.parts.push(part);
  }
  const primary = score.parts.find(part => part.instrument !== 'drums' && part.key) ?? score.parts.find(part => part.key);
  if (primary) {
    score.key = primary.key;
    score.mode = primary.mode;
    const bars = score.measures, primaryChanges = keyChangesByPart.get(primary.id);
    const canonical = JSON.stringify([...primaryChanges]);
    score.measures = applyMeasureKeys(bars, primaryChanges);
    for (const part of score.parts) {
      const changes = keyChangesByPart.get(part.id);
      if (JSON.stringify([...changes]) !== canonical) part.measures = applyMeasureKeys(bars, changes);
    }
  }
  return checkScore(score);
}

const scanExtensions = new Set(['pdf', 'png', 'jpg', 'jpeg', 'tif', 'tiff']);
const structuredExtensions = new Set(['musicxml', 'xml', 'mxl', 'mid', 'midi', 'gp', 'gp3', 'gp4', 'gp5', 'gp6', 'gp7', 'gp8', 'gpx', 'cho', 'chordpro', 'chopro', 'tab', 'txt']);

async function inputBytes(file, signal) {
  aborted(signal);
  const isPdf = extension(file?.name) === 'pdf';
  const isAudio = isAudioSource(file?.name);
  const maximum = isPdf ? MAX_PDF_BYTES : isAudio ? MAX_AUDIO_BYTES : MAX_BYTES;
  const label = isPdf ? `PDF van maximaal ${MAX_PDF_MB} MB` : isAudio ? 'audio-opname van maximaal 160 MB' : 'muziekbestand van maximaal 20 MB';
  if (!file?.name || file.size > maximum) throw new Error(`Kies een ${label}.`);
  const bytes = await fileByteArray(file);
  aborted(signal);
  if (!bytes?.length || bytes.byteLength > maximum) throw new Error(`Kies een leesbaar ${label}.`);
  return bytes;
}

async function audioVariants(result, roles, signal) {
  const scores = {};
  for (const role of roles) {
    aborted(signal);
    const variant = result.variants?.find((item) => item?.role === role);
    if (!variant) continue;
    try { scores[role] = await parseMidi(await inputBytes({ name: `${role}.mid`, bytes: variant.bytes }, signal)); }
    catch { aborted(signal); }
  }
  return scores;
}

async function readAudioProfile(audio, result, settings, signal) {
  if (settings.profile === 'solo-violin') {
    const rhythm = rhythmForViolinScore(audio, settings);
    if (rhythm.downbeatSource === 'unresolved') audio.warnings.push('Het begin van de eerste volle maat is onzeker. Je kunt het tijdstip invullen bij import.');
    if (rhythm.tempoMap.length > 1) audio.warnings.push('Tempowisselingen volgen de geschatte puls in de opname.');
    return rhythm;
  }
  if (settings.profile === 'rock') {
    const variants = await audioVariants(result, ['drums', 'bass', 'other'], signal);
    const resultParts = refineRock(audio, variants);
    const rhythm = rhythmForRockScore(audio, resultParts.parts, settings);
    if (!resultParts.isolated.length) audio.warnings.push('Geen extra partijen bevestigd met de gescheiden lagen. Vergelijk de partijen met de opname.');
    for (const part of resultParts.uncertain) audio.warnings.push(`${part}. Controleer het instrument aan de opname.`);
    if (settings.inferMeter && !rhythm.meterEstimated) audio.warnings.push('Geen betrouwbare maatsoortwisselingen gevonden. De gekozen maatsoort is gebruikt.');
    if (rhythm.meterEstimated) audio.warnings.push(`Geschat kwartnoottempo ${rhythm.heardBpm} BPM. Controleer de maatsoorten op het blad.`);
    return rhythm;
  }
  if (settings.profile === 'orchestra') {
    const { left, right } = await audioVariants(result, ['left', 'right'], signal);
    const analysis = refineOrchestra(audio, left, right);
    audio.parts = analysis.parts;
    if (left && right) audio.warnings.push(`Stereocontrole bevestigde ${analysis.reinforced} inzetten en voegde er ${analysis.recovered} toe. Een partij kan meerdere instrumenten bevatten.`);
    else audio.warnings.push('Er zijn onvoldoende afzonderlijke stereobeelden voor extra instrumentcontrole.');
  }
  const rhythm = rhythmForAudioScore(audio, settings.tempo);
  return { ...rhythm, tempoMap: [{ beat: 0, bpm: rhythm.bpm }], meters: [{ beat: 0, meter: [settings.numerator, settings.denominator] }], firstDownbeatSeconds: null };
}

async function importAudio(name, bytes, { transcribeAudio, onStatus, signal }) {
  onStatus?.('Audio openen…');
  const result = await transcribeAudio({ name, bytes });
  aborted(signal);
  if (!result || result.canceled) return null;
  const settings = audioImportSettings(result.settings);
  const audio = await parseMidi(await inputBytes(result, signal), { name });
  const { parts, bpm, end, estimated, tempoMap, meters, firstDownbeatSeconds } = await readAudioProfile(audio, result, settings, signal);
  aborted(signal);
  audio.title = titleFrom(name);
  audio.origin = { filename: name, format: 'Audio', method: 'Dettato', ...(settings.profile ? { profile: settings.profile } : {}),
    ...(firstDownbeatSeconds === null ? {} : { firstDownbeatSeconds }) };
  audio.tempo = bpm;
  audio.tempoMap = tempoMap;
  const audioAnalysis = audioAnalysisFromRecognition(name, result);
  if (audioAnalysis) audio.audioAnalysis = audioAnalysis;
  audio.parts = audioAnalysis ? parts.map(part => ({ ...part, audioSourceIndex: 0 })) : parts;
  audio.measures = rhythmicGrid(end, meters);
  if (settings.tempo === undefined && firstDownbeatSeconds === null) audio.warnings.push(estimated ? `Geschat tempo ${bpm} BPM. Controleer het ritme.` : `Begintempo ${bpm} BPM gebruikt. Controleer tempo en ritme.`);
  audio.warnings.push('Concept uit audio. Controleer instrumentnamen, toonhoogten en ritme aan de opname.');
  if (Array.isArray(result.warnings)) audio.warnings.push(...result.warnings.slice(0, 10).map(value => clean(value)));
  return checkScore(audio);
}

function recognitionPages(pages) {
  if (pages === undefined || pages === '') return [];
  if (Array.isArray(pages)) {
    if (pages.length > MAX_PDF_PAGES || pages.some(page => !Number.isInteger(page) || page < 1 || page > MAX_PDF_PAGES)) throw new Error(`Kies paginanummers tussen 1 en ${MAX_PDF_PAGES}.`);
    return [...new Set(pages)].sort((a, b) => a - b);
  }
  const numbers = new Set(), text=String(pages);
  if(text.length>MAX_PDF_PAGES*8)throw Error('Gebruik paginabereiken om deze selectie aan te geven.');
  for (const segment of text.split(',')) {
    const range = /^\s*(\d{1,3})(?:\s*-\s*(\d{1,3}))?\s*$/.exec(segment);
    if (!range) throw new Error('Gebruik paginanummers zoals 1, 3-5.');
    const start = Number(range[1]), end = Number(range[2] || range[1]);
    if (start < 1 || start > end || end > MAX_PDF_PAGES) throw new Error(`Gebruik een geldig paginabereik van 1 tot ${MAX_PDF_PAGES}.`);
    for (let n = start; n <= end; n++) numbers.add(n);
  }
  return recognitionPages([...numbers]);
}

async function fileHash(bytes) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), value => value.toString(16).padStart(2, '0')).join('');
}

function restorePrintedChords(score, recovery) {
  if (!Array.isArray(recovery)) return;
  for (const part of score.parts) {
    const recovered = recovery.find(entry => entry?.partId === part.id);
    if (!Array.isArray(recovered?.chords) || recovered.chords.length > MAX_NOTES) continue;
    const printed = [], onsets = new Map();
    for (const chord of recovered.chords) {
      if (!chord || !Number.isInteger(chord.measureIndex) || !Number.isFinite(chord.offset)) continue;
      const measure = score.measures[chord.measureIndex], symbol = clean(chord.symbol, 48);
      const shorthand = chord.shorthand === true && chordShorthand.test(symbol);
      if (!measure || chord.offset < 0 || chord.offset >= measure.length || !chordToken.test(symbol) && !shorthand) continue;
      const beat = measure.start + chord.offset, name = chordForm(symbol);
      const names = onsets.get(beat) ?? new Set();
      if (names.has(name)) continue;
      names.add(name);
      onsets.set(beat, names);
      printed.push({ beat, symbol:name,...(chord.estimated===true?{estimated:true}:{}) });
    }
    if (!printed.length) continue;
    const enoughToReplace = recovered.complete === true && printed.length === recovered.chords.length;
    const unchanged = enoughToReplace ? [] : part.chords.filter(chord => !onsets.has(chord.beat));
    part.chords = [...printed, ...unchanged].sort((a, b) => a.beat - b.beat);
    if ([...onsets.values()].some(names => names.size > 1)) score.warnings.push('Sommige gedrukte akkoordnamen delen één herkende tel. De begeleiding speelt het laatste akkoord op die tel.');
  }
}

function retainPdfPositions(score, evidence) {
  const part = score.parts.find((row) => row.id === evidence?.partId);
  if (!part || !Array.isArray(evidence.measures) || evidence.measures.length > MAX_BARS) return;
  const grid = part.measures ?? score.measures;
  const seen = new Set();
  for (const rect of evidence.measures) {
    if (!validSourceRectangle(rect) || !Number.isInteger(rect.measureIndex)) continue;
    const bar = grid[rect.measureIndex];
    if (!bar || bar.sourcePage && bar.sourcePage !== rect.page) continue;
    if (seen.has(rect.measureIndex)) { delete bar.sourceRectangle; continue; }
    const { page, left, top, right, bottom } = rect;
    bar.sourceRectangle = { page, left, top, right, bottom };
    seen.add(rect.measureIndex);
  }
}

async function readMusicXml(bytes, name, options) {
  const text = extension(name) === 'mxl' ? await compressedScore(bytes) : decode.decode(bytes);
  return parseMusicXml(text, { name, ...options });
}

function scanPageMetadata(output, pageSelection) {
    const isPage=page=>Number.isInteger(page)&&page>=1&&page<=MAX_PDF_PAGES;
    const pageList=value=>Array.isArray(value)&&value.length<=MAX_PDF_PAGES&&value.every(isPage)&&new Set(value).size===value.length;
    const recovered=output.recognition?.recovered===true,rasterized=output.recognition?.rasterized===true,rasterizedPages=output.recognition?.rasterizedPages??[];
    const sourcePages=output.recognition?.sourcePages??pageSelection,skippedPages=output.recognition?.skippedPages??[];
    if(!pageList(sourcePages)||!pageList(skippedPages)||!pageList(rasterizedPages)||sourcePages.some(page=>skippedPages.includes(page))||recovered&&(!sourcePages.length||!skippedPages.length)||rasterized&&(!rasterizedPages.length||rasterizedPages.some(page=>!sourcePages.includes(page))))throw new Error('De herkenner leverde ongeldige bronpaginagegevens. Je huidige partij blijft behouden.');
    const pageSequence=output.recognition?.pageSequence??sourcePages;
    if(!Array.isArray(pageSequence)||pageSequence.length>MAX_PDF_PAGES*2||!pageSequence.every(isPage)||
      String([...new Set(pageSequence)])!==String(sourcePages))throw new Error('De volgorde van de herkende bronpagina’s kon niet worden gecontroleerd.');
    return {sourcePages,pageSequence,skippedPages,rasterizedPages,recovered,rasterized};
}

async function parseRecognizedScan(output, { name, ext, pageSelection, sourceSha256, signal, multiple }) {
    if (!['xml', 'musicxml', 'mxl'].includes(extension(output.name))) throw new Error('De notenherkenner leverde geen MusicXML.');
    const {sourcePages,pageSequence,skippedPages,rasterizedPages,recovered,rasterized}=scanPageMetadata(output,pageSelection);
    let score = await readMusicXml(await inputBytes(output, signal), output.name, { recognizedPdf: ext === 'pdf', recognizedScan: true, sourcePages:pageSequence });
    score.recognition = { engine: 'lokale notenherkenning', reviewRequired: true, pages: pageSelection, sourceSha256,
      ...(output.recognition?.partial === true||recovered||rasterized ? { partial: true } : {}),
      ...(rasterized?{rasterized:true,rasterizedPages:[...rasterizedPages]}:{}),
      ...(sourcePages.length?{sourcePages:[...sourcePages]}:{}),...(recovered?{recovered:true,skippedPages:[...skippedPages]}:{}) };
    score.origin = { filename: name, format: ext.toUpperCase(), sourceSha256 };
    score.warnings.push('Concept uit notenherkenning. Vergelijk toonhoogten, ritme en partijen met de scan.');
    if (Array.isArray(output.warnings)) score.warnings.push(...output.warnings.map(warning => clean(warning)).slice(0, 30));
    if (ext === 'pdf') {
      score = mergeRecognizedLeadSheet(score);
      restorePrintedChords(score, output.pdfChords);
      retainPdfPositions(score, output.pdfMeasurePositions);
      score = joinRecognizedMeasures(score, output.pdfMeasureJoins, output.pdfFirstMeasureLabel);
      applyPdfHeader(score, output.pdfHeader, sourcePages);
      reviewRecognizedPdfChords(score, output);
      applyKnownPdfLayout(score, sourceSha256, sourcePages, { checkMeasures:!multiple });
    }
    return checkScore(score);
}

async function openPdfLibrary(name, bytes, pages, signal, onStatus) {
  const identity=await identityForPdfBytes(bytes);
  const part=pdfLayoutPart(identity?.layout,pages);
  if(!part?.library)throw Error('Voor deze pagina’s is geen bibliotheektranscriptie beschikbaar. Kies Noten herkennen.');
  onStatus?.('Opent de bibliotheektranscriptie…');
  const sourceSha256=await fileHash(bytes);
  const reviewed=await reviewedPaganiniScore(name,identity.sha,pages)??verifiedPdfTranscription({},identity.sha,pages);
  aborted(signal);
  if(!reviewed.recognition)throw Error('De bibliotheektranscriptie voor deze pagina’s is onvolledig. Kies Noten herkennen.');
  const origin={filename:name,format:'PDF',sourceSha256};
  const recognition={...reviewed.recognition,engine:'bibliotheektranscriptie',method:'library',pages,sourcePages:pages,sourceSha256,
    ...(sourceSha256!==identity.sha&&!reviewed.recognition.referenceSourceSha256?{referenceSourceSha256:identity.sha}:{})};
  const score=checkScore({...reviewed,origin,recognition});
  sourceDocuments.set(score,{name,bytes:bytes.slice()});
  return score;
}

async function importScan(name, ext, bytes, { recognize, pages, signal, onStatus, pdfMode }) {
  const pageSelection=recognitionPages(pages);
  if(ext==='pdf'&&pdfMode==='library')return openPdfLibrary(name,bytes,pageSelection,signal,onStatus);
  if (typeof recognize !== 'function') throw new Error('Voor deze PDF of afbeelding is lokale notenherkenning nodig.');
  onStatus?.('Herkent de noten lokaal…');
  const output=await recognize({ name, bytes, pages:pageSelection });
  aborted(signal);
  if(!output||output.canceled)return null;
  const sourceSha256=await fileHash(bytes),more=output.additionalScores??[];
  if(!Array.isArray(more)||more.length>=MAX_PDF_PAGES)throw Error('De herkenner leverde een ongeldig aantal scoreonderdelen.');
  const document=ext==='pdf'?{name,bytes:bytes.slice()}:null;
  if(!more.length){
    const score=await parseRecognizedScan(output,{name,ext,pageSelection,sourceSha256,signal,multiple:false});
    aborted(signal);
    if(document)sourceDocuments.set(score,document);
    return score;
  }
  const scores=[],issues=[];
  for(const [index,result] of [output,...more].entries()){
    try {
      const score=await parseRecognizedScan(result,{name,ext,pageSelection,sourceSha256,signal,multiple:true});
      if(!editedParts(score).length)throw Error('Dit onderdeel bevat geen speelbare noten.');
      if(document)sourceDocuments.set(score,document);
      scores.push({score,number:index+1});
    }catch(error){
      aborted(signal);
      issues.push(`Deel ${index+1}: ${error.message}`);
    }
  }
  aborted(signal);
  if(!scores.length)throw Error(issues[0]??'Er kon geen bewerkbaar herkenningsdeel worden geopend.');
  const first=scores[0].score;
  recognizedScoreChoices.set(first,{scores,issues});
  return first;
}

export async function importMusic(file, options = {}) {
  const {signal,onStatus}=options;
  const name=clean(file?.name,400),ext=extension(name);
  const isAudio=isAudioSource(name);
  if(isAudio&&typeof options.transcribeAudio!=='function')throw new Error('Audiotranscriptie is beschikbaar in de desktopversie van Guitarist Companion.');
  if(ext==='aiff'||ext==='aif')throw new Error('Zet deze AIFF-opname om naar WAV om de noten te herkennen.');
  const bytes=await inputBytes(file,signal);
  onStatus?.(`Leest ${name}…`);
  if(isAudio)return importAudio(name,bytes,options);
  if(scanExtensions.has(ext))return importScan(name,ext,bytes,options);
  let score;
  if (isLegacyGp(bytes) || /^gp(?:[3-8]|x)?$/.test(ext)) score = await parseGuitarPro(bytes, { name });
  else if (decode.decode(bytes.subarray(0, 4)) === 'MThd' || ext === 'mid' || ext === 'midi') score = await parseMidi(bytes, { name });
  else if (['mxl', 'xml', 'musicxml'].includes(ext)) score = await readMusicXml(bytes, name);
  else if (ext === 'tab' || ext === 'txt' && decode.decode(bytes.subarray(0, 80_000)).split(/\r?\n/).some(line => stringRow.test(line))) score = parseAsciiTab(decode.decode(bytes), { name });
  else if (['txt', 'cho', 'chopro', 'chordpro'].includes(ext)) score = parseChordText(decode.decode(bytes), { name });
  else throw new Error('Kies MusicXML, MXL, MIDI, Guitar Pro, ChordPro, teksttab, PDF of een partituurscan.');
  aborted(signal);
  return score;
}

const archive = 'https://archive.org';
const pneumaPdf = 'https://ae.vicfirth.com/wp-content/uploads/Danny_Carey-Pneuma_LTM_Music.pdf';
const pneumaExcerpt = 'Drums · fragment 5:40–7:40';
const itemId = /^[A-Za-z0-9][\w.-]{0,100}$/;
const editions = new WeakMap();
const partChoices = new WeakMap();
const previewDocuments=new Map();
let previewBytes=0;
const asStrings = value => (Array.isArray(value) ? value : [value]).filter(item => typeof item === 'string').map(item => clean(item)).filter(Boolean);
const normalize = value => asciiPitchText(clean(value)).normalize('NFKD').toLowerCase().replace(/(\p{Script=Latin})\p{M}+/gu, '$1').normalize('NFC').replace(/[^\p{L}\p{M}\p{N}#]+/gu, ' ').trim();
function catalogTitleIdentity(title, requested) {
  const exact = normalize(title) === requested;
  if (exact) return { exact, matches: true };
  const main = clean(title).split(/\s+[-–—]\s+|[:/|]\s+/u, 1)[0]
    .replace(/(?:\s+(?:\([^()]+\)|\[[^\[\]]+\]))+\s*$/u, '');
  return { exact, matches: normalize(main) === requested };
}

function composerNames(value) {
  const exact = normalize(value);
  const name = /^([^,]+),\s+([^,]+)$/.exec(clean(value));
  return name ? [exact, normalize(`${name[2]} ${name[1]}`)] : [exact];
}
const unspecifiedNames = new Set(['', 'anonymous', 'anoniem', 'unknown', 'onbekend', 'various artists']);
const requestFields = ['title', 'artist', 'composer', 'terms'];
const editedParts = score => score.parts.filter(part => part.composed===true||part.notes.length > 0 || part.chords.some(chord => !/^N\.?C\.?$/i.test(chord.symbol)));

export function musicParts(score) {
  return editedParts(score).map(({ id, name, instrument }) => ({ id, name, instrument }));
}

async function webRequest(url, { type, signal }) {
  const combined = AbortSignal.any([AbortSignal.timeout(14_000), ...(signal ? [signal] : [])]);
  const response = await fetch(url, { signal: combined });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  if (Number(response.headers.get('content-length')) > MAX_BYTES || !response.body) throw new Error('De catalogus gaf geen leesbare inhoud van maximaal 20 MB.');
  const chunks = [], reader = response.body.getReader();
  let count = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      count += value.byteLength;
      if (count > MAX_BYTES) { await reader.cancel(); throw new Error('Het openbare bestand is groter dan 20 MB.'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(count);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return type === 'json' ? JSON.parse(decode.decode(bytes)) : bytes;
}

async function callRequest(url, type, options) {
  aborted(options.signal);
  const value = await (options.request || webRequest)(url, { type, signal: options.signal });
  aborted(options.signal);
  if (type === 'json') return value?.data ?? value;
  const raw = value?.bytes ?? value;
  const bytes = raw instanceof Uint8Array ? raw : raw instanceof ArrayBuffer ? new Uint8Array(raw) : null;
  if (!bytes?.length || bytes.byteLength > MAX_BYTES) throw new Error('De catalogus leverde geen leesbaar muziekbestand van maximaal 20 MB.');
  return bytes;
}

function sourceFields(metadata, query) {
  const title = asStrings(metadata.title)[0] || '';
  const { exact: alreadyExact, matches: namedTitleMatches } = catalogTitleIdentity(title, normalize(query.title));
  const authors = asStrings(metadata.creator), performers = [...asStrings(metadata.artist), ...asStrings(metadata.performer)];
  const artistOnlyQuery=!query.artist&&!query.composer&&!query.terms;
  const artistQueryMatch=artistOnlyQuery&&[...authors,...performers].some(name=>normalize(name)===normalize(query.title));
  const artistOnlyMatch=!namedTitleMatches&&artistQueryMatch;
  const titleMatches=namedTitleMatches||artistQueryMatch;
  const composers = [...asStrings(metadata.composer), ...(asStrings(metadata.collection).includes('imslp') ? authors : [])];
  const versions = [...asStrings(metadata.version), ...asStrings(metadata.edition), ...asStrings(metadata.recording)];
  const executionId = [...asStrings(metadata['musicbrainz-recording-id']), ...asStrings(metadata['external-identifier']).map(value => value.replace(/^urn:mb_recording_id:/i, ''))].find(value => /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value));
  const compare = ([requested, supplied, kind]) => {
    const keys = kind === 'composer' ? composerNames : value => [normalize(value)];
    const names = supplied.flatMap(keys).filter(name => !unspecifiedNames.has(name));
    const wanted = normalize(requested);
    const isVersion = kind === 'version';
    if (keys(requested).some(name => names.includes(name)) || isVersion && names.some(name => ` ${name} `.includes(` ${wanted} `))) return 'same';
    if (isVersion && names.some(name => ` ${wanted} `.includes(` ${name} `))) return 'unknown';
    return names.length ? 'distinct' : 'unknown';
  };
  const states = [[query.artist, performers, 'artist'], [query.composer, composers, 'composer'], [query.terms, versions, 'version']].filter(([requested]) => requested).map(compare);
  return {
    title, artist: performers.join(' · ') || authors.join(' · '), composer: composers.join(' · '), version: versions.join(' · '), executionId,
    titleMatches, match:artistOnlyMatch?'candidate':states.includes('distinct') ? 'different' : alreadyExact && !states.includes('unknown') ? 'exact' : 'candidate',
    ...(artistOnlyMatch?{matchReason:'artist-query'}:{}),
  };
}

function onlineFiles(listing, id) {
  return listing.flatMap(file => {
    const name = typeof file?.name === 'string' ? file.name : '';
    if (!name || name.length > 400 || file.private === true || file.private === 'true' || name.split('/').some(segment => !segment || segment === '.' || segment === '..') || /[\\:\x00-\x1f]/.test(name)) return [];
    const basename = name.split('/').at(-1);
    if (/^__ia_thumb\.[a-z0-9]+$/i.test(basename) || /(?:_djvu\.(?:txt|xml)|\.json_meta\.txt)$/i.test(basename)) return [];
    const ext = extension(name);
    if (!scanExtensions.has(ext) && !structuredExtensions.has(ext)) return [];
    if (ext === 'txt' && file.source !== 'original') return [];
    if (ext === 'xml' && /(?:_meta|_files|_reviews|_scandata|_abbyy)\.xml$/i.test(name)) return [];
    if (scanExtensions.has(ext) && ext !== 'pdf' && file.source !== 'original') return [];
    if (Number(file.size || 0) > MAX_BYTES) return [];
    return [{ name, url: `${archive}/download/${id}/${name.split('/').map(encodeURIComponent).join('/')}`, size: Number(file.size || 0), scan: scanExtensions.has(ext) }];
  });
}

async function editionMetadata(id, options) {
  const result = await callRequest(`${archive}/metadata/${id}`, 'json', options);
  if (!Array.isArray(result?.files) || !result.metadata || typeof result.metadata !== 'object') throw new Error('De catalogus gaf geen geldige bestandslijst.');
  return { metadata: result.metadata, files: onlineFiles(result.files, id) };
}

function publicEdition(session, edition) {
  const row = Object.freeze({ ...edition, files: Object.freeze(edition.files.map(file => Object.freeze({ ...file }))), requiresConsent: edition.match === 'different' });
  editions.set(row, { session, edition });
  return row;
}

export async function searchMusic(fields, options = {}) {
  const query = Object.freeze(Object.fromEntries(requestFields.map(field => [field, clean(fields?.[field], 160)])));
  const key = normalize(query.title);
  if (!key) throw new Error('Voer eerst de titel in.');
  const session = { scope: crypto.randomUUID(), query, candidates: [], issues: [], request: options.request };
  const pageSize = 12;
  const title = key.replace(/["\\]/g, '');
  const titleQuery=!query.artist&&!query.composer&&!query.terms?`(title:"${title}" OR creator:"${title}" OR artist:"${title}" OR performer:"${title}")`:`title:"${title}"`;
  const requested = `${titleQuery} AND (collection:imslp OR subject:"sheet music" OR subject:tablature OR subject:score OR format:MIDI OR format:MusicXML)`;
  const params = new URLSearchParams({ q: requested, output: 'json', rows: String(pageSize), 'fl[]': 'identifier' });
  options.onStatus?.('Zoekt in de openbare notatiecatalogus…');
  let complete = true;
  const discovered = await callRequest(`${archive}/advancedsearch.php?${params}`, 'json', options).catch(error => {
    aborted(options.signal);
    session.issues.push(`Internet Archive: ${error.message}`);
    complete = false;
    return null;
  });
  const docs = discovered?.response?.docs;
  if (!Array.isArray(docs)) {
    if (complete) session.issues.push('Internet Archive gaf geen geldige zoeklijst.');
    complete = false;
  }
  if (Array.isArray(docs)) {
    const expected = discovered.response.numFound;
    if (!Number.isSafeInteger(expected) || expected < docs.length) {
      complete = false;
      session.issues.push('Internet Archive gaf een tegenstrijdig aantal uitgaven.');
    } else if (docs.length > pageSize || expected > docs.length) {
      complete = false;
      session.issues.push('De catalogus gaf meer uitgaven dan konden worden gecontroleerd.');
    }
    const checkedRows = docs.slice(0, pageSize);
    const ids = [...new Set(checkedRows.map(row => row?.identifier).filter(id => typeof id === 'string' && itemId.test(id)))];
    if (ids.length !== checkedRows.length) { complete = false; session.issues.push('De zoeklijst bevat ongeldige of dubbele catalogusitems.'); }
    for (let index = 0; index < ids.length; index += 3) {
      const batch = await Promise.allSettled(ids.slice(index, index + 3).map(async id => [id, await editionMetadata(id, options)]));
      aborted(options.signal);
      for (const outcome of batch) {
        if (outcome.status === 'rejected') { complete = false; session.issues.push(`Broncontrole: ${outcome.reason?.message || 'niet beschikbaar'}`); continue; }
        const [id, { metadata, files }] = outcome.value;
        const identity = sourceFields(metadata, query);
        if (!identity.titleMatches) continue;
        const { titleMatches: _matchesTitle, ...source } = identity;
        const edition = { id, ...source, provider: 'Internet Archive', url: `${archive}/details/${id}`, files };
        if (!files.length && edition.match === 'exact') edition.match = 'candidate';
        session.candidates.push(edition);
      }
    }
  }
  if (key === 'pneuma' && (!query.artist || normalize(query.artist) === 'tool') && !query.composer &&
      (!query.terms || ['live','live in concert','danny carey','drums','5 40 7 40'].includes(normalize(query.terms)))) {
    session.candidates.push({
      id: 'vic-firth-pneuma-drums', title: 'Pneuma', artist: 'Tool', version: pneumaExcerpt,
      provider: 'Vic Firth', url: pneumaPdf, match: 'candidate',
      files: [{ name: 'Danny_Carey-Pneuma_LTM_Music.pdf', url: pneumaPdf, size: 1594266, scan: true }],
    });
  }
  const checked = session.candidates.some(row => row.match === 'exact');
  const unresolved = session.candidates.some(row => row.match === 'candidate');
  const status = checked ? 'found' : complete && !unresolved ? 'not-found' : 'incomplete';
  session.proof = status === 'not-found' ? Object.freeze({ scope: session.scope, checkedAt: new Date().toISOString() }) : null;
  return {
    query, status, scope: session.scope, issues: session.issues.slice(),
    rows: session.candidates.filter(row => row.match !== 'different').map(row => publicEdition(session, row)),
    alternatives: session.proof ? session.candidates.filter(row => row.match === 'different' && row.files.length).map(row => publicEdition(session, row)) : [],
  };
}

function originFor(session, edition, file) {
  return { provider: edition.provider, url: edition.url, fileUrl: file.url, filename: file.name, title: edition.title,
    artist: edition.artist, composer: edition.composer, version: edition.version, request: session.query, searchScope: session.scope,
    match: edition.match, ...(edition.match === 'different' ? { alternativeProof: session.proof } : {}) };
}

function newChoice(session, edition, file, part, score, accepted = false) {
  const kind = part ? 'part' : 'file';
  const ext = extension(file.name);
  const format = ['xml','musicxml','mxl'].includes(ext) ? 'MusicXML' : ['mid','midi'].includes(ext) ? 'MIDI' : ext.toUpperCase();
  const choice = Object.freeze({
    id: JSON.stringify([edition.id, file.name, part?.id || '']), name: part?.name || file.name,
    instrument: part?.instrument || null, sourceName: [edition.title, edition.artist, edition.version, part && format].filter(Boolean).join(' · '),
    filename: file.name, kind, requiresConsent: edition.match === 'different' && !accepted, needsRecognition: file.scan && !score,
  });
  partChoices.set(choice, { session, edition, file, part, score, accepted });
  return choice;
}

async function fetchNotation(file, options) {
  if (file.size > MAX_BYTES) throw new Error('Het openbare bestand is groter dan 20 MB.');
  const cached=previewDocuments.get(file);
  if(cached){previewDocuments.delete(file);previewDocuments.set(file,cached);return {name:cached.name,bytes:cached.bytes.slice()};}
  return { name: file.name.split('/').at(-1), bytes: await callRequest(file.url, 'bytes', options) };
}

/** Preview uses the same bound source choice and consent as the actual import. */
export async function previewMusicPart(choice,options={}){
  const selected=partChoices.get(choice);
  if(!selected)throw new Error('Kies eerst een partij of muziekbestand.');
  const {session,edition,file}=selected;
  if(edition.match==='different'&&(!session.proof||!selected.accepted&&options.acceptedAlternative!==true))throw new Error('Bevestig eerst dat je deze andere uitgave wilt gebruiken.');
  const services={...options,request:options.request??session.request};
  aborted(options.signal);
  const document=await fetchNotation(file,services);aborted(options.signal);
  if(!previewDocuments.has(file)){
    previewDocuments.set(file,{name:document.name,bytes:document.bytes.slice()});previewBytes+=document.bytes.length;
    while(previewDocuments.size>6||previewBytes>MAX_BYTES*2){const oldest=previewDocuments.keys().next().value;previewBytes-=previewDocuments.get(oldest).bytes.length;previewDocuments.delete(oldest);}
  }
  return {...document,bytes:document.bytes.slice(),scan:file.scan};
}

/** One edition may offer separate scores. A second item joins only via recording ID. */
export async function inspectEdition(row, options = {}) {
  const selected = editions.get(row);
  if (!selected) throw new Error('Kies eerst een uitgave uit de huidige zoekopdracht.');
  const { session, edition } = selected;
  const alternative = edition.match === 'different';
  if (alternative && !session.proof) throw new Error('Controleer eerst de uitvoering in de oorspronkelijke zoekopdracht.');
  const related = alternative ? [edition] : [edition, ...session.candidates.filter(candidate => edition.executionId && candidate !== edition && candidate.executionId === edition.executionId && candidate.match !== 'different')];
  const choices = [], issues = [], byteMatches = new Set();
  const services = { ...options, request: options.request ?? session.request };
  let started = 0;
  for (const source of related) for (const file of source.files) {
    aborted(options.signal);
    if (alternative || file.scan || started >= 6) { choices.push(newChoice(session, source, file)); continue; }
    started++;
    try {
      options.onStatus?.(`Leest partijen uit ${file.name}…`);
      const loaded = await fetchNotation(file, services);
      const digest = await fileHash(loaded.bytes);
      if (byteMatches.has(digest)) continue;
      const score = await importMusic(loaded, services);
      byteMatches.add(digest);
      const parts = editedParts(score);
      if (!parts.length) issues.push(`${file.name}: geen bruikbare noten of akkoorden.`);
      for (const part of parts) choices.push(newChoice(session, source, file, part, score));
    } catch (error) {
      aborted(options.signal);
      issues.push(`${file.name}: ${error.message}`);
      choices.push(newChoice(session, source, file));
    }
  }
  return { choices, issues };
}

export async function resolveMusicPart(choice, options = {}) {
  const selected = partChoices.get(choice);
  if (!selected) throw new Error('Kies eerst een partij of muziekbestand.');
  const { session, edition, file, part } = selected;
  const different = edition.match === 'different';
  if (different && (!session.proof || !selected.accepted && options.acceptedAlternative !== true)) throw new Error('Bevestig eerst dat je deze andere uitgave wilt gebruiken.');
  const services = { ...options, request: options.request ?? session.request };
  aborted(options.signal);
  const score = selected.score ? structuredClone(selected.score) : await importMusic(await fetchNotation(file, services), services);
  aborted(options.signal);
  if (!score) return null;
  const parts = editedParts(score);
  if (!parts.length) throw new Error('Deze uitgave bevat geen partij met bruikbare noten of akkoorden.');
  const origin = { ...score.origin, ...originFor(session, edition, file), ...(different ? { acceptedAlternativeAt: new Date().toISOString() } : {}) };
  score.origin = origin;
  const partId = part?.id ?? (parts.length === 1 ? parts[0].id : null);
  if (partId && !parts.some(candidate => candidate.id === partId)) throw new Error('De gekozen partij ontbreekt in deze uitgave.');
  return { score, partId, origin, ...(partId ? {} : { choices: parts.map(part => newChoice(session, edition, file, part, score, different)) }) };
}
