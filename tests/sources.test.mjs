import test from 'node:test';
import assert from 'node:assert/strict';
import { importer, exporter } from '@coderline/alphatab';
import * as tone from '@tonejs/midi';
import { zipSync } from 'fflate';
import { arrangeScore } from '../src/arrangement.mjs';
import { importMusic, inspectEdition, musicParts, parseAsciiTab, parseChordText, parseMusicXml, resolveMusicPart, searchMusic } from '../src/sources.mjs';

const bytes = text => new TextEncoder().encode(text);
const Midi = tone.Midi ?? tone.default.Midi;
const scoreXml = (title, names = ['Gitaar 1', 'Gitaar 2']) => `<score-partwise version="4.0"><work><work-title>${title}</work-title></work>
<part-list>${names.map((name, index) => `<score-part id="X${index}"><part-name>${name}</part-name></score-part>`).join('')}</part-list>
${names.map((_, index) => `<part id="X${index}"><measure number="1"><attributes><divisions>2</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
<note><pitch><step>${index % 2 ? 'G' : 'C'}</step><octave>4</octave></pitch><duration>8</duration></note></measure></part>`).join('')}</score-partwise>`;

test('ChordPro encodes meter, concert chord symbols and repeat markers', () => {
  const score = parseChordText('{t: Mijn oefening}\n{tempo: 84}\n{key: Am}\n{time: 3/4}\n|: Am | Dm G7/B :|\n[Am]Zing een [E7]regel');
  assert.equal(score.title, 'Mijn oefening');
  assert.equal(score.key, 'A');
  assert.equal(score.mode, 'minor');
  assert.equal(score.tempo, 84);
  assert.deepEqual(score.measures.map(row => [row.start, row.length, row.repeatStart, row.repeatEnd]), [[0, 3, true, undefined], [3, 3, undefined, 2], [6, 3, undefined, undefined]]);
  assert.deepEqual(score.parts[0].chords, [{ beat: 0, symbol: 'Am' }, { beat: 3, symbol: 'Dm' }, { beat: 4.5, symbol: 'G7/B' }, { beat: 6, symbol: 'Am' }, { beat: 7.5, symbol: 'E7' }]);
});

test('ChordPro and MusicXML distinguish a 6/9 quality from a slash bass', async () => {
  const symbols = ['C6/9', 'C6/9/G', 'C/E'];
  const chordSheet = await importMusic({ name: 'oefening.cho', bytes: bytes('| C6/9 C6/9/G C/E |') });
  assert.deepEqual(chordSheet.parts[0].chords.map(row => row.symbol), symbols);
  const bass = step => `<bass><bass-step>${step}</bass-step></bass>`;
  const harmony = (kind, bassTag = '') => `<harmony><root><root-step>C</root-step></root>${kind}${bassTag}</harmony>`;
  const sixNine = '<kind text="6/9">other</kind>';
  const xml = scoreXml('Oefening', ['Akkoorden']).replace('<note>', `${harmony(sixNine)}${harmony(sixNine, bass('G'))}${harmony('<kind>major</kind>', bass('E'))}<note>`);
  const score = await importMusic({ name: 'oefening.musicxml', bytes: bytes(xml) });
  assert.deepEqual(score.parts[0].chords.map(row => row.symbol), symbols);
});

test('ASCII tab retains string positions and coincident notes with explicit unknown rhythm', async () => {
  const tab = `e|0-2h3-|---12-|
B|1-----|---10-|
G|2-----|------|
D|------|------|
A|------|------|
D|0-----|------|`;
  const score = await importMusic({ name: 'eigen-drop-d.txt', bytes: bytes(tab) });
  assert.deepEqual(score.parts[0].tuning, [38, 45, 50, 55, 59, 64]);
  assert.equal(score.rhythmUnknown, true);
  assert.deepEqual(score.measures.map(row => row.start), [0, 4]);
  assert.deepEqual(score.parts[0].notes.filter(row => row.beat === 0).map(row => [row.string, row.fret, row.midi]), [[1, 0, 64], [2, 1, 60], [3, 2, 57], [6, 0, 38]]);
  assert.equal(score.parts[0].notes.find(row => row.fret === 3).technique, 'hammer-on');
  assert.equal(score.parts[0].notes.find(row => row.fret === 10).beat, 4);
  assert.throws(() => parseAsciiTab('e|--0--|'), /zes opeenvolgende/);
});

