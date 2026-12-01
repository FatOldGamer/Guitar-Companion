import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import { mergeRecognizedLeadSheet } from '../src/recognized-lead-sheet.mjs';
import { importMusic } from '../src/sources.mjs';
const actualBass=()=>JSON.parse(readFileSync(new URL('./fixtures/baby-brown-ctrb-recognized.json',import.meta.url),'utf8'));

function fixture() {
  const count = 10;
  const measures = Array.from({ length:count }, (_, index) => ({ start:index * 4, length:4, numerator:4, denominator:4, label:String(index),
    ...(index === 5 ? { key:'F' } : {}), ...(index === 1 ? { repeatStart:true } : {}), ...(index === 7 ? { repeatEnd:2 } : {}) }));
  const createPart = (id, name, indices) => ({ id, name, key:'Ab', clef:'G', instrument:'other', program:53,
    notes:indices.flatMap(index => [{ beat:index * 4, duration:1.5, midi:56 + index, staff:1, voice:'1' },
      { beat:index * 4 + 1.5, duration:2.5, midi:58 + index, staff:1, voice:'2', ...(index === 2 ? { tieStart:true } : {}) }]),
    chords:indices.map(index => ({ beat:index * 4, symbol:index < 5 ? 'Ab7' : 'F7' })),
  });
  const parts = [createPart('P1', 'B)', [6,7]), createPart('P2', 'A)', [2,3]), createPart('P3', 'Intro', [0,1,4,5,8,9])];
  parts[0].graceNotes = [{ beat:24, midi:64, type:'16th', staff:1 }];
  return { title:'Section fragments', key:'Ab', tempo:84, tempoMap:[{ beat:0,bpm:84 },{ beat:20,bpm:102 }], measures, parts,
    origin:{ filename:'local-proof.pdf', format:'PDF' }, recognition:{ reviewRequired:true, partial:true }, warnings:['Controleer de maatduur.'] };
}

test('merges exclusive scan sections in score order, preserving all events, tempo, repeats and modulation', () => {
  const score = fixture(), before = structuredClone(score);
  const combined = mergeRecognizedLeadSheet(score);
  assert.notEqual(combined, score);
  assert.deepEqual(score, before);
  assert.equal(combined.parts.length, 1);
  assert.equal(combined.key, 'Ab');
  assert.equal(combined.measures[5].key, 'F');
  assert.equal(combined.measures, score.measures);
  assert.equal(combined.tempoMap, score.tempoMap);
  const [part] = combined.parts;
  for (const field of ['notes', 'chords', 'graceNotes']) {
    const originals = score.parts.flatMap(part => part[field] || []).sort((a, b) => a.beat - b.beat);
    assert.deepEqual(part[field].map(({ recognizedPartId, ...row }) => row), originals);
  }
  assert.deepEqual(combined.recognition.leadSheetMerge.runs.map(({ partId, firstLabel, lastLabel }) => [partId,firstLabel,lastLabel]), [
    ['P3','0','1'],['P2','2','3'],['P3','4','5'],['P1','6','7'],['P3','8','9'],
  ]);
  assert.ok(combined.recognition.partial);
  assert.equal(mergeRecognizedLeadSheet(combined), combined);
});

test('the actual single-staff F-clef PDF fragments become one part without correcting or dropping any OMR event',()=>{
  const source=actualBass(),before=structuredClone(source),merged=mergeRecognizedLeadSheet(source);
  assert.notEqual(merged,source);assert.deepEqual(source,before);assert.equal(merged.parts.length,1);assert.equal(merged.parts[0].clef,'F');assert.equal(merged.parts[0].clefLine,4);assert.equal(merged.parts[0].program,53);
  assert.equal(merged.parts[0].notes.length,362);assert.equal(merged.parts[0].chords.length,27);assert.equal(merged.measures.length,87,'This recovery preserves the uncertain recognized grid; it does not invent the expected 81 source measures.');assert.equal(merged.measures,source.measures);assert.equal(merged.recognition.reviewRequired,true);assert.equal(merged.recognition.partial,true);
  for(const field of['notes','chords','graceNotes']){const original=source.parts.flatMap(part=>part[field]??[]).sort((a,b)=>a.beat-b.beat),actual=(merged.parts[0][field]??[]).map(({recognizedPartId,...row})=>row);assert.deepEqual(actual,original,'All original '+field+' survive with their pitches, timing, voices and notation.');}
  assert.deepEqual(merged.recognition.leadSheetMerge.fragments.map(row=>row.notes),[15,19,19,16,293]);assert.equal(mergeRecognizedLeadSheet(merged),merged);
});

