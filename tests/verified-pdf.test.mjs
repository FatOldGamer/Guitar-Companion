import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync,readFileSync } from 'node:fs';
import { arrangeScore } from '../src/arrangement.mjs';
import { verifiedPdfTranscription } from '../src/verified-pdf.mjs';
import { importMusic } from '../src/sources.mjs';
import {createPartsWorkspace,deriveGuitarWorkspacePart,arrangedWorkspacePart} from '../src/parts-workspace.mjs';

const fingerprint='8c2a527cb51ebc1a031c3bb738beddf71eaeecc496eb02996b10acd7e595472a';
const recognized={ title:'Baby Brown',recognition:{ partial:true,reviewRequired:true } };

test('the exact reviewed PDF produces one complete and fully fingered guitar melody', () => {
  const score=verifiedPdfTranscription(recognized,fingerprint,[]);
  const [part]=score.parts;
  assert.equal(score.measures.length,81);
  assert.equal(part.notes.length,348);
  assert.equal(part.chords.length,110);
  const modulation=score.measures.find(bar=>bar.key==='F');
  assert.equal(modulation.label,'42');
  const bar=score.measures[66];
  assert.deepEqual(part.notes.filter(note=>note.beat>=bar.start&&note.beat<bar.start+bar.length).map(note=>[note.beat-bar.start,note.duration,note.midi]),
    [[0,.5,69],[.5,.5,66],[1.5,.5,69],[3.5,.5,62]]);
  assert.ok(part.notes.some(note=>note.beat===bar.start+.5&&note.spelling.step==='F'&&note.spelling.alter===1));
  const original=arrangeScore(score,part.id);
  assert.equal(original.part.instrument,part.instrument);assert.ok(original.part.notes.every(note=>note.fret===undefined&&note.string===undefined));
  assert.deepEqual(original.part.notes.map(n=>[n.beat,n.duration,n.midi]),part.notes.map(n=>[n.beat,n.duration,n.midi]));
  const workspace=deriveGuitarWorkspacePart(createPartsWorkspace(score),part.id),arranged=arrangedWorkspacePart(workspace);
  assert.equal(workspace.score.parts.length,2);assert.deepEqual(workspace.score.parts[0],part);
  const standard=[64,59,55,50,45,40];
  assert.equal(arranged.part.notes.length,part.notes.length);
  assert.equal(arranged.options.neckPosition,5);
  assert.ok(arranged.part.notes.every(note=>!note.unplayable&&note.fret<=13&&standard[note.string-1]+note.fret===note.midi));
  assert.equal(score.measures.at(-1).finalBarline,true);
  assert.ok(score.measures.every(bar=>!bar.toCoda&&!bar.coda));
});

test('review data never changes a different file and preserves the selected source page', () => {
  assert.equal(verifiedPdfTranscription(recognized,'0'.repeat(64),[]),recognized);
  assert.equal(verifiedPdfTranscription(recognized,fingerprint,[3]),recognized);
  const page=verifiedPdfTranscription(recognized,fingerprint,[2]);
  assert.equal(page.key,'F');
  assert.equal(page.measures[0].label,'42');
  assert.equal(page.measures[0].start,0);
  assert.equal(page.measures.length,40);
  assert.equal(page.parts[0].notes.length,172);
});

const bigButterFingerprint='4660d2d8ef81871edf4e37c25cc84777cac7ad790a3e6433ca6c09e10b41e089';