test('ASCII tab records a bend target and release without extra attacks', async () => {
  const tab = [
    'e|--5b7r5---8--|',
    ...['B', 'G', 'D', 'A', 'E'].map(string => `${string}|-------------|`),
  ].join('\n');
  const score = await importMusic({ name: 'buiging.tab', bytes: bytes(tab) });
  const [part] = score.parts;
  assert.equal(score.rhythmUnknown, true);
  assert.deepEqual(part.notes.map(note => [note.beat, note.string, note.fret, note.midi, note.technique]), [
    [0, 1, 5, 69, { kind: 'bend', targetMidi: 71, releaseSemitones: 0 }],
    [1, 1, 8, 72, undefined],
  ]);
  assert.ok(score.warnings.some(warning => warning.includes('zonder toonbuiging')));
});

test('MusicXML reads concert-pitch offsets, independent voices, tempo, tab and pickup', async () => {
  const xml = `<?xml version="1.0"?><!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
  <score-partwise><work><work-title>Stemmen &amp; tijden</work-title></work><part-list><score-part id="P"><part-name>Gitaar</part-name></score-part></part-list><part id="P">
  <measure number="0" implicit="yes"><attributes><divisions>4</divisions><key><fifths>-2</fifths></key><time><beats>3</beats><beat-type>4</beat-type></time><transpose><chromatic>-2</chromatic></transpose></attributes>
  <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><tie type="start"/><voice>1</voice><notations><technical><string>3</string><fret>3</fret></technical></notations></note>
  <backup><duration>4</duration></backup><note><pitch><step>G</step><octave>3</octave></pitch><duration>4</duration><voice>2</voice></note></measure>
  <measure number="1"><direction><offset>4</offset><sound tempo="108"/></direction><harmony><root><root-step>G</root-step></root><kind>dominant</kind><degree><degree-value>5</degree-value><degree-alter>1</degree-alter><degree-type>alter</degree-type></degree></harmony>
  <note><pitch><step>C</step><octave>4</octave></pitch><duration>12</duration><tie type="stop"/></note><barline location="right"><repeat direction="backward" times="3"/></barline></measure></part></score-partwise>`;
  const score = await parseMusicXml(xml);
  assert.equal(score.title, 'Stemmen & tijden');
  assert.equal(score.key, 'Ab');
  assert.deepEqual(score.measures.map(row => [row.start, row.length, row.repeatEnd]), [[0, 1, undefined], [1, 3, 3]]);
  assert.deepEqual(score.tempoMap, [{ beat: 0, bpm: 90 }, { beat: 2, bpm: 108 }]);
  const [part] = score.parts;
  assert.equal(part.writtenKey, 'Bb');
  assert.deepEqual(part.chords, [{ beat: 1, symbol: 'F7#5', writtenSymbol: 'G7#5' }]);
  assert.deepEqual(part.notes.map(note => [note.beat, note.duration, note.midi, note.voice]), [[0, 1, 53, '2'], [0, 1, 58, '1'], [1, 3, 58, '1']]);
  assert.deepEqual([part.notes[1].string, part.notes[1].fret, part.notes[1].tieStart, part.notes[2].tieEnd], [3, 3, true, true]);
});

test('MusicXML keeps pitched guitar and unpitched drum parts selectable', async () => {
  const pitched = '<note><pitch><step>C</step><octave>4</octave></pitch><duration>2</duration></note>';
  const unpitched = '<note><unpitched><display-step>E</display-step><display-octave>4</display-octave></unpitched><duration>2</duration></note>';
  const xml = `<score-partwise><part-list><score-part id="G"><part-name>Gitaar</part-name></score-part>
    <score-part id="D"><part-name>Drums</part-name></score-part></part-list>
    <part id="G"><measure number="1"><attributes><divisions>2</divisions></attributes>${pitched}${unpitched}</measure></part>
    <part id="D"><measure number="1"><attributes><divisions>2</divisions></attributes>${unpitched}</measure></part></score-partwise>`;
  const score = await importMusic({ name: 'gemengd.musicxml', bytes: bytes(xml) });
  const [guitar, drums] = score.parts;
  assert.equal(guitar.instrument, 'guitar');
  assert.deepEqual(guitar.notes.map(note => [note.beat, note.duration, note.midi]), [[0, 1, 60]]);
  assert.deepEqual(guitar.unpitchedNotes.map(note => [note.beat, note.duration, note.midi]), [[1, 1, 64]]);
  assert.equal(drums.instrument, 'drums');
  assert.equal(drums.notes[0].unpitched, true);
  assert.deepEqual(musicParts(score).map(part => part.id), ['G','D']);
  const catalog = archive({mixed:{metadata:{title:'Gitaar en drums'},files:[{name:'mixed.musicxml',source:'original',size:1000}]}},
    {download:()=>bytes(xml)});
  const search = await searchMusic({title:'Gitaar en drums'},catalog);
  const { choices } = await inspectEdition(search.rows[0],catalog);
  const percussion = choices.find(choice=>choice.instrument==='drums');
  assert.ok(percussion,'Ook de webcatalogus toont ongestemde percussie bij de partijkeuze.');
  assert.match(percussion.sourceName,/MusicXML$/);
  assert.equal((await resolveMusicPart(percussion)).partId,'D');
});

