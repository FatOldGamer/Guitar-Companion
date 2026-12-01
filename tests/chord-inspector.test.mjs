import test from 'node:test';
import assert from 'node:assert/strict';
import {chordGripPreview} from '../src/chord-inspector.mjs';

const note = (string,fret,midi)=>({string,fret,midi,role:'accompaniment'});

test('an actual open C grip renders six strings, open and muted markers with fret labels',()=>{
  const html = chordGripPreview({symbol:'C',notes:[note(5,3,48),note(4,2,52),note(3,0,55),note(2,1,60),note(1,0,64)]});
  assert.equal((html.match(/<line[^>]*data-string=/g) ?? []).length,6);
  assert.match(html,/data-muted-string="6"/);
  assert.match(html,/data-open-string="3"/);
  assert.match(html,/data-fret-string="5" data-fret="3"/);
  assert.match(html,/role="img" aria-label="C\. snaar 6 gedempt/);
  assert.match(html,/C3 \(grondtoon\)/);
  assert.match(html,/E3 \(terts\)/);
  assert.match(html,/G3 \(kwint\)/);
  assert.doesNotMatch(html,/vinger/);
});

test('a high-position power voicing retains the source seventh symbol and reports missing chord tones',()=>{
  const html = chordGripPreview({symbol:'Bb7',notes:[note(6,6,46),note(5,8,53),note(4,8,58)]});
  assert.match(html,/<h3>Bb7<\/h3>/);
  assert.match(html,/data-base-fret="6"/);
  assert.match(html,/data-fret-string="6" data-fret="6"/);
  assert.match(html,/B♭2 \(grondtoon\) · F3 \(kwint\) · B♭3 \(grondtoon\)/);
  assert.match(html,/Weggelaten in deze greep: D · A♭/);
  assert.doesNotMatch(html,/D3|A♭3/);
});

test('source melody, an inconsistent string or simultaneous contradictory frets do not invent a diagram',()=>{
  for (const notes of [
    [{string:1,fret:5,midi:69}],
    [note(1,5,68)],
    [note(1,5,69),note(1,6,70)],
  ]) assert.doesNotMatch(chordGripPreview({symbol:'D7',notes}),/<svg/);
});

test('capo and altered tuning use actual concert pitch and chord spelling is diatonic',()=>{
  const capo = chordGripPreview({symbol:'D',capo:2,notes:[note(5,3,50),note(4,2,54),note(3,0,57)]});
  assert.match(capo,/Capo op fret 2/);
  assert.match(capo,/D3 \(grondtoon\) · F♯3 \(terts\) · A3 \(kwint\)/);
  const diminished = chordGripPreview({symbol:'Cdim7'});
  assert.match(diminished,/C · E♭ · G♭ · B♭♭/);
  const dropD = chordGripPreview({symbol:'D5',tuning:[38,45,50,55,59,64],notes:[note(6,0,38),note(5,0,45)]});
  assert.match(dropD,/D2 \(grondtoon\) · A2 \(kwint\)/);
  const enharmonic = chordGripPreview({symbol:'Cb',notes:[note(2,0,59)]});
  assert.match(enharmonic,/C♭4 \(grondtoon\)/);
});

test('unsupported positions stay textual and names are escaped in both SVG and HTML',()=>{
  const wide = chordGripPreview({symbol:'C',notes:[note(6,1,41),note(1,10,74)]});
  assert.doesNotMatch(wide,/<svg/);
  assert.match(wide,/meer dan vijf frets/);
  const unsafe = chordGripPreview({symbol:'<img src=x onerror=alert(1)>',notes:[note(6,0,40),note(5,2,47)]});
  assert.doesNotMatch(unsafe,/<img/);
  assert.match(unsafe,/&lt;img/);
});