test('known A4 copies preserve their own imported source and use the fully reviewed page content',()=>{
  const copies=[
    ['3328cdb8d2e6d9dba59ee158d47271e18a56d8902c58d06cc40904cfaa4fda4b',fingerprint,[2]],
    ['61766c909d5e850faa05ce58bb3d715ba1bed9195754eee88349709401292ed2',bigButterFingerprint,[1]],
  ];
  for(const [sourceSha256,reviewedHash,pages] of copies){
    const source={...recognized,origin:{filename:'omgezette bron.pdf',format:'PDF',sourceSha256},recognition:{...recognized.recognition,sourceSha256}};
    const imported=verifiedPdfTranscription(source,sourceSha256,pages);
    const reviewed=verifiedPdfTranscription(recognized,reviewedHash,pages);
    assert.deepEqual(imported.measures,reviewed.measures);
    assert.deepEqual(imported.parts,reviewed.parts);
    assert.equal(imported.origin.sourceSha256,sourceSha256);
    assert.equal(imported.recognition.sourceSha256,sourceSha256);
    assert.equal(imported.recognition.referenceSourceSha256,reviewedHash);
    assert.equal(imported.recognition.sourceVerified,true);
    assert.equal(verifiedPdfTranscription(source,'0'+sourceSha256.slice(1),pages),source);
  }
});

// Read against the original printed melody. A leading/trailing tilde marks an
// incoming/outgoing tie. Durations and implicit rests use quarter-note beats.
const writtenBars = [
  'A4:2 E4:2~',
  '~E4:1 F4:.5 G4:.5~ ~G4:.5 F4:.5 G4:1',
  'A4:2 G4:2~',
  '~G4:2 Db4:1 D4:1',
  'A4:1 A4:1~ ~A4:2',
  'G4:1.5 Eb4:.5 E4:.5 G4:.5 E4:.5 D4:.5~',
  '~D4:4~',
  '~D4:2 C4:.5 D4:.5 E4:.5 G4:.5~',
  '~G4:2 F4:1 E4:1',
  'G4:.5 F4:.5~ ~F4:2 r:.5 D4:.5',
  'F4:1 D4:1 F4:.5 E4:1.5~',
  '~E4:2 r:2',
  'A4:3 G4:.5 Gb4:.5',
  'A4:.5 C5:.5 A4:1 G4:1.5 E4:.5',
  'G4:.5 F4:.5~ ~F4:1 D4:.5 Ab3:.5 A3:.5 C4:.5~',
  '~C4:2 r:1 C5:.5 A4:.5',
  'C5:.5 C5:.5 C5:3~',
  '~C5:1 D5:2~ ~D5:1',
  'C5:.5 Bb4:.5~ ~Bb4:1 A4:1 Bb4:1~',
  '~Bb4:3 Db4:.5 D4:.5',
  'A4:.5 A4:.5~ ~A4:3',
  'D4:.5 F#4:.5 A4:.5 C5:.5 Bb4:1.5 Gb4:.5',
  'A4:1.5 G4:.5 Gb4:.5 G4:.5~ ~G4:1~',
  '~G4:2 C5:2',
  'A4:2 E4:2~',
  '~E4:1 F4:.5 G4:.5~ ~G4:.5 F4:.5 G4:1',
  'A4:.5 A4:.5~ ~A4:.5 G4:.5~ ~G4:2~',
  '~G4:2 G4:1 A4:1',
  'Bb4:.5 Bb4:.5~ ~Bb4:1 Bb4:2/3 A4:2/3 G4:2/3',
  'Bb4:1 C5:1~ ~C5:1 A4:1',
  'F4:4~',
  '~F4:4',
  'Bb4:.5 Bb4:.5 A4:1 Bb4:1.5 B4:.5',
  'C5:.5 C5:.5 B4:1 C5:1.5 Db5:.5',
  'D5:.5 D5:.5 Db5:1 D5:1 E5:1',
  'F5:2 F4:.5 r:.5 r:1',
];