test('MusicXML rejects a note too short for the supported timeline before returning a score', async () => {
  const malformed = scoreXml('Onleesbare duur', ['Gitaar'])
    .replace('<divisions>2</divisions>', '<divisions>200000</divisions>')
    .replace('<duration>8</duration>', '<duration>1</duration>');
  await assert.rejects(importMusic({name: 'duur.musicxml', bytes: bytes(malformed)}), /ongeldige noten of akkoorden/);
});

test('MusicXML uses known instrument names only when the source omits a GM program', async () => {
  const score = await parseMusicXml(scoreXml('Orkestproef', ['B. Tbn.', 'Viola', '1st Violin', 'Double Bass', 'New Viola Study'])
    .replace('New Viola Study</part-name>','New Viola Study</part-name><score-instrument id="S5"><instrument-name>Oboe</instrument-name></score-instrument>')
    .replace('1st Violin</part-name>','1st Violin</part-name><midi-instrument id="S3"><midi-program>2</midi-program></midi-instrument>'));
  assert.deepEqual(score.parts.map(part => [part.program, part.instrument]), [[57,'other'],[41,'other'],[1,'other'],[43,'other'],[68,'other']]);
  const {part}=arrangeScore({...score,parts:[{...score.parts[1],program:undefined}]},'X1');
  assert.equal(part.program,41,'Eerder ingelezen partijen met een exacte instrumentnaam houden dezelfde afspeelklank.');
});

test('MXL follows declared root and requires a valid container', async () => {
  const container = bytes(`<container><rootfiles><rootfile full-path="scores/A&amp;B.xml" media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>`);
  const data = zipSync({ 'META-INF/container.xml': container, 'scores/A&B.xml': bytes(scoreXml('Werkelijke hoofdpartituur')), 'aux.xml': bytes(scoreXml('Hulpbestand')) });
  const score = await importMusic({ name: 'eigen.mxl', bytes: data });
  assert.equal(score.title, 'Werkelijke hoofdpartituur');
  assert.equal(score.parts.length, 2);
  const bad = zipSync({ 'META-INF/container.xml': container, 'aux.xml': bytes(scoreXml('Hulpbestand')) });
  await assert.rejects(importMusic({ name: 'ongeldig.mxl', bytes: bad }), /hoofdpartituur ontbreekt/);
});

test('MusicXML shares measure boundaries when a recognized part slightly overruns another', async () => {
  const firstBar = (step, duration) => `<measure number="1"><attributes><divisions>8</divisions><time><beats>2</beats><beat-type>4</beat-type></time></attributes><note><pitch><step>${step}</step><octave>4</octave></pitch><duration>${duration}</duration></note></measure>`;
  const nextBar = `<measure number="2"><direction><offset>4</offset><sound tempo="80"/></direction><harmony><root><root-step>C</root-step></root><kind>major</kind></harmony><note><pitch><step>G</step><octave>4</octave></pitch><duration>16</duration></note></measure>`;
  const text = `<score-partwise><part-list><score-part id="V"><part-name>Stem</part-name></score-part><score-part id="P"><part-name>Piano</part-name></score-part></part-list>
  <part id="V">${firstBar('C', 16)}${nextBar}</part><part id="P">${firstBar('D', 17)}${nextBar}</part></score-partwise>`;
  const score = await parseMusicXml(text);
  assert.deepEqual(score.measures.map(({ start, length }) => [start, length]), [[0, 2.125], [2.125, 2]]);
  assert.deepEqual(score.parts.map(part => part.notes.map(({ beat, duration }) => [beat, duration])), [[[0, 2], [2.125, 2]], [[0, 2.125], [2.125, 2]]]);
  assert.deepEqual(score.parts.map(part => part.chords[0].beat), [2.125, 2.125]);
  assert.deepEqual(score.tempoMap, [{ beat: 0, bpm: 90 }, { beat: 2.625, bpm: 80 }]);
  assert.ok(score.warnings.some(warning => warning.includes('langste stem')));
});