test('bass recovery never combines mixed clefs, real instruments, percussion or overlapping fragment voices',()=>{
  for(const mutate of[
    score=>{score.parts[0].clef='G';score.parts[0].clefLine=2;},
    score=>{for(const part of score.parts)part.clefLine=3;},
    score=>{score.parts[0].instrument='bass';score.parts[0].program=43;},
    score=>{score.parts[0].percussion=true;},
    score=>{score.parts[0].notes[0].unpitched=true;},
    score=>{score.parts[0].notes[0].staff=2;},
    score=>{score.parts[0].notes.push({beat:0,duration:1,midi:40,staff:1,voice:'2'});},
    score=>{score.parts[0].chords.push({beat:0,symbol:'Ab'});},
  ]){const source=actualBass();mutate(source);assert.equal(mergeRecognizedLeadSheet(source),source);}
});

test('keeps ordinary MusicXML and images apart from recognized PDF repair', () => {
  const score = fixture();
  for (const item of [{ ...score, recognition:null }, { ...score, recognition:{ reviewRequired:false } }, { ...score, origin:{ format:'PNG' } }]) {
    assert.equal(mergeRecognizedLeadSheet(item), item);
  }
});

test('keeps named performers, instrumental parts and non-returning sections separate', () => {
  const named = fixture();
  named.parts[0].name = 'Guitar 2';
  assert.equal(mergeRecognizedLeadSheet(named), named);
  const piano = fixture();
  piano.parts[0].program = 0;
  assert.equal(mergeRecognizedLeadSheet(piano), piano);
  const staves = fixture();
  staves.parts[0].notes[0].staff = 2;
  assert.equal(mergeRecognizedLeadSheet(staves), staves);
  const sequential = fixture();
  sequential.parts[0].notes = sequential.parts[0].notes.map(note => ({ ...note, beat:note.beat + 8 }));
  sequential.parts[0].chords = sequential.parts[0].chords.map(chord => ({ ...chord, beat:chord.beat + 8 }));
  sequential.parts[0].graceNotes = [];
  sequential.parts[1].notes = sequential.parts[1].notes.map(note => ({ ...note, beat:note.beat + 16 }));
  sequential.parts[1].chords = sequential.parts[1].chords.map(chord => ({ ...chord, beat:chord.beat + 16 }));
  sequential.parts[2].notes = sequential.parts[2].notes.map((note, i) => ({ ...note, beat:Math.floor(i/2) * 4 + i%2 * 1.5 }));
  sequential.parts[2].chords = sequential.parts[2].chords.map((chord, i) => ({ ...chord, beat:i * 4 }));
  assert.equal(mergeRecognizedLeadSheet(sequential), sequential);
});

test('never merges sources when a second melody, chord or sustained sound enters an occupied bar', () => {
  const melody = fixture();
  melody.parts[0].notes.push({ beat:3.5, duration:.5, midi:60 });
  assert.equal(mergeRecognizedLeadSheet(melody), melody);
  const harmony = fixture();
  harmony.parts[0].chords.push({ beat:0, symbol:'F7' });
  assert.equal(mergeRecognizedLeadSheet(harmony), harmony);
  const crossing = fixture();
  crossing.parts[2].notes.find(note => note.beat === 5.5).duration = 3;
  assert.equal(mergeRecognizedLeadSheet(crossing), crossing);
});

test('only the recognition adapter merges an OCR MusicXML score', async () => {
  const { parts, measures } = fixture();
  const list = parts.map(part => `<score-part id="${part.id}"><part-name>${part.name}</part-name><midi-instrument id="${part.id}-I"><midi-channel>1</midi-channel><midi-program>54</midi-program></midi-instrument></score-part>`).join('');
  const music = parts.map(part => `<part id="${part.id}">${measures.map((bar, index) => {
    const occupied = part.notes.some(note => note.beat === bar.start);
    const pitch = occupied ? '<pitch><step>A</step><alter>-1</alter><octave>4</octave></pitch>' : '<rest measure="yes"/>';
    const attributes = index === 0 ? '<attributes><divisions>1</divisions><key><fifths>-4</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>' : index === 5 ? '<attributes><key><fifths>-1</fifths></key></attributes>' : '';
    return `<measure number="${bar.label}">${attributes}<note>${pitch}<duration>4</duration></note></measure>`;
  }).join('')}</part>`).join('');
  const bytes = new TextEncoder().encode(`<score-partwise version="4.0"><part-list>${list}</part-list>${music}</score-partwise>`);
  const output = { name:'audiveris.musicxml', bytes, recognition:{ partial:true } };
  const standalone = await importMusic(output);
  assert.equal(standalone.parts.length, 3);
  const scan = await importMusic({ name:'fixture.pdf', bytes:new TextEncoder().encode('%PDF-fixture') }, { recognize:async () => output });
  assert.equal(scan.parts.length, 1);
  assert.equal(scan.parts[0].notes.length, 10);
  assert.equal(scan.recognition.partial, true);
  assert.deepEqual(scan.measures, standalone.measures);
  assert.equal(scan.key, 'Ab');
  assert.equal(scan.measures[5].key, 'F');
});