function writtenEvents() {
  return writtenBars.flatMap((bar,measure)=>{
    let offset=0;
    return bar.split(' ').map(token=>{
      const [,incoming,pitch,numerator,denominator,outgoing]=/^(~?)([A-G][b#]?\d|r):([\d.]+)(?:\/(\d+))?(~?)$/.exec(token);
      const duration=Number(numerator)/(Number(denominator)||1);
      const beat=measure*4+offset;
      offset+=duration;
      if(pitch==='r')return {beat,duration,rest:true};
      const [,step,modifier='',octave]=/^([A-G])([b#]?)(\d)$/.exec(pitch);
      const alter=({b:-1,'#':1}[modifier]??0);
      return {beat,duration,midi:Number(octave)*12+{C:0,D:2,E:4,F:5,G:7,A:9,B:11}[step]+alter,
        spelling:{step,alter,octave:Number(octave)-1},
        ...(incoming?{tieEnd:true}:{}),...(outgoing?{tieStart:true}:{}),
        ...(denominator?{tuplet:{actual:3,normal:2}}:{})};
    });
  });
}

const bigButterChords = [
  [1,0,'F'],[3,0,'G7'],[5,0,'C7'],[7,0,'F'],[8,0,'C7'],[9,0,'F'],[10,0,'Abdim'],[11,0,'G7'],[12,0,'C7'],
  [13,0,'G7'],[14,0,'C7'],[15,0,'F'],[15,2,'Abdim'],[16,0,'Gm'],[16,2,'C7'],[17,0,'F7'],[19,0,'Bb'],
  [21,0,'D7'],[23,0,'G7'],[24,0,'C7'],[25,0,'F'],[27,0,'G7'],[29,0,'Gm7'],[30,0,'C7'],
  [33,0,'Bb'],[34,0,'C'],[35,0,'Bb'],[36,0,'F'],
].map(([number,offset,symbol])=>({beat:(number-1)*4+offset,symbol}));

test('Big Butter restores all written pitches, rhythms, rests, ties, tuplets and chord positions from the exact source',()=>{
  const score=verifiedPdfTranscription(recognized,bigButterFingerprint,[]);
  const part=score.parts[0];
  assert.equal(score.measures.length,36);
  assert.deepEqual(score.measures.map(({start,length,numerator,denominator,label})=>({start,length,numerator,denominator,label})),
    Array.from({length:36},(_,index)=>({start:index*4,length:4,numerator:4,denominator:4,label:String(index+1)})));
  assert.deepEqual([score.key,score.artist,score.composer,score.tempo],['F','Louis Armstrong','Percy Venable',90]);
  assert.equal(part.instrument,'guitar');
  const expected=writtenEvents();
  assert.equal(part.notes.length,133);
  assert.deepEqual(part.notes.map(({beat,duration,midi,spelling,tieEnd,tieStart,tuplet})=>({beat,duration,midi,spelling,
    ...(tieEnd?{tieEnd}:{}),...(tieStart?{tieStart}:{}),...(tuplet?{tuplet}:{})})),expected.filter(event=>!event.rest));
  for(const rest of expected.filter(event=>event.rest)) {
    assert.ok(!part.notes.some(note=>note.beat<rest.beat+rest.duration-1e-7&&note.beat+note.duration>rest.beat+1e-7));
  }
  assert.equal(part.notes.filter(note=>note.tieStart).length,26);
  assert.equal(part.notes.filter(note=>note.tieEnd).length,26);
  assert.deepEqual(part.chords,bigButterChords);
  assert.equal(score.measures[27].text,'To Coda');
  assert.equal(score.measures[32].sectionName,'Coda');
  assert.deepEqual(score.measures.filter(bar=>bar.toCoda).map(bar=>bar.label),['28']);
  assert.deepEqual(score.measures.filter(bar=>bar.coda).map(bar=>bar.label),['33']);
  assert.deepEqual(score.measures.filter(bar=>bar.finalBarline).map(bar=>bar.label),['36']);
  assert.deepEqual(score.measures.filter(bar=>bar.repeatStart).map(bar=>bar.label),['1']);
  assert.deepEqual(score.measures.filter(bar=>bar.repeatEnd).map(bar=>[bar.label,bar.repeatEnd]),[['32',2]]);
  assert.ok(score.measures.every(bar=>!bar.volta));
  assert.match(score.warnings.join(' '),/geen tempo/);
  assert.match(score.warnings.join(' '),/gebruiker heeft de eindherhaling bij maat 32 bevestigd/);
  assert.match(score.warnings.join(' '),/herhalingsbegin bij maat 1 aangenomen/);
  const arranged=arrangeScore(score,part.id);
  assert.equal(arranged.score.measures[27].toCoda,true);
  assert.equal(arranged.score.measures[32].coda,true);
  assert.equal(arranged.score.measures[27].text,'To Coda');
  assert.equal(arranged.score.measures[32].sectionName,'Coda');
  assert.equal(arranged.part.notes.length,133);
  const tuning=[64,59,55,50,45,40];
  assert.ok(arranged.part.notes.every(note=>!note.unplayable&&note.fret>=0&&note.fret<=24&&tuning[note.string-1]+note.fret===note.midi));
  assert.deepEqual(arranged.part.notes.map(note=>[note.beat,note.duration,note.midi]),part.notes.map(note=>[note.beat,note.duration,note.midi]));
});

test('Big Butter page selection accepts only the original page and leaves unknown fingerprints unchanged',()=>{
  assert.deepEqual(verifiedPdfTranscription(recognized,bigButterFingerprint,[1]),verifiedPdfTranscription(recognized,bigButterFingerprint,[]));
  assert.equal(verifiedPdfTranscription(recognized,bigButterFingerprint,[2]),recognized);
  assert.equal(verifiedPdfTranscription(recognized,bigButterFingerprint,[1,2]),recognized);
  assert.equal(verifiedPdfTranscription({...recognized,title:'Big butter and egg man'},'0'.repeat(64),[]).title,'Big butter and egg man');
});

const sourcePdf='C:/Users/willi/Music/Gumbo Jazzband/A4/Big butter and egg man C.pdf';
test('the normal PDF-import entry point corrects the exact file regardless of filename and preserves recognition fallback',{
  skip:!existsSync(sourcePdf),
},async()=>{
  const bytes=new Uint8Array(readFileSync(sourcePdf));
  const xml=new TextEncoder().encode('<score-partwise version="4.0"><work><work-title>Onjuist concept</work-title></work><part-list><score-part id="P1"><part-name>Stem</part-name></score-part></part-list><part id="P1"><measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration></note></measure></part></score-partwise>');
  const calls=[];
  const recognize=async input=>{
    calls.push(input.pages);
    return {name:'concept.musicxml',bytes:xml,recognition:{partial:true}};
  };
  for(const [name,pages,wanted] of [['Big butter and egg man C.pdf',undefined,[]],['Andere naam.pdf','1',[1]]]){
    const score=await importMusic({name,bytes},{pages,recognize});
    assert.equal(score.measures.length,36);
    assert.equal(score.parts[0].notes.length,133);
    assert.equal(score.parts[0].chords.length,28);
    assert.equal(score.measures[27].toCoda,true);
    assert.equal(score.measures[32].coda,true);
    assert.equal(score.measures[0].repeatStart,true);
    assert.equal(score.measures[31].repeatEnd,2);
    assert.equal(score.measures[31].finalBarline,undefined);
    assert.equal(score.measures[35].finalBarline,true);
    assert.deepEqual(score.parts[0].notes.slice(0,3).map(note=>[note.beat,note.duration,note.midi]),[[0,2,57],[2,2,52],[4,1,52]]);
    assert.deepEqual(score.recognition.pages,wanted);
    assert.equal(score.recognition.sourceSha256,bigButterFingerprint);
    assert.equal(score.recognition.partial,false);
    assert.equal(score.recognition.reviewRequired,false);
    assert.equal(score.recognition.sourceVerified,true);
  }
  const invalidPage=await importMusic({name:'Big butter and egg man C.pdf',bytes},{pages:'2',recognize});
  assert.equal(invalidPage.title,'Onjuist concept');
  assert.equal(invalidPage.recognition.sourceVerified,undefined);
  const changedBytes=new Uint8Array([...bytes,10,37,32,99,104,97,110,103,101,100]);
  const differentFile=await importMusic({name:'Big butter and egg man C.pdf',bytes:changedBytes},{recognize});
  assert.equal(differentFile.title,'Onjuist concept');
  assert.equal(differentFile.measures.length,1);
  assert.equal(differentFile.recognition.reviewRequired,true);
  assert.deepEqual(calls,[[],[1],[2],[]]);
});