test('selecting separate MusicXML parts retains their individual key changes', async () => {
  const bar = (index, fifths) => `<measure number="${index}"><attributes><divisions>1</divisions>
    ${fifths === undefined ? '' : `<key><fifths>${fifths}</fifths><mode>major</mode></key>`}</attributes>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration></note></measure>`;
  const signatures = [[0, -1], [0, 1], [0, undefined], [undefined, undefined]];
  const xml = `<score-partwise>
    <part-list>${signatures.map((_, index) => `<score-part id="P${index}"><part-name>Gitaar ${index + 1}</part-name></score-part>`).join('')}</part-list>
    ${signatures.map((keys, index) => `<part id="P${index}">${keys.map((key, barIndex) => bar(barIndex + 1, key)).join('')}</part>`).join('')}
    </score-partwise>`;
  const source = await importMusic({ name: 'partijwissels.musicxml', bytes: bytes(xml) });
  assert.deepEqual(source.measures.map(row => row.key), [undefined, 'F']);
  const expected = ['F', 'G', undefined, 'F'];
  for (const [index, key] of expected.entries()) {
    const { score, part } = arrangeScore(source, `P${index}`);
    assert.deepEqual(score.measures.map(row => [row.start, row.length, row.key]), [[0, 4, undefined], [4, 4, key]]);
    assert.deepEqual(part.notes.map(row => [row.beat, row.duration, row.midi]), [[0, 4, 60], [4, 4, 60]]);
  }
});

test('MIDI preserves exact note positions, program names, meter and late tempos', async () => {
  const midi = new Midi();
  midi.header.tempos = [{ ticks: 480, bpm: 91 }];
  midi.header.timeSignatures = [{ ticks: 0, timeSignature: [3, 4] }];
  const electric = midi.addTrack();
  electric.name = 'Guitar 2'; electric.instrument.number = 27;
  electric.addNote({ ticks: 240, durationTicks: 240, midi: 64 });
  electric.addNote({ ticks: 1440, durationTicks: 480, midi: 66 });
  const score = await importMusic({ name: 'eigen.mid', bytes: midi.toArray() });
  assert.deepEqual(score.tempoMap.map(row => [row.beat, Math.round(row.bpm)]), [[0, 120], [1, 91]]);
  assert.deepEqual(score.measures.map(row => [row.start, row.length]), [[0, 3], [3, 1]]);
  assert.equal(score.parts[0].instrument, 'guitar');
  assert.deepEqual(score.parts[0].notes.map(row => [row.beat, row.duration, row.midi]), [[.5, .5, 64], [3, 1, 66]]);
});

test('MIDI distinguishes the minor and major keys of the same signature', async () => {
  for (const [mode, minor, key] of [['minor', 1, 'D'], ['major', 0, 'F']]) {
    const midi = new Uint8Array([
      0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, 1, 0xe0, // SMF format 0, 480 ticks per quarter
      0x4d, 0x54, 0x72, 0x6b, 0, 0, 0, 19, // One track
      0, 0xff, 0x59, 2, 0xff, minor, // One flat
      0, 0x90, 62, 70, 0x83, 0x60, 0x80, 62, 0, // D4 for one quarter
      0, 0xff, 0x2f, 0,
    ]);
    const score = await importMusic({ name: 'toonsoort.mid', bytes: midi });
    assert.deepEqual([score.key, score.mode], [key, mode]);
    assert.deepEqual(score.parts[0].notes.map(note => [note.beat, note.duration, note.midi]), [[0, 1, 62]]);
  }
});

test('fresh Guitar Pro data retains track, string, fret and quarter-note beat units', async () => {
  const source = importer.ScoreLoader.loadAlphaTex('\\title "Eigen test" \\tempo 96 . :4 0.6 2.6 3.6 0.5 | 2.5.2 r.2');
  const binary = new exporter.Gp7Exporter().export(source);
  const score = await importMusic({ name: 'eigen.gp', bytes: binary });
  assert.equal(score.title, 'Eigen test');
  assert.equal(score.tempo, 96);
  assert.deepEqual(score.measures.map(row => [row.start, row.length]), [[0, 4], [4, 4]]);
  assert.deepEqual(score.parts[0].tuning, [40, 45, 50, 55, 59, 64]);
  assert.deepEqual(score.parts[0].notes.map(row => [row.beat, row.midi, row.string, row.fret]), [[0, 40, 6, 0], [1, 42, 6, 2], [2, 43, 6, 3], [3, 45, 5, 0], [4, 47, 5, 2]]);
  assert.deepEqual(score.measures[1].sourceRests.map(rest => [rest.offset, rest.duration, rest.partId]), [[2, 2, score.parts[0].id]]);
});

test('Guitar Pro retains successive written key changes on the original bar grid', async () => {
  const tex = String.raw`. \ks C :4 0.6 0.6 0.6 0.6 | \ks F :4 1.6 1.6 1.6 1.6 | \ks C :4 0.6 0.6 0.6 0.6`;
  const source = importer.ScoreLoader.loadAlphaTex(tex);
  const binary = new exporter.Gp7Exporter().export(source);
  const score = await importMusic({ name: 'modulaties.gp', bytes: binary });
  assert.deepEqual([score.key, score.mode], ['C', 'major']);
  assert.deepEqual(score.measures.map(row => [row.start, row.length, row.key, row.mode]), [
    [0, 4, undefined, undefined], [4, 4, 'F', 'major'], [8, 4, 'C', 'major'],
  ]);
  assert.deepEqual(score.parts[0].notes.map(note => note.beat), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
});

test('local recognition is opt-in, sends chosen pages and labels output for source checking', async () => {
  const original = { name: 'eigen-scan.pdf', bytes: bytes('%PDF-fixture') };
  await assert.rejects(importMusic(original), /lokale notenherkenning/);
  const calls = [];
  const score = await importMusic(original, { pages: '1, 3-4', recognize: async input => {
    calls.push(input);
    return { name: 'herkend.musicxml', bytes: bytes(scoreXml('Herkende titel')), recognition: { partial: true } };
  } });
  assert.deepEqual(calls, [{ ...original, pages: [1, 3, 4] }]);
  assert.equal(score.origin.filename, 'eigen-scan.pdf');
  assert.equal(score.recognition.reviewRequired, true);
  assert.equal(score.recognition.partial, true);
  assert.match(score.recognition.sourceSha256, /^[a-f0-9]{64}$/);
  await assert.rejects(importMusic(original, { pages: '4-3', recognize: async () => assert.fail('Invalid scan pages cannot reach the engine') }), /paginabereik/);
});

test('PDF recognition preserves printed chords, their onsets and explicit rootless shorthand', async () => {
  const recognized = scoreXml('Herkenningsproef', ['Stem']).replace('<note>', '<harmony><root><root-step>C</root-step></root><kind>major</kind></harmony><note>');
  const pdfChords = [{ partId:'X0', complete:true, chords:[
    { measureIndex:0, offset:0, symbol:'G♭7(b5)' },
    { measureIndex:0, offset:0, symbol:'Bb7' },
    { measureIndex:0, offset:1.5, symbol:'F+7' },
    { measureIndex:0, offset:3, symbol:'7', shorthand:true },
  ] }];
  const recognize = async () => ({ name:'herkend.musicxml', bytes:bytes(recognized), pdfChords });
  const score = await importMusic({ name:'blad.pdf', bytes:bytes('%PDF-fixture') }, { recognize });
  assert.deepEqual(score.parts[0].chords, [{ beat:0, symbol:'Gb7(b5)' }, { beat:0, symbol:'Bb7' }, { beat:1.5, symbol:'F+7' }, { beat:3, symbol:'7' }]);
  const photo = await importMusic({ name:'blad.png', bytes:bytes('fixture') }, { recognize });
  assert.deepEqual(photo.parts[0].chords, [{ beat:0, symbol:'C' }]);
});

function archive(items, { failures = [], size, download = file => bytes(scoreXml(file)) } = {}) {
  const calls = [];
  return { calls, request: async (url, { type }) => {
    const parsed = new URL(url);
    assert.equal(parsed.hostname, 'archive.org');
    const [verb, id, name] = parsed.pathname.split('/').filter(Boolean);
    calls.push({ verb, id, name, type });
    if (verb === 'advancedsearch.php') return { response: { docs: Object.keys(items).map(identifier => ({ identifier })), numFound: size ?? Object.keys(items).length } };
    assert.ok(Object.hasOwn(items, id));
    if (failures.includes(id)) throw new Error('HTTP 503');
    if (verb === 'metadata') return items[id];
    assert.equal(verb, 'download');
    return download(decodeURIComponent(name), id);
  } };
}

const requested = { title: 'Dezelfde titel', artist: 'Artiest A', composer: 'Componist C', terms: 'Live 1997' };
const edition = (artist, version, files, type = {}) => ({ metadata: { title: requested.title, artist, version, composer: requested.composer, ...type }, files: files.map(name => ({ name, source: 'original', size: 2000 })) });

test('cataloguszoeken herkent ASCII en typografische voortekens zonder de grondtoon te verwisselen', async () => {
  const items = Object.fromEntries(['F♯','F','B♭','B'].map((pitch,index)=>[
    `item${index}`,edition(requested.artist,requested.terms,[`part${index}.musicxml`],{title:`Prélude in ${pitch}`}),
  ]));
  const service = archive(items);
  for (const [pitch,id] of [['F#','item0'],['F♯','item0'],['Bb','item2'],['B♭','item2']]) {
    const result = await searchMusic({...requested,title:`Prelude in ${pitch}`},service);
    assert.equal(result.status,'found');
    assert.deepEqual(result.rows.map(row=>row.id),[id]);
  }
});

test('exact-version items with shared recording identity contribute separate choices', async () => {
  const execution = { 'musicbrainz-recording-id': '67eee2f0-f01c-4b1a-9211-09da22e41c15' };
  const service = archive({
    itemA: edition(requested.artist, requested.terms, ['score.musicxml', 'scan.pdf'], execution),
    itemB: edition(requested.artist, requested.terms, ['other-part.musicxml'], execution),
    itemC: edition(requested.artist, requested.terms, ['unrelated.musicxml']),
    itemD: edition(requested.artist, 'Studio 1997', ['alternative.musicxml']),
  }, { download: file => bytes(scoreXml(file, file === 'other-part.musicxml' ? ['Piano'] : ['Gitaar 1', 'Gitaar 2'])) });
  const result = await searchMusic(requested, service);
  assert.equal(result.status, 'found');
  assert.deepEqual(result.alternatives, []);
  assert.ok(service.calls.every(row => row.verb !== 'download'));
  const found = await inspectEdition(result.rows.find(row => row.id === 'itemA'), service);
  assert.deepEqual(found.choices.map(row => [row.name, row.kind]), [['Gitaar 1', 'part'], ['Gitaar 2', 'part'], ['scan.pdf', 'file'], ['Piano', 'part']]);
  assert.deepEqual(service.calls.filter(row => row.verb === 'download').map(row => row.id), ['itemA', 'itemB']);
  const part = await resolveMusicPart(found.choices[1]);
  assert.equal(part.partId, 'X1');
  assert.equal(part.origin.version, requested.terms);
  assert.equal(part.origin.request.artist, requested.artist);
  assert.equal(musicParts(part.score)[1].name, 'Gitaar 2');
});

test('Archive preview offers scores and handwritten TAB without OCR or catalogue artefacts', async () => {
  const names = ['Score.pdf', 'eigen-tab.txt', 'partituur.xml', 'Scanfoto.jpg', 'Score_djvu.xml', 'Score_djvu.txt',
    '__ia_thumb.jpg', 'item_imslp-item.json_meta.txt', 'item_imslp-files.json_meta.txt'];
  const service = archive({ imslp:edition(requested.artist, requested.terms, names) }, {
    download: name => bytes(name.endsWith('.txt') ? '| Am | D7 |' : scoreXml(name)),
  });
  const result = await searchMusic(requested,service);
  assert.deepEqual(result.rows[0].files.map(({name})=>name),names.slice(0,4));
  const found = await inspectEdition(result.rows[0],service);
  assert.deepEqual([...new Set(found.choices.map(({filename})=>filename))],names.slice(0,4));
  assert.deepEqual(found.issues,[]);
  assert.deepEqual(service.calls.filter(({verb})=>verb==='download').map(({name})=>name),['eigen-tab.txt','partituur.xml']);
});

test('a composer credit accepts catalogue surname order, and one-word titles do not match other songs', async () => {
  const sheet = name => [{name, source:'original', size:1200}];
  const greensleeves = archive({
    rondeau:{metadata:{title:'Greensleeves',creator:'Rondeau, Michel',collection:['imslp']},files:sheet('brass.pdf')},
    other:{metadata:{title:'Greensleeves',creator:'Folk, Traditional',collection:['imslp']},files:sheet('other.pdf')},
  });
  for (const composer of ['Michel Rondeau', 'Rondeau, Michel']) {
    const result = await searchMusic({title:'Greensleeves',composer},greensleeves);
    assert.equal(result.status,'found');
    assert.deepEqual(result.rows.map(row=>[row.id,row.match]),[['rondeau','exact']]);
  }
  const titles = archive({
    reversed:{metadata:{title:'Mumbo Gumbo'},files:sheet('mumbo-gumbo.pdf')},
    extended:{metadata:{title:'Gumbo Mumbo'},files:sheet('gumbo-mumbo.pdf')},
    polka:{metadata:{title:'The gumbo polka (1856, Library of Congress)'},files:sheet('gumbo-polka.pdf')},
  });
  const absent = await searchMusic({title:'Gumbo',artist:'Tony Parenti'},titles);
  assert.equal(absent.status,'not-found');
  assert.deepEqual(absent.rows,[]);
  assert.deepEqual(absent.alternatives,[]);
  const real = archive({
    annotated:{metadata:{title:'Gumbo (Tony Parenti) — Clarinet part',artist:'Tony Parenti'},files:sheet('clarinet.pdf')},
  });
  const candidate = await searchMusic({title:'Gumbo',artist:'Tony Parenti'},real);
  assert.deepEqual(candidate.rows.map(row=>[row.id,row.match]),[['annotated','candidate']]);
});

test('different versions wait for complete search and explicit consent before any download', async () => {
  const different = { other: edition(requested.artist, 'Studio 1997', ['other.musicxml']) };
  const partial = archive({ ...different, unavailable: edition(requested.artist, requested.terms, ['result.musicxml']) }, { failures: ['unavailable'] });
  const uncertain = archive({ ...different, unverified: edition(requested.artist, '', ['unknown.musicxml']) });
  const truncated = archive(different, { size: 20 });
  for (const service of [partial, uncertain, truncated]) {
    const search = await searchMusic(requested, service);
    assert.equal(search.status, 'incomplete');
    assert.deepEqual(search.alternatives, []);
  }
  const complete = archive(different);
  const search = await searchMusic(requested, complete);
  assert.equal(search.status, 'not-found');
  const found = await inspectEdition(search.alternatives[0], complete);
  assert.equal(found.choices[0].requiresConsent, true);
  await assert.rejects(resolveMusicPart(found.choices[0]), /Bevestig eerst/);
  assert.ok(complete.calls.every(row => row.verb !== 'download'));
  const resolved = await resolveMusicPart(found.choices[0], { acceptedAlternative: true });
  assert.equal(resolved.partId, null);
  assert.ok(resolved.origin.acceptedAlternativeAt);
  assert.equal(resolved.origin.alternativeProof.scope, search.scope);
  assert.equal((await resolveMusicPart(resolved.choices[1])).partId, 'X1');
  assert.equal(complete.calls.filter(row => row.verb === 'download').length, 1);
});

test('missing or inconsistent Archive search replies cannot authorize alternatives', async () => {
  const docs = [{ identifier: 'other' }];
  const replies = [null, { response: null }, ...[null, false, -1, 0].map(numFound => ({ response: { numFound, docs } })),
    { response: { numFound: 2, docs: [...docs, ...docs] } }];
  for (const reply of replies) {
    const service = archive({ other: edition(requested.artist, 'Studio 1997', ['other.musicxml']) });
    const search = await searchMusic(requested, { request: (url, options) => new URL(url).pathname === '/advancedsearch.php' ? reply : service.request(url, options) });
    assert.equal(search.status, 'incomplete');
    assert.deepEqual(search.alternatives, []);
    assert.ok(search.issues.length);
    assert.ok(service.calls.every(call => call.verb !== 'download'));
  }
  const empty = await searchMusic(requested, archive({}));
  assert.equal(empty.status, 'not-found');
  assert.deepEqual(empty.issues, []);
});
